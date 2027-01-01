using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using AgriMan.Unified.Api.Data.SuperAdmin;
using FarmManagementApi.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Route("api/v1/[controller]")]
    [Produces("application/json")]
    public class AuthController : ControllerBase
    {
        private const int MaxOtpAttempts = 5;
        private readonly ApplicationDbContext _context;
        private readonly IPasswordHasher _passwordHasher;
        private readonly ITokenService _tokenService;
        private readonly IEmailService _emailService;
        private readonly ISmsService? _smsService;
        private readonly IAuditService _auditService;
        private readonly IWebHostEnvironment _environment;
        private readonly IConfiguration _configuration;
        private readonly ILogger<AuthController> _logger;
        private readonly FarmDbContext? _farmDb;

        public AuthController(
            ApplicationDbContext context,
            IPasswordHasher passwordHasher,
            ITokenService tokenService,
            IEmailService emailService,
            IAuditService auditService,
            IWebHostEnvironment environment,
            IConfiguration configuration,
            ILogger<AuthController> logger,
            ISmsService? smsService = null,
            FarmDbContext? farmDb = null)
        {
            _context = context;
            _passwordHasher = passwordHasher;
            _tokenService = tokenService;
            _emailService = emailService;
            _auditService = auditService;
            _environment = environment;
            _configuration = configuration;
            _logger = logger;
            _smsService = smsService;
            _farmDb = farmDb;
        }

        /// <summary>
        /// Register a new user and generate JWT access + refresh tokens (always assigns least-privilege role)
        /// </summary>
        [HttpPost("register")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> Register([FromBody] RegisterRequestDto request)
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var userAgent = Request.Headers["User-Agent"].ToString();

            if (!ModelState.IsValid)
            {
                var errors = string.Join("; ", ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage));
                _logger.LogWarning("POST /api/auth/register 400 Bad Request - Validation error: {Errors}", errors);
                return BadRequest(new AuthResponseDto { Success = false, Message = errors });
            }

            var normalizedEmail = request.Email.Trim().ToLower();

            if (await _context.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == normalizedEmail))
            {
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = $"An account with email '{request.Email}' already exists. Please sign in instead."
                });
            }

            if (!string.IsNullOrWhiteSpace(request.MobileNumber))
            {
                var cleanMobile = new string(request.MobileNumber.Where(char.IsDigit).ToArray());
                if (cleanMobile.Length >= 10 && await _context.Users.AnyAsync(u => u.MobileNumber != null && u.MobileNumber.EndsWith(cleanMobile.Substring(cleanMobile.Length - 10))))
                {
                    return BadRequest(new AuthResponseDto
                    {
                        Success = false,
                        Message = $"An account with mobile number '{request.MobileNumber}' is already registered."
                    });
                }
            }

            // Always enforce lowest-privilege Viewer role for public registrations.
            // Never trust request.Role and never fall back to any other (potentially elevated) role.
            var viewerRole = await _context.Roles
                .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(r => r.IsActive && r.Name.ToLower() == "viewer");

            if (viewerRole == null)
            {
                _logger.LogError(
                    "POST /api/auth/register aborted - Required 'Viewer' role is missing or inactive. Refusing to assign any fallback role.");
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new AuthResponseDto
                {
                    Success = false,
                    Message = "Registration is temporarily unavailable. Please contact your system administrator."
                });
            }

            if (!string.IsNullOrWhiteSpace(request.Role) &&
                !request.Role.Trim().Equals("Viewer", StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogWarning(
                    "POST /api/auth/register ignored caller-supplied role '{RequestedRole}' for email '{Email}'. Assigned 'Viewer'.",
                    request.Role.Trim(),
                    normalizedEmail);
            }

            var userCode = await GenerateUniqueUserCodeAsync();

            var user = new User
            {
                UserCode = userCode,
                Name = request.Name.Trim(),
                Email = request.Email.Trim(),
                MobileNumber = string.IsNullOrWhiteSpace(request.MobileNumber) ? null : request.MobileNumber.Trim(),
                PasswordHash = _passwordHasher.HashPassword(request.Password),
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                LastLoginAt = DateTime.UtcNow
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            _context.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = viewerRole.Id });
            await _context.SaveChangesAsync();

            var roles = new List<string> { viewerRole.Name };
            var permissions = viewerRole.RolePermissions
                .Where(rp => rp.Permission != null && !string.IsNullOrWhiteSpace(rp.Permission.Name))
                .Select(rp => rp.Permission.Name)
                .Distinct()
                .ToList();

            var (token, expiresAt) = _tokenService.GenerateAccessToken(user, roles, rememberMe: false);
            var refreshToken = await IssueRefreshTokenAsync(user.Id, rememberMe: false);

            await RecordLoginHistoryAsync(user.Id, user.Email, user.Email, true, ip, userAgent, false, "Account Registered");
            await _auditService.LogActionAsync(user.Id, user.Name, "REGISTER", "User", user.Id.ToString(), $"Registered user {user.Email} ({user.UserCode})", ip);

            return StatusCode(StatusCodes.Status201Created, new AuthResponseDto
            {
                Success = true,
                Message = $"Registration successful for {user.Name}. Your authentication token has been generated.",
                Token = token,
                AccessToken = token,
                RefreshToken = refreshToken,
                ExpiresAt = expiresAt,
                User = BuildUserInfo(user, roles, permissions)
            });
        }

        /// <summary>
        /// Screen 1 - User Login with Mobile / Email, Password, and Remember Me
        /// </summary>
        [HttpPost("login")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status401Unauthorized)]
        public async Task<IActionResult> Login([FromBody] LoginRequestDto request)
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var userAgent = Request.Headers["User-Agent"].ToString();

            if (!ModelState.IsValid)
            {
                var errors = string.Join("; ", ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage));
                _logger.LogWarning("POST /api/auth/login 400 Bad Request - Validation error: {Errors}", errors);
                return BadRequest(new AuthResponseDto { Success = false, Message = errors });
            }

            var identifier = request.Identifier.Trim();
            var normalizedEmail = identifier.ToLower();
            var cleanMobile = new string(identifier.Where(char.IsDigit).ToArray());

            var user = await _context.Users
                .Include(u => u.UserRoles)
                    .ThenInclude(ur => ur.Role)
                        .ThenInclude(r => r.RolePermissions)
                            .ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions)
                    .ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(u =>
                    u.Email.ToLower() == normalizedEmail ||
                    u.MobileNumber == identifier ||
                    (!string.IsNullOrEmpty(u.MobileNumber) && cleanMobile.Length >= 10 && u.MobileNumber.EndsWith(cleanMobile.Substring(cleanMobile.Length - 10)))
                );

            if (user == null)
            {
                await RecordLoginHistoryAsync(null, identifier, null, false, ip, userAgent, request.RememberMe, "User not found with provided Email/Mobile.");
                return Unauthorized(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid Mobile/Email or password."
                });
            }

            if (!user.IsActive)
            {
                await RecordLoginHistoryAsync(user.Id, identifier, user.Email, false, ip, userAgent, request.RememberMe, "User account is inactive.", user.TenantId, null);
                return Unauthorized(new AuthResponseDto
                {
                    Success = false,
                    Message = "Account is inactive. Please contact your system administrator."
                });
            }

            // Resolve user's tenant company (if any) for audit metadata and suspension enforcement
            AgriMan.Unified.Api.Models.SuperAdmin.TenantCompany? userCompany = null;
            if (!string.IsNullOrWhiteSpace(user.TenantId))
            {
                var trimmedTenant = user.TenantId.Trim();
                userCompany = await _context.TenantCompanies.AsNoTracking()
                    .FirstOrDefaultAsync(c => c.TenantId == trimmedTenant || c.Code == trimmedTenant);
            }
            else if (user.CompanyId.HasValue)
            {
                userCompany = await _context.TenantCompanies.AsNoTracking()
                    .FirstOrDefaultAsync(c => c.Id == user.CompanyId.Value);
            }

            bool passwordValid = _passwordHasher.VerifyPassword(request.Password, user.PasswordHash);
            if (!passwordValid)
            {
                await RecordLoginHistoryAsync(user.Id, identifier, user.Email, false, ip, userAgent, request.RememberMe, "Invalid password provided.", user.TenantId, userCompany?.Name);
                return Unauthorized(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid Mobile/Email or password."
                });
            }

            var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct().ToList();
            var isPlatformAdmin = roles.Any(r =>
                r.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("Administrator", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("Admin", StringComparison.OrdinalIgnoreCase));

            if (!isPlatformAdmin && userCompany != null && !userCompany.Status.Equals("Active", StringComparison.OrdinalIgnoreCase))
            {
                await RecordLoginHistoryAsync(
                    user.Id,
                    identifier,
                    user.Email,
                    false,
                    ip,
                    userAgent,
                    request.RememberMe,
                    $"Company '{userCompany.Name}' ({userCompany.Code}) is {userCompany.Status}.",
                    user.TenantId,
                    userCompany.Name,
                    statusOverride: "Blocked");
                return StatusCode(StatusCodes.Status403Forbidden, new AuthResponseDto
                {
                    Success = false,
                    Message = $"Your company account is currently {userCompany.Status}. Please contact AGRIMAN support."
                });
            }

            user.LastLoginAt = DateTime.UtcNow;
            await RecordLoginHistoryAsync(user.Id, identifier, user.Email, true, ip, userAgent, request.RememberMe, null, user.TenantId, userCompany?.Name);
            await _auditService.LogActionAsync(user.Id, user.Name, "LOGIN", "User", user.Id.ToString(), $"User {user.Email} signed in.", ip);

            var permissions = GetEffectivePermissions(user);
            var deniedPermissions = GetDeniedPermissions(user);
            var farmAccess = await UserFarmAccessResolver.ResolveAsync(_context, _farmDb, user, roles);

            var (token, expiresAt) = _tokenService.GenerateAccessToken(
                user,
                roles,
                request.RememberMe,
                farmAccess.IsFarmRestricted ? farmAccess.AllowedFarmIds : null);
            var refreshToken = await IssueRefreshTokenAsync(user.Id, request.RememberMe);
            var userInfo = BuildUserInfo(user, roles, permissions, deniedPermissions, farmAccess.AllowedFarmIds);
            userInfo.EnabledModules = await SuperAdminModuleCatalog.GetEffectiveEnabledModulesAsync(_context, user);

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Login successful.",
                Token = token,
                AccessToken = token,
                RefreshToken = refreshToken,
                ExpiresAt = expiresAt,
                User = userInfo
            });
        }

        /// <summary>
        /// Exchange a valid refresh token for a new JWT access token and rotated refresh token
        /// </summary>
        [HttpPost("refresh-token")]
        [AllowAnonymous]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status401Unauthorized)]
        public async Task<IActionResult> RefreshToken([FromBody] RefreshTokenRequestDto request)
        {
            var tokenValue = request?.ResolvedToken ?? string.Empty;
            if (string.IsNullOrWhiteSpace(tokenValue))
            {
                return BadRequest(new AuthResponseDto { Success = false, Message = "Refresh token is required." });
            }

            var tokenHash = _tokenService.HashRefreshToken(tokenValue);
            var storedToken = await _context.RefreshTokens
                .Include(rt => rt.User)
                    .ThenInclude(u => u.UserRoles)
                        .ThenInclude(ur => ur.Role)
                            .ThenInclude(r => r.RolePermissions)
                                .ThenInclude(rp => rp.Permission)
                .Include(rt => rt.User)
                    .ThenInclude(u => u.UserPermissions)
                        .ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(rt => rt.Token == tokenHash || rt.Token == tokenValue);

            if (storedToken != null && storedToken.IsRevoked && !string.IsNullOrWhiteSpace(storedToken.TokenFamilyId))
            {
                // Replay of a revoked token detected -> revoke entire token family
                var familyTokens = await _context.RefreshTokens
                    .Where(rt => rt.TokenFamilyId == storedToken.TokenFamilyId && !rt.IsRevoked)
                    .ToListAsync();
                foreach (var ft in familyTokens)
                {
                    ft.IsRevoked = true;
                    ft.RevokedAt = DateTime.UtcNow;
                }
                await _context.SaveChangesAsync();
            }

            if (storedToken == null || !storedToken.IsActive || storedToken.User == null || !storedToken.User.IsActive || storedToken.User.IsDeleted)
            {
                return Unauthorized(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid or expired refresh token. Please sign in again."
                });
            }

            var user = storedToken.User;
            var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct().ToList();
            var isPlatformAdmin = roles.Any(r =>
                r.Equals("SuperAdmin", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("Super Admin", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("Administrator", StringComparison.OrdinalIgnoreCase) ||
                r.Equals("Admin", StringComparison.OrdinalIgnoreCase));

            if (!isPlatformAdmin)
            {
                AgriMan.Unified.Api.Models.SuperAdmin.TenantCompany? company = null;
                if (user.CompanyId.HasValue)
                {
                    company = await _context.TenantCompanies.AsNoTracking()
                        .FirstOrDefaultAsync(c => c.Id == user.CompanyId.Value);
                }
                else if (!string.IsNullOrWhiteSpace(user.TenantId))
                {
                    var tid = user.TenantId.Trim();
                    company = await _context.TenantCompanies.AsNoTracking()
                        .FirstOrDefaultAsync(c => c.TenantId == tid || c.Code == tid);
                }
                if (company != null && !company.Status.Equals("Active", StringComparison.OrdinalIgnoreCase))
                {
                    storedToken.IsRevoked = true;
                    storedToken.RevokedAt = DateTime.UtcNow;
                    await _context.SaveChangesAsync();
                    return StatusCode(StatusCodes.Status403Forbidden, new AuthResponseDto
                    {
                        Success = false,
                        Message = $"Your company account is currently {company.Status}. Please contact AGRIMAN support."
                    });
                }
            }

            // Rotate refresh token preserving original RememberMe flag and TokenFamilyId
            storedToken.IsRevoked = true;
            storedToken.RevokedAt = DateTime.UtcNow;
            var permissions = GetEffectivePermissions(user);
            var deniedPermissions = GetDeniedPermissions(user);
            var farmAccess = await UserFarmAccessResolver.ResolveAsync(_context, _farmDb, user, roles);

            var (accessToken, expiresAt) = _tokenService.GenerateAccessToken(
                user,
                roles,
                rememberMe: storedToken.RememberMe,
                farmAccess.IsFarmRestricted ? farmAccess.AllowedFarmIds : null);
            var newRefreshToken = await IssueRefreshTokenAsync(user.Id, storedToken.RememberMe, storedToken.TokenFamilyId);
            var userInfo = BuildUserInfo(user, roles, permissions, deniedPermissions, farmAccess.AllowedFarmIds);
            userInfo.EnabledModules = await SuperAdminModuleCatalog.GetEffectiveEnabledModulesAsync(_context, user);

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Token refreshed successfully.",
                Token = accessToken,
                AccessToken = accessToken,
                RefreshToken = newRefreshToken,
                ExpiresAt = expiresAt,
                User = userInfo
            });
        }

        /// <summary>
        /// Revoke the current session refresh token (or all active refresh tokens for the signed-in user)
        /// </summary>
        [HttpPost("logout")]
        [Authorize]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> Logout([FromBody] LogoutRequestDto? request = null)
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var userId = GetCurrentUserId();
            var (_, actorName) = _auditService.GetActorFromPrincipal(User);

            if (userId.HasValue)
            {
                if (!string.IsNullOrWhiteSpace(request?.RefreshToken))
                {
                    var reqHash = _tokenService.HashRefreshToken(request.RefreshToken.Trim());
                    var matching = await _context.RefreshTokens
                        .Where(rt => rt.UserId == userId.Value && (rt.Token == reqHash || rt.Token == request.RefreshToken.Trim()) && !rt.IsRevoked)
                        .ToListAsync();
                    foreach (var rt in matching)
                    {
                        rt.IsRevoked = true;
                        rt.RevokedAt = DateTime.UtcNow;
                    }
                }
                else
                {
                    await RevokeAllUserRefreshTokensAsync(userId.Value);
                }

                await _context.SaveChangesAsync();
                await _auditService.LogActionAsync(userId, actorName, "LOGOUT", "User", userId.Value.ToString(), "User signed out and refresh token(s) revoked.", ip);
            }

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Logged out successfully."
            });
        }

        /// <summary>
        /// Get the currently authenticated user's profile, roles, and effective permissions
        /// </summary>
        [HttpGet("me")]
        [Authorize]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        public async Task<IActionResult> GetCurrentUser()
        {
            var userId = GetCurrentUserId();
            User? user = null;

            if (userId.HasValue)
            {
                user = await _context.Users
                    .AsNoTracking()
                    .Include(u => u.UserRoles)
                        .ThenInclude(ur => ur.Role)
                            .ThenInclude(r => r.RolePermissions)
                                .ThenInclude(rp => rp.Permission)
                    .Include(u => u.UserPermissions)
                        .ThenInclude(up => up.Permission)
                    .FirstOrDefaultAsync(u => u.Id == userId.Value);
            }

            if (user == null)
            {
                var email = User.FindFirst(ClaimTypes.Email)?.Value ?? User.FindFirst(ClaimTypes.Name)?.Value;
                if (!string.IsNullOrEmpty(email))
                {
                    user = await _context.Users
                        .AsNoTracking()
                        .Include(u => u.UserRoles)
                            .ThenInclude(ur => ur.Role)
                                .ThenInclude(r => r.RolePermissions)
                                    .ThenInclude(rp => rp.Permission)
                        .Include(u => u.UserPermissions)
                            .ThenInclude(up => up.Permission)
                        .FirstOrDefaultAsync(u => u.Email == email);
                }
            }

            if (user == null || !user.IsActive || user.IsDeleted)
            {
                return Unauthorized(new AuthResponseDto { Success = false, Message = "User account not found or inactive." });
            }

            var roles = user.UserRoles.Where(ur => ur.Role != null).Select(ur => ur.Role.Name).Distinct().ToList();
            var permissions = GetEffectivePermissions(user);
            var deniedPermissions = GetDeniedPermissions(user);
            var farmAccess = await UserFarmAccessResolver.ResolveAsync(_context, _farmDb, user, roles);
            var userInfo = BuildUserInfo(user, roles, permissions, deniedPermissions, farmAccess.AllowedFarmIds);
            userInfo.EnabledModules = await SuperAdminModuleCatalog.GetEffectiveEnabledModulesAsync(_context, user);

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Authenticated user retrieved successfully.",
                User = userInfo
            });
        }

        /// <summary>
        /// Update the currently authenticated user's own profile (self-service)
        /// </summary>
        [HttpPut("me")]
        [Authorize]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> UpdateCurrentUserProfile([FromBody] UpdateSelfProfileDto request)
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized(new AuthResponseDto { Success = false, Message = "Invalid authentication token." });

            var user = await _context.Users
                .Include(u => u.UserRoles).ThenInclude(ur => ur.Role).ThenInclude(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
                .FirstOrDefaultAsync(u => u.Id == userId.Value);

            if (user == null || !user.IsActive || user.IsDeleted)
                return Unauthorized(new AuthResponseDto { Success = false, Message = "User account not found or inactive." });

            var newName = !string.IsNullOrWhiteSpace(request?.Name) ? request.Name.Trim() : request?.FullName?.Trim();
            if (!string.IsNullOrWhiteSpace(newName)) user.Name = newName;

            var newMobile = request?.MobileNumber ?? request?.PhoneNumber;
            if (newMobile != null) user.MobileNumber = string.IsNullOrWhiteSpace(newMobile) ? null : newMobile.Trim();
            if (request?.AltContact != null) user.AltContact = string.IsNullOrWhiteSpace(request.AltContact) ? null : request.AltContact.Trim();

            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(user.Id, user.Name, "UPDATE", "User", user.Id.ToString(), "User updated own profile.", ip);

            var roles = user.UserRoles.Where(ur => ur.Role != null).Select(ur => ur.Role.Name).Distinct().ToList();
            var farmAccess = await UserFarmAccessResolver.ResolveAsync(_context, _farmDb, user, roles);
            var updatedUserInfo = BuildUserInfo(user, roles, GetEffectivePermissions(user), GetDeniedPermissions(user), farmAccess.AllowedFarmIds);
            updatedUserInfo.EnabledModules = await SuperAdminModuleCatalog.GetEffectiveEnabledModulesAsync(_context, user);
            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Profile updated successfully.",
                User = updatedUserInfo
            });
        }

        /// <summary>
        /// Upload or update the currently authenticated user's own profile photo
        /// </summary>
        [HttpPost("me/photo")]
        [Authorize]
        public async Task<IActionResult> UploadSelfPhoto()
        {
            const int MaxPhotoBytes = 5 * 1024 * 1024;
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized(new AuthResponseDto { Success = false, Message = "Invalid authentication token." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null || !user.IsActive || user.IsDeleted)
                return Unauthorized(new AuthResponseDto { Success = false, Message = "User account not found or inactive." });

            string? photoData = null;
            if (Request.HasFormContentType && Request.Form.Files.Count > 0)
            {
                var file = Request.Form.Files[0];
                if (file.Length == 0 || file.Length > MaxPhotoBytes)
                    return BadRequest(new { message = "Photo file must be non-empty and under 5 MB." });
                using var ms = new MemoryStream();
                await file.CopyToAsync(ms);
                var bytes = ms.ToArray();
                var mime = file.ContentType?.ToLowerInvariant() ?? "image/jpeg";
                if (mime != "image/jpeg" && mime != "image/png" && mime != "image/webp" && mime != "image/gif")
                    return BadRequest(new { message = "Unsupported image type. Allowed: JPEG, PNG, GIF, WEBP." });
                photoData = $"data:{mime};base64,{Convert.ToBase64String(bytes)}";
            }
            else
            {
                var body = await Request.ReadFromJsonAsync<UploadUserPhotoDto>();
                var raw = !string.IsNullOrWhiteSpace(body?.ProfilePhoto) ? body.ProfilePhoto
                    : (!string.IsNullOrWhiteSpace(body?.Base64Image) ? body.Base64Image : body?.Photo);
                if (string.IsNullOrWhiteSpace(raw) || raw.Length > MaxPhotoBytes * 2)
                    return BadRequest(new { message = "Provide a valid image file or base64 photo under 5 MB." });
                photoData = raw.Trim();
            }

            user.ProfilePhoto = photoData;
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(user.Id, user.Name, "UPDATE_PHOTO", "User", user.Id.ToString(), "User updated own profile photo.", ip);
            return Ok(new { success = true, profilePhoto = user.ProfilePhoto, message = "Profile photo updated." });
        }

        /// <summary>
        /// Remove the currently authenticated user's own profile photo
        /// </summary>
        [HttpDelete("me/photo")]
        [Authorize]
        public async Task<IActionResult> DeleteSelfPhoto()
        {
            var userId = GetCurrentUserId();
            if (!userId.HasValue) return Unauthorized(new AuthResponseDto { Success = false, Message = "Invalid authentication token." });

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null || !user.IsActive || user.IsDeleted)
                return Unauthorized(new AuthResponseDto { Success = false, Message = "User account not found or inactive." });

            user.ProfilePhoto = null;
            user.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(user.Id, user.Name, "DELETE_PHOTO", "User", user.Id.ToString(), "User removed own profile photo.", ip);
            return Ok(new { success = true, message = "Profile photo removed." });
        }

        /// <summary>
        /// Change password for the currently authenticated user
        /// </summary>
        [HttpPost("change-password")]
        [Authorize]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequestDto request)
        {
            if (!ModelState.IsValid)
            {
                var errors = string.Join("; ", ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage));
                return BadRequest(new AuthResponseDto { Success = false, Message = errors });
            }

            var userId = GetCurrentUserId();
            if (!userId.HasValue)
            {
                return Unauthorized(new AuthResponseDto { Success = false, Message = "Invalid authentication token." });
            }

            var user = await _context.Users.FindAsync(userId.Value);
            if (user == null)
            {
                return NotFound(new AuthResponseDto { Success = false, Message = "User not found." });
            }

            if (!_passwordHasher.VerifyPassword(request.CurrentPassword, user.PasswordHash))
            {
                return BadRequest(new AuthResponseDto { Success = false, Message = "Current password is incorrect." });
            }

            user.PasswordHash = _passwordHasher.HashPassword(request.NewPassword);
            user.UpdatedAt = DateTime.UtcNow;
            await RevokeAllUserRefreshTokensAsync(user.Id);
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(user.Id, user.Name, "CHANGE_PASSWORD", "User", user.Id.ToString(), "User changed account password.", ip);

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Password changed successfully."
            });
        }

        /// <summary>
        /// Screen 2 - Forgot Password: Send 6-digit OTP verification code to user's registered Email
        /// </summary>
        [HttpPost("forgot-password")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequestDto request)
        {
            if (string.IsNullOrWhiteSpace(request?.Identifier))
            {
                return BadRequest(new AuthResponseDto { Success = false, Message = "Mobile or Email is required." });
            }

            var identifier = request.Identifier.Trim();
            var normalizedEmail = identifier.ToLower();
            var cleanMobile = new string(identifier.Where(char.IsDigit).ToArray());

            var user = await _context.Users.FirstOrDefaultAsync(u =>
                u.Email.ToLower() == normalizedEmail ||
                u.MobileNumber == identifier ||
                (!string.IsNullOrEmpty(u.MobileNumber) && cleanMobile.Length >= 10 && u.MobileNumber.EndsWith(cleanMobile.Substring(cleanMobile.Length - 10)))
            );

            // Uniform response prevents account & email enumeration
            if (user == null || !user.IsActive)
            {
                return Ok(new AuthResponseDto
                {
                    Success = true,
                    Message = "If an active account matches the provided identifier, a 6-digit verification code has been dispatched."
                });
            }

            // Read configurable OTP expiry minutes from PlatformSettings (fallback 15m)
            var platformSetting = await _context.PlatformSettings.AsNoTracking().FirstOrDefaultAsync();
            var otpExpiryMinutes = platformSetting != null && platformSetting.OtpExpiryMinutes >= 1 && platformSetting.OtpExpiryMinutes <= 60
                ? platformSetting.OtpExpiryMinutes
                : 15;

            // Invalidate any prior unused OTPs for this user
            var priorOtps = await _context.PasswordResets
                .Where(r => r.UserId == user.Id && !r.IsUsed)
                .ToListAsync();
            foreach (var old in priorOtps)
            {
                old.IsUsed = true;
                old.UsedAt = DateTime.UtcNow;
            }

            // CSPRNG 6-digit OTP
            var otp = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";

            var passwordReset = new PasswordReset
            {
                Identifier = identifier,
                UserId = user.Id,
                Otp = otp,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddMinutes(otpExpiryMinutes),
                IsVerified = false,
                IsUsed = false,
                FailedAttempts = 0,
                IpAddress = ip
            };
            _context.PasswordResets.Add(passwordReset);

            user.PasswordResetToken = otp;
            user.ResetTokenExpires = DateTime.UtcNow.AddMinutes(otpExpiryMinutes);
            await _context.SaveChangesAsync();

            bool emailSent = false;
            bool smsSent = false;
            string targetEmail = !string.IsNullOrWhiteSpace(user.Email) ? user.Email : (identifier.Contains('@') ? identifier : string.Empty);

            if (!string.IsNullOrWhiteSpace(targetEmail))
            {
                try
                {
                    emailSent = await _emailService.SendPasswordResetOtpAsync(targetEmail, user.Name, otp);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error occurred sending password reset email.");
                }
            }

            if (_smsService != null && !string.IsNullOrWhiteSpace(user.MobileNumber))
            {
                try
                {
                    smsSent = await _smsService.SendOtpSmsAsync(user.MobileNumber, user.Name, otp);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Error occurred sending password reset SMS.");
                }
            }

            bool exposeOtp = _environment.IsDevelopment() && _configuration.GetValue<bool>("Auth:ExposeOtpInResponse", true);

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = (emailSent || smsSent)
                    ? "If an active account matches the provided identifier, a 6-digit verification code has been dispatched."
                    : (exposeOtp
                        ? $"A 6-digit OTP code has been generated. (Dev Code: {otp})"
                        : "If an active account matches the provided identifier, a 6-digit verification code has been dispatched."),
                EmailSent = emailSent,
                Otp = exposeOtp ? otp : null
            });
        }

        /// <summary>
        /// Screen 2 - Forgot Password: Verify OTP code (supports both /verify-otp and /verify-reset-otp)
        /// </summary>
        [HttpPost("verify-otp")]
        [HttpPost("verify-reset-otp")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> VerifyOtp([FromBody] VerifyOtpRequestDto request)
        {
            if (string.IsNullOrWhiteSpace(request?.Identifier) || string.IsNullOrWhiteSpace(request?.Otp))
            {
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = "Mobile/Email identifier and OTP code are required."
                });
            }

            var identifier = request.Identifier.Trim();
            var normalizedIdentifier = identifier.ToLower();
            var cleanMobile = new string(identifier.Where(char.IsDigit).ToArray());
            var otp = request.Otp.Trim();

            var matchedUser = await _context.Users.FirstOrDefaultAsync(u =>
                u.Email.ToLower() == normalizedIdentifier ||
                u.MobileNumber == identifier ||
                (!string.IsNullOrEmpty(u.MobileNumber) && cleanMobile.Length >= 10 && u.MobileNumber.EndsWith(cleanMobile.Substring(cleanMobile.Length - 10))));

            var latestReset = await _context.PasswordResets
                .Where(r => !r.IsUsed && (r.Identifier.ToLower() == normalizedIdentifier || (matchedUser != null && r.UserId == matchedUser.Id)))
                .OrderByDescending(r => r.CreatedAt)
                .FirstOrDefaultAsync();

            if (latestReset == null || latestReset.ExpiresAt < DateTime.UtcNow || latestReset.FailedAttempts >= MaxOtpAttempts)
            {
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid or expired OTP code. Please request a new verification code."
                });
            }

            if (!string.Equals(latestReset.Otp, otp, StringComparison.Ordinal))
            {
                latestReset.FailedAttempts += 1;
                if (latestReset.FailedAttempts >= MaxOtpAttempts)
                {
                    latestReset.IsUsed = true;
                    latestReset.UsedAt = DateTime.UtcNow;
                }
                await _context.SaveChangesAsync();
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid or expired OTP code. Please request a new verification code."
                });
            }

            var resetToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
            latestReset.IsVerified = true;
            latestReset.ResetToken = resetToken;

            if (latestReset.UserId.HasValue)
            {
                var user = await _context.Users.FindAsync(latestReset.UserId.Value);
                if (user != null)
                {
                    user.PasswordResetToken = resetToken;
                }
            }

            await _context.SaveChangesAsync();

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "OTP verified successfully. You may now enter your new password.",
                ResetToken = resetToken
            });
        }

        /// <summary>
        /// Screen 2 - Forgot Password: Set New Password using verified Reset Token (or verified OTP with attempt lockout)
        /// </summary>
        [HttpPost("reset-password")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(AuthResponseDto), StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequestDto request)
        {
            if (!ModelState.IsValid)
            {
                var errors = string.Join("; ", ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage));
                _logger.LogWarning("POST /api/auth/reset-password 400 Bad Request - Validation error: {Errors}", errors);
                return BadRequest(new AuthResponseDto { Success = false, Message = errors });
            }

            if (request.NewPassword != request.ConfirmPassword)
            {
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = "New Password and Confirm Password do not match."
                });
            }

            var identifier = request.Identifier.Trim();
            var normalizedEmail = identifier.ToLower();
            var cleanMobile = new string(identifier.Where(char.IsDigit).ToArray());

            var user = await _context.Users.FirstOrDefaultAsync(u =>
                u.Email.ToLower() == normalizedEmail ||
                u.MobileNumber == identifier ||
                (!string.IsNullOrEmpty(u.MobileNumber) && cleanMobile.Length >= 10 && u.MobileNumber.EndsWith(cleanMobile.Substring(cleanMobile.Length - 10)))
            );

            if (user == null)
            {
                return BadRequest(new AuthResponseDto { Success = false, Message = "Invalid or expired password reset session. Please request a new OTP." });
            }

            var latestReset = await _context.PasswordResets
                .Where(r => (r.Identifier.ToLower() == normalizedEmail || r.UserId == user.Id) && !r.IsUsed)
                .OrderByDescending(r => r.CreatedAt)
                .FirstOrDefaultAsync();

            if (latestReset == null || latestReset.ExpiresAt < DateTime.UtcNow || latestReset.FailedAttempts >= MaxOtpAttempts)
            {
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid or expired password reset session. Please request a new OTP."
                });
            }

            var tokenMatches = !string.IsNullOrWhiteSpace(request.ResetToken)
                && latestReset.IsVerified
                && string.Equals(latestReset.ResetToken, request.ResetToken.Trim(), StringComparison.Ordinal);
            var otpMatches = !string.IsNullOrWhiteSpace(request.Otp)
                && latestReset.IsVerified
                && string.Equals(latestReset.Otp, request.Otp.Trim(), StringComparison.Ordinal);

            if (!tokenMatches && !otpMatches)
            {
                latestReset.FailedAttempts += 1;
                if (latestReset.FailedAttempts >= MaxOtpAttempts)
                {
                    latestReset.IsUsed = true;
                    latestReset.UsedAt = DateTime.UtcNow;
                }
                await _context.SaveChangesAsync();
                return BadRequest(new AuthResponseDto
                {
                    Success = false,
                    Message = "Invalid, unverified, or expired password reset session. Please verify your OTP first."
                });
            }

            user.PasswordHash = _passwordHasher.HashPassword(request.NewPassword);
            user.PasswordResetToken = null;
            user.ResetTokenExpires = null;
            user.UpdatedAt = DateTime.UtcNow;

            latestReset.IsUsed = true;
            latestReset.UsedAt = DateTime.UtcNow;

            await RevokeAllUserRefreshTokensAsync(user.Id);
            await _context.SaveChangesAsync();

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            await _auditService.LogActionAsync(user.Id, user.Name, "RESET_PASSWORD", "User", user.Id.ToString(), $"Password reset completed for {user.Email}.", ip);

            return Ok(new AuthResponseDto
            {
                Success = true,
                Message = "Password has been reset successfully. You can now login with your new password."
            });
        }

        /// <summary>
        /// Audit: View Login History records (scoped to current user unless Admin/Auditor)
        /// </summary>
        [HttpGet("login-history")]
        [Authorize]
        [ProducesResponseType(typeof(List<LoginHistoryResponseDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetLoginHistory([FromQuery] int limit = 50)
        {
            var safeLimit = Math.Clamp(limit, 1, 500);
            var query = _context.LoginHistories.AsNoTracking().AsQueryable();

            var isSuperAdmin = User.IsInRole("Super Admin") || User.IsInRole("SuperAdmin");
            var isAdmin = isSuperAdmin || User.IsInRole("Administrator") || User.IsInRole("Admin");

            if (!isAdmin)
            {
                var currentUserId = GetCurrentUserId();
                if (!currentUserId.HasValue) return Unauthorized();
                query = query.Where(l => l.UserId == currentUserId.Value);
            }
            else if (!isSuperAdmin)
            {
                var tenantId = User.FindFirst("TenantId")?.Value ?? User.FindFirst("tenant_id")?.Value;
                if (!string.IsNullOrWhiteSpace(tenantId))
                {
                    var trimmed = tenantId.Trim();
                    query = query.Where(l => l.TenantId == trimmed);
                }
            }

            var history = await query
                .OrderByDescending(l => l.LoginAt)
                .Take(safeLimit)
                .Select(l => new LoginHistoryResponseDto
                {
                    Id = l.Id,
                    UserId = l.UserId,
                    Email = l.Email,
                    Identifier = l.Identifier,
                    LoginAt = l.LoginAt,
                    Status = l.Status,
                    IpAddress = l.IpAddress,
                    UserAgent = l.UserAgent,
                    RememberMe = l.RememberMe,
                    FailureReason = l.FailureReason,
                    TenantId = l.TenantId,
                    CompanyName = l.CompanyName
                })
                .ToListAsync();

            return Ok(history);
        }

        private int? GetCurrentUserId()
        {
            var idClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            return int.TryParse(idClaim, out var parsed) ? parsed : null;
        }

        private static List<string> GetEffectivePermissions(User user)
            => EffectivePermissionResolver.Resolve(user, activeRolesOnly: true).EffectivePermissions;

        private static List<string> GetDeniedPermissions(User user)
            => EffectivePermissionResolver.Resolve(user, activeRolesOnly: true).DenyPermissions;

        private static UserInfoDto BuildUserInfo(
            User user,
            List<string> roles,
            List<string> permissions,
            List<string>? deniedPermissions = null,
            List<int>? allowedFarmIds = null)
        {
            return new UserInfoDto
            {
                Id = user.Id,
                UserCode = user.UserCode,
                Name = user.Name,
                Email = user.Email,
                MobileNumber = user.MobileNumber,
                ProfilePhoto = user.ProfilePhoto,
                TenantId = user.TenantId,
                CompanyId = user.CompanyId,
                FarmerId = user.FarmerId,
                IsActive = user.IsActive,
                IsPrimaryOwner = user.IsPrimaryOwner,
                LastLoginAt = user.LastLoginAt,
                Roles = roles,
                Permissions = permissions,
                DeniedPermissions = deniedPermissions ?? new List<string>(),
                AllowedFarmIds = allowedFarmIds ?? new List<int>()
            };
        }

        private async Task<string> IssueRefreshTokenAsync(int userId, bool rememberMe, string? familyId = null)
        {
            var tokenValue = _tokenService.GenerateRefreshToken();
            var refreshToken = new RefreshToken
            {
                UserId = userId,
                Token = _tokenService.HashRefreshToken(tokenValue),
                ExpiresAt = DateTime.UtcNow.AddDays(rememberMe ? 30 : 7),
                RememberMe = rememberMe,
                TokenFamilyId = string.IsNullOrWhiteSpace(familyId) ? Guid.NewGuid().ToString("N") : familyId,
                IsRevoked = false,
                CreatedAt = DateTime.UtcNow
            };
            _context.RefreshTokens.Add(refreshToken);
            await _context.SaveChangesAsync();
            return tokenValue;
        }

        private async Task RevokeAllUserRefreshTokensAsync(int userId)
        {
            var activeTokens = await _context.RefreshTokens
                .Where(rt => rt.UserId == userId && !rt.IsRevoked)
                .ToListAsync();

            foreach (var rt in activeTokens)
            {
                rt.IsRevoked = true;
            }
        }

        private async Task<string> GenerateUniqueUserCodeAsync()
        {
            var existingCodes = await _context.Users
                .IgnoreQueryFilters()
                .Select(u => u.UserCode)
                .ToListAsync();

            var codeSet = new HashSet<string>(existingCodes.Where(c => !string.IsNullOrEmpty(c)), StringComparer.OrdinalIgnoreCase);

            int maxNum = 0;
            foreach (var code in codeSet)
            {
                if (code.StartsWith("USR-", StringComparison.OrdinalIgnoreCase))
                {
                    if (int.TryParse(code.Substring(4), out int parsed) && parsed > maxNum)
                    {
                        maxNum = parsed;
                    }
                }
            }

            int candidateNum = Math.Max(maxNum + 1, codeSet.Count + 1);
            string candidate = $"USR-{candidateNum:D3}";
            while (codeSet.Contains(candidate))
            {
                candidateNum++;
                candidate = $"USR-{candidateNum:D3}";
            }

            return candidate;
        }

        private async Task RecordLoginHistoryAsync(
            int? userId,
            string identifier,
            string? email,
            bool isSuccess,
            string ipAddress,
            string userAgent,
            bool rememberMe,
            string? failureReason,
            string? tenantId = null,
            string? companyName = null,
            string? statusOverride = null)
        {
            try
            {
                var entry = new LoginHistory
                {
                    UserId = userId,
                    Identifier = identifier,
                    Email = email ?? (identifier.Contains('@') ? identifier : null),
                    LoginAt = DateTime.UtcNow,
                    Status = statusOverride ?? (isSuccess ? "Success" : "Failed"),
                    IpAddress = ipAddress,
                    UserAgent = userAgent.Length > 300 ? userAgent.Substring(0, 300) : userAgent,
                    RememberMe = rememberMe,
                    FailureReason = failureReason,
                    TenantId = tenantId,
                    CompanyName = companyName
                };
                _context.LoginHistories.Add(entry);
                await _context.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to write login history log.");
            }
        }
    }
}

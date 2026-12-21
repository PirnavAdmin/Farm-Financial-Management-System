using System.Diagnostics;
using AgriMan.Api.Data;
using AgriMan.Api.DTOs;
using AgriMan.Api.Models;
using AgriMan.Api.Services;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Controllers.SuperAdmin
{
    [ApiController]
    [Authorize(Policy = "SuperAdminOnly")]
    [Route("api/v1/super-admin")]
    [Route("api/super-admin")]
    [Produces("application/json")]
    public class SuperAdminController : ControllerBase
    {
        private readonly ApplicationDbContext _authDb;
        private readonly FarmDbContext _farmDb;
        private readonly IPasswordHasher _passwordHasher;
        private readonly IAuditService _auditService;
        private readonly IEmailService _emailService;
        private readonly ISmsService _smsService;

        public SuperAdminController(
            ApplicationDbContext authDb,
            FarmDbContext farmDb,
            IPasswordHasher passwordHasher,
            IAuditService auditService,
            IEmailService emailService,
            ISmsService smsService)
        {
            _authDb = authDb;
            _farmDb = farmDb;
            _passwordHasher = passwordHasher;
            _auditService = auditService;
            _emailService = emailService;
            _smsService = smsService;
        }

        // =========================================================================
        // 1. DASHBOARD KPIs
        // =========================================================================
        [HttpGet("dashboard")]
        public async Task<IActionResult> GetDashboard(CancellationToken ct)
        {
            var companies = await _authDb.Companies.AsNoTracking().ToListAsync(ct);
            var totalUsers = await _authDb.Users.AsNoTracking().CountAsync(ct);
            var activeUsers = await _authDb.Users.AsNoTracking().CountAsync(u => u.IsActive, ct);
            var activeFarmOwners = await _authDb.Users.AsNoTracking()
                .CountAsync(u => u.IsActive && (u.IsPrimaryOwner || u.UserRoles.Any(ur => ur.Role.Name == "Farm Owner")), ct);

            var recentCompanies = companies
                .OrderByDescending(c => c.CreatedAt)
                .Take(8)
                .Select(c => new { c.Id, c.Code, c.Name, c.Type, c.Status, c.OwnerName, c.Email, c.RegistrationDate })
                .ToList();

            var recentActivity = await _authDb.AuditLogs.AsNoTracking()
                .OrderByDescending(a => a.CreatedAt)
                .Take(15)
                .Select(a => new { a.Id, a.ActorName, a.Action, a.EntityType, a.EntityId, a.Details, a.CompanyName, a.CreatedAt })
                .ToListAsync(ct);

            return Ok(new
            {
                totalCompanies = companies.Count,
                activeCompanies = companies.Count(c => c.Status.Equals("Active", StringComparison.OrdinalIgnoreCase)),
                suspendedCompanies = companies.Count(c => c.Status.Equals("Suspended", StringComparison.OrdinalIgnoreCase)),
                pendingApprovals = companies.Count(c => c.Status.Equals("Pending Approval", StringComparison.OrdinalIgnoreCase)),
                totalUsers,
                activeUsers,
                activeFarmOwners,
                statusDistribution = companies.GroupBy(c => c.Status).Select(g => new { status = g.Key, count = g.Count() }).ToList(),
                recentCompanies,
                recentActivity
            });
        }

        // =========================================================================
        // 2. COMPANIES / TENANTS MANAGEMENT
        // =========================================================================
        [HttpGet("companies")]
        public async Task<IActionResult> GetCompanies(
            [FromQuery] string? search = null,
            [FromQuery] string? type = null,
            [FromQuery] string? status = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20,
            CancellationToken ct = default)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var query = _authDb.Companies.AsNoTracking().AsQueryable();
            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(c => c.Name.ToLower().Contains(s) || c.Code.ToLower().Contains(s)
                    || (c.OwnerName != null && c.OwnerName.ToLower().Contains(s))
                    || (c.Email != null && c.Email.ToLower().Contains(s)));
            }
            if (!string.IsNullOrWhiteSpace(type) && !type.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                var t = type.Trim().ToLower();
                query = query.Where(c => c.Type.ToLower() == t);
            }
            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLower();
                query = query.Where(c => c.Status.ToLower() == st);
            }

            var totalCount = await query.CountAsync(ct);
            var items = await query.OrderByDescending(c => c.CreatedAt)
                .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);

            var companyCodes = items.Select(c => c.Code).ToList();
            var userCounts = await _authDb.Users.AsNoTracking()
                .Where(u => u.TenantId != null && companyCodes.Contains(u.TenantId))
                .GroupBy(u => u.TenantId!)
                .Select(g => new { TenantId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.TenantId, x => x.Count, ct);

            return Ok(new
            {
                items = items.Select(c => new
                {
                    c.Id, c.Code, c.Name, c.Type, c.RegistrationNumber, c.OwnerUserId, c.OwnerName,
                    c.Email, c.Phone, c.AltContact, c.Address, c.Village, c.Mandal, c.District, c.State,
                    c.Country, c.PinCode, c.TaxNumber, c.FinancialYear, c.Currency, c.Timezone, c.Status,
                    c.RegistrationDate, c.LogoUrl, c.CreatedAt, c.UpdatedAt,
                    userCount = userCounts.TryGetValue(c.Code, out var cnt) ? cnt : 0
                }),
                totalCount, page, pageSize
            });
        }

        [HttpGet("companies/{id:int}")]
        public async Task<IActionResult> GetCompanyById(int id, CancellationToken ct)
        {
            var c = await _authDb.Companies.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
            if (c == null) return NotFound(new { message = $"Company {id} not found." });

            var users = await _authDb.Users.AsNoTracking()
                .Where(u => u.CompanyId == c.Id || u.TenantId == c.Code)
                .Select(u => new { u.Id, u.UserCode, u.Name, u.Email, u.MobileNumber, u.IsActive, u.IsPrimaryOwner })
                .ToListAsync(ct);

            return Ok(new { company = c, userCount = users.Count, users });
        }

        [HttpPost("companies")]
        public async Task<IActionResult> CreateCompany([FromBody] UpsertCompanyRequest dto, CancellationToken ct)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Name))
                return BadRequest(new { message = "Company name is required." });

            var existingCount = await _authDb.Companies.CountAsync(ct);
            var code = string.IsNullOrWhiteSpace(dto.Code) ? $"CMP-{(existingCount + 1):D3}" : dto.Code.Trim().ToUpperInvariant();
            while (await _authDb.Companies.AnyAsync(c => c.Code == code, ct))
            {
                existingCount++;
                code = $"CMP-{(existingCount + 1):D3}";
            }

            var created = await SettingsControllerHelper.ExecuteInTransactionAsync(_authDb, async () =>
            {
                var company = new Company
                {
                    Code = code,
                    Name = dto.Name.Trim(),
                    Type = string.IsNullOrWhiteSpace(dto.Type) ? "Organization" : dto.Type.Trim(),
                    RegistrationNumber = dto.RegistrationNumber?.Trim(),
                    OwnerName = dto.OwnerName?.Trim(),
                    Email = dto.Email?.Trim(),
                    Phone = dto.Phone?.Trim(),
                    AltContact = dto.AltContact?.Trim(),
                    Address = dto.Address?.Trim(),
                    Village = dto.Village?.Trim(),
                    Mandal = dto.Mandal?.Trim(),
                    District = dto.District?.Trim(),
                    State = dto.State?.Trim(),
                    Country = string.IsNullOrWhiteSpace(dto.Country) ? "India" : dto.Country.Trim(),
                    PinCode = dto.PinCode?.Trim(),
                    TaxNumber = dto.TaxNumber?.Trim(),
                    FinancialYear = string.IsNullOrWhiteSpace(dto.FinancialYear) ? "2026-2027" : dto.FinancialYear.Trim(),
                    Currency = string.IsNullOrWhiteSpace(dto.Currency) ? "INR" : dto.Currency.Trim(),
                    Timezone = string.IsNullOrWhiteSpace(dto.Timezone) ? "Asia/Kolkata" : dto.Timezone.Trim(),
                    Status = string.IsNullOrWhiteSpace(dto.Status) ? "Active" : dto.Status.Trim(),
                    LogoUrl = dto.LogoUrl?.Trim(),
                    RegistrationDate = DateTime.UtcNow,
                    CreatedAt = DateTime.UtcNow
                };

                _authDb.Companies.Add(company);
                await _authDb.SaveChangesAsync(ct);

                // Optional transactional onboarding of primary Farm Owner user
                if (!string.IsNullOrWhiteSpace(dto.OwnerEmail) && !string.IsNullOrWhiteSpace(dto.OwnerPassword))
                {
                    var normalizedEmail = dto.OwnerEmail.Trim().ToLowerInvariant();
                    if (!await _authDb.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == normalizedEmail, ct))
                    {
                        var userCount = await _authDb.Users.IgnoreQueryFilters().CountAsync(ct);
                        var userCode = $"USR-{(userCount + 1):D3}";
                        while (await _authDb.Users.IgnoreQueryFilters().AnyAsync(u => u.UserCode == userCode, ct))
                        {
                            userCount++;
                            userCode = $"USR-{(userCount + 1):D3}";
                        }

                        var ownerUser = new User
                        {
                            UserCode = userCode,
                            Name = string.IsNullOrWhiteSpace(dto.OwnerName) ? company.Name + " Owner" : dto.OwnerName.Trim(),
                            Email = dto.OwnerEmail.Trim(),
                            MobileNumber = dto.OwnerPhone?.Trim() ?? dto.Phone?.Trim(),
                            PasswordHash = _passwordHasher.HashPassword(dto.OwnerPassword),
                            IsActive = company.Status.Equals("Active", StringComparison.OrdinalIgnoreCase),
                            TenantId = company.Code,
                            CompanyId = company.Id,
                            AccountType = "Company",
                            IsPrimaryOwner = true,
                            CreatedAt = DateTime.UtcNow
                        };
                        _authDb.Users.Add(ownerUser);
                        await _authDb.SaveChangesAsync(ct);

                        var ownerRole = await _authDb.Roles.FirstOrDefaultAsync(r => r.Name == "Farm Owner", ct)
                            ?? await _authDb.Roles.FirstOrDefaultAsync(r => r.Name == "Administrator", ct);
                        if (ownerRole != null)
                        {
                            _authDb.UserRoles.Add(new UserRole { UserId = ownerUser.Id, RoleId = ownerRole.Id });
                        }
                        company.OwnerUserId = ownerUser.Id;
                        company.OwnerName = ownerUser.Name;
                        await _authDb.SaveChangesAsync(ct);
                    }
                }

                return company;
            });

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "CREATE", "Company", created.Id.ToString(), $"Created company '{created.Name}' ({created.Code}).", ip);

            return StatusCode(StatusCodes.Status201Created, created);
        }

        [HttpPut("companies/{id:int}")]
        public async Task<IActionResult> UpdateCompany(int id, [FromBody] UpsertCompanyRequest dto, CancellationToken ct)
        {
            var company = await _authDb.Companies.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (company == null) return NotFound(new { message = $"Company {id} not found." });

            if (!string.IsNullOrWhiteSpace(dto.Name)) company.Name = dto.Name.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Type)) company.Type = dto.Type.Trim();
            if (dto.RegistrationNumber != null) company.RegistrationNumber = dto.RegistrationNumber.Trim();
            if (dto.OwnerName != null) company.OwnerName = dto.OwnerName.Trim();
            if (dto.Email != null) company.Email = dto.Email.Trim();
            if (dto.Phone != null) company.Phone = dto.Phone.Trim();
            if (dto.AltContact != null) company.AltContact = dto.AltContact.Trim();
            if (dto.Address != null) company.Address = dto.Address.Trim();
            if (dto.Village != null) company.Village = dto.Village.Trim();
            if (dto.Mandal != null) company.Mandal = dto.Mandal.Trim();
            if (dto.District != null) company.District = dto.District.Trim();
            if (dto.State != null) company.State = dto.State.Trim();
            if (dto.Country != null) company.Country = dto.Country.Trim();
            if (dto.PinCode != null) company.PinCode = dto.PinCode.Trim();
            if (dto.TaxNumber != null) company.TaxNumber = dto.TaxNumber.Trim();
            if (!string.IsNullOrWhiteSpace(dto.FinancialYear)) company.FinancialYear = dto.FinancialYear.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Currency)) company.Currency = dto.Currency.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Timezone)) company.Timezone = dto.Timezone.Trim();
            if (!string.IsNullOrWhiteSpace(dto.Status)) company.Status = dto.Status.Trim();
            if (dto.LogoUrl != null) company.LogoUrl = dto.LogoUrl.Trim();
            company.UpdatedAt = DateTime.UtcNow;

            await _authDb.SaveChangesAsync(ct);

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "Company", company.Id.ToString(), $"Updated company '{company.Name}'.", ip);

            return Ok(company);
        }

        [HttpPatch("companies/{id:int}/status")]
        public async Task<IActionResult> UpdateCompanyStatus(int id, [FromBody] CompanyStatusRequest dto, CancellationToken ct)
        {
            var company = await _authDb.Companies.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (company == null) return NotFound(new { message = $"Company {id} not found." });

            var allowed = new[] { "Active", "Pending Approval", "Suspended" };
            var nextStatus = allowed.FirstOrDefault(s => s.Equals(dto?.Status?.Trim(), StringComparison.OrdinalIgnoreCase));
            if (nextStatus == null) return BadRequest(new { message = "Status must be Active, Pending Approval, or Suspended." });

            company.Status = nextStatus;
            company.UpdatedAt = DateTime.UtcNow;

            if (nextStatus == "Suspended")
            {
                var tenantUserIds = await _authDb.Users
                    .Where(u => u.CompanyId == company.Id || u.TenantId == company.Code)
                    .Select(u => u.Id)
                    .ToListAsync(ct);
                if (tenantUserIds.Count > 0)
                {
                    var tokens = await _authDb.RefreshTokens
                        .Where(rt => tenantUserIds.Contains(rt.UserId) && !rt.IsRevoked)
                        .ToListAsync(ct);
                    foreach (var t in tokens) { t.IsRevoked = true; t.RevokedAt = DateTime.UtcNow; }
                }
            }

            await _authDb.SaveChangesAsync(ct);

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "UPDATE", "Company", company.Id.ToString(), $"Changed company '{company.Name}' status to '{nextStatus}'.", ip);

            return Ok(new { success = true, id = company.Id, status = company.Status });
        }

        // =========================================================================
        // 3. CROSS-TENANT USERS MANAGEMENT
        // =========================================================================
        [HttpGet("users")]
        public async Task<IActionResult> GetAllUsers(
            [FromQuery] int? companyId = null,
            [FromQuery] string? role = null,
            [FromQuery] string? status = null,
            [FromQuery] string? search = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20,
            CancellationToken ct = default)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);

            var query = _authDb.Users.AsNoTracking()
                .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
                .AsQueryable();

            if (companyId.HasValue) query = query.Where(u => u.CompanyId == companyId.Value);
            if (!string.IsNullOrWhiteSpace(role) && !role.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                var r = role.Trim().ToLower();
                query = query.Where(u => u.UserRoles.Any(ur => ur.Role.Name.ToLower() == r));
            }
            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                if (status.Equals("active", StringComparison.OrdinalIgnoreCase)) query = query.Where(u => u.IsActive);
                else if (status.Equals("inactive", StringComparison.OrdinalIgnoreCase)) query = query.Where(u => !u.IsActive);
            }
            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(u => u.Name.ToLower().Contains(s) || u.Email.ToLower().Contains(s) || u.UserCode.ToLower().Contains(s));
            }

            var totalCount = await query.CountAsync(ct);
            var users = await query.OrderByDescending(u => u.CreatedAt).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
            var companyMap = await _authDb.Companies.AsNoTracking().ToDictionaryAsync(c => c.Id, c => c.Name, ct);

            return Ok(new
            {
                items = users.Select(u => new
                {
                    u.Id, u.UserCode, u.Name, u.Email, u.MobileNumber, u.AltContact, u.IsActive,
                    status = u.IsActive ? "Active" : "Inactive",
                    u.TenantId, u.CompanyId,
                    companyName = u.CompanyId.HasValue && companyMap.TryGetValue(u.CompanyId.Value, out var cname) ? cname : null,
                    u.AccountType, u.IsPrimaryOwner, u.LastLoginAt, u.CreatedAt,
                    roles = u.UserRoles.Where(ur => ur.Role != null).Select(ur => ur.Role.Name).ToList()
                }),
                totalCount, page, pageSize
            });
        }

        [HttpPost("users")]
        public async Task<IActionResult> CreateCrossTenantUser([FromBody] CreateUserDto dto, CancellationToken ct)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Name) || string.IsNullOrWhiteSpace(dto.Email) || string.IsNullOrWhiteSpace(dto.Password) || dto.Password.Length < 8)
                return BadRequest(new { message = "Name, valid email, and password (min 8 chars) are required." });

            var cleanEmail = dto.Email.Trim().ToLowerInvariant();
            if (await _authDb.Users.IgnoreQueryFilters().AnyAsync(u => u.Email.ToLower() == cleanEmail, ct))
                return BadRequest(new { message = $"Email '{dto.Email}' is already registered." });

            string? tenantId = dto.TenantId?.Trim();
            if (dto.CompanyId.HasValue)
            {
                var comp = await _authDb.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dto.CompanyId.Value, ct);
                if (comp == null) return BadRequest(new { message = $"Company {dto.CompanyId} not found." });
                tenantId ??= comp.Code;
            }

            var count = await _authDb.Users.IgnoreQueryFilters().CountAsync(ct);
            var code = $"USR-{(count + 1):D3}";
            while (await _authDb.Users.IgnoreQueryFilters().AnyAsync(u => u.UserCode == code, ct))
            {
                count++;
                code = $"USR-{(count + 1):D3}";
            }

            var user = new User
            {
                UserCode = code,
                Name = dto.Name.Trim(),
                Email = dto.Email.Trim(),
                MobileNumber = dto.MobileNumber?.Trim(),
                PasswordHash = _passwordHasher.HashPassword(dto.Password),
                IsActive = dto.IsActive ?? true,
                TenantId = tenantId,
                CompanyId = dto.CompanyId,
                FarmerId = dto.FarmerId,
                AccountType = string.IsNullOrWhiteSpace(dto.AccountType) ? (dto.CompanyId.HasValue ? "Company" : "Individual") : dto.AccountType.Trim(),
                AltContact = dto.AltContact?.Trim(),
                IsPrimaryOwner = dto.IsPrimaryOwner ?? false,
                CreatedAt = DateTime.UtcNow
            };
            _authDb.Users.Add(user);
            await _authDb.SaveChangesAsync(ct);

            var requestedRole = !string.IsNullOrWhiteSpace(dto.Role) ? dto.Role.Trim() : (dto.Roles?.FirstOrDefault() ?? "Viewer");
            var role = await _authDb.Roles.FirstOrDefaultAsync(r => r.Name.ToLower() == requestedRole.ToLower(), ct)
                ?? await _authDb.Roles.FirstOrDefaultAsync(r => r.Name == "Viewer", ct);
            if (role != null)
            {
                _authDb.UserRoles.Add(new UserRole { UserId = user.Id, RoleId = role.Id });
                await _authDb.SaveChangesAsync(ct);
            }

            return StatusCode(StatusCodes.Status201Created, new { user.Id, user.UserCode, user.Name, user.Email, user.TenantId, user.CompanyId, user.IsActive });
        }

        [HttpPatch("users/{id:int}/status")]
        public async Task<IActionResult> UpdateCrossTenantUserStatus(int id, [FromBody] UpdateUserStatusDto dto, CancellationToken ct)
        {
            var user = await _authDb.Users.FirstOrDefaultAsync(u => u.Id == id, ct);
            if (user == null) return NotFound(new { message = $"User {id} not found." });

            user.IsActive = dto.IsActive;
            user.UpdatedAt = DateTime.UtcNow;
            if (!dto.IsActive)
            {
                var tokens = await _authDb.RefreshTokens.Where(rt => rt.UserId == id && !rt.IsRevoked).ToListAsync(ct);
                foreach (var t in tokens) { t.IsRevoked = true; t.RevokedAt = DateTime.UtcNow; }
            }
            await _authDb.SaveChangesAsync(ct);
            return Ok(new { success = true, id = user.Id, isActive = user.IsActive });
        }

        // =========================================================================
        // 4. ROLE PERMISSION MATRIX (9 MODULES x 4 CRUD ACTIONS)
        // =========================================================================
        [HttpGet("roles/matrix")]
        public async Task<IActionResult> GetRolePermissionMatrix(CancellationToken ct)
        {
            var modules = new[] { "Dashboard", "Masters", "Agriculture", "Finance", "Inventory", "Sales", "Reports", "Notifications", "Settings" };
            var actions = new[] { "View", "Create", "Edit", "Delete" };

            var roles = await _authDb.Roles.AsNoTracking()
                .Include(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
                .OrderBy(r => r.Id)
                .ToListAsync(ct);

            var matrix = roles.Select(r =>
            {
                var permSet = r.RolePermissions.Where(rp => rp.Permission != null).Select(rp => rp.Permission.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
                var moduleFlags = modules.ToDictionary(
                    m => m,
                    m => actions.ToDictionary(a => a, a => permSet.Contains($"{m}.{a}")));
                return new { roleId = r.Id, roleName = r.Name, r.Description, r.IsActive, matrix = moduleFlags };
            });

            return Ok(new { modules, actions, roles = matrix });
        }

        [HttpPut("roles/matrix")]
        public async Task<IActionResult> UpdateRolePermissionMatrix([FromBody] RoleMatrixUpdateRequest dto, CancellationToken ct)
        {
            if (dto == null || dto.RoleId <= 0 || dto.Matrix == null)
                return BadRequest(new { message = "RoleId and Matrix are required." });

            var role = await _authDb.Roles.Include(r => r.RolePermissions).FirstOrDefaultAsync(r => r.Id == dto.RoleId, ct);
            if (role == null) return NotFound(new { message = $"Role {dto.RoleId} not found." });

            var allPerms = await _authDb.Permissions.ToListAsync(ct);
            var permByName = allPerms.ToDictionary(p => p.Name, StringComparer.OrdinalIgnoreCase);

            var targetPermIds = new HashSet<int>();
            foreach (var (module, actionMap) in dto.Matrix)
            {
                foreach (var (action, enabled) in actionMap)
                {
                    if (!enabled) continue;
                    var key = $"{module}.{action}";
                    if (!permByName.TryGetValue(key, out var perm))
                    {
                        perm = new Permission { Name = key, Module = module, Description = $"{action} access for {module}" };
                        _authDb.Permissions.Add(perm);
                        await _authDb.SaveChangesAsync(ct);
                        permByName[key] = perm;
                    }
                    targetPermIds.Add(perm.Id);
                }
            }

            _authDb.RolePermissions.RemoveRange(role.RolePermissions.ToList());
            foreach (var pid in targetPermIds)
            {
                _authDb.RolePermissions.Add(new RolePermission { RoleId = role.Id, PermissionId = pid });
            }
            await _authDb.SaveChangesAsync(ct);

            var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1";
            var (actorId, actorName) = _auditService.GetActorFromPrincipal(User);
            await _auditService.LogActionAsync(actorId, actorName, "ASSIGN_PERMISSIONS", "Role", role.Id.ToString(), $"Updated permission matrix for role '{role.Name}' ({targetPermIds.Count} permissions).", ip);

            return Ok(new { success = true, roleId = role.Id, permissionCount = targetPermIds.Count });
        }

        // =========================================================================
        // 5. MODULE FEATURE FLAGS
        // =========================================================================
        [HttpGet("modules")]
        public async Task<IActionResult> GetModules(CancellationToken ct)
        {
            var modules = await _authDb.PlatformModules.AsNoTracking().OrderBy(m => m.Id).ToListAsync(ct);
            var tenantCounts = await _authDb.TenantModules.AsNoTracking()
                .Where(tm => tm.IsEnabled)
                .GroupBy(tm => tm.ModuleKey)
                .Select(g => new { Key = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Key, x => x.Count, ct);
            var totalCompanies = await _authDb.Companies.AsNoTracking().CountAsync(ct);

            return Ok(modules.Select(m => new
            {
                m.Id, m.ModuleKey, m.Name, m.Description, m.Category, m.IsGloballyEnabled, m.UpdatedAt,
                enabledTenants = m.IsGloballyEnabled ? totalCompanies : (tenantCounts.TryGetValue(m.ModuleKey, out var c) ? c : 0)
            }));
        }

        [HttpPatch("modules/{moduleKey}")]
        public async Task<IActionResult> ToggleModule(string moduleKey, [FromBody] ModuleToggleRequest dto, CancellationToken ct)
        {
            var mod = await _authDb.PlatformModules.FirstOrDefaultAsync(m => m.ModuleKey == moduleKey, ct);
            if (mod == null) return NotFound(new { message = $"Module '{moduleKey}' not found." });

            if (dto.CompanyId.HasValue)
            {
                var tm = await _authDb.TenantModules.FirstOrDefaultAsync(x => x.CompanyId == dto.CompanyId.Value && x.ModuleKey == moduleKey, ct);
                if (tm == null)
                {
                    tm = new TenantModule { CompanyId = dto.CompanyId.Value, ModuleKey = moduleKey, IsEnabled = dto.IsEnabled, UpdatedAt = DateTime.UtcNow };
                    _authDb.TenantModules.Add(tm);
                }
                else
                {
                    tm.IsEnabled = dto.IsEnabled;
                    tm.UpdatedAt = DateTime.UtcNow;
                }
            }
            else
            {
                mod.IsGloballyEnabled = dto.IsEnabled;
                mod.UpdatedAt = DateTime.UtcNow;
            }

            await _authDb.SaveChangesAsync(ct);
            return Ok(new { success = true, moduleKey, isEnabled = dto.IsEnabled, companyId = dto.CompanyId });
        }

        // =========================================================================
        // 6. GLOBAL AGRICULTURAL MASTER CATALOGS (SOIL, IRRIGATION, CROPS, UNITS)
        // =========================================================================
        [HttpGet("catalogs/{type}")]
        public async Task<IActionResult> GetCatalog(string type, CancellationToken ct)
        {
            switch (type.Trim().ToLowerInvariant())
            {
                case "soil-types":
                case "soils":
                    return Ok(await _farmDb.SoilTypes.AsNoTracking().OrderBy(s => s.Name).ToListAsync(ct));
                case "irrigation-sources":
                case "irrigation":
                    return Ok(await _farmDb.IrrigationSources.AsNoTracking().OrderBy(s => s.Name).ToListAsync(ct));
                case "units":
                    return Ok(await _farmDb.Units.AsNoTracking().OrderBy(u => u.Name).ToListAsync(ct));
                case "crops":
                    return Ok(await _farmDb.Crops.AsNoTracking().Where(c => c.TenantId == null).OrderBy(c => c.CropName).ToListAsync(ct));
                default:
                    return BadRequest(new { message = "Supported catalog types: soil-types, irrigation-sources, units, crops." });
            }
        }

        [HttpPost("catalogs/{type}")]
        public async Task<IActionResult> CreateCatalogItem(string type, [FromBody] CatalogItemRequest dto, CancellationToken ct)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Name))
                return BadRequest(new { message = "Name is required." });

            switch (type.Trim().ToLowerInvariant())
            {
                case "soil-types":
                case "soils":
                    var soil = new SoilType { Name = dto.Name.Trim(), Description = dto.Description?.Trim() };
                    _farmDb.SoilTypes.Add(soil);
                    await _farmDb.SaveChangesAsync(ct);
                    return StatusCode(StatusCodes.Status201Created, soil);

                case "irrigation-sources":
                case "irrigation":
                    var irr = new IrrigationSource { Name = dto.Name.Trim(), Description = dto.Description?.Trim() };
                    _farmDb.IrrigationSources.Add(irr);
                    await _farmDb.SaveChangesAsync(ct);
                    return StatusCode(StatusCodes.Status201Created, irr);

                case "units":
                    var unit = new Units { Name = dto.Name.Trim(), ShortCode = string.IsNullOrWhiteSpace(dto.Code) ? dto.Name.Trim()[..Math.Min(5, dto.Name.Trim().Length)].ToUpperInvariant() : dto.Code.Trim(), IsActive = dto.IsActive ?? true };
                    _farmDb.Units.Add(unit);
                    await _farmDb.SaveChangesAsync(ct);
                    return StatusCode(StatusCodes.Status201Created, unit);

                case "crops":
                    var crop = new Crop
                    {
                        CropCode = string.IsNullOrWhiteSpace(dto.Code) ? $"CRP-{DateTime.UtcNow:HHmmss}" : dto.Code.Trim(),
                        CropName = dto.Name.Trim(),
                        CropType = dto.Category?.Trim() ?? "Kharif",
                        Status = (dto.IsActive ?? true) ? "Active" : "Inactive",
                        TenantId = null,
                        CreatedAt = DateTime.UtcNow
                    };
                    _farmDb.Crops.Add(crop);
                    await _farmDb.SaveChangesAsync(ct);
                    return StatusCode(StatusCodes.Status201Created, crop);

                default:
                    return BadRequest(new { message = "Supported catalog types: soil-types, irrigation-sources, units, crops." });
            }
        }

        // =========================================================================
        // 7. INTEGRATIONS
        // =========================================================================
        [HttpGet("integrations")]
        public async Task<IActionResult> GetIntegrations(CancellationToken ct)
        {
            var items = await _authDb.IntegrationConfigs.AsNoTracking().OrderBy(i => i.Id).ToListAsync(ct);
            return Ok(items);
        }

        [HttpPut("integrations/{key}")]
        public async Task<IActionResult> UpdateIntegration(string key, [FromBody] IntegrationUpdateRequest dto, CancellationToken ct)
        {
            var item = await _authDb.IntegrationConfigs.FirstOrDefaultAsync(i => i.Key == key, ct);
            if (item == null) return NotFound(new { message = $"Integration '{key}' not found." });

            if (!string.IsNullOrWhiteSpace(dto.Provider)) item.Provider = dto.Provider.Trim();
            if (dto.IsEnabled.HasValue) item.IsEnabled = dto.IsEnabled.Value;
            if (!string.IsNullOrWhiteSpace(dto.Status)) item.Status = dto.Status.Trim();
            if (dto.EndpointUrl != null) item.EndpointUrl = dto.EndpointUrl.Trim();
            if (dto.ConfigJson != null) item.ConfigJson = dto.ConfigJson;
            item.UpdatedAt = DateTime.UtcNow;

            await _authDb.SaveChangesAsync(ct);
            return Ok(item);
        }

        [HttpPost("integrations/{key}/test")]
        public async Task<IActionResult> TestIntegration(string key, CancellationToken ct)
        {
            var item = await _authDb.IntegrationConfigs.FirstOrDefaultAsync(i => i.Key == key, ct);
            if (item == null) return NotFound(new { message = $"Integration '{key}' not found." });

            bool ok;
            string result;
            if (key.Equals("smtp_email", StringComparison.OrdinalIgnoreCase))
            {
                ok = await _emailService.SendEmailAsync("healthcheck@agriman.in", "AGRIMAN SMTP Test", "Test connectivity", false);
                result = ok ? "SMTP connection verified." : "SMTP credentials not configured or connection failed.";
            }
            else if (key.Equals("sms_otp", StringComparison.OrdinalIgnoreCase))
            {
                ok = await _smsService.SendOtpSmsAsync("+910000000000", "HealthCheck", "000000", ct);
                result = ok ? "SMS webhook reachable." : "SMS gateway webhook not configured.";
            }
            else
            {
                ok = item.IsEnabled;
                result = ok ? "Integration is enabled and ready." : "Integration is currently disabled.";
            }

            item.LastTestedAt = DateTime.UtcNow;
            item.LastTestResult = result;
            item.Status = ok ? "Active" : "Not Configured";
            item.UpdatedAt = DateTime.UtcNow;
            await _authDb.SaveChangesAsync(ct);

            return Ok(new { success = ok, key, status = item.Status, result, testedAt = item.LastTestedAt });
        }

        // =========================================================================
        // 8. LIVE SYSTEM MONITORING / TELEMETRY
        // =========================================================================
        [HttpGet("monitoring")]
        public async Task<IActionResult> GetMonitoring(CancellationToken ct)
        {
            var sw = Stopwatch.StartNew();
            var dbHealthy = await _authDb.Database.CanConnectAsync(ct);
            sw.Stop();

            var now = DateTime.UtcNow;
            var activeSessions = await _authDb.RefreshTokens.AsNoTracking()
                .Where(rt => !rt.IsRevoked && rt.ExpiresAt > now)
                .Select(rt => rt.UserId)
                .Distinct()
                .CountAsync(ct);

            var proc = Process.GetCurrentProcess();
            var failedLoginsLast24h = await _authDb.LoginHistories.AsNoTracking()
                .CountAsync(l => l.Status != "Success" && l.LoginAt >= now.AddHours(-24), ct);

            return Ok(new
            {
                status = dbHealthy ? "Healthy" : "Degraded",
                databaseHealthy = dbHealthy,
                dbPingMs = sw.ElapsedMilliseconds,
                activeUsers = activeSessions,
                failedLoginsLast24h,
                memoryMb = Math.Round(proc.WorkingSet64 / (1024.0 * 1024.0), 2),
                uptimeSeconds = Math.Round((DateTime.UtcNow - proc.StartTime.ToUniversalTime()).TotalSeconds, 0),
                timestampUtc = now
            });
        }

        // =========================================================================
        // 9. PLATFORM SETTINGS
        // =========================================================================
        [HttpGet("settings")]
        public async Task<IActionResult> GetPlatformSettings(CancellationToken ct)
        {
            var list = await _authDb.PlatformSettings.AsNoTracking().OrderBy(s => s.Key).ToListAsync(ct);
            return Ok(new
            {
                items = list,
                map = list.ToDictionary(s => s.Key, s => s.Value)
            });
        }

        [HttpPut("settings")]
        public async Task<IActionResult> UpdatePlatformSettings([FromBody] Dictionary<string, string> updates, CancellationToken ct)
        {
            if (updates == null || updates.Count == 0)
                return BadRequest(new { message = "Settings map is required." });

            var existing = await _authDb.PlatformSettings.ToListAsync(ct);
            var byKey = existing.ToDictionary(s => s.Key, StringComparer.OrdinalIgnoreCase);

            foreach (var (key, value) in updates)
            {
                if (string.IsNullOrWhiteSpace(key)) continue;
                var cleanKey = key.Trim();
                if (byKey.TryGetValue(cleanKey, out var item))
                {
                    item.Value = value ?? string.Empty;
                    item.UpdatedAt = DateTime.UtcNow;
                }
                else
                {
                    _authDb.PlatformSettings.Add(new PlatformSetting
                    {
                        Key = cleanKey,
                        Value = value ?? string.Empty,
                        UpdatedAt = DateTime.UtcNow
                    });
                }
            }

            await _authDb.SaveChangesAsync(ct);
            return Ok(new { success = true, updatedCount = updates.Count });
        }

        // =========================================================================
        // 10. PLATFORM-WIDE AUDIT LOGS & LOGIN HISTORY
        // =========================================================================
        [HttpGet("audit-logs")]
        public async Task<IActionResult> GetPlatformAuditLogs([FromQuery] string? tenantId = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);
            var q = _authDb.AuditLogs.AsNoTracking().AsQueryable();
            if (!string.IsNullOrWhiteSpace(tenantId)) q = q.Where(a => a.TenantId == tenantId.Trim());
            var totalCount = await q.CountAsync(ct);
            var items = await q.OrderByDescending(a => a.CreatedAt).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
            return Ok(new { items, totalCount, page, pageSize });
        }

        [HttpGet("login-history")]
        public async Task<IActionResult> GetPlatformLoginHistory([FromQuery] string? status = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 100);
            var q = _authDb.LoginHistories.AsNoTracking().AsQueryable();
            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLower();
                q = q.Where(l => l.Status.ToLower() == st);
            }
            var totalCount = await q.CountAsync(ct);
            var items = await q.OrderByDescending(l => l.LoginAt).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
            return Ok(new { items, totalCount, page, pageSize });
        }
    }

    public class UpsertCompanyRequest
    {
        public string? Code { get; set; }
        public string Name { get; set; } = string.Empty;
        public string? Type { get; set; }
        public string? RegistrationNumber { get; set; }
        public string? OwnerName { get; set; }
        public string? OwnerEmail { get; set; }
        public string? OwnerPhone { get; set; }
        public string? OwnerPassword { get; set; }
        public string? Email { get; set; }
        public string? Phone { get; set; }
        public string? AltContact { get; set; }
        public string? Address { get; set; }
        public string? Village { get; set; }
        public string? Mandal { get; set; }
        public string? District { get; set; }
        public string? State { get; set; }
        public string? Country { get; set; }
        public string? PinCode { get; set; }
        public string? TaxNumber { get; set; }
        public string? FinancialYear { get; set; }
        public string? Currency { get; set; }
        public string? Timezone { get; set; }
        public string? Status { get; set; }
        public string? LogoUrl { get; set; }
    }

    public class CompanyStatusRequest { public string Status { get; set; } = string.Empty; }
    public class RoleMatrixUpdateRequest { public int RoleId { get; set; } public Dictionary<string, Dictionary<string, bool>> Matrix { get; set; } = new(); }
    public class ModuleToggleRequest { public bool IsEnabled { get; set; } public int? CompanyId { get; set; } }
    public class CatalogItemRequest { public string? Code { get; set; } public string Name { get; set; } = string.Empty; public string? Description { get; set; } public string? Category { get; set; } public bool? IsActive { get; set; } }
    public class IntegrationUpdateRequest { public string? Provider { get; set; } public bool? IsEnabled { get; set; } public string? Status { get; set; } public string? EndpointUrl { get; set; } public string? ConfigJson { get; set; } }
}

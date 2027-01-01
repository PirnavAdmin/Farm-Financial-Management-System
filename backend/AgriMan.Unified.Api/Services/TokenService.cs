using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using AgriMan.Api.Models;
using Microsoft.IdentityModel.Tokens;

namespace AgriMan.Api.Services
{
    public interface ITokenService
    {
        (string Token, DateTime ExpiresAt) GenerateAccessToken(User user, List<string> roles, bool rememberMe, IEnumerable<int>? allowedFarmIds = null);
        string GenerateRefreshToken();
        string HashRefreshToken(string rawToken);
    }

    public class TokenService : ITokenService
    {
        private readonly IConfiguration _configuration;
        private readonly IHostEnvironment? _environment;

        public TokenService(IConfiguration configuration, IHostEnvironment? environment = null)
        {
            _configuration = configuration;
            _environment = environment;
        }

        public (string Token, DateTime ExpiresAt) GenerateAccessToken(User user, List<string> roles, bool rememberMe, IEnumerable<int>? allowedFarmIds = null)
        {
            var jwtKey = _configuration["Jwt:Key"] ?? Environment.GetEnvironmentVariable("AGRIMAN_JWT_KEY");
            if (string.IsNullOrWhiteSpace(jwtKey))
            {
                if (_environment != null && !_environment.IsDevelopment())
                {
                    throw new InvalidOperationException("Jwt:Key (or AGRIMAN_JWT_KEY) must be configured in non-development environments.");
                }
                jwtKey = "AGRIMAN_DEV_ONLY_EPHEMERAL_SIGNING_KEY_DO_NOT_USE_IN_PROD_2026!";
            }
            var issuer = _configuration["Jwt:Issuer"] ?? "AGRIMAN_API";
            var audience = _configuration["Jwt:Audience"] ?? "AGRIMAN_Frontend";

            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
            var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new List<Claim>
            {
                new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(JwtRegisteredClaimNames.Email, user.Email),
                new Claim(ClaimTypes.Email, user.Email),
                new Claim(ClaimTypes.Name, user.Name),
                new Claim("UserCode", user.UserCode)
            };

            if (!string.IsNullOrEmpty(user.MobileNumber))
            {
                claims.Add(new Claim(ClaimTypes.MobilePhone, user.MobileNumber));
            }

            if (!string.IsNullOrWhiteSpace(user.TenantId))
            {
                var trimmedTenant = user.TenantId.Trim();
                claims.Add(new Claim("TenantId", trimmedTenant));
                claims.Add(new Claim("tenant_id", trimmedTenant));
            }

            if (user.CompanyId.HasValue && user.CompanyId.Value > 0)
            {
                claims.Add(new Claim("CompanyId", user.CompanyId.Value.ToString()));
            }

            if (user.FarmerId.HasValue && user.FarmerId.Value > 0)
            {
                var farmerIdStr = user.FarmerId.Value.ToString();
                claims.Add(new Claim("FarmerId", farmerIdStr));
                claims.Add(new Claim("farmer_id", farmerIdStr));
            }

            if (user.IsPrimaryOwner)
            {
                claims.Add(new Claim("is_primary_owner", "true"));
            }

            if (allowedFarmIds != null)
            {
                var idsCsv = string.Join(",", allowedFarmIds.Where(id => id > 0).Distinct().OrderBy(id => id));
                claims.Add(new Claim("allowed_farm_ids", idsCsv));
            }

            foreach (var role in roles)
            {
                claims.Add(new Claim(ClaimTypes.Role, role));
            }

            // Keep stateless access tokens short-lived regardless of RememberMe; RememberMe extends refresh token TTL.
            var configuredMinutes = double.TryParse(_configuration["Jwt:AccessTokenExpirationMinutes"], out var mins) && mins > 0
                ? Math.Clamp(mins, 5, 60)
                : 30;
            var expiration = DateTime.UtcNow.AddMinutes(configuredMinutes);

            var token = new JwtSecurityToken(
                issuer: issuer,
                audience: audience,
                claims: claims,
                expires: expiration,
                signingCredentials: credentials
            );

            return (new JwtSecurityTokenHandler().WriteToken(token), expiration);
        }

        public string GenerateRefreshToken()
        {
            var randomBytes = RandomNumberGenerator.GetBytes(64);
            return Convert.ToBase64String(randomBytes);
        }

        public string HashRefreshToken(string rawToken)
        {
            var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken ?? string.Empty));
            return Convert.ToHexString(bytes).ToLowerInvariant();
        }
    }
}

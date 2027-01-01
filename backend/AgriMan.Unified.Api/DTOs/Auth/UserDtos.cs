using System.ComponentModel.DataAnnotations;

namespace AgriMan.Api.DTOs
{
    public class UserStatsDto
    {
        public int TotalUsers { get; set; }
        public int ActiveUsers { get; set; }
        public int InactiveUsers { get; set; }
    }

    public class UserListItemDto
    {
        public int Id { get; set; }
        public string UserCode { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string FullName => Name;
        public string Email { get; set; } = string.Empty;
        public string? MobileNumber { get; set; }
        public string? PhoneNumber => MobileNumber;
        public string Role { get; set; } = "User";
        public string PrimaryRole => Role;
        public List<string> Roles { get; set; } = new();
        public List<string> Permissions { get; set; } = new();
        public List<string> DirectPermissions { get; set; } = new();
        public List<string> DeniedPermissions { get; set; } = new();
        public List<string> RolePermissions { get; set; } = new();
        public List<string> EffectivePermissions { get; set; } = new();
        public List<int> AllowedFarmIds { get; set; } = new();
        public bool IsActive { get; set; } = true;
        public string Status { get; set; } = "Active";
        public DateTime? LastLoginAt { get; set; }
        public string? LastLogin { get; set; }
        public string? LastLoginFormatted => LastLogin;
        public string? ProfilePhoto { get; set; }
        public string? Photo => ProfilePhoto;
        public string? TenantId { get; set; }
        public int? CompanyId { get; set; }
        public int? FarmerId { get; set; }
        public string AccountType { get; set; } = "Individual";
        public string? AltContact { get; set; }
        public bool IsPrimaryOwner { get; set; }
        public string Initials => string.Join("", (Name ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries).Select(s => s[0])).ToUpper();
    }

    public class UserListResponseDto
    {
        public UserStatsDto Stats { get; set; } = new();
        public List<UserListItemDto> Users { get; set; } = new();
        public List<UserListItemDto> Items => Users;
        public int TotalCount { get; set; }
        public int Page { get; set; } = 1;
        public int PageSize { get; set; } = 10;
        public int TotalPages => PageSize > 0 ? (int)Math.Ceiling(TotalCount / (double)PageSize) : 1;
    }

    public class CreateUserDto
    {
        [Required(ErrorMessage = "Name is required.")]
        public string Name { get; set; } = string.Empty;

        [Required(ErrorMessage = "Email is required.")]
        [EmailAddress(ErrorMessage = "Please provide a valid email address.")]
        public string Email { get; set; } = string.Empty;

        public string? MobileNumber { get; set; }

        public int? RoleId { get; set; }

        public string? Role { get; set; }

        public List<string>? Roles { get; set; }

        public List<string>? Permissions { get; set; }
        public List<string>? DenyPermissions { get; set; }
        public List<int>? FarmIds { get; set; }
        public List<int>? AllowedFarmIds { get; set; }

        public bool? IsActive { get; set; }

        public string? TenantId { get; set; }
        public int? CompanyId { get; set; }
        public int? FarmerId { get; set; }
        public string? AccountType { get; set; }
        public string? AltContact { get; set; }
        public bool? IsPrimaryOwner { get; set; }

        [Required(ErrorMessage = "Password is required.")]
        [MinLength(8, ErrorMessage = "Password must be at least 8 characters long.")]
        public string Password { get; set; } = string.Empty;
    }

    public class UpdateUserDto
    {
        public string? Name { get; set; }
        public string? Email { get; set; }
        public string? MobileNumber { get; set; }
        public int? RoleId { get; set; }
        public string? Role { get; set; }
        public List<string>? Roles { get; set; }
        public List<string>? Permissions { get; set; }
        public List<string>? DenyPermissions { get; set; }
        public List<int>? FarmIds { get; set; }
        public List<int>? AllowedFarmIds { get; set; }
        public bool? IsActive { get; set; }
        public string? TenantId { get; set; }
        public int? CompanyId { get; set; }
        public int? FarmerId { get; set; }
        public string? AccountType { get; set; }
        public string? AltContact { get; set; }
        public bool? IsPrimaryOwner { get; set; }
    }

    public class UpdateUserStatusDto
    {
        public bool IsActive { get; set; }
    }

    public class AssignUserRolesDto
    {
        public List<int>? RoleIds { get; set; }
        public List<string>? Roles { get; set; }
    }

    public class PermissionOverrideDto
    {
        public int? PermissionId { get; set; }
        public string? Permission { get; set; }
        public string? Name { get; set; }
        public string Effect { get; set; } = "Allow"; // "Allow" | "Deny"
    }

    public class AssignUserPermissionsDto
    {
        // Legacy additive Allow fields (kept for full backwards compatibility)
        public List<int>? PermissionIds { get; set; }
        public List<string>? Permissions { get; set; }

        // Explicit Allow / Deny override fields
        public List<int>? AllowPermissionIds { get; set; }
        public List<string>? AllowPermissions { get; set; }
        public List<int>? DenyPermissionIds { get; set; }
        public List<string>? DenyPermissions { get; set; }
        public List<PermissionOverrideDto>? Overrides { get; set; }
    }

    public class AssignUserFarmsDto
    {
        public List<int>? FarmIds { get; set; }
        public List<int>? AllowedFarmIds { get; set; }

        public List<int> ResolvedFarmIds =>
            (FarmIds ?? AllowedFarmIds ?? new List<int>())
                .Where(id => id > 0)
                .Distinct()
                .OrderBy(id => id)
                .ToList();
    }

    public class AssignedFarmItemDto
    {
        public int Id { get; set; }
        public int FarmId { get; set; }
        public string FarmName { get; set; } = string.Empty;
        public string Village { get; set; } = string.Empty;
        public string Mandal { get; set; } = string.Empty;
        public string District { get; set; } = string.Empty;
        public string Status { get; set; } = "Active";
        public DateTime? AssignedAt { get; set; }
    }

    public class UserFarmAssignmentsResponseDto
    {
        public int UserId { get; set; }
        public string? TenantId { get; set; }
        public bool IsUnrestrictedOwner { get; set; }
        public List<int> AllowedFarmIds { get; set; } = new();
        public List<AssignedFarmItemDto> Farms { get; set; } = new();
    }

    public class UploadUserPhotoDto
    {
        public string? ProfilePhoto { get; set; }
        public string? Base64Image { get; set; }
        public string? Photo { get; set; }
    }
}

using System.ComponentModel.DataAnnotations;

namespace AgriMan.Unified.Api.DTOs.SuperAdmin;

// ─── Dashboard ───────────────────────────────────────────────────────────────

public class SuperAdminDashboardDto
{
    public int TotalCompanies { get; set; }
    public int ActiveCompanies { get; set; }
    public int SuspendedCompanies { get; set; }
    public int PendingApprovals { get; set; }
    public int OrganizationCompanies { get; set; }
    public int IndividualCompanies { get; set; }
    public int TotalUsers { get; set; }
    public int ActiveFarmOwners { get; set; }
    public int IndividualUsers { get; set; }
    public List<SuperAdminCompanyDto> RecentCompanies { get; set; } = new();
    public List<SuperAdminActivityItemDto> RecentActivity { get; set; } = new();
}

public class SuperAdminActivityItemDto
{
    public int Id { get; set; }
    public string Text { get; set; } = string.Empty;
    public string Meta { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

// ─── Companies ───────────────────────────────────────────────────────────────

public class SuperAdminCompanyDto
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string TenantId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Type { get; set; } = "Organization";
    public string? RegistrationNumber { get; set; }
    public int? OwnerUserId { get; set; }
    public string OwnerName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? AltContact { get; set; }
    public string Address { get; set; } = string.Empty;
    public string? PhotoName { get; set; }
    public string RegistrationDate { get; set; } = string.Empty;
    public string Status { get; set; } = "Pending Approval";
    public string? StatusReason { get; set; }
    public int UserCount { get; set; }
    public int EnabledModuleCount { get; set; }
    public DateTime? ApprovedAt { get; set; }
    public List<string>? EnabledModuleKeys { get; set; }
}

public class SuperAdminCompaniesSummaryDto
{
    public int TotalRegisteredAccounts { get; set; }
    public int ActiveAccounts { get; set; }
    public int InactiveOrSuspendedAccounts { get; set; }
    public int InactiveAccounts { get; set; }
    public int SuspendedAccounts { get; set; }
    public int PendingApprovalAccounts { get; set; }
    public int TotalFarmOwners { get; set; }
}

public class IndividualOnboardingDto
{
    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Mobile { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? AltContact { get; set; }

    [Required, MaxLength(500)]
    public string Address { get; set; } = string.Empty;

    [MaxLength(255)]
    public string? PhotoName { get; set; }

    [MinLength(6)]
    public string? Password { get; set; }
}

public class CompanyOnboardingDto
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(80)]
    public string? RegistrationNumber { get; set; }

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Phone { get; set; } = string.Empty;

    [Required, MaxLength(500)]
    public string Address { get; set; } = string.Empty;
}

public class OwnerOnboardingDto
{
    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Mobile { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? AltContact { get; set; }

    [MaxLength(255)]
    public string? PhotoName { get; set; }

    [MinLength(6)]
    public string? Password { get; set; }
}

public class OnboardingLandParcelDto
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string SurveyNumber { get; set; } = string.Empty;

    public decimal TotalArea { get; set; }

    [MaxLength(50)]
    public string AreaUnit { get; set; } = "Acres";

    [MaxLength(50)]
    public string OwnershipType { get; set; } = "Owned"; // Owned | Leased-in | Leased-out

    [MaxLength(100)]
    public string? LandUsage { get; set; }

    [MaxLength(500)]
    public string? Remarks { get; set; }
}

public class OnboardingFarmDto
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    public decimal? TotalArea { get; set; }

    [MaxLength(50)]
    public string AreaUnit { get; set; } = "Acres";

    [MaxLength(300)]
    public string? Address { get; set; }

    [MaxLength(10)]
    public string? PinCode { get; set; }

    [MaxLength(100)]
    public string? Village { get; set; }

    [MaxLength(100)]
    public string? Mandal { get; set; }

    [MaxLength(100)]
    public string? District { get; set; }

    [MaxLength(100)]
    public string? State { get; set; }

    public List<OnboardingLandParcelDto> Parcels { get; set; } = new();
}

public class OnboardingFarmResultDto
{
    public string FarmCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public decimal TotalAreaAcres { get; set; }
    public int ParcelCount { get; set; }
}

public class OnboardingLandSummaryDto
{
    public int TotalFarms { get; set; }
    public int TotalParcels { get; set; }
    public decimal OwnedAcres { get; set; }
    public decimal LeasedInAcres { get; set; }
    public decimal LeasedOutAcres { get; set; }
    public decimal OperationalAcres { get; set; }
}

public class CreateSuperAdminCompanyRequestDto
{
    [Required]
    public string RegistrationType { get; set; } = "company"; // "individual" | "company"

    public IndividualOnboardingDto? Individual { get; set; }
    public CompanyOnboardingDto? Company { get; set; }
    public OwnerOnboardingDto? Owner { get; set; }
    public List<OnboardingFarmDto>? Farms { get; set; }
    public bool AutoApprove { get; set; } = false;
}

public class UpdateSuperAdminCompanyRequestDto
{
    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? Type { get; set; }

    [MaxLength(80)]
    public string? RegistrationNumber { get; set; }

    [Required, MaxLength(120)]
    public string OwnerName { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Phone { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? AltContact { get; set; }

    [Required, MaxLength(500)]
    public string Address { get; set; } = string.Empty;
}

public class UpdateCompanyStatusRequestDto
{
    [Required]
    public string Status { get; set; } = "Active"; // "Active" | "Suspended" | "Pending Approval"

    [MaxLength(500)]
    public string? Reason { get; set; }
}

public class CreateCompanyResultDto
{
    public SuperAdminCompanyDto Company { get; set; } = new();
    public SuperAdminUserDto OwnerUser { get; set; } = new();
    public bool TempPasswordIssued { get; set; }
}

public class ToggleCompanyModuleRequestDto
{
    public bool IsEnabled { get; set; }
}

// ─── Users ───────────────────────────────────────────────────────────────────

public class SuperAdminUserDto
{
    public int Id { get; set; }
    public string UserCode { get; set; } = string.Empty;
    public string AccountType { get; set; } = "Company";
    public int? CompanyId { get; set; }
    public string? TenantId { get; set; }
    public string CompanyName { get; set; } = "Unassigned";
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Mobile { get; set; } = string.Empty;
    public string? AltContact { get; set; }
    public string Role { get; set; } = "Viewer";
    public bool IsPrimaryOwner { get; set; }
    public string Status { get; set; } = "Active";
    public string LastLogin { get; set; } = "Never";
    public DateTime CreatedAt { get; set; }
}

public class CreateSuperAdminUserRequestDto
{
    public string AccountType { get; set; } = "company"; // "individual" | "company"

    public int? CompanyId { get; set; }

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(25)]
    public string Mobile { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? AltContact { get; set; }

    [Required, MaxLength(50)]
    public string Role { get; set; } = "Farm Manager";

    public string Status { get; set; } = "Active";

    [MinLength(6)]
    public string? Password { get; set; }
}

public class UpdateSuperAdminUserRequestDto
{
    public int? CompanyId { get; set; }

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(150)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(25)]
    public string Mobile { get; set; } = string.Empty;

    [MaxLength(30)]
    public string? AltContact { get; set; }

    [Required, MaxLength(50)]
    public string Role { get; set; } = "Viewer";
}

public class UpdateUserStatusRequestDto
{
    public bool IsActive { get; set; }
}

// ─── Roles & Permission Matrix ───────────────────────────────────────────────

public class RoleModuleActionsDto
{
    public bool View { get; set; }
    public bool Create { get; set; }
    public bool Edit { get; set; }
    public bool Delete { get; set; }
}

public class SuperAdminRoleDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public int UserCount { get; set; }
    public Dictionary<string, RoleModuleActionsDto> Permissions { get; set; } = new();
}

public class SuperAdminRolesResponseDto
{
    public List<PermissionModuleMetaDto> Modules { get; set; } = new();
    public List<SuperAdminRoleDto> Roles { get; set; } = new();
}

public class PermissionModuleMetaDto
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
}

public class UpdateRolePermissionToggleDto
{
    [Required]
    public string ModuleKey { get; set; } = string.Empty;

    [Required]
    public string Action { get; set; } = string.Empty; // view | create | edit | delete

    public bool Allowed { get; set; }
}

public class UpdateRolePermissionsMatrixDto
{
    [Required]
    public Dictionary<string, RoleModuleActionsDto> Permissions { get; set; } = new();
}

// ─── Modules ─────────────────────────────────────────────────────────────────

public class ModuleCompanyAccessDto
{
    public int CompanyId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public bool Assigned { get; set; }
    public bool EffectiveEnabled { get; set; }
}

public class SuperAdminModuleDto
{
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool Enabled { get; set; }
    public int Tenants { get; set; }
    public int TotalCompanies { get; set; }
    public bool? CompanyAssigned { get; set; }
    public bool? CompanyEnabled { get; set; }
    public bool IsProtected { get; set; }
    public int SortOrder { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public List<string> Submodules { get; set; } = new();
    public List<string> Dependencies { get; set; } = new();
    public List<string> Dependents { get; set; } = new();
    public List<ModuleCompanyAccessDto> AssignedCompanies { get; set; } = new();
}

public class TogglePlatformModuleRequestDto
{
    public bool Enabled { get; set; }
}

// ─── Agricultural Master Data ────────────────────────────────────────────────

public class AgriDataItemDto
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
    public string Status { get; set; } = "Active";
}

public class SaveAgriDataItemRequestDto
{
    [Required, MaxLength(50)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(250)]
    public string? Details { get; set; }
}

public class ToggleAgriDataStatusRequestDto
{
    public bool IsActive { get; set; }
}

// ─── Integrations ────────────────────────────────────────────────────────────

public class SuperAdminIntegrationDto
{
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty;
    public string Status { get; set; } = "Not Configured";
    public string Description { get; set; } = string.Empty;
    public bool IsEnabled { get; set; }
    public DateTime? LastCheckedAt { get; set; }
}

public class UpdateIntegrationRequestDto
{
    [MaxLength(120)]
    public string? Provider { get; set; }

    public bool? IsEnabled { get; set; }
}

// ─── System Monitoring ───────────────────────────────────────────────────────

public class SystemMonitoringDto
{
    public string Status { get; set; } = "Healthy";
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;
    public string Database { get; set; } = "agriman_db";
    public string Engine { get; set; } = "MySQL 8";
    public long DbResponseTimeMs { get; set; }
    public int ActiveUsersOnline { get; set; }
    public int TotalCompanies { get; set; }
    public int ActiveCompanies { get; set; }
    public int TotalUsers { get; set; }
    public double MemoryUsageMb { get; set; }
    public long UptimeSeconds { get; set; }
    public string Environment { get; set; } = string.Empty;
    public Dictionary<string, IEnumerable<string>> AppliedMigrations { get; set; } = new();
    public Dictionary<string, int> RecordCounts { get; set; } = new();
}

// ─── Audit Logs & Login History ──────────────────────────────────────────────

public class SuperAdminAuditLogDto
{
    public int Id { get; set; }
    public string Timestamp { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public int? ActorUserId { get; set; }
    public string Actor { get; set; } = "System";
    public string Tenant { get; set; } = "Global";
    public string Action { get; set; } = string.Empty;
    public string Target { get; set; } = string.Empty;
    public string? Details { get; set; }
    public string Ip { get; set; } = string.Empty;
}

public class SuperAdminLoginHistoryDto
{
    public int Id { get; set; }
    public string Timestamp { get; set; } = string.Empty;
    public DateTime LoginAt { get; set; }
    public int? UserId { get; set; }
    public string User { get; set; } = string.Empty;
    public string Tenant { get; set; } = "—";
    public string Status { get; set; } = string.Empty;
    public string Ip { get; set; } = string.Empty;
    public string Note { get; set; } = string.Empty;
}

public class SuperAdminPagedResultDto<T>
{
    public List<T> Items { get; set; } = new();
    public int TotalCount { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
    public SuperAdminCompaniesSummaryDto? Summary { get; set; }
}

// ─── Platform Settings ───────────────────────────────────────────────────────

public class PlatformSettingsDto
{
    [Required, MaxLength(40)]
    public string OtpChannel { get; set; } = "sms-email";

    [Range(1, 120)]
    public int OtpExpiryMinutes { get; set; } = 15;

    [Range(1, 720)]
    public int SessionTimeoutHours { get; set; } = 8;

    [Required, MaxLength(16)]
    public string DefaultLanguage { get; set; } = "en";

    public bool AllowSelfRegistration { get; set; } = true;
    public bool RequireCompanyApproval { get; set; } = true;
    public bool MaintenanceMode { get; set; } = false;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

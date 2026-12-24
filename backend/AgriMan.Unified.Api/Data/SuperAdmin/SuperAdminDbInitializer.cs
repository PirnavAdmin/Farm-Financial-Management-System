using AgriMan.Api.Data;
using AgriMan.Api.Models;
using AgriMan.Unified.Api.Models.SuperAdmin;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Data.SuperAdmin;

public static class SuperAdminDbInitializer
{
    public static readonly (string Key, string Label)[] PermissionModules =
    {
        ("dashboard", "Dashboard"),
        ("masters", "Masters (Farmers, Farms, Crops, Products, Suppliers)"),
        ("agriculture", "Agriculture (Seasons, Activities, Labour, Machinery)"),
        ("finance", "Finance (Income, Expenses, Payments, Receipts, Loans, Bank)"),
        ("inventory", "Inventory (Purchases & Stock)"),
        ("sales", "Sales (Customers, Sales, Receivables)"),
        ("reports", "Reports"),
        ("notifications", "Notifications"),
        ("settings", "Settings (Users, Roles, Company, Activity History)")
    };

    public static readonly string[] PermissionActions = { "view", "create", "edit", "delete" };

    public static readonly Dictionary<string, string> RoleDescriptions = new(StringComparer.OrdinalIgnoreCase)
    {
        ["SuperAdmin"] = "Platform-wide administrator managing companies, modules, users, and system health.",
        ["Administrator"] = "Full access to all system features and settings.",
        ["Farm Owner"] = "Primary company administrator who manages the AGRIMAN company account, users, and operations.",
        ["Farm Manager"] = "Coordinates daily farm operations, crops, labour, machinery, and inventory.",
        ["Manager"] = "Can manage farm operations, inventory, and users.",
        ["Accountant"] = "Manages income, expenses, payments, receipts, loans, and financial reports.",
        ["Field Supervisor"] = "Oversees field activities, attendance, and input consumption.",
        ["Field Staff"] = "Records assigned field tasks and daily work updates.",
        ["Viewer"] = "Read-only access to dashboards and permitted reports."
    };

    public static async Task InitializeAsync(ApplicationDbContext context)
    {
        if (context.Database.IsRelational())
        {
            await EnsureSchemaAsync(context);
        }

        // 1. Seed platform roles (never touches existing accounts/passwords)
        var rolesToEnsure = new[]
        {
            ("SuperAdmin", RoleDescriptions["SuperAdmin"]),
            ("Farm Owner", RoleDescriptions["Farm Owner"]),
            ("Farm Manager", RoleDescriptions["Farm Manager"])
        };

        var existingRoleNames = new HashSet<string>(
            await context.Roles.Select(r => r.Name.ToLower()).ToListAsync(),
            StringComparer.OrdinalIgnoreCase);

        var addedRoles = false;
        foreach (var (name, desc) in rolesToEnsure)
        {
            if (!existingRoleNames.Contains(name.ToLower()))
            {
                context.Roles.Add(new Role { Name = name, Description = desc, IsActive = true, CreatedAt = DateTime.UtcNow });
                addedRoles = true;
            }
        }
        if (addedRoles)
        {
            await context.SaveChangesAsync();
        }

        // 2. Seed canonical module CRUD permissions (<module>.<action>)
        var existingPermNames = new HashSet<string>(
            await context.Permissions.Select(p => p.Name.ToLower()).ToListAsync(),
            StringComparer.OrdinalIgnoreCase);

        var addedPerms = false;
        foreach (var mod in PermissionModules)
        {
            foreach (var act in PermissionActions)
            {
                var permName = $"{mod.Key}.{act}";
                if (!existingPermNames.Contains(permName))
                {
                    context.Permissions.Add(new Permission
                    {
                        Name = permName,
                        Module = mod.Key,
                        Description = $"{char.ToUpperInvariant(act[0])}{act[1..]} access for {mod.Label}"
                    });
                    addedPerms = true;
                }
            }
        }
        if (addedPerms)
        {
            await context.SaveChangesAsync();
        }

        // Ensure SuperAdmin & Administrator hold all permissions
        var allPermIds = await context.Permissions.Select(p => p.Id).ToListAsync();
        foreach (var adminRoleName in new[] { "SuperAdmin", "Administrator" })
        {
            var role = await context.Roles.FirstOrDefaultAsync(r => r.Name == adminRoleName);
            if (role == null) continue;
            var currentPermIds = new HashSet<int>(
                await context.RolePermissions.Where(rp => rp.RoleId == role.Id).Select(rp => rp.PermissionId).ToListAsync());
            var missing = allPermIds.Where(pid => !currentPermIds.Contains(pid))
                .Select(pid => new RolePermission { RoleId = role.Id, PermissionId = pid })
                .ToList();
            if (missing.Count > 0)
            {
                context.RolePermissions.AddRange(missing);
                await context.SaveChangesAsync();
            }
        }

        // Seed default CRUD matrix for Farm Owner if it has no module permissions yet
        var farmOwnerRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "Farm Owner");
        if (farmOwnerRole != null)
        {
            var hasPerms = await context.RolePermissions.AnyAsync(rp => rp.RoleId == farmOwnerRole.Id);
            if (!hasPerms)
            {
                var perms = await context.Permissions
                    .Where(p => p.Name.StartsWith("dashboard.") || p.Name.StartsWith("masters.") ||
                                p.Name.StartsWith("agriculture.") || p.Name.StartsWith("finance.") ||
                                p.Name.StartsWith("inventory.") || p.Name.StartsWith("sales.") ||
                                p.Name.StartsWith("notifications.") || p.Name.StartsWith("settings.") ||
                                p.Name == "reports.view")
                    .Select(p => p.Id)
                    .ToListAsync();
                context.RolePermissions.AddRange(perms.Select(pid => new RolePermission { RoleId = farmOwnerRole.Id, PermissionId = pid }));
                await context.SaveChangesAsync();
            }
        }

        // 3. Seed platform modules
        var defaultModules = new[]
        {
            new PlatformModule { Key = "dashboard", Name = "Dashboard", Description = "Summary cards, trends, and quick snapshots.", IsEnabled = true, SortOrder = 1 },
            new PlatformModule { Key = "masters", Name = "Masters", Description = "Farmers, farms, land ownership, crops, products, and suppliers.", IsEnabled = true, SortOrder = 2 },
            new PlatformModule { Key = "agriculture", Name = "Agriculture Operations", Description = "Crop seasons, activities, labour, and machinery usage.", IsEnabled = true, SortOrder = 3 },
            new PlatformModule { Key = "finance", Name = "Finance & Accounting", Description = "Income, expenses, payments, receipts, loans, and bank accounts.", IsEnabled = true, SortOrder = 4 },
            new PlatformModule { Key = "inventory", Name = "Inventory & Purchases", Description = "Purchases, stock in/out, transfers, adjustments, and low stock.", IsEnabled = true, SortOrder = 5 },
            new PlatformModule { Key = "sales", Name = "Sales & Receivables", Description = "Customers, sales records, collections, and market prices.", IsEnabled = true, SortOrder = 6 },
            new PlatformModule { Key = "reports", Name = "Reports", Description = "Financial, crop, and stock reports with export options.", IsEnabled = true, SortOrder = 7 },
            new PlatformModule { Key = "notifications", Name = "Notifications", Description = "Low stock, overdue payment, and operational alerts.", IsEnabled = true, SortOrder = 8 },
            new PlatformModule { Key = "docImport", Name = "Document Import", Description = "Import helper for PDF, Word, and scanned documents.", IsEnabled = false, SortOrder = 9 }
        };

        var existingModKeys = new HashSet<string>(
            await context.PlatformModules.Select(m => m.Key.ToLower()).ToListAsync(),
            StringComparer.OrdinalIgnoreCase);

        var addedMods = false;
        foreach (var mod in defaultModules)
        {
            if (!existingModKeys.Contains(mod.Key.ToLower()))
            {
                mod.UpdatedAt = DateTime.UtcNow;
                context.PlatformModules.Add(mod);
                addedMods = true;
            }
        }
        if (addedMods)
        {
            await context.SaveChangesAsync();
        }

        // Backfill missing company-module rows for pre-existing companies using current platform defaults
        // without altering any explicit existing company overrides.
        var allCompanies = await context.TenantCompanies
            .Select(c => c.Id)
            .ToListAsync();
        if (allCompanies.Count > 0)
        {
            var platformMods = await context.PlatformModules.AsNoTracking().ToListAsync();
            var existingPairs = (await context.CompanyModules
                .AsNoTracking()
                .Select(cm => new { cm.CompanyId, Key = cm.ModuleKey.ToLower() })
                .ToListAsync())
                .Select(x => $"{x.CompanyId}:{x.Key}")
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            var missingCompanyModules = new List<CompanyModule>();
            foreach (var cid in allCompanies)
            {
                foreach (var pm in platformMods)
                {
                    if (!existingPairs.Contains($"{cid}:{pm.Key.ToLower()}"))
                    {
                        missingCompanyModules.Add(new CompanyModule
                        {
                            CompanyId = cid,
                            ModuleKey = pm.Key,
                            IsEnabled = pm.IsEnabled,
                            UpdatedAt = DateTime.UtcNow
                        });
                    }
                }
            }

            if (missingCompanyModules.Count > 0)
            {
                context.CompanyModules.AddRange(missingCompanyModules);
                await context.SaveChangesAsync();
            }
        }

        // 4. Seed platform integrations
        var defaultIntegrations = new[]
        {
            new PlatformIntegration { Key = "sms", Name = "SMS OTP Service", Provider = "Twilio / MSG91 / AWS SNS", Status = "Not Configured", Description = "Sends mobile-number OTP codes for Forgot Password.", IsEnabled = false },
            new PlatformIntegration { Key = "smtp", Name = "Email Service", Provider = "SMTP Server", Status = "Pending", Description = "Sends email OTP codes and system notifications.", IsEnabled = false },
            new PlatformIntegration { Key = "mandi", Name = "Market Price Feed", Provider = "Manual + Refresh", Status = "Connected", Description = "Provides daily crop price references.", IsEnabled = true },
            new PlatformIntegration { Key = "webhooks", Name = "External Alerts", Provider = "None", Status = "Not Configured", Description = "Sends company updates to external tools.", IsEnabled = false }
        };

        var existingIntKeys = new HashSet<string>(
            await context.PlatformIntegrations.Select(i => i.Key.ToLower()).ToListAsync(),
            StringComparer.OrdinalIgnoreCase);

        var addedInts = false;
        foreach (var item in defaultIntegrations)
        {
            if (!existingIntKeys.Contains(item.Key.ToLower()))
            {
                item.UpdatedAt = DateTime.UtcNow;
                context.PlatformIntegrations.Add(item);
                addedInts = true;
            }
        }
        if (addedInts)
        {
            await context.SaveChangesAsync();
        }

        // 5. Seed singleton platform settings
        if (!await context.PlatformSettings.AnyAsync())
        {
            context.PlatformSettings.Add(new PlatformSetting
            {
                SingletonKey = 1,
                OtpChannel = "sms-email",
                OtpExpiryMinutes = 15,
                SessionTimeoutHours = 8,
                DefaultLanguage = "en",
                AllowSelfRegistration = true,
                RequireCompanyApproval = true,
                MaintenanceMode = false,
                UpdatedAt = DateTime.UtcNow
            });
            await context.SaveChangesAsync();
        }
    }

    private static async Task EnsureSchemaAsync(ApplicationDbContext context)
    {
        var ddl = new[]
        {
            @"CREATE TABLE IF NOT EXISTS `tenant_companies` (
                `Id` INT AUTO_INCREMENT PRIMARY KEY,
                `Code` VARCHAR(30) NOT NULL,
                `TenantId` VARCHAR(64) NOT NULL,
                `Name` VARCHAR(150) NOT NULL,
                `Type` VARCHAR(30) NOT NULL DEFAULT 'Organization',
                `RegistrationNumber` VARCHAR(80) NULL,
                `OwnerUserId` INT NULL,
                `OwnerName` VARCHAR(120) NOT NULL,
                `Email` VARCHAR(150) NOT NULL,
                `Phone` VARCHAR(30) NOT NULL,
                `AltContact` VARCHAR(30) NULL,
                `Address` VARCHAR(500) NOT NULL,
                `PhotoName` VARCHAR(255) NULL,
                `Status` VARCHAR(30) NOT NULL DEFAULT 'Pending Approval',
                `StatusReason` VARCHAR(500) NULL,
                `RegistrationDate` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                `ApprovedAt` DATETIME(6) NULL,
                `ApprovedByUserId` INT NULL,
                `IsDeleted` TINYINT(1) NOT NULL DEFAULT 0,
                `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                `UpdatedAt` DATETIME(6) NULL,
                UNIQUE KEY `IX_tenant_companies_Code` (`Code`),
                UNIQUE KEY `IX_tenant_companies_TenantId` (`TenantId`),
                INDEX `IX_tenant_companies_OwnerUserId` (`OwnerUserId`),
                CONSTRAINT `FK_tenant_companies_users_OwnerUserId` FOREIGN KEY (`OwnerUserId`) REFERENCES `users` (`Id`) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",

            @"CREATE TABLE IF NOT EXISTS `platform_modules` (
                `Id` INT AUTO_INCREMENT PRIMARY KEY,
                `Key` VARCHAR(60) NOT NULL,
                `Name` VARCHAR(120) NOT NULL,
                `Description` VARCHAR(500) NULL,
                `IsEnabled` TINYINT(1) NOT NULL DEFAULT 1,
                `SortOrder` INT NOT NULL DEFAULT 0,
                `UpdatedAt` DATETIME(6) NULL,
                UNIQUE KEY `IX_platform_modules_Key` (`Key`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",

            @"CREATE TABLE IF NOT EXISTS `company_modules` (
                `Id` INT AUTO_INCREMENT PRIMARY KEY,
                `CompanyId` INT NOT NULL,
                `ModuleKey` VARCHAR(60) NOT NULL,
                `IsEnabled` TINYINT(1) NOT NULL DEFAULT 1,
                `UpdatedAt` DATETIME(6) NULL,
                UNIQUE KEY `IX_company_modules_CompanyId_ModuleKey` (`CompanyId`, `ModuleKey`),
                CONSTRAINT `FK_company_modules_tenant_companies_CompanyId` FOREIGN KEY (`CompanyId`) REFERENCES `tenant_companies` (`Id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",

            @"CREATE TABLE IF NOT EXISTS `platform_settings` (
                `Id` INT AUTO_INCREMENT PRIMARY KEY,
                `SingletonKey` INT NOT NULL DEFAULT 1,
                `OtpChannel` VARCHAR(40) NOT NULL DEFAULT 'sms-email',
                `OtpExpiryMinutes` INT NOT NULL DEFAULT 15,
                `SessionTimeoutHours` INT NOT NULL DEFAULT 8,
                `DefaultLanguage` VARCHAR(16) NOT NULL DEFAULT 'en',
                `AllowSelfRegistration` TINYINT(1) NOT NULL DEFAULT 1,
                `RequireCompanyApproval` TINYINT(1) NOT NULL DEFAULT 1,
                `MaintenanceMode` TINYINT(1) NOT NULL DEFAULT 0,
                `UpdatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                `UpdatedByUserId` INT NULL,
                UNIQUE KEY `IX_platform_settings_SingletonKey` (`SingletonKey`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",

            @"CREATE TABLE IF NOT EXISTS `platform_integrations` (
                `Id` INT AUTO_INCREMENT PRIMARY KEY,
                `Key` VARCHAR(50) NOT NULL,
                `Name` VARCHAR(120) NOT NULL,
                `Provider` VARCHAR(120) NOT NULL DEFAULT '',
                `Status` VARCHAR(40) NOT NULL DEFAULT 'Not Configured',
                `Description` VARCHAR(400) NULL,
                `IsEnabled` TINYINT(1) NOT NULL DEFAULT 0,
                `LastCheckedAt` DATETIME(6) NULL,
                `UpdatedAt` DATETIME(6) NULL,
                UNIQUE KEY `IX_platform_integrations_Key` (`Key`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;"
        };

        foreach (var statement in ddl)
        {
            await context.Database.ExecuteSqlRawAsync(statement);
        }

        // Safely add users.AltContact if missing
        try
        {
            var rows = await context.Database
                .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'AltContact'")
                .ToListAsync();
            if (rows.FirstOrDefault() == 0)
            {
                await context.Database.ExecuteSqlRawAsync("ALTER TABLE `users` ADD COLUMN `AltContact` VARCHAR(30) NULL");
            }
        }
        catch
        {
            // Ignore if table not yet created
        }
    }
}

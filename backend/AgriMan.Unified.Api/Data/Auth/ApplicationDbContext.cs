using Microsoft.EntityFrameworkCore;
using AgriMan.Api.Models;
using AgriMan.Unified.Api.Models.SuperAdmin;

namespace AgriMan.Api.Data
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
        {
        }

        public DbSet<User> Users { get; set; } = null!;
        public DbSet<Role> Roles { get; set; } = null!;
        public DbSet<Permission> Permissions { get; set; } = null!;
        public DbSet<UserRole> UserRoles { get; set; } = null!;
        public DbSet<RolePermission> RolePermissions { get; set; } = null!;
        public DbSet<UserPermission> UserPermissions { get; set; } = null!;
        public DbSet<UserFarmAssignment> UserFarmAssignments { get; set; } = null!;
        public DbSet<LoginHistory> LoginHistories { get; set; } = null!;
        public DbSet<PasswordReset> PasswordResets { get; set; } = null!;
        public DbSet<RefreshToken> RefreshTokens { get; set; } = null!;
        public DbSet<AuditLog> AuditLogs { get; set; } = null!;
        public DbSet<CompanySetting> CompanySettings { get; set; } = null!;
        public DbSet<TenantCompany> TenantCompanies { get; set; } = null!;
        public DbSet<PlatformModule> PlatformModules { get; set; } = null!;
        public DbSet<CompanyModule> CompanyModules { get; set; } = null!;
        public DbSet<PlatformSetting> PlatformSettings { get; set; } = null!;
        public DbSet<PlatformIntegration> PlatformIntegrations { get; set; } = null!;
        public DbSet<SupportTicket> SupportTickets { get; set; } = null!;
        public DbSet<FieldAnalysisRecord> FieldAnalysisRecords { get; set; } = null!;

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // User Entity
            modelBuilder.Entity<User>(entity =>
            {
                entity.ToTable("users");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.Email).IsUnique();
                entity.HasIndex(e => e.UserCode).IsUnique();
                entity.Property(e => e.UserCode).IsRequired().HasMaxLength(20);
                entity.Property(e => e.Name).IsRequired().HasMaxLength(100);
                entity.Property(e => e.Email).IsRequired().HasMaxLength(150);
                entity.Property(e => e.MobileNumber).HasMaxLength(25);
                entity.Property(e => e.PasswordHash).IsRequired();
                entity.Property(e => e.IsActive).HasDefaultValue(true);
                entity.Property(e => e.IsDeleted).HasDefaultValue(false);
                entity.Property(e => e.TenantId).HasMaxLength(64);
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

                // Query filter for soft delete
                entity.HasQueryFilter(e => !e.IsDeleted);
            });

            // Role Entity
            modelBuilder.Entity<Role>(entity =>
            {
                entity.ToTable("roles");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => new { e.Name, e.TenantId }).IsUnique();
                entity.Property(e => e.Name).IsRequired().HasMaxLength(50);
                entity.Property(e => e.Description).HasMaxLength(250);
                entity.Property(e => e.IsActive).HasDefaultValue(true);
                entity.Property(e => e.TenantId).HasMaxLength(64);
                entity.Property(e => e.IsSystemRole).HasDefaultValue(false);
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
            });

            // Permission Entity
            modelBuilder.Entity<Permission>(entity =>
            {
                entity.ToTable("permissions");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.Name).IsUnique();
                entity.Property(e => e.Name).IsRequired().HasMaxLength(100);
                entity.Property(e => e.Module).IsRequired().HasMaxLength(50);
            });

            // UserRole (Composite Key)
            modelBuilder.Entity<UserRole>(entity =>
            {
                entity.ToTable("user_roles");
                entity.HasKey(ur => new { ur.UserId, ur.RoleId });
                entity.HasQueryFilter(ur => !ur.User.IsDeleted);

                entity.HasOne(ur => ur.User)
                    .WithMany(u => u.UserRoles)
                    .HasForeignKey(ur => ur.UserId)
                    .OnDelete(DeleteBehavior.Cascade);

                entity.HasOne(ur => ur.Role)
                    .WithMany(r => r.UserRoles)
                    .HasForeignKey(ur => ur.RoleId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            // RolePermission (Composite Key)
            modelBuilder.Entity<RolePermission>(entity =>
            {
                entity.ToTable("role_permissions");
                entity.HasKey(rp => new { rp.RoleId, rp.PermissionId });

                entity.HasOne(rp => rp.Role)
                    .WithMany(r => r.RolePermissions)
                    .HasForeignKey(rp => rp.RoleId)
                    .OnDelete(DeleteBehavior.Cascade);

                entity.HasOne(rp => rp.Permission)
                    .WithMany(p => p.RolePermissions)
                    .HasForeignKey(rp => rp.PermissionId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            // UserPermission (Composite Key)
            modelBuilder.Entity<UserPermission>(entity =>
            {
                entity.ToTable("user_permissions");
                entity.HasKey(up => new { up.UserId, up.PermissionId });
                entity.HasQueryFilter(up => !up.User.IsDeleted);
                entity.Property(up => up.Effect).IsRequired().HasMaxLength(10).HasDefaultValue("Allow");

                entity.HasOne(up => up.User)
                    .WithMany(u => u.UserPermissions)
                    .HasForeignKey(up => up.UserId)
                    .OnDelete(DeleteBehavior.Cascade);

                entity.HasOne(up => up.Permission)
                    .WithMany(p => p.UserPermissions)
                    .HasForeignKey(up => up.PermissionId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            // UserFarmAssignment (Composite Key)
            modelBuilder.Entity<UserFarmAssignment>(entity =>
            {
                entity.ToTable("user_farm_assignments");
                entity.HasKey(ufa => new { ufa.UserId, ufa.FarmId });
                entity.HasQueryFilter(ufa => !ufa.User.IsDeleted);
                entity.Property(ufa => ufa.TenantId).HasMaxLength(64);
                entity.Property(ufa => ufa.AssignedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

                entity.HasOne(ufa => ufa.User)
                    .WithMany(u => u.FarmAssignments)
                    .HasForeignKey(ufa => ufa.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            // LoginHistory Entity
            modelBuilder.Entity<LoginHistory>(entity =>
            {
                entity.ToTable("login_history");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Status).IsRequired().HasMaxLength(30);
                entity.Property(e => e.Email).HasMaxLength(150);
                entity.Property(e => e.Identifier).HasMaxLength(150);
                entity.Property(e => e.IpAddress).HasMaxLength(60);
                entity.Property(e => e.UserAgent).HasMaxLength(300);
                entity.Property(e => e.FailureReason).HasMaxLength(250);
                entity.Property(e => e.LoginAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

                entity.HasOne(lh => lh.User)
                    .WithMany(u => u.LoginHistories)
                    .HasForeignKey(lh => lh.UserId)
                    .OnDelete(DeleteBehavior.SetNull);
            });

            // PasswordReset Entity
            modelBuilder.Entity<PasswordReset>(entity =>
            {
                entity.ToTable("password_resets");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.Identifier).IsRequired().HasMaxLength(150);
                entity.Property(e => e.Otp).IsRequired().HasMaxLength(10);
                entity.Property(e => e.ResetToken).HasMaxLength(150);
                entity.Property(e => e.IpAddress).HasMaxLength(60);
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

                entity.HasOne(pr => pr.User)
                    .WithMany()
                    .HasForeignKey(pr => pr.UserId)
                    .OnDelete(DeleteBehavior.SetNull);
            });

            // RefreshToken Entity
            modelBuilder.Entity<RefreshToken>(entity =>
            {
                entity.ToTable("refresh_tokens");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.Token);
                entity.HasQueryFilter(rt => !rt.User.IsDeleted);
                entity.Property(e => e.Token).IsRequired().HasMaxLength(255);
                entity.Property(e => e.IsRevoked).HasDefaultValue(false);
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

                entity.HasOne(rt => rt.User)
                    .WithMany(u => u.RefreshTokens)
                    .HasForeignKey(rt => rt.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            // AuditLog Entity
            modelBuilder.Entity<AuditLog>(entity =>
            {
                entity.ToTable("audit_logs");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.ActorName).HasMaxLength(100);
                entity.Property(e => e.Action).IsRequired().HasMaxLength(60);
                entity.Property(e => e.EntityType).IsRequired().HasMaxLength(60);
                entity.Property(e => e.EntityId).HasMaxLength(50);
                entity.Property(e => e.IpAddress).HasMaxLength(60);
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

                entity.HasOne(al => al.ActorUser)
                    .WithMany()
                    .HasForeignKey(al => al.ActorUserId)
                    .OnDelete(DeleteBehavior.SetNull);
            });

            // CompanySetting Entity
            modelBuilder.Entity<CompanySetting>(entity =>
            {
                entity.ToTable("company_settings");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.SingletonKey).HasDefaultValue(1);
                entity.HasIndex(e => e.SingletonKey).IsUnique();
                entity.Property(e => e.CompanyName).IsRequired().HasMaxLength(150);
                entity.Property(e => e.BusinessType).HasMaxLength(100);
                entity.Property(e => e.Email).HasMaxLength(150);
                entity.Property(e => e.Phone).HasMaxLength(30);
                entity.Property(e => e.Address).HasMaxLength(255);
                entity.Property(e => e.Village).HasMaxLength(100);
                entity.Property(e => e.City).HasMaxLength(100);
                entity.Property(e => e.State).HasMaxLength(100);
                entity.Property(e => e.Country).HasMaxLength(100);
                entity.Property(e => e.PostalCode).HasMaxLength(20);
                entity.Property(e => e.TaxNumber).HasMaxLength(50);
                entity.Property(e => e.FinancialYear).IsRequired().HasMaxLength(20).HasDefaultValue("2026-2027");
                entity.Property(e => e.Currency).IsRequired().HasMaxLength(10).HasDefaultValue("INR");
                entity.Property(e => e.Timezone).IsRequired().HasMaxLength(50).HasDefaultValue("Asia/Kolkata");
                entity.Property(e => e.Website).HasMaxLength(255);
                entity.Property(e => e.UpdatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
            });

            // SuperAdmin: TenantCompany Entity
            modelBuilder.Entity<TenantCompany>(entity =>
            {
                entity.ToTable("tenant_companies");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.Code).IsUnique();
                entity.HasIndex(e => e.TenantId).IsUnique();
                entity.Property(e => e.Code).IsRequired().HasMaxLength(30);
                entity.Property(e => e.TenantId).IsRequired().HasMaxLength(64);
                entity.Property(e => e.Name).IsRequired().HasMaxLength(150);
                entity.Property(e => e.Type).IsRequired().HasMaxLength(30).HasDefaultValue("Organization");
                entity.Property(e => e.RegistrationNumber).HasMaxLength(80);
                entity.Property(e => e.OwnerName).IsRequired().HasMaxLength(120);
                entity.Property(e => e.Email).IsRequired().HasMaxLength(150);
                entity.Property(e => e.Phone).IsRequired().HasMaxLength(30);
                entity.Property(e => e.AltContact).HasMaxLength(30);
                entity.Property(e => e.Address).IsRequired().HasMaxLength(500);
                entity.Property(e => e.PhotoName).HasMaxLength(255);
                entity.Property(e => e.Status).IsRequired().HasMaxLength(30).HasDefaultValue("Pending Approval");
                entity.Property(e => e.StatusReason).HasMaxLength(500);
                entity.Property(e => e.IsDeleted).HasDefaultValue(false);
                entity.Property(e => e.RegistrationDate).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
                entity.HasQueryFilter(e => !e.IsDeleted);

                entity.HasOne(e => e.OwnerUser)
                    .WithMany()
                    .HasForeignKey(e => e.OwnerUserId)
                    .OnDelete(DeleteBehavior.SetNull);
            });

            // SuperAdmin: PlatformModule Entity
            modelBuilder.Entity<PlatformModule>(entity =>
            {
                entity.ToTable("platform_modules");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.Key).IsUnique();
                entity.Property(e => e.Key).IsRequired().HasMaxLength(60);
                entity.Property(e => e.Name).IsRequired().HasMaxLength(120);
                entity.Property(e => e.Description).HasMaxLength(500);
                entity.Property(e => e.IsEnabled).HasDefaultValue(true);
            });

            // SuperAdmin: CompanyModule Entity
            modelBuilder.Entity<CompanyModule>(entity =>
            {
                entity.ToTable("company_modules");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => new { e.CompanyId, e.ModuleKey }).IsUnique();
                entity.Property(e => e.ModuleKey).IsRequired().HasMaxLength(60);
                entity.Property(e => e.IsEnabled).HasDefaultValue(true);
                entity.HasQueryFilter(e => e.Company != null && !e.Company.IsDeleted);

                entity.HasOne(e => e.Company)
                    .WithMany(c => c.CompanyModules)
                    .HasForeignKey(e => e.CompanyId)
                    .OnDelete(DeleteBehavior.Cascade);
            });

            // SuperAdmin: PlatformSetting Entity
            modelBuilder.Entity<PlatformSetting>(entity =>
            {
                entity.ToTable("platform_settings");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.SingletonKey).HasDefaultValue(1);
                entity.HasIndex(e => e.SingletonKey).IsUnique();
                entity.Property(e => e.OtpChannel).IsRequired().HasMaxLength(40).HasDefaultValue("sms-email");
                entity.Property(e => e.DefaultLanguage).IsRequired().HasMaxLength(16).HasDefaultValue("en");
                entity.Property(e => e.UpdatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
            });

            // SuperAdmin: PlatformIntegration Entity
            modelBuilder.Entity<PlatformIntegration>(entity =>
            {
                entity.ToTable("platform_integrations");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.Key).IsUnique();
                entity.Property(e => e.Key).IsRequired().HasMaxLength(50);
                entity.Property(e => e.Name).IsRequired().HasMaxLength(120);
                entity.Property(e => e.Provider).HasMaxLength(120);
                entity.Property(e => e.Status).IsRequired().HasMaxLength(40).HasDefaultValue("Not Configured");
                entity.Property(e => e.Description).HasMaxLength(400);
            });

            // Support: SupportTicket Entity
            modelBuilder.Entity<SupportTicket>(entity =>
            {
                entity.ToTable("support_tickets");
                entity.HasKey(e => e.Id);
                entity.HasIndex(e => e.TicketCode).IsUnique();
                entity.Property(e => e.TicketCode).IsRequired().HasMaxLength(30);
                entity.Property(e => e.Category).IsRequired().HasMaxLength(40);
                entity.Property(e => e.Subject).IsRequired().HasMaxLength(200);
                entity.Property(e => e.Status).HasMaxLength(30).HasDefaultValue("Open");
                entity.Property(e => e.Priority).HasMaxLength(20).HasDefaultValue("Medium");
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
            });

            // Support: FieldAnalysisRecord Entity
            modelBuilder.Entity<FieldAnalysisRecord>(entity =>
            {
                entity.ToTable("field_analysis_records");
                entity.HasKey(e => e.Id);
                entity.Property(e => e.ConfidenceScore).HasColumnType("decimal(5,2)");
                entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
            });
        }

        public static async Task EnsureAuthSettingsSchemaAsync(ApplicationDbContext context)
        {
            var tableStatements = new[]
            {
                @"CREATE TABLE IF NOT EXISTS `support_tickets` (
                    `Id` INT AUTO_INCREMENT PRIMARY KEY,
                    `TicketCode` VARCHAR(30) NOT NULL UNIQUE,
                    `TenantId` VARCHAR(64) NULL,
                    `UserId` INT NULL,
                    `UserName` VARCHAR(120) NULL,
                    `UserEmail` VARCHAR(150) NULL,
                    `Category` VARCHAR(40) NOT NULL DEFAULT 'Admin',
                    `Subject` VARCHAR(200) NOT NULL,
                    `Description` LONGTEXT NOT NULL,
                    `Priority` VARCHAR(20) NOT NULL DEFAULT 'Medium',
                    `Status` VARCHAR(30) NOT NULL DEFAULT 'Open',
                    `AdminResponse` LONGTEXT NULL,
                    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `UpdatedAt` DATETIME NULL,
                    `ResolvedAt` DATETIME NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
                @"CREATE TABLE IF NOT EXISTS `field_analysis_records` (
                    `Id` INT AUTO_INCREMENT PRIMARY KEY,
                    `TenantId` VARCHAR(64) NULL,
                    `UserId` INT NULL,
                    `CropName` VARCHAR(120) NULL,
                    `Notes` VARCHAR(500) NULL,
                    `ImageFileName` VARCHAR(255) NULL,
                    `HealthStatus` VARCHAR(60) NOT NULL DEFAULT 'Analyzed',
                    `ConfidenceScore` DECIMAL(5,2) NOT NULL DEFAULT 0,
                    `DetectedIssuesJson` LONGTEXT NULL,
                    `RecommendationsJson` LONGTEXT NULL,
                    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
                @"CREATE TABLE IF NOT EXISTS `user_farm_assignments` (
                    `UserId` INT NOT NULL,
                    `FarmId` INT NOT NULL,
                    `TenantId` VARCHAR(64) NULL,
                    `AssignedByUserId` INT NULL,
                    `AssignedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`UserId`, `FarmId`),
                    INDEX `IX_user_farm_assignments_TenantId_FarmId` (`TenantId`, `FarmId`),
                    CONSTRAINT `fk_user_farm_assignments_user` FOREIGN KEY (`UserId`) REFERENCES `users` (`Id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;"
            };

            foreach (var sql in tableStatements)
            {
                try { await context.Database.ExecuteSqlRawAsync(sql); } catch { }
            }

            var columnChecks = new (string Table, string Column, string AlterSql)[]
            {
                ("users", "TenantId", "ALTER TABLE `users` ADD COLUMN `TenantId` VARCHAR(64) NULL"),
                ("users", "FarmerId", "ALTER TABLE `users` ADD COLUMN `FarmerId` INT NULL"),
                ("users", "CompanyId", "ALTER TABLE `users` ADD COLUMN `CompanyId` INT NULL"),
                ("users", "AccountType", "ALTER TABLE `users` ADD COLUMN `AccountType` VARCHAR(30) NOT NULL DEFAULT 'Individual'"),
                ("users", "AltContact", "ALTER TABLE `users` ADD COLUMN `AltContact` VARCHAR(30) NULL"),
                ("users", "IsPrimaryOwner", "ALTER TABLE `users` ADD COLUMN `IsPrimaryOwner` TINYINT(1) NOT NULL DEFAULT 0"),
                ("password_resets", "FailedAttempts", "ALTER TABLE `password_resets` ADD COLUMN `FailedAttempts` INT NOT NULL DEFAULT 0"),
                ("refresh_tokens", "RememberMe", "ALTER TABLE `refresh_tokens` ADD COLUMN `RememberMe` TINYINT(1) NOT NULL DEFAULT 0"),
                ("refresh_tokens", "TokenFamilyId", "ALTER TABLE `refresh_tokens` ADD COLUMN `TokenFamilyId` VARCHAR(64) NULL"),
                ("refresh_tokens", "RevokedAt", "ALTER TABLE `refresh_tokens` ADD COLUMN `RevokedAt` DATETIME NULL"),
                ("audit_logs", "TenantId", "ALTER TABLE `audit_logs` ADD COLUMN `TenantId` VARCHAR(64) NULL"),
                ("audit_logs", "CompanyName", "ALTER TABLE `audit_logs` ADD COLUMN `CompanyName` VARCHAR(150) NULL"),
                ("login_history", "TenantId", "ALTER TABLE `login_history` ADD COLUMN `TenantId` VARCHAR(64) NULL"),
                ("login_history", "CompanyName", "ALTER TABLE `login_history` ADD COLUMN `CompanyName` VARCHAR(150) NULL"),
                ("roles", "IsActive", "ALTER TABLE `roles` ADD COLUMN `IsActive` TINYINT(1) NOT NULL DEFAULT 1"),
                ("roles", "TenantId", "ALTER TABLE `roles` ADD COLUMN `TenantId` VARCHAR(64) NULL"),
                ("roles", "IsSystemRole", "ALTER TABLE `roles` ADD COLUMN `IsSystemRole` TINYINT(1) NOT NULL DEFAULT 0"),
                ("user_permissions", "Effect", "ALTER TABLE `user_permissions` ADD COLUMN `Effect` VARCHAR(10) NOT NULL DEFAULT 'Allow'"),
                ("company_settings", "BusinessType", "ALTER TABLE `company_settings` ADD COLUMN `BusinessType` VARCHAR(100) NULL DEFAULT 'Agriculture'"),
                ("company_settings", "Village", "ALTER TABLE `company_settings` ADD COLUMN `Village` VARCHAR(100) NULL"),
                ("company_settings", "State", "ALTER TABLE `company_settings` ADD COLUMN `State` VARCHAR(100) NULL"),
                ("company_settings", "FinancialYear", "ALTER TABLE `company_settings` ADD COLUMN `FinancialYear` VARCHAR(20) NOT NULL DEFAULT '2026-2027'"),
                ("company_settings", "SingletonKey", "ALTER TABLE `company_settings` ADD COLUMN `SingletonKey` INT NOT NULL DEFAULT 1")
            };

            foreach (var (table, column, alterSql) in columnChecks)
            {
                try
                {
                    var rows = await context.Database
                        .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = {table} AND COLUMN_NAME = {column}")
                        .ToListAsync();
                    if (rows.FirstOrDefault() == 0)
                    {
                        await context.Database.ExecuteSqlRawAsync(alterSql);
                    }
                }
                catch
                {
                    // Ignore if table not yet created
                }
            }

            try
            {
                await context.Database.ExecuteSqlRawAsync("DELETE c1 FROM `company_settings` c1 INNER JOIN `company_settings` c2 ON c1.Id > c2.Id");
                var indexName = "IX_company_settings_SingletonKey";
                var idxRows = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_settings' AND INDEX_NAME = {indexName}")
                    .ToListAsync();
                if (idxRows.FirstOrDefault() == 0)
                {
                    await context.Database.ExecuteSqlRawAsync("ALTER TABLE `company_settings` ADD UNIQUE INDEX `IX_company_settings_SingletonKey` (`SingletonKey`)");
                }
            }
            catch
            {
                // Ignore if already configured
            }

            // Migrate roles unique index from global (Name) to tenant-scoped (Name, TenantId)
            try
            {
                await context.Database.ExecuteSqlRawAsync("UPDATE `roles` SET `IsSystemRole` = 1 WHERE `TenantId` IS NULL");

                var oldRoleIdx = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'roles' AND INDEX_NAME = 'IX_roles_Name'")
                    .ToListAsync();
                if (oldRoleIdx.FirstOrDefault() > 0)
                {
                    await context.Database.ExecuteSqlRawAsync("ALTER TABLE `roles` DROP INDEX `IX_roles_Name`");
                }

                var legacyNameIdx = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'roles' AND INDEX_NAME = 'Name'")
                    .ToListAsync();
                if (legacyNameIdx.FirstOrDefault() > 0)
                {
                    await context.Database.ExecuteSqlRawAsync("ALTER TABLE `roles` DROP INDEX `Name`");
                }

                var newRoleIdx = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'roles' AND INDEX_NAME = 'IX_roles_Name_TenantId'")
                    .ToListAsync();
                if (newRoleIdx.FirstOrDefault() == 0)
                {
                    await context.Database.ExecuteSqlRawAsync("ALTER TABLE `roles` ADD UNIQUE INDEX `IX_roles_Name_TenantId` (`Name`, `TenantId`)");
                }
            }
            catch
            {
                // Ignore if index already updated
            }
        }
    }
}

using Agriman.Machinery.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Agriman.Machinery.Api.Data;

public class MachineryDbContext : DbContext
{
    public MachineryDbContext(DbContextOptions<MachineryDbContext> options) : base(options)
    {
    }

    public DbSet<Models.Machinery> Machineries => Set<Models.Machinery>();
    public DbSet<MachineryExpense> MachineryExpenses => Set<MachineryExpense>();
    public DbSet<MachineryExpenseType> MachineryExpenseTypes => Set<MachineryExpenseType>();
    public DbSet<MachineryRental> MachineryRentals => Set<MachineryRental>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Models.Machinery>(entity =>
        {
            entity.ToTable("machinery");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.MachineName).IsRequired().HasMaxLength(150);
            entity.Property(e => e.MachineType).IsRequired().HasMaxLength(100);
            entity.Property(e => e.RegistrationNo).HasMaxLength(100);
            entity.Property(e => e.PurchaseCost).HasColumnType("decimal(18,2)").HasDefaultValue(0m);
            entity.Property(e => e.CurrentValue).HasColumnType("decimal(18,2)").HasDefaultValue(0m);
            entity.Property(e => e.FuelType).HasMaxLength(50);
            entity.Property(e => e.Status).IsRequired().HasMaxLength(50).HasDefaultValue("Active");
            entity.Property(e => e.ModelNumber).HasMaxLength(100);
            entity.Property(e => e.Manufacturer).HasMaxLength(100);
            entity.Property(e => e.SerialNumber).HasMaxLength(100);
            entity.Property(e => e.TankCapacityLitres).HasColumnType("decimal(10,2)");
            entity.Property(e => e.BatteryCapacity).HasMaxLength(100);
            entity.Property(e => e.Notes).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

            entity.HasIndex(e => e.MachineName);
            entity.HasIndex(e => e.MachineType);
            entity.HasIndex(e => e.Status);
            entity.HasIndex(e => new { e.TenantId, e.RegistrationNo });
            entity.HasIndex(e => e.TenantId);
        });

        modelBuilder.Entity<MachineryRental>(entity =>
        {
            entity.ToTable("machinery_rentals");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.RentalCode).IsRequired().HasMaxLength(40);
            entity.Property(e => e.MachineName).HasMaxLength(150);
            entity.Property(e => e.FarmerName).IsRequired().HasMaxLength(150);
            entity.Property(e => e.UsageBasis).HasMaxLength(30).HasDefaultValue("Hourly");
            entity.Property(e => e.Status).HasMaxLength(30).HasDefaultValue("Active");
            entity.Property(e => e.PaymentStatus).HasMaxLength(30).HasDefaultValue("Pending");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

            entity.HasIndex(e => new { e.TenantId, e.RentalCode }).IsUnique();
            entity.HasIndex(e => e.MachineryId);
            entity.HasIndex(e => e.FarmerId);
            entity.HasIndex(e => e.StartDateTime);
            entity.HasIndex(e => e.Status);

            entity.HasOne(e => e.Machinery)
                .WithMany(m => m.Rentals)
                .HasForeignKey(e => e.MachineryId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MachineryExpense>(entity =>
        {
            entity.ToTable("machinery_expenses");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.MachineName).IsRequired().HasMaxLength(150);
            entity.Property(e => e.ExpenseType).IsRequired().HasMaxLength(100);
            entity.Property(e => e.Date).IsRequired();
            entity.Property(e => e.Amount).IsRequired().HasColumnType("decimal(18,2)");
            entity.Property(e => e.Operator).HasMaxLength(150);
            entity.Property(e => e.FarmName).HasMaxLength(150);
            entity.Property(e => e.CropName).HasMaxLength(100);
            entity.Property(e => e.Remarks).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

            entity.HasIndex(e => e.MachineryId);
            entity.HasIndex(e => e.MachineName);
            entity.HasIndex(e => e.ExpenseType);
            entity.HasIndex(e => e.Date);
            entity.HasIndex(e => e.CropId);
            entity.HasIndex(e => e.FarmId);
            entity.HasIndex(e => e.FarmerId);

            entity.HasOne(e => e.Machinery)
                .WithMany(m => m.Expenses)
                .HasForeignKey(e => e.MachineryId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<MachineryExpenseType>(entity =>
        {
            entity.ToTable("machinery_expense_types");
            entity.HasKey(e => e.Id);

            entity.Property(e => e.Code).IsRequired().HasMaxLength(50);
            entity.Property(e => e.Name).IsRequired().HasMaxLength(100);
            entity.Property(e => e.Description).HasMaxLength(255);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

            entity.HasIndex(e => e.Code).IsUnique();

            var seedCreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            entity.HasData(
                new MachineryExpenseType
                {
                    Id = 1,
                    Code = "FUEL",
                    Name = "Fuel",
                    Description = "Diesel, petrol, electric charging, and lubricants for farm machinery",
                    IsActive = true,
                    CreatedAt = seedCreatedAt
                },
                new MachineryExpenseType
                {
                    Id = 2,
                    Code = "MAINTENANCE",
                    Name = "Maintenance",
                    Description = "Scheduled servicing, oil change, filter replacement, and routine checks",
                    IsActive = true,
                    CreatedAt = seedCreatedAt
                },
                new MachineryExpenseType
                {
                    Id = 3,
                    Code = "REPAIR",
                    Name = "Repair & Spare Parts",
                    Description = "Breakdown repairs, spare parts, tyres, and workshop labour",
                    IsActive = true,
                    CreatedAt = seedCreatedAt
                },
                new MachineryExpenseType
                {
                    Id = 4,
                    Code = "OPERATOR_WAGES",
                    Name = "Operator Wages",
                    Description = "Driver and machinery operator daily or monthly wages",
                    IsActive = true,
                    CreatedAt = seedCreatedAt
                },
                new MachineryExpenseType
                {
                    Id = 5,
                    Code = "INSURANCE",
                    Name = "Insurance & Registration",
                    Description = "Machinery insurance premiums, permits, and registration renewals",
                    IsActive = true,
                    CreatedAt = seedCreatedAt
                },
                new MachineryExpenseType
                {
                    Id = 6,
                    Code = "OTHER",
                    Name = "Other",
                    Description = "Miscellaneous machinery operating and handling expenses",
                    IsActive = true,
                    CreatedAt = seedCreatedAt
                }
            );
        });
    }

    public static async Task EnsureMachinerySchemaAsync(MachineryDbContext db)
    {
        if (!db.Database.IsRelational()) return;

        static async Task AddColIfMissingAsync(MachineryDbContext ctx, string table, string col, string def)
        {
            var conn = ctx.Database.GetDbConnection();
            if (conn.State != System.Data.ConnectionState.Open) await conn.OpenAsync();
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = @t AND COLUMN_NAME = @c";
            var pt = cmd.CreateParameter(); pt.ParameterName = "@t"; pt.Value = table; cmd.Parameters.Add(pt);
            var pc = cmd.CreateParameter(); pc.ParameterName = "@c"; pc.Value = col; cmd.Parameters.Add(pc);
            var exists = Convert.ToInt64(await cmd.ExecuteScalarAsync()) > 0;
            if (!exists)
            {
                await using var alterCmd = conn.CreateCommand();
                alterCmd.CommandText = $"ALTER TABLE `{table}` ADD COLUMN `{col}` {def};";
                await alterCmd.ExecuteNonQueryAsync();
            }
        }

        // machinery new columns
        await AddColIfMissingAsync(db, "machinery", "MachineCode", "VARCHAR(40) NULL");
        await AddColIfMissingAsync(db, "machinery", "ModelNumber", "VARCHAR(100) NULL");
        await AddColIfMissingAsync(db, "machinery", "Manufacturer", "VARCHAR(100) NULL");
        await AddColIfMissingAsync(db, "machinery", "Notes", "VARCHAR(500) NULL");
        await AddColIfMissingAsync(db, "machinery", "SerialNumber", "VARCHAR(100) NULL");
        await AddColIfMissingAsync(db, "machinery", "TankCapacityLitres", "DECIMAL(10,2) NULL");
        await AddColIfMissingAsync(db, "machinery", "BatteryCapacity", "VARCHAR(100) NULL");
        await AddColIfMissingAsync(db, "machinery", "NumberOfBatteries", "INT NULL");
        await AddColIfMissingAsync(db, "machinery", "WarrantyExpiryDate", "DATETIME(6) NULL");
        await AddColIfMissingAsync(db, "machinery", "EquipmentPhoto", "LONGTEXT NULL");
        await AddColIfMissingAsync(db, "machinery", "RentalRate", "DECIMAL(18,2) NULL");
        await AddColIfMissingAsync(db, "machinery", "RentalBasis", "VARCHAR(30) NULL");
        await AddColIfMissingAsync(db, "machinery", "PhotosJson", "LONGTEXT NULL");
        await AddColIfMissingAsync(db, "machinery", "OwnerUserId", "INT NULL");
        await AddColIfMissingAsync(db, "machinery", "TenantId", "VARCHAR(64) NULL");

        // machinery_expenses new columns
        await AddColIfMissingAsync(db, "machinery_expenses", "ExpenseCode", "VARCHAR(40) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "Quantity", "DECIMAL(18,2) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "Unit", "VARCHAR(30) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "Supplier", "VARCHAR(150) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "Description", "VARCHAR(500) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "Notes", "VARCHAR(500) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "ReceiptAttachmentUrl", "VARCHAR(300) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "PaymentMode", "VARCHAR(50) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "BankAccountId", "INT NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "CashAccountId", "INT NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "PaymentStatus", "VARCHAR(30) NULL DEFAULT 'Paid'");
        await AddColIfMissingAsync(db, "machinery_expenses", "ReferenceNo", "VARCHAR(100) NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "OwnerUserId", "INT NULL");
        await AddColIfMissingAsync(db, "machinery_expenses", "TenantId", "VARCHAR(64) NULL");

        // machinery_rentals table
        await db.Database.ExecuteSqlRawAsync(@"
CREATE TABLE IF NOT EXISTS `machinery_rentals` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `RentalCode` VARCHAR(40) NOT NULL,
    `MachineryId` INT NOT NULL,
    `MachineName` VARCHAR(150) NOT NULL DEFAULT '',
    `FarmerId` INT NULL,
    `FarmerName` VARCHAR(150) NOT NULL,
    `FarmerContact` VARCHAR(30) NULL,
    `LandArea` DECIMAL(18,2) NULL,
    `LandUnit` VARCHAR(30) NULL DEFAULT 'Acres',
    `StartDateTime` DATETIME(6) NOT NULL,
    `EndDateTime` DATETIME(6) NOT NULL,
    `UsageBasis` VARCHAR(30) NOT NULL DEFAULT 'Hourly',
    `HourlyDuration` DECIMAL(18,2) NOT NULL DEFAULT 0,
    `Rate` DECIMAL(18,2) NOT NULL DEFAULT 0,
    `TotalCharge` DECIMAL(18,2) NOT NULL DEFAULT 0,
    `Purpose` VARCHAR(200) NULL,
    `PhotosJson` LONGTEXT NULL,
    `Notes` VARCHAR(500) NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `PaymentStatus` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `BankAccountId` INT NULL,
    `CashAccountId` INT NULL,
    `OwnerUserId` INT NULL,
    `TenantId` VARCHAR(64) NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `IX_machinery_rentals_TenantId_RentalCode` (`TenantId`, `RentalCode`),
    KEY `IX_machinery_rentals_MachineryId` (`MachineryId`),
    KEY `IX_machinery_rentals_FarmerId` (`FarmerId`),
    KEY `IX_machinery_rentals_StartDateTime` (`StartDateTime`),
    KEY `IX_machinery_rentals_Status` (`Status`),
    CONSTRAINT `FK_machinery_rentals_machinery_MachineryId` FOREIGN KEY (`MachineryId`) REFERENCES `machinery` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
    }
}

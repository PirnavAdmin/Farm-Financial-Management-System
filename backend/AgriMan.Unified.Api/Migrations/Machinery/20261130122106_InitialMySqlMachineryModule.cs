using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Machinery
{
    /// <inheritdoc />
    public partial class InitialMySqlMachineryModule : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("MySql:CharSet", "utf8mb4");

            // Idempotent MySQL 8.0 DDL so this migration succeeds on both fresh and pre-existing agriman_db instances.
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `machinery` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `MachineName` VARCHAR(150) NOT NULL,
    `MachineType` VARCHAR(100) NOT NULL,
    `RegistrationNo` VARCHAR(100) NULL,
    `PurchaseDate` DATETIME(6) NULL,
    `PurchaseCost` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `CurrentValue` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `FuelType` VARCHAR(50) NULL,
    `Status` VARCHAR(50) NOT NULL DEFAULT 'Active',
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    PRIMARY KEY (`Id`),
    KEY `IX_machinery_MachineName` (`MachineName`),
    KEY `IX_machinery_MachineType` (`MachineType`),
    KEY `IX_machinery_RegistrationNo` (`RegistrationNo`),
    KEY `IX_machinery_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `machinery_expense_types` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `Code` VARCHAR(50) NOT NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Description` VARCHAR(255) NULL,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (`Id`),
    UNIQUE KEY `IX_machinery_expense_types_Code` (`Code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `machinery_expenses` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `MachineryId` INT NULL,
    `MachineName` VARCHAR(150) NOT NULL,
    `ExpenseType` VARCHAR(100) NOT NULL,
    `Date` DATETIME(6) NOT NULL,
    `Amount` DECIMAL(18,2) NOT NULL,
    `Operator` VARCHAR(150) NULL,
    `Remarks` VARCHAR(500) NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    PRIMARY KEY (`Id`),
    KEY `IX_machinery_expenses_MachineryId` (`MachineryId`),
    KEY `IX_machinery_expenses_MachineName` (`MachineName`),
    KEY `IX_machinery_expenses_ExpenseType` (`ExpenseType`),
    KEY `IX_machinery_expenses_Date` (`Date`),
    CONSTRAINT `FK_machinery_expenses_machinery_MachineryId`
        FOREIGN KEY (`MachineryId`) REFERENCES `machinery` (`Id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `machinery_expense_types` (`Id`, `Code`, `CreatedAt`, `Description`, `IsActive`, `Name`) VALUES
(1, 'FUEL', '2026-01-01 00:00:00', 'Diesel, petrol, electric charging, and lubricants for farm machinery', 1, 'Fuel'),
(2, 'MAINTENANCE', '2026-01-01 00:00:00', 'Scheduled servicing, oil change, filter replacement, and routine checks', 1, 'Maintenance'),
(3, 'REPAIR', '2026-01-01 00:00:00', 'Breakdown repairs, spare parts, tyres, and workshop labour', 1, 'Repair & Spare Parts'),
(4, 'OPERATOR_WAGES', '2026-01-01 00:00:00', 'Driver and machinery operator daily or monthly wages', 1, 'Operator Wages'),
(5, 'INSURANCE', '2026-01-01 00:00:00', 'Machinery insurance premiums, permits, and registration renewals', 1, 'Insurance & Registration'),
(6, 'OTHER', '2026-01-01 00:00:00', 'Miscellaneous machinery operating and handling expenses', 1, 'Other');
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
DROP TABLE IF EXISTS `machinery_expenses`;
DROP TABLE IF EXISTS `machinery_expense_types`;
DROP TABLE IF EXISTS `machinery`;
");
        }
    }
}

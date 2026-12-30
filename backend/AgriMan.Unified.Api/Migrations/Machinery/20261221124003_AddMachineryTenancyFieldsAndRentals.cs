using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Machinery
{
    /// <inheritdoc />
    public partial class AddMachineryTenancyFieldsAndRentals : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "machinery", "IX_machinery_RegistrationNo");

            // machinery_expenses columns (idempotent)
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "BankAccountId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "CashAccountId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "Description", "VARCHAR(500) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "ExpenseCode", "VARCHAR(40) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "Notes", "VARCHAR(500) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "PaymentMode", "VARCHAR(50) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "PaymentStatus", "VARCHAR(30) CHARACTER SET utf8mb4 NULL DEFAULT 'Paid'");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "Quantity", "DECIMAL(18,2) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "ReceiptAttachmentUrl", "VARCHAR(300) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "ReferenceNo", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "Supplier", "VARCHAR(150) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "Unit", "VARCHAR(30) CHARACTER SET utf8mb4 NULL");

            // machinery columns (idempotent)
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "MachineCode", "VARCHAR(40) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "Manufacturer", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "ModelNumber", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "Notes", "VARCHAR(500) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "PhotosJson", "LONGTEXT CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "RentalBasis", "VARCHAR(30) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "RentalRate", "DECIMAL(18,2) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            // machinery_rentals table (idempotent)
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `machinery_rentals` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `RentalCode` VARCHAR(40) CHARACTER SET utf8mb4 NOT NULL,
    `MachineryId` INT NOT NULL,
    `MachineName` VARCHAR(150) CHARACTER SET utf8mb4 NOT NULL DEFAULT '',
    `FarmerId` INT NULL,
    `FarmerName` VARCHAR(150) CHARACTER SET utf8mb4 NOT NULL,
    `FarmerContact` VARCHAR(30) CHARACTER SET utf8mb4 NULL,
    `LandArea` DECIMAL(18,2) NULL,
    `LandUnit` VARCHAR(30) CHARACTER SET utf8mb4 NULL,
    `StartDateTime` DATETIME(6) NOT NULL,
    `EndDateTime` DATETIME(6) NOT NULL,
    `UsageBasis` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Hourly',
    `HourlyDuration` DECIMAL(18,2) NOT NULL DEFAULT 0,
    `Rate` DECIMAL(18,2) NOT NULL DEFAULT 0,
    `TotalCharge` DECIMAL(18,2) NOT NULL DEFAULT 0,
    `Purpose` VARCHAR(200) CHARACTER SET utf8mb4 NULL,
    `PhotosJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `Notes` VARCHAR(500) CHARACTER SET utf8mb4 NULL,
    `Status` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Active',
    `PaymentStatus` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Pending',
    `BankAccountId` INT NULL,
    `CashAccountId` INT NULL,
    `OwnerUserId` INT NULL,
    `TenantId` VARCHAR(64) CHARACTER SET utf8mb4 NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    CONSTRAINT `PK_machinery_rentals` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_machinery_rentals_machinery_MachineryId` FOREIGN KEY (`MachineryId`) REFERENCES `machinery` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery", "IX_machinery_TenantId", "`TenantId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery", "IX_machinery_TenantId_RegistrationNo", "`TenantId`, `RegistrationNo`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_rentals", "IX_machinery_rentals_FarmerId", "`FarmerId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_rentals", "IX_machinery_rentals_MachineryId", "`MachineryId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_rentals", "IX_machinery_rentals_StartDateTime", "`StartDateTime`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_rentals", "IX_machinery_rentals_Status", "`Status`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_rentals", "IX_machinery_rentals_TenantId_RentalCode", "`TenantId`, `RentalCode`", unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "machinery_rentals");

            migrationBuilder.DropIndex(
                name: "IX_machinery_TenantId",
                table: "machinery");

            migrationBuilder.DropIndex(
                name: "IX_machinery_TenantId_RegistrationNo",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "BankAccountId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "CashAccountId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "ExpenseCode",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "PaymentMode",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "PaymentStatus",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "Quantity",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "ReceiptAttachmentUrl",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "ReferenceNo",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "Supplier",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "Unit",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "MachineCode",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "Manufacturer",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "ModelNumber",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "PhotosJson",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "RentalBasis",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "RentalRate",
                table: "machinery");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "machinery");

            migrationBuilder.CreateIndex(
                name: "IX_machinery_RegistrationNo",
                table: "machinery",
                column: "RegistrationNo");
        }
    }
}

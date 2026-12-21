using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class HardenFarmsCropsLabourInventoryAndNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Tenant/owner & feature columns across Farms, Crops, Labour, Inventory, Suppliers & Notifications (idempotent)
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "supplier_transactions", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "supplier_transactions", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "stock_adjustments", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "stock_adjustments", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "rental_lands", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "rental_lands", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "products", "ApplicableCrops", "VARCHAR(500) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "products", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "products", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "notification_states", "DeletedAt", "DATETIME(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "notification_states", "IsDeleted", "TINYINT(1) NOT NULL DEFAULT 0");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_payments", "bank_account_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_payments", "cash_account_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_payments", "finance_payment_id", "INT NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_attendance", "attendance_status", "VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Present'");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory_transactions", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory_transactions", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "farmer_bank_accounts", "BranchName", "VARCHAR(120) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "farmer_bank_accounts", "PhoneNumber", "VARCHAR(30) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "CultivatedArea", "DECIMAL(18,2) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "Description", "VARCHAR(500) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "ExpectedHarvestDate", "DATETIME(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "FarmId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "PlantingDate", "DATETIME(6) NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_varieties", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_varieties", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_seasons", "SeasonCode", "VARCHAR(40) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_seasons", "VarietyId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_seasons", "VarietyName", "VARCHAR(120) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_seasons", "YieldUnit", "VARCHAR(30) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_categories", "Status", "VARCHAR(20) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Active'");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_activities", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_activities", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            // New tables (idempotent)
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `crop_activity_attachments` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `CropActivityId` INT NOT NULL,
    `FileName` VARCHAR(255) CHARACTER SET utf8mb4 NOT NULL,
    `ContentType` VARCHAR(100) CHARACTER SET utf8mb4 NOT NULL,
    `FileSize` BIGINT NOT NULL,
    `StorageFileName` VARCHAR(255) CHARACTER SET utf8mb4 NOT NULL,
    `UploadedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT `PK_crop_activity_attachments` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_crop_activity_attachments_crop_activities_CropActivityId` FOREIGN KEY (`CropActivityId`) REFERENCES `crop_activities` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `notifications` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `NotificationKey` VARCHAR(150) CHARACTER SET utf8mb4 NOT NULL,
    `UserId` INT NULL,
    `TenantId` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `Category` VARCHAR(80) CHARACTER SET utf8mb4 NOT NULL,
    `TypeLabel` VARCHAR(80) CHARACTER SET utf8mb4 NOT NULL,
    `SourceModule` VARCHAR(80) CHARACTER SET utf8mb4 NOT NULL,
    `TargetNav` VARCHAR(80) CHARACTER SET utf8mb4 NOT NULL,
    `Severity` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL,
    `Priority` INT NOT NULL,
    `Icon` VARCHAR(16) CHARACTER SET utf8mb4 NOT NULL,
    `Title` VARCHAR(250) CHARACTER SET utf8mb4 NOT NULL,
    `Message` VARCHAR(1000) CHARACTER SET utf8mb4 NOT NULL,
    `IsRead` TINYINT(1) NOT NULL DEFAULT 0,
    `IsDeleted` TINYINT(1) NOT NULL DEFAULT 0,
    `CreatedAt` DATETIME(6) NOT NULL,
    CONSTRAINT `PK_notifications` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `rental_land_crop_allocations` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `RentalLandId` INT NOT NULL,
    `CropId` INT NULL,
    `CropName` VARCHAR(120) CHARACTER SET utf8mb4 NOT NULL,
    `SeasonName` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `AllocatedArea` DECIMAL(18,2) NOT NULL,
    `AreaUnit` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL,
    `Remarks` VARCHAR(500) CHARACTER SET utf8mb4 NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT `PK_rental_land_crop_allocations` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_rental_land_crop_allocations_rental_lands_RentalLandId` FOREIGN KEY (`RentalLandId`) REFERENCES `rental_lands` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "crop_activity_attachments", "IX_crop_activity_attachments_CropActivityId", "`CropActivityId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "notifications", "IX_notifications_NotificationKey", "`NotificationKey`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "notifications", "IX_notifications_UserId_TenantId_IsDeleted", "`UserId`, `TenantId`, `IsDeleted`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "rental_land_crop_allocations", "IX_rental_land_crop_allocations_RentalLandId", "`RentalLandId`");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "crop_activity_attachments");

            migrationBuilder.DropTable(
                name: "notifications");

            migrationBuilder.DropTable(
                name: "rental_land_crop_allocations");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "supplier_transactions");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "supplier_transactions");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "stock_adjustments");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "stock_adjustments");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "rental_lands");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "rental_lands");

            migrationBuilder.DropColumn(
                name: "ApplicableCrops",
                table: "products");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "products");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "products");

            migrationBuilder.DropColumn(
                name: "DeletedAt",
                table: "notification_states");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "notification_states");

            migrationBuilder.DropColumn(
                name: "bank_account_id",
                table: "labour_payments");

            migrationBuilder.DropColumn(
                name: "cash_account_id",
                table: "labour_payments");

            migrationBuilder.DropColumn(
                name: "finance_payment_id",
                table: "labour_payments");

            migrationBuilder.DropColumn(
                name: "attendance_status",
                table: "labour_attendance");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "inventory_transactions");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "inventory_transactions");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "inventory");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "inventory");

            migrationBuilder.DropColumn(
                name: "BranchName",
                table: "farmer_bank_accounts");

            migrationBuilder.DropColumn(
                name: "PhoneNumber",
                table: "farmer_bank_accounts");

            migrationBuilder.DropColumn(
                name: "CultivatedArea",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "ExpectedHarvestDate",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "FarmId",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "PlantingDate",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "crop_varieties");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "crop_varieties");

            migrationBuilder.DropColumn(
                name: "SeasonCode",
                table: "crop_seasons");

            migrationBuilder.DropColumn(
                name: "VarietyId",
                table: "crop_seasons");

            migrationBuilder.DropColumn(
                name: "VarietyName",
                table: "crop_seasons");

            migrationBuilder.DropColumn(
                name: "YieldUnit",
                table: "crop_seasons");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "crop_categories");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "crop_activities");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "crop_activities");
        }
    }
}

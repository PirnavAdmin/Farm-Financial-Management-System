using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class AddCropProfitabilityInventoryTagging : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory_transactions", "CropId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory_transactions", "FarmId", "int NULL");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `rental_lands` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `FarmerId` int NULL,
    `TenantName` varchar(150) CHARACTER SET utf8mb4 NOT NULL,
    `TenantCountryCode` varchar(20) CHARACTER SET utf8mb4 NOT NULL,
    `TenantMobile` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `SurveyNumber` varchar(100) CHARACTER SET utf8mb4 NOT NULL,
    `LandArea` decimal(18,2) NOT NULL,
    `AreaUnit` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `Village` varchar(120) CHARACTER SET utf8mb4 NOT NULL,
    `Mandal` varchar(120) CHARACTER SET utf8mb4 NOT NULL,
    `District` varchar(120) CHARACTER SET utf8mb4 NOT NULL,
    `State` varchar(120) CHARACTER SET utf8mb4 NOT NULL,
    `PinCode` varchar(20) CHARACTER SET utf8mb4 NOT NULL,
    `RentAmount` decimal(18,2) NOT NULL,
    `RentFrequency` varchar(50) CHARACTER SET utf8mb4 NOT NULL,
    `LeaseStartDate` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `LeaseEndDate` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `LeasePeriod` varchar(100) CHARACTER SET utf8mb4 NOT NULL,
    `Status` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `Remarks` varchar(500) CHARACTER SET utf8mb4 NULL,
    `CreatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT `PK_rental_lands` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `rental_land_documents` (
    `Id` char(36) COLLATE ascii_general_ci NOT NULL,
    `RentalLandId` int NOT NULL,
    `FileName` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
    `FileSize` bigint NOT NULL,
    `UploadedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `StorageFileName` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
    CONSTRAINT `PK_rental_land_documents` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_rental_land_documents_rental_lands_RentalLandId` FOREIGN KEY (`RentalLandId`) REFERENCES `rental_lands` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "inventory_transactions", "IX_inventory_transactions_CropId", "`CropId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "inventory_transactions", "IX_inventory_transactions_FarmId", "`FarmId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "inventory_transactions", "IX_inventory_transactions_TransactionType_TransactionDate", "`TransactionType`, `TransactionDate`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "rental_land_documents", "IX_rental_land_documents_RentalLandId", "`RentalLandId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "rental_lands", "IX_rental_lands_FarmerId", "`FarmerId`");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "rental_land_documents");

            migrationBuilder.DropTable(
                name: "rental_lands");

            migrationBuilder.DropIndex(
                name: "IX_inventory_transactions_CropId",
                table: "inventory_transactions");

            migrationBuilder.DropIndex(
                name: "IX_inventory_transactions_FarmId",
                table: "inventory_transactions");

            migrationBuilder.DropIndex(
                name: "IX_inventory_transactions_TransactionType_TransactionDate",
                table: "inventory_transactions");

            migrationBuilder.DropColumn(
                name: "CropId",
                table: "inventory_transactions");

            migrationBuilder.DropColumn(
                name: "FarmId",
                table: "inventory_transactions");
        }
    }
}

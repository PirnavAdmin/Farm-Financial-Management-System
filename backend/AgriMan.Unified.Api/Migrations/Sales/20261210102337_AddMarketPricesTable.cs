using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Sales
{
    /// <inheritdoc />
    public partial class AddMarketPricesTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `MarketPrices` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `PriceDate` VARCHAR(20) CHARACTER SET utf8mb4 NOT NULL,
    `CropName` VARCHAR(150) CHARACTER SET utf8mb4 NOT NULL,
    `NormalizedCropKey` VARCHAR(150) CHARACTER SET utf8mb4 NOT NULL,
    `Price` DECIMAL(18,2) NOT NULL,
    `Unit` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Quintal',
    `MinPrice` DECIMAL(18,2) NULL,
    `MaxPrice` DECIMAL(18,2) NULL,
    `Market` VARCHAR(200) CHARACTER SET utf8mb4 NOT NULL DEFAULT '',
    `MarketDate` VARCHAR(50) CHARACTER SET utf8mb4 NULL,
    `Source` VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Daily Market Rate',
    `IsManualOverride` TINYINT(1) NOT NULL DEFAULT 0,
    `RefreshSalt` INT NOT NULL DEFAULT 0,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    CONSTRAINT `PK_MarketPrices` PRIMARY KEY (`Id`),
    UNIQUE INDEX `IX_MarketPrices_PriceDate_NormalizedCropKey` (`PriceDate`, `NormalizedCropKey`),
    INDEX `IX_MarketPrices_PriceDate` (`PriceDate`)
) CHARACTER SET=utf8mb4;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MarketPrices");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Sales
{
    /// <inheritdoc />
    public partial class ScopeSalesUniqueIndexesAndMarketPriceRegions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "SalesPayments", "IX_SalesPayments_PaymentNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "Sales", "IX_Sales_SalesNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "MarketPrices", "IX_MarketPrices_PriceDate_NormalizedCropKey");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "Buyers", "IX_Buyers_BuyerCode");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "SalesPayments", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "SalesPayments", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "MarketPrices", "District", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "MarketPrices", "State", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "MarketPrices", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "Buyers", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "Buyers", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "SalesPayments", "IX_SalesPayments_TenantId_PaymentNo", "`TenantId`, `PaymentNo`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "Sales", "IX_Sales_TenantId_SalesNo", "`TenantId`, `SalesNo`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "MarketPrices", "IX_MarketPrices_TenantId_PriceDate_NormalizedCropKey_State_Dist~", "`TenantId`, `PriceDate`, `NormalizedCropKey`, `State`, `District`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "Buyers", "IX_Buyers_TenantId_BuyerCode", "`TenantId`, `BuyerCode`", unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SalesPayments_TenantId_PaymentNo",
                table: "SalesPayments");

            migrationBuilder.DropIndex(
                name: "IX_Sales_TenantId_SalesNo",
                table: "Sales");

            migrationBuilder.DropIndex(
                name: "IX_MarketPrices_TenantId_PriceDate_NormalizedCropKey_State_Dist~",
                table: "MarketPrices");

            migrationBuilder.DropIndex(
                name: "IX_Buyers_TenantId_BuyerCode",
                table: "Buyers");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "SalesPayments");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "SalesPayments");

            migrationBuilder.DropColumn(
                name: "District",
                table: "MarketPrices");

            migrationBuilder.DropColumn(
                name: "State",
                table: "MarketPrices");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "MarketPrices");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "Buyers");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Buyers");

            migrationBuilder.CreateIndex(
                name: "IX_SalesPayments_PaymentNo",
                table: "SalesPayments",
                column: "PaymentNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Sales_SalesNo",
                table: "Sales",
                column: "SalesNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MarketPrices_PriceDate_NormalizedCropKey",
                table: "MarketPrices",
                columns: new[] { "PriceDate", "NormalizedCropKey" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Buyers_BuyerCode",
                table: "Buyers",
                column: "BuyerCode",
                unique: true);
        }
    }
}

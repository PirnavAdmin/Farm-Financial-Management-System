using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class HardenInventoryAndFinanceConstraints : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Drop legacy global unique indexes (both EF Core IX_* and Ensure*SchemaAsync UX_*/UQ_* names)
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "loans", "IX_loans_LoanNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "loans", "UX_loans_LoanNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "finance_receipts", "IX_finance_receipts_ReceiptNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "finance_receipts", "UQ_finance_receipts_ReceiptNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "finance_payments", "IX_finance_payments_PaymentNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "finance_payments", "UQ_finance_payments_PaymentNo");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "cash_accounts", "IX_cash_accounts_AccountCode");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "cash_accounts", "UX_cash_accounts_AccountCode");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "bank_accounts", "IX_bank_accounts_AccountNumber");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "bank_accounts", "UX_bank_accounts_AccountNumber");

            // Inventory optimistic concurrency token
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "inventory", "RowVersion", "INT NOT NULL DEFAULT 1");

            // Tenant/owner scoping columns across related farm/purchase/labour/income tables
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "suppliers", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "suppliers", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "supplier_payments", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "supplier_payments", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "purchases", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "purchases", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labours", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labours", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_work_types", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_work_types", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_payments", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_payments", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_attendance", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "labour_attendance", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_categories", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_categories", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "farms", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "farms", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "farmers", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "farmers", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crops", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_categories", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_categories", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            // Crop activity inventory-link columns
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_activities", "MaterialQuantity", "DECIMAL(18,2) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_activities", "ProductId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_activities", "StockTransactionNo", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "crop_activities", "StorageLocation", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");

            // Create tenant-scoped composite unique indexes
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "loans", "IX_loans_TenantId_LoanNo", "`TenantId`, `LoanNo`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "finance_receipts", "IX_finance_receipts_TenantId_ReceiptNo", "`TenantId`, `ReceiptNo`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "finance_payments", "IX_finance_payments_TenantId_PaymentNo", "`TenantId`, `PaymentNo`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "cash_accounts", "IX_cash_accounts_TenantId_AccountCode", "`TenantId`, `AccountCode`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_accounts", "IX_bank_accounts_TenantId_AccountNumber", "`TenantId`, `AccountNumber`", unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_loans_TenantId_LoanNo",
                table: "loans");

            migrationBuilder.DropIndex(
                name: "IX_finance_receipts_TenantId_ReceiptNo",
                table: "finance_receipts");

            migrationBuilder.DropIndex(
                name: "IX_finance_payments_TenantId_PaymentNo",
                table: "finance_payments");

            migrationBuilder.DropIndex(
                name: "IX_cash_accounts_TenantId_AccountCode",
                table: "cash_accounts");

            migrationBuilder.DropIndex(
                name: "IX_bank_accounts_TenantId_AccountNumber",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "suppliers");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "suppliers");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "supplier_payments");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "supplier_payments");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "purchases");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "purchases");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "labours");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "labours");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "labour_work_types");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "labour_work_types");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "labour_payments");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "labour_payments");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "labour_attendance");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "labour_attendance");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "inventory");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "income_categories");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "income_categories");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "farms");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "farms");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "farmers");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "farmers");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "crops");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "crop_categories");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "crop_categories");

            migrationBuilder.DropColumn(
                name: "MaterialQuantity",
                table: "crop_activities");

            migrationBuilder.DropColumn(
                name: "ProductId",
                table: "crop_activities");

            migrationBuilder.DropColumn(
                name: "StockTransactionNo",
                table: "crop_activities");

            migrationBuilder.DropColumn(
                name: "StorageLocation",
                table: "crop_activities");

            migrationBuilder.CreateIndex(
                name: "IX_loans_LoanNo",
                table: "loans",
                column: "LoanNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_finance_receipts_ReceiptNo",
                table: "finance_receipts",
                column: "ReceiptNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_finance_payments_PaymentNo",
                table: "finance_payments",
                column: "PaymentNo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_cash_accounts_AccountCode",
                table: "cash_accounts",
                column: "AccountCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_bank_accounts_AccountNumber",
                table: "bank_accounts",
                column: "AccountNumber",
                unique: true);
        }
    }
}

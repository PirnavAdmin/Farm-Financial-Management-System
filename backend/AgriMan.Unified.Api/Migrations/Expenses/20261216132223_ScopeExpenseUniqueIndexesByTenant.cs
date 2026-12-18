using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Expenses
{
    /// <inheritdoc />
    public partial class ScopeExpenseUniqueIndexesByTenant : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "expense_transactions", "IX_expense_transactions_expense_no");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "expense_categories", "IX_expense_categories_code");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_categories", "owner_user_id", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_categories", "tenant_id", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.CreateIndexIfNotExists(
                migrationBuilder,
                "expense_transactions",
                "IX_expense_transactions_tenant_id_expense_no",
                "`tenant_id`, `expense_no`",
                unique: true);

            MySqlMigrationHelper.CreateIndexIfNotExists(
                migrationBuilder,
                "expense_categories",
                "IX_expense_categories_tenant_id_code",
                "`tenant_id`, `code`",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_expense_transactions_tenant_id_expense_no",
                table: "expense_transactions");

            migrationBuilder.DropIndex(
                name: "IX_expense_categories_tenant_id_code",
                table: "expense_categories");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "expense_categories");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "expense_categories");

            migrationBuilder.CreateIndex(
                name: "IX_expense_transactions_expense_no",
                table: "expense_transactions",
                column: "expense_no",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_expense_categories_code",
                table: "expense_categories",
                column: "code",
                unique: true);
        }
    }
}

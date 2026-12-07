using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Expenses
{
    /// <inheritdoc />
    public partial class AddExpenseAccountLinksAndRowVersion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "bank_account_id", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "cash_account_id", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "row_version", "int NOT NULL DEFAULT 1");

            migrationBuilder.UpdateData(
                table: "expense_transactions",
                keyColumn: "id",
                keyValue: 1,
                columns: new[] { "bank_account_id", "cash_account_id", "row_version" },
                values: new object[] { null, null, 1 });

            migrationBuilder.UpdateData(
                table: "expense_transactions",
                keyColumn: "id",
                keyValue: 2,
                columns: new[] { "bank_account_id", "cash_account_id", "row_version" },
                values: new object[] { null, null, 1 });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "bank_account_id",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "cash_account_id",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "row_version",
                table: "expense_transactions");
        }
    }
}

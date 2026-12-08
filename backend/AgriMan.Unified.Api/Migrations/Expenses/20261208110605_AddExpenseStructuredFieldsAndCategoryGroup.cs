using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Expenses
{
    /// <inheritdoc />
    public partial class AddExpenseStructuredFieldsAndCategoryGroup : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "discount", "DECIMAL(18,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "due_date", "DATETIME(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "field_parcel", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "gross_amount", "DECIMAL(18,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "invoice_date", "DATETIME(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "invoice_no", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "other_charges", "DECIMAL(18,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "season", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "subcategory", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "supplier_ref", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "tax_amount", "DECIMAL(18,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_transactions", "tax_percent", "DECIMAL(5,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "expense_categories", "category_group", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "discount",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "due_date",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "field_parcel",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "gross_amount",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "invoice_date",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "invoice_no",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "other_charges",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "season",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "subcategory",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "supplier_ref",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "tax_amount",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "tax_percent",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "category_group",
                table: "expense_categories");
        }
    }
}

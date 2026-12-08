using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class AddFinanceIncomeFieldsAndLoanAccountLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loan_payments", "BankAccountId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loan_payments", "CashAccountId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loan_disbursements", "BankAccountId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loan_disbursements", "CashAccountId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "Description", "VARCHAR(500) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "DueDate", "DATETIME(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "FieldParcel", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "IncomeSource", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "InvoiceNo", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "PaymentTerms", "VARCHAR(50) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "Season", "VARCHAR(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "UpdatedAt", "DATETIME(6) NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BankAccountId",
                table: "loan_payments");

            migrationBuilder.DropColumn(
                name: "CashAccountId",
                table: "loan_payments");

            migrationBuilder.DropColumn(
                name: "BankAccountId",
                table: "loan_disbursements");

            migrationBuilder.DropColumn(
                name: "CashAccountId",
                table: "loan_disbursements");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "DueDate",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "FieldParcel",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "IncomeSource",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "InvoiceNo",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "PaymentTerms",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "Season",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "UpdatedAt",
                table: "income_transactions");
        }
    }
}

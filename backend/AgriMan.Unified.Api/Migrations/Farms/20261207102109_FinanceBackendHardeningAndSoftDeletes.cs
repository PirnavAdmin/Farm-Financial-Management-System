using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class FinanceBackendHardeningAndSoftDeletes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_IdempotencyKey");
            MySqlMigrationHelper.DropIndexIfExists(migrationBuilder, "bank_account_transactions", "UX_bank_account_transactions_IdempotencyKey");

            // Normalize blank IdempotencyKey values to NULL so UNIQUE index allows rows without an idempotency key
            migrationBuilder.Sql("UPDATE `bank_account_transactions` SET `IdempotencyKey` = NULL WHERE `IdempotencyKey` = '';");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "products", "Description", "varchar(500) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loans", "DeletedAt", "datetime(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loans", "IsDeleted", "tinyint(1) NOT NULL DEFAULT 0");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "BankAccountId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "CashAccountId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "RowVersion", "int NOT NULL DEFAULT 1");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "CashAccountId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "DeletedAt", "datetime(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "IsDeleted", "tinyint(1) NOT NULL DEFAULT 0");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "RowVersion", "int NOT NULL DEFAULT 1");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "CashAccountId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "DeletedAt", "datetime(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "IsDeleted", "tinyint(1) NOT NULL DEFAULT 0");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "RowVersion", "int NOT NULL DEFAULT 1");

            MySqlMigrationHelper.CreateIndexIfNotExists(
                migrationBuilder,
                "bank_account_transactions",
                "IX_bank_account_transactions_IdempotencyKey",
                "`IdempotencyKey`",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bank_account_transactions_IdempotencyKey",
                table: "bank_account_transactions");

            migrationBuilder.DropColumn(
                name: "Description",
                table: "products");

            migrationBuilder.DropColumn(
                name: "DeletedAt",
                table: "loans");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "loans");

            migrationBuilder.DropColumn(
                name: "BankAccountId",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "CashAccountId",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "CashAccountId",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "DeletedAt",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "CashAccountId",
                table: "finance_payments");

            migrationBuilder.DropColumn(
                name: "DeletedAt",
                table: "finance_payments");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "finance_payments");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "finance_payments");

            migrationBuilder.CreateIndex(
                name: "IX_bank_account_transactions_IdempotencyKey",
                table: "bank_account_transactions",
                column: "IdempotencyKey");
        }
    }
}

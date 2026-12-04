using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class FinanceSecurityConcurrencyAndTenantScoping : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loans", "OwnerUserId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loans", "RowVersion", "int NOT NULL DEFAULT 1");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "loans", "TenantId", "varchar(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "DeletedAt", "datetime(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "IsDeleted", "tinyint(1) NOT NULL DEFAULT 0");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "OwnerUserId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "income_transactions", "TenantId", "varchar(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "FarmerId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "OwnerUserId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_receipts", "TenantId", "varchar(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "FarmerId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "OwnerUserId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "finance_payments", "TenantId", "varchar(64) CHARACTER SET utf8mb4 NULL");

            // Normalize legacy nullable bank_accounts columns before applying NOT NULL + decimal(18,2) types
            migrationBuilder.Sql(@"
UPDATE `bank_accounts` SET `Ifsc` = '' WHERE `Ifsc` IS NULL;
UPDATE `bank_accounts` SET `Branch` = '' WHERE `Branch` IS NULL;
UPDATE `bank_accounts` SET `Status` = 'Active' WHERE `Status` IS NULL;
UPDATE `bank_accounts` SET `AccountType` = 'Current' WHERE `AccountType` IS NULL;");

            migrationBuilder.AlterColumn<string>(
                name: "Status",
                table: "bank_accounts",
                type: "varchar(30)",
                maxLength: 30,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "longtext")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<decimal>(
                name: "OpeningBalance",
                table: "bank_accounts",
                type: "decimal(18,2)",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(65,30)");

            migrationBuilder.AlterColumn<string>(
                name: "Ifsc",
                table: "bank_accounts",
                type: "varchar(50)",
                maxLength: 50,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "longtext")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<decimal>(
                name: "CurrentBalance",
                table: "bank_accounts",
                type: "decimal(18,2)",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(65,30)");

            migrationBuilder.AlterColumn<string>(
                name: "Branch",
                table: "bank_accounts",
                type: "varchar(150)",
                maxLength: 150,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "longtext")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "BankName",
                table: "bank_accounts",
                type: "varchar(150)",
                maxLength: 150,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "longtext")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "AccountType",
                table: "bank_accounts",
                type: "varchar(60)",
                maxLength: 60,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "longtext")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "AccountNumber",
                table: "bank_accounts",
                type: "varchar(100)",
                maxLength: 100,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "longtext")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "AccountName",
                table: "bank_accounts",
                type: "varchar(150)",
                maxLength: 150,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(255)")
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "AccountHolderName", "varchar(150) CHARACTER SET utf8mb4 NOT NULL DEFAULT ''");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "BranchAddress", "varchar(300) CHARACTER SET utf8mb4 NOT NULL DEFAULT ''");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "FarmerId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "MinimumBalance", "decimal(18,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "OpeningBalanceDate", "datetime(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "OwnerUserId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "Remarks", "varchar(500) CHARACTER SET utf8mb4 NOT NULL DEFAULT ''");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "RowVersion", "int NOT NULL DEFAULT 1");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_accounts", "TenantId", "varchar(64) CHARACTER SET utf8mb4 NULL");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `bank_account_transactions` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `TransactionNo` varchar(50) CHARACTER SET utf8mb4 NOT NULL,
    `AccountKind` varchar(20) CHARACTER SET utf8mb4 NOT NULL,
    `BankAccountId` int NULL,
    `CashAccountId` int NULL,
    `AccountName` varchar(150) CHARACTER SET utf8mb4 NOT NULL,
    `AccountNumber` varchar(100) CHARACTER SET utf8mb4 NOT NULL,
    `TransactionDate` datetime(6) NOT NULL,
    `TransactionType` varchar(60) CHARACTER SET utf8mb4 NOT NULL,
    `Category` varchar(100) CHARACTER SET utf8mb4 NOT NULL,
    `Mode` varchar(60) CHARACTER SET utf8mb4 NOT NULL DEFAULT '',
    `Description` varchar(300) CHARACTER SET utf8mb4 NOT NULL,
    `ReferenceNo` varchar(100) CHARACTER SET utf8mb4 NULL,
    `LinkedRef` varchar(100) CHARACTER SET utf8mb4 NULL,
    `Credit` decimal(18,2) NOT NULL,
    `Debit` decimal(18,2) NOT NULL,
    `RunningBalance` decimal(18,2) NOT NULL DEFAULT 0.00,
    `Status` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `Reconciled` tinyint(1) NOT NULL,
    `ReconciledDate` datetime(6) NULL,
    `Remarks` varchar(500) CHARACTER SET utf8mb4 NULL,
    `IdempotencyKey` varchar(120) CHARACTER SET utf8mb4 NULL,
    `CreatedAt` datetime(6) NOT NULL,
    `UpdatedAt` datetime(6) NULL,
    CONSTRAINT `PK_bank_account_transactions` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_account_transactions", "Mode", "varchar(60) CHARACTER SET utf8mb4 NOT NULL DEFAULT ''");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_account_transactions", "RunningBalance", "decimal(18,2) NOT NULL DEFAULT 0.00");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_account_transactions", "IdempotencyKey", "varchar(120) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "bank_account_transactions", "UpdatedAt", "datetime(6) NULL");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `bank_reconciliations` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BankAccountId` int NOT NULL,
    `AccountNumber` varchar(100) CHARACTER SET utf8mb4 NOT NULL,
    `StatementDate` datetime(6) NOT NULL,
    `StatementOpeningBalance` decimal(18,2) NOT NULL,
    `StatementClosingBalance` decimal(18,2) NOT NULL,
    `SystemBalance` decimal(18,2) NOT NULL,
    `DifferenceAmount` decimal(18,2) NOT NULL,
    `MatchedCount` int NOT NULL,
    `UnmatchedCount` int NOT NULL,
    `Status` varchar(40) CHARACTER SET utf8mb4 NOT NULL,
    `Notes` varchar(500) CHARACTER SET utf8mb4 NULL,
    `CreatedAt` datetime(6) NOT NULL,
    `UpdatedAt` datetime(6) NULL,
    CONSTRAINT `PK_bank_reconciliations` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_bank_reconciliations_bank_accounts_BankAccountId` FOREIGN KEY (`BankAccountId`) REFERENCES `bank_accounts` (`Id`) ON DELETE RESTRICT
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `cash_accounts` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `FarmerId` int NULL,
    `OwnerUserId` int NULL,
    `TenantId` varchar(64) CHARACTER SET utf8mb4 NULL,
    `AccountCode` varchar(50) CHARACTER SET utf8mb4 NOT NULL,
    `AccountName` varchar(150) CHARACTER SET utf8mb4 NOT NULL,
    `Location` varchar(150) CHARACTER SET utf8mb4 NOT NULL,
    `Custodian` varchar(120) CHARACTER SET utf8mb4 NULL,
    `OpeningBalance` decimal(18,2) NOT NULL,
    `CurrentBalance` decimal(18,2) NOT NULL,
    `Status` varchar(30) CHARACTER SET utf8mb4 NOT NULL,
    `Remarks` varchar(500) CHARACTER SET utf8mb4 NULL,
    `RowVersion` int NOT NULL DEFAULT 1,
    `CreatedAt` datetime(6) NOT NULL,
    `UpdatedAt` datetime(6) NULL,
    CONSTRAINT `PK_cash_accounts` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "cash_accounts", "FarmerId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "cash_accounts", "OwnerUserId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "cash_accounts", "TenantId", "varchar(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "cash_accounts", "RowVersion", "int NOT NULL DEFAULT 1");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `notification_preferences` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `UserId` int NOT NULL,
    `General` tinyint(1) NOT NULL,
    `Payments` tinyint(1) NOT NULL,
    `Loans` tinyint(1) NOT NULL,
    `LowStock` tinyint(1) NOT NULL,
    `Security` tinyint(1) NOT NULL,
    `UpdatedAt` datetime(6) NOT NULL,
    CONSTRAINT `PK_notification_preferences` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `notification_states` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `UserId` int NOT NULL,
    `NotificationKey` varchar(150) CHARACTER SET utf8mb4 NOT NULL,
    `IsRead` tinyint(1) NOT NULL,
    `IsCleared` tinyint(1) NOT NULL,
    `ReadAt` datetime(6) NULL,
    `ClearedAt` datetime(6) NULL,
    `FirstSeenAt` datetime(6) NOT NULL,
    `UpdatedAt` datetime(6) NOT NULL,
    CONSTRAINT `PK_notification_states` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `payment_modes` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `Code` varchar(50) CHARACTER SET utf8mb4 NOT NULL,
    `Name` varchar(80) CHARACTER SET utf8mb4 NOT NULL,
    `Description` varchar(250) CHARACTER SET utf8mb4 NULL,
    `IsBankLinked` tinyint(1) NOT NULL,
    `IsActive` tinyint(1) NOT NULL,
    `CreatedAt` datetime(6) NOT NULL,
    CONSTRAINT `PK_payment_modes` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_accounts", "IX_bank_accounts_AccountNumber", "`AccountNumber`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_BankAccountId", "`BankAccountId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_CashAccountId", "`CashAccountId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_IdempotencyKey", "`IdempotencyKey`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_ReferenceNo", "`ReferenceNo`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_TransactionDate", "`TransactionDate`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_account_transactions", "IX_bank_account_transactions_TransactionNo", "`TransactionNo`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_reconciliations", "IX_bank_reconciliations_BankAccountId", "`BankAccountId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_reconciliations", "IX_bank_reconciliations_StatementDate", "`StatementDate`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "bank_reconciliations", "IX_bank_reconciliations_Status", "`Status`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "cash_accounts", "IX_cash_accounts_AccountCode", "`AccountCode`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "cash_accounts", "IX_cash_accounts_AccountName", "`AccountName`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "notification_preferences", "IX_notification_preferences_UserId", "`UserId`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "notification_states", "IX_notification_states_UserId_NotificationKey", "`UserId`, `NotificationKey`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "payment_modes", "IX_payment_modes_Code", "`Code`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "payment_modes", "IX_payment_modes_Name", "`Name`");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "bank_account_transactions");

            migrationBuilder.DropTable(
                name: "bank_reconciliations");

            migrationBuilder.DropTable(
                name: "cash_accounts");

            migrationBuilder.DropTable(
                name: "notification_preferences");

            migrationBuilder.DropTable(
                name: "notification_states");

            migrationBuilder.DropTable(
                name: "payment_modes");

            migrationBuilder.DropIndex(
                name: "IX_bank_accounts_AccountNumber",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "loans");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "loans");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "loans");

            migrationBuilder.DropColumn(
                name: "DeletedAt",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "income_transactions");

            migrationBuilder.DropColumn(
                name: "FarmerId",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "finance_receipts");

            migrationBuilder.DropColumn(
                name: "FarmerId",
                table: "finance_payments");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "finance_payments");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "finance_payments");

            migrationBuilder.DropColumn(
                name: "AccountHolderName",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "BranchAddress",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "FarmerId",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "MinimumBalance",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "OpeningBalanceDate",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "Remarks",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "bank_accounts");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "bank_accounts");

            migrationBuilder.AlterColumn<string>(
                name: "Status",
                table: "bank_accounts",
                type: "longtext",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(30)",
                oldMaxLength: 30)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<decimal>(
                name: "OpeningBalance",
                table: "bank_accounts",
                type: "decimal(65,30)",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(18,2)");

            migrationBuilder.AlterColumn<string>(
                name: "Ifsc",
                table: "bank_accounts",
                type: "longtext",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(50)",
                oldMaxLength: 50)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<decimal>(
                name: "CurrentBalance",
                table: "bank_accounts",
                type: "decimal(65,30)",
                nullable: false,
                oldClrType: typeof(decimal),
                oldType: "decimal(18,2)");

            migrationBuilder.AlterColumn<string>(
                name: "Branch",
                table: "bank_accounts",
                type: "longtext",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(150)",
                oldMaxLength: 150)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "BankName",
                table: "bank_accounts",
                type: "longtext",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(150)",
                oldMaxLength: 150)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "AccountType",
                table: "bank_accounts",
                type: "longtext",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(60)",
                oldMaxLength: 60)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "AccountNumber",
                table: "bank_accounts",
                type: "longtext",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(100)",
                oldMaxLength: 100)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AlterColumn<string>(
                name: "AccountName",
                table: "bank_accounts",
                type: "varchar(255)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "varchar(150)",
                oldMaxLength: 150)
                .Annotation("MySql:CharSet", "utf8mb4")
                .OldAnnotation("MySql:CharSet", "utf8mb4");
        }
    }
}

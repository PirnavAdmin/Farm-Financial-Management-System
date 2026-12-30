using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Auth
{
    /// <inheritdoc />
    public partial class AddSuperAdminSupportAndSecurityHardening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Users, RefreshTokens, PasswordResets, LoginHistory, AuditLogs columns (idempotent)
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "users", "AccountType", "VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Individual'");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "users", "AltContact", "VARCHAR(30) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "users", "CompanyId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "users", "IsPrimaryOwner", "TINYINT(1) NOT NULL DEFAULT 0");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "refresh_tokens", "RememberMe", "TINYINT(1) NOT NULL DEFAULT 0");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "refresh_tokens", "RevokedAt", "DATETIME(6) NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "refresh_tokens", "TokenFamilyId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "password_resets", "FailedAttempts", "INT NOT NULL DEFAULT 0");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "login_history", "CompanyName", "VARCHAR(150) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "login_history", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "audit_logs", "CompanyName", "VARCHAR(150) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "audit_logs", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");

            // SuperAdmin & Support tables (idempotent)
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `companies` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `Code` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL,
    `Name` VARCHAR(150) CHARACTER SET utf8mb4 NOT NULL,
    `Type` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Organization',
    `RegistrationNumber` VARCHAR(80) CHARACTER SET utf8mb4 NULL,
    `OwnerUserId` INT NULL,
    `OwnerName` VARCHAR(120) CHARACTER SET utf8mb4 NULL,
    `Email` VARCHAR(150) CHARACTER SET utf8mb4 NULL,
    `Phone` VARCHAR(30) CHARACTER SET utf8mb4 NULL,
    `AltContact` VARCHAR(30) CHARACTER SET utf8mb4 NULL,
    `Address` VARCHAR(255) CHARACTER SET utf8mb4 NULL,
    `Village` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `Mandal` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `District` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `State` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `Country` VARCHAR(100) CHARACTER SET utf8mb4 NULL,
    `PinCode` VARCHAR(20) CHARACTER SET utf8mb4 NULL,
    `TaxNumber` VARCHAR(50) CHARACTER SET utf8mb4 NULL,
    `FinancialYear` VARCHAR(20) CHARACTER SET utf8mb4 NOT NULL DEFAULT '2026-2027',
    `Currency` VARCHAR(10) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'INR',
    `Timezone` VARCHAR(50) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Asia/Kolkata',
    `Status` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Active',
    `RegistrationDate` DATETIME(6) NOT NULL,
    `LogoUrl` VARCHAR(500) CHARACTER SET utf8mb4 NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    CONSTRAINT `PK_companies` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `field_analysis_records` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `TenantId` VARCHAR(64) CHARACTER SET utf8mb4 NULL,
    `UserId` INT NULL,
    `CropName` VARCHAR(120) CHARACTER SET utf8mb4 NULL,
    `Notes` VARCHAR(500) CHARACTER SET utf8mb4 NULL,
    `ImageFileName` VARCHAR(255) CHARACTER SET utf8mb4 NULL,
    `HealthStatus` VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL,
    `ConfidenceScore` DECIMAL(5,2) NOT NULL,
    `DetectedIssuesJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `RecommendationsJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT `PK_field_analysis_records` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `integration_configs` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `Key` VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL,
    `Name` VARCHAR(120) CHARACTER SET utf8mb4 NOT NULL,
    `Provider` VARCHAR(80) CHARACTER SET utf8mb4 NOT NULL,
    `IsEnabled` TINYINT(1) NOT NULL,
    `Status` VARCHAR(40) CHARACTER SET utf8mb4 NOT NULL,
    `EndpointUrl` VARCHAR(300) CHARACTER SET utf8mb4 NULL,
    `ConfigJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `LastTestedAt` DATETIME(6) NULL,
    `LastTestResult` VARCHAR(300) CHARACTER SET utf8mb4 NULL,
    `UpdatedAt` DATETIME(6) NOT NULL,
    CONSTRAINT `PK_integration_configs` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `platform_modules` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `ModuleKey` VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL,
    `Name` VARCHAR(120) CHARACTER SET utf8mb4 NOT NULL,
    `Description` VARCHAR(300) CHARACTER SET utf8mb4 NULL,
    `Category` VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL,
    `IsGloballyEnabled` TINYINT(1) NOT NULL DEFAULT 1,
    `UpdatedAt` DATETIME(6) NOT NULL,
    CONSTRAINT `PK_platform_modules` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `platform_settings` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `Key` VARCHAR(80) CHARACTER SET utf8mb4 NOT NULL,
    `Value` VARCHAR(500) CHARACTER SET utf8mb4 NOT NULL,
    `Description` VARCHAR(250) CHARACTER SET utf8mb4 NULL,
    `UpdatedAt` DATETIME(6) NOT NULL,
    CONSTRAINT `PK_platform_settings` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `support_tickets` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `TicketCode` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL,
    `TenantId` VARCHAR(64) CHARACTER SET utf8mb4 NULL,
    `UserId` INT NULL,
    `UserName` VARCHAR(120) CHARACTER SET utf8mb4 NULL,
    `UserEmail` VARCHAR(150) CHARACTER SET utf8mb4 NULL,
    `Category` VARCHAR(40) CHARACTER SET utf8mb4 NOT NULL,
    `Subject` VARCHAR(200) CHARACTER SET utf8mb4 NOT NULL,
    `Description` LONGTEXT CHARACTER SET utf8mb4 NOT NULL,
    `Priority` VARCHAR(20) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Medium',
    `Status` VARCHAR(30) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Open',
    `AdminResponse` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    `ResolvedAt` DATETIME(6) NULL,
    CONSTRAINT `PK_support_tickets` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `tenant_modules` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `CompanyId` INT NOT NULL,
    `ModuleKey` VARCHAR(60) CHARACTER SET utf8mb4 NOT NULL,
    `IsEnabled` TINYINT(1) NOT NULL DEFAULT 1,
    `UpdatedAt` DATETIME(6) NOT NULL,
    CONSTRAINT `PK_tenant_modules` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "companies", "IX_companies_Code", "`Code`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "integration_configs", "IX_integration_configs_Key", "`Key`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "platform_modules", "IX_platform_modules_ModuleKey", "`ModuleKey`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "platform_settings", "IX_platform_settings_Key", "`Key`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "support_tickets", "IX_support_tickets_TicketCode", "`TicketCode`", unique: true);
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "tenant_modules", "IX_tenant_modules_CompanyId_ModuleKey", "`CompanyId`, `ModuleKey`", unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "companies");

            migrationBuilder.DropTable(
                name: "field_analysis_records");

            migrationBuilder.DropTable(
                name: "integration_configs");

            migrationBuilder.DropTable(
                name: "platform_modules");

            migrationBuilder.DropTable(
                name: "platform_settings");

            migrationBuilder.DropTable(
                name: "support_tickets");

            migrationBuilder.DropTable(
                name: "tenant_modules");

            migrationBuilder.DropColumn(
                name: "AccountType",
                table: "users");

            migrationBuilder.DropColumn(
                name: "AltContact",
                table: "users");

            migrationBuilder.DropColumn(
                name: "CompanyId",
                table: "users");

            migrationBuilder.DropColumn(
                name: "IsPrimaryOwner",
                table: "users");

            migrationBuilder.DropColumn(
                name: "RememberMe",
                table: "refresh_tokens");

            migrationBuilder.DropColumn(
                name: "RevokedAt",
                table: "refresh_tokens");

            migrationBuilder.DropColumn(
                name: "TokenFamilyId",
                table: "refresh_tokens");

            migrationBuilder.DropColumn(
                name: "FailedAttempts",
                table: "password_resets");

            migrationBuilder.DropColumn(
                name: "CompanyName",
                table: "login_history");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "login_history");

            migrationBuilder.DropColumn(
                name: "CompanyName",
                table: "audit_logs");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "audit_logs");
        }
    }
}

using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Auth
{
    /// <inheritdoc />
    public partial class AddAuthSettingsAndRoleActiveColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "roles", "IsActive", "tinyint(1) NOT NULL DEFAULT 1");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "company_settings", "BusinessType", "varchar(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "company_settings", "FinancialYear", "varchar(20) CHARACTER SET utf8mb4 NOT NULL DEFAULT '2026-2027'");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "company_settings", "State", "varchar(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "company_settings", "Village", "varchar(100) CHARACTER SET utf8mb4 NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsActive",
                table: "roles");

            migrationBuilder.DropColumn(
                name: "BusinessType",
                table: "company_settings");

            migrationBuilder.DropColumn(
                name: "FinancialYear",
                table: "company_settings");

            migrationBuilder.DropColumn(
                name: "State",
                table: "company_settings");

            migrationBuilder.DropColumn(
                name: "Village",
                table: "company_settings");
        }
    }
}

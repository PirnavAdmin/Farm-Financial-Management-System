using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Auth
{
    /// <inheritdoc />
    public partial class AddUserTenantAndFarmerClaims : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "users", "FarmerId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "users", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "company_settings", "SingletonKey", "INT NOT NULL DEFAULT 1");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "company_settings", "IX_company_settings_SingletonKey", "`SingletonKey`", unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_company_settings_SingletonKey",
                table: "company_settings");

            migrationBuilder.DropColumn(
                name: "FarmerId",
                table: "users");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "users");

            migrationBuilder.DropColumn(
                name: "SingletonKey",
                table: "company_settings");
        }
    }
}

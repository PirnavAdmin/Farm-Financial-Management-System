using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Sales
{
    /// <inheritdoc />
    public partial class AddSaleTenantAndOwnerColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "Sales", "OwnerUserId", "INT NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "Sales", "TenantId", "VARCHAR(64) CHARACTER SET utf8mb4 NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "OwnerUserId",
                table: "Sales");

            migrationBuilder.DropColumn(
                name: "TenantId",
                table: "Sales");
        }
    }
}

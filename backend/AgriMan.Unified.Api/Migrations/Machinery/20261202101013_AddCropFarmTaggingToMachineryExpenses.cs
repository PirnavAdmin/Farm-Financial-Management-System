using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Machinery
{
    /// <inheritdoc />
    public partial class AddCropFarmTaggingToMachineryExpenses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "CropId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "CropName", "varchar(100) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "FarmId", "int NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "FarmName", "varchar(150) CHARACTER SET utf8mb4 NULL");
            MySqlMigrationHelper.AddColumnIfNotExists(migrationBuilder, "machinery_expenses", "FarmerId", "int NULL");

            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_expenses", "IX_machinery_expenses_CropId", "`CropId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_expenses", "IX_machinery_expenses_FarmerId", "`FarmerId`");
            MySqlMigrationHelper.CreateIndexIfNotExists(migrationBuilder, "machinery_expenses", "IX_machinery_expenses_FarmId", "`FarmId`");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_machinery_expenses_CropId",
                table: "machinery_expenses");

            migrationBuilder.DropIndex(
                name: "IX_machinery_expenses_FarmerId",
                table: "machinery_expenses");

            migrationBuilder.DropIndex(
                name: "IX_machinery_expenses_FarmId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "CropId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "CropName",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "FarmId",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "FarmName",
                table: "machinery_expenses");

            migrationBuilder.DropColumn(
                name: "FarmerId",
                table: "machinery_expenses");
        }
    }
}

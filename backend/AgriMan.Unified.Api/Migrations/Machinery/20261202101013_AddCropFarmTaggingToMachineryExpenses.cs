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
            migrationBuilder.AddColumn<int>(
                name: "CropId",
                table: "machinery_expenses",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CropName",
                table: "machinery_expenses",
                type: "varchar(100)",
                maxLength: 100,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<int>(
                name: "FarmId",
                table: "machinery_expenses",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FarmName",
                table: "machinery_expenses",
                type: "varchar(150)",
                maxLength: 150,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<int>(
                name: "FarmerId",
                table: "machinery_expenses",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_machinery_expenses_CropId",
                table: "machinery_expenses",
                column: "CropId");

            migrationBuilder.CreateIndex(
                name: "IX_machinery_expenses_FarmerId",
                table: "machinery_expenses",
                column: "FarmerId");

            migrationBuilder.CreateIndex(
                name: "IX_machinery_expenses_FarmId",
                table: "machinery_expenses",
                column: "FarmId");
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

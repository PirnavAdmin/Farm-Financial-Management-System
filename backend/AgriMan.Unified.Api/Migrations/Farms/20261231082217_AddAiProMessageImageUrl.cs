using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class AddAiProMessageImageUrl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            MySqlMigrationHelper.AddColumnIfNotExists(
                migrationBuilder,
                "ai_pro_chat_messages",
                "ImageUrl",
                "LONGTEXT CHARACTER SET utf8mb4 NULL AFTER `AttachmentName`");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ImageUrl",
                table: "ai_pro_chat_messages");
        }
    }
}

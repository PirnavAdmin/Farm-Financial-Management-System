using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Farms
{
    /// <inheritdoc />
    public partial class AddAiProChatPersistence : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Idempotent table creation for AGRIMAN AI Pro (Module 22) conversation & message persistence
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `ai_pro_conversations` (
    `Id` VARCHAR(100) CHARACTER SET utf8mb4 NOT NULL,
    `Title` VARCHAR(160) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'New Conversation',
    `Language` VARCHAR(10) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'en',
    `UserId` INT NULL,
    `TenantId` VARCHAR(64) CHARACTER SET utf8mb4 NULL,
    `IsDeleted` TINYINT(1) NOT NULL DEFAULT 0,
    `CreatedAtUtc` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAtUtc` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT `PK_ai_pro_conversations` PRIMARY KEY (`Id`)
) ENGINE=InnoDB CHARACTER SET=utf8mb4;");

            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `ai_pro_chat_messages` (
    `Id` BIGINT NOT NULL AUTO_INCREMENT,
    `ConversationId` VARCHAR(100) CHARACTER SET utf8mb4 NOT NULL,
    `Role` VARCHAR(20) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'user',
    `Text` LONGTEXT CHARACTER SET utf8mb4 NOT NULL,
    `Topic` VARCHAR(50) CHARACTER SET utf8mb4 NULL,
    `DataSource` VARCHAR(60) CHARACTER SET utf8mb4 NULL,
    `IsLiveData` TINYINT(1) NOT NULL DEFAULT 1,
    `AttachmentName` VARCHAR(255) CHARACTER SET utf8mb4 NULL,
    `HighlightsJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `ActionsJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `PendingActionJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `SuggestedFollowUpsJson` LONGTEXT CHARACTER SET utf8mb4 NULL,
    `Feedback` VARCHAR(10) CHARACTER SET utf8mb4 NULL,
    `CreatedAtUtc` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT `PK_ai_pro_chat_messages` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_ai_pro_chat_messages_ai_pro_conversations_ConversationId` FOREIGN KEY (`ConversationId`) REFERENCES `ai_pro_conversations` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB CHARACTER SET=utf8mb4;");

            MySqlMigrationHelper.CreateIndexIfNotExists(
                migrationBuilder,
                "ai_pro_chat_messages",
                "IX_ai_pro_chat_messages_ConversationId_CreatedAtUtc",
                "`ConversationId`, `CreatedAtUtc`");

            MySqlMigrationHelper.CreateIndexIfNotExists(
                migrationBuilder,
                "ai_pro_conversations",
                "IX_ai_pro_conversations_UserId_TenantId_IsDeleted_UpdatedAtUtc",
                "`UserId`, `TenantId`, `IsDeleted`, `UpdatedAtUtc`");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ai_pro_chat_messages");

            migrationBuilder.DropTable(
                name: "ai_pro_conversations");
        }
    }
}

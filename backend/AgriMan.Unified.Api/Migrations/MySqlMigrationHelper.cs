using Microsoft.EntityFrameworkCore.Migrations;

namespace AgriMan.Unified.Api.Migrations
{
    /// <summary>
    /// Helper for idempotent MySQL 8 DDL inside EF Core migrations (uses the official Pomelo
    /// stored-procedure pattern with no @-user-variables so AllowUserVariables is not required).
    /// Ensures migrations succeed cleanly on both brand-new databases and pre-existing databases
    /// previously aligned by startup Ensure*SchemaAsync helpers.
    /// </summary>
    internal static class MySqlMigrationHelper
    {
        public static void AddColumnIfNotExists(
            MigrationBuilder migrationBuilder,
            string table,
            string column,
            string columnDefinition)
        {
            migrationBuilder.Sql("DROP PROCEDURE IF EXISTS `__agriman_ef_ddl`;");
            migrationBuilder.Sql($@"
CREATE PROCEDURE `__agriman_ef_ddl`()
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{table}' AND COLUMN_NAME = '{column}'
    ) THEN
        ALTER TABLE `{table}` ADD COLUMN `{column}` {columnDefinition};
    END IF;
END;");
            migrationBuilder.Sql("CALL `__agriman_ef_ddl`();");
            migrationBuilder.Sql("DROP PROCEDURE IF EXISTS `__agriman_ef_ddl`;");
        }

        public static void CreateIndexIfNotExists(
            MigrationBuilder migrationBuilder,
            string table,
            string indexName,
            string columnsSql,
            bool unique = false)
        {
            var uniqueKeyword = unique ? "UNIQUE " : string.Empty;
            migrationBuilder.Sql("DROP PROCEDURE IF EXISTS `__agriman_ef_ddl`;");
            migrationBuilder.Sql($@"
CREATE PROCEDURE `__agriman_ef_ddl`()
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{table}' AND INDEX_NAME = '{indexName}'
    ) THEN
        CREATE {uniqueKeyword}INDEX `{indexName}` ON `{table}` ({columnsSql});
    END IF;
END;");
            migrationBuilder.Sql("CALL `__agriman_ef_ddl`();");
            migrationBuilder.Sql("DROP PROCEDURE IF EXISTS `__agriman_ef_ddl`;");
        }

        public static void DropIndexIfExists(
            MigrationBuilder migrationBuilder,
            string table,
            string indexName)
        {
            migrationBuilder.Sql("DROP PROCEDURE IF EXISTS `__agriman_ef_ddl`;");
            migrationBuilder.Sql($@"
CREATE PROCEDURE `__agriman_ef_ddl`()
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '{table}' AND INDEX_NAME = '{indexName}'
    ) THEN
        DROP INDEX `{indexName}` ON `{table}`;
    END IF;
END;");
            migrationBuilder.Sql("CALL `__agriman_ef_ddl`();");
            migrationBuilder.Sql("DROP PROCEDURE IF EXISTS `__agriman_ef_ddl`;");
        }
    }
}

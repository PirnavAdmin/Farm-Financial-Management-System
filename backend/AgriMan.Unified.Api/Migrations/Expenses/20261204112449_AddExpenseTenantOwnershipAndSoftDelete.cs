using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Expenses
{
    /// <inheritdoc />
    public partial class AddExpenseTenantOwnershipAndSoftDelete : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "deleted_at",
                table: "expense_transactions",
                type: "datetime(6)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "farmer_id",
                table: "expense_transactions",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "is_deleted",
                table: "expense_transactions",
                type: "tinyint(1)",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "owner_user_id",
                table: "expense_transactions",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "tenant_id",
                table: "expense_transactions",
                type: "varchar(64)",
                maxLength: 64,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.UpdateData(
                table: "expense_transactions",
                keyColumn: "id",
                keyValue: 1,
                columns: new[] { "deleted_at", "farmer_id", "owner_user_id", "tenant_id" },
                values: new object[] { null, null, null, null });

            migrationBuilder.UpdateData(
                table: "expense_transactions",
                keyColumn: "id",
                keyValue: 2,
                columns: new[] { "deleted_at", "farmer_id", "owner_user_id", "tenant_id" },
                values: new object[] { null, null, null, null });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "deleted_at",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "farmer_id",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "is_deleted",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "owner_user_id",
                table: "expense_transactions");

            migrationBuilder.DropColumn(
                name: "tenant_id",
                table: "expense_transactions");
        }
    }
}

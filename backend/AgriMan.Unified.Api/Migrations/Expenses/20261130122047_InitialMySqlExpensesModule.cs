using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AgriMan.Unified.Api.Migrations.Expenses
{
    /// <inheritdoc />
    public partial class InitialMySqlExpensesModule : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("MySql:CharSet", "utf8mb4");

            // Idempotent MySQL 8.0 DDL so this migration succeeds on both fresh and pre-existing agriman_db instances.
            migrationBuilder.Sql(@"
CREATE TABLE IF NOT EXISTS `expense_categories` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (`id`),
    UNIQUE KEY `IX_expense_categories_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expense_transactions` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `expense_no` VARCHAR(50) NOT NULL,
    `expense_date` DATETIME(6) NOT NULL,
    `farmer` VARCHAR(100) NOT NULL,
    `farm` VARCHAR(100) NOT NULL,
    `crop` VARCHAR(100) NOT NULL,
    `category_id` INT NULL,
    `expense_category` VARCHAR(100) NOT NULL,
    `supplier` VARCHAR(150) NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `amount` DECIMAL(18,2) NOT NULL,
    `payment_mode` VARCHAR(50) NOT NULL DEFAULT 'Cash',
    `reference_no` VARCHAR(100) NULL,
    `remarks` VARCHAR(500) NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Paid',
    `receipt_attachment_url` VARCHAR(500) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updated_at` DATETIME(6) NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `IX_expense_transactions_expense_no` (`expense_no`),
    KEY `IX_expense_transactions_expense_date` (`expense_date`),
    KEY `IX_expense_transactions_farmer` (`farmer`),
    KEY `IX_expense_transactions_farm` (`farm`),
    KEY `IX_expense_transactions_crop` (`crop`),
    KEY `IX_expense_transactions_category_id` (`category_id`),
    KEY `IX_expense_transactions_expense_category` (`expense_category`),
    KEY `IX_expense_transactions_supplier` (`supplier`),
    KEY `IX_expense_transactions_payment_mode` (`payment_mode`),
    KEY `IX_expense_transactions_status` (`status`),
    CONSTRAINT `FK_expense_transactions_expense_categories_category_id`
        FOREIGN KEY (`category_id`) REFERENCES `expense_categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expense_items` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `expense_id` INT NOT NULL,
    `item_name` VARCHAR(150) NOT NULL,
    `quantity` DECIMAL(18,2) NOT NULL,
    `unit` VARCHAR(20) NOT NULL DEFAULT 'unit',
    `unit_price` DECIMAL(18,2) NOT NULL,
    `total_amount` DECIMAL(18,2) NOT NULL,
    `remarks` VARCHAR(255) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (`id`),
    KEY `IX_expense_items_expense_id` (`expense_id`),
    CONSTRAINT `FK_expense_items_expense_transactions_expense_id`
        FOREIGN KEY (`expense_id`) REFERENCES `expense_transactions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expense_payments` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `expense_id` INT NOT NULL,
    `payment_date` DATETIME(6) NOT NULL,
    `payment_mode` VARCHAR(50) NOT NULL,
    `amount` DECIMAL(18,2) NOT NULL,
    `bank_or_cash` VARCHAR(100) NOT NULL,
    `reference_no` VARCHAR(100) NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Completed',
    `remarks` VARCHAR(500) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (`id`),
    KEY `IX_expense_payments_expense_id` (`expense_id`),
    CONSTRAINT `FK_expense_payments_expense_transactions_expense_id`
        FOREIGN KEY (`expense_id`) REFERENCES `expense_transactions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `expense_categories` (`id`, `code`, `created_at`, `description`, `is_active`, `name`) VALUES
(1, 'FERTILIZERS', '2026-01-01 00:00:00', 'Nutrients, chemical fertilizers, organic compost, urea, potash, and micronutrients', 1, 'Fertilizers'),
(2, 'LABOUR', '2026-01-01 00:00:00', 'Daily wage labour, harvesting, weeding, sowing, sprayers, and farm workers', 1, 'Labour'),
(3, 'SEEDS', '2026-01-01 00:00:00', 'Certified seeds, hybrid varieties, nursery saplings, and planting materials', 1, 'Seeds & Seedlings'),
(4, 'PESTICIDES', '2026-01-01 00:00:00', 'Insecticides, fungicides, herbicides, biopesticides, and crop protectants', 1, 'Pesticides & Crop Protection'),
(5, 'MACHINERY', '2026-01-01 00:00:00', 'Tractor rental, combine harvesters, rotavator, thresher, and machinery hire charges', 1, 'Machinery & Equipment Rental'),
(6, 'FUEL_ENERGY', '2026-01-01 00:00:00', 'Diesel for tractors and water pumps, generator fuel, and farm electricity bills', 1, 'Fuel & Electricity'),
(7, 'IRRIGATION', '2026-01-01 00:00:00', 'Borewell repairs, drip irrigation pipes, sprinkler maintenance, water tanker purchase', 1, 'Irrigation & Water'),
(8, 'VETERINARY', '2026-01-01 00:00:00', 'Livestock fodder, cattle feed, vaccines, medicines, veterinary doctor charges', 1, 'Veterinary & Animal Feed'),
(9, 'LAND_RENT', '2026-01-01 00:00:00', 'Annual farmland lease rent, agricultural warehouse storage rental fees', 1, 'Land Lease & Rent'),
(10, 'MISCELLANEOUS', '2026-01-01 00:00:00', 'Fencing repairs, gunny bags, transport and haulage, miscellaneous farm expenses', 1, 'Miscellaneous & Maintenance');
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
DROP TABLE IF EXISTS `expense_payments`;
DROP TABLE IF EXISTS `expense_items`;
DROP TABLE IF EXISTS `expense_transactions`;
DROP TABLE IF EXISTS `expense_categories`;
");
        }
    }
}

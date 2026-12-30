using AgriMan.Expenses.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Expenses.Api.Data;

/// <summary>
/// Entity Framework Core database context for the AGRIMAN Expenses module.
/// Configured for Microsoft SQL Server with database 'expendituredb'.
/// </summary>
public class ExpenseDbContext : DbContext
{
    public ExpenseDbContext(DbContextOptions<ExpenseDbContext> options) : base(options)
    {
    }

    public DbSet<ExpenseCategory> ExpenseCategories => Set<ExpenseCategory>();
    public DbSet<ExpenseTransaction> ExpenseTransactions => Set<ExpenseTransaction>();
    public DbSet<ExpenseItem> ExpenseItems => Set<ExpenseItem>();
    public DbSet<ExpensePayment> ExpensePayments => Set<ExpensePayment>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // 1. ExpenseCategory entity configuration
        modelBuilder.Entity<ExpenseCategory>(entity =>
        {
            entity.ToTable("expense_categories");
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => new { e.TenantId, e.Code }).IsUnique();
            entity.Property(e => e.Code).HasMaxLength(50).IsRequired();
            entity.Property(e => e.Name).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Description).HasMaxLength(255);
            entity.Property(e => e.Group).HasMaxLength(100);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
        });

        // 2. ExpenseTransaction entity configuration
        modelBuilder.Entity<ExpenseTransaction>(entity =>
        {
            entity.ToTable("expense_transactions");
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => new { e.TenantId, e.ExpenseNo }).IsUnique();
            entity.HasIndex(e => e.ExpenseDate);
            entity.HasIndex(e => e.Farmer);
            entity.HasIndex(e => e.Farm);
            entity.HasIndex(e => e.Crop);
            entity.HasIndex(e => e.ExpenseCategory);
            entity.HasIndex(e => e.Supplier);
            entity.HasIndex(e => e.PaymentMode);
            entity.HasIndex(e => e.Status);

            entity.Property(e => e.ExpenseNo).HasMaxLength(50).IsRequired();
            entity.Property(e => e.Farmer).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Farm).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Crop).HasMaxLength(100).IsRequired();
            entity.Property(e => e.ExpenseCategory).HasMaxLength(100).IsRequired();
            entity.Property(e => e.Supplier).HasMaxLength(150).IsRequired();
            entity.Property(e => e.Description).HasMaxLength(500).IsRequired();
            entity.Property(e => e.Amount).HasPrecision(18, 2);
            entity.Property(e => e.GrossAmount).HasPrecision(18, 2);
            entity.Property(e => e.Discount).HasPrecision(18, 2);
            entity.Property(e => e.TaxPercent).HasPrecision(5, 2);
            entity.Property(e => e.TaxAmount).HasPrecision(18, 2);
            entity.Property(e => e.OtherCharges).HasPrecision(18, 2);
            entity.Property(e => e.Subcategory).HasMaxLength(100);
            entity.Property(e => e.FieldParcel).HasMaxLength(100);
            entity.Property(e => e.Season).HasMaxLength(100);
            entity.Property(e => e.InvoiceNo).HasMaxLength(100);
            entity.Property(e => e.SupplierRef).HasMaxLength(100);
            entity.Property(e => e.PaymentMode).HasMaxLength(50).HasDefaultValue("Cash");
            entity.Property(e => e.ReferenceNo).HasMaxLength(100);
            entity.Property(e => e.Remarks).HasMaxLength(500);
            entity.Property(e => e.Status).HasMaxLength(50).HasDefaultValue("Paid");
            entity.Property(e => e.ReceiptAttachmentUrl).HasMaxLength(500);
            entity.Property(e => e.TenantId).HasMaxLength(64);
            entity.Property(e => e.IsDeleted).HasDefaultValue(false);
            entity.Property(e => e.RowVersion).IsConcurrencyToken().HasDefaultValue(1);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");

            entity.HasOne(e => e.Category)
                  .WithMany(c => c.Expenses)
                  .HasForeignKey(e => e.CategoryId)
                  .OnDelete(DeleteBehavior.SetNull);

            entity.HasMany(e => e.Items)
                  .WithOne(i => i.Expense)
                  .HasForeignKey(i => i.ExpenseId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasMany(e => e.Payments)
                  .WithOne(p => p.Expense)
                  .HasForeignKey(p => p.ExpenseId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        // 3. ExpenseItem entity configuration
        modelBuilder.Entity<ExpenseItem>(entity =>
        {
            entity.ToTable("expense_items");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.ItemName).HasMaxLength(150).IsRequired();
            entity.Property(e => e.Unit).HasMaxLength(20).HasDefaultValue("unit");
            entity.Property(e => e.Quantity).HasPrecision(18, 2);
            entity.Property(e => e.UnitPrice).HasPrecision(18, 2);
            entity.Property(e => e.TotalAmount).HasPrecision(18, 2);
            entity.Property(e => e.Remarks).HasMaxLength(255);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
        });

        // 4. ExpensePayment entity configuration
        modelBuilder.Entity<ExpensePayment>(entity =>
        {
            entity.ToTable("expense_payments");
            entity.HasKey(e => e.Id);
            entity.Property(e => e.PaymentMode).HasMaxLength(50).IsRequired();
            entity.Property(e => e.Amount).HasPrecision(18, 2);
            entity.Property(e => e.BankOrCash).HasMaxLength(100).IsRequired();
            entity.Property(e => e.ReferenceNo).HasMaxLength(100);
            entity.Property(e => e.Status).HasMaxLength(50).HasDefaultValue("Completed");
            entity.Property(e => e.Remarks).HasMaxLength(500);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("CURRENT_TIMESTAMP(6)");
        });

        // 5. Seed Expense Categories
        modelBuilder.Entity<ExpenseCategory>().HasData(
            new ExpenseCategory { Id = 1, Code = "FERTILIZERS", Name = "Fertilizers", Description = "Nutrients, chemical fertilizers, organic compost, urea, potash, and micronutrients", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 2, Code = "LABOUR", Name = "Labour", Description = "Daily wage labour, harvesting, weeding, sowing, sprayers, and farm workers", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 3, Code = "SEEDS", Name = "Seeds & Seedlings", Description = "Certified seeds, hybrid varieties, nursery saplings, and planting materials", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 4, Code = "PESTICIDES", Name = "Pesticides & Crop Protection", Description = "Insecticides, fungicides, herbicides, biopesticides, and crop protectants", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 5, Code = "MACHINERY", Name = "Machinery & Equipment Rental", Description = "Tractor rental, combine harvesters, rotavator, thresher, and machinery hire charges", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 6, Code = "FUEL_ENERGY", Name = "Fuel & Electricity", Description = "Diesel for tractors and water pumps, generator fuel, and farm electricity bills", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 7, Code = "IRRIGATION", Name = "Irrigation & Water", Description = "Borewell repairs, drip irrigation pipes, sprinkler maintenance, water tanker purchase", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 8, Code = "VETERINARY", Name = "Veterinary & Animal Feed", Description = "Livestock fodder, cattle feed, vaccines, medicines, veterinary doctor charges", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 9, Code = "LAND_RENT", Name = "Land Lease & Rent", Description = "Annual farmland lease rent, agricultural warehouse storage rental fees", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            new ExpenseCategory { Id = 10, Code = "MISCELLANEOUS", Name = "Miscellaneous & Maintenance", Description = "Fencing repairs, gunny bags, transport and haulage, miscellaneous farm expenses", IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) }
        );

        // 6. Seed Expense Transactions (matching the UI screenshot exactly!)
        modelBuilder.Entity<ExpenseTransaction>().HasData(
            new ExpenseTransaction
            {
                Id = 1,
                ExpenseNo = "EXP-2026-0098",
                ExpenseDate = new DateTime(2026, 10, 22, 0, 0, 0, DateTimeKind.Utc),
                Farmer = "Arjun Mehta",
                Farm = "North Field",
                Crop = "Paddy",
                CategoryId = 1,
                ExpenseCategory = "Fertilizers",
                Supplier = "GreenGrow Supplies",
                Description = "Urea and potash",
                Amount = 18500.00m,
                PaymentMode = "Bank",
                ReferenceNo = "UTR-09133",
                Remarks = "Season initial fertilizer application",
                Status = "Paid",
                CreatedAt = new DateTime(2026, 10, 22, 10, 0, 0, DateTimeKind.Utc)
            },
            new ExpenseTransaction
            {
                Id = 2,
                ExpenseNo = "EXP-2026-0097",
                ExpenseDate = new DateTime(2026, 10, 18, 0, 0, 0, DateTimeKind.Utc),
                Farmer = "Priya Sharma",
                Farm = "Lake Farm",
                Crop = "Cotton",
                CategoryId = 2,
                ExpenseCategory = "Labour",
                Supplier = "Village Labour Group",
                Description = "Weeding labour",
                Amount = 8400.00m,
                PaymentMode = "Cash",
                ReferenceNo = null,
                Remarks = "Field work weeding stage 1",
                Status = "Paid",
                CreatedAt = new DateTime(2026, 10, 18, 9, 30, 0, DateTimeKind.Utc)
            }
        );

        // 7. Seed Expense Items
        modelBuilder.Entity<ExpenseItem>().HasData(
            new ExpenseItem
            {
                Id = 1,
                ExpenseId = 1,
                ItemName = "Urea Fertilizer 50kg bag",
                Quantity = 10m,
                Unit = "bags",
                UnitPrice = 1100.00m,
                TotalAmount = 11000.00m,
                Remarks = "IFFCO Urea high quality",
                CreatedAt = new DateTime(2026, 10, 22, 10, 0, 0, DateTimeKind.Utc)
            },
            new ExpenseItem
            {
                Id = 2,
                ExpenseId = 1,
                ItemName = "Muriate of Potash (MOP) 50kg bag",
                Quantity = 5m,
                Unit = "bags",
                UnitPrice = 1500.00m,
                TotalAmount = 7500.00m,
                Remarks = "Potash basal dressing",
                CreatedAt = new DateTime(2026, 10, 22, 10, 0, 0, DateTimeKind.Utc)
            },
            new ExpenseItem
            {
                Id = 3,
                ExpenseId = 2,
                ItemName = "Manual Weeding Labour",
                Quantity = 21m,
                Unit = "man-days",
                UnitPrice = 400.00m,
                TotalAmount = 8400.00m,
                Remarks = "7 workers for 3 days weeding cotton field",
                CreatedAt = new DateTime(2026, 10, 18, 9, 30, 0, DateTimeKind.Utc)
            }
        );

        // 8. Seed Expense Payments
        modelBuilder.Entity<ExpensePayment>().HasData(
            new ExpensePayment
            {
                Id = 1,
                ExpenseId = 1,
                PaymentDate = new DateTime(2026, 10, 22, 10, 15, 0, DateTimeKind.Utc),
                PaymentMode = "Bank",
                Amount = 18500.00m,
                BankOrCash = "State Bank of India (Current A/c)",
                ReferenceNo = "UTR-09133",
                Status = "Completed",
                Remarks = "Direct RTGS/NEFT settlement to GreenGrow Supplies",
                CreatedAt = new DateTime(2026, 10, 22, 10, 15, 0, DateTimeKind.Utc)
            },
            new ExpensePayment
            {
                Id = 2,
                ExpenseId = 2,
                PaymentDate = new DateTime(2026, 10, 18, 17, 0, 0, DateTimeKind.Utc),
                PaymentMode = "Cash",
                Amount = 8400.00m,
                BankOrCash = "Cash in Hand",
                ReferenceNo = "CASH-VOUCHER-0097",
                Status = "Completed",
                Remarks = "Disbursed to labour group head",
                CreatedAt = new DateTime(2026, 10, 18, 17, 0, 0, DateTimeKind.Utc)
            }
        );
    }

    public static async Task EnsureExpenseSchemaAsync(ExpenseDbContext context)
    {
        try
        {
            if (context.Database.IsRelational())
            {
                await context.Database.ExecuteSqlRawAsync(@"
CREATE TABLE IF NOT EXISTS `expense_payments` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `expense_id` INT NOT NULL,
    `payment_date` DATETIME(6) NOT NULL,
    `payment_mode` VARCHAR(50) NOT NULL,
    `amount` DECIMAL(18,2) NOT NULL,
    `bank_or_cash` VARCHAR(100) NOT NULL DEFAULT 'Cash',
    `reference_no` VARCHAR(100) NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Completed',
    `remarks` VARCHAR(500) NULL,
    `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (`id`),
    KEY `IX_expense_payments_expense_id` (`expense_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

                await AlignColumnAsync(context, "expense_categories", "code", "Code", "VARCHAR(50) NOT NULL DEFAULT ''", null);
                await AlignColumnAsync(context, "expense_categories", "name", "CategoryName", "VARCHAR(100) NOT NULL DEFAULT 'Other Expenses'", null);
                await AlignColumnAsync(context, "expense_categories", "is_active", "IsActive", "TINYINT(1) NOT NULL DEFAULT 1", null);
                await AlignColumnAsync(context, "expense_categories", "created_at", "CreatedAt", "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)", null);

                await AlignColumnAsync(context, "expense_transactions", "expense_no", "ExpenseNo", "VARCHAR(50) NOT NULL DEFAULT ''", null);
                await AlignColumnAsync(context, "expense_transactions", "expense_date", "ExpenseDate", "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)", null);
                await AlignColumnAsync(context, "expense_transactions", "category_id", "CategoryId", "INT NULL", null);
                await AlignColumnAsync(context, "expense_transactions", "expense_category", "ExpenseCategory", "VARCHAR(100) NOT NULL DEFAULT 'Other Expenses'", null);
                await AlignColumnAsync(context, "expense_transactions", "payment_mode", "PaymentMode", "VARCHAR(50) NOT NULL DEFAULT 'Cash'", null);
                await AlignColumnAsync(context, "expense_transactions", "reference_no", "ReferenceNo", "VARCHAR(100) NULL", null);
                await AlignColumnAsync(context, "expense_transactions", "receipt_attachment_url", "ReceiptAttachmentUrl", "VARCHAR(500) NULL", null);
                await AlignColumnAsync(context, "expense_transactions", "created_at", "CreatedAt", "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)", null);
                await AlignColumnAsync(context, "expense_transactions", "updated_at", "UpdatedAt", "DATETIME(6) NULL", null);

                await AlignColumnAsync(context, "expense_items", "expense_id", "ExpenseId", "INT NOT NULL DEFAULT 0", null);
                await AlignColumnAsync(context, "expense_items", "item_name", "ItemName", "VARCHAR(150) NOT NULL DEFAULT 'Item'", null);
                await AlignColumnAsync(context, "expense_items", "unit_price", "UnitPrice", "DECIMAL(18,2) NOT NULL DEFAULT 0.00", null);
                await AlignColumnAsync(context, "expense_items", "total_amount", "TotalAmount", "DECIMAL(18,2) NOT NULL DEFAULT 0.00", null);
                await AlignColumnAsync(context, "expense_items", "created_at", "CreatedAt", "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)", null);

                await AlignColumnAsync(context, "expense_payments", "expense_id", "ExpenseId", "INT NOT NULL DEFAULT 0", null);
                await AlignColumnAsync(context, "expense_payments", "payment_date", "PaymentDate", "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)", null);
                await AlignColumnAsync(context, "expense_payments", "payment_mode", "PaymentMode", "VARCHAR(50) NOT NULL DEFAULT 'Cash'", "UPDATE `expense_payments` SET `PaymentMode` = 'Cash' WHERE `PaymentMode` IS NULL OR `PaymentMode` = ''");
                await AlignColumnAsync(context, "expense_payments", "bank_or_cash", "BankOrCash", "VARCHAR(100) NOT NULL DEFAULT 'Cash'", "UPDATE `expense_payments` SET `BankOrCash` = 'Cash' WHERE `BankOrCash` IS NULL OR `BankOrCash` = ''");
                await AlignColumnAsync(context, "expense_payments", "reference_no", "ReferenceNo", "VARCHAR(100) NULL", null);
                await AlignColumnAsync(context, "expense_payments", "created_at", "CreatedAt", "DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)", null);

                var expCols = new (string Col, string Sql)[]
                {
                    ("gross_amount", "ALTER TABLE `expense_transactions` ADD COLUMN `gross_amount` DECIMAL(18,2) NOT NULL DEFAULT 0.00"),
                    ("discount", "ALTER TABLE `expense_transactions` ADD COLUMN `discount` DECIMAL(18,2) NOT NULL DEFAULT 0.00"),
                    ("tax_percent", "ALTER TABLE `expense_transactions` ADD COLUMN `tax_percent` DECIMAL(5,2) NOT NULL DEFAULT 0.00"),
                    ("tax_amount", "ALTER TABLE `expense_transactions` ADD COLUMN `tax_amount` DECIMAL(18,2) NOT NULL DEFAULT 0.00"),
                    ("other_charges", "ALTER TABLE `expense_transactions` ADD COLUMN `other_charges` DECIMAL(18,2) NOT NULL DEFAULT 0.00"),
                    ("subcategory", "ALTER TABLE `expense_transactions` ADD COLUMN `subcategory` VARCHAR(100) NULL"),
                    ("field_parcel", "ALTER TABLE `expense_transactions` ADD COLUMN `field_parcel` VARCHAR(100) NULL"),
                    ("season", "ALTER TABLE `expense_transactions` ADD COLUMN `season` VARCHAR(100) NULL"),
                    ("invoice_no", "ALTER TABLE `expense_transactions` ADD COLUMN `invoice_no` VARCHAR(100) NULL"),
                    ("invoice_date", "ALTER TABLE `expense_transactions` ADD COLUMN `invoice_date` DATETIME(6) NULL"),
                    ("supplier_ref", "ALTER TABLE `expense_transactions` ADD COLUMN `supplier_ref` VARCHAR(100) NULL"),
                    ("due_date", "ALTER TABLE `expense_transactions` ADD COLUMN `due_date` DATETIME(6) NULL"),
                    ("farmer_id", "ALTER TABLE `expense_transactions` ADD COLUMN `farmer_id` INT NULL"),
                    ("bank_account_id", "ALTER TABLE `expense_transactions` ADD COLUMN `bank_account_id` INT NULL"),
                    ("cash_account_id", "ALTER TABLE `expense_transactions` ADD COLUMN `cash_account_id` INT NULL"),
                    ("owner_user_id", "ALTER TABLE `expense_transactions` ADD COLUMN `owner_user_id` INT NULL"),
                    ("tenant_id", "ALTER TABLE `expense_transactions` ADD COLUMN `tenant_id` VARCHAR(64) NULL"),
                    ("is_deleted", "ALTER TABLE `expense_transactions` ADD COLUMN `is_deleted` TINYINT(1) NOT NULL DEFAULT 0"),
                    ("deleted_at", "ALTER TABLE `expense_transactions` ADD COLUMN `deleted_at` DATETIME NULL"),
                    ("row_version", "ALTER TABLE `expense_transactions` ADD COLUMN `row_version` INT NOT NULL DEFAULT 1")
                };

                var expCatTableExists = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_categories'")
                    .ToListAsync();
                if (expCatTableExists.FirstOrDefault() > 0)
                {
                    var catGroupExists = await context.Database
                        .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_categories' AND COLUMN_NAME = 'category_group'")
                        .ToListAsync();
                    if (catGroupExists.FirstOrDefault() == 0)
                    {
                        await context.Database.ExecuteSqlRawAsync("ALTER TABLE `expense_categories` ADD COLUMN `category_group` VARCHAR(100) NULL");
                    }
                    await AlignColumnAsync(context, "expense_categories", "owner_user_id", "OwnerUserId", "INT NULL", null);
                    await AlignColumnAsync(context, "expense_categories", "tenant_id", "TenantId", "VARCHAR(64) NULL", null);
                }

                var expTxTableExists = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_transactions'")
                    .ToListAsync();
                if (expTxTableExists.FirstOrDefault() > 0)
                {
                    foreach (var (col, sql) in expCols)
                    {
                        var rows = await context.Database
                            .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_transactions' AND COLUMN_NAME = {col}")
                            .ToListAsync();
                        if (rows.FirstOrDefault() == 0)
                        {
                            await context.Database.ExecuteSqlRawAsync(sql);
                        }
                    }

                    // Relax legacy PascalCase columns from setup_agriman_mysql.sql when co-existing with snake_case EF columns
                    // (otherwise EF Core INSERT into expense_no/expense_date/category_id fails with "Field 'ExpenseNo' doesn't have a default value")
                    var legacyExpTxFixes = new (string LegacyCol, string TargetCol, string AlterSql, string? BackfillSql)[]
                    {
                        (
                            "ExpenseNo",
                            "expense_no",
                            "ALTER TABLE `expense_transactions` MODIFY COLUMN `ExpenseNo` VARCHAR(50) NULL DEFAULT NULL",
                            "UPDATE `expense_transactions` SET `expense_no` = `ExpenseNo` WHERE (`expense_no` IS NULL OR `expense_no` = '') AND `ExpenseNo` IS NOT NULL AND `ExpenseNo` <> ''"
                        ),
                        (
                            "ExpenseDate",
                            "expense_date",
                            "ALTER TABLE `expense_transactions` MODIFY COLUMN `ExpenseDate` DATE NULL DEFAULT NULL",
                            null
                        ),
                        (
                            "CategoryId",
                            "category_id",
                            "ALTER TABLE `expense_transactions` MODIFY COLUMN `CategoryId` INT NULL DEFAULT NULL",
                            "UPDATE `expense_transactions` SET `category_id` = `CategoryId` WHERE `category_id` IS NULL AND `CategoryId` IS NOT NULL"
                        ),
                        (
                            "amount",
                            "amount",
                            "ALTER TABLE `expense_transactions` MODIFY COLUMN `amount` DECIMAL(18,2) NOT NULL DEFAULT 0.00",
                            null
                        ),
                        (
                            "description",
                            "description",
                            "ALTER TABLE `expense_transactions` MODIFY COLUMN `description` VARCHAR(500) NOT NULL DEFAULT ''",
                            null
                        )
                    };

                    foreach (var (legacyCol, targetCol, alterSql, backfillSql) in legacyExpTxFixes)
                    {
                        var hasLegacy = await ColumnExistsExactAsync(context, "expense_transactions", legacyCol);
                        var hasTarget = await ColumnExistsExactAsync(context, "expense_transactions", targetCol);
                        if (hasLegacy && hasTarget)
                        {
                            try
                            {
#pragma warning disable EF1002 // Constant internal schema alignment DDL
                                await context.Database.ExecuteSqlRawAsync(alterSql);
                                if (!string.IsNullOrWhiteSpace(backfillSql))
                                {
                                    await context.Database.ExecuteSqlRawAsync(backfillSql);
                                }
#pragma warning restore EF1002
                            }
                            catch (Exception ex)
                            {
                                Console.WriteLine($"[Expense Legacy Column Relax Note ({legacyCol})]: {ex.Message}");
                            }
                        }
                    }
                }

                var legacyCatRows = await context.Database
                    .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'expense_categories' AND COLUMN_NAME = 'CategoryName'")
                    .ToListAsync();
                if (legacyCatRows.FirstOrDefault() > 0)
                {
                    await context.Database.ExecuteSqlRawAsync("ALTER TABLE `expense_categories` MODIFY COLUMN `CategoryName` VARCHAR(100) NULL");
                    await context.Database.ExecuteSqlRawAsync("UPDATE `expense_categories` SET `name` = `CategoryName` WHERE (`name` IS NULL OR `name` = '') AND `CategoryName` IS NOT NULL");
                    await context.Database.ExecuteSqlRawAsync("UPDATE `expense_categories` SET `code` = UPPER(REPLACE(`CategoryName`, ' ', '_')) WHERE (`code` IS NULL OR `code` = '') AND `CategoryName` IS NOT NULL");
                }

                // Align unique indexes on expense_categories and expense_transactions to be tenant-scoped
                var legacyExpenseIndexes = new (string Table, string IndexName)[]
                {
                    ("expense_categories", "IX_expense_categories_code"),
                    ("expense_transactions", "IX_expense_transactions_expense_no")
                };
                foreach (var (tbl, idx) in legacyExpenseIndexes)
                {
                    var hasIdx = await context.Database
                        .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = {tbl} AND INDEX_NAME = {idx}")
                        .ToListAsync();
                    if (hasIdx.FirstOrDefault() > 0)
                    {
#pragma warning disable EF1002 // Constant internal schema alignment DDL
                        await context.Database.ExecuteSqlRawAsync($"ALTER TABLE `{tbl}` DROP INDEX `{idx}`");
#pragma warning restore EF1002
                    }
                }

                var compositeExpenseIndexes = new (string Table, string IndexName, string Columns)[]
                {
                    ("expense_categories", "IX_expense_categories_tenant_id_code", "`tenant_id`, `code`"),
                    ("expense_transactions", "IX_expense_transactions_tenant_id_expense_no", "`tenant_id`, `expense_no`")
                };
                foreach (var (tbl, idx, cols) in compositeExpenseIndexes)
                {
                    var hasComp = await context.Database
                        .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = {tbl} AND INDEX_NAME = {idx}")
                        .ToListAsync();
                    if (hasComp.FirstOrDefault() == 0)
                    {
#pragma warning disable EF1002 // Constant internal schema alignment DDL
                        await context.Database.ExecuteSqlRawAsync($"ALTER TABLE `{tbl}` ADD UNIQUE KEY `{idx}` ({cols})");
#pragma warning restore EF1002
                    }
                }
            }

            var specCategories = new (string Code, string Name, string Description)[]
            {
                ("SEEDS", "Seeds", "Certified seeds, hybrid varieties, nursery saplings, and planting materials"),
                ("FERTILIZERS", "Fertilizers", "Nutrients, chemical fertilizers, organic compost, urea, potash, and micronutrients"),
                ("PESTICIDES", "Pesticides", "Insecticides, fungicides, herbicides, biopesticides, and crop protectants"),
                ("LABOUR", "Labour", "Daily wage labour, field workers, and contract labour"),
                ("MACHINERY", "Machinery", "Tractor rental, combine harvesters, rotavator, thresher, and machinery hire charges"),
                ("DIESEL", "Diesel", "Diesel and fuel for tractors, water pumps, and generators"),
                ("ELECTRICITY", "Electricity", "Farm electricity bills and agricultural motor power charges"),
                ("WATER", "Water", "Water charges, canal cess, irrigation water tanker, and borewell charges"),
                ("TRANSPORTATION", "Transportation", "Freight, haulage, cartage, and produce transportation"),
                ("LAND_PREPARATION", "Land Preparation", "Ploughing, harrowing, levelling, and field bed preparation"),
                ("HARVESTING", "Harvesting", "Harvesting, picking, threshing, and post-harvest handling"),
                ("RENT", "Rent", "Land lease rent, warehouse storage rent, and equipment rent"),
                ("REPAIRS", "Repairs", "Machinery, implement, pump, and farm infrastructure repairs"),
                ("MAINTENANCE", "Maintenance", "Routine servicing, oil changes, fencing, and equipment maintenance"),
                ("LOAN_INTEREST", "Loan Interest", "Interest and finance charges paid on agricultural and equipment loans"),
                ("OTHER_EXPENSES", "Other Expenses", "Other miscellaneous farm-related expenses")
            };

            var existing = await context.ExpenseCategories.AsNoTracking().ToListAsync();
            var added = false;

            foreach (var (code, name, desc) in specCategories)
            {
                var hasMatch = existing.Any(c =>
                    string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(c.Code, code, StringComparison.OrdinalIgnoreCase));

                if (!hasMatch)
                {
                    context.ExpenseCategories.Add(new ExpenseCategory
                    {
                        Code = code,
                        Name = name,
                        Description = desc,
                        IsActive = true,
                        CreatedAt = DateTime.UtcNow
                    });
                    added = true;
                }
            }

            if (added)
            {
                await context.SaveChangesAsync();
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[Expense Schema Ensure Note]: {ex.Message}");
        }
    }

    private static async Task AlignColumnAsync(
        ExpenseDbContext context,
        string tableName,
        string targetColumn,
        string legacyColumn,
        string columnDefinition,
        string? preRenameSql)
    {
        var tableCount = await context.Database
            .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = {tableName}")
            .FirstOrDefaultAsync();
        if (tableCount == 0) return;

        var hasTarget = await ColumnExistsExactAsync(context, tableName, targetColumn);
        if (hasTarget) return;

        var hasLegacy = await ColumnExistsExactAsync(context, tableName, legacyColumn);
        if (hasLegacy)
        {
            if (!string.IsNullOrWhiteSpace(preRenameSql))
            {
#pragma warning disable EF1002 // Constant internal schema alignment SQL only
                await context.Database.ExecuteSqlRawAsync(preRenameSql);
#pragma warning restore EF1002
            }
            var changeSql = string.Concat("ALTER TABLE `", tableName, "` CHANGE COLUMN `", legacyColumn, "` `", targetColumn, "` ", columnDefinition, ";");
#pragma warning disable EF1002 // Constant internal schema alignment DDL identifiers only
            await context.Database.ExecuteSqlRawAsync(changeSql);
#pragma warning restore EF1002
        }
        else
        {
            var addSql = string.Concat("ALTER TABLE `", tableName, "` ADD COLUMN `", targetColumn, "` ", columnDefinition, ";");
#pragma warning disable EF1002 // Constant internal schema alignment DDL identifiers only
            await context.Database.ExecuteSqlRawAsync(addSql);
#pragma warning restore EF1002
        }
    }

    private static async Task<bool> ColumnExistsExactAsync(ExpenseDbContext context, string tableName, string columnName)
    {
        var count = await context.Database
            .SqlQuery<int>($"SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = {tableName} AND LOWER(COLUMN_NAME) = LOWER({columnName})")
            .FirstOrDefaultAsync();
        return count > 0;
    }
}

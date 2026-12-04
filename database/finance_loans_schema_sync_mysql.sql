-- ============================================================================
-- AgriMan FFMS - Finance & Loans Schema Synchronization & Seed Script (MySQL)
-- Strictly aligned with EF Core entities & Farm Financial Management System spec
-- Safe & idempotent: uses CREATE TABLE IF NOT EXISTS and INSERT IGNORE
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `agriman_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `agriman_db`;

-- ----------------------------------------------------------------------------
-- 1. Income Categories (All 7 spec-required income types, exact EF columns)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `income_categories` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `Code` VARCHAR(50) NULL,
    `Name` VARCHAR(100) NOT NULL,
    `Source` VARCHAR(150) NULL,
    `Description` VARCHAR(250) NULL,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_income_categories_Name` (`Name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO `income_categories` (`Code`, `Name`, `Source`, `Description`, `IsActive`, `Status`) VALUES
('INC-CAT-001', 'Crop Sales', 'Harvest Produce', 'Revenue earned by selling harvested crops', 1, 'Active'),
('INC-CAT-002', 'Milk Sales', 'Dairy Operations', 'Revenue from daily or cooperative milk sales', 1, 'Active'),
('INC-CAT-003', 'Animal Sales', 'Livestock Operations', 'Revenue from livestock and cattle sales', 1, 'Active'),
('INC-CAT-004', 'Government Subsidy', 'Government Scheme', 'Direct benefit transfers and agricultural subsidies', 1, 'Active'),
('INC-CAT-005', 'Loan Received', 'Bank / Lender', 'Loan proceeds received into farm accounts (financing inflow)', 1, 'Active'),
('INC-CAT-006', 'Rental Income', 'Equipment / Land', 'Leasing tractors, harvesters, or agricultural land', 1, 'Active'),
('INC-CAT-007', 'Other Income', 'Miscellaneous', 'Miscellaneous farm receipts', 1, 'Active');

-- ----------------------------------------------------------------------------
-- 2. Expense Categories (All 16 spec-required categories, exact EF columns)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `expense_categories` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` VARCHAR(500) NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `UX_expense_categories_code` (`code`),
    UNIQUE KEY `UX_expense_categories_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO `expense_categories` (`code`, `name`, `description`, `is_active`) VALUES
('SEEDS', 'Seeds', 'Certified seeds, hybrid varieties, nursery saplings, and planting materials', 1),
('FERTILIZERS', 'Fertilizers', 'Nutrients, chemical fertilizers, organic compost, urea, potash, and micronutrients', 1),
('PESTICIDES', 'Pesticides', 'Insecticides, fungicides, herbicides, biopesticides, and crop protectants', 1),
('LABOUR', 'Labour', 'Daily wage labour, field workers, and contract labour', 1),
('MACHINERY', 'Machinery', 'Tractor rental, combine harvesters, rotavator, thresher, and machinery hire charges', 1),
('DIESEL', 'Diesel', 'Diesel and fuel for tractors, water pumps, and generators', 1),
('ELECTRICITY', 'Electricity', 'Farm electricity bills and agricultural motor power charges', 1),
('WATER', 'Water', 'Water charges, canal cess, irrigation water tanker, and borewell charges', 1),
('TRANSPORTATION', 'Transportation', 'Freight, haulage, cartage, and produce transportation', 1),
('LAND_PREPARATION', 'Land Preparation', 'Ploughing, harrowing, levelling, and field bed preparation', 1),
('HARVESTING', 'Harvesting', 'Harvesting, picking, threshing, and post-harvest handling', 1),
('RENT', 'Rent', 'Land lease rent, warehouse storage rent, and equipment rent', 1),
('REPAIRS', 'Repairs', 'Machinery, implement, pump, and farm infrastructure repairs', 1),
('MAINTENANCE', 'Maintenance', 'Routine servicing, oil changes, fencing, and equipment maintenance', 1),
('LOAN_INTEREST', 'Loan Interest', 'Interest and finance charges paid on agricultural and equipment loans', 1),
('OTHER_EXPENSES', 'Other Expenses', 'Other miscellaneous farm-related expenses', 1);

-- ----------------------------------------------------------------------------
-- 3. Bank Accounts, Cash Accounts, Payment Modes, and Account Ledger Transactions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `bank_accounts` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `FarmerId` INT NULL,
    `AccountHolderName` VARCHAR(150) NOT NULL DEFAULT '',
    `BankName` VARCHAR(150) NOT NULL,
    `AccountName` VARCHAR(150) NOT NULL,
    `AccountNumber` VARCHAR(100) NOT NULL,
    `Ifsc` VARCHAR(50) NOT NULL DEFAULT '',
    `Branch` VARCHAR(150) NOT NULL DEFAULT '',
    `BranchAddress` VARCHAR(300) NOT NULL DEFAULT '',
    `AccountType` VARCHAR(60) NOT NULL DEFAULT 'Current',
    `OpeningBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `OpeningBalanceDate` DATETIME NULL,
    `CurrentBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `MinimumBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `Remarks` VARCHAR(500) NOT NULL DEFAULT '',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_bank_accounts_AccountNumber` (`AccountNumber`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `cash_accounts` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `AccountCode` VARCHAR(50) NOT NULL,
    `AccountName` VARCHAR(150) NOT NULL,
    `Location` VARCHAR(150) NOT NULL DEFAULT 'Main Farm Office',
    `Custodian` VARCHAR(120) NULL,
    `OpeningBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `CurrentBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `Remarks` VARCHAR(500) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_cash_accounts_AccountCode` (`AccountCode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO `cash_accounts` (`AccountCode`, `AccountName`, `Location`, `Custodian`, `OpeningBalance`, `CurrentBalance`, `Status`, `Remarks`) VALUES
('CASH-001', 'Farm Cash', 'Main Farm Office', 'Farm Manager', 25000.00, 38500.00, 'Active', 'Primary petty cash account for field labour wages and local purchases'),
('CASH-DAIRY', 'Dairy & Cold Room Cash Counter', 'Dairy Shed', 'Dairy Supervisor', 12500.00, 12500.00, 'Active', 'Daily milk and animal sales cash collections');

CREATE TABLE IF NOT EXISTS `payment_modes` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `Code` VARCHAR(50) NOT NULL,
    `Name` VARCHAR(80) NOT NULL,
    `Description` VARCHAR(250) NULL,
    `IsBankLinked` TINYINT(1) NOT NULL DEFAULT 1,
    `IsActive` TINYINT(1) NOT NULL DEFAULT 1,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_payment_modes_Code` (`Code`),
    UNIQUE KEY `UX_payment_modes_Name` (`Name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO `payment_modes` (`Code`, `Name`, `Description`, `IsBankLinked`, `IsActive`) VALUES
('CASH', 'Cash', 'Physical cash disbursement or collection', 0, 1),
('BANK_TRANSFER', 'Bank Transfer', 'Direct bank transfer / IMPS / RTGS / NEFT', 1, 1),
('UPI', 'UPI', 'Unified Payments Interface instant transfer', 1, 1),
('NEFT', 'NEFT', 'National Electronic Funds Transfer', 1, 1),
('RTGS', 'RTGS', 'Real Time Gross Settlement', 1, 1),
('CHEQUE', 'Cheque', 'Bank cheque payment or receipt', 1, 1),
('ECS', 'Auto Debit / ECS', 'Electronic Clearing Service / NACH mandate', 1, 1),
('OTHER', 'Other', 'Other payment method', 0, 1);

CREATE TABLE IF NOT EXISTS `bank_account_transactions` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `TransactionNo` VARCHAR(50) NOT NULL,
    `AccountKind` VARCHAR(20) NOT NULL DEFAULT 'Bank',
    `BankAccountId` INT NULL,
    `CashAccountId` INT NULL,
    `AccountName` VARCHAR(150) NOT NULL,
    `AccountNumber` VARCHAR(100) NOT NULL,
    `TransactionDate` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `TransactionType` VARCHAR(60) NOT NULL DEFAULT 'Direct Deposit',
    `Category` VARCHAR(100) NOT NULL DEFAULT 'General',
    `Mode` VARCHAR(60) NOT NULL DEFAULT '',
    `Description` VARCHAR(300) NOT NULL,
    `ReferenceNo` VARCHAR(100) NULL,
    `LinkedRef` VARCHAR(100) NULL,
    `Credit` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Debit` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `RunningBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Completed',
    `Reconciled` TINYINT(1) NOT NULL DEFAULT 0,
    `ReconciledDate` DATETIME NULL,
    `Remarks` VARCHAR(500) NULL,
    `IdempotencyKey` VARCHAR(120) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_bank_account_transactions_TransactionNo` (`TransactionNo`),
    KEY `IX_bat_BankAccountId` (`BankAccountId`),
    KEY `IX_bat_CashAccountId` (`CashAccountId`),
    KEY `IX_bat_TransactionDate` (`TransactionDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `bank_reconciliations` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `BankAccountId` INT NOT NULL,
    `AccountNumber` VARCHAR(100) NOT NULL,
    `StatementDate` DATETIME(6) NOT NULL,
    `StatementOpeningBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `StatementClosingBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `SystemBalance` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `DifferenceAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `MatchedCount` INT NOT NULL DEFAULT 0,
    `UnmatchedCount` INT NOT NULL DEFAULT 0,
    `Status` VARCHAR(40) NOT NULL DEFAULT 'Reconciled',
    `Notes` VARCHAR(500) NULL,
    `CreatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `UpdatedAt` DATETIME(6) NULL,
    PRIMARY KEY (`Id`),
    KEY `IX_bank_reconciliations_BankAccountId` (`BankAccountId`),
    KEY `IX_bank_reconciliations_StatementDate` (`StatementDate`),
    KEY `IX_bank_reconciliations_Status` (`Status`),
    CONSTRAINT `FK_bank_reconciliations_bank_accounts_BankAccountId`
        FOREIGN KEY (`BankAccountId`) REFERENCES `bank_accounts` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ----------------------------------------------------------------------------
-- 4. Finance Payments & Receipts (Exact Module 17 EF Core schema)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `finance_payments` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `PaymentNo` VARCHAR(50) NOT NULL,
    `Date` DATETIME NOT NULL,
    `Party` VARCHAR(150) NOT NULL,
    `PaymentType` VARCHAR(100) NOT NULL DEFAULT 'Supplier Payment',
    `Purpose` VARCHAR(150) NOT NULL DEFAULT 'Supplier Payment',
    `Category` VARCHAR(120) NOT NULL DEFAULT 'General Outflow',
    `PayeeType` VARCHAR(100) NOT NULL DEFAULT 'Supplier / Vendor',
    `ContactInfo` VARCHAR(100) NULL,
    `Farm` VARCHAR(150) NULL,
    `FieldParcel` VARCHAR(120) NULL,
    `Crop` VARCHAR(120) NULL,
    `Season` VARCHAR(100) NULL,
    `RefType` VARCHAR(50) NOT NULL DEFAULT 'None',
    `ReferenceTransaction` VARCHAR(100) NULL,
    `OriginalAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `OutstandingAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Amount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `AdditionalCharges` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Discount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `TotalAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `PaymentMode` VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
    `BankAccountId` INT NULL,
    `BankAccount` VARCHAR(150) NOT NULL,
    `ReferenceNo` VARCHAR(100) NULL,
    `ChequeNo` VARCHAR(100) NULL,
    `ChequeDate` DATETIME NULL,
    `SupplierId` BIGINT NULL,
    `LabourId` INT NULL,
    `Remarks` VARCHAR(500) NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Completed',
    `CancellationReason` VARCHAR(300) NULL,
    `CancelledAt` DATETIME NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UQ_finance_payments_PaymentNo` (`PaymentNo`),
    KEY `IX_finance_payments_Date` (`Date`),
    KEY `IX_finance_payments_Status` (`Status`),
    KEY `IX_finance_payments_PaymentMode` (`PaymentMode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `finance_receipts` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `ReceiptNo` VARCHAR(50) NOT NULL,
    `Date` DATETIME NOT NULL,
    `From` VARCHAR(150) NOT NULL,
    `Purpose` VARCHAR(150) NOT NULL DEFAULT 'Crop Sales',
    `Category` VARCHAR(120) NOT NULL DEFAULT 'Crop Sales',
    `PayerType` VARCHAR(100) NOT NULL DEFAULT 'Wholesale Buyer / Trader',
    `ContactInfo` VARCHAR(100) NULL,
    `Farm` VARCHAR(150) NULL,
    `FieldParcel` VARCHAR(120) NULL,
    `Crop` VARCHAR(120) NULL,
    `Season` VARCHAR(100) NULL,
    `RefType` VARCHAR(50) NOT NULL DEFAULT 'None',
    `Reference` VARCHAR(100) NULL,
    `OriginalAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `OutstandingAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Amount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Discount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `OtherCharges` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `FinalAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `PaymentMode` VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
    `BankAccountId` INT NULL,
    `BankAccount` VARCHAR(150) NOT NULL,
    `TransactionRef` VARCHAR(100) NULL,
    `ChequeNo` VARCHAR(100) NULL,
    `ChequeDate` DATETIME NULL,
    `BuyerId` INT NULL,
    `SaleId` INT NULL,
    `Remarks` VARCHAR(500) NULL,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Completed',
    `CancellationReason` VARCHAR(300) NULL,
    `CancelledAt` DATETIME NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UQ_finance_receipts_ReceiptNo` (`ReceiptNo`),
    KEY `IX_finance_receipts_Date` (`Date`),
    KEY `IX_finance_receipts_Status` (`Status`),
    KEY `IX_finance_receipts_PaymentMode` (`PaymentMode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ----------------------------------------------------------------------------
-- 5. Loans Module Tables: loans, loan_disbursements, loan_installments, loan_payments, loan_documents
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `loans` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `LoanNo` VARCHAR(50) NOT NULL,
    `LoanAccountNo` VARCHAR(100) NULL,
    `BankLender` VARCHAR(150) NOT NULL,
    `LoanType` VARCHAR(100) NOT NULL DEFAULT 'Crop Loan (KCC)',
    `LoanPurpose` VARCHAR(500) NULL,
    `SanctionAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `DisbursedAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `OutstandingPrincipal` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `InterestRate` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    `InterestType` VARCHAR(20) NOT NULL DEFAULT 'Fixed',
    `TenureMonths` INT NOT NULL DEFAULT 12,
    `RepaymentFrequency` VARCHAR(30) NOT NULL DEFAULT 'Monthly',
    `EmiAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `StartDate` DATETIME NOT NULL,
    `EndDate` DATETIME NOT NULL,
    `NextEmiDueDate` DATETIME NULL,
    `ProcessingFees` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Active',
    `Remarks` VARCHAR(500) NULL,
    `ClosedDate` DATETIME NULL,
    `ClosureCertificateUrl` VARCHAR(500) NULL,
    `ClosureRemarks` VARCHAR(500) NULL,
    `FarmerId` INT NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `UpdatedAt` DATETIME NULL,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_loans_LoanNo` (`LoanNo`),
    KEY `IX_loans_Status` (`Status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `loan_disbursements` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `LoanId` INT NOT NULL,
    `DisbursementNo` VARCHAR(50) NOT NULL,
    `DisbursementDate` DATETIME NOT NULL,
    `DisbursedAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `BankAccount` VARCHAR(150) NULL,
    `ReferenceNo` VARCHAR(100) NULL,
    `Remarks` VARCHAR(500) NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_loan_disbursements_DisbursementNo` (`DisbursementNo`),
    KEY `IX_loan_disbursements_LoanId` (`LoanId`),
    CONSTRAINT `FK_loan_disbursements_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `loan_installments` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `LoanId` INT NOT NULL,
    `InstallmentNumber` INT NOT NULL,
    `DueDate` DATETIME NOT NULL,
    `OpeningPrincipal` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `PrincipalAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `InterestAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `EmiAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `PaidAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `RemainingAmount` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `ClosingPrincipal` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Status` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `PaidDate` DATETIME NULL,
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`Id`),
    KEY `IX_loan_installments_LoanId` (`LoanId`),
    KEY `IX_loan_installments_DueDate` (`DueDate`),
    KEY `IX_loan_installments_Status` (`Status`),
    CONSTRAINT `FK_loan_installments_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `loan_payments` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `LoanId` INT NOT NULL,
    `VoucherNo` VARCHAR(50) NOT NULL,
    `PaymentDate` DATETIME NOT NULL,
    `InstallmentNumber` INT NULL,
    `Principal` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Interest` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `Penalty` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `TotalPayment` DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    `PaymentMode` VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer / NEFT / RTGS',
    `ReferenceNo` VARCHAR(100) NULL,
    `Remarks` VARCHAR(500) NULL,
    `PaymentType` VARCHAR(50) NOT NULL DEFAULT 'Regular EMI',
    `CreatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_loan_payments_VoucherNo` (`VoucherNo`),
    KEY `IX_loan_payments_LoanId` (`LoanId`),
    KEY `IX_loan_payments_PaymentDate` (`PaymentDate`),
    CONSTRAINT `FK_loan_payments_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `loan_documents` (
    `Id` INT NOT NULL AUTO_INCREMENT,
    `LoanId` INT NOT NULL,
    `DocumentName` VARCHAR(200) NOT NULL,
    `DocumentType` VARCHAR(100) NOT NULL,
    `FileUrl` VARCHAR(500) NOT NULL,
    `UploadedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`Id`),
    KEY `IX_loan_documents_LoanId` (`LoanId`),
    CONSTRAINT `FK_loan_documents_loans` FOREIGN KEY (`LoanId`) REFERENCES `loans` (`Id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

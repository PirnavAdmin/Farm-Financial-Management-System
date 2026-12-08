using System.ComponentModel.DataAnnotations;

namespace FarmManagementApi.DTOs
{
    public class BankAccountUpsertDto
    {
        public int? Id { get; set; }
        public int? FarmerId { get; set; }

        [MaxLength(150)]
        public string? AccountHolderName { get; set; }

        [Required(ErrorMessage = "Bank name is required.")]
        [MaxLength(150)]
        public string BankName { get; set; } = string.Empty;

        [Required(ErrorMessage = "Account name is required.")]
        [MaxLength(150)]
        public string AccountName { get; set; } = string.Empty;

        [Required(ErrorMessage = "Account number is required.")]
        [MaxLength(100)]
        public string AccountNumber { get; set; } = string.Empty;

        [MaxLength(50)]
        public string? Ifsc { get; set; }

        [MaxLength(150)]
        public string? Branch { get; set; }

        [MaxLength(300)]
        public string? BranchAddress { get; set; }

        [MaxLength(60)]
        public string AccountType { get; set; } = "Current Account";

        public decimal? OpeningBalance { get; set; }
        public DateTime? OpeningBalanceDate { get; set; }
        public decimal? CurrentBalance { get; set; }
        public decimal? MinimumBalance { get; set; }

        [MaxLength(30)]
        public string Status { get; set; } = "Active";

        [MaxLength(500)]
        public string? Remarks { get; set; }
    }

    public class CreateBankTransactionDto
    {
        [MaxLength(60)]
        public string? TransactionType { get; set; }

        [MaxLength(60)]
        public string? Type { get; set; }

        public DateTime? TransactionDate { get; set; }
        public DateTime? Date { get; set; }

        [Range(0.01, 999999999999.99, ErrorMessage = "Amount must be greater than zero.")]
        public decimal Amount { get; set; }

        [MaxLength(60)]
        public string? Mode { get; set; }

        [MaxLength(100)]
        public string? Category { get; set; }

        [MaxLength(100)]
        public string? ReferenceNo { get; set; }

        [MaxLength(300)]
        public string? Description { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }

        [MaxLength(100)]
        public string? LinkedRef { get; set; }

        [MaxLength(120)]
        public string? IdempotencyKey { get; set; }
    }

    public class CreateBankTransferDto
    {
        [MaxLength(20)]
        public string? FromKind { get; set; }

        public int FromAccountId { get; set; }

        [MaxLength(20)]
        public string? ToKind { get; set; }

        public int ToAccountId { get; set; }

        public DateTime? TransferDate { get; set; }
        public DateTime? TransactionDate { get; set; }
        public DateTime? Date { get; set; }

        [Range(0.01, 999999999999.99, ErrorMessage = "Transfer amount must be greater than zero.")]
        public decimal Amount { get; set; }

        [MaxLength(100)]
        public string? ReferenceNo { get; set; }

        [MaxLength(300)]
        public string? Description { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }

        [MaxLength(110)]
        public string? IdempotencyKey { get; set; }
    }

    public class ReconcileTransactionDto
    {
        public bool? Reconciled { get; set; }
    }

    public class SaveBankReconciliationDto
    {
        public DateTime? StatementDate { get; set; }
        public decimal StatementOpeningBalance { get; set; }
        public decimal StatementClosingBalance { get; set; }

        [MaxLength(500)]
        public string? Notes { get; set; }
    }

    public class BankReconciliationDto
    {
        public int Id { get; set; }
        public int AccountId { get; set; }
        public int BankAccountId { get; set; }
        public string AccountName { get; set; } = string.Empty;
        public string BankName { get; set; } = string.Empty;
        public string AccountNumber { get; set; } = string.Empty;
        public string StatementDate { get; set; } = string.Empty;
        public decimal StatementOpeningBalance { get; set; }
        public decimal StatementClosingBalance { get; set; }
        public decimal SystemBalance { get; set; }
        public decimal DifferenceAmount { get; set; }
        public int MatchedCount { get; set; }
        public int UnmatchedCount { get; set; }
        public string Status { get; set; } = string.Empty;
        public string? Notes { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class AccountWiseSummaryDto
    {
        public int AccountId { get; set; }
        public string AccountKind { get; set; } = "Bank";
        public string AccountName { get; set; } = string.Empty;
        public string BankName { get; set; } = string.Empty;
        public string AccountNumber { get; set; } = string.Empty;
        public string AccountType { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
        public decimal OpeningBalance { get; set; }
        public decimal CurrentBalance { get; set; }
        public decimal TotalCredits { get; set; }
        public decimal TotalDebits { get; set; }
        public int TransactionCount { get; set; }
        public int UnreconciledCount { get; set; }
    }

    public class PaymentModeUpsertDto
    {
        [MaxLength(40)]
        public string? Code { get; set; }

        [Required(ErrorMessage = "Payment mode name is required.")]
        [MaxLength(60)]
        public string Name { get; set; } = string.Empty;

        [MaxLength(200)]
        public string? Description { get; set; }

        public bool IsBankLinked { get; set; } = true;

        public bool IsActive { get; set; } = true;
    }

    public class ReverseBankTransactionDto
    {
        [MaxLength(300)]
        public string? Reason { get; set; }
    }

    public class BankAccountSummaryDto
    {
        public int TotalAccounts { get; set; }
        public int ActiveAccounts { get; set; }
        public int TotalCashAccounts { get; set; }
        public int ActiveCashAccounts { get; set; }
        public decimal TotalBankBalance { get; set; }
        public decimal TotalCashBalance { get; set; }
        public decimal TotalCombinedBalance { get; set; }
        public decimal TotalMoneyReceived { get; set; }
        public decimal TotalMoneyPaid { get; set; }
        public int UnreconciledTransactions { get; set; }
        public List<AccountWiseSummaryDto> AccountSummaries { get; set; } = new();
    }
}

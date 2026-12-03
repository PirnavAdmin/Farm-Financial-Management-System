using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FarmManagementApi.Models
{
    [Table("bank_account_transactions")]
    public class BankAccountTransaction
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(50)]
        public string TransactionNo { get; set; } = string.Empty;

        [Required]
        [MaxLength(20)]
        public string AccountKind { get; set; } = "Bank"; // Bank | Cash

        public int? BankAccountId { get; set; }

        public int? CashAccountId { get; set; }

        [MaxLength(150)]
        public string AccountName { get; set; } = string.Empty;

        [MaxLength(100)]
        public string AccountNumber { get; set; } = string.Empty;

        public DateTime TransactionDate { get; set; } = DateTime.UtcNow;

        [Required]
        [MaxLength(60)]
        public string TransactionType { get; set; } = "Direct Deposit";

        [MaxLength(100)]
        public string Category { get; set; } = "General";

        [MaxLength(60)]
        public string Mode { get; set; } = string.Empty;

        [MaxLength(300)]
        public string Description { get; set; } = string.Empty;

        [MaxLength(100)]
        public string? ReferenceNo { get; set; }

        [MaxLength(100)]
        public string? LinkedRef { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal Credit { get; set; } = 0m;

        [Column(TypeName = "decimal(18,2)")]
        public decimal Debit { get; set; } = 0m;

        [Column(TypeName = "decimal(18,2)")]
        public decimal RunningBalance { get; set; } = 0m;

        [Required]
        [MaxLength(30)]
        public string Status { get; set; } = "Completed";

        public bool Reconciled { get; set; } = false;

        public DateTime? ReconciledDate { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }

        [MaxLength(120)]
        public string? IdempotencyKey { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public DateTime? UpdatedAt { get; set; }
    }
}

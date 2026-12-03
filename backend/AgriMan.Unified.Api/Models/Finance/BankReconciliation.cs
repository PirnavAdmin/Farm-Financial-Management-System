using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace FarmManagementApi.Models
{
    [Table("bank_reconciliations")]
    public class BankReconciliation
    {
        [Key]
        public int Id { get; set; }
        public int BankAccountId { get; set; }

        [MaxLength(100)]
        public string AccountNumber { get; set; } = string.Empty;

        public DateTime StatementDate { get; set; } = DateTime.UtcNow.Date;

        [Column(TypeName = "decimal(18,2)")]
        public decimal StatementOpeningBalance { get; set; } = 0m;

        [Column(TypeName = "decimal(18,2)")]
        public decimal StatementClosingBalance { get; set; } = 0m;

        [Column(TypeName = "decimal(18,2)")]
        public decimal SystemBalance { get; set; } = 0m;

        [Column(TypeName = "decimal(18,2)")]
        public decimal DifferenceAmount { get; set; } = 0m;

        public int MatchedCount { get; set; }
        public int UnmatchedCount { get; set; }

        [MaxLength(40)]
        public string Status { get; set; } = "Reconciled";

        [MaxLength(500)]
        public string? Notes { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        [JsonIgnore]
        public BankAccount? BankAccount { get; set; }
    }
}

using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FarmManagementApi.Models
{
    [Table("cash_accounts")]
    public class CashAccount
    {
        [Key]
        public int Id { get; set; }

        public int? FarmerId { get; set; }

        public int? OwnerUserId { get; set; }

        [MaxLength(64)]
        public string? TenantId { get; set; }

        [Required]
        [MaxLength(50)]
        public string AccountCode { get; set; } = string.Empty;

        [Required]
        [MaxLength(150)]
        public string AccountName { get; set; } = string.Empty;

        [MaxLength(150)]
        public string Location { get; set; } = "Main Farm Office";

        [MaxLength(120)]
        public string? Custodian { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal OpeningBalance { get; set; } = 0m;

        [Column(TypeName = "decimal(18,2)")]
        public decimal CurrentBalance { get; set; } = 0m;

        [Required]
        [MaxLength(30)]
        public string Status { get; set; } = "Active";

        [MaxLength(500)]
        public string? Remarks { get; set; }

        [ConcurrencyCheck]
        public int RowVersion { get; set; } = 1;

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public DateTime? UpdatedAt { get; set; }
    }
}

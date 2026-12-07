using System.ComponentModel.DataAnnotations;

namespace FarmManagementApi.Models
{
    public class IncomeTransaction
    {
        public long Id { get; set; }
        public string IncomeNo { get; set; } = string.Empty;
        public DateTime IncomeDate { get; set; }

        public int CategoryId { get; set; }
        public IncomeCategory? Category { get; set; }

        // Foreign key to your existing Farmer model (adjust type if Farmer ID is int/Guid)
        public int? FarmerId { get; set; }
        public Farmer? Farmer { get; set; }

        public int? BankAccountId { get; set; }
        public int? CashAccountId { get; set; }

        public int? OwnerUserId { get; set; }
        public string? TenantId { get; set; }
        public bool IsDeleted { get; set; } = false;
        public DateTime? DeletedAt { get; set; }

        [ConcurrencyCheck]
        public int RowVersion { get; set; } = 1;

        public string Farm { get; set; } = string.Empty;
        public string? Crop { get; set; }
        public string Buyer { get; set; } = string.Empty;

        public decimal GrossAmount { get; set; }
        public decimal Discount { get; set; }
        public decimal OtherCharges { get; set; }
        public decimal NetAmount { get; set; }

        public string Status { get; set; } = "Completed";
        public string? Remarks { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public ICollection<IncomeTransactionItem> Items { get; set; } = new List<IncomeTransactionItem>();
        public ICollection<IncomePayment> Payments { get; set; } = new List<IncomePayment>();
    }
}
using System.ComponentModel.DataAnnotations;

namespace FarmManagementApi.DTOs
{
    public class CreateIncomeTransactionDto
    {
        public DateTime IncomeDate { get; set; }

        [Range(1, int.MaxValue, ErrorMessage = "A valid CategoryId is required.")]
        public int CategoryId { get; set; }

        public int? FarmerId { get; set; }

        [Required(ErrorMessage = "Farm is required.")]
        [MaxLength(150)]
        public string Farm { get; set; } = string.Empty;

        [MaxLength(100)]
        public string? Crop { get; set; }

        [Required(ErrorMessage = "Buyer is required.")]
        [MaxLength(150)]
        public string Buyer { get; set; } = string.Empty;

        // Line Item Details
        [Range(0.01, 1000000000, ErrorMessage = "Quantity must be greater than zero.")]
        public decimal Quantity { get; set; }

        [Required(ErrorMessage = "Unit is required.")]
        [MaxLength(30)]
        public string Unit { get; set; } = string.Empty;

        [Range(0.01, 1000000000, ErrorMessage = "Rate must be greater than zero.")]
        public decimal Rate { get; set; }

        [Range(0, 1000000000, ErrorMessage = "Discount cannot be negative.")]
        public decimal Discount { get; set; }

        [Range(0, 1000000000, ErrorMessage = "Other charges cannot be negative.")]
        public decimal OtherCharges { get; set; }

        // Payment Details
        [MaxLength(50)]
        public string PaymentMode { get; set; } = string.Empty;

        public int? BankAccountId { get; set; }
        public int? CashAccountId { get; set; }

        [MaxLength(100)]
        public string? BankOrCash { get; set; }

        [MaxLength(100)]
        public string? ReferenceNumber { get; set; }

        [Range(0, 1000000000000, ErrorMessage = "Amount received cannot be negative.")]
        public decimal? AmountReceived { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }

        [MaxLength(30)]
        public string Status { get; set; } = "Completed";
    }
}
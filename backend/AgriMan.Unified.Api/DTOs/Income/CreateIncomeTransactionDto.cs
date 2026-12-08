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

        [Range(0, 1000000000, ErrorMessage = "Rate cannot be negative.")]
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

        [MaxLength(500)]
        public string? Description { get; set; }

        [MaxLength(100)]
        public string? IncomeSource { get; set; }

        [MaxLength(100)]
        public string? Season { get; set; }

        [MaxLength(100)]
        public string? FieldParcel { get; set; }

        [MaxLength(50)]
        public string? PaymentTerms { get; set; }

        public DateTime? DueDate { get; set; }

        [MaxLength(100)]
        public string? InvoiceNo { get; set; }

        [MaxLength(30)]
        public string Status { get; set; } = "Completed";

        public List<IncomeItemDto>? Items { get; set; }
    }

    public class IncomeCategoryUpsertDto
    {
        [MaxLength(50)]
        public string? Code { get; set; }

        [Required(ErrorMessage = "Category name is required.")]
        [MaxLength(100)]
        public string Name { get; set; } = string.Empty;

        [MaxLength(100)]
        public string? Source { get; set; }

        [MaxLength(500)]
        public string? Description { get; set; }

        [MaxLength(30)]
        public string? Status { get; set; }

        public bool IsActive { get; set; } = true;
    }

    public class IncomeItemDto
    {
        public long Id { get; set; }
        public string ItemName { get; set; } = string.Empty;
        public decimal Quantity { get; set; }
        public string Unit { get; set; } = string.Empty;
        public decimal Rate { get; set; }
        public decimal TotalAmount { get; set; }
    }

    public class IncomePaymentDto
    {
        public long Id { get; set; }
        public decimal Amount { get; set; }
        public string PaymentMode { get; set; } = string.Empty;
        public string? BankOrCash { get; set; }
        public string? ReferenceNumber { get; set; }
        public DateTime PaymentDate { get; set; }
    }

    public class RecordIncomePaymentDto
    {
        [Range(0.01, 1000000000000, ErrorMessage = "Payment amount must be greater than zero.")]
        public decimal Amount { get; set; }

        public DateTime? PaymentDate { get; set; }

        [MaxLength(50)]
        public string PaymentMode { get; set; } = "Cash";

        public int? BankAccountId { get; set; }
        public int? CashAccountId { get; set; }

        [MaxLength(100)]
        public string? BankOrCash { get; set; }

        [MaxLength(100)]
        public string? ReferenceNumber { get; set; }

        [MaxLength(500)]
        public string? Remarks { get; set; }
    }

    public class IncomeSummaryDto
    {
        public int TotalRecords { get; set; }
        public decimal TotalGrossAmount { get; set; }
        public decimal TotalNetAmount { get; set; }
        public decimal TotalReceived { get; set; }
        public decimal TotalPending { get; set; }
        public decimal OverdueAmount { get; set; }
        public decimal ThisMonthAmount { get; set; }
        public int CancelledCount { get; set; }
    }
}
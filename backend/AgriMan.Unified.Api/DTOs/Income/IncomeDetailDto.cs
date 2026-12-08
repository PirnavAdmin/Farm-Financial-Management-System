namespace FarmManagementApi.DTOs
{
    public class IncomeDetailDto
    {
        public long Id { get; set; }
        public string IncomeNo { get; set; } = string.Empty;
        public DateTime IncomeDate { get; set; }
        public int CategoryId { get; set; }
        public string IncomeType { get; set; } = string.Empty;
        public int? FarmerId { get; set; }
        public string Farmer { get; set; } = string.Empty;
        public string Farm { get; set; } = string.Empty;
        public string? Crop { get; set; }
        public string Buyer { get; set; } = string.Empty;

        // Item details
        public decimal Quantity { get; set; }
        public string Unit { get; set; } = string.Empty;
        public decimal Rate { get; set; }
        public decimal GrossAmount { get; set; }
        public decimal Discount { get; set; }
        public decimal OtherCharges { get; set; }
        public decimal NetAmount { get; set; }
        public decimal AmountReceived { get; set; }
        public decimal PendingAmount { get; set; }

        // Payment details
        public string PaymentMode { get; set; } = string.Empty;
        public int? BankAccountId { get; set; }
        public int? CashAccountId { get; set; }
        public string? BankOrCash { get; set; }
        public string? ReferenceNumber { get; set; }
        public string Status { get; set; } = string.Empty;
        public string? Remarks { get; set; }
        public string? Description { get; set; }
        public string? IncomeSource { get; set; }
        public string? Season { get; set; }
        public string? FieldParcel { get; set; }
        public string? PaymentTerms { get; set; }
        public DateTime? DueDate { get; set; }
        public string? InvoiceNo { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
        public List<IncomeItemDto> Items { get; set; } = new();
        public List<IncomePaymentDto> Payments { get; set; } = new();
    }
}
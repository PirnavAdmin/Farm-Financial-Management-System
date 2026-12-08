namespace FarmManagementApi.DTOs
{
    public class IncomeListDto
    {
        public long Id { get; set; }
        public DateTime Date { get; set; }
        public string IncomeNo { get; set; } = string.Empty;
        public string Farmer { get; set; } = string.Empty;
        public string Farm { get; set; } = string.Empty;
        public string? Crop { get; set; }
        public string IncomeType { get; set; } = string.Empty;
        public string Buyer { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public decimal AmountReceived { get; set; }
        public decimal PendingAmount { get; set; }
        public string PaymentMode { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
        public string? Remarks { get; set; }
        public int CategoryId { get; set; }
        public int? FarmerId { get; set; }
        public decimal Quantity { get; set; }
        public string Unit { get; set; } = string.Empty;
        public decimal Rate { get; set; }
        public decimal GrossAmount { get; set; }
        public decimal Discount { get; set; }
        public decimal OtherCharges { get; set; }
        public int? BankAccountId { get; set; }
        public int? CashAccountId { get; set; }
        public string? BankOrCash { get; set; }
        public string? ReferenceNumber { get; set; }
        public string? Description { get; set; }
        public string? Season { get; set; }
        public string? InvoiceNo { get; set; }
        public DateTime? DueDate { get; set; }
    }
}
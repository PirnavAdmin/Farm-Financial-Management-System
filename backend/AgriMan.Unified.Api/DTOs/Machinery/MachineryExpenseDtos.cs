using System.ComponentModel.DataAnnotations;

namespace Agriman.Machinery.Api.DTOs;

public class MachineryExpenseDto
{
    public int Id { get; set; }
    public string? ExpenseCode { get; set; }
    public int? MachineryId { get; set; }
    public string MachineName { get; set; } = string.Empty;
    public string ExpenseType { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public decimal Amount { get; set; }
    public decimal? Quantity { get; set; }
    public string? Unit { get; set; }
    public string? Supplier { get; set; }
    public string? Description { get; set; }
    public string? Notes { get; set; }
    public string? ReceiptAttachmentUrl { get; set; }
    public string? PaymentMode { get; set; }
    public int? BankAccountId { get; set; }
    public int? CashAccountId { get; set; }
    public string? PaymentStatus { get; set; }
    public string? ReferenceNo { get; set; }
    public string? Operator { get; set; }
    public int? FarmerId { get; set; }
    public int? FarmId { get; set; }
    public string? FarmName { get; set; }
    public int? CropId { get; set; }
    public string? CropName { get; set; }
    public string? Remarks { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public class CreateMachineryExpenseRequest
{
    public string? ExpenseCode { get; set; }
    public int? MachineryId { get; set; }

    [MaxLength(150)]
    public string? MachineName { get; set; }

    [Required(ErrorMessage = "Expense type is required.")]
    [MaxLength(100)]
    public string ExpenseType { get; set; } = string.Empty;

    [Required(ErrorMessage = "Expense date is required.")]
    public DateTime? Date { get; set; }

    [Required(ErrorMessage = "Amount is required.")]
    [Range(0.01, double.MaxValue, ErrorMessage = "Amount must be greater than zero.")]
    public decimal? Amount { get; set; }

    public decimal? Quantity { get; set; }
    [MaxLength(30)]
    public string? Unit { get; set; }
    [MaxLength(150)]
    public string? Supplier { get; set; }
    [MaxLength(500)]
    public string? Description { get; set; }
    [MaxLength(500)]
    public string? Notes { get; set; }
    [MaxLength(300)]
    public string? ReceiptAttachmentUrl { get; set; }
    [MaxLength(50)]
    public string? PaymentMode { get; set; }
    public int? BankAccountId { get; set; }
    public int? CashAccountId { get; set; }
    [MaxLength(30)]
    public string? PaymentStatus { get; set; }
    [MaxLength(100)]
    public string? ReferenceNo { get; set; }

    [MaxLength(150)]
    public string? Operator { get; set; }

    public int? FarmerId { get; set; }

    public int? FarmId { get; set; }

    [MaxLength(150)]
    public string? FarmName { get; set; }

    public int? CropId { get; set; }

    [MaxLength(100)]
    public string? CropName { get; set; }

    [MaxLength(500)]
    public string? Remarks { get; set; }
}

public class UpdateMachineryExpenseRequest : CreateMachineryExpenseRequest
{
}

public class MachineryExpenseListResponse
{
    public int TotalExpenseRecords { get; set; }
    public int RowsShown { get; set; }
    public int ExpenseTypesCount { get; set; }
    public decimal TotalAmount { get; set; }
    public List<MachineryExpenseDto> Items { get; set; } = new();
}

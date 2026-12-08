using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Expenses.Api.Models;

/// <summary>
/// Main entity representing a farm expense record (matches AGRIMAN Expenses UI).
/// </summary>
[Table("expense_transactions")]
public class ExpenseTransaction
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("expense_no")]
    public string ExpenseNo { get; set; } = string.Empty;

    [Column("expense_date")]
    public DateTime ExpenseDate { get; set; }

    [Required]
    [MaxLength(100)]
    [Column("farmer")]
    public string Farmer { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    [Column("farm")]
    public string Farm { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    [Column("crop")]
    public string Crop { get; set; } = string.Empty;

    [Column("category_id")]
    public int? CategoryId { get; set; }

    [Required]
    [MaxLength(100)]
    [Column("expense_category")]
    public string ExpenseCategory { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    [Column("supplier")]
    public string Supplier { get; set; } = string.Empty;

    [Required]
    [MaxLength(500)]
    [Column("description")]
    public string Description { get; set; } = string.Empty;

    [Column("amount", TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }

    [Column("gross_amount", TypeName = "decimal(18,2)")]
    public decimal GrossAmount { get; set; }

    [Column("discount", TypeName = "decimal(18,2)")]
    public decimal Discount { get; set; }

    [Column("tax_percent", TypeName = "decimal(5,2)")]
    public decimal TaxPercent { get; set; }

    [Column("tax_amount", TypeName = "decimal(18,2)")]
    public decimal TaxAmount { get; set; }

    [Column("other_charges", TypeName = "decimal(18,2)")]
    public decimal OtherCharges { get; set; }

    [MaxLength(100)]
    [Column("subcategory")]
    public string? Subcategory { get; set; }

    [MaxLength(100)]
    [Column("field_parcel")]
    public string? FieldParcel { get; set; }

    [MaxLength(100)]
    [Column("season")]
    public string? Season { get; set; }

    [MaxLength(100)]
    [Column("invoice_no")]
    public string? InvoiceNo { get; set; }

    [Column("invoice_date")]
    public DateTime? InvoiceDate { get; set; }

    [MaxLength(100)]
    [Column("supplier_ref")]
    public string? SupplierRef { get; set; }

    [Column("due_date")]
    public DateTime? DueDate { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("payment_mode")]
    public string PaymentMode { get; set; } = "Cash";

    [MaxLength(100)]
    [Column("reference_no")]
    public string? ReferenceNo { get; set; }

    [MaxLength(500)]
    [Column("remarks")]
    public string? Remarks { get; set; }

    [Required]
    [MaxLength(50)]
    [Column("status")]
    public string Status { get; set; } = "Paid";

    [MaxLength(500)]
    [Column("receipt_attachment_url")]
    public string? ReceiptAttachmentUrl { get; set; }

    [Column("farmer_id")]
    public int? FarmerId { get; set; }

    [Column("bank_account_id")]
    public int? BankAccountId { get; set; }

    [Column("cash_account_id")]
    public int? CashAccountId { get; set; }

    [Column("owner_user_id")]
    public int? OwnerUserId { get; set; }

    [MaxLength(64)]
    [Column("tenant_id")]
    public string? TenantId { get; set; }

    [Column("is_deleted")]
    public bool IsDeleted { get; set; } = false;

    [Column("deleted_at")]
    public DateTime? DeletedAt { get; set; }

    [ConcurrencyCheck]
    [Column("row_version")]
    public int RowVersion { get; set; } = 1;

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime? UpdatedAt { get; set; }

    // Navigation properties
    public ExpenseCategory? Category { get; set; }
    public ICollection<ExpenseItem> Items { get; set; } = new List<ExpenseItem>();
    public ICollection<ExpensePayment> Payments { get; set; } = new List<ExpensePayment>();
}

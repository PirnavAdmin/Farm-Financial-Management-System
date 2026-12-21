using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Agriman.Machinery.Api.Models;

[Table("machinery_expenses")]
public class MachineryExpense
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    [MaxLength(40)]
    public string? ExpenseCode { get; set; }

    public int? MachineryId { get; set; }

    [Required]
    [MaxLength(150)]
    public string MachineName { get; set; } = string.Empty;

    [Required]
    [MaxLength(100)]
    public string ExpenseType { get; set; } = string.Empty;

    [Required]
    public DateTime Date { get; set; }

    [Required]
    [Column(TypeName = "decimal(18,2)")]
    public decimal Amount { get; set; }

    [Column(TypeName = "decimal(18,2)")]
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
    public string? PaymentStatus { get; set; } = "Paid";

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

    public int? OwnerUserId { get; set; }

    [MaxLength(64)]
    public string? TenantId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? UpdatedAt { get; set; }

    [ForeignKey(nameof(MachineryId))]
    public Machinery? Machinery { get; set; }
}

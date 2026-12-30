using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FarmManagementApi.Models;

[Table("stock_adjustments")]
public class StockAdjustment
{
    public int Id { get; set; }
    public string AdjustmentNumber { get; set; } = string.Empty;
    public DateTime AdjustmentDate { get; set; } = DateTime.UtcNow;
    public int ProductId { get; set; }
    public Products? Product { get; set; }
    public string StorageLocation { get; set; } = "Main Warehouse";
    public decimal BookStock { get; set; }
    public decimal PhysicalStock { get; set; }
    public decimal DifferenceQty => PhysicalStock - BookStock;
    public string Reason { get; set; } = string.Empty; // Damaged, Expired, Spillage, CountDiscrepancy
    public string? Remarks { get; set; }
    public string? AdjustmentType { get; set; } // Increase, Decrease, Reconciliation
    public string? ApprovedBy { get; set; }
    public int? OwnerUserId { get; set; }
    [MaxLength(64)]
    public string? TenantId { get; set; }
}
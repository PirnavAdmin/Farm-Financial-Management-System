using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace FarmManagementApi.Models
{
    public class CropActivity
    {
        public int Id { get; set; }
        public string ActivityCode { get; set; } = string.Empty;
        public int? FarmId { get; set; }
        public string Farm { get; set; } = string.Empty;
        public int? CropId { get; set; }
        public string Crop { get; set; } = string.Empty;
        public int? SeasonId { get; set; }
        public string Season { get; set; } = string.Empty;
        public string ActivityType { get; set; } = string.Empty;
        public DateTime ActivityDate { get; set; } = DateTime.UtcNow;
        public string LabourWorkers { get; set; } = string.Empty;
        public string Machinery { get; set; } = string.Empty;
        public string MaterialsUsed { get; set; } = string.Empty;
        public int? ProductId { get; set; }
        public decimal? MaterialQuantity { get; set; }
        public string? StorageLocation { get; set; }
        public string? StockTransactionNo { get; set; }
        public decimal TotalCost { get; set; } = 0;
        public string Status { get; set; } = "Completed";
        public string Supervisor { get; set; } = string.Empty;
        public string Notes { get; set; } = string.Empty;
        public int? OwnerUserId { get; set; }
        [MaxLength(64)]
        public string? TenantId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public Farm? FarmRef { get; set; }
        public Crop? CropRef { get; set; }
        public List<CropActivityAttachment> Attachments { get; set; } = new();
    }

    [Table("crop_activity_attachments")]
    public class CropActivityAttachment
    {
        [Key]
        public int Id { get; set; }
        public int CropActivityId { get; set; }
        [JsonIgnore]
        public CropActivity? CropActivity { get; set; }
        [MaxLength(255)]
        public string FileName { get; set; } = string.Empty;
        [MaxLength(100)]
        public string ContentType { get; set; } = "application/octet-stream";
        public long FileSize { get; set; }
        [JsonIgnore]
        [MaxLength(255)]
        public string StorageFileName { get; set; } = string.Empty;
        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    }
}

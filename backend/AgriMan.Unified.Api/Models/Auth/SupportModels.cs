using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Api.Models
{
    [Table("support_tickets")]
    public class SupportTicket
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        [MaxLength(30)]
        public string TicketCode { get; set; } = string.Empty;

        [MaxLength(64)]
        public string? TenantId { get; set; }

        public int? UserId { get; set; }

        [MaxLength(120)]
        public string? UserName { get; set; }

        [MaxLength(150)]
        public string? UserEmail { get; set; }

        [Required]
        [MaxLength(40)]
        public string Category { get; set; } = "Admin"; // Admin | Agronomist | Technical | Billing

        [Required]
        [MaxLength(200)]
        public string Subject { get; set; } = string.Empty;

        [Required]
        public string Description { get; set; } = string.Empty;

        [MaxLength(20)]
        public string Priority { get; set; } = "Medium"; // Low | Medium | High

        [MaxLength(30)]
        public string Status { get; set; } = "Open"; // Open | In Progress | Resolved | Closed

        public string? AdminResponse { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public DateTime? UpdatedAt { get; set; }

        public DateTime? ResolvedAt { get; set; }
    }

    [Table("field_analysis_records")]
    public class FieldAnalysisRecord
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [MaxLength(64)]
        public string? TenantId { get; set; }

        public int? UserId { get; set; }

        [MaxLength(120)]
        public string? CropName { get; set; }

        [MaxLength(500)]
        public string? Notes { get; set; }

        [MaxLength(255)]
        public string? ImageFileName { get; set; }

        [MaxLength(60)]
        public string HealthStatus { get; set; } = "Analyzed";

        public decimal ConfidenceScore { get; set; }

        public string? DetectedIssuesJson { get; set; }

        public string? RecommendationsJson { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}

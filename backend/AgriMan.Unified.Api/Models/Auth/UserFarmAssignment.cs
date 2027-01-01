using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Api.Models
{
    [Table("user_farm_assignments")]
    public class UserFarmAssignment
    {
        public int UserId { get; set; }
        public virtual User User { get; set; } = null!;

        public int FarmId { get; set; }

        [MaxLength(64)]
        public string? TenantId { get; set; }

        public int? AssignedByUserId { get; set; }

        public DateTime AssignedAt { get; set; } = DateTime.UtcNow;
    }
}

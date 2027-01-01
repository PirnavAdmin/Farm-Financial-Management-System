using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AgriMan.Api.Models
{
    [Table("user_permissions")]
    public class UserPermission
    {
        public int UserId { get; set; }
        public virtual User User { get; set; } = null!;

        public int PermissionId { get; set; }
        public virtual Permission Permission { get; set; } = null!;

        /// <summary>
        /// Override effect: "Allow" (default additive grant) or "Deny" (explicitly revokes inherited role permission).
        /// </summary>
        [Required]
        [MaxLength(10)]
        public string Effect { get; set; } = "Allow";
    }
}

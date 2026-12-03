using System.Text.Json.Serialization;

namespace FarmManagementApi.Models
{
    public class BankAccount
    {
        public int Id { get; set; }
        public int? FarmerId { get; set; }
        public string AccountHolderName { get; set; } = string.Empty;
        public string BankName { get; set; } = string.Empty;
        public string AccountName { get; set; } = string.Empty;
        public string AccountNumber { get; set; } = string.Empty;
        public string Ifsc { get; set; } = string.Empty;
        public string Branch { get; set; } = string.Empty;
        public string BranchAddress { get; set; } = string.Empty;
        public string AccountType { get; set; } = "Current"; // Current, Savings, Cash
        public decimal OpeningBalance { get; set; } = 0;
        public DateTime? OpeningBalanceDate { get; set; }
        public decimal CurrentBalance { get; set; } = 0;
        public decimal MinimumBalance { get; set; } = 0;
        public string Status { get; set; } = "Active";
        public string Remarks { get; set; } = string.Empty;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        [JsonIgnore]
        public ICollection<BankReconciliation> Reconciliations { get; set; } = new List<BankReconciliation>();
    }
}

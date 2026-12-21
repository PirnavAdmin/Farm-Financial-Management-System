using FarmManagementApi.Models;

namespace FarmManagementApi.Services
{
    public static class LoanCalculationService
    {
        public const int MaxTenureMonths = 600;

        /// <summary>
        /// Computes the first-period interest charge for a principal balance at the given annual rate and frequency.
        /// </summary>
        public static decimal ComputeFirstPeriodInterest(decimal principal, decimal annualRatePercent, string frequency = "Monthly")
        {
            if (principal <= 0m || annualRatePercent <= 0m) return 0m;
            int periodsPerYear = GetPeriodsPerYear(frequency);
            decimal periodicRate = annualRatePercent / (100m * periodsPerYear);
            return Math.Round(principal * periodicRate, 2, MidpointRounding.AwayFromZero);
        }

        /// <summary>
        /// Returns true if a custom EMI override strictly exceeds first-period interest (preventing negative amortization).
        /// </summary>
        public static bool IsValidCustomEmi(decimal principal, decimal annualRatePercent, string frequency, decimal customEmi)
        {
            if (customEmi <= 0m) return false;
            if (principal <= 0m || annualRatePercent <= 0m) return true;
            return customEmi > ComputeFirstPeriodInterest(principal, annualRatePercent, frequency);
        }

        /// <summary>
        /// Calculates EMI using Reducing Balance (standard annuity) or Flat Rate interest formulas.
        /// Avoids floating point inaccuracies and overflow by guarding tenure and factor bounds.
        /// </summary>
        public static decimal CalculateEmi(
            decimal principal,
            decimal annualRatePercent,
            int tenureMonths,
            string frequency = "Monthly",
            string interestType = "Reducing")
        {
            if (principal <= 0m || tenureMonths <= 0) return 0m;
            int boundedTenure = Math.Min(tenureMonths, MaxTenureMonths);

            var periodsPerYear = GetPeriodsPerYear(frequency);
            var totalPeriods = GetTotalPeriods(boundedTenure, frequency);
            if (totalPeriods <= 0) return Math.Round(principal, 2, MidpointRounding.AwayFromZero);

            if (annualRatePercent <= 0m)
            {
                return Math.Round(principal / Math.Max(1, totalPeriods), 2, MidpointRounding.AwayFromZero);
            }

            if (IsFlatInterest(interestType))
            {
                decimal totalInterest = principal * (annualRatePercent / 100m) * (boundedTenure / 12m);
                return Math.Round((principal + totalInterest) / totalPeriods, 2, MidpointRounding.AwayFromZero);
            }

            double p = (double)principal;
            double r = (double)(annualRatePercent / (100m * periodsPerYear));
            int n = totalPeriods;

            double factor = Math.Pow(1d + r, n);
            if (double.IsInfinity(factor) || double.IsNaN(factor) || factor <= 1d)
            {
                // Fallback for extreme rate/tenure combinations: cover periodic interest plus straight-line principal
                decimal fallbackInterest = principal * (annualRatePercent / (100m * periodsPerYear));
                decimal fallbackPrincipal = principal / Math.Max(1, n);
                return Math.Round(fallbackInterest + fallbackPrincipal, 2, MidpointRounding.AwayFromZero);
            }

            double emi = (p * r * factor) / (factor - 1d);
            if (double.IsInfinity(emi) || double.IsNaN(emi) || emi > (double)decimal.MaxValue / 2d)
            {
                decimal fallbackInterest = principal * (annualRatePercent / (100m * periodsPerYear));
                decimal fallbackPrincipal = principal / Math.Max(1, n);
                return Math.Round(fallbackInterest + fallbackPrincipal, 2, MidpointRounding.AwayFromZero);
            }

            return Math.Round((decimal)emi, 2, MidpointRounding.AwayFromZero);
        }

        public static bool IsFlatInterest(string? interestType) =>
            !string.IsNullOrWhiteSpace(interestType) &&
            interestType.Trim().Contains("flat", StringComparison.OrdinalIgnoreCase);

        public static int GetPeriodsPerYear(string frequency)
        {
            return frequency?.ToLower() switch
            {
                "quarterly" => 4,
                "half-yearly" or "half yearly" or "semi-annually" => 2,
                "yearly" or "annually" => 1,
                _ => 12 // Default monthly
            };
        }

        public static int GetTotalPeriods(int tenureMonths, string frequency)
        {
            var monthsPerPeriod = frequency?.ToLower() switch
            {
                "quarterly" => 3,
                "half-yearly" or "half yearly" or "semi-annually" => 6,
                "yearly" or "annually" => 12,
                _ => 1 // Default monthly
            };

            return Math.Max(1, (int)Math.Ceiling((double)tenureMonths / monthsPerPeriod));
        }

        public static DateTime GetPeriodDueDate(DateTime startDate, int periodIndex, string frequency)
        {
            var monthsPerPeriod = frequency?.ToLower() switch
            {
                "quarterly" => 3,
                "half-yearly" or "half yearly" or "semi-annually" => 6,
                "yearly" or "annually" => 12,
                _ => 1
            };

            return startDate.AddMonths(periodIndex * monthsPerPeriod);
        }

        /// <summary>
        /// Generates a complete amortization repayment schedule for the loan.
        /// Undisbursed or already-closed loans (DisbursedAmount &lt;= 0 or OutstandingPrincipal &lt;= 0) do not generate a schedule.
        /// </summary>
        public static List<LoanInstallment> GenerateSchedule(Loan loan)
        {
            if (string.Equals(loan.Status, "Closed", StringComparison.OrdinalIgnoreCase)
                || string.Equals(loan.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
            {
                return new List<LoanInstallment>();
            }

            if (loan.DisbursedAmount <= 0m || loan.OutstandingPrincipal <= 0m)
                return new List<LoanInstallment>();

            decimal principal = loan.OutstandingPrincipal;
            int boundedTenure = Math.Clamp(loan.TenureMonths, 1, MaxTenureMonths);
            int totalPeriods = GetTotalPeriods(boundedTenure, loan.RepaymentFrequency);
            decimal emi = loan.EmiAmount > 0m ? loan.EmiAmount : CalculateEmi(principal, loan.InterestRate, boundedTenure, loan.RepaymentFrequency, loan.InterestType);
            return GenerateRemainingSchedule(loan, principal, 1, loan.StartDate, totalPeriods, emi);
        }

        /// <summary>
        /// Generates remaining amortization installments starting at a specific installment number and anchor date,
        /// preserving any previously paid or partially paid installments without duplicating InstallmentNumber.
        /// </summary>
        public static List<LoanInstallment> GenerateRemainingSchedule(
            Loan loan,
            decimal remainingPrincipal,
            int startingInstallmentNumber,
            DateTime anchorStartDate,
            int remainingPeriods,
            decimal? emiOverride = null)
        {
            var list = new List<LoanInstallment>();
            decimal principal = Math.Round(remainingPrincipal, 2, MidpointRounding.AwayFromZero);
            if (principal <= 0m || remainingPeriods <= 0) return list;

            int boundedPeriods = Math.Min(remainingPeriods, MaxTenureMonths);
            int periodsPerYear = GetPeriodsPerYear(loan.RepaymentFrequency);
            int monthsPerPeriod = Math.Max(1, 12 / periodsPerYear);
            decimal periodicRate = loan.InterestRate / (100m * periodsPerYear);
            bool isFlat = IsFlatInterest(loan.InterestType);
            decimal emi = emiOverride.HasValue && emiOverride.Value > 0m
                ? Math.Round(emiOverride.Value, 2, MidpointRounding.AwayFromZero)
                : CalculateEmi(principal, loan.InterestRate, boundedPeriods * monthsPerPeriod, loan.RepaymentFrequency, loan.InterestType);

            decimal flatPeriodicInterest = isFlat
                ? Math.Round(principal * periodicRate, 2, MidpointRounding.AwayFromZero)
                : 0m;
            decimal flatPeriodicPrincipal = isFlat
                ? Math.Round(principal / boundedPeriods, 2, MidpointRounding.AwayFromZero)
                : 0m;

            decimal currentPrincipal = principal;
            var now = DateTime.UtcNow.Date;

            for (int offset = 1; offset <= boundedPeriods; offset++)
            {
                var dueDate = GetPeriodDueDate(anchorStartDate, offset, loan.RepaymentFrequency);
                decimal openingPrincipal = currentPrincipal;
                decimal interest = isFlat
                    ? flatPeriodicInterest
                    : Math.Round(openingPrincipal * periodicRate, 2, MidpointRounding.AwayFromZero);
                decimal principalPortion;
                decimal scheduledEmi = emi;

                if (offset == boundedPeriods || (!isFlat && openingPrincipal + interest <= emi))
                {
                    principalPortion = openingPrincipal;
                    scheduledEmi = Math.Round(principalPortion + interest, 2, MidpointRounding.AwayFromZero);
                    currentPrincipal = 0m;
                }
                else if (isFlat)
                {
                    principalPortion = Math.Min(openingPrincipal, flatPeriodicPrincipal);
                    scheduledEmi = Math.Round(principalPortion + interest, 2, MidpointRounding.AwayFromZero);
                    currentPrincipal = Math.Round(Math.Max(0m, openingPrincipal - principalPortion), 2, MidpointRounding.AwayFromZero);
                }
                else
                {
                    // Guard against negative amortization even if called directly without controller validation
                    principalPortion = Math.Max(0m, Math.Min(openingPrincipal, Math.Round(emi - interest, 2, MidpointRounding.AwayFromZero)));
                    if (principalPortion == 0m && interest > emi)
                    {
                        scheduledEmi = interest;
                    }
                    currentPrincipal = Math.Round(Math.Max(0m, openingPrincipal - principalPortion), 2, MidpointRounding.AwayFromZero);
                }

                var status = dueDate < now ? "Overdue" : "Pending";

                list.Add(new LoanInstallment
                {
                    LoanId = loan.Id,
                    InstallmentNumber = startingInstallmentNumber + offset - 1,
                    DueDate = dueDate,
                    OpeningPrincipal = openingPrincipal,
                    PrincipalAmount = principalPortion,
                    InterestAmount = interest,
                    EmiAmount = scheduledEmi,
                    PaidAmount = 0m,
                    RemainingAmount = scheduledEmi,
                    ClosingPrincipal = currentPrincipal,
                    Status = status,
                    CreatedAt = DateTime.UtcNow
                });

                if (currentPrincipal <= 0m) break;
            }

            return list;
        }
    }
}

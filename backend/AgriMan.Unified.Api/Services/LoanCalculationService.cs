using FarmManagementApi.Models;

namespace FarmManagementApi.Services
{
    public static class LoanCalculationService
    {
        /// <summary>
        /// Calculates EMI using the standard financial formula:
        /// E = P * r * (1 + r)^n / ((1 + r)^n - 1)
        /// Avoids floating point inaccuracies by using high-precision math and rounding to 2 decimals.
        /// </summary>
        public static decimal CalculateEmi(decimal principal, decimal annualRatePercent, int tenureMonths, string frequency = "Monthly")
        {
            if (principal <= 0 || tenureMonths <= 0) return 0;
            if (annualRatePercent <= 0)
            {
                var periods = GetTotalPeriods(tenureMonths, frequency);
                return Math.Round(principal / Math.Max(1, periods), 2);
            }

            var periodsPerYear = GetPeriodsPerYear(frequency);
            var totalPeriods = GetTotalPeriods(tenureMonths, frequency);
            if (totalPeriods <= 0) return principal;

            double p = (double)principal;
            double r = (double)(annualRatePercent / (100m * periodsPerYear));
            int n = totalPeriods;

            double factor = Math.Pow(1 + r, n);
            double emi = (p * r * factor) / (factor - 1);

            return Math.Round((decimal)emi, 2, MidpointRounding.AwayFromZero);
        }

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
        /// Undisbursed loans (DisbursedAmount == 0 and OutstandingPrincipal == 0) do not generate a schedule.
        /// </summary>
        public static List<LoanInstallment> GenerateSchedule(Loan loan)
        {
            decimal principal = loan.OutstandingPrincipal > 0m ? loan.OutstandingPrincipal : loan.DisbursedAmount;
            if (principal <= 0m) return new List<LoanInstallment>();

            int totalPeriods = GetTotalPeriods(loan.TenureMonths, loan.RepaymentFrequency);
            decimal emi = loan.EmiAmount > 0 ? loan.EmiAmount : CalculateEmi(principal, loan.InterestRate, loan.TenureMonths, loan.RepaymentFrequency);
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
            if (principal <= 0 || remainingPeriods <= 0) return list;

            int periodsPerYear = GetPeriodsPerYear(loan.RepaymentFrequency);
            int monthsPerPeriod = Math.Max(1, 12 / periodsPerYear);
            decimal periodicRate = loan.InterestRate / (100m * periodsPerYear);
            decimal emi = emiOverride.HasValue && emiOverride.Value > 0
                ? Math.Round(emiOverride.Value, 2, MidpointRounding.AwayFromZero)
                : CalculateEmi(principal, loan.InterestRate, remainingPeriods * monthsPerPeriod, loan.RepaymentFrequency);

            decimal currentPrincipal = principal;
            var now = DateTime.UtcNow.Date;

            for (int offset = 1; offset <= remainingPeriods; offset++)
            {
                var dueDate = GetPeriodDueDate(anchorStartDate, offset, loan.RepaymentFrequency);
                decimal openingPrincipal = currentPrincipal;
                decimal interest = Math.Round(openingPrincipal * periodicRate, 2, MidpointRounding.AwayFromZero);
                decimal principalPortion;
                decimal scheduledEmi = emi;

                if (offset == remainingPeriods || openingPrincipal + interest <= emi)
                {
                    principalPortion = openingPrincipal;
                    scheduledEmi = Math.Round(principalPortion + interest, 2, MidpointRounding.AwayFromZero);
                    currentPrincipal = 0m;
                }
                else
                {
                    principalPortion = Math.Min(openingPrincipal, Math.Round(emi - interest, 2, MidpointRounding.AwayFromZero));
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

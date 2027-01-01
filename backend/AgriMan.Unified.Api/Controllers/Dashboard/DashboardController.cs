using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FarmManagementApi.Data;
using FarmManagementApi.DTOs.Reports;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using FarmManagementApi.Services.Reports;
using AgriMan.Expenses.Api.Data;
using AgriMan.Expenses.Api.Models;
using AgriMan.Unified.Api.DTOs.Crops;
using AgriMan.Unified.Api.Services.Crops;
using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using SalesApi.Data;
using SalesApi.Models;

namespace FarmManagementApi.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    [Route("api/v1/[controller]")]
    [Produces("application/json")]
    public class DashboardController : ControllerBase
    {
        private readonly FarmDbContext _farmDb;
        private readonly ExpenseDbContext _expenseDb;
        private readonly SalesDbContext _salesDb;
        private readonly MachineryDbContext _machineryDb;
        private readonly IReportsService _reportsService;
        private readonly ICropProfitabilityService _cropProfitability;
        private readonly ILogger<DashboardController> _logger;

        public DashboardController(
            FarmDbContext farmDb,
            ExpenseDbContext expenseDb,
            SalesDbContext salesDb,
            MachineryDbContext machineryDb,
            IReportsService reportsService,
            ICropProfitabilityService cropProfitability,
            ILogger<DashboardController> logger)
        {
            _farmDb = farmDb;
            _expenseDb = expenseDb;
            _salesDb = salesDb;
            _machineryDb = machineryDb;
            _reportsService = reportsService;
            _cropProfitability = cropProfitability;
            _logger = logger;
        }

        private FinanceCallerScope GetScope() => FinanceScopeResolver.FromHttpContext(HttpContext);

        private IQueryable<Farm> ScopedFarms()
        {
            var scope = GetScope();
            var q = _farmDb.Farms.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(f => f.TenantId == scope.TenantId);
            else
                q = q.Where(f => f.TenantId == null);
            if (scope.HasFarmRestriction)
            {
                var allowedIds = scope.AllowedFarmIds!.ToList();
                return allowedIds.Count == 0 ? q.Where(_ => false) : q.Where(f => allowedIds.Contains(f.Id));
            }
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                    q = q.Where(f => f.OwnerUserId == scope.UserId.Value || f.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    q = q.Where(f => f.OwnerUserId == scope.UserId.Value);
                else if (scope.FarmerId.HasValue)
                    q = q.Where(f => f.FarmerId == scope.FarmerId.Value);
                else
                    q = q.Where(_ => false);
            }
            return q;
        }

        private IQueryable<Crop> ScopedCrops()
        {
            var scope = GetScope();
            var q = _farmDb.Crops.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(c => c.TenantId == scope.TenantId);
            else
                q = q.Where(c => c.TenantId == null);
            if (scope.HasFarmRestriction)
            {
                var allowedIds = scope.AllowedFarmIds!.ToList();
                return allowedIds.Count == 0 ? q.Where(_ => false) : q.Where(c => c.FarmId.HasValue && allowedIds.Contains(c.FarmId.Value));
            }
            if (scope.RequiresOwnerFilter && scope.UserId.HasValue)
                q = q.Where(c => c.OwnerUserId == scope.UserId.Value);
            return q;
        }

        private IQueryable<Sale> ScopedSales()
        {
            var scope = GetScope();
            var q = _salesDb.Sales.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(s => s.TenantId == scope.TenantId);
            else
                q = q.Where(s => s.TenantId == null);
            if (scope.HasFarmRestriction)
            {
                var allowedNames = (scope.AllowedFarmNames ?? new HashSet<string>(StringComparer.OrdinalIgnoreCase)).Select(n => n.ToLowerInvariant()).ToList();
                return allowedNames.Count == 0 ? q.Where(_ => false) : q.Where(s => allowedNames.Contains(s.Farm.ToLower()));
            }
            if (scope.RequiresOwnerFilter)
                q = scope.UserId.HasValue ? q.Where(s => s.OwnerUserId == scope.UserId.Value) : q.Where(_ => false);
            return q;
        }

        private IQueryable<SalesPayment> ScopedSalesPayments()
        {
            var scope = GetScope();
            var q = _salesDb.SalesPayments.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(p => p.TenantId == scope.TenantId);
            else
                q = q.Where(p => p.TenantId == null);
            if (scope.RequiresOwnerFilter)
                q = scope.UserId.HasValue ? q.Where(p => p.OwnerUserId == scope.UserId.Value) : q.Where(_ => false);
            return q;
        }

        private IQueryable<Purchase> ScopedPurchases()
        {
            var scope = GetScope();
            var q = _farmDb.Purchases.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(p => p.TenantId == scope.TenantId);
            else
                q = q.Where(p => p.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                    q = q.Where(p => p.OwnerUserId == scope.UserId.Value || p.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    q = q.Where(p => p.OwnerUserId == scope.UserId.Value);
                else if (scope.FarmerId.HasValue)
                    q = q.Where(p => p.FarmerId == scope.FarmerId.Value);
                else
                    q = q.Where(_ => false);
            }
            return q;
        }

        private IQueryable<ExpenseTransaction> ScopedExpenses()
        {
            var scope = GetScope();
            var q = _expenseDb.ExpenseTransactions.AsNoTracking().Where(e => !e.IsDeleted);
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(e => e.TenantId == scope.TenantId);
            else
                q = q.Where(e => e.TenantId == null);
            if (scope.HasFarmRestriction)
            {
                var allowedNames = (scope.AllowedFarmNames ?? new HashSet<string>(StringComparer.OrdinalIgnoreCase)).Select(n => n.ToLowerInvariant()).ToList();
                return allowedNames.Count == 0 ? q.Where(_ => false) : q.Where(e => allowedNames.Contains(e.Farm.ToLower()));
            }
            if (scope.RequiresOwnerFilter)
                q = scope.UserId.HasValue ? q.Where(e => e.OwnerUserId == scope.UserId.Value) : q.Where(_ => false);
            return q;
        }

        private IQueryable<Inventory> ScopedInventory()
        {
            var scope = GetScope();
            var q = _farmDb.Inventory.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(i => i.TenantId == scope.TenantId);
            else
                q = q.Where(i => i.TenantId == null);
            if (scope.RequiresOwnerFilter && scope.UserId.HasValue)
                q = q.Where(i => i.OwnerUserId == scope.UserId.Value);
            return q;
        }

        private IQueryable<Loan> ScopedLoans()
        {
            var scope = GetScope();
            var q = _farmDb.Loans.AsNoTracking().Where(l => l.Status != "Cancelled");
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(l => l.TenantId == scope.TenantId);
            else
                q = q.Where(l => l.TenantId == null);
            if (scope.RequiresOwnerFilter)
            {
                if (scope.UserId.HasValue && scope.FarmerId.HasValue)
                    q = q.Where(l => l.OwnerUserId == scope.UserId.Value || l.FarmerId == scope.FarmerId.Value);
                else if (scope.UserId.HasValue)
                    q = q.Where(l => l.OwnerUserId == scope.UserId.Value);
                else if (scope.FarmerId.HasValue)
                    q = q.Where(l => l.FarmerId == scope.FarmerId.Value);
                else
                    q = q.Where(_ => false);
            }
            return q;
        }

        private IQueryable<MachineryExpense> ScopedMachineryExpenses()
        {
            var scope = GetScope();
            var q = _machineryDb.MachineryExpenses.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(m => m.TenantId == null || m.TenantId == scope.TenantId);
            else
                q = q.Where(m => m.TenantId == null);
            if (scope.RequiresOwnerFilter && scope.UserId.HasValue)
                q = q.Where(m => m.OwnerUserId == null || m.OwnerUserId == scope.UserId.Value);
            return q;
        }

        private IQueryable<LabourPayment> ScopedLabourPayments()
        {
            var scope = GetScope();
            var q = _farmDb.LabourPayments.AsNoTracking().AsQueryable();
            if (!scope.IsAuthenticated || scope.IsPlatformAdmin) return q;
            if (!string.IsNullOrWhiteSpace(scope.TenantId))
                q = q.Where(p => p.TenantId == scope.TenantId);
            else
                q = q.Where(p => p.TenantId == null);
            if (scope.RequiresOwnerFilter)
                q = scope.UserId.HasValue ? q.Where(p => p.OwnerUserId == scope.UserId.Value) : q.Where(_ => false);
            return q;
        }

        private static decimal ConvertToAcres(decimal area, string? unit)
        {
            if (area <= 0m) return 0m;
            var u = (unit ?? "acres").Trim().ToLowerInvariant();
            if (u.Contains("hectare") || u == "ha") return Math.Round(area * 2.47105m, 2);
            if (u.Contains("guntha") || u.Contains("gunta")) return Math.Round(area / 40m, 2);
            if (u.Contains("cent")) return Math.Round(area / 100m, 2);
            if (u.Contains("sqft") || u.Contains("sq ft") || u.Contains("square feet")) return Math.Round(area / 43560m, 4);
            if (u.Contains("sqm") || u.Contains("sq m")) return Math.Round(area / 4046.86m, 4);
            return Math.Round(area, 2);
        }

        private async Task<decimal> ComputeNormalizedFarmAreaAcresAsync()
        {
            var scopedFarmIds = await ScopedFarms().Select(f => f.Id).ToListAsync();
            if (scopedFarmIds.Count == 0) return 0m;

            var lands = await _farmDb.FarmLandDetails
                .AsNoTracking()
                .Where(l => scopedFarmIds.Contains(l.FarmId))
                .Select(l => new { l.LandArea, l.AreaUnit })
                .ToListAsync();

            var landSum = lands.Sum(l => ConvertToAcres(l.LandArea, l.AreaUnit));
            return Math.Round(landSum, 2);
        }

        // GET: api/Dashboard/test
        [AllowAnonymous]
        [HttpGet("test")]
        public IActionResult Test()
        {
            return Ok(new { status = "OK", message = "Dashboard API is online and responding." });
        }

        // GET: api/Dashboard/total-income
        [HttpGet("total-income")]
        public async Task<IActionResult> GetTotalIncome()
        {
            var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
            return Ok(new { totalIncome = pnl.TotalRevenue });
        }

        // GET: api/Dashboard/total-expenditure
        [HttpGet("total-expenditure")]
        public async Task<IActionResult> GetTotalExpenditure()
        {
            var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
            return Ok(new { totalExpenditure = pnl.TotalExpenses });
        }

        // GET: api/Dashboard/net-profit
        [HttpGet("net-profit")]
        public async Task<IActionResult> GetNetProfit()
        {
            var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
            return Ok(new { netProfit = pnl.NetProfit });
        }

        // GET: api/Dashboard/total-farms
        [HttpGet("total-farms")]
        public async Task<IActionResult> GetTotalFarms()
        {
            var count = await ScopedFarms().CountAsync();
            return Ok(new { totalFarms = count });
        }

        // GET: api/Dashboard/total-farm-area
        [HttpGet("total-farm-area")]
        public async Task<IActionResult> GetTotalFarmArea()
        {
            var area = await ComputeNormalizedFarmAreaAcresAsync();
            return Ok(new { totalFarmArea = new[] { new { totalArea = area, areaUnit = "Acres" } } });
        }

        // GET: api/Dashboard/active-crops
        [HttpGet("active-crops")]
        public async Task<IActionResult> GetActiveCrops()
        {
            var count = await ScopedCrops().CountAsync(c => c.Status == null || c.Status != "Inactive");
            return Ok(new { totalCrops = count, activeCrops = count });
        }

        // GET: api/Dashboard/total-sales
        [HttpGet("total-sales")]
        public async Task<IActionResult> GetTotalSales()
        {
            var sales = await ScopedSales().SumAsync(s => (decimal?)s.NetAmount) ?? 0m;
            return Ok(new { totalSales = sales });
        }

        // GET: api/Dashboard/total-purchases
        [HttpGet("total-purchases")]
        public async Task<IActionResult> GetTotalPurchases()
        {
            var purchases = await ScopedPurchases().SumAsync(p => (decimal?)p.TotalAmount) ?? 0m;
            return Ok(new { totalPurchases = purchases });
        }

        // GET: api/Dashboard/outstanding-receivables
        [HttpGet("outstanding-receivables")]
        public async Task<IActionResult> GetOutstandingReceivables()
        {
            var outstanding = await ComputeOutstandingSalesReceivablesAsync();
            return Ok(new { outstandingReceivables = outstanding });
        }

        private async Task<decimal> ComputeOutstandingSalesReceivablesAsync()
        {
            var sales = await ScopedSales()
                .Select(s => new { s.Id, s.SalesNo, s.NetAmount, s.PaymentStatus })
                .ToListAsync();
            if (sales.Count == 0) return 0m;

            var payBySaleId = await ScopedSalesPayments()
                .Where(p => p.SaleId.HasValue)
                .GroupBy(p => p.SaleId!.Value)
                .Select(g => new { SaleId = g.Key, Sum = g.Sum(x => x.PaymentAmount) })
                .ToDictionaryAsync(x => x.SaleId, x => x.Sum);

            var payByNo = await ScopedSalesPayments()
                .Where(p => !p.SaleId.HasValue && p.SalesNo != null)
                .GroupBy(p => p.SalesNo.ToLower())
                .Select(g => new { SalesNo = g.Key, Sum = g.Sum(x => x.PaymentAmount) })
                .ToDictionaryAsync(x => x.SalesNo, x => x.Sum);

            decimal totalOutstanding = 0m;
            foreach (var s in sales)
            {
                var recordedPaid = payBySaleId.GetValueOrDefault(s.Id, 0m)
                    + (string.IsNullOrWhiteSpace(s.SalesNo) ? 0m : payByNo.GetValueOrDefault(s.SalesNo.ToLowerInvariant(), 0m));

                var isMarkedPaid = string.Equals(s.PaymentStatus, "Paid", StringComparison.OrdinalIgnoreCase)
                                || string.Equals(s.PaymentStatus, "Completed", StringComparison.OrdinalIgnoreCase);

                var effectivePaid = isMarkedPaid && recordedPaid <= 0m
                    ? s.NetAmount
                    : Math.Min(s.NetAmount, Math.Max(0m, recordedPaid));

                totalOutstanding += Math.Max(0m, s.NetAmount - effectivePaid);
            }

            return Math.Round(totalOutstanding, 2);
        }

        // GET: api/Dashboard/outstanding-payables
        [HttpGet("outstanding-payables")]
        public async Task<IActionResult> GetOutstandingPayables()
        {
            var pendingPurchases = await ScopedPurchases()
                .Where(p => p.PaymentStatus != "Paid" && p.PaymentStatus != "Completed")
                .SumAsync(p => (decimal?)p.BalanceAmount) ?? 0m;
            return Ok(new { outstandingPayables = pendingPurchases });
        }

        // GET: api/Dashboard/labour-cost
        [HttpGet("labour-cost")]
        public async Task<IActionResult> GetLabourCost()
        {
            var labourPayments = await ScopedLabourPayments().SumAsync(l => (decimal?)l.AmountPaid) ?? 0m;
            var labourExpenses = await ScopedExpenses()
                .Where(e => e.Status != "Cancelled" && (e.ExpenseCategory.Contains("Labour") || e.ExpenseCategory.Contains("Wages")))
                .SumAsync(e => (decimal?)e.Amount) ?? 0m;
            var total = labourPayments > 0 ? labourPayments : labourExpenses;
            return Ok(new { labourCost = total });
        }

        // GET: api/Dashboard/input-cost
        [HttpGet("input-cost")]
        public async Task<IActionResult> GetInputCost()
        {
            var purchases = await ScopedPurchases().SumAsync(p => (decimal?)p.TotalAmount) ?? 0m;
            var inputExpenses = await ScopedExpenses()
                .Where(e => e.Status != "Cancelled" && (e.ExpenseCategory.Contains("Fertilizer") || e.ExpenseCategory.Contains("Seed") || e.ExpenseCategory.Contains("Pesticide")))
                .SumAsync(e => (decimal?)e.Amount) ?? 0m;
            var total = purchases > 0 ? purchases : inputExpenses;
            return Ok(new { inputCost = total });
        }

        // GET: api/Dashboard/machinery-cost
        [HttpGet("machinery-cost")]
        public async Task<IActionResult> GetMachineryCost()
        {
            var machExpenses = await ScopedMachineryExpenses().SumAsync(m => (decimal?)m.Amount) ?? 0m;
            var rentalExpenses = await ScopedExpenses()
                .Where(e => e.Status != "Cancelled" && (e.ExpenseCategory.Contains("Machinery") || e.ExpenseCategory.Contains("Fuel")))
                .SumAsync(e => (decimal?)e.Amount) ?? 0m;
            var total = machExpenses > 0 ? machExpenses : rentalExpenses;
            return Ok(new { machineryCost = total });
        }

        // GET: api/Dashboard/summary
        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary(
            [FromQuery] string? season = null,
            [FromQuery] DateTime? fromDate = null,
            [FromQuery] DateTime? toDate = null)
        {
            var query = new ReportQueryParameters
            {
                Season = season,
                FromDate = fromDate,
                ToDate = toDate
            };
            var pnl = await _reportsService.GetProfitAndLossReportAsync(query);
            var totalIncome = pnl.TotalRevenue;
            var totalExpenditure = pnl.TotalExpenses;
            var netProfit = pnl.NetProfit;

            var totalFarms = await ScopedFarms().CountAsync();
            var area = await ComputeNormalizedFarmAreaAcresAsync();
            var cropsCount = await ScopedCrops().CountAsync(c => c.Status == null || c.Status != "Inactive");

            var totalSales = pnl.CropSalesRevenue;
            var pendingSales = await ComputeOutstandingSalesReceivablesAsync();

            var pendingPurchases = await ScopedPurchases()
                .Where(p => p.PaymentStatus != "Paid" && p.PaymentStatus != "Completed")
                .SumAsync(p => (decimal?)p.BalanceAmount) ?? 0m;

            var lowStockCount = await ScopedInventory()
                .CountAsync(i => i.Product != null && i.Product.IsActive && i.Product.ReorderLevel > 0 && i.CurrentStock <= i.Product.ReorderLevel);

            var inventoryValuation = await ScopedInventory()
                .Where(i => i.Product != null && i.Product.IsActive)
                .SumAsync(i => (decimal?)(i.CurrentStock * i.Product!.StandardCost)) ?? 0m;

            var activeLoans = await ScopedLoans()
                .Where(l => l.Status == "Active" || l.OutstandingPrincipal > 0)
                .Select(l => new { l.SanctionAmount, l.DisbursedAmount, l.OutstandingPrincipal, l.EmiAmount })
                .ToListAsync();

            var loanSummary = new
            {
                activeLoansCount = activeLoans.Count,
                totalSanctioned = Math.Round(activeLoans.Sum(l => l.SanctionAmount), 2),
                totalDisbursed = Math.Round(activeLoans.Sum(l => l.DisbursedAmount), 2),
                totalOutstanding = Math.Round(activeLoans.Sum(l => l.OutstandingPrincipal), 2),
                monthlyEmiCommitment = Math.Round(activeLoans.Sum(l => l.EmiAmount), 2)
            };

            var monthlySeries = pnl.MonthlyTrend
                .OrderBy(m => m.Year)
                .ThenBy(m => m.Month)
                .Select(m => new
                {
                    month = m.Month.ToString(),
                    monthName = new DateTime(m.Year, m.Month, 1).ToString("MMM"),
                    year = m.Year,
                    totalIncome = m.Revenue,
                    totalExpenses = m.Expenses,
                    netProfit = m.NetProfit
                })
                .ToList();

            return Ok(new
            {
                totalIncome,
                totalExpenditure,
                netProfit,
                totalFarms,
                totalFarmArea = new[] { new { totalArea = area, areaUnit = "Acres" } },
                activeCrops = cropsCount,
                totalSales,
                totalPurchases = pnl.InputPurchases,
                outstandingReceivables = pendingSales,
                outstandingPayables = pendingPurchases,
                labourCost = pnl.LabourWages,
                inputCost = pnl.InputPurchases,
                machineryCost = pnl.MachineryExpenses,
                loanInterestCost = pnl.LoanInterestPaid,
                lowStockCount,
                inventoryValuation = Math.Round(inventoryValuation, 2),
                loanSummary,
                monthlySeries
            });
        }

        // GET: api/Dashboard/crop-wise-profit
        [HttpGet("crop-wise-profit")]
        public async Task<IActionResult> GetCropWiseProfit(CancellationToken cancellationToken)
        {
            var overview = await _cropProfitability.GetAllCropsProfitabilityAsync(
                new CropProfitabilityQueryParameters { IncludeInactiveOrEmptyCrops = false },
                cancellationToken);

            if (overview.Crops.Count > 0)
            {
                var liveList = overview.Crops
                    .Take(10)
                    .Select((c, idx) => new
                    {
                        cropId = c.CropId ?? (idx + 1),
                        cropName = c.Crop,
                        totalIncome = c.TotalIncome,
                        totalExpenses = c.TotalExpenses,
                        netProfit = c.NetProfit,
                        area = c.AreaAcres,
                        roiPercent = c.Metrics.RoiPercent,
                        profitMarginPercent = c.Metrics.ProfitMarginPercent
                    })
                    .ToList();

                return Ok(liveList);
            }

            var crops = await ScopedCrops().OrderBy(c => c.Id).Take(7).ToListAsync(cancellationToken);
            var emptyList = crops.Select(c => new
            {
                cropId = c.Id,
                cropName = c.CropName,
                totalIncome = 0m,
                totalExpenses = 0m,
                netProfit = 0m,
                area = c.CultivatedArea ?? 0m,
                roiPercent = 0m,
                profitMarginPercent = 0m
            }).ToList();

            return Ok(emptyList);
        }

        // GET: api/Dashboard/monthly-income-expense
        [HttpGet("monthly-income-expense")]
        public async Task<IActionResult> GetMonthlyIncomeExpense()
        {
            var pnl = await _reportsService.GetProfitAndLossReportAsync(new ReportQueryParameters());
            var months = pnl.MonthlyTrend
                .OrderBy(m => m.Year)
                .ThenBy(m => m.Month)
                .Select(m => new
                {
                    month = m.Month.ToString(),
                    monthName = new DateTime(m.Year, m.Month, 1).ToString("MMM"),
                    year = m.Year,
                    totalIncome = m.Revenue,
                    totalExpenses = m.Expenses,
                    netProfit = m.NetProfit
                })
                .ToList();

            return Ok(months);
        }

        // GET: api/Dashboard/active-crops-details
        [HttpGet("active-crops-details")]
        public async Task<IActionResult> GetActiveCropsDetails()
        {
            var scopedFarmIds = await ScopedFarms().Select(f => f.Id).ToListAsync();
            var seasonsQuery = _farmDb.CropSeasons
                .Include(s => s.Crop)
                .Include(s => s.Farm)
                .AsNoTracking()
                .Where(s => s.Status != "Completed" && s.Status != "Cancelled");

            var scope = GetScope();
            if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
            {
                seasonsQuery = seasonsQuery.Where(s => scopedFarmIds.Contains(s.FarmId));
            }

            var seasons = await seasonsQuery
                .OrderByDescending(s => s.SowingDate)
                .Take(8)
                .ToListAsync();

            if (seasons.Count > 0)
            {
                var list = seasons.Select(s => new
                {
                    id = s.Id,
                    cropId = s.CropId,
                    cropName = s.Crop?.CropName ?? "Crop",
                    seasonName = s.SeasonName,
                    variety = s.VarietyName ?? "Standard",
                    farm = s.Farm?.FarmName ?? "Unassigned Farm",
                    area = s.AreaAcres,
                    sowingDate = s.SowingDate.ToString("yyyy-MM-dd"),
                    harvestDate = (s.ExpectedHarvestDate ?? s.SowingDate.AddDays(120)).ToString("yyyy-MM-dd"),
                    expectedYield = s.ExpectedYield ?? 0m,
                    yieldUnit = s.YieldUnit ?? s.Crop?.DefaultUnit ?? "Quintal",
                    expectedRevenue = Math.Round((s.ExpectedYield ?? 0m) * 2000m, 2),
                    status = string.IsNullOrWhiteSpace(s.Status) ? "Active" : s.Status
                }).ToList();

                return Ok(list);
            }

            // Fallback to Crop master records (real data only — no fake area/revenue)
            var farmMap = await ScopedFarms().ToDictionaryAsync(f => f.Id, f => f.FarmName);
            var crops = await ScopedCrops().OrderByDescending(c => c.Id).Take(6).ToListAsync();
            var cropList = crops.Select(c => new
            {
                id = c.Id,
                cropId = c.Id,
                cropName = c.CropName,
                seasonName = c.CropType ?? "Current",
                variety = c.CropType ?? "Standard",
                farm = c.FarmId.HasValue && farmMap.TryGetValue(c.FarmId.Value, out var fn) ? fn : "Unassigned Farm",
                area = c.CultivatedArea ?? 0m,
                sowingDate = c.PlantingDate?.ToString("yyyy-MM-dd") ?? "",
                harvestDate = c.ExpectedHarvestDate?.ToString("yyyy-MM-dd") ?? "",
                expectedYield = 0m,
                yieldUnit = c.DefaultUnit ?? "Quintal",
                expectedRevenue = 0m,
                status = c.Status ?? "Active"
            }).ToList();

            return Ok(cropList);
        }

        // GET: api/Dashboard/upcoming-payments
        [HttpGet("upcoming-payments")]
        public async Task<IActionResult> GetUpcomingPayments()
        {
            var today = DateTime.UtcNow.Date;
            var items = new List<(DateTime DueDate, object Payload)>();

            // 1. Pending purchase payables
            var pendingPurchases = await ScopedPurchases()
                .Include(p => p.Supplier)
                .Where(p => p.BalanceAmount > 0 && p.PaymentStatus != "Paid" && p.PaymentStatus != "Completed")
                .OrderBy(p => p.PurchaseDate)
                .Take(5)
                .ToListAsync();

            foreach (var p in pendingPurchases)
            {
                var due = p.PurchaseDate.AddDays(30).Date;
                items.Add((due, new
                {
                    id = $"pur-{p.Id}",
                    payee = p.Supplier?.Name ?? "Agro Supplier",
                    purpose = $"Purchase Invoice {p.PurchaseNo}",
                    category = "Input Purchase",
                    dueDate = due.ToString("yyyy-MM-dd"),
                    amount = p.BalanceAmount,
                    status = due < today ? "Overdue" : "Due Soon"
                }));
            }

            // 2. Upcoming / overdue loan installments
            var scopedLoanIds = await ScopedLoans().Select(l => l.Id).ToListAsync();
            if (scopedLoanIds.Count > 0)
            {
                var installments = await _farmDb.LoanInstallments
                    .Include(i => i.Loan)
                    .AsNoTracking()
                    .Where(i => scopedLoanIds.Contains(i.LoanId) && i.RemainingAmount > 0 && i.Status != "Paid")
                    .OrderBy(i => i.DueDate)
                    .Take(5)
                    .ToListAsync();

                foreach (var inst in installments)
                {
                    var due = inst.DueDate.Date;
                    items.Add((due, new
                    {
                        id = $"emi-{inst.Id}",
                        payee = inst.Loan?.BankLender ?? "Bank / Lender",
                        purpose = $"Loan EMI #{inst.InstallmentNumber} ({inst.Loan?.LoanNo ?? $"Loan-{inst.LoanId}"})",
                        category = "Loan EMI",
                        dueDate = due.ToString("yyyy-MM-dd"),
                        amount = inst.RemainingAmount,
                        status = due < today ? "Overdue" : "Due Soon"
                    }));
                }
            }

            // 3. Pending expenses with due dates
            var pendingExpenses = await ScopedExpenses()
                .Include(e => e.Payments)
                .Where(e => e.Status != "Cancelled" && e.Status != "Paid" && e.Status != "Completed")
                .OrderBy(e => e.DueDate ?? e.ExpenseDate)
                .Take(10)
                .ToListAsync();

            foreach (var exp in pendingExpenses)
            {
                var paidSoFar = exp.Payments?.Sum(p => p.Amount) ?? 0m;
                var bal = Math.Max(0m, exp.Amount - paidSoFar);
                if (bal <= 0m) continue;
                var due = (exp.DueDate ?? exp.ExpenseDate).Date;
                items.Add((due, new
                {
                    id = $"exp-{exp.Id}",
                    payee = string.IsNullOrWhiteSpace(exp.Supplier) ? "Vendor" : exp.Supplier,
                    purpose = string.IsNullOrWhiteSpace(exp.Description) ? exp.ExpenseCategory : exp.Description,
                    category = exp.ExpenseCategory,
                    dueDate = due.ToString("yyyy-MM-dd"),
                    amount = bal,
                    status = due < today ? "Overdue" : "Due Soon"
                }));
            }

            // 4. Pending Finance Payments
            var scope = GetScope();
            var finPayQuery = _farmDb.FinancePayments
                .AsNoTracking()
                .Where(p => !p.IsDeleted && (p.Status == "Pending" || p.Status == "Processing"));
            if (scope.IsAuthenticated && !scope.IsPlatformAdmin)
            {
                finPayQuery = !string.IsNullOrWhiteSpace(scope.TenantId)
                    ? finPayQuery.Where(p => p.TenantId == scope.TenantId)
                    : finPayQuery.Where(p => p.TenantId == null);
            }
            var pendingFinPays = await finPayQuery.OrderBy(p => p.Date).Take(5).ToListAsync();
            foreach (var fp in pendingFinPays)
            {
                var due = fp.Date.Date;
                items.Add((due, new
                {
                    id = $"fpay-{fp.Id}",
                    payee = string.IsNullOrWhiteSpace(fp.Party) ? "Payee" : fp.Party,
                    purpose = string.IsNullOrWhiteSpace(fp.Purpose) ? fp.PaymentNo : $"{fp.PaymentNo} — {fp.Purpose}",
                    category = fp.Category ?? "Finance Payment",
                    dueDate = due.ToString("yyyy-MM-dd"),
                    amount = fp.TotalAmount > 0 ? fp.TotalAmount : fp.Amount,
                    status = due < today ? "Overdue" : "Pending"
                }));
            }

            var ordered = items
                .OrderBy(x => x.DueDate)
                .Take(10)
                .Select(x => x.Payload)
                .ToList();

            return Ok(ordered);
        }

        // GET: api/Dashboard/recent-transactions
        [HttpGet("recent-transactions")]
        public async Task<IActionResult> GetRecentTransactions()
        {
            var sales = await ScopedSales()
                .OrderByDescending(s => s.SalesDate)
                .ThenByDescending(s => s.Id)
                .Take(5)
                .ToListAsync();

            var saleIds = sales.Select(s => s.Id).ToList();
            var paymentModeBySale = saleIds.Count == 0
                ? new Dictionary<int, string>()
                : (await ScopedSalesPayments()
                    .Where(p => p.SaleId.HasValue && saleIds.Contains(p.SaleId.Value))
                    .OrderByDescending(p => p.PaymentDate)
                    .ToListAsync())
                    .GroupBy(p => p.SaleId!.Value)
                    .ToDictionary(g => g.Key, g => g.First().PaymentMode);

            var expenses = await ScopedExpenses()
                .Where(e => e.Status != "Cancelled")
                .OrderByDescending(e => e.ExpenseDate)
                .ThenByDescending(e => e.Id)
                .Take(5)
                .ToListAsync();

            var combined = new List<(DateTime SortDate, object Payload)>();

            foreach (var s in sales)
            {
                var mode = paymentModeBySale.TryGetValue(s.Id, out var pm) && !string.IsNullOrWhiteSpace(pm)
                    ? pm
                    : (string.Equals(s.PaymentStatus, "Pending", StringComparison.OrdinalIgnoreCase) ? "Credit / Pending" : "Bank Transfer");
                combined.Add((s.SalesDate, new
                {
                    transactionId = s.Id,
                    voucherNo = s.SalesNo,
                    date = s.SalesDate.ToString("yyyy-MM-dd"),
                    description = $"Sale of {s.Crop} ({s.Quantity} {s.Unit})",
                    party = s.Buyer,
                    type = "Income",
                    paymentMode = mode,
                    amount = s.NetAmount
                }));
            }

            foreach (var e in expenses)
            {
                combined.Add((e.ExpenseDate, new
                {
                    transactionId = e.Id,
                    voucherNo = e.ExpenseNo,
                    date = e.ExpenseDate.ToString("yyyy-MM-dd"),
                    description = string.IsNullOrWhiteSpace(e.Description) ? e.ExpenseCategory : e.Description,
                    party = e.Supplier,
                    type = "Expense",
                    paymentMode = e.PaymentMode,
                    amount = e.Amount
                }));
            }

            return Ok(combined.OrderByDescending(x => x.SortDate).Take(10).Select(x => x.Payload).ToList());
        }

        // GET: api/Dashboard/low-stock-items
        [HttpGet("low-stock-items")]
        public async Task<IActionResult> GetLowStockItems()
        {
            var rawLowStock = await ScopedInventory()
                .Include(i => i.Product)
                    .ThenInclude(p => p!.Category)
                .Include(i => i.Product)
                    .ThenInclude(p => p!.Units)
                .Where(i => i.Product != null && i.Product.IsActive && i.Product.ReorderLevel > 0 && i.CurrentStock <= i.Product.ReorderLevel)
                .OrderByDescending(i => (i.Product!.ReorderLevel - i.CurrentStock) * i.Product.StandardCost)
                .Take(10)
                .ToListAsync();

            var lowStock = rawLowStock.Select(i =>
            {
                var deficit = Math.Max(0, i.Product!.ReorderLevel - i.CurrentStock);
                return new
                {
                    id = i.ProductId,
                    productId = i.ProductId,
                    itemName = i.Product.Name,
                    productName = i.Product.Name,
                    productCode = i.Product.Code,
                    category = i.Product.Category != null ? i.Product.Category.Name : "Farm Supplies",
                    currentStock = i.CurrentStock,
                    reorderLevel = i.Product.ReorderLevel,
                    minThreshold = i.Product.ReorderLevel,
                    deficit,
                    unit = i.Product.Units != null ? i.Product.Units.ShortCode : "Units",
                    estimatedReorderCost = Math.Round(deficit * i.Product.StandardCost, 2),
                    storageLocation = i.StorageLocation,
                    status = "Low Stock",
                    urgencyLevel = deficit > (i.Product.ReorderLevel * 0.5m) ? "high" : "warning"
                };
            }).ToList();

            return Ok(lowStock);
        }
    }
}

using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using AgriMan.Expenses.Api.Data;
using AgriMan.Unified.Api.DTOs.Crops;
using Agriman.Machinery.Api.Data;
using Agriman.Machinery.Api.Models;
using FarmManagementApi.Data;
using FarmManagementApi.Models;
using FarmManagementApi.Services.Finance;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using SalesApi.Data;
using SalesApi.Models;

namespace AgriMan.Unified.Api.Services.Crops;

public class CropProfitabilityService : ICropProfitabilityService
{
    private static readonly CultureInfo IndianCulture = new("en-IN");

    private static readonly string[] CoreExpenseOrder =
    {
        "Seeds",
        "Fertilizer",
        "Pesticides",
        "Labour",
        "Diesel",
        "Machinery",
        "Transport"
    };

    private static readonly Regex ParentheticalRegex = new(@"\s*\([^)]*\)\s*", RegexOptions.Compiled);
    private static readonly Regex NotesCropIdRegex = new(@"CropId\s*:\s*(\d+)", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly Regex NotesFarmIdRegex = new(@"FarmId\s*:\s*(\d+)", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    private readonly FarmDbContext _farmDb;
    private readonly ExpenseDbContext _expenseDb;
    private readonly SalesDbContext _salesDb;
    private readonly MachineryDbContext _machineryDb;
    private readonly IHttpContextAccessor? _httpContextAccessor;

    public CropProfitabilityService(
        FarmDbContext farmDb,
        ExpenseDbContext expenseDb,
        SalesDbContext salesDb,
        MachineryDbContext machineryDb,
        IHttpContextAccessor? httpContextAccessor = null)
    {
        _farmDb = farmDb;
        _expenseDb = expenseDb;
        _salesDb = salesDb;
        _machineryDb = machineryDb;
        _httpContextAccessor = httpContextAccessor;
    }

    public async Task<CropProfitabilityOverviewDto> GetAllCropsProfitabilityAsync(
        CropProfitabilityQueryParameters parameters,
        CancellationToken cancellationToken = default)
    {
        var (items, _) = await BuildCropProfitabilityCoreAsync(parameters, collectTransactions: false, cancellationToken);

        // Apply optional area/quantity overrides only if scoped to a single crop
        if (items.Count == 1 && (!string.IsNullOrWhiteSpace(parameters.Crop) || parameters.CropId.HasValue))
        {
            items[0] = ApplyOptionalOverrides(items[0], parameters);
        }

        var summary = BuildSummaryTotals(items);

        return new CropProfitabilityOverviewDto
        {
            GeneratedAtUtc = DateTime.UtcNow,
            Filters = new CropProfitabilityAppliedFiltersDto
            {
                Farmer = string.IsNullOrWhiteSpace(parameters.Farmer) ? null : parameters.Farmer.Trim(),
                FarmerId = parameters.FarmerId,
                Crop = string.IsNullOrWhiteSpace(parameters.Crop) ? null : parameters.Crop.Trim(),
                CropId = parameters.CropId,
                Farm = string.IsNullOrWhiteSpace(parameters.Farm) ? null : parameters.Farm.Trim(),
                FarmId = parameters.FarmId,
                Season = string.IsNullOrWhiteSpace(parameters.Season) ? null : parameters.Season.Trim(),
                SeasonId = parameters.SeasonId,
                FromDate = parameters.FromDate,
                ToDate = parameters.ToDate,
                IncludeLabourAttendance = parameters.IncludeLabourAttendance,
                IncludePurchases = parameters.IncludePurchases,
                IncludeCropActivities = parameters.IncludeCropActivities,
                IncludeMachineryExpenses = parameters.IncludeMachineryExpenses,
                IncludeInventoryStockOut = parameters.IncludeInventoryStockOut
            },
            Summary = summary,
            Crops = items
        };
    }

    public async Task<CropProfitabilityItemDto?> GetCropProfitabilityByNameAsync(
        string cropName,
        CropProfitabilityQueryParameters parameters,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(cropName))
        {
            return null;
        }

        var scoped = CloneParameters(parameters);
        scoped.Crop = cropName.Trim();
        scoped.CropId = null;

        var (items, _) = await BuildCropProfitabilityCoreAsync(scoped, collectTransactions: false, cancellationToken);
        var item = items.FirstOrDefault(c => c.Crop.Equals(scoped.Crop, StringComparison.OrdinalIgnoreCase))
            ?? items.FirstOrDefault();
        if (item == null)
        {
            return null;
        }

        return ApplyOptionalOverrides(item, scoped);
    }

    public async Task<CropProfitabilityItemDto?> GetCropProfitabilityByIdAsync(
        int cropId,
        CropProfitabilityQueryParameters parameters,
        CancellationToken cancellationToken = default)
    {
        var scoped = CloneParameters(parameters);
        scoped.CropId = cropId;
        scoped.Crop = null;

        var (items, _) = await BuildCropProfitabilityCoreAsync(scoped, collectTransactions: false, cancellationToken);
        var item = items.FirstOrDefault();
        if (item == null)
        {
            return null;
        }

        return ApplyOptionalOverrides(item, scoped);
    }

    public async Task<CropProfitabilityTransactionsResponseDto?> GetCropTransactionsByNameAsync(
        string cropName,
        CropProfitabilityQueryParameters parameters,
        string? transactionType = null,
        string? category = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(cropName))
        {
            return null;
        }

        var scoped = CloneParameters(parameters);
        scoped.Crop = cropName.Trim();
        scoped.CropId = null;

        var (items, bucketsByKey) = await BuildCropProfitabilityCoreAsync(scoped, collectTransactions: true, cancellationToken);
        var item = items.FirstOrDefault(c => c.Crop.Equals(scoped.Crop, StringComparison.OrdinalIgnoreCase))
            ?? items.FirstOrDefault();
        if (item == null)
        {
            return null;
        }

        var bucket = bucketsByKey.Values.FirstOrDefault(b =>
            (item.CropId.HasValue && b.CropId == item.CropId) ||
            b.CropName.Equals(item.Crop, StringComparison.OrdinalIgnoreCase));

        return BuildTransactionsResponse(item, bucket?.Transactions ?? new List<CropProfitabilityTransactionDto>(), transactionType, category);
    }

    public async Task<CropProfitabilityTransactionsResponseDto?> GetCropTransactionsByIdAsync(
        int cropId,
        CropProfitabilityQueryParameters parameters,
        string? transactionType = null,
        string? category = null,
        CancellationToken cancellationToken = default)
    {
        var scoped = CloneParameters(parameters);
        scoped.CropId = cropId;
        scoped.Crop = null;

        var (items, bucketsByKey) = await BuildCropProfitabilityCoreAsync(scoped, collectTransactions: true, cancellationToken);
        var item = items.FirstOrDefault();
        if (item == null)
        {
            return null;
        }

        var bucket = bucketsByKey.Values.FirstOrDefault(b => b.CropId == cropId)
            ?? bucketsByKey.Values.FirstOrDefault(b => b.CropName.Equals(item.Crop, StringComparison.OrdinalIgnoreCase));

        return BuildTransactionsResponse(item, bucket?.Transactions ?? new List<CropProfitabilityTransactionDto>(), transactionType, category);
    }

    private static CropProfitabilityTransactionsResponseDto BuildTransactionsResponse(
        CropProfitabilityItemDto item,
        List<CropProfitabilityTransactionDto> rawTransactions,
        string? transactionType,
        string? category)
    {
        var query = rawTransactions.AsEnumerable();
        var cleanType = string.IsNullOrWhiteSpace(transactionType) ? null : transactionType.Trim();
        var cleanCat = string.IsNullOrWhiteSpace(category) ? null : category.Trim();

        if (cleanType != null)
        {
            query = query.Where(t => t.TransactionType.Equals(cleanType, StringComparison.OrdinalIgnoreCase));
        }

        if (cleanCat != null)
        {
            query = query.Where(t => t.Category.Equals(cleanCat, StringComparison.OrdinalIgnoreCase));
        }

        var list = query
            .OrderByDescending(t => t.Date)
            .ThenByDescending(t => t.Amount)
            .ToList();

        var totalInc = Math.Round(list.Where(t => t.TransactionType == "Income").Sum(t => t.Amount), 2);
        var totalExp = Math.Round(list.Where(t => t.TransactionType == "Expense").Sum(t => t.Amount), 2);
        var net = Math.Round(totalInc - totalExp, 2);

        return new CropProfitabilityTransactionsResponseDto
        {
            CropId = item.CropId,
            Crop = item.Crop,
            FilterType = cleanType,
            FilterCategory = cleanCat,
            TotalCount = list.Count,
            TotalIncome = totalInc,
            TotalExpenses = totalExp,
            NetAmount = net,
            FormattedTotalIncome = FormatInr(totalInc),
            FormattedTotalExpenses = FormatInr(totalExp),
            FormattedNetAmount = FormatInr(net),
            Transactions = list
        };
    }

    private static CropProfitabilityQueryParameters CloneParameters(CropProfitabilityQueryParameters p) => new()
    {
        Farmer = p.Farmer,
        FarmerId = p.FarmerId,
        Crop = p.Crop,
        CropId = p.CropId,
        Farm = p.Farm,
        FarmId = p.FarmId,
        Season = p.Season,
        SeasonId = p.SeasonId,
        FromDate = p.FromDate,
        ToDate = p.ToDate,
        IncludeLabourAttendance = p.IncludeLabourAttendance,
        IncludePurchases = p.IncludePurchases,
        IncludeCropActivities = p.IncludeCropActivities,
        IncludeMachineryExpenses = p.IncludeMachineryExpenses,
        IncludeInventoryStockOut = p.IncludeInventoryStockOut,
        IncludeZeroCategories = p.IncludeZeroCategories,
        IncludeInactiveOrEmptyCrops = p.IncludeInactiveOrEmptyCrops,
        AreaAcres = p.AreaAcres,
        TotalQuantityKg = p.TotalQuantityKg
    };

    public CropProfitabilityItemDto CalculateScenario(CropProfitabilityCalculationRequest request)
    {
        var cropName = request.Crop.Trim();
        var area = Math.Round(Math.Max(0m, request.AreaAcres), 2);
        var quantityKg = Math.Round(Math.Max(0m, request.QuantityKg), 2);
        var cropSales = Math.Round(Math.Max(0m, request.CropSales), 2);
        var otherIncome = Math.Round(Math.Max(0m, request.OtherIncome), 2);

        var incomeBreakdown = new List<CropFinancialLineItemDto>();
        if (cropSales > 0m)
        {
            incomeBreakdown.Add(CreateLineItem("Crop Sales", cropSales, 1));
        }
        if (otherIncome > 0m)
        {
            incomeBreakdown.Add(CreateLineItem("Other Income", otherIncome, 1));
        }

        var totalIncome = Math.Round(cropSales + otherIncome, 2);

        var expenseDict = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
        {
            ["Seeds"] = Math.Round(request.Seeds, 2),
            ["Fertilizer"] = Math.Round(request.Fertilizer, 2),
            ["Pesticides"] = Math.Round(request.Pesticides, 2),
            ["Labour"] = Math.Round(request.Labour, 2),
            ["Diesel"] = Math.Round(request.Diesel, 2),
            ["Machinery"] = Math.Round(request.Machinery, 2),
            ["Transport"] = Math.Round(request.Transport, 2)
        };

        decimal otherTotal = Math.Round(request.OtherExpenses, 2);
        var customRows = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        if (otherTotal > 0m)
        {
            customRows["Other"] = otherTotal;
        }

        if (request.AdditionalExpenses != null)
        {
            foreach (var extra in request.AdditionalExpenses)
            {
                if (extra == null || extra.Amount <= 0m || string.IsNullOrWhiteSpace(extra.Category))
                {
                    continue;
                }

                var normalized = NormalizeExpenseCategory(extra.Category, null);
                if (expenseDict.ContainsKey(normalized))
                {
                    expenseDict[normalized] = Math.Round(expenseDict[normalized] + extra.Amount, 2);
                }
                else
                {
                    otherTotal = Math.Round(otherTotal + extra.Amount, 2);
                    customRows[normalized] = Math.Round(customRows.GetValueOrDefault(normalized) + extra.Amount, 2);
                }
            }
        }

        var expenseBreakdown = new List<CropFinancialLineItemDto>();
        foreach (var cat in CoreExpenseOrder)
        {
            var amt = expenseDict[cat];
            expenseBreakdown.Add(CreateLineItem(cat, amt, amt > 0m ? 1 : 0));
        }

        foreach (var kv in customRows.OrderByDescending(x => x.Value))
        {
            if (kv.Value > 0m)
            {
                expenseBreakdown.Add(CreateLineItem(kv.Key, kv.Value, 1));
            }
        }

        var totalExpenses = Math.Round(
            expenseDict.Values.Sum() + otherTotal,
            2);
        var netProfit = Math.Round(totalIncome - totalExpenses, 2);

        return new CropProfitabilityItemDto
        {
            Crop = cropName,
            AreaAcres = area,
            AreaDisplay = FormatArea(area),
            CropSales = cropSales,
            GrossCropSales = cropSales,
            SalesDeductions = 0m,
            OtherIncome = otherIncome,
            TotalIncome = totalIncome,
            IncomeBreakdown = incomeBreakdown,
            ExpensesByCategory = new CropExpenseCategorySummaryDto
            {
                Seeds = expenseDict["Seeds"],
                Fertilizer = expenseDict["Fertilizer"],
                Pesticides = expenseDict["Pesticides"],
                Labour = expenseDict["Labour"],
                Diesel = expenseDict["Diesel"],
                Machinery = expenseDict["Machinery"],
                Transport = expenseDict["Transport"],
                Other = otherTotal
            },
            ExpenseBreakdown = expenseBreakdown,
            TotalExpenses = totalExpenses,
            NetProfit = netProfit,
            NetProfitFormula = "Total Income - Total Expenses",
            ProfitStatus = DetermineProfitStatus(netProfit),
            SoldQuantityKg = quantityKg,
            YieldQuantityKg = 0m,
            TotalQuantityKg = quantityKg,
            PrimarySoldQuantity = quantityKg,
            PrimarySoldUnit = quantityKg > 0m ? "kg" : null,
            Metrics = ComputeMetrics(area, quantityKg, quantityKg, cropSales, totalIncome, totalExpenses, netProfit),
            FormattedCropSales = FormatInr(cropSales),
            FormattedTotalIncome = FormatInr(totalIncome),
            FormattedTotalExpenses = FormatInr(totalExpenses),
            FormattedNetProfit = FormatInr(netProfit)
        };
    }

    public async Task<string> ExportCsvAsync(
        CropProfitabilityQueryParameters parameters,
        CancellationToken cancellationToken = default)
    {
        var overview = await GetAllCropsProfitabilityAsync(parameters, cancellationToken);
        var sb = new StringBuilder();
        sb.AppendLine("Crop,Area (Acres),Crop Sales,Other Income,Total Income,Seeds,Fertilizer,Pesticides,Labour,Diesel,Machinery,Transport,Other Expenses,Total Expenses,Net Profit,Sold Quantity (Kg),Cost / Acre,Income / Acre,Profit / Acre,Cost / Kg,Selling Price / Kg,ROI %");

        foreach (var c in overview.Crops)
        {
            sb.AppendLine(string.Join(",",
                CsvQuote(c.Crop),
                c.AreaAcres.ToString(CultureInfo.InvariantCulture),
                c.CropSales.ToString(CultureInfo.InvariantCulture),
                c.OtherIncome.ToString(CultureInfo.InvariantCulture),
                c.TotalIncome.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Seeds.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Fertilizer.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Pesticides.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Labour.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Diesel.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Machinery.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Transport.ToString(CultureInfo.InvariantCulture),
                c.ExpensesByCategory.Other.ToString(CultureInfo.InvariantCulture),
                c.TotalExpenses.ToString(CultureInfo.InvariantCulture),
                c.NetProfit.ToString(CultureInfo.InvariantCulture),
                c.SoldQuantityKg.ToString(CultureInfo.InvariantCulture),
                c.Metrics.CostPerAcre.ToString(CultureInfo.InvariantCulture),
                c.Metrics.IncomePerAcre.ToString(CultureInfo.InvariantCulture),
                c.Metrics.ProfitPerAcre.ToString(CultureInfo.InvariantCulture),
                c.Metrics.CostPerKg.ToString(CultureInfo.InvariantCulture),
                c.Metrics.SellingPricePerKg.ToString(CultureInfo.InvariantCulture),
                c.Metrics.RoiPercent.ToString(CultureInfo.InvariantCulture)
            ));
        }

        return sb.ToString();
    }

    public async Task<byte[]> ExportExcelAsync(
        CropProfitabilityQueryParameters parameters,
        CancellationToken cancellationToken = default)
    {
        var overview = await GetAllCropsProfitabilityAsync(parameters, cancellationToken);
        return CropProfitabilityExportHelper.BuildExcelWorkbook(overview);
    }

    public async Task<byte[]> ExportPdfAsync(
        CropProfitabilityQueryParameters parameters,
        CancellationToken cancellationToken = default)
    {
        var overview = await GetAllCropsProfitabilityAsync(parameters, cancellationToken);
        return CropProfitabilityExportHelper.BuildPdfReport(overview);
    }

    private async Task<(List<CropProfitabilityItemDto> Items, Dictionary<string, CropBucket> Buckets)> BuildCropProfitabilityCoreAsync(
        CropProfitabilityQueryParameters parameters,
        bool collectTransactions,
        CancellationToken cancellationToken)
    {
        var emptyResult = (new List<CropProfitabilityItemDto>(), new Dictionary<string, CropBucket>(StringComparer.OrdinalIgnoreCase));
        var callerScope = FinanceScopeResolver.FromHttpContext(_httpContextAccessor);

        int? effectiveFarmerId = parameters.FarmerId;
        string? effectiveFarmerText = parameters.Farmer;
        if (callerScope.RequiresOwnerFilter)
        {
            if (callerScope.FarmerId.HasValue)
            {
                if (parameters.FarmerId.HasValue && parameters.FarmerId.Value != callerScope.FarmerId.Value)
                {
                    return emptyResult;
                }
                effectiveFarmerId = callerScope.FarmerId.Value;
                effectiveFarmerText = null;
            }
        }

        // 0. Resolve Farmer filter (FarmerId takes precedence over free-text Farmer)
        var hasFarmerFilter = effectiveFarmerId.HasValue || !string.IsNullOrWhiteSpace(effectiveFarmerText);
        HashSet<int>? farmerScopedIds = null;
        HashSet<string>? farmerScopedNames = null;
        HashSet<long>? farmerScopedFarmIds = null;
        HashSet<string>? farmerScopedFarmNames = null;

        if (hasFarmerFilter)
        {
            var farmerQuery = _farmDb.Farmers.AsNoTracking().AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                farmerQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? farmerQuery.Where(f => f.TenantId == callerScope.TenantId)
                    : farmerQuery.Where(f => f.TenantId == null);
            }
            if (effectiveFarmerId.HasValue)
            {
                var targetFarmerId = effectiveFarmerId.Value;
                farmerQuery = farmerQuery.Where(f => f.Id == targetFarmerId);
            }
            else if (!string.IsNullOrWhiteSpace(effectiveFarmerText))
            {
                var farmerTerm = effectiveFarmerText.Trim().ToLower();
                farmerQuery = farmerQuery.Where(f =>
                    f.FarmerName.ToLower().Contains(farmerTerm) ||
                    f.FarmerCode.ToLower().Contains(farmerTerm));
            }

            var matchedFarmers = await farmerQuery.ToListAsync(cancellationToken);
            if (matchedFarmers.Count == 0 && effectiveFarmerId.HasValue)
            {
                return emptyResult;
            }

            farmerScopedIds = new HashSet<int>(matchedFarmers.Select(f => f.Id));
            farmerScopedNames = new HashSet<string>(
                matchedFarmers.Select(f => f.FarmerName.Trim()).Where(n => n.Length > 0),
                StringComparer.OrdinalIgnoreCase);

            var farmerFarmsQuery = _farmDb.Farms.AsNoTracking().Where(f => farmerScopedIds.Contains(f.FarmerId));
            if (callerScope.IsAuthenticated)
            {
                farmerFarmsQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? farmerFarmsQuery.Where(f => f.TenantId == callerScope.TenantId)
                    : farmerFarmsQuery.Where(f => f.TenantId == null);
            }
            var farmerFarms = farmerScopedIds.Count > 0
                ? await farmerFarmsQuery.ToListAsync(cancellationToken)
                : new List<Farm>();

            farmerScopedFarmIds = new HashSet<long>(farmerFarms.Select(f => (long)f.Id));
            farmerScopedFarmNames = new HashSet<string>(
                farmerFarms.Select(f => f.FarmName.Trim()).Where(n => n.Length > 0),
                StringComparer.OrdinalIgnoreCase);
        }

        // Resolve Farm filter consistently (FarmId takes precedence over free-text Farm to avoid cross-farm mismatch)
        string? resolvedFarmFilter = string.IsNullOrWhiteSpace(parameters.Farm) ? null : parameters.Farm.Trim();
        bool exactFarmMatch = false;
        if (parameters.FarmId.HasValue)
        {
            var scopedFarmLookup = _farmDb.Farms.AsNoTracking().AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                scopedFarmLookup = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? scopedFarmLookup.Where(f => f.TenantId == callerScope.TenantId)
                    : scopedFarmLookup.Where(f => f.TenantId == null);
            }
            var farmEntity = await scopedFarmLookup
                .FirstOrDefaultAsync(f => f.Id == parameters.FarmId.Value, cancellationToken);
            if (farmEntity == null)
            {
                return emptyResult;
            }
            if (farmerScopedIds != null && !farmerScopedIds.Contains(farmEntity.FarmerId))
            {
                return emptyResult;
            }
            resolvedFarmFilter = farmEntity.FarmName.Trim();
            exactFarmMatch = true;
        }

        // Sequential queries on FarmDbContext (tenant-scoped)
        var masterCropsQuery = _farmDb.Crops.AsNoTracking().AsQueryable();
        var farmsQuery = _farmDb.Farms.AsNoTracking().AsQueryable();
        if (callerScope.IsAuthenticated)
        {
            if (!string.IsNullOrWhiteSpace(callerScope.TenantId))
            {
                var tid = callerScope.TenantId;
                masterCropsQuery = masterCropsQuery.Where(c => c.TenantId == null || c.TenantId == tid);
                farmsQuery = farmsQuery.Where(f => f.TenantId == tid);
            }
            else
            {
                masterCropsQuery = masterCropsQuery.Where(c => c.TenantId == null);
                farmsQuery = farmsQuery.Where(f => f.TenantId == null);
            }
            if (callerScope.RequiresOwnerFilter)
            {
                if (callerScope.UserId.HasValue && callerScope.FarmerId.HasValue)
                    farmsQuery = farmsQuery.Where(f => f.OwnerUserId == callerScope.UserId.Value || f.FarmerId == callerScope.FarmerId.Value);
                else if (callerScope.UserId.HasValue)
                    farmsQuery = farmsQuery.Where(f => f.OwnerUserId == callerScope.UserId.Value);
                else if (callerScope.FarmerId.HasValue)
                    farmsQuery = farmsQuery.Where(f => f.FarmerId == callerScope.FarmerId.Value);
                else
                    farmsQuery = farmsQuery.Where(_ => false);
            }
        }

        var masterCrops = await masterCropsQuery.OrderBy(c => c.Id).ToListAsync(cancellationToken);
        var farmsLookup = await farmsQuery.ToDictionaryAsync(f => (long)f.Id, f => f.FarmName.Trim(), cancellationToken);

        var seasonsQuery = _farmDb.CropSeasons
            .Include(s => s.Crop)
            .Include(s => s.Farm)
            .AsNoTracking()
            .Where(s => s.Status != "Cancelled" && s.Status != "Canceled")
            .AsQueryable();

        if (callerScope.IsAuthenticated)
        {
            seasonsQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                ? seasonsQuery.Where(s => s.Farm != null && s.Farm.TenantId == callerScope.TenantId)
                : seasonsQuery.Where(s => s.Farm != null && s.Farm.TenantId == null);
            if (callerScope.RequiresOwnerFilter)
            {
                if (callerScope.UserId.HasValue && callerScope.FarmerId.HasValue)
                    seasonsQuery = seasonsQuery.Where(s => s.Farm != null && (s.Farm.OwnerUserId == callerScope.UserId.Value || s.Farm.FarmerId == callerScope.FarmerId.Value));
                else if (callerScope.UserId.HasValue)
                    seasonsQuery = seasonsQuery.Where(s => s.Farm != null && s.Farm.OwnerUserId == callerScope.UserId.Value);
                else if (callerScope.FarmerId.HasValue)
                    seasonsQuery = seasonsQuery.Where(s => s.Farm != null && s.Farm.FarmerId == callerScope.FarmerId.Value);
                else
                    seasonsQuery = seasonsQuery.Where(_ => false);
            }
        }

        if (farmerScopedIds != null)
        {
            seasonsQuery = seasonsQuery.Where(s =>
                s.Farm != null && farmerScopedIds.Contains(s.Farm.FarmerId));
        }

        if (parameters.FarmId.HasValue)
        {
            seasonsQuery = seasonsQuery.Where(s => s.FarmId == parameters.FarmId.Value);
        }
        else if (resolvedFarmFilter != null)
        {
            var farmTerm = resolvedFarmFilter.ToLower();
            seasonsQuery = seasonsQuery.Where(s => s.Farm != null && s.Farm.FarmName.ToLower().Contains(farmTerm));
        }

        if (parameters.SeasonId.HasValue)
        {
            seasonsQuery = seasonsQuery.Where(s => s.Id == parameters.SeasonId.Value);
        }
        else if (!string.IsNullOrWhiteSpace(parameters.Season))
        {
            var seasonTerm = parameters.Season.Trim().ToLower();
            seasonsQuery = seasonsQuery.Where(s => s.SeasonName.ToLower().Contains(seasonTerm));
        }

        var seasons = await seasonsQuery.ToListAsync(cancellationToken);

        var hasSeasonFilter = parameters.SeasonId.HasValue || !string.IsNullOrWhiteSpace(parameters.Season);
        var fromDate = parameters.FromDate?.Date;
        var toDate = parameters.ToDate?.Date.AddDays(1).AddTicks(-1);

        // When filtering by date range without an explicit season filter, only include seasons overlapping the requested window
        if (!hasSeasonFilter && (fromDate.HasValue || toDate.HasValue))
        {
            seasons = seasons.Where(s =>
            {
                var seasonStart = s.SowingDate.Date;
                var seasonEnd = (s.ActualHarvestDate ?? s.ExpectedHarvestDate ?? s.SowingDate.AddDays(s.Crop?.DurationDays ?? 120)).Date.AddDays(30);
                if (fromDate.HasValue && seasonEnd < fromDate.Value.Date) return false;
                if (toDate.HasValue && seasonStart > toDate.Value.Date) return false;
                return true;
            }).ToList();
        }

        if (hasSeasonFilter && seasons.Count == 0 && !parameters.IncludeCropActivities)
        {
            return emptyResult;
        }

        // When filtering by Season without explicit date bounds, scope transactions to the matched season window (+30-day post-harvest sale buffer)
        if (hasSeasonFilter && seasons.Count > 0)
        {
            if (!fromDate.HasValue)
            {
                fromDate = seasons.Min(s => s.SowingDate).Date;
            }
            if (!toDate.HasValue)
            {
                var maxEnd = seasons.Max(s => s.ActualHarvestDate ?? s.ExpectedHarvestDate ?? DateTime.UtcNow).Date.AddDays(30);
                toDate = maxEnd.AddDays(1).AddTicks(-1);
            }
        }

        // When filtering by Season/SeasonId without an explicit Farm filter, scope transactions to the matched season's farm(s)
        HashSet<string>? seasonScopedFarms = null;
        HashSet<long>? seasonScopedFarmIds = null;
        if (hasSeasonFilter && resolvedFarmFilter == null && !parameters.FarmId.HasValue && seasons.Count > 0)
        {
            var matchedFarmNames = seasons
                .Select(s => s.Farm?.FarmName?.Trim())
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .Select(n => n!)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (matchedFarmNames.Count > 0)
            {
                seasonScopedFarms = new HashSet<string>(matchedFarmNames, StringComparer.OrdinalIgnoreCase);
                seasonScopedFarmIds = new HashSet<long>(seasons.Select(s => (long)s.FarmId));
            }
        }

        bool MatchesFarmerScope(int? recordFarmerId, string? recordFarmerName, long? recordFarmId, string? recordFarmName)
        {
            if (!hasFarmerFilter) return true;

            if (recordFarmerId.HasValue && farmerScopedIds != null && farmerScopedIds.Contains(recordFarmerId.Value))
                return true;

            if (!string.IsNullOrWhiteSpace(recordFarmerName))
            {
                var cleanFarmer = recordFarmerName.Trim();
                if (farmerScopedNames != null && farmerScopedNames.Contains(cleanFarmer))
                    return true;
                if (!parameters.FarmerId.HasValue && !string.IsNullOrWhiteSpace(parameters.Farmer) &&
                    cleanFarmer.Contains(parameters.Farmer.Trim(), StringComparison.OrdinalIgnoreCase))
                    return true;
            }

            if (recordFarmId.HasValue && farmerScopedFarmIds != null && farmerScopedFarmIds.Contains(recordFarmId.Value))
                return true;

            if (!string.IsNullOrWhiteSpace(recordFarmName) && farmerScopedFarmNames != null &&
                farmerScopedFarmNames.Contains(recordFarmName.Trim()))
                return true;

            return false;
        }

        bool MatchesFarmScope(string? farmName)
        {
            var clean = (farmName ?? string.Empty).Trim();
            if (resolvedFarmFilter != null)
            {
                return exactFarmMatch
                    ? clean.Equals(resolvedFarmFilter, StringComparison.OrdinalIgnoreCase)
                    : clean.Contains(resolvedFarmFilter, StringComparison.OrdinalIgnoreCase);
            }
            if (seasonScopedFarms != null)
            {
                return !string.IsNullOrEmpty(clean) && seasonScopedFarms.Contains(clean);
            }
            return true;
        }

        var incomeQuery = _farmDb.IncomeTransactions
            .Include(t => t.Category)
            .Include(t => t.Items)
            .AsNoTracking()
            .Where(t => !t.IsDeleted && t.Status != "Cancelled" && t.Status != "Canceled")
            .Where(t => t.Category == null || t.Category.Name.ToLower() != "loan received")
            .AsQueryable();

        if (callerScope.IsAuthenticated)
        {
            incomeQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                ? incomeQuery.Where(t => t.TenantId == callerScope.TenantId)
                : incomeQuery.Where(t => t.TenantId == null);
            if (callerScope.RequiresOwnerFilter)
            {
                if (callerScope.UserId.HasValue && callerScope.FarmerId.HasValue)
                {
                    var u = callerScope.UserId.Value;
                    var f = callerScope.FarmerId.Value;
                    incomeQuery = incomeQuery.Where(t => t.OwnerUserId == u || t.FarmerId == f);
                }
                else if (callerScope.UserId.HasValue)
                {
                    var u = callerScope.UserId.Value;
                    incomeQuery = incomeQuery.Where(t => t.OwnerUserId == u);
                }
                else if (callerScope.FarmerId.HasValue)
                {
                    var f = callerScope.FarmerId.Value;
                    incomeQuery = incomeQuery.Where(t => t.FarmerId == f);
                }
                else
                {
                    incomeQuery = incomeQuery.Where(_ => false);
                }
            }
        }

        if (fromDate.HasValue) incomeQuery = incomeQuery.Where(t => t.IncomeDate >= fromDate.Value);
        if (toDate.HasValue) incomeQuery = incomeQuery.Where(t => t.IncomeDate <= toDate.Value);
        if (resolvedFarmFilter != null)
        {
            var farmTerm = resolvedFarmFilter.ToLower();
            incomeQuery = exactFarmMatch
                ? incomeQuery.Where(t => t.Farm.ToLower() == farmTerm)
                : incomeQuery.Where(t => t.Farm.ToLower().Contains(farmTerm));
        }

        var incomeTransactions = (await incomeQuery.ToListAsync(cancellationToken))
            .Where(t => MatchesFarmScope(t.Farm) && MatchesFarmerScope(t.FarmerId, null, null, t.Farm))
            .ToList();

        List<LabourAttendance> labourAttendances = new();
        if (parameters.IncludeLabourAttendance)
        {
            var labourQuery = _farmDb.LabourAttendances.AsNoTracking()
                .Where(l => l.AttendanceStatus != "Absent" && l.AttendanceStatus != "Not Marked")
                .AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                labourQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? labourQuery.Where(l => l.TenantId == callerScope.TenantId)
                    : labourQuery.Where(l => l.TenantId == null);
                if (callerScope.RequiresOwnerFilter)
                {
                    labourQuery = callerScope.UserId.HasValue
                        ? labourQuery.Where(l => l.OwnerUserId == callerScope.UserId.Value)
                        : labourQuery.Where(_ => false);
                }
            }
            if (fromDate.HasValue) labourQuery = labourQuery.Where(l => l.AttendanceDate >= fromDate.Value);
            if (toDate.HasValue) labourQuery = labourQuery.Where(l => l.AttendanceDate <= toDate.Value);
            if (resolvedFarmFilter != null)
            {
                var farmTerm = resolvedFarmFilter.ToLower();
                labourQuery = exactFarmMatch
                    ? labourQuery.Where(l => l.FarmName.ToLower() == farmTerm)
                    : labourQuery.Where(l => l.FarmName.ToLower().Contains(farmTerm));
            }
            labourAttendances = (await labourQuery.ToListAsync(cancellationToken))
                .Where(l => MatchesFarmScope(l.FarmName) && MatchesFarmerScope(null, null, null, l.FarmName))
                .ToList();
        }

        List<Purchase> purchases = new();
        if (parameters.IncludePurchases)
        {
            var purchaseQuery = _farmDb.Purchases
                .Include(p => p.Items)
                .AsNoTracking()
                .Where(p => p.CropId.HasValue && p.PaymentStatus != "Cancelled" && p.PaymentStatus != "Canceled")
                .AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                purchaseQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? purchaseQuery.Where(p => p.TenantId == callerScope.TenantId)
                    : purchaseQuery.Where(p => p.TenantId == null);
                if (callerScope.RequiresOwnerFilter)
                {
                    if (callerScope.UserId.HasValue && callerScope.FarmerId.HasValue)
                        purchaseQuery = purchaseQuery.Where(p => p.OwnerUserId == callerScope.UserId.Value || p.FarmerId == callerScope.FarmerId.Value);
                    else if (callerScope.UserId.HasValue)
                        purchaseQuery = purchaseQuery.Where(p => p.OwnerUserId == callerScope.UserId.Value);
                    else if (callerScope.FarmerId.HasValue)
                        purchaseQuery = purchaseQuery.Where(p => p.FarmerId == callerScope.FarmerId.Value);
                    else
                        purchaseQuery = purchaseQuery.Where(_ => false);
                }
            }
            if (fromDate.HasValue) purchaseQuery = purchaseQuery.Where(p => p.PurchaseDate >= fromDate.Value);
            if (toDate.HasValue) purchaseQuery = purchaseQuery.Where(p => p.PurchaseDate <= toDate.Value);
            if (parameters.FarmId.HasValue)
            {
                long fid = parameters.FarmId.Value;
                purchaseQuery = purchaseQuery.Where(p => p.FarmId == fid);
            }
            purchases = (await purchaseQuery.ToListAsync(cancellationToken))
                .Where(p =>
                {
                    var fn = p.FarmId.HasValue && farmsLookup.TryGetValue(p.FarmId.Value, out var name) ? name : null;
                    if (!MatchesFarmerScope(null, null, p.FarmId, fn)) return false;
                    if (parameters.FarmId.HasValue) return p.FarmId == parameters.FarmId.Value;
                    if (resolvedFarmFilter != null) return MatchesFarmScope(fn);
                    if (seasonScopedFarmIds != null) return p.FarmId.HasValue && seasonScopedFarmIds.Contains(p.FarmId.Value);
                    return true;
                })
                .ToList();
        }

        List<CropActivity> cropActivities = new();
        if (parameters.IncludeCropActivities)
        {
            var actQuery = _farmDb.CropActivities
                .AsNoTracking()
                .Where(a => a.Status != "Cancelled" && a.Status != "Canceled")
                .AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                actQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? actQuery.Where(a => a.TenantId == callerScope.TenantId)
                    : actQuery.Where(a => a.TenantId == null);
                if (callerScope.RequiresOwnerFilter)
                {
                    actQuery = callerScope.UserId.HasValue
                        ? actQuery.Where(a => a.OwnerUserId == callerScope.UserId.Value)
                        : actQuery.Where(_ => false);
                }
            }
            if (fromDate.HasValue) actQuery = actQuery.Where(a => a.ActivityDate >= fromDate.Value);
            if (toDate.HasValue) actQuery = actQuery.Where(a => a.ActivityDate <= toDate.Value);
            if (parameters.FarmId.HasValue)
            {
                var farmTerm = resolvedFarmFilter!.ToLower();
                actQuery = actQuery.Where(a => a.FarmId == parameters.FarmId.Value || a.Farm.ToLower() == farmTerm);
            }
            else if (resolvedFarmFilter != null)
            {
                var farmTerm = resolvedFarmFilter.ToLower();
                actQuery = actQuery.Where(a => a.Farm.ToLower().Contains(farmTerm));
            }
            if (parameters.SeasonId.HasValue)
            {
                actQuery = actQuery.Where(a => a.SeasonId == parameters.SeasonId.Value);
            }
            else if (!string.IsNullOrWhiteSpace(parameters.Season))
            {
                var seasonTerm = parameters.Season.Trim().ToLower();
                actQuery = actQuery.Where(a => a.Season.ToLower().Contains(seasonTerm));
            }
            cropActivities = (await actQuery.ToListAsync(cancellationToken))
                .Where(a => MatchesFarmScope(a.Farm) && MatchesFarmerScope(null, null, a.FarmId, a.Farm))
                .ToList();
        }

        // Inventory Stock Out (opt-in to prevent double counting with Purchases)
        List<InventoryTransaction> inventoryStockOuts = new();
        if (parameters.IncludeInventoryStockOut)
        {
            var invQuery = _farmDb.InventoryTransactions
                .Include(t => t.Product)
                    .ThenInclude(p => p!.Category)
                .AsNoTracking()
                .Where(t => t.TransactionType == "StockOut")
                .AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                invQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? invQuery.Where(t => t.TenantId == callerScope.TenantId)
                    : invQuery.Where(t => t.TenantId == null);
            }
            if (fromDate.HasValue) invQuery = invQuery.Where(t => t.TransactionDate >= fromDate.Value);
            if (toDate.HasValue) invQuery = invQuery.Where(t => t.TransactionDate <= toDate.Value);

            inventoryStockOuts = (await invQuery.ToListAsync(cancellationToken))
                .Where(t =>
                {
                    var cropId = ResolveInventoryCropId(t);
                    if (!cropId.HasValue) return false;
                    var farmId = ResolveInventoryFarmId(t);
                    var fn = farmId.HasValue && farmsLookup.TryGetValue(farmId.Value, out var name) ? name : null;
                    if (!MatchesFarmerScope(null, null, farmId, fn)) return false;
                    if (parameters.FarmId.HasValue) return farmId == parameters.FarmId.Value;
                    if (resolvedFarmFilter != null) return MatchesFarmScope(fn);
                    if (seasonScopedFarmIds != null) return farmId.HasValue && seasonScopedFarmIds.Contains(farmId.Value);
                    return true;
                })
                .ToList();
        }

        // Sequential queries on SalesDbContext
        var salesQuery = _salesDb.Sales
            .AsNoTracking()
            .Where(s => s.PaymentStatus != "Cancelled" && s.PaymentStatus != "Canceled")
            .AsQueryable();
        if (callerScope.IsAuthenticated)
        {
            salesQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                ? salesQuery.Where(s => s.TenantId == callerScope.TenantId)
                : salesQuery.Where(s => s.TenantId == null);
            if (callerScope.RequiresOwnerFilter)
            {
                if (callerScope.UserId.HasValue)
                {
                    var u = callerScope.UserId.Value;
                    salesQuery = salesQuery.Where(s => s.OwnerUserId == u);
                }
                else
                {
                    salesQuery = salesQuery.Where(_ => false);
                }
            }
        }
        if (fromDate.HasValue) salesQuery = salesQuery.Where(s => s.SalesDate >= fromDate.Value);
        if (toDate.HasValue) salesQuery = salesQuery.Where(s => s.SalesDate <= toDate.Value);
        if (resolvedFarmFilter != null)
        {
            var farmTerm = resolvedFarmFilter.ToLower();
            salesQuery = exactFarmMatch
                ? salesQuery.Where(s => s.Farm.ToLower() == farmTerm)
                : salesQuery.Where(s => s.Farm.ToLower().Contains(farmTerm));
        }
        var sales = (await salesQuery.ToListAsync(cancellationToken))
            .Where(s => MatchesFarmScope(s.Farm) && MatchesFarmerScope(null, null, null, s.Farm))
            .ToList();

        var saleIds = sales.Select(s => s.Id).ToList();
        var saleNos = sales.Select(s => (s.SalesNo ?? string.Empty).ToLower()).Where(n => n.Length > 0).Distinct().ToList();
        var salesItems = sales.Count > 0
            ? await _salesDb.SalesItems
                .AsNoTracking()
                .Where(i => (i.SaleId.HasValue && saleIds.Contains(i.SaleId.Value)) || saleNos.Contains(i.SalesNo.ToLower()))
                .ToListAsync(cancellationToken)
            : new List<SalesItem>();

        // Query on ExpenseDbContext (exclude soft-deleted and Cancelled expenses)
        var expenseQuery = _expenseDb.ExpenseTransactions
            .AsNoTracking()
            .Where(e => !e.IsDeleted && e.Status != "Cancelled" && e.Status != "Canceled")
            .AsQueryable();
        if (callerScope.IsAuthenticated)
        {
            expenseQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                ? expenseQuery.Where(e => e.TenantId == callerScope.TenantId)
                : expenseQuery.Where(e => e.TenantId == null);
            if (callerScope.RequiresOwnerFilter)
            {
                if (callerScope.UserId.HasValue && callerScope.FarmerId.HasValue)
                {
                    var u = callerScope.UserId.Value;
                    var f = callerScope.FarmerId.Value;
                    expenseQuery = expenseQuery.Where(e => e.OwnerUserId == u || e.FarmerId == f);
                }
                else if (callerScope.UserId.HasValue)
                {
                    var u = callerScope.UserId.Value;
                    expenseQuery = expenseQuery.Where(e => e.OwnerUserId == u);
                }
                else if (callerScope.FarmerId.HasValue)
                {
                    var f = callerScope.FarmerId.Value;
                    expenseQuery = expenseQuery.Where(e => e.FarmerId == f);
                }
                else
                {
                    expenseQuery = expenseQuery.Where(_ => false);
                }
            }
        }
        if (fromDate.HasValue) expenseQuery = expenseQuery.Where(e => e.ExpenseDate >= fromDate.Value);
        if (toDate.HasValue) expenseQuery = expenseQuery.Where(e => e.ExpenseDate <= toDate.Value);
        if (resolvedFarmFilter != null)
        {
            var farmTerm = resolvedFarmFilter.ToLower();
            expenseQuery = exactFarmMatch
                ? expenseQuery.Where(e => e.Farm.ToLower() == farmTerm)
                : expenseQuery.Where(e => e.Farm.ToLower().Contains(farmTerm));
        }
        var expenses = (await expenseQuery.ToListAsync(cancellationToken))
            .Where(e => MatchesFarmScope(e.Farm) && MatchesFarmerScope(null, e.Farmer, null, e.Farm))
            .ToList();

        // Query on MachineryDbContext (crop-tagged MachineryExpenses)
        List<MachineryExpense> machineryExpenses = new();
        if (parameters.IncludeMachineryExpenses)
        {
            var machQuery = _machineryDb.MachineryExpenses
                .AsNoTracking()
                .Where(m => m.CropId.HasValue || (m.CropName != null && m.CropName != ""))
                .AsQueryable();
            if (callerScope.IsAuthenticated)
            {
                machQuery = !string.IsNullOrWhiteSpace(callerScope.TenantId)
                    ? machQuery.Where(m => m.TenantId == callerScope.TenantId)
                    : machQuery.Where(m => m.TenantId == null);
                if (callerScope.RequiresOwnerFilter)
                {
                    machQuery = callerScope.UserId.HasValue
                        ? machQuery.Where(m => m.OwnerUserId == callerScope.UserId.Value)
                        : machQuery.Where(_ => false);
                }
            }
            if (fromDate.HasValue) machQuery = machQuery.Where(m => m.Date >= fromDate.Value);
            if (toDate.HasValue) machQuery = machQuery.Where(m => m.Date <= toDate.Value);

            machineryExpenses = (await machQuery.ToListAsync(cancellationToken))
                .Where(m =>
                {
                    var resolvedFarm = !string.IsNullOrWhiteSpace(m.FarmName)
                        ? m.FarmName.Trim()
                        : (m.FarmId.HasValue && farmsLookup.TryGetValue(m.FarmId.Value, out var fn) ? fn : null);
                    if (!MatchesFarmerScope(m.FarmerId, null, m.FarmId, resolvedFarm)) return false;
                    if (parameters.FarmId.HasValue) return m.FarmId == parameters.FarmId.Value || MatchesFarmScope(resolvedFarm);
                    if (resolvedFarmFilter != null) return MatchesFarmScope(resolvedFarm);
                    if (seasonScopedFarmIds != null)
                        return (m.FarmId.HasValue && seasonScopedFarmIds.Contains(m.FarmId.Value)) || MatchesFarmScope(resolvedFarm);
                    return true;
                })
                .ToList();
        }

        // Build canonical crop resolver
        var resolver = new CropBucketRegistry(masterCrops);

        // 1. Seed master crops if requested (only when no farm/season/date/crop filter hides empty master crops, or filter will run after)
        foreach (var mc in masterCrops)
        {
            resolver.GetOrCreateByMaster(mc);
        }

        var seasonMatchedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // 2. Accumulate Area, Yield & Seasons from CropSeasons
        foreach (var season in seasons)
        {
            if (string.Equals(season.Status, "Cancelled", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(season.Status, "Canceled", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var bucket = resolver.GetOrCreate(season.CropId, season.Crop?.CropName);
            if (bucket == null) continue;

            seasonMatchedKeys.Add(bucket.CanonicalKey);
            bucket.AreaAcres += Math.Max(0m, season.AreaAcres);
            if (season.ActualYield.HasValue && season.ActualYield.Value > 0m)
            {
                var yieldUnit = season.Crop?.DefaultUnit ?? "Quintals";
                bucket.YieldQuantityKg += ConvertToKg(season.ActualYield.Value, yieldUnit);
            }
            if (!string.IsNullOrWhiteSpace(season.SeasonName))
            {
                bucket.Seasons.Add(season.SeasonName.Trim());
            }
            if (!string.IsNullOrWhiteSpace(season.Farm?.FarmName))
            {
                bucket.Farms.Add(season.Farm.FarmName.Trim());
            }
        }

        // 3. Accumulate Sales (handling single-crop and multi-crop SalesItems safely)
        var itemsBySaleId = salesItems
            .Where(i => i.SaleId.HasValue)
            .GroupBy(i => i.SaleId!.Value)
            .ToDictionary(g => g.Key, g => g.ToList());
        var itemsBySaleNo = salesItems
            .GroupBy(i => (i.SalesNo ?? string.Empty).ToLowerInvariant())
            .ToDictionary(g => g.Key, g => g.ToList());

        foreach (var sale in sales)
        {
            var matchedItems = itemsBySaleId.TryGetValue(sale.Id, out var byIdList) && byIdList.Count > 0
                ? byIdList
                : (itemsBySaleNo.TryGetValue((sale.SalesNo ?? string.Empty).ToLowerInvariant(), out var byNoList)
                    ? byNoList
                    : new List<SalesItem>());

            var validItems = matchedItems.Where(i => !string.IsNullOrWhiteSpace(i.Crop)).ToList();

            var distinctItemCrops = validItems
                .Select(i => resolver.ResolveCanonicalKey(null, i.Crop))
                .Where(k => !string.IsNullOrEmpty(k))
                .Distinct()
                .ToList();

            if (validItems.Count == 0 || distinctItemCrops.Count <= 1)
            {
                // Prefer actual line-item crop over summarized header crop (e.g., "Cotton (+1 more)")
                var targetCropName = validItems.Count > 0
                    ? validItems[0].Crop
                    : sale.Crop;
                var bucket = resolver.GetOrCreate(null, targetCropName);
                if (bucket == null) continue;

                bucket.CropSales += sale.NetAmount;
                bucket.GrossCropSales += sale.GrossAmount;
                bucket.SalesDeductions += sale.Commission + sale.Transport;
                bucket.AddIncomeBucket("Crop Sales", sale.NetAmount);
                bucket.SalesCount++;
                if (!string.IsNullOrWhiteSpace(sale.Farm)) bucket.Farms.Add(sale.Farm.Trim());

                if (collectTransactions)
                {
                    bucket.Transactions.Add(new CropProfitabilityTransactionDto
                    {
                        Source = "Sales",
                        TransactionType = "Income",
                        ReferenceNo = string.IsNullOrWhiteSpace(sale.SalesNo) ? $"SALE-{sale.Id}" : sale.SalesNo,
                        Date = sale.SalesDate,
                        Category = "Crop Sales",
                        Party = sale.Buyer,
                        Farm = sale.Farm,
                        Crop = bucket.CropName,
                        Quantity = sale.Quantity > 0 ? sale.Quantity : null,
                        Unit = string.IsNullOrWhiteSpace(sale.Unit) ? null : sale.Unit,
                        Amount = Math.Round(sale.NetAmount, 2),
                        FormattedAmount = FormatInr(Math.Round(sale.NetAmount, 2)),
                        Status = sale.PaymentStatus,
                        Remarks = sale.Remarks
                    });
                }

                if (matchedItems.Count > 0)
                {
                    foreach (var item in matchedItems)
                    {
                        bucket.AddQuantity(item.Quantity, item.Unit);
                    }
                }
                else
                {
                    bucket.AddQuantity(sale.Quantity, sale.Unit);
                }
            }
            else
            {
                var totalItemAmount = validItems.Sum(i => i.Amount);
                var saleDeductions = sale.Commission + sale.Transport;
                var countedBuckets = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                foreach (var item in validItems)
                {
                    var bucket = resolver.GetOrCreate(null, item.Crop);
                    if (bucket == null) continue;

                    var ratio = totalItemAmount > 0m
                        ? item.Amount / totalItemAmount
                        : 1m / validItems.Count;

                    var allocatedNet = Math.Round(sale.NetAmount * ratio, 2);
                    var allocatedDeduction = Math.Round(saleDeductions * ratio, 2);

                    bucket.CropSales += allocatedNet;
                    bucket.GrossCropSales += item.Amount;
                    bucket.SalesDeductions += allocatedDeduction;
                    bucket.AddIncomeBucket("Crop Sales", allocatedNet);
                    if (countedBuckets.Add(bucket.CanonicalKey))
                    {
                        bucket.SalesCount++;
                    }
                    if (!string.IsNullOrWhiteSpace(sale.Farm)) bucket.Farms.Add(sale.Farm.Trim());
                    bucket.AddQuantity(item.Quantity, item.Unit);

                    if (collectTransactions)
                    {
                        bucket.Transactions.Add(new CropProfitabilityTransactionDto
                        {
                            Source = "Sales",
                            TransactionType = "Income",
                            ReferenceNo = string.IsNullOrWhiteSpace(sale.SalesNo) ? $"SALE-{sale.Id}" : sale.SalesNo,
                            Date = sale.SalesDate,
                            Category = "Crop Sales",
                            Party = sale.Buyer,
                            Farm = sale.Farm,
                            Crop = bucket.CropName,
                            Quantity = item.Quantity > 0 ? item.Quantity : null,
                            Unit = string.IsNullOrWhiteSpace(item.Unit) ? null : item.Unit,
                            Amount = allocatedNet,
                            FormattedAmount = FormatInr(allocatedNet),
                            Status = sale.PaymentStatus,
                            Remarks = sale.Remarks
                        });
                    }
                }
            }
        }

        // 4. Accumulate IncomeTransactions
        foreach (var tx in incomeTransactions)
        {
            if (string.IsNullOrWhiteSpace(tx.Crop)) continue;
            var bucket = resolver.GetOrCreate(null, tx.Crop);
            if (bucket == null) continue;

            var categoryName = string.IsNullOrWhiteSpace(tx.Category?.Name)
                ? "Other Income"
                : tx.Category.Name.Trim();

            if (categoryName.Equals("Crop Sales", StringComparison.OrdinalIgnoreCase))
            {
                bucket.CropSales += tx.NetAmount;
                bucket.GrossCropSales += tx.GrossAmount;
                bucket.SalesDeductions += Math.Max(0m, tx.GrossAmount - tx.NetAmount);
                bucket.AddIncomeBucket("Crop Sales", tx.NetAmount);

                foreach (var item in tx.Items)
                {
                    bucket.AddQuantity(item.Quantity, item.Unit);
                }
            }
            else
            {
                bucket.OtherIncome += tx.NetAmount;
                bucket.AddIncomeBucket(categoryName, tx.NetAmount);
            }

            bucket.IncomeTransactionCount++;
            if (!string.IsNullOrWhiteSpace(tx.Farm)) bucket.Farms.Add(tx.Farm.Trim());

            if (collectTransactions)
            {
                bucket.Transactions.Add(new CropProfitabilityTransactionDto
                {
                    Source = "Income",
                    TransactionType = "Income",
                    ReferenceNo = string.IsNullOrWhiteSpace(tx.IncomeNo) ? $"INC-{tx.Id}" : tx.IncomeNo,
                    Date = tx.IncomeDate,
                    Category = categoryName.Equals("Crop Sales", StringComparison.OrdinalIgnoreCase) ? "Crop Sales" : categoryName,
                    Party = tx.Buyer,
                    Farm = tx.Farm,
                    Crop = bucket.CropName,
                    Amount = Math.Round(tx.NetAmount, 2),
                    FormattedAmount = FormatInr(Math.Round(tx.NetAmount, 2)),
                    Status = tx.Status,
                    Remarks = tx.Remarks
                });
            }
        }

        // 5. Accumulate ExpenseTransactions
        foreach (var exp in expenses)
        {
            if (string.IsNullOrWhiteSpace(exp.Crop)) continue;
            var bucket = resolver.GetOrCreate(null, exp.Crop);
            if (bucket == null) continue;

            var normalizedCat = NormalizeExpenseCategory(exp.ExpenseCategory, exp.Description);
            bucket.AddExpenseBucket(normalizedCat, exp.Amount);
            bucket.ExpenseTransactionCount++;
            if (!string.IsNullOrWhiteSpace(exp.Farm)) bucket.Farms.Add(exp.Farm.Trim());

            if (collectTransactions)
            {
                bucket.Transactions.Add(new CropProfitabilityTransactionDto
                {
                    Source = "Expense",
                    TransactionType = "Expense",
                    ReferenceNo = string.IsNullOrWhiteSpace(exp.ExpenseNo) ? $"EXP-{exp.Id}" : exp.ExpenseNo,
                    Date = exp.ExpenseDate,
                    Category = normalizedCat,
                    Party = exp.Supplier,
                    Farm = exp.Farm,
                    Crop = bucket.CropName,
                    Amount = Math.Round(exp.Amount, 2),
                    FormattedAmount = FormatInr(Math.Round(exp.Amount, 2)),
                    Status = exp.Status,
                    Remarks = string.IsNullOrWhiteSpace(exp.Description) ? exp.Remarks : exp.Description
                });
            }
        }

        // 5b. Accumulate crop-tagged Purchases (Module 9)
        foreach (var pur in purchases)
        {
            if (!pur.CropId.HasValue || pur.TotalAmount <= 0m) continue;
            var bucket = resolver.GetOrCreate((int)pur.CropId.Value, null);
            if (bucket == null) continue;

            var purFarmName = pur.FarmId.HasValue && farmsLookup.TryGetValue(pur.FarmId.Value, out var purFarm)
                ? purFarm
                : null;

            if (pur.Items != null && pur.Items.Count > 0)
            {
                var itemTotal = pur.Items.Sum(i => Math.Max(0m, i.Total));
                foreach (var item in pur.Items)
                {
                    var ratio = itemTotal > 0m ? Math.Max(0m, item.Total) / itemTotal : 1m / pur.Items.Count;
                    var alloc = Math.Round(pur.TotalAmount * ratio, 2);
                    if (alloc <= 0m) continue;
                    var normalizedCat = NormalizeExpenseCategory(item.ProductName, pur.Notes);
                    bucket.AddExpenseBucket(normalizedCat, alloc);

                    if (collectTransactions)
                    {
                        bucket.Transactions.Add(new CropProfitabilityTransactionDto
                        {
                            Source = "Purchase",
                            TransactionType = "Expense",
                            ReferenceNo = string.IsNullOrWhiteSpace(pur.PurchaseNo) ? $"PUR-{pur.Id}" : pur.PurchaseNo,
                            Date = pur.PurchaseDate,
                            Category = normalizedCat,
                            Party = item.ProductName,
                            Farm = purFarmName,
                            Crop = bucket.CropName,
                            Quantity = item.Quantity > 0 ? item.Quantity : null,
                            Amount = alloc,
                            FormattedAmount = FormatInr(alloc),
                            Status = pur.PaymentStatus,
                            Remarks = pur.Notes
                        });
                    }
                }
            }
            else
            {
                var normalizedCat = NormalizeExpenseCategory(pur.Notes, null);
                bucket.AddExpenseBucket(normalizedCat, pur.TotalAmount);

                if (collectTransactions)
                {
                    bucket.Transactions.Add(new CropProfitabilityTransactionDto
                    {
                        Source = "Purchase",
                        TransactionType = "Expense",
                        ReferenceNo = string.IsNullOrWhiteSpace(pur.PurchaseNo) ? $"PUR-{pur.Id}" : pur.PurchaseNo,
                        Date = pur.PurchaseDate,
                        Category = normalizedCat,
                        Farm = purFarmName,
                        Crop = bucket.CropName,
                        Amount = Math.Round(pur.TotalAmount, 2),
                        FormattedAmount = FormatInr(Math.Round(pur.TotalAmount, 2)),
                        Status = pur.PaymentStatus,
                        Remarks = pur.Notes
                    });
                }
            }

            bucket.PurchaseCount++;
            if (!string.IsNullOrWhiteSpace(purFarmName))
            {
                bucket.Farms.Add(purFarmName);
            }
        }

        // 5c. Accumulate crop-tagged MachineryExpenses (Module 13)
        foreach (var mach in machineryExpenses)
        {
            if (mach.Amount <= 0m) continue;
            var bucket = resolver.GetOrCreate(mach.CropId, mach.CropName);
            if (bucket == null) continue;

            var normalizedCat = NormalizeMachineryExpenseCategory(mach.ExpenseType, mach.Remarks);
            bucket.AddExpenseBucket(normalizedCat, mach.Amount);
            bucket.MachineryExpenseCount++;

            var machFarm = !string.IsNullOrWhiteSpace(mach.FarmName)
                ? mach.FarmName.Trim()
                : (mach.FarmId.HasValue && farmsLookup.TryGetValue(mach.FarmId.Value, out var mfn) ? mfn : null);
            if (!string.IsNullOrWhiteSpace(machFarm))
            {
                bucket.Farms.Add(machFarm);
            }

            if (collectTransactions)
            {
                bucket.Transactions.Add(new CropProfitabilityTransactionDto
                {
                    Source = "Machinery",
                    TransactionType = "Expense",
                    ReferenceNo = $"MACH-{mach.Id}",
                    Date = mach.Date,
                    Category = normalizedCat,
                    Party = string.IsNullOrWhiteSpace(mach.Operator) ? mach.MachineName : $"{mach.MachineName} ({mach.Operator})",
                    Farm = machFarm,
                    Crop = bucket.CropName,
                    Amount = Math.Round(mach.Amount, 2),
                    FormattedAmount = FormatInr(Math.Round(mach.Amount, 2)),
                    Status = "Paid",
                    Remarks = string.IsNullOrWhiteSpace(mach.Remarks) ? mach.ExpenseType : $"{mach.ExpenseType} — {mach.Remarks}"
                });
            }
        }

        // 5d. Accumulate crop-tagged Inventory StockOut field usage (Module 12, opt-in)
        foreach (var inv in inventoryStockOuts)
        {
            var cropId = ResolveInventoryCropId(inv);
            if (!cropId.HasValue) continue;

            var qty = Math.Abs(inv.Quantity);
            var unitPrice = inv.UnitPrice > 0m ? inv.UnitPrice : (inv.Product?.StandardCost ?? 0m);
            var amount = Math.Round(qty * unitPrice, 2);
            if (amount <= 0m) continue;

            var bucket = resolver.GetOrCreate(cropId.Value, null);
            if (bucket == null) continue;

            var normalizedCat = NormalizeExpenseCategory(inv.Product?.Category?.Name, inv.Product?.Name);
            bucket.AddExpenseBucket(normalizedCat, amount);
            bucket.InventoryStockOutCount++;

            var invFarmId = ResolveInventoryFarmId(inv);
            var invFarm = invFarmId.HasValue && farmsLookup.TryGetValue(invFarmId.Value, out var ifn) ? ifn : null;
            if (!string.IsNullOrWhiteSpace(invFarm))
            {
                bucket.Farms.Add(invFarm);
            }

            if (collectTransactions)
            {
                bucket.Transactions.Add(new CropProfitabilityTransactionDto
                {
                    Source = "InventoryStockOut",
                    TransactionType = "Expense",
                    ReferenceNo = string.IsNullOrWhiteSpace(inv.ReferenceNumber) ? $"SOUT-{inv.Id}" : inv.ReferenceNumber,
                    Date = inv.TransactionDate,
                    Category = normalizedCat,
                    Party = inv.Product?.Name,
                    Farm = invFarm,
                    Crop = bucket.CropName,
                    Quantity = qty,
                    Amount = amount,
                    FormattedAmount = FormatInr(amount),
                    Status = "Issued",
                    Remarks = inv.Notes
                });
            }
        }

        // 6. Accumulate LabourAttendances (fallback per crop when no direct Labour expense was recorded, preventing double counting)
        var cropsWithDirectLabourExpense = new HashSet<string>(
            resolver.Buckets.Where(b => b.GetExpense("Labour") > 0m).Select(b => b.CanonicalKey),
            StringComparer.OrdinalIgnoreCase);

        foreach (var lab in labourAttendances)
        {
            if (string.IsNullOrWhiteSpace(lab.CropName)) continue;
            var amount = lab.Amount > 0m ? lab.Amount : lab.CalculatedAmount;
            if (amount <= 0m) continue;

            var bucket = resolver.GetOrCreate(null, lab.CropName);
            if (bucket == null) continue;
            if (cropsWithDirectLabourExpense.Contains(bucket.CanonicalKey)) continue;

            bucket.AddExpenseBucket("Labour", amount);
            bucket.LabourAttendanceCount++;
            if (!string.IsNullOrWhiteSpace(lab.FarmName)) bucket.Farms.Add(lab.FarmName.Trim());

            if (collectTransactions)
            {
                bucket.Transactions.Add(new CropProfitabilityTransactionDto
                {
                    Source = "LabourAttendance",
                    TransactionType = "Expense",
                    ReferenceNo = string.IsNullOrWhiteSpace(lab.AttendanceCode) ? $"LAB-{lab.Id}" : lab.AttendanceCode,
                    Date = lab.AttendanceDate,
                    Category = "Labour",
                    Party = string.IsNullOrWhiteSpace(lab.WorkType) ? $"Labour #{lab.LabourId}" : lab.WorkType,
                    Farm = lab.FarmName,
                    Crop = bucket.CropName,
                    Quantity = lab.UnitsWorked > 0 ? lab.UnitsWorked : null,
                    Unit = string.IsNullOrWhiteSpace(lab.WorkBasis) ? "Days" : lab.WorkBasis,
                    Amount = Math.Round(amount, 2),
                    FormattedAmount = FormatInr(Math.Round(amount, 2)),
                    Status = "Recorded",
                    Remarks = lab.Notes
                });
            }
        }

        // 7. Accumulate CropActivities (opt-in)
        foreach (var act in cropActivities)
        {
            if (act.TotalCost <= 0m) continue;
            if (!act.CropId.HasValue && string.IsNullOrWhiteSpace(act.Crop)) continue;

            var bucket = resolver.GetOrCreate(act.CropId, act.Crop);
            if (bucket == null) continue;

            seasonMatchedKeys.Add(bucket.CanonicalKey);
            var cat = NormalizeActivityCostCategory(act.ActivityType);
            bucket.AddExpenseBucket(cat, act.TotalCost);
            bucket.CropActivityCount++;
            if (!string.IsNullOrWhiteSpace(act.Farm)) bucket.Farms.Add(act.Farm.Trim());
            if (!string.IsNullOrWhiteSpace(act.Season)) bucket.Seasons.Add(act.Season.Trim());

            if (collectTransactions)
            {
                bucket.Transactions.Add(new CropProfitabilityTransactionDto
                {
                    Source = "CropActivity",
                    TransactionType = "Expense",
                    ReferenceNo = string.IsNullOrWhiteSpace(act.ActivityCode) ? $"ACT-{act.Id}" : act.ActivityCode,
                    Date = act.ActivityDate,
                    Category = cat,
                    Party = act.ActivityType,
                    Farm = act.Farm,
                    Crop = bucket.CropName,
                    Amount = Math.Round(act.TotalCost, 2),
                    FormattedAmount = FormatInr(Math.Round(act.TotalCost, 2)),
                    Status = act.Status,
                    Remarks = act.Notes
                });
            }
        }

        // Filter buckets by CropId / Crop / Empty preference
        var allBuckets = resolver.Buckets.AsEnumerable();

        if (hasSeasonFilter)
        {
            allBuckets = allBuckets.Where(b => seasonMatchedKeys.Contains(b.CanonicalKey));
        }

        if (parameters.CropId.HasValue)
        {
            allBuckets = allBuckets.Where(b => b.CropId == parameters.CropId.Value);
        }
        else if (!string.IsNullOrWhiteSpace(parameters.Crop))
        {
            var requestedRaw = parameters.Crop.Trim();
            var resolvedKey = resolver.ResolveCanonicalKey(null, requestedRaw);
            var requestedLower = requestedRaw.ToLowerInvariant();
            var requestedBase = StripParenthetical(requestedLower);

            allBuckets = allBuckets.Where(b =>
                b.CanonicalKey == resolvedKey ||
                b.CropName.Equals(requestedRaw, StringComparison.OrdinalIgnoreCase) ||
                StripParenthetical(b.CropName.ToLowerInvariant()) == requestedBase);
        }

        if (!parameters.IncludeInactiveOrEmptyCrops && !parameters.CropId.HasValue && string.IsNullOrWhiteSpace(parameters.Crop))
        {
            allBuckets = allBuckets.Where(b => b.HasAnyActivity);
        }

        // When filtering by Farmer, Farm, or Season, exclude master crops that had zero records in that scope
        if (hasFarmerFilter || resolvedFarmFilter != null || parameters.FarmId.HasValue || !string.IsNullOrWhiteSpace(parameters.Season) || parameters.SeasonId.HasValue)
        {
            allBuckets = allBuckets.Where(b => b.HasAnyActivity);
        }

        var filteredBuckets = allBuckets.ToList();
        var mappedItems = filteredBuckets
            .Select(b => MapToDto(b, parameters.IncludeZeroCategories))
            .OrderByDescending(c => c.TotalIncome > 0m || c.TotalExpenses > 0m)
            .ThenByDescending(c => c.NetProfit)
            .ThenBy(c => c.Crop)
            .ToList();

        var bucketDict = filteredBuckets.ToDictionary(b => b.CanonicalKey, b => b, StringComparer.OrdinalIgnoreCase);
        return (mappedItems, bucketDict);
    }

    private static CropProfitabilityItemDto MapToDto(CropBucket b, bool includeZeroCategories)
    {
        var cropSales = Math.Round(b.CropSales, 2);
        var otherIncome = Math.Round(b.OtherIncome, 2);
        var totalIncome = Math.Round(cropSales + otherIncome, 2);

        var incomeBreakdown = b.IncomeByCategory
            .Where(kv => kv.Value.Amount > 0m)
            .OrderByDescending(kv => kv.Key.Equals("Crop Sales", StringComparison.OrdinalIgnoreCase))
            .ThenByDescending(kv => kv.Value.Amount)
            .Select(kv => CreateLineItem(kv.Key, kv.Value.Amount, kv.Value.Count))
            .ToList();

        var seeds = Math.Round(b.GetExpense("Seeds"), 2);
        var fertilizer = Math.Round(b.GetExpense("Fertilizer"), 2);
        var pesticides = Math.Round(b.GetExpense("Pesticides"), 2);
        var labour = Math.Round(b.GetExpense("Labour"), 2);
        var diesel = Math.Round(b.GetExpense("Diesel"), 2);
        var machinery = Math.Round(b.GetExpense("Machinery"), 2);
        var transport = Math.Round(b.GetExpense("Transport"), 2);

        decimal otherExpenses = 0m;
        var extraExpenseLines = new List<CropFinancialLineItemDto>();
        foreach (var kv in b.ExpensesByCategory.OrderByDescending(x => x.Value.Amount))
        {
            if (CoreExpenseOrder.Contains(kv.Key, StringComparer.OrdinalIgnoreCase))
            {
                continue;
            }
            var amt = Math.Round(kv.Value.Amount, 2);
            if (amt > 0m)
            {
                otherExpenses += amt;
                extraExpenseLines.Add(CreateLineItem(kv.Key, amt, kv.Value.Count));
            }
        }
        otherExpenses = Math.Round(otherExpenses, 2);

        var expenseBreakdown = new List<CropFinancialLineItemDto>();
        foreach (var coreCat in CoreExpenseOrder)
        {
            var entry = b.ExpensesByCategory.GetValueOrDefault(coreCat);
            var amt = Math.Round(entry.Amount, 2);
            if (includeZeroCategories || amt > 0m)
            {
                expenseBreakdown.Add(CreateLineItem(coreCat, amt, entry.Count));
            }
        }
        expenseBreakdown.AddRange(extraExpenseLines);

        var totalExpenses = Math.Round(
            seeds + fertilizer + pesticides + labour + diesel + machinery + transport + otherExpenses,
            2);

        var netProfit = Math.Round(totalIncome - totalExpenses, 2);
        var area = Math.Round(b.AreaAcres, 2);
        var soldKg = Math.Round(b.SoldQuantityKg, 2);
        var yieldKg = Math.Round(b.YieldQuantityKg, 2);
        var effectiveKg = soldKg > 0m ? soldKg : yieldKg;

        var primaryUnitEntry = b.RawQuantitiesByUnit
            .OrderByDescending(u => u.Value)
            .FirstOrDefault();

        return new CropProfitabilityItemDto
        {
            CropId = b.CropId,
            Crop = b.CropName,
            CropCode = b.CropCode,
            CropType = b.CropType,
            AreaAcres = area,
            AreaDisplay = FormatArea(area),
            CropSales = cropSales,
            GrossCropSales = Math.Round(b.GrossCropSales, 2),
            SalesDeductions = Math.Round(b.SalesDeductions, 2),
            OtherIncome = otherIncome,
            TotalIncome = totalIncome,
            IncomeBreakdown = incomeBreakdown,
            ExpensesByCategory = new CropExpenseCategorySummaryDto
            {
                Seeds = seeds,
                Fertilizer = fertilizer,
                Pesticides = pesticides,
                Labour = labour,
                Diesel = diesel,
                Machinery = machinery,
                Transport = transport,
                Other = otherExpenses
            },
            ExpenseBreakdown = expenseBreakdown,
            TotalExpenses = totalExpenses,
            NetProfit = netProfit,
            NetProfitFormula = "Total Income - Total Expenses",
            ProfitStatus = DetermineProfitStatus(netProfit),
            SoldQuantityKg = soldKg,
            YieldQuantityKg = yieldKg,
            TotalQuantityKg = effectiveKg,
            PrimarySoldQuantity = Math.Round(primaryUnitEntry.Value, 2),
            PrimarySoldUnit = string.IsNullOrWhiteSpace(primaryUnitEntry.Key) ? null : primaryUnitEntry.Key,
            Metrics = ComputeMetrics(area, effectiveKg, soldKg, cropSales, totalIncome, totalExpenses, netProfit),
            FormattedCropSales = FormatInr(cropSales),
            FormattedTotalIncome = FormatInr(totalIncome),
            FormattedTotalExpenses = FormatInr(totalExpenses),
            FormattedNetProfit = FormatInr(netProfit),
            Farms = b.Farms.OrderBy(f => f).ToList(),
            Seasons = b.Seasons.OrderBy(s => s).ToList(),
            SalesCount = b.SalesCount,
            IncomeTransactionCount = b.IncomeTransactionCount,
            ExpenseTransactionCount = b.ExpenseTransactionCount,
            PurchaseCount = b.PurchaseCount,
            LabourAttendanceCount = b.LabourAttendanceCount,
            CropActivityCount = b.CropActivityCount,
            MachineryExpenseCount = b.MachineryExpenseCount,
            InventoryStockOutCount = b.InventoryStockOutCount
        };
    }

    private static CropProfitabilityItemDto ApplyOptionalOverrides(
        CropProfitabilityItemDto item,
        CropProfitabilityQueryParameters parameters)
    {
        var effectiveArea = parameters.AreaAcres.HasValue && parameters.AreaAcres.Value > 0m
            ? Math.Round(parameters.AreaAcres.Value, 2)
            : item.AreaAcres;

        var hasQtyOverride = parameters.TotalQuantityKg.HasValue && parameters.TotalQuantityKg.Value > 0m;
        var effectiveKg = hasQtyOverride
            ? Math.Round(parameters.TotalQuantityKg!.Value, 2)
            : item.TotalQuantityKg;
        var effectiveSoldKg = hasQtyOverride
            ? effectiveKg
            : item.SoldQuantityKg;

        if (effectiveArea == item.AreaAcres && effectiveKg == item.TotalQuantityKg && effectiveSoldKg == item.SoldQuantityKg)
        {
            return item;
        }

        item.AreaAcres = effectiveArea;
        item.AreaDisplay = FormatArea(effectiveArea);
        item.TotalQuantityKg = effectiveKg;
        item.SoldQuantityKg = effectiveSoldKg;
        item.Metrics = ComputeMetrics(
            effectiveArea,
            effectiveKg,
            effectiveSoldKg,
            item.CropSales,
            item.TotalIncome,
            item.TotalExpenses,
            item.NetProfit);

        return item;
    }

    private static CropProfitabilitySummaryTotalsDto BuildSummaryTotals(List<CropProfitabilityItemDto> items)
    {
        var totalArea = Math.Round(items.Sum(c => c.AreaAcres), 2);
        var totalCropSales = Math.Round(items.Sum(c => c.CropSales), 2);
        var totalOtherIncome = Math.Round(items.Sum(c => c.OtherIncome), 2);
        var totalIncome = Math.Round(items.Sum(c => c.TotalIncome), 2);
        var totalExpenses = Math.Round(items.Sum(c => c.TotalExpenses), 2);
        var totalNetProfit = Math.Round(totalIncome - totalExpenses, 2);
        var totalSoldKg = Math.Round(items.Sum(c => c.SoldQuantityKg), 2);
        var totalKg = Math.Round(items.Sum(c => c.TotalQuantityKg), 2);

        return new CropProfitabilitySummaryTotalsDto
        {
            TotalCrops = items.Count,
            ProfitableCrops = items.Count(c => c.NetProfit > 0m),
            LossMakingCrops = items.Count(c => c.NetProfit < 0m),
            TotalAreaAcres = totalArea,
            TotalCropSales = totalCropSales,
            TotalOtherIncome = totalOtherIncome,
            TotalIncome = totalIncome,
            TotalExpenses = totalExpenses,
            TotalNetProfit = totalNetProfit,
            TotalSoldQuantityKg = totalSoldKg,
            TotalQuantityKg = totalKg,
            TotalExpensesByCategory = new CropExpenseCategorySummaryDto
            {
                Seeds = Math.Round(items.Sum(c => c.ExpensesByCategory.Seeds), 2),
                Fertilizer = Math.Round(items.Sum(c => c.ExpensesByCategory.Fertilizer), 2),
                Pesticides = Math.Round(items.Sum(c => c.ExpensesByCategory.Pesticides), 2),
                Labour = Math.Round(items.Sum(c => c.ExpensesByCategory.Labour), 2),
                Diesel = Math.Round(items.Sum(c => c.ExpensesByCategory.Diesel), 2),
                Machinery = Math.Round(items.Sum(c => c.ExpensesByCategory.Machinery), 2),
                Transport = Math.Round(items.Sum(c => c.ExpensesByCategory.Transport), 2),
                Other = Math.Round(items.Sum(c => c.ExpensesByCategory.Other), 2)
            },
            OverallMetrics = ComputeMetrics(totalArea, totalKg, totalSoldKg, totalCropSales, totalIncome, totalExpenses, totalNetProfit),
            FormattedTotalIncome = FormatInr(totalIncome),
            FormattedTotalExpenses = FormatInr(totalExpenses),
            FormattedTotalNetProfit = FormatInr(totalNetProfit)
        };
    }

    public static CropProfitabilityMetricsDto ComputeMetrics(
        decimal areaAcres,
        decimal quantityKg,
        decimal cropSales,
        decimal totalIncome,
        decimal totalExpenses,
        decimal netProfit) =>
        ComputeMetrics(areaAcres, quantityKg, quantityKg, cropSales, totalIncome, totalExpenses, netProfit);

    public static CropProfitabilityMetricsDto ComputeMetrics(
        decimal areaAcres,
        decimal costQuantityKg,
        decimal soldQuantityKg,
        decimal cropSales,
        decimal totalIncome,
        decimal totalExpenses,
        decimal netProfit)
    {
        var costPerAcre = areaAcres > 0m ? Math.Round(totalExpenses / areaAcres, 2) : 0m;
        var incomePerAcre = areaAcres > 0m ? Math.Round(totalIncome / areaAcres, 2) : 0m;
        var profitPerAcre = areaAcres > 0m ? Math.Round(netProfit / areaAcres, 2) : 0m;

        var costPerKg = costQuantityKg > 0m ? Math.Round(totalExpenses / costQuantityKg, 2) : 0m;
        var sellingPricePerKg = soldQuantityKg > 0m && cropSales > 0m
            ? Math.Round(cropSales / soldQuantityKg, 2)
            : 0m;

        var roiPercent = totalExpenses > 0m ? Math.Round((netProfit / totalExpenses) * 100m, 2) : 0m;
        var profitMarginPercent = totalIncome > 0m ? Math.Round((netProfit / totalIncome) * 100m, 2) : 0m;

        return new CropProfitabilityMetricsDto
        {
            CostPerAcre = costPerAcre,
            IncomePerAcre = incomePerAcre,
            ProfitPerAcre = profitPerAcre,
            CostPerKg = costPerKg,
            SellingPricePerKg = sellingPricePerKg,
            RoiPercent = roiPercent,
            ProfitMarginPercent = profitMarginPercent
        };
    }

    public static string NormalizeExpenseCategory(string? rawCategory, string? description)
    {
        var cat = (rawCategory ?? string.Empty).Trim();
        var lower = cat.ToLowerInvariant();
        var descLower = (description ?? string.Empty).Trim().ToLowerInvariant();

        if (lower.Contains("seed") || lower.Contains("sapling") || lower.Contains("nursery"))
            return "Seeds";

        if (lower.Contains("fertilizer") || lower.Contains("fertiliser") || lower.Contains("urea") ||
            lower.Contains("dap") || lower.Contains("potash") || lower.Contains("manure") ||
            lower.Contains("compost") || lower.Contains("nutrient"))
            return "Fertilizer";

        if (lower.Contains("pesticide") || lower.Contains("insecticide") || lower.Contains("fungicide") ||
            lower.Contains("herbicide") || lower.Contains("weedicide") || lower.Contains("crop protection") ||
            lower.Contains("chemical"))
            return "Pesticides";

        if (lower.Contains("labour") || lower.Contains("labor") || lower.Contains("wage") || lower.Contains("weeding"))
            return "Labour";

        if (lower.Contains("diesel") || lower.Contains("fuel") || lower.Contains("petrol"))
            return "Diesel";

        if (lower.Contains("machinery") || lower.Contains("machine") || lower.Contains("tractor") ||
            lower.Contains("equipment") || lower.Contains("harvester") || lower.Contains("rotavator"))
            return "Machinery";

        if (lower.Contains("transport") || lower.Contains("freight") || lower.Contains("haulage") ||
            lower.Contains("cartage") || lower.Contains("logistics"))
            return "Transport";

        if (string.IsNullOrEmpty(lower) || lower.Contains("misc") || lower == "other" || lower.StartsWith("other "))
        {
            if (descLower.Contains("transport") || descLower.Contains("freight") || descLower.Contains("haulage"))
                return "Transport";
            if (descLower.Contains("diesel") || descLower.Contains("fuel"))
                return "Diesel";
            if (descLower.Contains("seed"))
                return "Seeds";
            if (descLower.Contains("fertilizer") || descLower.Contains("fertiliser") || descLower.Contains("urea") || descLower.Contains("dap"))
                return "Fertilizer";
            if (descLower.Contains("pesticide") || descLower.Contains("spray"))
                return "Pesticides";
            if (descLower.Contains("labour") || descLower.Contains("labor") || descLower.Contains("weeding"))
                return "Labour";
            if (descLower.Contains("tractor") || descLower.Contains("machinery") || descLower.Contains("harvester"))
                return "Machinery";

            return string.IsNullOrEmpty(cat) ? "Other" : cat;
        }

        return cat;
    }

    private static string NormalizeActivityCostCategory(string? activityType)
    {
        var lower = (activityType ?? string.Empty).Trim().ToLowerInvariant();
        if (lower.Contains("sow") || lower.Contains("seed") || lower.Contains("plant"))
            return "Seeds";
        if (lower.Contains("fertil") || lower.Contains("manure") || lower.Contains("nutrient"))
            return "Fertilizer";
        if (lower.Contains("pest") || lower.Contains("spray"))
            return "Pesticides";
        if (lower.Contains("harvest") || lower.Contains("plough") || lower.Contains("land"))
            return "Machinery";
        if (lower.Contains("weed") || lower.Contains("labour") || lower.Contains("transplant"))
            return "Labour";
        return "Other";
    }

    public static string NormalizeMachineryExpenseCategory(string? expenseType, string? remarks)
    {
        var combined = $"{expenseType ?? string.Empty} {remarks ?? string.Empty}".Trim().ToLowerInvariant();
        if (combined.Contains("fuel") || combined.Contains("diesel") || combined.Contains("petrol"))
            return "Diesel";
        if (combined.Contains("transport") || combined.Contains("haulage") || combined.Contains("freight"))
            return "Transport";
        return "Machinery";
    }

    private static int? ResolveInventoryCropId(InventoryTransaction tx)
    {
        if (tx.CropId.HasValue && tx.CropId.Value > 0)
            return tx.CropId.Value;

        if (!string.IsNullOrWhiteSpace(tx.Notes))
        {
            var match = NotesCropIdRegex.Match(tx.Notes);
            if (match.Success && int.TryParse(match.Groups[1].Value, out var parsed) && parsed > 0)
                return parsed;
        }

        return null;
    }

    private static long? ResolveInventoryFarmId(InventoryTransaction tx)
    {
        if (tx.FarmId.HasValue && tx.FarmId.Value > 0)
            return tx.FarmId.Value;

        if (!string.IsNullOrWhiteSpace(tx.Notes))
        {
            var match = NotesFarmIdRegex.Match(tx.Notes);
            if (match.Success && long.TryParse(match.Groups[1].Value, out var parsed) && parsed > 0)
                return parsed;
        }

        return null;
    }

    public static decimal ConvertToKg(decimal quantity, string? unit)
    {
        if (quantity <= 0m || string.IsNullOrWhiteSpace(unit))
            return 0m;

        var u = unit.Trim().ToLowerInvariant();
        return u switch
        {
            "kg" or "kgs" or "kilogram" or "kilograms" => quantity,
            "g" or "gm" or "gms" or "gram" or "grams" => quantity / 1000m,
            "qtl" or "qtls" or "quintal" or "quintals" => quantity * 100m,
            "ton" or "tons" or "tonne" or "tonnes" or "mt" or "metric ton" or "metric tons" => quantity * 1000m,
            "bag" or "bags" => quantity * 50m,
            _ => 0m
        };
    }

    private static string StripParenthetical(string text)
    {
        return ParentheticalRegex.Replace(text, " ").Trim();
    }

    private static string DetermineProfitStatus(decimal netProfit)
    {
        if (netProfit > 0m) return "Profit";
        if (netProfit < 0m) return "Loss";
        return "Break-even";
    }

    private static string FormatArea(decimal areaAcres)
    {
        return areaAcres % 1m == 0m
            ? $"{areaAcres:0} Acres"
            : $"{areaAcres:0.##} Acres";
    }

    private static string FormatInr(decimal amount)
    {
        var isNeg = amount < 0m;
        var abs = Math.Abs(amount);
        var formatted = abs % 1m == 0m
            ? string.Format(IndianCulture, "₹{0:N0}", abs)
            : string.Format(IndianCulture, "₹{0:N2}", abs);
        return isNeg ? $"-{formatted}" : formatted;
    }

    private static CropFinancialLineItemDto CreateLineItem(string category, decimal amount, int recordCount)
    {
        var rounded = Math.Round(amount, 2);
        return new CropFinancialLineItemDto
        {
            Category = category,
            Amount = rounded,
            FormattedAmount = FormatInr(rounded),
            RecordCount = recordCount
        };
    }

    private static string CsvQuote(string? value)
    {
        var safe = (value ?? string.Empty).Replace("\"", "\"\"");
        return $"\"{safe}\"";
    }

    private sealed class CropBucket
    {
        public string CanonicalKey { get; init; } = string.Empty;
        public int? CropId { get; set; }
        public string CropName { get; set; } = string.Empty;
        public string? CropCode { get; set; }
        public string? CropType { get; set; }
        public decimal AreaAcres { get; set; }

        public decimal CropSales { get; set; }
        public decimal GrossCropSales { get; set; }
        public decimal SalesDeductions { get; set; }
        public decimal OtherIncome { get; set; }
        public decimal SoldQuantityKg { get; set; }
        public decimal YieldQuantityKg { get; set; }

        public int SalesCount { get; set; }
        public int IncomeTransactionCount { get; set; }
        public int ExpenseTransactionCount { get; set; }
        public int PurchaseCount { get; set; }
        public int LabourAttendanceCount { get; set; }
        public int CropActivityCount { get; set; }
        public int MachineryExpenseCount { get; set; }
        public int InventoryStockOutCount { get; set; }

        public HashSet<string> Farms { get; } = new(StringComparer.OrdinalIgnoreCase);
        public HashSet<string> Seasons { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, decimal> RawQuantitiesByUnit { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, (decimal Amount, int Count)> IncomeByCategory { get; } = new(StringComparer.OrdinalIgnoreCase);
        public Dictionary<string, (decimal Amount, int Count)> ExpensesByCategory { get; } = new(StringComparer.OrdinalIgnoreCase);
        public List<CropProfitabilityTransactionDto> Transactions { get; } = new();

        public bool HasAnyActivity =>
            AreaAcres > 0m ||
            CropSales > 0m ||
            OtherIncome > 0m ||
            ExpensesByCategory.Values.Any(v => v.Amount > 0m) ||
            SalesCount > 0 ||
            IncomeTransactionCount > 0 ||
            ExpenseTransactionCount > 0 ||
            PurchaseCount > 0 ||
            LabourAttendanceCount > 0 ||
            CropActivityCount > 0 ||
            MachineryExpenseCount > 0 ||
            InventoryStockOutCount > 0;

        public void AddIncomeBucket(string category, decimal amount)
        {
            var current = IncomeByCategory.GetValueOrDefault(category);
            IncomeByCategory[category] = (current.Amount + amount, current.Count + 1);
        }

        public void AddExpenseBucket(string category, decimal amount)
        {
            var current = ExpensesByCategory.GetValueOrDefault(category);
            ExpensesByCategory[category] = (current.Amount + amount, current.Count + 1);
        }

        public decimal GetExpense(string category) =>
            ExpensesByCategory.GetValueOrDefault(category).Amount;

        public void AddQuantity(decimal quantity, string? unit)
        {
            if (quantity <= 0m) return;
            SoldQuantityKg += ConvertToKg(quantity, unit);
            var cleanUnit = string.IsNullOrWhiteSpace(unit) ? "Units" : unit.Trim();
            RawQuantitiesByUnit[cleanUnit] = RawQuantitiesByUnit.GetValueOrDefault(cleanUnit) + quantity;
        }
    }

    private sealed class CropBucketRegistry
    {
        private readonly Dictionary<int, CropBucket> _byId = new();
        private readonly Dictionary<string, CropBucket> _byExactLower = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, CropBucket?> _byBaseLower = new(StringComparer.OrdinalIgnoreCase);
        public List<CropBucket> Buckets { get; } = new();

        public CropBucketRegistry(IEnumerable<Crop> masterCrops)
        {
            foreach (var c in masterCrops)
            {
                if (string.IsNullOrWhiteSpace(c.CropName)) continue;
                var bucket = GetOrCreateByMaster(c);
                var baseLower = StripParenthetical(c.CropName.Trim().ToLowerInvariant());
                if (!string.IsNullOrEmpty(baseLower))
                {
                    if (_byBaseLower.ContainsKey(baseLower))
                    {
                        _byBaseLower[baseLower] = null; // Ambiguous, don't auto-alias
                    }
                    else
                    {
                        _byBaseLower[baseLower] = bucket;
                    }
                }
            }
        }

        public CropBucket GetOrCreateByMaster(Crop crop)
        {
            if (_byId.TryGetValue(crop.Id, out var existing))
            {
                return existing;
            }

            var cleanName = crop.CropName.Trim();
            var lower = cleanName.ToLowerInvariant();
            if (_byExactLower.TryGetValue(lower, out var byName))
            {
                byName.CropId ??= crop.Id;
                byName.CropCode ??= crop.CropCode;
                byName.CropType ??= crop.CropType;
                _byId[crop.Id] = byName;
                return byName;
            }

            var bucket = new CropBucket
            {
                CanonicalKey = lower,
                CropId = crop.Id,
                CropName = cleanName,
                CropCode = crop.CropCode,
                CropType = crop.CropType
            };

            _byId[crop.Id] = bucket;
            _byExactLower[lower] = bucket;
            Buckets.Add(bucket);
            return bucket;
        }

        public string ResolveCanonicalKey(int? cropId, string? cropName)
        {
            if (cropId.HasValue && _byId.TryGetValue(cropId.Value, out var idBucket))
            {
                return idBucket.CanonicalKey;
            }

            if (string.IsNullOrWhiteSpace(cropName))
            {
                return string.Empty;
            }

            var lower = cropName.Trim().ToLowerInvariant();
            if (_byExactLower.TryGetValue(lower, out var exact))
            {
                return exact.CanonicalKey;
            }

            var baseLower = StripParenthetical(lower);
            if (!string.IsNullOrEmpty(baseLower) && _byBaseLower.TryGetValue(baseLower, out var aliased) && aliased != null)
            {
                return aliased.CanonicalKey;
            }

            return lower;
        }

        public CropBucket? GetOrCreate(int? cropId, string? cropName)
        {
            if (cropId.HasValue && _byId.TryGetValue(cropId.Value, out var byId))
            {
                return byId;
            }

            if (string.IsNullOrWhiteSpace(cropName))
            {
                return null;
            }

            var clean = cropName.Trim();
            var lower = clean.ToLowerInvariant();

            if (_byExactLower.TryGetValue(lower, out var exact))
            {
                return exact;
            }

            var baseLower = StripParenthetical(lower);
            if (!string.IsNullOrEmpty(baseLower) && _byBaseLower.TryGetValue(baseLower, out var aliased) && aliased != null)
            {
                return aliased;
            }

            var created = new CropBucket
            {
                CanonicalKey = lower,
                CropId = cropId,
                CropName = clean
            };

            _byExactLower[lower] = created;
            if (cropId.HasValue)
            {
                _byId[cropId.Value] = created;
            }
            Buckets.Add(created);
            return created;
        }
    }
}

using AgriMan.Api.Data;
using AgriMan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace AgriMan.Unified.Api.Data.SuperAdmin;

public sealed record ModuleCatalogDefinition(
    string Key,
    string Name,
    string Description,
    bool DefaultEnabled,
    int SortOrder,
    bool IsProtected,
    string[] Submodules,
    string[] Dependencies,
    string[] Dependents);

public static class SuperAdminModuleCatalog
{
    public static readonly IReadOnlyList<ModuleCatalogDefinition> All = new[]
    {
        new ModuleCatalogDefinition(
            Key: "dashboard",
            Name: "Dashboard",
            Description: "Summary cards, trends, and quick snapshots.",
            DefaultEnabled: true,
            SortOrder: 1,
            IsProtected: true,
            Submodules: new[] { "Executive Dashboard" },
            Dependencies: Array.Empty<string>(),
            Dependents: Array.Empty<string>()),
        new ModuleCatalogDefinition(
            Key: "masters",
            Name: "Masters",
            Description: "Farmers, farms, land ownership, crops, products, and suppliers.",
            DefaultEnabled: true,
            SortOrder: 2,
            IsProtected: false,
            Submodules: new[] { "Farmers", "Farms", "Crops", "Products", "Suppliers" },
            Dependencies: Array.Empty<string>(),
            Dependents: new[] { "agriculture", "finance", "inventory", "sales", "reports" }),
        new ModuleCatalogDefinition(
            Key: "agriculture",
            Name: "Agriculture Operations",
            Description: "Crop seasons, activities, labour, and machinery usage.",
            DefaultEnabled: true,
            SortOrder: 3,
            IsProtected: false,
            Submodules: new[] { "Crop Season", "Crop Activities", "Labour Management", "Machinery Usage" },
            Dependencies: new[] { "masters" },
            Dependents: new[] { "reports" }),
        new ModuleCatalogDefinition(
            Key: "finance",
            Name: "Finance & Accounting",
            Description: "Income, expenses, payments, receipts, loans, and bank accounts.",
            DefaultEnabled: true,
            SortOrder: 4,
            IsProtected: false,
            Submodules: new[] { "Income", "Expenses", "Payments", "Receipts", "Loans & Finance", "Bank Accounts" },
            Dependencies: new[] { "masters" },
            Dependents: new[] { "reports" }),
        new ModuleCatalogDefinition(
            Key: "inventory",
            Name: "Inventory & Purchases",
            Description: "Purchases, stock in/out, transfers, adjustments, and low stock.",
            DefaultEnabled: true,
            SortOrder: 5,
            IsProtected: false,
            Submodules: new[]
            {
                "Purchases", "Stock In", "Stock Out", "Stock Transfer",
                "Stock Adjustment", "Stock Ledger", "Low Stock"
            },
            Dependencies: new[] { "masters" },
            Dependents: new[] { "sales", "finance", "notifications", "reports" }),
        new ModuleCatalogDefinition(
            Key: "sales",
            Name: "Sales & Receivables",
            Description: "Customers, sales records, collections, and market prices.",
            DefaultEnabled: true,
            SortOrder: 6,
            IsProtected: false,
            Submodules: new[] { "Customers", "Sales", "Receivables" },
            Dependencies: new[] { "masters", "inventory" },
            Dependents: new[] { "finance", "reports" }),
        new ModuleCatalogDefinition(
            Key: "reports",
            Name: "Reports",
            Description: "Financial, crop, and stock reports with export options.",
            DefaultEnabled: true,
            SortOrder: 7,
            IsProtected: false,
            Submodules: new[] { "Financial Reports", "Agriculture Reports", "Inventory Reports" },
            Dependencies: new[] { "masters", "agriculture", "finance", "inventory", "sales" },
            Dependents: Array.Empty<string>()),
        new ModuleCatalogDefinition(
            Key: "notifications",
            Name: "Notifications",
            Description: "Low stock, overdue payment, and operational alerts.",
            DefaultEnabled: true,
            SortOrder: 8,
            IsProtected: false,
            Submodules: new[] { "Notification Center", "Operational Alerts" },
            Dependencies: Array.Empty<string>(),
            Dependents: Array.Empty<string>()),
        new ModuleCatalogDefinition(
            Key: "docImport",
            Name: "Document Import",
            Description: "Import helper for PDF, Word, and scanned documents.",
            DefaultEnabled: false,
            SortOrder: 9,
            IsProtected: false,
            Submodules: new[] { "PDF Import", "Word Import", "OCR Scan Import" },
            Dependencies: Array.Empty<string>(),
            Dependents: Array.Empty<string>())
    };

    private static readonly Dictionary<string, ModuleCatalogDefinition> ByKey =
        All.ToDictionary(m => m.Key, StringComparer.OrdinalIgnoreCase);

    private static readonly Dictionary<string, string> ApiSegmentToModule = new(StringComparer.OrdinalIgnoreCase)
    {
        ["dashboard"] = "dashboard",
        ["total-data"] = "dashboard",

        ["masters"] = "masters",
        ["farmers"] = "masters",
        ["farmeraddresses"] = "masters",
        ["farmerbankaccounts"] = "masters",
        ["farms"] = "masters",
        ["farmlanddetails"] = "masters",
        ["farmdocuments"] = "masters",
        ["rentallands"] = "masters",
        ["rentalland"] = "masters",
        ["crop"] = "masters",
        ["crops"] = "masters",
        ["cropcategory"] = "masters",
        ["cropvarieties"] = "masters",
        ["products"] = "masters",
        ["productcategories"] = "masters",
        ["product-categories"] = "masters",
        ["units"] = "masters",
        ["suppliers"] = "masters",
        ["suppliertransactions"] = "masters",
        ["supplierpayments"] = "masters",

        ["cropseason"] = "agriculture",
        ["cropseasons"] = "agriculture",
        ["cropactivities"] = "agriculture",
        ["crop-activities"] = "agriculture",
        ["labours"] = "agriculture",
        ["labourworktypes"] = "agriculture",
        ["labourattendance"] = "agriculture",
        ["labourpayments"] = "agriculture",
        ["machinery"] = "agriculture",
        ["machinery-expenses"] = "agriculture",
        ["machinery-rentals"] = "agriculture",

        ["income"] = "finance",
        ["expenses"] = "finance",
        ["expense-categories"] = "finance",
        ["categories"] = "finance",
        ["financepayments"] = "finance",
        ["payments"] = "finance",
        ["financereceipts"] = "finance",
        ["receipts"] = "finance",
        ["loan"] = "finance",
        ["loans"] = "finance",
        ["bankaccounts"] = "finance",
        ["cashaccounts"] = "finance",

        ["purchases"] = "inventory",
        ["inventory"] = "inventory",

        ["sales"] = "sales",
        ["salespayments"] = "sales",
        ["buyers"] = "sales",
        ["marketprices"] = "sales",

        ["reports"] = "reports",
        ["crop-profitability"] = "reports",

        ["notifications"] = "notifications",
    };

    public static ModuleCatalogDefinition? GetDefinition(string? key) =>
        !string.IsNullOrWhiteSpace(key) && ByKey.TryGetValue(key.Trim(), out var def) ? def : null;

    public static bool IsProtectedModule(string? key) =>
        GetDefinition(key)?.IsProtected == true;

    /// <summary>
    /// Returns modules that declare a hard dependency on the given module key
    /// (derived from each module's Dependencies array as the single source of truth).
    /// </summary>
    public static IReadOnlyList<ModuleCatalogDefinition> GetDirectDependents(string? key)
    {
        if (string.IsNullOrWhiteSpace(key)) return Array.Empty<ModuleCatalogDefinition>();
        var target = key.Trim();
        return All
            .Where(m => m.Dependencies.Any(d => d.Equals(target, StringComparison.OrdinalIgnoreCase)))
            .ToList();
    }

    public static string? ResolveModuleForRequestPath(string? requestPath)
    {
        if (string.IsNullOrWhiteSpace(requestPath)) return null;
        var path = requestPath.Trim();
        if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        if (path.StartsWith("/api/super-admin", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("/api/v1/super-admin", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("/api/auth", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("/api/v1/auth", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("/api/health", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var trimmed = path.StartsWith("/api/v1/", StringComparison.OrdinalIgnoreCase)
            ? path["/api/v1/".Length..]
            : path["/api/".Length..];

        var firstSegment = trimmed.Split('/', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
        if (string.IsNullOrWhiteSpace(firstSegment)) return null;

        return ApiSegmentToModule.TryGetValue(firstSegment, out var moduleKey) ? moduleKey : null;
    }

    public static async Task<List<string>> GetEffectiveEnabledModulesAsync(
        ApplicationDbContext db,
        User user,
        CancellationToken cancellationToken = default)
    {
        var platformModules = await db.PlatformModules
            .AsNoTracking()
            .OrderBy(m => m.SortOrder)
            .ThenBy(m => m.Id)
            .ToListAsync(cancellationToken);

        if (platformModules.Count == 0)
        {
            return All.Where(m => m.DefaultEnabled).Select(m => m.Key).ToList();
        }

        Models.SuperAdmin.TenantCompany? company = null;
        if (user.CompanyId.HasValue)
        {
            company = await db.TenantCompanies
                .AsNoTracking()
                .Include(c => c.CompanyModules)
                .FirstOrDefaultAsync(c => c.Id == user.CompanyId.Value, cancellationToken);
        }
        else if (!string.IsNullOrWhiteSpace(user.TenantId))
        {
            var tid = user.TenantId.Trim();
            company = await db.TenantCompanies
                .AsNoTracking()
                .Include(c => c.CompanyModules)
                .FirstOrDefaultAsync(c => c.TenantId == tid || c.Code == tid, cancellationToken);
        }

        var companyModuleLookup = company?.CompanyModules
            .GroupBy(cm => cm.ModuleKey, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().IsEnabled, StringComparer.OrdinalIgnoreCase);

        var enabled = new List<string>();
        foreach (var pm in platformModules)
        {
            if (!pm.IsEnabled) continue;
            if (companyModuleLookup != null && companyModuleLookup.TryGetValue(pm.Key, out var companyEnabled))
            {
                if (!companyEnabled) continue;
            }
            enabled.Add(pm.Key);
        }

        return enabled;
    }
}

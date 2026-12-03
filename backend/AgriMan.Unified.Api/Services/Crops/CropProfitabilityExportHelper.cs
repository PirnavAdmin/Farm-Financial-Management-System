using System.Globalization;
using System.IO.Compression;
using System.Security;
using System.Text;
using AgriMan.Unified.Api.DTOs.Crops;

namespace AgriMan.Unified.Api.Services.Crops;

/// <summary>
/// Generates standards-compliant Excel (.xlsx OpenXML) workbooks and PDF (PDF 1.4) reports
/// for Module 18 (Crop-wise Profit &amp; Loss &amp; Unit Economics) with zero external native dependencies.
/// </summary>
public static class CropProfitabilityExportHelper
{
    private static readonly CultureInfo IndianCulture = new("en-IN");

    // =========================================================================
    // 1. EXCEL (.xlsx) OPENXML WORKBOOK GENERATOR
    // =========================================================================

    public static byte[] BuildExcelWorkbook(CropProfitabilityOverviewDto overview)
    {
        using var ms = new MemoryStream();
        using (var archive = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            WriteZipEntry(archive, "[Content_Types].xml", BuildContentTypesXml());
            WriteZipEntry(archive, "_rels/.rels", BuildRootRelsXml());
            WriteZipEntry(archive, "xl/workbook.xml", BuildWorkbookXml());
            WriteZipEntry(archive, "xl/_rels/workbook.xml.rels", BuildWorkbookRelsXml());
            WriteZipEntry(archive, "xl/styles.xml", BuildStylesXml());
            WriteZipEntry(archive, "xl/worksheets/sheet1.xml", BuildSummarySheetXml(overview));
            WriteZipEntry(archive, "xl/worksheets/sheet2.xml", BuildCropDetailSheetXml(overview));
        }
        return ms.ToArray();
    }

    private static void WriteZipEntry(ZipArchive archive, string entryPath, string content)
    {
        var entry = archive.CreateEntry(entryPath, CompressionLevel.Optimal);
        using var writer = new StreamWriter(entry.Open(), new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        writer.Write(content);
    }

    private static string BuildContentTypesXml() => """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>
""";

    private static string BuildRootRelsXml() => """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>
""";

    private static string BuildWorkbookXml() => """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Portfolio Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Crop-wise P&amp;L" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>
""";

    private static string BuildWorkbookRelsXml() => """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
""";

    // Styles: 0 = default, 1 = title, 2 = header (dark green fill, bold white), 3 = bold/total (light green fill), 4 = number (2 dec)
    private static string BuildStylesXml() => """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="4">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1B5E20"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1B5E20"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B5E20"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F5E9"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD0D7DE"/></left>
      <right style="thin"><color rgb="FFD0D7DE"/></right>
      <top style="thin"><color rgb="FFD0D7DE"/></top>
      <bottom style="thin"><color rgb="FFD0D7DE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0"/>
    <xf numFmtId="164" fontId="3" fillId="3" borderId="1" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
</styleSheet>
""";

    private static string BuildSummarySheetXml(CropProfitabilityOverviewDto overview)
    {
        var s = overview.Summary;
        var f = overview.Filters;
        var sb = new StringBuilder();
        sb.Append("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>""");
        sb.Append("""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">""");
        sb.Append("""<cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/></cols>""");
        sb.Append("<sheetData>");

        int r = 1;
        AppendStringRow(sb, r++, new[] { "AGRIMAN — Crop-wise Profit & Loss Summary" }, styleIndex: 1);
        AppendStringRow(sb, r++, new[] { "Generated (UTC)", overview.GeneratedAtUtc.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) }, styleIndex: 0);
        AppendStringRow(sb, r++, new[] { "Active Filters", DescribeFilters(f) }, styleIndex: 0);
        r++;

        AppendStringRow(sb, r++, new[] { "Portfolio KPI", "Value" }, styleIndex: 2);
        AppendMixedRow(sb, r++, "Total Crops", s.TotalCrops, 4);
        AppendMixedRow(sb, r++, "Profitable Crops", s.ProfitableCrops, 4);
        AppendMixedRow(sb, r++, "Loss-Making Crops", s.LossMakingCrops, 4);
        AppendMixedRow(sb, r++, "Total Cultivated Area (Acres)", s.TotalAreaAcres, 4);
        AppendMixedRow(sb, r++, "Total Crop Sales (INR)", s.TotalCropSales, 4);
        AppendMixedRow(sb, r++, "Total Other Income (INR)", s.TotalOtherIncome, 4);
        AppendMixedRow(sb, r++, "Total Income (INR)", s.TotalIncome, 3);
        AppendMixedRow(sb, r++, "Total Expenses (INR)", s.TotalExpenses, 3);
        AppendMixedRow(sb, r++, "Total Net Profit (INR)", s.TotalNetProfit, 3);
        AppendMixedRow(sb, r++, "Overall Cost / Acre (INR)", s.OverallMetrics.CostPerAcre, 4);
        AppendMixedRow(sb, r++, "Overall Income / Acre (INR)", s.OverallMetrics.IncomePerAcre, 4);
        AppendMixedRow(sb, r++, "Overall Profit / Acre (INR)", s.OverallMetrics.ProfitPerAcre, 4);
        AppendMixedRow(sb, r++, "Overall Cost / Kg (INR)", s.OverallMetrics.CostPerKg, 4);
        AppendMixedRow(sb, r++, "Overall Selling Price / Kg (INR)", s.OverallMetrics.SellingPricePerKg, 4);
        AppendMixedRow(sb, r++, "Portfolio ROI %", s.OverallMetrics.RoiPercent, 3);
        AppendMixedRow(sb, r++, "Portfolio Profit Margin %", s.OverallMetrics.ProfitMarginPercent, 4);
        r++;

        AppendStringRow(sb, r++, new[] { "Expense Category", "Total Amount (INR)" }, styleIndex: 2);
        AppendMixedRow(sb, r++, "Seeds", s.TotalExpensesByCategory.Seeds, 4);
        AppendMixedRow(sb, r++, "Fertilizer", s.TotalExpensesByCategory.Fertilizer, 4);
        AppendMixedRow(sb, r++, "Pesticides", s.TotalExpensesByCategory.Pesticides, 4);
        AppendMixedRow(sb, r++, "Labour", s.TotalExpensesByCategory.Labour, 4);
        AppendMixedRow(sb, r++, "Diesel", s.TotalExpensesByCategory.Diesel, 4);
        AppendMixedRow(sb, r++, "Machinery", s.TotalExpensesByCategory.Machinery, 4);
        AppendMixedRow(sb, r++, "Transport", s.TotalExpensesByCategory.Transport, 4);
        AppendMixedRow(sb, r++, "Other", s.TotalExpensesByCategory.Other, 4);
        AppendMixedRow(sb, r++, "Total Expenses", s.TotalExpenses, 3);

        sb.Append("</sheetData></worksheet>");
        return sb.ToString();
    }

    private static string BuildCropDetailSheetXml(CropProfitabilityOverviewDto overview)
    {
        var headers = new[]
        {
            "Crop", "Area (Acres)", "Crop Sales", "Other Income", "Total Income",
            "Seeds", "Fertilizer", "Pesticides", "Labour", "Diesel", "Machinery", "Transport", "Other Expenses",
            "Total Expenses", "Net Profit", "Status", "Sold Qty (Kg)",
            "Cost / Acre", "Income / Acre", "Profit / Acre", "Cost / Kg", "Selling Price / Kg",
            "ROI %", "Margin %"
        };

        var sb = new StringBuilder();
        sb.Append("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>""");
        sb.Append("""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">""");
        sb.Append("""<cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="24" width="15" customWidth="1"/></cols>""");
        sb.Append("<sheetData>");

        int rowNum = 1;
        AppendStringRow(sb, rowNum++, headers, styleIndex: 2);

        foreach (var c in overview.Crops)
        {
            sb.Append($"<row r=\"{rowNum}\">");
            AppendTextCell(sb, 1, rowNum, c.Crop, 0);
            AppendNumCell(sb, 2, rowNum, c.AreaAcres, 4);
            AppendNumCell(sb, 3, rowNum, c.CropSales, 4);
            AppendNumCell(sb, 4, rowNum, c.OtherIncome, 4);
            AppendNumCell(sb, 5, rowNum, c.TotalIncome, 4);
            AppendNumCell(sb, 6, rowNum, c.ExpensesByCategory.Seeds, 4);
            AppendNumCell(sb, 7, rowNum, c.ExpensesByCategory.Fertilizer, 4);
            AppendNumCell(sb, 8, rowNum, c.ExpensesByCategory.Pesticides, 4);
            AppendNumCell(sb, 9, rowNum, c.ExpensesByCategory.Labour, 4);
            AppendNumCell(sb, 10, rowNum, c.ExpensesByCategory.Diesel, 4);
            AppendNumCell(sb, 11, rowNum, c.ExpensesByCategory.Machinery, 4);
            AppendNumCell(sb, 12, rowNum, c.ExpensesByCategory.Transport, 4);
            AppendNumCell(sb, 13, rowNum, c.ExpensesByCategory.Other, 4);
            AppendNumCell(sb, 14, rowNum, c.TotalExpenses, 4);
            AppendNumCell(sb, 15, rowNum, c.NetProfit, 4);
            AppendTextCell(sb, 16, rowNum, c.ProfitStatus, 0);
            AppendNumCell(sb, 17, rowNum, c.SoldQuantityKg, 4);
            AppendNumCell(sb, 18, rowNum, c.Metrics.CostPerAcre, 4);
            AppendNumCell(sb, 19, rowNum, c.Metrics.IncomePerAcre, 4);
            AppendNumCell(sb, 20, rowNum, c.Metrics.ProfitPerAcre, 4);
            AppendNumCell(sb, 21, rowNum, c.Metrics.CostPerKg, 4);
            AppendNumCell(sb, 22, rowNum, c.Metrics.SellingPricePerKg, 4);
            AppendNumCell(sb, 23, rowNum, c.Metrics.RoiPercent, 4);
            AppendNumCell(sb, 24, rowNum, c.Metrics.ProfitMarginPercent, 4);
            sb.Append("</row>");
            rowNum++;
        }

        // Grand Total row
        var s = overview.Summary;
        sb.Append($"<row r=\"{rowNum}\">");
        AppendTextCell(sb, 1, rowNum, "PORTFOLIO TOTAL", 3);
        AppendNumCell(sb, 2, rowNum, s.TotalAreaAcres, 3);
        AppendNumCell(sb, 3, rowNum, s.TotalCropSales, 3);
        AppendNumCell(sb, 4, rowNum, s.TotalOtherIncome, 3);
        AppendNumCell(sb, 5, rowNum, s.TotalIncome, 3);
        AppendNumCell(sb, 6, rowNum, s.TotalExpensesByCategory.Seeds, 3);
        AppendNumCell(sb, 7, rowNum, s.TotalExpensesByCategory.Fertilizer, 3);
        AppendNumCell(sb, 8, rowNum, s.TotalExpensesByCategory.Pesticides, 3);
        AppendNumCell(sb, 9, rowNum, s.TotalExpensesByCategory.Labour, 3);
        AppendNumCell(sb, 10, rowNum, s.TotalExpensesByCategory.Diesel, 3);
        AppendNumCell(sb, 11, rowNum, s.TotalExpensesByCategory.Machinery, 3);
        AppendNumCell(sb, 12, rowNum, s.TotalExpensesByCategory.Transport, 3);
        AppendNumCell(sb, 13, rowNum, s.TotalExpensesByCategory.Other, 3);
        AppendNumCell(sb, 14, rowNum, s.TotalExpenses, 3);
        AppendNumCell(sb, 15, rowNum, s.TotalNetProfit, 3);
        AppendTextCell(sb, 16, rowNum, s.TotalNetProfit > 0 ? "Profit" : s.TotalNetProfit < 0 ? "Loss" : "Break-even", 3);
        AppendNumCell(sb, 17, rowNum, s.TotalSoldQuantityKg, 3);
        AppendNumCell(sb, 18, rowNum, s.OverallMetrics.CostPerAcre, 3);
        AppendNumCell(sb, 19, rowNum, s.OverallMetrics.IncomePerAcre, 3);
        AppendNumCell(sb, 20, rowNum, s.OverallMetrics.ProfitPerAcre, 3);
        AppendNumCell(sb, 21, rowNum, s.OverallMetrics.CostPerKg, 3);
        AppendNumCell(sb, 22, rowNum, s.OverallMetrics.SellingPricePerKg, 3);
        AppendNumCell(sb, 23, rowNum, s.OverallMetrics.RoiPercent, 3);
        AppendNumCell(sb, 24, rowNum, s.OverallMetrics.ProfitMarginPercent, 3);
        sb.Append("</row>");

        sb.Append("</sheetData></worksheet>");
        return sb.ToString();
    }

    private static void AppendStringRow(StringBuilder sb, int rowIndex, string[] values, int styleIndex)
    {
        sb.Append($"<row r=\"{rowIndex}\">");
        for (int i = 0; i < values.Length; i++)
        {
            AppendTextCell(sb, i + 1, rowIndex, values[i], styleIndex);
        }
        sb.Append("</row>");
    }

    private static void AppendMixedRow(StringBuilder sb, int rowIndex, string label, decimal value, int numStyleIndex)
    {
        sb.Append($"<row r=\"{rowIndex}\">");
        AppendTextCell(sb, 1, rowIndex, label, numStyleIndex == 3 ? 3 : 0);
        AppendNumCell(sb, 2, rowIndex, value, numStyleIndex);
        sb.Append("</row>");
    }

    private static void AppendTextCell(StringBuilder sb, int colIndex, int rowIndex, string? value, int styleIndex)
    {
        var cellRef = $"{ColumnLetter(colIndex)}{rowIndex}";
        var escaped = SecurityElement.Escape(value ?? string.Empty);
        sb.Append($"<c r=\"{cellRef}\" s=\"{styleIndex}\" t=\"inlineStr\"><is><t>{escaped}</t></is></c>");
    }

    private static void AppendNumCell(StringBuilder sb, int colIndex, int rowIndex, decimal value, int styleIndex)
    {
        var cellRef = $"{ColumnLetter(colIndex)}{rowIndex}";
        sb.Append($"<c r=\"{cellRef}\" s=\"{styleIndex}\"><v>{value.ToString(CultureInfo.InvariantCulture)}</v></c>");
    }

    private static string ColumnLetter(int colIndex)
    {
        var sb = new StringBuilder();
        int n = colIndex;
        while (n > 0)
        {
            int rem = (n - 1) % 26;
            sb.Insert(0, (char)('A' + rem));
            n = (n - 1) / 26;
        }
        return sb.ToString();
    }

    // =========================================================================
    // 2. PDF (PDF 1.4) REPORT GENERATOR (A4 LANDSCAPE 842 x 595 pt)
    // =========================================================================

    public static byte[] BuildPdfReport(CropProfitabilityOverviewDto overview)
    {
        const double pageWidth = 842.0;
        const double pageHeight = 595.0;
        var pageStreams = new List<string>();
        var current = new StringBuilder();
        double y = pageHeight - 40.0;

        void StartNewPage(string subtitle)
        {
            if (current.Length > 0)
            {
                pageStreams.Add(current.ToString());
                current.Clear();
            }

            // Header bar (dark green)
            current.Append("0.11 0.37 0.13 rg 28 540 786 34 re f\n");
            DrawPdfText(current, 40, 553, 13, bold: true, "AGRIMAN - Crop-wise Profit & Loss Report", r: 1, g: 1, b: 1);
            DrawPdfText(current, 560, 554, 9, bold: false, $"Generated: {overview.GeneratedAtUtc:yyyy-MM-dd HH:mm} UTC", r: 0.9, g: 0.96, b: 0.9);
            DrawPdfText(current, 28, 524, 9, bold: false, $"{subtitle}   |   Filters: {DescribeFilters(overview.Filters)}", r: 0.3, g: 0.35, b: 0.3);
            y = 505.0;
        }

        // Page 1: Executive Summary + All Crops Matrix Table
        StartNewPage("Portfolio Summary & All-Crops Matrix");

        var s = overview.Summary;
        // KPI Strip background
        current.Append("0.93 0.97 0.93 rg 28 462 786 38 re f\n");
        current.Append("0.75 0.85 0.75 RG 0.5 w 28 462 786 38 re S\n");
        DrawPdfText(current, 40, 486, 8, false, "TOTAL INCOME", 0.25, 0.35, 0.25);
        DrawPdfText(current, 40, 470, 11, true, FormatPdfInr(s.TotalIncome), 0.04, 0.45, 0.25);

        DrawPdfText(current, 200, 486, 8, false, "TOTAL EXPENSES", 0.25, 0.35, 0.25);
        DrawPdfText(current, 200, 470, 11, true, FormatPdfInr(s.TotalExpenses), 0.7, 0.32, 0.04);

        DrawPdfText(current, 360, 486, 8, false, "NET PROFIT", 0.25, 0.35, 0.25);
        DrawPdfText(current, 360, 470, 11, true, FormatPdfInr(s.TotalNetProfit), s.TotalNetProfit >= 0 ? 0.08 : 0.75, s.TotalNetProfit >= 0 ? 0.5 : 0.12, 0.12);

        DrawPdfText(current, 530, 486, 8, false, "PORTFOLIO ROI %", 0.25, 0.35, 0.25);
        DrawPdfText(current, 530, 470, 11, true, $"{s.OverallMetrics.RoiPercent:0.0}%", 0.2, 0.22, 0.7);

        DrawPdfText(current, 670, 486, 8, false, "CULTIVATED AREA", 0.25, 0.35, 0.25);
        DrawPdfText(current, 670, 470, 11, true, $"{s.TotalAreaAcres:0.##} Acres ({s.TotalCrops} crops)", 0.15, 0.2, 0.25);

        y = 442.0;

        // Table Header
        void DrawMatrixHeader()
        {
            current.Append("0.15 0.42 0.22 rg 28 " + Fmt(y - 4) + " 786 18 re f\n");
            DrawPdfText(current, 34, y, 8, true, "Crop", 1, 1, 1);
            DrawPdfText(current, 140, y, 8, true, "Area", 1, 1, 1);
            DrawPdfText(current, 195, y, 8, true, "Income", 1, 1, 1);
            DrawPdfText(current, 280, y, 8, true, "Expenses", 1, 1, 1);
            DrawPdfText(current, 365, y, 8, true, "Net Profit", 1, 1, 1);
            DrawPdfText(current, 455, y, 8, true, "Cost/Ac", 1, 1, 1);
            DrawPdfText(current, 525, y, 8, true, "Profit/Ac", 1, 1, 1);
            DrawPdfText(current, 600, y, 8, true, "Cost/Kg", 1, 1, 1);
            DrawPdfText(current, 665, y, 8, true, "Sell/Kg", 1, 1, 1);
            DrawPdfText(current, 735, y, 8, true, "ROI %", 1, 1, 1);
            y -= 20.0;
        }

        DrawMatrixHeader();

        int rowIdx = 0;
        foreach (var c in overview.Crops)
        {
            if (y < 60.0)
            {
                StartNewPage("All-Crops Matrix (Continued)");
                DrawMatrixHeader();
            }

            if (rowIdx % 2 == 1)
            {
                current.Append("0.97 0.98 0.97 rg 28 " + Fmt(y - 4) + " 786 16 re f\n");
            }

            DrawPdfText(current, 34, y, 8, true, Truncate(c.Crop, 20), 0.1, 0.12, 0.15);
            DrawPdfText(current, 140, y, 8, false, $"{c.AreaAcres:0.##} Ac", 0.2, 0.2, 0.2);
            DrawPdfText(current, 195, y, 8, false, FormatPdfInr(c.TotalIncome), 0.04, 0.45, 0.25);
            DrawPdfText(current, 280, y, 8, false, FormatPdfInr(c.TotalExpenses), 0.65, 0.3, 0.05);
            DrawPdfText(current, 365, y, 8, true, FormatPdfInr(c.NetProfit), c.NetProfit >= 0 ? 0.08 : 0.75, c.NetProfit >= 0 ? 0.5 : 0.12, 0.12);
            DrawPdfText(current, 455, y, 8, false, FormatPdfInr(c.Metrics.CostPerAcre), 0.2, 0.2, 0.2);
            DrawPdfText(current, 525, y, 8, false, FormatPdfInr(c.Metrics.ProfitPerAcre), 0.2, 0.2, 0.2);
            DrawPdfText(current, 600, y, 8, false, FormatPdfInr(c.Metrics.CostPerKg), 0.2, 0.2, 0.2);
            DrawPdfText(current, 665, y, 8, false, FormatPdfInr(c.Metrics.SellingPricePerKg), 0.2, 0.2, 0.2);
            DrawPdfText(current, 735, y, 8, true, $"{c.Metrics.RoiPercent:0.0}%", 0.2, 0.22, 0.7);
            y -= 17.0;
            rowIdx++;
        }

        // Totals Row
        if (y < 70.0)
        {
            StartNewPage("Portfolio Totals");
        }
        current.Append("0.91 0.96 0.91 rg 28 " + Fmt(y - 4) + " 786 18 re f\n");
        DrawPdfText(current, 34, y, 8, true, "PORTFOLIO TOTAL", 0.1, 0.35, 0.12);
        DrawPdfText(current, 140, y, 8, true, $"{s.TotalAreaAcres:0.##} Ac", 0.1, 0.35, 0.12);
        DrawPdfText(current, 195, y, 8, true, FormatPdfInr(s.TotalIncome), 0.04, 0.45, 0.25);
        DrawPdfText(current, 280, y, 8, true, FormatPdfInr(s.TotalExpenses), 0.65, 0.3, 0.05);
        DrawPdfText(current, 365, y, 8, true, FormatPdfInr(s.TotalNetProfit), 0.1, 0.35, 0.12);
        DrawPdfText(current, 455, y, 8, true, FormatPdfInr(s.OverallMetrics.CostPerAcre), 0.1, 0.35, 0.12);
        DrawPdfText(current, 525, y, 8, true, FormatPdfInr(s.OverallMetrics.ProfitPerAcre), 0.1, 0.35, 0.12);
        DrawPdfText(current, 600, y, 8, true, FormatPdfInr(s.OverallMetrics.CostPerKg), 0.1, 0.35, 0.12);
        DrawPdfText(current, 665, y, 8, true, FormatPdfInr(s.OverallMetrics.SellingPricePerKg), 0.1, 0.35, 0.12);
        DrawPdfText(current, 735, y, 8, true, $"{s.OverallMetrics.RoiPercent:0.0}%", 0.2, 0.22, 0.7);

        // Per-Crop Expense Breakdown Section
        y -= 30.0;
        if (overview.Crops.Count > 0)
        {
            if (y < 140.0)
            {
                StartNewPage("Itemized Crop Expense Breakdown");
            }
            DrawPdfText(current, 28, y, 10, true, "Itemized Crop Expense Breakdown (Seeds, Fertilizer, Pesticides, Labour, Diesel, Machinery, Transport, Other)", 0.11, 0.37, 0.13);
            y -= 18.0;

            void DrawExpHeader()
            {
                current.Append("0.22 0.28 0.35 rg 28 " + Fmt(y - 4) + " 786 16 re f\n");
                DrawPdfText(current, 34, y, 8, true, "Crop", 1, 1, 1);
                DrawPdfText(current, 145, y, 8, true, "Seeds", 1, 1, 1);
                DrawPdfText(current, 225, y, 8, true, "Fertilizer", 1, 1, 1);
                DrawPdfText(current, 305, y, 8, true, "Pesticides", 1, 1, 1);
                DrawPdfText(current, 385, y, 8, true, "Labour", 1, 1, 1);
                DrawPdfText(current, 465, y, 8, true, "Diesel", 1, 1, 1);
                DrawPdfText(current, 545, y, 8, true, "Machinery", 1, 1, 1);
                DrawPdfText(current, 625, y, 8, true, "Transport", 1, 1, 1);
                DrawPdfText(current, 715, y, 8, true, "Other", 1, 1, 1);
                y -= 18.0;
            }

            DrawExpHeader();
            int expIdx = 0;
            foreach (var c in overview.Crops)
            {
                if (y < 55.0)
                {
                    StartNewPage("Itemized Crop Expense Breakdown (Continued)");
                    DrawExpHeader();
                }

                if (expIdx % 2 == 1)
                {
                    current.Append("0.97 0.98 0.99 rg 28 " + Fmt(y - 4) + " 786 15 re f\n");
                }

                var e = c.ExpensesByCategory;
                DrawPdfText(current, 34, y, 8, true, Truncate(c.Crop, 20), 0.1, 0.12, 0.15);
                DrawPdfText(current, 145, y, 8, false, FormatPdfInr(e.Seeds), 0.2, 0.2, 0.2);
                DrawPdfText(current, 225, y, 8, false, FormatPdfInr(e.Fertilizer), 0.2, 0.2, 0.2);
                DrawPdfText(current, 305, y, 8, false, FormatPdfInr(e.Pesticides), 0.2, 0.2, 0.2);
                DrawPdfText(current, 385, y, 8, false, FormatPdfInr(e.Labour), 0.2, 0.2, 0.2);
                DrawPdfText(current, 465, y, 8, false, FormatPdfInr(e.Diesel), 0.2, 0.2, 0.2);
                DrawPdfText(current, 545, y, 8, false, FormatPdfInr(e.Machinery), 0.2, 0.2, 0.2);
                DrawPdfText(current, 625, y, 8, false, FormatPdfInr(e.Transport), 0.2, 0.2, 0.2);
                DrawPdfText(current, 715, y, 8, false, FormatPdfInr(e.Other), 0.2, 0.2, 0.2);
                y -= 16.0;
                expIdx++;
            }
        }

        // Footer on final page
        DrawPdfText(current, 28, 22, 8, false, "Formula: Net Profit = Total Income - Total Expenses  |  ROI % = (Net Profit / Total Expenses) x 100  |  AGRIMAN Farm Financial Management System", 0.45, 0.45, 0.45);
        pageStreams.Add(current.ToString());

        return AssemblePdfDocument(pageStreams, pageWidth, pageHeight);
    }

    private static byte[] AssemblePdfDocument(List<string> pageStreams, double width, double height)
    {
        // Object layout:
        // 1: Catalog
        // 2: Pages
        // 3: Font F1 (Helvetica)
        // 4: Font F2 (Helvetica-Bold)
        // For each page i: Page object = 5 + i*2, Content stream = 6 + i*2
        var objects = new List<string>
        {
            "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
            "", // placeholder for Pages object (index 1)
            "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
            "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n"
        };

        var kids = new List<string>();
        for (int i = 0; i < pageStreams.Count; i++)
        {
            int pageObjId = 5 + i * 2;
            int streamObjId = 6 + i * 2;
            kids.Add($"{pageObjId} 0 R");

            var streamContent = pageStreams[i];
            var streamByteCount = Encoding.ASCII.GetByteCount(streamContent);

            objects.Add($"{pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {Fmt(width)} {Fmt(height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {streamObjId} 0 R >>\nendobj\n");
            objects.Add($"{streamObjId} 0 obj\n<< /Length {streamByteCount} >>\nstream\n{streamContent}\nendstream\nendobj\n");
        }

        objects[1] = $"2 0 obj\n<< /Type /Pages /Kids [{string.Join(" ", kids)}] /Count {pageStreams.Count} >>\nendobj\n";

        using var ms = new MemoryStream();
        void WriteAscii(string text)
        {
            var bytes = Encoding.ASCII.GetBytes(text);
            ms.Write(bytes, 0, bytes.Length);
        }

        WriteAscii("%PDF-1.4\n");
        var offsets = new List<long> { 0 };
        foreach (var obj in objects)
        {
            offsets.Add(ms.Position);
            WriteAscii(obj);
        }

        long xrefOffset = ms.Position;
        WriteAscii($"xref\n0 {offsets.Count}\n");
        WriteAscii("0000000000 65535 f \n");
        for (int i = 1; i < offsets.Count; i++)
        {
            WriteAscii($"{offsets[i]:0000000000} 00000 n \n");
        }

        WriteAscii($"trailer\n<< /Size {offsets.Count} /Root 1 0 R >>\nstartxref\n{xrefOffset}\n%%EOF\n");
        return ms.ToArray();
    }

    private static void DrawPdfText(
        StringBuilder sb,
        double x,
        double y,
        int fontSize,
        bool bold,
        string text,
        double r,
        double g,
        double b)
    {
        var font = bold ? "/F2" : "/F1";
        sb.Append($"{Fmt(r)} {Fmt(g)} {Fmt(b)} rg BT {font} {fontSize} Tf {Fmt(x)} {Fmt(y)} Td ({EscapePdfText(text)}) Tj ET\n");
    }

    private static string EscapePdfText(string input)
    {
        var sb = new StringBuilder(input.Length + 8);
        foreach (var ch in input)
        {
            if (ch == '\\' || ch == '(' || ch == ')')
            {
                sb.Append('\\').Append(ch);
            }
            else if (ch >= 32 && ch <= 126)
            {
                sb.Append(ch);
            }
            else if (ch == '₹')
            {
                sb.Append("Rs.");
            }
            else
            {
                sb.Append(' ');
            }
        }
        return sb.ToString();
    }

    private static string FormatPdfInr(decimal amount)
    {
        var sign = amount < 0m ? "-" : "";
        var abs = Math.Abs(amount);
        var formatted = abs % 1m == 0m
            ? string.Format(IndianCulture, "{0:N0}", abs)
            : string.Format(IndianCulture, "{0:N2}", abs);
        return $"{sign}Rs.{formatted}";
    }

    private static string DescribeFilters(CropProfitabilityAppliedFiltersDto f)
    {
        var parts = new List<string>();
        if (!string.IsNullOrWhiteSpace(f.Farmer)) parts.Add($"Farmer={f.Farmer}");
        else if (f.FarmerId.HasValue) parts.Add($"FarmerId={f.FarmerId}");
        if (!string.IsNullOrWhiteSpace(f.Farm)) parts.Add($"Farm={f.Farm}");
        else if (f.FarmId.HasValue) parts.Add($"FarmId={f.FarmId}");
        if (!string.IsNullOrWhiteSpace(f.Season)) parts.Add($"Season={f.Season}");
        else if (f.SeasonId.HasValue) parts.Add($"SeasonId={f.SeasonId}");
        if (!string.IsNullOrWhiteSpace(f.Crop)) parts.Add($"Crop={f.Crop}");
        else if (f.CropId.HasValue) parts.Add($"CropId={f.CropId}");
        if (f.FromDate.HasValue) parts.Add($"From={f.FromDate:yyyy-MM-dd}");
        if (f.ToDate.HasValue) parts.Add($"To={f.ToDate:yyyy-MM-dd}");
        return parts.Count > 0 ? string.Join(", ", parts) : "All Crops / All Farms / All Dates";
    }

    private static string Truncate(string? value, int maxLen)
    {
        var text = value ?? string.Empty;
        return text.Length <= maxLen ? text : text[..(maxLen - 2)] + "..";
    }

    private static string Fmt(double value) => value.ToString("0.##", CultureInfo.InvariantCulture);
}

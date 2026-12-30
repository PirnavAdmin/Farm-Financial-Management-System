using System.Globalization;
using System.IO.Compression;
using System.Security;
using System.Text;

namespace FarmManagementApi.Services.Reports;

/// <summary>
/// Generic zero-dependency OpenXML (.xlsx) and PDF 1.4 tabular report generator
/// supporting all 26 Module 19 reports from CSV or tabular datasets.
/// </summary>
public static class TabularReportExportHelper
{
    public static (string[] Headers, List<string[]> Rows) ParseCsv(byte[] csvBytes)
    {
        var text = Encoding.UTF8.GetString(csvBytes);
        if (text.Length > 0 && text[0] == '\uFEFF') text = text[1..];

        var rows = new List<string[]>();
        var currentRow = new List<string>();
        var field = new StringBuilder();
        bool inQuotes = false;

        for (int i = 0; i < text.Length; i++)
        {
            char c = text[i];
            if (inQuotes)
            {
                if (c == '"')
                {
                    if (i + 1 < text.Length && text[i + 1] == '"')
                    {
                        field.Append('"');
                        i++;
                    }
                    else
                    {
                        inQuotes = false;
                    }
                }
                else
                {
                    field.Append(c);
                }
            }
            else
            {
                if (c == '"')
                {
                    inQuotes = true;
                }
                else if (c == ',')
                {
                    currentRow.Add(field.ToString());
                    field.Clear();
                }
                else if (c == '\r' || c == '\n')
                {
                    if (c == '\r' && i + 1 < text.Length && text[i + 1] == '\n') i++;
                    currentRow.Add(field.ToString());
                    field.Clear();
                    if (currentRow.Count > 1 || (currentRow.Count == 1 && !string.IsNullOrEmpty(currentRow[0])))
                    {
                        rows.Add(currentRow.ToArray());
                    }
                    currentRow.Clear();
                }
                else
                {
                    field.Append(c);
                }
            }
        }

        if (field.Length > 0 || currentRow.Count > 0)
        {
            currentRow.Add(field.ToString());
            if (currentRow.Count > 1 || (currentRow.Count == 1 && !string.IsNullOrEmpty(currentRow[0])))
            {
                rows.Add(currentRow.ToArray());
            }
        }

        if (rows.Count == 0)
        {
            return (Array.Empty<string>(), new List<string[]>());
        }

        var headers = rows[0];
        var dataRows = rows.Skip(1).ToList();
        return (headers, dataRows);
    }

    public static byte[] BuildExcelFromCsv(string reportTitle, byte[] csvBytes)
    {
        var (headers, rows) = ParseCsv(csvBytes);
        return BuildExcelWorkbook(reportTitle, headers, rows);
    }

    public static byte[] BuildPdfFromCsv(string reportTitle, byte[] csvBytes)
    {
        var (headers, rows) = ParseCsv(csvBytes);
        return BuildPdfDocument(reportTitle, headers, rows);
    }

    public static byte[] BuildExcelWorkbook(string reportTitle, string[] headers, List<string[]> rows)
    {
        var sheetName = SanitizeSheetName(reportTitle);
        using var ms = new MemoryStream();
        using (var archive = new ZipArchive(ms, ZipArchiveMode.Create, leaveOpen: true))
        {
            WriteZipEntry(archive, "[Content_Types].xml", """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>
""");
            WriteZipEntry(archive, "_rels/.rels", """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>
""");
            WriteZipEntry(archive, "xl/workbook.xml", $"""
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="{SecurityElement.Escape(sheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>
""");
            WriteZipEntry(archive, "xl/_rels/workbook.xml.rels", """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
""");
            WriteZipEntry(archive, "xl/styles.xml", """
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1B5E20"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B5E20"/></patternFill></fill>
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
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
</styleSheet>
""");
            WriteZipEntry(archive, "xl/worksheets/sheet1.xml", BuildSheetXml(reportTitle, headers, rows));
        }
        return ms.ToArray();
    }

    private static string BuildSheetXml(string reportTitle, string[] headers, List<string[]> rows)
    {
        var colCount = Math.Max(1, headers.Length);
        var sb = new StringBuilder();
        sb.Append("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>""");
        sb.Append("""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">""");
        sb.Append($"<cols><col min=\"1\" max=\"{colCount}\" width=\"18\" customWidth=\"1\"/></cols><sheetData>");

        int rowNum = 1;
        sb.Append($"<row r=\"{rowNum}\">");
        AppendTextCell(sb, 1, rowNum, $"AGRIMAN — {reportTitle}", 1);
        sb.Append("</row>");
        rowNum++;

        sb.Append($"<row r=\"{rowNum}\">");
        AppendTextCell(sb, 1, rowNum, $"Generated (UTC): {DateTime.UtcNow:yyyy-MM-dd HH:mm:ss}", 0);
        sb.Append("</row>");
        rowNum += 2;

        if (headers.Length > 0)
        {
            sb.Append($"<row r=\"{rowNum}\">");
            for (int c = 0; c < headers.Length; c++)
            {
                AppendTextCell(sb, c + 1, rowNum, headers[c], 2);
            }
            sb.Append("</row>");
            rowNum++;
        }

        foreach (var row in rows)
        {
            sb.Append($"<row r=\"{rowNum}\">");
            for (int c = 0; c < row.Length; c++)
            {
                var val = row[c] ?? string.Empty;
                if (decimal.TryParse(val, NumberStyles.Number | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var num) &&
                    !val.StartsWith("0") || val == "0" || val == "0.00")
                {
                    if (decimal.TryParse(val, NumberStyles.Number | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out num))
                    {
                        var cellRef = $"{ColumnLetter(c + 1)}{rowNum}";
                        sb.Append($"<c r=\"{cellRef}\" s=\"3\"><v>{num.ToString(CultureInfo.InvariantCulture)}</v></c>");
                        continue;
                    }
                }
                AppendTextCell(sb, c + 1, rowNum, val, 0);
            }
            sb.Append("</row>");
            rowNum++;
        }

        sb.Append("</sheetData></worksheet>");
        return sb.ToString();
    }

    public static byte[] BuildPdfDocument(string reportTitle, string[] headers, List<string[]> rows)
    {
        const double pageWidth = 842.0; // A4 Landscape
        const double pageHeight = 595.0;
        const double marginX = 28.0;
        const double tableWidth = pageWidth - (marginX * 2);

        var pageStreams = new List<string>();
        var current = new StringBuilder();
        double y = pageHeight - 40.0;

        var visibleColCount = Math.Min(Math.Max(1, headers.Length), 12);
        var colWidth = tableWidth / visibleColCount;
        var maxChars = Math.Max(8, (int)(colWidth / 4.6));

        void StartPage(int pageNo)
        {
            if (current.Length > 0)
            {
                pageStreams.Add(current.ToString());
                current.Clear();
            }

            // Header bar
            current.Append("0.11 0.37 0.13 rg 28 540 786 34 re f\n");
            DrawPdfText(current, 40, 553, 12, bold: true, $"AGRIMAN - {reportTitle}", 1, 1, 1);
            DrawPdfText(current, 560, 554, 8, bold: false, $"Generated: {DateTime.UtcNow:yyyy-MM-dd HH:mm} UTC   |   Page {pageNo}", 0.9, 0.96, 0.9);
            y = 520.0;

            if (headers.Length > 0)
            {
                current.Append($"0.15 0.45 0.18 rg {Fmt(marginX)} {Fmt(y - 4)} {Fmt(tableWidth)} 18 re f\n");
                for (int c = 0; c < visibleColCount; c++)
                {
                    var x = marginX + (c * colWidth) + 4;
                    DrawPdfText(current, x, y + 1, 7, bold: true, Truncate(headers[c], maxChars), 1, 1, 1);
                }
                y -= 20.0;
            }
        }

        int pageNumber = 1;
        StartPage(pageNumber);

        if (rows.Count == 0)
        {
            DrawPdfText(current, marginX + 6, y, 9, bold: false, "No records matched the selected report filters.", 0.35, 0.35, 0.35);
        }
        else
        {
            int rowIdx = 0;
            foreach (var row in rows)
            {
                if (y < 42.0)
                {
                    pageNumber++;
                    StartPage(pageNumber);
                }

                if (rowIdx % 2 == 1)
                {
                    current.Append($"0.96 0.98 0.96 rg {Fmt(marginX)} {Fmt(y - 4)} {Fmt(tableWidth)} 15 re f\n");
                }

                for (int c = 0; c < visibleColCount && c < row.Length; c++)
                {
                    var x = marginX + (c * colWidth) + 4;
                    DrawPdfText(current, x, y, 7, bold: false, Truncate(row[c], maxChars), 0.12, 0.15, 0.12);
                }

                y -= 15.0;
                rowIdx++;
            }
        }

        if (current.Length > 0)
        {
            pageStreams.Add(current.ToString());
        }

        return AssemblePdfBytes(pageStreams, pageWidth, pageHeight);
    }

    private static byte[] AssemblePdfBytes(List<string> pageStreams, double width, double height)
    {
        var objects = new List<string>
        {
            "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
            string.Empty,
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

    private static void WriteZipEntry(ZipArchive archive, string entryPath, string content)
    {
        var entry = archive.CreateEntry(entryPath, CompressionLevel.Optimal);
        using var writer = new StreamWriter(entry.Open(), new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        writer.Write(content);
    }

    private static void AppendTextCell(StringBuilder sb, int colIndex, int rowIndex, string? value, int styleIndex)
    {
        var cellRef = $"{ColumnLetter(colIndex)}{rowIndex}";
        var escaped = SecurityElement.Escape(value ?? string.Empty);
        sb.Append($"<c r=\"{cellRef}\" s=\"{styleIndex}\" t=\"inlineStr\"><is><t>{escaped}</t></is></c>");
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

    private static string SanitizeSheetName(string title)
    {
        var clean = new string((title ?? "Report")
            .Where(ch => ch != ':' && ch != '\\' && ch != '/' && ch != '?' && ch != '*' && ch != '[' && ch != ']')
            .ToArray())
            .Trim();
        if (string.IsNullOrEmpty(clean)) clean = "Report";
        return clean.Length > 31 ? clean[..31] : clean;
    }

    private static void DrawPdfText(StringBuilder sb, double x, double y, int fontSize, bool bold, string text, double r, double g, double b)
    {
        var font = bold ? "/F2" : "/F1";
        sb.Append($"{Fmt(r)} {Fmt(g)} {Fmt(b)} rg BT {font} {fontSize} Tf {Fmt(x)} {Fmt(y)} Td ({EscapePdfText(text)}) Tj ET\n");
    }

    private static string EscapePdfText(string input)
    {
        var sb = new StringBuilder(input.Length + 8);
        foreach (var ch in input)
        {
            if (ch == '\\' || ch == '(' || ch == ')') sb.Append('\\').Append(ch);
            else if (ch >= 32 && ch <= 126) sb.Append(ch);
            else if (ch == '₹') sb.Append("Rs.");
            else sb.Append(' ');
        }
        return sb.ToString();
    }

    private static string Truncate(string? value, int maxLen)
    {
        var text = value ?? string.Empty;
        return text.Length <= maxLen ? text : text[..(Math.Max(1, maxLen - 2))] + "..";
    }

    private static string Fmt(double value) => value.ToString("0.##", CultureInfo.InvariantCulture);
}

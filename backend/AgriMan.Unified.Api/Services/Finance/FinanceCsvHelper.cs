using System.Text;

namespace FarmManagementApi.Services.Finance
{
    /// <summary>
    /// RFC 4180 CSV escaping with spreadsheet formula-injection (CSV injection) neutralization.
    /// Neutralizes values starting with =, +, -, @, \t, or \r so Excel / LibreOffice Calc / Google Sheets
    /// cannot execute injected formulas when users open exported financial CSVs.
    /// </summary>
    public static class FinanceCsvHelper
    {
        private static readonly char[] FormulaTriggerChars = { '=', '+', '-', '@', '\t', '\r' };

        public static string Escape(string? value)
        {
            if (string.IsNullOrEmpty(value))
                return string.Empty;

            var sanitized = value;

            // Neutralize leading formula trigger characters (including after leading spaces).
            var trimmedStart = sanitized.TrimStart(' ');
            if (trimmedStart.Length > 0 && Array.IndexOf(FormulaTriggerChars, trimmedStart[0]) >= 0)
            {
                sanitized = "'" + sanitized;
            }
            else if (Array.IndexOf(FormulaTriggerChars, sanitized[0]) >= 0)
            {
                sanitized = "'" + sanitized;
            }

            if (sanitized.Contains(',') || sanitized.Contains('"') || sanitized.Contains('\n') || sanitized.Contains('\r'))
            {
                return $"\"{sanitized.Replace("\"", "\"\"")}\"";
            }

            return sanitized;
        }

        /// <summary>
        /// Escapes and always quotes a CSV field after neutralizing spreadsheet formula triggers.
        /// </summary>
        public static string EscapeQuoted(string? value)
        {
            if (string.IsNullOrEmpty(value))
                return "\"\"";

            var sanitized = value;
            var trimmedStart = sanitized.TrimStart(' ');
            if ((trimmedStart.Length > 0 && Array.IndexOf(FormulaTriggerChars, trimmedStart[0]) >= 0)
                || Array.IndexOf(FormulaTriggerChars, sanitized[0]) >= 0)
            {
                sanitized = "'" + sanitized;
            }

            return $"\"{sanitized.Replace("\"", "\"\"")}\"";
        }
    }
}

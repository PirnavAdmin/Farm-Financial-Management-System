using System.Globalization;

namespace FarmManagementApi.Services.Finance
{
    /// <summary>
    /// Shared RFC 4180 CSV escaping helper with spreadsheet formula-injection (CSV injection) protection.
    /// Neutralizes values starting with =, +, -, @, \t, or \r (unless a valid signed numeric value)
    /// so Excel / LibreOffice Calc / Google Sheets cannot execute injected formulas.
    /// </summary>
    public static class FinanceCsvHelper
    {
        private static readonly char[] FormulaTriggerChars = { '=', '+', '-', '@', '\t', '\r' };

        private static string NeutralizeFormula(string value)
        {
            var trimmedStart = value.TrimStart(' ');
            var hasTrigger = (trimmedStart.Length > 0 && Array.IndexOf(FormulaTriggerChars, trimmedStart[0]) >= 0)
                || Array.IndexOf(FormulaTriggerChars, value[0]) >= 0;

            if (hasTrigger && !decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out _))
            {
                return "'" + value;
            }

            return value;
        }

        public static string Escape(object? raw)
        {
            if (raw == null) return string.Empty;
            var s = Convert.ToString(raw, CultureInfo.InvariantCulture) ?? string.Empty;
            if (s.Length == 0) return string.Empty;

            s = NeutralizeFormula(s);

            if (s.Contains(',') || s.Contains('"') || s.Contains('\n') || s.Contains('\r'))
            {
                return $"\"{s.Replace("\"", "\"\"")}\"";
            }

            return s;
        }

        /// <summary>
        /// Escapes and always quotes a CSV field after neutralizing spreadsheet formula triggers.
        /// </summary>
        public static string EscapeQuoted(object? raw)
        {
            if (raw == null) return "\"\"";
            var s = Convert.ToString(raw, CultureInfo.InvariantCulture) ?? string.Empty;
            if (s.Length == 0) return "\"\"";

            s = NeutralizeFormula(s);
            return $"\"{s.Replace("\"", "\"\"")}\"";
        }
    }
}

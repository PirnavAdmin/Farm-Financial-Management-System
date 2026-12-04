using System.Globalization;

namespace FarmManagementApi.Services.Finance
{
    /// <summary>
    /// Shared RFC-4180 CSV escaping helper with spreadsheet formula-injection protection.
    /// </summary>
    public static class FinanceCsvHelper
    {
        private static readonly char[] FormulaTriggerChars = { '=', '+', '-', '@', '\t', '\r' };

        public static string Escape(object? raw)
        {
            if (raw == null) return string.Empty;
            var s = Convert.ToString(raw, CultureInfo.InvariantCulture) ?? string.Empty;
            if (s.Length == 0) return string.Empty;

            // Neutralize leading spreadsheet formula characters unless it's a valid signed numeric value.
            var trimmedStart = s.TrimStart();
            if (trimmedStart.Length > 0 &&
                Array.IndexOf(FormulaTriggerChars, trimmedStart[0]) >= 0 &&
                !decimal.TryParse(s, NumberStyles.Number, CultureInfo.InvariantCulture, out _))
            {
                s = "'" + s;
            }

            if (s.Contains(',') || s.Contains('"') || s.Contains('\n') || s.Contains('\r'))
            {
                return $"\"{s.Replace("\"", "\"\"")}\"";
            }

            return s;
        }
    }
}

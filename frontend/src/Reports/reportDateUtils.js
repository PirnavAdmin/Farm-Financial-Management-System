const MONTH_LOOKUP = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12
};

const MONTH_NAME_REGEX = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const MONTH_ONLY_RE = new RegExp(`^${MONTH_NAME_REGEX}$`, 'i');
const MONTH_YEAR_NAMED_RE = new RegExp(`^${MONTH_NAME_REGEX}[-\\s/]+\\d{4}$`, 'i');

export function isValidCalendarDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

function pad2(num) {
  return String(num).padStart(2, '0');
}

function getISTParts(dateObj) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(dateObj);
    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    if (!map.year || !map.month || !map.day) return null;
    return {
      year: map.year,
      month: map.month,
      day: map.day
    };
  } catch {
    return {
      year: String(dateObj.getFullYear()),
      month: pad2(dateObj.getMonth() + 1),
      day: pad2(dateObj.getDate())
    };
  }
}

export function getTodayIST() {
  const parts = getISTParts(new Date());
  return parts
    ? `${parts.year}-${parts.month}-${parts.day}`
    : new Date().toISOString().slice(0, 10);
}

function isNonFullDateValue(trimmed) {
  if (!trimmed || trimmed === '—' || trimmed === '-') return true;
  if (MONTH_ONLY_RE.test(trimmed)) return true;
  if (MONTH_YEAR_NAMED_RE.test(trimmed)) return true;
  if (/^\d{4}$/.test(trimmed)) return true; // Year-only e.g. 2026
  if (/^\d{4}[-/]\d{1,2}$/.test(trimmed)) return true; // Year-Month or short FY e.g. 2026-11 or 2025-26
  if (/^\d{1,2}[-/]\d{4}$/.test(trimmed)) return true; // Month/Year e.g. 11/2026
  if (/^(?:fy\s*)?\d{4}\s*[-–]\s*\d{2,4}$/i.test(trimmed)) return true; // Financial year e.g. 2025-2026
  return false;
}

function extractDateParts(value) {
  if (value === undefined || value === null || value === '') return null;
  if (value instanceof Date) {
    return getISTParts(value);
  }

  const trimmed = String(value).trim();
  if (isNonFullDateValue(trimmed)) return null;

  // 1. ISO date or datetime: YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss(.sss)?(Z|+HH:MM)?
  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i
  );
  if (isoMatch) {
    const [, yStr, mStr, dStr, , , , tz] = isoMatch;
    if (!tz) {
      // Date-only or timezone-naive datetime: preserve exact calendar date without timezone shift
      if (isValidCalendarDate(yStr, mStr, dStr)) {
        return { year: yStr, month: pad2(mStr), day: pad2(dStr) };
      }
      return null;
    }
    const parsed = new Date(trimmed);
    return getISTParts(parsed);
  }

  // 2. Numeric DD/MM/YYYY or DD-MM-YYYY
  const dmyNumMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyNumMatch) {
    const [, dStr, mStr, yStr] = dmyNumMatch;
    if (isValidCalendarDate(yStr, mStr, dStr)) {
      return { year: yStr, month: pad2(mStr), day: pad2(dStr) };
    }
    return null;
  }

  // 3. Day Month Year (e.g. "21 December 2026", "21 Dec 2026", "21-Dec-2026")
  const dmyNamedMatch = trimmed.match(/^(\d{1,2})[-\s]+([A-Za-z]+)[,-\s]+(\d{4})$/);
  if (dmyNamedMatch) {
    const [, dStr, mName, yStr] = dmyNamedMatch;
    const mNum = MONTH_LOOKUP[mName.toLowerCase()];
    if (mNum && isValidCalendarDate(yStr, mNum, dStr)) {
      return { year: yStr, month: pad2(mNum), day: pad2(dStr) };
    }
    return null;
  }

  // 4. Month Day, Year (e.g. "December 21, 2026", "Dec 21 2026")
  const mdyNamedMatch = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdyNamedMatch) {
    const [, mName, dStr, yStr] = mdyNamedMatch;
    const mNum = MONTH_LOOKUP[mName.toLowerCase()];
    if (mNum && isValidCalendarDate(yStr, mNum, dStr)) {
      return { year: yStr, month: pad2(mNum), day: pad2(dStr) };
    }
    return null;
  }

  return null;
}

/**
 * Formats any full date (YYYY-MM-DD, ISO timestamp, DD/MM/YYYY, "21 December 2026", "21 Dec 2026")
 * into DD/MM/YYYY without timezone shifts on date-only strings.
 * Preserves month-only, month/year, and year-only values unchanged.
 */
export function formatDateDDMMYYYY(value) {
  if (value === undefined || value === null || String(value).trim() === '') return '—';
  const parts = extractDateParts(value);
  if (parts) {
    return `${parts.day}/${parts.month}/${parts.year}`;
  }
  return String(value).trim();
}

/**
 * Parses a full date value into backend API YYYY-MM-DD format, or '' if empty/invalid.
 */
export function parseDateToISO(value) {
  const parts = extractDateParts(value);
  if (!parts) return '';
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Strictly parses user-entered DD/MM/YYYY (or DD-MM-YYYY) or YYYY-MM-DD into YYYY-MM-DD.
 */
export function parseDisplayDateInput(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return '';
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    return '';
  }
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const [, y, m, d] = iso;
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${m}-${d}`;
    }
  }
  return '';
}

/**
 * Formats a timestamp as "DD/MM/YYYY at HH:MM AM/PM" in Asia/Kolkata, keeping time visible.
 */
export function formatTimestampDDMMYYYY(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput || '—');
  const datePart = formatDateDDMMYYYY(d);
  let timePart = '';
  try {
    timePart = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(d);
  } catch {
    timePart = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  return `${datePart} at ${timePart}`;
}

const FULL_DATE_COLUMN_KEYS = new Set([
  'date',
  'dueDate',
  'purchaseDate',
  'invoiceDate',
  'billDate',
  'transactionDate',
  'issueDate'
]);

export function isFullDateColumn(col) {
  if (!col) return false;
  return Boolean(col.isDate) || FULL_DATE_COLUMN_KEYS.has(col.key);
}

/**
 * Builds consistent applied-filter pill items using DD/MM/YYYY for date filters.
 */
export function buildAppliedFilterPills(reportMeta, appliedFilters = {}, translate = (s) => s) {
  const filterConfig = reportMeta?.filterConfig || [];
  return filterConfig.map((cfg) => {
    const rawVal = appliedFilters?.[cfg.key];
    let displayValue;
    if (cfg.type === 'date') {
      if (rawVal) {
        displayValue = formatDateDDMMYYYY(rawVal);
      } else {
        displayValue = translate(cfg.allowAllDates ? 'All Dates' : 'All');
      }
    } else {
      displayValue = rawVal ? String(rawVal) : translate('All');
    }
    return {
      key: cfg.key,
      label: translate(cfg.label),
      value: displayValue
    };
  });
}

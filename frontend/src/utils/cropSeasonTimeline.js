const MS_PER_DAY = 86400000;

/**
 * Parse a date string or Date object into a timezone-safe calendar date tuple.
 * Supports ISO/YYYY-MM-DD (including timestamps) and DD-MM-YYYY / DD/MM/YYYY.
 */
export function parseCalendarDate(value) {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return {
      year: value.getFullYear(),
      month: value.getMonth() + 1,
      day: value.getDate()
    };
  }

  if (
    typeof value === 'object' &&
    Number.isInteger(value.year) &&
    Number.isInteger(value.month) &&
    Number.isInteger(value.day)
  ) {
    const check = new Date(Date.UTC(value.year, value.month - 1, value.day));
    if (
      check.getUTCFullYear() === value.year &&
      check.getUTCMonth() === value.month - 1 &&
      check.getUTCDate() === value.day
    ) {
      return { year: value.year, month: value.month, day: value.day };
    }
    return null;
  }

  const raw = String(value).trim();
  if (!raw) return null;

  let year;
  let month;
  let day;

  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s].*)?$/);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate()
    };
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Format any valid date value as DD-MM-YYYY, or "—" if missing/invalid.
 */
export function formatDateDDMMYYYY(value) {
  const cal = parseCalendarDate(value);
  if (!cal) return '—';
  return `${String(cal.day).padStart(2, '0')}-${String(cal.month).padStart(2, '0')}-${String(cal.year).padStart(4, '0')}`;
}

/**
 * Format any valid date value as YYYY-MM-DD for HTML <input type="date">.
 */
export function formatDateInputYYYYMMDD(value) {
  const cal = parseCalendarDate(value);
  if (!cal) return '';
  return `${String(cal.year).padStart(4, '0')}-${String(cal.month).padStart(2, '0')}-${String(cal.day).padStart(2, '0')}`;
}

/**
 * Get today's local calendar date as { year, month, day }.
 */
export function getTodayCalendarDate(now = new Date()) {
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate()
  };
}

function toUtcDayNumber(cal) {
  return Math.floor(Date.UTC(cal.year, cal.month - 1, cal.day) / MS_PER_DAY);
}

/**
 * Compare two calendar dates safely without timezone drift.
 * Returns -1 if a < b, 0 if a === b, 1 if a > b, or null if either is invalid.
 */
export function compareCalendarDates(aInput, bInput) {
  const a = parseCalendarDate(aInput);
  const b = parseCalendarDate(bInput);
  if (!a || !b) return null;
  const aNum = toUtcDayNumber(a);
  const bNum = toUtcDayNumber(b);
  if (aNum < bNum) return -1;
  if (aNum > bNum) return 1;
  return 0;
}

/**
 * Parse currency/amount text like "₹ 3,80,000" or "8500" into a finite number, or null if invalid.
 */
export function parseAmountValue(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace(/[₹,\s]/g, '').trim();
  if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parse leading numeric quantity from fields like "10 Acres" or "140 Quintals".
 * Returns null if the string does not start with a valid number.
 */
export function parseLeadingNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const match = String(value).trim().match(/^(-?\d+(?:\.\d+)?)(?:\s.*)?$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

function addMonthsClamped(cal, monthsToAdd) {
  const totalMonths = cal.year * 12 + (cal.month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return {
    year: targetYear,
    month: targetMonth,
    day: Math.min(cal.day, maxDay)
  };
}

/**
 * Calculate exact calendar months and remaining days between startInput and endInput.
 * Returns null if either date is invalid or endInput < startInput.
 */
export function calculateCalendarDuration(startInput, endInput) {
  const start = parseCalendarDate(startInput);
  const end = parseCalendarDate(endInput);
  if (!start || !end) return null;

  const startDayNum = toUtcDayNumber(start);
  const endDayNum = toUtcDayNumber(end);
  if (endDayNum < startDayNum) return null;

  let months = (end.year - start.year) * 12 + (end.month - start.month);
  let anchor = addMonthsClamped(start, months);

  if (toUtcDayNumber(anchor) > endDayNum) {
    months -= 1;
    anchor = addMonthsClamped(start, months);
  }

  const days = endDayNum - toUtcDayNumber(anchor);
  return { months, days };
}

/**
 * Format { months, days } into human-readable "X months, Y days" text.
 */
export function formatMonthsAndDays(duration) {
  if (!duration) return '—';
  const { months, days } = duration;
  const parts = [];
  if (months > 0) {
    parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  }
  if (days > 0 || parts.length === 0) {
    parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  }
  return parts.join(', ');
}

/**
 * Calculate Crop Duration from sowingDate to expectedHarvestDate.
 */
export function getCropDurationText(sowingDate, expectedHarvestDate) {
  const duration = calculateCalendarDuration(sowingDate, expectedHarvestDate);
  return duration ? formatMonthsAndDays(duration) : '—';
}

/**
 * Calculate Time Remaining from today until expectedHarvestDate, respecting Harvested status.
 */
export function getTimeRemainingInfo(expectedHarvestDate, status, todayDate = new Date()) {
  const normalizedStatus = String(status || '').trim().toLowerCase();
  if (normalizedStatus === 'harvested' || normalizedStatus === 'completed') {
    return { text: 'Completed', state: 'completed' };
  }

  const harvest = parseCalendarDate(expectedHarvestDate);
  if (!harvest) {
    return { text: '—', state: 'missing' };
  }

  const today = getTodayCalendarDate(todayDate);
  const harvestDayNum = toUtcDayNumber(harvest);
  const todayDayNum = toUtcDayNumber(today);

  if (harvestDayNum < todayDayNum) {
    const overdue = calculateCalendarDuration(harvest, today);
    return {
      text: `Overdue by ${formatMonthsAndDays(overdue)}`,
      state: 'overdue'
    };
  }

  const remaining = calculateCalendarDuration(today, harvest);
  return {
    text: formatMonthsAndDays(remaining),
    state: remaining && remaining.months === 0 && remaining.days === 0 ? 'due-today' : 'upcoming'
  };
}

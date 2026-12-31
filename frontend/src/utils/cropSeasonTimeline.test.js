import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCalendarDate,
  formatDateDDMMYYYY,
  formatDateInputYYYYMMDD,
  calculateCalendarDuration,
  formatMonthsAndDays,
  getCropDurationText,
  getTimeRemainingInfo,
  compareCalendarDates,
  parseAmountValue,
  parseLeadingNumber
} from './cropSeasonTimeline.js';

test('formats dates in DD-MM-YYYY and handles missing or invalid values', () => {
  assert.equal(formatDateDDMMYYYY('2024-11-06'), '06-11-2024');
  assert.equal(formatDateDDMMYYYY('2026-02-23T00:00:00'), '23-02-2026');
  assert.equal(formatDateDDMMYYYY('06-11-2024'), '06-11-2024');
  assert.equal(formatDateDDMMYYYY('23/02/2026'), '23-02-2026');
  assert.equal(formatDateDDMMYYYY(''), '—');
  assert.equal(formatDateDDMMYYYY(null), '—');
  assert.equal(formatDateDDMMYYYY(undefined), '—');
  assert.equal(formatDateDDMMYYYY('31-02-2025'), '—');
  assert.equal(parseCalendarDate('invalid'), null);
});

test('formats date input strings for HTML date inputs', () => {
  assert.equal(formatDateInputYYYYMMDD('06-11-2024'), '2024-11-06');
  assert.equal(formatDateInputYYYYMMDD('2026-02-23T00:00:00Z'), '2026-02-23');
  assert.equal(formatDateInputYYYYMMDD(''), '');
});

test('calculates multi-month and multi-year crop durations accurately', () => {
  assert.equal(getCropDurationText('06-11-2024', '23-02-2026'), '15 months, 17 days');
  assert.equal(getCropDurationText('2025-06-15', '2025-11-20'), '5 months, 5 days');
  assert.equal(getCropDurationText('2025-01-10', '2025-04-22'), '3 months, 12 days');
  assert.equal(getCropDurationText('2025-06-15', '2025-09-15'), '3 months');
  assert.equal(getCropDurationText('2025-06-01', '2025-06-20'), '19 days');
  assert.equal(getCropDurationText('2025-06-01', '2025-06-01'), '0 days');
});

test('handles month-end clamping and leap years without negative days', () => {
  assert.deepEqual(calculateCalendarDuration('2025-01-31', '2025-02-28'), { months: 1, days: 0 });
  assert.deepEqual(calculateCalendarDuration('2025-01-31', '2025-03-01'), { months: 1, days: 1 });
  assert.deepEqual(calculateCalendarDuration('2024-01-31', '2024-02-29'), { months: 1, days: 0 });
  assert.deepEqual(calculateCalendarDuration('2024-01-31', '2024-03-01'), { months: 1, days: 1 });
  assert.equal(formatMonthsAndDays({ months: 1, days: 5 }), '1 month, 5 days');
  assert.equal(formatMonthsAndDays({ months: 1, days: 1 }), '1 month, 1 day');
});

test('returns missing dash when required dates are absent or inverted', () => {
  assert.equal(getCropDurationText('', '2026-02-23'), '—');
  assert.equal(getCropDurationText('2024-11-06', ''), '—');
  assert.equal(getCropDurationText('2026-02-23', '2024-11-06'), '—');
});

test('calculates Time Remaining for upcoming, due-today, overdue, harvested, and missing dates', () => {
  const today = new Date(2026, 0, 18); // 18-01-2026
  assert.deepEqual(getTimeRemainingInfo('2026-02-23', 'In Progress', today), {
    text: '1 month, 5 days',
    state: 'upcoming'
  });

  assert.deepEqual(getTimeRemainingInfo('2026-01-18', 'In Progress', today), {
    text: '0 days',
    state: 'due-today'
  });

  assert.deepEqual(getTimeRemainingInfo('2026-01-05', 'In Progress', today), {
    text: 'Overdue by 13 days',
    state: 'overdue'
  });

  assert.deepEqual(getTimeRemainingInfo('2025-11-28', 'In Progress', new Date(2026, 11, 9)), {
    text: 'Overdue by 12 months, 11 days',
    state: 'overdue'
  });

  assert.deepEqual(getTimeRemainingInfo('2025-11-20', 'Harvested', today), {
    text: 'Completed',
    state: 'completed'
  });

  assert.deepEqual(getTimeRemainingInfo('', 'Harvested', today), {
    text: 'Completed',
    state: 'completed'
  });

  assert.deepEqual(getTimeRemainingInfo('', 'In Progress', today), {
    text: '—',
    state: 'missing'
  });
});

test('compares calendar dates and parses amounts/leading quantities safely', () => {
  assert.equal(compareCalendarDates('2025-06-15', '2025-11-20'), -1);
  assert.equal(compareCalendarDates('2025-11-20', '2025-06-15'), 1);
  assert.equal(compareCalendarDates('15-06-2025', '2025-06-15'), 0);
  assert.equal(compareCalendarDates('', '2025-06-15'), null);

  assert.equal(parseAmountValue('₹ 3,80,000'), 380000);
  assert.equal(parseAmountValue('-500'), -500);
  assert.equal(parseAmountValue('abc'), null);

  assert.equal(parseLeadingNumber('10 Acres'), 10);
  assert.equal(parseLeadingNumber('12.5 Quintals'), 12.5);
  assert.equal(parseLeadingNumber('-2 Acres'), -2);
  assert.equal(parseLeadingNumber('Acres'), null);
});

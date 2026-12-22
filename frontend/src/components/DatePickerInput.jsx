import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLocalization } from '../LocalizationContext.jsx';
import {
  formatDateDDMMYYYY,
  getTodayIST,
  parseDisplayDateInput
} from '../Reports/reportDateUtils.js';
import './DatePickerInput.css';

const CALENDAR_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const CALENDAR_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toYMD(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getInitialViewParts(value, todayIso) {
  const source = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : todayIso;
  const [y, m] = source.split('-').map(Number);
  return {
    year: y || Number(todayIso.slice(0, 4)),
    month: (m ? m - 1 : Number(todayIso.slice(5, 7)) - 1)
  };
}

export default function DatePickerInput({
  id,
  value = '',
  onChange,
  max,
  min,
  placeholder = 'DD/MM/YYYY',
  ariaLabel,
  className = '',
  disabled = false,
  disabledDisplayText = '',
  ariaInvalid = false,
  ariaDescribedBy,
  onInvalidInput,
  clearLabel = 'Clear'
}) {
  const { t } = useLocalization();
  const containerRef = useRef(null);
  const todayIso = getTodayIST();

  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [calOpen, setCalOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [viewYear, setViewYear] = useState(() => getInitialViewParts(value, todayIso).year);
  const [viewMonth, setViewMonth] = useState(() => getInitialViewParts(value, todayIso).month);

  useEffect(() => {
    if (!calOpen) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setCalOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setCalOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [calOpen]);

  const formattedValue = value ? formatDateDDMMYYYY(value) : '';
  const isEditingActive = isEditing && !disabled;
  const isPopoverOpen = calOpen && !disabled;
  const displayValue = disabled && disabledDisplayText
    ? disabledDisplayText
    : isEditingActive
    ? draftText
    : formattedValue;

  const isDateDisabled = (iso) => {
    if (!iso) return false;
    if (max && iso > max) return true;
    if (min && iso < min) return true;
    return false;
  };

  const commitTextValue = (raw) => {
    if (disabled) return;
    const trimmed = String(raw || '').trim();
    if (!trimmed) {
      if (value) onChange?.('');
      return;
    }
    const iso = parseDisplayDateInput(trimmed);
    if (iso && !isDateDisabled(iso)) {
      if (iso !== value) onChange?.(iso);
      return;
    }
    onInvalidInput?.(trimmed);
  };

  const handleInputFocus = () => {
    if (disabled) return;
    setDraftText(formattedValue);
    setIsEditing(true);
  };

  const handleInputChange = (e) => {
    if (disabled) return;
    const raw = e.target.value;
    setDraftText(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      if (value) onChange?.('');
      return;
    }
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed) || /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const iso = parseDisplayDateInput(trimmed);
      if (iso && !isDateDisabled(iso)) {
        onChange?.(iso);
      } else {
        onInvalidInput?.(trimmed);
      }
    }
  };

  const handleInputBlur = () => {
    commitTextValue(draftText);
    setIsEditing(false);
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitTextValue(draftText);
      setIsEditing(false);
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      e.currentTarget.blur();
    }
  };

  const toggleCalendar = () => {
    if (disabled) return;
    if (!calOpen) {
      const parts = getInitialViewParts(value, todayIso);
      setViewYear(parts.year);
      setViewMonth(parts.month);
      if (containerRef.current && typeof window !== 'undefined') {
        const rect = containerRef.current.getBoundingClientRect();
        setAlignRight(rect.left + 296 > window.innerWidth - 12 && rect.right >= 296);
      } else {
        setAlignRight(false);
      }
      setCalOpen(true);
    } else {
      setCalOpen(false);
    }
  };

  const handleDaySelect = (iso) => {
    if (isDateDisabled(iso)) return;
    setIsEditing(false);
    setDraftText(formatDateDDMMYYYY(iso));
    setCalOpen(false);
    onChange?.(iso);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    setIsEditing(false);
    setDraftText('');
    setCalOpen(false);
    onChange?.('');
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const calendarCells = useMemo(() => {
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({ day, iso: toYMD(viewYear, viewMonth, day) });
    }
    return cells;
  }, [daysInMonth, firstWeekday, viewMonth, viewYear]);

  const currentYear = Number(todayIso.slice(0, 4));
  const yearOptions = useMemo(() => {
    const minY = min ? Math.min(currentYear - 20, Number(min.slice(0, 4))) : currentYear - 20;
    const maxY = max ? Math.max(currentYear + 5, Number(max.slice(0, 4))) : currentYear + 5;
    const arr = [];
    for (let y = minY; y <= maxY; y += 1) arr.push(y);
    return arr;
  }, [currentYear, max, min]);

  const todayDisabled = isDateDisabled(todayIso);

  return (
    <div
      ref={containerRef}
      className={`ag-dp-wrap ${isPopoverOpen ? 'open' : ''} ${disabled ? 'disabled' : ''} ${ariaInvalid ? 'invalid' : ''} ${className}`.trim()}
    >
      <div className="ag-dp-control">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className="ag-dp-input"
          placeholder={placeholder}
          value={displayValue}
          disabled={disabled}
          aria-label={ariaLabel || placeholder}
          aria-invalid={ariaInvalid ? 'true' : undefined}
          aria-describedby={ariaDescribedBy || undefined}
          onFocus={handleInputFocus}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          onKeyDown={handleInputKeyDown}
        />
        {value && !disabled && (
          <button
            type="button"
            className="ag-dp-clear-btn"
            onClick={handleClear}
            aria-label={t('Clear date')}
            title={t(clearLabel)}
          >
            <X size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="ag-dp-cal-btn"
          onClick={toggleCalendar}
          disabled={disabled}
          aria-label={t('Open calendar')}
          aria-expanded={isPopoverOpen}
          title={disabled ? disabledDisplayText || t('Disabled') : t('Select date (DD/MM/YYYY)')}
        >
          <Calendar size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {isPopoverOpen && (
        <div
          className={`ag-dp-popover ${alignRight ? 'align-right' : ''}`}
          role="dialog"
          aria-label={t('Select date')}
        >
          <div className="ag-dp-cal-header">
            <button
              type="button"
              className="ag-dp-nav-btn"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewYear((y) => y - 1);
                  setViewMonth(11);
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              aria-label={t('Previous month')}
            >
              <ChevronLeft size={15} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <div className="ag-dp-month-year">
              <select
                className="ag-dp-select"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                aria-label={t('Month')}
              >
                {CALENDAR_MONTHS.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {t(mName)}
                  </option>
                ))}
              </select>
              <select
                className="ag-dp-select"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                aria-label={t('Year')}
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="ag-dp-nav-btn"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewYear((y) => y + 1);
                  setViewMonth(0);
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              aria-label={t('Next month')}
            >
              <ChevronRight size={15} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>

          <div className="ag-dp-weekdays">
            {CALENDAR_WEEKDAYS.map((wd) => (
              <span key={wd} className="ag-dp-weekday">
                {t(wd)}
              </span>
            ))}
          </div>

          <div className="ag-dp-grid">
            {calendarCells.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} className="ag-dp-empty" />;
              const isSelected = value === cell.iso;
              const isToday = cell.iso === todayIso;
              const cellDisabled = isDateDisabled(cell.iso);
              const cls = [
                'ag-dp-day',
                isToday ? 'today' : '',
                isSelected ? 'selected' : '',
                cellDisabled ? 'disabled' : ''
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={cls}
                  disabled={cellDisabled}
                  onClick={() => handleDaySelect(cell.iso)}
                  aria-label={formatDateDDMMYYYY(cell.iso)}
                  aria-pressed={isSelected}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="ag-dp-footer">
            <button
              type="button"
              className="ag-dp-footer-btn secondary"
              onClick={handleClear}
            >
              {t(clearLabel)}
            </button>
            <button
              type="button"
              className="ag-dp-footer-btn primary"
              disabled={todayDisabled}
              onClick={() => handleDaySelect(todayIso)}
            >
              {t('Today')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

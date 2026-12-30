import React, { useEffect, useRef, useState } from 'react';
import {
  formatDateDDMMYYYY,
  formatDateInputYYYYMMDD,
  parseCalendarDate
} from '../../utils/cropSeasonTimeline';
import './WorkDateInput.css';

/**
 * Work Date input that displays and accepts DD-MM-YYYY while storing/emitting
 * canonical YYYY-MM-DD values (or raw invalid text until corrected/validated).
 */
export default function WorkDateInput({
  value = '',
  onChange,
  className = '',
  wrapClassName = '',
  placeholder = 'DD-MM-YYYY',
  ariaLabel = 'Work Date (DD-MM-YYYY)',
  disabled = false
}) {
  const nativePickerRef = useRef(null);
  const [textValue, setTextValue] = useState(() => {
    const parsed = parseCalendarDate(value);
    return parsed ? formatDateDDMMYYYY(parsed) : (value || '');
  });

  useEffect(() => {
    if (!value) {
      setTextValue('');
      return;
    }
    const parsedValue = parseCalendarDate(value);
    if (!parsedValue) return;
    const normalizedExternal = formatDateInputYYYYMMDD(parsedValue);
    const parsedCurrent = parseCalendarDate(textValue);
    const normalizedCurrent = parsedCurrent ? formatDateInputYYYYMMDD(parsedCurrent) : '';
    if (normalizedExternal !== normalizedCurrent) {
      setTextValue(formatDateDDMMYYYY(parsedValue));
    }
  }, [value]);

  const handleTextChange = (e) => {
    const raw = e.target.value;
    setTextValue(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange?.('');
      return;
    }
    const parsed = parseCalendarDate(trimmed);
    if (parsed) {
      onChange?.(formatDateInputYYYYMMDD(parsed));
    } else {
      onChange?.(trimmed);
    }
  };

  const handleBlur = () => {
    const trimmed = textValue.trim();
    if (!trimmed) {
      setTextValue('');
      return;
    }
    const parsed = parseCalendarDate(trimmed);
    if (parsed) {
      const formatted = formatDateDDMMYYYY(parsed);
      setTextValue(formatted);
      onChange?.(formatDateInputYYYYMMDD(parsed));
    }
  };

  const openPicker = () => {
    if (disabled || !nativePickerRef.current) return;
    if (typeof nativePickerRef.current.showPicker === 'function') {
      try {
        nativePickerRef.current.showPicker();
        return;
      } catch {
        // Fallback for browsers that disallow showPicker in certain contexts
      }
    }
    nativePickerRef.current.focus();
    nativePickerRef.current.click();
  };

  const handleNativePickerChange = (e) => {
    const picked = e.target.value;
    if (!picked) {
      setTextValue('');
      onChange?.('');
      return;
    }
    const parsed = parseCalendarDate(picked);
    if (parsed) {
      setTextValue(formatDateDDMMYYYY(parsed));
      onChange?.(formatDateInputYYYYMMDD(parsed));
    }
  };

  const isoValue = formatDateInputYYYYMMDD(value);

  return (
    <div className={`lb-date-input-wrap ${wrapClassName}`.trim()}>
      <input
        type="text"
        inputMode="numeric"
        maxLength={10}
        className={`lb-date-text-input ${className}`.trim()}
        value={textValue}
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        onChange={handleTextChange}
        onBlur={handleBlur}
      />
      <button
        type="button"
        className="lb-date-picker-btn"
        onClick={openPicker}
        disabled={disabled}
        title="Open calendar picker"
        aria-label="Open calendar picker"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>
      <input
        ref={nativePickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="lb-date-native-hidden"
        value={isoValue}
        onChange={handleNativePickerChange}
      />
    </div>
  );
}

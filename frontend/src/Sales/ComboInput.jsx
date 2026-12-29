import { useEffect, useMemo, useRef, useState } from 'react';
import './ComboInput.css';

export default function ComboInput({ name, value, onChange, options, placeholder, required, disabled = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const normalizedOptions = useMemo(
    () =>
      (options || []).map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt }
          : { value: opt.value, label: opt.label || opt.value }
      ),
    [options]
  );

  const search = String(value || '').trim().toLowerCase();
  const visibleOptions = useMemo(() => {
    if (showAll || !search) return normalizedOptions;
    return normalizedOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(search) ||
        opt.value.toLowerCase().includes(search)
    );
  }, [normalizedOptions, search, showAll]);

  const handleSelect = (val) => {
    onChange({ target: { name, value: val } });
    setOpen(false);
  };

  return (
    <div className="sales-combo-wrap" ref={wrapRef}>
      <input
        type="text"
        className={`sales-combo-input${className ? ` ${className}` : ''}`}
        name={name}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        required={required}
        disabled={disabled}
        onFocus={() => {
          if (disabled) return;
          setShowAll(true);
          setOpen(true);
        }}
        onChange={(e) => {
          if (disabled) return;
          onChange(e);
          setShowAll(false);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'ArrowDown') {
            setShowAll(true);
            setOpen(true);
          }
        }}
      />
      <button
        type="button"
        className="sales-combo-toggle"
        tabIndex={-1}
        disabled={disabled}
        aria-label={`Toggle ${name} options`}
        onClick={() => {
          if (disabled) return;
          if (open) {
            setOpen(false);
          } else {
            setShowAll(true);
            setOpen(true);
          }
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && visibleOptions.length > 0 && (
        <div className="sales-combo-menu" role="listbox">
          {visibleOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={value === opt.value}
              className={`sales-combo-option${value === opt.value ? ' selected' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelect(opt.value);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

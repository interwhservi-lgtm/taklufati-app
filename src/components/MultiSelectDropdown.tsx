import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface MultiSelectOption<T extends string> {
  value: T;
  label: string;
}

interface MultiSelectDropdownProps<T extends string> {
  label: string;
  options: MultiSelectOption<T>[];
  selected: T[];
  allLabel: string;
  onToggle: (value: T) => void;
  onSelectAll: () => void;
}

export function MultiSelectDropdown<T extends string>({
  label,
  options,
  selected,
  allLabel,
  onToggle,
  onSelectAll,
}: MultiSelectDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const allSelected = selected.length === options.length;
  const summaryText = allSelected
    ? allLabel
    : options
        .filter((o) => selected.includes(o.value))
        .map((o) => o.label)
        .join('، ');

  return (
    <div ref={rootRef} className="relative inline-block max-w-full w-full sm:w-auto">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full sm:w-auto max-w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 transition-colors min-h-[40px] whitespace-nowrap"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 font-semibold shrink-0">{label}:</span>
          <span className="font-semibold text-slate-900 dark:text-white max-w-[150px] sm:max-w-[180px] truncate">
            {summaryText}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute start-0 mt-1.5 z-40 min-w-[200px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1.5 overflow-hidden"
        >
          <button
            type="button"
            onClick={onSelectAll}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 transition-colors"
          >
            <span>{allLabel}</span>
            {allSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
          </button>
          <div className="py-1">
            {options.map((opt) => {
              const checked = selected.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  onClick={() => onToggle(opt.value)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors ${
                    checked
                      ? 'bg-teal-50/70 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[2.75]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

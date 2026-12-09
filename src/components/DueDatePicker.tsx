import { useEffect, useRef } from 'react';
import { Calendar } from 'lucide-react';

export type DueTermKey = '2w' | '1m' | '2m' | '3m' | 'custom' | '';

export const DUE_DURATION_OPTIONS: { key: Exclude<DueTermKey, ''>; label: string }[] = [
  { key: '2w', label: '2 Weeks' },
  { key: '1m', label: '1 Month' },
  { key: '2m', label: '2 Months' },
  { key: '3m', label: '3 Months' },
  { key: 'custom', label: 'Custom' },
];

function getLocalTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds a standard duration (2w, 1m, 2m, 3m) to a YYYY-MM-DD date string using local calendar math.
 */
export function calculateDueDateFromTerm(baseDateStr: string | undefined, term: DueTermKey): string {
  if (!term || term === 'custom') return '';
  const source = baseDateStr && /^\d{4}-\d{2}-\d{2}$/.test(baseDateStr) ? baseDateStr : getLocalTodayYMD();
  const [y, m, d] = source.split('-').map(Number);

  if (term === '2w') {
    const dt = new Date(y, m - 1, d + 14);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  const monthsToAdd = term === '1m' ? 1 : term === '2m' ? 2 : 3;
  const targetMonthIndex = m - 1 + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  // Clamp day to last day of target month (e.g., Jan 31 + 1m -> Feb 28/29)
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const targetDay = Math.min(d, lastDayOfTargetMonth);

  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

export function formatDueDateLabel(dateStr?: string): string {
  if (!dateStr) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function isDueDateOverdue(dueDateStr?: string, isPaid?: boolean): boolean {
  if (!dueDateStr || isPaid || !/^\d{4}-\d{2}-\d{2}$/.test(dueDateStr)) return false;
  return dueDateStr < getLocalTodayYMD();
}

interface DueDatePickerProps {
  baseDate?: string;
  dueDate: string;
  dueTerm: string;
  onChange: (nextDueDate: string, nextDueTerm: string) => void;
  label?: string;
  accent?: 'blue' | 'emerald';
}

export function DueDatePicker({
  baseDate,
  dueDate,
  dueTerm,
  onChange,
  label = 'Payment Due Date',
  accent = 'blue',
}: DueDatePickerProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);

  // Recalculate automatically when baseDate changes while a standard duration is active
  useEffect(() => {
    if (dueTerm === '2w' || dueTerm === '1m' || dueTerm === '2m' || dueTerm === '3m') {
      const recalculated = calculateDueDateFromTerm(baseDate, dueTerm);
      if (recalculated && recalculated !== dueDate) {
        onChange(recalculated, dueTerm);
      }
    }
  }, [baseDate, dueTerm]);

  const handleOptionClick = (optKey: Exclude<DueTermKey, ''>) => {
    if (optKey === 'custom') {
      onChange(dueDate || baseDate || getLocalTodayYMD(), 'custom');
      window.setTimeout(() => {
        const el = dateInputRef.current;
        if (!el) return;
        el.focus();
        try {
          (el as any).showPicker?.();
        } catch {
          // showPicker not supported in some browsers
        }
      }, 20);
      return;
    }

    const nextDate = calculateDueDateFromTerm(baseDate, optKey);
    onChange(nextDate, optKey);
  };

  const activeBg =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
      : 'bg-[#3b82f6] text-white border-[#3b82f6] shadow-xs';

  const focusRing =
    accent === 'emerald'
      ? 'focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500'
      : 'focus:ring-2 focus:ring-[#3b82f6]/20 focus:border-[#3b82f6]';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider">
          {label} <span className="text-slate-400 font-normal">(Optional)</span>
        </label>
        {dueDate && (
          <button
            type="button"
            onClick={() => onChange('', '')}
            className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      {/* Standard Durations + Custom */}
      <div className="flex flex-wrap gap-1.5">
        {DUE_DURATION_OPTIONS.map((opt) => {
          const isSelected = dueTerm === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => handleOptionClick(opt.key)}
              className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                isSelected
                  ? activeBg
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Calendar Date Input */}
      <div className="relative">
        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={dateInputRef}
          type="date"
          value={dueDate}
          onChange={(e) => {
            const val = e.target.value;
            onChange(val, val ? 'custom' : '');
          }}
          className={`w-full pl-9 pr-3 py-2.5 border border-[#e2e8f0] rounded-xl text-xs sm:text-sm font-mono text-slate-900 bg-slate-50 focus:bg-white focus:outline-none ${focusRing}`}
        />
      </div>
    </div>
  );
}

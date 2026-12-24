import { Calendar, Info } from 'lucide-react';
import { DueSpanType } from '../types';

export type DueTermKey = DueSpanType | '';

export const DEFAULT_NEW_ENTITY_DUE_TERM: DueSpanType = '1m';
export const BACKFILL_EXISTING_ENTITY_DUE_TERM: DueSpanType = '3m';
export const BACKFILL_MISSING_DOC_DUE_DATE = '2027-01-31';

export const DUE_SPAN_OPTIONS: { key: DueSpanType; label: string }[] = [
  { key: '3m', label: '3 Months' },
  { key: '2m', label: '2 Months' },
  { key: '1m', label: '1 Month' },
  { key: '2w', label: '2 Weeks' },
  { key: '10d', label: '10 Days' },
  { key: 'custom', label: 'Custom (Days)' },
];

export function getLocalTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds a due date span (3m, 2m, 1m, 2w, 10d, or custom days) to a YYYY-MM-DD base date.
 */
export function calculateDueDateFromTerm(
  baseDateStr: string | undefined,
  term: DueTermKey | string | undefined,
  customDays?: number
): string {
  if (!term) return '';
  const source = baseDateStr && /^\d{4}-\d{2}-\d{2}$/.test(baseDateStr) ? baseDateStr : getLocalTodayYMD();
  const [y, m, d] = source.split('-').map(Number);

  if (term === '10d') {
    const dt = new Date(y, m - 1, d + 10);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  if (term === '2w') {
    const dt = new Date(y, m - 1, d + 14);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  if (term === 'custom') {
    const days = Number(customDays);
    if (!Number.isFinite(days) || days <= 0) return '';
    const dt = new Date(y, m - 1, d + Math.round(days));
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  if (term === '1m' || term === '2m' || term === '3m') {
    const monthsToAdd = term === '1m' ? 1 : term === '2m' ? 2 : 3;
    const targetMonthIndex = m - 1 + monthsToAdd;
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
    const targetDay = Math.min(d, lastDayOfTargetMonth);

    return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  }

  return '';
}

export function formatDueSpanLabel(term?: string, customDays?: number): string {
  if (!term) return '3 Months';
  if (term === 'custom') {
    const days = Number(customDays);
    return days > 0 ? `${Math.round(days)} Day${Math.round(days) === 1 ? '' : 's'}` : 'Custom Days';
  }
  const found = DUE_SPAN_OPTIONS.find((o) => o.key === term);
  return found ? found.label : term;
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

interface DueSpanSelectorProps {
  dueTerm: DueSpanType;
  dueTermDays: string;
  onChange: (nextTerm: DueSpanType, nextDays: string) => void;
  label?: string;
  accent?: 'blue' | 'emerald';
  isEditing?: boolean;
  docTypeLabel?: string; // e.g. 'invoices' | 'bills'
  compact?: boolean;
}

export function DueSpanSelector({
  dueTerm,
  dueTermDays,
  onChange,
  label = 'Due Date Span',
  accent = 'blue',
  isEditing = false,
  docTypeLabel = 'invoices',
  compact = false,
}: DueSpanSelectorProps) {
  const activeBg =
    accent === 'emerald'
      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
      : 'bg-[#3b82f6] text-white border-[#3b82f6] shadow-xs';

  const focusRing =
    accent === 'emerald'
      ? 'focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600'
      : 'focus:ring-2 focus:ring-[#3b82f6]/20 focus:border-[#3b82f6]';

  const iconColor = accent === 'emerald' ? 'text-emerald-600' : 'text-[#3b82f6]';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <Calendar className={`w-3.5 h-3.5 ${iconColor}`} />
          <span>{label}</span>
          <span className="text-red-500">*</span>
        </label>
        <span className="text-[11px] font-semibold text-slate-500">
          Selected:{' '}
          <span className="font-bold text-slate-800">
            {formatDueSpanLabel(dueTerm, Number(dueTermDays))}
          </span>
        </span>
      </div>

      <div className={`grid ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'} gap-1.5`}>
        {DUE_SPAN_OPTIONS.map((opt) => {
          const isSelected = dueTerm === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() =>
                onChange(
                  opt.key,
                  opt.key === 'custom' ? (dueTermDays && Number(dueTermDays) > 0 ? dueTermDays : '45') : ''
                )
              }
              className={`px-2 py-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer text-center ${
                isSelected
                  ? activeBg
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {dueTerm === 'custom' && (
        <div className="flex items-center gap-2 pt-0.5">
          <input
            type="number"
            min={1}
            max={3650}
            step={1}
            required
            value={dueTermDays}
            onChange={(e) => onChange('custom', e.target.value)}
            placeholder="Enter number of days (e.g. 45)"
            className={`flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-none ${focusRing}`}
          />
          <span className="text-xs font-bold text-slate-500 pr-1">Days from bill/invoice date</span>
        </div>
      )}

      {isEditing && (
        <div className="flex items-start gap-2 p-2.5 bg-amber-50/80 border border-amber-200/80 rounded-lg text-[11px] text-amber-800">
          <Info className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
          <span>
            Changes to the due date period apply only to newly created {docTypeLabel} going forward; existing {docTypeLabel} keep their original due dates.
          </span>
        </div>
      )}
    </div>
  );
}

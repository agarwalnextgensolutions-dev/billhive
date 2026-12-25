import { useState } from 'react';

export interface TrendBarDatum {
  key: string;
  label: string;
  positive: number; // Revenue / Cash Inflow
  negative: number; // Cost / Cash Outflow
  net: number;
}

interface FinanceTrendChartProps {
  title: string;
  positiveLabel: string;
  negativeLabel: string;
  data: TrendBarDatum[];
}

const fmtShort = (val: number) => {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

const fmtFull = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

export function FinanceTrendChart({
  title,
  positiveLabel,
  negativeLabel,
  data,
}: FinanceTrendChartProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.positive, d.negative, Math.abs(d.net)))
  );
  const hovered = data.find((d) => d.key === hoveredKey) || null;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">
            Hover or tap any bar for exact breakdown.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            {positiveLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            {negativeLabel}
          </span>
        </div>
      </div>

      {hovered && (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
          <span className="font-extrabold text-amber-300">{hovered.label}</span>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span className="text-emerald-300">
              {positiveLabel}: {fmtFull(hovered.positive)}
            </span>
            <span className="text-rose-300">
              {negativeLabel}: {fmtFull(hovered.negative)}
            </span>
            <span className={hovered.net >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              Net: {hovered.net >= 0 ? '+' : ''}
              {fmtFull(hovered.net)}
            </span>
          </div>
        </div>
      )}

      {data.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          No period data available for this selection.
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div
            className="flex items-end justify-between gap-2 sm:gap-3 h-56 px-2 pt-6 pb-2 border-b border-slate-200"
            style={{ minWidth: `${Math.max(520, data.length * 56)}px` }}
          >
            {data.map((d) => {
              const posPct = Math.max(d.positive > 0 ? 4 : 0, (d.positive / maxVal) * 100);
              const negPct = Math.max(d.negative > 0 ? 4 : 0, (d.negative / maxVal) * 100);
              const isActive = hoveredKey === d.key;
              return (
                <div
                  key={d.key}
                  onMouseEnter={() => setHoveredKey(d.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => setHoveredKey(isActive ? null : d.key)}
                  className={`flex-1 flex flex-col items-center justify-end h-full rounded-xl px-1 transition-colors cursor-pointer ${
                    isActive ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="text-[10px] font-mono font-bold mb-1 text-center whitespace-nowrap">
                    <span className={d.net >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                      {fmtShort(d.net)}
                    </span>
                  </div>
                  <div className="w-full flex items-end justify-center gap-1 h-40">
                    <div
                      className="w-3 sm:w-4 bg-emerald-500 rounded-t-md transition-all duration-300"
                      style={{ height: `${posPct}%` }}
                      title={`${positiveLabel}: ${fmtFull(d.positive)}`}
                    />
                    <div
                      className="w-3 sm:w-4 bg-rose-500 rounded-t-md transition-all duration-300"
                      style={{ height: `${negPct}%` }}
                      title={`${negativeLabel}: ${fmtFull(d.negative)}`}
                    />
                  </div>
                  <div className="text-[10px] font-bold text-slate-600 mt-1.5 text-center truncate w-full">
                    {d.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

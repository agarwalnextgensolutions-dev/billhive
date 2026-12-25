import {
  FinanceGranularity,
  YearBasis,
  formatFYLabel,
  getYearMonths,
} from '../utils/financeAnalyticsHelper';
import { formatMonthLabel } from '../utils/expenseFixedHelper';
import { ArrowDownUp, Search } from 'lucide-react';

export type FinanceSortKey =
  | 'period_asc'
  | 'period_desc'
  | 'net_desc'
  | 'net_asc'
  | 'inflow_desc'
  | 'outflow_desc';

interface FinanceFilterBarProps {
  granularity: FinanceGranularity;
  setGranularity: (g: FinanceGranularity) => void;
  yearBasis: YearBasis;
  setYearBasis: (b: YearBasis) => void;
  selectedYear: number | 'ALL';
  setSelectedYear: (y: number | 'ALL') => void;
  availableYears: number[];
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  fromDate: string;
  setFromDate: (d: string) => void;
  toDate: string;
  setToDate: (d: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchPlaceholder: string;
  streamFilter: string;
  setStreamFilter: (s: string) => void;
  streamOptions: { value: string; label: string }[];
  sortBy: FinanceSortKey;
  setSortBy: (s: FinanceSortKey) => void;
  onResetFilters: () => void;
}

export function FinanceFilterBar({
  granularity,
  setGranularity,
  yearBasis,
  setYearBasis,
  selectedYear,
  setSelectedYear,
  availableYears,
  selectedMonth,
  setSelectedMonth,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  searchQuery,
  setSearchQuery,
  searchPlaceholder,
  streamFilter,
  setStreamFilter,
  streamOptions,
  sortBy,
  setSortBy,
  onResetFilters,
}: FinanceFilterBarProps) {
  const monthOptions =
    selectedYear !== 'ALL' ? getYearMonths(selectedYear, yearBasis) : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
      {/* Row 1: Mode, Basis, Year & Month */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setGranularity('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                granularity === 'monthly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Monthly View
            </button>
            <button
              type="button"
              onClick={() => {
                setGranularity('annual');
                setSelectedMonth('ALL');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                granularity === 'annual'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Annual View
            </button>
          </div>

          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setYearBasis('fy')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                yearBasis === 'fy' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              FY (Apr–Mar)
            </button>
            <button
              type="button"
              onClick={() => setYearBasis('calendar')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                yearBasis === 'calendar' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Calendar (Jan–Dec)
            </button>
          </div>

          <select
            value={selectedYear === 'ALL' ? 'ALL' : String(selectedYear)}
            onChange={(e) => {
              const v = e.target.value;
              setSelectedYear(v === 'ALL' ? 'ALL' : parseInt(v, 10));
              setSelectedMonth('ALL');
            }}
            className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50 text-slate-800"
          >
            <option value="ALL">
              {yearBasis === 'fy' ? 'All Financial Years' : 'All Calendar Years'}
            </option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yearBasis === 'fy' ? formatFYLabel(yr) : `CY ${yr}`}
              </option>
            ))}
          </select>

          {granularity === 'monthly' && selectedYear !== 'ALL' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50 text-slate-800"
            >
              <option value="ALL">All Months</option>
              {monthOptions.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={onResetFilters}
          className="text-xs font-bold text-slate-500 hover:text-slate-800 underline cursor-pointer"
        >
          Reset Filters
        </button>
      </div>

      {/* Row 2: Search, Date Range, Stream Filter, Sort */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="From Date"
            className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl text-slate-700"
          />
        </div>

        <div>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="To Date"
            className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl text-slate-700"
          />
        </div>

        <select
          value={streamFilter}
          onChange={(e) => setStreamFilter(e.target.value)}
          className="px-2.5 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50 text-slate-700"
        >
          {streamOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 border border-slate-200 rounded-xl bg-slate-50 px-2.5">
          <ArrowDownUp className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as FinanceSortKey)}
            className="w-full py-2 text-xs font-bold bg-transparent text-slate-700 focus:outline-none"
          >
            <option value="period_asc">Period (Chronological)</option>
            <option value="period_desc">Period (Newest First)</option>
            <option value="net_desc">Net (Highest First)</option>
            <option value="net_asc">Net (Lowest First)</option>
            <option value="inflow_desc">Revenue / Inflow (High–Low)</option>
            <option value="outflow_desc">Cost / Outflow (High–Low)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

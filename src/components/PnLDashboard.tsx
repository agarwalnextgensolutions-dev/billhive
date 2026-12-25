import { useMemo, useState } from 'react';
import {
  AppUser,
  InformalInvoice,
  InformalPurchaseBill,
  Invoice,
  PurchaseBill,
  RentMonthlyRecord,
  SalaryMonthlyRecord,
  VariableExpenseCategory,
  VariableExpenseEntry,
} from '../types';
import {
  FinanceGranularity,
  YearBasis,
  computePnLAnalytics,
  getCurrentFinancialYearStartYear,
} from '../utils/financeAnalyticsHelper';
import { canUserExport } from '../utils/userHelper';
import { FinanceFilterBar, FinanceSortKey } from './FinanceFilterBar';
import { FinanceTrendChart } from './FinanceTrendChart';
import {
  FileSpreadsheet,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

interface PnLDashboardProps {
  invoices: Invoice[];
  purchaseBills: PurchaseBill[];
  informalInvoices: InformalInvoice[];
  informalBills: InformalPurchaseBill[];
  salaryRecords: SalaryMonthlyRecord[];
  rentRecords: RentMonthlyRecord[];
  variableEntries: Record<VariableExpenseCategory, VariableExpenseEntry[]>;
  currentUser?: AppUser | null;
}

const fmtCurrency = (val: number) => {
  const n = Number(val) || 0;
  const abs = Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return n < 0 ? `-₹${abs}` : `₹${abs}`;
};

const STREAM_OPTIONS = [
  { value: 'ALL', label: 'All Streams' },
  { value: 'S', label: 'Formal Sales (S)' },
  { value: 'IS', label: 'Informal Sell (IS)' },
  { value: 'P', label: 'Formal Purchases (P)' },
  { value: 'IP', label: 'Informal Purchase (IP)' },
  { value: 'EX_FIXED', label: 'Fixed Expenses (Salary & Rent)' },
  { value: 'EX_VARIABLE', label: 'Variable Expenses' },
];

export function PnLDashboard({
  invoices,
  purchaseBills,
  informalInvoices,
  informalBills,
  salaryRecords,
  rentRecords,
  variableEntries,
  currentUser = null,
}: PnLDashboardProps) {
  const canExport = canUserExport(currentUser, 'pnlDashboard');
  const currentFy = getCurrentFinancialYearStartYear();

  const [granularity, setGranularity] = useState<FinanceGranularity>('monthly');
  const [yearBasis, setYearBasis] = useState<YearBasis>('fy');
  const [selectedYear, setSelectedYear] = useState<number | 'ALL'>(currentFy);
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [streamFilter, setStreamFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<FinanceSortKey>('period_asc');
  const [gstMode, setGstMode] = useState<'net' | 'output_only'>('net');
  const [activeTab, setActiveTab] = useState<'summary' | 'transactions'>('summary');
  const [txSortDesc, setTxSortDesc] = useState<boolean>(true);

  const analytics = useMemo(
    () =>
      computePnLAnalytics(
        {
          invoices,
          purchaseBills,
          informalInvoices,
          informalBills,
          salaryRecords,
          rentRecords,
          variableEntries,
        },
        {
          granularity,
          yearBasis,
          selectedYear,
          selectedMonth,
          fromDate,
          toDate,
          gstMode,
        }
      ),
    [
      invoices,
      purchaseBills,
      informalInvoices,
      informalBills,
      salaryRecords,
      rentRecords,
      variableEntries,
      granularity,
      yearBasis,
      selectedYear,
      selectedMonth,
      fromDate,
      toDate,
      gstMode,
    ]
  );

  const sortedPeriodRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = analytics.periodRows.filter(
      (r) => !q || r.periodLabel.toLowerCase().includes(q) || r.periodKey.includes(q)
    );
    return [...rows].sort((a, b) => {
      if (sortBy === 'period_desc') return b.periodKey.localeCompare(a.periodKey);
      if (sortBy === 'net_desc') return b.netPnL - a.netPnL;
      if (sortBy === 'net_asc') return a.netPnL - b.netPnL;
      if (sortBy === 'inflow_desc') return b.totalRevenueSide - a.totalRevenueSide;
      if (sortBy === 'outflow_desc') return b.totalCostSide - a.totalCostSide;
      return a.periodKey.localeCompare(b.periodKey);
    });
  }, [analytics.periodRows, searchQuery, sortBy]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analytics.transactions
      .filter((t) => {
        const matchesStream =
          streamFilter === 'ALL'
            ? true
            : streamFilter === 'EX_FIXED'
              ? t.stream === 'EX_SALARY' || t.stream === 'EX_RENT'
              : streamFilter === 'EX_VARIABLE'
                ? t.stream.startsWith('EX_') && t.stream !== 'EX_SALARY' && t.stream !== 'EX_RENT'
                : t.stream === streamFilter;
        const matchesQ =
          !q ||
          t.partyOrTitle.toLowerCase().includes(q) ||
          t.reference.toLowerCase().includes(q) ||
          t.streamLabel.toLowerCase().includes(q) ||
          t.date.includes(q);
        return matchesStream && matchesQ;
      })
      .sort((a, b) => {
        if (sortBy === 'net_desc' || sortBy === 'inflow_desc' || sortBy === 'outflow_desc') {
          return b.grossAmount - a.grossAmount;
        }
        if (sortBy === 'net_asc') return a.grossAmount - b.grossAmount;
        return txSortDesc ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
      });
  }, [analytics.transactions, streamFilter, searchQuery, sortBy, txSortDesc]);

  const s = analytics.summary;

  const exportCsv = (kind: 'summary' | 'transactions') => {
    const esc = (v: unknown) => {
      const str = String(v ?? '');
      return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    let lines: string[] = [];
    if (kind === 'summary') {
      const headers = [
        'Period',
        'Sales (S)',
        'Taxable Sales',
        'Output GST',
        'Purchases (P)',
        'Input ITC GST',
        'GST Deducted (G)',
        'Fixed Expenses (Salary+Rent)',
        'Variable Expenses',
        'Total Expenses (Ex)',
        'Informal Purchase (IP)',
        'Informal Sell (IS)',
        'Net P&L (S-P-G-Ex-IP+IS)',
      ];
      lines = [
        headers.map(esc).join(','),
        ...sortedPeriodRows.map((r) =>
          [
            r.periodLabel,
            r.sales,
            r.taxableSales,
            r.outputGst,
            r.purchases,
            r.inputGst,
            r.gstDeducted,
            r.fixedExpenses,
            r.variableExpenses,
            r.totalExpenses,
            r.informalPurchase,
            r.informalSell,
            r.netPnL,
          ]
            .map(esc)
            .join(',')
        ),
      ];
    } else {
      const headers = ['Date', 'Stream', 'Party / Item', 'Reference', 'Sign', 'Gross Amount', 'GST', 'Notes'];
      lines = [
        headers.map(esc).join(','),
        ...filteredTransactions.map((t) =>
          [t.date, t.streamLabel, t.partyOrTitle, t.reference, t.sign, t.grossAmount, t.gstAmount, t.notes || '']
            .map(esc)
            .join(',')
        ),
      ];
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `billhive_pnl_${kind}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wider">
            Financial Overview • Accrual / On Paper
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
            Profit &amp; Loss (P&amp;L) Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Live monthly &amp; financial-year P&amp;L using record dates: <code className="font-mono font-bold text-slate-700">S − P − G − Ex − IP + IS</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setGstMode('net')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                gstMode === 'net' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="Output GST minus Input ITC on Purchases"
            >
              G = Net GST (Out − ITC)
            </button>
            <button
              type="button"
              onClick={() => setGstMode('output_only')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                gstMode === 'output_only' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
              title="Total Output GST charged on Sales Invoices"
            >
              G = Output GST Only
            </button>
          </div>

          {canExport && (
            <button
              onClick={() => exportCsv(activeTab)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <FinanceFilterBar
        granularity={granularity}
        setGranularity={setGranularity}
        yearBasis={yearBasis}
        setYearBasis={setYearBasis}
        selectedYear={selectedYear}
        setSelectedYear={setSelectedYear}
        availableYears={analytics.availableYears}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
        fromDate={fromDate}
        setFromDate={setFromDate}
        toDate={toDate}
        setToDate={setToDate}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchPlaceholder="Search month, customer, vendor, employee, remark..."
        streamFilter={streamFilter}
        setStreamFilter={setStreamFilter}
        streamOptions={STREAM_OPTIONS}
        sortBy={sortBy}
        setSortBy={setSortBy}
        onResetFilters={() => {
          setGranularity('monthly');
          setYearBasis('fy');
          setSelectedYear(currentFy);
          setSelectedMonth('ALL');
          setFromDate('');
          setToDate('');
          setSearchQuery('');
          setStreamFilter('ALL');
          setSortBy('period_asc');
        }}
      />

      {/* Live Formula Banner */}
      <div
        className={`rounded-2xl border p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          s.netPnL >= 0
            ? 'bg-gradient-to-r from-emerald-950 to-slate-900 border-emerald-800 text-white'
            : 'bg-gradient-to-r from-rose-950 to-slate-900 border-rose-800 text-white'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300">
            {s.netPnL >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-400" />
            )}
            <span>Net Profit &amp; Loss Formula Breakdown</span>
          </div>
          <div className="text-xs sm:text-sm font-mono flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-200">
            <span className="text-emerald-300 font-bold">S ({fmtCurrency(s.sales)})</span>
            <span>−</span>
            <span className="text-rose-300 font-bold">P ({fmtCurrency(s.purchases)})</span>
            <span>−</span>
            <span className="text-amber-300 font-bold">G ({fmtCurrency(s.gstDeducted)})</span>
            <span>−</span>
            <span className="text-orange-300 font-bold">Ex ({fmtCurrency(s.totalExpenses)})</span>
            <span>−</span>
            <span className="text-rose-300 font-bold">IP ({fmtCurrency(s.informalPurchase)})</span>
            <span>+</span>
            <span className="text-indigo-300 font-bold">IS ({fmtCurrency(s.informalSell)})</span>
          </div>
        </div>

        <div className="text-left lg:text-right flex-shrink-0">
          <div className="text-[11px] uppercase font-bold text-slate-300">
            Net {s.netPnL >= 0 ? 'Profit' : 'Loss'} ({s.marginPct.toFixed(1)}% Margin)
          </div>
          <div
            className={`text-2xl sm:text-3xl font-black font-mono ${
              s.netPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {fmtCurrency(s.netPnL)}
          </div>
        </div>
      </div>

      {/* 6 Formula Term Cards + Fixed/Var Detail */}
      <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase text-blue-600">Sales (S)</p>
          <p className="text-lg font-black font-mono text-slate-900 mt-1">{fmtCurrency(s.sales)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Taxable: {fmtCurrency(s.taxableSales)}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase text-indigo-600">Informal Sell (IS)</p>
          <p className="text-lg font-black font-mono text-slate-900 mt-1">{fmtCurrency(s.informalSell)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">No GST applied</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase text-rose-600">Purchases (P)</p>
          <p className="text-lg font-black font-mono text-slate-900 mt-1">{fmtCurrency(s.purchases)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Taxable: {fmtCurrency(s.taxablePurchases)}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase text-amber-600">GST (G)</p>
          <p className="text-lg font-black font-mono text-slate-900 mt-1">{fmtCurrency(s.gstDeducted)}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Out: {fmtCurrency(s.outputGst)} • ITC: {fmtCurrency(s.inputGst)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase text-orange-600">Expenses (Ex)</p>
          <p className="text-lg font-black font-mono text-slate-900 mt-1">{fmtCurrency(s.totalExpenses)}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            Fix: {fmtCurrency(s.fixedExpenses)} • Var: {fmtCurrency(s.variableExpenses)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[10px] font-extrabold uppercase text-rose-700">Informal Pur (IP)</p>
          <p className="text-lg font-black font-mono text-slate-900 mt-1">{fmtCurrency(s.informalPurchase)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">No GST applied</p>
        </div>
      </div>

      {/* Expense Sub-Category Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div>
          <span className="text-slate-400 block">Fixed: Salary</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.fixedSalary)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Fixed: Rent</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.fixedRent)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Labour Job</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.varLabour)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Transportation</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.varTransport)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Electricity</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.varElectricity)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Others</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.varOthers)}</strong>
        </div>
      </div>

      {/* View Tabs */}
      <div className="inline-flex bg-white border border-slate-200 p-1 rounded-xl shadow-xs">
        <button
          onClick={() => setActiveTab('summary')}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
            activeTab === 'summary' ? 'bg-slate-900 text-white' : 'text-slate-600'
          }`}
        >
          Period Summary &amp; Chart ({sortedPeriodRows.length})
        </button>
        <button
          onClick={() => setActiveTab('transactions')}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
            activeTab === 'transactions' ? 'bg-slate-900 text-white' : 'text-slate-600'
          }`}
        >
          All Transactions ({filteredTransactions.length})
        </button>
      </div>

      {activeTab === 'summary' ? (
        <div className="space-y-5">
          <FinanceTrendChart
            title={`${granularity === 'monthly' ? 'Monthly' : 'Annual'} Revenue vs Costs Trend`}
            positiveLabel="Sales + Inf. Sell"
            negativeLabel="Pur + GST + Exp + IP"
            data={analytics.periodRows.map((r) => ({
              key: r.periodKey,
              label: r.periodLabel,
              positive: r.totalRevenueSide,
              negative: r.totalCostSide,
              net: r.netPnL,
            }))}
          />

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-3 text-right">Sales (S)</th>
                    <th className="py-3 px-3 text-right">Purchase (P)</th>
                    <th className="py-3 px-3 text-right">GST (G)</th>
                    <th className="py-3 px-3 text-right">Expenses (Ex)</th>
                    <th className="py-3 px-3 text-right">Inf. Pur (IP)</th>
                    <th className="py-3 px-3 text-right">Inf. Sell (IS)</th>
                    <th className="py-3 px-4 text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-mono">
                  {sortedPeriodRows.map((r) => (
                    <tr key={r.periodKey} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-sans font-bold text-slate-900 whitespace-nowrap">
                        {r.periodLabel}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-800">{fmtCurrency(r.sales)}</td>
                      <td className="py-3 px-3 text-right text-slate-700">{fmtCurrency(r.purchases)}</td>
                      <td className="py-3 px-3 text-right text-amber-700">{fmtCurrency(r.gstDeducted)}</td>
                      <td className="py-3 px-3 text-right text-orange-700">{fmtCurrency(r.totalExpenses)}</td>
                      <td className="py-3 px-3 text-right text-rose-700">{fmtCurrency(r.informalPurchase)}</td>
                      <td className="py-3 px-3 text-right text-indigo-700">{fmtCurrency(r.informalSell)}</td>
                      <td
                        className={`py-3 px-4 text-right font-extrabold ${
                          r.netPnL >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {fmtCurrency(r.netPnL)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {sortedPeriodRows.map((r) => (
                <div key={r.periodKey} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-sm">{r.periodLabel}</span>
                    <span
                      className={`font-mono font-black text-sm ${
                        r.netPnL >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {fmtCurrency(r.netPnL)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono text-slate-600">
                    <span>S: {fmtCurrency(r.sales)}</span>
                    <span>P: {fmtCurrency(r.purchases)}</span>
                    <span>G: {fmtCurrency(r.gstDeducted)}</span>
                    <span>Ex: {fmtCurrency(r.totalExpenses)}</span>
                    <span>IP: {fmtCurrency(r.informalPurchase)}</span>
                    <span>IS: {fmtCurrency(r.informalSell)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {filteredTransactions.length} matching records across selected period</span>
            <button
              onClick={() => setTxSortDesc(!txSortDesc)}
              className="font-bold text-slate-700 underline cursor-pointer"
            >
              Date: {txSortDesc ? 'Newest First' : 'Oldest First'}
            </button>
          </div>
          {filteredTransactions.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">No records match the current filters.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Stream</th>
                    <th className="py-3 px-4">Party / Description</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{t.date}</td>
                      <td className="py-2.5 px-4 font-bold text-slate-800 whitespace-nowrap">{t.streamLabel}</td>
                      <td className="py-2.5 px-4 text-slate-800">{t.partyOrTitle}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{t.reference}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap ${
                          t.sign === '+' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {t.sign}
                        {fmtCurrency(t.grossAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

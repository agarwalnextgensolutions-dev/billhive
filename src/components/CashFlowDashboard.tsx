import { useMemo, useState } from 'react';
import {
  AppUser,
  Customer,
  CustomerPayment,
  ExpensePayment,
  InformalInvoice,
  InformalPurchaseBill,
  Invoice,
  PurchaseBill,
  RentMonthlyRecord,
  SalaryMonthlyRecord,
  VariableExpenseCategory,
  Vendor,
  VendorPayment,
} from '../types';
import {
  FinanceGranularity,
  YearBasis,
  computeCashFlowAnalytics,
  getCurrentFinancialYearStartYear,
} from '../utils/financeAnalyticsHelper';
import { computeAllCustomerLedgers } from '../utils/ledgerHelper';
import { computeAllVendorLedgers } from '../utils/vendorLedgerHelper';
import {
  computeInformalCustomerLedgers,
  computeInformalVendorLedgers,
} from '../utils/informalLedgerHelper';
import { canUserExport } from '../utils/userHelper';
import { FinanceFilterBar, FinanceSortKey } from './FinanceFilterBar';
import { FinanceTrendChart } from './FinanceTrendChart';
import {
  ArrowDownLeft,
  ArrowUpRight,
  FileSpreadsheet,
  Wallet,
} from 'lucide-react';

interface CashFlowDashboardProps {
  customerPayments: CustomerPayment[];
  informalCustomerPayments: CustomerPayment[];
  vendorPayments: VendorPayment[];
  informalVendorPayments: VendorPayment[];
  variablePayments: Record<VariableExpenseCategory, ExpensePayment[]>;
  salaryRecords: SalaryMonthlyRecord[];
  rentRecords: RentMonthlyRecord[];
  // Context for open Receivables/Payables & GST summary
  customers: Customer[];
  vendors: Vendor[];
  invoices: Invoice[];
  purchaseBills: PurchaseBill[];
  informalInvoices: InformalInvoice[];
  informalBills: InformalPurchaseBill[];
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

const CF_STREAM_OPTIONS = [
  { value: 'ALL', label: 'All Ledger Flows' },
  { value: 'INFLOW', label: 'All Cash Inflows (+)' },
  { value: 'OUTFLOW', label: 'All Cash Outflows (-)' },
  { value: 'IN_FORMAL_SELL', label: 'Sell Ledger Received' },
  { value: 'IN_INFORMAL_SELL', label: 'Informal Sell Ledger Received' },
  { value: 'OUT_FORMAL_PURCHASE', label: 'Purchase Ledger Paid' },
  { value: 'OUT_INFORMAL_PURCHASE', label: 'Informal Purchase Ledger Paid' },
  { value: 'OUT_FIXED', label: 'Fixed Expenses (Salary & Rent)' },
  { value: 'OUT_VARIABLE', label: 'Variable Expense Ledgers' },
];

export function CashFlowDashboard({
  customerPayments,
  informalCustomerPayments,
  vendorPayments,
  informalVendorPayments,
  variablePayments,
  salaryRecords,
  rentRecords,
  customers,
  vendors,
  invoices,
  purchaseBills,
  informalInvoices,
  informalBills,
  currentUser = null,
}: CashFlowDashboardProps) {
  const canExport = canUserExport(currentUser, 'cashFlowDashboard');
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
  const [activeTab, setActiveTab] = useState<'summary' | 'transactions'>('summary');
  const [txSortDesc, setTxSortDesc] = useState<boolean>(true);

  const analytics = useMemo(
    () =>
      computeCashFlowAnalytics(
        {
          customerPayments,
          informalCustomerPayments,
          vendorPayments,
          informalVendorPayments,
          variablePayments,
          salaryRecords,
          rentRecords,
          invoices,
          purchaseBills,
        },
        {
          granularity,
          yearBasis,
          selectedYear,
          selectedMonth,
          fromDate,
          toDate,
        }
      ),
    [
      customerPayments,
      informalCustomerPayments,
      vendorPayments,
      informalVendorPayments,
      variablePayments,
      salaryRecords,
      rentRecords,
      invoices,
      purchaseBills,
      granularity,
      yearBasis,
      selectedYear,
      selectedMonth,
      fromDate,
      toDate,
    ]
  );

  // Live Receivables & Payables Liquidity Context
  const liquidity = useMemo(() => {
    const formalRecv = computeAllCustomerLedgers(customers, invoices, customerPayments).ledgers.reduce(
      (s, l) => s + l.totalDue,
      0
    );
    const infRecv = computeInformalCustomerLedgers(
      customers,
      informalInvoices,
      informalCustomerPayments
    ).ledgers.reduce((s, l) => s + l.totalDue, 0);
    const formalPay = computeAllVendorLedgers(vendors, purchaseBills, vendorPayments).ledgers.reduce(
      (s, l) => s + l.totalDue,
      0
    );
    const infPay = computeInformalVendorLedgers(
      vendors,
      informalBills,
      informalVendorPayments
    ).ledgers.reduce((s, l) => s + l.totalDue, 0);

    return {
      totalReceivable: Math.round((formalRecv + infRecv) * 100) / 100,
      formalRecv: Math.round(formalRecv * 100) / 100,
      infRecv: Math.round(infRecv * 100) / 100,
      totalPayable: Math.round((formalPay + infPay) * 100) / 100,
      formalPay: Math.round(formalPay * 100) / 100,
      infPay: Math.round(infPay * 100) / 100,
    };
  }, [
    customers,
    vendors,
    invoices,
    purchaseBills,
    informalInvoices,
    informalBills,
    customerPayments,
    informalCustomerPayments,
    vendorPayments,
    informalVendorPayments,
  ]);

  const sortedPeriodRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = analytics.periodRows.filter(
      (r) => !q || r.periodLabel.toLowerCase().includes(q) || r.periodKey.includes(q)
    );
    return [...rows].sort((a, b) => {
      if (sortBy === 'period_desc') return b.periodKey.localeCompare(a.periodKey);
      if (sortBy === 'net_desc') return b.netCashFlow - a.netCashFlow;
      if (sortBy === 'net_asc') return a.netCashFlow - b.netCashFlow;
      if (sortBy === 'inflow_desc') return b.totalInflow - a.totalInflow;
      if (sortBy === 'outflow_desc') return b.totalOutflow - a.totalOutflow;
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
            : streamFilter === 'INFLOW'
              ? t.direction === 'in'
              : streamFilter === 'OUTFLOW'
                ? t.direction === 'out'
                : streamFilter === 'OUT_FIXED'
                  ? t.stream === 'OUT_FIXED_SALARY' || t.stream === 'OUT_FIXED_RENT'
                  : streamFilter === 'OUT_VARIABLE'
                    ? t.stream.startsWith('OUT_VAR_')
                    : t.stream === streamFilter;
        const matchesQ =
          !q ||
          t.partyOrGroup.toLowerCase().includes(q) ||
          t.streamLabel.toLowerCase().includes(q) ||
          t.paymentMode.toLowerCase().includes(q) ||
          (t.notes || '').toLowerCase().includes(q) ||
          t.date.includes(q);
        return matchesStream && matchesQ;
      })
      .sort((a, b) => {
        if (sortBy === 'net_desc' || sortBy === 'inflow_desc' || sortBy === 'outflow_desc') {
          return b.amount - a.amount;
        }
        if (sortBy === 'net_asc') return a.amount - b.amount;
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
        'Sell Ledger Inflow',
        'Informal Sell Inflow',
        'Total Received',
        'Purchase Ledger Outflow',
        'Informal Purchase Outflow',
        'Fixed Paid (Salary+Rent)',
        'Variable Ledger Paid',
        'Total Payments Made',
        'Net Cash Flow',
      ];
      lines = [
        headers.map(esc).join(','),
        ...sortedPeriodRows.map((r) =>
          [
            r.periodLabel,
            r.inflowFormalSell,
            r.inflowInformalSell,
            r.totalInflow,
            r.outflowFormalPurchase,
            r.outflowInformalPurchase,
            r.outflowFixedTotal,
            r.outflowVariableTotal,
            r.totalOutflow,
            r.netCashFlow,
          ]
            .map(esc)
            .join(',')
        ),
      ];
    } else {
      const headers = ['Date', 'Direction', 'Ledger Stream', 'Party / Group', 'Mode', 'Amount', 'Notes'];
      lines = [
        headers.map(esc).join(','),
        ...filteredTransactions.map((t) =>
          [
            t.date,
            t.direction === 'in' ? 'Received (+)' : 'Paid (-)',
            t.streamLabel,
            t.partyOrGroup,
            t.paymentMode,
            t.amount,
            t.notes || '',
          ]
            .map(esc)
            .join(',')
        ),
      ];
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `billhive_cashflow_${kind}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
            Financial Overview • Cash Ledger Basis
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
            Cash Flow Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real cash movements across all Ledgers &amp; Fixed Salary/Rent payouts:{' '}
            <code className="font-mono font-bold text-slate-700">Payments Received − Payments Made</code>
          </p>
        </div>

        {canExport && (
          <button
            onClick={() => exportCsv(activeTab)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer self-start sm:self-auto"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Export CSV
          </button>
        )}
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
        searchPlaceholder="Search month, customer, vendor, payment mode, notes..."
        streamFilter={streamFilter}
        setStreamFilter={setStreamFilter}
        streamOptions={CF_STREAM_OPTIONS}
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

      {/* Net Cash Flow Formula Banner */}
      <div
        className={`rounded-2xl border p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          s.netCashFlow >= 0
            ? 'bg-gradient-to-r from-slate-900 to-emerald-950 border-emerald-800 text-white'
            : 'bg-gradient-to-r from-slate-900 to-rose-950 border-rose-800 text-white'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-300">
            <Wallet className="w-4 h-4 text-emerald-400" />
            <span>Actual Cash Flow Breakdown</span>
          </div>
          <div className="text-xs sm:text-sm font-mono flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-200">
            <span className="text-emerald-300 font-bold">
              Received ({fmtCurrency(s.totalInflow)})
            </span>
            <span>−</span>
            <span className="text-rose-300 font-bold">
              Paid ({fmtCurrency(s.totalOutflow)})
            </span>
          </div>
        </div>

        <div className="text-left lg:text-right flex-shrink-0">
          <div className="text-[11px] uppercase font-bold text-slate-300">
            Net Cash Flow ({s.netCashFlow >= 0 ? 'Surplus' : 'Deficit'})
          </div>
          <div
            className={`text-2xl sm:text-3xl font-black font-mono ${
              s.netCashFlow >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {fmtCurrency(s.netCashFlow)}
          </div>
        </div>
      </div>

      {/* KPI Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-emerald-600">
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Payments Received (+)</span>
          </div>
          <p className="text-xl font-black font-mono text-emerald-700 mt-1">
            {fmtCurrency(s.totalInflow)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Sell: {fmtCurrency(s.inflowFormalSell)} • Inf: {fmtCurrency(s.inflowInformalSell)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-rose-600">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Purchases Paid (-)</span>
          </div>
          <p className="text-xl font-black font-mono text-rose-700 mt-1">
            {fmtCurrency(s.outflowFormalPurchase + s.outflowInformalPurchase)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Formal: {fmtCurrency(s.outflowFormalPurchase)} • Inf: {fmtCurrency(s.outflowInformalPurchase)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-orange-600">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Expenses Paid (-)</span>
          </div>
          <p className="text-xl font-black font-mono text-slate-900 mt-1">
            {fmtCurrency(s.outflowTotalExpenses)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Fixed: {fmtCurrency(s.outflowFixedTotal)} • Var: {fmtCurrency(s.outflowVariableTotal)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-extrabold uppercase text-slate-500">
            Open Dues &amp; GST Context
          </div>
          <div className="mt-1 space-y-0.5 text-xs font-mono">
            <div className="flex justify-between">
              <span className="font-sans text-slate-500">Receivable Due:</span>
              <strong className="text-emerald-700">{fmtCurrency(liquidity.totalReceivable)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-500">Payable Due:</span>
              <strong className="text-rose-700">{fmtCurrency(liquidity.totalPayable)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-500">Est. Net GST:</span>
              <strong className="text-amber-700">{fmtCurrency(s.estimatedNetGstContext)}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Expense Paid Sub-Breakdown */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <div>
          <span className="text-slate-400 block">Fixed: Salary Paid</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.outflowFixedSalary)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Fixed: Rent Paid</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.outflowFixedRent)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Labour Ledger</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.outflowVarLabour)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Transport Ledger</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.outflowVarTransport)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Electricity Ledger</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.outflowVarElectricity)}</strong>
        </div>
        <div>
          <span className="text-slate-400 block">Var: Others Ledger</span>
          <strong className="font-mono text-slate-900">{fmtCurrency(s.outflowVarOthers)}</strong>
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
          Cash Flow Summary &amp; Chart ({sortedPeriodRows.length})
        </button>
        <button
          onClick={() => setActiveTab('transactions')}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
            activeTab === 'transactions' ? 'bg-slate-900 text-white' : 'text-slate-600'
          }`}
        >
          Ledger Payment Stream ({filteredTransactions.length})
        </button>
      </div>

      {activeTab === 'summary' ? (
        <div className="space-y-5">
          <FinanceTrendChart
            title={`${granularity === 'monthly' ? 'Monthly' : 'Annual'} Cash Inflow vs Outflow`}
            positiveLabel="Cash Received"
            negativeLabel="Cash Paid"
            data={analytics.periodRows.map((r) => ({
              key: r.periodKey,
              label: r.periodLabel,
              positive: r.totalInflow,
              negative: r.totalOutflow,
              net: r.netCashFlow,
            }))}
          />

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-3 text-right">Sell Recd</th>
                    <th className="py-3 px-3 text-right">Inf Sell Recd</th>
                    <th className="py-3 px-3 text-right">Purchase Paid</th>
                    <th className="py-3 px-3 text-right">Inf Pur Paid</th>
                    <th className="py-3 px-3 text-right">Fixed+Var Paid</th>
                    <th className="py-3 px-4 text-right">Net Cash Flow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-mono">
                  {sortedPeriodRows.map((r) => (
                    <tr key={r.periodKey} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-sans font-bold text-slate-900 whitespace-nowrap">
                        {r.periodLabel}
                      </td>
                      <td className="py-3 px-3 text-right text-emerald-700">{fmtCurrency(r.inflowFormalSell)}</td>
                      <td className="py-3 px-3 text-right text-indigo-700">{fmtCurrency(r.inflowInformalSell)}</td>
                      <td className="py-3 px-3 text-right text-slate-700">{fmtCurrency(r.outflowFormalPurchase)}</td>
                      <td className="py-3 px-3 text-right text-rose-700">{fmtCurrency(r.outflowInformalPurchase)}</td>
                      <td className="py-3 px-3 text-right text-orange-700">{fmtCurrency(r.outflowTotalExpenses)}</td>
                      <td
                        className={`py-3 px-4 text-right font-extrabold ${
                          r.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {fmtCurrency(r.netCashFlow)}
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
                        r.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {fmtCurrency(r.netCashFlow)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono text-slate-600">
                    <span>Inflow: {fmtCurrency(r.totalInflow)}</span>
                    <span>Outflow: {fmtCurrency(r.totalOutflow)}</span>
                    <span>Purchase: {fmtCurrency(r.outflowFormalPurchase + r.outflowInformalPurchase)}</span>
                    <span>Exp Paid: {fmtCurrency(r.outflowTotalExpenses)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {filteredTransactions.length} payment ledger entries</span>
            <button
              onClick={() => setTxSortDesc(!txSortDesc)}
              className="font-bold text-slate-700 underline cursor-pointer"
            >
              Date: {txSortDesc ? 'Newest First' : 'Oldest First'}
            </button>
          </div>
          {filteredTransactions.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No payment transactions match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Ledger Source</th>
                    <th className="py-3 px-4">Party / Group</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{t.date}</td>
                      <td className="py-2.5 px-4 font-bold text-slate-800 whitespace-nowrap">{t.streamLabel}</td>
                      <td className="py-2.5 px-4 text-slate-800">
                        <div>{t.partyOrGroup}</div>
                        {t.notes && <div className="text-[11px] text-slate-400">{t.notes}</div>}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500">{t.paymentMode}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap ${
                          t.direction === 'in' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {t.direction === 'in' ? '+' : '-'}
                        {fmtCurrency(t.amount)}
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

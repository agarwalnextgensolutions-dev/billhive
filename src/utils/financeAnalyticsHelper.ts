import {
  CustomerPayment,
  ExpensePayment,
  InformalInvoice,
  InformalPurchaseBill,
  Invoice,
  PurchaseBill,
  RentMonthlyRecord,
  SalaryMonthlyRecord,
  VariableExpenseCategory,
  VariableExpenseEntry,
  VendorPayment,
} from '../types';
import { formatMonthLabel } from './expenseFixedHelper';
import { getLocalTodayYMD } from './ledgerHelper';

// =========================================================================
// PERIOD / FINANCIAL YEAR HELPERS
// =========================================================================

export type FinanceGranularity = 'monthly' | 'annual';
export type YearBasis = 'fy' | 'calendar';

export function getFinancialYearStartYear(dateOrMonth: string): number {
  const clean = (dateOrMonth || '').trim();
  const y = parseInt(clean.slice(0, 4), 10);
  const m = parseInt(clean.slice(5, 7), 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) {
    return getCurrentFinancialYearStartYear();
  }
  return m >= 4 ? y : y - 1;
}

export function getCurrentFinancialYearStartYear(): number {
  const today = getLocalTodayYMD();
  const y = parseInt(today.slice(0, 4), 10);
  const m = parseInt(today.slice(5, 7), 10);
  return m >= 4 ? y : y - 1;
}

export function formatFYLabel(startYear: number): string {
  return `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function getYearMonths(year: number, basis: YearBasis): string[] {
  if (basis === 'calendar') {
    return Array.from({ length: 12 }, (_, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`);
  }
  // Indian FY: Apr (04..12) of startYear + Jan..Mar (01..03) of startYear + 1
  return [
    ...Array.from({ length: 9 }, (_, i) => `${year}-${String(i + 4).padStart(2, '0')}`),
    ...Array.from({ length: 3 }, (_, i) => `${year + 1}-${String(i + 1).padStart(2, '0')}`),
  ];
}

export function getPeriodBucketKey(
  dateYmd: string,
  granularity: FinanceGranularity,
  basis: YearBasis
): string {
  const clean = (dateYmd || getLocalTodayYMD()).slice(0, 10);
  if (granularity === 'monthly') return clean.slice(0, 7);
  if (basis === 'calendar') return clean.slice(0, 4);
  return String(getFinancialYearStartYear(clean));
}

export function formatPeriodBucketLabel(
  key: string,
  granularity: FinanceGranularity,
  basis: YearBasis
): string {
  if (granularity === 'monthly') return formatMonthLabel(key);
  if (basis === 'calendar') return `CY ${key}`;
  return formatFYLabel(parseInt(key, 10));
}

export interface FinanceFilterOptions {
  granularity: FinanceGranularity;
  yearBasis: YearBasis;
  selectedYear: number | 'ALL';
  selectedMonth: string; // 'ALL' | 'YYYY-MM'
  fromDate?: string;
  toDate?: string;
  gstMode?: 'net' | 'output_only';
}

function dateInFilter(dateYmd: string, opts: FinanceFilterOptions): boolean {
  const clean = (dateYmd || '').slice(0, 10);
  if (!clean || clean.length < 7) return false;
  const monthKey = clean.slice(0, 7);

  if (opts.selectedYear !== 'ALL') {
    const yearMonths = new Set(getYearMonths(opts.selectedYear, opts.yearBasis));
    if (!yearMonths.has(monthKey)) return false;
  }
  if (opts.selectedMonth && opts.selectedMonth !== 'ALL') {
    if (monthKey !== opts.selectedMonth) return false;
  }
  if (opts.fromDate && clean < opts.fromDate) return false;
  if (opts.toDate && clean > opts.toDate) return false;
  return true;
}

// =========================================================================
// P&L ANALYTICS (ACCRUAL / ON PAPER: S - P - G - Ex - IP + IS)
// =========================================================================

export interface PnLInputData {
  invoices: Invoice[];
  purchaseBills: PurchaseBill[];
  informalInvoices: InformalInvoice[];
  informalBills: InformalPurchaseBill[];
  salaryRecords: SalaryMonthlyRecord[];
  rentRecords: RentMonthlyRecord[];
  variableEntries: Record<VariableExpenseCategory, VariableExpenseEntry[]>;
}

export interface PnLMetrics {
  sales: number; // S (Formal Invoices incl. GST)
  taxableSales: number;
  outputGst: number;
  purchases: number; // P (Formal Purchase Bills incl. GST)
  taxablePurchases: number;
  inputGst: number;
  netGst: number; // outputGst - inputGst
  gstDeducted: number; // G applied in S - P - G - Ex - IP + IS
  fixedSalary: number;
  fixedRent: number;
  fixedExpenses: number;
  varLabour: number;
  varTransport: number;
  varElectricity: number;
  varOthers: number;
  variableExpenses: number;
  totalExpenses: number; // Ex
  informalPurchase: number; // IP
  informalSell: number; // IS
  totalRevenueSide: number; // S + IS
  totalCostSide: number; // P + G + Ex + IP
  netPnL: number; // S - P - G - Ex - IP + IS
  marginPct: number;
}

export interface PnLPeriodRow extends PnLMetrics {
  periodKey: string;
  periodLabel: string;
}

export type PnLStreamType =
  | 'S'
  | 'P'
  | 'EX_SALARY'
  | 'EX_RENT'
  | 'EX_LABOUR'
  | 'EX_TRANSPORT'
  | 'EX_ELECTRICITY'
  | 'EX_OTHERS'
  | 'IP'
  | 'IS';

export interface PnLTransactionRow {
  id: string;
  stream: PnLStreamType;
  streamLabel: string;
  sign: '+' | '-';
  date: string;
  partyOrTitle: string;
  reference: string;
  grossAmount: number;
  gstAmount: number;
  notes?: string;
}

const emptyPnLMetrics = (): PnLMetrics => ({
  sales: 0,
  taxableSales: 0,
  outputGst: 0,
  purchases: 0,
  taxablePurchases: 0,
  inputGst: 0,
  netGst: 0,
  gstDeducted: 0,
  fixedSalary: 0,
  fixedRent: 0,
  fixedExpenses: 0,
  varLabour: 0,
  varTransport: 0,
  varElectricity: 0,
  varOthers: 0,
  variableExpenses: 0,
  totalExpenses: 0,
  informalPurchase: 0,
  informalSell: 0,
  totalRevenueSide: 0,
  totalCostSide: 0,
  netPnL: 0,
  marginPct: 0,
});

function finalizePnLMetrics(m: PnLMetrics, gstMode: 'net' | 'output_only'): PnLMetrics {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  m.sales = r2(m.sales);
  m.outputGst = r2(m.outputGst);
  m.taxableSales = r2(m.sales - m.outputGst);
  m.purchases = r2(m.purchases);
  m.inputGst = r2(m.inputGst);
  m.taxablePurchases = r2(m.purchases - m.inputGst);
  m.netGst = r2(m.outputGst - m.inputGst);
  m.gstDeducted = gstMode === 'output_only' ? m.outputGst : m.netGst;
  m.fixedSalary = r2(m.fixedSalary);
  m.fixedRent = r2(m.fixedRent);
  m.fixedExpenses = r2(m.fixedSalary + m.fixedRent);
  m.varLabour = r2(m.varLabour);
  m.varTransport = r2(m.varTransport);
  m.varElectricity = r2(m.varElectricity);
  m.varOthers = r2(m.varOthers);
  m.variableExpenses = r2(m.varLabour + m.varTransport + m.varElectricity + m.varOthers);
  m.totalExpenses = r2(m.fixedExpenses + m.variableExpenses);
  m.informalPurchase = r2(m.informalPurchase);
  m.informalSell = r2(m.informalSell);
  m.totalRevenueSide = r2(m.sales + m.informalSell);
  m.totalCostSide = r2(m.purchases + m.gstDeducted + m.totalExpenses + m.informalPurchase);
  m.netPnL = r2(
    m.sales - m.purchases - m.gstDeducted - m.totalExpenses - m.informalPurchase + m.informalSell
  );
  const netTopLine = r2(m.taxableSales + m.informalSell);
  m.marginPct = netTopLine > 0 ? r2((m.netPnL / netTopLine) * 100) : 0;
  return m;
}

export function collectAvailableYears(
  dates: string[],
  basis: YearBasis
): number[] {
  const set = new Set<number>();
  const currentYr =
    basis === 'fy' ? getCurrentFinancialYearStartYear() : parseInt(getLocalTodayYMD().slice(0, 4), 10);
  set.add(currentYr);
  for (const d of dates) {
    if (!d || d.length < 4) continue;
    const yr = basis === 'fy' ? getFinancialYearStartYear(d) : parseInt(d.slice(0, 4), 10);
    if (Number.isFinite(yr) && yr > 2000 && yr < 2100) set.add(yr);
  }
  return Array.from(set).sort((a, b) => b - a);
}

export function computePnLAnalytics(
  data: PnLInputData,
  opts: FinanceFilterOptions
): {
  summary: PnLMetrics;
  periodRows: PnLPeriodRow[];
  transactions: PnLTransactionRow[];
  availableYears: number[];
} {
  const gstMode = opts.gstMode || 'net';
  const buckets = new Map<string, PnLMetrics>();
  const transactions: PnLTransactionRow[] = [];
  const allDates: string[] = [];

  // Seed 12 months when viewing a specific year in monthly granularity so chart & table stay contiguous
  if (opts.granularity === 'monthly' && opts.selectedYear !== 'ALL') {
    for (const mk of getYearMonths(opts.selectedYear, opts.yearBasis)) {
      if (opts.selectedMonth === 'ALL' || opts.selectedMonth === mk) {
        buckets.set(mk, emptyPnLMetrics());
      }
    }
  }

  const getBucket = (dateYmd: string): PnLMetrics => {
    const key = getPeriodBucketKey(dateYmd, opts.granularity, opts.yearBasis);
    let b = buckets.get(key);
    if (!b) {
      b = emptyPnLMetrics();
      buckets.set(key, b);
    }
    return b;
  };

  // 1. Formal Sales (S) & Output GST
  for (const inv of data.invoices) {
    if (inv._deleted?.isDeleted || inv.status === 'Cancelled' || inv.status === 'Deleted') continue;
    const date = (inv.date || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(inv.amount) || 0;
    const gst = (Number(inv.taxCgst) || 0) + (Number(inv.taxSgst) || 0) + (Number(inv.taxIgst) || 0);
    const b = getBucket(date);
    b.sales += amt;
    b.outputGst += gst;
    transactions.push({
      id: `pnl-inv-${inv.id}`,
      stream: 'S',
      streamLabel: 'Formal Sale (S)',
      sign: '+',
      date,
      partyOrTitle: inv.customerName || 'Customer',
      reference: inv.invoiceNumber || inv.id,
      grossAmount: amt,
      gstAmount: gst,
      notes: inv.status,
    });
  }

  // 2. Formal Purchase Bills (P) & Input GST
  for (const bill of data.purchaseBills) {
    if (bill._deleted?.isDeleted) continue;
    const date = (bill.date_of_purchase || bill.created_at || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(bill.total_amount ?? bill.taxable_value ?? 0) || 0;
    const gst =
      (Number(bill.cgst_amount) || 0) +
      (Number(bill.sgst_amount) || 0) +
      (Number(bill.igst_amount) || 0);
    const b = getBucket(date);
    b.purchases += amt;
    b.inputGst += gst;
    transactions.push({
      id: `pnl-pb-${bill.id}`,
      stream: 'P',
      streamLabel: 'Formal Purchase (P)',
      sign: '-',
      date,
      partyOrTitle: bill.seller_name || bill.seller_gstin || 'Vendor',
      reference: bill.invoice_number || bill.id,
      grossAmount: amt,
      gstAmount: gst,
      notes: bill.payment_status,
    });
  }

  // 3. Informal Sell (IS)
  for (const inv of data.informalInvoices) {
    if (inv._deleted?.isDeleted || inv.status === 'Cancelled' || inv.status === 'Deleted') continue;
    const date = (inv.date || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(inv.amount) || 0;
    const b = getBucket(date);
    b.informalSell += amt;
    transactions.push({
      id: `pnl-is-${inv.id}`,
      stream: 'IS',
      streamLabel: 'Informal Sell (IS)',
      sign: '+',
      date,
      partyOrTitle: inv.customerName || 'Customer',
      reference: inv.invoiceNumber || inv.id,
      grossAmount: amt,
      gstAmount: 0,
      notes: inv.status,
    });
  }

  // 4. Informal Purchase (IP)
  for (const bill of data.informalBills) {
    if (bill._deleted?.isDeleted) continue;
    const date = (bill.date || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(bill.amount) || 0;
    const b = getBucket(date);
    b.informalPurchase += amt;
    transactions.push({
      id: `pnl-ip-${bill.id}`,
      stream: 'IP',
      streamLabel: 'Informal Purchase (IP)',
      sign: '-',
      date,
      partyOrTitle: bill.vendorName || 'Vendor',
      reference: bill.invoiceNumber || bill.id,
      grossAmount: amt,
      gstAmount: 0,
      notes: bill.paymentStatus,
    });
  }

  // 5. Fixed Expenses (Salary & Rent — assumed paid / accrued monthly)
  for (const sal of data.salaryRecords) {
    if (sal._deleted?.isDeleted) continue;
    const date = `${sal.monthKey}-01`;
    allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(sal.netAmount) || 0;
    const b = getBucket(date);
    b.fixedSalary += amt;
    transactions.push({
      id: `pnl-sal-${sal.id}`,
      stream: 'EX_SALARY',
      streamLabel: 'Fixed: Salary (Ex)',
      sign: '-',
      date,
      partyOrTitle: `${sal.employeeName} (${sal.employeeId})`,
      reference: formatMonthLabel(sal.monthKey),
      grossAmount: amt,
      gstAmount: 0,
      notes: sal.paymentStatus,
    });
  }

  for (const rent of data.rentRecords) {
    if (rent._deleted?.isDeleted) continue;
    const date = `${rent.monthKey}-01`;
    allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(rent.netAmount) || 0;
    const b = getBucket(date);
    b.fixedRent += amt;
    transactions.push({
      id: `pnl-rent-${rent.id}`,
      stream: 'EX_RENT',
      streamLabel: 'Fixed: Rent (Ex)',
      sign: '-',
      date,
      partyOrTitle: `${rent.propertyName} (${rent.propertyId})`,
      reference: formatMonthLabel(rent.monthKey),
      grossAmount: amt,
      gstAmount: 0,
      notes: rent.paymentStatus,
    });
  }

  // 6. Variable Expenses (Labour Job, Transportation, Electricity, Others — uses entry record date)
  const varMeta: {
    cat: VariableExpenseCategory;
    stream: PnLStreamType;
    label: string;
    field: 'varLabour' | 'varTransport' | 'varElectricity' | 'varOthers';
  }[] = [
    { cat: 'labour', stream: 'EX_LABOUR', label: 'Variable: Labour Job (Ex)', field: 'varLabour' },
    { cat: 'transportation', stream: 'EX_TRANSPORT', label: 'Variable: Transportation (Ex)', field: 'varTransport' },
    { cat: 'electricity', stream: 'EX_ELECTRICITY', label: 'Variable: Electricity (Ex)', field: 'varElectricity' },
    { cat: 'others', stream: 'EX_OTHERS', label: 'Variable: Others (Ex)', field: 'varOthers' },
  ];

  for (const { cat, stream, label, field } of varMeta) {
    for (const entry of data.variableEntries[cat] || []) {
      if (entry._deleted?.isDeleted) continue;
      const date = (entry.date || '').slice(0, 10);
      if (date) allDates.push(date);
      if (!dateInFilter(date, opts)) continue;
      const amt = Number(entry.totalAmount) || 0;
      const b = getBucket(date);
      b[field] += amt;
      const firstRow: any = entry.items?.[0];
      const title =
        cat === 'labour'
          ? `${firstRow?.labourName || 'Labour'} • ${firstRow?.productName || ''}`
          : cat === 'transportation'
            ? `${firstRow?.transportationType || 'Transport'}: ${firstRow?.fromLocation || ''}→${firstRow?.toLocation || ''}`
            : cat === 'electricity'
              ? `${firstRow?.propertyName || 'Property'} (${firstRow?.propertyId || ''})`
              : firstRow?.description || 'Other Variable Expense';
      transactions.push({
        id: `pnl-var-${cat}-${entry.id}`,
        stream,
        streamLabel: label,
        sign: '-',
        date,
        partyOrTitle:
          entry.items.length > 1 ? `${title} (+${entry.items.length - 1})` : title,
        reference: entry.remark || `${entry.items.length} row(s)`,
        grossAmount: amt,
        gstAmount: 0,
        notes: entry.paymentStatus,
      });
    }
  }

  // Finalize buckets & compute overall summary
  const summary = emptyPnLMetrics();
  const periodRows: PnLPeriodRow[] = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periodKey, raw]) => {
      const m = finalizePnLMetrics(raw, gstMode);
      summary.sales += m.sales;
      summary.outputGst += m.outputGst;
      summary.purchases += m.purchases;
      summary.inputGst += m.inputGst;
      summary.fixedSalary += m.fixedSalary;
      summary.fixedRent += m.fixedRent;
      summary.varLabour += m.varLabour;
      summary.varTransport += m.varTransport;
      summary.varElectricity += m.varElectricity;
      summary.varOthers += m.varOthers;
      summary.informalPurchase += m.informalPurchase;
      summary.informalSell += m.informalSell;
      return {
        ...m,
        periodKey,
        periodLabel: formatPeriodBucketLabel(periodKey, opts.granularity, opts.yearBasis),
      };
    });

  finalizePnLMetrics(summary, gstMode);

  return {
    summary,
    periodRows,
    transactions,
    availableYears: collectAvailableYears(allDates, opts.yearBasis),
  };
}

// =========================================================================
// CASH FLOW ANALYTICS (PAYMENTS RECEIVED - PAYMENTS MADE FROM LEDGERS)
// =========================================================================

export interface CashFlowInputData {
  customerPayments: CustomerPayment[]; // Formal Sell Ledger
  informalCustomerPayments: CustomerPayment[]; // Informal Sell Ledger
  vendorPayments: VendorPayment[]; // Formal Purchase Ledger
  informalVendorPayments: VendorPayment[]; // Informal Purchase Ledger
  variablePayments: Record<VariableExpenseCategory, ExpensePayment[]>; // Variable Ledgers
  salaryRecords: SalaryMonthlyRecord[]; // Fixed Salary (assumed paid)
  rentRecords: RentMonthlyRecord[]; // Fixed Rent (assumed paid)
  // Optional PnL context for GST & Pending Receivables/Payables comparison
  invoices?: Invoice[];
  purchaseBills?: PurchaseBill[];
}

export interface CashFlowMetrics {
  inflowFormalSell: number;
  inflowInformalSell: number;
  totalInflow: number;
  outflowFormalPurchase: number;
  outflowInformalPurchase: number;
  outflowVarLabour: number;
  outflowVarTransport: number;
  outflowVarElectricity: number;
  outflowVarOthers: number;
  outflowVariableTotal: number;
  outflowFixedSalary: number;
  outflowFixedRent: number;
  outflowFixedTotal: number;
  outflowTotalExpenses: number;
  totalOutflow: number;
  netCashFlow: number;
  estimatedNetGstContext: number; // Non-ledger GST reference for period
}

export interface CashFlowPeriodRow extends CashFlowMetrics {
  periodKey: string;
  periodLabel: string;
}

export type CashFlowStreamType =
  | 'IN_FORMAL_SELL'
  | 'IN_INFORMAL_SELL'
  | 'OUT_FORMAL_PURCHASE'
  | 'OUT_INFORMAL_PURCHASE'
  | 'OUT_FIXED_SALARY'
  | 'OUT_FIXED_RENT'
  | 'OUT_VAR_LABOUR'
  | 'OUT_VAR_TRANSPORT'
  | 'OUT_VAR_ELECTRICITY'
  | 'OUT_VAR_OTHERS';

export interface CashFlowTransactionRow {
  id: string;
  direction: 'in' | 'out';
  stream: CashFlowStreamType;
  streamLabel: string;
  date: string;
  partyOrGroup: string;
  paymentMode: string;
  amount: number;
  notes?: string;
}

const emptyCashFlowMetrics = (): CashFlowMetrics => ({
  inflowFormalSell: 0,
  inflowInformalSell: 0,
  totalInflow: 0,
  outflowFormalPurchase: 0,
  outflowInformalPurchase: 0,
  outflowVarLabour: 0,
  outflowVarTransport: 0,
  outflowVarElectricity: 0,
  outflowVarOthers: 0,
  outflowVariableTotal: 0,
  outflowFixedSalary: 0,
  outflowFixedRent: 0,
  outflowFixedTotal: 0,
  outflowTotalExpenses: 0,
  totalOutflow: 0,
  netCashFlow: 0,
  estimatedNetGstContext: 0,
});

function finalizeCashFlowMetrics(m: CashFlowMetrics): CashFlowMetrics {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  m.inflowFormalSell = r2(m.inflowFormalSell);
  m.inflowInformalSell = r2(m.inflowInformalSell);
  m.totalInflow = r2(m.inflowFormalSell + m.inflowInformalSell);
  m.outflowFormalPurchase = r2(m.outflowFormalPurchase);
  m.outflowInformalPurchase = r2(m.outflowInformalPurchase);
  m.outflowVarLabour = r2(m.outflowVarLabour);
  m.outflowVarTransport = r2(m.outflowVarTransport);
  m.outflowVarElectricity = r2(m.outflowVarElectricity);
  m.outflowVarOthers = r2(m.outflowVarOthers);
  m.outflowVariableTotal = r2(
    m.outflowVarLabour + m.outflowVarTransport + m.outflowVarElectricity + m.outflowVarOthers
  );
  m.outflowFixedSalary = r2(m.outflowFixedSalary);
  m.outflowFixedRent = r2(m.outflowFixedRent);
  m.outflowFixedTotal = r2(m.outflowFixedSalary + m.outflowFixedRent);
  m.outflowTotalExpenses = r2(m.outflowVariableTotal + m.outflowFixedTotal);
  m.totalOutflow = r2(
    m.outflowFormalPurchase + m.outflowInformalPurchase + m.outflowTotalExpenses
  );
  m.netCashFlow = r2(m.totalInflow - m.totalOutflow);
  m.estimatedNetGstContext = r2(m.estimatedNetGstContext);
  return m;
}

export function computeCashFlowAnalytics(
  data: CashFlowInputData,
  opts: FinanceFilterOptions
): {
  summary: CashFlowMetrics;
  periodRows: CashFlowPeriodRow[];
  transactions: CashFlowTransactionRow[];
  availableYears: number[];
} {
  const buckets = new Map<string, CashFlowMetrics>();
  const transactions: CashFlowTransactionRow[] = [];
  const allDates: string[] = [];

  if (opts.granularity === 'monthly' && opts.selectedYear !== 'ALL') {
    for (const mk of getYearMonths(opts.selectedYear, opts.yearBasis)) {
      if (opts.selectedMonth === 'ALL' || opts.selectedMonth === mk) {
        buckets.set(mk, emptyCashFlowMetrics());
      }
    }
  }

  const getBucket = (dateYmd: string): CashFlowMetrics => {
    const key = getPeriodBucketKey(dateYmd, opts.granularity, opts.yearBasis);
    let b = buckets.get(key);
    if (!b) {
      b = emptyCashFlowMetrics();
      buckets.set(key, b);
    }
    return b;
  };

  // 1. Formal Sell Ledger Payments (Inflow)
  for (const p of data.customerPayments) {
    if (p._deleted?.isDeleted) continue;
    const date = (p.paymentDate || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(p.amount) || 0;
    getBucket(date).inflowFormalSell += amt;
    transactions.push({
      id: `cf-in-sell-${p.id}`,
      direction: 'in',
      stream: 'IN_FORMAL_SELL',
      streamLabel: 'Sell Ledger (Payment Received)',
      date,
      partyOrGroup: p.customerName || 'Customer',
      paymentMode: p.paymentMode || 'Cash / Bank',
      amount: amt,
      notes: p.notes,
    });
  }

  // 2. Informal Sell Ledger Payments (Inflow)
  for (const p of data.informalCustomerPayments) {
    if (p._deleted?.isDeleted) continue;
    const date = (p.paymentDate || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(p.amount) || 0;
    getBucket(date).inflowInformalSell += amt;
    transactions.push({
      id: `cf-in-infsell-${p.id}`,
      direction: 'in',
      stream: 'IN_INFORMAL_SELL',
      streamLabel: 'Informal Sell Ledger (Received)',
      date,
      partyOrGroup: p.customerName || 'Customer',
      paymentMode: p.paymentMode || 'Cash',
      amount: amt,
      notes: p.notes,
    });
  }

  // 3. Formal Purchase Ledger Payments (Outflow)
  for (const p of data.vendorPayments) {
    if (p._deleted?.isDeleted) continue;
    const date = (p.paymentDate || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(p.amount) || 0;
    getBucket(date).outflowFormalPurchase += amt;
    transactions.push({
      id: `cf-out-pur-${p.id}`,
      direction: 'out',
      stream: 'OUT_FORMAL_PURCHASE',
      streamLabel: 'Purchase Ledger (Paid)',
      date,
      partyOrGroup: p.vendorName || 'Vendor',
      paymentMode: p.paymentMode || 'Bank Transfer',
      amount: amt,
      notes: p.notes,
    });
  }

  // 4. Informal Purchase Ledger Payments (Outflow)
  for (const p of data.informalVendorPayments) {
    if (p._deleted?.isDeleted) continue;
    const date = (p.paymentDate || '').slice(0, 10);
    if (date) allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(p.amount) || 0;
    getBucket(date).outflowInformalPurchase += amt;
    transactions.push({
      id: `cf-out-infpur-${p.id}`,
      direction: 'out',
      stream: 'OUT_INFORMAL_PURCHASE',
      streamLabel: 'Informal Purchase Ledger (Paid)',
      date,
      partyOrGroup: p.vendorName || 'Vendor',
      paymentMode: p.paymentMode || 'Cash',
      amount: amt,
      notes: p.notes,
    });
  }

  // 5. Variable Expense Ledger Payments (Outflow)
  const varPayMeta: {
    cat: VariableExpenseCategory;
    stream: CashFlowStreamType;
    label: string;
    field:
      | 'outflowVarLabour'
      | 'outflowVarTransport'
      | 'outflowVarElectricity'
      | 'outflowVarOthers';
  }[] = [
    { cat: 'labour', stream: 'OUT_VAR_LABOUR', label: 'Labour Job Ledger (Paid)', field: 'outflowVarLabour' },
    { cat: 'transportation', stream: 'OUT_VAR_TRANSPORT', label: 'Transportation Ledger (Paid)', field: 'outflowVarTransport' },
    { cat: 'electricity', stream: 'OUT_VAR_ELECTRICITY', label: 'Electricity Ledger (Paid)', field: 'outflowVarElectricity' },
    { cat: 'others', stream: 'OUT_VAR_OTHERS', label: 'Others Ledger (Paid)', field: 'outflowVarOthers' },
  ];

  for (const { cat, stream, label, field } of varPayMeta) {
    for (const p of data.variablePayments[cat] || []) {
      if (p._deleted?.isDeleted) continue;
      const date = (p.paymentDate || '').slice(0, 10);
      if (date) allDates.push(date);
      if (!dateInFilter(date, opts)) continue;
      const amt = Number(p.amount) || 0;
      getBucket(date)[field] += amt;
      transactions.push({
        id: `cf-out-var-${cat}-${p.id}`,
        direction: 'out',
        stream,
        streamLabel: label,
        date,
        partyOrGroup: p.groupLabel || p.groupKey,
        paymentMode: p.paymentMode || 'Cash / Bank',
        amount: amt,
        notes: p.notes,
      });
    }
  }

  // 6. Fixed Expenses — Salary & Rent (assumed Paid)
  for (const sal of data.salaryRecords) {
    if (sal._deleted?.isDeleted || sal.paymentStatus === 'Pending') continue;
    const date = (sal.paymentDate || `${sal.monthKey}-28`).slice(0, 10);
    allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(sal.netAmount) || 0;
    getBucket(date).outflowFixedSalary += amt;
    transactions.push({
      id: `cf-out-sal-${sal.id}`,
      direction: 'out',
      stream: 'OUT_FIXED_SALARY',
      streamLabel: 'Fixed: Salary (Paid)',
      date,
      partyOrGroup: `${sal.employeeName} (${sal.employeeId})`,
      paymentMode: sal.paymentMode || 'Bank Transfer',
      amount: amt,
      notes: sal.notes || formatMonthLabel(sal.monthKey),
    });
  }

  for (const rent of data.rentRecords) {
    if (rent._deleted?.isDeleted || rent.paymentStatus === 'Pending') continue;
    const date = (rent.paymentDate || `${rent.monthKey}-05`).slice(0, 10);
    allDates.push(date);
    if (!dateInFilter(date, opts)) continue;
    const amt = Number(rent.netAmount) || 0;
    getBucket(date).outflowFixedRent += amt;
    transactions.push({
      id: `cf-out-rent-${rent.id}`,
      direction: 'out',
      stream: 'OUT_FIXED_RENT',
      streamLabel: 'Fixed: Rent (Paid)',
      date,
      partyOrGroup: `${rent.propertyName} (${rent.propertyId})`,
      paymentMode: rent.paymentMode || 'Bank Transfer',
      amount: amt,
      notes: rent.notes || formatMonthLabel(rent.monthKey),
    });
  }

  // Optional Net GST reference from Invoices - Purchase Bills in the same period
  for (const inv of data.invoices || []) {
    if (inv._deleted?.isDeleted || inv.status === 'Cancelled' || inv.status === 'Deleted') continue;
    const date = (inv.date || '').slice(0, 10);
    if (!dateInFilter(date, opts)) continue;
    const gst = (Number(inv.taxCgst) || 0) + (Number(inv.taxSgst) || 0) + (Number(inv.taxIgst) || 0);
    getBucket(date).estimatedNetGstContext += gst;
  }
  for (const bill of data.purchaseBills || []) {
    if (bill._deleted?.isDeleted) continue;
    const date = (bill.date_of_purchase || bill.created_at || '').slice(0, 10);
    if (!dateInFilter(date, opts)) continue;
    const gst =
      (Number(bill.cgst_amount) || 0) +
      (Number(bill.sgst_amount) || 0) +
      (Number(bill.igst_amount) || 0);
    getBucket(date).estimatedNetGstContext -= gst;
  }

  const summary = emptyCashFlowMetrics();
  const periodRows: CashFlowPeriodRow[] = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periodKey, raw]) => {
      const m = finalizeCashFlowMetrics(raw);
      summary.inflowFormalSell += m.inflowFormalSell;
      summary.inflowInformalSell += m.inflowInformalSell;
      summary.outflowFormalPurchase += m.outflowFormalPurchase;
      summary.outflowInformalPurchase += m.outflowInformalPurchase;
      summary.outflowVarLabour += m.outflowVarLabour;
      summary.outflowVarTransport += m.outflowVarTransport;
      summary.outflowVarElectricity += m.outflowVarElectricity;
      summary.outflowVarOthers += m.outflowVarOthers;
      summary.outflowFixedSalary += m.outflowFixedSalary;
      summary.outflowFixedRent += m.outflowFixedRent;
      summary.estimatedNetGstContext += m.estimatedNetGstContext;
      return {
        ...m,
        periodKey,
        periodLabel: formatPeriodBucketLabel(periodKey, opts.granularity, opts.yearBasis),
      };
    });

  finalizeCashFlowMetrics(summary);

  return {
    summary,
    periodRows,
    transactions,
    availableYears: collectAvailableYears(allDates, opts.yearBasis),
  };
}

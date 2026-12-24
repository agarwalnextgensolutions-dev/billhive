import {
  Customer,
  CustomerPayment,
  InformalInvoice,
  InformalPurchaseBill,
  Vendor,
  VendorPayment,
} from '../types';
import {
  allocateFifoCycle,
  createSystemPaymentStore,
  getEffectiveDueDate,
  getLocalTodayYMD,
  PaymentSplit,
} from './ledgerHelper';

export const SYSTEM_INF_CUST_PAYMENTS_ROW = '__SYSTEM_INF_CUST_PAYMENTS__';
export const INF_CUST_PAY_FILE_PREFIX = '__SYSTEM_INF_CUST_PAY_FILE__';

export const SYSTEM_INF_VEND_PAYMENTS_ROW = '__SYSTEM_INF_VEND_PAYMENTS__';
export const INF_VEND_PAY_FILE_PREFIX = '__SYSTEM_INF_VEND_PAY_FILE__';

// =========================================================================
// INFORMAL SELL -> CUSTOMER PAYMENT STORE
// =========================================================================

const infCustomerPaymentStore = createSystemPaymentStore<CustomerPayment>({
  cacheKeyName: 'billhive_inf_cust_payments_store',
  systemRowName: SYSTEM_INF_CUST_PAYMENTS_ROW,
  fileRowPrefix: INF_CUST_PAY_FILE_PREFIX,
  idPrefix: 'infpay',
  validatePayment: (payment) => {
    if (!payment.customerName?.trim()) {
      throw new Error('Customer selection is mandatory.');
    }
  },
  normalizePaymentMeta: (payment) => ({
    ...payment,
    customerName: payment.customerName.trim(),
  }),
});

export type InformalCustomerPaymentSplit = PaymentSplit<CustomerPayment>;
export const getCachedInformalCustomerPayments = infCustomerPaymentStore.getCached;
export const hydrateInformalCustomerPaymentsFromRow = infCustomerPaymentStore.hydrateFromRow;
export const loadInformalCustomerPaymentsFromDB = infCustomerPaymentStore.loadFromDB;
export const loadInformalCustomerPaymentFile = infCustomerPaymentStore.loadFile;
export const upsertInformalCustomerPayment = infCustomerPaymentStore.upsert;
export const softDeleteInformalCustomerPayment = infCustomerPaymentStore.softDelete;
export const restoreInformalCustomerPayment = infCustomerPaymentStore.restore;
export const permanentDeleteInformalCustomerPayment = infCustomerPaymentStore.permanentDelete;

// =========================================================================
// INFORMAL PURCHASE -> VENDOR PAYMENT STORE
// =========================================================================

const infVendorPaymentStore = createSystemPaymentStore<VendorPayment>({
  cacheKeyName: 'billhive_inf_vend_payments_store',
  systemRowName: SYSTEM_INF_VEND_PAYMENTS_ROW,
  fileRowPrefix: INF_VEND_PAY_FILE_PREFIX,
  idPrefix: 'infvpay',
  validatePayment: (payment) => {
    if (!payment.vendorName?.trim()) {
      throw new Error('Vendor selection is mandatory.');
    }
  },
  normalizePaymentMeta: (payment) => ({
    ...payment,
    vendorName: payment.vendorName.trim(),
    vendorGstin: payment.vendorGstin ? payment.vendorGstin.trim().toUpperCase() : undefined,
  }),
});

export type InformalVendorPaymentSplit = PaymentSplit<VendorPayment>;
export const getCachedInformalVendorPayments = infVendorPaymentStore.getCached;
export const hydrateInformalVendorPaymentsFromRow = infVendorPaymentStore.hydrateFromRow;
export const loadInformalVendorPaymentsFromDB = infVendorPaymentStore.loadFromDB;
export const loadInformalVendorPaymentFile = infVendorPaymentStore.loadFile;
export const upsertInformalVendorPayment = infVendorPaymentStore.upsert;
export const softDeleteInformalVendorPayment = infVendorPaymentStore.softDelete;
export const restoreInformalVendorPayment = infVendorPaymentStore.restore;
export const permanentDeleteInformalVendorPayment = infVendorPaymentStore.permanentDelete;

// =========================================================================
// INFORMAL SELL LEDGER COMPUTATION (SHARED CUSTOMERS, ISOLATED BALANCES)
// =========================================================================

export interface InformalInvoiceAllocation {
  invoice: InformalInvoice;
  effectiveDueDate: string;
  usesDefaultDueDate: boolean;
  totalAmount: number;
  allocatedAmount: number;
  remainingDue: number;
  effectiveStatus: 'Paid' | 'Pending';
  isPartiallyPaid: boolean;
  isOverdue: boolean;
  delayDays: number;
}

export interface InformalCustomerLedgerSummary {
  customerKey: string;
  customerId?: string;
  customerName: string;
  gstin: string;
  totalInvoiced: number;
  totalPaid: number;
  totalDue: number;
  advanceCredit: number;
  overdueAmount: number;
  maxDelayDays: number;
  openInvoicesCount: number;
  partialInvoicesCount: number;
  settledInvoicesCount: number;
  totalInvoicesCount: number;
  nextDueDate: string;
  earliestPendingDate: string;
  latestPaymentDate: string;
  cycleStatus: 'Overdue' | 'Ongoing' | 'Advance Credit' | 'Settled';
  invoiceAllocations: InformalInvoiceAllocation[];
  payments: CustomerPayment[];
}

export function computeInformalCustomerLedgers(
  customers: Customer[],
  activeInvoices: InformalInvoice[],
  activePayments: CustomerPayment[]
): {
  ledgers: InformalCustomerLedgerSummary[];
  allocationsById: Map<string, InformalInvoiceAllocation>;
} {
  const today = getLocalTodayYMD();
  const byId = new Map(customers.map((c) => [c.id, c]));
  const byName = new Map(customers.map((c) => [c.companyName.trim().toLowerCase(), c]));

  const resolveCustomer = (cId?: string, cName?: string) => {
    const matched =
      (cId && byId.get(cId)) || byName.get((cName || 'Unknown Customer').trim().toLowerCase());
    if (matched) {
      return {
        key: matched.id,
        id: matched.id,
        name: matched.companyName,
        gstin: matched.gstin || matched.addresses?.[0]?.gstin || '',
      };
    }
    const clean = (cName || 'Unknown Customer').trim();
    return { key: `name:${clean.toLowerCase()}`, id: undefined, name: clean, gstin: '' };
  };

  const buckets = new Map<
    string,
    { id?: string; name: string; gstin: string; docs: InformalInvoice[]; pays: CustomerPayment[] }
  >();

  customers.forEach((c) => {
    buckets.set(c.id, {
      id: c.id,
      name: c.companyName,
      gstin: c.gstin || c.addresses?.[0]?.gstin || '',
      docs: [],
      pays: [],
    });
  });

  for (const inv of activeInvoices) {
    if (inv.status === 'Cancelled' || inv.status === 'Deleted' || inv._deleted?.isDeleted) continue;
    const info = resolveCustomer(inv.customerId, inv.customerName);
    let b = buckets.get(info.key);
    if (!b) {
      b = { id: info.id, name: info.name, gstin: info.gstin, docs: [], pays: [] };
      buckets.set(info.key, b);
    }
    b.docs.push(inv);
  }

  for (const pay of activePayments) {
    if (pay._deleted?.isDeleted) continue;
    const info = resolveCustomer(pay.customerId, pay.customerName);
    let b = buckets.get(info.key);
    if (!b) {
      b = { id: info.id, name: info.name, gstin: info.gstin, docs: [], pays: [] };
      buckets.set(info.key, b);
    }
    b.pays.push(pay);
  }

  const ledgers: InformalCustomerLedgerSummary[] = [];
  const allocationsById = new Map<string, InformalInvoiceAllocation>();

  for (const [customerKey, b] of buckets.entries()) {
    const cycle = allocateFifoCycle({
      docs: b.docs,
      payments: b.pays,
      today,
      getAmount: (inv) => Number(inv.amount) || 0,
      getDocDate: (inv) => inv.date,
      getDueDate: (inv) => inv.dueDate || getEffectiveDueDate(inv.dueDate, inv.date).dueDate,
      getDocNumber: (inv) => inv.invoiceNumber,
    });

    const invoiceAllocations: InformalInvoiceAllocation[] = cycle.allocations.map((a) => {
      const item: InformalInvoiceAllocation = {
        invoice: a.doc,
        effectiveDueDate: a.effectiveDueDate,
        usesDefaultDueDate: a.usesDefaultDueDate,
        totalAmount: a.totalAmount,
        allocatedAmount: a.allocatedAmount,
        remainingDue: a.remainingDue,
        effectiveStatus: a.effectiveStatus,
        isPartiallyPaid: a.isPartiallyPaid,
        isOverdue: a.isOverdue,
        delayDays: a.delayDays,
      };
      allocationsById.set(a.doc.id, item);
      return item;
    });

    ledgers.push({
      customerKey,
      customerId: b.id,
      customerName: b.name,
      gstin: b.gstin,
      totalInvoiced: cycle.totalBilled,
      totalPaid: cycle.totalPaid,
      totalDue: cycle.totalDue,
      advanceCredit: cycle.advanceCredit,
      overdueAmount: cycle.overdueAmount,
      maxDelayDays: cycle.maxDelayDays,
      openInvoicesCount: cycle.openCount,
      partialInvoicesCount: cycle.partialCount,
      settledInvoicesCount: cycle.settledCount,
      totalInvoicesCount: cycle.totalDocsCount,
      nextDueDate: cycle.nextDueDate,
      earliestPendingDate: cycle.earliestPendingDate,
      latestPaymentDate: cycle.latestPaymentDate,
      cycleStatus: cycle.cycleStatus,
      invoiceAllocations,
      payments: cycle.sortedPayments,
    });
  }

  return { ledgers, allocationsById };
}

export function computeInformalInvoiceStatusUpdates(
  customers: Customer[],
  activeInvoices: InformalInvoice[],
  activePayments: CustomerPayment[]
): { id: string; nextStatus: 'Paid' | 'Pending' }[] {
  const { allocationsById } = computeInformalCustomerLedgers(customers, activeInvoices, activePayments);
  const updates: { id: string; nextStatus: 'Paid' | 'Pending' }[] = [];
  for (const inv of activeInvoices) {
    if (inv.status === 'Cancelled' || inv.status === 'Deleted') continue;
    const alloc = allocationsById.get(inv.id);
    if (alloc && inv.status !== alloc.effectiveStatus) {
      updates.push({ id: inv.id, nextStatus: alloc.effectiveStatus });
    }
  }
  return updates;
}

// =========================================================================
// INFORMAL PURCHASE LEDGER COMPUTATION (SHARED VENDORS, ISOLATED BALANCES)
// =========================================================================

export interface InformalBillAllocation {
  bill: InformalPurchaseBill;
  effectiveDueDate: string;
  usesDefaultDueDate: boolean;
  totalAmount: number;
  allocatedAmount: number;
  remainingDue: number;
  effectiveStatus: 'Paid' | 'Pending';
  isPartiallyPaid: boolean;
  isOverdue: boolean;
  delayDays: number;
}

export interface InformalVendorLedgerSummary {
  vendorKey: string;
  vendorId?: string;
  vendorName: string;
  gstin: string;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  advanceCredit: number;
  overdueAmount: number;
  maxDelayDays: number;
  openBillsCount: number;
  partialBillsCount: number;
  settledBillsCount: number;
  totalBillsCount: number;
  nextDueDate: string;
  earliestPendingDate: string;
  latestPaymentDate: string;
  cycleStatus: 'Overdue' | 'Ongoing' | 'Advance Credit' | 'Settled';
  billAllocations: InformalBillAllocation[];
  payments: VendorPayment[];
}

export function computeInformalVendorLedgers(
  vendors: Vendor[],
  activeBills: InformalPurchaseBill[],
  activePayments: VendorPayment[]
): {
  ledgers: InformalVendorLedgerSummary[];
  allocationsById: Map<string, InformalBillAllocation>;
} {
  const today = getLocalTodayYMD();
  const byId = new Map(vendors.map((v) => [v.id, v]));
  const byGstin = new Map<string, Vendor>();
  const byName = new Map<string, Vendor>();
  vendors.forEach((v) => {
    const g = (v.gstin || v.addresses?.[0]?.gstin || '').trim().toUpperCase();
    if (g) byGstin.set(g, v);
    byName.set(v.companyName.trim().toLowerCase(), v);
  });

  const resolveVendor = (vId?: string, vGstin?: string, vName?: string) => {
    const cleanGstin = (vGstin || '').trim().toUpperCase();
    const matched =
      (vId && byId.get(vId)) ||
      (cleanGstin && byGstin.get(cleanGstin)) ||
      byName.get((vName || 'Unknown Vendor').trim().toLowerCase());
    if (matched) {
      return {
        key: matched.id,
        id: matched.id,
        name: matched.companyName,
        gstin: (matched.gstin || matched.addresses?.[0]?.gstin || cleanGstin).trim().toUpperCase(),
      };
    }
    const clean = (vName || 'Unknown Vendor').trim();
    return {
      key: cleanGstin ? `gstin:${cleanGstin}` : `name:${clean.toLowerCase()}`,
      id: undefined,
      name: clean,
      gstin: cleanGstin,
    };
  };

  const buckets = new Map<
    string,
    { id?: string; name: string; gstin: string; docs: InformalPurchaseBill[]; pays: VendorPayment[] }
  >();

  vendors.forEach((v) => {
    buckets.set(v.id, {
      id: v.id,
      name: v.companyName,
      gstin: (v.gstin || v.addresses?.[0]?.gstin || '').trim().toUpperCase(),
      docs: [],
      pays: [],
    });
  });

  for (const bill of activeBills) {
    if (bill._deleted?.isDeleted) continue;
    const info = resolveVendor(bill.vendorId, bill.vendorGstin, bill.vendorName);
    let b = buckets.get(info.key);
    if (!b) {
      b = { id: info.id, name: info.name, gstin: info.gstin, docs: [], pays: [] };
      buckets.set(info.key, b);
    }
    b.docs.push(bill);
  }

  for (const pay of activePayments) {
    if (pay._deleted?.isDeleted) continue;
    const info = resolveVendor(pay.vendorId, pay.vendorGstin, pay.vendorName);
    let b = buckets.get(info.key);
    if (!b) {
      b = { id: info.id, name: info.name, gstin: info.gstin, docs: [], pays: [] };
      buckets.set(info.key, b);
    }
    b.pays.push(pay);
  }

  const ledgers: InformalVendorLedgerSummary[] = [];
  const allocationsById = new Map<string, InformalBillAllocation>();

  for (const [vendorKey, b] of buckets.entries()) {
    const cycle = allocateFifoCycle({
      docs: b.docs,
      payments: b.pays,
      today,
      getAmount: (bill) => Number(bill.amount) || 0,
      getDocDate: (bill) => bill.date,
      getDueDate: (bill) => bill.dueDate || getEffectiveDueDate(bill.dueDate, bill.date).dueDate,
      getDocNumber: (bill) => bill.invoiceNumber,
    });

    const billAllocations: InformalBillAllocation[] = cycle.allocations.map((a) => {
      const item: InformalBillAllocation = {
        bill: a.doc,
        effectiveDueDate: a.effectiveDueDate,
        usesDefaultDueDate: a.usesDefaultDueDate,
        totalAmount: a.totalAmount,
        allocatedAmount: a.allocatedAmount,
        remainingDue: a.remainingDue,
        effectiveStatus: a.effectiveStatus,
        isPartiallyPaid: a.isPartiallyPaid,
        isOverdue: a.isOverdue,
        delayDays: a.delayDays,
      };
      allocationsById.set(a.doc.id, item);
      return item;
    });

    ledgers.push({
      vendorKey,
      vendorId: b.id,
      vendorName: b.name,
      gstin: b.gstin,
      totalBilled: cycle.totalBilled,
      totalPaid: cycle.totalPaid,
      totalDue: cycle.totalDue,
      advanceCredit: cycle.advanceCredit,
      overdueAmount: cycle.overdueAmount,
      maxDelayDays: cycle.maxDelayDays,
      openBillsCount: cycle.openCount,
      partialBillsCount: cycle.partialCount,
      settledBillsCount: cycle.settledCount,
      totalBillsCount: cycle.totalDocsCount,
      nextDueDate: cycle.nextDueDate,
      earliestPendingDate: cycle.earliestPendingDate,
      latestPaymentDate: cycle.latestPaymentDate,
      cycleStatus: cycle.cycleStatus,
      billAllocations,
      payments: cycle.sortedPayments,
    });
  }

  return { ledgers, allocationsById };
}

export function computeInformalBillStatusUpdates(
  vendors: Vendor[],
  activeBills: InformalPurchaseBill[],
  activePayments: VendorPayment[]
): { id: string; nextStatus: 'Paid' | 'Pending' }[] {
  const { allocationsById } = computeInformalVendorLedgers(vendors, activeBills, activePayments);
  const updates: { id: string; nextStatus: 'Paid' | 'Pending' }[] = [];
  for (const bill of activeBills) {
    if (bill._deleted?.isDeleted) continue;
    const alloc = allocationsById.get(bill.id);
    if (alloc && bill.paymentStatus !== alloc.effectiveStatus) {
      updates.push({ id: bill.id, nextStatus: alloc.effectiveStatus });
    }
  }
  return updates;
}

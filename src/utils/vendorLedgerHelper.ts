import { PurchaseBill, Vendor, VendorPayment } from '../types';
import {
  allocateFifoCycle,
  createSystemPaymentStore,
  getEffectiveDueDate,
  getLocalTodayYMD,
  PaymentSplit,
} from './ledgerHelper';

const VENDOR_PAYMENTS_CACHE_KEY = 'billhive_vendor_payments_store';
export const SYSTEM_VENDOR_PAYMENTS_ROW = '__SYSTEM_VENDOR_PAYMENTS__';
export const VENDOR_PAYMENT_FILE_ROW_PREFIX = '__SYSTEM_VENDOR_PAYMENT_FILE__';

export type VendorPaymentSplit = PaymentSplit<VendorPayment>;

export interface LedgerBillAllocation {
  bill: PurchaseBill;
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

export interface VendorLedgerSummary {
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
  billAllocations: LedgerBillAllocation[];
  payments: VendorPayment[];
}

export function getPurchaseBillEffectiveDueDate(bill: PurchaseBill): {
  dueDate: string;
  usesDefault: boolean;
} {
  return getEffectiveDueDate(bill.due_date, bill.date_of_purchase);
}

const vendorPaymentStore = createSystemPaymentStore<VendorPayment>({
  cacheKeyName: VENDOR_PAYMENTS_CACHE_KEY,
  systemRowName: SYSTEM_VENDOR_PAYMENTS_ROW,
  fileRowPrefix: VENDOR_PAYMENT_FILE_ROW_PREFIX,
  idPrefix: 'vpay',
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

export const splitVendorPayments = vendorPaymentStore.splitPayments;
export const getCachedVendorPayments = vendorPaymentStore.getCached;
export const hydrateVendorPaymentsFromRow = vendorPaymentStore.hydrateFromRow;
export const loadVendorPaymentsFromDB = vendorPaymentStore.loadFromDB;
export const loadVendorPaymentFile = vendorPaymentStore.loadFile;
export const saveVendorPaymentsToDB = vendorPaymentStore.saveToDB;
export const upsertVendorPayment = vendorPaymentStore.upsert;
export const softDeleteVendorPayment = vendorPaymentStore.softDelete;
export const restoreVendorPayment = vendorPaymentStore.restore;
export const permanentDeleteVendorPayment = vendorPaymentStore.permanentDelete;

/**
 * Resolves a canonical key for matching vendors, purchase bills, and outgoing vendor payments
 * via vendorId -> unique vendor GSTIN -> normalized vendor name.
 */
function resolveVendorMatcher(vendors: Vendor[]) {
  const byId = new Map<string, Vendor>();
  const byGstin = new Map<string, Vendor>();
  const byName = new Map<string, Vendor>();

  vendors.forEach((v) => {
    byId.set(v.id, v);
    const gstin = (v.gstin || v.addresses?.[0]?.gstin || '').trim().toUpperCase();
    if (gstin) byGstin.set(gstin, v);
    byName.set(v.companyName.trim().toLowerCase(), v);
  });

  return (vendorId?: string, vendorGstin?: string, vendorName?: string) => {
    if (vendorId && byId.has(vendorId)) {
      const v = byId.get(vendorId)!;
      return {
        key: v.id,
        vendorId: v.id,
        vendorName: v.companyName,
        gstin: (v.gstin || v.addresses?.[0]?.gstin || '').trim().toUpperCase(),
      };
    }

    const cleanGstin = (vendorGstin || '').trim().toUpperCase();
    if (cleanGstin && byGstin.has(cleanGstin)) {
      const v = byGstin.get(cleanGstin)!;
      return {
        key: v.id,
        vendorId: v.id,
        vendorName: v.companyName,
        gstin: (v.gstin || v.addresses?.[0]?.gstin || cleanGstin).trim().toUpperCase(),
      };
    }

    const cleanName = (vendorName || 'Unknown Vendor').trim();
    const matchedByName = byName.get(cleanName.toLowerCase());
    if (matchedByName) {
      return {
        key: matchedByName.id,
        vendorId: matchedByName.id,
        vendorName: matchedByName.companyName,
        gstin: (matchedByName.gstin || matchedByName.addresses?.[0]?.gstin || cleanGstin).trim().toUpperCase(),
      };
    }

    return {
      key: cleanGstin ? `gstin:${cleanGstin}` : `name:${cleanName.toLowerCase()}`,
      vendorId: undefined,
      vendorName: cleanName,
      gstin: cleanGstin,
    };
  };
}

/**
 * Computes vendor-wise FIFO nearest-due purchase bill balancing, delay tracking,
 * partial settlement status, and advance/unallocated credits.
 */
export function computeAllVendorLedgers(
  vendors: Vendor[],
  activeBills: PurchaseBill[],
  activePayments: VendorPayment[]
): {
  ledgers: VendorLedgerSummary[];
  billAllocationsById: Map<string, LedgerBillAllocation>;
} {
  const today = getLocalTodayYMD();
  const resolveVendor = resolveVendorMatcher(vendors);

  const groupMap = new Map<
    string,
    {
      vendorId?: string;
      vendorName: string;
      gstin: string;
      bills: PurchaseBill[];
      payments: VendorPayment[];
    }
  >();

  for (const v of vendors) {
    groupMap.set(v.id, {
      vendorId: v.id,
      vendorName: v.companyName,
      gstin: (v.gstin || v.addresses?.[0]?.gstin || '').trim().toUpperCase(),
      bills: [],
      payments: [],
    });
  }

  for (const bill of activeBills) {
    if (bill._deleted?.isDeleted) continue;
    const info = resolveVendor(bill.vendorId, bill.seller_gstin, bill.seller_name);
    let bucket = groupMap.get(info.key);
    if (!bucket) {
      bucket = {
        vendorId: info.vendorId,
        vendorName: info.vendorName,
        gstin: info.gstin,
        bills: [],
        payments: [],
      };
      groupMap.set(info.key, bucket);
    }
    bucket.bills.push(bill);
  }

  for (const pay of activePayments) {
    if (pay._deleted?.isDeleted) continue;
    const info = resolveVendor(pay.vendorId, pay.vendorGstin, pay.vendorName);
    let bucket = groupMap.get(info.key);
    if (!bucket) {
      bucket = {
        vendorId: info.vendorId,
        vendorName: info.vendorName,
        gstin: info.gstin,
        bills: [],
        payments: [],
      };
      groupMap.set(info.key, bucket);
    }
    bucket.payments.push(pay);
  }

  const ledgers: VendorLedgerSummary[] = [];
  const billAllocationsById = new Map<string, LedgerBillAllocation>();

  for (const [vendorKey, group] of groupMap.entries()) {
    const cycle = allocateFifoCycle({
      docs: group.bills,
      payments: group.payments,
      today,
      getAmount: (bill) => Number(bill.total_amount ?? bill.taxable_value ?? 0) || 0,
      getDocDate: (bill) => bill.date_of_purchase || '',
      getDueDate: (bill) => bill.due_date,
      getDocNumber: (bill) => bill.invoice_number || bill.id,
    });

    const billAllocations: LedgerBillAllocation[] = cycle.allocations.map((a) => {
      const mapped: LedgerBillAllocation = {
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
      billAllocationsById.set(a.doc.id, mapped);
      return mapped;
    });

    ledgers.push({
      vendorKey,
      vendorId: group.vendorId,
      vendorName: group.vendorName,
      gstin: group.gstin,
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

  return { ledgers, billAllocationsById };
}

/**
 * Checks whether any active purchase bills should flip between 'Paid' and 'Pending'
 * after vendor ledger payments or bills are added/updated/deleted/restored.
 */
export function computePurchaseBillStatusUpdates(
  vendors: Vendor[],
  activeBills: PurchaseBill[],
  activePayments: VendorPayment[]
): { id: string; nextStatus: 'Paid' | 'Pending' }[] {
  const { billAllocationsById } = computeAllVendorLedgers(vendors, activeBills, activePayments);
  const updates: { id: string; nextStatus: 'Paid' | 'Pending' }[] = [];

  for (const bill of activeBills) {
    if (bill._deleted?.isDeleted) continue;
    const alloc = billAllocationsById.get(bill.id);
    if (!alloc) continue;
    if (bill.payment_status !== alloc.effectiveStatus) {
      updates.push({ id: bill.id, nextStatus: alloc.effectiveStatus });
    }
  }

  return updates;
}

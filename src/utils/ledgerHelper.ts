import { Customer, CustomerPayment, Invoice, PaymentProofId, SoftDeleteMeta } from '../types';
import { BACKFILL_MISSING_DOC_DUE_DATE } from '../components/DueDatePicker';
import { supabase } from './supabaseClient';

const PAYMENTS_CACHE_KEY = 'billhive_customer_payments_store';
const SYSTEM_PAYMENTS_ROW = '__SYSTEM_CUSTOMER_PAYMENTS__';
export const PAYMENT_FILE_ROW_PREFIX = '__SYSTEM_PAYMENT_FILE__';

export interface BaseLedgerPayment {
  id: string;
  companyId?: string;
  amount: number;
  paymentDate: string;
  paymentMode?: string;
  notes?: string;
  proofIds: PaymentProofId[];
  file_data?: string;
  file_name?: string;
  file_type?: string;
  _deleted?: SoftDeleteMeta;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentSplit<T extends BaseLedgerPayment> {
  active: T[];
  deleted: T[];
  all: T[];
}

export type CustomerPaymentSplit = PaymentSplit<CustomerPayment>;

export interface LedgerInvoiceAllocation {
  invoice: Invoice;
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

export interface CustomerLedgerSummary {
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
  invoiceAllocations: LedgerInvoiceAllocation[];
  payments: CustomerPayment[];
}

export const roundLedger2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function getLocalTodayYMD(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function diffDaysYMD(earlierYMD: string, laterYMD: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(earlierYMD) || !/^\d{4}-\d{2}-\d{2}$/.test(laterYMD)) {
    return 0;
  }
  const [y1, m1, d1] = earlierYMD.split('-').map(Number);
  const [y2, m2, d2] = laterYMD.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.round((utc2 - utc1) / 86400000));
}

export function getEffectiveDueDate(
  dueDate: string | undefined,
  _docDate?: string
): { dueDate: string; usesDefault: boolean } {
  if (dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { dueDate, usesDefault: false };
  }
  return {
    dueDate: BACKFILL_MISSING_DOC_DUE_DATE,
    usesDefault: true,
  };
}

export function getInvoiceEffectiveDueDate(inv: Invoice): { dueDate: string; usesDefault: boolean } {
  return getEffectiveDueDate(inv.dueDate, inv.date);
}

export interface SystemPaymentStoreConfig<T extends BaseLedgerPayment> {
  cacheKeyName: string;
  systemRowName: string;
  fileRowPrefix: string;
  idPrefix: string;
  validatePayment: (payment: T) => void;
  normalizePaymentMeta: (payment: T, resolvedId: string, companyId?: string) => T;
}

/**
 * Shared Supabase + localStorage + in-memory cache store factory for Customer & Vendor ledger payments.
 */
export function createSystemPaymentStore<T extends BaseLedgerPayment>(config: SystemPaymentStoreConfig<T>) {
  const memoryCache: Record<string, T[]> = {};
  const rowIdCache: Record<string, string> = {};
  const fileMemoryCache: Record<string, { file_data: string; file_name?: string; file_type?: string }> = {};

  const getKey = (companyId?: string) => companyId || '__default__';

  const splitPayments = (payments: T[]): PaymentSplit<T> => ({
    active: payments.filter((p) => !p._deleted?.isDeleted),
    deleted: payments.filter((p) => !!p._deleted?.isDeleted),
    all: payments,
  });

  const stripFileDataForCache = (payments: T[]): T[] =>
    payments.map((p) => {
      if (p.file_data) {
        fileMemoryCache[p.id] = {
          file_data: p.file_data,
          file_name: p.file_name,
          file_type: p.file_type,
        };
        const { file_data: _omitted, ...meta } = p;
        return meta as T;
      }
      return p;
    });

  const saveLocalCache = (payments: T[]) => {
    try {
      const lean = stripFileDataForCache(payments);
      localStorage.setItem(config.cacheKeyName, JSON.stringify(lean));
    } catch (err) {
      console.warn(`Could not update ${config.cacheKeyName} localStorage cache:`, err);
    }
  };

  const getCached = (): PaymentSplit<T> | null => {
    const cached = localStorage.getItem(config.cacheKeyName);
    if (!cached) return null;
    try {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) return splitPayments(parsed);
    } catch {
      // ignore parse error
    }
    return null;
  };

  const hydrateFromRow = (row: any, companyId?: string): PaymentSplit<T> => {
    const key = getKey(companyId);
    if (row?.id) rowIdCache[key] = row.id;
    const raw: T[] = Array.isArray(row?.spoc_details) ? row.spoc_details : [];
    const lean = stripFileDataForCache(raw);
    memoryCache[key] = lean;
    saveLocalCache(lean);
    return splitPayments(lean);
  };

  const loadFromDB = async (companyId?: string): Promise<PaymentSplit<T>> => {
    const key = getKey(companyId);
    try {
      let query = supabase
        .from('customers')
        .select('id, spoc_details')
        .eq('company_name', config.systemRowName);
      if (companyId) query = query.eq('company_id', companyId);
      const { data, error } = await query.maybeSingle();

      if (!error && data && Array.isArray(data.spoc_details)) {
        return hydrateFromRow(data, companyId);
      }

      if (companyId && (!data || error)) {
        const initial: T[] = [];
        const { data: inserted } = await supabase
          .from('customers')
          .insert([{
            company_id: companyId,
            company_name: config.systemRowName,
            addresses: [],
            bank_details: {},
            spoc_details: initial,
          }])
          .select('id')
          .maybeSingle();
        if (inserted?.id) rowIdCache[key] = inserted.id;
        memoryCache[key] = initial;
        saveLocalCache(initial);
        return splitPayments(initial);
      }
    } catch (err) {
      console.warn(`Could not load ${config.systemRowName} from Supabase, checking cache:`, err);
    }

    if (memoryCache[key]) return splitPayments(memoryCache[key]);
    return getCached() || splitPayments([]);
  };

  const loadFile = async (
    paymentId: string,
    companyId?: string
  ): Promise<{ file_data: string; file_name?: string; file_type?: string } | null> => {
    if (fileMemoryCache[paymentId]?.file_data) return fileMemoryCache[paymentId];
    try {
      const fileRowName = `${config.fileRowPrefix}${paymentId}`;
      let query = supabase.from('customers').select('bank_details').eq('company_name', fileRowName);
      if (companyId) query = query.eq('company_id', companyId);
      const { data } = await query.maybeSingle();
      if (data?.bank_details?.file_data) {
        const result = {
          file_data: data.bank_details.file_data,
          file_name: data.bank_details.file_name,
          file_type: data.bank_details.file_type,
        };
        fileMemoryCache[paymentId] = result;
        return result;
      }
    } catch (err) {
      console.warn('Could not load payment proof attachment:', err);
    }
    return null;
  };

  const saveSingleFile = async (
    paymentId: string,
    fileData: string,
    fileName?: string,
    fileType?: string,
    companyId?: string
  ): Promise<void> => {
    fileMemoryCache[paymentId] = { file_data: fileData, file_name: fileName, file_type: fileType };
    if (!companyId) return;

    const fileRowName = `${config.fileRowPrefix}${paymentId}`;
    const payload = {
      file_data: fileData,
      file_name: fileName || null,
      file_type: fileType || null,
    };

    try {
      const { data: existing } = await supabase
        .from('customers')
        .select('id')
        .eq('company_id', companyId)
        .eq('company_name', fileRowName)
        .maybeSingle();

      if (existing?.id) {
        await supabase.from('customers').update({ bank_details: payload }).eq('id', existing.id);
      } else {
        await supabase.from('customers').insert([{
          company_id: companyId,
          company_name: fileRowName,
          addresses: [],
          bank_details: payload,
          spoc_details: [],
        }]);
      }
    } catch (err) {
      console.error('Failed to store payment proof attachment:', err);
    }
  };

  const deleteSingleFile = async (paymentId: string, companyId?: string): Promise<void> => {
    delete fileMemoryCache[paymentId];
    if (!companyId) return;
    try {
      await supabase
        .from('customers')
        .delete()
        .eq('company_id', companyId)
        .eq('company_name', `${config.fileRowPrefix}${paymentId}`);
    } catch (err) {
      console.warn('Failed to delete payment proof row:', err);
    }
  };

  const getCurrentFast = async (companyId?: string): Promise<T[]> => {
    const key = getKey(companyId);
    if (memoryCache[key]) return memoryCache[key];
    const { all } = await loadFromDB(companyId);
    return all;
  };

  const saveToDB = async (payments: T[], companyId?: string): Promise<void> => {
    const key = getKey(companyId);
    const lean = stripFileDataForCache(payments);
    memoryCache[key] = lean;
    saveLocalCache(lean);

    try {
      let rowId = rowIdCache[key];
      if (!rowId) {
        let query = supabase.from('customers').select('id').eq('company_name', config.systemRowName);
        if (companyId) query = query.eq('company_id', companyId);
        const { data: existing } = await query.maybeSingle();
        if (existing?.id) {
          rowId = existing.id;
          rowIdCache[key] = rowId;
        }
      }

      if (rowId) {
        await supabase.from('customers').update({ spoc_details: lean }).eq('id', rowId);
      } else if (companyId) {
        const { data: inserted } = await supabase
          .from('customers')
          .insert([{
            company_id: companyId,
            company_name: config.systemRowName,
            addresses: [],
            bank_details: {},
            spoc_details: lean,
          }])
          .select('id')
          .maybeSingle();
        if (inserted?.id) rowIdCache[key] = inserted.id;
      }
    } catch (err) {
      console.error(`Failed to sync ${config.systemRowName} to Supabase:`, err);
    }
  };

  const upsert = async (payment: T, companyId?: string): Promise<PaymentSplit<T>> => {
    config.validatePayment(payment);
    if (!payment.amount || Number(payment.amount) <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    const current = await getCurrentFast(companyId);
    const resolvedId =
      payment.id && !payment.id.startsWith('new-')
        ? payment.id
        : `${config.idPrefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const { file_data, ...rest } = payment;
    const cleanProofIds = (payment.proofIds || [])
      .map((pid) => ({ label: (pid.label || '').trim(), number: (pid.number || '').trim() }))
      .filter((pid) => pid.label || pid.number);

    const baseNormalized = {
      ...rest,
      id: resolvedId,
      companyId: companyId || payment.companyId,
      amount: roundLedger2(Number(payment.amount)),
      paymentDate: payment.paymentDate || getLocalTodayYMD(),
      proofIds: cleanProofIds,
      updatedAt: new Date().toISOString(),
      createdAt: payment.createdAt || new Date().toISOString(),
    } as T;

    const metaToSave = config.normalizePaymentMeta(baseNormalized, resolvedId, companyId);

    const updated =
      payment.id && current.some((p) => p.id === payment.id)
        ? current.map((p) => (p.id === payment.id ? metaToSave : p))
        : [metaToSave, ...current];

    const tasks: Promise<void>[] = [saveToDB(updated, companyId)];
    if (file_data) {
      tasks.push(saveSingleFile(resolvedId, file_data, payment.file_name, payment.file_type, companyId));
    } else if (!payment.file_name) {
      tasks.push(deleteSingleFile(resolvedId, companyId));
    }
    await Promise.all(tasks);

    return splitPayments(updated);
  };

  const softDelete = async (
    id: string,
    companyId?: string,
    deletedBy?: string
  ): Promise<PaymentSplit<T>> => {
    const current = await getCurrentFast(companyId);
    const updated = current.map((p) =>
      p.id === id
        ? {
            ...p,
            _deleted: {
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: deletedBy || 'User',
            },
          }
        : p
    );
    await saveToDB(updated, companyId);
    return splitPayments(updated);
  };

  const restore = async (id: string, companyId?: string): Promise<PaymentSplit<T>> => {
    const current = await getCurrentFast(companyId);
    const updated = current.map((p) => {
      if (p.id === id) {
        const copy = { ...p };
        delete copy._deleted;
        return copy;
      }
      return p;
    });
    await saveToDB(updated, companyId);
    return splitPayments(updated);
  };

  const permanentDelete = async (id: string, companyId?: string): Promise<PaymentSplit<T>> => {
    const current = await getCurrentFast(companyId);
    const updated = current.filter((p) => p.id !== id);
    await Promise.all([saveToDB(updated, companyId), deleteSingleFile(id, companyId)]);
    return splitPayments(updated);
  };

  return {
    splitPayments,
    getCached,
    hydrateFromRow,
    loadFromDB,
    loadFile,
    saveToDB,
    upsert,
    softDelete,
    restore,
    permanentDelete,
  };
}

export interface GenericFifoItemAllocation<TDoc> {
  doc: TDoc;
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

export interface GenericFifoCycleResult<TDoc, TPayment extends BaseLedgerPayment> {
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  advanceCredit: number;
  overdueAmount: number;
  maxDelayDays: number;
  openCount: number;
  partialCount: number;
  settledCount: number;
  totalDocsCount: number;
  nextDueDate: string;
  earliestPendingDate: string;
  latestPaymentDate: string;
  cycleStatus: 'Overdue' | 'Ongoing' | 'Advance Credit' | 'Settled';
  allocations: GenericFifoItemAllocation<TDoc>[];
  sortedPayments: TPayment[];
}

/**
 * Shared FIFO nearest-due allocation calculation across Customer Invoices & Vendor Bills.
 */
export function allocateFifoCycle<TDoc, TPayment extends BaseLedgerPayment>(params: {
  docs: TDoc[];
  payments: TPayment[];
  today: string;
  getAmount: (doc: TDoc) => number;
  getDocDate: (doc: TDoc) => string;
  getDueDate: (doc: TDoc) => string | undefined;
  getDocNumber: (doc: TDoc) => string;
}): GenericFifoCycleResult<TDoc, TPayment> {
  const { docs, payments, today, getAmount, getDocDate, getDueDate, getDocNumber } = params;

  const sortedDocs = [...docs].sort((a, b) => {
    const dueA = getEffectiveDueDate(getDueDate(a), getDocDate(a)).dueDate;
    const dueB = getEffectiveDueDate(getDueDate(b), getDocDate(b)).dueDate;
    if (dueA !== dueB) return dueA.localeCompare(dueB);
    const dateA = getDocDate(a) || '';
    const dateB = getDocDate(b) || '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return (getDocNumber(a) || '').localeCompare(getDocNumber(b) || '');
  });

  const sortedPayments = [...payments].sort((a, b) => {
    if (a.paymentDate !== b.paymentDate) return b.paymentDate.localeCompare(a.paymentDate);
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  const totalPaid = roundLedger2(payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0));
  let remainingPool = totalPaid;

  let totalBilled = 0;
  let totalDue = 0;
  let overdueAmount = 0;
  let maxDelayDays = 0;
  let openCount = 0;
  let partialCount = 0;
  let settledCount = 0;
  let nextDueDate = '';
  let earliestPendingDate = '';

  const allocations: GenericFifoItemAllocation<TDoc>[] = sortedDocs.map((doc) => {
    const docAmt = roundLedger2(Number(getAmount(doc)) || 0);
    totalBilled = roundLedger2(totalBilled + docAmt);

    const docDate = getDocDate(doc) || getLocalTodayYMD();
    const { dueDate, usesDefault } = getEffectiveDueDate(getDueDate(doc), docDate);
    const allocated = roundLedger2(Math.min(remainingPool, docAmt));
    remainingPool = roundLedger2(Math.max(0, remainingPool - allocated));
    const remainingDue = roundLedger2(Math.max(0, docAmt - allocated));

    const isSettled = remainingDue <= 0.01;
    const effectiveStatus: 'Paid' | 'Pending' = isSettled ? 'Paid' : 'Pending';
    const isPartiallyPaid = allocated > 0.01 && !isSettled;
    const isOverdue = !isSettled && !!dueDate && dueDate < today;
    const delayDays = isOverdue ? diffDaysYMD(dueDate, today) : 0;

    if (isSettled) {
      settledCount++;
    } else {
      openCount++;
      if (isPartiallyPaid) partialCount++;
      totalDue = roundLedger2(totalDue + remainingDue);
      if (!nextDueDate || dueDate < nextDueDate) nextDueDate = dueDate;
      if (!earliestPendingDate || docDate < earliestPendingDate) earliestPendingDate = docDate;
      if (isOverdue) {
        overdueAmount = roundLedger2(overdueAmount + remainingDue);
        if (delayDays > maxDelayDays) maxDelayDays = delayDays;
      }
    }

    return {
      doc,
      effectiveDueDate: dueDate,
      usesDefaultDueDate: usesDefault,
      totalAmount: docAmt,
      allocatedAmount: allocated,
      remainingDue: isSettled ? 0 : remainingDue,
      effectiveStatus,
      isPartiallyPaid,
      isOverdue,
      delayDays,
    };
  });

  const advanceCredit = remainingPool > 0.01 ? remainingPool : 0;
  const latestPaymentDate = sortedPayments[0]?.paymentDate || '';

  let cycleStatus: GenericFifoCycleResult<TDoc, TPayment>['cycleStatus'] = 'Settled';
  if (maxDelayDays > 0 || overdueAmount > 0.01) {
    cycleStatus = 'Overdue';
  } else if (totalDue > 0.01) {
    cycleStatus = 'Ongoing';
  } else if (advanceCredit > 0.01) {
    cycleStatus = 'Advance Credit';
  }

  return {
    totalBilled,
    totalPaid,
    totalDue,
    advanceCredit,
    overdueAmount,
    maxDelayDays,
    openCount,
    partialCount,
    settledCount,
    totalDocsCount: sortedDocs.length,
    nextDueDate,
    earliestPendingDate,
    latestPaymentDate,
    cycleStatus,
    allocations,
    sortedPayments,
  };
}

// =========================================================================
// CUSTOMER (SELL) PAYMENT STORE & LEDGER COMPUTATION
// =========================================================================

const customerPaymentStore = createSystemPaymentStore<CustomerPayment>({
  cacheKeyName: PAYMENTS_CACHE_KEY,
  systemRowName: SYSTEM_PAYMENTS_ROW,
  fileRowPrefix: PAYMENT_FILE_ROW_PREFIX,
  idPrefix: 'pay',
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

export const splitCustomerPayments = customerPaymentStore.splitPayments;
export const getCachedCustomerPayments = customerPaymentStore.getCached;
export const hydrateCustomerPaymentsFromRow = customerPaymentStore.hydrateFromRow;
export const loadCustomerPaymentsFromDB = customerPaymentStore.loadFromDB;
export const loadCustomerPaymentFile = customerPaymentStore.loadFile;
export const saveCustomerPaymentsToDB = customerPaymentStore.saveToDB;
export const upsertCustomerPayment = customerPaymentStore.upsert;
export const softDeleteCustomerPayment = customerPaymentStore.softDelete;
export const restoreCustomerPayment = customerPaymentStore.restore;
export const permanentDeleteCustomerPayment = customerPaymentStore.permanentDelete;

function resolveCustomerMatcher(customers: Customer[]) {
  const byId = new Map<string, Customer>();
  const byName = new Map<string, Customer>();
  customers.forEach((c) => {
    byId.set(c.id, c);
    byName.set(c.companyName.trim().toLowerCase(), c);
  });

  return (customerId?: string, customerName?: string) => {
    if (customerId && byId.has(customerId)) {
      const c = byId.get(customerId)!;
      return {
        key: c.id,
        customerId: c.id,
        customerName: c.companyName,
        gstin: c.gstin || c.addresses?.[0]?.gstin || '',
      };
    }
    const cleanName = (customerName || 'Unknown Customer').trim();
    const matched = byName.get(cleanName.toLowerCase());
    if (matched) {
      return {
        key: matched.id,
        customerId: matched.id,
        customerName: matched.companyName,
        gstin: matched.gstin || matched.addresses?.[0]?.gstin || '',
      };
    }
    return {
      key: `name:${cleanName.toLowerCase()}`,
      customerId: undefined,
      customerName: cleanName,
      gstin: '',
    };
  };
}

export function computeAllCustomerLedgers(
  customers: Customer[],
  activeInvoices: Invoice[],
  activePayments: CustomerPayment[]
): {
  ledgers: CustomerLedgerSummary[];
  invoiceAllocationsById: Map<string, LedgerInvoiceAllocation>;
} {
  const today = getLocalTodayYMD();
  const resolveCustomer = resolveCustomerMatcher(customers);

  const groupMap = new Map<
    string,
    {
      customerId?: string;
      customerName: string;
      gstin: string;
      invoices: Invoice[];
      payments: CustomerPayment[];
    }
  >();

  for (const c of customers) {
    groupMap.set(c.id, {
      customerId: c.id,
      customerName: c.companyName,
      gstin: c.gstin || c.addresses?.[0]?.gstin || '',
      invoices: [],
      payments: [],
    });
  }

  for (const inv of activeInvoices) {
    if (inv.status === 'Cancelled' || inv.status === 'Deleted' || inv.billingAddress?._deleted?.isDeleted) {
      continue;
    }
    const info = resolveCustomer(inv.customerId, inv.customerName);
    let bucket = groupMap.get(info.key);
    if (!bucket) {
      bucket = {
        customerId: info.customerId,
        customerName: info.customerName,
        gstin: info.gstin,
        invoices: [],
        payments: [],
      };
      groupMap.set(info.key, bucket);
    }
    bucket.invoices.push(inv);
  }

  for (const pay of activePayments) {
    if (pay._deleted?.isDeleted) continue;
    const info = resolveCustomer(pay.customerId, pay.customerName);
    let bucket = groupMap.get(info.key);
    if (!bucket) {
      bucket = {
        customerId: info.customerId,
        customerName: info.customerName,
        gstin: info.gstin,
        invoices: [],
        payments: [],
      };
      groupMap.set(info.key, bucket);
    }
    bucket.payments.push(pay);
  }

  const ledgers: CustomerLedgerSummary[] = [];
  const invoiceAllocationsById = new Map<string, LedgerInvoiceAllocation>();

  for (const [customerKey, group] of groupMap.entries()) {
    const cycle = allocateFifoCycle({
      docs: group.invoices,
      payments: group.payments,
      today,
      getAmount: (inv) => Number(inv.amount) || 0,
      getDocDate: (inv) => inv.date,
      getDueDate: (inv) => inv.dueDate,
      getDocNumber: (inv) => inv.invoiceNumber,
    });

    const invoiceAllocations: LedgerInvoiceAllocation[] = cycle.allocations.map((a) => {
      const mapped: LedgerInvoiceAllocation = {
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
      invoiceAllocationsById.set(a.doc.id, mapped);
      return mapped;
    });

    ledgers.push({
      customerKey,
      customerId: group.customerId,
      customerName: group.customerName,
      gstin: group.gstin,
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

  return { ledgers, invoiceAllocationsById };
}

export function computeInvoiceStatusUpdates(
  customers: Customer[],
  activeInvoices: Invoice[],
  activePayments: CustomerPayment[]
): { id: string; nextStatus: 'Paid' | 'Pending' }[] {
  const { invoiceAllocationsById } = computeAllCustomerLedgers(customers, activeInvoices, activePayments);
  const updates: { id: string; nextStatus: 'Paid' | 'Pending' }[] = [];

  for (const inv of activeInvoices) {
    if (inv.status === 'Cancelled' || inv.status === 'Deleted') continue;
    const alloc = invoiceAllocationsById.get(inv.id);
    if (!alloc) continue;
    if (inv.status !== alloc.effectiveStatus) {
      updates.push({ id: inv.id, nextStatus: alloc.effectiveStatus });
    }
  }

  return updates;
}

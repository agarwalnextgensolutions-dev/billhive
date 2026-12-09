import { Customer, CustomerPayment, Invoice } from '../types';
import { calculateDueDateFromTerm } from '../components/DueDatePicker';
import { supabase } from './supabaseClient';

const PAYMENTS_CACHE_KEY = 'billhive_customer_payments_store';
const SYSTEM_PAYMENTS_ROW = '__SYSTEM_CUSTOMER_PAYMENTS__';
export const PAYMENT_FILE_ROW_PREFIX = '__SYSTEM_PAYMENT_FILE__';

export interface CustomerPaymentSplit {
  active: CustomerPayment[];
  deleted: CustomerPayment[];
  all: CustomerPayment[];
}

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

// Fast in-memory caches
const paymentsMemoryCache: Record<string, CustomerPayment[]> = {};
const paymentsRowIdCache: Record<string, string> = {};
const paymentFileMemoryCache: Record<string, { file_data: string; file_name?: string; file_type?: string }> = {};

const cacheKey = (companyId?: string) => companyId || '__default__';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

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

export function getInvoiceEffectiveDueDate(inv: Invoice): { dueDate: string; usesDefault: boolean } {
  if (inv.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(inv.dueDate)) {
    return { dueDate: inv.dueDate, usesDefault: false };
  }
  return {
    dueDate: calculateDueDateFromTerm(inv.date, '3m'),
    usesDefault: true,
  };
}

export function splitCustomerPayments(payments: CustomerPayment[]): CustomerPaymentSplit {
  const active = payments.filter((p) => !p._deleted?.isDeleted);
  const deleted = payments.filter((p) => !!p._deleted?.isDeleted);
  return { active, deleted, all: payments };
}

function stripFileDataForCache(payments: CustomerPayment[]): CustomerPayment[] {
  return payments.map((p) => {
    if (p.file_data) {
      paymentFileMemoryCache[p.id] = {
        file_data: p.file_data,
        file_name: p.file_name,
        file_type: p.file_type,
      };
      const { file_data: _omitted, ...meta } = p;
      return meta;
    }
    return p;
  });
}

function safeSaveLocalCache(payments: CustomerPayment[]) {
  try {
    const lean = stripFileDataForCache(payments);
    localStorage.setItem(PAYMENTS_CACHE_KEY, JSON.stringify(lean));
  } catch (err) {
    console.warn('Could not update customer payments localStorage cache:', err);
  }
}

export function getCachedCustomerPayments(): CustomerPaymentSplit | null {
  const cached = localStorage.getItem(PAYMENTS_CACHE_KEY);
  if (!cached) return null;
  try {
    const parsed = JSON.parse(cached);
    if (Array.isArray(parsed)) return splitCustomerPayments(parsed);
  } catch {
    // ignore parse error
  }
  return null;
}

export function hydrateCustomerPaymentsFromRow(row: any, companyId?: string): CustomerPaymentSplit {
  const key = cacheKey(companyId);
  if (row?.id) {
    paymentsRowIdCache[key] = row.id;
  }
  const rawPayments: CustomerPayment[] = Array.isArray(row?.spoc_details) ? row.spoc_details : [];
  const lean = stripFileDataForCache(rawPayments);
  paymentsMemoryCache[key] = lean;
  safeSaveLocalCache(lean);
  return splitCustomerPayments(lean);
}

export async function loadCustomerPaymentsFromDB(companyId?: string): Promise<CustomerPaymentSplit> {
  const key = cacheKey(companyId);
  try {
    let query = supabase.from('customers').select('id, spoc_details').eq('company_name', SYSTEM_PAYMENTS_ROW);
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query.maybeSingle();

    if (!error && data && Array.isArray(data.spoc_details)) {
      return hydrateCustomerPaymentsFromRow(data, companyId);
    }

    if (companyId && (!data || error)) {
      const initial: CustomerPayment[] = [];
      const { data: inserted } = await supabase
        .from('customers')
        .insert([{
          company_id: companyId,
          company_name: SYSTEM_PAYMENTS_ROW,
          addresses: [],
          bank_details: {},
          spoc_details: initial,
        }])
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        paymentsRowIdCache[key] = inserted.id;
      }
      paymentsMemoryCache[key] = initial;
      safeSaveLocalCache(initial);
      return splitCustomerPayments(initial);
    }
  } catch (err) {
    console.warn('Could not load customer payments from Supabase, checking cache:', err);
  }

  if (paymentsMemoryCache[key]) {
    return splitCustomerPayments(paymentsMemoryCache[key]);
  }
  return getCachedCustomerPayments() || splitCustomerPayments([]);
}

export async function loadCustomerPaymentFile(
  paymentId: string,
  companyId?: string
): Promise<{ file_data: string; file_name?: string; file_type?: string } | null> {
  if (paymentFileMemoryCache[paymentId]?.file_data) {
    return paymentFileMemoryCache[paymentId];
  }

  try {
    const fileRowName = `${PAYMENT_FILE_ROW_PREFIX}${paymentId}`;
    let query = supabase
      .from('customers')
      .select('bank_details')
      .eq('company_name', fileRowName);
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data } = await query.maybeSingle();
    if (data?.bank_details?.file_data) {
      const result = {
        file_data: data.bank_details.file_data,
        file_name: data.bank_details.file_name,
        file_type: data.bank_details.file_type,
      };
      paymentFileMemoryCache[paymentId] = result;
      return result;
    }
  } catch (err) {
    console.warn('Could not load payment proof attachment:', err);
  }
  return null;
}

async function saveSinglePaymentFile(
  paymentId: string,
  fileData: string,
  fileName?: string,
  fileType?: string,
  companyId?: string
): Promise<void> {
  paymentFileMemoryCache[paymentId] = {
    file_data: fileData,
    file_name: fileName,
    file_type: fileType,
  };
  if (!companyId) return;

  const fileRowName = `${PAYMENT_FILE_ROW_PREFIX}${paymentId}`;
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
      await supabase
        .from('customers')
        .update({ bank_details: payload })
        .eq('id', existing.id);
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
}

async function deleteSinglePaymentFile(paymentId: string, companyId?: string): Promise<void> {
  delete paymentFileMemoryCache[paymentId];
  if (!companyId) return;
  try {
    await supabase
      .from('customers')
      .delete()
      .eq('company_id', companyId)
      .eq('company_name', `${PAYMENT_FILE_ROW_PREFIX}${paymentId}`);
  } catch (err) {
    console.warn('Failed to delete payment proof row:', err);
  }
}

async function getCurrentPaymentsFast(companyId?: string): Promise<CustomerPayment[]> {
  const key = cacheKey(companyId);
  if (paymentsMemoryCache[key]) {
    return paymentsMemoryCache[key];
  }
  const { all } = await loadCustomerPaymentsFromDB(companyId);
  return all;
}

export async function saveCustomerPaymentsToDB(payments: CustomerPayment[], companyId?: string): Promise<void> {
  const key = cacheKey(companyId);
  const lean = stripFileDataForCache(payments);
  paymentsMemoryCache[key] = lean;
  safeSaveLocalCache(lean);

  try {
    let rowId = paymentsRowIdCache[key];
    if (!rowId) {
      let query = supabase.from('customers').select('id').eq('company_name', SYSTEM_PAYMENTS_ROW);
      if (companyId) {
        query = query.eq('company_id', companyId);
      }
      const { data: existing } = await query.maybeSingle();
      if (existing?.id) {
        rowId = existing.id;
        paymentsRowIdCache[key] = rowId;
      }
    }

    if (rowId) {
      await supabase
        .from('customers')
        .update({ spoc_details: lean })
        .eq('id', rowId);
    } else if (companyId) {
      const { data: inserted } = await supabase
        .from('customers')
        .insert([{
          company_id: companyId,
          company_name: SYSTEM_PAYMENTS_ROW,
          addresses: [],
          bank_details: {},
          spoc_details: lean,
        }])
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        paymentsRowIdCache[key] = inserted.id;
      }
    }
  } catch (err) {
    console.error('Failed to sync customer payments to Supabase:', err);
  }
}

export async function upsertCustomerPayment(
  payment: CustomerPayment,
  companyId?: string
): Promise<CustomerPaymentSplit> {
  if (!payment.customerName?.trim()) {
    throw new Error('Customer selection is mandatory.');
  }
  if (!payment.amount || Number(payment.amount) <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const current = await getCurrentPaymentsFast(companyId);
  const resolvedId =
    payment.id && !payment.id.startsWith('new-')
      ? payment.id
      : `pay-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const { file_data, ...rest } = payment;
  const cleanProofIds = (payment.proofIds || [])
    .map((pid) => ({ label: (pid.label || '').trim(), number: (pid.number || '').trim() }))
    .filter((pid) => pid.label || pid.number);

  const metaToSave: CustomerPayment = {
    ...rest,
    id: resolvedId,
    companyId: companyId || payment.companyId,
    customerName: payment.customerName.trim(),
    amount: round2(Number(payment.amount)),
    paymentDate: payment.paymentDate || getLocalTodayYMD(),
    proofIds: cleanProofIds,
    updatedAt: new Date().toISOString(),
    createdAt: payment.createdAt || new Date().toISOString(),
  };

  let updated: CustomerPayment[];
  if (payment.id && current.some((p) => p.id === payment.id)) {
    updated = current.map((p) => (p.id === payment.id ? metaToSave : p));
  } else {
    updated = [metaToSave, ...current];
  }

  const tasks: Promise<void>[] = [saveCustomerPaymentsToDB(updated, companyId)];
  if (file_data) {
    tasks.push(saveSinglePaymentFile(resolvedId, file_data, payment.file_name, payment.file_type, companyId));
  } else if (!payment.file_name) {
    tasks.push(deleteSinglePaymentFile(resolvedId, companyId));
  }
  await Promise.all(tasks);

  return splitCustomerPayments(updated);
}

export async function softDeleteCustomerPayment(
  id: string,
  companyId?: string,
  deletedBy?: string
): Promise<CustomerPaymentSplit> {
  const current = await getCurrentPaymentsFast(companyId);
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
  await saveCustomerPaymentsToDB(updated, companyId);
  return splitCustomerPayments(updated);
}

export async function restoreCustomerPayment(
  id: string,
  companyId?: string
): Promise<CustomerPaymentSplit> {
  const current = await getCurrentPaymentsFast(companyId);
  const updated = current.map((p) => {
    if (p.id === id) {
      const copy = { ...p };
      delete copy._deleted;
      return copy;
    }
    return p;
  });
  await saveCustomerPaymentsToDB(updated, companyId);
  return splitCustomerPayments(updated);
}

export async function permanentDeleteCustomerPayment(
  id: string,
  companyId?: string
): Promise<CustomerPaymentSplit> {
  const current = await getCurrentPaymentsFast(companyId);
  const updated = current.filter((p) => p.id !== id);
  await Promise.all([
    saveCustomerPaymentsToDB(updated, companyId),
    deleteSinglePaymentFile(id, companyId),
  ]);
  return splitCustomerPayments(updated);
}

/**
 * Resolves a canonical key for matching customers, invoices, and payments cleanly.
 */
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

/**
 * Computes customer-wise FIFO nearest-due invoice balancing, delay tracking,
 * partial settlement status, and advance/unallocated credits.
 *
 * Cancelled and deleted invoices are excluded automatically so amounts readjust cleanly.
 */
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

  // Seed registered customers
  for (const c of customers) {
    groupMap.set(c.id, {
      customerId: c.id,
      customerName: c.companyName,
      gstin: c.gstin || c.addresses?.[0]?.gstin || '',
      invoices: [],
      payments: [],
    });
  }

  // Group non-cancelled, non-deleted active invoices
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

  // Group active (non-deleted) payments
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
    // Sort invoices by nearest effective due date first (FIFO nearest due)
    const sortedInvoices = [...group.invoices].sort((a, b) => {
      const dueA = getInvoiceEffectiveDueDate(a).dueDate;
      const dueB = getInvoiceEffectiveDueDate(b).dueDate;
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.invoiceNumber || '').localeCompare(b.invoiceNumber || '');
    });

    const sortedPayments = [...group.payments].sort((a, b) => {
      if (a.paymentDate !== b.paymentDate) return b.paymentDate.localeCompare(a.paymentDate);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    const totalPaid = round2(group.payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0));
    let remainingPool = totalPaid;

    let totalInvoiced = 0;
    let totalDue = 0;
    let overdueAmount = 0;
    let maxDelayDays = 0;
    let openInvoicesCount = 0;
    let partialInvoicesCount = 0;
    let settledInvoicesCount = 0;
    let nextDueDate = '';
    let earliestPendingDate = '';

    const invoiceAllocations: LedgerInvoiceAllocation[] = sortedInvoices.map((inv) => {
      const invAmt = round2(Number(inv.amount) || 0);
      totalInvoiced = round2(totalInvoiced + invAmt);

      const { dueDate, usesDefault } = getInvoiceEffectiveDueDate(inv);
      const allocated = round2(Math.min(remainingPool, invAmt));
      remainingPool = round2(Math.max(0, remainingPool - allocated));
      const remainingDue = round2(Math.max(0, invAmt - allocated));

      const isSettled = remainingDue <= 0.01;
      const effectiveStatus: 'Paid' | 'Pending' = isSettled ? 'Paid' : 'Pending';
      const isPartiallyPaid = allocated > 0.01 && !isSettled;
      const isOverdue = !isSettled && !!dueDate && dueDate < today;
      const delayDays = isOverdue ? diffDaysYMD(dueDate, today) : 0;

      if (isSettled) {
        settledInvoicesCount++;
      } else {
        openInvoicesCount++;
        if (isPartiallyPaid) partialInvoicesCount++;
        totalDue = round2(totalDue + remainingDue);
        if (!nextDueDate || dueDate < nextDueDate) {
          nextDueDate = dueDate;
        }
        if (!earliestPendingDate || inv.date < earliestPendingDate) {
          earliestPendingDate = inv.date;
        }
        if (isOverdue) {
          overdueAmount = round2(overdueAmount + remainingDue);
          if (delayDays > maxDelayDays) maxDelayDays = delayDays;
        }
      }

      const allocation: LedgerInvoiceAllocation = {
        invoice: inv,
        effectiveDueDate: dueDate,
        usesDefaultDueDate: usesDefault,
        totalAmount: invAmt,
        allocatedAmount: allocated,
        remainingDue: isSettled ? 0 : remainingDue,
        effectiveStatus,
        isPartiallyPaid,
        isOverdue,
        delayDays,
      };
      invoiceAllocationsById.set(inv.id, allocation);
      return allocation;
    });

    const advanceCredit = remainingPool > 0.01 ? remainingPool : 0;
    const latestPaymentDate = sortedPayments[0]?.paymentDate || '';

    let cycleStatus: CustomerLedgerSummary['cycleStatus'] = 'Settled';
    if (maxDelayDays > 0 || overdueAmount > 0.01) {
      cycleStatus = 'Overdue';
    } else if (totalDue > 0.01) {
      cycleStatus = 'Ongoing';
    } else if (advanceCredit > 0.01) {
      cycleStatus = 'Advance Credit';
    }

    ledgers.push({
      customerKey,
      customerId: group.customerId,
      customerName: group.customerName,
      gstin: group.gstin,
      totalInvoiced,
      totalPaid,
      totalDue,
      advanceCredit,
      overdueAmount,
      maxDelayDays,
      openInvoicesCount,
      partialInvoicesCount,
      settledInvoicesCount,
      totalInvoicesCount: sortedInvoices.length,
      nextDueDate,
      earliestPendingDate,
      latestPaymentDate,
      cycleStatus,
      invoiceAllocations,
      payments: sortedPayments,
    });
  }

  return { ledgers, invoiceAllocationsById };
}

/**
 * Checks whether any active invoices should flip between 'Paid' and 'Pending'
 * after ledger payment changes or invoice cancellations/deletions/creations.
 */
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

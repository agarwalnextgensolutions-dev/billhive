import { PurchaseBill } from '../types';
import { supabase } from './supabaseClient';

const PURCHASE_BILLS_CACHE_KEY = 'billhive_purchase_bills_store';
const SYSTEM_PURCHASE_BILLS_ROW = '__SYSTEM_PURCHASE_BILLS__';
const BILL_FILE_ROW_PREFIX = '__SYSTEM_BILL_FILE__';

export interface PurchaseBillSplit {
  active: PurchaseBill[];
  deleted: PurchaseBill[];
  all: PurchaseBill[];
}

// Fast in-memory caches to prevent downloading/re-uploading giant blobs on every action
const billsMemoryCache: Record<string, PurchaseBill[]> = {};
const billsRowIdCache: Record<string, string> = {};
const billFileMemoryCache: Record<string, { file_data: string; file_name?: string; file_type?: string }> = {};

const cacheKey = (companyId?: string) => companyId || '__default__';

export function splitPurchaseBills(bills: PurchaseBill[]): PurchaseBillSplit {
  const active = bills.filter((b) => !b._deleted?.isDeleted);
  const deleted = bills.filter((b) => !!b._deleted?.isDeleted);
  return { active, deleted, all: bills };
}

function stripFileDataForCache(bills: PurchaseBill[]): PurchaseBill[] {
  return bills.map((b) => {
    if (b.file_data) {
      billFileMemoryCache[b.id] = {
        file_data: b.file_data,
        file_name: b.file_name,
        file_type: b.file_type,
      };
      const { file_data: _omitted, ...meta } = b;
      return meta;
    }
    return b;
  });
}

function safeSaveLocalCache(bills: PurchaseBill[]) {
  try {
    const lean = stripFileDataForCache(bills);
    localStorage.setItem(PURCHASE_BILLS_CACHE_KEY, JSON.stringify(lean));
  } catch (err) {
    console.warn('Could not update purchase bills localStorage cache:', err);
  }
}

export function getCachedPurchaseBills(): PurchaseBillSplit | null {
  const cached = localStorage.getItem(PURCHASE_BILLS_CACHE_KEY);
  if (!cached) return null;
  try {
    const parsed = JSON.parse(cached);
    if (Array.isArray(parsed)) return splitPurchaseBills(parsed);
  } catch {
    // ignore parse error
  }
  return null;
}

/**
 * Hydrates in-memory & localStorage caches directly from a pre-fetched __SYSTEM_PURCHASE_BILLS__ DB row.
 */
export function hydratePurchaseBillsFromRow(row: any, companyId?: string): PurchaseBillSplit {
  const key = cacheKey(companyId);
  if (row?.id) {
    billsRowIdCache[key] = row.id;
  }
  const rawBills: PurchaseBill[] = Array.isArray(row?.spoc_details) ? row.spoc_details : [];
  const leanBills = stripFileDataForCache(rawBills);
  billsMemoryCache[key] = leanBills;
  safeSaveLocalCache(leanBills);
  return splitPurchaseBills(leanBills);
}

/**
 * Loads all purchase bills from Supabase (__SYSTEM_PURCHASE_BILLS__ row in customers table),
 * falling back to memory and localStorage caches.
 */
export async function loadPurchaseBillsFromDB(companyId?: string): Promise<PurchaseBillSplit> {
  const key = cacheKey(companyId);
  try {
    let query = supabase.from('customers').select('id, spoc_details').eq('company_name', SYSTEM_PURCHASE_BILLS_ROW);
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query.maybeSingle();

    if (!error && data && Array.isArray(data.spoc_details)) {
      return hydratePurchaseBillsFromRow(data, companyId);
    }

    // Initialize row if not present
    if (companyId && (!data || error)) {
      const initialBills: PurchaseBill[] = [];
      const { data: inserted } = await supabase
        .from('customers')
        .insert([{
          company_id: companyId,
          company_name: SYSTEM_PURCHASE_BILLS_ROW,
          addresses: [],
          bank_details: {},
          spoc_details: initialBills,
        }])
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        billsRowIdCache[key] = inserted.id;
      }
      billsMemoryCache[key] = initialBills;
      safeSaveLocalCache(initialBills);
      return splitPurchaseBills(initialBills);
    }
  } catch (err) {
    console.warn('Could not load purchase bills from Supabase, checking local cache:', err);
  }

  if (billsMemoryCache[key]) {
    return splitPurchaseBills(billsMemoryCache[key]);
  }
  return getCachedPurchaseBills() || splitPurchaseBills([]);
}

/**
 * Lazy-loads the heavy Base64 attachment (PDF/Image) for a single bill only when opened/edited.
 */
export async function loadPurchaseBillFile(
  billId: string,
  companyId?: string
): Promise<{ file_data: string; file_name?: string; file_type?: string } | null> {
  if (billFileMemoryCache[billId]?.file_data) {
    return billFileMemoryCache[billId];
  }

  try {
    const fileRowName = `${BILL_FILE_ROW_PREFIX}${billId}`;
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
      billFileMemoryCache[billId] = result;
      return result;
    }

    // Legacy fallback: check if inline file_data exists inside __SYSTEM_PURCHASE_BILLS__
    let legacyQuery = supabase
      .from('customers')
      .select('spoc_details')
      .eq('company_name', SYSTEM_PURCHASE_BILLS_ROW);
    if (companyId) {
      legacyQuery = legacyQuery.eq('company_id', companyId);
    }
    const { data: legacyData } = await legacyQuery.maybeSingle();
    if (Array.isArray(legacyData?.spoc_details)) {
      const found = (legacyData.spoc_details as PurchaseBill[]).find((b) => b.id === billId);
      if (found?.file_data) {
        const result = {
          file_data: found.file_data,
          file_name: found.file_name,
          file_type: found.file_type,
        };
        billFileMemoryCache[billId] = result;
        return result;
      }
    }
  } catch (err) {
    console.warn('Could not load purchase bill attachment:', err);
  }

  return null;
}

async function saveSingleBillFile(
  billId: string,
  fileData: string,
  fileName?: string,
  fileType?: string,
  companyId?: string
): Promise<void> {
  billFileMemoryCache[billId] = {
    file_data: fileData,
    file_name: fileName,
    file_type: fileType,
  };

  if (!companyId) return;

  const fileRowName = `${BILL_FILE_ROW_PREFIX}${billId}`;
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
    console.error('Failed to store bill attachment:', err);
  }
}

async function deleteSingleBillFile(billId: string, companyId?: string): Promise<void> {
  delete billFileMemoryCache[billId];
  if (!companyId) return;
  try {
    await supabase
      .from('customers')
      .delete()
      .eq('company_id', companyId)
      .eq('company_name', `${BILL_FILE_ROW_PREFIX}${billId}`);
  } catch (err) {
    console.warn('Failed to delete bill attachment row:', err);
  }
}

async function getCurrentBillsFast(companyId?: string): Promise<PurchaseBill[]> {
  const key = cacheKey(companyId);
  if (billsMemoryCache[key]) {
    return billsMemoryCache[key];
  }
  const { all } = await loadPurchaseBillsFromDB(companyId);
  return all;
}

/**
 * Persists the lean purchase bills metadata array to Supabase and localStorage.
 */
export async function savePurchaseBillsToDB(bills: PurchaseBill[], companyId?: string): Promise<void> {
  const key = cacheKey(companyId);
  const leanBills = stripFileDataForCache(bills);
  billsMemoryCache[key] = leanBills;
  safeSaveLocalCache(leanBills);

  try {
    let rowId = billsRowIdCache[key];
    if (!rowId) {
      let query = supabase.from('customers').select('id').eq('company_name', SYSTEM_PURCHASE_BILLS_ROW);
      if (companyId) {
        query = query.eq('company_id', companyId);
      }
      const { data: existing } = await query.maybeSingle();
      if (existing?.id) {
        rowId = existing.id;
        billsRowIdCache[key] = rowId;
      }
    }

    if (rowId) {
      await supabase
        .from('customers')
        .update({ spoc_details: leanBills })
        .eq('id', rowId);
    } else if (companyId) {
      const { data: inserted } = await supabase
        .from('customers')
        .insert([{
          company_id: companyId,
          company_name: SYSTEM_PURCHASE_BILLS_ROW,
          addresses: [],
          bank_details: {},
          spoc_details: leanBills,
        }])
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        billsRowIdCache[key] = inserted.id;
      }
    }
  } catch (err) {
    console.error('Failed to sync purchase bills to Supabase:', err);
  }
}

/**
 * Creates or updates a single purchase bill.
 * Validates mandatory seller_gstin and buyer_gstin.
 */
export async function upsertPurchaseBill(bill: PurchaseBill, companyId?: string): Promise<PurchaseBillSplit> {
  const sellerGstin = (bill.seller_gstin || '').trim().toUpperCase();
  const buyerGstin = (bill.buyer_gstin || '').trim().toUpperCase();

  if (!sellerGstin) {
    throw new Error('Seller GSTIN is mandatory.');
  }
  if (!buyerGstin) {
    throw new Error('Buyer GSTIN is mandatory.');
  }

  const current = await getCurrentBillsFast(companyId);

  const resolvedId = bill.id && !bill.id.startsWith('new-')
    ? bill.id
    : `bill-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const { file_data, ...restBill } = bill;

  const billMetaToSave: PurchaseBill = {
    ...restBill,
    id: resolvedId,
    seller_gstin: sellerGstin,
    buyer_gstin: buyerGstin,
    companyId: companyId || bill.companyId,
    updated_at: new Date().toISOString(),
    created_at: bill.created_at || new Date().toISOString(),
  };

  let updated: PurchaseBill[];
  if (bill.id && current.some((b) => b.id === bill.id)) {
    updated = current.map((b) => (b.id === bill.id ? billMetaToSave : b));
  } else {
    updated = [billMetaToSave, ...current];
  }

  // Run attachment upload and metadata update in parallel!
  const tasks: Promise<void>[] = [savePurchaseBillsToDB(updated, companyId)];
  if (file_data) {
    tasks.push(saveSingleBillFile(resolvedId, file_data, bill.file_name, bill.file_type, companyId));
  }
  await Promise.all(tasks);

  return splitPurchaseBills(updated);
}

/**
 * Marks a purchase bill as soft-deleted.
 */
export async function softDeletePurchaseBill(
  id: string,
  companyId?: string,
  deletedBy?: string
): Promise<PurchaseBillSplit> {
  const current = await getCurrentBillsFast(companyId);
  const updated = current.map((b) => {
    if (b.id === id) {
      return {
        ...b,
        _deleted: {
          isDeleted: true,
          deletedAt: new Date().toISOString(),
          deletedBy: deletedBy || 'User',
        },
      };
    }
    return b;
  });

  await savePurchaseBillsToDB(updated, companyId);
  return splitPurchaseBills(updated);
}

/**
 * Restores a soft-deleted purchase bill.
 */
export async function restorePurchaseBill(id: string, companyId?: string): Promise<PurchaseBillSplit> {
  const current = await getCurrentBillsFast(companyId);
  const updated = current.map((b) => {
    if (b.id === id) {
      const copy = { ...b };
      delete copy._deleted;
      return copy;
    }
    return b;
  });

  await savePurchaseBillsToDB(updated, companyId);
  return splitPurchaseBills(updated);
}

/**
 * Permanently removes a purchase bill and any stored attachment row.
 */
export async function permanentDeletePurchaseBill(id: string, companyId?: string): Promise<PurchaseBillSplit> {
  const current = await getCurrentBillsFast(companyId);
  const updated = current.filter((b) => b.id !== id);

  await Promise.all([
    savePurchaseBillsToDB(updated, companyId),
    deleteSingleBillFile(id, companyId),
  ]);
  return splitPurchaseBills(updated);
}

/**
 * Records payment for a purchase bill.
 */
export async function recordBillPayment(
  id: string,
  paymentStatus: 'Paid' | 'Pending',
  paymentMode?: string,
  paymentDate?: string,
  paymentNotes?: string,
  companyId?: string
): Promise<PurchaseBillSplit> {
  const current = await getCurrentBillsFast(companyId);
  const updated = current.map((b) => {
    if (b.id === id) {
      return {
        ...b,
        payment_status: paymentStatus,
        payment_mode: paymentMode || b.payment_mode,
        payment_date: paymentDate || b.payment_date || new Date().toISOString().split('T')[0],
        payment_notes: paymentNotes !== undefined ? paymentNotes : b.payment_notes,
        updated_at: new Date().toISOString(),
      };
    }
    return b;
  });

  await savePurchaseBillsToDB(updated, companyId);
  return splitPurchaseBills(updated);
}

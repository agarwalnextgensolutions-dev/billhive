import { Vendor } from '../types';
import { supabase } from './supabaseClient';

const VENDORS_CACHE_KEY = 'billhive_vendors_store';
const SYSTEM_VENDORS_ROW = '__SYSTEM_VENDORS__';

export interface VendorSplit {
  active: Vendor[];
  deleted: Vendor[];
  all: Vendor[];
}

const vendorsMemoryCache: Record<string, Vendor[]> = {};
const vendorsRowIdCache: Record<string, string> = {};
const cacheKey = (companyId?: string) => companyId || '__default__';

export function splitVendors(vendors: Vendor[]): VendorSplit {
  const active = vendors.filter((v) => !v._deleted?.isDeleted);
  const deleted = vendors.filter((v) => !!v._deleted?.isDeleted);
  return { active, deleted, all: vendors };
}

export function getCachedVendors(): VendorSplit | null {
  const cached = localStorage.getItem(VENDORS_CACHE_KEY);
  if (!cached) return null;
  try {
    const parsed = JSON.parse(cached);
    if (Array.isArray(parsed)) return splitVendors(parsed);
  } catch {
    // ignore parse error
  }
  return null;
}

export function hydrateVendorsFromRow(row: any, companyId?: string): VendorSplit {
  const key = cacheKey(companyId);
  if (row?.id) {
    vendorsRowIdCache[key] = row.id;
  }
  const rawVendors: Vendor[] = Array.isArray(row?.spoc_details) ? row.spoc_details : [];
  const vendors: Vendor[] = rawVendors.map((v) => ({
    ...v,
    dueTerm: v.dueTerm || '3m',
  }));
  vendorsMemoryCache[key] = vendors;
  try {
    localStorage.setItem(VENDORS_CACHE_KEY, JSON.stringify(vendors));
  } catch {
    // ignore quota error
  }
  return splitVendors(vendors);
}

/**
 * Loads all vendors from Supabase (__SYSTEM_VENDORS__ row in customers table),
 * falling back to local storage cache.
 */
export async function loadVendorsFromDB(companyId?: string): Promise<VendorSplit> {
  const key = cacheKey(companyId);
  try {
    let query = supabase.from('customers').select('id, spoc_details').eq('company_name', SYSTEM_VENDORS_ROW);
    if (companyId) {
      query = query.eq('company_id', companyId);
    }
    const { data, error } = await query.maybeSingle();

    if (!error && data && Array.isArray(data.spoc_details)) {
      return hydrateVendorsFromRow(data, companyId);
    }

    // Initialize row if not present
    if (companyId && (!data || error)) {
      const initialVendors: Vendor[] = [];
      const { data: inserted } = await supabase
        .from('customers')
        .insert([{
          company_id: companyId,
          company_name: SYSTEM_VENDORS_ROW,
          addresses: [],
          bank_details: {},
          spoc_details: initialVendors,
        }])
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        vendorsRowIdCache[key] = inserted.id;
      }
      vendorsMemoryCache[key] = initialVendors;
      localStorage.setItem(VENDORS_CACHE_KEY, JSON.stringify(initialVendors));
      return splitVendors(initialVendors);
    }
  } catch (err) {
    console.warn('Could not load vendors from Supabase, checking local cache:', err);
  }

  if (vendorsMemoryCache[key]) {
    return splitVendors(vendorsMemoryCache[key]);
  }
  return getCachedVendors() || splitVendors([]);
}

async function getCurrentVendorsFast(companyId?: string): Promise<Vendor[]> {
  const key = cacheKey(companyId);
  if (vendorsMemoryCache[key]) {
    return vendorsMemoryCache[key];
  }
  const { all } = await loadVendorsFromDB(companyId);
  return all;
}

/**
 * Persists the entire vendors array to Supabase and localStorage.
 */
export async function saveVendorsToDB(vendors: Vendor[], companyId?: string): Promise<void> {
  const key = cacheKey(companyId);
  vendorsMemoryCache[key] = vendors;
  try {
    localStorage.setItem(VENDORS_CACHE_KEY, JSON.stringify(vendors));
  } catch {
    // ignore quota error
  }

  try {
    let rowId = vendorsRowIdCache[key];
    if (!rowId) {
      let query = supabase.from('customers').select('id').eq('company_name', SYSTEM_VENDORS_ROW);
      if (companyId) {
        query = query.eq('company_id', companyId);
      }
      const { data: existing } = await query.maybeSingle();
      if (existing?.id) {
        rowId = existing.id;
        vendorsRowIdCache[key] = rowId;
      }
    }

    if (rowId) {
      await supabase
        .from('customers')
        .update({ spoc_details: vendors })
        .eq('id', rowId);
    } else if (companyId) {
      const { data: inserted } = await supabase
        .from('customers')
        .insert([{
          company_id: companyId,
          company_name: SYSTEM_VENDORS_ROW,
          addresses: [],
          bank_details: {},
          spoc_details: vendors,
        }])
        .select('id')
        .maybeSingle();
      if (inserted?.id) {
        vendorsRowIdCache[key] = inserted.id;
      }
    }
  } catch (err) {
    console.error('Failed to sync vendors to Supabase:', err);
  }
}

/**
 * Creates or updates a single vendor with strict unique GSTIN validation.
 */
export async function upsertVendor(vendor: Vendor, companyId?: string): Promise<VendorSplit> {
  const normGSTIN = (vendor.gstin || '').trim().toUpperCase();
  if (!normGSTIN) {
    throw new Error('GSTIN is mandatory for vendors.');
  }

  const current = await getCurrentVendorsFast(companyId);

  // Check unique GSTIN across active vendors
  const duplicate = current.find(
    (v) =>
      v.id !== vendor.id &&
      !v._deleted?.isDeleted &&
      (v.gstin || '').trim().toUpperCase() === normGSTIN
  );
  if (duplicate) {
    throw new Error(
      `A vendor with GSTIN "${vendor.gstin}" already exists (${duplicate.companyName}). GSTIN must be unique in vendor listing.`
    );
  }

  let updated: Vendor[];
  if (vendor.id && current.some((v) => v.id === vendor.id)) {
    updated = current.map((v) =>
      v.id === vendor.id ? { ...vendor, dueTerm: vendor.dueTerm || '3m', gstin: normGSTIN } : v
    );
  } else {
    const newVendor: Vendor = {
      ...vendor,
      dueTerm: vendor.dueTerm || '1m',
      gstin: normGSTIN,
      id: vendor.id && !vendor.id.startsWith('new-')
        ? vendor.id
        : `vendor-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    updated = [newVendor, ...current];
  }

  await saveVendorsToDB(updated, companyId);
  return splitVendors(updated);
}

/**
 * Marks a vendor as soft-deleted.
 */
export async function softDeleteVendor(
  id: string,
  companyId?: string,
  deletedBy?: string
): Promise<VendorSplit> {
  const current = await getCurrentVendorsFast(companyId);
  const updated = current.map((v) => {
    if (v.id === id) {
      return {
        ...v,
        _deleted: {
          isDeleted: true,
          deletedAt: new Date().toISOString(),
          deletedBy: deletedBy || 'User',
        },
      };
    }
    return v;
  });

  await saveVendorsToDB(updated, companyId);
  return splitVendors(updated);
}

/**
 * Restores a soft-deleted vendor.
 */
export async function restoreVendor(id: string, companyId?: string): Promise<VendorSplit> {
  const current = await getCurrentVendorsFast(companyId);
  const updated = current.map((v) => {
    if (v.id === id) {
      const copy = { ...v };
      delete copy._deleted;
      return copy;
    }
    return v;
  });

  await saveVendorsToDB(updated, companyId);
  return splitVendors(updated);
}

/**
 * Permanently removes a vendor.
 */
export async function permanentDeleteVendor(id: string, companyId?: string): Promise<VendorSplit> {
  const current = await getCurrentVendorsFast(companyId);
  const updated = current.filter((v) => v.id !== id);

  await saveVendorsToDB(updated, companyId);
  return splitVendors(updated);
}

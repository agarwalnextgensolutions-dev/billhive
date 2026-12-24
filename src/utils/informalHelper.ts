import { InformalInvoice, InformalPurchaseBill, SoftDeleteMeta } from '../types';
import { supabase } from './supabaseClient';

export const SYSTEM_INFORMAL_INVOICES_ROW = '__SYSTEM_INFORMAL_INVOICES__';
export const INF_INV_FILE_ROW_PREFIX = '__SYSTEM_INF_INV_FILE__';

export const SYSTEM_INFORMAL_BILLS_ROW = '__SYSTEM_INF_BILLS__';
export const INF_BILL_FILE_ROW_PREFIX = '__SYSTEM_INF_BILL_FILE__';

export interface ListSplit<T> {
  active: T[];
  deleted: T[];
  all: T[];
}

interface BaseDocRecord {
  id: string;
  companyId?: string;
  _deleted?: SoftDeleteMeta;
  createdAt?: string;
  updatedAt?: string;
}

interface StoreConfig<T extends BaseDocRecord> {
  cacheKeyName: string;
  systemRowName: string;
  fileRowPrefix: string;
  idPrefix: string;
  extractFile: (doc: T) => { data?: string; name?: string; type?: string };
  stripFile: (doc: T) => T;
  validate: (doc: T) => void;
}

/**
 * Shared Supabase + localStorage + in-memory store for Informal Invoices and Informal Bills.
 * Stores lean metadata in a system row and heavy PDF/attachment blobs lazily per-record.
 */
export function createSystemDocumentStore<T extends BaseDocRecord>(config: StoreConfig<T>) {
  const memoryCache: Record<string, T[]> = {};
  const rowIdCache: Record<string, string> = {};
  const fileMemoryCache: Record<string, { file_data: string; file_name?: string; file_type?: string }> = {};

  const getKey = (companyId?: string) => companyId || '__default__';

  const split = (items: T[]): ListSplit<T> => ({
    active: items.filter((item) => !item._deleted?.isDeleted),
    deleted: items.filter((item) => !!item._deleted?.isDeleted),
    all: items,
  });

  const stripForCache = (items: T[]): T[] =>
    items.map((item) => {
      const f = config.extractFile(item);
      if (f.data) {
        fileMemoryCache[item.id] = {
          file_data: f.data,
          file_name: f.name,
          file_type: f.type,
        };
      }
      return config.stripFile(item);
    });

  const saveLocalCache = (items: T[]) => {
    try {
      const lean = stripForCache(items);
      localStorage.setItem(config.cacheKeyName, JSON.stringify(lean));
    } catch (err) {
      console.warn(`Could not update ${config.cacheKeyName} localStorage cache:`, err);
    }
  };

  const getCached = (): ListSplit<T> | null => {
    const raw = localStorage.getItem(config.cacheKeyName);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return split(parsed);
    } catch {
      // ignore parse error
    }
    return null;
  };

  const hydrateFromRow = (row: any, companyId?: string): ListSplit<T> => {
    const key = getKey(companyId);
    if (row?.id) rowIdCache[key] = row.id;
    const raw: T[] = Array.isArray(row?.spoc_details) ? row.spoc_details : [];
    const lean = stripForCache(raw);
    memoryCache[key] = lean;
    saveLocalCache(lean);
    return split(lean);
  };

  const loadFromDB = async (companyId?: string): Promise<ListSplit<T>> => {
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
        return split(initial);
      }
    } catch (err) {
      console.warn(`Could not load ${config.systemRowName} from Supabase:`, err);
    }

    if (memoryCache[key]) return split(memoryCache[key]);
    return getCached() || split([]);
  };

  const loadFile = async (
    docId: string,
    companyId?: string
  ): Promise<{ file_data: string; file_name?: string; file_type?: string } | null> => {
    if (fileMemoryCache[docId]?.file_data) return fileMemoryCache[docId];
    try {
      const fileRowName = `${config.fileRowPrefix}${docId}`;
      let query = supabase.from('customers').select('bank_details').eq('company_name', fileRowName);
      if (companyId) query = query.eq('company_id', companyId);
      const { data } = await query.maybeSingle();
      if (data?.bank_details?.file_data) {
        const res = {
          file_data: data.bank_details.file_data,
          file_name: data.bank_details.file_name,
          file_type: data.bank_details.file_type,
        };
        fileMemoryCache[docId] = res;
        return res;
      }
    } catch (err) {
      console.warn(`Could not load ${config.fileRowPrefix} file:`, err);
    }
    return null;
  };

  const saveSingleFile = async (
    docId: string,
    fileData: string,
    fileName?: string,
    fileType?: string,
    companyId?: string
  ): Promise<void> => {
    fileMemoryCache[docId] = { file_data: fileData, file_name: fileName, file_type: fileType };
    if (!companyId) return;

    const fileRowName = `${config.fileRowPrefix}${docId}`;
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
      console.error(`Failed to store ${fileRowName}:`, err);
    }
  };

  const deleteSingleFile = async (docId: string, companyId?: string): Promise<void> => {
    delete fileMemoryCache[docId];
    if (!companyId) return;
    try {
      await supabase
        .from('customers')
        .delete()
        .eq('company_id', companyId)
        .eq('company_name', `${config.fileRowPrefix}${docId}`);
    } catch (err) {
      console.warn(`Failed to delete ${config.fileRowPrefix}:`, err);
    }
  };

  const getCurrentFast = async (companyId?: string): Promise<T[]> => {
    const key = getKey(companyId);
    if (memoryCache[key]) return memoryCache[key];
    const { all } = await loadFromDB(companyId);
    return all;
  };

  const saveToDB = async (items: T[], companyId?: string): Promise<void> => {
    const key = getKey(companyId);
    const lean = stripForCache(items);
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

  const upsert = async (item: T, companyId?: string): Promise<ListSplit<T>> => {
    config.validate(item);
    const current = await getCurrentFast(companyId);
    const resolvedId =
      item.id && !item.id.startsWith('new-')
        ? item.id
        : `${config.idPrefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const fileInfo = config.extractFile(item);
    const leanItem = config.stripFile({
      ...item,
      id: resolvedId,
      companyId: companyId || item.companyId,
      updatedAt: new Date().toISOString(),
      createdAt: item.createdAt || new Date().toISOString(),
    });

    const updated =
      item.id && current.some((x) => x.id === item.id)
        ? current.map((x) => (x.id === item.id ? leanItem : x))
        : [leanItem, ...current];

    const tasks: Promise<void>[] = [saveToDB(updated, companyId)];
    if (fileInfo.data) {
      tasks.push(saveSingleFile(resolvedId, fileInfo.data, fileInfo.name, fileInfo.type, companyId));
    }
    await Promise.all(tasks);

    return split(updated);
  };

  const softDelete = async (id: string, companyId?: string, deletedBy?: string): Promise<ListSplit<T>> => {
    const current = await getCurrentFast(companyId);
    const updated = current.map((x) =>
      x.id === id
        ? {
            ...x,
            _deleted: {
              isDeleted: true,
              deletedAt: new Date().toISOString(),
              deletedBy: deletedBy || 'User',
            },
          }
        : x
    );
    await saveToDB(updated, companyId);
    return split(updated);
  };

  const restore = async (id: string, companyId?: string): Promise<ListSplit<T>> => {
    const current = await getCurrentFast(companyId);
    const updated = current.map((x) => {
      if (x.id === id) {
        const copy = { ...x };
        delete copy._deleted;
        return copy;
      }
      return x;
    });
    await saveToDB(updated, companyId);
    return split(updated);
  };

  const permanentDelete = async (id: string, companyId?: string): Promise<ListSplit<T>> => {
    const current = await getCurrentFast(companyId);
    const updated = current.filter((x) => x.id !== id);
    await Promise.all([saveToDB(updated, companyId), deleteSingleFile(id, companyId)]);
    return split(updated);
  };

  return {
    split,
    getCached,
    hydrateFromRow,
    loadFromDB,
    loadFile,
    saveToDB,
    saveSingleFile,
    upsert,
    softDelete,
    restore,
    permanentDelete,
  };
}

// =========================================================================
// INFORMAL INVOICES STORE (INFORMAL SELL)
// =========================================================================

const informalInvoiceStore = createSystemDocumentStore<InformalInvoice>({
  cacheKeyName: 'billhive_informal_invoices_store',
  systemRowName: SYSTEM_INFORMAL_INVOICES_ROW,
  fileRowPrefix: INF_INV_FILE_ROW_PREFIX,
  idPrefix: 'inf-inv',
  extractFile: (inv) => ({
    data: inv.pdfData,
    name: `${(inv.invoiceNumber || 'Invoice').replace(/[/\\:*?"<>|]+/g, '_')}_${inv.customerName}.pdf`,
    type: 'application/pdf',
  }),
  stripFile: (inv) => {
    const { pdfData: _omit, ...meta } = inv;
    return meta as InformalInvoice;
  },
  validate: (inv) => {
    if (!inv.customerName?.trim()) throw new Error('Customer selection is mandatory.');
    if (!inv.invoiceNumber?.trim()) throw new Error('Invoice number is mandatory.');
  },
});

export const splitInformalInvoices = informalInvoiceStore.split;
export const getCachedInformalInvoices = informalInvoiceStore.getCached;
export const hydrateInformalInvoicesFromRow = informalInvoiceStore.hydrateFromRow;
export const loadInformalInvoicesFromDB = informalInvoiceStore.loadFromDB;
export const loadInformalInvoicePdf = informalInvoiceStore.loadFile;
export const saveInformalInvoicePdf = informalInvoiceStore.saveSingleFile;
export const saveInformalInvoicesToDB = informalInvoiceStore.saveToDB;
export const upsertInformalInvoice = informalInvoiceStore.upsert;
export const softDeleteInformalInvoice = informalInvoiceStore.softDelete;
export const restoreInformalInvoice = informalInvoiceStore.restore;
export const permanentDeleteInformalInvoice = informalInvoiceStore.permanentDelete;

// =========================================================================
// INFORMAL PURCHASE BILLS STORE (INFORMAL PURCHASE)
// =========================================================================

const informalBillStore = createSystemDocumentStore<InformalPurchaseBill>({
  cacheKeyName: 'billhive_informal_bills_store',
  systemRowName: SYSTEM_INFORMAL_BILLS_ROW,
  fileRowPrefix: INF_BILL_FILE_ROW_PREFIX,
  idPrefix: 'inf-bill',
  extractFile: (b) => ({
    data: b.file_data,
    name: b.file_name,
    type: b.file_type,
  }),
  stripFile: (b) => {
    const { file_data: _omit, ...meta } = b;
    return meta as InformalPurchaseBill;
  },
  validate: (b) => {
    if (!b.vendorName?.trim()) throw new Error('Vendor selection is mandatory.');
    if (!b.invoiceNumber?.trim()) throw new Error('Bill / Invoice number is mandatory.');
  },
});

export const splitInformalPurchaseBills = informalBillStore.split;
export const getCachedInformalPurchaseBills = informalBillStore.getCached;
export const hydrateInformalPurchaseBillsFromRow = informalBillStore.hydrateFromRow;
export const loadInformalPurchaseBillsFromDB = informalBillStore.loadFromDB;
export const loadInformalPurchaseBillFile = informalBillStore.loadFile;
export const saveInformalPurchaseBillsToDB = informalBillStore.saveToDB;
export const upsertInformalPurchaseBill = informalBillStore.upsert;
export const softDeleteInformalPurchaseBill = informalBillStore.softDelete;
export const restoreInformalPurchaseBill = informalBillStore.restore;
export const permanentDeleteInformalPurchaseBill = informalBillStore.permanentDelete;

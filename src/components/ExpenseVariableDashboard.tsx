import React, { useMemo, useState } from 'react';
import {
  AppUser,
  ElectricityLineItem,
  ExpensePaymentStatus,
  ExpenseProperty,
  LabourLineItem,
  OtherExpenseLineItem,
  Product,
  TransportLineItem,
  TransportType,
  UserAccesses,
  VariableExpenseCategory,
  VariableExpenseEntry,
  VariableExpenseLineItem,
} from '../types';
import { formatMonthLabel, getCurrentMonthKey } from '../utils/expenseFixedHelper';
import { variableEntryStores } from '../utils/expenseVariableHelper';
import { prepareUploadDataUri } from '../utils/fileHelper';
import {
  canUserDelete,
  canUserExport,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import { DocumentViewerModal } from './DocumentViewerModal';
import {
  CheckCircle2,
  Clock,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface CategoryDashboardMeta {
  badge: string;
  title: string;
  subtitle: string;
  permissionModule: keyof UserAccesses;
  csvPrefix: string;
  accentBg: string;
}

const CATEGORY_META: Record<VariableExpenseCategory, CategoryDashboardMeta> = {
  labour: {
    badge: 'Variable Expense • Labour Job',
    title: 'Labour Job Dashboard',
    subtitle: 'Log multi-row piece/contract labour jobs with product, quantity, rate, remark & payment tracking.',
    permissionModule: 'expenseLabour',
    csvPrefix: 'billhive_labour_expenses_',
    accentBg: 'bg-orange-600 hover:bg-orange-700',
  },
  transportation: {
    badge: 'Variable Expense • Transportation',
    title: 'Transportation Dashboard',
    subtitle: 'Track Purchase, Internal, and Delivery transport trips, routes, rates & payment status.',
    permissionModule: 'expenseTransportation',
    csvPrefix: 'billhive_transport_expenses_',
    accentBg: 'bg-sky-600 hover:bg-sky-700',
  },
  electricity: {
    badge: 'Variable Expense • Electricity',
    title: 'Electricity Dashboard',
    subtitle: 'Log electricity bills mapped directly to Properties under Fixed Rent.',
    permissionModule: 'expenseElectricity',
    csvPrefix: 'billhive_electricity_expenses_',
    accentBg: 'bg-violet-600 hover:bg-violet-700',
  },
  others: {
    badge: 'Variable Expense • Others',
    title: 'Other Variable Expenses',
    subtitle: 'Track miscellaneous site, maintenance, and operational variable expenses.',
    permissionModule: 'expenseOthers',
    csvPrefix: 'billhive_other_expenses_',
    accentBg: 'bg-teal-600 hover:bg-teal-700',
  },
};

const STANDARD_UNITS = ['Pcs', 'Kg', 'Gm', 'Ltr', 'Trip', 'Hours', 'Days', 'Tons', 'Box', 'Carton', 'Sq.Ft', 'Mtr', 'Set'];
const TRANSPORT_TYPES: TransportType[] = ['Purchase', 'Internal', 'Delivery'];

const fmtCurrency = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

interface DraftRow {
  id: string;
  // Labour
  labourName: string;
  productName: string;
  productId?: string;
  // Transport
  transportationType: TransportType;
  fromLocation: string;
  toLocation: string;
  // Electricity
  propertyRecordId: string;
  // Others
  description: string;
  // Shared numeric drafts (strings so digits delete cleanly)
  qtyStr: string;
  unit: string;
  rateStr: string;
  amountStr: string;
}

const makeEmptyRow = (category: VariableExpenseCategory, properties: ExpenseProperty[]): DraftRow => ({
  id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  labourName: '',
  productName: '',
  productId: '',
  transportationType: 'Purchase',
  fromLocation: '',
  toLocation: '',
  propertyRecordId: category === 'electricity' ? properties[0]?.id || '' : '',
  description: '',
  qtyStr: '1',
  unit: category === 'transportation' ? 'Trip' : 'Pcs',
  rateStr: '',
  amountStr: '',
});

const parseDraftRowTotal = (category: VariableExpenseCategory, row: DraftRow): number => {
  if (category === 'labour' || category === 'transportation') {
    const q = parseFloat(row.qtyStr) || 0;
    const r = parseFloat(row.rateStr) || 0;
    return Math.round(q * r * 100) / 100;
  }
  return Math.round((parseFloat(row.amountStr) || 0) * 100) / 100;
};

interface ExpenseVariableDashboardProps {
  category: VariableExpenseCategory;
  entries: VariableExpenseEntry[];
  deletedEntries?: VariableExpenseEntry[];
  properties: ExpenseProperty[];
  products: Product[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSaveEntry: (entry: VariableExpenseEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onRestoreEntry?: (id: string) => Promise<void>;
  onPermanentDeleteEntry?: (id: string) => Promise<void>;
  onGoToLedger?: () => void;
}

export function ExpenseVariableDashboard({
  category,
  entries,
  deletedEntries = [],
  properties,
  products,
  currentUser = null,
  companyId,
  onSaveEntry,
  onDeleteEntry,
  onRestoreEntry,
  onPermanentDeleteEntry,
  onGoToLedger,
}: ExpenseVariableDashboardProps) {
  const meta = CATEGORY_META[category];
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, meta.permissionModule);
  const canDelete = canUserDelete(currentUser, meta.permissionModule);
  const canExport = canUserExport(currentUser, meta.permissionModule);

  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExpensePaymentStatus>('ALL');
  const [viewingEntry, setViewingEntry] = useState<VariableExpenseEntry | null>(null);
  const [viewerFile, setViewerFile] = useState<{ data: string; name: string; type: string } | null>(null);

  // New / Edit Modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<VariableExpenseEntry | null>(null);
  const [entryDate, setEntryDate] = useState('');
  const [entryRemark, setEntryRemark] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<ExpensePaymentStatus>('Pending');
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [fileData, setFileData] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const propMap = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);

  const availableMonths = useMemo(() => {
    const s = new Set<string>();
    entries.forEach((e) => {
      if (e.date) s.add(e.date.slice(0, 7));
    });
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const activeSource = viewMode === 'active' ? entries : deletedEntries;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSource
      .filter((e) => {
        const matchesMonth = monthFilter === 'ALL' || (e.date || '').startsWith(monthFilter);
        const matchesStatus = statusFilter === 'ALL' || e.paymentStatus === statusFilter;
        const itemText = JSON.stringify(e.items || []).toLowerCase();
        const matchesQ =
          !q ||
          (e.remark || '').toLowerCase().includes(q) ||
          (e.date || '').includes(q) ||
          itemText.includes(q);
        return matchesMonth && matchesStatus && matchesQ;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [activeSource, monthFilter, statusFilter, searchQuery]);

  const kpis = useMemo(() => {
    return filtered.reduce(
      (acc, e) => {
        const amt = Number(e.totalAmount) || 0;
        acc.total += amt;
        if (e.paymentStatus === 'Paid') acc.paid += amt;
        else acc.pending += amt;
        acc.rows += e.items?.length || 0;
        return acc;
      },
      { total: 0, paid: 0, pending: 0, rows: 0 }
    );
  }, [filtered]);

  const summarizeEntry = (e: VariableExpenseEntry): string => {
    const items = e.items || [];
    if (items.length === 0) return 'No items';
    const first: any = items[0];
    let head = '';
    if (category === 'labour') head = `${first.labourName} • ${first.productName} (${first.quantity} ${first.unit})`;
    else if (category === 'transportation') head = `${first.transportationType}: ${first.fromLocation} → ${first.toLocation}`;
    else if (category === 'electricity') head = `${first.propertyName} (${first.propertyId})`;
    else head = first.description;
    return items.length > 1 ? `${head} (+${items.length - 1} more)` : head;
  };

  const openNewModal = () => {
    setEditingEntry(null);
    setEntryDate(new Date().toISOString().split('T')[0]);
    setEntryRemark('');
    setPaymentStatus('Pending');
    setRows([makeEmptyRow(category, properties)]);
    setFileData('');
    setFileName('');
    setFileType('');
    setShowFormModal(true);
  };

  const openEditModal = async (entry: VariableExpenseEntry) => {
    setEditingEntry(entry);
    setEntryDate(entry.date);
    setEntryRemark(entry.remark || '');
    setPaymentStatus(entry.paymentStatus);
    setFileData(entry.file_data || '');
    setFileName(entry.file_name || '');
    setFileType(entry.file_type || '');

    const mappedRows: DraftRow[] = (entry.items || []).map((item: any) => {
      const base = makeEmptyRow(category, properties);
      if (category === 'labour') {
        const l = item as LabourLineItem;
        return {
          ...base,
          id: l.id || base.id,
          labourName: l.labourName || '',
          productName: l.productName || '',
          productId: l.productId || '',
          qtyStr: String(l.quantity ?? ''),
          unit: l.unit || 'Pcs',
          rateStr: String(l.rate ?? ''),
        };
      }
      if (category === 'transportation') {
        const t = item as TransportLineItem;
        return {
          ...base,
          id: t.id || base.id,
          transportationType: t.transportationType || 'Purchase',
          fromLocation: t.fromLocation || '',
          toLocation: t.toLocation || '',
          qtyStr: String(t.quantity ?? ''),
          unit: t.unit || 'Trip',
          rateStr: String(t.rate ?? ''),
        };
      }
      if (category === 'electricity') {
        const el = item as ElectricityLineItem;
        return {
          ...base,
          id: el.id || base.id,
          propertyRecordId: el.propertyRecordId || '',
          amountStr: String(el.amount ?? ''),
        };
      }
      const o = item as OtherExpenseLineItem;
      return {
        ...base,
        id: o.id || base.id,
        description: o.description || '',
        amountStr: String(o.amount ?? ''),
      };
    });

    setRows(mappedRows.length > 0 ? mappedRows : [makeEmptyRow(category, properties)]);
    setShowFormModal(true);

    if (!entry.file_data && entry.file_name) {
      const loaded = await variableEntryStores[category].loadFile(entry.id, entry.companyId || companyId);
      if (loaded?.file_data) {
        setFileData(loaded.file_data);
        setFileName(loaded.file_name || entry.file_name);
        setFileType(loaded.file_type || 'application/pdf');
      }
    }
  };

  const handleOpenFile = async (entry: VariableExpenseEntry) => {
    if (entry.file_data) {
      setViewerFile({
        data: entry.file_data,
        name: entry.file_name || `${category}_${entry.date}`,
        type: entry.file_type || 'application/pdf',
      });
      return;
    }
    const loaded = await variableEntryStores[category].loadFile(entry.id, entry.companyId || companyId);
    if (loaded?.file_data) {
      setViewerFile({
        data: loaded.file_data,
        name: loaded.file_name || entry.file_name || `${category}_${entry.date}`,
        type: loaded.file_type || entry.file_type || 'application/pdf',
      });
    } else {
      alert('Attachment not found.');
    }
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUri, mimeType } = await prepareUploadDataUri(file);
      setFileData(dataUri);
      setFileName(file.name);
      setFileType(mimeType || file.type || 'application/pdf');
    } catch (err: any) {
      alert(err?.message || 'Error processing attachment.');
    }
  };

  const updateRow = (idx: number, patch: Partial<DraftRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const grandTotal = useMemo(
    () => Math.round(rows.reduce((s, r) => s + parseDraftRowTotal(category, r), 0) * 100) / 100,
    [rows, category]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryDate) {
      alert('Please select a Date.');
      return;
    }
    if (rows.length === 0) {
      alert('Please add at least one line item.');
      return;
    }

    const builtItems: VariableExpenseLineItem[] = [];
    for (const r of rows) {
      if (category === 'labour') {
        if (!r.labourName.trim() || !r.productName.trim()) {
          alert('Every Labour row requires Labour Name and Product.');
          return;
        }
        const qty = parseFloat(r.qtyStr);
        const rate = parseFloat(r.rateStr);
        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate < 0) {
          alert('Every Labour row requires valid Qty (> 0) and Rate.');
          return;
        }
        builtItems.push({
          id: r.id,
          labourName: r.labourName.trim(),
          productName: r.productName.trim(),
          productId: r.productId || undefined,
          quantity: qty,
          unit: r.unit || 'Pcs',
          rate,
          total: Math.round(qty * rate * 100) / 100,
        });
      } else if (category === 'transportation') {
        if (!r.fromLocation.trim() || !r.toLocation.trim()) {
          alert('Every Transportation row requires From and To locations.');
          return;
        }
        const qty = parseFloat(r.qtyStr);
        const rate = parseFloat(r.rateStr);
        if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(rate) || rate < 0) {
          alert('Every Transportation row requires valid Qty (> 0) and Rate.');
          return;
        }
        builtItems.push({
          id: r.id,
          transportationType: r.transportationType,
          fromLocation: r.fromLocation.trim(),
          toLocation: r.toLocation.trim(),
          quantity: qty,
          unit: r.unit || 'Trip',
          rate,
          total: Math.round(qty * rate * 100) / 100,
        });
      } else if (category === 'electricity') {
        const prop = propMap.get(r.propertyRecordId);
        if (!prop) {
          alert('Please select a valid Property for every Electricity row.');
          return;
        }
        const amount = parseFloat(r.amountStr);
        if (!Number.isFinite(amount) || amount <= 0) {
          alert('Every Electricity row requires a valid positive Amount.');
          return;
        }
        builtItems.push({
          id: r.id,
          propertyRecordId: prop.id,
          propertyId: prop.propertyId,
          propertyName: prop.name,
          amount: Math.round(amount * 100) / 100,
        });
      } else {
        if (!r.description.trim()) {
          alert('Every row requires a Description.');
          return;
        }
        const amount = parseFloat(r.amountStr);
        if (!Number.isFinite(amount) || amount <= 0) {
          alert('Every row requires a valid positive Amount.');
          return;
        }
        builtItems.push({
          id: r.id,
          description: r.description.trim(),
          amount: Math.round(amount * 100) / 100,
        });
      }
    }

    setIsSaving(true);
    try {
      await onSaveEntry({
        id: editingEntry?.id || `new-${Date.now()}`,
        companyId,
        category,
        date: entryDate,
        remark: entryRemark.trim() || undefined,
        paymentStatus,
        items: builtItems,
        totalAmount: grandTotal,
        file_data: fileData || undefined,
        file_name: fileName || undefined,
        file_type: fileType || undefined,
        createdAt: editingEntry?.createdAt,
      });
      setShowFormModal(false);
    } catch (err: any) {
      alert(err?.message || 'Error saving entry');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportCsv = () => {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = ['Date', 'Summary', 'Items Count', 'Total Amount', 'Payment Status', 'Remark'];
    const lines = [
      headers.map(esc).join(','),
      ...filtered.map((e) =>
        [e.date, summarizeEntry(e), e.items?.length || 0, e.totalAmount, e.paymentStatus, e.remark || '']
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${meta.csvPrefix}${getCurrentMonthKey()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-700 border border-slate-200 uppercase tracking-wider">
            {meta.badge}
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">{meta.title}</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{meta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onGoToLedger && (
            <button
              onClick={onGoToLedger}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Open Ledger
            </button>
          )}
          {canExport && filtered.length > 0 && (
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Export CSV
            </button>
          )}
          {canUpdate && (
            <button
              onClick={openNewModal}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-bold shadow-sm cursor-pointer ${meta.accentBg}`}
            >
              <Plus className="w-4 h-4" />
              New Entry
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-slate-400">Total Billed / Logged</p>
          <p className="text-xl font-black text-slate-900 font-mono mt-1">{fmtCurrency(kpis.total)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{filtered.length} entry(s)</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-emerald-600">Paid Total</p>
          <p className="text-xl font-black text-emerald-700 font-mono mt-1">{fmtCurrency(kpis.paid)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-amber-600">Pending Payable</p>
          <p className="text-xl font-black text-amber-700 font-mono mt-1">{fmtCurrency(kpis.pending)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-slate-400">Line Items</p>
          <p className="text-xl font-black text-slate-900 font-mono mt-1">{kpis.rows}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items, route, property, labour, remark..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50 text-slate-700"
          >
            <option value="ALL">All Months</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-slate-50 text-slate-700"
          >
            <option value="ALL">All Status</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
          </select>
        </div>

        {isAdmin && (
          <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
            <button
              onClick={() => setViewMode('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'active' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              Active ({entries.length})
            </button>
            <button
              onClick={() => setViewMode('deleted')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'deleted' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              Deleted ({deletedEntries.length})
            </button>
          </div>
        )}
      </div>

      {/* Table / Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          <p className="text-sm font-semibold">No entries found.</p>
          {canUpdate && (
            <button
              onClick={openNewModal}
              className={`mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${meta.accentBg}`}
            >
              <Plus className="w-4 h-4" />
              Create First Entry
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Details Breakdown</th>
                  <th className="py-3 px-4">Remark</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-center">Payment Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                      {e.date}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      <div>{summarizeEntry(e)}</div>
                      <div className="text-[11px] text-slate-400">{e.items?.length || 0} row(s)</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 max-w-[200px] truncate">
                      {e.remark || '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                      {fmtCurrency(e.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                          e.paymentStatus === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {e.paymentStatus === 'Paid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {e.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      {e.file_name && (
                        <button
                          onClick={() => handleOpenFile(e)}
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          title="View Attachment"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => setViewingEntry(e)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                        title="View Rows"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {viewMode === 'active' ? (
                        <>
                          {canUpdate && (
                            <button
                              onClick={() => openEditModal(e)}
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                              title="Edit Entry"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => onDeleteEntry(e.id)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Delete Entry"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          {onRestoreEntry && (
                            <button
                              onClick={() => onRestoreEntry(e.id)}
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                              Restore
                            </button>
                          )}
                          {onPermanentDeleteEntry && (
                            <button
                              onClick={() => onPermanentDeleteEntry(e.id)}
                              className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                            >
                              Erase
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100">
            {filtered.map((e) => (
              <div key={e.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-mono text-slate-500">{e.date}</span>
                    <div className="font-bold text-slate-900 text-sm">{summarizeEntry(e)}</div>
                    {e.remark && <div className="text-xs text-slate-500">{e.remark}</div>}
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-extrabold text-slate-900">{fmtCurrency(e.totalAmount)}</div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        e.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {e.paymentStatus}
                    </span>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  {e.file_name && (
                    <button onClick={() => handleOpenFile(e)} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                      Receipt
                    </button>
                  )}
                  <button onClick={() => setViewingEntry(e)} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                    View
                  </button>
                  {viewMode === 'active' && canUpdate && (
                    <button onClick={() => openEditModal(e)} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">
                      Edit
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* View Rows Modal */}
      {viewingEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {meta.title} • {viewingEntry.date}
                </h2>
                <p className="text-xs text-slate-500">
                  Status: <strong>{viewingEntry.paymentStatus}</strong>
                  {viewingEntry.remark ? ` • Remark: ${viewingEntry.remark}` : ''}
                </p>
              </div>
              <button onClick={() => setViewingEntry(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 px-3">#</th>
                    {category === 'labour' && (
                      <>
                        <th className="py-2 px-3">Labour Name</th>
                        <th className="py-2 px-3">Product</th>
                        <th className="py-2 px-3 text-right">Qty / Unit</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                      </>
                    )}
                    {category === 'transportation' && (
                      <>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Route (From → To)</th>
                        <th className="py-2 px-3 text-right">Qty / Unit</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                      </>
                    )}
                    {category === 'electricity' && <th className="py-2 px-3">Property (ID)</th>}
                    {category === 'others' && <th className="py-2 px-3">Description</th>}
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingEntry.items.map((row: any, i) => (
                    <tr key={row.id || i}>
                      <td className="py-2 px-3 font-mono text-slate-400">{i + 1}</td>
                      {category === 'labour' && (
                        <>
                          <td className="py-2 px-3 font-bold text-slate-800">{row.labourName}</td>
                          <td className="py-2 px-3 text-slate-700">{row.productName}</td>
                          <td className="py-2 px-3 text-right font-mono">{row.quantity} {row.unit}</td>
                          <td className="py-2 px-3 text-right font-mono">{fmtCurrency(row.rate)}</td>
                        </>
                      )}
                      {category === 'transportation' && (
                        <>
                          <td className="py-2 px-3 font-bold text-slate-800">{row.transportationType}</td>
                          <td className="py-2 px-3 text-slate-700">{row.fromLocation} → {row.toLocation}</td>
                          <td className="py-2 px-3 text-right font-mono">{row.quantity} {row.unit}</td>
                          <td className="py-2 px-3 text-right font-mono">{fmtCurrency(row.rate)}</td>
                        </>
                      )}
                      {category === 'electricity' && (
                        <td className="py-2 px-3 font-bold text-slate-800">
                          {row.propertyName} ({row.propertyId})
                        </td>
                      )}
                      {category === 'others' && (
                        <td className="py-2 px-3 font-medium text-slate-800">{row.description}</td>
                      )}
                      <td className="py-2 px-3 text-right font-mono font-extrabold text-slate-900">
                        {fmtCurrency(row.total ?? row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between items-center font-extrabold text-sm">
                <span>Record Total</span>
                <span className="font-mono text-lg">{fmtCurrency(viewingEntry.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Row New / Edit Entry Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingEntry ? `Edit Entry (${editingEntry.date})` : `New ${meta.title.replace(' Dashboard', '')} Entry`}
                </h2>
                <p className="text-xs text-slate-500">
                  Multi-row entry. Setting Payment Status to Paid logs a matching Ledger payment automatically.
                </p>
              </div>
              <button onClick={() => setShowFormModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-5">
              {/* Record Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date *</label>
                  <input required type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Status *</label>
                  <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as ExpensePaymentStatus)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-bold bg-white">
                    <option value="Pending">Pending</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Remark (Optional)</label>
                  <input type="text" value={entryRemark} onChange={(e) => setEntryRemark(e.target.value)} placeholder="Notes or slip ref..." className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Attach Bill/Receipt (Optional)</label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span className="truncate">{fileName || 'Upload PDF / Image'}</span>
                    <input type="file" accept=".pdf,image/*" onChange={handleUploadChange} className="hidden" />
                  </label>
                </div>
              </div>

              {category === 'electricity' && properties.length === 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                  No Properties found under Fixed → Rent → Properties. Add a Property first to record Electricity bills.
                </div>
              )}

              {/* Datalist for existing Products in Labour Job */}
              {category === 'labour' && (
                <datalist id="billhive-labour-products-list">
                  {products.map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              )}

              {/* Multi-row Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Line Items ({rows.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => [...prev, makeEmptyRow(category, properties)])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Row
                  </button>
                </div>

                <div className="divide-y divide-slate-100 p-3 space-y-3">
                  {rows.map((r, idx) => {
                    const rowTotal = parseDraftRowTotal(category, r);
                    return (
                      <div key={r.id} className="pt-2 first:pt-0 grid grid-cols-12 gap-2.5 items-end">
                        {category === 'labour' && (
                          <>
                            <div className="col-span-12 sm:col-span-3">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Labour Name *</label>
                              <input required type="text" value={r.labourName} onChange={(e) => updateRow(idx, { labourName: e.target.value })} placeholder="Worker / Contractor" className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs" />
                            </div>
                            <div className="col-span-12 sm:col-span-3">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Product *</label>
                              <input
                                required
                                type="text"
                                list="billhive-labour-products-list"
                                value={r.productName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const match = products.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
                                  updateRow(idx, {
                                    productName: val,
                                    productId: match?.id || '',
                                    unit: match?.unit || r.unit,
                                  });
                                }}
                                placeholder="Pick or type product..."
                                className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs"
                              />
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Qty *</label>
                              <input required type="number" step="any" min="0" value={r.qtyStr} onChange={(e) => updateRow(idx, { qtyStr: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-mono" />
                            </div>
                            <div className="col-span-4 sm:col-span-1">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Unit</label>
                              <select value={r.unit} onChange={(e) => updateRow(idx, { unit: e.target.value })} className="w-full px-1.5 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                                {STANDARD_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                              </select>
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Rate/Unit *</label>
                              <input required type="number" step="any" min="0" value={r.rateStr} onChange={(e) => updateRow(idx, { rateStr: e.target.value })} placeholder="₹" className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-mono" />
                            </div>
                          </>
                        )}

                        {category === 'transportation' && (
                          <>
                            <div className="col-span-12 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Type *</label>
                              <select value={r.transportationType} onChange={(e) => updateRow(idx, { transportationType: e.target.value as TransportType })} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white">
                                {TRANSPORT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                              </select>
                            </div>
                            <div className="col-span-6 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">From *</label>
                              <input required type="text" value={r.fromLocation} onChange={(e) => updateRow(idx, { fromLocation: e.target.value })} placeholder="Origin" className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs" />
                            </div>
                            <div className="col-span-6 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">To *</label>
                              <input required type="text" value={r.toLocation} onChange={(e) => updateRow(idx, { toLocation: e.target.value })} placeholder="Destination" className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs" />
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Qty *</label>
                              <input required type="number" step="any" min="0" value={r.qtyStr} onChange={(e) => updateRow(idx, { qtyStr: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-mono" />
                            </div>
                            <div className="col-span-4 sm:col-span-1">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Unit</label>
                              <select value={r.unit} onChange={(e) => updateRow(idx, { unit: e.target.value })} className="w-full px-1.5 py-2 border border-slate-200 rounded-xl text-xs bg-white">
                                {STANDARD_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                              </select>
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Rate *</label>
                              <input required type="number" step="any" min="0" value={r.rateStr} onChange={(e) => updateRow(idx, { rateStr: e.target.value })} placeholder="₹" className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-mono" />
                            </div>
                          </>
                        )}

                        {category === 'electricity' && (
                          <>
                            <div className="col-span-12 sm:col-span-7">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Property (Name & ID) *</label>
                              <select required value={r.propertyRecordId} onChange={(e) => updateRow(idx, { propertyRecordId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white">
                                <option value="">-- Select Property --</option>
                                {properties.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({p.propertyId})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="col-span-12 sm:col-span-4">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Amount (₹) *</label>
                              <input required type="number" step="any" min="0" value={r.amountStr} onChange={(e) => updateRow(idx, { amountStr: e.target.value })} placeholder="₹" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono" />
                            </div>
                          </>
                        )}

                        {category === 'others' && (
                          <>
                            <div className="col-span-12 sm:col-span-7">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Description *</label>
                              <input required type="text" value={r.description} onChange={(e) => updateRow(idx, { description: e.target.value })} placeholder="Expense item or service description" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />
                            </div>
                            <div className="col-span-12 sm:col-span-4">
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Amount (₹) *</label>
                              <input required type="number" step="any" min="0" value={r.amountStr} onChange={(e) => updateRow(idx, { amountStr: e.target.value })} placeholder="₹" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono" />
                            </div>
                          </>
                        )}

                        <div className="col-span-12 sm:col-span-1 flex items-center justify-between sm:justify-end gap-1 pb-1">
                          {(category === 'labour' || category === 'transportation') && (
                            <span className="text-xs font-mono font-extrabold text-slate-800 sm:hidden">
                              Total: {fmtCurrency(rowTotal)}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={rows.length === 1}
                            onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                            title="Remove row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {(category === 'labour' || category === 'transportation') && (
                          <div className="col-span-12 hidden sm:flex justify-end text-[11px] font-mono text-slate-500 -mt-1">
                            Row Total: <strong className="ml-1 text-slate-900">{fmtCurrency(rowTotal)}</strong>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Total Entry Amount
                </span>
                <span className="text-xl font-black font-mono">{fmtCurrency(grandTotal)}</span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSaving} className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${meta.accentBg}`}>
                  {isSaving ? 'Saving...' : editingEntry ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewerFile && (
        <DocumentViewerModal
          title={viewerFile.name}
          fileData={viewerFile.data}
          fileName={viewerFile.name}
          fileType={viewerFile.type}
          onClose={() => setViewerFile(null)}
        />
      )}
    </div>
  );
}

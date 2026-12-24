import { useMemo, useState } from 'react';
import {
  AppUser,
  Customer,
  InformalInvoice,
  InformalPurchaseBill,
  UserAccesses,
} from '../types';
import {
  canUserDelete,
  canUserExport,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import {
  loadInformalInvoicePdf,
  loadInformalPurchaseBillFile,
  saveInformalInvoicePdf,
} from '../utils/informalHelper';
import { generateInformalInvoicePdfBase64 } from '../utils/informalPdfHelper';
import { triggerDownloadFromDataUri } from '../utils/fileHelper';
import { formatDueDateLabel, isDueDateOverdue } from './DueDatePicker';
import { DocumentViewerModal } from './DocumentViewerModal';
import {
  Calendar,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Download,
} from 'lucide-react';

interface NormalizedInformalDoc {
  id: string;
  companyId?: string;
  invoiceNumber: string;
  partyId?: string;
  partyName: string;
  date: string;
  dueDate?: string;
  amount: number;
  status: 'Paid' | 'Pending' | 'Cancelled' | 'Deleted';
  itemsCount: number;
  notes?: string;
  hasFile: boolean;
  fileData?: string;
  fileName?: string;
  fileType?: string;
  raw: any;
}

interface InformalDashboardConfig {
  accent: 'indigo' | 'amber';
  permissionModule: keyof UserAccesses;
  badgeText: string;
  title: string;
  subtitle: string;
  partyLabel: string;
  docLabel: string;
  createLabel: string;
  csvFilenamePrefix: string;
}

interface InformalDashboardInnerProps<T> {
  docs: NormalizedInformalDoc[];
  deletedDocs: NormalizedInformalDoc[];
  currentUser?: AppUser | null;
  config: InformalDashboardConfig;
  onAddClick: () => void;
  onEdit: (item: T) => void;
  onDelete: (id: string) => void;
  onRestore?: (id: string) => void;
  onPermanentDelete?: (id: string) => void;
  onResolveFile: (doc: NormalizedInformalDoc) => Promise<{
    data: string;
    name: string;
    type: string;
  } | null>;
}

const INF_DASH_THEMES = {
  indigo: {
    badge: 'bg-indigo-100 text-indigo-800',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20',
    focus: 'focus:ring-indigo-500/20 focus:border-indigo-500',
    numText: 'text-indigo-600',
    eyeHover: 'hover:text-indigo-600 hover:bg-indigo-50',
  },
  amber: {
    badge: 'bg-amber-100 text-amber-800',
    primaryBtn: 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20',
    focus: 'focus:ring-amber-500/20 focus:border-amber-500',
    numText: 'text-amber-700',
    eyeHover: 'hover:text-amber-600 hover:bg-amber-50',
  },
} as const;

function InformalDashboardInner<T>({
  docs,
  deletedDocs,
  currentUser = null,
  config,
  onAddClick,
  onEdit,
  onDelete,
  onRestore,
  onPermanentDelete,
  onResolveFile,
}: InformalDashboardInnerProps<T>) {
  const theme = INF_DASH_THEMES[config.accent];
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, config.permissionModule);
  const canDelete = canUserDelete(currentUser, config.permissionModule);
  const canExport = canUserExport(currentUser, config.permissionModule);

  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [viewDeleted, setViewDeleted] = useState(false);

  const [viewerModal, setViewerModal] = useState<{
    title: string;
    fileData?: string;
    fileType?: string;
    fileName: string;
    isLoading: boolean;
  } | null>(null);

  const sourceList = viewDeleted ? deletedDocs : docs;

  const filtered = useMemo(
    () =>
      sourceList.filter((d) => {
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase().trim();
          const matchParty = d.partyName.toLowerCase().includes(q);
          const matchNum = d.invoiceNumber.toLowerCase().includes(q);
          if (!matchParty && !matchNum) return false;
        }
        if (startDate && d.date < startDate) return false;
        if (endDate && d.date > endDate) return false;
        if (filterStatus !== 'All' && d.status !== filterStatus) return false;
        return true;
      }),
    [sourceList, searchTerm, startDate, endDate, filterStatus]
  );

  const metrics = useMemo(() => {
    let total = 0;
    let pendingAmt = 0;
    let paidCount = 0;
    let pendingCount = 0;
    for (const d of docs) {
      if (d.status === 'Cancelled' || d.status === 'Deleted') continue;
      total += d.amount;
      if (d.status === 'Paid') paidCount++;
      else {
        pendingCount++;
        pendingAmt += d.amount;
      }
    }
    return { total, pendingAmt, paidCount, pendingCount };
  }, [docs]);

  const handleOpenView = async (d: NormalizedInformalDoc) => {
    setViewerModal({
      title: `${config.docLabel} - ${d.invoiceNumber}`,
      fileData: d.fileData,
      fileType: d.fileType,
      fileName: d.fileName || `${d.invoiceNumber}_${d.partyName}.pdf`,
      isLoading: !d.fileData,
    });
    const resolved = await onResolveFile(d);
    if (resolved) {
      d.fileData = resolved.data;
      setViewerModal({
        title: `${config.docLabel} - ${d.invoiceNumber}`,
        fileData: resolved.data,
        fileType: resolved.type,
        fileName: resolved.name,
        isLoading: false,
      });
    } else {
      setViewerModal((prev) => (prev ? { ...prev, isLoading: false } : null));
    }
  };

  const handleDownloadDoc = async (d: NormalizedInformalDoc) => {
    try {
      const resolved = await onResolveFile(d);
      if (!resolved?.data) {
        alert('No PDF / document available for this entry.');
        return;
      }
      d.fileData = resolved.data;
      triggerDownloadFromDataUri(resolved.data, resolved.name);
    } catch (err: any) {
      alert('Failed to download document: ' + err.message);
    }
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      alert('No matching rows to export.');
      return;
    }
    const headers = [
      `${config.docLabel} Number`,
      config.partyLabel,
      'Date',
      'Due Date',
      'Amount',
      'Status',
      'Notes',
    ];
    const rows = filtered.map((d) => [
      d.invoiceNumber,
      d.partyName,
      d.date,
      d.dueDate || '',
      d.amount.toFixed(2),
      d.status,
      d.notes || '',
    ]);
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.csvFilenamePrefix}${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <span className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-full ${theme.badge}`}>
            {config.badgeText}
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            {config.title}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{config.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setViewDeleted(!viewDeleted)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                viewDeleted
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {viewDeleted ? 'Active List' : `Deleted (${deletedDocs.length})`}
            </button>
          )}
          {canExport && (
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>
          )}
          {canUpdate && (
            <button
              type="button"
              onClick={onAddClick}
              className={`px-4 py-2 text-white text-xs font-extrabold rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 ${theme.primaryBtn}`}
            >
              <Plus className="w-4 h-4" />
              <span>{config.createLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Metrics */}
      {!viewDeleted && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              Total Informal Volume
            </span>
            <p className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
              ₹ {metrics.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-slate-400">Zero GST • {docs.length} record(s)</span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[10px] font-extrabold text-amber-600 uppercase tracking-wider">
              Pending Amount
            </span>
            <p className="text-lg sm:text-xl font-black text-amber-700 mt-1 font-mono">
              ₹ {metrics.pendingAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-slate-500">{metrics.pendingCount} Pending</span>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs col-span-2 lg:col-span-1">
            <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider">
              Settled / Paid
            </span>
            <p className="text-lg sm:text-xl font-black text-emerald-700 mt-1 font-mono">
              {metrics.paidCount} {config.docLabel}(s)
            </p>
            <span className="text-[10px] text-slate-400">Tracked separately in Informal Ledger</span>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Search ${config.partyLabel.toLowerCase()} or ${config.docLabel.toLowerCase()} #...`}
            className={`w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:bg-white ${theme.focus}`}
          />
        </div>
        <div className="relative">
          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full text-xs pl-8 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            title="From Date"
          />
        </div>
        <div className="relative">
          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full text-xs pl-8 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
            title="To Date"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Paid">Paid</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-700">
            No {viewDeleted ? 'Deleted ' : ''}Informal {config.docLabel}s Found
          </h3>
          <p className="text-xs text-slate-400">
            Create your first informal {config.docLabel.toLowerCase()} or adjust your filters.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                    <th className="py-3.5 px-4">{config.docLabel} #</th>
                    <th className="py-3.5 px-4">{config.partyLabel}</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/60">
                      <td className={`py-3.5 px-4 font-mono font-bold ${theme.numText}`}>
                        {d.invoiceNumber}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{d.partyName}</div>
                        <div className="text-[10px] text-slate-400">{d.itemsCount} item(s)</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                        <div>₹ {d.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                        {d.dueDate && (
                          <div
                            className={`text-[10px] font-medium mt-0.5 ${
                              isDueDateOverdue(d.dueDate, d.status === 'Paid' || d.status === 'Cancelled')
                                ? 'text-rose-600 font-semibold'
                                : 'text-slate-500'
                            }`}
                          >
                            Due by {formatDueDateLabel(d.dueDate)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600">{d.date}</td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            d.status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-700'
                              : d.status === 'Cancelled'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {viewDeleted ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onRestore?.(d.id)}
                              className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => onPermanentDelete?.(d.id)}
                              className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Purge
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {d.hasFile && (
                              <button
                                type="button"
                                onClick={() => handleOpenView(d)}
                                className={`p-1.5 text-slate-400 rounded-lg cursor-pointer ${theme.eyeHover}`}
                                title="View PDF / Document"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            )}
                            {canExport && d.hasFile && (
                              <button
                                type="button"
                                onClick={() => handleDownloadDoc(d)}
                                className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                title="Download PDF / File"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            )}
                            {canUpdate && (
                              <button
                                type="button"
                                onClick={() => onEdit(d.raw)}
                                className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg cursor-pointer"
                                title="Edit"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onDelete(d.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((d) => (
              <div key={d.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`font-mono font-bold ${theme.numText}`}>{d.invoiceNumber}</span>
                    <h3 className="font-extrabold text-sm text-slate-900 mt-0.5">{d.partyName}</h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      d.status === 'Paid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : d.status === 'Cancelled'
                        ? 'bg-slate-200 text-slate-600'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {d.status}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2 border-y border-slate-100">
                  <div>
                    <div className="font-mono text-slate-500">{d.date}</div>
                    {d.dueDate && (
                      <div
                        className={`text-[11px] font-medium ${
                          isDueDateOverdue(d.dueDate, d.status === 'Paid' || d.status === 'Cancelled')
                            ? 'text-rose-600 font-semibold'
                            : 'text-slate-500'
                        }`}
                      >
                        Due by {formatDueDateLabel(d.dueDate)}
                      </div>
                    )}
                  </div>
                  <div className="font-mono font-black text-sm text-slate-900">
                    ₹ {d.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  {viewDeleted ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRestore?.(d.id)}
                        className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg font-bold"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermanentDelete?.(d.id)}
                        className="px-2.5 py-1 bg-rose-50 text-rose-700 rounded-lg font-bold"
                      >
                        Purge
                      </button>
                    </>
                  ) : (
                    <>
                      {d.hasFile && (
                        <button
                          type="button"
                          onClick={() => handleOpenView(d)}
                          className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-semibold flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      )}
                      {canExport && d.hasFile && (
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(d)}
                          className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-lg"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => onEdit(d.raw)}
                          className="p-1.5 text-slate-500 hover:text-amber-600 rounded-lg"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(d.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {viewerModal && (
        <DocumentViewerModal
          title={viewerModal.title}
          fileData={viewerModal.fileData}
          fileType={viewerModal.fileType}
          fileName={viewerModal.fileName}
          isLoading={viewerModal.isLoading}
          accent={config.accent}
          onClose={() => setViewerModal(null)}
        />
      )}
    </div>
  );
}

// =========================================================================
// EXPORTED WRAPPERS
// =========================================================================

interface InformalSellDashboardProps {
  invoices: InformalInvoice[];
  deletedInvoices?: InformalInvoice[];
  customers: Customer[];
  company: any;
  currentUser?: AppUser | null;
  onAddClick: () => void;
  onEditInvoice: (inv: InformalInvoice) => void;
  onDeleteInvoice: (id: string) => void;
  onRestoreInvoice?: (id: string) => void;
  onPermanentDeleteInvoice?: (id: string) => void;
}

export function InformalSellDashboard({
  invoices,
  deletedInvoices = [],
  customers,
  company,
  currentUser = null,
  onAddClick,
  onEditInvoice,
  onDeleteInvoice,
  onRestoreInvoice,
  onPermanentDeleteInvoice,
}: InformalSellDashboardProps) {
  const toNorm = (inv: InformalInvoice): NormalizedInformalDoc => ({
    id: inv.id,
    companyId: inv.companyId,
    invoiceNumber: inv.invoiceNumber,
    partyId: inv.customerId,
    partyName: inv.customerName,
    date: inv.date,
    dueDate: inv.dueDate,
    amount: Number(inv.amount) || 0,
    status: inv.status,
    itemsCount: inv.items?.length || 0,
    notes: inv.notes,
    hasFile: true,
    fileData: inv.pdfData,
    fileName: `${(inv.invoiceNumber || 'Invoice').replace(/[/\\:*?"<>|]+/g, '_')}_${inv.customerName}.pdf`,
    fileType: 'application/pdf',
    raw: inv,
  });

  return (
    <InformalDashboardInner<InformalInvoice>
      docs={invoices.map(toNorm)}
      deletedDocs={deletedInvoices.map(toNorm)}
      currentUser={currentUser}
      config={{
        accent: 'indigo',
        permissionModule: 'informalSellInvoicing',
        badgeText: 'Informal Sell Invoicing',
        title: 'Informal Sales Invoices',
        subtitle: 'Non-GST customer invoices, estimates & cash memos with separate numbering.',
        partyLabel: 'Customer',
        docLabel: 'Invoice',
        createLabel: 'New Informal Invoice',
        csvFilenamePrefix: 'billhive_informal_sell_invoices_',
      }}
      onAddClick={onAddClick}
      onEdit={onEditInvoice}
      onDelete={onDeleteInvoice}
      onRestore={onRestoreInvoice}
      onPermanentDelete={onPermanentDeleteInvoice}
      onResolveFile={async (d) => {
        if (d.fileData) {
          return { data: d.fileData, name: d.fileName || 'invoice.pdf', type: 'application/pdf' };
        }
        const stored = await loadInformalInvoicePdf(d.id, d.companyId || company?.id);
        if (stored?.file_data) {
          return {
            data: stored.file_data,
            name: stored.file_name || d.fileName || 'invoice.pdf',
            type: 'application/pdf',
          };
        }
        const inv = d.raw as InformalInvoice;
        const custObj = customers.find(
          (c) => c.id === inv.customerId || c.companyName === inv.customerName
        );
        const compiled = await generateInformalInvoicePdfBase64(inv, company, custObj);
        const fileName = d.fileName || `${inv.invoiceNumber}_${inv.customerName}.pdf`;
        await saveInformalInvoicePdf(inv.id, compiled, fileName, 'application/pdf', company?.id);
        return { data: compiled, name: fileName, type: 'application/pdf' };
      }}
    />
  );
}

interface InformalPurchaseDashboardProps {
  bills: InformalPurchaseBill[];
  deletedBills?: InformalPurchaseBill[];
  currentUser?: AppUser | null;
  onAddClick: () => void;
  onEditBill: (bill: InformalPurchaseBill) => void;
  onDeleteBill: (id: string) => void;
  onRestoreBill?: (id: string) => void;
  onPermanentDeleteBill?: (id: string) => void;
}

export function InformalPurchaseDashboard({
  bills,
  deletedBills = [],
  currentUser = null,
  onAddClick,
  onEditBill,
  onDeleteBill,
  onRestoreBill,
  onPermanentDeleteBill,
}: InformalPurchaseDashboardProps) {
  const toNorm = (b: InformalPurchaseBill): NormalizedInformalDoc => ({
    id: b.id,
    companyId: b.companyId,
    invoiceNumber: b.invoiceNumber,
    partyId: b.vendorId,
    partyName: b.vendorName,
    date: b.date,
    dueDate: b.dueDate,
    amount: Number(b.amount) || 0,
    status: b.paymentStatus,
    itemsCount: b.items?.length || 0,
    notes: b.notes,
    hasFile: Boolean(b.file_data || b.file_name),
    fileData: b.file_data,
    fileName: b.file_name,
    fileType: b.file_type,
    raw: b,
  });

  return (
    <InformalDashboardInner<InformalPurchaseBill>
      docs={bills.map(toNorm)}
      deletedDocs={deletedBills.map(toNorm)}
      currentUser={currentUser}
      config={{
        accent: 'amber',
        permissionModule: 'informalPurchaseBilling',
        badgeText: 'Informal Purchase Billing',
        title: 'Informal Purchase Bills',
        subtitle: 'Non-GST vendor bills with separate numbering and no GST applied.',
        partyLabel: 'Vendor',
        docLabel: 'Bill',
        createLabel: 'New Informal Bill',
        csvFilenamePrefix: 'billhive_informal_purchase_bills_',
      }}
      onAddClick={onAddClick}
      onEdit={onEditBill}
      onDelete={onDeleteBill}
      onRestore={onRestoreBill}
      onPermanentDelete={onPermanentDeleteBill}
      onResolveFile={async (d) => {
        if (d.fileData) {
          return {
            data: d.fileData,
            name: d.fileName || `bill_${d.invoiceNumber}`,
            type: d.fileType || 'application/pdf',
          };
        }
        const loaded = await loadInformalPurchaseBillFile(d.id, d.companyId);
        if (loaded?.file_data) {
          return {
            data: loaded.file_data,
            name: loaded.file_name || d.fileName || `bill_${d.invoiceNumber}`,
            type: loaded.file_type || d.fileType || 'application/pdf',
          };
        }
        return null;
      }}
    />
  );
}

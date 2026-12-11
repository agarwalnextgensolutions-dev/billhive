import { useState, useEffect } from 'react';
import { Invoice, INDIAN_STATES, Customer, AppUser } from '../types';
import { HiveIcon } from './HiveIcon';
import { getCompanyDetails } from '../utils/companyHelper';
import { formatDueDateLabel, isDueDateOverdue } from './DueDatePicker';
import { generateInvoicePdfBase64 } from '../utils/pdfHelper';
import { copyTextSafely, dataUriToBlob, openPdfDocument, triggerDownloadFromDataUri } from '../utils/fileHelper';
import { supabase } from '../utils/supabaseClient';
import {
  isUserAdmin,
  canUserUpdate,
  canUserDelete,
  canUserExport,
} from '../utils/userHelper';
import {
  Search,
  Calendar,
  MapPin,
  Plus,
  Download,
  Share2,
  Eye,
  Edit2,
  Trash2,
  FileSpreadsheet,
  X,
  CreditCard,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';

interface InvoiceDashboardProps {
  invoices: Invoice[];
  deletedInvoices?: Invoice[];
  currentUser?: AppUser | null;
  onAddInvoiceClick: () => void;
  onEditInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (id: string) => void;
  onRestoreInvoice?: (id: string) => void;
  onPermanentDeleteInvoice?: (id: string) => void;
  company: any;
  customers: Customer[];
}

export function InvoiceDashboard({
  invoices,
  deletedInvoices = [],
  currentUser = null,
  onAddInvoiceClick,
  onEditInvoice,
  onDeleteInvoice,
  onRestoreInvoice,
  onPermanentDeleteInvoice,
  company,
  customers,
}: InvoiceDashboardProps) {
  const companyDetails = {
    tradeName: company?.trade_name || 'BillHive',
    businessSubtitle: company?.business_subtitle || '',
    legalName: company?.legal_name || 'N/A',
    gstin: company?.gstin || 'N/A',
    logo: company?.logo || '',
    addresses: company?.addresses || [],
    bankDetails: {
      bankName: company?.bank_name || 'N/A',
      accountNumber: company?.account_number || 'N/A',
      branch: company?.branch || 'N/A',
      ifscCode: company?.ifsc_code || 'N/A',
    }
  };
  const primaryAddress = companyDetails.addresses.find((a: any) => a.isPrimary) || companyDetails.addresses[0];
  const addressString = primaryAddress 
    ? `${primaryAddress.line1}, ${primaryAddress.city}, ${primaryAddress.state} - ${primaryAddress.pincode}`
    : 'No office address specified';

  // Filter States
  const [searchName, setSearchName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterState, setFilterState] = useState('');

  // Access Control & Deleted View
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, 'invoicing');
  const canDelete = canUserDelete(currentUser, 'invoicing');
  const canExport = canUserExport(currentUser, 'invoicing');
  const [viewDeleted, setViewDeleted] = useState(false);

  // UI interaction states
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [viewingPdfBlobUrl, setViewingPdfBlobUrl] = useState<string | null>(null);
  const [sharingInvoice, setSharingInvoice] = useState<Invoice | null>(null);
  const [isPreparingShare, setIsPreparingShare] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');

  // Create and cleanly revoke Blob URL for mobile/desktop PDF preview
  useEffect(() => {
    if (!viewingInvoice?.pdfData) {
      setViewingPdfBlobUrl(null);
      return;
    }
    const url = viewingInvoice.pdfData.startsWith('data:')
      ? URL.createObjectURL(dataUriToBlob(viewingInvoice.pdfData))
      : viewingInvoice.pdfData;
    setViewingPdfBlobUrl(url);
    return () => {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, [viewingInvoice?.pdfData]);

  // Helpers for date ranges
  const getRanges = () => {
    const today = new Date();
    const formatDateObj = (date: Date) => {
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const dd = String(date.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    // This Week: Monday to Sunday
    const day = today.getDay();
    const diffToMonday = today.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(new Date().setDate(diffToMonday));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    // This Month
    const y = today.getFullYear();
    const m = today.getMonth();
    const firstDayThisMonth = new Date(y, m, 1);
    const lastDayThisMonth = new Date(y, m + 1, 0);

    // Last Month
    const firstDayLastMonth = new Date(y, m - 1, 1);
    const lastDayLastMonth = new Date(y, m, 0);

    // This FY (April 1 to March 31)
    let startYearThisFY = y;
    if (m < 3) {
      startYearThisFY = y - 1;
    }
    const firstDayThisFY = new Date(startYearThisFY, 3, 1);
    const lastDayThisFY = new Date(startYearThisFY + 1, 2, 31);

    // Last FY
    const firstDayLastFY = new Date(startYearThisFY - 1, 3, 1);
    const lastDayLastFY = new Date(startYearThisFY, 2, 31);

    return {
      thisWeek: [formatDateObj(monday), formatDateObj(sunday)],
      thisMonth: [formatDateObj(firstDayThisMonth), formatDateObj(lastDayThisMonth)],
      lastMonth: [formatDateObj(firstDayLastMonth), formatDateObj(lastDayLastMonth)],
      thisFY: [formatDateObj(firstDayThisFY), formatDateObj(lastDayThisFY)],
      lastFY: [formatDateObj(firstDayLastFY), formatDateObj(lastDayLastFY)],
    };
  };

  const handleRangeChipClick = (rangeKey: 'thisWeek' | 'thisMonth' | 'lastMonth' | 'thisFY' | 'lastFY') => {
    const ranges = getRanges();
    const [start, end] = ranges[rangeKey];
    setStartDate(start);
    setEndDate(end);
  };

  const isRangeActive = (rangeKey: 'thisWeek' | 'thisMonth' | 'lastMonth' | 'thisFY' | 'lastFY') => {
    const ranges = getRanges();
    const [start, end] = ranges[rangeKey];
    return startDate === start && endDate === end;
  };

  // Filter application
  const filteredInvoices = invoices.filter((inv) => {
    // Exact match filter (case insensitive) if entered
    if (searchName.trim()) {
      const match = inv.customerName.toLowerCase() === searchName.trim().toLowerCase();
      if (!match) return false;
    }
    // Date range filter
    if (startDate) {
      if (inv.date < startDate) return false;
    }
    if (endDate) {
      if (inv.date > endDate) return false;
    }
    // State filter
    if (filterState) {
      if (inv.state !== filterState) return false;
    }
    return true;
  });

  const [isRegenerating, setIsRegenerating] = useState(false);

  const ensureInvoicePdfData = async (inv: Invoice, force = false): Promise<string> => {
    if (inv.pdfData && !force) return inv.pdfData;

    if (!force && inv.id && !inv.id.startsWith('new-')) {
      try {
        const { data } = await supabase
          .from('invoices')
          .select('pdf_data')
          .eq('id', inv.id)
          .maybeSingle();
        if (data?.pdf_data) {
          inv.pdfData = data.pdf_data;
          return data.pdf_data;
        }
      } catch {
        // Fallback to compiling on the fly
      }
    }

    // Compile on the fly
    const customer = customers.find(c => c.companyName === inv.customerName || c.id === inv.customerId);
    const compiledPdf = await generateInvoicePdfBase64(inv, company, customer);

    // Save to database silently
    inv.pdfData = compiledPdf;
    try {
      const { error } = await supabase
        .from('invoices')
        .update({ pdf_data: compiledPdf })
        .eq('id', inv.id);
      if (error) throw error;
    } catch (err: any) {
      console.warn('Failed to silently cache compiled PDF in database:', err.message);
    }

    return compiledPdf;
  };

  const handleRegeneratePdf = async (inv: Invoice) => {
    setIsRegenerating(true);
    try {
      const pdfBase64 = await ensureInvoicePdfData(inv, true);
      setViewingInvoice({ ...inv, pdfData: pdfBase64 });
    } catch (err: any) {
      alert('Failed to regenerate PDF: ' + err.message);
    } finally {
      setIsRegenerating(false);
    }
  };

  // Download PDF file
  const handleDownload = async (inv: Invoice) => {
    try {
      const pdfBase64 = await ensureInvoicePdfData(inv);
      const safeInv = (inv.invoiceNumber || 'Invoice').replace(/[/\\:*?"<>|]+/g, '_');
      triggerDownloadFromDataUri(pdfBase64, `${safeInv}_${inv.customerName}.pdf`);
    } catch (err: any) {
      alert('Failed to generate or download PDF: ' + err.message);
    }
  };

  const handleOpenViewingPdf = () => {
    if (!viewingInvoice?.pdfData) return;
    const safeInv = (viewingInvoice.invoiceNumber || 'Invoice').replace(/[/\\:*?"<>|]+/g, '_');
    const serverUrl =
      viewingInvoice.id && !viewingInvoice.id.startsWith('new-')
        ? `${window.location.origin}/api/invoice-pdf?id=${encodeURIComponent(viewingInvoice.id)}`
        : undefined;
    openPdfDocument(
      viewingInvoice.pdfData,
      `${safeInv}_${viewingInvoice.customerName}.pdf`,
      serverUrl
    );
  };

  // Open view modal and compile preview if missing
  const handleOpenViewInvoice = async (inv: Invoice) => {
    setViewingInvoice(inv);
    try {
      const pdfBase64 = await ensureInvoicePdfData(inv);
      setViewingInvoice({ ...inv, pdfData: pdfBase64 });
    } catch (err: any) {
      console.error('Failed to compile PDF preview:', err.message);
    }
  };

  // Open share modal and ensure PDF is persisted in DB so link works for external viewers
  const handleShare = async (inv: Invoice) => {
    setShareCopied(false);
    setSharingInvoice(inv);
    setIsPreparingShare(true);
    try {
      const pdfBase64 = await ensureInvoicePdfData(inv);
      setSharingInvoice((prev) => (prev && prev.id === inv.id ? { ...prev, pdfData: pdfBase64 } : prev));
    } catch (err: any) {
      console.error('Could not prepare shareable PDF:', err.message);
    } finally {
      setIsPreparingShare(false);
    }
  };

  // Export CSV of filtered invoices
  const handleExport = () => {
    if (filteredInvoices.length === 0) {
      alert('No filtered invoices available to export.');
      return;
    }

    setIsExporting(true);
    setExportMessage('');

    try {
      const headers = ['Invoice Number', 'Date', 'Due Date', 'Customer Name', 'Amount (Tax Incl.)', 'Status', 'Payment Mode', 'CGST', 'SGST', 'IGST'];
      const rows = filteredInvoices.map(inv => [
        inv.invoiceNumber,
        inv.date,
        inv.dueDate || 'N/A',
        inv.customerName,
        inv.amount,
        inv.status,
        inv.paymentMode || 'N/A',
        inv.taxCgst || 0,
        inv.taxSgst || 0,
        inv.taxIgst || 0
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `billhive_invoices_export_${Date.now()}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setExportMessage('Invoices exported successfully as CSV!');
      setTimeout(() => setExportMessage(''), 3000);
    } catch (err: any) {
      alert(`Export failed: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div id="invoice-dashboard-container" className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0f172a] tracking-tight">Sales Invoices</h1>
          <p className="text-sm text-[#64748b]">Track and manage your business accounts receivables.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewDeleted(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  !viewDeleted
                    ? 'bg-white text-slate-800 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Active ({invoices.length})
              </button>
              <button
                type="button"
                onClick={() => setViewDeleted(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewDeleted
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-rose-600 hover:bg-rose-50'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Deleted ({deletedInvoices.length})
              </button>
            </div>
          )}

          {canExport && !viewDeleted && (
            <button
              id="btn-export-invoices"
              onClick={handleExport}
              disabled={isExporting}
              className="inline-flex items-center justify-center px-4 py-2 border border-[#e2e8f0] text-sm font-medium rounded-lg text-[#64748b] bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20 transition-all cursor-pointer shadow-sm disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 mr-2 text-emerald-600" />
              {isExporting ? 'Exporting...' : 'Export'}
            </button>
          )}

          {canUpdate && !viewDeleted && (
            <button
              id="btn-create-invoice-top"
              onClick={onAddInvoiceClick}
              className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-lg text-white bg-[#3b82f6] hover:bg-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20 transition-all cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Create Invoice
            </button>
          )}
        </div>
      </div>

      {exportMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm font-medium flex items-center shadow-sm">
          <CheckCircle className="w-4 h-4 mr-2 text-emerald-600" />
          {exportMessage}
        </div>
      )}

      {viewDeleted ? (
        <div className="bg-white rounded-xl border border-rose-200 shadow-sm overflow-hidden">
          <div className="p-3 sm:p-4 bg-rose-50/70 border-b border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-900 font-bold text-xs sm:text-sm">
              <Trash2 className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>Deleted Invoices Archive (Administrator Access Only)</span>
            </div>
            <span className="text-xs font-semibold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full border border-rose-200">
              {deletedInvoices.length} soft-deleted invoice(s)
            </span>
          </div>

          {/* Mobile Deleted Invoices Cards */}
          <div className="block md:hidden p-3 space-y-3">
            {deletedInvoices.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No deleted invoices currently in recycle bin.
              </div>
            ) : (
              deletedInvoices.map((inv) => (
                <div key={inv.id} className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/20 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-slate-900 text-xs">{inv.invoiceNumber}</span>
                      <p className="font-semibold text-slate-800 text-xs">{inv.customerName}</p>
                    </div>
                    <span className="font-mono font-bold text-slate-900 text-xs">₹{inv.amount.toFixed(2)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Deleted:{' '}
                    {inv.billingAddress?._deleted?.deletedAt
                      ? new Date(inv.billingAddress._deleted.deletedAt).toLocaleDateString()
                      : 'Unknown'}
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-rose-100">
                    <button
                      type="button"
                      onClick={() => onRestoreInvoice?.(inv.id)}
                      className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Permanently delete invoice ${inv.invoiceNumber}? This CANNOT be undone.`)) {
                          onPermanentDeleteInvoice?.(inv.id);
                        }
                      }}
                      className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Deleted Invoices Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5 border-b border-slate-200">Invoice #</th>
                  <th className="px-6 py-3.5 border-b border-slate-200">Client Name</th>
                  <th className="px-6 py-3.5 border-b border-slate-200">Amount</th>
                  <th className="px-6 py-3.5 border-b border-slate-200">Date</th>
                  <th className="px-6 py-3.5 border-b border-slate-200">Deletion Details</th>
                  <th className="px-6 py-3.5 border-b border-slate-200 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {deletedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                      No deleted invoices currently in recycle bin.
                    </td>
                  </tr>
                ) : (
                  deletedInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/50">
                      <td className="px-6 py-3.5 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                      <td className="px-6 py-3.5 font-semibold text-slate-900">{inv.customerName}</td>
                      <td className="px-6 py-3.5 font-mono font-bold text-slate-900">₹{inv.amount.toFixed(2)}</td>
                      <td className="px-6 py-3.5 font-mono text-slate-500">{inv.date}</td>
                      <td className="px-6 py-3.5 text-slate-500 text-[11px]">
                        {inv.billingAddress?._deleted?.deletedAt
                          ? `${new Date(inv.billingAddress._deleted.deletedAt).toLocaleString()} (by ${inv.billingAddress._deleted.deletedBy})`
                          : 'Soft-deleted'}
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onRestoreInvoice?.(inv.id)}
                            className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Permanently delete invoice ${inv.invoiceNumber}? This CANNOT be undone.`)) {
                                onPermanentDeleteInvoice?.(inv.id);
                              }
                            }}
                            className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete Permanently
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Search and Filters */}
      <div className="bg-white p-4 rounded-lg border border-[#e2e8f0] shadow-sm space-y-4">
        <h4 className="text-xs font-bold text-[#64748b] uppercase tracking-wider">Search Filters</h4>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Customer Name Filter - Exact match */}
          <div className="relative md:col-span-4">
            <label className="block text-xs font-semibold text-slate-500 mb-1">Customer Name (Exact Match)</label>
            <div className="relative">
              <input
                id="filter-search-name"
                type="text"
                placeholder="Type exact customer name..."
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                className="w-full pl-9 pr-8 py-2 border border-[#e2e8f0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20 focus:border-[#3b82f6] placeholder-slate-400 text-slate-800"
              />
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              {searchName && (
                <button
                  onClick={() => setSearchName('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Date Filter -> Changed to Date Range with Quick Chips */}
          <div className="md:col-span-5 space-y-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1">Date Range</label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="filter-search-start-date"
                  type="date"
                  placeholder="Start Date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#e2e8f0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20 focus:border-[#3b82f6] text-slate-800"
                />
                <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              </div>
              <span className="text-xs text-slate-400 font-semibold flex-shrink-0">to</span>
              <div className="relative flex-1">
                <input
                  id="filter-search-end-date"
                  type="date"
                  placeholder="End Date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#e2e8f0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20 focus:border-[#3b82f6] text-slate-800"
                />
                <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              </div>
            </div>

            {/* Quick Filter Chips */}
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider mr-1">Quick:</span>
              {[
                { label: 'This Week', key: 'thisWeek' },
                { label: 'This Month', key: 'thisMonth' },
                { label: 'Last Month', key: 'lastMonth' },
                { label: 'This FY', key: 'thisFY' },
                { label: 'Last FY', key: 'lastFY' },
              ].map((chip) => {
                const active = isRangeActive(chip.key as any);
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => handleRangeChipClick(chip.key as any)}
                    className={`px-2 py-0.5 text-[11px] rounded-full font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-[#3b82f6] text-white shadow-sm'
                        : 'bg-[#f1f5f9] text-[#475569] hover:bg-[#e2e8f0]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* State Filter */}
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-500 mb-1">State Filter</label>
            <div className="relative">
              <select
                id="filter-search-state"
                value={filterState}
                onChange={(e) => setFilterState(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-[#e2e8f0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20 focus:border-[#3b82f6] text-slate-800 appearance-none bg-white"
              >
                <option value="">All States</option>
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-slate-400">
                ▼
              </div>
            </div>
          </div>
        </div>

        {/* Filters helper feedback */}
        {(searchName || startDate || endDate || filterState) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span>Active filters:</span>
              {searchName && <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full font-mono text-[11px]">Name: "{searchName}"</span>}
              {startDate && <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full font-mono text-[11px]">From: {startDate}</span>}
              {endDate && <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full font-mono text-[11px]">To: {endDate}</span>}
              {filterState && <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full font-mono text-[11px]">State: {filterState}</span>}
            </div>
            <button
              id="btn-clear-filters"
              onClick={() => {
                setSearchName('');
                setStartDate('');
                setEndDate('');
                setFilterState('');
              }}
              className="text-[#3b82f6] hover:text-[#2563eb] font-semibold flex items-center gap-1 cursor-pointer self-start sm:self-auto"
            >
              Clear All Filters
            </button>
          </div>
        )}
      </div>

      {/* Mobile Invoices Card List */}
      <div className="block md:hidden space-y-3">
        {filteredInvoices.length === 0 ? (
          <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-400">
            <p className="text-sm font-semibold">No matching invoices found</p>
            <p className="text-xs mt-1">Try relaxing search filters or dates.</p>
          </div>
        ) : (
          filteredInvoices.map((inv) => (
            <div key={inv.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono font-bold text-blue-600 text-xs sm:text-sm">{inv.invoiceNumber}</div>
                  <div className="font-semibold text-slate-900 text-sm mt-0.5">{inv.customerName}</div>
                </div>
                <div className="text-right flex flex-col items-end">
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    ₹ {inv.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  {inv.dueDate && (
                    <span
                      className={`text-[10px] font-semibold mt-0.5 ${
                        isDueDateOverdue(inv.dueDate, inv.status === 'Paid' || inv.status === 'Cancelled')
                          ? 'text-rose-600'
                          : 'text-amber-700'
                      }`}
                    >
                      Due by {formatDueDateLabel(inv.dueDate)}
                    </span>
                  )}
                  <span className="text-[10px] text-slate-400 font-mono mt-0.5">{inv.date}</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 flex-wrap gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700">
                    {inv.state}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      inv.status === 'Paid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : inv.status === 'Cancelled'
                        ? 'bg-slate-200 text-slate-600'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {inv.status}
                  </span>
                  {inv.paymentMode && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                      <CreditCard className="w-3 h-3 mr-1" />
                      {inv.paymentMode}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenViewInvoice(inv)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                    title="View PDF"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  {canExport && (
                    <button
                      onClick={() => handleShare(inv)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-purple-600 hover:bg-purple-50 cursor-pointer"
                      title="Share"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}
                  {canExport && (
                    <button
                      onClick={() => handleDownload(inv)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                  {canUpdate && (
                    <button
                      onClick={() => onEditInvoice(inv)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete invoice ${inv.invoiceNumber}?`)) {
                          onDeleteInvoice(inv.id);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Invoice Table Grid */}
      <div className="hidden md:block bg-white rounded-lg border border-[#e2e8f0] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table id="invoice-dashboard-table" className="min-w-full divide-y divide-[#e2e8f0] text-left">
            <thead className="bg-[#f8fafc] text-[#64748b] text-xs font-semibold uppercase tracking-wider">
              <tr>
                <th scope="col" className="px-6 py-4 border-b border-[#e2e8f0]">Invoice Number</th>
                <th scope="col" className="px-6 py-4 border-b border-[#e2e8f0]">Client Name</th>
                <th scope="col" className="px-6 py-4 border-b border-[#e2e8f0]">Amount</th>
                <th scope="col" className="px-6 py-4 border-b border-[#e2e8f0]">Date</th>
                <th scope="col" className="px-6 py-4 border-b border-[#e2e8f0]">State</th>
                <th scope="col" className="px-6 py-4 border-b border-[#e2e8f0] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    <p className="text-base font-medium">No matching invoices found</p>
                    <p className="text-xs mt-1">Try relaxing filters or check spelling for exact matches.</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-mono font-medium text-blue-600">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{inv.customerName}</div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            inv.status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-700'
                              : inv.status === 'Cancelled'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {inv.status}
                        </span>
                        {inv.paymentMode && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                            <CreditCard className="w-3 h-3 mr-1" />
                            {inv.paymentMode}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      <div>₹ {inv.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                      {inv.dueDate && (
                        <div
                          className={`text-[11px] font-medium mt-0.5 ${
                            isDueDateOverdue(inv.dueDate, inv.status === 'Paid' || inv.status === 'Cancelled')
                              ? 'text-rose-600 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          Due by {formatDueDateLabel(inv.dueDate)}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-slate-500 font-mono">
                      {inv.date}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                        {inv.state}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                      {/* View Action */}
                      <button
                        onClick={() => handleOpenViewInvoice(inv)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                        title="View Detailed Invoice"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {/* Share Action */}
                      {canExport && (
                        <button
                          onClick={() => handleShare(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-50 transition-colors cursor-pointer"
                          title="Share Invoice Link"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      )}

                      {/* Download Action */}
                      {canExport && (
                        <button
                          onClick={() => handleDownload(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}

                      {/* Edit Action */}
                      {canUpdate && (
                        <button
                          onClick={() => onEditInvoice(inv)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                          title="Edit Invoice"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      )}

                      {/* Delete Action */}
                      {canDelete && (
                        <button
                          onClick={() => {
                            if (confirm(`Are you sure you want to delete invoice ${inv.invoiceNumber}?`)) {
                              onDeleteInvoice(inv.id);
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete Invoice"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* View Detailed Invoice Modal */}
      {viewingInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-100 flex flex-col h-[94vh] sm:h-[90vh]">
            {/* Header */}
            <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2 truncate pr-2">
                <div className="p-1 bg-blue-500 rounded text-white flex-shrink-0">
                  <HiveIcon className="w-4 h-4" />
                </div>
                <span className="font-bold text-xs sm:text-sm tracking-wide truncate">Invoice - {viewingInvoice.invoiceNumber}</span>
              </div>
              <button
                onClick={() => setViewingInvoice(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer flex-shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* PDF Viewer: Native Iframe on Desktop + Mobile-Friendly Summary & Native PDF Launcher */}
            <div className="flex-1 bg-slate-100 relative overflow-hidden flex flex-col">
              {viewingInvoice.pdfData && viewingPdfBlobUrl ? (
                <>
                  {/* Desktop embedded PDF iframe */}
                  <div className="hidden md:flex flex-1 w-full h-full">
                    <iframe
                      src={viewingPdfBlobUrl}
                      className="w-full h-full border-0"
                      title="Invoice PDF Preview"
                    />
                  </div>

                  {/* Mobile interactive invoice view + Open PDF button (mobile iframes fail to render data PDFs cleanly) */}
                  <div className="flex md:hidden flex-1 flex-col overflow-y-auto p-3 space-y-3">
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-900">
                        3-Page GST Tax Invoice PDF ready
                      </span>
                      <button
                        type="button"
                        onClick={handleOpenViewingPdf}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 flex-shrink-0 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open PDF
                      </button>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs shadow-xs">
                      <div className="flex items-start justify-between border-b border-slate-100 pb-2.5">
                        <div>
                          <div className="font-extrabold text-slate-900 uppercase">{companyDetails.legalName}</div>
                          <div className="text-[10px] font-mono text-slate-500">GSTIN: {companyDetails.gstin}</div>
                        </div>
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-[10px] font-bold text-slate-700">
                          {viewingInvoice.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Billed To</span>
                          <span className="font-bold text-slate-800">{viewingInvoice.customerName}</span>
                        </div>
                        <div className="text-right font-mono">
                          <span className="text-slate-400 block text-[10px] font-sans">Invoice Date</span>
                          <span className="font-semibold text-slate-800">{viewingInvoice.date}</span>
                          {viewingInvoice.dueDate && (
                            <span className="block text-[10px] text-amber-700 font-semibold">
                              Due: {formatDueDateLabel(viewingInvoice.dueDate)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-2 space-y-1.5">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Items ({viewingInvoice.items?.length || 0})</div>
                        {(viewingInvoice.items || []).map((it, idx) => (
                          <div key={idx} className="flex items-start justify-between gap-2 py-1 border-b border-slate-50 last:border-b-0">
                            <div>
                              <div className="font-semibold text-slate-800">{it.name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                HSN {it.hsnCode} • {it.quantity} {it.unit} × ₹{Number(it.rate).toFixed(2)}
                              </div>
                            </div>
                            <div className="font-mono font-bold text-slate-900">
                              ₹{(Number(it.quantity) * Number(it.rate)).toFixed(2)}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="bg-slate-50 p-3 rounded-lg space-y-1 font-mono text-[11px]">
                        {(viewingInvoice.taxCgst || 0) > 0 && (
                          <>
                            <div className="flex justify-between text-slate-500">
                              <span>CGST (9%)</span>
                              <span>₹{(viewingInvoice.taxCgst || 0).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>SGST (9%)</span>
                              <span>₹{(viewingInvoice.taxSgst || 0).toFixed(2)}</span>
                            </div>
                          </>
                        )}
                        {(viewingInvoice.taxIgst || 0) > 0 && (
                          <div className="flex justify-between text-slate-500">
                            <span>IGST (18%)</span>
                            <span>₹{(viewingInvoice.taxIgst || 0).toFixed(2)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-slate-900 text-sm border-t border-slate-200 pt-1">
                          <span>Grand Total</span>
                          <span>₹{viewingInvoice.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-6 sm:p-8 text-center space-y-4 bg-white rounded-2xl shadow-sm border border-slate-200 m-auto">
                  <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600 mx-auto"></div>
                  <p className="text-sm font-semibold text-slate-600">Compiling 3-Page PDF document on the fly...</p>
                  <p className="text-xs text-slate-400">Please wait while the recipient, transporter, and supplier copies are generated.</p>
                </div>
              )}
            </div>

            {/* Footer buttons */}
            <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleRegeneratePdf(viewingInvoice)}
                disabled={isRegenerating}
                className="px-3 sm:px-4 py-2 border border-slate-200 bg-white text-slate-700 rounded-xl text-xs sm:text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center shadow-xs cursor-pointer disabled:opacity-50"
                title="Regenerate PDF with latest company logo & template"
              >
                <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5 ${isRegenerating ? 'animate-spin' : ''}`} />
                {isRegenerating ? 'Regenerating...' : 'Regenerate'}
              </button>
              {viewingInvoice.pdfData && (
                <button
                  type="button"
                  onClick={handleOpenViewingPdf}
                  className="px-3 sm:px-4 py-2 bg-blue-600 text-white rounded-xl text-xs sm:text-sm font-semibold hover:bg-blue-700 transition-colors flex items-center shadow-sm cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />
                  Open PDF
                </button>
              )}
              {canExport && (
                <button
                  onClick={() => handleDownload(viewingInvoice)}
                  className="px-3 sm:px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition-colors flex items-center shadow-sm cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />
                  Download PDF
                </button>
              )}
              <button
                onClick={() => setViewingInvoice(null)}
                className="px-3 sm:px-4 py-2 border border-slate-200 bg-white text-slate-700 rounded-xl text-xs sm:text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {sharingInvoice && (() => {
        const pdfShareUrl = `${window.location.origin}/api/invoice-pdf?id=${encodeURIComponent(sharingInvoice.id)}`;
        return (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-100 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-purple-600" />
                  Share Invoice {sharingInvoice.invoiceNumber}
                </h3>
                <button
                  type="button"
                  onClick={() => setSharingInvoice(null)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-500">
                Copy the direct PDF link below so anyone can open and view this invoice, or download the PDF file directly.
              </p>

              {isPreparingShare ? (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-2 text-xs text-blue-800 font-semibold">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin flex-shrink-0" />
                  <span>Preparing shareable PDF link...</span>
                </div>
              ) : (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 font-mono text-xs text-slate-600">
                  <span className="truncate select-all">{pdfShareUrl}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(pdfShareUrl);
                      if (ok) {
                        setShareCopied(true);
                        window.setTimeout(() => setShareCopied(false), 2500);
                      } else {
                        alert(`Copy this PDF link:\n${pdfShareUrl}`);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg font-sans font-bold text-xs flex items-center gap-1 flex-shrink-0 cursor-pointer transition-colors ${
                      shareCopied
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {shareCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {!isPreparingShare && (
                  <a
                    href={pdfShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    View PDF
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleDownload(sharingInvoice)}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

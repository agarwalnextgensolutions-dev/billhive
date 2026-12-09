import { useState, useMemo, type FormEvent } from 'react';
import { PurchaseBill, AppUser, INDIAN_STATES } from '../types';
import { loadPurchaseBillFile } from '../utils/purchaseBillHelper';
import { formatDueDateLabel, isDueDateOverdue } from './DueDatePicker';
import {
  isUserAdmin,
  canUserUpdate,
  canUserDelete,
  canUserExport,
} from '../utils/userHelper';
import {
  Search,
  Calendar,
  Filter,
  Plus,
  Eye,
  Edit2,
  Trash2,
  RotateCcw,
  CreditCard,
  Download,
  FileText,
  Store,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertCircle,
  TrendingDown,
  Clock,
  Check,
} from 'lucide-react';

interface PurchaseBillsDashboardProps {
  bills: PurchaseBill[];
  deletedBills?: PurchaseBill[];
  currentUser?: AppUser | null;
  onAddBillClick: () => void;
  onEditBill: (bill: PurchaseBill) => void;
  onDeleteBill: (id: string) => void;
  onRestoreBill?: (id: string) => void;
  onPermanentDeleteBill?: (id: string) => void;
  onRecordPayment: (
    id: string,
    paymentStatus: 'Paid' | 'Pending',
    paymentMode?: string,
    paymentDate?: string,
    notes?: string
  ) => Promise<void>;
}

export function PurchaseBillsDashboard({
  bills,
  deletedBills = [],
  currentUser = null,
  onAddBillClick,
  onEditBill,
  onDeleteBill,
  onRestoreBill,
  onPermanentDeleteBill,
  onRecordPayment,
}: PurchaseBillsDashboardProps) {
  // Access Controls
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, 'purchaseBilling');
  const canDelete = canUserDelete(currentUser, 'purchaseBilling');
  const canExport = canUserExport(currentUser, 'purchaseBilling');

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterState, setFilterState] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [viewDeleted, setViewDeleted] = useState(false);

  // Modal Interaction States
  const [selectedBillForDoc, setSelectedBillForDoc] = useState<PurchaseBill | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [selectedBillForPayment, setSelectedBillForPayment] = useState<PurchaseBill | null>(null);
  const [paymentStatusInput, setPaymentStatusInput] = useState<'Paid' | 'Pending'>('Paid');
  const [paymentModeInput, setPaymentModeInput] = useState('Net Banking');
  const [paymentDateInput, setPaymentDateInput] = useState(new Date().toISOString().split('T')[0]);
  const [paymentNotesInput, setPaymentNotesInput] = useState('');
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Details Modal
  const [viewingBillDetails, setViewingBillDetails] = useState<PurchaseBill | null>(null);

  // Quick Date Range Helpers
  const setQuickDate = (type: 'this-month' | 'last-month' | 'fy' | 'clear') => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (type === 'this-month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(toYMD(start));
      setEndDate(toYMD(end));
    } else if (type === 'last-month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(toYMD(start));
      setEndDate(toYMD(end));
    } else if (type === 'fy') {
      const m = now.getMonth();
      const startYear = m >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setStartDate(`${startYear}-04-01`);
      setEndDate(`${startYear + 1}-03-31`);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  // Base list depending on active vs deleted
  const sourceList = viewDeleted ? deletedBills : bills;

  // Filtered List (memoized)
  const filteredBills = useMemo(() => sourceList.filter((b) => {
    // Search
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      const matchSeller = (b.seller_name || '').toLowerCase().includes(q);
      const matchGstin = (b.seller_gstin || '').toLowerCase().includes(q);
      const matchInv = (b.invoice_number || '').toLowerCase().includes(q);
      const matchBuyer = (b.buyer_name || '').toLowerCase().includes(q);
      if (!matchSeller && !matchGstin && !matchInv && !matchBuyer) return false;
    }

    // Date range
    if (startDate && b.date_of_purchase && b.date_of_purchase < startDate) return false;
    if (endDate && b.date_of_purchase && b.date_of_purchase > endDate) return false;

    // State
    if (filterState && (b.seller_state_name || '').toLowerCase() !== filterState.toLowerCase()) {
      return false;
    }

    // Payment Status
    if (filterStatus !== 'All' && b.payment_status !== filterStatus) {
      return false;
    }

    return true;
  }), [sourceList, searchTerm, startDate, endDate, filterState, filterStatus]);

  // Calculate Metrics (memoized)
  const { totalPurchaseValue, paidCount, pendingCount, pendingAmount, overdueCount } = useMemo(() => {
    let total = 0;
    let paid = 0;
    let pending = 0;
    let pendingAmt = 0;
    let overdue = 0;
    for (const b of bills) {
      const amt = Number(b.total_amount) || 0;
      total += amt;
      if (b.payment_status === 'Paid') paid++;
      else if (b.payment_status === 'Pending') {
        pending++;
        pendingAmt += amt;
        if (isDueDateOverdue(b.due_date, false)) overdue++;
      }
    }
    return {
      totalPurchaseValue: total,
      paidCount: paid,
      pendingCount: pending,
      pendingAmount: pendingAmt,
      overdueCount: overdue,
    };
  }, [bills]);

  // Lazy-load attached PDF/Image when user opens document viewer
  const handleOpenDocument = async (bill: PurchaseBill) => {
    setSelectedBillForDoc(bill);
    if (bill.file_data) return;

    setIsLoadingDoc(true);
    try {
      const file = await loadPurchaseBillFile(bill.id, bill.companyId);
      if (file?.file_data) {
        setSelectedBillForDoc({
          ...bill,
          file_data: file.file_data,
          file_name: file.file_name || bill.file_name,
          file_type: file.file_type || bill.file_type,
        });
      }
    } finally {
      setIsLoadingDoc(false);
    }
  };

  // Open Payment Modal
  const handleOpenPaymentModal = (bill: PurchaseBill) => {
    setSelectedBillForPayment(bill);
    setPaymentStatusInput(bill.payment_status || 'Paid');
    setPaymentModeInput(bill.payment_mode || 'Net Banking');
    setPaymentDateInput(bill.payment_date || new Date().toISOString().split('T')[0]);
    setPaymentNotesInput(bill.payment_notes || '');
  };

  const handleSavePaymentModal = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBillForPayment) return;
    setIsSubmittingPayment(true);
    try {
      await onRecordPayment(
        selectedBillForPayment.id,
        paymentStatusInput,
        paymentModeInput,
        paymentDateInput,
        paymentNotesInput
      );
      setSelectedBillForPayment(null);
    } catch (err: any) {
      alert(`Error updating payment: ${err.message}`);
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredBills.length === 0) {
      alert('No bills to export.');
      return;
    }

    const headers = [
      'Bill ID',
      'Invoice Number',
      'Date of Purchase',
      'Due Date',
      'Seller Name',
      'Seller GSTIN',
      'Seller State',
      'Buyer Name',
      'Buyer GSTIN',
      'Taxable Value',
      'CGST Amount',
      'SGST Amount',
      'IGST Amount',
      'Total Amount',
      'Total Nos',
      'Payment Status',
      'Payment Mode',
      'Payment Date',
    ];

    const rows = filteredBills.map((b) => [
      `"${b.id}"`,
      `"${b.invoice_number || ''}"`,
      `"${b.date_of_purchase || ''}"`,
      `"${b.due_date || ''}"`,
      `"${(b.seller_name || '').replace(/"/g, '""')}"`,
      `"${b.seller_gstin || ''}"`,
      `"${b.seller_state_name || ''}"`,
      `"${(b.buyer_name || '').replace(/"/g, '""')}"`,
      `"${b.buyer_gstin || ''}"`,
      b.taxable_value ?? 0,
      b.cgst_amount ?? 0,
      b.sgst_amount ?? 0,
      b.igst_amount ?? 0,
      b.total_amount ?? 0,
      b.total_nos ?? 0,
      `"${b.payment_status || 'Pending'}"`,
      `"${b.payment_mode || ''}"`,
      `"${b.payment_date || ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `purchase_bills_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase rounded-full">
              Inward Bills
            </span>
            {viewDeleted && (
              <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase rounded-full">
                Deleted Items
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            Purchase Bills & Inward Register
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage vendor purchase invoices, track input tax credit, and record inward payments.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isAdmin && (
            <button
              onClick={() => setViewDeleted(!viewDeleted)}
              className={`px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                viewDeleted
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{viewDeleted ? 'View Active Bills' : `Recycle Bin (${deletedBills.length})`}</span>
            </button>
          )}

          {canExport && (
            <button
              onClick={handleExportCSV}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              title="Export filtered records to CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Export CSV</span>
            </button>
          )}

          {canUpdate && !viewDeleted && (
            <button
              onClick={onAddBillClick}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Bill</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards (Active view) */}
      {!viewDeleted && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
              Total Purchases
            </span>
            <p className="text-lg sm:text-xl font-black text-slate-900 mt-1">
              ₹ {totalPurchaseValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-slate-500">{bills.length} Total Bills</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider">
              Paid Bills
            </span>
            <p className="text-lg sm:text-xl font-black text-emerald-700 mt-1">
              {paidCount} Bills
            </p>
            <span className="text-[10px] text-slate-500">Fully Settled</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[10px] font-extrabold text-amber-600 uppercase tracking-wider">
              Pending Bills
            </span>
            <p className="text-lg sm:text-xl font-black text-amber-700 mt-1">
              {pendingCount} Bills
            </p>
            <span className="text-[10px] text-amber-600 font-semibold block">
              ₹ {pendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} Due
            </span>
            {overdueCount > 0 && (
              <span className="text-[10px] text-rose-600 font-bold block mt-0.5">
                {overdueCount} Overdue
              </span>
            )}
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-wider">
              Filtered Result
            </span>
            <p className="text-lg sm:text-xl font-black text-slate-800 mt-1">
              {filteredBills.length} Records
            </p>
            <span className="text-[10px] text-slate-400">Matching criteria</span>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search vendor, bill no, GSTIN..."
              className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
            />
          </div>

          {/* Payment Status Filter */}
          <div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500"
            >
              <option value="All">All Payment Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
            </select>
          </div>

          {/* State Filter */}
          <div>
            <select
              value={filterState}
              onChange={(e) => setFilterState(e.target.value)}
              className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">All States</option>
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range Inputs */}
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full text-[11px] px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
              title="Start Date"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full text-[11px] px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
              title="End Date"
            />
          </div>
        </div>

        {/* Quick Date Presets */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1 text-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Presets:
          </span>
          <button
            onClick={() => setQuickDate('this-month')}
            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
          >
            This Month
          </button>
          <button
            onClick={() => setQuickDate('last-month')}
            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
          >
            Last Month
          </button>
          <button
            onClick={() => setQuickDate('fy')}
            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
          >
            Financial Year
          </button>
          {(startDate || endDate || filterState || filterStatus !== 'All' || searchTerm) && (
            <button
              onClick={() => {
                setSearchTerm('');
                setFilterState('');
                setFilterStatus('All');
                setQuickDate('clear');
              }}
              className="px-2.5 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-semibold cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Table on Desktop, Cards on Mobile */}
      {filteredBills.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-700">No Purchase Bills Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {sourceList.length === 0
              ? 'You have not added any inward bills yet. Click "New Bill" to scan or manually record your first invoice.'
              : 'No bills match your current search and filter criteria.'}
          </p>
          {canUpdate && !viewDeleted && sourceList.length === 0 && (
            <button
              onClick={onAddBillClick}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              + Create First Bill
            </button>
          )}
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE (Hidden on small mobile) */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                    <th className="py-3 px-4">Bill No & Date</th>
                    <th className="py-3 px-4">Seller (Vendor)</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4 text-right">Taxable</th>
                    <th className="py-3 px-4 text-right">Total Amount</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Attachment</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBills.map((bill) => (
                    <tr key={bill.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Bill No & Date */}
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900">
                          {bill.invoice_number || 'N/A'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {bill.date_of_purchase || 'No date'}
                        </div>
                      </td>

                      {/* Seller (Vendor) */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">
                          {bill.seller_name || 'Vendor Unnamed'}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-700 font-semibold">
                          {bill.seller_gstin}
                        </div>
                      </td>

                      {/* State */}
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] text-slate-600 font-medium">
                          {bill.seller_state_name || 'N/A'}
                        </span>
                      </td>

                      {/* Taxable */}
                      <td className="py-3 px-4 text-right font-mono text-slate-600">
                        ₹ {(bill.taxable_value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3 px-4 text-right">
                        <div className="font-bold font-mono text-slate-900 text-sm">
                          ₹ {(bill.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        {bill.due_date && (
                          <div
                            className={`text-[11px] font-medium mt-0.5 ${
                              isDueDateOverdue(bill.due_date, bill.payment_status === 'Paid')
                                ? 'text-rose-600 font-semibold'
                                : 'text-slate-500'
                            }`}
                          >
                            Due by {formatDueDateLabel(bill.due_date)}
                          </div>
                        )}
                        {(bill.total_nos ?? 0) > 0 && (
                          <div className="text-[10px] text-slate-400">
                            {bill.total_nos} Nos
                          </div>
                        )}
                      </td>

                      {/* Payment Status */}
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenPaymentModal(bill)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase transition-all cursor-pointer ${
                            bill.payment_status === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          }`}
                          title="Click to toggle or record payment"
                        >
                          <CreditCard className="w-3 h-3" />
                          <span>{bill.payment_status}</span>
                        </button>
                      </td>

                      {/* Document Attachment */}
                      <td className="py-3 px-4 text-center">
                        {(bill.file_data || bill.file_name) ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDocument(bill)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                            title="View Document"
                          >
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-[10px]">View</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-300 italic">None</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* View details */}
                          <button
                            onClick={() => setViewingBillDetails(bill)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                            title="View Details"
                          >
                            <FileText className="w-4 h-4" />
                          </button>

                          {/* Edit */}
                          {canUpdate && !viewDeleted && (
                            <button
                              onClick={() => onEditBill(bill)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                              title="Edit Bill"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Delete / Restore */}
                          {viewDeleted ? (
                            isAdmin && (
                              <>
                                <button
                                  onClick={() => onRestoreBill?.(bill.id)}
                                  className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Restore Bill"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => onPermanentDeleteBill?.(bill.id)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                  title="Erase Permanently"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )
                          ) : (
                            canDelete && (
                              <button
                                onClick={() => onDeleteBill(bill.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Delete Bill"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARDS (Visible on phone/small tablet) */}
          <div className="md:hidden space-y-3">
            {filteredBills.map((bill) => (
              <div
                key={bill.id}
                className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900">
                      {bill.seller_name || 'Vendor Unnamed'}
                    </h3>
                    <p className="text-xs font-mono font-bold text-emerald-700">
                      {bill.seller_gstin}
                    </p>
                  </div>
                  <button
                    onClick={() => handleOpenPaymentModal(bill)}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      bill.payment_status === 'Paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {bill.payment_status}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Invoice No & Date</span>
                    <span className="font-mono font-bold text-slate-800">
                      {bill.invoice_number || 'N/A'}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {bill.date_of_purchase || 'No date'}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block">Total Amount</span>
                    <span className="font-mono font-extrabold text-slate-900 text-sm">
                      ₹ {(bill.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    {bill.due_date && (
                      <span
                        className={`text-[10px] font-semibold block mt-0.5 ${
                          isDueDateOverdue(bill.due_date, bill.payment_status === 'Paid')
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        Due by {formatDueDateLabel(bill.due_date)}
                      </span>
                    )}
                    {(bill.total_nos ?? 0) > 0 && (
                      <span className="text-[10px] text-slate-500 block">
                        {bill.total_nos} Nos
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <div className="flex items-center gap-2">
                    {(bill.file_data || bill.file_name) && (
                      <button
                        onClick={() => handleOpenDocument(bill)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Document</span>
                      </button>
                    )}
                    <button
                      onClick={() => setViewingBillDetails(bill)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                    >
                      Details
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {canUpdate && !viewDeleted && (
                      <button
                        onClick={() => onEditBill(bill)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                    {viewDeleted ? (
                      isAdmin && (
                        <>
                          <button
                            onClick={() => onRestoreBill?.(bill.id)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                            title="Restore"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onPermanentDeleteBill?.(bill.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                            title="Permanent Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )
                    ) : (
                      canDelete && (
                        <button
                          onClick={() => onDeleteBill(bill.id)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ==============================================================
          MODAL 1: RECORD PAYMENT MODAL
         ============================================================== */}
      {selectedBillForPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-base">Record Bill Payment</h3>
              </div>
              <button
                onClick={() => setSelectedBillForPayment(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Vendor:</span>
                <span className="font-bold text-slate-800">{selectedBillForPayment.seller_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bill No:</span>
                <span className="font-mono font-bold text-slate-800">
                  {selectedBillForPayment.invoice_number || 'N/A'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bill Amount:</span>
                <span className="font-mono font-extrabold text-emerald-700">
                  ₹ {(selectedBillForPayment.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <form onSubmit={handleSavePaymentModal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Payment Status</label>
                <select
                  value={paymentStatusInput}
                  onChange={(e) => setPaymentStatusInput(e.target.value as 'Paid' | 'Pending')}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold"
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>

              {paymentStatusInput === 'Paid' && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Payment Mode</label>
                    <select
                      value={paymentModeInput}
                      onChange={(e) => setPaymentModeInput(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium"
                    >
                      <option value="Net Banking">Net Banking / NEFT / RTGS</option>
                      <option value="UPI">UPI</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Payment Date</label>
                    <input
                      type="date"
                      value={paymentDateInput}
                      onChange={(e) => setPaymentDateInput(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Reference / Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={paymentNotesInput}
                      onChange={(e) => setPaymentNotesInput(e.target.value)}
                      placeholder="Transaction ID / Cheque No"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedBillForPayment(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {isSubmittingPayment ? 'Saving...' : 'Update Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL 2: DOCUMENT VIEWER MODAL
         ============================================================== */}
      {selectedBillForDoc && (selectedBillForDoc.file_data || selectedBillForDoc.file_name) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                <span className="font-bold text-sm text-slate-800 truncate">
                  {selectedBillForDoc.file_name || `Bill_${selectedBillForDoc.invoice_number || selectedBillForDoc.id}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedBillForDoc.file_data && (
                  <a
                    href={selectedBillForDoc.file_data}
                    download={selectedBillForDoc.file_name || `Bill_${selectedBillForDoc.invoice_number || 'document'}`}
                    className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition-colors"
                  >
                    Download
                  </a>
                )}
                <button
                  onClick={() => setSelectedBillForDoc(null)}
                  className="p-1 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center">
              {isLoadingDoc ? (
                <div className="text-center space-y-2">
                  <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">Loading document...</p>
                </div>
              ) : !selectedBillForDoc.file_data ? (
                <p className="text-xs text-slate-500">Document file could not be loaded.</p>
              ) : selectedBillForDoc.file_type === 'application/pdf' ? (
                <iframe
                  src={selectedBillForDoc.file_data}
                  className="w-full h-full rounded-xl border border-slate-300 bg-white"
                  title="Purchase Bill Document"
                />
              ) : (
                <img
                  src={selectedBillForDoc.file_data}
                  alt={selectedBillForDoc.file_name || 'Bill'}
                  className="max-w-full max-h-full object-contain rounded-xl shadow-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL 3: FULL BILL DETAILS MODAL
         ============================================================== */}
      {viewingBillDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                  Bill Details
                </span>
                <h3 className="font-extrabold text-base text-slate-900 mt-1">
                  Invoice #{viewingBillDetails.invoice_number || 'N/A'}
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-0.5">
                  <span>Bill Date: {viewingBillDetails.date_of_purchase || 'N/A'}</span>
                  {viewingBillDetails.due_date && (
                    <span
                      className={`font-semibold ${
                        isDueDateOverdue(viewingBillDetails.due_date, viewingBillDetails.payment_status === 'Paid')
                          ? 'text-rose-600'
                          : 'text-amber-700'
                      }`}
                    >
                      • Due by {formatDueDateLabel(viewingBillDetails.due_date)}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setViewingBillDetails(null)}
                className="p-1 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {/* Seller & Buyer Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">
                    Seller (Supplier)
                  </span>
                  <p className="font-bold text-slate-800 text-sm">{viewingBillDetails.seller_name}</p>
                  <p className="font-mono text-emerald-700 font-bold mt-0.5">
                    GSTIN: {viewingBillDetails.seller_gstin}
                  </p>
                  <p className="text-slate-600 mt-1">{viewingBillDetails.seller_address || 'No address'}</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    State: {viewingBillDetails.seller_state_name} ({viewingBillDetails.seller_state_code})
                  </p>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1">
                    Buyer (Our Entity)
                  </span>
                  <p className="font-bold text-slate-800 text-sm">{viewingBillDetails.buyer_name}</p>
                  <p className="font-mono text-blue-700 font-bold mt-0.5">
                    GSTIN: {viewingBillDetails.buyer_gstin}
                  </p>
                  <p className="text-slate-600 mt-1">{viewingBillDetails.buyer_address || 'No address'}</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    State: {viewingBillDetails.buyer_state_name} ({viewingBillDetails.buyer_state_code})
                  </p>
                </div>
              </div>

              {/* Line Items Table */}
              <div>
                <h4 className="font-bold text-slate-800 uppercase text-[11px] tracking-wider mb-2">
                  Line Items ({viewingBillDetails.order_details?.length || 0})
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px]">
                      <tr>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3">HSN</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 px-3">Unit</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(viewingBillDetails.order_details || []).map((it, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-medium text-slate-800">{it.description || 'Item'}</td>
                          <td className="py-2 px-3 font-mono text-slate-500">{it.hsn_sac_code || '-'}</td>
                          <td className="py-2 px-3 text-right font-mono">{it.quantity ?? '-'}</td>
                          <td className="py-2 px-3">{it.unit || '-'}</td>
                          <td className="py-2 px-3 text-right font-mono">
                            {it.rate !== undefined ? `₹ ${it.rate.toFixed(2)}` : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                            {it.amount !== undefined ? `₹ ${it.amount.toFixed(2)}` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tax & Totals Breakdown */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Value:</span>
                  <span className="font-mono font-semibold">
                    ₹ {(viewingBillDetails.taxable_value ?? 0).toFixed(2)}
                  </span>
                </div>
                {(viewingBillDetails.cgst_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>CGST ({viewingBillDetails.cgst_rate ?? 9}%):</span>
                    <span className="font-mono">₹ {(viewingBillDetails.cgst_amount ?? 0).toFixed(2)}</span>
                  </div>
                )}
                {(viewingBillDetails.sgst_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>SGST ({viewingBillDetails.sgst_rate ?? 9}%):</span>
                    <span className="font-mono">₹ {(viewingBillDetails.sgst_amount ?? 0).toFixed(2)}</span>
                  </div>
                )}
                {(viewingBillDetails.igst_amount ?? 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST ({viewingBillDetails.igst_rate ?? 18}%):</span>
                    <span className="font-mono">₹ {(viewingBillDetails.igst_amount ?? 0).toFixed(2)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2 flex justify-between font-extrabold text-sm text-emerald-800">
                  <span>Total Bill Amount:</span>
                  <span className="font-mono">
                    ₹ {(viewingBillDetails.total_amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              {(viewingBillDetails.file_data || viewingBillDetails.file_name) ? (
                <button
                  type="button"
                  onClick={() => {
                    handleOpenDocument(viewingBillDetails);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition-colors flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview Attached File</span>
                </button>
              ) : (
                <span className="text-xs text-slate-400 italic">No document attached</span>
              )}

              <button
                type="button"
                onClick={() => setViewingBillDetails(null)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

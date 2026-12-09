import { useMemo, useState, type FormEvent } from 'react';
import {
  AppUser,
  Customer,
  CustomerPayment,
  Invoice,
  PaymentProofId,
} from '../types';
import {
  canUserDelete,
  canUserExport,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import {
  computeAllCustomerLedgers,
  CustomerLedgerSummary,
  getLocalTodayYMD,
  loadCustomerPaymentFile,
} from '../utils/ledgerHelper';
import { prepareUploadDataUri } from '../utils/fileHelper';
import { formatDueDateLabel } from './DueDatePicker';
import {
  ArrowDownUp,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
  AlertTriangle,
  Receipt,
} from 'lucide-react';

interface LedgerProps {
  customers: Customer[];
  invoices: Invoice[];
  payments: CustomerPayment[];
  deletedPayments?: CustomerPayment[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSavePayment: (payment: CustomerPayment) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onRestorePayment?: (id: string) => Promise<void>;
  onPermanentDeletePayment?: (id: string) => Promise<void>;
}

type LedgerViewMode = 'customers' | 'payments' | 'deleted';
type CustomerSortField = 'dueDate' | 'dueAmount' | 'delayDays' | 'totalPaid' | 'name';
type PaymentSortField = 'date' | 'amount' | 'name';
type CycleFilterStatus = 'All' | 'Open' | 'Overdue' | 'Ongoing' | 'Settled' | 'Advance Credit';

const formatINR = (val: number) =>
  `₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function Ledger({
  customers,
  invoices,
  payments,
  deletedPayments = [],
  currentUser = null,
  companyId,
  onSavePayment,
  onDeletePayment,
  onRestorePayment,
  onPermanentDeletePayment,
}: LedgerProps) {
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, 'ledger');
  const canDelete = canUserDelete(currentUser, 'ledger');
  const canExport = canUserExport(currentUser, 'ledger');

  // View Switcher
  const [viewMode, setViewMode] = useState<LedgerViewMode>('customers');

  // Customer Cycles Filter & Sort States
  const [custSearch, setCustSearch] = useState('');
  const [cycleFilter, setCycleFilter] = useState<CycleFilterStatus>('All');
  const [custDateFrom, setCustDateFrom] = useState('');
  const [custDateTo, setCustDateTo] = useState('');
  const [custSortField, setCustSortField] = useState<CustomerSortField>('dueDate');
  const [custSortDir, setCustSortDir] = useState<'asc' | 'desc'>('asc');

  // Payments List Filter & Sort States
  const [paySearch, setPaySearch] = useState('');
  const [payDateFrom, setPayDateFrom] = useState('');
  const [payDateTo, setPayDateTo] = useState('');
  const [paySortField, setPaySortField] = useState<PaymentSortField>('date');
  const [paySortDir, setPaySortDir] = useState<'asc' | 'desc'>('desc');

  // Customer Breakdown Modal
  const [selectedCustomerKey, setSelectedCustomerKey] = useState<string | null>(null);

  // Record / Edit Payment Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<CustomerPayment | null>(null);
  const [formCustomerKey, setFormCustomerKey] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formPaymentDate, setFormPaymentDate] = useState(getLocalTodayYMD());
  const [formPaymentMode, setFormPaymentMode] = useState('Net Banking');
  const [formNotes, setFormNotes] = useState('');
  const [formProofIds, setFormProofIds] = useState<PaymentProofId[]>([{ label: '', number: '' }]);
  const [formAttachedFile, setFormAttachedFile] = useState<{
    data: string;
    name: string;
    type: string;
  } | null>(null);
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [paymentFormError, setPaymentFormError] = useState('');

  // Proof Document Preview Modal
  const [previewPaymentDoc, setPreviewPaymentDoc] = useState<CustomerPayment | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);

  // Core FIFO Ledger Calculation
  const { ledgers } = useMemo(
    () => computeAllCustomerLedgers(customers, invoices, payments),
    [customers, invoices, payments]
  );

  // Global KPI Totals
  const kpi = useMemo(() => {
    let totalDue = 0;
    let totalOverdue = 0;
    let overdueCustomers = 0;
    let totalCollected = 0;
    let totalAdvance = 0;
    let ongoingCount = 0;

    for (const l of ledgers) {
      totalDue += l.totalDue;
      totalOverdue += l.overdueAmount;
      totalCollected += l.totalPaid;
      totalAdvance += l.advanceCredit;
      if (l.maxDelayDays > 0 || l.overdueAmount > 0.01) overdueCustomers++;
      if (l.totalDue > 0.01) ongoingCount++;
    }

    return {
      totalDue,
      totalOverdue,
      overdueCustomers,
      totalCollected,
      totalAdvance,
      ongoingCount,
    };
  }, [ledgers]);

  // Customer selector options (includes registered customers + any historical invoice/payment names)
  const customerSelectorOptions = useMemo(() => {
    return [...ledgers].sort((a, b) => a.customerName.localeCompare(b.customerName));
  }, [ledgers]);

  const selectedFormLedger = useMemo(
    () => ledgers.find((l) => l.customerKey === formCustomerKey) || null,
    [ledgers, formCustomerKey]
  );

  const selectedBreakdownLedger = useMemo(
    () => (selectedCustomerKey ? ledgers.find((l) => l.customerKey === selectedCustomerKey) || null : null),
    [ledgers, selectedCustomerKey]
  );

  // Filtered & Sorted Customer Cycles
  const filteredLedgers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();

    const filtered = ledgers.filter((l) => {
      // Only hide customers with zero activity unless searched or All explicitly includes registered?
      // Actually showing customers with invoices/payments or matching search keeps the ledger clean;
      // If user wants to see open/pending cycles, they can filter cleanly. Show customers with any invoices/payments OR matching search.
      const hasActivity = l.totalInvoicesCount > 0 || l.totalPaid > 0;
      if (!q && cycleFilter === 'All' && !hasActivity) {
        return false;
      }

      if (q) {
        const matchName = l.customerName.toLowerCase().includes(q);
        const matchGstin = (l.gstin || '').toLowerCase().includes(q);
        if (!matchName && !matchGstin) return false;
      }

      if (cycleFilter === 'Open') {
        if (l.totalDue <= 0.01) return false;
      } else if (cycleFilter !== 'All' && l.cycleStatus !== cycleFilter) {
        return false;
      }

      if (custDateFrom || custDateTo) {
        const refDate = l.nextDueDate || l.latestPaymentDate;
        if (!refDate) return false;
        if (custDateFrom && refDate < custDateFrom) return false;
        if (custDateTo && refDate > custDateTo) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      let cmp = 0;
      if (custSortField === 'dueDate') {
        // Put items with a nextDueDate before settled ones when ascending
        if (!a.nextDueDate && !b.nextDueDate) cmp = a.customerName.localeCompare(b.customerName);
        else if (!a.nextDueDate) cmp = 1;
        else if (!b.nextDueDate) cmp = -1;
        else cmp = a.nextDueDate.localeCompare(b.nextDueDate);
        return custSortDir === 'asc' ? cmp : -cmp;
      }
      if (custSortField === 'dueAmount') {
        cmp = a.totalDue - b.totalDue;
      } else if (custSortField === 'delayDays') {
        cmp = a.maxDelayDays - b.maxDelayDays;
      } else if (custSortField === 'totalPaid') {
        cmp = a.totalPaid - b.totalPaid;
      } else {
        cmp = a.customerName.localeCompare(b.customerName);
      }
      return custSortDir === 'asc' ? cmp : -cmp;
    });
  }, [ledgers, custSearch, cycleFilter, custDateFrom, custDateTo, custSortField, custSortDir]);

  // Filtered & Sorted Payments List
  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    const filtered = payments.filter((p) => {
      if (q) {
        const matchCust = (p.customerName || '').toLowerCase().includes(q);
        const matchMode = (p.paymentMode || '').toLowerCase().includes(q);
        const matchNotes = (p.notes || '').toLowerCase().includes(q);
        const matchIds = (p.proofIds || []).some(
          (id) =>
            (id.label || '').toLowerCase().includes(q) ||
            (id.number || '').toLowerCase().includes(q)
        );
        if (!matchCust && !matchMode && !matchNotes && !matchIds) return false;
      }

      if (payDateFrom && p.paymentDate < payDateFrom) return false;
      if (payDateTo && p.paymentDate > payDateTo) return false;

      return true;
    });

    return filtered.sort((a, b) => {
      let cmp = 0;
      if (paySortField === 'date') {
        cmp = (a.paymentDate || '').localeCompare(b.paymentDate || '');
        if (cmp === 0) cmp = (a.createdAt || '').localeCompare(b.createdAt || '');
      } else if (paySortField === 'amount') {
        cmp = (Number(a.amount) || 0) - (Number(b.amount) || 0);
      } else {
        cmp = (a.customerName || '').localeCompare(b.customerName || '');
      }
      return paySortDir === 'asc' ? cmp : -cmp;
    });
  }, [payments, paySearch, payDateFrom, payDateTo, paySortField, paySortDir]);

  // Open Record Payment Modal
  const openRecordPaymentModal = (prefillCustomerKey?: string, paymentToEdit?: CustomerPayment) => {
    setPaymentFormError('');
    if (paymentToEdit) {
      setEditingPayment(paymentToEdit);
      const matched = ledgers.find(
        (l) =>
          (paymentToEdit.customerId && l.customerId === paymentToEdit.customerId) ||
          l.customerName.toLowerCase() === paymentToEdit.customerName.toLowerCase()
      );
      setFormCustomerKey(matched?.customerKey || '');
      setFormAmount(String(paymentToEdit.amount));
      setFormPaymentDate(paymentToEdit.paymentDate || getLocalTodayYMD());
      setFormPaymentMode(paymentToEdit.paymentMode || 'Net Banking');
      setFormNotes(paymentToEdit.notes || '');
      setFormProofIds(
        paymentToEdit.proofIds && paymentToEdit.proofIds.length > 0
          ? paymentToEdit.proofIds.map((pid) => ({ ...pid }))
          : [{ label: '', number: '' }]
      );
      if (paymentToEdit.file_data) {
        setFormAttachedFile({
          data: paymentToEdit.file_data,
          name: paymentToEdit.file_name || 'proof_document',
          type: paymentToEdit.file_type || 'application/pdf',
        });
      } else if (paymentToEdit.file_name) {
        setFormAttachedFile({
          data: '',
          name: paymentToEdit.file_name,
          type: paymentToEdit.file_type || 'application/pdf',
        });
        loadCustomerPaymentFile(paymentToEdit.id, companyId).then((file) => {
          if (file?.file_data) {
            setFormAttachedFile({
              data: file.file_data,
              name: file.file_name || paymentToEdit.file_name || 'proof_document',
              type: file.file_type || paymentToEdit.file_type || 'application/pdf',
            });
          }
        });
      } else {
        setFormAttachedFile(null);
      }
    } else {
      setEditingPayment(null);
      setFormCustomerKey(prefillCustomerKey || '');
      setFormAmount('');
      setFormPaymentDate(getLocalTodayYMD());
      setFormPaymentMode('Net Banking');
      setFormNotes('');
      setFormProofIds([{ label: '', number: '' }]);
      setFormAttachedFile(null);
    }
    setIsPaymentModalOpen(true);
  };

  const handleAddProofIdRow = () => {
    setFormProofIds((prev) => [...prev, { label: '', number: '' }]);
  };

  const handleRemoveProofIdRow = (idx: number) => {
    setFormProofIds((prev) => (prev.length === 1 ? [{ label: '', number: '' }] : prev.filter((_, i) => i !== idx)));
  };

  const handleProofIdChange = (idx: number, field: keyof PaymentProofId, val: string) => {
    setFormProofIds((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const handleSubmitPaymentForm = async (e: FormEvent) => {
    e.preventDefault();
    setPaymentFormError('');

    const targetLedger = ledgers.find((l) => l.customerKey === formCustomerKey);
    if (!targetLedger) {
      setPaymentFormError('Please select a customer.');
      return;
    }

    const parsedAmount = Number(formAmount);
    if (!parsedAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setPaymentFormError('Please enter a valid payment amount greater than zero.');
      return;
    }

    setIsSavingPayment(true);
    try {
      const payload: CustomerPayment = {
        id: editingPayment?.id || `new-${Date.now()}`,
        companyId,
        customerId: targetLedger.customerId,
        customerName: targetLedger.customerName,
        amount: parsedAmount,
        paymentDate: formPaymentDate || getLocalTodayYMD(),
        paymentMode: formPaymentMode,
        notes: formNotes.trim() || undefined,
        proofIds: formProofIds,
        file_data: formAttachedFile?.data || undefined,
        file_name: formAttachedFile?.name || undefined,
        file_type: formAttachedFile?.type || undefined,
        createdAt: editingPayment?.createdAt,
      };
      await onSavePayment(payload);
      setIsPaymentModalOpen(false);
    } catch (err: any) {
      setPaymentFormError(err.message || 'Failed to save payment.');
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleOpenProofPreview = async (payment: CustomerPayment) => {
    setPreviewPaymentDoc(payment);
    if (payment.file_data) return;
    setIsLoadingDoc(true);
    try {
      const file = await loadCustomerPaymentFile(payment.id, companyId);
      if (file?.file_data) {
        setPreviewPaymentDoc({
          ...payment,
          file_data: file.file_data,
          file_name: file.file_name || payment.file_name,
          file_type: file.file_type || payment.file_type,
        });
      }
    } finally {
      setIsLoadingDoc(false);
    }
  };

  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvContent = [
      headers.join(','),
      ...rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportClientsCSV = () => {
    if (filteredLedgers.length === 0) {
      alert('No customer ledger rows match your filters to export.');
      return;
    }
    const headers = [
      'Customer Name',
      'GSTIN',
      'Cycle Status',
      'Total Invoiced',
      'Total Paid',
      'Balance Due',
      'Overdue Amount',
      'Max Delay (Days)',
      'Next Due Date',
      'Advance Credit',
      'Open Invoices',
      'Partial Invoices',
      'Settled Invoices',
      'Last Payment Date',
    ];
    const rows = filteredLedgers.map((l) => [
      l.customerName,
      l.gstin || '',
      l.cycleStatus,
      l.totalInvoiced.toFixed(2),
      l.totalPaid.toFixed(2),
      l.totalDue.toFixed(2),
      l.overdueAmount.toFixed(2),
      l.maxDelayDays,
      l.nextDueDate || 'Settled',
      l.advanceCredit.toFixed(2),
      l.openInvoicesCount,
      l.partialInvoicesCount,
      l.settledInvoicesCount,
      l.latestPaymentDate || '',
    ]);
    downloadCsv(`billhive_customer_ledger_${getLocalTodayYMD()}.csv`, headers, rows);
  };

  const handleExportPaymentsCSV = () => {
    if (filteredPayments.length === 0) {
      alert('No payments match your filters to export.');
      return;
    }
    const headers = [
      'Payment Date',
      'Customer Name',
      'Amount',
      'Payment Mode',
      'Proof IDs',
      'Attached Proof',
      'Notes',
    ];
    const rows = filteredPayments.map((p) => [
      p.paymentDate,
      p.customerName,
      Number(p.amount).toFixed(2),
      p.paymentMode || '',
      (p.proofIds || []).map((id) => `${id.label || 'ID'}: ${id.number}`).join(' | '),
      p.file_name || 'None',
      p.notes || '',
    ]);
    downloadCsv(`billhive_payments_list_${getLocalTodayYMD()}.csv`, headers, rows);
  };

  const applyPayQuickDate = (preset: 'thisMonth' | 'lastMonth' | 'thisFY' | 'clear') => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (preset === 'thisMonth') {
      setPayDateFrom(ymd(new Date(now.getFullYear(), now.getMonth(), 1)));
      setPayDateTo(ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    } else if (preset === 'lastMonth') {
      setPayDateFrom(ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
      setPayDateTo(ymd(new Date(now.getFullYear(), now.getMonth(), 0)));
    } else if (preset === 'thisFY') {
      const startYr = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setPayDateFrom(`${startYr}-04-01`);
      setPayDateTo(`${startYr + 1}-03-31`);
    } else {
      setPayDateFrom('');
      setPayDateTo('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase rounded-full">
              Receivables Ledger
            </span>
            {viewMode === 'deleted' && (
              <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase rounded-full">
                Recycle Bin
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            Payment Ledger & Due Tracking
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track customer balances, FIFO nearest-due invoice balancing, payment proofs, and overdue delays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && viewMode === 'customers' && (
            <button
              type="button"
              onClick={handleExportClientsCSV}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              title="Export filtered customer cycles to CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Clients CSV</span>
            </button>
          )}

          {canExport && viewMode === 'payments' && (
            <button
              type="button"
              onClick={handleExportPaymentsCSV}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              title="Export filtered payments list to CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Payments CSV</span>
            </button>
          )}

          {canUpdate && (
            <button
              type="button"
              onClick={() => openRecordPaymentModal()}
              className="px-4 py-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-extrabold rounded-xl shadow-md shadow-blue-600/20 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Record Payment</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-extrabold text-amber-600 uppercase tracking-wider">
            Total Receivable Due
          </span>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
            {formatINR(kpi.totalDue)}
          </p>
          <span className="text-[10px] text-slate-500">
            {kpi.ongoingCount} Customer{kpi.ongoingCount === 1 ? '' : 's'} with open cycles
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-extrabold text-rose-600 uppercase tracking-wider">
            Overdue / Delayed
          </span>
          <p className="text-lg sm:text-xl font-black text-rose-700 mt-1 font-mono">
            {formatINR(kpi.totalOverdue)}
          </p>
          <span className="text-[10px] text-rose-600 font-semibold">
            {kpi.overdueCustomers} Delayed Customer{kpi.overdueCustomers === 1 ? '' : 's'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider">
            Total Payments Collected
          </span>
          <p className="text-lg sm:text-xl font-black text-emerald-700 mt-1 font-mono">
            {formatINR(kpi.totalCollected)}
          </p>
          <span className="text-[10px] text-slate-500">{payments.length} Recorded Payment(s)</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-extrabold text-blue-600 uppercase tracking-wider">
            Advance / Credit Held
          </span>
          <p className="text-lg sm:text-xl font-black text-blue-700 mt-1 font-mono">
            {formatINR(kpi.totalAdvance)}
          </p>
          <span className="text-[10px] text-slate-400">Auto-applies to next invoice</span>
        </div>
      </div>

      {/* View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setViewMode('customers')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'customers'
                ? 'bg-[#3b82f6] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Customer Payment Cycles ({filteredLedgers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('payments')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'payments'
                ? 'bg-[#3b82f6] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>All Payments List ({payments.length})</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setViewMode('deleted')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'deleted'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Deleted ({deletedPayments.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* =================================================================
          VIEW 1: CUSTOMER PAYMENT CYCLES
         ================================================================= */}
      {viewMode === 'customers' && (
        <>
          {/* Filter & Sort Toolbar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Customer Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                  placeholder="Search customer name or GSTIN..."
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                />
              </div>

              {/* Cycle Status Filter */}
              <div>
                <select
                  value={cycleFilter}
                  onChange={(e) => setCycleFilter(e.target.value as CycleFilterStatus)}
                  className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="All">All Customers & Cycles</option>
                  <option value="Open">Open / Pending Cycles (Due &gt; ₹0)</option>
                  <option value="Overdue">Overdue Only (Delayed)</option>
                  <option value="Ongoing">Ongoing (Not Overdue)</option>
                  <option value="Advance Credit">Advance Credit</option>
                  <option value="Settled">Fully Settled</option>
                </select>
              </div>

              {/* Due Date Range Filter */}
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={custDateFrom}
                  onChange={(e) => setCustDateFrom(e.target.value)}
                  className="w-full text-[11px] px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
                  title="Due Date From"
                />
                <input
                  type="date"
                  value={custDateTo}
                  onChange={(e) => setCustDateTo(e.target.value)}
                  className="w-full text-[11px] px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
                  title="Due Date To"
                />
              </div>

              {/* Sort Controls */}
              <div className="flex items-center gap-1.5">
                <select
                  value={custSortField}
                  onChange={(e) => setCustSortField(e.target.value as CustomerSortField)}
                  className="flex-1 text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="dueDate">Sort: Next Due Date</option>
                  <option value="dueAmount">Sort: Balance Due Amount</option>
                  <option value="delayDays">Sort: Delay Days</option>
                  <option value="totalPaid">Sort: Total Paid</option>
                  <option value="name">Sort: Customer Name</option>
                </select>
                <button
                  type="button"
                  onClick={() => setCustSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  title={custSortDir === 'asc' ? 'Ascending' : 'Descending'}
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span className="uppercase text-[10px]">{custSortDir}</span>
                </button>
              </div>
            </div>

            {(custSearch || cycleFilter !== 'All' || custDateFrom || custDateTo) && (
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[11px] text-slate-400">
                  Showing {filteredLedgers.length} customer record(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustSearch('');
                    setCycleFilter('All');
                    setCustDateFrom('');
                    setCustDateTo('');
                  }}
                  className="text-rose-600 hover:text-rose-700 font-semibold text-[11px] cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>

          {filteredLedgers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-700">No Matching Customer Ledger Cycles</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Create invoices or record customer payments to track open payment cycles and dues here.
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
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Cycles</th>
                        <th className="py-3.5 px-4 text-right">Invoiced / Paid</th>
                        <th className="py-3.5 px-4 text-right">Balance Due / Credit</th>
                        <th className="py-3.5 px-4">Next Due &amp; Delay</th>
                        <th className="py-3.5 px-4 text-center">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLedgers.map((l) => (
                        <tr
                          key={l.customerKey}
                          className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                          onClick={() => setSelectedCustomerKey(l.customerKey)}
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">{l.customerName}</div>
                            {l.gstin && (
                              <div className="text-[10px] font-mono text-slate-500 mt-0.5">{l.gstin}</div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-slate-600">
                            <div className="font-semibold text-slate-800">
                              {l.openInvoicesCount} Open / {l.settledInvoicesCount} Settled
                            </div>
                            {l.partialInvoicesCount > 0 && (
                              <div className="text-[10px] text-amber-700 font-semibold">
                                {l.partialInvoicesCount} Partially Paid
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono">
                            <div className="text-slate-700 font-semibold">{formatINR(l.totalInvoiced)}</div>
                            <div className="text-[10px] text-emerald-700">Paid: {formatINR(l.totalPaid)}</div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono">
                            {l.totalDue > 0.01 ? (
                              <div className="font-extrabold text-slate-900 text-sm">{formatINR(l.totalDue)}</div>
                            ) : l.advanceCredit > 0.01 ? (
                              <div className="font-extrabold text-blue-700 text-sm">
                                +{formatINR(l.advanceCredit)} Credit
                              </div>
                            ) : (
                              <div className="font-bold text-emerald-700">₹ 0.00</div>
                            )}
                            {l.overdueAmount > 0.01 && (
                              <div className="text-[10px] text-rose-600 font-semibold">
                                Overdue: {formatINR(l.overdueAmount)}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {l.nextDueDate ? (
                              <div>
                                <div className="font-mono font-semibold text-slate-800">
                                  {formatDueDateLabel(l.nextDueDate)}
                                </div>
                                {l.maxDelayDays > 0 ? (
                                  <div className="text-[10px] font-bold text-rose-600">
                                    Delayed by {l.maxDelayDays} day{l.maxDelayDays === 1 ? '' : 's'}
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-slate-400">On schedule</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">No open due</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                l.cycleStatus === 'Overdue'
                                  ? 'bg-rose-100 text-rose-700'
                                  : l.cycleStatus === 'Ongoing'
                                  ? 'bg-amber-100 text-amber-800'
                                  : l.cycleStatus === 'Advance Credit'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {l.cycleStatus}
                            </span>
                          </td>

                          <td
                            className="py-3.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedCustomerKey(l.customerKey)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer"
                              >
                                Details
                              </button>
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => openRecordPaymentModal(l.customerKey)}
                                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold rounded-lg cursor-pointer"
                                >
                                  + Pay
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {filteredLedgers.map((l) => (
                  <div
                    key={l.customerKey}
                    onClick={() => setSelectedCustomerKey(l.customerKey)}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">{l.customerName}</h3>
                        {l.gstin && <p className="text-[10px] font-mono text-slate-500">{l.gstin}</p>}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          l.cycleStatus === 'Overdue'
                            ? 'bg-rose-100 text-rose-700'
                            : l.cycleStatus === 'Ongoing'
                            ? 'bg-amber-100 text-amber-800'
                            : l.cycleStatus === 'Advance Credit'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {l.cycleStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Next Due</span>
                        <span className="font-mono font-bold text-slate-800">
                          {l.nextDueDate ? formatDueDateLabel(l.nextDueDate) : 'No open due'}
                        </span>
                        {l.maxDelayDays > 0 && (
                          <span className="text-[10px] text-rose-600 font-bold block">
                            Delayed {l.maxDelayDays}d
                          </span>
                        )}
                      </div>
                      <div className="text-right font-mono">
                        <span className="text-[10px] text-slate-400 block font-sans">Balance Due</span>
                        <span className="font-extrabold text-slate-900 text-sm">
                          {l.advanceCredit > 0.01 ? `+${formatINR(l.advanceCredit)} Credit` : formatINR(l.totalDue)}
                        </span>
                        <span className="text-[10px] text-emerald-700 block">
                          Paid: {formatINR(l.totalPaid)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs" onClick={(e) => e.stopPropagation()}>
                      <span className="text-[11px] text-slate-500">
                        {l.openInvoicesCount} open • {l.settledInvoicesCount} settled
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerKey(l.customerKey)}
                          className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-semibold"
                        >
                          Breakdown
                        </button>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openRecordPaymentModal(l.customerKey)}
                            className="px-2.5 py-1 bg-blue-600 text-white rounded-lg font-bold"
                          >
                            + Pay
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* =================================================================
          VIEW 2: ALL PAYMENTS LIST
         ================================================================= */}
      {viewMode === 'payments' && (
        <>
          {/* Filter & Sort Toolbar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={paySearch}
                  onChange={(e) => setPaySearch(e.target.value)}
                  placeholder="Search customer, proof ID, mode..."
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white"
                />
              </div>

              {/* Date From */}
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="date"
                  value={payDateFrom}
                  onChange={(e) => setPayDateFrom(e.target.value)}
                  className="w-full text-xs pl-8 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  title="From Payment Date"
                />
              </div>

              {/* Date To */}
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="date"
                  value={payDateTo}
                  onChange={(e) => setPayDateTo(e.target.value)}
                  className="w-full text-xs pl-8 pr-2 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  title="To Payment Date"
                />
              </div>

              {/* Sort */}
              <div className="flex items-center gap-1.5">
                <select
                  value={paySortField}
                  onChange={(e) => setPaySortField(e.target.value as PaymentSortField)}
                  className="flex-1 text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="date">Sort: Payment Date</option>
                  <option value="amount">Sort: Amount</option>
                  <option value="name">Sort: Customer Name</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPaySortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  title={paySortDir === 'asc' ? 'Ascending' : 'Descending'}
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span className="uppercase text-[10px]">{paySortDir}</span>
                </button>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                Presets:
              </span>
              <button
                type="button"
                onClick={() => applyPayQuickDate('thisMonth')}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => applyPayQuickDate('lastMonth')}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                Last Month
              </button>
              <button
                type="button"
                onClick={() => applyPayQuickDate('thisFY')}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                Financial Year
              </button>
              {(paySearch || payDateFrom || payDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setPaySearch('');
                    applyPayQuickDate('clear');
                  }}
                  className="px-2.5 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                <IndianRupee className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-700">No Payments Found</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {payments.length === 0
                  ? 'Record your first customer payment to begin FIFO due balancing.'
                  : 'No payments match your search or date range filters.'}
              </p>
              {canUpdate && payments.length === 0 && (
                <button
                  type="button"
                  onClick={() => openRecordPaymentModal()}
                  className="px-4 py-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  + Record First Payment
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                        <th className="py-3.5 px-4">Payment Date</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4 text-right">Amount Received</th>
                        <th className="py-3.5 px-4">Mode &amp; Proof IDs</th>
                        <th className="py-3.5 px-4 text-center">Document</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-slate-700 font-semibold">
                            {formatDueDateLabel(p.paymentDate)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">{p.customerName}</div>
                            {p.notes && <div className="text-[11px] text-slate-400 truncate max-w-xs">{p.notes}</div>}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-extrabold text-emerald-700 text-sm">
                            {formatINR(p.amount)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap gap-1">
                              {p.paymentMode && (
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-bold">
                                  {p.paymentMode}
                                </span>
                              )}
                              {(p.proofIds || []).map((pid, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-mono"
                                >
                                  {pid.label ? `${pid.label}: ` : ''}{pid.number}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {(p.file_data || p.file_name) ? (
                              <button
                                type="button"
                                onClick={() => handleOpenProofPreview(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-blue-600" />
                                <span className="text-[10px]">View Proof</span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-300 italic">None</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => openRecordPaymentModal(undefined, p)}
                                  className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Edit Payment"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => onDeletePayment(p.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                  title="Delete Payment"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {filteredPayments.map((p) => (
                  <div key={p.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">{p.customerName}</h3>
                        <p className="text-[11px] font-mono text-slate-500">
                          {formatDueDateLabel(p.paymentDate)}
                        </p>
                      </div>
                      <span className="font-mono font-extrabold text-emerald-700 text-sm">
                        {formatINR(p.amount)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {p.paymentMode && (
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px] font-bold">
                          {p.paymentMode}
                        </span>
                      )}
                      {(p.proofIds || []).map((pid, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-mono"
                        >
                          {pid.label ? `${pid.label}: ` : ''}{pid.number}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                      <div>
                        {(p.file_data || p.file_name) && (
                          <button
                            type="button"
                            onClick={() => handleOpenProofPreview(p)}
                            className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-semibold flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-600" />
                            <span>View Proof</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openRecordPaymentModal(undefined, p)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeletePayment(p.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* =================================================================
          VIEW 3: ADMIN RECYCLE BIN FOR DELETED PAYMENTS
         ================================================================= */}
      {viewMode === 'deleted' && isAdmin && (
        <div className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-rose-50/70 border-b border-rose-200 flex items-center justify-between">
            <span className="font-bold text-xs sm:text-sm text-rose-900">
              Deleted Payments Recycle Bin ({deletedPayments.length})
            </span>
          </div>
          {deletedPayments.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No deleted customer payments.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {deletedPayments.map((p) => (
                <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{p.customerName}</div>
                    <div className="text-slate-500 font-mono">
                      {formatINR(p.amount)} • Paid {formatDueDateLabel(p.paymentDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRestorePayment?.(p.id)}
                      className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => onPermanentDeletePayment?.(p.id)}
                      className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          MODAL 1: RECORD / EDIT PAYMENT DIALOG
         ================================================================= */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#3b82f6]" />
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900">
                  {editingPayment ? 'Edit Recorded Payment' : 'Record Customer Payment'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPaymentForm} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {paymentFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>{paymentFormError}</span>
                </div>
              )}

              {/* Select Customer */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Select Customer <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={formCustomerKey}
                  onChange={(e) => setFormCustomerKey(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">-- Choose a Customer --</option>
                  {customerSelectorOptions.map((c) => (
                    <option key={c.customerKey} value={c.customerKey}>
                      {c.customerName}
                      {c.totalDue > 0.01 ? ` (Due: ${formatINR(c.totalDue)})` : c.advanceCredit > 0.01 ? ` (Credit: +${formatINR(c.advanceCredit)})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selected Customer Nearest Due Summary */}
              {selectedFormLedger && (
                <div className="p-3 bg-blue-50/60 border border-blue-200/80 rounded-xl space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold text-blue-700 uppercase block">
                        Current Open Balance
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm">
                        {formatINR(selectedFormLedger.totalDue)}
                      </span>
                    </div>
                    {selectedFormLedger.totalDue > 0.01 && (
                      <div className="flex items-center gap-1.5">
                        {selectedFormLedger.invoiceAllocations.find((a) => a.remainingDue > 0.01) && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextInv = selectedFormLedger.invoiceAllocations.find(
                                (a) => a.remainingDue > 0.01
                              );
                              if (nextInv) setFormAmount(String(nextInv.remainingDue));
                            }}
                            className="px-2 py-1 bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg text-[10px] font-bold cursor-pointer"
                          >
                            Fill Next Due
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setFormAmount(String(selectedFormLedger.totalDue))}
                          className="px-2 py-1 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-[10px] font-bold cursor-pointer"
                        >
                          Fill Full Due
                        </button>
                      </div>
                    )}
                  </div>
                  {selectedFormLedger.nextDueDate && (
                    <p className="text-[11px] text-slate-600">
                      Balances nearest due invoice first (Next due:{' '}
                      <span className="font-mono font-bold">
                        {formatDueDateLabel(selectedFormLedger.nextDueDate)}
                      </span>
                      {selectedFormLedger.maxDelayDays > 0 && (
                        <span className="text-rose-600 font-bold">
                          {' '}• Delayed {selectedFormLedger.maxDelayDays}d
                        </span>
                      )}
                      ).
                    </p>
                  )}
                </div>
              )}

              {/* Amount & Payment Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={formPaymentDate}
                    onChange={(e) => setFormPaymentDate(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Payment Mode & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Payment Mode <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    value={formPaymentMode}
                    onChange={(e) => setFormPaymentMode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-800"
                  >
                    <option value="Net Banking">Net Banking / NEFT / RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Notes <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Remarks or narration..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              {/* Optional Proof Section: Multiple ID Name + Number + Document Attachment */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Proof Details (Optional)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddProofIdRow}
                    className="px-2.5 py-1 bg-white border border-slate-200 hover:border-blue-400 text-blue-700 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add ID
                  </button>
                </div>

                {/* Multiple ID Name + Number rows */}
                <div className="space-y-2">
                  {formProofIds.map((pid, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={pid.label}
                        onChange={(e) => handleProofIdChange(idx, 'label', e.target.value)}
                        placeholder="ID Name (e.g. UTR, Cheque No)"
                        className="col-span-5 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                      <input
                        type="text"
                        value={pid.number}
                        onChange={(e) => handleProofIdChange(idx, 'number', e.target.value)}
                        placeholder="Reference / ID Number"
                        className="col-span-6 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveProofIdRow(idx)}
                        className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600 rounded-lg flex items-center justify-center cursor-pointer"
                        title="Remove ID row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Document Attachment */}
                <div className="pt-2 border-t border-slate-200">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Attach Proof Document (PDF / Image)
                  </label>
                  {formAttachedFile ? (
                    <div className="flex items-center justify-between p-2.5 bg-white border border-slate-300 rounded-xl">
                      <div className="flex items-center gap-2 truncate mr-2">
                        <FileText className="w-4 h-4 text-blue-600 flex-shrink-0" />
                        <span className="font-semibold text-slate-800 truncate">{formAttachedFile.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {formAttachedFile.data && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPaymentDoc({
                                id: 'preview',
                                customerName: 'Proof Preview',
                                amount: Number(formAmount) || 0,
                                paymentDate: formPaymentDate,
                                proofIds: [],
                                file_data: formAttachedFile.data,
                                file_name: formAttachedFile.name,
                                file_type: formAttachedFile.type,
                              })
                            }
                            className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                            title="Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <label className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer" title="Replace">
                          <Upload className="w-4 h-4" />
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              const { dataUri, mimeType } = await prepareUploadDataUri(f);
                              setFormAttachedFile({ data: dataUri, name: f.name, type: mimeType });
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setFormAttachedFile(null)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 p-3 bg-white border border-dashed border-slate-300 hover:border-blue-500 rounded-xl font-semibold text-slate-600 hover:text-blue-700 cursor-pointer transition-colors">
                      <Upload className="w-4 h-4" />
                      <span>Upload Receipt / Advice PDF or Image</span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const { dataUri, mimeType } = await prepareUploadDataUri(f);
                          setFormAttachedFile({ data: dataUri, name: f.name, type: mimeType });
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPayment}
                  className="px-5 py-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white font-extrabold rounded-xl shadow-md shadow-blue-600/20 disabled:opacity-60 cursor-pointer"
                >
                  {isSavingPayment
                    ? 'Saving...'
                    : editingPayment
                    ? 'Update Payment'
                    : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================
          MODAL 2: CUSTOMER INVOICE & PAYMENT CYCLE BREAKDOWN
         ================================================================= */}
      {selectedBreakdownLedger && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 bg-blue-100 text-blue-800 rounded">
                  Customer Cycle Breakdown
                </span>
                <h3 className="font-extrabold text-base text-slate-900 mt-1">
                  {selectedBreakdownLedger.customerName}
                </h3>
                {selectedBreakdownLedger.gstin && (
                  <p className="text-[11px] font-mono text-slate-500">
                    GSTIN: {selectedBreakdownLedger.gstin}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() => openRecordPaymentModal(selectedBreakdownLedger.customerKey)}
                    className="px-3 py-1.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Record Payment
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedCustomerKey(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Invoiced</span>
                  <span className="font-mono font-extrabold text-slate-900 text-sm">
                    {formatINR(selectedBreakdownLedger.totalInvoiced)}
                  </span>
                </div>
                <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 uppercase font-bold block">Total Paid</span>
                  <span className="font-mono font-extrabold text-emerald-800 text-sm">
                    {formatINR(selectedBreakdownLedger.totalPaid)}
                  </span>
                </div>
                <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200">
                  <span className="text-[10px] text-amber-700 uppercase font-bold block">Balance Due</span>
                  <span className="font-mono font-extrabold text-amber-900 text-sm">
                    {formatINR(selectedBreakdownLedger.totalDue)}
                  </span>
                </div>
                <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200">
                  <span className="text-[10px] text-blue-700 uppercase font-bold block">
                    {selectedBreakdownLedger.advanceCredit > 0.01 ? 'Advance Credit' : 'Max Delay'}
                  </span>
                  <span className="font-mono font-extrabold text-blue-900 text-sm">
                    {selectedBreakdownLedger.advanceCredit > 0.01
                      ? formatINR(selectedBreakdownLedger.advanceCredit)
                      : `${selectedBreakdownLedger.maxDelayDays} day(s)`}
                  </span>
                </div>
              </div>

              {/* Invoice Allocation Table (Nearest Due FIFO) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-700 uppercase text-[11px] tracking-wider">
                    Invoices (Balanced Nearest Due Date First)
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    Cancelled/deleted invoices excluded
                  </span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Invoice #</th>
                        <th className="py-2.5 px-3">Inv Date</th>
                        <th className="py-2.5 px-3">Due Date</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                        <th className="py-2.5 px-3 text-right">Allocated</th>
                        <th className="py-2.5 px-3 text-right">Remaining</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedBreakdownLedger.invoiceAllocations.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            No active invoices for this customer.
                          </td>
                        </tr>
                      ) : (
                        selectedBreakdownLedger.invoiceAllocations.map((alloc) => (
                          <tr key={alloc.invoice.id} className="hover:bg-slate-50/50">
                            <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                              {alloc.invoice.invoiceNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-500">{alloc.invoice.date}</td>
                            <td className="py-2.5 px-3 font-mono">
                              <span className={alloc.isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                                {formatDueDateLabel(alloc.effectiveDueDate)}
                              </span>
                              {alloc.usesDefaultDueDate && (
                                <span className="ml-1 text-[9px] text-slate-400">(3m def)</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatINR(alloc.totalAmount)}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-semibold">
                              {formatINR(alloc.allocatedAmount)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                              {formatINR(alloc.remainingDue)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {alloc.effectiveStatus === 'Paid' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                  <CheckCircle2 className="w-3 h-3" /> Paid
                                </span>
                              ) : alloc.isOverdue ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                                  <Clock className="w-3 h-3" /> Delayed {alloc.delayDays}d
                                  {alloc.isPartiallyPaid ? ' (Partial)' : ''}
                                </span>
                              ) : alloc.isPartiallyPaid ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                  Partial Pending
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                                  Pending
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Customer Payments History */}
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-700 uppercase text-[11px] tracking-wider">
                  Recorded Payments ({selectedBreakdownLedger.payments.length})
                </h4>
                {selectedBreakdownLedger.payments.length === 0 ? (
                  <p className="text-slate-400 italic py-3">No payments recorded yet for this customer.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedBreakdownLedger.payments.map((p) => (
                      <div
                        key={p.id}
                        className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold text-emerald-700 text-sm">
                              {formatINR(p.amount)}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500">
                              • {formatDueDateLabel(p.paymentDate)}
                            </span>
                            {p.paymentMode && (
                              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-bold text-slate-600">
                                {p.paymentMode}
                              </span>
                            )}
                          </div>
                          {(p.proofIds || []).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {p.proofIds.map((pid, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-mono"
                                >
                                  {pid.label ? `${pid.label}: ` : ''}{pid.number}
                                </span>
                              ))}
                            </div>
                          )}
                          {p.notes && <p className="text-[11px] text-slate-500 mt-1">{p.notes}</p>}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {(p.file_data || p.file_name) && (
                            <button
                              type="button"
                              onClick={() => handleOpenProofPreview(p)}
                              className="px-2.5 py-1 bg-white border border-slate-200 text-blue-700 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> Proof
                            </button>
                          )}
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openRecordPaymentModal(selectedBreakdownLedger.customerKey, p)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg cursor-pointer"
                              title="Edit"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeletePayment(p.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          MODAL 3: PROOF DOCUMENT VIEWER
         ================================================================= */}
      {previewPaymentDoc && (previewPaymentDoc.file_data || previewPaymentDoc.file_name) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <span className="font-bold text-sm text-slate-800 truncate">
                  {previewPaymentDoc.file_name || 'Payment Proof'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {previewPaymentDoc.file_data && (
                  <a
                    href={previewPaymentDoc.file_data}
                    download={previewPaymentDoc.file_name || 'payment_proof'}
                    className="px-3 py-1 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700"
                  >
                    Download
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewPaymentDoc(null)}
                  className="p-1 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center">
              {isLoadingDoc ? (
                <div className="text-center space-y-2">
                  <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">Loading proof document...</p>
                </div>
              ) : !previewPaymentDoc.file_data ? (
                <p className="text-xs text-slate-500">Proof file could not be loaded.</p>
              ) : previewPaymentDoc.file_type === 'application/pdf' ? (
                <iframe
                  src={previewPaymentDoc.file_data}
                  className="w-full h-full rounded-xl border border-slate-300 bg-white"
                  title="Payment Proof Document"
                />
              ) : (
                <img
                  src={previewPaymentDoc.file_data}
                  alt={previewPaymentDoc.file_name || 'Proof'}
                  className="max-w-full max-h-full object-contain rounded-xl shadow-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

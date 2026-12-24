import { useMemo, useState, type FormEvent } from 'react';
import {
  AppUser,
  Customer,
  CustomerPayment,
  Invoice,
  PaymentProofId,
  SoftDeleteMeta,
  UserAccesses,
} from '../types';
import {
  canUserDelete,
  canUserExport,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import {
  computeAllCustomerLedgers,
  getLocalTodayYMD,
  loadCustomerPaymentFile,
} from '../utils/ledgerHelper';
import { prepareUploadDataUri } from '../utils/fileHelper';
import { formatDueDateLabel } from './DueDatePicker';
import { DocumentViewerModal } from './DocumentViewerModal';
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

export interface NormalizedLedgerPayment {
  id: string;
  companyId?: string;
  entityId?: string;
  entityName: string;
  entityGstin?: string;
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

export interface NormalizedLedgerDocAllocation {
  docId: string;
  docNumber: string;
  docDate: string;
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

export interface NormalizedLedgerEntitySummary {
  entityKey: string;
  entityId?: string;
  entityName: string;
  gstin: string;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  advanceCredit: number;
  overdueAmount: number;
  maxDelayDays: number;
  openDocsCount: number;
  partialDocsCount: number;
  settledDocsCount: number;
  totalDocsCount: number;
  nextDueDate: string;
  earliestPendingDate: string;
  latestPaymentDate: string;
  cycleStatus: 'Overdue' | 'Ongoing' | 'Advance Credit' | 'Settled';
  docAllocations: NormalizedLedgerDocAllocation[];
  payments: NormalizedLedgerPayment[];
}

export interface EntityLedgerCopy {
  accent: 'blue' | 'emerald' | 'indigo' | 'amber';
  permissionModule: keyof UserAccesses;
  headerBadge: string;
  headerTitle: string;
  headerSubtitle: string;
  entitySingular: string;
  entityPlural: string;
  docSingular: string;
  docPlural: string;
  docNumberHeader: string;
  docDateHeader: string;
  kpiDueLabel: string;
  kpiPaidLabel: string;
  kpiAdvanceHint: string;
  exportEntitiesLabel: string;
  exportPaymentsLabel: string;
  clientsCsvPrefix: string;
  paymentsCsvPrefix: string;
  billedPaidHeader: string;
  totalBilledLabel: string;
  amountColumnHeader: string;
  excludedDocsNote: string;
  emptyEntitiesHint: string;
  emptyPaymentsHint: string;
}

export interface EntityLedgerProps {
  entities: NormalizedLedgerEntitySummary[];
  payments: NormalizedLedgerPayment[];
  deletedPayments?: NormalizedLedgerPayment[];
  currentUser?: AppUser | null;
  companyId?: string;
  copy: EntityLedgerCopy;
  onLoadPaymentFile: (
    paymentId: string,
    companyId?: string
  ) => Promise<{ file_data: string; file_name?: string; file_type?: string } | null>;
  onSavePayment: (payment: NormalizedLedgerPayment, targetEntity: NormalizedLedgerEntitySummary) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onRestorePayment?: (id: string) => Promise<void>;
  onPermanentDeletePayment?: (id: string) => Promise<void>;
}

type LedgerViewMode = 'entities' | 'payments' | 'deleted';
type EntitySortField = 'dueDate' | 'dueAmount' | 'delayDays' | 'totalPaid' | 'name';
type PaymentSortField = 'date' | 'amount' | 'name';
type CycleFilterStatus = 'All' | 'Open' | 'Overdue' | 'Ongoing' | 'Settled' | 'Advance Credit';

const formatINR = (val: number) =>
  `₹ ${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const THEME_CLASSES = {
  blue: {
    badge: 'bg-blue-100 text-blue-800',
    primaryBtn: 'bg-[#3b82f6] hover:bg-[#2563eb] text-white shadow-md shadow-blue-600/20',
    tabActive: 'bg-[#3b82f6] text-white shadow-xs',
    advanceLabel: 'text-blue-600',
    advanceValue: 'text-blue-700',
    focusInput: 'focus:ring-blue-500/20 focus:border-blue-500',
    focusRing: 'focus:ring-blue-500/20',
    payActionBtn: 'bg-blue-50 hover:bg-blue-100 text-blue-700',
    mobilePayBtn: 'bg-blue-600 text-white',
    proofChip: 'bg-blue-50 text-blue-700 border border-blue-200',
    proofEyeHover: 'hover:bg-blue-50 hover:text-blue-700',
    proofEyeIcon: 'text-blue-600',
    editIconHover: 'hover:text-blue-600 hover:bg-blue-50',
    modalIcon: 'text-[#3b82f6]',
    summaryBox: 'bg-blue-50/60 border border-blue-200/80',
    summaryLabel: 'text-blue-700',
    fillNextBtn: 'bg-white border border-blue-200 text-blue-700 hover:bg-blue-100',
    fillFullBtn: 'bg-blue-600 text-white hover:bg-blue-700',
    addIdBtn: 'hover:border-blue-400 text-blue-700',
    uploadHover: 'hover:border-blue-500 hover:text-blue-700',
    docNumText: 'text-blue-600',
    breakdownBadge: 'bg-blue-100 text-blue-800',
    creditCardBox: 'bg-blue-50/70 border border-blue-200',
    creditCardLabel: 'text-blue-700',
    creditCardValue: 'text-blue-900',
  },
  emerald: {
    badge: 'bg-emerald-100 text-emerald-800',
    primaryBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20',
    tabActive: 'bg-emerald-600 text-white shadow-xs',
    advanceLabel: 'text-teal-600',
    advanceValue: 'text-teal-700',
    focusInput: 'focus:ring-emerald-500/20 focus:border-emerald-500',
    focusRing: 'focus:ring-emerald-500/20',
    payActionBtn: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700',
    mobilePayBtn: 'bg-emerald-600 text-white',
    proofChip: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    proofEyeHover: 'hover:bg-emerald-50 hover:text-emerald-700',
    proofEyeIcon: 'text-emerald-600',
    editIconHover: 'hover:text-emerald-600 hover:bg-emerald-50',
    modalIcon: 'text-emerald-600',
    summaryBox: 'bg-emerald-50/60 border border-emerald-200/80',
    summaryLabel: 'text-emerald-700',
    fillNextBtn: 'bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100',
    fillFullBtn: 'bg-emerald-600 text-white hover:bg-emerald-700',
    addIdBtn: 'hover:border-emerald-400 text-emerald-700',
    uploadHover: 'hover:border-emerald-500 hover:text-emerald-700',
    docNumText: 'text-emerald-700',
    breakdownBadge: 'bg-emerald-100 text-emerald-800',
    creditCardBox: 'bg-teal-50/70 border border-teal-200',
    creditCardLabel: 'text-teal-700',
    creditCardValue: 'text-teal-900',
  },
  indigo: {
    badge: 'bg-indigo-100 text-indigo-800',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20',
    tabActive: 'bg-indigo-600 text-white shadow-xs',
    advanceLabel: 'text-indigo-600',
    advanceValue: 'text-indigo-700',
    focusInput: 'focus:ring-indigo-500/20 focus:border-indigo-500',
    focusRing: 'focus:ring-indigo-500/20',
    payActionBtn: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700',
    mobilePayBtn: 'bg-indigo-600 text-white',
    proofChip: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
    proofEyeHover: 'hover:bg-indigo-50 hover:text-indigo-700',
    proofEyeIcon: 'text-indigo-600',
    editIconHover: 'hover:text-indigo-600 hover:bg-indigo-50',
    modalIcon: 'text-indigo-600',
    summaryBox: 'bg-indigo-50/60 border border-indigo-200/80',
    summaryLabel: 'text-indigo-700',
    fillNextBtn: 'bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-100',
    fillFullBtn: 'bg-indigo-600 text-white hover:bg-indigo-700',
    addIdBtn: 'hover:border-indigo-400 text-indigo-700',
    uploadHover: 'hover:border-indigo-500 hover:text-indigo-700',
    docNumText: 'text-indigo-600',
    breakdownBadge: 'bg-indigo-100 text-indigo-800',
    creditCardBox: 'bg-indigo-50/70 border border-indigo-200',
    creditCardLabel: 'text-indigo-700',
    creditCardValue: 'text-indigo-900',
  },
  amber: {
    badge: 'bg-amber-100 text-amber-800',
    primaryBtn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-md shadow-amber-600/20',
    tabActive: 'bg-amber-600 text-white shadow-xs',
    advanceLabel: 'text-amber-600',
    advanceValue: 'text-amber-700',
    focusInput: 'focus:ring-amber-500/20 focus:border-amber-500',
    focusRing: 'focus:ring-amber-500/20',
    payActionBtn: 'bg-amber-50 hover:bg-amber-100 text-amber-700',
    mobilePayBtn: 'bg-amber-600 text-white',
    proofChip: 'bg-amber-50 text-amber-700 border border-amber-200',
    proofEyeHover: 'hover:bg-amber-50 hover:text-amber-700',
    proofEyeIcon: 'text-amber-600',
    editIconHover: 'hover:text-amber-600 hover:bg-amber-50',
    modalIcon: 'text-amber-600',
    summaryBox: 'bg-amber-50/60 border border-amber-200/80',
    summaryLabel: 'text-amber-700',
    fillNextBtn: 'bg-white border border-amber-200 text-amber-700 hover:bg-amber-100',
    fillFullBtn: 'bg-amber-600 text-white hover:bg-amber-700',
    addIdBtn: 'hover:border-amber-400 text-amber-700',
    uploadHover: 'hover:border-amber-500 hover:text-amber-700',
    docNumText: 'text-amber-700',
    breakdownBadge: 'bg-amber-100 text-amber-800',
    creditCardBox: 'bg-amber-50/70 border border-amber-200',
    creditCardLabel: 'text-amber-700',
    creditCardValue: 'text-amber-900',
  },
} as const;

export function EntityLedger({
  entities,
  payments,
  deletedPayments = [],
  currentUser = null,
  companyId,
  copy,
  onLoadPaymentFile,
  onSavePayment,
  onDeletePayment,
  onRestorePayment,
  onPermanentDeletePayment,
}: EntityLedgerProps) {
  const theme = THEME_CLASSES[copy.accent];
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, copy.permissionModule);
  const canDelete = canUserDelete(currentUser, copy.permissionModule);
  const canExport = canUserExport(currentUser, copy.permissionModule);

  const [viewMode, setViewMode] = useState<LedgerViewMode>('entities');

  // Entity Cycles Filter & Sort States
  const [entitySearch, setEntitySearch] = useState('');
  const [cycleFilter, setCycleFilter] = useState<CycleFilterStatus>('All');
  const [entityDateFrom, setEntityDateFrom] = useState('');
  const [entityDateTo, setEntityDateTo] = useState('');
  const [entitySortField, setEntitySortField] = useState<EntitySortField>('dueDate');
  const [entitySortDir, setEntitySortDir] = useState<'asc' | 'desc'>('asc');

  // Payments List Filter & Sort States
  const [paySearch, setPaySearch] = useState('');
  const [payDateFrom, setPayDateFrom] = useState('');
  const [payDateTo, setPayDateTo] = useState('');
  const [paySortField, setPaySortField] = useState<PaymentSortField>('date');
  const [paySortDir, setPaySortDir] = useState<'asc' | 'desc'>('desc');

  // Entity Breakdown Modal
  const [selectedEntityKey, setSelectedEntityKey] = useState<string | null>(null);

  // Record / Edit Payment Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<NormalizedLedgerPayment | null>(null);
  const [formEntityKey, setFormEntityKey] = useState('');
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
  const [previewPaymentDoc, setPreviewPaymentDoc] = useState<NormalizedLedgerPayment | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);

  // Global KPI Totals
  const kpi = useMemo(() => {
    let totalDue = 0;
    let totalOverdue = 0;
    let overdueEntities = 0;
    let totalPaid = 0;
    let totalAdvance = 0;
    let ongoingCount = 0;

    for (const e of entities) {
      totalDue += e.totalDue;
      totalOverdue += e.overdueAmount;
      totalPaid += e.totalPaid;
      totalAdvance += e.advanceCredit;
      if (e.maxDelayDays > 0 || e.overdueAmount > 0.01) overdueEntities++;
      if (e.totalDue > 0.01) ongoingCount++;
    }

    return {
      totalDue,
      totalOverdue,
      overdueEntities,
      totalPaid,
      totalAdvance,
      ongoingCount,
    };
  }, [entities]);

  const entitySelectorOptions = useMemo(
    () => [...entities].sort((a, b) => a.entityName.localeCompare(b.entityName)),
    [entities]
  );

  const selectedFormEntity = useMemo(
    () => entities.find((e) => e.entityKey === formEntityKey) || null,
    [entities, formEntityKey]
  );

  const selectedBreakdownEntity = useMemo(
    () => (selectedEntityKey ? entities.find((e) => e.entityKey === selectedEntityKey) || null : null),
    [entities, selectedEntityKey]
  );

  // Filtered & Sorted Entity Cycles
  const filteredEntities = useMemo(() => {
    const q = entitySearch.trim().toLowerCase();

    const filtered = entities.filter((e) => {
      const hasActivity = e.totalDocsCount > 0 || e.totalPaid > 0;
      if (!q && cycleFilter === 'All' && !hasActivity) {
        return false;
      }

      if (q) {
        const matchName = e.entityName.toLowerCase().includes(q);
        const matchGstin = (e.gstin || '').toLowerCase().includes(q);
        if (!matchName && !matchGstin) return false;
      }

      if (cycleFilter === 'Open') {
        if (e.totalDue <= 0.01) return false;
      } else if (cycleFilter !== 'All' && e.cycleStatus !== cycleFilter) {
        return false;
      }

      if (entityDateFrom || entityDateTo) {
        const refDate = e.nextDueDate || e.latestPaymentDate;
        if (!refDate) return false;
        if (entityDateFrom && refDate < entityDateFrom) return false;
        if (entityDateTo && refDate > entityDateTo) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      let cmp = 0;
      if (entitySortField === 'dueDate') {
        if (!a.nextDueDate && !b.nextDueDate) cmp = a.entityName.localeCompare(b.entityName);
        else if (!a.nextDueDate) cmp = 1;
        else if (!b.nextDueDate) cmp = -1;
        else cmp = a.nextDueDate.localeCompare(b.nextDueDate);
        return entitySortDir === 'asc' ? cmp : -cmp;
      }
      if (entitySortField === 'dueAmount') {
        cmp = a.totalDue - b.totalDue;
      } else if (entitySortField === 'delayDays') {
        cmp = a.maxDelayDays - b.maxDelayDays;
      } else if (entitySortField === 'totalPaid') {
        cmp = a.totalPaid - b.totalPaid;
      } else {
        cmp = a.entityName.localeCompare(b.entityName);
      }
      return entitySortDir === 'asc' ? cmp : -cmp;
    });
  }, [entities, entitySearch, cycleFilter, entityDateFrom, entityDateTo, entitySortField, entitySortDir]);

  // Filtered & Sorted Payments List
  const filteredPayments = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    const filtered = payments.filter((p) => {
      if (q) {
        const matchEntity = (p.entityName || '').toLowerCase().includes(q);
        const matchGstin = (p.entityGstin || '').toLowerCase().includes(q);
        const matchMode = (p.paymentMode || '').toLowerCase().includes(q);
        const matchNotes = (p.notes || '').toLowerCase().includes(q);
        const matchIds = (p.proofIds || []).some(
          (id) =>
            (id.label || '').toLowerCase().includes(q) ||
            (id.number || '').toLowerCase().includes(q)
        );
        if (!matchEntity && !matchGstin && !matchMode && !matchNotes && !matchIds) return false;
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
        cmp = (a.entityName || '').localeCompare(b.entityName || '');
      }
      return paySortDir === 'asc' ? cmp : -cmp;
    });
  }, [payments, paySearch, payDateFrom, payDateTo, paySortField, paySortDir]);

  const openRecordPaymentModal = (prefillEntityKey?: string, paymentToEdit?: NormalizedLedgerPayment) => {
    setPaymentFormError('');
    if (paymentToEdit) {
      setEditingPayment(paymentToEdit);
      const matched = entities.find(
        (e) =>
          (paymentToEdit.entityId && e.entityId === paymentToEdit.entityId) ||
          (paymentToEdit.entityGstin &&
            e.gstin &&
            e.gstin.toUpperCase() === paymentToEdit.entityGstin.toUpperCase()) ||
          e.entityName.toLowerCase() === paymentToEdit.entityName.toLowerCase()
      );
      setFormEntityKey(matched?.entityKey || '');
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
        onLoadPaymentFile(paymentToEdit.id, companyId).then((file) => {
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
      setFormEntityKey(prefillEntityKey || '');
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
    setFormProofIds((prev) =>
      prev.length === 1 ? [{ label: '', number: '' }] : prev.filter((_, i) => i !== idx)
    );
  };

  const handleProofIdChange = (idx: number, field: keyof PaymentProofId, val: string) => {
    setFormProofIds((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const handleSubmitPaymentForm = async (e: FormEvent) => {
    e.preventDefault();
    setPaymentFormError('');

    const targetEntity = entities.find((ent) => ent.entityKey === formEntityKey);
    if (!targetEntity) {
      setPaymentFormError(`Please select a ${copy.entitySingular.toLowerCase()}.`);
      return;
    }

    const parsedAmount = Number(formAmount);
    if (!parsedAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setPaymentFormError('Please enter a valid payment amount greater than zero.');
      return;
    }

    setIsSavingPayment(true);
    try {
      const payload: NormalizedLedgerPayment = {
        id: editingPayment?.id || `new-${Date.now()}`,
        companyId,
        entityId: targetEntity.entityId,
        entityName: targetEntity.entityName,
        entityGstin: targetEntity.gstin || undefined,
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
      await onSavePayment(payload, targetEntity);
      setIsPaymentModalOpen(false);
    } catch (err: any) {
      setPaymentFormError(err.message || 'Failed to save payment.');
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleOpenProofPreview = async (payment: NormalizedLedgerPayment) => {
    setPreviewPaymentDoc(payment);
    if (payment.file_data) return;
    setIsLoadingDoc(true);
    try {
      const file = await onLoadPaymentFile(payment.id, companyId);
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

  const handleExportEntitiesCSV = () => {
    if (filteredEntities.length === 0) {
      alert(`No ${copy.entitySingular.toLowerCase()} ledger rows match your filters to export.`);
      return;
    }
    const headers = [
      `${copy.entitySingular} Name`,
      'GSTIN',
      'Cycle Status',
      copy.totalBilledLabel,
      'Total Paid',
      'Balance Due',
      'Overdue Amount',
      'Max Delay (Days)',
      'Next Due Date',
      'Advance Credit',
      `Open ${copy.docPlural}`,
      `Partial ${copy.docPlural}`,
      `Settled ${copy.docPlural}`,
      'Last Payment Date',
    ];
    const rows = filteredEntities.map((e) => [
      e.entityName,
      e.gstin || '',
      e.cycleStatus,
      e.totalBilled.toFixed(2),
      e.totalPaid.toFixed(2),
      e.totalDue.toFixed(2),
      e.overdueAmount.toFixed(2),
      e.maxDelayDays,
      e.nextDueDate || 'Settled',
      e.advanceCredit.toFixed(2),
      e.openDocsCount,
      e.partialDocsCount,
      e.settledDocsCount,
      e.latestPaymentDate || '',
    ]);
    downloadCsv(`${copy.clientsCsvPrefix}${getLocalTodayYMD()}.csv`, headers, rows);
  };

  const handleExportPaymentsCSV = () => {
    if (filteredPayments.length === 0) {
      alert('No payments match your filters to export.');
      return;
    }
    const headers = [
      'Payment Date',
      `${copy.entitySingular} Name`,
      'Amount',
      'Payment Mode',
      'Proof IDs',
      'Attached Proof',
      'Notes',
    ];
    const rows = filteredPayments.map((p) => [
      p.paymentDate,
      p.entityName,
      Number(p.amount).toFixed(2),
      p.paymentMode || '',
      (p.proofIds || []).map((id) => `${id.label || 'ID'}: ${id.number}`).join(' | '),
      p.file_name || 'None',
      p.notes || '',
    ]);
    downloadCsv(`${copy.paymentsCsvPrefix}${getLocalTodayYMD()}.csv`, headers, rows);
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
            <span className={`px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-full ${theme.badge}`}>
              {copy.headerBadge}
            </span>
            {viewMode === 'deleted' && (
              <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase rounded-full">
                Recycle Bin
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            {copy.headerTitle}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{copy.headerSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && viewMode === 'entities' && (
            <button
              type="button"
              onClick={handleExportEntitiesCSV}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              title={`Export filtered ${copy.entityPlural.toLowerCase()} to CSV`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>{copy.exportEntitiesLabel}</span>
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
              <span>{copy.exportPaymentsLabel}</span>
            </button>
          )}

          {canUpdate && (
            <button
              type="button"
              onClick={() => openRecordPaymentModal()}
              className={`px-4 py-2 text-xs font-extrabold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${theme.primaryBtn}`}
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
            {copy.kpiDueLabel}
          </span>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1 font-mono">
            {formatINR(kpi.totalDue)}
          </p>
          <span className="text-[10px] text-slate-500">
            {kpi.ongoingCount} {copy.entitySingular}
            {kpi.ongoingCount === 1 ? '' : 's'} with open cycles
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
            {kpi.overdueEntities} Delayed {copy.entitySingular}
            {kpi.overdueEntities === 1 ? '' : 's'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider">
            {copy.kpiPaidLabel}
          </span>
          <p className="text-lg sm:text-xl font-black text-emerald-700 mt-1 font-mono">
            {formatINR(kpi.totalPaid)}
          </p>
          <span className="text-[10px] text-slate-500">{payments.length} Recorded Payment(s)</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className={`text-[10px] font-extrabold uppercase tracking-wider ${theme.advanceLabel}`}>
            Advance / Credit Held
          </span>
          <p className={`text-lg sm:text-xl font-black mt-1 font-mono ${theme.advanceValue}`}>
            {formatINR(kpi.totalAdvance)}
          </p>
          <span className="text-[10px] text-slate-400">{copy.kpiAdvanceHint}</span>
        </div>
      </div>

      {/* View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-white p-1 rounded-xl border border-slate-200 shadow-xs gap-1">
          <button
            type="button"
            onClick={() => setViewMode('entities')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'entities'
                ? theme.tabActive
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              {copy.entitySingular} Payment Cycles ({filteredEntities.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('payments')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'payments'
                ? theme.tabActive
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
          VIEW 1: ENTITY PAYMENT CYCLES
         ================================================================= */}
      {viewMode === 'entities' && (
        <>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Entity Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={entitySearch}
                  onChange={(e) => setEntitySearch(e.target.value)}
                  placeholder={`Search ${copy.entitySingular.toLowerCase()} name or GSTIN...`}
                  className={`w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:bg-white ${theme.focusInput}`}
                />
              </div>

              {/* Cycle Status Filter */}
              <div>
                <select
                  value={cycleFilter}
                  onChange={(e) => setCycleFilter(e.target.value as CycleFilterStatus)}
                  className={`w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 ${theme.focusRing}`}
                >
                  <option value="All">All {copy.entityPlural} &amp; Cycles</option>
                  <option value="Open">Open / Pending Cycles (Due &gt; ₹0)</option>
                  <option value="Overdue">Overdue Only (Delayed)</option>
                  <option value="Ongoing">Ongoing (Not Overdue)</option>
                  <option value="Advance Credit">Advance Credit</option>
                  <option value="Settled">Fully Settled</option>
                </select>
              </div>

              {/* Due Date Range Filter */}
              <div className="grid grid-cols-2 gap-1.5 min-w-0">
                <input
                  type="date"
                  value={entityDateFrom}
                  onChange={(e) => setEntityDateFrom(e.target.value)}
                  className="w-full min-w-0 text-[11px] px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
                  title="Due Date From"
                />
                <input
                  type="date"
                  value={entityDateTo}
                  onChange={(e) => setEntityDateTo(e.target.value)}
                  className="w-full min-w-0 text-[11px] px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
                  title="Due Date To"
                />
              </div>

              {/* Sort Controls */}
              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  value={entitySortField}
                  onChange={(e) => setEntitySortField(e.target.value as EntitySortField)}
                  className={`flex-1 min-w-0 text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 ${theme.focusRing}`}
                >
                  <option value="dueDate">Sort: Next Due Date</option>
                  <option value="dueAmount">Sort: Balance Due Amount</option>
                  <option value="delayDays">Sort: Delay Days</option>
                  <option value="totalPaid">Sort: Total Paid</option>
                  <option value="name">Sort: {copy.entitySingular} Name</option>
                </select>
                <button
                  type="button"
                  onClick={() => setEntitySortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1 flex-shrink-0 cursor-pointer"
                  title={entitySortDir === 'asc' ? 'Ascending' : 'Descending'}
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span className="uppercase text-[10px]">{entitySortDir}</span>
                </button>
              </div>
            </div>

            {(entitySearch || cycleFilter !== 'All' || entityDateFrom || entityDateTo) && (
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[11px] text-slate-400">
                  Showing {filteredEntities.length} {copy.entitySingular.toLowerCase()} record(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEntitySearch('');
                    setCycleFilter('All');
                    setEntityDateFrom('');
                    setEntityDateTo('');
                  }}
                  className="text-rose-600 hover:text-rose-700 font-semibold text-[11px] cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>

          {filteredEntities.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-700">
                No Matching {copy.entitySingular} Ledger Cycles
              </h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">{copy.emptyEntitiesHint}</p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500">
                        <th className="py-3.5 px-4">{copy.entitySingular}</th>
                        <th className="py-3.5 px-4">Cycles</th>
                        <th className="py-3.5 px-4 text-right">{copy.billedPaidHeader}</th>
                        <th className="py-3.5 px-4 text-right">Balance Due / Credit</th>
                        <th className="py-3.5 px-4">Next Due &amp; Delay</th>
                        <th className="py-3.5 px-4 text-center">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredEntities.map((e) => (
                        <tr
                          key={e.entityKey}
                          className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                          onClick={() => setSelectedEntityKey(e.entityKey)}
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">{e.entityName}</div>
                            {e.gstin && (
                              <div className="text-[10px] font-mono text-slate-500 mt-0.5">{e.gstin}</div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-slate-600">
                            <div className="font-semibold text-slate-800">
                              {e.openDocsCount} Open / {e.settledDocsCount} Settled
                            </div>
                            {e.partialDocsCount > 0 && (
                              <div className="text-[10px] text-amber-700 font-semibold">
                                {e.partialDocsCount} Partially Paid
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono">
                            <div className="text-slate-700 font-semibold">{formatINR(e.totalBilled)}</div>
                            <div className="text-[10px] text-emerald-700">Paid: {formatINR(e.totalPaid)}</div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono">
                            {e.totalDue > 0.01 ? (
                              <div className="font-extrabold text-slate-900 text-sm">{formatINR(e.totalDue)}</div>
                            ) : e.advanceCredit > 0.01 ? (
                              <div className={`font-extrabold text-sm ${theme.advanceValue}`}>
                                +{formatINR(e.advanceCredit)} Credit
                              </div>
                            ) : (
                              <div className="font-bold text-emerald-700">₹ 0.00</div>
                            )}
                            {e.overdueAmount > 0.01 && (
                              <div className="text-[10px] text-rose-600 font-semibold">
                                Overdue: {formatINR(e.overdueAmount)}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {e.nextDueDate ? (
                              <div>
                                <div className="font-mono font-semibold text-slate-800">
                                  {formatDueDateLabel(e.nextDueDate)}
                                </div>
                                {e.maxDelayDays > 0 ? (
                                  <div className="text-[10px] font-bold text-rose-600">
                                    Delayed by {e.maxDelayDays} day{e.maxDelayDays === 1 ? '' : 's'}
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
                                e.cycleStatus === 'Overdue'
                                  ? 'bg-rose-100 text-rose-700'
                                  : e.cycleStatus === 'Ongoing'
                                  ? 'bg-amber-100 text-amber-800'
                                  : e.cycleStatus === 'Advance Credit'
                                  ? theme.badge
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {e.cycleStatus}
                            </span>
                          </td>

                          <td
                            className="py-3.5 px-4 text-right whitespace-nowrap"
                            onClick={(ev) => ev.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedEntityKey(e.entityKey)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg cursor-pointer"
                              >
                                Details
                              </button>
                              {canUpdate && (
                                <button
                                  type="button"
                                  onClick={() => openRecordPaymentModal(e.entityKey)}
                                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer ${theme.payActionBtn}`}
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
                {filteredEntities.map((e) => (
                  <div
                    key={e.entityKey}
                    onClick={() => setSelectedEntityKey(e.entityKey)}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">{e.entityName}</h3>
                        {e.gstin && <p className="text-[10px] font-mono text-slate-500">{e.gstin}</p>}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          e.cycleStatus === 'Overdue'
                            ? 'bg-rose-100 text-rose-700'
                            : e.cycleStatus === 'Ongoing'
                            ? 'bg-amber-100 text-amber-800'
                            : e.cycleStatus === 'Advance Credit'
                            ? theme.badge
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {e.cycleStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Next Due</span>
                        <span className="font-mono font-bold text-slate-800">
                          {e.nextDueDate ? formatDueDateLabel(e.nextDueDate) : 'No open due'}
                        </span>
                        {e.maxDelayDays > 0 && (
                          <span className="text-[10px] text-rose-600 font-bold block">
                            Delayed {e.maxDelayDays}d
                          </span>
                        )}
                      </div>
                      <div className="text-right font-mono">
                        <span className="text-[10px] text-slate-400 block font-sans">Balance Due</span>
                        <span className="font-extrabold text-slate-900 text-sm">
                          {e.advanceCredit > 0.01 ? `+${formatINR(e.advanceCredit)} Credit` : formatINR(e.totalDue)}
                        </span>
                        <span className="text-[10px] text-emerald-700 block">
                          Paid: {formatINR(e.totalPaid)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs" onClick={(ev) => ev.stopPropagation()}>
                      <span className="text-[11px] text-slate-500">
                        {e.openDocsCount} open • {e.settledDocsCount} settled
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEntityKey(e.entityKey)}
                          className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-semibold"
                        >
                          Breakdown
                        </button>
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openRecordPaymentModal(e.entityKey)}
                            className={`px-2.5 py-1 rounded-lg font-bold ${theme.mobilePayBtn}`}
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
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={paySearch}
                  onChange={(e) => setPaySearch(e.target.value)}
                  placeholder={`Search ${copy.entitySingular.toLowerCase()}, proof ID, mode...`}
                  className={`w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:bg-white ${theme.focusInput}`}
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
              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  value={paySortField}
                  onChange={(e) => setPaySortField(e.target.value as PaymentSortField)}
                  className={`flex-1 min-w-0 text-xs px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 ${theme.focusRing}`}
                >
                  <option value="date">Sort: Payment Date</option>
                  <option value="amount">Sort: Amount</option>
                  <option value="name">Sort: {copy.entitySingular} Name</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPaySortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1 flex-shrink-0 cursor-pointer"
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
                  ? copy.emptyPaymentsHint
                  : 'No payments match your search or date range filters.'}
              </p>
              {canUpdate && payments.length === 0 && (
                <button
                  type="button"
                  onClick={() => openRecordPaymentModal()}
                  className={`px-4 py-2 text-xs font-bold rounded-xl cursor-pointer ${theme.primaryBtn}`}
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
                        <th className="py-3.5 px-4">{copy.entitySingular}</th>
                        <th className="py-3.5 px-4 text-right">{copy.amountColumnHeader}</th>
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
                            <div className="font-bold text-slate-900">{p.entityName}</div>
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
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono ${theme.proofChip}`}
                                >
                                  {pid.label ? `${pid.label}: ` : ''}
                                  {pid.number}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {p.file_data || p.file_name ? (
                              <button
                                type="button"
                                onClick={() => handleOpenProofPreview(p)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer ${theme.proofEyeHover}`}
                              >
                                <Eye className={`w-3.5 h-3.5 ${theme.proofEyeIcon}`} />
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
                                  className={`p-1.5 text-slate-500 rounded-lg cursor-pointer ${theme.editIconHover}`}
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
                        <h3 className="font-extrabold text-sm text-slate-900">{p.entityName}</h3>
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
                        <span key={idx} className={`px-2 py-0.5 rounded text-[10px] font-mono ${theme.proofChip}`}>
                          {pid.label ? `${pid.label}: ` : ''}
                          {pid.number}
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
                            <Eye className={`w-3.5 h-3.5 ${theme.proofEyeIcon}`} />
                            <span>View Proof</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openRecordPaymentModal(undefined, p)}
                            className={`p-1.5 text-slate-600 rounded-lg ${theme.editIconHover}`}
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
              Deleted {copy.entitySingular} Payments Recycle Bin ({deletedPayments.length})
            </span>
          </div>
          {deletedPayments.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No deleted {copy.entitySingular.toLowerCase()} payments.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {deletedPayments.map((p) => (
                <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{p.entityName}</div>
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
                <CreditCard className={`w-5 h-5 ${theme.modalIcon}`} />
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900">
                  {editingPayment ? 'Edit Recorded Payment' : `Record ${copy.entitySingular} Payment`}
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

              {/* Select Entity */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Select {copy.entitySingular} <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={formEntityKey}
                  onChange={(e) => setFormEntityKey(e.target.value)}
                  className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 ${theme.focusInput}`}
                >
                  <option value="">-- Choose a {copy.entitySingular} --</option>
                  {entitySelectorOptions.map((opt) => (
                    <option key={opt.entityKey} value={opt.entityKey}>
                      {opt.entityName}
                      {opt.totalDue > 0.01
                        ? ` (Due: ${formatINR(opt.totalDue)})`
                        : opt.advanceCredit > 0.01
                        ? ` (Credit: +${formatINR(opt.advanceCredit)})`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Nearest Due Summary */}
              {selectedFormEntity && (
                <div className={`p-3 rounded-xl space-y-2 ${theme.summaryBox}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className={`text-[10px] font-extrabold uppercase block ${theme.summaryLabel}`}>
                        Current Open Balance
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm">
                        {formatINR(selectedFormEntity.totalDue)}
                      </span>
                    </div>
                    {selectedFormEntity.totalDue > 0.01 && (
                      <div className="flex items-center gap-1.5">
                        {selectedFormEntity.docAllocations.find((a) => a.remainingDue > 0.01) && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextDoc = selectedFormEntity.docAllocations.find(
                                (a) => a.remainingDue > 0.01
                              );
                              if (nextDoc) setFormAmount(String(nextDoc.remainingDue));
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${theme.fillNextBtn}`}
                          >
                            Fill Next Due
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setFormAmount(String(selectedFormEntity.totalDue))}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${theme.fillFullBtn}`}
                        >
                          Fill Full Due
                        </button>
                      </div>
                    )}
                  </div>
                  {selectedFormEntity.nextDueDate && (
                    <p className="text-[11px] text-slate-600">
                      Balances nearest due {copy.docSingular.toLowerCase()} first (Next due:{' '}
                      <span className="font-mono font-bold">
                        {formatDueDateLabel(selectedFormEntity.nextDueDate)}
                      </span>
                      {selectedFormEntity.maxDelayDays > 0 && (
                        <span className="text-rose-600 font-bold">
                          {' '}
                          • Delayed {selectedFormEntity.maxDelayDays}d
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
                    className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:bg-white ${theme.focusInput}`}
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={formPaymentDate}
                    onChange={(e) => setFormPaymentDate(e.target.value)}
                    className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:ring-2 focus:bg-white ${theme.focusInput}`}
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

              {/* Optional Proof Section */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Proof Details (Optional)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddProofIdRow}
                    className={`px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${theme.addIdBtn}`}
                  >
                    <Plus className="w-3 h-3" /> Add ID
                  </button>
                </div>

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

                <div className="pt-2 border-t border-slate-200">
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Attach Proof Document (PDF / Image)
                  </label>
                  {formAttachedFile ? (
                    <div className="flex items-center justify-between p-2.5 bg-white border border-slate-300 rounded-xl">
                      <div className="flex items-center gap-2 truncate mr-2">
                        <FileText className={`w-4 h-4 flex-shrink-0 ${theme.proofEyeIcon}`} />
                        <span className="font-semibold text-slate-800 truncate">{formAttachedFile.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {formAttachedFile.data && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPaymentDoc({
                                id: 'preview',
                                entityName: 'Proof Preview',
                                amount: Number(formAmount) || 0,
                                paymentDate: formPaymentDate,
                                proofIds: [],
                                file_data: formAttachedFile.data,
                                file_name: formAttachedFile.name,
                                file_type: formAttachedFile.type,
                              })
                            }
                            className={`p-1 text-slate-500 cursor-pointer ${theme.proofEyeHover}`}
                            title="Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <label className={`p-1 text-slate-500 cursor-pointer ${theme.proofEyeHover}`} title="Replace">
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
                    <label
                      className={`flex items-center justify-center gap-2 p-3 bg-white border border-dashed border-slate-300 rounded-xl font-semibold text-slate-600 cursor-pointer transition-colors ${theme.uploadHover}`}
                    >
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
                  className={`px-5 py-2 font-extrabold rounded-xl disabled:opacity-60 cursor-pointer ${theme.primaryBtn}`}
                >
                  {isSavingPayment ? 'Saving...' : editingPayment ? 'Update Payment' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================
          MODAL 2: ENTITY DOCUMENT & PAYMENT CYCLE BREAKDOWN
         ================================================================= */}
      {selectedBreakdownEntity && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${theme.breakdownBadge}`}>
                  {copy.entitySingular} Cycle Breakdown
                </span>
                <h3 className="font-extrabold text-base text-slate-900 mt-1">
                  {selectedBreakdownEntity.entityName}
                </h3>
                {selectedBreakdownEntity.gstin && (
                  <p className="text-[11px] font-mono text-slate-500">
                    GSTIN: {selectedBreakdownEntity.gstin}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() => openRecordPaymentModal(selectedBreakdownEntity.entityKey)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1 ${theme.primaryBtn}`}
                  >
                    <Plus className="w-3.5 h-3.5" /> Record Payment
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEntityKey(null)}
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
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    {copy.totalBilledLabel}
                  </span>
                  <span className="font-mono font-extrabold text-slate-900 text-sm">
                    {formatINR(selectedBreakdownEntity.totalBilled)}
                  </span>
                </div>
                <div className="p-3 bg-emerald-50/70 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 uppercase font-bold block">Total Paid</span>
                  <span className="font-mono font-extrabold text-emerald-800 text-sm">
                    {formatINR(selectedBreakdownEntity.totalPaid)}
                  </span>
                </div>
                <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200">
                  <span className="text-[10px] text-amber-700 uppercase font-bold block">Balance Due</span>
                  <span className="font-mono font-extrabold text-amber-900 text-sm">
                    {formatINR(selectedBreakdownEntity.totalDue)}
                  </span>
                </div>
                <div className={`p-3 rounded-xl ${theme.creditCardBox}`}>
                  <span className={`text-[10px] uppercase font-bold block ${theme.creditCardLabel}`}>
                    {selectedBreakdownEntity.advanceCredit > 0.01 ? 'Advance Credit' : 'Max Delay'}
                  </span>
                  <span className={`font-mono font-extrabold text-sm ${theme.creditCardValue}`}>
                    {selectedBreakdownEntity.advanceCredit > 0.01
                      ? formatINR(selectedBreakdownEntity.advanceCredit)
                      : `${selectedBreakdownEntity.maxDelayDays} day(s)`}
                  </span>
                </div>
              </div>

              {/* Document Allocation Table (Nearest Due FIFO) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-slate-700 uppercase text-[11px] tracking-wider">
                    {copy.docPlural} (Balanced Nearest Due Date First)
                  </h4>
                  <span className="text-[10px] text-slate-400">{copy.excludedDocsNote}</span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">{copy.docNumberHeader}</th>
                        <th className="py-2.5 px-3">{copy.docDateHeader}</th>
                        <th className="py-2.5 px-3">Due Date</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                        <th className="py-2.5 px-3 text-right">Allocated</th>
                        <th className="py-2.5 px-3 text-right">Remaining</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedBreakdownEntity.docAllocations.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-400">
                            No active {copy.docPlural.toLowerCase()} for this{' '}
                            {copy.entitySingular.toLowerCase()}.
                          </td>
                        </tr>
                      ) : (
                        selectedBreakdownEntity.docAllocations.map((alloc) => (
                          <tr key={alloc.docId} className="hover:bg-slate-50/50">
                            <td className={`py-2.5 px-3 font-mono font-bold ${theme.docNumText}`}>
                              {alloc.docNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-500">{alloc.docDate}</td>
                            <td className="py-2.5 px-3 font-mono">
                              <span className={alloc.isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                                {formatDueDateLabel(alloc.effectiveDueDate)}
                              </span>
                              {alloc.usesDefaultDueDate && (
                                <span className="ml-1 text-[9px] text-slate-400">(default)</span>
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

              {/* Payments History */}
              <div className="space-y-2">
                <h4 className="font-extrabold text-slate-700 uppercase text-[11px] tracking-wider">
                  Recorded Payments ({selectedBreakdownEntity.payments.length})
                </h4>
                {selectedBreakdownEntity.payments.length === 0 ? (
                  <p className="text-slate-400 italic py-3">
                    No payments recorded yet for this {copy.entitySingular.toLowerCase()}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedBreakdownEntity.payments.map((p) => (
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
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono ${theme.proofChip}`}
                                >
                                  {pid.label ? `${pid.label}: ` : ''}
                                  {pid.number}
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
                              className={`px-2.5 py-1 bg-white border border-slate-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${theme.proofEyeIcon}`}
                            >
                              <Eye className="w-3.5 h-3.5" /> Proof
                            </button>
                          )}
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openRecordPaymentModal(selectedBreakdownEntity.entityKey, p)}
                              className={`p-1.5 text-slate-500 rounded-lg cursor-pointer ${theme.editIconHover}`}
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
        <DocumentViewerModal
          title={previewPaymentDoc.file_name || 'Payment Proof'}
          fileData={previewPaymentDoc.file_data}
          fileType={previewPaymentDoc.file_type}
          fileName={previewPaymentDoc.file_name || 'payment_proof'}
          isLoading={isLoadingDoc}
          accent={copy.accent}
          onClose={() => setPreviewPaymentDoc(null)}
        />
      )}
    </div>
  );
}

// =========================================================================
// SELL LEDGER WRAPPER (BACKWARDS-COMPATIBLE)
// =========================================================================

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

const SELL_LEDGER_COPY: EntityLedgerCopy = {
  accent: 'blue',
  permissionModule: 'ledger',
  headerBadge: 'Receivables Ledger',
  headerTitle: 'Payment Ledger & Due Tracking',
  headerSubtitle:
    'Track customer balances, FIFO nearest-due invoice balancing, payment proofs, and overdue delays.',
  entitySingular: 'Customer',
  entityPlural: 'Customers',
  docSingular: 'Invoice',
  docPlural: 'Invoices',
  docNumberHeader: 'Invoice #',
  docDateHeader: 'Inv Date',
  kpiDueLabel: 'Total Receivable Due',
  kpiPaidLabel: 'Total Payments Collected',
  kpiAdvanceHint: 'Auto-applies to next invoice',
  exportEntitiesLabel: 'Export Clients CSV',
  exportPaymentsLabel: 'Export Payments CSV',
  clientsCsvPrefix: 'billhive_customer_ledger_',
  paymentsCsvPrefix: 'billhive_payments_list_',
  billedPaidHeader: 'Invoiced / Paid',
  totalBilledLabel: 'Total Invoiced',
  amountColumnHeader: 'Amount Received',
  excludedDocsNote: 'Cancelled/deleted invoices excluded',
  emptyEntitiesHint: 'Create invoices or record customer payments to track open payment cycles and dues here.',
  emptyPaymentsHint: 'Record your first customer payment to begin FIFO due balancing.',
};

const toNormalizedCustomerPayment = (p: CustomerPayment): NormalizedLedgerPayment => ({
  id: p.id,
  companyId: p.companyId,
  entityId: p.customerId,
  entityName: p.customerName,
  amount: p.amount,
  paymentDate: p.paymentDate,
  paymentMode: p.paymentMode,
  notes: p.notes,
  proofIds: p.proofIds || [],
  file_data: p.file_data,
  file_name: p.file_name,
  file_type: p.file_type,
  _deleted: p._deleted,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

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
  const entities: NormalizedLedgerEntitySummary[] = useMemo(() => {
    const { ledgers } = computeAllCustomerLedgers(customers, invoices, payments);
    return ledgers.map((l) => ({
      entityKey: l.customerKey,
      entityId: l.customerId,
      entityName: l.customerName,
      gstin: l.gstin,
      totalBilled: l.totalInvoiced,
      totalPaid: l.totalPaid,
      totalDue: l.totalDue,
      advanceCredit: l.advanceCredit,
      overdueAmount: l.overdueAmount,
      maxDelayDays: l.maxDelayDays,
      openDocsCount: l.openInvoicesCount,
      partialDocsCount: l.partialInvoicesCount,
      settledDocsCount: l.settledInvoicesCount,
      totalDocsCount: l.totalInvoicesCount,
      nextDueDate: l.nextDueDate,
      earliestPendingDate: l.earliestPendingDate,
      latestPaymentDate: l.latestPaymentDate,
      cycleStatus: l.cycleStatus,
      docAllocations: l.invoiceAllocations.map((a) => ({
        docId: a.invoice.id,
        docNumber: a.invoice.invoiceNumber,
        docDate: a.invoice.date,
        effectiveDueDate: a.effectiveDueDate,
        usesDefaultDueDate: a.usesDefaultDueDate,
        totalAmount: a.totalAmount,
        allocatedAmount: a.allocatedAmount,
        remainingDue: a.remainingDue,
        effectiveStatus: a.effectiveStatus,
        isPartiallyPaid: a.isPartiallyPaid,
        isOverdue: a.isOverdue,
        delayDays: a.delayDays,
      })),
      payments: l.payments.map(toNormalizedCustomerPayment),
    }));
  }, [customers, invoices, payments]);

  const normalizedPayments = useMemo(() => payments.map(toNormalizedCustomerPayment), [payments]);
  const normalizedDeleted = useMemo(
    () => deletedPayments.map(toNormalizedCustomerPayment),
    [deletedPayments]
  );

  return (
    <EntityLedger
      entities={entities}
      payments={normalizedPayments}
      deletedPayments={normalizedDeleted}
      currentUser={currentUser}
      companyId={companyId}
      copy={SELL_LEDGER_COPY}
      onLoadPaymentFile={loadCustomerPaymentFile}
      onSavePayment={async (p, targetEntity) => {
        await onSavePayment({
          id: p.id,
          companyId: p.companyId,
          customerId: targetEntity.entityId,
          customerName: targetEntity.entityName,
          amount: p.amount,
          paymentDate: p.paymentDate,
          paymentMode: p.paymentMode,
          notes: p.notes,
          proofIds: p.proofIds,
          file_data: p.file_data,
          file_name: p.file_name,
          file_type: p.file_type,
          createdAt: p.createdAt,
        });
      }}
      onDeletePayment={onDeletePayment}
      onRestorePayment={onRestorePayment}
      onPermanentDeletePayment={onPermanentDeletePayment}
    />
  );
}

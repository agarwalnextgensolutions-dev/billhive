import React, { useMemo, useState } from 'react';
import {
  AppUser,
  ExpensePaymentStatus,
  MonthlyAdjustment,
  UserAccesses,
} from '../types';
import {
  computeNetAmount,
  formatMonthLabel,
} from '../utils/expenseFixedHelper';
import {
  canUserDelete,
  canUserExport,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MinusCircle,
  PlusCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';

export interface NormalizedMonthlyRecord {
  id: string;
  targetId: string;
  targetCode: string;
  targetName: string;
  subtitle?: string;
  monthKey: string;
  baseAmount: number;
  proratedBase: number;
  isProRata: boolean;
  activeDays: number;
  totalDaysInMonth: number;
  adjustments: MonthlyAdjustment[];
  netAmount: number;
  paymentStatus: ExpensePaymentStatus;
  paymentDate?: string;
  paymentMode?: string;
  notes?: string;
  raw: any;
}

interface ExpenseFixedRecordsViewProps<T> {
  badgeText: string;
  title: string;
  subtitle: string;
  entityLabel: string; // "Employee" | "Property"
  permissionModule: keyof UserAccesses;
  records: NormalizedMonthlyRecord[];
  deletedRecords?: NormalizedMonthlyRecord[];
  currentUser?: AppUser | null;
  csvFilenamePrefix: string;
  onUpdateRecord: (
    rawRecord: T,
    updates: {
      adjustments: MonthlyAdjustment[];
      netAmount: number;
      paymentStatus: ExpensePaymentStatus;
      paymentDate?: string;
      paymentMode?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onDeleteRecord: (id: string) => void;
  onRestoreRecord?: (id: string) => void;
  onPermanentDeleteRecord?: (id: string) => void;
  onManageEntitiesClick: () => void;
  manageEntitiesLabel: string;
}

const fmtCurrency = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

const PAYMENT_MODES = ['Bank Transfer', 'UPI', 'Cash', 'NEFT / RTGS', 'Cheque'];

export function ExpenseFixedRecordsView<T>({
  badgeText,
  title,
  subtitle,
  entityLabel,
  permissionModule,
  records,
  deletedRecords = [],
  currentUser = null,
  csvFilenamePrefix,
  onUpdateRecord,
  onDeleteRecord,
  onRestoreRecord,
  onPermanentDeleteRecord,
  onManageEntitiesClick,
  manageEntitiesLabel,
}: ExpenseFixedRecordsViewProps<T>) {
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, permissionModule);
  const canDelete = canUserDelete(currentUser, permissionModule);
  const canExport = canUserExport(currentUser, permissionModule);

  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExpensePaymentStatus>('ALL');

  // Edit / Adjustment Modal State
  const [editingRec, setEditingRec] = useState<NormalizedMonthlyRecord | null>(null);
  const [draftAdjustments, setDraftAdjustments] = useState<MonthlyAdjustment[]>([]);
  const [adjType, setAdjType] = useState<'add' | 'deduct'>('add');
  const [adjAmount, setAdjAmount] = useState<string>('');
  const [adjRationale, setAdjRationale] = useState<string>('');
  const [draftStatus, setDraftStatus] = useState<ExpensePaymentStatus>('Paid');
  const [draftPayDate, setDraftPayDate] = useState<string>('');
  const [draftPayMode, setDraftPayMode] = useState<string>('Bank Transfer');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => set.add(r.monthKey));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records]);

  const activeSource = viewMode === 'active' ? records : deletedRecords;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSource
      .filter((r) => {
        const matchesMonth = monthFilter === 'ALL' || r.monthKey === monthFilter;
        const matchesStatus = statusFilter === 'ALL' || r.paymentStatus === statusFilter;
        const matchesQ =
          !q ||
          r.targetName.toLowerCase().includes(q) ||
          r.targetCode.toLowerCase().includes(q) ||
          (r.subtitle || '').toLowerCase().includes(q) ||
          r.monthKey.includes(q);
        return matchesMonth && matchesStatus && matchesQ;
      })
      .sort((a, b) => {
        const monthCmp = b.monthKey.localeCompare(a.monthKey);
        if (monthCmp !== 0) return monthCmp;
        return a.targetName.localeCompare(b.targetName);
      });
  }, [activeSource, monthFilter, statusFilter, searchQuery]);

  const kpis = useMemo(() => {
    return filtered.reduce(
      (acc, r) => {
        const addTotal = (r.adjustments || [])
          .filter((a) => a.type === 'add')
          .reduce((s, a) => s + (Number(a.amount) || 0), 0);
        const dedTotal = (r.adjustments || [])
          .filter((a) => a.type === 'deduct')
          .reduce((s, a) => s + (Number(a.amount) || 0), 0);
        acc.base += r.proratedBase;
        acc.additions += addTotal;
        acc.deductions += dedTotal;
        acc.net += r.netAmount;
        if (r.paymentStatus === 'Paid') acc.paid += r.netAmount;
        else acc.pending += r.netAmount;
        return acc;
      },
      { base: 0, additions: 0, deductions: 0, net: 0, paid: 0, pending: 0 }
    );
  }, [filtered]);

  const openAdjustModal = (rec: NormalizedMonthlyRecord) => {
    setEditingRec(rec);
    setDraftAdjustments([...(rec.adjustments || [])]);
    setAdjType('add');
    setAdjAmount('');
    setAdjRationale('');
    setDraftStatus(rec.paymentStatus);
    setDraftPayDate(rec.paymentDate || new Date().toISOString().split('T')[0]);
    setDraftPayMode(rec.paymentMode || 'Bank Transfer');
    setDraftNotes(rec.notes || '');
  };

  const handleAddDraftAdjustment = () => {
    const val = parseFloat(adjAmount);
    if (!Number.isFinite(val) || val <= 0) {
      alert('Enter a valid positive adjustment amount.');
      return;
    }
    if (!adjRationale.trim()) {
      alert('Please provide a rationale/reason for the addition or deduction.');
      return;
    }
    setDraftAdjustments((prev) => [
      ...prev,
      {
        id: `adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: adjType,
        amount: val,
        rationale: adjRationale.trim(),
        createdAt: new Date().toISOString(),
      },
    ]);
    setAdjAmount('');
    setAdjRationale('');
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRec) return;
    setIsSaving(true);
    try {
      const netAmount = computeNetAmount(editingRec.proratedBase, draftAdjustments);
      await onUpdateRecord(editingRec.raw as T, {
        adjustments: draftAdjustments,
        netAmount,
        paymentStatus: draftStatus,
        paymentDate: draftStatus === 'Paid' ? draftPayDate : undefined,
        paymentMode: draftStatus === 'Paid' ? draftPayMode : undefined,
        notes: draftNotes.trim() || undefined,
      });
      setEditingRec(null);
    } catch (err: any) {
      alert(err?.message || 'Could not update record.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickToggleStatus = async (rec: NormalizedMonthlyRecord) => {
    if (!canUpdate) return;
    const nextStatus: ExpensePaymentStatus = rec.paymentStatus === 'Paid' ? 'Pending' : 'Paid';
    await onUpdateRecord(rec.raw as T, {
      adjustments: rec.adjustments,
      netAmount: rec.netAmount,
      paymentStatus: nextStatus,
      paymentDate:
        nextStatus === 'Paid'
          ? rec.paymentDate || new Date().toISOString().split('T')[0]
          : undefined,
      paymentMode: nextStatus === 'Paid' ? rec.paymentMode || 'Bank Transfer' : undefined,
      notes: rec.notes,
    });
  };

  const handleExportCsv = () => {
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = [
      'Month',
      `${entityLabel} ID`,
      `${entityLabel} Name`,
      'Base Amount',
      'Pro-Rata',
      'Additions',
      'Deductions',
      'Net Amount',
      'Payment Status',
      'Payment Date',
      'Adjustments Detail',
    ];
    const lines = [
      headers.map(esc).join(','),
      ...filtered.map((r) => {
        const adds = (r.adjustments || [])
          .filter((a) => a.type === 'add')
          .reduce((s, a) => s + Number(a.amount || 0), 0);
        const deds = (r.adjustments || [])
          .filter((a) => a.type === 'deduct')
          .reduce((s, a) => s + Number(a.amount || 0), 0);
        const detail = (r.adjustments || [])
          .map((a) => `${a.type === 'add' ? '+' : '-'}${a.amount} (${a.rationale})`)
          .join('; ');
        return [
          formatMonthLabel(r.monthKey),
          r.targetCode,
          r.targetName,
          r.proratedBase,
          r.isProRata ? `Yes (${r.activeDays}/${r.totalDaysInMonth}d)` : 'No',
          adds,
          deds,
          r.netAmount,
          r.paymentStatus,
          r.paymentDate || '',
          detail,
        ]
          .map(esc)
          .join(',');
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${csvFilenamePrefix}${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
            {badgeText}
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">{title}</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canExport && filtered.length > 0 && (
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Export CSV
            </button>
          )}
          <button
            onClick={onManageEntitiesClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer"
          >
            {manageEntitiesLabel}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-slate-400">Net Logged Total</p>
          <p className="text-xl font-black text-slate-900 font-mono mt-1">{fmtCurrency(kpis.net)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{filtered.length} monthly record(s)</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-emerald-600">Paid Total</p>
          <p className="text-xl font-black text-emerald-700 font-mono mt-1">{fmtCurrency(kpis.paid)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Auto-logged as Paid by default</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-amber-600">Pending Total</p>
          <p className="text-xl font-black text-amber-700 font-mono mt-1">{fmtCurrency(kpis.pending)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Base: {fmtCurrency(kpis.base)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase text-indigo-600">Adjustments (+/-)</p>
          <p className="text-sm sm:text-base font-black font-mono mt-1 text-slate-900">
            <span className="text-emerald-600">+{fmtCurrency(kpis.additions)}</span>{' '}
            <span className="text-slate-300">/</span>{' '}
            <span className="text-rose-600">-{fmtCurrency(kpis.deductions)}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Bonuses, overtime & deductions</p>
        </div>
      </div>

      {/* Filters & Bin Switch */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${entityLabel.toLowerCase()} name, ID, month...`}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
              Active ({records.length})
            </button>
            <button
              onClick={() => setViewMode('deleted')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'deleted' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              Deleted ({deletedRecords.length})
            </button>
          </div>
        )}
      </div>

      {/* Table / Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          <p className="text-sm font-semibold">No monthly records match the current filters.</p>
          <p className="text-xs mt-1">
            Monthly records are automatically logged starting from each {entityLabel.toLowerCase()} start date.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">{entityLabel}</th>
                  <th className="py-3 px-4 text-right">Base (Pro-rata)</th>
                  <th className="py-3 px-4">Adjustments (+/-)</th>
                  <th className="py-3 px-4 text-right">Net Amount</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((r) => {
                  const adds = (r.adjustments || [])
                    .filter((a) => a.type === 'add')
                    .reduce((s, a) => s + Number(a.amount || 0), 0);
                  const deds = (r.adjustments || [])
                    .filter((a) => a.type === 'deduct')
                    .reduce((s, a) => s + Number(a.amount || 0), 0);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {formatMonthLabel(r.monthKey)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{r.targetName}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {r.targetCode}
                          {r.subtitle ? ` • ${r.subtitle}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-semibold text-slate-800">{fmtCurrency(r.proratedBase)}</div>
                        {r.isProRata && (
                          <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">
                            Pro-rata {r.activeDays}/{r.totalDaysInMonth}d
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {(r.adjustments || []).length === 0 ? (
                          <span className="text-xs text-slate-400">None</span>
                        ) : (
                          <div className="space-y-0.5 text-xs">
                            {adds > 0 && <div className="text-emerald-700 font-bold">+{fmtCurrency(adds)}</div>}
                            {deds > 0 && <div className="text-rose-700 font-bold">-{fmtCurrency(deds)}</div>}
                            <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                              {r.adjustments.map((a) => a.rationale).join(', ')}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                        {fmtCurrency(r.netAmount)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          disabled={!canUpdate || viewMode === 'deleted'}
                          onClick={() => handleQuickToggleStatus(r)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                            r.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                          title="Click to toggle Paid / Pending"
                        >
                          {r.paymentStatus === 'Paid' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {r.paymentStatus}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {viewMode === 'active' ? (
                          <>
                            {canUpdate && (
                              <button
                                onClick={() => openAdjustModal(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                Adjust
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => onDeleteRecord(r.id)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                title="Delete Record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {onRestoreRecord && (
                              <button
                                onClick={() => onRestoreRecord(r.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                            )}
                            {onPermanentDeleteRecord && (
                              <button
                                onClick={() => onPermanentDeleteRecord(r.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                              >
                                Erase
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {filtered.map((r) => (
              <div key={r.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-emerald-700">
                      {formatMonthLabel(r.monthKey)}
                    </span>
                    <div className="font-bold text-slate-900 text-sm">{r.targetName}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {r.targetCode}
                      {r.subtitle ? ` • ${r.subtitle}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canUpdate || viewMode === 'deleted'}
                    onClick={() => handleQuickToggleStatus(r)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      r.paymentStatus === 'Paid'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {r.paymentStatus}
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Base: <strong className="font-mono">{fmtCurrency(r.proratedBase)}</strong>
                    {r.isProRata ? ` (${r.activeDays}/${r.totalDaysInMonth}d)` : ''}
                  </span>
                  <span className="text-sm font-black text-slate-900 font-mono">
                    Net: {fmtCurrency(r.netAmount)}
                  </span>
                </div>
                {r.adjustments.length > 0 && (
                  <div className="bg-slate-50 rounded-lg p-2 text-xs space-y-0.5">
                    {r.adjustments.map((a) => (
                      <div key={a.id} className="flex justify-between">
                        <span className="text-slate-600">{a.rationale}</span>
                        <span className={a.type === 'add' ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                          {a.type === 'add' ? '+' : '-'}{fmtCurrency(a.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {viewMode === 'active' && canUpdate && (
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      onClick={() => openAdjustModal(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold text-slate-700"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Adjust / Edit
                    </button>
                    {canDelete && (
                      <button
                        onClick={() => onDeleteRecord(r.id)}
                        className="px-2.5 py-1.5 rounded-lg text-rose-600 bg-rose-50 text-xs font-bold"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Multi-Adjustment & Status Edit Modal */}
      {editingRec && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {formatMonthLabel(editingRec.monthKey)} • {editingRec.targetName}
                </h2>
                <p className="text-xs text-slate-500">
                  Base: <span className="font-mono font-bold">{fmtCurrency(editingRec.proratedBase)}</span>
                  {editingRec.isProRata ? ` (Pro-rata ${editingRec.activeDays}/${editingRec.totalDaysInMonth} days)` : ''}
                </p>
              </div>
              <button
                onClick={() => setEditingRec(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-5 space-y-5">
              {/* Existing Adjustments List */}
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                  Additions & Deductions ({draftAdjustments.length})
                </h3>
                {draftAdjustments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic bg-slate-50 rounded-xl p-3 border border-slate-100">
                    No additions or deductions logged for this month yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {draftAdjustments.map((adj) => (
                      <div
                        key={adj.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {adj.type === 'add' ? (
                            <PlusCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          ) : (
                            <MinusCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                          )}
                          <div className="truncate">
                            <span className="font-bold text-slate-800">{adj.rationale}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span
                            className={`font-mono font-extrabold ${
                              adj.type === 'add' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {adj.type === 'add' ? '+' : '-'}{fmtCurrency(adj.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftAdjustments((prev) => prev.filter((x) => x.id !== adj.id))
                            }
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add New Adjustment Row */}
                <div className="mt-3 p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 space-y-2.5">
                  <div className="text-xs font-bold text-slate-700">Add Addition / Deduction</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={adjType}
                      onChange={(e) => setAdjType(e.target.value as 'add' | 'deduct')}
                      className="px-2.5 py-2 text-xs font-bold rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="add">+ Addition</option>
                      <option value="deduct">- Deduction</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      placeholder="Amount (₹)"
                      className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddDraftAdjustment}
                      className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      + Add Line
                    </button>
                  </div>
                  <input
                    type="text"
                    value={adjRationale}
                    onChange={(e) => setAdjRationale(e.target.value)}
                    placeholder="Rationale / Reason (e.g., Overtime bonus, Leave deduction, Maintenance)..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  />
                </div>
              </div>

              {/* Net Preview + Payment Details */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900">Recalculated Net Payable</span>
                <span className="text-lg font-black font-mono text-emerald-700">
                  {fmtCurrency(computeNetAmount(editingRec.proratedBase, draftAdjustments))}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Status</label>
                  <select
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as ExpensePaymentStatus)}
                    className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-200"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
                {draftStatus === 'Paid' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Payment Date</label>
                      <input
                        type="date"
                        value={draftPayDate}
                        onChange={(e) => setDraftPayDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Payment Mode</label>
                      <select
                        value={draftPayMode}
                        onChange={(e) => setDraftPayMode(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                      >
                        {PAYMENT_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Optional reference or remarks..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingRec(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

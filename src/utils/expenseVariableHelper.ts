import {
  ElectricityLineItem,
  ExpensePayment,
  ExpenseProperty,
  VariableExpenseCategory,
  VariableExpenseEntry,
} from '../types';
import { formatMonthLabel } from './expenseFixedHelper';
import { createSystemDocumentStore } from './informalHelper';
import {
  allocateFifoCycle,
  createSystemPaymentStore,
  getLocalTodayYMD,
} from './ledgerHelper';

export const EXP_VAR_FILE_PREFIX = '__SYSTEM_EXP_FILE__VAR__';
export const EXP_VAR_PAYFILE_PREFIX = '__SYSTEM_EXP_PAYFILE__VAR__';

export const SYSTEM_EXP_VAR_ROWS: Record<VariableExpenseCategory, string> = {
  labour: '__SYSTEM_EXP_VAR_LABOUR__',
  transportation: '__SYSTEM_EXP_VAR_TRANSPORT__',
  electricity: '__SYSTEM_EXP_VAR_ELECTRICITY__',
  others: '__SYSTEM_EXP_VAR_OTHERS__',
};

export const SYSTEM_EXP_VAR_PAY_ROWS: Record<VariableExpenseCategory, string> = {
  labour: '__SYSTEM_EXP_VAR_PAY_LABOUR__',
  transportation: '__SYSTEM_EXP_VAR_PAY_TRANSPORT__',
  electricity: '__SYSTEM_EXP_VAR_PAY_ELECTRICITY__',
  others: '__SYSTEM_EXP_VAR_PAY_OTHERS__',
};

function makeVariableEntryStore(category: VariableExpenseCategory) {
  return createSystemDocumentStore<VariableExpenseEntry>({
    cacheKeyName: `billhive_exp_var_${category}_store`,
    systemRowName: SYSTEM_EXP_VAR_ROWS[category],
    fileRowPrefix: `${EXP_VAR_FILE_PREFIX}${category.toUpperCase()}__`,
    idPrefix: `exp-${category}`,
    extractFile: (e) => ({
      data: e.file_data,
      name: e.file_name,
      type: e.file_type,
    }),
    stripFile: (e) => {
      const { file_data: _omit, ...meta } = e;
      return meta as VariableExpenseEntry;
    },
    validate: (e) => {
      if (!e.date?.trim()) throw new Error('Date is mandatory.');
      if (!Array.isArray(e.items) || e.items.length === 0) {
        throw new Error('At least one line item row is required.');
      }
    },
  });
}

function makeVariablePaymentStore(category: VariableExpenseCategory) {
  return createSystemPaymentStore<ExpensePayment>({
    cacheKeyName: `billhive_exp_var_pay_${category}_store`,
    systemRowName: SYSTEM_EXP_VAR_PAY_ROWS[category],
    fileRowPrefix: `${EXP_VAR_PAYFILE_PREFIX}${category.toUpperCase()}__`,
    idPrefix: `expay-${category}`,
    validatePayment: (p) => {
      if (!p.groupKey?.trim()) throw new Error('Ledger group selection is mandatory.');
    },
    normalizePaymentMeta: (p) => ({
      ...p,
      category,
      groupKey: p.groupKey.trim(),
      groupLabel: p.groupLabel.trim() || p.groupKey.trim(),
    }),
  });
}

export const variableEntryStores: Record<
  VariableExpenseCategory,
  ReturnType<typeof makeVariableEntryStore>
> = {
  labour: makeVariableEntryStore('labour'),
  transportation: makeVariableEntryStore('transportation'),
  electricity: makeVariableEntryStore('electricity'),
  others: makeVariableEntryStore('others'),
};

export const variablePaymentStores: Record<
  VariableExpenseCategory,
  ReturnType<typeof makeVariablePaymentStore>
> = {
  labour: makeVariablePaymentStore('labour'),
  transportation: makeVariablePaymentStore('transportation'),
  electricity: makeVariablePaymentStore('electricity'),
  others: makeVariablePaymentStore('others'),
};

// =========================================================================
// VARIABLE EXPENSE LEDGER COMPUTATION & FIFO RECONCILIATION
// =========================================================================

export interface VariableExpenseAllocDoc {
  docId: string; // entryId or `${entryId}::${idx}`
  entryId: string;
  docNumber: string; // concise summary label
  docDate: string;
  effectiveDueDate: string;
  totalAmount: number;
  allocatedAmount: number;
  remainingDue: number;
  effectiveStatus: 'Paid' | 'Pending';
  isPartiallyPaid: boolean;
  isOverdue: boolean;
  delayDays: number;
}

export interface VariableExpenseLedgerGroup {
  groupKey: string;
  groupLabel: string;
  subtitle: string;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  advanceCredit: number;
  overdueAmount: number;
  maxDelayDays: number;
  openCount: number;
  partialCount: number;
  settledCount: number;
  totalDocsCount: number;
  nextDueDate: string;
  earliestPendingDate: string;
  latestPaymentDate: string;
  cycleStatus: 'Overdue' | 'Ongoing' | 'Advance Credit' | 'Settled';
  docAllocations: VariableExpenseAllocDoc[];
  payments: ExpensePayment[];
}

interface InternalAllocUnit {
  docId: string;
  entryId: string;
  label: string;
  date: string;
  amount: number;
  groupKey: string;
  groupLabel: string;
  subtitle: string;
}

export function computeVariableExpenseLedgers(
  category: VariableExpenseCategory,
  activeEntries: VariableExpenseEntry[],
  activePayments: ExpensePayment[],
  properties: ExpenseProperty[] = []
): {
  ledgers: VariableExpenseLedgerGroup[];
  entryStatusUpdates: { id: string; nextStatus: 'Paid' | 'Pending' }[];
} {
  const today = getLocalTodayYMD();
  const buckets = new Map<
    string,
    { label: string; subtitle: string; units: InternalAllocUnit[]; pays: ExpensePayment[] }
  >();

  // Pre-seed Electricity buckets with active Properties so every property appears consistently
  const propMap = new Map(properties.map((p) => [p.id, p]));
  if (category === 'electricity') {
    for (const p of properties) {
      if (p._deleted?.isDeleted) continue;
      buckets.set(p.id, {
        label: `${p.name} (${p.propertyId})`,
        subtitle: p.propertyId,
        units: [],
        pays: [],
      });
    }
  }

  const ensureBucket = (key: string, label: string, subtitle: string) => {
    let b = buckets.get(key);
    if (!b) {
      b = { label, subtitle, units: [], pays: [] };
      buckets.set(key, b);
    }
    return b;
  };

  const unitsByEntryId = new Map<string, InternalAllocUnit[]>();

  for (const entry of activeEntries) {
    if (entry._deleted?.isDeleted) continue;

    if (category === 'electricity') {
      const items = (entry.items || []) as ElectricityLineItem[];
      items.forEach((row, idx) => {
        const prop = propMap.get(row.propertyRecordId);
        const key = row.propertyRecordId || row.propertyId || `prop-${row.propertyName}`;
        const label = prop
          ? `${prop.name} (${prop.propertyId})`
          : `${row.propertyName || 'Property'}${row.propertyId ? ` (${row.propertyId})` : ''}`;
        const sub = prop?.propertyId || row.propertyId || '';
        const unit: InternalAllocUnit = {
          docId: `${entry.id}::${idx}`,
          entryId: entry.id,
          label: `${entry.date} • ${label}`,
          date: entry.date,
          amount: Number(row.amount) || 0,
          groupKey: key,
          groupLabel: label,
          subtitle: sub,
        };
        ensureBucket(key, label, sub).units.push(unit);
        const arr = unitsByEntryId.get(entry.id) || [];
        arr.push(unit);
        unitsByEntryId.set(entry.id, arr);
      });
    } else {
      const monthKey = (entry.date || today).slice(0, 7);
      const monthLabel = formatMonthLabel(monthKey);
      const firstRow: any = entry.items?.[0];
      let summaryName = `${entry.items?.length || 0} row(s)`;
      if (category === 'labour' && firstRow?.labourName) {
        summaryName =
          entry.items.length > 1
            ? `${firstRow.labourName} +${entry.items.length - 1}`
            : `${firstRow.labourName} (${firstRow.productName || 'Job'})`;
      } else if (category === 'transportation' && firstRow?.transportationType) {
        summaryName =
          entry.items.length > 1
            ? `${firstRow.transportationType}: ${firstRow.fromLocation}→${firstRow.toLocation} +${entry.items.length - 1}`
            : `${firstRow.transportationType}: ${firstRow.fromLocation}→${firstRow.toLocation}`;
      } else if (category === 'others' && firstRow?.description) {
        summaryName =
          entry.items.length > 1
            ? `${firstRow.description} +${entry.items.length - 1}`
            : firstRow.description;
      }

      const unit: InternalAllocUnit = {
        docId: entry.id,
        entryId: entry.id,
        label: summaryName,
        date: entry.date,
        amount: Number(entry.totalAmount) || 0,
        groupKey: monthKey,
        groupLabel: monthLabel,
        subtitle: monthKey,
      };
      ensureBucket(monthKey, monthLabel, monthKey).units.push(unit);
      unitsByEntryId.set(entry.id, [unit]);
    }
  }

  for (const pay of activePayments) {
    if (pay._deleted?.isDeleted) continue;
    const key = pay.groupKey || (pay.paymentDate || today).slice(0, 7);
    const prop = category === 'electricity' ? propMap.get(key) : undefined;
    const label = prop
      ? `${prop.name} (${prop.propertyId})`
      : pay.groupLabel || (category !== 'electricity' ? formatMonthLabel(key) : key);
    const sub = prop?.propertyId || (category !== 'electricity' ? key : '');
    ensureBucket(key, label, sub).pays.push(pay);
  }

  const ledgers: VariableExpenseLedgerGroup[] = [];
  const unitAllocMap = new Map<string, VariableExpenseAllocDoc>();

  for (const [groupKey, b] of buckets.entries()) {
    const cycle = allocateFifoCycle<InternalAllocUnit, ExpensePayment>({
      docs: b.units,
      payments: b.pays,
      today,
      getAmount: (u) => u.amount,
      getDocDate: (u) => u.date,
      getDueDate: (u) => u.date,
      getDocNumber: (u) => u.label,
    });

    const docAllocations: VariableExpenseAllocDoc[] = cycle.allocations.map((a) => {
      const alloc: VariableExpenseAllocDoc = {
        docId: a.doc.docId,
        entryId: a.doc.entryId,
        docNumber: a.doc.label,
        docDate: a.doc.date,
        effectiveDueDate: a.effectiveDueDate,
        totalAmount: a.totalAmount,
        allocatedAmount: a.allocatedAmount,
        remainingDue: a.remainingDue,
        effectiveStatus: a.effectiveStatus,
        isPartiallyPaid: a.isPartiallyPaid,
        isOverdue: a.isOverdue,
        delayDays: a.delayDays,
      };
      unitAllocMap.set(a.doc.docId, alloc);
      return alloc;
    });

    ledgers.push({
      groupKey,
      groupLabel: b.label,
      subtitle: b.subtitle,
      totalBilled: cycle.totalBilled,
      totalPaid: cycle.totalPaid,
      totalDue: cycle.totalDue,
      advanceCredit: cycle.advanceCredit,
      overdueAmount: cycle.overdueAmount,
      maxDelayDays: cycle.maxDelayDays,
      openCount: cycle.openCount,
      partialCount: cycle.partialCount,
      settledCount: cycle.settledCount,
      totalDocsCount: cycle.totalDocsCount,
      nextDueDate: cycle.nextDueDate,
      earliestPendingDate: cycle.earliestPendingDate,
      latestPaymentDate: cycle.latestPaymentDate,
      cycleStatus: cycle.cycleStatus,
      docAllocations,
      payments: cycle.sortedPayments,
    });
  }

  // Sort monthly ledgers newest month first; electricity alphabetically/by due
  ledgers.sort((a, b) => {
    if (category !== 'electricity') {
      return b.groupKey.localeCompare(a.groupKey);
    }
    return a.groupLabel.localeCompare(b.groupLabel);
  });

  const entryStatusUpdates: { id: string; nextStatus: 'Paid' | 'Pending' }[] = [];
  for (const entry of activeEntries) {
    if (entry._deleted?.isDeleted) continue;
    const units = unitsByEntryId.get(entry.id) || [];
    if (units.length === 0) continue;
    const allSettled = units.every(
      (u) => unitAllocMap.get(u.docId)?.effectiveStatus === 'Paid'
    );
    const nextStatus: 'Paid' | 'Pending' = allSettled ? 'Paid' : 'Pending';
    if (entry.paymentStatus !== nextStatus) {
      entryStatusUpdates.push({ id: entry.id, nextStatus });
    }
  }

  return { ledgers, entryStatusUpdates };
}

/**
 * Generates automatic matching Ledger payment record(s) when a Variable Expense entry
 * is saved as `Paid`, grouped by Property (for Electricity) or Month (for others).
 */
export function buildAutoPaymentsForVariableEntry(
  entry: VariableExpenseEntry,
  properties: ExpenseProperty[],
  companyId?: string
): ExpensePayment[] {
  if (entry.paymentStatus !== 'Paid') return [];

  if (entry.category === 'electricity') {
    const propMap = new Map(properties.map((p) => [p.id, p]));
    const byProp = new Map<string, { label: string; amount: number }>();
    for (const row of entry.items as ElectricityLineItem[]) {
      const key = row.propertyRecordId || row.propertyId || `prop-${row.propertyName}`;
      const prop = propMap.get(row.propertyRecordId);
      const label = prop
        ? `${prop.name} (${prop.propertyId})`
        : `${row.propertyName || 'Property'}${row.propertyId ? ` (${row.propertyId})` : ''}`;
      const prev = byProp.get(key) || { label, amount: 0 };
      prev.amount += Number(row.amount) || 0;
      byProp.set(key, prev);
    }
    return Array.from(byProp.entries())
      .filter(([, v]) => v.amount > 0)
      .map(([groupKey, v]) => ({
        id: `expay-auto-${entry.id}-${groupKey}`,
        companyId,
        category: 'electricity',
        groupKey,
        groupLabel: v.label,
        amount: Math.round(v.amount * 100) / 100,
        paymentDate: entry.date,
        paymentMode: 'Direct Payment',
        notes: entry.remark
          ? `Auto-logged from Electricity entry (${entry.remark})`
          : `Auto-logged from Paid Electricity entry`,
        proofIds: [],
        autoEntryId: entry.id,
        createdAt: new Date().toISOString(),
      }));
  }

  const monthKey = (entry.date || getLocalTodayYMD()).slice(0, 7);
  const amount = Number(entry.totalAmount) || 0;
  if (amount <= 0) return [];

  return [
    {
      id: `expay-auto-${entry.id}`,
      companyId,
      category: entry.category,
      groupKey: monthKey,
      groupLabel: formatMonthLabel(monthKey),
      amount,
      paymentDate: entry.date,
      paymentMode: 'Direct Payment',
      notes: entry.remark
        ? `Auto-logged from Paid entry (${entry.remark})`
        : `Auto-logged from Paid ${entry.category} entry`,
      proofIds: [],
      autoEntryId: entry.id,
      createdAt: new Date().toISOString(),
    },
  ];
}

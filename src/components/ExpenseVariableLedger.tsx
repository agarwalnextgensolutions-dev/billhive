import { useMemo } from 'react';
import {
  AppUser,
  ExpensePayment,
  ExpenseProperty,
  VariableExpenseCategory,
  VariableExpenseEntry,
} from '../types';
import {
  computeVariableExpenseLedgers,
  variablePaymentStores,
} from '../utils/expenseVariableHelper';
import {
  EntityLedger,
  EntityLedgerCopy,
  NormalizedLedgerEntitySummary,
  NormalizedLedgerPayment,
} from './Ledger';

const LEDGER_COPY_BY_CATEGORY: Record<VariableExpenseCategory, EntityLedgerCopy> = {
  labour: {
    accent: 'amber',
    permissionModule: 'expenseLabour',
    headerBadge: 'Variable Expense • Labour Ledger',
    headerTitle: 'Labour Job Ledger (Grouped by Month)',
    headerSubtitle: 'Monthly FIFO settlement tracking for contract & piece-rate labour jobs, proofs & payments.',
    entitySingular: 'Month',
    entityPlural: 'Months',
    docSingular: 'Entry',
    docPlural: 'Entries',
    docNumberHeader: 'Entry Details',
    docDateHeader: 'Date',
    kpiDueLabel: 'Labour Balance Pending',
    kpiPaidLabel: 'Labour Payments Logged',
    kpiAdvanceHint: 'Advance carries forward',
    exportEntitiesLabel: 'Export Monthly Cycles CSV',
    exportPaymentsLabel: 'Export Payments CSV',
    clientsCsvPrefix: 'billhive_labour_monthly_ledger_',
    paymentsCsvPrefix: 'billhive_labour_payments_',
    billedPaidHeader: 'Billed vs. Paid (Monthly)',
    totalBilledLabel: 'Total Billed',
    amountColumnHeader: 'Total Paid',
    excludedDocsNote: 'Entries marked Paid automatically log matching payments.',
    emptyEntitiesHint: 'No monthly labour cycles found matching filters.',
    emptyPaymentsHint: 'No labour job payments recorded yet.',
  },
  transportation: {
    accent: 'blue',
    permissionModule: 'expenseTransportation',
    headerBadge: 'Variable Expense • Transport Ledger',
    headerTitle: 'Transportation Ledger (Grouped by Month)',
    headerSubtitle: 'Monthly FIFO payment reconciliation for Purchase, Internal, and Delivery freight.',
    entitySingular: 'Month',
    entityPlural: 'Months',
    docSingular: 'Entry',
    docPlural: 'Entries',
    docNumberHeader: 'Trip / Route',
    docDateHeader: 'Date',
    kpiDueLabel: 'Transport Balance Pending',
    kpiPaidLabel: 'Transport Payments Logged',
    kpiAdvanceHint: 'Advance carries forward',
    exportEntitiesLabel: 'Export Monthly Cycles CSV',
    exportPaymentsLabel: 'Export Payments CSV',
    clientsCsvPrefix: 'billhive_transport_monthly_ledger_',
    paymentsCsvPrefix: 'billhive_transport_payments_',
    billedPaidHeader: 'Billed vs. Paid (Monthly)',
    totalBilledLabel: 'Total Freight',
    amountColumnHeader: 'Total Paid',
    excludedDocsNote: 'Entries marked Paid automatically log matching payments.',
    emptyEntitiesHint: 'No monthly transportation cycles found matching filters.',
    emptyPaymentsHint: 'No transportation payments recorded yet.',
  },
  electricity: {
    accent: 'indigo',
    permissionModule: 'expenseElectricity',
    headerBadge: 'Variable Expense • Electricity Ledger',
    headerTitle: 'Electricity Ledger (Grouped by Property)',
    headerSubtitle: 'Property-wise FIFO electricity bill settlement, proofs, and open dues across Fixed Properties.',
    entitySingular: 'Property',
    entityPlural: 'Properties',
    docSingular: 'Bill Row',
    docPlural: 'Bill Rows',
    docNumberHeader: 'Property / Date',
    docDateHeader: 'Bill Date',
    kpiDueLabel: 'Electricity Dues Pending',
    kpiPaidLabel: 'Electricity Payments Logged',
    kpiAdvanceHint: 'Advance credit held',
    exportEntitiesLabel: 'Export Properties CSV',
    exportPaymentsLabel: 'Export Payments CSV',
    clientsCsvPrefix: 'billhive_electricity_property_ledger_',
    paymentsCsvPrefix: 'billhive_electricity_payments_',
    billedPaidHeader: 'Billed vs. Paid (Property)',
    totalBilledLabel: 'Total Billed',
    amountColumnHeader: 'Total Paid',
    excludedDocsNote: 'Includes active properties under Fixed Rent.',
    emptyEntitiesHint: 'No property electricity cycles found matching filters.',
    emptyPaymentsHint: 'No electricity payments recorded yet.',
  },
  others: {
    accent: 'emerald',
    permissionModule: 'expenseOthers',
    headerBadge: 'Variable Expense • Others Ledger',
    headerTitle: 'Other Variable Expenses Ledger',
    headerSubtitle: 'Track monthly settlements, pending miscellaneous payables, proofs, and CSV exports.',
    entitySingular: 'Month',
    entityPlural: 'Months',
    docSingular: 'Entry',
    docPlural: 'Entries',
    docNumberHeader: 'Description',
    docDateHeader: 'Date',
    kpiDueLabel: 'Pending Other Payables',
    kpiPaidLabel: 'Payments Logged',
    kpiAdvanceHint: 'Advance carries forward',
    exportEntitiesLabel: 'Export Summary CSV',
    exportPaymentsLabel: 'Export Payments CSV',
    clientsCsvPrefix: 'billhive_others_monthly_ledger_',
    paymentsCsvPrefix: 'billhive_others_payments_',
    billedPaidHeader: 'Billed vs. Paid',
    totalBilledLabel: 'Total Logged',
    amountColumnHeader: 'Total Paid',
    excludedDocsNote: 'Entries marked Paid automatically log matching payments.',
    emptyEntitiesHint: 'No miscellaneous expense cycles found.',
    emptyPaymentsHint: 'No payments recorded yet.',
  },
};

const toNormPay = (p: ExpensePayment): NormalizedLedgerPayment => ({
  id: p.id,
  companyId: p.companyId,
  entityId: p.groupKey,
  entityName: p.groupLabel,
  entityGstin: p.category === 'electricity' ? p.groupKey : '',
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
});

interface ExpenseVariableLedgerProps {
  category: VariableExpenseCategory;
  entries: VariableExpenseEntry[];
  payments: ExpensePayment[];
  deletedPayments?: ExpensePayment[];
  properties: ExpenseProperty[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSavePayment: (payment: ExpensePayment) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onRestorePayment?: (id: string) => Promise<void>;
  onPermanentDeletePayment?: (id: string) => Promise<void>;
}

export function ExpenseVariableLedger({
  category,
  entries,
  payments,
  deletedPayments = [],
  properties,
  currentUser = null,
  companyId,
  onSavePayment,
  onDeletePayment,
  onRestorePayment,
  onPermanentDeletePayment,
}: ExpenseVariableLedgerProps) {
  const copy = LEDGER_COPY_BY_CATEGORY[category];

  const entities: NormalizedLedgerEntitySummary[] = useMemo(() => {
    const { ledgers } = computeVariableExpenseLedgers(category, entries, payments, properties);
    return ledgers.map((g) => ({
      entityKey: g.groupKey,
      entityId: g.groupKey,
      entityName: g.groupLabel,
      gstin: g.subtitle,
      totalBilled: g.totalBilled,
      totalPaid: g.totalPaid,
      totalDue: g.totalDue,
      advanceCredit: g.advanceCredit,
      overdueAmount: g.overdueAmount,
      maxDelayDays: g.maxDelayDays,
      openDocsCount: g.openCount,
      partialDocsCount: g.partialCount,
      settledDocsCount: g.settledCount,
      totalDocsCount: g.totalDocsCount,
      nextDueDate: g.nextDueDate,
      earliestPendingDate: g.earliestPendingDate,
      latestPaymentDate: g.latestPaymentDate,
      cycleStatus: g.cycleStatus,
      docAllocations: g.docAllocations.map((a) => ({
        docId: a.docId,
        docNumber: a.docNumber,
        docDate: a.docDate,
        effectiveDueDate: a.effectiveDueDate,
        usesDefaultDueDate: false,
        totalAmount: a.totalAmount,
        allocatedAmount: a.allocatedAmount,
        remainingDue: a.remainingDue,
        effectiveStatus: a.effectiveStatus,
        isPartiallyPaid: a.isPartiallyPaid,
        isOverdue: a.isOverdue,
        delayDays: a.delayDays,
      })),
      payments: g.payments.map(toNormPay),
    }));
  }, [category, entries, payments, properties]);

  const normalizedPayments = useMemo(() => payments.map(toNormPay), [payments]);
  const normalizedDeleted = useMemo(() => deletedPayments.map(toNormPay), [deletedPayments]);

  return (
    <EntityLedger
      entities={entities}
      payments={normalizedPayments}
      deletedPayments={normalizedDeleted}
      currentUser={currentUser}
      companyId={companyId}
      copy={copy}
      onLoadPaymentFile={variablePaymentStores[category].loadFile}
      onSavePayment={async (p, targetEntity) => {
        await onSavePayment({
          id: p.id,
          companyId: p.companyId,
          category,
          groupKey: targetEntity.entityKey,
          groupLabel: targetEntity.entityName,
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

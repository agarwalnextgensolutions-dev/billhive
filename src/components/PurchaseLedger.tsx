import { useMemo } from 'react';
import { AppUser, PurchaseBill, Vendor, VendorPayment } from '../types';
import { computeAllVendorLedgers, loadVendorPaymentFile } from '../utils/vendorLedgerHelper';
import {
  EntityLedger,
  EntityLedgerCopy,
  NormalizedLedgerEntitySummary,
  NormalizedLedgerPayment,
} from './Ledger';

interface PurchaseLedgerProps {
  vendors: Vendor[];
  bills: PurchaseBill[];
  payments: VendorPayment[];
  deletedPayments?: VendorPayment[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSavePayment: (payment: VendorPayment) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onRestorePayment?: (id: string) => Promise<void>;
  onPermanentDeletePayment?: (id: string) => Promise<void>;
}

const PURCHASE_LEDGER_COPY: EntityLedgerCopy = {
  accent: 'emerald',
  permissionModule: 'purchaseLedger',
  headerBadge: 'Payables Ledger',
  headerTitle: 'Vendor Payment Ledger & Due Tracking',
  headerSubtitle:
    'Track vendor payables, FIFO nearest-due bill balancing, payment proofs, and overdue delays.',
  entitySingular: 'Vendor',
  entityPlural: 'Vendors',
  docSingular: 'Bill',
  docPlural: 'Bills',
  docNumberHeader: 'Bill #',
  docDateHeader: 'Bill Date',
  kpiDueLabel: 'Total Payable Due',
  kpiPaidLabel: 'Total Payments Made',
  kpiAdvanceHint: 'Auto-applies to next bill',
  exportEntitiesLabel: 'Export Vendors CSV',
  exportPaymentsLabel: 'Export Payments CSV',
  clientsCsvPrefix: 'billhive_vendor_ledger_',
  paymentsCsvPrefix: 'billhive_vendor_payments_list_',
  billedPaidHeader: 'Billed / Paid',
  totalBilledLabel: 'Total Billed',
  amountColumnHeader: 'Amount Paid',
  excludedDocsNote: 'Deleted bills excluded',
  emptyEntitiesHint:
    'Add purchase bills or record vendor payments to track open payable cycles and dues here.',
  emptyPaymentsHint: 'Record your first vendor payment to begin FIFO nearest-due bill balancing.',
};

const toNormalizedVendorPayment = (p: VendorPayment): NormalizedLedgerPayment => ({
  id: p.id,
  companyId: p.companyId,
  entityId: p.vendorId,
  entityName: p.vendorName,
  entityGstin: p.vendorGstin,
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

export function PurchaseLedger({
  vendors,
  bills,
  payments,
  deletedPayments = [],
  currentUser = null,
  companyId,
  onSavePayment,
  onDeletePayment,
  onRestorePayment,
  onPermanentDeletePayment,
}: PurchaseLedgerProps) {
  const entities: NormalizedLedgerEntitySummary[] = useMemo(() => {
    const { ledgers } = computeAllVendorLedgers(vendors, bills, payments);
    return ledgers.map((l) => ({
      entityKey: l.vendorKey,
      entityId: l.vendorId,
      entityName: l.vendorName,
      gstin: l.gstin,
      totalBilled: l.totalBilled,
      totalPaid: l.totalPaid,
      totalDue: l.totalDue,
      advanceCredit: l.advanceCredit,
      overdueAmount: l.overdueAmount,
      maxDelayDays: l.maxDelayDays,
      openDocsCount: l.openBillsCount,
      partialDocsCount: l.partialBillsCount,
      settledDocsCount: l.settledBillsCount,
      totalDocsCount: l.totalBillsCount,
      nextDueDate: l.nextDueDate,
      earliestPendingDate: l.earliestPendingDate,
      latestPaymentDate: l.latestPaymentDate,
      cycleStatus: l.cycleStatus,
      docAllocations: l.billAllocations.map((a) => ({
        docId: a.bill.id,
        docNumber: a.bill.invoice_number || a.bill.id,
        docDate: a.bill.date_of_purchase || '',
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
      payments: l.payments.map(toNormalizedVendorPayment),
    }));
  }, [vendors, bills, payments]);

  const normalizedPayments = useMemo(() => payments.map(toNormalizedVendorPayment), [payments]);
  const normalizedDeleted = useMemo(
    () => deletedPayments.map(toNormalizedVendorPayment),
    [deletedPayments]
  );

  return (
    <EntityLedger
      entities={entities}
      payments={normalizedPayments}
      deletedPayments={normalizedDeleted}
      currentUser={currentUser}
      companyId={companyId}
      copy={PURCHASE_LEDGER_COPY}
      onLoadPaymentFile={loadVendorPaymentFile}
      onSavePayment={async (p, targetEntity) => {
        await onSavePayment({
          id: p.id,
          companyId: p.companyId,
          vendorId: targetEntity.entityId,
          vendorName: targetEntity.entityName,
          vendorGstin: targetEntity.gstin || undefined,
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

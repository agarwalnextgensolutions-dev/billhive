import { useMemo } from 'react';
import {
  AppUser,
  Customer,
  CustomerPayment,
  InformalInvoice,
  InformalPurchaseBill,
  Vendor,
  VendorPayment,
} from '../types';
import {
  computeInformalCustomerLedgers,
  computeInformalVendorLedgers,
  loadInformalCustomerPaymentFile,
  loadInformalVendorPaymentFile,
} from '../utils/informalLedgerHelper';
import {
  EntityLedger,
  EntityLedgerCopy,
  NormalizedLedgerEntitySummary,
  NormalizedLedgerPayment,
} from './Ledger';

// =========================================================================
// INFORMAL SELL LEDGER (CUSTOMER PAYMENTS & DUE TRACKING — NO GST)
// =========================================================================

interface InformalSellLedgerProps {
  customers: Customer[];
  invoices: InformalInvoice[];
  payments: CustomerPayment[];
  deletedPayments?: CustomerPayment[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSavePayment: (payment: CustomerPayment) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onRestorePayment?: (id: string) => Promise<void>;
  onPermanentDeletePayment?: (id: string) => Promise<void>;
}

const INF_SELL_LEDGER_COPY: EntityLedgerCopy = {
  accent: 'indigo',
  permissionModule: 'informalSellLedger',
  headerBadge: 'Informal Receivables Ledger',
  headerTitle: 'Informal Sell Ledger & Due Tracking',
  headerSubtitle:
    'Track non-GST customer balances, nearest-due informal invoice balancing, proofs, and delays.',
  entitySingular: 'Customer',
  entityPlural: 'Customers',
  docSingular: 'Invoice',
  docPlural: 'Invoices',
  docNumberHeader: 'Invoice #',
  docDateHeader: 'Date',
  kpiDueLabel: 'Informal Receivable Due',
  kpiPaidLabel: 'Informal Payments Collected',
  kpiAdvanceHint: 'Auto-applies to next informal invoice',
  exportEntitiesLabel: 'Export Customers CSV',
  exportPaymentsLabel: 'Export Payments CSV',
  clientsCsvPrefix: 'billhive_informal_customer_ledger_',
  paymentsCsvPrefix: 'billhive_informal_sell_payments_',
  billedPaidHeader: 'Billed / Paid',
  totalBilledLabel: 'Total Billed',
  amountColumnHeader: 'Amount Received',
  excludedDocsNote: 'Cancelled/deleted informal invoices excluded',
  emptyEntitiesHint:
    'Create informal invoices or record payments to track open customer payment cycles.',
  emptyPaymentsHint: 'Record your first informal customer payment to start due balancing.',
};

const toNormCustPay = (p: CustomerPayment): NormalizedLedgerPayment => ({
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

export function InformalSellLedger({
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
}: InformalSellLedgerProps) {
  const entities: NormalizedLedgerEntitySummary[] = useMemo(() => {
    const { ledgers } = computeInformalCustomerLedgers(customers, invoices, payments);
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
      payments: l.payments.map(toNormCustPay),
    }));
  }, [customers, invoices, payments]);

  const normalizedPayments = useMemo(() => payments.map(toNormCustPay), [payments]);
  const normalizedDeleted = useMemo(() => deletedPayments.map(toNormCustPay), [deletedPayments]);

  return (
    <EntityLedger
      entities={entities}
      payments={normalizedPayments}
      deletedPayments={normalizedDeleted}
      currentUser={currentUser}
      companyId={companyId}
      copy={INF_SELL_LEDGER_COPY}
      onLoadPaymentFile={loadInformalCustomerPaymentFile}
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

// =========================================================================
// INFORMAL PURCHASE LEDGER (VENDOR PAYMENTS & DUE TRACKING — NO GST)
// =========================================================================

interface InformalPurchaseLedgerProps {
  vendors: Vendor[];
  bills: InformalPurchaseBill[];
  payments: VendorPayment[];
  deletedPayments?: VendorPayment[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSavePayment: (payment: VendorPayment) => Promise<void>;
  onDeletePayment: (id: string) => Promise<void>;
  onRestorePayment?: (id: string) => Promise<void>;
  onPermanentDeletePayment?: (id: string) => Promise<void>;
}

const INF_PURCHASE_LEDGER_COPY: EntityLedgerCopy = {
  accent: 'amber',
  permissionModule: 'informalPurchaseLedger',
  headerBadge: 'Informal Payables Ledger',
  headerTitle: 'Informal Purchase Ledger & Due Tracking',
  headerSubtitle:
    'Track non-GST vendor payables, nearest-due informal bill balancing, proofs, and delays.',
  entitySingular: 'Vendor',
  entityPlural: 'Vendors',
  docSingular: 'Bill',
  docPlural: 'Bills',
  docNumberHeader: 'Bill #',
  docDateHeader: 'Date',
  kpiDueLabel: 'Informal Payable Due',
  kpiPaidLabel: 'Informal Payments Made',
  kpiAdvanceHint: 'Auto-applies to next informal bill',
  exportEntitiesLabel: 'Export Vendors CSV',
  exportPaymentsLabel: 'Export Payments CSV',
  clientsCsvPrefix: 'billhive_informal_vendor_ledger_',
  paymentsCsvPrefix: 'billhive_informal_purchase_payments_',
  billedPaidHeader: 'Billed / Paid',
  totalBilledLabel: 'Total Billed',
  amountColumnHeader: 'Amount Paid',
  excludedDocsNote: 'Deleted informal bills excluded',
  emptyEntitiesHint:
    'Create informal bills or record vendor payments to track open payable cycles.',
  emptyPaymentsHint: 'Record your first informal vendor payment to start due balancing.',
};

const toNormVendPay = (p: VendorPayment): NormalizedLedgerPayment => ({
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

export function InformalPurchaseLedger({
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
}: InformalPurchaseLedgerProps) {
  const entities: NormalizedLedgerEntitySummary[] = useMemo(() => {
    const { ledgers } = computeInformalVendorLedgers(vendors, bills, payments);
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
        docNumber: a.bill.invoiceNumber,
        docDate: a.bill.date,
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
      payments: l.payments.map(toNormVendPay),
    }));
  }, [vendors, bills, payments]);

  const normalizedPayments = useMemo(() => payments.map(toNormVendPay), [payments]);
  const normalizedDeleted = useMemo(() => deletedPayments.map(toNormVendPay), [deletedPayments]);

  return (
    <EntityLedger
      entities={entities}
      payments={normalizedPayments}
      deletedPayments={normalizedDeleted}
      currentUser={currentUser}
      companyId={companyId}
      copy={INF_PURCHASE_LEDGER_COPY}
      onLoadPaymentFile={loadInformalVendorPaymentFile}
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

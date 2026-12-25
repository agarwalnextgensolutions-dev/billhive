import { useState, useEffect, useRef, Fragment } from 'react';
import {
  SidebarTab,
  Customer,
  CustomerPayment,
  Invoice,
  Product,
  Vendor,
  VendorPayment,
  PurchaseBill,
  InformalInvoice,
  InformalPurchaseBill,
  ExpenseProperty,
  TeamMember,
  SalaryMonthlyRecord,
  RentMonthlyRecord,
  VariableExpenseCategory,
  VariableExpenseEntry,
  ExpensePayment,
  ExpensePaymentStatus,
  MonthlyAdjustment,
  CompanyDetailsData,
  AppUser,
} from './types';
import { Login } from './components/Login';
import { Sidebar } from './components/Sidebar';
import { InvoiceDashboard } from './components/InvoiceDashboard';
import { AddCustomer } from './components/AddCustomer';
import { CurrentCustomers } from './components/CurrentCustomers';
import { NewInvoice } from './components/NewInvoice';
import { Products } from './components/Products';
import { EWayBill } from './components/EWayBill';
import { CompanyDetails } from './components/CompanyDetails';
import { AdminPanel } from './components/AdminPanel';
import { Ledger } from './components/Ledger';
import { PurchaseLedger } from './components/PurchaseLedger';
import { PurchaseBillsDashboard } from './components/PurchaseBillsDashboard';
import { NewPurchaseBill } from './components/NewPurchaseBill';
import { CurrentVendors } from './components/CurrentVendors';
import { AddVendor } from './components/AddVendor';
import { InformalSellLedger, InformalPurchaseLedger } from './components/InformalLedgers';
import { InformalSellDashboard, InformalPurchaseDashboard } from './components/InformalDashboard';
import { InformalSellInvoiceForm, InformalPurchaseBillForm } from './components/InformalDocForm';
import { ExpenseSalaryMembers, ExpenseSalaryRecords } from './components/ExpenseFixedSalary';
import { ExpenseRentProperties, ExpenseRentRecords } from './components/ExpenseFixedRent';
import { ExpenseVariableDashboard } from './components/ExpenseVariableDashboard';
import { ExpenseVariableLedger } from './components/ExpenseVariableLedger';
import { PnLDashboard } from './components/PnLDashboard';
import { CashFlowDashboard } from './components/CashFlowDashboard';
import { HiveIcon } from './components/HiveIcon';
import { supabase } from './utils/supabaseClient';
import { Menu, ShieldAlert } from 'lucide-react';
import { compareInvoiceNumbers } from './utils/invoiceHelper';
import {
  BACKFILL_EXISTING_ENTITY_DUE_TERM,
  calculateDueDateFromTerm,
} from './components/DueDatePicker';
import {
  getCurrentUserSession,
  setCurrentUserSession,
  loadUsersFromDB,
  saveUsersToDB,
  getCachedUsers,
  hydrateUsersFromRow,
  isUserAdmin,
  canUserView,
} from './utils/userHelper';
import {
  loadVendorsFromDB,
  getCachedVendors,
  hydrateVendorsFromRow,
  upsertVendor,
  softDeleteVendor,
  restoreVendor,
  permanentDeleteVendor,
} from './utils/vendorHelper';
import {
  loadPurchaseBillsFromDB,
  getCachedPurchaseBills,
  hydratePurchaseBillsFromRow,
  upsertPurchaseBill,
  softDeletePurchaseBill,
  restorePurchaseBill,
  permanentDeletePurchaseBill,
  recordBillPayment,
  savePurchaseBillsToDB,
} from './utils/purchaseBillHelper';
import {
  loadCustomerPaymentsFromDB,
  getCachedCustomerPayments,
  hydrateCustomerPaymentsFromRow,
  upsertCustomerPayment,
  softDeleteCustomerPayment,
  restoreCustomerPayment,
  permanentDeleteCustomerPayment,
  computeInvoiceStatusUpdates,
  PAYMENT_FILE_ROW_PREFIX,
} from './utils/ledgerHelper';
import {
  loadVendorPaymentsFromDB,
  getCachedVendorPayments,
  hydrateVendorPaymentsFromRow,
  upsertVendorPayment,
  softDeleteVendorPayment,
  restoreVendorPayment,
  permanentDeleteVendorPayment,
  computeAllVendorLedgers,
  computePurchaseBillStatusUpdates,
  SYSTEM_VENDOR_PAYMENTS_ROW,
  VENDOR_PAYMENT_FILE_ROW_PREFIX,
} from './utils/vendorLedgerHelper';
import {
  SYSTEM_INFORMAL_INVOICES_ROW,
  INF_INV_FILE_ROW_PREFIX,
  SYSTEM_INFORMAL_BILLS_ROW,
  INF_BILL_FILE_ROW_PREFIX,
  getCachedInformalInvoices,
  hydrateInformalInvoicesFromRow,
  loadInformalInvoicesFromDB,
  saveInformalInvoicesToDB,
  upsertInformalInvoice,
  softDeleteInformalInvoice,
  restoreInformalInvoice,
  permanentDeleteInformalInvoice,
  getCachedInformalPurchaseBills,
  hydrateInformalPurchaseBillsFromRow,
  loadInformalPurchaseBillsFromDB,
  saveInformalPurchaseBillsToDB,
  upsertInformalPurchaseBill,
  softDeleteInformalPurchaseBill,
  restoreInformalPurchaseBill,
  permanentDeleteInformalPurchaseBill,
} from './utils/informalHelper';
import {
  SYSTEM_INF_CUST_PAYMENTS_ROW,
  INF_CUST_PAY_FILE_PREFIX,
  SYSTEM_INF_VEND_PAYMENTS_ROW,
  INF_VEND_PAY_FILE_PREFIX,
  getCachedInformalCustomerPayments,
  hydrateInformalCustomerPaymentsFromRow,
  loadInformalCustomerPaymentsFromDB,
  upsertInformalCustomerPayment,
  softDeleteInformalCustomerPayment,
  restoreInformalCustomerPayment,
  permanentDeleteInformalCustomerPayment,
  computeInformalInvoiceStatusUpdates,
  getCachedInformalVendorPayments,
  hydrateInformalVendorPaymentsFromRow,
  loadInformalVendorPaymentsFromDB,
  upsertInformalVendorPayment,
  softDeleteInformalVendorPayment,
  restoreInformalVendorPayment,
  permanentDeleteInformalVendorPayment,
  computeInformalBillStatusUpdates,
} from './utils/informalLedgerHelper';
import {
  SYSTEM_EXP_PROPERTIES_ROW,
  SYSTEM_EXP_MEMBERS_ROW,
  SYSTEM_EXP_SALARY_RECORDS_ROW,
  SYSTEM_EXP_RENT_RECORDS_ROW,
  EXP_PROP_FILE_PREFIX,
  getCachedProperties,
  hydratePropertiesFromRow,
  loadPropertiesFromDB,
  upsertProperty,
  softDeleteProperty,
  restoreProperty,
  permanentDeleteProperty,
  getCachedTeamMembers,
  hydrateTeamMembersFromRow,
  loadTeamMembersFromDB,
  upsertTeamMember,
  softDeleteTeamMember,
  restoreTeamMember,
  permanentDeleteTeamMember,
  getCachedSalaryRecords,
  hydrateSalaryRecordsFromRow,
  loadSalaryRecordsFromDB,
  saveSalaryRecordsToDB,
  upsertSalaryRecord,
  softDeleteSalaryRecord,
  restoreSalaryRecord,
  permanentDeleteSalaryRecord,
  getCachedRentRecords,
  hydrateRentRecordsFromRow,
  loadRentRecordsFromDB,
  saveRentRecordsToDB,
  upsertRentRecord,
  softDeleteRentRecord,
  restoreRentRecord,
  permanentDeleteRentRecord,
  computeMissingSalaryRecords,
  computeMissingRentRecords,
} from './utils/expenseFixedHelper';
import {
  SYSTEM_EXP_VAR_ROWS,
  SYSTEM_EXP_VAR_PAY_ROWS,
  variableEntryStores,
  variablePaymentStores,
  computeVariableExpenseLedgers,
  buildAutoPaymentsForVariableEntry,
} from './utils/expenseVariableHelper';

export function App() {
  // Current user session & entity state
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => getCurrentUserSession());
  const [company, setCompany] = useState<any>(() => {
    const saved = localStorage.getItem('billhive_session');
    return saved ? JSON.parse(saved) : null;
  });

  // Core domain states
  const [activeCustomers, setActiveCustomers] = useState<Customer[]>([]);
  const [deletedCustomers, setDeletedCustomers] = useState<Customer[]>([]);
  const [activeVendors, setActiveVendors] = useState<Vendor[]>([]);
  const [deletedVendors, setDeletedVendors] = useState<Vendor[]>([]);
  const [activeInvoices, setActiveInvoices] = useState<Invoice[]>([]);
  const [deletedInvoices, setDeletedInvoices] = useState<Invoice[]>([]);
  const [activeProducts, setActiveProducts] = useState<Product[]>([]);
  const [deletedProducts, setDeletedProducts] = useState<Product[]>([]);
  const [activePurchaseBills, setActivePurchaseBills] = useState<PurchaseBill[]>([]);
  const [deletedPurchaseBills, setDeletedPurchaseBills] = useState<PurchaseBill[]>([]);
  const [activeCustomerPayments, setActiveCustomerPayments] = useState<CustomerPayment[]>([]);
  const [deletedCustomerPayments, setDeletedCustomerPayments] = useState<CustomerPayment[]>([]);
  const [activeVendorPayments, setActiveVendorPayments] = useState<VendorPayment[]>([]);
  const [deletedVendorPayments, setDeletedVendorPayments] = useState<VendorPayment[]>([]);
  const [activeInformalInvoices, setActiveInformalInvoices] = useState<InformalInvoice[]>([]);
  const [deletedInformalInvoices, setDeletedInformalInvoices] = useState<InformalInvoice[]>([]);
  const [activeInformalBills, setActiveInformalBills] = useState<InformalPurchaseBill[]>([]);
  const [deletedInformalBills, setDeletedInformalBills] = useState<InformalPurchaseBill[]>([]);
  const [activeInformalCustomerPayments, setActiveInformalCustomerPayments] = useState<CustomerPayment[]>([]);
  const [deletedInformalCustomerPayments, setDeletedInformalCustomerPayments] = useState<CustomerPayment[]>([]);
  const [activeInformalVendorPayments, setActiveInformalVendorPayments] = useState<VendorPayment[]>([]);
  const [deletedInformalVendorPayments, setDeletedInformalVendorPayments] = useState<VendorPayment[]>([]);

  // Expense Module States (Fixed + Variable)
  const [activeExpProperties, setActiveExpProperties] = useState<ExpenseProperty[]>([]);
  const [deletedExpProperties, setDeletedExpProperties] = useState<ExpenseProperty[]>([]);
  const [activeTeamMembers, setActiveTeamMembers] = useState<TeamMember[]>([]);
  const [deletedTeamMembers, setDeletedTeamMembers] = useState<TeamMember[]>([]);
  const [activeSalaryRecords, setActiveSalaryRecords] = useState<SalaryMonthlyRecord[]>([]);
  const [deletedSalaryRecords, setDeletedSalaryRecords] = useState<SalaryMonthlyRecord[]>([]);
  const [activeRentRecords, setActiveRentRecords] = useState<RentMonthlyRecord[]>([]);
  const [deletedRentRecords, setDeletedRentRecords] = useState<RentMonthlyRecord[]>([]);

  const emptyVarEntries = (): Record<VariableExpenseCategory, VariableExpenseEntry[]> => ({
    labour: [],
    transportation: [],
    electricity: [],
    others: [],
  });
  const emptyVarPayments = (): Record<VariableExpenseCategory, ExpensePayment[]> => ({
    labour: [],
    transportation: [],
    electricity: [],
    others: [],
  });
  const [activeVarEntries, setActiveVarEntries] = useState(emptyVarEntries);
  const [deletedVarEntries, setDeletedVarEntries] = useState(emptyVarEntries);
  const [activeVarPayments, setActiveVarPayments] = useState(emptyVarPayments);
  const [deletedVarPayments, setDeletedVarPayments] = useState(emptyVarPayments);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(false);

  // Tab navigation & right sidebar collapse toggle
  const [currentTab, setCurrentTab] = useState<SidebarTab>('invoicing-dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const isPoppingHistoryRef = useRef(false);

  // Sync browser Back/Forward navigation across tabs seamlessly
  useEffect(() => {
    try {
      if (!window.history.state || !window.history.state.tab) {
        window.history.replaceState({ tab: currentTab }, '', `#${currentTab}`);
      }
    } catch {
      // ignore
    }

    const handlePopState = (e: PopStateEvent) => {
      const targetTab = e.state?.tab as SidebarTab | undefined;
      if (targetTab) {
        isPoppingHistoryRef.current = true;
        setEditingCustomer(null);
        setEditingVendor(null);
        setEditingInvoice(null);
        setEditingPurchaseBill(null);
        setEditingInformalInvoice(null);
        setEditingInformalBill(null);
        setCurrentTab(targetTab);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
      return;
    }
    try {
      if (window.history.state?.tab !== currentTab) {
        window.history.pushState({ tab: currentTab }, '', `#${currentTab}`);
      }
    } catch {
      // ignore
    }
  }, [currentTab]);

  // Edit Buffer States
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editingPurchaseBill, setEditingPurchaseBill] = useState<PurchaseBill | null>(null);
  const [editingInformalInvoice, setEditingInformalInvoice] = useState<InformalInvoice | null>(null);
  const [editingInformalBill, setEditingInformalBill] = useState<InformalPurchaseBill | null>(null);

  const isAdmin = isUserAdmin(currentUser);

  // Set the tab depending on company setup completion status on login/refresh
  useEffect(() => {
    if (company && currentUser) {
      if (!company.is_setup_completed && canUserView(currentUser, 'companyDetails')) {
        setCurrentTab('company-details');
      }
    }
  }, [company?.id, company?.is_setup_completed]);

  // Tab guard based on user permissions
  useEffect(() => {
    if (!currentUser) return;

    if (currentTab === 'admin-panel' && !isAdmin && !canUserView(currentUser, 'userManagement')) {
      setCurrentTab('invoicing-dashboard');
    } else if (currentTab === 'pnl-dashboard' && !canUserView(currentUser, 'pnlDashboard')) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (currentTab === 'cash-flow-dashboard' && !canUserView(currentUser, 'cashFlowDashboard')) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (currentTab === 'sell-ledger' && !canUserView(currentUser, 'ledger')) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
      else if (canUserView(currentUser, 'customers')) setCurrentTab('current-customers');
      else if (canUserView(currentUser, 'product')) setCurrentTab('current-products');
    } else if (
      (currentTab === 'invoicing-dashboard' || currentTab === 'new-invoice') &&
      !canUserView(currentUser, 'invoicing')
    ) {
      if (canUserView(currentUser, 'customers')) setCurrentTab('current-customers');
      else if (canUserView(currentUser, 'product')) setCurrentTab('current-products');
      else if (canUserView(currentUser, 'ewayBill')) setCurrentTab('eway-bill');
      else if (canUserView(currentUser, 'companyDetails')) setCurrentTab('company-details');
    } else if (
      (currentTab === 'current-customers' || currentTab === 'add-customer') &&
      !canUserView(currentUser, 'customers')
    ) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
      else if (canUserView(currentUser, 'product')) setCurrentTab('current-products');
    } else if (
      (currentTab === 'current-products' || currentTab === 'add-product') &&
      !canUserView(currentUser, 'product')
    ) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (currentTab === 'purchase-ledger' && !canUserView(currentUser, 'purchaseLedger')) {
      if (canUserView(currentUser, 'purchaseBilling')) setCurrentTab('purchase-bills-dashboard');
      else if (canUserView(currentUser, 'vendors')) setCurrentTab('current-vendors');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'purchase-bills-dashboard' ||
        currentTab === 'purchase-billing' ||
        currentTab === 'new-purchase-bill') &&
      !canUserView(currentUser, 'purchaseBilling')
    ) {
      if (canUserView(currentUser, 'vendors')) setCurrentTab('current-vendors');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'current-vendors' || currentTab === 'add-vendor') &&
      !canUserView(currentUser, 'vendors')
    ) {
      if (canUserView(currentUser, 'purchaseBilling')) setCurrentTab('purchase-bills-dashboard');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      currentTab === 'informal-sell-ledger' &&
      !canUserView(currentUser, 'informalSellLedger')
    ) {
      if (canUserView(currentUser, 'informalSellInvoicing')) setCurrentTab('informal-invoicing-dashboard');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'informal-invoicing-dashboard' || currentTab === 'new-informal-invoice') &&
      !canUserView(currentUser, 'informalSellInvoicing')
    ) {
      if (canUserView(currentUser, 'informalSellLedger')) setCurrentTab('informal-sell-ledger');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      currentTab === 'informal-purchase-ledger' &&
      !canUserView(currentUser, 'informalPurchaseLedger')
    ) {
      if (canUserView(currentUser, 'informalPurchaseBilling')) setCurrentTab('informal-purchase-bills-dashboard');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'informal-purchase-bills-dashboard' ||
        currentTab === 'new-informal-purchase-bill') &&
      !canUserView(currentUser, 'informalPurchaseBilling')
    ) {
      if (canUserView(currentUser, 'informalPurchaseLedger')) setCurrentTab('informal-purchase-ledger');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'expense-salary-records' || currentTab === 'expense-salary-members') &&
      !canUserView(currentUser, 'expenseSalary')
    ) {
      if (canUserView(currentUser, 'expenseRent')) setCurrentTab('expense-rent-records');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'expense-rent-records' || currentTab === 'expense-rent-properties') &&
      !canUserView(currentUser, 'expenseRent')
    ) {
      if (canUserView(currentUser, 'expenseSalary')) setCurrentTab('expense-salary-records');
      else if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'expense-labour-ledger' || currentTab === 'expense-labour-dashboard') &&
      !canUserView(currentUser, 'expenseLabour')
    ) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'expense-transport-ledger' || currentTab === 'expense-transport-dashboard') &&
      !canUserView(currentUser, 'expenseTransportation')
    ) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'expense-electricity-ledger' ||
        currentTab === 'expense-electricity-dashboard') &&
      !canUserView(currentUser, 'expenseElectricity')
    ) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (
      (currentTab === 'expense-others-ledger' || currentTab === 'expense-others-dashboard') &&
      !canUserView(currentUser, 'expenseOthers')
    ) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (currentTab === 'eway-bill' && !canUserView(currentUser, 'ewayBill')) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    } else if (currentTab === 'company-details' && !canUserView(currentUser, 'companyDetails')) {
      if (canUserView(currentUser, 'invoicing')) setCurrentTab('invoicing-dashboard');
    }
  }, [currentUser, currentTab, isAdmin]);

  // Load data from DB when logged-in company changes (cache-first + parallel fetch)
  useEffect(() => {
    if (!company) {
      setActiveCustomers([]);
      setDeletedCustomers([]);
      setActiveVendors([]);
      setDeletedVendors([]);
      setActivePurchaseBills([]);
      setDeletedPurchaseBills([]);
      setActiveCustomerPayments([]);
      setDeletedCustomerPayments([]);
      setActiveVendorPayments([]);
      setDeletedVendorPayments([]);
      setActiveInformalInvoices([]);
      setDeletedInformalInvoices([]);
      setActiveInformalBills([]);
      setDeletedInformalBills([]);
      setActiveInformalCustomerPayments([]);
      setDeletedInformalCustomerPayments([]);
      setActiveInformalVendorPayments([]);
      setDeletedInformalVendorPayments([]);
      setActiveExpProperties([]);
      setDeletedExpProperties([]);
      setActiveTeamMembers([]);
      setDeletedTeamMembers([]);
      setActiveSalaryRecords([]);
      setDeletedSalaryRecords([]);
      setActiveRentRecords([]);
      setDeletedRentRecords([]);
      setActiveVarEntries({ labour: [], transportation: [], electricity: [], others: [] });
      setDeletedVarEntries({ labour: [], transportation: [], electricity: [], others: [] });
      setActiveVarPayments({ labour: [], transportation: [], electricity: [], others: [] });
      setDeletedVarPayments({ labour: [], transportation: [], electricity: [], others: [] });
      setActiveInvoices([]);
      setDeletedInvoices([]);
      setActiveProducts([]);
      setDeletedProducts([]);
      return;
    }

    const coreCacheKey = `billhive_core_cache_${company.id}`;
    let hasWarmCache = false;

    // 1. Instant synchronous hydration from localStorage caches (0ms perceived load)
    try {
      const cachedCoreRaw = localStorage.getItem(coreCacheKey);
      if (cachedCoreRaw) {
        const cachedCore = JSON.parse(cachedCoreRaw);
        if (cachedCore) {
          setActiveCustomers(cachedCore.activeCustomers || []);
          setDeletedCustomers(cachedCore.deletedCustomers || []);
          setActiveProducts(cachedCore.activeProducts || []);
          setDeletedProducts(cachedCore.deletedProducts || []);
          setActiveInvoices(cachedCore.activeInvoices || []);
          setDeletedInvoices(cachedCore.deletedInvoices || []);
          hasWarmCache = true;
        }
      }
      const cachedVendors = getCachedVendors();
      if (cachedVendors) {
        setActiveVendors(cachedVendors.active);
        setDeletedVendors(cachedVendors.deleted);
      }
      const cachedBills = getCachedPurchaseBills();
      if (cachedBills) {
        setActivePurchaseBills(cachedBills.active);
        setDeletedPurchaseBills(cachedBills.deleted);
      }
      const cachedPayments = getCachedCustomerPayments();
      if (cachedPayments) {
        setActiveCustomerPayments(cachedPayments.active);
        setDeletedCustomerPayments(cachedPayments.deleted);
      }
      const cachedVendorPayments = getCachedVendorPayments();
      if (cachedVendorPayments) {
        setActiveVendorPayments(cachedVendorPayments.active);
        setDeletedVendorPayments(cachedVendorPayments.deleted);
      }
      const cachedInfInvoices = getCachedInformalInvoices();
      if (cachedInfInvoices) {
        setActiveInformalInvoices(cachedInfInvoices.active);
        setDeletedInformalInvoices(cachedInfInvoices.deleted);
      }
      const cachedInfBills = getCachedInformalPurchaseBills();
      if (cachedInfBills) {
        setActiveInformalBills(cachedInfBills.active);
        setDeletedInformalBills(cachedInfBills.deleted);
      }
      const cachedInfCustPay = getCachedInformalCustomerPayments();
      if (cachedInfCustPay) {
        setActiveInformalCustomerPayments(cachedInfCustPay.active);
        setDeletedInformalCustomerPayments(cachedInfCustPay.deleted);
      }
      const cachedInfVendPay = getCachedInformalVendorPayments();
      if (cachedInfVendPay) {
        setActiveInformalVendorPayments(cachedInfVendPay.active);
        setDeletedInformalVendorPayments(cachedInfVendPay.deleted);
      }
      const cachedProps = getCachedProperties();
      if (cachedProps) {
        setActiveExpProperties(cachedProps.active);
        setDeletedExpProperties(cachedProps.deleted);
      }
      const cachedMembers = getCachedTeamMembers();
      if (cachedMembers) {
        setActiveTeamMembers(cachedMembers.active);
        setDeletedTeamMembers(cachedMembers.deleted);
      }
      const cachedSal = getCachedSalaryRecords();
      if (cachedSal) {
        setActiveSalaryRecords(cachedSal.active);
        setDeletedSalaryRecords(cachedSal.deleted);
      }
      const cachedRent = getCachedRentRecords();
      if (cachedRent) {
        setActiveRentRecords(cachedRent.active);
        setDeletedRentRecords(cachedRent.deleted);
      }
      for (const cat of ['labour', 'transportation', 'electricity', 'others'] as VariableExpenseCategory[]) {
        const ce = variableEntryStores[cat].getCached();
        if (ce) {
          setActiveVarEntries((prev) => ({ ...prev, [cat]: ce.active }));
          setDeletedVarEntries((prev) => ({ ...prev, [cat]: ce.deleted }));
        }
        const cp = variablePaymentStores[cat].getCached();
        if (cp) {
          setActiveVarPayments((prev) => ({ ...prev, [cat]: cp.active }));
          setDeletedVarPayments((prev) => ({ ...prev, [cat]: cp.deleted }));
        }
      }
      const cachedUsers = getCachedUsers();
      if (cachedUsers) {
        setUsers(cachedUsers);
      }
    } catch {
      // ignore malformed cache
    }

    let cancelled = false;

    const fetchData = async () => {
      if (!hasWarmCache) setLoading(true);
      try {
        // Consolidated single query for customers + system metadata rows (excluding heavy bill attachment rows)
        // Executed in parallel with products and lean invoices (excluding heavy pdf_data blobs)
        const [custRes, prodRes, invRes] = await Promise.all([
          supabase
            .from('customers')
            .select('*')
            .eq('company_id', company.id)
            .not('company_name', 'like', '__SYSTEM_BILL_FILE_%')
            .not('company_name', 'like', `${PAYMENT_FILE_ROW_PREFIX}%`)
            .not('company_name', 'like', `${VENDOR_PAYMENT_FILE_ROW_PREFIX}%`)
            .not('company_name', 'like', `${INF_INV_FILE_ROW_PREFIX}%`)
            .not('company_name', 'like', `${INF_BILL_FILE_ROW_PREFIX}%`)
            .not('company_name', 'like', `${INF_CUST_PAY_FILE_PREFIX}%`)
            .not('company_name', 'like', `${INF_VEND_PAY_FILE_PREFIX}%`)
            .not('company_name', 'like', '__SYSTEM_EXP_FILE__%')
            .not('company_name', 'like', '__SYSTEM_EXP_PAYFILE__%')
            .order('created_at', { ascending: false }),
          supabase
            .from('products')
            .select('*')
            .eq('company_id', company.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('invoices')
            .select(
              'id, invoice_number, date, customer_name, customer_id, amount, status, payment_mode, eway_bill_no, delivery_note, reference_number, reference_date, dispatch_doc_no, dispatch_through, destination, terms_of_delivery, billing_address, shipping_address, items, tax_cgst, tax_sgst, tax_igst'
            )
            .eq('company_id', company.id)
            .order('created_at', { ascending: false }),
        ]);

        if (cancelled) return;
        if (custRes.error) throw custRes.error;
        if (prodRes.error) throw prodRes.error;
        if (invRes.error) throw invRes.error;

        const allCustomerRows = custRes.data || [];
        const usersRow = allCustomerRows.find((r: any) => r.company_name === '__SYSTEM_USERS__');
        const vendorsRow = allCustomerRows.find((r: any) => r.company_name === '__SYSTEM_VENDORS__');
        const billsRow = allCustomerRows.find((r: any) => r.company_name === '__SYSTEM_PURCHASE_BILLS__');
        const paymentsRow = allCustomerRows.find((r: any) => r.company_name === '__SYSTEM_CUSTOMER_PAYMENTS__');
        const vendorPaymentsRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_VENDOR_PAYMENTS_ROW);
        const informalInvoicesRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_INFORMAL_INVOICES_ROW);
        const informalBillsRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_INFORMAL_BILLS_ROW);
        const infCustPayRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_INF_CUST_PAYMENTS_ROW);
        const infVendPayRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_INF_VEND_PAYMENTS_ROW);
        const expPropsRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_EXP_PROPERTIES_ROW);
        const expMembersRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_EXP_MEMBERS_ROW);
        const expSalRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_EXP_SALARY_RECORDS_ROW);
        const expRentRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_EXP_RENT_RECORDS_ROW);
        const varSystemNames = new Set([
          ...Object.values(SYSTEM_EXP_VAR_ROWS),
          ...Object.values(SYSTEM_EXP_VAR_PAY_ROWS),
        ]);
        const regularCustomers = allCustomerRows.filter(
          (r: any) =>
            r.company_name !== '__SYSTEM_USERS__' &&
            r.company_name !== '__SYSTEM_VENDORS__' &&
            r.company_name !== '__SYSTEM_PURCHASE_BILLS__' &&
            r.company_name !== '__SYSTEM_CUSTOMER_PAYMENTS__' &&
            r.company_name !== SYSTEM_VENDOR_PAYMENTS_ROW &&
            r.company_name !== SYSTEM_INFORMAL_INVOICES_ROW &&
            r.company_name !== SYSTEM_INFORMAL_BILLS_ROW &&
            r.company_name !== SYSTEM_INF_CUST_PAYMENTS_ROW &&
            r.company_name !== SYSTEM_INF_VEND_PAYMENTS_ROW &&
            r.company_name !== SYSTEM_EXP_PROPERTIES_ROW &&
            r.company_name !== SYSTEM_EXP_MEMBERS_ROW &&
            r.company_name !== SYSTEM_EXP_SALARY_RECORDS_ROW &&
            r.company_name !== SYSTEM_EXP_RENT_RECORDS_ROW &&
            !varSystemNames.has(r.company_name)
        );

        const mappedCustomers: Customer[] = regularCustomers.map((c: any) => ({
          id: c.id,
          companyName: c.company_name,
          address: c.addresses?.[0]?.line1 || '',
          state: c.addresses?.[0]?.state || '',
          gstin: c.addresses?.[0]?.gstin || '',
          dueTerm: c.bank_details?._dueTerm || BACKFILL_EXISTING_ENTITY_DUE_TERM,
          dueTermDays: c.bank_details?._dueTermDays
            ? Number(c.bank_details._dueTermDays)
            : undefined,
          addresses: c.addresses || [],
          bankDetails: c.bank_details || { bankName: '', accountNumber: '', branch: '', ifscCode: '' },
          spocDetails: c.spoc_details?.[0] || { name: '', email: '', mobileNumber: '' },
          pocs: c.spoc_details || [],
        }));

        const nextActiveCustomers = mappedCustomers.filter((c) => !c.bankDetails?._deleted?.isDeleted);
        const nextDeletedCustomers = mappedCustomers.filter((c) => !!c.bankDetails?._deleted?.isDeleted);
        setActiveCustomers(nextActiveCustomers);
        setDeletedCustomers(nextDeletedCustomers);

        const mappedProducts: Product[] = (prodRes.data || []).map((p: any) => ({
          id: p.id,
          name: p.name,
          sku: p.sku || '',
          hsnCode: p.hsn_code,
          description: p.description || '',
          parameters: p.parameters,
          price: Number(p.price),
          gstRate: Number(p.gst_rate),
          unit: p.unit,
        }));

        const nextActiveProducts = mappedProducts.filter((p) => !p.parameters?._deleted?.isDeleted);
        const nextDeletedProducts = mappedProducts.filter((p) => !!p.parameters?._deleted?.isDeleted);
        setActiveProducts(nextActiveProducts);
        setDeletedProducts(nextDeletedProducts);

        const mappedInvoices: Invoice[] = (invRes.data || []).map((inv: any) => ({
          id: inv.id,
          invoiceNumber: inv.invoice_number,
          customerName: inv.customer_name,
          customerId: inv.customer_id || undefined,
          amount: Number(inv.amount),
          date: inv.date,
          dueDate: inv.billing_address?._dueDate || undefined,
          dueTerm: inv.billing_address?._dueTerm || undefined,
          state: inv.shipping_address?.state || '',
          status: inv.status,
          paymentMode: inv.payment_mode || undefined,
          ewayBillNo: inv.eway_bill_no || undefined,
          deliveryNote: inv.delivery_note || undefined,
          referenceNumber: inv.reference_number || undefined,
          referenceDate: inv.reference_date || undefined,
          dispatchDocNo: inv.dispatch_doc_no || undefined,
          dispatchThrough: inv.dispatch_through || undefined,
          destination: inv.destination || undefined,
          termsOfDelivery: inv.terms_of_delivery || undefined,
          shipToAddress: inv.shipping_address || undefined,
          billingAddress: inv.billing_address || undefined,
          items: inv.items || [],
          taxCgst: Number(inv.tax_cgst || 0),
          taxSgst: Number(inv.tax_sgst || 0),
          taxIgst: Number(inv.tax_igst || 0),
        }));

        const sortedInvoices = mappedInvoices.sort((a, b) => compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber));
        const nextActiveInvoices = sortedInvoices.filter(
          (inv) => !inv.billingAddress?._deleted?.isDeleted && inv.status !== 'Deleted'
        );
        const nextDeletedInvoices = sortedInvoices.filter(
          (inv) => !!inv.billingAddress?._deleted?.isDeleted || inv.status === 'Deleted'
        );
        setActiveInvoices(nextActiveInvoices);
        setDeletedInvoices(nextDeletedInvoices);

        // Save lean core snapshot to localStorage for instant future reloads
        try {
          localStorage.setItem(
            coreCacheKey,
            JSON.stringify({
              activeCustomers: nextActiveCustomers,
              deletedCustomers: nextDeletedCustomers,
              activeProducts: nextActiveProducts,
              deletedProducts: nextDeletedProducts,
              activeInvoices: nextActiveInvoices,
              deletedInvoices: nextDeletedInvoices,
            })
          );
        } catch {
          // ignore storage quota errors
        }

        // Hydrate Users, Vendors, and Purchase Bills from the already-fetched rows (or init if missing)
        const initTasks: Promise<void>[] = [];
        if (usersRow) {
          setUsers(hydrateUsersFromRow(usersRow));
        } else {
          initTasks.push(loadUsersFromDB(company.id).then((loaded) => setUsers(loaded)));
        }

        if (vendorsRow) {
          const { active, deleted } = hydrateVendorsFromRow(vendorsRow, company.id);
          setActiveVendors(active);
          setDeletedVendors(deleted);
        } else {
          initTasks.push(
            loadVendorsFromDB(company.id).then(({ active, deleted }) => {
              setActiveVendors(active);
              setDeletedVendors(deleted);
            })
          );
        }

        if (billsRow) {
          const { active, deleted } = hydratePurchaseBillsFromRow(billsRow, company.id);
          setActivePurchaseBills(active);
          setDeletedPurchaseBills(deleted);
        } else {
          initTasks.push(
            loadPurchaseBillsFromDB(company.id).then(({ active, deleted }) => {
              setActivePurchaseBills(active);
              setDeletedPurchaseBills(deleted);
            })
          );
        }

        if (paymentsRow) {
          const { active, deleted } = hydrateCustomerPaymentsFromRow(paymentsRow, company.id);
          setActiveCustomerPayments(active);
          setDeletedCustomerPayments(deleted);
        } else {
          initTasks.push(
            loadCustomerPaymentsFromDB(company.id).then(({ active, deleted }) => {
              setActiveCustomerPayments(active);
              setDeletedCustomerPayments(deleted);
            })
          );
        }

        if (vendorPaymentsRow) {
          const { active, deleted } = hydrateVendorPaymentsFromRow(vendorPaymentsRow, company.id);
          setActiveVendorPayments(active);
          setDeletedVendorPayments(deleted);
        } else {
          initTasks.push(
            loadVendorPaymentsFromDB(company.id).then(({ active, deleted }) => {
              setActiveVendorPayments(active);
              setDeletedVendorPayments(deleted);
            })
          );
        }

        if (informalInvoicesRow) {
          const { active, deleted } = hydrateInformalInvoicesFromRow(informalInvoicesRow, company.id);
          setActiveInformalInvoices(active);
          setDeletedInformalInvoices(deleted);
        } else {
          initTasks.push(
            loadInformalInvoicesFromDB(company.id).then(({ active, deleted }) => {
              setActiveInformalInvoices(active);
              setDeletedInformalInvoices(deleted);
            })
          );
        }

        if (informalBillsRow) {
          const { active, deleted } = hydrateInformalPurchaseBillsFromRow(informalBillsRow, company.id);
          setActiveInformalBills(active);
          setDeletedInformalBills(deleted);
        } else {
          initTasks.push(
            loadInformalPurchaseBillsFromDB(company.id).then(({ active, deleted }) => {
              setActiveInformalBills(active);
              setDeletedInformalBills(deleted);
            })
          );
        }

        if (infCustPayRow) {
          const { active, deleted } = hydrateInformalCustomerPaymentsFromRow(infCustPayRow, company.id);
          setActiveInformalCustomerPayments(active);
          setDeletedInformalCustomerPayments(deleted);
        } else {
          initTasks.push(
            loadInformalCustomerPaymentsFromDB(company.id).then(({ active, deleted }) => {
              setActiveInformalCustomerPayments(active);
              setDeletedInformalCustomerPayments(deleted);
            })
          );
        }

        if (infVendPayRow) {
          const { active, deleted } = hydrateInformalVendorPaymentsFromRow(infVendPayRow, company.id);
          setActiveInformalVendorPayments(active);
          setDeletedInformalVendorPayments(deleted);
        } else {
          initTasks.push(
            loadInformalVendorPaymentsFromDB(company.id).then(({ active, deleted }) => {
              setActiveInformalVendorPayments(active);
              setDeletedInformalVendorPayments(deleted);
            })
          );
        }

        // Fixed Expense hydration + Monthly Auto-Sync
        let loadedProps: ExpenseProperty[] = [];
        let loadedMembers: TeamMember[] = [];
        let loadedSalAll: SalaryMonthlyRecord[] = [];
        let loadedRentAll: RentMonthlyRecord[] = [];

        if (expPropsRow) {
          const res = hydratePropertiesFromRow(expPropsRow, company.id);
          loadedProps = res.active;
          setActiveExpProperties(res.active);
          setDeletedExpProperties(res.deleted);
        } else {
          initTasks.push(
            loadPropertiesFromDB(company.id).then((res) => {
              loadedProps = res.active;
              setActiveExpProperties(res.active);
              setDeletedExpProperties(res.deleted);
            })
          );
        }

        if (expMembersRow) {
          const res = hydrateTeamMembersFromRow(expMembersRow, company.id);
          loadedMembers = res.active;
          setActiveTeamMembers(res.active);
          setDeletedTeamMembers(res.deleted);
        } else {
          initTasks.push(
            loadTeamMembersFromDB(company.id).then((res) => {
              loadedMembers = res.active;
              setActiveTeamMembers(res.active);
              setDeletedTeamMembers(res.deleted);
            })
          );
        }

        if (expSalRow) {
          const res = hydrateSalaryRecordsFromRow(expSalRow, company.id);
          loadedSalAll = res.all;
          setActiveSalaryRecords(res.active);
          setDeletedSalaryRecords(res.deleted);
        } else {
          initTasks.push(
            loadSalaryRecordsFromDB(company.id).then((res) => {
              loadedSalAll = res.all;
              setActiveSalaryRecords(res.active);
              setDeletedSalaryRecords(res.deleted);
            })
          );
        }

        if (expRentRow) {
          const res = hydrateRentRecordsFromRow(expRentRow, company.id);
          loadedRentAll = res.all;
          setActiveRentRecords(res.active);
          setDeletedRentRecords(res.deleted);
        } else {
          initTasks.push(
            loadRentRecordsFromDB(company.id).then((res) => {
              loadedRentAll = res.all;
              setActiveRentRecords(res.active);
              setDeletedRentRecords(res.deleted);
            })
          );
        }

        for (const cat of ['labour', 'transportation', 'electricity', 'others'] as VariableExpenseCategory[]) {
          const eRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_EXP_VAR_ROWS[cat]);
          if (eRow) {
            const res = variableEntryStores[cat].hydrateFromRow(eRow, company.id);
            setActiveVarEntries((prev) => ({ ...prev, [cat]: res.active }));
            setDeletedVarEntries((prev) => ({ ...prev, [cat]: res.deleted }));
          } else {
            initTasks.push(
              variableEntryStores[cat].loadFromDB(company.id).then((res) => {
                setActiveVarEntries((prev) => ({ ...prev, [cat]: res.active }));
                setDeletedVarEntries((prev) => ({ ...prev, [cat]: res.deleted }));
              })
            );
          }

          const pRow = allCustomerRows.find((r: any) => r.company_name === SYSTEM_EXP_VAR_PAY_ROWS[cat]);
          if (pRow) {
            const res = variablePaymentStores[cat].hydrateFromRow(pRow, company.id);
            setActiveVarPayments((prev) => ({ ...prev, [cat]: res.active }));
            setDeletedVarPayments((prev) => ({ ...prev, [cat]: res.deleted }));
          } else {
            initTasks.push(
              variablePaymentStores[cat].loadFromDB(company.id).then((res) => {
                setActiveVarPayments((prev) => ({ ...prev, [cat]: res.active }));
                setDeletedVarPayments((prev) => ({ ...prev, [cat]: res.deleted }));
              })
            );
          }
        }

        if (initTasks.length > 0) {
          await Promise.all(initTasks);
        }

        // Auto-materialize missing monthly Salary & Rent records up to current month
        const missingSalaries = computeMissingSalaryRecords(
          loadedMembers,
          loadedSalAll,
          loadedProps,
          company.id
        );
        if (missingSalaries.length > 0) {
          const mergedSal = [...loadedSalAll, ...missingSalaries];
          await saveSalaryRecordsToDB(mergedSal, company.id);
          setActiveSalaryRecords(mergedSal.filter((r) => !r._deleted?.isDeleted));
        }

        const missingRents = computeMissingRentRecords(loadedProps, loadedRentAll, company.id);
        if (missingRents.length > 0) {
          const mergedRent = [...loadedRentAll, ...missingRents];
          await saveRentRecordsToDB(mergedRent, company.id);
          setActiveRentRecords(mergedRent.filter((r) => !r._deleted?.isDeleted));
        }
      } catch (err: any) {
        console.error('Error fetching database tables:', err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [company?.id]);

  // Keep lean localStorage snapshot in sync whenever in-memory core records change
  useEffect(() => {
    if (!company?.id || loading) return;
    try {
      localStorage.setItem(
        `billhive_core_cache_${company.id}`,
        JSON.stringify({
          activeCustomers,
          deletedCustomers,
          activeProducts,
          deletedProducts,
          activeInvoices,
          deletedInvoices,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    company?.id,
    loading,
    activeCustomers,
    deletedCustomers,
    activeProducts,
    deletedProducts,
    activeInvoices,
    deletedInvoices,
  ]);

  // Authentication controllers
  const handleLogin = (user: AppUser, companyRecord: any) => {
    setCurrentUser(user);
    setCompany(companyRecord);
    setCurrentUserSession(user);
    localStorage.setItem('billhive_session', JSON.stringify(companyRecord));
  };

  const handleLogout = () => {
    if (confirm('Are you sure you want to log out of BillHive?')) {
      setCurrentUser(null);
      setCompany(null);
      setCurrentUserSession(null);
      localStorage.removeItem('billhive_session');
      setCurrentTab('invoicing-dashboard');
    }
  };

  const handleSaveCompanyDetails = async (details: CompanyDetailsData) => {
    if (!company) return;

    const updatedFields = {
      trade_name: details.tradeName,
      business_subtitle: details.businessSubtitle || null,
      legal_name: details.legalName,
      company_phone: details.phone,
      company_email: details.email,
      gstin: details.gstin,
      pan: details.pan || (details.gstin.length >= 12 ? details.gstin.substring(2, 12) : ''),
      website: details.website || null,
      logo: details.logo || null,
      addresses: details.addresses,
      bank_name: details.bankDetails.bankName,
      account_number: details.bankDetails.accountNumber,
      branch: details.bankDetails.branch,
      ifsc_code: details.bankDetails.ifscCode,
      is_setup_completed: true,
    };

    const { data, error } = await supabase
      .from('companies')
      .update(updatedFields)
      .eq('id', company.id)
      .select()
      .single();

    if (error) {
      throw new Error(error.message);
    }

    setCompany(data);
    localStorage.setItem('billhive_session', JSON.stringify(data));
  };

  // Customer handlers
  const handleSaveCustomer = async (customer: Customer) => {
    if (!company) return;

    const dbFields = {
      company_id: company.id,
      company_name: customer.companyName,
      addresses: customer.addresses,
      bank_details: customer.bankDetails,
      spoc_details: customer.pocs || [],
    };

    try {
      if (customer.id && !customer.id.startsWith('new-')) {
        const { error } = await supabase.from('customers').update(dbFields).eq('id', customer.id);
        if (error) throw error;
        setActiveCustomers((prev) => prev.map((c) => (c.id === customer.id ? customer : c)));
        alert(`Customer ${customer.companyName} updated successfully!`);
      } else {
        const { data, error } = await supabase.from('customers').insert([dbFields]).select().single();
        if (error) throw error;
        const savedCustomer: Customer = {
          ...customer,
          id: data?.id || customer.id,
        };
        setActiveCustomers((prev) => [savedCustomer, ...prev]);
        alert(`Customer ${customer.companyName} registered successfully!`);
      }
    } catch (err: any) {
      alert(`Error saving customer: ${err.message}`);
    }

    setEditingCustomer(null);
    setCurrentTab('current-customers');
  };

  const handleEditCustomerClick = (customer: Customer) => {
    setEditingCustomer(customer);
    setCurrentTab('add-customer');
  };

  // Customer Soft-Delete
  const handleDeleteCustomer = async (id: string) => {
    if (!confirm('Are you sure you want to delete this customer?')) return;
    try {
      const target = activeCustomers.find((c) => c.id === id);
      const delMeta = {
        isDeleted: true,
        deletedAt: new Date().toISOString(),
        deletedBy: currentUser?.name || currentUser?.username || 'User',
      };
      const updatedBankDetails = { ...(target?.bankDetails || {}), _deleted: delMeta };

      const { error } = await supabase
        .from('customers')
        .update({ bank_details: updatedBankDetails })
        .eq('id', id);

      if (error) throw error;
      if (target) {
        setActiveCustomers((prev) => prev.filter((c) => c.id !== id));
        setDeletedCustomers((prev) => [{ ...target, bankDetails: updatedBankDetails }, ...prev]);
      }
      alert(`Customer moved to Deleted Items. Admin can restore or permanently erase it.`);
    } catch (err: any) {
      alert(`Error deleting customer: ${err.message}`);
    }
  };

  // Customer Restore (Admin only)
  const handleRestoreCustomer = async (id: string) => {
    try {
      const target = deletedCustomers.find((c) => c.id === id);
      const updatedBankDetails = { ...(target?.bankDetails || {}) };
      delete (updatedBankDetails as any)._deleted;

      const { error } = await supabase
        .from('customers')
        .update({ bank_details: updatedBankDetails })
        .eq('id', id);

      if (error) throw error;
      if (target) {
        setDeletedCustomers((prev) => prev.filter((c) => c.id !== id));
        setActiveCustomers((prev) => [{ ...target, bankDetails: updatedBankDetails }, ...prev]);
      }
      alert(`Customer restored to active records!`);
    } catch (err: any) {
      alert(`Error restoring customer: ${err.message}`);
    }
  };

  // Customer Permanent Delete (Admin only)
  const handlePermanentDeleteCustomer = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Are you sure you want to permanently erase this customer? This cannot be undone.'))
      return;
    try {
      const { error } = await supabase.from('customers').delete().eq('id', id);
      if (error) throw error;
      setActiveCustomers((prev) => prev.filter((c) => c.id !== id));
      setDeletedCustomers((prev) => prev.filter((c) => c.id !== id));
      alert('Customer permanently erased from database.');
    } catch (err: any) {
      alert(`Error permanently deleting customer: ${err.message}`);
    }
  };

  // Vendor handlers
  const handleSaveVendor = async (vendor: Vendor) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertVendor(vendor, company.id);
      setActiveVendors(active);
      setDeletedVendors(deleted);
      alert(`Vendor ${vendor.companyName} saved successfully!`);
    } catch (err: any) {
      alert(`Error saving vendor: ${err.message}`);
    }
    setEditingVendor(null);
    setCurrentTab('current-vendors');
  };

  const handleEditVendorClick = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setCurrentTab('add-vendor');
  };

  // Vendor Soft-Delete
  const handleDeleteVendor = async (id: string) => {
    if (!confirm('Are you sure you want to delete this vendor?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteVendor(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveVendors(active);
      setDeletedVendors(deleted);
      alert('Vendor moved to Deleted Items. Admin can restore or permanently erase it.');
    } catch (err: any) {
      alert(`Error deleting vendor: ${err.message}`);
    }
  };

  // Vendor Restore (Admin only)
  const handleRestoreVendor = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreVendor(id, company.id);
      setActiveVendors(active);
      setDeletedVendors(deleted);
      alert('Vendor restored to active records!');
    } catch (err: any) {
      alert(`Error restoring vendor: ${err.message}`);
    }
  };

  // Vendor Permanent Delete (Admin only)
  const handlePermanentDeleteVendor = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Are you sure you want to permanently erase this vendor? This cannot be undone.'))
      return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteVendor(id, company.id);
      setActiveVendors(active);
      setDeletedVendors(deleted);
      alert('Vendor permanently erased.');
    } catch (err: any) {
      alert(`Error permanently deleting vendor: ${err.message}`);
    }
  };

  // Reconcile active purchase bill Paid/Pending statuses against Vendor Ledger FIFO nearest-due payments
  const reconcileAndPersistPurchaseBillStatuses = async (
    nextVendors: Vendor[],
    nextActiveBills: PurchaseBill[],
    nextDeletedBills: PurchaseBill[],
    nextVendorPayments: VendorPayment[]
  ) => {
    if (!company) return nextActiveBills;
    const statusUpdates = computePurchaseBillStatusUpdates(
      nextVendors,
      nextActiveBills,
      nextVendorPayments
    );
    if (statusUpdates.length === 0) return nextActiveBills;

    const statusById = new Map(statusUpdates.map((u) => [u.id, u.nextStatus]));
    const updatedActiveBills = nextActiveBills.map((bill) => {
      const nextStatus = statusById.get(bill.id);
      return nextStatus ? { ...bill, payment_status: nextStatus } : bill;
    });

    setActivePurchaseBills(updatedActiveBills);
    try {
      await savePurchaseBillsToDB([...updatedActiveBills, ...nextDeletedBills], company.id);
    } catch (err: any) {
      console.warn('Could not persist auto-reconciled purchase bill statuses:', err.message);
    }
    return updatedActiveBills;
  };

  // Purchase Bill handlers
  const handleSavePurchaseBill = async (bill: PurchaseBill) => {
    if (!company) return;
    try {
      const matchedVendor =
        activeVendors.find((v) => bill.vendorId && v.id === bill.vendorId) ||
        activeVendors.find(
          (v) =>
            bill.seller_gstin &&
            (v.gstin || '').trim().toUpperCase() === bill.seller_gstin.trim().toUpperCase()
        );
      const resolvedDueTerm = bill.due_term || matchedVendor?.dueTerm || '1m';
      const resolvedDueDate =
        bill.due_date ||
        calculateDueDateFromTerm(
          bill.date_of_purchase,
          resolvedDueTerm,
          matchedVendor?.dueTermDays
        );
      const billToSave: PurchaseBill = {
        ...bill,
        vendorId: bill.vendorId || matchedVendor?.id,
        due_date: resolvedDueDate || undefined,
        due_term: resolvedDueTerm || undefined,
      };
      const { active, deleted } = await upsertPurchaseBill(billToSave, company.id);
      setActivePurchaseBills(active);
      setDeletedPurchaseBills(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        active,
        deleted,
        activeVendorPayments
      );
    } catch (err: any) {
      alert(`Error saving purchase bill: ${err.message}`);
      throw err;
    }
  };

  const handleEditPurchaseBill = (bill: PurchaseBill) => {
    setEditingPurchaseBill(bill);
    setCurrentTab('new-purchase-bill');
  };

  const handleDeletePurchaseBill = async (id: string) => {
    if (!confirm('Are you sure you want to delete this purchase bill?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeletePurchaseBill(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActivePurchaseBills(active);
      setDeletedPurchaseBills(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        active,
        deleted,
        activeVendorPayments
      );
      alert('Purchase bill moved to Deleted Items. Admin can restore or permanently erase it.');
    } catch (err: any) {
      alert(`Error deleting purchase bill: ${err.message}`);
    }
  };

  const handleRestorePurchaseBill = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restorePurchaseBill(id, company.id);
      setActivePurchaseBills(active);
      setDeletedPurchaseBills(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        active,
        deleted,
        activeVendorPayments
      );
      alert('Purchase bill restored to active dashboard!');
    } catch (err: any) {
      alert(`Error restoring purchase bill: ${err.message}`);
    }
  };

  const handlePermanentDeletePurchaseBill = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Are you sure you want to permanently erase this purchase bill? This cannot be undone.'))
      return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeletePurchaseBill(id, company.id);
      setActivePurchaseBills(active);
      setDeletedPurchaseBills(deleted);
      alert('Purchase bill permanently erased.');
    } catch (err: any) {
      alert(`Error permanently deleting purchase bill: ${err.message}`);
    }
  };

  const handleRecordBillPayment = async (
    id: string,
    paymentStatus: 'Paid' | 'Pending',
    paymentMode?: string,
    paymentDate?: string,
    notes?: string
  ) => {
    if (!company) return;
    try {
      const { active, deleted } = await recordBillPayment(
        id,
        paymentStatus,
        paymentMode,
        paymentDate,
        notes,
        company.id
      );
      setActivePurchaseBills(active);
      setDeletedPurchaseBills(deleted);

      // Keep Purchase Ledger synchronized when a bill is marked Paid directly from Billing Dashboard
      if (paymentStatus === 'Paid') {
        const { billAllocationsById } = computeAllVendorLedgers(
          activeVendors,
          active,
          activeVendorPayments
        );
        const alloc = billAllocationsById.get(id);
        const targetBill = active.find((b) => b.id === id);
        if (targetBill && alloc && alloc.remainingDue > 0.01) {
          const { active: nextPays, deleted: nextDelPays } = await upsertVendorPayment(
            {
              id: `new-${Date.now()}`,
              companyId: company.id,
              vendorId: targetBill.vendorId,
              vendorName: targetBill.seller_name || 'Unknown Vendor',
              vendorGstin: targetBill.seller_gstin,
              amount: alloc.remainingDue,
              paymentDate: paymentDate || new Date().toISOString().split('T')[0],
              paymentMode: paymentMode || 'Net Banking',
              notes: notes || `Paid Bill #${targetBill.invoice_number || targetBill.id}`,
              proofIds: [],
            },
            company.id
          );
          setActiveVendorPayments(nextPays);
          setDeletedVendorPayments(nextDelPays);
          await reconcileAndPersistPurchaseBillStatuses(activeVendors, active, deleted, nextPays);
        }
      }
    } catch (err: any) {
      alert(`Error recording payment: ${err.message}`);
      throw err;
    }
  };

  // Vendor Ledger Payment Handlers
  const handleSaveVendorPayment = async (payment: VendorPayment) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertVendorPayment(payment, company.id);
      setActiveVendorPayments(active);
      setDeletedVendorPayments(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        activePurchaseBills,
        deletedPurchaseBills,
        active
      );
    } catch (err: any) {
      alert(`Error saving vendor payment: ${err.message}`);
      throw err;
    }
  };

  const handleDeleteVendorPayment = async (id: string) => {
    if (!confirm('Are you sure you want to delete this vendor payment? Bill dues and statuses will be recalculated.'))
      return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteVendorPayment(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveVendorPayments(active);
      setDeletedVendorPayments(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        activePurchaseBills,
        deletedPurchaseBills,
        active
      );
      alert('Vendor payment moved to Recycle Bin and vendor balances recalculated.');
    } catch (err: any) {
      alert(`Error deleting vendor payment: ${err.message}`);
    }
  };

  const handleRestoreVendorPayment = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreVendorPayment(id, company.id);
      setActiveVendorPayments(active);
      setDeletedVendorPayments(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        activePurchaseBills,
        deletedPurchaseBills,
        active
      );
      alert('Vendor payment restored and vendor balances recalculated!');
    } catch (err: any) {
      alert(`Error restoring vendor payment: ${err.message}`);
    }
  };

  const handlePermanentDeleteVendorPayment = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Permanently erase this vendor payment record? This cannot be undone.'))
      return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteVendorPayment(id, company.id);
      setActiveVendorPayments(active);
      setDeletedVendorPayments(deleted);
      await reconcileAndPersistPurchaseBillStatuses(
        activeVendors,
        activePurchaseBills,
        deletedPurchaseBills,
        active
      );
      alert('Vendor payment permanently erased.');
    } catch (err: any) {
      alert(`Error permanently deleting vendor payment: ${err.message}`);
    }
  };

  // =========================================================================
  // INFORMAL SELL & INFORMAL PURCHASE HANDLERS (COMPLETELY ISOLATED)
  // =========================================================================

  const reconcileAndPersistInformalInvoiceStatuses = async (
    nextCustomers: Customer[],
    nextActiveInvoices: InformalInvoice[],
    nextDeletedInvoices: InformalInvoice[],
    nextPayments: CustomerPayment[]
  ) => {
    if (!company) return nextActiveInvoices;
    const statusUpdates = computeInformalInvoiceStatusUpdates(
      nextCustomers,
      nextActiveInvoices,
      nextPayments
    );
    if (statusUpdates.length === 0) return nextActiveInvoices;

    const statusById = new Map(statusUpdates.map((u) => [u.id, u.nextStatus]));
    const updatedActive = nextActiveInvoices.map((inv) => {
      const nextStatus = statusById.get(inv.id);
      return nextStatus ? { ...inv, status: nextStatus } : inv;
    });
    setActiveInformalInvoices(updatedActive);
    try {
      await saveInformalInvoicesToDB([...updatedActive, ...nextDeletedInvoices], company.id);
    } catch (err: any) {
      console.warn('Could not persist informal invoice status reconciliation:', err.message);
    }
    return updatedActive;
  };

  const handleSaveInformalInvoice = async (invoice: InformalInvoice) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertInformalInvoice(invoice, company.id);
      setActiveInformalInvoices(active);
      setDeletedInformalInvoices(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        active,
        deleted,
        activeInformalCustomerPayments
      );
      setEditingInformalInvoice(null);
      setCurrentTab('informal-invoicing-dashboard');
    } catch (err: any) {
      alert(`Error saving informal invoice: ${err.message}`);
      throw err;
    }
  };

  const handleDeleteInformalInvoice = async (id: string) => {
    if (!confirm('Are you sure you want to delete this informal invoice?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteInformalInvoice(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveInformalInvoices(active);
      setDeletedInformalInvoices(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        active,
        deleted,
        activeInformalCustomerPayments
      );
    } catch (err: any) {
      alert(`Error deleting informal invoice: ${err.message}`);
    }
  };

  const handleRestoreInformalInvoice = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreInformalInvoice(id, company.id);
      setActiveInformalInvoices(active);
      setDeletedInformalInvoices(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        active,
        deleted,
        activeInformalCustomerPayments
      );
    } catch (err: any) {
      alert(`Error restoring informal invoice: ${err.message}`);
    }
  };

  const handlePermanentDeleteInformalInvoice = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Erase this informal invoice permanently?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteInformalInvoice(id, company.id);
      setActiveInformalInvoices(active);
      setDeletedInformalInvoices(deleted);
    } catch (err: any) {
      alert(`Error permanently deleting informal invoice: ${err.message}`);
    }
  };

  const handleSaveInformalCustomerPayment = async (payment: CustomerPayment) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertInformalCustomerPayment(payment, company.id);
      setActiveInformalCustomerPayments(active);
      setDeletedInformalCustomerPayments(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        activeInformalInvoices,
        deletedInformalInvoices,
        active
      );
    } catch (err: any) {
      alert(`Error saving informal sell payment: ${err.message}`);
      throw err;
    }
  };

  const handleDeleteInformalCustomerPayment = async (id: string) => {
    if (!confirm('Delete this informal sell payment? Customer dues will be recalculated.')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteInformalCustomerPayment(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveInformalCustomerPayments(active);
      setDeletedInformalCustomerPayments(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        activeInformalInvoices,
        deletedInformalInvoices,
        active
      );
    } catch (err: any) {
      alert(`Error deleting informal payment: ${err.message}`);
    }
  };

  const handleRestoreInformalCustomerPayment = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreInformalCustomerPayment(id, company.id);
      setActiveInformalCustomerPayments(active);
      setDeletedInformalCustomerPayments(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        activeInformalInvoices,
        deletedInformalInvoices,
        active
      );
    } catch (err: any) {
      alert(`Error restoring informal payment: ${err.message}`);
    }
  };

  const handlePermanentDeleteInformalCustomerPayment = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Erase this informal payment permanently?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteInformalCustomerPayment(id, company.id);
      setActiveInformalCustomerPayments(active);
      setDeletedInformalCustomerPayments(deleted);
      await reconcileAndPersistInformalInvoiceStatuses(
        activeCustomers,
        activeInformalInvoices,
        deletedInformalInvoices,
        active
      );
    } catch (err: any) {
      alert(`Error permanently deleting informal payment: ${err.message}`);
    }
  };

  const reconcileAndPersistInformalBillStatuses = async (
    nextVendors: Vendor[],
    nextActiveBills: InformalPurchaseBill[],
    nextDeletedBills: InformalPurchaseBill[],
    nextPayments: VendorPayment[]
  ) => {
    if (!company) return nextActiveBills;
    const statusUpdates = computeInformalBillStatusUpdates(
      nextVendors,
      nextActiveBills,
      nextPayments
    );
    if (statusUpdates.length === 0) return nextActiveBills;

    const statusById = new Map(statusUpdates.map((u) => [u.id, u.nextStatus]));
    const updatedActive = nextActiveBills.map((bill) => {
      const nextStatus = statusById.get(bill.id);
      return nextStatus ? { ...bill, paymentStatus: nextStatus } : bill;
    });
    setActiveInformalBills(updatedActive);
    try {
      await saveInformalPurchaseBillsToDB([...updatedActive, ...nextDeletedBills], company.id);
    } catch (err: any) {
      console.warn('Could not persist informal bill status reconciliation:', err.message);
    }
    return updatedActive;
  };

  const handleSaveInformalBill = async (bill: InformalPurchaseBill) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertInformalPurchaseBill(bill, company.id);
      setActiveInformalBills(active);
      setDeletedInformalBills(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        active,
        deleted,
        activeInformalVendorPayments
      );
      setEditingInformalBill(null);
      setCurrentTab('informal-purchase-bills-dashboard');
    } catch (err: any) {
      alert(`Error saving informal purchase bill: ${err.message}`);
      throw err;
    }
  };

  const handleDeleteInformalBill = async (id: string) => {
    if (!confirm('Are you sure you want to delete this informal purchase bill?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteInformalPurchaseBill(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveInformalBills(active);
      setDeletedInformalBills(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        active,
        deleted,
        activeInformalVendorPayments
      );
    } catch (err: any) {
      alert(`Error deleting informal bill: ${err.message}`);
    }
  };

  const handleRestoreInformalBill = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreInformalPurchaseBill(id, company.id);
      setActiveInformalBills(active);
      setDeletedInformalBills(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        active,
        deleted,
        activeInformalVendorPayments
      );
    } catch (err: any) {
      alert(`Error restoring informal bill: ${err.message}`);
    }
  };

  const handlePermanentDeleteInformalBill = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Erase this informal bill permanently?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteInformalPurchaseBill(id, company.id);
      setActiveInformalBills(active);
      setDeletedInformalBills(deleted);
    } catch (err: any) {
      alert(`Error permanently deleting informal bill: ${err.message}`);
    }
  };

  const handleSaveInformalVendorPayment = async (payment: VendorPayment) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertInformalVendorPayment(payment, company.id);
      setActiveInformalVendorPayments(active);
      setDeletedInformalVendorPayments(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        activeInformalBills,
        deletedInformalBills,
        active
      );
    } catch (err: any) {
      alert(`Error saving informal vendor payment: ${err.message}`);
      throw err;
    }
  };

  const handleDeleteInformalVendorPayment = async (id: string) => {
    if (!confirm('Delete this informal vendor payment? Vendor dues will be recalculated.')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteInformalVendorPayment(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveInformalVendorPayments(active);
      setDeletedInformalVendorPayments(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        activeInformalBills,
        deletedInformalBills,
        active
      );
    } catch (err: any) {
      alert(`Error deleting informal vendor payment: ${err.message}`);
    }
  };

  const handleRestoreInformalVendorPayment = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreInformalVendorPayment(id, company.id);
      setActiveInformalVendorPayments(active);
      setDeletedInformalVendorPayments(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        activeInformalBills,
        deletedInformalBills,
        active
      );
    } catch (err: any) {
      alert(`Error restoring informal vendor payment: ${err.message}`);
    }
  };

  const handlePermanentDeleteInformalVendorPayment = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Erase this informal vendor payment permanently?')) return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteInformalVendorPayment(id, company.id);
      setActiveInformalVendorPayments(active);
      setDeletedInformalVendorPayments(deleted);
      await reconcileAndPersistInformalBillStatuses(
        activeVendors,
        activeInformalBills,
        deletedInformalBills,
        active
      );
    } catch (err: any) {
      alert(`Error permanently deleting informal vendor payment: ${err.message}`);
    }
  };

  // =========================================================================
  // EXPENSE MODULE HANDLERS (FIXED SALARY/RENT + VARIABLE)
  // =========================================================================

  const syncFixedMonthlySchedules = async (
    nextMembers: TeamMember[],
    nextProps: ExpenseProperty[],
    companyId: string
  ) => {
    const salAll = [...activeSalaryRecords, ...deletedSalaryRecords];
    const missingSal = computeMissingSalaryRecords(nextMembers, salAll, nextProps, companyId);
    if (missingSal.length > 0) {
      const merged = [...salAll, ...missingSal];
      await saveSalaryRecordsToDB(merged, companyId);
      setActiveSalaryRecords(merged.filter((r) => !r._deleted?.isDeleted));
      setDeletedSalaryRecords(merged.filter((r) => !!r._deleted?.isDeleted));
    }

    const rentAll = [...activeRentRecords, ...deletedRentRecords];
    const missingRent = computeMissingRentRecords(nextProps, rentAll, companyId);
    if (missingRent.length > 0) {
      const mergedRent = [...rentAll, ...missingRent];
      await saveRentRecordsToDB(mergedRent, companyId);
      setActiveRentRecords(mergedRent.filter((r) => !r._deleted?.isDeleted));
      setDeletedRentRecords(mergedRent.filter((r) => !!r._deleted?.isDeleted));
    }
  };

  const handleSaveProperty = async (prop: ExpenseProperty) => {
    if (!company) return;
    const { active, deleted } = await upsertProperty(prop, company.id);
    setActiveExpProperties(active);
    setDeletedExpProperties(deleted);
    await syncFixedMonthlySchedules(activeTeamMembers, active, company.id);
  };

  const handleDeleteProperty = async (id: string) => {
    if (!confirm('Delete this property?')) return;
    if (!company) return;
    const { active, deleted } = await softDeleteProperty(
      id,
      company.id,
      currentUser?.name || currentUser?.username || 'User'
    );
    setActiveExpProperties(active);
    setDeletedExpProperties(deleted);
  };

  const handleRestoreProperty = async (id: string) => {
    if (!company) return;
    const { active, deleted } = await restoreProperty(id, company.id);
    setActiveExpProperties(active);
    setDeletedExpProperties(deleted);
    await syncFixedMonthlySchedules(activeTeamMembers, active, company.id);
  };

  const handlePermanentDeleteProperty = async (id: string) => {
    if (!confirm('Permanently erase this property?')) return;
    if (!company) return;
    const { active, deleted } = await permanentDeleteProperty(id, company.id);
    setActiveExpProperties(active);
    setDeletedExpProperties(deleted);
  };

  const handleSaveTeamMember = async (member: TeamMember) => {
    if (!company) return;
    const { active, deleted } = await upsertTeamMember(member, company.id);
    setActiveTeamMembers(active);
    setDeletedTeamMembers(deleted);
    await syncFixedMonthlySchedules(active, activeExpProperties, company.id);
  };

  const handleDeleteTeamMember = async (id: string) => {
    if (!confirm('Remove this team member to Deleted Items?')) return;
    if (!company) return;
    const { active, deleted } = await softDeleteTeamMember(
      id,
      company.id,
      currentUser?.name || currentUser?.username || 'User'
    );
    setActiveTeamMembers(active);
    setDeletedTeamMembers(deleted);
  };

  const handleRestoreTeamMember = async (id: string) => {
    if (!company) return;
    const { active, deleted } = await restoreTeamMember(id, company.id);
    setActiveTeamMembers(active);
    setDeletedTeamMembers(deleted);
    await syncFixedMonthlySchedules(active, activeExpProperties, company.id);
  };

  const handlePermanentDeleteTeamMember = async (id: string) => {
    if (!confirm('Permanently erase this team member?')) return;
    if (!company) return;
    const { active, deleted } = await permanentDeleteTeamMember(id, company.id);
    setActiveTeamMembers(active);
    setDeletedTeamMembers(deleted);
  };

  const handleUpdateSalaryRecord = async (
    rec: SalaryMonthlyRecord,
    updates: {
      adjustments: MonthlyAdjustment[];
      netAmount: number;
      paymentStatus: ExpensePaymentStatus;
      paymentDate?: string;
      paymentMode?: string;
      notes?: string;
    }
  ) => {
    if (!company) return;
    const { active, deleted } = await upsertSalaryRecord({ ...rec, ...updates }, company.id);
    setActiveSalaryRecords(active);
    setDeletedSalaryRecords(deleted);
  };

  const handleDeleteSalaryRecord = async (id: string) => {
    if (!confirm('Delete this monthly salary record?')) return;
    if (!company) return;
    const { active, deleted } = await softDeleteSalaryRecord(
      id,
      company.id,
      currentUser?.name || currentUser?.username || 'User'
    );
    setActiveSalaryRecords(active);
    setDeletedSalaryRecords(deleted);
  };

  const handleRestoreSalaryRecord = async (id: string) => {
    if (!company) return;
    const { active, deleted } = await restoreSalaryRecord(id, company.id);
    setActiveSalaryRecords(active);
    setDeletedSalaryRecords(deleted);
  };

  const handlePermanentDeleteSalaryRecord = async (id: string) => {
    if (!confirm('Permanently erase this salary record?')) return;
    if (!company) return;
    const { active, deleted } = await permanentDeleteSalaryRecord(id, company.id);
    setActiveSalaryRecords(active);
    setDeletedSalaryRecords(deleted);
  };

  const handleUpdateRentRecord = async (
    rec: RentMonthlyRecord,
    updates: {
      adjustments: MonthlyAdjustment[];
      netAmount: number;
      paymentStatus: ExpensePaymentStatus;
      paymentDate?: string;
      paymentMode?: string;
      notes?: string;
    }
  ) => {
    if (!company) return;
    const { active, deleted } = await upsertRentRecord({ ...rec, ...updates }, company.id);
    setActiveRentRecords(active);
    setDeletedRentRecords(deleted);
  };

  const handleDeleteRentRecord = async (id: string) => {
    if (!confirm('Delete this monthly rent record?')) return;
    if (!company) return;
    const { active, deleted } = await softDeleteRentRecord(
      id,
      company.id,
      currentUser?.name || currentUser?.username || 'User'
    );
    setActiveRentRecords(active);
    setDeletedRentRecords(deleted);
  };

  const handleRestoreRentRecord = async (id: string) => {
    if (!company) return;
    const { active, deleted } = await restoreRentRecord(id, company.id);
    setActiveRentRecords(active);
    setDeletedRentRecords(deleted);
  };

  const handlePermanentDeleteRentRecord = async (id: string) => {
    if (!confirm('Permanently erase this rent record?')) return;
    if (!company) return;
    const { active, deleted } = await permanentDeleteRentRecord(id, company.id);
    setActiveRentRecords(active);
    setDeletedRentRecords(deleted);
  };

  // Variable Expenses + Auto Payment & FIFO Ledger Reconciliation
  const reconcileAndPersistVariableEntries = async (
    category: VariableExpenseCategory,
    nextActiveEntries: VariableExpenseEntry[],
    nextDeletedEntries: VariableExpenseEntry[],
    nextActivePayments: ExpensePayment[]
  ) => {
    if (!company) return nextActiveEntries;
    const { entryStatusUpdates } = computeVariableExpenseLedgers(
      category,
      nextActiveEntries,
      nextActivePayments,
      activeExpProperties
    );
    if (entryStatusUpdates.length === 0) return nextActiveEntries;

    const statusById = new Map(entryStatusUpdates.map((u) => [u.id, u.nextStatus]));
    const updatedActive = nextActiveEntries.map((e) => {
      const nextStatus = statusById.get(e.id);
      return nextStatus ? { ...e, paymentStatus: nextStatus } : e;
    });
    setActiveVarEntries((prev) => ({ ...prev, [category]: updatedActive }));
    try {
      await variableEntryStores[category].saveToDB(
        [...updatedActive, ...nextDeletedEntries],
        company.id
      );
    } catch (err: any) {
      console.warn(`Could not persist ${category} status reconciliation:`, err.message);
    }
    return updatedActive;
  };

  const handleSaveVariableEntry = async (
    category: VariableExpenseCategory,
    entry: VariableExpenseEntry
  ) => {
    if (!company) return;
    const { active, deleted } = await variableEntryStores[category].upsert(entry, company.id);
    const savedEntry =
      active.find((e) => e.id === entry.id || (entry.id.startsWith('new-') && e.date === entry.date && e.totalAmount === entry.totalAmount)) ||
      active[0];

    setActiveVarEntries((prev) => ({ ...prev, [category]: active }));
    setDeletedVarEntries((prev) => ({ ...prev, [category]: deleted }));

    // Sync automatic payment record(s) when saved as Paid (and clean up stale auto-payments on edits)
    const entryIdForPay = savedEntry?.id || entry.id;
    const existingAllPays = [...activeVarPayments[category], ...deletedVarPayments[category]];
    const filteredPays = existingAllPays.filter((p) => p.autoEntryId !== entryIdForPay);
    const autoPays = savedEntry
      ? buildAutoPaymentsForVariableEntry(savedEntry, activeExpProperties, company.id)
      : [];
    const nextAllPays = [...autoPays, ...filteredPays];
    await variablePaymentStores[category].saveToDB(nextAllPays, company.id);
    const nextActivePays = nextAllPays.filter((p) => !p._deleted?.isDeleted);
    const nextDeletedPays = nextAllPays.filter((p) => !!p._deleted?.isDeleted);
    setActiveVarPayments((prev) => ({ ...prev, [category]: nextActivePays }));
    setDeletedVarPayments((prev) => ({ ...prev, [category]: nextDeletedPays }));

    await reconcileAndPersistVariableEntries(category, active, deleted, nextActivePays);
  };

  const handleDeleteVariableEntry = async (category: VariableExpenseCategory, id: string) => {
    if (!confirm('Delete this expense entry?')) return;
    if (!company) return;
    const { active, deleted } = await variableEntryStores[category].softDelete(
      id,
      company.id,
      currentUser?.name || currentUser?.username || 'User'
    );
    setActiveVarEntries((prev) => ({ ...prev, [category]: active }));
    setDeletedVarEntries((prev) => ({ ...prev, [category]: deleted }));

    // Also remove auto-logged payment linked exclusively to this deleted entry so Ledger balances stay accurate
    const existingAllPays = [...activeVarPayments[category], ...deletedVarPayments[category]];
    const nextAllPays = existingAllPays.filter((p) => p.autoEntryId !== id);
    await variablePaymentStores[category].saveToDB(nextAllPays, company.id);
    const nextActivePays = nextAllPays.filter((p) => !p._deleted?.isDeleted);
    setActiveVarPayments((prev) => ({ ...prev, [category]: nextActivePays }));
    setDeletedVarPayments((prev) => ({
      ...prev,
      [category]: nextAllPays.filter((p) => !!p._deleted?.isDeleted),
    }));

    await reconcileAndPersistVariableEntries(category, active, deleted, nextActivePays);
  };

  const handleRestoreVariableEntry = async (category: VariableExpenseCategory, id: string) => {
    if (!company) return;
    const { active, deleted } = await variableEntryStores[category].restore(id, company.id);
    setActiveVarEntries((prev) => ({ ...prev, [category]: active }));
    setDeletedVarEntries((prev) => ({ ...prev, [category]: deleted }));
    await reconcileAndPersistVariableEntries(
      category,
      active,
      deleted,
      activeVarPayments[category]
    );
  };

  const handlePermanentDeleteVariableEntry = async (
    category: VariableExpenseCategory,
    id: string
  ) => {
    if (!confirm('Permanently erase this expense entry?')) return;
    if (!company) return;
    const { active, deleted } = await variableEntryStores[category].permanentDelete(id, company.id);
    setActiveVarEntries((prev) => ({ ...prev, [category]: active }));
    setDeletedVarEntries((prev) => ({ ...prev, [category]: deleted }));
  };

  const handleSaveVariablePayment = async (
    category: VariableExpenseCategory,
    payment: ExpensePayment
  ) => {
    if (!company) return;
    const { active, deleted } = await variablePaymentStores[category].upsert(payment, company.id);
    setActiveVarPayments((prev) => ({ ...prev, [category]: active }));
    setDeletedVarPayments((prev) => ({ ...prev, [category]: deleted }));
    await reconcileAndPersistVariableEntries(
      category,
      activeVarEntries[category],
      deletedVarEntries[category],
      active
    );
  };

  const handleDeleteVariablePayment = async (category: VariableExpenseCategory, id: string) => {
    if (!confirm('Delete this payment? Expense balances will be recalculated.')) return;
    if (!company) return;
    const { active, deleted } = await variablePaymentStores[category].softDelete(
      id,
      company.id,
      currentUser?.name || currentUser?.username || 'User'
    );
    setActiveVarPayments((prev) => ({ ...prev, [category]: active }));
    setDeletedVarPayments((prev) => ({ ...prev, [category]: deleted }));
    await reconcileAndPersistVariableEntries(
      category,
      activeVarEntries[category],
      deletedVarEntries[category],
      active
    );
  };

  const handleRestoreVariablePayment = async (category: VariableExpenseCategory, id: string) => {
    if (!company) return;
    const { active, deleted } = await variablePaymentStores[category].restore(id, company.id);
    setActiveVarPayments((prev) => ({ ...prev, [category]: active }));
    setDeletedVarPayments((prev) => ({ ...prev, [category]: deleted }));
    await reconcileAndPersistVariableEntries(
      category,
      activeVarEntries[category],
      deletedVarEntries[category],
      active
    );
  };

  const handlePermanentDeleteVariablePayment = async (
    category: VariableExpenseCategory,
    id: string
  ) => {
    if (!confirm('Permanently erase this payment record?')) return;
    if (!company) return;
    const { active, deleted } = await variablePaymentStores[category].permanentDelete(
      id,
      company.id
    );
    setActiveVarPayments((prev) => ({ ...prev, [category]: active }));
    setDeletedVarPayments((prev) => ({ ...prev, [category]: deleted }));
    await reconcileAndPersistVariableEntries(
      category,
      activeVarEntries[category],
      deletedVarEntries[category],
      active
    );
  };

  // Reconcile active invoice Paid/Pending statuses against Ledger FIFO nearest-due payments
  const reconcileAndPersistInvoiceStatuses = async (
    nextCustomers: Customer[],
    nextInvoices: Invoice[],
    nextPayments: CustomerPayment[]
  ) => {
    const statusUpdates = computeInvoiceStatusUpdates(nextCustomers, nextInvoices, nextPayments);
    if (statusUpdates.length === 0) return nextInvoices;

    const statusById = new Map(statusUpdates.map((u) => [u.id, u.nextStatus]));
    const updatedInvoices = nextInvoices.map((inv) => {
      const nextStatus = statusById.get(inv.id);
      return nextStatus ? { ...inv, status: nextStatus } : inv;
    });

    setActiveInvoices(updatedInvoices);

    try {
      await Promise.all(
        statusUpdates.map((u) =>
          supabase.from('invoices').update({ status: u.nextStatus }).eq('id', u.id)
        )
      );
    } catch (err: any) {
      console.warn('Could not persist auto-reconciled invoice statuses:', err.message);
    }

    return updatedInvoices;
  };

  // Customer Ledger Payment Handlers
  const handleSaveCustomerPayment = async (payment: CustomerPayment) => {
    if (!company) return;
    try {
      const { active, deleted } = await upsertCustomerPayment(payment, company.id);
      setActiveCustomerPayments(active);
      setDeletedCustomerPayments(deleted);
      await reconcileAndPersistInvoiceStatuses(activeCustomers, activeInvoices, active);
    } catch (err: any) {
      alert(`Error saving payment: ${err.message}`);
      throw err;
    }
  };

  const handleDeleteCustomerPayment = async (id: string) => {
    if (!confirm('Are you sure you want to delete this payment? Invoice dues and statuses will be recalculated.')) return;
    if (!company) return;
    try {
      const { active, deleted } = await softDeleteCustomerPayment(
        id,
        company.id,
        currentUser?.name || currentUser?.username || 'User'
      );
      setActiveCustomerPayments(active);
      setDeletedCustomerPayments(deleted);
      await reconcileAndPersistInvoiceStatuses(activeCustomers, activeInvoices, active);
      alert('Payment moved to Recycle Bin and customer balances recalculated.');
    } catch (err: any) {
      alert(`Error deleting payment: ${err.message}`);
    }
  };

  const handleRestoreCustomerPayment = async (id: string) => {
    if (!company) return;
    try {
      const { active, deleted } = await restoreCustomerPayment(id, company.id);
      setActiveCustomerPayments(active);
      setDeletedCustomerPayments(deleted);
      await reconcileAndPersistInvoiceStatuses(activeCustomers, activeInvoices, active);
      alert('Payment restored and customer balances recalculated!');
    } catch (err: any) {
      alert(`Error restoring payment: ${err.message}`);
    }
  };

  const handlePermanentDeleteCustomerPayment = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Permanently erase this payment record? This cannot be undone.')) return;
    if (!company) return;
    try {
      const { active, deleted } = await permanentDeleteCustomerPayment(id, company.id);
      setActiveCustomerPayments(active);
      setDeletedCustomerPayments(deleted);
      await reconcileAndPersistInvoiceStatuses(activeCustomers, activeInvoices, active);
      alert('Payment permanently erased.');
    } catch (err: any) {
      alert(`Error permanently deleting payment: ${err.message}`);
    }
  };

  // Invoice handlers
  const handleSaveInvoice = async (invoice: Invoice) => {
    if (!company) return;

    const userPrimaryState = company.addresses?.[0]?.state || '';
    const shippingState = invoice.shipToAddress?.state || '';

    let taxCgst = 0;
    let taxSgst = 0;
    let taxIgst = 0;

    const subtotal = invoice.amount;
    if (userPrimaryState.toLowerCase().trim() === shippingState.toLowerCase().trim()) {
      taxCgst = Number((subtotal * 0.09).toFixed(2));
      taxSgst = Number((subtotal * 0.09).toFixed(2));
    } else {
      taxIgst = Number((subtotal * 0.18).toFixed(2));
    }

    const totalInvoiceAmount = subtotal + taxCgst + taxSgst + taxIgst;

    const matchedCustomer = activeCustomers.find(
      (c) =>
        (invoice.customerId && c.id === invoice.customerId) ||
        c.companyName.trim().toLowerCase() === invoice.customerName.trim().toLowerCase()
    );
    const resolvedDueTerm =
      invoice.dueTerm || matchedCustomer?.dueTerm || BACKFILL_EXISTING_ENTITY_DUE_TERM;
    const resolvedDueDate =
      invoice.dueDate ||
      calculateDueDateFromTerm(invoice.date, resolvedDueTerm, matchedCustomer?.dueTermDays);

    const dbFields = {
      company_id: company.id,
      invoice_number: invoice.invoiceNumber,
      date: invoice.date,
      customer_name: invoice.customerName,
      customer_id:
        invoice.customerId && !invoice.customerId.startsWith('new-') && invoice.customerId !== 'custom'
          ? invoice.customerId
          : null,
      amount: totalInvoiceAmount,
      status: invoice.status,
      payment_mode: invoice.paymentMode,
      eway_bill_no: invoice.ewayBillNo || null,
      delivery_note: invoice.deliveryNote || null,
      reference_number: invoice.referenceNumber || null,
      reference_date: invoice.referenceDate || null,
      dispatch_doc_no: invoice.dispatchDocNo || null,
      dispatch_through: invoice.dispatchThrough || null,
      destination: invoice.destination || null,
      terms_of_delivery: invoice.termsOfDelivery || null,
      billing_address: {
        ...(company.addresses?.[0] || {}),
        ...(resolvedDueDate ? { _dueDate: resolvedDueDate } : {}),
        ...(resolvedDueTerm ? { _dueTerm: resolvedDueTerm } : {}),
      },
      shipping_address: invoice.shipToAddress || {},
      items: invoice.items,
      tax_cgst: taxCgst,
      tax_sgst: taxSgst,
      tax_igst: taxIgst,
      pdf_data: invoice.pdfData || null,
    };

    try {
      if (invoice.id && !invoice.id.startsWith('new-')) {
        const { error } = await supabase.from('invoices').update(dbFields).eq('id', invoice.id);
        if (error) throw error;
        const updatedInv: Invoice = {
          ...invoice,
          dueDate: resolvedDueDate || undefined,
          dueTerm: resolvedDueTerm || undefined,
          amount: totalInvoiceAmount,
          taxCgst,
          taxSgst,
          taxIgst,
          billingAddress: dbFields.billing_address,
        };
        const nextInvoicesList = activeInvoices
          .map((i) => (i.id === invoice.id ? updatedInv : i))
          .sort((a, b) => compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber));
        setActiveInvoices(nextInvoicesList);
        await reconcileAndPersistInvoiceStatuses(activeCustomers, nextInvoicesList, activeCustomerPayments);
        alert(`Invoice ${invoice.invoiceNumber} updated successfully!`);
      } else {
        const { data, error } = await supabase.from('invoices').insert([dbFields]).select('id').single();
        if (error) throw error;
        const savedInv: Invoice = {
          ...invoice,
          id: data?.id || invoice.id,
          dueDate: resolvedDueDate || undefined,
          dueTerm: resolvedDueTerm || undefined,
          amount: totalInvoiceAmount,
          taxCgst,
          taxSgst,
          taxIgst,
          billingAddress: dbFields.billing_address,
        };
        const nextInvoicesList = [savedInv, ...activeInvoices].sort((a, b) =>
          compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber)
        );
        setActiveInvoices(nextInvoicesList);
        await reconcileAndPersistInvoiceStatuses(activeCustomers, nextInvoicesList, activeCustomerPayments);
        alert(`Invoice ${invoice.invoiceNumber} issued successfully!`);
      }
    } catch (err: any) {
      alert(`Error saving invoice: ${err.message}`);
    }

    setEditingInvoice(null);
    setCurrentTab('invoicing-dashboard');
  };

  const handleEditInvoiceClick = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    setCurrentTab('new-invoice');
  };

  // Invoice Soft-Delete
  const handleDeleteInvoice = async (id: string) => {
    if (!confirm('Are you sure you want to delete this invoice?')) return;
    try {
      const target = activeInvoices.find((i) => i.id === id);
      const delMeta = {
        isDeleted: true,
        deletedAt: new Date().toISOString(),
        deletedBy: currentUser?.name || currentUser?.username || 'User',
      };
      const updatedBillingAddress = { ...(target?.billingAddress || {}), _deleted: delMeta };

      const { error } = await supabase
        .from('invoices')
        .update({
          status: 'Deleted',
          billing_address: updatedBillingAddress,
        })
        .eq('id', id);

      if (error) throw error;
      if (target) {
        const nextInvoicesList = activeInvoices.filter((i) => i.id !== id);
        setActiveInvoices(nextInvoicesList);
        setDeletedInvoices((prev) => [{ ...target, status: 'Deleted', billingAddress: updatedBillingAddress }, ...prev]);
        await reconcileAndPersistInvoiceStatuses(activeCustomers, nextInvoicesList, activeCustomerPayments);
      }
      alert(`Invoice moved to Deleted Items. Admin can restore or permanently erase it.`);
    } catch (err: any) {
      alert(`Error deleting invoice: ${err.message}`);
    }
  };

  // Invoice Restore (Admin only)
  const handleRestoreInvoice = async (id: string) => {
    try {
      const target = deletedInvoices.find((i) => i.id === id);
      const updatedBillingAddress = { ...(target?.billingAddress || {}) };
      delete (updatedBillingAddress as any)._deleted;

      const { error } = await supabase
        .from('invoices')
        .update({
          status: 'Pending',
          billing_address: updatedBillingAddress,
        })
        .eq('id', id);

      if (error) throw error;
      if (target) {
        setDeletedInvoices((prev) => prev.filter((i) => i.id !== id));
        const nextInvoicesList = [
          { ...target, status: 'Pending' as const, billingAddress: updatedBillingAddress },
          ...activeInvoices,
        ].sort((a, b) => compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber));
        setActiveInvoices(nextInvoicesList);
        await reconcileAndPersistInvoiceStatuses(activeCustomers, nextInvoicesList, activeCustomerPayments);
      }
      alert(`Invoice restored to active dashboard!`);
    } catch (err: any) {
      alert(`Error restoring invoice: ${err.message}`);
    }
  };

  // Invoice Permanent Delete (Admin only)
  const handlePermanentDeleteInvoice = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Are you sure you want to permanently erase this invoice? This cannot be undone.'))
      return;
    try {
      const { error } = await supabase.from('invoices').delete().eq('id', id);
      if (error) throw error;
      setActiveInvoices((prev) => prev.filter((i) => i.id !== id));
      setDeletedInvoices((prev) => prev.filter((i) => i.id !== id));
      alert('Invoice permanently deleted from database.');
    } catch (err: any) {
      alert(`Error permanently deleting invoice: ${err.message}`);
    }
  };

  // Product handlers
  const handleSaveProduct = async (prod: Product) => {
    if (!company) return;

    const dbFields = {
      company_id: company.id,
      name: prod.name,
      sku: prod.sku || null,
      hsn_code: prod.hsnCode,
      description: prod.description || null,
      parameters: prod.parameters,
      price: prod.price,
      gst_rate: prod.gstRate,
      unit: prod.unit,
    };

    try {
      if (prod.id && !prod.id.startsWith('new-')) {
        const { error } = await supabase.from('products').update(dbFields).eq('id', prod.id);
        if (error) throw error;
        setActiveProducts((prev) => prev.map((p) => (p.id === prod.id ? prod : p)));
      } else {
        const { data, error } = await supabase.from('products').insert([dbFields]).select('id').single();
        if (error) throw error;
        setActiveProducts((prev) => [{ ...prod, id: data?.id || prod.id }, ...prev]);
      }
    } catch (err: any) {
      alert(`Error saving product: ${err.message}`);
    }
  };

  // Product Soft-Delete
  const handleDeleteProduct = async (id: string) => {
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
      const target = activeProducts.find((p) => p.id === id);
      const delMeta = {
        isDeleted: true,
        deletedAt: new Date().toISOString(),
        deletedBy: currentUser?.name || currentUser?.username || 'User',
      };
      const updatedParams = { ...(target?.parameters || {}), _deleted: delMeta };

      const { error } = await supabase
        .from('products')
        .update({ parameters: updatedParams })
        .eq('id', id);

      if (error) throw error;
      if (target) {
        setActiveProducts((prev) => prev.filter((p) => p.id !== id));
        setDeletedProducts((prev) => [{ ...target, parameters: updatedParams }, ...prev]);
      }
      alert(`Product moved to Deleted Items. Admin can restore or permanently erase it.`);
    } catch (err: any) {
      alert(`Error deleting product: ${err.message}`);
    }
  };

  // Product Restore (Admin only)
  const handleRestoreProduct = async (id: string) => {
    try {
      const target = deletedProducts.find((p) => p.id === id);
      const updatedParams = { ...(target?.parameters || {}) };
      delete (updatedParams as any)._deleted;

      const { error } = await supabase
        .from('products')
        .update({ parameters: updatedParams })
        .eq('id', id);

      if (error) throw error;
      if (target) {
        setDeletedProducts((prev) => prev.filter((p) => p.id !== id));
        setActiveProducts((prev) => [{ ...target, parameters: updatedParams }, ...prev]);
      }
      alert(`Product restored to active inventory!`);
    } catch (err: any) {
      alert(`Error restoring product: ${err.message}`);
    }
  };

  // Product Permanent Delete (Admin only)
  const handlePermanentDeleteProduct = async (id: string) => {
    if (!confirm('PERMANENT DELETION WARNING: Are you sure you want to permanently erase this product? This cannot be undone.'))
      return;
    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      setActiveProducts((prev) => prev.filter((p) => p.id !== id));
      setDeletedProducts((prev) => prev.filter((p) => p.id !== id));
      alert('Product permanently deleted from database.');
    } catch (err: any) {
      alert(`Error permanently deleting product: ${err.message}`);
    }
  };

  // User Management handlers
  const handleSaveUser = async (userToSave: AppUser) => {
    if (!company) return;
    const existingIndex = users.findIndex(
      (u) => (u.userId || u.username || '').toLowerCase() === (userToSave.userId || userToSave.username || '').toLowerCase()
    );
    let nextUsers: AppUser[];
    if (existingIndex >= 0) {
      nextUsers = [...users];
      nextUsers[existingIndex] = { ...userToSave, updatedAt: new Date().toISOString() };
    } else {
      nextUsers = [...users, { ...userToSave, createdAt: new Date().toISOString() }];
    }
    await saveUsersToDB(nextUsers, company.id);
    setUsers(nextUsers);

    // If updating current logged in user's profile
    if (
      currentUser &&
      (currentUser.userId || currentUser.username || '').toLowerCase() ===
        (userToSave.userId || userToSave.username || '').toLowerCase()
    ) {
      setCurrentUser(userToSave);
      setCurrentUserSession(userToSave);
    }
    alert(`User profile "${userToSave.name}" (${userToSave.userId}) successfully updated.`);
  };

  const handleDeleteUser = async (userId: string) => {
    if (!company) return;
    const userToDelete = users.find((u) => u.id === userId || u.userId === userId);
    if (!userToDelete) return;
    if ((userToDelete.userId || userToDelete.username || '').toLowerCase() === 'angs') {
      alert('The primary administrator account (Angs) cannot be deleted.');
      return;
    }
    if (!confirm(`Are you sure you want to delete user ${userToDelete.name} (${userToDelete.userId})?`)) {
      return;
    }
    const nextUsers = users.filter((u) => u.id !== userId && u.userId !== userId);
    await saveUsersToDB(nextUsers, company.id);
    setUsers(nextUsers);
    alert(`User ${userToDelete.userId} deleted.`);
  };

  // If not authenticated or company not loaded, display Login
  if (!company || !currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="h-screen h-[100dvh] overflow-hidden bg-[#f1f5f9] flex flex-col font-sans antialiased text-slate-800">
      {/* Top Navbar */}
      <header className="h-16 bg-white border-b border-[#e2e8f0] px-3 sm:px-6 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          <button
            onClick={() => setShowMobileSidebar(!showMobileSidebar)}
            className="p-2 -ml-1 sm:-ml-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:hidden block cursor-pointer transition-colors"
            title="Toggle Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="p-1.5 sm:p-2 bg-blue-600 rounded-xl text-white shadow-md shadow-blue-500/15 flex-shrink-0">
            <HiveIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="truncate">
            <span className="font-extrabold text-lg sm:text-xl tracking-tight text-slate-900">
              Bill<span className="text-blue-600">Hive</span>
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-4 flex-shrink-0">
          {/* User Account Info */}
          <div className="text-right">
            <div className="flex items-center justify-end gap-1">
              <span className="text-xs font-bold text-slate-800 max-w-[100px] sm:max-w-none truncate">{currentUser.name}</span>
              {isAdmin && (
                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded text-[9px] sm:text-[10px] font-extrabold uppercase">
                  Admin
                </span>
              )}
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 font-mono hidden xs:block">@{currentUser.userId || currentUser.username}</p>
          </div>

          <div className="w-px h-7 bg-slate-200 hidden sm:block" />

          {/* Single Entity & User Phone Details */}
          <div className="text-right hidden md:block">
            {currentUser?.phone &&
              currentUser.phone.trim() !== '' &&
              currentUser.phone.trim() !== '9999999999' && (
                <p className="text-xs font-semibold font-mono text-slate-700">
                  +91 {currentUser.phone.trim()}
                </p>
              )}
            <p className="text-[10px] text-slate-400 truncate max-w-[160px]">
              {company.trade_name || 'Agarwal NextGen Solutions'}
            </p>
          </div>

          <div className="w-px h-7 bg-slate-200" />

          <button
            onClick={handleLogout}
            className="text-xs font-semibold text-slate-600 hover:text-red-600 transition-colors bg-slate-100 hover:bg-red-50 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl cursor-pointer whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Screen Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Backdrop overlay for mobile sidebar */}
        {showMobileSidebar && (
          <div
            onClick={() => setShowMobileSidebar(false)}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs z-30 md:hidden transition-opacity"
          />
        )}

        {/* Left Collapsible Navigation Sidebar with Admin Panel at top */}
        <Sidebar
          currentTab={currentTab}
          onTabChange={(tab) => {
            if (tab !== 'add-customer') setEditingCustomer(null);
            if (tab !== 'add-vendor') setEditingVendor(null);
            if (tab !== 'new-invoice') setEditingInvoice(null);
            if (tab !== 'new-purchase-bill') setEditingPurchaseBill(null);
            if (tab !== 'new-informal-invoice') setEditingInformalInvoice(null);
            if (tab !== 'new-informal-purchase-bill') setEditingInformalBill(null);
            setCurrentTab(tab);
            setShowMobileSidebar(false);
          }}
          isCollapsed={isSidebarCollapsed}
          setIsCollapsed={setIsSidebarCollapsed}
          userPhone={company.phone}
          currentUser={currentUser}
          onLogout={handleLogout}
          isOpenOnMobile={showMobileSidebar}
          onCloseMobile={() => setShowMobileSidebar(false)}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-8">
          <div className="max-w-7xl mx-auto">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <svg className="animate-spin h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                <p className="text-sm font-semibold text-slate-500">Loading synchronization stream...</p>
              </div>
            ) : (
              <>
                {/* 0. ADMIN PANEL */}
                {currentTab === 'admin-panel' && (
                  <AdminPanel
                    currentUser={currentUser}
                    users={users}
                    onSaveUser={handleSaveUser}
                    onDeleteUser={handleDeleteUser}
                    deletedInvoices={deletedInvoices}
                    deletedCustomers={deletedCustomers}
                    deletedProducts={deletedProducts}
                    deletedVendors={deletedVendors}
                    deletedPurchaseBills={deletedPurchaseBills}
                    deletedPayments={deletedCustomerPayments}
                    deletedVendorPayments={deletedVendorPayments}
                    onRestoreInvoice={handleRestoreInvoice}
                    onPermanentDeleteInvoice={handlePermanentDeleteInvoice}
                    onRestoreCustomer={handleRestoreCustomer}
                    onPermanentDeleteCustomer={handlePermanentDeleteCustomer}
                    onRestoreProduct={handleRestoreProduct}
                    onPermanentDeleteProduct={handlePermanentDeleteProduct}
                    onRestoreVendor={handleRestoreVendor}
                    onPermanentDeleteVendor={handlePermanentDeleteVendor}
                    onRestorePurchaseBill={handleRestorePurchaseBill}
                    onPermanentDeletePurchaseBill={handlePermanentDeletePurchaseBill}
                    onRestorePayment={handleRestoreCustomerPayment}
                    onPermanentDeletePayment={handlePermanentDeleteCustomerPayment}
                    onRestoreVendorPayment={handleRestoreVendorPayment}
                    onPermanentDeleteVendorPayment={handlePermanentDeleteVendorPayment}
                  />
                )}

                {/* 0.2 PnL & CASH FLOW DASHBOARDS */}
                {currentTab === 'pnl-dashboard' && (
                  <PnLDashboard
                    invoices={activeInvoices}
                    purchaseBills={activePurchaseBills}
                    informalInvoices={activeInformalInvoices}
                    informalBills={activeInformalBills}
                    salaryRecords={activeSalaryRecords}
                    rentRecords={activeRentRecords}
                    variableEntries={activeVarEntries}
                    currentUser={currentUser}
                  />
                )}

                {currentTab === 'cash-flow-dashboard' && (
                  <CashFlowDashboard
                    customerPayments={activeCustomerPayments}
                    informalCustomerPayments={activeInformalCustomerPayments}
                    vendorPayments={activeVendorPayments}
                    informalVendorPayments={activeInformalVendorPayments}
                    variablePayments={activeVarPayments}
                    salaryRecords={activeSalaryRecords}
                    rentRecords={activeRentRecords}
                    customers={activeCustomers}
                    vendors={activeVendors}
                    invoices={activeInvoices}
                    purchaseBills={activePurchaseBills}
                    informalInvoices={activeInformalInvoices}
                    informalBills={activeInformalBills}
                    currentUser={currentUser}
                  />
                )}

                {/* 0.5 SELL -> LEDGER & PAYMENT TRACKING */}
                {currentTab === 'sell-ledger' && (
                  <Ledger
                    customers={activeCustomers}
                    invoices={activeInvoices}
                    payments={activeCustomerPayments}
                    deletedPayments={deletedCustomerPayments}
                    currentUser={currentUser}
                    companyId={company.id}
                    onSavePayment={handleSaveCustomerPayment}
                    onDeletePayment={handleDeleteCustomerPayment}
                    onRestorePayment={handleRestoreCustomerPayment}
                    onPermanentDeletePayment={handlePermanentDeleteCustomerPayment}
                  />
                )}

                {/* 1. INVOICING DASHBOARD */}
                {currentTab === 'invoicing-dashboard' && (
                  <InvoiceDashboard
                    invoices={activeInvoices}
                    deletedInvoices={deletedInvoices}
                    currentUser={currentUser}
                    onAddInvoiceClick={() => {
                      setEditingInvoice(null);
                      setCurrentTab('new-invoice');
                    }}
                    onEditInvoice={handleEditInvoiceClick}
                    onDeleteInvoice={handleDeleteInvoice}
                    onRestoreInvoice={handleRestoreInvoice}
                    onPermanentDeleteInvoice={handlePermanentDeleteInvoice}
                    company={company}
                    customers={activeCustomers}
                  />
                )}

                {/* 2. NEW / EDIT INVOICE */}
                {currentTab === 'new-invoice' && (
                  <Fragment key={editingInvoice?.id || 'new-invoice'}>
                    <NewInvoice
                      customers={activeCustomers}
                    products={activeProducts}
                    invoices={activeInvoices}
                    currentUser={currentUser}
                    onSaveInvoice={handleSaveInvoice}
                    onAddCustomer={async (newCust) => {
                      if (!company) return newCust;
                      const dbFields = {
                        company_id: company.id,
                        company_name: newCust.companyName,
                        addresses: newCust.addresses,
                        bank_details: newCust.bankDetails,
                        spoc_details: newCust.pocs || [],
                      };
                      try {
                        const { data, error } = await supabase
                          .from('customers')
                          .insert([dbFields])
                          .select()
                          .single();
                        if (error) throw error;
                        const primaryAddr = data.addresses?.[0] || {
                          line1: '',
                          city: '',
                          pincode: '',
                          state: '',
                          gstin: '',
                        };
                        const addressStr = primaryAddr.line1
                          ? `${primaryAddr.line1}, ${primaryAddr.city} - ${primaryAddr.pincode}`
                          : '';
                        const savedCustomer: Customer = {
                          id: data.id,
                          companyName: data.company_name,
                          address: addressStr,
                          state: primaryAddr.state || '',
                          gstin: primaryAddr.gstin || '',
                          dueTerm:
                            data.bank_details?._dueTerm || newCust.dueTerm || '1m',
                          dueTermDays:
                            data.bank_details?._dueTermDays
                              ? Number(data.bank_details._dueTermDays)
                              : newCust.dueTermDays,
                          addresses: data.addresses || [],
                          bankDetails: data.bank_details || {},
                          pocs: data.spoc_details || [],
                          spocDetails: data.spoc_details?.[0] || { name: '', email: '', mobileNumber: '' },
                        };
                        setActiveCustomers((prev) => [savedCustomer, ...prev]);
                        return savedCustomer;
                      } catch (err: any) {
                        alert('Error registering customer: ' + err.message);
                        return newCust;
                      }
                    }}
                    onCancel={() => {
                      setEditingInvoice(null);
                      setCurrentTab('invoicing-dashboard');
                    }}
                    editingInvoice={editingInvoice}
                    company={company}
                  />
                  </Fragment>
                )}

                {/* 3. CURRENT CUSTOMERS DIRECTORY */}
                {currentTab === 'current-customers' && (
                  <CurrentCustomers
                    customers={activeCustomers}
                    deletedCustomers={deletedCustomers}
                    currentUser={currentUser}
                    onAddCustomerClick={() => {
                      setEditingCustomer(null);
                      setCurrentTab('add-customer');
                    }}
                    onEditCustomer={handleEditCustomerClick}
                    onDeleteCustomer={handleDeleteCustomer}
                    onRestoreCustomer={handleRestoreCustomer}
                    onPermanentDeleteCustomer={handlePermanentDeleteCustomer}
                  />
                )}

                {/* 4. ADD / EDIT CUSTOMER */}
                {currentTab === 'add-customer' && (
                  <Fragment key={editingCustomer?.id || 'new-customer'}>
                    <AddCustomer
                      onSaveCustomer={handleSaveCustomer}
                      onCancel={() => {
                        setEditingCustomer(null);
                        setCurrentTab('current-customers');
                      }}
                      editingCustomer={editingCustomer}
                      currentUser={currentUser}
                    />
                  </Fragment>
                )}

                {/* 5. CURRENT PRODUCTS */}
                {currentTab === 'current-products' && (
                  <Products
                    products={activeProducts}
                    deletedProducts={deletedProducts}
                    currentUser={currentUser}
                    onSaveProduct={handleSaveProduct}
                    onDeleteProduct={handleDeleteProduct}
                    onRestoreProduct={handleRestoreProduct}
                    onPermanentDeleteProduct={handlePermanentDeleteProduct}
                    initialShowAddForm={false}
                  />
                )}

                {/* 6. ADD PRODUCT FORM */}
                {currentTab === 'add-product' && (
                  <Products
                    products={activeProducts}
                    deletedProducts={deletedProducts}
                    currentUser={currentUser}
                    onSaveProduct={handleSaveProduct}
                    onDeleteProduct={handleDeleteProduct}
                    onRestoreProduct={handleRestoreProduct}
                    onPermanentDeleteProduct={handlePermanentDeleteProduct}
                    initialShowAddForm={true}
                  />
                )}

                {/* 6.5 PURCHASE -> LEDGER & VENDOR PAYMENT TRACKING */}
                {currentTab === 'purchase-ledger' && (
                  <PurchaseLedger
                    vendors={activeVendors}
                    bills={activePurchaseBills}
                    payments={activeVendorPayments}
                    deletedPayments={deletedVendorPayments}
                    currentUser={currentUser}
                    companyId={company.id}
                    onSavePayment={handleSaveVendorPayment}
                    onDeletePayment={handleDeleteVendorPayment}
                    onRestorePayment={handleRestoreVendorPayment}
                    onPermanentDeletePayment={handlePermanentDeleteVendorPayment}
                  />
                )}

                {/* 7. PURCHASE BILLS DASHBOARD */}
                {(currentTab === 'purchase-bills-dashboard' || currentTab === 'purchase-billing') && (
                  <PurchaseBillsDashboard
                    bills={activePurchaseBills}
                    deletedBills={deletedPurchaseBills}
                    currentUser={currentUser}
                    onAddBillClick={() => {
                      setEditingPurchaseBill(null);
                      setCurrentTab('new-purchase-bill');
                    }}
                    onEditBill={handleEditPurchaseBill}
                    onDeleteBill={handleDeletePurchaseBill}
                    onRestoreBill={handleRestorePurchaseBill}
                    onPermanentDeleteBill={handlePermanentDeletePurchaseBill}
                    onRecordPayment={handleRecordBillPayment}
                  />
                )}

                {/* 8. NEW / EDIT PURCHASE BILL */}
                {currentTab === 'new-purchase-bill' && (
                  <Fragment key={editingPurchaseBill?.id || 'new-purchase-bill'}>
                    <NewPurchaseBill
                      currentUser={currentUser}
                      company={company}
                      vendors={activeVendors}
                      onSaveBill={handleSavePurchaseBill}
                      onAddVendor={async (newVendor) => {
                        const { active, deleted } = await upsertVendor(newVendor, company?.id);
                        setActiveVendors(active);
                        setDeletedVendors(deleted);
                        const saved =
                          active.find(
                            (v) =>
                              (v.gstin || '').trim().toUpperCase() ===
                              (newVendor.gstin || '').trim().toUpperCase()
                          ) || newVendor;
                        return saved;
                      }}
                      onCancel={() => {
                        setEditingPurchaseBill(null);
                        setCurrentTab('purchase-bills-dashboard');
                      }}
                      editingBill={editingPurchaseBill}
                    />
                  </Fragment>
                )}

                {/* 8. CURRENT VENDORS */}
                {currentTab === 'current-vendors' && (
                  <CurrentVendors
                    vendors={activeVendors}
                    deletedVendors={deletedVendors}
                    currentUser={currentUser}
                    onAddVendorClick={() => {
                      setEditingVendor(null);
                      setCurrentTab('add-vendor');
                    }}
                    onEditVendor={handleEditVendorClick}
                    onDeleteVendor={handleDeleteVendor}
                    onRestoreVendor={handleRestoreVendor}
                    onPermanentDeleteVendor={handlePermanentDeleteVendor}
                  />
                )}

                {/* 9. ADD / EDIT VENDOR */}
                {currentTab === 'add-vendor' && (
                  <Fragment key={editingVendor?.id || 'new-vendor'}>
                    <AddVendor
                      onSaveVendor={handleSaveVendor}
                      onCancel={() => {
                        setEditingVendor(null);
                        setCurrentTab('current-vendors');
                      }}
                      editingVendor={editingVendor}
                      currentUser={currentUser}
                    />
                  </Fragment>
                )}

                {/* 9.5 EXPENSE -> FIXED (SALARY & RENT) */}
                {currentTab === 'expense-salary-records' && (
                  <ExpenseSalaryRecords
                    records={activeSalaryRecords}
                    deletedRecords={deletedSalaryRecords}
                    currentUser={currentUser}
                    onUpdateRecord={handleUpdateSalaryRecord}
                    onDeleteRecord={handleDeleteSalaryRecord}
                    onRestoreRecord={handleRestoreSalaryRecord}
                    onPermanentDeleteRecord={handlePermanentDeleteSalaryRecord}
                    onGoToMembers={() => setCurrentTab('expense-salary-members')}
                  />
                )}

                {currentTab === 'expense-salary-members' && (
                  <ExpenseSalaryMembers
                    members={activeTeamMembers}
                    deletedMembers={deletedTeamMembers}
                    properties={activeExpProperties}
                    currentUser={currentUser}
                    companyId={company.id}
                    onSaveMember={handleSaveTeamMember}
                    onDeleteMember={handleDeleteTeamMember}
                    onRestoreMember={handleRestoreTeamMember}
                    onPermanentDeleteMember={handlePermanentDeleteTeamMember}
                  />
                )}

                {currentTab === 'expense-rent-records' && (
                  <ExpenseRentRecords
                    records={activeRentRecords}
                    deletedRecords={deletedRentRecords}
                    currentUser={currentUser}
                    onUpdateRecord={handleUpdateRentRecord}
                    onDeleteRecord={handleDeleteRentRecord}
                    onRestoreRecord={handleRestoreRentRecord}
                    onPermanentDeleteRecord={handlePermanentDeleteRentRecord}
                    onGoToProperties={() => setCurrentTab('expense-rent-properties')}
                  />
                )}

                {currentTab === 'expense-rent-properties' && (
                  <ExpenseRentProperties
                    properties={activeExpProperties}
                    deletedProperties={deletedExpProperties}
                    teamMembers={activeTeamMembers}
                    currentUser={currentUser}
                    companyId={company.id}
                    onSaveProperty={handleSaveProperty}
                    onDeleteProperty={handleDeleteProperty}
                    onRestoreProperty={handleRestoreProperty}
                    onPermanentDeleteProperty={handlePermanentDeleteProperty}
                  />
                )}

                {/* 9.6 EXPENSE -> VARIABLE (LABOUR, TRANSPORT, ELECTRICITY, OTHERS) */}
                {(
                  [
                    { cat: 'labour' as const, ledgerTab: 'expense-labour-ledger' as const, dashTab: 'expense-labour-dashboard' as const },
                    { cat: 'transportation' as const, ledgerTab: 'expense-transport-ledger' as const, dashTab: 'expense-transport-dashboard' as const },
                    { cat: 'electricity' as const, ledgerTab: 'expense-electricity-ledger' as const, dashTab: 'expense-electricity-dashboard' as const },
                    { cat: 'others' as const, ledgerTab: 'expense-others-ledger' as const, dashTab: 'expense-others-dashboard' as const },
                  ] as const
                ).map(({ cat, ledgerTab, dashTab }) => (
                  <Fragment key={cat}>
                    {currentTab === ledgerTab && (
                      <ExpenseVariableLedger
                        category={cat}
                        entries={activeVarEntries[cat]}
                        payments={activeVarPayments[cat]}
                        deletedPayments={deletedVarPayments[cat]}
                        properties={activeExpProperties}
                        currentUser={currentUser}
                        companyId={company.id}
                        onSavePayment={(p) => handleSaveVariablePayment(cat, p)}
                        onDeletePayment={(id) => handleDeleteVariablePayment(cat, id)}
                        onRestorePayment={(id) => handleRestoreVariablePayment(cat, id)}
                        onPermanentDeletePayment={(id) => handlePermanentDeleteVariablePayment(cat, id)}
                      />
                    )}
                    {currentTab === dashTab && (
                      <ExpenseVariableDashboard
                        category={cat}
                        entries={activeVarEntries[cat]}
                        deletedEntries={deletedVarEntries[cat]}
                        properties={activeExpProperties}
                        products={activeProducts}
                        currentUser={currentUser}
                        companyId={company.id}
                        onSaveEntry={(e) => handleSaveVariableEntry(cat, e)}
                        onDeleteEntry={(id) => handleDeleteVariableEntry(cat, id)}
                        onRestoreEntry={(id) => handleRestoreVariableEntry(cat, id)}
                        onPermanentDeleteEntry={(id) => handlePermanentDeleteVariableEntry(cat, id)}
                        onGoToLedger={() => setCurrentTab(ledgerTab)}
                      />
                    )}
                  </Fragment>
                ))}

                {/* 10. INFORMAL SELL -> LEDGER */}
                {currentTab === 'informal-sell-ledger' && (
                  <InformalSellLedger
                    customers={activeCustomers}
                    invoices={activeInformalInvoices}
                    payments={activeInformalCustomerPayments}
                    deletedPayments={deletedInformalCustomerPayments}
                    currentUser={currentUser}
                    companyId={company.id}
                    onSavePayment={handleSaveInformalCustomerPayment}
                    onDeletePayment={handleDeleteInformalCustomerPayment}
                    onRestorePayment={handleRestoreInformalCustomerPayment}
                    onPermanentDeletePayment={handlePermanentDeleteInformalCustomerPayment}
                  />
                )}

                {/* 11. INFORMAL SELL -> INVOICING DASHBOARD */}
                {currentTab === 'informal-invoicing-dashboard' && (
                  <InformalSellDashboard
                    invoices={activeInformalInvoices}
                    deletedInvoices={deletedInformalInvoices}
                    customers={activeCustomers}
                    company={company}
                    currentUser={currentUser}
                    onAddClick={() => {
                      setEditingInformalInvoice(null);
                      setCurrentTab('new-informal-invoice');
                    }}
                    onEditInvoice={(inv) => {
                      setEditingInformalInvoice(inv);
                      setCurrentTab('new-informal-invoice');
                    }}
                    onDeleteInvoice={handleDeleteInformalInvoice}
                    onRestoreInvoice={handleRestoreInformalInvoice}
                    onPermanentDeleteInvoice={handlePermanentDeleteInformalInvoice}
                  />
                )}

                {/* 12. INFORMAL SELL -> NEW / EDIT INVOICE */}
                {currentTab === 'new-informal-invoice' && (
                  <Fragment key={editingInformalInvoice?.id || 'new-informal-invoice'}>
                    <InformalSellInvoiceForm
                      customers={activeCustomers}
                      products={activeProducts}
                      company={company}
                      editingInvoice={editingInformalInvoice}
                      onSaveInvoice={handleSaveInformalInvoice}
                      onCancel={() => {
                        setEditingInformalInvoice(null);
                        setCurrentTab('informal-invoicing-dashboard');
                      }}
                    />
                  </Fragment>
                )}

                {/* 13. INFORMAL PURCHASE -> LEDGER */}
                {currentTab === 'informal-purchase-ledger' && (
                  <InformalPurchaseLedger
                    vendors={activeVendors}
                    bills={activeInformalBills}
                    payments={activeInformalVendorPayments}
                    deletedPayments={deletedInformalVendorPayments}
                    currentUser={currentUser}
                    companyId={company.id}
                    onSavePayment={handleSaveInformalVendorPayment}
                    onDeletePayment={handleDeleteInformalVendorPayment}
                    onRestorePayment={handleRestoreInformalVendorPayment}
                    onPermanentDeletePayment={handlePermanentDeleteInformalVendorPayment}
                  />
                )}

                {/* 14. INFORMAL PURCHASE -> BILLS DASHBOARD */}
                {currentTab === 'informal-purchase-bills-dashboard' && (
                  <InformalPurchaseDashboard
                    bills={activeInformalBills}
                    deletedBills={deletedInformalBills}
                    currentUser={currentUser}
                    onAddClick={() => {
                      setEditingInformalBill(null);
                      setCurrentTab('new-informal-purchase-bill');
                    }}
                    onEditBill={(bill) => {
                      setEditingInformalBill(bill);
                      setCurrentTab('new-informal-purchase-bill');
                    }}
                    onDeleteBill={handleDeleteInformalBill}
                    onRestoreBill={handleRestoreInformalBill}
                    onPermanentDeleteBill={handlePermanentDeleteInformalBill}
                  />
                )}

                {/* 15. INFORMAL PURCHASE -> NEW / EDIT BILL */}
                {currentTab === 'new-informal-purchase-bill' && (
                  <Fragment key={editingInformalBill?.id || 'new-informal-purchase-bill'}>
                    <InformalPurchaseBillForm
                      vendors={activeVendors}
                      products={activeProducts}
                      company={company}
                      currentUser={currentUser}
                      editingBill={editingInformalBill}
                      onSaveBill={handleSaveInformalBill}
                      onCancel={() => {
                        setEditingInformalBill(null);
                        setCurrentTab('informal-purchase-bills-dashboard');
                      }}
                    />
                  </Fragment>
                )}

                {/* 7. E-WAY BILL */}
                {currentTab === 'eway-bill' && (
                  <EWayBill invoices={activeInvoices} currentUser={currentUser} />
                )}

                {/* 8. COMPANY DETAILS */}
                {currentTab === 'company-details' && (
                  <CompanyDetails
                    company={company}
                    onSave={handleSaveCompanyDetails}
                    currentUser={currentUser}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Page Footer */}
      <footer className="bg-white border-t border-slate-100 py-3 px-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400">
        <p>© 2026 BillHive Invoicing Hub. Live Supabase database synchronized.</p>
        <div className="flex items-center gap-4 mt-2 sm:mt-0 font-medium">
          <span className="text-slate-500">Single Entity Mode</span>
          <span>•</span>
          <span className="text-slate-500">Access Control Engine Active</span>
        </div>
      </footer>
    </div>
  );
}

export default App;

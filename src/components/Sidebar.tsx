import { useState, useEffect } from 'react';
import { SidebarTab, AppUser } from '../types';
import {
  LayoutDashboard,
  PlusCircle,
  UserCheck,
  UserPlus,
  Boxes,
  PackagePlus,
  Truck,
  Building2,
  ChevronLeft,
  ChevronRight,
  LogOut,
  User,
  ShieldCheck,
  X,
  Receipt,
  Store,
  FileText,
  BookOpen,
  Wallet,
  Users,
  Zap,
  Wrench,
  Layers,
  TrendingUp,
  Activity,
} from 'lucide-react';
import { HiveIcon } from './HiveIcon';
import {
  isUserAdmin,
  canUserView,
  canUserUpdate,
} from '../utils/userHelper';

interface SidebarProps {
  currentTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  userPhone: string;
  currentUser?: AppUser | null;
  onLogout: () => void;
  isOpenOnMobile?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  currentTab,
  onTabChange,
  isCollapsed,
  setIsCollapsed,
  userPhone,
  currentUser = null,
  onLogout,
  isOpenOnMobile = false,
  onCloseMobile,
}: SidebarProps) {
  const [expandedSections, setExpandedSections] = useState({
    sell: true,
    invoicing: true,
    customers: false,
    product: false,
    purchase: true,
    billing: true,
    vendors: false,
    informalSell: true,
    informalInvoicing: true,
    informalPurchase: true,
    informalBilling: true,
    expense: true,
    expenseFixed: true,
    expenseSalary: false,
    expenseRent: false,
    expenseVariable: true,
    expenseLabour: false,
    expenseTransport: false,
    expenseElectricity: false,
    expenseOthers: false,
  });

  // Auto-expand section if the current active tab belongs to it
  useEffect(() => {
    if (currentTab === 'current-customers' || currentTab === 'add-customer') {
      setExpandedSections((prev) => ({ ...prev, sell: true, customers: true }));
    } else if (currentTab === 'current-products' || currentTab === 'add-product') {
      setExpandedSections((prev) => ({ ...prev, sell: true, product: true }));
    } else if (
      currentTab === 'purchase-bills-dashboard' ||
      currentTab === 'purchase-billing' ||
      currentTab === 'new-purchase-bill'
    ) {
      setExpandedSections((prev) => ({ ...prev, purchase: true, billing: true }));
    } else if (currentTab === 'current-vendors' || currentTab === 'add-vendor') {
      setExpandedSections((prev) => ({ ...prev, purchase: true, vendors: true }));
    } else if (
      currentTab === 'informal-sell-ledger' ||
      currentTab === 'informal-invoicing-dashboard' ||
      currentTab === 'new-informal-invoice'
    ) {
      setExpandedSections((prev) => ({ ...prev, informalSell: true, informalInvoicing: true }));
    } else if (
      currentTab === 'informal-purchase-ledger' ||
      currentTab === 'informal-purchase-bills-dashboard' ||
      currentTab === 'new-informal-purchase-bill'
    ) {
      setExpandedSections((prev) => ({ ...prev, informalPurchase: true, informalBilling: true }));
    } else if (currentTab === 'expense-salary-records' || currentTab === 'expense-salary-members') {
      setExpandedSections((prev) => ({ ...prev, expense: true, expenseFixed: true, expenseSalary: true }));
    } else if (currentTab === 'expense-rent-records' || currentTab === 'expense-rent-properties') {
      setExpandedSections((prev) => ({ ...prev, expense: true, expenseFixed: true, expenseRent: true }));
    } else if (currentTab === 'expense-labour-ledger' || currentTab === 'expense-labour-dashboard') {
      setExpandedSections((prev) => ({ ...prev, expense: true, expenseVariable: true, expenseLabour: true }));
    } else if (currentTab === 'expense-transport-ledger' || currentTab === 'expense-transport-dashboard') {
      setExpandedSections((prev) => ({ ...prev, expense: true, expenseVariable: true, expenseTransport: true }));
    } else if (currentTab === 'expense-electricity-ledger' || currentTab === 'expense-electricity-dashboard') {
      setExpandedSections((prev) => ({ ...prev, expense: true, expenseVariable: true, expenseElectricity: true }));
    } else if (currentTab === 'expense-others-ledger' || currentTab === 'expense-others-dashboard') {
      setExpandedSections((prev) => ({ ...prev, expense: true, expenseVariable: true, expenseOthers: true }));
    }
  }, [currentTab]);

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const isAdmin = isUserAdmin(currentUser);
  const canAccessAdmin = isAdmin || canUserView(currentUser, 'userManagement');

  // Top Finance Dashboards permissions
  const showPnL = canUserView(currentUser, 'pnlDashboard');
  const showCashFlow = canUserView(currentUser, 'cashFlowDashboard');
  const showFinanceDashboards = showPnL || showCashFlow;

  // SELL module permissions
  const showLedger = canUserView(currentUser, 'ledger');

  const showInvoicing = canUserView(currentUser, 'invoicing');
  const canCreateInvoice = canUserUpdate(currentUser, 'invoicing');

  const showCustomers = canUserView(currentUser, 'customers');
  const canCreateCustomer = canUserUpdate(currentUser, 'customers');

  const showProducts = canUserView(currentUser, 'product');
  const canCreateProduct = canUserUpdate(currentUser, 'product');

  const showSellSection = showLedger || showInvoicing || showCustomers || showProducts;

  // PURCHASE module permissions
  const showPurchaseLedger = canUserView(currentUser, 'purchaseLedger');

  const showPurchaseBilling = canUserView(currentUser, 'purchaseBilling');
  const canCreatePurchaseBill = canUserUpdate(currentUser, 'purchaseBilling');

  const showVendors = canUserView(currentUser, 'vendors');
  const canCreateVendor = canUserUpdate(currentUser, 'vendors');

  const showPurchaseSection = showPurchaseLedger || showPurchaseBilling || showVendors;

  // INFORMAL SELL module permissions
  const showInformalSellLedger = canUserView(currentUser, 'informalSellLedger');
  const showInformalSellInvoicing = canUserView(currentUser, 'informalSellInvoicing');
  const canCreateInformalSell = canUserUpdate(currentUser, 'informalSellInvoicing');
  const showInformalSellSection = showInformalSellLedger || showInformalSellInvoicing;

  // INFORMAL PURCHASE module permissions
  const showInformalPurchaseLedger = canUserView(currentUser, 'informalPurchaseLedger');
  const showInformalPurchaseBilling = canUserView(currentUser, 'informalPurchaseBilling');
  const canCreateInformalPurchase = canUserUpdate(currentUser, 'informalPurchaseBilling');
  const showInformalPurchaseSection = showInformalPurchaseLedger || showInformalPurchaseBilling;

  // EXPENSE module permissions
  const showExpSalary = canUserView(currentUser, 'expenseSalary');
  const showExpRent = canUserView(currentUser, 'expenseRent');
  const showExpFixed = showExpSalary || showExpRent;

  const showExpLabour = canUserView(currentUser, 'expenseLabour');
  const showExpTransport = canUserView(currentUser, 'expenseTransportation');
  const showExpElectricity = canUserView(currentUser, 'expenseElectricity');
  const showExpOthers = canUserView(currentUser, 'expenseOthers');
  const showExpVariable = showExpLabour || showExpTransport || showExpElectricity || showExpOthers;
  const showExpenseSection = showExpFixed || showExpVariable;

  // Compliance & Settings
  const showEWayBill = canUserView(currentUser, 'ewayBill');
  const showCompanyDetails = canUserView(currentUser, 'companyDetails');

  return (
    <aside
      id="left-sidebar"
      className={`bg-[#0f172a] text-slate-400 flex flex-col border-r border-slate-800 transition-all duration-300 select-none fixed md:static inset-y-0 left-0 z-40 transform md:transform-none shadow-2xl md:shadow-none ${
        isCollapsed ? 'w-20' : 'w-72 max-w-[85vw]'
      } ${
        isOpenOnMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
        {!isCollapsed && (
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-[#3b82f6] rounded-lg text-white shadow-sm shadow-blue-500/20">
              <HiveIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-lg text-white tracking-tight">BillHive</span>
            </div>
          </div>
        )}
        {isCollapsed && (
          <div className="mx-auto p-1.5 bg-[#3b82f6] rounded-lg text-white">
            <HiveIcon className="w-5 h-5" />
          </div>
        )}

        {/* Desktop Collapse Button */}
        <button
          id="btn-toggle-sidebar"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="hidden md:block p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {isCollapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
        </button>

        {/* Mobile Close Button */}
        <button
          id="btn-close-sidebar-mobile"
          onClick={() => onCloseMobile?.()}
          className="md:hidden p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          title="Close Navigation Menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-4">
        
        {/* 1. ADMIN PANEL - AT THE TOP OF THE LEFT COLUMN */}
        {canAccessAdmin && (
          <div className="pb-3 border-b border-slate-800">
            {!isCollapsed && (
              <div className="px-3 py-1 text-[10px] font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Administration</span>
              </div>
            )}
            <button
              id="sidebar-tab-admin-panel"
              onClick={() => onTabChange('admin-panel')}
              className={`w-full flex items-center px-3 py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                currentTab === 'admin-panel'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'hover:bg-slate-800 text-amber-300 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-4 w-4 flex-shrink-0 text-amber-400" />
              {!isCollapsed && <span className="ml-3 truncate">Admin Panel</span>}
            </button>
          </div>
        )}

        {/* 1.5 FINANCE DASHBOARDS (PnL & CASH FLOW) - TOP BELOW ADMIN PANEL */}
        {showFinanceDashboards && (
          <div className="pb-3 border-b border-slate-800 space-y-1">
            {!isCollapsed && (
              <div className="px-3 py-1 text-[10px] font-extrabold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Financial Overview</span>
              </div>
            )}
            {showPnL && (
              <button
                id="sidebar-tab-pnl-dashboard"
                onClick={() => onTabChange('pnl-dashboard')}
                className={`w-full flex items-center px-3 py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  currentTab === 'pnl-dashboard'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'hover:bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <TrendingUp className="h-4 w-4 flex-shrink-0 text-cyan-400" />
                {!isCollapsed && <span className="ml-3 truncate">PnL</span>}
              </button>
            )}
            {showCashFlow && (
              <button
                id="sidebar-tab-cash-flow-dashboard"
                onClick={() => onTabChange('cash-flow-dashboard')}
                className={`w-full flex items-center px-3 py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  currentTab === 'cash-flow-dashboard'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'hover:bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Activity className="h-4 w-4 flex-shrink-0 text-emerald-400" />
                {!isCollapsed && <span className="ml-3 truncate">Cash Flow</span>}
              </button>
            )}
          </div>
        )}

        {/* ==============================================================
            2. SELL MODULE (INVOICING, CUSTOMERS, PRODUCT)
           ============================================================== */}
        {showSellSection && (
          <div className="space-y-2">
            {/* Broader Section Header: SELL */}
            {!isCollapsed ? (
              <div
                className="flex items-center justify-between px-3 py-1.5 text-xs font-black text-slate-200 tracking-wider cursor-pointer hover:text-white group select-none bg-slate-900/80 rounded-lg border border-slate-800/80"
                onClick={() => toggleSection('sell')}
              >
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500 shadow-xs shadow-blue-500/50"></div>
                  <span className="font-extrabold text-blue-400 text-xs tracking-wider">SELL</span>
                </div>
                <span className="text-[10px] text-slate-500 group-hover:text-slate-300">
                  {expandedSections.sell ? '▼' : '▶'}
                </span>
              </div>
            ) : (
              <div className="h-px bg-slate-800 my-2" />
            )}

            {(isCollapsed || expandedSections.sell) && (
              <div className="space-y-3 pl-0 sm:pl-1">
                {/* 2.0 LEDGER (ABOVE INVOICING) */}
                {showLedger && (
                  <div>
                    <button
                      id="sidebar-tab-sell-ledger"
                      onClick={() => onTabChange('sell-ledger')}
                      className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                        currentTab === 'sell-ledger'
                          ? 'bg-[#3b82f6] text-white shadow-sm'
                          : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                      }`}
                    >
                      <BookOpen className="h-4 w-4 flex-shrink-0" />
                      {!isCollapsed && <span className="ml-3 truncate">Ledger</span>}
                    </button>
                  </div>
                )}

                {/* 2.1 INVOICING */}
                {showInvoicing && (
                  <div>
                    {!isCollapsed ? (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('invoicing')}
                      >
                        <span>Invoicing</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.invoicing ? '▼' : '▶'}
                        </span>
                      </div>
                    ) : null}

                    {(isCollapsed || expandedSections.invoicing) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-dashboard"
                          onClick={() => onTabChange('invoicing-dashboard')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'invoicing-dashboard'
                              ? 'bg-[#3b82f6] text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutDashboard className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Dashboard</span>}
                        </button>

                        {canCreateInvoice && (
                          <button
                            id="sidebar-tab-new-invoice"
                            onClick={() => onTabChange('new-invoice')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'new-invoice'
                                ? 'bg-[#3b82f6] text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <PlusCircle className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">New Invoice</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 2.2 CUSTOMERS */}
                {showCustomers && (
                  <div>
                    {!isCollapsed ? (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('customers')}
                      >
                        <span>Customers</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.customers ? '▼' : '▶'}
                        </span>
                      </div>
                    ) : null}

                    {(isCollapsed || expandedSections.customers) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-current-customers"
                          onClick={() => onTabChange('current-customers')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'current-customers'
                              ? 'bg-[#3b82f6] text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <UserCheck className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Current Customers</span>}
                        </button>

                        {canCreateCustomer && (
                          <button
                            id="sidebar-tab-add-customer"
                            onClick={() => onTabChange('add-customer')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'add-customer'
                                ? 'bg-[#3b82f6] text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <UserPlus className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">Add Customer</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 2.3 PRODUCT */}
                {showProducts && (
                  <div>
                    {!isCollapsed ? (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('product')}
                      >
                        <span>Product</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.product ? '▼' : '▶'}
                        </span>
                      </div>
                    ) : null}

                    {(isCollapsed || expandedSections.product) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-current-products"
                          onClick={() => onTabChange('current-products')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'current-products'
                              ? 'bg-[#3b82f6] text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Boxes className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Current Products</span>}
                        </button>

                        {canCreateProduct && (
                          <button
                            id="sidebar-tab-add-product"
                            onClick={() => onTabChange('add-product')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'add-product'
                                ? 'bg-[#3b82f6] text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <PackagePlus className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">Add Product</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==============================================================
            3. PURCHASE MODULE (BILLING & VENDORS)
           ============================================================== */}
        {showPurchaseSection && (
          <div className="space-y-2 pt-3 border-t border-slate-800">
            {/* Broader Section Header: PURCHASE */}
            {!isCollapsed ? (
              <div
                className="flex items-center justify-between px-3 py-1.5 text-xs font-black text-slate-200 tracking-wider cursor-pointer hover:text-white group select-none bg-slate-900/80 rounded-lg border border-slate-800/80"
                onClick={() => toggleSection('purchase')}
              >
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50"></div>
                  <span className="font-extrabold text-emerald-400 text-xs tracking-wider">PURCHASE</span>
                </div>
                <span className="text-[10px] text-slate-500 group-hover:text-slate-300">
                  {expandedSections.purchase ? '▼' : '▶'}
                </span>
              </div>
            ) : (
              <div className="h-px bg-slate-800 my-2" />
            )}

            {(isCollapsed || expandedSections.purchase) && (
              <div className="space-y-3 pl-0 sm:pl-1">
                {/* 3.0 PURCHASE LEDGER (ABOVE BILLING) */}
                {showPurchaseLedger && (
                  <div>
                    <button
                      id="sidebar-tab-purchase-ledger"
                      onClick={() => onTabChange('purchase-ledger')}
                      className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                        currentTab === 'purchase-ledger'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                      }`}
                    >
                      <BookOpen className="h-4 w-4 flex-shrink-0" />
                      {!isCollapsed && <span className="ml-3 truncate">Ledger</span>}
                    </button>
                  </div>
                )}

                {/* 3.1 BILLING */}
                {showPurchaseBilling && (
                  <div>
                    {!isCollapsed ? (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('billing')}
                      >
                        <span>Billing</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.billing ? '▼' : '▶'}
                        </span>
                      </div>
                    ) : null}

                    {(isCollapsed || expandedSections.billing) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-purchase-bills-dashboard"
                          onClick={() => onTabChange('purchase-bills-dashboard')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'purchase-bills-dashboard' || currentTab === 'purchase-billing'
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutDashboard className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Dashboard</span>}
                        </button>

                        {canCreatePurchaseBill && (
                          <button
                            id="sidebar-tab-new-purchase-bill"
                            onClick={() => onTabChange('new-purchase-bill')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'new-purchase-bill'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <PlusCircle className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">New Bill</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 3.2 VENDORS */}
                {showVendors && (
                  <div>
                    {!isCollapsed ? (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('vendors')}
                      >
                        <span>Vendors</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.vendors ? '▼' : '▶'}
                        </span>
                      </div>
                    ) : null}

                    {(isCollapsed || expandedSections.vendors) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-current-vendors"
                          onClick={() => onTabChange('current-vendors')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'current-vendors'
                              ? 'bg-emerald-600 text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Store className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Current Vendors</span>}
                        </button>

                        {canCreateVendor && (
                          <button
                            id="sidebar-tab-add-vendor"
                            onClick={() => onTabChange('add-vendor')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'add-vendor'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <PlusCircle className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">Add Vendor</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==============================================================
            3.5 EXPENSE MODULE (FIXED & VARIABLE) — BELOW PURCHASE
           ============================================================== */}
        {showExpenseSection && (
          <div className="space-y-2 pt-3 border-t border-slate-800">
            {!isCollapsed ? (
              <div
                className="flex items-center justify-between px-3 py-1.5 text-xs font-black text-slate-200 tracking-wider cursor-pointer hover:text-white group select-none bg-slate-900/80 rounded-lg border border-slate-800/80"
                onClick={() => toggleSection('expense')}
              >
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-rose-500 shadow-xs shadow-rose-500/50"></div>
                  <span className="font-extrabold text-rose-400 text-xs tracking-wider">EXPENSE</span>
                </div>
                <span className="text-[10px] text-slate-500 group-hover:text-slate-300">
                  {expandedSections.expense ? '▼' : '▶'}
                </span>
              </div>
            ) : (
              <div className="h-px bg-slate-800 my-2" />
            )}

            {(isCollapsed || expandedSections.expense) && (
              <div className="space-y-2.5 pl-0 sm:pl-1">
                {/* FIXED EXPENSES */}
                {showExpFixed && (
                  <div className="space-y-1.5">
                    {!isCollapsed && (
                      <div
                        className="flex items-center justify-between px-3 py-1 text-[10px] font-bold text-rose-300/90 uppercase tracking-wider cursor-pointer hover:text-white"
                        onClick={() => toggleSection('expenseFixed')}
                      >
                        <span>Fixed</span>
                        <span className="text-[9px] text-slate-600">{expandedSections.expenseFixed ? '▼' : '▶'}</span>
                      </div>
                    )}

                    {(isCollapsed || expandedSections.expenseFixed) && (
                      <div className="space-y-1.5 pl-0 sm:pl-2">
                        {showExpSalary && (
                          <div>
                            {!isCollapsed && (
                              <div
                                className="flex items-center justify-between px-3 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer hover:text-white"
                                onClick={() => toggleSection('expenseSalary')}
                              >
                                <span className="flex items-center gap-2">
                                  <Wallet className="w-3.5 h-3.5 text-rose-400" />
                                  Salary
                                </span>
                                <span className="text-[9px] text-slate-600">{expandedSections.expenseSalary ? '▼' : '▶'}</span>
                              </div>
                            )}
                            {(isCollapsed || expandedSections.expenseSalary) && (
                              <div className="mt-0.5 space-y-0.5 pl-0 sm:pl-3">
                                <button
                                  id="sidebar-tab-expense-salary-records"
                                  onClick={() => onTabChange('expense-salary-records')}
                                  className={`w-full flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                                    currentTab === 'expense-salary-records'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                                  }`}
                                >
                                  <Receipt className="h-3.5 w-3.5 flex-shrink-0" />
                                  {!isCollapsed && <span className="ml-2.5 truncate">Records</span>}
                                </button>
                                <button
                                  id="sidebar-tab-expense-salary-members"
                                  onClick={() => onTabChange('expense-salary-members')}
                                  className={`w-full flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                                    currentTab === 'expense-salary-members'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                                  }`}
                                >
                                  <Users className="h-3.5 w-3.5 flex-shrink-0" />
                                  {!isCollapsed && <span className="ml-2.5 truncate">Team Members</span>}
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {showExpRent && (
                          <div>
                            {!isCollapsed && (
                              <div
                                className="flex items-center justify-between px-3 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer hover:text-white"
                                onClick={() => toggleSection('expenseRent')}
                              >
                                <span className="flex items-center gap-2">
                                  <Building2 className="w-3.5 h-3.5 text-rose-400" />
                                  Rent
                                </span>
                                <span className="text-[9px] text-slate-600">{expandedSections.expenseRent ? '▼' : '▶'}</span>
                              </div>
                            )}
                            {(isCollapsed || expandedSections.expenseRent) && (
                              <div className="mt-0.5 space-y-0.5 pl-0 sm:pl-3">
                                <button
                                  id="sidebar-tab-expense-rent-records"
                                  onClick={() => onTabChange('expense-rent-records')}
                                  className={`w-full flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                                    currentTab === 'expense-rent-records'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                                  }`}
                                >
                                  <Receipt className="h-3.5 w-3.5 flex-shrink-0" />
                                  {!isCollapsed && <span className="ml-2.5 truncate">Records</span>}
                                </button>
                                <button
                                  id="sidebar-tab-expense-rent-properties"
                                  onClick={() => onTabChange('expense-rent-properties')}
                                  className={`w-full flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                                    currentTab === 'expense-rent-properties'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                                  }`}
                                >
                                  <Building2 className="h-3.5 w-3.5 flex-shrink-0" />
                                  {!isCollapsed && <span className="ml-2.5 truncate">Properties</span>}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* VARIABLE EXPENSES */}
                {showExpVariable && (
                  <div className="space-y-1.5">
                    {!isCollapsed && (
                      <div
                        className="flex items-center justify-between px-3 py-1 text-[10px] font-bold text-orange-300/90 uppercase tracking-wider cursor-pointer hover:text-white"
                        onClick={() => toggleSection('expenseVariable')}
                      >
                        <span>Variable</span>
                        <span className="text-[9px] text-slate-600">{expandedSections.expenseVariable ? '▼' : '▶'}</span>
                      </div>
                    )}

                    {(isCollapsed || expandedSections.expenseVariable) && (
                      <div className="space-y-1.5 pl-0 sm:pl-2">
                        {(
                          [
                            {
                              visible: showExpLabour,
                              sectionKey: 'expenseLabour' as const,
                              label: 'Labour Job',
                              Icon: Wrench,
                              accent: 'bg-orange-600',
                              ledgerTab: 'expense-labour-ledger' as const,
                              dashTab: 'expense-labour-dashboard' as const,
                            },
                            {
                              visible: showExpTransport,
                              sectionKey: 'expenseTransport' as const,
                              label: 'Transportation',
                              Icon: Truck,
                              accent: 'bg-sky-600',
                              ledgerTab: 'expense-transport-ledger' as const,
                              dashTab: 'expense-transport-dashboard' as const,
                            },
                            {
                              visible: showExpElectricity,
                              sectionKey: 'expenseElectricity' as const,
                              label: 'Electricity',
                              Icon: Zap,
                              accent: 'bg-violet-600',
                              ledgerTab: 'expense-electricity-ledger' as const,
                              dashTab: 'expense-electricity-dashboard' as const,
                            },
                            {
                              visible: showExpOthers,
                              sectionKey: 'expenseOthers' as const,
                              label: 'Others',
                              Icon: Layers,
                              accent: 'bg-teal-600',
                              ledgerTab: 'expense-others-ledger' as const,
                              dashTab: 'expense-others-dashboard' as const,
                            },
                          ] as const
                        )
                          .filter((c) => c.visible)
                          .map(({ sectionKey, label, Icon, accent, ledgerTab, dashTab }) => (
                            <div key={sectionKey}>
                              {!isCollapsed && (
                                <div
                                  className="flex items-center justify-between px-3 py-1 text-[11px] font-semibold text-slate-300 cursor-pointer hover:text-white"
                                  onClick={() => toggleSection(sectionKey)}
                                >
                                  <span className="flex items-center gap-2">
                                    <Icon className="w-3.5 h-3.5 text-orange-400" />
                                    {label}
                                  </span>
                                  <span className="text-[9px] text-slate-600">
                                    {expandedSections[sectionKey] ? '▼' : '▶'}
                                  </span>
                                </div>
                              )}
                              {(isCollapsed || expandedSections[sectionKey]) && (
                                <div className="mt-0.5 space-y-0.5 pl-0 sm:pl-3">
                                  <button
                                    id={`sidebar-tab-${ledgerTab}`}
                                    onClick={() => onTabChange(ledgerTab)}
                                    className={`w-full flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                                      currentTab === ledgerTab
                                        ? `${accent} text-white shadow-sm`
                                        : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    <BookOpen className="h-3.5 w-3.5 flex-shrink-0" />
                                    {!isCollapsed && <span className="ml-2.5 truncate">Ledger</span>}
                                  </button>
                                  <button
                                    id={`sidebar-tab-${dashTab}`}
                                    onClick={() => onTabChange(dashTab)}
                                    className={`w-full flex items-center px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                                      currentTab === dashTab
                                        ? `${accent} text-white shadow-sm`
                                        : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    <LayoutDashboard className="h-3.5 w-3.5 flex-shrink-0" />
                                    {!isCollapsed && <span className="ml-2.5 truncate">Dashboard</span>}
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==============================================================
            4. INFORMAL SELL MODULE (LEDGER & INVOICING)
           ============================================================== */}
        {showInformalSellSection && (
          <div className="space-y-2 pt-3 border-t border-slate-800">
            {!isCollapsed ? (
              <div
                className="flex items-center justify-between px-3 py-1.5 text-xs font-black text-slate-200 tracking-wider cursor-pointer hover:text-white group select-none bg-slate-900/80 rounded-lg border border-slate-800/80"
                onClick={() => toggleSection('informalSell')}
              >
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-xs shadow-indigo-500/50"></div>
                  <span className="font-extrabold text-indigo-400 text-xs tracking-wider">INFORMAL SELL</span>
                </div>
                <span className="text-[10px] text-slate-500 group-hover:text-slate-300">
                  {expandedSections.informalSell ? '▼' : '▶'}
                </span>
              </div>
            ) : (
              <div className="h-px bg-slate-800 my-2" />
            )}

            {(isCollapsed || expandedSections.informalSell) && (
              <div className="space-y-3 pl-0 sm:pl-1">
                {showInformalSellLedger && (
                  <div>
                    <button
                      id="sidebar-tab-informal-sell-ledger"
                      onClick={() => onTabChange('informal-sell-ledger')}
                      className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                        currentTab === 'informal-sell-ledger'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                      }`}
                    >
                      <BookOpen className="h-4 w-4 flex-shrink-0" />
                      {!isCollapsed && <span className="ml-3 truncate">Ledger</span>}
                    </button>
                  </div>
                )}

                {showInformalSellInvoicing && (
                  <div>
                    {!isCollapsed && (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('informalInvoicing')}
                      >
                        <span>Invoicing</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.informalInvoicing ? '▼' : '▶'}
                        </span>
                      </div>
                    )}

                    {(isCollapsed || expandedSections.informalInvoicing) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-informal-invoicing-dashboard"
                          onClick={() => onTabChange('informal-invoicing-dashboard')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'informal-invoicing-dashboard'
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutDashboard className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Dashboard</span>}
                        </button>

                        {canCreateInformalSell && (
                          <button
                            id="sidebar-tab-new-informal-invoice"
                            onClick={() => onTabChange('new-informal-invoice')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'new-informal-invoice'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <PlusCircle className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">New Invoice</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==============================================================
            5. INFORMAL PURCHASE MODULE (LEDGER & BILLING)
           ============================================================== */}
        {showInformalPurchaseSection && (
          <div className="space-y-2 pt-3 border-t border-slate-800">
            {!isCollapsed ? (
              <div
                className="flex items-center justify-between px-3 py-1.5 text-xs font-black text-slate-200 tracking-wider cursor-pointer hover:text-white group select-none bg-slate-900/80 rounded-lg border border-slate-800/80"
                onClick={() => toggleSection('informalPurchase')}
              >
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-amber-500 shadow-xs shadow-amber-500/50"></div>
                  <span className="font-extrabold text-amber-400 text-xs tracking-wider">INFORMAL PURCHASE</span>
                </div>
                <span className="text-[10px] text-slate-500 group-hover:text-slate-300">
                  {expandedSections.informalPurchase ? '▼' : '▶'}
                </span>
              </div>
            ) : (
              <div className="h-px bg-slate-800 my-2" />
            )}

            {(isCollapsed || expandedSections.informalPurchase) && (
              <div className="space-y-3 pl-0 sm:pl-1">
                {showInformalPurchaseLedger && (
                  <div>
                    <button
                      id="sidebar-tab-informal-purchase-ledger"
                      onClick={() => onTabChange('informal-purchase-ledger')}
                      className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                        currentTab === 'informal-purchase-ledger'
                          ? 'bg-amber-600 text-white shadow-sm'
                          : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                      }`}
                    >
                      <BookOpen className="h-4 w-4 flex-shrink-0" />
                      {!isCollapsed && <span className="ml-3 truncate">Ledger</span>}
                    </button>
                  </div>
                )}

                {showInformalPurchaseBilling && (
                  <div>
                    {!isCollapsed && (
                      <div
                        className="flex items-center justify-between px-3 py-1.5 text-[10px] font-semibold text-[#94a3b8] uppercase tracking-wider cursor-pointer hover:text-slate-200"
                        onClick={() => toggleSection('informalBilling')}
                      >
                        <span>Billing</span>
                        <span className="text-[9px] text-slate-600">
                          {expandedSections.informalBilling ? '▼' : '▶'}
                        </span>
                      </div>
                    )}

                    {(isCollapsed || expandedSections.informalBilling) && (
                      <div className="mt-1 space-y-1">
                        <button
                          id="sidebar-tab-informal-purchase-bills-dashboard"
                          onClick={() => onTabChange('informal-purchase-bills-dashboard')}
                          className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                            currentTab === 'informal-purchase-bills-dashboard'
                              ? 'bg-amber-600 text-white shadow-sm'
                              : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutDashboard className="h-4 w-4 flex-shrink-0" />
                          {!isCollapsed && <span className="ml-3 truncate">Dashboard</span>}
                        </button>

                        {canCreateInformalPurchase && (
                          <button
                            id="sidebar-tab-new-informal-purchase-bill"
                            onClick={() => onTabChange('new-informal-purchase-bill')}
                            className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                              currentTab === 'new-informal-purchase-bill'
                                ? 'bg-amber-600 text-white shadow-sm'
                                : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                            }`}
                          >
                            <PlusCircle className="h-4 w-4 flex-shrink-0" />
                            {!isCollapsed && <span className="ml-3 truncate">New Bill</span>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==============================================================
            6. COMPLIANCE & SETTINGS
           ============================================================== */}
        {(showEWayBill || showCompanyDetails) && (
          <div className="pt-3 border-t border-slate-800 space-y-1">
            {!isCollapsed && (
              <div className="px-3 py-1 text-[10px] font-semibold text-[#64748b] uppercase tracking-wider">
                Compliance & Settings
              </div>
            )}
            {showEWayBill && (
              <button
                id="sidebar-tab-eway-bill"
                onClick={() => onTabChange('eway-bill')}
                className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                  currentTab === 'eway-bill'
                    ? 'bg-[#3b82f6] text-white shadow-sm'
                    : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                }`}
              >
                <Truck className="h-4 w-4 flex-shrink-0" />
                {!isCollapsed && <span className="ml-3 truncate">E-Way Bill</span>}
              </button>
            )}

            {showCompanyDetails && (
              <button
                id="sidebar-tab-company-details"
                onClick={() => onTabChange('company-details')}
                className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                  currentTab === 'company-details'
                    ? 'bg-[#3b82f6] text-white shadow-sm'
                    : 'hover:bg-[#1e293b] text-slate-400 hover:text-white'
                }`}
              >
                <Building2 className="h-4 w-4 flex-shrink-0" />
                {!isCollapsed && <span className="ml-3 truncate">Company Details</span>}
              </button>
            )}
          </div>
        )}
      </div>

      {/* User Session Footer */}
      <div className="p-3.5 border-t border-slate-800 bg-slate-950 flex flex-col space-y-2">
        {!isCollapsed ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 font-bold text-xs uppercase flex-shrink-0">
                {currentUser?.name ? currentUser.name[0] : <User className="w-4 h-4" />}
              </div>
              <div className="overflow-hidden">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-white font-mono truncate">
                    {currentUser?.userId || 'Angs'}
                  </span>
                  <span
                    className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded ${
                      isAdmin
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                    }`}
                  >
                    {isAdmin ? 'ADMIN' : 'USER'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate">{currentUser?.name || 'Administrator'}</p>
              </div>
            </div>
            <button
              id="btn-logout"
              onClick={onLogout}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              id="btn-logout-collapsed"
              onClick={onLogout}
              className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

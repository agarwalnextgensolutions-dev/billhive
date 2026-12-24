export interface SoftDeleteMeta {
  isDeleted: boolean;
  deletedAt: string;
  deletedBy: string;
  deletedByName?: string;
  previousStatus?: string;
}

export interface SPOCDetails {
  name: string;
  email: string;
  mobileNumber: string;
}

export interface BankDetails {
  bankName: string;
  accountNumber: string;
  branch: string;
  ifscCode: string;
  _deleted?: SoftDeleteMeta;
}

export type DueSpanType = '3m' | '2m' | '1m' | '2w' | '10d' | 'custom';

export interface Customer {
  id: string;
  companyName: string;
  address: string;
  state: string;
  gstin: string;
  dueTerm?: DueSpanType;
  dueTermDays?: number;
  bankDetails: BankDetails;
  spocDetails: SPOCDetails;
  pocs?: SPOCDetails[];
  addresses?: CustomerAddress[];
  _deleted?: SoftDeleteMeta;
}

export interface Vendor {
  id: string;
  companyName: string;
  description?: string; // Optional field for vendor notes/description
  address: string;
  state: string;
  gstin: string;
  dueTerm?: DueSpanType;
  dueTermDays?: number;
  bankDetails: BankDetails;
  spocDetails: SPOCDetails;
  pocs?: SPOCDetails[];
  addresses?: CustomerAddress[];
  _deleted?: SoftDeleteMeta;
}

export interface CustomerAddress {
  id?: string;
  type: string; // e.g. Billing, Shipping, Warehouse, etc.
  gstin: string;
  line1: string; // Street and Building
  pincode: string;
  city: string;
  state: string;
  stateCode: string;
  _deleted?: SoftDeleteMeta;
}

export interface InvoiceItem {
  name: string;
  hsnCode: string;
  quantity: number;
  unit: string; // e.g. KG, Nos
  rate: number;
  amount: number;
  parameters?: Record<string, string>; // parameter label -> parameter value
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerId?: string;
  amount: number;
  date: string;
  dueDate?: string;
  dueTerm?: string;
  state: string;
  status: 'Paid' | 'Pending' | 'Cancelled' | 'Deleted';
  paymentMode?: 'Cash' | 'UPI' | 'Net Banking' | 'Card' | string;
  ewayBillNo?: string;
  deliveryNote?: string;
  referenceNumber?: string;
  referenceDate?: string;
  dispatchDocNo?: string;
  dispatchThrough?: string;
  destination?: string;
  termsOfDelivery?: string;
  shipToAddress?: CustomerAddress;
  billingAddress?: CustomerAddress;
  items?: InvoiceItem[];
  taxCgst?: number;
  taxSgst?: number;
  taxIgst?: number;
  pdfData?: string;
  _deleted?: SoftDeleteMeta;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  hsnCode: string;
  description?: string;
  parameters: {
    OD: boolean;
    ID: boolean;
    TH: boolean;
    Table: boolean;
    Size: boolean;
    Quantity: boolean;
    RF: boolean;
    PCD: boolean;
    HD: boolean;
    _deleted?: SoftDeleteMeta;
  };
  price: number;
  gstRate: number; // e.g. 18 for 18%
  unit: string; // e.g. PCS, BOX, KG
  _deleted?: SoftDeleteMeta;
}

export interface UnitTotal {
  unit: string;
  total: number;
}

export interface PurchaseLineItem {
  id?: string;
  description?: string;
  hsn_sac_code?: string;
  quantity?: number;
  unit?: string;
  rate?: number;
  amount?: number;
}

export interface PurchaseBill {
  id: string;
  companyId?: string;
  vendorId?: string;

  // Seller Details (Vendor)
  seller_name?: string;
  seller_address?: string;
  seller_gstin: string; // Mandatory & unique match
  seller_state_name?: string;
  seller_state_code?: string;

  // Buyer Details (Our Company)
  buyer_name?: string;
  buyer_address?: string;
  buyer_gstin: string; // Mandatory
  buyer_state_name?: string;
  buyer_state_code?: string;

  // Consignee Details (Ship To)
  consignee_name?: string;
  consignee_address?: string;
  consignee_gstin?: string;
  consignee_state_name?: string;
  consignee_state_code?: string;

  // Bill Meta
  invoice_number?: string;
  date_of_purchase?: string;
  due_date?: string;
  due_term?: string;
  taxable_value?: number;
  cgst_rate?: number;
  cgst_amount?: number;
  sgst_rate?: number;
  sgst_amount?: number;
  igst_rate?: number;
  igst_amount?: number;
  total_amount?: number;
  total_nos?: number;
  unit_totals?: UnitTotal[];

  // Line items
  order_details: PurchaseLineItem[];

  // Payment status & attachment
  payment_status: 'Paid' | 'Pending';
  payment_mode?: string;
  payment_date?: string;
  payment_notes?: string;

  // Stored original document attachment
  file_data?: string; // Base64 data URI
  file_name?: string;
  file_type?: string;

  _deleted?: SoftDeleteMeta;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentProofId {
  label: string;
  number: string;
}

export interface CustomerPayment {
  id: string;
  companyId?: string;
  customerId?: string;
  customerName: string;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMode?: string;
  notes?: string;
  proofIds: PaymentProofId[];
  file_data?: string; // Base64 Data URI (stored lazily)
  file_name?: string;
  file_type?: string;
  _deleted?: SoftDeleteMeta;
  createdAt?: string;
  updatedAt?: string;
}

export interface VendorPayment {
  id: string;
  companyId?: string;
  vendorId?: string;
  vendorName: string;
  vendorGstin?: string;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMode?: string;
  notes?: string;
  proofIds: PaymentProofId[];
  file_data?: string; // Base64 Data URI (stored lazily)
  file_name?: string;
  file_type?: string;
  _deleted?: SoftDeleteMeta;
  createdAt?: string;
  updatedAt?: string;
}

export interface InformalLineItem {
  name: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface InformalInvoice {
  id: string;
  companyId?: string;
  invoiceNumber: string;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  dueTerm?: string;
  customerId?: string;
  customerName: string;
  customerAddress?: string;
  notes?: string;
  items: InformalLineItem[];
  amount: number; // Sum of item amounts (no GST)
  status: 'Paid' | 'Pending' | 'Cancelled' | 'Deleted';
  pdfData?: string;
  _deleted?: SoftDeleteMeta;
  createdAt?: string;
  updatedAt?: string;
}

export interface InformalPurchaseBill {
  id: string;
  companyId?: string;
  vendorId?: string;
  vendorName: string;
  vendorGstin?: string;
  invoiceNumber: string;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  dueTerm?: string;
  notes?: string;
  items: InformalLineItem[];
  amount: number; // Sum of item amounts (no GST)
  paymentStatus: 'Paid' | 'Pending';
  paymentMode?: string;
  paymentDate?: string;
  paymentNotes?: string;
  file_data?: string;
  file_name?: string;
  file_type?: string;
  _deleted?: SoftDeleteMeta;
  createdAt?: string;
  updatedAt?: string;
}

export type SidebarTab =
  | 'admin-panel'
  // Sell Module
  | 'sell-ledger'
  | 'invoicing-dashboard'
  | 'new-invoice'
  | 'current-customers'
  | 'add-customer'
  | 'current-products'
  | 'add-product'
  // Purchase Module
  | 'purchase-ledger'
  | 'purchase-billing'
  | 'purchase-bills-dashboard'
  | 'new-purchase-bill'
  | 'current-vendors'
  | 'add-vendor'
  // Informal Sell Module
  | 'informal-sell-ledger'
  | 'informal-invoicing-dashboard'
  | 'new-informal-invoice'
  // Informal Purchase Module
  | 'informal-purchase-ledger'
  | 'informal-purchase-bills-dashboard'
  | 'new-informal-purchase-bill'
  // Compliance & Settings
  | 'eway-bill'
  | 'company-details';

export interface ModulePermissions {
  view: boolean;
  update: boolean; // create and edit
  delete: boolean; // soft delete
  export: boolean; // download / export
}

export interface CustomerModulePermissions extends ModulePermissions {
  viewContact: boolean;
  updateContact: boolean;
  viewBank: boolean;
  updateBank: boolean;
}

export interface VendorModulePermissions extends ModulePermissions {
  viewContact: boolean;
  updateContact: boolean;
  viewBank: boolean;
  updateBank: boolean;
}

export interface UserAccesses {
  ledger: ModulePermissions;
  invoicing: ModulePermissions;
  customers: CustomerModulePermissions;
  product: ModulePermissions;
  ewayBill: ModulePermissions;
  companyDetails: ModulePermissions;
  userManagement: ModulePermissions;
  // Purchase Module Access Controls
  purchaseLedger: ModulePermissions;
  purchaseBilling: ModulePermissions;
  vendors: VendorModulePermissions;
  // Informal Module Access Controls
  informalSellLedger: ModulePermissions;
  informalSellInvoicing: ModulePermissions;
  informalPurchaseLedger: ModulePermissions;
  informalPurchaseBilling: ModulePermissions;
}

export interface AppUser {
  id: string;
  userId: string; // unique identifier (e.g. "Angs")
  username?: string; // alias for userId
  name: string;
  email: string;
  phone: string;
  password: string;
  role: 'admin' | 'user';
  accesses: UserAccesses;
  createdAt: string;
  updatedAt?: string;
}

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Puducherry',
];

export interface CompanyAddress {
  id: string;
  type: string; // e.g. Head Office, Warehouse, Branch
  line1: string;
  city: string;
  state: string;
  pincode: string;
  isPrimary: boolean;
}

export interface CompanyDetailsData {
  logo?: string; // base64 URL or image path
  tradeName: string;
  businessSubtitle?: string;
  legalName: string;
  phone: string;
  email: string;
  gstin: string;
  pan?: string;
  website?: string;
  addresses: CompanyAddress[];
  bankDetails: BankDetails;
}


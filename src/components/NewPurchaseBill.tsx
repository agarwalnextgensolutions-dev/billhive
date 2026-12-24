import React, { useState, useEffect } from 'react';
import {
  PurchaseBill,
  PurchaseLineItem,
  Vendor,
  AppUser,
  DueSpanType,
} from '../types';
import {
  extractBillsFromDocument,
  recomputeTotals,
  ExtractedBillData,
} from '../utils/geminiBillExtractor';
import { loadPurchaseBillFile } from '../utils/purchaseBillHelper';
import { prepareUploadDataUri } from '../utils/fileHelper';
import {
  calculateDueDateFromTerm,
  DEFAULT_NEW_ENTITY_DUE_TERM,
  DueSpanSelector,
  formatDueDateLabel,
  formatDueSpanLabel,
} from './DueDatePicker';
import {
  FileText,
  Upload,
  Sparkles,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Eye,
  ArrowRight,
  ArrowLeft,
  Store,
  Building,
  Truck,
  CreditCard,
  FileCheck,
  RefreshCw,
  X,
  FileSpreadsheet,
} from 'lucide-react';

interface NewPurchaseBillProps {
  currentUser?: AppUser | null;
  company?: any;
  vendors: Vendor[];
  onSaveBill: (bill: PurchaseBill) => Promise<void>;
  onAddVendor: (vendor: Vendor) => Promise<Vendor>;
  onCancel: () => void;
  editingBill?: PurchaseBill | null;
}

export function NewPurchaseBill({
  currentUser,
  company,
  vendors,
  onSaveBill,
  onAddVendor,
  onCancel,
  editingBill = null,
}: NewPurchaseBillProps) {
  // If editing existing bill, jump straight to manual form mode
  const [mode, setMode] = useState<'choose' | 'scan' | 'form'>(
    editingBill ? 'form' : 'choose'
  );

  // Scanning States
  const [isScanning, setIsScanning] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.5-flash-lite');
  const [scanError, setScanError] = useState('');
  const [scanStatusMessage, setScanStatusMessage] = useState('');
  const [extractedBills, setExtractedBills] = useState<ExtractedBillData[]>([]);
  const [currentBillIndex, setCurrentBillIndex] = useState(0);

  // Document attachment
  const [attachedFile, setAttachedFile] = useState<{
    data: string; // Base64 data URI
    name: string;
    type: string;
  } | null>(
    editingBill?.file_data
      ? {
          data: editingBill.file_data,
          name: editingBill.file_name || 'attached_document',
          type: editingBill.file_type || 'application/pdf',
        }
      : null
  );

  // Lazy-load attached document when editing an existing bill whose file_data wasn't preloaded
  useEffect(() => {
    if (editingBill?.id && editingBill.file_name && !editingBill.file_data && !attachedFile) {
      loadPurchaseBillFile(editingBill.id, editingBill.companyId).then((file) => {
        if (file?.file_data) {
          setAttachedFile({
            data: file.file_data,
            name: file.file_name || editingBill.file_name || 'attached_document',
            type: file.file_type || editingBill.file_type || 'application/pdf',
          });
        }
      });
    }
  }, [editingBill?.id]);

  // Form Fields - Seller (Vendor)
  const [vendorId, setVendorId] = useState<string>(editingBill?.vendorId || '');
  const [sellerName, setSellerName] = useState(editingBill?.seller_name || '');
  const [sellerGstin, setSellerGstin] = useState(editingBill?.seller_gstin || '');
  const [sellerAddress, setSellerAddress] = useState(editingBill?.seller_address || '');
  const [sellerStateName, setSellerStateName] = useState(editingBill?.seller_state_name || '');
  const [sellerStateCode, setSellerStateCode] = useState(editingBill?.seller_state_code || '');

  // Form Fields - Buyer (Our Company)
  const [buyerName, setBuyerName] = useState(
    editingBill?.buyer_name || company?.trade_name || company?.legal_name || ''
  );
  const [buyerGstin, setBuyerGstin] = useState(editingBill?.buyer_gstin || company?.gstin || '');
  const [buyerAddress, setBuyerAddress] = useState(
    editingBill?.buyer_address ||
      (company?.addresses?.[0]
        ? `${company.addresses[0].line1 || ''}, ${company.addresses[0].city || ''} - ${company.addresses[0].pincode || ''}`
        : '')
  );
  const [buyerStateName, setBuyerStateName] = useState(
    editingBill?.buyer_state_name || company?.addresses?.[0]?.state || ''
  );
  const [buyerStateCode, setBuyerStateCode] = useState(
    editingBill?.buyer_state_code || company?.addresses?.[0]?.stateCode || ''
  );

  // Form Fields - Consignee (Ship To)
  const [consigneeName, setConsigneeName] = useState(editingBill?.consignee_name || '');
  const [consigneeGstin, setConsigneeGstin] = useState(editingBill?.consignee_gstin || '');
  const [consigneeAddress, setConsigneeAddress] = useState(editingBill?.consignee_address || '');
  const [consigneeStateName, setConsigneeStateName] = useState(editingBill?.consignee_state_name || '');
  const [consigneeStateCode, setConsigneeStateCode] = useState(editingBill?.consignee_state_code || '');

  // Form Fields - Bill Identification & Dates
  const [invoiceNumber, setInvoiceNumber] = useState(editingBill?.invoice_number || '');
  const [dateOfPurchase, setDateOfPurchase] = useState(
    editingBill?.date_of_purchase || new Date().toISOString().split('T')[0]
  );

  // Form Fields - Taxes & Totals
  const [taxableValue, setTaxableValue] = useState<number | string>(editingBill?.taxable_value ?? '');
  const [cgstRate, setCgstRate] = useState<number | string>(editingBill?.cgst_rate ?? '');
  const [cgstAmount, setCgstAmount] = useState<number | string>(editingBill?.cgst_amount ?? '');
  const [sgstRate, setSgstRate] = useState<number | string>(editingBill?.sgst_rate ?? '');
  const [sgstAmount, setSgstAmount] = useState<number | string>(editingBill?.sgst_amount ?? '');
  const [igstRate, setIgstRate] = useState<number | string>(editingBill?.igst_rate ?? '');
  const [igstAmount, setIgstAmount] = useState<number | string>(editingBill?.igst_amount ?? '');
  const [totalAmount, setTotalAmount] = useState<number | string>(editingBill?.total_amount ?? '');
  const [totalNos, setTotalNos] = useState<number | string>(editingBill?.total_nos ?? '');
  const [unitTotals, setUnitTotals] = useState<any[]>(editingBill?.unit_totals || []);

  // Form Fields - Line Items
  const [orderDetails, setOrderDetails] = useState<PurchaseLineItem[]>(
    editingBill?.order_details && editingBill.order_details.length > 0
      ? editingBill.order_details
      : [
          {
            id: 'item-1',
            description: '',
            hsn_sac_code: '',
            quantity: undefined,
            unit: 'nos',
            rate: undefined,
            amount: undefined,
          },
        ]
  );

  // Form Fields - Payment Status
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Pending'>(
    editingBill?.payment_status || 'Pending'
  );
  const [paymentMode, setPaymentMode] = useState<string>(editingBill?.payment_mode || 'Net Banking');
  const [paymentDate, setPaymentDate] = useState<string>(
    editingBill?.payment_date || new Date().toISOString().split('T')[0]
  );
  const [paymentNotes, setPaymentNotes] = useState<string>(editingBill?.payment_notes || '');

  // Vendor Approval Modal State (when scanned seller is not in vendors)
  const [showNewVendorModal, setShowNewVendorModal] = useState(false);
  const [newVendorDraft, setNewVendorDraft] = useState<{
    companyName: string;
    gstin: string;
    address: string;
    state: string;
    stateCode: string;
    dueTerm: DueSpanType;
    dueTermDays: string;
  } | null>(null);

  // Preview Modal for attached document
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Auto-populate when extracted bill changes
  const loadBillDataIntoForm = (billData: ExtractedBillData) => {
    setSellerName(billData.seller_name || '');
    const extractedGstin = (billData.seller_gstin || '').trim().toUpperCase();
    setSellerGstin(extractedGstin);
    setSellerAddress(billData.seller_address || '');
    setSellerStateName(billData.seller_state_name || '');
    setSellerStateCode(billData.seller_state_code || '');

    // Check if vendor matches existing vendor list
    if (extractedGstin) {
      const matched = vendors.find(
        (v) => (v.gstin || '').trim().toUpperCase() === extractedGstin
      );
      if (matched) {
        setVendorId(matched.id);
        if (!billData.seller_name) setSellerName(matched.companyName);
      } else {
        setVendorId('');
        // Prompt for new vendor creation
        setNewVendorDraft({
          companyName: billData.seller_name || 'Vendor ' + extractedGstin.substring(0, 8),
          gstin: extractedGstin,
          address: billData.seller_address || '',
          state: billData.seller_state_name || '',
          stateCode: billData.seller_state_code || '',
          dueTerm: DEFAULT_NEW_ENTITY_DUE_TERM,
          dueTermDays: '',
        });
        setShowNewVendorModal(true);
      }
    }

    if (billData.buyer_name) setBuyerName(billData.buyer_name);
    if (billData.buyer_gstin) setBuyerGstin(billData.buyer_gstin);
    if (billData.buyer_address) setBuyerAddress(billData.buyer_address);
    if (billData.buyer_state_name) setBuyerStateName(billData.buyer_state_name);
    if (billData.buyer_state_code) setBuyerStateCode(billData.buyer_state_code);

    setConsigneeName(billData.consignee_name || '');
    setConsigneeGstin(billData.consignee_gstin || '');
    setConsigneeAddress(billData.consignee_address || '');
    setConsigneeStateName(billData.consignee_state_name || '');
    setConsigneeStateCode(billData.consignee_state_code || '');

    setInvoiceNumber(billData.invoice_number || '');
    if (billData.date_of_purchase) setDateOfPurchase(billData.date_of_purchase);

    setTaxableValue(billData.taxable_value ?? '');
    setCgstRate(billData.cgst_rate ?? '');
    setCgstAmount(billData.cgst_amount ?? '');
    setSgstRate(billData.sgst_rate ?? '');
    setSgstAmount(billData.sgst_amount ?? '');
    setIgstRate(billData.igst_rate ?? '');
    setIgstAmount(billData.igst_amount ?? '');
    setTotalAmount(billData.total_amount ?? '');
    setTotalNos(billData.total_nos ?? '');
    setUnitTotals(billData.unit_totals || []);

    if (billData.order_details && billData.order_details.length > 0) {
      setOrderDetails(billData.order_details);
    }
  };

  // Handle File Upload & Scan
  const handleFileUpload = async (file: File) => {
    if (!file) return;

    const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setScanError('Please upload a valid PDF or image file (PNG, JPG, WebP).');
      return;
    }

    setIsScanning(true);
    setScanError('');
    setScanStatusMessage('Optimizing document & extracting fields...');

    try {
      const { dataUri, mimeType } = await prepareUploadDataUri(file);

      setAttachedFile({
        data: dataUri,
        name: file.name,
        type: mimeType,
      });

      setScanStatusMessage(`Extracting with ${selectedModel}...`);
      const extracted = await extractBillsFromDocument(dataUri, mimeType, undefined, selectedModel);

      if (!extracted || extracted.length === 0) {
        throw new Error('No invoice records found in the document.');
      }

      setExtractedBills(extracted);
      setCurrentBillIndex(0);
      loadBillDataIntoForm(extracted[0]);
      setMode('form');
    } catch (err: any) {
      console.error('Scan error:', err);
      setScanError(err.message || 'Failed to scan and extract invoice.');
    } finally {
      setIsScanning(false);
      setScanStatusMessage('');
    }
  };

  // Vendor selection from dropdown
  const handleSelectVendor = (vId: string) => {
    setVendorId(vId);
    const selected = vendors.find((v) => v.id === vId);
    if (selected) {
      setSellerName(selected.companyName);
      setSellerGstin(selected.gstin || '');
      setSellerAddress(selected.address || selected.addresses?.[0]?.line1 || '');
      setSellerStateName(selected.state || selected.addresses?.[0]?.state || '');
      setSellerStateCode(selected.addresses?.[0]?.stateCode || '');
    }
  };

  // Approve & Save New Vendor
  const handleApproveNewVendor = async () => {
    if (!newVendorDraft) return;
    if (!newVendorDraft.dueTerm) {
      alert('Due Date Span is mandatory for registering a vendor.');
      return;
    }
    if (newVendorDraft.dueTerm === 'custom') {
      const days = Number(newVendorDraft.dueTermDays);
      if (!newVendorDraft.dueTermDays || !Number.isFinite(days) || days < 1 || !Number.isInteger(days)) {
        alert('Please enter a valid whole number of days (at least 1) for Custom Due Date Span.');
        return;
      }
    }
    const resolvedDays =
      newVendorDraft.dueTerm === 'custom' ? Math.round(Number(newVendorDraft.dueTermDays)) : undefined;

    try {
      const created = await onAddVendor({
        id: `vendor-${Date.now()}`,
        companyName: newVendorDraft.companyName.trim(),
        gstin: newVendorDraft.gstin.trim().toUpperCase(),
        dueTerm: newVendorDraft.dueTerm,
        dueTermDays: resolvedDays,
        address: newVendorDraft.address.trim(),
        state: newVendorDraft.state.trim(),
        bankDetails: { bankName: '', accountNumber: '', branch: '', ifscCode: '' },
        spocDetails: { name: '', email: '', mobileNumber: '' },
        addresses: [
          {
            type: 'Billing / Head Office',
            gstin: newVendorDraft.gstin.trim().toUpperCase(),
            line1: newVendorDraft.address.trim(),
            pincode: '',
            city: '',
            state: newVendorDraft.state.trim(),
            stateCode: newVendorDraft.stateCode || '',
          },
        ],
      });
      setVendorId(created.id);
      if (created.companyName) setSellerName(created.companyName);
      setShowNewVendorModal(false);
      setNewVendorDraft(null);
      alert(`Vendor "${created.companyName}" successfully registered to directory!`);
    } catch (err: any) {
      alert(`Error approving vendor: ${err.message}`);
    }
  };

  // Line item manipulation
  const handleAddLineItem = () => {
    setOrderDetails([
      ...orderDetails,
      {
        id: `item-${Date.now()}`,
        description: '',
        hsn_sac_code: '',
        quantity: undefined,
        unit: 'nos',
        rate: undefined,
        amount: undefined,
      },
    ]);
  };

  const handleRemoveLineItem = (index: number) => {
    if (orderDetails.length === 1) return;
    const nextItems = orderDetails.filter((_, idx) => idx !== index);
    setOrderDetails(nextItems);
    updateTotalsFromItems(nextItems);
  };

  const handleItemChange = (index: number, field: keyof PurchaseLineItem, value: any) => {
    const updated = [...orderDetails];
    const item = { ...updated[index], [field]: value };

    // Auto-compute amount if quantity and rate are present
    if (field === 'quantity' || field === 'rate') {
      const q = field === 'quantity' ? Number(value) : Number(item.quantity);
      const r = field === 'rate' ? Number(value) : Number(item.rate);
      if (!isNaN(q) && !isNaN(r) && q >= 0 && r >= 0) {
        item.amount = Math.round(q * r * 100) / 100;
      }
    }

    updated[index] = item;
    setOrderDetails(updated);
    updateTotalsFromItems(updated);
  };

  const updateTotalsFromItems = (items: PurchaseLineItem[]) => {
    const recomputed = recomputeTotals({ order_details: items });
    setTotalNos(recomputed.total_nos ?? '');
    setUnitTotals(recomputed.unit_totals || []);
  };

  // Copy Buyer Details to Consignee
  const handleCopyBuyerToConsignee = () => {
    setConsigneeName(buyerName);
    setConsigneeGstin(buyerGstin);
    setConsigneeAddress(buyerAddress);
    setConsigneeStateName(buyerStateName);
    setConsigneeStateCode(buyerStateCode);
  };

  const findMatchedVendor = (): Vendor | undefined => {
    const cleanGstin = sellerGstin.trim().toUpperCase();
    return (
      vendors.find((v) => vendorId && v.id === vendorId) ||
      (cleanGstin ? vendors.find((v) => (v.gstin || '').trim().toUpperCase() === cleanGstin) : undefined)
    );
  };

  const resolveBillDueInfo = () => {
    const matchedVendor = findMatchedVendor();
    const fallbackTerm: DueSpanType = newVendorDraft?.dueTerm || (matchedVendor ? '3m' : DEFAULT_NEW_ENTITY_DUE_TERM);
    const activeTerm: DueSpanType = matchedVendor?.dueTerm || fallbackTerm;
    const activeDays = matchedVendor?.dueTerm
      ? matchedVendor.dueTermDays
      : newVendorDraft?.dueTerm === 'custom'
      ? Number(newVendorDraft.dueTermDays)
      : undefined;

    const billDateChanged = editingBill ? dateOfPurchase !== editingBill.date_of_purchase : true;
    const vendorChanged = editingBill
      ? Boolean(matchedVendor) &&
        matchedVendor!.id !== editingBill.vendorId &&
        sellerGstin.trim().toUpperCase() !== (editingBill.seller_gstin || '').trim().toUpperCase()
      : true;
    const keepExistingDue = Boolean(
      editingBill?.due_date && !billDateChanged && !vendorChanged
    );

    const computedDueDate = keepExistingDue
      ? editingBill!.due_date!
      : calculateDueDateFromTerm(dateOfPurchase, activeTerm, activeDays);

    return {
      matchedVendor,
      keepExistingDue,
      computedDueDate,
      computedDueTerm: keepExistingDue ? editingBill!.due_term || activeTerm : activeTerm,
      activeDays,
    };
  };

  // Submit Handler
  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    // Mandatory validations
    const cleanSellerGstin = sellerGstin.trim().toUpperCase();
    const cleanBuyerGstin = buyerGstin.trim().toUpperCase();

    if (!cleanSellerGstin) {
      setFormError('Seller GSTIN is mandatory.');
      return;
    }
    if (!cleanBuyerGstin) {
      setFormError('Buyer GSTIN is mandatory.');
      return;
    }

    const { computedDueDate, computedDueTerm } = resolveBillDueInfo();

    setIsSubmitting(true);
    try {
      const matchedVendor = findMatchedVendor();
      const billRecord: PurchaseBill = {
        id: editingBill?.id || `bill-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        companyId: company?.id,
        vendorId: matchedVendor?.id || vendorId || undefined,

        // Seller
        seller_name: sellerName.trim(),
        seller_gstin: cleanSellerGstin,
        seller_address: sellerAddress.trim(),
        seller_state_name: sellerStateName.trim(),
        seller_state_code: sellerStateCode.trim(),

        // Buyer
        buyer_name: buyerName.trim(),
        buyer_gstin: cleanBuyerGstin,
        buyer_address: buyerAddress.trim(),
        buyer_state_name: buyerStateName.trim(),
        buyer_state_code: buyerStateCode.trim(),

        // Consignee
        consignee_name: consigneeName.trim(),
        consignee_gstin: consigneeGstin.trim().toUpperCase(),
        consignee_address: consigneeAddress.trim(),
        consignee_state_name: consigneeStateName.trim(),
        consignee_state_code: consigneeStateCode.trim(),

        // Bill Identification
        invoice_number: invoiceNumber.trim(),
        date_of_purchase: dateOfPurchase,
        due_date: computedDueDate || undefined,
        due_term: computedDueTerm || undefined,

        // Taxes & Totals
        taxable_value: taxableValue !== '' ? Number(taxableValue) : undefined,
        cgst_rate: cgstRate !== '' ? Number(cgstRate) : undefined,
        cgst_amount: cgstAmount !== '' ? Number(cgstAmount) : undefined,
        sgst_rate: sgstRate !== '' ? Number(sgstRate) : undefined,
        sgst_amount: sgstAmount !== '' ? Number(sgstAmount) : undefined,
        igst_rate: igstRate !== '' ? Number(igstRate) : undefined,
        igst_amount: igstAmount !== '' ? Number(igstAmount) : undefined,
        total_amount: totalAmount !== '' ? Number(totalAmount) : undefined,
        total_nos: totalNos !== '' ? Number(totalNos) : undefined,
        unit_totals: unitTotals,

        // Order Details
        order_details: orderDetails.map((item) => ({
          ...item,
          quantity: item.quantity !== undefined && item.quantity !== null ? Number(item.quantity) : undefined,
          rate: item.rate !== undefined && item.rate !== null ? Number(item.rate) : undefined,
          amount: item.amount !== undefined && item.amount !== null ? Number(item.amount) : undefined,
        })),

        // Payment status
        payment_status: paymentStatus,
        payment_mode: paymentMode,
        payment_date: paymentDate,
        payment_notes: paymentNotes.trim(),

        // Document attachment
        file_data: attachedFile?.data,
        file_name: attachedFile?.name,
        file_type: attachedFile?.type,
      };

      await onSaveBill(billRecord);

      // If in multi-bill scan flow and there are more bills to review:
      if (extractedBills.length > 1 && currentBillIndex < extractedBills.length - 1) {
        const nextIndex = currentBillIndex + 1;
        setCurrentBillIndex(nextIndex);
        loadBillDataIntoForm(extractedBills[nextIndex]);
        alert(
          `Bill ${currentBillIndex + 1} saved successfully! Now reviewing Bill ${nextIndex + 1} of ${extractedBills.length}.`
        );
      } else {
        alert(
          editingBill
            ? 'Purchase Bill updated successfully!'
            : 'Purchase Bill saved successfully!'
        );
        onCancel();
      }
    } catch (err: any) {
      setFormError(err.message || 'Error saving purchase bill.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // =========================================================================
  // VIEW 1: CHOICE SELECTION (SCAN vs MANUAL ENTRY)
  // =========================================================================
  if (mode === 'choose') {
    return (
      <div className="max-w-4xl mx-auto space-y-8 py-4 sm:py-8 px-2 sm:px-4">
        {/* Header */}
        <div className="text-center space-y-2">
          <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold uppercase tracking-wider">
            Purchase Billing
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Create New Purchase Bill
          </h1>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            Choose how you would like to enter this vendor bill into your records.
          </p>
        </div>

        {/* 2 Entry Option Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          {/* OPTION 1: SCAN & AUTO-EXTRACT */}
          <div
            onClick={() => setMode('scan')}
            className="group relative bg-white border-2 border-slate-200 hover:border-emerald-500 rounded-2xl p-6 sm:p-8 cursor-pointer shadow-sm hover:shadow-xl transition-all duration-200 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20 group-hover:scale-105 transition-transform">
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                    Scan & Auto-Extract
                  </h3>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase rounded">
                    AI Powered
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  Upload an original vendor invoice PDF or scanned image. Gemini AI will automatically extract line items, taxes, GSTINs, and vendor details for your approval.
                </p>
              </div>
            </div>

            <div className="pt-6 flex items-center justify-between text-xs font-bold text-emerald-600 group-hover:translate-x-1 transition-transform">
              <span>Upload Document</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </div>

          {/* OPTION 2: MANUAL ENTRY */}
          <div
            onClick={() => setMode('form')}
            className="group relative bg-white border-2 border-slate-200 hover:border-blue-500 rounded-2xl p-6 sm:p-8 cursor-pointer shadow-sm hover:shadow-xl transition-all duration-200 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:scale-105 transition-transform">
                <Edit3 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Manual Entry
                </h3>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  Fill in vendor bill details manually into structured fields, customize line items, calculate GST breakdown, and attach the original bill PDF or image.
                </p>
              </div>
            </div>

            <div className="pt-6 flex items-center justify-between text-xs font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
              <span>Open Blank Form</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Back to Bills button */}
        <div className="text-center pt-4">
          <button
            onClick={onCancel}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          >
            Cancel and Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: SCAN UPLOAD ZONE
  // =========================================================================
  if (mode === 'scan') {
    return (
      <div className="max-w-3xl mx-auto space-y-6 py-6 px-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Scan & Extract Bill
            </h1>
            <p className="text-xs text-slate-500">
              Upload vendor tax invoice PDF or picture (supports multi-page & printed/handwritten scans).
            </p>
          </div>
          <button
            onClick={() => setMode('choose')}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            Back
          </button>
        </div>

        {scanError && (
          <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-600 mt-0.5" />
            <div>
              <p className="font-bold">Extraction Error</p>
              <p className="mt-0.5">{scanError}</p>
            </div>
          </div>
        )}

        {/* Dropzone */}
        <div className="bg-white border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-8 sm:p-12 text-center transition-all">
          {isScanning ? (
            <div className="py-8 space-y-4">
              <RefreshCw className="w-10 h-10 text-emerald-600 animate-spin mx-auto" />
              <div>
                <p className="text-base font-bold text-slate-900">
                  {scanStatusMessage || 'Extracting Bill Details...'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Parsing vendor GSTIN, addresses, line items, and taxes with Gemini Vision AI.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <Upload className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Select or Drag & Drop Bill Document
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Supports PDF, PNG, JPG, or WebP files
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                <label className="inline-flex items-center px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl cursor-pointer shadow-md shadow-emerald-600/20 transition-all">
                  <span>Browse Document</span>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        handleFileUpload(e.target.files[0]);
                      }
                    }}
                  />
                </label>

                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-xs text-slate-500 font-medium">Model:</span>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="text-xs font-semibold text-slate-700 bg-transparent border-none focus:outline-hidden cursor-pointer"
                  >
                    <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Ultra Fast)</option>
                    <option value="gemini-3.8-flash">Gemini 3.8 Flash (High Accuracy)</option>
                    <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Fast)</option>
                    <option value="gemini-3.5-flash">Gemini 3.5 Flash</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Auto GSTIN Matching
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Multi-Page Support
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: MANUAL ENTRY & SCANNED DATA REVIEW FORM
  // =========================================================================
  return (
    <div className="max-w-6xl mx-auto space-y-6 py-4 sm:py-6 px-2 sm:px-4">
      {/* Top Banner & Multi-Bill Stepper */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase rounded-full">
              {editingBill ? 'Edit Bill' : 'New Purchase Bill'}
            </span>
            {extractedBills.length > 0 && (
              <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded">
                AI Extracted
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            {editingBill ? `Editing Bill #${editingBill.invoice_number || editingBill.id}` : 'Inward Purchase Bill'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Record supplier invoice, GST inputs, and attached document.
          </p>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
          {/* Multi-Bill Carousel Controls */}
          {extractedBills.length > 1 && (
            <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
              <button
                type="button"
                disabled={currentBillIndex === 0}
                onClick={() => {
                  const prev = currentBillIndex - 1;
                  setCurrentBillIndex(prev);
                  loadBillDataIntoForm(extractedBills[prev]);
                }}
                className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                title="Previous Bill"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-slate-800">
                Bill {currentBillIndex + 1} of {extractedBills.length}
              </span>
              <button
                type="button"
                disabled={currentBillIndex === extractedBills.length - 1}
                onClick={() => {
                  const next = currentBillIndex + 1;
                  setCurrentBillIndex(next);
                  loadBillDataIntoForm(extractedBills[next]);
                }}
                className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                title="Next Bill"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {attachedFile && (
            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View Document</span>
            </button>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>

      {formError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmitBill} className="space-y-6">
        
        {/* ==============================================================
            SECTION 1: SELLER DETAILS (VENDOR)
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2 text-slate-900">
              <Store className="w-5 h-5 text-emerald-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Seller Information (Vendor)
              </h2>
            </div>

            {/* Quick Vendor Dropdown */}
            {vendors.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Select Registered Vendor:</span>
                <select
                  value={vendorId}
                  onChange={(e) => handleSelectVendor(e.target.value)}
                  className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">-- Choose Vendor (Auto-fills) --</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.companyName} ({v.gstin})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {(() => {
            const { matchedVendor, keepExistingDue, computedDueDate, computedDueTerm, activeDays } =
              resolveBillDueInfo();
            if (!computedDueDate || (!matchedVendor && !editingBill?.due_date && !sellerGstin.trim())) {
              return null;
            }
            return (
              <p className="text-xs text-slate-500 font-medium">
                Due Date:{' '}
                <span className="font-mono font-bold text-slate-800">
                  {formatDueDateLabel(computedDueDate)}
                </span>
                {!keepExistingDue && (
                  <span className="text-slate-400 ml-1">
                    ({formatDueSpanLabel(computedDueTerm, activeDays)}
                    {!matchedVendor ? ' — default' : ''})
                  </span>
                )}
              </p>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Seller Name
              </label>
              <input
                type="text"
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
                placeholder="Vendor / Supplier Company Name"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Seller GSTIN <span className="text-rose-500">* (Mandatory)</span>
              </label>
              <input
                type="text"
                required
                maxLength={15}
                value={sellerGstin}
                onChange={(e) => setSellerGstin(e.target.value.toUpperCase())}
                placeholder="15-digit GSTIN (e.g. 29ABCDE1234F1Z1)"
                className="w-full text-xs font-mono font-bold px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Seller State Name
              </label>
              <input
                type="text"
                value={sellerStateName}
                onChange={(e) => setSellerStateName(e.target.value)}
                placeholder="e.g. West Bengal"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Seller Address
              </label>
              <input
                type="text"
                value={sellerAddress}
                onChange={(e) => setSellerAddress(e.target.value)}
                placeholder="Registered vendor address"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Seller State Code
              </label>
              <input
                type="text"
                value={sellerStateCode}
                onChange={(e) => setSellerStateCode(e.target.value)}
                placeholder="e.g. 19"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* ==============================================================
            SECTION 2: BUYER DETAILS (OUR ENTITY)
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-slate-900">
              <Building className="w-5 h-5 text-blue-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Buyer Information (Bill To)
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Buyer Name
              </label>
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Our Company Name"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Buyer GSTIN <span className="text-rose-500">* (Mandatory)</span>
              </label>
              <input
                type="text"
                required
                maxLength={15}
                value={buyerGstin}
                onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
                placeholder="15-digit Buyer GSTIN"
                className="w-full text-xs font-mono font-bold px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Buyer State Name
              </label>
              <input
                type="text"
                value={buyerStateName}
                onChange={(e) => setBuyerStateName(e.target.value)}
                placeholder="State Name"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Buyer Address
              </label>
              <input
                type="text"
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
                placeholder="Billing address"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Buyer State Code
              </label>
              <input
                type="text"
                value={buyerStateCode}
                onChange={(e) => setBuyerStateCode(e.target.value)}
                placeholder="e.g. 19"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* ==============================================================
            SECTION 3: CONSIGNEE DETAILS (SHIP TO)
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2 text-slate-900">
              <Truck className="w-5 h-5 text-indigo-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Consignee Information (Ship To)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCopyBuyerToConsignee}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1 rounded-lg transition-colors cursor-pointer"
            >
              Same as Buyer Details
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Consignee Name
              </label>
              <input
                type="text"
                value={consigneeName}
                onChange={(e) => setConsigneeName(e.target.value)}
                placeholder="Delivery recipient name"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Consignee GSTIN
              </label>
              <input
                type="text"
                maxLength={15}
                value={consigneeGstin}
                onChange={(e) => setConsigneeGstin(e.target.value.toUpperCase())}
                placeholder="15-digit Consignee GSTIN"
                className="w-full text-xs font-mono px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Consignee State Name
              </label>
              <input
                type="text"
                value={consigneeStateName}
                onChange={(e) => setConsigneeStateName(e.target.value)}
                placeholder="State Name"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Consignee Address
              </label>
              <input
                type="text"
                value={consigneeAddress}
                onChange={(e) => setConsigneeAddress(e.target.value)}
                placeholder="Delivery warehouse or site address"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Consignee State Code
              </label>
              <input
                type="text"
                value={consigneeStateCode}
                onChange={(e) => setConsigneeStateCode(e.target.value)}
                placeholder="e.g. 19"
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* ==============================================================
            SECTION 4: BILL META & ATTACHMENT
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-slate-900">
              <FileText className="w-5 h-5 text-amber-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Bill Identification & Attachment
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Invoice Number
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-2026-081"
                className="w-full text-xs font-mono font-bold px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Date of Purchase
              </label>
              <input
                type="date"
                value={dateOfPurchase}
                onChange={(e) => setDateOfPurchase(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Attached Bill Document
              </label>
              {attachedFile ? (
                <div className="flex items-center justify-between p-2 bg-slate-50 border border-slate-300 rounded-xl text-xs">
                  <div className="truncate mr-2">
                    <p className="font-semibold text-slate-800 truncate">{attachedFile.name}</p>
                    <p className="text-[10px] text-slate-400 uppercase">{attachedFile.type}</p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(true)}
                      className="p-1 text-slate-600 hover:text-emerald-600 cursor-pointer"
                      title="Preview"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <label className="p-1 text-slate-600 hover:text-blue-600 cursor-pointer" title="Replace file">
                      <Upload className="w-4 h-4" />
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const { dataUri, mimeType } = await prepareUploadDataUri(f);
                          setAttachedFile({ data: dataUri, name: f.name, type: mimeType });
                        }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-2.5 bg-slate-50 border border-dashed border-slate-300 hover:border-emerald-500 rounded-xl text-xs font-semibold text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>Attach PDF / Image</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const { dataUri, mimeType } = await prepareUploadDataUri(f);
                      setAttachedFile({ data: dataUri, name: f.name, type: mimeType });
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* ==============================================================
            SECTION 5: LINE ITEMS (ORDER DETAILS)
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2 text-slate-900">
              <FileSpreadsheet className="w-5 h-5 text-teal-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Line Items (Order Details)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleAddLineItem}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </button>
          </div>

          {/* Desktop Table / Mobile Cards */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-extrabold uppercase text-[10px]">
                  <th className="py-2 px-2">Description</th>
                  <th className="py-2 px-2 w-28">HSN/SAC</th>
                  <th className="py-2 px-2 w-24">Qty</th>
                  <th className="py-2 px-2 w-24">Unit</th>
                  <th className="py-2 px-2 w-28">Rate (₹)</th>
                  <th className="py-2 px-2 w-32">Amount (₹)</th>
                  <th className="py-2 px-2 w-10 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orderDetails.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50/50">
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={item.description || ''}
                        onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                        placeholder="Product / Service description"
                        className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-teal-500 focus:bg-white"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={item.hsn_sac_code || ''}
                        onChange={(e) => handleItemChange(idx, 'hsn_sac_code', e.target.value)}
                        placeholder="HSN/SAC"
                        className="w-full text-xs font-mono px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-teal-500 focus:bg-white"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="any"
                        value={item.quantity ?? ''}
                        onChange={(e) =>
                          handleItemChange(
                            idx,
                            'quantity',
                            e.target.value === '' ? undefined : Number(e.target.value)
                          )
                        }
                        placeholder="0"
                        className="w-full text-xs font-semibold px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-teal-500 focus:bg-white"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        value={item.unit || ''}
                        onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                        placeholder="KGS, nos"
                        className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-teal-500 focus:bg-white"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="any"
                        value={item.rate ?? ''}
                        onChange={(e) =>
                          handleItemChange(
                            idx,
                            'rate',
                            e.target.value === '' ? undefined : Number(e.target.value)
                          )
                        }
                        placeholder="0.00"
                        className="w-full text-xs font-semibold px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-teal-500 focus:bg-white"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="any"
                        value={item.amount ?? ''}
                        onChange={(e) =>
                          handleItemChange(
                            idx,
                            'amount',
                            e.target.value === '' ? undefined : Number(e.target.value)
                          )
                        }
                        placeholder="0.00"
                        className="w-full text-xs font-bold text-slate-800 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-teal-500 focus:bg-white"
                      />
                    </td>
                    <td className="py-2 px-2 text-center">
                      {orderDetails.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLineItem(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ==============================================================
            SECTION 6: TAXES & TOTALS
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-slate-900">
              <FileCheck className="w-5 h-5 text-emerald-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Tax Breakdown & Totals
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Taxable Value (₹)
              </label>
              <input
                type="number"
                step="any"
                value={taxableValue}
                onChange={(e) => setTaxableValue(e.target.value)}
                placeholder="0.00"
                className="w-full text-xs font-bold px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                CGST Rate (%) & Amount (₹)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={cgstRate}
                  onChange={(e) => setCgstRate(e.target.value)}
                  placeholder="%"
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
                <input
                  type="number"
                  step="any"
                  value={cgstAmount}
                  onChange={(e) => setCgstAmount(e.target.value)}
                  placeholder="₹"
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                SGST Rate (%) & Amount (₹)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={sgstRate}
                  onChange={(e) => setSgstRate(e.target.value)}
                  placeholder="%"
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
                <input
                  type="number"
                  step="any"
                  value={sgstAmount}
                  onChange={(e) => setSgstAmount(e.target.value)}
                  placeholder="₹"
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                IGST Rate (%) & Amount (₹)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={igstRate}
                  onChange={(e) => setIgstRate(e.target.value)}
                  placeholder="%"
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
                <input
                  type="number"
                  step="any"
                  value={igstAmount}
                  onChange={(e) => setIgstAmount(e.target.value)}
                  placeholder="₹"
                  className="w-full text-xs px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                />
              </div>
            </div>

            {/* Total Nos & Unit Totals */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Total Nos (Sum Qty)
              </label>
              <input
                type="number"
                step="any"
                value={totalNos}
                onChange={(e) => setTotalNos(e.target.value)}
                placeholder="0"
                className="w-full text-xs font-semibold px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Unit Totals Breakdown
              </label>
              <div className="flex flex-wrap gap-2 py-1.5">
                {unitTotals.length > 0 ? (
                  unitTotals.map((u, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold rounded-lg"
                    >
                      {u.total} {u.unit}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400 italic">No grouped unit totals computed yet</span>
                )}
              </div>
            </div>

            {/* Grand Total Amount */}
            <div>
              <label className="block text-xs font-bold text-emerald-800 mb-1">
                Total Bill Amount (₹)
              </label>
              <input
                type="number"
                step="any"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="0.00"
                className="w-full text-sm font-extrabold text-emerald-700 px-3 py-2 bg-emerald-50/50 border-2 border-emerald-500 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* ==============================================================
            SECTION 7: PAYMENT STATUS
           ============================================================== */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-slate-900">
              <CreditCard className="w-5 h-5 text-violet-600" />
              <h2 className="text-sm font-bold uppercase tracking-wider">
                Payment Status & Mode
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Status
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'Paid' | 'Pending')}
                className="w-full text-xs font-bold px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-violet-500"
              >
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
              </select>
            </div>

            {paymentStatus === 'Paid' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full text-xs font-medium px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    <option value="Net Banking">Net Banking / NEFT / RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Reference / Notes
                  </label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="Transaction ID / Cheque No"
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Submit Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-6 py-2.5 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto px-8 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Saving Bill...</span>
              </>
            ) : extractedBills.length > 1 && currentBillIndex < extractedBills.length - 1 ? (
              <>
                <span>Save & Review Next Bill ({currentBillIndex + 2} of {extractedBills.length})</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <span>Save Purchase Bill</span>
            )}
          </button>
        </div>
      </form>

      {/* ==============================================================
          MODAL: NEW VENDOR APPROVAL DASHBOARD
         ============================================================== */}
      {showNewVendorModal && newVendorDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <Store className="w-5 h-5" />
                <h3 className="text-base font-extrabold">New Vendor Detected</h3>
              </div>
              <button
                onClick={() => setShowNewVendorModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              This invoice contains a supplier GSTIN that is not yet registered in your Vendor Directory. Approve adding them as a new vendor below:
            </p>

            <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                  Vendor Name
                </label>
                <input
                  type="text"
                  value={newVendorDraft.companyName}
                  onChange={(e) =>
                    setNewVendorDraft({ ...newVendorDraft, companyName: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                  GSTIN <span className="text-rose-500">* (Mandatory & Unique)</span>
                </label>
                <input
                  type="text"
                  value={newVendorDraft.gstin}
                  onChange={(e) =>
                    setNewVendorDraft({ ...newVendorDraft, gstin: e.target.value.toUpperCase() })
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono font-bold text-emerald-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                  Registered Address
                </label>
                <input
                  type="text"
                  value={newVendorDraft.address}
                  onChange={(e) =>
                    setNewVendorDraft({ ...newVendorDraft, address: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                    State
                  </label>
                  <input
                    type="text"
                    value={newVendorDraft.state}
                    onChange={(e) =>
                      setNewVendorDraft({ ...newVendorDraft, state: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                    State Code
                  </label>
                  <input
                    type="text"
                    value={newVendorDraft.stateCode}
                    onChange={(e) =>
                      setNewVendorDraft({ ...newVendorDraft, stateCode: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                <DueSpanSelector
                  compact
                  accent="emerald"
                  label="Due Date Span"
                  dueTerm={newVendorDraft.dueTerm}
                  dueTermDays={newVendorDraft.dueTermDays}
                  onChange={(nextTerm, nextDays) =>
                    setNewVendorDraft({
                      ...newVendorDraft,
                      dueTerm: nextTerm,
                      dueTermDays: nextDays,
                    })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewVendorModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Skip For Now
              </button>
              <button
                type="button"
                onClick={handleApproveNewVendor}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Approve & Register Vendor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          MODAL: VIEW ATTACHED DOCUMENT
         ============================================================== */}
      {showPreviewModal && attachedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                <span className="font-bold text-sm text-slate-800 truncate max-w-xs sm:max-w-md">
                  {attachedFile.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={attachedFile.data}
                  download={attachedFile.name}
                  className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition-colors"
                >
                  Download
                </a>
                <button
                  onClick={() => setShowPreviewModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-800 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center">
              {attachedFile.type === 'application/pdf' ? (
                <iframe
                  src={attachedFile.data}
                  className="w-full h-full rounded-xl border border-slate-300 bg-white"
                  title="Attached PDF Preview"
                />
              ) : (
                <img
                  src={attachedFile.data}
                  alt={attachedFile.name}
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

import React, { useEffect, useState } from 'react';
import {
  AppUser,
  Customer,
  InformalInvoice,
  InformalLineItem,
  InformalPurchaseBill,
  Product,
  Vendor,
} from '../types';
import {
  calculateDueDateFromTerm,
  formatDueDateLabel,
  formatDueSpanLabel,
} from './DueDatePicker';
import { generateInformalInvoicePdfBase64 } from '../utils/informalPdfHelper';
import { loadInformalPurchaseBillFile } from '../utils/informalHelper';
import { prepareUploadDataUri } from '../utils/fileHelper';
import {
  ArrowLeft,
  FileText,
  Package,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface BasePartyOption {
  id: string;
  name: string;
  gstin: string;
  address: string;
  dueTerm?: Customer['dueTerm'];
  dueTermDays?: number;
}

interface InformalDocFormInnerProps {
  mode: 'sell' | 'purchase';
  parties: BasePartyOption[];
  products: Product[];
  initialData?: {
    id: string;
    partyId?: string;
    partyName: string;
    invoiceNumber: string;
    date: string;
    dueDate?: string;
    dueTerm?: string;
    notes?: string;
    items: InformalLineItem[];
    status: 'Paid' | 'Pending' | 'Cancelled';
    fileData?: string;
    fileName?: string;
    fileType?: string;
  } | null;
  company: any;
  onLoadInitialAttachment?: () => Promise<{ file_data: string; file_name?: string; file_type?: string } | null>;
  onSave: (payload: {
    id?: string;
    party?: BasePartyOption;
    partyName: string;
    invoiceNumber: string;
    date: string;
    dueDate?: string;
    dueTerm?: string;
    notes?: string;
    items: InformalLineItem[];
    amount: number;
    status: 'Paid' | 'Pending' | 'Cancelled';
    attachment?: { data: string; name: string; type: string } | null;
  }) => Promise<void>;
  onCancel: () => void;
}

const INF_FORM_THEMES = {
  sell: {
    badge: 'bg-indigo-100 text-indigo-800',
    badgeText: 'Informal Sell (No GST)',
    accentText: 'text-indigo-600',
    focus: 'focus:ring-indigo-500/20 focus:border-indigo-500',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20',
    totalText: 'text-indigo-600',
    addRowBtn: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700',
  },
  purchase: {
    badge: 'bg-amber-100 text-amber-800',
    badgeText: 'Informal Purchase (No GST)',
    accentText: 'text-amber-600',
    focus: 'focus:ring-amber-500/20 focus:border-amber-500',
    primaryBtn: 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20',
    totalText: 'text-amber-700',
    addRowBtn: 'bg-amber-50 hover:bg-amber-100 text-amber-700',
  },
} as const;

function InformalDocFormInner({
  mode,
  parties,
  products,
  initialData = null,
  onLoadInitialAttachment,
  onSave,
  onCancel,
}: InformalDocFormInnerProps) {
  const isSell = mode === 'sell';
  const theme = INF_FORM_THEMES[mode];
  const partyLabel = isSell ? 'Customer' : 'Vendor';
  const docLabel = isSell ? 'Invoice' : 'Bill';

  const todayYmd = new Date().toISOString().split('T')[0];

  const [selectedPartyId, setSelectedPartyId] = useState(initialData?.partyId || '');
  const [invoiceNumber, setInvoiceNumber] = useState(initialData?.invoiceNumber || '');
  const [date, setDate] = useState(initialData?.date || todayYmd);
  const [notes, setNotes] = useState(initialData?.notes || '');
  const [status, setStatus] = useState<'Paid' | 'Pending' | 'Cancelled'>(
    initialData?.status || 'Pending'
  );
  const [items, setItems] = useState<InformalLineItem[]>(
    initialData?.items && initialData.items.length > 0
      ? initialData.items
      : [{ name: '', quantity: 1, unit: 'Nos', rate: 0, amount: 0 }]
  );
  const [draftNums, setDraftNums] = useState<Record<string, string>>({});
  const [productSearchText, setProductSearchText] = useState('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);

  const [attachedFile, setAttachedFile] = useState<{
    data: string;
    name: string;
    type: string;
  } | null>(
    initialData?.fileName
      ? {
          data: initialData.fileData || '',
          name: initialData.fileName,
          type: initialData.fileType || 'application/pdf',
        }
      : null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!initialData && selectedPartyId === '') {
      setDate(new Date().toISOString().split('T')[0]);
    }
  }, []);

  useEffect(() => {
    if (!initialData && parties.length > 0) return;
    if (initialData && !selectedPartyId) {
      const matched = parties.find(
        (p) => p.name.trim().toLowerCase() === initialData.partyName.trim().toLowerCase()
      );
      if (matched) setSelectedPartyId(matched.id);
    }
  }, [initialData, parties]);

  useEffect(() => {
    if (!isSell && initialData?.fileName && !initialData.fileData && onLoadInitialAttachment) {
      onLoadInitialAttachment().then((f) => {
        if (f?.file_data) {
          setAttachedFile({
            data: f.file_data,
            name: f.file_name || initialData.fileName || 'bill_attachment',
            type: f.file_type || initialData.fileType || 'application/pdf',
          });
        }
      });
    }
  }, [initialData?.id]);

  const selectedPartyObj = parties.find((p) => p.id === selectedPartyId);

  const resolveDueInfo = () => {
    const docDate = date || todayYmd;
    const term = selectedPartyObj?.dueTerm || '3m';
    const days = selectedPartyObj?.dueTermDays;

    const dateChanged = initialData ? docDate !== initialData.date : true;
    const partyChanged = initialData
      ? selectedPartyId !== initialData.partyId &&
        selectedPartyObj?.name.trim().toLowerCase() !== initialData.partyName.trim().toLowerCase()
      : true;
    const keepExisting = Boolean(initialData?.dueDate && !dateChanged && !partyChanged);

    const computedDueDate = keepExisting
      ? initialData!.dueDate
      : selectedPartyObj
      ? calculateDueDateFromTerm(docDate, term, days)
      : '';
    const computedDueTerm = keepExisting ? initialData!.dueTerm || term : term;

    return { computedDueDate, computedDueTerm, keepExisting, term, days };
  };

  const { computedDueDate, keepExisting, term, days } = resolveDueInfo();

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(productSearchText.toLowerCase()) ||
      (p.sku || '').toLowerCase().includes(productSearchText.toLowerCase()) ||
      (p.hsnCode || '').includes(productSearchText)
  );

  const handleSelectProduct = (product: Product) => {
    const rateVal = Number(product.price || 0);
    const nextItem: InformalLineItem = {
      name: product.name,
      quantity: 1,
      unit: product.unit || 'Nos',
      rate: rateVal,
      amount: rateVal,
    };
    setItems((prev) => {
      // Replace single untouched blank row cleanly instead of keeping an empty stub row
      if (prev.length === 1 && !prev[0].name.trim() && prev[0].rate === 0) {
        return [nextItem];
      }
      return [...prev, nextItem];
    });
    setDraftNums({});
    setProductSearchText('');
    setShowProductDropdown(false);
  };

  const handleAddManualRow = () => {
    setItems((prev) => [...prev, { name: '', quantity: 1, unit: 'Nos', rate: 0, amount: 0 }]);
  };

  const handleRemoveRow = (idx: number) => {
    setDraftNums({});
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const updateItemField = (idx: number, field: keyof InformalLineItem, value: any) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [field]: value };
        if (field === 'quantity' || field === 'rate') {
          const q = Number(field === 'quantity' ? value : next.quantity) || 0;
          const r = Number(field === 'rate' ? value : next.rate) || 0;
          next.amount = Math.round(q * r * 100) / 100;
        }
        return next;
      })
    );
  };

  const handleNumericDraftChange = (idx: number, field: 'quantity' | 'rate', raw: string) => {
    const key = `${idx}-${field}`;
    setDraftNums((prev) => ({ ...prev, [key]: raw }));
    const parsed = raw.trim() === '' ? 0 : Math.max(0, Number(raw) || 0);
    updateItemField(idx, field, parsed);
  };

  const handleNumericDraftBlur = (idx: number, field: 'quantity' | 'rate') => {
    const key = `${idx}-${field}`;
    setDraftNums((prev) => {
      if (!(key in prev)) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const totalAmount = Math.round(
    items.reduce((sum, it) => sum + Number(it.quantity || 0) * Number(it.rate || 0), 0) * 100
  ) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedPartyObj) {
      alert(`Please select a ${partyLabel.toLowerCase()} first.`);
      return;
    }
    if (!invoiceNumber.trim()) {
      alert(`Please enter an ${docLabel} Number.`);
      return;
    }
    if (items.length === 0) {
      alert('Please add at least one item.');
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.name.trim()) {
        alert(`Item name/description cannot be empty for row #${i + 1}.`);
        return;
      }
      if (Number(it.quantity) <= 0) {
        alert(`Please enter a valid quantity greater than zero for row #${i + 1}.`);
        return;
      }
      if (Number(it.rate) < 0) {
        alert(`Rate cannot be negative for row #${i + 1}.`);
        return;
      }
    }

    const { computedDueDate: finalDueDate, computedDueTerm: finalDueTerm } = resolveDueInfo();
    setIsSubmitting(true);
    try {
      await onSave({
        id: initialData?.id,
        party: selectedPartyObj,
        partyName: selectedPartyObj.name,
        invoiceNumber: invoiceNumber.trim(),
        date: date || todayYmd,
        dueDate: finalDueDate || undefined,
        dueTerm: finalDueTerm || undefined,
        notes: notes.trim() || undefined,
        items: items.map((it) => ({
          name: it.name.trim(),
          quantity: Number(it.quantity),
          unit: (it.unit || 'Nos').trim(),
          rate: Number(it.rate),
          amount: Math.round(Number(it.quantity) * Number(it.rate) * 100) / 100,
        })),
        amount: totalAmount,
        status,
        attachment: attachedFile,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${theme.badge}`}>
            {theme.badgeText}
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-1">
            {initialData ? `Edit Informal ${docLabel}` : `Create Informal ${docLabel}`}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Simple non-GST {docLabel.toLowerCase()} tracking with zero tax calculation and automatic {partyLabel.toLowerCase()} due dates.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className={`text-xs sm:text-sm font-semibold flex items-center cursor-pointer ${theme.accentText}`}
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Cancel &amp; Return
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SECTION 1: BASIC DETAILS */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileText className={`w-5 h-5 ${theme.accentText}`} />
            <h2 className="font-bold text-sm uppercase tracking-wider text-slate-900">
              {docLabel} &amp; {partyLabel} Details
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Party Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Select {partyLabel} <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={selectedPartyId}
                onChange={(e) => setSelectedPartyId(e.target.value)}
                className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 ${theme.focus}`}
              >
                <option value="">-- Choose {partyLabel} --</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.gstin ? ` (${p.gstin})` : ''}
                  </option>
                ))}
              </select>
              {computedDueDate && (
                <p className="mt-1.5 text-xs text-slate-500 font-medium">
                  Due Date:{' '}
                  <span className="font-mono font-bold text-slate-800">
                    {formatDueDateLabel(computedDueDate)}
                  </span>
                  {!keepExisting && selectedPartyObj && (
                    <span className="text-slate-400 ml-1">
                      ({formatDueSpanLabel(term, days)})
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* Invoice / Bill Number & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {docLabel} Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder={isSell ? 'e.g. EST-001 / Memo-12' : 'e.g. BILL-42 / Ref-99'}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 ${theme.focus}`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 ${theme.focus}`}
                />
              </div>
            </div>

            {/* Status & Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Paid' | 'Pending' | 'Cancelled')}
                className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 ${theme.focus}`}
              >
                <option value="Pending">Pending (Tracked in Ledger)</option>
                <option value="Paid">Paid</option>
                {isSell && <option value="Cancelled">Cancelled (Excluded from Ledger)</option>}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Notes <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks or reference..."
                className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 ${theme.focus}`}
              />
            </div>
          </div>

          {/* Optional File Attachment on Informal Purchase */}
          {!isSell && (
            <div className="pt-3 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Attach Bill Copy (PDF / Image){' '}
                <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              {attachedFile ? (
                <div className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <div className="flex items-center gap-2 truncate mr-2">
                    <FileText className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span className="font-semibold text-slate-800 truncate">{attachedFile.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-amber-700 hover:underline font-bold cursor-pointer">
                      Replace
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
                    <button
                      type="button"
                      onClick={() => setAttachedFile(null)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-2.5 bg-slate-50 border border-dashed border-slate-300 hover:border-amber-500 rounded-xl text-xs font-semibold text-slate-600 hover:text-amber-700 cursor-pointer transition-colors">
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
          )}
        </div>

        {/* SECTION 2: LINE ITEMS (NO GST) */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Package className={`w-5 h-5 ${theme.accentText}`} />
              <h2 className="font-bold text-sm uppercase tracking-wider text-slate-900">
                Items &amp; Rates (No GST)
              </h2>
            </div>
            <button
              type="button"
              onClick={handleAddManualRow}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer ${theme.addRowBtn}`}
            >
              <Plus className="w-3.5 h-3.5" /> Add Manual Item
            </button>
          </div>

          {/* Product Quick Search */}
          {products.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={productSearchText}
                onChange={(e) => {
                  setProductSearchText(e.target.value);
                  setShowProductDropdown(true);
                }}
                onFocus={() => setShowProductDropdown(true)}
                placeholder="Search saved products to quick-add (no GST applied)..."
                className={`w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 ${theme.focus}`}
              />
              {showProductDropdown && productSearchText.trim() !== '' && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-40 max-h-56 overflow-y-auto divide-y divide-slate-100">
                  {filteredProducts.length > 0 ? (
                    filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectProduct(p)}
                        className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-800">{p.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {p.sku ? `SKU: ${p.sku} • ` : ''}Unit: {p.unit || 'Nos'}
                          </div>
                        </div>
                        <span className={`font-mono font-bold ${theme.totalText}`}>
                          ₹{Number(p.price || 0).toFixed(2)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-4 py-3 text-xs text-slate-400">No matching products found.</div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-b border-slate-200">
                  <th className="py-2.5 px-3 w-10 text-center">#</th>
                  <th className="py-2.5 px-3">Item Description</th>
                  <th className="py-2.5 px-3 w-28">Quantity</th>
                  <th className="py-2.5 px-3 w-24">Unit</th>
                  <th className="py-2.5 px-3 w-32">Rate (₹)</th>
                  <th className="py-2.5 px-3 w-32 text-right">Amount (₹)</th>
                  <th className="py-2.5 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        required
                        value={item.name}
                        onChange={(e) => updateItemField(idx, 'name', e.target.value)}
                        placeholder="Enter item name or description"
                        className={`w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none ${theme.focus}`}
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        required
                        value={draftNums[`${idx}-quantity`] ?? (item.quantity > 0 ? String(item.quantity) : '')}
                        onChange={(e) => handleNumericDraftChange(idx, 'quantity', e.target.value)}
                        onBlur={() => handleNumericDraftBlur(idx, 'quantity')}
                        placeholder="0"
                        className={`w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-none ${theme.focus}`}
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={item.unit}
                        onChange={(e) => updateItemField(idx, 'unit', e.target.value)}
                        placeholder="Nos / Kg"
                        className={`w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none ${theme.focus}`}
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        value={draftNums[`${idx}-rate`] ?? (item.rate > 0 ? String(item.rate) : '')}
                        onChange={(e) => handleNumericDraftChange(idx, 'rate', e.target.value)}
                        onBlur={() => handleNumericDraftBlur(idx, 'rate')}
                        placeholder="0.00"
                        className={`w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800 focus:outline-none ${theme.focus}`}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      ₹ {(Number(item.quantity || 0) * Number(item.rate || 0)).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        disabled={items.length <= 1}
                        className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-200/80">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Total {docLabel} Amount (No GST)
            </span>
            <span className={`font-mono font-black text-lg ${theme.totalText}`}>
              ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-xs sm:text-sm rounded-xl cursor-pointer"
          >
            Cancel &amp; Return
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={`px-6 py-2.5 text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${theme.primaryBtn}`}
          >
            <Save className="w-4 h-4" />
            <span>
              {isSubmitting
                ? isSell
                  ? 'Compiling PDF & Saving...'
                  : 'Saving...'
                : initialData
                ? `Update Informal ${docLabel}`
                : `Save Informal ${docLabel}`}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

// =========================================================================
// EXPORTED WRAPPERS
// =========================================================================

interface InformalSellFormProps {
  customers: Customer[];
  products: Product[];
  company: any;
  editingInvoice?: InformalInvoice | null;
  onSaveInvoice: (invoice: InformalInvoice) => Promise<void>;
  onCancel: () => void;
}

export function InformalSellInvoiceForm({
  customers,
  products,
  company,
  editingInvoice = null,
  onSaveInvoice,
  onCancel,
}: InformalSellFormProps) {
  const parties: BasePartyOption[] = customers.map((c) => ({
    id: c.id,
    name: c.companyName,
    gstin: c.gstin || '',
    address: c.address || (c.addresses?.[0] ? `${c.addresses[0].line1}, ${c.addresses[0].city}` : ''),
    dueTerm: c.dueTerm,
    dueTermDays: c.dueTermDays,
  }));

  return (
    <InformalDocFormInner
      mode="sell"
      parties={parties}
      products={products}
      company={company}
      initialData={
        editingInvoice
          ? {
              id: editingInvoice.id,
              partyId: editingInvoice.customerId,
              partyName: editingInvoice.customerName,
              invoiceNumber: editingInvoice.invoiceNumber,
              date: editingInvoice.date,
              dueDate: editingInvoice.dueDate,
              dueTerm: editingInvoice.dueTerm,
              notes: editingInvoice.notes,
              items: editingInvoice.items,
              status: editingInvoice.status === 'Deleted' ? 'Pending' : editingInvoice.status,
            }
          : null
      }
      onSave={async (payload) => {
        const custObj = customers.find((c) => c.id === payload.party?.id);
        const compiled: InformalInvoice = {
          id: payload.id || `new-${Date.now()}`,
          companyId: company?.id,
          invoiceNumber: payload.invoiceNumber,
          date: payload.date,
          dueDate: payload.dueDate,
          dueTerm: payload.dueTerm,
          customerId: payload.party?.id,
          customerName: payload.partyName,
          customerAddress: payload.party?.address,
          notes: payload.notes,
          items: payload.items,
          amount: payload.amount,
          status: payload.status,
          createdAt: editingInvoice?.createdAt,
        };
        try {
          compiled.pdfData = await generateInformalInvoicePdfBase64(compiled, company, custObj);
        } catch (err) {
          console.error('Informal PDF generation failed:', err);
        }
        await onSaveInvoice(compiled);
      }}
      onCancel={onCancel}
    />
  );
}

interface InformalPurchaseFormProps {
  vendors: Vendor[];
  products: Product[];
  company: any;
  currentUser?: AppUser | null;
  editingBill?: InformalPurchaseBill | null;
  onSaveBill: (bill: InformalPurchaseBill) => Promise<void>;
  onCancel: () => void;
}

export function InformalPurchaseBillForm({
  vendors,
  products,
  company,
  editingBill = null,
  onSaveBill,
  onCancel,
}: InformalPurchaseFormProps) {
  const parties: BasePartyOption[] = vendors.map((v) => ({
    id: v.id,
    name: v.companyName,
    gstin: v.gstin || '',
    address: v.address || '',
    dueTerm: v.dueTerm,
    dueTermDays: v.dueTermDays,
  }));

  return (
    <InformalDocFormInner
      mode="purchase"
      parties={parties}
      products={products}
      company={company}
      initialData={
        editingBill
          ? {
              id: editingBill.id,
              partyId: editingBill.vendorId,
              partyName: editingBill.vendorName,
              invoiceNumber: editingBill.invoiceNumber,
              date: editingBill.date,
              dueDate: editingBill.dueDate,
              dueTerm: editingBill.dueTerm,
              notes: editingBill.notes,
              items: editingBill.items,
              status: editingBill.paymentStatus,
              fileData: editingBill.file_data,
              fileName: editingBill.file_name,
              fileType: editingBill.file_type,
            }
          : null
      }
      onLoadInitialAttachment={
        editingBill?.id && editingBill.file_name
          ? () => loadInformalPurchaseBillFile(editingBill.id, editingBill.companyId)
          : undefined
      }
      onSave={async (payload) => {
        const billRecord: InformalPurchaseBill = {
          id: payload.id || `new-${Date.now()}`,
          companyId: company?.id,
          vendorId: payload.party?.id,
          vendorName: payload.partyName,
          vendorGstin: payload.party?.gstin || undefined,
          invoiceNumber: payload.invoiceNumber,
          date: payload.date,
          dueDate: payload.dueDate,
          dueTerm: payload.dueTerm,
          notes: payload.notes,
          items: payload.items,
          amount: payload.amount,
          paymentStatus: payload.status === 'Paid' ? 'Paid' : 'Pending',
          file_data: payload.attachment?.data || undefined,
          file_name: payload.attachment?.name || undefined,
          file_type: payload.attachment?.type || undefined,
          createdAt: editingBill?.createdAt,
        };
        await onSaveBill(billRecord);
      }}
      onCancel={onCancel}
    />
  );
}

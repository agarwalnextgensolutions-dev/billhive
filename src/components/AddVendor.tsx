import React, { useState, useEffect } from 'react';
import { Vendor, SPOCDetails, CustomerAddress, AppUser, DueSpanType } from '../types';
import { User, Building, Landmark, Save, RotateCcw, AlertCircle, Plus, Trash2, MapPin, Lock, FileText } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { DEFAULT_NEW_ENTITY_DUE_TERM, DueSpanSelector } from './DueDatePicker';
import {
  canUserUpdateVendorContact,
  canUserUpdateVendorBank,
  canUserViewVendorContact,
  canUserViewVendorBank,
} from '../utils/userHelper';

interface AddVendorProps {
  onSaveVendor: (vendor: Vendor) => void;
  onCancel: () => void;
  editingVendor?: Vendor | null;
  currentUser?: AppUser | null;
}

interface StateInfo {
  state: string;
  code: string;
}

const PINCODE_MAP: Record<string, StateInfo> = {
  '11': { state: 'Delhi', code: '07' },
  '12': { state: 'Haryana', code: '06' },
  '13': { state: 'Haryana', code: '06' },
  '14': { state: 'Punjab', code: '03' },
  '15': { state: 'Punjab', code: '03' },
  '16': { state: 'Punjab', code: '03' },
  '17': { state: 'Himachal Pradesh', code: '02' },
  '18': { state: 'Jammu and Kashmir', code: '01' },
  '19': { state: 'Jammu and Kashmir', code: '01' },
  '20': { state: 'Uttar Pradesh', code: '09' },
  '21': { state: 'Uttar Pradesh', code: '09' },
  '22': { state: 'Uttar Pradesh', code: '09' },
  '23': { state: 'Uttar Pradesh', code: '09' },
  '24': { state: 'Uttar Pradesh', code: '09' },
  '25': { state: 'Uttar Pradesh', code: '09' },
  '26': { state: 'Uttar Pradesh', code: '09' },
  '27': { state: 'Uttar Pradesh', code: '09' },
  '28': { state: 'Uttar Pradesh', code: '09' },
  '30': { state: 'Rajasthan', code: '08' },
  '31': { state: 'Rajasthan', code: '08' },
  '32': { state: 'Rajasthan', code: '08' },
  '33': { state: 'Rajasthan', code: '08' },
  '34': { state: 'Rajasthan', code: '08' },
  '36': { state: 'Gujarat', code: '24' },
  '37': { state: 'Gujarat', code: '24' },
  '38': { state: 'Gujarat', code: '24' },
  '39': { state: 'Gujarat', code: '24' },
  '40': { state: 'Maharashtra', code: '27' },
  '41': { state: 'Maharashtra', code: '27' },
  '42': { state: 'Maharashtra', code: '27' },
  '43': { state: 'Maharashtra', code: '27' },
  '44': { state: 'Maharashtra', code: '27' },
  '45': { state: 'Madhya Pradesh', code: '23' },
  '46': { state: 'Madhya Pradesh', code: '23' },
  '47': { state: 'Madhya Pradesh', code: '23' },
  '48': { state: 'Madhya Pradesh', code: '23' },
  '49': { state: 'Chhattisgarh', code: '22' },
  '50': { state: 'Telangana', code: '36' },
  '51': { state: 'Andhra Pradesh', code: '37' },
  '52': { state: 'Andhra Pradesh', code: '37' },
  '53': { state: 'Andhra Pradesh', code: '37' },
  '56': { state: 'Karnataka', code: '29' },
  '57': { state: 'Karnataka', code: '29' },
  '58': { state: 'Karnataka', code: '29' },
  '59': { state: 'Karnataka', code: '29' },
  '60': { state: 'Tamil Nadu', code: '33' },
  '61': { state: 'Tamil Nadu', code: '33' },
  '62': { state: 'Tamil Nadu', code: '33' },
  '63': { state: 'Tamil Nadu', code: '33' },
  '64': { state: 'Tamil Nadu', code: '33' },
  '67': { state: 'Kerala', code: '32' },
  '68': { state: 'Kerala', code: '32' },
  '69': { state: 'Kerala', code: '32' },
  '70': { state: 'West Bengal', code: '19' },
  '71': { state: 'West Bengal', code: '19' },
  '72': { state: 'West Bengal', code: '19' },
  '73': { state: 'West Bengal', code: '19' },
  '74': { state: 'West Bengal', code: '19' },
  '75': { state: 'Odisha', code: '21' },
  '76': { state: 'Odisha', code: '21' },
  '77': { state: 'Odisha', code: '21' },
  '78': { state: 'Assam', code: '18' },
  '79': { state: 'Meghalaya', code: '17' },
  '80': { state: 'Bihar', code: '10' },
  '81': { state: 'Bihar', code: '10' },
  '82': { state: 'Bihar', code: '10' },
  '83': { state: 'Bihar', code: '10' },
  '84': { state: 'Bihar', code: '10' },
  '85': { state: 'Bihar', code: '10' },
};

const GST_STATE_CODE_MAP: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman and Diu',
  '26': 'Dadra and Nagar Haveli',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh (New)',
  '38': 'Ladakh',
};

export function AddVendor({
  onSaveVendor,
  onCancel,
  editingVendor = null,
  currentUser = null,
}: AddVendorProps) {
  // Access control rights
  const canViewContact = canUserViewVendorContact(currentUser);
  const canEditContact = canUserUpdateVendorContact(currentUser);
  const canViewBank = canUserViewVendorBank(currentUser);
  const canEditBank = canUserUpdateVendorBank(currentUser);

  // Form State
  const [companyName, setCompanyName] = useState('');
  const [description, setDescription] = useState('');
  const [dueTerm, setDueTerm] = useState<DueSpanType>(DEFAULT_NEW_ENTITY_DUE_TERM);
  const [dueTermDays, setDueTermDays] = useState<string>('');
  
  // Addresses (up to 5)
  const [addresses, setAddresses] = useState<CustomerAddress[]>([
    { type: 'Head Office / Billing', gstin: '', line1: '', pincode: '', city: '', state: '', stateCode: '' }
  ]);

  // Banking Details
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [branch, setBranch] = useState('');
  const [ifscCode, setIfscCode] = useState('');

  // Point of Contact Details (up to 5)
  const [pocs, setPocs] = useState<SPOCDetails[]>([
    { name: '', email: '', mobileNumber: '' }
  ]);

  const [formError, setFormError] = useState('');

  // Populate data when editing
  useEffect(() => {
    if (editingVendor) {
      setCompanyName(editingVendor.companyName || '');
      setDescription(editingVendor.description || '');
      setDueTerm(editingVendor.dueTerm || '3m');
      setDueTermDays(editingVendor.dueTermDays ? String(editingVendor.dueTermDays) : '');

      if (editingVendor.addresses && editingVendor.addresses.length > 0) {
        setAddresses(editingVendor.addresses);
      } else {
        setAddresses([
          {
            type: 'Head Office / Billing',
            gstin: editingVendor.gstin || '',
            line1: editingVendor.address || '',
            pincode: '',
            city: '',
            state: editingVendor.state || '',
            stateCode: '',
          }
        ]);
      }

      setBankName(editingVendor.bankDetails?.bankName || '');
      setAccountNumber(editingVendor.bankDetails?.accountNumber || '');
      setBranch(editingVendor.bankDetails?.branch || '');
      setIfscCode(editingVendor.bankDetails?.ifscCode || '');

      if (editingVendor.pocs && editingVendor.pocs.length > 0) {
        setPocs(editingVendor.pocs);
      } else if (editingVendor.spocDetails) {
        setPocs([editingVendor.spocDetails]);
      }
    }
  }, [editingVendor]);

  const handleAddAddress = () => {
    if (addresses.length >= 5) return;
    setAddresses([
      ...addresses,
      { type: 'Branch Office', gstin: '', line1: '', pincode: '', city: '', state: '', stateCode: '' }
    ]);
  };

  const handleRemoveAddress = (index: number) => {
    if (addresses.length <= 1) return;
    setAddresses(addresses.filter((_, idx) => idx !== index));
  };

  const handleAddressChange = (index: number, field: keyof CustomerAddress, value: string) => {
    setAddresses(addresses.map((addr, idx) => {
      if (idx !== index) return addr;

      const updated = { ...addr, [field]: value };

      // Auto-detect State & State Code from GSTIN (First 2 digits)
      if (field === 'gstin') {
        const cleanGstin = value.trim().toUpperCase();
        updated.gstin = cleanGstin;
        if (cleanGstin.length >= 2) {
          const stateCode = cleanGstin.substring(0, 2);
          const detectedState = GST_STATE_CODE_MAP[stateCode];
          if (detectedState) {
            updated.state = detectedState;
            updated.stateCode = stateCode;
          }
        }
      }

      // Auto-detect State & State Code from Pincode (First 2 digits)
      if (field === 'pincode') {
        const cleanPincode = value.replace(/\D/g, '');
        updated.pincode = cleanPincode;
        if (cleanPincode.length >= 2) {
          const prefix = cleanPincode.substring(0, 2);
          const info = PINCODE_MAP[prefix];
          if (info && !updated.state) {
            updated.state = info.state;
            updated.stateCode = info.code;
          }
        }

        // Auto-lookup city/district from Supabase pincodes table if available
        if (cleanPincode.length === 6) {
          supabase
            .from('pincodes')
            .select('district, state_name, state_code')
            .eq('pincode', cleanPincode)
            .maybeSingle()
            .then(({ data }) => {
              if (data) {
                setAddresses((latest) =>
                  latest.map((a, i) => {
                    if (i === index) {
                      return {
                        ...a,
                        city: a.city || data.district,
                        state: a.state || data.state_name,
                        stateCode: a.stateCode || data.state_code,
                      };
                    }
                    return a;
                  })
                );
              }
            }, () => {});
        }
      }

      return updated;
    }));
  };

  const handleAddPoc = () => {
    if (pocs.length >= 5) return;
    setPocs([...pocs, { name: '', email: '', mobileNumber: '' }]);
  };

  const handleRemovePoc = (index: number) => {
    if (pocs.length <= 1) return;
    setPocs(pocs.filter((_, idx) => idx !== index));
  };

  const handlePocChange = (index: number, field: keyof SPOCDetails, value: string) => {
    setPocs(pocs.map((poc, idx) => {
      if (idx === index) {
        return { ...poc, [field]: value };
      }
      return poc;
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Mandatory validations
    if (!companyName.trim()) {
      setFormError('Please fill out the Vendor Company Name.');
      return;
    }

    if (!dueTerm) {
      setFormError('Please select a Due Date Span for this vendor.');
      return;
    }
    if (dueTerm === 'custom') {
      const parsedDays = Number(dueTermDays);
      if (!dueTermDays || !Number.isFinite(parsedDays) || parsedDays < 1 || !Number.isInteger(parsedDays)) {
        setFormError('Please enter a valid whole number of days (at least 1) for the Custom Due Date Span.');
        return;
      }
    }

    if (addresses.length === 0) {
      setFormError('Please add at least one address.');
      return;
    }

    // Validate primary GSTIN
    const primaryGstin = (addresses[0]?.gstin || '').trim().toUpperCase();
    if (!primaryGstin) {
      setFormError('GSTIN is mandatory for the vendor (Primary Address).');
      return;
    }
    if (primaryGstin.length !== 15) {
      setFormError('Primary GSTIN must be exactly 15 characters.');
      return;
    }

    // Validate each address
    for (let i = 0; i < addresses.length; i++) {
      const addr = addresses[i];
      if (!addr.type) {
        setFormError(`Please select Type for Address #${i + 1}.`);
        return;
      }
      if (!addr.gstin.trim()) {
        setFormError(`Please enter GSTIN for Address #${i + 1}.`);
        return;
      }
      if (addr.gstin.trim().length !== 15) {
        setFormError(`GSTIN for Address #${i + 1} must be exactly 15 characters.`);
        return;
      }
      if (!addr.line1.trim()) {
        setFormError(`Please enter Address (Line 1) for Address #${i + 1}.`);
        return;
      }
      if (!addr.pincode.trim()) {
        setFormError(`Please enter Pincode for Address #${i + 1}.`);
        return;
      }
      if (addr.pincode.trim().length !== 6) {
        setFormError(`Pincode for Address #${i + 1} must be exactly 6 digits.`);
        return;
      }
      if (!addr.city.trim()) {
        setFormError(`Please enter City for Address #${i + 1}.`);
        return;
      }
    }

    setFormError('');

    // Fallbacks for legacy/backwards compatibility
    const firstAddr = addresses[0];
    const legacyAddress = `${firstAddr.line1}, ${firstAddr.city} - ${firstAddr.pincode}`;
    const legacyState = firstAddr.state;
    const legacyGstin = firstAddr.gstin.toUpperCase();

    const finalBankDetails = canEditBank
      ? {
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          branch: branch.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        }
      : (editingVendor?.bankDetails || {
          bankName: '',
          accountNumber: '',
          branch: '',
          ifscCode: '',
        });

    const finalSpocDetails = canEditContact
      ? {
          name: pocs[0]?.name.trim() || 'N/A',
          email: pocs[0]?.email.trim() || 'N/A',
          mobileNumber: pocs[0]?.mobileNumber.trim() || 'N/A',
        }
      : (editingVendor?.spocDetails || {
          name: 'N/A',
          email: 'N/A',
          mobileNumber: 'N/A',
        });

    const finalPocs = canEditContact
      ? pocs.map(p => ({
          name: p.name.trim(),
          email: p.email.trim(),
          mobileNumber: p.mobileNumber.trim()
        }))
      : (editingVendor?.pocs || []);

    const resolvedDueTermDays = dueTerm === 'custom' ? Math.round(Number(dueTermDays)) : undefined;

    const vendorData: Vendor = {
      id: editingVendor ? editingVendor.id : 'vendor-' + Math.random().toString(36).substring(2, 9),
      companyName: companyName.trim(),
      description: description.trim() || undefined,
      dueTerm,
      dueTermDays: resolvedDueTermDays,
      address: legacyAddress,
      state: legacyState,
      gstin: legacyGstin,
      bankDetails: finalBankDetails,
      spocDetails: finalSpocDetails,
      pocs: finalPocs,
      addresses: addresses.map((addr, idx) => ({
        type: addr.type,
        gstin: addr.gstin.trim().toUpperCase(),
        line1: addr.line1.trim(),
        pincode: addr.pincode.trim(),
        city: addr.city.trim(),
        state: addr.state,
        stateCode: addr.stateCode,
        isPrimary: idx === 0
      }))
    };

    try {
      await onSaveVendor(vendorData);
    } catch (err: any) {
      setFormError(err.message || 'Error saving vendor.');
    }
  };

  const handleReset = () => {
    if (confirm('Are you sure you want to clear the form?')) {
      setCompanyName('');
      setDescription('');
      setDueTerm(DEFAULT_NEW_ENTITY_DUE_TERM);
      setDueTermDays('');
      setAddresses([
        { type: 'Head Office / Billing', gstin: '', line1: '', pincode: '', city: '', state: '', stateCode: '' }
      ]);
      setBankName('');
      setAccountNumber('');
      setBranch('');
      setIfscCode('');
      setPocs([{ name: '', email: '', mobileNumber: '' }]);
      setFormError('');
    }
  };

  return (
    <div id="add-vendor-container" className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0f172a] tracking-tight">
              {editingVendor ? 'Edit Vendor Record' : 'Register New Vendor'}
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Purchase Module
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#64748b] mt-1">
            Provide vendor company profile, optional business description, multiple addresses with GSTIN/Pincode lookup, banking, and contact persons.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="w-full sm:w-auto px-4 py-2 text-center text-sm font-semibold text-[#3b82f6] hover:text-[#2563eb] border border-blue-200 bg-blue-50/50 rounded-lg transition-colors cursor-pointer"
        >
          Cancel & Return
        </button>
      </div>

      {formError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm font-medium flex items-center shadow-2xs">
          <AlertCircle className="w-5 h-5 mr-2 text-rose-600 flex-shrink-0" />
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        
        {/* SECTION 1: MANDATORY COMPANY DETAILS & OPTIONAL DESCRIPTION */}
        <div className="bg-white p-6 rounded-lg border border-[#e2e8f0] shadow-sm space-y-6">
          <div className="flex items-center space-x-2 text-slate-900 border-b border-[#e2e8f0] pb-3">
            <Building className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-base">Vendor Profile & Commercial Credentials</h3>
          </div>

          <div className="space-y-6">
            {/* Vendor Company Name */}
            <div>
              <label htmlFor="vendorCompanyName" className="block text-sm font-semibold text-slate-700">
                Company Name <span className="text-red-500">*</span>
              </label>
              <input
                id="vendorCompanyName"
                type="text"
                required
                placeholder="e.g. Tata Steel Ltd, Jindal Steel & Power Ltd"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-2 block w-full px-4 py-3 border border-[#e2e8f0] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-sm text-[#0f172a] bg-white transition-all"
              />
            </div>

            {/* Due Date Span */}
            <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80">
              <DueSpanSelector
                dueTerm={dueTerm}
                dueTermDays={dueTermDays}
                onChange={(nextTerm, nextDays) => {
                  setDueTerm(nextTerm);
                  setDueTermDays(nextDays);
                }}
                label="Default Purchase Bill Due Date Period"
                accent="emerald"
                isEditing={!!editingVendor}
                docTypeLabel="bills"
              />
            </div>

            {/* Description Box (Optional Field requested by user) */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="vendorDescription" className="block text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  Description / Vendor Notes <span className="text-slate-400 font-normal text-xs">(Optional)</span>
                </label>
                <span className="text-2xs text-slate-400 font-medium">Add supplier category, material grades, or contract details</span>
              </div>
              <textarea
                id="vendorDescription"
                rows={3}
                placeholder="e.g. Primary supplier of forged carbon steel flanges, boiler plates, and raw billets. Payment term 30 days."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-2 block w-full px-4 py-2.5 border border-[#e2e8f0] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-sm text-[#0f172a] bg-white transition-all resize-y"
              />
            </div>

            {/* Address Management Section */}
            <div className="pt-4 border-t border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    Addresses ({addresses.length}/5)
                  </h4>
                  <p className="text-xs text-slate-500">Configure vendor factory locations, registered offices, or supply depots.</p>
                </div>
                {addresses.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddAddress}
                    className="self-start sm:self-auto px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Another Address
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {addresses.map((addr, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4 relative">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[10px] font-bold">
                          {idx + 1}
                        </span>
                        Address #{idx + 1} {idx === 0 && <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded font-bold">Primary</span>}
                      </span>
                      {addresses.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveAddress(idx)}
                          className="text-slate-400 hover:text-red-500 p-1 rounded-md transition-colors cursor-pointer"
                          title="Remove this address"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Address Type */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Address Type <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={addr.type}
                          onChange={(e) => handleAddressChange(idx, 'type', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs font-medium focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                        >
                          <option value="Head Office / Billing">Head Office / Billing</option>
                          <option value="Factory / Works">Factory / Works</option>
                          <option value="Warehouse / Depot">Warehouse / Depot</option>
                          <option value="Branch Office">Branch Office</option>
                          <option value="Dispatch Center">Dispatch Center</option>
                        </select>
                      </div>

                      {/* GSTIN */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          GSTIN <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={15}
                          placeholder="29ABCDE1234F1Z5"
                          value={addr.gstin}
                          onChange={(e) => handleAddressChange(idx, 'gstin', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                        />
                      </div>

                      {/* Pincode */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Pincode <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          placeholder="700001"
                          value={addr.pincode}
                          onChange={(e) => handleAddressChange(idx, 'pincode', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                        />
                      </div>
                    </div>

                    {/* Address Line 1 */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Address Line 1 (Street / Building) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Plot No. 42, Industrial Area Phase II"
                        value={addr.line1}
                        onChange={(e) => handleAddressChange(idx, 'line1', e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs font-medium focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* City */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          City / District <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Kolkata"
                          value={addr.city}
                          onChange={(e) => handleAddressChange(idx, 'city', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs font-medium focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900"
                        />
                      </div>

                      {/* State */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">State</label>
                        <input
                          type="text"
                          readOnly
                          placeholder="Auto-detected"
                          value={addr.state}
                          className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-not-allowed"
                        />
                      </div>

                      {/* State Code */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">State Code</label>
                        <input
                          type="text"
                          readOnly
                          placeholder="Code"
                          value={addr.stateCode}
                          className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-700 cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 2: BANKING DETAILS (ACCESS CONTROLLED) */}
        <div className="bg-white p-6 rounded-lg border border-[#e2e8f0] shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
            <div className="flex items-center space-x-2 text-slate-900">
              <Landmark className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-base">Vendor Bank Account Details</h3>
            </div>
            {!canViewBank && (
              <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded flex items-center gap-1 font-medium">
                <Lock className="w-3 h-3" /> Restricted
              </span>
            )}
          </div>

          {!canViewBank ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-400 flex-shrink-0" />
              <span>You do not have permission to view or manage vendor bank account credentials.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
                <input
                  type="text"
                  disabled={!canEditBank}
                  placeholder="State Bank of India"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Account Number</label>
                <input
                  type="text"
                  disabled={!canEditBank}
                  placeholder="123456789012"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Branch Name</label>
                <input
                  type="text"
                  disabled={!canEditBank}
                  placeholder="Park Street Branch"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">IFSC Code</label>
                <input
                  type="text"
                  disabled={!canEditBank}
                  placeholder="SBIN0001234"
                  maxLength={11}
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg text-xs font-mono uppercase focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-50 disabled:cursor-not-allowed text-slate-900"
                />
              </div>
            </div>
          )}
        </div>

        {/* SECTION 3: POINT OF CONTACT DETAILS (ACCESS CONTROLLED) */}
        <div className="bg-white p-6 rounded-lg border border-[#e2e8f0] shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
            <div className="flex items-center space-x-2 text-slate-900">
              <User className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-base">Point of Contact / SPOC</h3>
            </div>
            {!canViewContact && (
              <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded flex items-center gap-1 font-medium">
                <Lock className="w-3 h-3" /> Restricted
              </span>
            )}
          </div>

          {!canViewContact ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-400 flex-shrink-0" />
              <span>You do not have permission to view or manage vendor contact person details.</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Provide direct sales representatives, dispatch managers, or account coordinators.</p>
                {canEditContact && pocs.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddPoc}
                    className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Contact
                  </button>
                )}
              </div>

              {pocs.map((poc, idx) => (
                <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Contact Person #{idx + 1} {idx === 0 && <span className="text-[10px] text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded font-bold ml-1">Primary SPOC</span>}
                    </span>
                    {canEditContact && pocs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePoc(idx)}
                        className="text-slate-400 hover:text-red-500 p-1 rounded-md transition-colors cursor-pointer"
                        title="Remove contact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">Full Name</label>
                      <input
                        type="text"
                        disabled={!canEditContact}
                        placeholder="e.g. Rahul Sharma"
                        value={poc.name}
                        onChange={(e) => handlePocChange(idx, 'name', e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-100 text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">Email Address</label>
                      <input
                        type="email"
                        disabled={!canEditContact}
                        placeholder="e.g. rahul@tatasteel.com"
                        value={poc.email}
                        onChange={(e) => handlePocChange(idx, 'email', e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-100 text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-2xs font-bold text-slate-500 uppercase tracking-wider mb-1">Mobile Number</label>
                      <input
                        type="tel"
                        disabled={!canEditContact}
                        placeholder="e.g. 9876543210"
                        value={poc.mobileNumber}
                        onChange={(e) => handlePocChange(idx, 'mobileNumber', e.target.value.replace(/[^\d+-\s]/g, ''))}
                        className="w-full px-3 py-2 bg-white border border-[#e2e8f0] rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 disabled:bg-slate-100 text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ACTIONS PANEL */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
          <button
            type="button"
            id="btn-vendor-reset"
            onClick={handleReset}
            className="w-full sm:w-auto px-5 py-3 border border-[#e2e8f0] bg-white hover:bg-slate-50 text-[#64748b] font-semibold text-sm rounded-lg flex items-center justify-center shadow-sm cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4 mr-1.5" />
            Reset Fields
          </button>
          <button
            type="submit"
            id="btn-vendor-save"
            className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-lg flex items-center justify-center shadow-sm cursor-pointer transition-colors"
          >
            <Save className="w-4 h-4 mr-1.5" />
            {editingVendor ? 'Update Vendor Record' : 'Save Vendor Record'}
          </button>
        </div>
      </form>
    </div>
  );
}

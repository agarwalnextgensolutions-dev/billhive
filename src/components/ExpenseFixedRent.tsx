import React, { useMemo, useState } from 'react';
import {
  AppUser,
  ExpensePaymentStatus,
  ExpenseProperty,
  MonthlyAdjustment,
  PropertySizeUnit,
  RentMonthlyRecord,
  TeamMember,
} from '../types';
import {
  countEmployeesByProperty,
  getNextAutoCode,
} from '../utils/expenseFixedHelper';
import { loadPropertyAgreementFile } from '../utils/expenseFixedHelper';
import { prepareUploadDataUri } from '../utils/fileHelper';
import {
  canUserDelete,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import { DocumentViewerModal } from './DocumentViewerModal';
import {
  ExpenseFixedRecordsView,
  NormalizedMonthlyRecord,
} from './ExpenseFixedRecordsView';
import {
  Building2,
  Edit2,
  Eye,
  FileText,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';

// =========================================================================
// FIXED -> RENT -> PROPERTIES
// =========================================================================

interface ExpenseRentPropertiesProps {
  properties: ExpenseProperty[];
  deletedProperties?: ExpenseProperty[];
  teamMembers: TeamMember[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSaveProperty: (prop: ExpenseProperty) => Promise<void>;
  onDeleteProperty: (id: string) => Promise<void>;
  onRestoreProperty?: (id: string) => Promise<void>;
  onPermanentDeleteProperty?: (id: string) => Promise<void>;
}

const SIZE_UNITS: PropertySizeUnit[] = ['Sq. Ft.', 'Sq. Yards', 'Sq. Mtrs', 'Acres'];
const fmtCurrency = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

export function ExpenseRentProperties({
  properties,
  deletedProperties = [],
  teamMembers,
  currentUser = null,
  companyId,
  onSaveProperty,
  onDeleteProperty,
  onRestoreProperty,
  onPermanentDeleteProperty,
}: ExpenseRentPropertiesProps) {
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, 'expenseRent');
  const canDelete = canUserDelete(currentUser, 'expenseRent');

  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingProp, setViewingProp] = useState<ExpenseProperty | null>(null);
  const [viewerFile, setViewerFile] = useState<{ data: string; name: string; type: string } | null>(null);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingProp, setEditingProp] = useState<ExpenseProperty | null>(null);
  const [name, setName] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [address, setAddress] = useState('');
  const [doi, setDoi] = useState('');
  const [sizeValue, setSizeValue] = useState('');
  const [sizeUnit, setSizeUnit] = useState<PropertySizeUnit>('Sq. Ft.');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [rentDueDay, setRentDueDay] = useState('5');
  const [landlordName, setLandlordName] = useState('');
  const [landlordPhone, setLandlordPhone] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [notes, setNotes] = useState('');
  const [agreementData, setAgreementData] = useState<string>('');
  const [agreementName, setAgreementName] = useState<string>('');
  const [agreementType, setAgreementType] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const employeeCountMap = useMemo(() => countEmployeesByProperty(teamMembers), [teamMembers]);

  const activeList = viewMode === 'active' ? properties : deletedProperties;
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeList.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.propertyId.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
    );
  }, [activeList, searchQuery]);

  const openAddModal = () => {
    const allCodes = [...properties, ...deletedProperties].map((p) => p.propertyId);
    setEditingProp(null);
    setName('');
    setPropertyId(getNextAutoCode('PROP', allCodes));
    setAddress('');
    setDoi(new Date().toISOString().split('T')[0]);
    setSizeValue('');
    setSizeUnit('Sq. Ft.');
    setMonthlyRent('');
    setRentDueDay('5');
    setLandlordName('');
    setLandlordPhone('');
    setSecurityDeposit('');
    setNotes('');
    setAgreementData('');
    setAgreementName('');
    setAgreementType('');
    setShowFormModal(true);
  };

  const openEditModal = async (p: ExpenseProperty) => {
    setEditingProp(p);
    setName(p.name);
    setPropertyId(p.propertyId);
    setAddress(p.address);
    setDoi(p.doi);
    setSizeValue(String(p.sizeValue || ''));
    setSizeUnit(p.sizeUnit || 'Sq. Ft.');
    setMonthlyRent(String(p.monthlyRent || ''));
    setRentDueDay(String(p.rentDueDay || 5));
    setLandlordName(p.landlordName || '');
    setLandlordPhone(p.landlordPhone || '');
    setSecurityDeposit(p.securityDeposit ? String(p.securityDeposit) : '');
    setNotes(p.notes || '');
    setAgreementData(p.agreement_data || '');
    setAgreementName(p.agreement_name || '');
    setAgreementType(p.agreement_type || '');
    setShowFormModal(true);

    if (!p.agreement_data && p.agreement_name) {
      const loaded = await loadPropertyAgreementFile(p.id, p.companyId || companyId);
      if (loaded?.file_data) {
        setAgreementData(loaded.file_data);
        setAgreementName(loaded.file_name || p.agreement_name);
        setAgreementType(loaded.file_type || 'application/pdf');
      }
    }
  };

  const handleOpenAgreement = async (p: ExpenseProperty) => {
    if (p.agreement_data) {
      setViewerFile({
        data: p.agreement_data,
        name: p.agreement_name || `${p.propertyId}_agreement.pdf`,
        type: p.agreement_type || 'application/pdf',
      });
      return;
    }
    const loaded = await loadPropertyAgreementFile(p.id, p.companyId || companyId);
    if (loaded?.file_data) {
      setViewerFile({
        data: loaded.file_data,
        name: loaded.file_name || p.agreement_name || `${p.propertyId}_agreement.pdf`,
        type: loaded.file_type || p.agreement_type || 'application/pdf',
      });
    } else {
      alert('No agreement file found for this property.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUri, mimeType } = await prepareUploadDataUri(file);
      setAgreementData(dataUri);
      setAgreementName(file.name);
      setAgreementType(mimeType || file.type || 'application/pdf');
    } catch (err: any) {
      alert(err?.message || 'Could not process agreement upload.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSize = parseFloat(sizeValue);
    const parsedRent = parseFloat(monthlyRent);
    if (!Number.isFinite(parsedSize) || parsedSize <= 0) {
      alert('Enter a valid Property Size.');
      return;
    }
    if (!Number.isFinite(parsedRent) || parsedRent < 0) {
      alert('Enter a valid Monthly Rent.');
      return;
    }
    setIsSaving(true);
    try {
      await onSaveProperty({
        id: editingProp?.id || `new-${Date.now()}`,
        companyId,
        propertyId: propertyId.trim().toUpperCase(),
        name: name.trim(),
        address: address.trim(),
        doi,
        sizeValue: parsedSize,
        sizeUnit,
        monthlyRent: parsedRent,
        rentDueDay: Math.min(28, Math.max(1, parseInt(rentDueDay, 10) || 5)),
        landlordName: landlordName.trim() || undefined,
        landlordPhone: landlordPhone.trim() || undefined,
        securityDeposit: securityDeposit ? parseFloat(securityDeposit) || 0 : undefined,
        agreement_data: agreementData || undefined,
        agreement_name: agreementName || undefined,
        agreement_type: agreementType || undefined,
        notes: notes.trim() || undefined,
        createdAt: editingProp?.createdAt,
      });
      setShowFormModal(false);
    } catch (err: any) {
      alert(err?.message || 'Error saving property');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
            Fixed Expense • Rent
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
            Properties ({properties.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage open-area plots, yards & leased spaces. Employee headcount updates automatically.
          </p>
        </div>

        {canUpdate && (
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add New Property
          </button>
        )}
      </div>

      {/* Filter & Bin Switch */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Property Name, ID (PROP...), Address..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        {isAdmin && (
          <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
            <button
              onClick={() => setViewMode('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'active' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              Active ({properties.length})
            </button>
            <button
              onClick={() => setViewMode('deleted')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'deleted' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              Deleted ({deletedProperties.length})
            </button>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          <Building2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold">No properties added yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Property ID</th>
                  <th className="py-3 px-4">DOI</th>
                  <th className="py-3 px-4">Property Size</th>
                  <th className="py-3 px-4 text-center">No of Employees</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p) => {
                  const empCount = employeeCountMap.get(p.id) || 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <div>{p.name}</div>
                        <div className="text-xs font-mono text-slate-500">{fmtCurrency(p.monthlyRent)}/mo</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-[260px] truncate">{p.address}</td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-700">{p.propertyId}</td>
                      <td className="py-3 px-4 font-mono text-slate-600">{p.doi}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {p.sizeValue} {p.sizeUnit}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs">
                          <Users className="w-3 h-3" />
                          {empCount}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        {p.agreement_name && (
                          <button
                            onClick={() => handleOpenAgreement(p)}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                            title="View Agreement"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setViewingProp(p)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {viewMode === 'active' ? (
                          <>
                            {canUpdate && (
                              <button
                                onClick={() => openEditModal(p)}
                                className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                                title="Edit Property"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => onDeleteProperty(p.id)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                title="Delete Property"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {onRestoreProperty && (
                              <button
                                onClick={() => onRestoreProperty(p.id)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                                Restore
                              </button>
                            )}
                            {onPermanentDeleteProperty && (
                              <button
                                onClick={() => onPermanentDeleteProperty(p.id)}
                                className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                              >
                                Erase
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-slate-100">
            {filtered.map((p) => {
              const empCount = employeeCountMap.get(p.id) || 0;
              return (
                <div key={p.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-bold text-emerald-700">{p.propertyId}</span>
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.address}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-extrabold text-slate-900">{fmtCurrency(p.monthlyRent)}/mo</div>
                      <div className="text-[11px] text-indigo-700 font-bold">{empCount} Employees</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span>DOI: {p.doi} • {p.sizeValue} {p.sizeUnit}</span>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => setViewingProp(p)} className="px-2.5 py-1 rounded-lg bg-slate-100 font-bold text-slate-700">View</button>
                      {viewMode === 'active' && canUpdate && (
                        <button onClick={() => openEditModal(p)} className="px-2.5 py-1 rounded-lg bg-blue-50 font-bold text-blue-700">Edit</button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* View Property Modal */}
      {viewingProp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-mono font-bold text-emerald-700">{viewingProp.propertyId}</span>
                <h2 className="text-lg font-extrabold text-slate-900">{viewingProp.name}</h2>
              </div>
              <button onClick={() => setViewingProp(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2"><span className="text-slate-400 block">Address</span><strong className="text-slate-800">{viewingProp.address}</strong></div>
              <div><span className="text-slate-400 block">DOI (Start Date)</span><strong className="font-mono text-slate-800">{viewingProp.doi}</strong></div>
              <div><span className="text-slate-400 block">Open Area Size</span><strong className="font-mono text-slate-800">{viewingProp.sizeValue} {viewingProp.sizeUnit}</strong></div>
              <div><span className="text-slate-400 block">Monthly Rent</span><strong className="font-mono text-slate-800">{fmtCurrency(viewingProp.monthlyRent)} (Due day {viewingProp.rentDueDay || 5})</strong></div>
              <div><span className="text-slate-400 block">No of Employees</span><strong className="text-indigo-700">{employeeCountMap.get(viewingProp.id) || 0} active</strong></div>
              <div><span className="text-slate-400 block">Landlord Name</span><strong className="text-slate-800">{viewingProp.landlordName || '-'}</strong></div>
              <div><span className="text-slate-400 block">Landlord Phone</span><strong className="font-mono text-slate-800">{viewingProp.landlordPhone || '-'}</strong></div>
              <div><span className="text-slate-400 block">Security Deposit</span><strong className="font-mono text-slate-800">{viewingProp.securityDeposit ? fmtCurrency(viewingProp.securityDeposit) : '-'}</strong></div>
              {viewingProp.agreement_name && (
                <div>
                  <span className="text-slate-400 block">Agreement</span>
                  <button onClick={() => handleOpenAgreement(viewingProp)} className="text-emerald-700 font-bold underline cursor-pointer">
                    View Document
                  </button>
                </div>
              )}
              {viewingProp.notes && <div className="col-span-2"><span className="text-slate-400 block">Notes</span><strong className="text-slate-800">{viewingProp.notes}</strong></div>}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Property Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingProp ? `Edit Property (${editingProp.propertyId})` : 'Add New Open Property'}
              </h2>
              <button onClick={() => setShowFormModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm">
              {editingProp && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                  Note: Updating Monthly Rent applies only to future/newly-generated rent records. Past monthly records stay unchanged.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Property Name *</label>
                  <input required type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dankuni Open Yard 1" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Property ID (Editable) *</label>
                  <input required type="text" value={propertyId} onChange={(e) => setPropertyId(e.target.value.toUpperCase())} placeholder="PROP001" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono font-bold" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Address / Location *</label>
                  <textarea required rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Plot / Street / Area / City / Pincode" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date of Inception (DOI) *</label>
                  <input required type="date" value={doi} onChange={(e) => setDoi(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Property Size (Open Area) *</label>
                  <div className="flex gap-2">
                    <input required type="number" min="1" step="any" value={sizeValue} onChange={(e) => setSizeValue(e.target.value)} placeholder="e.g. 5000" className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono" />
                    <select value={sizeUnit} onChange={(e) => setSizeUnit(e.target.value as PropertySizeUnit)} className="px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white">
                      {SIZE_UNITS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Monthly Rent (₹) *</label>
                  <input required type="number" min="0" step="any" value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Monthly Due Day (1–28)</label>
                  <input type="number" min="1" max="28" value={rentDueDay} onChange={(e) => setRentDueDay(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Landlord Name (Optional)</label>
                  <input type="text" value={landlordName} onChange={(e) => setLandlordName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Landlord Phone (Optional)</label>
                  <input type="tel" value={landlordPhone} onChange={(e) => setLandlordPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Security Deposit (₹ Optional)</label>
                  <input type="number" min="0" step="any" value={securityDeposit} onChange={(e) => setSecurityDeposit(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lease Agreement (Optional)</label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-4 h-4 text-emerald-600" />
                    <span className="truncate">{agreementName || 'Attach PDF / Image'}</span>
                    <input type="file" accept=".pdf,image/*" onChange={handleFileChange} className="hidden" />
                  </label>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Notes (Optional)</label>
                  <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Open yard notes, access details..." className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSaving} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                  {isSaving ? 'Saving...' : editingProp ? 'Update Property' : 'Save Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewerFile && (
        <DocumentViewerModal
          title={viewerFile.name}
          fileData={viewerFile.data}
          fileName={viewerFile.name}
          fileType={viewerFile.type}
          onClose={() => setViewerFile(null)}
        />
      )}
    </div>
  );
}

// =========================================================================
// FIXED -> RENT -> RECORDS
// =========================================================================

interface ExpenseRentRecordsProps {
  records: RentMonthlyRecord[];
  deletedRecords?: RentMonthlyRecord[];
  currentUser?: AppUser | null;
  onUpdateRecord: (
    rec: RentMonthlyRecord,
    updates: {
      adjustments: MonthlyAdjustment[];
      netAmount: number;
      paymentStatus: ExpensePaymentStatus;
      paymentDate?: string;
      paymentMode?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onDeleteRecord: (id: string) => void;
  onRestoreRecord?: (id: string) => void;
  onPermanentDeleteRecord?: (id: string) => void;
  onGoToProperties: () => void;
}

export function ExpenseRentRecords({
  records,
  deletedRecords = [],
  currentUser = null,
  onUpdateRecord,
  onDeleteRecord,
  onRestoreRecord,
  onPermanentDeleteRecord,
  onGoToProperties,
}: ExpenseRentRecordsProps) {
  const toNorm = (r: RentMonthlyRecord): NormalizedMonthlyRecord => ({
    id: r.id,
    targetId: r.propertyRecordId,
    targetCode: r.propertyId,
    targetName: r.propertyName,
    subtitle: 'Open Property Rent',
    monthKey: r.monthKey,
    baseAmount: r.baseRent,
    proratedBase: r.proratedBase,
    isProRata: r.isProRata,
    activeDays: r.activeDays,
    totalDaysInMonth: r.totalDaysInMonth,
    adjustments: r.adjustments || [],
    netAmount: r.netAmount,
    paymentStatus: r.paymentStatus,
    paymentDate: r.paymentDate,
    paymentMode: r.paymentMode,
    notes: r.notes,
    raw: r,
  });

  return (
    <ExpenseFixedRecordsView<RentMonthlyRecord>
      badgeText="Fixed Expense • Rent Records"
      title="Monthly Rent Records"
      subtitle="Automatically logged monthly property rent starting from DOI with pro-rata calculation & adjustments."
      entityLabel="Property"
      permissionModule="expenseRent"
      records={records.map(toNorm)}
      deletedRecords={deletedRecords.map(toNorm)}
      currentUser={currentUser}
      csvFilenamePrefix="billhive_rent_records_"
      onUpdateRecord={onUpdateRecord}
      onDeleteRecord={onDeleteRecord}
      onRestoreRecord={onRestoreRecord}
      onPermanentDeleteRecord={onPermanentDeleteRecord}
      onManageEntitiesClick={onGoToProperties}
      manageEntitiesLabel="Manage Properties"
    />
  );
}

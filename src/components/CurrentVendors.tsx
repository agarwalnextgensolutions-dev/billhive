import { useState } from 'react';
import { Vendor, INDIAN_STATES, AppUser } from '../types';
import {
  Search,
  Phone,
  MapPin,
  UserPlus,
  FileSpreadsheet,
  Eye,
  Edit2,
  Trash2,
  X,
  Building,
  Landmark,
  User,
  CheckCircle,
  RotateCcw,
  Lock,
  FileText,
  Truck,
  PlusCircle,
} from 'lucide-react';
import {
  isUserAdmin,
  canUserUpdate,
  canUserDelete,
  canUserExport,
  canUserViewVendorContact,
  canUserViewVendorBank,
} from '../utils/userHelper';

interface CurrentVendorsProps {
  vendors: Vendor[];
  deletedVendors?: Vendor[];
  currentUser?: AppUser | null;
  onAddVendorClick: () => void;
  onEditVendor: (vendor: Vendor) => void;
  onDeleteVendor: (id: string) => void;
  onRestoreVendor?: (id: string) => void;
  onPermanentDeleteVendor?: (id: string) => void;
}

export function CurrentVendors({
  vendors,
  deletedVendors = [],
  currentUser = null,
  onAddVendorClick,
  onEditVendor,
  onDeleteVendor,
  onRestoreVendor,
  onPermanentDeleteVendor,
}: CurrentVendorsProps) {
  // Access control
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, 'vendors');
  const canDelete = canUserDelete(currentUser, 'vendors');
  const canExport = canUserExport(currentUser, 'vendors');
  const canViewContact = canUserViewVendorContact(currentUser);
  const canViewBank = canUserViewVendorBank(currentUser);

  const [viewDeleted, setViewDeleted] = useState(false);
  // Filter states
  const [searchName, setSearchName] = useState('');
  const [searchNumber, setSearchNumber] = useState('');
  const [filterStates, setFilterStates] = useState<string[]>([]);
  const [isStateDropdownOpen, setIsStateDropdownOpen] = useState(false);

  // Selected vendor for full profile modal view
  const [viewingVendor, setViewingVendor] = useState<Vendor | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');

  // Applying Filters
  const filteredVendors = vendors.filter((v) => {
    // Search based on company name, description, or contact name
    if (searchName.trim()) {
      const searchNameLower = searchName.trim().toLowerCase();
      const companyMatch = v.companyName.toLowerCase().includes(searchNameLower);
      const descMatch = (v.description || '').toLowerCase().includes(searchNameLower);
      const spocMatch = (v.spocDetails?.name || '').toLowerCase().includes(searchNameLower);
      const anyPocMatch = v.pocs?.some(p => (p.name || '').toLowerCase().includes(searchNameLower)) || false;
      if (!companyMatch && !descMatch && !spocMatch && !anyPocMatch) {
        return false;
      }
    }

    // Search based on mobile number
    if (searchNumber.trim()) {
      const searchNumClean = searchNumber.trim().replace(/\D/g, '');
      const mob = (v.spocDetails?.mobileNumber || '').replace(/\D/g, '');
      const anyMobMatch = v.pocs?.some(p => (p.mobileNumber || '').replace(/\D/g, '').includes(searchNumClean)) || false;
      if (!mob.includes(searchNumClean) && !anyMobMatch) {
        return false;
      }
    }

    // Multi select state filter
    if (filterStates.length > 0) {
      if (!filterStates.includes(v.state)) {
        return false;
      }
    }

    return true;
  });

  // Export to CSV of filtered vendors
  const handleExport = () => {
    if (filteredVendors.length === 0) {
      alert('No filtered vendors available to export.');
      return;
    }

    setIsExporting(true);
    setExportMessage('');

    try {
      const headers = ['Vendor Name', 'Description', 'Primary Address', 'GSTIN', 'State', 'SPOC Name', 'SPOC Email', 'SPOC Phone'];
      const rows = filteredVendors.map(v => [
        `"${(v.companyName || '').replace(/"/g, '""')}"`,
        `"${(v.description || '').replace(/"/g, '""')}"`,
        `"${(v.addresses?.[0]?.line1 || v.address || '').replace(/"/g, '""')}"`,
        `"${(v.addresses?.[0]?.gstin || v.gstin || '').replace(/"/g, '""')}"`,
        `"${(v.state || '').replace(/"/g, '""')}"`,
        `"${canViewContact ? (v.spocDetails?.name || '').replace(/"/g, '""') : 'Restricted'}"`,
        `"${canViewContact ? (v.spocDetails?.email || '').replace(/"/g, '""') : 'Restricted'}"`,
        `"${canViewContact ? (v.spocDetails?.mobileNumber || '').replace(/"/g, '""') : 'Restricted'}"`,
      ]);

      const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `vendors_export_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setExportMessage('Export completed successfully!');
      setTimeout(() => setExportMessage(''), 3000);
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleStateToggle = (st: string) => {
    if (filterStates.includes(st)) {
      setFilterStates(filterStates.filter((s) => s !== st));
    } else {
      setFilterStates([...filterStates, st]);
    }
  };

  const clearAllFilters = () => {
    setSearchName('');
    setSearchNumber('');
    setFilterStates([]);
  };

  return (
    <div id="current-vendors-container" className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0f172a] tracking-tight flex items-center gap-2">
              <Truck className="w-6 h-6 text-emerald-600" />
              Vendor Directory
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Purchase Module
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#64748b] mt-1">
            Registered supplier accounts, manufacturing partners, raw material depots, and inward supply channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Recycle bin toggle for Admin */}
          {isAdmin && (
            <button
              onClick={() => setViewDeleted(!viewDeleted)}
              className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
                viewDeleted
                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
              {viewDeleted ? 'View Active Vendors' : `Recycle Bin (${deletedVendors.length})`}
            </button>
          )}

          {canExport && !viewDeleted && (
            <button
              onClick={handleExport}
              disabled={isExporting}
              className="px-3.5 py-2 bg-white border border-[#e2e8f0] hover:bg-slate-50 text-[#0f172a] text-xs font-semibold rounded-lg flex items-center shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
              Export Directory
            </button>
          )}

          {canUpdate && !viewDeleted && (
            <button
              onClick={onAddVendorClick}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center shadow-xs transition-colors cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 mr-1.5" />
              Add Vendor
            </button>
          )}
        </div>
      </div>

      {exportMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold flex items-center shadow-xs">
          <CheckCircle className="w-4 h-4 mr-2 text-emerald-600" />
          {exportMessage}
        </div>
      )}

      {/* RECYCLE BIN VIEW (ADMIN ONLY) */}
      {viewDeleted ? (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                <strong>Soft-Deleted Vendors:</strong> Deleted records are preserved safely. Only administrators can restore them or permanently delete them.
              </span>
            </div>
            <span className="font-mono font-bold bg-amber-100 px-2 py-0.5 rounded">
              {deletedVendors.length} Deleted
            </span>
          </div>

          {deletedVendors.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400 text-xs shadow-xs">
              No deleted vendors in recycle bin.
            </div>
          ) : (
            <>
              {/* Mobile Card View for Deleted Vendors */}
              <div className="block md:hidden space-y-3">
                {deletedVendors.map((v) => (
                  <div key={v.id} className="bg-white p-4 rounded-xl border border-rose-100 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{v.companyName}</div>
                        {v.description && (
                          <p className="text-xs text-slate-500 italic mt-0.5 line-clamp-2">{v.description}</p>
                        )}
                        <div className="font-mono text-xs text-slate-500 mt-1">GSTIN: {v.gstin || 'N/A'}</div>
                      </div>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-xs font-semibold">
                        {v.state || 'India'}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      {v.bankDetails?._deleted?.deletedAt
                        ? `Deleted: ${new Date(v.bankDetails._deleted.deletedAt).toLocaleString()} (by ${v.bankDetails._deleted.deletedBy})`
                        : 'Status: Soft-deleted'}
                    </div>

                    <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                      {onRestoreVendor && (
                        <button
                          onClick={() => onRestoreVendor(v.id)}
                          className="flex-1 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold hover:bg-emerald-100 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Restore
                        </button>
                      )}
                      {onPermanentDeleteVendor && (
                        <button
                          onClick={() => onPermanentDeleteVendor(v.id)}
                          className="flex-1 py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold hover:bg-rose-100 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Purge
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View for Deleted Vendors */}
              <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                      <th className="py-3 px-4">Vendor Company</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4">GSTIN</th>
                      <th className="py-3 px-4">State</th>
                      <th className="py-3 px-4">Deleted Info</th>
                      <th className="py-3 px-4 text-right">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {deletedVendors.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-bold text-slate-900">{v.companyName}</td>
                        <td className="py-3 px-4 text-slate-500 text-xs max-w-xs truncate">{v.description || '—'}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{v.gstin || 'N/A'}</td>
                        <td className="py-3 px-4 text-slate-600">{v.state || 'N/A'}</td>
                        <td className="py-3 px-4 text-slate-500 text-[11px]">
                          {v.bankDetails?._deleted?.deletedAt
                            ? `${new Date(v.bankDetails._deleted.deletedAt).toLocaleString()} (by ${v.bankDetails._deleted.deletedBy})`
                            : 'Soft-deleted'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {onRestoreVendor && (
                              <button
                                onClick={() => onRestoreVendor(v.id)}
                                className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Restore
                              </button>
                            )}
                            {onPermanentDeleteVendor && (
                              <button
                                onClick={() => onPermanentDeleteVendor(v.id)}
                                className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete Permanently
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        /* ACTIVE VENDORS VIEW */
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-[#e2e8f0] shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Search by Name / Description */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search vendor name, notes, or SPOC..."
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900 bg-white"
                />
              </div>

              {/* Search by Phone */}
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search mobile number..."
                  value={searchNumber}
                  onChange={(e) => setSearchNumber(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-900 font-mono bg-white"
                />
              </div>

              {/* State Filter Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsStateDropdownOpen(!isStateDropdownOpen)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 bg-white flex items-center justify-between hover:bg-slate-50 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    {filterStates.length === 0
                      ? 'All States'
                      : `${filterStates.length} State${filterStates.length > 1 ? 's' : ''} Selected`}
                  </span>
                  <span className="text-2xs text-slate-400">▼</span>
                </button>

                {isStateDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-30 p-2 max-h-56 overflow-y-auto space-y-1">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 text-2xs font-bold text-slate-500 uppercase px-1">
                      <span>Filter by State</span>
                      {filterStates.length > 0 && (
                        <button
                          onClick={() => setFilterStates([])}
                          className="text-blue-600 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    {INDIAN_STATES.map((st) => (
                      <label
                        key={st}
                        className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded text-xs cursor-pointer text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={filterStates.includes(st)}
                          onChange={() => handleStateToggle(st)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="truncate">{st}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {(searchName || searchNumber || filterStates.length > 0) && (
              <div className="flex items-center justify-between pt-1 text-2xs text-slate-500 border-t border-slate-100">
                <span>Showing {filteredVendors.length} of {vendors.length} vendors</span>
                <button
                  onClick={clearAllFilters}
                  className="text-rose-600 hover:underline font-bold cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            )}
          </div>

          {/* Vendors Directory Listing */}
          {filteredVendors.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3 shadow-xs">
              <Truck className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="font-bold text-sm text-slate-800">No vendors found</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {vendors.length === 0
                  ? 'No vendors registered yet. Click "Add Vendor" to start registering raw material suppliers and contractors.'
                  : 'No vendors match your current search and filter criteria.'}
              </p>
              {canUpdate && vendors.length === 0 && (
                <button
                  onClick={onAddVendorClick}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer mt-2"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add First Vendor
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Cards View */}
              <div className="block md:hidden space-y-3">
                {filteredVendors.map((v) => (
                  <div key={v.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                          <Building className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          <span>{v.companyName}</span>
                        </div>
                        {v.description && (
                          <p className="text-xs text-slate-500 italic line-clamp-2 pl-5.5">
                            {v.description}
                          </p>
                        )}
                        <div className="font-mono text-2xs text-slate-400 pl-5.5">GSTIN: {v.gstin || 'N/A'}</div>
                      </div>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs font-semibold flex-shrink-0">
                        {v.state || 'India'}
                      </span>
                    </div>

                    {/* Contact snippet */}
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-100 text-xs space-y-1">
                      <div className="text-slate-500 text-2xs font-bold uppercase tracking-wider">Primary Contact</div>
                      {canViewContact ? (
                        <div className="font-semibold text-slate-800 flex items-center justify-between">
                          <span>{v.spocDetails?.name || 'Not provided'}</span>
                          <span className="font-mono text-slate-500">{v.spocDetails?.mobileNumber || ''}</span>
                        </div>
                      ) : (
                        <div className="text-slate-400 italic flex items-center gap-1 text-[11px]">
                          <Lock className="w-3 h-3" /> Contact details hidden
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => setViewingVendor(v)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Profile
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => onEditVendor(v)}
                          className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => onDeleteVendor(v.id)}
                          className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          title="Delete Vendor"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                      <th className="py-3 px-4">Vendor Company</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4">GSTIN</th>
                      <th className="py-3 px-4">State</th>
                      <th className="py-3 px-4">Primary Contact</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredVendors.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center font-extrabold text-xs">
                              {v.companyName ? v.companyName[0].toUpperCase() : 'V'}
                            </div>
                            <span>{v.companyName}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 max-w-xs">
                          {v.description ? (
                            <span className="truncate block" title={v.description}>
                              {v.description}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">None</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-700">{v.gstin || 'N/A'}</td>
                        <td className="py-3.5 px-4 text-slate-600">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {v.state || 'India'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {canViewContact ? (
                            <div>
                              <div className="font-semibold text-slate-800">{v.spocDetails?.name || 'N/A'}</div>
                              <div className="font-mono text-2xs text-slate-400">{v.spocDetails?.mobileNumber || ''}</div>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs italic flex items-center gap-1">
                              <Lock className="w-3 h-3" /> Masked
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setViewingVendor(v)}
                              className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-emerald-700 rounded-lg transition-colors cursor-pointer"
                              title="View Full Vendor Profile"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canUpdate && (
                              <button
                                onClick={() => onEditVendor(v)}
                                className="p-1.5 hover:bg-blue-50 text-slate-600 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
                                title="Edit Vendor"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => onDeleteVendor(v.id)}
                                className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                title="Delete Vendor"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* FULL VENDOR PROFILE MODAL */}
      {viewingVendor && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-600 rounded-xl text-white">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                    {viewingVendor.companyName}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 font-mono">
                    GSTIN: {viewingVendor.gstin || 'N/A'} • {viewingVendor.state}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingVendor(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 cursor-pointer text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-4 sm:p-6 space-y-6 flex-1 text-xs">
              {/* Optional Description */}
              {viewingVendor.description && (
                <div className="p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-xl space-y-1">
                  <div className="text-2xs font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    Vendor Description & Material Profile
                  </div>
                  <p className="text-slate-700 leading-relaxed font-medium">
                    {viewingVendor.description}
                  </p>
                </div>
              )}

              {/* Addresses List */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600" /> Registered Locations & Addresses ({viewingVendor.addresses?.length || 1})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(viewingVendor.addresses && viewingVendor.addresses.length > 0 ? viewingVendor.addresses : [
                    {
                      type: 'Head Office / Billing',
                      line1: viewingVendor.address,
                      city: '',
                      state: viewingVendor.state,
                      stateCode: '',
                      pincode: '',
                      gstin: viewingVendor.gstin
                    }
                  ]).map((a, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 text-2xs uppercase">{a.type}</span>
                        <span className="font-mono text-2xs text-slate-500 font-bold">{a.gstin}</span>
                      </div>
                      <p className="text-slate-600 text-xs font-medium">{a.line1}</p>
                      <p className="text-slate-500 text-2xs">
                        {a.city ? `${a.city}, ` : ''}{a.state} {a.pincode ? `- ${a.pincode}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bank Details */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-emerald-600" /> Bank Account Credentials
                </h4>
                {!canViewBank ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 italic flex items-center gap-2">
                    <Lock className="w-4 h-4 text-slate-400" />
                    <span>Vendor bank details access restricted by administrator.</span>
                  </div>
                ) : viewingVendor.bankDetails?.bankName ? (
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <span className="text-slate-400 block text-2xs uppercase font-semibold">Bank Name</span>
                      <span className="font-bold text-slate-800">{viewingVendor.bankDetails.bankName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-2xs uppercase font-semibold">Account Number</span>
                      <span className="font-bold font-mono text-slate-800">{viewingVendor.bankDetails.accountNumber}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-2xs uppercase font-semibold">Branch</span>
                      <span className="font-semibold text-slate-800">{viewingVendor.bankDetails.branch || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-2xs uppercase font-semibold">IFSC Code</span>
                      <span className="font-bold font-mono text-slate-800">{viewingVendor.bankDetails.ifscCode}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-400 italic">No bank details recorded for this vendor.</p>
                )}
              </div>

              {/* Contact Persons / SPOCs */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <User className="w-4 h-4 text-emerald-600" /> Contact Persons & Representatives
                </h4>
                {!canViewContact ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 italic flex items-center gap-2">
                    <Lock className="w-4 h-4 text-slate-400" />
                    <span>Vendor representative contact information access restricted by administrator.</span>
                  </div>
                ) : viewingVendor.pocs && viewingVendor.pocs.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {viewingVendor.pocs.map((poc, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">{poc.name || 'Unnamed'}</span>
                          {idx === 0 && (
                            <span className="text-2xs bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-bold">
                              Primary SPOC
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600 text-2xs font-mono">{poc.email || 'No email'}</p>
                        <p className="text-slate-600 text-2xs font-mono">{poc.mobileNumber || 'No phone'}</p>
                      </div>
                    ))}
                  </div>
                ) : viewingVendor.spocDetails?.name ? (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="font-bold text-slate-800">{viewingVendor.spocDetails.name}</span>
                    <p className="text-slate-600 text-2xs font-mono">{viewingVendor.spocDetails.email}</p>
                    <p className="text-slate-600 text-2xs font-mono">{viewingVendor.spocDetails.mobileNumber}</p>
                  </div>
                ) : (
                  <p className="text-slate-400 italic">No contact persons registered for this vendor.</p>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50">
              {canUpdate && (
                <button
                  onClick={() => {
                    const toEdit = viewingVendor;
                    setViewingVendor(null);
                    onEditVendor(toEdit);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Edit Vendor
                </button>
              )}
              <button
                onClick={() => setViewingVendor(null)}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

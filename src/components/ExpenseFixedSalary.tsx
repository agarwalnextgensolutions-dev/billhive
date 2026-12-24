import React, { useMemo, useState } from 'react';
import {
  AppUser,
  ExpensePaymentStatus,
  ExpenseProperty,
  MonthlyAdjustment,
  SalaryMonthlyRecord,
  TeamMember,
} from '../types';
import { getNextAutoCode } from '../utils/expenseFixedHelper';
import {
  canUserDelete,
  canUserUpdate,
  isUserAdmin,
} from '../utils/userHelper';
import {
  ExpenseFixedRecordsView,
  NormalizedMonthlyRecord,
} from './ExpenseFixedRecordsView';
import {
  Building2,
  Edit2,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';

// =========================================================================
// FIXED -> SALARY -> TEAM MEMBERS
// =========================================================================

interface ExpenseSalaryMembersProps {
  members: TeamMember[];
  deletedMembers?: TeamMember[];
  properties: ExpenseProperty[];
  currentUser?: AppUser | null;
  companyId?: string;
  onSaveMember: (member: TeamMember) => Promise<void>;
  onDeleteMember: (id: string) => Promise<void>;
  onRestoreMember?: (id: string) => Promise<void>;
  onPermanentDeleteMember?: (id: string) => Promise<void>;
}

const fmtCurrency = (val: number) =>
  `₹${(Number(val) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

export function ExpenseSalaryMembers({
  members,
  deletedMembers = [],
  properties,
  currentUser = null,
  companyId,
  onSaveMember,
  onDeleteMember,
  onRestoreMember,
  onPermanentDeleteMember,
}: ExpenseSalaryMembersProps) {
  const isAdmin = isUserAdmin(currentUser);
  const canUpdate = canUserUpdate(currentUser, 'expenseSalary');
  const canDelete = canUserDelete(currentUser, 'expenseSalary');

  const [viewMode, setViewMode] = useState<'active' | 'deleted'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingMember, setViewingMember] = useState<TeamMember | null>(null);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('Male');
  const [age, setAge] = useState('');
  const [address, setAddress] = useState('');
  const [pan, setPan] = useState('');
  const [position, setPosition] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [dateOfJoining, setDateOfJoining] = useState('');
  const [salary, setSalary] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const propMap = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);

  const activeList = viewMode === 'active' ? members : deletedMembers;
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeList.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.employeeId.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q) ||
        (m.propertyCode || '').toLowerCase().includes(q)
    );
  }, [activeList, searchQuery]);

  const openAddModal = () => {
    const allCodes = [...members, ...deletedMembers].map((m) => m.employeeId);
    setEditingMember(null);
    setName('');
    setPhone('');
    setEmail('');
    setGender('Male');
    setAge('');
    setAddress('');
    setPan('');
    setPosition('');
    setEmployeeId(getNextAutoCode('ANGS', allCodes));
    setDateOfJoining(new Date().toISOString().split('T')[0]);
    setSalary('');
    setPropertyId(properties[0]?.id || '');
    setShowFormModal(true);
  };

  const openEditModal = (m: TeamMember) => {
    setEditingMember(m);
    setName(m.name);
    setPhone(m.phone);
    setEmail(m.email || '');
    setGender(m.gender);
    setAge(String(m.age || ''));
    setAddress(m.address);
    setPan(m.pan || '');
    setPosition(m.position);
    setEmployeeId(m.employeeId);
    setDateOfJoining(m.dateOfJoining);
    setSalary(String(m.salary || ''));
    setPropertyId(m.propertyId);
    setShowFormModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId) {
      alert('Please select a Property (create a Property under Fixed -> Rent -> Properties first).');
      return;
    }
    const parsedAge = parseInt(age, 10);
    const parsedSalary = parseFloat(salary);
    if (!Number.isFinite(parsedAge) || parsedAge < 14) {
      alert('Please enter a valid Age.');
      return;
    }
    if (!Number.isFinite(parsedSalary) || parsedSalary <= 0) {
      alert('Please enter a valid monthly Salary.');
      return;
    }
    const prop = propMap.get(propertyId);
    setIsSaving(true);
    try {
      await onSaveMember({
        id: editingMember?.id || `new-${Date.now()}`,
        companyId,
        employeeId: employeeId.trim().toUpperCase(),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        gender,
        age: parsedAge,
        address: address.trim(),
        pan: pan.trim().toUpperCase() || undefined,
        position: position.trim(),
        dateOfJoining,
        salary: parsedSalary,
        propertyId,
        propertyCode: prop?.propertyId || '',
        propertyName: prop?.name || '',
        createdAt: editingMember?.createdAt,
      });
      setShowFormModal(false);
    } catch (err: any) {
      alert(err?.message || 'Error saving team member');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
            Fixed Expense • Salary
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-2">
            Team Members ({members.length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage employees, ANGS IDs, salaries, and assigned open properties.
          </p>
        </div>

        {canUpdate && (
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add New Member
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
            placeholder="Search by Name, Employee ID (ANGS...), Position, Property ID..."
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
              Active ({members.length})
            </button>
            <button
              onClick={() => setViewMode('deleted')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                viewMode === 'deleted' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500'
              }`}
            >
              Deleted ({deletedMembers.length})
            </button>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
          <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
          <p className="text-sm font-semibold">No team members found.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Position</th>
                  <th className="py-3 px-4">Employee ID</th>
                  <th className="py-3 px-4">Date of Joining</th>
                  <th className="py-3 px-4 text-right">Salary</th>
                  <th className="py-3 px-4">Property ID</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((m) => {
                  const prop = propMap.get(m.propertyId);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">{m.name}</td>
                      <td className="py-3 px-4 text-slate-600">{m.position}</td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-700">{m.employeeId}</td>
                      <td className="py-3 px-4 font-mono text-slate-600">{m.dateOfJoining}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {fmtCurrency(m.salary)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-xs font-mono font-bold text-slate-700">
                          <Building2 className="w-3 h-3 text-slate-500" />
                          {prop?.propertyId || m.propertyCode || 'N/A'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          onClick={() => setViewingMember(m)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {viewMode === 'active' ? (
                          <>
                            {canUpdate && (
                              <button
                                onClick={() => openEditModal(m)}
                                className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                                title="Edit Member"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => onDeleteMember(m.id)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                title="Delete Member"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {onRestoreMember && (
                              <button
                                onClick={() => onRestoreMember(m.id)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                                Restore
                              </button>
                            )}
                            {onPermanentDeleteMember && (
                              <button
                                onClick={() => onPermanentDeleteMember(m.id)}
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
            {filtered.map((m) => {
              const prop = propMap.get(m.propertyId);
              return (
                <div key={m.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[11px] font-mono font-bold text-emerald-700">{m.employeeId}</span>
                      <div className="font-bold text-slate-900">{m.name}</div>
                      <div className="text-xs text-slate-500">{m.position}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-extrabold text-slate-900">{fmtCurrency(m.salary)}</div>
                      <div className="text-[11px] font-mono text-slate-500">{prop?.propertyId || m.propertyCode}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-slate-500 font-mono">Joined: {m.dateOfJoining}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setViewingMember(m)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-700"
                      >
                        View
                      </button>
                      {viewMode === 'active' && canUpdate && (
                        <button
                          onClick={() => openEditModal(m)}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 text-xs font-bold text-blue-700"
                        >
                          Edit
                        </button>
                      )}
                      {viewMode === 'active' && canDelete && (
                        <button
                          onClick={() => onDeleteMember(m.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 text-xs font-bold text-rose-700"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* View Member Modal */}
      {viewingMember && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-xs font-mono font-bold text-emerald-700">{viewingMember.employeeId}</span>
                <h2 className="text-lg font-extrabold text-slate-900">{viewingMember.name}</h2>
              </div>
              <button onClick={() => setViewingMember(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-400 block">Position</span><strong className="text-slate-800">{viewingMember.position}</strong></div>
              <div><span className="text-slate-400 block">Salary</span><strong className="font-mono text-slate-800">{fmtCurrency(viewingMember.salary)}/mo</strong></div>
              <div><span className="text-slate-400 block">Date of Joining</span><strong className="font-mono text-slate-800">{viewingMember.dateOfJoining}</strong></div>
              <div>
                <span className="text-slate-400 block">Property</span>
                <strong className="text-slate-800">
                  {propMap.get(viewingMember.propertyId)?.name || viewingMember.propertyName || 'N/A'} (
                  {propMap.get(viewingMember.propertyId)?.propertyId || viewingMember.propertyCode || '-'})
                </strong>
              </div>
              <div><span className="text-slate-400 block">Phone</span><strong className="font-mono text-slate-800">{viewingMember.phone}</strong></div>
              <div><span className="text-slate-400 block">Email</span><strong className="text-slate-800">{viewingMember.email || '-'}</strong></div>
              <div><span className="text-slate-400 block">Gender / Age</span><strong className="text-slate-800">{viewingMember.gender} • {viewingMember.age} yrs</strong></div>
              <div><span className="text-slate-400 block">PAN</span><strong className="font-mono text-slate-800">{viewingMember.pan || '-'}</strong></div>
              <div className="col-span-2"><span className="text-slate-400 block">Address</span><strong className="text-slate-800">{viewingMember.address}</strong></div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Member Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingMember ? `Edit Team Member (${editingMember.employeeId})` : 'Add New Team Member'}
              </h2>
              <button onClick={() => setShowFormModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-sm">
              {editingMember && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                  Note: Changing Salary or Property applies only to future/newly-generated monthly records. Existing logged records remain preserved.
                </div>
              )}
              {properties.length === 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
                  No Properties found under Fixed → Rent → Properties. Add a Property first so you can assign this employee.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                  <input required type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Employee ID (Editable) *</label>
                  <input required type="text" value={employeeId} onChange={(e) => setEmployeeId(e.target.value.toUpperCase())} placeholder="ANGS001" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono font-bold" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email (Optional)</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Gender *</label>
                  <select required value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Age *</label>
                  <input required type="number" min="14" max="100" value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Position *</label>
                  <input required type="text" value={position} onChange={(e) => setPosition(e.target.value)} placeholder="e.g. Supervisor, Operator" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">PAN (Optional)</label>
                  <input type="text" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} placeholder="ABCDE1234F" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono uppercase" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date of Joining *</label>
                  <input required type="date" value={dateOfJoining} onChange={(e) => setDateOfJoining(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Monthly Salary (₹) *</label>
                  <input required type="number" min="1" step="any" value={salary} onChange={(e) => setSalary(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Property *</label>
                  <select required value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="">-- Select Property --</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.propertyId})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Address *</label>
                  <textarea required rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={isSaving || properties.length === 0} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                  {isSaving ? 'Saving...' : editingMember ? 'Update Member' : 'Save Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// FIXED -> SALARY -> RECORDS
// =========================================================================

interface ExpenseSalaryRecordsProps {
  records: SalaryMonthlyRecord[];
  deletedRecords?: SalaryMonthlyRecord[];
  currentUser?: AppUser | null;
  onUpdateRecord: (
    rec: SalaryMonthlyRecord,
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
  onGoToMembers: () => void;
}

export function ExpenseSalaryRecords({
  records,
  deletedRecords = [],
  currentUser = null,
  onUpdateRecord,
  onDeleteRecord,
  onRestoreRecord,
  onPermanentDeleteRecord,
  onGoToMembers,
}: ExpenseSalaryRecordsProps) {
  const toNorm = (r: SalaryMonthlyRecord): NormalizedMonthlyRecord => ({
    id: r.id,
    targetId: r.memberId,
    targetCode: r.employeeId,
    targetName: r.employeeName,
    subtitle: `${r.position}${r.propertyCode ? ` • ${r.propertyCode}` : ''}`,
    monthKey: r.monthKey,
    baseAmount: r.baseSalary,
    proratedBase: r.proratedBase,
    isProRata: r.isProRata,
    activeDays: r.workedDays,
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
    <ExpenseFixedRecordsView<SalaryMonthlyRecord>
      badgeText="Fixed Expense • Salary Records"
      title="Monthly Salary Records"
      subtitle="Automatically logged monthly payouts with pro-rata join month calculation, bonuses & deductions."
      entityLabel="Employee"
      permissionModule="expenseSalary"
      records={records.map(toNorm)}
      deletedRecords={deletedRecords.map(toNorm)}
      currentUser={currentUser}
      csvFilenamePrefix="billhive_salary_records_"
      onUpdateRecord={onUpdateRecord}
      onDeleteRecord={onDeleteRecord}
      onRestoreRecord={onRestoreRecord}
      onPermanentDeleteRecord={onPermanentDeleteRecord}
      onManageEntitiesClick={onGoToMembers}
      manageEntitiesLabel="Manage Team Members"
    />
  );
}

import {
  ExpenseProperty,
  MonthlyAdjustment,
  RentMonthlyRecord,
  SalaryMonthlyRecord,
  TeamMember,
} from '../types';
import { createSystemDocumentStore } from './informalHelper';
import { getLocalTodayYMD } from './ledgerHelper';

export const SYSTEM_EXP_PROPERTIES_ROW = '__SYSTEM_EXP_PROPERTIES__';
export const SYSTEM_EXP_MEMBERS_ROW = '__SYSTEM_EXP_TEAM_MEMBERS__';
export const SYSTEM_EXP_SALARY_RECORDS_ROW = '__SYSTEM_EXP_SALARY_RECORDS__';
export const SYSTEM_EXP_RENT_RECORDS_ROW = '__SYSTEM_EXP_RENT_RECORDS__';

export const EXP_PROP_FILE_PREFIX = '__SYSTEM_EXP_FILE__PROP__';
export const EXP_MEM_FILE_PREFIX = '__SYSTEM_EXP_FILE__MEM__';
export const EXP_SAL_FILE_PREFIX = '__SYSTEM_EXP_FILE__SAL__';
export const EXP_RENT_FILE_PREFIX = '__SYSTEM_EXP_FILE__RENT__';

// =========================================================================
// PROPERTIES STORE (FIXED -> RENT -> PROPERTIES)
// =========================================================================

const propertyStore = createSystemDocumentStore<ExpenseProperty>({
  cacheKeyName: 'billhive_exp_properties_store',
  systemRowName: SYSTEM_EXP_PROPERTIES_ROW,
  fileRowPrefix: EXP_PROP_FILE_PREFIX,
  idPrefix: 'exp-prop',
  extractFile: (p) => ({
    data: p.agreement_data,
    name: p.agreement_name,
    type: p.agreement_type,
  }),
  stripFile: (p) => {
    const { agreement_data: _omit, ...meta } = p;
    return meta as ExpenseProperty;
  },
  validate: (p) => {
    if (!p.name?.trim()) throw new Error('Property Name is mandatory.');
    if (!p.propertyId?.trim()) throw new Error('Property ID is mandatory.');
    if (!p.address?.trim()) throw new Error('Property Address is mandatory.');
    if (!p.doi?.trim()) throw new Error('Date of Inception (DOI) is mandatory.');
  },
});

export const getCachedProperties = propertyStore.getCached;
export const hydratePropertiesFromRow = propertyStore.hydrateFromRow;
export const loadPropertiesFromDB = propertyStore.loadFromDB;
export const loadPropertyAgreementFile = propertyStore.loadFile;
export const savePropertiesToDB = propertyStore.saveToDB;
export const upsertProperty = async (prop: ExpenseProperty, companyId?: string) => {
  const existing = (await loadPropertiesFromDB(companyId)).all;
  const normalizedCode = prop.propertyId.trim().toUpperCase();
  const clash = existing.find(
    (item) => item.id !== prop.id && (item.propertyId || '').trim().toUpperCase() === normalizedCode
  );
  if (clash) {
    throw new Error(`Property ID "${normalizedCode}" already exists (${clash.name}). Please choose a unique Property ID.`);
  }
  return propertyStore.upsert(
    { ...prop, propertyId: normalizedCode, name: prop.name.trim(), address: prop.address.trim() },
    companyId
  );
};
export const softDeleteProperty = propertyStore.softDelete;
export const restoreProperty = propertyStore.restore;
export const permanentDeleteProperty = propertyStore.permanentDelete;

// =========================================================================
// TEAM MEMBERS STORE (FIXED -> SALARY -> TEAM MEMBERS)
// =========================================================================

const memberStore = createSystemDocumentStore<TeamMember>({
  cacheKeyName: 'billhive_exp_members_store',
  systemRowName: SYSTEM_EXP_MEMBERS_ROW,
  fileRowPrefix: EXP_MEM_FILE_PREFIX,
  idPrefix: 'exp-mem',
  extractFile: () => ({}),
  stripFile: (m) => m,
  validate: (m) => {
    if (!m.name?.trim()) throw new Error('Member Name is mandatory.');
    if (!m.employeeId?.trim()) throw new Error('Employee ID is mandatory.');
    if (!m.phone?.trim()) throw new Error('Phone number is mandatory.');
    if (!m.position?.trim()) throw new Error('Position is mandatory.');
    if (!m.dateOfJoining?.trim()) throw new Error('Date of Joining is mandatory.');
    if (!m.propertyId?.trim()) throw new Error('Property selection is mandatory.');
  },
});

export const getCachedTeamMembers = memberStore.getCached;
export const hydrateTeamMembersFromRow = memberStore.hydrateFromRow;
export const loadTeamMembersFromDB = memberStore.loadFromDB;
export const saveTeamMembersToDB = memberStore.saveToDB;
export const upsertTeamMember = async (member: TeamMember, companyId?: string) => {
  const existing = (await loadTeamMembersFromDB(companyId)).all;
  const normalizedCode = member.employeeId.trim().toUpperCase();
  const clash = existing.find(
    (item) => item.id !== member.id && (item.employeeId || '').trim().toUpperCase() === normalizedCode
  );
  if (clash) {
    throw new Error(`Employee ID "${normalizedCode}" is already assigned to ${clash.name}.`);
  }
  return memberStore.upsert(
    {
      ...member,
      employeeId: normalizedCode,
      name: member.name.trim(),
      phone: member.phone.trim(),
      position: member.position.trim(),
    },
    companyId
  );
};
export const softDeleteTeamMember = memberStore.softDelete;
export const restoreTeamMember = memberStore.restore;
export const permanentDeleteTeamMember = memberStore.permanentDelete;

// =========================================================================
// SALARY & RENT MONTHLY RECORDS STORES
// =========================================================================

const salaryRecordsStore = createSystemDocumentStore<SalaryMonthlyRecord>({
  cacheKeyName: 'billhive_exp_salary_records_store',
  systemRowName: SYSTEM_EXP_SALARY_RECORDS_ROW,
  fileRowPrefix: EXP_SAL_FILE_PREFIX,
  idPrefix: 'exp-sal',
  extractFile: () => ({}),
  stripFile: (r) => r,
  validate: (r) => {
    if (!r.memberId || !r.monthKey) throw new Error('Employee and month are required.');
  },
});

export const getCachedSalaryRecords = salaryRecordsStore.getCached;
export const hydrateSalaryRecordsFromRow = salaryRecordsStore.hydrateFromRow;
export const loadSalaryRecordsFromDB = salaryRecordsStore.loadFromDB;
export const saveSalaryRecordsToDB = salaryRecordsStore.saveToDB;
export const upsertSalaryRecord = salaryRecordsStore.upsert;
export const softDeleteSalaryRecord = salaryRecordsStore.softDelete;
export const restoreSalaryRecord = salaryRecordsStore.restore;
export const permanentDeleteSalaryRecord = salaryRecordsStore.permanentDelete;

const rentRecordsStore = createSystemDocumentStore<RentMonthlyRecord>({
  cacheKeyName: 'billhive_exp_rent_records_store',
  systemRowName: SYSTEM_EXP_RENT_RECORDS_ROW,
  fileRowPrefix: EXP_RENT_FILE_PREFIX,
  idPrefix: 'exp-rent',
  extractFile: () => ({}),
  stripFile: (r) => r,
  validate: (r) => {
    if (!r.propertyRecordId || !r.monthKey) throw new Error('Property and month are required.');
  },
});

export const getCachedRentRecords = rentRecordsStore.getCached;
export const hydrateRentRecordsFromRow = rentRecordsStore.hydrateFromRow;
export const loadRentRecordsFromDB = rentRecordsStore.loadFromDB;
export const saveRentRecordsToDB = rentRecordsStore.saveToDB;
export const upsertRentRecord = rentRecordsStore.upsert;
export const softDeleteRentRecord = rentRecordsStore.softDelete;
export const restoreRentRecord = rentRecordsStore.restore;
export const permanentDeleteRentRecord = rentRecordsStore.permanentDelete;

// =========================================================================
// CODE GENERATORS, PRO-RATA, ADJUSTMENTS & MONTHLY AUTO-SYNC
// =========================================================================

export function getNextAutoCode(prefix: string, existingCodes: string[]): string {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`^${escaped}(\\d+)$`, 'i');
  let maxNum = 0;
  for (const raw of existingCodes) {
    const match = (raw || '').trim().match(rx);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `${prefix.toUpperCase()}${String(next).padStart(3, '0')}`;
}

export function getCurrentMonthKey(): string {
  return getLocalTodayYMD().slice(0, 7);
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function enumerateMonths(startDateYmd: string, endMonthKey: string = getCurrentMonthKey()): string[] {
  if (!startDateYmd || startDateYmd.length < 7) return [];
  const startMonth = startDateYmd.slice(0, 7);
  if (startMonth > endMonthKey) return [];

  const [sy, sm] = startMonth.split('-').map(Number);
  const [ey, em] = endMonthKey.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const months: string[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function computeProRataDetails(
  startDateYmd: string,
  monthKey: string,
  fullMonthlyAmount: number
): {
  proratedBase: number;
  isProRata: boolean;
  activeDays: number;
  totalDaysInMonth: number;
} {
  const totalDays = getDaysInMonth(monthKey);
  const cleanAmt = Number(fullMonthlyAmount) || 0;
  if (startDateYmd.slice(0, 7) === monthKey) {
    const startDay = parseInt(startDateYmd.slice(8, 10), 10) || 1;
    if (startDay > 1 && startDay <= totalDays) {
      const activeDays = totalDays - startDay + 1;
      const proratedBase = Math.round(cleanAmt * (activeDays / totalDays));
      return { proratedBase, isProRata: true, activeDays, totalDaysInMonth: totalDays };
    }
  }
  return { proratedBase: Math.round(cleanAmt), isProRata: false, activeDays: totalDays, totalDaysInMonth: totalDays };
}

export function computeNetAmount(proratedBase: number, adjustments: MonthlyAdjustment[] = []): number {
  const delta = adjustments.reduce((sum, adj) => {
    const amt = Number(adj.amount) || 0;
    return adj.type === 'add' ? sum + amt : sum - amt;
  }, 0);
  return Math.max(0, Math.round((Number(proratedBase) || 0) + delta));
}

export function computeMissingSalaryRecords(
  activeMembers: TeamMember[],
  existingAllRecords: SalaryMonthlyRecord[],
  properties: ExpenseProperty[],
  companyId?: string,
  endMonthKey: string = getCurrentMonthKey()
): SalaryMonthlyRecord[] {
  const propMap = new Map(properties.map((p) => [p.id, p]));
  const existingKeys = new Set(
    existingAllRecords.map((r) => `${r.memberId}::${r.monthKey}`)
  );
  const today = getLocalTodayYMD();
  const created: SalaryMonthlyRecord[] = [];

  for (const member of activeMembers) {
    const months = enumerateMonths(member.dateOfJoining, endMonthKey);
    const prop = propMap.get(member.propertyId);
    for (const monthKey of months) {
      const composite = `${member.id}::${monthKey}`;
      if (existingKeys.has(composite)) continue;
      existingKeys.add(composite);

      const { proratedBase, isProRata, activeDays, totalDaysInMonth } = computeProRataDetails(
        member.dateOfJoining,
        monthKey,
        member.salary
      );
      const defaultPayDate =
        monthKey === endMonthKey
          ? today
          : `${monthKey}-${String(totalDaysInMonth).padStart(2, '0')}`;

      created.push({
        id: `exp-sal-${member.id}-${monthKey}`,
        companyId,
        memberId: member.id,
        employeeId: member.employeeId,
        employeeName: member.name,
        position: member.position,
        propertyId: member.propertyId,
        propertyCode: prop?.propertyId || member.propertyCode || '',
        propertyName: prop?.name || member.propertyName || '',
        monthKey,
        baseSalary: Number(member.salary) || 0,
        proratedBase,
        isProRata,
        workedDays: activeDays,
        totalDaysInMonth,
        adjustments: [],
        netAmount: proratedBase,
        paymentStatus: 'Paid', // Auto-logged monthly salary defaults to Paid per spec
        paymentDate: defaultPayDate,
        paymentMode: 'Bank Transfer',
        createdAt: new Date().toISOString(),
      });
    }
  }

  return created;
}

export function computeMissingRentRecords(
  activeProperties: ExpenseProperty[],
  existingAllRecords: RentMonthlyRecord[],
  companyId?: string,
  endMonthKey: string = getCurrentMonthKey()
): RentMonthlyRecord[] {
  const existingKeys = new Set(
    existingAllRecords.map((r) => `${r.propertyRecordId}::${r.monthKey}`)
  );
  const today = getLocalTodayYMD();
  const created: RentMonthlyRecord[] = [];

  for (const prop of activeProperties) {
    const months = enumerateMonths(prop.doi, endMonthKey);
    for (const monthKey of months) {
      const composite = `${prop.id}::${monthKey}`;
      if (existingKeys.has(composite)) continue;
      existingKeys.add(composite);

      const { proratedBase, isProRata, activeDays, totalDaysInMonth } = computeProRataDetails(
        prop.doi,
        monthKey,
        prop.monthlyRent
      );
      const dueDay = Math.min(prop.rentDueDay || 5, totalDaysInMonth);
      const defaultPayDate =
        monthKey === endMonthKey && parseInt(today.slice(8, 10), 10) < dueDay
          ? today
          : `${monthKey}-${String(dueDay).padStart(2, '0')}`;

      created.push({
        id: `exp-rent-${prop.id}-${monthKey}`,
        companyId,
        propertyRecordId: prop.id,
        propertyId: prop.propertyId,
        propertyName: prop.name,
        monthKey,
        baseRent: Number(prop.monthlyRent) || 0,
        proratedBase,
        isProRata,
        activeDays,
        totalDaysInMonth,
        adjustments: [],
        netAmount: proratedBase,
        paymentStatus: 'Paid', // Auto-logged monthly rent defaults to Paid per spec
        paymentDate: defaultPayDate,
        paymentMode: 'Bank Transfer',
        createdAt: new Date().toISOString(),
      });
    }
  }

  return created;
}

export function countEmployeesByProperty(activeMembers: TeamMember[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const member of activeMembers) {
    if (!member.propertyId || member._deleted?.isDeleted) continue;
    counts.set(member.propertyId, (counts.get(member.propertyId) || 0) + 1);
  }
  return counts;
}

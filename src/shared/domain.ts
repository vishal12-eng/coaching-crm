import type {
  FollowUp,
  Lead,
  PermissionAction,
  PlanConfig,
  ResourceModule,
  TimetableSlot,
  UserRole,
} from './types';

export const DEFAULT_PLANS: PlanConfig[] = [
  {
    id: 'plan-starter',
    tier: 'Starter',
    monthlyPriceInr: 1999,
    annualPriceInr: 19990,
    description: 'For emerging coaching centres establishing digital admissions.',
    maxStudents: 150,
    maxLeads: 500,
    maxStaff: 8,
    maxBatches: 12,
    whatsappEnabled: false,
    razorpayEnabled: true,
    customBranding: false,
    advancedReports: false,
  },
  {
    id: 'plan-professional',
    tier: 'Professional',
    monthlyPriceInr: 4999,
    annualPriceInr: 49990,
    description: 'For growing institutes managing multiple batches and counsellors.',
    maxStudents: 1000,
    maxLeads: 5000,
    maxStaff: 30,
    maxBatches: 60,
    whatsappEnabled: true,
    razorpayEnabled: true,
    customBranding: true,
    advancedReports: true,
  },
  {
    id: 'plan-enterprise',
    tier: 'Enterprise',
    monthlyPriceInr: 9999,
    annualPriceInr: 99990,
    description: 'For multi-branch academies requiring full automation and priority SLA.',
    maxStudents: 10000,
    maxLeads: 50000,
    maxStaff: 200,
    maxBatches: 500,
    whatsappEnabled: true,
    razorpayEnabled: true,
    customBranding: true,
    advancedReports: true,
  },
];

const ALL_ACTIONS: PermissionAction[] = ['read', 'create', 'edit', 'delete', 'export'];

export const ROLE_PERMISSIONS: Record<UserRole, Record<ResourceModule, PermissionAction[]>> = {
  super_admin: {
    dashboard: ALL_ACTIONS,
    leads: ALL_ACTIONS,
    follow_ups: ALL_ACTIONS,
    students: ALL_ACTIONS,
    courses: ALL_ACTIONS,
    batches: ALL_ACTIONS,
    fees: ALL_ACTIONS,
    counsellors: ALL_ACTIONS,
    attendance: ALL_ACTIONS,
    timetable: ALL_ACTIONS,
    communications: ALL_ACTIONS,
    reports: ALL_ACTIONS,
    notifications: ALL_ACTIONS,
    billing: ALL_ACTIONS,
    settings: ALL_ACTIONS,
    super_admin: ALL_ACTIONS,
  },
  owner: {
    dashboard: ALL_ACTIONS,
    leads: ALL_ACTIONS,
    follow_ups: ALL_ACTIONS,
    students: ALL_ACTIONS,
    courses: ALL_ACTIONS,
    batches: ALL_ACTIONS,
    fees: ALL_ACTIONS,
    counsellors: ALL_ACTIONS,
    attendance: ALL_ACTIONS,
    timetable: ALL_ACTIONS,
    communications: ALL_ACTIONS,
    reports: ALL_ACTIONS,
    notifications: ALL_ACTIONS,
    billing: ALL_ACTIONS,
    settings: ALL_ACTIONS,
    super_admin: [],
  },
  admin: {
    dashboard: ['read', 'export'],
    leads: ALL_ACTIONS,
    follow_ups: ALL_ACTIONS,
    students: ALL_ACTIONS,
    courses: ALL_ACTIONS,
    batches: ALL_ACTIONS,
    fees: ALL_ACTIONS,
    counsellors: ['read', 'create', 'edit', 'export'],
    attendance: ALL_ACTIONS,
    timetable: ALL_ACTIONS,
    communications: ALL_ACTIONS,
    reports: ['read', 'export'],
    notifications: ALL_ACTIONS,
    billing: ['read'],
    settings: ['read', 'edit'],
    super_admin: [],
  },
  counsellor: {
    dashboard: ['read'],
    leads: ['read', 'create', 'edit', 'export'],
    follow_ups: ['read', 'create', 'edit'],
    students: ['read'],
    courses: ['read'],
    batches: ['read'],
    fees: [],
    counsellors: ['read'],
    attendance: [],
    timetable: ['read'],
    communications: ['read', 'create'],
    reports: ['read'],
    notifications: ['read', 'edit'],
    billing: [],
    settings: [],
    super_admin: [],
  },
  accountant: {
    dashboard: ['read'],
    leads: [],
    follow_ups: [],
    students: ['read'],
    courses: ['read'],
    batches: ['read'],
    fees: ALL_ACTIONS,
    counsellors: [],
    attendance: [],
    timetable: [],
    communications: ['read', 'create'],
    reports: ['read', 'export'],
    notifications: ['read', 'edit'],
    billing: ['read'],
    settings: [],
    super_admin: [],
  },
  teacher: {
    dashboard: ['read'],
    leads: [],
    follow_ups: [],
    students: ['read'],
    courses: ['read'],
    batches: ['read'],
    fees: [],
    counsellors: [],
    attendance: ['read', 'create', 'edit', 'export'],
    timetable: ['read'],
    communications: ['read'],
    reports: ['read'],
    notifications: ['read', 'edit'],
    billing: [],
    settings: [],
    super_admin: [],
  },
  student: {
    dashboard: ['read'],
    leads: [],
    follow_ups: [],
    students: ['read'],
    courses: ['read'],
    batches: ['read'],
    fees: ['read'],
    counsellors: [],
    attendance: ['read'],
    timetable: ['read'],
    communications: [],
    reports: [],
    notifications: ['read', 'edit'],
    billing: [],
    settings: [],
    super_admin: [],
  },
};

export function hasPermission(
  role: UserRole,
  module: ResourceModule,
  action: PermissionAction
): boolean {
  return ROLE_PERMISSIONS[role]?.[module]?.includes(action) ?? false;
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function calculateFeeBreakdown(params: {
  totalFee: number;
  discount: number;
  paidAmount: number;
  refundedAmount: number;
  dueDate: string;
  todayIso?: string;
}): {
  netFee: number;
  pendingAmount: number;
  status: 'Paid' | 'Partial' | 'Pending' | 'Overdue' | 'Refunded';
} {
  const totalFee = Math.max(0, Number(params.totalFee) || 0);
  const discount = Math.min(totalFee, Math.max(0, Number(params.discount) || 0));
  const netFee = Math.max(0, totalFee - discount);
  const paid = Math.max(0, Number(params.paidAmount) || 0);
  const refunded = Math.min(paid, Math.max(0, Number(params.refundedAmount) || 0));
  const effectivePaid = Math.max(0, paid - refunded);
  const pendingAmount = Math.max(0, netFee - effectivePaid);
  const today = params.todayIso || new Date().toISOString().slice(0, 10);

  let status: 'Paid' | 'Partial' | 'Pending' | 'Overdue' | 'Refunded';
  if (paid > 0 && refunded >= paid) {
    status = 'Refunded';
  } else if (netFee === 0 || pendingAmount === 0) {
    status = 'Paid';
  } else if (params.dueDate && params.dueDate < today && pendingAmount > 0) {
    status = 'Overdue';
  } else if (effectivePaid > 0) {
    status = 'Partial';
  } else {
    status = 'Pending';
  }

  return { netFee, pendingAmount, status };
}

export function calculateConversionRate(admissions: number, totalLeads: number): number {
  if (totalLeads <= 0) return 0;
  return Math.round((Math.max(0, admissions) / totalLeads) * 1000) / 10;
}

export function normalizePhone(raw: string): string {
  return (raw || '').replace(/[^\d]/g, '').slice(-10);
}

export function findDuplicateLeads(
  leads: Pick<Lead, 'id' | 'mobileNumber' | 'email' | 'studentName'>[],
  candidate: { mobileNumber?: string; email?: string; excludeId?: string }
): Pick<Lead, 'id' | 'mobileNumber' | 'email' | 'studentName'>[] {
  const targetPhone = normalizePhone(candidate.mobileNumber || '');
  const targetEmail = (candidate.email || '').trim().toLowerCase();

  return leads.filter((lead) => {
    if (candidate.excludeId && lead.id === candidate.excludeId) return false;
    const phoneMatch = targetPhone.length === 10 && normalizePhone(lead.mobileNumber) === targetPhone;
    const emailMatch = targetEmail.length > 0 && (lead.email || '').trim().toLowerCase() === targetEmail;
    return phoneMatch || emailMatch;
  });
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function detectTimetableConflicts(
  existing: TimetableSlot[],
  candidate: {
    id?: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    teacherId: string;
    classroom: string;
    batchId: string;
  }
): { reason: string; conflictingSlotId: string }[] {
  const cStart = timeToMinutes(candidate.startTime);
  const cEnd = timeToMinutes(candidate.endTime);
  if (cStart < 0 || cEnd <= cStart) {
    return [{ reason: 'End time must be after start time.', conflictingSlotId: 'invalid-time' }];
  }

  const conflicts: { reason: string; conflictingSlotId: string }[] = [];
  for (const slot of existing) {
    if (candidate.id && slot.id === candidate.id) continue;
    if (slot.dayOfWeek !== candidate.dayOfWeek) continue;

    const sStart = timeToMinutes(slot.startTime);
    const sEnd = timeToMinutes(slot.endTime);
    const overlaps = cStart < sEnd && cEnd > sStart;
    if (!overlaps) continue;

    if (slot.teacherId && slot.teacherId === candidate.teacherId) {
      conflicts.push({
        reason: `Teacher ${slot.teacherName} is already scheduled for ${slot.batchName} (${slot.startTime}–${slot.endTime}).`,
        conflictingSlotId: slot.id,
      });
    }
    if (
      candidate.classroom.trim() &&
      slot.classroom.trim().toLowerCase() === candidate.classroom.trim().toLowerCase()
    ) {
      conflicts.push({
        reason: `Classroom "${slot.classroom}" is occupied by ${slot.batchName} (${slot.startTime}–${slot.endTime}).`,
        conflictingSlotId: slot.id,
      });
    }
    if (slot.batchId && slot.batchId === candidate.batchId) {
      conflicts.push({
        reason: `Batch ${slot.batchName} already has a class scheduled (${slot.startTime}–${slot.endTime}).`,
        conflictingSlotId: slot.id,
      });
    }
  }
  return conflicts;
}

export function classifyFollowUp(
  followUp: Pick<FollowUp, 'status' | 'scheduledDate'>,
  todayIso?: string
): 'completed' | 'overdue' | 'today' | 'upcoming' {
  if (followUp.status === 'completed') return 'completed';
  const today = todayIso || new Date().toISOString().slice(0, 10);
  if (followUp.scheduledDate < today) return 'overdue';
  if (followUp.scheduledDate === today) return 'today';
  return 'upcoming';
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

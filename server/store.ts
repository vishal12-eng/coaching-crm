import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AuthSession,
  AuditLog,
  AppNotification,
  PlanConfig,
  UserRole,
} from '../src/shared/types.ts';
import { DEFAULT_PLANS, ROLE_PERMISSIONS } from '../src/shared/domain.ts';
import { createSeedDatabase, type DatabaseSchema, type StoredUser } from './seed.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'coachflow-store.json');

let memoryDb: DatabaseSchema | null = null;

function ensureLoaded(): DatabaseSchema {
  if (memoryDb) return memoryDb;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.institutes) && Array.isArray(parsed.users)) {
        memoryDb = parsed;
        return memoryDb;
      }
    }
  } catch (err) {
    console.error('Failed to read store file, initializing fresh seed database:', err);
  }
  memoryDb = createSeedDatabase();
  persistDb(memoryDb);
  return memoryDb;
}

function persistDb(db: DatabaseSchema): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Failed to persist store file:', err);
  }
}

export function getDb(): DatabaseSchema {
  return ensureLoaded();
}

export function saveDb(): void {
  if (memoryDb) {
    persistDb(memoryDb);
  }
}

export function sanitizeUser(user: StoredUser) {
  const { passwordHash: _pw, resetToken: _rt, resetTokenExp: _rte, ...safe } = user;
  return safe;
}

export function buildAuthSession(token: string, user: StoredUser): AuthSession {
  const db = getDb();
  const institute = user.instituteId
    ? db.institutes.find((i) => i.id === user.instituteId) || null
    : null;
  const settings = user.instituteId
    ? db.settings.find((s) => s.instituteId === user.instituteId) || null
    : null;
  const subscription = user.instituteId
    ? db.subscriptions.find((s) => s.instituteId === user.instituteId) || null
    : null;

  return {
    token,
    user: sanitizeUser(user),
    institute,
    settings,
    subscription,
    permissions: ROLE_PERMISSIONS[user.role],
  };
}

export function getPlanConfig(tier: string): PlanConfig {
  const db = getDb();
  return db.plans.find((p) => p.tier === tier) || DEFAULT_PLANS[0];
}

export function checkPlanLimit(
  instituteId: string,
  resource: 'students' | 'leads' | 'staff' | 'batches'
): { allowed: boolean; current: number; max: number; tier: string } {
  const db = getDb();
  const sub = db.subscriptions.find((s) => s.instituteId === instituteId);
  const inst = db.institutes.find((i) => i.id === instituteId);
  const tier = sub?.planTier || inst?.planTier || 'Starter';
  const plan = getPlanConfig(tier);

  if (sub && sub.status === 'expired') {
    return { allowed: false, current: 0, max: 0, tier };
  }

  if (resource === 'students') {
    const current = db.students.filter((s) => s.instituteId === instituteId).length;
    return { allowed: current < plan.maxStudents, current, max: plan.maxStudents, tier };
  }
  if (resource === 'leads') {
    const current = db.leads.filter((l) => l.instituteId === instituteId).length;
    return { allowed: current < plan.maxLeads, current, max: plan.maxLeads, tier };
  }
  if (resource === 'staff') {
    const current = db.users.filter(
      (u) => u.instituteId === instituteId && u.role !== 'student'
    ).length;
    return { allowed: current < plan.maxStaff, current, max: plan.maxStaff, tier };
  }
  const current = db.batches.filter((b) => b.instituteId === instituteId).length;
  return { allowed: current < plan.maxBatches, current, max: plan.maxBatches, tier };
}

export function addAuditLog(params: {
  instituteId: string | null;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
}): void {
  const db = getDb();
  const log: AuditLog = {
    id: crypto.randomUUID(),
    ...params,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 500) {
    db.auditLogs.length = 500;
  }
}

export function addNotification(params: {
  instituteId: string;
  userId?: string | null;
  type: AppNotification['type'];
  title: string;
  message: string;
}): void {
  const db = getDb();
  db.notifications.unshift({
    id: crypto.randomUUID(),
    instituteId: params.instituteId,
    userId: params.userId ?? null,
    type: params.type,
    title: params.title,
    message: params.message,
    read: false,
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 300) {
    db.notifications.length = 300;
  }
}

export function recomputeBatchCounts(instituteId: string): void {
  const db = getDb();
  for (const batch of db.batches) {
    if (batch.instituteId !== instituteId) continue;
    batch.enrolledCount = db.students.filter(
      (s) => s.instituteId === instituteId && s.batchId === batch.id && s.status !== 'Dropped'
    ).length;
  }
}

export function syncStudentFeeSummary(studentId: string): void {
  const db = getDb();
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return;
  const records = db.feeRecords.filter(
    (f) => f.studentId === studentId && f.instituteId === student.instituteId
  );
  student.totalFee = records.reduce((s, r) => s + r.totalFee, 0);
  student.discount = records.reduce((s, r) => s + r.discount, 0);
  student.paidAmount = records.reduce((s, r) => s + Math.max(0, r.paidAmount - r.refundedAmount), 0);
  student.pendingAmount = records.reduce((s, r) => s + r.pendingAmount, 0);
}

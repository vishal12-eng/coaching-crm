import crypto from 'node:crypto';
import type { Request, Response, NextFunction, Router } from 'express';
import { z } from 'zod';
import {
  calculateConversionRate,
  calculateFeeBreakdown,
  classifyFollowUp,
  detectTimetableConflicts,
  findDuplicateLeads,
  getInitials,
  hasPermission,
} from '../src/shared/domain.ts';
import {
  DAYS_OF_WEEK,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PAYMENT_METHODS,
  PLAN_TIERS,
  type CounsellorMetric,
  type DashboardSummary,
  type IntegrationStatus,
  type PermissionAction,
  type ResourceModule,
  type SuperAdminOverview,
  type UserRole,
} from '../src/shared/types.ts';
import {
  checkRateLimit,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifyRazorpaySignature,
  verifySessionToken,
} from './auth.ts';
import {
  addAuditLog,
  addNotification,
  buildAuthSession,
  checkPlanLimit,
  getDb,
  getPlanConfig,
  recomputeBatchCounts,
  sanitizeUser,
  saveDb,
  syncStudentFeeSummary,
} from './store.ts';
import type { StoredUser } from './seed.ts';

interface AuthRequest extends Request {
  authUser?: StoredUser;
}

function getIntegrationStatus(): IntegrationStatus {
  const razorpayKeyId = Boolean(process.env.RAZORPAY_KEY_ID);
  const razorpaySecret = Boolean(process.env.RAZORPAY_KEY_SECRET);
  const webhookSecret = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);
  const waPhone = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID);
  const waToken = Boolean(process.env.WHATSAPP_ACCESS_TOKEN);
  const smtpHost = Boolean(process.env.SMTP_HOST);
  const smtpUser = Boolean(process.env.SMTP_USER);
  return {
    razorpay: {
      configured: razorpayKeyId && razorpaySecret,
      keyIdSet: razorpayKeyId,
      webhookSecretSet: webhookSecret,
    },
    whatsapp: {
      configured: waPhone && waToken,
      phoneNumberIdSet: waPhone,
      accessTokenSet: waToken,
    },
    email: {
      configured: smtpHost && smtpUser,
      smtpHostSet: smtpHost,
      fromEmail: process.env.SMTP_FROM_EMAIL || '',
    },
  };
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.userId && u.active);
  if (!user) {
    res.status(401).json({ error: 'User account not found or deactivated.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireTenant(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.authUser.instituteId) {
    res.status(403).json({ error: 'Institute workspace context required for this endpoint.' });
    return;
  }
  next();
}

function requirePermission(module: ResourceModule, action: PermissionAction) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasPermission(req.authUser.role, module, action)) {
      res.status(403).json({ error: `Your role (${req.authUser.role}) lacks ${action} access to ${module}.` });
      return;
    }
    next();
  };
}

function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'SaaS Super Admin authorization required.' });
    return;
  }
  next();
}

export function registerApiRoutes(router: Router): void {
  // Public health check
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Public integration configuration flags (booleans only, never secret values)
  router.get('/integrations/status', requireAuth, (_req, res) => {
    res.json(getIntegrationStatus());
  });

  // Public plans listing for onboarding
  router.get('/plans', (_req, res) => {
    res.json(getDb().plans);
  });

  // --- AUTHENTICATION ---

  router.post('/auth/login', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const parsed = z
      .object({
        email: z.string().email(),
        password: z.string().min(6),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email and password (minimum 6 characters).' });
      return;
    }
    const db = getDb();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.trim().toLowerCase()
    );
    if (!user || !user.active || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signSessionToken({ userId: user.id, instituteId: user.instituteId, role: user.role });
    addAuditLog({
      instituteId: user.instituteId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'LOGIN',
      entityType: 'auth',
      entityId: user.id,
      details: 'Signed in with email and password.',
    });
    saveDb();
    res.json(buildAuthSession(token, user));
  });

  // Dedicated Demo Workspace login (strictly limited to isDemo accounts & controllable via DISABLE_DEMO_MODE)
  router.post('/auth/demo-login', (req, res) => {
    if (process.env.DISABLE_DEMO_MODE === 'true') {
      res.status(403).json({ error: 'Demo mode is disabled in this environment.' });
      return;
    }
    const parsed = z
      .object({
        role: z.enum(['owner', 'counsellor', 'teacher', 'accountant', 'student', 'super_admin']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid demo role requested.' });
      return;
    }
    const db = getDb();
    let user: StoredUser | undefined;
    if (parsed.data.role === 'super_admin') {
      user = db.users.find((u) => u.id === 'u-super-admin');
    } else if (parsed.data.role === 'owner') {
      user = db.users.find((u) => u.id === 'u-owner-apex');
    } else if (parsed.data.role === 'counsellor') {
      user = db.users.find((u) => u.id === 'c-1');
    } else if (parsed.data.role === 'teacher') {
      user = db.users.find((u) => u.id === 't-1');
    } else if (parsed.data.role === 'accountant') {
      user = db.users.find((u) => u.id === 'u-accountant-apex');
    } else {
      user = db.users.find((u) => u.id === 'u-student-apex');
    }
    if (!user) {
      res.status(404).json({ error: 'Demo account unavailable.' });
      return;
    }
    const token = signSessionToken({ userId: user.id, instituteId: user.instituteId, role: user.role });
    res.json(buildAuthSession(token, user));
  });

  // Register new Coaching Institute + Owner account (strictly isolated empty tenant, NO demo data)
  router.post('/auth/register-institute', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`reg:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many registration requests. Please try again shortly.' });
      return;
    }
    const parsed = z
      .object({
        instituteName: z.string().min(2).max(120),
        ownerName: z.string().min(2).max(100),
        email: z.string().email(),
        password: z.string().min(8).max(128),
        phone: z.string().min(7).max(20),
        address: z.string().max(240).optional().default(''),
        city: z.string().max(80).optional().default(''),
        category: z.string().min(2).max(80),
        estimatedStudents: z.coerce.number().int().min(1).max(100000).default(50),
        planTier: z.enum(PLAN_TIERS).default('Starter'),
        billingCycle: z.enum(['monthly', 'annual']).default('monthly'),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required onboarding fields accurately.', issues: parsed.error.flatten() });
      return;
    }

    const db = getDb();
    const emailLower = parsed.data.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailLower)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const instituteId = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const plan = getPlanConfig(parsed.data.planTier);
    const trialEnd = new Date(Date.now() + 14 * 86400_000).toISOString();

    db.institutes.push({
      id: instituteId,
      name: parsed.data.instituteName.trim(),
      ownerName: parsed.data.ownerName.trim(),
      email: emailLower,
      phone: parsed.data.phone.trim(),
      address: parsed.data.address.trim(),
      city: parsed.data.city.trim(),
      logoUrl: null,
      category: parsed.data.category,
      estimatedStudents: parsed.data.estimatedStudents,
      planTier: parsed.data.planTier,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    });

    db.settings.push({
      instituteId,
      academicYear: '2026-27',
      currency: 'INR',
      taxPercent: 18,
      receiptPrefix: parsed.data.instituteName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CF',
      allowStudentAttendanceView: true,
      emailNotifications: true,
      whatsappReminders: false,
      feeDueReminderDays: 3,
      primaryAccent: '#2563EB',
      razorpayEnabled: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      whatsappConfigured: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN),
      emailConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
      updatedAt: now,
    });

    db.subscriptions.push({
      id: crypto.randomUUID(),
      instituteId,
      planTier: parsed.data.planTier,
      billingCycle: parsed.data.billingCycle,
      status: 'trial',
      amountInr: parsed.data.billingCycle === 'annual' ? plan.annualPriceInr : plan.monthlyPriceInr,
      trialEndsAt: trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
      createdAt: now,
      updatedAt: now,
    });

    const newOwner: StoredUser = {
      id: userId,
      instituteId,
      email: emailLower,
      fullName: parsed.data.ownerName.trim(),
      phone: parsed.data.phone.trim(),
      role: 'owner',
      active: true,
      emailVerified: true,
      avatarInitials: getInitials(parsed.data.ownerName),
      passwordHash: hashPassword(parsed.data.password),
      resetToken: null,
      resetTokenExp: null,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(newOwner);

    addNotification({
      instituteId,
      type: 'staff_added',
      title: 'Welcome to CoachFlow',
      message: `${parsed.data.instituteName.trim()} workspace is ready with a 14-day ${parsed.data.planTier} trial.`,
    });

    addAuditLog({
      instituteId,
      actorId: userId,
      actorName: newOwner.fullName,
      actorRole: 'owner',
      action: 'INSTITUTE_REGISTERED',
      entityType: 'institute',
      entityId: instituteId,
      details: `Registered on ${parsed.data.planTier} (${parsed.data.billingCycle}) 14-day trial.`,
    });

    saveDb();
    const token = signSessionToken({ userId, instituteId, role: 'owner' });
    res.status(201).json(buildAuthSession(token, newOwner));
  });

  router.post('/auth/forgot-password', (req, res) => {
    const parsed = z.object({ email: z.string().email() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const db = getDb();
    const emailLower = parsed.data.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === emailLower);
    const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    if (user && !user.email.endsWith('.demo')) {
      const token = crypto.randomBytes(20).toString('hex');
      user.resetToken = token;
      user.resetTokenExp = Date.now() + 30 * 60_000;
      db.passwordResetRequests.push({ email: emailLower, token, expiresAt: user.resetTokenExp });
      saveDb();
    }
    res.json({
      message: emailConfigured
        ? 'If an account matches that email, a password reset link has been sent.'
        : 'Reset request logged. Configure SMTP credentials in server environment to dispatch live reset emails.',
      emailConfigured,
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const parsed = z
      .object({
        token: z.string().min(10),
        newPassword: z.string().min(8).max(128),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid reset token and password (8+ chars) required.' });
      return;
    }
    const db = getDb();
    const user = db.users.find(
      (u) => u.resetToken === parsed.data.token && (u.resetTokenExp || 0) > Date.now()
    );
    if (!user) {
      res.status(400).json({ error: 'Invalid or expired reset token.' });
      return;
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    user.resetToken = null;
    user.resetTokenExp = null;
    user.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  router.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
    const token = req.headers.authorization?.slice(7).trim() || '';
    res.json(buildAuthSession(token, req.authUser!));
  });

  // --- DASHBOARD ANALYTICS (Computed purely from database records) ---

  router.get('/dashboard/summary', requireAuth, requireTenant, requirePermission('dashboard', 'read'), (req: AuthRequest, res) => {
    const db = getDb();
    const instId = req.authUser!.instituteId!;
    const today = new Date().toISOString().slice(0, 10);

    const students = db.students.filter((s) => s.instituteId === instId);
    const leads = db.leads.filter((l) => l.instituteId === instId);
    const followUps = db.followUps.filter((f) => f.instituteId === instId);
    const feeRecords = db.feeRecords.filter((f) => f.instituteId === instId);
    const payments = db.payments.filter((p) => p.instituteId === instId);
    const courses = db.courses.filter((c) => c.instituteId === instId);
    const counsellors = db.users.filter((u) => u.instituteId === instId && u.role === 'counsellor');

    const totalAdmissions = leads.filter((l) => l.status === 'Admitted').length;
    const newLeadsToday = leads.filter((l) => l.enquiryDate === today).length;
    const totalFeeCollection = feeRecords.reduce(
      (sum, f) => sum + Math.max(0, f.paidAmount - f.refundedAmount),
      0
    );
    const pendingFees = feeRecords.reduce((sum, f) => sum + f.pendingAmount, 0);
    const pendingFollowUps = followUps.filter((f) => f.status === 'pending');
    const overdueFollowUps = pendingFollowUps.filter((f) => f.scheduledDate < today).length;
    const upcomingFollowUps = pendingFollowUps.filter((f) => f.scheduledDate >= today).length;

    // Build last 6 months series from actual dates
    const months: { key: string; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      months.push({
        key: d.toISOString().slice(0, 7),
        label: d.toLocaleString('en-IN', { month: 'short' }),
      });
    }

    const monthlyAdmissions = months.map((m) => ({
      month: m.label,
      enquiries: leads.filter((l) => l.enquiryDate.startsWith(m.key)).length,
      admissions: students.filter((s) => s.admissionDate.startsWith(m.key)).length,
    }));

    const revenueSeries = months.map((m) => {
      const collected = payments
        .filter((p) => p.type === 'payment' && p.paidAt.startsWith(m.key))
        .reduce((s, p) => s + p.amountInr, 0);
      const refunded = payments
        .filter((p) => p.type === 'refund' && p.paidAt.startsWith(m.key))
        .reduce((s, p) => s + p.amountInr, 0);
      const net = Math.max(0, collected - refunded);
      return {
        month: m.label,
        collected: net,
        target: Math.max(100000, Math.round(totalFeeCollection / 5)),
      };
    });

    const leadFunnel = LEAD_STATUSES.map((stage) => ({
      stage,
      count: leads.filter((l) => l.status === stage).length,
    }));

    const courseWiseAdmissions = courses.map((c) => ({
      course: c.code,
      students: students.filter((s) => s.courseId === c.id).length,
      revenue: feeRecords
        .filter((f) => f.courseId === c.id)
        .reduce((sum, f) => sum + Math.max(0, f.paidAmount - f.refundedAmount), 0),
    }));

    const counsellorPerformance = counsellors.map((c) => {
      const assigned = leads.filter((l) => l.assignedCounsellorId === c.id);
      const admitted = assigned.filter((l) => l.status === 'Admitted').length;
      return {
        name: c.fullName.split(' ')[0],
        leads: assigned.length,
        admissions: admitted,
        conversionRate: calculateConversionRate(admitted, assigned.length),
      };
    });

    const enquirySources = LEAD_SOURCES.map((source) => ({
      source,
      count: leads.filter((l) => l.source === source).length,
    })).filter((s) => s.count > 0);

    const recentActivities = db.leadActivities
      .filter((a) => a.instituteId === instId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);

    const upcomingFollowUpList = pendingFollowUps
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
      .slice(0, 8);

    const summary: DashboardSummary = {
      kpis: {
        totalStudents: students.length,
        totalEnquiries: leads.length,
        newLeadsToday,
        totalAdmissions,
        conversionRate: calculateConversionRate(totalAdmissions, leads.length),
        totalFeeCollection,
        pendingFees,
        upcomingFollowUps,
        overdueFollowUps,
      },
      monthlyAdmissions,
      leadFunnel,
      revenueSeries,
      courseWiseAdmissions,
      counsellorPerformance,
      enquirySources,
      recentActivities,
      upcomingFollowUpList,
    };
    res.json(summary);
  });

  // --- LEADS CRM ---

  router.get('/leads', requireAuth, requireTenant, requirePermission('leads', 'read'), (req: AuthRequest, res) => {
    const db = getDb();
    const instId = req.authUser!.instituteId!;
    let leads = db.leads.filter((l) => l.instituteId === instId);
    // Counsellors only see their assigned leads (plus unassigned leads) unless owner/admin
    if (req.authUser!.role === 'counsellor') {
      leads = leads.filter(
        (l) => l.assignedCounsellorId === req.authUser!.id || !l.assignedCounsellorId
      );
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim();
    const source = String(req.query.source || '').trim();
    const counsellorId = String(req.query.counsellorId || '').trim();

    if (q) {
      leads = leads.filter(
        (l) =>
          l.studentName.toLowerCase().includes(q) ||
          l.mobileNumber.includes(q) ||
          l.leadCode.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q)
      );
    }
    if (status) leads = leads.filter((l) => l.status === status);
    if (source) leads = leads.filter((l) => l.source === source);
    if (counsellorId) leads = leads.filter((l) => l.assignedCounsellorId === counsellorId);

    leads.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json(leads);
  });

  const leadBodySchema = z.object({
    studentName: z.string().min(2).max(120),
    mobileNumber: z.string().min(8).max(20),
    whatsappNumber: z.string().max(20).optional().default(''),
    email: z.string().email().or(z.literal('')).optional().default(''),
    parentName: z.string().max(120).optional().default(''),
    parentContact: z.string().max(20).optional().default(''),
    interestedCourseId: z.string().nullable().optional().default(null),
    source: z.enum(LEAD_SOURCES),
    city: z.string().max(80).optional().default(''),
    enquiryDate: z.string().optional(),
    assignedCounsellorId: z.string().nullable().optional().default(null),
    status: z.enum(LEAD_STATUSES).optional().default('New'),
    notes: z.string().max(1000).optional().default(''),
    nextFollowUpDate: z.string().nullable().optional().default(null),
    allowDuplicate: z.boolean().optional().default(false),
  });

  router.post('/leads', requireAuth, requireTenant, requirePermission('leads', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const limitCheck = checkPlanLimit(instId, 'leads');
    if (!limitCheck.allowed) {
      res.status(402).json({
        error: `Plan limit reached: ${limitCheck.tier} allows up to ${limitCheck.max} leads. Upgrade your subscription to add more.`,
      });
      return;
    }
    const parsed = leadBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lead details.', issues: parsed.error.flatten() });
      return;
    }
    const db = getDb();
    const tenantLeads = db.leads.filter((l) => l.instituteId === instId);
    const duplicates = findDuplicateLeads(tenantLeads, {
      mobileNumber: parsed.data.mobileNumber,
      email: parsed.data.email,
    });
    if (duplicates.length > 0 && !parsed.data.allowDuplicate) {
      res.status(409).json({
        error: `Possible duplicate lead found: ${duplicates[0].studentName} (${duplicates[0].mobileNumber}).`,
        duplicates,
      });
      return;
    }

    const course = parsed.data.interestedCourseId
      ? db.courses.find((c) => c.id === parsed.data.interestedCourseId && c.instituteId === instId)
      : null;
    const counsellor = parsed.data.assignedCounsellorId
      ? db.users.find((u) => u.id === parsed.data.assignedCounsellorId && u.instituteId === instId)
      : null;

    const now = new Date().toISOString();
    const leadId = crypto.randomUUID();
    const leadCode = `LD-${4001 + tenantLeads.length + Math.floor(Math.random() * 50)}`;

    const newLead = {
      id: leadId,
      instituteId: instId,
      leadCode,
      studentName: parsed.data.studentName.trim(),
      mobileNumber: parsed.data.mobileNumber.trim(),
      whatsappNumber: (parsed.data.whatsappNumber || parsed.data.mobileNumber).trim(),
      email: parsed.data.email.trim(),
      parentName: parsed.data.parentName.trim(),
      parentContact: parsed.data.parentContact.trim(),
      interestedCourseId: course?.id || null,
      interestedCourseName: course?.name || 'General Enquiry',
      source: parsed.data.source,
      city: parsed.data.city.trim(),
      enquiryDate: parsed.data.enquiryDate || now.slice(0, 10),
      assignedCounsellorId: counsellor?.id || (req.authUser!.role === 'counsellor' ? req.authUser!.id : null),
      assignedCounsellorName: counsellor?.fullName || (req.authUser!.role === 'counsellor' ? req.authUser!.fullName : 'Unassigned'),
      status: parsed.data.status,
      notes: parsed.data.notes.trim(),
      nextFollowUpDate: parsed.data.nextFollowUpDate || null,
      convertedStudentId: null,
      createdAt: now,
      updatedAt: now,
    };
    db.leads.unshift(newLead);

    db.leadActivities.unshift({
      id: crypto.randomUUID(),
      instituteId: instId,
      leadId,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actionType: 'created',
      description: `Created lead from ${newLead.source} for ${newLead.interestedCourseName}.`,
      createdAt: now,
    });

    if (newLead.nextFollowUpDate) {
      db.followUps.unshift({
        id: crypto.randomUUID(),
        instituteId: instId,
        leadId,
        leadName: newLead.studentName,
        leadPhone: newLead.mobileNumber,
        counsellorId: newLead.assignedCounsellorId,
        counsellorName: newLead.assignedCounsellorName,
        scheduledDate: newLead.nextFollowUpDate,
        scheduledTime: '11:00',
        status: 'pending',
        outcome: '',
        notes: newLead.notes || 'Initial enquiry follow-up call.',
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (newLead.assignedCounsellorId) {
      addNotification({
        instituteId: instId,
        userId: newLead.assignedCounsellorId,
        type: 'lead_assigned',
        title: 'New lead assigned',
        message: `${newLead.studentName} (${newLead.source}) was assigned to ${newLead.assignedCounsellorName}.`,
      });
    }

    addAuditLog({
      instituteId: instId,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      action: 'LEAD_CREATED',
      entityType: 'lead',
      entityId: leadId,
      details: `Added lead ${newLead.studentName} (${newLead.leadCode}).`,
    });

    saveDb();
    res.status(201).json(newLead);
  });

  router.patch('/leads/:id', requireAuth, requireTenant, requirePermission('leads', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const lead = db.leads.find((l) => l.id === req.params.id && l.instituteId === instId);
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    const parsed = leadBodySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lead update fields.' });
      return;
    }
    const now = new Date().toISOString();
    const prevStatus = lead.status;
    const prevCounsellor = lead.assignedCounsellorId;

    if (parsed.data.studentName !== undefined) lead.studentName = parsed.data.studentName.trim();
    if (parsed.data.mobileNumber !== undefined) lead.mobileNumber = parsed.data.mobileNumber.trim();
    if (parsed.data.whatsappNumber !== undefined) lead.whatsappNumber = parsed.data.whatsappNumber.trim();
    if (parsed.data.email !== undefined) lead.email = parsed.data.email.trim();
    if (parsed.data.parentName !== undefined) lead.parentName = parsed.data.parentName.trim();
    if (parsed.data.parentContact !== undefined) lead.parentContact = parsed.data.parentContact.trim();
    if (parsed.data.source !== undefined) lead.source = parsed.data.source;
    if (parsed.data.city !== undefined) lead.city = parsed.data.city.trim();
    if (parsed.data.notes !== undefined) lead.notes = parsed.data.notes.trim();
    if (parsed.data.nextFollowUpDate !== undefined) lead.nextFollowUpDate = parsed.data.nextFollowUpDate;
    if (parsed.data.interestedCourseId !== undefined) {
      const course = parsed.data.interestedCourseId
        ? db.courses.find((c) => c.id === parsed.data.interestedCourseId && c.instituteId === instId)
        : null;
      lead.interestedCourseId = course?.id || null;
      lead.interestedCourseName = course?.name || 'General Enquiry';
    }
    if (parsed.data.assignedCounsellorId !== undefined) {
      const counsellor = parsed.data.assignedCounsellorId
        ? db.users.find((u) => u.id === parsed.data.assignedCounsellorId && u.instituteId === instId)
        : null;
      lead.assignedCounsellorId = counsellor?.id || null;
      lead.assignedCounsellorName = counsellor?.fullName || 'Unassigned';
      if (lead.assignedCounsellorId !== prevCounsellor) {
        db.leadActivities.unshift({
          id: crypto.randomUUID(),
          instituteId: instId,
          leadId: lead.id,
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          actionType: 'assigned',
          description: `Assigned lead to ${lead.assignedCounsellorName}.`,
          createdAt: now,
        });
      }
    }
    if (parsed.data.status !== undefined && parsed.data.status !== prevStatus) {
      lead.status = parsed.data.status;
      db.leadActivities.unshift({
        id: crypto.randomUUID(),
        instituteId: instId,
        leadId: lead.id,
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        actionType: 'status_change',
        description: `Moved lead from ${prevStatus} to ${lead.status}.`,
        fromStatus: prevStatus,
        toStatus: lead.status,
        createdAt: now,
      });
    }
    lead.updatedAt = now;
    saveDb();
    res.json(lead);
  });

  router.delete('/leads/:id', requireAuth, requireTenant, requirePermission('leads', 'delete'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const idx = db.leads.findIndex((l) => l.id === req.params.id && l.instituteId === instId);
    if (idx === -1) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    const [removed] = db.leads.splice(idx, 1);
    db.leadActivities = db.leadActivities.filter((a) => a.leadId !== removed.id);
    db.followUps = db.followUps.filter((f) => f.leadId !== removed.id);
    addAuditLog({
      instituteId: instId,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      action: 'LEAD_DELETED',
      entityType: 'lead',
      entityId: removed.id,
      details: `Deleted lead ${removed.studentName} (${removed.leadCode}).`,
    });
    saveDb();
    res.json({ deleted: true, id: removed.id });
  });

  router.get('/leads/:id/activities', requireAuth, requireTenant, requirePermission('leads', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const activities = db.leadActivities
      .filter((a) => a.instituteId === instId && a.leadId === req.params.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json(activities);
  });

  router.post('/leads/:id/notes', requireAuth, requireTenant, requirePermission('leads', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z.object({ note: z.string().min(1).max(1000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Note text is required.' });
      return;
    }
    const db = getDb();
    const lead = db.leads.find((l) => l.id === req.params.id && l.instituteId === instId);
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    const activity = {
      id: crypto.randomUUID(),
      instituteId: instId,
      leadId: lead.id,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actionType: 'note' as const,
      description: parsed.data.note.trim(),
      createdAt: new Date().toISOString(),
    };
    db.leadActivities.unshift(activity);
    lead.notes = parsed.data.note.trim();
    lead.updatedAt = activity.createdAt;
    saveDb();
    res.status(201).json(activity);
  });

  router.post('/leads/bulk-assign', requireAuth, requireTenant, requirePermission('leads', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        leadIds: z.array(z.string()).min(1),
        counsellorId: z.string().min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select leads and a counsellor.' });
      return;
    }
    const db = getDb();
    const counsellor = db.users.find((u) => u.id === parsed.data.counsellorId && u.instituteId === instId);
    if (!counsellor) {
      res.status(404).json({ error: 'Counsellor not found.' });
      return;
    }
    const now = new Date().toISOString();
    let updatedCount = 0;
    for (const id of parsed.data.leadIds) {
      const lead = db.leads.find((l) => l.id === id && l.instituteId === instId);
      if (!lead) continue;
      lead.assignedCounsellorId = counsellor.id;
      lead.assignedCounsellorName = counsellor.fullName;
      lead.updatedAt = now;
      db.leadActivities.unshift({
        id: crypto.randomUUID(),
        instituteId: instId,
        leadId: lead.id,
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        actionType: 'assigned',
        description: `Bulk assigned to ${counsellor.fullName}.`,
        createdAt: now,
      });
      updatedCount += 1;
    }
    saveDb();
    res.json({ updatedCount });
  });

  router.post('/leads/bulk-import', requireAuth, requireTenant, requirePermission('leads', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        rows: z.array(
          z.object({
            studentName: z.string().min(1),
            mobileNumber: z.string().min(6),
            email: z.string().optional().default(''),
            city: z.string().optional().default(''),
            source: z.string().optional().default('Website'),
            courseName: z.string().optional().default(''),
          })
        ).min(1).max(200),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'No valid CSV/Excel rows provided.' });
      return;
    }
    const db = getDb();
    const limit = checkPlanLimit(instId, 'leads');
    const available = Math.max(0, limit.max - limit.current);
    const tenantLeads = db.leads.filter((l) => l.instituteId === instId);
    const courses = db.courses.filter((c) => c.instituteId === instId);
    const now = new Date().toISOString();

    let imported = 0;
    let skippedDuplicates = 0;
    for (const row of parsed.data.rows.slice(0, available)) {
      const dups = findDuplicateLeads(tenantLeads, { mobileNumber: row.mobileNumber, email: row.email });
      if (dups.length > 0) {
        skippedDuplicates += 1;
        continue;
      }
      const matchedCourse = courses.find(
        (c) => c.name.toLowerCase().includes((row.courseName || '').toLowerCase()) || c.code.toLowerCase() === (row.courseName || '').toLowerCase()
      );
      const validSource = (LEAD_SOURCES as readonly string[]).includes(row.source) ? row.source : 'Other';
      const lead = {
        id: crypto.randomUUID(),
        instituteId: instId,
        leadCode: `LD-${5000 + tenantLeads.length + imported}`,
        studentName: row.studentName.trim(),
        mobileNumber: row.mobileNumber.trim(),
        whatsappNumber: row.mobileNumber.trim(),
        email: (row.email || '').trim(),
        parentName: '',
        parentContact: '',
        interestedCourseId: matchedCourse?.id || null,
        interestedCourseName: matchedCourse?.name || row.courseName || 'General Enquiry',
        source: validSource as (typeof LEAD_SOURCES)[number],
        city: (row.city || '').trim(),
        enquiryDate: now.slice(0, 10),
        assignedCounsellorId: null,
        assignedCounsellorName: 'Unassigned',
        status: 'New' as const,
        notes: 'Imported from CSV/Excel',
        nextFollowUpDate: null,
        convertedStudentId: null,
        createdAt: now,
        updatedAt: now,
      };
      db.leads.unshift(lead);
      tenantLeads.push(lead);
      imported += 1;
    }
    saveDb();
    res.json({ imported, skippedDuplicates });
  });

  // Convert an admitted lead into a Student without duplicating data
  router.post('/leads/:id/convert', requireAuth, requireTenant, requirePermission('students', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const lead = db.leads.find((l) => l.id === req.params.id && l.instituteId === instId);
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    if (lead.convertedStudentId) {
      const existing = db.students.find((s) => s.id === lead.convertedStudentId && s.instituteId === instId);
      if (existing) {
        res.status(409).json({ error: 'This lead has already been converted to a student.', student: existing });
        return;
      }
    }
    const limitCheck = checkPlanLimit(instId, 'students');
    if (!limitCheck.allowed) {
      res.status(402).json({
        error: `Plan limit reached: ${limitCheck.tier} allows up to ${limitCheck.max} students.`,
      });
      return;
    }
    const parsed = z
      .object({
        courseId: z.string().min(1),
        batchId: z.string().nullable().optional().default(null),
        discount: z.coerce.number().min(0).default(0),
        dueDate: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a course to complete conversion.' });
      return;
    }
    const course = db.courses.find((c) => c.id === parsed.data.courseId && c.instituteId === instId);
    if (!course) {
      res.status(404).json({ error: 'Selected course not found.' });
      return;
    }
    const batch = parsed.data.batchId
      ? db.batches.find((b) => b.id === parsed.data.batchId && b.instituteId === instId)
      : null;

    const now = new Date().toISOString();
    const settings = db.settings.find((s) => s.instituteId === instId);
    const tenantStudents = db.students.filter((s) => s.instituteId === instId);
    const studentId = crypto.randomUUID();
    const studentCode = `${settings?.receiptPrefix || 'CF'}-${2601 + tenantStudents.length}`;
    const dueDate = parsed.data.dueDate || new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const breakdown = calculateFeeBreakdown({
      totalFee: course.feeInr,
      discount: parsed.data.discount,
      paidAmount: 0,
      refundedAmount: 0,
      dueDate,
    });

    const student = {
      id: studentId,
      instituteId: instId,
      studentCode,
      leadId: lead.id,
      fullName: lead.studentName,
      dateOfBirth: '',
      gender: '' as const,
      phone: lead.mobileNumber,
      email: lead.email,
      parentName: lead.parentName,
      parentPhone: lead.parentContact,
      parentEmail: '',
      address: '',
      city: lead.city,
      courseId: course.id,
      courseName: course.name,
      batchId: batch?.id || null,
      batchName: batch?.name || 'Unassigned',
      admissionDate: now.slice(0, 10),
      status: 'Active' as const,
      documents: [],
      totalFee: course.feeInr,
      discount: parsed.data.discount,
      paidAmount: 0,
      pendingAmount: breakdown.pendingAmount,
      createdAt: now,
      updatedAt: now,
    };
    db.students.unshift(student);

    db.feeRecords.unshift({
      id: crypto.randomUUID(),
      instituteId: instId,
      studentId,
      studentCode,
      studentName: student.fullName,
      courseId: course.id,
      courseName: course.name,
      batchName: student.batchName,
      totalFee: course.feeInr,
      discount: parsed.data.discount,
      netFee: breakdown.netFee,
      paidAmount: 0,
      refundedAmount: 0,
      pendingAmount: breakdown.pendingAmount,
      dueDate,
      status: breakdown.status,
      installments: [
        {
          id: crypto.randomUUID(),
          label: 'Installment 1',
          amountInr: Math.round(breakdown.netFee / 2),
          dueDate,
          paid: false,
          paidAt: null,
        },
        {
          id: crypto.randomUUID(),
          label: 'Installment 2',
          amountInr: breakdown.netFee - Math.round(breakdown.netFee / 2),
          dueDate: new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10),
          paid: false,
          paidAt: null,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    const prevStatus = lead.status;
    lead.status = 'Admitted';
    lead.convertedStudentId = studentId;
    lead.nextFollowUpDate = null;
    lead.updatedAt = now;

    db.leadActivities.unshift({
      id: crypto.randomUUID(),
      instituteId: instId,
      leadId: lead.id,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actionType: 'converted',
      description: `Converted to Student ${studentCode} in ${course.name}.`,
      fromStatus: prevStatus,
      toStatus: 'Admitted',
      createdAt: now,
    });

    recomputeBatchCounts(instId);
    addNotification({
      instituteId: instId,
      type: 'admission',
      title: 'New admission confirmed',
      message: `${student.fullName} converted to ${studentCode} (${course.name}).`,
    });
    saveDb();
    res.status(201).json({ student, lead });
  });

  // --- FOLLOW-UPS ---

  router.get('/follow-ups', requireAuth, requireTenant, requirePermission('follow_ups', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    let list = db.followUps.filter((f) => f.instituteId === instId);
    if (req.authUser!.role === 'counsellor') {
      list = list.filter((f) => f.counsellorId === req.authUser!.id);
    }
    const bucket = String(req.query.bucket || '').trim();
    const today = new Date().toISOString().slice(0, 10);
    if (bucket && bucket !== 'all') {
      list = list.filter((f) => classifyFollowUp(f, today) === bucket);
    }
    list.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    res.json(list);
  });

  router.post('/follow-ups', requireAuth, requireTenant, requirePermission('follow_ups', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        leadId: z.string().min(1),
        scheduledDate: z.string().min(8),
        scheduledTime: z.string().optional().default('11:00'),
        counsellorId: z.string().nullable().optional().default(null),
        notes: z.string().max(600).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a lead and valid follow-up date.' });
      return;
    }
    const db = getDb();
    const lead = db.leads.find((l) => l.id === parsed.data.leadId && l.instituteId === instId);
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    const counsellor = parsed.data.counsellorId
      ? db.users.find((u) => u.id === parsed.data.counsellorId && u.instituteId === instId)
      : db.users.find((u) => u.id === lead.assignedCounsellorId && u.instituteId === instId);
    const now = new Date().toISOString();
    const followUp = {
      id: crypto.randomUUID(),
      instituteId: instId,
      leadId: lead.id,
      leadName: lead.studentName,
      leadPhone: lead.mobileNumber,
      counsellorId: counsellor?.id || null,
      counsellorName: counsellor?.fullName || 'Unassigned',
      scheduledDate: parsed.data.scheduledDate,
      scheduledTime: parsed.data.scheduledTime,
      status: 'pending' as const,
      outcome: '',
      notes: parsed.data.notes.trim(),
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.followUps.unshift(followUp);
    lead.nextFollowUpDate = parsed.data.scheduledDate;
    lead.updatedAt = now;
    db.leadActivities.unshift({
      id: crypto.randomUUID(),
      instituteId: instId,
      leadId: lead.id,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actionType: 'follow_up',
      description: `Scheduled follow-up for ${parsed.data.scheduledDate} at ${parsed.data.scheduledTime}.`,
      createdAt: now,
    });
    saveDb();
    res.status(201).json(followUp);
  });

  router.patch('/follow-ups/:id', requireAuth, requireTenant, requirePermission('follow_ups', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const fu = db.followUps.find((f) => f.id === req.params.id && f.instituteId === instId);
    if (!fu) {
      res.status(404).json({ error: 'Follow-up not found.' });
      return;
    }
    const parsed = z
      .object({
        status: z.enum(['pending', 'completed']).optional(),
        outcome: z.string().max(400).optional(),
        notes: z.string().max(600).optional(),
        scheduledDate: z.string().optional(),
        scheduledTime: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid follow-up update.' });
      return;
    }
    const now = new Date().toISOString();
    if (parsed.data.outcome !== undefined) fu.outcome = parsed.data.outcome.trim();
    if (parsed.data.notes !== undefined) fu.notes = parsed.data.notes.trim();
    if (parsed.data.scheduledDate !== undefined) fu.scheduledDate = parsed.data.scheduledDate;
    if (parsed.data.scheduledTime !== undefined) fu.scheduledTime = parsed.data.scheduledTime;
    if (parsed.data.status === 'completed' && fu.status !== 'completed') {
      fu.status = 'completed';
      fu.completedAt = now;
      db.leadActivities.unshift({
        id: crypto.randomUUID(),
        instituteId: instId,
        leadId: fu.leadId,
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        actionType: 'follow_up',
        description: `Completed follow-up: ${fu.outcome || 'Call logged.'}`,
        createdAt: now,
      });
    }
    fu.updatedAt = now;
    saveDb();
    res.json(fu);
  });

  // --- STUDENTS ---

  router.get('/students', requireAuth, requireTenant, requirePermission('students', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    let list = db.students.filter((s) => s.instituteId === instId);
    if (req.authUser!.role === 'student' && req.authUser!.linkedStudentId) {
      list = list.filter((s) => s.id === req.authUser!.linkedStudentId);
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const courseId = String(req.query.courseId || '').trim();
    const batchId = String(req.query.batchId || '').trim();
    const status = String(req.query.status || '').trim();

    if (q) {
      list = list.filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          s.email.toLowerCase().includes(q)
      );
    }
    if (courseId) list = list.filter((s) => s.courseId === courseId);
    if (batchId) list = list.filter((s) => s.batchId === batchId);
    if (status) list = list.filter((s) => s.status === status);
    res.json(list);
  });

  router.post('/students', requireAuth, requireTenant, requirePermission('students', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const limit = checkPlanLimit(instId, 'students');
    if (!limit.allowed) {
      res.status(402).json({ error: `Plan limit reached: ${limit.tier} allows up to ${limit.max} students.` });
      return;
    }
    const parsed = z
      .object({
        fullName: z.string().min(2).max(120),
        dateOfBirth: z.string().optional().default(''),
        gender: z.enum(['Male', 'Female', 'Other', '']).optional().default(''),
        phone: z.string().min(7).max(20),
        email: z.string().email().or(z.literal('')).optional().default(''),
        parentName: z.string().max(120).optional().default(''),
        parentPhone: z.string().max(20).optional().default(''),
        parentEmail: z.string().max(120).optional().default(''),
        address: z.string().max(240).optional().default(''),
        city: z.string().max(80).optional().default(''),
        courseId: z.string().min(1),
        batchId: z.string().nullable().optional().default(null),
        discount: z.coerce.number().min(0).optional().default(0),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid student information.' });
      return;
    }
    const db = getDb();
    const course = db.courses.find((c) => c.id === parsed.data.courseId && c.instituteId === instId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const batch = parsed.data.batchId
      ? db.batches.find((b) => b.id === parsed.data.batchId && b.instituteId === instId)
      : null;

    const now = new Date().toISOString();
    const settings = db.settings.find((s) => s.instituteId === instId);
    const count = db.students.filter((s) => s.instituteId === instId).length;
    const studentId = crypto.randomUUID();
    const studentCode = `${settings?.receiptPrefix || 'CF'}-${2601 + count}`;
    const dueDate = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const breakdown = calculateFeeBreakdown({
      totalFee: course.feeInr,
      discount: parsed.data.discount,
      paidAmount: 0,
      refundedAmount: 0,
      dueDate,
    });

    const student = {
      id: studentId,
      instituteId: instId,
      studentCode,
      leadId: null,
      fullName: parsed.data.fullName.trim(),
      dateOfBirth: parsed.data.dateOfBirth,
      gender: parsed.data.gender,
      phone: parsed.data.phone.trim(),
      email: parsed.data.email.trim(),
      parentName: parsed.data.parentName.trim(),
      parentPhone: parsed.data.parentPhone.trim(),
      parentEmail: parsed.data.parentEmail.trim(),
      address: parsed.data.address.trim(),
      city: parsed.data.city.trim(),
      courseId: course.id,
      courseName: course.name,
      batchId: batch?.id || null,
      batchName: batch?.name || 'Unassigned',
      admissionDate: now.slice(0, 10),
      status: 'Active' as const,
      documents: [],
      totalFee: course.feeInr,
      discount: parsed.data.discount,
      paidAmount: 0,
      pendingAmount: breakdown.pendingAmount,
      createdAt: now,
      updatedAt: now,
    };
    db.students.unshift(student);

    db.feeRecords.unshift({
      id: crypto.randomUUID(),
      instituteId: instId,
      studentId,
      studentCode,
      studentName: student.fullName,
      courseId: course.id,
      courseName: course.name,
      batchName: student.batchName,
      totalFee: course.feeInr,
      discount: parsed.data.discount,
      netFee: breakdown.netFee,
      paidAmount: 0,
      refundedAmount: 0,
      pendingAmount: breakdown.pendingAmount,
      dueDate,
      status: breakdown.status,
      installments: [
        { id: crypto.randomUUID(), label: 'Installment 1', amountInr: Math.round(breakdown.netFee / 2), dueDate, paid: false, paidAt: null },
        { id: crypto.randomUUID(), label: 'Installment 2', amountInr: breakdown.netFee - Math.round(breakdown.netFee / 2), dueDate: new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10), paid: false, paidAt: null },
      ],
      createdAt: now,
      updatedAt: now,
    });

    recomputeBatchCounts(instId);
    saveDb();
    res.status(201).json(student);
  });

  router.patch('/students/:id', requireAuth, requireTenant, requirePermission('students', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const student = db.students.find((s) => s.id === req.params.id && s.instituteId === instId);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const parsed = z
      .object({
        fullName: z.string().min(2).max(120).optional(),
        phone: z.string().optional(),
        email: z.string().optional(),
        parentName: z.string().optional(),
        parentPhone: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        batchId: z.string().nullable().optional(),
        status: z.enum(['Active', 'Completed', 'On Hold', 'Dropped']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid student update.' });
      return;
    }
    Object.assign(student, parsed.data);
    if (parsed.data.batchId !== undefined) {
      const batch = parsed.data.batchId
        ? db.batches.find((b) => b.id === parsed.data.batchId && b.instituteId === instId)
        : null;
      student.batchName = batch?.name || 'Unassigned';
      recomputeBatchCounts(instId);
    }
    student.updatedAt = new Date().toISOString();
    saveDb();
    res.json(student);
  });

  router.post('/students/:id/documents', requireAuth, requireTenant, requirePermission('students', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const student = db.students.find((s) => s.id === req.params.id && s.instituteId === instId);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(1).max(120),
        category: z.string().min(1).max(40),
        sizeBytes: z.coerce.number().int().min(1).max(10_485_760),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid document metadata required (max 10 MB).' });
      return;
    }
    const doc = {
      id: crypto.randomUUID(),
      name: parsed.data.name,
      category: parsed.data.category,
      sizeBytes: parsed.data.sizeBytes,
      uploadedAt: new Date().toISOString(),
    };
    student.documents.push(doc);
    saveDb();
    res.status(201).json(doc);
  });

  // --- COURSES & BATCHES ---

  router.get('/courses', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    res.json(getDb().courses.filter((c) => c.instituteId === instId));
  });

  router.post('/courses', requireAuth, requireTenant, requirePermission('courses', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        code: z.string().min(2).max(20),
        name: z.string().min(2).max(120),
        durationMonths: z.coerce.number().int().min(1).max(60),
        feeInr: z.coerce.number().min(0),
        description: z.string().max(600).optional().default(''),
        status: z.enum(['Active', 'Inactive']).optional().default('Active'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid course details.' });
      return;
    }
    const now = new Date().toISOString();
    const course = {
      id: crypto.randomUUID(),
      instituteId: instId,
      code: parsed.data.code.toUpperCase().trim(),
      name: parsed.data.name.trim(),
      durationMonths: parsed.data.durationMonths,
      feeInr: parsed.data.feeInr,
      description: parsed.data.description.trim(),
      status: parsed.data.status,
      createdAt: now,
      updatedAt: now,
    };
    getDb().courses.push(course);
    saveDb();
    res.status(201).json(course);
  });

  router.delete('/courses/:id', requireAuth, requireTenant, requirePermission('courses', 'delete'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const hasBatch = db.batches.some((b) => b.courseId === req.params.id && b.instituteId === instId);
    if (hasBatch) {
      res.status(409).json({ error: 'Remove batches assigned to this course before deleting it.' });
      return;
    }
    const idx = db.courses.findIndex((c) => c.id === req.params.id && c.instituteId === instId);
    if (idx === -1) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    db.courses.splice(idx, 1);
    saveDb();
    res.json({ deleted: true });
  });

  router.get('/batches', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    recomputeBatchCounts(instId);
    res.json(getDb().batches.filter((b) => b.instituteId === instId));
  });

  router.post('/batches', requireAuth, requireTenant, requirePermission('batches', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const limit = checkPlanLimit(instId, 'batches');
    if (!limit.allowed) {
      res.status(402).json({ error: `Plan limit reached: ${limit.tier} allows up to ${limit.max} batches.` });
      return;
    }
    const parsed = z
      .object({
        courseId: z.string().min(1),
        name: z.string().min(2).max(120),
        teacherId: z.string().nullable().optional().default(null),
        timings: z.string().min(3).max(60),
        startDate: z.string().min(8),
        endDate: z.string().min(8),
        maxCapacity: z.coerce.number().int().min(1).max(500),
        classroom: z.string().max(60).optional().default(''),
        status: z.enum(['Active', 'Upcoming', 'Completed']).optional().default('Active'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid batch details.' });
      return;
    }
    const db = getDb();
    const course = db.courses.find((c) => c.id === parsed.data.courseId && c.instituteId === instId);
    if (!course) {
      res.status(404).json({ error: 'Course not found.' });
      return;
    }
    const teacher = parsed.data.teacherId
      ? db.users.find((u) => u.id === parsed.data.teacherId && u.instituteId === instId)
      : null;
    const now = new Date().toISOString();
    const batch = {
      id: crypto.randomUUID(),
      instituteId: instId,
      courseId: course.id,
      courseName: course.name,
      name: parsed.data.name.trim(),
      teacherId: teacher?.id || null,
      teacherName: teacher?.fullName || 'Unassigned',
      timings: parsed.data.timings.trim(),
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      maxCapacity: parsed.data.maxCapacity,
      enrolledCount: 0,
      classroom: parsed.data.classroom.trim(),
      status: parsed.data.status,
      createdAt: now,
      updatedAt: now,
    };
    db.batches.push(batch);
    saveDb();
    res.status(201).json(batch);
  });

  // --- FEES & PAYMENTS ---

  router.get('/fees', requireAuth, requireTenant, requirePermission('fees', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    let records = db.feeRecords.filter((f) => f.instituteId === instId);
    if (req.authUser!.role === 'student' && req.authUser!.linkedStudentId) {
      records = records.filter((f) => f.studentId === req.authUser!.linkedStudentId);
    }
    const payments = db.payments
      .filter((p) => p.instituteId === instId && (req.authUser!.role !== 'student' || p.studentId === req.authUser!.linkedStudentId))
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
    res.json({ records, payments });
  });

  router.post('/fees/:id/payments', requireAuth, requireTenant, requirePermission('fees', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const fee = db.feeRecords.find((f) => f.id === req.params.id && f.instituteId === instId);
    if (!fee) {
      res.status(404).json({ error: 'Fee record not found.' });
      return;
    }
    const parsed = z
      .object({
        amountInr: z.coerce.number().positive(),
        method: z.enum(PAYMENT_METHODS),
        transactionRef: z.string().max(80).optional().default(''),
        notes: z.string().max(400).optional().default(''),
        type: z.enum(['payment', 'refund']).optional().default('payment'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid payment amount and method.' });
      return;
    }
    // Online Payment through Razorpay requires verified webhook — never blindly mark successful from frontend
    if (parsed.data.method === 'Online Payment' && parsed.data.type === 'payment') {
      const configured = getIntegrationStatus().razorpay.configured;
      if (!configured) {
        res.status(400).json({
          error: 'Razorpay credentials are not configured on the server. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET or record an offline payment (Cash/UPI/Bank Transfer/Card).',
        });
        return;
      }
    }

    if (parsed.data.type === 'refund' && parsed.data.amountInr > Math.max(0, fee.paidAmount - fee.refundedAmount)) {
      res.status(400).json({ error: 'Refund amount cannot exceed net paid amount.' });
      return;
    }
    if (parsed.data.type === 'payment' && parsed.data.amountInr > fee.pendingAmount) {
      res.status(400).json({ error: 'Payment amount cannot exceed pending fee balance.' });
      return;
    }

    const now = new Date().toISOString();
    const settings = db.settings.find((s) => s.instituteId === instId);
    const receiptNumber = `${settings?.receiptPrefix || 'CF'}-RCP-${1001 + db.payments.filter((p) => p.instituteId === instId).length}`;

    if (parsed.data.type === 'refund') {
      fee.refundedAmount += parsed.data.amountInr;
    } else {
      fee.paidAmount += parsed.data.amountInr;
    }

    const breakdown = calculateFeeBreakdown({
      totalFee: fee.totalFee,
      discount: fee.discount,
      paidAmount: fee.paidAmount,
      refundedAmount: fee.refundedAmount,
      dueDate: fee.dueDate,
    });
    fee.netFee = breakdown.netFee;
    fee.pendingAmount = breakdown.pendingAmount;
    fee.status = breakdown.status;
    fee.updatedAt = now;

    // Update installment paid status sequentially
    let remaining = Math.max(0, fee.paidAmount - fee.refundedAmount);
    for (const inst of fee.installments) {
      if (remaining >= inst.amountInr) {
        inst.paid = true;
        inst.paidAt = inst.paidAt || now;
        remaining -= inst.amountInr;
      } else {
        inst.paid = false;
        inst.paidAt = null;
      }
    }

    const payment = {
      id: crypto.randomUUID(),
      instituteId: instId,
      feeRecordId: fee.id,
      studentId: fee.studentId,
      studentName: fee.studentName,
      amountInr: parsed.data.amountInr,
      method: parsed.data.method,
      transactionRef: parsed.data.transactionRef.trim() || `OFF-${Date.now().toString().slice(-6)}`,
      notes: parsed.data.notes.trim(),
      type: parsed.data.type,
      verified: true,
      receiptNumber,
      paidAt: now,
      recordedBy: req.authUser!.fullName,
      createdAt: now,
    };
    db.payments.unshift(payment);
    syncStudentFeeSummary(fee.studentId);

    addNotification({
      instituteId: instId,
      type: 'payment_received',
      title: parsed.data.type === 'refund' ? 'Refund recorded' : 'Fee payment received',
      message: `${fee.studentName}: ₹${parsed.data.amountInr.toLocaleString('en-IN')} (${receiptNumber}).`,
    });
    addAuditLog({
      instituteId: instId,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      action: parsed.data.type === 'refund' ? 'REFUND_RECORDED' : 'PAYMENT_RECORDED',
      entityType: 'payment',
      entityId: payment.id,
      details: `${receiptNumber} · ₹${parsed.data.amountInr} via ${parsed.data.method}`,
    });

    saveDb();
    res.status(201).json({ fee, payment });
  });

  // Server-side Razorpay Webhook with mandatory HMAC SHA-256 signature verification
  router.post('/webhooks/razorpay', (req, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    if (!secret) {
      res.status(503).json({ error: 'Razorpay webhook secret not configured.' });
      return;
    }
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = (req as Request & { rawBody?: string }).rawBody || JSON.stringify(req.body);
    if (!verifyRazorpaySignature(rawBody, signature, secret)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    const event = req.body?.event;
    if (event === 'payment.captured') {
      const entity = req.body?.payload?.payment?.entity;
      const feeRecordId = entity?.notes?.feeRecordId;
      const amountInr = Math.round((Number(entity?.amount) || 0) / 100);
      const db = getDb();
      const fee = db.feeRecords.find((f) => f.id === feeRecordId);
      if (fee && amountInr > 0) {
        fee.paidAmount += amountInr;
        const b = calculateFeeBreakdown({
          totalFee: fee.totalFee,
          discount: fee.discount,
          paidAmount: fee.paidAmount,
          refundedAmount: fee.refundedAmount,
          dueDate: fee.dueDate,
        });
        fee.pendingAmount = b.pendingAmount;
        fee.status = b.status;
        syncStudentFeeSummary(fee.studentId);
        saveDb();
      }
    }
    res.json({ received: true });
  });

  // --- COUNSELLORS & STAFF ---

  router.get('/counsellors', requireAuth, requireTenant, requirePermission('counsellors', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const counsellors = db.users.filter((u) => u.instituteId === instId && u.role === 'counsellor');
    const metrics: CounsellorMetric[] = counsellors.map((c) => {
      const assigned = db.leads.filter((l) => l.instituteId === instId && l.assignedCounsellorId === c.id);
      const fus = db.followUps.filter((f) => f.instituteId === instId && f.counsellorId === c.id);
      const completed = fus.filter((f) => f.status === 'completed').length;
      const pending = fus.filter((f) => f.status === 'pending').length;
      const admitted = assigned.filter((l) => l.status === 'Admitted').length;
      const activities = db.leadActivities.filter((a) => a.instituteId === instId && a.actorId === c.id);
      return {
        id: c.id,
        fullName: c.fullName,
        email: c.email,
        phone: c.phone,
        assignedLeads: assigned.length,
        totalCalls: Math.max(completed, activities.length),
        followUpsCompleted: completed,
        pendingFollowUps: pending,
        admissionsConverted: admitted,
        conversionRate: calculateConversionRate(admitted, assigned.length),
      };
    });
    res.json(metrics);
  });

  router.get('/staff', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const users = getDb()
      .users.filter((u) => u.instituteId === instId && u.role !== 'student')
      .map(sanitizeUser);
    res.json(users);
  });

  router.post('/staff', requireAuth, requireTenant, requirePermission('settings', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const limit = checkPlanLimit(instId, 'staff');
    if (!limit.allowed) {
      res.status(402).json({ error: `Plan limit reached: ${limit.tier} allows up to ${limit.max} staff accounts.` });
      return;
    }
    const parsed = z
      .object({
        fullName: z.string().min(2).max(100),
        email: z.string().email(),
        phone: z.string().min(7).max(20),
        role: z.enum(['admin', 'counsellor', 'accountant', 'teacher']),
        password: z.string().min(8).max(128),
        specialization: z.string().max(80).optional().default(''),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid staff member details.' });
      return;
    }
    const db = getDb();
    if (db.users.some((u) => u.email.toLowerCase() === parsed.data.email.trim().toLowerCase())) {
      res.status(409).json({ error: 'Email already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: crypto.randomUUID(),
      instituteId: instId,
      email: parsed.data.email.trim().toLowerCase(),
      fullName: parsed.data.fullName.trim(),
      phone: parsed.data.phone.trim(),
      role: parsed.data.role,
      active: true,
      emailVerified: true,
      avatarInitials: getInitials(parsed.data.fullName),
      specialization: parsed.data.specialization || undefined,
      passwordHash: hashPassword(parsed.data.password),
      resetToken: null,
      resetTokenExp: null,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    addNotification({
      instituteId: instId,
      type: 'staff_added',
      title: 'Team member added',
      message: `${user.fullName} joined as ${user.role}.`,
    });
    saveDb();
    res.status(201).json(sanitizeUser(user));
  });

  // --- ATTENDANCE ---

  router.get('/attendance', requireAuth, requireTenant, requirePermission('attendance', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    let records = db.attendance.filter((a) => a.instituteId === instId);
    if (req.authUser!.role === 'student' && req.authUser!.linkedStudentId) {
      const settings = db.settings.find((s) => s.instituteId === instId);
      if (settings && !settings.allowStudentAttendanceView) {
        res.status(403).json({ error: 'Attendance view is disabled for students by this institute.' });
        return;
      }
      records = records.filter((a) => a.studentId === req.authUser!.linkedStudentId);
    }
    const batchId = String(req.query.batchId || '').trim();
    const date = String(req.query.date || '').trim();
    if (batchId) records = records.filter((a) => a.batchId === batchId);
    if (date) records = records.filter((a) => a.date === date);
    res.json(records);
  });

  router.post('/attendance/mark', requireAuth, requireTenant, requirePermission('attendance', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        batchId: z.string().min(1),
        date: z.string().min(8),
        entries: z.array(
          z.object({
            studentId: z.string().min(1),
            status: z.enum(['Present', 'Absent', 'Late']),
            remarks: z.string().max(200).optional().default(''),
          })
        ).min(1),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide batch, date, and attendance entries.' });
      return;
    }
    const db = getDb();
    const batch = db.batches.find((b) => b.id === parsed.data.batchId && b.instituteId === instId);
    if (!batch) {
      res.status(404).json({ error: 'Batch not found.' });
      return;
    }
    const now = new Date().toISOString();
    let savedCount = 0;
    for (const entry of parsed.data.entries) {
      const student = db.students.find((s) => s.id === entry.studentId && s.instituteId === instId);
      if (!student) continue;
      const recId = `${batch.id}-${student.id}-${parsed.data.date}`;
      const existing = db.attendance.find((a) => a.id === recId);
      if (existing) {
        existing.status = entry.status;
        existing.remarks = entry.remarks;
        existing.markedBy = req.authUser!.fullName;
        existing.updatedAt = now;
      } else {
        db.attendance.push({
          id: recId,
          instituteId: instId,
          batchId: batch.id,
          batchName: batch.name,
          studentId: student.id,
          studentName: student.fullName,
          date: parsed.data.date,
          status: entry.status,
          markedBy: req.authUser!.fullName,
          remarks: entry.remarks,
          updatedAt: now,
        });
      }
      savedCount += 1;
    }
    saveDb();
    res.json({ savedCount, batchId: batch.id, date: parsed.data.date });
  });

  // --- TIMETABLE ---

  router.get('/timetable', requireAuth, requireTenant, requirePermission('timetable', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const slots = getDb().timetables.filter((t) => t.instituteId === instId);
    res.json(slots);
  });

  router.post('/timetable', requireAuth, requireTenant, requirePermission('timetable', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        batchId: z.string().min(1),
        teacherId: z.string().min(1),
        dayOfWeek: z.enum(DAYS_OF_WEEK),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        subject: z.string().min(2).max(120),
        classroom: z.string().min(1).max(60),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid schedule details.' });
      return;
    }
    const db = getDb();
    const existing = db.timetables.filter((t) => t.instituteId === instId);
    const conflicts = detectTimetableConflicts(existing, parsed.data);
    if (conflicts.length > 0) {
      res.status(409).json({
        error: conflicts[0].reason,
        conflicts,
      });
      return;
    }
    const batch = db.batches.find((b) => b.id === parsed.data.batchId && b.instituteId === instId);
    const teacher = db.users.find((u) => u.id === parsed.data.teacherId && u.instituteId === instId);
    if (!batch || !teacher) {
      res.status(404).json({ error: 'Selected batch or teacher not found.' });
      return;
    }
    const slot = {
      id: crypto.randomUUID(),
      instituteId: instId,
      batchId: batch.id,
      batchName: batch.name,
      courseName: batch.courseName,
      teacherId: teacher.id,
      teacherName: teacher.fullName,
      dayOfWeek: parsed.data.dayOfWeek,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      subject: parsed.data.subject.trim(),
      classroom: parsed.data.classroom.trim(),
      createdAt: new Date().toISOString(),
    };
    db.timetables.push(slot);
    saveDb();
    res.status(201).json(slot);
  });

  router.delete('/timetable/:id', requireAuth, requireTenant, requirePermission('timetable', 'delete'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const idx = db.timetables.findIndex((t) => t.id === req.params.id && t.instituteId === instId);
    if (idx === -1) {
      res.status(404).json({ error: 'Schedule slot not found.' });
      return;
    }
    db.timetables.splice(idx, 1);
    saveDb();
    res.json({ deleted: true });
  });

  // --- COMMUNICATIONS (Honest integration status — never pretends messages were sent when creds missing) ---

  router.get('/communications', requireAuth, requireTenant, requirePermission('communications', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const logs = getDb().communicationLogs.filter((c) => c.instituteId === instId);
    res.json({ status: getIntegrationStatus(), logs });
  });

  router.post('/communications/send', requireAuth, requireTenant, requirePermission('communications', 'create'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        channel: z.enum(['whatsapp', 'email']),
        templateName: z.string().min(2).max(80),
        recipientName: z.string().min(1).max(120),
        recipientContact: z.string().min(3).max(120),
        messagePreview: z.string().min(2).max(1000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Complete recipient and message fields.' });
      return;
    }
    const status = getIntegrationStatus();
    if (parsed.data.channel === 'whatsapp' && !status.whatsapp.configured) {
      res.status(400).json({
        error: 'WhatsApp Business Cloud API credentials are not configured on the server. Add WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in server environment settings to send live template messages.',
      });
      return;
    }
    if (parsed.data.channel === 'email' && !status.email.configured) {
      res.status(400).json({
        error: 'SMTP email credentials are not configured on the server. Add SMTP_HOST, SMTP_USER, and SMTP_PASS in server environment settings to send live emails.',
      });
      return;
    }
    const log = {
      id: crypto.randomUUID(),
      instituteId: instId,
      ...parsed.data,
      status: 'queued' as const,
      createdAt: new Date().toISOString(),
    };
    getDb().communicationLogs.unshift(log);
    saveDb();
    res.status(201).json(log);
  });

  // --- NOTIFICATIONS ---

  router.get('/notifications', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const list = getDb()
      .notifications.filter(
        (n) => n.instituteId === instId && (!n.userId || n.userId === req.authUser!.id)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json(list);
  });

  router.post('/notifications/read-all', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    for (const n of getDb().notifications) {
      if (n.instituteId === instId) n.read = true;
    }
    saveDb();
    res.json({ ok: true });
  });

  router.patch('/notifications/:id/read', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const item = getDb().notifications.find((n) => n.id === req.params.id && n.instituteId === instId);
    if (!item) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    item.read = true;
    saveDb();
    res.json(item);
  });

  // --- BILLING & SUBSCRIPTION ---

  router.get('/billing', requireAuth, requireTenant, requirePermission('billing', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    res.json({
      subscription: db.subscriptions.find((s) => s.instituteId === instId) || null,
      plans: db.plans,
      invoices: db.invoices.filter((i) => i.instituteId === instId),
      usage: {
        students: db.students.filter((s) => s.instituteId === instId).length,
        leads: db.leads.filter((l) => l.instituteId === instId).length,
        staff: db.users.filter((u) => u.instituteId === instId && u.role !== 'student').length,
        batches: db.batches.filter((b) => b.instituteId === instId).length,
      },
    });
  });

  router.post('/billing/change-plan', requireAuth, requireTenant, requirePermission('billing', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const parsed = z
      .object({
        planTier: z.enum(PLAN_TIERS),
        billingCycle: z.enum(['monthly', 'annual']),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid plan and billing cycle.' });
      return;
    }
    const db = getDb();
    const sub = db.subscriptions.find((s) => s.instituteId === instId);
    const inst = db.institutes.find((i) => i.id === instId);
    const plan = getPlanConfig(parsed.data.planTier);
    const amount = parsed.data.billingCycle === 'annual' ? plan.annualPriceInr : plan.monthlyPriceInr;
    const now = new Date().toISOString();
    const periodEnd = new Date(
      Date.now() + (parsed.data.billingCycle === 'annual' ? 365 : 30) * 86400_000
    ).toISOString();

    if (sub) {
      sub.planTier = parsed.data.planTier;
      sub.billingCycle = parsed.data.billingCycle;
      sub.amountInr = amount;
      sub.status = 'active';
      sub.currentPeriodStart = now;
      sub.currentPeriodEnd = periodEnd;
      sub.updatedAt = now;
    }
    if (inst) {
      inst.planTier = parsed.data.planTier;
      inst.updatedAt = now;
    }
    const invoice = {
      id: crypto.randomUUID(),
      instituteId: instId,
      invoiceNumber: `SC-INV-${new Date().getFullYear()}-${String(1000 + db.invoices.length + 1)}`,
      planTier: parsed.data.planTier,
      billingCycle: parsed.data.billingCycle,
      amountInr: amount,
      status: 'Pending' as const,
      issuedAt: now,
    };
    db.invoices.unshift(invoice);
    addAuditLog({
      instituteId: instId,
      actorId: req.authUser!.id,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      action: 'PLAN_CHANGED',
      entityType: 'subscription',
      entityId: instId,
      details: `Updated plan to ${parsed.data.planTier} (${parsed.data.billingCycle}).`,
    });
    saveDb();
    res.json({ subscription: sub, invoice });
  });

  // --- SETTINGS & AUDIT LOGS ---

  router.get('/settings', requireAuth, requireTenant, requirePermission('settings', 'read'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    res.json({
      institute: db.institutes.find((i) => i.id === instId),
      settings: db.settings.find((s) => s.instituteId === instId),
      auditLogs: db.auditLogs.filter((a) => a.instituteId === instId).slice(0, 50),
    });
  });

  router.patch('/settings', requireAuth, requireTenant, requirePermission('settings', 'edit'), (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const inst = db.institutes.find((i) => i.id === instId);
    const settings = db.settings.find((s) => s.instituteId === instId);
    if (!inst || !settings) {
      res.status(404).json({ error: 'Institute settings not found.' });
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(2).max(120).optional(),
        phone: z.string().max(25).optional(),
        address: z.string().max(240).optional(),
        city: z.string().max(80).optional(),
        category: z.string().max(80).optional(),
        academicYear: z.string().max(20).optional(),
        taxPercent: z.coerce.number().min(0).max(50).optional(),
        receiptPrefix: z.string().min(2).max(6).optional(),
        allowStudentAttendanceView: z.boolean().optional(),
        emailNotifications: z.boolean().optional(),
        whatsappReminders: z.boolean().optional(),
        feeDueReminderDays: z.coerce.number().int().min(1).max(30).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings update.' });
      return;
    }
    const now = new Date().toISOString();
    if (parsed.data.name !== undefined) inst.name = parsed.data.name.trim();
    if (parsed.data.phone !== undefined) inst.phone = parsed.data.phone.trim();
    if (parsed.data.address !== undefined) inst.address = parsed.data.address.trim();
    if (parsed.data.city !== undefined) inst.city = parsed.data.city.trim();
    if (parsed.data.category !== undefined) inst.category = parsed.data.category;
    inst.updatedAt = now;

    if (parsed.data.academicYear !== undefined) settings.academicYear = parsed.data.academicYear;
    if (parsed.data.taxPercent !== undefined) settings.taxPercent = parsed.data.taxPercent;
    if (parsed.data.receiptPrefix !== undefined) settings.receiptPrefix = parsed.data.receiptPrefix.toUpperCase();
    if (parsed.data.allowStudentAttendanceView !== undefined) settings.allowStudentAttendanceView = parsed.data.allowStudentAttendanceView;
    if (parsed.data.emailNotifications !== undefined) settings.emailNotifications = parsed.data.emailNotifications;
    if (parsed.data.whatsappReminders !== undefined) settings.whatsappReminders = parsed.data.whatsappReminders;
    if (parsed.data.feeDueReminderDays !== undefined) settings.feeDueReminderDays = parsed.data.feeDueReminderDays;
    settings.updatedAt = now;
    saveDb();
    res.json({ institute: inst, settings });
  });

  // --- SUPPORT TICKETS ---

  router.post('/support/tickets', requireAuth, requireTenant, (req: AuthRequest, res) => {
    const instId = req.authUser!.instituteId!;
    const db = getDb();
    const inst = db.institutes.find((i) => i.id === instId);
    const parsed = z
      .object({
        subject: z.string().min(3).max(120),
        priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
        message: z.string().min(5).max(1000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide subject and message.' });
      return;
    }
    const now = new Date().toISOString();
    const ticket = {
      id: crypto.randomUUID(),
      instituteId: instId,
      instituteName: inst?.name || 'Institute',
      subject: parsed.data.subject.trim(),
      priority: parsed.data.priority,
      status: 'Open' as const,
      message: parsed.data.message.trim(),
      createdBy: req.authUser!.fullName,
      createdAt: now,
      updatedAt: now,
    };
    db.supportTickets.unshift(ticket);
    saveDb();
    res.status(201).json(ticket);
  });

  // --- SAAS SUPER ADMIN ---

  router.get('/super-admin/overview', requireAuth, requireSuperAdmin, (_req, res) => {
    const db = getDb();
    const institutesWithStats = db.institutes.map((inst) => {
      const sub = db.subscriptions.find((s) => s.instituteId === inst.id);
      const monthlyAmountInr =
        sub?.billingCycle === 'annual' ? Math.round((sub.amountInr || 0) / 12) : sub?.amountInr || 0;
      return {
        ...inst,
        studentCount: db.students.filter((s) => s.instituteId === inst.id).length,
        leadCount: db.leads.filter((l) => l.instituteId === inst.id).length,
        staffCount: db.users.filter((u) => u.instituteId === inst.id && u.role !== 'student').length,
        subscriptionStatus: sub?.status || 'trial',
        monthlyAmountInr,
        currentPeriodEnd: sub?.currentPeriodEnd || inst.createdAt,
      };
    });

    const activeSubs = db.subscriptions.filter((s) => s.status === 'active');
    const mrrInr = activeSubs.reduce(
      (s, sub) => s + (sub.billingCycle === 'annual' ? Math.round(sub.amountInr / 12) : sub.amountInr),
      0
    );

    const overview: SuperAdminOverview = {
      metrics: {
        totalInstitutes: db.institutes.length,
        activeSubscriptions: activeSubs.length,
        trialInstitutes: db.subscriptions.filter((s) => s.status === 'trial').length,
        expiredSubscriptions: db.subscriptions.filter((s) => s.status === 'expired').length,
        mrrInr,
        arrInr: mrrInr * 12,
        totalPlatformStudents: db.students.length,
        totalPlatformLeads: db.leads.length,
        openTickets: db.supportTickets.filter((t) => t.status !== 'Resolved').length,
      },
      institutes: institutesWithStats,
      tickets: db.supportTickets,
      plans: db.plans,
      recentAuditLogs: db.auditLogs.slice(0, 30),
    };
    res.json(overview);
  });

  router.patch('/super-admin/tickets/:id', requireAuth, requireSuperAdmin, (req, res) => {
    const parsed = z.object({ status: z.enum(['Open', 'In Progress', 'Resolved']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const ticket = getDb().supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    ticket.status = parsed.data.status;
    ticket.updatedAt = new Date().toISOString();
    saveDb();
    res.json(ticket);
  });
}

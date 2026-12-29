import crypto from 'node:crypto';
import type {
  AppNotification,
  AttendanceRecord,
  AuditLog,
  Batch,
  BillingInvoice,
  CommunicationLog,
  Course,
  FeeRecord,
  FollowUp,
  Institute,
  InstituteSettings,
  Lead,
  LeadActivity,
  LeadSource,
  LeadStatus,
  Payment,
  PaymentMethod,
  PlanConfig,
  Student,
  Subscription,
  SupportTicket,
  TimetableSlot,
  UserProfile,
} from '../src/shared/types.ts';
import { calculateFeeBreakdown, DEFAULT_PLANS, getInitials } from '../src/shared/domain.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string | null;
  resetToken: string | null;
  resetTokenExp: number | null;
}

export interface DatabaseSchema {
  plans: PlanConfig[];
  institutes: Institute[];
  settings: InstituteSettings[];
  subscriptions: Subscription[];
  invoices: BillingInvoice[];
  users: StoredUser[];
  courses: Course[];
  batches: Batch[];
  leads: Lead[];
  leadActivities: LeadActivity[];
  followUps: FollowUp[];
  students: Student[];
  feeRecords: FeeRecord[];
  payments: Payment[];
  attendance: AttendanceRecord[];
  timetables: TimetableSlot[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  supportTickets: SupportTicket[];
  communicationLogs: CommunicationLog[];
  passwordResetRequests: { email: string; token: string; expiresAt: number }[];
}

function isoDaysOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoTsDaysOffset(days: number, hour = 10): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

export function createSeedDatabase(): DatabaseSchema {
  const now = new Date().toISOString();
  const apexId = '11111111-1111-4111-8111-111111111101';
  const vanguardId = '22222222-2222-4222-8222-222222222202';
  const shikharId = '33333333-3333-4333-8333-333333333303';

  const institutes: Institute[] = [
    {
      id: apexId,
      name: 'Apex Scholars Academy (Demo)',
      ownerName: 'Rajesh Malhotra',
      email: 'owner@apexscholars.demo',
      phone: '+91 98200 11223',
      address: '204, Knowledge Park Tower, FC Road',
      city: 'Pune',
      logoUrl: null,
      category: 'IIT-JEE & Engineering',
      estimatedStudents: 250,
      planTier: 'Professional',
      isDemo: true,
      createdAt: isoTsDaysOffset(-180),
      updatedAt: now,
    },
    {
      id: vanguardId,
      name: 'Vanguard Medical Prep (Demo)',
      ownerName: 'Dr. Kavita Iyer',
      email: 'kavita@vanguardprep.demo',
      phone: '+91 98450 22334',
      address: '14, MG Road, Indiranagar',
      city: 'Bengaluru',
      logoUrl: null,
      category: 'NEET & Medical',
      estimatedStudents: 120,
      planTier: 'Starter',
      isDemo: true,
      createdAt: isoTsDaysOffset(-45),
      updatedAt: now,
    },
    {
      id: shikharId,
      name: 'Shikhar IAS Forum (Demo)',
      ownerName: 'Sandeep Chaturvedi',
      email: 'sandeep@shikharias.demo',
      phone: '+91 98110 77889',
      address: 'B-12, Rajinder Nagar',
      city: 'New Delhi',
      logoUrl: null,
      category: 'UPSC & Civil Services',
      estimatedStudents: 640,
      planTier: 'Enterprise',
      isDemo: true,
      createdAt: isoTsDaysOffset(-240),
      updatedAt: now,
    },
  ];

  const settings: InstituteSettings[] = institutes.map((inst) => ({
    instituteId: inst.id,
    academicYear: '2026-27',
    currency: 'INR',
    taxPercent: 18,
    receiptPrefix: inst.id === apexId ? 'ASA' : inst.id === vanguardId ? 'VMP' : 'SIF',
    allowStudentAttendanceView: true,
    emailNotifications: true,
    whatsappReminders: inst.planTier !== 'Starter',
    feeDueReminderDays: 3,
    primaryAccent: '#2563EB',
    razorpayEnabled: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    whatsappConfigured: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN),
    emailConfigured: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
    updatedAt: now,
  }));

  const subscriptions: Subscription[] = [
    {
      id: crypto.randomUUID(),
      instituteId: apexId,
      planTier: 'Professional',
      billingCycle: 'annual',
      status: 'active',
      amountInr: 49990,
      trialEndsAt: null,
      currentPeriodStart: isoTsDaysOffset(-90),
      currentPeriodEnd: isoTsDaysOffset(275),
      createdAt: isoTsDaysOffset(-180),
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      instituteId: vanguardId,
      planTier: 'Starter',
      billingCycle: 'monthly',
      status: 'trial',
      amountInr: 1999,
      trialEndsAt: isoTsDaysOffset(10),
      currentPeriodStart: isoTsDaysOffset(-4),
      currentPeriodEnd: isoTsDaysOffset(10),
      createdAt: isoTsDaysOffset(-45),
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      instituteId: shikharId,
      planTier: 'Enterprise',
      billingCycle: 'annual',
      status: 'active',
      amountInr: 99990,
      trialEndsAt: null,
      currentPeriodStart: isoTsDaysOffset(-120),
      currentPeriodEnd: isoTsDaysOffset(245),
      createdAt: isoTsDaysOffset(-240),
      updatedAt: now,
    },
  ];

  const invoices: BillingInvoice[] = [
    {
      id: crypto.randomUUID(),
      instituteId: apexId,
      invoiceNumber: 'SC-INV-2026-0104',
      planTier: 'Professional',
      billingCycle: 'annual',
      amountInr: 49990,
      status: 'Paid',
      issuedAt: isoTsDaysOffset(-90),
    },
    {
      id: crypto.randomUUID(),
      instituteId: apexId,
      invoiceNumber: 'SC-INV-2025-0891',
      planTier: 'Starter',
      billingCycle: 'monthly',
      amountInr: 1999,
      status: 'Paid',
      issuedAt: isoTsDaysOffset(-180),
    },
  ];

  // Demo users use passwordHash: null — accessed exclusively via /api/auth/demo-login when demo mode is enabled
  const users: StoredUser[] = [
    {
      id: 'u-super-admin',
      instituteId: null,
      email: 'superadmin@coachflow.demo',
      fullName: 'Vikram Deshmukh',
      phone: '+91 98200 00001',
      role: 'super_admin',
      active: true,
      emailVerified: true,
      avatarInitials: 'VD',
      passwordHash: null,
      resetToken: null,
      resetTokenExp: null,
      createdAt: isoTsDaysOffset(-300),
      updatedAt: now,
    },
    {
      id: 'u-owner-apex',
      instituteId: apexId,
      email: 'owner@apexscholars.demo',
      fullName: 'Rajesh Malhotra',
      phone: '+91 98200 11223',
      role: 'owner',
      active: true,
      emailVerified: true,
      avatarInitials: 'RM',
      passwordHash: null,
      resetToken: null,
      resetTokenExp: null,
      createdAt: isoTsDaysOffset(-180),
      updatedAt: now,
    },
    {
      id: 'u-admin-apex',
      instituteId: apexId,
      email: 'admin@apexscholars.demo',
      fullName: 'Meera Nair',
      phone: '+91 98200 11224',
      role: 'admin',
      active: true,
      emailVerified: true,
      avatarInitials: 'MN',
      passwordHash: null,
      resetToken: null,
      resetTokenExp: null,
      createdAt: isoTsDaysOffset(-175),
      updatedAt: now,
    },
    {
      id: 'u-accountant-apex',
      instituteId: apexId,
      email: 'accountant@apexscholars.demo',
      fullName: 'Suresh Kulkarni',
      phone: '+91 98200 11225',
      role: 'accountant',
      active: true,
      emailVerified: true,
      avatarInitials: 'SK',
      passwordHash: null,
      resetToken: null,
      resetTokenExp: null,
      createdAt: isoTsDaysOffset(-170),
      updatedAt: now,
    },
  ];

  // 5 Counsellors for Apex Scholars Academy
  const counsellorNames = [
    { id: 'c-1', name: 'Ananya Sharma', phone: '+91 98201 10001' },
    { id: 'c-2', name: 'Rohan Joshi', phone: '+91 98201 10002' },
    { id: 'c-3', name: 'Priyanka Deshpande', phone: '+91 98201 10003' },
    { id: 'c-4', name: 'Karthik Reddy', phone: '+91 98201 10004' },
    { id: 'c-5', name: 'Neha Gupta', phone: '+91 98201 10005' },
  ];
  for (const c of counsellorNames) {
    users.push({
      id: c.id,
      instituteId: apexId,
      email: `${c.name.toLowerCase().replace(/\s+/g, '.')}@apexscholars.demo`,
      fullName: c.name,
      phone: c.phone,
      role: 'counsellor',
      active: true,
      emailVerified: true,
      avatarInitials: getInitials(c.name),
      passwordHash: null,
      resetToken: null,
      resetTokenExp: null,
      createdAt: isoTsDaysOffset(-150),
      updatedAt: now,
    });
  }

  // 3 Teachers for Apex Scholars Academy
  const teacherDefs = [
    { id: 't-1', name: 'Dr. Arvind Mehta', phone: '+91 98202 20001', spec: 'Physics' },
    { id: 't-2', name: 'Prof. Sunita Rao', phone: '+91 98202 20002', spec: 'Chemistry' },
    { id: 't-3', name: 'Amitabh Banerjee', phone: '+91 98202 20003', spec: 'Mathematics' },
  ];
  for (const t of teacherDefs) {
    users.push({
      id: t.id,
      instituteId: apexId,
      email: `${t.name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\./, '')}@apexscholars.demo`,
      fullName: t.name,
      phone: t.phone,
      role: 'teacher',
      active: true,
      emailVerified: true,
      avatarInitials: getInitials(t.name),
      specialization: t.spec,
      passwordHash: null,
      resetToken: null,
      resetTokenExp: null,
      createdAt: isoTsDaysOffset(-160),
      updatedAt: now,
    });
  }

  // 5 Courses for Apex
  const courses: Course[] = [
    {
      id: 'crs-1',
      instituteId: apexId,
      code: 'JEE-2Y',
      name: 'IIT-JEE Two-Year Integrated',
      durationMonths: 24,
      feeInr: 125000,
      description: 'Complete JEE Main & Advanced preparation covering Class 11 & 12 PCM.',
      status: 'Active',
      createdAt: isoTsDaysOffset(-170),
      updatedAt: now,
    },
    {
      id: 'crs-2',
      instituteId: apexId,
      code: 'JEE-DROP',
      name: 'JEE Repeater Intensive',
      durationMonths: 12,
      feeInr: 85000,
      description: 'Fast-track mastery program with weekly full-length CBT mock tests.',
      status: 'Active',
      createdAt: isoTsDaysOffset(-165),
      updatedAt: now,
    },
    {
      id: 'crs-3',
      instituteId: apexId,
      code: 'NEET-2Y',
      name: 'NEET UG Comprehensive',
      durationMonths: 24,
      feeInr: 118000,
      description: 'NCERT-anchored Physics, Chemistry & Biology program for medical aspirants.',
      status: 'Active',
      createdAt: isoTsDaysOffset(-160),
      updatedAt: now,
    },
    {
      id: 'crs-4',
      instituteId: apexId,
      code: 'FND-10',
      name: 'Class 10 Board + Foundation',
      durationMonths: 10,
      feeInr: 42000,
      description: 'Strong conceptual grounding in Science, Maths, and Olympiads.',
      status: 'Active',
      createdAt: isoTsDaysOffset(-155),
      updatedAt: now,
    },
    {
      id: 'crs-5',
      instituteId: apexId,
      code: 'CET-CR',
      name: 'MHT-CET Crash Course',
      durationMonths: 4,
      feeInr: 28000,
      description: 'High-yield revision, PYQ marathons, and speed optimization workshops.',
      status: 'Active',
      createdAt: isoTsDaysOffset(-120),
      updatedAt: now,
    },
  ];

  // 8 Batches for Apex
  const batchDefs = [
    { id: 'bat-1', courseId: 'crs-1', name: 'JEE Pinnacle Morning A', teacherId: 't-1', timings: '08:00 – 11:00', classroom: 'Hall A1', capacity: 40, status: 'Active' as const },
    { id: 'bat-2', courseId: 'crs-1', name: 'JEE Pinnacle Evening B', teacherId: 't-3', timings: '16:30 – 19:30', classroom: 'Hall A2', capacity: 40, status: 'Active' as const },
    { id: 'bat-3', courseId: 'crs-2', name: 'JEE Sankalp Repeaters', teacherId: 't-1', timings: '09:00 – 13:00', classroom: 'Room 201', capacity: 35, status: 'Active' as const },
    { id: 'bat-4', courseId: 'crs-3', name: 'NEET Aarogya Morning', teacherId: 't-2', timings: '08:30 – 11:30', classroom: 'Room 202', capacity: 35, status: 'Active' as const },
    { id: 'bat-5', courseId: 'crs-3', name: 'NEET Aarogya Afternoon', teacherId: 't-2', timings: '14:00 – 17:00', classroom: 'Room 203', capacity: 30, status: 'Active' as const },
    { id: 'bat-6', courseId: 'crs-4', name: 'Foundation X-Alpha', teacherId: 't-3', timings: '17:00 – 19:00', classroom: 'Room 104', capacity: 30, status: 'Active' as const },
    { id: 'bat-7', courseId: 'crs-5', name: 'CET Fast-Track W1', teacherId: 't-1', timings: '11:30 – 13:30', classroom: 'Room 105', capacity: 45, status: 'Upcoming' as const },
    { id: 'bat-8', courseId: 'crs-4', name: 'Foundation X-Beta', teacherId: 't-2', timings: '15:30 – 17:30', classroom: 'Room 106', capacity: 30, status: 'Active' as const },
  ];

  const batches: Batch[] = batchDefs.map((b) => {
    const course = courses.find((c) => c.id === b.courseId)!;
    const teacher = teacherDefs.find((t) => t.id === b.teacherId)!;
    return {
      id: b.id,
      instituteId: apexId,
      courseId: b.courseId,
      courseName: course.name,
      name: b.name,
      teacherId: b.teacherId,
      teacherName: teacher.name,
      timings: b.timings,
      startDate: isoDaysOffset(-120),
      endDate: isoDaysOffset(210),
      maxCapacity: b.capacity,
      enrolledCount: 0,
      classroom: b.classroom,
      status: b.status,
      createdAt: isoTsDaysOffset(-125),
      updatedAt: now,
    };
  });

  // 50 realistic Indian student names
  const firstNames = [
    'Aarav', 'Diya', 'Vihaan', 'Anika', 'Aditya', 'Ishita', 'Rohan', 'Sneha', 'Kabir', 'Meghna',
    'Arjun', 'Tanvi', 'Siddharth', 'Riya', 'Pranav', 'Nandini', 'Karan', 'Shruti', 'Dev', 'Aditi',
    'Manav', 'Pooja', 'Nikhil', 'Kritika', 'Harsh', 'Sakshi', 'Yash', 'Aishwarya', 'Tanmay', 'Kavya',
    'Omkar', 'Pallavi', 'Tejas', 'Bhavna', 'Sagar', 'Divya', 'Akshay', 'Roshni', 'Varun', 'Nisha',
    'Kunal', 'Swati', 'Abhinav', 'Gauri', 'Ritesh', 'Sonal', 'Piyush', 'Isha', 'Deepak', 'Mansi',
  ];
  const lastNames = [
    'Patel', 'Kulkarni', 'Sharma', 'Verma', 'Deshmukh', 'Iyer', 'Nair', 'Singh', 'Joshi', 'Gupta',
    'Reddy', 'Rao', 'More', 'Chavan', 'Bhosale', 'Pawar', 'Sawant', 'Mehta', 'Kapoor', 'Saxena',
  ];
  const cities = ['Pune', 'Mumbai', 'Nashik', 'Nagpur', 'Thane', 'Aurangabad', 'Kolhapur', 'Solapur'];

  const students: Student[] = [];
  const feeRecords: FeeRecord[] = [];
  const payments: Payment[] = [];
  const methods: PaymentMethod[] = ['UPI', 'Bank Transfer', 'Card', 'Cash', 'Online Payment'];

  for (let i = 0; i < 50; i++) {
    const fn = firstNames[i];
    const ln = lastNames[i % lastNames.length];
    const fullName = `${fn} ${ln}`;
    const studentId = `stu-${String(i + 1).padStart(3, '0')}`;
    const batch = batches[i % batches.length];
    const course = courses.find((c) => c.id === batch.courseId)!;
    const discount = i % 5 === 0 ? 5000 : i % 7 === 0 ? 8000 : 0;
    const netFee = course.feeInr - discount;

    // Realistic fee collection distribution
    let paidAmount = 0;
    if (i % 4 === 0) paidAmount = netFee;
    else if (i % 4 === 1) paidAmount = Math.round(netFee * 0.65);
    else if (i % 4 === 2) paidAmount = Math.round(netFee * 0.35);
    else paidAmount = 0;

    const admissionDaysAgo = 150 - Math.floor((i * 145) / 50);
    const dueDaysOffset = i % 6 === 0 && paidAmount < netFee ? -12 : 25 + (i % 4) * 15;
    const dueDate = isoDaysOffset(dueDaysOffset);

    const breakdown = calculateFeeBreakdown({
      totalFee: course.feeInr,
      discount,
      paidAmount,
      refundedAmount: 0,
      dueDate,
    });

    students.push({
      id: studentId,
      instituteId: apexId,
      studentCode: `ASA-${String(2600 + i + 1)}`,
      leadId: null,
      fullName,
      dateOfBirth: `${2007 + (i % 4)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
      gender: i % 2 === 0 ? 'Male' : 'Female',
      phone: `+91 98${String(30000000 + i * 114321).slice(0, 8)}`,
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@student.demo`,
      parentName: `${i % 2 === 0 ? 'Ramesh' : 'Sanjay'} ${ln}`,
      parentPhone: `+91 97${String(40000000 + i * 123456).slice(0, 8)}`,
      parentEmail: `parent.${ln.toLowerCase()}${i}@demo.in`,
      address: `${12 + i}, Shastri Nagar, Sector ${(i % 5) + 1}`,
      city: cities[i % cities.length],
      courseId: course.id,
      courseName: course.name,
      batchId: batch.id,
      batchName: batch.name,
      admissionDate: isoDaysOffset(-admissionDaysAgo),
      status: i === 48 ? 'On Hold' : 'Active',
      documents: i < 10 ? [{ id: crypto.randomUUID(), name: 'Marksheet_10th.pdf', category: 'Academic', sizeBytes: 245000, uploadedAt: isoTsDaysOffset(-admissionDaysAgo) }] : [],
      totalFee: course.feeInr,
      discount,
      paidAmount,
      pendingAmount: breakdown.pendingAmount,
      createdAt: isoTsDaysOffset(-admissionDaysAgo),
      updatedAt: now,
    });

    batch.enrolledCount += 1;

    const feeRecordId = `fee-${String(i + 1).padStart(3, '0')}`;
    const half = Math.round(netFee / 2);
    feeRecords.push({
      id: feeRecordId,
      instituteId: apexId,
      studentId,
      studentCode: `ASA-${String(2600 + i + 1)}`,
      studentName: fullName,
      courseId: course.id,
      courseName: course.name,
      batchName: batch.name,
      totalFee: course.feeInr,
      discount,
      netFee,
      paidAmount,
      refundedAmount: 0,
      pendingAmount: breakdown.pendingAmount,
      dueDate,
      status: breakdown.status,
      installments: [
        { id: crypto.randomUUID(), label: 'Installment 1', amountInr: half, dueDate: isoDaysOffset(-admissionDaysAgo + 7), paid: paidAmount >= half, paidAt: paidAmount >= half ? isoTsDaysOffset(-admissionDaysAgo + 2) : null },
        { id: crypto.randomUUID(), label: 'Installment 2', amountInr: netFee - half, dueDate, paid: paidAmount >= netFee, paidAt: paidAmount >= netFee ? isoTsDaysOffset(-Math.max(5, admissionDaysAgo - 40)) : null },
      ],
      createdAt: isoTsDaysOffset(-admissionDaysAgo),
      updatedAt: now,
    });

    if (paidAmount > 0) {
      payments.push({
        id: `pay-${String(i + 1).padStart(3, '0')}`,
        instituteId: apexId,
        feeRecordId,
        studentId,
        studentName: fullName,
        amountInr: paidAmount,
        method: methods[i % methods.length],
        transactionRef: `TXN${20260000 + i * 37}`,
        notes: 'Tuition installment payment',
        type: 'payment',
        verified: true,
        receiptNumber: `ASA-RCP-${String(1001 + i)}`,
        paidAt: isoTsDaysOffset(-Math.max(2, admissionDaysAgo - 25)),
        recordedBy: 'Suresh Kulkarni',
        createdAt: isoTsDaysOffset(-Math.max(2, admissionDaysAgo - 25)),
      });
    }
  }

  // Add a demo student login linked to first student
  users.push({
    id: 'u-student-apex',
    instituteId: apexId,
    email: 'student@apexscholars.demo',
    fullName: students[0].fullName,
    phone: students[0].phone,
    role: 'student',
    active: true,
    emailVerified: true,
    avatarInitials: getInitials(students[0].fullName),
    linkedStudentId: students[0].id,
    passwordHash: null,
    resetToken: null,
    resetTokenExp: null,
    createdAt: students[0].createdAt,
    updatedAt: now,
  });

  // 30 Leads for Apex Scholars Academy
  const leadFirstNames = [
    'Aryan', 'Rhea', 'Soham', 'Mitali', 'Vedant', 'Sana', 'Lakshya', 'Trisha', 'Reyansh', 'Avni',
    'Dhruv', 'Kajal', 'Rishabh', 'Pallavi', 'Shubham', 'Aparna', 'Mihir', 'Sonali', 'Gaurav', 'Ritika',
    'Tej', 'Nupur', 'Chirag', 'Mahima', 'Pratik', 'Aakanksha', 'Siddhesh', 'Vaishnavi', 'Vivaan', 'Anjali',
  ];
  const sources: LeadSource[] = [
    'Website', 'WhatsApp', 'Instagram', 'Facebook', 'Google Ads', 'Walk-in', 'Phone Call', 'Referral', 'Other',
  ];
  const statuses: LeadStatus[] = [
    'New', 'Contacted', 'Interested', 'Follow-up Required', 'Demo Scheduled', 'Negotiation', 'Admitted', 'Lost',
  ];

  const leads: Lead[] = [];
  const leadActivities: LeadActivity[] = [];
  const followUps: FollowUp[] = [];

  for (let i = 0; i < 30; i++) {
    const fn = leadFirstNames[i];
    const ln = lastNames[(i + 5) % lastNames.length];
    const studentName = `${fn} ${ln}`;
    const leadId = `lead-${String(i + 1).padStart(3, '0')}`;
    const counsellor = counsellorNames[i % counsellorNames.length];
    const course = courses[i % courses.length];
    const status = i < 3 ? 'New' : i < 7 ? 'Contacted' : i < 11 ? 'Interested' : i < 15 ? 'Follow-up Required' : i < 19 ? 'Demo Scheduled' : i < 22 ? 'Negotiation' : i < 27 ? 'Admitted' : 'Lost';
    const daysAgo = i < 4 ? 0 : Math.min(85, i * 3);
    const nextFollowUpDate =
      status === 'Admitted' || status === 'Lost'
        ? null
        : i % 5 === 0
        ? isoDaysOffset(-2)
        : i % 5 === 1
        ? isoDaysOffset(0)
        : isoDaysOffset((i % 6) + 1);

    const mobile = `+91 96${String(50000000 + i * 213456).slice(0, 8)}`;
    leads.push({
      id: leadId,
      instituteId: apexId,
      leadCode: `LD-${String(4001 + i)}`,
      studentName,
      mobileNumber: mobile,
      whatsappNumber: mobile,
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}@lead.demo`,
      parentName: `Mr. Prakash ${ln}`,
      parentContact: `+91 95${String(60000000 + i * 198765).slice(0, 8)}`,
      interestedCourseId: course.id,
      interestedCourseName: course.name,
      source: sources[i % sources.length],
      city: cities[i % cities.length],
      enquiryDate: isoDaysOffset(-daysAgo),
      assignedCounsellorId: counsellor.id,
      assignedCounsellorName: counsellor.name,
      status,
      notes:
        status === 'Demo Scheduled'
          ? 'Parent requested Physics demo lecture before enrolling.'
          : status === 'Negotiation'
          ? 'Asked about sibling scholarship & 3-installment plan.'
          : 'Enquired regarding batch timings and study material.',
      nextFollowUpDate,
      convertedStudentId: status === 'Admitted' ? students[i % 5].id : null,
      createdAt: isoTsDaysOffset(-daysAgo, 10 + (i % 7)),
      updatedAt: now,
    });

    leadActivities.push({
      id: crypto.randomUUID(),
      instituteId: apexId,
      leadId,
      actorId: counsellor.id,
      actorName: counsellor.name,
      actionType: 'created',
      description: `Lead captured from ${sources[i % sources.length]} for ${course.name}.`,
      createdAt: isoTsDaysOffset(-daysAgo, 10),
    });

    if (status !== 'New') {
      leadActivities.push({
        id: crypto.randomUUID(),
        instituteId: apexId,
        leadId,
        actorId: counsellor.id,
        actorName: counsellor.name,
        actionType: 'status_change',
        description: `Moved lead from New to ${status}.`,
        fromStatus: 'New',
        toStatus: status,
        createdAt: isoTsDaysOffset(-Math.max(0, daysAgo - 1), 14),
      });
    }

    if (i < 18) {
      const isCompleted = i >= 12 || status === 'Admitted';
      followUps.push({
        id: `fu-${String(i + 1).padStart(3, '0')}`,
        instituteId: apexId,
        leadId,
        leadName: studentName,
        leadPhone: mobile,
        counsellorId: counsellor.id,
        counsellorName: counsellor.name,
        scheduledDate: isCompleted
          ? isoDaysOffset(-3 - (i % 5))
          : i % 4 === 0
          ? isoDaysOffset(-2)
          : i % 4 === 1
          ? isoDaysOffset(0)
          : isoDaysOffset((i % 5) + 1),
        scheduledTime: `${10 + (i % 7)}:30`,
        status: isCompleted ? 'completed' : 'pending',
        outcome: isCompleted ? 'Spoke with parent; positive interest confirmed' : '',
        notes: isCompleted ? 'Sent brochure and fee structure on WhatsApp.' : 'Confirm demo class attendance.',
        completedAt: isCompleted ? isoTsDaysOffset(-2) : null,
        createdAt: isoTsDaysOffset(-daysAgo),
        updatedAt: now,
      });
    }
  }

  // Daily Attendance records for past 5 school days across first 3 batches
  const attendance: AttendanceRecord[] = [];
  for (let d = 0; d < 5; d++) {
    const dateStr = isoDaysOffset(-d);
    for (const batch of batches.slice(0, 4)) {
      const batchStudents = students.filter((s) => s.batchId === batch.id);
      batchStudents.forEach((st, idx) => {
        const mod = (idx + d) % 10;
        const status = mod === 0 ? 'Absent' : mod === 3 ? 'Late' : 'Present';
        attendance.push({
          id: `${batch.id}-${st.id}-${dateStr}`,
          instituteId: apexId,
          batchId: batch.id,
          batchName: batch.name,
          studentId: st.id,
          studentName: st.fullName,
          date: dateStr,
          status,
          markedBy: batch.teacherName,
          remarks: status === 'Absent' ? 'Parent informed' : '',
          updatedAt: now,
        });
      });
    }
  }

  // Conflict-free weekly timetable for Apex
  const timetables: TimetableSlot[] = [
    { id: 'tt-1', instituteId: apexId, batchId: 'bat-1', batchName: 'JEE Pinnacle Morning A', courseName: 'IIT-JEE Two-Year Integrated', teacherId: 't-1', teacherName: 'Dr. Arvind Mehta', dayOfWeek: 'Monday', startTime: '08:00', endTime: '09:30', subject: 'Physics — Electrostatics', classroom: 'Hall A1', createdAt: now },
    { id: 'tt-2', instituteId: apexId, batchId: 'bat-1', batchName: 'JEE Pinnacle Morning A', courseName: 'IIT-JEE Two-Year Integrated', teacherId: 't-2', teacherName: 'Prof. Sunita Rao', dayOfWeek: 'Monday', startTime: '09:30', endTime: '11:00', subject: 'Organic Chemistry', classroom: 'Hall A1', createdAt: now },
    { id: 'tt-3', instituteId: apexId, batchId: 'bat-3', batchName: 'JEE Sankalp Repeaters', courseName: 'JEE Repeater Intensive', teacherId: 't-3', teacherName: 'Amitabh Banerjee', dayOfWeek: 'Monday', startTime: '09:00', endTime: '11:00', subject: 'Calculus & Vectors', classroom: 'Room 201', createdAt: now },
    { id: 'tt-4', instituteId: apexId, batchId: 'bat-4', batchName: 'NEET Aarogya Morning', courseName: 'NEET UG Comprehensive', teacherId: 't-2', teacherName: 'Prof. Sunita Rao', dayOfWeek: 'Tuesday', startTime: '08:30', endTime: '10:30', subject: 'Biomolecules', classroom: 'Room 202', createdAt: now },
    { id: 'tt-5', instituteId: apexId, batchId: 'bat-1', batchName: 'JEE Pinnacle Morning A', courseName: 'IIT-JEE Two-Year Integrated', teacherId: 't-3', teacherName: 'Amitabh Banerjee', dayOfWeek: 'Tuesday', startTime: '08:00', endTime: '10:00', subject: 'Matrices & Determinants', classroom: 'Hall A1', createdAt: now },
    { id: 'tt-6', instituteId: apexId, batchId: 'bat-2', batchName: 'JEE Pinnacle Evening B', courseName: 'IIT-JEE Two-Year Integrated', teacherId: 't-1', teacherName: 'Dr. Arvind Mehta', dayOfWeek: 'Wednesday', startTime: '16:30', endTime: '18:30', subject: 'Rotational Dynamics', classroom: 'Hall A2', createdAt: now },
    { id: 'tt-7', instituteId: apexId, batchId: 'bat-6', batchName: 'Foundation X-Alpha', courseName: 'Class 10 Board + Foundation', teacherId: 't-3', teacherName: 'Amitabh Banerjee', dayOfWeek: 'Thursday', startTime: '17:00', endTime: '19:00', subject: 'Trigonometry Basics', classroom: 'Room 104', createdAt: now },
    { id: 'tt-8', instituteId: apexId, batchId: 'bat-4', batchName: 'NEET Aarogya Morning', courseName: 'NEET UG Comprehensive', teacherId: 't-1', teacherName: 'Dr. Arvind Mehta', dayOfWeek: 'Friday', startTime: '08:30', endTime: '10:30', subject: 'Ray Optics', classroom: 'Room 202', createdAt: now },
    { id: 'tt-9', instituteId: apexId, batchId: 'bat-5', batchName: 'NEET Aarogya Afternoon', courseName: 'NEET UG Comprehensive', teacherId: 't-2', teacherName: 'Prof. Sunita Rao', dayOfWeek: 'Saturday', startTime: '14:00', endTime: '16:00', subject: 'Mock Test Discussion', classroom: 'Room 203', createdAt: now },
  ];

  // Seed small data for Vanguard so Super Admin has cross-tenant totals
  const vanguardCourse: Course = {
    id: 'vcrs-1',
    instituteId: vanguardId,
    code: 'NEET-FOUND',
    name: 'NEET Medical Foundation',
    durationMonths: 12,
    feeInr: 72000,
    description: 'Medical entrance prep batch.',
    status: 'Active',
    createdAt: isoTsDaysOffset(-40),
    updatedAt: now,
  };
  courses.push(vanguardCourse);

  const notifications: AppNotification[] = [
    { id: crypto.randomUUID(), instituteId: apexId, userId: null, type: 'lead_assigned', title: 'New lead assigned', message: 'Aryan Patel from Website was assigned to Ananya Sharma.', read: false, createdAt: isoTsDaysOffset(0, 9) },
    { id: crypto.randomUUID(), instituteId: apexId, userId: null, type: 'follow_up_overdue', title: 'Overdue follow-ups', message: '3 follow-ups are past their scheduled date and need attention.', read: false, createdAt: isoTsDaysOffset(0, 8) },
    { id: crypto.randomUUID(), instituteId: apexId, userId: null, type: 'payment_received', title: 'Fee payment recorded', message: 'Installment received for Aarav Patel (Receipt ASA-RCP-1001).', read: false, createdAt: isoTsDaysOffset(-1, 16) },
    { id: crypto.randomUUID(), instituteId: apexId, userId: null, type: 'admission', title: 'New student admitted', message: 'Converted lead confirmed into JEE Pinnacle Morning A.', read: true, createdAt: isoTsDaysOffset(-2, 12) },
  ];

  const supportTickets: SupportTicket[] = [
    {
      id: 'tkt-1',
      instituteId: apexId,
      instituteName: 'Apex Scholars Academy (Demo)',
      subject: 'Custom receipt footer branding',
      priority: 'Medium',
      status: 'Open',
      message: 'We would like to include our GSTIN and branch registration text on PDF receipts.',
      createdBy: 'Rajesh Malhotra',
      createdAt: isoTsDaysOffset(-2),
      updatedAt: isoTsDaysOffset(-2),
    },
    {
      id: 'tkt-2',
      instituteId: vanguardId,
      instituteName: 'Vanguard Medical Prep (Demo)',
      subject: 'WhatsApp Cloud API webhook setup',
      priority: 'High',
      status: 'In Progress',
      message: 'Requesting guidance on Meta Business Manager template approval.',
      createdBy: 'Dr. Kavita Iyer',
      createdAt: isoTsDaysOffset(-5),
      updatedAt: isoTsDaysOffset(-1),
    },
  ];

  const auditLogs: AuditLog[] = [
    { id: crypto.randomUUID(), instituteId: apexId, actorId: 'u-owner-apex', actorName: 'Rajesh Malhotra', actorRole: 'owner', action: 'SUBSCRIPTION_ACTIVE', entityType: 'subscription', entityId: apexId, details: 'Professional annual plan active.', createdAt: isoTsDaysOffset(-90) },
    { id: crypto.randomUUID(), instituteId: apexId, actorId: 'u-accountant-apex', actorName: 'Suresh Kulkarni', actorRole: 'accountant', action: 'PAYMENT_RECORDED', entityType: 'payment', entityId: 'pay-001', details: 'Verified fee payment recorded.', createdAt: isoTsDaysOffset(-1) },
    { id: crypto.randomUUID(), instituteId: apexId, actorId: 'c-1', actorName: 'Ananya Sharma', actorRole: 'counsellor', action: 'LEAD_STATUS_UPDATED', entityType: 'lead', entityId: 'lead-015', details: 'Moved lead to Demo Scheduled.', createdAt: isoTsDaysOffset(-1) },
  ];

  const communicationLogs: CommunicationLog[] = [];

  return {
    plans: DEFAULT_PLANS,
    institutes,
    settings,
    subscriptions,
    invoices,
    users,
    courses,
    batches,
    leads,
    leadActivities,
    followUps,
    students,
    feeRecords,
    payments,
    attendance,
    timetables,
    notifications,
    auditLogs,
    supportTickets,
    communicationLogs,
    passwordResetRequests: [],
  };
}

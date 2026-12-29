export type UserRole =
  | 'super_admin'
  | 'owner'
  | 'admin'
  | 'counsellor'
  | 'accountant'
  | 'teacher'
  | 'student';

export type PermissionAction = 'read' | 'create' | 'edit' | 'delete' | 'export';

export type ResourceModule =
  | 'dashboard'
  | 'leads'
  | 'follow_ups'
  | 'students'
  | 'courses'
  | 'batches'
  | 'fees'
  | 'counsellors'
  | 'attendance'
  | 'timetable'
  | 'communications'
  | 'reports'
  | 'notifications'
  | 'billing'
  | 'settings'
  | 'super_admin';

export const LEAD_SOURCES = [
  'Website',
  'WhatsApp',
  'Instagram',
  'Facebook',
  'Google Ads',
  'Walk-in',
  'Phone Call',
  'Referral',
  'Other',
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = [
  'New',
  'Contacted',
  'Interested',
  'Follow-up Required',
  'Demo Scheduled',
  'Negotiation',
  'Admitted',
  'Lost',
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Card',
  'Online Payment',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const PLAN_TIERS = ['Starter', 'Professional', 'Enterprise'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export type BillingCycle = 'monthly' | 'annual';

export type SubscriptionStatus = 'trial' | 'active' | 'past_due' | 'expired' | 'cancelled';

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const INSTITUTE_CATEGORIES = [
  'IIT-JEE & Engineering',
  'NEET & Medical',
  'UPSC & Civil Services',
  'SSC & Banking',
  'CA / CS / Commerce',
  'School Boards (K-12)',
  'Coding & Tech Upskilling',
  'IELTS & Study Abroad',
  'Other',
] as const;

export interface PlanConfig {
  id: string;
  tier: PlanTier;
  monthlyPriceInr: number;
  annualPriceInr: number;
  description: string;
  maxStudents: number;
  maxLeads: number;
  maxStaff: number;
  maxBatches: number;
  whatsappEnabled: boolean;
  razorpayEnabled: boolean;
  customBranding: boolean;
  advancedReports: boolean;
}

export interface Institute {
  id: string;
  name: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  logoUrl: string | null;
  category: string;
  estimatedStudents: number;
  planTier: PlanTier;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InstituteSettings {
  instituteId: string;
  academicYear: string;
  currency: string;
  taxPercent: number;
  receiptPrefix: string;
  allowStudentAttendanceView: boolean;
  emailNotifications: boolean;
  whatsappReminders: boolean;
  feeDueReminderDays: number;
  primaryAccent: string;
  razorpayEnabled: boolean;
  whatsappConfigured: boolean;
  emailConfigured: boolean;
  updatedAt: string;
}

export interface Subscription {
  id: string;
  instituteId: string;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  amountInr: number;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
  updatedAt: string;
}

export interface BillingInvoice {
  id: string;
  instituteId: string;
  invoiceNumber: string;
  planTier: PlanTier;
  billingCycle: BillingCycle;
  amountInr: number;
  status: 'Paid' | 'Pending' | 'Failed';
  issuedAt: string;
}

export interface UserProfile {
  id: string;
  instituteId: string | null; // null only for platform super admin
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  active: boolean;
  emailVerified: boolean;
  avatarInitials: string;
  specialization?: string;
  linkedStudentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  token: string;
  user: UserProfile;
  institute: Institute | null;
  settings: InstituteSettings | null;
  subscription: Subscription | null;
  permissions: Record<ResourceModule, PermissionAction[]>;
}

export interface Lead {
  id: string;
  instituteId: string;
  leadCode: string;
  studentName: string;
  mobileNumber: string;
  whatsappNumber: string;
  email: string;
  parentName: string;
  parentContact: string;
  interestedCourseId: string | null;
  interestedCourseName: string;
  source: LeadSource;
  city: string;
  enquiryDate: string;
  assignedCounsellorId: string | null;
  assignedCounsellorName: string;
  status: LeadStatus;
  notes: string;
  nextFollowUpDate: string | null;
  convertedStudentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadActivity {
  id: string;
  instituteId: string;
  leadId: string;
  actorId: string;
  actorName: string;
  actionType: 'created' | 'status_change' | 'note' | 'assigned' | 'follow_up' | 'converted' | 'edited';
  description: string;
  fromStatus?: LeadStatus;
  toStatus?: LeadStatus;
  createdAt: string;
}

export interface FollowUp {
  id: string;
  instituteId: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  counsellorId: string | null;
  counsellorName: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  status: 'pending' | 'completed';
  outcome: string;
  notes: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentDocument {
  id: string;
  name: string;
  category: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface Student {
  id: string;
  instituteId: string;
  studentCode: string;
  leadId: string | null;
  fullName: string;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  phone: string;
  email: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  address: string;
  city: string;
  courseId: string;
  courseName: string;
  batchId: string | null;
  batchName: string;
  admissionDate: string;
  status: 'Active' | 'Completed' | 'On Hold' | 'Dropped';
  documents: StudentDocument[];
  totalFee: number;
  discount: number;
  paidAmount: number;
  pendingAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  instituteId: string;
  code: string;
  name: string;
  durationMonths: number;
  feeInr: number;
  description: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  id: string;
  instituteId: string;
  courseId: string;
  courseName: string;
  name: string;
  teacherId: string | null;
  teacherName: string;
  timings: string;
  startDate: string;
  endDate: string;
  maxCapacity: number;
  enrolledCount: number;
  classroom: string;
  status: 'Active' | 'Upcoming' | 'Completed';
  createdAt: string;
  updatedAt: string;
}

export interface FeeInstallment {
  id: string;
  label: string;
  amountInr: number;
  dueDate: string;
  paid: boolean;
  paidAt: string | null;
}

export interface FeeRecord {
  id: string;
  instituteId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  courseId: string;
  courseName: string;
  batchName: string;
  totalFee: number;
  discount: number;
  netFee: number;
  paidAmount: number;
  refundedAmount: number;
  pendingAmount: number;
  dueDate: string;
  status: 'Paid' | 'Partial' | 'Pending' | 'Overdue' | 'Refunded';
  installments: FeeInstallment[];
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  instituteId: string;
  feeRecordId: string;
  studentId: string;
  studentName: string;
  amountInr: number;
  method: PaymentMethod;
  transactionRef: string;
  notes: string;
  type: 'payment' | 'refund';
  verified: boolean;
  receiptNumber: string;
  paidAt: string;
  recordedBy: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  instituteId: string;
  batchId: string;
  batchName: string;
  studentId: string;
  studentName: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  markedBy: string;
  remarks: string;
  updatedAt: string;
}

export interface TimetableSlot {
  id: string;
  instituteId: string;
  batchId: string;
  batchName: string;
  courseName: string;
  teacherId: string;
  teacherName: string;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subject: string;
  classroom: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  instituteId: string;
  userId: string | null;
  type:
    | 'lead_assigned'
    | 'follow_up_due'
    | 'follow_up_overdue'
    | 'admission'
    | 'payment_received'
    | 'pending_payment'
    | 'upcoming_class'
    | 'staff_added';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  instituteId: string | null;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  instituteId: string;
  instituteName: string;
  subject: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Open' | 'In Progress' | 'Resolved';
  message: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationLog {
  id: string;
  instituteId: string;
  channel: 'whatsapp' | 'email';
  templateName: string;
  recipientName: string;
  recipientContact: string;
  messagePreview: string;
  status: 'not_configured' | 'queued' | 'sent' | 'failed';
  createdAt: string;
}

export interface CounsellorMetric {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  assignedLeads: number;
  totalCalls: number;
  followUpsCompleted: number;
  pendingFollowUps: number;
  admissionsConverted: number;
  conversionRate: number;
}

export interface DashboardSummary {
  kpis: {
    totalStudents: number;
    totalEnquiries: number;
    newLeadsToday: number;
    totalAdmissions: number;
    conversionRate: number;
    totalFeeCollection: number;
    pendingFees: number;
    upcomingFollowUps: number;
    overdueFollowUps: number;
  };
  monthlyAdmissions: { month: string; enquiries: number; admissions: number }[];
  leadFunnel: { stage: string; count: number }[];
  revenueSeries: { month: string; collected: number; target: number }[];
  courseWiseAdmissions: { course: string; students: number; revenue: number }[];
  counsellorPerformance: { name: string; leads: number; admissions: number; conversionRate: number }[];
  enquirySources: { source: string; count: number }[];
  recentActivities: LeadActivity[];
  upcomingFollowUpList: FollowUp[];
}

export interface SuperAdminOverview {
  metrics: {
    totalInstitutes: number;
    activeSubscriptions: number;
    trialInstitutes: number;
    expiredSubscriptions: number;
    mrrInr: number;
    arrInr: number;
    totalPlatformStudents: number;
    totalPlatformLeads: number;
    openTickets: number;
  };
  institutes: (Institute & {
    studentCount: number;
    leadCount: number;
    staffCount: number;
    subscriptionStatus: SubscriptionStatus;
    monthlyAmountInr: number;
    currentPeriodEnd: string;
  })[];
  tickets: SupportTicket[];
  plans: PlanConfig[];
  recentAuditLogs: AuditLog[];
}

export interface IntegrationStatus {
  razorpay: {
    configured: boolean;
    keyIdSet: boolean;
    webhookSecretSet: boolean;
  };
  whatsapp: {
    configured: boolean;
    phoneNumberIdSet: boolean;
    accessTokenSet: boolean;
  };
  email: {
    configured: boolean;
    smtpHostSet: boolean;
    fromEmail: string;
  };
}

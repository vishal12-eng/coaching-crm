import React, { useEffect, useState, useMemo } from 'react';
import {
  Download,
  Printer,
  FileSpreadsheet,
  MessageSquare,
  Mail,
  Bell,
  CheckCheck,
  AlertTriangle,
  Send,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { exportTableToPdf, exportToCsv, exportToExcel } from '../lib/exporters';
import { formatInr } from '../shared/domain';
import { formatDateTime, formatShortDate } from '../lib/utils';
import type {
  AppNotification,
  AttendanceRecord,
  Batch,
  CommunicationLog,
  CounsellorMetric,
  Course,
  FeeRecord,
  IntegrationStatus,
  Lead,
  Payment,
  Student,
} from '../shared/types';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
} from './ui';

type ReportType =
  | 'leads'
  | 'admissions'
  | 'revenue'
  | 'pending_fees'
  | 'counsellors'
  | 'courses'
  | 'batches'
  | 'attendance'
  | 'sources';

const REPORT_OPTIONS: { id: ReportType; label: string }[] = [
  { id: 'leads', label: 'Lead Report' },
  { id: 'admissions', label: 'Admission Report' },
  { id: 'revenue', label: 'Revenue Report' },
  { id: 'pending_fees', label: 'Pending Fee Report' },
  { id: 'counsellors', label: 'Counsellor Report' },
  { id: 'courses', label: 'Course-wise Report' },
  { id: 'batches', label: 'Batch-wise Report' },
  { id: 'attendance', label: 'Attendance Report' },
  { id: 'sources', label: 'Lead Source Report' },
];

export function ReportsView({
  instituteName,
  onToast,
}: {
  instituteName: string;
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [reportType, setReportType] = useState<ReportType>('leads');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [counsellors, setCounsellors] = useState<CounsellorMetric[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<Lead[]>('/leads').catch(() => []),
      apiRequest<Student[]>('/students').catch(() => []),
      apiRequest<{ records: FeeRecord[]; payments: Payment[] }>('/fees').catch(() => ({ records: [], payments: [] })),
      apiRequest<CounsellorMetric[]>('/counsellors').catch(() => []),
      apiRequest<Course[]>('/courses').catch(() => []),
      apiRequest<Batch[]>('/batches').catch(() => []),
      apiRequest<AttendanceRecord[]>('/attendance').catch(() => []),
    ])
      .then(([l, s, f, co, cr, b, a]) => {
        setLeads(l);
        setStudents(s);
        setFees(f.records);
        setPayments(f.payments);
        setCounsellors(co);
        setCourses(cr);
        setBatches(b);
        setAttendance(a);
      })
      .catch(() => onToast('error', 'Failed to load report datasets.'))
      .finally(() => setLoading(false));
  }, []);

  const inRange = (iso: string) => {
    const d = iso.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const reportData = useMemo((): { headers: string[]; rows: (string | number)[][] } => {
    if (reportType === 'leads') {
      const f = leads.filter((l) => inRange(l.enquiryDate));
      return {
        headers: ['Lead ID', 'Student', 'Mobile', 'Course', 'Source', 'Counsellor', 'Status', 'Date'],
        rows: f.map((l) => [l.leadCode, l.studentName, l.mobileNumber, l.interestedCourseName, l.source, l.assignedCounsellorName, l.status, l.enquiryDate]),
      };
    }
    if (reportType === 'admissions') {
      const f = students.filter((s) => inRange(s.admissionDate));
      return {
        headers: ['Student ID', 'Name', 'Course', 'Batch', 'City', 'Admission Date', 'Status'],
        rows: f.map((s) => [s.studentCode, s.fullName, s.courseName, s.batchName, s.city, s.admissionDate, s.status]),
      };
    }
    if (reportType === 'revenue') {
      const f = payments.filter((p) => inRange(p.paidAt));
      return {
        headers: ['Receipt', 'Student', 'Method', 'Type', 'Amount (INR)', 'Date', 'Recorded By'],
        rows: f.map((p) => [p.receiptNumber, p.studentName, p.method, p.type, p.amountInr, p.paidAt.slice(0, 10), p.recordedBy]),
      };
    }
    if (reportType === 'pending_fees') {
      const f = fees.filter((r) => r.pendingAmount > 0 && inRange(r.dueDate));
      return {
        headers: ['Student ID', 'Student', 'Course', 'Net Fee', 'Paid', 'Pending', 'Due Date', 'Status'],
        rows: f.map((r) => [r.studentCode, r.studentName, r.courseName, r.netFee, r.paidAmount - r.refundedAmount, r.pendingAmount, r.dueDate, r.status]),
      };
    }
    if (reportType === 'counsellors') {
      return {
        headers: ['Counsellor', 'Assigned Leads', 'Follow-ups Done', 'Pending', 'Admissions', 'Conversion %'],
        rows: counsellors.map((c) => [c.fullName, c.assignedLeads, c.followUpsCompleted, c.pendingFollowUps, c.admissionsConverted, `${c.conversionRate}%`]),
      };
    }
    if (reportType === 'courses') {
      return {
        headers: ['Code', 'Course', 'Duration (mo)', 'Fee (INR)', 'Enrolled', 'Collected (INR)'],
        rows: courses.map((c) => [
          c.code,
          c.name,
          c.durationMonths,
          c.feeInr,
          students.filter((s) => s.courseId === c.id).length,
          fees.filter((f) => f.courseId === c.id).reduce((s, r) => s + Math.max(0, r.paidAmount - r.refundedAmount), 0),
        ]),
      };
    }
    if (reportType === 'batches') {
      return {
        headers: ['Batch', 'Course', 'Teacher', 'Timing', 'Room', 'Enrolled', 'Capacity', 'Occupancy'],
        rows: batches.map((b) => [
          b.name, b.courseName, b.teacherName, b.timings, b.classroom, b.enrolledCount, b.maxCapacity,
          `${Math.round((b.enrolledCount / Math.max(1, b.maxCapacity)) * 100)}%`,
        ]),
      };
    }
    if (reportType === 'attendance') {
      const f = attendance.filter((a) => inRange(a.date));
      return {
        headers: ['Date', 'Batch', 'Student', 'Status', 'Marked By'],
        rows: f.slice(0, 120).map((a) => [a.date, a.batchName, a.studentName, a.status, a.markedBy]),
      };
    }
    // Lead Sources
    const map = new Map<string, { total: number; admitted: number }>();
    for (const l of leads.filter((x) => inRange(x.enquiryDate))) {
      const cur = map.get(l.source) || { total: 0, admitted: 0 };
      cur.total += 1;
      if (l.status === 'Admitted') cur.admitted += 1;
      map.set(l.source, cur);
    }
    return {
      headers: ['Enquiry Source', 'Total Leads', 'Admissions', 'Conversion %'],
      rows: Array.from(map.entries()).map(([src, v]) => [
        src, v.total, v.admitted, `${v.total ? Math.round((v.admitted / v.total) * 1000) / 10 : 0}%`,
      ]),
    };
  }, [reportType, leads, students, fees, payments, counsellors, courses, batches, attendance, dateFrom, dateTo]);

  const title = REPORT_OPTIONS.find((r) => r.id === reportType)?.label || 'Report';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics Centre"
        subtitle="Real-time exports in CSV, Excel, PDF, and print formats"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => exportToCsv(`coachflow-${reportType}.csv`, reportData.headers, reportData.rows)}>
              <Download className="w-3.5 h-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportToExcel(`coachflow-${reportType}.xlsx`, title, reportData.headers, reportData.rows)}>
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportTableToPdf(
                  `${instituteName} — ${title}`,
                  `Generated ${formatShortDate(new Date().toISOString())}`,
                  reportData.headers,
                  reportData.rows,
                  `coachflow-${reportType}.pdf`
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()} className="no-print">
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
          </>
        }
      />

      <Card className="p-4 flex flex-wrap items-center gap-3 no-print">
        <Select value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)} className="w-auto min-w-[210px]">
          {REPORT_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>{opt.label}</option>
          ))}
        </Select>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>From</span>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-auto" />
          <span>To</span>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-auto" />
        </div>
        {(dateFrom || dateTo) && (
          <Button variant="ghost" size="sm" onClick={() => { setDateFrom(''); setDateTo(''); }}>
            Clear Dates
          </Button>
        )}
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : reportData.rows.length === 0 ? (
          <EmptyState title="No records match this report" description="Adjust your date range or switch report category." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-3 px-4 font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {typeof cell === 'number' && reportData.headers[cIdx]?.includes('INR')
                          ? formatInr(cell)
                          : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

const WA_TEMPLATES = [
  { id: 'enquiry_ack', name: 'Admission Enquiry Acknowledgement', body: 'Hello {{name}}, thank you for enquiring at {{institute}}. Our counsellor will reach out shortly.' },
  { id: 'follow_up', name: 'Follow-up Reminder', body: 'Hi {{name}}, this is a reminder for your counselling call scheduled today regarding {{course}}.' },
  { id: 'fee_reminder', name: 'Fee Due Reminder', body: 'Dear Parent, tuition fee balance of {{amount}} for {{name}} is due on {{date}}.' },
  { id: 'admission_confirm', name: 'Admission Confirmation', body: 'Welcome to {{institute}}! {{name}} is enrolled in {{batch}}. Student ID: {{code}}.' },
  { id: 'class_reminder', name: 'Upcoming Class Reminder', body: 'Reminder: {{batch}} class begins at {{time}} in {{room}}.' },
];

export function CommunicationsView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [logs, setLogs] = useState<CommunicationLog[]>([]);
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [template, setTemplate] = useState(WA_TEMPLATES[0].id);
  const [recipientName, setRecipientName] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [messagePreview, setMessagePreview] = useState(WA_TEMPLATES[0].body);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiRequest<{ status: IntegrationStatus; logs: CommunicationLog[] }>('/communications')
      .then((res) => {
        setStatus(res.status);
        setLogs(res.logs);
      })
      .catch(() => onToast('error', 'Failed to load communications status.'));
  }, []);

  const configured =
    channel === 'whatsapp' ? Boolean(status?.whatsapp.configured) : Boolean(status?.email.configured);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const log = await apiRequest<CommunicationLog>('/communications/send', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          templateName: template,
          recipientName,
          recipientContact,
          messagePreview,
        }),
      });
      setLogs((prev) => [log, ...prev]);
      onToast('success', 'Message queued for delivery.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Integration not configured.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="WhatsApp & Email Hub"
        subtitle="Approved templates for admissions, fee reminders, and class notifications"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 flex items-start gap-3">
          <MessageSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              WhatsApp Business Cloud API
            </div>
            <p className={status?.whatsapp.configured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
              {status?.whatsapp.configured
                ? 'Configured and ready for approved templates.'
                : 'Setup required: Set WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN on the server.'}
            </p>
          </div>
        </Card>
        <Card className="p-5 flex items-start gap-3">
          <Mail className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Email / SMTP Service
            </div>
            <p className={status?.email.configured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
              {status?.email.configured
                ? `Configured (${status.email.fromEmail}).`
                : 'Setup required: Set SMTP_HOST, SMTP_USER, and SMTP_PASS on the server.'}
            </p>
          </div>
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Compose Template Message
        </h2>
        {!configured && (
          <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Live sending is disabled until server API credentials are added. CoachFlow never simulates fake message delivery.
            </span>
          </div>
        )}
        <form onSubmit={handleSend} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Channel">
              <Select value={channel} onChange={(e) => setChannel(e.target.value as 'whatsapp' | 'email')}>
                <option value="whatsapp">WhatsApp Business Cloud</option>
                <option value="email">Email (SMTP)</option>
              </Select>
            </Field>
            <Field label="Approved Template">
              <Select
                value={template}
                onChange={(e) => {
                  setTemplate(e.target.value);
                  const found = WA_TEMPLATES.find((t) => t.id === e.target.value);
                  if (found) setMessagePreview(found.body);
                }}
              >
                {WA_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Recipient Name" required>
              <Input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} required />
            </Field>
            <Field label={channel === 'whatsapp' ? 'WhatsApp Number' : 'Email Address'} required>
              <Input value={recipientContact} onChange={(e) => setRecipientContact(e.target.value)} required />
            </Field>
          </div>
          <Field label="Template Preview" required>
            <Textarea value={messagePreview} onChange={(e) => setMessagePreview(e.target.value)} required />
          </Field>
          <Button type="submit" disabled={busy || !configured}>
            <Send className="w-4 h-4" />
            {configured ? 'Send Message' : 'Configure Credentials to Send'}
          </Button>
        </form>
      </Card>

      {logs.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Dispatch Log</div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {logs.map((l) => (
              <div key={l.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div>
                  <span className="font-medium">{l.recipientName}</span> · {l.recipientContact} · {l.channel}
                </div>
                <span className="font-mono text-slate-400">{formatDateTime(l.createdAt)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export function NotificationsView({
  onToast,
  onCountChange,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onCountChange: (unread: number) => void;
}) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const list = await apiRequest<AppNotification[]>('/notifications');
      setItems(list);
      onCountChange(list.filter((n) => !n.read).length);
    } catch {
      onToast('error', 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function markAllRead() {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    onCountChange(0);
    onToast('success', 'All notifications marked read.');
  }

  async function markOneRead(id: string) {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      onCountChange(next.filter((n) => !n.read).length);
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notification Centre"
        subtitle="Real-time alerts for leads, follow-ups, admissions, and payments"
        actions={
          items.some((n) => !n.read) && (
            <Button variant="outline" size="sm" onClick={markAllRead}>
              <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
            </Button>
          )
        }
      />
      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={4} />
        ) : items.length === 0 ? (
          <EmptyState title="All caught up" description="No notifications yet." />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((n) => (
              <div
                key={n.id}
                className={`px-5 py-4 flex items-start justify-between gap-4 ${
                  n.read ? '' : 'bg-blue-50/40 dark:bg-blue-950/20'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.read ? 'text-slate-400' : 'text-blue-600'}`} />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{n.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                    <span className="text-[11px] font-mono text-slate-400 mt-1 block">{formatDateTime(n.createdAt)}</span>
                  </div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => markOneRead(n.id)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-medium shrink-0 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

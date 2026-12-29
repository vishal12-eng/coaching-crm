import React, { useEffect, useState } from 'react';
import { Check, Shield, Users, Plus, LifeBuoy } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatInr, ROLE_PERMISSIONS } from '../shared/domain';
import { formatDateTime, formatShortDate } from '../lib/utils';
import type {
  AuditLog,
  BillingInvoice,
  Institute,
  InstituteSettings,
  PlanConfig,
  PlanTier,
  Subscription,
  SuperAdminOverview,
  UserProfile,
} from '../shared/types';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
  statusTextColor,
} from './ui';

export function BillingView({
  onToast,
  canEdit,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  canEdit: boolean;
}) {
  const [data, setData] = useState<{
    subscription: Subscription | null;
    plans: PlanConfig[];
    invoices: BillingInvoice[];
    usage: { students: number; leads: number; staff: number; batches: number };
  } | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('annual');
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    try {
      const res = await apiRequest<{
        subscription: Subscription | null;
        plans: PlanConfig[];
        invoices: BillingInvoice[];
        usage: { students: number; leads: number; staff: number; batches: number };
      }>('/billing');
      setData(res);
      if (res.subscription) setCycle(res.subscription.billingCycle);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load billing.');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function changePlan(tier: PlanTier) {
    setBusy(true);
    try {
      await apiRequest('/billing/change-plan', {
        method: 'POST',
        body: JSON.stringify({ planTier: tier, billingCycle: cycle }),
      });
      await loadAll();
      onToast('success', `Subscription switched to ${tier} (${cycle}).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Plan change failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Card><TableSkeleton rows={5} /></Card>;
  const sub = data.subscription;
  const activePlan = data.plans.find((p) => p.tier === sub?.planTier) || data.plans[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription & Billing"
        subtitle="Plan quotas are enforced server-side across students, leads, staff, and batches"
      />

      {sub && activePlan && (
        <Card className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-500">Current Workspace Plan</div>
            <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {sub.planTier} · <span className={statusTextColor(sub.status)}>{sub.status}</span>
            </div>
            <div className="text-xs text-slate-500 font-mono">
              {formatInr(sub.amountInr)} / {sub.billingCycle} · Period ends {formatShortDate(sub.currentPeriodEnd)}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div><span className="text-slate-500 block">Students</span><span className="font-mono font-semibold">{data.usage.students} / {activePlan.maxStudents}</span></div>
            <div><span className="text-slate-500 block">Leads</span><span className="font-mono font-semibold">{data.usage.leads} / {activePlan.maxLeads}</span></div>
            <div><span className="text-slate-500 block">Staff</span><span className="font-mono font-semibold">{data.usage.staff} / {activePlan.maxStaff}</span></div>
            <div><span className="text-slate-500 block">Batches</span><span className="font-mono font-semibold">{data.usage.batches} / {activePlan.maxBatches}</span></div>
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Available Plans</h2>
        <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          {(['monthly', 'annual'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCycle(c)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize cursor-pointer ${
                cycle === c ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
              }`}
            >
              {c === 'annual' ? 'Annual (Save 17%)' : 'Monthly'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.plans.map((p) => {
          const isCurrent = sub?.planTier === p.tier && sub?.billingCycle === cycle;
          const price = cycle === 'annual' ? p.annualPriceInr : p.monthlyPriceInr;
          return (
            <Card key={p.id} className={`p-5 flex flex-col justify-between gap-5 ${isCurrent ? 'border-blue-600' : ''}`}>
              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{p.tier}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{p.description}</p>
                </div>
                <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatInr(price)}
                  <span className="text-xs font-normal text-slate-500">/{cycle === 'annual' ? 'yr' : 'mo'}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-600" /> {p.maxStudents.toLocaleString('en-IN')} Students</li>
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-600" /> {p.maxLeads.toLocaleString('en-IN')} Leads</li>
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-600" /> {p.maxStaff} Staff &amp; {p.maxBatches} Batches</li>
                  <li className="flex items-center gap-2"><Check className={`w-3.5 h-3.5 ${p.whatsappEnabled ? 'text-emerald-600' : 'text-slate-300'}`} /> WhatsApp Cloud API</li>
                  <li className="flex items-center gap-2"><Check className={`w-3.5 h-3.5 ${p.customBranding ? 'text-emerald-600' : 'text-slate-300'}`} /> Custom Receipt Branding</li>
                </ul>
              </div>
              {canEdit && (
                <Button
                  variant={isCurrent ? 'outline' : 'primary'}
                  disabled={isCurrent || busy}
                  onClick={() => changePlan(p.tier)}
                  className="w-full"
                >
                  {isCurrent ? 'Current Plan' : `Switch to ${p.tier}`}
                </Button>
              )}
            </Card>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Billing History</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                <th className="py-2.5 px-4 font-medium">Invoice</th>
                <th className="py-2.5 px-4 font-medium">Plan</th>
                <th className="py-2.5 px-4 font-medium">Cycle</th>
                <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Issued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.invoices.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-slate-500">No invoices issued yet.</td></tr>
              ) : (
                data.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 px-4 font-mono">{inv.invoiceNumber}</td>
                    <td className="py-2.5 px-4">{inv.planTier}</td>
                    <td className="py-2.5 px-4 capitalize">{inv.billingCycle}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatInr(inv.amountInr)}</td>
                    <td className={`py-2.5 px-4 font-medium ${statusTextColor(inv.status)}`}>{inv.status}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{formatShortDate(inv.issuedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function SettingsView({
  onToast,
  onInstituteUpdated,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  onInstituteUpdated: (inst: Institute, settings: InstituteSettings) => void;
}) {
  const [tab, setTab] = useState<'profile' | 'team' | 'rbac' | 'audit' | 'support'>('profile');
  const [institute, setInstitute] = useState<Institute | null>(null);
  const [settings, setSettings] = useState<InstituteSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [busy, setBusy] = useState(false);

  // Add staff modal
  const [staffOpen, setStaffOpen] = useState(false);
  const [stName, setStName] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stRole, setStRole] = useState<'admin' | 'counsellor' | 'accountant' | 'teacher'>('counsellor');
  const [stPassword, setStPassword] = useState('');

  // Support ticket
  const [tkSubject, setTkSubject] = useState('');
  const [tkPriority, setTkPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [tkMsg, setTkMsg] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<{ institute: Institute; settings: InstituteSettings; auditLogs: AuditLog[] }>('/settings'),
      apiRequest<UserProfile[]>('/staff'),
    ])
      .then(([res, staffList]) => {
        setInstitute(res.institute);
        setSettings(res.settings);
        setAuditLogs(res.auditLogs);
        setStaff(staffList);
      })
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Failed to load settings.'));
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!institute || !settings) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ institute: Institute; settings: InstituteSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: institute.name,
          phone: institute.phone,
          address: institute.address,
          city: institute.city,
          academicYear: settings.academicYear,
          taxPercent: settings.taxPercent,
          receiptPrefix: settings.receiptPrefix,
          allowStudentAttendanceView: settings.allowStudentAttendanceView,
          emailNotifications: settings.emailNotifications,
          whatsappReminders: settings.whatsappReminders,
        }),
      });
      setInstitute(res.institute);
      setSettings(res.settings);
      onInstituteUpdated(res.institute, res.settings);
      onToast('success', 'Institute settings saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await apiRequest<UserProfile>('/staff', {
        method: 'POST',
        body: JSON.stringify({ fullName: stName, email: stEmail, phone: stPhone, role: stRole, password: stPassword }),
      });
      setStaff((prev) => [...prev, user]);
      setStaffOpen(false);
      setStName(''); setStEmail(''); setStPhone(''); setStPassword('');
      onToast('success', `Added ${user.fullName} (${user.role}).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not add team member.');
    } finally {
      setBusy(false);
    }
  }

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject: tkSubject, priority: tkPriority, message: tkMsg }),
      });
      setTkSubject(''); setTkMsg('');
      onToast('success', 'Support request sent to ScaleStack Technologies.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to submit ticket.');
    } finally {
      setBusy(false);
    }
  }

  if (!institute || !settings) return <Card><TableSkeleton rows={5} /></Card>;

  return (
    <div className="space-y-5">
      <PageHeader title="Institute Settings" subtitle="Workspace profile, academic preferences, team access, and audit logs" />

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'profile', label: 'Institute Profile' },
            { id: 'team', label: 'Team Management' },
            { id: 'rbac', label: 'Role Permissions' },
            { id: 'audit', label: 'Audit Logs' },
            { id: 'support', label: 'Support' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === t.id ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-6">
          <form onSubmit={saveProfile} className="space-y-5 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Institute Name" required><Input value={institute.name} onChange={(e) => setInstitute({ ...institute, name: e.target.value })} required /></Field>
              <Field label="Phone"><Input value={institute.phone} onChange={(e) => setInstitute({ ...institute, phone: e.target.value })} /></Field>
              <Field label="City"><Input value={institute.city} onChange={(e) => setInstitute({ ...institute, city: e.target.value })} /></Field>
              <Field label="Academic Year"><Input value={settings.academicYear} onChange={(e) => setSettings({ ...settings, academicYear: e.target.value })} /></Field>
              <Field label="Receipt Prefix"><Input value={settings.receiptPrefix} maxLength={6} onChange={(e) => setSettings({ ...settings, receiptPrefix: e.target.value })} /></Field>
              <Field label="GST / Tax %"><Input type="number" min={0} max={50} value={settings.taxPercent} onChange={(e) => setSettings({ ...settings, taxPercent: Number(e.target.value) })} /></Field>
              <div className="sm:col-span-2"><Field label="Campus Address"><Input value={institute.address} onChange={(e) => setInstitute({ ...institute, address: e.target.value })} /></Field></div>
            </div>
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={settings.allowStudentAttendanceView} onChange={(e) => setSettings({ ...settings, allowStudentAttendanceView: e.target.checked })} />
                <span>Allow students to view their own attendance history</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={settings.emailNotifications} onChange={(e) => setSettings({ ...settings, emailNotifications: e.target.checked })} />
                <span>Enable email notification preferences (requires SMTP configuration)</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={settings.whatsappReminders} onChange={(e) => setSettings({ ...settings, whatsappReminders: e.target.checked })} />
                <span>Enable WhatsApp reminders (requires Business Cloud API credentials)</span>
              </label>
            </div>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save Settings'}</Button>
          </form>
        </Card>
      )}

      {tab === 'team' && (
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4 text-blue-600" /> Staff Accounts ({staff.length})</div>
            <Button size="sm" onClick={() => setStaffOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Staff</Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  <th className="py-3 px-4 font-medium">Name</th>
                  <th className="py-3 px-4 font-medium">Email</th>
                  <th className="py-3 px-4 font-medium">Phone</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {staff.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-medium">{u.fullName}</td>
                    <td className="py-3 px-4 text-slate-500">{u.email}</td>
                    <td className="py-3 px-4 font-mono">{u.phone}</td>
                    <td className="py-3 px-4 capitalize font-medium text-blue-600 dark:text-blue-400">{u.role.replace('_', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'rbac' && (
        <Card className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600" /> Server-Enforced RBAC Matrix
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Module</th>
                  {(['owner', 'admin', 'counsellor', 'accountant', 'teacher', 'student'] as const).map((r) => (
                    <th key={r} className="py-2.5 px-3 font-medium capitalize">{r}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(['leads', 'follow_ups', 'students', 'courses', 'batches', 'fees', 'attendance', 'timetable', 'reports', 'billing', 'settings'] as const).map((mod) => (
                  <tr key={mod}>
                    <td className="py-2.5 px-4 font-medium capitalize">{mod.replace('_', ' ')}</td>
                    {(['owner', 'admin', 'counsellor', 'accountant', 'teacher', 'student'] as const).map((r) => (
                      <td key={r} className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                        {ROLE_PERMISSIONS[r][mod].length ? ROLE_PERMISSIONS[r][mod].join(', ') : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {auditLogs.length === 0 ? (
              <p className="p-6 text-slate-500 text-center">No audit events yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{log.action}</span>
                    <span className="text-slate-500"> · {log.actorName} ({log.actorRole}) · {log.details}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">{formatDateTime(log.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === 'support' && (
        <Card className="p-6 max-w-xl space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <LifeBuoy className="w-4 h-4 text-blue-600" /> Contact ScaleStack Support
          </div>
          <form onSubmit={submitTicket} className="space-y-4">
            <Field label="Subject" required><Input value={tkSubject} onChange={(e) => setTkSubject(e.target.value)} required /></Field>
            <Field label="Priority">
              <Select value={tkPriority} onChange={(e) => setTkPriority(e.target.value as 'Low' | 'Medium' | 'High')}>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </Select>
            </Field>
            <Field label="Message" required><Textarea value={tkMsg} onChange={(e) => setTkMsg(e.target.value)} required /></Field>
            <Button type="submit" disabled={busy}>{busy ? 'Submitting...' : 'Submit Ticket'}</Button>
          </form>
        </Card>
      )}

      <Modal open={staffOpen} onClose={() => setStaffOpen(false)} title="Add Team Member" maxWidth="max-w-md">
        <form onSubmit={addStaff} className="space-y-4">
          <Field label="Full Name" required><Input value={stName} onChange={(e) => setStName(e.target.value)} required /></Field>
          <Field label="Email" required><Input type="email" value={stEmail} onChange={(e) => setStEmail(e.target.value)} required /></Field>
          <Field label="Phone" required><Input value={stPhone} onChange={(e) => setStPhone(e.target.value)} required /></Field>
          <Field label="Role" required>
            <Select value={stRole} onChange={(e) => setStRole(e.target.value as 'admin' | 'counsellor' | 'accountant' | 'teacher')}>
              <option value="counsellor">Counsellor</option>
              <option value="teacher">Teacher</option>
              <option value="accountant">Accountant</option>
              <option value="admin">Institute Admin</option>
            </Select>
          </Field>
          <Field label="Initial Password (min 8 chars)" required><Input type="password" minLength={8} value={stPassword} onChange={(e) => setStPassword(e.target.value)} required /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setStaffOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Adding...' : 'Create Account'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function SuperAdminView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [data, setData] = useState<SuperAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await apiRequest<SuperAdminOverview>('/super-admin/overview');
      setData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Access denied.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function updateTicketStatus(id: string, status: 'Open' | 'In Progress' | 'Resolved') {
    try {
      await apiRequest(`/super-admin/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadOverview();
      onToast('success', `Ticket updated to ${status}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  }

  if (loading) return <Card><TableSkeleton rows={6} /></Card>;
  if (!data) return null;
  const m = data.metrics;

  return (
    <div className="space-y-6">
      <PageHeader
        title="ScaleStack Super Admin Console"
        subtitle="Platform-wide tenant oversight, subscriptions, revenue, and support queue"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4"><div className="text-xs text-slate-500">Registered Institutes</div><div className="text-xl font-semibold font-mono tabular-nums mt-1">{m.totalInstitutes}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Monthly Recurring Revenue</div><div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">{formatInr(m.mrrInr)}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Active / Trial Tenants</div><div className="text-xl font-semibold font-mono tabular-nums mt-1">{m.activeSubscriptions} / {m.trialInstitutes}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Open Support Tickets</div><div className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">{m.openTickets}</div></Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Tenant Institutes</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                <th className="py-3 px-4 font-medium">Institute</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Plan</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Students</th>
                <th className="py-3 px-4 font-medium text-right">Leads</th>
                <th className="py-3 px-4 font-medium text-right">MRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.institutes.map((inst) => (
                <tr key={inst.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{inst.name}</div>
                    <div className="text-[11px] text-slate-500">{inst.ownerName} · {inst.city || inst.email}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{inst.category}</td>
                  <td className="py-3 px-4 font-medium">{inst.planTier}</td>
                  <td className={`py-3 px-4 capitalize font-medium ${statusTextColor(inst.subscriptionStatus)}`}>{inst.subscriptionStatus}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{inst.studentCount}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{inst.leadCount}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatInr(inst.monthlyAmountInr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">Support Requests</div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {data.tickets.map((tk) => (
            <div key={tk.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">{tk.subject}</div>
                <div className="text-slate-500">{tk.instituteName} · {tk.createdBy} · Priority: {tk.priority}</div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{tk.message}</p>
              </div>
              <Select
                value={tk.status}
                onChange={(e) => updateTicketStatus(tk.id, e.target.value as 'Open' | 'In Progress' | 'Resolved')}
                className="w-auto min-w-[130px] min-h-[34px] text-xs"
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </Select>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

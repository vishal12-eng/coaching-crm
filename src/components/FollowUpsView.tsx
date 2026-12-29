import React, { useEffect, useState, useMemo } from 'react';
import { Plus, CheckCircle2, PhoneCall, Calendar } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { classifyFollowUp } from '../shared/domain';
import { formatShortDate } from '../lib/utils';
import type { FollowUp, Lead, UserProfile } from '../shared/types';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  TableSkeleton,
  Textarea,
  statusTextColor,
} from './ui';

type Bucket = 'today' | 'upcoming' | 'overdue' | 'completed';

export function FollowUpsView({
  onToast,
  canCreate,
  canEdit,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  canCreate: boolean;
  canEdit: boolean;
}) {
  const [items, setItems] = useState<FollowUp[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [bucket, setBucket] = useState<Bucket>('today');

  // Schedule modal
  const [schedOpen, setSchedOpen] = useState(false);
  const [sLeadId, setSLeadId] = useState('');
  const [sDate, setSDate] = useState(new Date().toISOString().slice(0, 10));
  const [sTime, setSTime] = useState('11:00');
  const [sCounsellorId, setSCounsellorId] = useState('');
  const [sNotes, setSNotes] = useState('');

  // Complete modal (explicit user action required to mark completed)
  const [completeItem, setCompleteItem] = useState<FollowUp | null>(null);
  const [outcome, setOutcome] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [fuData, leadData, staffData] = await Promise.all([
        apiRequest<FollowUp[]>('/follow-ups'),
        apiRequest<Lead[]>('/leads'),
        apiRequest<UserProfile[]>('/staff'),
      ]);
      setItems(fuData);
      setLeads(leadData);
      setStaff(staffData.filter((s) => s.role === 'counsellor' || s.role === 'admin' || s.role === 'owner'));
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load follow-ups.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const counts = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const map = { today: 0, upcoming: 0, overdue: 0, completed: 0 };
    for (const f of items) {
      map[classifyFollowUp(f, today)] += 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return items.filter((f) => classifyFollowUp(f, today) === bucket);
  }, [items, bucket]);

  async function handleSchedule(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await apiRequest<FollowUp>('/follow-ups', {
        method: 'POST',
        body: JSON.stringify({
          leadId: sLeadId,
          scheduledDate: sDate,
          scheduledTime: sTime,
          counsellorId: sCounsellorId || null,
          notes: sNotes,
        }),
      });
      setItems((prev) => [created, ...prev]);
      setSchedOpen(false);
      onToast('success', `Follow-up scheduled for ${created.leadName}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not schedule follow-up.');
    } finally {
      setBusy(false);
    }
  }

  async function handleComplete(e: React.FormEvent) {
    e.preventDefault();
    if (!completeItem) return;
    setBusy(true);
    try {
      const updated = await apiRequest<FollowUp>(`/follow-ups/${completeItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'completed',
          outcome: outcome.trim(),
          notes: completionNotes.trim() || completeItem.notes,
        }),
      });
      setItems((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setCompleteItem(null);
      setOutcome('');
      setCompletionNotes('');
      onToast('success', `Follow-up logged as completed.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Follow-up Management"
        subtitle="Track scheduled calls, overdue reminders, and recorded outcomes"
        actions={
          canCreate && (
            <Button
              size="sm"
              onClick={() => {
                setSLeadId(leads[0]?.id || '');
                setSCounsellorId(staff[0]?.id || '');
                setSNotes('');
                setSchedOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Schedule Call
            </Button>
          )
        }
      />

      {/* Bucket segmented tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg w-fit">
        {(
          [
            { key: 'today', label: `Today (${counts.today})` },
            { key: 'overdue', label: `Overdue (${counts.overdue})` },
            { key: 'upcoming', label: `Upcoming (${counts.upcoming})` },
            { key: 'completed', label: `Completed (${counts.completed})` },
          ] as { key: Bucket; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setBucket(tab.key)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              bucket === tab.key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={`No ${bucket} follow-ups`}
            description="Schedule a follow-up call with any lead to keep admissions moving."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((fu) => {
              const cls = classifyFollowUp(fu);
              return (
                <div key={fu.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {fu.leadName}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className={`font-medium capitalize ${statusTextColor(cls)}`}>{cls}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono tabular-nums inline-flex items-center gap-1">
                        <PhoneCall className="w-3 h-3" /> {fu.leadPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {formatShortDate(fu.scheduledDate)} at {fu.scheduledTime}
                      </span>
                      <span>Assigned: {fu.counsellorName}</span>
                    </div>
                    {(fu.notes || fu.outcome) && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 pt-1">
                        {fu.outcome ? `Outcome: ${fu.outcome}` : fu.notes}
                      </p>
                    )}
                  </div>
                  {canEdit && fu.status !== 'completed' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCompleteItem(fu);
                        setOutcome('');
                        setCompletionNotes(fu.notes);
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Log Outcome
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal open={schedOpen} onClose={() => setSchedOpen(false)} title="Schedule Follow-up Call" maxWidth="max-w-md">
        <form onSubmit={handleSchedule} className="space-y-4">
          <Field label="Lead" required>
            <Select value={sLeadId} onChange={(e) => setSLeadId(e.target.value)} required>
              <option value="">Select lead...</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>{l.studentName} ({l.mobileNumber})</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" required>
              <Input type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} required />
            </Field>
            <Field label="Time" required>
              <Input type="time" value={sTime} onChange={(e) => setSTime(e.target.value)} required />
            </Field>
          </div>
          <Field label="Counsellor">
            <Select value={sCounsellorId} onChange={(e) => setSCounsellorId(e.target.value)}>
              <option value="">Default assigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </Select>
          </Field>
          <Field label="Call Objective / Notes">
            <Textarea value={sNotes} onChange={(e) => setSNotes(e.target.value)} placeholder="Confirm demo class slot, discuss fees..." />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSchedOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Schedule'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(completeItem)}
        onClose={() => setCompleteItem(null)}
        title={`Log Follow-up Outcome · ${completeItem?.leadName || ''}`}
        description="Follow-ups are marked completed only after you record an actual call outcome."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleComplete} className="space-y-4">
          <Field label="Call Outcome" required>
            <Input
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="e.g., Confirmed demo visit on Saturday"
              required
            />
          </Field>
          <Field label="Notes">
            <Textarea value={completionNotes} onChange={(e) => setCompletionNotes(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCompleteItem(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Mark Completed'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

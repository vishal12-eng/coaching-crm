import React, { useEffect, useState, useMemo } from 'react';
import { Plus, Trash2, CalendarDays, List, CheckSquare } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  DAYS_OF_WEEK,
  type AttendanceRecord,
  type AttendanceStatus,
  type Batch,
  type DayOfWeek,
  type Student,
  type TimetableSlot,
  type UserProfile,
} from '../shared/types';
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
  statusTextColor,
} from './ui';

export function AttendanceView({
  onToast,
  canMark,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  canMark: boolean;
}) {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [draft, setDraft] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function loadBase() {
    setLoading(true);
    try {
      const [b, s, a] = await Promise.all([
        apiRequest<Batch[]>('/batches'),
        apiRequest<Student[]>('/students'),
        apiRequest<AttendanceRecord[]>('/attendance'),
      ]);
      setBatches(b);
      setStudents(s);
      setHistory(a);
      if (!batchId && b[0]) setBatchId(b[0].id);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load attendance.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBase();
  }, []);

  const batchStudents = useMemo(
    () => students.filter((s) => s.batchId === batchId),
    [students, batchId]
  );

  useEffect(() => {
    const map: Record<string, AttendanceStatus> = {};
    for (const st of batchStudents) {
      const existing = history.find(
        (h) => h.batchId === batchId && h.studentId === st.id && h.date === date
      );
      map[st.id] = existing?.status || 'Present';
    }
    setDraft(map);
  }, [batchId, date, batchStudents, history]);

  async function handleSave() {
    if (!batchId || batchStudents.length === 0) return;
    setSaving(true);
    try {
      const entries = batchStudents.map((st) => ({
        studentId: st.id,
        status: draft[st.id] || 'Present',
      }));
      await apiRequest('/attendance/mark', {
        method: 'POST',
        body: JSON.stringify({ batchId, date, entries }),
      });
      const updated = await apiRequest<AttendanceRecord[]>('/attendance');
      setHistory(updated);
      onToast('success', `Saved attendance for ${entries.length} students.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not save attendance.');
    } finally {
      setSaving(false);
    }
  }

  const summary = useMemo(() => {
    const relevant = history.filter((h) => !batchId || h.batchId === batchId);
    const present = relevant.filter((h) => h.status === 'Present').length;
    const absent = relevant.filter((h) => h.status === 'Absent').length;
    const late = relevant.filter((h) => h.status === 'Late').length;
    const rate = relevant.length ? Math.round(((present + late) / relevant.length) * 100) : 0;
    return { total: relevant.length, present, absent, late, rate };
  }, [history, batchId]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance Management"
        subtitle="Daily batch-wise attendance register and presence analytics"
        actions={
          canMark && batchStudents.length > 0 && (
            <Button size="sm" onClick={handleSave} disabled={saving}>
              <CheckSquare className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Attendance'}
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4"><div className="text-xs text-slate-500">Attendance Rate</div><div className="text-xl font-semibold font-mono tabular-nums mt-1">{summary.rate}%</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Present Marks</div><div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">{summary.present}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Absent Marks</div><div className="text-xl font-semibold font-mono tabular-nums text-red-700 dark:text-red-400 mt-1">{summary.absent}</div></Card>
        <Card className="p-4"><div className="text-xs text-slate-500">Late Marks</div><div className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">{summary.late}</div></Card>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={batchId} onChange={(e) => setBatchId(e.target.value)} className="w-auto min-w-[220px]">
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.enrolledCount})</option>)}
        </Select>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-auto" />
        {canMark && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const allPresent: Record<string, AttendanceStatus> = {};
              batchStudents.forEach((s) => { allPresent[s.id] = 'Present'; });
              setDraft(allPresent);
            }}
          >
            Mark All Present
          </Button>
        )}
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : batchStudents.length === 0 ? (
          <EmptyState title="No students in this batch" description="Assign students to this batch to begin marking daily attendance." />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {batchStudents.map((st) => {
              const current = draft[st.id] || 'Present';
              return (
                <div key={st.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{st.fullName}</div>
                    <div className="text-[11px] font-mono text-slate-500">{st.studentCode}</div>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                    {(['Present', 'Absent', 'Late'] as AttendanceStatus[]).map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={!canMark}
                        onClick={() => setDraft((prev) => ({ ...prev, [st.id]: status }))}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer disabled:cursor-default ${
                          current === status
                            ? `bg-white dark:bg-slate-900 shadow-sm ${statusTextColor(status)}`
                            : 'text-slate-500'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export function TimetableView({
  onToast,
  canCreate,
  canDelete,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  canCreate: boolean;
  canDelete: boolean;
}) {
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [teachers, setTeachers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflictErr, setConflictErr] = useState('');

  const [batchId, setBatchId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>('Monday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [subject, setSubject] = useState('');
  const [classroom, setClassroom] = useState('Hall A1');

  async function loadAll() {
    setLoading(true);
    try {
      const [t, b, st] = await Promise.all([
        apiRequest<TimetableSlot[]>('/timetable'),
        apiRequest<Batch[]>('/batches'),
        apiRequest<UserProfile[]>('/staff'),
      ]);
      setSlots(t);
      setBatches(b);
      setTeachers(st.filter((u) => u.role === 'teacher' || u.role === 'admin' || u.role === 'owner'));
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load timetable.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setConflictErr('');
    setBusy(true);
    try {
      const created = await apiRequest<TimetableSlot>('/timetable', {
        method: 'POST',
        body: JSON.stringify({ batchId, teacherId, dayOfWeek, startTime, endTime, subject, classroom }),
      });
      setSlots((prev) => [...prev, created]);
      setModalOpen(false);
      onToast('success', 'Class scheduled without conflicts.');
    } catch (err) {
      setConflictErr(err instanceof Error ? err.message : 'Schedule conflict detected.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiRequest(`/timetable/${id}`, { method: 'DELETE' });
      setSlots((prev) => prev.filter((s) => s.id !== id));
      onToast('success', 'Slot removed from timetable.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Timetable Management"
        subtitle="Weekly batch schedules with automatic teacher, batch, and classroom conflict detection"
        actions={
          <>
            <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'calendar' ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-slate-100' : 'text-slate-500'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" /> Weekly Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'list' ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-slate-100' : 'text-slate-500'
                }`}
              >
                <List className="w-3.5 h-3.5" /> List
              </button>
            </div>
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setBatchId(batches[0]?.id || ''); setTeacherId(teachers[0]?.id || '');
                  setSubject(''); setConflictErr(''); setModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" /> Add Class Slot
              </Button>
            )}
          </>
        }
      />

      {loading ? (
        <Card><TableSkeleton rows={5} /></Card>
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DAYS_OF_WEEK.map((day) => {
            const daySlots = slots
              .filter((s) => s.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <Card key={day} className="overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{day}</h3>
                  <span className="text-[11px] font-mono text-slate-500">{daySlots.length} class(es)</span>
                </div>
                {daySlots.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">No classes scheduled.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {daySlots.map((slot) => (
                      <div key={slot.id} className="p-4 flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{slot.subject}</div>
                          <div className="text-[11px] text-slate-500">{slot.batchName} · {slot.teacherName}</div>
                          <div className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400">
                            {slot.startTime} – {slot.endTime} · {slot.classroom}
                          </div>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(slot.id)}
                            aria-label={`Remove ${slot.subject}`}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  <th className="py-3 px-4 font-medium">Day</th>
                  <th className="py-3 px-4 font-medium">Time</th>
                  <th className="py-3 px-4 font-medium">Subject</th>
                  <th className="py-3 px-4 font-medium">Batch</th>
                  <th className="py-3 px-4 font-medium">Teacher</th>
                  <th className="py-3 px-4 font-medium">Classroom</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {slots.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium">{s.dayOfWeek}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{s.startTime} – {s.endTime}</td>
                    <td className="py-3 px-4">{s.subject}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{s.batchName}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{s.teacherName}</td>
                    <td className="py-3 px-4 font-mono">{s.classroom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Class Slot" maxWidth="max-w-md">
        <form onSubmit={handleAdd} className="space-y-4">
          {conflictErr && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {conflictErr}
            </div>
          )}
          <Field label="Batch" required>
            <Select value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Teacher" required>
            <Select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} required>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </Select>
          </Field>
          <Field label="Subject / Topic" required>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Physics — Thermodynamics" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Day" required>
              <Select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value as DayOfWeek)}>
                {DAYS_OF_WEEK.map((d) => <option key={d} value={d}>{d}</option>)}
              </Select>
            </Field>
            <Field label="Classroom" required>
              <Input value={classroom} onChange={(e) => setClassroom(e.target.value)} required />
            </Field>
            <Field label="Start Time" required>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </Field>
            <Field label="End Time" required>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Checking...' : 'Add Slot'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

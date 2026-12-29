import React, { useEffect, useState } from 'react';
import { Plus, Trash2, BookOpen, Layers } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatInr } from '../shared/domain';
import { formatShortDate } from '../lib/utils';
import type { Batch, Course, UserProfile } from '../shared/types';
import {
  Button,
  Card,
  ConfirmDialog,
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

export function CoursesBatchesView({
  mode,
  onToast,
  canCreate,
  canDelete,
}: {
  mode: 'courses' | 'batches';
  onToast: (type: 'success' | 'error', message: string) => void;
  canCreate: boolean;
  canDelete: boolean;
}) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [teachers, setTeachers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [courseOpen, setCourseOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [deleteCourse, setDeleteCourse] = useState<Course | null>(null);
  const [busy, setBusy] = useState(false);

  // Course form
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cDuration, setCDuration] = useState('12');
  const [cFee, setCFee] = useState('65000');
  const [cDesc, setCDesc] = useState('');

  // Batch form
  const [bCourseId, setBCourseId] = useState('');
  const [bName, setBName] = useState('');
  const [bTeacherId, setBTeacherId] = useState('');
  const [bTimings, setBTimings] = useState('08:30 – 11:00');
  const [bStart, setBStart] = useState(new Date().toISOString().slice(0, 10));
  const [bEnd, setBEnd] = useState('2027-06-30');
  const [bCap, setBCap] = useState('40');
  const [bRoom, setBRoom] = useState('Room 101');

  async function loadAll() {
    setLoading(true);
    try {
      const [c, b, st] = await Promise.all([
        apiRequest<Course[]>('/courses'),
        apiRequest<Batch[]>('/batches'),
        apiRequest<UserProfile[]>('/staff'),
      ]);
      setCourses(c);
      setBatches(b);
      setTeachers(st.filter((u) => u.role === 'teacher' || u.role === 'admin' || u.role === 'owner'));
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [mode]);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await apiRequest<Course>('/courses', {
        method: 'POST',
        body: JSON.stringify({
          code: cCode,
          name: cName,
          durationMonths: Number(cDuration),
          feeInr: Number(cFee),
          description: cDesc,
        }),
      });
      setCourses((prev) => [...prev, created]);
      setCourseOpen(false);
      onToast('success', `Course ${created.code} created.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not create course.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCourse() {
    if (!deleteCourse) return;
    setBusy(true);
    try {
      await apiRequest(`/courses/${deleteCourse.id}`, { method: 'DELETE' });
      setCourses((prev) => prev.filter((c) => c.id !== deleteCourse.id));
      setDeleteCourse(null);
      onToast('success', 'Course removed.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await apiRequest<Batch>('/batches', {
        method: 'POST',
        body: JSON.stringify({
          courseId: bCourseId,
          name: bName,
          teacherId: bTeacherId || null,
          timings: bTimings,
          startDate: bStart,
          endDate: bEnd,
          maxCapacity: Number(bCap),
          classroom: bRoom,
        }),
      });
      setBatches((prev) => [...prev, created]);
      setBatchOpen(false);
      onToast('success', `Batch ${created.name} created.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not create batch.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === 'courses' ? 'Course Management' : 'Batch Management'}
        subtitle={
          mode === 'courses'
            ? `${courses.length} academic programs configured`
            : `${batches.length} batches with live occupancy tracking`
        }
        actions={
          canCreate && (
            <Button
              size="sm"
              onClick={() => {
                if (mode === 'courses') {
                  setCCode(''); setCName(''); setCDesc(''); setCourseOpen(true);
                } else {
                  setBCourseId(courses[0]?.id || ''); setBTeacherId(teachers[0]?.id || ''); setBName(''); setBatchOpen(true);
                }
              }}
            >
              <Plus className="w-4 h-4" />
              {mode === 'courses' ? 'New Course' : 'New Batch'}
            </Button>
          )
        }
      />

      {loading ? (
        <Card><TableSkeleton rows={5} /></Card>
      ) : mode === 'courses' ? (
        courses.length === 0 ? (
          <Card><EmptyState title="No courses yet" description="Create your first course program to start enrolling students and batches." /></Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {courses.map((course) => {
              const linkedBatches = batches.filter((b) => b.courseId === course.id).length;
              return (
                <Card key={course.id} className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono text-slate-500">{course.code}</span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {course.name}
                        </h3>
                      </div>
                      <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {course.description || 'No description provided.'}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatInr(course.feeInr)}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-500">{course.durationMonths} mo · {linkedBatches} batch(es)</span>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteCourse(course)}
                        aria-label={`Delete course ${course.name}`}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : batches.length === 0 ? (
        <Card><EmptyState title="No batches yet" description="Create a batch linked to a course and faculty member." /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {batches.map((b) => {
            const pct = Math.min(100, Math.round((b.enrolledCount / Math.max(1, b.maxCapacity)) * 100));
            return (
              <Card key={b.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{b.name}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">{b.courseName}</div>
                  </div>
                  <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <div>Faculty: <span className="text-slate-900 dark:text-slate-200">{b.teacherName}</span></div>
                  <div>Room: <span className="text-slate-900 dark:text-slate-200">{b.classroom || '—'}</span></div>
                  <div>Timing: <span className="font-mono text-slate-900 dark:text-slate-200">{b.timings}</span></div>
                  <div>Status: <span className={`font-medium ${statusTextColor(b.status)}`}>{b.status}</span></div>
                </div>
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Occupancy</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {b.enrolledCount} / {b.maxCapacity} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {formatShortDate(b.startDate)} – {formatShortDate(b.endDate)}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={courseOpen} onClose={() => setCourseOpen(false)} title="Create Course" maxWidth="max-w-md">
        <form onSubmit={handleCreateCourse} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Course Code" required><Input value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="NEET-2Y" required /></Field>
            <Field label="Duration (Months)" required><Input type="number" min={1} value={cDuration} onChange={(e) => setCDuration(e.target.value)} required /></Field>
          </div>
          <Field label="Course Name" required><Input value={cName} onChange={(e) => setCName(e.target.value)} required /></Field>
          <Field label="Standard Course Fee (INR)" required><Input type="number" min={0} value={cFee} onChange={(e) => setCFee(e.target.value)} required /></Field>
          <Field label="Description"><Textarea value={cDesc} onChange={(e) => setCDesc(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCourseOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Create Course'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={batchOpen} onClose={() => setBatchOpen(false)} title="Create Batch" maxWidth="max-w-md">
        <form onSubmit={handleCreateBatch} className="space-y-4">
          <Field label="Course" required>
            <Select value={bCourseId} onChange={(e) => setBCourseId(e.target.value)} required>
              <option value="">Select course...</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Batch Name" required><Input value={bName} onChange={(e) => setBName(e.target.value)} placeholder="JEE Morning Batch C" required /></Field>
          <Field label="Assigned Teacher">
            <Select value={bTeacherId} onChange={(e) => setBTeacherId(e.target.value)}>
              <option value="">Unassigned</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Timings" required><Input value={bTimings} onChange={(e) => setBTimings(e.target.value)} required /></Field>
            <Field label="Classroom"><Input value={bRoom} onChange={(e) => setBRoom(e.target.value)} /></Field>
            <Field label="Start Date" required><Input type="date" value={bStart} onChange={(e) => setBStart(e.target.value)} required /></Field>
            <Field label="End Date" required><Input type="date" value={bEnd} onChange={(e) => setBEnd(e.target.value)} required /></Field>
          </div>
          <Field label="Max Capacity" required><Input type="number" min={1} value={bCap} onChange={(e) => setBCap(e.target.value)} required /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBatchOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Create Batch'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteCourse)}
        title="Delete course?"
        message={`Remove ${deleteCourse?.name || ''}? Courses linked to active batches cannot be deleted.`}
        onCancel={() => setDeleteCourse(null)}
        onConfirm={handleDeleteCourse}
        busy={busy}
      />
    </div>
  );
}

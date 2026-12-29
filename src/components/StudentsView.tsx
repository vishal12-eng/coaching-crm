import React, { useEffect, useState, useMemo } from 'react';
import { Plus, Search, Download, IdCard, Eye, FileText } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { downloadStudentIdCardPdf, exportToCsv, exportToExcel } from '../lib/exporters';
import { formatInr } from '../shared/domain';
import { formatShortDate } from '../lib/utils';
import type { Batch, Course, Institute, Student } from '../shared/types';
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

export function StudentsView({
  institute,
  onToast,
  canCreate,
  canEdit,
  canExport,
}: {
  institute: Institute | null;
  onToast: (type: 'success' | 'error', message: string) => void;
  canCreate: boolean;
  canEdit: boolean;
  canExport: boolean;
}) {
  const [students, setStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Add form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('Male');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [city, setCity] = useState('');
  const [courseId, setCourseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [discount, setDiscount] = useState('0');

  // Document upload metadata
  const [docName, setDocName] = useState('');
  const [docCategory, setDocCategory] = useState('Academic');

  async function loadAll() {
    setLoading(true);
    try {
      const [s, c, b] = await Promise.all([
        apiRequest<Student[]>('/students'),
        apiRequest<Course[]>('/courses'),
        apiRequest<Batch[]>('/batches'),
      ]);
      setStudents(s);
      setCourses(c);
      setBatches(b);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (courseFilter && s.courseId !== courseFilter) return false;
      if (batchFilter && s.batchId !== batchFilter) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          s.email.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, search, courseFilter, batchFilter]);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await apiRequest<Student>('/students', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          phone,
          email,
          dateOfBirth: dob,
          gender,
          parentName,
          parentPhone,
          city,
          courseId,
          batchId: batchId || null,
          discount: Number(discount) || 0,
        }),
      });
      setStudents((prev) => [created, ...prev]);
      setAddOpen(false);
      onToast('success', `Enrolled ${created.fullName} (${created.studentCode}).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to enroll student.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !docName.trim()) return;
    setBusy(true);
    try {
      const doc = await apiRequest<{ id: string; name: string; category: string; sizeBytes: number; uploadedAt: string }>(
        `/students/${selectedStudent.id}/documents`,
        {
          method: 'POST',
          body: JSON.stringify({ name: docName.trim(), category: docCategory, sizeBytes: 185000 }),
        }
      );
      const updated = { ...selectedStudent, documents: [...selectedStudent.documents, doc] };
      setSelectedStudent(updated);
      setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setDocName('');
      onToast('success', 'Document attached to student profile.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not attach document.');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    exportToCsv(
      'coachflow-students.csv',
      ['Student ID', 'Full Name', 'Phone', 'Email', 'Course', 'Batch', 'Admission Date', 'Status', 'Paid (INR)', 'Pending (INR)'],
      filtered.map((s) => [
        s.studentCode, s.fullName, s.phone, s.email, s.courseName, s.batchName, s.admissionDate, s.status, s.paidAmount, s.pendingAmount,
      ])
    );
  }

  function exportExcel() {
    exportToExcel(
      'coachflow-students.xlsx',
      'Students',
      ['Student ID', 'Full Name', 'Phone', 'Email', 'Course', 'Batch', 'Admission Date', 'Status', 'Paid (INR)', 'Pending (INR)'],
      filtered.map((s) => [
        s.studentCode, s.fullName, s.phone, s.email, s.courseName, s.batchName, s.admissionDate, s.status, s.paidAmount, s.pendingAmount,
      ])
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Student Management"
        subtitle={`${filtered.length} enrolled students across active batches`}
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={exportCsv}>
                  <Download className="w-3.5 h-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={exportExcel}>
                  <Download className="w-3.5 h-3.5" /> Excel
                </Button>
              </>
            )}
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setFullName(''); setPhone(''); setEmail(''); setDob(''); setParentName(''); setParentPhone(''); setCity('');
                  setCourseId(courses[0]?.id || ''); setBatchId(''); setDiscount('0'); setAddOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Add Student
              </Button>
            )}
          </>
        }
      />

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student ID, name, mobile, or email..."
            className="pl-9"
          />
        </div>
        <Select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)} className="w-auto min-w-[160px]">
          <option value="">All Courses</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={batchFilter} onChange={(e) => setBatchFilter(e.target.value)} className="w-auto min-w-[160px]">
          <option value="">All Batches</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={7} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No students found"
            description="Enroll a student directly or convert an admitted lead from the CRM pipeline."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Course &amp; Batch</th>
                  <th className="py-3 px-4 font-medium">Contact</th>
                  <th className="py-3 px-4 font-medium text-right">Paid</th>
                  <th className="py-3 px-4 font-medium text-right">Pending</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{st.fullName}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">{st.studentCode} · {st.city || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 dark:text-slate-200">{st.courseName}</div>
                      <div className="text-[11px] text-slate-500">{st.batchName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {st.phone}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatInr(st.paidAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {formatInr(st.pendingAmount)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`font-medium ${statusTextColor(st.status)}`}>{st.status}</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(st)}
                          aria-label={`View profile for ${st.fullName}`}
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadStudentIdCardPdf(st, institute)}
                          aria-label={`Download ID card for ${st.fullName}`}
                          title="Download ID Card PDF"
                          className="p-1.5 rounded hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-600 dark:text-blue-400 cursor-pointer"
                        >
                          <IdCard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Student Profile Modal */}
      <Modal
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent ? `${selectedStudent.fullName} · ${selectedStudent.studentCode}` : 'Student Profile'}
        description={selectedStudent ? `${selectedStudent.courseName} · ${selectedStudent.batchName}` : ''}
      >
        {selectedStudent && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div><span className="text-slate-500 block">Phone</span><span className="font-mono">{selectedStudent.phone}</span></div>
              <div><span className="text-slate-500 block">Email</span><span>{selectedStudent.email || '—'}</span></div>
              <div><span className="text-slate-500 block">Admission Date</span><span className="font-mono">{formatShortDate(selectedStudent.admissionDate)}</span></div>
              <div><span className="text-slate-500 block">Parent Name</span><span>{selectedStudent.parentName || '—'}</span></div>
              <div><span className="text-slate-500 block">Parent Phone</span><span className="font-mono">{selectedStudent.parentPhone || '—'}</span></div>
              <div><span className="text-slate-500 block">Pending Fee</span><span className="font-mono font-semibold text-amber-700 dark:text-amber-400">{formatInr(selectedStudent.pendingAmount)}</span></div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Documents</h3>
                <Button size="sm" variant="outline" onClick={() => downloadStudentIdCardPdf(selectedStudent, institute)}>
                  <IdCard className="w-3.5 h-3.5" />
                  Download ID Card PDF
                </Button>
              </div>
              {selectedStudent.documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents attached yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {selectedStudent.documents.map((d) => (
                    <div key={d.id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-200">
                        <FileText className="w-3.5 h-3.5 text-slate-400" />
                        {d.name} · {d.category}
                      </span>
                      <span className="font-mono text-slate-400">{formatShortDate(d.uploadedAt)}</span>
                    </div>
                  ))}
                </div>
              )}
              {canEdit && (
                <form onSubmit={handleAddDocument} className="flex flex-wrap gap-2 pt-2">
                  <Input
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    placeholder="Document filename (e.g., Aadhaar.pdf)"
                    className="flex-1 min-w-[180px]"
                    required
                  />
                  <Select value={docCategory} onChange={(e) => setDocCategory(e.target.value)} className="w-auto">
                    <option value="Academic">Academic</option>
                    <option value="Identity">Identity</option>
                    <option value="Admission">Admission</option>
                  </Select>
                  <Button type="submit" size="sm" disabled={busy}>Attach</Button>
                </form>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Enroll New Student Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Enroll New Student">
        <form onSubmit={handleAddStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full Name" required><Input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></Field>
            <Field label="Phone Number" required><Input value={phone} onChange={(e) => setPhone(e.target.value)} required /></Field>
            <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Date of Birth"><Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></Field>
            <Field label="Gender">
              <Select value={gender} onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other' | '')}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </Field>
            <Field label="City"><Input value={city} onChange={(e) => setCity(e.target.value)} /></Field>
            <Field label="Parent Name"><Input value={parentName} onChange={(e) => setParentName(e.target.value)} /></Field>
            <Field label="Parent Phone"><Input value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} /></Field>
            <Field label="Course" required>
              <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} required>
                <option value="">Select course...</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.name} ({formatInr(c.feeInr)})</option>)}
              </Select>
            </Field>
            <Field label="Batch">
              <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">Assign later</option>
                {batches.filter((b) => !courseId || b.courseId === courseId).map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.enrolledCount}/{b.maxCapacity})</option>
                ))}
              </Select>
            </Field>
            <Field label="Discount / Scholarship (INR)">
              <Input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Enrolling...' : 'Enroll Student'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Papa from 'papaparse';
import {
  Plus,
  Search,
  Download,
  Upload,
  LayoutGrid,
  List,
  Trash2,
  UserCheck,
  MessageSquare,
  ArrowRightCircle,
  Edit3,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { exportToCsv, exportToExcel } from '../lib/exporters';
import { formatDateTime, formatShortDate } from '../lib/utils';
import {
  LEAD_SOURCES,
  LEAD_STATUSES,
  type Batch,
  type Course,
  type Lead,
  type LeadActivity,
  type LeadSource,
  type LeadStatus,
  type UserProfile,
} from '../shared/types';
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

export function LeadsView({
  onToast,
  canCreate,
  canEdit,
  canDelete,
  canExport,
  canConvert,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canExport: boolean;
  canConvert: boolean;
}) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [counsellorFilter, setCounsellorFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'followup'>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCounsellorId, setBulkCounsellorId] = useState('');

  // Drag & drop state
  const [dragLeadId, setDragLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStatus | null>(null);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [activityLead, setActivityLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [convertLead, setConvertLead] = useState<Lead | null>(null);
  const [convertCourseId, setConvertCourseId] = useState('');
  const [convertBatchId, setConvertBatchId] = useState('');
  const [convertDiscount, setConvertDiscount] = useState('0');
  const [busy, setBusy] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Lead form fields
  const [fName, setFName] = useState('');
  const [fMobile, setFMobile] = useState('');
  const [fWhatsapp, setFWhatsapp] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fParentName, setFParentName] = useState('');
  const [fParentContact, setFParentContact] = useState('');
  const [fCourseId, setFCourseId] = useState('');
  const [fSource, setFSource] = useState<LeadSource>('Website');
  const [fCity, setFCity] = useState('');
  const [fCounsellorId, setFCounsellorId] = useState('');
  const [fStatus, setFStatus] = useState<LeadStatus>('New');
  const [fNextFollowUp, setFNextFollowUp] = useState('');
  const [fNotes, setFNotes] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const [leadData, courseData, batchData, staffData] = await Promise.all([
        apiRequest<Lead[]>('/leads'),
        apiRequest<Course[]>('/courses'),
        apiRequest<Batch[]>('/batches'),
        apiRequest<UserProfile[]>('/staff'),
      ]);
      setLeads(leadData);
      setCourses(courseData);
      setBatches(batchData);
      setStaff(staffData.filter((s) => s.role === 'counsellor' || s.role === 'admin' || s.role === 'owner'));
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load leads.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = leads.filter((l) => {
      if (statusFilter && l.status !== statusFilter) return false;
      if (sourceFilter && l.source !== sourceFilter) return false;
      if (counsellorFilter && l.assignedCounsellorId !== counsellorFilter) return false;
      if (q) {
        return (
          l.studentName.toLowerCase().includes(q) ||
          l.mobileNumber.includes(q) ||
          l.leadCode.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q)
        );
      }
      return true;
    });
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.studentName.localeCompare(b.studentName));
    }
    if (sortBy === 'followup') {
      return [...list].sort((a, b) =>
        (a.nextFollowUpDate || '9999-12-31').localeCompare(b.nextFollowUpDate || '9999-12-31')
      );
    }
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [leads, search, statusFilter, sourceFilter, counsellorFilter, sortBy]);

  function openNewLead() {
    setEditingLead(null);
    setDuplicateWarning('');
    setFName('');
    setFMobile('');
    setFWhatsapp('');
    setFEmail('');
    setFParentName('');
    setFParentContact('');
    setFCourseId(courses[0]?.id || '');
    setFSource('Website');
    setFCity('');
    setFCounsellorId(staff[0]?.id || '');
    setFStatus('New');
    setFNextFollowUp('');
    setFNotes('');
    setFormOpen(true);
  }

  function openEditLead(lead: Lead) {
    setEditingLead(lead);
    setDuplicateWarning('');
    setFName(lead.studentName);
    setFMobile(lead.mobileNumber);
    setFWhatsapp(lead.whatsappNumber);
    setFEmail(lead.email);
    setFParentName(lead.parentName);
    setFParentContact(lead.parentContact);
    setFCourseId(lead.interestedCourseId || '');
    setFSource(lead.source);
    setFCity(lead.city);
    setFCounsellorId(lead.assignedCounsellorId || '');
    setFStatus(lead.status);
    setFNextFollowUp(lead.nextFollowUpDate || '');
    setFNotes(lead.notes);
    setFormOpen(true);
  }

  async function saveLead(allowDuplicate = false) {
    setBusy(true);
    try {
      const payload = {
        studentName: fName,
        mobileNumber: fMobile,
        whatsappNumber: fWhatsapp,
        email: fEmail,
        parentName: fParentName,
        parentContact: fParentContact,
        interestedCourseId: fCourseId || null,
        source: fSource,
        city: fCity,
        assignedCounsellorId: fCounsellorId || null,
        status: fStatus,
        nextFollowUpDate: fNextFollowUp || null,
        notes: fNotes,
        allowDuplicate,
      };
      if (editingLead) {
        const updated = await apiRequest<Lead>(`/leads/${editingLead.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
        onToast('success', `Updated lead ${updated.studentName}.`);
      } else {
        const created = await apiRequest<Lead>('/leads', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setLeads((prev) => [created, ...prev]);
        onToast('success', `Added lead ${created.studentName} (${created.leadCode}).`);
      }
      setFormOpen(false);
      setDuplicateWarning('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDuplicateWarning(err.message);
      } else {
        onToast('error', err instanceof Error ? err.message : 'Could not save lead.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(lead: Lead, newStatus: LeadStatus) {
    if (lead.status === newStatus) return;
    try {
      const updated = await apiRequest<Lead>(`/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      onToast('success', `${lead.studentName} moved to ${newStatus}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/leads/${deleteTarget.id}`, { method: 'DELETE' });
      setLeads((prev) => prev.filter((l) => l.id !== deleteTarget.id));
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      onToast('success', `Deleted lead ${deleteTarget.studentName}.`);
      setDeleteTarget(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  }

  async function openActivities(lead: Lead) {
    setActivityLead(lead);
    setNoteInput('');
    try {
      const acts = await apiRequest<LeadActivity[]>(`/leads/${lead.id}/activities`);
      setActivities(acts);
    } catch {
      setActivities([]);
    }
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!activityLead || !noteInput.trim()) return;
    setBusy(true);
    try {
      const act = await apiRequest<LeadActivity>(`/leads/${activityLead.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput }),
      });
      setActivities((prev) => [act, ...prev]);
      setNoteInput('');
      onToast('success', 'Note recorded in timeline.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add note.');
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkAssign() {
    if (selectedIds.length === 0 || !bulkCounsellorId) return;
    setBusy(true);
    try {
      await apiRequest('/leads/bulk-assign', {
        method: 'POST',
        body: JSON.stringify({ leadIds: selectedIds, counsellorId: bulkCounsellorId }),
      });
      setSelectedIds([]);
      setBulkCounsellorId('');
      await loadAll();
      onToast('success', 'Selected leads reassigned.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Bulk assign failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!convertLead || !convertCourseId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ lead: Lead; student: { studentCode: string } }>(
        `/leads/${convertLead.id}/convert`,
        {
          method: 'POST',
          body: JSON.stringify({
            courseId: convertCourseId,
            batchId: convertBatchId || null,
            discount: Number(convertDiscount) || 0,
          }),
        }
      );
      setLeads((prev) => prev.map((l) => (l.id === res.lead.id ? res.lead : l)));
      setConvertLead(null);
      onToast('success', `Converted to student ${res.student.studentCode}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  }

  function handleCsvImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data
          .map((r) => ({
            studentName: r['Student Name'] || r.studentName || r.name || '',
            mobileNumber: r['Mobile Number'] || r.mobileNumber || r.phone || '',
            email: r['Email'] || r.email || '',
            city: r['City'] || r.city || '',
            source: r['Source'] || r.source || 'Website',
            courseName: r['Course'] || r.courseName || '',
          }))
          .filter((r) => r.studentName && r.mobileNumber);
        if (rows.length === 0) {
          onToast('error', 'No valid rows found. Include columns: Student Name, Mobile Number.');
          return;
        }
        try {
          const res = await apiRequest<{ imported: number; skippedDuplicates: number }>(
            '/leads/bulk-import',
            { method: 'POST', body: JSON.stringify({ rows }) }
          );
          await loadAll();
          onToast(
            'success',
            `Imported ${res.imported} leads (${res.skippedDuplicates} duplicates skipped).`
          );
        } catch (err) {
          onToast('error', err instanceof Error ? err.message : 'Import failed.');
        } finally {
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      },
    });
  }

  function exportLeadsCsv() {
    exportToCsv(
      'coachflow-leads.csv',
      ['Lead ID', 'Student Name', 'Mobile', 'Email', 'Course', 'Source', 'City', 'Counsellor', 'Status', 'Next Follow-up'],
      filteredLeads.map((l) => [
        l.leadCode,
        l.studentName,
        l.mobileNumber,
        l.email,
        l.interestedCourseName,
        l.source,
        l.city,
        l.assignedCounsellorName,
        l.status,
        l.nextFollowUpDate || '',
      ])
    );
  }

  function exportLeadsExcel() {
    exportToExcel(
      'coachflow-leads.xlsx',
      'Leads',
      ['Lead ID', 'Student Name', 'Mobile', 'Email', 'Course', 'Source', 'City', 'Counsellor', 'Status', 'Next Follow-up'],
      filteredLeads.map((l) => [
        l.leadCode,
        l.studentName,
        l.mobileNumber,
        l.email,
        l.interestedCourseName,
        l.source,
        l.city,
        l.assignedCounsellorName,
        l.status,
        l.nextFollowUpDate || '',
      ])
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lead Management CRM"
        subtitle={`${filteredLeads.length} enquiries across 8 admission stages`}
        actions={
          <>
            {canCreate && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleCsvImport}
                />
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-3.5 h-3.5" />
                  Import CSV
                </Button>
              </>
            )}
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={exportLeadsCsv}>
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </Button>
                <Button variant="outline" size="sm" onClick={exportLeadsExcel}>
                  <Download className="w-3.5 h-3.5" />
                  Excel
                </Button>
              </>
            )}
            {canCreate && (
              <Button size="sm" onClick={openNewLead}>
                <Plus className="w-4 h-4" />
                Add Lead
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar: Search, Filters, View Switcher */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, mobile, ID, city..."
              className="pl-9 text-xs min-h-[38px]"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-[125px] text-xs min-h-[38px]">
            <option value="">All Statuses</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="w-auto min-w-[120px] text-xs min-h-[38px]">
            <option value="">All Sources</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select value={counsellorFilter} onChange={(e) => setCounsellorFilter(e.target.value)} className="w-auto min-w-[130px] text-xs min-h-[38px]">
            <option value="">All Counsellors</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>{s.fullName}</option>
            ))}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'followup')} className="w-auto min-w-[110px] text-xs min-h-[38px]">
            <option value="newest">Newest</option>
            <option value="name">Name A–Z</option>
            <option value="followup">Follow-up</option>
          </Select>
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Pipeline
            </button>
          </div>
        </div>

        {selectedIds.length > 0 && canEdit && (
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {selectedIds.length} lead(s) selected
            </span>
            <Select
              value={bulkCounsellorId}
              onChange={(e) => setBulkCounsellorId(e.target.value)}
              className="w-auto min-w-[180px] min-h-[34px] py-1 text-xs"
            >
              <option value="">Assign counsellor...</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </Select>
            <Button size="sm" onClick={handleBulkAssign} disabled={!bulkCounsellorId || busy}>
              <UserCheck className="w-3.5 h-3.5" />
              Assign
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <Card><TableSkeleton rows={8} /></Card>
      ) : filteredLeads.length === 0 ? (
        <Card>
          <EmptyState
            title="No matching leads"
            description="Add a new student enquiry or adjust your filters to see pipeline records."
            action={canCreate ? <Button size="sm" onClick={openNewLead}><Plus className="w-4 h-4" />Add First Lead</Button> : undefined}
          />
        </Card>
      ) : viewMode === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                  {canEdit && (
                    <th className="py-3 px-3 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all leads"
                        checked={selectedIds.length === filteredLeads.length && filteredLeads.length > 0}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? filteredLeads.map((l) => l.id) : [])
                        }
                      />
                    </th>
                  )}
                  <th className="py-3 px-3 font-medium">Lead</th>
                  <th className="py-3 px-3 font-medium">Contact</th>
                  <th className="py-3 px-3 font-medium">Course &amp; Source</th>
                  <th className="py-3 px-3 font-medium">Counsellor</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium">Next Follow-up</th>
                  <th className="py-3 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    {canEdit && (
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${lead.studentName}`}
                          checked={selectedIds.includes(lead.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, lead.id] : prev.filter((id) => id !== lead.id)
                            )
                          }
                        />
                      </td>
                    )}
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {lead.studentName}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {lead.leadCode} · {lead.city || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <div>{lead.mobileNumber}</div>
                      <div className="text-[11px] text-slate-500 font-sans truncate max-w-[160px]">
                        {lead.email || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-slate-800 dark:text-slate-200 max-w-[180px] truncate">
                        {lead.interestedCourseName}
                      </div>
                      <div className="text-[11px] text-slate-500">{lead.source}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      {lead.assignedCounsellorName}
                    </td>
                    <td className="py-3 px-3">
                      {canEdit ? (
                        <select
                          aria-label={`Status for ${lead.studentName}`}
                          value={lead.status}
                          onChange={(e) => handleStatusChange(lead, e.target.value as LeadStatus)}
                          className={`bg-transparent font-medium text-xs focus:outline-none cursor-pointer ${statusTextColor(lead.status)}`}
                        >
                          {LEAD_STATUSES.map((s) => (
                            <option key={s} value={s} className="text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900">
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className={`font-medium ${statusTextColor(lead.status)}`}>{lead.status}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {formatShortDate(lead.nextFollowUpDate)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openActivities(lead)}
                          aria-label={`Activity timeline for ${lead.studentName}`}
                          title="Timeline & Notes"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditLead(lead)}
                            aria-label={`Edit ${lead.studentName}`}
                            title="Edit Lead"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canConvert && !lead.convertedStudentId && lead.status !== 'Lost' && (
                          <button
                            type="button"
                            onClick={() => {
                              setConvertLead(lead);
                              setConvertCourseId(lead.interestedCourseId || courses[0]?.id || '');
                              setConvertBatchId(batches.find((b) => b.courseId === lead.interestedCourseId)?.id || '');
                              setConvertDiscount('0');
                            }}
                            aria-label={`Convert ${lead.studentName} to student`}
                            title="Convert to Student"
                            className="p-1.5 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 cursor-pointer"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(lead)}
                            aria-label={`Delete ${lead.studentName}`}
                            title="Delete Lead"
                            className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* Drag-and-Drop 8-Stage Kanban Pipeline */
        <div className="overflow-x-auto pb-3">
          <div className="flex gap-3 min-w-max">
            {LEAD_STATUSES.map((stage) => {
              const stageLeads = filteredLeads.filter((l) => l.status === stage);
              const isOver = dragOverStage === stage;
              return (
                <div
                  key={stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStage(stage);
                  }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverStage(null);
                    if (!dragLeadId || !canEdit) return;
                    const found = leads.find((l) => l.id === dragLeadId);
                    if (found) handleStatusChange(found, stage);
                    setDragLeadId(null);
                  }}
                  className={`w-[260px] shrink-0 rounded-xl border p-3 transition-colors ${
                    isOver
                      ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3 px-1">
                    <span className={`text-xs font-semibold ${statusTextColor(stage)}`}>
                      {stage}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {stageLeads.length}
                    </span>
                  </div>
                  <div className="space-y-2.5 min-h-[120px]">
                    {stageLeads.map((lead) => (
                      <div
                        key={lead.id}
                        draggable={canEdit}
                        onDragStart={() => setDragLeadId(lead.id)}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2 cursor-grab active:cursor-grabbing hover:border-blue-400 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium text-xs text-slate-900 dark:text-slate-100">
                            {lead.studentName}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {lead.leadCode}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {lead.interestedCourseName} · {lead.source}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                          {canEdit ? (
                            <select
                              aria-label={`Move ${lead.studentName} to stage`}
                              value={lead.status}
                              onChange={(e) => handleStatusChange(lead, e.target.value as LeadStatus)}
                              className="bg-transparent text-[11px] text-slate-600 dark:text-slate-300 focus:outline-none max-w-[140px] cursor-pointer"
                            >
                              {LEAD_STATUSES.map((s) => (
                                <option key={s} value={s} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                                  {s}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="truncate">{lead.assignedCounsellorName}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => openActivities(lead)}
                            className="text-blue-600 dark:text-blue-400 hover:underline font-medium shrink-0 cursor-pointer"
                          >
                            Notes
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Lead Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingLead ? `Edit Lead · ${editingLead.leadCode}` : 'Add New Lead'}
        description="Duplicate detection checks normalized mobile numbers and email addresses automatically."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveLead(false);
          }}
          className="space-y-4"
        >
          {duplicateWarning && (
            <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
              <span>{duplicateWarning}</span>
              <Button type="button" size="sm" variant="secondary" onClick={() => saveLead(true)} disabled={busy}>
                Save Anyway
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Student Name" required>
              <Input value={fName} onChange={(e) => setFName(e.target.value)} required />
            </Field>
            <Field label="Mobile Number" required>
              <Input value={fMobile} onChange={(e) => setFMobile(e.target.value)} placeholder="+91 98..." required />
            </Field>
            <Field label="WhatsApp Number">
              <Input value={fWhatsapp} onChange={(e) => setFWhatsapp(e.target.value)} />
            </Field>
            <Field label="Email">
              <Input type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} />
            </Field>
            <Field label="Parent Name">
              <Input value={fParentName} onChange={(e) => setFParentName(e.target.value)} />
            </Field>
            <Field label="Parent Contact">
              <Input value={fParentContact} onChange={(e) => setFParentContact(e.target.value)} />
            </Field>
            <Field label="Interested Course">
              <Select value={fCourseId} onChange={(e) => setFCourseId(e.target.value)}>
                <option value="">General Enquiry</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Lead Source" required>
              <Select value={fSource} onChange={(e) => setFSource(e.target.value as LeadSource)}>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="City">
              <Input value={fCity} onChange={(e) => setFCity(e.target.value)} />
            </Field>
            <Field label="Assigned Counsellor">
              <Select value={fCounsellorId} onChange={(e) => setFCounsellorId(e.target.value)}>
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName}</option>
                ))}
              </Select>
            </Field>
            <Field label="Pipeline Status">
              <Select value={fStatus} onChange={(e) => setFStatus(e.target.value as LeadStatus)}>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Next Follow-up Date">
              <Input type="date" value={fNextFollowUp} onChange={(e) => setFNextFollowUp(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <Textarea value={fNotes} onChange={(e) => setFNotes(e.target.value)} placeholder="Parent queries, preferred batch timing, scholarship notes..." />
              </Field>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : editingLead ? 'Save Changes' : 'Create Lead'}</Button>
          </div>
        </form>
      </Modal>

      {/* Activity Timeline Modal */}
      <Modal
        open={Boolean(activityLead)}
        onClose={() => setActivityLead(null)}
        title={activityLead ? `Activity Timeline · ${activityLead.studentName}` : 'Activity'}
        description={activityLead ? `${activityLead.leadCode} · ${activityLead.mobileNumber} · ${activityLead.status}` : ''}
        maxWidth="max-w-lg"
      >
        {canEdit && (
          <form onSubmit={submitNote} className="flex gap-2 mb-5">
            <Input
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Add call note or counselling update..."
              required
            />
            <Button type="submit" size="sm" disabled={busy}>Add</Button>
          </form>
        )}
        <div className="space-y-3">
          {activities.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">No activity recorded yet.</p>
          ) : (
            activities.map((a) => (
              <div key={a.id} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{a.actorName}</span>
                  <span className="font-mono tabular-nums">{formatDateTime(a.createdAt)}</span>
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200">{a.description}</p>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Convert Lead to Student Modal */}
      <Modal
        open={Boolean(convertLead)}
        onClose={() => setConvertLead(null)}
        title={convertLead ? `Convert to Student · ${convertLead.studentName}` : 'Convert Lead'}
        description="Transfers student, parent, and contact records directly into the student database and generates a fee ledger."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConvert} className="space-y-4">
          <Field label="Course" required>
            <Select value={convertCourseId} onChange={(e) => setConvertCourseId(e.target.value)} required>
              <option value="">Select course...</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Assign Batch">
            <Select value={convertBatchId} onChange={(e) => setConvertBatchId(e.target.value)}>
              <option value="">Assign later</option>
              {batches
                .filter((b) => !convertCourseId || b.courseId === convertCourseId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.enrolledCount}/{b.maxCapacity})
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Scholarship / Discount (INR)">
            <Input
              type="number"
              min={0}
              value={convertDiscount}
              onChange={(e) => setConvertDiscount(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setConvertLead(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Converting...' : 'Confirm Admission'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete lead record?"
        message={`This will permanently remove ${deleteTarget?.studentName || ''} and its associated follow-up history from the database.`}
        confirmLabel="Delete Lead"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        busy={busy}
      />
    </div>
  );
}

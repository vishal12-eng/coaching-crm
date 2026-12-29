import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Users,
  UserPlus,
  Sparkles,
  GraduationCap,
  TrendingUp,
  IndianRupee,
  Clock,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatInr } from '../shared/domain';
import { formatDateTime, formatShortDate } from '../lib/utils';
import type { DashboardSummary } from '../shared/types';
import { Card, PageHeader, Button, TableSkeleton } from './ui';

const CHART_COLORS = ['#2563EB', '#0EA5E9', '#10B981', '#6366F1', '#F59E0B', '#64748B'];

export function DashboardView({
  instituteName,
  isDemo,
  onNavigate,
}: {
  instituteName: string;
  isDemo: boolean;
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<DashboardSummary>('/dashboard/summary')
      .then((res) => {
        setData(res);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Admin Dashboard" subtitle="Loading live workspace metrics..." />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="p-4 animate-pulse h-24" />
          ))}
        </div>
        <Card className="p-4">
          <TableSkeleton rows={6} />
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="p-6 text-sm text-red-600 dark:text-red-400">
        {error || 'Dashboard data unavailable.'}
      </Card>
    );
  }

  const k = data.kpis;
  const kpiItems = [
    { label: 'Total Students', value: k.totalStudents.toLocaleString('en-IN'), icon: GraduationCap, accent: 'text-blue-600 dark:text-blue-400', target: 'students' },
    { label: 'Total Enquiries', value: k.totalEnquiries.toLocaleString('en-IN'), icon: Users, accent: 'text-slate-700 dark:text-slate-300', target: 'leads' },
    { label: 'New Leads Today', value: k.newLeadsToday.toLocaleString('en-IN'), icon: UserPlus, accent: 'text-sky-600 dark:text-sky-400', target: 'leads' },
    { label: 'Total Admissions', value: k.totalAdmissions.toLocaleString('en-IN'), icon: Sparkles, accent: 'text-emerald-600 dark:text-emerald-400', target: 'students' },
    { label: 'Conversion Rate', value: `${k.conversionRate}%`, icon: TrendingUp, accent: 'text-indigo-600 dark:text-indigo-400', target: 'reports' },
    { label: 'Fee Collection', value: formatInr(k.totalFeeCollection), icon: IndianRupee, accent: 'text-emerald-600 dark:text-emerald-400', target: 'fees' },
    { label: 'Pending Fees', value: formatInr(k.pendingFees), icon: AlertCircle, accent: 'text-amber-600 dark:text-amber-400', target: 'fees' },
    { label: 'Upcoming Follow-ups', value: `${k.upcomingFollowUps} (${k.overdueFollowUps} overdue)`, icon: Clock, accent: k.overdueFollowUps > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300', target: 'follow_ups' },
  ];

  const tooltipStyle = {
    backgroundColor: '#0F172A',
    border: '1px solid #334155',
    borderRadius: '8px',
    color: '#F8FAFC',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview Dashboard"
        subtitle={`${instituteName}${isDemo ? ' · Sample Demo Dataset' : ''} · Live database metrics`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => onNavigate('reports')}>
              View Reports
            </Button>
            <Button size="sm" onClick={() => onNavigate('leads')}>
              Manage Leads
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Button>
          </>
        }
      />

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-700 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {item.label}
                </span>
                <Icon className={`w-4 h-4 ${item.accent}`} />
              </div>
              <div className="mt-2.5 text-xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {item.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row 1: Monthly Admission Trends + Revenue Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Monthly Admission Trends
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Enquiries vs confirmed admissions</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlyAdmissions}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="enquiries" name="Enquiries" stroke="#2563EB" fill="#2563EB" fillOpacity={0.14} strokeWidth={2} isAnimationActive={false} />
                <Area type="monotone" dataKey="admissions" name="Admissions" stroke="#10B981" fill="#10B981" fillOpacity={0.15} strokeWidth={2} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Revenue Analytics
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Net monthly fee collections (INR)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatInr(Number(v))} />
                <Bar dataKey="collected" name="Collected" fill="#2563EB" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 2: Lead Funnel + Course-wise Admissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Lead Conversion Funnel
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Active distribution across pipeline stages</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.leadFunnel} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="stage" width={112} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Leads" fill="#0EA5E9" radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Course-wise Admissions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Enrolled students by program code</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.courseWiseAdmissions}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                <XAxis dataKey="course" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="students" name="Students" fill="#6366F1" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 3: Counsellor Performance + Enquiry Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Counsellor Performance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Assigned leads vs admissions converted</p>
          </div>
          {data.counsellorPerformance.length === 0 ? (
            <p className="text-xs text-slate-500 py-16 text-center">No counsellor records yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.counsellorPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="leads" name="Assigned Leads" fill="#94A3B8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="admissions" name="Admissions" fill="#10B981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Enquiry Sources
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Channel attribution across captured leads</p>
          </div>
          {data.enquirySources.length === 0 ? (
            <p className="text-xs text-slate-500 py-16 text-center">No enquiry source data yet.</p>
          ) : (
            <div className="h-64 w-full flex items-center">
              <div className="w-1/2 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.enquirySources}
                      dataKey="count"
                      nameKey="source"
                      innerRadius={48}
                      outerRadius={80}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {data.enquirySources.map((entry, idx) => (
                        <Cell key={entry.source} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-1/2 pl-3 space-y-2 text-xs">
                {data.enquirySources.map((entry, idx) => (
                  <div key={entry.source} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate text-slate-700 dark:text-slate-300">{entry.source}</span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {entry.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Activity & Upcoming Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Open Leads
            </button>
          </div>
          {data.recentActivities.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">No recent activity yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentActivities.map((act) => (
                <div key={act.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-900 dark:text-slate-100 leading-relaxed">
                      <span className="font-medium">{act.actorName}</span> · {act.description}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                    {formatDateTime(act.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Upcoming &amp; Due Follow-ups
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('follow_ups')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          {data.upcomingFollowUpList.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">No pending follow-ups scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.upcomingFollowUpList.map((fu) => (
                <div key={fu.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {fu.leadName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {fu.counsellorName} · {fu.leadPhone}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatShortDate(fu.scheduledDate)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400">
                      {fu.scheduledTime}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

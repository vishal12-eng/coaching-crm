import React, { useEffect, useState } from 'react';
import { PhoneCall, TrendingUp } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { CounsellorMetric } from '../shared/types';
import { Card, EmptyState, PageHeader, TableSkeleton } from './ui';

export function CounsellorsView({
  onToast,
}: {
  onToast: (type: 'success' | 'error', message: string) => void;
}) {
  const [metrics, setMetrics] = useState<CounsellorMetric[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<CounsellorMetric[]>('/counsellors')
      .then(setMetrics)
      .catch((err) => onToast('error', err instanceof Error ? err.message : 'Failed to load counsellors.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Counsellor Management"
        subtitle="Track lead assignments, follow-up completion, and conversion performance"
      />
      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : metrics.length === 0 ? (
          <EmptyState
            title="No counsellors added yet"
            description="Add counsellor accounts in Settings -> Team Management to assign leads and measure conversion rates."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  <th className="py-3 px-4 font-medium">Counsellor</th>
                  <th className="py-3 px-4 font-medium">Contact</th>
                  <th className="py-3 px-4 font-medium text-right">Assigned Leads</th>
                  <th className="py-3 px-4 font-medium text-right">Activity / Calls</th>
                  <th className="py-3 px-4 font-medium text-right">Completed Follow-ups</th>
                  <th className="py-3 px-4 font-medium text-right">Pending</th>
                  <th className="py-3 px-4 font-medium text-right">Admissions</th>
                  <th className="py-3 px-4 font-medium text-right">Conversion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {metrics.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{c.fullName}</td>
                    <td className="py-3 px-4 text-slate-500">
                      <div className="font-mono inline-flex items-center gap-1"><PhoneCall className="w-3 h-3" /> {c.phone}</div>
                      <div className="text-[11px]">{c.email}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.assignedLeads}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.totalCalls}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{c.followUpsCompleted}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">{c.pendingFollowUps}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">{c.admissionsConverted}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                      <span className="inline-flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        {c.conversionRate}%
                      </span>
                    </td>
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

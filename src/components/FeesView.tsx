import React, { useEffect, useState, useMemo } from 'react';
import { Download, IndianRupee, ReceiptText, Search, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { downloadFeeReceiptPdf, exportToCsv } from '../lib/exporters';
import { formatInr } from '../shared/domain';
import { formatShortDate } from '../lib/utils';
import {
  PAYMENT_METHODS,
  type FeeRecord,
  type Institute,
  type IntegrationStatus,
  type Payment,
  type PaymentMethod,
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

export function FeesView({
  institute,
  onToast,
  canCreate,
  canExport,
}: {
  institute: Institute | null;
  onToast: (type: 'success' | 'error', message: string) => void;
  canCreate: boolean;
  canExport: boolean;
}) {
  const [records, setRecords] = useState<FeeRecord[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ledger' | 'history'>('ledger');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [payTarget, setPayTarget] = useState<FeeRecord | null>(null);
  const [payType, setPayType] = useState<'payment' | 'refund'>('payment');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [txnRef, setTxnRef] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [data, intStatus] = await Promise.all([
        apiRequest<{ records: FeeRecord[]; payments: Payment[] }>('/fees'),
        apiRequest<IntegrationStatus>('/integrations/status'),
      ]);
      setRecords(data.records);
      setPayments(data.payments);
      setIntegrations(intStatus);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load fees.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const totals = useMemo(() => {
    return records.reduce(
      (acc, r) => ({
        netFee: acc.netFee + r.netFee,
        collected: acc.collected + Math.max(0, r.paidAmount - r.refundedAmount),
        pending: acc.pending + r.pendingAmount,
      }),
      { netFee: 0, collected: 0, pending: 0 }
    );
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (q) {
        return (
          r.studentName.toLowerCase().includes(q) ||
          r.studentCode.toLowerCase().includes(q) ||
          r.courseName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, search, statusFilter]);

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ fee: FeeRecord; payment: Payment }>(
        `/fees/${payTarget.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            amountInr: Number(amount),
            method,
            transactionRef: txnRef,
            notes,
            type: payType,
          }),
        }
      );
      setRecords((prev) => prev.map((r) => (r.id === res.fee.id ? res.fee : r)));
      setPayments((prev) => [res.payment, ...prev]);
      setPayTarget(null);
      onToast(
        'success',
        `${payType === 'refund' ? 'Refund' : 'Payment'} recorded · Receipt ${res.payment.receiptNumber}`
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Transaction failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fees & Payment Management"
        subtitle="Installments, verified payment receipts, discounts, and refunds"
        actions={
          canExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportToCsv(
                  'coachflow-fee-ledger.csv',
                  ['Student Code', 'Student Name', 'Course', 'Net Fee', 'Paid', 'Pending', 'Due Date', 'Status'],
                  filteredRecords.map((r) => [
                    r.studentCode, r.studentName, r.courseName, r.netFee, r.paidAmount - r.refundedAmount, r.pendingAmount, r.dueDate, r.status,
                  ])
                )
              }
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
          )
        }
      />

      {/* Summary metrics strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Net Fees Receivable</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatInr(totals.netFee)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Net Collected</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatInr(totals.collected)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Pending Balance</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {formatInr(totals.pending)}
          </div>
        </Card>
      </div>

      {/* Honest Razorpay integration status banner */}
      {integrations && !integrations.razorpay.configured && (
        <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <strong>Razorpay online checkout not yet configured.</strong> Set <code className="font-mono">RAZORPAY_KEY_ID</code>, <code className="font-mono">RAZORPAY_KEY_SECRET</code>, and <code className="font-mono">RAZORPAY_WEBHOOK_SECRET</code> on the server to enable HMAC-verified online payments. Offline modes (Cash, UPI, Bank Transfer, Card) work with downloadable PDF receipts.
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === 'ledger' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Fee Ledger ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              tab === 'history' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Receipts &amp; History ({payments.length})
          </button>
        </div>
        {tab === 'ledger' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student..." className="pl-8 min-h-[36px] text-xs w-56" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-h-[36px] text-xs">
              <option value="">All Statuses</option>
              {['Paid', 'Partial', 'Pending', 'Overdue', 'Refunded'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </div>
        )}
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} />
        ) : tab === 'ledger' ? (
          filteredRecords.length === 0 ? (
            <EmptyState title="No fee records" description="Fee ledgers are generated automatically when students are enrolled or converted from leads." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                    <th className="py-3 px-4 font-medium">Student</th>
                    <th className="py-3 px-4 font-medium">Course</th>
                    <th className="py-3 px-4 font-medium text-right">Net Fee</th>
                    <th className="py-3 px-4 font-medium text-right">Paid</th>
                    <th className="py-3 px-4 font-medium text-right">Pending</th>
                    <th className="py-3 px-4 font-medium">Due Date</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    {canCreate && <th className="py-3 px-4 font-medium text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{r.studentName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{r.studentCode}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{r.courseName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatInr(r.netFee)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatInr(Math.max(0, r.paidAmount - r.refundedAmount))}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {formatInr(r.pendingAmount)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatShortDate(r.dueDate)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`font-medium ${statusTextColor(r.status)}`}>{r.status}</span>
                      </td>
                      {canCreate && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {r.pendingAmount > 0 && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPayTarget(r); setPayType('payment'); setAmount(String(r.pendingAmount)); setMethod('UPI'); setTxnRef(''); setNotes('');
                                }}
                              >
                                <IndianRupee className="w-3 h-3" /> Collect
                              </Button>
                            )}
                            {r.paidAmount - r.refundedAmount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget(r); setPayType('refund'); setAmount(String(r.paidAmount - r.refundedAmount)); setMethod('Bank Transfer'); setTxnRef(''); setNotes('');
                                }}
                                className="text-[11px] text-slate-500 hover:text-red-600 font-medium cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : payments.length === 0 ? (
          <EmptyState title="No payments recorded" description="Collected payments and generated receipts appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-500">
                  <th className="py-3 px-4 font-medium">Receipt</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Method &amp; Ref</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => {
                  const fee = records.find((r) => r.id === p.feeRecordId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">{p.receiptNumber}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{p.studentName}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{p.method} · <span className="font-mono">{p.transactionRef}</span></td>
                      <td className="py-3 px-4 capitalize text-slate-700 dark:text-slate-300">{p.type}</td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${p.type === 'refund' ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {p.type === 'refund' ? '-' : ''}{formatInr(p.amountInr)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500">{formatShortDate(p.paidAt)}</td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => downloadFeeReceiptPdf(p, institute, fee?.courseName)}
                        >
                          <ReceiptText className="w-3.5 h-3.5" /> Receipt
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`${payType === 'refund' ? 'Record Refund' : 'Record Fee Payment'} · ${payTarget?.studentName || ''}`}
        description={payTarget ? `Pending balance: ${formatInr(payTarget.pendingAmount)} · Net fee: ${formatInr(payTarget.netFee)}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <Field label="Amount (INR)" required>
            <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <Field label="Payment Method" required>
            <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Transaction / UTR Reference">
            <Input value={txnRef} onChange={(e) => setTxnRef(e.target.value)} placeholder="UPI ref / bank ref / cheque no." />
          </Field>
          <Field label="Notes">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Installment remark" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant={payType === 'refund' ? 'danger' : 'primary'} disabled={busy}>
              {busy ? 'Processing...' : payType === 'refund' ? 'Confirm Refund' : 'Generate Receipt'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

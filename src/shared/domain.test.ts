import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFeeBreakdown,
  calculateConversionRate,
  findDuplicateLeads,
  detectTimetableConflicts,
  classifyFollowUp,
  hasPermission,
  escapeCsvCell,
  normalizePhone,
} from './domain';
import type { TimetableSlot } from './types';

test('calculateFeeBreakdown computes net, pending, and statuses accurately', () => {
  const partial = calculateFeeBreakdown({
    totalFee: 85000,
    discount: 5000,
    paidAmount: 30000,
    refundedAmount: 0,
    dueDate: '2027-01-15',
    todayIso: '2026-12-29',
  });
  assert.equal(partial.netFee, 80000);
  assert.equal(partial.pendingAmount, 50000);
  assert.equal(partial.status, 'Partial');

  const overdue = calculateFeeBreakdown({
    totalFee: 50000,
    discount: 0,
    paidAmount: 10000,
    refundedAmount: 0,
    dueDate: '2026-11-01',
    todayIso: '2026-12-29',
  });
  assert.equal(overdue.status, 'Overdue');
  assert.equal(overdue.pendingAmount, 40000);

  const paid = calculateFeeBreakdown({
    totalFee: 40000,
    discount: 10000,
    paidAmount: 30000,
    refundedAmount: 0,
    dueDate: '2026-10-01',
    todayIso: '2026-12-29',
  });
  assert.equal(paid.status, 'Paid');
  assert.equal(paid.pendingAmount, 0);

  const refunded = calculateFeeBreakdown({
    totalFee: 40000,
    discount: 0,
    paidAmount: 20000,
    refundedAmount: 20000,
    dueDate: '2026-12-30',
    todayIso: '2026-12-29',
  });
  assert.equal(refunded.status, 'Refunded');
  assert.equal(refunded.pendingAmount, 40000);
});

test('calculateConversionRate handles zero denominator and rounding', () => {
  assert.equal(calculateConversionRate(0, 0), 0);
  assert.equal(calculateConversionRate(7, 30), 23.3);
  assert.equal(calculateConversionRate(10, 10), 100);
});

test('findDuplicateLeads detects matching normalized phone or email', () => {
  const existing = [
    { id: '1', studentName: 'Rohan Sharma', mobileNumber: '+91 98765-43210', email: 'rohan@example.com' },
    { id: '2', studentName: 'Priya Verma', mobileNumber: '9123456789', email: 'priya@example.com' },
  ];
  assert.equal(normalizePhone('+91 98765-43210'), '9876543210');
  assert.equal(findDuplicateLeads(existing, { mobileNumber: '9876543210' }).length, 1);
  assert.equal(findDuplicateLeads(existing, { email: 'PRIYA@EXAMPLE.COM' }).length, 1);
  assert.equal(findDuplicateLeads(existing, { mobileNumber: '9876543210', excludeId: '1' }).length, 0);
});

test('detectTimetableConflicts flags teacher, classroom, and batch overlaps', () => {
  const slots: TimetableSlot[] = [
    {
      id: 'slot-1',
      instituteId: 'inst-1',
      batchId: 'batch-1',
      batchName: 'JEE Morning A',
      courseName: 'IIT-JEE',
      teacherId: 't-1',
      teacherName: 'Dr. Mehta',
      dayOfWeek: 'Monday',
      startTime: '09:00',
      endTime: '11:00',
      subject: 'Physics',
      classroom: 'Room 101',
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];

  const conflicts = detectTimetableConflicts(slots, {
    dayOfWeek: 'Monday',
    startTime: '10:00',
    endTime: '12:00',
    teacherId: 't-1',
    classroom: 'room 101',
    batchId: 'batch-1',
  });
  assert.equal(conflicts.length, 3);

  const nonOverlapping = detectTimetableConflicts(slots, {
    dayOfWeek: 'Monday',
    startTime: '11:00',
    endTime: '13:00',
    teacherId: 't-1',
    classroom: 'Room 101',
    batchId: 'batch-1',
  });
  assert.equal(nonOverlapping.length, 0);
});

test('classifyFollowUp categorizes completed, overdue, today, and upcoming correctly', () => {
  const today = '2026-12-29';
  assert.equal(classifyFollowUp({ status: 'completed', scheduledDate: '2026-12-01' }, today), 'completed');
  assert.equal(classifyFollowUp({ status: 'pending', scheduledDate: '2026-12-28' }, today), 'overdue');
  assert.equal(classifyFollowUp({ status: 'pending', scheduledDate: '2026-12-29' }, today), 'today');
  assert.equal(classifyFollowUp({ status: 'pending', scheduledDate: '2026-12-30' }, today), 'upcoming');
});

test('RBAC permission checks isolate sensitive modules', () => {
  assert.equal(hasPermission('owner', 'billing', 'edit'), true);
  assert.equal(hasPermission('counsellor', 'leads', 'create'), true);
  assert.equal(hasPermission('counsellor', 'fees', 'read'), false);
  assert.equal(hasPermission('teacher', 'attendance', 'create'), true);
  assert.equal(hasPermission('accountant', 'fees', 'delete'), true);
  assert.equal(hasPermission('owner', 'super_admin', 'read'), false);
  assert.equal(hasPermission('super_admin', 'super_admin', 'read'), true);
});

test('escapeCsvCell handles quotes, commas, and newlines', () => {
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(escapeCsvCell('Simple'), 'Simple');
});

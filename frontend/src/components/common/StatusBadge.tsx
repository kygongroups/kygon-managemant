import React from 'react';
import { cn, formatLabel } from '@/utils/format';

const GREEN_STATES = new Set([
  'ACTIVE',
  'COMPLETED',
  'APPROVED',
  'PAID',
  'WON',
  'PRESENT',
  'ACCEPTED',
  'INTERESTED',
  'CONVERTED',
  'ALREADY_WEBSITE_ACTIVE',
]);

const ORANGE_STATES = new Set([
  'ASSIGNED',
  'PLANNING',
  'ON_HOLD',
  'PENDING',
  'PAYMENT_PENDING',
  'PARTIALLY_PAID',
  'MODIFICATIONS_REQUESTED',
  'REVISION_REQUIRED',
  'HALF_DAY',
  'LATE',
  'NEGOTIATION',
  'PROPOSAL_SENT',
  'DISCUSSION',
  'SENT',
  'FOLLOW_UP_REQUIRED',
  'ALREADY_WEBSITE_INACTIVE',
  'CALL_NOT_ATTENDED',
]);

const HIGHLIGHT_RED_STATES = new Set([
  'IN_PROGRESS',
  'UNDER_REVIEW',
  'HIGH',
  'URGENT',
  'SUBMITTED',
  'CONTACTED',
]);

const CRITICAL_STATES = new Set([
  'BLOCKED',
  'REJECTED',
  'CANCELLED',
  'OVERDUE',
  'LOST',
  'TERMINATED',
  'UNPAID',
  'INACTIVE',
  'NOT_INTERESTED',
]);

export const StatusBadge: React.FC<{ value?: string | null; className?: string }> = ({
  value,
  className,
}) => {
  const key = (value || '').toUpperCase();
  let tone = 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';

  if (GREEN_STATES.has(key)) {
    tone = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
  } else if (ORANGE_STATES.has(key)) {
    tone = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
  } else if (HIGHLIGHT_RED_STATES.has(key)) {
    tone = 'bg-[#FEE2E2] text-[#DC2626] border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800';
  } else if (CRITICAL_STATES.has(key)) {
    tone = 'bg-red-100 text-[#991B1B] border-red-300 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
        className
      )}
    >
      {formatLabel(value)}
    </span>
  );
};


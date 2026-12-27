import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MinusCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';

interface StatusTextProps {
  status: string;
  compact?: boolean;
}

export function StatusText({ status, compact = false }: StatusTextProps) {
  const s = status.toUpperCase();

  let colorClass = 'text-slate-600';
  let Icon = Clock;
  let spin = false;

  if (
    s === 'SUCCESS' ||
    s === 'CREATE_COMPLETE' ||
    s === 'UPDATE_COMPLETE' ||
    s === 'INFO' ||
    s === 'PASSED' ||
    s === 'ALLOW'
  ) {
    colorClass = 'text-emerald-700';
    Icon = CheckCircle2;
  } else if (
    s === 'FAILED' ||
    s === 'UPDATE_FAILED' ||
    s === 'ERROR' ||
    s === 'DENY' ||
    s === 'ACCESSDENIED'
  ) {
    colorClass = 'text-red-700';
    Icon = XCircle;
  } else if (
    s === 'ROLLED_BACK' ||
    s === 'UPDATE_ROLLBACK_COMPLETE' ||
    s === 'UPDATE_ROLLBACK_IN_PROGRESS' ||
    s === 'UPDATE_ROLLBACK_COMPLETE_CLEANUP_IN_PROGRESS' ||
    s === 'WARN' ||
    s === 'WARNING' ||
    s === 'MODIFY'
  ) {
    colorClass = 'text-amber-700';
    Icon = s.includes('ROLLBACK') ? RotateCcw : AlertTriangle;
    spin = s.includes('IN_PROGRESS');
  } else if (
    s === 'RUNNING' ||
    s === 'UPDATE_IN_PROGRESS' ||
    s === 'CREATE_IN_PROGRESS'
  ) {
    colorClass = 'text-blue-700';
    Icon = Loader2;
    spin = true;
  } else if (s === 'SKIPPED' || s === 'NO CHANGE' || s === 'PENDING') {
    colorClass = 'text-slate-500';
    Icon = MinusCircle;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
        compact ? 'text-xs' : 'text-[13px]'
      } ${colorClass}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${spin ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span className="font-mono tabular-nums">{status}</span>
    </span>
  );
}

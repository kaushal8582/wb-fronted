import { Check, CheckCheck, Clock, AlertCircle } from 'lucide-react';

export function MessageStatusBadge({ status }) {
  const map = {
    read: {
      label: 'Read',
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: CheckCheck,
      iconCls: 'text-blue-600',
    },
    delivered: {
      label: 'Delivered',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: CheckCheck,
      iconCls: 'text-emerald-600',
    },
    sent: {
      label: 'Sent',
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: Check,
      iconCls: 'text-slate-500',
    },
    queued: {
      label: 'Queued',
      cls: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: Clock,
      iconCls: 'text-amber-600',
    },
    failed: {
      label: 'Failed',
      cls: 'bg-red-50 text-red-700 border-red-200',
      icon: AlertCircle,
      iconCls: 'text-red-600',
    },
  };

  const cfg = map[status] || map.queued;
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}
    >
      <Icon className={`w-3.5 h-3.5 ${cfg.iconCls}`} />
      {cfg.label}
    </span>
  );
}

export function DeliveryTick({ status }) {
  if (status === 'read') {
    return <CheckCheck className="w-4 h-4 text-blue-600 shrink-0" title="Read" />;
  }
  if (status === 'delivered') {
    return <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0" title="Delivered" />;
  }
  if (status === 'sent') {
    return <Check className="w-4 h-4 text-slate-400 shrink-0" title="Sent" />;
  }
  if (status === 'failed') {
    return <AlertCircle className="w-4 h-4 text-red-600 shrink-0" title="Failed" />;
  }
  return <Clock className="w-3.5 h-3.5 text-slate-300 shrink-0" title="Not sent" />;
}

export function RenewalStatusBadge({ status, daysLeft }) {
  if (status === 'RENEWED') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
        Renewed
      </span>
    );
  }
  if (daysLeft !== null && daysLeft < 0) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
        Expired
      </span>
    );
  }
  if (status === 'PENDING') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
      Active
    </span>
  );
}

export function DaysLeftBadge({ daysLeft, renewalStatus }) {
  if (renewalStatus === 'RENEWED') {
    return <span className="text-xs text-emerald-700 font-medium">{daysLeft != null && daysLeft > 0 ? `${daysLeft}d left` : 'Completed'}</span>;
  }
  if (daysLeft === null) return <span className="text-xs text-slate-400">—</span>;
  if (daysLeft < 0) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 tabular-nums">
        {Math.abs(daysLeft)}d overdue
      </span>
    );
  }
  if (daysLeft <= 7) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 tabular-nums">
        {daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
      </span>
    );
  }
  if (daysLeft <= 30) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 tabular-nums">
        {daysLeft}d left
      </span>
    );
  }
  return (
    <span className="text-xs text-slate-500 tabular-nums">{daysLeft}d left</span>
  );
}

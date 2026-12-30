import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  CheckCheck,
  AlertTriangle,
  IndianRupee,
  ArrowRight,
  RefreshCw,
  Loader2,
  Inbox,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  billingApi,
  contactsApi,
  getApiErrorMessage,
  messagesApi,
} from '../api/client.js';
import {
  formatDate,
  formatInr,
  formatPhoneDisplay,
  formatRelativeTime,
  getDaysLeft,
} from '../utils/format.js';
import { DaysLeftBadge, MessageStatusBadge } from '../components/StatusBadge.jsx';
import { useToast } from '../components/ToastContext.jsx';

function buildLast30DaysSeries(logs) {
  const days = [];
  const map = new Map();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const entry = { key, label, sent: 0, delivered: 0, read: 0 };
    days.push(entry);
    map.set(key, entry);
  }

  for (const log of logs) {
    const ts = log.sentAt || log.createdAt;
    if (!ts) continue;
    const key = new Date(ts).toISOString().slice(0, 10);
    const bucket = map.get(key);
    if (!bucket) continue;
    if (log.status === 'read') {
      bucket.sent += 1;
      bucket.delivered += 1;
      bucket.read += 1;
    } else if (log.status === 'delivered') {
      bucket.sent += 1;
      bucket.delivered += 1;
    } else if (log.status === 'sent') {
      bucket.sent += 1;
    }
  }

  return days;
}

export default function Dashboard() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState(null);
  const [summary, setSummary] = useState(null);
  const [expiringContacts, setExpiringContacts] = useState([]);
  const [expiringTotal, setExpiringTotal] = useState(0);
  const [expiring7Total, setExpiring7Total] = useState(0);
  const [recentLogs, setRecentLogs] = useState([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const from = new Date();
      from.setDate(from.getDate() - 30);

      const [sumRes, exp30Res, exp7Res, logsRes] = await Promise.allSettled([
        billingApi.summary(),
        contactsApi.list({ filter: 'expiring30', limit: 6 }),
        contactsApi.list({ filter: 'expiring7', limit: 1 }),
        messagesApi.logs({ limit: 100, fromDate: from.toISOString().slice(0, 10) }),
      ]);

      if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data);
      if (exp30Res.status === 'fulfilled') {
        setExpiringContacts(exp30Res.value.data?.data || []);
        setExpiringTotal(exp30Res.value.data?.pagination?.total ?? 0);
      }
      if (exp7Res.status === 'fulfilled') {
        setExpiring7Total(exp7Res.value.data?.pagination?.total ?? 0);
      }
      if (logsRes.status === 'fulfilled') {
        setRecentLogs(logsRes.value.data?.data || []);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const chartData = useMemo(() => buildLast30DaysSeries(recentLogs), [recentLogs]);

  const deliveryRate = useMemo(() => {
    const sent = summary?.totalSent ?? 0;
    const delivered = summary?.totalDelivered ?? 0;
    if (!sent) return 0;
    return Number(((delivered / sent) * 100).toFixed(1));
  }, [summary]);

  const readRate = useMemo(() => {
    const sent = summary?.totalSent ?? 0;
    const read = summary?.totalRead ?? 0;
    if (!sent) return 0;
    return Number(((read / sent) * 100).toFixed(1));
  }, [summary]);

  const handleQuickSend = async (contact) => {
    setSendingId(contact._id);
    try {
      await messagesApi.sendReminder({ contactId: contact._id });
      toast.success(`Reminder sent to ${contact.name}`);
      loadDashboard();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to send reminder'));
    } finally {
      setSendingId(null);
    }
  };

  const monthLabel = new Date().toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Automated FSSAI renewal reminders and WhatsApp Cloud API delivery health for {monthLabel}.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/contacts"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium transition-colors"
          >
            <Send className="w-4 h-4" />
            Open Renewal Queue
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-500">
              Total Messages Sent
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center">
              <Send className="w-4 h-4 text-emerald-600" />
            </span>
          </div>
          <div className="mt-3 text-[28px] font-semibold text-slate-900 leading-none tabular-nums">
            {(summary?.totalSent ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
              {summary?.totalFailed ?? 0} failed
            </span>
            <span>via Meta Cloud API</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-500">
              Delivery &amp; Read Rate
            </span>
            <span className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
              <CheckCheck className="w-4 h-4 text-blue-600" />
            </span>
          </div>
          <div className="mt-3 text-[28px] font-semibold text-slate-900 leading-none tabular-nums">
            {deliveryRate}%
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
              {deliveryRate >= 80 || !summary?.totalSent ? 'Healthy' : 'Monitor'}
            </span>
            <span>{readRate}% Read</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-500">
              Expiring in 30 Days
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </span>
          </div>
          <div className="mt-3 text-[28px] font-semibold text-slate-900 leading-none tabular-nums">
            {expiringTotal} <span className="text-base font-medium text-slate-500">Clients</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
              {expiring7Total} in 7 days
            </span>
            <span>Action needed</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-500">
              Monthly Spend
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center">
              <IndianRupee className="w-4 h-4 text-emerald-600" />
            </span>
          </div>
          <div className="mt-3 text-[28px] font-semibold text-slate-900 leading-none tabular-nums">
            {formatInr(summary?.monthlySpend ?? 0)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>Balance:</span>
            <span className="font-medium text-slate-700">
              {formatInr(summary?.currentBalance ?? 0)}
            </span>
          </div>
        </div>
      </div>

      {/* 30-day Area Chart */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Messages Sent vs Delivered vs Read
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Last 30 days • Automated utility &amp; renewal templates
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              Sent
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Delivered
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              Read
            </span>
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="gradSent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#94A3B8" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#94A3B8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradDelivered" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradRead" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                interval={4}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                }}
              />
              <Area
                type="monotone"
                dataKey="sent"
                name="Sent"
                stroke="#64748B"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradSent)"
              />
              <Area
                type="monotone"
                dataKey="delivered"
                name="Delivered"
                stroke="#10B981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradDelivered)"
              />
              <Area
                type="monotone"
                dataKey="read"
                name="Read"
                stroke="#2563EB"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradRead)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Split: Upcoming Expiries + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Expiries Queue */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                Upcoming Expiries Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Priority clients expiring within 30 days
              </p>
            </div>
            <Link
              to="/contacts?filter=expiring30"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {expiringContacts.length === 0 ? (
              <div className="py-12 px-5 text-center">
                <Inbox className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">
                  {loading ? 'Loading upcoming expiries...' : 'No licences expiring in the next 30 days.'}
                </p>
              </div>
            ) : (
              expiringContacts.map((contact) => {
                const daysLeft = getDaysLeft(contact.expiryDate);
                return (
                  <div
                    key={contact._id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {contact.name}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-mono text-xs text-slate-500">
                          {contact.licenceNo}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="text-xs text-slate-500">
                          {formatDate(contact.expiryDate)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <DaysLeftBadge
                        daysLeft={daysLeft}
                        renewalStatus={contact.renewalStatus}
                      />
                      <button
                        onClick={() => handleQuickSend(contact)}
                        disabled={sendingId === contact._id || contact.optedOut}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium disabled:opacity-50 transition-colors"
                      >
                        {sendingId === contact._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        Send
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">
                Recent Activity Feed
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live delivery receipts and dispatches from Meta Cloud API
              </p>
            </div>
            <Link
              to="/logs"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              Inspect logs <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {recentLogs.length === 0 ? (
              <div className="py-12 px-5 text-center">
                <Inbox className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">
                  {loading ? 'Loading recent activity...' : 'No message activity yet.'}
                </p>
              </div>
            ) : (
              recentLogs.slice(0, 6).map((log) => (
                <div
                  key={log._id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 shrink-0">
                      <MessageStatusBadge status={log.status} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800 leading-snug">
                        <span className="font-medium">
                          {log.contactId?.name || 'Client'}
                        </span>{' '}
                        <span className="text-slate-500 text-xs">
                          ({formatPhoneDisplay(log.phone)})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {log.status === 'failed'
                          ? `Error ${log.errorCode || '—'}: ${log.errorReason || 'Send failed'}`
                          : `Template: ${log.templateName}`}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 whitespace-nowrap mt-0.5">
                    {formatRelativeTime(log.sentAt || log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

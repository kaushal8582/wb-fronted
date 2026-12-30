import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Copy,
  RefreshCw,
  Loader2,
  X,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
} from 'lucide-react';
import { getApiErrorMessage, messagesApi } from '../api/client.js';
import {
  copyToClipboard,
  formatDate,
  formatDateTime,
  formatFullDateTime,
  formatInrPrecise,
  formatPhoneDisplay,
  truncateWamid,
} from '../utils/format.js';
import { MessageStatusBadge } from '../components/StatusBadge.jsx';
import { useToast } from '../components/ToastContext.jsx';

const STATUS_FILTERS = ['', 'queued', 'sent', 'delivered', 'read', 'failed'];

export default function Logs() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [selectedLog, setSelectedLog] = useState(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 25 };
      if (statusFilter) params.status = statusFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();

      const res = await messagesApi.logs(params);
      setLogs(res.data?.data || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load message logs'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch, page, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleCopy = async (e, value, label = 'wamid') => {
    e?.stopPropagation();
    const ok = await copyToClipboard(value);
    if (ok) toast.success(`Copied ${label} to clipboard`);
  };

  const handleRetrySend = async (log) => {
    const contactId = log.contactId?._id || log.contactId;
    if (!contactId) {
      toast.error('Contact record not available for retry');
      return;
    }
    setRetrying(true);
    try {
      await messagesApi.sendReminder({
        contactId,
        templateName: log.templateName,
        category: log.category,
      });
      toast.success(`Retry sent to ${log.contactId?.name || log.phone}`);
      setSelectedLog(null);
      loadLogs();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Retry send failed'));
    } finally {
      setRetrying(false);
    }
  };

  const buildPayloadPreview = (log) => {
    const contact = log.contactId || {};
    return JSON.stringify(
      {
        to: log.phone,
        type: 'template',
        template: {
          name: log.templateName,
          category: log.category,
          params: [
            contact.name || 'Client',
            contact.licenceNo || '—',
            contact.expiryDate ? formatDate(contact.expiryDate) : '—',
          ],
        },
      },
      null,
      2
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
            Message History &amp; Live Logs
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Searchable Meta Cloud API audit trail, webhook delivery timelines, and per-message billing.
          </p>
        </div>
        <button
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Logs
        </button>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st || 'all'}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border capitalize transition-colors ${
                    active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st || 'All Statuses'}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search phone, wamid, or error..."
              className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3">Timestamp</th>
                <th className="py-3 px-3">Recipient</th>
                <th className="py-3 px-3">Sent From</th>
                <th className="py-3 px-3">Template &amp; wamid</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Error Code</th>
                <th className="py-3 pl-3 pr-5 text-right">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                    Loading logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center">
                    <ReceiptText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-600">No message logs found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Dispatched WhatsApp reminders will appear here with live webhook statuses.
                    </p>
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log._id}
                    onClick={() => setSelectedLog(log)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDateTime(log.sentAt || log.createdAt)}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-slate-900">
                        {log.contactId?.name || 'Client'}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatPhoneDisplay(log.phone)}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {log.fromDisplayNumber || log.fromPhoneNumberId || '—'}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="text-xs font-medium text-slate-800">
                        {log.templateName}
                      </div>
                      {log.wamid ? (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-[11px] text-slate-500">
                            {truncateWamid(log.wamid)}
                          </span>
                          <button
                            onClick={(e) => handleCopy(e, log.wamid)}
                            className="text-slate-400 hover:text-emerald-600 p-0.5 rounded"
                            title="Copy full wamid"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">No wamid</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <MessageStatusBadge status={log.status} />
                    </td>
                    <td className="py-3.5 px-3">
                      {log.errorCode || log.errorReason ? (
                        <span className="text-xs text-red-700 font-mono">
                          {log.errorCode || 'ERR'}
                          {log.errorReason && (
                            <span className="font-sans text-red-600 ml-1">
                              - {log.errorReason.slice(0, 36)}
                              {log.errorReason.length > 36 ? '…' : ''}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right text-xs font-medium text-slate-700 tabular-nums">
                      {formatInrPrecise(log.costInr ?? 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 text-xs text-slate-600">
            <span className="tabular-nums">
              Showing {logs.length} of {pagination.total} logs (Page {pagination.page}/{pagination.totalPages})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page >= pagination.totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Detail Drawer */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
          onClick={() => setSelectedLog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
          >
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <MessageStatusBadge status={selectedLog.status} />
                  {selectedLog.errorCode && (
                    <span className="font-mono text-xs font-semibold text-red-700">
                      • {selectedLog.errorCode}
                    </span>
                  )}
                </div>
                <h2 className="text-[17px] font-semibold text-slate-900 mt-2 truncate">
                  {selectedLog.contactId?.name || 'Client'}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatPhoneDisplay(selectedLog.phone)}
                </p>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              {/* wamid */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Meta Message ID (wamid)
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span className="font-mono text-xs text-slate-700 break-all">
                    {selectedLog.wamid || 'Not assigned'}
                  </span>
                  {selectedLog.wamid && (
                    <button
                      onClick={(e) => handleCopy(e, selectedLog.wamid)}
                      className="text-slate-400 hover:text-emerald-600 shrink-0"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Webhook Timeline */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Webhook Timeline
                </div>
                <div className="space-y-4 border-l-2 border-slate-200 pl-4 ml-1.5">
                  <div className="relative">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400 absolute -left-[22px] top-1 ring-4 ring-white" />
                    <div className="text-xs font-semibold text-slate-800">Queued</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatFullDateTime(selectedLog.createdAt)}
                    </div>
                  </div>
                  {selectedLog.sentAt && (
                    <div className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 absolute -left-[22px] top-1 ring-4 ring-white" />
                      <div className="text-xs font-semibold text-slate-800">
                        Sent to Meta Cloud API
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatFullDateTime(selectedLog.sentAt)}
                      </div>
                    </div>
                  )}
                  {(selectedLog.status === 'delivered' || selectedLog.status === 'read') && (
                    <div className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 absolute -left-[22px] top-1 ring-4 ring-white" />
                      <div className="text-xs font-semibold text-emerald-700">
                        Delivered
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatFullDateTime(selectedLog.updatedAt)}
                      </div>
                    </div>
                  )}
                  {selectedLog.status === 'read' && (
                    <div className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600 absolute -left-[22px] top-1 ring-4 ring-white" />
                      <div className="text-xs font-semibold text-blue-700">Read</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatFullDateTime(selectedLog.updatedAt)}
                      </div>
                    </div>
                  )}
                  {selectedLog.status === 'failed' && (
                    <div className="relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600 absolute -left-[22px] top-1 ring-4 ring-white" />
                      <div className="text-xs font-semibold text-red-700">
                        Failed {selectedLog.errorCode ? `— ${selectedLog.errorCode}` : ''}
                      </div>
                      <div className="text-xs text-red-600 mt-0.5 leading-snug">
                        {selectedLog.errorReason || 'Message could not be delivered.'}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Meta Details */}
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 min-w-0">
                  <div className="text-slate-500">Sent From</div>
                  <div className="font-semibold text-slate-800 mt-0.5 truncate tabular-nums">
                    {selectedLog.fromDisplayNumber || selectedLog.fromPhoneNumberId || '—'}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Category</div>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {selectedLog.category}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-slate-500">Message Cost</div>
                  <div className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                    {formatInrPrecise(selectedLog.costInr ?? 0)}
                  </div>
                </div>
              </div>

              {/* Payload Sent */}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Payload Sent
                </div>
                <pre className="bg-slate-900 text-slate-100 rounded-lg p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {buildPayloadPreview(selectedLog)}
                </pre>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                onClick={() => handleRetrySend(selectedLog)}
                disabled={retrying}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
              >
                {retrying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCw className="w-4 h-4" />
                )}
                Retry Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

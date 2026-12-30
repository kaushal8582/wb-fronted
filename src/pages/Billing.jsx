import { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  PlusCircle,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { billingApi, getApiErrorMessage } from '../api/client.js';
import {
  formatDateTime,
  formatInr,
  formatInrPrecise,
} from '../utils/format.js';
import Modal from '../components/Modal.jsx';
import { useToast } from '../components/ToastContext.jsx';

const TX_FILTERS = ['', 'TOPUP', 'MESSAGE_DEBIT', 'REFUND'];
const PRESET_AMOUNTS = [500, 1000, 2500, 5000];

export default function Billing() {
  const toast = useToast();
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Add Credits Modal
  const [topupOpen, setTopupOpen] = useState(false);
  const [amountInr, setAmountInr] = useState('1000');
  const [referenceId, setReferenceId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 25 };
      if (typeFilter) params.type = typeFilter;

      const [sumRes, txRes] = await Promise.all([
        billingApi.summary(),
        billingApi.transactions(params),
      ]);

      setSummary(sumRes.data);
      setTransactions(txRes.data?.data || []);
      setPagination(txRes.data?.pagination || { total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load billing details'));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, page, toast]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const handleTopup = async (e) => {
    e.preventDefault();
    const num = Number(amountInr);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Please enter a valid positive amount');
      return;
    }

    setSubmitting(true);
    try {
      await billingApi.topup({
        amountInr: num,
        referenceId: referenceId.trim() || undefined,
        note: note.trim() || 'Manual credit top-up',
      });
      toast.success(`Added ${formatInr(num)} to credit balance`);
      setTopupOpen(false);
      setReferenceId('');
      setNote('');
      setPage(1);
      loadBilling();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to add credits'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
            Payments &amp; Credits
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Prepaid WhatsApp conversation balance, Meta India rate card, and itemized debit ledger.
          </p>
        </div>
        <button
          onClick={() => setTopupOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium transition-colors"
        >
          <PlusCircle className="w-4 h-4" />
          Add Credits
        </button>
      </div>

      {/* Balance Hero Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-emerald-600" />
          </div>
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Current Credit Balance
            </div>
            <div className="text-[32px] font-semibold text-slate-900 leading-tight mt-1 tabular-nums">
              {formatInr(summary?.currentBalance ?? 0)}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Monthly spend: <span className="font-medium text-slate-800">{formatInr(summary?.monthlySpend ?? 0)}</span> •{' '}
              {(summary?.totalSent ?? 0).toLocaleString('en-IN')} messages sent
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 lg:min-w-[420px]">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-4 py-3">
            <div className="text-[11px] text-slate-500">Messaging Tier</div>
            <div className="text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">
              1,000 / 24h
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-4 py-3">
            <div className="text-[11px] text-slate-500">Quality Rating</div>
            <div className="text-sm font-semibold text-emerald-700 mt-0.5">
              High - Green
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-4 py-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-slate-500">Est. Utility Msgs</div>
            <div className="text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">
              {Math.max(0, Math.floor((summary?.currentBalance ?? 0) / 0.115)).toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      {/* India Rate Card Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-emerald-200 p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
              Utility Templates
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">₹0.115</span>
            <span className="text-xs text-slate-500">/ msg</span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            FSSAI renewal alerts &amp; expiry reminders (India rate)
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Marketing Templates
            </span>
            <Sparkles className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">₹0.8631</span>
            <span className="text-xs text-slate-500">/ msg</span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            Promotional offers &amp; compliance service bundles
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
              Service Replies (24h)
            </span>
            <MessageSquare className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-2xl font-semibold text-slate-900">Free</span>
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            First 1,000 customer service conversations / month
          </p>
        </div>
      </div>

      {/* Transaction Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-slate-900">
            Transaction &amp; Usage Ledger
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {TX_FILTERS.map((t) => {
              const active = typeFilter === t;
              return (
                <button
                  key={t || 'all'}
                  onClick={() => {
                    setTypeFilter(t);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t || 'ALL'}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-5 pr-3">Date</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Reference ID &amp; Note</th>
                <th className="py-3 px-3 text-right">Amount (₹)</th>
                <th className="py-3 pl-3 pr-5 text-right">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                    Loading transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center">
                    <Wallet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-600">No transactions yet</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Add credits or dispatch automated reminders to build your ledger.
                    </p>
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isDebit = tx.type === 'MESSAGE_DEBIT';
                  const isTopup = tx.type === 'TOPUP';
                  const Icon = isDebit ? ArrowDownRight : isTopup ? ArrowUpRight : RotateCcw;
                  const badgeCls = isDebit
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : isTopup
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200';

                  return (
                    <tr key={tx._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pl-5 pr-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium border ${badgeCls}`}
                        >
                          <Icon className="w-3 h-3" />
                          {tx.type}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-mono text-xs text-slate-700">
                          {tx.referenceId || '—'}
                        </div>
                        {tx.note && (
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-md">
                            {tx.note}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right text-xs font-semibold tabular-nums whitespace-nowrap ${
                          isDebit ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {isDebit ? '-' : '+'}
                        {formatInrPrecise(tx.amountInr)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                        {formatInr(tx.balanceAfter)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 text-xs text-slate-600">
            <span className="tabular-nums">
              Page {pagination.page} of {pagination.totalPages}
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

      {/* Add Credits Modal */}
      <Modal
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        title="Add Prepaid Credits"
        subtitle="Record a manual credit top-up in the INR ledger."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleTopup} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Amount (₹ INR) *
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={amountInr}
              onChange={(e) => setAmountInr(e.target.value)}
              className="w-full h-10 px-3 text-sm font-semibold tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
            <div className="flex gap-2 mt-2">
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInr(String(amt))}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-colors tabular-nums ${
                    Number(amountInr) === amt
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  +₹{amt.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Payment Reference ID (optional)
            </label>
            <input
              type="text"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              placeholder="e.g. pay_P8xK2mQ9vL1nR4"
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="UPI / Bank transfer top-up"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setTopupOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Add Credits
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

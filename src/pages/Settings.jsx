import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Zap,
  Copy,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Webhook,
  Save,
  Lock,
  Plus,
  Pencil,
  Trash2,
  Tag,
  Image as ImageIcon,
  Phone,
  Star,
  MessageSquareText,
  RotateCcw,
} from 'lucide-react';
import {
  API_BASE_URL,
  getApiErrorMessage,
  settingsApi,
} from '../api/client.js';
import { copyToClipboard, formatFullDateTime } from '../utils/format.js';
import Modal from '../components/Modal.jsx';
import { useToast } from '../components/ToastContext.jsx';

const EMPTY_PLAN_FORM = {
  label: '',
  durationYears: '',
  priceInr: '',
  note: '',
  isActive: true,
};

const EMPTY_PHONE_FORM = {
  label: '',
  displayPhoneNumber: '',
  phoneNumberId: '',
  isDefault: false,
};

const DEFAULT_AUTO_REPLIES = {
  pricingHeader: 'Here are our FSSAI License Renewal Plans:',
  pricingFooter: 'How would you like to proceed?',
  pricingEmptyText: 'Please contact our team for the latest FSSAI renewal pricing.',
  docsButtonTitle: 'Required Documents',
  docsReplyText:
    'Please share the following documents for your FSSAI License Renewal:\n1. Existing FSSAI License copy\n2. Aadhaar & PAN card\n3. Passport-size photo\n4. Address proof (electricity bill / rent agreement)\n\nYou can reply directly here with the documents or photos.',
  renewButtonTitle: 'Start Renewal',
  renewReplyText:
    'Thank you! Our FSSAI compliance team has received your renewal request and will contact you shortly to complete the process.',
};

function formatPricingPreview(plans, autoReplies = DEFAULT_AUTO_REPLIES) {
  const activePlans = (plans || []).filter((p) => p && p.isActive !== false);
  if (activePlans.length === 0) {
    return autoReplies.pricingEmptyText || DEFAULT_AUTO_REPLIES.pricingEmptyText;
  }
  const lines = activePlans.map((plan) => {
    const price = Number(plan.priceInr || 0).toLocaleString('en-IN');
    const note = plan.note && plan.note.trim() ? ` (${plan.note.trim()})` : '';
    return `• ${plan.label}: ₹${price}${note}`;
  });
  const parts = [];
  if (autoReplies.pricingHeader?.trim()) parts.push(autoReplies.pricingHeader.trim());
  parts.push(...lines);
  if (autoReplies.pricingFooter?.trim()) {
    parts.push('');
    parts.push(autoReplies.pricingFooter.trim());
  }
  return parts.join('\n');
}

export default function Settings() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const [form, setForm] = useState({
    phoneNumberId: '',
    wabaId: '',
    accessToken: '',
    webhookVerifyToken: '',
    defaultHeaderImageUrl: '',
    dailyLimit: 250,
    sendTime: '10:00',
  });
  const [hasAccessToken, setHasAccessToken] = useState(false);

  // Pricing Plans state
  const [pricingPlans, setPricingPlans] = useState([]);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);
  const [savingPlan, setSavingPlan] = useState(false);
  const [togglingPlanId, setTogglingPlanId] = useState(null);

  // Connected Phone Numbers state
  const [phoneNumbers, setPhoneNumbers] = useState([]);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneForm, setPhoneForm] = useState(EMPTY_PHONE_FORM);
  const [savingPhone, setSavingPhone] = useState(false);
  const [busyPhoneId, setBusyPhoneId] = useState(null);

  // Auto-Reply Messages & Buttons state
  const [autoReplies, setAutoReplies] = useState(DEFAULT_AUTO_REPLIES);
  const [savingAutoReplies, setSavingAutoReplies] = useState(false);

  const webhookUrl = `${API_BASE_URL.replace(/\/$/, '')}/webhook`;

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await settingsApi.get();
      const s = res.data || {};
      setForm({
        phoneNumberId: s.phoneNumberId || '',
        wabaId: s.wabaId || '',
        accessToken: '',
        webhookVerifyToken: s.webhookVerifyToken || '',
        defaultHeaderImageUrl: s.defaultHeaderImageUrl || '',
        dailyLimit: s.dailyLimit ?? 250,
        sendTime: s.sendTime || '10:00',
      });
      setHasAccessToken(Boolean(s.hasAccessToken));
      setPricingPlans(Array.isArray(s.pricingPlans) ? s.pricingPlans : []);
      setPhoneNumbers(Array.isArray(s.phoneNumbers) ? s.phoneNumbers : []);
      setAutoReplies({ ...DEFAULT_AUTO_REPLIES, ...(s.autoReplies || {}) });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load settings'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const previewText = useMemo(
    () => formatPricingPreview(pricingPlans, autoReplies),
    [pricingPlans, autoReplies]
  );

  const handleSaveAutoReplies = async (e) => {
    e.preventDefault();
    setSavingAutoReplies(true);
    try {
      const res = await settingsApi.updateAutoReplies(autoReplies);
      if (res.data?.autoReplies) {
        setAutoReplies({ ...DEFAULT_AUTO_REPLIES, ...res.data.autoReplies });
      }
      toast.success('Auto-reply messages & buttons saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save auto-reply settings'));
    } finally {
      setSavingAutoReplies(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        phoneNumberId: form.phoneNumberId,
        wabaId: form.wabaId,
        webhookVerifyToken: form.webhookVerifyToken,
        defaultHeaderImageUrl: form.defaultHeaderImageUrl,
        dailyLimit: Number(form.dailyLimit),
        sendTime: form.sendTime,
      };
      if (form.accessToken.trim()) {
        payload.accessToken = form.accessToken.trim();
      }
      const res = await settingsApi.update(payload);
      setHasAccessToken(Boolean(res.data?.hasAccessToken));
      setForm((prev) => ({ ...prev, accessToken: '' }));
      toast.success('WhatsApp settings saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save settings'));
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    const started = performance.now();
    try {
      const res = await settingsApi.testConnection();
      const latencyMs = Math.round(performance.now() - started);
      setTestResult({ ...res.data, latencyMs });
      toast.success('Connected to Meta WhatsApp Cloud API');
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Meta connection failed');
      setTestResult({ ok: false, error: msg, checkedAt: new Date().toISOString() });
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  };

  const handleCopy = async (text, label) => {
    const ok = await copyToClipboard(text);
    if (ok) toast.success(`${label} copied`);
  };

  // Pricing Plan Handlers
  const openAddPlanModal = () => {
    setEditingPlan(null);
    setPlanForm(EMPTY_PLAN_FORM);
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan) => {
    setEditingPlan(plan);
    setPlanForm({
      label: plan.label || '',
      durationYears: plan.durationYears ?? '',
      priceInr: plan.priceInr ?? '',
      note: plan.note || '',
      isActive: plan.isActive !== false,
    });
    setPlanModalOpen(true);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const payload = {
        label: planForm.label.trim(),
        durationYears: planForm.durationYears === '' ? null : Number(planForm.durationYears),
        priceInr: Number(planForm.priceInr),
        note: planForm.note.trim(),
        isActive: Boolean(planForm.isActive),
      };

      let res;
      if (editingPlan?._id) {
        res = await settingsApi.updatePricing(editingPlan._id, payload);
        toast.success('Pricing plan updated');
      } else {
        res = await settingsApi.addPricing(payload);
        toast.success('Pricing plan added');
      }

      setPricingPlans(res.data?.pricingPlans || []);
      setPlanModalOpen(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save pricing plan'));
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanActive = async (plan) => {
    setTogglingPlanId(plan._id);
    try {
      const res = await settingsApi.updatePricing(plan._id, {
        isActive: !plan.isActive,
      });
      setPricingPlans(res.data?.pricingPlans || []);
      toast.success(`Plan ${!plan.isActive ? 'enabled' : 'paused'}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to toggle plan'));
    } finally {
      setTogglingPlanId(null);
    }
  };

  const handleDeletePlan = async (plan) => {
    if (!window.confirm(`Delete "${plan.label}"?`)) return;
    try {
      const res = await settingsApi.deletePricing(plan._id);
      setPricingPlans(res.data?.pricingPlans || []);
      toast.success('Pricing plan deleted');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete pricing plan'));
    }
  };

  // Phone Numbers Handlers
  const handleAddPhone = async (e) => {
    e.preventDefault();
    setSavingPhone(true);
    try {
      const res = await settingsApi.addPhoneNumber({
        label: phoneForm.label.trim() || 'Primary',
        displayPhoneNumber: phoneForm.displayPhoneNumber.trim(),
        phoneNumberId: phoneForm.phoneNumberId.trim(),
        isDefault: Boolean(phoneForm.isDefault),
      });
      setPhoneNumbers(res.data?.phoneNumbers || []);
      if (res.data?.phoneNumber?.isDefault) {
        setForm((prev) => ({
          ...prev,
          phoneNumberId: res.data.phoneNumber.phoneNumberId,
        }));
      }
      setPhoneModalOpen(false);
      setPhoneForm(EMPTY_PHONE_FORM);
      toast.success('Sender phone number added');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to add phone number'));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleSetDefaultPhone = async (phoneNumberId) => {
    setBusyPhoneId(phoneNumberId);
    try {
      const res = await settingsApi.setDefaultPhoneNumber(phoneNumberId);
      setPhoneNumbers(res.data?.phoneNumbers || []);
      setForm((prev) => ({ ...prev, phoneNumberId }));
      toast.success('Default sender updated');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update default sender'));
    } finally {
      setBusyPhoneId(null);
    }
  };

  const handleDeletePhone = async (item) => {
    if (!window.confirm(`Remove sender "${item.displayPhoneNumber}"?`)) return;
    setBusyPhoneId(item.phoneNumberId);
    try {
      const res = await settingsApi.deletePhoneNumber(item.phoneNumberId);
      const updated = res.data?.phoneNumbers || [];
      setPhoneNumbers(updated);
      const def = updated.find((n) => n.isDefault);
      if (def) {
        setForm((prev) => ({ ...prev, phoneNumberId: def.phoneNumberId }));
      }
      toast.success('Sender phone number removed');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove phone number'));
    } finally {
      setBusyPhoneId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
          WhatsApp Connection &amp; Settings
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure Meta WhatsApp Cloud API (v25.0) credentials, webhook verification, and dynamic renewal pricing plans.
        </p>
      </div>

      {/* Credentials Card */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              WhatsApp Cloud API Credentials
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Per-workspace Graph API v25.0 credentials stored securely in MongoDB.
            </p>
          </div>
          {testResult && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                testResult.ok
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
              {testResult.ok ? `200 OK • ${testResult.latencyMs}ms` : 'Connection Failed'}
            </span>
          )}
        </div>

        <div className="p-6 space-y-5">
          {loading ? (
            <div className="py-8 text-center text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
              Loading settings...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Phone Number ID
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.phoneNumberId}
                      onChange={(e) =>
                        setForm({ ...form, phoneNumberId: e.target.value })
                      }
                      placeholder="1587473941096442"
                      className="flex-1 h-10 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(form.phoneNumberId, 'Phone Number ID')}
                      className="px-2.5 h-10 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500"
                      title="Copy Phone Number ID"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Messaging Account ID (WABA ID)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.wabaId}
                      onChange={(e) => setForm({ ...form, wabaId: e.target.value })}
                      placeholder="1172491318864302"
                      className="flex-1 h-10 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(form.wabaId, 'WABA ID')}
                      className="px-2.5 h-10 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500"
                      title="Copy WABA ID"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    System User Access Token
                  </label>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      hasAccessToken
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {hasAccessToken ? 'Saved (AES-256 encrypted)' : 'Not configured'}
                  </span>
                </div>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    value={form.accessToken}
                    onChange={(e) => setForm({ ...form, accessToken: e.target.value })}
                    placeholder={
                      hasAccessToken
                        ? '•••••••••••••••• (leave blank to keep current token)'
                        : 'Paste Meta System User Access Token (EAAG...)'
                    }
                    className="w-full h-10 pl-9 pr-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Encrypted at rest with AES-256-GCM on the server and never returned to the browser.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Default Template Header Image URL (optional)
                </label>
                <div className="relative">
                  <ImageIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={form.defaultHeaderImageUrl}
                    onChange={(e) =>
                      setForm({ ...form, defaultHeaderImageUrl: e.target.value })
                    }
                    placeholder="https://example.com/fssai-banner.jpg"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Used automatically when sending image-header renewal templates if no per-send URL is supplied.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Daily Sending Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={form.dailyLimit}
                    onChange={(e) => setForm({ ...form, dailyLimit: e.target.value })}
                    className="w-full h-10 px-3 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Scheduler Send Time (IST)
                  </label>
                  <input
                    type="time"
                    value={form.sendTime}
                    onChange={(e) => setForm({ ...form, sendTime: e.target.value })}
                    className="w-full h-10 px-3 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>
              </div>

              {testResult && (
                <div
                  className={`rounded-lg border p-4 text-xs space-y-1.5 ${
                    testResult.ok
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-red-50/70 border-red-200 text-red-800'
                  }`}
                >
                  {testResult.ok ? (
                    <>
                      <div className="font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        {testResult.message}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-emerald-800">
                        <div>
                          <span className="text-emerald-600">Number:</span>{' '}
                          <span className="font-mono">{testResult.phone?.displayPhoneNumber || '—'}</span>
                        </div>
                        <div>
                          <span className="text-emerald-600">Verified:</span>{' '}
                          {testResult.phone?.verifiedName || '—'}
                        </div>
                        <div>
                          <span className="text-emerald-600">Quality:</span>{' '}
                          {testResult.phone?.qualityRating || '—'}
                        </div>
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        Templates synced: {testResult.templateCount ?? '—'} • Checked:{' '}
                        {formatFullDateTime(testResult.checkedAt)}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-red-600" />
                        Connection check failed
                      </div>
                      <div>{testResult.error}</div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-sm font-medium disabled:opacity-60 transition-colors"
          >
            {testing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
            Test Connection
          </button>

          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Settings
          </button>
        </div>
      </form>

      {/* Connected Phone Numbers Card */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <Phone className="w-4 h-4 text-emerald-600" />
              Connected Phone Numbers
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect multiple WhatsApp sender numbers under this WABA and pick your default sender.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPhoneForm(EMPTY_PHONE_FORM);
              setPhoneModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-xs font-medium transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Phone Number
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-6 pr-3">Label</th>
                <th className="py-3 px-3">Display Number</th>
                <th className="py-3 px-3">Phone Number ID</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {phoneNumbers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-6 text-center">
                    <Phone className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-600">
                      No sender numbers added yet
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click &ldquo;+ Add Phone Number&rdquo; to register your sender numbers (e.g. Sales, Renewals).
                    </p>
                  </td>
                </tr>
              ) : (
                phoneNumbers.map((num) => (
                  <tr
                    key={num.phoneNumberId}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-3.5 pl-6 pr-3 font-medium text-slate-900">
                      {num.label || 'Primary'}
                    </td>
                    <td className="py-3.5 px-3 text-slate-700 tabular-nums">
                      {num.displayPhoneNumber}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600">
                        {num.phoneNumberId}
                        <button
                          type="button"
                          onClick={() => handleCopy(num.phoneNumberId, 'Phone Number ID')}
                          className="text-slate-400 hover:text-emerald-600"
                          title="Copy Phone Number ID"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      {num.isDefault ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                          Default
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Secondary</span>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 pr-6">
                      <div className="flex items-center justify-end gap-2">
                        {!num.isDefault && (
                          <button
                            type="button"
                            disabled={busyPhoneId === num.phoneNumberId}
                            onClick={() => handleSetDefaultPhone(num.phoneNumberId)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50"
                          >
                            Set as Default
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={
                            busyPhoneId === num.phoneNumberId ||
                            phoneNumbers.length <= 1
                          }
                          onClick={() => handleDeletePhone(num)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-35 disabled:cursor-not-allowed"
                          title={
                            phoneNumbers.length <= 1
                              ? 'Cannot delete the last remaining number'
                              : 'Delete phone number'
                          }
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dynamic Pricing Plans + Live WhatsApp Preview */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-emerald-600" />
              Pricing Plans (WhatsApp Auto-Reply)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live renewal prices sent automatically when a customer taps <span className="font-medium text-slate-700">See Pricing</span> on WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddPlanModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-xs font-medium transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Plan
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-5 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
          {/* Table */}
          <div className="xl:col-span-3 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-5 pr-3">Label</th>
                  <th className="py-3 px-3">Duration</th>
                  <th className="py-3 px-3 text-right">Price (₹)</th>
                  <th className="py-3 px-3">Note</th>
                  <th className="py-3 px-3 text-center">Active</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pricingPlans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-5 text-center">
                      <Tag className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-600">
                        No pricing plans added yet
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Click &ldquo;+ Add Plan&rdquo; to configure plans (e.g., 1 Year - ₹400, 2 Year - ₹500).
                      </p>
                    </td>
                  </tr>
                ) : (
                  pricingPlans.map((plan) => (
                    <tr
                      key={plan._id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        plan.isActive === false ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 font-medium text-slate-900">
                        {plan.label}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 tabular-nums">
                        {plan.durationYears ? `${plan.durationYears} yr` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right text-xs font-semibold text-slate-900 tabular-nums">
                        ₹{Number(plan.priceInr || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 max-w-[140px] truncate">
                        {plan.note || '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={plan.isActive !== false}
                          disabled={togglingPlanId === plan._id}
                          onClick={() => handleTogglePlanActive(plan)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                            plan.isActive !== false ? 'bg-[#10B981]' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                              plan.isActive !== false ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPlanModal(plan)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            title="Edit plan"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePlan(plan)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50"
                            title="Delete plan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Live WhatsApp Message Preview */}
          <div className="xl:col-span-2 whatsapp-wallpaper p-5 flex flex-col justify-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-2.5">
              Live WhatsApp Preview (on &ldquo;See Pricing&rdquo;)
            </div>
            <div className="bg-white rounded-xl rounded-tl-sm shadow-sm border border-slate-200/80 overflow-hidden max-w-sm">
              <div className="px-3.5 py-3 text-[13px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                {previewText}
              </div>
              <div className="px-3.5 pb-2 flex justify-end text-[10px] text-slate-400">
                10:02 AM
              </div>
              <div className="border-t border-slate-100 divide-y divide-slate-100">
                <div className="py-2.5 text-center text-xs font-medium text-[#00A5F4]">
                  {autoReplies.docsButtonTitle || DEFAULT_AUTO_REPLIES.docsButtonTitle}
                </div>
                <div className="py-2.5 text-center text-xs font-medium text-[#00A5F4]">
                  {autoReplies.renewButtonTitle || DEFAULT_AUTO_REPLIES.renewButtonTitle}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customize Auto-Reply Buttons & Messages */}
      <form
        onSubmit={handleSaveAutoReplies}
        className="bg-white rounded-xl border border-slate-200 overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-emerald-600" />
              Customize Interactive Buttons &amp; Auto-Replies
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Edit the pricing intro/outro text, both WhatsApp reply button labels (max 20 chars), and the messages sent when tapped.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAutoReplies(DEFAULT_AUTO_REPLIES)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Pricing Intro / Outro / Empty Fallback */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pricing Message Header
              </label>
              <input
                type="text"
                value={autoReplies.pricingHeader}
                onChange={(e) =>
                  setAutoReplies({ ...autoReplies, pricingHeader: e.target.value })
                }
                placeholder="Here are our FSSAI License Renewal Plans:"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pricing Message Footer
              </label>
              <input
                type="text"
                value={autoReplies.pricingFooter}
                onChange={(e) =>
                  setAutoReplies({ ...autoReplies, pricingFooter: e.target.value })
                }
                placeholder="How would you like to proceed?"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Fallback Message (when no pricing plans are active)
            </label>
            <input
              type="text"
              value={autoReplies.pricingEmptyText}
              onChange={(e) =>
                setAutoReplies({ ...autoReplies, pricingEmptyText: e.target.value })
              }
              placeholder="Please contact our team for the latest FSSAI renewal pricing."
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          {/* Two Interactive Buttons + Their Reply Texts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
            {/* Button 1: DOCS_REQUIRED */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Button 1 <span className="font-mono text-[10px] text-slate-400 ml-1">(DOCS_REQUIRED)</span>
                </span>
                <span
                  className={`text-[11px] tabular-nums ${
                    autoReplies.docsButtonTitle.length >= 20
                      ? 'text-red-600 font-medium'
                      : 'text-slate-400'
                  }`}
                >
                  {autoReplies.docsButtonTitle.length}/20
                </span>
              </div>
              <input
                type="text"
                required
                maxLength={20}
                value={autoReplies.docsButtonTitle}
                onChange={(e) =>
                  setAutoReplies({ ...autoReplies, docsButtonTitle: e.target.value })
                }
                placeholder="Required Documents"
                className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Reply message sent when customer taps Button 1:
                </label>
                <textarea
                  rows={5}
                  required
                  value={autoReplies.docsReplyText}
                  onChange={(e) =>
                    setAutoReplies({ ...autoReplies, docsReplyText: e.target.value })
                  }
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-y leading-relaxed"
                />
              </div>
            </div>

            {/* Button 2: PROCEED_RENEW */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Button 2 <span className="font-mono text-[10px] text-slate-400 ml-1">(PROCEED_RENEW)</span>
                </span>
                <span
                  className={`text-[11px] tabular-nums ${
                    autoReplies.renewButtonTitle.length >= 20
                      ? 'text-red-600 font-medium'
                      : 'text-slate-400'
                  }`}
                >
                  {autoReplies.renewButtonTitle.length}/20
                </span>
              </div>
              <input
                type="text"
                required
                maxLength={20}
                value={autoReplies.renewButtonTitle}
                onChange={(e) =>
                  setAutoReplies({ ...autoReplies, renewButtonTitle: e.target.value })
                }
                placeholder="Start Renewal"
                className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Reply message sent when customer taps Button 2:
                </label>
                <textarea
                  rows={5}
                  required
                  value={autoReplies.renewReplyText}
                  onChange={(e) =>
                    setAutoReplies({ ...autoReplies, renewReplyText: e.target.value })
                  }
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-y leading-relaxed"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
          <button
            type="submit"
            disabled={savingAutoReplies || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60 transition-colors"
          >
            {savingAutoReplies ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Auto-Replies
          </button>
        </div>
      </form>

      {/* Webhook Setup Card */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <Webhook className="w-4 h-4 text-emerald-600" />
              Webhook Setup
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Receives real-time sent, delivered, read, failed events, and interactive button taps.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            HMAC Verified
          </span>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Webhook Callback URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrl}
                className="flex-1 h-10 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
              <button
                type="button"
                onClick={() => handleCopy(webhookUrl, 'Webhook URL')}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy URL
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Webhook Verify Token
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={form.webhookVerifyToken || '—'}
                className="flex-1 h-10 px-3 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
              />
              <button
                type="button"
                onClick={() => handleCopy(form.webhookVerifyToken, 'Verify Token')}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-500">Subscribed fields:</span>
            <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
              messages
            </code>
            <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
              message_template_status_update
            </code>
          </div>
        </div>
      </div>

      {/* Add Phone Number Modal */}
      <Modal
        open={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        title="Add Sender Phone Number"
        subtitle="Add another WhatsApp Business number connected under your WABA."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddPhone} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Label *
            </label>
            <input
              type="text"
              required
              value={phoneForm.label}
              onChange={(e) => setPhoneForm({ ...phoneForm, label: e.target.value })}
              placeholder="e.g. Renewals, Sales, Support"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Display Phone Number *
            </label>
            <input
              type="text"
              required
              value={phoneForm.displayPhoneNumber}
              onChange={(e) =>
                setPhoneForm({ ...phoneForm, displayPhoneNumber: e.target.value })
              }
              placeholder="e.g. +91 85400 33552"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Meta Phone Number ID *
            </label>
            <input
              type="text"
              required
              value={phoneForm.phoneNumberId}
              onChange={(e) =>
                setPhoneForm({ ...phoneForm, phoneNumberId: e.target.value })
              }
              placeholder="e.g. 1587473941096442"
              className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={phoneForm.isDefault}
              onChange={(e) =>
                setPhoneForm({ ...phoneForm, isDefault: e.target.checked })
              }
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Set as default sender number
          </label>
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setPhoneModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPhone}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
            >
              {savingPhone && <Loader2 className="w-4 h-4 animate-spin" />}
              Add Number
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Pricing Plan Modal */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? 'Edit Pricing Plan' : 'Add Pricing Plan'}
        subtitle="Displayed live in WhatsApp when a client taps See Pricing."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Plan Label *
            </label>
            <input
              type="text"
              required
              value={planForm.label}
              onChange={(e) => setPlanForm({ ...planForm, label: e.target.value })}
              placeholder="e.g. 1 Year Renewal"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Duration (Years)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={planForm.durationYears}
                onChange={(e) =>
                  setPlanForm({ ...planForm, durationYears: e.target.value })
                }
                placeholder="e.g. 1"
                className="w-full h-9 px-3 text-sm tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Price (₹ INR) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={planForm.priceInr}
                onChange={(e) => setPlanForm({ ...planForm, priceInr: e.target.value })}
                placeholder="e.g. 400"
                className="w-full h-9 px-3 text-sm tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Note (optional)
            </label>
            <input
              type="text"
              value={planForm.note}
              onChange={(e) => setPlanForm({ ...planForm, note: e.target.value })}
              placeholder="e.g. Govt fees extra"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={planForm.isActive}
              onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Active (included in WhatsApp pricing reply)
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPlan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
            >
              {savingPlan && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingPlan ? 'Save Plan' : 'Add Plan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

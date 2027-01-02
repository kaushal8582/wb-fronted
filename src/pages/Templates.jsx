import { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Image as ImageIcon,
  Video,
  FileText,
  CornerUpLeft,
  ExternalLink,
  Phone,
  Copy,
  Eye,
  Code2,
} from 'lucide-react';
import {
  getApiErrorMessage,
  messagesApi,
  settingsApi,
} from '../api/client.js';
import { copyToClipboard } from '../utils/format.js';
import AutoReplyBuilder, {
  DEFAULT_AUTO_REPLIES,
  normalizeAutoReplies,
} from '../components/AutoReplyBuilder.jsx';
import { useToast } from '../components/ToastContext.jsx';

const DEFAULT_TEMPLATES = [
  {
    name: 'hindi_template_name',
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    id: null,
    components: [
      {
        type: 'BODY',
        text: 'नमस्ते {{1}},\n\nआपका FSSAI Food Business License (लाइसेंस नंबर: {{2}}) दिनांक {{3}} को एक्सपायर हो रहा है।\n\n*रोजाना ₹100* की लेट पेनल्टी से बचने के लिए इसे तुरंत रिन्यू करवा लें।\n\nधन्यवाद,\nDeepak Gupta / FSS Services',
      },
    ],
  },
];

const SEND_TIME_OPTIONS = ['09:00', '10:00', '11:30', '14:00', '16:00', '18:00'];

const PARAM_LABELS = {
  1: 'Client Name',
  2: 'FSSAI Licence No',
  3: 'Expiry Date',
};

function formatTime12h(hhmm) {
  const [h, m] = String(hhmm || '10:00').split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${String(m || 0).padStart(2, '0')} ${suffix} IST`;
}

function extractBodyVariables(text) {
  const found = new Set();
  const matches = String(text || '').matchAll(/\{\{(\d+)\}\}/g);
  for (const m of matches) {
    found.add(Number(m[1]));
  }
  return Array.from(found).sort((a, b) => a - b);
}

// Renders WhatsApp *bold* segments AND {{n}} variable pills (or sample values)
function renderFormattedSegment(segment, keyPrefix, sampleValues, useSamples) {
  const parts = String(segment || '').split(/(\{\{\d+\}\})/g);
  return parts.map((part, idx) => {
    const varMatch = part.match(/^\{\{(\d+)\}\}$/);
    if (varMatch) {
      const varIdx = Number(varMatch[1]) - 1;
      const sample = sampleValues?.[varIdx];
      if (useSamples && sample) {
        return (
          <span
            key={`${keyPrefix}-${idx}`}
            className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-emerald-200/70 text-emerald-950 font-medium text-[12.5px]"
          >
            {sample}
          </span>
        );
      }
      return (
        <span
          key={`${keyPrefix}-${idx}`}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-emerald-200/80 text-emerald-950 font-mono text-[12px] font-medium"
        >
          {part}
        </span>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

function renderTemplateBody(text, sampleValues = [], useSamples = false) {
  const boldSplit = String(text || '').split(/(\*[^*\n]+\*)/g);
  return boldSplit.map((chunk, idx) => {
    if (chunk.startsWith('*') && chunk.endsWith('*') && chunk.length > 2) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {renderFormattedSegment(chunk.slice(1, -1), `b-${idx}`, sampleValues, useSamples)}
        </strong>
      );
    }
    return (
      <span key={idx}>
        {renderFormattedSegment(chunk, `t-${idx}`, sampleValues, useSamples)}
      </span>
    );
  });
}

function Toggle({ checked, disabled, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50 ${
        checked ? 'bg-[#10B981]' : 'bg-slate-200'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function HeaderPreview({ header }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!header) return null;

  const format = String(header.format || 'TEXT').toUpperCase();
  const handleUrl = header.example?.header_handle?.[0];

  if (format === 'IMAGE') {
    return (
      <div className="rounded-lg overflow-hidden bg-slate-200/70 border border-black/5 mb-2">
        {handleUrl && !imgFailed ? (
          <img
            src={handleUrl}
            alt="Template header"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full max-h-56 object-cover block"
          />
        ) : (
          <div className="h-36 flex flex-col items-center justify-center gap-1.5 text-slate-500 bg-slate-100">
            <ImageIcon className="w-7 h-7 text-slate-400" />
            <span className="text-[11px] font-medium">
              {imgFailed ? 'Header image preview unavailable (CDN link expired)' : 'IMAGE Header'}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (format === 'VIDEO') {
    return (
      <div className="h-32 rounded-lg bg-slate-800/90 text-white flex flex-col items-center justify-center gap-1.5 mb-2">
        <Video className="w-7 h-7 text-slate-200" />
        <span className="text-[11px] font-medium">VIDEO Header</span>
      </div>
    );
  }

  if (format === 'DOCUMENT') {
    return (
      <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/70 border border-black/5 mb-2">
        <div className="w-9 h-9 rounded-md bg-emerald-100 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4 text-emerald-700" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-800 truncate">Document Header</div>
          <div className="text-[11px] text-slate-500">PDF attachment</div>
        </div>
      </div>
    );
  }

  if (format === 'TEXT' && header.text) {
    return (
      <div className="text-[14px] font-semibold text-slate-900 mb-1.5 leading-snug">
        {header.text}
      </div>
    );
  }

  return null;
}

function StatusPill({ status }) {
  const s = String(status || 'UNKNOWN').toUpperCase();
  const styles =
    s === 'APPROVED'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : s === 'REJECTED' || s === 'DISABLED'
      ? 'bg-red-50 text-red-700 border-red-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  const Icon = s === 'APPROVED' ? CheckCircle2 : s === 'REJECTED' ? AlertCircle : Clock;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border shrink-0 ${styles}`}
    >
      <Icon className="w-3 h-3" />
      {s}
    </span>
  );
}

function ButtonIcon({ type }) {
  const t = String(type || '').toUpperCase();
  if (t === 'URL') return <ExternalLink className="w-3.5 h-3.5" />;
  if (t === 'PHONE_NUMBER') return <Phone className="w-3.5 h-3.5" />;
  if (t === 'COPY_CODE') return <Copy className="w-3.5 h-3.5" />;
  return <CornerUpLeft className="w-3.5 h-3.5" />;
}

export default function Templates() {
  const toast = useToast();
  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [syncedFromMeta, setSyncedFromMeta] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showSampleValues, setShowSampleValues] = useState(true);
  const [rules, setRules] = useState({ '30d': true, '7d': true, '1d': true });
  const [sendTime, setSendTime] = useState('10:00');
  const [savingSettings, setSavingSettings] = useState(false);
  const [autoReplies, setAutoReplies] = useState(DEFAULT_AUTO_REPLIES);
  const [pricingPlans, setPricingPlans] = useState([]);

  const loadSettings = useCallback(async () => {
    try {
      const res = await settingsApi.get();
      if (res.data?.reminderRules) setRules(res.data.reminderRules);
      if (res.data?.sendTime) setSendTime(res.data.sendTime);
      setAutoReplies(normalizeAutoReplies(res.data?.autoReplies));
      setPricingPlans(Array.isArray(res.data?.pricingPlans) ? res.data.pricingPlans : []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load scheduler settings'));
    }
  }, [toast]);

  const handleSyncMeta = useCallback(
    async ({ silent = false } = {}) => {
      setSyncing(true);
      try {
        const res = await messagesApi.templates();
        const fetched = res.data?.templates || [];
        if (fetched.length > 0) {
          setTemplates(fetched);
          setSyncedFromMeta(true);
          if (!silent) {
            toast.success(`Synced ${fetched.length} template(s) from Meta`);
          }
        } else if (!silent) {
          toast.info('Meta returned 0 templates; showing default template preview');
        }
      } catch (err) {
        if (!silent) {
          toast.error(getApiErrorMessage(err, 'Failed to sync templates from Meta'));
        }
      } finally {
        setSyncing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadSettings();
    handleSyncMeta({ silent: true });
  }, [loadSettings, handleSyncMeta]);

  const updateScheduler = async (nextRules, nextSendTime) => {
    setSavingSettings(true);
    try {
      await settingsApi.update({
        reminderRules: nextRules,
        sendTime: nextSendTime,
      });
      setRules(nextRules);
      setSendTime(nextSendTime);
      toast.success('Auto-scheduler rules saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save reminder rules'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyId = async (id) => {
    if (!id) return;
    const ok = await copyToClipboard(id);
    if (ok) toast.success('Template ID copied');
  };

  const RULE_ITEMS = [
    {
      key: '30d',
      title: '30 days before expiry',
      subtitle: 'Dispatches hindi_template_name early renewal alert',
    },
    {
      key: '7d',
      title: '7 days before expiry',
      subtitle: 'Dispatches hindi_template_name urgent reminder',
    },
    {
      key: '1d',
      title: '1 day before expiry',
      subtitle: 'Final reminder via hindi_template_name to avoid penalty',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
            Templates &amp; Auto-Scheduler
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Meta-approved WhatsApp templates with image headers, buttons, sample previews, and automated schedules.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowSampleValues((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {showSampleValues ? (
              <>
                <Code2 className="w-3.5 h-3.5 text-slate-500" />
                Show Variables
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                Show Sample Data
              </>
            )}
          </button>
          <button
            onClick={() => handleSyncMeta({ silent: false })}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60 transition-colors"
          >
            {syncing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Sync from Meta
          </button>
        </div>
      </div>

      {/* Auto-Reminder Rules Panel */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600" />
              Auto-Reminder Rules
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically dispatch reminders when a client&apos;s FSSAI licence enters an expiry window (excludes Renewed &amp; Opted Out).
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <label className="text-xs font-medium text-slate-600">
              Daily send time:
            </label>
            <select
              value={sendTime}
              disabled={savingSettings}
              onChange={(e) => updateScheduler(rules, e.target.value)}
              className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            >
              {SEND_TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {formatTime12h(t)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {RULE_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/60 transition-colors"
            >
              <div>
                <div className="text-sm font-medium text-slate-900 flex items-center gap-2">
                  {item.title}
                  <span
                    className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${
                      rules[item.key]
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {rules[item.key] ? 'Enabled' : 'Paused'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{item.subtitle}</p>
              </div>
              <Toggle
                checked={Boolean(rules[item.key])}
                disabled={savingSettings}
                onChange={(val) => updateScheduler({ ...rules, [item.key]: val }, sendTime)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Button & Auto-Reply Flow Builder */}
      <AutoReplyBuilder
        autoReplies={autoReplies}
        onChange={setAutoReplies}
        pricingPlans={pricingPlans}
      />

      {/* Template Preview Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            WhatsApp Message Templates ({templates.length})
          </h2>
          <span className="text-xs text-slate-500">
            {syncedFromMeta
              ? 'Live from Meta Cloud API'
              : syncing
              ? 'Syncing from Meta...'
              : 'Showing configured default template'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {templates.map((tpl) => {
            const components = Array.isArray(tpl.components) ? tpl.components : [];
            const headerComp = components.find(
              (c) => String(c.type).toUpperCase() === 'HEADER'
            );
            const bodyComp = components.find(
              (c) => String(c.type).toUpperCase() === 'BODY'
            );
            const footerComp = components.find(
              (c) => String(c.type).toUpperCase() === 'FOOTER'
            );
            const buttonsComp = components.find(
              (c) => String(c.type).toUpperCase() === 'BUTTONS'
            );

            const bodyText = bodyComp?.text || '';
            const sampleValues = bodyComp?.example?.body_text?.[0] || [];
            const buttons = Array.isArray(buttonsComp?.buttons)
              ? buttonsComp.buttons
              : [];
            const variables = extractBodyVariables(bodyText);

            return (
              <div
                key={`${tpl.id || tpl.name}-${tpl.language}`}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col shadow-sm"
              >
                {/* Card Header */}
                <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold text-slate-900 truncate">
                      {tpl.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                      <span>
                        Category:{' '}
                        <span className="font-medium text-slate-700">
                          {tpl.category || 'UTILITY'}
                        </span>
                      </span>
                      <span className="text-slate-300">•</span>
                      <span>
                        Language:{' '}
                        <span className="font-medium text-slate-700">
                          {tpl.language || 'en'}
                        </span>
                      </span>
                      {tpl.id && (
                        <>
                          <span className="text-slate-300">•</span>
                          <button
                            type="button"
                            onClick={() => handleCopyId(tpl.id)}
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-emerald-700"
                            title="Copy Meta Template ID"
                          >
                            ID: {tpl.id}
                            <Copy className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <StatusPill status={tpl.status} />
                </div>

                {/* Component Structure Chips */}
                <div className="px-5 py-2.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap gap-1.5">
                  {headerComp && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-600">
                      <ImageIcon className="w-3 h-3 text-emerald-600" />
                      HEADER: {headerComp.format || 'TEXT'}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-600">
                    BODY ({variables.length} vars)
                  </span>
                  {footerComp && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-600">
                      FOOTER
                    </span>
                  )}
                  {buttons.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px] font-medium text-blue-700">
                      <CornerUpLeft className="w-3 h-3" />
                      {buttons.length} BUTTON{buttons.length > 1 ? 'S' : ''}
                    </span>
                  )}
                </div>

                {/* WhatsApp Bubble Preview (Header Image + Body + Footer + Buttons) */}
                <div className="whatsapp-wallpaper p-5 flex-1 flex flex-col justify-center">
                  <div className="w-full max-w-[360px] mx-auto">
                    <div className="bg-[#DCF8C6] rounded-xl rounded-tr-sm p-2.5 shadow-sm border border-emerald-200/70">
                      <HeaderPreview header={headerComp} />

                      <div className="px-1.5 pt-0.5">
                        <p className="text-[13.5px] leading-relaxed text-slate-900 whitespace-pre-wrap">
                          {renderTemplateBody(bodyText, sampleValues, showSampleValues)}
                        </p>

                        {footerComp?.text && (
                          <p className="text-[11.5px] text-slate-500 mt-2">
                            {footerComp.text}
                          </p>
                        )}

                        <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                          <span>{formatTime12h(sendTime).replace(' IST', '')}</span>
                          <span className="text-blue-600 font-semibold">✓✓</span>
                        </div>
                      </div>
                    </div>

                    {/* WhatsApp Buttons rendered underneath the bubble */}
                    {buttons.length > 0 && (
                      <div className="mt-1.5 bg-white rounded-xl shadow-sm border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
                        {buttons.map((btn, bIdx) => (
                          <div
                            key={bIdx}
                            className="flex items-center justify-center gap-2 py-2.5 px-3 text-[13px] font-medium text-[#00A5F4]"
                          >
                            <ButtonIcon type={btn.type} />
                            <span>{btn.text}</span>
                            <span className="ml-1 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono">
                              {btn.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Parameter Mapping + Details Footer */}
                <div className="px-5 py-4 border-t border-slate-200 space-y-3 bg-white">
                  {variables.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {variables.map((num) => (
                        <div
                          key={num}
                          className="px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200/80 min-w-0"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-semibold text-emerald-700">
                              {`{{${num}}}`}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">
                              {PARAM_LABELS[num] || `Param ${num}`}
                            </span>
                          </div>
                          {sampleValues[num - 1] && (
                            <div
                              className="text-xs text-slate-700 font-medium mt-0.5 truncate"
                              title={sampleValues[num - 1]}
                            >
                              e.g. {sampleValues[num - 1]}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {buttons.length > 0 && (
                    <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Button Details
                      </div>
                      {buttons.map((btn, i) => (
                        <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-slate-800">{btn.text}</span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                            {btn.type}
                          </span>
                          {btn.url && (
                            <span className="font-mono text-[11px] text-blue-600 truncate max-w-full">
                              {btn.url}
                            </span>
                          )}
                          {btn.phone_number && (
                            <span className="font-mono text-[11px] text-slate-600">
                              {btn.phone_number}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span className="tabular-nums">
                      Rate:{' '}
                      <strong className="text-slate-800">
                        {String(tpl.category).toUpperCase() === 'MARKETING'
                          ? '₹0.8631 / msg'
                          : '₹0.115 / msg'}
                      </strong>
                    </span>
                    <span className="text-emerald-700 font-medium">
                      {tpl.name === 'hindi_template_name'
                        ? 'Active Scheduler Template'
                        : String(tpl.status).toUpperCase() === 'PENDING'
                        ? 'Awaiting Meta Approval'
                        : 'Meta Template'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  MessageSquareText,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  Loader2,
  MousePointerClick,
} from 'lucide-react';
import { getApiErrorMessage, settingsApi } from '../api/client.js';
import { useToast } from './ToastContext.jsx';

export const DEFAULT_AUTO_REPLIES = {
  pricingHeader: 'Here are our FSSAI License Renewal Plans:',
  pricingFooter: 'How would you like to proceed?',
  pricingEmptyText: 'Please contact our team for the latest FSSAI renewal pricing.',
  buttons: [
    {
      id: 'DOCS_REQUIRED',
      title: 'Required Documents',
      replyText:
        'Please share the following documents for your FSSAI License Renewal:\n1. Existing FSSAI License copy\n2. Aadhaar & PAN card\n3. Passport-size photo\n4. Address proof (electricity bill / rent agreement)\n\nYou can reply directly here with the documents or photos.',
      isActive: true,
    },
    {
      id: 'PROCEED_RENEW',
      title: 'Start Renewal',
      replyText:
        'Thank you! Our FSSAI compliance team has received your renewal request and will contact you shortly to complete the process.',
      isActive: true,
    },
  ],
};

export function normalizeAutoReplies(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_AUTO_REPLIES,
      buttons: DEFAULT_AUTO_REPLIES.buttons.map((b) => ({ ...b })),
    };
  }

  let buttons;
  if (raw.buttonsCustomized || (Array.isArray(raw.buttons) && raw.buttons.length > 0)) {
    buttons = (raw.buttons || []).map((b) => ({
      id: b.id,
      title: b.title || '',
      replyText: b.replyText || '',
      isActive: b.isActive !== false,
    }));
  } else {
    buttons = [
      {
        id: 'DOCS_REQUIRED',
        title: raw.docsButtonTitle || DEFAULT_AUTO_REPLIES.buttons[0].title,
        replyText: raw.docsReplyText || DEFAULT_AUTO_REPLIES.buttons[0].replyText,
        isActive: true,
      },
      {
        id: 'PROCEED_RENEW',
        title: raw.renewButtonTitle || DEFAULT_AUTO_REPLIES.buttons[1].title,
        replyText: raw.renewReplyText || DEFAULT_AUTO_REPLIES.buttons[1].replyText,
        isActive: true,
      },
    ];
  }

  return {
    pricingHeader: raw.pricingHeader ?? DEFAULT_AUTO_REPLIES.pricingHeader,
    pricingFooter: raw.pricingFooter ?? DEFAULT_AUTO_REPLIES.pricingFooter,
    pricingEmptyText: raw.pricingEmptyText ?? DEFAULT_AUTO_REPLIES.pricingEmptyText,
    buttons,
  };
}

export function formatPricingPreview(plans = [], autoReplies = DEFAULT_AUTO_REPLIES) {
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

export default function AutoReplyBuilder({
  autoReplies,
  onChange,
  pricingPlans = [],
  loading = false,
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [previewTappedId, setPreviewTappedId] = useState(null);

  const buttons = Array.isArray(autoReplies?.buttons) ? autoReplies.buttons : [];
  const activeButtons = buttons.filter((b) => b.isActive !== false && b.title.trim()).slice(0, 3);

  const previewText = useMemo(
    () => formatPricingPreview(pricingPlans, autoReplies),
    [pricingPlans, autoReplies]
  );

  const tappedButton = activeButtons.find((b) => b.id === previewTappedId) || null;

  const handleAddButton = () => {
    if (buttons.length >= 3) {
      toast.info('Meta WhatsApp allows up to 3 reply buttons');
      return;
    }
    const newBtn = {
      id: `BTN_${Date.now().toString(36).toUpperCase()}`,
      title: '',
      replyText: '',
      isActive: true,
    };
    onChange({ ...autoReplies, buttons: [...buttons, newBtn] });
  };

  const handleUpdateButton = (idx, patch) => {
    const next = buttons.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    onChange({ ...autoReplies, buttons: next });
  };

  const handleDeleteButton = (idx) => {
    const removed = buttons[idx];
    const next = buttons.filter((_, i) => i !== idx);
    onChange({ ...autoReplies, buttons: next });
    if (removed && previewTappedId === removed.id) {
      setPreviewTappedId(null);
    }
  };

  const handleReset = () => {
    onChange({
      ...DEFAULT_AUTO_REPLIES,
      buttons: DEFAULT_AUTO_REPLIES.buttons.map((b) => ({ ...b })),
    });
    setPreviewTappedId(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    for (let i = 0; i < buttons.length; i += 1) {
      if (!buttons[i].title.trim()) {
        toast.error(`Button ${i + 1} label is required`);
        return;
      }
      if (!buttons[i].replyText.trim()) {
        toast.error(`Button ${i + 1} reply message is required`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        pricingHeader: autoReplies.pricingHeader,
        pricingFooter: autoReplies.pricingFooter,
        pricingEmptyText: autoReplies.pricingEmptyText,
        buttons,
        // Keep legacy fields synced for older clients
        ...(buttons[0]
          ? { docsButtonTitle: buttons[0].title, docsReplyText: buttons[0].replyText }
          : {}),
        ...(buttons[1]
          ? { renewButtonTitle: buttons[1].title, renewReplyText: buttons[1].replyText }
          : {}),
      };
      const res = await settingsApi.updateAutoReplies(payload);
      onChange(normalizeAutoReplies(res.data?.autoReplies));
      toast.success('Interactive buttons & auto-replies saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save auto-replies'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white rounded-xl border border-slate-200 overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-emerald-600" />
            Customize &ldquo;See Pricing&rdquo; Message &amp; Reply Buttons (0–3)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Control how many buttons appear after <span className="font-medium text-slate-700">See Pricing</span>, edit every button label (max 20 chars), and customize what reply is sent when tapped.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleAddButton}
            disabled={buttons.length >= 3}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-medium text-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Button ({buttons.length}/3)
          </button>
        </div>
      </div>

      {/* Editor + Live Interactive Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
        {/* Left: Form */}
        <div className="xl:col-span-7 p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pricing Intro Text
              </label>
              <input
                type="text"
                value={autoReplies.pricingHeader || ''}
                onChange={(e) =>
                  onChange({ ...autoReplies, pricingHeader: e.target.value })
                }
                placeholder="Here are our FSSAI License Renewal Plans:"
                className="w-full h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pricing Footer Text
              </label>
              <input
                type="text"
                value={autoReplies.pricingFooter || ''}
                onChange={(e) =>
                  onChange({ ...autoReplies, pricingFooter: e.target.value })
                }
                placeholder="How would you like to proceed?"
                className="w-full h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Fallback Message (when no pricing plans are active)
            </label>
            <input
              type="text"
              value={autoReplies.pricingEmptyText || ''}
              onChange={(e) =>
                onChange({ ...autoReplies, pricingEmptyText: e.target.value })
              }
              placeholder="Please contact our team for the latest FSSAI renewal pricing."
              className="w-full h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          {/* Dynamic Buttons List */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Reply Buttons ({buttons.length} / 3 max)
              </span>
              <span className="text-[11px] text-slate-400">
                Meta allows up to 3 buttons per message
              </span>
            </div>

            {buttons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No buttons configured — customers will only receive the pricing text message.
                Click <strong>+ Add Button</strong> to add up to 3 reply buttons.
              </div>
            ) : (
              buttons.map((btn, idx) => (
                <div
                  key={btn.id || idx}
                  className={`rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 transition-opacity ${
                    btn.isActive === false ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-800">
                      Button {idx + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-[11px] tabular-nums ${
                          (btn.title || '').length >= 20
                            ? 'text-red-600 font-medium'
                            : 'text-slate-400'
                        }`}
                      >
                        {(btn.title || '').length}/20
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={btn.isActive !== false}
                        onClick={() =>
                          handleUpdateButton(idx, { isActive: btn.isActive === false })
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          btn.isActive !== false ? 'bg-[#10B981]' : 'bg-slate-200'
                        }`}
                        title={btn.isActive !== false ? 'Active' : 'Paused'}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                            btn.isActive !== false ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteButton(idx)}
                        className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                        title="Remove button"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={btn.title || ''}
                    onChange={(e) => handleUpdateButton(idx, { title: e.target.value })}
                    placeholder="Button text (e.g. Required Documents)"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Message sent when customer clicks this button:
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={btn.replyText || ''}
                      onChange={(e) =>
                        handleUpdateButton(idx, { replyText: e.target.value })
                      }
                      placeholder="Write the exact WhatsApp reply..."
                      className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-y leading-relaxed"
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Clickable Live WhatsApp Flow Preview */}
        <div className="xl:col-span-5 whatsapp-wallpaper p-5 flex flex-col justify-center space-y-3">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <span>Interactive Preview</span>
            <span className="inline-flex items-center gap-1 normal-case font-medium text-emerald-700">
              <MousePointerClick className="w-3 h-3" />
              Click a button to test
            </span>
          </div>

          {/* Pricing Bubble + Clickable Buttons */}
          <div className="bg-white rounded-xl rounded-tl-sm shadow-sm border border-slate-200/80 overflow-hidden max-w-sm">
            <div className="px-3.5 py-3 text-[13px] leading-relaxed text-slate-800 whitespace-pre-wrap">
              {previewText}
            </div>
            <div className="px-3.5 pb-2 flex justify-end text-[10px] text-slate-400">
              10:02 AM
            </div>
            {activeButtons.length > 0 && (
              <div className="border-t border-slate-100 divide-y divide-slate-100">
                {activeButtons.map((btn) => {
                  const selected = previewTappedId === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setPreviewTappedId(selected ? null : btn.id)}
                      className={`w-full py-2.5 text-center text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-[#00A5F4] hover:bg-slate-50'
                      }`}
                    >
                      {btn.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Simulated Customer Tap + Bot Reply */}
          {tappedButton && (
            <div className="space-y-2 max-w-sm">
              <div className="ml-auto w-fit bg-[#DCF8C6] rounded-xl rounded-tr-sm px-3 py-1.5 text-xs font-medium text-slate-900 shadow-sm">
                {tappedButton.title}
              </div>
              <div className="bg-white rounded-xl rounded-tl-sm px-3.5 py-2.5 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap shadow-sm border border-slate-200/80">
                {tappedButton.replyText || '(empty reply message)'}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Save */}
      <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
        <button
          type="submit"
          disabled={saving || loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60 transition-colors"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          Save Buttons &amp; Replies
        </button>
      </div>
    </form>
  );
}

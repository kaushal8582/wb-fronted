import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Store,
  Camera,
  RefreshCw,
  Save,
  Loader2,
  MapPin,
  Mail,
  Globe,
  Info,
  BadgeCheck,
  MessageCircle,
  Phone,
  Share2,
  Tag,
} from 'lucide-react';
import { getApiErrorMessage, settingsApi } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/ToastContext.jsx';

const VERTICAL_OPTIONS = [
  { value: 'PROF_SERVICES', label: 'Professional Services' },
  { value: 'FINANCE', label: 'Finance & Accounting' },
  { value: 'EDU', label: 'Education' },
  { value: 'FOOD', label: 'Food & Beverage' },
  { value: 'GROCERY', label: 'Grocery' },
  { value: 'HEALTH', label: 'Health & Wellness' },
  { value: 'RETAIL', label: 'Retail & Shopping' },
  { value: 'GOVT', label: 'Government & Public Service' },
  { value: 'HOTEL', label: 'Hotel & Hospitality' },
  { value: 'RESTAURANT', label: 'Restaurant' },
  { value: 'TRAVEL', label: 'Travel & Transport' },
  { value: 'NONPROFIT', label: 'Non-Profit' },
  { value: 'AUTO', label: 'Automotive' },
  { value: 'BEAUTY', label: 'Beauty & Salon' },
  { value: 'APPAREL', label: 'Apparel & Fashion' },
  { value: 'ENTERTAIN', label: 'Entertainment' },
  { value: 'EVENT_PLAN', label: 'Event Planning' },
  { value: 'OTHER', label: 'Other' },
];

const VERTICAL_LABEL_MAP = Object.fromEntries(
  VERTICAL_OPTIONS.map((o) => [o.value, o.label])
);

const ABOUT_MAX = 139;
const DESC_MAX = 512;

export default function Profile() {
  const toast = useToast();
  const { tenant } = useAuth();
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [phoneNumbers, setPhoneNumbers] = useState([]);
  const [selectedPhoneNumberId, setSelectedPhoneNumberId] = useState('');
  const [phoneInfo, setPhoneInfo] = useState({
    displayPhoneNumber: '',
    verifiedName: '',
    qualityRating: '',
  });

  const [form, setForm] = useState({
    about: '',
    description: '',
    vertical: 'PROF_SERVICES',
    address: '',
    email: '',
    website1: '',
    website2: '',
  });

  const applyProfile = useCallback((profile = {}) => {
    const sites = Array.isArray(profile.websites) ? profile.websites : [];
    setForm({
      about: profile.about || '',
      description: profile.description || '',
      vertical: profile.vertical || 'PROF_SERVICES',
      address: profile.address || '',
      email: profile.email || '',
      website1: sites[0] || '',
      website2: sites[1] || '',
    });
    setPhotoPreviewUrl(profile.profile_picture_url || '');
  }, []);

  const loadProfile = useCallback(
    async ({ showSuccessToast = false, targetPhoneNumberId } = {}) => {
      const idToLoad = targetPhoneNumberId ?? selectedPhoneNumberId;
      setLoading(true);
      try {
        const res = await settingsApi.getWhatsAppProfile(idToLoad || undefined);
        applyProfile(res.data?.profile || {});
        if (res.data?.phoneInfo) {
          setPhoneInfo(res.data.phoneInfo);
        }
        if (showSuccessToast) {
          toast.success('Synced latest profile from Meta');
        }
      } catch (err) {
        toast.error(
          getApiErrorMessage(err, 'Failed to fetch WhatsApp Business Profile')
        );
      } finally {
        setLoading(false);
      }
    },
    [applyProfile, selectedPhoneNumberId, toast]
  );

  useEffect(() => {
    let active = true;
    settingsApi
      .getPhoneNumbers()
      .then((res) => {
        if (!active) return;
        const list = res.data?.phoneNumbers || [];
        setPhoneNumbers(list);
        const def = list.find((n) => n.isDefault) || list[0];
        const initialId = def?.phoneNumberId || res.data?.legacyPhoneNumberId || '';
        setSelectedPhoneNumberId(initialId);
        loadProfile({ targetPhoneNumberId: initialId });
      })
      .catch(() => {
        if (active) loadProfile();
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const websites = [form.website1, form.website2]
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await settingsApi.updateWhatsAppProfile({
        phoneNumberId: selectedPhoneNumberId || undefined,
        about: form.about,
        description: form.description,
        vertical: form.vertical,
        address: form.address,
        email: form.email,
        websites,
      });

      if (res.data?.profile) {
        applyProfile(res.data.profile);
      }
      toast.success('WhatsApp Business Profile updated on Meta');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      toast.error('Please select a JPG or PNG image');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be 5 MB or smaller');
      return;
    }

    // Immediate local preview while uploading
    const localUrl = URL.createObjectURL(file);
    const previousUrl = photoPreviewUrl;
    setPhotoPreviewUrl(localUrl);
    setUploadingPhoto(true);

    try {
      const res = await settingsApi.uploadWhatsAppPhoto(
        file,
        selectedPhoneNumberId || undefined
      );
      const liveUrl = res.data?.profile?.profile_picture_url;
      if (liveUrl) {
        setPhotoPreviewUrl(liveUrl);
      }
      toast.success('Profile picture updated on Meta');
    } catch (err) {
      setPhotoPreviewUrl(previousUrl);
      toast.error(getApiErrorMessage(err, 'Failed to upload profile photo'));
    } finally {
      URL.revokeObjectURL(localUrl);
      setUploadingPhoto(false);
    }
  };

  const displayName = phoneInfo.verifiedName || tenant?.name || 'Your Business';
  const categoryLabel = VERTICAL_LABEL_MAP[form.vertical] || form.vertical;
  const activeWebsites = [form.website1, form.website2]
    .map((w) => w.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
            WhatsApp Business Profile
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            View and update your live Meta WhatsApp Business profile directly from the CRM.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {phoneNumbers.length > 0 && (
            <select
              value={selectedPhoneNumberId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedPhoneNumberId(nextId);
                loadProfile({ targetPhoneNumberId: nextId });
              }}
              className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            >
              {phoneNumbers.map((num) => (
                <option key={num.phoneNumberId} value={num.phoneNumberId}>
                  {num.label || 'Primary'} — {num.displayPhoneNumber}
                  {num.isDefault ? ' (Default)' : ''}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => loadProfile({ showSuccessToast: true })}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh from Meta
          </button>
        </div>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Edit Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Store className="w-4 h-4 text-emerald-600" />
            <h2 className="text-[15px] font-semibold text-slate-900">
              Profile Details
            </h2>
          </div>

          <div className="p-6 space-y-5">
            {loading ? (
              <div className="py-12 text-center text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                Loading profile from Meta...
              </div>
            ) : (
              <>
                {/* Profile Picture Uploader */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-5 border-b border-slate-100">
                  <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center">
                    {photoPreviewUrl ? (
                      <img
                        src={photoPreviewUrl}
                        alt="Business Profile"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Store className="w-9 h-9 text-slate-300" />
                    )}
                    {uploadingPhoto && (
                      <div className="absolute inset-0 bg-slate-900/50 flex flex-col items-center justify-center text-white text-[10px] font-medium gap-1">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Uploading
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-sm font-medium text-slate-900">
                      Profile Picture
                    </div>
                    <p className="text-xs text-slate-500">
                      Recommended: <span className="font-medium text-slate-700">640×640 px</span> square JPG or PNG (max 5 MB).
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png"
                      className="hidden"
                      onChange={handlePhotoChange}
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium disabled:opacity-60 transition-colors"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      {uploadingPhoto ? 'Uploading to Meta...' : 'Change Photo'}
                    </button>
                  </div>
                </div>

                {/* About */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      About
                    </label>
                    <span
                      className={`text-[11px] tabular-nums ${
                        form.about.length >= ABOUT_MAX
                          ? 'text-red-600 font-medium'
                          : 'text-slate-400'
                      }`}
                    >
                      {form.about.length}/{ABOUT_MAX}
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={ABOUT_MAX}
                    value={form.about}
                    onChange={(e) => setForm({ ...form, about: e.target.value })}
                    placeholder="e.g. FSSAI Registration & Renewal Desk"
                    className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                {/* Business Description */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Business Description
                    </label>
                    <span
                      className={`text-[11px] tabular-nums ${
                        form.description.length >= DESC_MAX
                          ? 'text-red-600 font-medium'
                          : 'text-slate-400'
                      }`}
                    >
                      {form.description.length}/{DESC_MAX}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    maxLength={DESC_MAX}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="Tell customers about your FSSAI registration, renewal, and compliance services..."
                    className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-none"
                  />
                </div>

                {/* Category (Vertical) + Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Category (Vertical)
                    </label>
                    <select
                      value={form.vertical}
                      onChange={(e) =>
                        setForm({ ...form, vertical: e.target.value })
                      }
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      {VERTICAL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="contact@agency.com"
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Address */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Business Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                    placeholder="Office address, City, State, PIN"
                    className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                </div>

                {/* Websites (up to 2) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Website 1
                    </label>
                    <input
                      type="url"
                      value={form.website1}
                      onChange={(e) =>
                        setForm({ ...form, website1: e.target.value })
                      }
                      placeholder="https://youragency.com"
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Website 2 (optional)
                    </label>
                    <input
                      type="url"
                      value={form.website2}
                      onChange={(e) =>
                        setForm({ ...form, website2: e.target.value })
                      }
                      placeholder="https://services.youragency.com"
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60 transition-colors"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Changes
            </button>
          </div>
        </form>

        {/* Right Column: Live Mobile WhatsApp Business Preview */}
        <div className="xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Live WhatsApp Profile Preview
            </span>
            <span className="text-[11px] text-emerald-700 font-medium">
              Updates as you type
            </span>
          </div>

          {/* Mobile Frame */}
          <div className="mx-auto max-w-[360px] bg-slate-100 rounded-[28px] border border-slate-300 shadow-lg overflow-hidden">
            {/* Status bar / Top */}
            <div className="bg-[#075E54] text-white px-5 pt-4 pb-3 flex items-center justify-between text-[11px] opacity-95">
              <span className="font-semibold">Business info</span>
              <span className="font-mono text-[10px] opacity-80">WhatsApp</span>
            </div>

            <div className="bg-slate-100 space-y-2 pb-5">
              {/* Hero Header */}
              <div className="bg-white px-5 pt-6 pb-5 flex flex-col items-center text-center shadow-sm">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center mb-3">
                  {photoPreviewUrl ? (
                    <img
                      src={photoPreviewUrl}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Store className="w-10 h-10 text-emerald-600" />
                  )}
                </div>

                <div className="flex items-center gap-1.5 justify-center">
                  <h3 className="text-[18px] font-semibold text-slate-900">
                    {displayName}
                  </h3>
                  <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                </div>

                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {phoneInfo.displayPhoneNumber || 'Business Account'}
                </div>

                {form.about && (
                  <p className="text-xs text-slate-600 mt-2 max-w-[260px]">
                    {form.about}
                  </p>
                )}

                {/* Quick Actions */}
                <div className="grid grid-cols-3 gap-5 mt-4 w-full max-w-[240px]">
                  {[
                    { icon: MessageCircle, label: 'Message' },
                    { icon: Phone, label: 'Call' },
                    { icon: Share2, label: 'Share' },
                  ].map(({ icon: Icon, label }) => (
                    <div
                      key={label}
                      className="flex flex-col items-center gap-1 text-emerald-600"
                    >
                      <div className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-medium text-slate-600">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* About / Description / Category / Details */}
              <div className="bg-white px-5 py-4 space-y-3.5 shadow-sm text-[13px]">
                <div className="flex items-start gap-3">
                  <Tag className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <span className="text-slate-700">{categoryLabel}</span>
                </div>

                {form.description ? (
                  <div className="flex items-start gap-3">
                    <Store className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <p className="text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                      {form.description}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-start gap-3 text-slate-400 italic text-xs">
                    <Store className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Add a business description…</span>
                  </div>
                )}

                {form.address && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <span className="text-slate-700 break-words">
                      {form.address}
                    </span>
                  </div>
                )}

                {form.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-emerald-700 truncate">
                      {form.email}
                    </span>
                  </div>
                )}

                {activeWebsites.map((site, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                    <a
                      href={site}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-700 hover:underline truncate"
                    >
                      {site}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Info Note about Display Name */}
          <div className="flex items-start gap-2.5 rounded-xl bg-blue-50/70 border border-blue-200/80 px-4 py-3 text-xs text-blue-900">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Changing your <strong>Display Name</strong> (currently{' '}
              <span className="font-semibold">{displayName}</span>) still requires
              verification and approval in <strong>Meta WhatsApp Manager</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

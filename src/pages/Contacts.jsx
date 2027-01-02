import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Upload,
  UserPlus,
  Send,
  Pencil,
  Trash2,
  CheckCircle2,
  Loader2,
  FileSpreadsheet,
  Users,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
} from 'lucide-react';
import {
  contactsApi,
  getApiErrorMessage,
  messagesApi,
  settingsApi,
} from '../api/client.js';
import {
  formatDate,
  formatPhoneDisplay,
  formatRelativeTime,
  getDaysLeft,
  toDateInputValue,
} from '../utils/format.js';
import {
  DaysLeftBadge,
  DeliveryTick,
  RenewalStatusBadge,
} from '../components/StatusBadge.jsx';
import Modal from '../components/Modal.jsx';
import { useToast } from '../components/ToastContext.jsx';

const FILTER_PILLS = [
  { key: '', label: 'All' },
  { key: 'expiring30', label: 'Expiring in 30 Days' },
  { key: 'expiring7', label: 'Expiring in 7 Days' },
  { key: 'expired', label: 'Expired' },
  { key: 'renewed', label: 'Renewed' },
  { key: 'neverMessaged', label: 'Never Messaged' },
  { key: 'failedLast', label: 'Failed Last Send' },
];

const EMPTY_FORM = {
  name: '',
  phone: '',
  licenceNo: '',
  expiryDate: '',
  renewalStatus: 'ACTIVE',
  optedOut: false,
};

export default function Contacts() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [contacts, setContacts] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState(searchParams.get('filter') || '');
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [lastStatusMap, setLastStatusMap] = useState({});
  const [bulkSending, setBulkSending] = useState(false);
  const [sendingId, setSendingId] = useState(null);

  // Add/Edit modal
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // CSV / Excel modal
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [importBatchDate, setImportBatchDate] = useState(() => toDateInputValue(new Date()));
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Day-wise import / added filters
  const [importDateStats, setImportDateStats] = useState({ today: '', yesterday: '', dates: [] });
  const [dateMode, setDateMode] = useState('all'); // 'all' | 'today' | 'yesterday' | 'custom' | 'single'
  const [selectedImportDate, setSelectedImportDate] = useState('');
  const [customFromDate, setCustomFromDate] = useState('');
  const [customToDate, setCustomToDate] = useState('');

  // Multi-sender phone numbers + Templates + Send / Bulk Send modal
  const [senderNumbers, setSenderNumbers] = useState([]);
  const [selectedSenderId, setSelectedSenderId] = useState('');
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('');
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [headerImageUrl, setHeaderImageUrl] = useState('');
  const [sendModalContact, setSendModalContact] = useState(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null && q !== searchInput) {
      setSearchInput(q);
      setDebouncedSearch(q);
    }
    const f = searchParams.get('filter');
    if (f !== null && f !== activeFilter) {
      setActiveFilter(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadImportDates = useCallback(async () => {
    try {
      const res = await contactsApi.importDates();
      setImportDateStats({
        today: res.data?.today || '',
        yesterday: res.data?.yesterday || '',
        dates: Array.isArray(res.data?.dates) ? res.data.dates : [],
      });
    } catch {
      // non-fatal
    }
  }, []);

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 25 };
      if (activeFilter) params.filter = activeFilter;
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();

      if (dateMode === 'today') {
        params.addedToday = 'true';
      } else if (dateMode === 'yesterday' && importDateStats.yesterday) {
        params.importDate = importDateStats.yesterday;
      } else if (dateMode === 'single' && selectedImportDate) {
        params.importDate = selectedImportDate;
      } else if (dateMode === 'custom') {
        if (customFromDate) params.fromDate = customFromDate;
        if (customToDate) params.toDate = customToDate;
      }

      const [contactRes, logsRes] = await Promise.all([
        contactsApi.list(params),
        messagesApi.logs({ limit: 100 }),
      ]);

      const rows = contactRes.data?.data || [];
      setContacts(rows);
      setPagination(contactRes.data?.pagination || { total: rows.length, page: 1, totalPages: 1 });

      const statusByContact = {};
      for (const log of logsRes.data?.data || []) {
        const cid = log.contactId?._id || log.contactId;
        if (cid && !statusByContact[cid]) {
          statusByContact[cid] = {
            status: log.status,
            errorCode: log.errorCode,
          };
        }
      }
      setLastStatusMap(statusByContact);
      setSelectedIds(new Set());
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load contacts'));
    } finally {
      setLoading(false);
    }
  }, [
    activeFilter,
    debouncedSearch,
    dateMode,
    importDateStats.yesterday,
    selectedImportDate,
    customFromDate,
    customToDate,
    page,
    toast,
  ]);

  useEffect(() => {
    loadImportDates();
  }, [loadImportDates]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    let active = true;
    settingsApi
      .getPhoneNumbers()
      .then((res) => {
        if (!active) return;
        const list = res.data?.phoneNumbers || [];
        const legacyId = res.data?.legacyPhoneNumberId || '';
        const options =
          list.length > 0
            ? list
            : legacyId
            ? [
                {
                  phoneNumberId: legacyId,
                  displayPhoneNumber: legacyId,
                  label: 'Primary',
                  isDefault: true,
                },
              ]
            : [];
        setSenderNumbers(options);
        const def = options.find((n) => n.isDefault) || options[0];
        if (def) setSelectedSenderId(def.phoneNumberId);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingTemplates(true);
    messagesApi
      .templates()
      .then((res) => {
        if (!active) return;
        const list = (res.data?.templates || []).slice().sort((a, b) => {
          const aApproved = String(a.status).toUpperCase() === 'APPROVED' ? 0 : 1;
          const bApproved = String(b.status).toUpperCase() === 'APPROVED' ? 0 : 1;
          return aApproved - bApproved;
        });
        setTemplates(list);
        if (list.length > 0) {
          const first =
            list.find((t) => t.name === 'hindi_template_name' && String(t.status).toUpperCase() === 'APPROVED') ||
            list.find((t) => String(t.status).toUpperCase() === 'APPROVED') ||
            list[0];
          setSelectedTemplateKey(`${first.name}::${first.language}`);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingTemplates(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedTemplate =
    templates.find((t) => `${t.name}::${t.language}` === selectedTemplateKey) ||
    templates[0] ||
    null;

  const selectedTemplateMeta = (() => {
    if (!selectedTemplate) {
      return {
        hasImageHeader: false,
        bodyText: '',
        buttons: [],
        rateInr: 0.115,
        status: 'APPROVED',
      };
    }
    const comps = Array.isArray(selectedTemplate.components)
      ? selectedTemplate.components
      : [];
    const headerComp = comps.find((c) => String(c.type).toUpperCase() === 'HEADER');
    const bodyComp = comps.find((c) => String(c.type).toUpperCase() === 'BODY');
    const buttonsComp = comps.find((c) => String(c.type).toUpperCase() === 'BUTTONS');
    const isMarketing = String(selectedTemplate.category).toUpperCase() === 'MARKETING';
    return {
      hasImageHeader:
        Boolean(headerComp) && String(headerComp.format).toUpperCase() === 'IMAGE',
      bodyText: bodyComp?.text || '',
      buttons: Array.isArray(buttonsComp?.buttons) ? buttonsComp.buttons : [],
      rateInr: isMarketing ? 0.8631 : 0.115,
      status: String(selectedTemplate.status || 'APPROVED').toUpperCase(),
    };
  })();

  const handleFilterClick = (key) => {
    setActiveFilter(key);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (key) next.set('filter', key);
    else next.delete('filter');
    setSearchParams(next, { replace: true });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === contacts.length && contacts.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(contacts.map((c) => c._id)));
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddModal = () => {
    setEditingContact(null);
    setForm(EMPTY_FORM);
    setContactModalOpen(true);
  };

  const openEditModal = (contact) => {
    setEditingContact(contact);
    setForm({
      name: contact.name || '',
      phone: contact.phone || '',
      licenceNo: contact.licenceNo || '',
      expiryDate: toDateInputValue(contact.expiryDate),
      renewalStatus: contact.renewalStatus || 'ACTIVE',
      optedOut: Boolean(contact.optedOut),
    });
    setContactModalOpen(true);
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingContact) {
        await contactsApi.update(editingContact._id, form);
        toast.success('Contact updated');
      } else {
        await contactsApi.create(form);
        toast.success('Contact added');
      }
      setContactModalOpen(false);
      loadContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save contact'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteContact = async (contact) => {
    if (!window.confirm(`Delete ${contact.name}?`)) return;
    try {
      await contactsApi.remove(contact._id);
      toast.success('Contact deleted');
      loadContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete contact'));
    }
  };

  const handleMarkRenewed = async (contact) => {
    try {
      await contactsApi.update(contact._id, { renewalStatus: 'RENEWED' });
      toast.success(`${contact.name} marked as Renewed`);
      loadContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update status'));
    }
  };

  const handleSingleSend = async (e) => {
    e?.preventDefault();
    const contact = sendModalContact;
    if (!contact) return;
    setSendingId(contact._id);
    try {
      await messagesApi.sendReminder({
        contactId: contact._id,
        senderPhoneNumberId: selectedSenderId || undefined,
        templateName: selectedTemplate?.name || undefined,
        languageCode: selectedTemplate?.language || undefined,
        category: selectedTemplate?.category || undefined,
        headerImageUrl: headerImageUrl.trim() || undefined,
      });
      toast.success(
        `Sent "${selectedTemplate?.name || 'hindi_template_name'}" to ${contact.name}`
      );
      setSendModalContact(null);
      loadContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to send reminder'));
    } finally {
      setSendingId(null);
    }
  };

  const handleBulkSend = async (e) => {
    e?.preventDefault();
    if (selectedIds.size === 0) return;
    setBulkSending(true);
    try {
      const res = await messagesApi.bulkSend({
        contactIds: Array.from(selectedIds),
        senderPhoneNumberId: selectedSenderId || undefined,
        templateName: selectedTemplate?.name || undefined,
        languageCode: selectedTemplate?.language || undefined,
        category: selectedTemplate?.category || undefined,
        headerImageUrl: headerImageUrl.trim() || undefined,
      });
      const { sent, failed, skipped } = res.data;
      toast.success(
        `Bulk send complete (${selectedTemplate?.name || 'hindi_template_name'}): ${sent} sent, ${failed} failed, ${skipped} skipped`
      );
      setBulkModalOpen(false);
      loadContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Bulk send failed'));
    } finally {
      setBulkSending(false);
    }
  };

  const handleCsvUpload = async (e) => {
    e.preventDefault();
    if (!csvFile) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await contactsApi.importCsv(csvFile, importBatchDate || undefined);
      setImportResult(res.data);
      toast.success(
        `Imported ${res.data.inserted} new, updated ${res.data.updated} contacts (${res.data.source || 'CSV'})`
      );
      await loadImportDates();
      loadContacts();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'File import failed'));
    } finally {
      setImporting(false);
    }
  };

  const formatShortDateKey = (dateKey) => {
    if (!dateKey) return '';
    if (dateKey === importDateStats.today) return 'Today';
    if (dateKey === importDateStats.yesterday) return 'Yesterday';
    const d = new Date(`${dateKey}T00:00:00+05:30`);
    return Number.isNaN(d.getTime())
      ? dateKey
      : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
  };

  const todayCount =
    importDateStats.dates.find((d) => d.date === importDateStats.today)?.count || 0;
  const yesterdayCount =
    importDateStats.dates.find((d) => d.date === importDateStats.yesterday)?.count || 0;

  const handleSelectAllAndSend = () => {
    const eligible = contacts.filter((c) => !c.optedOut).map((c) => c._id);
    if (eligible.length === 0) {
      toast.info('No eligible contacts on this view');
      return;
    }
    setSelectedIds(new Set(eligible));
    setBulkModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-slate-900 tracking-tight">
            Contacts &amp; Renewal Queue
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage client FSSAI licences, track expiry windows, and dispatch bulk WhatsApp reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setCsvFile(null);
              setImportResult(null);
              setImportBatchDate(importDateStats.today || toDateInputValue(new Date()));
              setCsvModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Upload className="w-4 h-4" />
            Import Excel / CSV
          </button>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Add Contact
          </button>
          <button
            onClick={() => setBulkModalOpen(true)}
            disabled={selectedIds.size === 0 || bulkSending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {bulkSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Bulk Send Reminder ({selectedIds.size})
          </button>
        </div>
      </div>

      {/* Filters & Search Card */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Filter by name, phone, or licence no..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              Showing {contacts.length} of {pagination.total} compliance clients
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_PILLS.map((pill) => {
              const active = activeFilter === pill.key;
              return (
                <button
                  key={pill.key || 'all'}
                  onClick={() => handleFilterClick(pill.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Day-wise Import / Added Date Section */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 mr-1">
                  <CalendarDays className="w-3.5 h-3.5 text-emerald-600" />
                  Added / Imported:
                </span>
                {[
                  { key: 'all', label: 'All Dates' },
                  { key: 'today', label: `Today (${todayCount})` },
                  { key: 'yesterday', label: `Yesterday (${yesterdayCount})` },
                  { key: 'custom', label: 'Custom Range' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setDateMode(opt.key);
                      setSelectedImportDate('');
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors tabular-nums ${
                      dateMode === opt.key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {dateMode !== 'all' && contacts.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllAndSend}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs font-medium transition-colors"
                >
                  <Send className="w-3 h-3" />
                  Send to All Shown ({contacts.filter((c) => !c.optedOut).length})
                </button>
              )}
            </div>

            {dateMode === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="text-slate-500">From:</label>
                <input
                  type="date"
                  value={customFromDate}
                  onChange={(e) => {
                    setCustomFromDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <label className="text-slate-500 ml-1">To:</label>
                <input
                  type="date"
                  value={customToDate}
                  onChange={(e) => {
                    setCustomToDate(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                {(customFromDate || customToDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomFromDate('');
                      setCustomToDate('');
                      setPage(1);
                    }}
                    className="text-slate-500 hover:text-slate-800 underline ml-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {importDateStats.dates.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="text-[11px] text-slate-400 shrink-0 mr-0.5">By day:</span>
                {importDateStats.dates.slice(0, 14).map((entry) => {
                  const isActive =
                    (dateMode === 'single' && selectedImportDate === entry.date) ||
                    (dateMode === 'today' && entry.date === importDateStats.today) ||
                    (dateMode === 'yesterday' && entry.date === importDateStats.yesterday);
                  return (
                    <button
                      key={entry.date}
                      type="button"
                      title={`Manual: ${entry.manual} • CSV: ${entry.csv} • Excel: ${entry.excel}`}
                      onClick={() => {
                        setDateMode('single');
                        setSelectedImportDate(entry.date);
                        setPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border shrink-0 transition-colors tabular-nums ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{formatShortDateKey(entry.date)}</span>
                      <span className="px-1 rounded bg-slate-100 text-slate-700 text-[10px]">
                        {entry.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={contacts.length > 0 && selectedIds.size === contacts.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </th>
                <th className="py-3 px-3">Client Name &amp; Phone</th>
                <th className="py-3 px-3">FSSAI Licence No</th>
                <th className="py-3 px-3">Added On</th>
                <th className="py-3 px-3">Expiry Date &amp; Days Left</th>
                <th className="py-3 px-3">Renewal Status</th>
                <th className="py-3 px-3">Last Reminded</th>
                <th className="py-3 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                    Loading contacts...
                  </td>
                </tr>
              ) : contacts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center">
                    <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-600">No contacts found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Add a contact or import an Excel / CSV file to get started.
                    </p>
                  </td>
                </tr>
              ) : (
                contacts.map((contact) => {
                  const daysLeft = getDaysLeft(contact.expiryDate);
                  const lastInfo = lastStatusMap[contact._id];
                  const isSelected = selectedIds.has(contact._id);

                  return (
                    <tr
                      key={contact._id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isSelected ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(contact._id)}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          {contact.name}
                          {contact.optedOut && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-100 text-slate-500">
                              Opted Out
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {formatPhoneDisplay(contact.phone)}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-700">
                        {contact.licenceNo}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="text-xs text-slate-700 tabular-nums">
                          {contact.importDate
                            ? formatShortDateKey(contact.importDate)
                            : formatDate(contact.createdAt)}
                        </div>
                        <span
                          className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            contact.source === 'EXCEL'
                              ? 'bg-emerald-50 text-emerald-700'
                              : contact.source === 'CSV'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {contact.source || 'MANUAL'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-xs font-medium text-slate-800">
                          {formatDate(contact.expiryDate)}
                        </div>
                        <div className="mt-0.5">
                          <DaysLeftBadge
                            daysLeft={daysLeft}
                            renewalStatus={contact.renewalStatus}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <RenewalStatusBadge
                          status={contact.renewalStatus}
                          daysLeft={daysLeft}
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <DeliveryTick status={lastInfo?.status} />
                          {lastInfo?.status === 'failed' ? (
                            <span className="text-red-600 font-medium">
                              Failed{lastInfo.errorCode ? ` (${lastInfo.errorCode})` : ''}
                            </span>
                          ) : contact.lastRemindedAt ? (
                            <span>{formatRelativeTime(contact.lastRemindedAt)}</span>
                          ) : (
                            <span className="text-slate-400">Never</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 pr-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {contact.renewalStatus !== 'RENEWED' && (
                            <>
                              <button
                                onClick={() => setSendModalContact(contact)}
                                disabled={sendingId === contact._id || contact.optedOut}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs font-medium disabled:opacity-50 transition-colors"
                              >
                                {sendingId === contact._id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Send className="w-3 h-3" />
                                )}
                                Send
                              </button>
                              <button
                                onClick={() => handleMarkRenewed(contact)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                                title="Mark Renewed"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => openEditModal(contact)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            title="Edit Contact"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteContact(contact)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete Contact"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-xs text-slate-600">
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

      {/* Add / Edit Contact Modal */}
      <Modal
        open={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        title={editingContact ? 'Edit Contact' : 'Add Contact'}
        subtitle="Store client WhatsApp number and FSSAI licence expiry date."
      >
        <form onSubmit={handleSaveContact} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Client / Business Name *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Kaushal Kumar"
              className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                WhatsApp Phone *
              </label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="919876543210"
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                FSSAI Licence No *
              </label>
              <input
                type="text"
                required
                value={form.licenceNo}
                onChange={(e) => setForm({ ...form, licenceNo: e.target.value })}
                placeholder="11524036000842"
                className="w-full h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expiry Date *
              </label>
              <input
                type="date"
                required
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Renewal Status
              </label>
              <select
                value={form.renewalStatus}
                onChange={(e) => setForm({ ...form, renewalStatus: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="PENDING">PENDING</option>
                <option value="RENEWED">RENEWED</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.optedOut}
              onChange={(e) => setForm({ ...form, optedOut: e.target.checked })}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Opted out of WhatsApp reminders
          </label>
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setContactModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingContact ? 'Save Changes' : 'Create Contact'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Single Send Reminder Modal */}
      <Modal
        open={Boolean(sendModalContact)}
        onClose={() => setSendModalContact(null)}
        title="Send WhatsApp Template"
        subtitle={
          sendModalContact
            ? `Sending to ${sendModalContact.name} (${formatPhoneDisplay(sendModalContact.phone)})`
            : ''
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSingleSend} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              1. Send From (WhatsApp Number)
            </label>
            {senderNumbers.length > 0 ? (
              <select
                value={selectedSenderId}
                onChange={(e) => setSelectedSenderId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                {senderNumbers.map((num) => (
                  <option key={num.phoneNumberId} value={num.phoneNumberId}>
                    {num.label || 'Primary'} — {num.displayPhoneNumber}
                    {num.isDefault ? ' (Default)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No sender phone numbers configured yet. Add one in Settings.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              2. Choose Template
            </label>
            {loadingTemplates ? (
              <div className="h-10 px-3 flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading Meta templates...
              </div>
            ) : templates.length > 0 ? (
              <select
                value={selectedTemplateKey}
                onChange={(e) => setSelectedTemplateKey(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                {templates.map((tpl) => {
                  const key = `${tpl.name}::${tpl.language}`;
                  const comps = tpl.components || [];
                  const hasImg = comps.some(
                    (c) => String(c.type).toUpperCase() === 'HEADER' && String(c.format).toUpperCase() === 'IMAGE'
                  );
                  const btnCount =
                    comps.find((c) => String(c.type).toUpperCase() === 'BUTTONS')?.buttons?.length || 0;
                  const tags = [tpl.category || 'UTILITY', tpl.language || 'en'];
                  if (hasImg) tags.push('Image');
                  if (btnCount > 0) tags.push(`${btnCount} Btn`);
                  if (String(tpl.status).toUpperCase() !== 'APPROVED') {
                    tags.push(String(tpl.status).toUpperCase());
                  }
                  return (
                    <option key={key} value={key}>
                      {tpl.name} ({tags.join(' • ')})
                    </option>
                  );
                })}
              </select>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                Could not sync templates; will use default <span className="font-mono">hindi_template_name</span>.
              </p>
            )}
          </div>

          {selectedTemplate && (
            <div className="rounded-lg bg-[#EFEAE2] p-3 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Preview • {selectedTemplate.name}</span>
                <span className="tabular-nums">₹{selectedTemplateMeta.rateInr} / msg</span>
              </div>
              <div className="bg-[#DCF8C6] rounded-lg px-3 py-2 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto">
                {selectedTemplateMeta.bodyText || 'Template body preview unavailable'}
              </div>
              {selectedTemplateMeta.buttons.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedTemplateMeta.buttons.map((b, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-[#00A5F4]"
                    >
                      {b.text}
                    </span>
                  ))}
                </div>
              )}
              {selectedTemplateMeta.status !== 'APPROVED' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                  Warning: This template is currently <strong>{selectedTemplateMeta.status}</strong> on Meta and may fail to send.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              3. Header Image URL (optional{selectedTemplateMeta.hasImageHeader ? ' — Image template' : ''})
            </label>
            <input
              type="url"
              value={headerImageUrl}
              onChange={(e) => setHeaderImageUrl(e.target.value)}
              placeholder="Leave blank to use Settings default / template image"
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setSendModalContact(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sendingId === sendModalContact?._id}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
            >
              {sendingId === sendModalContact?._id ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Send Message
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Send Reminder Modal */}
      <Modal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title={`Bulk Send to ${selectedIds.size} Contacts`}
        subtitle="Pick the sender number and template, then send to all selected users."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleBulkSend} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              1. Send From (WhatsApp Number)
            </label>
            {senderNumbers.length > 0 ? (
              <select
                value={selectedSenderId}
                onChange={(e) => setSelectedSenderId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                {senderNumbers.map((num) => (
                  <option key={num.phoneNumberId} value={num.phoneNumberId}>
                    {num.label || 'Primary'} — {num.displayPhoneNumber}
                    {num.isDefault ? ' (Default)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No sender phone numbers configured yet. Add one in Settings.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              2. Choose Template
            </label>
            {loadingTemplates ? (
              <div className="h-10 px-3 flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading Meta templates...
              </div>
            ) : templates.length > 0 ? (
              <select
                value={selectedTemplateKey}
                onChange={(e) => setSelectedTemplateKey(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              >
                {templates.map((tpl) => {
                  const key = `${tpl.name}::${tpl.language}`;
                  const comps = tpl.components || [];
                  const hasImg = comps.some(
                    (c) => String(c.type).toUpperCase() === 'HEADER' && String(c.format).toUpperCase() === 'IMAGE'
                  );
                  const btnCount =
                    comps.find((c) => String(c.type).toUpperCase() === 'BUTTONS')?.buttons?.length || 0;
                  const tags = [tpl.category || 'UTILITY', tpl.language || 'en'];
                  if (hasImg) tags.push('Image');
                  if (btnCount > 0) tags.push(`${btnCount} Btn`);
                  if (String(tpl.status).toUpperCase() !== 'APPROVED') {
                    tags.push(String(tpl.status).toUpperCase());
                  }
                  return (
                    <option key={key} value={key}>
                      {tpl.name} ({tags.join(' • ')})
                    </option>
                  );
                })}
              </select>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                Could not sync templates; will use default <span className="font-mono">hindi_template_name</span>.
              </p>
            )}
          </div>

          {selectedTemplate && (
            <div className="rounded-lg bg-[#EFEAE2] p-3 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                <span>Preview • {selectedTemplate.name}</span>
                <span className="tabular-nums">₹{selectedTemplateMeta.rateInr} / msg</span>
              </div>
              <div className="bg-[#DCF8C6] rounded-lg px-3 py-2 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto">
                {selectedTemplateMeta.bodyText || 'Template body preview unavailable'}
              </div>
              {selectedTemplateMeta.buttons.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedTemplateMeta.buttons.map((b, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-[#00A5F4]"
                    >
                      {b.text}
                    </span>
                  ))}
                </div>
              )}
              {selectedTemplateMeta.status !== 'APPROVED' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                  Warning: This template is currently <strong>{selectedTemplateMeta.status}</strong> on Meta and may fail to send.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              3. Header Image URL (optional{selectedTemplateMeta.hasImageHeader ? ' — Image template' : ''})
            </label>
            <input
              type="url"
              value={headerImageUrl}
              onChange={(e) => setHeaderImageUrl(e.target.value)}
              placeholder="Leave blank to use Settings default / template image"
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-slate-600 tabular-nums">
            Recipients selected: <strong>{selectedIds.size}</strong> • Est. cost:{' '}
            <strong>₹{(selectedIds.size * selectedTemplateMeta.rateInr).toFixed(3)}</strong>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setBulkModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={bulkSending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-60"
            >
              {bulkSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Send to {selectedIds.size} Contacts
            </button>
          </div>
        </form>
      </Modal>

      {/* Excel / CSV Upload Modal */}
      <Modal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Import Contacts (Excel / CSV)"
        subtitle="Upload .xlsx, .xls, or .csv — grouped automatically by Import Date."
      >
        <form onSubmit={handleCsvUpload} className="space-y-4">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
            <div className="font-semibold text-slate-700 mb-1">Expected columns:</div>
            <code className="font-mono text-[11px] block bg-white border border-slate-200 rounded px-2 py-1.5">
              name,phone,licenceNo,expiryDate,renewalStatus
            </code>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Import Batch Date (defaults to Today)
            </label>
            <input
              type="date"
              value={importBatchDate}
              onChange={(e) => setImportBatchDate(e.target.value)}
              className="w-full h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>

          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-emerald-400 rounded-xl p-6 cursor-pointer transition-colors bg-slate-50/50">
            <FileSpreadsheet className="w-8 h-8 text-emerald-600" />
            <span className="text-sm font-medium text-slate-700">
              {csvFile ? csvFile.name : 'Click to select .xlsx, .xls, or .csv file'}
            </span>
            <span className="text-xs text-slate-400">Max file size: 10 MB</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
            />
          </label>

          {importResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs space-y-1">
              <div className="font-semibold text-emerald-800">
                Import Summary ({importResult.source || 'CSV'} • {importResult.importDate} • {importResult.totalRows} rows)
              </div>
              <div className="text-emerald-700 tabular-nums">
                Inserted: {importResult.inserted} • Updated: {importResult.updated} • Failed: {importResult.failed}
              </div>
              {importResult.errors?.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-red-700 max-h-24 overflow-y-auto">
                  {importResult.errors.slice(0, 10).map((err, i) => (
                    <li key={i}>
                      Row {err.row}: {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCsvModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={!csvFile || importing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#059669] text-white text-sm font-medium disabled:opacity-50"
            >
              {importing && <Loader2 className="w-4 h-4 animate-spin" />}
              Upload &amp; Import
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

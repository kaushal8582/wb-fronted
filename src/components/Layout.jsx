import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  Users,
  MessageSquareText,
  ReceiptText,
  Webhook,
  Store,
  Wallet,
  Search,
  Bell,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import { healthApi, settingsApi } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/contacts', label: 'Contacts & Queue', icon: Users },
  { to: '/templates', label: 'Templates & Rules', icon: MessageSquareText },
  { to: '/logs', label: 'Message Logs', icon: ReceiptText },
  { to: '/profile', label: 'Profile', icon: Store },
  { to: '/settings', label: 'WhatsApp API', icon: Webhook },
  { to: '/billing', label: 'Billing & Credits', icon: Wallet },
];

export default function Layout({ children }) {
  const navigate = useNavigate();
  const { user, tenant, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [apiStatus, setApiStatus] = useState({ online: false, db: 'checking' });
  const [dailyLimit, setDailyLimit] = useState(250);

  const initials = (user?.name || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const [healthRes, settingsRes] = await Promise.allSettled([
          healthApi.check(),
          settingsApi.get(),
        ]);
        if (!active) return;
        if (healthRes.status === 'fulfilled') {
          setApiStatus({
            online: true,
            db: healthRes.value.data?.db || 'connected',
          });
        } else {
          setApiStatus({ online: false, db: 'offline' });
        }
        if (settingsRes.status === 'fulfilled' && settingsRes.value.data?.dailyLimit) {
          setDailyLimit(settingsRes.value.data.dailyLimit);
        }
      } catch {
        if (active) setApiStatus({ online: false, db: 'offline' });
      }
    };
    loadStatus();
    const id = setInterval(loadStatus, 30000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    const q = globalSearch.trim();
    navigate(q ? `/contacts?search=${encodeURIComponent(q)}` : '/contacts');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[240px]">
      {/* Brand */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold text-slate-900 leading-tight truncate">
              ComplianceFlow
            </div>
            <div className="text-[11px] text-slate-500 leading-tight truncate">
              FSSAI WhatsApp CRM
            </div>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-slate-400 hover:text-slate-700 p-1"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                isActive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom Desk Info */}
      <div className="p-3 border-t border-slate-200 shrink-0">
        <div className="px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
          <div className="text-xs font-semibold text-slate-800 truncate">
            {tenant?.name || 'FSSAI Desk India'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Limit: {dailyLimit.toLocaleString('en-IN')} msgs / 24h
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                apiStatus.online && apiStatus.db === 'connected'
                  ? 'bg-emerald-500'
                  : apiStatus.online
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
            />
            <span className="text-[11px] text-slate-500 capitalize">
              API {apiStatus.online ? apiStatus.db : 'offline'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Desktop persistent 240px sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-[240px]">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex bg-slate-900/40"
          onClick={() => setSidebarOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="h-full">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[240px]">
        {/* Topbar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleGlobalSearch} className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search client, phone, or FSSAI no..."
                className="w-full h-9 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
              />
            </form>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                apiStatus.online && apiStatus.db === 'connected'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  apiStatus.online && apiStatus.db === 'connected'
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              {apiStatus.online && apiStatus.db === 'connected'
                ? 'Backend Connected'
                : apiStatus.online
                ? `DB: ${apiStatus.db}`
                : 'Backend Offline'}
            </div>

            <button
              onClick={() => navigate('/logs')}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              title="View Live Logs"
            >
              <Bell className="w-[18px] h-[18px]" />
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center">
                {initials}
              </div>
              <div className="hidden md:block leading-tight">
                <div className="text-xs font-semibold text-slate-900">
                  {user?.name || 'Admin Desk'}
                </div>
                <div className="text-[11px] text-slate-500">
                  {user?.role || 'STAFF'}
                </div>
              </div>
              <button
                onClick={logout}
                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

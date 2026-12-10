import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CheckCircle2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  User,
  Users,
  X,
} from 'lucide-react';
import { trackbuddyApi } from '../../api/trackbuddyApi';
import { useAuth } from '../../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/groups', label: 'Groups', icon: Users },
  { to: '/previous-trips', label: 'Previous Trips', icon: History },
  { to: '/balances', label: 'Balances', icon: ArrowLeftRight },
  { to: '/settlements', label: 'Settlements', icon: CheckCircle2 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/profile', label: 'Profile & Settings', icon: User },
];

function SidebarContent({ onNavigate }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    onNavigate?.();
    navigate('/auth');
  };

  return (
    <div className="flex min-h-full flex-col justify-between p-4">
      <div>
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-xl px-2 py-2 text-charcoal"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="font-display block text-lg font-bold leading-none">TrackBuddy</span>
            <span className="mt-0.5 block text-[11px] font-medium text-charcoal-soft">
              Every balance, sorted
            </span>
          </div>
        </Link>

        <div className="mt-5">
          <Link
            to="/expenses/new"
            onClick={onNavigate}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Expense
          </Link>
        </div>

        <nav className="mt-6 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-soft text-brand-hover font-semibold'
                    : 'text-charcoal-muted hover:bg-surface-muted hover:text-charcoal'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mt-4 border-t border-border-subtle pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-charcoal-muted transition-colors hover:bg-negative-soft hover:text-negative"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}

export function AppShell() {
  const { user } = useAuth();
  const drawerRef = useRef(null);
  const drawerId = useId();
  const notifRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpenAtPath, setNotifOpenAtPath] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [seenIds, setSeenIds] = useState(() => {
    try {
      const saved = localStorage.getItem('tb_seen_notifs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const location = useLocation();
  const notifOpen = notifOpenAtPath === location.pathname;

  useEffect(() => {
    let active = true;
    trackbuddyApi
      .getNotifications()
      .then((res) => {
        if (active) setNotifications(res.notifications || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const markAllRead = () => {
    const ids = notifications.map((n) => n.id);
    setSeenIds(ids);
    localStorage.setItem('tb_seen_notifs', JSON.stringify(ids));
  };

  const openDrawer = () => {
    const dialog = drawerRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    const dialog = drawerRef.current;
    if (dialog?.open) dialog.close();
    setDrawerOpen(false);
  };

  useEffect(() => {
    if (!notifOpen) return undefined;
    const onPointerDown = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpenAtPath(null);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setNotifOpenAtPath(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [notifOpen]);

  const seenSet = new Set(seenIds);
  const unreadCount = notifications.filter((n) => !seenSet.has(n.id)).length;

  return (
    <div className="flex min-h-dvh bg-canvas text-charcoal">
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border-subtle bg-surface lg:block">
        <div className="sticky top-0 h-dvh overflow-y-auto">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile native modal <dialog> navigation drawer */}
      <dialog
        ref={drawerRef}
        id={drawerId}
        aria-label="Mobile navigation"
        onClose={() => setDrawerOpen(false)}
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-hidden border-r border-border-subtle bg-surface p-0 shadow-xl"
      >
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-center justify-end border-b border-border-subtle px-4 py-3">
            <button
              type="button"
              autoFocus
              onClick={closeDrawer}
              aria-label="Close navigation menu"
              className="cursor-pointer rounded-lg p-1.5 text-charcoal-muted hover:bg-surface-muted hover:text-charcoal"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SidebarContent onNavigate={closeDrawer} />
          </div>
        </div>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border-subtle bg-surface/90 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openDrawer}
              aria-label="Open navigation menu"
              aria-controls={drawerId}
              aria-expanded={drawerOpen}
              className="rounded-xl border border-border-subtle p-2 text-charcoal-muted hover:bg-surface-muted hover:text-charcoal lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link to="/" className="font-display text-base font-bold text-charcoal lg:hidden">
              TrackBuddy
            </Link>
            <span className="hidden text-xs font-medium text-charcoal-soft sm:inline">
              Every expense. Every friend. Every balance — sorted.
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              to="/expenses/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-hover sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Add Expense</span>
              <span className="sm:hidden">Add</span>
            </Link>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() =>
                  setNotifOpenAtPath((prev) =>
                    prev === location.pathname ? null : location.pathname
                  )
                }
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative cursor-pointer rounded-xl border border-border-subtle bg-surface p-2 text-charcoal-muted transition-colors hover:bg-surface-muted hover:text-charcoal"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand" />
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-4 top-16 z-30 rounded-2xl border border-border-subtle bg-surface p-3 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 sm:max-w-[calc(100vw-2rem)]">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                      Activity
                    </span>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-medium text-brand hover:text-brand-hover"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <p className="rounded-xl bg-surface-muted px-3 py-4 text-center text-xs text-charcoal-muted">
                      No group activity yet.
                    </p>
                  ) : (
                    <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.map((item) => {
                        const isUnread = !seenSet.has(item.id);
                        return (
                          <li key={item.id}>
                            <Link
                              to={item.link || '/'}
                              onClick={() => setNotifOpenAtPath(null)}
                              className={`block rounded-xl px-3 py-2 text-xs transition-colors hover:bg-surface-muted ${
                                isUnread
                                  ? 'bg-brand-soft/60 text-charcoal'
                                  : 'bg-canvas text-charcoal-muted'
                              }`}
                            >
                              <p className="font-medium leading-snug">{item.text}</p>
                              <p className="mt-1 text-[11px] text-charcoal-soft">{item.date}</p>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-2.5 py-1.5 transition-colors hover:bg-surface-muted"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-charcoal text-xs font-bold text-white">
                {user?.initials || 'TB'}
              </span>
              <span className="hidden text-xs font-semibold text-charcoal sm:inline">
                {user?.name || 'Profile'}
              </span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

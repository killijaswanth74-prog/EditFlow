import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  ChevronsUpDown,
  CircleDollarSign,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Monitor,
  Moon,
  PackageCheck,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  WandSparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Button, Dialog } from './ui.tsx';

export interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/atlas', label: 'Chat with Atlas', icon: MessageSquareText },
  { to: '/employees', label: 'AI Employees', icon: Bot },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/studio', label: 'Editing Studio', icon: WandSparkles },
  { to: '/quality', label: 'Quality Control', icon: ShieldCheck },
  { to: '/deliveries', label: 'Deliveries', icon: PackageCheck },
  { to: '/finance', label: 'Finance', icon: CircleDollarSign },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const SIDEBAR_STORAGE_KEY = 'editflow_sidebar_collapsed';

export function Link({
  to,
  onNavigate,
  onClick,
  children,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  onNavigate?: (path: string) => void;
}) {
  return (
    <a
      href={to}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          window.history.pushState({}, '', to);
          window.dispatchEvent(new PopStateEvent('popstate'));
          onNavigate?.(to);
        }
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = name.trim().slice(0, 1).toUpperCase() || 'U';

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`user-avatar-img ${size === 'sm' ? 'w-[30px] h-[30px]' : ''}`}
      />
    );
  }

  return <span className={`ceo-avatar ${size === 'sm' ? 'small' : ''}`}>{initial}</span>;
}

export function Shell({
  pathname,
  onNavigate,
  children,
}: {
  pathname: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}) {
  const { user, signOut } = useAuth();
  const {
    settings,
    employees,
    records,
    approvals,
    pendingApprovalsCount,
    decideApproval,
    resolvedTheme,
    cycleTheme,
    setCurrency,
    error,
    refresh,
    notify,
  } = useWorkspace();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 680 : false
  );
  const [tooltip, setTooltip] = useState<{ label: string; top: number; left: number } | null>(
    null
  );

  const [notifOpen, setNotifOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const isCollapsedDesktop = collapsed && !isMobile;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 680px)');
    const syncMobile = () => {
      setIsMobile(mq.matches);
      if (!mq.matches) {
        setSidebarOpen(false);
      }
    };
    syncMobile();
    mq.addEventListener('change', syncMobile);
    return () => mq.removeEventListener('change', syncMobile);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setAccountMenuOpen(false);
        setTooltip(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountMenuOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      setTooltip(null);
      return next;
    });
  }

  function showTooltipFor(el: HTMLElement, label: string) {
    if (!isCollapsedDesktop) return;
    const rect = el.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  }

  function hideTooltip() {
    setTooltip(null);
  }

  function navigateToSettings(sectionId?: string) {
    setAccountMenuOpen(false);
    setSidebarOpen(false);
    if (pathname !== '/settings') {
      window.history.pushState({}, '', '/settings');
      window.dispatchEvent(new PopStateEvent('popstate'));
      onNavigate('/settings');
    }
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  async function handleSignOut() {
    setAccountMenuOpen(false);
    setSidebarOpen(false);
    await signOut();
    window.history.replaceState({}, '', '/login');
    window.dispatchEvent(new PopStateEvent('popstate'));
    onNavigate('/login');
    notify('Signed out successfully', 'info');
  }

  const atlasName = employees.find((e) => e.id === 'director')?.name || 'Atlas';
  const navItemsWithNames = NAV_ITEMS.map((item) =>
    item.to === '/atlas' ? { ...item, label: `Chat with ${atlasName}` } : item
  );
  const pageTitle = navItemsWithNames.find((n) => n.to === pathname)?.label ?? 'Client order';
  const pendingApprovals = approvals.filter((a) => a.status === 'Awaiting Approval');
  const activeProjectsCount = records.filter(
    (r) =>
      r.kind === 'project' &&
      !['Completed', 'Delivered'].includes(r.payload.status ?? '')
  ).length;

  const qualityQueue = records.filter(
    (r) => r.kind === 'project' && r.payload.status === 'Quality Check'
  );

  const searchMatches = query.trim()
    ? records
        .filter(
          (r) =>
            ['project', 'client'].includes(r.kind) &&
            r.payload.name.toLowerCase().includes(query.toLowerCase())
        )
        .slice(0, 7)
    : [];

  const displayName = user?.name || settings.ownerName;
  const displayEmail = user?.email || settings.billingEmail;
  const displayAvatar = user?.avatarUrl ?? null;

  const ThemeIcon =
    settings.theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''} ${
          isCollapsedDesktop ? 'sidebar-collapsed' : ''
        }`}
      >
        <div className="sidebar-header">
          <Link
            to="/"
            className="brand"
            onNavigate={(path) => {
              setSidebarOpen(false);
              onNavigate(path);
            }}
            onMouseEnter={(e) => showTooltipFor(e.currentTarget, 'EditFlow AI')}
            onMouseLeave={hideTooltip}
          >
            <span className="brand-mark">
              <WandSparkles size={20} />
            </span>
            {!isCollapsedDesktop && (
              <span>
                EditFlow<span className="brand-ai"> AI</span>
              </span>
            )}
          </Link>

          <button
            type="button"
            className="sidebar-toggle-btn sidebar-desktop-toggle"
            aria-label={isCollapsedDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsedDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggleCollapsed}
          >
            {isCollapsedDesktop ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>

          <button
            type="button"
            className="sidebar-toggle-btn sidebar-mobile-close"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div
          className="workspace-switch"
          onMouseEnter={(e) =>
            showTooltipFor(e.currentTarget, `${settings.workspaceName} · Agency workspace`)
          }
          onMouseLeave={hideTooltip}
        >
          <span className="workspace-avatar">
            {settings.workspaceName.slice(0, 1).toUpperCase() || 'E'}
          </span>
          {!isCollapsedDesktop && (
            <>
              <div className="min-w-0 flex-1">
                <strong>{settings.workspaceName}</strong>
                <small>Agency workspace</small>
              </div>
              <ChevronsUpDown size={15} />
            </>
          )}
        </div>

        {!isCollapsedDesktop && <div className="nav-label">WORKSPACE</div>}

        <nav aria-label="Main navigation">
          {navItemsWithNames.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            const badgeCount =
              item.to === '/employees'
                ? employees.length
                : item.to === '/projects'
                  ? activeProjectsCount
                  : item.to === '/atlas' && pendingApprovalsCount > 0
                    ? pendingApprovalsCount
                    : null;
            const tooltipLabel =
              badgeCount !== null ? `${item.label} (${badgeCount})` : item.label;

            return (
              <Link
                key={item.to}
                to={item.to}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                onNavigate={(path) => {
                  setSidebarOpen(false);
                  hideTooltip();
                  onNavigate(path);
                }}
                onMouseEnter={(e) => showTooltipFor(e.currentTarget, tooltipLabel)}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltipFor(e.currentTarget, tooltipLabel)}
                onBlur={hideTooltip}
                className={`nav-item ${active ? 'nav-active' : ''}`}
              >
                <Icon size={17} />
                {!isCollapsedDesktop && <span>{item.label}</span>}
                {!isCollapsedDesktop && badgeCount !== null && (
                  <span className="nav-count">{badgeCount}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div
            className="team-ready"
            onMouseEnter={(e) => showTooltipFor(e.currentTarget, 'Your AI team is ready')}
            onMouseLeave={hideTooltip}
          >
            <span className="online-dot" />
            {!isCollapsedDesktop && (
              <>
                <span>Your AI team is ready</span>
                <Sparkles size={14} />
              </>
            )}
          </div>

          <button
            type="button"
            className="help-link"
            aria-label="Help and notifications"
            onClick={() => {
              hideTooltip();
              setNotifOpen(true);
            }}
            onMouseEnter={(e) => showTooltipFor(e.currentTarget, 'Help & notifications')}
            onMouseLeave={hideTooltip}
            onFocus={(e) => showTooltipFor(e.currentTarget, 'Help & notifications')}
            onBlur={hideTooltip}
          >
            <HelpCircle size={16} />
            {!isCollapsedDesktop && (
              <>
                <span>Help &amp; notifications</span>
                <ArrowRight size={13} />
              </>
            )}
          </button>

          <div className="user-profile-wrapper" ref={accountMenuRef}>
            <button
              type="button"
              className="user-profile-trigger"
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              aria-label={`Account menu for ${displayName}`}
              onClick={() => {
                hideTooltip();
                setAccountMenuOpen((prev) => !prev);
              }}
              onMouseEnter={(e) =>
                showTooltipFor(e.currentTarget, `${displayName} (${displayEmail})`)
              }
              onMouseLeave={hideTooltip}
            >
              <UserAvatar name={displayName} avatarUrl={displayAvatar} />
              {!isCollapsedDesktop && (
                <>
                  <div className="user-profile-info">
                    <strong>{displayName}</strong>
                    <small>{displayEmail}</small>
                  </div>
                  <ChevronsUpDown size={15} className="shrink-0 opacity-70" />
                </>
              )}
            </button>

            {accountMenuOpen && (
              <div className="profile-dropdown" role="menu" aria-label="Account options">
                <div className="profile-dropdown-header">
                  <UserAvatar name={displayName} avatarUrl={displayAvatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <strong>{displayName}</strong>
                    <small>{displayEmail}</small>
                  </div>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  className="profile-dropdown-item"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setAccountModalOpen(true);
                  }}
                >
                  <UserIcon size={14} />
                  <span>My Account</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="profile-dropdown-item"
                  onClick={() => navigateToSettings('account-settings')}
                >
                  <SlidersHorizontal size={14} />
                  <span>Account Settings</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="profile-dropdown-item"
                  onClick={() => navigateToSettings('appearance-settings')}
                >
                  <Palette size={14} />
                  <span>Theme Settings</span>
                </button>

                <div className="profile-dropdown-divider" />

                <button
                  type="button"
                  role="menuitem"
                  className="profile-dropdown-item danger"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {tooltip && isCollapsedDesktop && (
        <div
          className="sidebar-tooltip"
          role="tooltip"
          style={{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }}
        >
          {tooltip.label}
        </div>
      )}

      {sidebarOpen && (
        <div className="mobile-scrim" onClick={() => setSidebarOpen(false)} />
      )}

      <div className={`main-shell ${isCollapsedDesktop ? 'main-shell-collapsed' : ''}`}>
        <header className="topbar">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label="Open menu"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </Button>
            <span className="breadcrumb">
              Workspace <span>/</span> <strong>{pageTitle}</strong>
            </span>
          </div>

          <div className="header-actions">
            <div className="search-field">
              <Search size={16} />
              <input
                ref={searchInputRef}
                aria-label="Search agency"
                placeholder="Search anything..."
                value={query}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd>⌘ K</kbd>

              {searchOpen && query.trim() && (
                <div className="search-results">
                  {searchMatches.length ? (
                    searchMatches.map((m) => (
                      <Link
                        key={m.id}
                        to={m.kind === 'client' ? '/clients' : '/projects'}
                        onNavigate={(p) => {
                          setSearchOpen(false);
                          setQuery('');
                          onNavigate(p);
                        }}
                      >
                        <span>{m.payload.name}</span>
                        <ArrowRight size={13} />
                      </Link>
                    ))
                  ) : (
                    <p>No matching records</p>
                  )}
                </div>
              )}
            </div>

            <Button
              variant="ghost"
              size="sm"
              aria-label={`Switch currency (current ${settings.currency})`}
              title="Toggle currency (USD / INR)"
              onClick={() =>
                void setCurrency(settings.currency === 'USD' ? 'INR' : 'USD')
              }
              className="text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] px-2 h-8 tabular-nums"
            >
              {settings.currency === 'INR' ? '₹ INR' : '$ USD'}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label={`Switch theme (current ${settings.theme})`}
              title={`Theme: ${settings.theme} (click to switch)`}
              onClick={() => void cycleTheme()}
              className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] h-8 w-8"
            >
              <ThemeIcon size={16} />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Notifications"
              className="notification-button h-8 w-8"
              onClick={() => setNotifOpen(true)}
            >
              <Bell size={16} />
              {(qualityQueue.length > 0 || pendingApprovalsCount > 0) && <span />}
            </Button>

            <div className="header-divider" />

            <Button
              variant="ghost"
              className="header-profile"
              aria-label="Open account details"
              onClick={() => setAccountModalOpen(true)}
            >
              <UserAvatar name={displayName} avatarUrl={displayAvatar} size="sm" />
              <ChevronsUpDown size={13} />
            </Button>
          </div>
        </header>

        <main className="main-content">
          {error && (
            <div className="mb-4 flex items-center justify-between rounded-md border border-[var(--destructive)] bg-[var(--card)] px-4 py-2.5 text-xs">
              <span>{error}</span>
              <Button variant="link" onClick={() => void refresh()}>
                Retry
              </Button>
            </div>
          )}
          {children}
        </main>

        <footer className="main-footer">
          <span>© 2026 {settings.workspaceName}</span>
          <span>
            <span className="online-dot" /> Workspace synced
          </span>
        </footer>
      </div>

      <Dialog
        open={notifOpen}
        onOpenChange={setNotifOpen}
        title="Notifications & CEO Approvals"
        description="Pending approvals, quality checks, and upcoming deadlines."
      >
        {pendingApprovals.map((app) => (
          <div key={app.id} className="notification-row">
            <ShieldCheck size={18} className="text-[var(--primary)] shrink-0" />
            <div>
              <strong>{app.title}</strong>
              <p>{app.description}</p>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                onClick={() =>
                  void decideApproval(app.id, 'Approved')
                    .then(() => notify('Approved'))
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : 'Failed', 'error')
                    )
                }
              >
                Approve
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void decideApproval(app.id, 'Rejected')
                    .then(() => notify('Rejected', 'info'))
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : 'Failed', 'error')
                    )
                }
              >
                Reject
              </Button>
            </div>
          </div>
        ))}
        {qualityQueue.map((item) => (
          <div key={item.id} className="notification-row">
            <ShieldCheck size={18} className="text-[var(--orange)] shrink-0" />
            <div>
              <strong>{item.payload.name}</strong>
              <p>Ready for your quality review</p>
            </div>
            <Link
              to="/quality"
              onNavigate={(p) => {
                setNotifOpen(false);
                onNavigate(p);
              }}
            >
              <Button variant="outline" size="sm">
                Review
              </Button>
            </Link>
          </div>
        ))}
        {!qualityQueue.length && !pendingApprovals.length && (
          <div className="flex items-center gap-2 py-4 text-xs text-[var(--muted-foreground)]">
            <CheckCircle2 size={16} className="text-[var(--success)]" />
            <span>All approvals and quality checks are up to date.</span>
          </div>
        )}
        <p className="mt-4 text-xs text-[var(--muted-foreground)]">
          Your workspace changes, custom AI staff names, theme, and currency preferences are saved automatically.
        </p>
      </Dialog>

      <Dialog
        open={accountModalOpen}
        onOpenChange={setAccountModalOpen}
        title="My Account"
        description={`Signed in to ${settings.workspaceName}`}
      >
        <div className="flex flex-col gap-3 text-xs">
          <div className="flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--muted)] px-3.5 py-3">
            <UserAvatar name={displayName} avatarUrl={displayAvatar} />
            <div className="min-w-0 flex-1">
              <strong className="block text-sm truncate">{displayName}</strong>
              <span className="block text-[var(--muted-foreground)] truncate">{displayEmail}</span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--muted)] px-3 py-2.5">
            <span className="text-[var(--muted-foreground)]">Authentication</span>
            <strong>Email &amp; Password</strong>
          </div>
          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--muted)] px-3 py-2.5">
            <span className="text-[var(--muted-foreground)]">Email status</span>
            <strong className={user?.emailVerified ? 'text-[var(--success)]' : ''}>
              {user?.emailVerified ? 'Verified' : 'Pending verification'}
            </strong>
          </div>
          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--muted)] px-3 py-2.5">
            <span className="text-[var(--muted-foreground)]">Theme preference</span>
            <strong className="capitalize">{settings.theme}</strong>
          </div>
          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--muted)] px-3 py-2.5">
            <span className="text-[var(--muted-foreground)]">Display currency</span>
            <strong>{settings.currency}</strong>
          </div>

          <div className="form-footer">
            <Button
              variant="outline"
              onClick={() => {
                setAccountModalOpen(false);
                void handleSignOut();
              }}
            >
              <LogOut size={13} /> Sign Out
            </Button>
            <Button
              onClick={() => {
                setAccountModalOpen(false);
                navigateToSettings('account-settings');
              }}
            >
              Account Settings
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

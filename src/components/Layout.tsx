import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { LogOut, QrCode, ScanLine, Home, ShieldAlert, Database, ScrollText, Settings, KeyRound, Menu, X, Hash } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Feature } from '../types';
import { cx } from '../lib/format';
import { Loading } from './ui';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // Users with a temporary password must set their own before using the app.
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <>{children}</>;
}

/** Blocks direct URL access to screens the user's role does not allow. */
export function RequireFeature({ feature, children }: { feature: Feature | 'admin'; children: ReactNode }) {
  const { can, isAdmin } = useAuth();
  const allowed = feature === 'admin' ? isAdmin : can(feature);
  if (!allowed) return <AccessDenied />;
  return <>{children}</>;
}

function AccessDenied() {
  return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
      <h1 className="mt-3 text-lg font-semibold text-slate-900">You don’t have access to this screen</h1>
      <p className="mt-1 text-sm text-slate-500">Your role does not include this feature. Ask an administrator if you need access.</p>
      <Link to="/" className="btn btn-primary mt-5">
        Back to home
      </Link>
    </div>
  );
}

export function KancorLogo({ className }: { className?: string }) {
  return <img src="/brand/kancor.png" alt="Kancor" className={className} />;
}

export function ManeLogo({ className }: { className?: string }) {
  return <img src="/brand/mane.png" alt="Mane" className={className} />;
}

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

function SideNavLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cx(
          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
          isActive ? 'bg-brand-100/25 text-white ring-1 ring-inset ring-brand-100/40' : 'text-white/85 hover:bg-white/10 hover:text-white',
        )
      }
    >
      {item.icon}
      {item.label}
    </NavLink>
  );
}

function SidebarContent() {
  const { user, role, can, isAdmin } = useAuth();
  const main: NavItem[] = [
    { to: '/', label: 'Home', icon: <Home className="h-4 w-4" />, end: true },
    ...(can('generate') ? [{ to: '/generate', label: 'Generate QR Code', icon: <QrCode className="h-4 w-4" /> }] : []),
    ...(can('scan') ? [{ to: '/scan', label: 'Scan QR Code', icon: <ScanLine className="h-4 w-4" /> }] : []),
  ];
  const admin: NavItem[] = [
    { to: '/admin/master-data', label: 'Master Data', icon: <Database className="h-4 w-4" /> },
    { to: '/admin/code-key', label: 'Code Key', icon: <Hash className="h-4 w-4" /> },
    { to: '/admin/activity', label: 'Activity Log', icon: <ScrollText className="h-4 w-4" /> },
    { to: '/admin/settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="bg-brand-gradient flex h-full flex-col text-white">
      {/* Same height as the page header (h-24) so the two line up */}
      <div className="flex h-24 shrink-0 items-center border-b border-white/15 px-4">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <img src="/brand/mane-kancor-white.png" alt="Mane Kancor" className="h-7 w-auto shrink-0" />
          <span className="min-w-0 border-l border-white/30 pl-2.5">
            <span className="block whitespace-nowrap text-sm font-semibold leading-tight text-white">Kancor Trace</span>
            <span className="mt-0.5 block whitespace-nowrap text-[11px] leading-tight text-white/75">Signed in as {role?.name}</span>
          </span>
        </Link>
      </div>

      <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3">
        {main.map((n) => (
          <SideNavLink key={n.to} item={n} />
        ))}
        {isAdmin && (
          <>
            <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-white/60">Admin</p>
            {admin.map((n) => (
              <SideNavLink key={n.to} item={n} />
            ))}
          </>
        )}
      </nav>

      <div className="border-t border-white/15 px-3 py-4">
        <div className="px-3">
          <p className="truncate text-sm font-semibold">{user?.name}</p>
          <p className="truncate text-xs text-white/70">
            {role?.name} · {user?.email}
          </p>
        </div>
        <div className="mt-3 flex gap-1">
          <NavLink to="/change-password" className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-white/85 hover:bg-white/10">
            <KeyRound className="h-3.5 w-3.5" /> Change password
          </NavLink>
        </div>
      </div>
    </div>
  );
}

/** Header across the content area, aligned with the sidebar's "Kancor Trace" row. */
function PageTopBar() {
  const { user, logout } = useAuth();

  return (
    <header className="z-20 flex h-24 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:sticky lg:top-0 lg:px-8">
      <div className="flex min-w-0 items-center gap-4">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-slate-900">Welcome, {user?.name.split(' ')[0]}</p>
        </div>
      </div>
      <button
        onClick={logout}
        className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-slate-50"
      >
        <LogOut className="h-4 w-4" /> Log out
      </button>
    </header>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="bg-brand-gradient sticky top-0 z-30 flex h-14 items-center gap-3 px-4 text-white shadow-md lg:hidden">
        <button className="-ml-1 rounded-lg p-2 hover:bg-white/10" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <img src="/brand/mane-kancor-white.png" alt="" className="h-6 w-auto" />
        <span className="truncate text-sm font-semibold">Kancor Trace</span>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            <SidebarContent />
            <button className="absolute right-3 top-3 rounded-lg p-1.5 text-white/80 hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <div className="lg:ml-72">
        <PageTopBar />
        <main className="px-4 py-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

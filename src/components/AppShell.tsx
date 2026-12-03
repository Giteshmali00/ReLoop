import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { getInitials, getShortName } from '../lib/format';
import { SafeImage } from './SafeImage';

export function AppShell({
  children,
  variant = 'public',
}: {
  children: React.ReactNode;
  variant?: 'public' | 'admin';
}) {
  const { pathname, searchParams, navigate } = useRouter();
  const { user, unreadNotifications, logout, toast, dismissToast } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isClearanceBrowse = pathname === '/browse' && searchParams.get('clearance') === 'true';

  const handleNav = (e: React.MouseEvent, to: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    navigate(to);
  };

  const handleListAnItem = (e: React.MouseEvent) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (!user) {
      navigate('/auth?next=%2Fadd-listing');
      return;
    }
    if (user.role === 'admin') {
      navigate('/admin');
      return;
    }
    if (user.verificationStatus !== 'verified') {
      navigate('/verification');
      return;
    }
    navigate('/add-listing');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  if (variant === 'admin') {
    const adminLinks = [
      { to: '/admin', label: 'Overview', active: pathname === '/admin' },
      { to: '/admin/verifications', label: 'Verifications', active: pathname === '/admin/verifications' },
      { to: '/admin/listings', label: 'Moderation', active: pathname === '/admin/listings' },
      { to: '/admin/students', label: 'Students', active: pathname === '/admin/students' },
      { to: '/admin/handovers', label: 'Handovers & Reports', active: pathname === '/admin/handovers' },
    ];

    return (
      <div className="min-h-screen flex flex-col bg-surface text-on-surface">
        <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
          <div className="max-w-7xl mx-auto px-4 md:px-page-margin h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-6 lg:gap-8">
              <a
                href="/admin"
                onClick={(e) => handleNav(e, '/admin')}
                className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
              >
                <span className="w-9 h-9 rounded bg-inverse-surface text-inverse-on-surface flex items-center justify-center">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    admin_panel_settings
                  </span>
                </span>
                <span className="flex flex-col">
                  <span className="font-headline text-title-lg text-on-surface leading-none">ReLoop Admin</span>
                  <span className="font-label text-label-sm text-on-surface-variant">MET Pilot Operations</span>
                </span>
              </a>

              <nav aria-label="Admin navigation" className="hidden lg:flex items-center gap-1">
                {adminLinks.map((lnk) => (
                  <a
                    key={lnk.to}
                    href={lnk.to}
                    onClick={(e) => handleNav(e, lnk.to)}
                    aria-current={lnk.active ? 'page' : undefined}
                    className={`px-3 py-2 rounded font-label text-label-lg transition-colors duration-state-change ${
                      lnk.active
                        ? 'bg-primary-tint text-on-primary-tint'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                    }`}
                  >
                    {lnk.label}
                  </a>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-label text-label-md">
                Ops Admin · {getShortName(user?.name || 'P. Nair')}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-on-surface-variant hover:border-primary hover:text-primary"
              >
                Sign out
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle admin menu"
                className="lg:hidden w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-on-surface"
              >
                <span className="material-symbols-outlined">{mobileMenuOpen ? 'close' : 'menu'}</span>
              </button>
            </div>
          </div>

          {mobileMenuOpen ? (
            <nav aria-label="Mobile admin navigation" className="lg:hidden border-t border-outline-variant bg-surface-container-lowest px-4 py-3 flex flex-col gap-1">
              {adminLinks.map((lnk) => (
                <a
                  key={lnk.to}
                  href={lnk.to}
                  onClick={(e) => handleNav(e, lnk.to)}
                  className={`px-3 py-2 rounded font-label text-label-lg ${
                    lnk.active ? 'bg-primary-tint text-on-primary-tint' : 'text-on-surface-variant'
                  }`}
                >
                  {lnk.label}
                </a>
              ))}
            </nav>
          ) : null}
        </header>

        <ToastBanner toast={toast} onDismiss={dismissToast} />
        <main className="flex-1 flex flex-col">{children}</main>

        <footer className="bg-surface-container-lowest border-t border-outline-variant mt-auto">
          <div className="max-w-7xl mx-auto px-4 md:px-page-margin py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p className="font-body text-body-sm text-on-surface-variant">
              ReLoop Admin Console · MET Institute of Management · All mutations are audited.
            </p>
            <span className="font-mono text-body-sm text-on-surface-variant">Role: Administrator (No Trading)</span>
          </div>
        </footer>
      </div>
    );
  }

  const navItems = [
    { to: '/', label: 'Home', active: pathname === '/' || pathname === '/home' },
    { to: '/browse', label: 'Browse', active: pathname === '/browse' && !isClearanceBrowse },
    { to: '/browse?clearance=true', label: 'Graduation Clearance', active: isClearanceBrowse },
    ...(user?.role === 'student'
      ? [{ to: '/dashboard', label: 'Dashboard', active: pathname.startsWith('/dashboard') || pathname.startsWith('/favorites') || pathname.startsWith('/verification') }]
      : []),
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin Console', active: pathname.startsWith('/admin') }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 md:px-page-margin h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 lg:gap-8">
            <a
              href="/"
              onClick={(e) => handleNav(e, '/')}
              className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
            >
              <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  recycling
                </span>
              </span>
              <span className="flex flex-col">
                <span className="font-headline text-title-lg text-on-surface leading-none">ReLoop</span>
                <span className="font-label text-label-sm text-on-surface-variant">
                  MET Institute of Management
                </span>
              </span>
            </a>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <a
                  key={item.to}
                  href={item.to}
                  onClick={(e) => handleNav(e, item.to)}
                  aria-current={item.active ? 'page' : undefined}
                  className={`px-3.5 py-2 rounded font-label text-label-lg transition-colors duration-state-change ${
                    item.active
                      ? 'bg-primary-tint text-on-primary-tint'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {user?.role === 'student' ? (
              <a
                href="/dashboard#notifications"
                onClick={(e) => handleNav(e, '/dashboard#notifications')}
                aria-label={`Notifications (${unreadNotifications} unread)`}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-container-low text-on-surface-variant hover:text-primary transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  notifications
                </span>
                {unreadNotifications > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-primary text-on-primary font-label text-label-sm tabular-nums"
                  >
                    {unreadNotifications}
                  </span>
                ) : null}
              </a>
            ) : null}

            {user?.role !== 'admin' ? (
              <a
                href="/add-listing"
                onClick={handleListAnItem}
                className="hidden sm:inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  add_circle
                </span>
                <span>List an item</span>
              </a>
            ) : null}

            {user ? (
              <div className="flex items-center gap-2">
                <a
                  href={user.role === 'admin' ? '/admin' : '/dashboard'}
                  onClick={(e) => handleNav(e, user.role === 'admin' ? '/admin' : '/dashboard')}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-surface-container-low border border-outline-variant hover:border-primary transition-colors duration-state-change"
                >
                  {user.avatarUrl ? (
                    <SafeImage
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm flex items-center justify-center">
                      {getInitials(user.name)}
                    </span>
                  )}
                  <span className="hidden lg:inline font-label text-label-md text-on-surface">
                    {getShortName(user.name)}
                  </span>
                  {user.verificationStatus === 'verified' ? (
                    <span
                      className="material-symbols-outlined text-body-lg text-primary material-symbols-filled"
                      title="Verified Student"
                    >
                      verified
                    </span>
                  ) : null}
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    logout
                  </span>
                </button>
              </div>
            ) : (
              <a
                href="/auth"
                onClick={(e) => handleNav(e, '/auth')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg hover:border-primary hover:text-primary transition-colors"
              >
                <span>Sign in</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-on-surface"
            >
              <span className="material-symbols-outlined">{mobileMenuOpen ? 'close' : 'menu'}</span>
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-outline-variant bg-surface-container-lowest px-4 py-3 flex flex-col gap-1.5"
          >
            {navItems.map((item) => (
              <a
                key={item.to}
                href={item.to}
                onClick={(e) => handleNav(e, item.to)}
                className={`px-3 py-2 rounded font-label text-label-lg ${
                  item.active ? 'bg-primary-tint text-on-primary-tint' : 'text-on-surface-variant'
                }`}
              >
                {item.label}
              </a>
            ))}
            {user?.role === 'student' ? (
              <>
                <a
                  href="/favorites"
                  onClick={(e) => handleNav(e, '/favorites')}
                  className="px-3 py-2 rounded font-label text-label-lg text-on-surface-variant"
                >
                  Saved Favorites
                </a>
                <a
                  href="/add-listing"
                  onClick={handleListAnItem}
                  className="px-3 py-2 rounded font-label text-label-lg bg-primary text-on-primary text-center mt-1"
                >
                  List an item
                </a>
              </>
            ) : null}
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-2 rounded font-label text-label-lg text-left text-error"
              >
                Sign out
              </button>
            ) : null}
          </nav>
        ) : null}
      </header>

      <ToastBanner toast={toast} onDismiss={dismissToast} />
      <main className="flex-1 flex flex-col">{children}</main>

      <footer className="bg-surface-container-lowest border-t border-outline-variant mt-auto">
        <div className="max-w-7xl mx-auto px-4 md:px-page-margin py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <p className="font-title text-title-md text-on-surface">ReLoop · MET Institute of Management</p>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Closed-loop campus reuse pilot. No online payments or shipping — all handovers happen in person on campus.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-label text-label-md text-on-surface-variant">
            <a href="/browse" onClick={(e) => handleNav(e, '/browse')} className="hover:text-primary">
              Browse
            </a>
            <a
              href="/browse?clearance=true"
              onClick={(e) => handleNav(e, '/browse?clearance=true')}
              className="hover:text-primary"
            >
              Graduation Clearance
            </a>
            <a
              href={user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/auth'}
              onClick={(e) =>
                handleNav(e, user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/auth')
              }
              className="hover:text-primary"
            >
              {user?.role === 'admin' ? 'Admin Console' : 'Student Dashboard'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { tone: 'success' | 'error' | 'info'; text: string } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const toneClass =
    toast.tone === 'success'
      ? 'bg-success-container text-on-success-container border-success/30'
      : toast.tone === 'error'
      ? 'bg-error-container text-on-error-container border-error/30'
      : 'bg-primary-tint text-on-primary-tint border-primary/30';

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm w-full px-4 pointer-events-none">
      <div
        role="status"
        className={`pointer-events-auto border rounded-md px-4 py-3 shadow-md flex items-start justify-between gap-3 ${toneClass}`}
      >
        <span className="font-body text-body-md">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="shrink-0 opacity-75 hover:opacity-100"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            close
          </span>
        </button>
      </div>
    </div>
  );
}

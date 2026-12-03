/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RouterProvider, useRouter } from './context/RouterContext';
import { AddListingPage } from './pages/AddListingPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminHandoversPage } from './pages/AdminHandoversPage';
import { AdminListingsPage } from './pages/AdminListingsPage';
import { AdminStudentsPage } from './pages/AdminStudentsPage';
import { AdminVerificationsPage } from './pages/AdminVerificationsPage';
import { AuthPage } from './pages/AuthPage';
import { BrowsePage } from './pages/BrowsePage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HandoverDetailPage } from './pages/HandoverDetailPage';
import { HomePage } from './pages/HomePage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { VerificationPage } from './pages/VerificationPage';

function RouteContent() {
  const { pathname, search, navigate } = useRouter();
  const { user, loading, showToast } = useAuth();

  const normalizedPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  const fullTarget = `${normalizedPath}${search}`;

  const isAdminRoute = normalizedPath === '/admin' || normalizedPath.startsWith('/admin/');
  const isStudentOnlyRoute =
    normalizedPath === '/dashboard' ||
    normalizedPath === '/add-listing' ||
    normalizedPath.startsWith('/edit-listing/') ||
    normalizedPath === '/verification' ||
    normalizedPath === '/favorites';
  const isParticipantRoute = normalizedPath.startsWith('/handovers/');

  useEffect(() => {
    if (loading) return;

    if (!user && (isAdminRoute || isStudentOnlyRoute || isParticipantRoute)) {
      navigate(`/auth?next=${encodeURIComponent(fullTarget)}`, { replace: true });
      return;
    }

    if (user && user.role !== 'admin' && isAdminRoute) {
      showToast('Administrator access required for the Admin Console.', 'error');
      navigate('/dashboard', { replace: true });
      return;
    }

    if (user && user.role === 'admin' && isStudentOnlyRoute) {
      showToast('Administrator accounts moderate the marketplace and do not trade as students.', 'info');
      navigate('/admin', { replace: true });
    }
  }, [
    loading,
    user,
    isAdminRoute,
    isStudentOnlyRoute,
    isParticipantRoute,
    fullTarget,
    navigate,
    showToast,
  ]);

  if (normalizedPath === '/auth') {
    return <AuthPage />;
  }

  if (loading && (isAdminRoute || isStudentOnlyRoute || isParticipantRoute)) {
    return (
      <AppShell variant={isAdminRoute ? 'admin' : 'public'}>
        <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-12">
          <div className="h-64 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
        </div>
      </AppShell>
    );
  }

  if (isAdminRoute) {
    if (!user || user.role !== 'admin') return null;

    let adminPage: React.ReactNode = <AdminDashboardPage />;
    if (normalizedPath === '/admin/verifications') {
      adminPage = <AdminVerificationsPage />;
    } else if (normalizedPath === '/admin/listings') {
      adminPage = <AdminListingsPage />;
    } else if (normalizedPath === '/admin/students') {
      adminPage = <AdminStudentsPage />;
    } else if (normalizedPath === '/admin/handovers') {
      adminPage = <AdminHandoversPage />;
    }

    return <AppShell variant="admin">{adminPage}</AppShell>;
  }

  if (isStudentOnlyRoute) {
    if (!user || user.role !== 'student') return null;
  }

  if (isParticipantRoute && !user) {
    return null;
  }

  let page: React.ReactNode = null;

  if (normalizedPath === '/' || normalizedPath === '/home') {
    page = <HomePage />;
  } else if (normalizedPath === '/browse') {
    page = <BrowsePage />;
  } else if (normalizedPath.startsWith('/listings/')) {
    const id = decodeURIComponent(normalizedPath.slice('/listings/'.length));
    page = <ListingDetailPage listingId={id} />;
  } else if (normalizedPath.startsWith('/profile/')) {
    const id = decodeURIComponent(normalizedPath.slice('/profile/'.length));
    page = <PublicProfilePage profileId={id} />;
  } else if (normalizedPath === '/dashboard') {
    page = <StudentDashboardPage />;
  } else if (normalizedPath === '/add-listing') {
    page = <AddListingPage />;
  } else if (normalizedPath.startsWith('/edit-listing/')) {
    const id = decodeURIComponent(normalizedPath.slice('/edit-listing/'.length));
    page = <AddListingPage editListingId={id} />;
  } else if (normalizedPath === '/verification') {
    page = <VerificationPage />;
  } else if (normalizedPath.startsWith('/handovers/')) {
    const id = decodeURIComponent(normalizedPath.slice('/handovers/'.length));
    page = <HandoverDetailPage handoverId={id} />;
  } else if (normalizedPath === '/favorites') {
    page = <FavoritesPage />;
  } else {
    page = (
      <div className="max-w-3xl mx-auto px-4 md:px-page-margin py-16 text-center flex flex-col items-center gap-4">
        <span className="material-symbols-outlined text-headline-lg text-outline" aria-hidden="true">
          explore_off
        </span>
        <h1 className="font-headline text-headline-md text-on-surface">Page not found</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          The requested campus marketplace route does not exist.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
        >
          Back to ReLoop Home
        </button>
      </div>
    );
  }

  return <AppShell variant="public">{page}</AppShell>;
}

export default function App() {
  return (
    <RouterProvider>
      <AuthProvider>
        <RouteContent />
      </AuthProvider>
    </RouterProvider>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { ReasonModal } from '../components/ReasonModal';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import {
  formatINR,
  formatISTDateTime,
  getHandoverStatusMeta,
  getListingStatusMeta,
  getRequestStatusMeta,
  getVerificationMeta,
} from '../lib/format';
import { api, ApiError } from '../services/api';
import type { Handover, Listing, ListingRequest, NotificationItem } from '../types';

type DashboardTab = 'overview' | 'listings' | 'requests' | 'profile';

export function StudentDashboardPage() {
  const { navigate, hash } = useRouter();
  const { user, refreshAuth, showToast } = useAuth();

  const [tab, setTab] = useState<DashboardTab>('overview');
  const [counts, setCounts] = useState({
    myListingsTotal: 0,
    myListingsApproved: 0,
    myListingsPending: 0,
    myRequestsTotal: 0,
    myRequestsAccepted: 0,
    myRequestsPending: 0,
    favoritesCount: 0,
    reviewsDueCount: 0,
  });
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [myRequests, setMyRequests] = useState<ListingRequest[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<ListingRequest[]>([]);
  const [openHandovers, setOpenHandovers] = useState<Handover[]>([]);
  const [reviewsDue, setReviewsDue] = useState<Handover[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [listingFilter, setListingFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals
  const [declineTarget, setDeclineTarget] = useState<ListingRequest | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<Listing | null>(null);
  const [cancelHandoverTarget, setCancelHandoverTarget] = useState<Handover | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  // Profile & Password forms
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileGradYear, setProfileGradYear] = useState(user?.graduationYear ? String(user.graduationYear) : '');
  const [showCoursePublicly, setShowCoursePublicly] = useState(user?.showCoursePublicly ?? true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getStudentDashboard();
      setCounts(data.counts);
      setMyListings(data.myListings);
      setMyRequests(data.myRequests);
      setIncomingRequests(data.incomingRequests);
      setOpenHandovers(data.openHandovers);
      setReviewsDue(data.reviewsDue);
      setNotifications(data.notifications);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (user) {
      setProfileName(user.name);
      setProfilePhone(user.phone || '');
      setProfileGradYear(user.graduationYear ? String(user.graduationYear) : '');
      setShowCoursePublicly(user.showCoursePublicly);
    }
  }, [user]);

  useEffect(() => {
    if (hash === '#notifications') {
      const el = document.getElementById('notifications');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hash]);

  const handleAcceptRequest = async (reqId: string) => {
    setBusyId(reqId);
    try {
      const res = await api.acceptRequest(reqId);
      showToast('Buyer accepted and listing reserved! Opening handover.', 'success');
      await refreshAuth();
      navigate(`/handovers/${res.handover.id}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not accept request.', 'error');
      await loadDashboard();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDecline = async ({ reason }: { reason: string }) => {
    if (!declineTarget) return;
    setModalBusy(true);
    try {
      await api.declineRequest(declineTarget.id, reason || undefined);
      setDeclineTarget(null);
      showToast('Request declined.', 'info');
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to decline request.', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleConfirmCompletion = async (handoverId: string) => {
    setBusyId(handoverId);
    try {
      const res = await api.confirmHandoverCompletion(handoverId);
      if (res.handover.status === 'completed') {
        showToast('Handover mutually completed! Leave a review now.', 'success');
      } else {
        showToast('Your completion confirmation was saved. Waiting for the other student.', 'info');
      }
      await refreshAuth();
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not confirm completion.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancelHandover = async ({ reason, selected }: { reason: string; selected?: string }) => {
    if (!cancelHandoverTarget) return;
    setModalBusy(true);
    try {
      await api.cancelHandover(cancelHandoverTarget.id, {
        outcome: selected === 'failed' ? 'failed' : 'cancelled',
        reason,
      });
      setCancelHandoverTarget(null);
      showToast('Handover closed and listing reopened to Approved.', 'info');
      await refreshAuth();
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to close handover.', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleConfirmWithdraw = async ({ reason }: { reason: string }) => {
    if (!withdrawTarget) return;
    setModalBusy(true);
    try {
      await api.withdrawListing(withdrawTarget.id, reason || undefined);
      setWithdrawTarget(null);
      showToast('Listing withdrawn.', 'info');
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to withdraw listing.', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    setBusyId(reqId);
    try {
      await api.cancelRequest(reqId);
      showToast('Pending request cancelled.', 'info');
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to cancel request.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkNotificationRead = async (notif: NotificationItem) => {
    if (!notif.read) {
      await api.markNotificationRead(notif.id);
      await refreshAuth();
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    }
    if (notif.targetRoute) {
      navigate(notif.targetRoute);
    }
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    await refreshAuth();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All notifications marked read.', 'info');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await api.updateProfile({
        name: profileName,
        phone: profilePhone.trim() || undefined,
        graduationYear: profileGradYear ? Number(profileGradYear) : undefined,
        showCoursePublicly,
      });
      await refreshAuth();
      showToast('Profile settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not update profile.', 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not change password.', 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  if (!user) return null;

  const verMeta = getVerificationMeta(user.verificationStatus);
  const filteredListings =
    listingFilter === 'all' ? myListings : myListings.filter((l) => l.status === listingFilter);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-8">
      {/* Welcome & Verification Status Banner */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-2">
            <span
              role="status"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md ${verMeta.className}`}
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {user.verificationStatus === 'verified' ? 'verified' : 'badge'}
              </span>
              <span>
                {verMeta.label}
                {user.graduationYear ? ` · Class of ${user.graduationYear}` : ''}
              </span>
            </span>
          </div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Manage your listings, incoming buyer requests, campus handovers, and pending reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user.verificationStatus !== 'verified' ? (
            <button
              type="button"
              onClick={() => navigate('/verification')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                verified_user
              </span>
              <span>{user.verificationStatus === 'pending' ? 'View Verification Status' : 'Verify Student ID'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('/add-listing?clearance=true&bundle=true')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-secondary-tint text-on-secondary-tint font-label text-label-lg hover:opacity-90"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  school
                </span>
                <span>Create Clearance Bundle</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/add-listing')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  add_circle
                </span>
                <span>Add Listing</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Verification Gate Alert when not verified */}
      {user.verificationStatus !== 'verified' ? (
        <section className="bg-surface-container-low border border-outline-variant rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary text-title-lg mt-0.5" aria-hidden="true">
              info
            </span>
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                {user.verificationStatus === 'pending'
                  ? 'Your MET ID submission is awaiting campus review'
                  : user.verificationStatus === 'rejected'
                  ? 'Your previous verification was rejected — please resubmit'
                  : 'Verify your MET student ID to start listing or requesting'}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                You can browse approved listings and save favorites anytime. Creating listings or sending buyer
                requests unlocks once an admin approves your ID.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/verification')}
            className="px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-primary hover:border-primary shrink-0"
          >
            Open Verification
          </button>
        </section>
      ) : null}

      {/* Data-Derived Personal Counts */}
      <section aria-label="Personal activity summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <button
          type="button"
          onClick={() => setTab('listings')}
          className="text-left h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-title text-title-md text-on-surface">My Listings</h2>
            <span className="font-mono text-headline-md text-primary tabular-nums">{counts.myListingsTotal}</span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {counts.myListingsApproved} Approved · {counts.myListingsPending} Pending Approval
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('requests')}
          className="text-left h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-title text-title-md text-on-surface">My Requests</h2>
            <span className="font-mono text-headline-md text-primary tabular-nums">{counts.myRequestsTotal}</span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {counts.myRequestsAccepted} Accepted · {counts.myRequestsPending} Pending
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/favorites')}
          className="text-left h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-title text-title-md text-on-surface">Favorites</h2>
            <span className="font-mono text-headline-md text-primary tabular-nums">{counts.favoritesCount}</span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">Saved campus listings →</p>
        </button>

        <button
          type="button"
          onClick={() => {
            if (reviewsDue[0]) navigate(`/handovers/${reviewsDue[0].id}`);
            else setTab('overview');
          }}
          className="text-left h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-title text-title-md text-on-surface">Reviews Due</h2>
            <span className="font-mono text-headline-md text-secondary tabular-nums">{counts.reviewsDueCount}</span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">Unlocked after handover</p>
        </button>
      </section>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3">
        {[
          { id: 'overview', label: 'Overview & Notifications' },
          { id: 'listings', label: `My Listings (${myListings.length})` },
          { id: 'requests', label: `My Requests (${myRequests.length})` },
          { id: 'profile', label: 'Profile & Password' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as DashboardTab)}
            className={`px-4 py-2 rounded font-label text-label-lg transition-colors ${
              tab === item.id
                ? 'bg-primary-tint text-on-primary-tint'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      ) : tab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Open Handovers, Reviews Due & Incoming Requests */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Open Handovers */}
            {openHandovers.length > 0 ? (
              openHandovers.map((h) => {
                const hMeta = getHandoverStatusMeta(h.status);
                const myConfirmed = h.myRole === 'seller' ? Boolean(h.sellerConfirmedAt) : Boolean(h.buyerConfirmedAt);
                return (
                  <section
                    key={h.id}
                    className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <h2 className="font-headline text-headline-sm text-on-surface">
                          Open Handover {h.code}
                        </h2>
                      </div>
                      <span
                        role="status"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md shrink-0 ${hMeta.className}`}
                      >
                        <span>{hMeta.label}</span>
                      </span>
                    </div>

                    <div className="flex items-start gap-4 p-4 rounded bg-surface-container-low border border-outline-variant">
                      <SafeImage
                        src={h.listingImage}
                        alt={h.listingTitle || 'Listing'}
                        className="w-16 h-16 rounded-sm object-cover shrink-0"
                      />
                      <div className="flex-1">
                        <h3 className="font-title text-title-md text-on-surface">{h.listingTitle}</h3>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {h.myRole === 'seller' ? 'Buyer' : 'Seller'}: {h.counterpartName}
                          {h.plan ? ` · ${h.plan.location} · ${formatISTDateTime(h.plan.scheduledAt)}` : ' · Meetup plan not set yet'}
                        </p>
                        <p className="font-body text-body-sm text-primary mt-1.5">
                          {myConfirmed
                            ? 'You confirmed completion — awaiting the other student.'
                            : 'Meet on campus and confirm independently once completed.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/handovers/${h.id}`)}
                        className="px-4 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-lg hover:border-primary"
                      >
                        Open Handover Details
                      </button>
                      {!myConfirmed ? (
                        <button
                          type="button"
                          disabled={busyId === h.id}
                          onClick={() => handleConfirmCompletion(h.id)}
                          className="px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60"
                        >
                          {busyId === h.id ? 'Confirming...' : 'Confirm Handover Completed'}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setCancelHandoverTarget(h)}
                        className="px-4 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface-variant font-label text-label-lg hover:border-error hover:text-error"
                      >
                        Cancel / Report No-Show
                      </button>
                    </div>
                  </section>
                );
              })
            ) : (
              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6">
                <h2 className="font-headline text-headline-sm text-on-surface">Open Handovers</h2>
                <p className="font-body text-body-md text-on-surface-variant mt-1">
                  You have no open handovers right now. Accepted requests create a campus handover here.
                </p>
              </section>
            )}

            {/* Pending Reviews Reminder */}
            {reviewsDue.length > 0 ? (
              <section className="bg-secondary-tint border border-outline-variant rounded-md p-5 flex flex-col gap-3">
                <h2 className="font-title text-title-md text-on-secondary-tint">
                  Reviews Due ({reviewsDue.length})
                </h2>
                {reviewsDue.map((h) => (
                  <div
                    key={h.id}
                    className="bg-surface-container-lowest border border-outline-variant rounded p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-title text-title-md text-on-surface">{h.listingTitle}</p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Completed handover {h.code} with {h.counterpartName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/handovers/${h.id}`)}
                      className="px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-md shrink-0"
                    >
                      Rate 1–5 ★
                    </button>
                  </div>
                ))}
              </section>
            ) : null}

            {/* Incoming Request Queue */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-sm text-on-surface">Incoming Requests</h2>
                <span className="font-label text-label-md text-on-surface-variant shrink-0">
                  {incomingRequests.length} pending
                </span>
              </div>

              {incomingRequests.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5">
                  <p className="font-body text-body-md text-on-surface-variant">
                    No pending incoming buyer requests at the moment.
                  </p>
                </div>
              ) : (
                incomingRequests.map((req) => (
                  <article
                    key={req.id}
                    className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-4"
                  >
                    <header className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-title text-title-md text-on-surface">
                          {req.buyer?.name || 'Verified Student'}
                          {req.buyer?.course ? ` · ${req.buyer.course}` : ''}
                        </h3>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          For:{' '}
                          <a
                            href={`/listings/${req.listingId}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(`/listings/${req.listingId}`);
                            }}
                            className="text-primary hover:underline"
                          >
                            {req.listingTitle}
                          </a>{' '}
                          · {req.buyer?.ratingAverage ? `${req.buyer.ratingAverage} ★` : 'No ratings yet'}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-md shrink-0">
                        {req.requestType === 'buy' && req.offerPrice
                          ? `Buy · ${formatINR(req.offerPrice)}`
                          : req.requestType === 'exchange'
                          ? 'Exchange'
                          : 'Claim · Free'}
                      </span>
                    </header>
                    <div>
                      {req.exchangeOffer ? (
                        <p className="font-body text-body-sm text-primary mb-1">
                          Offered in exchange: {req.exchangeOffer}
                        </p>
                      ) : null}
                      <p className="font-body text-body-md text-on-surface-variant">“{req.message}”</p>
                    </div>
                    <footer className="flex items-center gap-3 pt-2 border-t border-outline-variant">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleAcceptRequest(req.id)}
                        className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60"
                      >
                        {busyId === req.id ? 'Accepting...' : 'Accept One Buyer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeclineTarget(req)}
                        className="px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface-variant font-label text-label-lg hover:border-error hover:text-error"
                      >
                        Decline
                      </button>
                    </footer>
                  </article>
                ))
              )}
            </section>
          </div>

          {/* Right: Notifications Feed */}
          <aside
            id="notifications"
            className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-on-surface">Notifications</h2>
              {notifications.some((n) => !n.read) ? (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Mark all read
                </button>
              ) : null}
            </div>

            {notifications.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant">
                No notifications yet. Activity updates appear here.
              </p>
            ) : (
              <ul className="divide-y divide-outline-variant">
                {notifications.map((notif) => (
                  <li key={notif.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationRead(notif)}
                      className="w-full text-left flex items-start gap-3 hover:bg-surface-container-low p-2 rounded transition-colors"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1.5 ${
                          notif.read ? 'bg-outline-variant' : 'bg-primary'
                        }`}
                        aria-label={notif.read ? 'Read' : 'Unread'}
                      />
                      <div className="flex-1">
                        <p className={`font-body text-body-md ${notif.read ? 'text-on-surface-variant' : 'text-on-surface font-medium'}`}>
                          {notif.message}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5 tabular-nums">
                          {formatISTDateTime(notif.createdAt)}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      ) : tab === 'listings' ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { val: 'all', label: 'All' },
                { val: 'approved', label: 'Approved' },
                { val: 'pending_approval', label: 'Pending Approval' },
                { val: 'reserved', label: 'Reserved' },
                { val: 'completed', label: 'Completed' },
                { val: 'rejected', label: 'Rejected' },
                { val: 'withdrawn', label: 'Withdrawn' },
              ].map((st) => (
                <button
                  key={st.val}
                  type="button"
                  onClick={() => setListingFilter(st.val)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-md border ${
                    listingFilter === st.val
                      ? 'bg-primary-tint text-on-primary-tint border-primary'
                      : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            {user.verificationStatus === 'verified' ? (
              <button
                type="button"
                onClick={() => navigate('/add-listing')}
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md"
              >
                New Listing
              </button>
            ) : null}
          </div>

          {filteredListings.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center">
              <p className="font-body text-body-md text-on-surface-variant">
                No listings match this filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredListings.map((l) => {
                const stMeta = getListingStatusMeta(l.status);
                const canEdit =
                  (l.status === 'pending_approval' || l.status === 'rejected' || l.status === 'approved') &&
                  (l.pendingRequestsCount || 0) === 0;
                const canWithdraw =
                  l.status !== 'reserved' && l.status !== 'completed' && l.status !== 'withdrawn' && l.status !== 'removed';
                return (
                  <article
                    key={l.id}
                    className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <SafeImage
                        src={l.images[0]}
                        alt={l.title}
                        className="w-20 h-20 rounded-sm object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${stMeta.className}`}>
                            {stMeta.label}
                          </span>
                          {l.isBundle ? (
                            <span className="px-2 py-0.5 rounded-full bg-secondary-tint text-on-secondary-tint font-label text-label-sm">
                              {l.bundleItems.length} Items
                            </span>
                          ) : null}
                        </div>
                        <h3 className="font-title text-title-md text-on-surface truncate">{l.title}</h3>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {l.listingType === 'sell'
                            ? formatINR(l.price)
                            : l.listingType === 'donate'
                            ? 'Free · Donate'
                            : `Exchange: ${l.exchangeWanted}`}{' '}
                          · {l.pendingRequestsCount || 0} pending request
                          {(l.pendingRequestsCount || 0) === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    {l.status === 'rejected' && l.moderationReason ? (
                      <p className="font-body text-body-sm text-on-error-container bg-error-container px-3 py-2 rounded">
                        Rejected: {l.moderationReason}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant mt-auto">
                      <button
                        type="button"
                        onClick={() => navigate(`/listings/${l.id}`)}
                        className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-on-surface hover:border-primary"
                      >
                        View / Requests
                      </button>
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/edit-listing/${l.id}`)}
                          className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-primary hover:border-primary"
                        >
                          Edit
                        </button>
                      ) : null}
                      {canWithdraw ? (
                        <button
                          type="button"
                          onClick={() => setWithdrawTarget(l)}
                          className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-error hover:border-error"
                        >
                          Withdraw
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : tab === 'requests' ? (
        <section className="flex flex-col gap-4">
          {myRequests.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center">
              <p className="font-body text-body-md text-on-surface-variant">
                You have not requested any campus listings yet.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {myRequests.map((r) => {
                const st = getRequestStatusMeta(r.status);
                return (
                  <article
                    key={r.id}
                    className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <SafeImage
                        src={r.listingImage}
                        alt={r.listingTitle || 'Listing'}
                        className="w-16 h-16 rounded-sm object-cover shrink-0"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${st.className}`}>
                            {st.label}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-variant">
                            Seller: {r.sellerName}
                          </span>
                        </div>
                        <a
                          href={`/listings/${r.listingId}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(`/listings/${r.listingId}`);
                          }}
                          className="font-title text-title-md text-on-surface hover:text-primary"
                        >
                          {r.listingTitle}
                        </a>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          “{r.message}”
                        </p>
                        {r.closeReason ? (
                          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                            Note: {r.closeReason}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {r.handoverId ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/handovers/${r.handoverId}`)}
                          className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md"
                        >
                          Open Handover
                        </button>
                      ) : null}
                      {r.status === 'pending' ? (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleCancelRequest(r.id)}
                          className="px-4 py-2 rounded border border-outline-variant font-label text-label-md text-error hover:border-error"
                        >
                          Cancel Request
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4"
          >
            <h2 className="font-headline text-headline-sm text-on-surface">Profile &amp; Handover Contact</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Your mobile number stays hidden publicly and is only shared with your counterpart during an open
              handover.
            </p>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Display name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">10-digit Indian mobile</span>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="9820451209"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-lg"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Expected graduation year</span>
                <select
                  value={profileGradYear}
                  onChange={(e) => setProfileGradYear(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-lg"
                >
                  <option value="">Not set</option>
                  {[2026, 2027, 2028, 2029, 2030, 2031, 2032].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={showCoursePublicly}
                onChange={(e) => setShowCoursePublicly(e.target.checked)}
                className="rounded text-primary focus:ring-primary border-outline"
              />
              <span className="font-body text-body-md text-on-surface">
                Show my course and graduation year on my public profile
              </span>
            </label>

            <div className="pt-2">
              <button
                type="submit"
                disabled={profileSaving}
                className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60"
              >
                {profileSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4"
          >
            <h2 className="font-headline text-headline-sm text-on-surface">Change Password</h2>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Current password</span>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">New password</span>
              <input
                type="password"
                required
                minLength={8}
                maxLength={72}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="8–72 chars, 1 letter & 1 digit"
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg"
              />
            </label>
            <button
              type="submit"
              disabled={profileSaving}
              className="px-5 py-2.5 rounded border border-outline-variant font-label text-label-lg text-on-surface hover:border-primary"
            >
              Update Password
            </button>
          </form>
        </div>
      )}

      {/* Modals */}
      <ReasonModal
        open={Boolean(declineTarget)}
        title="Decline buyer request"
        description={`Decline ${declineTarget?.buyer?.name || 'this student'}'s request.`}
        confirmLabel="Decline Request"
        confirmTone="error"
        reasonLabel="Optional message"
        required={false}
        busy={modalBusy}
        onCancel={() => setDeclineTarget(null)}
        onConfirm={handleConfirmDecline}
      />

      <ReasonModal
        open={Boolean(withdrawTarget)}
        title="Withdraw listing"
        description={`Withdrawing "${withdrawTarget?.title}" closes pending requests and hides it from browse.`}
        confirmLabel="Withdraw Listing"
        confirmTone="error"
        reasonLabel="Withdrawal note"
        required={false}
        busy={modalBusy}
        onCancel={() => setWithdrawTarget(null)}
        onConfirm={handleConfirmWithdraw}
      />

      <ReasonModal
        open={Boolean(cancelHandoverTarget)}
        title="Cancel or report no-show"
        description={`Closing ${cancelHandoverTarget?.code} reopens the listing to Approved.`}
        confirmLabel="Close Handover"
        confirmTone="error"
        selectLabel="Outcome"
        selectOptions={[
          { value: 'cancelled', label: 'Cancelled mutually / schedule change' },
          { value: 'failed', label: 'Failed / Counterpart No-Show' },
        ]}
        reasonLabel="Reason"
        reasonPlaceholder="Explain why the campus handover did not complete..."
        minLength={5}
        maxLength={255}
        required
        busy={modalBusy}
        onCancel={() => setCancelHandoverTarget(null)}
        onConfirm={handleConfirmCancelHandover}
      />
    </div>
  );
}

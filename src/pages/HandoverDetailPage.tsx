import React, { useCallback, useEffect, useState } from 'react';
import { ReasonModal } from '../components/ReasonModal';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import {
  formatINR,
  formatISTDate,
  formatISTDateTime,
  formatPhoneIN,
  getHandoverStatusMeta,
} from '../lib/format';
import { api, ApiError } from '../services/api';
import type { Handover, Listing, ListingRequest, PublicSellerSummary, Review } from '../types';

export function HandoverDetailPage({ handoverId }: { handoverId: string }) {
  const { navigate } = useRouter();
  const { user, refreshAuth, showToast } = useAuth();

  const [handover, setHandover] = useState<Handover | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [reqRecord, setReqRecord] = useState<ListingRequest | null>(null);
  const [seller, setSeller] = useState<PublicSellerSummary | null>(null);
  const [buyer, setBuyer] = useState<PublicSellerSummary | null>(null);
  const [counterpartPhone, setCounterpartPhone] = useState<string | null>(null);
  const [myReview, setMyReview] = useState<Review | null>(null);
  const [counterpartReview, setCounterpartReview] = useState<Review | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Plan editor
  const [editingPlan, setEditingPlan] = useState(false);
  const [planLocation, setPlanLocation] = useState('MET Library Foyer');
  const [planDateTime, setPlanDateTime] = useState('');
  const [planNote, setPlanNote] = useState('');

  // Review form
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const [busy, setBusy] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const loadHandover = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getHandover(handoverId);
      setHandover(res.handover);
      setListing(res.listing);
      setReqRecord(res.request);
      setSeller(res.seller);
      setBuyer(res.buyer);
      setCounterpartPhone(res.counterpartPhone);
      setMyReview(res.myReview);
      setCounterpartReview(res.counterpartReview);

      if (res.handover.plan) {
        setPlanLocation(res.handover.plan.location);
        setPlanNote(res.handover.plan.note || '');
      }
      // Default datetime-local input to tomorrow 4:00 PM local time
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      tomorrow.setHours(16, 0, 0, 0);
      const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setPlanDateTime(localIso);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load handover.');
    } finally {
      setLoading(false);
    }
  }, [handoverId]);

  useEffect(() => {
    void loadHandover();
  }, [loadHandover]);

  if (loading) {
    return (
      <div className="max-w-6xl w-full mx-auto px-4 md:px-page-margin py-8">
        <div className="h-96 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      </div>
    );
  }

  if (error || !handover || !user) {
    return (
      <div className="max-w-3xl w-full mx-auto px-4 md:px-page-margin py-12">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center flex flex-col items-center gap-3">
          <h1 className="font-headline text-headline-md text-on-surface">Handover unavailable</h1>
          <p className="font-body text-body-md text-on-surface-variant">{error || 'Handover not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="mt-2 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const isSeller = user.id === handover.sellerId;
  const isBuyer = user.id === handover.buyerId;
  const isOpen = handover.status === 'awaiting_plan' || handover.status === 'planned';
  const counterpart = isSeller ? buyer : seller;
  const stMeta = getHandoverStatusMeta(handover.status);
  const myConfirmed = isSeller ? Boolean(handover.sellerConfirmedAt) : Boolean(handover.buyerConfirmedAt);
  const canConfirmPlan =
    isOpen &&
    handover.plan &&
    !handover.plan.confirmedAt &&
    handover.plan.proposedBy !== user.id;

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const iso = new Date(planDateTime).toISOString();
      await api.proposeHandoverPlan(handover.id, {
        location: planLocation,
        scheduledAt: iso,
        note: planNote.trim() || undefined,
      });
      setEditingPlan(false);
      showToast('Campus meetup plan proposed to your counterpart.', 'success');
      await loadHandover();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to save meetup plan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPlan = async () => {
    setBusy(true);
    try {
      await api.confirmHandoverPlan(handover.id);
      showToast('Meetup plan confirmed!', 'success');
      await loadHandover();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to confirm plan.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCompletion = async () => {
    setBusy(true);
    try {
      const res = await api.confirmHandoverCompletion(handover.id);
      if (res.handover.status === 'completed') {
        showToast('Both students confirmed! Handover complete and reviews unlocked.', 'success');
      } else {
        showToast('Your confirmation was recorded. Waiting for the other student.', 'info');
      }
      await refreshAuth();
      await loadHandover();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to confirm completion.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelHandover = async ({ reason, selected }: { reason: string; selected?: string }) => {
    setBusy(true);
    try {
      await api.cancelHandover(handover.id, {
        outcome: selected === 'failed' ? 'failed' : 'cancelled',
        reason,
      });
      setCancelModalOpen(false);
      showToast('Handover closed and listing reopened to Approved.', 'info');
      await refreshAuth();
      await loadHandover();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to close handover.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createReview({
        handoverId: handover.id,
        rating,
        comment: reviewComment.trim() || undefined,
      });
      showToast('Review submitted!', 'success');
      await refreshAuth();
      await loadHandover();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      {/* Breadcrumb & Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <a
            href={user.role === 'admin' ? '/admin/handovers' : '/dashboard'}
            onClick={(e) => {
              e.preventDefault();
              navigate(user.role === 'admin' ? '/admin/handovers' : '/dashboard');
            }}
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-primary mb-2"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>{user.role === 'admin' ? 'Back to Handover Ledger' : 'Back to Dashboard'}</span>
          </a>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-headline text-headline-md text-on-surface">
              Campus Handover {handover.code}
            </h1>
            <span
              role="status"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md ${stMeta.className}`}
            >
              <span>{stMeta.label}</span>
            </span>
          </div>
        </div>

        {isOpen && (isSeller || isBuyer) ? (
          <button
            type="button"
            onClick={() => setCancelModalOpen(true)}
            className="self-start sm:self-auto px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface-variant hover:border-error hover:text-error"
          >
            Cancel / Report No-Show
          </button>
        ) : null}
      </div>

      {handover.closeReason ? (
        <div className="p-4 rounded-md bg-surface-container border border-outline-variant font-body text-body-md text-on-surface">
          <strong>Closure note:</strong> {handover.closeReason}
        </div>
      ) : null}

      {handover.adminForceNote ? (
        <div className="p-4 rounded-md bg-primary-tint border border-outline-variant font-body text-body-md text-on-primary-tint">
          <strong>Admin resolution note:</strong> {handover.adminForceNote}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Plan, Two-Party Confirmation & Review */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Campus Meetup Plan */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-on-surface">Campus meetup plan</h2>
              {handover.plan ? (
                <span
                  className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                    handover.plan.confirmedAt
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {handover.plan.confirmedAt ? 'Confirmed by both' : 'Awaiting counterpart confirmation'}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant font-label text-label-sm">
                  {handover.planSkipped ? 'Completed without formal plan' : 'Optional · Not scheduled yet'}
                </span>
              )}
            </div>

            {handover.plan && !editingPlan ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded bg-surface-container-low border border-outline-variant">
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Location</dt>
                  <dd className="font-title text-title-md text-on-surface mt-0.5">{handover.plan.location}</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Date &amp; Time (IST)</dt>
                  <dd className="font-mono text-title-md text-on-surface mt-0.5 tabular-nums">
                    {formatISTDateTime(handover.plan.scheduledAt)}
                  </dd>
                </div>
                {handover.plan.note ? (
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-variant">Note</dt>
                    <dd className="font-body text-body-md text-on-surface-variant mt-0.5">
                      “{handover.plan.note}”
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}

            {isOpen && (isSeller || isBuyer) && (!handover.plan || editingPlan) ? (
              <form onSubmit={handleSavePlan} className="flex flex-col gap-3 p-4 rounded bg-surface-container-low border border-outline-variant">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">Campus location</span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={150}
                      value={planLocation}
                      onChange={(e) => setPlanLocation(e.target.value)}
                      className="px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">Date &amp; time</span>
                    <input
                      type="datetime-local"
                      required
                      value={planDateTime}
                      onChange={(e) => setPlanDateTime(e.target.value)}
                      className="px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-mono text-body-md"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface">Meetup note (optional)</span>
                  <input
                    type="text"
                    maxLength={255}
                    value={planNote}
                    onChange={(e) => setPlanNote(e.target.value)}
                    placeholder="e.g., Right after 4 PM lecture near Library desk"
                    className="px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-md"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-container"
                  >
                    {busy ? 'Saving...' : 'Propose Plan'}
                  </button>
                  {editingPlan ? (
                    <button
                      type="button"
                      onClick={() => setEditingPlan(false)}
                      className="px-4 py-2 rounded border border-outline-variant font-label text-label-md text-on-surface"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}

            {isOpen && (isSeller || isBuyer) && handover.plan && !editingPlan ? (
              <div className="flex flex-wrap items-center gap-3">
                {canConfirmPlan ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmPlan}
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
                  >
                    Confirm Meetup Plan
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setEditingPlan(true)}
                  className="px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface hover:border-primary"
                >
                  Propose Updated Time / Place
                </button>
              </div>
            ) : null}
          </section>

          {/* Two-Party Completion Confirmation */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-on-surface">
              Independent completion confirmation
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Both the seller and buyer must confirm independently after meeting in person. Neither party can
              complete the handover alone.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className={`p-4 rounded border border-outline-variant flex items-center gap-3 ${
                  handover.sellerConfirmedAt
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface-container-low text-on-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-title-lg ${
                    handover.sellerConfirmedAt ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {handover.sellerConfirmedAt ? 'check_circle' : 'schedule'}
                </span>
                <div>
                  <p className="font-title text-title-md">
                    Seller {isSeller ? '(You)' : `(${seller?.name || 'Seller'})`}
                  </p>
                  <p className="font-body text-body-sm">
                    {handover.sellerConfirmedAt
                      ? `Confirmed · ${formatISTDateTime(handover.sellerConfirmedAt)}`
                      : 'Awaiting confirmation'}
                  </p>
                </div>
              </div>

              <div
                className={`p-4 rounded border border-outline-variant flex items-center gap-3 ${
                  handover.buyerConfirmedAt
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface-container-low text-on-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-title-lg ${
                    handover.buyerConfirmedAt ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {handover.buyerConfirmedAt ? 'check_circle' : 'schedule'}
                </span>
                <div>
                  <p className="font-title text-title-md">
                    Buyer {isBuyer ? '(You)' : `(${buyer?.name || 'Buyer'})`}
                  </p>
                  <p className="font-body text-body-sm">
                    {handover.buyerConfirmedAt
                      ? `Confirmed · ${formatISTDateTime(handover.buyerConfirmedAt)}`
                      : 'Awaiting confirmation'}
                  </p>
                </div>
              </div>
            </div>

            {isOpen && (isSeller || isBuyer) && !myConfirmed ? (
              <div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmCompletion}
                  className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60"
                >
                  {busy ? 'Confirming...' : 'Confirm Handover Completed'}
                </button>
              </div>
            ) : null}
          </section>

          {/* Post-Completion Review */}
          {handover.status !== 'completed' ? (
            <section className="bg-surface-container-low border border-outline-variant rounded-md p-6 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                  lock
                </span>
                <h2 className="font-headline text-headline-sm text-on-surface">Post-handover review</h2>
              </div>
              <p className="font-body text-body-md text-on-surface-variant">
                {handover.status === 'cancelled' || handover.status === 'failed'
                  ? 'Reviews are unavailable because this handover was cancelled or failed.'
                  : `1–5 star ratings unlock automatically once both parties confirm handover completion.`}
              </p>
            </section>
          ) : (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h2 className="font-headline text-headline-sm text-on-surface">Post-handover review</h2>

              {myReview ? (
                <div className="p-4 rounded bg-success-container text-on-success-container">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-md">Your review submitted</span>
                    <span className="font-mono text-title-md tabular-nums">{myReview.rating}.0 ★</span>
                  </div>
                  {myReview.comment ? (
                    <p className="font-body text-body-md mt-1">“{myReview.comment}”</p>
                  ) : null}
                </div>
              ) : isSeller || isBuyer ? (
                <form onSubmit={handleSubmitReview} className="flex flex-col gap-4">
                  <div>
                    <span className="block font-label text-label-md text-on-surface mb-2">
                      Rate {counterpart?.name || 'your counterpart'} (1–5 stars)
                    </span>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          className={`px-3 py-2 rounded border font-mono text-title-md ${
                            rating >= star
                              ? 'bg-secondary-tint border-secondary text-secondary'
                              : 'bg-surface-container-low border-outline-variant text-on-surface-variant'
                          }`}
                        >
                          {star} ★
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">
                      Review comment (optional, up to 500 chars)
                    </span>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share punctuality and item condition feedback..."
                      className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-md"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="self-start px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
                  >
                    {busy ? 'Submitting...' : 'Submit Review'}
                  </button>
                </form>
              ) : null}

              {counterpartReview ? (
                <div className="p-4 rounded bg-surface-container-low border border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-md text-on-surface">
                      Review from {counterpart?.name || 'Counterpart'}
                    </span>
                    <span className="font-mono text-title-md text-on-surface tabular-nums">
                      {counterpartReview.rating}.0 ★
                    </span>
                  </div>
                  {counterpartReview.comment ? (
                    <p className="font-body text-body-md text-on-surface-variant mt-1">
                      “{counterpartReview.comment}”
                    </p>
                  ) : null}
                  <p className="font-body text-body-sm text-on-surface-variant mt-1">
                    {formatISTDate(counterpartReview.createdAt)}
                  </p>
                </div>
              ) : null}
            </section>
          )}
        </div>

        {/* Right Column: Item Summary & Counterpart Contact */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          {listing ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex items-center gap-4">
              <SafeImage
                src={listing.images[0]}
                alt={listing.title}
                className="w-20 h-20 rounded-sm object-cover shrink-0"
              />
              <div>
                <span className="font-label text-label-sm text-primary">
                  Accepted {reqRecord?.requestType === 'buy' ? 'Buy' : reqRecord?.requestType === 'exchange' ? 'Exchange' : 'Claim'} Request
                </span>
                <a
                  href={`/listings/${listing.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/listings/${listing.id}`);
                  }}
                  className="block font-title text-title-md text-on-surface hover:text-primary mt-0.5"
                >
                  {listing.title}
                </a>
                <p className="font-mono text-title-lg text-on-surface mt-1 tabular-nums">
                  {listing.listingType === 'sell'
                    ? formatINR(reqRecord?.offerPrice || listing.price)
                    : listing.listingType === 'donate'
                    ? 'Free'
                    : reqRecord?.exchangeOffer || listing.exchangeWanted}
                </p>
              </div>
            </section>
          ) : null}

          {counterpart ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-on-surface">Counterpart Details</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm">
                  {isOpen ? 'Open handover only' : 'Contact closed'}
                </span>
              </div>

              <a
                href={`/profile/${counterpart.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/profile/${counterpart.id}`);
                }}
                className="flex items-center gap-3 group"
              >
                <SafeImage
                  src={counterpart.avatarUrl}
                  alt={counterpart.name}
                  fallbackIcon="person"
                  className="w-12 h-12 rounded-full object-cover border border-outline-variant"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="font-title text-title-md text-on-surface group-hover:text-primary">
                      {counterpart.name}
                    </p>
                    {counterpart.verificationStatus === 'verified' ? (
                      <span
                        className="material-symbols-outlined text-body-lg text-primary material-symbols-filled"
                        title="Verified Student"
                      >
                        verified
                      </span>
                    ) : null}
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {counterpart.course ? `${counterpart.course} · ` : ''}
                    {counterpart.ratingAverage !== null
                      ? `${counterpart.ratingAverage} ★ (${counterpart.reviewCount} reviews)`
                      : 'No ratings yet'}
                  </p>
                </div>
              </a>

              {isOpen && counterpartPhone ? (
                <div className="p-3.5 rounded bg-surface-container-low border border-outline-variant flex items-center justify-between">
                  <div>
                    <p className="font-label text-label-sm text-on-surface-variant">
                      Phone (for meetup coordination)
                    </p>
                    <p className="font-mono text-title-md text-on-surface tabular-nums mt-0.5">
                      {formatPhoneIN(counterpartPhone)}
                    </p>
                  </div>
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">
                    call
                  </span>
                </div>
              ) : null}

              <p className="font-body text-body-sm text-on-surface-variant">
                Contact details are visible only to the two participants while this handover is open and
                disappear once completed or cancelled.
              </p>
            </section>
          ) : null}
        </aside>
      </div>

      <ReasonModal
        open={cancelModalOpen}
        title="Cancel or report no-show"
        description="Closing this handover immediately unlocks the listing back to Approved so the seller can accept another student."
        confirmLabel="Close Handover"
        confirmTone="error"
        selectLabel="Outcome"
        selectOptions={[
          { value: 'cancelled', label: 'Cancelled mutually / schedule change' },
          { value: 'failed', label: 'Failed / Counterpart No-Show' },
        ]}
        reasonLabel="Reason"
        reasonPlaceholder="Explain why the handover did not complete..."
        minLength={5}
        maxLength={255}
        required
        busy={busy}
        onCancel={() => setCancelModalOpen(false)}
        onConfirm={handleCancelHandover}
      />
    </div>
  );
}

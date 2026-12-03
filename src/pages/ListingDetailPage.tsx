import React, { useCallback, useEffect, useState } from 'react';
import { ReasonModal } from '../components/ReasonModal';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import {
  formatINR,
  formatISTDateTime,
  getListingStatusMeta,
  getListingTypeLabel,
  getRequestStatusMeta,
  getShortName,
} from '../lib/format';
import { api, ApiError } from '../services/api';
import type { Listing, ListingRequest } from '../types';

export function ListingDetailPage({ listingId }: { listingId: string }) {
  const { navigate } = useRouter();
  const { user, showToast, refreshAuth } = useAuth();

  const [listing, setListing] = useState<Listing | null>(null);
  const [myRequest, setMyRequest] = useState<ListingRequest | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<ListingRequest[]>([]);
  const [activeHandoverId, setActiveHandoverId] = useState<string | null>(null);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Buyer Request Form state
  const [offerPrice, setOfferPrice] = useState('');
  const [exchangeOffer, setExchangeOffer] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modals
  const [reportOpen, setReportOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [declineRequestTarget, setDeclineRequestTarget] = useState<ListingRequest | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getListingDetail(listingId);
      setListing(res.listing);
      setMyRequest(res.myRequest);
      setIncomingRequests(res.incomingRequests);
      setActiveHandoverId(res.activeHandoverId);
      setSelectedPhotoIdx(0);
      if (res.listing.listingType === 'sell' && res.listing.price) {
        setOfferPrice(String(res.listing.price));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Listing not found.');
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, user?.id]);

  const handleToggleFavorite = async () => {
    if (!listing) return;
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`/listings/${listing.id}`)}`);
      return;
    }
    if (user.role === 'admin') {
      showToast('Admin accounts cannot save favorites.', 'info');
      return;
    }
    try {
      if (listing.isFavorited) {
        await api.removeFavorite(listing.id);
        setListing({ ...listing, isFavorited: false });
        showToast('Removed from saved favorites.', 'info');
      } else {
        await api.addFavorite(listing.id);
        setListing({ ...listing, isFavorited: true });
        showToast('Saved to favorites.', 'success');
      }
    } catch {
      showToast('Unable to update favorites.', 'error');
    }
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing) return;
    setSubmitting(true);
    try {
      await api.createRequest({
        listingId: listing.id,
        message,
        offerPrice: listing.listingType === 'sell' && offerPrice ? Number(offerPrice) : undefined,
        exchangeOffer: listing.listingType === 'exchange' ? exchangeOffer : undefined,
      });
      showToast('Request sent to the seller!', 'success');
      setMessage('');
      await refreshAuth();
      await loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not send request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelMyRequest = async () => {
    if (!myRequest) return;
    setSubmitting(true);
    try {
      await api.cancelRequest(myRequest.id);
      showToast('Your pending request was cancelled.', 'info');
      await loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to cancel request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptBuyer = async (reqId: string) => {
    setSubmitting(true);
    try {
      const res = await api.acceptRequest(reqId);
      showToast('Buyer accepted and listing reserved! Handover created.', 'success');
      await refreshAuth();
      navigate(`/handovers/${res.handover.id}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to accept request.', 'error');
      await loadDetail();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDecline = async ({ reason }: { reason: string }) => {
    if (!declineRequestTarget) return;
    setModalBusy(true);
    try {
      await api.declineRequest(declineRequestTarget.id, reason || undefined);
      setDeclineRequestTarget(null);
      showToast('Request declined.', 'info');
      await loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to decline request.', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleConfirmWithdraw = async ({ reason }: { reason: string }) => {
    if (!listing) return;
    setModalBusy(true);
    try {
      await api.withdrawListing(listing.id, reason || undefined);
      setWithdrawOpen(false);
      showToast('Listing withdrawn from campus discovery.', 'info');
      navigate('/dashboard');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to withdraw listing.', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  const handleConfirmReport = async ({ reason, selected }: { reason: string; selected?: string }) => {
    if (!listing) return;
    setModalBusy(true);
    try {
      await api.createReport({
        listingId: listing.id,
        reason: selected || 'Misleading condition',
        detail: reason,
      });
      setReportOpen(false);
      showToast('Report submitted to campus moderators.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not submit report.', 'error');
    } finally {
      setModalBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8">
        <div className="h-96 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="max-w-3xl w-full mx-auto px-4 md:px-page-margin py-12">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-headline-lg text-outline" aria-hidden="true">
            inventory_2
          </span>
          <h1 className="font-headline text-headline-md text-on-surface">Listing unavailable</h1>
          <p className="font-body text-body-md text-on-surface-variant">{error || 'This listing could not be found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/browse')}
            className="mt-2 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Back to Browse
          </button>
        </div>
      </div>
    );
  }

  const isOwner = user?.id === listing.sellerId;
  const isAdmin = user?.role === 'admin';
  const statusMeta = getListingStatusMeta(listing.status);
  const pendingIncoming = incomingRequests.filter((r) => r.status === 'pending');
  const hasLiveRequests = incomingRequests.some((r) => r.status === 'pending' || r.status === 'accepted');

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8">
      {/* Top Action Bar */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <a
          href="/browse"
          onClick={(e) => {
            e.preventDefault();
            navigate('/browse');
          }}
          className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Browse</span>
        </a>

        <div className="flex items-center gap-2">
          {!isAdmin ? (
            <button
              type="button"
              onClick={handleToggleFavorite}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container-lowest border font-label text-label-md transition-colors ${
                listing.isFavorited
                  ? 'border-primary text-primary'
                  : 'border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary'
              }`}
            >
              <span
                className={`material-symbols-outlined text-title-md ${listing.isFavorited ? 'material-symbols-filled' : ''}`}
                aria-hidden="true"
              >
                {listing.isFavorited ? 'favorite' : 'favorite_border'}
              </span>
              <span>{listing.isFavorited ? 'Saved' : 'Save'}</span>
            </button>
          ) : null}

          {!isOwner && !isAdmin && listing.status === 'approved' ? (
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  navigate(`/auth?next=${encodeURIComponent(`/listings/${listing.id}`)}`);
                  return;
                }
                setReportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface-variant hover:border-error hover:text-error"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                flag
              </span>
              <span>Report</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Gallery, Details, Bundle Contents & Safety */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
            <div className="aspect-[4/3] bg-surface-container-low">
              <SafeImage
                src={listing.images[selectedPhotoIdx] || listing.images[0]}
                alt={listing.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3 border-t border-outline-variant flex flex-wrap items-center gap-3">
              {listing.images.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedPhotoIdx(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`w-20 h-14 rounded-sm overflow-hidden border-2 ${
                    selectedPhotoIdx === idx ? 'border-primary' : 'border-outline-variant'
                  }`}
                >
                  <SafeImage src={imgUrl} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
              <span className="font-body text-body-sm text-on-surface-variant">
                {selectedPhotoIdx + 1} of {listing.images.length} photo{listing.images.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Description & Metadata */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-on-surface">Item details</h2>
            <p className="font-body text-body-md text-on-surface-variant text-pretty max-w-prose whitespace-pre-line">
              {listing.description}
            </p>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-outline-variant">
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Category</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">{listing.categoryName || 'General'}</dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Condition</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">{listing.condition}</dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Campus Area</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">{listing.pickupArea}</dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-on-surface-variant">Posted</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5 tabular-nums">
                  {formatISTDateTime(listing.createdAt)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Indivisible Bundle Table */}
          {listing.isBundle && listing.bundleItems.length > 0 ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Included in this bundle ({listing.bundleItems.length} items)
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    Indivisible Graduation Clearance bundle — all items are requested and handed over together.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-secondary-tint text-on-secondary-tint font-label text-label-sm">
                  Indivisible Bundle
                </span>
              </div>

              <div className="overflow-x-auto border border-outline-variant rounded">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant font-label text-label-sm text-on-surface-variant">
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 w-20">Qty</th>
                      <th className="py-2.5 px-3 w-28">Condition</th>
                      <th className="py-2.5 px-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant font-body text-body-sm">
                    {listing.bundleItems.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 px-3 text-on-surface font-medium">{row.name}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-on-surface">{row.quantity}</td>
                        <td className="py-2.5 px-3 text-on-surface-variant">{row.condition}</td>
                        <td className="py-2.5 px-3 text-on-surface-variant">{row.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {/* Campus Handover Safety Guidance */}
          <section className="bg-surface-container-low border border-outline-variant rounded-md p-5 flex items-start gap-3.5">
            <span className="material-symbols-outlined text-primary text-title-lg mt-0.5" aria-hidden="true">
              shield
            </span>
            <div>
              <h3 className="font-title text-title-md text-on-surface">Campus handover safety</h3>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Meet in public campus areas such as the Library Foyer or Main Canteen during college hours. ReLoop
                does not process payments — inspect the item in person before completing handover.
              </p>
            </div>
          </section>
        </div>

        {/* Right Column: Price, Action / Request Card & Safe Seller Profile */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                role="status"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md ${statusMeta.className}`}
              >
                <span>{statusMeta.label}</span>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-label text-label-md">
                {getListingTypeLabel(listing.listingType)}
              </span>
              {listing.isClearance ? (
                <span className="px-2.5 py-1 rounded-full bg-secondary-tint text-on-secondary-tint font-label text-label-md">
                  Clearance {listing.graduationYear || ''}
                </span>
              ) : null}
            </div>

            <div>
              <h1 className="font-headline text-headline-md text-on-surface text-balance">{listing.title}</h1>
              <div className="mt-2 flex items-center gap-3 flex-wrap">
                {listing.listingType === 'sell' ? (
                  <>
                    <span className="font-mono text-headline-lg text-on-surface tabular-nums">
                      {formatINR(listing.price)}
                    </span>
                    {listing.originalPrice ? (
                      <span className="font-body text-body-sm text-on-surface-variant line-through tabular-nums">
                        {formatINR(listing.originalPrice)} MRP
                      </span>
                    ) : null}
                  </>
                ) : listing.listingType === 'donate' ? (
                  <span className="font-mono text-headline-lg text-success tabular-nums">Free · Donate</span>
                ) : (
                  <p className="font-title text-title-md text-primary">
                    Seeking in exchange: {listing.exchangeWanted}
                  </p>
                )}
              </div>
            </div>

            {/* Dynamic Action Body */}
            {isOwner ? (
              <div className="pt-4 border-t border-outline-variant flex flex-col gap-4">
                {listing.status === 'rejected' && listing.moderationReason ? (
                  <div className="p-3.5 rounded bg-error-container text-on-error-container text-body-sm">
                    <strong>Rejection reason:</strong> {listing.moderationReason}
                  </div>
                ) : null}

                {activeHandoverId ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/handovers/${activeHandoverId}`)}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
                  >
                    <span>Open Active Handover</span>
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                ) : null}

                <div className="flex flex-wrap items-center gap-2.5">
                  {(listing.status === 'pending_approval' ||
                    listing.status === 'rejected' ||
                    listing.status === 'approved') &&
                  !hasLiveRequests ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/edit-listing/${listing.id}`)}
                      className="flex-1 px-4 py-2.5 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface hover:border-primary"
                    >
                      Edit Listing
                    </button>
                  ) : null}

                  {listing.status !== 'reserved' &&
                  listing.status !== 'completed' &&
                  listing.status !== 'withdrawn' &&
                  listing.status !== 'removed' ? (
                    <button
                      type="button"
                      onClick={() => setWithdrawOpen(true)}
                      className="flex-1 px-4 py-2.5 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-error hover:border-error"
                    >
                      Withdraw Listing
                    </button>
                  ) : null}
                </div>

                {/* Seller Incoming Request Queue */}
                {pendingIncoming.length > 0 ? (
                  <div className="flex flex-col gap-3 pt-2 border-t border-outline-variant">
                    <h2 className="font-title text-title-md text-on-surface">
                      Incoming Buyer Requests ({pendingIncoming.length})
                    </h2>
                    {pendingIncoming.map((req) => (
                      <div
                        key={req.id}
                        className="p-4 rounded bg-surface-container-low border border-outline-variant flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-title text-title-md text-on-surface">
                              {req.buyer?.name || 'Verified Student'}
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant">
                              {req.buyer?.course || 'MET Student'} ·{' '}
                              {req.buyer?.ratingAverage ? `${req.buyer.ratingAverage} ★` : 'No ratings yet'}
                            </p>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm">
                            {req.requestType === 'buy' && req.offerPrice
                              ? `Offer ${formatINR(req.offerPrice)}`
                              : req.requestType === 'exchange'
                              ? 'Exchange'
                              : 'Claim'}
                          </span>
                        </div>
                        {req.exchangeOffer ? (
                          <p className="font-body text-body-sm text-primary">
                            Offering: {req.exchangeOffer}
                          </p>
                        ) : null}
                        <p className="font-body text-body-md text-on-surface-variant">“{req.message}”</p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={submitting || listing.status !== 'approved'}
                            onClick={() => handleAcceptBuyer(req.id)}
                            className="flex-1 px-3 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-container disabled:opacity-60"
                          >
                            Accept One Buyer
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setDeclineRequestTarget(req)}
                            className="px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface-variant hover:border-error hover:text-error"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : listing.status === 'approved' ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No pending requests yet. Notifications appear when verified peers request this item.
                  </p>
                ) : null}
              </div>
            ) : isAdmin ? (
              <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
                <p className="font-body text-body-md text-on-surface-variant">
                  Administrator accounts have moderation privileges only and cannot buy, claim, or exchange
                  listings.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/admin/listings')}
                  className="px-4 py-2.5 rounded border border-outline-variant font-label text-label-lg text-on-surface hover:border-primary"
                >
                  Open Moderation Queue
                </button>
              </div>
            ) : !user ? (
              <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
                <p className="font-body text-body-md text-on-surface-variant">
                  Sign in with a verified MET student account to send a{' '}
                  {listing.listingType === 'sell'
                    ? 'buy'
                    : listing.listingType === 'donate'
                    ? 'claim'
                    : 'exchange'}{' '}
                  request.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/auth?next=${encodeURIComponent(`/listings/${listing.id}`)}`)}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
                >
                  <span>Sign In to Request</span>
                </button>
              </div>
            ) : user.verificationStatus !== 'verified' ? (
              <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
                <div className="p-3.5 rounded bg-warning-container text-on-warning-container text-body-sm">
                  <strong>Verification required:</strong> Only verified MET students can send requests. Your
                  status is currently <strong>{user.verificationStatus.replace('_', ' ')}</strong>.
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/verification')}
                  className="w-full px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
                >
                  Complete Student Verification
                </button>
              </div>
            ) : myRequest && (myRequest.status === 'pending' || myRequest.status === 'accepted' || myRequest.status === 'rejected') ? (
              <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-title-md text-on-surface">Your request status</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                      getRequestStatusMeta(myRequest.status).className
                    }`}
                  >
                    {getRequestStatusMeta(myRequest.status).label}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">“{myRequest.message}”</p>
                {myRequest.status === 'rejected' ? (
                  <p className="font-body text-body-sm text-error">
                    Your request on this listing was declined by the seller.
                    {myRequest.decisionReason ? ` Note: "${myRequest.decisionReason}"` : ''}
                  </p>
                ) : null}
                {myRequest.status === 'accepted' && activeHandoverId ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/handovers/${activeHandoverId}`)}
                    className="w-full px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
                  >
                    Coordinate Campus Handover
                  </button>
                ) : null}
                {myRequest.status === 'pending' ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCancelMyRequest}
                    className="w-full px-4 py-2.5 rounded border border-outline-variant font-label text-label-lg text-error hover:border-error"
                  >
                    {submitting ? 'Cancelling...' : 'Cancel Pending Request'}
                  </button>
                ) : null}
              </div>
            ) : listing.status !== 'approved' ? (
              <div className="pt-4 border-t border-outline-variant">
                <p className="font-body text-body-md text-on-surface-variant">
                  This listing is currently <strong>{statusMeta.label}</strong> and is not accepting new requests.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSendRequest} className="flex flex-col gap-4 pt-4 border-t border-outline-variant">
                <h2 className="font-title text-title-md text-on-surface">
                  Send {listing.listingType === 'sell' ? 'Buy' : listing.listingType === 'donate' ? 'Claim' : 'Exchange'}{' '}
                  Request
                </h2>

                {listing.listingType === 'sell' ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">Offer price (₹) — optional</span>
                    <input
                      type="number"
                      min="1"
                      max={listing.price}
                      step="1"
                      value={offerPrice}
                      onChange={(e) => setOfferPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-lg tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Must be positive and at or below {formatINR(listing.price)} asking price.
                    </span>
                  </label>
                ) : null}

                {listing.listingType === 'exchange' ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">Item you are offering to exchange</span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={255}
                      value={exchangeOffer}
                      onChange={(e) => setExchangeOffer(e.target.value)}
                      placeholder="e.g., MMS Sem 3 Casebooks in Good condition"
                      className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>
                ) : null}

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Message to seller</span>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    maxLength={500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share when you can meet on campus (e.g., tomorrow after 4 PM near Library Foyer)..."
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  <span className="font-body text-body-sm text-on-surface-variant">
                    10–500 characters. Contact details stay hidden until accepted.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? 'Sending...'
                      : `Send ${listing.listingType === 'sell' ? 'Buy' : listing.listingType === 'donate' ? 'Claim' : 'Exchange'} Request`}
                  </span>
                </button>
              </form>
            )}
          </section>

          {/* Safe Public Seller Profile Card */}
          {listing.seller ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <a
                  href={`/profile/${listing.seller.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/profile/${listing.seller!.id}`);
                  }}
                  className="flex items-center gap-3 group"
                >
                  <SafeImage
                    src={listing.seller.avatarUrl}
                    alt={listing.seller.name}
                    fallbackIcon="person"
                    className="w-12 h-12 rounded-full object-cover border border-outline-variant"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-title text-title-md text-on-surface group-hover:text-primary">
                        {listing.seller.name}
                      </h2>
                      {listing.seller.verificationStatus === 'verified' ? (
                        <span
                          className="material-symbols-outlined text-body-lg text-primary material-symbols-filled"
                          title="Verified Student"
                        >
                          verified
                        </span>
                      ) : null}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {listing.seller.course ? `${listing.seller.course} · ` : ''}
                      {listing.seller.graduationYear ? `Class of ${listing.seller.graduationYear}` : listing.seller.college}
                    </p>
                  </div>
                </a>

                <div className="text-right shrink-0">
                  {listing.seller.ratingAverage !== null ? (
                    <>
                      <div className="inline-flex items-center gap-1 font-mono text-title-md text-on-surface tabular-nums">
                        <span
                          className="material-symbols-outlined text-secondary-container text-title-md material-symbols-filled"
                          aria-hidden="true"
                        >
                          star
                        </span>
                        <span>{listing.seller.ratingAverage}</span>
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        {listing.seller.reviewCount} review{listing.seller.reviewCount === 1 ? '' : 's'}
                      </p>
                    </>
                  ) : (
                    <p className="font-body text-body-sm text-on-surface-variant">No ratings yet</p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-outline-variant">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Email, phone, and enrolment remain hidden publicly.
                </p>
                <a
                  href={`/profile/${listing.seller.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/profile/${listing.seller!.id}`);
                  }}
                  className="font-label text-label-md text-primary hover:underline shrink-0"
                >
                  View profile ({getShortName(listing.seller.name)})
                </a>
              </div>
            </section>
          ) : null}
        </aside>
      </div>

      {/* Report Listing Modal */}
      <ReasonModal
        open={reportOpen}
        title="Report this listing"
        description="Flag inaccurate, prohibited, or misleading listings for campus moderator review."
        confirmLabel="Submit Report"
        confirmTone="error"
        selectLabel="Report reason"
        selectOptions={[
          { value: 'Misleading condition', label: 'Misleading condition or photos' },
          { value: 'Prohibited campus item', label: 'Prohibited or unsafe campus item' },
          { value: 'Duplicate or spam listing', label: 'Duplicate or spam listing' },
          { value: 'Pricing or exchange abuse', label: 'Pricing or exchange abuse' },
        ]}
        reasonLabel="Additional context"
        reasonPlaceholder="Describe what looks incorrect so moderators can inspect quickly..."
        minLength={10}
        maxLength={255}
        required
        busy={modalBusy}
        onCancel={() => setReportOpen(false)}
        onConfirm={handleConfirmReport}
      />

      {/* Withdraw Listing Modal */}
      <ReasonModal
        open={withdrawOpen}
        title="Withdraw listing"
        description="Withdrawing hides this listing from students and closes any pending requests."
        confirmLabel="Withdraw Listing"
        confirmTone="error"
        reasonLabel="Withdrawal note"
        reasonPlaceholder="e.g., No longer selling or keeping item..."
        minLength={0}
        maxLength={255}
        required={false}
        busy={modalBusy}
        onCancel={() => setWithdrawOpen(false)}
        onConfirm={handleConfirmWithdraw}
      />

      {/* Decline Request Modal */}
      <ReasonModal
        open={Boolean(declineRequestTarget)}
        title="Decline buyer request"
        description={`Decline ${declineRequestTarget?.buyer?.name || 'this student'}'s request. Declined buyers cannot send another request on this listing.`}
        confirmLabel="Decline Request"
        confirmTone="error"
        reasonLabel="Optional message to buyer"
        reasonPlaceholder="e.g., Timing does not work for campus pickup..."
        minLength={0}
        maxLength={255}
        required={false}
        busy={modalBusy}
        onCancel={() => setDeclineRequestTarget(null)}
        onConfirm={handleConfirmDecline}
      />
    </div>
  );
}

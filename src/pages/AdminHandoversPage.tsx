import React, { useCallback, useEffect, useState } from 'react';
import { ReasonModal } from '../components/ReasonModal';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import {
  formatISTDate,
  formatISTDateTime,
  getHandoverStatusMeta,
} from '../lib/format';
import { api, ApiError } from '../services/api';
import type { Category, Handover, ReportItem, Review } from '../types';

type AdminLedgerTab = 'handovers' | 'reviews' | 'categories';

export function AdminHandoversPage() {
  const { searchParams, updateSearchParams, navigate } = useRouter();
  const { showToast } = useAuth();

  const tabParam = searchParams.get('tab');
  const activeTab: AdminLedgerTab =
    tabParam === 'reviews' ? 'reviews' : tabParam === 'categories' ? 'categories' : 'handovers';

  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Force handover / resolve report / hide review modal state
  const [handoverModal, setHandoverModal] = useState<{
    handover: Handover;
    action: 'force_complete' | 'force_cancel';
  } | null>(null);
  const [reportModal, setReportModal] = useState<{
    report: ReportItem;
    action: 'dismiss' | 'remove_listing';
  } | null>(null);
  const [hideReviewTarget, setHideReviewTarget] = useState<Review | null>(null);

  // Category CRUD state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, repRes, revRes, catRes] = await Promise.all([
        api.getAdminHandovers(),
        api.getAdminReports(),
        api.getAdminReviews(),
        api.getAdminCategories(),
      ]);
      setHandovers(hRes.items);
      setReports(repRes.items);
      setReviews(revRes.items);
      setCategories(catRes.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const setTab = (tab: AdminLedgerTab) => {
    updateSearchParams({ tab: tab === 'handovers' ? null : tab }, { replace: true });
  };

  const handleConfirmForceHandover = async ({ reason }: { reason: string }) => {
    if (!handoverModal) return;
    setBusy(true);
    try {
      await api.forceHandoverAction(handoverModal.handover.id, {
        action: handoverModal.action,
        note: reason,
      });
      showToast(
        handoverModal.action === 'force_complete'
          ? `Force-completed handover ${handoverModal.handover.code}.`
          : `Force-cancelled handover ${handoverModal.handover.code} and reopened listing.`,
        'info'
      );
      setHandoverModal(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to execute force action.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReportResolve = async ({ reason }: { reason: string }) => {
    if (!reportModal) return;
    setBusy(true);
    try {
      await api.resolveReport(reportModal.report.id, {
        action: reportModal.action,
        note: reason,
      });
      showToast(
        reportModal.action === 'dismiss'
          ? `Dismissed report ${reportModal.report.code}.`
          : `Removed listing and resolved report ${reportModal.report.code}.`,
        'info'
      );
      setReportModal(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to resolve report.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmHideReview = async ({ reason }: { reason: string }) => {
    if (!hideReviewTarget) return;
    setBusy(true);
    try {
      await api.setReviewVisibility(hideReviewTarget.id, { hidden: true, reason });
      showToast('Review hidden from public profile.', 'info');
      setHideReviewTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to hide review.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUnhideReview = async (review: Review) => {
    setBusy(true);
    try {
      await api.setReviewVisibility(review.id, { hidden: false });
      showToast('Review restored to public visibility.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to unhide review.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) return;
    setBusy(true);
    try {
      await api.createCategory(trimmed);
      setNewCategoryName('');
      showToast(`Category "${trimmed}" added.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to create category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategoryName = async (cat: Category) => {
    const trimmed = editingCatName.trim();
    if (trimmed.length < 2) return;
    setBusy(true);
    try {
      await api.updateCategory(cat.id, { name: trimmed });
      setEditingCatId(null);
      showToast(`Renamed category to "${trimmed}".`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to rename category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCategoryActive = async (cat: Category) => {
    setBusy(true);
    try {
      await api.updateCategory(cat.id, { active: !cat.active });
      showToast(
        `Category "${cat.name}" is now ${!cat.active ? 'active' : 'inactive'}.`,
        'info'
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update category.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          Handover ledger &amp; reports
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Inspect open campus handovers, flag stale items (&gt;7 days), resolve listing reports, moderate
          reviews, or manage campus categories.
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap border-b border-outline-variant gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'handovers'}
          onClick={() => setTab('handovers')}
          className={`px-4 py-2.5 font-label text-label-lg border-b-2 transition-colors ${
            activeTab === 'handovers'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Handovers &amp; Reports ({handovers.length} · {openReportsCount} open)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reviews'}
          onClick={() => setTab('reviews')}
          className={`px-4 py-2.5 font-label text-label-lg border-b-2 transition-colors ${
            activeTab === 'reviews'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Review Moderation ({reviews.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'categories'}
          onClick={() => setTab('categories')}
          className={`px-4 py-2.5 font-label text-label-lg border-b-2 transition-colors ${
            activeTab === 'categories'
              ? 'border-primary text-primary'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Categories ({categories.length})
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      ) : activeTab === 'handovers' ? (
        <div className="flex flex-col gap-8">
          {/* Handover Ledger */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
            <div className="p-5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-headline-sm text-on-surface">Handover ledger</h2>
              <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                {handovers.length} {handovers.length === 1 ? 'record' : 'records'} shown
              </span>
            </div>

            {handovers.length === 0 ? (
              <div className="p-8 text-center">
                <p className="font-body text-body-md text-on-surface-variant">No handovers recorded yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-outline-variant">
                {handovers.map((h) => {
                  const isOpen = h.status === 'awaiting_plan' || h.status === 'planned';
                  const stMeta = getHandoverStatusMeta(h.status);
                  return (
                    <div
                      key={h.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`/handovers/${h.id}`}
                            onClick={(e) => {
                              e.preventDefault();
                              navigate(`/handovers/${h.id}`);
                            }}
                            className="font-mono text-title-md text-primary hover:underline"
                          >
                            {h.code}
                          </a>
                          {h.isStale ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                              Stale &gt; 7 days
                            </span>
                          ) : null}
                          <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${stMeta.className}`}>
                            {h.status === 'completed'
                              ? h.completedBy === 'admin_force'
                                ? 'Force-Completed'
                                : 'Completed (Mutual)'
                              : stMeta.label}
                          </span>
                        </div>
                        <p className="font-body text-body-md text-on-surface">
                          {h.listingTitle || 'Listing'} · Seller: {h.sellerName} → Buyer: {h.buyerName}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                          Opened {formatISTDate(h.createdAt)}
                          {h.plan ? ` · Meetup: ${formatISTDateTime(h.plan.scheduledAt)} at ${h.plan.location}` : ''}
                          {h.sellerConfirmedAt ? ` · Seller confirmed ${formatISTDate(h.sellerConfirmedAt)}` : ''}
                          {h.buyerConfirmedAt ? ` · Buyer confirmed ${formatISTDate(h.buyerConfirmedAt)}` : ''}
                          {h.adminForceNote ? ` · Audit Note: "${h.adminForceNote}"` : ''}
                        </p>
                      </div>

                      {isOpen ? (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setHandoverModal({ handover: h, action: 'force_complete' })}
                            className="px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-container"
                          >
                            Force-Complete (Note)
                          </button>
                          <button
                            type="button"
                            onClick={() => setHandoverModal({ handover: h, action: 'force_cancel' })}
                            className="px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant text-error font-label text-label-md hover:border-error"
                          >
                            Force-Cancel (Note)
                          </button>
                        </div>
                      ) : h.status === 'completed' && h.completedBy === 'mutual' ? (
                        <span className="font-label text-label-md text-success shrink-0">
                          North Star Counted
                        </span>
                      ) : (
                        <span className="font-label text-label-md text-on-surface-variant shrink-0">
                          {h.status === 'completed' ? 'Admin Force-Completed' : 'Closed'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Listing Reports */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-on-surface">Listing reports</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                  openReportsCount > 0
                    ? 'bg-error-container text-on-error-container'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {openReportsCount} Open
              </span>
            </div>

            {reports.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-variant">No listing reports submitted.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {reports.map((rep) => (
                  <article
                    key={rep.id}
                    className="p-4 rounded bg-surface-container-low border border-outline-variant flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-label-md text-on-surface">{rep.code}</span>
                        <a
                          href={`/listings/${rep.listingId}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(`/listings/${rep.listingId}`);
                          }}
                          className="font-title text-title-md text-primary hover:underline"
                        >
                          {rep.listingTitle}
                        </a>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                            rep.status === 'open'
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {rep.status === 'open'
                            ? 'Open'
                            : rep.status === 'dismissed'
                            ? 'Dismissed'
                            : 'Action Taken'}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-surface-variant">
                        Reason: {rep.reason}
                        {rep.detail ? ` — "${rep.detail}"` : ''}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        Reported by {rep.reporterName} · {formatISTDateTime(rep.createdAt)}
                        {rep.resolutionNote ? ` · Resolution: "${rep.resolutionNote}"` : ''}
                      </p>
                    </div>

                    {rep.status === 'open' ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setReportModal({ report: rep, action: 'dismiss' })}
                          className="px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface hover:border-primary"
                        >
                          Dismiss Report
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportModal({ report: rep, action: 'remove_listing' })}
                          className="px-4 py-2 rounded bg-error text-on-error font-label text-label-md hover:opacity-95"
                        >
                          Remove Listing
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === 'reviews' ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline text-headline-sm text-on-surface">Post-handover review moderation</h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Hide abusive reviews with a mandatory reason or restore previously hidden reviews.
              </p>
            </div>
          </div>

          {reviews.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">No student reviews submitted yet.</p>
          ) : (
            <div className="divide-y divide-outline-variant">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-title text-title-md text-on-surface">
                        {rev.reviewerName} → {rev.revieweeName}
                      </span>
                      <span className="font-mono text-label-md text-secondary tabular-nums">
                        {rev.rating}/5 ★
                      </span>
                      {rev.hidden ? (
                        <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                          Hidden
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                          Visible
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Listing: {rev.listingTitle} · {formatISTDateTime(rev.createdAt)}
                    </p>
                    {rev.comment ? (
                      <p className="font-body text-body-md text-on-surface mt-1">&ldquo;{rev.comment}&rdquo;</p>
                    ) : (
                      <p className="font-body text-body-sm text-on-surface-variant italic">No written comment</p>
                    )}
                    {rev.hidden && rev.hideReason ? (
                      <p className="font-body text-body-sm text-error">Hide reason: {rev.hideReason}</p>
                    ) : null}
                  </div>

                  {rev.hidden ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleUnhideReview(rev)}
                      className="self-start sm:self-auto px-3.5 py-2 rounded border border-outline-variant font-label text-label-md text-on-surface hover:border-primary shrink-0"
                    >
                      Unhide Review
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setHideReviewTarget(rev)}
                      className="self-start sm:self-auto px-3.5 py-2 rounded border border-outline-variant font-label text-label-md text-error hover:border-error shrink-0"
                    >
                      Hide Review
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-6">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">Campus category management</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Deactivating a category prevents new listings in it without affecting historical listings.
            </p>
          </div>

          <form onSubmit={handleCreateCategory} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (e.g., Lab Coats & Safety Gear)"
              className="flex-1 px-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <button
              type="submit"
              disabled={busy || newCategoryName.trim().length < 2}
              className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container disabled:opacity-60 shrink-0"
            >
              Add Category
            </button>
          </form>

          <div className="divide-y divide-outline-variant border-t border-outline-variant">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                {editingCatId === cat.id ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editingCatName}
                      onChange={(e) => setEditingCatName(e.target.value)}
                      className="px-3 py-1.5 rounded bg-surface-container-low border border-primary text-on-surface font-body text-body-md flex-1 max-w-sm"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveCategoryName(cat)}
                      className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-md"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCatId(null)}
                      className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-on-surface"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <span className="font-title text-title-md text-on-surface">{cat.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                        cat.active
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {cat.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                )}

                {editingCatId !== cat.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setEditingCatName(cat.name);
                      }}
                      className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-on-surface hover:border-primary"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleCategoryActive(cat)}
                      className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-on-surface-variant hover:border-primary"
                    >
                      {cat.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modals */}
      <ReasonModal
        open={Boolean(handoverModal)}
        title={
          handoverModal?.action === 'force_complete'
            ? `Force-Complete ${handoverModal.handover.code}?`
            : `Force-Cancel ${handoverModal?.handover.code || ''}?`
        }
        description={
          handoverModal?.action === 'force_complete'
            ? 'Marks the handover, request, and listing Completed (counted as admin force-completed, separate from mutual North Star).'
            : 'Cancels the handover and request, and reopens the listing back to Approved.'
        }
        confirmLabel={
          handoverModal?.action === 'force_complete' ? 'Force-Complete' : 'Force-Cancel'
        }
        confirmTone={handoverModal?.action === 'force_cancel' ? 'error' : 'primary'}
        reasonLabel="Mandatory audit note"
        reasonPlaceholder="Enter 10–255 characters explaining why admin intervention was required..."
        busy={busy}
        onCancel={() => setHandoverModal(null)}
        onConfirm={handleConfirmForceHandover}
      />

      <ReasonModal
        open={Boolean(reportModal)}
        title={
          reportModal?.action === 'dismiss'
            ? `Dismiss report ${reportModal.report.code}?`
            : `Remove listing & resolve ${reportModal?.report.code || ''}?`
        }
        description={
          reportModal?.action === 'dismiss'
            ? 'Marks this report dismissed and leaves the listing live.'
            : 'Immediately removes the listing, closes any open handover, and marks open reports resolved.'
        }
        confirmLabel={reportModal?.action === 'dismiss' ? 'Dismiss Report' : 'Remove Listing'}
        confirmTone={reportModal?.action === 'remove_listing' ? 'error' : 'primary'}
        reasonLabel="Mandatory resolution note"
        reasonPlaceholder="Enter 10–255 characters explaining the resolution decision..."
        busy={busy}
        onCancel={() => setReportModal(null)}
        onConfirm={handleConfirmReportResolve}
      />

      <ReasonModal
        open={Boolean(hideReviewTarget)}
        title="Hide abusive review?"
        description="Hidden reviews remain in the audit log but will not display on the student's public profile."
        confirmLabel="Hide Review"
        confirmTone="error"
        reasonLabel="Mandatory moderation reason"
        reasonPlaceholder="Enter 10–255 characters explaining why this review is hidden..."
        busy={busy}
        onCancel={() => setHideReviewTarget(null)}
        onConfirm={handleConfirmHideReview}
      />
    </div>
  );
}

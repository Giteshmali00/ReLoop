import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../context/RouterContext';
import { formatISTDateTime, formatRelativeAge } from '../lib/format';
import { api } from '../services/api';
import type { AuditEvent, Handover, ReportItem } from '../types';

interface OverviewStats {
  pendingVerifications: number;
  pendingListings: number;
  pendingBundles: number;
  openReports: number;
  mutuallyConfirmed: number;
  forceCompleted: number;
}

export function AdminDashboardPage() {
  const { navigate } = useRouter();
  const [stats, setStats] = useState<OverviewStats>({
    pendingVerifications: 0,
    pendingListings: 0,
    pendingBundles: 0,
    openReports: 0,
    mutuallyConfirmed: 0,
    forceCompleted: 0,
  });
  const [staleHandovers, setStaleHandovers] = useState<Handover[]>([]);
  const [openReports, setOpenReports] = useState<ReportItem[]>([]);
  const [recentAuditEvents, setRecentAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string>('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminOverview();
      setStats(res.stats);
      setStaleHandovers(res.staleHandovers);
      setOpenReports(res.openReports);
      setRecentAuditEvents(res.recentAuditEvents);
      setUpdatedAt(new Date().toISOString());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Operations overview
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            All counts reconcile directly to persisted campus records. Zero values display as 0.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {updatedAt ? (
            <span className="font-mono text-body-sm text-on-surface-variant tabular-nums">
              Updated: {formatISTDateTime(updatedAt)}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface hover:border-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              refresh
            </span>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Queue & North Star Metrics */}
      <section aria-label="Operational metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <a
          href="/admin/verifications"
          onClick={(e) => {
            e.preventDefault();
            navigate('/admin/verifications');
          }}
          className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors duration-state-change"
        >
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">Pending Verifications</h2>
            <span className="font-mono text-headline-md text-primary tabular-nums">
              {loading ? '—' : stats.pendingVerifications}
            </span>
          </header>
          <p className="font-body text-body-sm text-on-surface-variant">
            SLA: 2 college business days · Click to inspect ID queue
          </p>
        </a>

        <a
          href="/admin/listings"
          onClick={(e) => {
            e.preventDefault();
            navigate('/admin/listings');
          }}
          className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors duration-state-change"
        >
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">Pending Listings</h2>
            <span className="font-mono text-headline-md text-primary tabular-nums">
              {loading ? '—' : stats.pendingListings}
            </span>
          </header>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Includes {loading ? 0 : stats.pendingBundles} Clearance{' '}
            {stats.pendingBundles === 1 ? 'bundle' : 'bundles'}
          </p>
        </a>

        <a
          href="/admin/handovers"
          onClick={(e) => {
            e.preventDefault();
            navigate('/admin/handovers');
          }}
          className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2 hover:border-primary transition-colors duration-state-change"
        >
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">Open Reports</h2>
            <span
              className={`font-mono text-headline-md tabular-nums ${
                stats.openReports > 0 ? 'text-error' : 'text-on-surface'
              }`}
            >
              {loading ? '—' : stats.openReports}
            </span>
          </header>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {stats.openReports === 0
              ? '0 open safety or condition reports'
              : `${stats.openReports} report${stats.openReports === 1 ? '' : 's'} awaiting resolution`}
          </p>
        </a>

        <div className="h-full bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">Mutually Confirmed</h2>
            <span className="font-mono text-headline-md text-success tabular-nums">
              {loading ? '—' : stats.mutuallyConfirmed}
            </span>
          </header>
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            North Star completed · Force-completed: {loading ? 0 : stats.forceCompleted}
          </p>
        </div>
      </section>

      {/* Quick Console Shortcuts */}
      <section aria-label="Operations tools" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => navigate('/admin/students')}
          className="text-left p-4 rounded-md bg-surface-container-lowest border border-outline-variant hover:border-primary flex items-center justify-between gap-3 transition-colors"
        >
          <div>
            <p className="font-title text-title-md text-on-surface">Student Directory</p>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Search accounts, block/unblock with cascade
            </p>
          </div>
          <span className="material-symbols-outlined text-primary" aria-hidden="true">
            group
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/handovers?tab=reviews')}
          className="text-left p-4 rounded-md bg-surface-container-lowest border border-outline-variant hover:border-primary flex items-center justify-between gap-3 transition-colors"
        >
          <div>
            <p className="font-title text-title-md text-on-surface">Review Moderation</p>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Hide or restore abusive handover reviews
            </p>
          </div>
          <span className="material-symbols-outlined text-primary" aria-hidden="true">
            rate_review
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/handovers?tab=categories')}
          className="text-left p-4 rounded-md bg-surface-container-lowest border border-outline-variant hover:border-primary flex items-center justify-between gap-3 transition-colors"
        >
          <div>
            <p className="font-title text-title-md text-on-surface">Category Catalog</p>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Add, rename, or deactivate campus categories
            </p>
          </div>
          <span className="material-symbols-outlined text-primary" aria-hidden="true">
            category
          </span>
        </button>
      </section>

      {/* Two-Column Operations View: Stale Handovers & Immutable Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-on-surface">Attention required</h2>
            <a
              href="/admin/handovers"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin/handovers');
              }}
              className="font-label text-label-md text-primary hover:underline"
            >
              Open ledger
            </a>
          </div>

          {loading ? (
            <div className="h-32 rounded bg-surface-container-low animate-pulse" />
          ) : staleHandovers.length === 0 && openReports.length === 0 ? (
            <div className="p-5 rounded bg-surface-container-low border border-outline-variant">
              <p className="font-title text-title-md text-on-surface">No stale handovers or open reports</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                All open campus handovers are within 7 days and all listing reports have been resolved.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {staleHandovers.map((h) => (
                <div
                  key={h.id}
                  className="p-4 rounded bg-warning-container border border-outline-variant flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-title text-title-md text-on-warning-container">
                        Handover {h.code}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest text-on-warning-container font-label text-label-sm">
                        Stale &gt; 7d ({h.ageDays ?? 8}d)
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-warning-container mt-1">
                      {h.listingTitle ? `${h.listingTitle} · ` : ''}
                      Open since {formatRelativeAge(h.createdAt)} without both confirmations. No
                      auto-expiry; inspect or force-close with an audit note.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/handovers')}
                    className="px-3 py-1.5 rounded bg-surface-container-lowest text-on-surface font-label text-label-md shrink-0 hover:border hover:border-primary"
                  >
                    Inspect
                  </button>
                </div>
              ))}

              {openReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded bg-error-container border border-outline-variant flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-title text-title-md text-on-error-container">
                        Report {rep.code}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-lowest text-on-error-container font-label text-label-sm">
                        Open
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-error-container mt-1">
                      &ldquo;{rep.reason}&rdquo; on {rep.listingTitle || 'Listing'}.
                      {rep.detail ? ` ${rep.detail}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/handovers')}
                    className="px-3 py-1.5 rounded bg-surface-container-lowest text-on-surface font-label text-label-md shrink-0 hover:border hover:border-primary"
                  >
                    Resolve
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Immutable Audit Trail */}
        <section className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-on-surface">Recent audit events</h2>
            <span className="font-label text-label-sm text-on-surface-variant">Append-only</span>
          </div>

          {loading ? (
            <div className="h-44 rounded bg-surface-container-low animate-pulse" />
          ) : recentAuditEvents.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">No audit events recorded yet.</p>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {recentAuditEvents.map((ev) => (
                <li key={ev.id} className="py-3 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-on-surface">
                      {ev.action} · {ev.entityId}
                    </span>
                    <span className="font-mono text-body-sm text-on-surface-variant tabular-nums">
                      {formatISTDateTime(ev.createdAt)}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Actor: {ev.actorName} · {ev.summary}
                    {ev.reason ? ` Reason: "${ev.reason}"` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import {
  formatINR,
  formatRelativeAge,
  getListingStatusMeta,
  getListingTypeLabel,
} from '../lib/format';
import { api, ApiError } from '../services/api';
import type { Listing } from '../types';

type AdminListingItem = Listing & { sellerName: string; sellerVerified: boolean };

const STATUS_TABS = [
  { key: 'pending_approval', label: 'Pending Approval' },
  { key: 'approved', label: 'Approved · Live' },
  { key: 'reserved', label: 'Reserved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'removed', label: 'Removed' },
  { key: 'all', label: 'All' },
];

export function AdminListingsPage() {
  const { showToast } = useAuth();
  const [statusFilter, setStatusFilter] = useState('pending_approval');
  const [items, setItems] = useState<AdminListingItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadListings = useCallback(async (status: string) => {
    setLoading(true);
    try {
      const res = await api.getAdminListings(status);
      setItems(res.items);
      setSelectedId((prev) =>
        prev && res.items.some((i) => i.id === prev) ? prev : res.items[0]?.id || null
      );
      setActivePhotoIdx(0);
      setReason('');
      setError('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadListings(statusFilter);
  }, [statusFilter, loadListings]);

  const selected = items.find((i) => i.id === selectedId) || null;

  const handleModerate = async (action: 'approve' | 'reject' | 'remove') => {
    if (!selected) return;
    setError('');
    const trimmed = reason.trim();
    if ((action === 'reject' || action === 'remove') && (trimmed.length < 10 || trimmed.length > 255)) {
      setError('A 10–255 character moderation reason is mandatory when rejecting or removing a listing.');
      return;
    }

    setBusy(true);
    try {
      await api.moderateListing(selected.id, {
        action,
        reason: trimmed || undefined,
      });
      const verb =
        action === 'approve'
          ? 'Approved and published'
          : action === 'reject'
          ? 'Rejected'
          : 'Removed from marketplace';
      showToast(`"${selected.title}" — ${verb}.`, action === 'approve' ? 'success' : 'info');
      setReason('');
      await loadListings(statusFilter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to apply moderation decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Listing moderation
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            New and edited listings remain hidden from students until approved here. Live or reserved
            listings can also be removed with an audited reason.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-md self-start sm:self-auto tabular-nums">
          {items.length} {STATUS_TABS.find((t) => t.key === statusFilter)?.label}
        </span>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-full font-label text-label-md border transition-colors ${
              statusFilter === tab.key
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-primary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-72 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      ) : items.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 text-center">
          <h2 className="font-headline text-headline-sm text-on-surface">
            No listings in &ldquo;{STATUS_TABS.find((t) => t.key === statusFilter)?.label}&rdquo;
          </h2>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Switch status filter tabs above to review other marketplace inventory.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Listings Queue */}
          <section className="lg:col-span-5 flex flex-col gap-3">
            {items.map((item) => {
              const isSelected = item.id === selected?.id;
              const priceLabel =
                item.listingType === 'sell'
                  ? formatINR(item.price)
                  : item.listingType === 'donate'
                  ? 'Free'
                  : 'Exchange';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setActivePhotoIdx(0);
                    setReason('');
                    setError('');
                  }}
                  className={`text-left p-4 rounded-md bg-surface-container-lowest flex items-start gap-3 transition-colors ${
                    isSelected
                      ? 'border-2 border-primary'
                      : 'border border-outline-variant hover:border-primary'
                  }`}
                >
                  <SafeImage
                    src={item.images[0]}
                    alt={item.title}
                    className="w-16 h-16 rounded-sm object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface truncate">{item.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-secondary-tint text-on-secondary-tint font-label text-label-sm shrink-0">
                        {item.isBundle ? 'Bundle' : getListingTypeLabel(item.listingType)}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      {item.sellerName} · {priceLabel}
                      {item.isBundle ? ` · ${item.bundleItems.length} items` : ` · ${item.condition}`}
                    </p>
                    <p className="font-mono text-body-sm text-on-surface-variant mt-1 tabular-nums">
                      Submitted {formatRelativeAge(item.updatedAt)} ·{' '}
                      {getListingStatusMeta(item.status).label}
                    </p>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Listing Inspection & Moderation Decision */}
          {selected ? (
            <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-outline-variant">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                        getListingStatusMeta(selected.status).className
                      }`}
                    >
                      {getListingStatusMeta(selected.status).label}
                    </span>
                    {selected.isClearance ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-secondary-tint text-on-secondary-tint font-label text-label-sm">
                        Graduation Clearance{selected.graduationYear ? ` · ${selected.graduationYear}` : ''}
                      </span>
                    ) : null}
                    {selected.isBundle ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-sm">
                        Indivisible Bundle ({selected.bundleItems.length} items)
                      </span>
                    ) : null}
                  </div>
                  <h2 className="font-headline text-headline-sm text-on-surface">{selected.title}</h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    Seller: {selected.sellerName}{' '}
                    {selected.sellerVerified ? '(Verified Student)' : '(Unverified)'} ·{' '}
                    {selected.categoryName || 'Category'} ·{' '}
                    {selected.listingType === 'sell'
                      ? formatINR(selected.price)
                      : selected.listingType === 'donate'
                      ? 'Free Donation'
                      : `Exchange: ${selected.exchangeWanted || 'Open offer'}`}{' '}
                    · Pickup: {selected.pickupArea}
                  </p>
                </div>
              </div>

              <div className="aspect-[16/9] rounded-md overflow-hidden border border-outline-variant bg-surface-container-low">
                <SafeImage
                  src={selected.images[activePhotoIdx] || selected.images[0]}
                  alt={selected.title}
                  className="w-full h-full object-cover"
                />
              </div>

              {selected.images.length > 1 ? (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {selected.images.map((img, idx) => (
                    <button
                      key={`${img}-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      className={`w-16 h-12 rounded-sm overflow-hidden border-2 shrink-0 ${
                        idx === activePhotoIdx ? 'border-primary' : 'border-outline-variant'
                      }`}
                    >
                      <SafeImage src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : null}

              <p className="font-body text-body-md text-on-surface-variant whitespace-pre-line">
                {selected.description}
              </p>

              {selected.isBundle && selected.bundleItems.length > 0 ? (
                <div className="p-4 rounded bg-surface-container-low border border-outline-variant">
                  <h3 className="font-title text-title-md text-on-surface mb-2">
                    Bundle items ({selected.bundleItems.length} rows)
                  </h3>
                  <ul className="font-body text-body-sm text-on-surface-variant flex flex-col gap-1">
                    {selected.bundleItems.map((bi) => (
                      <li key={bi.id}>
                        • {bi.name} (Qty {bi.quantity} · {bi.condition})
                        {bi.notes ? ` — ${bi.notes}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {selected.moderationReason ? (
                <div className="p-3.5 rounded bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Recorded Moderation Reason
                  </span>
                  <p className="font-body text-body-md text-on-surface mt-0.5">{selected.moderationReason}</p>
                </div>
              ) : null}

              {selected.status !== 'removed' && selected.status !== 'completed' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (selected.status === 'pending_approval') {
                      void handleModerate('approve');
                    }
                  }}
                  className="flex flex-col gap-4 pt-2 border-t border-outline-variant"
                >
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">
                      Moderation reason (mandatory 10–255 chars for Reject or Remove)
                    </span>
                    <textarea
                      rows={2}
                      maxLength={255}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="10–255 characters explaining why this listing is rejected or removed..."
                      className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {reason.trim().length}/255 characters
                    </span>
                  </label>

                  {error ? (
                    <p className="p-3 rounded bg-error-container text-on-error-container text-body-sm" role="alert">
                      {error}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3">
                    {selected.status === 'pending_approval' ? (
                      <>
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-5 py-2.5 rounded bg-success text-on-success font-label text-label-lg hover:opacity-95 disabled:opacity-60"
                        >
                          {busy ? 'Saving...' : 'Approve & Publish'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleModerate('reject')}
                          className="px-5 py-2.5 rounded bg-error text-on-error font-label text-label-lg hover:opacity-95 disabled:opacity-60"
                        >
                          Reject with Reason
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleModerate('remove')}
                        className="px-5 py-2.5 rounded bg-error text-on-error font-label text-label-lg hover:opacity-95 disabled:opacity-60"
                      >
                        {busy ? 'Removing...' : 'Remove Listing (Audit Reason)'}
                      </button>
                    )}
                  </div>
                </form>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { formatINR, formatISTDate, getListingStatusMeta } from '../lib/format';
import { api } from '../services/api';
import type { Listing } from '../types';

interface SavedFavoriteItem {
  favoriteId: string;
  savedAt: string;
  listing: Listing;
}

export function FavoritesPage() {
  const { navigate } = useRouter();
  const { showToast } = useAuth();
  const [items, setItems] = useState<SavedFavoriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadFavorites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getFavorites();
      setItems(res.items);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites]);

  const handleRemove = async (listingId: string) => {
    setBusyId(listingId);
    try {
      await api.removeFavorite(listingId);
      setItems((prev) => prev.filter((item) => item.listing.id !== listingId));
      showToast('Removed from saved favorites.', 'info');
    } catch {
      showToast('Could not remove favorite.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      <div>
        <a
          href="/dashboard"
          onClick={(e) => {
            e.preventDefault();
            navigate('/dashboard');
          }}
          className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-primary mb-3"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Dashboard</span>
        </a>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          Saved favorites ({items.length})
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Listings remain saved here even if they become reserved or completed, so you can track or remove
          them.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-72 rounded-md bg-surface-container-low border border-outline-variant animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-headline-lg text-outline" aria-hidden="true">
            favorite_border
          </span>
          <h2 className="font-headline text-headline-sm text-on-surface">No saved favorites yet</h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-md">
            Tap the heart icon on any approved listing to bookmark textbooks, gear, or Graduation Clearance
            bundles here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/browse')}
            className="mt-2 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Browse Approved Listings
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {items.map(({ listing }) => {
            const isLive = listing.status === 'approved';
            const stMeta = getListingStatusMeta(listing.status);
            const badgeText = isLive
              ? 'Approved · Live'
              : listing.status === 'reserved'
              ? 'Reserved · Unavailable'
              : listing.status === 'completed'
              ? 'Completed · Unavailable'
              : `${stMeta.label} · Unavailable`;

            return (
              <article
                key={listing.id}
                className="h-full bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-surface-container-low relative">
                  <SafeImage
                    src={listing.images[0]}
                    alt={listing.title}
                    className={`w-full h-full object-cover ${isLive ? '' : 'opacity-75'}`}
                  />
                  <span
                    className={`absolute top-3 left-3 px-2.5 py-1 rounded-full font-label text-label-sm ${stMeta.className}`}
                  >
                    {badgeText}
                  </span>
                </div>

                <div className="p-4 flex flex-col gap-2 flex-1">
                  {listing.listingType === 'sell' ? (
                    <span className="font-mono text-title-md text-on-surface tabular-nums">
                      {formatINR(listing.price)} · {listing.condition}
                    </span>
                  ) : listing.listingType === 'donate' ? (
                    <span className="font-mono text-title-md text-success tabular-nums">
                      Free · {listing.condition}
                    </span>
                  ) : (
                    <span className="font-label text-label-md text-primary">
                      Exchange · {listing.condition}
                    </span>
                  )}

                  <h2 className="font-title text-title-md text-on-surface">{listing.title}</h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {listing.status === 'reserved'
                      ? 'Another buyer has been accepted for this listing.'
                      : listing.status === 'completed'
                      ? `Handover completed on ${formatISTDate(listing.updatedAt)}.`
                      : `${listing.seller?.name || 'Verified Student'} · ${listing.pickupArea}`}
                  </p>

                  <div className="flex items-center gap-2 pt-3 mt-auto border-t border-outline-variant">
                    {isLive ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/listings/${listing.id}`)}
                        className="flex-1 text-center px-3 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-container"
                      >
                        View Listing
                      </button>
                    ) : (
                      <span className="flex-1 text-center px-3 py-2 rounded bg-surface-container text-on-surface-variant font-label text-label-md">
                        Unavailable
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={busyId === listing.id}
                      onClick={() => handleRemove(listing.id)}
                      className="px-3 py-2 rounded border border-outline-variant font-label text-label-md text-on-surface-variant hover:border-error hover:text-error"
                    >
                      {busyId === listing.id ? '...' : 'Remove'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

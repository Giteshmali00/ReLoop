import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { formatINR, getShortName } from '../lib/format';
import { api } from '../services/api';
import type { Listing } from '../types';
import { SafeImage } from './SafeImage';

interface ListingCardProps {
  listing: Listing;
  showFavoriteButton?: boolean;
  onFavoriteChanged?: (listingId: string, favorited: boolean) => void;
}

export function ListingCard({
  listing,
  showFavoriteButton = true,
  onFavoriteChanged,
}: ListingCardProps) {
  const { navigate } = useRouter();
  const { user, showToast } = useAuth();
  const [favorited, setFavorited] = useState(Boolean(listing.isFavorited));
  const [busy, setBusy] = useState(false);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`/listings/${listing.id}`)}`);
      return;
    }
    if (user.role === 'admin') {
      showToast('Admin accounts cannot save favorites.', 'info');
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (favorited) {
        await api.removeFavorite(listing.id);
        setFavorited(false);
        onFavoriteChanged?.(listing.id, false);
        showToast('Removed from saved favorites.', 'info');
      } else {
        await api.addFavorite(listing.id);
        setFavorited(true);
        onFavoriteChanged?.(listing.id, true);
        showToast('Saved to favorites.', 'success');
      }
    } catch {
      showToast('Could not update favorites.', 'error');
    } finally {
      setBusy(false);
    }
  };

  let typeBadgeClass = 'bg-surface-container-lowest border border-outline-variant text-on-surface';
  let typeBadgeText = 'Sell';
  if (listing.isBundle || listing.isClearance) {
    if (listing.isBundle) {
      typeBadgeClass = 'bg-secondary-tint text-on-secondary-tint';
      typeBadgeText = listing.isClearance ? 'Clearance Bundle' : 'Bundle';
    } else if (listing.listingType === 'sell') {
      typeBadgeClass = 'bg-secondary-tint text-on-secondary-tint';
      typeBadgeText = 'Clearance';
    }
  }
  if (!listing.isBundle && !listing.isClearance) {
    if (listing.listingType === 'donate') {
      typeBadgeClass = 'bg-success-container text-on-success-container';
      typeBadgeText = 'Donate';
    } else if (listing.listingType === 'exchange') {
      typeBadgeClass = 'bg-primary-tint text-on-primary-tint';
      typeBadgeText = 'Exchange';
    }
  } else if (!listing.isBundle && listing.listingType === 'donate') {
    typeBadgeClass = 'bg-success-container text-on-success-container';
    typeBadgeText = 'Clearance · Donate';
  } else if (!listing.isBundle && listing.listingType === 'exchange') {
    typeBadgeClass = 'bg-primary-tint text-on-primary-tint';
    typeBadgeText = 'Clearance · Exchange';
  }

  return (
    <article className="group h-full bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col hover:border-primary transition-colors duration-state-change">
      <div className="aspect-[4/3] bg-surface-container-low overflow-hidden relative">
        <a
          href={`/listings/${listing.id}`}
          onClick={(e) => {
            e.preventDefault();
            navigate(`/listings/${listing.id}`);
          }}
          className="block w-full h-full"
        >
          <SafeImage
            src={listing.images[0]}
            alt={listing.title}
            className="w-full h-full object-cover"
          />
        </a>
        <span
          className={`absolute top-3 left-3 px-2.5 py-1 rounded-full font-label text-label-md ${typeBadgeClass}`}
        >
          {typeBadgeText}
        </span>

        {showFavoriteButton ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleToggleFavorite}
            aria-label={favorited ? `Remove ${listing.title} from favorites` : `Save ${listing.title} to favorites`}
            className={`absolute top-3 right-3 w-9 h-9 rounded-full bg-surface-container-lowest border border-outline-variant flex items-center justify-center transition-colors ${
              favorited ? 'text-primary border-primary' : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            <span
              className={`material-symbols-outlined text-title-md ${favorited ? 'material-symbols-filled' : ''}`}
              aria-hidden="true"
            >
              {favorited ? 'favorite' : 'favorite_border'}
            </span>
          </button>
        ) : null}
      </div>

      <a
        href={`/listings/${listing.id}`}
        onClick={(e) => {
          e.preventDefault();
          navigate(`/listings/${listing.id}`);
        }}
        className="p-4 flex flex-col gap-2 flex-1"
      >
        <div className="flex items-baseline justify-between gap-2">
          {listing.listingType === 'sell' ? (
            <span className="font-mono text-title-lg text-on-surface tabular-nums">
              {formatINR(listing.price)}
            </span>
          ) : listing.listingType === 'donate' ? (
            <span className="font-mono text-title-lg text-success tabular-nums">Free</span>
          ) : (
            <span className="font-label text-label-md text-primary truncate">
              Want: {listing.exchangeWanted || 'Campus swap'}
            </span>
          )}
          <span className="font-label text-label-md text-on-surface-variant shrink-0">
            {listing.isBundle ? `${listing.bundleItems.length} Items · ${listing.condition}` : listing.condition}
          </span>
        </div>

        <h3 className="font-title text-title-md text-on-surface group-hover:text-primary transition-colors duration-state-change line-clamp-2">
          {listing.title}
        </h3>

        <p className="font-body text-body-sm text-on-surface-variant mt-auto pt-2 flex items-center gap-1 flex-wrap">
          <span>{getShortName(listing.seller?.name)}</span>
          {listing.seller?.verificationStatus === 'verified' ? (
            <span
              className="material-symbols-outlined text-body-md text-primary material-symbols-filled"
              title="Verified Student"
              aria-hidden="true"
            >
              verified
            </span>
          ) : null}
          <span>· {listing.pickupArea}</span>
        </p>
      </a>
    </article>
  );
}

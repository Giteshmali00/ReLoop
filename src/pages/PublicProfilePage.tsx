import React, { useEffect, useState } from 'react';
import { ListingCard } from '../components/ListingCard';
import { SafeImage } from '../components/SafeImage';
import { useRouter } from '../context/RouterContext';
import { formatISTDate } from '../lib/format';
import { api } from '../services/api';
import type { Listing, PublicSellerSummary, Review } from '../types';

export function PublicProfilePage({ profileId }: { profileId: string }) {
  const { navigate } = useRouter();
  const [profile, setProfile] = useState<PublicSellerSummary | null>(null);
  const [approvedListings, setApprovedListings] = useState<Listing[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getPublicProfile(profileId)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setApprovedListings(res.approvedListings);
        setReviews(res.reviews);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Student profile unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profileId]);

  if (loading) {
    return (
      <div className="max-w-6xl w-full mx-auto px-4 md:px-page-margin py-8">
        <div className="h-64 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-3xl w-full mx-auto px-4 md:px-page-margin py-12">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center flex flex-col items-center gap-3">
          <h1 className="font-headline text-headline-md text-on-surface">Profile unavailable</h1>
          <p className="font-body text-body-md text-on-surface-variant">{error || 'Student profile not found.'}</p>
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

  return (
    <div className="max-w-6xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-8">
      {/* Safe Public Identity Card */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <SafeImage
            src={profile.avatarUrl}
            alt={profile.name}
            fallbackIcon="person"
            className="w-20 h-20 rounded-full object-cover border border-outline-variant shrink-0"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-headline text-headline-md text-on-surface">{profile.name}</h1>
              {profile.verificationStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-md">
                  <span
                    className="material-symbols-outlined text-body-md material-symbols-filled"
                    aria-hidden="true"
                  >
                    verified
                  </span>
                  <span>Verified Student</span>
                </span>
              ) : null}
            </div>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              {profile.course ? `${profile.course} · ` : ''}
              {profile.college}
              {profile.graduationYear ? ` · Class of ${profile.graduationYear}` : ''}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Private contact details and enrolment number are hidden from public profiles.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 p-4 rounded bg-surface-container-low border border-outline-variant shrink-0">
          <div>
            {profile.ratingAverage !== null ? (
              <div className="flex items-center gap-1 font-mono text-headline-md text-on-surface tabular-nums">
                <span
                  className="material-symbols-outlined text-secondary-container material-symbols-filled"
                  aria-hidden="true"
                >
                  star
                </span>
                <span>{profile.ratingAverage}</span>
              </div>
            ) : (
              <p className="font-title text-title-md text-on-surface">No ratings yet</p>
            )}
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {profile.reviewCount} visible review{profile.reviewCount === 1 ? '' : 's'}
            </p>
          </div>
          <div className="h-10 w-px bg-outline-variant" />
          <div>
            <p className="font-mono text-headline-md text-on-surface tabular-nums">
              {profile.completedHandovers}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Completed handovers</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Active Approved Listings */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Approved listings by {profile.name.split(' ')[0]} ({approvedListings.length})
          </h2>
          {approvedListings.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-6">
              <p className="font-body text-body-md text-on-surface-variant">
                No approved listings are currently live from this student.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              {approvedListings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} showFavoriteButton={false} />
              ))}
            </div>
          )}
        </section>

        {/* Post-Handover Reviews */}
        <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-on-surface">Completed handover reviews</h2>
          {reviews.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">No ratings yet.</p>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {reviews.map((rev) => (
                <li key={rev.id} className="py-3.5 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-md text-on-surface">
                      {rev.reviewerName || 'MET Student'}
                    </span>
                    <span className="font-mono text-label-md text-on-surface tabular-nums">
                      {rev.rating.toFixed(1)} ★
                    </span>
                  </div>
                  {rev.comment ? (
                    <p className="font-body text-body-md text-on-surface-variant">“{rev.comment}”</p>
                  ) : null}
                  <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {formatISTDate(rev.createdAt)}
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

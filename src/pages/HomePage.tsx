import React, { useEffect, useState } from 'react';
import { ListingCard } from '../components/ListingCard';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { STITCH_IMAGES } from '../lib/format';
import { api } from '../services/api';
import type { Listing } from '../types';

export function HomePage() {
  const { navigate } = useRouter();
  const { user } = useAuth();
  const [recentListings, setRecentListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getListings({ pageSize: 4, sort: 'newest' })
      .then((res) => {
        if (active) setRecentListings(res.items);
      })
      .catch(() => {
        if (active) setRecentListings([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const secondaryAction = () => {
    if (!user) {
      navigate('/auth?next=%2Fverification');
      return;
    }
    if (user.role === 'admin') {
      navigate('/admin');
      return;
    }
    if (user.verificationStatus === 'verified') {
      navigate('/dashboard');
      return;
    }
    navigate('/verification');
  };

  const secondaryLabel =
    user?.role === 'admin'
      ? 'Open Admin Console'
      : user?.verificationStatus === 'verified'
      ? 'Open Student Dashboard'
      : 'Verify Student ID';

  return (
    <div>
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 md:px-page-margin py-10 md:py-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col gap-5">
            <span
              role="status"
              className="self-start inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-md"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                verified
              </span>
              <span>Verified MET Campus Pilot</span>
            </span>

            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
              Buy, donate, or exchange with verified campus peers.
            </h1>

            <p className="font-body text-body-lg text-on-surface-variant text-pretty max-w-prose">
              ReLoop keeps textbooks, calculators, and hostel essentials circulating inside MET Institute of
              Management. Every listing is admin-approved, one buyer is accepted at a time, and both
              students confirm the campus handover.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="/browse"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/browse');
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change"
              >
                <span>Browse Approved Listings</span>
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </a>

              <button
                type="button"
                onClick={secondaryAction}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-surface-container-lowest text-primary border border-outline-variant font-label text-label-lg hover:bg-primary-tint transition-colors duration-state-change"
              >
                <span>{secondaryLabel}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-lg overflow-hidden border border-outline-variant bg-surface-container-lowest">
              <SafeImage
                src={STITCH_IMAGES.heroCampusReuse}
                alt="MET students exchanging textbooks and study gear on campus"
                className="w-full aspect-[16/10] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Closed-Loop Trust Strip */}
      <section className="bg-surface-container-low border-y border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 md:px-page-margin py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" aria-hidden="true">
                  badge
                </span>
              </span>
              <div>
                <h2 className="font-title text-title-md text-on-surface">Manual ID Verification</h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Only verified MET students can list or request items. ID photos stay private to admins.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" aria-hidden="true">
                  person_check
                </span>
              </span>
              <div>
                <h2 className="font-title text-title-md text-on-surface">One Accepted Buyer</h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Accepting one request reserves the listing and closes competing requests automatically.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined" aria-hidden="true">
                  handshake
                </span>
              </span>
              <div>
                <h2 className="font-title text-title-md text-on-surface">Two-Party Handover</h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Meet on campus and confirm independently. Reviews unlock only after both confirm.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Graduation Clearance Highlight Banner */}
      <section className="max-w-7xl mx-auto px-4 md:px-page-margin pt-10 md:pt-section">
        <div className="rounded-md bg-secondary-tint border border-outline-variant p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex flex-col gap-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-surface-container-lowest text-on-secondary-tint font-label text-label-md">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                school
              </span>
              <span>Graduation Clearance</span>
            </span>
            <h2 className="font-headline text-headline-md text-on-surface">
              Passing out this semester? Bundle 2–20 items in one listing.
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Graduating students can flag clearance items or group dorm and study gear into a single
              indivisible bundle for incoming juniors.
            </p>
          </div>
          <a
            href="/browse?clearance=true"
            onClick={(e) => {
              e.preventDefault();
              navigate('/browse?clearance=true');
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-secondary text-on-secondary font-label text-label-lg hover:opacity-95 shrink-0 transition-opacity duration-state-change"
          >
            <span>Explore Clearance Hub</span>
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_forward
            </span>
          </a>
        </div>
      </section>

      {/* Recent Approved Listings */}
      <section className="max-w-7xl mx-auto px-4 md:px-page-margin py-10 md:py-section">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">Recently approved on campus</h2>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              Live inventory reviewed by MET moderators.
            </p>
          </div>
          <a
            href="/browse"
            onClick={(e) => {
              e.preventDefault();
              navigate('/browse');
            }}
            className="inline-flex items-center gap-1 font-label text-label-lg text-primary hover:underline"
          >
            <span>View all approved listings</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_right
            </span>
          </a>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-72 rounded-md bg-surface-container-low border border-outline-variant animate-pulse"
              />
            ))}
          </div>
        ) : recentListings.length === 0 ? (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center">
            <p className="font-body text-body-md text-on-surface-variant">
              No approved listings are currently live. Check back after moderator review.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {recentListings.map((item) => (
              <ListingCard key={item.id} listing={item} showFavoriteButton={false} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

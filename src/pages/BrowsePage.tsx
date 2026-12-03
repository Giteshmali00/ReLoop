import React, { useEffect, useState } from 'react';
import { ListingCard } from '../components/ListingCard';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { api } from '../services/api';
import type { Category, ClearanceStats, Listing } from '../types';

export function BrowsePage() {
  const { searchParams, updateSearchParams, navigate } = useRouter();
  const { user } = useAuth();

  const qParam = searchParams.get('q') || '';
  const categoryParam = searchParams.get('category') || 'all';
  const typeParam = searchParams.get('type') || 'all';
  const conditionParam = searchParams.get('condition') || 'all';
  const clearanceParam = searchParams.get('clearance') === 'true';
  const minPriceParam = searchParams.get('minPrice') || '';
  const maxPriceParam = searchParams.get('maxPrice') || '';
  const sortParam = searchParams.get('sort') || 'newest';
  const pageParam = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(qParam);
  const [minPriceInput, setMinPriceInput] = useState(minPriceParam);
  const [maxPriceInput, setMaxPriceInput] = useState(maxPriceParam);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Listing[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 8, totalItems: 0, totalPages: 1 });
  const [clearanceStats, setClearanceStats] = useState<ClearanceStats>({
    listed: 0,
    available: 0,
    handedOver: 0,
    bundlesCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  useEffect(() => {
    setMinPriceInput(minPriceParam);
  }, [minPriceParam]);

  useEffect(() => {
    setMaxPriceInput(maxPriceParam);
  }, [maxPriceParam]);

  useEffect(() => {
    api
      .getCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => setCategories([]));
  }, []);

  // Debounce keyword search into URL
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== qParam) {
        updateSearchParams({ q: searchInput.trim() || null, page: null }, { replace: true });
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, qParam, updateSearchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .getListings({
        q: qParam || undefined,
        category: categoryParam !== 'all' ? categoryParam : undefined,
        type: typeParam !== 'all' ? typeParam : undefined,
        condition: conditionParam !== 'all' ? conditionParam : undefined,
        clearance: clearanceParam ? 'true' : undefined,
        minPrice: minPriceParam || undefined,
        maxPrice: maxPriceParam || undefined,
        sort: sortParam,
        page: pageParam,
        pageSize: 8,
      })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setPagination(res.pagination);
        setClearanceStats(res.clearanceStats);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load listings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    qParam,
    categoryParam,
    typeParam,
    conditionParam,
    clearanceParam,
    minPriceParam,
    maxPriceParam,
    sortParam,
    pageParam,
    user?.id,
  ]);

  const resetFilters = () => {
    setSearchInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    navigate('/browse');
  };

  const applyPriceRange = () => {
    updateSearchParams({
      minPrice: minPriceInput.trim() || null,
      maxPrice: maxPriceInput.trim() || null,
      page: null,
    });
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8">
      {/* Graduation Clearance Hub Header Banner when clearance=true */}
      {clearanceParam ? (
        <section className="mb-8 rounded-md bg-secondary-tint border border-outline-variant p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-lowest text-on-secondary-tint font-label text-label-md mb-2">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                school
              </span>
              <span>MET Graduation Clearance Hub</span>
            </span>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Graduation Clearance &amp; Bundles
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              Pass along dorm appliances, textbooks, and 2–20 item starter bundles before leaving campus.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="bg-surface-container-lowest border border-outline-variant rounded px-3.5 py-2.5">
              <p className="font-mono text-title-lg text-on-surface tabular-nums">{clearanceStats.listed}</p>
              <p className="font-label text-label-sm text-on-surface-variant">Listed</p>
            </div>
            <div className="bg-surface-container-lowest border border-outline-variant rounded px-3.5 py-2.5">
              <p className="font-mono text-title-lg text-success tabular-nums">{clearanceStats.available}</p>
              <p className="font-label text-label-sm text-on-surface-variant">Available</p>
            </div>
            <div className="bg-surface-container-lowest border border-outline-variant rounded px-3.5 py-2.5">
              <p className="font-mono text-title-lg text-primary tabular-nums">{clearanceStats.handedOver}</p>
              <p className="font-label text-label-sm text-on-surface-variant">Handed Over</p>
            </div>
            <div className="bg-surface-container-lowest border border-outline-variant rounded px-3.5 py-2.5">
              <p className="font-mono text-title-lg text-secondary tabular-nums">{clearanceStats.bundlesCount}</p>
              <p className="font-label text-label-sm text-on-surface-variant">Bundles</p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Page Title & Sort */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          {!clearanceParam ? (
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
              Browse campus listings
            </h1>
          ) : (
            <h2 className="font-headline text-headline-md text-on-surface">Approved clearance inventory</h2>
          )}
          <p className="font-body text-body-md text-on-surface-variant mt-1 tabular-nums">
            Showing {items.length} of {pagination.totalItems} approved listing
            {pagination.totalItems === 1 ? '' : 's'} from verified MET students.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 font-label text-label-md text-on-surface-variant">
            <span>Sort</span>
            <select
              aria-label="Sort listings"
              value={sortParam}
              onChange={(e) => updateSearchParams({ sort: e.target.value === 'newest' ? null : e.target.value, page: null })}
              className="rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md py-2 pl-3 pr-8 focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="popular">Most Popular</option>
            </select>
          </label>
        </div>
      </div>

      {/* Horizontal Filter Strip */}
      <section
        aria-label="Search and filters"
        className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 mb-8 flex flex-col gap-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative flex items-center">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-outline absolute left-3 pointer-events-none"
            >
              search
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search books, electronics, hostel gear..."
              aria-label="Search campus listings"
              className="w-full pl-10 pr-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by category"
              value={categoryParam}
              onChange={(e) => updateSearchParams({ category: e.target.value, page: null })}
              className="w-full py-2.5 px-3 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by listing type"
              value={typeParam}
              onChange={(e) => updateSearchParams({ type: e.target.value, page: null })}
              className="w-full py-2.5 px-3 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All types</option>
              <option value="sell">Sell</option>
              <option value="donate">Donate</option>
              <option value="exchange">Exchange</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by condition"
              value={conditionParam}
              onChange={(e) => updateSearchParams({ condition: e.target.value, page: null })}
              className="w-full py-2.5 px-3 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">Any condition</option>
              <option value="New">New</option>
              <option value="Like New">Like New</option>
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded bg-secondary-tint text-on-secondary-tint font-label text-label-md cursor-pointer">
              <input
                type="checkbox"
                checked={clearanceParam}
                onChange={(e) => updateSearchParams({ clearance: e.target.checked ? 'true' : null, page: null })}
                className="rounded text-secondary focus:ring-secondary border-outline"
              />
              <span>Clearance</span>
            </label>
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-2 rounded font-label text-label-md text-on-surface-variant hover:bg-surface-container"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Price range row for Sell listings */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/60">
          <span className="font-label text-label-sm text-on-surface-variant mr-1">Price (₹):</span>
          <input
            type="number"
            min="0"
            placeholder="Min ₹"
            aria-label="Minimum price INR"
            value={minPriceInput}
            onChange={(e) => setMinPriceInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyPriceRange();
            }}
            className="w-24 px-2.5 py-1.5 rounded bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface"
          />
          <span className="text-on-surface-variant">–</span>
          <input
            type="number"
            min="0"
            placeholder="Max ₹"
            aria-label="Maximum price INR"
            value={maxPriceInput}
            onChange={(e) => setMaxPriceInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyPriceRange();
            }}
            className="w-24 px-2.5 py-1.5 rounded bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface"
          />
          <button
            type="button"
            onClick={applyPriceRange}
            className="px-3 py-1.5 rounded border border-outline-variant font-label text-label-md text-on-surface hover:border-primary"
          >
            Apply price
          </button>
        </div>
      </section>

      {/* Listings Grid */}
      {error ? (
        <div className="bg-error-container text-on-error-container border border-outline-variant rounded-md p-6">
          <p className="font-title text-title-md">Unable to load approved listings</p>
          <p className="font-body text-body-md mt-1">{error}</p>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div
              key={i}
              className="h-72 rounded-md bg-surface-container-low border border-outline-variant animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-headline-lg text-outline" aria-hidden="true">
            search_off
          </span>
          <h2 className="font-headline text-headline-sm text-on-surface">No matching approved listings</h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-md">
            Try clearing one or more filters, searching a broader keyword, or browsing all campus categories.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-stretch">
          {items.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalItems > 0 ? (
        <nav
          aria-label="Pagination"
          className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-outline-variant pt-6"
        >
          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Page {pagination.page} of {pagination.totalPages} · {pagination.totalItems} approved item
            {pagination.totalItems === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() =>
                updateSearchParams({ page: pagination.page - 1 <= 1 ? null : String(pagination.page - 1) })
              }
              className="px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface hover:border-primary disabled:bg-surface-container disabled:text-on-surface-variant disabled:cursor-not-allowed"
            >
              Previous
            </button>
            {Array.from({ length: pagination.totalPages }, (_, idx) => idx + 1).map((p) => (
              <button
                key={p}
                type="button"
                aria-current={p === pagination.page ? 'page' : undefined}
                onClick={() => updateSearchParams({ page: p === 1 ? null : String(p) })}
                className={`w-9 h-9 rounded font-label text-label-md tabular-nums ${
                  p === pagination.page
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:border-primary'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateSearchParams({ page: String(pagination.page + 1) })}
              className="px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface hover:border-primary disabled:bg-surface-container disabled:text-on-surface-variant disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}

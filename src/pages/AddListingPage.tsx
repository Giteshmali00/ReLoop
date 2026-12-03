import React, { useEffect, useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { fileToValidatedDataUrl, SAMPLE_LISTING_PHOTOS } from '../lib/format';
import { api, ApiError } from '../services/api';
import type { BundleItem, Category, ListingCondition, ListingType } from '../types';

export function AddListingPage({ editListingId }: { editListingId?: string }) {
  const { navigate, searchParams } = useRouter();
  const { user, refreshAuth, showToast } = useAuth();

  const isEdit = Boolean(editListingId);
  const defaultClearance = searchParams.get('clearance') === 'true';
  const defaultBundle = searchParams.get('bundle') === 'true';

  const [categories, setCategories] = useState<Category[]>([]);
  const [listingType, setListingType] = useState<ListingType>('sell');
  const [isClearance, setIsClearance] = useState(defaultClearance);
  const [isBundle, setIsBundle] = useState(defaultBundle);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [condition, setCondition] = useState<ListingCondition>('Good');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [exchangeWanted, setExchangeWanted] = useState('');
  const [description, setDescription] = useState('');
  const [pickupArea, setPickupArea] = useState('MET Library Foyer');
  const [images, setImages] = useState<string[]>([SAMPLE_LISTING_PHOTOS[0].url]);
  const [bundleItems, setBundleItems] = useState<BundleItem[]>([
    { id: 'bi-1', name: '', quantity: 1, condition: 'Good', notes: '' },
    { id: 'bi-2', name: '', quantity: 1, condition: 'Good', notes: '' },
  ]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const catRes = await api.getCategories();
        if (!active) return;
        setCategories(catRes.categories);
        if (catRes.categories[0]) {
          setCategoryId(catRes.categories[0].id);
        }

        if (editListingId) {
          const detail = await api.getListingDetail(editListingId);
          if (!active) return;
          const l = detail.listing;
          setListingType(l.listingType);
          setIsClearance(l.isClearance);
          setIsBundle(l.isBundle);
          setTitle(l.title);
          setCategoryId(l.categoryId);
          setCondition(l.condition);
          setPrice(l.price ? String(l.price) : '');
          setOriginalPrice(l.originalPrice ? String(l.originalPrice) : '');
          setExchangeWanted(l.exchangeWanted || '');
          setDescription(l.description);
          setPickupArea(l.pickupArea);
          setImages(l.images);
          if (l.bundleItems.length >= 2) {
            setBundleItems(l.bundleItems);
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load form data.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [editListingId]);

  if (!user) return null;

  if (user.verificationStatus !== 'verified') {
    return (
      <div className="max-w-3xl w-full mx-auto px-4 md:px-page-margin py-12">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 flex flex-col gap-4">
          <h1 className="font-headline text-headline-md text-on-surface">Student verification required</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Only verified MET Institute of Management students can create listings or Graduation Clearance
            bundles.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => navigate('/verification')}
              className="px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
            >
              Go to Verification
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="px-5 py-2.5 rounded border border-outline-variant font-label text-label-lg text-on-surface"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (images.length >= 5) {
      showToast('Maximum 5 photos per listing.', 'error');
      return;
    }
    try {
      const dataUrl = await fileToValidatedDataUrl(file, 2);
      setImages((prev) => [...prev, dataUrl]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid image file.', 'error');
    }
  };

  const addSamplePhoto = (url: string) => {
    if (images.includes(url)) return;
    if (images.length >= 5) {
      showToast('Maximum 5 photos per listing.', 'error');
      return;
    }
    setImages((prev) => [...prev, url]);
  };

  const addBundleRow = () => {
    if (bundleItems.length >= 20) return;
    setBundleItems((prev) => [
      ...prev,
      { id: `bi-${Date.now()}-${prev.length}`, name: '', quantity: 1, condition: 'Good', notes: '' },
    ]);
  };

  const removeBundleRow = (id: string) => {
    if (bundleItems.length <= 2) return;
    setBundleItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateBundleRow = (id: string, patch: Partial<BundleItem>) => {
    setBundleItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title,
        description,
        categoryId,
        listingType,
        condition,
        pickupArea,
        images,
        isClearance,
        isBundle,
        bundleItems: isBundle ? bundleItems : [],
      };
      if (listingType === 'sell') {
        payload.price = Number(price);
        if (originalPrice.trim()) payload.originalPrice = Number(originalPrice);
      } else if (listingType === 'exchange') {
        payload.exchangeWanted = exchangeWanted;
      }

      if (isEdit && editListingId) {
        const res = await api.updateListing(editListingId, payload);
        showToast('Listing updated and sent back for moderator approval.', 'success');
        await refreshAuth();
        navigate(`/listings/${res.listing.id}`);
      } else {
        const res = await api.createListing(payload);
        showToast('Listing submitted! Moderators review within 2 college business days.', 'success');
        await refreshAuth();
        navigate(`/listings/${res.listing.id}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save listing.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl w-full mx-auto px-4 md:px-page-margin py-8">
        <div className="h-96 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      <div>
        <a
          href="/dashboard"
          onClick={(e) => {
            e.preventDefault();
            navigate('/dashboard');
          }}
          className="inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant hover:text-primary mb-4"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to Dashboard</span>
        </a>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          {isEdit ? 'Edit campus listing' : 'Create a campus listing'}
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Every new or edited listing enters <strong>Pending Approval</strong> and becomes discoverable once
          approved by a campus moderator.
        </p>
      </div>

      {error ? (
        <div className="p-4 rounded bg-error-container text-on-error-container font-body text-body-md" role="alert">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* 1. Listing Type & Mode */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <h2 className="font-headline text-headline-sm text-on-surface">1. Listing type &amp; format</h2>

            <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Listing type">
              {[
                { val: 'sell' as const, title: 'Sell', sub: 'Set INR price' },
                { val: 'donate' as const, title: 'Donate', sub: 'Pass on free' },
                { val: 'exchange' as const, title: 'Exchange', sub: 'Swap for item' },
              ].map((opt) => (
                <label key={opt.val} className="cursor-pointer">
                  <input
                    type="radio"
                    name="listingType"
                    value={opt.val}
                    checked={listingType === opt.val}
                    onChange={() => setListingType(opt.val)}
                    className="peer sr-only"
                  />
                  <div className="p-3.5 rounded border border-outline-variant peer-checked:border-primary peer-checked:bg-primary-tint text-center transition-colors duration-state-change">
                    <span className="block font-title text-title-md text-on-surface">{opt.title}</span>
                    <span className="block font-body text-body-sm text-on-surface-variant">{opt.sub}</span>
                  </div>
                </label>
              ))}
            </div>

            <div className="p-4 rounded bg-secondary-tint border border-outline-variant flex flex-col gap-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isClearance}
                  onChange={(e) => setIsClearance(e.target.checked)}
                  className="mt-0.5 rounded text-secondary focus:ring-secondary border-outline"
                />
                <span>
                  <span className="block font-title text-title-md text-on-secondary-tint">
                    Mark as Graduation Clearance{' '}
                    {user.graduationYear ? `(Class of ${user.graduationYear})` : '(Requires graduation year)'}
                  </span>
                  <span className="block font-body text-body-sm text-on-secondary-tint">
                    Highlights your listing in the Graduation Clearance hub after approval.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer pt-2 border-t border-outline-variant">
                <input
                  type="checkbox"
                  checked={isBundle}
                  onChange={(e) => setIsBundle(e.target.checked)}
                  className="mt-0.5 rounded text-secondary focus:ring-secondary border-outline"
                />
                <span>
                  <span className="block font-title text-title-md text-on-secondary-tint">
                    Create as an indivisible Bundle (2–20 items)
                  </span>
                  <span className="block font-body text-body-sm text-on-secondary-tint">
                    All items are requested and handed over together as one listing.
                  </span>
                </span>
              </label>
            </div>
          </section>

          {/* 2. Core Item Details */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-sm text-on-surface">2. Details &amp; pricing</h2>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Listing title</span>
              <input
                type="text"
                required
                minLength={5}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Casio fx-991EX Scientific Calculator or Hostel Starter Bundle"
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <span className="font-body text-body-sm text-on-surface-variant">5–120 characters.</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Category</span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Condition</span>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ListingCondition)}
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  <option value="New">New</option>
                  <option value="Like New">Like New</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </label>

              {listingType === 'sell' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Asking Price (₹)</span>
                  <input
                    type="number"
                    required
                    min="1"
                    max="99999.99"
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="650"
                    className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-lg tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>
              ) : listingType === 'donate' ? (
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Price</span>
                  <div className="px-3.5 py-2.5 rounded bg-success-container text-on-success-container font-mono text-body-lg">
                    Free (Donate)
                  </div>
                </div>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Original MRP (optional)</span>
                  <div className="px-3.5 py-2.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-lg">
                    Campus Exchange
                  </div>
                </label>
              )}
            </div>

            {listingType === 'sell' ? (
              <label className="flex flex-col gap-1.5 sm:w-1/2">
                <span className="font-label text-label-md text-on-surface">Original MRP (₹, optional)</span>
                <input
                  type="number"
                  min="1"
                  max="999999"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="e.g., 1395"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-md tabular-nums"
                />
              </label>
            ) : null}

            {listingType === 'exchange' ? (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">What are you looking for in exchange?</span>
                <input
                  type="text"
                  required
                  minLength={5}
                  maxLength={255}
                  value={exchangeWanted}
                  onChange={(e) => setExchangeWanted(e.target.value)}
                  placeholder="e.g., Sem 3 Marketing Casebooks or Corporate Finance workbook"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md"
                />
              </label>
            ) : null}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Description</span>
              <textarea
                rows={3}
                required
                minLength={20}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe usage history, included accessories, and campus pickup timing..."
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <span className="font-body text-body-sm text-on-surface-variant">20–2000 characters, plain text.</span>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">Preferred Campus Pickup Area</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={pickupArea}
                onChange={(e) => setPickupArea(e.target.value)}
                placeholder="MET Library Foyer"
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>
          </section>

          {/* 3. Bundle Contents (2-20 items) */}
          {isBundle ? (
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    3. Bundle contents ({bundleItems.length}/20 items)
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Buyers request the complete bundle; partial claims are disabled. Minimum 2 rows.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={bundleItems.length >= 20}
                  onClick={addBundleRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary-tint text-on-primary-tint font-label text-label-md disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    add
                  </span>
                  <span>Add item row</span>
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {bundleItems.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 gap-2 items-center p-3 rounded bg-surface-container-low border border-outline-variant"
                  >
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      placeholder={`Item ${idx + 1} name`}
                      aria-label={`Item ${idx + 1} name`}
                      value={row.name}
                      onChange={(e) => updateBundleRow(row.id, { name: e.target.value })}
                      className="col-span-12 sm:col-span-5 px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-md"
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      max={99}
                      aria-label={`Item ${idx + 1} quantity`}
                      value={row.quantity}
                      onChange={(e) => updateBundleRow(row.id, { quantity: Number(e.target.value) || 1 })}
                      className="col-span-4 sm:col-span-2 px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-mono text-body-md tabular-nums"
                    />
                    <select
                      aria-label={`Item ${idx + 1} condition`}
                      value={row.condition}
                      onChange={(e) => updateBundleRow(row.id, { condition: e.target.value as ListingCondition })}
                      className="col-span-6 sm:col-span-4 px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-md"
                    >
                      <option value="New">New</option>
                      <option value="Like New">Like New</option>
                      <option value="Good">Good</option>
                      <option value="Fair">Fair</option>
                    </select>
                    <button
                      type="button"
                      disabled={bundleItems.length <= 2}
                      onClick={() => removeBundleRow(row.id)}
                      aria-label={`Remove item ${idx + 1}`}
                      className="col-span-2 sm:col-span-1 flex items-center justify-center py-1.5 rounded text-on-surface-variant hover:text-error disabled:opacity-40"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* Right: Photos & Submit */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">Photos ({images.length}/5)</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              First image is used as the cover. JPEG, PNG, or WebP up to 2 MB each.
            </p>

            <div className="grid grid-cols-2 gap-3">
              {images.map((url, idx) => (
                <div
                  key={idx}
                  className={`relative aspect-[4/3] rounded overflow-hidden border-2 ${
                    idx === 0 ? 'border-primary' : 'border-outline-variant'
                  }`}
                >
                  <SafeImage src={url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  {idx === 0 ? (
                    <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-primary text-on-primary font-label text-label-sm">
                      Cover
                    </span>
                  ) : null}
                  {images.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-surface-container-lowest text-error border border-outline-variant flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        close
                      </span>
                    </button>
                  ) : null}
                </div>
              ))}

              {images.length < 5 ? (
                <label className="aspect-[4/3] rounded border-2 border-dashed border-outline-variant bg-surface-container-low hover:border-primary flex flex-col items-center justify-center gap-1 cursor-pointer text-on-surface-variant">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    add_photo_alternate
                  </span>
                  <span className="font-label text-label-sm">Upload photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              ) : null}
            </div>

            <div className="pt-2 border-t border-outline-variant">
              <p className="font-label text-label-sm text-on-surface-variant mb-2">
                Quick-pick sample campus photos:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SAMPLE_LISTING_PHOTOS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => addSamplePhoto(sp.url)}
                    className="px-2 py-1 rounded bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface hover:border-primary"
                  >
                    + {sp.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-4">
            <h2 className="font-title text-title-md text-on-surface">Ready for moderation?</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Once submitted, moderators review listings within 2 college business days. You can edit anytime
              before a buyer sends a request.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change disabled:opacity-60"
            >
              <span>{submitting ? 'Submitting...' : isEdit ? 'Save & Resubmit' : 'Submit for Approval'}</span>
            </button>
          </section>
        </aside>
      </form>
    </div>
  );
}

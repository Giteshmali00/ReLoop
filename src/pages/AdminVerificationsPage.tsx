import React, { useCallback, useEffect, useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { formatISTDateTime, formatRelativeAge } from '../lib/format';
import { api, ApiError } from '../services/api';
import type { AdminVerificationQueueItem } from '../types';

export function AdminVerificationsPage() {
  const { showToast } = useAuth();
  const [queue, setQueue] = useState<AdminVerificationQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [idImageUrl, setIdImageUrl] = useState<string>('');
  const [imageLoading, setImageLoading] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadQueue = useCallback(async (preferredId?: string | null) => {
    setLoading(true);
    try {
      const res = await api.getAdminVerifications();
      setQueue(res.items);
      if (res.items.length === 0) {
        setSelectedId(null);
        setIdImageUrl('');
      } else {
        const match = preferredId && res.items.some((item) => item.id === preferredId);
        setSelectedId(match ? preferredId! : res.items[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const selected = queue.find((item) => item.id === selectedId) || null;

  useEffect(() => {
    let active = true;
    if (!selectedId) {
      setIdImageUrl('');
      return;
    }
    setImageLoading(true);
    setIdImageUrl('');
    setReason('');
    setError('');
    api
      .getAdminVerificationImage(selectedId)
      .then((res) => {
        if (active) setIdImageUrl(res.imageUrl);
      })
      .catch(() => {
        if (active) setIdImageUrl('');
      })
      .finally(() => {
        if (active) setImageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!selected) return;
    setError('');
    const trimmed = reason.trim();
    if (decision === 'rejected' && (trimmed.length < 10 || trimmed.length > 255)) {
      setError('A 10–255 character rejection reason is mandatory so the student can fix and resubmit.');
      return;
    }
    if (trimmed.length > 255) {
      setError('Reason or audit note cannot exceed 255 characters.');
      return;
    }

    setBusy(true);
    try {
      await api.decideVerification(selected.id, {
        decision,
        reason: trimmed || undefined,
      });
      showToast(
        decision === 'approved'
          ? `Approved ${selected.studentName}. Private ID evidence purged.`
          : `Rejected ${selected.studentName}. Student notified and ID evidence purged.`,
        decision === 'approved' ? 'success' : 'info'
      );
      setReason('');
      await loadQueue(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save verification decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Student verification queue
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            {queue.length} pending {queue.length === 1 ? 'submission' : 'submissions'}. ID evidence is
            streamed privately and purged after decision.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-primary-tint text-on-primary-tint font-label text-label-md self-start sm:self-auto">
          SLA Target: 2 business days
        </span>
      </div>

      {loading ? (
        <div className="h-72 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      ) : queue.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-headline-lg text-success" aria-hidden="true">
            verified_user
          </span>
          <h2 className="font-headline text-headline-sm text-on-surface">Verification queue is clear</h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-md">
            There are 0 pending student ID submissions right now. All decided ID card images have been
            purged.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Pending Queue List */}
          <section aria-label="Pending submissions" className="lg:col-span-5 flex flex-col gap-3">
            {queue.map((item) => {
              const isSelected = item.id === selected?.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`text-left p-4 rounded-md bg-surface-container-lowest flex flex-col gap-1.5 transition-colors ${
                    isSelected
                      ? 'border-2 border-primary'
                      : 'border border-outline-variant hover:border-primary'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-md text-on-surface">
                      {item.studentName}
                      {item.isResubmission ? ' (Resubmission)' : ''}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0 tabular-nums">
                      Pending · {formatRelativeAge(item.submittedAt)}
                    </span>
                  </div>
                  <p className="font-mono text-body-sm text-on-surface-variant">
                    {item.enrolmentNumber} · {item.course} (Year {item.yearOfStudy})
                  </p>
                </button>
              );
            })}
          </section>

          {/* Right: Private ID Evidence Inspector & Decision Form */}
          {selected ? (
            <section
              aria-label="Selected verification review"
              className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-outline-variant">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">{selected.studentName}</h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    {selected.studentEmail} · Submitted {formatISTDateTime(selected.submittedAt)} · Consent
                    recorded
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-label text-label-sm">
                  <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                    lock
                  </span>
                  <span>Private Stream (no-store)</span>
                </span>
              </div>

              {/* Private ID Card Image */}
              <div className="rounded-md overflow-hidden border border-outline-variant bg-surface-container-low">
                {imageLoading ? (
                  <div className="w-full aspect-[16/9] bg-surface-container-low animate-pulse flex items-center justify-center">
                    <span className="font-body text-body-sm text-on-surface-variant">
                      Loading private ID evidence...
                    </span>
                  </div>
                ) : (
                  <SafeImage
                    src={idImageUrl}
                    alt={`Private student ID card evidence for ${selected.studentName}`}
                    className="w-full aspect-[16/9] object-contain bg-surface-container-low"
                    fallbackIcon="badge"
                    fallbackText="Private ID evidence unavailable"
                  />
                )}
              </div>

              {/* Enrolment Details */}
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded bg-surface-container-low border border-outline-variant">
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Enrolment No.</dt>
                  <dd className="font-mono text-body-md text-on-surface mt-0.5 break-all">
                    {selected.enrolmentNumber}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Course</dt>
                  <dd className="font-body text-body-md text-on-surface mt-0.5">{selected.course}</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Year of Study</dt>
                  <dd className="font-body text-body-md text-on-surface mt-0.5">Year {selected.yearOfStudy}</dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Graduation</dt>
                  <dd className="font-mono text-body-md text-on-surface mt-0.5 tabular-nums">
                    {selected.graduationYear}
                  </dd>
                </div>
              </dl>

              {/* Decision Controls */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleDecision('approved');
                }}
                className="flex flex-col gap-4 pt-2 border-t border-outline-variant"
              >
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">
                    Decision reason / audit note (mandatory 10–255 chars if rejecting)
                  </span>
                  <textarea
                    rows={2}
                    maxLength={255}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter 10–255 characters explaining rejection (visible to student) or optional approval note..."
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
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded bg-success text-on-success font-label text-label-lg hover:opacity-95 disabled:opacity-60"
                  >
                    {busy ? 'Saving...' : 'Approve Student'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDecision('rejected')}
                    className="px-5 py-2.5 rounded bg-error text-on-error font-label text-label-lg hover:opacity-95 disabled:opacity-60"
                  >
                    Reject with Reason
                  </button>
                </div>
              </form>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

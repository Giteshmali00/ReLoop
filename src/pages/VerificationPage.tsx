import React, { useCallback, useEffect, useState } from 'react';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useRouter } from '../context/RouterContext';
import { fileToValidatedDataUrl, formatISTDate, STITCH_IMAGES } from '../lib/format';
import { api, ApiError } from '../services/api';
import type { VerificationSubmissionSafe } from '../types';

export function VerificationPage() {
  const { navigate } = useRouter();
  const { user, refreshAuth, showToast } = useAuth();

  const [submissions, setSubmissions] = useState<VerificationSubmissionSafe[]>([]);
  const [enrolmentNumber, setEnrolmentNumber] = useState(user?.enrolmentNumber || '');
  const [course, setCourse] = useState(user?.course || 'MMS — Finance');
  const [yearOfStudy, setYearOfStudy] = useState(String(user?.yearOfStudy || 1));
  const [graduationYear, setGraduationYear] = useState(String(user?.graduationYear || 2027));
  const [idImage, setIdImage] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadVerification = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getVerification();
      setSubmissions(res.submissions);
      if (res.submissions[0]) {
        setEnrolmentNumber(res.submissions[0].enrolmentNumber);
        setCourse(res.submissions[0].course);
        setYearOfStudy(String(res.submissions[0].yearOfStudy));
        setGraduationYear(String(res.submissions[0].graduationYear));
      }
    } catch {
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVerification();
  }, [loadVerification]);

  if (!user) return null;

  const latest = submissions[0];
  const canSubmit = user.verificationStatus === 'not_submitted' || user.verificationStatus === 'rejected';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await fileToValidatedDataUrl(file, 3);
      setIdImage(dataUrl);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid ID card image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!idImage) {
      setError('Please upload your MET student ID card image (or attach the sample ID card for pilot testing).');
      return;
    }
    setSubmitting(true);
    try {
      await api.submitVerification({
        enrolmentNumber,
        course,
        yearOfStudy: Number(yearOfStudy),
        graduationYear: Number(graduationYear),
        consentAccepted,
        idImage,
      });
      await refreshAuth();
      await loadVerification();
      showToast('Verification evidence submitted for campus admin review.', 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-8">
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
          Student verification
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1 max-w-prose">
          Submit your MET Institute of Management enrolment details and college ID card photo. Only verified
          students can create listings or send requests.
        </p>
      </div>

      {/* Status Banner */}
      {user.verificationStatus === 'rejected' ? (
        <section
          aria-label="Verification status"
          className="bg-error-container border border-outline-variant rounded-md p-5 flex items-start gap-3"
        >
          <span className="material-symbols-outlined text-on-error-container text-title-lg mt-0.5" aria-hidden="true">
            error
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-title text-title-md text-on-error-container">Previous submission rejected</h2>
              <span
                role="status"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-container-lowest text-on-error-container font-label text-label-sm"
              >
                Rejected
              </span>
            </div>
            <p className="font-body text-body-md text-on-error-container mt-1">
              Reason from campus reviewer: “
              {latest?.rejectionReason ||
                'ID card photo was unclear. Please upload a full-frame photo of your MET ID card.'}
              ”
            </p>
          </div>
        </section>
      ) : user.verificationStatus === 'pending' ? (
        <section
          aria-label="Verification status"
          className="bg-warning-container border border-outline-variant rounded-md p-5 flex items-start gap-3"
        >
          <span className="material-symbols-outlined text-on-warning-container text-title-lg mt-0.5" aria-hidden="true">
            schedule
          </span>
          <div>
            <h2 className="font-title text-title-md text-on-warning-container">Submission pending admin review</h2>
            <p className="font-body text-body-md text-on-warning-container mt-1">
              Your MET ID evidence ({latest?.enrolmentNumber}) was submitted on{' '}
              {formatISTDate(latest?.submittedAt)}. Campus administrators review submissions within 2 college
              business days. Duplicate submissions are paused while review is pending.
            </p>
          </div>
        </section>
      ) : user.verificationStatus === 'verified' ? (
        <section
          aria-label="Verification status"
          className="bg-success-container border border-outline-variant rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <span
              className="material-symbols-outlined text-on-success-container text-title-lg mt-0.5 material-symbols-filled"
              aria-hidden="true"
            >
              verified
            </span>
            <div>
              <h2 className="font-title text-title-md text-on-success-container">Verified MET Student</h2>
              <p className="font-body text-body-md text-on-success-container mt-1">
                Enrolment {user.enrolmentNumber} ({user.course}) is verified. You can create listings and send
                campus handover requests.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/add-listing')}
            className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md shrink-0"
          >
            Create a Listing
          </button>
        </section>
      ) : (
        <section
          aria-label="Verification status"
          className="bg-primary-tint border border-outline-variant rounded-md p-5 flex items-start gap-3"
        >
          <span className="material-symbols-outlined text-on-primary-tint text-title-lg mt-0.5" aria-hidden="true">
            badge
          </span>
          <div>
            <h2 className="font-title text-title-md text-on-primary-tint">Status: Not Submitted</h2>
            <p className="font-body text-body-md text-on-primary-tint mt-1">
              Complete the form below to verify your MET Institute of Management student status.
            </p>
          </div>
        </section>
      )}

      {loading ? (
        <div className="h-64 rounded-md bg-surface-container-low border border-outline-variant animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Verification Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5"
          >
            <h2 className="font-headline text-headline-sm text-on-surface">
              {user.verificationStatus === 'rejected'
                ? 'Resubmit verification evidence'
                : user.verificationStatus === 'not_submitted'
                ? 'Submit verification evidence'
                : 'Submitted academic details'}
            </h2>

            {error ? (
              <p className="p-3.5 rounded bg-error-container text-on-error-container font-body text-body-sm" role="alert">
                {error}
              </p>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Enrolment / Roll Number</span>
                <input
                  type="text"
                  required
                  disabled={!canSubmit}
                  minLength={4}
                  maxLength={40}
                  value={enrolmentNumber}
                  onChange={(e) => setEnrolmentNumber(e.target.value)}
                  placeholder="MET-MMS-2026-0192"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-lg focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  4–40 characters (letters, digits, hyphen, or slash).
                </span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Course / Programme</span>
                <input
                  type="text"
                  required
                  disabled={!canSubmit}
                  minLength={2}
                  maxLength={100}
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="MMS — Finance"
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
                />
                <span className="font-body text-body-sm text-on-surface-variant">2–100 characters.</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Year of Study</span>
                <select
                  disabled={!canSubmit}
                  value={yearOfStudy}
                  onChange={(e) => setYearOfStudy(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
                >
                  {[1, 2, 3, 4, 5, 6].map((y) => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Expected Graduation Year</span>
                <select
                  disabled={!canSubmit}
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-body-lg tabular-nums focus:border-primary focus:ring-1 focus:ring-primary disabled:bg-surface-container-low"
                >
                  {[2026, 2027, 2028, 2029, 2030, 2031, 2032].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Required to flag Graduation Clearance bundles.
                </span>
              </label>
            </div>

            {canSubmit ? (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-on-surface">
                      College ID Card Photo (Private)
                    </span>
                    <button
                      type="button"
                      onClick={() => setIdImage(STITCH_IMAGES.idCardSample)}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Use sample MET ID image
                    </button>
                  </div>

                  {idImage ? (
                    <div className="rounded-md overflow-hidden border border-outline-variant bg-surface-container-low relative">
                      <SafeImage
                        src={idImage}
                        alt="Selected MET student ID preview"
                        className="w-full aspect-[16/9] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setIdImage('')}
                        className="absolute top-3 right-3 px-3 py-1 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-error"
                      >
                        Remove photo
                      </button>
                    </div>
                  ) : (
                    <label className="border-2 border-dashed border-outline-variant rounded-md p-6 bg-surface-container-low hover:border-primary transition-colors duration-state-change cursor-pointer flex flex-col items-center text-center gap-2">
                      <span className="w-11 h-11 rounded-full bg-primary-tint text-on-primary-tint flex items-center justify-center">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          upload_file
                        </span>
                      </span>
                      <span className="font-label text-label-lg text-on-surface">Click to upload ID card image</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        JPEG, PNG, or WebP · Max 3 MB
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded bg-surface-container-low border border-outline-variant cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 rounded text-primary focus:ring-primary border-outline"
                  />
                  <span className="font-body text-body-sm text-on-surface-variant">
                    I confirm this is my valid MET Institute of Management student ID and consent to an
                    authorised campus administrator reviewing it solely to verify eligibility.
                  </span>
                </label>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-primary-container transition-colors duration-state-change disabled:opacity-60"
                  >
                    <span>{submitting ? 'Submitting...' : 'Submit for Verification'}</span>
                  </button>
                </div>
              </>
            ) : null}
          </form>

          {/* Privacy & Lifecycle Sidebar */}
          <aside className="lg:col-span-4 flex flex-col gap-5">
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary" aria-hidden="true">
                  lock
                </span>
                <h2 className="font-title text-title-md text-on-surface">ID Privacy Guarantee</h2>
              </div>
              <ul className="flex flex-col gap-2.5 font-body text-body-sm text-on-surface-variant">
                <li>• Your ID image is stored in private storage and never exposed on public URLs or profiles.</li>
                <li>• Only authorised campus administrators can view it during review.</li>
                <li>• Once approved or rejected, the ID image is purged per the college retention policy.</li>
              </ul>
            </section>

            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-3">
              <h2 className="font-title text-title-md text-on-surface">Verification Timeline</h2>
              {submissions.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No submissions recorded yet. Admin review takes up to 2 college business days.
                </p>
              ) : (
                <ol className="flex flex-col gap-2.5 font-body text-body-sm text-on-surface-variant">
                  {submissions.map((sub) => (
                    <li key={sub.id} className="flex items-start gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                          sub.status === 'approved'
                            ? 'bg-success'
                            : sub.status === 'rejected'
                            ? 'bg-error'
                            : 'bg-warning'
                        }`}
                      />
                      <span>
                        <strong>{formatISTDate(sub.submittedAt)}:</strong> Submission{' '}
                        {sub.status === 'pending'
                          ? 'awaiting admin review'
                          : sub.status === 'approved'
                          ? 'approved (ID image purged)'
                          : 'rejected (ID image purged)'}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { ReasonModal } from '../components/ReasonModal';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { formatISTDate, getInitials, getVerificationMeta } from '../lib/format';
import { api, ApiError } from '../services/api';
import type { SelfUser } from '../types';

export function AdminStudentsPage() {
  const { showToast } = useAuth();
  const [query, setQuery] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [students, setStudents] = useState<SelfUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalTarget, setModalTarget] = useState<{
    student: SelfUser;
    action: 'block' | 'unblock';
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminStudents({
        q: query.trim() || undefined,
        verificationStatus: verificationFilter,
        accountStatus: accountFilter,
      });
      setStudents(res.items);
    } finally {
      setLoading(false);
    }
  }, [query, verificationFilter, accountFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStudents();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadStudents]);

  const handleConfirmStatusChange = async ({ reason }: { reason: string }) => {
    if (!modalTarget) return;
    setBusy(true);
    try {
      const res = await api.updateStudentAccountStatus(modalTarget.student.id, {
        action: modalTarget.action,
        reason,
      });
      setStudents((prev) => prev.map((s) => (s.id === res.student.id ? res.student : s)));
      showToast(
        modalTarget.action === 'block'
          ? `Blocked ${modalTarget.student.name} and applied active listing/request cascade.`
          : `Unblocked ${modalTarget.student.name}.`,
        modalTarget.action === 'block' ? 'info' : 'success'
      );
      setModalTarget(null);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to update student status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 md:px-page-margin py-8 flex flex-col gap-6">
      <div>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          Student management
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Search campus accounts, inspect verification states, and block or unblock accounts with an audited
          reason.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative flex items-center">
          <span aria-hidden="true" className="material-symbols-outlined text-outline absolute left-3 pointer-events-none">
            search
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, or enrolment number..."
            aria-label="Search students"
            className="w-full pl-10 pr-3.5 py-2.5 rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder:text-on-surface-variant font-body text-body-lg focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </div>
        <div className="md:col-span-3">
          <select
            aria-label="Filter by verification state"
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value)}
            className="w-full py-2.5 px-3 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md"
          >
            <option value="all">All verification states</option>
            <option value="verified">Verified</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
            <option value="not_submitted">Not Submitted</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            aria-label="Filter by account status"
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="w-full py-2.5 px-3 rounded bg-surface-container-low border border-outline-variant text-on-surface font-body text-body-md"
          >
            <option value="all">All account statuses</option>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>
      </section>

      {/* Student Directory + Block Cascade Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-md divide-y divide-outline-variant">
          {loading ? (
            <div className="p-6 h-48 bg-surface-container-low animate-pulse" />
          ) : students.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-body text-body-md text-on-surface-variant">
                No student accounts match your current filters.
              </p>
            </div>
          ) : (
            students.map((student) => {
              const verMeta = getVerificationMeta(student.verificationStatus);
              const isBlocked = student.accountStatus === 'blocked';
              return (
                <div
                  key={student.id}
                  className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isBlocked ? 'bg-surface-container-low' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {student.avatarUrl ? (
                      <SafeImage
                        src={student.avatarUrl}
                        alt={student.name}
                        className="w-11 h-11 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-11 h-11 rounded-full bg-primary-tint text-on-primary-tint font-title text-title-md flex items-center justify-center shrink-0">
                        {getInitials(student.name)}
                      </span>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-title text-title-md text-on-surface">{student.name}</span>
                        <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${verMeta.className}`}>
                          {verMeta.label}
                        </span>
                        {isBlocked ? (
                          <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                            Blocked
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-sm">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-body-sm text-on-surface-variant mt-0.5">
                        {student.enrolmentNumber ? `${student.enrolmentNumber} · ` : ''}
                        {student.email}
                        {isBlocked && student.blockedAt ? ` · Blocked ${formatISTDate(student.blockedAt)}` : ''}
                      </p>
                      {isBlocked && student.blockedReason ? (
                        <p className="font-body text-body-sm text-on-surface-variant mt-1">
                          Reason: &ldquo;{student.blockedReason}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {isBlocked ? (
                    <button
                      type="button"
                      onClick={() => setModalTarget({ student, action: 'unblock' })}
                      className="self-start sm:self-auto px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface hover:border-primary shrink-0"
                    >
                      Unblock
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setModalTarget({ student, action: 'block' })}
                      className="self-start sm:self-auto px-3.5 py-2 rounded border border-outline-variant font-label text-label-md text-error hover:border-error shrink-0"
                    >
                      Block Student
                    </button>
                  )}
                </div>
              );
            })
          )}
        </section>

        <aside className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-3">
          <h2 className="font-title text-title-md text-on-surface">Block Lifecycle Cascade</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Blocking a student immediately prevents sign-in, removes their active and pending listings, and
            closes pending requests and open handovers in one atomic transaction. Unblocking restores login
            access without automatically restoring removed listings or cancelled requests.
          </p>
        </aside>
      </div>

      <ReasonModal
        open={Boolean(modalTarget)}
        title={
          modalTarget?.action === 'block'
            ? `Block ${modalTarget.student.name}?`
            : `Unblock ${modalTarget?.student.name || 'student'}?`
        }
        description={
          modalTarget?.action === 'block'
            ? 'This invalidates active sessions, removes active/pending listings, and closes open handovers.'
            : 'Restores sign-in access. Previously removed listings and cancelled requests stay closed.'
        }
        confirmLabel={modalTarget?.action === 'block' ? 'Confirm Block' : 'Confirm Unblock'}
        confirmTone={modalTarget?.action === 'block' ? 'error' : 'primary'}
        reasonLabel="Mandatory audit reason"
        reasonPlaceholder="Enter 10–255 characters for the append-only audit log..."
        busy={busy}
        onCancel={() => setModalTarget(null)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
}

import React, { useEffect, useState } from 'react';

interface ReasonModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone?: 'primary' | 'error';
  reasonLabel?: string;
  reasonPlaceholder?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  selectLabel?: string;
  selectOptions?: Array<{ value: string; label: string }>;
  initialSelectValue?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (payload: { reason: string; selected?: string }) => Promise<void> | void;
}

export function ReasonModal({
  open,
  title,
  description,
  confirmLabel,
  confirmTone = 'primary',
  reasonLabel = 'Reason / note',
  reasonPlaceholder = 'Enter details...',
  minLength = 10,
  maxLength = 255,
  required = true,
  selectLabel,
  selectOptions,
  initialSelectValue,
  busy = false,
  onCancel,
  onConfirm,
}: ReasonModalProps) {
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState(initialSelectValue || selectOptions?.[0]?.value || '');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setSelected(initialSelectValue || selectOptions?.[0]?.value || '');
      setError('');
    }
  }, [open, initialSelectValue, selectOptions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (required && (trimmed.length < minLength || trimmed.length > maxLength)) {
      setError(`Please enter between ${minLength} and ${maxLength} characters.`);
      return;
    }
    if (!required && trimmed.length > maxLength) {
      setError(`Maximum ${maxLength} characters allowed.`);
      return;
    }
    setError('');
    await onConfirm({ reason: trimmed, selected: selectOptions ? selected : undefined });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reason-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-md w-full p-6 flex flex-col gap-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="reason-modal-title" className="font-headline text-headline-sm text-on-surface">
              {title}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-1">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
            className="w-8 h-8 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {selectOptions && selectLabel ? (
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">{selectLabel}</span>
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {selectOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface">
              {reasonLabel} {!required ? '(optional)' : ''}
            </span>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              maxLength={maxLength}
              className="w-full px-3.5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface placeholder:text-outline font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {required ? `${minLength}–${maxLength} characters` : `Up to ${maxLength} characters`} ·{' '}
              {reason.trim().length}/{maxLength}
            </span>
          </label>

          {error ? (
            <p className="font-body text-body-sm text-error bg-error-container px-3 py-2 rounded" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="px-4 py-2 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-lg text-on-surface hover:border-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`px-4 py-2 rounded font-label text-label-lg transition-opacity disabled:opacity-60 ${
                confirmTone === 'error'
                  ? 'bg-error text-on-error hover:opacity-95'
                  : 'bg-primary text-on-primary hover:bg-primary-container'
              }`}
            >
              {busy ? 'Saving...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

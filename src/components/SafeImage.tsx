import React, { useState } from 'react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
  fallbackText?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'inventory_2',
  fallbackText,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-surface-container-low text-on-surface-variant select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="material-symbols-outlined text-headline-md opacity-70" aria-hidden="true">
          {fallbackIcon}
        </span>
        {fallbackText ? (
          <span className="font-label text-label-sm mt-1 px-2 text-center">{fallbackText}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

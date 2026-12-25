'use client';

import { useEffect, useState } from 'react';

export default function EventBanner({ src, title, className = '' }) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (!src || failed) {
    const bannerTitle = title ? `${title} banner` : 'Event banner';

    return (
      <div
        role="img"
        aria-label={`Banner unavailable for ${title || 'this event'}`}
        className={`flex items-center justify-center bg-gradient-to-br from-cyan-700/40 via-neutral-800 to-slate-900 text-center ${className}`}
      >
        <div className="px-4">
          <div className="mb-2 text-2xl" aria-hidden="true">◉</div>
          <p className="text-sm font-medium text-white">
            {bannerTitle}
          </p>
          <p className="mt-1 text-xs text-neutral-300">No banner available</p>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title || 'Event banner'}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

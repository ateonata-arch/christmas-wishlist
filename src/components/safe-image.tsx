'use client';
import { useState } from 'react';

export function GiftPlaceholder({ className = '' }: { className?: string }) {
  return (
    <div className={`grid place-items-center bg-[#efe0c8] ${className}`} aria-hidden="true">
      <svg viewBox="0 0 80 80" className="w-1/3 min-w-10 max-w-20 opacity-70">
        <rect x="14" y="34" width="52" height="36" rx="3" fill="#d8b66d" stroke="#8b715b" strokeWidth="3" />
        <rect x="36" y="34" width="8" height="36" fill="#b75c58" />
        <rect x="10" y="26" width="60" height="12" rx="3" fill="#e8c985" stroke="#8b715b" strokeWidth="3" />
        <path d="M40 26 q-14 -20 -20 -6 q8 10 20 6 q12 4 20 -6 q-6 -14 -20 6" fill="#b75c58" stroke="#8e4148" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** Shows a friendly gift box when there is no picture or the picture fails to load. */
export function SafeImage({ src, alt, className = '' }: { src: string | null; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <GiftPlaceholder className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

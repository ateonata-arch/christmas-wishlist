import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { TREE_H, TREE_W, anchorOf } from './tree';
import type { Participant } from '@/lib/types';

/* Nine little hand-drawn ornaments for the card corners, one per variant. */
const ICONS: ReactNode[] = [
  // holly
  <g key="h"><path d="M8 26 q6 -14 18 -8 q-4 14 -18 8 Z M30 20 q14 -4 16 10 q-14 4 -16 -10 Z" fill="#3f8a56" stroke="#1f4a2c" strokeWidth="2.5" /><circle cx="28" cy="30" r="5" fill="#c4474a" stroke="#7a2e34" strokeWidth="2" /><circle cx="19" cy="33" r="4.5" fill="#c4474a" stroke="#7a2e34" strokeWidth="2" /></g>,
  // star
  <polygon key="s" points="28,6 34,21 50,22 38,32 42,48 28,39 14,48 18,32 6,22 22,21" fill="#f2cf6c" stroke="#a9812f" strokeWidth="2.5" strokeLinejoin="round" />,
  // snowflake
  <g key="f" stroke="#7fa0cf" strokeWidth="3.5" strokeLinecap="round" fill="none"><path d="M28 6 V50 M9 17 L47 39 M47 17 L9 39" /><path d="M22 8 l6 5 l6 -5 M22 48 l6 -5 l6 5" strokeWidth="2.5" /></g>,
  // heart
  <path key="t" d="M28 46 C6 30 8 12 22 12 C26 12 28 16 28 18 C28 16 30 12 34 12 C48 12 50 30 28 46 Z" fill="#d4575e" stroke="#7a2e34" strokeWidth="2.5" strokeLinejoin="round" />,
  // bell
  <g key="b"><path d="M14 38 Q18 30 18 22 Q18 10 28 10 Q38 10 38 22 Q38 30 42 38 Z" fill="#e8c35f" stroke="#a9812f" strokeWidth="2.5" strokeLinejoin="round" /><circle cx="28" cy="43" r="4" fill="#a9812f" /></g>,
  // candy cane
  <g key="c" fill="none" strokeLinecap="round"><path d="M18 48 V18 Q18 8 28 8 Q38 8 38 18" stroke="#f6f0e6" strokeWidth="9" /><path d="M18 48 V18 Q18 8 28 8 Q38 8 38 18" stroke="#c4474a" strokeWidth="9" strokeDasharray="5 7" /></g>,
  // mini tree
  <g key="r"><path d="M28 6 L44 28 H12 Z M28 20 L48 44 H8 Z" fill="#3f8a56" stroke="#1f4a2c" strokeWidth="2.5" strokeLinejoin="round" /><rect x="25" y="44" width="6" height="8" fill="#8b715b" /></g>,
  // gift
  <g key="g"><rect x="10" y="22" width="36" height="26" fill="#d4575e" stroke="#7a2e34" strokeWidth="2.5" /><rect x="25" y="22" width="6" height="26" fill="#f6ebdd" /><path d="M28 22 q-12 -16 -16 -4 q6 8 16 4 q10 4 16 -4 q-4 -12 -16 4" fill="#f6ebdd" stroke="#8b715b" strokeWidth="2" /></g>,
  // moon & sparkle
  <g key="m"><path d="M36 8 A20 20 0 1 0 48 36 A16 16 0 1 1 36 8 Z" fill="#f2cf6c" stroke="#a9812f" strokeWidth="2.5" strokeLinejoin="round" /></g>,
];

export function HangingCards({ people, slots, me, counts }: { people: Participant[]; slots: Array<[number, number]>; me: string; counts: Record<string, { total: number; available: number }> }) {
  return (
    <>
      {people.slice(0, slots.length).map((p, i) => {
        const [ax, ay] = anchorOf(slots[i]);
        const v = i % 9;
        const c = counts[p.id];
        const style = {
          left: `${(ax / TREE_W) * 100}%`,
          top: `${(ay / TREE_H) * 100}%`,
          ['--dur' as string]: `${4.4 + ((i * 7) % 5) * 0.55}s`,
          ['--delay' as string]: `${-((i * 13) % 7) * 0.7}s`,
          ['--amp' as string]: `${1.6 + (i % 3) * 0.5}deg`,
          ['--amp-neg' as string]: `${-(1.9 + ((i + 1) % 3) * 0.45)}deg`,
        } as CSSProperties;
        return (
          <Link
            key={p.id}
            href={`/wishlist/${p.id}`}
            className={`hang ${p.id === me ? 'is-me' : ''}`}
            style={style}
            aria-label={p.id === me ? `${p.name} (you): open your wishlist` : `Open ${p.name}'s wishlist`}
          >
            <span className="hang-string" aria-hidden="true" />
            <span className={`tag tv-${v}`}>
              <svg className="tag-deco" viewBox="0 0 56 56" aria-hidden="true">{ICONS[v]}</svg>
              <span className="tag-name">{p.name}</span>
              {c ? <span className="tag-meta">{c.total} {c.total === 1 ? 'wish' : 'wishes'}</span> : <span className="tag-meta">no wishes yet</span>}
            </span>
          </Link>
        );
      })}
    </>
  );
}

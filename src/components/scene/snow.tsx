import type { CSSProperties } from 'react';
import { rng } from './crayon';

export function Snow() {
  const r = rng(7);
  const flakes = Array.from({ length: 26 }, () => ({
    x: `${(r() * 100).toFixed(1)}%`,
    s: `${(3 + r() * 5).toFixed(1)}px`,
    d: `${(11 + r() * 12).toFixed(1)}s`,
    delay: `${(-r() * 20).toFixed(1)}s`,
    sway: `${((r() - 0.5) * 90).toFixed(0)}px`,
  }));
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f, i) => (
        <span key={i} className="flake" style={{ ['--x' as string]: f.x, ['--s' as string]: f.s, ['--d' as string]: f.d, ['--delay' as string]: f.delay, ['--sway' as string]: f.sway } as CSSProperties} />
      ))}
    </div>
  );
}

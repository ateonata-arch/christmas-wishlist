import { n1 } from './crayon';

/* Furniture & decorations for the living room. All use the shared crayon filter. */

export function WindowArt({ className = '', flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg className={`deco ${className}`} viewBox="0 0 240 400" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <g filter="url(#crayon)">
        <rect x="52" y="34" width="136" height="300" fill="#b9c8ea" stroke="#d9806a" strokeWidth="8" />
        <path d="M60 60 l20 -6 M96 100 l18 -8 M70 160 l24 -6 M130 210 l20 -6 M80 260 l22 -6 M140 120 l16 -8" stroke="#e8eefb" strokeWidth="5" strokeLinecap="round" />
        <path d="M120 34 V334 M52 166 H188" stroke="#d9806a" strokeWidth="8" />
        <path d="M52 296 q30 -26 68 -14 q38 -16 68 14 V334 H52 Z" fill="#fffaf0" stroke="#cfd9ee" strokeWidth="3" />
        <rect x="40" y="334" width="160" height="14" rx="3" fill="#e69c78" stroke="#c9694f" strokeWidth="4" />
        {/* curtains */}
        <path d="M8 18 Q52 28 56 40 Q64 200 40 318 Q28 350 6 340 Z" fill="#eaa65a" stroke="#c9833a" strokeWidth="5" />
        <path d="M232 18 Q188 28 184 40 Q176 200 200 318 Q212 350 234 340 Z" fill="#eaa65a" stroke="#c9833a" strokeWidth="5" />
        <path d="M20 40 Q30 190 18 320 M34 44 Q44 190 32 310 M200 44 Q190 190 202 310 M214 40 Q206 190 220 320" stroke="#c9833a" strokeWidth="3" fill="none" opacity=".7" />
        <rect x="0" y="12" width="240" height="12" rx="6" fill="#c9833a" opacity=".85" />
      </g>
    </svg>
  );
}

export function FireplaceArt({ className = '' }: { className?: string }) {
  const berries = [[96, 288], [128, 304], [160, 300], [240, 300], [272, 304], [304, 288], [200, 308]];
  return (
    <svg className={`deco ${className}`} viewBox="0 0 400 560" aria-hidden="true">
      <g filter="url(#crayon)">
        {/* wreath */}
        <g transform="translate(0 70)">
        <circle cx="200" cy="74" r="56" fill="none" stroke="#2f6a47" strokeWidth="24" />
        <circle cx="200" cy="74" r="56" fill="none" stroke="#5c9a6c" strokeWidth="9" strokeDasharray="6 9" />
        {[[160, 38], [244, 46], [150, 96], [250, 104], [200, 130], [200, 18]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" fill="#b75c58" stroke="#7a2e34" strokeWidth="2" />)}
        <path d="M200 20 q-18 -22 -34 -4 q16 14 34 4 q18 10 34 -4 q-16 -18 -34 4" fill="#c4565a" stroke="#7a2e34" strokeWidth="3" />
        </g>
        {/* candles */}
        <rect x="84" y="206" width="34" height="48" rx="3" fill="#c4566a" stroke="#7a2e34" strokeWidth="4" />
        <rect x="286" y="212" width="34" height="42" rx="3" fill="#6aa86f" stroke="#2f6a47" strokeWidth="4" />
        {/* mantel + garland */}
        <rect x="30" y="254" width="340" height="30" rx="4" fill="#e08a58" stroke="#a9552c" strokeWidth="5" />
        <path d="M18 262 Q110 330 200 292 Q290 330 382 262" fill="none" stroke="#2f6a47" strokeWidth="18" strokeLinecap="round" />
        <path d="M18 262 Q110 330 200 292 Q290 330 382 262" fill="none" stroke="#5c9a6c" strokeWidth="6" strokeLinecap="round" strokeDasharray="5 8" />
        {berries.map(([x, y], i) => <circle key={i} cx={x} cy={y + 8} r="5.5" fill="#b75c58" stroke="#7a2e34" strokeWidth="2" />)}
        {/* surround */}
        <rect x="46" y="284" width="64" height="236" fill="#e8895a" stroke="#a9552c" strokeWidth="5" />
        <rect x="290" y="284" width="64" height="236" fill="#e8895a" stroke="#a9552c" strokeWidth="5" />
        <path d="M62 290 V516 M78 290 V516 M94 290 V516 M306 290 V516 M322 290 V516 M338 290 V516" stroke="#c4683a" strokeWidth="4" opacity=".8" />
        <rect x="110" y="302" width="180" height="212" fill="#6d5b55" stroke="#3a2a20" strokeWidth="5" />
        <rect x="26" y="512" width="348" height="30" rx="4" fill="#d9764a" stroke="#a9552c" strokeWidth="5" />
        {[[56, '#b75c58'], [332, '#385b46']].map(([x, c]) => (
          <g key={String(x)} transform={`translate(${x} 280)`}>
            <path d="M4 4 H30 V44 Q32 62 44 68 Q50 78 40 82 Q18 86 8 72 Q0 58 4 44 Z" fill={String(c)} stroke="#5a2a2a" strokeWidth="3.5" />
            <rect x="1" y="2" width="33" height="12" rx="5" fill="#f6ebdd" stroke="#8b715b" strokeWidth="2.5" />
          </g>
        ))}
        {/* logs + grate */}
        <path d="M130 480 H270 M140 496 H262" stroke="#2c2321" strokeWidth="9" strokeLinecap="round" />
        <rect x="140" y="456" width="120" height="22" rx="10" fill="#8b5a3a" stroke="#4a2c22" strokeWidth="4" />
      </g>
      <g>
        <path className="flame" d="M200 460 C150 440 156 390 188 350 C190 380 206 380 214 350 C250 390 258 440 200 460 Z" fill="#f08a2e" stroke="#c8501a" strokeWidth="3" />
        <path className="flame f2" d="M200 458 C172 446 176 416 198 392 C202 414 216 414 220 396 C238 420 236 448 200 458 Z" fill="#ffc94a" />
      </g>
      <g className="bulb" style={{ color: '#ffb74d', ['--tw' as string]: '3s' }}>
        <ellipse cx="200" cy="420" rx="120" ry="90" fill="url(#halo)" opacity=".35" />
      </g>
      <g>
        <ellipse className="flame" cx="101" cy="196" rx="6" ry="11" fill="#ffc94a" stroke="#e08a2e" strokeWidth="2" />
        <ellipse className="flame f2" cx="303" cy="202" rx="6" ry="11" fill="#ffc94a" stroke="#e08a2e" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function ArmchairArt({ className = '' }: { className?: string }) {
  return (
    <svg className={`deco ${className}`} viewBox="0 0 260 250" aria-hidden="true">
      <g filter="url(#crayon)">
        <path d="M54 90 Q54 30 130 28 Q206 30 206 90 V170 H54 Z" fill="#eda64f" stroke="#b9722a" strokeWidth="6" />
        <path d="M24 120 Q16 100 40 96 Q62 100 64 130 V196 H26 Z" fill="#eda64f" stroke="#b9722a" strokeWidth="6" />
        <path d="M236 120 Q244 100 220 96 Q198 100 196 130 V196 H234 Z" fill="#eda64f" stroke="#b9722a" strokeWidth="6" />
        <path d="M44 164 H216 Q226 196 214 206 H46 Q34 196 44 164 Z" fill="#f4b865" stroke="#b9722a" strokeWidth="6" />
        <path d="M60 220 l-4 24 M200 220 l4 24" stroke="#8a5a2a" strokeWidth="10" strokeLinecap="round" />
        <path d="M84 74 l40 -14 l34 40 l-40 14 Z" fill="#c4566a" stroke="#7a2e34" strokeWidth="4" transform="rotate(-6 120 90)" />
        <path d="M96 60 l20 40 M120 54 l22 40" stroke="#e48a8a" strokeWidth="3" opacity=".7" />
        <path d="M64 60 v90 M196 60 v90 M110 40 v110" stroke="#c98235" strokeWidth="3" opacity=".6" />
      </g>
    </svg>
  );
}

/** A swag of pine with twinkling bulbs strung across the top of the room. */
export function GarlandArt({ className = '' }: { className?: string }) {
  const segs = 4;
  const W = 1600;
  const colors = ['#ffd36e', '#ff9d8a', '#fff3cf', '#ffb85c'];
  const bulbs: Array<{ x: number; y: number; c: string; d: number }> = [];
  let d = `M-10 16`;
  for (let s = 0; s < segs; s++) {
    const x0 = (W / segs) * s, x1 = (W / segs) * (s + 1), cx = (x0 + x1) / 2;
    d += ` Q${cx} 104 ${x1} 16`;
    for (let k = 1; k <= 5; k++) {
      const t = k / 6;
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
      const y = (1 - t) * (1 - t) * 16 + 2 * (1 - t) * t * 104 + t * t * 16;
      bulbs.push({ x, y: y + 8, c: colors[(s + k) % 4], d: ((s * 5 + k) % 7) * 0.45 });
    }
  }
  return (
    <svg className={`deco ${className}`} viewBox={`0 0 ${W} 120`} aria-hidden="true" preserveAspectRatio="none">
      <g filter="url(#crayon)">
        <path d={d} fill="none" stroke="#2f6a47" strokeWidth="14" strokeLinecap="round" />
        <path d={d} fill="none" stroke="#5c9a6c" strokeWidth="5" strokeLinecap="round" strokeDasharray="4 8" />
      </g>
      {bulbs.map((b, i) => (
        <g key={i} className="bulb" style={{ color: b.c, ['--td' as string]: `${b.d}s` }}>
          <circle cx={n1(b.x)} cy={n1(b.y)} r="16" fill="url(#halo)" opacity=".55" />
          <circle cx={n1(b.x)} cy={n1(b.y)} r="5" fill={b.c} stroke="#6a4b2a" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  );
}

export function StockingArt({ className = '', color = '#b75c58' }: { className?: string; color?: string }) {
  return (
    <svg className={`deco ${className}`} viewBox="0 0 80 120" aria-hidden="true">
      <g filter="url(#crayon)">
        <path d="M22 8 H58 V60 Q60 84 74 92 Q82 104 68 110 Q40 116 26 98 Q16 82 22 60 Z" fill={color} stroke="#5a2a2a" strokeWidth="4" />
        <rect x="18" y="6" width="44" height="16" rx="6" fill="#f6ebdd" stroke="#8b715b" strokeWidth="3" />
      </g>
    </svg>
  );
}

import { n1, rng } from './crayon';

/* The tree is drawn in an 800 x 1000 space. Everything else (cards, lights) shares that space. */
export const TREE_W = 800;
export const TREE_H = 1000;

type Tier = { ay: number; by: number; w: number };
const TIERS: Tier[] = [
  { ay: 88, by: 300, w: 135 },
  { ay: 190, by: 475, w: 205 },
  { ay: 330, by: 650, w: 275 },
  { ay: 470, by: 835, w: 350 },
];

/** Where each hanging card sits: [centreX, centreY] of the paper card in tree space. */
export const CARD_SLOTS: Array<[number, number]> = [
  [400, 245],
  [292, 380], [510, 392],
  [205, 535], [410, 560], [600, 540],
  [170, 715], [385, 745], [625, 720],
];
/** Layout for any number of people: more people -> more rows, spaced to fit the tree's width at each height. */
export const MAX_ON_TREE = 13;
const ROW_SETS: Record<number, number[]> = { 10: [1, 2, 2, 3, 2], 11: [1, 2, 2, 3, 3], 12: [1, 2, 3, 3, 3], 13: [1, 3, 3, 3, 3] };
const ROW_YS = [230, 352, 478, 610, 748];
const halfWidthAt = (y: number) => Math.max(0, ...TIERS.map((t) => (y >= t.ay ? t.w * Math.min(1, (y - t.ay) / (t.by - t.ay)) : 0)));
export function layoutSlots(n: number): Array<[number, number]> {
  if (n <= CARD_SLOTS.length) return CARD_SLOTS.slice(0, Math.max(0, n));
  const rows = ROW_SETS[Math.min(n, MAX_ON_TREE)];
  const out: Array<[number, number]> = [];
  rows.forEach((k, r) => {
    const y = ROW_YS[r];
    const spacing = Math.min(205, (2 * halfWidthAt(y) + 130) / k);
    for (let i = 0; i < k; i++) out.push([400 + (i - (k - 1) / 2) * spacing, y + (i % 2 ? 10 : -8)]);
  });
  return out;
}
export const CARD_HALF_H = 44;
export const STRING_LEN = 32;
export const anchorOf = ([x, y]: [number, number]): [number, number] => [x, y - CARD_HALF_H - STRING_LEN];

function tierPath(t: Tier, r: () => number) {
  const L = 400 - t.w, R = 400 + t.w;
  const bumps = Math.round(t.w / 38) + 2;
  const step = (R - L) / bumps;
  const midY = t.ay + (t.by - t.ay) * 0.45;
  let d = `M400 ${t.ay} Q${n1(400 - t.w * 0.5)} ${n1(midY)} ${n1(L)} ${t.by}`;
  for (let i = 0; i < bumps; i++) {
    const x1 = L + step * (i + 1);
    const cx = L + step * (i + 0.5);
    const dip = 16 + r() * 12;
    const y1 = i === bumps - 1 ? t.by : t.by - r() * 7;
    d += ` Q${n1(cx)} ${n1(t.by + dip)} ${n1(x1)} ${n1(y1)}`;
  }
  d += ` Q${n1(400 + t.w * 0.5)} ${n1(midY)} 400 ${t.ay} Z`;
  return d;
}

const bez = (p0: number[], p1: number[], p2: number[], t: number) => [
  (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
  (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
];
const garland = (t: Tier) => ({ p0: [400 - t.w * 0.8, t.by - 58], p1: [400, t.by + 46], p2: [400 + t.w * 0.8, t.by - 58] });

const GREENS = ['#5c8a6b', '#254334', '#7fa586', '#315543'];
const BALLS = ['#b75c58', '#d8b66d', '#f6ebdd', '#8e4148', '#e0a15a'];
const BULBS = ['#ffd36e', '#ff9d8a', '#fff3cf', '#ffb85c'];

const PRESENTS = [
  { x: 92, y: 888, w: 100, h: 76, c: '#b75c58', r: '#f6ebdd' },
  { x: 205, y: 912, w: 72, h: 54, c: '#d8b66d', r: '#8e4148' },
  { x: 322, y: 922, w: 62, h: 46, c: '#385b46', r: '#d8b66d' },
  { x: 440, y: 905, w: 84, h: 62, c: '#8e4148', r: '#d8b66d' },
  { x: 552, y: 878, w: 104, h: 88, c: '#f6ebdd', r: '#b75c58' },
  { x: 664, y: 920, w: 66, h: 46, c: '#9db7d5', r: '#fff9ef' },
];

export function TreeArt({ slots }: { slots: Array<[number, number]> }) {
  const r = rng(11);
  const star = Array.from({ length: 10 }, (_, i) => {
    const ang = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? 46 : 20;
    return `${n1(400 + Math.cos(ang) * rad)},${n1(66 + Math.sin(ang) * rad)}`;
  }).join(' ');

  return (
    <svg className="tree-art" viewBox={`0 0 ${TREE_W} ${TREE_H}`} aria-hidden="true" preserveAspectRatio="xMidYMax meet">
      {/* warm glow behind the tree */}
      <ellipse cx="400" cy="480" rx="400" ry="470" fill="#ffd98a" opacity=".28" />
      <g filter="url(#crayon)">
        {/* rug under tree */}
        <ellipse cx="400" cy="925" rx="372" ry="46" fill="#f6ebdd" stroke="#b75c58" strokeWidth="6" />
        <ellipse cx="400" cy="925" rx="320" ry="30" fill="none" stroke="#b75c58" strokeWidth="4" strokeDasharray="14 10" opacity=".8" />
        {/* trunk */}
        <path d="M368 815 L372 910 Q400 922 428 910 L432 815 Z" fill="#8b715b" stroke="#5c4636" strokeWidth="4" />
        <path d="M385 830 l2 70 M402 826 l1 80 M418 832 l-1 70" stroke="#5c4636" strokeWidth="3" fill="none" opacity=".7" />
      </g>
      {TIERS.map((t, i) => {
        const path = tierPath(t, rng(100 + i));
        const strokes = Array.from({ length: 46 }, (_, k) => {
          const rr = rng(500 + i * 77 + k);
          const y = t.ay + 14 + rr() * (t.by - t.ay - 14);
          const hw = (t.w * (y - t.ay)) / (t.by - t.ay);
          const x = 400 + (rr() * 2 - 1) * hw * 0.92;
          return <path key={k} d={`M${n1(x)} ${n1(y)} l${n1(8 + rr() * 6)} ${n1(-20 - rr() * 10)}`} stroke={GREENS[k % 4]} strokeWidth="3.4" strokeLinecap="round" opacity=".75" />;
        });
        return (
          <g key={i} filter="url(#crayon)">
            <clipPath id={`tier-${i}`}><path d={path} /></clipPath>
            <path d={path} fill="#385b46" />
            <g clipPath={`url(#tier-${i})`}>{strokes}<path d={path} fill="none" stroke="#1f3a2c" strokeWidth="10" opacity=".35" /></g>
            <path d={path} fill="none" stroke="#1f3a2c" strokeWidth="4.5" strokeLinejoin="round" />
          </g>
        );
      })}

      {/* garlands */}
      <g filter="url(#crayon)">
        {TIERS.map((t, i) => {
          const g = garland(t);
          return <path key={i} d={`M${n1(g.p0[0])} ${n1(g.p0[1])} Q${n1(g.p1[0])} ${n1(g.p1[1])} ${n1(g.p2[0])} ${n1(g.p2[1])}`} fill="none" stroke="#f1dfae" strokeWidth="7" strokeLinecap="round" strokeDasharray="2 13" />;
        })}
      </g>

      {/* baubles */}
      <g filter="url(#crayon)">
        {TIERS.flatMap((t, i) => {
          const rr = rng(900 + i);
          const count = 5 + i;
          return Array.from({ length: count }, (_, k) => {
            const y = t.ay + (t.by - t.ay) * (0.38 + rr() * 0.5);
            const hw = (t.w * (y - t.ay)) / (t.by - t.ay);
            const x = 400 + (rr() * 2 - 1) * hw * 0.78;
            const rad = 11 + rr() * 5;
            const c = BALLS[(i * 3 + k) % BALLS.length];
            return (
              <g key={`${i}-${k}`}>
                <line x1={n1(x)} y1={n1(y - rad - 7)} x2={n1(x)} y2={n1(y - rad)} stroke="#d8b66d" strokeWidth="2.5" />
                <circle cx={n1(x)} cy={n1(y)} r={n1(rad)} fill={c} stroke="#4a2c22" strokeWidth="2.6" />
                <path d={`M${n1(x - rad * 0.5)} ${n1(y - rad * 0.1)} q${n1(rad * 0.1)} ${n1(-rad * 0.5)} ${n1(rad * 0.55)} ${n1(-rad * 0.5)}`} stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".75" />
              </g>
            );
          });
        })}
      </g>

      {/* star */}
      <g filter="url(#crayon)">
        <polygon points={star} fill="#e8c35f" stroke="#a9812f" strokeWidth="5" strokeLinejoin="round" />
        <polygon points={star} fill="none" stroke="#fff3c4" strokeWidth="2" strokeLinejoin="round" transform="translate(400 66) scale(.6) translate(-400 -66)" opacity=".8" />
      </g>

      {/* presents */}
      <g filter="url(#crayon)">
        {PRESENTS.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="4" fill={p.c} stroke="#4a2c22" strokeWidth="4" />
            <rect x={p.x + p.w / 2 - 7} y={p.y} width="14" height={p.h} fill={p.r} stroke="#4a2c22" strokeWidth="2.5" />
            <rect x={p.x} y={p.y + p.h / 2 - 7} width={p.w} height="14" fill={p.r} stroke="#4a2c22" strokeWidth="2.5" />
            <path d={`M${p.x + p.w / 2} ${p.y} q-22 -26 -30 -6 q10 14 30 6 q20 8 30 -6 q-8 -20 -30 6`} fill={p.r} stroke="#4a2c22" strokeWidth="3" strokeLinejoin="round" />
          </g>
        ))}
      </g>

      {/* twigs where the cards hang */}
      <g filter="url(#wobble)">
        {slots.map((s, i) => {
          const [ax, ay] = anchorOf(s);
          return (
            <g key={i} stroke="#1f3a2c" strokeWidth="5" fill="none" strokeLinecap="round">
              <path d={`M${ax - 34} ${ay + 10} Q${ax - 12} ${ay - 8} ${ax} ${ay}`} />
              <path d={`M${ax + 34} ${ay + 10} Q${ax + 12} ${ay - 8} ${ax} ${ay}`} />
              <path d={`M${ax - 18} ${ay + 2} l-6 12 M${ax + 18} ${ay + 2} l6 12 M${ax - 4} ${ay - 2} l-2 -9 M${ax + 4} ${ay - 2} l2 -9`} stroke="#5c8a6b" strokeWidth="4" />
              <circle cx={ax - 16} cy={ay + 12} r="4.5" fill="#b75c58" stroke="none" />
              <circle cx={ax + 15} cy={ay + 11} r="4.5" fill="#d8b66d" stroke="none" />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** Twinkling fairy lights. Separate, un-filtered layer so only cheap opacity animation runs. */
export function TreeLights() {
  const bulbs: Array<{ x: number; y: number; c: string; d: number; s: number }> = [];
  TIERS.forEach((t, i) => {
    const g = garland(t);
    for (let k = 0; k < 7; k++) {
      const [x, y] = bez(g.p0, g.p1, g.p2, 0.06 + (k * 0.88) / 6);
      bulbs.push({ x, y: y + 2, c: BULBS[(i + k) % BULBS.length], d: ((i * 7 + k) % 9) * 0.37, s: 2.2 + ((i + k) % 4) * 0.5 });
    }
  });
  return (
    <svg className="tree-lights" viewBox={`0 0 ${TREE_W} ${TREE_H}`} aria-hidden="true" preserveAspectRatio="xMidYMax meet">
      {bulbs.map((b, i) => (
        <g key={i} className="bulb" style={{ color: b.c, ['--td' as string]: `${b.d}s`, ['--tw' as string]: `${b.s}s` }}>
          <circle cx={n1(b.x)} cy={n1(b.y)} r="17" fill="url(#halo)" opacity=".55" />
          <circle cx={n1(b.x)} cy={n1(b.y)} r="5.5" fill={b.c} stroke="#6a4b2a" strokeWidth="1.6" />
        </g>
      ))}
      <g className="bulb" style={{ color: '#ffe38a', ['--tw' as string]: '3.4s' }}>
        <circle cx="400" cy="66" r="62" fill="url(#halo)" opacity=".5" />
      </g>
    </svg>
  );
}

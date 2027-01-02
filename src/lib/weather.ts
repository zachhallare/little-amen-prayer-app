/** The weather in front of a background: how rain, its clouds, a far-off storm and the rainbow are drawn. Their colors are in global.css. */
import { cloud } from './backgrounds';
import type { Area } from './butterfly';
import { seeded } from './garden';
import type { Rain } from './streak';

const n = (v: number) => Math.round(v * 10) / 10;

/** Falling rain is the same again after this many pixels. */
export const RAIN_STEP = 320;
/** `gap`: pixels of sky for each drop. `slant`: how far the wind carries a drop sideways, as a part of how far it falls. */
const DROPS: Record<Rain, { slant: number; layers: { gap: number; long: number; size: number }[] }> = {
  light: { slant: 0.05, layers: [{ gap: 3400, long: 13, size: 1.1 }, { gap: 6600, long: 20, size: 1.5 }] },
  heavy: { slant: 0.13, layers: [{ gap: 1700, long: 19, size: 1.2 }, { gap: 3200, long: 31, size: 1.8 }] },
  storm: { slant: 0.24, layers: [{ gap: 1150, long: 24, size: 1.3 }, { gap: 2200, long: 40, size: 2 }] },
};
/** `lean`: how far a layer drifts to the left while it falls by one step. */
export interface Drops { width: number; height: number; lean: number; size: number; d: string }
/** Two layers of drops, each as short lines in one drawing, so rain costs a phone no more than snow does. */
export function dropsOf(w: number, ground: number, rain: Rain): Drops[] {
  const { slant, layers } = DROPS[rain], lean = n(RAIN_STEP * slant), rows = Math.ceil(ground / RAIN_STEP) + 1;
  const width = Math.ceil(w + lean), height = Math.ceil(ground) + RAIN_STEP;
  return layers.map(({ gap, long, size }, i) => {
    // Every row is the one above it, moved to the left by `lean`, so the first has to be long enough for all of them.
    const rand = seeded(`${i ? 'near' : 'far'} rain`), wide = width + lean * rows, count = Math.max(8, Math.round((wide * RAIN_STEP) / gap));
    const drops = Array.from({ length: count }, (_, k) => ({ x: n(((k + rand()) / count) * wide), y: n(rand() * RAIN_STEP), long: n(long * (0.75 + rand() * 0.25)) }));
    const d = Array.from({ length: rows }, (_, row) => drops.map((p) => ({ ...p, x: n(p.x - row * lean) })).filter((p) => p.x > -lean && p.x < width + lean)
      .map((p) => `M${p.x} ${n(p.y + row * RAIN_STEP)}l${n(-p.long * slant)} ${p.long}`).join('')).join('');
    return { width, height, lean, size, d };
  });
}

/** How low the clouds hang, as a part of the sky: the row behind, and the one in front of it. */
const LOW: Record<Rain, [far: number, near: number]> = { light: [0.12, 0.055], heavy: [0.2, 0.11], storm: [0.27, 0.16] };
/** Two rows of clouds across the top of the sky, with the same flat undersides as the clouds of a sunny day. */
export function bankOf(w: number, ground: number, rain: Rain): { base: number; d: string }[] {
  return LOW[rain].map((low, row) => {
    const rand = seeded(`${row ? 'near' : 'far'} rain clouds`), base = n(ground * low), count = Math.max(2, Math.round(w / (ground * 0.42)));
    const lowest = Math.floor(rand() * count), part = w / count;
    const slabs = Array.from({ length: count }, (_, i) => {
      const from = n((i - 0.25 + rand() * 0.4) * part), to = n(from + part * (1.05 + rand() * 0.5)), y = i === lowest ? base : n(base * (0.62 + rand() * 0.34)), turn = n(Math.min(y * 0.42, part * 0.2, 16));
      return `M${from} -9H${to}V${n(y - turn)}A${turn} ${turn} 0 0 1 ${n(to - turn)} ${y}H${n(from + turn)}A${turn} ${turn} 0 0 1 ${from} ${n(y - turn)}Z`;
    });
    return { base, d: `M-9 -9H${n(w + 9)}V${n(base * 0.5)}H-9Z${slabs.join('')}` };
  });
}

/** The middle of the bolt and how thick it is, from its cloud (0) down to the hills (1). */
const BOLT = [[0.01, 0, 1], [-0.035, 0.3, 0.9], [0.014, 0.33, 0.8], [-0.03, 0.64, 0.65], [0.012, 0.67, 0.5], [-0.014, 1, 0.1]] as const;
const BRANCH = [[0.01, 0.34, 0.5], [0.05, 0.5, 0.4], [0.036, 0.52, 0.35], [0.072, 0.7, 0.1]] as const;
/** A storm far away, low over the hills: a glow in faint flat steps, the cloud it comes from, and one small bolt. Its cloud stays below the words. */
export function stormOf(w: number, ground: number, words: Area[] = []): { glow: string[]; cloud: string; bolt: string } {
  const unit = Math.min(w, ground), long = Math.min(w * 0.31, ground * 0.46), x = w - Math.max(w * 0.14, long * 0.56);
  const under = Math.max(0, ...words.filter((a) => a.top < ground && a.right > x - long * 0.5 - 6).map((a) => a.bottom));
  const top = Math.min(ground * 0.72, Math.max(ground * 0.42, under + long * 0.26)), foot = ground * 0.965, middle = top + (foot - top) * 0.45;
  const line = (points: readonly (readonly [number, number, number])[]) => {
    const side = (to: 1 | -1) => points.map(([at, down, thick]) => `${n(x + at * unit + to * thick * unit * 0.007)} ${n(top + down * (foot - top))}`);
    return `M${side(1).join('L')}L${side(-1).reverse().join('L')}Z`;
  };
  return {
    glow: [1, 0.8, 0.62, 0.46, 0.31, 0.18].map((part) => { const rx = n(long * 1.15 * part), ry = n(long * 0.8 * part); return `M${n(x - rx)} ${n(middle)}A${rx} ${ry} 0 0 1 ${n(x + rx)} ${n(middle)}A${rx} ${ry} 0 0 1 ${n(x - rx)} ${n(middle)}Z`; }),
    cloud: cloud(x - long * 0.5, top + unit * 0.012, long),
    bolt: line(BOLT) + line(BRANCH),
  };
}

/** The colors of the rainbow from the outside in, from the flowers and the watering can. */
export const BOW = ['#d9584c', '#ee8a2a', '#f5d454', '#7fb277', '#5a8fd8', '#8f63cf'];
/** `r`: the middle of its outermost color. */
export interface Bow { x: number; y: number; r: number; band: number }
/** One foot stands on the hills at the left, and it rises as high as the words above it allow. */
export function bowOf(w: number, ground: number, words: Area[] = []): Bow {
  const under = Math.max(ground * 0.06, ...words.filter((a) => a.top < ground).map((a) => a.bottom + 10));
  const outside = Math.min(w * 0.86, Math.max(30, ground - under)), band = n(Math.max(2, Math.min(10, outside * 0.026)));
  return { x: n(w * 0.06 + outside), y: n(ground), r: n(outside - band / 2), band };
}

/** One color over another, as a browser paints it. `part` is how much of the second one there is, from 0 to 1. */
export function mixed(one: string, two: string, part: number): string {
  return `#${[1, 3, 5].map((i) => { const [a, b] = [one, two].map((c) => parseInt(c.slice(i, i + 2), 16)) as [number, number]; return Math.round(a + (b - a) * part).toString(16).padStart(2, '0'); }).join('')}`;
}

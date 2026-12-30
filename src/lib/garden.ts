/** Draws the garden. Everything here is plain geometry, so the app and the static pages share it. */
import type { FeelingId } from './content';

export type FlowerKind = 'chamomile' | 'marigold' | 'poppy' | 'lily' | 'forgetmenot' | 'violet' | 'rose';
export const FLOWER_OF: Record<FeelingId, FlowerKind> = {
  anxious: 'chamomile', grateful: 'marigold', tired: 'poppy', sad: 'lily', lonely: 'forgetmenot', sorry: 'violet',
};

export const FLOWER_NAME: Record<FeelingId, string> = {
  anxious: 'A daisy', grateful: 'A marigold', tired: 'A poppy', sad: 'A lily of the valley', lonely: 'A forget-me-not', sorry: 'A violet',
};

/** a and b are the petal colours, c the centre, l a fine line, g the green parts. */
export interface Shape { d: string; c: 'a' | 'b' | 'c' | 'l' | 'g' }
type Pt = [number, number];
const TAU = Math.PI * 2;
const n = (v: number) => Math.round(v * 10) / 10;

export function seeded(text: string): () => number {
  let s = 7;
  for (const ch of text) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function closed(p: Pt[]): string {
  const mid = (a: Pt, b: Pt) => `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`;
  return `M${mid(p[p.length - 1]!, p[0]!)}${p.map((q, i) => `Q${n(q[0])} ${n(q[1])} ${mid(q, p[(i + 1) % p.length]!)}`).join('')}Z`;
}

/** An egg-shaped petal that starts at the centre and points along `angle`. `ruffle` crinkles the outer edge. */
function petal(angle: number, from: number, to: number, width: number, ruffle = 0, phase = 0): string {
  const pts: Pt[] = [];
  for (let k = 0; k < 28; k++) {
    const t = (k / 28) * TAU;
    const out = (1 - Math.cos(t)) / 2;
    const r = from + (to - from) * out * (1 + ruffle * out * Math.sin(k * 1.9 + phase));
    const w = Math.sin(t) * width * (0.55 + 0.45 * out);
    pts.push([Math.cos(angle) * r - Math.sin(angle) * w, Math.sin(angle) * r + Math.cos(angle) * w]);
  }
  return closed(pts);
}
const disc = (x: number, y: number, r: number, wobble = 0): string =>
  closed(Array.from({ length: 16 }, (_, k): Pt => { const t = (k / 16) * TAU, q = r * (1 + wobble * Math.sin(k * 2.4)); return [x + Math.cos(t) * q, y + Math.sin(t) * q]; }));
const ray = (a: number, from: number, to: number, bend = 0) =>
  `M${n(Math.cos(a) * from)} ${n(Math.sin(a) * from)}Q${n(Math.cos(a + bend) * (from + to) / 2)} ${n(Math.sin(a + bend) * (from + to) / 2)} ${n(Math.cos(a) * to)} ${n(Math.sin(a) * to)}`;
const ring = (count: number, turn: number, make: (angle: number, i: number) => Shape[]) =>
  Array.from({ length: count }, (_, i) => make(turn + (i / count) * TAU, i)).flat();

function draw(kind: FlowerKind): Shape[] {
  switch (kind) {
    case 'chamomile': return [
      ...ring(13, 0.1, (a, i) => [{ d: petal(a, 8, 47 + (i % 3) * 2, 8.5), c: i % 2 ? 'b' : 'a' }]),
      ...ring(13, 0.1, (a) => [{ d: ray(a, 20, 36, 0.05), c: 'l' }]),
      { d: disc(0, 0, 15, 0.05), c: 'c' },
    ];
    case 'marigold': return [
      ...ring(12, 0, (a, i) => [{ d: petal(a, 10, 48, 14, 0.07, i), c: 'b' }]),
      ...ring(10, 0.3, (a, i) => [{ d: petal(a, 6, 37, 12, 0.08, i), c: 'a' }, { d: ray(a, 20, 32, 0.1), c: 'l' }]),
      ...ring(8, 0.1, (a, i) => [{ d: petal(a, 2, 24, 9, 0.08, i), c: 'b' }]),
      ...ring(6, 0.5, (a, i) => [{ d: petal(a, 0, 14, 6, 0.08, i), c: 'a' }]),
    ];
    case 'poppy': return [
      ...ring(2, -Math.PI / 2, (a, i) => [{ d: petal(a, -8, 47, 40, 0.06, i), c: 'b' }]),
      ...ring(2, 0.12, (a, i) => [{ d: petal(a, -8, 49, 35, 0.06, i + 2), c: 'a' }]),
      ...ring(12, 0.15, (a, i) => [{ d: ray(a, 20, 32 + (i % 3) * 4, i % 2 ? 0.12 : -0.12), c: 'l' }]),
      { d: disc(0, 0, 12, 0.06), c: 'c' },
      ...ring(12, 0, (a) => [{ d: disc(Math.cos(a) * 17, Math.sin(a) * 17, 2.2), c: 'c' }]),
    ];
    case 'forgetmenot': return ([[-17, 12, 0.6, 0.3], [20, 15, 0.56, 0.8], [2, -13, 0.72, 0]] as const).flatMap(([x, y, s, turn]) => [
      ...ring(5, turn - Math.PI / 2, (a, i): Shape[] => [{ d: disc(x + Math.cos(a) * 23 * s, y + Math.sin(a) * 23 * s, 17 * s, 0.03), c: i % 2 ? 'b' : 'a' }]),
      { d: disc(x, y, 8 * s), c: 'c' } as Shape,
    ]);
    case 'violet': return [
      ...[-2.15, -0.99].map((a): Shape => ({ d: petal(a, 0, 46, 19, 0.03), c: 'b' })),
      ...[2.95, 0.19].map((a): Shape => ({ d: petal(a, 0, 42, 16, 0.03), c: 'a' })),
      { d: petal(Math.PI / 2, 0, 48, 24, 0.04), c: 'a' },
      ...[-0.34, 0, 0.34].map((o): Shape => ({ d: ray(Math.PI / 2 + o, 10, 30), c: 'l' })),
      { d: disc(0, 4, 6), c: 'c' },
    ];
    case 'lily': {
      const bells: [number, number, number][] = [[-30, -20, 0.8], [-10, -26, 0.95], [12, -20, 1], [31, -4, 0.95], [40, 18, 0.72]];
      return [
        { d: 'M-46 -26C-20 -48 34 -46 46 18', c: 'g' },
        ...bells.flatMap(([x, y, s]): Shape[] => [
          { d: `M${x} ${y - 10}V${y}`, c: 'g' },
          { d: `M${x} ${y - 2}C${n(x - 12 * s)} ${y - 1} ${n(x - 12 * s)} ${n(y + 14 * s)} ${n(x - 14 * s)} ${n(y + 23 * s)}Q${n(x - 9 * s)} ${n(y + 19 * s)} ${n(x - 5 * s)} ${n(y + 25 * s)}Q${x} ${n(y + 19 * s)} ${n(x + 5 * s)} ${n(y + 25 * s)}Q${n(x + 9 * s)} ${n(y + 19 * s)} ${n(x + 14 * s)} ${n(y + 23 * s)}C${n(x + 12 * s)} ${n(y + 14 * s)} ${n(x + 12 * s)} ${y - 1} ${x} ${y - 2}Z`, c: 'a' },
          { d: `M${n(x - 4 * s)} ${n(y + 6 * s)}Q${n(x - 7 * s)} ${n(y + 12 * s)} ${n(x - 7 * s)} ${n(y + 17 * s)}`, c: 'l' },
        ]),
      ];
    }
    case 'rose': return [
      ...ring(5, 0.3, (a, i) => [{ d: petal(a, 0, 48, 27, 0.04, i), c: 'b' }]),
      ...ring(5, 0.95, (a, i) => [{ d: petal(a, 0, 36, 21, 0.04, i), c: 'a' }, { d: petal(a, 0, 33, 19, 0.04, i), c: 'l' }]),
      { d: disc(0, 0, 19, 0.05), c: 'b' },
      { d: 'M-15 3C-15 -15 13 -17 15 -1C16 13 -8 15 -9 2C-9 -8 8 -9 8 0C8 6 -3 7 -3 1', c: 'l' },
    ];
  }
}
const cache = new Map<FlowerKind, Shape[]>();
export function flower(kind: FlowerKind): Shape[] {
  if (!cache.has(kind)) cache.set(kind, draw(kind));
  return cache.get(kind)!;
}

export const LEAF = 'M0 0C20 -30 68 -28 100 0C70 20 24 24 0 0Z';
export const LEAF_VEIN = 'M4 0Q50 -6 88 -1';
export const BUD = 'M0 22C-15 20 -17 -2 0 -26C17 -2 15 20 0 22Z';
export const SEPAL = 'M0 24C-17 22 -19 4 -13 -8Q-7 6 0 -4Q7 6 13 -8C19 4 17 22 0 24Z';

/** Which prayer opens a plant: your line, one of the three Hail Marys, or the Glory Be. */
export type Role = 'line' | 0 | 1 | 2 | 'glory';
export interface Leaf { x: number; y: number; angle: number; size: number; at: number }
export interface Plant { role: Role; stem: string; x: number; y: number; r: number; turn: number; leaves: Leaf[] }
/** Where a plant is fixed and where its flower sits, for the breeze. */
export const swayOf = (p: Plant) => `${p.stem.slice(1, p.stem.indexOf('C'))} ${p.x} ${p.y}`;
export interface Box { x: number; y: number; w: number; h: number }

// Where each flower sits inside the box, as fractions, with its size.
const SPOTS: { role: Role; x: number; y: number; r: number }[] = [
  { role: 'glory', x: 0.07, y: 0.74, r: 0.09 },
  { role: 'glory', x: 0.95, y: 0.72, r: 0.1 },
  { role: 'glory', x: 0.56, y: 0.05, r: 0.085 },
  { role: 0, x: 0.17, y: 0.36, r: 0.155 },
  { role: 1, x: 0.84, y: 0.2, r: 0.165 },
  { role: 2, x: 0.74, y: 0.62, r: 0.14 },
  { role: 'line', x: 0.45, y: 0.36, r: 0.235 },
];

function growPlant(rand: () => number, role: Role, root: Pt, x: number, y: number, r: number, unit: number): Plant {
  const rise = root[1] - y, sway = (rand() - 0.5) * unit * 0.3;
  const p: [Pt, Pt, Pt, Pt] = [root, [root[0] + sway, root[1] - rise * 0.4], [x - sway * 0.6, y + rise * 0.45], [x, y]];
  const at = (t: number): Pt => { const u = 1 - t; return [0, 1].map((i) => u ** 3 * p[0][i]! + 3 * u * u * t * p[1][i]! + 3 * u * t * t * p[2][i]! + t ** 3 * p[3][i]!) as Pt; };
  const count = 2 + Math.floor(rand() * 2);
  let side = rand() < 0.5 ? -1 : 1;
  const leaves = Array.from({ length: count }, (_, i): Leaf => {
    const t = 0.2 + (i / count) * 0.6 + rand() * 0.08, a = at(t), b = at(t + 0.02);
    side = -side;
    return { x: n(a[0]), y: n(a[1]), at: t, size: Math.round(unit * (0.13 + rand() * 0.08) * 10) / 1000, angle: Math.round((Math.atan2(b[1] - a[1], b[0] - a[0]) + side * (0.7 + rand() * 0.4)) * 57.3) };
  });
  return { role, stem: `M${n(root[0])} ${n(root[1])}C${p.slice(1).map((q) => `${n(q[0])} ${n(q[1])}`).join(' ')}`, x: n(x), y: n(y), r: n(r), turn: Math.round((rand() - 0.5) * 40), leaves };
}

/** One day's bouquet. `roots` are the points the stems grow from, left to right. */
export function plantGarden(seed: string, box: Box, roots: Pt[]): Plant[] {
  const rand = seeded(seed);
  const unit = Math.min(box.w, box.h * 1.15);
  return SPOTS.map((s) => {
    const x = box.x + s.x * box.w + (rand() - 0.5) * box.w * 0.05;
    const y = box.y + s.y * box.h + (rand() - 0.5) * box.h * 0.06;
    const near = [...roots].sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x));
    return growPlant(rand, s.role, near[Math.floor(rand() * Math.min(3, near.length))]!, x, y, s.r * unit, unit);
  });
}

/** The garden of days holds this many plants. After that, each new day replants the oldest spot. */
export const MEADOW_SIZE = 28;
export interface Plot { w: number; ground: number; topLeft: number; topRight: number }

/**
 * The plant for one day of a streak. Its spot depends only on its place in the streak,
 * so older flowers stay put as the garden fills in around them.
 */
export function plantDay(date: string, index: number, total: number, plot: Plot): Plant & { root: number } {
  const slot = index % MEADOW_SIZE, rand = seeded(date);
  const across = (0.5 + slot * 0.618034) % 1;
  const x = plot.w * (0.09 + across * 0.82);
  const tall = [0.86, 0.6, 0.36][slot % 3]! + rand() * 0.14;
  const room = plot.ground - (plot.topLeft + (plot.topRight - plot.topLeft) * across);
  const unit = Math.min(plot.w * 0.42, (plot.ground - plot.topRight) * 0.8);
  const root = x + (rand() - 0.5) * unit * 0.2;
  const r = unit * (0.13 + rand() * 0.04) * (1 + 0.7 / Math.sqrt(total));
  return { ...growPlant(rand, 'line', [root, plot.ground], x, plot.ground - room * tall, r, unit * 0.8), root };
}

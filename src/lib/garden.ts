/** Draws the garden. Everything here is plain geometry, so the app and the static pages share it. */
import type { FeelingId } from './content';

export type FlowerKind = 'chamomile' | 'marigold' | 'poppy' | 'iris' | 'forgetmenot' | 'violet' | 'daffodil' | 'tulip' | 'thistle' | 'rose';
export const FLOWER_OF: Record<FeelingId, FlowerKind> = {
  anxious: 'chamomile', grateful: 'marigold', tired: 'poppy', sad: 'iris', lonely: 'forgetmenot', sorry: 'violet',
  joyful: 'daffodil', peaceful: 'tulip', angry: 'thistle',
};

export const FLOWER_NAME: Record<FeelingId, string> = {
  anxious: 'A daisy', grateful: 'A marigold', tired: 'A poppy', sad: 'An iris', lonely: 'A forget-me-not', sorry: 'A violet',
  joyful: 'A daffodil', peaceful: 'A tulip', angry: 'A thistle',
};
/** The same flowers, when there are more of them. */
export const FLOWERS: Record<FeelingId, string> = {
  anxious: 'daisies', grateful: 'marigolds', tired: 'poppies', sad: 'irises', lonely: 'forget-me-nots', sorry: 'violets',
  joyful: 'daffodils', peaceful: 'tulips', angry: 'thistles',
};

/** a and b are the petal colours, c the centre, l a fine line. */
export interface Shape { d: string; c: 'a' | 'b' | 'c' | 'l' }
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

/** Which way round a shape is drawn. Two that overlap and go opposite ways would leave a hole if they were one path. */
const turns = (d: string) => { const v = d.match(/-?[\d.]+/g)!.map(Number); let area = 0; for (let i = 0; i < v.length; i += 2) area += v[i]! * v[(i + 3) % v.length]! - v[(i + 2) % v.length]! * v[i + 1]!; return area > 0; };
/** Neighbours in one colour become one path, because a phone has to draw every path again when a flower moves. */
const joined = (shapes: Shape[]) => shapes.reduce<Shape[]>((all, s) => {
  const last = all.at(-1);
  if (last?.c === s.c && (s.c === 'l' || turns(last.d) === turns(s.d))) last.d += s.d; else all.push({ ...s });
  return all;
}, []);

function draw(kind: FlowerKind): Shape[] {
  switch (kind) {
    case 'chamomile': return [
      ...(['a', 'b'] as const).flatMap((c, odd) => ring(13, 0.1, (a, i) => (i % 2 === odd ? [{ d: petal(a, 8, 47 + (i % 3) * 2, 8.5), c }] : []))),
      ...ring(13, 0.1, (a) => [{ d: ray(a, 20, 36, 0.05), c: 'l' }]),
      { d: disc(0, 0, 15, 0.05), c: 'c' },
    ];
    case 'marigold': return [
      ...ring(12, 0, (a, i) => [{ d: petal(a, 10, 48, 14, 0.07, i), c: 'b' }]),
      ...ring(10, 0.3, (a, i) => [{ d: petal(a, 6, 37, 12, 0.08, i), c: 'a' }]),
      ...ring(10, 0.3, (a) => [{ d: ray(a, 20, 32, 0.1), c: 'l' }]),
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
    case 'iris': return [
      // Three petals stand up, and three hang down
      { d: 'M0 10C-20 0 -25 -32 0 -52C25 -32 20 0 0 10Z', c: 'b' },
      { d: 'M0 8C-26 6 -40 -14 -31 -41C-13 -38 2 -18 0 8Z', c: 'a' },
      { d: 'M0 8C26 6 40 -14 31 -41C13 -38 -2 -18 0 8Z', c: 'a' },
      { d: 'M-8 -6Q-19 -16 -23 -29', c: 'l' }, { d: 'M8 -6Q19 -16 23 -29', c: 'l' },
      ...[-1, 1].flatMap((s): Shape[] => [
        { d: `M0 -1C${s * 16} -9 ${s * 38} -6 ${s * 48} 10C${s * 55} 24 ${s * 49} 40 ${s * 37} 45C${s * 26} 38 ${s * 21} 18 0 12Z`, c: 'b' },
        { d: `M${s * 8} 2Q${s * 27} -2 ${s * 36} 18Q${s * 24} 9 ${s * 8} 8Z`, c: 'c' },
      ]),
      { d: 'M0 0C-17 5 -23 28 -13 43Q0 56 13 43C23 28 17 5 0 0Z', c: 'a' },
      ...[-1, 1].map((s): Shape => ({ d: `M${s * 6} 27Q${s * 9} 35 ${s * 6} 42`, c: 'l' })),
      { d: petal(Math.PI / 2, 3, 29, 4.5), c: 'c' },
    ];
    case 'daffodil': return [
      ...[0, Math.PI / 3].flatMap((turn, layer) => [
        ...ring(3, turn - Math.PI / 2, (a, i) => [{ d: petal(a, 0, 51, 17, 0.03, i), c: layer ? 'a' : 'b' }]),
        ...ring(3, turn - Math.PI / 2, (a) => [{ d: ray(a, 24, 42, 0.04), c: 'l' }]),
      ]),
      { d: disc(0, 0, 21, 0.09), c: 'c' },
      ...ring(10, 0.2, (a) => [{ d: ray(a, 12, 18), c: 'l' }]),
      { d: disc(0, 0, 10, 0.04), c: 'l' },
      ...ring(3, 0.5, (a) => [{ d: disc(Math.cos(a) * 4, Math.sin(a) * 4, 2.4), c: 'a' }]),
    ];
    case 'tulip': return [
      { d: 'M-22 10C-28 -16 -20 -36 -11 -50C4 -38 10 -14 4 10Z', c: 'c' },
      { d: 'M22 10C28 -16 20 -36 11 -50C-4 -38 -10 -14 -4 10Z', c: 'c' },
      { d: 'M2 48C-32 48 -44 20 -39 -8C-37 -22 -35 -31 -34 -40C-14 -30 4 0 2 48Z', c: 'b' },
      { d: 'M-2 48C32 48 44 20 39 -8C37 -22 35 -31 34 -40C14 -30 -4 0 -2 48Z', c: 'b' },
      { d: 'M0 49C-24 45 -29 14 -17 -10C-12 -21 -5 -29 0 -36C5 -29 12 -21 17 -10C29 14 24 45 0 49Z', c: 'a' },
      { d: 'M0 38C-1 18 -1 0 0 -18', c: 'l' }, { d: 'M-10 34C-15 18 -12 4 -7 -6', c: 'l' }, { d: 'M10 34C15 18 12 4 7 -6', c: 'l' },
    ];
    case 'thistle': return [
      ...[-1.15, -0.77, -0.38, 0, 0.38, 0.77, 1.15].map((o): Shape => ({ d: petal(o - Math.PI / 2, -6, 50 - Math.abs(o) * 5, 6), c: 'b' })),
      ...[-0.96, -0.58, -0.19, 0.19, 0.58, 0.96].map((o): Shape => ({ d: petal(o - Math.PI / 2, -6, 44 - Math.abs(o) * 5, 5), c: 'a' })),
      // The green cup, with a prickle at each side of every row
      ...[-1, 1].flatMap((s) => [[4, 19], [16, 23], [28, 19]].map(([y, w]): Shape => ({ d: `M${s * (w! - 9)} ${y! - 4}L${s * (w! + 7)} ${y! - 7}L${s * (w! - 7)} ${y! + 8}Z`, c: 'c' }))),
      { d: 'M-15 -3C-27 14 -22 42 0 47C22 42 27 14 15 -3C6 3 -6 3 -15 -3Z', c: 'c' },
      { d: 'M-19 12Q-9 22 0 12Q9 22 19 12', c: 'l' }, { d: 'M-20 25Q-10 35 0 25Q10 35 20 25', c: 'l' },
    ];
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
  if (!cache.has(kind)) cache.set(kind, joined(draw(kind)));
  return cache.get(kind)!;
}

export const LEAF = 'M0 0C20 -30 68 -28 100 0C70 20 24 24 0 0Z';
export const LEAF_VEIN = 'M4 0Q50 -6 88 -1';
export const BUD = 'M0 22C-15 20 -17 -2 0 -26C17 -2 15 20 0 22Z';
export const SEPAL = 'M0 24C-17 22 -19 4 -13 -8Q-7 6 0 -4Q7 6 13 -8C19 4 17 22 0 24Z';

/** Which prayer opens a plant: 'line', the day's big flower, opens with the Our Father, 0 to 2 with the Hail Marys, and 'glory' with Amen. See order.ts. */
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

/** A few blades that sway together, fixed at their root like any other plant. */
export interface Tuft { d: string; sway: string; row: 'back' | 'front' }

/** Short grass from `from` to `to`, standing on `ground`. The lawn below it hides the ends of the stems. */
export function growGrass(seed: string, from: number, to: number, ground: number, tall: number): Tuft[] {
  const rand = seeded(`grass ${seed}`), gap = tall * 1.3;
  return (['back', 'front'] as const).flatMap((row, r) => Array.from({ length: Math.ceil((to - from) / gap) + 1 }, (_, i): Tuft => {
    const x = from + (i + r / 2 + (rand() - 0.5) * 0.25) * gap, high = tall * (r ? 0.72 : 1);
    const d = Array.from({ length: 6 }, (_, k) => {
      const root = x + (k - 2.5) * gap * 0.175, w = tall * 0.085, up = high * (0.55 + rand() * 0.45), lean = (k - 2.5) * tall * 0.08 + (rand() - 0.5) * tall * 0.3;
      return `M${n(root - w)} ${n(ground + 4)}Q${n(root - w + lean * 0.15)} ${n(ground - up * 0.55)} ${n(root + lean)} ${n(ground - up)}Q${n(root + w + lean * 0.3)} ${n(ground - up * 0.45)} ${n(root + w)} ${n(ground + 4)}Z`;
    }).join('');
    return { d, row, sway: `${n(x)} ${n(ground)} ${n(x)} ${n(ground - high)}` };
  }));
}
/** Grass stays short on any screen. */
export const grassHeight = (height: number) => Math.max(10, Math.min(24, height * 0.05));

/** Where the month's flowers may stand. */
export interface Plot {
  w: number;
  ground: number;
  /** As high as a flower may reach. */
  top: number;
  /** Where the words above them end, as they really came out. Any flower can pass under the words, so all of them stay below. */
  words?: number | undefined;
  /** Every flower in sight at once, however many there are. They are smaller instead of the garden being wider. */
  whole?: boolean;
}
export type DayPlant = Plant & { root: number };
/** The month's garden, with the 1st at the left. A wide one is a loop, `length` pixels around, and comes to rest `rest` pixels along. */
export interface Bed { plants: DayPlant[]; wide: boolean; length: number; rest: number; /** How far a leaning plant reaches from where it stands. */ reach: number }

/** Heights go down in steps of this part of the room, around and around, so tall always stands next to short but never in two plain rows. */
const STEP = 0.44, BEGIN = 0.25;
const GAP = 8, APART = 37 / 29, TALLEST = 8;
const LEAN_SIN = Math.sin(Math.PI / 18);

/** One plant for each day, in the order given. The first flowers are large. Once about 11 stand side by side, the garden grows wider instead. */
export function plantMonth(days: string[], plot: Plot): Bed {
  const { w, ground, words } = plot, top = Math.max(plot.top, words ? words + GAP : 0), room = ground - top, count = days.length;
  const full = Math.min(w * 0.0745, room * 0.21, 48), largest = Math.min(full * 1.35, room * 0.3);
  const fit = Math.round(w / (full * APART)), many = count > fit, wide = many && !plot.whole;
  const size = wide ? full : many ? Math.min(full, (w * 1.1) / (count + 1.5)) : full + Math.max(0, largest - full) * (1 - Math.max(0, count - 1) / (fit - 1));
  const edge = size * (wide ? 1.3 : 1.15), gap = wide ? size * APART : Math.min((w - edge * 2) / Math.max(1, count - 1), size * 2.6);
  const from = wide ? edge : (w - gap * (count - 1)) / 2;
  const high = Math.max(top, ground - size * TALLEST) + size, low = Math.max(high, ground - Math.max(size * 1.15, 14));
  // Petals may touch a neighbour, but never hide it. All have the same room, so a new flower changes no older one.
  const most = Math.hypot(gap, (low - high) * STEP) * 0.6, reach = size * 1.1 + (ground - high) * LEAN_SIN;
  const plants = days.map((day, i) => {
    const rand = seeded(day), x = from + i * gap, y = high + (low - high) * ((BEGIN + i * STEP) % 1), r = Math.min(size * (0.92 + rand() * 0.08), most), root = x + (rand() - 0.5) * size;
    return { ...growPlant(rand, 'line', [root, ground], x, y, r, Math.max(70, size * 4)), root };
  });
  // Between the newest flower and the 1st is room enough that only one of them is in sight at the end, and that none shows on both sides.
  const length = wide ? gap * (count - 1) + Math.max(size * 2.6, w + reach * 2 - gap * (count - 1)) : w;
  return { plants, wide, length, rest: wide ? from + gap * (count - 1) - (w - edge) : 0, reach };
}

/** Grass for a garden that moves: the same stretch again and again, so it can go around without a seam. */
export function loopGrass(seed: string, w: number, ground: number, tall: number): { tufts: Tuft[]; period: number } {
  const gap = tall * 1.3, count = Math.ceil(w / gap / 2), period = count * gap;
  return { period, tufts: Array.from({ length: Math.ceil((w + gap) / period) + 1 }, (_, i) => growGrass(seed, i * period - gap, i * period - gap + (count - 1.5) * gap, ground, tall)).flat() };
}

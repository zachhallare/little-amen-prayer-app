/** The backgrounds behind the garden: which one shows, and how each is drawn. Their colours are in global.css. */
import type { Area } from './butterfly';
import { dayNumber, shiftDay, toDay } from './dates';
import { db, type JournalDB } from './db';
import { seeded } from './garden';

export const BACKGROUNDS = [
  { id: 'dawn', name: 'Dawn' },
  { id: 'sunny', name: 'Sunny' },
  { id: 'dusk', name: 'Dusk' },
  { id: 'snow', name: 'Snow' },
  { id: 'night', name: 'Starry night' },
  { id: 'lights', name: 'Northern lights' },
] as const;
export type Background = (typeof BACKGROUNDS)[number]['id'];
/** What someone can choose. Time of day goes by the clock, and is what everyone begins with. */
export const CHOICES = [{ id: 'time', name: 'Time of day' }, ...BACKGROUNDS] as const;
export type Choice = (typeof CHOICES)[number]['id'];

/** The hours at which the time of day changes. */
const DAWN = 5, SUNNY = 9, DUSK = 17, NIGHT = 20;

/** One night in each seven, never the same weekday for long. Everyone sees them on the same night. */
export function hasLights(night: string): boolean {
  const count = dayNumber(night);
  return count % 7 === Math.floor(seeded(`lights ${Math.floor(count / 7)}`)() * 7);
}
/** From December 24 to January 6. */
const isChristmas = (day: string) => day.slice(5) >= '12-24' || day.slice(5) <= '01-06';

export function byClock(now: Date): Background {
  const hour = now.getHours(), today = toDay(now);
  if (hour >= DAWN && hour < SUNNY) return 'dawn';
  if (hour >= SUNNY && hour < DUSK) return isChristmas(today) ? 'snow' : 'sunny';
  if (hour >= DUSK && hour < NIGHT) return 'dusk';
  // After midnight it is still the night that began the day before.
  return hasLights(hour < DAWN ? shiftDay(today, -1) : today) ? 'lights' : 'night';
}
export const shown = (choice: Choice, now: Date): Background => (choice === 'time' ? byClock(now) : choice);

/** Remembered on this device only, under the name it had when backgrounds were garden scenes. It never goes into the pages or the copy in Google Drive. */
const CHOSEN = 'scene';
/** Dawn, Dusk and Starry night were scenes too, so those choices stay. Everything else becomes the time of day. */
export async function chosenBackground(d: JournalDB = db): Promise<Choice> {
  const kept = await d.settings.get(CHOSEN);
  return CHOICES.find((c) => c.id === kept?.value)?.id ?? 'time';
}
export const chooseBackground = async (id: Choice, d: JournalDB = db): Promise<void> => { await d.settings.put({ key: CHOSEN, value: id }); };

const n = (v: number) => Math.round(v * 10) / 10;

/** Where each colour of the sky starts, from the top (0) to the ground (1). The first one fills everything behind them. */
const BANDS = [0.26, 0.5, 0.7, 0.865, 0.915];
/** A sky in flat, painted colours with a slow wave between them, and two rows of hills in front. */
export function paintSky(w: number, ground: number): { bands: string[]; hills: string[] } {
  const wave = (y: number, tall: number, turn: number) =>
    `M0 ${n(y + tall * turn)}C${n(w * 0.28)} ${n(y - tall)} ${n(w * 0.62)} ${n(y + tall * 1.1)} ${n(w)} ${n(y - tall * turn)}V${n(ground + 6)}H0Z`;
  return {
    bands: BANDS.map((at, i) => wave(ground * at, ground * (i < 3 ? 0.035 : 0.012), i % 2 ? -0.7 : 0.7)),
    hills: [wave(ground * 0.945, ground * 0.03, -0.8), wave(ground * 0.975, ground * 0.018, 0.9)],
  };
}

/** `group` is which of the three sets it glimmers with. */
export interface Star { x: number; y: number; r: number; group: 0 | 1 | 2 }
/** Stars, closer together along one slanting path across the sky. None stands behind a word. */
export function starsOf(w: number, ground: number, words: Area[] = []): Star[] {
  const rand = seeded('stars'), size = Math.min(1, Math.max(0.45, ground / 320)), stars: Star[] = [];
  const count = Math.max(14, Math.min(150, Math.round((w * ground) / 2300)));
  for (let i = 0; i < count; i++) {
    const x = rand() * w, loose = rand() < 0.55, path = 0.62 - (x / w) * 0.5;
    const y = ground * (loose ? 0.03 + rand() * 0.82 : Math.min(0.85, Math.max(0.03, path + (rand() + rand() - 1) * 0.17)));
    const r = (i % 11 === 0 ? 1.9 : 0.6 + rand() * 0.8) * size;
    if (words.every((a) => x < a.left - 8 || x > a.right + 8 || y < a.top - 8 || y > a.bottom + 8)) stars.push({ x: n(x), y: n(y), r: n(r), group: (i % 3) as 0 | 1 | 2 });
  }
  return stars;
}

/** One long cloud with round tops and a flat underside at `base`. */
export function cloud(x: number, base: number, l: number): string {
  const h = l * 0.24, bar = h * 0.2, hump = (cx: number, rx: number, ry: number) => `M${n(cx - rx)} ${n(base - bar)}A${n(rx)} ${n(ry)} 0 0 1 ${n(cx + rx)} ${n(base - bar)}Z`;
  return `M${n(x + bar)} ${n(base - bar * 2)}H${n(x + l - bar)}A${n(bar)} ${n(bar)} 0 0 1 ${n(x + l - bar)} ${n(base)}H${n(x + bar)}A${n(bar)} ${n(bar)} 0 0 1 ${n(x + bar)} ${n(base - bar * 2)}Z`
    + hump(x + l * 0.3, l * 0.17, h * 0.5) + hump(x + l * 0.53, l * 0.2, h * 0.8) + hump(x + l * 0.76, l * 0.14, h * 0.42);
}

/** One row of clouds, `height` high from `top`. It is the same again after `period` pixels, so it can drift forever by moving one drawing. */
export interface CloudRow { kind: 'high' | 'low'; top: number; height: number; width: number; period: number; d: string }
/** Letters of 24 pixels or more are easy to read in front of a high cloud. Where only the height of a line is known, this is how tall it is then. */
const isLarge = (a: Area) => (a.letters === undefined ? a.bottom - a.top >= 27.5 : a.letters >= 24);
/** Long clouds with a flat underside. The high row is smaller and further away, and never behind small words. The low row is lighter, and never behind any. */
export function cloudsOf(w: number, ground: number, words: Area[] = []): CloudRow[] {
  const size = Math.min(1.7, Math.max(0.2, Math.min(ground / 340, w / 300)));
  const inSky = words.filter((a) => a.top < ground), small = inSky.filter((a) => !isLarge(a));
  const above = Math.min(...small.map((a) => a.top)) - 4, under = Math.max(0, ...inSky.map((a) => a.bottom + 4));
  return ([{ kind: 'high', at: 0.07, to: Math.min(ground * 0.33, above), long: 92 }, { kind: 'low', at: Math.max(0.4, under / ground), to: ground * Math.max(0.7, Math.min(0.8, under / ground + 0.2)), long: 150 }] as const).flatMap(({ kind, at, to, long }) => {
    const rand = seeded(`${kind} clouds`), wide = long * size, high = wide * 0.3, height = to - ground * at;
    if (height < high) return [];
    const count = Math.max(2, Math.round((w * 1.15) / (wide * 2.1))), period = Math.ceil(Math.max(w, count * wide * 1.9)), width = w + period;
    const clouds = Array.from({ length: count }, (_, i) => ({ x: ((i + 0.1 + rand() * 0.45) / count) * period, base: high + rand() * Math.max(0, height - high), l: wide * (0.75 + rand() * 0.5) }));
    const d = clouds.flatMap((c) => [-1, 0, 1, 2].map((k) => c.x + k * period).filter((x) => x < width && x + c.l > 0).map((x) => cloud(x, c.base, c.l))).join('');
    return [{ kind, top: n(ground * at), height: n(height), width, period, d }];
  });
}

/** Falling snow is the same again after this many pixels. */
export const SNOW_STEP = 320;
export interface Flakes { step: number; height: number; size: number; d: string }
/** Two layers of flakes, as dots on one line each. */
export function flakesOf(w: number, ground: number): Flakes[] {
  return [{ name: 'far snow', gap: 2100, size: 2 }, { name: 'near snow', gap: 4300, size: 3.5 }].map(({ name, gap, size }) => {
    const rand = seeded(name), count = Math.max(6, Math.round((w * SNOW_STEP) / gap)), rows = Math.ceil(ground / SNOW_STEP) + 1;
    const dots = Array.from({ length: count }, (_, i) => ({ x: n(((i + rand()) / count) * w), y: n(rand() * SNOW_STEP) }));
    return { step: SNOW_STEP, height: Math.ceil(ground) + SNOW_STEP, size, d: Array.from({ length: rows }, (_, row) => dots.map((p) => `M${p.x} ${n(p.y + row * SNOW_STEP)}h0`).join('')).join('') };
  });
}

/** One curtain of light: flat steps, each lower and brighter than the one before, and the edge it hangs from. */
export interface Veil { folds: string[]; rim: string }
/** Two curtains across the sky. Each is a little wider than the sky, so it can sway. */
export function auroraOf(w: number, ground: number): Veil[] {
  return [{ at: 0.3, tall: 0.2, bend: 0.06, turn: 0.5 }, { at: 0.6, tall: 0.36, bend: 0.11, turn: 3.6 }].map(({ at, tall, bend, turn }) => {
    const points = Array.from({ length: 49 }, (_, i) => i / 48), x = (t: number) => n(w * (t * 1.16 - 0.08));
    const edge = (t: number) => ground * (at + bend * Math.sin(t * 5 + turn) + bend * 0.35 * Math.sin(t * 11 + turn * 2));
    // Long folds with small ones in them, like cloth.
    const fold = (t: number, k: number) => 0.72 + 0.28 * Math.sin(t * 6.5 + turn * 1.7 + k * 0.5) + 0.1 * Math.sin(t * 31 + k * 1.3);
    const line = (y: (t: number) => number, back = false) => (back ? points.slice().reverse() : points).map((t) => `${x(t)} ${n(y(t))}`).join('L');
    return {
      folds: [1, 0.7, 0.44, 0.2].map((part, k) => `M${line((t) => edge(t) - ground * tall * part * fold(t, k))}L${line(edge, true)}Z`),
      rim: `M${line(edge)}`,
    };
  });
}

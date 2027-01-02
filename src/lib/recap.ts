/** Looks back over a whole month: its garden grows again, and then its flowers gather into bunches by feeling. Worked out from the pages already on this device, and never sent. */
import { feelingLabel, type FeelingId } from './content';
import { monthOf, shiftMonth } from './dates';
import { db, type JournalDB } from './db';
import { FLOWER_NAME, FLOWERS } from './garden';

/** With fewer pages than this, there is too little to look back on. */
export const ENOUGH = 3;

/** The month that plays when the app opens: the one before this, once. `seen` is the last month that played here. */
export function playsOn(today: string, finished: Iterable<string>, seen: unknown): string | undefined {
  const month = shiftMonth(monthOf(today), -1);
  if (typeof seen === 'string' && seen >= month) return undefined;
  let pages = 0;
  for (const day of finished) if (monthOf(day) === month) pages++;
  return pages >= ENOUGH ? month : undefined;
}

/** Remembered on this device only, like the background. */
const PLAYED = 'summary';
/** The month to play now, if there is one. It counts as played from here on, so it never comes twice by itself. */
export async function lookBack(today: string, finished: Iterable<string>, d: JournalDB = db): Promise<string | undefined> {
  const month = playsOn(today, finished, (await d.settings.get(PLAYED))?.value);
  if (month) await d.settings.put({ key: PLAYED, value: month });
  return month;
}

/** The days of one feeling, oldest first. */
export interface Bunch { feeling: FeelingId; days: string[] }
/** One bunch for each feeling of the month, in the order the feelings first came. Never by how many there are, because none of them wins. */
export function bunchesOf(days: readonly string[], feelings: ReadonlyMap<string, FeelingId | null>): Bunch[] {
  const bunches = new Map<FeelingId, string[]>();
  for (const day of [...days].sort()) {
    const feeling = feelings.get(day);
    if (feeling) bunches.set(feeling, [...(bunches.get(feeling) ?? []), day]);
  }
  return [...bunches].map(([feeling, of]) => ({ feeling, days: of }));
}

/** "9 tulips" and "for peaceful days", or "1 daisy" and "for an anxious day". */
export function bunchWords({ feeling, days }: Bunch): [flowers: string, kind: string] {
  const like = feelingLabel(feeling).toLowerCase();
  return days.length === 1
    ? [`1 ${FLOWER_NAME[feeling].replace(/^An? /, '')}`, `for ${/^[aeiou]/.test(like) ? 'an' : 'a'} ${like} day`]
    : [`${days.length} ${FLOWERS[feeling]}`, `for ${like} days`];
}

/** When everything happens, in milliseconds from the start. */
export interface Pace {
  /** The first flower begins to grow, and each one after it waits this much longer. */
  grow: number; step: number;
  /** The first bunch begins to gather, and each one after it waits this much longer. */
  gather: number; beat: number;
  /** Everything has come to rest. */
  end: number;
}
/** How long one flower takes to open and how long it flies, in milliseconds. They match `.recap` in the styles. */
export const OPENS = 1500, FLIES = 1100;
/** The flowers of one bunch leave one after another, within this time. */
export const LEAVES = 420;
/** About 15 seconds for a full month, and less for a small one, so nobody waits for flowers that are not there. */
export function paceOf(flowers: number, bunches: number): Pace {
  const grow = 500, step = Math.min(850, 6800 / Math.max(1, flowers)), beat = Math.min(650, 3500 / Math.max(1, bunches));
  const gather = grow + step * (flowers - 1) + OPENS + 900;
  return { grow, step, gather, beat, end: gather + beat * (bunches - 1) + LEAVES + FLIES + 500 };
}

/** Where the flowers of a bunch sit, measured in flowers: 1 is from the middle of one to its edge. The middle of the bunch is at 0. */
export interface Posy { heads: { x: number; y: number }[]; /** How far it reaches from the middle to each side, and up. */ wide: number; high: number; /** Where its stems are tied, and where they end. */ tie: number; foot: number }
const TURN = Math.PI * (3 - Math.sqrt(5));
export function posyOf(count: number): Posy {
  const ring = (many: number, far: number, from: number) => Array.from({ length: many }, (_, i) => { const a = from + (i / many) * Math.PI * 2; return { x: Math.sin(a) * far, y: -Math.cos(a) * far }; });
  const middle = { x: 0, y: 0 };
  const heads = count <= 1 ? [middle]
    : count === 2 ? [{ x: -0.86, y: 0.16 }, { x: 0.86, y: -0.16 }]
    : count === 3 ? ring(3, 1, 0)
    : count === 4 ? [{ x: 0, y: -1.3 }, { x: -1.16, y: -0.05 }, { x: 1.16, y: -0.05 }, { x: 0, y: 1.05 }]
    : count <= 7 ? [...ring(count - 1, 1.66, count === 5 ? Math.PI / 4 : 0), middle]
    // Like the seeds of a sunflower, so any number of them makes a round bunch.
    : Array.from({ length: count }, (_, i) => { const far = 0.96 * Math.sqrt(i + 0.5); return { x: Math.cos(i * TURN) * far, y: Math.sin(i * TURN) * far }; });
  const wide = Math.max(...heads.map((h) => Math.abs(h.x))) + 1, low = Math.max(...heads.map((h) => h.y)), high = 1 - Math.min(...heads.map((h) => h.y));
  const tie = low + 1.15 + wide * 0.34;
  return { heads, wide, high, tie, foot: tie + 0.75 + wide * 0.16 };
}

/** Works out the garden from the days that were finished. Nothing extra is stored, so it can never disagree with the journal. */
import { dayNumber, monthName, monthOf, shiftDay, toDay } from './dates';

export interface GardenState {
  /** Each month has a garden of its own. */
  month: string;
  /** The finished days of that month, oldest first. Each is one flower, in a row or not, and a missed day takes none away. */
  days: string[];
  /** Days in a row up to today, or up to yesterday while today is unwritten. It goes on from one month into the next. */
  row: number;
}

export function gardenOn(today: string, finished: Iterable<string>, month = monthOf(today)): GardenState {
  const done = new Set(finished);
  let row = 0;
  for (let d = done.has(today) ? today : shiftDay(today, -1); done.has(d); d = shiftDay(d, -1)) row++;
  return { month, days: [...done].filter((d) => monthOf(d) === month && d <= today).sort(), row };
}

/** Only yesterday was missed, so one page joins the days on both sides of it. */
export function canFillIn(today: string, finished: Iterable<string>): boolean {
  const done = new Set(finished);
  return !done.has(shiftDay(today, -1)) && done.has(shiftDay(today, -2));
}

/** "18 flowers this January. 5 days in a row." A row of one is no row, so it is never named. */
export function gardenLine({ month, days, row }: GardenState, today: string): string {
  const now = month === monthOf(today), name = monthName(month), count = days.length;
  const flowers = count ? `${count} ${count === 1 ? 'flower' : 'flowers'} ${now ? 'this' : 'in'} ${name}.` : `A fresh garden for ${name}.`;
  return row > 1 ? `${flowers} ${row} days in a row.` : flowers;
}

/** Said with the line about the garden for as long as it rains. */
export const RAIN_WORDS = 'It rained while you were away. Rain helps a garden grow.';
export type Rain = 'light' | 'heavy' | 'storm';
/** How many days in a row without a page bring each kind of rain, the heaviest first. */
const RAINS: readonly (readonly [missed: number, rain: Rain])[] = [[7, 'storm'], [3, 'heavy'], [1, 'light']];

/** The rain over the opening page. Today is never a missed day, and nothing was missed before the first finished page. */
export function rainOn(today: string, finished: Iterable<string>): Rain | undefined {
  let last = '';
  for (const d of finished) if (d <= today && d > last) last = d;
  const missed = last ? dayNumber(today) - dayNumber(last) - 1 : 0;
  return RAINS.find(([days]) => missed >= days)?.[1];
}

/**
 * Whether a page finished today ended the rain. Yesterday's page counts as well when it was only filled in today, so
 * filling it in, before or after today's own, leaves the day as it is.
 */
export function rainedOn(today: string, finished: Iterable<{ entry_date: string; created_at: number }>): boolean {
  const yesterday = shiftDay(today, -1), before: string[] = [];
  let prayed = false;
  for (const { entry_date: day, created_at } of finished) {
    if (day === today || (day === yesterday && toDay(new Date(created_at)) >= today)) prayed = true;
    else if (day < today) before.push(day);
  }
  return prayed && rainOn(today, before) !== undefined;
}

/** Days of prayer that each bring one more visitor: a butterfly, then a bee, and so on. */
const STEPS = [2, 4, 7, 14, 21, 30];
/** How many butterflies and bees live in the garden. A missed day sends one away, and the count goes back to the step below. */
export function visitorsOn(today: string, finished: Iterable<string>): number {
  const days = [...finished].filter((d) => d <= today).sort().map(dayNumber), now = dayNumber(today);
  let count = 0;
  const visitors = () => STEPS.filter((s) => count >= s).length;
  const miss = (missed: number) => { if (missed > 0) count = STEPS[visitors() - missed - 1] ?? 0; };
  days.forEach((day, i) => { if (i) miss(day - days[i - 1]! - 1); count++; });
  if (days.length) miss(now - days.at(-1)! - 1);
  return visitors();
}

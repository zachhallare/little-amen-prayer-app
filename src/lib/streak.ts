/** Works out the garden from the days that were finished. Nothing extra is stored, so it can never disagree with the journal. */
import { monthName, monthOf, shiftDay } from './dates';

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

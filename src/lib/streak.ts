/** Works out the garden from the days that were finished. Nothing extra is stored, so it can never disagree with the journal. */
import { shiftDay } from './dates';

export interface GardenState {
  /** `new`: nothing planted yet. `alive`: kept up to today or yesterday. `dry`: a day was missed. */
  health: 'new' | 'alive' | 'dry';
  /** The days in a row, oldest first. For a dry garden, the days before it was missed. */
  days: string[];
  /** Only yesterday was missed, so filling it in brings a dry garden back. */
  canRevive: boolean;
}

export function gardenOn(today: string, finished: Iterable<string>): GardenState {
  const done = new Set([...finished].filter((d) => d <= today));
  const yesterday = shiftDay(today, -1);
  const run = (end: string) => {
    const days: string[] = [];
    for (let d = end; done.has(d); d = shiftDay(d, -1)) days.unshift(d);
    return days;
  };
  // Today still counts as open until midnight, so an unwritten today never breaks anything.
  const days = run(done.has(today) ? today : yesterday);
  if (days.length) return { health: 'alive', days, canRevive: false };
  const last = [...done].sort().at(-1);
  if (!last) return { health: 'new', days: [], canRevive: false };
  return { health: 'dry', days: run(last), canRevive: last === shiftDay(yesterday, -1) };
}

export const inARow = (n: number) => (n === 1 ? '1 day in your garden' : `${n} days in a row`);

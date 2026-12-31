/** Finds a line to look back on after Amen. Worked out from the pages already on this device, and never stored or sent. */
import { daysIn, monthOf, shiftDay, shiftMonth } from './dates';

/** The same date some months earlier, or nothing when that month is too short to have it. */
function monthsBack(day: string, n: number): string | undefined {
  return daysIn(shiftMonth(monthOf(day), -n))[Number(day.slice(8)) - 1];
}

/** This day last year, else a month ago, else a week ago: the first one with a finished page. */
export function pastDay(today: string, finished: { has: (day: string) => boolean }): { day: string; when: string } | undefined {
  for (const [day, when] of [[monthsBack(today, 12), 'This day last year'], [monthsBack(today, 1), 'A month ago today'], [shiftDay(today, -7), 'A week ago today']] as const) {
    if (day && finished.has(day)) return { day, when };
  }
  return undefined;
}

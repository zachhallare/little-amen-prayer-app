/** Looks back over the last seven days on a Sunday. Worked out from the pages already on this device, and never stored or sent. */
import { fromDay, shiftDay } from './dates';

export type WeekRow =
  | { kind: 'page'; day: string }
  /** Today or yesterday, which can still be written. */
  | { kind: 'open'; day: string }
  /** Days next to each other without a page, told as one. */
  | { kind: 'quiet'; days: string[] };

/** The seven days that end today, oldest first. */
export const weekDays = (today: string) => [6, 5, 4, 3, 2, 1, 0].map((back) => shiftDay(today, -back));

/** Only on a Sunday, and only when there is an earlier day this week to look back on. */
export function hasWeek(today: string, finished: { has: (day: string) => boolean }): boolean {
  return fromDay(today).getDay() === 0 && weekDays(today).some((d) => d !== today && finished.has(d));
}

export function weekRows(today: string, finished: ReadonlySet<string>): WeekRow[] {
  let first = today;
  for (const d of finished) if (d < first) first = d;
  const rows: WeekRow[] = [];
  for (const day of weekDays(today)) {
    if (day < first) continue; // Nobody was quiet before they began.
    const before = rows.at(-1);
    if (finished.has(day)) rows.push({ kind: 'page', day });
    else if (day >= shiftDay(today, -1)) rows.push({ kind: 'open', day });
    else if (before?.kind === 'quiet') before.days.push(day);
    else rows.push({ kind: 'quiet', days: [day] });
  }
  return rows;
}

export const weekday = (day: string) => fromDay(day).toLocaleDateString('en', { weekday: 'long' });

/** "Tuesday was a quiet day." or "Tuesday and Wednesday were quiet days." */
export function quietWords(days: string[]): string {
  const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(days.map(weekday));
  return days.length === 1 ? `${names} was a quiet day.` : `${names} were quiet days.`;
}

/** "December 28 to January 3", or "January 4 to 10" within one month. */
export function weekSpan(today: string): string {
  const from = shiftDay(today, -6), name = (d: string) => fromDay(d).toLocaleDateString('en', { month: 'long', day: 'numeric' });
  return `${name(from)} to ${from.slice(0, 7) === today.slice(0, 7) ? Number(today.slice(8)) : name(today)}`;
}

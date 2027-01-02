/** The order of a day's prayers, and which flowers of the day's garden each one opens. */
import { GLORY_BE, HAIL_MARY, OUR_FATHER, prayerById, type Prayer } from './content';
import type { Role } from './garden';

export interface Step {
  title: string;
  body: string[];
  /** The small line under the title. */
  note: string;
  source?: string;
  /** What opens once it has been said. */
  opens?: Role;
}

/** Everything that is prayed on one day: the prayer for the feeling first, and then the same prayers every day. Only after `loadPrayers`. */
export const prayersOf = (first: Prayer): Step[] => [
  { title: first.title, body: first.body, note: 'Read it slowly.', source: first.source },
  { title: 'Our Father', body: prayerById(OUR_FATHER)!.body, note: 'Every day', opens: 'line' },
  ...([0, 1, 2] as const).map((n): Step => ({ title: 'Hail Mary', body: HAIL_MARY, note: `${n + 1} of 3`, opens: n })),
  { title: 'Glory Be', body: GLORY_BE, note: 'To finish', opens: 'glory' },
];

/** The flowers that are open once this many prayers have been said. */
export const opened = (steps: Step[], said: number): Role[] => steps.slice(0, said).flatMap((s) => (s.opens === undefined ? [] : [s.opens]));

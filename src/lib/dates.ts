/** Days are plain local-time text (2026-12-29), so travelling never moves an entry. */
export function toDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
}

export function shiftDay(day: string, by: number): string {
  const d = fromDay(day);
  d.setDate(d.getDate() + by);
  return toDay(d);
}

export function longDay(day: string): string {
  return fromDay(day).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** The same with its year, for a day that is not from this year. */
export function fullDay(day: string, today: string): string {
  return day.slice(0, 4) === today.slice(0, 4) ? longDay(day) : `${longDay(day)}, ${Number(day.slice(0, 4))}`;
}

/** The nearest of these days before and after a day, however far away they are. */
export function besides(days: Iterable<string>, day: string): [before?: string, after?: string] {
  let before: string | undefined, after: string | undefined;
  for (const d of days) {
    if (d < day && (!before || d > before)) before = d;
    if (d > day && (!after || d < after)) after = d;
  }
  return [before, after];
}

/** Days as plain numbers, one apart, whatever the clocks did in between. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!) / 86_400_000;
}

/** Months are plain text too (2026-12), so they sort and compare like days. */
export const monthOf = (day: string) => day.slice(0, 7);
export const monthName = (month: string) => fromDay(`${month}-01`).toLocaleDateString('en', { month: 'long' });

export function shiftMonth(month: string, by: number): string {
  const d = fromDay(`${month}-01`);
  d.setMonth(d.getMonth() + by);
  return monthOf(toDay(d));
}

export function daysIn(month: string): string[] {
  const days: string[] = [];
  for (let d = `${month}-01`; monthOf(d) === month; d = shiftDay(d, 1)) days.push(d);
  return days;
}

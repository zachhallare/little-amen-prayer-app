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

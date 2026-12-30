import { describe, expect, it } from 'vitest';
import { hasWeek, quietWords, weekRows, weekSpan } from '../../src/lib/week';

const sunday = '2027-01-03'; // The week crosses a new year.
const rows = (...days: string[]) => weekRows(sunday, new Set(days));
describe('your week', () => {
  it('comes on Sundays only, when an earlier day this week was kept', () => {
    expect(hasWeek(sunday, new Set(['2026-12-29']))).toBe(true);
    expect(hasWeek('2027-01-02', new Set(['2026-12-29']))).toBe(false);
    expect(hasWeek(sunday, new Set([sunday]))).toBe(false);
    expect(hasWeek(sunday, new Set(['2026-12-27']))).toBe(false); // Last Sunday belongs to last week.
    expect(hasWeek(sunday, new Set())).toBe(false);
  });
  it('tells quiet days next to each other as one, and leaves yesterday and today open', () => {
    expect(rows('2026-12-20', '2026-12-28', '2026-12-31')).toEqual([
      { kind: 'page', day: '2026-12-28' }, { kind: 'quiet', days: ['2026-12-29', '2026-12-30'] }, { kind: 'page', day: '2026-12-31' },
      { kind: 'quiet', days: ['2027-01-01'] }, { kind: 'open', day: '2027-01-02' }, { kind: 'open', day: sunday },
    ]);
  });
  it('says nothing about the days before someone began', () => {
    expect(rows('2027-01-01', '2027-01-02', sunday).map((r) => r.kind)).toEqual(['page', 'page', 'page']);
  });
  it('words quiet days gently', () => {
    expect(quietWords(['2026-12-29'])).toBe('Tuesday was a quiet day.');
    expect(quietWords(['2026-12-29', '2026-12-30'])).toBe('Tuesday and Wednesday were quiet days.');
  });
  it('names the dates once when they share a month', () => {
    expect(weekSpan(sunday)).toBe('December 28 to January 3');
    expect(weekSpan('2027-01-10')).toBe('January 4 to 10');
  });
});

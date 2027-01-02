import { describe, expect, it } from 'vitest';
import { daysIn, shiftDay } from '../../src/lib/dates';
import { canFillIn, gardenLine, gardenOn, rainOn, rainedOn, visitorsOn } from '../../src/lib/streak';

const from = (first: string, count: number) => Array.from({ length: count }, (_, i) => shiftDay(first, i));

describe("the month's garden", () => {
  it('starts empty', () => expect(gardenOn('2027-01-02', [])).toEqual({ month: '2027-01', days: [], row: 0 }));
  it('grows one flower for each finished day, in a row or not', () => {
    expect(gardenOn('2027-01-20', ['2027-01-20', '2027-01-03', '2027-01-09']).days).toEqual(['2027-01-03', '2027-01-09', '2027-01-20']);
  });
  it('keeps every flower after missed days, however many', () => {
    const kept = ['2027-01-01', '2027-01-02', '2027-01-04'];
    for (const today of ['2027-01-05', '2027-01-06', '2027-01-31']) expect(gardenOn(today, kept).days).toEqual(kept);
  });
  it('is fresh on the 1st, and the month before keeps its own', () => {
    const december = daysIn('2026-12');
    expect(gardenOn('2027-01-01', december).days).toEqual([]);
    expect(gardenOn('2027-01-01', december, '2026-12').days).toEqual(december);
  });
  it('holds a whole month', () => expect(gardenOn('2027-01-31', daysIn('2027-01')).days).toHaveLength(31));
  it('grows yesterday in its own month when that is filled in on the 1st', () => {
    expect(gardenOn('2027-01-01', ['2026-12-31'], '2026-12').days).toEqual(['2026-12-31']);
  });
  it('ignores days in the future', () => expect(gardenOn('2027-01-02', ['2027-01-05', '2027-01-03']).days).toEqual([]));
});

describe('days in a row', () => {
  const row = (today: string, done: string[]) => gardenOn(today, done).row;
  it('counts up to today', () => expect(row('2027-01-05', from('2027-01-01', 5))).toBe(5));
  it('counts on all day while today is unwritten', () => expect(row('2027-01-06', from('2027-01-01', 5))).toBe(5));
  it('goes on from one month and year into the next', () => expect(row('2027-01-02', from('2026-12-28', 6))).toBe(6));
  it('goes on over February 29', () => expect(row('2028-03-01', from('2028-02-27', 4))).toBe(4));
  it('stops at a missed day', () => expect(row('2027-01-07', from('2027-01-01', 5))).toBe(0));
  it('counts yesterday as soon as it is filled in', () => {
    const missed = [...from('2027-01-01', 4), '2027-01-06'];
    expect(row('2027-01-06', missed)).toBe(1);
    expect(row('2027-01-06', [...missed, '2027-01-05'])).toBe(6);
  });
});

describe('filling in yesterday', () => {
  it('is offered when only yesterday was missed', () => {
    expect(canFillIn('2027-01-06', ['2027-01-04'])).toBe(true);
    expect(canFillIn('2027-01-01', ['2026-12-30'])).toBe(true);
  });
  it('is not offered when yesterday is there, after a longer time away, or before the first page', () => {
    expect(canFillIn('2027-01-06', ['2027-01-04', '2027-01-05'])).toBe(false);
    expect(canFillIn('2027-01-06', ['2027-01-03'])).toBe(false);
    expect(canFillIn('2027-01-06', [])).toBe(false);
  });
});

describe('the line above the garden', () => {
  const line = (today: string, done: string[], month?: string) => gardenLine(gardenOn(today, done, month), today);
  it('says how many flowers, then the days in a row', () => {
    expect(line('2027-01-20', [...from('2027-01-01', 13), ...from('2027-01-16', 5)])).toBe('18 flowers this January. 5 days in a row.');
  });
  it('speaks of one flower', () => expect(line('2027-01-20', ['2027-01-04'])).toBe('1 flower this January.'));
  it('names the days in a row only from two up', () => {
    expect(line('2027-01-20', ['2027-01-04', '2027-01-20'])).toBe('2 flowers this January.');
    expect(line('2027-01-20', ['2027-01-04', '2027-01-05'])).toBe('2 flowers this January.');
    expect(line('2027-01-20', ['2027-01-19', '2027-01-20'])).toBe('2 flowers this January. 2 days in a row.');
  });
  it('welcomes a new month without a zero', () => {
    expect(line('2027-02-01', from('2027-01-20', 12))).toBe('A fresh garden for February. 12 days in a row.');
    expect(line('2027-02-09', from('2027-01-20', 3))).toBe('A fresh garden for February.');
  });
  it('speaks of a month that is over in its own words', () => {
    expect(line('2027-01-01', from('2026-12-01', 27), '2026-12')).toBe('27 flowers in December.');
  });
});

describe('rain after missed days', () => {
  const month = from('2026-12-01', 20); // Up to December 20
  const after = (missed: number) => rainOn(shiftDay('2026-12-21', missed), month);
  it('never falls on a garden that was not missed', () => expect(after(0)).toBeUndefined());
  it('is light after one or two days', () => expect([after(1), after(2)]).toEqual(['light', 'light']));
  it('is heavier after three to six', () => expect([after(3), after(6)]).toEqual(['heavy', 'heavy']));
  it('is a storm after seven, and after any longer time', () => expect([after(7), after(8), after(400)]).toEqual(['storm', 'storm', 'storm']));
  it('does not count today as missed', () => {
    expect(rainOn('2026-12-21', month)).toBeUndefined();
    expect(rainOn('2026-12-22', month)).toBe('light');
  });
  it('stops as soon as today is finished, however long it was', () => expect(rainOn('2027-02-01', [...month, '2027-02-01'])).toBeUndefined());
  it('stops as soon as yesterday is filled in', () => expect(rainOn('2026-12-22', [...month, '2026-12-21'])).toBeUndefined());
  it('never falls before the first finished page', () => expect(rainOn('2027-01-02', [])).toBeUndefined());
  it('ignores days in the future', () => {
    expect(rainOn('2026-12-22', [...month, '2026-12-30'])).toBe('light');
    expect(rainOn('2026-12-22', ['2026-12-30'])).toBeUndefined();
  });
  it('counts over the end of a year, February 29, and the days when the clocks change', () => {
    expect(rainOn('2027-01-02', ['2026-12-31'])).toBe('light');
    expect(rainOn('2028-03-02', ['2028-02-27'])).toBe('heavy');
    for (const last of ['2027-03-12', '2027-03-26', '2027-10-29', '2027-11-05']) {
      expect(rainOn(shiftDay(last, 3), [last]), last).toBe('light');
      expect(rainOn(shiftDay(last, 4), [last]), last).toBe('heavy');
    }
  });
});

describe('a day on which the rain stopped', () => {
  const noon = (day: string) => new Date(`${day}T12:00:00`).getTime();
  /** Finished pages, each on its own day unless it is given another one. */
  const pages = (days: string[], late: Record<string, string> = {}) => days.map((d) => ({ entry_date: d, created_at: noon(late[d] ?? d) }));
  const before = from('2026-12-01', 20);
  it('is one where today was finished after missed days', () => {
    expect(rainedOn('2026-12-22', pages([...before, '2026-12-22']))).toBe(true);
    expect(rainedOn('2027-03-01', pages([...before, '2027-03-01']))).toBe(true);
  });
  it('is not one where nothing was missed', () => expect(rainedOn('2026-12-21', pages([...before, '2026-12-21']))).toBe(false));
  it('is not one where it still rains', () => expect(rainedOn('2026-12-25', pages(before))).toBe(false));
  it('is not one with the very first page', () => expect(rainedOn('2027-01-02', pages(['2027-01-02']))).toBe(false));
  it('is over at midnight', () => expect(rainedOn('2026-12-24', pages([...before, '2026-12-23']))).toBe(false));
  it('is also one where yesterday was filled in, before or after today', () => {
    const late = { '2026-12-21': '2026-12-22' };
    expect(rainedOn('2026-12-22', pages([...before, '2026-12-21'], late))).toBe(true);
    expect(rainedOn('2026-12-22', pages([...before, '2026-12-21', '2026-12-22'], late))).toBe(true);
    expect(rainedOn('2026-12-23', pages([...before, '2026-12-21', '2026-12-22'], late))).toBe(false);
  });
  it('is not one where yesterday was written in time', () => expect(rainedOn('2026-12-22', pages([...before, '2026-12-21', '2026-12-22']))).toBe(false));
});

describe('visitors', () => {
  const first = '2026-10-01';
  /** A day for each letter: x is finished, a dot is missed. Today is the day after the last one. */
  const days = (pattern: string) => [...pattern].flatMap((c, i) => (c === 'x' ? shiftDay(first, i) : []));
  const count = (pattern: string) => visitorsOn(shiftDay(first, pattern.length), days(pattern));
  const x = (n: number) => 'x'.repeat(n);

  it('come one more at 2, 4, 7, 14, 21 and 30 days', () => {
    expect([0, 1, 2, 3, 4, 6, 7, 13, 14, 20, 21, 29, 30].map((n) => count(x(n)))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
  });
  it('are never more than six', () => expect(count(x(400))).toBe(6));
  it('count today once it is finished, and lose nothing while it is not', () => {
    const today = shiftDay(first, 6);
    expect(visitorsOn(today, days(x(6)))).toBe(2);
    expect(visitorsOn(today, days(x(7)))).toBe(3);
  });
  it('go one at a time, and the count goes back to the step below', () => {
    expect(count(`${x(21)}.`)).toBe(4); // Five, then a missed day: four, and it counts on from 14.
    expect(count(`${x(21)}.${x(6)}`)).toBe(4);
    expect(count(`${x(21)}.${x(7)}`)).toBe(5);
  });
  it('go back to the same step from anywhere above it', () => {
    for (const n of [30, 45, 100]) {
      expect(count(`${x(n)}.`), `${n}`).toBe(5);
      expect(count(`${x(n)}.${x(8)}`), `${n}`).toBe(5);
      expect(count(`${x(n)}.${x(9)}`), `${n}`).toBe(6);
    }
  });
  it('lose one for each missed day, until none is left', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 60].map((n) => count(x(30) + '.'.repeat(n)))).toEqual([5, 4, 3, 2, 1, 0, 0, 0]);
  });
  it('begin again from nothing when none is left', () => {
    expect(count('xxx.x')).toBe(0);
    expect(count('xxx.xx')).toBe(1);
    expect(count('x.x.x.x.x')).toBe(0);
  });
  it('carry over into a new month and year', () => {
    expect(visitorsOn('2027-01-01', from('2026-12-11', 21))).toBe(5);
    expect(visitorsOn('2027-02-01', daysIn('2027-01'))).toBe(6);
  });
  it('come back when yesterday is filled in', () => {
    const missed = from('2026-12-01', 30); // December 31 was missed
    expect(visitorsOn('2027-01-01', missed)).toBe(5);
    expect(visitorsOn('2027-01-01', [...missed, '2026-12-31'])).toBe(6);
  });
  it('do not care about the order of the pages, or about days in the future', () => {
    expect(visitorsOn('2027-01-01', from('2026-12-11', 21).reverse())).toBe(5);
    expect(visitorsOn('2027-01-01', [...from('2026-12-28', 4), '2027-03-01'])).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import { daysIn, shiftDay } from '../../src/lib/dates';
import { canFillIn, gardenLine, gardenOn } from '../../src/lib/streak';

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

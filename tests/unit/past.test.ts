import { describe, expect, it } from 'vitest';
import { pastDay } from '../../src/lib/past';

const from = (today: string, ...days: string[]) => pastDay(today, new Set(days));

describe('a past line', () => {
  it('comes from this day last year first, then a month ago, then a week ago', () => {
    expect(from('2026-12-30', '2025-12-30', '2026-11-30', '2026-12-23')).toEqual({ day: '2025-12-30', when: 'This day last year' });
    expect(from('2026-12-30', '2026-11-30', '2026-12-23')).toEqual({ day: '2026-11-30', when: 'A month ago today' });
    expect(from('2026-12-30', '2026-12-23')).toEqual({ day: '2026-12-23', when: 'A week ago today' });
  });
  it('is not there when none of those days has a page', () => {
    expect(from('2026-12-30')).toBeUndefined();
    expect(from('2026-12-30', '2026-12-29', '2025-12-29', '2024-12-30')).toBeUndefined();
  });
  it('crosses the new year', () => {
    expect(from('2027-01-05', '2026-12-05')?.when).toBe('A month ago today');
    expect(from('2027-01-05', '2026-12-29')?.when).toBe('A week ago today');
  });
  it('passes over a day that does not exist, instead of picking the one next to it', () => {
    expect(from('2026-12-31', '2026-11-30', '2026-12-01')).toBeUndefined(); // There is no November 31.
    expect(from('2028-02-29', '2027-02-28', '2027-03-01', '2028-01-29')).toEqual({ day: '2028-01-29', when: 'A month ago today' });
  });
});

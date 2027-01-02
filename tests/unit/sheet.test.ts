import { describe, expect, test } from 'vitest';
import { besides } from '../../src/lib/dates';
import { touched, type Stand } from '../../src/lib/glide';
import { falls, rubber, spring, turns } from '../../src/lib/sheet';

const run = (at: number, speed: number, seconds: number, frames: number) => {
  let s = { at, speed };
  const path = [s];
  for (let i = 0; i < frames; i++) path.push(s = spring(s.at, s.speed, seconds / frames));
  return path;
};

describe('the card comes to rest like something real', () => {
  test('it arrives without swinging past, in about half a second', () => {
    const path = run(300, 0, 0.5, 30);
    expect(Math.min(...path.map((s) => s.at))).toBeGreaterThanOrEqual(0);
    expect(path.at(-1)!.at).toBeLessThan(1);
    for (let i = 1; i < path.length; i++) expect(path[i]!.at).toBeLessThanOrEqual(path[i - 1]!.at);
  });
  test('a slow phone with few frames sees the same movement', () => {
    expect(run(300, 900, 0.2, 2).at(-1)!.at).toBeCloseTo(run(300, 900, 0.2, 24).at(-1)!.at, 6);
  });
  test('it leaves the hand at the speed of the hand', () => {
    expect((spring(40, 800, 0.001).at - 40) / 0.001).toBeCloseTo(800, -2);
  });
});

test('past the end it follows less and less, and never far', () => {
  expect(rubber(0, 400)).toBe(0);
  expect(rubber(20, 400)).toBeGreaterThan(5);
  expect(rubber(200, 400)).toBeLessThan(120);
  expect(rubber(-50, 400)).toBeCloseTo(-rubber(50, 400));
});

describe('letting go', () => {
  test('a long pull or a quick flick to the left shows the day after', () => {
    expect(turns(-220, 0, 390, true, true)).toBe(1);
    expect(turns(-50, -700, 390, true, true)).toBe(1);
    expect(turns(60, 700, 390, true, true)).toBe(-1);
  });
  test('a short pull, or one that turns back, stays', () => {
    expect(turns(-60, 0, 390, true, true)).toBe(0);
    expect(turns(-180, 900, 390, true, true)).toBe(0);
  });
  test('there is nothing past the first and the last flower', () => {
    expect(turns(-300, -900, 390, true, false)).toBe(0);
    expect(turns(300, 900, 390, false, true)).toBe(0);
  });
  test('a long pull or a quick flick down closes it', () => {
    expect(falls(180, 0, 300)).toBe(true);
    expect(falls(30, 900, 300)).toBe(true);
    expect(falls(60, 0, 300)).toBe(false);
    expect(falls(150, -900, 300)).toBe(false);
  });
});

test('the days beside a day are the nearest ones with a flower, also in another month or year', () => {
  const days = ['2025-11-30', '2026-12-28', '2027-01-02'];
  expect(besides(days, '2026-12-28')).toEqual(['2025-11-30', '2027-01-02']);
  expect(besides(days, '2025-11-30')).toEqual([undefined, '2026-12-28']);
  expect(besides(days, '2027-01-02')).toEqual(['2026-12-28', undefined]);
});

describe('which flower a finger touched', () => {
  const bed: Stand[] = [
    { day: 'a', x: 40, y: 100, r: 28, root: 40, ground: 300 },
    { day: 'b', x: 77, y: 180, r: 28, root: 80, ground: 300 },
    { day: 'c', x: 200, y: 120, r: 28, root: 195, ground: 300 },
  ];
  test('the one whose middle is nearest, where two overlap', () => {
    expect(touched(bed, { x: 42, y: 104 })).toBe('a');
    expect(touched(bed, { x: 70, y: 170 })).toBe('b');
    expect(touched(bed, { x: 200, y: 143 })).toBe('c');
  });
  test('its stem counts as well', () => expect(touched(bed, { x: 199, y: 230 })).toBe('c'));
  test('the sky and the grass between flowers are no flower', () => {
    expect(touched(bed, { x: 140, y: 60 })).toBeUndefined();
    expect(touched(bed, { x: 140, y: 290 })).toBeUndefined();
  });
});

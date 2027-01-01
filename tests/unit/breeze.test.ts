import { expect, test } from 'vitest';
import { advance, nearness, step, still } from '../../src/lib/breeze';

test('a pushed plant swings past the middle, stays within its limit, and comes to rest', () => {
  let s = { angle: 0, speed: 70, rate: 4.6 }, least = 0, most = 0, frames = 0;
  while (!still(s) || frames < 5) {
    s = step(s, 0.016);
    least = Math.min(least, s.angle); most = Math.max(most, s.angle);
    if (++frames > 1000) break;
  }
  expect(most).toBeGreaterThan(5);
  expect(most).toBeLessThanOrEqual(11);
  expect(least).toBeLessThan(-1);
  expect(frames * 0.016).toBeLessThan(10);
});

test('a slow phone shows the same swing in the same time, only with fewer pictures of it', () => {
  const settles = (frame: number) => {
    let s = { angle: 0, speed: 19, rate: 4.6 }, time = 0;
    do { s = advance(s, frame); time += frame; } while (!still(s) && time < 60);
    return time;
  };
  const smooth = settles(1 / 60);
  for (const perSecond of [30, 12, 5]) expect(Math.abs(settles(1 / perSecond) - smooth), `${perSecond} frames a second`).toBeLessThan(0.5);
});

test('only plants within reach are pushed', () => {
  const stem = [100, 300, 100, 100] as const;
  expect(nearness([100, 200], stem, 50)).toBe(1);
  expect(nearness([125, 200], stem, 50)).toBe(0.5);
  expect(nearness([160, 200], stem, 50)).toBe(0);
  expect(nearness([100, 40], stem, 50)).toBe(0);
});

import { describe, expect, test } from 'vitest';
import { castOf, clear, flight, roomFor } from '../../src/lib/butterfly';
import { FLOWER_OF, flower, grassHeight, growGrass, type FlowerKind } from '../../src/lib/garden';

test('grass covers the whole width, stays short, and looks the same each time', () => {
  const tufts = growGrass('a', 0, 390, 300, 20);
  expect(growGrass('a', 0, 390, 300, 20)).toEqual(tufts);
  const roots = tufts.filter((t) => t.row === 'back').map((t) => Number(t.sway.split(' ')[0])).sort((a, b) => a - b);
  expect(roots[0]).toBeLessThan(20);
  expect(roots.at(-1)).toBeGreaterThan(370);
  roots.slice(1).forEach((x, i) => expect(x - roots[i]!).toBeLessThan(34));
  // Every second number in a path is a height.
  for (const t of tufts) t.d.match(/-?[\d.]+/g)!.forEach((v, i) => { if (i % 2) expect(Number(v)).toBeGreaterThanOrEqual(279); });
  expect([grassHeight(100), grassHeight(2000)]).toEqual([10, 24]);
});

test('a butterfly starts and lands where it should, turned to rest', () => {
  const path = flight({ x: -34, y: 50 }, { x: 200, y: 120 }, 13, 28);
  expect(path[0]).toMatchObject({ x: -34, y: 50 });
  expect(path.at(-1)!.x).toBeCloseTo(200);
  expect(path.at(-1)!.y).toBeCloseTo(120);
  expect(path.at(-1)!.turn).toBeCloseTo(28);
  path.slice(1).forEach((s, i) => expect(Math.abs(s.turn - path[i]!.turn)).toBeLessThan(90));
});

test('a flight across words is turned down', () => {
  const path = flight({ x: 0, y: 100 }, { x: 300, y: 100 }, 0);
  expect(clear(path, [{ left: 100, top: 90, right: 200, bottom: 110 }], 20)).toBe(false);
  expect(clear(path, [{ left: 100, top: 10, right: 200, bottom: 60 }], 20)).toBe(true);
});

describe('how flowers are drawn', () => {
  const KINDS: FlowerKind[] = ['rose', ...Object.values(FLOWER_OF)];
  test('in few parts, because a full month has 31 of them moving at once', () => {
    const parts = KINDS.map((k) => flower(k).length);
    expect(Math.max(...parts)).toBeLessThanOrEqual(18);
    expect(parts.reduce((a, b) => a + b) / parts.length).toBeLessThan(10);
  });
});

test('a butterfly and a bee join in turn, up to three of each', () => {
  expect([0, 1, 2, 3].map((n) => castOf(n))).toEqual([[], ['butterfly kind-0'], ['butterfly kind-0', 'bee'], ['butterfly kind-0', 'bee', 'butterfly kind-1']]);
  expect(castOf(6)).toEqual(['butterfly kind-0', 'bee', 'butterfly kind-1', 'bee', 'butterfly kind-2', 'bee']);
  expect(castOf(60)).toEqual(castOf(6));
});
test('one flower is always left free, except in a garden with only one', () => {
  expect([0, 1, 2, 3, 7, 11].map(roomFor)).toEqual([0, 1, 1, 2, 6, 10]);
});

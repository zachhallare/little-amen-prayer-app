import { describe, expect, test } from 'vitest';
import { daysIn } from '../../src/lib/dates';
import { plantMonth, type Plot } from '../../src/lib/garden';
import { COAST, LEAN, leanOf, placeOf, progress, slowed } from '../../src/lib/glide';

/** The opening page on small and large phones, the card, and a computer. `words` is where the words above the flowers end. */
const PHONE: Plot = { w: 390, ground: 340, top: 160, words: 186 };
const PLOTS: [string, Plot][] = [
  ['a 320 px phone', { w: 320, ground: 340, top: 160, words: 222 }],
  ['a 360 px phone', { w: 360, ground: 340, top: 160, words: 200 }],
  ['a 390 px phone', PHONE],
  ['very large text', { w: 320, ground: 620, top: 270, words: 470 }],
  ['the card', { w: 272, ground: 192, top: 25 }],
  ['the card with very large text', { w: 300, ground: 384, top: 50 }],
  ['the scene after Amen', { w: 320, ground: 454, top: 240 }],
  ['a computer', { w: 640, ground: 870, top: 360, words: 250 }],
  ['the card on a computer', { w: 528, ground: 192, top: 25 }],
];
const MONTH = daysIn('2027-01');
/** Moments all the way around the loop. */
const around = (length: number) => Array.from({ length: 200 }, (_, i) => (i / 200) * length);

describe.each(PLOTS)('on %s', (_, plot) => {
  const grown = MONTH.map((_, i) => plantMonth(MONTH.slice(0, i + 1), plot));

  test('a few flowers stand still, and a full month is wider than the screen', () => {
    expect(grown[5]!.wide).toBe(false);
    expect(grown[30]!.wide).toBe(true);
    expect(grown[30]!.length / plot.w).toBeGreaterThan(1.9);
  });

  test('no flower covers a word or leaves the garden, however far it has moved', () => {
    for (const { plants, wide } of grown) for (const p of plants) {
      expect(p.y - p.r).toBeGreaterThanOrEqual(plot.words ?? 0);
      expect(p.y + p.r).toBeLessThanOrEqual(plot.ground);
      if (wide) continue;
      // A turned flower reaches a little past its own size.
      expect(p.x - p.r * 1.1).toBeGreaterThanOrEqual(0);
      expect(p.x + p.r * 1.1).toBeLessThanOrEqual(plot.w);
    }
  });

  test('they stand by date, evenly, and each one can be told apart', () => {
    for (const { plants } of grown.slice(1)) {
      const pairs = plants.slice(1).map((p, i) => [plants[i]!, p] as const), steps = pairs.map(([q, p]) => p.x - q.x);
      expect(Math.min(...steps)).toBeGreaterThan(0);
      expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.3);
      expect(Math.min(...pairs.map(([q, p]) => Math.hypot(p.x - q.x, p.y - q.y) / (p.r + q.r)))).toBeGreaterThan(0.8); // Petals may touch, but no flower hides another.
    }
  });

  test('tall stands next to short', () => {
    const { plants } = grown[30]!, ys = plants.map((p) => p.y), range = Math.max(...ys) - Math.min(...ys);
    expect(range).toBeGreaterThan(plants[0]!.r); // There is a difference to see.
    plants.slice(1).forEach((p, i) => expect(Math.abs(p.y - plants[i]!.y)).toBeGreaterThan(range * 0.35));
    // And it is no fence of two heights: every third of the range has flowers.
    for (const part of [0, 1, 2]) expect(ys.filter((y) => Math.min(2, Math.floor(((y - Math.min(...ys)) / range) * 3)) === part).length).toBeGreaterThan(6);
  });

  test('flowers keep one good size from the day the garden is wide', () => {
    const wide = grown.filter((g) => g.wide), sizes = wide.flatMap((g) => g.plants.map((p) => p.r));
    expect(Math.min(...sizes)).toBeGreaterThan(Math.max(...sizes) * 0.85);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(17);
    for (const { plants } of grown) for (const p of plants) expect(p.r).toBeGreaterThanOrEqual(Math.min(...sizes) * 0.9);
  });

  test('a new flower moves no older one once the garden is wide', () => {
    grown.forEach((g, i) => { const next = grown[i + 1]; if (g.wide && next) expect(next.plants.slice(0, -1)).toEqual(g.plants); });
  });

  test('around the loop each flower shows in one place at a time, and the newest rests in sight with the 1st still hidden', () => {
    for (const bed of grown.filter((g) => g.wide)) {
      const at = (x: number, offset: number) => placeOf(x, offset, bed.length, plot.w), first = bed.plants[0]!, last = bed.plants.at(-1)!;
      // Wherever it crosses from one end to the other, no part of it is in sight, even while it leans.
      const spare = (bed.length - plot.w) / 2, xs = around(bed.length).flatMap((offset) => bed.plants.map((p) => at(p.x, offset)));
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(-spare - 0.01);
      expect(Math.max(...xs)).toBeLessThanOrEqual(plot.w + spare + 0.01);
      expect(spare).toBeGreaterThanOrEqual(Math.max(...bed.plants.map((p) => p.r * 1.1 + (plot.ground - p.y) * Math.sin((LEAN * Math.PI) / 180))) - 0.01);
      expect(at(last.x, bed.rest) + last.r * 1.1).toBeLessThanOrEqual(plot.w);
      expect(at(last.x, bed.rest)).toBeGreaterThan(plot.w * 0.8);
      const hidden = at(first.x, bed.rest);
      expect(hidden - first.r >= plot.w || hidden + first.r <= 0).toBe(true);
      expect(at(first.x, 0)).toBeCloseTo(first.x);
      expect(first.x - first.r * 1.1).toBeGreaterThanOrEqual(0);
    }
  });
});

test.each([320, 360, 390, 430])('on a phone %i px wide, 11 flowers stand still and 31 take about 3 screens', (w) => {
  const plot = { ...PHONE, w }, bed = plantMonth(MONTH, plot);
  expect(plantMonth(MONTH.slice(0, 11), plot).wide).toBe(false);
  expect(plantMonth(MONTH.slice(0, 12), plot).wide).toBe(true);
  expect(bed.length / w).toBeGreaterThan(2.8);
  expect(bed.length / w).toBeLessThan(3.4);
});

test('on a 390 px phone they stand 37 px apart and are about 58 px wide, as in the try-out', () => {
  const { plants } = plantMonth(MONTH, PHONE);
  expect(plants[1]!.x - plants[0]!.x).toBeCloseTo(37, 0);
  for (const p of plants) { expect(p.r * 2).toBeGreaterThan(50); expect(p.r * 2).toBeLessThan(62); }
});

test('a missed day leaves no gap, and days from two months stand in order', () => {
  const missed = plantMonth(MONTH.filter((_, i) => i % 2 === 0), PHONE), row = plantMonth(MONTH.slice(0, 16), PHONE);
  expect(missed.plants.map((p) => p.x)).toEqual(row.plants.map((p) => p.x));
});

test('the first flowers are large', () => {
  for (const d of MONTH) expect(plantMonth([d], PHONE).plants[0]!.r, d).toBeGreaterThan(31);
});

describe('how the garden moves', () => {
  test('the glide starts softly, stops slowly, and never turns back', () => {
    const at = Array.from({ length: 101 }, (_, i) => progress(i / 100)), speed = at.slice(1).map((p, i) => p - at[i]!);
    expect([at[0], at[100]]).toEqual([0, 1]);
    expect(Math.min(...speed)).toBeGreaterThanOrEqual(0);
    expect(speed[0]!).toBeLessThan(0.002);
    expect(speed[99]!).toBeLessThan(0.0005);
    expect(speed.indexOf(Math.max(...speed))).toBeLessThan(45); // More of the time goes into slowing down.
    expect([progress(-1), progress(2)]).toEqual([0, 1]);
  });

  test('after a flick it slides on, slower and slower, the same on a slow phone', () => {
    const slide = (frame: number) => { let v = 1000, x = 0; for (let t = 0; t < 4; t += frame) { const next = slowed(v, frame); x += next.moved; v = next.speed; } return { v, x }; };
    const fast = slide(1 / 120), slow = slide(1 / 15);
    expect(fast.x).toBeCloseTo(slow.x, 0);
    expect(fast.x).toBeCloseTo(1000 * COAST, -1);
    expect(fast.v).toBeLessThan(5);
  });

  test('flowers lean the way it goes, and never more than 10 degrees', () => {
    expect(leanOf(0)).toBe(0);
    expect(leanOf(300)).toBeGreaterThan(2);
    expect(leanOf(-300)).toBeCloseTo(-leanOf(300));
    expect(leanOf(1e6)).toBeLessThanOrEqual(LEAN);
    expect(LEAN).toBe(10);
  });
});

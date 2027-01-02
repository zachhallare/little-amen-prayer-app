import { describe, expect, test } from 'vitest';
import { daysIn } from '../../src/lib/dates';
import { plantMonth, type Plot } from '../../src/lib/garden';

/** The opening page on small and large phones, the card, and a computer. Words stand in the top left corner. */
const PLOTS: [string, Plot][] = [
  ['a 320 px phone', { w: 320, ground: 340, topLeft: 224, topRight: 160, words: { right: 250, bottom: 222 } }],
  ['a 360 px phone', { w: 360, ground: 340, topLeft: 224, topRight: 160, words: { right: 255, bottom: 200 } }],
  ['very large text', { w: 320, ground: 620, topLeft: 380, topRight: 270, words: { right: 300, bottom: 470 } }],
  ['the card', { w: 272, ground: 192, topLeft: 16, topRight: 16 }],
  ['the card with very large text', { w: 300, ground: 384, topLeft: 50, topRight: 50 }],
  ['the scene after Amen', { w: 320, ground: 454, topLeft: 240, topRight: 240 }],
  ['a computer', { w: 640, ground: 870, topLeft: 500, topRight: 360, words: { right: 420, bottom: 250 } }],
];
const MONTH = daysIn('2027-01');

describe.each(PLOTS)('31 flowers on %s', (_, plot) => {
  const plants = plantMonth(MONTH, plot);
  test('none covers a word or leaves the garden', () => {
    expect(plants).toHaveLength(31);
    for (const p of plants) {
      if (plot.words && p.x - p.r < plot.words.right) expect(p.y - p.r).toBeGreaterThanOrEqual(plot.words.bottom);
      // A turned flower reaches a little past its own size.
      expect(p.x - p.r * 1.1).toBeGreaterThanOrEqual(0);
      expect(p.x + p.r * 1.1).toBeLessThanOrEqual(plot.w);
      expect(p.y - p.r).toBeGreaterThanOrEqual(0);
      expect(p.y + p.r).toBeLessThanOrEqual(plot.ground);
    }
  });
  test('each one can be told apart', () => {
    for (const p of plants) {
      expect(p.r).toBeGreaterThanOrEqual(11);
      const near = Math.min(...plants.filter((q) => q !== p).map((q) => Math.hypot(q.x - p.x, q.y - p.y) / (q.r + p.r)));
      expect(near).toBeGreaterThan(0.8); // Petals may touch, but no flower hides another.
    }
  });
});

test.each(PLOTS)('on %s, a flower keeps its place from side to side all month, and is never smaller than in a full one', (_, plot) => {
  const full = plantMonth(MONTH, plot);
  for (let n = 1; n < 31; n++) plantMonth(MONTH.slice(0, n), plot).forEach((p, i) => {
    expect(Math.abs(p.x - full[i]!.x)).toBeLessThan(0.11);
    expect(p.r, `day ${i + 1} of ${n}`).toBeGreaterThan(full[i]!.r * 0.85); // Its neighbours can lean in a little.
  });
});

test('filling in a missed day moves no other flower', () => {
  const plot = PLOTS[1]![1], missed = MONTH.filter((d) => d !== '2027-01-05');
  const before = plantMonth(missed, plot), after = plantMonth(MONTH, plot).filter((_, i) => i !== 4);
  after.forEach((p, i) => expect(Math.abs(p.x - before[i]!.x)).toBeLessThan(0.11));
});

test('the first flowers are large, on whichever day someone begins', () => {
  const plot = PLOTS[1]![1];
  for (const d of MONTH) expect(plantMonth([d], plot)[0]!.r, d).toBeGreaterThan(22);
});

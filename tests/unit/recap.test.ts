import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { FEELINGS, type FeelingId } from '../../src/lib/content';
import { daysIn } from '../../src/lib/dates';
import { JournalDB } from '../../src/lib/db';
import { bunchWords, bunchesOf, lookBack, paceOf, playsOn, posyOf } from '../../src/lib/recap';

const december = (...days: number[]) => days.map((d) => `2026-12-${String(d).padStart(2, '0')}`);

test('last month plays in a new month, on whatever day the app is first opened', () => {
  expect(playsOn('2027-01-01', december(1, 2, 3), undefined)).toBe('2026-12');
  expect(playsOn('2027-01-19', december(1, 2, 3), undefined)).toBe('2026-12');
  expect(playsOn('2027-01-19', [...december(1, 2, 3), '2027-01-04'], '2026-11')).toBe('2026-12');
});

test('it stays away with fewer than 3 pages, after it has played, and for a month further back', () => {
  expect(playsOn('2027-01-01', december(1, 2), undefined)).toBeUndefined();
  expect(playsOn('2027-01-01', [], undefined)).toBeUndefined();
  expect(playsOn('2027-01-01', december(1, 2, 3), '2026-12')).toBeUndefined();
  expect(playsOn('2027-02-01', december(1, 2, 3), undefined)).toBeUndefined();
  // The pages of this month are not last month's.
  expect(playsOn('2027-01-03', [...december(30, 31), '2027-01-01', '2027-01-02'], undefined)).toBeUndefined();
  // A clock that was wrong for a while does not bring an old month back.
  expect(playsOn('2026-12-01', ['2026-11-01', '2026-11-02', '2026-11-03'], '2026-12')).toBeUndefined();
});

test('it plays once, and is remembered only when it really played', async () => {
  const d = new JournalDB('recap');
  expect(await lookBack('2027-01-01', december(1, 2), d)).toBeUndefined();
  expect(await d.settings.count()).toBe(0);
  expect(await lookBack('2027-01-01', december(1, 2, 3), d)).toBe('2026-12');
  expect(await lookBack('2027-01-01', december(1, 2, 3), d)).toBeUndefined();
  expect(await lookBack('2027-02-01', ['2027-01-01', '2027-01-02', '2027-01-09'], d)).toBe('2027-01');
});

test('every feeling gets one bunch, in the order it first came and never by how many there are', () => {
  const feelings = new Map<string, FeelingId | null>([['2026-12-01', 'sad'], ['2026-12-02', 'peaceful'], ['2026-12-03', 'peaceful'], ['2026-12-05', 'sad'], ['2026-12-06', 'peaceful'], ['2026-12-09', null]]);
  expect(bunchesOf(['2026-12-06', ...december(1, 2, 3, 5, 9)], feelings)).toEqual([
    { feeling: 'sad', days: december(1, 5) }, { feeling: 'peaceful', days: december(2, 3, 6) },
  ]);
});

test('the words name the flowers and the days, for one and for many', () => {
  const say = (feeling: FeelingId, count: number) => bunchWords({ feeling, days: december(...Array.from({ length: count }, (_, i) => i + 1)) }).join(' ');
  expect(FEELINGS.map((f) => say(f.id, 9))).toEqual([
    '9 daffodils for joyful days', '9 marigolds for grateful days', '9 tulips for peaceful days', '9 poppies for tired days', '9 daisies for anxious days',
    '9 forget-me-nots for lonely days', '9 irises for sad days', '9 thistles for angry days', '9 violets for guilty days',
  ]);
  expect(FEELINGS.map((f) => say(f.id, 1))).toEqual([
    '1 daffodil for a joyful day', '1 marigold for a grateful day', '1 tulip for a peaceful day', '1 poppy for a tired day', '1 daisy for an anxious day',
    '1 forget-me-not for a lonely day', '1 iris for a sad day', '1 thistle for an angry day', '1 violet for a guilty day',
  ]);
});

test('a full month takes about 15 seconds, and no month takes longer', () => {
  for (let flowers = 3; flowers <= 31; flowers++) for (let bunches = 1; bunches <= Math.min(9, flowers); bunches++) {
    const { grow, step, gather, beat, end } = paceOf(flowers, bunches);
    expect(end).toBeLessThanOrEqual(15_500);
    // Every flower is open before the first one leaves, and there is time to look at them.
    expect(gather).toBeGreaterThanOrEqual(grow + step * (flowers - 1) + 2000);
    expect(beat).toBeGreaterThan(300);
  }
  expect(paceOf(31, 9).end).toBeGreaterThan(14_000);
  expect(paceOf(3, 1).end).toBeGreaterThan(5000);
});

test('in a bunch of any size every flower can be seen, and the stems meet under all of them', () => {
  for (let count = 1; count <= daysIn('2026-12').length; count++) {
    const { heads, wide, high, tie, foot } = posyOf(count);
    expect(heads).toHaveLength(count);
    heads.forEach((a, i) => heads.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y), `${count} flowers`).toBeGreaterThan(1.3)));
    for (const h of heads) { expect(Math.abs(h.x) + 1).toBeLessThanOrEqual(wide + 1e-9); expect(1 - h.y).toBeLessThanOrEqual(high + 1e-9); expect(h.y + 1).toBeLessThan(tie); }
    expect(foot).toBeGreaterThan(tie);
  }
});

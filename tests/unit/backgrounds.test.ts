import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { JournalDB, putEntry } from '../../src/lib/db';
import { BACKGROUNDS, CHOICES, auroraOf, byClock, chooseBackground, chosenBackground, cloudsOf, flakesOf, hasLights, paintSky, shown, starsOf } from '../../src/lib/backgrounds';

/** A moment by the phone's own clock. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00`);

describe('time of day', () => {
  // A night without northern lights, so only the clock decides.
  const plain = Array.from({ length: 20 }, (_, n) => `2027-03-${String(n + 1).padStart(2, '0')}`).find((d) => !hasLights(d))!;

  test.each([
    ['05:00', 'dawn'], ['08:59', 'dawn'], ['09:00', 'sunny'], ['12:00', 'sunny'], ['16:59', 'sunny'],
    ['17:00', 'dusk'], ['19:59', 'dusk'], ['20:00', 'night'], ['23:59', 'night'],
  ])('at %s it is %s', (time, id) => expect(byClock(at(plain, time))).toBe(id));

  test('the night goes on after midnight, until dawn', () => {
    const [y, m, d] = plain.split('-').map(Number) as [number, number, number];
    expect(byClock(new Date(y, m - 1, d + 1, 0, 0))).toBe('night');
    expect(byClock(new Date(y, m - 1, d + 1, 4, 59))).toBe('night');
    expect(byClock(new Date(y, m - 1, d + 1, 5, 0))).toBe('dawn');
  });

  test('snow takes the place of the sunny sky from December 24 to January 6, and of nothing else', () => {
    for (const day of ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-01-06', '2030-01-06']) {
      expect(byClock(at(day, '09:00')), day).toBe('snow');
      expect(byClock(at(day, '16:59')), day).toBe('snow');
      expect(byClock(at(day, '08:00')), day).toBe('dawn');
      expect(byClock(at(day, '18:00')), day).toBe('dusk');
      expect(['night', 'lights'], day).toContain(byClock(at(day, '21:00')));
    }
    for (const day of ['2026-12-23', '2027-01-07', '2027-02-24', '2026-11-30']) expect(byClock(at(day, '12:00')), day).toBe('sunny');
  });
});

describe('northern lights', () => {
  const nights = Array.from({ length: 7 * 520 }, (_, n) => { const d = new Date(2027, 0, 1 + n); return { day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, weekday: d.getDay(), n }; });
  const lit = nights.filter((x) => hasLights(x.day));

  test('come about one night in seven, and never stay away for more than two weeks', () => {
    expect(lit.length).toBeGreaterThan(510);
    expect(lit.length).toBeLessThan(530);
    for (let i = 1; i < lit.length; i++) expect(lit[i]!.n - lit[i - 1]!.n).toBeLessThanOrEqual(13);
  });
  test('come on any day of the week', () => {
    for (let weekday = 0; weekday < 7; weekday++) expect(lit.filter((x) => x.weekday === weekday).length, `weekday ${weekday}`).toBeGreaterThan(40);
  });
  test('stay all night, also after midnight, and do not start a second night', () => {
    // The next night has none, so the morning hours can only belong to the night before.
    const { n } = lit.find((x) => !hasLights(nights[x.n + 1]!.day))!;
    for (const [day, hour] of [[0, 20], [0, 23], [1, 0], [1, 4]] as const) expect(byClock(new Date(2027, 0, 1 + n + day, hour, 30)), `${day} ${hour}`).toBe('lights');
    expect(byClock(new Date(2027, 0, 1 + n, 4, 30))).toBe(hasLights(nights[n - 1]?.day ?? '2026-12-31') ? 'lights' : 'night');
    expect(byClock(new Date(2027, 0, 2 + n, 20, 30))).toBe('night');
  });
});

describe('the choice', () => {
  let db: JournalDB;
  beforeEach(() => { db = new JournalDB(`backgrounds-${Math.random()}`); });
  afterEach(() => db.delete());
  const keep = (value: unknown) => db.settings.put({ key: 'scene', value });

  test('there are seven, and time of day is the one to begin with', async () => {
    expect(CHOICES.map((c) => c.name)).toEqual(['Time of day', 'Dawn', 'Sunny', 'Dusk', 'Snow', 'Starry night', 'Northern lights']);
    expect(await chosenBackground(db)).toBe('time');
  });
  test.each([
    ['dawn', 'dawn'], ['dusk', 'dusk'], ['night', 'night'], // Chosen before the backgrounds were free
    ['green', 'time'], ['blue', 'time'], ['white', 'time'], ['rain', 'time'], // Gone
    ['volcano', 'time'], [7, 'time'], [{ not: 'a name' }, 'time'], [null, 'time'],
  ])('a garden that was kept as %j is now %s', async (was, now) => {
    await keep(was);
    await db.settings.bulkPut([{ key: 'scenes', value: ['green', 'dawn'] }, { key: 'reminder', value: '21:00' }]);
    expect(await chosenBackground(db)).toBe(now);
    expect((await db.settings.get('reminder'))?.value).toBe('21:00');
  });
  test.each(['time', 'dawn', 'sunny', 'dusk', 'snow', 'night', 'lights'] as const)('%s is still chosen after closing the app', async (id) => {
    await chooseBackground(id, db);
    db.close();
    db = new JournalDB(db.name);
    expect(await chosenBackground(db)).toBe(id);
  });
  test('a chosen background shows at any hour, and time of day follows the clock', () => {
    expect(shown('sunny', at('2027-01-02', '23:00'))).toBe('sunny');
    expect(shown('night', at('2027-01-02', '12:00'))).toBe('night');
    expect(shown('time', at('2027-01-02', '12:00'))).toBe('snow');
  });
  test('nothing about it is written into a page, so the copy in Google Drive stays as it is', async () => {
    await putEntry('2026-12-30', { status: 'saved', feeling_id: 'sad', line_text: 'x' }, db);
    const before = await db.entries.toArray();
    await chooseBackground('snow', db);
    expect(await db.entries.toArray()).toEqual(before);
  });
});

describe('flowers and words stay easy to see', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  const list = (rule: RegExp) => Object.fromEntries([...css.match(rule)![1]!.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
  const petals = [...css.matchAll(/^\.f-(?!none)(\w+) \{ --a: (#[0-9a-f]{6}); --b: (#[0-9a-f]{6})/gm)].map((m) => [m[1]!, m[2]!, m[3]!] as const);
  const WORDS = '#f7f1e3', QUIET_WORDS = '#c4d1bf';

  test.each(BACKGROUNDS.map((b) => b.id).filter((id) => id !== 'sunny'))('%s', (id) => {
    const c = list(new RegExp(`\\[data-sky='${id}'\\] \\{([^}]*)\\}`));
    expect(petals).toHaveLength(10);
    expect(contrast(WORDS, c['grass']!), 'the line on the grass').toBeGreaterThan(7);
    expect(contrast(WORDS, c['green-low']!), 'the line under the card').toBeGreaterThan(7);
    // Everything behind the flowers and the date. What lies under it, the glow and the hills, is lower than any flower.
    const behind = ['green', 'sky-2', 'sky-3', 'sky-4', ...(id === 'lights' ? ['veil'] : [])];
    for (const sky of behind) {
      expect(contrast(WORDS, c[sky]!), `the date on ${sky}`).toBeGreaterThan(7);
      expect(contrast(QUIET_WORDS, c[sky]!), `the line on ${sky}`).toBeGreaterThan(4.5);
      for (const [name, petal] of petals) expect(contrast(petal, c[sky]!), `${name} on ${sky}`).toBeGreaterThanOrEqual(3);
    }
  });

  test('no two flowers have the same colors', () => {
    for (const [i, [name, ...one]] of petals.entries()) for (const [other, ...two] of petals.slice(i + 1)) expect(Math.max(...one.map((petal, n) => apart(petal, two[n]!))), `${name} and ${other}`).toBeGreaterThan(0.06);
  });

  /** How different two colours look, as a distance in OKLab. About 0.02 is the least an eye can see. */
  const apart = (one: string, two: string) => {
    const lab = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459949 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
    };
    const b = lab(two);
    return Math.hypot(...lab(one).map((v, i) => v - b[i]!));
  };
  test('sunny is a light blue, so its words are whiter, and every petal is a clearly different color', () => {
    const c = list(/\[data-sky='sunny'\] \{([^}]*)\}/);
    expect(light(c['green']!), 'lighter than an evening').toBeGreaterThan(0.12);
    expect(light(c['sky-4']!), 'lightest above the hills').toBeGreaterThan(light(c['green']!) * 1.5);
    for (const words of [c['on-green']!, c['on-green-soft']!]) {
      for (const ground of ['grass', 'green-low']) expect(contrast(words, c[ground]!), ground).toBeGreaterThan(7);
      for (const sky of ['green', 'sky-2', 'sky-3']) expect(contrast(words, c[sky]!), `small words on ${sky}`).toBeGreaterThan(4.5);
      // Only large words are ever in front of these. The browser tests measure it.
      for (const sky of ['sky-4', 'cloud']) expect(contrast(words, c[sky]!), `large words on ${sky}`).toBeGreaterThan(3);
    }
    // Every flower is drawn the same way, so none gets an outline to stand out. Its own colors do it.
    for (const [name, ...colors] of petals) for (const petal of colors) for (const sky of ['green', 'sky-2', 'sky-3', 'sky-4', 'cloud', 'cloud-low']) expect(apart(petal, c[sky]!), `${name} on ${sky}`).toBeGreaterThan(0.14);
  });
  test('the month summary has small words all over the sky, so sunny is deeper there', () => {
    const c = { ...list(/\[data-sky='sunny'\] \{([^}]*)\}/), ...list(/\.recap\[data-sky='sunny'\] \{([^}]*)\}/) };
    for (const sky of ['green', 'sky-2', 'sky-3', 'sky-4']) {
      expect(contrast(c['on-green-soft']!, c[sky]!), `small words on ${sky}`).toBeGreaterThan(4.5);
      for (const [name, ...colors] of petals) for (const petal of colors) expect(apart(petal, c[sky]!), `${name} on ${sky}`).toBeGreaterThan(0.14);
    }
  });
});

describe('the drawings', () => {
  const sizes = [[320, 500, 380], [390, 400, 340], [1000, 1000, 820], [84, 60, 50]] as const;
  const numbers = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

  test('are the same each time, and fill their place at any size', () => {
    for (const [w, , ground] of sizes) {
      const sky = paintSky(w, ground);
      expect(paintSky(w, ground)).toEqual(sky);
      for (const d of [...sky.bands, ...sky.hills]) { expect(d.startsWith('M0 ')).toBe(true); expect(d).toContain(` ${w} `); expect(d).not.toContain('NaN'); }
      const stars = starsOf(w, ground);
      expect(starsOf(w, ground)).toEqual(stars);
      expect(stars.length).toBeGreaterThan(5);
      for (const s of stars) { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.x).toBeLessThanOrEqual(w); expect(s.y).toBeLessThan(ground); }
    }
  });
  test('no star stands behind a word, and the sky beside the words keeps its stars', () => {
    const words = [{ left: 24, top: 40, right: 190, bottom: 110 }, { left: 24, top: 130, right: 200, bottom: 190 }];
    const stars = starsOf(390, 340, words), behind = (s: { x: number; y: number }) => words.some((a) => s.x > a.left - 6 && s.x < a.right + 6 && s.y > a.top - 6 && s.y < a.bottom + 6);
    expect(starsOf(390, 340).some(behind)).toBe(true);
    expect(stars.some(behind)).toBe(false);
    expect(stars.filter((s) => s.x > 210 && s.y < 190).length).toBeGreaterThan(8);
  });
  test('clouds drift around without a seam, and stay above the glow', () => {
    for (const [w, , ground] of sizes) {
      const rows = cloudsOf(w, ground);
      expect(cloudsOf(w, ground)).toEqual(rows);
      expect(rows.length).toBeGreaterThan(1);
      for (const row of rows) {
        // It moves by one whole period, and the drawing is long enough to fill the sky all the way.
        expect(row.period).toBeGreaterThanOrEqual(w);
        expect(row.width).toBeGreaterThanOrEqual(w + row.period);
        expect(row.top).toBeGreaterThanOrEqual(0);
        expect(row.top + row.height).toBeLessThanOrEqual(ground * 0.82);
        expect(numbers(row.d).every(Number.isFinite)).toBe(true);
        // Each round top: where it starts, and how high it goes from there. None is cut off.
        for (const [, y, tall] of row.d.matchAll(/M-?[\d.]+ (-?[\d.]+)A[\d.]+ ([\d.]+) 0 0 1 -?[\d.]+ -?[\d.]+Z/g)) expect(Number(y) - Number(tall)).toBeGreaterThanOrEqual(-0.2);
      }
    }
  });
  test('no cloud passes behind small words, and the low, lighter ones pass behind no words at all', () => {
    const line = (top: number, tall: number) => ({ left: 24, right: 200, top, bottom: top + tall });
    const opening = [line(36, 46), line(82, 46), line(130, 24), line(154, 24)], finished = [line(31, 28)], large = [0.05, 0.25, 0.45, 0.65].map((at) => line(340 * at, 60)), tiny = Array.from({ length: 11 }, (_, i) => line(20 + i * 26, 24));
    for (const words of [opening, finished, large, tiny]) for (const row of cloudsOf(390, 340, words)) for (const a of words) {
      if (row.kind === 'high' && a.bottom - a.top >= 28) continue;
      expect(row.top + row.height <= a.top || row.top >= a.bottom, `${row.kind} clouds and the words at ${a.top}`).toBe(true);
    }
    expect(cloudsOf(390, 340, opening).map((r) => r.kind)).toEqual(['high', 'low']);
    expect(cloudsOf(390, 340, finished).map((r) => r.kind)).toEqual(['high', 'low']);
    expect(cloudsOf(390, 340, tiny)).toEqual([]);
    // Small letters can stand on a tall line, as the ones after Amen do. Their own size decides.
    const after = { ...line(118, 28), letters: 19 };
    for (const row of cloudsOf(390, 675, [line(40, 80), after])) expect(row.top + row.height <= after.top || row.top >= after.bottom, `${row.kind} clouds and the words after Amen`).toBe(true);
    // Words on the grass are not in front of the sky.
    expect(cloudsOf(390, 340, [...finished, line(350, 50), line(410, 24)])).toEqual(cloudsOf(390, 340, finished));
  });
  test('snow falls in front of the whole sky, and is the same again after one step', () => {
    for (const [w, , ground] of sizes) for (const layer of flakesOf(w, ground)) {
      const dots = [...layer.d.matchAll(/M(-?[\d.]+) (-?[\d.]+)h0/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      expect(dots.length).toBeGreaterThan(5);
      expect(layer.height).toBeGreaterThanOrEqual(ground + layer.step);
      const first = dots.filter(([, y]) => y < layer.step);
      for (const [x, y] of first) expect(dots.some(([x2, y2]) => x2 === x && Math.abs(y2 - y - layer.step) < 0.11), `${x} ${y}`).toBe(true);
    }
  });
  test('northern lights hang in the sky, above the glow', () => {
    for (const [w, , ground] of sizes) {
      const veils = auroraOf(w, ground);
      expect(auroraOf(w, ground)).toEqual(veils);
      expect(veils.length).toBeGreaterThan(1);
      for (const veil of veils) for (const d of veil.folds) expect(numbers(d).every(Number.isFinite)).toBe(true);
    }
  });
});

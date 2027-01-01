import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { JournalDB, putEntry, trashEntry } from '../../src/lib/db';
import { SCENES, chooseScene, keepScenes, nextScene, paintSky, rainOf, starsOf } from '../../src/lib/scenes';

describe('which scenes are open', () => {
  let db: JournalDB;
  beforeEach(() => { db = new JournalDB(`scenes-${Math.random()}`); });
  afterEach(() => db.delete());
  const open = async (days: number) => (await keepScenes(days, db)).open;

  test('each one opens on its day', async () => {
    expect(SCENES.map((s) => [s.id, s.days])).toEqual([['green', 0], ['dawn', 3], ['blue', 7], ['dusk', 14], ['rain', 21], ['white', 30], ['night', 40]]);
    expect(await open(0)).toEqual(['green']);
    expect(await open(2)).toEqual(['green']);
    expect(await open(3)).toEqual(['green', 'dawn']);
    expect(await open(13)).toEqual(['green', 'dawn', 'blue']);
    expect(await open(400)).toEqual(SCENES.map((s) => s.id));
  });
  test('once open it stays open, with fewer pages and after closing the app', async () => {
    await open(14);
    expect(await open(1)).toEqual(['green', 'dawn', 'blue', 'dusk']);
    await chooseScene('dusk', db);
    db.close();
    db = new JournalDB(db.name);
    expect(await keepScenes(0, db)).toEqual({ open: ['green', 'dawn', 'blue', 'dusk'], chosen: 'dusk' });
  });
  test('the green garden is there from the start, and a closed scene cannot be chosen', async () => {
    expect((await keepScenes(40, db)).chosen).toBe('green');
    await db.settings.clear();
    await chooseScene('night', db);
    expect((await keepScenes(5, db)).chosen).toBe('green');
  });
  test('settings it does not understand change nothing else', async () => {
    await db.settings.bulkPut([{ key: 'scenes', value: ['dawn', 'volcano', 7] }, { key: 'scene', value: { not: 'a name' } }, { key: 'reminder', value: '21:00' }]);
    expect(await keepScenes(0, db)).toEqual({ open: ['green', 'dawn'], chosen: 'green' });
    expect((await db.settings.get('reminder'))?.value).toBe('21:00');
  });
  test('nothing about scenes is written into a page, so the copy in Google Drive stays as it is', async () => {
    await putEntry('2026-12-30', { status: 'saved', feeling_id: 'sad', line_text: 'x' }, db);
    const before = await db.entries.toArray();
    await keepScenes(40, db);
    await chooseScene('rain', db);
    expect(await db.entries.toArray()).toEqual(before);
    await trashEntry('2026-12-30', db);
    expect(await open(0)).toHaveLength(SCENES.length);
  });
  test('the next one is named until all are open', () => {
    expect(nextScene(['green'])?.id).toBe('dawn');
    expect(nextScene(['green', 'dawn', 'blue'])?.id).toBe('dusk');
    expect(nextScene(SCENES.map((s) => s.id))).toBeUndefined();
  });
});

describe('flowers and words stay easy to see', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  const list = (rule: RegExp) => Object.fromEntries([...css.match(rule)![1]!.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
  const petals = [...css.matchAll(/^\.f-(?!none)(\w+) \{ --a: (#[0-9a-f]{6})/gm)].map((m) => [m[1]!, m[2]!] as const);
  const WORDS = '#f7f1e3';

  test.each(SCENES.filter((s) => s.painted).map((s) => s.id))('%s', (id) => {
    const c = list(new RegExp(`\\[data-scene='${id}'\\] \\{([^}]*)\\}`));
    expect(contrast(WORDS, c['green']!), 'the date on the sky').toBeGreaterThan(7);
    expect(contrast(WORDS, c['grass']!), 'the line on the grass').toBeGreaterThan(7);
    expect(petals).toHaveLength(10);
    // The sky behind the flowers. The glow under it is lower than any flower.
    for (const sky of ['green', 'sky-2', 'sky-3', 'sky-4']) for (const [name, petal] of petals) expect(contrast(petal, c[sky]!), `${name} on ${sky}`).toBeGreaterThanOrEqual(3);
  });
});

test('the sky is drawn the same each time, and fills its place at any size', () => {
  for (const [w, h, ground] of [[320, 500, 380], [1000, 1000, 820], [80, 56, 44]] as const) {
    const sky = paintSky(w, ground);
    expect(paintSky(w, ground)).toEqual(sky);
    for (const d of [...sky.bands, ...sky.hills]) { expect(d.startsWith('M0 ')).toBe(true); expect(d).toContain(` ${w} `); expect(d).not.toContain('NaN'); }
    const stars = starsOf(w, ground), rain = rainOf(w, h);
    expect(stars.length).toBeGreaterThan(5);
    for (const s of stars) { expect(s.x).toBeGreaterThanOrEqual(0); expect(s.x).toBeLessThanOrEqual(w); expect(s.y).toBeLessThan(ground); }
    expect(rain.near.length).toBeGreaterThan(0);
  }
});

import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FEELINGS, loadPrayers, prayerById, type Prayer } from '../../src/lib/content';
import { JournalDB, prayerFor, putEntry } from '../../src/lib/db';
import { opened, prayersOf } from '../../src/lib/order';

const first = async (feeling = 'sad') => (await loadPrayers()).find((p) => p.feeling_id === feeling && !p.retired)!;
const words = (p: { body: string[] }) => p.body.join(' ');

describe('the prayers of a day', () => {
  it('are the one for the feeling, the Our Father, three Hail Marys and the Glory Be', async () => {
    const own = await first(), all = prayersOf(own);
    expect(all.map((p) => p.title)).toEqual([own.title, 'Our Father', 'Hail Mary', 'Hail Mary', 'Hail Mary', 'Glory Be']);
    expect(all[0]!.body).toBe(own.body);
    expect(all[0]!.source).toBe(own.source);
    expect(all.slice(2, 5).map((p) => p.note)).toEqual(['1 of 3', '2 of 3', '3 of 3']);
  });

  it('have the Our Father word for word as Zach approved it', async () => {
    expect(prayersOf(await first())[1]!.body).toEqual([
      'Our Father, who art in heaven, hallowed be Thy name:',
      'Thy kingdom come; Thy will be done on earth as it is in heaven.',
      'Give us this day our daily bread; and forgive us our trespasses as we forgive those who trespass against us:',
      'and lead us not into temptation, but deliver us from evil.',
    ]);
  });

  it('open the big flower with the Our Father, a rose with each Hail Mary, and the rest with Amen', async () => {
    const all = prayersOf(await first());
    expect(all.map((_, said) => opened(all, said))).toEqual([[], [], ['line'], ['line', 0], ['line', 0, 1], ['line', 0, 1, 2]]);
    expect(opened(all, all.length)).toEqual(['line', 0, 1, 2, 'glory']);
  });

  it('never hold the same prayer twice, whatever the feeling', async () => {
    const own = (await loadPrayers()).filter((p) => !p.retired);
    for (const p of own) expect(prayersOf(p).filter((q) => words(q) === words(p)), p.id).toHaveLength(1);
  });
});

describe('the Our Father as a prayer for Angry', () => {
  let db: JournalDB;
  beforeEach(() => { db = new JournalDB(`order-${Math.random()}`); });
  afterEach(() => db.delete());

  it('is retired and never deleted, so older pages still show it', async () => {
    await loadPrayers();
    expect(prayerById('our-father')).toMatchObject({ feeling_id: 'angry', title: 'The Our Father', source: 'Baltimore Catechism No. 2, 1885', retired: true });
  });

  it('is not picked any more, through all 100 others and around again', async () => {
    const seen: string[] = [];
    for (let n = 0; n < 102; n++) {
      const day = new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10), p = await prayerFor(undefined, 'angry', day, db);
      await putEntry(day, { feeling_id: 'angry', line_text: 'x', prayer_id: p.id, status: 'saved', prayed: true }, db);
      seen.push(p.id);
    }
    expect(seen).not.toContain('our-father');
    expect(new Set(seen).size).toBe(100);
    expect(seen.slice(100)).toEqual(seen.slice(0, 2));
  });

  it('leaves a page that was begun with it before, and that page gets another', async () => {
    const begun = await putEntry('2027-01-02', { feeling_id: 'angry', line_text: 'x', prayer_id: 'our-father' }, db);
    const p = await prayerFor(begun, 'angry', '2027-01-02', db);
    expect(p).toMatchObject({ feeling_id: 'angry', retired: false });
  });

  it('a page keeps its prayer until the feeling changes', async () => {
    const own = (await loadPrayers()).filter((p) => p.feeling_id === 'sad')[7]!;
    const begun = await putEntry('2027-01-02', { feeling_id: 'sad', line_text: 'x', prayer_id: own.id }, db);
    expect((await prayerFor(begun, 'sad', '2027-01-02', db)).id).toBe(own.id);
    expect((await prayerFor(begun, 'tired', '2027-01-02', db)).feeling_id).toBe('tired');
  });
});

it('there are 100 prayers for each feeling, 900 in all, and the retired Our Father', async () => {
  const all: Prayer[] = await loadPrayers(), own = (id: string) => all.filter((p) => p.feeling_id === id && !p.retired).length;
  expect(FEELINGS.map((f) => own(f.id))).toEqual(FEELINGS.map(() => 100));
  expect(all.filter((p) => p.retired).map((p) => p.id)).toEqual(['our-father']);
  expect(all).toHaveLength(901);
});

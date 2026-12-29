import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { JournalDB, getEntry, putDraft, putEntry, type Entry } from '../../src/lib/db';
import { joinIn, merge, parseCopy } from '../../src/lib/drive';

let db: JournalDB;
let n = 0;
beforeEach(() => { db = new JournalDB(`drive-${n++}`); });
const page = (day: string, more: Partial<Entry> = {}): Entry =>
  ({ id: `${day}-${more.updated_at ?? 1}`, entry_date: day, feeling_id: 'grateful', prayer_id: null, line_text: 'A line', status: 'saved', prayed: true, created_at: 1, updated_at: 1, ...more });
const file = (entries: unknown, more = {}) => JSON.stringify({ app: 'little-amen', version: 1, entries, ...more });

describe('joining two copies', () => {
  it('keeps every day from both', () => {
    expect(merge([page('2026-12-28')], [page('2026-12-27'), page('2026-12-29')]).map((e) => e.entry_date)).toEqual(['2026-12-27', '2026-12-28', '2026-12-29']);
  });
  it('keeps the later finished page, whichever side it is on', () => {
    const a = page('2026-12-28', { updated_at: 5 }), b = page('2026-12-28', { updated_at: 9 });
    expect(merge([a], [b])).toEqual([b]);
    expect(merge([b], [a])).toEqual([b]);
  });
  it('never lets a newer draft replace a finished page', () => {
    const done = page('2026-12-28'), draft = page('2026-12-28', { status: 'draft', updated_at: 99 });
    expect(merge([draft], [done])).toEqual([done]);
  });
  it('brings pages in once, and swaps a page for the same day', async () => {
    await putEntry('2026-12-28', { line_text: 'Half a tho' }, db);
    const copy = [page('2026-12-27'), page('2026-12-28')];
    expect((await joinIn(copy, db)).brought).toBe(2);
    expect((await joinIn(copy, db)).brought).toBe(0);
    expect(await db.entries.count()).toBe(2);
    await putDraft('2026-12-28', { line_text: 'Half a thought' }, db);
    expect((await getEntry('2026-12-28', db))?.line_text).toBe('A line');
  });
});

describe('reading the copy in Google Drive', () => {
  it('accepts its own file and drops unknown fields', () => {
    expect(parseCopy(file([{ ...page('2026-12-28'), extra: '<script>' }]))).toEqual([page('2026-12-28')]);
  });
  it.each([
    ['not JSON', 'oops'], ['null', 'null'], ['another app', file([], { app: 'x' })], ['a newer version', file([], { version: 2 })],
    ['a bad date', file([page('2026-13-45')])], ['a line too long', file([page('2026-12-28', { line_text: 'x'.repeat(201) })])],
    ['an unknown feeling', file([{ ...page('2026-12-28'), feeling_id: 'constructor' }])], ['a missing entry', file([null])],
  ])('refuses %s', (_, json) => expect(() => parseCopy(json)).toThrow());
});

import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JournalDB, changeLine, clearOldTrash, getEntry, getJournal, putDraft, putEntry, restoreEntry, trashEntry, type Entry } from '../../src/lib/db';
import { joinIn, parseCopy } from '../../src/lib/drive';

const DAY = '2026-12-20', HOUR = 3_600_000, T0 = Date.parse('2026-12-31T10:00:00');
let n = 0;
/** Moves the clock to this many days after the start. */
const at = (days: number) => vi.setSystemTime(T0 + days * 24 * HOUR);
const phone = () => new JournalDB(`trash-${n++}`);
const finish = (d: JournalDB, line = 'A line', day = DAY) => putEntry(day, { feeling_id: 'sad', prayer_id: 'p1', line_text: line, status: 'saved', prayed: true }, d);
const line = async (d: JournalDB, day = DAY) => (await getEntry(day, d))?.line_text;
const trash = async (d: JournalDB) => (await getJournal('2027-12-31', d)).trash;
const words = async (d: JournalDB) => (await trash(d)).map((e) => e.line_text);

/** Google Drive's file, written and read the way the app does it. */
let cloud: string;
async function sync(d: JournalDB) {
  const { all } = await joinIn(parseCopy(cloud), d);
  cloud = JSON.stringify({ app: 'little-amen', version: 1, entries: all });
}
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at(0); cloud = JSON.stringify({ app: 'little-amen', version: 1, entries: [] }); });
afterEach(() => vi.useRealTimers());

describe('the trash on one device', () => {
  it('hides a deleted page and keeps it whole', async () => {
    const d = phone(), page = await finish(d);
    await trashEntry(DAY, d);
    expect(await getEntry(DAY, d)).toBeUndefined();
    expect((await getJournal('2027-12-31', d)).entries).toEqual([]);
    expect(await trash(d)).toEqual([{ ...page, deleted_at: T0, updated_at: expect.any(Number) }]);
  });
  it('restores a page exactly as it was', async () => {
    const d = phone(), page = await finish(d);
    await trashEntry(DAY, d);
    at(29);
    expect(await restoreEntry(DAY, d)).toEqual({ ...page, updated_at: T0 + 29 * 24 * HOUR });
    expect(await getEntry(DAY, d)).not.toHaveProperty('deleted_at');
    expect(await trash(d)).toEqual([]);
  });
  it('shows the page deleted last first', async () => {
    const d = phone();
    for (const [i, day] of ['2026-12-03', '2026-12-01', '2026-12-02'].entries()) { await finish(d, day, day); at(i); await trashEntry(day, d); }
    expect(await words(d)).toEqual(['2026-12-02', '2026-12-01', '2026-12-03']);
  });
  it('removes the words, the feeling and the prayer for good after 30 days, and no sooner', async () => {
    const d = phone();
    await finish(d, 'Secret words');
    await trashEntry(DAY, d);
    at(29.9);
    await clearOldTrash(d);
    expect(await words(d)).toEqual(['Secret words']);
    at(30);
    expect(await words(d)).toEqual([]); // Gone from the list at once, even before the clearing has run.
    await clearOldTrash(d);
    const left = JSON.stringify(await d.entries.toArray());
    expect(left).not.toMatch(/Secret|sad|p1/);
    await expect(restoreEntry(DAY, d)).rejects.toThrow();
  });
  it('refuses to delete a page that is not there, and a draft', async () => {
    const d = phone();
    await expect(trashEntry(DAY, d)).rejects.toThrow();
    await putDraft(DAY, { line_text: 'Half' }, d);
    await expect(trashEntry(DAY, d)).rejects.toThrow();
    expect(await line(d)).toBe('Half');
  });
  it('answers a second tap, or a second tab, with what is already done', async () => {
    const d = phone();
    await finish(d);
    const [one, two] = await Promise.all([trashEntry(DAY, d), trashEntry(DAY, d)]);
    expect(two).toEqual(one);
    expect(await words(d)).toEqual(['A line']);
    const [back, again] = await Promise.all([restoreEntry(DAY, d), restoreEntry(DAY, d)]);
    expect(again).toEqual(back);
    expect(await line(d)).toBe('A line');
  });
});

describe('writing again on a day that is in the trash', () => {
  it('keeps the old page in the trash until the new one is finished', async () => {
    const d = phone();
    await finish(d, 'Old');
    await trashEntry(DAY, d);
    await putDraft(DAY, { line_text: 'New, half' }, d);
    expect(await line(d)).toBe('New, half');
    expect(await words(d)).toEqual(['Old']);
    await finish(d, 'New');
    expect(await line(d)).toBe('New');
    expect(await words(d)).toEqual([]);
    expect(await d.entries.count()).toBe(1);
  });
  it('can still restore the old page instead', async () => {
    const d = phone();
    await finish(d, 'Old');
    await trashEntry(DAY, d);
    await putDraft(DAY, { line_text: 'New, half' }, d);
    expect(await restoreEntry(DAY, d)).toMatchObject({ line_text: 'Old', status: 'saved' });
    expect(await line(d)).toBe('Old');
    expect(await d.entries.count()).toBe(1);
  });
  it('clears an old page behind a draft too', async () => {
    const d = phone();
    await finish(d, 'Secret words');
    await trashEntry(DAY, d);
    await putDraft(DAY, { line_text: 'New, half' }, d);
    at(31);
    await clearOldTrash(d);
    expect(JSON.stringify(await d.entries.toArray())).not.toMatch(/Secret|sad/);
    expect(await line(d)).toBe('New, half');
  });
});

describe('the trash across devices', () => {
  /** Two phones that both have the page. */
  async function pair(text = 'A line') {
    const a = phone(), b = phone();
    await finish(a, text);
    await sync(a); await sync(b);
    expect(await line(b)).toBe(text);
    at(1);
    return { a, b };
  }
  it('deletes on the other phone, where it can be restored for both', async () => {
    const { a, b } = await pair();
    await trashEntry(DAY, a);
    await sync(a); await sync(b);
    expect(await line(b)).toBeUndefined();
    expect(await words(b)).toEqual(['A line']);
    at(2);
    await restoreEntry(DAY, b);
    await sync(b); await sync(a);
    expect(await line(a)).toBe('A line');
    expect(await words(a)).toEqual([]);
  });
  it('never brings a deleted page back from an old copy', async () => {
    const { a, b } = await pair();
    const old = cloud;
    await trashEntry(DAY, a);
    cloud = old; // The deletion never reached Google Drive.
    await sync(a);
    expect(await line(a)).toBeUndefined();
    await sync(b); await sync(a);
    expect([await line(a), await line(b)]).toEqual([undefined, undefined]);
  });
  it('never brings it back from a phone that was off for months, and removes the words there too', async () => {
    const { a, b } = await pair('Secret words');
    await trashEntry(DAY, a);
    await sync(a);
    at(90);
    await clearOldTrash(a);
    await sync(a);
    expect(cloud).not.toMatch(/Secret|sad|p1/);
    await sync(b);
    expect(await line(b)).toBeUndefined();
    expect(JSON.stringify(await b.entries.toArray())).not.toMatch(/Secret|sad|p1/);
    await sync(a); await sync(phone());
    expect(await line(a)).toBeUndefined();
    expect(cloud).not.toContain('Secret');
  });
  it('clears the words from Google Drive even when only one phone is ever opened', async () => {
    const a = phone();
    await finish(a, 'Secret words');
    await trashEntry(DAY, a);
    await sync(a);
    expect(cloud).toContain('Secret words');
    at(31);
    await sync(a);
    expect(cloud).not.toContain('Secret words');
  });
  it('keeps a page restored in time, even when the other phone has already cleared it', async () => {
    const { a, b } = await pair();
    await trashEntry(DAY, a);
    await sync(a); await sync(b);
    at(30);
    await restoreEntry(DAY, a); // On day 29 of its 30, without a connection.
    at(40);
    await clearOldTrash(b);
    await sync(b); await sync(a); await sync(b);
    expect([await line(a), await line(b)]).toEqual(['A line', 'A line']);
  });
  it('deletes a page that was written on a phone whose clock runs ahead', async () => {
    const a = phone(), b = phone();
    vi.setSystemTime(T0 + 5 * HOUR);
    await finish(b);
    vi.setSystemTime(T0);
    await sync(b); await sync(a);
    await trashEntry(DAY, a);
    await sync(a); await sync(b);
    expect([await line(a), await line(b)]).toEqual([undefined, undefined]);
    await restoreEntry(DAY, a);
    await sync(a); await sync(b);
    expect([await line(a), await line(b)]).toEqual(['A line', 'A line']);
  });
  it('keeps a change made after the deletion, because the later one wins', async () => {
    const { a, b } = await pair();
    await trashEntry(DAY, a);
    at(2);
    await putEntry(DAY, { line_text: 'Changed later' }, b);
    await sync(a); await sync(b); await sync(a);
    expect([await line(a), await line(b)]).toEqual(['Changed later', 'Changed later']);
  });
  it('never takes away a line that is being written when a deletion arrives', async () => {
    const a = phone(), b = phone();
    await finish(a, 'Old');
    await trashEntry(DAY, a);
    await putDraft(DAY, { line_text: 'Being written' }, b);
    await sync(a); await sync(b);
    expect(await line(b)).toBe('Being written');
    expect(await words(b)).toEqual(['Old']);
    await putDraft(DAY, { line_text: 'Being written still' }, b);
    expect(await line(b)).toBe('Being written still');
    at(1);
    await finish(b, 'Written');
    await sync(b); await sync(a);
    expect(await line(a)).toBe('Written');
    expect(await words(a)).toEqual([]);
  });
  it('tells Google Drive about a deletion even while a new line for that day is half-written', async () => {
    const { a, b } = await pair();
    await trashEntry(DAY, a);
    await putDraft(DAY, { line_text: 'New, half' }, a);
    await sync(a); await sync(b);
    expect(await line(b)).toBeUndefined();
    expect(cloud).not.toContain('New, half');
    expect(await line(a)).toBe('New, half');
    await sync(a);
    expect(await line(a)).toBe('New, half');
  });
  it('is level after one round, so nothing is sent again and again', async () => {
    const { a, b } = await pair();
    await trashEntry(DAY, a);
    await putDraft(DAY, { line_text: 'New, half' }, a);
    await sync(a); await sync(b);
    const level = cloud;
    expect((await joinIn(parseCopy(cloud), a)).brought).toBe(0);
    expect((await joinIn(parseCopy(cloud), b)).brought).toBe(0);
    await sync(a); await sync(b);
    expect(cloud).toBe(level);
  });
});

describe('changing a line', () => {
  it('changes only the words', async () => {
    const d = phone(), page = await finish(d, 'Before');
    at(1);
    expect(await changeLine(page, 'After', d)).toEqual({ ...page, line_text: 'After', updated_at: T0 + 24 * HOUR });
  });
  it('keeps the page when it was deleted on another phone meanwhile', async () => {
    const d = phone(), page = await finish(d, 'Before');
    await trashEntry(DAY, d);
    const kept: Entry = await changeLine(page, 'After', d);
    expect(kept).toMatchObject({ status: 'saved', line_text: 'After', feeling_id: 'sad', prayer_id: 'p1' });
    expect(kept).not.toHaveProperty('deleted_at');
    expect(await line(d)).toBe('After');
    expect(await words(d)).toEqual([]);
  });
});

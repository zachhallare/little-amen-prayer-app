import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { FEELINGS, PRAYERS } from '../../src/lib/content';
import { daysIn, fullDay, shiftDay, shiftMonth, toDay } from '../../src/lib/dates';
import { JournalDB, getEntry, pickPrayer, putEntry } from '../../src/lib/db';

let db: JournalDB;
let n = 0;
beforeEach(() => { db = new JournalDB(`test-${n++}`); });

describe('dates', () => {
  it('uses the local calendar day, even just before midnight', () => {
    expect(toDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
  it('crosses years and leap days', () => {
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDay('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('moves between months across years, and knows leap years', () => {
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(daysIn('2028-02')).toHaveLength(29);
    expect(daysIn('2026-12').at(-1)).toBe('2026-12-31');
  });
  it('says the year only when it is not this one', () => {
    expect(fullDay('2026-12-29', '2026-12-31')).toBe('Tuesday, December 29');
    expect(fullDay('2026-12-29', '2027-01-01')).toBe('Tuesday, December 29, 2026');
  });
});

describe('prayers', () => {
  it('has five for each feeling, with sources and no stray characters', () => {
    for (const f of FEELINGS) expect(PRAYERS.filter((p) => p.feeling_id === f.id)).toHaveLength(5);
    expect(new Set(PRAYERS.map((p) => p.id)).size).toBe(FEELINGS.length * 5);
    for (const p of PRAYERS) {
      expect(p.source && p.rights_basis).toBeTruthy();
      for (const line of p.body) expect(line).toMatch(/^[A-Za-z][A-Za-z ,.;:!?'-]+$/);
    }
  });
});

describe('entries', () => {
  it('keeps one entry per day and updates it in place', async () => {
    const a = await putEntry('2026-12-29', { line_text: 'First' }, db);
    const b = await putEntry('2026-12-29', { status: 'saved' }, db);
    expect(b).toMatchObject({ id: a.id, line_text: 'First', status: 'saved' });
    expect(await db.entries.count()).toBe(1);
  });
  it('survives closing and reopening the database', async () => {
    await putEntry('2026-12-29', { line_text: 'Still here' }, db);
    db.close();
    expect((await getEntry('2026-12-29', new JournalDB(db.name)))?.line_text).toBe('Still here');
  });
  it('refuses a line that is too long and leaves the old one alone', async () => {
    await putEntry('2026-12-29', { line_text: 'Short' }, db);
    await expect(putEntry('2026-12-29', { line_text: 'x'.repeat(201) }, db)).rejects.toThrow();
    expect((await getEntry('2026-12-29', db))?.line_text).toBe('Short');
  });
  it('hides trashed entries and does not overwrite them', async () => {
    const e = await putEntry('2026-12-29', { line_text: 'Trashed' }, db);
    await db.entries.update(e.id, { deleted_at: 1 });
    expect(await getEntry('2026-12-29', db)).toBeUndefined();
    await expect(putEntry('2026-12-29', { line_text: 'New' }, db)).rejects.toThrow(/trash/);
  });
});

describe('choosing a prayer', () => {
  it('shows all five before repeating, then the one seen longest ago', async () => {
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const day = shiftDay('2026-12-01', i);
      const p = await pickPrayer('sad', day, db);
      await putEntry(day, { feeling_id: 'sad', prayer_id: p.id }, db);
      seen.push(p.id);
    }
    expect(new Set(seen.slice(0, 5)).size).toBe(5);
    expect(seen[5]).toBe(seen[0]);
  });
});

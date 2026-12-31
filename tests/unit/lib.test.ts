import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { FEELINGS, loadPrayers } from '../../src/lib/content';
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
  it('has the same number for each feeling, in tens up to 100, with sources and no stray characters', async () => {
    const prayers = await loadPrayers();
    const each = prayers.filter((p) => !p.retired).length / FEELINGS.length;
    expect(each % 10).toBe(0);
    expect(each).toBeLessThanOrEqual(100);
    for (const f of FEELINGS) expect(prayers.filter((p) => p.feeling_id === f.id && !p.retired)).toHaveLength(each);
    expect(new Set(prayers.map((p) => p.id)).size).toBe(prayers.length);
    for (const p of prayers) {
      expect(p.source && p.rights_basis).toBeTruthy();
      for (const line of p.body) expect(line).toMatch(/^[A-Za-z][A-Za-z ,.;:!?'-]+$/);
    }
  });
  // Some psalms share a refrain of up to 16 words, so only a longer match counts.
  it('never repeats a passage', async () => {
    const seen = new Map<string, string>();
    for (const p of await loadPrayers()) {
      const words = p.body.join(' ').toLowerCase().replace(/[^a-z ]/g, '').split(/ +/);
      for (let i = 0; i + 20 <= words.length; i++) {
        const run = words.slice(i, i + 20).join(' ');
        expect(seen.get(run) ?? p.id, run).toBe(p.id);
        seen.set(run, p.id);
      }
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
});

describe('choosing a prayer', () => {
  it('shows every one before repeating, then the one seen longest ago', async () => {
    const seen: string[] = [], all = (await loadPrayers()).filter((p) => p.feeling_id === 'sad').length;
    for (let i = 0; i <= all; i++) {
      const day = shiftDay('2026-12-01', i);
      const p = await pickPrayer('sad', day, db);
      await putEntry(day, { feeling_id: 'sad', prayer_id: p.id }, db);
      seen.push(p.id);
    }
    expect(new Set(seen.slice(0, all)).size).toBe(all);
    expect(seen[all]).toBe(seen[0]);
  });
});

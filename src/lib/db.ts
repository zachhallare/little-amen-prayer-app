import Dexie, { type Table } from 'dexie';
import { loadPrayers, type FeelingId, type Prayer } from './content';

export const LINE_MAX = 200;
/** How long a deleted page can be restored. */
export const TRASH_DAYS = 30;
const DAY = 86_400_000;

export interface Entry {
  id: string;
  entry_date: string;
  feeling_id: FeelingId | null;
  prayer_id: string | null;
  line_text: string;
  status: 'draft' | 'saved';
  prayed: boolean;
  created_at: number;
  updated_at: number;
  /** Set when an entry is in the trash. Left out of live entries so the index stays small. */
  deleted_at?: number;
  /** Only on a draft: the deleted page of the same day. It stays in the trash until the draft is finished. */
  behind?: Entry;
}

export interface Setting {
  key: string;
  value: unknown;
}

export class JournalDB extends Dexie {
  entries!: Table<Entry, string>;
  settings!: Table<Setting, string>;

  constructor(name = 'little-amen') {
    super(name);
    // Never edit a released version. Add version(2) with an upgrade instead.
    this.version(1).stores({
      entries: 'id, &entry_date, [feeling_id+entry_date], deleted_at',
      settings: 'key',
    });
  }
}

/** In development, /app/?data=worst opens a separate made-up journal. The real one stays closed, and the live app has none of this. */
export const SAMPLES_ON = import.meta.env.DEV && new URLSearchParams(globalThis.location?.search).has('data');
export const db = SAMPLES_ON ? new JournalDB('little-amen-samples') : new JournalDB();

const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

export async function getEntry(day: string, d = db): Promise<Entry | undefined> {
  const e = await d.entries.where('entry_date').equals(day).first();
  return e?.deleted_at ? undefined : e;
}

/** The live pages up to `today`, and the pages that can still be restored, deleted last first. */
export async function getJournal(today: string, d = db): Promise<{ entries: Entry[]; trash: Entry[] }> {
  const all = await d.entries.toArray();
  return {
    entries: all.filter((e) => !e.deleted_at && e.entry_date <= today),
    trash: all.flatMap((e) => (e.deleted_at ? e : (e.behind ?? []))).filter((e) => !isEmptied(e) && !isOld(e)).sort((a, b) => b.deleted_at! - a.deleted_at!),
  };
}

type Change = Partial<Pick<Entry, 'feeling_id' | 'prayer_id' | 'line_text' | 'status' | 'prayed'>>;

/** Later than anything known about this day, so the newest change wins even when another phone's clock runs ahead. */
const later = (e?: Entry): number => Math.max(Date.now(), (e?.updated_at ?? 0) + 1, (e?.behind?.updated_at ?? 0) + 1);
const onDay = (day: string, d: JournalDB) => d.entries.where('entry_date').equals(day).first();

/** Puts one entry in the place of whatever the day held. */
async function swap(old: Entry | undefined, entry: Entry, d: JournalDB): Promise<Entry> {
  if (old && old.id !== entry.id) await d.entries.delete(old.id);
  await d.entries.put(entry);
  return entry;
}

const tooLong = (line: string | undefined) => (line !== undefined && line.length > LINE_MAX ? new Error(`A line holds up to ${LINE_MAX} characters`) : undefined);

/** Creates or updates the one entry for a day, in a single transaction. A deleted page of that day is replaced once the new one is finished. */
export async function putEntry(day: string, change: Change, d = db): Promise<Entry> {
  const wrong = tooLong(change.line_text);
  if (wrong) throw wrong;
  return d.transaction('rw', d.entries, async () => {
    const old = await onDay(day, d);
    const { behind, ...page }: Entry = old && !old.deleted_at ? old : {
      id: newId(),
      entry_date: day,
      feeling_id: null,
      prayer_id: null,
      line_text: '',
      status: 'draft',
      prayed: false,
      created_at: Date.now(),
      updated_at: 0,
      ...(old && { behind: old }),
    };
    // A page is made when it is finished, not when its line was begun. rainedOn in streak.ts counts on it.
    const finished = change.status === 'saved' && page.status === 'draft';
    const entry: Entry = { ...page, ...change, updated_at: later(old), ...(finished && { created_at: Date.now() }) };
    return swap(old, entry.status === 'draft' && behind ? { ...entry, behind } : entry, d);
  });
}

/** Saves a half-written page. If the finished page has arrived from another phone, that one stays as it is. */
export async function putDraft(day: string, change: Change, d = db): Promise<void> {
  await d.transaction('rw', d.entries, async () => {
    const old = await onDay(day, d);
    if (old?.status !== 'saved' || old.deleted_at) await putEntry(day, change, d);
  });
}

/** Changes the words of a finished page. If it was deleted on another phone meanwhile, the new words bring it back. */
export async function changeLine(page: Entry, line_text: string, d = db): Promise<Entry> {
  const wrong = tooLong(line_text);
  if (wrong) throw wrong;
  return d.transaction('rw', d.entries, async () => {
    const old = await onDay(page.entry_date, d);
    return swap(old, { ...(old?.status === 'saved' && !old.deleted_at ? old : page), line_text, updated_at: later(old) }, d);
  });
}

const isOld = (e: Entry) => Date.now() - e.deleted_at! >= TRASH_DAYS * DAY;
/** Whether the words of a deleted page are gone for good. */
export const isEmptied = (e: Entry) => e.deleted_at !== undefined && e.feeling_id === null;
/** Whole days until a deleted page is gone for good, at least 1. */
export const daysLeft = (e: Entry) => Math.min(TRASH_DAYS, Math.max(1, Math.ceil((e.deleted_at! + TRASH_DAYS * DAY - Date.now()) / DAY)));

/**
 * Takes everything written out of a page that was deleted over 30 days ago. The date stays, so that an old copy
 * on another phone cannot bring the page back. The time of the deletion stays too, so a page restored in time still wins.
 */
export function emptyOld(e: Entry): Entry {
  if (e.behind) {
    const behind = emptyOld(e.behind);
    return behind === e.behind ? e : { ...e, behind };
  }
  if (!e.deleted_at || isEmptied(e) || !isOld(e)) return e;
  return { id: e.id, entry_date: e.entry_date, feeling_id: null, prayer_id: null, line_text: '', status: 'saved', prayed: false, created_at: 0, updated_at: e.updated_at, deleted_at: e.deleted_at };
}

/** Moves a finished page to the trash. One that is there already stays as it is, so a second tap does no harm. */
export function trashEntry(day: string, d = db): Promise<Entry> {
  return d.transaction('rw', d.entries, async () => {
    const old = await onDay(day, d), there = old?.deleted_at ? old : old?.behind;
    if (there && !isEmptied(there)) return there;
    if (old?.status !== 'saved' || old.deleted_at) throw new Error('There is no finished page for this day');
    return swap(old, { ...old, deleted_at: Date.now(), updated_at: later(old) }, d);
  });
}

/** Brings a page back from the trash, unless it is back already. It takes the place of a half-written line for that day. */
export function restoreEntry(day: string, d = db): Promise<Entry> {
  return d.transaction('rw', d.entries, async () => {
    const old = await onDay(day, d), page = old?.deleted_at ? old : old?.behind;
    if (old?.status === 'saved' && !old.deleted_at) return old;
    if (!page || isEmptied(page)) throw new Error('This page is no longer in the trash');
    const { deleted_at: _, ...entry } = page;
    return swap(old, { ...entry, updated_at: later(old) }, d);
  });
}

/** Removes the words of pages deleted over 30 days ago, for good. */
export async function clearOldTrash(d = db): Promise<void> {
  await d.transaction('rw', d.entries, async () => {
    const all = await d.entries.toArray();
    await d.entries.bulkPut(all.map(emptyOld).filter((e, i) => e !== all[i]));
  });
}

/** The prayer for this feeling that was shown longest ago. Unseen prayers come first, in list order. */
export async function pickPrayer(feeling: FeelingId, day: string, d = db): Promise<Prayer> {
  const choices = (await loadPrayers()).filter((p) => p.feeling_id === feeling && !p.retired);
  const past = await d.entries
    .where('[feeling_id+entry_date]')
    .between([feeling, Dexie.minKey], [feeling, Dexie.maxKey])
    .toArray();
  const lastSeen = new Map<string, string>();
  for (const e of past) if (e.prayer_id && e.entry_date !== day) lastSeen.set(e.prayer_id, e.entry_date);
  return [...choices].sort((a, b) => (lastSeen.get(a.id) ?? '').localeCompare(lastSeen.get(b.id) ?? ''))[0]!;
}

/** The prayer for a page that is being written: the one it has already, unless the feeling changed or that prayer has been retired since. */
export async function prayerFor(entry: Entry | undefined, feeling: FeelingId, day: string, d = db): Promise<Prayer> {
  const own = entry?.feeling_id === feeling ? (await loadPrayers()).find((p) => p.id === entry.prayer_id) : undefined;
  return own && !own.retired ? own : pickPrayer(feeling, day, d);
}

import Dexie, { type Table } from 'dexie';
import { PRAYERS, type FeelingId, type Prayer } from './content';

export const LINE_MAX = 200;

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

/** Live entries from `from` to `to`, both included. */
export async function getDays(from: string, to: string, d = db): Promise<Entry[]> {
  const found = await d.entries.where('entry_date').between(from, to, true, true).toArray();
  return found.filter((e) => !e.deleted_at);
}

type Change = Partial<Pick<Entry, 'feeling_id' | 'prayer_id' | 'line_text' | 'status' | 'prayed'>>;

/** Creates or updates the one entry for a day, in a single transaction. */
export function putEntry(day: string, change: Change, d = db): Promise<Entry> {
  if (change.line_text !== undefined && change.line_text.length > LINE_MAX) {
    return Promise.reject(new Error(`A line holds up to ${LINE_MAX} characters`));
  }
  return d.transaction('rw', d.entries, async () => {
    const now = Date.now();
    const old = await d.entries.where('entry_date').equals(day).first();
    if (old?.deleted_at) throw new Error('The entry for this day is in the trash');
    const entry: Entry = {
      ...(old ?? {
        id: newId(),
        entry_date: day,
        feeling_id: null,
        prayer_id: null,
        line_text: '',
        status: 'draft',
        prayed: false,
        created_at: now,
      }),
      ...change,
      updated_at: now,
    };
    await d.entries.put(entry);
    return entry;
  });
}

/** Saves a half-written page. If the finished page has arrived from another phone, that one stays as it is. */
export async function putDraft(day: string, change: Change, d = db): Promise<void> {
  await d.transaction('rw', d.entries, async () => {
    if ((await d.entries.where('entry_date').equals(day).first())?.status !== 'saved') await putEntry(day, change, d);
  });
}

/** The prayer for this feeling that was shown longest ago. Unseen prayers come first, in list order. */
export async function pickPrayer(feeling: FeelingId, day: string, d = db): Promise<Prayer> {
  const choices = PRAYERS.filter((p) => p.feeling_id === feeling && !p.retired);
  const past = await d.entries
    .where('[feeling_id+entry_date]')
    .between([feeling, Dexie.minKey], [feeling, Dexie.maxKey])
    .toArray();
  const lastSeen = new Map<string, string>();
  for (const e of past) if (e.prayer_id && e.entry_date !== day) lastSeen.set(e.prayer_id, e.entry_date);
  return [...choices].sort((a, b) => (lastSeen.get(a.id) ?? '').localeCompare(lastSeen.get(b.id) ?? ''))[0]!;
}

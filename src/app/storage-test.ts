import { JournalDB, getEntry, putEntry } from '../lib/db';
import { toDay } from '../lib/dates';
import { askToKeepStorage, isStandalone } from '../lib/device';
import { startOffline } from './offline';

// A separate database, so testing never touches a real journal.
const db = new JournalDB('little-amen-storage-test');
const DAY = 86_400_000;
const set = (id: string, text: string) => { document.getElementById(id)!.textContent = text; };
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const get = async (key: string) => (await db.settings.get(key))?.value;
const save = document.getElementById('save') as HTMLButtonElement;

function fail(error: unknown) {
  const p = document.getElementById('problem')!;
  p.hidden = false;
  p.textContent = `This browser would not save: ${error instanceof Error ? error.message : String(error)}. Please send a screenshot of this.`;
}

async function show(protectedNow: boolean) {
  const savedDay = (await get('saved_day')) as string | undefined;
  const entry = savedDay ? await getEntry(savedDay, db) : undefined;
  set('line', entry?.line_text ?? 'None on this device');
  if (entry) set('when', new Date(entry.created_at).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' }));
  set('kept', protectedNow ? 'Yes' : 'No');
  save.hidden = Boolean(entry);
}

async function open() {
  set('mode', isStandalone() ? 'Home screen' : 'Browser');
  const last = (await get('last_open')) as number | undefined;
  const gap = last ? Math.floor((Date.now() - last) / DAY) : 0;
  const longest = Math.max(gap, ((await get('longest_gap')) as number | undefined) ?? 0);
  set('gap', String(gap));
  set('longest', days(longest));
  const kept = await askToKeepStorage();
  await show(kept);
  if (await get('saved_day')) await db.settings.bulkPut([{ key: 'last_open', value: Date.now() }, { key: 'longest_gap', value: longest }]);
}

save.addEventListener('click', async () => {
  try {
    const day = toDay(new Date());
    await putEntry(day, { line_text: 'This line should still be here.', status: 'saved' }, db);
    await db.settings.bulkPut([{ key: 'saved_day', value: day }, { key: 'last_open', value: Date.now() }]);
    await show(await askToKeepStorage());
  } catch (error) { fail(error); }
});

open().catch(fail);
startOffline();

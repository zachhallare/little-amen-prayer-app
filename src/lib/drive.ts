/** Keeps a copy of finished pages in the person's own Google Drive, and joins it with what is on this device. */
import { FEELINGS } from './content';
import { LINE_MAX, db, type Entry } from './db';

const NAME = 'journal.json', VERSION = 1;
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export class SignedOut extends Error {}

let pass: { token: string; until: number } | undefined;
const headers = { 'X-Little-Amen': '1' };

async function token(): Promise<string> {
  if (pass && pass.until > Date.now()) return pass.token;
  const res = await fetch('/api/google/token', { method: 'POST', headers });
  if (res.status === 401) throw new SignedOut();
  if (!res.ok) throw new Error(`Sign-in answered ${res.status}`);
  const got = (await res.json()) as { token: string; seconds: number };
  pass = { token: got.token, until: Date.now() + (got.seconds - 60) * 1000 };
  return pass.token;
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, cache: 'no-store', headers: { ...init.headers, Authorization: `Bearer ${await token()}` } });
  if (res.status === 401) pass = undefined;
  if (!res.ok) throw new Error(`Google Drive answered ${res.status}`);
  return res;
}

export async function signInReady(): Promise<boolean> {
  try { return ((await (await fetch('/api/google/status')).json()) as { ready?: boolean }).ready === true; } catch { return false; }
}
export async function signOut(): Promise<void> {
  const res = await fetch('/api/google/signout', { method: 'POST', headers });
  if (!res.ok) throw new Error(`Sign-out answered ${res.status}`);
  pass = undefined;
}

const whole = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
function isEntry(v: unknown): v is Entry {
  const e = v as Entry;
  return typeof e === 'object' && e !== null
    && typeof e.id === 'string' && e.id.length > 0 && e.id.length <= 64
    && typeof e.entry_date === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.entry_date) && !Number.isNaN(Date.parse(e.entry_date))
    && FEELINGS.some((f) => f.id === e.feeling_id)
    && (e.prayer_id === null || (typeof e.prayer_id === 'string' && e.prayer_id.length <= 64))
    && typeof e.line_text === 'string' && e.line_text.length <= LINE_MAX
    && e.status === 'saved' && typeof e.prayed === 'boolean' && whole(e.created_at) && whole(e.updated_at)
    && (e.deleted_at === undefined || whole(e.deleted_at));
}

/** Refuses anything it does not fully understand, so a copy it cannot read is never overwritten. */
export function parseCopy(json: string): Entry[] {
  const file = JSON.parse(json) as { app?: unknown; version?: unknown; entries?: unknown };
  if (file?.app !== 'little-amen' || file.version !== VERSION || !Array.isArray(file.entries) || !file.entries.every(isEntry)) {
    throw new Error('The copy in Google Drive could not be read');
  }
  return file.entries.map(({ id, entry_date, feeling_id, prayer_id, line_text, status, prayed, created_at, updated_at, deleted_at }) =>
    ({ id, entry_date, feeling_id, prayer_id, line_text, status, prayed, created_at, updated_at, ...(deleted_at !== undefined && { deleted_at }) }));
}

/** One page per day. A finished page beats a draft. Between two finished pages, the later one wins. */
export function merge(...lists: Entry[][]): Entry[] {
  const best = new Map<string, Entry>();
  const rank = (e: Entry) => [e.status === 'saved' ? 1 : 0, e.updated_at, e.id] as const;
  for (const e of lists.flat()) {
    const old = best.get(e.entry_date);
    if (!old) { best.set(e.entry_date, e); continue; }
    const a = rank(e), b = rank(old);
    const i = a.findIndex((v, k) => v !== b[k]);
    if (i >= 0 && a[i]! > b[i]!) best.set(e.entry_date, e);
  }
  return [...best.values()].sort((a, b) => (a.entry_date < b.entry_date ? -1 : 1));
}

const same = (a: Entry | undefined, b: Entry) => a?.id === b.id && a.updated_at === b.updated_at && a.status === b.status;

/** Joins a copy into this device. Reads and writes in one step, so a line being typed meanwhile is never lost. */
export function joinIn(copy: Entry[], d = db): Promise<{ all: Entry[]; brought: number }> {
  return d.transaction('rw', d.entries, async () => {
    const here = await d.entries.toArray();
    const all = merge(here, copy);
    const byDay = new Map(here.map((e) => [e.entry_date, e]));
    const incoming = all.filter((e) => !same(byDay.get(e.entry_date), e));
    await d.entries.bulkDelete(incoming.flatMap((e) => byDay.get(e.entry_date)?.id ?? []));
    await d.entries.bulkPut(incoming);
    return { all, brought: incoming.length };
  });
}

async function findFiles(): Promise<{ id: string }[]> {
  const query = new URLSearchParams({ spaces: 'appDataFolder', q: `name = '${NAME}'`, fields: 'files(id)', orderBy: 'createdTime' });
  return ((await (await call(`${FILES}?${query}`)).json()) as { files: { id: string }[] }).files;
}

/** Brings the two copies level. Returns how many pages came from Google Drive. */
async function run(): Promise<number> {
  const files = await findFiles();
  // Two phones signing in at the same moment can each make a file, so every one is read.
  const copies = await Promise.all(files.map(async (f) => parseCopy(await (await call(`${FILES}/${encodeURIComponent(f.id)}?alt=media`)).text())));
  const { all, brought } = await joinIn(copies.flat());
  const kept = all.filter((e) => e.status === 'saved');
  const first = new Map((copies[0] ?? []).map((e) => [e.entry_date, e]));
  if (kept.length === first.size && kept.every((e) => same(first.get(e.entry_date), e))) return brought;

  const body = JSON.stringify({ app: 'little-amen', version: VERSION, entries: kept });
  const json = 'application/json; charset=UTF-8';
  if (files[0]) {
    await call(`${UPLOAD}/${encodeURIComponent(files[0].id)}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': json }, body });
  } else {
    const edge = `little-amen-${crypto.randomUUID()}`;
    const part = (content: string) => `--${edge}\r\nContent-Type: ${json}\r\n\r\n${content}\r\n`;
    await call(`${UPLOAD}?uploadType=multipart`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${edge}` },
      body: `${part(JSON.stringify({ name: NAME, parents: ['appDataFolder'] }))}${part(body)}--${edge}--`,
    });
  }
  return brought;
}

let queue: Promise<unknown> = Promise.resolve();
/** One at a time, so a page finished during a save is picked up by the next one. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job);
  queue = next.catch(() => undefined);
  return next;
}
export const sync = () => inTurn(run);

/** Deletes the copy in Google Drive. Pages on this device stay. */
export const deleteCopy = () => inTurn(async () => {
  for (const f of await findFiles()) await call(`${FILES}/${encodeURIComponent(f.id)}`, { method: 'DELETE' });
});

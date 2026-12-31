import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, putEntry } from '../../src/lib/db';
import { eraseAll, sync } from '../../src/lib/drive';

const page = { id: 'from-drive', entry_date: '2026-12-01', feeling_id: 'sad', prayer_id: null, line_text: 'From Google Drive', status: 'saved', prayed: true, created_at: 1, updated_at: 1 };
let copy: string | null, down: boolean, slow: () => Promise<void>;

beforeEach(async () => {
  copy = JSON.stringify({ app: 'little-amen', version: 1, entries: [page] }); down = false; slow = async () => undefined;
  await db.entries.clear(); await db.settings.clear();
  await putEntry('2026-12-20', { feeling_id: 'sad', line_text: 'Here', status: 'saved' });
  await putEntry('2026-12-21', { line_text: 'Half' });
  await db.settings.bulkPut([{ key: 'google', value: true }, { key: 'reminder', value: '21:00' }]);
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (url === '/api/google/token') return Response.json({ token: 'pass', seconds: 3600 });
    if (down) throw new TypeError('offline');
    if (init.method === 'DELETE') { copy = null; return new Response(null, { status: 204 }); }
    if (init.method === 'PATCH' || init.method === 'POST') { copy = String(init.body); return Response.json({ id: 'one' }); }
    if (url.includes('alt=media')) { const then = copy; await slow(); return new Response(then); }
    return Response.json({ files: copy === null ? [] : [{ id: 'one' }] });
  });
});
afterEach(() => vi.unstubAllGlobals());
const left = async () => [await db.entries.count(), await db.settings.count()];

describe('deleting everything', () => {
  it('empties the device and leaves the copy in Google Drive alone', async () => {
    await eraseAll(false);
    expect(await left()).toEqual([0, 0]);
    expect(copy).toContain('From Google Drive');
  });
  it('deletes the copy in Google Drive too when asked', async () => {
    await eraseAll(true);
    expect(await left()).toEqual([0, 0]);
    expect(copy).toBeNull();
  });
  it('deletes nothing here when the copy cannot be deleted', async () => {
    down = true;
    await expect(eraseAll(true)).rejects.toThrow();
    expect(await left()).toEqual([2, 2]);
  });
  it('gives up, and deletes nothing here, when Google Drive never answers', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    try {
      vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_ok, fail) => init.signal!.addEventListener('abort', () => fail(new DOMException('stopped', 'AbortError')))));
      const end = eraseAll(true).then(() => 'deleted', () => 'gave up');
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await Promise.race([end, new Promise((r) => setImmediate(() => r('still waiting')))])).toBe('gave up');
      expect(await left()).toEqual([2, 2]);
    } finally { vi.useRealTimers(); }
  });
  it('works without a connection when the copy stays', async () => {
    down = true;
    await eraseAll(false);
    expect(await left()).toEqual([0, 0]);
  });
  it('waits for a save that is still running, so its pages cannot come back', async () => {
    let go!: () => void, reached!: () => void;
    const reading = new Promise<void>((done) => { reached = done; });
    slow = () => { reached(); return new Promise((done) => { go = done; }); };
    const saving = sync();
    await reading;
    const erasing = eraseAll(false);
    go();
    await saving; await erasing;
    expect(await left()).toEqual([0, 0]);
  });
  it('stops a save in another tab from putting pages back', async () => {
    slow = async () => { await db.entries.clear(); await db.settings.clear(); }; // What the other tab does meanwhile.
    await expect(sync()).rejects.toThrow();
    expect(await left()).toEqual([0, 0]);
  });
});

it('dark colors are the same whether the device or the person asks for them', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  const device = /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme='light'\]\) \{([^}]*)\}/.exec(css)?.[1], chosen = /\n:root\[data-theme='dark'\] \{([^}]*)\}/.exec(css)?.[1];
  const tokens = (block: string | undefined) => block?.split(';').map((s) => s.trim()).filter((s) => s.startsWith('--')).sort();
  expect(tokens(device)?.length).toBeGreaterThan(8);
  expect(tokens(chosen)).toEqual(tokens(device));
});

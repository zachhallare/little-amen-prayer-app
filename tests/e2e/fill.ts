import { expect, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';

/**
 * Opens the journal with these pages already in it. The clock stands still at ten in the morning of `today`, or runs as usual without one.
 * Last month has already played, so the page is there at once, unless `plays` is set.
 */
export async function open(page: Page, entries: Entry[], today: string | null = '2026-12-31', plays = false) {
  if (today) await page.clock.setFixedTime(new Date(`${today}T10:00:00`));
  await page.goto('/app/');
  const skip = page.getByRole('button', { name: 'Write in the browser anyway' });
  await expect(skip.or(page.getByLabel('One line about your day'))).toBeVisible();
  await fill(page, entries);
  if (!plays) await page.evaluate(played);
  await page.reload();
  await expect(page.locator(plays ? '.recap' : '.sheet:not([aria-busy])')).toBeVisible();
  if (await skip.isVisible()) await skip.click();
}

/** These two run in the browser. */
export const played = () => new Promise<void>((done) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const tx = req.result.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ key: 'summary', value: '9999-12' }); tx.oncomplete = () => { req.result.close(); done(); }; };
});
const write = (list: Entry[]) => new Promise<void>((done, fail) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => {
    const tx = req.result.transaction('entries', 'readwrite');
    for (const e of list) tx.objectStore('entries').put(e);
    tx.oncomplete = () => { req.result.close(); done(); };
    tx.onerror = () => fail(tx.error);
  };
});
/** On Windows, a page in Safari's engine waits about 15 ms for every write, which is a minute for ten years. A worker does not. */
async function fill(page: Page, entries: Entry[]) {
  if (entries.length < 500) return page.evaluate(write, entries);
  await page.route('**/fill.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `onmessage = ({ data }) => (${write})(data).then(() => postMessage('done'));` }));
  await page.evaluate((list) => new Promise<void>((done, fail) => {
    const worker = new Worker('/fill.js');
    worker.onmessage = () => { worker.terminate(); done(); };
    worker.onerror = () => fail(new Error('The pages could not be written'));
    worker.postMessage(list);
  }), entries);
}
/** In the month view, a day with a flower shows its card first. */
export async function openDay(page: Page, name: string | RegExp) {
  await page.locator('.month').getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Open this page' }).click();
}
export const stored = (page: Page) => page.evaluate(() => new Promise<Entry[]>((done) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const all = req.result.transaction('entries').objectStore('entries').getAll(); all.onsuccess = () => { req.result.close(); done(all.result as Entry[]); }; };
}));

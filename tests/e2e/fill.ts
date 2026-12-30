import { expect, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';

/** Opens the journal with these pages already in it. The clock stands still at ten in the morning of `today`, or runs as usual without one. */
export async function open(page: Page, entries: Entry[], today: string | null = '2026-12-31') {
  if (today) await page.clock.setFixedTime(new Date(`${today}T10:00:00`));
  await page.goto('/app/');
  const skip = page.getByRole('button', { name: 'Write in the browser anyway' });
  await expect(skip.or(page.getByLabel('One line about your day'))).toBeVisible();
  await page.evaluate((list) => new Promise<void>((done, fail) => {
    const req = indexedDB.open('little-amen');
    req.onsuccess = () => {
      const tx = req.result.transaction('entries', 'readwrite');
      for (const e of list) tx.objectStore('entries').put(e);
      tx.oncomplete = () => { req.result.close(); done(); };
      tx.onerror = () => fail(tx.error);
    };
  }), entries);
  await page.reload();
  await expect(page.locator('.sheet:not([aria-busy])')).toBeVisible();
  if (await skip.isVisible()) await skip.click();
}
export const stored = (page: Page) => page.evaluate(() => new Promise<Entry[]>((done) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const all = req.result.transaction('entries').objectStore('entries').getAll(); all.onsuccess = () => { req.result.close(); done(all.result as Entry[]); }; };
}));

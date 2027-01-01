import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { toDay } from '../../src/lib/dates';
import { sample } from '../samples';
import { open } from './fill';

// A second server in front of the real one, which can "publish" a new version. Playwright's pages never really go to the
// background, so these tests say when they do, and a page counts as in view for the worker when its address has ?front.
const HERE = `http://localhost:${process.env['PORT'] ?? 4173}`;
test.use({ contextOptions: { reducedMotion: 'reduce' } });
let server: Server, site: string, version: string;
test.beforeEach(async ({ context }) => {
  version = 'one';
  server = createServer(async (req, res) => {
    const from = await fetch(HERE + req.url), type = from.headers.get('content-type')!;
    res.writeHead(from.status, { 'Content-Type': type });
    if (!req.url!.startsWith('/sw.js')) { res.end(Buffer.from(await from.arrayBuffer())); return; }
    const code = await from.text();
    expect(code).toContain("c.visibilityState === 'visible'");
    res.end(code.replace(/'little-amen-\w+'/, `'little-amen-${version}'`).replace("c.visibilityState === 'visible'", "c.url.includes('?front')"));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  site = `http://localhost:${(server.address() as AddressInfo).port}`;
  await context.addInitScript(() => {
    let state = 'visible';
    Object.defineProperty(document, 'visibilityState', { get: () => state });
    addEventListener('test-view', (e) => { state = (e as CustomEvent<string>).detail; document.dispatchEvent(new Event('visibilitychange')); });
  });
});
test.afterEach(() => { server.closeAllConnections(); server.close(); });

const view = (page: Page, state: 'hidden' | 'visible') => page.evaluate((detail) => dispatchEvent(new CustomEvent('test-view', { detail })), state);
/** Leaves a mark that is gone once the page has started over. */
const mark = (page: Page) => page.evaluate(() => { document.documentElement.dataset['same'] = 'yes'; });
const same = (page: Page) => page.evaluate(() => document.documentElement.dataset['same'] === 'yes');
const caches = (page: Page) => page.evaluate(async () => (await window.caches.keys()).sort());

/** Today's page is finished, the first version runs, and the second one is ready and waiting. */
async function ready(page: Page) {
  const real = page.goto.bind(page);
  page.goto = (url, options) => real(url.startsWith('/') ? site + url : url, options);
  await open(page, sample('one', toDay(new Date())), null);
  // The first visit downloads the whole app before the worker takes over.
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 30_000 }).toBe(true);
  await page.reload();
  await expect(page.locator('.kept')).toBeVisible();
  await mark(page);
  await publish(page);
}
async function publish(page: Page) {
  version = 'two';
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting))).toBe(true);
}

test('a new version waits while the page is in view, and moves in once it is in the background', async ({ page }) => {
  await ready(page);
  await page.waitForTimeout(3000);
  expect(await same(page)).toBe(true);
  await expect(page.getByRole('button', { name: /update/i })).toHaveCount(0);
  await view(page, 'hidden');
  await expect.poll(() => same(page).catch(() => true)).toBe(false);
  await expect(page.locator('.kept')).toHaveText('I passed the exam.');
  expect(await caches(page)).toEqual(['little-amen-two']);
});

test('a quick look away changes nothing', async ({ page }) => {
  await ready(page);
  await view(page, 'hidden');
  await page.waitForTimeout(500);
  await view(page, 'visible');
  await page.waitForTimeout(3000);
  expect([await same(page), await caches(page)]).toEqual([true, ['little-amen-one', 'little-amen-two']]);
});

test('it never starts over in the middle of something', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Change your line').fill('Half a change');
  await view(page, 'hidden');
  await page.waitForTimeout(3000);
  expect(await same(page)).toBe(true);
  await expect(page.getByLabel('Change your line')).toHaveValue('Half a change');
  await view(page, 'visible');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByText('Get a daily reminder').click();
  await view(page, 'hidden');
  await page.waitForTimeout(3000);
  expect(await same(page), 'while adding a reminder').toBe(true);
  await view(page, 'visible');
  await page.getByText('Get a daily reminder').click();
  await view(page, 'hidden');
  await expect.poll(() => same(page).catch(() => true)).toBe(false);
});

test('it waits for a tab that someone is using', async ({ page, context }) => {
  await ready(page);
  const other = await context.newPage();
  await other.goto(`${site}/app/?front`);
  await expect(other.locator('.kept')).toBeVisible();
  await view(page, 'hidden');
  await page.waitForTimeout(3000);
  expect(await same(page)).toBe(true);
  await other.close();
  await view(page, 'hidden');
  await expect.poll(() => same(page).catch(() => true)).toBe(false);
});

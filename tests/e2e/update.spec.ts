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
/** Set by a test that decides when a page is answered, and when the last of the worker's own downloads is. */
let wait: ((from: 'page' | 'worker') => Promise<void>) | undefined;
test.beforeEach(async ({ context }) => {
  version = 'one';
  wait = undefined;
  server = createServer(async (req, res) => {
    if (req.headers.accept?.startsWith('text/html')) await wait?.('page');
    // Only one, because a browser opens just a few connections to one address.
    else if (req.url === '/storage-test/') await wait?.('worker');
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
const controlled = (page: Page) => page.evaluate(() => Boolean(navigator.serviceWorker.controller));
const caches = (page: Page) => page.evaluate(async () => (await window.caches.keys()).sort());

/** Today's page is finished, the first version runs, and the second one is ready and waiting. */
async function ready(page: Page) {
  const real = page.goto.bind(page);
  page.goto = (url, options) => real(url.startsWith('/') ? site + url : url, options);
  // The first visit downloads the whole app before the worker takes over. Nothing loads again until then, see the last test.
  await page.goto('/app/');
  await expect.poll(() => controlled(page), { timeout: 30_000 }).toBe(true);
  await open(page, sample('one', toDay(new Date())), null);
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

// The worker takes over the pages it finds, once. A page that is between two loads at that moment used to be left out, and
// stayed without offline support until someone opened it again.
test('a page that loads again while the worker takes over is not left out', async ({ page, context, browserName }) => {
  let pages = 0, asked = () => {}, answer = () => {};
  const again = new Promise<void>((done) => { asked = done; }), ready = new Promise<void>((done) => { answer = done; });
  wait = async (from) => {
    if (from === 'worker') return again;
    if (++pages === 2) { asked(); await ready; }
  };
  await page.goto(`${site}/app/`);
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.installing))).toBe(true);
  const loading = page.reload();
  await again;
  const other = await context.newPage();
  await other.goto(`${site}/about/`);
  await expect.poll(() => other.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state)).toBe('activated');
  answer();
  await loading;
  // Safari's engine tells the worker that it has this page, but never tells the page. Asking again changes nothing there, so
  // that one visit reads from the network, and the next one is right.
  if (browserName === 'webkit') await page.reload();
  await expect.poll(() => controlled(page)).toBe(true);
});

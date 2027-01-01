import { expect, test, type Page } from '@playwright/test';
import { PAGES, SITE } from '../../src/lib/site';
import { open } from './fill';

// Nothing is sent from a copy on a computer, so these tests open the live address. Every request to it is answered by the
// copy, and the two services are played here, so nothing ever leaves the computer.
const HERE = `http://localhost:${process.env['PORT'] ?? 4173}`;
test.use({ baseURL: SITE, serviceWorkers: 'block', trace: 'off', contextOptions: { reducedMotion: 'reduce' } });
let visits: { type: string; payload: Record<string, string> }[], reports: string[];
test.beforeEach(async ({ context }) => {
  visits = []; reports = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === SITE) return route.fulfill({ response: await route.fetch({ url: HERE + url.pathname + url.search }) });
    if (url.hostname === 'gateway.umami.is') visits.push(route.request().postDataJSON());
    else if (url.hostname.endsWith('.sentry.io')) reports.push(route.request().postData()!);
    else return route.abort();
    return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, json: {} });
  });
});
const WORDS = 'My father is in hospital';
/** From now on the browser refuses to save, and says so with the words that it was given. */
const breakSaving = (page: Page) => page.evaluate((words) => {
  IDBObjectStore.prototype.put = () => { throw new DOMException(`Could not save "${words}", lonely`, 'QuotaExceededError'); };
}, WORDS);

test('each public page is counted once, with nothing but the page and where from', async ({ page }) => {
  test.slow();
  const counted = ['/', ...Object.values(PAGES).map((p) => p.href).filter((p) => p !== PAGES.talk.href)];
  for (const path of counted) {
    const sent = page.waitForResponse((r) => r.url().includes('umami'));
    await page.goto(path);
    await sent;
  }
  expect(visits.map((v) => v.payload['url'])).toEqual(counted);
  for (const v of visits) expect([v.type, Object.keys(v.payload).sort()]).toEqual(['event', ['hostname', 'referrer', 'url', 'website']]);
  expect(reports).toEqual([]);
});

test('the journal and the page for a hard time are not counted', async ({ page }) => {
  const loaded: string[] = [];
  page.on('response', async (r) => { if (r.url().endsWith('.js')) loaded.push(await r.text().catch(() => '')); });
  await page.goto(PAGES.talk.href);
  await page.waitForLoadState('networkidle');
  loaded.length = 0;
  await open(page, []);
  await page.getByLabel('One line about your day').fill(WORDS);
  await page.waitForTimeout(1000);
  expect([visits, reports]).toEqual([[], []]);
  expect(loaded.length).toBeGreaterThan(1);
  expect(loaded.filter((code) => code.includes('umami'))).toEqual([]);
  // Even if the code were there, the browser would refuse.
  expect(await page.evaluate(() => fetch('https://gateway.umami.is/api/send', { method: 'POST', body: '{}' }).then(() => 'sent', () => 'refused'))).toBe('refused');
  expect(visits).toEqual([]);
});

test('an error in the journal is reported without a word of the line, the feeling or the message', async ({ page }) => {
  await open(page, []);
  await breakSaving(page);
  await page.getByRole('radio', { name: 'Lonely' }).or(page.getByRole('button', { name: 'Lonely' })).first().click();
  await page.getByLabel('One line about your day').fill(WORDS);
  await expect.poll(() => reports.length).toBe(1);
  await page.getByLabel('One line about your day').fill(`${WORDS}. Again.`);
  await page.waitForTimeout(1000);
  expect(reports.length, 'the same error is told once').toBe(1);
  expect(reports[0]).not.toMatch(/father|hospital|lonely|save/i);
  const report = JSON.parse(reports[0]!.split('\n')[2]!);
  expect(Object.keys(report).sort()).toEqual(['environment', 'event_id', 'exception', 'level', 'platform', 'release', 'request', 'sdk', 'timestamp', 'user']);
  expect(report.request.url).toBe(`${SITE}/app/`);
  expect(report.release).toMatch(/^little-amen@[\w-]{8}$/);
  const [error] = report.exception.values;
  expect([error.type, error.mechanism.handled, Object.keys(error).sort()]).toEqual(['QuotaExceededError', true, expect.arrayContaining(['mechanism', 'type'])]);
});

test('an error nobody caught is reported too, at most three from one page', async ({ page }) => {
  await open(page, []);
  await page.evaluate(([site, words]) => {
    for (let line = 1; line < 9; line++) {
      const error = Object.assign(new TypeError(words), { stack: `TypeError: ${words}\n    at x (${site}/_astro/app.js:${line}:5)` });
      if (line % 2) dispatchEvent(new ErrorEvent('error', { error, message: words })); else void Promise.reject(error);
    }
  }, [SITE, WORDS] as const);
  await expect.poll(() => reports.length).toBe(3);
  await page.waitForTimeout(500);
  expect(reports.length).toBe(3);
  expect(reports.join()).not.toMatch(/father|hospital/);
  expect(reports.join()).toContain('"handled":false');
});

test('a feedback form that cannot send is reported without the message', async ({ page }) => {
  await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: 'window.turnstile = { render(p, o) { setTimeout(() => o.callback("good"), 20); return "w"; }, reset() {} };' }));
  await page.route('**/api/feedback', (route) => route.fulfill({ status: 503, json: { error: 'send' } }));
  await page.goto('/contact/');
  await page.getByLabel('Your message').fill(WORDS);
  await page.getByLabel('Your email address').fill('ana@amen.test');
  await page.locator('.write button[type=submit]').click();
  await expect.poll(() => reports.length).toBe(1);
  expect(reports[0]).not.toMatch(/father|hospital|ana@/);
  expect(JSON.parse(reports[0]!.split('\n')[2]!).request.url).toBe(`${SITE}/contact/`);
});

test('a browser without the newest parts still counts, and the page still works', async ({ page }) => {
  await page.addInitScript(() => { delete (URL as { canParse?: unknown }).canParse; delete (URLSearchParams.prototype as { size?: number }).size; });
  await page.goto('/about/?utm_source=parish');
  await expect.poll(() => visits.map((v) => v.payload['url'])).toEqual(['/about/?utm_source=parish']);
  await page.getByText('Menu', { exact: true }).click();
  await expect(page.locator('.menu')).toHaveAttribute('open', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).not.toHaveAttribute('open', '');
  expect(reports).toEqual([]);
});

test('trouble while counting or reporting never reaches the page', async ({ page }) => {
  await page.addInitScript(() => { JSON.stringify = () => { throw new Error('broken'); }; });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/about/');
  await page.getByText('Menu', { exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu')).not.toHaveAttribute('open', '');
  expect(errors).toEqual([]);
});

test('nothing is sent for people whose browser asks not to be tracked', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  await page.goto('/about/');
  await open(page, []);
  await breakSaving(page);
  await page.getByLabel('One line about your day').fill(WORDS);
  await page.waitForTimeout(1500);
  expect([visits, reports]).toEqual([[], []]);
});

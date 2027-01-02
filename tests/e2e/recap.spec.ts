import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { FeelingId } from '../../src/lib/content';
import type { Entry } from '../../src/lib/db';
import { sample } from '../samples';
import { open, stored } from './fill';

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

/** Finished pages from the first day of a month on, one for each feeling in the list. */
const pages = (month: string, ...feelings: FeelingId[]): Entry[] => feelings.map((feeling_id, n) => {
  const day = `${month}-${String(n + 1).padStart(2, '0')}`;
  return { ...sample('one', day)[0]!, feeling_id, line_text: `Private line ${n}` };
});
const DECEMBER = pages('2026-12', 'sad', 'peaceful', 'peaceful', 'anxious', 'peaceful', 'sad', 'lonely');
const ALL: FeelingId[] = ['joyful', 'grateful', 'peaceful', 'tired', 'anxious', 'lonely', 'sad', 'angry', 'sorry'];
const FULL = pages('2026-12', ...Array.from({ length: 31 }, (_, n) => ALL[(n * 4) % 9]!));
const NEW_MONTH = '2027-01-02';

const recap = (page: Page) => page.locator('.recap');
const bunches = (page: Page) => page.locator('.recap li');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page) => page.getByLabel('One line about your day');
const settings = (page: Page) => page.evaluate(() => new Promise<{ key: string; value: unknown }[]>((done) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const all = req.result.transaction('settings').objectStore('settings').getAll(); all.onsuccess = () => { req.result.close(); done(all.result); }; };
}));
const background = (page: Page, value: string) => page.evaluate((v) => new Promise<void>((done) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const tx = req.result.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ key: 'scene', value: v }); tx.objectStore('settings').delete('summary'); tx.oncomplete = () => { req.result.close(); done(); }; };
}), value);

test('last month grows again once, and its flowers gather by feeling before today\'s page', async ({ page }) => {
  await open(page, DECEMBER, NEW_MONTH, true);
  await expect(page.getByRole('heading', { name: 'Your December' })).toBeFocused();
  // Skip is there while everything still moves, and the words are there for a screen reader from the start.
  await expect(button(page, 'Skip')).toBeInViewport({ ratio: 1 });
  const words = ['2 irises for sad days', '3 tulips for peaceful days', '1 daisy for an anxious day', '1 forget-me-not for a lonely day'];
  await expect(bunches(page)).toHaveText(words);
  await expect(recap(page)).toHaveAttribute('data-part', '1');
  await expect(page.locator('.recap .head .bloom[data-on="true"]')).toHaveCount(7);
  await expect(button(page, "Open today's page")).toBeVisible({ timeout: 20_000 });
  await expect(button(page, 'Skip')).toHaveCount(0);
  // Every flower has come to its own bunch, and nothing on the screen gives a page away.
  const lost = await page.evaluate(() => {
    const rooms = [...document.querySelectorAll('.posy')].map((el) => el.getBoundingClientRect());
    return [...document.querySelectorAll('.head')].map((el) => { const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; return rooms.findIndex((r) => x > r.left && x < r.right && y > r.top && y < r.bottom); });
  });
  expect(lost).toEqual([0, 1, 1, 2, 1, 0, 3]);
  expect(await page.locator('main').innerText()).not.toMatch(/Private|%|most|best|good|bad|score/i);
  await button(page, "Open today's page").click();
  await expect(line(page)).toBeVisible();
  await expect(page.locator('h1')).toHaveText(/^Saturday, January\s2$/);
  await page.reload();
  await expect(line(page)).toBeVisible();
  await expect(recap(page)).toHaveCount(0);
});

test('can be skipped at once, and counts as played', async ({ page }) => {
  await open(page, DECEMBER, NEW_MONTH, true);
  await button(page, 'Skip').click();
  await expect(line(page)).toBeVisible();
  await page.reload();
  await expect(line(page)).toBeVisible();
  await expect(recap(page)).toHaveCount(0);
});

test('with today already finished, it leads to that page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, [...DECEMBER, { ...sample('one', NEW_MONTH)[0]!, line_text: 'Already written' }], NEW_MONTH, true);
  await button(page, "See today's page").click();
  await expect(page.locator('.kept')).toHaveText('Already written');
});

for (const [why, entries, today] of [
  ['last month has only two pages', pages('2026-12', 'sad', 'joyful'), NEW_MONTH],
  ['a third page was never finished', [...pages('2026-12', 'sad', 'joyful'), { ...sample('one', '2026-12-20')[0]!, status: 'draft', prayed: false } as Entry], NEW_MONTH],
  ['the pages are from the month before last', pages('2026-11', 'sad', 'joyful', 'tired', 'angry'), NEW_MONTH],
  ['the month is not over', DECEMBER, '2026-12-31'],
] as const) {
  test(`stays away when ${why}`, async ({ page }) => {
    await open(page, [...entries], today);
    // As on a device where nothing has played yet.
    await background(page, 'dusk');
    await page.reload();
    await expect(line(page)).toBeVisible();
    await expect(recap(page)).toHaveCount(0);
    expect((await settings(page)).map((s) => s.key)).not.toContain('summary');
  });
}

test('every past month with flowers can play again from the month view', async ({ page }) => {
  await open(page, [...pages('2026-10', 'joyful', 'angry'), ...DECEMBER, ...pages('2027-01', 'tired')], NEW_MONTH);
  await page.getByRole('button', { name: /^See all of/ }).click();
  const watch = page.getByRole('button', { name: /^Watch/ }), earlier = page.getByRole('button', { name: 'Earlier month' });
  await expect(page.locator('.month h1')).toHaveText(/^January/);
  await expect(watch).toHaveCount(0);
  await earlier.click();
  await expect(watch).toHaveText('Watch December grow');
  await watch.click();
  await expect(page.getByRole('heading', { name: 'Your December' })).toBeFocused();
  await expect(bunches(page)).toHaveCount(4);
  await button(page, 'Skip').click();
  await expect(page.locator('.month h1')).toHaveText(/^December/);
  await earlier.click();
  await expect(page.locator('.month h1')).toHaveText(/^November/);
  await expect(watch).toHaveCount(0);
  await earlier.click();
  // Someone who asks for it may see any garden, also one of two flowers.
  await watch.click();
  await expect(bunches(page)).toHaveText(['1 daffodil for a joyful day', '1 thistle for an angry day']);
  await expect(button(page, 'Back to October')).toBeVisible({ timeout: 20_000 });
  await button(page, 'Back to October').click();
  await expect(page.locator('.month h1')).toHaveText(/^October/);
});

test('is a still picture of the whole garden and its bunches when the phone asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, FULL, NEW_MONTH, true);
  await expect(button(page, "Open today's page")).toBeVisible();
  await expect(button(page, 'Skip')).toHaveCount(0);
  await expect(bunches(page)).toHaveCount(9);
  // All 31 in the garden, side by side on one screen, and all 31 in the bunches.
  await expect(page.locator('.head .flower')).toHaveCount(31);
  await expect(page.locator('.posy .flower')).toHaveCount(31);
  const outside = await page.evaluate(() => [...document.querySelectorAll('.head')].filter((el) => { const b = el.getBoundingClientRect(), x = b.x + b.width / 2; return x < 0 || x > innerWidth; }).length);
  expect(outside).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
});

test('on a Sunday the 1st it plays on opening, and the week still comes after Amen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const july = ['2027-07-05', '2027-07-28', '2027-07-30'].map((d) => ({ ...sample('one', d)[0]!, line_text: `Line of ${d}` }));
  await open(page, july, '2027-08-01', true);
  await expect(page.getByRole('heading', { name: 'Your July' })).toBeFocused();
  await button(page, "Open today's page").click();
  await expect(page.locator('h1')).toHaveText(/^Sunday, August\s1$/);
  await page.getByRole('radio', { name: 'Peaceful' }).check();
  await line(page).fill('Mass with Lola.');
  await button(page, 'Pray').click();
  for (let i = 0; i < 5; i++) await button(page, 'Next').click();
  await button(page, 'Amen').click();
  await page.getByRole('button', { name: 'See your week' }).click();
  await expect(page.getByRole('heading', { name: 'Your week' })).toBeFocused();
  await expect(page.locator('.lines li').last()).toContainText('Mass with Lola.');
});

test('plays when the app was left open into a new month', async ({ page }) => {
  await open(page, pages('2026-12', ...Array.from({ length: 31 }, (_, n) => ALL[n % 3]!)), '2026-12-31');
  await expect(page.locator('.kept')).toBeVisible();
  await background(page, 'dusk');
  await page.clock.setFixedTime(new Date('2027-01-01T08:00:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('heading', { name: 'Your December' })).toBeVisible();
  await button(page, 'Skip').click();
  await expect(page.locator('h1')).toHaveText(/^Friday, January\s1$/);
});

test('works offline, changes no page and sends nothing', async ({ page, context, browserName }) => {
  // Playwright cannot reload offline in WebKit, so there the connection drops once the page is open.
  const canReload = browserName !== 'webkit';
  await open(page, DECEMBER, NEW_MONTH, true);
  const before = await stored(page);
  if (canReload) { await page.evaluate(() => navigator.serviceWorker.ready); await background(page, 'sunny'); }
  await context.setOffline(true);
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  if (canReload) await page.reload();
  await expect(bunches(page)).toHaveCount(4);
  await button(page, 'Skip').click();
  await page.getByRole('button', { name: /^See all of/ }).click();
  await page.getByRole('button', { name: 'Earlier month' }).click();
  await page.getByRole('button', { name: 'Watch December grow' }).click();
  await expect(bunches(page)).toHaveCount(4);
  expect(await stored(page)).toEqual(before);
  expect((await settings(page)).find((s) => s.key === 'summary')).toEqual({ key: 'summary', value: '2026-12' });
  expect(sent.filter((r) => !r.startsWith('GET http://localhost') || /iris|sad|Private|summary/.test(r))).toEqual([]);
});

/** What is wrong on the screen right now: words outside it or over each other, words on the bright part of the sky, or a button out of sight. */
const wrong = (page: Page) => page.evaluate(() => {
  const range = document.createRange(), out: string[] = [], b = document.querySelector('.recap > .button')!.getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways');
  if (b.top < 0 || b.bottom > innerHeight) out.push('the button is out of sight');
  const words = [...document.querySelectorAll('.recap h1, .recap li p')].map((el) => { range.selectNodeContents(el); return { text: el.textContent!, r: range.getBoundingClientRect() }; });
  const bright = document.querySelector('.recap .sky .s5')!.getBoundingClientRect().top;
  for (const [i, { text, r }] of words.entries()) {
    if (r.left < 0 || r.right > innerWidth) out.push(`${text} is cut off`);
    if (r.bottom > bright + 1) out.push(`${text} is on the bright part`);
    for (const other of words.slice(i + 1)) if (r.left < other.r.right && r.right > other.r.left && r.top < other.r.bottom && r.bottom > other.r.top) out.push(`${text} touches ${other.text}`);
    for (const posy of document.querySelectorAll('.posy')) { const p = posy.getBoundingClientRect(); if (r.left < p.right && r.right > p.left && r.top < p.bottom - 1 && r.bottom > p.top + 1) out.push(`${text} is over a bunch`); }
  }
  return out;
});

for (const reduced of [false, true]) test(`fits every screen with all nine feelings, ${reduced ? 'as a still picture' : 'from the first moment'}`, async ({ page }) => {
  test.slow();
  if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, FULL, NEW_MONTH, true);
  for (const [width, height, size] of [[320, 568, '100%'], [320, 450, '100%'], [360, 640, '100%'], [375, 553, '100%'], [375, 667, '100%'], [412, 680, '100%'], [390, 844, '100%'], [768, 1024, '100%'], [1024, 1366, '100%'], [844, 390, '100%'], [1280, 800, '100%'], [320, 568, '200%'], [390, 844, '200%'], [1280, 800, '200%']] as const) {
    await page.setViewportSize({ width, height });
    await page.addInitScript((v) => addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = v; }), size);
    await background(page, 'sunny');
    await page.reload();
    await expect(bunches(page)).toHaveCount(9);
    await expect.poll(() => wrong(page), `${width} by ${height}, ${size}`).toEqual([]);
  }
});

for (const scheme of ['light', 'dark'] as const) test(`is accessible on every background, ${scheme}`, async ({ page }) => {
  test.slow();
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await open(page, FULL, NEW_MONTH, true);
  for (const sky of ['dawn', 'sunny', 'dusk', 'snow', 'night', 'lights']) {
    await background(page, sky);
    await page.reload();
    await expect(page.locator(`.recap[data-sky="${sky}"]`)).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), sky).toEqual([]);
  }
  await button(page, "Open today's page").click();
  await page.getByRole('button', { name: /^See all of/ }).click();
  await page.getByRole('button', { name: 'Earlier month' }).click();
  await expect(button(page, 'Watch December grow')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
});

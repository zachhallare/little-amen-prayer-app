import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { HARD_LINES, sample } from '../samples';
import { open, openDay, stored } from './fill';

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const TODAY = '2026-12-31';
const seeMonth = (page: Page) => page.getByRole('button', { name: /^See all of/ }).click();
const month = (page: Page) => page.locator('.month h1');
const flowers = (page: Page) => page.locator('.month li button .flower:visible');

test('shows a flower for each finished day, opens it, and comes back to the same month', async ({ page }) => {
  const pages = sample('demo', TODAY);
  await open(page, pages);
  await seeMonth(page);
  await expect(month(page)).toHaveText('December 2026');
  await expect(flowers(page)).toHaveCount(pages.filter((e) => e.entry_date.startsWith('2026-12')).length);
  await page.getByRole('button', { name: 'Earlier month' }).click();
  await expect(month(page)).toHaveText('November 2026');
  await expect(flowers(page)).toHaveCount(pages.filter((e) => e.entry_date.startsWith('2026-11')).length);
  await openDay(page, /^Thursday, November 5, /);
  await expect(page.getByRole('heading', { name: 'Thursday, November 5' })).toBeVisible();
  await expect(page.locator('.kept')).toHaveText(pages.find((e) => e.entry_date === '2026-11-05')!.line_text);
  await expect(page.locator('.week')).toHaveCount(0);
  await page.getByRole('button', { name: 'See all of November' }).click();
  await expect(month(page)).toHaveText('November 2026');
});

test('a new journal has no month to look at yet', async ({ page }) => {
  await open(page, []);
  await expect(page.getByLabel('One line about your day')).toBeVisible();
  await expect(page.getByRole('button', { name: /^See all of/ })).toHaveCount(0);
});

test('one page alone has one flower and no arrows that go nowhere', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await seeMonth(page);
  await expect(flowers(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^(Earlier|Later) month$/ })).toHaveCount(0);
});

test('holds together with text at twice its size', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, sample('demo', TODAY));
  const twice = () => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; return document.documentElement.scrollWidth - innerWidth; });
  await seeMonth(page);
  expect(await twice()).toBeLessThanOrEqual(0);
  const name = (await month(page).boundingBox())!, arrow = (await page.getByRole('button', { name: 'Earlier month' }).boundingBox())!;
  expect(arrow.y >= name.y + name.height || arrow.x >= name.x + name.width, 'the arrows are clear of the month').toBe(true);
  await openDay(page, /^Wednesday, December 23, /);
  await page.getByRole('button', { name: 'Edit' }).click();
  const card = (await page.locator('.edit .line').boundingBox())!;
  expect(card.x + card.width).toBeLessThanOrEqual(390);
});

test('the day numbers stay apart with text at twice its size on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, sample('demo', TODAY));
  await seeMonth(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const gaps = await page.locator('.bloomed strong').evaluateAll((all) => all.map((el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); })
    .flatMap((box, i, boxes) => { const next = boxes[i + 1]; return next && Math.abs(next.top - box.top) < 2 ? [next.left - box.right] : []; }));
  expect(gaps.length).toBeGreaterThan(20);
  expect(Math.min(...gaps)).toBeGreaterThan(4);
});

test('a half-written page is not a flower yet', async ({ page }) => {
  await open(page, [...sample('demo', TODAY), { ...sample('one', TODAY)[0]!, status: 'draft', prayed: false }]);
  await seeMonth(page);
  await page.getByRole('button', { name: 'Thursday, December 31, not written yet' }).click();
  await expect(page.getByLabel('One line about your day')).toHaveValue('I passed the exam.');
});

test('empty months are gentle, and a missed day looks like a day to come', async ({ page }) => {
  await open(page, [{ ...sample('one', '2026-10-05')[0]! }], '2027-01-15');
  await page.getByRole('button', { name: 'See all of January' }).click();
  await expect(page.getByRole('status')).toHaveText('The first flower of January can grow today.');
  const looks = await page.locator('.month li > span').evaluateAll((all) => new Set(all.map((el) => el.innerHTML.replace(/\d+/g, '') + getComputedStyle(el).color)).size);
  expect(looks).toBe(1);
  await page.getByRole('button', { name: 'Earlier month' }).click();
  await expect(month(page)).toHaveText('December 2026');
  await expect(page.getByRole('status')).toHaveText('December was a quiet month. Gardens rest too.');
  expect(await page.locator('.month').innerText()).not.toMatch(/miss|fail|lost|forgot|skipped/i);
});

test('stops at the first and the current month, and the keyboard keeps its place', async ({ page }) => {
  await open(page, sample('demo', TODAY)); // October to December
  await seeMonth(page);
  const earlier = page.getByRole('button', { name: 'Earlier month' }), later = page.getByRole('button', { name: 'Later month' });
  await expect(later).toBeDisabled();
  await earlier.focus();
  await page.keyboard.press('Enter');
  await expect(earlier).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(month(page)).toHaveText('October 2026');
  await expect(earlier).toBeDisabled();
  await expect(later).toBeFocused();
  await expect(page.getByLabel('Year')).toHaveCount(0);
});

test('jumps between years, and says the year on an older page', async ({ page }) => {
  await open(page, sample('worst', TODAY));
  await seeMonth(page);
  await page.getByLabel('Year').selectOption('2020');
  await expect(month(page)).toHaveText('December 2020');
  while (await flowers(page).count() === 0) await page.getByRole('button', { name: 'Earlier month' }).click();
  await page.locator('.month li button').click();
  await expect(page.locator('#card-day')).toHaveText(/, 2020$/);
  await page.getByRole('button', { name: 'Open this page' }).click();
  await expect(page.locator('h1')).toHaveText(/, 2020$/);
  await page.getByRole('button', { name: "Open today's page" }).click();
  await expect(page.locator('h1')).toHaveText(/^Thursday, December\s31$/);
});

test('changes a line and nothing else, and it stays changed', async ({ page }) => {
  await open(page, sample('demo', TODAY));
  await seeMonth(page);
  await openDay(page, /^Wednesday, December 23, /);
  const before = await stored(page);
  await page.getByRole('button', { name: 'Edit' }).click();
  const box = page.getByLabel('Change your line');
  await expect(box).toBeFocused();
  await box.fill('  ');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Write a line.')).toBeVisible();
  await box.fill('Changed & <b>kept</b>.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.kept')).toHaveText('Changed & <b>kept</b>.');
  await expect(page.locator('.after [role="status"]')).toHaveText('Saved');
  await expect(page.getByRole('button', { name: 'Edit' })).toBeFocused();
  const now = Date.parse(`${TODAY}T10:00:00`), after = await stored(page);
  expect(after).toHaveLength(before.length);
  for (const old of before) {
    const is = after.find((e) => e.id === old.id);
    if (old.entry_date !== '2026-12-23') expect(is).toEqual(old);
    else expect(is).toEqual({ ...old, line_text: 'Changed & <b>kept</b>.', updated_at: is!.updated_at });
  }
  expect(after.find((e) => e.entry_date === '2026-12-23')!.updated_at).toBeGreaterThanOrEqual(now);
});

test('cancelling an edit leaves the line alone', async ({ page }) => {
  await open(page, sample('demo', TODAY));
  await page.getByRole('button', { name: /30.*, / }).first().click();
  const before = await stored(page), line = await page.locator('.kept').textContent();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Change your line').fill('Never mind');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.kept')).toHaveText(line!);
  expect(await stored(page)).toEqual(before);
});

test('an edit that cannot be saved keeps the words on screen', async ({ page }) => {
  await open(page, sample('demo', TODAY));
  await page.getByRole('button', { name: /30.*, / }).first().click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await page.getByLabel('Change your line').fill('Not lost');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  await expect(page.getByLabel('Change your line')).toHaveValue('Not lost');
});

test('leaving the app during an edit never loses it, even past midnight', async ({ page }) => {
  await open(page, sample('demo', TODAY));
  await page.getByRole('button', { name: /30.*, / }).first().click();
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await back();
  await expect(page.locator('h1')).toHaveText('Wednesday, December 30');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Change your line').fill('Half a change');
  await page.clock.setFixedTime(new Date('2027-01-01T08:00:00'));
  await back();
  await expect(page.getByLabel('Change your line')).toHaveValue('Half a change');
  await page.getByRole('button', { name: 'Cancel' }).click();
  // Nobody leaves the app and comes back within the same moment, so this waits until Cancel is done.
  await expect(async () => { await back(); await expect(page.locator('h1')).toHaveText(/^Friday, January\s1$/, { timeout: 500 }); }).toPass({ timeout: 10_000 });
});

test('looking back works offline, and nothing is sent', async ({ page, context, browserName }) => {
  // Playwright cannot reload offline in WebKit, so there the connection drops once the page is open. Test the rest on a real iPhone.
  const canReload = browserName !== 'webkit';
  await open(page, sample('demo', TODAY));
  if (canReload) await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  if (canReload) await page.reload();
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await seeMonth(page);
  await openDay(page, /^Wednesday, December 23, /);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Change your line').fill('Written on a plane');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.kept')).toHaveText('Written on a plane');
  if (canReload) await page.reload();
  await seeMonth(page);
  await openDay(page, /^Wednesday, December 23, /);
  await expect(page.locator('.kept')).toHaveText('Written on a plane');
  expect(sent.filter((r) => !r.startsWith('GET http://localhost') || r.includes('plane'))).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`looking back is accessible and never scrolls sideways, ${scheme}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    const check = async (page: Page) => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      for (const width of [320, 360, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 740 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
      }
      await page.setViewportSize({ width: 390, height: 740 });
    };
    test('month, quiet month, and every hard line in the editor', async ({ page }) => {
      test.slow();
      await open(page, sample('worst', TODAY));
      await seeMonth(page);
      await check(page);
      await page.getByRole('button', { name: 'Earlier month' }).click();
      await check(page);
      await page.getByRole('button', { name: 'Later month' }).click();
      for (let n = 0; n < HARD_LINES.length; n++) {
        await page.locator('.month li button[aria-label*="December"]').nth(HARD_LINES.length - 1 - n).click();
        await expect(page.locator('.pane[data-at="0"] .wrote')).toHaveText(HARD_LINES[n]!);
        await page.getByRole('button', { name: 'Open this page' }).click();
        await expect(page.locator('.kept')).toHaveText(HARD_LINES[n]!);
        await page.getByRole('button', { name: 'Edit' }).click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        if (n === 0) await check(page);
        await page.getByRole('button', { name: 'Cancel' }).click();
        await seeMonth(page);
      }
    });
  });
}

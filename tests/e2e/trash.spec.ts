import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { shiftDay } from '../../src/lib/dates';
import type { Entry } from '../../src/lib/db';
import { HARD_LINES } from '../samples';
import { open, openDay, stored } from './fill';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const TODAY = '2026-12-31', NOW = new Date(`${TODAY}T10:00:00`).getTime(), DAY = 86_400_000;
const page_ = (back: number, line: string, more: Partial<Entry> = {}): Entry => {
  const day = shiftDay(TODAY, -back);
  return { id: `t-${day}`, entry_date: day, feeling_id: 'sad', prayer_id: 'sad-1', line_text: line, status: 'saved', prayed: true, created_at: 1, updated_at: 1, ...more };
};
/** A page deleted this many days ago. */
const thrown = (back: number, line: string, ago = 0) => page_(back, line, { deleted_at: NOW - ago * DAY, updated_at: NOW - ago * DAY });
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const rows = (page: Page) => page.locator('.lines li');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
async function finish(page: Page, line: string) {
  await page.getByRole('radio', { name: 'Grateful' }).check();
  await page.locator('#line').fill(line);
  await button(page, 'Pray').click();
  await button(page, 'Next').click();
  for (const n of [1, 2, 3]) { await button(page, 'Next').click(); await expect(page.getByText(`${n} of 3`)).toBeVisible(); }
  await button(page, 'Next').click();
  await button(page, 'Amen').click();
  await button(page, "See today's page").click();
}

test('moves a page to the trash and brings it back exactly as it was', async ({ page }) => {
  const kept = [page_(0, 'Today'), page_(1, 'Yesterday')];
  await open(page, kept);
  await expect(page.locator('.plot figcaption')).toHaveText('2 flowers this December. 2 days in a row.');
  await button(page, 'Delete').click();
  await expect(heading(page, 'Trash')).toBeFocused();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Thursday, December 31');
  await expect(rows(page)).toContainText('Today');
  await expect(rows(page)).toContainText('30 days left');
  expect((await stored(page)).find((e) => e.entry_date === TODAY)).toMatchObject({ line_text: 'Today', deleted_at: NOW });
  await button(page, /^Restore/).click();
  await expect(heading(page, 'Thursday, December 31')).toBeFocused();
  await expect(page.locator('.kept')).toHaveText('Today');
  await expect(page.locator('.plot figcaption')).toHaveText('2 flowers this December. 2 days in a row.');
  const back = (await stored(page)).find((e) => e.entry_date === TODAY)!;
  expect(back).toEqual({ ...kept[0], updated_at: back.updated_at });
});

test('a deleted page leaves the week and the month, and the trash can be found from there', async ({ page }) => {
  await open(page, [page_(0, 'Today'), page_(2, 'Going'), page_(3, 'Staying')]);
  const week = page.getByRole('navigation', { name: 'This week' });
  await week.getByRole('button', { name: /29/ }).click();
  await expect(page.locator('.kept')).toHaveText('Going');
  await button(page, 'Delete').click();
  await expect(heading(page, 'Trash')).toBeVisible();
  await button(page, 'See all of December').click();
  await expect(button(page, /December 28, Sad/)).toBeVisible();
  await expect(button(page, /December 29/)).toHaveCount(0);
  await button(page, 'Trash').click();
  await expect(rows(page)).toContainText('Going');
  await button(page, "Open today's page").click();
  await expect(week.getByRole('button', { name: /29/ })).toBeDisabled();
});

test('there is no way to an empty trash', async ({ page }) => {
  await open(page, [page_(0, 'Today')]);
  await button(page, 'See all of December').click();
  await expect(heading(page, /December/)).toBeVisible();
  await expect(button(page, 'Trash')).toHaveCount(0);
});

test('the trash can still be reached when every page is in it', async ({ page }) => {
  await open(page, [page_(5, 'The only one')]);
  await button(page, 'See all of December').click();
  await openDay(page, /December 26, Sad/);
  await button(page, 'Delete').click();
  await expect(button(page, /See all of/)).toHaveCount(0);
  await button(page, "Open today's page").click();
  await expect(page.locator('#line')).toBeVisible();
  await button(page, 'Settings').click();
  await button(page, 'Open the trash').click();
  await button(page, /^Restore/).click();
  await expect(page.locator('.kept')).toHaveText('The only one');
});

test('a day in the trash offers its old line back, or takes a new one in its place', async ({ page }) => {
  await open(page, [thrown(0, 'Old line'), page_(1, 'Yesterday')]);
  await expect(page.getByText('You deleted a page from this day.')).toBeVisible();
  await button(page, 'Restore it').click();
  await expect(page.locator('.kept')).toHaveText('Old line');
  await button(page, 'Delete').click();
  await button(page, "Open today's page").click();
  await page.locator('#line').fill('New line');
  await expect(button(page, 'Restore it instead of this line')).toBeVisible();
  await expect.poll(async () => (await stored(page)).find((e) => e.entry_date === TODAY)?.line_text).toBe('New line');
  await page.reload(); // The old line is still there after the draft was saved.
  await expect(page.locator('#line')).toHaveValue('New line');
  await expect(button(page, 'Restore it instead of this line')).toBeVisible();
  await finish(page, 'New line');
  await expect(page.locator('.kept')).toHaveText('New line');
  await button(page, 'See all of December').click();
  await expect(button(page, 'Trash')).toHaveCount(0);
  expect(JSON.stringify(await stored(page))).not.toContain('Old line');
});

test('the trash says when restoring replaces a line that is being written', async ({ page }) => {
  await open(page, [thrown(0, 'Old line'), page_(1, 'Yesterday')]);
  await page.locator('#line').fill('Half a thought');
  await expect.poll(async () => (await stored(page)).find((e) => e.entry_date === TODAY)?.line_text).toBe('Half a thought');
  await button(page, 'See all of December').click();
  await button(page, 'Trash').click();
  await expect(rows(page)).toContainText('This replaces the line you are writing.');
});

test('counts down, and removes the words for good after 30 days', async ({ page }) => {
  await open(page, [page_(0, 'Today'), thrown(40, 'Last day', 29.5), thrown(41, 'Secret words', 30), thrown(42, 'Half way', 15)]);
  await expect.poll(async () => JSON.stringify(await stored(page))).not.toContain('Secret words');
  expect((await stored(page)).find((e) => e.id === thrown(41, '').id)).toMatchObject({ line_text: '', feeling_id: null, prayer_id: null });
  await button(page, 'See all of December').click();
  await button(page, 'Trash').click();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText('15 days left');
  await expect(rows(page).nth(1)).toContainText('1 day left');
});

test('says so when deleting fails, and keeps the page', async ({ page }) => {
  await open(page, [page_(0, 'Today')]);
  await expect(page.locator('.kept')).toBeVisible();
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await button(page, 'Delete').click();
  await expect(page.getByRole('alert')).toHaveText('This page could not be deleted. Please try again.');
  await expect(page.locator('.kept')).toHaveText('Today');
});

test('says so when restoring fails, and keeps the page in the trash', async ({ page }) => {
  await open(page, [thrown(0, 'Old line'), page_(1, 'Yesterday')]);
  await expect(button(page, 'Restore it')).toBeVisible();
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await button(page, 'Restore it').click();
  await expect(page.getByRole('alert')).toHaveText('This page could not be restored. Please try again.');
  await button(page, 'See all of December').click();
  await button(page, 'Trash').click();
  await button(page, /^Restore/).click();
  await expect(page.getByRole('alert')).toHaveText('This page could not be restored. Please try again.');
  await expect(rows(page)).toContainText('Old line');
});

test('Edit and Delete are large enough and far enough apart to tap the right one', async ({ page }) => {
  await open(page, [page_(0, 'Today')]);
  const edit = (await button(page, 'Edit').boundingBox())!, del = (await button(page, 'Delete').boundingBox())!;
  for (const box of [edit, del]) { expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44); }
  expect(del.x - (edit.x + edit.width)).toBeGreaterThanOrEqual(8);
});

test('the trash empties while it is open when another tab restores its last page', async ({ page, context }) => {
  await open(page, [thrown(0, 'Old line'), page_(1, 'Yesterday')]);
  await button(page, 'See all of December').click();
  await button(page, 'Trash').click();
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(NOW));
  await other.goto('/app/');
  await button(other, 'Restore it').click();
  await expect(other.locator('.kept')).toHaveText('Old line');
  await button(page, /^Restore/).click(); // Already restored, so it simply opens.
  await expect(page.locator('.kept')).toHaveText('Old line');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('deletes and restores with the keyboard alone', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Tab skips buttons in WebKit unless a system setting is on.');
  await open(page, [page_(0, 'Today'), page_(1, 'Yesterday')]);
  await button(page, 'Edit').focus();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Delete')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Trash')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, /^Restore/)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.kept')).toHaveText('Today');
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('deletes and restores without a connection, and after starting without one', async ({ page, context, browserName }) => {
    await open(page, [page_(0, 'Today'), page_(1, 'Yesterday')]);
    if (browserName !== 'webkit') await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await button(page, 'Delete').click();
    await expect(rows(page)).toContainText('Today');
    if (browserName !== 'webkit') { await page.reload(); await button(page, 'Restore it').click(); } else await button(page, /^Restore/).click();
    await expect(page.locator('.kept')).toHaveText('Today');
  });
});

for (const scheme of ['light', 'dark'] as const) {
  test(`shows every hard line, reads well and never scrolls sideways, ${scheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, [thrown(0, HARD_LINES[1]!), page_(1, 'Yesterday'), ...HARD_LINES.map((line, n) => thrown(400 + n, line, n + 1))]);
    const check = async (what: string) => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), what).toEqual([]);
      for (const size of [100, 200]) {
        await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size);
        for (const width of [320, 360, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 740 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${what}, ${width}px, ${size}% text`).toBeLessThanOrEqual(width);
        }
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      await page.setViewportSize({ width: 390, height: 740 });
    };
    await check('a day in the trash');
    await button(page, 'See all of December').click();
    await check('the month');
    await button(page, 'Trash').click();
    await expect(page.locator('.lines strong')).toHaveText([HARD_LINES[1]!, ...HARD_LINES]);
    await check('the trash');
  });
}

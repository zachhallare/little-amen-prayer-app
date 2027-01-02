import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';
import { HARD_LINES, sample } from '../samples';
import { open, stored } from './fill';

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const SUNDAY = '2027-01-03';
/** Finished pages on these days, each with its own line. */
const kept = (...days: string[]): Entry[] => days.map((d, n) => ({ ...sample('one', d)[0]!, feeling_id: (['joyful', 'sad', 'tired'] as const)[n % 3]!, line_text: `Line of ${d}` }));
const see = (page: Page) => page.getByRole('button', { name: 'See your week' });
const rows = (page: Page) => page.locator('.lines li');
async function pray(page: Page, line: string) {
  await page.getByRole('radio', { name: 'Peaceful' }).check();
  await page.getByLabel('One line about your day').fill(line);
  await page.getByRole('button', { name: 'Pray', exact: true }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
}

test('shows the week right after Amen on a Sunday, with each flower and line', async ({ page }) => {
  await open(page, kept('2026-12-20', '2026-12-28', '2026-12-31', '2027-01-02'), SUNDAY);
  await pray(page, 'Mass with Lola.');
  await expect(see(page)).toBeVisible({ timeout: 12_000 });
  await see(page).click();
  await expect(page.getByRole('heading', { name: 'Your week' })).toBeFocused();
  await expect(page.getByText('December 28 to January 3')).toBeVisible();
  await expect(rows(page)).toHaveText([
    'Monday, SadLine of 2026-12-28', 'Tuesday and Wednesday were quiet days.', 'Thursday, TiredLine of 2026-12-31',
    'Friday was a quiet day.', 'Saturday, JoyfulLine of 2027-01-02', 'Sunday, PeacefulMass with Lola.',
  ]);
  await expect(page.locator('.hero .bloom[data-on="true"]')).toHaveCount(4);
  await rows(page).first().getByRole('button').click();
  await expect(page.locator('.kept')).toHaveText('Line of 2026-12-28');
  await see(page).click();
  await page.getByRole('button', { name: "Open today's page" }).click();
  await expect(page.locator('.kept')).toHaveText('Mass with Lola.');
});

test('before writing on a Sunday, the week waits behind a link and today is still open', async ({ page }) => {
  await open(page, kept('2026-12-29', '2026-12-30'), SUNDAY);
  await see(page).click();
  await expect(rows(page)).toHaveText(['Tuesday, JoyfulLine of 2026-12-29', 'Wednesday, SadLine of 2026-12-30', 'Thursday and Friday were quiet days.', 'SaturdayYou can still fill this in.', 'SundayThere is still room for today.']);
  expect(await page.locator('main').innerText()).not.toMatch(/miss|fail|lost|forgot|skip|only|0 /i);
  await rows(page).nth(3).getByRole('button').click();
  await expect(page.locator('h1')).toHaveText(/^Saturday, January\s2$/);
  await expect(page.getByLabel('One line about your day')).toBeVisible();
});

for (const [when, today, entries] of [
  ['on a Saturday', '2027-01-02', kept('2026-12-30')],
  ['on a Monday', '2027-01-04', kept('2027-01-01')],
  ['on a Sunday with nothing to look back on', SUNDAY, kept('2026-12-27')],
] as const) {
  test(`stays away ${when}`, async ({ page }) => {
    await open(page, [...entries], today);
    await expect(page.getByRole('button', { name: /^See all of/ })).toBeVisible();
    await expect(see(page)).toHaveCount(0);
  });
}

test('someone who began this Sunday goes straight to their page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, [], SUNDAY);
  await pray(page, 'My first line.');
  await page.getByRole('button', { name: "See today's page" }).click();
  await expect(page.locator('.kept')).toHaveText('My first line.');
});

test('moves on to Monday when left open overnight', async ({ page }) => {
  await open(page, kept('2026-12-30'), SUNDAY);
  await see(page).click();
  await page.clock.setFixedTime(new Date('2027-01-04T08:00:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('h1')).toHaveText(/^Monday, January\s4$/);
});

test('works offline, stores nothing and sends nothing', async ({ page, context, browserName }) => {
  // Playwright cannot reload offline in WebKit, so there the connection drops once the page is open. Test the rest on a real iPhone.
  const canReload = browserName !== 'webkit';
  await open(page, kept('2026-12-29', '2026-12-30'), SUNDAY);
  if (canReload) await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  if (canReload) await page.reload();
  const before = await stored(page), sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await see(page).click();
  await expect(rows(page).first()).toContainText('Line of 2026-12-29');
  expect(await stored(page)).toEqual(before);
  // The app may still fetch its own fonts, but nothing else.
  const own = `GET ${new URL(page.url()).origin}/_astro/`;
  expect(sent.filter((r) => !r.startsWith(own) || /[?#]|Line of/.test(r))).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`accessible with every hard line, ${scheme}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    test('your week', async ({ page }) => {
      test.slow();
      // Two weeks, so that all ten hard lines are seen.
      for (const lines of [HARD_LINES.slice(0, 6), HARD_LINES.slice(4)]) {
        const days = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
        await open(page, kept(...days).map((e, n) => ({ ...e, line_text: lines[n]! })), SUNDAY);
        await see(page).click();
        await expect(page.locator('.lines strong')).toHaveText(lines);
        expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
        for (const width of [320, 360, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 740 });
          await page.waitForTimeout(150);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
          // No flower stands behind the title or the dates.
          const at = await page.evaluate(() => { const range = document.createRange(), words = [...document.querySelectorAll('.hero h1, .hero .rubric')].flatMap((el) => { range.selectNodeContents(el); return [...range.getClientRects()]; });
            return [...document.querySelectorAll('.hero .bloom')].map((el) => el.getBoundingClientRect()).filter((b) => words.some((w) => b.left < w.right && b.right > w.left && b.top < w.bottom && b.bottom > w.top)).length; });
          expect(at, `flowers behind the words at ${width}px`).toBe(0);
        }
      }
    });
  });
}

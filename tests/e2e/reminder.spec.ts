import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sample } from '../samples';
import { open, stored } from './fill';

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });
// These watch what leaves the page, and requests that pass through the offline helper cannot be seen or changed.
test.use({ serviceWorkers: 'block' });

const TODAY = '2026-12-31';
const offer = (page: Page) => page.getByText('Get a daily reminder');
const time = (page: Page) => page.getByLabel('Every day at');
const add = (page: Page, to: 'Apple' | 'Outlook') => page.getByRole('button', { name: to, exact: true });
const google = (page: Page) => page.getByRole('link', { name: 'Google', exact: true });
/** Presses a button and gives back the calendar file that arrives, with its address. */
async function file(page: Page, to: 'Apple' | 'Outlook') {
  const [download] = await Promise.all([page.waitForEvent('download'), add(page, to).click()]);
  return { name: download.suggestedFilename(), from: download.url(), text: readFileSync(await download.path(), 'utf8') };
}

test('a finished page offers a reminder, and Google Calendar opens filled in', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await expect(time(page)).toBeHidden();
  await offer(page).click();
  await expect(time(page)).toHaveValue('21:00');
  await time(page).fill('06:45');
  const to = new URL((await google(page).getAttribute('href'))!);
  expect(to.origin).toBe('https://calendar.google.com');
  // It starts tomorrow, because today's page is already finished.
  expect(to.searchParams.get('dates')).toBe('20270101T064500/20270101T065000');
  expect(to.searchParams.get('recur')).toBe('RRULE:FREQ=DAILY');
  expect(to.href).not.toContain('exam'); // The line on this page is "I passed the exam."
  await expect(google(page)).toHaveAttribute('target', '_blank');
  await expect(google(page)).toHaveAttribute('rel', 'noopener');
  // Google's page is not needed here, only what this page says once it opens.
  await page.context().route('https://calendar.google.com/**', (route) => route.fulfill({ body: 'Google Calendar' }));
  await Promise.all([page.context().waitForEvent('page'), google(page).click()]);
  await expect(page.getByText('It starts tomorrow. Before you save, check that it repeats daily and alerts you on time.')).toBeVisible();
});

for (const to of ['Apple', 'Outlook'] as const) {
  test(`${to} gets a calendar file with the chosen time`, async ({ page, browserName }) => {
    await open(page, sample('one', TODAY));
    await offer(page).click();
    await time(page).fill('23:58');
    const got = await file(page, to);
    expect(got.name).toBe('little-amen.ics');
    expect(got.text).toContain('DTSTART:20270101T235800\r\nDTEND:20270102T000300\r\nRRULE:FREQ=DAILY');
    expect(got.text).not.toContain('exam');
    // iPhones only open a calendar file that comes from a real address. Every other device makes its own.
    expect(got.from).toMatch(browserName === 'webkit' ? /^http:.*\/api\/reminder\/little-amen\.ics\?time=23%3A58&first=2027-01-01$/ : /^blob:/);
    await expect(page.getByText('It starts tomorrow. Open the file to add it to your calendar.')).toBeVisible();
    await expect(page.locator('.kept')).toBeVisible();
  });
}

test('remembers the time, and says how to avoid two reminders', async ({ page }) => {
  await open(page, sample('one', TODAY));
  const before = await stored(page);
  await offer(page).click();
  await expect(page.getByText(/^Delete the old one/)).toHaveCount(0);
  await time(page).fill('07:30');
  await file(page, 'Apple');
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(time(page)).toHaveValue('07:30');
  const twice = page.getByText('Delete the old one in your calendar first, or both will ring.');
  await expect(twice).toHaveCount(0); // Nothing has changed yet.
  await time(page).fill('08:00');
  await expect(twice).toBeVisible();
  await file(page, 'Apple');
  await expect(twice).toHaveCount(0);
  expect(await stored(page)).toEqual(before);
});

test('a time that is only looked at is not remembered', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await offer(page).click();
  await time(page).fill('07:30');
  await page.reload();
  await offer(page).click();
  await expect(time(page)).toHaveValue('21:00');
});

test('asks for a time when it was cleared, and adds nothing', async ({ page, context }) => {
  await open(page, sample('one', TODAY));
  await offer(page).click();
  await time(page).fill('');
  const came: string[] = [];
  page.on('download', () => came.push('file'));
  context.on('page', () => came.push('tab'));
  for (const button of [google(page), add(page, 'Apple'), add(page, 'Outlook')]) {
    await button.click();
    await expect(page.getByText('Pick a time.')).toBeVisible();
  }
  expect(came).toEqual([]);
  await time(page).fill('20:15');
  await expect(page.getByText('Pick a time.')).toHaveCount(0);
});

test('stays off pages that are not today', async ({ page }) => {
  await open(page, sample('demo', TODAY));
  await expect(offer(page)).toHaveCount(0); // Today is still being written.
  await page.getByRole('button', { name: /30.*, / }).first().click();
  await expect(page.locator('.kept')).toBeVisible();
  await expect(offer(page)).toHaveCount(0);
});

test('works offline, and sends nothing', async ({ page, context, browserName }) => {
  await open(page, sample('one', TODAY));
  await offer(page).click();
  await context.setOffline(true);
  const got = await file(page, 'Apple');
  expect(got.from).toMatch(/^blob:/);
  expect(got.text).toContain('DTSTART:20270101T210000');
  await expect(page.locator('.kept')).toBeVisible();
  // An iPhone may not open a file made by the page, so it is told what to do.
  await expect(page.getByText('If your calendar did not open, try again when you are online.')).toHaveCount(browserName === 'webkit' ? 1 : 0);
});

test.describe('with the offline helper on', () => {
  test.use({ serviceWorkers: 'allow' });
  test('works when the app is opened without a connection', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright cannot reload offline in WebKit. Test it on a real iPhone.');
    await open(page, sample('one', TODAY));
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await offer(page).click();
    expect((await file(page, 'Outlook')).text).toContain('RRULE:FREQ=DAILY');
  });
});

for (const [what, answer] of [['is missing', { status: 404, contentType: 'text/html', body: '<h1>Not here</h1>' }], ['is not a calendar', { status: 200, contentType: 'text/html', body: '<h1>Sign in to this Wi-Fi</h1>' }]] as const) {
  test(`never leaves the journal for an error page when the file ${what}`, async ({ page }) => {
    await page.route('**/api/reminder/**', (route) => route.fulfill(answer));
    await open(page, sample('one', TODAY));
    await offer(page).click();
    expect((await file(page, 'Apple')).text).toContain('BEGIN:VCALENDAR');
    await expect(page.locator('.kept')).toBeVisible();
  });
}

test('works with the keyboard alone', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari skips links and buttons with Tab unless the person turns that on.');
  await open(page, sample('one', TODAY));
  await page.locator('summary', { hasText: 'Get a daily reminder' }).focus();
  await page.keyboard.press('Enter');
  await expect(time(page)).toBeVisible();
  await add(page, 'Outlook').focus();
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  expect(download.suggestedFilename()).toBe('little-amen.ics');
  await expect(add(page, 'Outlook')).toBeFocused();
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the reminder is accessible and never scrolls sideways, ${scheme}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    test('with every message showing', async ({ page, browserName }) => {
      test.slow();
      await open(page, sample('one', TODAY));
      await offer(page).click();
      await time(page).fill('23:58');
      await file(page, 'Apple');
      // Chrome's phone mode widens the window to fit what overflows, so the page is held against the width that was asked for.
      const sideways = (width: number) => page.evaluate((w) => document.documentElement.scrollWidth - w, width);
      for (const size of ['100%', '200%']) {
        await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);
        expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
        for (const width of [320, 360, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 740 });
          expect(await sideways(width), `${size} at ${width}px`).toBeLessThanOrEqual(0);
          // The three calendars stand under their label, never beside it.
          // Both are measured at the same moment, because the page can still be settling into its new width.
          expect(await page.locator('.calendars').evaluate((el) => el.querySelector('.choice')!.getBoundingClientRect().top - el.querySelector('legend')!.getBoundingClientRect().bottom), `${size} at ${width}px`).toBeGreaterThanOrEqual(0);
          // The whole time can be read. Safari's engine on a computer has no real time box, so only Chrome is measured.
          if (browserName === 'chromium') expect(await time(page).evaluate((el: HTMLElement) => { const has = el.offsetWidth; el.style.cssText = 'flex: none; width: max-content; min-width: 0; max-width: none'; const needs = el.offsetWidth; el.style.cssText = ''; return needs - has; }), `time, ${size} at ${width}px`).toBeLessThanOrEqual(0);
          // No name is cut off inside its button.
          expect(await page.locator('.calendars legend, .choice').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), `${size} at ${width}px`).toEqual([]);
        }
      }
    });
  });
}

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sample } from '../samples';
import { open, stored } from './fill';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const TODAY = '2026-12-31', LIGHT = 'rgb(250, 246, 236)', DARK = 'rgb(17, 26, 22)';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const paper = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const dark = (page: Page) => page.getByRole('group', { name: 'Dark mode' });
const bar = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter((m) => matchMedia(m.media).matches).map((m) => m.content));
const settings = async (page: Page) => { await button(page, 'Settings').click(); await expect(heading(page, 'Settings')).toBeFocused(); };
const everything = (page: Page) => page.evaluate(() => new Promise<number>((done) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const tx = req.result.transaction(['entries', 'settings']), a = tx.objectStore('entries').count(), b = tx.objectStore('settings').count(); tx.oncomplete = () => { req.result.close(); done(a.result + b.result + localStorage.length); }; };
}));

test('opens from a page being written, and keeps its line', async ({ page }) => {
  await open(page, []);
  await page.locator('#line').fill('Half a thought');
  await settings(page);
  await button(page, "Open today's page").click();
  await expect(page.locator('#line')).toHaveValue('Half a thought');
});

test('opens from a finished page, and goes back', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await settings(page);
  await button(page, "Open today's page").click();
  await expect(page.locator('.kept')).toBeVisible();
});

test('dark mode follows the device until the person chooses, and is remembered on every page', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, sample('one', TODAY));
  await settings(page);
  await expect(dark(page).getByRole('radio', { name: 'Same as device' })).toBeChecked();
  expect([await paper(page), await bar(page)]).toEqual([DARK, ['#183328']]);
  await dark(page).getByRole('radio', { name: 'Off' }).check();
  expect([await paper(page), await bar(page)]).toEqual([LIGHT, ['#1d3b2e']]);
  await page.emulateMedia({ colorScheme: 'light' });
  await dark(page).getByRole('radio', { name: 'On' }).check();
  expect([await paper(page), await bar(page)]).toEqual([DARK, ['#183328']]);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  for (const path of ['/', '/talk/', '/privacy/']) { await page.goto(path); expect([path, await paper(page), await bar(page)]).toEqual([path, DARK, ['#183328']]); }
  // In the journal, the bar has the color of the sky above the garden. Settings is green.
  await page.goto('/app/');
  await expect.poll(() => bar(page)).toEqual(['#23384b']);
  expect(await paper(page)).toBe(DARK);
  await settings(page);
  await expect(dark(page).getByRole('radio', { name: 'On' })).toBeChecked();
  await dark(page).getByRole('radio', { name: 'Same as device' }).check();
  expect([await paper(page), await bar(page)]).toEqual([LIGHT, ['#1d3b2e']]);
  await page.reload();
  expect(await paper(page)).toBe(LIGHT);
});

test('the chosen colors are there before anything is drawn', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('theme', 'dark'));
  await page.addInitScript(() => {
    new MutationObserver((_, me) => { if (document.body) { me.disconnect(); (window as unknown as { early: string | undefined }).early = document.documentElement.dataset['theme']; } }).observe(document, { childList: true, subtree: true });
  });
  for (const path of ['/', '/app/']) { await page.goto(path); expect(await page.evaluate(() => (window as unknown as { early: string | undefined }).early), path).toBe('dark'); }
  expect(await paper(page)).toBe(DARK);
});

test('another open tab changes color too', async ({ page, context }) => {
  await open(page, sample('one', TODAY));
  const other = await context.newPage();
  await other.goto('/');
  await settings(page);
  await dark(page).getByRole('radio', { name: 'On' }).check();
  await expect.poll(() => paper(other)).toBe(DARK);
});

test('a reminder that was added is changed in settings, and no longer offered on the finished page', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await settings(page);
  const time = page.getByLabel('Every day at');
  await expect(time).toHaveValue('21:00');
  await time.fill('07:30');
  await Promise.all([page.waitForEvent('download'), button(page, 'Outlook').click()]);
  await expect(page.getByText('It starts tomorrow. Open the file to add it to your calendar.')).toBeVisible();
  await button(page, "Open today's page").click();
  await expect(page.locator('.kept')).toBeVisible();
  await expect(page.getByText('Get a daily reminder')).toHaveCount(0);
  await settings(page);
  await expect(time).toHaveValue('07:30');
  await time.fill('08:00');
  await expect(page.getByText('Delete the old one in your calendar first, or both will ring.')).toBeVisible();
});

test('nothing jumps when the saved time arrives late', async ({ page }) => {
  await open(page, sample('one', TODAY));
  // Keeps the settings busy, as a slow phone would, until the page has been looked at.
  await page.evaluate(() => new Promise<void>((ready) => {
    const req = indexedDB.open('little-amen');
    req.onsuccess = () => {
      const store = req.result.transaction('settings', 'readwrite').objectStore('settings');
      const hold = () => { if (!document.body.dataset['go']) store.get('none').onsuccess = hold; else req.result.close(); };
      store.put({ key: 'reminder', value: '06:15' }).onsuccess = () => { hold(); ready(); };
    };
  }));
  await settings(page);
  const top = () => page.getByRole('region', { name: 'Your data' }).evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const before = await top();
  await expect(page.getByLabel('Every day at')).toBeHidden(); // Not to be used before it is right.
  await page.evaluate(() => { document.body.dataset['go'] = 'yes'; });
  await expect(page.getByLabel('Every day at')).toHaveValue('06:15');
  expect(await top()).toBe(before);
});

test('shows how many pages are in the trash, and opens it', async ({ page }) => {
  await open(page, sample('trash', TODAY));
  await settings(page);
  await expect(page.getByText('10 deleted pages')).toBeVisible();
  await button(page, 'Open the trash').click();
  await expect(heading(page, 'Trash')).toBeFocused();
});

test('an empty trash has no button', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await settings(page);
  await expect(page.getByText('The trash is empty.')).toBeVisible();
  await expect(button(page, 'Open the trash')).toHaveCount(0);
});

test('deletes everything on the device, only after a clear yes', async ({ page }) => {
  const pages = sample('trash', TODAY);
  await open(page, [...pages, { ...pages[0]!, id: 'draft', entry_date: '2026-12-01', status: 'draft' }]);
  await settings(page);
  await dark(page).getByRole('radio', { name: 'On' }).check();
  await Promise.all([page.waitForEvent('download'), button(page, 'Outlook').click()]);
  await button(page, 'Delete everything').click();
  await expect(page.getByRole('heading', { name: 'Delete everything on this device?' })).toBeFocused();
  await expect(page.getByText('Your 2 pages, the trash and your settings will be gone. This cannot be undone.')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0); // There is no Google Drive copy to ask about.
  await button(page, 'Keep everything').click();
  await expect(button(page, 'Delete everything')).toBeFocused();
  expect(await stored(page)).toHaveLength(13);

  await button(page, 'Delete everything').click();
  await button(page, 'Yes, delete everything').click();
  await expect(heading(page, 'Everything is deleted')).toBeFocused();
  await expect(page.getByText('Your reminder is still in your calendar. Delete it there.')).toBeVisible();
  expect(await everything(page)).toBe(0);
  expect(await paper(page)).toBe(LIGHT);
  await button(page, 'Start again').click();
  await expect(page.locator('#line')).toHaveValue('');
  await expect(button(page, /See all of/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Write in the browser anyway' }).or(page.locator('#line'))).toBeVisible();
  expect(await everything(page)).toBe(0);
});

test('counts one page as one, and keeps everything when deleting fails', async ({ page }) => {
  await open(page, sample('one', TODAY));
  await settings(page);
  await button(page, 'Delete everything').click();
  await expect(page.getByText('Your page, the trash and your settings will be gone. This cannot be undone.')).toBeVisible();
  await page.evaluate(() => { IDBObjectStore.prototype.clear = () => { throw new DOMException('no', 'UnknownError'); }; });
  await button(page, 'Yes, delete everything').click();
  await expect(page.getByRole('alert')).toHaveText('Nothing on this device was deleted. Please try again.');
  expect(await stored(page)).toHaveLength(1);
});

test('another open tab stops showing the pages', async ({ page, context }) => {
  await open(page, sample('one', TODAY));
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await other.goto('/app/');
  await expect(other.locator('.kept')).toBeVisible();
  await settings(page);
  await button(page, 'Delete everything').click();
  await button(page, 'Yes, delete everything').click();
  await expect(heading(page, 'Everything is deleted')).toBeVisible();
  await expect(other.locator('.kept')).toHaveCount(0);
  expect(await everything(page)).toBe(0);
});

test('a line still being typed in another tab does not come back', async ({ page, context }) => {
  await open(page, sample('one', '2026-12-30'));
  const other = await context.newPage();
  await other.clock.install({ time: new Date(`${TODAY}T10:00:00`) });
  await other.goto('/app/');
  await expect(other.locator('#line')).toBeVisible();
  await other.clock.pauseAt(new Date(`${TODAY}T10:05:00`)); // The draft would be saved a moment later, but that moment never comes.
  await other.locator('#line').fill('Only half');
  // A tab saves what was typed when it is left, so this one does that as soon as it is told to start over.
  await other.evaluate(() => {
    new BroadcastChannel('little-amen').onmessage = () => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  await settings(page);
  await button(page, 'Delete everything').click();
  const again = other.waitForEvent('load');
  await button(page, 'Yes, delete everything').click();
  await expect(heading(page, 'Everything is deleted')).toBeVisible();
  await again;
  await page.waitForTimeout(500);
  expect(await everything(page)).toBe(0);
});

test('works with the keyboard alone', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Tab skips buttons in WebKit unless a system setting is on.');
  await open(page, sample('one', TODAY));
  await button(page, 'Settings').focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Settings')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dark(page).getByRole('radio', { name: 'Same as device' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(dark(page).getByRole('radio', { name: 'On' })).toBeChecked();
  expect(await paper(page)).toBe(DARK);
  await button(page, 'Delete everything').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Yes, delete everything')).toBeFocused();
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('changes color and deletes everything without a connection', async ({ page, context, browserName }) => {
    await open(page, sample('one', TODAY));
    if (browserName !== 'webkit') await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await settings(page);
    await dark(page).getByRole('radio', { name: 'On' }).check();
    if (browserName !== 'webkit') { await page.reload(); expect(await paper(page)).toBe(DARK); await settings(page); }
    await button(page, 'Delete everything').click();
    await button(page, 'Yes, delete everything').click();
    await expect(heading(page, 'Everything is deleted')).toBeVisible();
    expect(await everything(page)).toBe(0);
  });
});

for (const scheme of ['light', 'dark'] as const) {
  test(`reads well and never scrolls sideways, ${scheme}`, async ({ page }) => {
    test.slow();
    await open(page, sample('trash', TODAY));
    await settings(page);
    await dark(page).getByRole('radio', { name: scheme === 'dark' ? 'On' : 'Off' }).check();
    const check = async (what: string) => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), what).toEqual([]);
      for (const size of [100, 200]) {
        await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size);
        for (const width of [320, 360, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 740 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${what}, ${width}px, ${size}% text`).toBeLessThanOrEqual(width);
          expect(await page.locator('.choice').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), `${what}, ${width}px, ${size}% text`).toEqual([]);
        }
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    };
    await check('settings');
    await button(page, 'Delete everything').click();
    await check('the question');
    await button(page, 'Yes, delete everything').click();
    await expect(heading(page, 'Everything is deleted')).toBeVisible();
    await check('the end');
  });
}

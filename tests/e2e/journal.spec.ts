import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const LINE = 'I passed the exam & <b>called</b> Mum.';

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

async function open(page: Page) {
  await page.goto('/app/');
  const skip = page.getByRole('button', { name: 'Write in the browser anyway' });
  await expect(skip.or(page.getByLabel('One line about your day'))).toBeVisible();
  if (await skip.isVisible()) await skip.click();
}
async function write(page: Page, feeling = 'Grateful', line = LINE) {
  await page.getByRole('radio', { name: feeling }).check();
  await page.getByLabel('One line about your day').fill(line);
  await page.getByRole('button', { name: 'Pray' }).click();
}
async function prayToEnd(page: Page) {
  await page.getByRole('button', { name: 'Go to the Hail Marys' }).click();
  for (const n of ['First', 'Second', 'Third']) {
    await expect(page.getByText(`${n} of three.`)).toBeVisible();
    await page.getByRole('button', { name: 'I have prayed it' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Glory Be' })).toBeVisible();
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
  await page.getByRole('button', { name: /^(Skip|See today's page)$/ }).click();
  await expect(page.getByText('This page is kept on your device.')).toBeVisible();
}

test('goes from a feeling to Amen, and the page is still there after a reload', async ({ page }) => {
  await open(page);
  await write(page);
  await prayToEnd(page);
  await page.reload();
  await expect(page.getByText(LINE)).toBeVisible();
});

test('opens one rose for each Hail Mary', async ({ page }) => {
  await open(page);
  await write(page);
  await page.getByRole('button', { name: 'Go to the Hail Marys' }).click();
  for (const n of [0, 1, 2]) {
    await expect(page.getByRole('img', { name: `${n} of 4 prayers said` })).toBeVisible();
    await expect(page.locator('.hero .bloom[data-on="true"] .f-rose')).toHaveCount(n);
    await page.getByRole('button', { name: 'I have prayed it' }).click();
  }
});

test('opens a kept day from the week, and keeps the last letters typed before leaving', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /nothing kept yet/ }).nth(5).click();
  await write(page, 'Sad', 'Yesterday was hard.');
  await prayToEnd(page);
  await page.getByRole('button', { name: "Open today's page" }).click();
  await page.getByLabel('One line about your day').fill('Typed and left');
  await page.getByRole('button', { name: /, Sad$/ }).click();
  await expect(page.getByText('Yesterday was hard.')).toBeVisible();
  await page.getByRole('button', { name: "Open today's page" }).click();
  await expect(page.getByLabel('One line about your day')).toHaveValue('Typed and left');
});

/** Fills the journal with finished days, given as days before today. */
async function keep(page: Page, ...ago: number[]) {
  await open(page);
  await page.evaluate((list) => new Promise<void>((done) => {
    const feelings = ['grateful', 'anxious', 'tired', 'sad', 'lonely', 'sorry'];
    const req = indexedDB.open('little-amen');
    req.onsuccess = () => {
      const tx = req.result.transaction('entries', 'readwrite');
      for (const n of list) {
        const d = new Date(); d.setDate(d.getDate() - n);
        const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('-');
        tx.objectStore('entries').put({ id: `day-${n}`, entry_date: day, feeling_id: feelings[n % 6], prayer_id: null, line_text: `Line ${n}`, status: 'saved', prayed: true, created_at: 1, updated_at: 1 });
      }
      tx.oncomplete = () => { req.result.close(); done(); };
    };
  }), ago);
  await page.goto('/app/');
}

test('after Amen the garden is watered, then the sun comes out, then it grows', async ({ page }) => {
  await keep(page, 1, 2);
  await expect(page.getByText('2 days in a row.')).toBeVisible();
  await write(page);
  await page.getByRole('button', { name: 'Go to the Hail Marys' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'I have prayed it' }).click();
  await page.evaluate(() => {
    const seen: string[] = []; (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => { const p = document.querySelector('.scene')?.getAttribute('data-part'); if (p && seen.at(-1) !== p) seen.push(p); }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('3 days in a row. A marigold joined your garden.', { timeout: 12_000 });
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['0', '1', '2', '3', '4']);
  await expect(page.locator('.scene .bloom[data-on="true"]')).toHaveCount(3);
});

test('a missed day dries the garden, and filling it in brings it back', async ({ page }) => {
  await keep(page, 2, 3, 4);
  await expect(page.locator('.hero .meadow')).toHaveAttribute('data-dry', 'true');
  await page.getByRole('button', { name: 'Fill in yesterday' }).click();
  await write(page);
  await prayToEnd(page);
  await page.getByRole('button', { name: "Open today's page" }).click();
  await expect(page.getByText('4 days in a row.')).toBeVisible();
  await expect(page.locator('.hero .meadow')).toHaveAttribute('data-dry', 'false');
});

test('a longer gap starts a new garden and keeps the old lines', async ({ page }) => {
  await keep(page, 5, 6);
  await expect(page.getByText('Your garden dried out while you were away.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fill in yesterday' })).toHaveCount(0);
  await write(page);
  await prayToEnd(page);
  await expect(page.locator('figcaption')).toHaveText('1 day in your garden');
  await page.getByRole('button', { name: /, Sorry$/ }).click();
  await expect(page.getByText('Line 5')).toBeVisible();
});

test('says what is missing instead of moving on', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Pray' }).click();
  await expect(page.getByRole('status')).toHaveText('Pick a feeling and write a line first.');
});

test('keeps a half-written line', async ({ page }) => {
  await open(page);
  await page.getByLabel('One line about your day').fill('Half a thought');
  await page.waitForTimeout(900);
  await open(page);
  await expect(page.getByLabel('One line about your day')).toHaveValue('Half a thought');
});

test('fills in yesterday, then returns to today', async ({ page }) => {
  await open(page);
  await write(page);
  await prayToEnd(page);
  await page.getByRole('button', { name: 'Fill in yesterday' }).click();
  await write(page, 'Sad', 'Yesterday was hard.');
  await expect(page.getByRole('link', { name: 'Need to talk to someone?' })).toBeVisible();
  await prayToEnd(page);
  await page.getByRole('button', { name: "Open today's page" }).click();
  await expect(page.getByText(LINE)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fill in yesterday' })).toHaveCount(0);
});

test('keeps the line on screen when saving fails', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('One line about your day')).toBeVisible();
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await write(page);
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  await expect(page.getByLabel('One line about your day')).toHaveValue(LINE);
});

test('explains when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); }; });
  await page.goto('/app/');
  await expect(page.getByRole('heading', { name: /not letting the app save/ })).toBeVisible();
});

test('never sends the entry anywhere', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  await open(page);
  await write(page, 'Grateful', 'secretword');
  await prayToEnd(page);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((r) => !r.startsWith(`GET ${new URL(page.url()).origin}/`) || r.includes('secretword'))).toEqual([]);
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot run service workers offline in WebKit. Test this on a real iPhone.');
  await page.goto('/app/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await open(page);
  await write(page);
  await prayToEnd(page);
  await page.reload();
  await expect(page.getByText(LINE)).toBeVisible();
});

test('asks iPhone users to install before writing', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit');
  await page.goto('/app/');
  await expect(page.getByRole('heading', { name: /add Little Amen to your home screen/ })).toBeVisible();
});

test('storage test remembers its line and counts the days away', async ({ page }) => {
  await page.goto('/storage-test/');
  await page.getByRole('button', { name: 'Save the test line' }).click();
  await expect(page.locator('#line')).toHaveText('This line should still be here.');
  await page.clock.setFixedTime(Date.now() + 8 * 86_400_000 + 60_000);
  await page.reload();
  await expect(page.locator('#longest')).toHaveText('8 days');
  await expect(page.locator('#line')).toHaveText('This line should still be here.');
});

async function noProblems(page: Page) {
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await fits(page);
}
async function fits(page: Page) {
  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`accessible and never scrolls sideways, ${scheme}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    for (const path of ['/', '/talk/', '/privacy/', '/storage-test/', '/nowhere']) {
      test(path, async ({ page }) => { await page.goto(path); await noProblems(page); });
    }
    test('writing', async ({ page }) => { await open(page); await noProblems(page); });
    test('praying', async ({ page }) => { await open(page); await write(page, 'Anxious', 'w'.repeat(200)); await noProblems(page); });
    test('a dry garden', async ({ page }) => { await keep(page, 2, 3); await noProblems(page); });
    test('growing', async ({ page }) => {
      await keep(page, 1, 2, 3);
      await write(page, 'Anxious');
      await page.getByRole('button', { name: 'Go to the Hail Marys' }).click();
      for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'I have prayed it' }).click();
      await page.getByRole('button', { name: 'Amen', exact: true }).click();
      await expect(page.getByRole('button', { name: "See today's page" })).toBeVisible();
      await noProblems(page);
    });
    test('finished', async ({ page }) => { await open(page); await write(page, 'Anxious', 'w'.repeat(200)); await prayToEnd(page); await noProblems(page); });
  });
}

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sample } from '../samples';
import { open as fill } from './fill';

// A Wednesday, because Sundays also show Your week, which has its own tests.
const NOW = new Date('2026-12-30T10:00:00').getTime();
const LINE = 'I passed the exam & <b>called</b> Mum.';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
  await page.clock.setFixedTime(NOW);
});

async function open(page: Page) {
  await page.goto('/app/');
  const skip = page.getByRole('button', { name: 'Write in the browser anyway' });
  await expect(skip.or(page.getByLabel('One line about your day'))).toBeVisible();
  if (await skip.isVisible()) await skip.click();
}
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();
async function write(page: Page, feeling = 'Grateful', line = LINE) {
  await page.getByRole('radio', { name: feeling }).check();
  await page.getByLabel('One line about your day').fill(line);
  await page.getByRole('button', { name: 'Pray' }).click();
}
async function prayToEnd(page: Page) {
  await next(page);
  await expect(page.getByRole('heading', { name: 'Our Father' })).toBeVisible();
  await next(page);
  for (const n of [1, 2, 3]) {
    await expect(page.getByText(`${n} of 3`)).toBeVisible();
    await next(page);
  }
  await expect(page.getByRole('heading', { name: 'Glory Be' })).toBeVisible();
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
  await page.getByRole('button', { name: /^(Skip|See today's page)$/ }).click();
  await expect(page.locator('.kept')).toBeVisible();
}

test('goes from a feeling to Amen, and the page is still there after a reload', async ({ page }) => {
  await open(page);
  await write(page);
  await prayToEnd(page);
  await page.reload();
  await expect(page.getByText(LINE)).toBeVisible();
});

test('the big flower waits as a bud and opens with the Our Father, each Hail Mary opens a rose, and Amen the rest', async ({ page }) => {
  await open(page);
  await write(page);
  const garden = (said: number) => expect(page.getByRole('img', { name: `${said} of 6 prayers said` })).toBeVisible();
  const open_ = (kind: string) => page.locator(`.hero .bloom[data-on="true"] .f-${kind}`), buds = page.locator('.hero .bud[data-on="true"]');
  const order = [/./, 'Our Father', 'Hail Mary', 'Hail Mary', 'Hail Mary', 'Glory Be'];
  for (const [said, title] of order.entries()) {
    const heading = page.getByRole('heading', { level: 1, name: title });
    await expect(heading).toBeVisible();
    if (title !== order[said - 1]) await expect(heading, 'a screen reader says the new prayer').toBeFocused();
    await garden(said);
    await expect(open_('marigold')).toHaveCount(said > 1 ? 1 : 0);
    await expect(open_('rose')).toHaveCount(Math.max(0, said - 2));
    await expect(buds).toHaveCount(7 - Math.max(0, said - 1));
    if (title === 'Our Father') await expect(page.locator('.prayer p')).toHaveText(['Our Father, who art in heaven, hallowed be Thy name:', 'Thy kingdom come; Thy will be done on earth as it is in heaven.', 'Give us this day our daily bread; and forgive us our trespasses as we forgive those who trespass against us:', 'and lead us not into temptation, but deliver us from evil.']);
    if (said < 5) await next(page);
  }
  // Back leads through the same prayers, and closes what they opened.
  for (const said of [4, 3, 2, 1]) { await page.getByRole('button', { name: 'Back' }).click(); await garden(said); }
  await expect(open_('marigold')).toHaveCount(0);
  for (let i = 0; i < 4; i++) await next(page);
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
  await garden(6);
  await expect(open_('marigold')).toHaveCount(4);
  await expect(open_('rose')).toHaveCount(3);
});

test('an Angry page that was begun with the Our Father gets another prayer, so nobody prays it twice', async ({ page }) => {
  const page_ = { ...sample('one', '2026-12-30')[0]!, feeling_id: 'angry' as const, prayer_id: 'our-father', status: 'draft' as const, prayed: false, line_text: 'The bus left without me.' };
  await fill(page, [page_], '2026-12-30');
  await page.getByRole('button', { name: 'Pray' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/Our Father/);
  await next(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Our Father');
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
    const feelings = ['grateful', 'anxious', 'tired', 'sad', 'lonely', 'sorry', 'joyful', 'peaceful', 'angry'];
    const req = indexedDB.open('little-amen');
    req.onsuccess = () => {
      const tx = req.result.transaction('entries', 'readwrite');
      for (const n of list) {
        const d = new Date(); d.setDate(d.getDate() - n);
        const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((v) => String(v).padStart(2, '0')).join('-');
        tx.objectStore('entries').put({ id: `day-${n}`, entry_date: day, feeling_id: feelings[n % 9], prayer_id: null, line_text: `Line ${n}`, status: 'saved', prayed: true, created_at: 1, updated_at: 1 });
      }
      tx.oncomplete = () => { req.result.close(); done(); };
    };
  }), ago);
  await page.goto('/app/');
  await expect(page.locator('.sheet:not([aria-busy])')).toBeVisible();
}

test('after Amen the garden is watered, then the sky brightens, then it grows', async ({ page }) => {
  await keep(page, 1, 2);
  await expect(page.getByText('2 flowers this December. 2 days in a row.')).toBeVisible();
  await write(page);
  await next(page);
  for (let i = 0; i < 4; i++) await next(page);
  await page.evaluate(() => {
    const seen: string[] = []; (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => { const p = document.querySelector('.scene')?.getAttribute('data-part'); if (p && seen.at(-1) !== p) seen.push(p); }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('A marigold joined your garden. 3 flowers this December. 3 days in a row.', { timeout: 12_000 });
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['0', '1', '2', '3', '4']);
  await expect(page.locator('.scene .bloom[data-on="true"]')).toHaveCount(3);
});

test('shows nine feelings, three by three, all on one phone screen', async ({ page }) => {
  await open(page);
  for (const [width, height] of [[320, 568], [360, 740], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    const grid = page.locator('.feelings');
    await grid.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const cells = await grid.locator('label').evaluateAll((all) => all.map((el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y) }; }));
    expect(cells).toHaveLength(9);
    expect(new Set(cells.map((c) => c.x)).size, `columns at ${width}px`).toBe(3);
    expect(new Set(cells.map((c) => c.y)).size, `rows at ${width}px`).toBe(3);
    const end = await grid.evaluate((el) => el.getBoundingClientRect().bottom), bar = await page.locator('.actions').evaluate((el) => el.getBoundingClientRect().top);
    expect(end, `the last row clears the Pray bar at ${width}px`).toBeLessThanOrEqual(bar);
  }
});

for (const [feeling, kind, flower] of [['Joyful', 'daffodil', 'A daffodil'], ['Peaceful', 'tulip', 'A tulip'], ['Angry', 'thistle', 'A thistle']] as const) {
  test(`${feeling} has its own prayers and grows ${flower.toLowerCase()}`, async ({ page }) => {
    await keep(page, 1);
    await write(page, feeling);
    await expect(page.locator('.prayer p').first()).toBeVisible();
    await next(page);
    for (let i = 0; i < 4; i++) await next(page);
    await page.getByRole('button', { name: 'Amen', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText(`${flower} joined your garden. 2 flowers this December. 2 days in a row.`, { timeout: 12_000 });
    await page.getByRole('button', { name: "See today's page" }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: new RegExp(`, ${feeling}$`) })).toBeVisible();
    await expect(page.locator(`.hero .bloom[data-on="true"] .f-${kind}`).first()).toBeVisible();
  });
}

for (const [size, line] of [['short', 'Hm.'], ['long', 'We moved the last boxes into the new room and sat on the floor eating cold noodles, tired and laughing, and I thought that this is what I had been asking for all year. '.repeat(2).slice(0, 199)]] as const) {
  test(`stems end in the grass above a ${size} line, on phone and computer`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); // Everything is full grown at once.
    await open(page);
    await write(page, 'Joyful', line);
    await prayToEnd(page);
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 740], [1600, 1000]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      const at = await page.evaluate(() => {
        const hero = document.querySelector('.hero')!, range = document.createRange();
        const lines = (q: string) => { range.selectNodeContents(hero.querySelector(q)!); return [...range.getClientRects()]; };
        const boxes = (q: string) => [...hero.querySelectorAll(q)].map((el) => el.getBoundingClientRect());
        return {
          words: { top: Math.min(...lines('.kept').map((r) => r.top)), bottom: Math.max(...lines('.kept').map((r) => r.bottom)) }, date: Math.max(...lines('h1').map((r) => r.bottom)),
          top: Math.min(...boxes('.bloom').map((r) => r.top)),
          ground: boxes('.grass > .front').at(-1)!.top, ends: boxes('.stem').map((r) => r.bottom),
        };
      });
      expect(at.ground, `the grass is above the words at ${width}px`).toBeLessThan(at.words.top);
      // Nothing of any plant shows around the words: they look the same without the plants.
      const clip = { x: 0, y: at.words.top, width: Math.min(width, 640), height: Math.min(at.words.bottom, height) - at.words.top };
      const planted = await page.screenshot({ clip });
      const hide = await page.evaluateHandle(() => { const all = [...document.querySelectorAll<SVGElement>('.hero .garden [data-sway], .hero .stem, .hero .leaf')]; all.forEach((el) => { el.style.visibility = 'hidden'; }); return all; });
      const bare = await page.screenshot({ clip });
      await hide.evaluate((all) => all.forEach((el) => { el.style.visibility = ''; }));
      expect(planted.equals(bare), `no plant shows in the words at ${width}px`).toBe(true);
      expect(Math.min(...at.ends), `every stem reaches the grass at ${width}px`).toBeGreaterThan(at.ground);
      expect(at.top, `flowers stay below the date at ${width}px`).toBeGreaterThanOrEqual(at.date - 2);
    }
  });
}

test('says what is missing instead of moving on', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Pray' }).click();
  await expect(page.getByRole('status')).toHaveText('Pick a feeling and write a line.');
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

test('only the heavy feelings show the way to a person to talk to', async ({ page }) => {
  await open(page);
  const link = page.getByRole('link', { name: 'Need to talk to someone?' }), shown: string[] = [];
  for (const feeling of ['Joyful', 'Grateful', 'Peaceful', 'Tired', 'Anxious', 'Lonely', 'Sad', 'Angry', 'Guilty']) {
    await write(page, feeling);
    await expect(page.getByText('Read it slowly.')).toBeVisible();
    if (await link.isVisible()) shown.push(feeling);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
  }
  expect(shown).toEqual(['Anxious', 'Lonely', 'Sad', 'Angry', 'Guilty']);
  await write(page, 'Guilty');
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Need to talk to someone?');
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
  await expect(page.getByRole('heading', { name: /cannot save your pages/ })).toBeVisible();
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
  await page.clock.setFixedTime(NOW + 8 * 86_400_000 + 60_000);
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
    test('after a missed day', async ({ page }) => { await keep(page, 2, 3); await noProblems(page); });
    test('growing', async ({ page }) => {
      await keep(page, 1, 2, 3);
      await write(page, 'Anxious');
      await next(page);
      for (let i = 0; i < 4; i++) await next(page);
      await page.getByRole('button', { name: 'Amen', exact: true }).click();
      await expect(page.getByRole('button', { name: "See today's page" })).toBeVisible();
      await noProblems(page);
    });
    test('finished', async ({ page }) => { await open(page); await write(page, 'Anxious', 'w'.repeat(200)); await prayToEnd(page); await noProblems(page); });
  });
}

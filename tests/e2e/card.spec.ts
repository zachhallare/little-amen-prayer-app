import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import type { Prayer } from '../../src/lib/content';
import type { Entry } from '../../src/lib/db';
import { HARD_LINES, sample } from '../samples';
import { open, stored } from './fill';

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const PRAYERS = JSON.parse(readFileSync('src/content/prayers.json', 'utf8')) as Prayer[];
const prayerOf = (e: Entry) => PRAYERS.find((p) => p.feeling_id === e.feeling_id && !p.retired)!;
/** The made-up pages, each with a prayer for its feeling. */
const prayed = (pages: Entry[]) => pages.map((e) => ({ ...e, prayer_id: prayerOf(e).id }));
const TODAY = '2026-12-31';
const on = (pages: Entry[], day: string) => pages.find((e) => e.entry_date === day)!;

const card = (page: Page) => page.getByRole('dialog');
/** The day in the card. The days before and after wait beside it. */
const now = (page: Page) => page.locator('.pane[data-at="0"]');
const date = (page: Page) => card(page).getByRole('heading');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const day = (page: Page, of: string) => page.locator(`.month button[data-day="${of}"]`);
const seeMonth = (page: Page) => button(page, /^See all of/).click();
const marked = (page: Page) => page.locator('.month [aria-expanded="true"]').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset['day']));
/** Where the card is: how far down, and how far its day is to the side. */
const where = (page: Page) => page.evaluate(() => { const at = (el: Element) => new DOMMatrix(getComputedStyle(el).transform); return { y: at(document.querySelector('.daycard')!).f, x: at(document.querySelector('.pane[data-at="0"]')!).e }; });
const still = (page: Page) => expect.poll(() => where(page)).toEqual({ x: 0, y: 0 });
async function drag(page: Page, dx: number, dy: number, held = 0) {
  const b = (await page.locator('.pane[data-at="0"]').boundingBox())!, x = b.x + b.width / 2, y = b.y + 30;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.waitForTimeout(held);
  return { x: x + dx, y: y + dy };
}
/** The middle of a flower in the garden. */
const head = (page: Page, garden: string, of: string) => page.locator(`${garden} .meadow .day[data-day="${of}"]`).evaluate((el) => {
  const box = el.closest('.meadow')!.getBoundingClientRect(), [, , x, y] = (el as SVGElement).dataset['sway']!.split(' ').map(Number);
  return { x: box.left + parseFloat((el as SVGElement).style.translate || '0') + x!, y: box.top + y! };
});
async function tapFlower(page: Page, garden: string, of: string) { const { x, y } = await head(page, garden, of); await page.mouse.click(x, y); }
/** A garden that has come to rest. After its one glide, the newest flower is at the right. */
const rested = (page: Page, garden: string, glided = true) => expect(async () => {
  const look = () => page.locator(`${garden} .meadow`).evaluate((g) => {
    const newest = [...g.querySelectorAll<SVGElement>('.day')].reduce((a, b) => (a.dataset['day']! > b.dataset['day']! ? a : b));
    return { moving: g.hasAttribute('data-moving'), x: parseFloat(newest.style.translate), w: g.clientWidth };
  });
  const was = await look();
  await page.waitForTimeout(500);
  const then = await look();
  expect(then).toEqual({ ...was, moving: false });
  if (glided) { expect(then.x).toBeLessThan(then.w); expect(then.x).toBeGreaterThan(then.w / 2); }
}).toPass({ timeout: 25_000 });

test.describe('in the month view', () => {
  const pages = prayed(sample('demo', TODAY));

  test('a day with a flower shows its card, and the month stays with that day marked', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pages);
    const before = await stored(page);
    await seeMonth(page);
    for (const of of ['2026-12-23', '2026-12-29']) {
      await day(page, of).click();
      const entry = on(pages, of);
      await expect(date(page)).toHaveText(new RegExp(`December ${of.slice(8)}$`));
      await expect(now(page)).toContainText(entry.line_text);
      await expect(now(page)).toContainText(`Prayer: ${prayerOf(entry).title}`);
      await expect(card(page).locator('.pane[data-at="0"] .flower-icon')).toBeVisible();
      await expect(date(page)).toBeFocused();
      await still(page);
      expect(await marked(page)).toEqual([of]);
      await expect(page.locator('.month h1')).toHaveText('December 2026');
      await expect.poll(async () => { const d = (await day(page, of).boundingBox())!, c = (await card(page).boundingBox())!; return d.y >= 0 && d.y + d.height <= c.y; }, 'the marked day is in sight above the card').toBe(true);
    }
    expect(await stored(page)).toEqual(before);
  });

  test('the arrows lead from flower to flower, over missed days and into another month', async ({ page }) => {
    await open(page, pages);
    await seeMonth(page);
    const days = pages.map((e) => e.entry_date).sort(), from = days.filter((d) => d.startsWith('2026-12'))[1]!, at = days.indexOf(from);
    await day(page, from).click();
    for (const back of [1, 2, 3]) {
      await button(page, 'Earlier day').click();
      await expect(now(page)).toContainText(on(pages, days[at - back]!).line_text);
      await expect.poll(() => marked(page)).toEqual([days[at - back]]);
    }
    await expect(page.locator('.month h1')).toHaveText('November 2026');
    await expect(card(page).getByRole('status')).toContainText('November');
    await still(page);
    for (let i = 0; i < 3; i++) await button(page, 'Later day').click();
    await expect(page.locator('.month h1')).toHaveText('December 2026');
    await expect.poll(() => marked(page)).toEqual([from]);
  });

  test('the first and the last flower have nothing after them, and the keyboard keeps its place', async ({ page }) => {
    const two = [pages[0]!, pages[1]!];
    await open(page, two);
    await seeMonth(page);
    await day(page, two[0]!.entry_date).focus();
    await page.keyboard.press('Enter');
    await expect(button(page, 'Later day')).toBeDisabled();
    await button(page, 'Earlier day').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => marked(page)).toEqual([two[1]!.entry_date]);
    await expect(button(page, 'Earlier day')).toBeDisabled();
    await expect(button(page, 'Later day')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => marked(page)).toEqual([two[0]!.entry_date]);
    expect((await where(page)).x, 'the keyboard does not wait for a slide').toBe(0);
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
    await expect(day(page, two[0]!.entry_date)).toBeFocused();
  });

  test('one flower alone has no arrows', async ({ page }) => {
    await open(page, prayed(sample('one', TODAY)));
    await seeMonth(page);
    await day(page, TODAY).click();
    await expect(button(page, 'Open this page')).toBeVisible();
    await expect(button(page, /^(Earlier|Later) day$/)).toHaveCount(0);
  });

  test('a swipe follows the hand to the next day, and a short one comes back', async ({ page }) => {
    await open(page, pages);
    await seeMonth(page);
    await day(page, '2026-12-23').click();
    await still(page);
    await drag(page, -60, 4, 150);
    expect((await where(page)).x).toBeCloseTo(-60, 0);
    expect((await where(page)).y).toBe(0);
    await page.mouse.up();
    await still(page);
    await expect.poll(() => marked(page)).toEqual(['2026-12-23']);
    await drag(page, -230, 0, 150);
    await expect(card(page).locator('.pane[data-at="1"]'), 'the next day comes in').toBeVisible();
    await page.mouse.up();
    await expect.poll(() => marked(page)).toEqual(['2026-12-24']);
    await still(page);
    await drag(page, 230, 0, 150);
    await page.mouse.up();
    await expect.poll(() => marked(page)).toEqual(['2026-12-23']);
  });

  test('closes with its button, a swipe down, Escape and a tap beside it', async ({ page }) => {
    await open(page, pages);
    await seeMonth(page);
    const ways: [string, () => Promise<unknown>][] = [
      ['button', () => button(page, 'Close').click()],
      ['swipe', async () => { await drag(page, 3, 170, 150); await page.mouse.up(); }],
      ['Escape', () => page.keyboard.press('Escape')],
      ['beside', () => page.locator('.month .weekdays').click()],
    ];
    for (const [name, close] of ways) {
      await day(page, '2026-12-23').click();
      await still(page);
      await close();
      await expect(card(page), name).toHaveCount(0);
      await expect(day(page, '2026-12-23'), name).toBeFocused();
      expect(await marked(page)).toEqual([]);
      expect(await page.evaluate(() => document.body.style.paddingBottom), 'the page is as long as before').toBe('');
    }
    // A short pull comes back.
    await day(page, '2026-12-23').click();
    await still(page);
    await drag(page, 0, 50, 150);
    expect((await where(page)).y).toBeCloseTo(50, 0);
    await page.mouse.up();
    await still(page);
    // The buttons above it still work.
    await button(page, 'Earlier month').click();
    await expect(page.locator('.month h1')).toHaveText('November 2026');
    await expect(card(page)).toHaveCount(0);
  });

  test('going back from the page shows the same month and the same card', async ({ page }) => {
    await open(page, pages);
    await seeMonth(page);
    await button(page, 'Earlier month').click();
    for (const back of [() => page.goBack(), () => button(page, 'See all of November').click()]) {
      if (!(await card(page).count())) await day(page, '2026-11-05').click();
      await button(page, 'Open this page').click();
      await expect(page.locator('h1')).toHaveText('Thursday, November 5');
      await expect(page.locator('.kept')).toHaveText(on(pages, '2026-11-05').line_text);
      await expect(card(page)).toHaveCount(0);
      await back();
      await expect(page.locator('.month h1')).toHaveText('November 2026');
      await expect(date(page)).toHaveText('Thursday, November 5');
      expect(await marked(page)).toEqual(['2026-11-05']);
      expect((await where(page)).y, 'it is there at once').toBe(0);
    }
    await page.goForward();
    await expect(page.locator('.finished h1')).toHaveText('Thursday, November 5');
  });

  test('a changed line is in the card afterwards, and going back never loses one that is being changed', async ({ page }) => {
    await open(page, pages);
    await seeMonth(page);
    await day(page, '2026-12-23').click();
    await button(page, 'Open this page').click();
    await button(page, 'Edit').click();
    await page.getByLabel('Change your line').fill('Changed on the way.');
    await page.evaluate(() => history.back());
    await page.waitForTimeout(400);
    await expect(page.getByLabel('Change your line')).toHaveValue('Changed on the way.');
    await button(page, 'Save').click();
    await expect(page.locator('.kept')).toHaveText('Changed on the way.');
    await page.goBack();
    await expect(now(page)).toContainText('Changed on the way.');
  });

  test('today and yesterday without a page open for writing at once, and a missed day does nothing', async ({ page }) => {
    await open(page, pages.filter((e) => e.entry_date !== '2026-12-30'));
    await seeMonth(page);
    await expect(page.locator('.month button[data-day="2026-12-28"]')).toHaveCount(0);
    await page.locator('.month li').filter({ hasText: /^28$/ }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator('.month')).toBeVisible();
    await day(page, '2026-12-30').click();
    await expect(page.locator('h1')).toHaveText(/^Wednesday, December\s30$/);
    await expect(page.getByLabel('One line about your day')).toBeVisible();
    await seeMonth(page);
    await day(page, TODAY).click();
    await expect(page.locator('h1')).toHaveText(/^Thursday, December\s31$/);
  });

  test('a card that is going away can be caught', async ({ page }) => {
    await open(page, pages);
    await seeMonth(page);
    await day(page, '2026-12-23').click();
    await still(page);
    // In the page itself, because a real mouse arrives too late on a busy computer.
    const held = await page.evaluate(async () => {
      const at = document.querySelector('.daycard')!, touch = (type: string) => at.querySelector('.reel')!.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 77, clientX: 200, clientY: 500 }));
      const frame = () => new Promise(requestAnimationFrame), down = () => new DOMMatrix(getComputedStyle(at).transform).f;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      while (down() < 5) await frame();
      touch('pointerdown');
      const first = down();
      await new Promise((done) => setTimeout(done, 400));
      const later = down();
      touch('pointerup');
      return { first, later, enough: (at as HTMLElement).offsetHeight * 0.4 };
    });
    expect(held.first).toBeGreaterThan(0);
    expect(held.later, 'held, it stays').toBe(held.first);
    // It comes back, unless it was most of the way out before the hand arrived.
    if (held.first <= held.enough) await still(page); else await expect(card(page)).toHaveCount(0);
  });
});

test.describe('in the garden', () => {
  const NOW = '2027-01-30', pages = prayed(sample('full', NOW)), written = 'Half a line, and then';

  test('a tap on a flower opens its card on the opening page, and the half-written line stays', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pages, NOW);
    await rested(page, '.hero');
    await page.getByRole('radio', { name: 'Grateful' }).check();
    await page.locator('#line').fill(written);
    await page.evaluate(() => scrollTo(0, 0));
    await tapFlower(page, '.hero', '2027-01-24');
    await expect(date(page)).toHaveText('Sunday, January 24');
    await expect(now(page)).toContainText(on(pages, '2027-01-24').line_text);
    await still(page);
    // Another flower changes it, and a tap beside it only closes it.
    await tapFlower(page, '.hero', '2027-01-27');
    await expect(date(page)).toHaveText('Wednesday, January 27');
    await button(page, 'See all of January').click();
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator('#line')).toHaveValue(written);
    await expect(page.locator('.month')).toHaveCount(0);
    // To the page and back again.
    await tapFlower(page, '.hero', '2027-01-27');
    await button(page, 'Open this page').click();
    await expect(page.locator('.finished h1')).toHaveText('Wednesday, January 27');
    await page.goBack();
    await expect(page.locator('#line')).toHaveValue(written);
    await expect(page.getByRole('radio', { name: 'Grateful' })).toBeChecked();
    await expect(date(page)).toHaveText('Wednesday, January 27');
  });

  test('dragging never opens it, and neither does the sky, the grass or the flower still to come', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pages, NOW);
    await rested(page, '.hero');
    for (const by of [-90, 40, 12]) {
      const { x, y } = await head(page, '.hero', '2027-01-27');
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + by, y, { steps: 4 });
      await page.waitForTimeout(120);
      await page.mouse.up();
      await rested(page, '.hero', false);
      await expect(card(page)).toHaveCount(0);
    }
    const garden = (await page.locator('.hero .meadow').boundingBox())!;
    await page.mouse.click(garden.x + garden.width - 12, garden.y + 20);
    await expect(card(page)).toHaveCount(0);
  });

  test('a garden that stands still opens it as well', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pages.filter((e) => e.entry_date > '2027-01-24'), NOW);
    await rested(page, '.hero');
    await expect(page.locator('.hero .meadow')).not.toHaveAttribute('data-wide');
    await tapFlower(page, '.hero', '2027-01-26');
    await expect(date(page)).toHaveText('Tuesday, January 26');
    await still(page);
    // The sky beside the flowers closes it.
    const garden = (await page.locator('.hero .meadow').boundingBox())!;
    await page.mouse.click(garden.x + garden.width - 12, garden.y + 20);
    await expect(card(page)).toHaveCount(0);
  });

  test('a tap on the garden card opens it, and the garden stays in sight above it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [{ ...pages[0]!, id: 'today', entry_date: NOW }, ...pages], NOW);
    await page.locator('.plot').scrollIntoViewIfNeeded();
    await rested(page, '.plot');
    await tapFlower(page, '.plot', '2027-01-27');
    await expect(date(page)).toHaveText('Wednesday, January 27');
    await still(page);
    await expect.poll(async () => { const g = (await page.locator('.plot > div').boundingBox())!, c = (await card(page).boundingBox())!; return g.y >= 0 && g.y + g.height <= c.y + 1; }, 'the garden is in sight above the card').toBe(true);
    // Today's own flower leads to the top of this page.
    await tapFlower(page, '.plot', NOW);
    await button(page, 'Open this page').click();
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test('a butterfly on a flower leaves when the flower is tapped', async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pages, NOW);
    const resting = page.locator('.hero .butterfly[data-state="rest"]').first();
    await expect(resting).toBeAttached({ timeout: 40_000 });
    const at = (await resting.locator('.torso').boundingBox())!;
    await page.mouse.click(at.x + at.width / 2, at.y + at.height);
    await expect(page.locator('.hero .butterfly[data-state="out"], .hero .butterfly[data-state="away"]').first()).toBeAttached();
    await expect(card(page)).toBeVisible();
  });
});

test.describe('the page of a finished day', () => {
  const pages = prayed(sample('demo', TODAY)), none = '2026-12-29';
  test('shows the whole prayer and where it is from, and nothing when none was kept', async ({ page }) => {
    await open(page, pages.map((e) => (e.entry_date === none ? { ...e, prayer_id: null } : e)));
    await seeMonth(page);
    await day(page, none).click();
    await expect(now(page)).not.toContainText('Prayer:');
    await button(page, 'Open this page').click();
    await expect(page.locator('.finished h1')).toBeVisible();
    await expect(page.locator('.prayed')).toHaveCount(0);
    await page.goBack();
    await day(page, '2026-12-23').click();
    await button(page, 'Open this page').click();
    const prayer = prayerOf(on(pages, '2026-12-23')), shown = page.locator('.prayed');
    await expect(shown.getByRole('heading')).toHaveText(prayer.title);
    await expect(shown.locator('.prayer p')).toHaveText(prayer.body);
    await expect(shown).toContainText(prayer.source);
  });

  test('an older Angry page still shows the Our Father', async ({ page }) => {
    const old = '2026-12-23', prayer = PRAYERS.find((p) => p.id === 'our-father')!;
    await open(page, pages.map((e) => (e.entry_date === old ? { ...e, feeling_id: 'angry' as const, prayer_id: prayer.id } : e)));
    await seeMonth(page);
    await day(page, old).click();
    await expect(now(page)).toContainText('Prayer: The Our Father');
    await button(page, 'Open this page').click();
    await expect(page.locator('.prayed .prayer p')).toHaveText(prayer.body);
    await expect(page.locator('.finished .bloom[data-on="true"] .f-thistle')).toHaveCount(4);
  });
});

test.describe('for everyone', () => {
  /** The card of the newest hard line, with reduced motion on. */
  async function hard(page: Page, colorScheme: 'light' | 'dark' = 'light') {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await open(page, prayed(sample('worst', TODAY)));
    await seeMonth(page);
    await day(page, '2026-12-30').click();
    await expect(now(page).locator('.wrote')).toHaveText(HARD_LINES[0]!);
  }

  test('every hard line fits, on a small phone, with large text and on a computer', async ({ page }) => {
    test.slow();
    await hard(page);
    for (let n = 0; n < HARD_LINES.length; n++) {
      await expect(now(page).locator('.wrote')).toHaveText(HARD_LINES[n]!);
      for (const [width, size] of [[320, '100%'], [390, '100%'], [1280, '100%'], [320, '200%']] as const) {
        await page.setViewportSize({ width, height: 640 });
        await page.evaluate((v) => { document.documentElement.style.fontSize = v; }, size);
        const fits = await page.evaluate(() => {
          const pane = document.querySelector('.pane[data-at="0"]')!, all = [...document.querySelectorAll('.daycard .foot button, .shut')].map((b) => b.getBoundingClientRect());
          return { page: document.documentElement.scrollWidth - innerWidth, pane: pane.scrollWidth - pane.clientWidth, buttons: all.every((b) => b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && b.height >= 44 && b.width >= 44), high: document.querySelector('.daycard')!.getBoundingClientRect().top };
        });
        expect(fits, `line ${n} at ${width}px, ${size}`).toMatchObject({ page: 0, pane: 0, buttons: true });
        expect(fits.high).toBeGreaterThan(20);
      }
      if (n < HARD_LINES.length - 1) await button(page, 'Earlier day').click();
    }
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`is accessible, ${scheme}`, async ({ page }) => {
      await hard(page, scheme);
      for (let n = 0; n < 3; n++) {
        await expect(now(page).locator('.wrote')).toHaveText(HARD_LINES[n]!);
        expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
        await button(page, 'Earlier day').click();
      }
    });
  }

  test('with reduced motion everything is there at once, and dragging still works', async ({ page }) => {
    await hard(page);
    expect(await where(page)).toEqual({ x: 0, y: 0 });
    await button(page, 'Earlier day').click();
    expect((await where(page)).x).toBe(0);
    await drag(page, 120, 0, 120);
    expect((await where(page)).x).toBeCloseTo(120, 0);
    await page.mouse.up();
    expect((await where(page)).x).toBe(0);
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
  });

  test('a finger reads a long line, and pulls the card down from its first row', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright has no finger in this engine. Test it on a real iPhone.');
    await page.setViewportSize({ width: 320, height: 440 });
    await open(page, prayed(sample('worst', TODAY)));
    await seeMonth(page);
    await day(page, '2026-12-29').click();
    await still(page);
    const pane = page.locator('.pane[data-at="0"]'), cdp = await page.context().newCDPSession(page);
    await expect(pane).toHaveAttribute('data-scrolls');
    await finger(cdp, page, 0, -90);
    await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBeGreaterThan(20);
    await still(page);
    await pane.evaluate((el) => { el.scrollTop = 0; });
    await finger(cdp, page, 0, 150);
    await expect(card(page)).toHaveCount(0);
  });

  test('works offline, and nothing is sent', async ({ page, context, browserName }) => {
    // Playwright cannot reload offline in WebKit, so there the connection drops once the page is open.
    const canReload = browserName !== 'webkit', pages = prayed(sample('demo', TODAY));
    await open(page, pages);
    if (canReload) await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    if (canReload) await page.reload();
    const sent: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' || !r.url().startsWith('http://localhost')) sent.push(r.url()); });
    await seeMonth(page);
    await day(page, '2026-12-23').click();
    await expect(now(page)).toContainText(`Prayer: ${prayerOf(on(pages, '2026-12-23')).title}`);
    await button(page, 'Open this page').click();
    await expect(page.locator('.prayed')).toContainText(prayerOf(on(pages, '2026-12-23')).source);
    await page.goBack();
    await expect(date(page)).toHaveText('Wednesday, December 23');
    expect(sent).toEqual([]);
  });
});

async function finger(cdp: CDPSession, page: Page, dx: number, dy: number) {
  const b = (await page.locator('.pane[data-at="0"]').boundingBox())!, x = b.x + b.width / 2, y = b.y + Math.min(b.height - 10, dy < 0 ? 110 : 30);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }] }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(done))); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

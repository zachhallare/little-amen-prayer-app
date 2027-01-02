import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';
import { shiftDay } from '../../src/lib/dates';
import { sample } from '../samples';
import { open, stored } from './fill';

test.beforeEach(({ page }) => { page.on('pageerror', (e) => { throw e; }); });

const TODAY = '2026-12-31', WORDS = 'It rained while you were away. Rain helps a garden grow.';
const KINDS = ['joyful', 'sad', 'angry', 'tired', 'lonely', 'peaceful'] as const;
/** This many finished pages in a row. The last one is this many days ago. */
const days = (count: number, ago = 1, today = TODAY) => Array.from({ length: count }, (_, n) => ({ ...sample('one', shiftDay(today, -n - ago))[0]!, feeling_id: KINDS[n % 6]! }));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const hero = (page: Page) => page.locator('.hero'), line = (page: Page) => page.locator('.hero .rubric');
const rain = (page: Page) => page.locator('.rain, [data-rain]'), bow = (page: Page) => page.locator('.bow');
const resting = (page: Page, kind = '.visitor') => page.locator(`.hero ${kind}[data-state="rest"]`);
const bar = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter((m) => matchMedia(m.media).matches).map((m) => m.content));
/** Picks a background, as if it had been chosen on an earlier day. */
async function choose(page: Page, scene: string) {
  await page.evaluate((value) => new Promise<void>((done, fail) => {
    const req = indexedDB.open('little-amen');
    req.onsuccess = () => { const tx = req.result.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ key: 'scene', value }); tx.oncomplete = () => { req.result.close(); done(); }; tx.onerror = () => fail(tx.error); };
  }), scene);
  await page.reload();
  await expect(hero(page)).toHaveAttribute('data-sky', scene);
}
/** The clock jumps, and someone comes back to the page. */
async function at(page: Page, when: string) {
  await page.clock.setFixedTime(new Date(when));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}
async function pray(page: Page) {
  await page.getByRole('radio', { name: 'Grateful' }).check();
  await page.locator('#line').fill('Home again.');
  await button(page, 'Pray').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('.sky')).toHaveCount(0); await button(page, 'Next').click(); }
  await button(page, 'Amen').click();
  await expect(page.locator('.scene')).toBeVisible();
}
const finish = async (page: Page) => { await button(page, "See today's page").click(); await expect(hero(page)).toBeVisible(); };

test.describe('what the pages decide', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the longer someone was away, the heavier it rains', async ({ page }) => {
    test.slow();
    const colors = new Set<string>();
    for (const [missed, kind] of [[1, 'light'], [2, 'light'], [3, 'heavy'], [6, 'heavy'], [7, 'storm'], [40, 'storm']] as const) {
      await open(page, []);
      await page.evaluate(() => new Promise<void>((done) => { const req = indexedDB.open('little-amen'); req.onsuccess = () => { const tx = req.result.transaction('entries', 'readwrite'); tx.objectStore('entries').clear(); tx.oncomplete = () => { req.result.close(); done(); }; }; }));
      const pages = days(5, missed + 1);
      await open(page, pages);
      await expect(hero(page), `${missed} missed`).toHaveAttribute('data-rain', kind);
      await expect(page.locator('.rain .drops')).toHaveCount(2);
      await expect(page.locator('.rain .bolt')).toHaveCount(kind === 'storm' ? 1 : 0);
      await expect(line(page)).toContainText(WORDS);
      await expect(page.locator('.visitor')).toHaveCount(0);
      colors.add((await bar(page))[0]!);
      expect((await stored(page)).sort((a, b) => a.entry_date.localeCompare(b.entry_date))).toEqual(pages.sort((a, b) => a.entry_date.localeCompare(b.entry_date)));
    }
    expect(colors.size, 'the bar follows the clouds').toBe(3);
  });

  test('today is never missed, and someone who has not finished a page never sees rain', async ({ page }) => {
    const old = days(1, 9)[0]!;
    for (const [name, pages] of [['new', []], ['only begun', [{ ...old, status: 'draft', prayed: false }]], ['only in the trash', [{ ...old, deleted_at: new Date(`${TODAY}T09:00:00`).getTime() }]], ['yesterday finished', days(3)], ['today finished', days(1, 0)]] as [string, Entry[]][]) {
      const context = await page.context().browser()!.newContext({ baseURL: new URL(page.url() === 'about:blank' ? test.info().project.use.baseURL! : page.url()).origin, reducedMotion: 'reduce' }), fresh = await context.newPage();
      await open(fresh, pages);
      await expect(hero(fresh), name).toBeVisible();
      await expect(rain(fresh), name).toHaveCount(0);
      await expect(fresh.getByText('It rained'), name).toHaveCount(0);
      await context.close();
    }
  });

  test('rain covers the chosen background, and only on the opening page', async ({ page }) => {
    await open(page, days(20, 4));
    for (const scene of ['sunny', 'night', 'snow']) {
      await choose(page, scene);
      await expect(hero(page)).toHaveAttribute('data-rain', 'heavy');
      // Nothing of the clear sky waits or moves behind the rain.
      await expect(page.locator('.hero > .sky')).toHaveCount(1);
    }
    await page.locator('.week button', { hasText: '27' }).click();
    await expect(hero(page).getByRole('heading')).toContainText('27');
    await expect(hero(page)).toHaveAttribute('data-sky', 'snow');
    await expect(rain(page)).toHaveCount(0);
    for (const [name, where] of [['See all of December', '.month'], ['Settings', '.views']] as const) {
      await button(page, "Open today's page").click();
      await expect(hero(page)).toHaveAttribute('data-rain', 'heavy');
      await button(page, name).click();
      await expect(page.locator(where)).toBeVisible();
      await expect(rain(page)).toHaveCount(0);
    }
  });

  test('no rain begins at midnight while someone is writing', async ({ page }) => {
    await open(page, days(4));
    await page.locator('#line').fill('Half a thought');
    await at(page, '2027-01-01T00:05:00');
    await expect(rain(page)).toHaveCount(0);
    await expect(page.locator('#line')).toHaveValue('Half a thought');
  });

  test('the rainbow stays on the finished page until midnight', async ({ page }) => {
    const before = days(12, 4);
    await open(page, before);
    await pray(page);
    await finish(page);
    await expect(hero(page).locator('.bow[data-out="true"]')).toBeVisible();
    await expect(page.locator('.plot .bow[data-out="true"]')).toBeVisible();
    await expect(rain(page)).toHaveCount(0);
    // The pages from before are as they were, and the new one has nothing in it that the others have not.
    const now = await stored(page), fresh = now.find((e) => e.entry_date === TODAY)!;
    expect(now.length).toBe(before.length + 1);
    for (const e of before) expect(now).toContainEqual(e);
    expect(Object.keys(fresh).sort()).toEqual(Object.keys(before[0]!).sort());
    await page.reload();
    await expect(bow(page).first()).toBeVisible();
    await at(page, `${TODAY}T23:59:00`);
    await expect(bow(page).first()).toBeVisible();
    await at(page, '2027-01-01T00:01:00');
    await page.reload();
    await expect(page.locator('#line')).toBeVisible();
    await expect(rain(page)).toHaveCount(0);
    await page.locator('.week button', { hasText: '31' }).click();
    await expect(page.locator('.kept')).toHaveText('Home again.');
    await expect(bow(page)).toHaveCount(0);
  });

  test('filling in yesterday ends the rain too, and the rainbow is there for the rest of the day', async ({ page }) => {
    await open(page, days(6, 2));
    await expect(hero(page)).toHaveAttribute('data-rain', 'light');
    await button(page, 'Fill in yesterday').click();
    await expect(hero(page).getByRole('heading')).toContainText('30');
    await pray(page);
    await expect(page.locator('.scene .bow[data-out="true"]')).toBeVisible();
    await finish(page);
    await button(page, "Open today's page").click();
    await expect(line(page)).toHaveText('7 flowers this December. 7 days in a row.');
    await expect(rain(page)).toHaveCount(0);
    await pray(page);
    await expect(page.locator('.scene .can')).toHaveCount(0);
    await finish(page);
    await expect(hero(page).locator('.bow')).toBeVisible();
  });

  test('each step of steady prayer brings one more, a butterfly and a bee in turn', async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [row, butterflies, bees] of [[1, 0, 0], [2, 1, 0], [4, 1, 1], [7, 2, 1], [14, 2, 2], [21, 3, 2], [30, 3, 3]] as const) {
      await open(page, days(row));
      await expect(line(page)).toContainText(`${row} flower`);
      await expect(resting(page, '.butterfly'), `${row} days`).toHaveCount(butterflies);
      await expect(resting(page, '.bee'), `${row} days`).toHaveCount(bees);
    }
  });

  test('a missed day sends one away, and the rest come back after the rain', async ({ page }) => {
    await open(page, days(21, 2));
    await expect(hero(page)).toHaveAttribute('data-rain', 'light');
    await expect(page.locator('.visitor')).toHaveCount(0);
    await pray(page);
    await finish(page);
    await expect(resting(page)).toHaveCount(4);
    await expect(resting(page, '.bee')).toHaveCount(2);
  });

  test('visitors carry over into a new month, as far as its flowers reach', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, days(30, 1, '2027-01-08'), '2027-01-08');
    await expect(line(page)).toHaveText('7 flowers this January. 30 days in a row.');
    await expect(resting(page)).toHaveCount(6);
  });

  test('visitors rest on flowers in sight, also after the garden was dragged', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, days(30));
    await expect(page.locator('.hero .meadow')).toHaveAttribute('data-wide');
    await expect(resting(page)).toHaveCount(6);
    const look = () => page.evaluate(() => ({
      /** How far each one is from the nearest flower, in pixels. */
      far: [...document.querySelectorAll('.hero .visitor[data-state="rest"] .torso')].map((v) => { const a = v.getBoundingClientRect(), x = a.x + a.width / 2, y = a.y + a.height / 2; return { x, d: Math.min(...[...document.querySelectorAll<SVGSVGElement>('.hero .day')].filter((d) => d.style.visibility !== 'hidden').map((d) => { const b = d.querySelector('.bloom')!.getBoundingClientRect(); return Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y); })) }; }),
      flowers: [...document.querySelectorAll<SVGSVGElement>('.hero .day')].filter((d) => d.style.visibility !== 'hidden').map((d) => Math.round(d.getBoundingClientRect().x)).join(),
    }));
    const seen = async () => { const { far } = await look(); return far.length === 6 && far.every((v) => v.x > 0 && v.x < 390 && v.d < 40); };
    await expect.poll(seen).toBe(true);
    const before = (await look()).flowers, box = (await page.locator('.hero .meadow').boundingBox())!, y = box.y + box.height * 0.7;
    await page.mouse.move(box.x + 60, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 330, y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await look()).flowers).not.toBe(before);
    await expect.poll(seen, 'on the flowers that are in sight now').toBe(true);
  });

  test('with reduced motion nothing moves in the rain, after Amen or around the rainbow', async ({ page }) => {
    const still = async (where: string) => expect(await page.evaluate(() => document.getAnimations().length), where).toBe(0);
    await open(page, days(30, 8));
    await expect(hero(page)).toHaveAttribute('data-rain', 'storm');
    await expect(page.locator('.bolt')).toBeVisible();
    await still('the storm');
    await pray(page);
    await expect(page.getByRole('status')).toContainText('joined your garden.');
    await expect(rain(page)).toHaveCount(0);
    await still('after Amen');
    await finish(page);
    await expect(bow(page).first()).toBeVisible();
    await still('the finished page');
  });
});

for (const missed of [1, 9]) {
  test(`after Amen the rain stops at once, and it did the watering (${missed} missed)`, async ({ page }) => {
    await open(page, days(8, missed + 1));
    await expect(hero(page)).toHaveAttribute('data-rain', missed === 1 ? 'light' : 'storm');
    await pray(page);
    const scene = page.locator('.scene'), tall = page.viewportSize()!.height;
    await expect(scene).toHaveAttribute('data-sky', /./);
    await expect(page.locator('.can, .drop')).toHaveCount(0);
    await expect(scene).not.toHaveAttribute('data-rain', /./, { timeout: 3000 });
    await expect(scene.locator('.bow[data-out="true"]')).toBeVisible();
    await expect(scene.locator('.fresh .bloom[data-on="true"]')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('A marigold joined your garden.');
    await expect(page.locator('.can, .rain')).toHaveCount(0);
    // The sky lies behind the scene and never makes it taller.
    expect(await scene.evaluate((el) => el.getBoundingClientRect().height)).toBe(tall);
    await finish(page);
    await expect(hero(page).locator('.bow')).toBeVisible();
  });
}

test('on any other day the can waters the garden, and there is no rainbow', async ({ page }) => {
  await open(page, days(3));
  await pray(page);
  await expect(page.locator('.scene .can')).toHaveCount(1);
  await expect(page.locator('.scene .sky')).toHaveCount(0);
  await button(page, 'Skip').click();
  await expect(hero(page)).toBeVisible();
  await expect(bow(page)).toHaveCount(0);
});

test('rain falls and a far storm glows by moving and fading layers only', async ({ page, browserName }) => {
  await open(page, days(8, 9));
  const moves = () => page.evaluate(() => document.querySelector('.hero .rain')!.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation).map((a) => {
    const effect = a.effect as KeyframeEffect, props = new Set(effect.getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)));
    return { name: (a as CSSAnimation).animationName, props: [...props].join(), ms: Number(effect.getTiming().duration) };
  }).sort((a, b) => a.name.localeCompare(b.name)));
  await expect.poll(async () => (await moves()).map((m) => `${m.name}: ${m.props}`)).toEqual(['bolt: opacity', 'glow: opacity', 'pour: transform', 'pour: transform']);
  for (const m of await moves()) if (m.name !== 'pour') expect(m.ms).toBeGreaterThanOrEqual(12_000);
  if (browserName !== 'chromium') return; // Only its engine tells how often it placed the page again.
  const phone = await page.context().newCDPSession(page);
  await phone.send('Performance.enable');
  const placed = async () => (await phone.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount')!.value;
  // The opening breeze moves the flowers first. Rain never stops, so the page can only come to rest if rain does not place it again.
  await expect.poll(async () => { const before = await placed(); await page.waitForTimeout(1500); return await placed() - before; }, { timeout: 30_000 }).toBeLessThanOrEqual(1);
});

test('a bee visits one flower after another, and flies off when it is touched', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, days(4));
  const bee = page.locator('.hero .bee'), where = () => bee.evaluate((el) => (el as HTMLElement).style.transform);
  await expect(bee).toHaveAttribute('data-state', 'rest', { timeout: 40_000 });
  const first = await where();
  // It goes on by itself, straight from flower to flower.
  await expect.poll(where, { timeout: 30_000 }).not.toBe(first);
  await expect(bee).toHaveAttribute('data-state', 'rest', { timeout: 30_000 });
  expect(await bee.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  const at = (await bee.locator('.torso').boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await expect(bee).toHaveAttribute('data-state', /out|away/);
});

test('works with no connection', async ({ page, context, browserName }) => {
  await open(page, days(21, 4));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  if (browserName === 'webkit') await page.route('**/*', (route) => route.abort()); // Its engine cannot load a page again while offline here.
  await context.setOffline(true);
  if (browserName !== 'webkit') await page.reload();
  await expect(hero(page)).toHaveAttribute('data-rain', 'heavy');
  await expect(page.locator('.rain .drops').first()).toBeVisible();
  await pray(page);
  await finish(page);
  await expect(hero(page).locator('.bow')).toBeVisible();
  await expect(resting(page).first()).toBeAttached({ timeout: 30_000 });
});

for (const scheme of ['light', 'dark'] as const) {
  test(`easy to read in the rain and under the rainbow, ${scheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme });
    const clean = async (where: string) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), where).toEqual([]);
    const fits = async (where: string) => {
      for (const [size, width] of [['100%', 320], ['100%', 390], ['100%', 1280], ['200%', 320], ['200%', 1280]] as const) {
        await page.setViewportSize({ width, height: 740 });
        await page.evaluate((v) => { document.documentElement.style.fontSize = v; }, size);
        await expect.poll(() => page.evaluate(() => {
          const range = document.createRange(), box = document.querySelector('.hero')!.getBoundingClientRect();
          const linesOf = (what: string) => [...document.querySelectorAll(what)].flatMap((t) => { range.selectNodeContents(t); return [...range.getClientRects()]; }), lines = linesOf('.hero h1, .hero .rubric');
          const blooms = [...document.querySelectorAll<SVGSVGElement>('.hero .day')].filter((d) => d.style.visibility !== 'hidden').map((d) => d.querySelector('.bloom')!.getBoundingClientRect());
          return { wide: document.documentElement.scrollWidth - innerWidth > 0, out: linesOf('.hero .rubric').some((l) => l.right > box.right || l.bottom > box.bottom), covered: lines.some((l) => blooms.some((b) => b.left + 4 < l.right && b.right - 4 > l.left && b.top + 4 < l.bottom && b.bottom - 4 > l.top)) };
        }), `${where}, ${width}px, ${size}`).toEqual({ wide: false, out: false, covered: false });
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    };
    await open(page, days(20, 9));
    await choose(page, 'sunny');
    await expect(hero(page)).toHaveAttribute('data-rain', 'storm');
    await clean('storm');
    await fits('storm');
    await pray(page);
    await expect(page.getByRole('status')).toContainText('joined your garden.');
    await clean('after Amen');
    await finish(page);
    await clean('rainbow');
  });
}

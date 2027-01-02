import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';
import { HARD_LINES, sample } from '../samples';
import { open, stored } from './fill';

const TODAY = '2026-12-31';
const BACKGROUNDS = [['dawn', 'Dawn'], ['sunny', 'Sunny'], ['dusk', 'Dusk'], ['snow', 'Snow'], ['night', 'Starry night'], ['lights', 'Northern lights']] as const;
const NAMES = ['Time of day', ...BACKGROUNDS.map(([, name]) => name)];
const KINDS = ['joyful', 'sad', 'angry', 'tired', 'lonely', 'peaceful'] as const;
const back = (n: number) => { const d = new Date(`${TODAY}T10:00:00`); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
/** This many finished pages in a row, today's included. */
const days = (count: number, line = 'A walk after dinner.') => Array.from({ length: count }, (_, n) => ({ id: `d${n}`, entry_date: back(n), feeling_id: KINDS[n % 6]!, prayer_id: null, line_text: line, status: 'saved', prayed: true, created_at: 1, updated_at: 1 }) as unknown as Entry);
const choice = (page: Page, name: string) => page.getByRole('group', { name: 'Background' }).getByRole('radio', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const hero = (page: Page) => page.locator('.hero'), card = (page: Page) => page.locator('.plot');
const painted = (page: Page) => page.locator(':is(.hero, .plot, .month, .scene)[data-sky], .sky');
const sky = (page: Page, id: string) => expect(hero(page)).toHaveAttribute('data-sky', id);
const bar = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].filter((m) => matchMedia(m.media).matches).map((m) => m.content));
/** The clock jumps, and someone comes back to the page. */
async function at(page: Page, when: string) {
  await page.clock.setFixedTime(new Date(when));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}
/** What an earlier version of the app remembered. */
const remember = (page: Page, rows: { key: string; value: unknown }[]) => page.evaluate((list) => new Promise<void>((done, fail) => {
  const req = indexedDB.open('little-amen');
  req.onsuccess = () => { const tx = req.result.transaction('settings', 'readwrite'); for (const row of list) tx.objectStore('settings').put(row); tx.oncomplete = () => { req.result.close(); done(); }; tx.onerror = () => fail(tx.error); };
}), rows);

test.describe('choosing', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('a new garden follows the clock, and everything is free on the first day', async ({ page }) => {
    await open(page, [], '2027-02-10');
    await sky(page, 'sunny');
    for (const [when, id] of [['2027-02-10T17:00:00', 'dusk'], ['2027-02-10T20:00:00', 'night'], ['2027-02-10T06:00:00', 'dawn'], ['2027-02-10T12:00:00', 'sunny']] as const) { await at(page, when); await sky(page, id); }
    await open(page, days(1));
    expect(await page.locator('.views label > span').allTextContents()).toEqual(NAMES);
    await expect(choice(page, 'Time of day')).toBeChecked();
    await expect(page.locator('.views input:disabled')).toHaveCount(0);
  });

  test('northern lights stay from the evening until dawn, and snow comes at Christmas', async ({ page }) => {
    await open(page, [], '2027-01-10');
    await sky(page, 'sunny');
    for (const [when, id] of [['2027-01-10T20:00:00', 'lights'], ['2027-01-11T03:00:00', 'lights'], ['2027-01-11T05:00:00', 'dawn'], ['2027-01-11T20:00:00', 'night'], ['2027-01-06T12:00:00', 'snow'], ['2027-01-07T12:00:00', 'sunny']] as const) { await at(page, when); await sky(page, id); }
  });

  test('the hour can change while the page stays open', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-02-10T16:59:00') });
    await open(page, [], null);
    await sky(page, 'sunny');
    await page.getByLabel('One line about your day').fill('Half a thought');
    await page.clock.runFor(61_000);
    await sky(page, 'dusk');
    await expect(page.getByLabel('One line about your day')).toHaveValue('Half a thought');
  });

  test('a choice shows on the finished page, the garden card and the opening page, and is still there later', async ({ page }) => {
    await open(page, days(40));
    const before = await stored(page);
    for (const [id, name] of BACKGROUNDS) {
      await choice(page, name).check();
      await sky(page, id);
      await expect(card(page)).toHaveAttribute('data-sky', id);
      await expect(hero(page).locator('> svg.sky').first()).toBeVisible();
      await expect(card(page).locator('div > svg.sky').first()).toBeVisible();
    }
    await page.reload();
    await sky(page, 'lights');
    await expect(choice(page, 'Northern lights')).toBeChecked();
    // At any hour, on an older page, and where a new line is written.
    await at(page, `${TODAY}T12:00:00`);
    await sky(page, 'lights');
    await page.locator('.week button', { hasText: '29' }).click();
    await expect(hero(page).getByRole('heading')).toContainText('29');
    await sky(page, 'lights');
    expect(await stored(page)).toEqual(before);
    await open(page, [], '2027-01-01');
    await expect(page.getByLabel('One line about your day')).toBeVisible();
    await sky(page, 'lights');
    await expect(hero(page).locator('> svg.sky').first()).toBeVisible();
  });

  test('settings has the same choice', async ({ page }) => {
    await open(page, []);
    await button(page, 'Settings').click();
    await expect(choice(page, 'Time of day')).toBeChecked();
    await choice(page, 'Sunny').check();
    await button(page, "Open today's page").click();
    await sky(page, 'sunny');
    await button(page, 'Settings').click();
    await expect(choice(page, 'Sunny')).toBeChecked();
  });

  test('praying stays green, and so does every page without a garden of today', async ({ page }) => {
    await open(page, days(8).slice(1));
    await sky(page, 'snow');
    expect(await bar(page)).toEqual(['#23384b']);
    await page.getByLabel('One line about your day').fill('The eighth one.');
    await page.getByRole('radio', { name: 'Peaceful' }).check();
    await button(page, 'Pray').click();
    for (let i = 0; i < 5; i++) { await expect(painted(page)).toHaveCount(0); await button(page, 'Next').click(); }
    expect(await bar(page)).toEqual(['#1d3b2e']);
    await button(page, 'Amen').click();
    await button(page, "See today's page").click();
    await sky(page, 'snow');
    expect(await bar(page)).toEqual(['#23384b']);
    await button(page, 'See all of December').click();
    await expect(page.locator('.month')).toBeVisible();
    await expect(painted(page)).toHaveCount(0);
    await button(page, "Open today's page").click();
    await button(page, 'Settings').click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(painted(page)).toHaveCount(0);
  });

  for (const [was, now, name] of [['dusk', 'dusk', 'Dusk'], ['night', 'night', 'Starry night'], ['rain', 'snow', 'Time of day'], ['blue', 'snow', 'Time of day'], ['green', 'snow', 'Time of day']] as const) {
    test(`someone who had chosen "${was}" before now has ${name}`, async ({ page }) => {
      await open(page, days(40));
      await remember(page, [{ key: 'scenes', value: ['green', 'dawn', 'blue', 'dusk', 'rain', 'white', 'night'] }, { key: 'scene', value: was }]);
      await page.reload();
      await sky(page, now);
      await expect(choice(page, name)).toBeChecked();
    });
  }

  test('deleting everything starts again with the time of day', async ({ page }) => {
    await open(page, days(3));
    await choice(page, 'Dawn').check();
    await button(page, 'Settings').click();
    await button(page, 'Delete everything').click();
    await button(page, 'Yes, delete everything').click();
    await button(page, 'Start again').click();
    await sky(page, 'snow');
  });

  test('works with the keyboard alone', async ({ page }) => {
    await open(page, days(2));
    await choice(page, 'Time of day').focus();
    await page.keyboard.press('ArrowRight');
    await expect(choice(page, 'Dawn')).toBeFocused();
    await sky(page, 'dawn');
  });

  test('the sky and the hills stay still while the garden is dragged', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [...sample('full', '2027-01-31').slice(0, 30)], '2027-01-31');
    await expect(page.locator('.hero .meadow')).toHaveAttribute('data-wide');
    const where = () => page.evaluate(() => ({
      sky: [...document.querySelectorAll('.hero > .sky, .hero > .sky .far-hill')].map((el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width].map(Math.round); }),
      flowers: [...document.querySelectorAll<SVGSVGElement>('.hero .day')].filter((el) => el.style.visibility !== 'hidden').map((el) => Math.round(el.getBoundingClientRect().x)).join(),
    }));
    const before = await where(), box = (await page.locator('.hero .meadow').boundingBox())!;
    await page.mouse.move(box.x + 100, box.y + box.height * 0.7);
    await page.mouse.down();
    await page.mouse.move(box.x + 260, box.y + box.height * 0.7, { steps: 6 });
    await expect.poll(async () => (await where()).flowers).not.toBe(before.flowers);
    expect((await where()).sky).toEqual(before.sky);
    await page.mouse.up();
    expect(before.sky.length).toBeGreaterThan(1);
  });
});

test('works with no connection', async ({ page, context, browserName }) => {
  await open(page, days(40));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await choice(page, 'Northern lights').check();
  if (browserName === 'webkit') await page.route('**/*', (route) => route.abort()); // Its engine cannot load a page again while offline here.
  await context.setOffline(true);
  if (browserName !== 'webkit') await page.reload();
  await sky(page, 'lights');
  for (const [id, name] of BACKGROUNDS) { await choice(page, name).check(); await sky(page, id); await expect(hero(page).locator('> svg.sky').first()).toBeVisible(); }
});

test('on the light sunny sky, no cloud passes behind small words, and only large words reach its lightest part', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const clear = () => hero(page).evaluate((el) => {
    const range = document.createRange(), ground = el.querySelector('.sky .near-hill')!.getBoundingClientRect().bottom, light = el.querySelector('.sky .s4')!.getBoundingClientRect().top;
    const lines = [...el.querySelectorAll('h1, p')].flatMap((t) => { range.selectNodeContents(t); return [...range.getClientRects()].map((b) => ({ top: b.top, bottom: b.bottom, large: parseFloat(getComputedStyle(t).fontSize) >= 24 })); }).filter((l) => l.top < ground && l.bottom > l.top);
    const clouds = [...el.querySelectorAll('.clouds')].map((c) => ({ low: c.classList.contains('low'), top: c.getBoundingClientRect().top, bottom: c.getBoundingClientRect().bottom }));
    return { lines: lines.length, clouds: clouds.length, wrong: lines.filter((l) => (!l.large && l.bottom > light) || clouds.some((c) => (c.low || !l.large) && c.top < l.bottom && c.bottom > l.top)) };
  });
  for (const finished of [false, true]) {
    await open(page, days(40).slice(finished ? 0 : 1));
    await remember(page, [{ key: 'scene', value: 'sunny' }]);
    await page.reload();
    await sky(page, 'sunny');
    for (const [size, width] of [['100%', 320], ['100%', 390], ['100%', 768], ['100%', 1280], ['200%', 320], ['200%', 1280]] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate((v) => { document.documentElement.style.fontSize = v; }, size);
      await expect.poll(clear, `${finished ? 'finished' : 'opening'} page, ${width}px, ${size}`).toMatchObject({ wrong: [] });
      const seen = await clear();
      expect(seen.lines).toBeGreaterThan(0);
      if (size === '100%') expect(seen.clouds, `${width}px`).toBe(2);
    }
  }
});

/** What moves in the sky of the finished page, by the name of its movement. */
const moving = (page: Page) => hero(page).evaluate((el) => [...el.querySelectorAll('.sky, .snow')].flatMap((s) => s.getAnimations()).filter((a) => a.playState === 'running' && a.effect!.getTiming().iterations === Infinity).map((a) => (a as CSSAnimation).animationName).sort());
const MOVES = { Dawn: [], Sunny: ['drift', 'drift'], Dusk: [], Snow: ['snow', 'snow', 'wind', 'wind'], 'Starry night': ['glimmer', 'glimmer', 'glimmer'], 'Northern lights': ['veil', 'veil'] };

test('clouds drift, snow falls, stars glimmer and northern lights sway', async ({ page }) => {
  await open(page, days(3));
  for (const [name, moves] of Object.entries(MOVES)) { await choice(page, name).check(); await expect.poll(() => moving(page), name).toEqual(moves); }
});

test('the whole sky holds still when the phone asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, days(3));
  for (const [, name] of BACKGROUNDS) {
    await choice(page, name).check();
    await expect(hero(page).locator('> .sky').first()).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length), name).toBe(0);
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`easy to read, ${scheme}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    for (const part of [BACKGROUNDS.slice(0, 3), BACKGROUNDS.slice(3)]) {
      test(`${part.map(([, name]) => name).join(', ')}, with long and unusual lines`, async ({ page }) => {
        test.slow();
        const longest = HARD_LINES.slice().sort((a, b) => b.length - a.length)[0]!;
        await open(page, days(40, longest));
        for (const [, name] of part) {
          await choice(page, name).check();
          expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), name).toEqual([]);
        }
        for (const [size, width] of [['100%', 320], ['100%', 390], ['100%', 768], ['100%', 1280], ['200%', 320], ['200%', 1280]] as const) {
          await page.setViewportSize({ width, height: 740 });
          await page.evaluate((v) => { document.documentElement.style.fontSize = v; }, size);
          expect(await page.evaluate((w) => document.documentElement.scrollWidth - w, width), `${width}px, ${size}`).toBeLessThanOrEqual(0);
          const small = await page.locator('.views label').evaluateAll((all) => all.filter((el) => { const b = el.getBoundingClientRect(), t = el.querySelector('span')!; return b.width < 44 || b.height < 44 || t.scrollWidth > el.clientWidth + 1; }).map((el) => el.textContent));
          expect(small, `too small or cut off at ${width}px, ${size}`).toEqual([]);
        }
      });
    }
  });
}

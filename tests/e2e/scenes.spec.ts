import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';
import { HARD_LINES } from '../samples';
import { open, stored } from './fill';

const TODAY = '2026-12-31';
const SCENES = [['green', 'Green garden'], ['dawn', 'Dawn'], ['blue', 'Blue butterflies'], ['dusk', 'Dusk'], ['rain', 'Rain'], ['white', 'White butterflies'], ['night', 'Starry night']].map(([id, name]) => ({ id: id!, name: name!, painted: !['green', 'blue', 'white'].includes(id!) }));
const KINDS = ['joyful', 'sad', 'angry', 'tired', 'lonely', 'peaceful'] as const;
const back = (n: number) => { const d = new Date(`${TODAY}T10:00:00`); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
/** `count` finished pages, every second day, so never two in a row. Today's page is one of them. */
const days = (count: number, line = 'A walk after dinner.') => Array.from({ length: count }, (_, n) => ({ id: `d${n}`, entry_date: back(n * 2), feeling_id: KINDS[n % 6]!, prayer_id: null, line_text: line, status: 'saved', prayed: true, created_at: 1, updated_at: 1 }) as unknown as Entry);
/** The same with yesterday's page as well, which makes a row and so a garden card. */
const row = (count: number, line?: string) => [...days(count, line), { ...days(1, line)[0]!, id: 'x1', entry_date: back(1) }];
const scene = (page: Page, name: string) => page.getByRole('radio', { name, exact: false });
const hero = (page: Page) => page.locator('.hero'), card = (page: Page) => page.locator('.plot');
const names = (page: Page) => page.locator('.views label > span').evaluateAll((all) => all.map((el) => el.firstChild!.textContent));

test.describe('choosing', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the first day names the next scene gently and offers no choice yet', async ({ page }) => {
    await open(page, days(1));
    await expect(page.getByText('Dawn comes after 3 days of prayer, in a row or not. 1 day so far.')).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(hero(page)).toHaveAttribute('data-scene', 'green');
  });

  test('days that were kept before count right away, in a row or not', async ({ page }) => {
    await open(page, days(14));
    expect(await names(page)).toEqual(['Green garden', 'Dawn', 'Blue butterflies', 'Dusk']);
    await expect(scene(page, 'Green garden')).toBeChecked();
    await expect(page.getByText('Rain comes after 21 days of prayer, in a row or not. 14 days so far.')).toBeVisible();
    // Dusk opened with today's page. The older ones are not new.
    await expect(page.locator('.views em')).toHaveCount(1);
    await expect(page.locator('.views label', { hasText: 'Dusk' })).toContainText('New');
  });

  test('the third prayer opens Dawn, and everything until then stays green', async ({ page }) => {
    await open(page, days(3).slice(1));
    await expect(page.locator('[data-scene]')).toHaveCount(0);
    await page.getByLabel('One line about your day').fill('Third one.');
    await page.getByRole('radio', { name: 'Peaceful' }).check();
    await page.getByRole('button', { name: 'Pray', exact: true }).click();
    for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.locator('[data-scene]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Amen', exact: true }).click();
    const next = page.getByRole('button', { name: "See today's page" });
    await expect(next).toBeVisible();
    await expect(page.locator('[data-scene]')).toHaveCount(0);
    await next.click();
    await expect(hero(page)).toHaveAttribute('data-scene', 'green');
    await expect(page.locator('.views label', { hasText: 'Dawn' })).toContainText('New');
  });

  test('a choice shows on the finished page, and is still there later', async ({ page }) => {
    await open(page, days(40));
    expect(await names(page)).toEqual(SCENES.map((s) => s.name));
    await expect(page.locator('.coming')).toHaveCount(0);
    const before = await stored(page);
    for (const s of SCENES.slice().reverse()) {
      await scene(page, s.name).check();
      await expect(hero(page)).toHaveAttribute('data-scene', s.id);
      await expect(hero(page).locator('> svg.sky').first()).toBeVisible({ visible: s.painted });
    }
    await scene(page, 'Starry night').check();
    await page.reload();
    await expect(hero(page)).toHaveAttribute('data-scene', 'night');
    await expect(scene(page, 'Starry night')).toBeChecked();
    // An older page wears it too. Writing a new line for yesterday stays green.
    await page.locator('.week button', { hasText: '29' }).click();
    await expect(hero(page)).toHaveAttribute('data-scene', 'night');
    await page.locator('.week button', { hasText: '30' }).click();
    await expect(page.getByLabel('One line about')).toBeVisible();
    await expect(page.locator('[data-scene]')).toHaveCount(0);
    expect((await stored(page)).filter((e) => e.status === 'saved')).toEqual(before);
  });

  test('the garden card wears the scene too', async ({ page }) => {
    await open(page, row(40));
    for (const s of SCENES.slice().reverse()) {
      await scene(page, s.name).check();
      await expect(card(page)).toHaveAttribute('data-scene', s.id);
      await expect(card(page).locator('div > svg.sky').first()).toBeVisible({ visible: s.painted });
    }
  });

  test('deleting pages takes no scene away', async ({ page }) => {
    await open(page, days(4));
    await scene(page, 'Dawn').check();
    for (const day of ['29', '27']) {
      await page.locator('.week button', { hasText: day }).click();
      await page.getByRole('button', { name: 'Delete', exact: true }).click();
      await page.getByRole('button', { name: /today's page/ }).first().click();
    }
    await expect(hero(page)).toHaveAttribute('data-scene', 'dawn');
    await page.reload();
    await expect(scene(page, 'Dawn')).toBeChecked();
    await expect(page.getByText('2 days so far.')).toBeVisible();
  });

  test('deleting everything starts again with the green garden', async ({ page }) => {
    await open(page, days(7));
    await scene(page, 'Dawn').check();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Delete everything' }).click();
    await page.getByRole('button', { name: 'Yes, delete everything' }).click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Settings');
    const left = await page.evaluate(() => new Promise<unknown[]>((done) => { const r = indexedDB.open('little-amen'); r.onsuccess = () => { const all = r.result.transaction('settings').objectStore('settings').getAllKeys(); all.onsuccess = () => { r.result.close(); done(all.result); }; }; }));
    expect(left.filter((k) => String(k).startsWith('scene'))).toEqual([]);
  });

  test('works with the keyboard alone', async ({ page }) => {
    await open(page, days(7));
    await scene(page, 'Green garden').focus();
    await page.keyboard.press('ArrowRight');
    await expect(scene(page, 'Dawn')).toBeFocused();
    await expect(hero(page)).toHaveAttribute('data-scene', 'dawn');
  });
});

test('works with no connection', async ({ page, context, browserName }) => {
  await open(page, days(40));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await scene(page, 'Rain').check();
  if (browserName === 'webkit') await page.route('**/*', (route) => route.abort()); // Its engine cannot load a page again while offline here.
  await context.setOffline(true);
  if (browserName !== 'webkit') await page.reload();
  await expect(hero(page)).toHaveAttribute('data-scene', 'rain');
  await scene(page, 'Dusk').check();
  await expect(hero(page)).toHaveAttribute('data-scene', 'dusk');
  await expect(hero(page).locator('> svg.sky')).toHaveCount(1);
});

test('rain falls and stars glimmer', async ({ page }) => {
  await open(page, days(40));
  const moving = () => hero(page).locator('> svg.sky').evaluateAll((all) => all.flatMap((el) => el.getAnimations()).filter((a) => a.playState === 'running' && a.effect!.getTiming().iterations === Infinity).length);
  await scene(page, 'Rain').check();
  await expect.poll(moving).toBe(2);
  await scene(page, 'Starry night').check();
  await expect.poll(moving).toBe(3);
  await scene(page, 'Dusk').check();
  await expect.poll(moving).toBe(0);
});

test('rain and stars hold still when the phone asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, days(40));
  for (const name of ['Rain', 'Starry night']) {
    await scene(page, name).check();
    await expect(hero(page).locator('> svg.sky').nth(1)).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length), name).toBe(0);
  }
});

for (const [name, color] of [['Blue butterflies', 'blue'], ['White butterflies', 'white']] as const) {
  test(`${name.toLowerCase()} come to the garden and the card, and no others`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 }); // Both are in sight.
    await open(page, row(40));
    await scene(page, name).check();
    // Drawn inside its garden, and not pushed out of sight under it.
    const inside = (garden: string) => page.locator(garden).evaluate((home, c) => { const at = home.getBoundingClientRect(); return [...home.querySelectorAll(`:scope > .butterfly.${c}:not([hidden]) .torso`)].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 2 && b.top >= at.top && b.bottom <= at.bottom && b.left >= at.left && b.right <= at.right; }).length; }, color);
    await expect.poll(() => inside('.hero')).toBeGreaterThan(0);
    await expect.poll(() => inside('.plot > div')).toBeGreaterThan(0);
    await expect(page.locator(`div.butterfly:not(.${color})`)).toHaveCount(0);
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`easy to read, ${scheme}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } });
    for (const part of [SCENES.slice(0, 4), SCENES.slice(4)]) {
      test(`${part.map((s) => s.name).join(', ')}, with long and unusual lines`, async ({ page }) => {
        test.slow();
        const longest = HARD_LINES.slice().sort((a, b) => b.length - a.length)[0]!;
        await open(page, row(40, longest));
        for (const s of part) {
          await scene(page, s.name).check();
          expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), s.name).toEqual([]);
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

import { expect, test, type Page } from '@playwright/test';
import { sample } from '../samples';
import { open } from './fill';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const TODAY = '2026-12-31';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pages = () => { const gone = sample('trash', TODAY).filter((e) => e.deleted_at), taken = new Set(gone.map((e) => e.entry_date)); return [...gone, ...sample('demo', TODAY).filter((e) => !taken.has(e.entry_date) && e.entry_date !== TODAY), ...sample('one', TODAY)]; };

/** What is wrong with the smaller buttons on this page. Each must look like something to press, fit its words and be easy to hit. */
const faults = (page: Page) => page.evaluate(() => {
  const found: string[] = [], seen = [...document.querySelectorAll<HTMLElement>('main button, main summary, main a.soft')].filter((el) => el.checkVisibility({ visibilityProperty: true }));
  for (const el of seen) if (getComputedStyle(el).textDecorationLine.includes('underline')) found.push(`${el.innerText}: underlined`);
  const soft = seen.filter((el) => el.matches('.soft')), box = soft.map((el) => el.getBoundingClientRect());
  if (!soft.length) found.push('no small buttons');
  soft.forEach((el, i) => {
    const a = box[i]!;
    if (/^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(el).backgroundColor)) found.push(`${el.innerText}: no shape`);
    if (a.width < 44 || a.height < 44) found.push(`${el.innerText}: ${Math.round(a.width)} by ${Math.round(a.height)}`);
    if (el.scrollWidth > el.clientWidth) found.push(`${el.innerText}: words cut off`);
    box.slice(i + 1).forEach((b, k) => {
      const across = Math.max(a.left, b.left) - Math.min(a.right, b.right), down = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
      if (Math.max(across, down) < 7.5) found.push(`${el.innerText} and ${soft[i + 1 + k]!.innerText}: too close`);
    });
  });
  return found;
});

for (const scheme of ['light', 'dark'] as const) {
  test(`every small button looks like one and is easy to press, ${scheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: scheme });
    const check = async (where: string) => {
      for (const [size, width] of [['100%', 390], ['100%', 320], ['200%', 320], ['100%', 1280]] as const) {
        await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size);
        await page.setViewportSize({ width, height: 800 });
        expect(await faults(page), `${where}, ${width}px, ${size} text`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${where}, ${width}px, ${size} text`).toBeLessThanOrEqual(width);
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      await page.setViewportSize({ width: 390, height: 800 });
    };
    await open(page, pages());
    await check('finished page');
    await button(page, 'Edit').click();
    await check('changing a line');
    await button(page, 'Cancel').click();
    await button(page, 'See all of December').click();
    await check('month');
    await button(page, 'Trash').click();
    await check('trash');
    await button(page, "Open today's page").click();
    await button(page, 'Settings').click();
    await check('settings');
    await button(page, 'Delete everything').click();
    await check('the question');
  });
}

test('only what cannot be undone wears the warning color', async ({ page }) => {
  await open(page, pages());
  const color = (name: string) => button(page, name).evaluate((el) => getComputedStyle(el).color);
  const rose = 'rgb(169, 53, 38)';
  expect(await color('Delete')).not.toBe(rose); // This page can still be restored.
  await button(page, 'Settings').click();
  expect(await color('Delete everything')).toBe(rose);
  expect(await color('Open the trash')).not.toBe(rose);
});

test('a small button answers as soon as it is pressed', async ({ page }) => {
  await open(page, pages());
  const settings = button(page, 'Settings'), box = (await settings.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(() => settings.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a)).toBeLessThan(1);
  await page.mouse.up();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
});

test('keeps its shape when the person asks for more contrast', async ({ page }) => {
  await open(page, pages());
  await page.emulateMedia({ contrast: 'more' });
  const [width, color] = await button(page, 'Settings').evaluate((el) => { const s = getComputedStyle(el); return [parseFloat(s.borderTopWidth), s.borderTopColor] as const; });
  expect(width).toBeGreaterThanOrEqual(1);
  expect(color).not.toMatch(/, 0\)$|transparent/);
});

test('a button on its own stays as wide as its words', async ({ page }) => {
  await open(page, []);
  const { button: own, row } = await button(page, 'Settings').evaluate((el) => ({ button: el.getBoundingClientRect().width, row: el.parentElement!.getBoundingClientRect().width }));
  expect(own).toBeLessThan(row / 2);
});

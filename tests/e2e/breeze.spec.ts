import { expect, test, type Page } from '@playwright/test';

const moving = (page: Page) => page.locator('.hero [data-sway][transform]').count();
async function brush(page: Page) {
  const box = (await page.locator('.hero .garden').boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + box.height * 0.4);
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4, { steps: 12 });
}

test('flowers sway when the pointer brushes past, then come to rest', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => moving(page)).toBeGreaterThan(0); // The gust on arrival.
  await expect.poll(() => moving(page), { timeout: 20_000 }).toBe(0);
  await brush(page);
  await expect.poll(() => moving(page)).toBeGreaterThan(0);
  await expect.poll(() => moving(page), { timeout: 20_000 }).toBe(0);
});

test('the grass sways too', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.locator('.grass [data-sway][transform]').count()).toBeGreaterThan(5);
});

test('a butterfly lands on a flower, clear of the words, and leaves when something comes near', async ({ page }) => {
  await page.goto('/');
  const it = page.locator('.butterfly.kind-0');
  await expect(it).toHaveAttribute('data-state', 'in', { timeout: 20_000 });
  // Watches every frame of the flight.
  const touched = await page.evaluate(() => new Promise<number>((done) => {
    const it = document.querySelector<HTMLElement>('.kind-0')!, range = document.createRange();
    const words = [...document.querySelectorAll('.hero h1, .hero p')].flatMap((el) => { range.selectNodeContents(el); return [...range.getClientRects()]; });
    let hits = 0;
    const look = () => {
      for (const wing of it.querySelectorAll('svg')) { const b = wing.getBoundingClientRect(); if (b.width && words.some((w) => b.left < w.right && b.right > w.left && b.top < w.bottom && b.bottom > w.top)) hits++; }
      if (it.dataset['state'] === 'rest') done(hits); else requestAnimationFrame(look);
    };
    look();
  }));
  expect(touched).toBe(0);
  const at = await it.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, taps: getComputedStyle(el).pointerEvents }; });
  expect(at.taps).toBe('none');
  await page.mouse.move(at.x - 20, at.y);
  await expect(it).toHaveAttribute('data-state', 'out');
  await expect(it).toHaveAttribute('data-state', 'away');
  await page.locator('main').getByRole('link', { name: "Start today's page" }).click();
  await expect(page).toHaveURL(/\/app\/$/);
});

test('a feeling turns when the pointer reaches it', async ({ page }) => {
  await page.goto('/');
  await page.locator('.row svg').nth(2).hover();
  await expect(page.locator('.row [data-sway]').nth(2)).toHaveAttribute('transform', /rotate/);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('nothing sways', async ({ page }) => {
    await page.goto('/');
    await brush(page);
    await page.waitForTimeout(1200);
    expect(await moving(page)).toBe(0);
  });
  test('butterflies are already resting, and stay still when touched', async ({ page }) => {
    await page.goto('/');
    const it = page.locator('.butterfly.kind-0');
    await expect(it).toHaveAttribute('data-state', 'rest');
    const where = () => it.evaluate((el) => el.style.transform);
    const before = await where(), box = await it.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y }; });
    await page.mouse.move(box.x - 60, box.y);
    await page.mouse.move(box.x, box.y, { steps: 5 });
    await page.waitForTimeout(800);
    expect(await where()).toBe(before);
    expect(await it.getAttribute('data-state')).toBe('rest');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});

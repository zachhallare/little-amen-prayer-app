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
});

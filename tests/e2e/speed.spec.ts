import { expect, test } from '@playwright/test';
import { toDay } from '../../src/lib/dates';
import { sample } from '../samples';
import { open } from './fill';

// Recording, a stopped clock and the download for offline use would be measured too, so this file uses none of them.
// Other tests would be as well: with three more browsers on the same four cores, one month took 20 times as long. So this
// one runs on its own, with `npm run test:speed`.
test.use({ trace: 'off', serviceWorkers: 'block' });

test('ten years of pages open fast', { tag: '@alone' }, async ({ page, browserName }) => {
  await open(page, sample('ten-years', toDay(new Date())), null);
  // A phone is slower than this computer.
  if (browserName === 'chromium') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const press = (button: string) => page.evaluate((label) => new Promise<number>((done) => {
    const name = () => document.querySelector('.month h1')?.textContent, was = name(), at = performance.now();
    [...document.querySelectorAll('button')].find((b) => b.textContent!.startsWith(label) || b.getAttribute('aria-label') === label)!.click();
    const look = () => { if (name() && name() !== was) requestAnimationFrame(() => done(performance.now() - at)); else requestAnimationFrame(look); };
    look();
  }), button);
  const opened = await press('See all of'), turned = await press('Earlier month');
  console.log(`${browserName}, 3,650 pages: month opened in ${Math.round(opened)} ms, next month in ${Math.round(turned)} ms`);
  expect(opened).toBeLessThan(500);
  expect(turned).toBeLessThan(300);
  await page.getByLabel('Year').selectOption('2020');
  await expect(page.locator('.month h1')).toHaveText(/2020$/);
  await expect(page.locator('.month li button .flower')).toHaveCount(await page.locator('.month li').count());
});

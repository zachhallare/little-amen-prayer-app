import { expect, test, type Page } from '@playwright/test';
import { toDay } from '../../src/lib/dates';
import { sample } from '../samples';
import { open } from './fill';

// Recording, a stopped clock and the download for offline use would be measured too, so this file uses none of them.
// Other tests would be as well: with three more browsers on the same four cores, one month took 20 times as long. So this
// one runs on its own, with `npm run test:speed`.
test.use({ trace: 'off', serviceWorkers: 'block' });

interface Timing { placed: number; drawn: number; busy: number; at: number }

/** Presses a button and times the month: until it is in the page, and until it is drawn. `busy` is the longest time the page could not answer. */
const press = (page: Page, button: string) => page.evaluate((label) => new Promise<Timing>((done) => {
  const name = () => document.querySelector('.month h1')?.textContent, was = name(), at = performance.now();
  let last = at, busy = 0, placed = 0;
  const beat = () => { const now = performance.now(); busy = Math.max(busy, now - last); last = now; }, beats = setInterval(beat, 5);
  [...document.querySelectorAll('button')].find((b) => b.textContent!.startsWith(label) || b.getAttribute('aria-label') === label)!.click();
  const look = () => {
    if (!name() || name() === was) return requestAnimationFrame(look);
    placed = performance.now() - at;
    return requestAnimationFrame(() => { beat(); clearInterval(beats); done({ placed, drawn: performance.now() - at, busy, at }); });
  };
  look();
}), button);

/** How long after loading the opening page is really drawn. Until then the browser gives no new picture, and a button pressed any sooner would wait for that one too. */
const ready = (page: Page) => page.evaluate(() => new Promise<number>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now()))); }));

/** GitHub shows these lines on the run's own page, where no sign-in is needed to read them. */
const say = (line: string) => console.log(`${process.env['CI'] ? '::notice title=Speed::' : ''}${line}`);
const told = (t: Timing) => `${Math.round(t.drawn)} ms (in the page after ${Math.round(t.placed)}, longest pause ${Math.round(t.busy)}, pressed ${Math.round(t.at)} after loading)`;

test('ten years of pages open fast', { tag: '@alone' }, async ({ page, browser, browserName }, { project }) => {
  const pages = sample('ten-years', toDay(new Date()));
  const look = async (on: Page, visit: string, rest = 0) => {
    await open(on, pages, null);
    // A phone is slower than this computer.
    if (browserName === 'chromium') await (await on.context().newCDPSession(on)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    if (rest) await on.waitForTimeout(rest);
    const drawn = await ready(on);
    const opened = await press(on, 'See all of'), turned = await press(on, 'Earlier month');
    say(`${browserName}, 3,650 pages, ${visit}: opening page drawn ${Math.round(drawn)} ms after loading, month opened in ${told(opened)}, next month in ${told(turned)}`);
    return { drawn, opened: opened.drawn, turned: turned.drawn };
  };
  const first = await look(page, 'first visit');
  // The same again in a browser that has drawn it before, and once the page has come to rest, to tell a slow month from a slow start.
  for (const [visit, rest] of [['second visit', 0], ['third visit, after a rest', 2500]] as const) {
    const context = await browser.newContext({ ...project.use, serviceWorkers: 'block' });
    await look(await context.newPage(), visit, rest);
    await context.close();
  }
  expect.soft(first.drawn).toBeLessThan(2000);
  expect.soft(first.opened).toBeLessThan(500);
  expect.soft(first.turned).toBeLessThan(300);
  await page.getByLabel('Year').selectOption('2020');
  await expect(page.locator('.month h1')).toHaveText(/2020$/);
  await expect(page.locator('.month li button .flower')).toHaveCount(await page.locator('.month li').count());
});

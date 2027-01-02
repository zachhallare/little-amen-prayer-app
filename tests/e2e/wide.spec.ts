import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { sample } from '../samples';
import { open } from './fill';

// A failed test keeps its pictures, but no copy of the page at every step. In Safari's engine such a copy takes up to 100 ms,
// and a mouse that waits that long before it lets go is holding the garden, not flicking it.
test.use({ trace: { mode: 'retain-on-failure', snapshots: false } });

/** Where each plant stands on the screen, how far it leans, and whether it is drawn. */
interface Look { at: Record<string, number>; lean: number[]; seen: string[]; moving: boolean; w: number }
const look = (page: Page, where = '.hero') => page.locator(`${where} .meadow`).evaluate((garden): Look => {
  const days = [...garden.querySelectorAll<SVGSVGElement>('.day')], seen = days.filter((el) => el.style.visibility !== 'hidden');
  return { at: Object.fromEntries(seen.map((el) => [el.dataset['day']!.slice(8), parseFloat(el.style.translate)])), lean: seen.map((el) => parseFloat(el.style.rotate || '0')),
    seen: seen.map((el) => el.dataset['day']!.slice(8)).sort(), moving: garden.hasAttribute('data-moving'), w: garden.clientWidth };
});
/** January with a page on each day up to the day before this one. */
const january = (page: Page, day: number) => open(page, sample('full', `2027-01-${String(day).padStart(2, '0')}`).slice(0, day - 1), `2027-01-${String(day).padStart(2, '0')}`);
/** The garden and its flowers are still. */
const settled = (page: Page, where = '.hero') => expect.poll(async () => { const g = await look(page, where); return !g.moving && g.lean.every((a) => a === 0); }, { timeout: 15_000 }).toBe(true);
/** The glide is over as well: the newest flower is at the right. */
async function glided(page: Page, newest = '31', where = '.hero') {
  await expect.poll(async () => { const { at, w } = await look(page, where); return Math.abs((at[newest] ?? w * 9) - w + 35); }, { timeout: 15_000 }).toBeLessThan(25);
  await settled(page, where);
}
/** Safari's engine has no graphics chip to draw with here, so every frame takes it about 80 ms, whatever moves. */
const SLOW = 2;
const middle = async (page: Page, where = '.hero') => { const b = (await page.locator(`${where} .meadow`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height * 0.7 }; };
/** The next frame has been drawn. */
const drawn = (page: Page) => page.evaluate(() => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); }));
/** With `held`, the mouse rests before it lets go, so the garden does not slide on, however fast the computer is. */
async function throwIt(page: Page, by: number, where = '.hero', held = 0) {
  const { x, y } = await middle(page, where);
  await page.mouse.move(x - by / 2, y);
  await page.mouse.down();
  await page.mouse.move(x + by / 2, y, { steps: 6 });
  await page.waitForTimeout(held);
  await page.mouse.up();
}
/** A real finger on the garden. Only Chrome has one here. */
async function swipe(cdp: CDPSession, page: Page, dx: number, dy: number) {
  const { x, y } = await middle(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }] }); await drawn(page); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
/** A flick, and the garden slides on. On a busy computer the mouse can arrive too slowly to count as one, and then it is thrown again. */
const flick = (page: Page, by: number) => expect(async () => { await throwIt(page, by); expect((await look(page)).moving).toBe(true); }).toPass({ timeout: 15_000 });

test('up to 11 flowers stand still, side by side', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 11);
  const before = await look(page);
  expect(before.seen).toHaveLength(11);
  expect(Object.values(before.at).every((x) => x > 0 && x < before.w)).toBe(true);
  await expect(page.locator('.hero .meadow')).not.toHaveAttribute('data-wide');
  await throwIt(page, 120);
  expect((await look(page)).at).toEqual(before.at);
});

test('31 flowers glide once to the newest, softly, and then rest', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Watches from the very first frame.
  await page.addInitScript(() => {
    const trail: [number, number, number][] = [];
    Object.assign(window, { trail });
    const see = () => {
      const garden = document.querySelector<HTMLElement>('.hero .meadow[data-wide]'), plants = ['01', '11', '21', '31'].map((d) => garden?.querySelector<SVGSVGElement>(`.day[data-day$="-${d}"]`));
      // Several plants, because each is moved only while it is in sight. The 1st comes in again at the other side.
      const at = plants.map((el) => (el && el.style.visibility !== 'hidden' ? Number(el.dataset['x']) - parseFloat(el.style.translate) : NaN)).find((v) => v > -1);
      const lean = Math.max(0, ...[...(garden?.querySelectorAll<SVGSVGElement>('.day') ?? [])].map((el) => Math.abs(parseFloat(el.style.rotate || '0'))));
      if (garden) trail.push([performance.now(), at ?? NaN, lean]);
      requestAnimationFrame(see);
    };
    requestAnimationFrame(see);
  });
  await january(page, 31);
  await expect(page.locator('.hero .meadow')).toHaveAttribute('data-moving');
  const begun = Date.now();
  await expect(page.locator('.hero .meadow')).not.toHaveAttribute('data-moving', '', { timeout: 10_000 });
  const took = Date.now() - begun, end = await look(page);
  expect(took).toBeGreaterThan(2200);
  expect(took).toBeLessThan(browserName === 'webkit' ? 3800 * SLOW : 3800);
  // The newest stands at the right, and the 1st is out of sight.
  expect(end.at['31']).toBeGreaterThan(end.w - 60);
  expect(end.at['31']).toBeLessThan(end.w - 10);
  expect(end.at['01'] ?? Infinity).toBeGreaterThan(end.w + 25);
  const trail = (await page.evaluate(() => (window as unknown as { trail: [number, number, number][] }).trail)).filter(([, x]) => !Number.isNaN(x));
  expect(trail[0]![1]).toBeCloseTo(0, 0); // It starts at the 1st.
  const back = trail.slice(1).filter(([, x], i) => x < trail[i]![1] - 0.5).length;
  expect(back, 'it never turns around').toBe(0);
  const lean = Math.max(...trail.map(([, , a]) => a));
  expect(lean).toBeGreaterThan(3);
  expect(lean).toBeLessThanOrEqual(11);
  await settled(page);
  const rest = await look(page);
  await page.waitForTimeout(1500);
  expect((await look(page)).at).toEqual(rest.at);
  // Coming back to the page does not start it again.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: "Open today's page" }).click();
  await page.waitForTimeout(900);
  expect((await look(page)).at).toEqual(rest.at);
});

test('the garden follows the hand exactly, both ways, and goes around', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  await glided(page);
  const { x, y } = await middle(page), rest = await look(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const by of [40, 90, 150, 60, -30, -120]) {
    await page.mouse.move(x + by, y, { steps: 3 });
    await expect(async () => {
      const now = await look(page);
      for (const day of now.seen.filter((d) => d in rest.at)) expect(now.at[day]! - rest.at[day]!, `day ${day} at ${by}`).toBeCloseTo(by, 0);
    }).toPass({ timeout: 2000 });
  }
  await page.waitForTimeout(150); // Held still, so it does not slide on.
  const held = await look(page);
  await page.mouse.up();
  await drawn(page);
  expect((await look(page)).at).toEqual(held.at);
  // After the newest flower comes the 1st.
  const pull = async (by: number) => { await page.mouse.move(x - by / 2, y); await page.mouse.down(); await page.mouse.move(x + by / 2, y, { steps: 8 }); await page.waitForTimeout(120); await page.mouse.up(); await drawn(page); };
  await pull(-160);
  const around = await look(page);
  expect(around.seen).toEqual(expect.arrayContaining(['31', '01']));
  expect(around.at['01']).toBeGreaterThan(around.at['31']! + 60);
  // Once around the other way, it is where it was.
  for (let i = 0; i < 12; i++) await pull(300);
  expect((await look(page)).seen.length).toBeGreaterThan(4);
  await expect(page.locator('.hero .meadow .day')).toHaveCount(31); // Each flower is drawn once.
});

test('it slides on after a flick, and stops at once when held', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  await glided(page);
  await flick(page, 200);
  const day = (await look(page)).seen[1]!, place = async () => (await look(page)).at[day];
  const released = (await place()) ?? 0;
  await expect.poll(async () => (await place()) ?? Infinity).toBeGreaterThan(released + 5);
  await expect(page.locator('.hero .meadow')).not.toHaveAttribute('data-moving', '', { timeout: 10_000 });
  await flick(page, -200);
  await page.mouse.down();
  await expect(page.locator('.hero .meadow')).not.toHaveAttribute('data-moving', '', { timeout: 1000 });
  const held = (await look(page)).at;
  await page.waitForTimeout(300);
  expect((await look(page)).at).toEqual(held);
  await page.mouse.up();
});

test('the flowers lean the way it is dragged, each a little differently, and settle in about a second', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  await glided(page);
  const { x, y } = await middle(page);
  for (const way of [1, -1]) {
    let held = 0;
    // On a busy computer the mouse moves slowly and they hardly lean, so it is dragged again then.
    await expect(async () => {
      await page.mouse.up();
      await page.mouse.move(x - way * 150, y);
      await settled(page); // On its way there the mouse brushes the flowers.
      await page.mouse.down();
      for (let i = 1; i <= 8; i++) { await page.mouse.move(x - way * 150 + (way * 300 * i) / 8, y); await drawn(page); }
      const { lean } = await look(page);
      held = Date.now();
      expect(Math.max(...lean.map((a) => a * way))).toBeGreaterThan(1);
      expect(lean.filter((a) => a * way < 0)).toEqual([]);
      expect(new Set(lean.filter(Boolean)).size).toBeGreaterThan(6);
      expect(Math.max(...lean.map(Math.abs))).toBeLessThan(11); // The limit, where they would all look the same.
    }).toPass({ timeout: 40_000 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await settled(page);
    expect(Date.now() - held).toBeLessThan(2500 * (browserName === 'webkit' ? SLOW : 1));
  }
});

test('the words stay still, and every flower stays below them while the garden moves', async ({ page }) => {
  for (const width of [320, 360, 390, 1280]) {
    await page.setViewportSize({ width, height: width < 400 ? 740 : 800 });
    await january(page, 31);
    await expect(page.locator('.hero .meadow')).toHaveAttribute('data-moving');
    const worst = await page.evaluate(() => new Promise<{ gap: number; slip: number }>((done) => {
      const range = document.createRange(), hero = document.querySelector('.hero')!, lines = [...hero.querySelectorAll('h1, p')];
      const words = () => lines.flatMap((p) => { range.selectNodeContents(p); return [...range.getClientRects()]; });
      const before = words(), garden = hero.querySelector('.meadow')!;
      let gap = Infinity, slip = 0;
      const see = () => {
        const now = words(), end = Math.max(...now.map((w) => w.bottom));
        slip = Math.max(slip, ...now.map((w, i) => Math.hypot(w.left - before[i]!.left, w.top - before[i]!.top)));
        // The petals end a little beyond the size of the flower. A leaning flower is only lower.
        for (const el of garden.querySelectorAll<SVGSVGElement>('.day')) if (el.dataset['perch']) gap = Math.min(gap, garden.getBoundingClientRect().top + Number(el.dataset['sway']!.split(' ')[3]) - Number(el.dataset['perch']) * 1.1 - end);
        if (garden.hasAttribute('data-moving')) requestAnimationFrame(see); else done({ gap, slip });
      };
      see();
    }));
    expect(worst.gap, `${width}px`).toBeGreaterThan(0);
    expect(worst.slip, `${width}px`).toBe(0);
  }
});

test('only the flowers in sight are drawn', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  await glided(page);
  const { seen } = await look(page);
  expect(seen.length).toBeGreaterThan(9);
  expect(seen.length).toBeLessThan(16);
});

test('a finger can still scroll the page from the garden, and drag the garden sideways', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  await glided(page);
  expect(await page.locator('.hero .meadow').evaluate((el) => getComputedStyle(el).touchAction)).toBe('pan-y');
  test.skip(browserName === 'webkit', 'Playwright has no real finger in this engine.');
  const cdp = await page.context().newCDPSession(page), before = await look(page);
  await swipe(cdp, page, 0, -240);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(150);
  expect((await look(page)).at).toEqual(before.at);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await swipe(cdp, page, 150, 8);
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
  await settled(page);
  const after = await look(page), day = before.seen.find((d) => d in after.at)!;
  expect(after.at[day]! - before.at[day]!).toBeGreaterThan(100);
});

test('scrolling the page with a finger on the garden does not end its glide halfway', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright has no real finger in this engine.');
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  await expect(page.locator('.hero .meadow')).toHaveAttribute('data-moving');
  await page.waitForTimeout(700);
  await swipe(await page.context().newCDPSession(page), page, 0, -120);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
  await glided(page);
});

test('after Amen the newest flower is in sight, and the card glides when it is first seen', async ({ page }) => {
  // A Saturday, because Sunday shows the week first.
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 30);
  await page.getByRole('radio', { name: 'Grateful' }).check();
  await page.locator('#line').fill('A walk after dinner.');
  await page.getByRole('button', { name: 'Pray' }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Amen' }).click();
  await expect(page.locator('.scene .meadow .day')).toHaveCount(30);
  const scene = await look(page, '.scene');
  expect(scene.moving).toBe(false);
  expect(scene.at['30']).toBeGreaterThan(scene.w - 60);
  expect(scene.at['30']).toBeLessThan(scene.w - 10);
  // The water falls from the first flower in sight to the last.
  const drops = await page.locator('.scene .drop').evaluateAll((all) => all.map((el) => Number(el.parentElement!.getAttribute('transform')!.match(/-?[\d.]+/)![0])));
  expect(Math.min(...drops)).toBeLessThan(60);
  expect(Math.max(...drops)).toBeGreaterThan(scene.at['30']! - 30);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('.plot .meadow')).toHaveAttribute('data-wide');
  expect((await look(page, '.plot')).seen).toContain('01');
  await page.locator('.plot').scrollIntoViewIfNeeded();
  await expect(page.locator('.plot .meadow')).toHaveAttribute('data-moving');
  await glided(page, '30', '.plot');
  const card = await look(page, '.plot');
  expect(card.at['30']).toBeGreaterThan(card.w - 60);
  await throwIt(page, 100, '.plot', 150);
  await settled(page, '.plot');
  expect((await look(page, '.plot')).at['30'] ?? Infinity).toBeGreaterThan(card.at['30']!);
});

test('butterflies fly off when the garden starts to move', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await january(page, 31);
  const it = page.locator('.hero .butterfly[data-state="rest"]').first();
  await expect(it).toBeAttached({ timeout: 30_000 });
  await throwIt(page, 60);
  await expect(page.locator('.hero .butterfly[data-state="rest"]')).toHaveCount(0);
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the garden is at the newest flower at once, and only a hand moves it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await january(page, 31);
    const rest = await look(page);
    expect(rest.at['31']).toBeGreaterThan(rest.w - 60);
    await page.waitForTimeout(800);
    expect((await look(page)).at).toEqual(rest.at);
    const { x, y } = await middle(page);
    await page.mouse.move(x - 75, y);
    await page.mouse.down();
    await page.mouse.move(x + 75, y, { steps: 6 });
    expect((await look(page)).lean.every((a) => a === 0)).toBe(true);
    await page.mouse.up();
    const after = await look(page), day = rest.seen.find((d) => d in after.at)!;
    expect(after.moving).toBe(false);
    expect(after.at[day]! - rest.at[day]!).toBeCloseTo(150, 0);
    await page.waitForTimeout(300);
    expect((await look(page)).at).toEqual(after.at);
  });
});

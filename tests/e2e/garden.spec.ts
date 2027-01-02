import { expect, test, type Page } from '@playwright/test';
import { sample } from '../samples';
import { open } from './fill';

const line = (page: Page) => page.locator('.hero .rubric'), card = (page: Page) => page.locator('.plot figcaption');
const flowers = (page: Page, where = '.hero') => page.locator(`${where} .meadow .bloom[data-on="true"]`);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const RAIN = 'It rained while you were away. Rain helps a garden grow.';
/** Pages on these days of December, seen on Thursday the 31st unless the test says otherwise. */
const december = (...days: number[]) => days.map((d, n) => ({ ...sample('one', `2026-12-${String(d).padStart(2, '0')}`)[0]!, feeling_id: (['joyful', 'sad', 'tired'] as const)[n % 3]!, line_text: `Line ${d}` }));
async function pray(page: Page) {
  await page.getByRole('radio', { name: 'Grateful' }).check();
  await page.locator('#line').fill('A walk after dinner.');
  await button(page, 'Pray').click();
  for (let i = 0; i < 5; i++) await button(page, 'Next').click();
  await button(page, 'Amen').click();
}

test.describe('the month', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('missed days take no flower away, and the line counts the row only from two', async ({ page }) => {
    await open(page, december(3, 9, 10, 11, 20, 28));
    await expect(line(page)).toHaveText(`6 flowers this December. ${RAIN}`);
    await expect(flowers(page)).toHaveCount(6);
    await expect(button(page, 'Fill in yesterday')).toHaveCount(0); // The day before was missed as well.
    await pray(page);
    await expect(page.getByRole('status')).toHaveText('A marigold joined your garden. 7 flowers this December.');
    await button(page, "See today's page").click();
    await expect(card(page)).toHaveText('7 flowers this December.');
    await expect(flowers(page, '.plot')).toHaveCount(7);
    await button(page, /, Tired$/).click();
    await expect(page.locator('.kept')).toHaveText('Line 28');
  });

  test('yesterday can still be filled in, and then it was not missed', async ({ page }) => {
    await open(page, december(27, 28, 29));
    await expect(line(page)).toHaveText(`3 flowers this December. ${RAIN}`);
    await button(page, 'Fill in yesterday').click();
    await pray(page);
    await expect(page.getByRole('status')).toHaveText('A marigold joined your garden. 4 flowers this December. 4 days in a row.');
    await button(page, "See today's page").click();
    await button(page, "Open today's page").click();
    await expect(line(page)).toHaveText('4 flowers this December. 4 days in a row.');
    await expect(button(page, 'Fill in yesterday')).toHaveCount(0);
  });

  test('the 1st starts a fresh garden, and the older month stays in the month view', async ({ page }) => {
    await open(page, sample('full', '2027-01-01'), '2027-01-01');
    await expect(line(page)).toHaveText('A fresh garden for January. 62 days in a row.');
    await expect(flowers(page)).toHaveCount(0);
    await button(page, 'See all of January').click();
    await button(page, 'Earlier month').click();
    await expect(page.locator('.month button[aria-label^="December"], .month button[aria-label*=", December"]')).toHaveCount(31);
  });

  test('on the 1st, yesterday still grows in the garden of its own month', async ({ page }) => {
    await open(page, december(29, 30), '2027-01-01');
    await expect(line(page)).toHaveText(`A fresh garden for January. ${RAIN}`);
    await button(page, 'Fill in yesterday').click();
    await expect(line(page)).toHaveText(`2 flowers in December. ${RAIN}`);
    await pray(page);
    await expect(page.getByRole('status')).toHaveText('A marigold joined your garden. 3 flowers in December. 3 days in a row.');
    await expect(flowers(page, '.scene')).toHaveCount(3);
    await button(page, "See today's page").click();
    await button(page, "Open today's page").click();
    await expect(line(page)).toHaveText('A fresh garden for January. 3 days in a row.');
    await pray(page);
    await expect(page.getByRole('status')).toHaveText('A marigold joined your garden. 1 flower this January. 4 days in a row.');
  });

  test('the very first page begins the garden', async ({ page }) => {
    await open(page, []);
    await expect(line(page)).toHaveCount(0);
    await pray(page);
    await expect(page.getByRole('status')).toHaveText('Your garden has begun.');
    await button(page, "See today's page").click();
    await expect(card(page)).toHaveText('1 flower this December.');
  });

  for (const [width, height, size] of [[320, 568, '100%'], [360, 740, '100%'], [390, 844, '200%'], [1280, 800, '100%']] as const) {
    test(`31 flowers cover no words at ${width}px, text at ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, sample('full', '2027-01-31'), '2027-01-31');
      await page.evaluate((v) => { document.documentElement.style.fontSize = v; }, size);
      /** Waits for the garden to settle, then counts the flowers that touch a word or leave their garden. */
      const wrong = async (home: string) => {
        await page.waitForTimeout(300);
        return page.locator(home).evaluate((el) => {
          const range = document.createRange(), at = el.getBoundingClientRect();
          const words = [...el.querySelectorAll('h1, p')].flatMap((p) => { range.selectNodeContents(p); return [...range.getClientRects()]; });
          const end = Math.max(...words.map((w) => w.bottom));
          // Along the drawn outline, because the box around a turned flower is larger than the flower.
          const outline = (bloom: Element) => [...bloom.querySelectorAll('path')].flatMap((p) => {
            const m = p.getScreenCTM()!, points: DOMPoint[] = [];
            let pen = [0, 0];
            for (const [, kind, list] of p.getAttribute('d')!.matchAll(/([MLQC])([^A-Z]*)/g)) {
              const v = list!.match(/-?[\d.]+/g)!.map(Number), ends = [...(kind === 'M' ? [] : [pen]), ...Array.from({ length: v.length / 2 }, (_, i) => v.slice(i * 2, i * 2 + 2))];
              for (const t of [0.25, 0.5, 0.75, 1]) {
                let now = ends; // Each round leaves one point fewer, until the one on the curve is left.
                while (now.length > 1) now = now.slice(1).map((q, i) => [0, 1].map((k) => now[i]![k]! + (q[k]! - now[i]![k]!) * t));
                points.push(new DOMPoint(now[0]![0], now[0]![1]).matrixTransform(m));
              }
              pen = ends.at(-1)!;
            }
            return points;
          });
          // The garden can be dragged, so every flower may pass under every word. All of them stay below the last line.
          return [...el.querySelectorAll('.meadow .bloom')].map(outline).filter((points) => points.some((p) => p.y < Math.max(at.top, end) || p.y > at.bottom)).length;
        });
      };
      await expect(line(page)).toHaveText('30 flowers this January. 62 days in a row.');
      await expect(flowers(page)).toHaveCount(30);
      expect(await wrong('.hero')).toBe(0);
      await pray(page);
      await expect(flowers(page, '.scene')).toHaveCount(31);
      expect(await wrong('.scene')).toBe(0);
      await button(page, 'See your week').click();
      await button(page, "See today's page").or(button(page, "Open today's page")).first().click();
      await expect(flowers(page, '.plot')).toHaveCount(31);
      expect(await wrong('.plot > div')).toBe(0);
    });
  }
});

test('in the breeze on arrival every plant stays fixed at its root', async ({ page }) => {
  await open(page, december(20, 21, 22, 23, 24, 25, 26, 27, 28, 29));
  const most = await page.evaluate(() => new Promise<{ angle: number; slip: number }>((done) => {
    let angle = 0, slip = 0;
    const end = performance.now() + 4000;
    const look = () => {
      for (const el of document.querySelectorAll<SVGSVGElement>('.hero .day')) {
        const turned = parseFloat(el.style.rotate || '0');
        if (!turned) continue;
        const [x, y] = el.querySelector('.stem')!.getAttribute('d')!.slice(1).split('C')[0]!.split(' ').map(Number) as [number, number], [ox, oy] = getComputedStyle(el).transformOrigin.split(' ').map(parseFloat) as [number, number], box = el.viewBox.baseVal;
        angle = Math.max(angle, Math.abs(turned));
        slip = Math.max(slip, Math.hypot(x - box.x - ox, y - box.y - oy));
      }
      if (performance.now() < end) requestAnimationFrame(look); else done({ angle, slip });
    };
    look();
  }));
  expect(most.angle).toBeGreaterThan(1);
  expect(most.slip).toBeLessThan(0.5);
});

test('butterflies come to the garden, and the page still answers underneath', async ({ page }) => {
  await open(page, december(28, 29, 30));
  await expect(page.locator('.butterfly[data-state="rest"]').first()).toBeAttached({ timeout: 25_000 });
  await page.getByRole('radio', { name: 'Joyful' }).check();
});

test('the garden is there with no connection', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Its engine cannot load a page again while offline here.');
  await open(page, sample('full', '2026-12-31'));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await page.reload();
  await expect(line(page)).toHaveText('30 flowers this December. 62 days in a row.');
  await expect(flowers(page)).toHaveCount(30);
  await expect(page.locator('.hero .meadow')).toHaveAttribute('data-wide');
  await pray(page);
  await button(page, 'Skip').click();
  await expect(card(page)).toHaveText('31 flowers this December. 63 days in a row.');
});

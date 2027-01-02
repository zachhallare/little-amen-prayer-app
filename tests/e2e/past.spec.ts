import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Entry } from '../../src/lib/db';
import { HARD_LINES } from '../samples';
import { open } from './fill';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const TODAY = '2026-12-30';
const on = (day: string, line: string): Entry => ({ id: `p-${day}`, entry_date: day, feeling_id: 'sad', prayer_id: null, line_text: line, status: 'saved', prayed: true, created_at: 1, updated_at: 1 });
const past = (page: Page) => page.locator('.past');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

test('after Amen, today\'s page shows a line from a week ago', async ({ page }) => {
  await open(page, [on('2026-12-23', 'Wrapped the last gift.')], TODAY);
  await expect(past(page)).toHaveCount(0); // Nothing to distract while writing.
  await page.getByRole('radio', { name: 'Grateful' }).check();
  await page.locator('#line').fill('Today');
  await button(page, 'Pray').click();
  await button(page, 'Next').click();
  for (const n of [1, 2, 3]) { await button(page, 'Next').click(); await expect(page.getByText(`${n} of 3`)).toBeVisible(); }
  await button(page, 'Next').click();
  await button(page, 'Amen').click();
  await button(page, "See today's page").click();
  await expect(past(page)).toContainText('A week ago today');
  await expect(past(page)).toContainText('Wrapped the last gift.');
});

test('last year comes before a month ago, which comes before a week ago', async ({ page }) => {
  await open(page, [on(TODAY, 'Today'), on('2025-12-30', 'Last year'), on('2026-11-30', 'Last month'), on('2026-12-23', 'Last week')], TODAY);
  for (const [when, line] of [['This day last year', 'Last year'], ['A month ago today', 'Last month'], ['A week ago today', 'Last week']] as const) {
    await expect(past(page)).toHaveCount(1);
    await expect(past(page)).toContainText(when);
    await expect(past(page).locator('strong')).toHaveText(line);
    await past(page).getByRole('button').click();
    await expect(page.locator('.kept')).toHaveText(line);
    await expect(past(page)).toHaveCount(0); // Only today looks back.
    await button(page, 'Delete').click(); // A deleted line is never shown again.
    await button(page, "Open today's page").click();
  }
  await expect(page.locator('.kept')).toHaveText('Today');
  await expect(past(page)).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) for (const n of [0, 1, 3, 7]) {
  test(`shows any line without scrolling sideways, ${scheme}, line ${n}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, [on(TODAY, 'Today'), on('2026-12-23', HARD_LINES[n]!)], TODAY);
    await expect(past(page).locator('strong')).toHaveText(HARD_LINES[n]!);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    for (const size of [100, 200]) {
      await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size);
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 740 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px, ${size}% text`).toBeLessThanOrEqual(width);
      }
    }
  });
}

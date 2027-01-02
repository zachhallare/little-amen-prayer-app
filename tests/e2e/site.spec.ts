import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CONTACT } from '../../server/feedback';
import { FAQ } from '../../src/lib/faq';
import { PAGES, SITE } from '../../src/lib/site';

// Recording every drawn flower would take longer than the tests themselves.
test.use({ trace: 'off', serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const INNER = Object.values(PAGES).map((p) => p.href), ALL = ['/', ...INNER];
const phone = (page: Page) => page.setViewportSize({ width: 390, height: 844 });
const wide = (page: Page) => page.setViewportSize({ width: 1280, height: 800 });
const blocks = async (page: Page) => (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));

test('every page has its own title, description and address for search engines', async ({ page }) => {
  const titles = new Set<string>(), words = new Set<string>();
  for (const path of ALL) {
    expect((await page.goto(path))!.status(), path).toBe(200);
    titles.add(await page.title());
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description!.length, path).toBeLessThanOrEqual(160);
    words.add(description!);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', SITE + path);
    await expect(page.locator('h1')).toHaveCount(1);
  }
  expect([titles.size, words.size]).toEqual([ALL.length, ALL.length]);
});

test('the sitemap lists every public page and nothing private', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(ALL.map((p) => SITE + p).sort());
  expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
});

test('no page gives away the email address', async ({ request }) => {
  for (const path of [...ALL, '/thank-you/', '/nowhere']) {
    const html = await (await request.get(path)).text();
    expect(html, path).not.toContain(CONTACT);
    expect(html, path).not.toContain('mailto:');
  }
});

test('every link leads somewhere, also inside a page', async ({ page, request }) => {
  test.slow();
  const seen = new Map<string, string>();
  for (const path of [...ALL, '/nowhere']) {
    await page.goto(path);
    for (const href of await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) {
      if (href.startsWith('#')) expect(await page.locator(`[id="${href.slice(1)}"]`).count(), `${path}${href}`).toBe(1);
      else if (href.startsWith('/')) seen.set(href, path);
      else expect(href, path).toMatch(/^https:\/\//);
    }
  }
  for (const [href, from] of seen) expect((await request.get(href)).status(), `${href} on ${from}`).toBe(200);
});

test('breadcrumbs are on the page and match what search engines get', async ({ page }) => {
  for (const [path, label] of Object.values(PAGES).map((p) => [p.href, p.label] as const)) {
    await page.goto(path);
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumbs' });
    await expect(crumbs.getByRole('listitem')).toHaveText(['Home', label]);
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText(label);
    const list = (await blocks(page)).find((b) => b['@type'] === 'BreadcrumbList');
    expect(list.itemListElement.map((i: { name: string; item: string }) => [i.name, i.item])).toEqual([['Home', `${SITE}/`], [label, SITE + path]]);
  }
});

test('the questions open one by one, and search engines get the same words', async ({ page }) => {
  await page.goto('/faq/');
  const all = FAQ.flatMap((t) => t.questions), first = all[0]!;
  await expect(page.getByText(first.a[0]!)).toBeHidden();
  await page.getByText(first.q, { exact: true }).click();
  await expect(page.getByText(first.a[0]!)).toBeVisible();
  const faq = (await blocks(page)).find((b) => b['@type'] === 'FAQPage');
  expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(all.map((q) => q.q));
  expect(await page.locator('main details p').allTextContents()).toEqual(faq.mainEntity.map((q: { acceptedAnswer: { text: string } }) => q.acceptedAnswer.text));
});

test('on a phone, one start button stays in reach and never covers the end of the page', async ({ page }) => {
  await phone(page);
  for (const path of [PAGES.how.href, PAGES.privacy.href, PAGES.prayers.href]) {
    await page.goto(path);
    const start = page.locator('.bar').getByRole('link', { name: "Start today's page" });
    await expect(start).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.top').getByRole('link', { name: "Start today's page" })).toBeHidden();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const [bar, foot] = await page.evaluate(() => ['.bar', 'body > footer'].map((s) => document.querySelector(s)!.getBoundingClientRect()));
    expect(bar!.bottom, path).toBeLessThanOrEqual(foot!.top + 1);
  }
});

test('the start button at the bottom steps aside for the one on the page', async ({ page }) => {
  await phone(page);
  await page.goto('/');
  await page.locator('[data-start]').scrollIntoViewIfNeeded();
  await expect(page.locator('.bar .button')).toBeHidden();
  await expect(page.locator('main').getByRole('link', { name: "Start today's page" })).toBeVisible();
});

test('on a laptop, the header stays with its links and start button', async ({ page }) => {
  await wide(page);
  await page.goto(PAGES.privacy.href);
  await page.evaluate(() => scrollTo(0, 1500));
  const top = page.locator('.top');
  await expect(top.getByRole('link', { name: "Start today's page" })).toBeInViewport({ ratio: 1 });
  await expect(top.getByRole('link', { name: 'The prayers' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.bar .button')).toBeHidden();
  await expect(page.locator('.bar').getByRole('link', { name: 'Contact' })).toBeInViewport({ ratio: 1 });
});

test('the menu opens, closes with Escape or a tap outside, and gives the focus back', async ({ page }) => {
  await phone(page);
  await page.goto(PAGES.about.href);
  const menu = page.locator('.menu summary'), link = page.locator('.menu').getByRole('link', { name: 'How it works' });
  await expect(link).toBeHidden();
  await menu.click();
  await expect(link).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(link).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await page.mouse.click(200, 650);
  await expect(link).toBeHidden();
  await menu.click();
  await link.click();
  await expect(page).toHaveURL(PAGES.how.href);
});

test('no contact button on the contact page, and no start button while someone needs help', async ({ page }) => {
  await page.goto(PAGES.contact.href);
  await expect(page.locator('.bar').getByRole('link', { name: 'Contact' })).toHaveCount(0);
  await page.goto(PAGES.talk.href);
  await expect(page.locator('.bar')).toHaveCount(0);
});

test('shows a whole prayer and every title for each feeling, and the prayer of every day', async ({ page }) => {
  await page.goto(PAGES.prayers.href);
  await expect(page.locator('main section[id] h2')).toHaveCount(10);
  await expect(page.locator('main .prayer')).toHaveCount(10);
  await expect(page.locator('main .titles li')).toHaveCount(900);
  await expect(page.getByText('900 prayers for nine feelings.')).toBeVisible();
  await expect(page.locator('#angry summary')).toHaveText('All 100 for Angry');
  await expect(page.locator('#angry h3')).toHaveText('Psalm 140 (141)');
  await expect(page.locator('#angry .titles li').filter({ hasText: /^The Our Father/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Our Father' }).click();
  await expect(page.locator('#every-day')).toBeInViewport();
  await expect(page.locator('#every-day .prayer')).toContainText('Our Father, who art in heaven');
});

test('plain writing: no em dashes, nothing left to fill in', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    // The prayers keep the words and signs of their books.
    const said = await page.evaluate(() => { document.querySelectorAll('.prayer, .titles').forEach((e) => e.remove()); return document.body.textContent!; });
    expect(said, path).not.toMatch(/—|–|lorem|todo|tbd|placeholder|undefined|\[object|coming soon/i);
  }
});

test('asks nobody else for anything, and sets no cookies', async ({ page, context }) => {
  const others: string[] = [], errors: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:')) others.push(r.url()); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  for (const path of ALL) await page.goto(path);
  expect([others, errors, await context.cookies()]).toEqual([[], [], []]);
});

test('the preview server never gives out a file from outside the site', async ({ request }) => {
  for (const path of ['/%2F.%2F..%2F.dev.vars.example', '/..%5C.dev.vars.example', '/%2e%2e%2fpackage.json']) expect((await request.get(path)).status(), path).toBe(404);
});

test('only the contact page may load the bot check', async ({ request }) => {
  for (const path of [...ALL, '/app/', '/thank-you/']) {
    const policy = (await request.get(path)).headers()['content-security-policy']!;
    expect(policy, path).toContain("default-src 'none'");
    expect(policy.includes('challenges.cloudflare.com'), path).toBe(path === PAGES.contact.href);
    expect(policy.includes('unsafe'), path).toBe(false);
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessible and never scrolls sideways, ${colorScheme}`, () => {
    test.use({ colorScheme });
    for (const path of [...ALL, '/thank-you/']) {
      test(path, async ({ page }) => {
        await page.goto(path);
        for (const width of [320, 360, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}px`).toBeLessThanOrEqual(0);
          if (width !== 390 && width !== 1280) continue;
          expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`), `at ${width}px`).toEqual([]);
        }
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        await page.setViewportSize({ width: 320, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'with large text').toBeLessThanOrEqual(0);
      });
    }
  });
}

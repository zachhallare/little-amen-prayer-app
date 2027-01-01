import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CONTACT } from '../../server/feedback';
import { open as openJournal } from './fill';

// Cloudflare's script is played by a few lines here, and its server and Resend by tests/fake-services.mjs.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
const SENT = `http://localhost:${Number(process.env['PORT'] ?? 4173) + 1000}/sent`;
type Check = 'good' | 'bad' | 'blocked' | 'box';
let visitor = 0;

async function open(page: Page, check: Check = 'good') {
  // Each test is a different visitor, or they would use up each other's attempts.
  const ip = `10.${test.info().parallelIndex}.${process.pid % 250}.${++visitor}`;
  await page.route('**/api/feedback', (route) => route.continue({ headers: { ...route.request().headers(), 'cf-connecting-ip': ip } }));
  await page.route('https://challenges.cloudflare.com/**', (route) => check === 'blocked' ? route.abort() : route.fulfill({ contentType: 'text/javascript', body: `
    window.turnstile = { made: 0, resets: 0, render(place, o) {
      this.made++; this.o = o;
      const pass = () => o.callback('${check === 'bad' ? 'bad' : 'good'}');
      if ('${check}' !== 'box') { setTimeout(pass, 50); return 'w'; }
      const box = document.createElement('button'); box.type = 'button'; box.textContent = 'I am a person'; box.onclick = pass; place.append(box);
      o['before-interactive-callback'](); return 'w';
    }, reset() { this.resets++; setTimeout(() => this.o.callback('${check === 'bad' ? 'bad' : 'good'}'), 50); } };` }));
  await page.goto('/contact/');
}
const message = (page: Page) => page.getByLabel('Your message'), email = (page: Page) => page.getByLabel('Your email address');
const send = (page: Page) => page.locator('.write button[type=submit]');
const alert = (page: Page) => page.locator('.write [role=alert]');
const mails = async (page: Page, about: string) => ((await (await page.request.get(SENT)).json()) as { text: string; reply_to?: string; to: string[] }[]).filter((m) => m.text.includes(about));

test('sends a message and says thank you', async ({ page }, { project }) => {
  await open(page);
  const about = `<b>Hello</b> from ${project.name} ${Date.now()}`;
  await message(page).fill(about);
  await email(page).fill('ana@amen.test');
  await send(page).click();
  await expect(page).toHaveURL('/thank-you/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thank you for writing');
  expect(await mails(page, about)).toMatchObject([{ to: [CONTACT], reply_to: 'ana@amen.test' }]);
  await page.goBack();
  await expect(message(page)).toHaveValue('');
  await expect(send(page)).toHaveText('Send');
});

test('works without an email address, and a double press sends it once', async ({ page }, { project }) => {
  await open(page);
  const about = `Twice from ${project.name} ${Date.now()}`;
  await message(page).fill(about);
  await send(page).dblclick();
  await expect(page).toHaveURL('/thank-you/');
  const got = await mails(page, about);
  expect(got).toHaveLength(1);
  expect(got[0]).not.toHaveProperty('reply_to');
});

test('asks Cloudflare for nothing until someone starts writing', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('cloudflare')) asked.push(r.url()); });
  await open(page);
  expect(asked).toEqual([]);
  await message(page).focus();
  await expect.poll(() => asked.length).toBe(1);
  await email(page).focus();
  await message(page).focus();
  expect(await page.evaluate(() => (window as unknown as { turnstile?: { made: number } }).turnstile?.made)).toBe(1);
  expect(asked).toHaveLength(1);
});

// Checking the address as the field is left would move the button away from under the press.
test('says what is wrong next to the field, and stops saying it once it is fixed', async ({ page }) => {
  await open(page);
  await send(page).click();
  await expect(page.locator('#message-wrong')).toHaveText('Write your message first.');
  await expect(message(page)).toBeFocused();
  await message(page).fill('a');
  await expect(page.locator('#message-wrong')).toBeHidden();
  await email(page).fill('ana@amen');
  await send(page).click();
  await expect(page.locator('#email-wrong')).toContainText('looks incomplete');
  await expect(email(page)).toBeFocused();
  await expect(email(page)).toHaveAttribute('aria-invalid', 'true');
  await email(page).fill('');
  await expect(page.locator('#email-wrong')).toBeHidden();
  await message(page).fill('a'.repeat(1900));
  await expect(page.locator('#room')).toHaveText('100 characters left');
  await message(page).fill('a'.repeat(2001));
  await expect(page.locator('#room')).toHaveText('1 character too many');
  await send(page).click();
  await expect(page.locator('#message-wrong')).toContainText('too long');
  await expect(page).toHaveURL('/contact/');
});

const fails: [string, Check, string, RegExp][] = [
  ['the email service is down', 'good', 'Resend is down', /went wrong on my side/],
  ['the bot check fails', 'bad', 'Beep', /did not pass/],
  ['the bot check is blocked', 'blocked', 'Hello', /did not finish/],
];
for (const [name, check, words, says] of fails) {
  test(`keeps the message and says so when ${name}`, async ({ page }) => {
    await open(page, check);
    await message(page).fill(words);
    await email(page).fill('ana@amen.test');
    await send(page).click();
    await expect(alert(page)).toHaveText(says);
    await expect(page.locator('.failed')).toContainText('Your message is still in the form.');
    await expect(message(page)).toHaveValue(words);
    await expect(email(page)).toHaveValue('ana@amen.test');
    await expect(send(page)).toHaveText('Send');
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('keeps the message when there is no connection, and sends it afterwards', async ({ page, context }) => {
  await open(page);
  await message(page).fill('From the train');
  await page.waitForFunction(() => 'turnstile' in window);
  await context.setOffline(true);
  await send(page).click();
  await expect(alert(page)).toContainText('offline');
  await expect(message(page)).toHaveValue('From the train');
  await context.setOffline(false);
  await send(page).click();
  await expect(page).toHaveURL('/thank-you/');
});

test('stops after five tries', async ({ page }) => {
  await open(page);
  await message(page).fill('Resend is down');
  for (let i = 0; i < 5; i++) {
    await send(page).click();
    await expect(alert(page)).toContainText('my side');
    await expect(send(page)).toHaveAttribute('aria-disabled', 'false');
  }
  await send(page).click();
  await expect(alert(page)).toContainText('Wait 15 minutes');
});

test('waits for the box to be ticked, then sends by itself', async ({ page }) => {
  await open(page, 'box');
  await message(page).fill('With a box');
  await send(page).click();
  await expect(page.locator('.write [role=status]')).toHaveText('Tick the box to send your message.');
  await page.getByRole('button', { name: 'I am a person' }).click();
  await expect(page).toHaveURL('/thank-you/');
});

test('people never meet the hidden trap', async ({ page }) => {
  await open(page);
  await email(page).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('[name=website]')).not.toBeFocused();
  await expect(page.getByRole('textbox')).toHaveCount(2);
  await expect(page.locator('[name=website]')).not.toBeInViewport();
});

test('on a phone, the start button never covers the form', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const start = page.locator('.bar .button');
  await expect(message(page)).toBeInViewport();
  await expect(start).toBeHidden();
  await send(page).scrollIntoViewIfNeeded();
  await expect(start).toBeHidden();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(start).toBeVisible();
});

test('without scripts the page says why there is no form', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/contact/');
  await expect(page.locator('.write')).toBeHidden();
  await expect(page.locator('main noscript p')).toBeVisible();
  await page.context().close();
});

test('the journal leads to the form', async ({ page }) => {
  await openJournal(page, []);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Send feedback' }).click();
  await expect(page).toHaveURL('/contact/');
});

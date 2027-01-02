import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
interface FakeDrive { file: string | null; writes: number; down: boolean }
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };

/** Google Drive's part of the conversation, kept in memory so two phones can share it. */
async function connect(context: BrowserContext, drive: FakeDrive) {
  await context.route('https://www.googleapis.com/**', async (route) => {
    const r = route.request(), url = new URL(r.url());
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (drive.down) return route.abort();
    expect(r.headers()['authorization']).toBe('Bearer pass');
    const json = (body: string) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body });
    if (r.method() === 'DELETE') { drive.file = null; return route.fulfill({ status: 204, headers: CORS }); }
    if (r.method() === 'POST') { drive.writes++; drive.file = r.postData()!.split('\r\n\r\n')[2]!.split('\r\n--')[0]!; return json('{"id":"one"}'); }
    if (r.method() === 'PATCH') { drive.writes++; drive.file = r.postData()!; return json('{"id":"one"}'); }
    if (url.searchParams.get('alt') === 'media') return json(drive.file!);
    return json(JSON.stringify({ files: drive.file === null ? [] : [{ id: 'one' }] }));
  });
}
async function open(page: Page) {
  await page.goto('/app/');
  const skip = page.getByRole('button', { name: 'Write in the browser anyway' });
  await expect(skip.or(page.locator('#line, .kept').first())).toBeVisible();
  if (await skip.isVisible()) await skip.click();
}
async function finish(page: Page, line: string) {
  await page.getByRole('radio', { name: 'Grateful' }).check();
  await page.locator('#line').fill(line);
  await page.getByRole('button', { name: 'Pray', exact: true }).click();
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  for (const n of [1, 2, 3]) { await expect(page.getByText(`${n} of 3`)).toBeVisible(); await page.getByRole('button', { name: 'Next', exact: true }).click(); }
  await page.getByRole('button', { name: 'Amen', exact: true }).click();
  await page.getByRole('button', { name: "See today's page" }).click();
}
const signIn = (page: Page) => page.getByRole('button', { name: 'Sign in with Google' }).click();

test('saves to Google Drive and brings the garden back on a new phone', async ({ browser }) => {
  test.slow(); // Two phones, one after the other.
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  const old = await browser.newContext(), fresh = await browser.newContext();
  await connect(old, drive); await connect(fresh, drive);
  const a = await old.newPage();
  await open(a);
  await finish(a, 'From the old phone');
  await signIn(a);
  await expect(a.getByText('Saved to your Google Drive.')).toBeVisible();
  expect(new URL(a.url()).search).toBe('');
  expect(drive.file).toContain('From the old phone');
  await a.reload();
  await expect(a.getByText('Saved to your Google Drive.')).toBeVisible();
  expect(drive.writes).toBe(1);

  const b = await fresh.newPage();
  await open(b);
  await b.locator('#line').fill('A draft on the new phone');
  await signIn(b);
  await expect(b.getByText('From the old phone')).toBeVisible();
  expect(await b.evaluate(() => document.cookie)).toBe('');
  await old.close(); await fresh.close();
});

test('saves a page finished while signed in, and one finished without a connection', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await signIn(page);
  await expect(page.getByText('No saved garden here yet')).toBeVisible();
  expect(drive.writes).toBe(0);
  drive.down = true;
  await finish(page, 'Written on a train');
  await expect(page.getByText('Not in your Google Drive yet.')).toBeVisible();
  expect(drive.file).toBeNull();
  drive.down = false;
  await page.getByRole('button', { name: 'Try now' }).click();
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  expect(drive.file).toContain('Written on a train');
});

test('a changed line reaches Google Drive too', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'First words');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Change your line').fill('Better words');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => drive.file).toContain('Better words');
  expect(drive.file).not.toContain('First words');
  await page.reload();
  await expect(page.locator('.kept')).toHaveText('Better words');
});

test('never overwrites a copy it cannot read', async ({ page, context }) => {
  const drive: FakeDrive = { file: '{"app":"little-amen","version":2,"entries":[]}', writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'Kept here');
  await signIn(page);
  await expect(page.getByText('Not in your Google Drive yet.')).toBeVisible();
  expect(drive.writes).toBe(0);
  await expect(page.locator('.kept')).toHaveText('Kept here');
});

const settings = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true }).click();
const today = (page: Page) => page.getByRole('button', { name: "Open today's page" }).click();

test('signs out, and deletes the copy only after asking', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'Still on this phone');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await settings(page);
  await page.getByRole('button', { name: 'Sign out of Google' }).click();
  await expect(page.getByText('You are signed out.')).toBeVisible();
  expect(drive.file).toContain('Still on this phone');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await settings(page);
  await page.getByRole('button', { name: 'Delete the Google Drive copy' }).click();
  expect(drive.file).not.toBeNull();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'Yes, delete the copy' }).click();
  await expect(page.getByText('The copy in Google Drive is deleted')).toBeVisible();
  expect(drive.file).toBeNull();
  await today(page);
  await expect(page.locator('.kept')).toHaveText('Still on this phone');
});

const eraseEverything = async (page: Page) => {
  await page.getByRole('button', { name: 'Yes, delete everything' }).click();
  await expect(page.getByRole('heading', { name: 'Everything is deleted' })).toBeVisible();
};
test('deleting everything signs out, so the copy in Google Drive stays there and nothing comes back', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'Kept in Google Drive');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await settings(page);
  await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
  await expect(page.getByText('The copy in Google Drive stays, and you will be signed out.')).toBeVisible();
  await eraseEverything(page);
  expect(drive.file).toContain('Kept in Google Drive');
  await page.reload();
  await open(page);
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await expect(page.locator('.kept')).toHaveCount(0);
  expect((await page.request.post('/api/google/token', { headers: { 'X-Little-Amen': '1' } })).status()).toBe(401);
  // Signing in again is the way back.
  await signIn(page);
  await expect(page.getByText('Kept in Google Drive')).toBeVisible();
});

test('deletes the copy in Google Drive too when asked, or nothing at all when it cannot be reached', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'Going everywhere');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await settings(page);
  await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Delete the copy in Google Drive too' }).check();
  await expect(page.getByText('Another device that is signed in keeps its pages and will save them there again.')).toBeVisible();
  drive.down = true;
  await page.getByRole('button', { name: 'Yes, delete everything' }).click();
  await expect(page.getByRole('alert')).toHaveText('Nothing on this device was deleted. Check your connection and try again.');
  expect(drive.file).toContain('Going everywhere');
  drive.down = false;
  await eraseEverything(page);
  expect(drive.file).toBeNull();
});

for (const how of ['the connection returns', 'the app is opened again'] as const) {
  test(`after deleting everything without a connection, signs out when ${how}`, async ({ page, context }) => {
    const drive: FakeDrive = { file: null, writes: 0, down: false };
    await connect(context, drive);
    await open(page);
    await finish(page, 'Deleted on a train');
    await signIn(page);
    await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
    await settings(page);
    await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
    await context.setOffline(true);
    await eraseEverything(page);
    await expect(page.getByText('You will be signed out of Google the next time you are online.')).toBeVisible();
    if (how === 'the app is opened again') {
      // Deleting everything a second time must not forget that signing out is still to do.
      await page.getByRole('button', { name: 'Start again' }).click();
      await settings(page);
      await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
      await eraseEverything(page);
      await expect(page.getByText('You will be signed out of Google the next time you are online.')).toBeVisible();
    }
    // Asking for a pass renews the sign-in, so it is only asked once signing out has been answered.
    const answered = context.waitForEvent('response', (r) => r.url().endsWith('/api/google/signout'));
    if (how === 'the app is opened again') await page.close();
    await context.setOffline(false);
    if (page.isClosed()) await open(await context.newPage());
    expect((await answered).status()).toBe(200);
    expect((await context.request.post('/api/google/token', { headers: { 'X-Little-Amen': '1' } })).status()).toBe(401);
    expect(drive.file).toContain('Deleted on a train');
  });
}

test('says that everything is deleted at once, even when signing out never gets an answer', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'On a bad connection');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await page.route('**/api/google/signout', () => undefined);
  await settings(page);
  await page.getByRole('button', { name: 'Delete everything', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, delete everything' }).click();
  await expect(page.getByRole('heading', { name: 'Everything is deleted' })).toBeVisible({ timeout: 4000 });
});

test('explains when signing in was cancelled', async ({ page }) => {
  await open(page);
  await finish(page, 'Mine');
  await page.goto('/app/?google=cancelled');
  await expect(page.getByText('You did not finish signing in.')).toBeVisible();
});

test('a page deleted on one phone goes to the trash on the other, and restoring it there brings it back on both', async ({ browser }) => {
  test.slow(); // Two phones, one after the other.
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  const one = await browser.newContext(), two = await browser.newContext();
  await connect(one, drive); await connect(two, drive);
  const a = await one.newPage(), b = await two.newPage();
  await open(a);
  await finish(a, 'Shared line');
  await signIn(a);
  await expect(a.getByText('Saved to your Google Drive.')).toBeVisible();
  const old = drive.file;
  await open(b);
  await signIn(b);
  await expect(b.locator('.kept')).toHaveText('Shared line');

  await a.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => drive.file).toContain('deleted_at');
  // The other phone has the page open when the news arrives, and moves on without it.
  await b.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(b.locator('#line')).toBeVisible();
  await expect(b.locator('.kept')).toHaveCount(0);

  // An old copy cannot bring it back.
  drive.file = old;
  await a.reload();
  await expect.poll(() => drive.file).toContain('deleted_at');
  await expect(a.locator('#line')).toBeVisible();
  await expect(a.locator('.kept')).toHaveCount(0);

  await b.getByRole('button', { name: 'Restore it' }).click();
  await expect(b.locator('.kept')).toHaveText('Shared line');
  await expect.poll(() => drive.file).not.toContain('deleted_at');
  await a.reload();
  await expect(a.locator('.kept')).toHaveText('Shared line');
  await one.close(); await two.close();
});

test('a line being changed survives its deletion on another phone', async ({ page, context }) => {
  const drive: FakeDrive = { file: null, writes: 0, down: false };
  await connect(context, drive);
  await open(page);
  await finish(page, 'First words');
  await signIn(page);
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  const deleted = () => { const copy = JSON.parse(drive.file!); for (const e of copy.entries) { e.updated_at++; e.deleted_at = Date.now(); } return JSON.stringify(copy); };
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Change your line').fill('Better words');
  drive.file = deleted();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(500);
  await expect(page.getByLabel('Change your line')).toHaveValue('Better words');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.kept')).toHaveText('Better words');
  await expect.poll(() => drive.file).toContain('Better words');
  expect(drive.file).not.toContain('deleted_at');

  // Cancelling a change instead lets the deletion through.
  await expect(page.getByText('Saved to your Google Drive.')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  drive.file = deleted();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('You deleted a page from this day.')).toBeVisible();
});

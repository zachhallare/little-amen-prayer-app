import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SERVICES, feedback, visitorOf, type Counter } from '../../server/feedback';
import { LIMITS } from '../../src/lib/feedback';
import { CONTACT, TURNSTILE_SITE_KEY } from '../../src/lib/site';

const counter = () => {
  const kept = new Map<string, string>(), puts: { key: string; expiration: number }[] = [];
  return {
    kept, puts,
    get: vi.fn(async (key: string) => kept.get(key) ?? null),
    put: vi.fn(async (key: string, value: string, { expiration }: { expiration: number }) => { kept.set(key, value); puts.push({ key, expiration }); }),
  } satisfies Counter & Record<string, unknown>;
};
let attempts: ReturnType<typeof counter>, log: { mock: { calls: unknown[][] } }, person: object, mail: Response | Error;
const good = { message: 'The garden is upside down.', email: 'ana@amen.test', token: 'good', trap: '' };
const headers = { 'Content-Type': 'application/json', 'X-Little-Amen': '1', 'CF-Connecting-IP': '203.0.113.7' };
const env = () => ({ TURNSTILE_SECRET_KEY: 'hush', RESEND_API_KEY: 'hush-too', FEEDBACK_ATTEMPTS: attempts });
const send = async (body: unknown = good, init: RequestInit = {}, settings: object = env()) => {
  const res = await feedback(new Request('https://amen.test/api/feedback', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body), ...init }), settings);
  return { status: res.status, body: await res.json(), headers: res.headers };
};
const calls = (to: string) => vi.mocked(fetch).mock.calls.filter(([url]) => url === to);
const sent = () => JSON.parse(String(calls(SERVICES.send)[0]![1]!.body));

beforeEach(() => {
  attempts = counter();
  person = { success: true, hostname: 'amen.test', action: 'feedback' };
  mail = new Response('{"id":"1"}');
  log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === SERVICES.verify) return new Response(JSON.stringify(person));
    if (mail instanceof Error) throw mail;
    return mail.clone();
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('feedback', () => {
  // Cloudflare's test keys start with 1x, 2x or 3x, and real messages sent with one are refused.
  it('uses a real site key', () => expect(TURNSTILE_SITE_KEY).toMatch(/^0x[\w-]{20,}$/));

  it('sends the message to the fixed address, as plain text, with the visitor to reply to', async () => {
    const res = await send({ ...good, message: '  <b>Hi</b>\n<script>alert(1)</script>  ' });
    expect([res.status, res.body]).toEqual([200, { ok: true }]);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(sent()).toMatchObject({ to: [CONTACT], reply_to: 'ana@amen.test' });
    expect(sent().text).toContain('<b>Hi</b>\n<script>alert(1)</script>');
    expect(sent()).not.toHaveProperty('html');
    expect(sent().subject).not.toContain('Hi');
  });
  it('works without an email address', async () => {
    expect((await send({ ...good, email: '' })).status).toBe(200);
    expect(sent()).not.toHaveProperty('reply_to');
    expect(sent().text).toContain('No email address was left');
  });
  it('stops the sixth attempt in 15 minutes before asking anyone, and not a different visitor', async () => {
    for (let i = 0; i < LIMITS.attempts; i++) expect((await send()).status).toBe(200);
    vi.mocked(fetch).mockClear();
    const sixth = await send();
    expect([sixth.status, sixth.body]).toEqual([429, { error: 'limit' }]);
    expect(fetch).not.toHaveBeenCalled();
    expect((await send(good, { headers: { ...headers, 'CF-Connecting-IP': '203.0.113.8' } })).status).toBe(200);
  });
  it('counts failed attempts too, and lets the count end 15 minutes after the first one', async () => {
    vi.useFakeTimers({ now: 1_000_000_000_000, toFake: ['Date'] });
    person = { success: false };
    await send();
    vi.setSystemTime(1_000_000_000_000 + 14 * 60_000);
    for (let i = 1; i < LIMITS.attempts; i++) expect((await send()).body).toEqual({ error: 'check' });
    expect((await send()).body).toEqual({ error: 'limit' });
    // Later attempts do not push the end back, but the store refuses an end less than a minute away.
    expect(attempts.puts.map((p) => p.expiration - 1_000_000_000)).toEqual([900, 900, 900, 900, 900]);
    vi.setSystemTime(1_000_000_000_000 + 15 * 60_000);
    person = { success: true, hostname: 'amen.test', action: 'feedback' };
    expect((await send()).status).toBe(200);
  });
  it('never asks the store to forget in less than a minute', async () => {
    vi.useFakeTimers({ now: 1_000_000_000_000, toFake: ['Date'] });
    await send();
    vi.setSystemTime(1_000_000_000_000 + 14.5 * 60_000);
    await send();
    expect(attempts.puts[1]!.expiration).toBe(1_000_000_000 + 14.5 * 60 + 60);
  });
  it('keeps no address of the visitor, only a code that cannot be turned back', async () => {
    await send();
    const [[key, value]] = [...attempts.kept] as [[string, string]];
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key + value).not.toContain('203.0.113.7');
    expect(await visitorOf('203.0.113.7', 'hush')).toBe(key);
    expect(await visitorOf('203.0.113.7', 'other')).not.toBe(key);
  });
  it('counts a whole home network as one visitor', async () => {
    const same = await visitorOf('2001:db8:1:2:aaaa::1', 'k');
    expect(await visitorOf('2001:DB8:1:2:bbbb:cccc:dddd:eeee', 'k')).toBe(same);
    expect(await visitorOf('2001:db8:1:3::1', 'k')).not.toBe(same);
    expect(await visitorOf('2001:db8::1', 'k')).toBe(await visitorOf('2001:db8:0:0:1::', 'k'));
  });
  it('checks for bots before the fields, and sends nothing when that fails', async () => {
    for (const no of [{ success: false }, { success: true, hostname: 'evil.test', action: 'feedback' }, { success: true, hostname: 'amen.test', action: 'other' }]) {
      attempts = counter();
      person = no;
      expect((await send({ ...good, message: '' })).body).toEqual({ error: 'check' });
    }
    attempts = counter();
    expect((await send({ ...good, token: '' })).body).toEqual({ error: 'check' });
    expect(calls(SERVICES.verify)).toHaveLength(3);
    expect(calls(SERVICES.send)).toHaveLength(0);
  });
  it.each([
    ['nothing written', { ...good, message: ' \n ' }],
    ['too long', { ...good, message: 'a'.repeat(LIMITS.message + 1) }],
    ['not text', { ...good, message: ['a'] }],
    ['half an address', { ...good, email: 'ana@amen' }],
    ['two addresses', { ...good, email: 'ana@amen.test,bo@amen.test' }],
    ['an extra line in the address', { ...good, email: 'ana@amen.test\nBcc: bo@amen.test' }],
    ['a name around the address', { ...good, email: 'Ana <ana@amen.test>' }],
    ['the trap filled in', { ...good, trap: 'x' }],
    ['an extra field', { ...good, to: 'bo@amen.test' }],
    ['a missing field', { message: 'a', token: 'good' }],
    ['a list', [good]],
    ['nothing', null],
    ['broken JSON', '{"message":'],
    ['far too much', { ...good, message: 'a'.repeat(20_000) }],
  ])('refuses %s', async (_, body) => {
    const res = await send(body);
    expect([res.status, res.body]).toEqual([400, { error: 'fields' }]);
    expect(calls(SERVICES.send)).toHaveLength(0);
    expect(attempts.puts).toHaveLength(1);
  });
  it('takes the longest message it promises, in any script', async () => {
    expect((await send({ ...good, message: 'ᜀ'.repeat(LIMITS.message) })).status).toBe(200);
  });
  it('refuses other sites and other methods without counting them', async () => {
    expect((await send(good, { headers: { 'Content-Type': 'application/json' } })).status).toBe(403);
    expect((await send(good, { method: 'GET', body: undefined })).status).toBe(405);
    expect(attempts.get).not.toHaveBeenCalled();
  });
  it('says so when it is not set up, the counter is down, or the email could not be sent', async () => {
    for (const missing of ['TURNSTILE_SECRET_KEY', 'RESEND_API_KEY', 'FEEDBACK_ATTEMPTS']) {
      expect(await send(good, {}, { ...env(), [missing]: undefined })).toMatchObject({ status: 503, body: { error: 'send' } });
    }
    attempts.put.mockRejectedValueOnce(new Error('over the free limit'));
    expect((await send()).status).toBe(503);
    expect(calls(SERVICES.send)).toHaveLength(0);
    mail = new Response('{"message":"ana@amen.test is not allowed"}', { status: 403 });
    expect(await send()).toMatchObject({ status: 503, body: { error: 'send' } });
    mail = new Error('timeout');
    expect((await send()).status).toBe(503);
  });
  it('gives a retry of the same message the same key, so it is not emailed twice', async () => {
    await send(); await send(); await send({ ...good, message: 'Another one' });
    const keys = calls(SERVICES.send).map(([, init]) => new Headers(init!.headers).get('Idempotency-Key'));
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
    const [a, b] = calls(SERVICES.send).map(([, init]) => init!.body);
    expect(a).toBe(b);
  });
  it('writes only the result and the time to the log', async () => {
    await send();
    mail = new Error('ana@amen.test');
    await send();
    await send('{');
    const lines = log.mock.calls.map((c) => c.join(' '));
    expect(lines.map((l) => l.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z$/, 'TIME'))).toEqual(['feedback ok TIME', 'feedback send TIME', 'feedback fields TIME']);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCOPE, google, seal, unseal } from '../../server/google';

const KEY = 'k'.repeat(40);
const env = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'hush', COOKIE_KEY: KEY };
const at = (path: string, init: RequestInit = {}) => google(new Request(`https://amen.test/api/google/${path}`, init), env);
const post = (path: string, cookie = '', headers: Record<string, string> = { 'X-Little-Amen': '1' }) => at(path, { method: 'POST', headers: { ...headers, Cookie: cookie } });
const answer = (body: object, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
const where = (r: Response) => r.headers.get('Location');
afterEach(() => vi.unstubAllGlobals());

describe('Google sign-in', () => {
  it('asks only for the app folder, and remembers a one-time state', async () => {
    const res = await at('start');
    const to = new URL(where(res)!);
    expect(to.searchParams.get('scope')).toBe(SCOPE);
    expect(to.searchParams.get('redirect_uri')).toBe('https://amen.test/api/google/callback');
    expect(res.headers.get('Set-Cookie')).toBe(`__Host-la-state=${to.searchParams.get('state')}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax; Secure`);
    expect(where(res)).not.toContain('hush');
  });
  it('refuses a callback whose state does not match', async () => {
    answer({});
    expect(where(await at('callback?state=a&code=c', { headers: { Cookie: '__Host-la-state=b' } }))).toBe('/app/?google=failed');
    expect(where(await at('callback?state=&code=c'))).toBe('/app/?google=failed');
    expect(fetch).not.toHaveBeenCalled();
  });
  const back = () => at('callback?state=s&code=c', { headers: { Cookie: '__Host-la-state=s' } });
  it('keeps the long-lived key encrypted and out of reach of scripts', async () => {
    answer({ refresh_token: 'long-lived', scope: SCOPE });
    const res = await back();
    expect(where(res)).toBe('/app/?google=ok');
    const kept = res.headers.getSetCookie().find((c) => c.startsWith('__Host-la-google='))!;
    expect(kept).toMatch(/HttpOnly; SameSite=Strict; Secure$/);
    expect(kept).not.toContain('long-lived');
    expect(await unseal(kept.slice(kept.indexOf('=') + 1, kept.indexOf(';')), KEY)).toBe('long-lived');
  });
  it('notices when saving to Drive was not allowed, and when the person says no', async () => {
    answer({ refresh_token: 'x', scope: 'openid' });
    expect(where(await back())).toBe('/app/?google=nodrive');
    expect(where(await at('callback?state=s&error=access_denied', { headers: { Cookie: '__Host-la-state=s' } }))).toBe('/app/?google=cancelled');
  });
  it('gives a short pass without revealing the long-lived key', async () => {
    answer({ access_token: 'pass', expires_in: 3599 });
    const res = await post('token', `__Host-la-google=${await seal('long-lived', KEY)}`);
    expect(await res.json()).toEqual({ token: 'pass', seconds: 3599 });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
  it('refuses requests from other sites, tampered cookies and wrong methods', async () => {
    answer({ access_token: 'pass' });
    const good = `__Host-la-google=${await seal('long-lived', KEY)}`;
    expect((await post('token', good, {})).status).toBe(403);
    expect((await post('token', '__Host-la-google=abc.def')).status).toBe(401);
    expect((await post('token')).status).toBe(401);
    expect((await at('token')).status).toBe(405);
    expect((await at('constructor')).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('tells a withdrawn permission apart from Google being down', async () => {
    const cookie = `__Host-la-google=${await seal('long-lived', KEY)}`;
    answer({ error: 'invalid_grant' }, 400);
    const gone = await post('token', cookie);
    expect([gone.status, gone.headers.get('Set-Cookie')]).toEqual([401, expect.stringContaining('Max-Age=0')]);
    answer({}, 500);
    const down = await post('token', cookie);
    expect([down.status, down.headers.get('Set-Cookie')]).toEqual([502, null]);
  });
  it('signs out even when Google cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const res = await post('signout', `__Host-la-google=${await seal('long-lived', KEY)}`);
    expect([res.status, res.headers.get('Set-Cookie')]).toEqual([200, expect.stringContaining('Max-Age=0')]);
  });
  it('stays switched off until it is set up', async () => {
    const res = await google(new Request('https://amen.test/api/google/status'), { ...env, COOKIE_KEY: 'short' });
    expect(await res.json()).toEqual({ ready: false });
  });
});

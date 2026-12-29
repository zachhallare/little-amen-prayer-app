/**
 * Google sign-in. This is the only server code, and no journal text ever passes through it.
 * It swaps Google's one-time code for a long-lived key, keeps that key encrypted in a cookie that page scripts
 * cannot read, and hands the app short-lived passes. The app then talks to Google Drive directly.
 */
export interface Env {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** At least 32 random characters. Changing it signs everyone out. */
  COOKIE_KEY?: string;
}
export const GOOGLE = {
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
};
/** The app's own hidden folder. It gives no access to any of the person's other files. */
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const YEAR = 31_536_000;

const text = new TextEncoder();
const to64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = async (secret: string) =>
  crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', text.encode(secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(value: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(secret), text.encode(value)));
  return `${to64(iv)}.${to64(box)}`;
}
export async function unseal(sealed: string, secret: string): Promise<string | undefined> {
  try {
    const [iv, box] = sealed.split('.');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(iv!) }, await keyOf(secret), from64(box!)));
  } catch { return undefined; }
}

export async function google(request: Request, env: Env, to = GOOGLE): Promise<Response> {
  const url = new URL(request.url);
  const action = url.pathname.replace(/^\/api\/google\//, '').replace(/\/$/, '');
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, COOKIE_KEY: key } = env;
  const ready = Boolean(id && secret && key && key.length >= 32);
  const https = url.protocol === 'https:';
  const redirect_uri = `${url.origin}/api/google/callback`;

  const nameOf = (name: string) => `${https ? '__Host-' : ''}la-${name}`;
  const cookie = (name: string, value: string, age: number, site: 'Lax' | 'Strict') =>
    `${nameOf(name)}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=${site}${https ? '; Secure' : ''}`;
  const read = (name: string) =>
    request.headers.get('Cookie')?.split(/;\s*/).find((c) => c.startsWith(`${nameOf(name)}=`))?.slice(nameOf(name).length + 1);
  const reply = (status: number, body: object | null, extra: [string, string][] = []) =>
    new Response(body && JSON.stringify(body), { status, headers: [['Content-Type', 'application/json'], ['Cache-Control', 'no-store'], ['X-Content-Type-Options', 'nosniff'], ...extra] });
  const go = (where: string, ...cookies: string[]) =>
    reply(302, null, [['Location', where], ['Referrer-Policy', 'no-referrer'], ...cookies.map((c): [string, string] => ['Set-Cookie', c])]);
  const ask = (where: string, fields: Record<string, string>) =>
    fetch(where, { method: 'POST', body: new URLSearchParams(fields), signal: AbortSignal.timeout(10_000) });

  const methods: Record<string, string> = { status: 'GET', start: 'GET', callback: 'GET', token: 'POST', signout: 'POST' };
  if (!Object.hasOwn(methods, action)) return reply(404, { error: 'not found' });
  if (request.method !== methods[action]) return reply(405, { error: 'method' });
  if (action === 'status') return reply(200, { ready });
  if (!ready) return action === 'start' || action === 'callback' ? go('/app/?google=failed') : reply(503, { error: 'not set up' });
  // Another site cannot add this header without permission, which this server never gives.
  if (request.method === 'POST' && request.headers.get('X-Little-Amen') !== '1') return reply(403, { error: 'origin' });

  if (action === 'start') {
    const state = to64(crypto.getRandomValues(new Uint8Array(32)));
    const query = new URLSearchParams({ client_id: id!, redirect_uri, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', state });
    return go(`${to.auth}?${query}`, cookie('state', state, 600, 'Lax'));
  }

  if (action === 'callback') {
    const done = (result: string, ...more: string[]) => go(`/app/?google=${result}`, cookie('state', '', 0, 'Lax'), ...more);
    const state = read('state'), code = url.searchParams.get('code');
    if (!state || state !== url.searchParams.get('state')) return done('failed');
    if (!code) return done(url.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'failed');
    try {
      const res = await ask(to.token, { code, client_id: id!, client_secret: secret!, redirect_uri, grant_type: 'authorization_code' });
      const got = (await res.json()) as { refresh_token?: string; scope?: string };
      if (!res.ok || !got.refresh_token) return done('failed');
      if (!got.scope?.split(' ').includes(SCOPE)) return done('nodrive');
      return done('ok', cookie('google', await seal(got.refresh_token, key!), YEAR, 'Strict'));
    } catch { return done('failed'); }
  }

  const sealed = read('google');
  const refresh = sealed && (await unseal(sealed, key!));
  const forget: [string, string] = ['Set-Cookie', cookie('google', '', 0, 'Strict')];

  if (action === 'signout') {
    // Signing out here must work even when Google cannot be reached.
    if (refresh) await ask(to.revoke, { token: refresh }).catch(() => undefined);
    return reply(200, {}, [forget]);
  }

  if (!refresh) return reply(401, { error: 'signed out' }, sealed ? [forget] : []);
  try {
    const res = await ask(to.token, { refresh_token: refresh, client_id: id!, client_secret: secret!, grant_type: 'refresh_token' });
    const got = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
    if (got.error === 'invalid_grant') return reply(401, { error: 'signed out' }, [forget]);
    if (!res.ok || !got.access_token) return reply(502, { error: 'google' });
    return reply(200, { token: got.access_token, seconds: got.expires_in ?? 3600 }, [['Set-Cookie', cookie('google', sealed!, YEAR, 'Strict')]]);
  } catch { return reply(502, { error: 'google' }); }
}

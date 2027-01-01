import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SENTRY, SENTRY_URL, envelopeOf, reportOf } from '../../src/lib/report';
import { SITE, pageOf } from '../../src/lib/site';
import { UMAMI, visitOf } from '../../src/lib/visit';

const SECRET = 'I was lonely at the hospital with ana@amen.test';
const place = { page: '/app/', browser: 'Firefox/150', version: 'DZDPxqqv', handled: false };
/** An error as a browser makes it, with someone's words everywhere they could possibly be. */
const broken = (stack: string, name = 'TypeError') => Object.assign(new Error(SECRET), { name, stack, cause: new Error(SECRET), line_text: SECRET });
const app = `${SITE}/_astro/app.DZDPxqqv.js`;

describe('error reports', () => {
  it('never hold anything but a fixed list of facts', () => {
    const report = reportOf(broken(`TypeError: ${SECRET}\n    at lonely (${app}:1:200)\n    at async ${app}:3:40`), place)!;
    expect(report).toEqual({
      event_id: expect.stringMatching(/^[0-9a-f]{32}$/), timestamp: expect.any(Number), platform: 'javascript', level: 'error', environment: 'production',
      release: 'little-amen@DZDPxqqv', request: { url: `${SITE}/app/`, headers: { 'User-Agent': 'Firefox/150' } },
      user: { ip_address: null }, sdk: { name: 'little-amen', version: '1.0.0', settings: { infer_ip: 'never' } },
      exception: { values: [{ type: 'TypeError', mechanism: { type: 'generic', handled: false }, stacktrace: { frames: [
        { filename: '/_astro/app.DZDPxqqv.js', abs_path: app, lineno: 3, colno: 40, in_app: true },
        { filename: '/_astro/app.DZDPxqqv.js', abs_path: app, lineno: 1, colno: 200, in_app: true },
      ] } }] },
    });
    expect(envelopeOf(report)).not.toMatch(/lonely|hospital|ana@/);
    expect(envelopeOf(report).split('\n').map((line) => Object.keys(JSON.parse(line)).slice(0, 2))).toEqual([['event_id'], ['type'], ['event_id', 'timestamp']]);
  });
  it('read the way Safari and Firefox write it', () => {
    const report = reportOf(broken(`lonely@${app}:1:200\n@${app}:3:40`), place)!;
    expect(report.exception.values[0]!.stacktrace!.frames.map((f) => [f.lineno, f.colno])).toEqual([[3, 40], [1, 200]]);
    expect(JSON.stringify(report)).not.toContain('lonely');
  });
  it('leave out a message that pretends to be a line of code', () => {
    const report = reportOf(broken(`TypeError: I wrote ${SITE}/_astro/lonely.js:1:2\nhospital ${SITE}/_astro/lonely.js:1:2\n    at x (${app}:1:200)`), place)!;
    expect(JSON.stringify(report)).not.toMatch(/lonely|hospital/);
  });
  it('leave out names that are not the name of an error', () => {
    for (const name of [SECRET, 'lonely', 'Lonely', 'sadError!', '']) expect(reportOf(broken('', name), place)!.exception.values[0]!.type, name).toBe('Error');
    for (const name of ['QuotaExceededError', 'Error', 'DOMException']) expect(reportOf(broken('', name), place)!.exception.values[0]!.type).toBe(name);
  });
  it('leave out the words of anything else that is thrown', () => {
    for (const thrown of [SECRET, { message: SECRET, stack: SECRET, name: { SECRET } }, [SECRET], null, undefined, 7]) expect(JSON.stringify(reportOf(thrown, place))).not.toMatch(/lonely|hospital|SECRET/);
  });
  it('are not made for extensions or other sites', () => {
    expect(reportOf(broken('TypeError: x\n    at a (chrome-extension://abc/x.js:1:2)'), place)).toBeUndefined();
    expect(reportOf(broken('a@https://elsewhere.test/_astro/app.js:1:2'), place)).toBeUndefined();
  });
  it('only name pages that exist, and only a version that looks like one', () => {
    const report = reportOf(broken(''), { ...place, page: '/my secret/', version: 'my secret' })!;
    expect([report.request.url, report.release]).toEqual([`${SITE}/not-found/`, 'little-amen@unknown']);
  });
});

describe('visits', () => {
  const visit = (at: string, from = '') => visitOf(new URL(at, SITE), from)?.payload;
  it('say which page, where from, and the label of a shared link', () => {
    expect(visitOf(new URL('/about/?utm_source=parish&utm_medium=qr&name=ana&utm_term=x#me', SITE), 'https://www.google.com/search?q=sad+prayer')).toEqual({
      type: 'event', payload: { website: UMAMI.website, hostname: 'little-amen.pages.dev', url: '/about/?utm_source=parish&utm_medium=qr', referrer: 'https://www.google.com/' },
    });
    expect(visit('/', `${SITE}/talk/`)).toMatchObject({ url: '/', referrer: '' });
    expect(visit('/?utm_source=ana@amen.test', 'android-app://com.example/')).toMatchObject({ url: '/', referrer: '' });
  });
  it('are never counted in the journal or on the page for a hard time', () => {
    expect([visit('/app/'), visit('/talk/')]).toEqual([undefined, undefined]);
  });
  it('do not pass on an address that someone made up', () => {
    expect(visit('/dear-god-help-me')!.url).toBe('/not-found/');
    expect(pageOf('/app/secret')).toBe('/not-found/');
  });
});

it('both services have real accounts', () => {
  expect(UMAMI.website).toMatch(/^(?!0{8})[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  expect(SENTRY).toEqual({ host: expect.stringMatching(/^o[1-9]\d+\.ingest\.de\.sentry\.io$/), project: expect.stringMatching(/^[1-9]\d+$/), key: expect.stringMatching(/^(?!0{32})[0-9a-f]{32}$/) });
});

it('the security rules name the same services as the code, and keep the visit counter out of the journal', () => {
  const rules = readFileSync('public/_headers', 'utf8');
  const connects = (path: string) => /connect-src ([^;]+);/.exec(rules.slice(rules.indexOf(`\n${path}\n`)))![1]!.split(' ');
  const counter = new URL(UMAMI.to).origin, errors = `https://${SENTRY.host}`;
  expect(SENTRY_URL.startsWith(`${errors}/`)).toBe(true);
  expect(/connect-src ([^;]+);/.exec(rules)![1]!.split(' ')).toEqual(["'self'", counter, errors]);
  expect(connects('/contact/')).toEqual(["'self'", counter, errors]);
  expect(connects('/app/*')).toEqual(["'self'", 'https://www.googleapis.com', errors]);
});

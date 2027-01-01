import { SITE, pageOf } from './site';

/** Sentry gets the reports. These come from its DSN, which is public: it can only send reports, not read them. */
export const SENTRY = { host: 'o4512699203715072.ingest.de.sentry.io', project: '4512699222196304', key: '9aaed45fbde4f514997fb41152b420c7' }; // gitleaks:allow
export const SENTRY_URL = `https://${SENTRY.host}/api/${SENTRY.project}/envelope/?sentry_key=${SENTRY.key}&sentry_version=7`;

export interface Place { page: string; browser: string; version: string; handled: boolean }

// "    at name (https://site/file.js:1:23)" in Chrome, "name@https://site/file.js:1:23" in Safari and Firefox
const LINE = /^(?:\s+at .*?|[^@]*@)\(?((?:https?|[\w-]+-extension):\/\/[^\s()]+):(\d+):(\d+)\)?$/;
const OURS = /^\/(?:_astro\/[\w.-]+|theme|sw)\.js$/;

/**
 * Where in our own code it broke, the newest call last. Undefined if all of it is someone else's code, such as an extension.
 * Only the file, line and column are taken. Names and messages can hold someone's words, so they are left behind.
 */
function framesOf(stack: string) {
  const lines = stack.split('\n').flatMap((line) => { const m = LINE.exec(line); return m ? [m] : []; });
  const frames = lines.flatMap(([, file, line, column]) => {
    const { origin, pathname } = new URL(file!);
    return origin === SITE && OURS.test(pathname) ? [{ filename: pathname, abs_path: SITE + pathname, lineno: Number(line), colno: Number(column), in_app: true }] : [];
  });
  return lines.length && !frames.length ? undefined : frames.slice(0, 30).reverse();
}

/** The report for an error, or undefined if there is nothing useful or safe to say. It is a fixed list of facts, never the error itself. */
export function reportOf(error: unknown, { page, browser, version, handled }: Place) {
  const { name, stack } = (typeof error === 'object' && error ? error : {}) as { name?: unknown; stack?: unknown };
  const frames = framesOf(typeof stack === 'string' ? stack : '');
  if (!frames) return undefined;
  return {
    event_id: crypto.randomUUID().replaceAll('-', ''),
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    environment: 'production',
    release: `little-amen@${/^[\w-]{1,40}$/.test(version) ? version : 'unknown'}`,
    request: { url: SITE + pageOf(page), headers: { 'User-Agent': browser.slice(0, 300) } },
    user: { ip_address: null },
    sdk: { name: 'little-amen', version: '1.0.0', settings: { infer_ip: 'never' } },
    exception: { values: [{
      type: typeof name === 'string' && /^(?:[A-Z][A-Za-z]{0,40})?(?:Error|Exception)$/.test(name) ? name : 'Error',
      mechanism: { type: 'generic', handled },
      ...(frames.length && { stacktrace: { frames } }),
    }] },
  };
}
export type Report = NonNullable<ReturnType<typeof reportOf>>;

/** The way Sentry wants it: three lines of JSON. */
export const envelopeOf = (report: Report) => [{ event_id: report.event_id }, { type: 'event' }, report].map((part) => JSON.stringify(part)).join('\n');

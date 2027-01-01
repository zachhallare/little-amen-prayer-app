/** Tells Sentry when something breaks. `reportOf` decides what is in a report, and nobody's words ever are. */
import { SENTRY_URL, envelopeOf, reportOf } from '../lib/report';
import { maySend, quietly, send } from './quiet';

const MOST = 3; // For each page that is opened, so that one fault cannot use up the month.
const told = new Set<string>();
// The code in the name of the page's own script changes with every version of it.
const version = /\.([\w-]+)\.js$/.exec(document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src ?? '')?.[1] ?? '';

/** For an error that the page already handled, but that should not have happened. */
export const report = (error: unknown, handled = true) => quietly(() => {
  if (!maySend()) return;
  const found = reportOf(error, { page: location.pathname, browser: navigator.userAgent, version, handled });
  if (!found) return;
  const same = JSON.stringify(found.exception);
  if (told.has(same) || told.size >= MOST) return;
  told.add(same);
  send(SENTRY_URL, envelopeOf(found));
});
addEventListener('error', (e) => { if (e.error) report(e.error, false); });
addEventListener('unhandledrejection', (e) => report(e.reason, false));

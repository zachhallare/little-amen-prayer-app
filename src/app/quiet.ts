import { SITE } from '../lib/site';

/** Only the live site sends anything, and not for people whose browser asks sites not to track them. */
export const maySend = () => location.origin === SITE && !(navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl && navigator.doNotTrack !== '1';

/** Counting and reporting must never get in the way of the page, so whatever goes wrong in them ends here. */
export function quietly(work: () => void) {
  try { work(); } catch { /* Then it is not sent. */ }
}

/** Sends it and forgets about it. Nothing on the page waits for it or shows that it failed. */
export function send(to: string, body: string, headers?: Record<string, string>) {
  fetch(to, { method: 'POST', body, headers, credentials: 'omit', keepalive: true }).catch(() => undefined);
}

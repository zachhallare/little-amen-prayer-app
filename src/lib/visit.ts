import { PAGES, SITE, pageOf } from './site';

/** Umami counts visits to the public pages. The website's id is public: anyone can see it being sent. */
export const UMAMI = { to: 'https://gateway.umami.is/api/send', website: 'c1dd0cd0-09a8-457a-9ddc-39aee183558f' };

/** What is sent for a visit, or nothing for the journal and for the page that people open when they need help. */
export function visitOf(at: URL, referrer: string) {
  const page = pageOf(at.pathname);
  if (page === '/app/' || page === PAGES.talk.href) return undefined;
  // Only the labels of a link that was shared, such as ?utm_source=parish.
  const labels = new URLSearchParams([...at.searchParams].filter(([name, value]) => /^utm_(source|medium|campaign)$/.test(name) && /^[\w-]{1,40}$/.test(value))).toString();
  let from = '';
  try { from = new URL(referrer).origin; } catch { /* They came straight here. */ }
  return {
    type: 'event',
    payload: { website: UMAMI.website, hostname: new URL(SITE).hostname, url: page + (labels && `?${labels}`), referrer: from === SITE || !from.startsWith('http') ? '' : `${from}/` },
  };
}

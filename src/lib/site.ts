/** Facts that more than one public page needs. */
export const SITE = 'https://little-amen.pages.dev';
export const OWNER = 'Zach Benedict Hallare';
export const REPLY = 'within 3 days';
export const MIN_AGE = 16;
/** When Terms or Privacy last changed in meaning. */
export const LEGAL_DATE = 'January 1, 2027';
/** Turnstile's site key is public: it is in the page for everyone to see. Its secret key is only in Cloudflare. */
export const TURNSTILE_SITE_KEY = '0x4AAAAAAHLt00my433a811x';

export interface Link { href: string; label: string }
export const PAGES = {
  how: { href: '/how-it-works/', label: 'How it works' },
  prayers: { href: '/prayers/', label: 'The prayers' },
  faq: { href: '/faq/', label: 'Questions' },
  about: { href: '/about/', label: 'About' },
  contact: { href: '/contact/', label: 'Contact' },
  start: { href: '/start/', label: 'Add it to your phone' },
  talk: { href: '/talk/', label: 'Need to talk to someone?' },
  privacy: { href: '/privacy/', label: 'Privacy' },
  terms: { href: '/terms/', label: 'Terms' },
} satisfies Record<string, Link>;
export type PageName = keyof typeof PAGES;
const KNOWN: string[] = ['/', '/thank-you/', ...Object.values(PAGES).map((p) => p.href)];
/** The page, as one of ours. An address that someone made up is never passed on. */
export const pageOf = (path: string) => (KNOWN.includes(path) || path === '/app/' ? path : '/not-found/');

/** For a data block in the page. `<` is written as a code, so no text can end the block early. */
export const dataBlock = (value: object) => JSON.stringify(value).replace(/</g, '\\u003c');

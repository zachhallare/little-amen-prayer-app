/** Dark mode. Kept outside the journal's database, because the colors must be known before the page is drawn. public/theme.js shows them. */
export type Theme = 'light' | 'dark' | undefined;

/** Undefined follows the device. */
export function getTheme(): Theme {
  try {
    const kept = localStorage.getItem('theme');
    return kept === 'light' || kept === 'dark' ? kept : undefined;
  } catch { return undefined; }
}

export function setTheme(theme: Theme): void {
  try { if (theme) localStorage.setItem('theme', theme); else localStorage.removeItem('theme'); } catch { /* The journal itself reports blocked storage. */ }
  dispatchEvent(new Event('themechange'));
}

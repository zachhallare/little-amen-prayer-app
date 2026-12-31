// Runs before the page is drawn, so the chosen colors never flash. src/lib/theme.ts keeps the choice.
(() => {
  const show = () => {
    let theme = null;
    try { theme = localStorage.getItem('theme'); } catch { /* Blocked storage: follow the device. */ }
    if (theme !== 'light' && theme !== 'dark') theme = null;
    if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme;
    for (const bar of document.querySelectorAll('meta[name="theme-color"]')) {
      bar.media = theme ? (bar.dataset.for === theme ? 'all' : 'not all') : `(prefers-color-scheme: ${bar.dataset.for})`;
    }
  };
  show();
  addEventListener('themechange', show); // This tab
  addEventListener('storage', show); // Another tab
  addEventListener('pageshow', show); // Back to a page that was kept as it was
})();

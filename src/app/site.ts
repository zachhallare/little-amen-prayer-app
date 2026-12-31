export {}; // A module of its own, so its names stay here.

/** The public pages: the menu, and a bottom button that steps aside for the one on the page. */
const menu = document.querySelector<HTMLDetailsElement>('.menu');
const close = () => { if (menu) menu.open = false; };
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menu?.open) return;
  close();
  menu.querySelector('summary')!.focus();
});
document.addEventListener('pointerdown', (e) => { if (menu?.open && !menu.contains(e.target as Node)) close(); });
menu?.addEventListener('focusout', (e) => { if (e.relatedTarget && !menu.contains(e.relatedTarget as Node)) close(); });
addEventListener('pageshow', close); // Back to a page that was kept as it was

const bar = document.querySelector<HTMLElement>('.bar'), start = document.querySelector('[data-start]');
if (bar && start) new IntersectionObserver(([seen]) => { bar.dataset['aside'] = String(seen!.intersectionRatio >= 0.6); }, { threshold: [0, 0.6, 1] }).observe(start);

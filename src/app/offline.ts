/**
 * Registers the service worker, and moves the journal to a new version by itself. That only ever happens out of sight: in the
 * background, when `calm` says that nobody is in the middle of something. Closing every tab does it too, without any help.
 */
export async function startOffline(calm: () => boolean = () => false) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const { serviceWorker } = navigator;
  /** The next version, once all of it is here. Then whether it has taken over while this page still runs the old one. */
  let waiting: ServiceWorker | null = null, old = false, timer = 0;
  const renew = () => {
    if (document.visibilityState !== 'hidden' || !calm()) return;
    if (old) location.reload();
    else waiting?.postMessage('update'); // It says no while another tab is in use.
  };
  // A page is also hidden for a moment while another one opens, such as Google's sign-in.
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(renew, 2000); };
  try {
    let had = Boolean(serviceWorker.controller);
    serviceWorker.addEventListener('controllerchange', () => { if (had) { old = true; soon(); } had = true; });
    document.addEventListener('visibilitychange', soon);
    const reg = await serviceWorker.register('/sw.js');
    // A new worker takes over the pages it finds, once. A page that was between two loads just then is missed, so it asks.
    if (!serviceWorker.controller) void serviceWorker.ready.then(({ active }) => { if (!serviceWorker.controller) active?.postMessage('claim'); });
    const offer = (worker: ServiceWorker | null) => { if (worker && serviceWorker.controller) { waiting = worker; soon(); } };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => { if (worker.state === 'installed') offer(worker); });
    });
  } catch (error) {
    console.error('Offline support could not start', error);
  }
}

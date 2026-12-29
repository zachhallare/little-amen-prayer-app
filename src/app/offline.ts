/** Registers the service worker. Calls back when a new version is waiting, and never reloads by itself. */
export async function startOffline(onUpdate?: (apply: () => void) => void) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const hadWorker = Boolean(navigator.serviceWorker.controller);
    const reg = await navigator.serviceWorker.register('/sw.js');
    const offer = (worker: ServiceWorker | null) => {
      if (!worker || !hadWorker || !onUpdate) return;
      onUpdate(() => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        worker.postMessage('update');
      });
    };
    if (reg.waiting) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => { if (worker.state === 'installed') offer(worker); });
    });
  } catch (error) {
    console.error('Offline support could not start', error);
  }
}

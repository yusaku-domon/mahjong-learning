/** How often a page that stays open looks for a new version, in ms. */
const AGAIN = 3_600_000;
let kept: ServiceWorkerRegistration | null = null;

/** Keeps the app on the device, and tells when a newer version lies ready. Nothing changes until `switchOver`. */
export async function keepOffline(found: () => void): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const all = kept = await navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' });
    // The very first version waits for a moment too, but replaces nothing.
    const look = () => { if (all.waiting && all.active) found(); };
    const follow = () => all.installing?.addEventListener('statechange', look);
    look();
    follow();
    all.addEventListener('updatefound', follow);
    // An app on the home screen may stay open for days.
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - last < AGAIN) return;
      last = Date.now();
      all.update().catch(() => { /* No network now. */ });
    });
    void navigator.storage?.persist?.();
  } catch { /* It still works, but only with a network. */ }
}
/** Opens the app anew with the version that lies ready. */
export function switchOver(): void {
  const again = () => location.reload();
  if (!kept?.waiting) { again(); return; }
  navigator.serviceWorker.addEventListener('controllerchange', again, { once: true });
  setTimeout(again, 4000);
  kept.waiting.postMessage('switch');
}

export type Device = 'phone' | 'safari' | 'other';
/** Where the app could be put on the home screen, or null if it runs from there or cannot be. */
export function addableOn(): Device | null {
  const { userAgent: agent, maxTouchPoints } = navigator;
  const own = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!import.meta.env.PROD || own || window.top !== window || !('serviceWorker' in navigator)) return null;
  if (/iPhone|iPad/.test(agent) || (/Macintosh/.test(agent) && maxTouchPoints > 1)) return 'phone';
  return /Safari/.test(agent) && !/Chrome|Chromium|Edg/.test(agent) ? 'safari' : 'other';
}

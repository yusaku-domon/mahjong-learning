/* Keeps the whole app on the device, so that it opens without a network.
   The build fills in what there is: each file with the SHA-256 of what is in it. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
/* Other apps may share this address, so only caches with this beginning are ours. */
const OURS = 'mahjong-learning-';
const scope = new URL('./', self.location.href).href;
const keyOf = path => scope + path;

/* A server may hand out old files for a while after a new version is published. A version is only taken whole. */
async function fetchWhole([path, sum]) {
  const response = await fetch(`${keyOf(path)}?v=${sum.slice(0, 12)}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const body = await response.arrayBuffer(), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  if ([...hash].map(b => b.toString(16).padStart(2, '0')).join('') !== sum) throw new Error(`${path} is not of this version`);
  return [keyOf(path), new Response(body, { headers: { 'Content-Type': response.headers.get('Content-Type') ?? '' } })];
}
async function takeAll() {
  const all = await Promise.all(Object.entries(FILES).map(fetchWhole)), cache = await caches.open(OURS + VERSION);
  await Promise.all(all.map(([key, response]) => cache.put(key, response)));
}
async function dropOld() {
  for (const name of await caches.keys()) if (name.startsWith(OURS) && name !== OURS + VERSION) await caches.delete(name);
  await self.clients.claim();
}
async function answer(request, path) {
  const kept = await (await caches.open(OURS + VERSION)).match(keyOf(path));
  return kept ?? fetch(request);
}
self.addEventListener('install', event => event.waitUntil(takeAll()));
self.addEventListener('activate', event => event.waitUntil(dropOld()));
/* A new version waits until the page asks for it, or until the app was closed. */
self.addEventListener('message', event => { if (event.data === 'switch') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const { request } = event, { origin, pathname } = new URL(request.url), whole = origin + pathname;
  if (request.method !== 'GET' || !whole.startsWith(scope)) return;
  const path = whole.slice(scope.length) || 'index.html';
  if (path in FILES) event.respondWith(answer(request, path));
});

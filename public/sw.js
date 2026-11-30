// Offline support. Gym basements have bad signal, so the app must open without a network.
// Pages: network first, falling back to the cached copy. Assets (hashed file names): cache first.
//
// The English build (at /…/) and the Chinese build (at /…/zh/) each register this file. The
// English worker's scope also covers zh/, so it leaves that folder to the Chinese worker, and
// each worker keeps its own cache.
const SCOPE = self.registration.scope;
const PREFIX = 'workout-planner-';
const CACHE = `${PREFIX}v2:${SCOPE}`;
const SUB_APPS = ['zh/'];
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

function inSubApp(url) {
  return SUB_APPS.some((dir) => url.startsWith(SCOPE + dir));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Remove only this scope's old caches (and the pre-v2 shared one).
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE && (k === `${PREFIX}v1` || (k.startsWith(PREFIX) && k.endsWith(`:${SCOPE}`))))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (!req.url.startsWith(SCOPE) || inSubApp(req.url)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.open(CACHE).then((c) => c.match('./index.html'))),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          }),
      ),
    ),
  );
});

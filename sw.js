// Saves the whole app on the first visit so it opens without internet.
// Change VERSION on every release so phones pick up the new files.
const VERSION = "al-final-v7";
const FILES = [
  "./", "index.html", "app.html", "styles.css", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
  "src/app.js", "src/parser.js", "src/finance.js", "src/plan.js", "src/warnings.js", "src/i18n.js",
  "src/charts.js", "src/engraving.js", "src/ocr.js",
  "fonts/bodoni.woff2", "fonts/plex-400.woff2", "fonts/plex-600.woff2", "fonts/bowlby.woff2",
  "story/story.css", "story/story.js", "story/desk.js", "story/stage.js", "story/tower.js", "story/play.js", "story/sound.js", "story/forward.js", "vendor/gsap/gsap.min.js", "vendor/gsap/ScrollTrigger.min.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("al-final-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // ignoreSearch: an ad shared from another app arrives in the address, and
  // answering from the saved copy keeps it from reaching the server.
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(async (hit) => {
    if (hit) return hit;
    const response = await fetch(e.request);
    // Pictures, 3D models and the photo reader are large, so they are saved
    // the first time they are used.
    if (response.ok && /\/(vendor|story)\//.test(e.request.url)) {
      const copy = response.clone();
      e.waitUntil(caches.open(VERSION).then((c) => c.put(e.request, copy)));
    }
    return response;
  }));
});

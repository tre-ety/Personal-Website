// Service worker for the lyrics screen. It only keeps the page itself (page, scripts, site tokens, manifest, icon) available
// offline so the installed app opens instantly; Spotify and LRCLIB requests always go to the network.
// Also the page's own font (18 Dec, optimisation audit): it lives outside /lyrical/, so offline the lyrics and controls
// used to open in a fallback font.
const CACHE = 'lyrical-shell-v78';
const FONT = '/assets/fonts/bricolage-grotesque-latin.woff2';
const SHELL = ['/lyrical/', '/lyrical/timing.js?v=2', '/lyrical/limit.js?v=2', '/lyrical/lyrical.js?v=76', '/lyrical/info.js?v=1', '/lyrical/filipino.js?v=2', '/lyrical/word-icons.js?v=2', '/lyrical/special.js?v=13', '/lyrical/special2.js?v=12', '/lyrical/special3.js?v=4', '/lyrical/special4.js?v=7', '/lyrical/special5.js?v=6', '/lyrical/special6.js?v=3', '/lyrical/special7.js?v=7', '/lyrical/special8.js?v=2', '/lyrical/special9.js?v=2', '/lyrical/special10.js?v=3', '/lyrical/later.js?v=8', '/lyrical/special11.js?v=3', '/lyrical/special12.js?v=4', '/lyrical/special13.js?v=2', '/lyrical/special15.js?v=2', '/lyrical/special16.js?v=1', '/lyrical/special14.js?v=4', '/lyrical/special4.css?v=4', '/lyrical/special5.css?v=2', '/lyrical/special6.css?v=2', '/lyrical/special7.css?v=5', '/lyrical/special8.css?v=1', '/lyrical/special9.css?v=1', '/lyrical/special11.css?v=3', '/lyrical/special12.css?v=4', '/lyrical/special13.css?v=2', '/lyrical/special15.css?v=2', '/lyrical/special16.css?v=1', '/lyrical/special17.js?v=3', '/lyrical/special17.css?v=3', '/lyrical/medley.js?v=6', '/lyrical/clock.js?v=12', '/lyrical/foundations.js?v=46', '/lyrical/translate.js?v=8', '/lyrical/specks.js?v=3', '/lyrical/stats.js?v=1', '/lyrical/share.js?v=28', '/lyrical/playback.js?v=9', '/lyrical/explore.js?v=8', '/lyrical/tap.js?v=1', '/lyrical/looks.js?v=10', '/lyrical/library.js?v=8', '/lyrical/edit.js?v=3', '/lyrical/mystyles.js?v=5', '/lyrical/pip.js?v=3', '/lyrical/wrapped.js?v=4', '/lyrical/clip.js?v=2', '/lyrical/sync.js?v=4', '/lyrical/account.js?v=2', '/lyrical/handover.js?v=3', '/lyrical/qr.js?v=1', '/lyrical/site-tokens.css', '/lyrical/manifest.webmanifest', '/lyrical/icon-192.png?v=3', FONT];
// On weak Wi-Fi, wait this long for the network before opening the copy saved last time.
const NETWORK_WAIT_MS = 4000;

self.addEventListener('install', (event) => {
  // The page itself is checked with the site: the browser's own copy can be up to 10 minutes old and name older scripts.
  const files = SHELL.map((u) => (u === '/lyrical/' ? new Request(u, { cache: 'no-cache' }) : u));
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith('/lyrical/') && url.pathname !== FONT) return;
  // Never keep the Spotify sign-in return (it carries a one-time code in the address).
  // Nor an arrival from Spotify's share menu or a home-screen shortcut (19 Dec): the page, not one copy per song shared.
  const keep = !['code', 'error', 'state', 'share_text', 'share_url', 'share_title', 'go'].some((k) => url.searchParams.has(k));
  // Network first, so updates pushed to the site appear straight away; the saved copy if the network fails
  // or is slower than NETWORK_WAIT_MS (the network answer still refreshes the saved copy when it arrives).
  // The page is always checked with the site (29 Dec): GitHub Pages lets the browser reuse it for 10 minutes, so a fix pushed
  // in that time didn't show on reopening the app. Unchanged, the answer is a few hundred bytes.
  const network = fetch(event.request, event.request.mode === 'navigate' ? { cache: 'no-cache' } : undefined).then((res) => {
    if (res.ok && keep) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(event.request, copy));
    }
    return res;
  });
  const saved = () => caches.match(event.request, { ignoreSearch: !keep || url.pathname === '/lyrical/' });
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS)).then(saved);
  event.respondWith(
    Promise.race([network.catch(saved), slow.then((hit) => hit || network)])
      .then((res) => res || network)
  );
  event.waitUntil(network.catch(() => {}));
});

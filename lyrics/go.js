// Forwards the old Lyrical address (/lyrics/) to /lyrical/, keeping the query string and hash, so a Spotify
// sign-in return (?code=…&state=…) reaches the app. First it removes the old /lyrics/ service worker, so the
// previous copy of the app stops being served from this address. Never waits more than a second.
(function () {
  var target = '/lyrical/' + location.search + location.hash;
  var done = false;
  function go() { if (!done) { done = true; location.replace(target); } }
  if (!('serviceWorker' in navigator)) { go(); return; }
  setTimeout(go, 1000);
  navigator.serviceWorker.getRegistrations().then(function (regs) {
    return Promise.all(regs.filter(function (r) {
      return new URL(r.scope).pathname === '/lyrics/';
    }).map(function (r) { return r.unregister(); }));
  }).then(go, go);
})();

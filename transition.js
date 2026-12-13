/* Black-hole page transition (13 Dec 2026). A jump from the top bar or the Ctrl+K palette pulls a swirl of
   confetti specks, and the old page with them, into the spot you clicked; the specks pop and the new page
   bursts open from that spot in a widening circle. The specks are the homepage's: short dashes in the brand
   colours, read from shared.css, so they follow the design.

   - Cross-document View Transitions (Chrome and Edge 126+, Safari 18.2+, Firefox 162+). Anywhere else, and for
     every other way of moving (footer, links in the text, back and forward, reload), the page loads as before.
   - Reduced motion and the homepage's Pause motion both switch it off. A jump that took more than 1.5 seconds to
     load skips it, so a slow connection never waits for an animation as well.
   - The new page is fully visible 0.58 s after it is ready; the last specks fade by 0.84 s and never take clicks.
   - Loaded in <head> without defer on every page with the top bar: the arriving page has to read the click
     point before its first frame. The animation itself is in shared.css (search "page transition").
   - Lyrical (/lyrical/) is left out: it does not opt in, and a jump there is never recorded. */
(function () {
  'use strict';
  var KEY = 'bh-jump', STILL = 'bh-still', MAX_WAIT = 1500;
  var PULL = 240, OPEN = 340, BURST = 600;   /* ms: specks spiral in, page opens (CSS), specks fly out */
  var doc = document.documentElement, ss;
  try { ss = window.sessionStorage; ss.getItem(KEY); } catch (e) { return; }
  if (!window.matchMedia || !window.URL) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* "/work", "/work.html" and "/work/" are the same page; "" is the homepage. Null for other sites. */
  function path(href) {
    var u = new URL(href, location.href);
    return u.origin !== location.origin ? null : u.pathname.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/$/, '');
  }
  function read() { try { return JSON.parse(ss.getItem(KEY) || 'null'); } catch (e) { return null; } }

  /* ---------- Leaving a page ---------- */

  /* Pause motion lives on the homepage only; its state is remembered for the visit, so pausing there also stills
     the jumps from every other page. Without the button on the page, the last state seen stands. */
  function still() {
    var t = document.querySelector('.motion-toggle');
    if (t && !t.hidden) {
      var s = /play/i.test(t.textContent);   /* the label reads "Play motion" while paused */
      try { ss.setItem(STILL, s ? '1' : ''); } catch (e) {}
      return s;
    }
    return ss.getItem(STILL) === '1';
  }

  /* Notes where a jump started, for the next page to read. palette.js calls this as window.siteJump. */
  function jump(href, x, y) {
    try {
      var to = path(href);
      if (to === null || to === path(location.href) || /^\/lyric/.test(to)) { ss.removeItem(KEY); return; }
      ss.setItem(KEY, JSON.stringify({ to: to, x: Math.round(x), y: Math.round(y), t: Date.now(), still: still() }));
    } catch (e) {}
  }
  window.siteJump = jump;

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target : null;
    if (!el) return;
    if (el.closest('.motion-toggle')) { setTimeout(still, 0); return; }
    var a = el.closest('a[href]');
    if (!a || !a.closest('.nav') || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
        (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var x = e.clientX, y = e.clientY;
    if (!e.detail) { var r = a.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }   /* Enter on a focused link */
    jump(a.href, x, y);
  });

  /* The last moment on the old page: anything but a fresh top-bar or palette jump to this exact page skips the
     transition (a normal load). For a jump, the top bar is named so it stays still while the page goes. */
  window.addEventListener('pageswap', function (e) {
    var vt = e.viewTransition, act = e.activation;
    if (!vt) return;
    var j = read();
    if (!j || j.still || reduce.matches || !act || !act.entry || path(act.entry.url) !== j.to ||
        (act.navigationType !== 'push' && act.navigationType !== 'replace') || Date.now() - j.t > MAX_WAIT) {
      try { ss.removeItem(KEY); } catch (err) {}
      vt.skipTransition();
      return;
    }
    /* on a phone the jump comes from the open menu: shut it first, so the bar matches the next page's and stays put */
    var tg = document.querySelector('.nav-toggle[aria-expanded="true"]'), menu = tg && document.getElementById(tg.getAttribute('aria-controls'));
    if (menu) { tg.setAttribute('aria-expanded', 'false'); menu.classList.remove('is-open'); }
    doc.classList.add('bh-out');
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) doc.classList.remove('bh-out'); });   /* back from the cache */

  /* ---------- Arriving on a page ---------- */

  var j = read(), x = 0, y = 0;
  try { ss.removeItem(KEY); } catch (e) {}   /* a note is good for one page load only */
  var go = !!j && j.to === path(location.href) && !j.still && !reduce.matches && Date.now() - j.t < MAX_WAIT;
  if (go) {
    var w = window.innerWidth, h = window.innerHeight;
    x = Math.max(0, Math.min(w, j.x)); y = Math.max(0, Math.min(h, j.y));
    doc.style.setProperty('--bh-x', x + 'px');
    doc.style.setProperty('--bh-y', y + 'px');
    doc.style.setProperty('--bh-r', Math.ceil(Math.sqrt(Math.pow(Math.max(x, w - x), 2) + Math.pow(Math.max(y, h - y), 2))) + 'px');
    doc.classList.add('bh');
  }
  function tidy() {
    doc.classList.remove('bh');
    ['--bh-x', '--bh-y', '--bh-r'].forEach(function (p) { doc.style.removeProperty(p); });
    if (!doc.getAttribute('style')) doc.removeAttribute('style');
  }

  window.addEventListener('pagereveal', function (e) {
    var vt = e.viewTransition;
    if (!vt) { if (go) { go = false; tidy(); } return; }
    if (!go) { vt.skipTransition(); return; }   /* only top-bar and palette jumps animate */
    go = false;
    var fx = confetti();
    /* the specks' clock starts with the page animations, so the pop lands as the new page starts to open */
    vt.ready.then(fx.sync, fx.stop);   /* skipped or failed: no specks either */
    vt.finished.then(tidy, tidy);
  });

  /* The specks: drawn on a canvas over the page, named "bh-confetti" in CSS so the transition shows it live,
     above both pages and unclipped. It removes itself when the last speck has faded. */
  function confetti() {
    var body = document.body;
    var none = { sync: function () {}, stop: function () {} };
    if (!body || !window.requestAnimationFrame) return none;
    var cv = document.createElement('canvas'), ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return none;
    cv.className = 'bh-confetti'; cv.setAttribute('aria-hidden', 'true');
    var W = window.innerWidth, H = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round'; ctx.lineWidth = 2;
    body.appendChild(cv);

    var css = getComputedStyle(doc);
    function tok(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
    var BRAND = [tok('--teal', '#1E555C'), tok('--plum', '#D4636E'), tok('--amber', '#EDB183')], INK = tok('--ink', '#0D0B0A');
    var R0 = Math.max(90, Math.min(180, Math.min(W, H) * 0.24));         /* the ring, as on the homepage (110 to 200) */
    var FAR = Math.max(260, Math.min(760, Math.sqrt(W * W + H * H) * 0.42));   /* how far the burst throws */
    var n = Math.max(50, Math.min(140, Math.round(W * H / 9000))), specks = [];
    for (var i = 0; i < n; i++) {
      var a0 = Math.random() * 6.2832, swirl = 1.6 + Math.random() * 1.2;
      specks.push({
        a0: a0, r0: R0 * (0.55 + Math.random() * 0.95), swirl: swirl,
        out: a0 + swirl + (Math.random() - 0.5) * 0.7,                   /* leaves roughly where it went in */
        d: FAR * (0.3 + Math.random() * 0.7), len: 3 + Math.random() * 7,
        c: Math.random() < 0.78 ? BRAND[i % 3] : INK, o: 0.7 + Math.random() * 0.3
      });
    }

    var t0 = null, done = false, END = PULL + BURST;
    function stop() {
      if (done) return;
      done = true;
      if (cv.parentNode) cv.parentNode.removeChild(cv);
    }
    setTimeout(stop, END + 1000);   /* a hidden tab pauses animation frames: never leave the canvas behind */
    function line(px, py, hx, hy, len) {
      ctx.beginPath(); ctx.moveTo(px - hx * len / 2, py - hy * len / 2); ctx.lineTo(px + hx * len / 2, py + hy * len / 2); ctx.stroke();
    }
    function frame() {
      if (done) return;
      var t = t0 === null ? 0 : performance.now() - t0;   /* held at the start until the animations begin */
      if (t >= END) { stop(); return; }
      ctx.clearRect(0, 0, W, H);
      var k, s, p, ang, r, px, py;
      if (t < PULL) {
        /* in: each speck spirals to the centre, speeding up as it goes (ease-in), pointing round the ring */
        p = t / PULL;
        for (k = 0; k < n; k++) {
          s = specks[k]; ang = s.a0 + s.swirl * Math.pow(p, 1.4); r = s.r0 * (1 - p * p);
          px = x + Math.cos(ang) * r; py = y + Math.sin(ang) * r;
          ctx.globalAlpha = s.o * Math.min(1, t / 70);
          ctx.strokeStyle = s.c;
          line(px, py, -Math.sin(ang), Math.cos(ang), s.len * (1 + p * 0.6));
        }
        /* the hole: an ink dot that grows as the specks fall in */
        ctx.globalAlpha = 0.9; ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(x, y, 1 + 6 * p, 0, 6.2832); ctx.fill();
      } else {
        /* out: the pop throws them clear (ease-out), drifting up a little like the homepage specks, then they fade */
        var q = (t - PULL) / BURST, e = 1 - Math.pow(1 - q, 3), fade = q < 0.45 ? 1 : 1 - (q - 0.45) / 0.55;
        for (k = 0; k < n; k++) {
          s = specks[k]; r = s.d * e;
          px = x + Math.cos(s.out) * r; py = y + Math.sin(s.out) * r - 24 * q;
          ctx.globalAlpha = s.o * fade;
          ctx.strokeStyle = s.c;
          line(px, py, Math.cos(s.out), Math.sin(s.out), s.len * (1.6 - 0.6 * q));
        }
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }
    frame();
    return { sync: function () { if (t0 === null) t0 = performance.now(); }, stop: stop };
  }
})();

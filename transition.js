/* Black-hole page transition (13 Dec 2026). A jump from the top bar or the Ctrl+K palette opens a black hole at
   the spot you clicked: a swirl of confetti specks gathers into it and the page's blocks spiral in after them, top
   to bottom; the specks pop and the new page rebuilds itself out of the hole, block by block, top to bottom
   (Miguel: "the page from top to bottom gets sucked into the black hole and then rebuilds itself", 1 s, smooth). The specks are the homepage's: short dashes in the brand
   colours, read from shared.css, so they follow the design.

   - Cross-document View Transitions (Chrome and Edge 126+, Safari 18.2+, Firefox 162+). Anywhere else, and for
     every other way of moving (footer, links in the text, back and forward, reload), the page loads as before.
   - Reduced motion and the homepage's Pause motion both switch it off. A jump that took more than 1.5 seconds to
     load skips it, so a slow connection never waits for an animation as well.
   - The new page is whole 1 s after it is ready; the last specks fade by 1.26 s and never take clicks.
   - Loaded in <head> without defer on every page with the top bar: the arriving page has to read the click
     point before its first frame. The animation itself is in shared.css (search "page transition").
   - Lyrical (/lyrical/) is left out: it does not opt in, and a jump there is never recorded. */
(function () {
  'use strict';
  var KEY = 'bh-jump', STILL = 'bh-still', MAX_WAIT = 1500;
  /* ms. The old page's blocks are sucked in top to bottom (each starts up to SUCK_SPREAD after the top one and
     takes SUCK); the specks gather for PULL and then fly out for BURST; the new page's blocks come back out from
     BUILD_AT, top to bottom again, each taking BUILD. The last block lands at 1 s (Miguel, 13 Dec). */
  var SUCK = 380, SUCK_SPREAD = 240, PULL = 460, BURST = 800, BUILD_AT = 440, BUILD = 320, BUILD_SPREAD = 240;
  var MAX_PIECES = 36, PIECES = 'bh-pieces';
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
    /* each block on screen becomes its own snapshot; the next page reads where they were, to suck them in */
    outgoing = pieces();
    outgoing.forEach(function (p, i) { p.el.style.setProperty('view-transition-name', 'bh-o' + i); });
    try { ss.setItem(PIECES, JSON.stringify({ to: j.to, r: outgoing.map(function (p) { return p.r; }) })); } catch (err) {}
  });
  var outgoing = [];
  window.addEventListener('pageshow', function (e) {   /* back from the cache: the page is whole again */
    if (!e.persisted) return;
    doc.classList.remove('bh-out');
    outgoing.forEach(function (p) { p.el.style.removeProperty('view-transition-name'); });
    outgoing = [];
  });

  /* The blocks of the page that are on screen, top to bottom. A block taller than a quarter of the screen is split
     into its children; one with a background of its own (a coloured opener, a panel, a photo card) goes as one
     piece unless it is taller than half the screen, when its contents go and its colour fades with the page. Only boxes (never inline text, which may wrap across lines). Anything past MAX_PIECES, and the
     page's own background, fade with the page behind. Each piece is [left, top, width, height] on screen. */
  var BOXY = /^(block|flex|grid|list-item|table|flow-root|inline-block|inline-flex|inline-grid)$/;
  function pieces() {
    var out = [], vw = window.innerWidth, vh = window.innerHeight, main = document.querySelector('main');
    if (!main) return out;
    var top = [].slice.call(main.children), foot = document.querySelector('body > footer');
    if (foot) top.push(foot);
    (function walk(els) {
      for (var i = 0; i < els.length && out.length < MAX_PIECES; i++) {
        var el = els[i], cs = getComputedStyle(el);
        if (!BOXY.test(cs.display) || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
        var r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
        var kids = [].filter.call(el.children, function (k) { return BOXY.test(getComputedStyle(k).display); });
        var solid = !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor) || cs.backgroundImage !== 'none';
        if (kids.length && (solid ? r.height > vh / 2 : r.height > vh / 4)) walk(kids);
        else out.push({ el: el, r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
      }
    })(top);
    return out;
  }

  /* Each piece turns round the hole as it shrinks into it (a spiral, as the specks do): its transform origin is the
     hole, so rotate + scale carry it in along a curve. Higher pieces go first and come back first. */
  function motion(olds, news) {
    var vh = window.innerHeight, css = '';
    function at(r) { return Math.max(0, Math.min(1, (r[1] + r[3] / 2) / vh)); }
    function origin(r) { return 'transform-origin:' + (x - r[0]) + 'px ' + (y - r[1]) + 'px;'; }
    olds.forEach(function (r, i) {
      css += '::view-transition-old(bh-o' + i + '){' + origin(r) + 'animation:bh-suck ' + SUCK + 'ms cubic-bezier(.55,0,.8,.25) ' +
        Math.round(at(r) * SUCK_SPREAD) + 'ms both}';
    });
    news.forEach(function (r, i) {
      css += '::view-transition-new(bh-n' + i + '){' + origin(r) + 'animation:bh-build ' + BUILD + 'ms cubic-bezier(.2,.7,.2,1) ' +
        Math.round(BUILD_AT + at(r) * BUILD_SPREAD) + 'ms both}';
    });
    return css;
  }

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
    var olds = [], note = null;
    try { note = JSON.parse(ss.getItem(PIECES) || 'null'); ss.removeItem(PIECES); } catch (err) {}
    if (note && note.to === path(location.href) && note.r) olds = note.r;
    var incoming = pieces(), style = document.createElement('style');
    incoming.forEach(function (p, i) { p.el.style.setProperty('view-transition-name', 'bh-n' + i); });
    style.textContent = motion(olds, incoming.map(function (p) { return p.r; }));
    document.head.appendChild(style);
    function rebuilt() {
      incoming.forEach(function (p) { p.el.style.removeProperty('view-transition-name'); });
      if (style.parentNode) style.parentNode.removeChild(style);
      tidy();
    }
    var fx = confetti();
    /* the specks' clock starts with the page animations, so the pop lands as the new page starts to open */
    vt.ready.then(fx.sync, fx.stop);   /* skipped or failed: no specks either */
    vt.finished.then(rebuilt, rebuilt);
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
        a0: a0, r0: R0 * (0.55 + Math.random() * 0.95), swirl: swirl, rEnd: 5 + Math.random() * 9,
        out: a0 + swirl + 0.35 + (Math.random() - 0.5) * 0.6,            /* leaves roughly where it settled, still turning */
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
    function dot(radius, alpha) {
      ctx.globalAlpha = alpha; ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, 6.2832); ctx.fill();
    }
    function frame() {
      if (done) return;
      var t = t0 === null ? 0 : performance.now() - t0;   /* held at the start until the animations begin */
      if (t >= END) { stop(); return; }
      ctx.clearRect(0, 0, W, H);
      var k, s, p, e, b, ang, r, px, py, hx, hy, hl;
      if (t < PULL) {
        /* in: each speck spirals down to a tight ring round the hole, pointing round it; ease-in-out, so the swirl
           gathers and settles rather than snapping */
        p = t / PULL; e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
        for (k = 0; k < n; k++) {
          s = specks[k]; ang = s.a0 + s.swirl * e; r = s.r0 * (1 - e) + s.rEnd;
          px = x + Math.cos(ang) * r; py = y + Math.sin(ang) * r;
          ctx.globalAlpha = s.o * Math.min(1, t / 120);
          ctx.strokeStyle = s.c;
          line(px, py, -Math.sin(ang), Math.cos(ang), s.len * (1 + e * 0.5));
        }
        dot(1 + 6 * e, 0.9);   /* the hole grows as the specks gather */
      } else {
        /* out: the pop throws them clear from where they settled (ease-out), turning from round the ring to
           outwards, drifting up a little like the homepage specks; the hole closes and the specks fade */
        var q = (t - PULL) / BURST, fade = q < 0.4 ? 1 : 1 - (q - 0.4) / 0.6;
        e = 1 - Math.pow(1 - q, 3); b = Math.min(1, q / 0.25);
        fade = fade * fade * (3 - 2 * fade);
        for (k = 0; k < n; k++) {
          s = specks[k]; ang = s.a0 + s.swirl;
          px = x + Math.cos(ang) * s.rEnd + Math.cos(s.out) * s.d * e;
          py = y + Math.sin(ang) * s.rEnd + Math.sin(s.out) * s.d * e - 24 * q;
          hx = -Math.sin(ang) * (1 - b) + Math.cos(s.out) * b; hy = Math.cos(ang) * (1 - b) + Math.sin(s.out) * b;
          hl = Math.sqrt(hx * hx + hy * hy) || 1;
          ctx.globalAlpha = s.o * fade;
          ctx.strokeStyle = s.c;
          line(px, py, hx / hl, hy / hl, s.len * (1.5 - 0.6 * q));
        }
        if (b < 1) dot(7 * (1 - b), 0.9 * (1 - b));
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }
    frame();
    return { sync: function () { if (t0 === null) t0 = performance.now(); }, stop: stop };
  }
})();

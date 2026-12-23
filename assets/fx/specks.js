/* Page specks: the homepage's confetti, lent to the other top-menu pages.
   Usage: <script src="/assets/fx/specks.js?v=3" data-fx="work" defer></script>, once per page, after shared.js.
   This file is the shared engine (one fixed canvas, one animation loop, the speck drawing). The page's own effect,
   assets/fx/fx-<name>.js, is fetched after the page has loaded, so it never competes with loading. Nothing is
   fetched at all with reduced motion or after Pause motion on the homepage (remembered for the visit by
   transition.js), and the mouse-only effects are not fetched on touch screens.

   Rules every effect keeps (DESIGN.md, Motion): decorative only (the canvas is aria-hidden and ignores the
   pointer); never on text: the canvas sits over the page, so after every frame the engine erases anything drawn
   inside a line of text (the text guard below), and each effect is shaped to stay clear of words anyway; nothing
   loops (each effect answers a hover, a scroll or a click and is still within about a second and a half, even
   while the pointer rests, so no pause button is needed); the loop stops when nothing moves and in a background
   tab; turning on reduced motion mid-visit clears everything.

   Specks are drawn exactly like the homepage field: round-capped 2px dashes in the brand colours or ink, pointing
   along their direction of travel while they move. Positions are page coordinates, so specks tied to an element
   scroll with it. */
(function () {
  'use strict';
  var me = document.currentScript;
  if (!me || !window.matchMedia || !window.requestAnimationFrame || !document.createElement('canvas').getContext) return;
  var reduceQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceQ.matches) return;
  /* The homepage's Pause motion holds for the whole visit: transition.js remembers it as bh-still */
  try { if (window.sessionStorage.getItem('bh-still') === '1') return; } catch (e) {}
  var name = me.getAttribute('data-fx') || '';
  if (!/^[a-z]+$/.test(name)) return;
  var fineQ = window.matchMedia('(hover: hover) and (pointer: fine)');
  /* effects that only answer a mouse or trackpad: not fetched on phones and tablets */
  var MOUSE_ONLY = { writing: 1, photography: 1, bookshelf: 1, listening: 1 };
  if (MOUSE_ONLY[name] && !fineQ.matches) return;

  /* Colours come from shared.css, so the specks follow the design when the tokens change */
  var root = getComputedStyle(document.documentElement);
  function token(v, fb) {
    var m = /^#?([0-9a-f]{6})$/i.exec((root.getPropertyValue(v) || '').trim());
    if (!m) return fb;
    var n = parseInt(m[1], 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  var C = {
    amber: token('--amber', [237, 177, 131]),
    teal: token('--teal', [30, 85, 92]),
    lead: token('--lead', [30, 85, 92]),   /* the site's leading colour, which changes with the season */
    plum: token('--plum', [212, 99, 110]),
    ink: token('--ink', [13, 11, 10]),
    paper: token('--bg', [251, 250, 247]),
    amberInk: token('--amber-ink', [154, 79, 21]),
    plumInk: token('--plum-ink', [168, 52, 64])
  };
  C.brand = [C.amber, C.teal, C.plum];

  var cv = null, ctx = null, W = 0, H = 0, dpr = 1, systems = [], running = false, shown = false;

  function canvas() {
    if (cv) return;
    cv = document.createElement('canvas');
    cv.className = 'fx-specks';
    cv.setAttribute('aria-hidden', 'true');
    /* under the sticky menu (z-index 100), the skip link and any dialog, over the page; never printed */
    var st = document.createElement('style');
    st.textContent = '.fx-specks{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:90}' +
      '@media print{.fx-specks{display:none}}';
    document.head.appendChild(st);
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
    size();
  }
  function size() {
    if (!cv) return;
    var w = cv.clientWidth, h = cv.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    W = w; H = h;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* The text guard. The boxes of every line of text on the page are kept in page coordinates and, after each frame,
     anything drawn inside one (plus GUARD px) is erased, so a speck crossing words disappears there rather than
     sitting on the letters. The boxes are measured when an effect starts and at most every 250ms while it runs
     (a count-up or a list redraw can move text); the menu bar and dialogs sit above the canvas and are skipped. */
  var GUARD = 1, guard = [], guardAt = -1e9, guardDirty = true;
  var SKIP = 'nav, dialog, script, style, noscript, [hidden], [aria-hidden="true"]';
  function measureText() {
    guard.length = 0;
    var ox = window.pageXOffset, oy = window.pageYOffset, range = document.createRange(), n;
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    while ((n = walk.nextNode())) {
      if (!/\S/.test(n.nodeValue)) continue;
      var el = n.parentElement;
      if (!el || el.closest(SKIP)) continue;
      range.selectNodeContents(n);
      var rs = range.getClientRects();
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i];
        if (r.width < 1 || r.height < 1) continue;
        guard.push(r.left + ox, r.top + oy, r.right + ox, r.bottom + oy);
      }
    }
    guardAt = performance.now(); guardDirty = false;
  }
  function eraseText(ox, oy) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (var i = 0; i < guard.length; i += 4) {
      var l = guard[i] - ox - GUARD, t = guard[i + 1] - oy - GUARD, r = guard[i + 2] - ox + GUARD, b = guard[i + 3] - oy + GUARD;
      if (r < 0 || b < 0 || l > W || t > H) continue;
      ctx.fillRect(l, t, r - l, b - t);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /* One frame: every effect moves its specks, then everything is drawn. The loop runs only while some effect
     says it is still moving; settled specks (an underline, a bookmark) stay drawn and are redrawn on scroll.
     Each effect's draw() returns how many specks it holds, so `shown` means "something to redraw". An effect
     may also have held(): shapes it has placed deliberately clear of text (the Writing underline sits in the gap
     between two lines), drawn after the text guard so the guard cannot nibble them. */
  function paint() {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    var ox = window.pageXOffset, oy = window.pageYOffset, n = 0, i;
    for (i = 0; i < systems.length; i++) n += systems[i].draw(ctx, ox, oy) || 0;
    if (n) {
      if (guardDirty || (running && performance.now() - guardAt > 250)) measureText();
      eraseText(ox, oy);
    }
    for (i = 0; i < systems.length; i++) if (systems[i].held) n += systems[i].held(ctx, ox, oy) || 0;
    ctx.globalAlpha = 1;
    shown = n > 0;
  }
  function frame(now) {
    if (document.hidden) { running = false; return; }
    var busy = false;
    for (var i = 0; i < systems.length; i++) if (systems[i].step(now)) busy = true;
    paint();
    if (busy) requestAnimationFrame(frame); else running = false;
  }
  function wake() {
    if (running || document.hidden || reduceQ.matches) return;
    canvas();
    guardDirty = true;   /* text may have moved since the last effect */
    running = true;
    requestAnimationFrame(frame);
  }

  /* ---- Speck helpers shared by the effects ---- */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  /* A speck: position and velocity in page pixels per frame, a heading `a` used while it is slow, a length,
     a colour, an opacity `o`, and a life in frames (Infinity for specks that hold a shape). */
  function speck(x, y, c, o) {
    return { x: x, y: y, vx: 0, vy: 0, a: rand(0, 6.283), va: rand(-0.03, 0.03), len: rand(3, 9), c: c, o: o == null ? 0.9 : o, life: Infinity, age: 0, fade: 1 };
  }
  var colourCache = {};
  function css(c) { var k = c[0] + ',' + c[1] + ',' + c[2]; return colourCache[k] || (colourCache[k] = 'rgb(' + k + ')'); }
  /* Draw one speck: a short round-capped dash. It points along its travel when moving and keeps its own heading
     when still, blending between the two so it never flips. */
  function drawSpeck(g, p, ox, oy, width) {
    var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), f = Math.min(1, sp / 1.2);
    var hx = Math.cos(p.a) * (1 - f) + (sp ? p.vx / sp : 0) * f, hy = Math.sin(p.a) * (1 - f) + (sp ? p.vy / sp : 0) * f;
    var hl = Math.sqrt(hx * hx + hy * hy) || 1, half = p.len / 2;
    var dx = hx / hl * half, dy = hy / hl * half, x = p.x - ox, y = p.y - oy;
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) return 0;
    g.globalAlpha = Math.max(0, Math.min(1, p.o * p.fade));
    g.strokeStyle = css(p.c);
    g.lineWidth = width || 2;
    g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
    return 1;
  }
  /* A confetti burst: n specks thrown from (x, y) inside a cone (angle `dir`, half-width `spread`), slowed by drag,
     pulled by gravity, fading out over their last third. Returns the specks so an effect can keep them. */
  function burst(list, x, y, opt) {
    var n = opt.n || 14;
    for (var i = 0; i < n; i++) {
      var ang = (opt.dir == null ? rand(0, 6.283) : opt.dir + rand(-1, 1) * (opt.spread || 0.8));
      var v = rand(opt.vmin || 2.5, opt.vmax || 6);
      var p = speck(x + rand(-1, 1) * (opt.jitter || 3), y + rand(-1, 1) * (opt.jitter || 3), pick(opt.colours || C.brand), opt.o || 0.92);
      p.vx = Math.cos(ang) * v; p.vy = Math.sin(ang) * v;
      p.life = Math.round(rand(opt.lmin || 45, opt.lmax || 75));
      p.g = opt.gravity == null ? 0.14 : opt.gravity; p.drag = opt.drag || 0.965;
      p.len = rand(opt.smin || 3, opt.smax || 9);
      list.push(p);
    }
    wake();
  }
  /* Moves free specks (drag, gravity, spin, life) and drops dead ones. True while any are left. */
  function fly(list) {
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g;
      p.x += p.vx; p.y += p.vy; p.a += p.va; p.age++;
      var left = p.life - p.age;
      p.fade = Math.min(1, left / (p.life / 3));
      if (left <= 0) list.splice(i, 1);
    }
    return list.length > 0;
  }
  /* Draws a list; returns how many specks it holds (on screen or not), so the engine knows to redraw on scroll */
  function drawAll(g, list, ox, oy, width) {
    for (var i = 0; i < list.length; i++) drawSpeck(g, list[i], ox, oy, width);
    return list.length;
  }
  /* An element's box in page coordinates */
  function box(el) {
    var r = el.getBoundingClientRect(), ox = window.pageXOffset, oy = window.pageYOffset;
    return { left: r.left + ox, top: r.top + oy, right: r.right + ox, bottom: r.bottom + oy, width: r.width, height: r.height, cx: r.left + ox + r.width / 2, cy: r.top + oy + r.height / 2 };
  }
  /* The discipline colour named by a .tag-amber / .tag-plum / .tag-teal inside `scope`, or null */
  function discipline(scope) {
    var t = scope && scope.querySelector('.tag-amber, .tag-plum, .tag-teal');
    if (!t) return null;
    return /tag-amber/.test(t.className) ? C.amber : /tag-plum/.test(t.className) ? C.plum : C.teal;
  }

  /* Draws fn(g) clipped to a page-coordinate box (rounded by `rad`), so a burst stays inside its panel or row */
  function within(g, b, rad, ox, oy, fn) {
    g.save();
    g.beginPath();
    if (g.roundRect && rad) g.roundRect(b.left - ox, b.top - oy, b.width, b.height, rad);
    else g.rect(b.left - ox, b.top - oy, b.width, b.height);
    g.clip();
    fn(g);
    g.restore();
  }

  /* An effect registers { step(now) -> still moving?, draw(ctx, ox, oy) -> specks drawn, held?(ctx, ox, oy),
     clear() }. clear() must also undo anything the effect changed on the page (reduced motion turned on). */
  function system(s) { systems.push(s); return s; }
  function clearAll() {
    systems.forEach(function (s) { if (s.clear) s.clear(); });
    running = false;
    if (ctx) ctx.clearRect(0, 0, W, H);
    shown = false;
  }

  window.siteSpecks = {
    C: C, fine: fineQ, reduce: reduceQ,
    system: system, wake: wake, paint: function () { if (!running) paint(); },
    speck: speck, burst: burst, fly: fly, drawSpeck: drawSpeck, drawAll: drawAll,
    box: box, discipline: discipline, within: within, rand: rand, pick: pick
  };

  /* Settled specks stay where they are on the page, so a still canvas is redrawn when the page scrolls or resizes */
  window.addEventListener('scroll', function () { if (shown && !running) paint(); }, { passive: true });
  window.addEventListener('resize', function () { size(); guardDirty = true; if (!running) paint(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && shown) wake(); });
  if (reduceQ.addEventListener) reduceQ.addEventListener('change', function () { if (reduceQ.matches) clearAll(); });
  else if (reduceQ.addListener) reduceQ.addListener(function () { if (reduceQ.matches) clearAll(); });

  function load() {
    var s = document.createElement('script');
    s.src = new URL('fx-' + name + '.js?v=3', me.src).href;
    s.async = true;
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') load(); else window.addEventListener('load', load, { once: true });
})();

/* Lyrical's Connect Spotify screen: the homepage's speck field ("confetti"), ported from the script at the end of
   /index.html (12 Dec 2026, Jio asked for the confetti here). Small dashes drift slowly up the screen; near the
   pointer or a finger they are pushed onto a slowly turning ring and take on colour, like iron filings round a
   magnet; a click or tap on empty space flings them outwards and they reform. Only the core of the homepage
   effect: no hold-to-charge, flick spin, comet or colour egg (all mouse-only or homepage-only).
   Colours come from the site tokens (--site-amber, --site-teal, --site-plum, --site-ink in site-tokens.css), so they
   follow shared.css. Runs only while the set-up screen is showing; still (one frame) when motion is reduced. */
(function () {
  var setup = document.getElementById('setup');
  if (!setup || !window.requestAnimationFrame) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var cv = document.createElement('canvas');
  cv.className = 'speck-field'; cv.setAttribute('aria-hidden', 'true');
  setup.insertBefore(cv, setup.firstChild);
  var ctx = cv.getContext('2d'), dots = [], W = 0, H = 0, R = 160, ROUT = 350, running = false;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  /* Token colours as [r, g, b]: the canvas turns any CSS colour into #rrggbb, so hex, rgb() or names all work. */
  function rgb(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    ctx.fillStyle = '#010203'; if (v) ctx.fillStyle = v;   /* an unreadable value leaves this marker: use the fallback */
    var h = /^#[0-9a-f]{6}$/i.test(ctx.fillStyle) && ctx.fillStyle !== '#010203' ? ctx.fillStyle : fallback;
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  var BRAND = [rgb('--site-amber', '#EDB183'), rgb('--site-teal', '#1E555C'), rgb('--site-plum', '#D4636E')];
  var INK = rgb('--site-ink', '#0D0B0A');
  var P = { x: -1e4, y: -1e4, k: 0, on: false };
  /* Behind the card's words the specks fade to a faint texture, as the homepage's do behind its body text; the edge of
     the card (EDGE px) blends the two. A speck caught by the pointer or a burst (inf) keeps its full strength. */
  var card = setup.querySelector('.card'), C = null, EDGE = 48, FAINT = 0.28;
  function measure() { var r = card && card.getBoundingClientRect(); C = r && r.width ? r : null; }
  function calm(x, y) {
    if (!C) return 1;
    var dx = Math.max(C.left - x, 0, x - C.right), dy = Math.max(C.top - y, 0, y - C.bottom);
    return FAINT + (1 - FAINT) * Math.min(1, Math.sqrt(dx * dx + dy * dy) / EDGE);
  }
  /* after a burst the specks fly out for FLY frames, then spring back to a ring round B (or round the pointer) */
  var B = { x: 0, y: 0 }, FLY = 100, BACK = 78;

  function spawn(x, y) {
    var c = BRAND[Math.floor(Math.random() * 3)], up = 0.12 + Math.random() * 0.3, ink = Math.random() >= 0.3;
    return {
      x: x, y: y, vx: 0, vy: -up, up: up, ph: Math.random() * 6.3, inf: 0,
      len: 3 + Math.random() * 7, a: Math.random() * Math.PI * 2, va: (Math.random() - 0.5) * 0.006,
      c: c, rest: ink ? INK : c, rs: null, o: 0.3 + Math.random() * 0.35, rj: 0.72 + Math.random() * 0.56
    };
  }
  /* The bitmap matches the canvas's on-screen size, so the ring sits exactly under the pointer. Existing specks
     are kept on resize; only the count is topped up. */
  function size() {
    var w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = Math.max(110, Math.min(200, W * 0.13)); ROUT = R * 2.2;
    var n = Math.min(600, Math.round(W * H / 3600));
    while (dots.length < n) dots.push(spawn(Math.random() * W, Math.random() * H));
    dots.length = n;
  }
  function draw() {
    ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round'; ctx.lineWidth = 2;
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i], f = d.inf, sp = Math.sqrt(d.vx * d.vx + d.vy * d.vy) || 1;
      /* blend the speck's own heading with its direction of travel, so ringed specks point round the ring */
      var hx = Math.cos(d.a) * (1 - f) + d.vx / sp * f, hy = Math.sin(d.a) * (1 - f) + d.vy / sp * f, hl0 = Math.sqrt(hx * hx + hy * hy) || 1;
      var hl = d.len * (1 + f * 0.5) / 2, dx = hx / hl0 * hl, dy = hy / hl0 * hl;
      if (f < 0.002) ctx.strokeStyle = d.rs || (d.rs = 'rgb(' + d.rest[0] + ',' + d.rest[1] + ',' + d.rest[2] + ')');
      else {
        var r = Math.round(d.rest[0] + (d.c[0] - d.rest[0]) * f), g = Math.round(d.rest[1] + (d.c[1] - d.rest[1]) * f), b = Math.round(d.rest[2] + (d.c[2] - d.rest[2]) * f);
        ctx.strokeStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      }
      var o = d.o * calm(d.x, d.y); ctx.globalAlpha = o + (0.9 - o) * f;
      ctx.beginPath(); ctx.moveTo(d.x - dx, d.y - dy); ctx.lineTo(d.x + dx, d.y + dy); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function step(t) {
    P.k += ((P.on ? 1 : 0) - P.k) * 0.06;
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i], w = 0;
      /* free drift: ease towards a slow upward float with a gentle sideways sway */
      d.vx += (Math.sin(t * 0.4 + d.ph) * 0.12 - d.vx) * 0.03;
      d.vy += (-d.up - d.vy) * 0.03;
      if (d.bt) {
        /* burst speck: free flight, then a spring back to the ring with damping that grows as it arrives */
        if (d.bt < BACK) {
          var cx = P.on ? P.x : B.x, cy = P.on ? P.y : B.y, bx = d.x - cx, by = d.y - cy, bd = Math.sqrt(bx * bx + by * by) || 1;
          var ramp = Math.min(1, (BACK - d.bt) / 30), bp = (R * d.rj - bd) * 0.004 * ramp;
          d.vx += bx / bd * bp; d.vy += by / bd * bp;
          d.vx *= 1 - 0.05 * ramp; d.vy *= 1 - 0.05 * ramp;
        }
        w = Math.min(1, d.bt / 30); d.bt--;
      }
      if (P.k > 0.002 && !(d.bt >= BACK)) {
        var ex = d.x - P.x, ey = d.y - P.y, dq = ex * ex + ey * ey;
        if (dq < ROUT * ROUT && dq > 0.0001) {
          var dist = Math.sqrt(dq), s = 1 - dist / ROUT, ux = ex / dist, uy = ey / dist;
          var rw = P.k * s * s * (3 - 2 * s);
          /* a spring towards the ring's radius, a steady sideways push to turn it, and extra damping */
          var pull = (R * d.rj - dist) * 0.005 * rw, spin = 0.1 * rw;
          d.vx += ux * pull - uy * spin; d.vy += uy * pull + ux * spin;
          d.vx *= 1 - 0.07 * rw; d.vy *= 1 - 0.07 * rw;
          if (rw > w) w = rw;
        }
      }
      d.x += d.vx; d.y += d.vy; d.a += d.va;
      d.inf += (w - d.inf) * 0.1;
      if (d.y < -12 || d.y > H + 60) { d.x = Math.random() * W; d.y = H + 12; d.vx = 0; d.vy = -d.up; d.inf = 0; d.bt = 0; }
      if (d.x < -12) { d.x += W + 24; d.bt = 0; } else if (d.x > W + 12) { d.x -= W + 24; d.bt = 0; }
    }
  }
  function showing() { return !setup.hidden && !document.hidden; }
  function tick(now) {
    if (!showing()) { running = false; return; }
    step(now / 1000); draw();
    requestAnimationFrame(tick);
  }
  function start() { if (!running && !reduce && showing()) { running = true; requestAnimationFrame(tick); } }
  function wake() { if (setup.hidden) return; size(); measure(); draw(); start(); }

  /* Pointer: the ring follows a mouse, or a finger while it touches. Clicks and taps on controls, text and form
     fields never burst, nor do drags, text selection or very fast repeat taps. */
  var downAt = null, lastBurst = 0, HOT = 'a, button, input, select, textarea, label, code, p, h1, h2, h3, li, [role="button"], [tabindex]';
  function aim(e) { if (setup.hidden) return; P.x = e.clientX; P.y = e.clientY; P.on = true; start(); }
  function release() { P.on = false; }
  function burst(x, y) {
    B.x = x; B.y = y;
    var reach = ROUT * 1.15;
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i], ex = d.x - x, ey = d.y - y, dq = ex * ex + ey * ey;
      if (dq > reach * reach) continue;
      var dist = Math.sqrt(dq), ang = dist > 4 ? Math.atan2(ey, ex) : Math.random() * 6.3;
      ang += (Math.random() - 0.5) * 0.7;
      var v = (4.5 + Math.random() * 5) * (0.55 + 0.45 * (1 - dist / reach));
      d.vx = Math.cos(ang) * v; d.vy = Math.sin(ang) * v; d.bt = FLY;
    }
    start();
  }
  function onDown(e) { downAt = !setup.hidden && e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; }
  function onUp(e) {
    var at = downAt; downAt = null;
    if (!at || setup.hidden || !e.isPrimary || Math.abs(e.clientX - at.x) + Math.abs(e.clientY - at.y) > 12) return;
    if (e.target && e.target.closest && e.target.closest(HOT)) return;
    var sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed) return;
    if (e.timeStamp - lastBurst < 300) return;
    lastBurst = e.timeStamp; burst(e.clientX, e.clientY);
  }

  wake();
  if (!reduce) {
    window.addEventListener('pointermove', aim, { passive: true });
    window.addEventListener('pointerdown', aim, { passive: true });
    window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') release(); });
    window.addEventListener('pointercancel', function () { release(); downAt = null; });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) release(); });
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', start);
  }
  /* the set-up screen is shown and hidden by lyrical.js (the hidden attribute): run only while it shows */
  new MutationObserver(wake).observe(setup, { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', function () { if (!setup.hidden) { size(); measure(); if (!running) draw(); } });
  /* the card grows and shrinks with its steps, and scrolls on a short window */
  if (window.ResizeObserver && card) new ResizeObserver(function () { if (!setup.hidden) { measure(); if (!running) draw(); } }).observe(card);
  setup.addEventListener('scroll', measure, { passive: true });
})();

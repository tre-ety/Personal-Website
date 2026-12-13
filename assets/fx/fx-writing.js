/* Writing: ink underline. With a mouse, moving onto a post card draws its title's underline out of specks: they
   flow from the pointer, like ink from a nib, and settle left to right into a dashed line under each line of the
   title, in the post's topic colour with some ink. Moving off lets them lift away and fade. This replaces the plain
   1px hover underline on the card titles (mouse only; keyboard focus keeps the normal focus ring).
   Nothing loops: once the line has settled the loop stops and the line is simply redrawn on scroll.
   Mouse only (specks.js does not fetch this on touch screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  var listEl = document.getElementById('post-list');
  if (!S || !listEl) return;
  var C = S.C, inked = [], loose = [], card = null, pointer = { x: 0, y: 0 };

  var css = document.createElement('style');
  css.textContent = '.posts.fx-ink .post-card h2 a:hover { border-bottom-color: transparent; }';
  document.head.appendChild(css);
  listEl.classList.add('fx-ink');

  S.system({
    step: function (now) {
      var busy = false;
      for (var i = 0; i < inked.length; i++) {
        var p = inked[i];
        if (now < p.at) { p.x = pointer.x; p.y = pointer.y; p.hold = true; busy = true; continue; }
        if (p.hold) { p.hold = false; p.x += S.rand(-10, 10); p.y += S.rand(-10, 10); }
        /* a damped spring to its place on the line: quick, no overshoot worth seeing */
        p.vx = (p.vx + (p.tx - p.x) * 0.075) * 0.74;
        p.vy = (p.vy + (p.ty - p.y) * 0.075) * 0.74;
        p.x += p.vx; p.y += p.vy;
        p.fade = Math.min(1, p.fade + 0.12);
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.04 || Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > 0.3) busy = true;
        else { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; }
      }
      if (S.fly(loose)) busy = true;
      return busy;
    },
    draw: function (g, ox, oy) {
      var n = 0;
      for (var i = 0; i < inked.length; i++) if (!inked[i].hold) { S.drawSpeck(g, inked[i], ox, oy); n++; }
      return n + S.drawAll(g, loose, ox, oy) + (inked.length ? 1 : 0);
    },
    clear: function () { inked.length = 0; loose.length = 0; card = null; }
  });

  function colourOf(c) { return S.discipline(c.querySelector('.pc-meta')) || C.teal; }

  /* Specks in a row under each line box of the title link, about 7px apart, flat (heading 0) */
  function ink(c) {
    var a = c.querySelector('h2 a');
    if (!a) return;
    var own = colourOf(c), rects = [].slice.call(a.getClientRects()).filter(function (r) { return r.width > 4; });
    var ox = window.pageXOffset, oy = window.pageYOffset, t0 = performance.now(), k = 0;
    rects.forEach(function (r) {
      var n = Math.max(2, Math.round(r.width / 7)), step = r.width / n;
      for (var i = 0; i < n; i++) {
        var p = S.speck(pointer.x, pointer.y, Math.random() < 0.72 ? own : C.ink, 0.88);
        p.tx = r.left + ox + step * (i + 0.5) + S.rand(-0.6, 0.6);
        p.ty = r.bottom + oy + 1 + S.rand(-0.7, 0.7);
        p.a = S.rand(-0.12, 0.12); p.va = 0; p.len = S.rand(3.5, 5.5);
        p.at = t0 + k * 5; p.fade = 0; k++;   /* written left to right, a speck every 5ms */
        inked.push(p);
      }
    });
    S.wake();
  }
  function lift() {
    inked.forEach(function (p) {
      if (p.hold) return;
      p.vx = S.rand(-0.8, 0.8); p.vy = S.rand(-1.6, -0.3);
      p.g = -0.012; p.drag = 0.97; p.va = S.rand(-0.04, 0.04);
      p.life = Math.round(S.rand(26, 44)); p.age = 0; p.fade = 1;
      loose.push(p);
    });
    inked.length = 0; card = null;
    S.wake();
  }

  function track(e) { pointer.x = e.pageX; pointer.y = e.pageY; }
  listEl.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    track(e);
    var c = e.target.closest && e.target.closest('.post-card');
    if (c === card) return;
    if (card) lift();
    if (!c) return;
    card = c;
    /* wait out the card's 2px lift so the line sits under the title where it ends up */
    setTimeout(function () { if (card === c) ink(c); }, 90);
  });
  listEl.addEventListener('pointermove', track, { passive: true });
  listEl.addEventListener('pointerleave', function () { if (card) lift(); });
  /* a filter or a resize moves the titles: let the line go rather than leave it in the wrong place */
  listEl.addEventListener('filtered', function () { if (card) lift(); });
  window.addEventListener('resize', function () { if (card) lift(); });
})();

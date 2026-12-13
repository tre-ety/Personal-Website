/* Writing: ink underline. With a mouse, moving onto a post card writes its title's underline in specks, left to
   right like a pen stroke: each speck appears a few pixels short of its place on the line and slides into it, so
   nothing ever travels across the words. The line sits in the clear band between one line of the title and the
   next (measured: the letters stop about 4px above the line box's bottom and the next line's start about 5px
   below it), in ink with a few specks of the post's topic colour in its darker text shade. It is written in about
   a quarter of a second and then holds still. Moving off fades it where it is. This replaces the plain 1px hover
   underline on the card titles (mouse only; keyboard focus keeps the normal focus ring); if reduced motion is
   turned on mid-visit the plain underline comes back.
   Mouse only (specks.js does not fetch this on touch screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  var listEl = document.getElementById('post-list');
  if (!S || !listEl) return;
  var C = S.C, inked = [], fading = [], card = null;
  var SHADE = [[C.amber, C.amberInk], [C.plum, C.plumInk]];

  var css = document.createElement('style');
  css.textContent = '.posts.fx-ink .post-card h2 a:hover { border-bottom-color: transparent; }';
  document.head.appendChild(css);
  listEl.classList.add('fx-ink');

  S.system({
    step: function (now) {
      var busy = false, i, p;
      for (i = 0; i < inked.length; i++) {
        p = inked[i];
        if (now < p.at) { busy = true; continue; }
        p.fade = Math.min(1, p.fade + 0.25);
        p.vx = (p.vx + (p.tx - p.x) * 0.2) * 0.6;
        p.x += p.vx;
        if (Math.abs(p.vx) > 0.03 || Math.abs(p.tx - p.x) > 0.2 || p.fade < 1) busy = true;
        else { p.x = p.tx; p.vx = 0; }
      }
      for (i = fading.length - 1; i >= 0; i--) {
        fading[i].fade -= 0.12;   /* about 150ms */
        if (fading[i].fade <= 0) fading.splice(i, 1);
      }
      return busy || fading.length > 0;
    },
    draw: function () { return 0; },
    /* the line is placed clear of the letters, so it is drawn after the text guard */
    held: function (g, ox, oy) {
      var n = 0, i;
      for (i = 0; i < inked.length; i++) if (inked[i].fade > 0) n += S.drawSpeck(g, inked[i], ox, oy);
      for (i = 0; i < fading.length; i++) n += S.drawSpeck(g, fading[i], ox, oy);
      return n + inked.length + fading.length;
    },
    clear: function () {
      inked.length = 0; fading.length = 0; card = null;
      listEl.classList.remove('fx-ink');   /* give the plain hover underline back */
    }
  });

  function accentOf(c) {
    var d = S.discipline(c.querySelector('.pc-meta')) || C.teal;
    for (var i = 0; i < SHADE.length; i++) if (SHADE[i][0] === d) return SHADE[i][1];
    return d;
  }

  /* Specks about 5px apart under each line box of the title link, flat, written left to right */
  function ink(c) {
    var a = c.querySelector('h2 a');
    if (!a) return;
    var accent = accentOf(c), rects = [].slice.call(a.getClientRects()).filter(function (r) { return r.width > 4; });
    var ox = window.pageXOffset, oy = window.pageYOffset, t0 = performance.now(), slots = [];
    rects.forEach(function (r) {
      var n = Math.max(2, Math.round(r.width / 5)), step = r.width / n;
      for (var i = 0; i < n; i++) slots.push({ x: r.left + ox + step * (i + 0.5), y: r.bottom + oy + 0.5 });
    });
    /* the whole title is written in 250ms, however long it is */
    var gap = Math.min(5, 250 / slots.length);
    slots.forEach(function (s, k) {
      var p = S.speck(s.x - 6, s.y, Math.random() < 0.78 ? C.ink : accent, 0.9);
      p.tx = s.x; p.ty = s.y; p.vx = 0; p.vy = 0;
      p.a = S.rand(-0.04, 0.04); p.va = 0; p.len = S.rand(4, 5.5);
      p.at = t0 + k * gap; p.fade = 0;
      inked.push(p);
    });
    S.wake();
  }
  function lift() {
    inked.forEach(function (p) { if (p.fade > 0) { p.vx = 0; fading.push(p); } });
    inked.length = 0; card = null;
    S.wake();
  }

  listEl.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var c = e.target.closest && e.target.closest('.post-card');
    if (c === card) return;
    if (card) lift();
    if (!c) return;
    card = c;
    /* wait out the card's 2px lift so the line sits under the title where it ends up */
    setTimeout(function () { if (card === c) ink(c); }, 90);
  });
  listEl.addEventListener('pointerleave', function () { if (card) lift(); });
  /* a filter or a resize moves the titles: let the line go rather than leave it in the wrong place */
  listEl.addEventListener('filtered', function () { if (card) lift(); });
  window.addEventListener('resize', function () { if (card) lift(); });
})();

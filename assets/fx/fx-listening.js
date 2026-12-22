/* Listening: record groove. With a mouse, resting on a cover (a year's three songs, the lyrics list) for a
   moment forms a ring of specks round it, like a record on the deck: the homepage's black hole ring, in miniature.
   The specks fade in on the ring itself, take their colours from the cover (Spotify's images allow it, with brand
   colours as the fallback), turn about a quarter of a revolution and come to rest: the ring is still within about
   a second and a half, even while the pointer stays. The cover's own square is kept clear, so the ring seems to
   pass behind it, like a record behind its sleeve. Moving off fades the ring where it is. Sweeping across the list
   does nothing: the ring only forms after the pointer has rested on a cover for 150ms.
   Mouse only (specks.js does not fetch this on touch screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  if (!S) return;
  var C = S.C, ring = [], fading = [], cover = null, centre = null, hold = 0, last = null;
  var ART = '.yd-art, .rank-art';   /* covers with clear space round them: the wall and the pairs sit too close together */
  var palettes = {};

  S.system({
    step: function () {
      var busy = false, i, p;
      if (ring.length && cover) {
        var b = S.box(cover);   /* the cover can move (a list redraws, the page reflows): follow it */
        centre = { x: b.cx, y: b.cy, r: ringR(b), box: b };
        for (i = 0; i < ring.length; i++) {
          p = ring[i];
          var ex = p.x - centre.x, ey = p.y - centre.y, d = Math.sqrt(ex * ex + ey * ey) || 1, ux = ex / d, uy = ey / d;
          /* a turn that rises and dies away over about 80 frames, and a pull onto the ring */
          var spin = 0.5 * Math.min(1, p.age / 12) * Math.max(0, 1 - p.age / 80), pull = (centre.r * p.rj - d) * 0.08;
          p.vx = (p.vx + ux * pull - uy * spin) * 0.8;
          p.vy = (p.vy + uy * pull + ux * spin) * 0.8;
          p.x += p.vx; p.y += p.vy; p.age++;
          p.fade = Math.min(1, p.fade + 0.08);
          if (p.age < 80 || Math.abs(p.vx) + Math.abs(p.vy) > 0.02) busy = true;
          else { p.vx = p.vy = 0; }
        }
      }
      for (i = fading.length - 1; i >= 0; i--) {
        fading[i].fade -= 0.12;   /* about 150ms */
        if (fading[i].fade <= 0) fading.splice(i, 1);
      }
      return busy || fading.length > 0;
    },
    draw: function (g, ox, oy) {
      var n = S.drawAll(g, ring, ox, oy) + S.drawAll(g, fading, ox, oy);
      /* keep the cover itself clear: the ring passes behind it */
      var b = centre && centre.box;
      if (b && n) {
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'destination-out';
        g.fillRect(b.left - ox, b.top - oy, b.width, b.height);
        g.globalCompositeOperation = 'source-over';
      }
      return n;
    },
    clear: function () { ring.length = 0; fading.length = 0; cover = null; clearTimeout(hold); }
  });

  /* just outside the cover's sides, well short of the text beside it; the cover's corners reach past the ring,
     and draw() keeps the square clear, so the ring passes behind them */
  function ringR(b) { return Math.max(b.width, b.height) * 0.5 * 1.15 + 2; }

  /* Three colours from the cover: the average of three bands, darkened if too pale to show on paper */
  function coverColours(img, done) {
    var src = img.currentSrc || img.src;
    if (!src || img.tagName !== 'IMG') return done(null);
    if (palettes[src] !== undefined) return done(palettes[src]);
    var probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onload = function () {
      try {
        var cv = document.createElement('canvas'); cv.width = 3; cv.height = 3;
        var g = cv.getContext('2d'); g.drawImage(probe, 0, 0, 3, 3);
        var d = g.getImageData(0, 0, 3, 3).data, out = [];
        for (var row = 0; row < 3; row++) {
          var r = 0, gg = 0, b = 0;
          for (var col = 0; col < 3; col++) { var o = (row * 3 + col) * 4; r += d[o]; gg += d[o + 1]; b += d[o + 2]; }
          var c = [r / 3, gg / 3, b / 3], lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
          if (lum > 0.72) c = c.map(function (v) { return v * 0.72 / lum; });
          out.push(c.map(Math.round));
        }
        palettes[src] = out;
      } catch (e) { palettes[src] = null; }
      done(palettes[src]);
    };
    probe.onerror = function () { palettes[src] = null; done(null); };
    probe.src = src;
  }

  function gather(el) {
    var b = S.box(el), n = Math.round(Math.max(18, Math.min(34, b.width * 0.32)));
    var r = ringR(b);
    for (var i = 0; i < n; i++) {
      /* specks start on the ring itself, so nothing sweeps across the words beside the cover */
      var ang = i / n * 6.283 + S.rand(-0.12, 0.12), d = r * S.rand(1, 1.04);
      var p = S.speck(b.cx + Math.cos(ang) * d, b.cy + Math.sin(ang) * d, S.pick(C.brand.concat([C.ink])), S.rand(0.75, 0.95));
      p.rj = S.rand(0.97, 1.03); p.fade = 0; p.age = 0; p.len = S.rand(3, 6);
      ring.push(p);
    }
    centre = { x: b.cx, y: b.cy, r: r, box: b };
    coverColours(el, function (pal) {
      if (!pal || cover !== el) return;
      ring.forEach(function (p, i) { if (i % 5) p.c = pal[i % 3]; });   /* every fifth speck stays ink or brand */
      S.wake();
    });
    S.wake();
  }
  function release() {
    clearTimeout(hold);
    fading.length = 0;   /* one ring fading at a time */
    ring.forEach(function (p) { if (p.fade > 0) fading.push(p); });
    ring.length = 0; cover = null;
    S.wake();
  }

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var el = e.target.closest && e.target.closest(ART);
    if (el === last) return;
    last = el;
    if (cover || ring.length) release();
    clearTimeout(hold);
    if (!el) return;
    /* only a pointer that rests on the cover for a moment forms the ring */
    hold = setTimeout(function () { if (last === el) { cover = el; gather(el); } }, 150);
  });
  document.addEventListener('mouseout', function (e) { if (!e.relatedTarget) { last = null; release(); } });
  window.addEventListener('blur', function () { last = null; release(); });
})();

/* Listening: record groove. With a mouse, moving onto any album or artist picture (Right now, Most played) pulls
   specks in from around it into a ring that turns round the cover like a record on the deck: the homepage's black
   hole ring, in miniature. The specks take their colours from the cover itself (Spotify's images allow it), with
   brand colours as the fallback. While the Right now card says it is playing, its ring also breathes gently,
   unless the music animation has been paused with the equaliser button. Moving off lets the ring fly apart and
   fade. It only turns while the pointer rests on a cover. Mouse only (specks.js does not fetch this on touch
   screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  if (!S) return;
  var C = S.C, ring = [], loose = [], cover = null, centre = null;
  var ART = '.np-art, .rank-art, .album-art, .yr-hero-art';
  var palettes = {};

  S.system({
    step: function (now) {
      var busy = false;
      if (ring.length && cover) {
        var b = S.box(cover);   /* the cover can move (a list redraws, the page reflows): follow it */
        centre = { x: b.cx, y: b.cy, r: ringR(b) };
        var playing = cover.classList.contains('np-art') && cover.closest('.np.is-playing') && !paused();
        var breathe = playing ? Math.sin(now / 1100 * Math.PI) * 3.5 : 0;
        for (var i = 0; i < ring.length; i++) {
          var p = ring[i];
          var ex = p.x - centre.x, ey = p.y - centre.y, d = Math.sqrt(ex * ex + ey * ey) || 1, ux = ex / d, uy = ey / d;
          var k = Math.min(1, p.age / 30);   /* ease the pull in, so specks drift onto the ring instead of snapping */
          var pull = ((centre.r + breathe) * p.rj - d) * 0.02 * k, spin = 0.16 * k;
          p.vx += ux * pull - uy * spin; p.vy += uy * pull + ux * spin;
          p.vx *= 0.86; p.vy *= 0.86;
          p.x += p.vx; p.y += p.vy; p.age++;
          p.fade = Math.min(1, p.fade + 0.06);
        }
        busy = true;
      }
      if (S.fly(loose)) busy = true;
      return busy;
    },
    draw: function (g, ox, oy) { return S.drawAll(g, ring, ox, oy) + S.drawAll(g, loose, ox, oy); },
    clear: function () { ring.length = 0; loose.length = 0; cover = null; }
  });

  /* just outside the cover, about halfway across the gap to the text beside it (the corners show through, like a
     record behind its sleeve) */
  function ringR(b) { return Math.max(b.width, b.height) * 0.5 * 1.15 + 2; }
  function paused() { try { return localStorage.getItem('musicPulsePaused') === '1'; } catch (e) { return false; } }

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
      /* specks start scattered round the cover, as if already drifting nearby */
      var ang = S.rand(0, 6.283), d = r * S.rand(1.3, 2.4);
      var p = S.speck(b.cx + Math.cos(ang) * d, b.cy + Math.sin(ang) * d, S.pick(C.brand.concat([C.ink])), S.rand(0.75, 0.95));
      p.rj = S.rand(0.94, 1.06); p.fade = 0; p.age = 0; p.len = S.rand(3, 8);
      ring.push(p);
    }
    centre = { x: b.cx, y: b.cy, r: r };
    coverColours(el, function (pal) {
      if (!pal || cover !== el) return;
      ring.forEach(function (p, i) { if (i % 5) p.c = pal[i % 3]; });   /* every fifth speck stays ink or brand */
      S.wake();
    });
    S.wake();
  }
  function release() {
    if (!centre) return;
    ring.forEach(function (p) {
      var ex = p.x - centre.x, ey = p.y - centre.y, d = Math.sqrt(ex * ex + ey * ey) || 1, v = S.rand(1.5, 3.4);
      p.vx += ex / d * v; p.vy += ey / d * v;
      p.g = 0; p.drag = 0.95; p.life = Math.round(S.rand(26, 42)); p.age = 0; p.fade = 1;
      loose.push(p);
    });
    ring.length = 0; cover = null;
    S.wake();
  }

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var el = e.target.closest && e.target.closest(ART);
    if (el === cover) return;
    if (cover) release();
    if (!el) return;
    cover = el; gather(el);
  });
  document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && cover) release(); });
  window.addEventListener('blur', function () { if (cover) release(); });
})();

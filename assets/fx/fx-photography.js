/* Photography: focus frame. Builds on the torch (photo-spotlight.js): with a mouse, moving onto a photo closes four
   corner brackets of specks onto it, like a camera finding focus. The brackets sit in the 12px gutter just outside
   the photo's corners, so nothing is ever drawn on a photograph; they close in from a little further out in about
   a quarter of a second and then hold still. Moving off opens them out and fades them. Teal, the site's lead
   colour. Opening a photo, filtering or resizing lets them go.
   Mouse only (specks.js does not fetch this on touch screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks, gallery = document.getElementById('gallery');
  if (!S || !gallery) return;
  var C = S.C, frame = [], fading = [], photo = null;
  var OUT = 5, ARM = 14, START = 9;   /* bracket corner 5px outside the photo; arms 14px; close in from 9px further */

  S.system({
    step: function () {
      var busy = false, i, p;
      for (i = 0; i < frame.length; i++) {
        p = frame[i];
        p.fade = Math.min(1, p.fade + 0.18);
        p.vx = (p.vx + (p.tx - p.x) * 0.16) * 0.62;
        p.vy = (p.vy + (p.ty - p.y) * 0.16) * 0.62;
        p.x += p.vx; p.y += p.vy;
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.03 || Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > 0.2 || p.fade < 1) busy = true;
        else { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; }
      }
      for (i = fading.length - 1; i >= 0; i--) {
        p = fading[i];
        p.x += p.vx; p.y += p.vy; p.fade -= 0.11;
        if (p.fade <= 0) fading.splice(i, 1);
      }
      return busy || fading.length > 0;
    },
    draw: function () { return 0; },
    /* the brackets live in the gutter, clear of any text, so they are drawn after the text guard */
    held: function (g, ox, oy) {
      var i;
      for (i = 0; i < frame.length; i++) if (frame[i].fade > 0) S.drawSpeck(g, frame[i], ox, oy);
      for (i = 0; i < fading.length; i++) S.drawSpeck(g, fading[i], ox, oy);
      return frame.length + fading.length;
    },
    clear: function () { frame.length = 0; fading.length = 0; photo = null; }
  });

  /* Four L-shaped brackets, each arm three overlapping dashes so it reads as one short line */
  function close(el) {
    var b = S.box(el);
    var corners = [[b.left - OUT, b.top - OUT, 1, 1], [b.right + OUT, b.top - OUT, -1, 1],
                   [b.left - OUT, b.bottom + OUT, 1, -1], [b.right + OUT, b.bottom + OUT, -1, -1]];
    corners.forEach(function (k) {
      var cx = k[0], cy = k[1], sx = k[2], sy = k[3];
      [2.5, 7, 11.5].forEach(function (d) {
        add(cx + sx * d, cy, 0, cx, cy, sx, sy);   /* along the top or bottom edge */
        add(cx, cy + sy * d, Math.PI / 2, cx, cy, sx, sy);   /* along the side */
      });
    });
    S.wake();
  }
  function add(tx, ty, a, cx, cy, sx, sy) {
    var p = S.speck(tx - sx * START, ty - sy * START, C.lead, 0.9);
    p.tx = tx; p.ty = ty; p.vx = 0; p.vy = 0; p.a = a; p.va = 0; p.len = 5; p.fade = 0;
    p.sx = sx; p.sy = sy;
    frame.push(p);
  }
  function open() {
    frame.forEach(function (p) { if (p.fade > 0) { p.vx = -p.sx * 0.9; p.vy = -p.sy * 0.9; fading.push(p); } });
    frame.length = 0; photo = null;
    S.wake();
  }

  gallery.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var el = e.target.closest && e.target.closest('.photo');
    if (el === photo) return;
    if (photo) open();
    if (!el) return;
    photo = el; close(el);
  });
  gallery.addEventListener('pointerleave', function () { if (photo) open(); });
  /* opening a photo, filtering or resizing moves or covers the photos: let the frame go */
  gallery.addEventListener('click', function () { frame.length = 0; fading.length = 0; photo = null; S.paint(); });
  document.addEventListener('click', function (e) { if (photo && e.target.closest && e.target.closest('.filters')) open(); });
  window.addEventListener('resize', function () { if (photo) open(); });
})();

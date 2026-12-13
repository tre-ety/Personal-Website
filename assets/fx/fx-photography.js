/* Photography: motes in the light. Builds on the torch (photo-spotlight.js): while a mouse moves over the gallery,
   a few specks of dust float in its beam, turning slowly round the light like the homepage ring but loose and
   lazy, and trailing behind when the torch sweeps. They are pale (paper, with a little amber), small and few, so
   they read as dust over the photographs rather than covering them. When the pointer stops for about two and a
   half seconds, or leaves the gallery, they fade away: nothing keeps moving on its own.
   Mouse only (specks.js does not fetch this on touch screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks, gallery = document.getElementById('gallery');
  if (!S || !gallery) return;
  var C = S.C, motes = [], N = 26, IDLE = 2600;
  var P = { x: 0, y: 0, on: false, moved: 0 }, T = { x: 0, y: 0 };
  var DUST = [C.paper, C.paper, C.paper, C.amber];

  S.system({
    step: function (now) {
      if (!motes.length) return false;
      /* the light trails the pointer a little, as the torch does */
      T.x += (P.x - T.x) * 0.28; T.y += (P.y - T.y) * 0.28;
      var idle = !P.on || now - P.moved > IDLE;
      for (var i = motes.length - 1; i >= 0; i--) {
        var m = motes[i];
        if (P.on) {
          /* a soft spring to the mote's own distance from the light, a slow turn, and a little wander */
          var ex = m.x - T.x, ey = m.y - T.y, d = Math.sqrt(ex * ex + ey * ey) || 1, ux = ex / d, uy = ey / d;
          var pull = (m.r - d) * 0.0022, spin = 0.03 * m.dir;
          m.vx += ux * pull - uy * spin + Math.sin(now * 0.0011 + m.ph) * 0.008;
          m.vy += uy * pull + ux * spin + Math.cos(now * 0.0009 + m.ph) * 0.008;
        }
        m.vx *= 0.955; m.vy *= 0.955;
        m.x += m.vx; m.y += m.vy; m.a += m.va;
        m.fade += ((idle ? 0 : 1) - m.fade) * (idle ? 0.035 : 0.07);
        if (idle && m.fade < 0.02) motes.splice(i, 1);
      }
      return motes.length > 0;
    },
    draw: function (g, ox, oy) {
      for (var i = 0; i < motes.length; i++) S.drawSpeck(g, motes[i], ox, oy, 1.6);
      return motes.length;
    },
    clear: function () { motes.length = 0; }
  });

  function stir() {
    var add = N - motes.length;
    for (var i = 0; i < add; i++) {
      var ang = S.rand(0, 6.283), r = S.rand(30, 150);
      var m = S.speck(P.x + Math.cos(ang) * r, P.y + Math.sin(ang) * r, S.pick(DUST), S.rand(0.5, 0.85));
      m.r = r; m.dir = 1; m.ph = S.rand(0, 6.283); m.len = S.rand(2, 3.6); m.fade = 0;
      motes.push(m);
    }
    S.wake();
  }
  function move(e) {
    if (e.pointerType !== 'mouse') return;
    if (!P.on) { T.x = e.pageX; T.y = e.pageY; }
    P.x = e.pageX; P.y = e.pageY; P.on = true; P.moved = performance.now();
    stir();
  }
  gallery.addEventListener('pointermove', move, { passive: true });
  gallery.addEventListener('pointerenter', move);
  gallery.addEventListener('pointerleave', function () { P.on = false; S.wake(); });
  /* opening a photo in the viewer puts the torch away */
  gallery.addEventListener('click', function () { P.on = false; S.wake(); });
  /* scrolling with the pointer still on the grid: the page moves under a still pointer */
  var lastClient = null;
  gallery.addEventListener('pointermove', function (e) { lastClient = { x: e.clientX, y: e.clientY }; }, { passive: true });
  window.addEventListener('scroll', function () {
    if (!P.on || !lastClient) return;
    P.x = lastClient.x + window.pageXOffset; P.y = lastClient.y + window.pageYOffset; P.moved = performance.now();
    S.wake();
  }, { passive: true });
})();

/* Experience: milestone pulse. Builds on the scroll-drawn timeline (timeline-draw.js): when the teal line reaches
   a role's dot as you scroll down, a small ring of specks spins out from the dot and fades, like a ripple, in the
   role's discipline colour (its tag) with a few ink specks. The ring stays inside the gap beside the dot and lasts
   under a second. Scroll-driven, so nothing moves on its own; scrolling back up and down again replays a dot
   after two seconds. Watches the dots' classes only, so timeline-draw.js is unchanged.
   Loaded by specks.js; uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  if (!S || !('MutationObserver' in window)) return;
  var C = S.C, list = [];
  S.system({
    step: function () {
      for (var i = list.length - 1; i >= 0; i--) {
        var p = list[i];
        /* outward push that dies away, plus a sideways turn: the ring spirals open and slows */
        p.vx *= 0.9; p.vy *= 0.9;
        var ex = p.x - p.ox, ey = p.y - p.oy, d = Math.sqrt(ex * ex + ey * ey) || 1;
        p.vx += -ey / d * p.spin; p.vy += ex / d * p.spin; p.spin *= 0.94;
        p.x += p.vx; p.y += p.vy; p.age++;
        var left = p.life - p.age;
        p.fade = Math.min(1, left / 22, p.age / 4);
        if (left <= 0) list.splice(i, 1);
      }
      return list.length > 0;
    },
    draw: function (g, ox, oy) { return S.drawAll(g, list, ox, oy); },
    clear: function () { list.length = 0; }
  });

  function ripple(dot) {
    var b = S.box(dot), entry = null;
    /* the dot belongs to the entry level with it: the timeline adds dots in entry order */
    var group = dot.parentNode, dots = group ? [].slice.call(group.querySelectorAll('.tl-dot')) : [];
    var entries = group ? group.querySelectorAll('.entry') : [];
    entry = entries[dots.indexOf(dot)] || null;
    var own = S.discipline(entry) || C.teal;
    var small = window.innerWidth <= 820, n = small ? 9 : 12, v = small ? 1.3 : 1.85;
    for (var i = 0; i < n; i++) {
      var ang = i / n * 6.283 + S.rand(-0.2, 0.2);
      var p = S.speck(b.cx + Math.cos(ang) * 7, b.cy + Math.sin(ang) * 7, Math.random() < 0.7 ? own : C.ink, 0.95);
      var sp = v * S.rand(0.85, 1.15);
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
      p.ox = b.cx; p.oy = b.cy; p.spin = 0.22; p.len = S.rand(3, 7);
      p.life = Math.round(S.rand(38, 52));
      list.push(p);
    }
    S.wake();
  }

  function watch(dot) {
    var last = -1e9, was = dot.classList.contains('is-reached');
    new MutationObserver(function () {
      var now = dot.classList.contains('is-reached');
      if (now && !was && performance.now() - last > 2000) { last = performance.now(); ripple(dot); }
      was = now;
    }).observe(dot, { attributes: true, attributeFilter: ['class'] });
  }

  /* timeline-draw.js may still be adding dots when this loads; pick up any that arrive later too */
  var seen = [];
  function scan() {
    [].forEach.call(document.querySelectorAll('.tl-dot'), function (d) {
      if (seen.indexOf(d) < 0) { seen.push(d); watch(d); }
    });
  }
  scan();
  var tl = document.querySelector('[data-tl-draw]');
  if (tl) new MutationObserver(scan).observe(tl, { childList: true, subtree: true });
})();

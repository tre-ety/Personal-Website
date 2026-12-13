/* Experience: milestone pulse. Builds on the scroll-drawn timeline (timeline-draw.js): when the teal line reaches
   a role's dot as you scroll down, a small ring of specks opens out from the dot and fades, like a ripple. It is
   teal like the dot, with a speck or two of the role's discipline colour (its tag), reaches about 10px from the
   dot's centre (8px on a phone), so it stays in the gap between the dates and the role, and lasts about half a
   second. Only dots on screen ripple: a jump down the page does not spend them out of sight. Scroll-driven, so
   nothing moves on its own; scrolling back up and down again replays a dot after two seconds. Watches the dots'
   classes only, so timeline-draw.js is unchanged. Loaded by specks.js; uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  if (!S || !('MutationObserver' in window)) return;
  var C = S.C, list = [];
  S.system({
    step: function () {
      for (var i = list.length - 1; i >= 0; i--) {
        var p = list[i];
        /* outward push that dies away, plus a slight turn: the ring opens and slows */
        p.vx *= 0.85; p.vy *= 0.85;
        var ex = p.x - p.ox, ey = p.y - p.oy, d = Math.sqrt(ex * ex + ey * ey) || 1;
        p.vx += -ey / d * p.spin; p.vy += ex / d * p.spin; p.spin *= 0.9;
        p.x += p.vx; p.y += p.vy; p.age++;
        var left = p.life - p.age;
        p.fade = Math.min(1, left / 14, p.age / 3);
        if (left <= 0) list.splice(i, 1);
      }
      return list.length > 0;
    },
    draw: function (g, ox, oy) { return S.drawAll(g, list, ox, oy); },
    clear: function () { list.length = 0; }
  });

  function ripple(dot) {
    var r = dot.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;   /* off screen: nothing to see */
    var b = S.box(dot);
    /* the dot belongs to the entry level with it: the timeline adds dots in entry order */
    var group = dot.parentNode, dots = group ? [].slice.call(group.querySelectorAll('.tl-dot')) : [];
    var entries = group ? group.querySelectorAll('.entry') : [];
    var own = S.discipline(entries[dots.indexOf(dot)] || null) || C.teal;
    var small = window.innerWidth <= 820, n = small ? 8 : 10, v = small ? 0.75 : 1.05;
    for (var i = 0; i < n; i++) {
      var ang = i / n * 6.283 + S.rand(-0.15, 0.15);
      var p = S.speck(b.cx + Math.cos(ang) * 3, b.cy + Math.sin(ang) * 3, (i === 2 || i === 7) ? own : C.teal, 0.95);
      var sp = v * S.rand(0.9, 1.1);
      p.vx = Math.cos(ang) * sp; p.vy = Math.sin(ang) * sp;
      p.ox = b.cx; p.oy = b.cy; p.spin = 0.08; p.len = S.rand(2.5, 4);
      p.life = Math.round(S.rand(26, 34));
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

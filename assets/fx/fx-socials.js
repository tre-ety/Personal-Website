/* Get in touch (Socials): send-off. With a mouse, moving onto a channel sends a short stream of specks out of its
   arrow, the way the arrow points (up and out for the networks, straight on for email), like a message leaving.
   Copying a handle or address, by mouse or by touch, throws a small burst of confetti from the Copy button.
   Both last under a second. Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks, box = document.querySelector('.channels');
  if (!S || !box) return;
  var C = S.C, list = [];
  var MIX = [C.teal, C.teal, C.plum, C.amber, C.ink];
  S.system({
    step: function () { return S.fly(list); },
    draw: function (g, ox, oy) { return S.drawAll(g, list, ox, oy); },
    clear: function () { list.length = 0; }
  });

  [].forEach.call(box.querySelectorAll('.channel'), function (ch) {
    var arrow = ch.querySelector('.channel-arrow'), last = -1e9;
    if (!arrow) return;
    /* the email arrow points right; the others point up and to the right */
    var dir = ch.getAttribute('href').indexOf('mailto:') === 0 ? 0 : -Math.PI / 4;
    ch.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || !S.fine.matches || performance.now() - last < 700) return;
      last = performance.now();
      var b = S.box(arrow);
      S.burst(list, b.cx + Math.cos(dir) * 6, b.cy + Math.sin(dir) * 6, {
        n: 11, dir: dir, spread: 0.32, jitter: 2, vmin: 3.2, vmax: 7, gravity: 0, drag: 0.93,
        lmin: 22, lmax: 36, colours: MIX, smin: 4, smax: 9
      });
    });
  });

  /* shared.js marks a successful copy with .is-copied; that is the moment to celebrate */
  [].forEach.call(box.querySelectorAll('.copy-btn'), function (btn) {
    var was = false;
    new MutationObserver(function () {
      var now = btn.classList.contains('is-copied');
      if (now && !was) {
        var b = S.box(btn);
        S.burst(list, b.cx, b.top + 4, {
          n: 18, dir: -Math.PI / 2, spread: 1.1, jitter: 8, vmin: 2.6, vmax: 6, gravity: 0.17, drag: 0.968,
          lmin: 44, lmax: 72, colours: MIX
        });
      }
      was = now;
    }).observe(btn, { attributes: true, attributeFilter: ['class'] });
  });
})();

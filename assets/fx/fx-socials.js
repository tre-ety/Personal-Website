/* Get in touch (Socials): send-off. Following a channel (a click or tap on it) sends a short stream of specks up and
   out of its arrow, like a message leaving, at the moment the visitor actually goes. Email opens the mail app over
   the page, so the stream plays at once; the networks open in a new tab, and the loop pauses while this tab is
   hidden, so the stream plays on when the visitor comes back. The stream stays inside the channel's own row, rising
   steeply enough to pass above the row's Copy button. Copying a handle or address throws a small pop of five specks
   up from the Copy button's right end, clear of its "Copied" label. Both are gone within about half a second; the
   text guard in specks.js keeps them off the words. On narrow screens, where the arrows are hidden, only the Copy
   pop plays. Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks, box = document.querySelector('.channels');
  if (!S || !box) return;
  var C = S.C, list = [];
  var MIX = [C.teal, C.teal, C.plum, C.amber, C.ink];
  S.system({
    step: function () { return S.fly(list); },
    draw: function (g, ox, oy) {
      /* specks with a row stay inside it; the Copy pop is free */
      var rows = [], i;
      for (i = 0; i < list.length; i++) {
        if (!list[i].row) S.drawSpeck(g, list[i], ox, oy);
        else if (rows.indexOf(list[i].row) < 0) rows.push(list[i].row);
      }
      rows.forEach(function (row) {
        S.within(g, S.box(row), 0, ox, oy, function (gg) {
          for (var j = 0; j < list.length; j++) if (list[j].row === row) S.drawSpeck(gg, list[j], ox, oy);
        });
      });
      return list.length;
    },
    clear: function () { list.length = 0; }
  });

  [].forEach.call(box.querySelectorAll('.channel'), function (ch) {
    var arrow = ch.querySelector('.channel-arrow'), row = ch.closest('.channel-row') || ch, last = -1e9;
    if (!arrow) return;
    ch.addEventListener('click', function () {
      if (!arrow.getClientRects().length || performance.now() - last < 700) return;   /* arrow hidden on narrow screens */
      last = performance.now();
      var b = S.box(arrow), start = list.length;
      S.burst(list, b.cx + 2, b.cy - 6, {
        n: 11, dir: -Math.PI / 2 + 0.38, spread: 0.24, jitter: 2, vmin: 2.4, vmax: 4.2, gravity: 0, drag: 0.9,
        lmin: 20, lmax: 30, colours: MIX, smin: 4, smax: 8
      });
      for (var i = start; i < list.length; i++) list[i].row = row;
    });
  });

  /* shared.js marks a successful copy with .is-copied; that is the moment for a small pop */
  [].forEach.call(box.querySelectorAll('.copy-btn'), function (btn) {
    var was = false;
    new MutationObserver(function () {
      var now = btn.classList.contains('is-copied');
      if (now && !was) {
        var b = S.box(btn);
        S.burst(list, b.right - 8, b.top - 2, {
          n: 5, dir: -Math.PI / 2 + 0.3, spread: 0.45, jitter: 3, vmin: 1.8, vmax: 3.2, gravity: 0.08, drag: 0.93,
          lmin: 20, lmax: 30, colours: MIX, smin: 3, smax: 6
        });
      }
      was = now;
    }).observe(btn, { attributes: true, attributeFilter: ['class'] });
  });
})();

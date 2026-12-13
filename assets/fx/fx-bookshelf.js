/* Bookshelf: bookmark. With a mouse, moving onto a book unrolls a short bookmark ribbon of specks down from the
   book's own top rule, near its right edge, inside the empty space above the title: a narrow teal band (two close
   columns of upright dashes) with a forked tail, the way a ribbon hangs out of the top of a book. It unrolls in
   about a tenth of a second and then holds still. Moving off rolls it back up and away, quicker than it came.
   Teal on every list: the brand colours mean disciplines elsewhere, so they are not reused for shelves.
   Mouse only (specks.js does not fetch this on touch screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks, shelf = document.querySelector('[data-shelf]');
  if (!S || !shelf) return;
  var C = S.C, ribbon = [], rolling = [], book = null;

  S.system({
    step: function (now) {
      var busy = false, i, p;
      for (i = 0; i < ribbon.length; i++) {
        p = ribbon[i];
        if (now < p.at) { busy = true; continue; }
        p.fade = Math.min(1, p.fade + 0.34);
        /* a firm, well-damped spring: the ribbon unrolls downwards and stops without a bounce */
        p.vx = (p.vx + (p.tx - p.x) * 0.2) * 0.6;
        p.vy = (p.vy + (p.ty - p.y) * 0.2) * 0.6;
        p.x += p.vx; p.y += p.vy;
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.03 || Math.abs(p.ty - p.y) > 0.2 || p.fade < 1) busy = true;
        else { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; }
      }
      for (i = rolling.length - 1; i >= 0; i--) {
        p = rolling[i];
        p.y += (p.top - p.y) * 0.35; p.fade -= 0.14;   /* back up to the rule, gone in about 120ms */
        if (p.fade <= 0) rolling.splice(i, 1);
      }
      return busy || rolling.length > 0;
    },
    draw: function () { return 0; },
    /* the ribbon hangs in the book's own top padding, clear of its text, so it is drawn after the text guard */
    held: function (g, ox, oy) {
      var i;
      for (i = 0; i < ribbon.length; i++) if (ribbon[i].fade > 0) S.drawSpeck(g, ribbon[i], ox, oy);
      for (i = 0; i < rolling.length; i++) S.drawSpeck(g, rolling[i], ox, oy);
      return ribbon.length + rolling.length;
    },
    clear: function () { ribbon.length = 0; rolling.length = 0; book = null; }
  });

  /* The ribbon: rows 3px apart of two upright dashes 2px apart (one band), then a forked tail. It is as long as the
     space above the title allows (the book's top padding, measured), so it never reaches the words. */
  function unroll(b) {
    var r = S.box(b), t0 = performance.now(), cs = getComputedStyle(b);
    var room = (parseFloat(cs.paddingTop) || 16) + (parseFloat(cs.borderTopWidth) || 0);
    var x = r.right - 14, top = r.top + 1, rows = Math.max(3, Math.floor(room / 3) - 1);
    function add(tx, ty, a, len, k) {
      var p = S.speck(tx, top, C.teal, 0.95);
      p.tx = tx; p.ty = ty; p.top = top; p.len = len; p.a = a; p.va = 0; p.vx = 0; p.vy = 0; p.fade = 0;
      p.at = t0 + k * 12;
      ribbon.push(p);
    }
    for (var i = 0; i < rows; i++) {
      add(x - 1, top + 2 + i * 3, Math.PI / 2, 4, i);
      add(x + 1, top + 2 + i * 3, Math.PI / 2, 4, i);
    }
    /* the fork: the two edges carry on a little and splay, the middle stops */
    var y = top + 2 + rows * 3;
    add(x - 1.8, y, Math.PI / 2 + 0.35, 3.2, rows);
    add(x + 1.8, y, Math.PI / 2 - 0.35, 3.2, rows);
    S.wake();
  }
  function rollUp() {
    ribbon.forEach(function (p) { if (p.fade > 0) rolling.push(p); });
    ribbon.length = 0; book = null;
    S.wake();
  }

  shelf.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var b = e.target.closest && e.target.closest('.book');
    if (b === book) return;
    if (book) rollUp();
    if (!b) return;
    book = b; unroll(b);
  });
  shelf.addEventListener('pointerleave', function () { if (book) rollUp(); });
  /* searching or opening a year moves the books: let the ribbon go rather than leave it hanging in the wrong place */
  shelf.addEventListener('input', function () { if (book) rollUp(); });
  shelf.addEventListener('toggle', function () { if (book) rollUp(); }, true);
  window.addEventListener('resize', function () { if (book) rollUp(); });
})();

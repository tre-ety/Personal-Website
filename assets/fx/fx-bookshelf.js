/* Bookshelf: bookmark. With a mouse, moving onto a book unrolls a bookmark ribbon made of specks from the book's
   top edge, just outside its right side (in the gap between books, clear of the text), with a forked tail.
   Ribbon colour follows the list: teal for "Reading now", plum for "Keep going back to", amber for "Recently
   finished" (and teal anywhere else). Moving off drops the ribbon: its specks tumble and fade like confetti.
   It settles in about half a second and then holds still. Mouse only (specks.js does not fetch this on touch
   screens). Uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks, shelf = document.querySelector('[data-shelf]');
  if (!S || !shelf) return;
  var C = S.C, ribbon = [], loose = [], book = null;
  var BY_LIST = { 'shelf-reading': C.teal, 'shelf-favourites': C.plum, 'shelf-read': C.amber };

  S.system({
    step: function (now) {
      var busy = false;
      for (var i = 0; i < ribbon.length; i++) {
        var p = ribbon[i];
        if (now < p.at) { busy = true; continue; }
        p.fade = Math.min(1, p.fade + 0.2);
        /* a firm, well-damped spring: the ribbon unrolls downwards and stops without a bounce */
        p.vx = (p.vx + (p.tx - p.x) * 0.09) * 0.68;
        p.vy = (p.vy + (p.ty - p.y) * 0.09) * 0.68;
        p.x += p.vx; p.y += p.vy;
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.03 || Math.abs(p.ty - p.y) > 0.3) busy = true;
        else { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; }
      }
      if (S.fly(loose)) busy = true;
      return busy;
    },
    draw: function (g, ox, oy) {
      for (var i = 0; i < ribbon.length; i++) if (ribbon[i].fade > 0) S.drawSpeck(g, ribbon[i], ox, oy);
      return ribbon.length + S.drawAll(g, loose, ox, oy);
    },
    clear: function () { ribbon.length = 0; loose.length = 0; book = null; }
  });

  function colourOf(b) {
    var ul = b.closest('ul');
    return (ul && BY_LIST[ul.getAttribute('aria-labelledby')]) || C.teal;
  }
  /* Rows of short flat dashes 3px apart make the ribbon; the last four rows split in two and spread, for the fork */
  function unroll(b) {
    var r = S.box(b), c = colourOf(b), t0 = performance.now();
    var x = Math.min(r.right + 16, window.pageXOffset + document.documentElement.clientWidth - 12), top = r.top + 1;
    var rows = 15, gap = 3;
    function add(tx, ty, len, a, k) {
      var p = S.speck(tx, top, c, 0.95);
      p.tx = tx; p.ty = ty; p.len = len; p.a = a; p.va = 0; p.vx = 0; p.vy = 0; p.fade = 0;
      p.at = t0 + k * 16;
      ribbon.push(p);
    }
    for (var i = 0; i < rows; i++) add(x, top + 2 + i * gap, 7, 0, i);
    for (var j = 0; j < 4; j++) {
      var y = top + 2 + (rows + j) * gap, spread = 1.9 + j * 0.65, len = 3.2 - j * 0.35;
      add(x - spread, y, len, 0.35, rows + j);
      add(x + spread, y, len, -0.35, rows + j);
    }
    S.wake();
  }
  function drop() {
    ribbon.forEach(function (p) {
      if (p.fade <= 0) return;
      p.vx = S.rand(-1.2, 1.2); p.vy = S.rand(-0.6, 0.8);
      p.g = 0.16; p.drag = 0.975; p.va = S.rand(-0.12, 0.12);
      p.life = Math.round(S.rand(30, 48)); p.age = 0;
      loose.push(p);
    });
    ribbon.length = 0; book = null;
    S.wake();
  }

  shelf.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var b = e.target.closest && e.target.closest('.book');
    if (b === book) return;
    if (book) drop();
    if (!b) return;
    book = b; unroll(b);
  });
  shelf.addEventListener('pointerleave', function () { if (book) drop(); });
  /* searching or opening a year moves the books: let the ribbon go rather than leave it hanging in the wrong place */
  shelf.addEventListener('input', function () { if (book) drop(); });
  shelf.addEventListener('toggle', function () { if (book) drop(); }, true);
  window.addEventListener('resize', function () { if (book) drop(); });
})();

/* Work: results confetti. Each figure in a case's results panel throws a small handful of confetti as it lands:
   the moment its count-up finishes, or when it first comes into view if it has nothing to count ("Mayor of London").
   With a mouse, moving onto a result throws a smaller handful again (at most once a second per figure).
   Colours: the two brand colours the panel is not, plus ink and paper, so the confetti shows on the amber, plum and
   teal panels. The figures themselves are never touched. Loaded by specks.js; uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  if (!S || !('IntersectionObserver' in window)) return;
  var C = S.C, list = [];
  S.system({
    step: function () { return S.fly(list); },
    draw: function (g, ox, oy) { return S.drawAll(g, list, ox, oy); },
    clear: function () { list.length = 0; }
  });

  function pop(f, power) {
    if (!f.el.isConnected || f.el.closest('[hidden]')) return;
    /* aim at the figure's text, not its full-width block */
    var range = document.createRange();
    range.selectNodeContents(f.el);
    var r = range.getBoundingClientRect();
    if (!r.width) return;
    /* fewer and gentler on a phone, where the panel is narrow and two figures share a row */
    if (window.innerWidth <= 820) power *= 0.6;
    var x = r.left + window.pageXOffset + r.width / 2, y = r.top + window.pageYOffset + 6, k = Math.sqrt(power);
    S.burst(list, x, y, {
      n: Math.round(16 * power), dir: -Math.PI / 2, spread: 1.05, jitter: Math.min(14, r.width / 4),
      vmin: 2.6 * k, vmax: 6.4 * k, gravity: 0.12, drag: 0.965, lmin: 42, lmax: 70, colours: f.colours
    });
    f.last = performance.now();
  }

  var figs = [].map.call(document.querySelectorAll('.case .outcome strong'), function (el) {
    var own = S.discipline(el.closest('.case')) || C.amber;
    var ds = el.dataset;
    return {
      el: el,
      colours: C.brand.filter(function (c) { return c !== own; }).concat([C.ink, C.paper]),
      /* a counted figure's true text, as shared.js leaves it once the count-up lands */
      final: ds.count ? (ds.prefix || '') + ds.count + (ds.suffix || '') : null,
      counting: false, done: false, last: -1e9
    };
  });
  if (!figs.length) return;

  figs.forEach(function (f) {
    if (f.final === null) return;
    /* a count-up rewrites the text every frame; the change that restores the true figure is the landing */
    new MutationObserver(function () {
      var t = f.el.textContent;
      if (t !== f.final) { f.counting = true; return; }
      if (f.counting && !f.done) { f.done = true; f.counting = false; pop(f, 1); }
    }).observe(f.el, { childList: true, characterData: true, subtree: true });
  });

  /* Figures with nothing to count (or already counted) pop when they first come well into view. The short wait
     lets shared.js start a count-up first; a counting figure pops on landing instead. */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      var f = figs.filter(function (x) { return x.el === e.target; })[0];
      setTimeout(function () {
        if (f.done || f.counting || (f.final !== null && f.el.textContent !== f.final)) return;
        f.done = true; pop(f, 1);
      }, 250);
    });
  }, { threshold: 1, rootMargin: '0px 0px -12% 0px' });
  figs.forEach(function (f) { io.observe(f.el); });

  /* Mouse only: a smaller handful when the pointer moves onto a result */
  figs.forEach(function (f) {
    var row = f.el.closest('.outcome') || f.el;
    row.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || !S.fine.matches || performance.now() - f.last < 1000) return;
      pop(f, 0.55);
    });
  });
})();

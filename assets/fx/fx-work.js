/* Work: results confetti. When a case's results panel counts up its figures, the first figure to land throws a
   small handful of confetti, once per case: a beat for the numbers, not for every line. Only counted figures
   (data-count) take part; worded results ("Informed", "Mayor of Tower Hamlets") never do. The confetti stays inside the
   panel (clipped to its rounded box), rises about 35px and is gone within about half a second; the text guard in
   specks.js keeps it off the captions. Colours: the two brand colours the panel is not, plus ink and paper, so it
   shows on the amber, plum and teal panels. The figures themselves are never touched.
   Loaded by specks.js; uses window.siteSpecks. */
(function () {
  'use strict';
  var S = window.siteSpecks;
  if (!S || !('IntersectionObserver' in window)) return;
  var C = S.C, list = [];
  S.system({
    step: function () { return S.fly(list); },
    draw: function (g, ox, oy) {
      /* each speck carries its panel; draw panel by panel inside that panel's box */
      var panels = [];
      list.forEach(function (p) { if (panels.indexOf(p.panel) < 0) panels.push(p.panel); });
      panels.forEach(function (el) {
        S.within(g, S.box(el), parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, ox, oy, function (gg) {
          for (var i = 0; i < list.length; i++) if (list[i].panel === el) S.drawSpeck(gg, list[i], ox, oy);
        });
      });
      return list.length;
    },
    clear: function () { list.length = 0; }
  });

  function pop(f) {
    if (!f.el.isConnected || f.el.closest('[hidden]')) return;
    /* aim at the figure's text, not its full-width block */
    var range = document.createRange();
    range.selectNodeContents(f.el);
    var r = range.getBoundingClientRect();
    if (!r.width) return;
    var phone = window.innerWidth <= 820, start = list.length;
    S.burst(list, r.left + window.pageXOffset + r.width / 2, r.top + window.pageYOffset - 2, {
      n: phone ? 9 : 13, dir: -Math.PI / 2, spread: 0.6, jitter: Math.min(8, r.width / 5),
      vmin: phone ? 1.4 : 1.7, vmax: phone ? 2.9 : 3.5, gravity: 0.18, drag: 0.96, lmin: 26, lmax: 38,
      smin: 3, smax: 7, colours: f.colours
    });
    for (var i = start; i < list.length; i++) list[i].panel = f.panel;
  }

  /* one entry per counted figure, grouped by case so each case pops once */
  var figs = [].map.call(document.querySelectorAll('.case .outcome strong[data-count]'), function (el) {
    var kase = el.closest('.case'), own = S.discipline(kase) || C.amber, ds = el.dataset;
    return {
      el: el, kase: kase, panel: el.closest('.outcomes') || kase,
      colours: C.brand.filter(function (c) { return c !== own; }).concat([C.ink, C.paper]),
      /* the figure's true text, as shared.js leaves it once the count-up lands */
      final: (ds.prefix || '') + ds.count + (ds.suffix || ''),
      counting: false
    };
  });
  if (!figs.length) return;
  var popped = [];
  function land(f) {
    if (popped.indexOf(f.kase) >= 0) return;
    popped.push(f.kase);
    pop(f);
  }

  figs.forEach(function (f) {
    /* a count-up rewrites the text every frame; the change that restores the true figure is the landing */
    new MutationObserver(function () {
      if (f.el.textContent !== f.final) { f.counting = true; return; }
      if (f.counting) { f.counting = false; land(f); }
    }).observe(f.el, { childList: true, characterData: true, subtree: true });
  });

  /* A figure that never counts (shared.js skips the count-up when it is already in view, for example) lands when it
     first comes well into view. The short wait lets a count-up start first; a counting figure lands on its own. */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      var f = figs.filter(function (x) { return x.el === e.target; })[0];
      setTimeout(function () {
        if (f.counting || f.el.textContent !== f.final) return;
        land(f);
      }, 250);
    });
  }, { threshold: 1, rootMargin: '0px 0px -12% 0px' });
  figs.forEach(function (f) { io.observe(f.el); });
})();

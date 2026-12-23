/* Which design a visitor sees, and which season it is in London (23 Dec 2026).

   Two designs share the site: the normal one (shared.css as it stands) and the one for the season. Each visit gets one
   of them at random, 50/50 (Miguel, 23 Dec), and keeps it on every page.
   - Normal: nothing is set on <html>, so the page is plain shared.css.
   - Seasonal: data-season="winter|spring|summer|autumn" switches on that season's colours (the SEASONS block at the end
     of shared.css), and data-season-at says how far through the season today is (0 to 1), which assets/fx/street.js,
     loaded from here, uses to draw the street trees as they look this week.
   - The seasons are the Met Office's: they start on 1 December, 1 March, 1 June and 1 September. The date is London's,
     wherever the visitor is.
   - The draw holds for the life of the tab, and is shared with any other tab opened within half an hour of the last
     page, so opening links in new tabs does not mix the two.
   - To look at one yourself, add to any address: ?season=normal, ?season=today (what the seasonal half sees now), or
     ?season=winter, spring, summer or autumn (the middle of that season). It holds for that tab. ?season=auto forgets
     it and draws again.
   - Loaded in <head> without defer, after shared.css and before transition.js, on every page with the top bar, so the
     colours are right in the first frame. If it never runs, or the browser keeps nothing, the design is the normal one.
   Lyrical (/lyrical/) does not load it. */
(function () {
  'use strict';
  var doc = document.documentElement, NAMES = ['winter', 'spring', 'summer', 'autumn'];

  function today() {   /* [year, month 1 to 12, day] in London */
    var now = new Date();
    try {
      var got = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: 'numeric', day: 'numeric' })
        .formatToParts(now).forEach(function (p) { got[p.type] = +p.value; });
      if (got.year && got.month && got.day) return [got.year, got.month, got.day];
    } catch (e) {}
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  }

  var d = today(), i = Math.floor(d[1] % 12 / 3);                     /* 12, 1, 2 are 0 (winter); 3, 4, 5 are 1 … */
  var year = i === 0 && d[1] !== 12 ? d[0] - 1 : d[0], first = (i * 3 + 11) % 12;   /* the month it began, 0 to 11 */
  var start = Date.UTC(year, first, 1), end = Date.UTC(year, first + 3, 1);
  var name = NAMES[i], at = (Date.UTC(d[0], d[1] - 1, d[2]) - start) / (end - start);

  /* The design: a preview if one was asked for, else this visit's draw, else a new draw */
  var DRAWS = ['normal', 'today'], look = 'normal';
  try {
    var ss = window.sessionStorage, ls = window.localStorage, HALF_HOUR = 18e5;
    var ask = (/[?&]season=([a-z]+)/.exec(location.search) || [])[1];
    if (ask === 'auto') { ss.removeItem('season'); ss.removeItem('design'); ls.removeItem('design'); }
    else if (NAMES.concat(DRAWS).indexOf(ask) > -1) ss.setItem('season', ask);
    var preview = ss.getItem('season'), drawn = ss.getItem('design');
    if (NAMES.concat(DRAWS).indexOf(preview) > -1) look = preview;
    else {
      if (DRAWS.indexOf(drawn) < 0) {
        var last = (ls.getItem('design') || '').split(' '), age = Date.now() - last[1];   /* another tab of this visit */
        drawn = DRAWS.indexOf(last[0]) > -1 && age >= 0 && age < HALF_HOUR ? last[0] : DRAWS[Math.random() < 0.5 ? 0 : 1];
        ss.setItem('design', drawn);
      }
      ls.setItem('design', drawn + ' ' + Date.now());
      look = drawn;
    }
  } catch (e) { look = 'normal'; }
  if (NAMES.indexOf(look) > -1) { name = look; at = 0.5; }

  /* The jm mark in the browser tab, the footer and the colophon takes the design's colours */
  var mark = '/assets/mark/' + (look === 'normal' ? 'normal' : name) + '.svg', tab = document.querySelector('link[rel="icon"]');
  if (tab) tab.href = mark;
  document.addEventListener('DOMContentLoaded', function () {
    [].forEach.call(document.querySelectorAll('img[src="/assets/favicon.svg"]'), function (m) { m.src = mark; });
  });
  if (look === 'normal') return;

  doc.setAttribute('data-season', name);
  doc.setAttribute('data-season-at', at.toFixed(3));

  /* The phone's browser bar matches the season's paper */
  var paper = getComputedStyle(doc).getPropertyValue('--bg').trim(), bar = document.querySelector('meta[name="theme-color"]');
  if (paper && bar) bar.setAttribute('content', paper);

  /* The street trees are decoration, so they wait until the page itself has loaded. The one exception is a page
     arrived at through the black hole (transition.js), which is rebuilt from its own picture and needs them in it. */
  function trees() {
    var s = document.createElement('script');
    s.src = '/assets/fx/street.js?v=2';
    s.async = true;
    document.head.appendChild(s);
  }
  var jump = false;
  try { jump = !!window.sessionStorage.getItem('bh-jump'); } catch (e) {}
  if (jump) trees(); else window.addEventListener('load', trees);
})();

/* Which season it is in London (23 Dec 2026). Sets data-season="winter|spring|summer|autumn" on <html>, which switches
   the season's colours on (the SEASONS block at the end of shared.css), and data-season-at, how far through the season
   today is (0 to 1), which assets/fx/street.js uses to draw the street trees as they look this week. It also loads
   that file.

   - Seasons are the Met Office's: they start on 1 December, 1 March, 1 June and 1 September. The date is London's,
     wherever the visitor is.
   - To look at another season: add ?season=winter, spring, summer or autumn to any address. It holds for that tab, so
     the links keep it, and shows the middle of the season. ?season=auto goes back to today.
   - Loaded in <head> without defer, after shared.css and before transition.js, on every page with the top bar, so the
     colours are right in the first frame. If it never runs, the page keeps the plain colours of shared.css.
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

  try {
    var ask = (/[?&]season=([a-z]+)/.exec(location.search) || [])[1], ss = window.sessionStorage;
    if (ask === 'auto') ss.removeItem('season');
    else if (NAMES.indexOf(ask) > -1) ss.setItem('season', ask);
    var held = ss.getItem('season');
    if (NAMES.indexOf(held) > -1) { name = held; at = 0.5; }
  } catch (e) {}

  doc.setAttribute('data-season', name);
  doc.setAttribute('data-season-at', at.toFixed(3));

  /* The phone's browser bar matches the season's paper */
  var paper = getComputedStyle(doc).getPropertyValue('--bg').trim(), bar = document.querySelector('meta[name="theme-color"]');
  if (paper && bar) bar.setAttribute('content', paper);

  /* The street trees are decoration, so they wait until the page itself has loaded. The one exception is a page
     arrived at through the black hole (transition.js), which is rebuilt from its own picture and needs them in it. */
  function trees() {
    var s = document.createElement('script');
    s.src = '/assets/fx/street.js?v=1';
    s.async = true;
    document.head.appendChild(s);
  }
  var jump = false;
  try { jump = !!window.sessionStorage.getItem('bh-jump'); } catch (e) {}
  if (jump) trees(); else window.addEventListener('load', trees);
})();

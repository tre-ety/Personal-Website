/* Listening page: most played, and the parts you can play with (how far would it get you, drop the needle, which have I
   played more, a year at a time, what it adds up to, which songs make the cut, is your name in there, could we share a
   car). Needs music.js first, for its helpers (window.siteMusic).
   Live lists come from the music Worker. Everything since 2016 comes from listening-all-time.json, listening-play.json
   and listening-words.json: totals only, worked out from my Spotify history file by _not-for-repo/tools/all_time_stats.py, because Spotify's own API stops
   at about a year. Every number in a sentence below is worked out from those files, so new ones update them all. */
(function () {
  'use strict';
  var M = window.siteMusic;
  if (!M) return;
  var el = M.el, link = M.link, art = M.art;
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return [].slice.call((root || document).querySelectorAll(s)); };

  function num(n) { return Math.round(n).toLocaleString('en-GB'); }
  function count(n, word) { return num(n) + ' ' + word + (Math.round(n) === 1 ? '' : 's'); }
  function duration(minutes) {
    var h = Math.floor(minutes / 60), m = Math.round(minutes - h * 60);
    if (m === 60) { h++; m = 0; }
    return [h ? count(h, 'hour') : '', m ? count(m, 'minute') : ''].filter(Boolean).join(' ');
  }
  function calm() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    try { return sessionStorage.getItem('bh-still') === '1'; } catch (e) { return false; }   /* Pause motion, for the visit */
  }
  /* A row of chips where one is always on. `pick` gets the chip's value. */
  function chips(bar, pick) {
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]');
      if (!b || !bar.contains(b)) return;
      $$('button[data-v]', bar).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      pick(b.dataset.v);
    });
  }
  function chosen(bar) { return $('[aria-pressed="true"]', bar).dataset.v; }
  /* The 160 px copy of a Spotify artist photo, for one shown small; falls back to the 320 px one */
  function small(img, src) {
    if (!/ab67616100005174/.test(src || '')) return img;
    img.onerror = function () { img.onerror = null; img.src = src; };
    img.src = src.replace('ab67616100005174', 'ab6761610000f178');
    return img;
  }
  /* The 640 px copy of a Spotify cover, for the one shown large; falls back to the 300 px one */
  function large(img, src) {
    if (!/ab67616d00001e02/.test(src || '')) return img;
    img.onerror = function () { img.onerror = null; img.src = src; };
    img.src = src.replace('ab67616d00001e02', 'ab67616d0000b273');
    return img;
  }

  /* ---------- Key words, underlined in pen ----------
     The song, the place and the figure in each sentence get the stroke that Writing's titles get
     (assets/fx/fx-writing.js): 2px dashes in ink with a few in teal, written left to right as each slides a few pixels
     into place, then still. Here it is always on, on phones too, because these words are not links to hover. It is drawn
     on a canvas of the sentence's own, in the clear band under the letters. key('...') marks a word; pen(p) gives back
     the function that writes a sentence into p, from strings and nodes. */
  function key(s) { return '\u0001' + s + '\u0002'; }
  function pen(p) {
    var cv = el('canvas', 'pen'), g = cv.getContext('2d'), PAD = 8, seen = false, marks = [], raf = 0, wide = 0, thick = 2;
    cv.setAttribute('aria-hidden', 'true');
    function lay(write) {
      if (!seen) return;
      if (cv.parentNode !== p) p.appendChild(cv);
      var box = p.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), cs = getComputedStyle(p);
      var size = parseFloat(cs.fontSize), k = Math.max(1, Math.sqrt(size / 27)), teal = cs.getPropertyValue('--lead-ink').trim();
      wide = p.clientWidth; thick = 2 * k; marks = [];
      cv.style.width = wide + PAD * 2 + 'px'; cv.style.height = p.clientHeight + PAD * 2 + 'px';
      cv.width = Math.round((wide + PAD * 2) * dpr); cv.height = Math.round((p.clientHeight + PAD * 2) * dpr);
      g.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
      $$('.key', p).forEach(function (word) {
        var ink = getComputedStyle(word).color;
        [].forEach.call(word.getClientRects(), function (r) {
          if (r.width < 5) return;
          var n = Math.max(2, Math.round(r.width / (5 * k))), step = r.width / n;
          for (var i = 0; i < n; i++) marks.push({
            to: r.left - box.left + step * (i + 0.5), y: r.bottom - box.top + 0.5 - Math.max(0, size - 27) * 0.05,
            half: (2 + Math.random() * 0.75) * k, tilt: (Math.random() - 0.5) * 0.08, ink: Math.random() < 0.78 ? ink : teal, v: 0
          });
        });
      });
      var t = performance.now(), gap = Math.min(5, 600 / marks.length);
      marks.forEach(function (m, i) { m.x = write ? m.to - 6 : m.to; m.fade = write ? 0 : 1; m.at = write ? t + i * gap : 0; });
      cancelAnimationFrame(raf); step(t);
    }
    function step(now) {
      var busy = false;
      g.clearRect(-PAD, -PAD, wide + PAD * 2, cv.height);
      g.lineCap = 'round'; g.lineWidth = thick;
      marks.forEach(function (m) {
        if (now < m.at) { busy = true; return; }
        m.fade = Math.min(1, m.fade + 0.25); m.v = (m.v + (m.to - m.x) * 0.2) * 0.6; m.x += m.v;
        if (m.fade < 1 || Math.abs(m.v) > 0.03 || Math.abs(m.to - m.x) > 0.2) busy = true; else { m.x = m.to; m.v = 0; }
        var dx = Math.cos(m.tilt) * m.half, dy = Math.sin(m.tilt) * m.half;
        g.globalAlpha = 0.9 * m.fade; g.strokeStyle = m.ink;
        g.beginPath(); g.moveTo(m.x - dx, m.y - dy); g.lineTo(m.x + dx, m.y + dy); g.stroke();
      });
      if (busy) raf = requestAnimationFrame(step);
    }
    var io = new IntersectionObserver(function (es) {   /* written when it is first read, not before */
      if (!es[0].isIntersecting) return;
      io.disconnect(); seen = true; lay(!calm());
    }, { threshold: 0.6 });
    io.observe(p);
    new ResizeObserver(function () { if (p.clientWidth !== wide) lay(false); }).observe(p);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lay(false); });
    return function (parts) {
      parts = [].concat(parts);
      if (parts.length === 1 && p.textContent === parts[0].replace(/[\u0001\u0002]/g, '')) return;   /* the same words again would be read out again */
      p.textContent = '';
      parts.forEach(function (part) {
        if (typeof part !== 'string') { p.appendChild(part); return; }
        part.split(/[\u0001\u0002]/).forEach(function (s, i) { if (s) p.appendChild(i % 2 ? el('span', 'key', s) : document.createTextNode(s)); });
      });
      lay(!calm());
    };
  }

  function file(name) { return fetch('/' + name + '.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  var allTime = null;
  function history() { return allTime || (allTime = file('listening-all-time')); }

  /* ---------- Most played: a wall of covers and a line-up ---------- */
  (function () {
    var box = $('[data-top]'), bar = $('[data-top-ranges]');
    if (!box) return;
    var memo = {}, wanted = '';
    function plays(it) { return it.plays ? el('span', 'plays', count(it.plays, 'play')) : null; }   /* all time only: Spotify's API gives no counts */
    function add(parent, child) { if (child) parent.appendChild(child); return parent; }
    function draw(d) {
      box.textContent = '';
      box.setAttribute('aria-busy', 'false');
      if (!d.tracks.length && !d.artists.length) { M.setStatus(box, 'Not enough listening in this window yet.'); return; }
      box.appendChild(el('h3', 'sr-only', 'Tracks'));
      var wall = el('ol', 'wall');
      d.tracks.slice(0, 10).forEach(function (t, i) {
        var li = el('li'), src = t.album && t.album.image, img = art(src, 'wall-art', i ? 300 : 640);
        li.appendChild(i ? img : large(img, src));
        var text = el('div', 'wall-text');
        text.appendChild(link(t.url, 'wall-name', t.name));
        var by = el('p', 'wall-by'); by.appendChild(M.names(t.artists)); text.appendChild(by);
        li.appendChild(add(text, plays(t)));
        wall.appendChild(li);
      });
      box.appendChild(wall);
      box.appendChild(el('h3', 'lineup-h', 'Artists, headliner first'));
      var bill = el('ol', 'lineup');
      d.artists.slice(0, 10).forEach(function (a, i) {
        var li = el('li', i < 1 ? 'b1' : i < 3 ? 'b2' : i < 6 ? 'b3' : '');
        li.appendChild(link(a.url, '', a.name)); bill.appendChild(add(li, plays(a)));
        if (i === 0 || i === 2 || i === 5) { var end = el('li', 'row-end'); end.setAttribute('aria-hidden', 'true'); bill.appendChild(end); }
      });
      box.appendChild(bill);
    }
    function load(range) {
      var past = range === 'all_time';
      wanted = range;
      box.setAttribute('aria-busy', 'true');
      (memo[range] || (memo[range] = past ? history() : M.get('/top?range=' + range))).then(function (d) {
        if (wanted === range) draw(d);   /* a slow answer never lands under another chip */
      }, function () {
        delete memo[range];
        if (past) allTime = null;
        if (wanted !== range) return;
        M.setStatus(box, past ? 'The all-time figures did not load. Refresh the page to try again.' : M.OFFLINE);
        box.setAttribute('aria-busy', 'false');
      });
    }
    chips(bar, load);
    load(chosen(bar));
  })();

  /* ---------- Lyrics I keep pulling up ----------
     The songs whose words I had up most on my lyrics screen, counted once a play by the music Worker (18 Dec 2026).
     The section stays hidden until the Worker has at least three and one has been read more than another (a list of
     songs all read once ranks nothing), and whenever it does not answer. */
  (function () {
    var box = $('[data-lyrics-top]');
    if (!box) return;
    M.get('/lyrical/top').then(function (d) {
      if (!d.tracks || d.tracks.length < 3 || d.tracks.every(function (t) { return t.reads === d.tracks[0].reads; })) return;
      var ol = el('ol', 'rank rank-tracks rank-lyrics');
      ol.style.setProperty('--half', Math.ceil(d.tracks.length / 2));   /* two columns on a laptop, read downwards */
      d.tracks.forEach(function (t) {
        var li = el('li');
        li.appendChild(art(t.album && t.album.image, 'rank-art', 56));
        var body = el('div', 'rank-text');
        body.appendChild(link(t.url, 'rank-name', t.name));
        var by = el('p', 'rank-by'); by.appendChild(M.names(t.artists || [])); body.appendChild(by);
        li.appendChild(body);
        li.appendChild(el('span', 'rank-n', t.reads === 1 ? 'once' : t.reads === 2 ? 'twice' : t.reads + ' times'));
        ol.appendChild(li);
      });
      if (d.since) $('[data-lyrics-since]', box).textContent = new Date(d.since + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
      $('[data-lyrics-list]', box).appendChild(ol);
      box.hidden = false;
    }, function () { /* the Worker is down: the section stays hidden */ });
  })();

  /* ---------- Everything since 2016 ---------- */
  if (calm()) document.documentElement.classList.add('is-calm');
  var routes = file('listening-map');
  routes.catch(function () {});   /* dealt with below, once the totals are in */
  function after(work) { return new Promise(function (ok, no) { setTimeout(function () { try { ok(work()); } catch (e) { no(e); } }, 0); }); }   /* each part in a task of its own, so a tap never waits for all of them */
  history().then(function (d) {
    facts(d);
    routes.then(function (map) { return after(function () { howFar(d, map); }); }).catch(function () { $('[data-run]').closest('section').hidden = true; });   /* no map, no journey */
    return after(function () { years(d); }).then(function () { return after(function () { pairs(d); addsUp(d); }); }).then(function () { near(d); });
  }).catch(function () {
    $$('[data-history], [data-more]').forEach(function (s) { s.hidden = true; });   /* no file: the page keeps the live parts */
  });
  function near(d) {   /* the second file is fetched once, when the first part that needs it is a screen or so away */
    var parts = $$('[data-more]'), io = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      file('listening-play').then(function (p) {
        return after(function () { needle(p, d); }).then(function () { return after(function () { cut(p, d); car(p, d); }); });
      }).catch(function () { parts.forEach(function (s) { s.hidden = true; }); });
    }, { rootMargin: '900px 0px' });
    parts.forEach(function (s) { io.observe(s); });
  }

  function facts(d) {
    function date(iso, o) { o.month = 'long'; o.year = 'numeric'; o.timeZone = 'Europe/London'; return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', o); }
    $('[data-totals]').textContent = count(d.hours, 'hour') + ', ' + count(d.plays, 'play') + ' and ' + count(d.artistCount, 'artist') + ' since ' + date(d.from, {}) + '. In other words:';
    $('[data-to]').textContent = date(d.to, { day: 'numeric' });
    $('[data-v="days"]').textContent = 'In days of ' + d.topArtist.name;
  }

  /* ---------- How far would it get you? ----------
     London to Cebu and back again until the music runs out, on a globe of specks. Every way of travelling follows a
     real route, held in listening-map.json with the land around it (made by _not-for-repo/tools/listening_map/):
     main roads and sea crossings for walking, running and cycling, a cargo ship's lane for the boat, and the one-stop
     flight through Hong Kong for the plane. */
  function howFar(d, map) {
    var box = $('[data-run]'), canvas = $('.run-map canvas', box), say = $('[data-run-say]', box), odo = $('[data-run-km]', box), note = $('[data-run-note]', box);
    var EARTH = 6371, RAD = Math.PI / 180;
    var MODE = {   /* km/h: a brisk walk, an easy run, a steady ride, a cargo ship at 16 knots, a jet at cruising height */
      Walk: { speed: 5, on: 'foot' }, Run: { speed: 10, on: 'foot' }, Cycle: { speed: 20, on: 'foot' },
      Sail: { speed: 30, on: 'boat' }, Fly: { speed: 900, on: 'plane' }
    };
    var NOTE = {
      foot: ' km of real main roads, with a boat wherever the land runs out, from the Channel to the Camotes Sea. Laps of the deck count; sleep and closed borders are ignored.',
      boat: ' km along the lane cargo ships use, through Gibraltar, Suez and Singapore at 16 knots.',
      plane: ' km on the usual one-stop flight, through Hong Kong and clear of Russian airspace. Changing planes isn\'t counted.'
    };
    var loud = d.years.reduce(function (a, b) { return b.hours > a.hours ? b : a; }), first = d.years[0].year;
    var FUEL = {
      song: { h: d.topSong.hours, label: d.topSong.name, kind: 'Top song, ', why: 'I\'ve played my top song, ' + key(d.topSong.name) + ',' },
      artist: { h: d.topArtist.hours, label: d.topArtist.name, kind: 'Top artist, ', why: 'I\'ve played my top artist, ' + key(d.topArtist.name) + ',' },
      year: { h: loud.hours, label: String(loud.year), kind: 'Top year, ', why: 'I had music on in ' + key(loud.year) },
      all: { h: d.hours, label: 'Everything', kind: '', why: 'I\'ve had music on since ' + key(first) }
    };
    var fuelBar = $('[data-run-fuel]', box), modeBar = $('[data-run-mode]', box), tell = pen(say);
    $$('button', fuelBar).forEach(function (b) {
      var f = FUEL[b.dataset.v];
      b.textContent = f.label + ' ';
      b.appendChild(el('span', 'n', f.kind + num(f.h) + '\u00a0h'));
    });

    function vec(lat, lon) { var c = Math.cos(lat * RAD); return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function apart(a, b) { return Math.acos(Math.min(1, dot(a, b))); }
    function unit(a) { var l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l]; }
    function between(a, b, t) {
      var w = apart(a, b); if (w < 1e-7) return a;
      var p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w);
      return [p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2]];
    }

    /* ---- the routes ---- */
    function wider(cap, p) {   /* the smallest circle on the globe that holds a circle and one more point */
      var a = apart(cap.c, p);
      return a <= cap.r ? cap : { c: between(cap.c, p, (a - cap.r) / 2 / a), r: (a + cap.r) / 2 };
    }
    function route(r) {
      var P = [], K = [], CAPS = [];
      for (var i = 0; i < r.pts.length; i += 3) {
        var p = vec(r.pts[i + 1] / 100, r.pts[i] / 100), km = r.pts[i + 2], n = i ? Math.ceil(apart(P[P.length - 1], p) / 0.03) : 1, a = P[P.length - 1], ka = K[K.length - 1];
        for (var s = 1; s <= n; s++) { P.push(n > 1 ? between(a, p, s / n) : p); K.push(n > 1 ? ka + (km - ka) * s / n : km); }   /* long legs curve with the globe */
      }
      P.forEach(function (p, i) { CAPS.push(i ? wider(CAPS[i - 1], p) : { c: p, r: 0 }); });
      return { P: P, K: K, caps: CAPS, km: r.km, places: r.places, sea: r.sea || [], stops: r.stops.map(function (s) { return { name: s[0], p: vec(s[2] / 100, s[1] / 100), a: 0 }; }) };
    }
    var ROUTE = { foot: route(map.foot), boat: route(map.boat), plane: route(map.plane) }, way = ROUTE.foot;
    var DOVER = map.foot.sea[0][0], CALAIS = map.foot.sea[0][1];
    function index(km) { var a = 0, b = way.K.length - 2; while (a < b) { var m = (a + b + 1) >> 1; if (way.K[m] <= km) a = m; else b = m - 1; } return a; }
    function point(km) { var i = index(km); return between(way.P[i], way.P[i + 1], Math.min(1, (km - way.K[i]) / (way.K[i + 1] - way.K[i]))); }
    function place(km) { return way.places.filter(function (p) { return p[0] <= km; }).pop()[1].replace(/^(the )?(.*)$/, function (all, the, name) { return (the || '') + key(name); }); }

    var NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
    function times(n) { return n === 1 ? '' : ' ' + key(n === 2 ? 'twice' : num(n) + ' times'); }
    var CEBU = key('Cebu') + ', where I\'m from, ';
    function outcome(verb, km, speed) {
      var laps = Math.floor(km / way.km), rest = km - laps * way.km, trips = Math.floor(laps / 2);
      var spare = Math.round(rest / speed * 60), close = spare < 60 ? 'with ' + key(count(spare, 'minute')) + ' to spare.' : '';
      if (!laps) {
        if (way === ROUTE.foot && km < DOVER) return 'you\'d still be in ' + place(km) + ', ' + key(num(DOVER - km) + ' km') + ' short of the sea.';
        if (way === ROUTE.foot && km < CALAIS) return 'you\'d get from London into the ' + key('English Channel') + ', ' + key(num(CALAIS - km) + ' km') + ' short of France.';
        return 'you\'d get from London as far as ' + place(km) + '.';
      }
      if (laps % 2) {
        var home = close || 'and get as far as ' + place(way.km - rest) + ' on the way home.';
        return trips ? 'you\'d ' + verb + ' to ' + CEBU + 'and back' + times(trips) + ', reach Cebu once more ' + home
          : 'you\'d reach ' + CEBU + home;
      }
      var short = way.km - rest;
      return 'you\'d ' + verb + ' to ' + CEBU + 'and back' + times(trips) + (close ? ' ' + close :
        ', then ' + (short < 100 ? 'fall ' + key(num(short) + ' km') + ' short of Cebu' : 'get as far as ' + place(rest)) + ' on the ' + (NTH[trips + 1] || 'next') + ' go.');
    }

    /* ---- the land: three grids of land or sea, coarse for the world, finer for Europe, finest round the Channel ---- */
    var DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', VALUE = {};
    DIGITS.split('').forEach(function (c, i) { VALUE[c] = i; });
    map.land.forEach(function (m) {   /* run lengths, sea first; a digit of 32 or more means the number carries on */
      var on = new Uint8Array(m.w * m.h), at = 0, fill = 0, n = 0, shift = 0;
      for (var i = 0; i < m.runs.length; i++) {
        var v = VALUE[m.runs[i]]; n |= (v & 31) << shift; shift += 5;
        if (v < 32) { if (fill) on.fill(1, at, at + n); at += n; fill ^= 1; n = shift = 0; }
      }
      m.on = on;
    });
    var css = getComputedStyle(document.documentElement);
    function token(n) { return css.getPropertyValue(n).trim(); }
    var INK = token('--ink'), TEAL = token('--lead'), PLUM = token('--plum'), PAPER = token('--bg');
    var g = canvas.getContext('2d'), W = 0, H = 0, DPR = 1;
    var under = document.createElement('canvas'), ug = under.getContext('2d', { willReadFrequently: true }), drawn = '';   /* the land, kept while the view stands still */
    var sheet = null, dots = null, BLANK = 0;   /* its pixels: always teal, only how solid each one is changes */
    (function () { ug.fillStyle = TEAL; ug.fillRect(0, 0, 1, 1); var c = ug.getImageData(0, 0, 1, 1).data; BLANK = c[2] << 16 | c[1] << 8 | c[0]; })();
    var cam = { c: way.P[0], lr: 9 }, view = { c: way.P[0], lr: 9 }, km = 0, pos = 0, dragged = false;
    var grid = null, last = null, mix = 1;   /* how fine the specks are, and the change from one fineness to the next */

    function step(a, x, y) { x = Math.max(0, Math.min(1, (a - x) / (y - x))); return x * x * (3 - 2 * x); }
    /* where to look from, and how close, to fit the way travelled so far */
    function aim(total) {
      var to = Math.min(total, way.km), cap = wider(way.caps[index(to)], point(to)), S = Math.min(W, H);
      view.c = cap.c;
      var fit = 0.37 / Math.sin(Math.min(Math.PI / 2, Math.max(cap.r, 0.018)));
      view.lr = Math.log(S * Math.min(fit, Math.max(0.46, 0.46 + (fit - 0.68) * 1.7)));   /* once the ball nearly fits, show the whole of it */
    }
    function axes(c) { var e = unit([-c[1], c[0], 0]); return { e: e, n: [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]] }; }

    /* Specks sit on rows of latitude, evenly spaced and fixed to the ground. Fineness goes up in steps of root two, so
       the gaps on screen stay about the same however close the view is, and only what is in view is worked out. They are
       painted pixel by pixel: thousands of short round strokes a frame are too slow for a phone. */
    function specks(level, alpha) {
      var R = Math.exp(cam.lr), c = cam.c, gap = Math.pow(2, -level / 2), px = R * gap * RAD;
      var la0 = Math.asin(c[2]), lo0 = Math.atan2(c[1], c[0]) / RAD, s0 = Math.sin(la0), c0 = Math.cos(la0);
      var seen = Math.asin(Math.min(0.9992, Math.sqrt(W * W + H * H) / 2 / R)), cx = W / 2, cy = H / 2, long = px * 0.56, thick = Math.min(1, px * 0.16);
      var top = Math.min(89, (la0 + seen) / RAD), j = Math.max(Math.ceil(-83 / gap), Math.ceil((la0 - seen) / RAD / gap));
      for (; j * gap <= top; j++) {
        var lat = j * gap, sl = Math.sin(lat * RAD), cl = Math.cos(lat * RAD), n = Math.max(1, Math.round(360 * cl / gap)), turn = 360 / n;
        var reach = Math.sin(seen) / cl, half = Math.abs(la0) + seen > Math.PI / 2 || reach >= 1 ? 180 : Math.asin(reach) / RAD + turn;
        var off = j & 1 ? 0.5 : 0, i = Math.ceil((lo0 - half) / turn - off), end = half === 180 ? i + n : Math.floor((lo0 + half) / turn - off) + 1;
        var maps = map.land.filter(function (m) { m.row = Math.floor((lat - m.la) / m.step); return m.row >= 0 && m.row < m.h; });
        var o = ((i + off) * turn - lo0) * RAD, so = Math.sin(o), co = Math.cos(o), st = Math.sin(turn * RAD), ct = Math.cos(turn * RAD);
        for (; i < end; i++) {
          var sin = so, cos = co; so = sin * ct + cos * st; co = cos * ct - sin * st;
          var z = sl * s0 + cl * cos * c0;
          if (z < 0.05) continue;
          var x = cx + R * cl * sin, y = cy - R * (sl * c0 - cl * cos * s0);
          if (x < -8 || y < -8 || x > W + 8 || y > H + 8) continue;
          var lon = (i + off) * turn, on = 0;
          if (lon > 180) lon -= 360; else if (lon < -180) lon += 360;
          for (var k = 0; k < maps.length; k++) {   /* the finest grid that covers this spot */
            var m = maps[k], col = Math.floor((lon - m.lo) / m.step);
            if (col >= 0 && col < m.w) { on = m.on[m.row * m.w + col]; break; }
          }
          /* short dashes of mixed length, as on the homepage, fainter towards the edge of the ball */
          if (on) dash(x * DPR, y * DPR, long * (0.5 + ((i * 7 + j * 3) % 10 + 10) % 10 / 10) / 2 * DPR, thick * DPR, alpha * 255 * Math.max(0.3, Math.min(0.85, z * 1.25)));
        }
      }
    }
    function dash(x, y, half, r, a) {   /* a short line with round ends, smooth at the edges */
      var w = under.width, h = under.height;
      for (var v = Math.max(0, Math.floor(y - r)), last = Math.min(h - 1, Math.floor(y + r)); v <= last; v++) {
        var cover = Math.min(v + 1, y + r) - Math.max(v, y - r), dy = Math.min(r, Math.abs(v + 0.5 - y)), l = half + Math.sqrt(r * r - dy * dy) * 0.9;
        for (var u = Math.max(0, Math.floor(x - l)), stop = Math.min(w - 1, Math.floor(x + l)); u <= stop; u++) {
          var q = v * w + u, solid = a * cover * Math.min(1, u + 1 - x + l, x + l - u);
          if (solid > dots[q] >>> 24) dots[q] = BLANK | solid << 24;
        }
      }
    }
    function ground() {
      var want = Math.floor(2 * Math.log(Math.exp(cam.lr) * RAD / Math.max(4.6, Math.min(5.6, W * 0.0125))) / Math.LN2);
      if (grid === null) grid = want;
      if (want !== grid && mix >= 1) { last = grid; grid = want; mix = 0; }
      var key = [cam.lr.toFixed(5), cam.c.map(function (x) { return x.toFixed(6); }), W, H, grid, mix].join();
      if (key === drawn) return;
      drawn = key;
      dots.fill(BLANK);
      if (mix < 1) specks(last, 1 - mix);
      specks(grid, mix);
      ug.putImageData(sheet, 0, 0);
    }

    function draw() {
      if (!W) return;
      ground();
      var R = Math.exp(cam.lr), c = cam.c, ax = axes(c), e = ax.e, n = ax.n, cx = W / 2, cy = H / 2;
      function put(p) { return { x: cx + R * dot(p, e), y: cy - R * dot(p, n), z: dot(p, c) }; }
      g.clearRect(0, 0, W, H);
      var ball = 1 - step(cam.lr, Math.log(W * 0.5), Math.log(W * 0.72));
      if (ball > 0) {   /* the sea: a pale disc that comes in as the view pulls out, so the globe reads as a ball */
        g.globalAlpha = ball; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = PAPER; g.fill();
      }
      g.globalAlpha = 1; g.drawImage(under, 0, 0, W, H);

      function piece(from, to) {
        g.beginPath();
        var down = false;
        function go(p) { p = put(p); if (p.z < 0) { down = false; return; } if (down) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); down = true; }
        go(point(from));
        for (var i = index(from) + 1; i < way.K.length && way.K[i] < to; i++) if (way.K[i] > from) go(way.P[i]);
        go(point(to)); g.stroke();
      }
      function trace(from, to, colour, width, alpha) {   /* land in a line, a crossing in dots, as on a paper map */
        g.globalAlpha = alpha; g.strokeStyle = colour; g.lineWidth = width; g.lineJoin = g.lineCap = 'round';
        var at = from;
        way.sea.forEach(function (s) {
          var a = Math.max(at, s[0]), b = Math.min(to, s[1]);
          if (a >= b) return;
          if (a > at) piece(at, a);
          g.setLineDash([0.1, Math.max(4, width * 2.2)]); piece(a, b); g.setLineDash([]);
          at = b;
        });
        if (to > at) piece(at, to);
      }
      var laps = Math.floor(pos / way.km), rest = pos - laps * way.km, here = laps % 2 ? way.km - rest : rest;
      if (laps) trace(0, way.km, PLUM, 5, 0.45);   /* a finished crossing */
      else trace(0, way.km, INK, 1.5, 0.45);
      if (rest > 0.5) trace(laps % 2 ? here : 0, laps % 2 ? way.km : here, PLUM, 3, 1);

      function dotAt(p, r, fill, alpha) {
        g.globalAlpha = alpha; g.beginPath(); g.arc(p.x, p.y, r + 2, 0, 7); g.fillStyle = PAPER; g.fill();
        g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = fill; g.fill();
      }
      /* names: the most important first, each on a side that clears the dot, the edge, the names before it and, if it can, the line */
      var me = put(point(here)), taken = [[me.x - 9, me.y - 9, me.x + 9, me.y + 9]], shown = [], edge = W * 0.04, moving = false;
      var road = way.P.map(put).filter(function (p) { return p.z > 0 && p.x > 0 && p.y > 0 && p.x < W && p.y < H; });
      g.font = '600 14px "Bricolage Grotesque", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      way.stops.forEach(function (s) {
        var p = put(s.p), w = s.w || (s.w = g.measureText(s.name).width), spot = null;
        var crowded = p.z < 0.12 || shown.some(function (q) { return Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 36; });
        if (!crowded) [[-w / 2, -17], [10, 0], [-w / 2, 17], [-w - 10, 0], [10, -11], [-w - 10, 11]].forEach(function (o, i) {
          if (s.a > 0.05 ? s.side !== i : spot && spot.clear) return;   /* a name keeps its side while it shows */
          var r = [p.x + o[0] - 3, p.y + o[1] - 9, p.x + o[0] + w + 3, p.y + o[1] + 9];
          if (r[0] < edge || r[1] < edge || r[2] > W - edge || r[3] > H - edge) return;
          if (taken.some(function (t) { return r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]; })) return;
          r.clear = !road.some(function (q) { return q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3]; });
          if (!spot || r.clear) { spot = r; s.side = i; s.o = o; }
        });
        if (spot) { taken.push(spot, [p.x - 6, p.y - 6, p.x + 6, p.y + 6]); shown.push(p); }
        var to = spot ? 1 : 0;
        s.a = quick || Math.abs(to - s.a) < 0.02 ? to : s.a + (to - s.a) * 0.22;
        if (s.a !== to) moving = true;
        if (s.a < 0.02 || p.z < 0) return;
        dotAt(p, 3.5, INK, s.a);
        g.globalAlpha = s.a; g.lineWidth = 4; g.strokeStyle = PAPER; g.lineJoin = 'round'; g.strokeText(s.name, p.x + s.o[0], p.y + s.o[1]);
        g.fillStyle = INK; g.fillText(s.name, p.x + s.o[0], p.y + s.o[1]);
      });
      if (me.z > 0) dotAt(me, 7, PLUM, 1);
      g.globalAlpha = 1;
      return moving;
    }

    /* One go, under five seconds: the first crossing speeds up as the view pulls out, then the laps at an even pace.
       A plane can do hundreds of laps; the dot shows the last few and the counter does the rest. Nothing loops. */
    var go = null, raf = 0, before = 0, quick = true;
    function reduced(total) { var over = total / way.km - 6; return over > 0 ? total - 2 * Math.ceil(over / 2) * way.km : total; }   /* whole trips off, so it ends in the same spot */
    function progress(t) {
      var one = Math.min(go.km, way.km), k = Math.max(0.01, Math.log(one / 90)), end = reduced(go.km), laps = (end - one) / way.km;
      var t1 = 1.4 + k * 0.28, t2 = Math.min(2, laps * 0.6), u = t2 ? Math.min(1, Math.max(0, (t - t1) / t2)) : 1;
      if (t < t1) { km = pos = one * (Math.exp(k * t / t1) - 1) / (Math.exp(k) - 1); return; }
      km = one + (go.km - one) * u; pos = one + (end - one) * u; go.over = u >= 1;
    }
    function frame(now) {
      raf = 0;
      var dt = Math.min(0.05, (now - before) / 1000 || 0.016); before = now;
      if (go && !go.over) { go.t += dt; progress(go.t); aim(pos); odo.textContent = num(km); }
      var f = 1 - Math.exp(-dt / 0.08), left = Math.abs(view.lr - cam.lr) + 1 - dot(view.c, cam.c);
      if (left < 1e-4 && !dragged) { cam.lr = view.lr; cam.c = view.c; left = 0; }
      cam.lr += (view.lr - cam.lr) * f;
      if (!dragged) cam.c = unit([0, 1, 2].map(function (i) { return cam.c[i] + (view.c[i] - cam.c[i]) * f; }));
      if (mix < 1) mix = Math.min(1, mix + dt / 0.16);
      quick = false;
      var moving = draw();
      if ((go && !go.over) || (!dragged && left > 0) || mix < 1 || moving) raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf) { before = performance.now(); raf = requestAnimationFrame(frame); } }
    function settle() {   /* the finished picture, with no journey */
      go = null; aim(pos); cam.c = view.c; cam.lr = view.lr; odo.textContent = num(km); still();
    }
    function still() { grid = null; mix = 1; quick = true; draw(); }
    function set(play) {
      var verb = chosen(modeBar), m = MODE[verb], f = FUEL[chosen(fuelBar)], total = f.h * m.speed;
      way = ROUTE[m.on]; way.stops.forEach(function (s) { s.a = 0; });
      var time = ' (' + (f.h < 100 ? duration(f.h * 60) : count(f.h, 'hour')) + ')';
      var words = verb + ' for as long as ' + (/,$/.test(f.why) ? f.why.slice(0, -1) + time + ',' : f.why + time) + ' and ' + outcome(verb.toLowerCase(), total, m.speed);
      words = words.replace(/(\d) (?=hour|minute|km|times)/g, '$1\u00a0');   /* a figure never parts from its unit */
      tell(words);
      note.textContent = num(way.km) + NOTE[m.on];
      turned(false); km = total; pos = reduced(total);
      if (!play || calm()) return settle();
      km = pos = 0; go = { km: total, t: 0, over: false };
      wake();
    }
    chips(fuelBar, function () { seen = true; set(true); });
    chips(modeBar, function () { seen = true; set(true); });

    /* spin it: sideways and up or down with a mouse or the arrow keys, sideways on a touch screen so the page still
       scrolls. Once it has been turned, the hint gives way to a button that puts the journey back in the middle. */
    var hold = null, hint = $('[data-run-hint]', box), back = $('[data-run-back]', box);
    function turned(on) { dragged = on; hint.hidden = on; back.hidden = !on; }
    function spin(x, y) {
      var R = Math.max(Math.exp(cam.lr), 1), c = cam.c, lat = Math.asin(c[2]), lon = Math.atan2(c[1], c[0]);
      lon -= x / R / Math.max(0.3, Math.cos(lat));
      if (y) lat = Math.max(-1.3, Math.min(1.3, lat + y / R));
      cam.c = vec(lat / RAD, lon / RAD);
      if (!dragged) turned(true);
      wake();   /* one drawing a frame, however fast the pointer or the key repeats */
    }
    var KEYS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    canvas.addEventListener('keydown', function (e) {
      var k = KEYS[e.key];
      if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); spin(k[0] * W * 0.08, k[1] * W * 0.08);
    });
    back.addEventListener('click', function () {
      turned(false); canvas.focus({ preventScroll: true });
      if (calm()) settle(); else wake();
    });
    canvas.addEventListener('pointerdown', function (e) { hold = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (!hold) return;
      spin(e.clientX - hold.x, e.pointerType === 'mouse' ? e.clientY - hold.y : 0);
      hold = { x: e.clientX, y: e.clientY };
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function () { hold = null; }); });

    function size() {
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || (w === W && h === H)) return;
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = w; H = h; canvas.width = under.width = Math.round(w * DPR); canvas.height = under.height = Math.round(h * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0);
      sheet = ug.createImageData(under.width, under.height); dots = new Uint32Array(sheet.data.buffer); drawn = '';
      if (go && !go.over) return;
      if (dragged) still(); else settle();
    }
    var seen = false;
    set(false); size();
    new ResizeObserver(size).observe(canvas);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () {
      Object.keys(ROUTE).forEach(function (k) { ROUTE[k].stops.forEach(function (s) { s.w = 0; }); });
      if (!raf) draw();
    });
    var io = new IntersectionObserver(function (es) {   /* sets off once, when it is first in view */
      if (!es[0].isIntersecting) return;
      io.disconnect();
      if (!seen) set(true);
    }, { threshold: 0.6 });
    io.observe(canvas);
  }

  /* ---------- A year at a time ---------- */
  function years(d) {
    var chart = $('[data-years]'), panel = $('[data-year-detail]');
    var top = d.years.reduce(function (a, b) { return b.hours > a.hours ? b : a; });
    var head = el('div', 'yd-head'), name = el('p', 'yd-year display'), say = el('p', 'yd-say'), songs = null;
    var tell = pen(say);
    say.setAttribute('aria-live', 'polite'); say.setAttribute('aria-atomic', 'true');   /* the sentence stays put and changes its words, so a screen reader says them */
    head.appendChild(name); head.appendChild(say); panel.appendChild(head);
    function show(y) {
      $$('button', chart).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(y.year))); });
      name.textContent = y.year;
      tell([key(num(y.hours) + ' hours') + ', or ' + duration(y.minutesADay) + ' a day. ', link(y.artist.url, 'text-link', y.artist.name),
        ' came first with ' + key(count(y.artist.plays, 'play')) + '.']);
      var ol = el('ol', 'yd-songs');
      y.songs.forEach(function (s) {
        var li = el('li'); li.appendChild(art(s.image, 'rank-art yd-art', 300));
        var t = el('div');
        t.appendChild(link(s.url, 'wall-name', s.name)); t.appendChild(el('p', 'wall-by', s.artist)); t.appendChild(el('span', 'plays', count(s.plays, 'play')));
        li.appendChild(t); ol.appendChild(li);
      });
      if (songs) panel.replaceChild(ol, songs); else panel.appendChild(ol);
      songs = ol;
    }
    d.years.forEach(function (y) {
      var li = el('li'), b = el('button', 'yc'); b.type = 'button'; b.dataset.v = y.year;
      b.style.setProperty('--h', y.hours / top.hours);
      var hours = el('span', 'yc-n', num(y.hours));
      hours.appendChild(el('span', y === top ? '' : 'sr-only', ' hours'));
      b.appendChild(hours);
      b.appendChild(small(art(y.artist.image, 'yc-face', 56), y.artist.image));
      b.appendChild(el('span', 'yc-bar'));
      b.appendChild(el('span', 'yc-year', String(y.year)));
      b.appendChild(el('span', 'sr-only', ', mostly ' + y.artist.name));
      b.addEventListener('click', function () { show(y); });
      li.appendChild(b); chart.appendChild(li);
    });
    show(top);
    var on = $('[aria-pressed="true"]', chart);   /* on a phone the chart scrolls sideways: start with the chosen year in the middle */
    if (chart.scrollWidth > chart.clientWidth) chart.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - chart.clientWidth / 2;
  }

  /* ---------- Which have I played more? ---------- */
  function pairs(d) {
    var box = $('[data-pair]'), said = $('[data-pair-say]'), next = $('[data-pair-next]');
    var tell = pen(said), run = 0, best = 0, used = [], now = null, following = null;
    function pick() {
      for (var tries = 0; tries < 200; tries++) {
        var a = d.pairs[Math.floor(Math.random() * d.pairs.length)], b = d.pairs[Math.floor(Math.random() * d.pairs.length)];
        var gap = Math.max(a.plays, b.plays) / Math.min(a.plays, b.plays);
        if (a !== b && a.artist !== b.artist && gap >= 1.15 && (tries > 150 || (used.indexOf(a) < 0 && used.indexOf(b) < 0))) break;
      }
      used = used.concat(a, b).slice(-10);
      return [a, b];
    }
    function answer(i) {
      var a = now[i], b = now[1 - i], right = a.plays > b.plays, more = right ? a : b, less = right ? b : a;
      run = right ? run + 1 : 0; best = Math.max(best, run);
      $$('.pair-side', box).forEach(function (side, n) {
        var s = now[n], btn = $('button', side);
        btn.disabled = true;
        side.classList.toggle('is-more', s === more);
        var line = el('p', 'pair-n', count(s.plays, 'play') + ' ');
        var open = link(s.url, 'text-link', 'Open in Spotify'); open.appendChild(el('span', 'sr-only', ': ' + s.name)); line.appendChild(open);
        side.appendChild(line);
      });
      tell((right ? 'Right. ' : 'No, ') + key(more.name) + ' wins, ' + key(more.plays + ' to ' + less.plays) + '.' +
        (right && run > 1 ? ' That\'s ' + run + ' in a row.' : !right && best > 1 ? ' Your best run is ' + best + '.' : ''));
      next.hidden = false; next.focus({ preventScroll: true });
      following = pick();
      following.forEach(function (s) { new Image().src = s.image; });   /* fetched while you read the answer */
    }
    function deal(first) {
      now = following || pick(); following = null;
      box.textContent = '';
      now.forEach(function (s, i) {
        var side = el('div', 'pair-side'), b = el('button', 'pair-pick'); b.type = 'button';
        b.appendChild(art(s.image, 'pair-art', 300));
        b.appendChild(el('span', 'pair-name', s.name)); b.appendChild(el('span', 'pair-by', s.artist));
        b.addEventListener('click', function () { answer(i); });
        side.appendChild(b); box.appendChild(side);
      });
      tell('Pick the one you think I\'ve played more.'); next.hidden = true;
      if (!first) $('button', box).focus({ preventScroll: true });
    }
    next.addEventListener('click', function () { deal(false); });
    deal(true);
  }

  /* ---------- What else it adds up to ---------- */
  function addsUp(d) {
    var bar = $('[data-sum-pick]'), tell = pen($('[data-sum]'));
    var TITANIC = 194.6 / 60, MOON = 384400 * 2, SOUND = 0.343 * 3600, WEMBLEY = 90000, ALBERT = 5272;   /* hours, km there and back, km an hour, seats, places */
    var SAY = {
      films: function () { return key(num(Math.round(d.hours / TITANIC / 10) * 10)) + ' viewings of ' + key('Titanic') + '. It sinks every time.'; },
      moon: function () { return key(Math.floor(d.hours * SOUND / MOON)) + ' trips to the ' + key('Moon') + ' and back at the ' + key('speed of sound') + '. Shame sound can\'t travel through space.'; },
      wembley: function () { return 'One song for every seat at ' + key('Wembley') + ', with ' + key(num(d.plays - WEMBLEY)) + ' people still queuing outside.'; },
      albert: function () { return key(num(d.artistCount) + ' artists') + '. Put them all in the ' + key('Royal Albert Hall') + ' and there\'s room for ' + num(ALBERT - d.artistCount) + ' people to watch.'; },
      days: function () { return key(Math.floor(d.topArtist.hours / 24) + ' days and nights') + ' of nothing but ' + key(d.topArtist.name) + ', who gets one play in every ' + Math.round(d.plays / d.topArtist.plays) + '.'; },
      skips: function () { return key(num(d.skips) + ' songs') + ' skipped inside ' + key('30 seconds') + '. That\'s one in every ' + Math.round(d.started / d.skips) + ' I start.'; }
    };
    function show(k) { tell(SAY[k]()); }
    chips(bar, show); show(chosen(bar));
  }

  /* Numbers that look shuffled but come out the same on every visit */
  function shuffler(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function colour(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  /* Fits a canvas to its box and draws again whenever that changes */
  function fit(canvas, draw) {
    var g = canvas.getContext('2d'), w = 0, h = 0;
    function size() {
      if (!canvas.clientWidth || (canvas.clientWidth === w && canvas.clientHeight === h)) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); draw(g, w, h, true);
    }
    size(); new ResizeObserver(size).observe(canvas);
    return function () { if (w) draw(g, w, h, false); };
  }
  function firstSeen(node, run) {
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); run(); } }, { threshold: 0.5 });
    io.observe(node);
  }

  /* ---------- Drop the needle ----------
     A record with one groove a month, a little lighter the more I played that month's song, and a wider gap at each new
     year. Drag or tap to put the needle down, use the arrow keys, or press a button. The arm moves once and stops. */
  function needle(p, d) {
    var box = $('[data-needle]'), tell = pen($('[data-needle-say]')), list = p.months, N = list.length;
    var CX = 236, CY = 264, OUT = 214, IN = 90, PX = 458, PY = 40, ARM = 268, GAP = 1.8, REST = 253;   /* in 500ths of the box; REST is just off the edge */
    var NS = 'http://www.w3.org/2000/svg', most = Math.max.apply(null, list.map(function (m) { return m[4] || 0; }));
    var first = +list[0][0].slice(0, 4), place = list.map(function (m, i) { return i + (+m[0].slice(0, 4) - first) * GAP; }), pitch = (OUT - IN) / place[N - 1];
    var radius = place.map(function (x) { return OUT - x * pitch; });
    function add(parent, tag, o, text) { var e = document.createElementNS(NS, tag); Object.keys(o).forEach(function (k) { e.setAttribute(k, o[k]); }); if (text) e.textContent = text; parent.appendChild(e); return e; }
    var svg = add(box, 'svg', { viewBox: '0 0 500 500', 'aria-hidden': 'true', focusable: 'false' });
    add(svg, 'circle', { cx: CX, cy: CY, r: 230, fill: '#0D0B0A' });
    list.forEach(function (m, i) {
      if (m[1]) add(svg, 'circle', { cx: CX, cy: CY, r: radius[i].toFixed(2), fill: 'none', stroke: '#FBFAF7', 'stroke-width': pitch * 0.5, 'stroke-opacity': (0.13 + 0.35 * m[4] / most).toFixed(2) });
    });
    var ring = add(svg, 'circle', { cx: CX, cy: CY, r: 0, fill: 'none', stroke: colour('--lead-light'), 'stroke-width': 2.6 });
    add(svg, 'circle', { cx: CX, cy: CY, r: 78, fill: colour('--amber') });
    var month = add(svg, 'text', { x: CX, y: CY - 20, 'class': 'ndl-label', 'font-size': 23, 'font-weight': 500 });
    var year = add(svg, 'text', { x: CX, y: CY + 48, 'class': 'ndl-label', 'font-size': 42, 'font-weight': 440, 'letter-spacing': -1 });
    add(svg, 'circle', { cx: CX, cy: CY, r: 5, fill: colour('--bg') });
    var arm = add(svg, 'g', {}), INK = colour('--ink'), METAL = colour('--panel-2');
    add(arm, 'path', { d: 'M-34 0H222L' + (ARM - 14) + ' 7', fill: 'none', stroke: INK, 'stroke-width': 10, 'stroke-linejoin': 'round' });
    add(arm, 'path', { d: 'M-34 0H222L' + (ARM - 14) + ' 7', fill: 'none', stroke: METAL, 'stroke-width': 6.5, 'stroke-linejoin': 'round' });
    add(arm, 'rect', { x: -52, y: -12, width: 26, height: 24, rx: 4, fill: INK });
    add(arm, 'path', { d: 'M' + (ARM - 30) + ' -7L' + (ARM + 5) + ' -3L' + (ARM + 3) + ' 14L' + (ARM - 32) + ' 12Z', fill: INK });
    add(arm, 'circle', { cx: ARM - 1, cy: 5, r: 2.6, fill: colour('--lead-light') });
    add(svg, 'circle', { cx: PX, cy: PY, r: 23, fill: INK }); add(svg, 'circle', { cx: PX, cy: PY, r: 9, fill: METAL });

    var reach = Math.sqrt((CX - PX) * (CX - PX) + (CY - PY) * (CY - PY)), toward = Math.atan2(CY - PY, CX - PX);
    function swing(r) { arm.setAttribute('transform', 'translate(' + PX + ' ' + PY + ') rotate(' + ((toward - Math.acos((ARM * ARM + reach * reach - r * r) / (2 * ARM * reach))) * 180 / Math.PI).toFixed(3) + ')'); }
    function when(m, o) { return new Date(m + '-15T12:00:00Z').toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, o)); }
    function called(i) { return when(list[i][0], { month: 'long', year: 'numeric' }); }

    var at = 0, r = REST, speed = 0, raf = 0, before = 0, held = false, tap = false, late = 0, seen = false;
    list.forEach(function (m, i) { if ((m[4] || 0) > (list[at][4] || 0)) at = i; });   /* starts on the month with the most-played song */
    function show(x) {
      swing(x);
      var i = nearest(x), on = x <= OUT + 3;
      ring.setAttribute('r', on ? radius[i] : 0);
      month.textContent = on ? when(list[i][0], { month: 'long' }) : 'Side A'; year.textContent = on ? list[i][0].slice(0, 4) : '';
    }
    function nearest(x) { var a = 0, b = N - 1; while (a < b) { var m = (a + b) >> 1; if (radius[m] - x > x - radius[m + 1]) a = m + 1; else b = m; } return a; }
    function frame(now) {
      var dt = Math.min(0.04, (now - before) / 1000 || 0.016), to = radius[at]; before = now;
      speed += ((to - r) * (held ? 900 : 90) - speed * (held ? 60 : 19)) * dt; r += speed * dt;
      if (Math.abs(to - r) < 0.05 && Math.abs(speed) < 0.5) { r = to; speed = 0; raf = 0; } else raf = requestAnimationFrame(frame);
      show(r);
    }
    function go() {
      if (calm()) { r = radius[at]; show(r); return; }
      if (!raf) { before = performance.now(); raf = requestAnimationFrame(frame); }
    }
    function sentence(i) {
      var m = list[i], n = m[4], name = called(i);
      if (!n) return [key(name) + ' is blank. Not one song all month. The record skips.'];
      var days = new Date(Date.UTC(+m[0].slice(0, 4), +m[0].slice(5), 0)).getUTCDate(), part = m[0] === d.to.slice(0, 7) && +d.to.slice(8) < days;
      if (part) days = +d.to.slice(8);
      for (var run = 1; list[i - run] && list[i - run][3] === m[3];) run++;
      var rate = n / days, whole = Math.round(rate), off = Math.abs(rate - whole);
      if (off > 0.25) whole = Math.floor(rate);
      var tail = run > 1 ? ' That\'s the ' + (['', '', 'second', 'third', 'fourth', 'fifth'][run] || run + 'th') + ' month running.' : rate >= 1.75 ? ' That\'s ' + (off < 0.02 ? '' : off > 0.25 ? 'more than ' : 'about ') + (whole === 2 ? 'twice' : ['', '', '', 'three', 'four', 'five'][whole] + ' times') + ' a day.' :
        rate > 1.05 ? ' That\'s more than once a day.' : n <= 3 ? ' It was a quiet month.' : '';
      return [part ? 'In the first ' + days + ' days of ' + key(name) + ' I played ' : 'In ' + key(name) + ' I played ', link('https://open.spotify.com/track/' + m[3], 'text-link', m[1]),
        ' by ' + m[2] + ' ' + key(n === 1 ? 'once' : n === 2 ? 'twice' : num(n) + '\u00a0times') + '.' + tail];
    }
    function set(i, wait) {
      at = Math.max(0, Math.min(N - 1, i)); seen = true;
      box.setAttribute('aria-valuenow', at + 1); box.setAttribute('aria-valuetext', called(at));
      go(); clearTimeout(late); late = setTimeout(function () { tell(sentence(at)); }, wait);   /* the sentence waits for the needle to settle */
    }
    function under(e) {
      var b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 500 - CX, y = (e.clientY - b.top) / b.height * 500 - CY;
      return Math.sqrt(x * x + y * y);
    }
    box.addEventListener('pointerdown', function (e) {
      if (e.button || under(e) > 262) return;
      held = true; box.setPointerCapture(e.pointerId);
      tap = e.pointerType === 'touch' && [e.clientX, e.clientY];   /* a finger may only be scrolling past, so the needle waits for a tap or a sideways drag */
      if (!tap) set(nearest(under(e)), 300);
    });
    box.addEventListener('pointermove', function (e) {
      if (tap && Math.abs(e.clientX - tap[0]) < Math.max(8, Math.abs(e.clientY - tap[1]))) return;
      if (held) { tap = false; set(nearest(under(e)), 160); }
    });
    box.addEventListener('pointerup', function (e) { if (held && tap) set(nearest(under(e)), 300); held = tap = false; });
    box.addEventListener('pointercancel', function () { held = tap = false; });
    var KEYS = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 12, PageDown: -12, Home: -N, End: N };
    box.addEventListener('keydown', function (e) {
      if (!KEYS[e.key] || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); set(at + KEYS[e.key], 200);
    });
    $$('[data-needle-go]').forEach(function (b) {
      b.addEventListener('click', function () {
        var by = b.dataset.needleGo, to = at + +by;
        if (by === 'any') do to = Math.floor(Math.random() * N); while (Math.abs(to - at) < 6);
        set(to, by === 'any' ? 500 : 120);
      });
    });
    box.setAttribute('aria-valuemax', N);
    show(REST); box.setAttribute('aria-valuenow', at + 1); box.setAttribute('aria-valuetext', called(at)); tell(sentence(at));
    firstSeen(box, function () { if (!seen) go(); });
  }

  /* ---------- Which songs make the cut? ----------
     A field with a dash for every song. The bar rises, the songs that fall short go, and the ones left grow. */
  function cut(p, d) {
    var range = $('#cut-r'), canvas = $('[data-cut-field]'), tell = pen($('[data-cut-say]')), said = $('[data-cut-at]'), left = $('[data-cut-left]');
    var reached = p.reached, total = reached[0], most = reached.length, steps = [];
    for (var t = 0; t <= 100; t++) { var n = Math.round(Math.exp(Math.log(most) * t / 100)); if (steps.indexOf(n) < 0) steps.push(n); }   /* even steps on a log scale, 1 up to the top song, then the round numbers */
    [10, 25, 50, 100, 150, 200, 250].forEach(function (n) { if (n < most && steps.indexOf(n) < 0) steps.push(n); });
    steps.sort(function (a, b) { return a - b; });
    var TEAL = colour('--lead'), INK = colour('--ink'), PAPER = colour('--bg'), FADE = 260;
    var gone = new Float64Array(total), spot = null, cell = 0, cols = 0, ghost = document.createElement('canvas'), alive = total, raf = 0, late = 0, touched = false;
    function lay(g, w, h) {
      cell = Math.sqrt(w * h / total); cols = Math.ceil(w / cell);
      while (cols * Math.floor(h / (w / cols)) < total) cols++;
      cell = w / cols;
      var rows = Math.floor(h / cell), all = [];
      for (var i = 0; i < cols * rows; i++) all.push(i);
      spot = shuffle(all, shuffler(2016)).slice(0, total);
      ghost.width = canvas.width; ghost.height = canvas.height;
      var q = ghost.getContext('2d'); q.setTransform(g.getTransform()); q.fillStyle = INK; q.globalAlpha = 0.13;
      spot.forEach(function (s) { q.fillRect(s % cols * cell + cell * 0.18, Math.floor(s / cols) * cell + cell * 0.4, cell * 0.64, Math.max(0.8, cell * 0.24)); });
    }
    var draw = fit(canvas, function (g, w, h, fresh) {
      if (fresh) lay(g, w, h);
      var now = performance.now(), grow = Math.min(9, Math.pow(total / alive, 0.36)), long = Math.min(30, cell * 0.64 * grow), thick = Math.min(9, Math.max(0.8, cell * 0.24) * grow), busy = false, i, s;
      g.clearRect(0, 0, w, h); g.globalAlpha = 1; g.drawImage(ghost, 0, 0, w, h);
      function x(s) { return Math.max(long / 2 + 2, Math.min(w - long / 2 - 2, (s % cols + 0.5) * cell)); }
      function y(s) { return Math.max(thick / 2 + 2, Math.min(h - thick / 2 - 2, (Math.floor(s / cols) + 0.52) * cell)); }
      g.fillStyle = g.strokeStyle = TEAL;
      if (thick < 2.4) for (i = 0; i < alive; i++) { s = spot[i]; g.fillRect(x(s) - long / 2, y(s) - thick / 2, long, thick); }
      else {
        g.lineCap = 'round'; g.lineWidth = thick; g.beginPath();
        for (i = 0; i < alive; i++) { s = spot[i]; g.moveTo(x(s) - (long - thick) / 2, y(s)); g.lineTo(x(s) + (long - thick) / 2, y(s)); }
        g.stroke();
      }
      for (i = alive; i < total; i++) if (gone[i]) {   /* the ones that have just gone sink a little and fade */
        var f = (now - gone[i]) / FADE;
        if (f >= 1) { gone[i] = 0; continue; }
        busy = true; s = spot[i]; g.globalAlpha = 1 - f; g.fillRect(x(s) - long / 2, y(s) - thick / 2 + f * 7, long, thick);
      }
      if (alive <= 5) {   /* the last few get their names, where there is room */
        var taken = [];
        g.globalAlpha = 1; g.font = '600 15px "Bricolage Grotesque", sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = PAPER; g.fillStyle = INK;
        d.tracks.slice(0, alive).forEach(function (song, i) {
          var a = x(spot[i]), b = y(spot[i]), wide = g.measureText(song.name).width, l = a + long / 2 + 8;
          if (l + wide > w) l = a - long / 2 - 8 - wide;
          if (l < 0) { l = Math.max(0, Math.min(w - wide, a - wide / 2)); b += b > h - 24 ? -18 : 18; }   /* no room beside it: above or below */
          if (taken.some(function (t) { return l < t[1] + 8 && l + wide > t[0] - 8 && Math.abs(b - t[2]) < 17; })) return;
          taken.push([Math.min(l, a - long / 2), Math.max(l + wide, a + long / 2), b]); g.strokeText(song.name, l, b); g.fillText(song.name, l, b);
        });
      }
      if (busy && !raf) raf = requestAnimationFrame(function () { raf = 0; draw(); });
    });
    function names(n) {
      var a = d.tracks.slice(0, n).map(function (t) { return key(t.name); });
      return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
    }
    function sentence(at) {
      var n = reached[at - 1], once = total - reached[1];
      if (at === 1) return key(num(total) + ' songs') + ', from the ones I live in to the ones I regret.';
      if (at === 2) return key(num(once) + ' songs') + ' got one play and were never asked back.';
      if (n === 1) return 'Only ' + names(1) + ' got this far. Second place stopped at ' + key(num(d.tracks[1].plays) + ' plays') + '.';
      if (n <= 5) return 'Only ' + names(n) + ' made it to ' + key(at + ' plays') + '.';
      return key(num(n) + ' songs') + ' made it to ' + key(at + ' plays') + '. That\'s about ' + (total / n < 9.5 ? num(n / total * 100) + ' per cent of them.' : 'one in ' + num(total / n) + '.');
    }
    function set(k, wait) {
      var at = steps[k], n = reached[at - 1], now = calm() ? 0 : performance.now();
      for (var i = n; i < alive; i++) gone[i] = now;
      for (i = alive; i < n; i++) gone[i] = 0;
      alive = n;
      said.textContent = at === 1 ? 'once' : at === 2 ? 'twice' : at + ' times'; left.textContent = count(n, 'song') + ' left';
      range.style.setProperty('--at', k / (steps.length - 1) * 100 + '%');
      range.setAttribute('aria-valuetext', said.textContent + ', ' + left.textContent);
      draw(); clearTimeout(late); late = setTimeout(function () { tell(sentence(at)); }, wait);
    }
    range.max = steps.length - 1;
    var start = 0; while (steps[start] < 50) start++;
    range.addEventListener('input', function () { touched = true; set(+range.value, 180); });
    range.value = start; set(start, 0); gone.fill(0);
    if (calm()) { draw(); return; }
    alive = total; draw();   /* full to begin with; the bar goes up once, when it is first in view */
    firstSeen(canvas, function () {
      var t0 = performance.now();
      (function rise(now) {
        if (touched) return;
        var f = Math.min(1, Math.max(0, now - t0) / 1500), k = Math.round(start * (1 - Math.pow(1 - f, 3)));
        range.value = k; set(k, 200);
        if (f < 1) requestAnimationFrame(rise);
      })(t0);
    });
  }

  /* ---------- Is your name in there? ----------
     The words in the titles of songs I've played more than once. The list is fetched when someone first goes to type,
     and the looking up happens here, so nothing typed leaves the page. */
  (function () {
    var form = $('[data-word]'), input = $('#wrd-i'), tell = pen($('[data-word-say]')), ready = null, late = 0;
    if (!form) return;
    var SMALL = /^(the|a|an|my|is|of|to|in|on|and|for|i|i'm|im)$/;
    function load() {
      return ready || (ready = file('listening-words').then(function (f) {
        var map = new Map();
        f.words.split('\n').forEach(function (l) { l = l.split(' '); map.set(l[0], l); });
        f.map = map; return f;
      }));
    }
    function plain(s) { return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\u2019/g, '\'').toLowerCase(); }
    function number(w) { var h = 5381; for (var i = 0; i < w.length; i++) h = (h * 33 + w.charCodeAt(i)) % 4294967296; return h; }
    function look() {
      var typed = input.value.trim(), list = typed.match(/[^\s.,!?;:"()\/-]+/g) || [];
      if (!list.length) return;
      load().then(function (f) {
        if (input.value.trim() !== typed) return;
        var word = list.filter(function (w) { return !SMALL.test(plain(w)); })[0] || list[0], w = plain(word), hit = f.map.get(w);
        var shown = word.charAt(0).toUpperCase() + word.slice(1);
        if (f.hush.indexOf(number(w)) >= 0) return tell('Not that one. Try another word.');
        if (!hit) {
          var send = link('mailto:jiomiguelong@outlook.com?subject=' + encodeURIComponent('A song with ' + shown + ' in the title'), 'text-link', 'send it over');
          send.removeAttribute('target'); send.removeAttribute('rel');
          return tell([/^(miguel|jio|ong)$/.test(w) ? key(shown) + '? Not one. Nobody I listen to has written about me yet. If you know a song, ' : 'No ' + key(shown) + ' in any of the titles. If you know a good one, ', send, '.']);
        }
        var n = +hit[1], plays = +hit[2], song = hit[3] === '-1' ? null : f.songs[hit[3]].split('\t');
        var open = song && link('https://open.spotify.com/search/' + encodeURIComponent(song[0] + ' ' + song[1]), 'text-link', song[0]);
        if (n === 1) return tell(song ? [key(shown) + ' is in ' + key('one title') + ': ', open, ' by ' + song[1] + ', which I\'ve played ' + (plays === 2 ? 'twice' : num(plays) + ' times') + '.'] : key(shown) + ' is in ' + key('one title') + ', but not one I can print here.');
        tell([key(shown) + ' is in ' + key(num(n) + ' titles') + ', played ' + num(plays) + ' times between them.'].concat(song ? [' The favourite is ', open, ' by ' + song[1] + '.'] : []));
      }, function () { ready = null; tell('The list of songs did not load. Try again in a moment.'); });
    }
    input.addEventListener('focus', load, { once: true });
    input.addEventListener('input', function () { clearTimeout(late); late = setTimeout(look, 450); });
    form.addEventListener('submit', function (e) { e.preventDefault(); clearTimeout(late); if (input.value.trim()) look(); else input.focus(); });
    $('[data-word-try]').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) { input.value = b.textContent; look(); }
    });
  })();

  /* ---------- Could we share a car? ----------
     Ten hours of my music on shuffle: a dash a minute, handed out by each artist's share of all the hours I've played. */
  function car(p, d) {
    var box = $('[data-car]'), canvas = $('[data-car-road]'), tell = pen($('[data-car-say]'));
    var MIN = 600, SONG = 3, TEAL = colour('--lead'), INK = colour('--ink'), MUTED = colour('--muted'), rnd = shuffler(2026);
    var owner = new Int8Array(MIN).fill(-1), lit = new Float64Array(MIN), slots = [], raf = 0, late = 0;
    for (var i = 0; i < MIN / SONG; i++) slots.push(i);
    shuffle(slots, rnd);
    var who = p.crew.map(function (a, k) {   /* three minutes at a time, so it falls like songs */
      var mins = Math.round(a[1] / d.hours * MIN), rest = mins;
      while (rest > 0) { var s = slots.pop(); for (var j = 0; j < SONG && rest > 0; j++, rest--) owner[s * SONG + j] = k; }
      return { name: a[0], mins: mins, on: false };
    });
    var draw = fit(canvas, function (g, w, h) {
      var row = h / 10, side = 44, step = (w - side) / 60, now = performance.now(), busy = false;
      g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineWidth = 3; g.textBaseline = 'middle'; g.font = '450 13px "Bricolage Grotesque", sans-serif';
      for (var i = 0; i < MIN; i++) {
        var r = Math.floor(i / 60), x = side + (i % 60) * step + step / 2, y = (r + 0.5) * row, a = who[owner[i]], f = a && a.on ? Math.min(1, Math.max(0, (now - lit[i]) / 180)) : 0, half = step * 0.3 - 0.6;
        if (i % 60 === 0) { g.globalAlpha = 1; g.fillStyle = MUTED; g.fillText(r + ':00', 0, y); }
        if (a && a.on && f < 1) busy = true;
        g.globalAlpha = 0.2 + 0.8 * f; g.strokeStyle = f ? TEAL : INK; g.lineWidth = 3 + 2.5 * f;
        g.beginPath(); g.moveTo(x - half, y); g.lineTo(x + half + 0.01, y); g.stroke();
      }
      if (busy && !raf) raf = requestAnimationFrame(function () { raf = 0; draw(); });
    });
    function sentence() {
      var on = who.filter(function (a) { return a.on; }), mins = on.reduce(function (n, a) { return n + a.mins; }, 0);
      if (!on.length) return 'Nobody yet? That\'s ' + key('ten hours') + ' of a stranger\'s music.';
      if (on.length === who.length) return 'All twelve get you ' + key(duration(mins)) + '. The rest is ' + key(num(d.artistCount - who.length) + ' other artists') + ', so you\'re coming with me.';
      return 'You\'d sing along for ' + key(duration(mins)) + ' and put up with me for ' + key(duration(MIN - mins)) + '.' + (mins < 30 ? ' Bring headphones.' : mins < 75 ? ' We\'d manage.' : ' Get in.');
    }
    who.forEach(function (a, k) {
      var b = el('button', 'filter', a.name); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () {
        a.on = !a.on; b.setAttribute('aria-pressed', String(a.on));
        var t = calm() ? -1e6 : performance.now(), seen = 0;
        for (var i = 0; i < MIN; i++) if (owner[i] === k) lit[i] = t + seen++ * 14;   /* they light up in the order you'd hear them */
        draw(); clearTimeout(late); late = setTimeout(function () { tell(sentence()); }, 120);
      });
      box.appendChild(b);
    });
    tell(sentence());
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  }
})();

/* Listening page: most played, and the parts you can play with (how far would it get you, a year at a time, which
   have I played more, what it adds up to). Needs music.js first, for its helpers (window.siteMusic).
   Live lists come from the music Worker. Everything since 2016 comes from listening-all-time.json: totals only,
   worked out from my Spotify history file by _not-for-repo/tools/all_time_stats.py, because Spotify's own API stops
   at about a year. Every number in a sentence below is worked out from that file, so a new file updates them all. */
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
  /* The 640 px copy of a Spotify cover, for the one shown large; falls back to the 300 px one */
  function large(img, src) {
    if (!/ab67616d00001e02/.test(src || '')) return img;
    img.onerror = function () { img.onerror = null; img.src = src; };
    img.src = src.replace('ab67616d00001e02', 'ab67616d0000b273');
    return img;
  }

  var allTime = null;
  function history() {
    return allTime || (allTime = fetch('/listening-all-time.json').then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }));
  }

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
     The section stays hidden until the Worker has at least three, and whenever it does not answer. */
  (function () {
    var box = $('[data-lyrics-top]');
    if (!box) return;
    M.get('/lyrical/top').then(function (d) {
      if (!d.tracks || d.tracks.length < 3) return;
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
  history().then(function (d) { facts(d); howFar(d); years(d); pairs(d); addsUp(d); }).catch(function () {
    $$('[data-history]').forEach(function (s) { s.hidden = true; });   /* no file: the page keeps the live parts */
  });

  function facts(d) {
    function date(iso, o) { o.month = 'long'; o.year = 'numeric'; o.timeZone = 'Europe/London'; return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', o); }
    $('[data-totals]').textContent = count(d.hours, 'hour') + ', ' + count(d.plays, 'play') + ' and ' + count(d.artistCount, 'artist') + ' since ' + date(d.from, {}) + '. In other words:';
    $('[data-to]').textContent = date(d.to, { day: 'numeric' });
    $('[data-v="days"]').textContent = 'In days of ' + d.topArtist.name;
  }

  /* ---------- How far would it get you? ----------
     A straight line from London over the Channel to Cebu, there and back until the music runs out, drawn on a globe of
     specks. Distances are great-circle kilometres; PLACES says what the line is crossing from each kilometre on. */
  function howFar(d) {
    var box = $('[data-run]'), canvas = $('canvas', box), say = $('[data-run-say]', box), odo = $('[data-run-km]', box);
    var EARTH = 6371, SPEED = { Walk: 5, Run: 10, Cycle: 20 };
    var loud = d.years.reduce(function (a, b) { return b.hours > a.hours ? b : a; }), first = d.years[0].year;
    var FUEL = {
      song: { h: d.topSong.hours, label: d.topSong.name, why: 'I\'ve played my top song, ' + d.topSong.name + ',' },
      artist: { h: d.topArtist.hours, label: d.topArtist.name, why: 'I\'ve played my top artist, ' + d.topArtist.name + ',' },
      year: { h: loud.hours, label: String(loud.year), why: 'I had music on in ' + loud.year },
      all: { h: d.hours, label: 'Everything since ' + first, why: 'I\'ve had music on since ' + first }
    };
    var fuelBar = $('[data-run-fuel]', box), speedBar = $('[data-run-speed]', box);
    $$('button', fuelBar).forEach(function (b) {
      var f = FUEL[b.dataset.v];
      b.textContent = f.label + ' ';
      b.appendChild(el('span', 'n', num(f.h) + ' h'));
    });

    function vec(lat, lon) {
      var a = lat * Math.PI / 180, o = lon * Math.PI / 180, c = Math.cos(a);
      return [c * Math.cos(o), c * Math.sin(o), Math.sin(a)];
    }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function unit(a) { var l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l]; }
    function between(a, b, t) {
      var w = Math.acos(Math.min(1, dot(a, b))), p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w);
      return [p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2]];
    }
    var STOPS = [vec(51.5074, -0.1278), vec(51.1279, 1.3134), vec(50.9513, 1.8587), vec(10.3157, 123.8854)];   /* London, Dover, Calais, Cebu */
    var at = [0];
    for (var i = 1; i < STOPS.length; i++) at.push(at[i - 1] + EARTH * Math.acos(dot(STOPS[i - 1], STOPS[i])));
    var DOVER = at[1], CALAIS = at[2], CEBU = at[3];
    function point(km) {
      var i = km < DOVER ? 0 : km < CALAIS ? 1 : 2;
      return between(STOPS[i], STOPS[i + 1], Math.min(1, (km - at[i]) / (at[i + 1] - at[i])));
    }
    var PLACES = [[0, 'London'], [25, 'Kent'], [DOVER, 'the English Channel'], [CALAIS, 'France'], [167, 'the North Sea'],
      [287, 'the Netherlands'], [567, 'Germany'], [992, 'the Baltic Sea'], [1537, 'Lithuania'], [1657, 'Latvia'], [1962, 'Russia'],
      [4378, 'Kazakhstan'], [5868, 'China'], [9704, 'the South China Sea'], [10579, 'the Philippines']];
    function place(km) { return PLACES.filter(function (p) { return p[0] <= km; }).pop()[1]; }
    var NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
    function times(n) { return n === 1 ? '' : n === 2 ? ' twice' : ' ' + n + ' times'; }

    function outcome(verb, km) {
      var laps = Math.floor(km / CEBU), rest = km - laps * CEBU, trips = Math.floor(laps / 2);
      if (!laps) {
        if (km < DOVER) return 'you\'d still be in ' + place(km) + ', ' + num(DOVER - km) + ' km short of the sea.';
        if (km < CALAIS) return 'you\'d get from London into the English Channel, ' + num(CALAIS - km) + ' km short of France.';
        return 'you\'d get from London as far as ' + place(km) + '.';
      }
      if (laps % 2) {
        var home = 'get as far as ' + place(CEBU - rest) + ' on the way home.';
        return trips ? 'you\'d ' + verb + ' to Cebu, where I\'m from, and back' + times(trips) + ', reach Cebu once more and ' + home
          : 'you\'d reach Cebu, where I\'m from, and ' + home;
      }
      return 'you\'d ' + verb + ' to Cebu, where I\'m from, and back' + times(trips) + ', then get as far as ' + place(rest) +
        ' on the ' + (NTH[trips + 1] || 'next') + ' go.';
    }

    /* The three speck maps: a bit per point, land or not. The globe and the continents are points of a Fibonacci
       lattice; the Channel is a staggered grid. Made from Natural Earth's coastlines (public domain). */
    var MAP = { n1: 12000, n2: 40000, rows: 88, cols: 125, la0: 49.75, lo0: -2.4, sy: 0.034, sx: 0.054261,
      globe: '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',
      mid: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAKAAAAIAAIAQAAIBQABICUABACEAJAIAAJASAAIAAABIBAABIAUABAQAgJCQAgICCEBITAEhISEEBAQQgJCYEgILS2lpbW0lIaEEBAQEgJCQkkICQklISEkhISEkhASEkpCSkkpCQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAABAAAABAAAAAAABIaUkJKSklpbSklJTSklJSUkpKaUkpKS0lpaSklJTSkhJSWkpKSUkpKS0lJaSklJSSklJSWkpKSGkpLSUlJaS0lJSSklJSWkpKSEkpKSUlpaS0lJSSklJSWkpKSGkJKSUlpaS0lJSS0hJSSkpKSGkpKSUlpaSUlJSQUlJSSkpKSAkpKSElpKSUlJSQUlJaSkpISAkpKSElpKSUlJSQElJaQkpISSkpKSElpLSUlJCSElJSQkpISSkpISGlpLSElJCSElJSQkpISQkpISUlpLSElJCSElJCQkpIaQkpISUlpJSUlJDSElJCSkpJaSkpIaWlpJSUlJCSUlJSSkpJaSkpKaWlpKSUlJLSUlJSSktJaSkpJSWlpKSUlJLSUlJaSktJaSkpJSWlpKSUlpLSUlJKSkpJSSkpJSWlpJSUlJLSUlJKSkpJaSkpJaWlpLSUlJKSUlJKSktJKSkpJSWlpLSUlJLSUlJKSkpJKSkpJSWlpJSUlJLSUlJKSkpJKSkpJaWlpJSUlJJSUlJKSktJKSkpJaWlpJSUlpLSUlJKSktJKSkpJaWkpJSUlpJSUlJKSktJKSkpJaWkpJSUhpJSUlJKSklJKSkJJaGkpJSUhpJSUlJKQklJKQkNJaWkpJSUkpJSUhJKQklJCQklJaWkJJSUkpJSEhJKSklJCQklJaWkJJSEkpJSEkpKSklJCQklJSUkJJSElpJSEkpKSkhJCAklJaUkFJSEltISEkpKSkhoCAkppaUklJSEkFISElpKSkgoCAkppaUklJSEkFAQEkJKS0goCAkhpaSklJSUkFAQEkJKSUgpKAkhpaSkhJSUkFIQEkJKSUgJKCkloaSEhISWkFIQUkJCSUgJKSkhpSCkhISSkBJSUkJKSQlJCSUhpSCEhJSSkBJSUkpKQUkJCSUhpSCEhJSSEJJSUkJKQQgJCSUhJCCkhJSSEpISSkJKQQgJKSUhJKWkhJSCEBISSkpKQAgJKSUhJaWkhJSCEBISSkpKQggJKSUhJSSkhJSEEFISSkpCSkkpKSEhpCSEhJSUEFISQkJISUgJCSkhpCSEhISWkFISQkJISQgJCS0hpCSEhICWkFISUkJISQgJKS0hpCS0hJCSEBISSkJISWgJASUhpSS0hJCSEBISSkJISSgJISUhJCS0hJCSUBISSkJISWgJISUhJCSUhJCS0BISSkJISSgJISWhJSSUhJCSUBJCSkJLSSgJISWhpCSUlJCSUBJCSkJJSSgpISWhJISUlJKSUBJCSkJLSSgpISWhJISUlJKSUhJCSkpJSSkpISWlJISUlJKSUlJCSkpJSSkpJSWlJISUlJKSUlJCSkpJCSkpJSWlpISUlJKSUlJKSkpJCSkpJSWlpISUlIKSUlJKSkpJCSkpJSWlpJSUlIISUlJKSkJJCSkpJSWlpJSUlIJSUlJKSkpJKSkpBSWkpLSUlJISUlJKSkJJKSkpBSWkpJSUlJJSUlJKSkhJKSkpBSWkpJSUhJJSUlJKSkhJKSkpBaWkpJSUgIJSUlIKSkhJKSkpBaWkpJSUkIJSUlIKSklJKSkBBaWkpJSUkJJSUlIKSklJKSkBJaWkpJSUkoJSUlAKSklJKSkBBaWkoBSUkoJSUgJKSklBKSklBaWkgBSUkoJSUhJKSklBKSklBaWkgJSUkoJSUgoKSkkBKSklBaWkIJSUkoJSUgpKSkkBKSklBaWkFJSUkgJSUkoKSkkBKSklBaWkEJSUkgJSUkoKSkkBKSklBaSkFJCUkgJSUkoKSEkpKCklBaSkkBSUkgJSUkoKSEkpICklBaSklBSQkkJCQkoKSEkpISAlBYSklBSQkkJAUkoKSEkpKSAlBYSElBSQkkJAQkoKSEkpKSAlhYSElBSQkkJAQEoKCAkpKSAlhYCglBQQklJAQEoKCAkpKSAlhYCAlBQQElJSQEoKCUkpKSAkhYCAlBQQElJSQEoKAQEpKSAkpICAlBQWAlJSQEgKAQEpKSAkpKSAlBQSAlJSQEgKAQEpKSgEpKSAkBQSAlJSQEhKAQEpKSwEpISAkBQCAlJSQAhISQEhKSQEpKSAEJQCAlJSWAhICQEhKQQEpKSAEJQCQkJSSAhICQEhKAQEhKSgEJQSAkJSSAhISQEhKAUEhKSQEJASAkJQSAhISQEhKAUEhKSQEJCSAkJQSAgISWEhKCUEhKCQEJCSAkJQCAgIQSEhICUEhKCQEBCSAkJQCggIQSEhICUFhKCQEBCCQkJQSggIQSEhIAUFhKCUEBCCQkJASggIQSEhIASEhKAUEBCCQkJACgoISSEhIASEhIAUEBCCwkJACggKQSkhIASFhIAUEBCCQkJACAgIQSkgIASFhIAUFBCCQkJASAgLASkgIASFhICQEBCCQkJASAoLASkoIASFhICQEBACUkBACAoJASkhIASEhICQEBACUkJACAoLASEhIASEhIAQEBYCUlJACAgJASEhIASkhIAQFBICQkJACAgJASEhKASkpIAQEBYCQkJACAgJASEgIASEpIAQEBICQkJACEgJASEgLASkhIAQEBICQkBQCAgJASEgJASEhIAQEBICQkBYCEhJASEgJASEgKAQEBICQkBICEgJASEgJASEgKAQEBICQkBICAgBASEgJASEgKAQkJICQkBICAgBASEgJASEgIAQEJICAkBICAoBASEgJAQEgIAQEIICAkBICAoAASEgJAUEgJAUFAICQkBICAoAASEgAAUEgJAUFAACQkBACAgAASEoAAUEgIAQFAACAkAACggAASkoAAQEgIAQEAACAlAACggAASkoAAQEgAAQEAACQlAACggAASkgAAQEoAAUEAACQlAACAgAASggAASEoAAUEAACUkAACAhAASAgAASFoAAUEIACUEAACAhAASAgAASEoAAQEIACUEAACApBASggAASAgAAQEIACUEAACAhBASAgAAWggAAQEIICQEAACkBBASAgAAWgoAAQEIICQFAACgABASAgAAWggAAUAIICQEAACkBBASAgBAWggAAUBAICQEAACkABASAABAWAgAAUAAICQEAICkABASgABASAgAAUhIICQAAICkABASgIBASAgAAUhIICQAAICEABASgIBAWAABAUgAICUBAICEIBASgIBAWAABAUgAICUAAICAIBACgABQSAABAQhAICUAAKCkIBICgABQSgABAQhAIAUAAICgJBICAIBQSAABAUBIIAUBAKCAIBICAIBQCAIBAQBAIAQBAKCAIBICAIBACAABAUBAJAQBAKAAIBICgIBACAABAQBAJAQBAKAAABICAIBACAABQQBAJAQBAIAAABICAIBICAABQABAJAQBAIAAIBICAIBICAIBAABAJAQBAIAAIBICAIBICAIBQABAJAQBAIAAEBIAAIBICAIBQAAAJAQBAKAAFBKAAIBICAIBQAAAJAABAKAAFBKAAABICAIBQAAoJAABAIAAFBIAAABICAABQAAoJAABAIAAFBIAAABYAAABQAgoJAABAIAAFBIAAEBYAgABAAgoJAAAAKAAEAIAAEBIAAIBAAAgJAAAAIAAEAIAAEBIAAIBAAggJAAAgIAAEAIAAEBIAAIBAAAgBAAAgKAAEAIAAEBIAAABAAAgBAAAgIAAEAIAAEBIAAEBAAAgBAAAgIAgEAIAAEBIAAEBAAAgBAAAgIAEEgIAAEAIAAEBAAAgBAAAgIAAEgIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      near: 'AAAAAAAA/P//////////HwAAAAAAAP7//////////wMAAAAAAAD//////////38AAAAAAADA//////////8PAAAAAAAAAP//////////AQAAAAAAAID/////////PwAAAAAAAAAA/////////wcAAAAAAAAAwP////////8AAAAAAAAAAPD///////8fAAAAAAAAAAD8////////AwAAAAAAAAAA/v//////fwAAAAAAAAAAwP///////w8AAAAAAAAAAPD///////8BAAAAAAAAAAD2//////8/AAAAAAAAAAAA/v//////BwAAAAAAAAAA8P///////wAAAAAAAAAAAP7//////x8AAAAAAAAAAMD///////8DAAAAAAAAAAD4//////9/AAAAAAAAAAAA////////DwAAAAAAAAAAwP///////wEAAAAAAAAAAPz//////z8AAAAAAAAAAAD///////8HAAAAAAAAAADw////////AAAAAAAAAAAA/P//////HxgABgAAAAAAwP////////MH4AEAAAAAAPD///////9/QH8AAAAAAAD/////////A+AfAAAAAADA/////////7/xQAAAAAAA/P//////////BBwA4AAAAP//////////f67/wD8AAOD//////////2/y//8fAAD8///////////+////PwDA/////////////////w8AwP////////////////8fAPj/////////////////BwD4/////////////////wAA/P///////////////z8AAPD///////////////8PAADg////////////////DwAA8P///////////////wcAAPz///////////////8BAAD+//////////////8fAACA////////////////BwAAgP//////////////fwAAAOD//////////////w8AAADw//////////////8DAAAA/J///////////ztwAAAAAPjA+P///////88DAAAAAACA8f////////8PAAAAAAAAesL///////93AAAAAAAA8D/8////////DwAAAAAAAP6H/////////x8AAAAAAOAf//////////8PAAAAAADw8///////////AQAAAAAAAPj/////////PwAAAAAAAOD//////////wcAAAAAAGDP/////////48AAAAAAAD4/P////////8HAAAAAAAAwP//////////MQAAAAAAAPj/////////fw8AAAAAAOD///////////8DAAAAAADA//////////8/AAAAAAAA/P//////////DwAAAAAAgP//////////vwMAAAAAAPj//////////98BAAAAAAD4//////////8/AAAAAAAA////////////DwAAAAAAwP///////////wMAAAAAAPD///////////8AAAAAAAD8//////////8fAAAAAACA////////////BwAAAAAA4P//////////fwAAAAAAAPz//////////x8AAAAAAID///////////8DAAAAAADw////////////AAAAAAAA/v//////////HwAAAAAAwP///////////wcAAAAAAPj//////////38AAAAAAAD///////////8fAAAAAADg////////////AwAAAAAA/P//////////fwAAAAAAgP///////////wcAAAAAAPD///////////8BAAAAAAD+//////////8fAAAAAADA////////////AwAAAAAA+P//////////fwAAAAAAAA==' };
    function bits(b64) { var s = atob(b64); return function (i) { return s.charCodeAt(i >> 3) >> (i & 7) & 1; }; }
    function lattice(n, b64) {
      var on = bits(b64), out = [], ga = Math.PI * (3 - Math.sqrt(5));
      for (var i = 0; i < n; i++) if (on(i)) {
        var z = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - z * z), o = (i * ga + Math.PI) % (2 * Math.PI) - Math.PI;
        out.push(r * Math.cos(o), r * Math.sin(o), z);
      }
      return out;
    }
    var far = lattice(MAP.n1, MAP.globe), mid = lattice(MAP.n2, MAP.mid), near = [];
    (function () {
      var on = bits(MAP.near);
      for (var y = 0; y < MAP.rows; y++) for (var x = 0; x < MAP.cols; x++) if (on(y * MAP.cols + x)) {
        var p = vec(MAP.la0 + y * MAP.sy, MAP.lo0 + (x + (y % 2) * 0.5) * MAP.sx); near.push(p[0], p[1], p[2]);
      }
    })();
    var line = [];
    for (var k = 0; k < CEBU; k += 50) line.push(k);
    line.push(DOVER, CALAIS, CEBU); line.sort(function (a, b) { return a - b; });
    var path = line.map(point);

    var css = getComputedStyle(document.documentElement);
    function token(n) { return css.getPropertyValue(n).trim(); }
    var INK = token('--ink'), TEAL = token('--teal'), PLUM = token('--plum'), PAPER = token('--bg');
    var g = canvas.getContext('2d'), W = 0, H = 0;
    var cam = { c: STOPS[0], lr: 9 }, view = { c: STOPS[0], lr: 9 }, km = 0, dragged = false;

    function step(a, x, y) { x = Math.max(0, Math.min(1, (a - x) / (y - x))); return x * x * (3 - 2 * x); }
    /* where to look from, and how close, to fit the line so far */
    function aim(total) {
      var ext = Math.min(total, CEBU), span = Math.max(ext, 230), half = span / 2 / EARTH, S = Math.min(W, H);
      var fit = Math.log(S * 0.37 / Math.sin(half)), roomy = Math.log(S * 1.3), t = step(span, 400, 1500);
      view.c = point(ext / 2);
      view.lr = t < 1 ? fit + (Math.min(fit, roomy) - fit) * t : Math.min(fit, roomy);
    }
    function draw() {
      if (!W) return;
      var R = Math.exp(cam.lr), c = cam.c, e = unit([-c[1], c[0], 0]);
      var n = [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]];
      var cx = W / 2, cy = H / 2;
      function put(p) { return { x: cx + R * dot(p, e), y: cy - R * dot(p, n), z: dot(p, c) }; }
      g.clearRect(0, 0, W, H);
      g.lineCap = 'round';
      var ball = 1 - step(cam.lr, Math.log(W * 0.7), Math.log(W * 2));
      if (ball > 0) {   /* the sea: a pale disc that comes in as the view pulls out, so the globe reads as a ball */
        g.globalAlpha = ball; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = PAPER; g.fill();
      }
      function land(pts, alpha, len) {
        if (alpha < 0.02) return;
        g.strokeStyle = TEAL; g.lineWidth = Math.min(2, len * 0.62);
        for (var b = 0; b < 3; b++) {   /* fainter towards the edge of the ball */
          g.globalAlpha = alpha * [0.3, 0.55, 0.85][b];
          g.beginPath();
          for (var i = 0; i < pts.length; i += 3) {
            var x = pts[i], y = pts[i + 1], z = pts[i + 2], depth = x * c[0] + y * c[1] + z * c[2];
            if (depth < 0.04 || (depth < 0.35 ? 0 : depth < 0.65 ? 1 : 2) !== b) continue;
            var sx = cx + R * (x * e[0] + y * e[1]), sy = cy - R * (x * n[0] + y * n[1] + z * n[2]);
            if (sx < -6 || sy < -6 || sx > W + 6 || sy > H + 6) continue;
            var l = len * (0.5 + (i * 7 % 10) / 10) / 2;   /* the homepage's specks: short dashes of mixed length */
            g.moveTo(sx - l, sy); g.lineTo(sx + l, sy);
          }
          g.stroke();
        }
      }
      var close = step(cam.lr, Math.log(W * 7), Math.log(W * 13)), wide = step(cam.lr, Math.log(W * 0.62), Math.log(W * 0.95));
      /* dashes sized to the gaps between points, so rows never run together on a small screen */
      land(far, 1 - wide, Math.min(3, R * 0.011)); land(mid, wide * (1 - close), Math.min(4, R * 0.006)); land(near, close, Math.min(4, R * 0.00026));

      function trace(from, to, colour, width, alpha) {
        g.globalAlpha = alpha; g.strokeStyle = colour; g.lineWidth = width; g.lineJoin = 'round';
        g.beginPath();
        var down = false;
        function go(p) { p = put(p); if (p.z < 0) { down = false; return; } if (down) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); down = true; }
        go(point(from));
        for (var i = 0; i < line.length; i++) if (line[i] > from && line[i] < to) go(path[i]);
        go(point(to)); g.stroke();
      }
      var laps = Math.floor(km / CEBU), rest = km - laps * CEBU, here = laps % 2 ? CEBU - rest : rest;
      trace(0, CEBU, INK, 1, 0.35);
      if (laps) trace(0, CEBU, PLUM, 5, 0.45);   /* a finished crossing */
      if (rest > 0.5) trace(laps % 2 ? here : 0, laps % 2 ? CEBU : here, PLUM, 3, 1);

      function dotAt(p, r, fill) {
        p = put(p); if (p.z < 0) return p;
        g.globalAlpha = 1; g.beginPath(); g.arc(p.x, p.y, r + 2, 0, 7); g.fillStyle = PAPER; g.fill();
        g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = fill; g.fill();
        return p;
      }
      function name(stop, text, dx, dy, align, alpha) {
        var p = dotAt(STOPS[stop], alpha > 0.02 ? 3.5 : 0, INK);
        if (p.z < 0 || alpha < 0.02) return;
        g.globalAlpha = alpha; g.font = '600 14px "Bricolage Grotesque", sans-serif'; g.textAlign = align;
        g.lineWidth = 4; g.strokeStyle = PAPER; g.lineJoin = 'round'; g.strokeText(text, p.x + dx, p.y + dy);
        g.fillStyle = INK; g.fillText(text, p.x + dx, p.y + dy);
      }
      name(0, 'London', 0, -13, 'center', 1);
      if (close > 0.02) { name(1, 'Dover', -10, 18, 'right', close); name(2, 'Calais', 10, 18, 'left', close); }
      if (close < 0.98) name(3, 'Cebu', 10, 16, 'left', 1 - close);
      dotAt(point(here), 7, PLUM);
      g.globalAlpha = 1;
    }

    /* One go: the first crossing speeds up as the view pulls out, then the laps at an even pace. Nothing loops. */
    var go = null, raf = 0, before = 0;
    function progress(t) {
      var one = Math.min(go.km, CEBU), k = Math.max(0.01, Math.log(one / 90)), laps = Math.max(0, go.km - CEBU) / CEBU;
      var t1 = 1.4 + k * 0.32, t2 = Math.min(2.4, laps * 0.6);
      go.over = t >= t1 + t2;
      if (go.over) return go.km;
      return t < t1 ? one * (Math.exp(k * t / t1) - 1) / (Math.exp(k) - 1) : one + laps * CEBU * (t - t1) / t2;
    }
    function frame(now) {
      raf = 0;
      var dt = Math.min(0.05, (now - before) / 1000 || 0.016); before = now;
      if (go && !go.over) { go.t += dt; km = progress(go.t); aim(km); odo.textContent = num(km); }
      var f = 1 - Math.exp(-dt / 0.08), left = Math.abs(view.lr - cam.lr) + 1 - dot(view.c, cam.c);
      cam.lr += (view.lr - cam.lr) * f;
      if (!dragged) cam.c = unit([0, 1, 2].map(function (i) { return cam.c[i] + (view.c[i] - cam.c[i]) * f; }));
      draw();
      if ((go && !go.over) || (!dragged && left > 1e-5)) raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf) { before = performance.now(); raf = requestAnimationFrame(frame); } }
    function settle() {   /* the finished picture, with no journey */
      go = null; aim(km); cam.c = view.c; cam.lr = view.lr; odo.textContent = num(km); draw();
    }
    function set(play) {
      var verb = chosen(speedBar), f = FUEL[chosen(fuelBar)], total = f.h * SPEED[verb];
      var time = ' (' + (f.h < 100 ? duration(f.h * 60) : count(f.h, 'hour')) + ')';
      var words = verb + ' for as long as ' + (/,$/.test(f.why) ? f.why.slice(0, -1) + time + ',' : f.why + time) + ' and ' + outcome(verb.toLowerCase(), total);
      if (say.textContent !== words) say.textContent = words;   /* the same words again would be read out again */
      dragged = false; km = total;
      if (!play || calm()) return settle();
      km = 0; go = { km: total, t: 0, over: false };
      wake();
    }
    chips(fuelBar, function () { seen = true; set(true); });
    chips(speedBar, function () { seen = true; set(true); });

    /* spin it: sideways and up or down with a mouse, sideways on a touch screen so the page still scrolls */
    var hold = null;
    canvas.addEventListener('pointerdown', function (e) { hold = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (!hold) return;
      var R = Math.max(Math.exp(cam.lr), 1), c = cam.c, lat = Math.asin(c[2]), lon = Math.atan2(c[1], c[0]);
      lon -= (e.clientX - hold.x) / R / Math.max(0.3, Math.cos(lat));
      if (e.pointerType === 'mouse') lat = Math.max(-1.3, Math.min(1.3, lat + (e.clientY - hold.y) / R));
      hold = { x: e.clientX, y: e.clientY };
      cam.c = vec(lat * 180 / Math.PI, lon * 180 / Math.PI); dragged = true;
      if (!raf) draw();
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function () { hold = null; }); });

    function size() {
      var w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!w || (w === W && h === H)) return;
      W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (go && !go.over) return;
      if (dragged) draw(); else settle();
    }
    var seen = false;
    set(false); size();
    new ResizeObserver(size).observe(canvas);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!raf) draw(); });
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
    function show(y) {
      $$('button', chart).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.v === String(y.year))); });
      panel.textContent = '';
      var head = el('div', 'yd-head');
      head.appendChild(el('p', 'yd-year display', String(y.year)));
      var say = el('p', 'yd-say', num(y.hours) + ' hours, or ' + duration(y.minutesADay) + ' a day. ');
      say.appendChild(link(y.artist.url, 'text-link', y.artist.name));
      say.appendChild(document.createTextNode(' came first with ' + count(y.artist.plays, 'play') + '.'));
      head.appendChild(say);
      panel.appendChild(head);
      var ol = el('ol', 'yd-songs');
      y.songs.forEach(function (s) {
        var li = el('li'); li.appendChild(art(s.image, 'rank-art yd-art', 300));
        var t = el('div');
        t.appendChild(link(s.url, 'wall-name', s.name)); t.appendChild(el('p', 'wall-by', s.artist)); t.appendChild(el('span', 'plays', count(s.plays, 'play')));
        li.appendChild(t); ol.appendChild(li);
      });
      panel.appendChild(ol);
    }
    d.years.forEach(function (y) {
      var li = el('li'), b = el('button', 'yc'); b.type = 'button'; b.dataset.v = y.year;
      b.setAttribute('aria-label', y.year + ': ' + num(y.hours) + ' hours, ' + y.artist.name + ' most played');
      b.style.setProperty('--h', y.hours / top.hours);
      b.appendChild(el('span', 'yc-n', num(y.hours) + (y === top ? ' hours' : '')));
      b.appendChild(art(y.artist.image, 'yc-face', 56));
      b.appendChild(el('span', 'yc-bar'));
      b.appendChild(el('span', 'yc-year', String(y.year)));
      b.addEventListener('click', function () { show(y); });
      li.appendChild(b); chart.appendChild(li);
    });
    show(top);
    var on = $('[aria-pressed="true"]', chart);   /* on a phone the chart scrolls sideways: start with the chosen year in the middle */
    chart.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - chart.clientWidth / 2;
  }

  /* ---------- Which have I played more? ---------- */
  function pairs(d) {
    var box = $('[data-pair]'), said = $('[data-pair-say]'), next = $('[data-pair-next]');
    var run = 0, best = 0, used = [], now = null, following = null;
    function pick() {
      for (var tries = 0; tries < 200; tries++) {
        var a = d.pairs[Math.floor(Math.random() * d.pairs.length)], b = d.pairs[Math.floor(Math.random() * d.pairs.length)];
        var gap = Math.max(a.plays, b.plays) / Math.min(a.plays, b.plays);
        if (a !== b && a.artist !== b.artist && gap >= 1.15 && (tries > 150 || (used.indexOf(a) < 0 && used.indexOf(b) < 0))) break;
      }
      used = used.concat(a, b).slice(-10);
      [a, b].forEach(function (s) { new Image().src = s.image; });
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
        line.appendChild(link(s.url, 'text-link', 'Open in Spotify')); line.lastChild.setAttribute('aria-label', 'Open ' + s.name + ' in Spotify');
        side.appendChild(line);
      });
      said.textContent = (right ? 'Right. ' : 'No, ') + more.name + (right ? ' wins, ' : ' wins, ') + more.plays + ' to ' + less.plays + '.' +
        (right && run > 1 ? ' That\'s ' + run + ' in a row.' : !right && best > 1 ? ' Your best run is ' + best + '.' : '');
      next.hidden = false; next.focus({ preventScroll: true });
      following = pick();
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
      said.textContent = 'Pick the one you think I\'ve played more.'; next.hidden = true;
      if (!first) $('button', box).focus({ preventScroll: true });
    }
    next.addEventListener('click', function () { deal(false); });
    deal(true);
  }

  /* ---------- What else it adds up to ---------- */
  function addsUp(d) {
    var bar = $('[data-sum-pick]'), out = $('[data-sum]');
    var TITANIC = 194.6 / 60, MOON = 384400 * 2, SOUND = 0.343 * 3600, WEMBLEY = 90000, ALBERT = 5272;   /* hours, km there and back, km an hour, seats, places */
    var SAY = {
      films: function () { return num(Math.round(d.hours / TITANIC / 10) * 10) + ' viewings of Titanic. It sinks every time.'; },
      moon: function () { return Math.floor(d.hours * SOUND / MOON) + ' trips to the Moon and back at the speed of sound. Shame sound can\'t travel through space.'; },
      wembley: function () { return 'One song for every seat at Wembley, with ' + num(d.plays - WEMBLEY) + ' people still queuing outside.'; },
      albert: function () { return num(d.artistCount) + ' artists. Put them all in the Royal Albert Hall and there\'s room for ' + num(ALBERT - d.artistCount) + ' people to watch.'; },
      days: function () { return Math.floor(d.topArtist.hours / 24) + ' days and nights of nothing but ' + d.topArtist.name + ', who gets one play in every ' + Math.round(d.plays / d.topArtist.plays) + '.'; },
      skips: function () { return num(d.skips) + ' songs skipped inside 30 seconds. That\'s one in every ' + Math.round(d.started / d.skips) + ' I start.'; }
    };
    function show(k) { out.textContent = SAY[k](); }
    chips(bar, show); show(chosen(bar));
  }
})();

/* Spotify listening: the now-playing card (Now and Listening pages) and the Year in music page. The rest of the
   Listening page is in listening.js, which uses the helpers shared at the end of this file (window.siteMusic).
   Data comes from the music.jiomiguelong.uk Worker (source in _not-for-repo/music-worker/), which holds the
   Spotify sign-in; this file only reads its JSON. Everything Spotify returns is inserted as text, never HTML. */
(function () {
  'use strict';
  var API = window.MUSIC_API || 'https://music.jiomiguelong.uk';

  function get(path) {
    /* give up after 10 s, so a hung Worker shows the offline state instead of "Checking Spotify…" for ever */
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 10000);
    return fetch(API + path, { credentials: 'omit', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) { var e = new Error(d.error || r.status); e.status = r.status; e.data = d; throw e; } return d; });
    }).finally(function () { clearTimeout(timer); });
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function link(href, cls, text) {
    var a = el(href ? 'a' : 'span', cls, text);
    if (href) { a.href = href; a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  function art(src, cls, size) {
    if (!src) { var d = el('span', cls + ' is-empty'); d.setAttribute('aria-hidden', 'true'); return d; }
    var i = el('img', cls); i.src = src; i.alt = ''; i.width = size; i.height = size; i.loading = 'lazy'; i.decoding = 'async';
    return i;
  }
  function names(list) {
    var f = document.createDocumentFragment();
    list.forEach(function (a, i) {
      if (i) f.appendChild(document.createTextNode(', '));
      f.appendChild(link(a.url, '', a.name));
    });
    return f;
  }
  function ago(iso) {
    var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 90) return 'a minute ago';
    if (s < 3600) return Math.round(s / 60) + ' minutes ago';
    if (s < 5400) return 'an hour ago';
    if (s < 86400) return Math.round(s / 3600) + ' hours ago';
    if (s < 172800) return 'yesterday';
    return Math.round(s / 86400) + ' days ago';
  }
  function setStatus(box, text) {
    box.textContent = '';
    box.appendChild(el('p', 'music-status', text));
  }
  var OFFLINE = 'Spotify is not answering just now, so there is nothing to show. Try again later.';

  /* ---------- Now playing (Now page and Listening page) ---------- */
  [].forEach.call(document.querySelectorAll('[data-now-playing]'), function (box) {
    var timer = null, lastKey = '';
    var hideOff = box.closest('[data-music-optional]');
    /* Listening page: the heading itself says whether this is on now or was the last thing, so the card needn't */
    var title = box.dataset.nowPlaying === 'first' && box.closest('section').querySelector('h2');
    function draw(d) {
      if (!d.track) { setStatus(box, 'Nothing played lately.'); lastKey = ''; return; }
      var key = d.playing + '|' + d.track.url + '|' + (d.played_at || '');
      if (key === lastKey) return;   /* unchanged: leave the DOM (and any screen reader) alone */
      lastKey = key;
      var t = d.track;
      box.textContent = '';
      var card = el('div', 'np' + (d.playing ? ' is-playing' : ''));
      var cover = art(t.album && t.album.image, 'np-art', 96);
      if (box.dataset.nowPlaying === 'first') cover.loading = 'eager';   /* top of the page: never wait for it */
      card.appendChild(cover);
      var text = el('div', 'np-text');
      var state = el('p', 'np-state');
      if (d.playing) {
        var eq = el('span', 'np-eq'); eq.setAttribute('aria-hidden', 'true');
        eq.appendChild(el('i')); eq.appendChild(el('i')); eq.appendChild(el('i'));
        state.appendChild(eq);
        state.appendChild(document.createTextNode('Listening now'));
      } else {
        state.textContent = d.played_at ? 'Last played ' + ago(d.played_at) : 'Last played';
      }
      if (title) {
        title.firstChild.data = d.playing ? 'Right now' : 'Last played';
        state.textContent = d.playing || !d.played_at ? '' : ago(d.played_at).replace(/^a/, 'A').replace(/^y/, 'Y');
      }
      if (state.textContent) text.appendChild(state);
      text.appendChild(link(t.url, 'np-track', t.name));
      var by = el('p', 'np-by'); by.appendChild(names(t.artists));
      /* a single is its own album: naming it twice says nothing */
      if (t.album && t.album.name.toLowerCase() !== t.name.toLowerCase()) { by.appendChild(document.createTextNode(' · ')); by.appendChild(link(t.album.url, '', t.album.name)); }
      text.appendChild(by);
      card.appendChild(text);
      box.appendChild(card);
    }
    function poll() {
      get('/now').then(function (d) { if (hideOff) hideOff.hidden = false; draw(d); }, function () {
        if (lastKey) return;
        if (hideOff) hideOff.hidden = true; else setStatus(box, OFFLINE);   /* the Now page drops the row rather than show an error */
      })
        .then(function () { schedule(); });
    }
    function schedule() {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(poll, 30000);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) clearTimeout(timer); else poll(); });
    poll();
  });

  /* ---------- Year in music ---------- */
  var yearBox = document.querySelector('[data-year]');
  if (yearBox) {
    var q = new URLSearchParams(location.search).get('y');
    get('/year' + (q ? '?y=' + encodeURIComponent(q) : '')).then(drawYear, function (err) {
      /* January to November with no saved year yet (the first year): show this year so far */
      if (!q && err.status === 404) return get('/year?y=' + new Date().getFullYear()).then(drawYear);
      throw err;
    }).catch(function () { setStatus(yearBox, OFFLINE); yearBox.setAttribute('aria-busy', 'false'); });
  }
  function drawYear(d) {
    yearBox.textContent = '';
    yearBox.setAttribute('aria-busy', 'false');
    [].forEach.call(document.querySelectorAll('[data-year-label]'), function (n) { n.textContent = d.year; });
    document.title = 'Jio Miguel Ong’s ' + d.year + ' in music';
    var note = document.querySelector('[data-year-note]');
    if (note) note.textContent = d.final
      ? 'Frozen on 31 December ' + d.year + '. Spotify counts roughly the last twelve months, so this is the year as it stood then.'
      : 'Still being written: the numbers move until 31 December, then this page freezes. Spotify counts roughly the last twelve months, not the calendar year.';
    if (!d.tracks.length) { setStatus(yearBox, 'Not enough listening yet.'); return; }

    var s = d.stats, lead = d.artists[0];
    /* Claim: the year's top artist */
    if (lead) {
      var hero = el('div', 'yr-hero');
      hero.appendChild(art(lead.image, 'yr-hero-art', 220));
      var ht = el('div', 'yr-hero-text');
      ht.appendChild(el('p', 'yr-kicker', 'Most played artist'));
      ht.appendChild(link(lead.url, 'yr-hero-name display', lead.name));
      if (s.topArtistTracks > 1) ht.appendChild(el('p', 'yr-hero-sub', s.topArtistTracks + ' of my top ' + s.sample + ' tracks are theirs.'));
      hero.appendChild(ht);
      yearBox.appendChild(hero);
    }
    /* Figures */
    /* sentences, not number tiles: a song called "777" set large read as a count */
    var figs = el('div', 'yr-figs');
    function fig(before, strong, after) { var f = el('p'); f.appendChild(document.createTextNode(before)); f.appendChild(el('strong', '', String(strong))); f.appendChild(document.createTextNode(after)); figs.appendChild(f); }
    fig('My most played track was ', d.tracks[0].name, ', by ' + d.tracks[0].artists.map(function (a) { return a.name; }).join(', ') + '.');
    fig('My top ' + s.sample + ' tracks came from ', s.artistsInTopTracks + ' different artists', '.');
    if (s.decades.length) {
      var topDec = s.decades.slice().sort(function (a, b) { return b.count - a.count; })[0];
      if (topDec.count > s.sample / 2) fig('Most of them were released in the ', topDec.decade + 's', '.');   /* no clear majority: the bars below say it better */
    }
    yearBox.appendChild(figs);

    /* Top tracks and artists */
    var cols = el('div', 'top-grid');
    var tc = el('div', 'top-col'); tc.appendChild(el('h2', '', 'Top tracks'));
    var tl = el('ol', 'rank rank-tracks');
    d.tracks.slice(0, 10).forEach(function (t) {
      var li = el('li'); li.appendChild(art(t.album && t.album.image, 'rank-art', 56));
      var b = el('div', 'rank-text'); b.appendChild(link(t.url, 'rank-name', t.name));
      var by = el('p', 'rank-by'); by.appendChild(names(t.artists)); b.appendChild(by); li.appendChild(b); tl.appendChild(li);
    });
    tc.appendChild(tl);
    var ac = el('div', 'top-col'); ac.appendChild(el('h2', '', 'Top artists'));
    var al = el('ol', 'rank rank-artists');
    d.artists.slice(0, 10).forEach(function (a) {
      var li = el('li'); li.appendChild(art(a.image, 'rank-art', 56));
      var b = el('div', 'rank-text'); b.appendChild(link(a.url, 'rank-name', a.name));
      if (a.genres && a.genres.length) b.appendChild(el('p', 'rank-by', a.genres.slice(0, 2).join(', ')));
      li.appendChild(b); al.appendChild(li);
    });
    ac.appendChild(al);
    cols.appendChild(tc); cols.appendChild(ac);
    yearBox.appendChild(cols);

    /* Decades */
    if (s.decades.length > 1) {
      var dec = el('section', 'yr-block'); dec.appendChild(el('h3', '', 'When my top tracks were released'));
      var max = Math.max.apply(null, s.decades.map(function (x) { return x.count; }));
      var ul = el('ul', 'bars');
      s.decades.forEach(function (x) {
        var li = el('li'); li.appendChild(el('span', 'bar-label', x.decade + 's'));
        var track = el('span', 'bar-track'); var fill = el('span', 'bar-fill');
        fill.style.width = (x.count / max * 100) + '%'; track.appendChild(fill); li.appendChild(track);
        li.appendChild(el('span', 'bar-n', x.count + (x.count === 1 ? ' track' : ' tracks')));
        ul.appendChild(li);
      });
      dec.appendChild(ul); yearBox.appendChild(dec);
    }
    /* Albums that kept coming back */
    if (s.albums.length) {
      var ab = el('section', 'yr-block'); ab.appendChild(el('h3', '', 'Albums I kept going back to'));
      var aul = el('ul', 'albums');
      s.albums.forEach(function (x) {
        var li = el('li'); li.appendChild(art(x.image, 'album-art', 160));
        li.appendChild(link(x.url, 'album-name', x.name));
        li.appendChild(el('p', 'rank-by', (x.artist ? x.artist + ' · ' : '') + x.count + ' tracks in my top ' + s.sample));
        aul.appendChild(li);
      });
      ab.appendChild(aul); yearBox.appendChild(ab);
    }
    /* Genres (Spotify may return none) */
    if (s.genres.length) {
      var g = el('section', 'yr-block'); g.appendChild(el('h3', '', 'Genres, as Spotify files them'));
      var gl = el('p', 'genre-list');
      s.genres.forEach(function (x) { gl.appendChild(el('span', 'chip', x)); });
      g.appendChild(gl); yearBox.appendChild(g);
    }
  }

  window.siteMusic = { get: get, el: el, link: link, art: art, names: names, setStatus: setStatus, OFFLINE: OFFLINE };
})();

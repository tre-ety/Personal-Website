/* Page transitions, one per page (29 Dec 2026; they replaced the black hole of 13 Dec, because
   one transition everywhere grows old; Miguel asked for several). A jump from the top bar or the Ctrl+K palette brings the next page in its
   own way, so the change of page says where you are going:

     gust      About, and any page without one   a gust of the homepage's confetti clears the old page
     board     Work and the case studies         the page is dragged off like a ticket on a board, the next one in
     lines     Writing, the posts, Research      a marker goes over the page and leaves the new one behind it
     years     Experience, Education, Timeline   down a timeline, past the page's own years, to the new page
     shutter   Photography                       the iris of a lens closes on one page and opens on the next
     leaf      Bookshelf                         the old page turns like the leaf of a book
     record    Listening, Year in music          a record rolls across and leaves the new page behind it
     plane     Get in touch                      the old page folds into a paper plane and is sent

   - Cross-document View Transitions (Chrome and Edge 126+, Safari 18.2+, Firefox 162+). Anywhere else, and for
     every other way of moving (footer, links in the text, back and forward, reload), the page loads as before.
   - Reduced motion and the homepage's Pause motion both switch it off. A jump that took more than 1.5 seconds to
     load skips it, so a slow connection never waits for an animation as well.
   - Each takes 0.62 to 0.76 s. The browser moves its own pictures of the two pages, and whatever else a move needs
     (blades, a record, specks) is drawn once and then only moved, so nothing is worked out frame by frame.
   - The top bar stays still and on top. A click or a key while a move plays ends it and still counts.
   - The styles are written here, for the one move that is about to play; shared.css only opts in and names the bar.
     Colours are the tokens of shared.css, so they follow the design and the season.
   - To add one: a function in MOVES and a line in ROUTES. To send a page to another: change its line in ROUTES.
   - Loaded in <head> without defer on every page with the top bar: the arriving page has to be ready before its
     first frame. Lyrical (/lyrical/) is left out: it does not opt in, and a jump there is never recorded.
   - The "bh" in the storage keys is from the black hole; other scripts read them, so they keep their names.
   This file also holds the first-visit intro (the jm mark lines up confetti like a magnet, then lets it go): see
   the second part, after the transitions. */
(function () {
  'use strict';
  var KEY = 'bh-jump', STILL = 'bh-still', MAX_WAIT = 1500;
  var ROUTES = [
    [/^\/work(\/|$)/, 'board'],
    [/^\/(writing(\/|$)|research$)/, 'lines'],
    [/^\/(experience|education|timeline)$/, 'years'],
    [/^\/photography$/, 'shutter'],
    [/^\/bookshelf$/, 'leaf'],
    [/^\/(listening|year-in-music)$/, 'record'],
    [/^\/socials$/, 'plane']
  ];
  var doc = document.documentElement, ss;
  try { ss = window.sessionStorage; ss.getItem(KEY); } catch (e) { return; }
  if (!window.matchMedia || !window.URL) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* "/work", "/work.html" and "/work/" are the same page; "" is the homepage. Null for other sites. */
  function path(href) {
    var u = new URL(href, location.href);
    return u.origin !== location.origin ? null : u.pathname.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/$/, '');
  }
  function read() { try { return JSON.parse(ss.getItem(KEY) || 'null'); } catch (e) { return null; } }

  /* ---------- Leaving a page ---------- */

  /* Pause motion lives on the homepage only; its state is remembered for the visit, so pausing there also stills
     the jumps from every other page. Without the button on the page, the last state seen stands. */
  function still() {
    var t = document.querySelector('.motion-toggle');
    if (t && !t.hidden) {
      var s = /play/i.test(t.textContent);   /* the label reads "Play motion" while paused */
      try { ss.setItem(STILL, s ? '1' : ''); } catch (e) {}
      return s;
    }
    return ss.getItem(STILL) === '1';
  }

  /* Notes that a jump started, for the next page to read. palette.js calls this as window.siteJump. */
  function jump(href) {
    try {
      var to = path(href);
      if (to === null || to === path(location.href) || /^\/lyric/.test(to)) { ss.removeItem(KEY); return; }
      ss.setItem(KEY, JSON.stringify({ to: to, t: Date.now(), still: still() }));
    } catch (e) {}
  }
  window.siteJump = jump;

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target : null;
    if (!el) return;
    if (el.closest('.motion-toggle')) { setTimeout(still, 0); return; }
    var a = el.closest('a[href]');
    if (!a || !a.closest('.nav') || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
        (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    jump(a.href);
  });

  /* The last moment on the old page: anything but a fresh top-bar or palette jump to this exact page skips the
     transition (a normal load). For a jump, the top bar is named so it stays still. */
  window.addEventListener('pageswap', function (e) {
    var vt = e.viewTransition, act = e.activation;
    if (!vt) return;
    var j = read();
    if (!j || j.still || reduce.matches || !act || !act.entry || path(act.entry.url) !== j.to ||
        (act.navigationType !== 'push' && act.navigationType !== 'replace') || Date.now() - j.t > MAX_WAIT) {
      try { ss.removeItem(KEY); } catch (err) {}
      vt.skipTransition();
      return;
    }
    /* on a phone the jump comes from the open menu: shut it first, so the bar matches the next page's and stays put */
    var tg = document.querySelector('.nav-toggle[aria-expanded="true"]'), menu = tg && document.getElementById(tg.getAttribute('aria-controls'));
    if (menu) { tg.setAttribute('aria-expanded', 'false'); menu.classList.remove('is-open'); }
    var more = document.querySelector('.nav-more[aria-expanded="true"]');   /* and the open "Creatives" list */
    if (more) more.setAttribute('aria-expanded', 'false');
    doc.classList.add('mv-out');
  });
  window.addEventListener('pageshow', function (e) {   /* back from the cache: the page is whole again */
    if (e.persisted) doc.classList.remove('mv-out');
  });

  /* ---------- Arriving on a page ---------- */

  var j = read();
  try { ss.removeItem(KEY); } catch (e) {}   /* a note is good for one page load only */
  var go = !!j && j.to === path(location.href) && !j.still && !reduce.matches && Date.now() - j.t < MAX_WAIT;
  if (go) doc.classList.add('mv');

  function tidy() {
    if (!doc.classList.contains('mv')) return;
    doc.classList.remove('mv');
    document.dispatchEvent(new Event('mv-end'));   /* season.js: the street trees can grow now */
  }

  window.addEventListener('pagereveal', function (e) {
    var vt = e.viewTransition;
    if (!vt) { if (go) { go = false; tidy(); } return; }
    if (!go) { vt.skipTransition(); return; }   /* only top-bar and palette jumps animate */
    go = false;
    var style, layer, part = location.hash && document.getElementById(location.hash.slice(1));
    if (part) part.scrollIntoView();   /* About is part-way down the homepage: start there, not with a long scroll */
    try {
      var nav = document.querySelector('.nav'), here = path(location.href), name = 'gust';
      ROUTES.some(function (r) { if (r[0].test(here)) { name = r[1]; return true; } });
      var m = MOVES[name](window.innerWidth, window.innerHeight, nav ? nav.offsetHeight : 0);
      style = document.createElement('style');
      style.textContent = BASE + m.css;
      document.head.appendChild(style);
      if (m.layer) {   /* what the move needs besides the two pages, in one layer above them (under the top bar) */
        layer = document.createElement('div');
        layer.className = 'mv-layer'; layer.setAttribute('aria-hidden', 'true');
        layer.innerHTML = m.layer;
        document.body.appendChild(layer);
        if (m.draw) m.draw(layer);
      }
    } catch (err) { vt.skipTransition(); }
    /* While it plays, the browser gives every click to the page as a whole. So a click ends the move at once and then
       goes to whatever is under it: nobody waits for an animation. */
    function press(ev) {
      if (ev.target !== doc) return;
      vt.skipTransition();
      vt.finished.then(function () {
        var el = document.elementFromPoint(ev.clientX, ev.clientY), hit = el && el.closest('a[href],button,summary,input');
        if (!hit || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        hit.focus(); hit.click();
      });
    }
    function key(ev) { if (!ev.repeat) vt.skipTransition(); }   /* so does any key, which then does what it does */
    doc.addEventListener('click', press);
    document.addEventListener('keydown', key, true);
    function done() {
      doc.removeEventListener('click', press);
      document.removeEventListener('keydown', key, true);
      if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
      if (style && style.parentNode) style.parentNode.removeChild(style);
      tidy();
    }
    vt.finished.then(done, done);
  });

  /* ---------- The moves ---------- */

  /* The browser's own cross-fade is switched off: both pages are solid, the new one on top, until a move says so */
  var OLD = 'html.mv::view-transition-old(root)', NEW = 'html.mv::view-transition-new(root)';
  var BASE =
    'html.mv::view-transition{background:var(--bg)}' +
    OLD + ',' + NEW + '{animation:none;mix-blend-mode:normal}' +
    'html.mv::view-transition-group(site-nav){z-index:2}' +
    'html.mv::view-transition-group(mv-layer),html.mv::view-transition-new(mv-layer){animation:none}' +
    '.mv-layer{position:fixed;top:0;left:0;width:100vw;height:100vh;overflow:hidden;pointer-events:none;z-index:2147483000;view-transition-name:mv-layer}' +
    '.mv-layer *{position:absolute;display:block}';

  /* frames('x', [[0, 'opacity:0'], [100, 'opacity:1']]) is @keyframes x */
  function frames(name, stops) {
    return '@keyframes ' + name + '{' + stops.map(function (s) { return +s[0].toFixed(2) + '%{' + s[1] + '}'; }).join('') + '}';
  }
  /* frames worked out from a function of time (0 to 1), for what no single curve describes */
  function film(name, n, at) {
    for (var s = [], i = 0; i <= n; i++) s.push([100 * i / n, at(i / n)]);
    return frames(name, s);
  }
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function smooth(p) { p = clamp(p); return p * p * (3 - 2 * p); }
  function land(p) { return 1 - Math.pow(1 - clamp(p), 3); }   /* quick off the mark, soft to a stop: how things arrive */
  function mix(a, b, p) { return a + (b - a) * p; }
  function px(v) { return Math.round(v * 10) / 10 + 'px'; }
  function dark(pc) { return 'color-mix(in srgb,var(--ink) ' + pc + '%,var(--bg))'; }   /* ink, with some paper in it */

  /* Each gets the window's width and height and the height of the top bar, and gives back its styles, and the markup
     of its layer if it has one. All of them: something has visibly moved within 0.1 s of the start, what arrives comes
     to rest softly, what leaves does not slow down on its way out, and it is over in 0.62 to 0.76 s. */
  var MOVES = {

    /* A gust of the homepage's specks (its size and shape: round dashes, 2 px by 3 to 10 px) blows in from the left. The
       old page goes with it, behind a soft and uneven edge, like the front of a cloud, that travels under the thick of
       the specks. The last of them fade, so none is left lying over the text. */
    gust: function (W, H) {
      var T = 700, L = Math.round(Math.max(520, W * 0.8)), D = Math.round(Math.max(56, Math.min(120, W * 0.075)));
      function front(t) { return mix(-L * 0.38, W + L * 0.36, 0.7 * t + 0.3 * smooth(t)); }   /* where the thick of it is: off the screen at first */
      function sheet(name, lead, extra) {
        return film(name, 20, function (t) { return 'transform:translate3d(' + px(front(t) - L / 2 + lead + extra * t) + ',0,0);opacity:' + clamp((1 - t) / 0.25).toFixed(2); });
      }
      /* The edge is made of gradients (a picture might not have loaded by the first frame): the rest of the page, and in
         front of it two rows of puffs of different heights, which slide past each other as they go. */
      function at(t) { var x = Math.min(front(t), W + D * 1.4); return px(x) + ' 0,' + px(x - D * 0.86) + ' ' + px(70 * t) + ',' + px(x - D * 0.5) + ' ' + px(-90 * t - 40); }
      return {
        css: film('mv-gust', 20, function (t) { return '-webkit-mask-position:' + at(t) + ';mask-position:' + at(t); }) +
          sheet('mv-gust-a', 0, 0) + sheet('mv-gust-b', -L * 0.35, W * 0.5) +
          OLD + '{z-index:1;animation:mv-gust ' + T + 'ms linear both;' + ['-webkit-', ''].map(function (v) {
            return v + 'mask-image:linear-gradient(to right,transparent,#000 ' + Math.round(D * 0.45) + 'px),radial-gradient(closest-side,#000 30%,transparent),radial-gradient(closest-side,#000 30%,transparent);' +
              v + 'mask-size:' + (W + L) + 'px 100%,' + D * 2 + 'px ' + Math.round(H * 0.31) + 'px,' + D * 1.6 + 'px ' + Math.round(H * 0.19) + 'px;' + v + 'mask-repeat:no-repeat,repeat-y,repeat-y';
          }).join(';') + '}' +
          '.mv-layer canvas{top:0;left:0;width:' + L + 'px;height:100%;will-change:transform;animation:mv-gust-a ' + T + 'ms linear both}' +
          '.mv-layer canvas+canvas{animation-name:mv-gust-b}',
        layer: '<canvas></canvas><canvas></canvas>',
        draw: function (layer) {
          var css = getComputedStyle(doc), dpr = Math.min(window.devicePixelRatio || 1, 2);
          var C = ['--teal', '--teal', '--plum', '--amber', '--ink'].map(function (n) { return css.getPropertyValue(n).trim() || '#0D0B0A'; });
          [].forEach.call(layer.children, function (cv, k) {
            cv.width = L * dpr; cv.height = H * dpr;
            var g = cv.getContext('2d'), edge = k ? 0 : Math.round(H * Math.min(2.6, 0.9 + W / 750)), n = edge + Math.min(2400, Math.round(L * H / (k ? 1500 : 480)));
            if (!g) return;
            g.scale(dpr, dpr); g.lineCap = 'round'; g.lineWidth = 2;
            for (var i = 0; i < n; i++) {
              var r = Math.random, x = L / 2 + (r() + r() + r() - 1.5) * (i < edge ? D * 1.1 : L / 3), y = r() * H;   /* the first of them right over the edge */
              var a = Math.sin(x / 90 + y / 140 + k) * 0.5 + (r() - 0.5) * 0.5, len = (3 + r() * 7) * 0.75;
              g.globalAlpha = 0.55 + r() * 0.45; g.strokeStyle = C[i % 5];
              g.beginPath(); g.moveTo(x - Math.cos(a) * len, y - Math.sin(a) * len); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
            }
          });
        }
      };
    },

    /* A ticket dragged one column on: the page is picked up as a card, tilts as it is pulled to the left with the next
       one behind it, and that one is put down and fills the screen. One movement, with no stop in the middle. */
    board: function (W, H, top) {
      var T = 680, S = 0.84;
      function pose(t, from) {
        var up = land(t / 0.3) * (1 - smooth((t - 0.5) / 0.5)), go = clamp((t - 0.06) / 0.72);
        go = go < 0.4 ? 2.5 * go * go : 1 - Math.pow((1 - go) / 0.6, 3) * 0.6;   /* pulled, then let go of */
        var s = 1 - (1 - S) * up;   /* the next card keeps its distance, whatever their size */
        return 'transform:translate3d(' + ((from - go) * (100 * s + 9 * up + 1)).toFixed(2) + 'vw,0,0) rotate(' + (2.4 * smooth(t / 0.24) * (1 - smooth((t - 0.34) / 0.4))).toFixed(2) + 'deg) scale(' + s.toFixed(4) + ');' +
          'clip-path:inset(' + top + 'px 0 0 0 round ' + px(18 * up) + ')';
      }
      return {
        css: film('mv-board-old', 32, function (t) { return pose(t, 0); }) + film('mv-board-new', 32, function (t) { return pose(t, 1); }) +
          'html.mv::view-transition{background:var(--lead-deep)}' +
          OLD + ',' + NEW + '{transform-origin:50% ' + px(top + (H - top) / 2) + ';animation:mv-board-old ' + T + 'ms linear both}' +
          NEW + '{animation-name:mv-board-new}'
      };
    },

    /* A marker goes over the page by hand, there and back and down, without leaving the paper; where its ink has passed,
       the new page is written. */
    lines: function (W, H, top) {
      var TILT = -4, rad = TILT * Math.PI / 180, lean = Math.tan(rad), cy = top + (H - top) / 2;
      var all = (H - top) * Math.cos(rad) + W * Math.abs(Math.sin(rad)), n = Math.max(6, Math.min(11, Math.round(all / (W < 700 ? 92 : 125)))), h = all / n, tall = h * 1.3;
      var wide = W * 1.1, L = wide * 1.05 + tall, RUN = 360, T = 680, STEP = (T - RUN) / (n - 1), out = tall * 0.1 + 6, bars = '';
      function tail(ms) { return -L - out + (wide + L + 2 * out) * (0.6 * clamp(ms / RUN) + 0.4 * smooth(ms / RUN)); }   /* how far along the end of a stroke is */
      function edge(k, x) { return px((k === 0 ? -H : k === n ? 2 * H : cy + (k * h - all / 2) / Math.cos(rad)) + (x - W / 2) * lean); }
      for (var i = 0; i < n; i++) bars += '<i style="top:' + px(i * h - h * 0.15) + ';animation-delay:' + Math.round(i * STEP) + 'ms' + (i % 2 ? ';animation-name:mv-pen-back' : '') + '"></i>';
      return {
        css: film('mv-lines', Math.round(T / 16), function (t) {
          for (var p = [], k = 0; k < n; k++) {
            var x = Math.max(0, Math.min(W, tail(t * T - k * STEP) + tall * 0.55 - W * 0.05));   /* the seam stays under the ink */
            if (k % 2) {   /* on the way back it is the right-hand side that is done */
              x = W - x;
              p.push('0 ' + edge(k, 0), px(W) + ' ' + edge(k, W), px(W) + ' ' + edge(k + 1, W), px(x) + ' ' + edge(k + 1, x), px(x) + ' ' + edge(k, x), '0 ' + edge(k, 0));
            } else p.push('0 ' + edge(k, 0), px(x) + ' ' + edge(k, x), px(x) + ' ' + edge(k + 1, x));
            p.push('0 ' + edge(k + 1, 0));
          }
          return 'clip-path:polygon(' + p.join(',') + ')';
        }) +
          film('mv-pen', 16, function (t) { return 'transform:translate3d(' + px(tail(t * RUN)) + ',0,0)'; }) +
          film('mv-pen-back', 16, function (t) { return 'transform:translate3d(' + px(wide - L - tail(t * RUN)) + ',0,0)'; }) +
          NEW + '{animation:mv-lines ' + T + 'ms linear both}' +
          '.mv-layer div{left:-5%;width:110%;top:' + px(cy - all / 2) + ';height:' + px(all) + ';transform:rotate(' + TILT + 'deg)}' +
          '.mv-layer i{left:0;width:' + px(L) + ';height:' + px(tall) + ';border-radius:' + px(tall / 2) + ';will-change:transform;animation:mv-pen ' + RUN + 'ms linear both;' +
          'background:linear-gradient(color-mix(in srgb,var(--lead-light) 86%,var(--lead)) 23%,var(--lead-light) 23.5%)}',   /* twice as much ink where a stroke goes over the last */
        layer: '<div>' + bars + '</div>'
      };
    },

    /* Straight down a timeline: the old page leaves upwards, the years go by, and the new page comes up from below. The
       line runs where the page draws its own (Experience: timeline-draw.css, Timeline: .tl-list), so one leads to the
       other, and the years are the page's own, from its first to its last. */
    years: function (W, H, top) {
      var own = document.querySelector('[data-tl-draw] .group, .tl-list'), slim = W <= 820;
      var x = own ? own.getBoundingClientRect().left + (slim ? 5 : own.classList.contains('tl-list') ? 171 : 180) : slim ? 25 : W * 0.28;
      var gap = Math.max(28, W * 0.04), T = 720, G = Math.round((H - top) * 1.15), far = H - top + G, seen = {}, rows = '';
      [].forEach.call(document.querySelectorAll('.entry-when,.tl-when,.tl-year h2'), function (el) { (el.textContent.match(/\b20\d\d\b/g) || []).forEach(function (y) { seen[y] = 1; }); });
      var ys = Object.keys(seen).sort(), last = ys.length - 1, n = Math.min(4, last + 1);
      if (n < 2) { var now = new Date().getFullYear(); ys = [now - 3, now - 2, now - 1, now]; last = 3; n = 4; }
      for (var i = 0; i < n; i++) rows += '<b style="top:' + (i + 0.5) * 100 / n + '%">' + ys[Math.round(i * last / (n - 1))] + '</b>';
      return {
        css: 'html.mv::view-transition{background:var(--lead-deep)}' +
          frames('mv-years-old', [[0, 'transform:none'], [100, 'transform:translate3d(0,' + -far + 'px,0)']]) +
          frames('mv-years-new', [[0, 'transform:translate3d(0,' + far + 'px,0)'], [100, 'transform:none']]) +
          OLD + ',' + NEW + ',.mv-layer div{animation:mv-years-old ' + T + 'ms cubic-bezier(.5,.06,.16,1) both}' +
          NEW + '{clip-path:inset(' + top + 'px 0 0 0);animation-name:mv-years-new}' +
          '.mv-layer div{top:' + H + 'px;left:0;width:100%;height:' + G + 'px;background:var(--lead-deep);color:var(--lead-light)}' +
          '.mv-layer div::before{content:"";position:absolute;top:0;bottom:0;left:' + px(x - 1) + ';width:2px;background:currentColor}' +
          '.mv-layer b{left:' + px(x + gap) + ';transform:translateY(-50%);font-size:' + px(Math.min(H * 0.2, W * 0.22)) + ';font-weight:420;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}' +
          '.mv-layer b::before{content:"";position:absolute;top:calc(50% - 8px);left:' + px(-gap - 8) + ';width:16px;height:16px;border-radius:50%;background:var(--lead-deep);border:2px solid currentColor}',
        layer: '<div>' + rows + '</div>'
      };
    },

    /* The iris of a lens: eight blades close over the page and open on the next one, still turning the same way. Each
       is a wedge with its point on a corner of the opening, so they fit round it exactly at every size. */
    shutter: function (W, H, top) {
      var T = 620, N = 8, half = Math.PI / N, cy = top + (H - top) / 2, far = Math.sqrt(W * W / 4 + Math.max(cy, H - cy) * Math.max(cy, H - cy));
      var R = Math.ceil(far / Math.cos(half)) + 6, w = Math.ceil(far) + 4, h = Math.ceil(2 * w * Math.tan(half)), blades = '';
      for (var i = 0; i < N; i++) blades += '<i style="--a:' + i * 360 / N + 'deg"></i>';
      function blade(turn, r) { return 'transform:rotate(calc(var(--a) + ' + turn + 'deg)) translate3d(0,' + -r + 'px,0)'; }
      return {
        css: frames('mv-shut', [[0, blade(0, R) + ';animation-timing-function:cubic-bezier(.2,.4,.6,1)'], [43, blade(58, 0)], [47, blade(62, 0) + ';animation-timing-function:cubic-bezier(.4,.1,.7,.8)'], [100, blade(120, R)]]) +
          frames('mv-shut-new', [[0, 'opacity:0'], [44.9, 'opacity:0'], [45, 'opacity:1'], [100, 'opacity:1']]) +
          NEW + '{animation:mv-shut-new ' + T + 'ms linear both}' +
          '.mv-layer i{left:50%;top:' + px(cy - h / 2) + ';width:' + px(w) + ';height:' + px(h) + ';transform-origin:0 50%;will-change:transform;' +   /* the wedge is painted, not cut out: cutting eight of them is slow without a graphics card */
          'background:conic-gradient(from ' + (90 - 180 / N) + 'deg at 0 50%,transparent,' + dark(58) + ' .06deg .2deg,' + dark(84) + ' .28deg,var(--ink) ' + (360 / N + 0.1) + 'deg,transparent ' + (360 / N + 0.16) + 'deg);animation:mv-shut ' + T + 'ms linear both}',
        layer: blades
      };
    },

    /* The old page is the leaf of a book, taken by its lower corner: it turns over its left edge, darker towards the
       spine, and the shadow it throws runs ahead of it off the next page. */
    leaf: function (W, H, top) {
      var T = 620, P = W * 5, cy = top + (H - top) / 2, tip = 0.09, len = Math.sqrt(1 + tip * tip), ux = tip / len, uy = 1 / len;
      function angle(t) { return -97 * (1 - Math.pow(1 - t, 1.5)); }
      function turn(t) { return 'transform:perspective(' + px(P) + ') rotate3d(' + tip + ',1,0,' + angle(t).toFixed(2) + 'deg)'; }
      function outer(t, y) {   /* where the free edge is on the screen, y below or above the middle */
        var a = angle(t) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), d = (ux * W + uy * y) * (1 - c);
        var X = W * c + ux * d, Y = y * c + uy * d, Z = s * (ux * y - uy * W), k = P / (P - Z);
        return [X * k, Y * k];
      }
      return {
        css: film('mv-leaf', 30, turn) +
          film('mv-leaf-dim', 10, function (t) { return 'opacity:' + land(t * 1.6).toFixed(2); }) +
          film('mv-leaf-cast', 30, function (t) {
            var a = outer(t, -(H - top) / 2), b = outer(t, (H - top) / 2), slope = (b[0] - a[0]) / Math.max(1, b[1] - a[1]);
            return 'transform:translate3d(' + px(a[0] - a[1] * slope) + ',0,0) skewX(' + (Math.atan(slope) * 57.2958).toFixed(2) + 'deg);opacity:' + (1 - Math.pow(t, 2.2)).toFixed(2);
          }) +
          OLD + '{z-index:1;clip-path:inset(' + top + 'px 0 0 0)}' + OLD + ',.mv-layer div{backface-visibility:hidden;transform-origin:0 ' + px(cy) + ';animation:mv-leaf ' + T + 'ms linear both}' +
          '.mv-layer div{top:0;left:0;width:100%;height:100%}' +
          '.mv-layer i{top:' + top + 'px;left:0;right:0;bottom:0;background:linear-gradient(to right,rgba(13,11,10,.5),rgba(13,11,10,.16) 38%,rgba(255,255,255,.1) 78%,rgba(13,11,10,.14));animation:mv-leaf-dim ' + T + 'ms linear both}' +
          '.mv-layer u{top:-10%;left:0;width:' + px(W * 0.42) + ';height:120%;transform-origin:0 ' + px(cy + H * 0.1) + ';background:linear-gradient(to right,rgba(13,11,10,.42),rgba(13,11,10,.14) 34%,transparent);animation:mv-leaf-cast ' + T + 'ms linear both}',
        layer: '<u></u><div><i></i></div>'
      };
    },

    /* A record as tall as the page rolls across, left to right, and off without slowing down. The new page is behind it. */
    record: function (W, H, top) {
      var T = 700, D = Math.ceil((H - top) * 1.08), cy = top + (H - top) / 2, EASE = 'cubic-bezier(.36,.2,.7,.65)', lab = Math.round(D * 0.34);
      return {
        css: frames('mv-roll', [[0, 'transform:translate3d(' + -D * 0.94 + 'px,0,0)'], [100, 'transform:translate3d(' + W + 'px,0,0)']]) +
          frames('mv-spin', [[0, 'transform:rotate(-40deg)'], [100, 'transform:rotate(' + Math.round((W + D * 0.94) / (D / 2) * 57.3 - 40) + 'deg)']]) +
          frames('mv-roll-new', [[0, 'clip-path:inset(0 ' + (W + D * 0.44) + 'px 0 0)'], [100, 'clip-path:inset(0 ' + -D / 2 + 'px 0 0)']]) +
          NEW + ',.mv-layer div,.mv-layer span{animation:mv-roll-new ' + T + 'ms ' + EASE + ' both}' +
          '.mv-layer div{top:' + px(cy - D / 2) + ';left:0;width:' + D + 'px;height:' + D + 'px;border-radius:50%;will-change:transform;animation-name:mv-roll;' +
          'background:radial-gradient(circle,transparent 69%,var(--ink) 69.5%),repeating-radial-gradient(circle,var(--ink) 0 5px,' + dark(88) + ' 6px 7px)}' +
          '.mv-layer div::after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;border-radius:50%;' +
          'background:conic-gradient(from 20deg,transparent 0 6%,rgba(255,255,255,.16) 11%,transparent 17% 56%,rgba(255,255,255,.12) 61%,transparent 67%)}' +
          '.mv-layer span{top:calc(50% - ' + lab / 2 + 'px);left:calc(50% - ' + lab / 2 + 'px);width:' + lab + 'px;height:' + lab + 'px;border-radius:50%;animation-name:mv-spin;' +
          'background:radial-gradient(circle,var(--ink) 4.5%,var(--amber) 5.5%);color:var(--ink);font-size:' + px(lab * 0.13) + ';font-weight:600;letter-spacing:-.02em;line-height:1;text-align:center;padding-top:' + px(lab * 0.2) + '}',
        layer: '<div><span>On repeat</span></div>'
      };
    },

    /* The page turns to its other side, coloured like origami paper (white was lost on a white page), the two right-hand
       corners fold in, as you start a paper plane, and it is sent: level at first, then climbing, nose first. */
    plane: function (W, H, top) {
      var T = 760, FOLD = 0.4, cy = top + (H - top) / 2, hh = Math.min((H - top) * 0.42, W * 0.3), S = Math.max(0.24, Math.min(0.5, 300 / W));
      var A = [-W * 0.05, H * 0.05], B = [W * 0.24, H * 0.05], C = [W * 0.82, -H * 0.8];   /* its way: starts at A, leans to B, ends at C */
      function pose(t) {
        if (t <= FOLD) { var e = (smooth(t / FOLD) + land(t / FOLD)) / 2; return 'transform:translate3d(' + px(A[0] * e) + ',' + px(A[1] * e) + ',0) rotate(0deg) scale(' + mix(1, S, e).toFixed(4) + ')'; }
        var p = Math.pow((t - FOLD) / (1 - FOLD), 1.35), q = 1 - p;
        function on(i) { return q * q * A[i] + 2 * q * p * B[i] + p * p * C[i]; }
        function way(i) { return q * (B[i] - A[i]) + p * (C[i] - B[i]); }
        return 'transform:translate3d(' + px(on(0)) + ',' + px(on(1)) + ',0) rotate(' + (Math.atan2(way(1), way(0)) * 57.2958).toFixed(2) + 'deg) scale(' + mix(S, S * 0.82, p).toFixed(4) + ')';
      }
      function cut(from, to) {
        return function (t) { var e = smooth(t / FOLD); return 'clip-path:polygon(' + from.map(function (a, i) { return px(mix(a[0], to[i][0], e)) + ' ' + px(mix(a[1], to[i][1], e)); }).join(',') + ')'; };
      }
      var page = cut([[0, top], [W, top], [W, H], [0, H], [0, cy]], [[0, cy - hh], [W, cy], [W, cy], [0, cy + hh], [W * 0.2, cy]]);
      var lit = cut([[0, top], [W, top], [W, cy], [0, cy]], [[0, cy - hh], [W, cy], [W, cy], [W * 0.2, cy]]);
      function wing(shape) { return function (t) { return pose(t) + ';' + shape(t) + ';opacity:' + smooth(t / (FOLD * 0.5)).toFixed(2); }; }
      return {
        css: film('mv-plane', 40, function (t) { return pose(t) + ';' + page(t) + ';opacity:' + (t > FOLD * 0.6 ? 0 : 1); }) + film('mv-fold', 40, wing(page)) + film('mv-fold-2', 40, wing(lit)) +
          OLD + '{z-index:1}' + OLD + ',.mv-layer i{transform-origin:50% ' + px(cy) + ';animation:mv-plane ' + T + 'ms linear both}' +
          '.mv-layer i{top:0;left:0;width:100%;height:100%;background:color-mix(in srgb,var(--lead-light) 66%,var(--lead));animation-name:mv-fold}' +
          '.mv-layer i+i{background:var(--lead-light);animation-name:mv-fold-2}',   /* the wing in the light, on the rest of the plane */
        layer: '<i></i><i></i>'
      };
    }
  };
})();

/* First-visit intro: Magnet (23 Dec 2026; it replaced the ink curtain of 13 Dec). Miguel picked it from five options,
   then: "the position of the magnetised confetti should imprint on the background of the live website and then start
   to fall off continuing its current live movement".

   An ink cover on which the jm mark draws itself in white, exactly as it did under the curtain (Miguel, 23 Dec: "the
   logo should load as it does today but with the magnetised effect on top"; 13 Dec: "it should always be white logo for
   this intro", so it is fixed white, not a token). Round it lies the homepage's confetti, at random, like iron filings.
   As the page loads the specks line up round the mark along the field of a bar magnet, from the mark outwards: how far
   they have got is how much of the page is ready. Then the ink fades and every speck is still exactly where it was, now
   part of the page, in the brand colours. The magnet lets go, furthest specks first:
   - Homepage: the specks its own field needs (index.html) are handed to it in place. Each dips as it comes loose and is
     carried off by the field's usual drift, so there is one confetti throughout and no restart. The rest, which only
     the magnet needed, fall away behind the page and fade.
   - Every other page has no field, so all of them fall away and fade, in colours that suit the ground under them.
   The pattern is background: it lies immediately behind everything on the page (Miguel, 23 Dec: "it has to be
   immediately behind the elements. it has to be background"). On the homepage it is a real layer under the trees and
   the text. Elsewhere the openers are solid plates with nothing to slide a layer under, so it is drawn above the page
   with every element cut out of it, which looks the same. Both use the cut-out below (gather, refresh, cut): words,
   pictures, cards, buttons, rules, the top bar and the trees, so no speck shows between letters or branches either.
   It must stay unlike the page transitions above, whose gust is the only other confetti that moves in from outside.

   - When: the first page of a visit (one per tab, sessionStorage "bh-intro"), and only when the visitor came from
     outside the site: a search result, another site, a typed or bookmarked address. Any page counts (a blog post or
     a Work case from a search too), because that is where the visitor first meets the site. A reload, back/forward,
     a link opened from the site in a new tab, a page in a frame, crawlers and link-preview bots never get it.
   - Never in the way: off with reduced motion, Save-Data or a 2G connection. The page is clear about 1.8 s after the
     first paint when it loads quickly, and by 4 s whatever happens. Any key, click, tap or wheel lets go at once.
   - "Ready" means the HTML is read, the typeface is in and the pictures on the first screen have arrived.
   - A tab opened in the background, or a page the browser prerendered from the search results, holds the cover still
     and plays when the visitor first sees it.
   - The homepage's hero is in place, solid, when the ink fades, with no entrance of its own: fading in, it would let the
     pattern show through. Its highlight and the street trees (assets/fx/street.js) wait for html.bh-intro-hold to go.
   - Smooth on a 240 Hz screen, where a frame is 4 ms (Miguel, 23 Dec: "too laggy once the confetti falls"): one WebGL draw
     call moves every speck (0.01 ms on his machine; drawing them one by one took 2 to 4), and the cut-out is one image,
     redrawn only while the trees grow or the page scrolls. Without a graphics card it is drawn on a plain canvas, with
     fewer specks.
   - The mark is the one in .github/icons/make_icons.js (strokes 10, rings 5, scale .7). If its shape changes, change
     it here too.
   - ?intro in the address plays it anyway (to preview it), unless reduced motion is on.
   - 404.html opts out with data-intro="off" on <html>. Lyrical does not load this file. */
(function () {
  'use strict';
  var KEY = 'bh-intro', doc = document.documentElement, ss = null, seen = false;
  /* the mark, [start, length] in ms from the first paint: the ring draws, the letters write, the dot lands (as it always
     has: Miguel, 13 Dec, "make it slower so it's more obvious") */
  var RING = [80, 820], JM = [320, 760], DOT = [980, 300], DRAWN = 1350;
  /* ms: the quickest the specks can line up, the pause once they have, the ink's fade, how long the finished pattern
     stays on the page, and when to stop waiting for a slow file */
  var SPREAD = 1150, REST = 120, FADE = 440, STAY = 420, GIVE_UP = 2200, SKIP_FADE = 160;
  var force = /[?&]intro\b/.test(location.search);
  try { ss = window.sessionStorage; seen = !!ss.getItem(KEY); ss.setItem(KEY, '1'); } catch (e) {}
  if (!ss && !force) return;
  if (!window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.requestAnimationFrame || !document.createElement('canvas').getContext) return;
  if (!force) {
    if (seen || doc.getAttribute('data-intro') === 'off') return;
    try { if (window.top !== window.self) return; } catch (e) { return; }
    var ref = document.referrer;
    if (ref) { try { if (new URL(ref).origin === location.origin) return; } catch (e) {} }
    var nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (nav && nav.type !== 'navigate' && nav.type !== 'prerender') return;
    if (/bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headlesschrome/i.test(navigator.userAgent || '')) return;
    var net = navigator.connection;
    if (net && (net.saveData || /2g/.test(net.effectiveType || ''))) return;
  }

  /* From here the cover is up from the first paint. html.bh-intro::before covers the page until the cover element is
     in (it goes in as soon as <body> exists, before anything in it is painted). */
  doc.classList.add('bh-intro', 'bh-intro-hold');
  var css = document.createElement('style');
  css.textContent =
    '@media (prefers-reduced-motion:no-preference){' +
    'html.bh-intro::before{content:"";position:fixed;top:0;left:0;width:100%;height:100%;z-index:2147482000;background:var(--ink,#0D0B0A)}' +
    'html.bh-intro.bh-intro-in::before{content:none}' +
    '.bh-intro-layer{position:fixed;top:0;left:0;width:100%;height:100%;z-index:2147482000;pointer-events:none}' +
    '.bh-intro-layer canvas{position:absolute;top:0;left:0;width:100%;height:100%}' +
    '.bh-intro-layer.bh-intro-under{z-index:-2}' +   /* the homepage: with its own field, behind the trees and every section */
    '.bh-intro-cover{position:absolute;top:0;left:0;width:100%;height:100%;background:var(--ink,#0D0B0A);pointer-events:auto;' +
      'display:flex;align-items:center;justify-content:center}' +
    '.bh-intro-mark{width:clamp(92px,10vw,140px);height:auto;overflow:visible}' +
    '.bh-intro-mark g{fill:none;stroke:#fff}' +
    '.bh-i-ring,.bh-i-jm{animation:bh-draw var(--d) cubic-bezier(.2,.7,.2,1) var(--w) both}' +
    '.bh-i-ring{--w:' + RING[0] + 'ms;--d:' + RING[1] + 'ms}.bh-i-jm{--w:' + JM[0] + 'ms;--d:' + JM[1] + 'ms}' +
    '.bh-i-dot{transform-box:fill-box;transform-origin:center;animation:bh-dot ' + DOT[1] + 'ms cubic-bezier(.2,.7,.2,1) ' + DOT[0] + 'ms both}' +
    '.bh-intro-paused *{animation-play-state:paused!important}' +
    '@keyframes bh-draw{to{stroke-dashoffset:0}}' +
    '@keyframes bh-dot{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}' +
    '}@media print{html.bh-intro::before{content:none}.bh-intro-layer{display:none}}';
  document.head.appendChild(css);

  var layer = null, cover = null, logo = null, paint = null;
  var over = false, running = false, freed = 0, fade = FADE, safety = 0, W = 0, H = 0, dpr = 1, reach = 0, far = 1;
  var specks = [], home = false;
  var EVENTS = ['pointerdown', 'keydown', 'wheel'];

  function smooth(p) { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); }
  function listen(on) {
    EVENTS.forEach(function (n) { window[on ? 'addEventListener' : 'removeEventListener'](n, skip, on ? { capture: true, passive: true } : true); });
  }
  function end() {   /* everything off: the page as it always is */
    if (over) return;
    over = true;
    clearTimeout(safety);
    listen(false);
    window.removeEventListener('scroll', drop);
    window.removeEventListener('resize', fit);
    document.removeEventListener('visibilitychange', wake);
    document.removeEventListener('prerenderingchange', wake);
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    if (paint) paint.free();
    doc.classList.remove('bh-intro', 'bh-intro-in', 'bh-intro-hold');
  }
  listen(true);
  window.addEventListener('pagehide', end);

  /* ---------- The specks ---------- */

  /* The homepage's dash (2 px, round ends, 3 to 10 px long at rest), stretched while the magnet holds it. Per speck:
     x, y; d, how far it is from the mark; rest and to, its angles before and after it lines up; a and k, its angle and how
     far it has lined up when the magnet lets go; len and o, its length and strength at rest; ml and mo, the same while
     held; c, its brand colour; ink, whether it goes back to ink (as 7 in 10 do on the homepage); cov, its colour on the
     ink cover. */
  var BRAND = [[237, 177, 131], [30, 85, 92], [212, 99, 110]], ON_INK = [[237, 177, 131], [159, 211, 218], [212, 99, 110]], WHITE = [255, 255, 255];
  function scatter(most) {
    var small = W < 600, C = Math.max(small ? 19 : 27, Math.sqrt(W * H / most)), M = Math.max(92, Math.min(140, W * 0.1)) * 0.56;
    far = Math.sqrt(W * W + H * H) / 2;
    for (var j = 0; j * C < H + C; j++) {
      for (var i = 0; i * C < W + C; i++) {
        var x = (i + Math.random() * 0.8 - 0.1) * C, y = (j + Math.random() * 0.8 - 0.1) * C, dx = x - W / 2, dy = y - H / 2, d = Math.sqrt(dx * dx + dy * dy);
        if (d < M || x > W + 6 || y > H + 6) continue;
        /* the field of a bar magnet standing on end: at angle th round it, the line points along 2 th + 90 degrees.
           Each speck takes the shorter way round to it. */
        var rest = Math.random() * Math.PI, to = 2 * Math.atan2(dy, dx) + Math.PI / 2, c = Math.floor(Math.random() * 3), ink = Math.random() < 0.66;
        to -= Math.round((to - rest) / Math.PI) * Math.PI;
        specks.push({
          x: x, y: y, d: d, a: rest, rest: rest, to: to, k: 0,
          len: 3 + Math.random() * 7, ml: (small ? 9.5 : 12) + Math.random() * 8, o: 0.3 + Math.random() * 0.35, mo: 0.64 + Math.random() * 0.28,
          c: BRAND[c], ink: ink, cov: ink ? WHITE : ON_INK[c],
          /* how it falls: its top speed in px per ms, its sway, its tumble and how long it takes to fade */
          vt: 0.09 + Math.random() * 0.13, sw: 5 + Math.random() * 12, ph: Math.random() * 6.3, sp: (Math.random() - 0.5) * 0.006, life: 900 + Math.random() * 700, go: 0
        });
      }
    }
  }

  /* ---------- Drawing them ---------- */

  /* Two painters with the same four calls: load(), after specks change; mask(canvas), after the cut-out changes; draw(v);
     and free(). v is the moment: t, ms since the ink started to go (-1 before); reach, how far from the mark the specks
     have lined up; hue, 0 to 1 from their cover colours to the page's; mine, how strongly to draw the ones the homepage's
     field has taken over; cut, how far the page is cut out of them.
     A speck lines up as reach passes it, keeps its place until its turn (go), then falls like paper, swaying and
     tumbling, and fades. The arithmetic is in the shader and, for machines without a graphics card, again in plain(). */
  var VERT = 'attribute vec4 p;attribute vec4 n;attribute vec3 c0;attribute vec3 c1;attribute vec4 m;attribute vec2 w;' +
    'uniform vec2 view;uniform float dpr;uniform float t;uniform float reach;uniform float hue;uniform float mine;' +
    'varying vec2 dir;varying float hl;varying vec4 col;void main(){' +
    'float k=smoothstep(0.0,1.0,(reach-p.z)/170.0),a=mix(n.x,n.y,k),al=n.z*(0.28+0.72*k)*mix(1.0,mine,n.w),age=t-m.x;vec2 q=p.xy;' +
    'if(t>=0.0&&age>0.0){float e=min(1.0,age/400.0);' +
    'q.y+=m.z*(age-220.0*(1.0-exp(-age/220.0)));q.x+=(sin(w.y+age*0.004)-sin(w.y))*w.x*e;a+=m.w*age*e;' +
    'al*=1.0-smoothstep(0.0,1.0,(age/m.y-0.3)/0.7);}' +
    'hl=p.w*(0.37+0.13*k);dir=vec2(cos(a),sin(a));col=vec4(mix(c0,c1,hue)*al,al);gl_PointSize=(hl*2.0+4.0)*dpr;' +
    'gl_Position=al<0.004?vec4(2.0,2.0,2.0,1.0):vec4(q.x/view.x*2.0-1.0,1.0-q.y/view.y*2.0,0.0,1.0);}';
  var FRAG = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
    'varying vec2 dir;varying float hl;varying vec4 col;uniform sampler2D page;uniform vec2 px;uniform float sharp;uniform float cut;void main(){' +
    'vec2 q=(gl_PointCoord-0.5)*(hl*2.0+4.0);float d=length(q-dir*clamp(dot(q,dir),-hl,hl));' +
    'gl_FragColor=col*clamp((1.0-d)*sharp+0.5,0.0,1.0)*(1.0-cut*texture2D(page,vec2(gl_FragCoord.x/px.x,1.0-gl_FragCoord.y/px.y)).a);}';

  function graphics() {
    var cv = canvas(), gl = null, F = 20, count = 0, up = false, page = null, U = {}, how = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true };
    try { gl = cv.getContext('webgl', how); } catch (e) {}
    /* a graphics card played by the processor is slower than the plain painter, and not every browser owns up to it */
    var card = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (!gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) { layer.removeChild(cv); return null; }
    var later = gl.getExtension('KHR_parallel_shader_compile'), prog = gl.createProgram(), buf = gl.createBuffer();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (x) {
      var sh = gl.createShader(x[0]);
      gl.shaderSource(sh, x[1]); gl.compileShader(sh); gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    cv.addEventListener('webglcontextlost', function () { if (!over) swap(); });
    function ready() {   /* the shader compiles off the main thread where it can, so the page's own loading never waits for it */
      if (up) return true;
      if (later && !gl.getProgramParameter(prog, later.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { swap(); return false; }
      gl.useProgram(prog);
      ['view', 'dpr', 't', 'reach', 'hue', 'mine', 'px', 'sharp', 'cut'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      [['p', 4, 0], ['n', 4, 4], ['c0', 3, 8], ['c1', 3, 11], ['m', 4, 14], ['w', 2, 18]].forEach(function (at) {
        var loc = gl.getAttribLocation(prog, at[0]);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, at[1], gl.FLOAT, false, F * 4, at[2] * 4);
      });
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U.view, W, H); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.sharp, dpr); gl.uniform2f(U.px, cv.width, cv.height);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
      return (up = true);
    }
    return {
      most: 2200,
      load: function () {
        var all = specks.concat(handed), data = new Float32Array(all.length * F);
        all.forEach(function (s, i) {
          data.set([s.x, s.y, s.d, s.ml, s.rest, s.to, s.mo, i < specks.length ? 0 : 1, s.cov[0] / 255, s.cov[1] / 255, s.cov[2] / 255,
            s.c[0] / 255, s.c[1] / 255, s.c[2] / 255, s.go - freed, s.life, s.vt, s.sp, s.sw, s.ph], i * F);
        });
        count = all.length;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      },
      mask: function (image) { page = image; },
      draw: function (v) {
        if (!ready()) return;
        if (page) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page); page = null; }
        gl.clear(gl.COLOR_BUFFER_BIT);
        ['t', 'reach', 'hue', 'mine', 'cut'].forEach(function (n) { gl.uniform1f(U[n], v[n]); });
        gl.drawArrays(gl.POINTS, 0, count);
      },
      free: function () { var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    };
  }
  function plain() {
    var g = canvas().getContext('2d'), image = null;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineWidth = 2;
    function one(s, v, own) {
      var k = smooth((v.reach - s.d) / 170), a = s.rest + (s.to - s.rest) * k, al = s.mo * (0.28 + 0.72 * k) * own, x = s.x, y = s.y, age = v.t - (s.go - freed);
      if (v.t >= 0 && age > 0) {
        var e = Math.min(1, age / 400);
        y += s.vt * (age - 220 * (1 - Math.exp(-age / 220)));
        x += (Math.sin(s.ph + age * 0.004) - Math.sin(s.ph)) * s.sw * e;
        a += s.sp * age * e;
        al *= 1 - smooth((age / s.life - 0.3) / 0.7);
      }
      if (al < 0.004) return;
      var h = s.ml * (0.37 + 0.13 * k), dx = Math.cos(a) * h, dy = Math.sin(a) * h;
      g.globalAlpha = al;
      g.strokeStyle = 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(s.cov[i] + (s.c[i] - s.cov[i]) * v.hue); }) + ')';
      g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
    }
    return {
      most: 1000, slow: true,
      load: function () {},
      mask: function (m) { image = m; },
      draw: function (v) {
        g.clearRect(0, 0, W, H);
        specks.forEach(function (s) { one(s, v, 1); });
        if (v.mine > 0) handed.forEach(function (s) { one(s, v, v.mine); });
        g.globalAlpha = 1;
        if (image) cut(g, v.cut);
      },
      free: function () {}
    };
  }
  function canvas() {
    var cv = document.createElement('canvas');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    layer.appendChild(cv);
    return cv;
  }
  function swap() {   /* the graphics card let us down part-way: carry on with the plain painter, same specks, same places */
    layer.removeChild(layer.lastChild);
    paint = plain();
    if (mask) paint.mask(mask.canvas);
  }

  /* ---------- How much of the page is ready, 0 to 1 ---------- */

  var pics = null, got = 0, gotAt = 0, shown = 0, speed = 0;
  function ready(t) {
    var parsed = document.readyState !== 'loading', p = 0.15;
    if (parsed) {
      if (!pics) pics = [].filter.call(document.images, function (m) {
        var r = m.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top < H && r.bottom > 0 && r.left < W && r.right > 0;
      });
      var done = pics.filter(function (m) { return m.complete; }).length;
      p = 0.5 + (!document.fonts || document.fonts.status === 'loaded' ? 0.2 : 0) + 0.3 * (pics.length ? done / pics.length : 1);
    }
    if (t > GIVE_UP || p > 0.995) p = 1;
    if (p > got) { got = p; gotAt = t; }
    return got;
  }
  /* The specks follow it smoothly, no faster than SPREAD from nothing to all. While a file is slow they creep a little
     past the last thing to arrive, so it never looks stuck, but never finish early. True once they are all lined up. */
  function follow(t, dt) {
    var r = ready(t), aim = r < 1 ? r + 0.08 * (1 - Math.exp(-(t - gotAt) / 900)) : 1.02;
    speed += (Math.max(0, Math.min(1, (aim - shown) / 0.1)) - speed) * Math.min(1, dt / 90);
    shown = Math.min(1, shown + speed * dt / (SPREAD - 90));
    reach = shown * (far + 175);
    return shown >= 0.995;
  }

  /* ---------- Handing over to the page ---------- */

  /* when each speck is let go, in ms from now: the magnet weakens from the outside in */
  function release(now, first, across, loose) {
    specks.forEach(function (s) {
      s.go = now + first + across * Math.max(0, 1 - s.d / far) + Math.random() * loose;
      s.k = smooth((reach - s.d) / 170); s.a = s.rest + (s.to - s.rest) * s.k;
    });
  }
  function reveal(now, hurry) {
    if (freed) return;
    freed = now; fade = hurry ? SKIP_FADE : FADE;
    clearTimeout(safety);
    safety = setTimeout(end, 7000);
    listen(false);
    cover.style.pointerEvents = 'none';
    if (hurry) release(now, SKIP_FADE, 450, 200); else release(now, FADE + STAY, 900, 380);
    /* Does this page have a field of its own? The homepage answers by taking the specks it needs, at random from all
       over the screen, and keeping them where they are. */
    var ask;
    try {
      ask = new CustomEvent('bh-intro-specks', { cancelable: true, detail: {
        take: function (n) {
          var mine = [];
          for (n = Math.min(n, specks.length); n > 0; n--) mine.push(specks.splice(Math.floor(Math.random() * specks.length), 1)[0]);
          handed = mine;
          return mine;
        },
        drop: drop,
        veil: veil
      } });
      home = !document.dispatchEvent(ask);
    } catch (e) { home = false; }
    if (!home && hurry) specks.length = 0;   /* in a hurry elsewhere: they go with the cover */
    else {
      if (!known) gather();
      if (!home) {
        grounds();
        EVENTS.concat('scroll').forEach(function (n) { window.addEventListener(n, drop, { passive: true, once: true }); });
      }
      refresh(now);
    }
    last = specks.reduce(function (m, s) { return Math.max(m, s.go + s.life - freed); }, 0);
    paint.load();
    if (sized) drop();
    doc.classList.remove('bh-intro-hold');   /* the hero's highlight and the street trees can go */
  }
  var handed = [], dropped = 0, last = 0, sized = false;   /* last: when the last speck will have faded, in ms from freed */
  /* the specks still falling fade at once: scrolling or clicking on a page where they lie over it, or Pause motion */
  function drop() { if (freed && !dropped) dropped = performance.now(); }
  /* and when the window changes width, as nothing is where the pattern was made to fit any more */
  function fit() { if (layer && layer.clientWidth !== W) { sized = true; drop(); } }
  function skip() {   /* any key, click, tap or wheel: let go at once */
    if (over || freed) return;
    if (!running) { end(); return; }
    reveal(performance.now(), true);
  }

  /* Pages without a field: what each speck lies on decides its colours. plates are the page's solid panels in order, so
     the last one a speck is on is the one that shows. */
  function grounds() {
    var DARK = [[237, 177, 131], [159, 211, 218], [255, 255, 255]];
    specks.forEach(function (s) {
      for (var i = plates.length - 1; i >= 0; i--) {
        var b = plates[i];
        if (s.x >= b[0] && s.x < b[2] && s.y >= b[1] && s.y < b[3]) { if (b[4]) s.c = DARK[BRAND.indexOf(s.c)]; return; }
      }
    });
  }

  /* ---------- The cut-out: everything on the page that the pattern lies behind ---------- */

  /* parts: what is on or just below the screen, found once, just before the ink goes (computed styles are the slow bit).
     Each is { n, lh } for a run of text and its line height, or { el, box, r, top, right, bottom, left } for something with
     a face of its own (box, with corner radius r) or only a rule along some of its sides. Plates as wide as the page are
     ground, not elements, except on the homepage, where they do cover the field. */
  var parts = [], trees = [], plates = [], known = false, mask = null, shape = null, woods = [], cutAt = 0, cutY = -1, bare = false;
  var SOLID = /^(IMG|VIDEO|IFRAME|BUTTON|INPUT|SELECT|TEXTAREA|CANVAS|svg)$/;
  function alpha(c) { var m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return c === 'transparent' ? 0 : 1; m = m[1].split(','); return m.length > 3 ? +m[3] : 1; }
  function ground(el) {   /* the colour an element stands on: a panel in the same colour has no edge to hide behind */
    while ((el = el.parentElement)) { var c = getComputedStyle(el).backgroundColor; if (alpha(c) > 0.6) return c; }
    return '';
  }
  function gather() {
    var field = !!document.querySelector('.speck-field');
    known = true;
    var walk = document.createTreeWalker(document.body, 5, { acceptNode: function (n) {
      if (n.nodeType === 3) return /\S/.test(n.nodeValue) ? 1 : 3;
      if (n === layer || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg)$/.test(n.parentNode.nodeName)) return 2;
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.nodeName)) return 2;
      return 1;
    } }), n;
    while ((n = walk.nextNode())) {
      if (n.nodeType === 3) { parts.push({ n: n, lh: parseFloat(getComputedStyle(n.parentNode).lineHeight) || 0 }); continue; }
      if (n.nodeName === 'CANVAS' && n.getAttribute('aria-hidden')) { if (/\bstreet\b/.test(n.className)) trees.push(n); continue; }
      var q = n.getBoundingClientRect();
      if (q.width < 1 || q.height < 1 || q.bottom < 0 || q.top > 2 * H) continue;
      var c = getComputedStyle(n), wide = q.width > W * 0.97, p = { el: n, box: false, r: parseFloat(c.borderTopLeftRadius) || 0 }, sides = 0, face = alpha(c.backgroundColor);
      if (face > 0.6 && !field && (!n.checkVisibility || n.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
        var v = /([\d.]+), ([\d.]+), ([\d.]+)/.exec(c.backgroundColor);
        if (v) plates.push([q.left, q.top, q.right, q.bottom, 0.2126 * v[1] + 0.7152 * v[2] + 0.0722 * v[3] < 140]);
      }
      ['top', 'right', 'bottom', 'left'].forEach(function (k) {
        var K = k.charAt(0).toUpperCase() + k.slice(1), w = c['border' + K + 'Style'] === 'none' ? 0 : parseFloat(c['border' + K + 'Width']);
        if (w && alpha(c['border' + K + 'Color']) > 0.02) { p[k] = w; sides++; }
      });
      p.open = n.classList.contains('marquee');   /* its words move, so the whole strip is cut out rather than each word */
      p.box = p.open || SOLID.test(n.nodeName) || n.nodeName === 'NAV' && n.classList.contains('nav') ||
        (wide ? field && face > 0.9 : face > 0.02 && (field || c.backgroundColor !== ground(n)) || c.backgroundImage !== 'none' || sides === 4);
      if (p.box || (sides && !wide)) parts.push(p);
    }
  }
  /* The cut-out is one image, solid where the page has something. It is made again when the page scrolls, once the ink has
     gone, and ten times a second while the trees grow; at any other time this does nothing. */
  function refresh(now) {
    var clear = now - freed > fade, moved = !mask || cutY !== window.scrollY || bare !== clear;
    if (!moved && !(trees.length && now - freed < 2000 && now - cutAt >= 100)) return;
    if (!mask) {   /* on touch screens the processor draws it, like the street scene (street.js): Chrome on Android froze otherwise */
      mask = document.createElement('canvas').getContext('2d', window.matchMedia('(hover: none)').matches ? { willReadFrequently: true } : undefined);
      mask.canvas.width = W; mask.canvas.height = H;
    }
    cutAt = now; cutY = window.scrollY; bare = clear;
    if (moved) outline(clear);
    mask.clearRect(0, 0, W, H); mask.fill(shape);
    /* the trees, a few px fatter than drawn, so the specks stop short of the branches instead of filling the gaps */
    woods = [];
    trees.forEach(function (cv) {
      var q = cv.getBoundingClientRect(), x = Math.max(0, Math.floor(q.left) - 4), y = Math.max(0, Math.floor(q.top) - 4);
      if (!cv.width || !q.width || q.bottom <= 0 || q.top >= H) return;
      [[0, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(function (o) { mask.drawImage(cv, q.left + o[0], q.top + o[1], q.width, q.height); });
      woods.push([x, y, Math.min(W, Math.ceil(q.right) + 4) - x, Math.min(H, Math.ceil(q.bottom) + 4) - y]);
    });
    paint.mask(mask.canvas);
  }
  function outline(clear) {   /* every face, rule and line of text in one path: all wound one way, so it fills as their union */
    var g = shape = new Path2D(), rg = document.createRange();
    parts.forEach(function (p) {
      var el = p.el || p.n.parentElement;
      if (p.box && !p.open && home && clear) return;   /* the ink has gone: solid things on the homepage hide the field themselves */
      if (!el || el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
      if (p.n) { rg.selectNodeContents(p.n); var t = rg.getBoundingClientRect(); if (!t.width || t.bottom <= 0 || t.top >= H) return; }
      [].forEach.call((p.n ? rg : p.el).getClientRects(), function (q) {
        if (q.width < 1 || q.height < 1 || q.bottom <= 0 || q.top >= H) return;
        if (p.n) { var by = Math.max(1, (p.lh - q.height) / 2 + 0.5); g.rect(q.left - 4, q.top - by, q.width + 8, q.height + 2 * by); }   /* to the next line, so no crumbs of specks lie between lines */
        else if (p.box) { if (p.r && g.roundRect) g.roundRect(q.left - 1, q.top - 1, q.width + 2, q.height + 2, Math.min(p.r + 1, q.height / 2 + 1, q.width / 2 + 1)); else g.rect(q.left - 1, q.top - 1, q.width + 2, q.height + 2); }
        else {
          if (p.top) g.rect(q.left, q.top - 1, q.width, p.top + 2);
          if (p.bottom) g.rect(q.left, q.bottom - p.bottom - 1, q.width, p.bottom + 2);
          if (p.left) g.rect(q.left - 1, q.top, p.left + 2, q.height);
          if (p.right) g.rect(q.right - p.right - 1, q.top, p.right + 2, q.height);
        }
      });
    });
  }
  function cut(g, p) {
    if (!mask || p <= 0) return;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = Math.min(1, p);
    if (!paint.slow) g.drawImage(mask.canvas, 0, 0, W, H);
    else {   /* without a graphics card a picture the size of the screen is the dear bit: only the parts that hold trees */
      g.fill(shape);
      woods.forEach(function (r) { g.drawImage(mask.canvas, r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3]); });
    }
    g.restore();
  }
  /* the homepage's field cuts itself with this until its specks are back to normal. False once there is no more to do;
     until then, what to cut and how far, for a field drawn by the graphics card (g is a plain canvas, cut here). */
  function veil(g, now) {
    var t = now - freed, p = 1 - smooth((t - 2200) / 1400);
    if (t > 3600 || dropped) return false;
    refresh(now);
    if (g) cut(g, p);
    return { image: mask.canvas, made: cutAt, strength: p };
  }

  /* ---------- The run ---------- */

  function play() {
    if (running || over) return;
    running = true;
    safety = setTimeout(end, GIVE_UP + 2500);   /* whatever happens, the page is never left covered */
    var t0 = null, prev = null, set = 0;
    function frame(now) {
      if (over) return;
      try { draw(now); } catch (e) { end(); return; }
      if (!over) requestAnimationFrame(frame);
    }
    function draw(now) {
      if (t0 === null) { t0 = prev = now; }
      var dt = Math.min(50, now - prev); prev = now;
      if (!freed) {
        if (follow(now - t0, dt)) {
          if (!set) set = now;
          else if (!known) gather();   /* in the pause, so the frame in which the ink starts to go has less to do */
          if (now - set >= REST && now - t0 >= DRAWN) reveal(now);
        }
        if (!freed) { paint.draw({ t: -1, reach: reach, hue: 0, mine: 1, cut: 0 }); return; }
      }
      var t = now - freed, p = Math.min(1, t / fade), q = smooth(p);
      refresh(now);
      if (p < 1) { cover.style.opacity = 1 - q; logo.style.opacity = 1 - smooth(p * 2.4); }
      else if (cover.parentNode) { layer.removeChild(cover); if (home) layer.classList.add('bh-intro-under'); }
      /* What is on the page is cut out of the pattern before the ink is thin enough to see any of it. On the homepage the
         field's own specks lie in the page behind already, so here they turn their colour, then give way to those. */
      paint.draw({ t: t, reach: reach, hue: home ? smooth(p / 0.55) : q, mine: 1 - smooth((p - 0.55) / 0.45), cut: smooth(p / 0.35) });
      if (dropped) layer.lastChild.style.opacity = Math.max(0, 1 - (now - dropped) / 180);
      if (p >= 1 && (t > last || (dropped && now - dropped > 180))) end();
    }
    requestAnimationFrame(frame);
  }

  function hidden() { return document.hidden || document.prerendering; }
  function wake() {   /* a background tab or a prerendered page: play once it is seen */
    if (!layer || over || hidden() || running) return;
    layer.classList.remove('bh-intro-paused');
    play();
  }
  function build() {
    if (layer || over || !document.body) return;
    try { make(document.body); } catch (e) { end(); }   /* never leave the page covered */
  }
  function make(body) {
    layer = document.createElement('div');
    layer.className = 'bh-intro-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML =
      '<div class="bh-intro-cover"><svg class="bh-intro-mark" viewBox="-50 -50 100 100" focusable="false">' +
      '<g transform="scale(.7)" stroke-width="5"><circle class="bh-i-ring" r="64.3" transform="rotate(-90)"/>' +
      '<g transform="translate(-5.5 -14)"><circle class="bh-i-dot" cy="-28.45" r="6"/>' +
      '<path class="bh-i-jm" stroke-width="10" d="M-28 34V44A14 14 0 0 0 0 44V0A11 11 0 0 1 22 0V20M22 0A11 11 0 0 1 44 0V20"/>' +
      '</g></g></svg></div>';
    cover = layer.firstChild; logo = cover.firstChild;
    /* the strokes start undrawn: a dash as long as the stroke, pushed off by its own length */
    [['.bh-i-ring', 404.01], ['.bh-i-jm', 207.1]].forEach(function (s) {
      var el = layer.querySelector(s[0]), len = s[1];
      try { len = el.getTotalLength() || len; } catch (e) {}
      el.style.strokeDasharray = len + ' ' + (len + 1);
      el.style.strokeDashoffset = len;
    });
    if (hidden()) layer.classList.add('bh-intro-paused');
    body.insertBefore(layer, body.firstChild);
    doc.classList.add('bh-intro-in');
    /* the layer's own size, not the window's: a scroll bar takes some of the window */
    W = layer.clientWidth || window.innerWidth; H = layer.clientHeight || window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    paint = graphics() || plain();
    scatter(paint.most); paint.load(); paint.draw({ t: -1, reach: 0, hue: 0, mine: 1, cut: 0 });
    window.addEventListener('resize', fit);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('prerenderingchange', wake);
    if (!hidden()) play();
  }

  /* a cover that never got going (no <body> in time, a script error) is taken down; a hidden tab waits to be seen */
  setTimeout(function check() {
    if (over || running) return;
    if (layer && hidden()) { setTimeout(check, 2500); return; }
    end();
  }, 2500);
  if (document.body) build();
  else if (window.MutationObserver) {
    var mo = new MutationObserver(function () { if (document.body) { mo.disconnect(); build(); } });
    mo.observe(doc, { childList: true });
  }
  document.addEventListener('DOMContentLoaded', build);
})();

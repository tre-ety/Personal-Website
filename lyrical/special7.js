/* Lyrical: six more Special styles (30 Dec 2026, Miguel: "design", after five had gone: as many as were taken out, plus one).

   The same idea as Rebus and Sleeve: one clean sentence on a dark, quiet ground. In each, a word turns into its picture while
   it is sung. The first four are scenes ("can we make them more cinematic?"): a place behind the words with a light and a slow
   camera of its own.

   - Singles: a big record like a planet at the foot of the screen, with the sun behind it. A word turns into a small one.
   - Sing-along: a cinema. The ball of old sing-along films is the light, and knocks a word into its picture.
   - Map pins: a flight over a city at night, the words set as directions are. A pin drops in place of a word.
   - Stories: words on plates and the story's bars. A word turns into a story ring, and its picture fills the screen behind.
   - Envelopes: typed and set like an address. An envelope opens in place of a word, with its picture on a card.
   - Lanterns: a string of paper lanterns across the top. A word's lantern is lit in its place, then rises to the string.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special6.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special7.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, hash, LATIN, lineFont, turn, boxIn, split, icon, pictureFor } = window.spKit;
  const { pictures, longest, seedOf, cardPlan, cardWords, eachWord, sentence, clamped, hide } = window.spKit.fifth;
  const px = (v) => v.toFixed(1) + 'px';
  const fits = (fx, at, ms) => Math.max(1, Math.min(ms, fx.dur - at));   // how long something may take that starts at `at` and would like `ms`
  const pen = document.createElement('canvas').getContext('2d');

  /* ---------- Shared: one moment a line (second design, 30 Dec 2026) ----------
     Miguel: "do all changes as suggested", then "Both live, then redo the other four". Each has its own lettering and layout,
     so it can be told apart with its pictures hidden, and one moment a line: a word's picture takes the word's place while it
     is sung, then the word comes back.

     Which words: things before the rest, then the later one, as the end of a line is what a singer holds. One in a line; a
     line that comes back (a chorus) gets one more each time, up to three. A line without a picture has none: its longest
     word is marked instead. Worked out from the words alone, so a line knows what the lines before it showed. */
  const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function pick(text, most) {   // [{ k: which word, id: its picture }]
    if (!LATIN.test(text)) return [];
    const out = [];
    let open = false;   // the words in brackets are another voice's
    const able = text.split(/\s+/).filter(Boolean).flatMap((w, k) => {
      open ||= w.includes('(');
      const p = open ? null : pictureFor(w, true);
      if (w.includes(')')) open = false;
      return p ? [{ k, id: p.id, rank: (p.extra ? 0 : 1000) + k }] : [];
    }).sort((x, y) => y.rank - x.rank);
    for (const c of able) if (out.length < most && out.every((o) => Math.abs(o.k - c.k) > 1)) out.push(c);
    return out.sort((x, y) => x.k - y.k);
  }
  let song = { lines: null, list: [] };
  function moments(view) {   // for every line of the song, worked out once
    if (song.lines === view.lines) return song.list;
    const keys = view.lines.map(({ text }) => plain(text)), often = new Map(), sung = new Map();
    for (const k of keys) often.set(k, (often.get(k) || 0) + 1);
    const list = view.lines.map(({ text }, i) => {
      const key = keys[i], n = sung.get(key) || 0;
      sung.set(key, n + 1);
      return Object.assign(key ? pick(text, Math.min(3, n + 1)) : [], { wide: !!key && often.get(key) > 1 });
    });
    song = { lines: view.lines, list };
    return list;
  }
  /* The line's words with a moment, as [token, picture], and the word to mark in a line without one. */
  function starsOf(view, toks) {
    const own = toks.filter((t) => !t.glue), list = moments(view)[view.idx] || [];
    const stars = list.map((m) => { const t = own[m.k]; t.pic = { id: m.id }; return t; });
    return { stars, mark: stars.length ? null : longest(toks) };
  }
  /* From when to when a picture stands in for its word: as long as the word is held, but long enough to be seen; `tail` ms
     are kept after it, and nothing is started that has no time to finish. */
  function stay(t, fx, next, tail, least = 640) {
    const till = Math.min(fx.dur, next ? next.at + tail * 0.6 : Infinity), back = Math.min(Math.max(t.at + least, t.next), till - tail);
    return back - t.at < least * 0.8 ? null : back;
  }
  const away = (t, back, fx) => track(t.el, [{ at: t.at, opacity: 1 }, { at: t.at + 90, opacity: 0 }, { at: back, opacity: 0 }, { at: back + 180, opacity: 1 }], fx.start);
  // The words as they are sung: the ones to come in grey, the marked one in the accent colour from its moment on.
  function sing({ toks, stars, mark, fx }) {
    [...stars, mark].forEach((t) => t && t.el.classList.add('s7-star'));
    if (fx) toks.forEach((t) => turn(t.el, 'var(--unlit)', t === mark || stars.includes(t) ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
  }
  /* A line of words with what stands in for the ones with a moment: make(id) draws it, in the middle of the word's place. */
  function scene(view, layout, { wide, ...more }, make) {   // wide: how many ems across that is
    let stars = [], mark = null;
    const b = sentence(view, layout, {
      ...more,
      prepare: ({ cur, toks, text }) => { cur.classList.add('s7-fit'); if (text) ({ stars, mark } = starsOf(view, toks)); },
      dress: (t) => { if (!stars.includes(t)) return null; const o = make(t.pic.id); o.classList.add('s7-in'); return o; },
    });
    b.cur.classList.remove('s7-fit');   // the size is the words' alone: what is wider than its word would have made them smaller
    for (const t of stars) t.obj.style.fontSize = Math.min(1, (t.el.offsetWidth / b.em + 0.34) / wide).toFixed(3) + 'em';   // no wider than a short word has room for
    const line = { ...b, stars, mark };
    if (b.text) sing(line);
    return line;
  }
  /* The camera ("can we make them more cinematic?" and "build as suggested", 30 Dec 2026): each of the four has a place with a
     depth of its own, one slow movement through it, and one light, which answers the word with the moment. The words stay
     where they are. A line that comes back (a chorus) is seen in a wider shot, and in a line without a picture the camera
     nearly stands still. How far it has got is worked out from the lines before, so it goes on from line to line. */
  let reel = { lines: null, at: [] };
  function shot(view) {   // [from, to]: ms of singing so far, at the start and at the end of this line
    if (reel.lines !== view.lines) {
      let sum = 0;
      const all = moments(view), at = view.lines.map(({ text }, i) => { const from = sum; if (text) sum += Math.min(9000, lineWindow(view.lines, i).dur) * (all[i].length ? 1 : 0.3); return from; });
      reel = { lines: view.lines, at: [...at, sum] };
    }
    return view.idx < 0 ? [0, 0] : [reel.at[view.idx], reel.at[view.idx + 1]];
  }
  const isWide = (view) => !!moments(view)[view.idx]?.wide;
  function behind(cur, cls, ...kids) { const e = hide(el('div', cls)); e.append(...kids); cur.before(e); return e; }
  /* What is behind the words moves like film, at 24 pictures a second, all of it on the same ones: as big as the screen, it is
     by far the dearest thing to draw, and a tablet draws 60 to 120. The words and what stands in for them move at every one.
     keys: [{ at, v: [numbers], ease }], with `ease` how it gets to the next one; draw(numbers) gives the CSS. */
  const FRAME = 1000 / 24, slowly = (k) => 1 - (1 - k) ** 3, softly = (k) => k * k * (3 - 2 * k);
  function film(e, keys, draw, fx) {
    const most = Math.floor(fx.dur / FRAME), n = (at) => clampN(Math.round(at / FRAME), 0, most), out = [];
    keys.forEach((a, i) => {
      const b = keys[i + 1], from = n(a.at), to = b ? n(b.at) : from, parts = b && a.ease ? clampN(to - from, 1, 7) : 1;
      for (let k = 0; k < parts; k++) {
        const p = k / parts, x = Math.round(from + (to - from) * p), next = Math.round(from + (to - from) * (k + 1) / parts), w = p ? a.ease(p) : 0;
        out.push({ at: x * FRAME, ...draw(b ? a.v.map((v, j) => v + (b.v[j] - v) * w) : a.v), easing: `steps(${Math.max(1, next - x)})` });
      }
    });
    track(e, out, fx.start);
  }
  const glide = (e, vs, draw, fx) => film(e, vs.map((v, i) => ({ at: (fx.dur * i) / (vs.length - 1), v: [v] })), draw, fx);   // over the whole line
  const opaque = ([o]) => ({ opacity: +o.toFixed(3) });

  function rowsOf(toks, S, em) {   // the rows the words ended up in: { y, l, r, b, toks }
    const rows = [];
    for (const t of toks) {
      const b = boxIn(t.el, S), last = rows[rows.length - 1];
      if (last && Math.abs(b.t - last.y) < em * 0.5) { last.l = Math.min(last.l, b.l); last.r = Math.max(last.r, b.r); last.toks.push(t); } else rows.push({ y: b.t, b: b.b, l: b.l, r: b.r, toks: [t] });
    }
    return rows;
  }

  /* ---------- Singles ----------
     A big record comes up at the foot of the screen like a planet, and the light goes round it. A word turns into a small one
     with its picture on the label: it falls in from in front of the screen, the sun comes up behind the big one, and it goes
     round for as long as the word is held. */
  function single(id) {
    const o = el('span', 'sg-o'), disc = el('span', 'sg-b'), label = el('span', 'sg-l');
    label.append(icon(id, 'sg-ico'));
    disc.append(label);
    o.append(disc);
    return Object.assign(o, { disc, label });
  }
  function dawn(W, H, top, D) {   // the light behind the record and along its edge, no bigger than it has to be
    const y = Math.max(0, top - H * 0.31), high = H - y, s = svgEl('svg', { viewBox: `0 0 ${W.toFixed(1)} ${high.toFixed(1)}`, focusable: 'false', class: 'sg-sky' }), defs = svgEl('defs', {}), R = D / 2;
    const stops = (g, list) => { for (const [o, a] of list) g.append(svgEl('stop', { offset: o, 'stop-color': 'var(--k0)', 'stop-opacity': a })); defs.append(g); };
    stops(svgEl('radialGradient', { id: 'sg-sun' }), [[0, 0.72], [0.22, 0.36], [0.5, 0.12], [0.78, 0.03], [1, 0]]);
    stops(svgEl('linearGradient', { id: 'sg-rim', gradientUnits: 'userSpaceOnUse', x1: W * 0.12, x2: W * 0.88, y1: 0, y2: 0 }), [[0, 0], [0.3, 0.35], [0.5, 1], [0.7, 0.35], [1, 0]]);
    s.append(defs, svgEl('ellipse', { cx: W / 2, cy: top - y + H * 0.03, rx: W * 0.56, ry: H * 0.34, fill: 'url(#sg-sun)' }), svgEl('circle', { cx: W / 2, cy: top - y + R, r: R, fill: 'none', stroke: 'url(#sg-rim)', 'stroke-width': Math.max(3, H * 0.007).toFixed(1) }));
    s.style.top = px(y);
    return s;
  }
  function buildSingles(view) {
    const foot = Math.min(screenH() * 0.13, screenW() * 0.13);
    const { cur, text: line, fx, stars, mark, g } = scene(view, 'singles', { wide: 1.56, size: [0.17, 0.135], foot }, single);
    const D = Math.max(g.W, g.H) * (isWide(view) ? 0.98 : 1.5), top = g.H - Math.min(g.H * 0.18, g.W * 0.2), light = hide(dawn(g.W, g.H, top, D)), disc = hide(el('div', 'sg-disc')), shine = hide(el('div', 'sg-shine')), wide = Math.min(g.W * 0.4, D * 0.26);
    disc.style.cssText = `width:${px(D)};height:${px(D)};left:${px((g.W - D) / 2)};top:${px(top)}`;
    // The light on it: a piece as wide as the light, which goes along the edge round the record's middle.
    shine.style.cssText = `width:${px(wide)};height:${px(g.H - top + 40)};left:${px((g.W - wide) / 2)};top:${px(top)};transform-origin:50% ${px(D / 2)}`;
    shine.append(el('i', ''));
    shine.firstChild.style.clipPath = `circle(${px(D * 0.4825)} at 50% ${px(D / 2)})`;
    cur.before(light, disc, shine);
    if (!line || !fx) return;
    const [from, to] = shot(view), lean = (k) => 11 * Math.sin((from + (to - from) * k) / 6200);   // there and back in 39 s
    glide(shine, [0, 0.25, 0.5, 0.75, 1].map(lean), ([d]) => ({ transform: `rotate(${d.toFixed(2)}deg)` }), fx);
    const up = [{ at: 0, v: [0.3] }];   // the sun
    const rise = (a, back, most) => { const top2 = Math.min(a + 420, back), v = up[up.length - 1].v; up.push({ at: a, v, ease: slowly }, { at: top2, v: [most] }, { at: Math.max(top2, back), v: [most], ease: softly }, { at: Math.min(fx.dur, Math.max(top2, back) + 900), v: [0.3] }); };
    stars.forEach((t, i) => {
      const back = stay(t, fx, stars[i + 1], 280), a = t.at;
      if (back === null) return;
      away(t, back + 90, fx);
      rise(a + 160, back, 1);
      track(t.obj, [{ at: a, opacity: 0 }, { at: a + 90, opacity: 1 }, { at: back, opacity: 1 }, { at: back + 170, opacity: 0 }], fx.start);
      // It lands, and the camera goes on towards it while the word is held.
      const near = 1 + clampN((back - a - 700) / 9000, 0, 0.16);
      track(t.obj.disc, [{ at: a, transform: 'translateY(-0.5em) scale(2.3)', easing: 'cubic-bezier(0.3, 0, 0.5, 1)' }, { at: a + 260, transform: 'scale(0.95)', easing: 'ease-out' }, { at: a + 400, transform: 'none', easing: 'linear' }, { at: Math.max(a + 401, back), transform: `scale(${near.toFixed(3)})`, easing: 'ease-in' }, { at: back + 170, transform: 'scale(0.8)' }], fx.start);
      const deg = clampN((back + 170 - a) * 0.09, 40, 300);   // slower than a real one, so that the picture can be seen
      track(t.obj.label, [{ at: a, transform: `rotate(${(-deg * 0.3).toFixed(1)}deg)`, easing: 'cubic-bezier(0.2, 0.5, 0.7, 1)' }, { at: back + 170, transform: `rotate(${(deg * 0.7).toFixed(1)}deg)` }], fx.start);
    });
    if (mark && mark.at + 500 < fx.dur) rise(mark.at, Math.min(fx.dur - 60, Math.max(mark.at + 500, mark.next)), 0.7);
    if (up.length > 1) film(light, up, opaque, fx);
  }

  /* ---------- Sing-along ----------
     A cinema: the words on the screen, the seats in front of it, and the ball of old sing-along films as the only light. The
     hops it has to make are drawn from word to word. It knocks a word into its picture, and goes on bouncing on a word that
     is held. */
  const HOP = 560, BEAT = 440;   // ms a hop takes at most, and one bounce on a held word
  function singPic(id) { const o = el('span', 'sa-p'); o.append(icon(id, 'sa-ico')); return o; }
  function buildSingAlong(view) {
    const foot = Math.min(screenH() * 0.1, screenW() * 0.12);
    const { cur, toks, text: line, rtl, fx, em, stars, g } = scene(view, 'singalong', { wide: 1.1, w: 0.82, size: [0.17, 0.14], foot }, singPic);
    behind(cur, 'sa-hall');
    const seats = hide(el('div', 'sa-seats')), row = Math.min(g.H * 0.13, g.W * 0.15) * (isWide(view) ? 0.7 : 1);
    // Two rows of seats, and somebody in some of them.
    for (const [k, cls, size] of [[0, 'far', 0.72], [1, 'near', 1]]) {
      const move = el('div', cls), r = el('div', 'sa-row'), n = Math.ceil((g.W * 1.14) / (row * size * 0.98)) + 1;
      move.style.fontSize = px(row * size);
      for (let i = 0; i < n; i++) r.append(el('i', hash(i + k * 40, 11) < 0.42 ? 'full' : ''));
      move.append(r);
      seats.append(move);
    }
    stage.append(seats);
    if (!line) return;
    // Where the ball lies on each word: in its middle, on top of its letters.
    const S = stage.getBoundingClientRect(), d = em * 0.32, high = em * 0.42, f = lineFont(cur), way = rtl ? -1 : 1;
    pen.font = `${f.weight} 200px ${f.family}`;   // measured every time: remembered, it could be the stand-in font's
    const at = toks.map((t) => {
      const b = boxIn(t.el, S), m = pen.measureText(f.upper ? t.text.toUpperCase() : t.text);
      const base = (b.t + b.b) / 2 + ((m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 400) * em;
      return { x: (b.l + b.r) / 2 - d / 2, y: base - (m.actualBoundingBoxAscent / 200) * em - d - em * 0.04, at: t.at, next: t.next, t };
    });
    const same = (a, b) => Math.abs(a.y - b.y) < em * 0.8;
    // The way it will go, in dots.
    const trail = svgEl('svg', { viewBox: `0 0 ${g.W} ${g.H}`, focusable: 'false', class: 'sa-trail' }), r = d / 2;
    const path = at.slice(1).map((b, i) => { const a = at[i]; return same(a, b) ? `M${(a.x + r).toFixed(1)} ${(a.y + r).toFixed(1)}Q${((a.x + b.x) / 2 + r).toFixed(1)} ${((a.y + b.y) / 2 + r - high * 2).toFixed(1)} ${(b.x + r).toFixed(1)} ${(b.y + r).toFixed(1)}` : ''; }).join('');
    trail.append(svgEl('path', { d: path, 'stroke-width': Math.max(2, em * 0.045).toFixed(1), 'stroke-dasharray': `0 ${(em * 0.13).toFixed(1)}` }));
    cur.before(hide(trail));
    const ball = hide(el('div', 'sa-ball')), hop = el('span', 'sa-hop'), rest = at[at.length - 1];
    ball.style.width = ball.style.height = px(d);
    const place = (p) => `translate(${px(p.x)}, ${px(p.y)})`;
    ball.style.transform = place(rest);
    ball.append(hop);
    cur.after(ball);
    const pool = behind(cur, 'sa-pool'), wide = em * 8.4;
    pool.style.cssText = `width:${px(wide)};height:${px(wide)};margin:${px(d / 2 + em * 0.5 - wide / 2)} 0 0 ${px(d / 2 - wide / 2)};transform:${place(rest)}`;
    if (!fx) return;
    // The camera goes past the seats: the near ones move more than the far ones.
    const [from, to] = shot(view);
    [...seats.children].forEach((e, k) => glide(e, [0, 0.33, 0.67, 1].map((q) => (k ? 3.4 : 1.5) * Math.sin((from + (to - from) * q) / 7000)), ([x]) => ({ transform: `translateX(${x.toFixed(3)}%)` }), fx));
    const swaps = new Map();   // the words that turn into a picture, and until when
    stars.forEach((t, i) => { const back = stay(t, fx, stars[i + 1], 260, 520); if (back !== null) swaps.set(t, back); });
    const land = [];   // too quick to follow: it skips words less than 130 ms apart
    at.forEach((p) => { if (!land.length || p.at - land[land.length - 1].at >= 130) land.push({ ...p }); });
    if (land[land.length - 1].t !== rest.t) { if (land.length > 1) land.pop(); land.push({ ...rest }); }   // but never the last one
    if (land[0].at < 150) land[0].at = Math.max(land[0].at, Math.min(200, (land[1]?.at ?? fx.dur) * 0.5));
    // To the next row it doesn't fly back through the words: it leaves over the end of this one and comes in at the start of the other.
    const over = [], lit = [], up = [], rise = 'cubic-bezier(0.2, 0.6, 0.45, 1)', fall = 'cubic-bezier(0.55, 0, 0.8, 0.4)', top = `translateY(${px(-high)}) scale(1.22)`;   // nearer at the top of a hop
    const go = (at, p) => { over.push({ at, transform: place(p) }); lit.push({ at, v: [p.x, p.y] }); };
    const bounces = (p, till) => {   // on a held word: the times it comes down again
      const n = Math.min(12, Math.floor((till - p.at) / BEAT)), out = [];
      for (let i = 1; i <= n; i++) { const a = p.at + (i - 1) * BEAT; up.push({ at: a, opacity: 1, transform: 'none', easing: rise }, { at: a + BEAT * 0.48, opacity: 1, transform: `translateY(${px(-em * 0.2)})`, easing: fall }, { at: a + BEAT, opacity: 1, transform: 'none' }); out.push(a + BEAT); }
      return out;
    };
    const beats = new Map();
    let p0 = null;
    land.forEach((p) => {
      const off = Math.max(p0 ? p0.at : 0, p.at - HOP), T = p.at - off;
      if (p0) beats.set(p0.t, bounces(p0, Math.min(off, p0.next)));
      if (!p0 || !same(p0, p)) {
        const mid = p0 ? off + T * 0.45 : off, side = { x: p.x - way * em * 0.75, y: p.y };
        if (p0) { const out = { x: p0.x + way * em * 0.75, y: p0.y }; go(off, p0); go(mid, out); up.push({ at: off, opacity: 1, transform: 'none', easing: rise }, { at: mid, opacity: 0, transform: top }); }
        go(mid, side); go(p.at, p);
        up.push({ at: mid, opacity: 0, transform: top, easing: 'linear' }, { at: mid + (p.at - mid) * 0.3, opacity: 1, transform: `translateY(${px(-high * 0.96)})`, easing: fall }, { at: p.at, opacity: 1, transform: 'none' });
        p0 = p;
        return;
      }
      go(off, p0); go(p.at, p);
      up.push({ at: off, opacity: 1, transform: 'none', easing: rise }, { at: off + T * 0.46, opacity: 1, transform: top, easing: fall }, { at: p.at, opacity: 1, transform: 'none' });
      p0 = p;
    });
    beats.set(p0.t, bounces(p0, Math.min(fx.dur, p0.next)));
    track(ball, over, fx.start);
    film(pool, lit, ([x, y]) => ({ transform: place({ x, y }) }), fx);
    track(hop, up, fx.start);
    swaps.forEach((back, t) => {   // knocked into its picture, which gives under every bounce
      const a = t.at, flat = 'translateY(0.09em) scale(1.12, 0.86)', list = [{ at: a, opacity: 0, transform: 'scale(0.5)' }, { at: a + 60, opacity: 1, transform: flat, easing: 'ease-out' }, { at: a + 210, opacity: 1, transform: 'none' }];
      for (const b of beats.get(t) || []) if (b > a + 240 && b + 160 < back) list.push({ at: b - 30, opacity: 1, transform: 'none' }, { at: b + 30, opacity: 1, transform: flat, easing: 'ease-out' }, { at: b + 150, opacity: 1, transform: 'none' });
      list.push({ at: back, opacity: 1, transform: 'none', easing: 'ease-in' }, { at: back + 130, opacity: 0, transform: 'scale(0.6)' });
      away(t, back + 60, fx);
      track(t.obj, list, fx.start);
    });
  }

  /* ---------- Map pins ----------
     A slow flight over a city at night, with the words set as directions are: a route down the side with a stop at each row. A
     pin with the picture drops where a word was, and a wave of light goes out over the streets for as long as it is held. */
  const PIN = 'M12 31.500C7 24.500 1 18.600 1 12A11 11 0 0 1 23 12C23 18.600 17 24.500 12 31.500Z';
  function mapPin(id) {
    const o = el('span', 'mp-o'), pin = el('span', 'mp-p'), s = svgEl('svg', { viewBox: '0 0 24 32', focusable: 'false' }), rings = [1, 2].map(() => el('i', 'mp-r'));
    s.append(svgEl('path', { d: PIN }));
    if (id) pin.append(s, icon(id, 'mp-ico')); else pin.append(s, el('i', 'mp-hole'));
    o.append(el('i', 'mp-g'), ...rings, pin);
    return Object.assign(o, { rings, pin });
  }
  /* The map: one square of streets, over and over. Blocks of [left, top, width, height, a park?]; between them are the streets. */
  let maps = 0;   // the panel's tile has a map too, and each needs its own names
  const FLY = 0.044, BLOCK = 480;   // px a ms along the streets, and how often they repeat
  const BLOCKS = [[12, 12, 92, 70], [114, 12, 114, 70], [12, 92, 92, 136], [114, 92, 52, 136], [176, 92, 52, 60], [176, 162, 52, 66], [252, 12, 150, 94], [412, 12, 56, 94], [252, 116, 70, 112], [332, 116, 136, 112, 1], [12, 252, 130, 96], [152, 252, 76, 96], [12, 358, 60, 110], [82, 358, 146, 50], [82, 418, 146, 50], [252, 252, 100, 60], [362, 252, 106, 60], [252, 322, 100, 146], [362, 322, 106, 68], [362, 400, 106, 68]];
  function streetMap(w) {
    const n = ++maps, s = svgEl('svg', { focusable: 'false', class: 'mp-streets' }), defs = svgEl('defs', {}), tile = svgEl('pattern', { id: 'mp-city' + n, x: ((w / 2) % BLOCK) - BLOCK, width: BLOCK, height: BLOCK, patternUnits: 'userSpaceOnUse' });
    const glow = svgEl('linearGradient', { id: 'mp-glow' + n }), road = w / 2 + 240;
    for (const [o, a] of [[0, 0], [0.3, 0.08], [0.5, 0.3], [0.7, 0.08], [1, 0]]) glow.append(svgEl('stop', { offset: o, 'stop-color': 'var(--k0)', 'stop-opacity': a }));
    for (const [x, y, width, height, park] of BLOCKS) tile.append(svgEl('rect', { x, y, width, height, rx: 5, class: park ? 'park' : 'block' }));
    for (let i = 0; i < 6; i++) for (const x of [232, 248]) tile.append(svgEl('circle', { cx: x, cy: 40 + i * 80, r: 2.6, class: 'lamp' }));
    for (let i = 0; i < 6; i++) for (const y of [232, 248]) tile.append(svgEl('circle', { cx: 40 + i * 80, cy: y, r: 2.6, class: 'lamp' }));
    defs.append(tile, glow);
    s.append(defs, svgEl('rect', { width: '100%', height: '100%', fill: `url(#mp-city${n})` }), svgEl('rect', { x: road - 70, width: 140, height: '100%', fill: `url(#mp-glow${n})` }), svgEl('rect', { x: road - 8, width: 16, height: '100%', class: 'way' }));
    return s;
  }
  function buildMapPins(view) {
    const { cur, toks, text: line, rtl, fx, em, stars, g } = scene(view, 'mappins', { wide: 1.02, w: 0.8 / Math.max(1, currentScale * 1.04), size: [0.19, 0.15] }, mapPin);
    // The ground is tilted by 56 degrees and no bigger than what can be seen of it.
    const zoom = clampN(Math.min(g.W, g.H * 1.5) / 1200, 0.5, 1.6) * (isWide(view) ? 0.66 : 1), d = Math.min(g.W, g.H) * 0.9, top = g.H * 0.06, down = (y) => (d * (y - top)) / (d * 0.559 + y * 0.829), deep = down(g.H), W = Math.ceil(g.W / zoom) + 40, H = Math.ceil(deep / zoom) + 40;
    const streets = streetMap(W), wave = el('i', 'mp-wave'), ground = el('div', 'mp-ground'), [from, to] = shot(view), y0 = (from * FLY) % BLOCK, R = (d * 0.66) / zoom;
    ground.append(streets, wave);
    behind(cur, 'mp-land', ground, el('i', 'mp-far')).style.cssText = `perspective:${px(d)};--tw:${px(cur.offsetWidth * 0.62 + em)};--th:${px(cur.offsetHeight * 0.62 + em)}`;   // darker behind the words
    ground.style.cssText = `left:${px((g.W - W) / 2)};width:${W}px;height:${H}px;transform:rotateX(56deg) scale(${zoom.toFixed(3)})`;
    wave.style.cssText = `width:${px(R * 2)};height:${px(R * 2)};margin:${px(-R)} 0 0 ${px(-R)};top:0;border-width:${px(8 / zoom)}`;
    streets.style.transform = `translateY(${px(y0)})`;
    if (!line) return;
    const onGround = (t) => {   // where on the ground a pin stands: [x, y], and how far a wave from there may go
      const b = boxIn(t.el, stage.getBoundingClientRect()), y = down((b.t + b.b) / 2 + em * 0.38);
      return [(((b.l + b.r) / 2 - g.W / 2) * (d - y * 0.829)) / d / zoom, y / zoom, Math.min(1, (d * 1.08 - y) / (d * 0.66))];
    };
    if (fx) { const y1 = y0 + (to - from) * FLY; streets.style.transform = `translateY(${px(y1)})`; glide(streets, [y0, y1], ([y]) => ({ transform: `translateY(${px(y)})` }), fx); }
    // The route, one stop a row and a pin at the last; the words and it are in the middle of the screen together.
    const S = stage.getBoundingClientRect(), rows = rowsOf(toks, S, em), l = Math.min(...rows.map((r) => r.l)), r = Math.max(...rows.map((q) => q.r)), way = rtl ? -1 : 1, side = em * 0.98;
    const move = g.W / 2 - (l + r) / 2 + (way * side) / 2, x = (rtl ? r + side * 0.62 : l - side * 0.62) + move, road = hide(el('div', 'mp-road'));
    cur.style.marginLeft = px(move);
    road.style.fontSize = px(em);
    const mid = (q) => (q.y + q.b) / 2, put = (cls, top, high) => { const e = el('i', cls); e.style.cssText = `left:${px(x)};top:${px(top)}${high ? `;height:${px(high)}` : ''}`; road.append(e); return e; };
    const ways = rows.slice(1).map((q, i) => put('mp-way', mid(rows[i]) + em * 0.24, Math.max(4, mid(q) - mid(rows[i]) - em * (i === rows.length - 2 ? 0.62 : 0.48))));
    const stops = rows.map((q, i) => { if (i < rows.length - 1) return put('mp-stop', mid(q)); const p = mapPin(null); p.classList.add('mp-end'); p.style.cssText = `left:${px(x)};top:${px(mid(q))}`; road.append(p); return p; });
    cur.before(road);
    if (!fx) return;
    stops.forEach((e, i) => turn(e, 'var(--wait)', 'var(--k0)', rows[i].toks[0].at, fx.start));   // reached
    ways.forEach((e, i) => turn(e, 'var(--wait)', 'var(--k0)', rows[i + 1].toks[0].at, fx.start));
    const spots = stars.map(onGround), spread = [];   // the wave over the streets
    stars.forEach((t, i) => {
      const back = stay(t, fx, stars[i + 1], 270), a = t.at, down = a + 170;
      if (back === null) return;
      const T = Math.min(1700, (stars[i + 1]?.at ?? fx.dur) - down);
      if (T > 300) { const [x, y, far] = spots[i]; spread.push({ at: down, v: [0.8, 0.04, x, y], ease: slowly }, { at: down + T, v: [0, far, x, y] }); }
      const { pin, rings } = t.obj;
      away(t, back + 80, fx);
      track(t.obj, [{ at: a, opacity: 0 }, { at: a + 50, opacity: 1 }, { at: back, opacity: 1 }, { at: back + 150, opacity: 0 }], fx.start);
      track(pin, [{ at: a, transform: 'translateY(-0.9em)', easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { at: down, transform: 'none', easing: 'ease-out' }, { at: down + 80, transform: 'scale(1.1, 0.88)', easing: 'ease-out' }, { at: down + 240, transform: 'none' }, { at: back, transform: 'none', easing: 'ease-in' }, { at: back + 150, transform: 'translateY(-0.4em)' }], fx.start);
      // A ring goes out every 0.9 s, the two taking turns.
      const n = clampN(Math.floor((back - down) / 900) + 1, 1, 8);
      rings.forEach((ring, k) => {
        const list = [{ at: down - 1, opacity: 0, transform: 'scale(0.3)' }];
        for (let j = k; j < n; j += 2) { const u = down + j * 900, long = Math.min(1300, back + 140 - u); if (long > 200) list.push({ at: u, opacity: 0, transform: 'scale(0.3)' }, { at: u + 20, opacity: 0.95, transform: 'scale(0.32)', easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' }, { at: u + long, opacity: 0, transform: 'none' }); }
        if (list.length > 1) track(ring, list, fx.start);
      });
    });
    if (spread.length) film(wave, spread, ([o, k, x, y]) => ({ opacity: +o.toFixed(3), transform: `translate(${px(x)}, ${px(y)}) scale(${k.toFixed(3)})` }), fx);
  }

  /* ---------- Stories ----------
     The rows on plates, as words are on a story, and the story's bars across the top. A word turns into a story ring with
     its picture, which fills for as long as the word is held; behind the words the same picture comes out of the dark as big
     as the screen, and the camera goes on towards it until the next story. */
  function story(id) {
    const o = el('span', 'sy-o'), on = el('span', 'sy-on'), face = el('span', 'sy-f'), halves = [0, 1].map((k) => { const h = el('i', 'sy-h' + (k ? ' two' : '')), f = el('i', 'sy-half'); h.append(f); on.append(h); return f; });
    face.append(icon(id, 'sy-ico'));
    o.append(on, face);
    return Object.assign(o, { halves });
  }
  function buildStories(view) {
    const { cur, toks, text: line, rtl, fx, em, stars, g } = scene(view, 'stories', { wide: 1.3, w: 0.8, h: 0.7, size: [0.17, 0.135] }, story);
    if (!line) return;
    // The bars: a story for each phrase of the line, each as wide as the next.
    const n = clampN(Math.round(toks.reduce((s, t) => s + t.wide + 1, 0) / 14), 1, 6), parts = split(toks, { target: 13, max: 26, most: 5, runs: n }), bars = hide(el('div', 'sy-bars'));
    if (rtl) bars.dir = 'rtl';
    const fills = parts.map(() => { const b = el('i', 'sy-b'), on = el('i', 'sy-fill'); b.append(on); bars.append(b); return on; });
    bars.style.top = px(g.top + 6);
    stage.append(bars);
    const low = g.top + 30 + cur.offsetHeight / 2;   // a line as tall as the screen makes room for them
    if (low > g.mid) cur.style.top = px(low);
    // The pictures behind: this line's, and the one the line before ended with, on its way out.
    const all = moments(view), wide = isWide(view), size = Math.min(g.H, g.W) * (wide ? 0.98 : 1.3);
    const put = (id) => {
      const pic = icon(id, 'sy-huge'), big = hide(el('span', 'sy-big')), light = svgEl('linearGradient', { id: 'sy-light', x1: 0.7, y1: 0, x2: 0.4, y2: 1 });
      for (const [o, a] of [[0.05, 46], [0.55, 68], [1, 88]]) light.append(svgEl('stop', { offset: o, 'stop-color': `color-mix(in oklab, var(--bg) ${a}%, var(--k0))` }));
      pic.querySelector('svg').append(light);
      pic.style.fill = 'url(#sy-light)';
      big.append(pic);
      big.style.cssText = `width:${px(size)};height:${px(size)};margin:${px(-size / 2)} 0 0 ${px(-size / 2)}`;
      const ground = behind(cur, 'sy-shot');
      ground.after(big);
      return { ground, big };
    };
    const old = fx && view.idx > 0 && view.lines[view.idx - 1].text ? all[view.idx - 1]?.at(-1) : null, scenes = stars.map((t) => put(t.pic.id));
    scenes.slice(0, -1).forEach((e) => { e.ground.style.opacity = e.big.style.opacity = 0; });
    if (old) { const e = put(old.id), keys = [{ at: 0, v: [1], ease: softly }, { at: Math.min(700, fx.dur), v: [0] }]; for (const q of [e.ground, e.big]) { q.style.opacity = 0; film(q, keys, opaque, fx); } }
    const S = stage.getBoundingClientRect(), rows = rowsOf(toks, S, em), plates = hide(el('div', 'sy-plates')), tall = rows.length > 1 ? rows[1].y - rows[0].y : em * 1.4;
    plates.style.fontSize = px(em);
    rows.forEach((r) => { const p = el('i', 'sy-pl'); p.style.cssText = `left:${px(r.l - em * 0.36)};top:${px((r.y + r.b) / 2 - tall / 2 - 0.5)};width:${px(r.r - r.l + em * 0.72)};height:${px(tall + 1)}`; plates.append(p); });
    cur.before(plates);
    if (!fx) return;
    fills.forEach((b, i) => {
      const at = parts[i][0].at, end = Math.min(fx.dur, parts[i + 1]?.[0].at ?? parts[i][parts[i].length - 1].next);
      timeline.add(b, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: at, duration: Math.max(1, end - at) }, fx.start);
    });
    stars.forEach((t, i) => {
      const back = stay(t, fx, stars[i + 1], 270), a = t.at;
      if (back === null) return;
      away(t, back + 80, fx);
      // Its scene: a cut, and then the camera goes on towards it; in a chorus it draws back.
      const off = stars[i + 1]?.at, end = off ? Math.max(a + 1, off + 400) : fx.dur, seen = [{ at: a, v: [0], ease: slowly }, { at: Math.min(fx.dur, a + 380), v: [1] }];
      if (off) seen.push({ at: Math.max(off, a + 381), v: [1] }, { at: Math.max(off, a + 381) + 400, v: [0] });
      for (const q of [scenes[i].ground, scenes[i].big]) film(q, seen, opaque, fx);
      film(scenes[i].big, [{ at: a, v: [wide ? 1.36 : 0.86], ease: (k) => 1 - (1 - k) ** 2 }, { at: end, v: [1.1] }], ([k]) => ({ transform: `scale(${k.toFixed(3)})` }), fx);
      track(t.obj, [{ at: a, opacity: 0, transform: 'scale(0.7)', easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }, { at: a + 60, opacity: 1, transform: 'scale(0.9)', easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }, { at: a + 200, opacity: 1, transform: 'none' }, { at: back + 20, opacity: 1, transform: 'none', easing: 'ease-in' }, { at: back + 160, opacity: 0, transform: 'scale(0.8)' }], fx.start);
      const from = a + 60, half = (back - from) / 2;
      t.obj.halves.forEach((h, k) => track(h, [{ at: from + k * half, transform: 'rotate(-180deg)' }, { at: from + (k + 1) * half, transform: 'none' }], fx.start));
    });
  }

  /* ---------- Envelopes ----------
     Typed, and set as an address is: each row a little further in than the one above. */
  const FLAP = 'M2 1.500H98L55 41Q50 45.500 45 41Z';
  function envelope(id) {
    const part = (cls, box, d) => { const p = el('span', cls), s = svgEl('svg', { viewBox: box, focusable: 'false', preserveAspectRatio: 'none' }); s.append(svgEl('path', { d })); p.append(s); return p; };
    const o = el('span', 'ev-o'), up = part('ev-up', '0 0 100 46', FLAP), slot = el('span', 'ev-slot'), card = el('span', 'ev-c'), front = el('span', 'ev-f'), shut = part('ev-shut', '0 0 100 46', FLAP);
    card.append(icon(id, 'ev-ico'));
    slot.append(card);
    o.append(up, el('i', 'ev-b'), slot, front, shut);
    return Object.assign(o, { up, card, shut });
  }
  const STEP = 1.3, ROWS = 4;   // em each row goes in, and how many rows do so before it starts again
  function buildEnvelopes(view) {
    let stars = [], mark = null;
    const { cur, toks, text: line, rtl, fx, em, g } = sentence(view, 'envelopes', {
      w: 0.82, size: [0.165, 0.125],
      prepare: ({ toks: all, text }) => { if (text) ({ stars, mark } = starsOf(view, all)); },
      dress: (t) => {
        if (t !== mark && !stars.includes(t)) return null;
        const o = el('i', 'ev-u');
        o.style.setProperty('--n', t.n);
        return o;
      },
    });
    stage.append(hide(el('div', 'ev-air')));
    if (!line) return;
    // Each row a step in, as far as the screen has room for it, and then the whole of it in the middle.
    const rows = rowsOf(toks, stage.getBoundingClientRect(), em), way = rtl ? -1 : 1;
    const wide = (d) => { const l = Math.min(...rows.map((r, i) => r.l + (i % ROWS) * d * way)), r = Math.max(...rows.map((q, i) => q.r + (i % ROWS) * d * way)); return { l, r }; };
    let step = em * STEP, edge = wide(step);
    while (step > 1 && edge.r - edge.l > g.W * 0.94) { step *= 0.7; edge = wide(step); }
    rows.forEach((r, i) => r.toks.forEach((t) => { (t.obj ? t.el.parentNode : t.el).style.left = px((i % ROWS) * step * way); }));
    cur.style.marginLeft = px((g.W - edge.l - edge.r) / 2);
    sing({ toks, stars, mark, fx });
    if (!fx) return;
    const under = (t, at) => timeline.add(t.obj, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: at, duration: fits(fx, at, clampN(t.n * 45, 120, 420)), easing: `steps(${t.n})` }, fx.start);
    if (mark) under(mark, mark.at);
    stars.forEach((t, i) => {
      const back = stay(t, fx, stars[i + 1], 420);
      if (back === null) { under(t, t.at); return; }
      const o = hide(envelope(t.pic.id)), { up, card, shut } = o, a = t.at;
      o.classList.add('ev-in', 's7-in');
      t.el.parentNode.append(o);
      away(t, back + 220, fx);
      track(o, [{ at: a, opacity: 0, transform: 'scale(0.72)' }, { at: a + 60, opacity: 1, transform: 'scale(0.9)' }, { at: a + 150, opacity: 1, transform: 'none' }, { at: back + 210, opacity: 1, transform: 'none' }, { at: back + 330, opacity: 0, transform: 'scale(0.86)' }], fx.start);
      track(shut, [{ at: a, transform: 'none' }, { at: a + 120, transform: 'none' }, { at: a + 200, transform: 'scaleY(0)' }, { at: back + 130, transform: 'scaleY(0)' }, { at: back + 210, transform: 'none' }], fx.start);
      track(up, [{ at: a, transform: 'scaleY(0)' }, { at: a + 200, transform: 'scaleY(0)' }, { at: a + 270, transform: 'none' }, { at: back + 70, transform: 'none' }, { at: back + 130, transform: 'scaleY(0)' }], fx.start);
      // Up at once, then slowly on for as long as the word is held.
      track(card, [{ at: a, transform: 'translateY(0.66em)' }, { at: a + 200, transform: 'translateY(0.66em)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, { at: a + 430, transform: 'translateY(0.14em)' }, { at: back, transform: `translateY(${(0.1 - Math.min(0.24, (back - a) / 7000)).toFixed(3)}em)`, easing: 'ease-in' }, { at: back + 130, transform: 'translateY(0.66em)' }], fx.start);
      under(t, back + 230);
    });
  }

  /* ---------- Lanterns ----------
     A string of paper lanterns hangs across the top. A word's lantern is lit in its place, then rises to the string and stays
     there, so the string fills as the song goes on. */
  function lantern(id) {
    const o = el('span', 'ln-o'), halo = el('i', 'ln-h'), swing = el('span', 'ln-s'), body = el('span', 'ln-b');
    body.append(el('i', 'ln-on'));
    if (id) body.append(icon(id, 'ln-ico'));
    swing.append(body);
    o.append(halo, swing);
    return o;
  }
  function buildLanterns(view) {
    let stars = [], mark = null;
    const W = screenW(), H = screenH(), z = clampN(Math.min(W * 0.052, H * 0.082), 24, 66), n = clampN(Math.round(W / (z * 2.7)) | 1, 5, 9), sag = Math.min(H * 0.035, W * 0.03);
    const high = z * 1.5 + sag, { cur, toks, text: line, fx, em, g } = sentence(view, 'lanterns', {
      size: [0.18, 0.145], foot: high,
      prepare: ({ toks: all, text }) => { if (text) ({ stars, mark } = starsOf(view, all)); },
    });
    cur.style.top = px(g.mid + high / 2);
    // The string, and what hangs on it: the last pictures of the song so far, each on its own hook.
    const sky = hide(el('div', 'ln-sky')), y = (x) => g.top + sag * (1 - (2 * x / W - 1) ** 2), hook = (j) => { const x = (((j * (n > 7 ? 4 : 3)) % n) + 0.5) * W / n; return { x, y: y(x) }; };
    sky.style.fontSize = px(z);
    const s = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, focusable: 'false' });
    s.append(svgEl('path', { d: `M0 ${g.top}Q${W / 2} ${g.top + 2 * sag} ${W} ${g.top}` }));
    sky.append(s);
    const hang = (id, j, cls) => { const l = lantern(id), h = hook(j); l.style.left = px(h.x); l.style.top = px(h.y); if (cls) l.classList.add(cls); sky.append(l); return l; };
    for (let j = 0; j < n; j++) hang(null, j, 'off');
    const list = moments(view), past = [];
    for (let i = 0; i < view.idx; i++) past.push(...(list[i] || []));
    const first = past.length, lit = new Map();
    for (let j = Math.max(0, first - n); j < first; j++) lit.set(j % n, hang(past[j].id, j));
    cur.before(sky);
    if (!line) return;
    sing({ toks, stars, mark, fx });
    const S = stage.getBoundingClientRect();
    if (mark && fx) {   // no picture: a light behind the word, for as long as it is held
      const b = boxIn(mark.el, S), glow = el('i', 'ln-glow'), end = Math.min(fx.dur, Math.max(mark.at + 700, mark.next + 300));
      glow.style.cssText = `left:${px((b.l + b.r) / 2)};top:${px((b.t + b.b) / 2)};width:${px(b.w + em * 1.6)};height:${px(em * 2.4)}`;
      sky.append(glow);
      track(glow, [{ at: mark.at, opacity: 0 }, { at: mark.at + (end - mark.at) * 0.3, opacity: 1 }, { at: end, opacity: 0 }], fx.start);
    }
    stars.forEach((t, i) => {
      const j = first + i, l = hang(t.pic.id, j), old = lit.get(j % n), h = hook(j);
      if (!fx) { old?.remove(); return; }
      const back = stay(t, fx, stars[i + 1], 760);
      if (old) timeline.add(old, [{ opacity: 1 }, { opacity: 0 }], { delay: t.at, duration: fits(fx, t.at, 300) }, fx.start);
      if (back === null) { timeline.add(l, [{ opacity: 0 }, { opacity: 1 }], { delay: t.at, duration: fits(fx, t.at, 300) }, fx.start); return; }
      const b = boxIn(t.el, S), big = (em * 1.14) / z, x0 = (b.l + b.r) / 2 - h.x, y0 = (b.t + b.b) / 2 - h.y - z * 0.64 * big, at = (k, dx = 0, dy = 0) => `translate(${px(x0 + dx)}, ${px(y0 + dy)}) scale(${k.toFixed(3)})`, up = Math.min(fx.dur, back + 1150);
      l.classList.add('s7-in');
      away(t, back + 240, fx);
      track(l, [{ at: t.at, opacity: 0, transform: at(big * 0.8) }, { at: t.at + 60, opacity: 0.8, transform: at(big * 0.9) }, { at: t.at + 100, opacity: 0.55, transform: at(big * 0.95) }, { at: t.at + 190, opacity: 1, transform: at(big), easing: 'linear' },
        { at: back, opacity: 1, transform: at(big * (1.04 + Math.min(0.2, (back - t.at) / 12000)), 0, -em * 0.04), easing: 'cubic-bezier(0.36, 0.1, 0.3, 1)' }, { at: up, opacity: 1, transform: 'none' }], fx.start);
    });
  }

  /* ---------- Lyric cards (drawn by share.js, see special5.js) ----------
     A clip (clip.js) also draws the card without any lines, to know what to write in: prep must take an empty list. */
  const disc = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const hue = (o, i, d) => o.v('--k' + (i % 3), d);
  // For each line, the word that is marked and its picture if it has one; and every word with that.
  const marks = (lines) => lines.map((text) => { const toks = cardWords(text); return pick(text, 1)[0] || { k: toks.length ? toks.indexOf(longest(toks)) : -1 }; });
  function marked(o, fn) {
    let para = -1, k = 0;
    o.rows.forEach((r, i) => { if (o.B.rows[i].para !== para) { para = o.B.rows[i].para; k = 0; } r.words.forEach((q) => { fn(q, i, o.st.plan[para]?.k === k++); }); });
  }
  const sung = (o) => marked(o, (q, i, m) => { x7(o, m); o.x.fillText(q.word, q.l, o.rows[i].bl); });   // the words, the marked ones in the accent colour
  const x7 = (o, m) => { o.x.fillStyle = m ? o.v('--k0', '#FFFFFF') : o.cur; };
  const shown = (o, other) => o.st.plan.find((m) => m.id)?.id || other;
  const cards = {
    singles: {   // the big record at the foot with the sun behind it, and a small one above the lines
      scene: 'card', lead: 1.26, maxEm: 0.112, room: [0, 1.9, 1.7], prep: marks,
      ground({ x, W, H, v, mix, bg }) {
        const R = W * 0.55, top = H - Math.min(H * 0.15, W * 0.17), k = v('--k0', '#FF9C7C'), dark = v('--disc', '#2A2730'), shine = v('--shine', '#5D5768'), cx = W * 0.72;   // to the right, clear of the song's name
        x.save(); x.translate(cx, top); x.scale(1.75, 1); const g = x.createRadialGradient(0, 0, 0, 0, 0, W * 0.36);
        for (const [at, a] of [[0, 66], [0.22, 34], [0.5, 12], [0.78, 3], [1, 0]]) g.addColorStop(at, mix(k, a, 'transparent'));
        x.fillStyle = g; x.fillRect(-W, -W, 2 * W, 2 * W); x.restore();
        disc(x, cx, top + R, R, mix(dark, 88, shine));
        x.save(); x.beginPath(); x.arc(cx, top + R, R, 0, 7); x.clip();
        const l = x.createLinearGradient(cx - W * 0.14, 0, cx + W * 0.18, 0); l.addColorStop(0, mix(shine, 0, 'transparent')); l.addColorStop(0.5, mix(shine, 62, 'transparent')); l.addColorStop(1, mix(shine, 0, 'transparent')); x.fillStyle = l; x.fillRect(0, top, W, H - top);
        x.strokeStyle = mix(bg, 50, 'transparent'); x.lineWidth = 2; for (let r = R * 0.955; r > R - (H - top) * 1.1; r -= R * 0.0075) { x.beginPath(); x.arc(cx, top + R, r, 0, 7); x.stroke(); }
        x.strokeStyle = bg; x.lineWidth = R * 0.006; x.beginPath(); x.arc(cx, top + R, R * 0.966, 0, 7); x.stroke(); x.restore();
        const e = x.createLinearGradient(cx - W * 0.38, 0, cx + W * 0.38, 0); for (const [at, a] of [[0, 0], [0.3, 35], [0.5, 100], [0.7, 35], [1, 0]]) e.addColorStop(at, mix(k, a, 'transparent'));
        x.strokeStyle = e; x.lineWidth = 6; x.beginPath(); x.arc(cx, top + R, R, 0, 7); x.stroke();
      },
      draw(o) {
        sung(o);
        const { x, p, v, W, rows, cap } = o, r = 0.82 * p, cx = W / 2, cy = rows[0].bl - cap - 0.55 * p - r, dark = v('--disc', '#2A2730'), g = x.createConicGradient(0.42, cx, cy);
        [[0, 1], [0.07, 0], [0.16, 1], [0.5, 1], [0.57, 0], [0.66, 1], [1, 1]].forEach(([at, d]) => g.addColorStop(at, d ? dark : v('--shine', '#5D5768')));
        disc(x, cx, cy, r, g);
        x.strokeStyle = o.mix(o.bg, 60, 'transparent'); x.lineWidth = 0.05 * r; for (const k of [0.7, 0.84]) { x.beginPath(); x.arc(cx, cy, k * r, 0, 7); x.stroke(); }
        disc(x, cx, cy, 0.65 * r, v('--k0', '#FF9C7C'));
        o.picture(shown(o, 'music-notes'), cx, cy, 0.84 * r, v('--k-ink', '#1A1115'));
      },
    },
    singalong: {   // in the cinema: the ball on the last word, with its light and the hops it took
      scene: 'card', lead: 1.66, maxEm: 0.112, room: [0, 0.4, 1.3], prep: marks,
      ground({ x, W, H, v, mix, bg }) {
        const fg = v('--cur', '#F3F7FA'), g = x.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, H * 0.62);
        g.addColorStop(0, mix(bg, 90, fg)); g.addColorStop(1, mix(bg, 96, fg)); x.fillStyle = g; x.fillRect(0, 0, W, H);
        for (const [k, size, up, c] of [[0, W * 0.08, 0.66, mix(bg, 97, fg)], [1, W * 0.112, 0, mix(bg, 84, '#000000')]]) {
          x.fillStyle = c; x.fillRect(0, H - up * size * 0.5, W, H);
          for (let i = 0, l = -size * (0.4 + 0.3 * k); l < W; i++, l += size * 0.98) {
            const t = H - (0.62 + up) * size; x.beginPath(); x.roundRect(l, t, size * 0.9, size * 1.6, size * 0.24); x.fill();
            if (hash(i + k * 40, 11) < 0.42) { x.beginPath(); x.ellipse(l + size * 0.45, t - size * 0.06, size * 0.21, size * 0.26, 0, 0, 7); x.fill(); }
          }
        }
      },
      draw(o) {
        const { x, p, v, rows, end } = o, k = v('--k0', '#FFD84D'), r = 0.16 * p, on = (q, bl) => { const m = x.measureText(q.word); return { x: q.l + m.width / 2, y: bl - m.actualBoundingBoxAscent - r - 0.04 * p }; };
        const b = on(end.words[end.words.length - 1], end.bl), pool = x.createRadialGradient(b.x, b.y + 0.4 * p, 0, b.x, b.y + 0.4 * p, 3.6 * p);
        for (const [at, a] of [[0, 21], [0.42, 9], [1, 0]]) pool.addColorStop(at, o.mix(k, a, 'transparent'));
        disc(x, b.x, b.y + 0.4 * p, 3.6 * p, pool);
        x.save(); x.strokeStyle = o.mix(v('--unlit', '#828D98'), 62, o.bg); x.lineWidth = Math.max(3, 0.045 * p); x.lineCap = 'round'; x.setLineDash([0, 0.13 * p]);
        rows.forEach((row) => row.words.slice(1).forEach((q, i) => { const a = on(row.words[i], row.bl), c = on(q, row.bl); x.beginPath(); x.moveTo(a.x, a.y); x.quadraticCurveTo((a.x + c.x) / 2, (a.y + c.y) / 2 - 0.84 * p, c.x, c.y); x.stroke(); }));
        x.restore();
        sung(o);
        const g = x.createRadialGradient(b.x - r * 0.28, b.y - r * 0.4, 0, b.x, b.y, r * 1.3);
        g.addColorStop(0, o.mix(k, 40, '#FFFFFF')); g.addColorStop(0.46, k); g.addColorStop(1, o.mix(k, 82, v('--k-ink', '#15120A')));
        disc(x, b.x, b.y, r, g);
      },
    },
    mappins: {   // directions, with a pin at the end of them
      scene: 'card', align: 'left', lead: 1.46, maxEm: 0.112, room: [1.3, 1.1, 0], prep: marks,
      ground({ x, W, H, v, mix, bg }) {   // the streets of the screen, seen from above at the same angle
        const d = Math.min(W, H) * 0.9, z = W / 1050, top = H * 0.02, at = (a, b) => { const y = b * z, k = d / (d - y * 0.829); return [W / 2 + a * z * k, (top + y * 0.559) * k]; }, deep = (d * (H - top)) / (d * 0.559 + H * 0.829) / z + 60;
        const quad = (l, t, w, h, c) => { if (t > deep) return; const b = Math.min(t + h, deep); x.fillStyle = c; x.beginPath(); for (const [a, e] of [[l, t], [l + w, t], [l + w, b], [l, b]]) x.lineTo(...at(a, e)); x.closePath(); x.fill(); };
        for (let i = -3; i < 3; i++) for (let j = -1; j < 5; j++) for (const [a, b, w, h, park] of BLOCKS) { const t = j * BLOCK + b + 180; if (t >= 0) quad(i * BLOCK + a, t, w, h, park ? v('--park', '#182A25') : v('--block', '#18222A')); }
        const k = v('--k0', '#FF7F6E'); quad(214, 0, 52, deep, mix(k, 9, 'transparent')); quad(232, 0, 16, deep, mix(bg, 52, k));
        const f = x.createLinearGradient(0, 0, 0, H); f.addColorStop(0, bg); f.addColorStop(0.6, mix(bg, 0, 'transparent')); x.fillStyle = f; x.fillRect(0, 0, W, H);
        const g = x.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.62); g.addColorStop(0, mix(bg, 50, 'transparent')); g.addColorStop(1, mix(bg, 0, 'transparent')); x.fillStyle = g; x.fillRect(0, 0, W, H);
      },
      draw(o) {
        sung(o);
        const { x, p, v, rows, cap } = o, k = v('--k0', '#FF7F6E'), cx = Math.min(...rows.map((r) => r.l)) - 0.72 * p, y = (r) => r.bl - cap / 2;
        rows.slice(1).forEach((r, i) => { x.save(); x.strokeStyle = k; x.lineWidth = 0.09 * p; x.lineCap = 'round'; x.setLineDash([0, 0.19 * p]); x.beginPath(); x.moveTo(cx, y(rows[i]) + 0.3 * p); x.lineTo(cx, y(r) - (i === rows.length - 2 ? 0.66 : 0.24) * p); x.stroke(); x.restore(); });
        rows.slice(0, -1).forEach((r) => { x.strokeStyle = k; x.lineWidth = 0.075 * p; x.beginPath(); x.arc(cx, y(r), 0.115 * p, 0, 7); x.stroke(); });
        const pin = (l, t, w, id) => { x.save(); x.translate(l, t); x.scale(w / 24, w / 24); x.fillStyle = k; x.fill(new Path2D(PIN)); x.restore(); if (id) o.picture(id, l + w / 2, t + w * 0.5, w * 0.62, v('--k-ink', '#10181B')); else disc(x, cx, t + w * 0.5, w * 0.2, v('--k-ink', '#10181B')); };
        const f = rows[rows.length - 1]; pin(cx - 0.25 * p, y(f) - 0.38 * p, 0.5 * p);
        const id = shown(o), w = 1.06 * p, l = rows[0].l, t = rows[0].bl - cap - 0.5 * p - w * 1.34;
        if (id) { x.strokeStyle = o.mix(k, 60, 'transparent'); x.lineWidth = 0.045 * p; x.beginPath(); x.ellipse(l + w / 2, t + w * 1.32, 0.8 * p, 0.27 * p, 0, 0, 7); x.stroke(); pin(l, t, w, id); }
      },
    },
    stories: {   // the picture behind, as big as the card, and the lines on their plates
      scene: 'card', lead: 1.36, maxEm: 0.108, room: [0.4, 1.3, 0], prep: marks,
      draw(o) {
        const { x, W, H, p, v, rows, cap, bg } = o, k = v('--k0', '#FF7DAA'), id = shown(o), face = v('--face', '#241F2E');
        if (id) {
          const g = x.createLinearGradient(W * 0.64, 0, W * 0.36, H); for (const [at, a] of [[0, 62], [0.44, 82], [0.9, 97]]) g.addColorStop(at, o.mix(bg, a, k));
          x.fillStyle = g; x.fillRect(0, 0, W, H);
          const l = x.createLinearGradient(W * 0.7, H / 2 - W * 0.6, W * 0.4, H / 2 + W * 0.6); for (const [at, a] of [[0.05, 46], [0.55, 68], [1, 88]]) l.addColorStop(at, o.mix(bg, a, k));
          x.save(); x.filter = 'blur(5px)'; o.picture(id, W / 2, H / 2, W * 1.16, l); x.restore();
          const f = x.createLinearGradient(0, H - W * 0.42, 0, H - W * 0.18); f.addColorStop(0, o.mix(bg, 0, 'transparent')); f.addColorStop(1, o.mix(bg, 86, 'transparent')); x.fillStyle = f; x.fillRect(0, H - W * 0.42, W, W * 0.42);   // darker behind the song's name
        }
        const tall = rows.length > 1 ? rows[1].bl - rows[0].bl : 1.36 * p;
        rows.forEach((r) => { x.fillStyle = face; o.roundRect(x, r.l - 0.36 * p, r.bl - cap / 2 - tall / 2 - 0.5, r.w + 0.72 * p, tall + 1, 0.24 * p); x.fill(); });
        sung(o);
        const n = Math.max(1, o.spec.lines.length), gap = 14, side = W * 0.05, w = (W - 2 * side - gap * (n - 1)) / n;   // a bar for each line, all seen
        x.fillStyle = o.cur; for (let i = 0; i < n; i++) { o.roundRect(x, side + i * (w + gap), W * 0.045, w, 8, 4); x.fill(); }
      },
    },
    envelopes: {   // rows a step in, as on the screen, and one open envelope above them
      scene: 'card', align: 'left', lead: 1.5, maxEm: 0.1, room: [1.1, 1.9, 0], prep: marks,
      ground({ x, W, H, v, mix, bg }) {
        const h = 22, step = 74;
        [v('--k0', '#F1CF96'), v('--unlit', '#928A82')].forEach((c, n) => { x.fillStyle = mix(c, 55, bg); for (let l = -step + n * step; l < W + step; l += step * 2) { x.beginPath(); x.moveTo(l + h * 0.47, H - h); x.lineTo(l + step / 2 + h * 0.47, H - h); x.lineTo(l + step / 2, H); x.lineTo(l, H); x.fill(); } });
      },
      draw(o) {
        const { x, p, v, W, area, rows, cap } = o, k = v('--k0', '#F1CF96'), ink = v('--k-ink', '#2A1E18');
        const paras = o.B.rows.map((r) => r.para), nth = paras.map((n, i) => (i - paras.indexOf(n)) % ROWS), most = Math.max(...nth);   // each line starts at the edge again
        const step = most ? Math.min(STEP * p, (2.2 * p) / most) : 0, first = Math.min(...rows.map((r, i) => r.l + nth[i] * step)), last = Math.max(...rows.map((r, i) => r.l + r.w + nth[i] * step)), move = (W - first - last) / 2;
        marked(o, (q, i, m) => {
          const l = q.l + move + nth[i] * step, bl = rows[i].bl;
          x.fillStyle = m ? k : o.cur; x.fillText(q.word, l, bl);
          if (m) x.fillRect(l, bl + 0.2 * p, q.w, 0.055 * p);
        });
        const w = 1.9 * p, h = 1.24 * p, l = Math.max(area.l, first + move), t = rows[0].bl - cap - 0.75 * p - h, inside = o.mix(k, 58, ink), poly = (...pts) => { x.beginPath(); pts.forEach(([a, b]) => x.lineTo(l + a * w, t + b * h)); x.closePath(); x.fill(); };
        x.fillStyle = inside; o.roundRect(x, l, t, w, h, 0.07 * p); x.fill(); poly([0.02, 0.02], [0.5, -0.6], [0.98, 0.02]);
        x.save(); x.beginPath(); x.rect(l, t - 2 * p, w, 2 * p + h * 0.97); x.clip(); x.fillStyle = v('--card', '#FFFCF5'); o.roundRect(x, l + 0.21 * p, t - 0.88 * p, w - 0.42 * p, 1.8 * p, 0.06 * p); x.fill(); x.restore();
        o.picture(o.st.plan.find((m) => m.id)?.id || 'envelope', l + w / 2, t - 0.26 * p, 0.98 * p, ink);
        const g = x.createLinearGradient(l, t + h, l + w * 0.7, t); g.addColorStop(0, o.mix(k, 88, ink)); g.addColorStop(0.7, k); x.fillStyle = g;
        poly([0, 0], [0.46, 0.58], [0.54, 0.58], [1, 0], [1, 1], [0, 1]);
      },
    },
    lanterns: {   // the string above the lines, with their pictures on it
      scene: 'card', lead: 1.3, maxEm: 0.115, room: [0, 2.4, 0], prep: marks,
      draw(o) {
        const { x, p, v, W, rows, cap } = o, k = v('--k0', '#FFBE5C'), ink = v('--k-ink', '#2B0F0C'), trim = v('--trim', '#C9A56A'), z = 1.12 * p;
        marked(o, (q, i, m) => { x.fillStyle = m ? k : o.cur; x.fillText(q.word, q.l, rows[i].bl); });
        const n = 5, sag = 0.3 * p, top = rows[0].bl - cap - 2.45 * p - sag, pics = o.st.plan.filter((m) => m.id).map((m) => m.id), on = new Map();
        (pics.length ? pics : ['fire']).slice(0, n).forEach((id, j) => on.set([2, 1, 3, 0, 4][j], id));
        x.strokeStyle = o.mix(trim, 60, o.bg); x.lineWidth = 3; x.beginPath(); x.moveTo(0, top); x.quadraticCurveTo(W / 2, top + 2 * sag, W, top); x.stroke();
        for (let j = 0; j < n; j++) {
          const cx = ((j + 0.5) * W) / n, y = top + sag * (1 - ((2 * cx) / W - 1) ** 2), mid = y + 0.64 * z, w = 0.48 * z, h = 0.45 * z, id = on.get(j), bar = (t, wide, tall) => { x.fillStyle = trim; x.fillRect(cx - (wide * z) / 2, t, wide * z, tall * z); };
          if (id) { const halo = x.createRadialGradient(cx, mid, 0, cx, mid, 1.6 * z); halo.addColorStop(0, o.mix(k, 30, 'transparent')); halo.addColorStop(0.52, o.mix(k, 10, 'transparent')); halo.addColorStop(1, o.mix(k, 0.4, 'transparent')); disc(x, cx, mid, 1.6 * z, halo); }
          bar(y, 0.04, 0.2); for (const d of [-0.05, -0.015, 0.02]) { x.fillStyle = trim; x.fillRect(cx + d * z, mid + h, 0.03 * z, 0.18 * z); }
          x.save(); x.beginPath(); x.ellipse(cx, mid, w, h, 0, 0, 7); x.clip();
          if (id) { const g = x.createRadialGradient(cx, mid + 0.05 * z, 0, cx, mid + 0.05 * z, 0.58 * z); g.addColorStop(0, o.mix(k, 52, v('--flame', '#FFF6DC'))); g.addColorStop(0.78, k); g.addColorStop(1, o.mix(k, 82, ink)); x.fillStyle = g; } else x.fillStyle = o.mix(k, 16, o.bg);
          x.fillRect(cx - w, mid - h, 2 * w, 2 * h);
          x.fillStyle = o.mix(ink, 22, 'transparent'); for (let t = mid - h + 0.105 * z; t < mid + h; t += 0.125 * z) x.fillRect(cx - w, t, 2 * w, 0.02 * z);
          bar(mid - h, 0.46, 0.08); bar(mid + h - 0.08 * z, 0.46, 0.08); x.restore();
          if (id) o.picture(id, cx, mid, 0.56 * z, ink);
        }
      },
    },
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };

  Object.assign(LAYOUTS, { singles: buildSingles, singalong: buildSingAlong, mappins: buildMapPins, stories: buildStories, envelopes: buildEnvelopes, lanterns: buildLanterns });
  // The panel's tiles are made before this file runs: the pictures in them. c: the sample's words; w: the one a picture goes with.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c, c.lastElementChild); });
  for (const kind of ['singles', 'singalong', 'mappins', 'stories']) art(kind, (c, w) => {
    const t = c.parentNode, add = (cls, ...kids) => { const e = el('span', cls); e.append(...kids); c.before(e); return e; };
    w.classList.add('s7-star');
    if (kind === 'singles') add('sg-sun', el('i', 'sg-disc'));
    if (kind === 'singalong') { w.append(el('i', 'sa-hop')); const s = el('span', 'sa-seats'), row = el('span', 'sa-row'); for (let i = 0; i < 15; i++) row.append(el('i', hash(i, 11) < 0.42 ? 'full' : '')); s.append(row); t.append(s); }
    if (kind === 'mappins') { const way = el('span', 'mp-side'); way.append(el('i', 'mp-stop'), el('i', 'mp-way'), mapPin(null)); add('mp-tilt', streetMap(1200)); c.prepend(way); }
    if (kind === 'stories') { const plate = el('span', 'sy-plate'); plate.append(...c.childNodes); c.append(plate); add('sy-back', icon('cloud', 'sy-huge')); }
    if (!c.querySelector('svg')) c.append(hide(svgEl('svg', { width: 0, height: 0 })));   // done
  });
  art('envelopes', (c, w) => { const g = el('span', 's5-g'); w.before(g); g.append(envelope('cloud'), w); w.classList.add('s7-star'); w.append(el('i', 'ev-u')); });
  art('lanterns', (c, w) => { w.classList.add('s7-star'); const b = el('span', 'ln-row'); for (let i = 0; i < 5; i++) { const l = lantern(i === 3 ? 'cloud' : i === 1 ? 'star' : null); if (i % 2 === 0) l.classList.add('off'); b.append(l); } c.before(b); c.append(el('span')); });
  document.querySelectorAll('[data-pick-style="stories"] .tile-art').forEach((t) => { const b = el('span', 'sy-bars'); for (let i = 0; i < 3; i++) { const s = el('i', 'sy-b'); s.append(el('i', 'sy-fill')); b.append(s); } t.append(b); });
  invalidate();   // in case a line was drawn before this file arrived
})();

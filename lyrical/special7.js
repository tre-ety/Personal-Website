/* Lyrical: six more Special styles (30 Dec 2026, Miguel: "design", after five had gone: as many as were taken out, plus one).

   The same idea as Rebus and Sleeve: one clean sentence on a dark, quiet ground, with small pictures of its words among them
   that do something as they are sung.

   - Singles (Sleeve): a word's picture is on a small record sleeve. The record slides out of it and turns.
   - Sing-along (Rebus): the ball of old sing-along films hops from word to word, and the pictures jump as it lands.
   - Map pins (Rebus): a street map at night. A pin with the picture drops in front of its word.
   - Stories (Late texts): pictures in story rings that light up, and the story's bars filling at the top of the screen.
   - Envelopes: typed and set like an address. An envelope opens in place of a word, with its picture on a card.
   - Lanterns: a string of paper lanterns across the top. A word's lantern is lit in its place, then rises to the string.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special6.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special7.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, LATIN, lineFont, turn, boxIn, split, icon, pictureFor } = window.spKit;
  const { pictures, longest, seedOf, cardPlan, cardWords, eachWord, sentence, clamped, hide } = window.spKit.fifth;
  const px = (v) => v.toFixed(1) + 'px';
  const light = (toks, fx) => toks.forEach((t) => turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start));
  const fits = (fx, at, ms) => Math.max(1, Math.min(ms, fx.dur - at));   // how long something may take that starts at `at` and would like `ms`
  const pen = document.createElement('canvas').getContext('2d');

  /* A thing before every word with a picture; in a line without one, before its longest word, with the picture `else_`.
     make(id, t, whole) draws it. The three colours take turns, starting at one set by the line, so a chorus looks the same. */
  function among(view, layout, more, else_, make) {
    let whole = null, k = 0;
    return sentence(view, layout, {
      ...more,
      prepare: (b) => { k = seedOf(b.text); if (b.text && !pictures(b.toks, b.text)) whole = else_ ? longest(b.toks) : null; },
      dress: (t) => {
        if (!t.pic && t !== whole) return null;
        const o = make(t.pic ? t.pic.id : else_, t, t === whole);
        o.style.setProperty('--k', `var(--k${k++ % 3})`);
        return o;
      },
    });
  }
  // Its colour comes on with its word: `e` is drawn in its own text colour (see --dim in special7.css).
  const lit = (e, t, fx, to = 'var(--k)') => turn(e, 'var(--dim)', to, t.at, fx.start);

  /* ---------- Singles ---------- */
  function single(id) {
    const o = el('span', 'sg-o'), disc = el('span', 'sg-d'), label = el('i', 'sg-l'), slip = el('span', 'sg-s');
    disc.append(label);
    slip.append(icon(id, 'sg-ico'));
    o.append(disc, slip);
    return Object.assign(o, { disc, label, slip });
  }
  function buildSingles(view) {
    const { toks, text: line, fx } = among(view, 'singles', { size: [0.19, 0.15] }, 'music-notes', single);
    if (!line || !fx) return;
    light(toks, fx);
    const own = toks.filter((t) => t.obj);
    own.forEach((t, i) => {   // each plays until the next one does, or the line ends
      const { disc, label, slip } = t.obj, end = Math.max(t.at + 1, Math.min(fx.dur, own[i + 1]?.at ?? fx.dur));
      lit(slip, t, fx);
      // The sleeve goes one way and the record the other, so that the room it needs is shared out on both sides until then.
      const pull = (e, em) => timeline.add(e, [{ transform: `translateX(${em}em)` }, { transform: `translateX(${-em * 0.1}em)`, offset: 0.7 }, { transform: 'none' }], { delay: t.at, duration: fits(fx, t.at, 420), easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' }, fx.start);
      pull(slip, 0.21); pull(disc, -0.21);
      const turnBy = Math.round((end - t.at) * 0.2);   // degrees, at 33 a minute
      timeline.add(label, [{ transform: `rotate(${-turnBy}deg)` }, { transform: 'none' }], { delay: t.at, duration: end - t.at, easing: 'cubic-bezier(0.3, 0.3, 0.6, 1)' }, fx.start);
    });
  }

  /* ---------- Sing-along ---------- */
  const HOP = 560;   // ms a hop takes at most; the ball waits on a word that is held longer
  function buildSingAlong(view) {
    let f = null, k = 0;
    const { cur, toks, text: line, rtl, fx, em } = sentence(view, 'singalong', {
      size: [0.18, 0.145],
      prepare: ({ cur: c, toks: all, text }) => { f = lineFont(c); k = seedOf(text); pictures(all, text); },
      dress: (t) => {
        if (!t.pic) return null;
        const p = el('span', 'sa-p');
        p.style.setProperty('--k', `var(--k${1 + (k++ % 2)})`);
        p.append(icon(t.pic.id, 'sa-ico'));
        return p;
      },
    });
    if (!line) return;
    // Where the ball lies on each word: in its middle, on top of its letters.
    const S = stage.getBoundingClientRect(), d = em * 0.34;
    pen.font = `${f.weight} 200px ${f.family}`;   // measured every time: remembered, it could be the stand-in font's
    const at = toks.map((t) => {
      const b = boxIn(t.el, S), m = pen.measureText(f.upper ? t.text.toUpperCase() : t.text);
      const base = (b.t + b.b) / 2 + ((m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 400) * em;
      return { x: (b.l + b.r) / 2 - d / 2, y: base - (m.actualBoundingBoxAscent / 200) * em - d - em * 0.04, at: t.at };
    });
    const ball = hide(el('div', 'sa-ball')), hop = el('span', 'sa-hop'), rest = at[at.length - 1];
    ball.style.width = ball.style.height = px(d);
    const place = (p) => `translate(${px(p.x)}, ${px(p.y)})`;
    ball.style.transform = place(rest);
    ball.append(hop);
    cur.after(ball);
    if (!fx) return;
    light(toks, fx);
    const land = [];   // too quick to follow: it skips words less than 130 ms apart
    at.forEach((p) => { if (!land.length || p.at - land[land.length - 1].at >= 130) land.push({ ...p }); });
    if (land[land.length - 1].x !== rest.x || land[land.length - 1].y !== rest.y) { if (land.length > 1) land.pop(); land.push({ ...rest }); }   // but never the last one
    if (land[0].at < 150) land[0].at = Math.max(land[0].at, Math.min(200, (land[1]?.at ?? fx.dur) * 0.5));
    // To the next row it doesn't fly back through the words: it leaves over the end of this one and comes in at the start of the other.
    const way = rtl ? -1 : 1, over = [], up = [], rise = 'cubic-bezier(0.2, 0.6, 0.45, 1)', fall = 'cubic-bezier(0.55, 0, 0.8, 0.4)';
    let p0 = null;
    land.forEach((p) => {
      const off = Math.max(p0 ? p0.at : 0, p.at - HOP), T = p.at - off, high = em * clampN(0.16 + (T / HOP) * 0.34, 0.16, 0.5), top = `translateY(${px(-high)})`;
      if (!p0 || Math.abs(p0.y - p.y) > em * 0.8) {
        const mid = p0 ? off + T * 0.45 : off, side = { x: p.x - way * em * 0.75, y: p.y };
        if (p0) { const out = { x: p0.x + way * em * 0.75, y: p0.y }; over.push({ at: off, transform: place(p0) }, { at: mid, transform: place(out) }); up.push({ at: off, opacity: 1, transform: 'none', easing: rise }, { at: mid, opacity: 0, transform: top }); }
        over.push({ at: mid, transform: place(side) }, { at: p.at, transform: place(p) });
        up.push({ at: mid, opacity: 0, transform: top, easing: 'linear' }, { at: mid + (p.at - mid) * 0.3, opacity: 1, transform: `translateY(${px(-high * 0.96)})`, easing: fall }, { at: p.at, opacity: 1, transform: 'none' });
        p0 = p;
        return;
      }
      over.push({ at: off, transform: place(p0) }, { at: p.at, transform: place(p) });
      up.push({ at: off, opacity: 1, transform: 'none', easing: rise }, { at: off + T * 0.46, opacity: 1, transform: top, easing: fall }, { at: p.at, opacity: 1, transform: 'none' });
      p0 = p;
    });
    track(ball, over, fx.start);
    track(hop, up, fx.start);
    toks.forEach((t) => {   // the word gives a little under it, and its picture jumps
      if (land.some((p) => Math.abs(p.at - t.at) < 2)) timeline.add(t.el, [{ transform: 'none' }, { transform: 'translateY(0.07em)', offset: 0.35 }, { transform: 'none' }], { delay: t.at, duration: Math.min(clamped(t, 220), fits(fx, t.at, 220)), easing: 'ease-out' }, fx.start);
      if (!t.obj) return;
      lit(t.obj, t, fx);
      timeline.add(t.obj, [{ transform: 'none', easing: 'cubic-bezier(0.2, 0.6, 0.45, 1)' }, { transform: `translateY(-0.34em) rotate(${rtl ? 9 : -9}deg)`, offset: 0.42, easing: 'cubic-bezier(0.55, 0, 0.8, 0.4)' }, { transform: 'none', offset: 0.84, easing: 'ease-out' }, { transform: 'translateY(-0.05em)', offset: 0.92, easing: 'ease-in' }, { transform: 'none' }], { delay: t.at, duration: fits(fx, t.at, 520) }, fx.start);
    });
  }

  /* ---------- Map pins ---------- */
  const PIN = 'M12 31.500C7 24.500 1 18.600 1 12A11 11 0 0 1 23 12C23 18.600 17 24.500 12 31.500Z';
  function mapPin(id) {
    const o = el('span', 'mp-o'), ghost = icon(id, 'mp-ico mp-gh'), spot = el('i', 'mp-g'), ring = el('i', 'mp-r'), pin = el('span', 'mp-p'), s = svgEl('svg', { viewBox: '0 0 24 32', focusable: 'false' });
    s.append(svgEl('path', { d: PIN }));
    pin.append(s, icon(id, 'mp-ico'));
    o.append(spot, ghost, ring, pin);
    return Object.assign(o, { ghost, ring, pin });
  }
  function buildMapPins(view) {
    const { toks, text: line, fx } = among(view, 'mappins', { size: [0.18, 0.145] }, 'star', mapPin);
    if (!line || !fx) return;
    light(toks, fx);
    toks.forEach((t) => {
      if (!t.obj) return;
      const { ghost, ring, pin } = t.obj, T = Math.min(clamped(t, 230), fits(fx, t.at, 230)), down = t.at + T;
      track(pin, [{ at: t.at, opacity: 0, transform: 'translateY(-1em)', easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }, { at: t.at + T * 0.4, opacity: 1, transform: 'translateY(-0.72em)', easing: 'cubic-bezier(0.4, 0.2, 0.9, 0.7)' },
        { at: down, opacity: 1, transform: 'none', easing: 'ease-out' }, { at: down + fits(fx, down, 80), opacity: 1, transform: 'scale(1.1, 0.88)', easing: 'ease-out' }, { at: down + fits(fx, down, 260), opacity: 1, transform: 'none' }], fx.start);
      timeline.add(ghost, [{ opacity: 1 }, { opacity: 0 }], { delay: down, duration: 1 }, fx.start);   // the picture waits in grey where the pin will stand
      timeline.add(ring, [{ opacity: 0, transform: 'scale(0.3)' }, { opacity: 0.95, transform: 'scale(0.32)', offset: 0.03 }, { opacity: 0, transform: 'none' }], { delay: down, duration: fits(fx, down, 760), easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' }, fx.start);
    });
  }

  /* ---------- Stories ---------- */
  // Without a picture: the word's first letter, as an account without a photo has.
  const initial = (w) => (graphemes(w.replace(/^[^\p{L}\p{N}]+/u, '') || w)[0] || '').toUpperCase();
  function story(id, t, whole) {
    const o = el('span', 'sy-o'), on = el('i', 'sy-on'), face = el('span', 'sy-f');
    if (whole) face.dataset.t = initial(t.text); else face.append(icon(id, 'sy-ico'));
    o.append(on, face);
    return Object.assign(o, { on, face });
  }
  function buildStories(view) {
    const { cur, toks, text: line, rtl, fx, g } = among(view, 'stories', { size: [0.18, 0.145], h: 0.74 }, 'heart', story);
    if (!line) return;
    // The bars: a story for each phrase of the line, each as wide as the next.
    const n = clampN(Math.round(toks.reduce((s, t) => s + t.wide + 1, 0) / 14), 1, 6), parts = split(toks, { target: 13, max: 26, most: 5, runs: n }), bars = hide(el('div', 'sy-bars'));
    if (rtl) bars.dir = 'rtl';
    const fills = parts.map(() => { const b = el('i', 'sy-b'), on = el('i', 'sy-fill'); b.append(on); bars.append(b); return on; });
    bars.style.top = px(g.top + 6);
    stage.append(bars);
    const low = g.top + 26 + cur.offsetHeight / 2;   // a line as tall as the screen makes room for them
    if (low > g.mid) cur.style.top = px(low);
    if (!fx) return;
    light(toks, fx);
    fills.forEach((b, i) => {
      const at = parts[i][0].at, end = Math.min(fx.dur, parts[i + 1]?.[0].at ?? parts[i][parts[i].length - 1].next);
      timeline.add(b, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: at, duration: Math.max(1, end - at) }, fx.start);
    });
    toks.forEach((t) => {
      if (!t.obj) return;
      const { on, face } = t.obj;
      timeline.add(on, [{ opacity: 0, transform: 'rotate(-250deg)' }, { opacity: 1, transform: 'rotate(-190deg)', offset: 0.14 }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: fits(fx, t.at, 820), easing: 'cubic-bezier(0.25, 0.6, 0.3, 1)' }, fx.start);
      lit(face, t, fx, 'var(--cur)');
      timeline.add(face, [{ transform: 'none' }, { transform: 'scale(0.86)', offset: 0.25 }, { transform: 'none' }], { delay: t.at, duration: fits(fx, t.at, 320), easing: 'ease-out' }, fx.start);
    });
  }

  /* ---------- Envelopes and Lanterns, second design (30 Dec 2026) ----------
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
    const sung = new Map(), list = view.lines.map(({ text }) => {
      const key = plain(text), n = sung.get(key) || 0;
      sung.set(key, n + 1);
      return key ? pick(text, Math.min(3, n + 1)) : [];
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
    const S = stage.getBoundingClientRect(), rows = [], way = rtl ? -1 : 1;
    for (const t of toks) {
      const b = boxIn(t.el, S), last = rows[rows.length - 1];
      if (last && Math.abs(b.t - last.y) < em * 0.5) { last.l = Math.min(last.l, b.l); last.r = Math.max(last.r, b.r); last.toks.push(t); } else rows.push({ y: b.t, l: b.l, r: b.r, toks: [t] });
    }
    const wide = (d) => { const l = Math.min(...rows.map((r, i) => r.l + (i % ROWS) * d * way)), r = Math.max(...rows.map((q, i) => q.r + (i % ROWS) * d * way)); return { l, r }; };
    let step = em * STEP, edge = wide(step);
    while (step > 1 && edge.r - edge.l > g.W * 0.94) { step *= 0.7; edge = wide(step); }
    rows.forEach((r, i) => r.toks.forEach((t) => { (t.obj ? t.el.parentNode : t.el).style.left = px((i % ROWS) * step * way); }));
    cur.style.marginLeft = px((g.W - edge.l - edge.r) / 2);
    [...stars, mark].forEach((t) => t && t.el.classList.add('s7-star'));
    if (!fx) return;
    toks.forEach((t) => turn(t.el, 'var(--unlit)', t === mark || stars.includes(t) ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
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
    [...stars, mark].forEach((t) => t && t.el.classList.add('s7-star'));
    if (fx) toks.forEach((t) => turn(t.el, 'var(--unlit)', t === mark || stars.includes(t) ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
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
  const BEFORE = { singles: 1.74, singalong: 1.04, mappins: 1.06, stories: 1.32 };   // em before a word with something
  // Every word, with what stands before it: thing(o, c, l, mid, p, colour), l its left edge and mid the middle of the capitals.
  const card = (id, first, thing, more) => ({
    scene: 'card', lead: 1.4, maxEm: 0.13, prep: (lines) => cardPlan(lines, id !== 'singalong'), ...more,
    width: (x, st, w, z) => x.measureText(w).width + (st.plan.get(w) ? BEFORE[id] * z : 0),
    draw(o) {
      const { x, st, p, cap } = o;
      eachWord(o, (q, r) => { const c = st.plan.get(q.word); if (c) thing(o, { ...c, word: q.word }, q.l, r.bl - cap / 2, p, hue(o, c.k, first)); });
      eachWord(o, (q, r) => { x.fillStyle = o.cur; x.fillText(q.word, q.l + (st.plan.get(q.word) ? BEFORE[id] * p : 0), r.bl); });
      more.after?.(o);
    },
  });
  // Envelopes and Lanterns: for each line, the word that is marked and its picture if it has one; and every word with that.
  const marks = (lines) => lines.map((text) => { const toks = cardWords(text); return pick(text, 1)[0] || { k: toks.length ? toks.indexOf(longest(toks)) : -1 }; });
  function marked(o, fn) {
    let para = -1, k = 0;
    o.rows.forEach((r, i) => { if (o.B.rows[i].para !== para) { para = o.B.rows[i].para; k = 0; } r.words.forEach((q) => { fn(q, i, o.st.plan[para]?.k === k++); }); });
  }
  const cards = {
    singles: card('singles', '#FF9C7C', (o, c, l, mid, p, k) => {
      const { x, v } = o, cx = l + 1.04 * p, ink = v('--k-ink', '#1A1115'), dark = v('--disc', '#2A2730'), g = x.createConicGradient(0.42, cx, mid);
      [[0, 1], [0.07, 0], [0.16, 1], [0.5, 1], [0.57, 0], [0.66, 1], [1, 1]].forEach(([at, d]) => g.addColorStop(at, d ? dark : v('--shine', '#5D5768')));
      disc(x, cx, mid, 0.5 * p, g);
      x.strokeStyle = dark; x.lineWidth = 0.035 * p;
      for (const r of [0.22, 0.34, 0.482]) { x.beginPath(); x.arc(cx, mid, r * p, 0, 7); x.stroke(); }
      disc(x, cx, mid, 0.19 * p, k); disc(x, cx, mid, 0.03 * p, o.bg);
      x.save(); x.shadowColor = o.mix(o.bg, 70, 'transparent'); x.shadowBlur = 0.08 * p; x.fillStyle = k; o.roundRect(x, l, mid - 0.53 * p, 1.06 * p, 1.06 * p, 0.07 * p); x.fill(); x.restore();
      o.picture(c.id || 'music-notes', l + 0.53 * p, mid, 0.7 * p, ink);
    }, { lead: 1.4 }),
    singalong: card('singalong', '#7FE0C0', (o, c, l, mid, p) => o.picture(c.id, l + 0.45 * p, mid, 0.9 * p, o.v('--k' + (1 + (c.k % 2)), '#7FE0C0')), {
      lead: 1.62, room: [0, 0.4, 0],
      after(o) {   // on the last word, as at the end of a line
        const { x, st, p, v, end } = o, q = end.words[end.words.length - 1], m = x.measureText(q.word), r = 0.17 * p, k = v('--k0', '#FFD84D');
        const cx = q.l + (st.plan.get(q.word) ? BEFORE.singalong * p : 0) + m.width / 2, cy = end.bl - m.actualBoundingBoxAscent - r - 0.04 * p, g = x.createRadialGradient(cx - r * 0.28, cy - r * 0.4, 0, cx, cy, r * 1.3);
        g.addColorStop(0, o.mix(k, 40, '#FFFFFF')); g.addColorStop(0.46, k); g.addColorStop(1, o.mix(k, 82, v('--k-ink', '#15120A')));
        disc(x, cx, cy, r, g);
      },
    }),
    mappins: card('mappins', '#FF7F6E', (o, c, l, mid, p, k) => {
      const { x, v } = o, t = mid - 0.6 * p, z = (0.86 * p) / 24;
      x.fillStyle = o.mix(v('--unlit', '#87938F'), 62, o.bg); x.beginPath(); x.ellipse(l + 0.43 * p, t + 1.15 * p, 0.17 * p, 0.07 * p, 0, 0, 7); x.fill();
      x.save(); x.translate(l, t); x.scale(z, z); x.fillStyle = k; x.fill(new Path2D(PIN)); x.restore();
      o.picture(c.id || 'star', l + 0.43 * p, t + 0.43 * p, 0.56 * p, v('--k-ink', '#10181B'));
    }, {
      lead: 1.52,
      ground({ x, W, H, v }) {   // the streets, as in special7.css
        const side = Math.hypot(W, H), big = Math.max(W, H);
        for (const [deg, step, wide, c] of [[17, 0.043, 2, '--street'], [-73, 0.061, 2, '--street'], [17, 0.21, 7, '--street'], [-73, 0.17, 5, '--street']]) {
          x.save(); x.translate(W / 2, H / 2); x.rotate((deg * Math.PI) / 180); x.fillStyle = v(c, '#182126');
          for (let at = -side / 2; at < side / 2; at += step * big) x.fillRect(at, -side / 2, wide, side);
          x.restore();
        }
      },
    }),
    stories: card('stories', '#FF7DAA', (o, c, l, mid, p) => {
      const { x, v } = o, cx = l + 0.56 * p, g = x.createConicGradient(1.92, cx, mid), [a, b, d] = [v('--k0', '#FF7DAA'), v('--k1', '#FFB65E'), v('--k2', '#A992FF')];
      [[0, a], [0.36, b], [0.58, a], [0.82, d], [1, a]].forEach(([at, k]) => g.addColorStop(at, k));
      x.strokeStyle = g; x.lineWidth = 0.07 * p; x.beginPath(); x.arc(cx, mid, 0.525 * p, 0, 7); x.stroke();
      disc(x, cx, mid, 0.43 * p, v('--face', '#241F2E'));
      if (c.id) { o.picture(c.id, cx, mid, 0.58 * p, o.cur); return; }
      x.save(); x.fillStyle = o.cur; x.translate(cx, mid + o.cap * 0.26); x.scale(0.52, 0.52); x.textAlign = 'center'; x.fillText(initial(c.word), 0, 0); x.restore();
    }, {
      lead: 1.36, room: [0, 0.7, 0],
      after(o) {   // a bar for each line, all seen
        const { x, W, area, p, rows } = o, n = Math.max(1, o.spec.lines.length), gap = 14, w = (area.w - gap * (n - 1)) / n, h = 8, y = rows[0].top - 0.62 * p;
        x.fillStyle = o.cur;
        for (let i = 0; i < n; i++) { o.roundRect(x, (W - area.w) / 2 + i * (w + gap), y, w, h, h / 2); x.fill(); }
      },
    }),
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
  for (const [kind, make] of [['singles', single], ['mappins', mapPin], ['stories', story]]) art(kind, (c, w) => { const g = el('span', 's5-g'); w.before(g); g.append(make('cloud'), w); });
  art('singalong', (c, w) => { const g = el('span', 's5-g'), p = el('span', 'sa-p'); p.append(icon('cloud', 'sa-ico')); w.before(g); g.append(p, w); w.append(el('i', 'sa-hop')); });
  art('envelopes', (c, w) => { const g = el('span', 's5-g'); w.before(g); g.append(envelope('cloud'), w); w.classList.add('s7-star'); w.append(el('i', 'ev-u')); });
  art('lanterns', (c, w) => { w.classList.add('s7-star'); const b = el('span', 'ln-row'); for (let i = 0; i < 5; i++) { const l = lantern(i === 3 ? 'cloud' : i === 1 ? 'star' : null); if (i % 2 === 0) l.classList.add('off'); b.append(l); } c.before(b); c.append(el('span')); });
  document.querySelectorAll('[data-pick-style="stories"] .tile-art').forEach((t) => { const b = el('span', 'sy-bars'); for (let i = 0; i < 3; i++) { const s = el('i', 'sy-b'); s.append(el('i', 'sy-fill')); b.append(s); } t.append(b); });
  invalidate();   // in case a line was drawn before this file arrived
})();

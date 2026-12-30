/* Lyrical: six more Special styles (30 Dec 2026, Miguel: "design", after five had gone: as many as were taken out, plus one).

   The same idea as Rebus and Sleeve: one clean sentence on a dark, quiet ground, with small pictures of its words among them
   that do something as they are sung.

   - Singles (Sleeve): a word's picture is on a small record sleeve. The record slides out of it and turns.
   - Sing-along (Rebus): the ball of old sing-along films hops from word to word, and the pictures jump as it lands.
   - Map pins (Rebus): a street map at night. A pin with the picture drops in front of its word.
   - Stories (Late texts): pictures in story rings that light up, and the story's bars filling at the top of the screen.
   - Envelopes (Late texts): a small envelope opens and the picture comes up out of it on a card.
   - Lanterns (Afterglow): paper lanterns hang among the words, light up and sway.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special6.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special7.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, LATIN, lineFont, turn, boxIn, split, icon, hash } = window.spKit;
  const { pictures, longest, seedOf, cardPlan, eachWord, sentence, clamped, hide } = window.spKit.fifth;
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

  /* ---------- Envelopes ---------- */
  const FLAP = 'M2 1.500H98L55 41Q50 45.500 45 41Z';
  function envelope(id) {
    const part = (cls, box, d) => { const p = el('span', cls), s = svgEl('svg', { viewBox: box, focusable: 'false', preserveAspectRatio: 'none' }); s.append(svgEl('path', { d })); p.append(s); return p; };
    const o = el('span', 'ev-o'), up = part('ev-up', '0 0 100 46', FLAP), slot = el('span', 'ev-slot'), card = el('span', 'ev-c'), front = el('span', 'ev-f'), shut = part('ev-shut', '0 0 100 46', FLAP);
    card.append(icon(id, 'ev-ico'));
    slot.append(card);
    o.append(up, el('i', 'ev-b'), slot, front, shut);
    return Object.assign(o, { up, card, shut });
  }
  function buildEnvelopes(view) {
    const { toks, text: line, fx } = among(view, 'envelopes', { size: [0.17, 0.14] }, 'heart', envelope);
    if (!line || !fx) return;
    light(toks, fx);
    toks.forEach((t) => {
      if (!t.obj) return;
      const { up, card, shut } = t.obj, T = fits(fx, t.at, 560), a = t.at, m = a + T * 0.2, b = a + T * 0.4;
      lit(t.obj, t, fx);
      // The flap folds up over the top edge: its front goes, then its back comes.
      timeline.add(shut, [{ transform: 'none' }, { transform: 'scaleY(0)' }], { delay: a, duration: Math.max(1, m - a), easing: 'ease-in' }, fx.start);
      timeline.add(up, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { delay: m, duration: Math.max(1, b - m), easing: 'ease-out' }, fx.start);
      timeline.add(card, [{ transform: 'translateY(0.56em)' }, { transform: 'translateY(-0.05em)', offset: 0.72 }, { transform: 'none' }], { delay: m, duration: Math.max(1, a + T - m), easing: 'cubic-bezier(0.25, 0.7, 0.35, 1)' }, fx.start);
    });
  }

  /* ---------- Lanterns ---------- */
  function lantern(id) {
    const o = el('span', 'ln-o'), halo = el('i', 'ln-h'), swing = el('span', 'ln-s'), body = el('span', 'ln-b'), on = el('i', 'ln-on');
    body.append(on, icon(id, 'ln-ico'));
    swing.append(body);
    o.append(halo, swing);
    return Object.assign(o, { halo, swing, on });
  }
  function buildLanterns(view) {
    const { toks, text: line, fx } = among(view, 'lanterns', { size: [0.18, 0.145] }, 'fire', lantern);
    if (!line || !fx) return;
    light(toks, fx);
    toks.forEach((t, i) => {
      if (!t.obj) return;
      const { halo, swing, on } = t.obj, way = hash(i, seedOf(line)) > 0.5 ? 1 : -1, T = Math.min(clamped(t, 340), fits(fx, t.at, 340));
      // As a flame takes: a flicker, then steady.
      timeline.add(on, [{ opacity: 0 }, { opacity: 0.75, offset: 0.25 }, { opacity: 0.4, offset: 0.45 }, { opacity: 1 }], { delay: t.at, duration: T }, fx.start);
      timeline.add(halo, [{ opacity: 0 }, { opacity: 1 }], { delay: t.at, duration: fits(fx, t.at, 620), easing: 'ease-out' }, fx.start);
      const D = fits(fx, t.at, 1900), deg = (v) => ({ transform: `rotate(${(way * v).toFixed(2)}deg)`, easing: 'ease-in-out' });
      timeline.add(swing, [{ transform: 'none', easing: 'ease-out' }, { ...deg(9), offset: 0.12 }, { ...deg(-6.5), offset: 0.33 }, { ...deg(4), offset: 0.54 }, { ...deg(-2), offset: 0.75 }, { transform: 'none' }], { delay: t.at, duration: D }, fx.start);
    });
  }

  /* ---------- Lyric cards (drawn by share.js, see special5.js) ----------
     A clip (clip.js) also draws the card without any lines, to know what to write in: prep must take an empty list. */
  const disc = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const hue = (o, i, d) => o.v('--k' + (i % 3), d);
  const BEFORE = { singles: 1.74, singalong: 1.04, mappins: 1.06, stories: 1.32, envelopes: 1.28, lanterns: 1.16 };   // em before a word with something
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
    envelopes: card('envelopes', '#F1CF96', (o, c, l, mid, p, k) => {
      const { x, v } = o, ink = v('--k-ink', '#2A1E18'), t = mid - 0.36 * p, w = 1.08 * p, h = 0.74 * p, inside = o.mix(k, 58, ink), poly = (...pts) => { x.beginPath(); pts.forEach(([a, b]) => x.lineTo(l + a * w, t + b * h)); x.closePath(); x.fill(); };
      x.fillStyle = inside; o.roundRect(x, l, t, w, h, 0.05 * p); x.fill(); poly([0.02, 0.02], [0.5, -0.6], [0.98, 0.02]);
      x.save(); x.beginPath(); x.rect(l, t - p, w, p + h * 0.97); x.clip(); x.fillStyle = v('--card', '#FFFCF5'); o.roundRect(x, l + 0.12 * p, t - 0.52 * p, 0.84 * p, 1.02 * p, 0.05 * p); x.fill(); x.restore();
      o.picture(c.id || 'heart', l + w / 2, t - 0.15 * p, 0.62 * p, ink);
      const g = x.createLinearGradient(l, t + h, l + w * 0.7, t); g.addColorStop(0, o.mix(k, 88, ink)); g.addColorStop(0.7, k); x.fillStyle = g;
      poly([0, 0], [0.46, 0.58], [0.54, 0.58], [1, 0], [1, 1], [0, 1]);
    }, { lead: 1.72, room: [0, 0.2, 0], maxEm: 0.12 }),
    lanterns: card('lanterns', '#FF8D62', (o, c, l, mid, p, k) => {
      const { x, v } = o, ink = v('--k-ink', '#2B0F0C'), trim = v('--trim', '#C9A56A'), cx = l + 0.48 * p, w = 0.48 * p, h = 0.45 * p, bar = (y, wide, tall) => { x.fillStyle = trim; x.fillRect(cx - (wide * p) / 2, y, wide * p, tall * p); };
      const halo = x.createRadialGradient(cx, mid, 0, cx, mid, 1.6 * p); halo.addColorStop(0, o.mix(k, 30, 'transparent')); halo.addColorStop(0.52, o.mix(k, 10, 'transparent')); halo.addColorStop(1, o.mix(k, 0.4, 'transparent'));
      disc(x, cx, mid, 1.6 * p, halo);
      bar(mid - h - 0.19 * p, 0.04, 0.2); for (const d of [-0.05, -0.015, 0.02]) { x.fillStyle = trim; x.fillRect(cx + d * p, mid + h, 0.03 * p, 0.18 * p); }
      x.save(); x.beginPath(); x.ellipse(cx, mid, w, h, 0, 0, 7); x.clip();
      const g = x.createRadialGradient(cx, mid + 0.05 * p, 0, cx, mid + 0.05 * p, 0.58 * p); g.addColorStop(0, o.mix(k, 52, '#FFF6DC')); g.addColorStop(0.78, k); g.addColorStop(1, o.mix(k, 82, ink)); x.fillStyle = g; x.fillRect(cx - w, mid - h, 2 * w, 2 * h);
      x.fillStyle = o.mix(ink, 22, 'transparent'); for (let y = mid - h + 0.105 * p; y < mid + h; y += 0.125 * p) x.fillRect(cx - w, y, 2 * w, 0.02 * p);
      bar(mid - h, 0.46, 0.08); bar(mid + h - 0.08 * p, 0.46, 0.08); x.restore();
      o.picture(c.id || 'fire', cx, mid, 0.56 * p, ink);
    }, { lead: 1.62 }),
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };

  Object.assign(LAYOUTS, { singles: buildSingles, singalong: buildSingAlong, mappins: buildMapPins, stories: buildStories, envelopes: buildEnvelopes, lanterns: buildLanterns });
  // The panel's tiles are made before this file runs: the pictures in them. c: the sample's words; w: the one a picture goes with.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c, c.lastElementChild); });
  for (const [kind, make] of [['singles', single], ['mappins', mapPin], ['stories', story], ['envelopes', envelope], ['lanterns', lantern]]) art(kind, (c, w) => { const g = el('span', 's5-g'); w.before(g); g.append(make('cloud'), w); });
  art('singalong', (c, w) => { const g = el('span', 's5-g'), p = el('span', 'sa-p'); p.append(icon('cloud', 'sa-ico')); w.before(g); g.append(p, w); w.append(el('i', 'sa-hop')); });
  document.querySelectorAll('[data-pick-style="stories"] .tile-art').forEach((t) => { const b = el('span', 'sy-bars'); for (let i = 0; i < 3; i++) { const s = el('i', 'sy-b'); s.append(el('i', 'sy-fill')); b.append(s); } t.append(b); });
  invalidate();   // in case a line was drawn before this file arrived
})();

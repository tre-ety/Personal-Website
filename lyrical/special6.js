/* Lyrical: six more Special styles (25 Dec 2026, Miguel, after he took the ones in special5.js: "create ten more").
   Four of those ten (Face up, Loupe, Doodles, Tickets) went on 30 Dec 2026, for being Rebus over again.

   The same idea as those: one clean sentence on a dark ground, with things among its words that do something as they are sung.

   - Peek (Rebus): small pictures look out from behind their words. A line without one has a pair of eyes.
   - Reactions (Late texts): a word's picture flies down into a reaction under the line, counted over the song so far.
   - Island (Late texts, Afterglow): the line a phrase at a time in a pill that springs to the width of each.
   - Keycaps (Source): every word is a key of a lit keyboard, and goes down.
   - Cells (Source): a spreadsheet. The selection goes from cell to cell; words with a picture fill theirs.
   - Red string (Rebus): photos pinned up in the line, and a string that runs from pin to pin and arrives with each word.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special5.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special6.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, EASE, begin, room, lineFont, turn, boxIn, split, pictureFor, icon, hash } = window.spKit;
  const { pictures, weak, longest, seedOf, cardPlan, cardWords, eachWord, sentence, follows, keep, clamped, hide } = window.spKit.fifth;
  const px = (v) => v.toFixed(1) + 'px';
  const svg = (box, ...ds) => { const s = svgEl('svg', { viewBox: box, focusable: 'false' }); ds.forEach((d) => s.append(svgEl('path', { d }))); return s; };
  const light = (toks, fx, not = () => false) => toks.forEach((t) => { if (!not(t)) turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); });
  // How long something may take that starts at `at` and would like `ms`.
  const fits = (fx, at, ms) => Math.max(1, Math.min(ms, fx.dur - at));
  const pen = document.createElement('canvas').getContext('2d');
  /* Where a word's letters end at the top, in em up from the foot of its inline box. Measured every time: remembered, it could
     be the stand-in font's, from before the real one arrived. */
  function crown(text, f) {
    pen.font = `${f.weight} 200px ${f.family}`;
    const m = pen.measureText(f.upper ? text.toUpperCase() : text);
    return (m.fontBoundingBoxDescent + m.actualBoundingBoxAscent) / 200;
  }
  /* ---------- Peek ---------- */
  function buildPeek(view) {
    let whole = null, f = null, k = 0;
    const { toks, text: line, fx } = sentence(view, 'peek', {
      size: [0.18, 0.15],
      prepare: ({ cur, toks: all, text }) => { f = lineFont(cur); k = seedOf(text); if (text && !pictures(all, text)) whole = longest(all); },
      word: (t) => {
        if (!t.pic && t !== whole) return null;
        const w = el('span', 's5-w'), say = el('span', 'pk-w'), hole = hide(el('span', 'pk-h')), who = el('span', 'pk-i');
        if (t.pic) who.append(icon(t.pic.id, 'pk-ico'));
        else { who.classList.add('eyes'); const look = el('span', 'pk-look'); who.append(el('i'), el('i'), look); look.append(el('b'), el('b')); t.look = look; }
        hole.style.setProperty('--k', `var(--k${k++ % 3})`);
        hole.style.bottom = crown(t.text, f).toFixed(3) + 'em';   // its floor is the top of the letters
        hole.append(who);
        say.append(hole, t.text);
        w.append(say);
        t.who = who;
        return w;
      },
    });
    if (!line || !fx) return;
    light(toks, fx);
    toks.forEach((t, i) => {
      if (!t.who) return;
      const at = t.at, T = fits(fx, at, 1150), up = Math.min(T * 0.34, 340), way = hash(i, 3) > 0.5 ? 1 : -1, f2 = (k2) => at + up + (T - up) * k2;
      track(t.who, [
        { at, transform: 'translateY(104%)', easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }, { at: at + up * 0.72, transform: 'translateY(-9%)', easing: 'ease-in-out' }, { at: at + up, transform: 'none', easing: 'ease-in-out' },
        ...(t.pic ? [{ at: f2(0.25), transform: `rotate(${way * 9}deg)`, easing: 'ease-in-out' }, { at: f2(0.66), transform: `rotate(${-way * 7}deg)`, easing: 'ease-in-out' }] : [{ at: f2(0.7), transform: 'none', easing: 'ease-in' }, { at: f2(0.82), transform: 'translateY(8%) scaleY(0.82)', easing: 'ease-out' }]),
        { at: at + T, transform: 'none' }], fx.start);
      if (t.look) track(t.look, [{ at: at + up, transform: 'none', easing: 'ease-in-out' }, { at: f2(0.16), transform: `translateX(${way * 0.1}em)` }, { at: f2(0.36), transform: `translateX(${way * 0.1}em)`, easing: 'ease-in-out' }, { at: f2(0.52), transform: `translateX(${-way * 0.1}em)` }, { at: f2(0.72), transform: `translateX(${-way * 0.1}em)`, easing: 'ease-in-out' }, { at: at + T, transform: 'none' }], fx.start);
    });
  }

  /* ---------- Reactions ---------- */
  const FEEL = ['heart', 'fire', 'star', 'music-notes', 'hands-praying', 'smiley', 'lightning', 'crown'];
  /* How often the song has had this picture up to this word, or, for a line without one, how often it has been sung. */
  function soFar(view, t, id) {
    let n = 0;
    for (let i = 0; i <= view.idx; i++) {
      const words = view.lines[i].text;
      if (!id) { if (words === view.lines[view.idx].text) n++; continue; }
      for (const w of words.split(/\s+/)) if (pictureFor(w, true)?.id === id) n++;
    }
    return Math.max(1, n);
  }
  function buildReactions(view) {
    let whole = null, seed = 0;
    const size = clampN(Math.min(screenH() * 0.052, screenW() * 0.075), 24, 56), foot = size * 2.7;
    const b = sentence(view, 'reactions', {
      foot, size: [0.2, 0.16],
      prepare: ({ toks: all, text }) => { seed = seedOf(text); if (text && !pictures(all, text, 4)) whole = longest(all); },
    }), { cur, toks, text: line, fx, g } = b;
    if (!line) return;
    const seen = new Set(), list = toks.filter((t) => { const id = t.pic ? t.pic.id : t === whole ? FEEL[seed % FEEL.length] : null; if (!id || seen.has(id)) return false; seen.add(id); t.id = id; return true; });
    const row = hide(el('div', 'rx-row'));
    row.style.fontSize = px(size);
    list.forEach((t, i) => {
      const n = soFar(view, t, t.pic && t.id), p = el('span', 'rx-p'), slot = el('span', 'rx-slot'), num = el('span', 'rx-n'), now = el('b');
      p.style.setProperty('--k', `var(--k${(seed + i) % 3})`);
      slot.append(icon(t.id, 'rx-ico'));
      now.dataset.t = n;
      num.append(now);
      if (n > 1) { t.was = el('b'); t.was.dataset.t = n - 1; num.append(t.was); }
      p.append(slot, num);
      row.append(p);
      Object.assign(t, { pill: p, slot, now });
    });
    row.style.top = px(Math.min(g.mid - foot / 2 + cur.offsetHeight / 2 + size * 0.72, g.bottom - size * 1.7));
    if (rtlOf(cur)) row.dir = 'rtl';
    stage.append(row);
    const wide = list.reduce((s, t) => s + t.pill.offsetWidth, 0) + size * 0.5 * (list.length - 1);
    if (wide > g.bw) row.style.fontSize = px((size * g.bw) / wide);   // four of them on a phone
    if (!fx) return;
    light(toks, fx);
    const S = stage.getBoundingClientRect();
    list.forEach((t, i) => {
      const from = boxIn(t.el, S), to = boxIn(t.slot, S), w = to.w, x0 = (from.l + from.r) / 2 - w / 2, y0 = from.t - w * 0.1, up = Math.max(12, w * 0.9);
      const at = t.at, T = fits(fx, at, 520), land = at + T * 0.86, fly = hide(el('span', 'rx-fly')), in_ = el('span', 'rx-in');
      Object.assign(fly.style, { left: px(to.l), top: px(to.t), width: px(w), height: px(w) });
      fly.style.setProperty('--k', `var(--k${(seed + i) % 3})`);
      in_.append(icon(t.id, 'rx-ico'));
      fly.append(in_);
      stage.append(fly);
      // Out of the word, up a little and down into its place: sideways evenly, downwards as a thing falls.
      timeline.add(fly, [{ transform: `translateX(${px(x0 - to.l)})` }, { transform: 'none' }], { delay: at, duration: land - at, easing: 'cubic-bezier(0.3, 0.2, 0.7, 1)' }, fx.start);
      const y = y0 - to.t;
      track(in_, [{ at, opacity: 0, transform: `translateY(${px(y)}) scale(0.5)`, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' }, { at: at + (land - at) * 0.3, opacity: 1, transform: `translateY(${px(y - up)}) scale(1.5)`, easing: 'cubic-bezier(0.6, 0, 0.9, 0.6)' }, { at: land, opacity: 1, transform: 'none' }], fx.start);
      timeline.add(t.slot, [{ opacity: t.was ? 0.45 : 0 }, { opacity: t.was ? 0.45 : 0 }], { delay: at, duration: 1, fill: 'backwards' }, fx.start);
      const pop = [{ transform: 'none' }, { transform: 'scale(1.16)', offset: 0.4 }, { transform: 'none' }], o = { delay: land, duration: fits(fx, land, 260), easing: 'ease-out' };
      if (t.was) {
        timeline.add(t.pill, pop, o, fx.start);
        timeline.add(t.now, [{ opacity: 0 }, { opacity: 1 }], { delay: land, duration: 1 }, fx.start);
        timeline.add(t.was, [{ opacity: 1 }, { opacity: 0 }], { delay: land, duration: 1 }, fx.start);
      } else track(t.pill, [{ at: at + (land - at) * 0.45, opacity: 0, transform: 'scale(0.6)', easing: 'ease-out' }, { at: land, opacity: 1, transform: 'none', easing: 'ease-out' }, { at: land + o.duration * 0.4, opacity: 1, transform: 'scale(1.16)' }, { at: land + o.duration, opacity: 1, transform: 'none' }], fx.start);
    });
  }
  const rtlOf = (node) => node.dir === 'rtl';

  /* ---------- Island ---------- */
  function buildIsland(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'island'), g = room(0.9, 0.84), tall = isPortrait(), way = rtl ? -1 : 1;
    if (line) pictures(toks, line, 6);
    const total = toks.reduce((s, t) => s + t.wide + 1, 0), aim = tall ? 12 : 20, most = fx ? Math.max(1, Math.floor(fx.dur / 620)) : 9;   // each phrase is up long enough to be read
    const parts = split(toks, { target: Math.max(aim, total / most), max: Math.max(tall ? 18 : 30, (total / most) * 1.3), most: tall ? 5 : 7, runs: Math.min(9, most) });
    const PAD = 0.62, TALL = 1.72, GAP = 0.2, BALL = 1.36;   // in em: the pill's ends, its height, and the ball beside it
    const phrases = parts.map((p) => {
      const e = el('span', 'is-p');
      p.forEach((t, i) => { if (i && !t.glue) e.append(' '); t.el = el('span', 's5-w', t.text); e.append(t.el); });
      return { e, p, pic: p.find((t) => t.pic) || null };
    });
    cur.style.fontSize = '100px';
    cur.append(...phrases.flatMap((q, i) => (i && !q.p[0].glue ? [' ', q.e] : [q.e])));
    if (line.includes('(')) markBacking('island');
    phrases.forEach((q) => { q.w = q.e.getBoundingClientRect().width / 100; });
    const side = (q) => (q.pic ? (GAP + BALL) * 2 : 0), wide = Math.max(...phrases.map((q) => q.w + PAD * 2 + side(q)));
    const rows = fx ? 1 : phrases.length, step = TALL + 0.36;
    let z = Math.min(g.bw / wide, g.bh / (rows * step), Math.min(g.H * 0.21, g.W * 0.15) * currentScale * fontFit() * (line ? 1 : 0.6));
    cur.style.fontSize = px(z);
    const h = Math.round((z * TALL) / 2) * 2, d = Math.round((z * BALL) / 2) * 2, X = Math.round(g.W / 2), Y = Math.round(g.mid);   // whole pixels, so that the ends and the middle meet
    phrases.forEach((q) => { q.w = Math.max(h, q.e.getBoundingClientRect().width + PAD * 2 * z); });
    const pill = (w) => {   // two round ends and a middle, so that the width can change without the ends being stretched
      const b = hide(el('div', 'is-b')), l = el('i', 'is-end'), m = el('i', 'is-mid'), r = el('i', 'is-end');
      b.append(l, m, r);
      b.style.fontSize = px(z);
      const W = Math.max(...phrases.map((q) => q.w)) - h;
      Object.assign(m.style, { width: px(Math.max(1, W)), left: px(-Math.max(1, W) / 2), height: px(h), top: px(-h / 2) });
      for (const e of [l, r]) Object.assign(e.style, { width: px(h), height: px(h), left: px(-h / 2), top: px(-h / 2) });
      const pose = (v) => [`translateX(${px(-(v - h) / 2)})`, `scaleX(${((v - h) / Math.max(1, W) + 0.002).toFixed(4)})`, `translateX(${px((v - h) / 2)})`];
      [l, m, r].forEach((e, i) => { e.style.transform = pose(w)[i]; });
      return Object.assign(b, { parts: [l, m, r], pose });
    };
    const ball = (q) => {
      const s = hide(el('span', 'is-s'));
      s.append(icon(q.pic.pic.id, 'is-ico'));
      Object.assign(s.style, { width: px(d), height: px(d), left: px(X - d / 2), fontSize: px(z) });
      q.out = way * (q.w / 2 + GAP * z + d / 2);
      s.style.transform = `translateX(${px(q.out)})`;
      return s;
    };
    if (!fx) {   // still: every phrase in a pill of its own, one under the other
      phrases.forEach((q, i) => {
        const y = Math.round(g.mid + (i - (rows - 1) / 2) * step * z), b = pill(q.w);
        Object.assign(b.style, { left: px(X), top: px(y) });
        q.e.style.top = px(y);
        cur.before(b);
        if (q.pic) { const s = ball(q); s.style.top = px(y - d / 2); cur.before(s); }
      });
      return;
    }
    const b = pill(phrases[0].w), was = follows('island', view), n = phrases.length;
    Object.assign(b.style, { left: px(X), top: px(Y) });
    cur.before(b);
    phrases.forEach((q, i) => { q.from = i ? Math.max(phrases[i - 1].from + 1, q.p[0].at - Math.min(120, (q.p[0].at - phrases[i - 1].p[phrases[i - 1].p.length - 1].at) * 0.4)) : 0; q.e.style.top = px(Y); });
    const frames = [[], [], []], SPRING = 'cubic-bezier(0.3, 1.45, 0.45, 1)', add = (at, w, easing) => b.pose(w).forEach((transform, j) => frames[j].push({ at, transform, ...(easing ? { easing } : {}) }));
    phrases.forEach((q, i) => {
      const T = fits(fx, q.from, Math.min(360, (i + 1 < n ? phrases[i + 1].from : fx.dur) - q.from));
      add(q.from, i ? phrases[i - 1].w : was ? Math.min(was.w, g.bw) : h, SPRING);
      add(q.from + T, q.w);
      q.end = i + 1 < n ? phrases[i + 1].from : null;
      const f = [{ at: q.from, opacity: 0, transform: 'translate(-50%, -50%) scale(0.9)', easing: 'ease-out' }, { at: q.from + T * 0.5, opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }];
      if (q.end !== null) { const out = Math.max(q.from + T * 0.5 + 1, q.end - 60); f.push({ at: out, opacity: 1, transform: 'translate(-50%, -50%) scale(1)', easing: 'ease-in' }, { at: Math.max(out + 1, q.end), opacity: 0, transform: 'translate(-50%, -50%) scale(0.96)' }); }
      track(q.e, f, fx.start);
      if (!q.pic) return;
      // The picture's ball comes out from behind the pill with its word, and goes back in before the next phrase.
      const s = ball(q), t = q.pic, near = way * (q.w / 2 - d / 2 - z * 0.1), pose = (x, k) => `translateX(${px(x)}) scale(${k})`, t0 = Math.max(t.at, q.from + 1), up = fits(fx, t0, 420);
      s.style.top = px(Y - d / 2);
      const o = [{ at: t0, opacity: 0, transform: pose(near, 0.7) }, { at: t0 + 1, opacity: 1, transform: pose(near, 0.7), easing: SPRING }, { at: t0 + up, opacity: 1, transform: pose(q.out, 1) }];
      if (q.end !== null) { const back = Math.max(t0 + 2, q.end - 130); if (back < t0 + up) o[2].at = back; o.push({ at: back, opacity: 1, transform: pose(q.out, 1), easing: 'ease-in' }, { at: Math.max(back + 1, q.end), opacity: 0, transform: pose(near, 0.7) }); }
      track(s, o, fx.start);
      cur.before(s);
      b.before(s);
    });
    b.parts.forEach((e, j) => track(e, frames[j], fx.start));
    keep('island', view, { w: phrases[n - 1].w });
    light(toks, fx);
  }

  /* ---------- Keycaps ---------- */
  function buildKeycaps(view) {
    let k = 0;
    const { toks, text: line, fx } = sentence(view, 'keycaps', {
      size: [0.15, 0.115],
      prepare: ({ toks: all, text }) => { k = seedOf(text); pictures(all, text); },
      word: (t) => {
        const w = el('span', 's5-w kc-w'), glow = hide(el('i', 'kc-glow')), cap = el('span', 'kc-cap'), say = el('span', 'kc-t', t.text);
        if (t.pic) {
          w.classList.add('pic');
          w.style.setProperty('--k', `var(--k${k++ % 3})`);
          t.on = hide(el('i', 'kc-on'));
          cap.append(t.on, icon(t.pic.id, 'kc-ico'));
        }
        cap.append(say);
        w.append(glow, cap);
        Object.assign(t, { glow, cap, say });
        return w;
      },
    });
    if (!line || !fx) return;
    toks.forEach((t) => {
      const T = clamped(t, 240), at = t.at;
      turn(t.cap, 'var(--unlit)', t.pic ? 'var(--k-ink)' : 'var(--cur)', at, fx.start);
      if (t.on) timeline.add(t.on, [{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: 1 }, fx.start);
      timeline.add(t.glow, [{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: Math.min(T, 90) }, fx.start);
      track(t.cap, [{ at, transform: 'none', easing: 'ease-out' }, { at: at + T * 0.3, transform: 'translateY(0.09em)' }, { at: at + T * 0.55, transform: 'translateY(0.09em)', easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' }, { at: at + T, transform: 'none' }], fx.start);
    });
  }

  /* ---------- Cells ---------- */
  const COL = (i) => String.fromCharCode(65 + (i % 26));
  function buildCells(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'cells'), g = room(0.86, 0.84), tall = isPortrait(), n = toks.length, seed = seedOf(line);
    if (line) pictures(toks, line);
    toks.forEach((t, i) => {
      if (i) cur.append(t.glue ? '\u200B' : ' ');
      t.cell = el('span', 'cl-c');
      if (t.pic) t.cell.append(icon(t.pic.id, 'cl-ico'));
      t.el = el('span', 's5-w', t.text);
      t.cell.append(t.el);
      cur.append(t.cell);
    });
    cur.style.fontSize = '100px';
    if (line.includes('(')) markBacking('cells');
    const PAD = 0.74, ROW = 1.56, hd = clampN(Math.min(g.H * 0.05, g.W * 0.07), 24, 60), ws = toks.map((t) => t.cell.getBoundingClientRect().width / 100 + PAD);
    let best = null;   // as many columns as give the largest letters; a column is as wide as its widest word
    for (let c = 1; c <= Math.min(n, tall ? 4 : 7); c++) {
      const r = Math.ceil(n / c), cols = Array.from({ length: c }, (_, j) => Math.max(1.5, ...ws.filter((_, i) => i % c === j)));
      const z = Math.min((g.bw - hd * 2.4) / cols.reduce((s, w) => s + w, 0), (g.bh - hd) / (r * ROW), Math.min(g.H * 0.15, g.W * 0.13) * currentScale * fontFit() * (line ? 1 : 0.6));
      if (!best || z > best.z * 1.02) best = { c, r, z, cols };
    }
    let { c, r, z, cols } = best;
    cur.style.fontSize = px(z);
    const real = toks.map((t) => t.cell.getBoundingClientRect().width + PAD * z);   // fonts drawn wider when small
    cols = cols.map((w, j) => Math.max(w * z, ...real.filter((_, i) => i % c === j)));
    const total = cols.reduce((s, w) => s + w, 0), h = Math.round(z * ROW), y0 = Math.round(g.mid - (h * r) / 2 + hd / 2), x0 = (g.W - total) / 2 + hd * 0.9;
    const gut = hd * 1.8, before = x0 - gut > 30 ? Math.max(1, Math.round((x0 - gut) / Math.max(total / c, 60))) : 0, wb = before ? (x0 - gut) / before : 0, edges = [];
    for (let i = 0; i < before; i++) edges.push(gut + i * wb);
    let x = x0;
    const first = edges.length;
    for (const w of cols) { edges.push(x); x += w; }
    const mean = total / c;
    while (x < g.W) { edges.push(x); x += mean; }
    edges.push(x);
    const sheet = hide(el('div', 'cl-sheet')), at = (l, w) => (rtl ? g.W - l - w : l), put = (cls, l, t, w, hh) => { const e = el('i', cls); Object.assign(e.style, { left: px(at(l, w)), top: px(t), width: px(w), height: px(hh) }); sheet.append(e); return e; };
    const gx = before ? 0 : x0 - gut, top = y0 - hd;
    sheet.style.setProperty('--hd', px(hd));
    put('cl-head', gx, top, g.W - gx, hd);
    put('cl-head', gx, top, gut, g.H - top);
    const letters = [], numbers = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const w = Math.min(edges[i + 1], g.W) - edges[i];
      put('cl-v', edges[i], top, 1, g.H - top);
      if (edges[i + 1] <= g.W + 1) { const e = put('cl-n', edges[i], top, w, hd); e.dataset.t = COL(i); letters.push(e); }
    }
    for (let i = 0; y0 + i * h < g.H; i++) {
      put('cl-h', gx, y0 + i * h, g.W - gx, 1);
      if (y0 + (i + 0.8) * h < g.H) { const e = put('cl-n', gx, y0 + i * h, gut, h); e.dataset.t = i + 1; numbers.push(e); }
    }
    let k = seed;
    toks.forEach((t, i) => {
      const j = i % c, row = Math.floor(i / c), l = edges[first + j], y = y0 + row * h, w = cols[j];
      Object.assign(t.cell.style, { [rtl ? 'right' : 'left']: px(l), top: px(y), width: px(w), height: px(h), lineHeight: px(h) });
      Object.assign(t, { col: letters[first + j], num: numbers[row] });
      if (t.pic) { t.fill = put('cl-fill', l + 1, y + 1, w - 1, h - 1); t.fill.style.setProperty('--k', `var(--k${k++ % 3})`); t.cell.classList.add('pic'); }
      t.sel = line ? put('cl-sel', l, y, w + 1, h + 1) : null;
      if (t.sel) t.sel.style.fontSize = px(z);
    });
    cur.before(sheet);
    if (!line) return;
    if (!fx) {   // still: one cell selected, the last one
      toks.forEach((t, i) => { if (i + 1 < n) t.sel.remove(); });
      toks[n - 1].col?.classList.add('on'); toks[n - 1].num?.classList.add('on');
      return;
    }
    const heads = new Map();
    toks.forEach((t, i) => {
      const end = i + 1 < n ? Math.max(t.at + 1, toks[i + 1].at) : null, frames = [{ at: t.at, opacity: 0 }, { at: t.at + 1, opacity: 1 }];
      if (end !== null) frames.push({ at: end, opacity: 1 }, { at: end + 1, opacity: 0 });
      track(t.sel, frames, fx.start);
      turn(t.cell, 'var(--unlit)', t.pic ? 'var(--k-ink)' : 'var(--cur)', t.at, fx.start);
      if (t.fill) timeline.add(t.fill, [{ opacity: 0, transform: 'scaleX(0.4)' }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: clamped(t, 180), easing: EASE }, fx.start);
      for (const e of [t.col, t.num]) if (e) { if (!heads.has(e)) heads.set(e, []); heads.get(e).push([t.at, end]); }
    });
    heads.forEach((spans, e) => {   // the letter over the column and the number of the row light with the selection
      const lit = el('i', 'cl-lit'), f = [];
      lit.dataset.t = e.dataset.t;
      e.append(lit);
      let open = null;
      const flat = [];
      for (const [a, b2] of spans) { if (open && open[1] === a) open[1] = b2; else { open = [a, b2]; flat.push(open); } }
      for (const [a, b2] of flat) { f.push({ at: a, opacity: 0 }, { at: a + 1, opacity: 1 }); if (b2 !== null) f.push({ at: b2, opacity: 1 }, { at: b2 + 1, opacity: 0 }); }
      track(lit, f, fx.start);
    });
  }

  /* ---------- Red string ---------- */
  function buildRedString(view) {
    const pinned = new Set();
    let f = null, seed = 0;
    const pin = () => hide(el('i', 'rs-pin'));
    const { cur, toks, text: line, fx, g, em } = sentence(view, 'redstring', {
      size: [0.18, 0.145],
      prepare: ({ cur: c, toks: all, text }) => {   // the pictures are photos; a line with fewer than three pins some of its strong words too
        if (!text) return;
        f = lineFont(c); seed = seedOf(text);
        pictures(all, text, 4);
        const strong = all.map((t, i) => [t, i]).filter(([t, i]) => !t.pic && !t.back && !weak(t) && ![-1, 1].some((d) => all[i + d]?.pic)), need = 3 - all.filter((t) => t.pic).length;
        for (let k = 0; k < Math.min(need, strong.length); k++) pinned.add(strong[Math.round((k * (strong.length - 1)) / Math.max(1, Math.min(need, strong.length) - 1))][0]);
        if (!pinned.size && !all.some((t) => t.pic)) pinned.add(longest(all));
      },
      dress: (t, i) => {
        if (!t.pic) return null;
        const p = el('span', 'rs-ph'), in_ = el('span', 'rs-in'), n = pin();
        in_.append(icon(t.pic.id, 'rs-ico'));
        in_.style.setProperty('--k', `var(--k${(seed + i) % 3})`);
        p.style.setProperty('--tilt', (hash(seed, i) > 0.5 ? 1 : -1) * (2.5 + hash(i, seed) * 3) + 'deg');
        p.append(in_, n);
        return Object.assign(p, { in_, n });
      },
      word: (t) => {
        if (!pinned.has(t)) return null;
        const w = el('span', 's5-w'), say = el('span', 'pk-w'), n = pin();
        n.style.bottom = (crown(t.text, f) + 0.02).toFixed(3) + 'em';
        say.append(n, t.text);
        w.append(say);
        t.n1 = n;
        return w;
      },
    });
    if (!line) return;
    const S = stage.getBoundingClientRect(), web = hide(el('div', 'rs-web')), th = Math.max(2, em * 0.045), rtl = rtlOf(cur);
    const pins = toks.filter((t) => t.obj || t.n1).map((t) => { const b = boxIn(t.obj ? t.obj.n : t.n1, S); return { t, x: (b.l + b.r) / 2, y: (b.t + b.b) / 2, el: t.obj ? t.obj.n : t.n1 }; });
    const A = rtl ? g.W + 8 : -8, B = rtl ? -8 : g.W + 8, drop = (v) => clampN(v, g.top, g.bottom);
    const pts = [{ x: A, y: drop(pins[0].y + g.H * (hash(seed, 1) - 0.6) * 0.24) }, ...pins, { x: B, y: drop(pins[pins.length - 1].y + g.H * (hash(seed, 2) - 0.35) * 0.24) }];
    const segs = pts.slice(1).map((p, i) => {   // straight from pin to pin; the outer one is turned, the inner one grows
      const a = pts[i], dx = p.x - a.x, dy = p.y - a.y, s = el('i', 'rs-s'), in_ = el('i');
      Object.assign(s.style, { left: px(a.x), top: px(a.y - th / 2), width: px(Math.hypot(dx, dy)), height: px(th), transform: `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)` });
      s.append(in_);
      web.append(s);
      return in_;
    });
    cur.before(web);
    if (!fx) return;
    light(toks, fx);
    segs.forEach((s, i) => {
      const from = i ? pins[i - 1].t.at : 0, to = i < pins.length ? pins[i].t.at : fx.dur, late = to - from;
      const at = i < pins.length ? to - Math.min(late * 0.8, 620) : from + Math.min(120, late * 0.2), T = i < pins.length ? to - at : fits(fx, at, 700);
      if (T < 20) { timeline.add(s, [{ opacity: 0 }, { opacity: 1 }], { delay: to, duration: 1 }, fx.start); return; }
      timeline.add(s, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: at, duration: T, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)' }, fx.start);
    });
    pins.forEach(({ t, el: n }) => {
      const T = clamped(t, 240);
      timeline.add(n, [{ opacity: 0, transform: 'translateY(-0.4em) scale(1.7)' }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: T * 0.6, easing: 'cubic-bezier(0.5, 0, 0.7, 0.4)' }, fx.start);
      if (!t.obj) return;
      timeline.add(t.obj.in_, [{ opacity: 0.4 }, { opacity: 1 }], { delay: t.at, duration: Math.min(T, 90) }, fx.start);
      timeline.add(t.obj, [{ transform: 'none' }, { transform: 'scale(1.12) rotate(-3deg)', offset: 0.4 }, { transform: 'none' }], { delay: t.at, duration: fits(fx, t.at, 320), easing: 'ease-out' }, fx.start);
    });
  }

  /* ---------- Lyric cards (drawn by share.js, see special5.js) ----------
     A clip (clip.js) also draws the card without any lines, to know what to write in: prep must take an empty list. */
  const disc = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const hue = (o, i, d) => o.v('--k' + (i % 3), d);
  const wider = (id, whole = 0) => (x, st, w, z) => { const c = st.plan.get(w); return x.measureText(w).width + (c ? (c.id ? id : whole) * z : 0); };
  const said = (o, before = 0) => eachWord(o, (q, r) => { const c = o.st.plan.get(q.word); o.x.fillStyle = o.cur; o.x.fillText(q.word, q.l + (c?.id ? before * o.p : 0), r.bl); });
  const turned = (x, cx, cy, deg, fn) => { x.save(); x.translate(cx, cy); x.rotate((deg * Math.PI) / 180); fn(); x.restore(); };
  const cards = {
    peek: {
      scene: 'card', lead: 1.74, maxEm: 0.14, room: [0, 0.2, 0], prep: (lines) => cardPlan(lines),
      draw(o) {
        const { x, st, p, v, cur } = o;
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), cx = q.l + q.w / 2, foot = r.bl - x.measureText(q.word).actualBoundingBoxAscent;
          if (c) {
            x.save(); x.beginPath(); x.rect(cx - p, foot - p, 2 * p, p); x.clip();
            if (c.id) o.picture(c.id, cx, foot - 0.29 * p, 0.8 * p, hue(o, c.k, '#FFB454'));
            else for (const s of [-1, 1]) { x.fillStyle = cur; x.beginPath(); x.ellipse(cx + s * 0.215 * p, foot - 0.22 * p, 0.19 * p, 0.26 * p, 0, 0, 7); x.fill(); x.fillStyle = v('--k-ink', '#0C0D12'); x.beginPath(); x.ellipse(cx + (s * 0.215 + 0.05) * p, foot - 0.185 * p, 0.085 * p, 0.105 * p, 0, 0, 7); x.fill(); }
            x.restore();
          }
          x.fillStyle = cur; x.fillText(q.word, q.l, r.bl);
        });
      },
    },
    reactions: {
      scene: 'card', lead: 1.24, maxEm: 0.13, room: [0, 0, 1.36],
      prep: (lines) => {
        const n = new Map(), words = cardWords(lines.join(' '));
        [...cardPlan(lines, false).values()].forEach((c) => { if (n.size < 4) n.set(c.id, words.filter((t) => pictureFor(t.text, true)?.id === c.id).length || 1); });
        if (!n.size && lines.length) n.set(FEEL[seedOf(lines[0]) % FEEL.length], 1);
        return [...n];
      },
      draw(o) {
        const { x, st, p, v, W } = o, z0 = Math.min(0.62 * p, 64);
        o.say(o.cur);
        x.font = `650 ${z0}px "Inter", system-ui, sans-serif`; x.textBaseline = 'middle';
        const each = st.plan.map(([, n]) => z0 * 2.3 + x.measureText(n).width * 0.8), all = each.reduce((s, w) => s + w, 0) + z0 * 0.5 * (each.length - 1), s = Math.min(1, o.area.w / all), z = z0 * s, h = 1.66 * z, t = o.bottom + 0.42 * p;
        let l = (W - all * s) / 2;
        x.font = `650 ${z * 0.86}px "Inter", system-ui, sans-serif`;
        st.plan.forEach(([id, n], i) => {
          const k = hue(o, i, '#FF7F97'), w = each[i] * s, e = Math.max(3, z * 0.05);
          x.fillStyle = o.mix(k, 16, v('--pill', '#21242E')); o.roundRect(x, l + e / 2, t + e / 2, w - e, h - e, h / 2); x.fill(); x.strokeStyle = o.mix(k, 62, v('--pill', '#21242E')); x.lineWidth = e; x.stroke();
          o.picture(id, l + 0.98 * z, t + h / 2, 0.98 * z, k);
          x.fillStyle = o.cur; x.fillText(n, l + 1.7 * z, t + h / 2 + z * 0.04);
          l += w + z * 0.5;
        });
        x.textBaseline = 'alphabetic';
      },
    },
    island: {
      scene: 'card', lead: 2.06, maxEm: 0.12, room: [1.42, 0, 0], prep: (lines) => cardPlan(lines, false),
      draw(o) {
        const { x, st, p, v, rows } = o;
        rows.forEach((r) => {   // each row in a pill of its own, with its first picture beside it
          const c = r.words.map((q) => st.plan.get(q.word)).find(Boolean), mid = r.bl - o.cap / 2, h = 1.72 * p, d = 1.36 * p, w = r.w + 1.24 * p, l = r.l - 0.62 * p - (c ? 0.78 * p : 0);
          x.fillStyle = v('--pill', '#1E2129'); o.roundRect(x, l, mid - h / 2, w, h, h / 2); x.fill();
          if (c) { const cx = l + w + 0.2 * p + d / 2; disc(x, cx, mid, d / 2, v('--k0', '#FFC46B')); o.picture(c.id, cx, mid, 0.8 * p, v('--k-ink', '#14100A')); }
          x.fillStyle = o.cur; r.words.forEach((q) => x.fillText(q.word, q.l - (c ? 0.78 * p : 0), r.bl));
        });
      },
    },
    keycaps: {
      scene: 'card', lead: 1.86, maxEm: 0.115, prep: (lines) => cardPlan(lines, false), width: (x, st, w, z) => x.measureText(w).width + (st.plan.has(w) ? 1.84 : 0.84) * z,
      draw(o) {
        const { x, st, p, v, cap } = o, lip = v('--lip', '#131519'), a = v('--cap-a', '#2B2E36'), b = v('--cap-b', '#21242B');
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), k = c ? hue(o, c.k, '#FFB86B') : v('--lamp', '#67DDF5'), h = 1.58 * p, t = r.bl - cap / 2 - h / 2 - 0.02 * p, R = 0.26 * p;
          x.save(); x.shadowColor = o.mix(k, 56, 'transparent'); x.shadowBlur = 0.4 * p; x.fillStyle = o.mix(k, 78, o.bg); o.roundRect(x, q.l, t + 0.1 * p, q.w, h + 0.05 * p, R); x.fill(); x.restore();
          x.fillStyle = c ? k : lip; o.roundRect(x, q.l, t, q.w, h, R);
          const g = x.createLinearGradient(0, t, 0, t + h); if (c) { g.addColorStop(0, o.mix(k, 82, '#FFFFFF')); g.addColorStop(0.3, k); g.addColorStop(1, k); } else { g.addColorStop(0, a); g.addColorStop(1, b); }
          x.fillStyle = g; x.fill();
          if (c) o.picture(c.id, q.l + 0.84 * p, r.bl - cap / 2, 0.8 * p, v('--k-ink', '#101216'));
          x.fillStyle = c ? v('--k-ink', '#101216') : o.cur; x.fillText(q.word, q.l + (c ? 1.42 : 0.42) * p, r.bl);
        });
      },
    },
    cells: {
      scene: 'card', lead: 1.56, maxEm: 0.12, room: [0.5, 0.7, 0], prep: (lines) => cardPlan(lines, false), width: (x, st, w, z) => x.measureText(w).width + (st.plan.has(w) ? 1.5 : 0.5) * z,
      draw(o) {
        const { x, st, p, v, rows, end, B, W, bg } = o, rule = v('--rule', '#262C30'), sel = v('--sel', '#45DB94'), head = v('--head', '#181C1F'), hd = Math.min(0.62 * p, 56), gut = hd * 1.5, dim = v('--unlit', '#828B88'), lit = o.mix(sel, 26, head), e = Math.max(4, 0.055 * p), pad = 0.12 * p;
        const top = rows[0].top, H = B.rowH, last = end.words[end.words.length - 1], line = (l, t, w, h) => { x.fillStyle = rule; x.fillRect(l, t, w, h); };
        const name = (s, l, t, w, h, on) => { x.save(); x.font = `600 ${hd * 0.46}px "Inter", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; if (on) { x.fillStyle = lit; x.fillRect(l, t, w, h); } x.fillStyle = on ? o.cur : dim; x.fillText(s, l + w / 2, t + h / 2); x.restore(); };
        const foot = rows[rows.length - 1].top + H;
        x.fillStyle = head; x.fillRect(0, top - hd, W, hd); x.fillRect(0, top - hd, gut, foot - top + hd);
        rows[0].words.forEach((q, i) => { name(COL(i), q.l - pad, top - hd, q.w + 2 * pad, hd, i + 1 === end.words.length); line(q.l - pad, top - hd, 2, hd); });
        rows.forEach((r, i) => {
          const next = rows[i + 1]?.top ?? foot, h = Math.min(H, next - r.top);
          name(i + 1, 0, r.top, gut, h, r === end); line(0, r.top, W, 2);
          r.words.forEach((q) => {
            const c = st.plan.get(q.word), l = q.l - pad, w = q.w + 2 * pad;
            line(l, r.top, 2, h); line(l + w, r.top, 2, h);
            if (c) { x.fillStyle = hue(o, c.k, '#7FE3AE'); x.fillRect(l + 2, r.top + 2, w - 2, h - 2); o.picture(c.id, q.l + 0.65 * p, r.bl - o.cap / 2, 0.8 * p, v('--k-ink', '#0B1310')); }
            x.fillStyle = c ? v('--k-ink', '#0B1310') : o.cur; x.fillText(q.word, q.l + (c ? 1.25 : 0.25) * p, r.bl);
          });
        });
        line(0, foot, W, 2);
        const l = last.l - pad, w = last.w + 2 * pad; x.strokeStyle = sel; x.lineWidth = e; x.strokeRect(l + e / 2, end.top + e / 2, w - e + 2, H - e + 2);
        x.fillStyle = bg; x.fillRect(l + w - e * 1.5, end.top + H - e * 1.5, e * 3.6, e * 3.6); x.fillStyle = sel; x.fillRect(l + w - e, end.top + H - e, e * 2.6, e * 2.6);
      },
    },
    redstring: {
      scene: 'card', glow: [0.5, 0.46, 0.8, 0.8, [[0, 'rgba(34, 26, 21, 1)'], [1, 'rgba(34, 26, 21, 0)']]], lead: 1.62, maxEm: 0.13, room: [0, 0.16, 0], width: wider(1.1),
      prep: (lines) => {
        const m = cardPlan(lines, false);
        lines.forEach((l) => { const w = cardWords(l), strong = w.filter((t) => !m.has(t.text) && !t.back && !weak(t)), need = Math.min(strong.length, 2 - w.filter((t) => m.get(t.text)?.id).length); for (let i = 0; i < need; i++) m.set(strong[Math.round((i * (strong.length - 1)) / Math.max(1, need - 1))].text, { pin: true }); });
        if (!m.size && lines.length) { const t = longest(cardWords(lines[0])); if (t) m.set(t.text, { pin: true }); }
        return m;
      },
      draw(o) {
        const { x, st, p, v, W, H, rows } = o, pins = [], photos = [];
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word);
          if (!c) return;
          if (!c.id) { pins.push([q.l + q.w / 2, r.bl - x.measureText(q.word).actualBoundingBoxAscent - 0.12 * p]); return; }
          const deg = (hash(c.k, rows.length) > 0.5 ? 1 : -1) * (2.5 + hash(rows.length, c.k) * 3), a = (deg * Math.PI) / 180, cx = q.l + 0.46 * p, cy = r.bl - o.cap / 2 + 0.04 * p;
          photos.push([cx, cy, deg, c]); pins.push([cx + Math.sin(a) * 0.52 * p, cy - Math.cos(a) * 0.52 * p]);
        });
        const s = seedOf(o.spec.lines[0]), [f, z] = [pins[0], pins[pins.length - 1]];
        x.strokeStyle = v('--string', '#E23B3E'); x.lineWidth = Math.max(4, 0.045 * p); x.lineJoin = 'round'; x.beginPath(); x.moveTo(-8, f[1] + H * (hash(s, 1) - 0.6) * 0.16); pins.forEach((q) => x.lineTo(...q)); x.lineTo(W + 8, z[1] + H * (hash(s, 2) - 0.35) * 0.16); x.stroke();
        said(o, 1.1);
        photos.forEach(([cx, cy, deg, c]) => turned(x, cx, cy, deg, () => { x.fillStyle = v('--paper', '#F6EFE1'); x.fillRect(-0.46 * p, -0.55 * p, 0.92 * p, 1.1 * p); x.fillStyle = hue(o, c.k, '#F0B589'); x.fillRect(-0.39 * p, -0.48 * p, 0.78 * p, 0.82 * p); o.picture(c.id, 0, -0.07 * p, 0.6 * p, v('--k-ink', '#1C1512')); }));
        pins.forEach(([cx, cy]) => { const k = v('--pin', '#FF5C56'); disc(x, cx, cy, 0.115 * p, o.mix(k, 50, o.bg)); disc(x, cx, cy, 0.1 * p, k); disc(x, cx - 0.028 * p, cy - 0.034 * p, 0.03 * p, o.mix(k, 45, '#FFFFFF')); });
      },
    },
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };

  Object.assign(LAYOUTS, { peek: buildPeek, reactions: buildReactions, island: buildIsland, keycaps: buildKeycaps, cells: buildCells, redstring: buildRedString });
  // The panel's tiles are made before this file runs: the pictures in them. c: the sample's words; w: the one a picture goes with.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c, c.lastElementChild); });
  art('peek', (c, w) => { const h = el('span', 'pk-h'), i = el('span', 'pk-i'); i.append(icon('cloud', 'pk-ico')); h.append(i); w.prepend(h); });
  art('reactions', (c) => { const p = el('span', 'rx-p'), s = el('span', 'rx-slot'), n = el('span', 'rx-n'), b = el('b'); b.dataset.t = 3; s.append(icon('cloud', 'rx-ico')); n.append(b); p.append(s, n); c.append(p); });
  art('island', (c) => { const s = el('span', 'is-s'); s.append(icon('cloud', 'is-ico')); c.append(s); });
  art('keycaps', (c, w) => { w.prepend(icon('cloud', 'kc-ico')); });
  art('cells', (c, w) => { w.prepend(icon('cloud', 'cl-ico')); });
  art('redstring', (c, w) => { const p = el('span', 'rs-ph'), i = el('span', 'rs-in'); i.append(icon('cloud', 'rs-ico')); p.append(i, el('i', 'rs-pin')); w.before(p); });
  invalidate();   // in case a line was drawn before this file arrived
})();

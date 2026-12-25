/* Lyrical: ten more Special styles (25 Dec 2026, Miguel, after he took the six in special5.js: "create ten more").

   The same idea as those: one clean sentence on a dark ground, with things among its words that do something as they are sung.

   - Peek (Rebus): small pictures look out from behind their words. A line without one has a pair of eyes.
   - Face up (Capsules): playing cards lie face down among the words and turn over.
   - Reactions (Late texts): a word's picture flies down into a reaction under the line, counted over the song so far.
   - Island (Late texts, Afterglow): the line a phrase at a time in a pill that springs to the width of each.
   - Keycaps (Source): every word is a key of a lit keyboard, and goes down.
   - Cells (Source): a spreadsheet. The selection goes from cell to cell; words with a picture fill theirs.
   - Loupe (Rebus, Autofocus): a magnifying glass moves along the words as they are sung.
   - Doodles (Mixed type): rings, waves and scribbles drawn round the key words by hand.
   - Red string (Rebus): photos pinned up in the line, and a string that runs from pin to pin and arrives with each word.
   - Tickets (Capsules): key words on tickets that light up and lose their stub.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special5.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special6.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, EASE, LATIN, begin, room, lineFont, turn, boxIn, split, pictureFor, icon, hash } = window.spKit;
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
  /* A wipe from one side: a window that slides in over what it shows, which slides the other way and so stands still. */
  function wipe(node, from, at, T, fx, easing = 'cubic-bezier(0.4, 0.1, 0.4, 1)') {
    const far = from === 'left' ? -101 : 101, o = { delay: at, duration: Math.max(1, T), easing };
    timeline.add(node, [{ transform: `translateX(${far}%)` }, { transform: 'none' }], o, fx.start);
    timeline.add(node.firstChild, [{ transform: `translateX(${-far}%)` }, { transform: 'none' }], o, fx.start);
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

  /* ---------- Face up ---------- */
  function playingCard(id, letter) {
    const c = el('span', 'fu-c'), back = el('span', 'fu-b'), front = el('span', 'fu-f');
    if (id) front.append(icon(id, 'fu-ico')); else front.dataset.t = letter;
    c.append(front, back);
    return Object.assign(c, { back, front });
  }
  function buildFaceUp(view) {
    let whole = null, k = 0;
    const { toks, text: line, fx } = sentence(view, 'faceup', {
      prepare: ({ toks: all, text }) => { k = seedOf(text); if (text && !pictures(all, text)) whole = longest(all); },
      dress: (t) => {   // a line without a picture deals its longest word's first letter
        if (!t.pic && t !== whole) return null;
        const c = playingCard(t.pic?.id, graphemes(t.text.replace(/^[^\p{L}\p{N}]+/u, '') || t.text)[0]);
        c.style.setProperty('--k', k++ % 2 ? 'var(--k0)' : 'var(--k-ink)');
        return c;
      },
    });
    if (!line || !fx) return;
    light(toks, fx);
    toks.forEach((t) => {
      if (!t.obj) return;
      const at = Math.max(0, t.at - 60), T = fits(fx, at, Math.max(140, Math.min(420, t.next - at)));
      track(t.obj, [{ at, transform: 'none', easing: 'ease-out' }, { at: at + T * 0.45, transform: 'translateY(-0.17em) scale(1.06)', easing: 'ease-in' }, { at: at + T, transform: 'none' }], fx.start);
      const spin = { delay: at, duration: T, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)' };   // two sides of one card: only the one towards you is drawn
      timeline.add(t.obj.back, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], spin, fx.start);
      timeline.add(t.obj.front, [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], spin, fx.start);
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

  /* ---------- Loupe ---------- */
  const ZOOM = 1.5;
  function buildLoupe(view) {
    let k = 0, still = false;
    const { cur, toks, text: line, fx, g, em } = sentence(view, 'loupe', {
      size: [0.17, 0.14],
      prepare: ({ toks: all, text, fx: moving }) => { k = seedOf(text); still = !moving; pictures(all, text); },
      dress: (t) => {
        if (!t.pic) return null;
        const o = icon(t.pic.id, 'lp-ico');
        o.style.setProperty('--k', `var(--k${k++ % 3})`);
        if (still) { still = false; o.classList.add('under'); }   // the glass lies on the first one, with room for its rim
        return o;
      },
    });
    if (!line) return;
    const S = stage.getBoundingClientRect(), on = fx ? null : toks.find((t) => t.pic), D = em * (on ? 1.72 : 2.3), r = D / 2 / ZOOM;
    const lens = hide(el('div', 'lp-lens')), glass = el('div', 'lp-glass'), pan = el('div', 'lp-pan'), zoom = el('div', 'lp-zoom'), big = cur.cloneNode(true);
    // The line again behind the glass, larger. It is a drawing: its words are not text a reader or a search would find twice.
    const walk = document.createTreeWalker(big, NodeFilter.SHOW_TEXT), texts = [];
    while (walk.nextNode()) if (walk.currentNode.data.trim()) texts.push(walk.currentNode);
    texts.forEach((x) => { const i = el('i', 'lp-d'); i.dataset.t = x.data; x.replaceWith(i); });
    Object.assign(zoom.style, { width: px(g.W), height: px(g.H), transform: `scale(${ZOOM})` });
    Object.assign(lens.style, { width: px(D), height: px(D), fontSize: px(em) });
    zoom.append(big); pan.append(zoom); glass.append(pan); lens.append(el('i', 'lp-hand'), glass);
    if (on) lens.classList.add('small');
    stage.append(lens);
    const over = (x, y) => [`translate(${px(x - D / 2)}, ${px(y - D / 2)})`, `translate(${px(D / 2 - x * ZOOM)}, ${px(D / 2 - y * ZOOM)})`], way = rtlOf(cur) ? -1 : 1;
    toks.forEach((t) => {
      const b = boxIn(t.el, S), o = t.obj ? boxIn(t.obj, S) : b, l = Math.min(b.l, o.l), e = Math.max(b.r, o.r), in_ = Math.min((e - l) / 2, r * 0.72);
      Object.assign(t, { box: b, x0: way > 0 ? l + in_ : e - in_, x1: way > 0 ? e - in_ : l + in_, y: (b.t + b.b) / 2 });
    });
    /* Where it lies when the line has been sung, clear of the words: beside the last one or, where the screen ends first, as far
       along as there is room and just low enough. */
    const z = toks[toks.length - 1], end = way > 0 ? z.box.r : z.box.l, R = D / 2 + em * 0.08, half = D / 2 + em * 0.3, side = end + way * (R + em * 0.16), x = clampN(side, half, g.W - half);
    const past = Math.max(0, (x - end) * way), rest = { x, y: past >= R ? z.y + em * 0.1 : Math.min(z.y + em * 0.56 + Math.sqrt(R * R - past * past), g.H + D * 0.12) };
    if (!fx) {
      const o = on ? boxIn(on.obj, S) : null, [a, b] = o ? over((o.l + o.r) / 2, (o.t + o.b) / 2) : over(rest.x, rest.y);
      lens.style.transform = a; pan.style.transform = b;
      return;
    }
    // It is at the start of each word as it is sung, and goes along it for as long as it lasts.
    const was = follows('loupe', view), path = [], GLIDE = 'cubic-bezier(0.4, 0, 0.3, 1)';
    const go = (at, x, y, easing) => path.push({ at: Math.max(at, path.length ? path[path.length - 1].at : 0), x, y, easing });
    if (was && toks[0].at > 60) go(0, was.x, was.y, GLIDE);
    const last = Math.min(fx.dur, z.at + 1500);   // a last word held long: the glass is put down before it ends
    toks.forEach((t, i) => {
      const next = toks[i + 1], end = next ? Math.min(t.next, fx.dur - 1) : last, jump = !next || Math.abs(next.y - t.y) > em * 0.5;
      const move = next ? Math.min((end - t.at) * (jump ? 0.55 : 0.3), jump ? 260 : 110) : Math.min((end - t.at) * 0.4, 420);
      go(t.at, t.x0, t.y, 'linear');
      go(Math.max(t.at + 1, end - move), t.x1, t.y, jump ? GLIDE : 'linear');
    });
    go(last, rest.x, rest.y);
    for (const [e, j] of [[lens, 0], [pan, 1]]) track(e, path.map((p) => ({ at: p.at, transform: over(p.x, p.y)[j], ...(p.easing ? { easing: p.easing } : {}) })), fx.start);
    keep('loupe', view, rest);
    light(toks, fx);
    toks.forEach((t) => { if (t.obj) turn(t.obj, 'var(--unlit)', getComputedStyle(t.obj).getPropertyValue('--k') || 'var(--cur)', t.at, fx.start); });
  }

  /* ---------- Doodles ---------- */
  const MARKS = ['ring', 'wave', 'scribble', 'two', 'rays'];
  /* What is drawn round a word w em wide (its letters from `up` above the baseline to `down` below), each stroke with the
     side it is drawn from: [path, from]. In hundredths of an em, from the word's left edge and its baseline. */
  function strokes(kind, w, seed, up = 74, down = 6) {
    const W = w * 100, n = (i, k = 1) => (hash(seed, i) - 0.5) * 2 * k, P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const smooth = (p) => { let d = 'M' + P(...p[0]); for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]; d += `C${P(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${P(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${P(...c)}`; } return d; };
    if (kind === 'ring') {   // over the top from the left, back under it, and past where it began
      const cx = W / 2, cy = (down - up) / 2, rx = W / 2 + 24 + n(1, 4), ry = (up + down) / 2 + 21, at = (deg, k) => [cx + rx * k * Math.cos((deg * Math.PI) / 180), cy + ry * k * Math.sin((deg * Math.PI) / 180)];
      const run = (a, b, k0, k1) => smooth(Array.from({ length: 9 }, (_, i) => at(a + ((b - a) * i) / 8, k0 + ((k1 - k0) * i) / 8 + n(i + a, 0.012))));
      return [[run(196, 362, 0.94, 1), 'left'], [run(2, 214, 1, 1.07), 'right']];
    }
    if (kind === 'wave') { const c = Math.max(3, Math.round(W / 34)); return [[smooth(Array.from({ length: c * 2 + 1 }, (_, i) => [-4 + ((W + 8) * i) / (c * 2), 22 + (i % 2 ? 7 : -5) + n(i, 1.5)])), 'left']]; }
    if (kind === 'two') return [[smooth([[-6, 19 + n(1, 3)], [W * 0.5, 15 + n(2, 3)], [W + 8, 18 + n(3, 3)]]), 'left'], [smooth([[W * 0.94, 29 + n(4, 2)], [W * 0.5, 28 + n(5, 2)], [W * 0.1, 32 + n(6, 2)]]), 'right']];
    if (kind === 'scribble') { const c = Math.max(4, Math.round(W / 26)), p = []; for (let i = 0; i <= c; i++) p.push([(W * i) / c + 8 + n(i, 3), -up * 0.86 + n(i + 20, 4)], [(W * i) / c - 8 + n(i + 40, 3), down * 0.4 + n(i + 60, 4)]); return [['M' + p.map((q) => P(...q)).join('L'), 'left']]; }
    return [[[[-6, -18, -20, -34], [4, -26, 0, -50], [16, -22, 26, -40]].map(([a, b, c, d]) => `M${P(W + 6 + a, -up * 0.72 + b + n(a, 3))}L${P(W + 6 + c, -up * 0.72 + d + n(c, 3))}`).join(''), 'pop']];
  }
  function buildDoodles(view) {
    let plan = new Map(), seed = 0, k = 0;
    const { cur, toks, text: line, fx, em } = sentence(view, 'doodles', {
      size: [0.18, 0.15],
      prepare: ({ toks: all, text }) => {   // a picture is sketched beside its word; every other strong word gets a mark, each line starting at another
        if (!text) return;
        seed = k = seedOf(text);
        pictures(all, text, 2);
        const able = all.filter((t) => !t.pic && !t.back && !weak(t) && t.n > 1), step = Math.max(1, Math.ceil(able.length / 4));
        able.forEach((t, i) => { if (i % step === 0) plan.set(t, MARKS[k++ % MARKS.length]); });
        if (!plan.size && !all.some((t) => t.pic)) plan.set(longest(all), 'ring');
      },
      dress: (t) => {
        if (!t.pic) return null;
        const o = el('span', 'dd-p'), w = el('span', 'dd-m'), i = el('span', 'dd-i');
        o.style.setProperty('--k', `var(--k${k++ % 3})`);
        i.append(icon(t.pic.id, 'dd-ico')); w.append(i);
        o.append(icon(t.pic.id, 'dd-ico'), w);
        return Object.assign(o, { w });
      },
    });
    if (!line) return;
    const f = lineFont(cur);
    pen.font = `${f.weight} 200px ${f.family}`;
    toks.forEach((t, i) => {
      const kind = plan.get(t);
      if (!kind) return;
      const w = t.el.offsetWidth / em, m = pen.measureText(f.upper ? t.text.toUpperCase() : t.text), base = m.fontBoundingBoxAscent / 200, tall = base + m.fontBoundingBoxDescent / 200;
      t.marks = strokes(kind, w, seed + i, m.actualBoundingBoxAscent / 2, m.actualBoundingBoxDescent / 2).map(([d, from]) => {
        const X = 0.44, up = 0.5, H = tall + up * 2, box = hide(el('span', 'dd-m ' + kind)), in_ = el('span', 'dd-i');   // room round the word for the pen
        Object.assign(box.style, { left: -X + 'em', width: (w + X * 2).toFixed(3) + 'em', height: H.toFixed(3) + 'em', top: `calc(50% - ${(H / 2).toFixed(3)}em)` });
        box.style.setProperty('--k', `var(--k${(seed + i) % 3})`);
        in_.append(svg(`${-X * 100} ${(-(base + up) * 100).toFixed(1)} ${((w + X * 2) * 100).toFixed(1)} ${(H * 100).toFixed(1)}`, d));
        box.append(in_);
        t.el.append(box);
        return { box, from };
      });
      t.el.classList.add('dd-w');
    });
    if (!fx) return;
    light(toks, fx);
    toks.forEach((t) => {
      if (t.obj) wipe(t.obj.w, 'left', t.at, fits(fx, t.at, 420), fx, 'linear');
      if (!t.marks) return;
      const T = fits(fx, t.at, Math.max(220, Math.min(520, (t.next - t.at) * 1.3)));
      t.marks.forEach(({ box, from }, j) => {   // one stroke after the other, as a hand would
        if (from === 'pop') { box.style.transformOrigin = 'calc(100% - 0.44em) 40%'; timeline.add(box, [{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: Math.min(T, 260), easing: 'ease-out' }, fx.start); return; }
        const n = t.marks.length;
        wipe(box, from, t.at + (T * j) / n, T / n, fx, n > 1 ? (j ? 'cubic-bezier(0.3, 0, 0.6, 1)' : 'cubic-bezier(0.4, 0, 0.7, 1)') : 'linear');
      });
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

  /* ---------- Tickets ---------- */
  function buildTickets(view) {
    let whole = null, k = 0;
    const { toks, text: line, rtl, fx } = sentence(view, 'tickets', {
      size: [0.19, 0.15],
      prepare: ({ toks: all, text }) => { k = seedOf(text); if (text && !pictures(all, text)) whole = longest(all); },
      word: (t) => {
        if (!t.pic && t !== whole) return null;
        const w = el('span', 's5-w tk-w'), a = el('span', 'tk-a'), b = hide(el('span', 'tk-b')), on = [hide(el('i', 'tk-on')), el('i', 'tk-on')];
        w.style.setProperty('--k', `var(--k${k++ % 3})`);
        a.append(on[0], el('span', 'tk-t', t.text));
        b.append(on[1], icon(t.pic ? t.pic.id : 'star', 'tk-ico'));
        w.append(a, b);
        return Object.assign(w, { b, on });
      },
    });
    if (!line || !fx) return;
    toks.forEach((t) => {
      if (!t.el.b) { turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); return; }
      const T = clamped(t, 130), rip = t.at + T, way = rtl ? -1 : 1, D = fits(fx, rip, 420);
      turn(t.el, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start);
      t.el.on.forEach((e) => timeline.add(e, [{ opacity: 0 }, { opacity: 1 }], { delay: t.at, duration: 1 }, fx.start));
      timeline.add(t.el.b, [{ transform: `translateX(${-way * 0.16}em) rotate(${-way * 9}deg)` }, { transform: `translateX(${way * 0.05}em) rotate(${way * 7}deg)`, offset: 0.5 }, { transform: 'none' }], { delay: rip, duration: D, easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' }, fx.start);
    });
  }

  /* ---------- Lyric cards (drawn by share.js, see special5.js) ---------- */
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
    faceup: {
      scene: 'card', lead: 1.34, maxEm: 0.13, prep: (lines) => cardPlan(lines), width: wider(0.98, 0.98),
      draw(o) {
        const { x, st, p, v, cur, cap, W, H } = o;
        if (getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() !== 'none') o.radial(x, W, H, 0.5, 0.5, 0.9, 0.74, [[0, 'rgba(16, 35, 27, 1)'], [1, 'rgba(16, 35, 27, 0)']]);
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), mid = r.bl - cap / 2, k = c && c.k % 2 ? v('--k0', '#C3202E') : v('--k-ink', '#15120F');
          if (c) {
            x.fillStyle = v('--card', '#FBF6E8'); o.roundRect(x, q.l, mid - 0.54 * p, 0.8 * p, 1.08 * p, 0.12 * p); x.fill();
            if (c.id) o.picture(c.id, q.l + 0.4 * p, mid, 0.62 * p, k);
            else { x.save(); x.fillStyle = k; x.translate(q.l + 0.4 * p, mid + cap * 0.36); x.scale(0.72, 0.72); x.textAlign = 'center'; x.fillText(graphemes(q.word.replace(/^[^\p{L}\p{N}]+/u, '') || q.word)[0], 0, 0); x.restore(); }
          }
          x.fillStyle = cur; x.fillText(q.word, q.l + (c ? 0.98 * p : 0), r.bl);
        });
      },
    },
    reactions: {
      scene: 'card', lead: 1.24, maxEm: 0.13, room: [0, 0, 1.36],
      prep: (lines) => {
        const n = new Map(), words = cardWords(lines.join(' '));
        [...cardPlan(lines, false).values()].forEach((c) => { if (n.size < 4) n.set(c.id, words.filter((t) => pictureFor(t.text, true)?.id === c.id).length || 1); });
        if (!n.size) n.set(FEEL[seedOf(lines[0]) % FEEL.length], 1);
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
    loupe: {
      scene: 'card', lead: 1.5, maxEm: 0.125,
      prep: (lines) => {   // the glass on the first picture; lines without one end in a note
        const m = cardPlan(lines, false), first = [...m.values()][0];
        if (first) first.lens = true; else { const w = cardWords(lines[lines.length - 1]), t = w[w.length - 1]; if (t) m.set(t.text, { note: true }); }
        return m;
      },
      width: (x, st, w, z) => { const c = st.plan.get(w); return x.measureText(w).width + (c ? (c.id && !c.lens ? 0.98 : 1.96) * z : 0); },
      draw(o) {
        const { x, st, p, v, cap, bg } = o;
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), mid = r.bl - cap / 2, t = q.w - (c ? (c.id && !c.lens ? 0.98 : 1.96) * p : 0), k = c?.id ? hue(o, c.k, '#FFD869') : v('--lens', '#FFD869');
          x.fillStyle = o.cur; x.fillText(q.word, q.l + (c?.id ? q.w - t : 0), r.bl);
          if (!c) return;
          if (c.id && !c.lens) { o.picture(c.id, q.l + 0.42 * p, mid, 0.84 * p, k); return; }
          const cx = c.id ? q.l + 0.86 * p : q.l + t + 1.04 * p, R = 0.82 * p, e = 0.09 * p;
          turned(x, cx, mid, -42, () => { x.fillStyle = v('--hand', '#6E7B8E'); x.fillRect(-0.1 * p, R * 0.96, 0.2 * p, 0.56 * p); });
          disc(x, cx, mid, R + 0.05 * p, bg); disc(x, cx, mid, R, v('--glass', '#18202B'));
          o.picture(c.id || 'music-notes', cx, mid, 1.14 * p, k);
          x.strokeStyle = v('--rim', '#D5DEEA'); x.lineWidth = e; x.beginPath(); x.arc(cx, mid, R - e / 2, 0, 7); x.stroke();
        });
      },
    },
    doodles: {
      scene: 'card', lead: 1.6, maxEm: 0.135, width: wider(1.08),
      prep: (lines) => {
        const m = cardPlan(lines, false);
        lines.forEach((l) => { let k = seedOf(l); const able = cardWords(l).filter((t) => !t.back && !weak(t) && t.n > 1 && !m.has(t.text)), step = Math.max(1, Math.ceil(able.length / 4)); able.forEach((t, i) => { if (i % step === 0) m.set(t.text, { mark: MARKS[k++ % MARKS.length], k }); }); });
        if (!m.size) { const t = longest(cardWords(lines[0])); if (t) m.set(t.text, { mark: 'ring', k: 0 }); }
        return m;
      },
      draw(o) {
        const { x, st, p, bg } = o, drawn = (behind) => eachWord(o, (q, r) => {
          const c = st.plan.get(q.word);
          if (!c?.mark || (c.mark === 'scribble') !== behind) return;
          const m = x.measureText(q.word), k = hue(o, c.k, '#FFE066');
          x.save(); x.translate(q.l, r.bl); x.scale(p / 100, p / 100); x.lineCap = x.lineJoin = 'round'; x.lineWidth = behind ? 9 : 7; x.strokeStyle = behind ? o.mix(k, parseFloat(o.v('--rub', '42%')), bg) : k;
          strokes(c.mark, q.w / p, c.k, (m.actualBoundingBoxAscent * 100) / p, (m.actualBoundingBoxDescent * 100) / p).forEach(([d]) => x.stroke(new Path2D(d)));
          x.restore();
        });
        drawn(true);
        said(o, 1.08);
        drawn(false);
        eachWord(o, (q, r) => { const c = st.plan.get(q.word); if (!c?.id) return; const k = hue(o, c.k, '#FFE066'), z = 0.86 * p, l = q.l + 0.04 * p, t = r.bl - o.cap / 2 - z / 2, d = new Path2D(WORD_ICONS[c.id][3]); x.save(); x.translate(l, t); x.scale(z / 256, z / 256); x.fillStyle = o.mix(k, 20, bg); x.fill(d); x.strokeStyle = k; x.lineWidth = 13; x.lineJoin = x.lineCap = 'round'; x.stroke(d); x.restore(); });
      },
    },
    redstring: {
      scene: 'card', lead: 1.62, maxEm: 0.13, room: [0, 0.16, 0], width: wider(1.1),
      prep: (lines) => {
        const m = cardPlan(lines, false);
        lines.forEach((l) => { const w = cardWords(l), strong = w.filter((t) => !m.has(t.text) && !t.back && !weak(t)), need = Math.min(strong.length, 2 - w.filter((t) => m.get(t.text)?.id).length); for (let i = 0; i < need; i++) m.set(strong[Math.round((i * (strong.length - 1)) / Math.max(1, need - 1))].text, { pin: true }); });
        if (!m.size) { const t = longest(cardWords(lines[0])); if (t) m.set(t.text, { pin: true }); }
        return m;
      },
      draw(o) {
        const { x, st, p, v, W, H, rows } = o, pins = [], photos = [];
        if (getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() !== 'none') o.radial(x, W, H, 0.5, 0.46, 0.8, 0.8, [[0, 'rgba(34, 26, 21, 1)'], [1, 'rgba(34, 26, 21, 0)']]);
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
    tickets: {
      scene: 'card', lead: 1.46, maxEm: 0.13, prep: (lines) => cardPlan(lines), width: wider(1.86, 1.86),
      draw(o) {
        const { x, st, p, v, cur, cap, bg } = o, ink = v('--k-ink', '#1B1013'), h = 1.2 * p, n = 0.13 * p, R = 0.14 * p;
        const part = (l, t, w, right) => {   // a ticket with a bite out of its two corners at the tear
          const c = right ? l : l + w, b = new Path2D();
          b.rect(l - 1, t - 1, w + 2, h + 2); for (const y of [t, t + h]) { b.moveTo(c + n, y); b.arc(c, y, n, 0, Math.PI * 2); }
          x.save(); x.clip(b, 'evenodd'); o.roundRect(x, l, t, w, h, right ? [0, R, R, 0] : [R, 0, 0, R]); x.fill(); x.restore();
        };
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), t = r.bl - cap / 2 - h / 2;
          if (!c) { x.fillStyle = cur; x.fillText(q.word, q.l, r.bl); return; }
          const w = q.w - 1.3 * p, k = hue(o, c.k, '#FFCB66');
          x.fillStyle = k; part(q.l, t, w, false);
          x.fillStyle = ink; x.fillText(q.word, q.l + 0.3 * p, r.bl);
          turned(x, q.l + w + 0.16 * p, t + h, 9, () => {
            x.fillStyle = k; part(0, -h, 1.02 * p, true);
            x.fillStyle = bg; for (let y = -h + 0.17 * p; y < -0.2 * p; y += 0.13 * p) x.fillRect(-0.025 * p, y, 0.05 * p, 0.06 * p);
            o.picture(c.id || 'star', 0.51 * p, -h / 2, 0.66 * p, ink);
          });
        });
      },
    },
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };

  Object.assign(LAYOUTS, { peek: buildPeek, faceup: buildFaceUp, reactions: buildReactions, island: buildIsland, keycaps: buildKeycaps, cells: buildCells, loupe: buildLoupe, doodles: buildDoodles, redstring: buildRedString, tickets: buildTickets });
  window.spKit.sixth = { strokes, crown, svg, FEEL, ZOOM, playingCard };
  // The panel's tiles are made before this file runs: the pictures in them. c: the sample's words; w: the one a picture goes with.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c, c.lastElementChild); });
  art('peek', (c, w) => { const h = el('span', 'pk-h'), i = el('span', 'pk-i'); i.append(icon('cloud', 'pk-ico')); h.append(i); w.prepend(h); });
  art('faceup', (c, w) => { const k = playingCard('cloud'); k.style.setProperty('--k', 'var(--k0)'); w.before(k); });
  art('reactions', (c) => { const p = el('span', 'rx-p'), s = el('span', 'rx-slot'), n = el('span', 'rx-n'), b = el('b'); b.dataset.t = 3; s.append(icon('cloud', 'rx-ico')); n.append(b); p.append(s, n); c.append(p); });
  art('island', (c) => { const s = el('span', 'is-s'); s.append(icon('cloud', 'is-ico')); c.append(s); });
  art('keycaps', (c, w) => { w.prepend(icon('cloud', 'kc-ico')); });
  art('cells', (c, w) => { w.prepend(icon('cloud', 'cl-ico')); });
  art('loupe', (c, w) => { const l = el('span', 'lp-tile'); l.append(el('i', 'lp-hand'), icon('cloud', 'lp-ico')); w.before(l); });
  art('doodles', (c) => { const w = c.children[0], s = svg('-44 -120 260 190', ...strokes('ring', 1.72, 3, 70, 18).map(([d]) => d)); w.append(s); });
  art('redstring', (c, w) => { const p = el('span', 'rs-ph'), i = el('span', 'rs-in'); i.append(icon('cloud', 'rs-ico')); p.append(i, el('i', 'rs-pin')); w.before(p); });
  art('tickets', (c, w) => { const a = el('span', 'tk-a'), b = el('span', 'tk-b'); a.append(...w.childNodes); b.append(icon('cloud', 'tk-ico')); w.append(a, b); });
  invalidate();   // in case a line was drawn before this file arrived
})();

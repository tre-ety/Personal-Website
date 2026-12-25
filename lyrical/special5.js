/* Lyrical: six more Special styles (25 Dec 2026, Miguel: "make more styles like rebus and capsules").

   What Rebus and Capsules share, and these keep: the line is one clean sentence on a dark ground, small pictures and coloured
   things stand among its words at the size of the letters, and they do something as their word is sung.

   - Jackpot (Capsules): a window in the sentence with a reel of pictures behind it, which stops on the right one.
   - Switches (Capsules): small controls between the words, switched on as they are sung: a switch, a slider, a button.
   - Marbles (Rebus): every "o" is a glass marble that drops into its place, with the line's picture in it.
   - Wayfinding (Rebus): an airport's signs. Pictograms in yellow squares, and a yellow band on the row being sung.
   - Rich text (Rebus): the key words are selected one by one and formatted, with the toolbar's buttons going down below.
   - Metro (Capsules): the words are stops. A train runs along the line under them; words with a picture are interchanges.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special4.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special5.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, EASE, LATIN, begin, room, lineFont, turn, boxIn, split, pictureFor, icon, pack, sing, hash } = window.spKit;
  const px = (v) => v.toFixed(1) + 'px';
  const hide = (e) => { e.setAttribute('aria-hidden', 'true'); return e; };
  const clamped = (t, ms) => Math.max(1, Math.min(ms, t.next - t.at));   // how long a word's own movement may take
  const seedOf = (line) => [...line].reduce((s, c) => (s * 31 + c.codePointAt(0)) % 9973, 7);   // a chorus looks the same each time
  const SMALL = new Set("a an the of in on at to for from with by and but or if as so is it it's i i'm i'll i've my your his her its our their we you he she they me that this than when was were be am are do does did not no us all just there here what how can will would could".split(' '));
  const weak = (t) => SMALL.has(t.text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''));
  const longest = (toks) => { const own = toks.filter((t) => !t.back && !weak(t)); return (own.length ? own : toks).reduce((m, t) => (t.n > m.n ? t : m)); };
  const last = new Map();   // per style: what the last drawing left on screen, for the change of line
  const follows = (key, view) => { const w = last.get(key); return w && w.track === player.trackId && w.idx === view.idx - 1 && w.size === screenW() + 'x' + screenH() ? w : null; };
  const keep = (key, view, more) => last.set(key, { track: player.trackId, idx: view.idx, size: screenW() + 'x' + screenH(), ...more });

  /* The words that get their picture: never two next to each other, about one word in four, spread over the line; and "you"
     only in a very short one. */
  function pictures(toks, line, most = clampN(Math.round(toks.length / 4), 2, 5)) {
    if (!line || !LATIN.test(line)) return 0;
    let able = [], near = -9;
    toks.forEach((t, i) => {
      const p = i - near > 1 && !t.back ? pictureFor(t.text, true) : null;
      if (p && !(p.id === 'user' && toks.length > 3)) { able.push([t, p]); near = i; }
    });
    if (able.length > most) able = Array.from({ length: most }, (_, k) => able[Math.round((k * (able.length - 1)) / (most - 1))]);
    able.forEach(([t, p]) => { t.pic = p; });
    return able.length;
  }
  /* The line as one running sentence in the middle of the screen. dress(t, i): the thing that stands before word i (kept on
     the same row as it), or nothing; word(t): the word's own element, if it is not plain text. */
  function sentence(view, layout, { w = 0.86, h = 0.78, size = [0.2, 0.16], foot = 0, prepare, dress, word } = {}) {
    const b = begin(view, layout), { cur, toks, text: line } = b, g = room(w, h);
    prepare?.(b);
    toks.forEach((t, i) => {
      if (i && !t.glue) cur.append(' ');
      t.obj = line ? dress?.(t, i) || null : null;
      t.el = (line && word?.(t, i)) || el('span', 's5-w', t.text);
      if (t.obj) { const q = el('span', 's5-g'); q.append(hide(t.obj), t.el); cur.append(q); } else cur.append(t.el);
    });
    markBacking(layout);
    cur.style.maxWidth = px(g.bw);
    fillFit(cur, g.bw, Math.max(60, g.bh - foot), Math.min(g.H * size[0], g.W * size[1]) * currentScale * fontFit() * (line ? 1 : 0.5), 15);
    cur.style.top = px(g.mid - foot / 2);
    return { ...b, g, em: parseFloat(getComputedStyle(cur).fontSize) };
  }
  const light = (toks, fx) => toks.forEach((t) => turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start));

  /* ---------- Jackpot ---------- */
  const REEL = ['star', 'heart', 'bell', 'crown', 'moon-stars', 'diamond', 'sun', 'flower', 'music-notes', 'cloud', 'fire', 'key', 'leaf', 'butterfly', 'planet', 'lightning'];
  const TURN = 6, STEP = 64;   // pictures in one round of the reel, and how long each is in the window at full speed
  /* A window with a reel. `right`: what it stops on. `other(k)`: the picture (or word) in place k of the rest of the reel. The
     round starts and ends on the same one, so it can go round as often as the wait is long. */
  function reel(right, other, cls = '') {
    const w = el('span', 'jp-w' + cls), win = hide(el('i', 'jp-win')), strip = el('span', 'jp-strip');
    const put = (e, at) => { const c = hide(el('span', 'jp-c')); c.style.setProperty('--i', at); c.append(e); strip.append(c); };
    strip.append(right);
    put(other(2), -1);
    for (let k = 0; k <= TURN; k++) put(other(k % TURN), k + 1);
    w.append(win, strip, hide(el('i', 'jp-glass')));
    return Object.assign(w, { win, strip });
  }
  function buildJackpot(view) {
    let whole = null, n = 0;
    const { cur, toks, text: line, fx } = sentence(view, 'jackpot', {
      prepare: ({ toks: all, text }) => { n = pictures(all, text); if (text && !n) whole = longest(all); },
      dress: (t, i) => {
        if (!t.pic) return null;
        const from = Math.floor(hash(seedOf(t.text), i) * REEL.length), rest = REEL.filter((id) => id !== t.pic.id), right = icon(t.pic.id, 'jp-ico');
        return (t.reel = reel(right, (k) => icon(rest[(from + k * 5) % rest.length], 'jp-ico')));
      },
      word: (t) => {   // a line without a picture: its longest word goes round, among other words of the song
        if (t !== whole) return null;
        const pool = [...new Set(view.lines.flatMap((l) => l.text.split(/\s+/)).map((w) => w.replace(/[(),.!?"]/g, '')).filter((w) => w && w !== t.text && graphemes(w).length <= t.n && graphemes(w).length >= Math.min(3, t.n - 1)))];
        const from = Math.floor(hash(seedOf(t.text), 3) * 97), decoy = (k) => { const e = el('i', 'jp-o'); e.dataset.t = pool.length ? pool[(from + k * 3) % pool.length] : t.text; return e; };
        t.reel = reel(el('span', 'jp-word', t.text), decoy, ' word');
        return t.reel;
      },
    });
    if (!line || !fx) return;
    const H = toks.find((t) => t.reel)?.reel.strip.offsetHeight || 1;
    toks.forEach((t) => {
      if (t !== whole) turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
      if (!t.reel) return;
      // Round and round from the start of the line, then slower, a little past the right one and back.
      const stop = Math.max(2, Math.min(fx.dur - 1, t.at + clamped(t, 240))), y = (i) => `translateY(${px(-i * H)})`, brake = Math.min(stop, 760), round = TURN * STEP, times = Math.floor((stop - brake) / round);
      const f = [];
      for (let k = times; k > 0; k--) f.push({ at: stop - brake - k * round, transform: y(TURN + 1) }, { at: stop - brake - (k - 1) * round, transform: y(1) });
      f.push({ at: stop - brake, transform: y(TURN + 1), easing: 'cubic-bezier(0.12, 0.62, 0.3, 1)' }, { at: stop - brake * 0.14, transform: y(-0.13), easing: 'ease-in-out' }, { at: stop, transform: 'none' });
      track(t.reel.strip, f, fx.start);
      timeline.add(t.reel.win, [{ opacity: 0 }, { opacity: 1 }], { delay: stop, duration: Math.max(1, Math.min(90, fx.dur - stop)) }, fx.start);
      const pop = Math.max(1, Math.min(300, fx.dur - stop));
      timeline.add(t.reel, [{ transform: 'none' }, { transform: 'scale(1.09)', offset: 0.35 }, { transform: 'none' }], { delay: stop, duration: pop, easing: 'ease-out' }, fx.start);
    });
  }

  /* ---------- Switches ---------- */
  const TICK = 'M5 12.500l4.700 4.700L19 7.500';
  const round = (id, cls) => { const k = el('span', cls); if (id) k.append(icon(id, 'sw-ico')); return k; };
  const CONTROLS = {
    switch: (id) => { const c = el('span', 'sw-c'), on = el('i', 'sw-on'), k = round(id, 'sw-k'); c.append(on, k); return Object.assign(c, { on, k }); },
    slider: (id) => { const c = el('span', 'sw-c'), rail = el('i', 'sw-rail'), on = el('i', 'sw-fill'), k = round(id, 'sw-k'); rail.append(on); c.append(rail, k); return Object.assign(c, { on, k }); },
    button: (id) => { const c = el('span', 'sw-c'), off = round(id, 'sw-off'), k = round(id, 'sw-k'); c.append(off, k); return Object.assign(c, { off, k }); },
    tick: () => { const c = el('span', 'sw-c'), k = el('span', 'sw-k'), s = svgEl('svg', { viewBox: '0 0 24 24', focusable: 'false' }); s.append(svgEl('path', { d: TICK })); k.append(s); c.append(k); return Object.assign(c, { k }); },
  };
  function buildSwitches(view) {
    let n = 0, whole = null, turnOf = 0, seed = 0;
    const { toks, text: line, rtl, fx, em } = sentence(view, 'switches', {
      prepare: ({ toks: all, text }) => { seed = turnOf = seedOf(text); n = pictures(all, text); if (text && !n) whole = longest(all); },
      dress: (t) => {   // the kinds take turns, from a place set by the line; without a picture there is a plain switch or a tick
        if (!t.pic && t !== whole) return null;
        const kind = t.pic ? ['switch', 'button', 'slider'][turnOf % 3] : ['switch', 'tick'][seed % 2], c = CONTROLS[kind](t.pic?.id);
        c.dataset.kind = t.kind = kind;
        c.style.setProperty('--k', `var(--k${turnOf++ % 3})`);
        return c;
      },
    });
    if (!line || !fx) return;
    const way = rtl ? 1 : -1;
    toks.forEach((t) => {
      turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
      if (!t.obj) return;
      const c = t.obj, at = t.at, T = clamped(t, 260);
      if (t.kind === 'switch') {
        const far = px(way * em * 0.72);
        track(c.k, [{ at, transform: `translateX(${far})`, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }, { at: at + T * 0.62, transform: `translateX(${px(-way * em * 0.035)})`, easing: 'ease-out' }, { at: at + T, transform: 'none' }], fx.start);
        timeline.add(c.on, [{ opacity: 0 }, { opacity: 1 }], { delay: at + T * 0.2, duration: T * 0.5 }, fx.start);
      } else if (t.kind === 'slider') {   // pulled along for as long as its word is held
        const D = clampN(t.next - t.at, 1, 900), far = em * 1.5, o = { delay: at, duration: Math.max(1, Math.min(D, fx.dur - at)), easing: 'cubic-bezier(0.35, 0.1, 0.25, 1)' };
        timeline.add(c.k, [{ transform: `translateX(${px(way * far)})` }, { transform: 'none' }], o, fx.start);
        timeline.add(c.on, [{ transform: 'scaleX(0)' }, { transform: 'none' }], o, fx.start);
      } else {   // pressed: it gives, and comes up lit
        timeline.add(c.k, [{ opacity: 0, transform: 'scale(0.55)' }, { opacity: 1, transform: 'scale(1.14)', offset: 0.55 }, { opacity: 1, transform: 'none' }], { delay: at, duration: T, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' }, fx.start);
      }
    });
  }

  /* ---------- Marbles ---------- */
  const pen = document.createElement('canvas').getContext('2d');
  function ringOf(letter, f) {   // where the ink of an "o" is, in em: from its own left edge, and up from the foot of its box
    pen.font = `${f.weight} 200px ${f.family}`;   // measured every time: remembered, it could be the stand-in font's, from before the real one arrived
    const m = pen.measureText(letter), k = 1 / 200, w = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * k, h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * k;
    return { d: Math.min(Math.max(w, h) * 1.02, w * 1.14), x: (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 * k, y: (m.fontBoundingBoxDescent + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * k };
  }
  function marble(k, pic) {
    const m = hide(el('i', 'mb-m')), in_ = el('span', 'mb-in');
    m.style.setProperty('--k', `var(--k${k})`);
    m.style.setProperty('--j', `var(--k${(k + 1) % 3})`);
    if (pic) { m.classList.add('pic'); in_.append(icon(pic.id, 'mb-ico')); }
    m.append(in_);
    return Object.assign(m, { in_ });
  }
  function buildMarbles(view) {
    let pics = [], n = 0, seed = 0, f = null, none = false, count1 = 0;
    const O = (t) => LATIN.test(t.text) && !t.back && /o/i.test(t.text);
    const balls = [], was = follows('marbles', view);
    const place = (host, letter, t) => {
      const r = ringOf(f.upper ? letter.toUpperCase() : letter, f), m = marble((seed + n) % 3, pics.length ? pics[n % pics.length] : null);
      n++;
      Object.assign(m.style, { width: r.d.toFixed(3) + 'em', height: r.d.toFixed(3) + 'em', left: (r.x - r.d / 2).toFixed(3) + 'em', bottom: (r.y - r.d / 2).toFixed(3) + 'em' });
      host.append(m);
      balls.push({ m, t, o: host });
    };
    const { toks, text: line, fx, g, em } = sentence(view, 'marbles', {
      size: [0.23, 0.18],
      prepare: ({ cur: c, toks: all, text }) => { seed = seedOf(text); f = lineFont(c); pictures(all, text); pics = all.filter((t) => t.pic).map((t) => t.pic); none = !all.some(O); count1 = all.length; },
      word: (t, i) => {
        const w = el('span', 's5-w mb-w'), plain = O(t);
        for (const part of plain ? t.text.split(/([oO])/) : [t.text]) {
          if (!part) continue;
          if (plain && /^[oO]$/.test(part)) { const o = el('span', 'mb-o', part); place(o, part, t); w.append(o); } else w.append(part);
        }
        if (none && i + 1 === count1) {   // no "o" in the line: a marble stands at its end, where a full stop would
          const stop = hide(el('span', 'mb-o mb-stop'));
          place(stop, 'o', t);
          stop.style.width = `calc(${balls[0].m.style.width} + 0.12em)`;
          Object.assign(balls[0].m.style, { left: 'auto', insetInlineEnd: 0, bottom: 0 });
          w.append(stop);
        }
        return w;
      },
    });
    if (!line) return;
    const S = stage.getBoundingClientRect(), at = balls.map((b) => { const r = b.m.getBoundingClientRect(); return { x: r.left - S.left, y: r.top - S.top, d: r.width }; });
    keep('marbles', view, { balls: balls.slice(0, 10).map((b, i) => ({ ...at[i], node: b.m.cloneNode(true) })) });
    if (!fx) return;
    if (was) {   // the last line's marbles fall out of it, behind the new words
      const out = hide(el('div', 'mb-out'));
      stage.prepend(out);
      was.balls.forEach((b, i) => {
        Object.assign(b.node.style, { left: px(b.x), top: px(b.y), bottom: 'auto', width: px(b.d), height: px(b.d), fontSize: px(b.d) });
        out.append(b.node);
        const D = fx.ms(360 + hash(i, 5) * 160);
        timeline.add(b.node, [{ transform: 'none' }, { transform: `translate(${px((hash(i, 9) - 0.5) * b.d * 1.5)}, ${px(g.H - b.y + 8)})` }], { duration: D, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, fx.start);
      });
    }
    toks.forEach((t) => turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start));
    const count = new Map();
    balls.forEach(({ m, t, o }) => {   // each drops into the ring that waits for it, bounces once and turns until it lies still
      const k = count.get(t) || 0, land = Math.min(fx.dur - 2, t.at + Math.min(k * 70, (t.next - t.at) * 0.5)), from = Math.max(0, land - 170), end = Math.min(fx.dur, land + clampN(t.next - land, 80, 300)), up = em * 1.25;
      count.set(t, k + 1);
      const y = (v) => `translateY(${px(v)})`;
      if (land - from < 20) track(m, [{ at: land, opacity: 0, transform: y(-up * 0.4), easing: 'ease-in' }, { at: Math.min(end, land + 70), opacity: 1, transform: y(0) }], fx.start);
      else track(m, [{ at: from, opacity: 0, transform: y(-up), easing: 'cubic-bezier(0.5, 0, 0.95, 0.6)' }, { at: from + (land - from) * 0.4, opacity: 1, transform: y(-up * 0.8), easing: 'cubic-bezier(0.5, 0.1, 0.95, 0.7)' }, { at: land, opacity: 1, transform: y(0), easing: 'cubic-bezier(0.1, 0.5, 0.5, 1)' }, { at: land + (end - land) * 0.45, opacity: 1, transform: y(-em * 0.13), easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }, { at: end, opacity: 1, transform: y(0) }], fx.start);
      track(m.in_, [{ at: from, transform: `rotate(${m.classList.contains('pic') ? -200 : -420}deg)`, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' }, { at: end, transform: 'none' }], fx.start);
      turn(o, 'var(--unlit)', getComputedStyle(m).getPropertyValue('--k') || 'var(--cur)', land, fx.start);
    });
  }

  /* ---------- Wayfinding ---------- */
  const POINT = 'M12 3.200L20 11.200l-2.300 2.300-4.100-4.100V20.800h-3.200V9.400L6.300 13.500 4 11.200Z';
  function plate(child, cls = '') {   // a pictogram on its square
    const p = hide(el('span', 'wf-p' + cls)), i = el('span', 'wf-i');
    i.append(child);
    p.append(i);
    return Object.assign(p, { i });
  }
  function buildWayfinding(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'wayfinding'), g = room(0.86, 0.86), seed = seedOf(line), tall = isPortrait();
    if (line) pictures(toks, line);
    const total = toks.reduce((s, t) => s + t.wide + 1, 0), LEAD = 1.5, most = Math.min(toks.length, tall ? 7 : 5);
    const write = (parts) => parts.map((p, r) => {
      const row = el('div', 'wf-r');
      const arrow = plate(Object.assign(el('span', 'wf-a')), ' arrow'), s = svgEl('svg', { viewBox: '0 0 24 24', focusable: 'false' });
      s.append(svgEl('path', { d: POINT }));
      arrow.i.firstChild.append(s);
      arrow.style.setProperty('--turn', [0, 45, 90, -45][(seed + r) % 4] * (rtl ? -1 : 1) + 'deg');
      if (line) row.append(arrow);
      const say = el('span', 'wf-t');
      row.append(say);
      p.forEach((t, i) => {
        if (i && !t.glue) say.append(' ');
        t.el = el('span', 's5-w', t.text);
        t.p = t.pic ? plate(icon(t.pic.id, 'wf-ico')) : null;
        if (t.p) { const q = el('span', 's5-g'); q.append(t.p, t.el); say.append(q); } else say.append(t.el);
      });
      return { row, arrow, p };
    });
    // As many rows as give the largest letters.
    let best = null;
    const tried = new Set();
    cur.style.fontSize = '100px';
    for (let r = 1; r <= most; r++) {
      const parts = split(toks, { target: total / r, max: (total / r) * 1.3, most: 99, runs: r }), key = parts.map((p) => p.length).join();
      if (tried.has(key)) continue;
      tried.add(key);
      const rows = write(parts);
      cur.replaceChildren(...rows.flatMap((q, i) => (i ? [' ', q.row] : [q.row])));
      if (line.includes('(')) markBacking('wayfinding');
      const wide = Math.max(...rows.map((q) => q.row.scrollWidth)) / 100, z = Math.min(g.bw / wide, g.bh / (rows.length * LEAD), g.H * 0.19 * currentScale * (line ? 1 : 0.5));
      if (!best || z > best.z * 1.02) best = { z, parts };
    }
    const rows = write(best.parts), step = best.z * clampN(g.bh / (best.parts.length * best.z), LEAD, 1.8), y0 = g.mid - (step * rows.length) / 2;
    cur.replaceChildren(...rows.flatMap((q, i) => (i ? [' ', q.row] : [q.row])));
    markBacking('wayfinding');
    cur.style.fontSize = px(best.z);
    const over = Math.max(...rows.map((q) => q.row.scrollWidth)) / g.bw;   // fonts drawn wider when small
    if (over > 1) cur.style.fontSize = px(best.z / over);
    const wide = Math.max(...rows.map((q) => q.row.scrollWidth)), left = tall ? (g.W - g.bw) / 2 : Math.max((g.W - g.bw) / 2, Math.min(g.W * 0.07, g.W - wide - 14));
    rows.forEach((q, i) => { q.y = y0 + i * step; Object.assign(q.row.style, { top: px(q.y), height: px(step), [rtl ? 'right' : 'left']: px(left) }); });
    if (!line) return;
    const band = hide(el('i', 'wf-band')), rules = hide(el('div', 'wf-rules'));
    band.style.height = px(step);
    rows.forEach((q, i) => { const l = el('i'); l.style.top = px(q.y); rules.append(l); if (i + 1 === rows.length) { const e = el('i'); e.style.top = px(q.y + step); rules.append(e); } });
    cur.before(rules, band);
    const at = (x, i) => `translate(${px(x)}, ${px(rows[i].y)})`;
    if (!fx) {   // still: the row with a picture in it is the one lit
      const i = Math.max(0, rows.findIndex((q) => q.p.some((t) => t.p)));
      band.style.transform = at(0, i);
      rows[i].row.classList.add('lit');
      return;
    }
    // The band comes in along the first row and goes down a row as each is sung. What it passes changes colour under it.
    const S = stage.getBoundingClientRect(), IN = fx.ms(300), path = [{ at: 0, transform: at(rtl ? g.W : -g.W, 0), easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)' }, { at: IN, transform: at(0, 0) }];
    rows.forEach((q, i) => {
      q.from = i ? Math.max(q.p[0].at - 90, IN + i) : 0;
      if (!i) return;
      path.push({ at: q.from, transform: at(0, i - 1), easing: EASE }, { at: Math.min(fx.dur, q.from + clamped(q.p[0], 260)), transform: at(0, i) });
    });
    for (let k = 1; k < path.length; k++) path[k].at = Math.max(path[k].at, path[k - 1].at);
    track(band, path, fx.start);
    rows.forEach((q, i) => {
      const off = i + 1 < rows.length ? rows[i + 1].from + 40 : null;
      const lit = (e) => { if (i) return q.from + 50; const b = boxIn(e, S), x = (rtl ? g.W - b.r : b.l) / g.W; return IN * clampN(x * 0.55 + 0.04, 0, 0.6); };   // the first row: as the band's edge gets there
      const both = (p, t0) => {
        turn(p, 'var(--sign)', 'var(--on)', t0, fx.start); turn(p.i, 'var(--on)', 'var(--sign)', t0, fx.start);
        if (off !== null) { turn(p, 'var(--on)', 'var(--sign)', off, fx.start, true); turn(p.i, 'var(--sign)', 'var(--on)', off, fx.start, true); }
      };
      both(q.arrow, lit(q.arrow));
      const a = Math.max(lit(q.arrow), q.p[0].at - 60);
      const go = Math.max(2, Math.min(460, fx.dur - a)), out = px(best.z);   // the arrow leaves the way it points and comes in again from behind
      track(q.arrow.i.firstChild.firstChild, [{ at: a, transform: 'none', easing: 'ease-in' }, { at: a + go * 0.34, transform: `translateY(-${out})` }, { at: a + go * 0.34, transform: `translateY(${out})`, easing: 'cubic-bezier(0.2, 1, 0.3, 1)' }, { at: a + go, transform: 'none' }], fx.start);
      q.p.forEach((t) => {
        const t0 = Math.min(lit(t.el), t.at);
        turn(t.el, 'var(--unlit)', 'var(--on-dim)', t0, fx.start);
        turn(t.el, 'var(--on-dim)', 'var(--on)', t.at, fx.start, true);
        if (off !== null) turn(t.el, 'var(--on)', 'var(--cur)', Math.max(off, t.at), fx.start, true);
        if (!t.p) return;
        both(t.p, Math.min(lit(t.p), t.at));
        timeline.add(t.p, [{ transform: 'none' }, { transform: 'scale(1.16)', offset: 0.4 }, { transform: 'none' }], { delay: t.at, duration: Math.max(1, Math.min(320, fx.dur - t.at)), easing: 'ease-out' }, fx.start);
      });
    });
  }

  /* ---------- Rich text ---------- */
  const TOOLS = ['bold', 'italic', 'under', 'tint', 'mark', 'link', 'code', 'smile'];   // the toolbar, from left to right
  const DRAWN = {
    mark: ['M14.200 4.200l5.600 5.600-7.800 7.800H8.800L6.400 15.200V12Z', 'M4 20.200h16'],
    link: ['M9.500 14.500l5-5M11 6.800l1.700-1.700a4.300 4.300 0 0 1 6.200 6.200L17.200 13M13 17.200l-1.700 1.700a4.300 4.300 0 0 1-6.200-6.200L6.800 11'],
    code: ['M8.500 7L3.500 12l5 5M15.500 7l5 5-5 5'],
    smile: ['M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17M8.600 14.200c1.700 2.600 5.100 2.600 6.800 0M9.200 9.600v.2M14.800 9.600v.2'],
  };
  const drawn = (id) => { const s = svgEl('svg', { viewBox: '0 0 24 24', focusable: 'false' }); for (const d of DRAWN[id]) s.append(svgEl('path', { d })); return s; };
  function buildRich(view) {
    const plan = new Map(), size = clampN(Math.min(screenH() * 0.052, screenW() * 0.075), 24, 54), foot = size * 2.6;
    const { cur, toks, text: line, fx } = sentence(view, 'richtext', {
      foot, size: [0.21, 0.165],
      prepare: ({ toks: all, text }) => {   // which words are formatted, and how: those that carry the line, at most every other word
        if (!text) return;
        pictures(all, text, 2);
        const kinds = ['bold', 'mark', 'under', 'link', 'italic', 'tint', 'code'].filter((k) => k !== 'code' || LATIN.test(text)), able = all.filter((t) => t.pic || (!t.back && !weak(t) && t.n > 1)), step = Math.max(1, Math.ceil(able.length / 5));
        let k = seedOf(text);
        able.forEach((t, i) => { if (t.pic) plan.set(t, 'smile'); else if (i % step === 0 || able.length < 3) plan.set(t, kinds[k++ % kinds.length]); });
        if (!plan.size) plan.set(longest(all), kinds[k % kinds.length]);
      },
      word: (t) => {
        const kind = plan.get(t);
        if (!kind) return null;
        // The word twice in one place as wide as the wider: plain, and as it will be. Only the second is text to a reader.
        const w = el('span', 's5-w rt-w'), on = el('span', 'rt-on', t.text), off = hide(el('span', 'rt-off'));
        w.dataset.kind = kind;
        off.dataset.t = t.text;
        t.sel = hide(el('i', 'rt-sel'));
        if (kind === 'smile') { t.face = hide(icon(t.pic.id, 'rt-ico')); on.append(t.face); off.append(icon(t.pic.id, 'rt-ico')); }   // the picture waits in the colour of the words to come, so its place isn't a gap
        w.append(t.sel, off, on);
        return Object.assign(w, { on, off });
      },
    });
    const bar = hide(el('div', 'rt-bar')), hi = el('i', 'rt-hi');
    bar.style.fontSize = px(size);
    bar.append(hi, ...TOOLS.map((id) => { const b = el('span', 'rt-b'); b.dataset.kind = id; if (DRAWN[id]) b.append(drawn(id)); else b.dataset.t = { bold: 'B', italic: 'I', under: 'U', tint: 'A' }[id]; return b; }));
    stage.append(bar);
    if (!line || !fx) { hi.style.opacity = 0; return; }
    const spots = [...bar.children].slice(1).map((b) => b.offsetLeft - hi.offsetLeft), list = toks.filter((t) => plan.has(t)), go = [];
    toks.forEach((t) => {
      const kind = plan.get(t);
      if (!kind) { turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); return; }
      // Selected as it is sung, formatted a moment later, let go when the next word comes.
      const T = clamped(t, 150), done = t.at + T, end = clampN(t.next, done + 1, Math.max(done + 1, Math.min(fx.dur, t.at + 1100))), { on, off } = t.el;
      track(t.sel, [{ at: t.at, opacity: 0 }, { at: t.at + Math.min(40, T * 0.4), opacity: 1 }, { at: end, opacity: 1 }, { at: Math.min(Math.max(end + 1, fx.dur), end + 90), opacity: 0 }], fx.start);
      turn(off, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
      timeline.add(off, [{ opacity: 1 }, { opacity: 0 }], { delay: done, duration: 1 }, fx.start);
      timeline.add(on, [{ opacity: 0 }, { opacity: 1 }], { delay: done, duration: 1 }, fx.start);
      if (t.face) timeline.add(t.face, [{ transform: 'scale(0.2) rotate(-25deg)' }, { transform: 'none' }], { delay: done, duration: Math.max(1, Math.min(300, fx.dur - done)), easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)' }, fx.start);
      const x = `translateX(${px(spots[TOOLS.indexOf(kind)])})`;   // the button goes down
      go.push({ at: t.at, opacity: 0, transform: x }, { at: t.at + T * 0.5, opacity: 1, transform: x }, { at: end, opacity: 1, transform: x }, { at: end + 60, opacity: 0, transform: x });
    });
    if (list.length) { for (let k = 1; k < go.length; k++) go[k].at = Math.max(go[k].at, go[k - 1].at); track(hi, go, fx.start); }
  }

  /* ---------- Metro ---------- */
  function buildMetro(view) {
    const { cur, toks, g, rows, fx, idle, text: line, rtl } = pack(view, 'metro', { w: 0.8, h: 0.88, gap: 0.36, air: 0.1, cap: 0.26, at: (r) => ({ foot: clampN(Math.min(r.H * 0.115, r.W * 0.15), 40, 124) }) });
    if (idle) return;
    pictures(toks, line);
    const S = stage.getBoundingClientRect(), F = clampN(Math.min(g.H * 0.115, g.W * 0.15), 40, 124), th = F * 0.15, map = hide(el('div', 'mt-map')), seed = seedOf(line), mid = (t) => (t.box.l + t.box.r) / 2;
    toks.forEach((t) => { t.box = boxIn(t.el, S); });
    const START = rtl ? g.W : 0, END = rtl ? 0 : g.W, way = rtl ? -1 : 1, long = F * 0.74;
    rows.forEach((r, i) => {   // each row is a line of its own: it comes in from one side and leaves on the other, except at the two ends
      const stops = r.toks, y = r.bottom + F * 0.45, final = i + 1 === rows.length, first = i === 0 && !(final && stops.length < 2), past = way * F * 0.46;   // the line ends a little past its last stop, at a buffer
      const a = first ? mid(stops[0]) - past : START, b = final ? mid(stops[stops.length - 1]) + past : END, l = Math.min(a, b), w = Math.max(1, Math.abs(b - a));
      const way1 = el('i', 'mt-l'), lit = el('i', 'mt-l lit'), train = el('i', 'mt-tr'), box = el('div', 'mt-row');
      box.style.setProperty('--k', `var(--k${(seed + i) % 3})`);
      for (const e of [way1, lit]) Object.assign(e.style, { left: px(l), width: px(w), top: px(y - th / 2), height: px(th) });
      lit.style.transformOrigin = rtl ? '100% 50%' : '0 50%';
      Object.assign(train.style, { top: px(y - F * 0.15), height: px(F * 0.3), width: px(long) });
      box.append(way1, lit, train);
      if (first) box.append(cap(a, y));
      if (final) box.append(cap(b, y));
      stops.forEach((t) => {
        const d = t.pic ? F * 0.6 : weak(t) ? F * 0.24 : F * 0.32, s = el('span', 'mt-s' + (t.pic ? ' pic' : '')), on = el('span', 'mt-on');
        Object.assign(s.style, { left: px(mid(t) - d / 2), top: px(y - d / 2), width: px(d), height: px(d) });
        if (t.pic) { s.append(icon(t.pic.id, 'mt-ico')); on.append(icon(t.pic.id, 'mt-ico')); }
        s.style.setProperty('--b', px(Math.max(2, F * 0.05)));
        s.append(on);
        box.append(s);
        t.on = on;
      });
      map.append(box);
      if (!fx) { train.style.visibility = 'hidden'; return; }
      // The train is at each stop when its word is sung, and leaves in time for the next.
      const path = [], ride = (at, x) => path.push({ at, x });
      stops.forEach((t, k) => {
        const x = mid(t), prev = k ? stops[k - 1] : null, before = prev ? prev.at : i ? rows[i - 1].toks[rows[i - 1].toks.length - 1].at : 0, gap = t.at - before, run = Math.min(gap * 0.6, 420);
        if (k) ride(t.at - run, mid(prev)); else if (!first) ride(t.at - run * 0.5, START - way * long);
        ride(t.at, x);
      });
      if (!final) { const from = stops[stops.length - 1], to = rows[i + 1].toks[0], run = Math.min((to.at - from.at) * 0.6, 420); ride(to.at - run, mid(from)); ride(to.at - run * 0.5, END + way * long); }
      for (let k = 1; k < path.length; k++) path[k].at = Math.max(path[k].at, path[k - 1].at);
      const go = 'cubic-bezier(0.45, 0.05, 0.3, 1)';
      if (path.length < 2) path.push({ ...path[0], at: path[0].at + 1 });
      track(lit, path.map((q) => ({ at: q.at, transform: `scaleX(${final && q.x === mid(stops[stops.length - 1]) ? 1 : clampN(((q.x - a) * way) / w, 0, 1).toFixed(4)})`, easing: go })), fx.start);
      track(train, path.map((q) => ({ at: q.at, transform: `translateX(${px(q.x - long / 2)})`, easing: go })), fx.start);
      stops.forEach((t) => track(t.on, [{ at: t.at, opacity: 0, transform: 'scale(1.5)', easing: EASE }, { at: t.at + clamped(t, 200), opacity: 1, transform: 'none' }], fx.start));
    });
    function cap(x, y) { const c = el('i', 'mt-cap'), h = F * 0.6; Object.assign(c.style, { left: px(x - th * 0.42), top: px(y - h / 2), width: px(th * 0.84), height: px(h) }); return c; }
    cur.prepend(map);
    if (fx) sing(toks, fx);
  }

  /* ---------- Lyric cards (drawn by share.js) ----------
     prep: which words carry something. width: a word with the room for it. draw: the finished lines, all sung. */
  const cardWords = (line) => line.split(/\s+/).filter(Boolean).map((text) => ({ text, n: [...text].length, back: /^\(|\)$/.test(text) }));
  function cardPlan(lines, alone = true) {   // word -> its picture ({ id }), or { whole } for the word a line without one turns to
    const m = new Map();
    for (const line of lines) {
      const toks = cardWords(line);
      if (!toks.length) continue;
      const some = pictures(toks, line);
      toks.forEach((t) => { if (t.pic && !m.has(t.text)) m.set(t.text, { id: t.pic.id, k: m.size }); });
      if (!some && alone) { const t = longest(toks); if (!m.has(t.text)) m.set(t.text, { whole: true, k: m.size }); }
    }
    return m;
  }
  const eachWord = (o, fn) => o.rows.forEach((r, i) => r.words.forEach((q, j) => fn(q, r, i, j)));
  const BEFORE = { switch: 1.74, slider: 2.42, button: 1.06, tick: 1.06 };   // em before the word
  const cards = {
    jackpot: {
      scene: 'card', lead: 1.26, maxEm: 0.14, prep: (lines) => cardPlan(lines),
      width: (x, st, w, z) => { const c = st.plan.get(w); return x.measureText(w).width + (c ? (c.id ? 1.38 : 0.4) * z : 0); },
      draw(o) {
        const { x, st, p, v, cur, cap, W, H } = o, ink = v('--k-ink', '#2A0E10'), win = v('--win', '#FFC93C');
        if (getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() !== 'none') o.radial(x, W, H, 0.5, 0.5, 0.7, 0.6, [[0, 'rgba(58, 20, 28, 0.6)'], [1, 'rgba(58, 20, 28, 0)']]);
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), h = (c?.id ? 1.02 : 1.14) * p, w = c?.id ? 1.24 * p : q.w, t = r.bl - cap / 2 - h / 2;
          if (c) {
            x.fillStyle = win; o.roundRect(x, q.l, t, w, h, 0.2 * p); x.fill();
            const g = x.createLinearGradient(0, t, 0, t + h), dark = o.mix(ink, 30, 'transparent'), none = o.mix(ink, 0.4, 'transparent');
            g.addColorStop(0, dark); g.addColorStop(0.22, none); g.addColorStop(0.78, none); g.addColorStop(1, dark); x.fillStyle = g; x.fill();
            if (c.id) o.picture(c.id, q.l + w / 2, t + h / 2, 0.72 * p, ink);
          }
          x.fillStyle = c?.whole ? ink : cur; x.fillText(q.word, q.l + (c ? (c.id ? 1.38 : 0.2) * p : 0), r.bl);
        });
      },
    },
    switches: {
      scene: 'card', lead: 1.26, maxEm: 0.13,
      prep: (lines) => { const m = cardPlan(lines); m.forEach((c) => { c.kind = c.id ? ['switch', 'button', 'slider'][c.k % 3] : ['switch', 'tick'][c.k % 2]; }); return m; },
      width: (x, st, w, z) => { const c = st.plan.get(w); return x.measureText(w).width + (c ? BEFORE[c.kind] * z : 0); },
      draw(o) {
        const { x, st, p, v, cur, cap } = o, ink = v('--k-ink', '#0A1210'), knob = v('--knob', '#FFFFFF'), disc = (cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), mid = r.bl - cap / 2;
          if (c) {
            const k = v('--k' + (c.k % 3), '#5FE08A');
            if (c.kind === 'switch') { const h = 0.86 * p, w = 1.58 * p, kx = q.l + w - 0.43 * p; x.fillStyle = k; o.roundRect(x, q.l, mid - h / 2, w, h, h / 2); x.fill(); disc(kx, mid, 0.36 * p, knob); if (c.id) o.picture(c.id, kx, mid, 0.45 * p, v('--knob-ink', ink)); }
            else if (c.kind === 'slider') { const w = 2.26 * p, kx = q.l + w - 0.38 * p; x.fillStyle = k; o.roundRect(x, q.l + 0.1 * p, mid - 0.1 * p, w - 0.3 * p, 0.2 * p, 0.1 * p); x.fill(); disc(kx, mid, 0.38 * p, v('--slide', '') || o.mix(k, 45, knob)); o.picture(c.id, kx, mid, 0.47 * p, ink); }
            else if (c.kind === 'button') { disc(q.l + 0.45 * p, mid, 0.45 * p, k); o.picture(c.id, q.l + 0.45 * p, mid, 0.56 * p, ink); }
            else { x.fillStyle = k; o.roundRect(x, q.l, mid - 0.45 * p, 0.9 * p, 0.9 * p, 0.24 * p); x.fill(); x.save(); x.translate(q.l + 0.08 * p, mid - 0.37 * p); x.scale((0.74 * p) / 24, (0.74 * p) / 24); x.strokeStyle = ink; x.lineWidth = 3.4; x.lineCap = x.lineJoin = 'round'; x.stroke(new Path2D(TICK)); x.restore(); }
          }
          x.fillStyle = cur; x.fillText(q.word, q.l + (c ? BEFORE[c.kind] * p : 0), r.bl);
        });
      },
    },
    marbles: {
      scene: 'card', lead: 1.24, maxEm: 0.14, prep: (lines) => ({ pics: [...cardPlan(lines, false).values()], none: !lines.some((l) => LATIN.test(l) && /o/i.test(l)) }),
      draw(o) {
        const { x, st, p, v, cur, fg } = o, ink = v('--k-ink', '#14101A'), { pics, none } = st.plan;
        let n = 0;
        const ball = (cx, cy, d) => {
          const k = v('--k' + (n % 3), '#FF8F6B'), j = v('--k' + ((n + 1) % 3), '#6FD3E8'), pic = pics.length ? pics[n % pics.length] : null, r = d / 2;
          n++;
          x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip();
          const g = x.createRadialGradient(cx - r * 0.28, cy - r * 0.4, 0, cx - r * 0.28, cy - r * 0.4, d * 0.95); g.addColorStop(0, o.mix(k, 62, '#FFFFFF')); g.addColorStop(0.5, k); g.addColorStop(1, o.mix(k, 72, o.bg)); x.fillStyle = g; x.fillRect(cx - r, cy - r, d, d);
          if (pic) o.picture(pic.id, cx, cy, d * 0.66, ink);
          else for (const [w, h, c] of [[0.56, 0.26, o.mix(k, 22, '#FFFFFF')], [0.46, 0.15, j]]) { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, w * d, h * d, -0.6, 0, 7); x.fill(); }
          x.fillStyle = 'rgba(255, 255, 255, 0.86)'; x.beginPath(); x.ellipse(cx - r * 0.32, cy - r * 0.56, r * 0.34, r * 0.22, -0.49, 0, 7); x.fill();
          x.restore();
        };
        o.say(cur);
        eachWord(o, (q, r) => {
          if (LATIN.test(q.word)) [...q.word].forEach((c, i, all) => {
            if (!/[oO]/.test(c)) return;
            const l = q.l + x.measureText(all.slice(0, i).join('')).width, m = x.measureText(c), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, d = Math.min(Math.max(w, h) * 1.02, w * 1.14);
            const cx = l + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, cy = r.bl - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
            x.fillStyle = v('--k' + (n % 3), fg); x.fillText(c, l, r.bl); ball(cx, cy, d);
          });
        });
        if (none) ball(Math.min(o.end.l + o.end.w + 0.42 * p, o.W - 0.3 * p), o.end.bl - 0.27 * p, 0.54 * p);
      },
    },
    wayfinding: {
      scene: 'card', align: 'left', lead: 1.5, maxEm: 0.12, room: [1.34, 0, 0], prep: (lines) => cardPlan(lines, false),
      width: (x, st, w, z) => x.measureText(w).width + (st.plan.has(w) ? 1.14 * z : 0),
      draw(o) {
        const { x, st, p, v, cur, cap, rows, end, B, W } = o, sign = v('--sign', '#FFC61A'), on = v('--on', '#14120A'), rule = o.mix(o.fg, 14, o.bg), thick = Math.max(2, 0.02 * p);
        x.fillStyle = rule; rows.forEach((r) => x.fillRect(0, r.top - thick / 2, W, thick));
        x.fillStyle = sign; x.fillRect(0, end.top, W, B.rowH);
        const plate = (l, mid, lit, fn) => { x.fillStyle = lit ? on : sign; o.roundRect(x, l, mid - 0.49 * p, 0.98 * p, 0.98 * p, 0.12 * p); x.fill(); fn(l + 0.49 * p, mid, lit ? sign : on); };
        rows.forEach((r, i) => {
          const lit = r === end, mid = r.top + B.rowH / 2, l = o.area.l;
          plate(l, mid, lit, (cx, cy, c) => { x.save(); x.translate(cx, cy); x.rotate([0, 45, 90, -45][(rows.length + i) % 4] * Math.PI / 180); x.scale((0.74 * p) / 24, (0.74 * p) / 24); x.translate(-12, -12); x.fillStyle = c; x.fill(new Path2D(POINT)); x.restore(); });
          const bl = mid + cap / 2;
          r.words.forEach((q) => { const c = st.plan.get(q.word); if (c) plate(q.l, mid, lit, (cx, cy, k) => o.picture(c.id, cx, cy, 0.72 * p, k)); x.fillStyle = lit ? on : cur; x.fillText(q.word, q.l + (c ? 1.14 * p : 0), bl); });
        });
      },
    },
    richtext: {
      scene: 'card', lead: 1.26, maxEm: 0.13, room: [0, 0, 1.2],
      prep: (lines) => {
        const m = cardPlan(lines, false), kinds = ['bold', 'mark', 'under', 'link', 'italic', 'tint'];
        lines.forEach((line) => { let k = seedOf(line); const able = cardWords(line).filter((t) => !t.back && !weak(t) && t.n > 1 && !m.has(t.text)); able.forEach((t, i) => { if (i % 2 === 0 && !m.has(t.text)) m.set(t.text, { kind: kinds[k++ % kinds.length] }); }); });
        return m;
      },
      width: (x, st, w, z) => { const c = st.plan.get(w); if (c?.kind !== 'bold') return x.measureText(w).width + (c?.id ? 0.96 : c?.kind === 'mark' ? 0.24 : 0) * z; const was = x.font; x.font = was.replace(/\b\d{3}\b/, '900'); const n = x.measureText(w).width; x.font = was; return n; },
      draw(o) {
        const { x, st, p, v, cur, cap, desc } = o, k0 = v('--k0', '#FFE066'), link = v('--k1', '#7FB2FF'), rule = (l, y, w, h, c) => { x.fillStyle = c; x.fillRect(l, y, w, h); }, plain = x.font;
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), kind = c?.id ? 'smile' : c?.kind;
          x.fillStyle = kind === 'link' ? link : kind === 'tint' ? v('--k2', '#FF9C85') : cur;
          if (kind === 'mark') { rule(q.l, r.bl - cap - 0.2 * p, q.w, cap + 0.2 * p + Math.max(desc * 0.8, 0.2 * p), k0); x.fillStyle = v('--k-ink', '#17130A'); x.fillText(q.word, q.l + 0.12 * p, r.bl); }
          else if (kind === 'bold') { x.font = plain.replace(/\b\d{3}\b/, '900'); x.fillText(q.word, q.l, r.bl); x.font = plain; }
          else if (kind === 'italic') { x.save(); x.translate(q.l, r.bl); x.transform(1, 0, -0.2, 1, 0, 0); x.fillText(q.word, 0, 0); x.restore(); }
          else x.fillText(q.word, q.l, r.bl);
          if (kind === 'under' || kind === 'link') rule(q.l, r.bl + 0.13 * p, q.w, Math.max(3, 0.06 * p), kind === 'link' ? link : cur);
          if (kind === 'smile') o.picture(c.id, q.l + q.w - 0.41 * p, r.bl - cap / 2, 0.82 * p, k0);
        });
        // the toolbar, under the lines
        const z = Math.min(46, o.area.w / 13), w = z * 1.44 * TOOLS.length + z * 0.32, h = z * 1.62, l = (o.W - w) / 2, t = o.bottom + 0.42 * p;
        x.fillStyle = v('--bar', '#20232D'); o.roundRect(x, l, t, w, h, z * 0.42); x.fill();
        const c = o.mix(o.fg, 76, v('--bar', '#20232D')), names = { bold: ['B', '900'], italic: ['I', 'italic 700'], under: ['U', '650'], tint: ['A', '650'] };
        TOOLS.forEach((id, i) => {
          const cx = l + z * 0.16 + z * 1.44 * (i + 0.5), cy = t + h / 2;
          if (DRAWN[id]) { x.save(); x.translate(cx - z * 0.42, cy - z * 0.42); x.scale((z * 0.84) / 24, (z * 0.84) / 24); x.strokeStyle = c; x.lineWidth = 2; x.lineCap = x.lineJoin = 'round'; DRAWN[id].forEach((d) => x.stroke(new Path2D(d))); x.restore(); return; }
          x.font = `${names[id][1]} ${z * 0.72}px "Inter", system-ui, sans-serif`; x.fillStyle = c; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(names[id][0], cx, cy); x.textAlign = 'left'; x.textBaseline = 'alphabetic';
          if (id === 'under' || id === 'tint') rule(cx - z * 0.24, cy + z * 0.4, z * 0.48, Math.max(3, z * (id === 'tint' ? 0.12 : 0.06)), id === 'tint' ? v('--k2', '#FF9C85') : c);
        });
      },
    },
    metro: {
      scene: 'card', lead: 1.98, maxEm: 0.12, prep: (lines) => cardPlan(lines, false),
      draw(o) {
        const { x, st, p, v, rows, W } = o, F = 0.62 * p, stop = v('--stop', '#FFFFFF'), seed = rows.length;
        o.say(o.cur);
        const S = rows.map((r) => ({ y: r.bl + 0.62 * p, mids: r.words.map((q) => q.l + q.w / 2) }));
        S.forEach(({ y, mids }, i) => {
          const first = i === 0 && !(S.length === 1 && mids.length < 2), final = i + 1 === S.length, a = first ? mids[0] - F * 0.5 : 0, b = final ? mids[mids.length - 1] + F * 0.5 : W, th = 0.12 * p, k = v('--k' + ((seed + i) % 3), '#FF6B5E');
          x.fillStyle = k; x.fillRect(a, y - th / 2, b - a, th);
          for (const X of [first && a, final && b]) if (X !== false) x.fillRect(X - th * 0.42, y - F * 0.36, th * 0.84, F * 0.72);
          rows[i].words.forEach((q, j) => {
            const c = st.plan.get(q.word), d = c ? F * 0.92 : weak({ text: q.word }) ? F * 0.36 : F * 0.48, e = Math.max(3, F * 0.08);
            x.beginPath(); x.arc(mids[j], y, d / 2 - e / 2, 0, 7); x.fillStyle = c ? stop : o.bg; x.fill(); x.lineWidth = e; x.strokeStyle = stop; x.stroke();
            if (c) o.picture(c.id, mids[j], y, d * 0.7, v('--k-ink', '#0C0E12'));
          });
        });
      },
    },
  };

  window.spKit.cards = { ...window.spKit.cards, ...cards };
  window.spKit.fifth = { REEL, CONTROLS, TOOLS, DRAWN, POINT, TICK, ringOf, pictures, weak, longest, seedOf, cardPlan, cardWords, eachWord, sentence, follows, keep, clamped, hide };   // for the files that come after
  Object.assign(LAYOUTS, { jackpot: buildJackpot, switches: buildSwitches, marbles: buildMarbles, wayfinding: buildWayfinding, richtext: buildRich, metro: buildMetro });
  // The panel's tiles are made before this file runs: the pictures in them.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c); });
  const before = (c, n) => c.lastElementChild?.before(n, ' ');
  art('jackpot', (c) => { const w = el('span', 'jp-w'); w.append(icon('cloud', 'jp-ico')); before(c, w); });
  art('switches', (c) => { const s = CONTROLS.switch('cloud'); s.dataset.kind = 'switch'; before(c, s); });
  art('wayfinding', (c) => { const a = el('span', 'wf-p'); a.append(icon('cloud', 'wf-ico')); before(c, a); });
  invalidate();   // in case a line was drawn before this file arrived
})();

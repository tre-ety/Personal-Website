/* Lyrical: nine more Special styles (25 Dec 2026, Miguel: "these are my favourites, give me new styles ... similar or inspired
   from these chosen"). Each takes after one of his six favourites:

   - Lock screen (Late texts): every line is a notification under a large clock; the last ones wait in a pile behind it.
   - Voice note (Late texts): the line as a voice message, its wave drawn from its letters and played as it is sung.
   - Suggested (Source): a search box. The line is typed over its own grey completion; the next lines are the suggestions.
   - Cursors (Rebus): the artist's cursor goes from word to word and selects each one, as in a shared drawing.
   - Capsules (Rebus): the sentence opens up and a coloured capsule with a picture grows between the words.
   - Cold window (Afterglow): breath on a window at night, the words written in it with a finger, and a drip or two.
   - Autofocus (Afterglow): the line in two to four phrases at different distances; a camera focuses on each in turn.
   - Gallery (Sleeve): the song's cover hung on a wall, the lyrics lettered beside it, with a label.
   - Shop signs (Mixed type): every word another shop's sign at night, switched on as it is sung.

   What the six favourites share, and these keep: a dark, quiet background, words of a middling size that are never bent,
   one familiar object, words landing one by one, and one coloured thing per line. No border that moves (24 Dec).

   As in the other files: everything runs on the song clock, one animation per element and property where possible, nothing
   moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line is shown, still.

   Uses window.spKit (special.js, special2.js, special3.js) and lyrical.js's page globals. Names are in STYLES and colours for
   covers in coverVars/albumVars (lyrical.js); looks, clocks and tiles in special4.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, moving, EASE, LATIN, JOINED, begin, room, evenRows, rowWidth, lineFont, turn, boxIn, needFonts, split, pictureFor, icon, pack, hash } = window.spKit;
  const px = (v) => v.toFixed(1) + 'px';
  const text = (lines, i) => (i >= 0 && i < lines.length ? lines[i].text : '');
  const hide = (e) => { e.setAttribute('aria-hidden', 'true'); return e; };
  const clamped = (t, ms) => Math.max(1, Math.min(ms, t.next - t.at));   // how long a word's own movement may take
  const drawing = (box, ...paths) => { const s = svgEl('svg', { viewBox: box, focusable: 'false' }); for (const p of paths) s.append(svgEl('path', typeof p === 'string' ? { d: p } : p)); return hide(s); };

  /* The words written into `host` as running text, each in a span of its own. */
  function write(host, toks, layout) {
    toks.forEach((t, i) => { if (i && !t.glue) host.append(' '); t.el = el('span', 's4-w', t.text); host.append(t.el); });
    markBacking(layout);   // before anything is measured: words in brackets are smaller
  }
  /* Words wait in grey, take the lyric colour as they are sung, and are a little larger until the next one comes. */
  function say(toks, fx, { now = 'var(--cur)', then = 'var(--fg)', pop = 1.05, W = screenW() } = {}) {
    const at = pop > 1 ? toks.map((t) => t.el.getBoundingClientRect()) : [], left = pop > 1 ? stage.getBoundingClientRect().left : 0;
    toks.forEach((t, i) => {
      const last = i + 1 === toks.length;
      turn(t.el, 'var(--unlit)', now, t.at, fx.start);
      if (!last && then !== now) turn(t.el, now, then, toks[i + 1].at, fx.start, true);
      if (pop <= 1) return;
      const r = at[i], k = Math.min(pop, 1 + (2 * Math.max(0, Math.min(r.left - left, W - r.right + left) - 4)) / Math.max(1, r.width));   // never past the edge
      const up = t.at + clamped(t, 160), end = Math.max(up, Math.min(t.next, fx.dur - 1));
      track(t.el, [{ at: t.at, transform: 'scale(1)', easing: EASE }, { at: up, transform: `scale(${k.toFixed(3)})` }, { at: end, transform: `scale(${k.toFixed(3)})`, easing: EASE }, { at: Math.max(end + 1, Math.min(fx.dur, end + 220)), transform: 'scale(1)' }], fx.start);
    });
  }
  const longest = (toks) => toks.reduce((m, t) => (t.n > m.n ? t : m), toks[0]);
  const last = new Map();   // per style: what the last drawing left on screen, for the change of line
  const follows = (key, view) => { const w = last.get(key); return w && w.track === player.trackId && w.idx === view.idx - 1 && w.size === screenW() + 'x' + screenH() ? w : null; };
  const keep = (key, view, more) => last.set(key, { track: player.trackId, idx: view.idx, size: screenW() + 'x' + screenH(), ...more });

  /* ---------- Lock screen ---------- */
  const artistName = () => player.item?.artists?.[0]?.name || player.item?.name || 'Lyrical';
  function buildLock(view) {
    const { cur, toks, fx, text: line } = begin(view, 'lockscreen'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const box = el('div', 'lo'), pile = el('div', 'lo-pile'), big = H >= 480;
    const T = big ? Math.min(H * 0.17, W * (tall ? 0.25 : 0.17)) : 0, top = big ? H * (tall ? 0.09 : 0.065) : 76;
    box.style.top = px(top); box.style.width = px(Math.min(W * (tall ? 0.9 : 0.72), H * 1.3));
    if (big) {
      const head = el('div', 'lo-head'), d = new Date();
      head.style.fontSize = px(T);
      head.append(hide(el('span', 'lo-date', d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''))), ...nowIn('lo-now'));
      box.append(head);
    }
    // The notification: who, when, the line, and a picture if a word in it has one.
    const front = el('div', 'lo-card'), bar = hide(el('div', 'lo-bar')), body = el('div', 'lo-body'), app = el('span', 'lo-app');
    app.append(icon('music-notes', 'lo-ico'));
    bar.append(app, el('b', '', artistName()), el('span', 'lo-when', idx < 0 ? '' : 'now'));
    write(cur, toks, 'lockscreen');
    body.append(cur);
    const pic = line ? toks.map((t) => pictureFor(t.text, false)).filter(Boolean).pop() : null, thumb = pic && hide(el('span', 'lo-pic'));
    if (thumb) { thumb.append(icon(pic.id, 'lo-ico')); body.append(thumb); }
    front.append(bar, body);
    let earlier = 0;
    for (let i = idx - 1; i >= 0 && earlier < 2; i--) if (lines[i].text) earlier++;
    const backs = Array.from({ length: earlier }, (_, k) => { const c = hide(el('div', 'lo-card lo-back')); c.dataset.k = k + 1; return c; });
    pile.append(...backs.slice().reverse(), front);
    box.append(pile);
    stage.append(box);
    const cap = Math.min(H * 0.088, W * (tall ? 0.082 : 0.062)) * currentScale * fontFit(), left = stage.getBoundingClientRect().top + H - Math.max(28, H * 0.05) - pile.getBoundingClientRect().top;
    bar.style.fontSize = px(clampN(cap * 0.4, 14, 34));
    if (thumb) thumb.style.fontSize = px(cap);
    fillFit(cur, cur.clientWidth, Math.max(60, left - bar.offsetHeight - cap * 1.4), Math.max(18, cap), 15);
    const peek = clampN(cap * 0.34, 10, 26), tallest = Math.min(left - peek * 2, bar.offsetHeight + cap * 3.7);
    if (front.offsetHeight < tallest && line) front.style.minHeight = px(Math.min(tallest, front.offsetHeight + cap * 1.2));   // room for a second row, so the pile hardly changes height
    const pose = (k) => `translateY(${px(peek * k)}) scale(${(1 - 0.055 * k).toFixed(3)})`;
    backs.forEach((c, i) => { c.style.transform = pose(i + 1); });
    const was = fx && follows('lock', view);
    keep('lock', view, { node: front.cloneNode(true) });
    if (!fx) return;
    // It drops in from above; the one that was there goes back a place in the pile, and so does the one behind that.
    const D = fx.ms(440);
    timeline.add(front, [{ opacity: 0, transform: `translateY(${px(-cap * 0.8)}) scale(0.94)` }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], { duration: D, easing: 'cubic-bezier(0.2, 1.05, 0.3, 1)' }, fx.start);
    if (was) {
      backs.forEach((c, i) => timeline.add(c, [{ transform: i ? pose(i) : 'none' }, { transform: pose(i + 1) }], { duration: D, easing: EASE }, fx.start));
      if (backs[0]) {   // its words fade as it goes back
        const old = el('div', 'lo-gone');
        old.append(...was.node.childNodes);
        old.querySelector('.line')?.classList.remove('current');
        backs[0].append(old);
        timeline.add(old, [{ opacity: 1 }, { opacity: 0 }], { duration: D * 0.6 }, fx.start);
      }
    }
    if (thumb) timeline.add(thumb, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { delay: Math.min(260, fx.dur * 0.2), duration: fx.ms(320), easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' }, fx.start);
    say(toks, fx, { pop: 1.04, then: 'var(--cur)' });
  }

  /* ---------- Voice note ---------- */
  /* The wave comes from the letters, not from the music (Spotify gives web apps no sound to read): a stroke or two a letter,
     vowels tall, other letters lower, and a low stroke for each space. The same words always look the same. */
  const strokes = (t, i) => graphemes(t.text).flatMap((c, k) => {
    const open = /[aeiouyàâäáãåéèêëíìîïóòôöõúùûü]/i.test(c), h = hash(c.codePointAt(0), k + i * 7);
    return [open ? 0.62 + h * 0.38 : 0.26 + h * 0.36];
  });
  function wave(toks, width, high, cls) {   // one drawing a word, so that a word can jump by itself
    const all = toks.map((t, i) => [...strokes(t, i), 0.12]), n = all.reduce((s, a) => s + a.length, 0) - 1, most = Math.floor(width / 7);
    const per = Math.max(1, Math.ceil(n / most)), k = Math.max(1, Math.min(4, Math.floor(most / Math.max(1, n))));   // long lines leave strokes out, short ones repeat them
    const list = all.map((a, i) => (per > 1 ? a.filter((_, j) => j % per === 0) : a.flatMap((h, j) => Array.from({ length: k }, (_, q) => clampN(h * (q ? 0.62 + hash(j + i, q) * 0.5 : 1), 0.1, 1)))));
    const count = list.reduce((s, a) => s + a.length, 0), step = Math.min(width / count, high * 0.3), w = hide(el('div', cls));
    let x = 0;
    const parts = list.map((a) => {
      const g = el('span', 'vn-g'), s = svgEl('svg', { viewBox: `0 0 ${(a.length * step).toFixed(1)} ${high.toFixed(1)}`, focusable: 'false' });
      s.append(svgEl('path', { 'stroke-width': (step * 0.52).toFixed(2), d: a.map((h, j) => { const half = Math.max(0.1, (h * high) / 2 - step * 0.26); return `M${((j + 0.5) * step).toFixed(1)} ${(high / 2 - half).toFixed(1)}v${(half * 2).toFixed(1)}`; }).join('') }));
      g.append(s);
      Object.assign(g.style, { left: px(x), width: px(a.length * step), height: px(high) });
      w.append(g);
      const p = { g, x, r: x + (a.length - (per > 1 ? 0.5 : k)) * step };
      x += a.length * step;
      return p;
    });
    w.style.width = px(x); w.style.height = px(high);
    return { w, parts, width: x };
  }
  const PLAY = 'M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z', PAUSE = 'M7 5h3.4v14H7ZM13.6 5H17v14h-3.4Z';
  const clockOf = (ms) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const sideAt = (lines, i) => { let n = 0; for (let k = 0; k < i; k++) if (lines[k].text) n++; return (n >> 1) % 2; };   // two lines to a side, as in Late texts
  function buildVoice(view) {
    const { cur, toks, fx, text: line, rtl } = begin(view, 'voicenote'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const cap = Math.min(H * 0.092, W * (tall ? 0.088 : 0.062)) * currentScale * fontFit(), wide = Math.min(W * (tall ? 0.9 : 0.74), H * 1.5), high = clampN(cap * 1.35, 30, H * 0.15), pad = cap * 0.55;
    const thread = el('div', 'vn'), side = idx >= 0 ? sideAt(lines, idx) : 0;
    thread.style.width = px(Math.min(W * 0.94, wide * (tall ? 1.02 : 1.16)));
    // The message before: played, small, its words beside it.
    let p = idx - 1;
    while (p >= 0 && !lines[p].text) p--;
    let old = null;
    if (p >= 0 && H > 420) {
      old = el('div', 'vn-b vn-old');
      old.dataset.side = sideAt(lines, p) ? 'right' : 'left';
      const l = lineEl(lines[p].text, 'context'), s = clampN(cap * 0.46, 15, 34), mini = wave(lines[p].text.split(/\s+/).filter(Boolean).slice(0, 6).map((t) => ({ text: t })), s * 4, s * 1.1, 'vn-wave');
      old.style.fontSize = px(s);
      old.append(hide(Object.assign(el('span', 'vn-play'), {})), mini.w, l);
      old.firstChild.append(drawing('0 0 24 24', PLAY));
      thread.append(old);
    }
    const b = el('div', 'vn-b vn-now' + (line ? '' : ' idle')), row = el('div', 'vn-row'), btn = hide(el('span', 'vn-play'));
    b.dataset.side = side ? 'right' : 'left';
    b.style.width = px(wide); b.style.padding = `${px(pad * 0.8)} ${px(pad)}`; b.style.fontSize = px(cap);
    btn.append(drawing('0 0 24 24', PAUSE));
    btn.style.fontSize = px(high * 0.92);
    const when = hide(el('span', 'vn-when', idx >= 0 ? clockOf(lines[idx].t) : '0:00'));
    when.style.fontSize = px(clampN(cap * 0.38, 14, 30));
    row.append(btn, when);
    write(cur, toks, 'voicenote');
    b.append(row, cur);
    thread.append(b);
    stage.append(thread);
    fillFit(cur, cur.clientWidth, H * (old ? 0.44 : 0.52), cap, 15);
    const free = row.clientWidth - btn.offsetWidth - when.offsetWidth - pad * 1.5;
    const grey = wave(line ? toks : [{ text: '.' }], free, high, 'vn-wave'), box = el('div', 'vn-track');
    box.style.width = px(grey.width); box.style.height = px(high);
    if (rtl) box.style.scale = '-1 1';
    const lit = wave(line ? toks : [{ text: '.' }], free, high, 'vn-wave vn-lit'), mask = hide(el('div', 'vn-mask')), dot = hide(el('i', 'vn-dot'));
    mask.append(lit.w);
    box.append(grey.w, mask, dot);
    btn.after(box);
    if (!fx) { if (!line) mask.style.visibility = dot.style.visibility = 'hidden'; else dot.style.transform = `translateX(${px(grey.width)})`; return; }
    // Played: a window opens over the coloured wave, word by word, with a dot at its edge.
    const X = grey.width, path = [];
    toks.forEach((t, i) => { path.push({ at: t.at, x: grey.parts[i].x }, { at: Math.max(t.at + 1, Math.min(t.next, fx.dur)), x: i + 1 < toks.length ? grey.parts[i + 1].x : X }); });
    const go = (e, f) => track(e, path.map((q) => ({ at: q.at, transform: `translateX(${px(f(q.x))})` })), fx.start);
    go(mask, (x) => x - X); go(lit.w, (x) => X - x); go(dot, (x) => x);
    toks.forEach((t, i) => {
      const T = clamped(t, 420);
      for (const w of [grey, lit]) timeline.add(w.parts[i].g, [{ transform: 'none', easing: 'ease-out' }, { transform: 'scaleY(1.32)', offset: 0.3, easing: 'ease-in-out' }, { transform: 'scaleY(0.9)', offset: 0.68 }, { transform: 'none' }], { delay: t.at, duration: T }, fx.start);
    });
    const D = fx.ms(420), rise = b.offsetHeight * 0.5;
    timeline.add(b, [{ opacity: 0, transform: `translateY(${px(rise)}) scale(0.94)` }, { opacity: 1, transform: 'none' }], { duration: D, easing: 'cubic-bezier(0.22, 1.12, 0.36, 1)' }, fx.start);
    if (old) timeline.add(old, [{ opacity: 0, transform: `translateY(${px(rise)})` }, { opacity: 1, transform: 'none' }], { duration: D, easing: EASE }, fx.start);
    say(toks, fx, { pop: 1.04, now: 'var(--ink)', then: 'var(--ink)' });
  }

  /* ---------- Suggested ---------- */
  const GLASS = { d: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.300 15.300L20.500 20.500', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' };
  const AGAIN = { d: 'M4.200 9.500a8.200 8.200 0 1 1-.4 4.200M3.600 4.800v4.900h4.900M12 7.800v4.600l3.100 1.900', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const CROSS = { d: 'M6.500 6.500l11 11M17.500 6.500l-11 11', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' };
  const ENTER = { d: 'M19 6v5.500a2 2 0 0 1-2 2H5.500M9.500 9.300L5.300 13.500l4.200 4.200', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  function buildSuggested(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'suggested'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const cap = Math.min(H * 0.092, W * (tall ? 0.082 : 0.06)) * currentScale * fontFit(), box = el('div', 'su'), field = el('div', 'su-field'), list = el('div', 'su-list');
    const top = Math.max(84, H * (tall ? 0.16 : 0.13));
    box.style.top = px(top); box.style.width = px(Math.min(W * (tall ? 0.92 : 0.8), H * 1.55));
    // The line, a letter at a time: grey until it is typed. Letters are for the eye; the line whole is beside them.
    const vis = hide(el('span', 'su-vis')), caret = hide(el('i', 'su-caret'));
    toks.forEach((t, i) => {
      if (i && !t.glue) vis.append(' ');
      const w = el('span', 's4-w');
      t.units = (JOINED.test(t.text) ? [t.text] : graphemes(t.text)).map((c) => { const l = el('span', 'su-l', c); w.append(l); return l; });
      vis.append(w);
    });
    cur.append(vis, el('span', 'sr', line || '♪'));
    const side = (d, cls) => { const s = hide(el('span', cls)); s.append(drawing('0 0 24 24', d)); return s; };
    field.append(side(GLASS, 'su-ico'), cur, side(CROSS, 'su-ico su-x'));
    box.append(field, list);
    stage.append(box);
    markBacking('suggested');
    field.style.fontSize = px(cap);
    fillFit(cur, cur.clientWidth, H * 0.42, cap, 15);
    // The suggestions: the lines to come. One that was sung before carries a clock with an arrow, like a search made before.
    const s = clampN(cap * 0.5, 16, 40), rowH = s * 2.05, room4 = H - Math.max(28, H * 0.04) - (list.getBoundingClientRect().top - stage.getBoundingClientRect().top) - s * 0.8, rows = [];
    list.style.fontSize = px(s);
    for (let i = idx + 1; i < lines.length && rows.length < 6 && (rows.length + 1) * rowH <= room4; i++) {
      if (!lines[i].text) continue;
      const r = el('div', 'su-r'), said = lines.slice(0, Math.max(0, idx + 1)).some((l) => l.text === lines[i].text), l = lineEl(lines[i].text, 'context' + (rows.length ? ' far' : ''));
      r.style.height = px(rowH);
      l.dir = 'auto';
      r.append(side(said ? AGAIN : GLASS, 'su-ico'), l);
      list.append(r);
      rows.push(r);
    }
    if (!rows.length) list.remove();
    const was = fx && follows('suggested', view);
    keep('suggested', view, {});
    if (!line) return;
    if (!fx) { for (const l of vis.querySelectorAll('.su-l')) l.style.color = 'var(--cur)'; return; }
    const C = cur.getBoundingClientRect(), edge = (l, at) => { const r = l.getBoundingClientRect(); return { at, transform: `translate(${px((rtl ? r.left : r.right) - C.left)}, ${px(r.top - C.top + r.height / 2)})`, easing: 'step-end' }; };
    const first = toks[0].units[0].getBoundingClientRect(), steps = [{ at: 0, transform: `translate(${px((rtl ? first.right : first.left) - C.left - 2)}, ${px(first.top - C.top + first.height / 2)})`, easing: 'step-end' }];
    caret.append(el('i'));
    cur.append(caret);
    toks.forEach((t) => {
      const T = Math.min(260, t.units.length * 36, (t.next - t.at) * 0.9);
      t.units.forEach((l, k) => { const at = Math.min(fx.dur, t.at + (T * k) / t.units.length); turn(l, 'var(--unlit)', 'var(--cur)', at, fx.start); steps.push(edge(l, at)); });
    });
    steps.push({ ...steps[steps.length - 1], at: steps[steps.length - 1].at + 1 });
    track(caret, steps, fx.start);
    // The list moves up a row as the line that was first in it is taken into the box.
    const D = fx.ms(360);
    if (was) rows.forEach((r, i) => timeline.add(r, [{ transform: `translateY(${px(rowH)})`, opacity: i + 1 === rows.length ? 0 : 1 }, { transform: 'none', opacity: 1 }], { duration: D, easing: EASE }, fx.start));
    // Just before the next line, its row is picked, as with the down arrow.
    const gone = idx + 1 < lines.length ? lines[idx + 1].t - lines[idx].t : null, sung = toks[toks.length - 1];
    if (rows[0] && gone && lines[idx + 1].text) {
      const hi = hide(el('i', 'su-hi')), key = side(ENTER, 'su-key');
      rows[0].prepend(hi); rows[0].append(key);
      const at = Math.max(sung.at + 60, gone - 520);
      if (gone - at > 90) for (const e of [hi, key]) timeline.add(e, [{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: Math.min(120, gone - at) }, fx.start);
      else { hi.style.opacity = 0; key.style.opacity = 0; }
    }
  }

  /* ---------- Cursors ---------- */
  const ARROW = 'M2 1.600L2 17.800L6.400 13.900L9.300 20.400L12.200 19.100L9.400 12.800L15.200 12.500Z';
  function pointer(name, cls) {   // an arrow with its owner's name on a tag: one to its right and one to its left, for words near the right-hand edge
    const c = hide(el('div', 'cu-c ' + cls));
    c.append(drawing('0 0 17 22', ARROW), el('b', '', name), el('b', 'left', name));
    return c;
  }
  const allArtists = () => { const a = (player.item?.artists || []).map((x) => x.name), s = a.slice(0, 2).join(' & '); return !a.length ? 'Lyrics' : a.length > 1 && s.length <= 24 && a.length < 3 ? s : a[0] + (a.length > 1 ? ' +' + (a.length - 1) : ''); };
  const tagSize = (g) => clampN(Math.min(g.H * 0.03, g.W * 0.042), 13, 30);
  function buildCursors(view) {   // rows stand far enough apart for the arrow and its tag to pass between them, over no words
    const { cur, toks, g, rows, z, fx, idle } = pack(view, 'cursors', { w: 0.84, h: 0.9, gap: 0.36, air: 0.3, cap: 0.185, at: (g) => ({ foot: tagSize(g) * 2 }) });
    if (idle) return;
    const S = stage.getBoundingClientRect(), boxes = toks.map((t) => boxIn(t.el, S)), padX = Math.max(5, z * 0.1), padY = Math.max(5, z * 0.11);
    const tag = tagSize(g), names = [allArtists(), 'Backing'];
    const frames = toks.map((t, i) => {   // the selection: a thin frame with a handle at each corner
      const f = hide(el('i', 'cu-f' + (t.back ? ' two' : ''))), r = rows[t.row], b = boxes[i];
      Object.assign(f.style, { left: px(b.l - padX), top: px(r.top - padY), width: px(b.w + padX * 2), height: px(r.bottom - r.top + padY * 2) });
      return f;
    });
    const spot = (i) => ({ x: Math.min(boxes[i].r + padX * 0.4, g.W - tag * 1.5), y: Math.min(rows[toks[i].row].bottom + padY * 0.7, g.H - tag * 2.2) });
    const put = (p, k = 1) => `translate(${px(p.x)}, ${px(p.y)}) scale(${k})`;
    const both = [toks.some((t) => !t.back), toks.some((t) => t.back)], hands = both.map((on, k) => (on ? pointer(names[k], k ? 'two' : '') : null));
    cur.append(...frames);
    hands.forEach((h) => { if (h) { h.style.fontSize = px(tag); h.style.setProperty('--tag', px(Math.min(tag * 14, g.W / 2 - tag * 1.6 - 8))); cur.append(h); } });   // under half the screen, so that it fits on one side or the other
    const wide = hands.map((h) => (h ? h.offsetWidth : 0)), mine = (k) => toks.map((t, i) => [t, i]).filter(([t]) => !!t.back === !!k), leftAt = (i, k) => spot(i).x + wide[k] > g.W - 8;
    if (!fx) {   // still: the longest word is selected
      const i = toks.indexOf(longest(toks)), k = toks[i].back ? 1 : 0;
      frames[i].style.opacity = 1;
      hands.forEach((h, j) => { if (!h) return; if (j === k) { h.style.transform = put(spot(i)); h.children[leftAt(i, k) ? 1 : 2].remove(); } else h.style.visibility = 'hidden'; });
      toks[i].el.style.color = `var(--c${k + 1})`;
      return;
    }
    const was = follows('cursors', view), rest = {};
    hands.forEach((h, k) => {
      if (!h) return;
      const list = mine(k), path = [], moves = [], from = was?.rest[k] || { x: g.W * (k ? 0.12 : 0.86), y: g.H * 0.9 };
      list.forEach(([t, i], n) => {   // a quick, slightly curved move that arrives as the word is sung, and a small press
        const p = spot(i), T = clamped(t, 260), prev = n ? spot(list[n - 1][1]) : from, begun = n ? t.at : Math.max(0, t.at - 200);
        const mid = { x: (prev.x + p.x) / 2, y: (prev.y + p.y) / 2 + (prev.y === p.y ? z * 0.12 : 0) };
        const left = leftAt(i, k), before = n ? leftAt(list[n - 1][1], k) : left;
        if (n && (list[n - 1][0].row !== t.row || left !== before)) moves.push({ a: begun, b: begun + T * 0.2, c: t.at + T * 0.8, d: t.at + T, before, left });   // the name is put away while it crosses other words or changes sides
        path.push({ at: begun, transform: put(prev), easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' }, { at: begun + (t.at + T - begun) * 0.45, transform: put(mid), easing: 'cubic-bezier(0.2, 0.5, 0.3, 1)' }, { at: t.at + T * 0.9, transform: put(p, 0.9) }, { at: t.at + T, transform: put(p) });
        rest[k] = p;
      });
      track(h, path, fx.start);
      const come = list[0][0].at, first = leftAt(list[0][1], k), T0 = clamped(list[0][0], 260);
      [h.children[1], h.children[2]].forEach((b, s) => {
        const mineIs = (left) => (left === !!s ? 1 : 0);
        if (!list.some(([, i]) => mineIs(leftAt(i, k)))) { b.remove(); return; }
        track(b, [{ at: Math.max(0, come - 200), opacity: 0 }, { at: come + T0 * 0.7, opacity: 0 }, { at: come + T0, opacity: mineIs(first) }, ...moves.flatMap((m) => [{ at: m.a, opacity: mineIs(m.before) }, { at: m.b, opacity: 0 }, { at: m.c, opacity: 0 }, { at: m.d, opacity: mineIs(m.left) }])], fx.start);
      });
    });
    keep('cursors', view, { rest });
    toks.forEach((t, i) => {
      const T = clamped(t, 180), end = i + 1 < toks.length ? toks[i + 1].at : null, c = t.back ? 'var(--c2)' : 'var(--c1)';
      const f = [{ at: t.at, opacity: 0, transform: 'scale(1.1)', easing: EASE }, { at: t.at + T, opacity: 1, transform: 'none' }];
      if (end) f.push({ at: Math.max(t.at + T, end), opacity: 1, transform: 'none' }, { at: Math.max(t.at + T, end) + 90, opacity: 0, transform: 'none' });
      track(frames[i], f, fx.start);
      turn(t.el, 'var(--unlit)', c, t.at, fx.start);
      if (end) turn(t.el, c, 'var(--fg)', end, fx.start, true);
    });
  }

  /* ---------- Capsules ---------- */
  function buildCapsules(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'capsules'), g = room(0.86, 0.78);
    /* Up to three words with a picture get a capsule before them, not next to each other; a line without one has its longest
       word written in a capsule instead. */
    let n = 0, near = -9;
    if (line && LATIN.test(line)) toks.forEach((t, i) => { const p = i - near > 2 && n < 3 && !t.back ? pictureFor(t.text, true) : null; if (p && !(p.id === 'user' && toks.length > 3)) { t.pic = p; near = i; n++; } });
    toks.forEach((t, i) => {
      if (i && !t.glue) cur.append(' ');
      if (t.pic) { t.cap = hide(el('span', 'cp-c')); t.cap.append(icon(t.pic.id, 'cp-ico')); }
      t.el = el('span', 's4-w', t.text);
      if (t.cap) { const w = el('span', 'cp-w'); w.append(t.cap, t.el); cur.append(w); } else cur.append(t.el);
    });
    let c = [...line].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 3;   // the colours take turns, from a place set by the line
    toks.forEach((t) => { if (t.cap) t.cap.style.setProperty('--k', `var(--k${c++ % 3})`); });
    const whole = line && !n ? longest(toks) : null;
    if (whole) { whole.el.classList.add('cp-in'); whole.el.style.setProperty('--k', `var(--k${c % 3})`); }
    markBacking('capsules');
    cur.style.maxWidth = px(g.bw);
    fillFit(cur, g.bw, g.bh, Math.min(g.H * 0.2, g.W * 0.16) * currentScale * fontFit() * (line ? 1 : 0.5), 15);
    cur.style.top = px(g.mid);
    if (!line || !fx) return;
    // Before its capsule opens, a row is closed up: what stands left of it is half its width further right, and the rest further left.
    const S = stage.getBoundingClientRect(), at = toks.map((t) => boxIn(t.el, S)), caps = toks.map((t) => (t.cap ? boxIn(t.cap, S) : null)), em = parseFloat(getComputedStyle(cur).fontSize);
    const sameRow = (a, b) => Math.abs((a.t + a.b) / 2 - (b.t + b.b) / 2) < em * 0.5;
    toks.forEach((t, i) => {
      const steps = toks.map((q, j) => (q.cap && sameRow(at[i], caps[j]) ? { q, by: ((caps[j].w + em * 0.1) / 2) * (j > i ? 1 : -1) * (rtl ? -1 : 1) } : null)).filter(Boolean);
      if (steps.length) {
        let x = steps.reduce((s, a) => s + a.by, 0);
        const f = [];
        for (const { q, by } of steps) { f.push({ at: q.at, transform: `translateX(${px(x)})`, easing: 'cubic-bezier(0.25, 1.1, 0.35, 1)' }); x -= by; f.push({ at: q.at + clamped(q, 340), transform: `translateX(${px(x)})` }); }
        for (let k = 1; k < f.length; k++) f[k].at = Math.max(f[k].at, f[k - 1].at);
        track(t.el, f, fx.start);
      }
      if (t.cap) {
        const T = clamped(t, 380);
        timeline.add(t.cap, [{ opacity: 0, transform: 'scale(0.1, 0.5)' }, { opacity: 1, transform: 'scale(1.06, 1.03)', offset: 0.66 }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: T, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' }, fx.start);
        timeline.add(t.cap.firstChild, [{ opacity: 0, transform: 'translateX(-0.5em) rotate(-30deg)' }, { opacity: 1, transform: 'none' }], { delay: t.at + T * 0.3, duration: T * 0.7, easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' }, fx.start);
      }
      if (t === whole) {
        const bg = hide(el('i', 'cp-bg'));
        t.el.classList.add('live'); t.el.prepend(bg);
        timeline.add(bg, [{ opacity: 0, transform: 'scale(0.7, 0.5)' }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: clamped(t, 300), easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' }, fx.start);
        turn(t.el, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start);
      } else turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
    });
  }

  /* ---------- Cold window ---------- */
  /* The lights outside: [x, y, size (all in % of the smaller side or the screen), colour]. Always the same street. */
  const LIGHTS = [[12, 74, 15, 0], [27, 58, 9, 1], [38, 82, 19, 2], [52, 66, 11, 0], [66, 78, 16, 1], [79, 60, 10, 0], [90, 76, 20, 2], [20, 30, 6, 2], [72, 27, 7, 1], [46, 36, 5, 0], [94, 38, 8, 0], [4, 46, 10, 1]];
  /* Where water would run from a written word: the foot of one of its letters, across as a share of its width and down from
     the baseline in em. Read from a small drawing of the word, once per word. */
  const feet = new Map(), slate = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  function footOf(word, f, pick) {
    const font = `${f.weight} 50px ${f.family}`, key = font + word + document.fonts.check(font);
    if (!feet.has(key)) {
      if (feet.size > 300) feet.clear();
      slate.canvas.width = 900; slate.canvas.height = 90; slate.font = font;
      const w = Math.min(900, Math.ceil(slate.measureText(word).width)), spots = [];
      slate.fillText(word, 0, 60);
      const d = slate.getImageData(0, 0, Math.max(1, w), 90).data, ends = Array.from({ length: w }, (_, x) => { for (let y = 78; y > 30; y--) if (d[(y * w + x) * 4 + 3] > 140) return y; return 0; });
      for (let x = Math.ceil(w * 0.08); x < w * 0.92; x++) if (ends[x] >= 56 && ends[x] <= 64 && ends[x] >= Math.max(...ends.slice(Math.max(0, x - 6), x + 7))) spots.push({ x: x / w, y: (ends[x] - 60) / 50 });
      feet.set(key, spots);
    }
    const spots = feet.get(key);
    return spots.length ? spots[Math.floor(pick * spots.length)] : null;
  }
  function buildWindow4(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'coldwindow'), g = room(0.84, 0.72), W = g.W, H = g.H, was = fx && follows('window', view);
    const scene = hide(el('div', 'cw-out')), unit = Math.min(W, H) / 100;
    for (const [x, y, s, k] of LIGHTS) { const d = el('i', 'cw-light'); Object.assign(d.style, { left: `${x}%`, top: `${y}%`, width: px(s * unit), height: px(s * unit) }); d.style.setProperty('--k', `var(--k${k})`); scene.append(d); }
    const mist = hide(el('div', 'cw-mist')), breath = hide(el('div', 'cw-breath'));
    stage.prepend(scene, mist, breath);
    write(cur, toks, 'coldwindow');
    fillFit(cur, g.bw, g.bh, Math.min(H * 0.21, W * 0.17) * currentScale * fontFit() * (line ? 1 : 0.5), 16);
    cur.style.top = px(g.mid);
    const S = stage.getBoundingClientRect(), at = toks.map((t) => boxIn(t.el, S)), em = parseFloat(getComputedStyle(cur).fontSize);
    // Where a finger has wiped, the lights show through: each word is tinted by the ones nearest to its two ends.
    const near = (x, y) => LIGHTS.reduce((m, l) => { const d = Math.hypot((l[0] / 100) * W - x, (l[1] / 100) * H - y) - l[2] * unit; return d < m.d ? { d, k: l[3] } : m; }, { d: Infinity, k: 0 }).k;
    if (line) toks.forEach((t, i) => { const b = at[i], y = (b.t + b.b) / 2; t.el.classList.add('cw-w'); t.el.style.setProperty('--a', `var(--k${near(b.l, y)})`); t.el.style.setProperty('--b', `var(--k${near(b.r, y)})`); });
    const l = Math.min(...at.map((b) => b.l)), r = Math.max(...at.map((b) => b.r)), t0 = Math.min(...at.map((b) => b.t)), b0 = Math.max(...at.map((b) => b.b));
    Object.assign(breath.style, { left: px(l - em * 1.4), top: px(t0 - em * 0.9), width: px(r - l + em * 2.8), height: px(b0 - t0 + em * 1.8) });
    keep('window', view, { node: line ? cur.cloneNode(true) : null });
    if (!line) return;
    // Two or three drips from the last row, each from the foot of a letter.
    const low = toks.map((t, i) => i).filter((i) => Math.abs(at[i].b - b0) < em * 0.4 && !toks[i].back), many = Math.min(low.length > 3 ? 3 : 2, low.length), drips = [], f = lineFont(cur);
    for (let k = 0; k < many; k++) {
      const i = low[Math.floor(((k + 0.5) / many) * low.length)], b = at[i], foot = footOf(toks[i].text, f, hash(i, view.idx + 1)), d = hide(el('i', 'cw-drip'));
      if (!foot) continue;
      const mark = el('i', 'cw-base');   // the baseline: an empty inline block stands on it
      toks[i].el.append(mark);
      const y = mark.getBoundingClientRect().bottom - S.top + (foot.y - 0.05) * em, h = Math.max(8, Math.min(em * (0.5 + hash(i, view.idx + 3) * 0.75), H - y - 14)), pad = em * 0.08;
      mark.remove();
      Object.assign(d.style, { left: px(b.l + pad + (b.w - pad * 2) * foot.x), top: px(y), height: px(h), fontSize: px(em) });
      d.style.setProperty('--a', `var(--k${near(b.l + b.w * foot.x, y)})`);
      d.append(el('i'));
      stage.append(d);
      drips.push({ d, t: toks[i], h });
    }
    if (!fx) return;
    if (was?.node) {   // the last line mists over
      const old = hide(was.node);
      old.className = 'line coldwindow cw-gone';
      cur.before(old);   // under the new words, never over them
      timeline.add(old, [{ opacity: 0.45 }, { opacity: 0 }], { duration: fx.ms(340), easing: 'ease-out' }, fx.start);
    }
    timeline.add(breath, [{ opacity: 0, transform: 'scale(0.72)' }, { opacity: 1, transform: 'none' }], { duration: fx.ms(700), easing: 'ease-out' }, fx.start);
    // Each word is uncovered from its first letter on: its box slides in as what is in it slides back.
    toks.forEach((t, i) => {
      const inner = el('span', 'cw-in'), w = (at[i].w + em * 0.3) * (rtl ? -1 : 1), o = { delay: t.at, duration: clamped(t, 90 + t.n * 45), easing: 'cubic-bezier(0.35, 0.1, 0.5, 1)' };
      inner.append(...t.el.childNodes);
      t.el.append(inner);
      timeline.add(t.el, [{ transform: `translateX(${px(-w)})` }, { transform: 'none' }], o, fx.start);
      timeline.add(inner, [{ transform: `translateX(${px(w)})` }, { transform: 'none' }], o, fx.start);
    });
    drips.forEach(({ d, t, h }, k) => {
      const at0 = Math.min(t.at + 420 + k * 130, fx.dur * 0.8);
      timeline.add(d.firstChild, [{ transform: `translateY(${px(-h - em * 0.1)})` }, { transform: `translateY(${px(-h * 0.45)})`, offset: 0.35, easing: 'ease-in-out' }, { transform: 'none' }], { delay: at0, duration: Math.max(1, Math.min(1500, fx.dur - at0)), easing: 'ease-in' }, fx.start);
    });
  }

  /* ---------- Autofocus ---------- */
  const NEAR = [1, 0.7, 0.86, 0.62], ACROSS = [0.08, 0.92, 0.3, 0.8];   // how large each phrase is and where it stands, as a share of the free width
  function buildFocus4(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'autofocus'), g = room(0.88, 0.8), tall = isPortrait();
    const parts = line ? split(toks, { target: tall ? 9 : 13, max: tall ? 14 : 22, most: 4, runs: fx ? Math.min(tall ? 6 : 4, Math.max(1, Math.floor(toks[toks.length - 1].at / 420) + 1)) : 4 }) : [toks];   // untimed lyrics have no times to count from
    const base = Math.min(g.H * 0.2, g.W * 0.17) * currentScale * fontFit() * (line ? 1 : 0.5);
    const list = parts.map((p, i) => {
      const e = el('div', 'af-p'), sharp = el('span', 'af-s');
      p.forEach((t, k) => { if (k && !t.glue) sharp.append(' '); t.el = el('span', 's4-w', t.text); sharp.append(t.el); });
      if (i) cur.append(' ');
      e.append(sharp);
      e.style.fontSize = '100px';
      cur.append(e);
      return { e, sharp, p };
    });
    markBacking('autofocus');
    const w = list.map((q) => q.e.getBoundingClientRect().width / 100), lead = 1.34, k = list.length;
    const size = list.map((q, i) => Math.min(base * (k > 1 ? NEAR[i % 4] : 1), g.bw / w[i])), sum = size.reduce((s, z) => s + z * lead, 0), fit = Math.min(1, g.bh / sum);
    let y = g.mid - (sum * fit) / 2;
    const gapY = Math.min(g.H * 0.05, Math.max(0, (g.bh - sum * fit) / k) * 0.5);
    y -= (gapY * (k - 1)) / 2;
    list.forEach((q, i) => {
      const z = size[i] * fit, free = g.W - g.bw * 1.0 + (g.bw - w[i] * z), a = k > 1 ? ACROSS[i % 4] : 0.5, l = (g.W - g.bw) / 2 + (g.bw - w[i] * z) * (rtl ? 1 - a : a);
      Object.assign(q, { z, x: clampN(l, 0, free), y, h: z * lead, w: w[i] * z });
      Object.assign(q.e.style, { fontSize: px(z), left: px(q.x), top: px(y), height: px(q.h) });
      y += q.h + gapY;
    });
    if (!line) return;
    list.forEach((q) => {
      // The phrase out of focus: its words again as their own shadow, drawn by CSS from data-t.
      q.soft = hide(el('span', 'af-o'));
      q.p.forEach((t, i) => { if (i && !t.glue) q.soft.append(' '); const w = el('i', t.el.querySelector('.bv') ? 'bv' : ''); w.dataset.t = t.text; q.soft.append(w); });
      q.b = hide(el('i', 'af-b'));
      q.e.append(q.soft, q.b);
    });
    if (!fx) { list.forEach((q, i) => { if (i) q.b.style.visibility = 'hidden'; q.soft.style.visibility = 'hidden'; }); return; }
    list.forEach((q, i) => {
      const at = q.p[0].at, next = i + 1 < k ? list[i + 1].p[0].at : null, T = Math.max(1, Math.min(300, (next ?? fx.dur) - at)), from = i ? at : 0, off = next !== null ? Math.max(from + T, next - 40) : null;
      // It hunts for a moment, as a lens does: sharp, a little past, sharp.
      const sharp = [{ at: from, opacity: 0 }, { at: from + T * 0.5, opacity: 0.95 }, { at: from + T * 0.72, opacity: 0.6 }, { at: from + T, opacity: 1 }];
      const soft = [{ at: from, opacity: 1 }, { at: from + T * 0.5, opacity: 0.1 }, { at: from + T * 0.72, opacity: 0.5 }, { at: from + T, opacity: 0 }];
      const lens = [{ at: from, transform: 'scale(0.965)', easing: EASE }, { at: from + T, transform: 'none' }];
      const marks = [{ at: from, opacity: 0, transform: 'scale(1.12, 1.24)', easing: EASE }, { at: from + T, opacity: 1, transform: 'none' }];
      if (off !== null) {
        const E = Math.max(1, Math.min(320, fx.dur - off));
        sharp.push({ at: off, opacity: 1 }, { at: off + E, opacity: 0.12 }); soft.push({ at: off, opacity: 0 }, { at: off + E, opacity: 0.9 });
        lens.push({ at: off, transform: 'none', easing: EASE }, { at: off + E, transform: 'scale(0.965)' });
        marks.push({ at: off, opacity: 1, transform: 'none' }, { at: off + E * 0.4, opacity: 0, transform: 'none' });
        turn(q.soft, 'var(--unlit)', 'var(--ctx)', off, fx.start);
      }
      track(q.sharp, sharp, fx.start); track(q.soft, soft, fx.start); track(q.e, lens, fx.start); track(q.b, marks, fx.start);
      turn(q.b, 'var(--fg)', 'var(--acc)', from + T, fx.start);   // white while it looks, the accent once it has it
      q.p.forEach((t) => turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start));
    });
  }

  /* ---------- Gallery ---------- */
  /* Spotify's rules for a cover hold here as in Cover: whole, still, 4 to 8 px corners, nothing on it. The frame stands
     round it, clear of its edges, and the light that follows the words stays on the wall beside it. */
  function buildGallery(view) {
    const { cur, toks, text: line, fx } = begin(view, 'gallery'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const url = coverOf(player.item), has = !!url && !artFailed.has(url) && Math.min(W, H) >= 340;
    const side = has ? Math.round(tall ? Math.min(W * 0.56, H * 0.32) : Math.min(H * 0.54, W * 0.34)) : 0, box = el('div', 'ga'), wall = el('div', 'ga-wall');
    if (has) {
      const frame = hide(el('div', 'ga-frame'));
      frame.style.setProperty('--side', side + 'px');
      frame.append(coverImage(url));
      box.append(frame);
      box.style.setProperty('--lx', tall ? '50%' : px(W * 0.07 + side * 0.62));
      box.style.setProperty('--ly', tall ? px(H * 0.1 + side * 0.5) : '46%');
    }
    // The label: artist, title, year, and which line of the song this is.
    const label = hide(el('div', 'ga-label')), item = player.item, year = /^\d{4}/.exec(item?.album?.release_date || '')?.[0], said = lines.filter((l) => l.text).length, now = lines.slice(0, idx + 1).filter((l) => l.text).length;
    label.append(el('b', '', (item?.artists || []).map((a) => a.name).join(', ') || 'Unknown artist'), el('span', '', ''), el('small', '', `${now ? `Line ${now} of ${said}` : `${said} lines`}`));
    label.children[1].append(el('i', '', item?.name || ''), year ? ', ' + year : '');
    const spot = hide(el('i', 'ga-spot'));
    write(cur, toks, 'gallery');
    wall.append(spot, cur, label);
    box.append(wall);
    stage.prepend(hide(el('div', 'ga-light')));
    stage.append(box);
    stage.firstChild.style.cssText = `--lx:${box.style.getPropertyValue('--lx') || '50%'};--ly:${box.style.getPropertyValue('--ly') || '40%'}`;
    const cap = Math.min(H * (tall ? 0.085 : 0.125), W * (tall ? 0.115 : 0.07)) * currentScale * fontFit() * (line ? 1 : 0.6), lh = clampN(cap * 0.22, 13, 24);
    label.style.fontSize = px(lh);
    fillFit(cur, cur.clientWidth, H - 76 - 28 - label.offsetHeight - lh * 2.4 - (tall ? side + H * 0.1 : 0), cap, 16);
    if (!fx) { spot.style.visibility = 'hidden'; return; }
    const B = wall.getBoundingClientRect(), at = toks.map((t) => { const r = t.el.getBoundingClientRect(); return { x: (r.left + r.right) / 2 - B.left, y: (r.top + r.bottom) / 2 - B.top }; }), em = parseFloat(getComputedStyle(cur).fontSize);
    spot.style.fontSize = px(em);
    const put = (p) => `translate(${px(p.x)}, ${px(p.y)})`, path = [];
    toks.forEach((t, i) => { if (i) path.push({ at: t.at, transform: put(at[i - 1]), easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }); path.push({ at: i ? t.at + clamped(t, 420) : 0, transform: put(at[i]) }); });
    if (path.length < 2) path.push({ ...path[0], at: 1 });
    track(spot, path, fx.start);
    timeline.add(spot.firstChild || spot.appendChild(el('i')), [{ opacity: 0 }, { opacity: 1 }], { duration: fx.ms(400) }, fx.start);
    timeline.add(cur, [{ opacity: 0 }, { opacity: 1 }], { duration: fx.ms(320), easing: 'ease-out' }, fx.start);
    say(toks, fx, { pop: 1 });
  }

  /* ---------- Shop signs ---------- */
  /* Kinds of sign: a lightbox, a neon tube, letters with a light behind them, a painted plate under a lamp, and a board of
     lamps. They take turns from a place set by the line's own words, so a chorus is the same street each time. */
  const SIGNS = [
    { k: 'box', k1: 0.86 }, { k: 'neon', css: '"Tilt Neon", "Bricolage Grotesque", sans-serif', w: 400, k1: 1.14 }, { k: 'halo', k1: 1 },
    { k: 'plate', css: 'Oswald, "Arial Narrow", sans-serif', w: 600, k1: 0.96, upper: true }, { k: 'script', css: 'Pacifico, "Caveat", cursive', w: 400, k1: 1 }, { k: 'dots', css: 'Doto, "Space Mono", monospace', w: 900, k1: 1.02, upper: true },
  ];
  function buildSigns(view) {
    needFonts(['tiltneon', 'oswald', 'pacifico', 'doto']);
    const { cur, toks, text: line, most, fx } = begin(view, 'shopsigns'), g = room(0.88, 0.84), seed = [...line].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7), f = lineFont(cur);
    const row = el('div', 'sh-r');
    row.style.fontSize = '100px';
    cur.append(row);
    let was = -1;
    toks.forEach((t, i) => {
      let n = (seed + i * 5 + (hash(seed, i) > 0.5 ? 1 : 0)) % SIGNS.length;
      if (!LATIN.test(t.text)) n = [0, 2][(seed + i) % 2];
      if (n === was) n = LATIN.test(t.text) ? (n + 2) % SIGNS.length : n ? 0 : 2;
      was = n;
      const s = SIGNS[n], e = t.el = el('span', 'sh-w');
      if (t.glue) e.classList.add('glue'); else if (i) row.append(' ');
      e.dataset.sign = line ? s.k : 'none';
      if (i % 2) e.dataset.odd = '';
      t.off = el('span', 'sh-off', t.text); t.on = hide(el('span', 'sh-on'));
      t.on.dataset.t = t.text;
      e.append(t.off, t.on);
      e.style.fontSize = ((s.k1 * (s.css ? 1 : fontFit())) * (t.n < 4 && toks.length > 1 ? 0.82 : 1) * (t.back ? 0.74 : 1)).toFixed(3) + 'em';
      if (s.css) { e.style.fontFamily = s.css; e.style.fontWeight = s.w; e.style.letterSpacing = '0'; } else e.style.fontFamily = f.family;
      if (s.upper) e.style.textTransform = 'uppercase';
      row.append(e);
    });
    const size = toks.map((t) => { const r = t.el.getBoundingClientRect(); return { w: r.width / 100, h: r.height / 100 }; }), ws = size.map((s) => s.w), G = 0.2;
    let pick = null;
    for (let k = 1; k <= Math.min(toks.length, 12); k++) {
      const cuts = evenRows(ws, k, G), widths = cuts.map((c) => rowWidth(ws, c, G)), widest = Math.max(...widths), grow = widths.map((w) => Math.min(1.3, widest / w));
      const high = cuts.reduce((s, c, i) => s + Math.max(...size.slice(...c).map((q) => q.h)) * grow[i] + 0.17, -0.17), z = Math.min(g.bw / widest, g.bh / high, g.H * 0.3 * currentScale * most);
      if (!pick || z > pick.z) pick = { cuts, grow, z };
    }
    const rows = pick.cuts.map(([a, b], i) => { const r = el('div', 'sh-r'); toks.slice(a, b).forEach((t, j) => { if (j && !t.glue) r.append(' '); r.append(t.el); }); r.style.fontSize = px(pick.z * pick.grow[i]); return r; });
    row.replaceWith(...rows.flatMap((r, i) => (i ? [' ', r] : [r])));
    cur.style.gap = px(pick.z * 0.17);
    const wide = Math.max(...rows.map((r) => r.scrollWidth));   // fonts drawn wider when small
    if (wide > g.bw + 1) rows.forEach((r) => { r.style.fontSize = px(parseFloat(r.style.fontSize) * (g.bw / wide)); });
    if (!fx) { if (line) toks.forEach((t) => { t.off.style.color = 'var(--lit)'; }); return; }
    // A tube catches: on, a dip, on. One dip a word, and never the whole screen.
    toks.forEach((t) => {
      const T = clamped(t, 230);
      timeline.add(t.on, [{ opacity: 0 }, { opacity: 0.9, offset: 0.16 }, { opacity: 0.35, offset: 0.4 }, { opacity: 1, offset: 0.72 }, { opacity: 1 }], { delay: t.at, duration: T }, fx.start);
      turn(t.off, 'var(--unlit)', 'var(--lit)', t.at + T * 0.72, fx.start);   // the letters beneath, in case an edge of them shows
      timeline.add(t.el, [{ transform: 'none' }, { transform: 'scale(1.045)', offset: 0.5 }, { transform: 'none' }], { delay: t.at, duration: Math.max(1, Math.min(360, T * 1.6, fx.dur - t.at)), easing: 'ease-out' }, fx.start);
    });
  }

  window.spKit.fourth = { SIGNS, LIGHTS, ARROW, GLASS: GLASS.d, PLAY, strokes, footOf };   // for the lyric cards (share.js)
  Object.assign(LAYOUTS, {
    lockscreen: buildLock, voicenote: buildVoice, suggested: buildSuggested, cursors: buildCursors, capsules: buildCapsules,
    coldwindow: buildWindow4, autofocus: buildFocus4, gallery: buildGallery, shopsigns: buildSigns,
  });
  // The panel's tiles are made before this file runs: the pictures in Lock screen's, Capsules' and Suggested's previews.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach(fn);
  art('capsules', (c) => { if (!c.querySelector('svg')) { const p = el('span', 'cp-c'); p.append(icon('cloud', 'cp-ico')); c.lastElementChild?.before(p, ' '); } });
  invalidate();   // in case a line was drawn before this file arrived
})();

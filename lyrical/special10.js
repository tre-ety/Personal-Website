/* Lyrical: six more Special styles with a layout of their own (30 Dec 2026, Miguel: "Replace the six", in the place of six that
   looked like Rebus again: Jackpot, Face up, Marbles, Loupe, Tickets and Doodles). The first twelve are in special9.js.

   - Mixer: a desk with a channel for every word; its fader goes up and its meter lights as it is sung.
   - Board: cards in three columns, next, singing and sung. The line comes over from the first and goes on to the last.
   - Slides: the line on a slide of its own, its neighbours in the strip beside it.
   - E-reader: the lyrics run on as prose, and the line being sung is marked on the page.
   - Whiteboard: the line's phrases drawn up as a plan, with arrows from one to the next.
   - Quiz: one word of the line is missing, and is picked out of four when it is sung.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still. Uses window.spKit (its `ninth` is special9.js's) and lyrical.js's page globals. Looks, clocks and tiles are in
   special9.css. */
(() => {
  'use strict';
  const { el, track, clampN, LATIN, room, turn, split, icon, hash, keyWord } = window.spKit;
  const { weak, longest, seedOf, follows, keep, clamped } = window.spKit.fifth;
  const { px, EASY, inner, drawing, deco, label, place, songName, surface, write, light, pop, show, turns, faces, note, largest, within, whole, lineOf } = window.spKit.ninth;
  /* Uncovered from one side: a window over a thing and the thing itself move against each other, so nothing is painted again. */
  function wipe(win, inside_, x, y, at, ms, fx, easing = 'linear') {
    const T = (a, b) => `translate(${px(a)}, ${px(b)})`, D = Math.max(1, Math.min(ms, fx.dur - at));
    timeline.add(win, [{ transform: T(x, y) }, { transform: 'none' }], { delay: at, duration: D, easing }, fx.start);
    timeline.add(inside_, [{ transform: T(-x, -y) }, { transform: 'none' }], { delay: at, duration: D, easing }, fx.start);
  }

  /* ---------- Mixer ---------- */
  const SEGS = 12;
  function buildMixer(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'mixer'), g = room(tall ? 0.94 : 0.92, tall ? 0.96 : 0.94), per = tall ? 4 : 8, most = tall ? 8 : 8, seed = seedOf(text);
    const groups = toks.length <= most ? toks.map((t) => [t]) : split(toks, { target: 7, max: 13, most: 3, runs: most }), rows = tall && groups.length > per ? 2 : 1, cols = Math.ceil(groups.length / rows), gap = Math.max(6, g.W * 0.013);
    const share = groups.map((p) => (rows > 1 ? 1 : 1 + clampN(Math.max(...p.map((t) => (LATIN.test(t.text) ? t.n : 0))) - 5, 0, 6) * 0.1)), all = rows > 1 ? cols : share.reduce((a, b) => a + b, 0);   // a longer word has a wider channel
    const wide = Math.min((g.bw - gap * (cols - 1)) / all, g.H * (tall ? 0.22 : 0.27)), high = Math.min((g.bh - gap * (rows - 1)) / rows, wide * 3.6, g.H * 0.76);
    box.append(cur);
    cur.style.cssText = `grid-template-columns:${rows > 1 ? `repeat(${cols}, ${px(wide)})` : share.map((q) => px(q * wide)).join(' ')};grid-auto-rows:${px(high)};gap:${px(gap)};top:${px(g.mid)};--w:${px(wide)}`;
    groups.forEach((p, i) => {
      const c = el('span', 'mz-c'), desk = deco('i', 'mz-d'), words = el('span', 'mz-t'), knob = el('i', 'mz-k'), t = p.find((q) => q.pic);
      const strip = () => { const s = el('i', 'mz-s'); for (let k = 0; k < SEGS; k++) s.append(el('i')); return s; };
      p.off = strip(); p.on = el('i', 'mz-on'); p.lit = strip(); p.on.append(p.lit);
      const meter = el('i', 'mz-m'); meter.append(p.off, p.on);
      if (t) knob.append(icon(t.pic.id, 'mz-i'));
      const rail = el('i', 'mz-r'); rail.append(knob); desk.append(meter, rail); p.knob = knob; p.rail = rail;
      p.level = Math.round(SEGS * (t ? 0.92 : p.every(weak) ? 0.36 + hash(seed, i) * 0.16 : 0.6 + hash(seed, i) * 0.2));
      if (i) cur.append(' ');
      write(words, p, false); c.append(desk, words); cur.append(c); p.words = words;
    });
    markBacking('mixer'); whole(cur, toks, tall ? 10 : 12);
    largest((s) => { cur.style.fontSize = px(s); }, () => groups.every((p) => within(p.words, p) && p.words.offsetHeight <= high * (short ? 0.42 : 0.4)), Math.min(wide * 0.3, high * 0.13, g.H * 0.074) * Math.min(1.25, size), 12);
    const foot = Math.max(...groups.map((p) => p.words.offsetHeight)); groups.forEach((p) => { p.words.style.height = px(foot); });
    const H = groups[0].on.offsetHeight, R = groups[0].rail.offsetHeight - groups[0].knob.offsetHeight, up = (n) => -R * (n / SEGS), sink = (n) => H * (1 - n / SEGS) + (n ? 0 : 3);
    const set = (p, n) => { p.knob.style.transform = `translateY(${px(up(n))})`; p.on.style.transform = `translateY(${px(sink(n))})`; p.lit.style.transform = `translateY(${px(-sink(n))})`; };
    if (!text) { groups.forEach((p) => set(p, 0)); return; }
    if (!fx) { groups.forEach((p) => set(p, p.level)); return; }
    light(toks, fx);
    groups.forEach((p, i) => {   // up as it is sung; the meter falls back to a murmur when the next one comes in
      const a = p[0].at, z = groups[i + 1] ? groups[i + 1][0].at : fx.dur, ms = Math.max(1, Math.min(300, z - a)), n = p.level, rest = Math.max(2, Math.round(n * 0.4)), f = (k, s) => ({ transform: `translateY(${px(s * sink(k))})` });
      track(p.knob, [{ at: a, transform: 'translateY(0px)', easing: EASY }, { at: a + ms * 0.75, transform: `translateY(${px(up(n) * 1.04)})`, easing: 'ease-in-out' }, { at: a + ms, transform: `translateY(${px(up(n))})` }], fx.start);
      for (const [e, s] of [[p.on, 1], [p.lit, -1]]) {
        const k = [{ at: a, ...f(0, s), easing: EASY }, { at: a + ms * 0.6, ...f(n, s) }];
        if (groups[i + 1]) k.push({ at: z, ...f(n, s), easing: 'ease-out' }, { at: Math.min(fx.dur, z + 380), ...f(rest, s) });
        track(e, k, fx.start);
      }
      if (p.knob.firstChild) turn(p.knob, 'var(--knob-off)', 'var(--k-ink)', a, fx.start);
    });
  }

  /* ---------- Board ---------- */
  const keyOf = () => { const w = songName().normalize('NFD').toUpperCase().match(/[A-Z0-9]+/g) || []; return (w.length > 1 ? w.slice(0, 3).map((x) => x[0]).join('') : (w[0] || 'SONG').slice(0, 4)); };
  function buildBoard(view) {
    const { cur, toks, text, rtl, fx, box, tall, size } = surface(view, 'kanban'), g = room(1, 1), { W, H } = g, w = place(view), id = keyOf();
    const wide = Math.min(W * (tall ? 0.92 : 0.94), H * 1.85), high = tall ? Math.min(g.bottom - g.top, W * 1.7) : g.bottom - g.top, gap = clampN(Math.min(W, H) * 0.024, 8, 24), s = clampN(Math.min(H * 0.032, W * (tall ? 0.038 : 0.02)), 12, 27);
    if (tall) box.classList.add('tall');
    box.style.cssText = `width:${px(wide)};height:${px(high)};top:${px(g.mid)};gap:${px(gap)};font-size:${px(s)}`;
    const column = (c, name, n) => { const e = el('div', 'bd-c ' + c), h = deco('div', 'bd-h', label('', name), label('', n)), list = el('div', 'bd-l'); e.append(h, list); box.append(e); return Object.assign(e, { list }); };
    const card = (l) => { const c = el('div', 'bd-k'), f = deco('div', 'bd-f'), first = l.text.split(/\s+/).map((x) => window.spKit.pictureFor(x, true)).find(Boolean); f.append(first ? icon(first.id, 'bd-i') : el('i'), label('', `${id}-${w.before.concat(w.after).length && numberOf(l)}`)); c.append(lineOf(l.text), f); return c; };
    const nums = new Map(view.lines.map((l, i) => [i, l]).filter(([, l]) => l.text && l.text !== '♪').map(([i], n) => [i, n + 1])), numberOf = (l) => nums.get(l.i);
    const next = column('next', 'Next', w.after.length), now = column('now', 'Singing', text ? 1 : 0), sung = column('sung', 'Sung', w.before.length);
    const main = el('div', 'bd-k on'), foot = deco('div', 'bd-f'), pic = el('span', 'bd-i big');
    const pics = faces(pic, note(), toks);
    foot.append(pic, label('', text ? `${id}-${w.n}` : id)); main.append(cur, foot); now.list.append(main);
    write(cur, toks, false); markBacking('kanban');
    for (const [col, list] of [[next, w.after], [sung, w.before]]) for (const l of list.slice(0, tall ? 2 : 5)) { const c = card(l); col.list.append(c); if (col.list.scrollHeight > col.list.clientHeight + 1) { c.remove(); break; } }
    const st = getComputedStyle(main), inW = main.clientWidth - 2 * parseFloat(st.paddingLeft), inH = now.list.clientHeight - 2 * parseFloat(st.paddingTop) - foot.offsetHeight;
    fillFit(cur, inW, inH, Math.min(H * 0.104, W * (tall ? 0.092 : 0.058)) * size, 15);
    turns(pics, fx, true);
    if (!text) return;
    const was = fx && follows('kanban', view); keep('kanban', view, {});
    if (!fx) return;
    light(toks, fx);
    if (!was) return;
    const ms = Math.min(360, fx.dur), way = rtl ? -1 : 1;   // the cards move on by one column
    timeline.add(main, [{ opacity: 0.3, transform: tall ? 'translateY(-34%) scale(0.7)' : `translateX(${-way * 42}%) scale(0.6)` }, { opacity: 1, transform: 'none' }], { duration: ms, easing: EASY }, fx.start);
    const done = sung.list.firstElementChild, left = [...next.list.children];
    if (done) timeline.add(done, [{ opacity: 0, transform: tall ? 'translateY(-60%)' : `translateX(${-way * 60}%)` }, { opacity: 0.85, transform: 'none' }], { duration: ms, easing: EASY }, fx.start);
    const step = left[0]?.offsetHeight || 0;
    left.forEach((c) => timeline.add(c, [{ transform: `translateY(${px(step * 0.6)})` }, { transform: 'none' }], { duration: ms, easing: EASY }, fx.start));
  }

  /* ---------- Slides ---------- */
  function buildSlides(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'slides'), g = room(1, 1), { W, H } = g, w = place(view), high = g.bottom - g.top;
    const wide = Math.min(W * (tall ? 0.92 : 0.93), H * 1.8), gap = Math.max(10, Math.min(W, H) * 0.03), many = tall ? 3 : short ? 3 : 5;
    const railW = tall ? wide : clampN(wide * 0.18, 96, 330), slideW = tall ? wide : wide - railW - gap, thumbH = tall ? ((wide - gap * 2) / 3) * 0.66 : (high - gap * 0.7 * (many - 1)) / many, slideH = tall ? Math.min(high - thumbH - gap, wide * 1.06) : high;
    if (tall) box.classList.add('tall');
    box.style.cssText = `width:${px(wide)};height:${px(tall ? slideH + thumbH + gap : high)};top:${px(g.mid)};--gap:${px(gap)};--rail:${px(railW)};--th:${px(thumbH)};--sh:${px(slideH)}`;
    const strip = el('div', 'sl-r'), slide = el('div', 'sl-s'), pic = deco('span', 'sl-p');
    const around = text ? [...w.before.slice(0, 2).reverse(), null, ...w.after] : [null, ...w.after], from = clampN(around.indexOf(null) - Math.floor(many / 2), 0, Math.max(0, around.length - many)), n0 = w.n - around.indexOf(null) + from;
    const thumb = Math.min(thumbH * 0.17, (tall ? wide / 3 : railW) * 0.098);
    around.slice(from, from + many).forEach((l, i) => {
      const t = el('div', 'sl-t' + (l ? '' : ' on')), b = l ? lineOf(l.text) : deco('div', 'line context', label('', text || songName())), num = label('sl-n', l || text ? Math.max(1, n0 + i) : '');
      b.style.fontSize = px(Math.max(10.5, thumb)); t.append(num, b); strip.append(t);
    });
    const pics = faces(pic, el('i'), toks);   // a slide without a picture is words alone
    const head = text ? deco('div', 'sl-h', label('', songName())) : el('i');
    slide.append(head, pic, cur); box.append(strip, slide);
    write(cur, toks, false); markBacking('slides');
    const pad = parseFloat(getComputedStyle(slide).paddingLeft);
    fillFit(cur, slideW - pad * 2, (slideH - pad * 2) * (short ? 0.76 : 0.66), Math.min(slideH * (pics.length > 1 ? 0.165 : 0.2), slideW * (tall ? 0.125 : pics.length > 1 ? 0.102 : 0.118)) * size, 15);
    const free = slideH - cur.offsetHeight - pad * 2.5;
    pic.style.cssText = `width:${px(clampN(Math.min(free, slideW * 0.3), 0, slideH * 0.42))}`;
    if (free < 26) pic.style.display = 'none';
    turns(pics, fx, true);
    if (!text) return;
    const was = fx && follows('slides', view); keep('slides', view, {});
    if (!fx) return;
    light(toks, fx);
    if (was) { const o = { duration: Math.min(300, fx.dur), easing: EASY }; timeline.add(slide, [{ opacity: 0.2, transform: `translate${tall ? 'X' : 'Y'}(7%)` }, { opacity: 1, transform: 'none' }], o, fx.start); }
  }

  /* ---------- E-reader ---------- */
  function buildEreader(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'ereader'), g = room(1, 1), { W, H } = g, w = place(view), wide = Math.min(W * (tall ? 0.86 : 0.78), H * 1.5), bar = clampN(Math.min(H * 0.03, W * 0.036), 13, 26);
    const page = el('div', 'er-p'), sheet = el('div', 'er-s'), foot = deco('div', 'er-f');
    box.append(page, foot); page.append(sheet);
    const f = Math.min(H * (short ? 0.09 : 0.068), W * (tall ? 0.066 : 0.044)) * Math.min(size, 1.5) / (text ? 1 : 0.62);
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)}`; foot.style.fontSize = px(bar);
    const gapOf = () => label('er-g', '\u00a0/');   // stays with the line it ends
    const lines = (list) => list.forEach((l) => { const e = lineOf(l.text); e.dir = ''; sheet.append(e, gapOf(), ' '); });
    lines(w.before.slice(0, 8).reverse());
    write(cur, toks); sheet.append(cur);
    if (w.after.length) sheet.append(gapOf(), ' ');
    lines(w.after.slice(0, 9));
    markBacking('ereader');
    const left = w.after.length, share = w.of ? (w.n / w.of) * 100 : 0, done = el('i', 'er-on'), rail = el('i', 'er-b'); rail.append(done); done.style.transform = `translateX(${(share - 100) * (box.dir === 'rtl' ? -1 : 1)}%)`;
    foot.append(label('', songName()), rail, label('', left > 1 ? `${left} lines left` : left ? '1 line left' : 'Last line'));
    // Whole rows only: the page is as many rows high as there is room for, and starts so that the line is near its middle.
    let size1 = f, lh, fit;
    const probe = el('i'); probe.style.cssText = 'position:absolute;font-size:100px;line-height:normal'; probe.textContent = 'x'; sheet.append(probe);
    sheet.style.lineHeight = Math.max(1.52, probe.offsetHeight / 100); probe.remove();   // a font with long tails gets taller rows, so none is cut off at the page's edge
    for (let i = 0; i < 9; i++, size1 *= 0.9) {   // a very long line is set smaller, until the page holds all of it
      sheet.style.fontSize = px(size1); lh = parseFloat(getComputedStyle(sheet).lineHeight); fit = Math.max(3, Math.floor((g.bottom - g.top - bar * 3.4) / lh));
      const r = cur.getBoundingClientRect(); if (Math.round(r.height / lh + 0.2) <= fit) break;
    }
    const S = sheet.getBoundingClientRect(), rowOf = (e) => { const r = e.getClientRects()[0]; return r ? Math.round((r.top + r.height / 2 - S.top) / lh - 0.5) : 0; };
    const total = Math.round(sheet.offsetHeight / lh), spanOf = (e) => { const r = [...e.getClientRects()], a = rowOf(e), z = Math.round((r[r.length - 1].top + r[r.length - 1].height / 2 - S.top) / lh - 0.5); return [a, z]; };
    const [a, z] = spanOf(cur), rows = Math.min(fit, total), skip = (r0, r1) => clampN(Math.round((r0 + r1 + 1 - rows) / 2), 0, Math.max(0, total - rows)), at = skip(a, z);
    page.style.height = px(rows * lh); sheet.style.transform = `translateY(${px(-at * lh)})`;
    if (!text) return;
    const was = fx && follows('ereader', view); keep('ereader', view, {});
    if (!fx) return;
    toks.forEach((t, i) => {
      turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
      if (t.ico) { turn(t.ico, 'var(--unlit)', 'var(--k0)', t.at, fx.start); pop(t.ico, t.at, t.next, fx); }
      const m = deco('i', 'er-m'); t.el.append(m);
      turns([{ e: null, at: 0 }, { e: m, at: t.at }, ...(toks[i + 1] ? [{ e: null, at: t.next }] : [])], fx);
    });
    const old = cur.previousElementSibling?.previousElementSibling, from = was && old ? skip(...spanOf(old)) : at;
    if (from !== at) timeline.add(sheet, [{ transform: `translateY(${px(-from * lh)})` }, { transform: `translateY(${px(-at * lh)})` }], { duration: Math.min(420, fx.dur), easing: EASY }, fx.start);
  }

  /* ---------- Whiteboard ---------- */
  const P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const smooth = (p) => { let d = 'M' + P(...p[0]); for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]; d += `C${P(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${P(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${P(...c)}`; } return d; };
  function buildWhiteboard(view) {
    const { cur, toks, text, rtl, fx, box, tall, size } = surface(view, 'whiteboard'), g = room(tall ? 0.9 : 0.86, tall ? 0.9 : 0.88), seed = seedOf(text), n = (i, k = 1) => (hash(seed, i) - 0.5) * 2 * k;
    const parts = split(toks, { target: tall ? 11 : 12, max: tall ? 17 : 20, most: 4, runs: tall ? 5 : 3 }), k = parts.length, key = text ? toks.find((t) => t.pic) || longest(toks) : null;
    box.append(cur);
    cur.style.cssText = `width:${px(g.bw)};top:${px(g.mid)}`;
    parts.forEach((p, i) => { const r = el('span', 'wb-r'); if (i) cur.append(' '); write(r, p); cur.append(r); p.row = r; });
    markBacking('whiteboard');
    const gap = k > 1 ? Math.min(g.bh / k, g.H * (tall ? 0.17 : 0.27)) : 0;
    largest((s) => { cur.style.fontSize = px(s); }, () => parts.every((p) => p.row.offsetWidth <= g.bw * (k > 1 ? 0.8 : 1)) && (k < 2 || parts[0].row.offsetHeight <= gap * 0.66), Math.min(g.H * 0.15, g.W * (tall ? 0.13 : 0.088)) * size, 16);
    const f = parseFloat(getComputedStyle(cur).fontSize), high = parts[0].row.offsetHeight, H = gap * (k - 1) + high, spare = 0.36 * f;
    cur.style.height = px(H);
    parts.forEach((p, i) => {   // from side to side, a little nearer the middle than the edges
      const free = g.bw - p.row.offsetWidth - spare * 2, side = k === 1 ? 0.5 : i % 2 ? 0.86 : 0.1, l = spare + free * (rtl ? 1 - side : side) + (k > 1 ? n(i, Math.min(14, free * 0.05)) : 0);
      p.row.style.left = px(clampN(l, 0, g.bw - p.row.offsetWidth)); p.row.style.top = px(i * gap); p.b = { l, r: l + p.row.offsetWidth, t: i * gap, b: i * gap + high, m: i * gap + high / 2 };
    });
    if (!text) return;
    const pen = Math.max(3, f * 0.075), marks = [];
    const draw = (d, l, t, r, b, from, cls, at, ms) => {   // a stroke in a window of its own, uncovered from one side
      const m = pen * 1.4, w = r - l + m * 2, h = b - t + m * 2, win = deco('i', 'wb-m ' + cls), s = drawing(`${P(l - m, t - m)} ${P(w, h)}`, d), hold = el('i', 'wb-i');
      win.style.cssText = `left:${px(l - m)};top:${px(t - m)};width:${px(w)};height:${px(h)};--pen:${pen.toFixed(1)}`; hold.append(s); win.append(hold); cur.append(win);
      marks.push({ win, hold, from, w, h, at, ms });
    };
    const S = cur.getBoundingClientRect(), boxOf = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - S.left, r: r.right - S.left, t: r.top - S.top, b: r.bottom - S.top }; };
    // A ring round the word with the picture, or the longest; two lines under another strong one.
    const host = boxOf(key.ico ? key.el.parentNode : key.el), ring = { l: host.l - 0.3 * f, r: host.r + 0.3 * f, t: host.t - 0.06 * f, b: host.b + 0.1 * f };
    const cx = (ring.l + ring.r) / 2, cy = (ring.t + ring.b) / 2, rx = (ring.r - ring.l) / 2, ry = (ring.b - ring.t) / 2, arc = (a, b, k0, k1) => smooth(Array.from({ length: 9 }, (_, i) => { const u = ((a + ((b - a) * i) / 8) * Math.PI) / 180, q = k0 + ((k1 - k0) * i) / 8 + n(i + a, 0.014); return [cx + rx * q * Math.cos(u), cy + ry * q * Math.sin(u)]; }));
    const at = Math.min(key.at + clamped(key, 160), fx ? fx.dur - 60 : Infinity), over = 0.12 * ry + 2, ms = 300;
    draw(arc(196, 362, 0.93, 1), ring.l - over, ring.t - over, ring.r + over, cy + ry * 0.2, 'left', 'ring', at, ms / 2);
    draw(arc(2, 214, 1, 1.06), ring.l - over, cy - ry * 0.62, ring.r + over, ring.b + over, 'right', 'ring', at + ms / 2, ms / 2);
    const second = toks.filter((t) => t !== key && !weak(t) && !t.back && t.n > 2).sort((a, b) => b.n - a.n)[0];
    if (second) { const b = boxOf(second.el), w = b.r - b.l, y = b.b - 0.04 * f; draw(smooth([[b.l - 2, y + n(1, 3)], [b.l + w * 0.5, y - 0.05 * f], [b.r + 0.04 * f, y + n(2, 3)]]), b.l - 4, y - 0.1 * f, b.r + 0.06 * f, y + 0.08 * f, 'left', 'under', second.at + clamped(second, 140), 200); }
    // Arrows: out of the end of a phrase, into the next.
    for (let i = 0; i + 1 < k; i++) {
      const a = parts[i].b, b = parts[i + 1].b, ringed = (p) => p.includes(key), up = 0.12 * f + (ringed(parts[i + 1]) ? 0.2 * f : 0), off = 0.3 * f + (ringed(parts[i]) ? 0.24 * f : 0), right = b.l + b.r > a.l + a.r, edge = right ? a.r + off : a.l - off, mid = (b.l + b.r) / 2, tip = clampN(right ? Math.max(mid, edge + 0.9 * f) : Math.min(mid, edge - 0.9 * f), b.l + 0.4 * f, b.r - 0.4 * f);
      const clear = right ? tip - edge : edge - tip, from = right ? a.r - 1.3 * f : a.l + 1.3 * f, start = clear > 0.7 * f ? [edge, a.m] : [clampN(from, a.l, a.r), a.b + (ringed(parts[i]) ? 0.22 : 0) * f];
      const end = [clear > 0.7 * f ? tip : clampN(start[0] + (right ? 0.7 : -0.7) * f, b.l + 0.3 * f, b.r - 0.3 * f), b.t - up * 0.6];
      if (end[1] - start[1] < 0.24 * f) continue;
      const bend = clear > 0.7 * f ? [end[0], start[1]] : [start[0], (start[1] + end[1]) / 2], pts = Array.from({ length: 9 }, (_, j) => { const u = j / 8, v = 1 - u; return [v * v * start[0] + 2 * v * u * bend[0] + u * u * end[0], v * v * start[1] + 2 * v * u * bend[1] + u * u * end[1]]; });
      const q = pts[7], ang = Math.atan2(end[1] - q[1], end[0] - q[0]), z = 0.26 * f, wing = (s) => [end[0] - z * Math.cos(ang + s * 0.62), end[1] - z * Math.sin(ang + s * 0.62)], d = smooth(pts), head = `M${P(...wing(1))}L${P(...end)}L${P(...wing(-1))}`;
      const xs = [start[0], end[0], wing(1)[0], wing(-1)[0]], ys = [start[1], end[1], wing(1)[1], wing(-1)[1]], when = parts[i][parts[i].length - 1], go = when.at + (when.next - when.at) * 0.4;
      draw(d + head, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), clear > 0.7 * f ? (right ? 'left' : 'right') : 'top', 'arrow', go, Math.max(60, Math.min(340, parts[i + 1][0].at - go)));
    }
    if (!fx) return;
    light(toks, fx);
    marks.forEach((m) => { const a = Math.min(m.at, fx.dur - 2); wipe(m.win, m.hold, m.from === 'left' ? -m.w : m.from === 'right' ? m.w : 0, m.from === 'top' ? -m.h : 0, a, m.ms, fx, 'cubic-bezier(0.4, 0, 0.6, 1)'); });
  }

  /* ---------- Quiz ---------- */
  function buildQuiz(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'quiz'), g = room(tall ? 0.9 : 0.84, 0.94), wide = Math.min(g.bw, g.H * 1.5), key = text ? keyWord(toks) || longest(toks) : null, seed = seedOf(text);
    const board = deco('div', 'qz-o'), plain = (s) => inner(s).toLowerCase();
    box.append(cur); write(cur, toks, false); markBacking('quiz');
    if (key) {
      const said = el('span', 'qz-s', key.text); key.el.textContent = ''; key.el.classList.add('qz-k'); key.el.append(said); key.said = said;
      // The other answers: words of the song about as long as the right one, or things from the picture set.
      const mine = new Set(toks.map((t) => plain(t.text))), pool = new Map();
      for (const l of view.lines) for (const q of (l.text || '').split(/\s+/)) { const s = inner(q), low = s.toLowerCase(); if (low && !mine.has(low) && !pool.has(low) && s.length > 2 && !weak({ text: s }) && !/[()]/.test(q)) pool.set(low, s); }
      const near = [...pool.values()].map((s, i) => [s, Math.abs(graphemes(s).length - key.n) + hash(seed, i) * 3]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([s]) => s);
      for (const s of ['river', 'summer', 'window', 'silver']) if (near.length < 3 && !mine.has(s) && !near.includes(s)) near.push(s);
      const spot = Math.floor(hash(seed, 9) * 4), answers = [...near.slice(0, spot), inner(key.text), ...near.slice(spot)], low = key.text === key.text.toLowerCase();
      answers.forEach((s, i) => {
        const right = i === spot, o = el('i', 'qz-a'), face = (c) => { const e = el('i', 'qz-f ' + c), p = window.spKit.pictureFor(s, true); e.append(label('qz-l', 'ABCD'[i]), label('qz-w', right || !low ? s : s.toLowerCase())); if (right && p) e.append(icon(p.id, 'qz-i')); return e; };
        o.append(face('off')); if (right) { o.append(key.on = face('on')); key.o = o; } board.append(o);
      });
      box.append(board);
    }
    if (tall) box.classList.add('tall');
    const cap = Math.min(g.H * 0.108, g.W * (tall ? 0.09 : 0.066)) * size, z = clampN(Math.min(cap * 0.5, g.H * 0.05), 14, 34);
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)}`; board.style.fontSize = px(z);
    fillFit(cur, wide, Math.max(50, g.bh - (key ? board.offsetHeight + z * 1.6 : 0)), cap, 15);
    if (key) [...board.children].forEach((o) => o.querySelectorAll('.qz-w').forEach((e) => { const over = e.scrollWidth / Math.max(1, e.clientWidth); if (over > 1) e.style.fontSize = (1 / over - 0.01).toFixed(3) + 'em'; }));
    if (!text || !fx) return;
    toks.forEach((t) => { if (t !== key) turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); });
    show(key.on, key.at, fx);
    timeline.add(key.o, [{ transform: 'none' }, { transform: 'scale(1.05)', offset: 0.4 }, { transform: 'none' }], { delay: key.at, duration: Math.max(1, Math.min(300, fx.dur - key.at)), easing: 'ease-out' }, fx.start);
    const ms = Math.max(1, Math.min(240, fx.dur - key.at));
    timeline.add(key.said, [{ opacity: 0, transform: 'translateY(0.5em)' }, { opacity: 1, transform: 'none' }], { delay: key.at, duration: ms, easing: EASY }, fx.start);
  }

  /* ---------- Lyric cards for all eighteen (drawn by share.js, see special5.js) ----------
     Each has its style's own surroundings round the lines. plan: the lines' pictures, and one word that says something. */
  const { cardWords, pictures } = window.spKit.fifth, { TICK, VIEW, KEYS, BARS, PHONE } = window.spKit.ninth;
  function planOf(lines) {
    const toks = lines.flatMap((l) => { const w = cardWords(l).map((t) => ({ ...t, at: 0, next: 1 })); pictures(w, l); return w; }), pics = [...new Set(toks.filter((t) => t.pic).map((t) => t.pic.id))];
    return { toks, pics, key: toks.length ? toks.find((t) => t.pic && !t.back) || longest(toks) : null, seed: seedOf(lines.join(' ')) };
  }
  const wordsOf = (o) => o.rows.flatMap((r) => r.words.map((q) => ({ ...q, bl: r.bl })));
  const put = (o, s, l, y, z, w, c, at = 'left') => { o.UI(z, w); o.x.fillStyle = c; o.x.textAlign = at; o.x.fillText(s, l, y); o.x.textAlign = 'left'; };
  const rect = (o, l, t, w, h, r, c) => { o.x.fillStyle = c; o.roundRect(o.x, l, t, w, h, r); o.x.fill(); };
  const dot = (o, cx, cy, r, c) => { o.x.fillStyle = c; o.x.beginPath(); o.x.arc(cx, cy, r, 0, 7); o.x.fill(); };
  const strokeOf = (o, d, l, t, z, box, c, w) => { const { x } = o; x.save(); x.translate(l, t); x.scale(z / box, z / box); x.strokeStyle = c; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; for (const q of [].concat(d)) x.stroke(new Path2D(q)); x.restore(); };
  const panel = (o, above, below, c, r = 0.5) => { const { p, area, rows, bottom } = o, t = rows[0].top - above * p, h = bottom + below * p - t; rect(o, area.l, t, area.w, h, r * p, c); return { l: area.l, t, w: area.w, h, b: t + h, r: area.l + area.w }; };
  const hole = (o, cx, cy, r) => dot(o, cx, cy, r, o.bg);
  const box = (o, n, w, gap, h, y) => { const l = o.rows.reduce((m, r) => Math.min(m, r.l), 1e9); return Array.from({ length: n }, (_, i) => ({ l: l + i * (w + gap), t: y, w, h })); };
  const look = (room, draw, more = {}) => ({ scene: 'card', align: 'left', lead: 1.2, maxEm: 0.094, room, prep: planOf, ...more, draw });
  const cards = {
    checklist: look([1.36, 0, 0], (o) => {
      const { x, p, rows, v } = o, k = v('--k0', '#FF9F5A');
      rows.forEach((r, i) => { if (!o.B.rows[i].first) return; const z = 0.84 * p, l = r.l - 1.3 * p, t = r.bl - o.cap / 2 - z / 2; dot(o, l + z / 2, t + z / 2, z / 2, k); strokeOf(o, TICK, l, t, z, 24, v('--k-ink', '#1B0E04'), 2.9); });
      o.say();
    }, { lead: 1.3 }),
    timeline: look([0, 0, 2.5], (o) => {
      const { x, p, area, bottom, v, st } = o, t = bottom + 0.55 * p, W = o.W, h = 0.66 * p, toks = st.plan.toks, gap = 0.05 * p, all = toks.reduce((s, q) => s + q.n + 1.4, 0), wide = area.w * 0.94;
      rect(o, 0, t, W, 2.1 * p, 0, v('--bed', '#14161D'));
      let l = area.l;
      toks.forEach((q) => { const w = ((q.n + 1.4) / all) * wide - gap; rect(o, l, t + 0.36 * p, w, h, 0.1 * p, v('--clip', '#35489A')); if (q.pic) { rect(o, l, t + 1.12 * p, w, h, 0.1 * p, v('--k0', '#F2B84B')); if (w > 0.5 * p) o.picture(q.pic.id, l + w / 2, t + 1.12 * p + h / 2, 0.46 * p, v('--k-ink', '#1A1204')); } l += w + gap; });
      x.fillStyle = v('--head', '#FF5B4D'); x.fillRect(l, t - 0.06 * p, 0.05 * p, 2.16 * p); o.roundRect(x, l - 0.13 * p, t - 0.14 * p, 0.31 * p, 0.28 * p, 0.07 * p); x.fill();
      o.say();
    }, { align: 'center' }),
    poll: look([0.6, 1.45, 0.5], (o) => {
      const { p, v, st } = o, b = panel(o, 1.45, 0.5, v('--fill', '#124A39'), 0.36), id = st.plan.pics[0], y = b.t + 0.98 * p;
      if (id) o.picture(id, b.l + 0.96 * p, y - 0.2 * p, 0.74 * p, v('--k0', '#8FF0CB')); else strokeOf(o, TICK, b.l + 0.56 * p, y - 0.58 * p, 0.76 * p, 24, v('--k0', '#8FF0CB'), 2.9);
      put(o, '100%', b.r - 0.6 * p, y, 0.56 * p, 650, o.cur, 'right'); o.say();
    }),
    picker: look([1.6, 0.5, 0.5], (o) => {
      const { p, v, st, rows, area } = o, wing = (k, y) => rect(o, area.l + area.w * 0.06 * k, y, area.w * (1 - 0.12 * k), 0.5 * p, 0.16 * p, o.mix(v('--off', '#1D1E25'), 100 - k * 34, o.bg));
      const t = rows[0].top - 0.5 * p, b = o.bottom + 0.5 * p; wing(1, t - 0.64 * p); wing(1, b + 0.14 * p); panel(o, 0.5, 0.5, v('--off', '#1D1E25'));
      o.picture(st.plan.pics[0] || 'music-notes', area.l + 0.84 * p, (t + b) / 2, 0.84 * p, v('--k0', '#FFD25E')); o.say();
    }),
    phonecall: look([0, 3.1, 1.9], (o) => {
      const { x, p, v, st, rows, bottom, W } = o, k = v('--k0', '#6FB3FF'), ink = v('--k-ink', '#0A1424'), cy = rows[0].top - 1.85 * p, r = 0.94 * p, id = st.plan.pics[0], z = 1.04 * p;
      dot(o, W / 2, cy, r * 1.36, o.mix(k, 8, o.bg)); dot(o, W / 2, cy, r * 1.17, o.mix(k, 18, o.bg)); dot(o, W / 2, cy, r, k);
      if (id) o.picture(id, W / 2, cy, 1.1 * p, ink); else { x.textBaseline = 'middle'; put(o, (graphemes(o.spec.artist || '')[0] || '♪').toUpperCase(), W / 2, cy + 0.04 * p, 0.9 * p, 700, ink, 'center'); x.textBaseline = 'alphabetic'; }
      Object.entries(PHONE).forEach(([name, d], i) => { const end = name === 'end', cx = W / 2 + (i - 1) * 1.6 * p, c = bottom + 1.2 * p; dot(o, cx, c, z / 2, end ? v('--end', '#F2453D') : o.mix(o.cur, 14, o.bg)); if (end) d.forEach((q) => o.path(q, cx - z * 0.27, c - z * 0.27, z * 0.54, 24, v('--on-end', '#FFFFFF'))); else strokeOf(o, d, cx - z * 0.23, c - z * 0.23, z * 0.46, 24, o.cur, 1.9); });
      o.say();
    }, { align: 'center', ground: ({ x, W, H, v, mix, bg, radial }) => { const g = v('--glow', '#1C2640'); if (g !== bg) radial(x, W, H, 0.5, 0.16, 0.9, 0.8, [[0, g], [0.74, mix(g, 0, 'transparent')]]); } }),
    boardingpass: look([0.7, 1.75, 2.1], (o) => {
      const { x, p, v, st, area, bottom } = o, k = v('--k0', '#2751E6'), b = panel(o, 1.75, 2.1, v('--card', '#E6E9EF'), 0.42), cut = bottom + 0.46 * p;
      x.save(); o.roundRect(x, b.l, b.t, b.w, b.h, 0.42 * p); x.clip(); x.fillStyle = k; x.fillRect(b.l, b.t, b.w, 1.16 * p); x.restore();
      put(o, 'Boarding pass', b.l + 0.7 * p, b.t + 0.74 * p, 0.44 * p, 680, v('--k-ink', '#FFFFFF')); o.picture('airplane-tilt', b.r - 1 * p, b.t + 0.58 * p, 0.66 * p, v('--k-ink', '#FFFFFF'));
      x.fillStyle = o.bg; for (let l = b.l + 0.34 * p; l < b.r - 0.3 * p; l += 0.24 * p) x.fillRect(l, cut, 0.12 * p, 0.05 * p); hole(o, b.l, cut + 0.025 * p, 0.2 * p); hole(o, b.r, cut + 0.025 * p, 0.2 * p);
      const top = cut + 0.42 * p, h = 0.86 * p, id = st.plan.pics[0]; if (id) o.picture(id, b.l + 1.12 * p, top + h / 2, 0.86 * p, k);
      const from = b.l + (id ? 2 : 0.7) * p, bars = BARS(st.plan.seed), unit = (b.r - 0.7 * p - from) / bars.reduce((s, q) => s + q + 1.4, 0); let l = from; x.fillStyle = o.cur; for (const q of bars) { x.fillRect(l, top, q * unit, h); l += (q + 1.4) * unit; }
      o.say();
    }),
    swatches: look([0.6, 2.4, 0.5], (o) => {
      const { x, p, v, st, rows } = o, b = panel(o, 2.4, 0.5, v('--card', '#F1EFEA'), 0.24), n = clampN(st.plan.toks.length, 2, 5), w = b.w / n, h = 2 * p, pics = st.plan.pics;
      x.save(); o.roundRect(x, b.l, b.t, b.w, b.h, 0.24 * p); x.clip();
      for (let i = 0; i < n; i++) { const k = (st.plan.seed + i * 3) % 10; x.fillStyle = v('--s' + k, '#C65A4B'); x.fillRect(b.l + i * w, b.t, w + 1, h); if (pics[i]) o.picture(pics[i], b.l + (i + 0.5) * w, b.t + h / 2, Math.min(1 * p, w * 0.6), v('--i' + k, '#17171B')); }
      x.restore(); o.say();
    }),
    dictionary: look([0.8, 2.3, 0], (o) => {
      const { x, p, v, st, rows, area, bottom } = o, k = v('--k0', '#E8A15C'), word = inner(st.plan.key?.text || ''), id = st.plan.key?.pic?.id, top = rows[0].top;
      let z = 1.5 * p; o.setFont(x, st.font, z); const wide = area.w - (id ? 1.6 * p : 0), w = x.measureText(word).width; if (w > wide) z *= wide / w;
      o.setFont(x, st.font, z); x.fillStyle = o.cur; x.fillText(word, area.l, top - 0.86 * p); if (id) o.picture(id, area.l + Math.min(w, wide) + 0.9 * p, top - 0.86 * p - z * 0.3, 1.05 * p, k);
      x.fillStyle = k; x.fillRect(area.l, top + 0.08 * p, Math.max(4, 0.06 * p), bottom - top - 0.1 * p); o.say();
    }),
    glide: look([0, 0, 3.7], (o) => {
      const { x, p, v, st, bottom, W } = o, k = 0.9 * p, l0 = (W - 10 * k) / 2, t0 = bottom + 0.75 * p, spots = new Map();
      rect(o, l0 - 0.16 * p, t0 - 0.16 * p, 10 * k + 0.32 * p, 3 * k + 0.32 * p, 0.24 * p, v('--bed', '#17181D'));
      KEYS.forEach((r, y) => [...r].forEach((c, i) => { const l = l0 + (i + (10 - r.length) / 2) * k, t = t0 + y * k; spots.set(c, [l + k / 2, t + k / 2]); rect(o, l + 0.05 * p, t + 0.05 * p, k - 0.1 * p, k - 0.1 * p, 0.14 * p, v('--off', '#2B2D35')); put(o, c, l + k / 2, t + k / 2 + 0.14 * p, 0.4 * p, 560, v('--on-off', '#D9DBE3'), 'center'); }));
      const way = [...inner(st.plan.key?.text || '').normalize('NFD').toLowerCase()].filter((c, i, a) => spots.has(c) && c !== a[i - 1]).map((c) => spots.get(c)).slice(-8);
      if (way.length) { x.strokeStyle = v('--k0', '#A294FF'); x.lineWidth = 0.17 * p; x.lineCap = x.lineJoin = 'round'; x.beginPath(); way.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.stroke(); dot(o, ...way[way.length - 1], 0.19 * p, v('--dot', '#FFFFFF')); }
      o.say();
    }, { align: 'center' }),
    widgets: look([0.6, 0.6, 2.75], (o) => {
      const { x, p, v, st, area, bottom } = o, off = v('--off', '#181A20'), k = v('--k0', '#FF6A4D'), b = panel(o, 0.6, 0.55, off, 0.42), t = b.b + 0.2 * p, h = 2 * p, w = (area.w - 0.2 * p) / 2, c = [area.l + w + 0.2 * p + w / 2, t + h / 2];
      rect(o, area.l, t, w, h, 0.42 * p, k); o.picture(st.plan.pics[0] || 'music-notes', area.l + w / 2, t + h / 2, 1.24 * p, v('--k-ink', '#200A05'));
      rect(o, area.l + w + 0.2 * p, t, w, h, 0.42 * p, off); x.lineWidth = 0.17 * p; x.lineCap = 'round'; x.strokeStyle = v('--rail', '#30333D'); x.beginPath(); x.arc(...c, 0.62 * p, 0, 7); x.stroke(); x.strokeStyle = k; x.beginPath(); x.arc(...c, 0.62 * p, -Math.PI / 2, Math.PI); x.stroke();
      o.say();
    }),
    countdown: look([0, 3.2, 0], (o) => {
      const { x, p, v, st, rows, W } = o, k = v('--k0', '#FF9F0A'), cy = rows[0].top - 1.9 * p, r = 1.16 * p;
      x.lineWidth = 0.17 * p; x.lineCap = 'round'; x.strokeStyle = v('--rail', '#212228'); x.beginPath(); x.arc(W / 2, cy, r, 0, 7); x.stroke(); x.strokeStyle = k; x.beginPath(); x.arc(W / 2, cy, r, -Math.PI / 2, Math.PI * 1.06); x.stroke();
      o.picture(st.plan.pics[0] || 'music-notes', W / 2, cy, 1.06 * p, k); o.say();
    }, { align: 'center' }),
    storyboard: look([0, 2.6, 0], (o) => {
      const { x, p, v, st, rows, area } = o, pics = st.plan.pics.slice(0, 3), n = Math.max(2, Math.min(3, pics.length + 1)), k = v('--k0', '#58C7B5'), h = 1.95 * p, w = Math.min(2.5 * p, (area.w - 0.24 * p * (n - 1)) / n), art = [null, null, ...pics].slice(-n);
      box(o, n, w, 0.24 * p, h, rows[0].top - 2.4 * p).forEach((b, i) => { const on = i === n - 1, c = on ? v('--k-ink', '#082620') : k; rect(o, b.l, b.t, b.w, b.h, 0.1 * p, on ? k : v('--tint', '#17322E')); if (art[i]) o.picture(art[i], b.l + b.w / 2, b.t + b.h / 2, 1.2 * p, c); else for (const d of VIEW) o.path(d, b.l + b.w / 2 - 0.65 * p, b.t + b.h / 2 - 0.65 * p, 1.3 * p, 100, c); });
      o.say();
    }),
    mixer: look([0, 3.4, 0], (o) => {
      const { x, p, v, st, rows, W, area } = o, toks = st.plan.toks.slice(0, 9), n = toks.length, gap = 0.12 * p, w = Math.min(1.24 * p, (area.w - gap * (n - 1)) / Math.max(1, n)), h = 3 * p, t = rows[0].top - 3.3 * p, l0 = (W - n * w - (n - 1) * gap) / 2, m = 0.14 * p, seg = (h - 2 * m) / SEGS;
      toks.forEach((q, i) => {
        const l = l0 + i * (w + gap), lvl = Math.round(SEGS * (q.pic ? 0.92 : 0.4 + hash(st.plan.seed, i) * 0.4)), kx = l + w * 0.64, z = Math.min(0.5 * p, w * 0.52), ky = t + h - m - z / 2 - (h - 2 * m - z) * (lvl / SEGS);
        rect(o, l, t, w, h, 0.12 * p, v('--off', '#1B1D21'));
        for (let k = 0; k < SEGS; k++) rect(o, l + w * 0.16, t + m + k * seg, w * 0.12, seg * 0.72, 2, SEGS - k > lvl ? v('--seg', '#2F323A') : k < 3 ? v('--k1', '#F0C64A') : v('--k0', '#6FD66B'));
        rect(o, kx - 0.03 * p, t + m, 0.06 * p, h - 2 * m, 0.03 * p, v('--slot', '#050506')); rect(o, kx - z / 2, ky - z / 2, z, z, 0.1 * p, v('--knob', '#E9EAEC'));
        if (q.pic) o.picture(q.pic.id, kx, ky, z * 0.7, v('--k-ink', '#16171A')); else rect(o, kx - z * 0.28, ky - z * 0.05, z * 0.56, z * 0.1, 2, v('--k-ink', '#16171A'));
      });
      o.say();
    }, { align: 'center' }),
    kanban: look([0.7, 0.62, 1.7], (o) => {
      const { x, p, v, st, area } = o, b = panel(o, 0.62, 1.7, v('--on-card', '#2A2540'), 0.34), e = 0.05 * p, c = [...o.spec.title.normalize('NFD').toUpperCase()].filter((s) => /[A-Z]/.test(s)).slice(0, 4).join('') || 'SONG';
      x.strokeStyle = v('--edge', '#6D57C9'); x.lineWidth = e; o.roundRect(x, b.l + e / 2, b.t + e / 2, b.w - e, b.h - e, 0.34 * p); x.stroke();
      o.picture(st.plan.pics[0] || 'music-notes', b.l + 1.16 * p, b.b - 0.96 * p, 0.92 * p, v('--k0', '#B49CFF')); put(o, `${c}-${1 + (st.plan.seed % 40)}`, b.r - 0.7 * p, b.b - 0.8 * p, 0.42 * p, 560, v('--ctx', '#B4B5C3'), 'right'); o.say();
    }),
    slides: look([0.76, 2.3, 0.72], (o) => {
      const { p, v, st } = o, b = panel(o, 2.3, 0.72, v('--slide', '#1F4434'), 0.26), id = st.plan.pics[0] || 'music-notes';
      o.picture(id, b.r - 1.5 * p, b.t + 1.36 * p, 1.5 * p, v('--k0', '#F2C14E')); o.say();
    }, { lead: 1.1 }),
    ereader: look([0, 0, 1.5], (o) => {
      const { p, v, st, area, bottom, asc, desc } = o, q = wordsOf(o).find((w) => w.word === st.plan.key?.text), y = bottom + 0.95 * p;
      if (q) rect(o, q.l - 0.12 * p, q.bl - asc * 0.92, q.w + 0.24 * p, (asc + desc) * 0.94, 0.1 * p, v('--mark', '#6B4A1E'));
      rect(o, area.l, y, area.w, 0.09 * p, 0.05 * p, v('--rail', '#352D22')); rect(o, area.l, y, area.w * (0.3 + hash(st.plan.seed, 3) * 0.5), 0.09 * p, 0.05 * p, v('--k0', '#E8B45E')); o.say();
    }, { lead: 1.46 }),
    whiteboard: look([0.4, 0.3, 0.3], (o) => {
      const { x, p, v, st } = o, all = wordsOf(o), q = all.find((w) => w.word === st.plan.key?.text), seed = st.plan.seed, n = (i, k) => (hash(seed, i) - 0.5) * 2 * k; o.say();
      if (!q) return;
      const cx = q.l + q.w / 2, cy = q.bl - o.cap * 0.42, rx = q.w / 2 + 0.3 * p, ry = 0.64 * p, pen = Math.max(4, 0.075 * p), line = (d, c) => { x.strokeStyle = c; x.lineWidth = pen; x.lineCap = x.lineJoin = 'round'; x.stroke(new Path2D(d)); };
      line(smooth(Array.from({ length: 17 }, (_, i) => { const u = ((196 + i * 23.5) * Math.PI) / 180, k = 0.94 + i * 0.007 + n(i, 0.014); return [cx + rx * k * Math.cos(u), cy + ry * k * Math.sin(u)]; })), v('--k0', '#FF8474'));
      const two = all.filter((w) => w !== q && graphemes(w.word).length > 2 && !weak({ text: w.word })).sort((a, b) => b.w - a.w)[0];
      if (two) line(smooth([[two.l, two.bl + 0.2 * p], [two.l + two.w / 2, two.bl + 0.16 * p], [two.l + two.w, two.bl + 0.21 * p]]), v('--k2', '#7FD6F0'));
    }, { align: 'center', lead: 1.62, maxEm: 0.115 }),
    quiz: look([0, 0, 3.2], (o) => {
      const { x, p, v, st, rows, area, bottom } = o, k = v('--k0', '#F56AAA'), key = st.plan.key, q = wordsOf(o).find((w) => w.word === key?.text), used = new Set(st.plan.toks.map((t) => inner(t.text).toLowerCase())), rest = ['river', 'summer', 'window', 'silver', 'garden'].filter((s) => !used.has(s)).slice(0, 3), spot = st.plan.seed % 4;
      o.say(); if (!q) return;
      x.fillStyle = k; x.fillText(q.word, q.l, q.bl); x.fillRect(q.l, q.bl + 0.16 * p, q.w, Math.max(4, 0.07 * p));
      const list = [...rest.slice(0, spot), inner(key.text), ...rest.slice(spot)], w = (area.w - 0.24 * p) / 2, h = 1.08 * p, dark = v('--k-ink', '#22060F');
      list.forEach((s, i) => { const on = i === spot, l = area.l + (i % 2) * (w + 0.24 * p), t = bottom + 0.6 * p + Math.floor(i / 2) * (h + 0.22 * p), m = t + h / 2; rect(o, l, t, w, h, 0.28 * p, on ? k : v('--off', '#1F1828')); dot(o, l + 0.64 * p, m, 0.33 * p, on ? dark : v('--dot', '#33293F')); put(o, 'ABCD'[i], l + 0.64 * p, m + 0.14 * p, 0.38 * p, 640, on ? k : v('--ctx', '#B1A6BF'), 'center'); o.UI(0.5 * p, 620); put(o, o.cut(s, w - 1.6 * p), l + 1.24 * p, m + 0.18 * p, 0.5 * p, 620, on ? dark : v('--ctx', '#B1A6BF')); });
    }, { align: 'center' }),
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };

  Object.assign(LAYOUTS, { mixer: buildMixer, kanban: buildBoard, slides: buildSlides, ereader: buildEreader, whiteboard: buildWhiteboard, quiz: buildQuiz });
  window.spKit.tenth = { smooth, P, planOf, wordsOf, put, rect, dot, strokeOf, panel, look };

  /* The panel's tiles are made before this file runs: what CSS can't draw in them. a: the tile; c: the sample's words. */
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .tile-art`).forEach((a) => { if (!a.querySelector('svg')) fn(a, a.querySelector('.c')); });
  const pic = (id) => icon(id, 't9-i'), hold = (cls, ...kids) => { const e = el('i', cls); e.append(...kids); return e; }, view = () => { const s = drawing('0 0 100 100', ...VIEW); s.setAttribute('class', 't9-i'); return s; };
  art('picker', (a, c) => c.append(pic('cloud')));
  art('phonecall', (a) => a.prepend(hold('', pic('cloud'))));
  art('dictionary', (a, c) => { const h = hold('', pic('cloud')); h.dataset.t = c.lastElementChild?.textContent || ''; a.prepend(h); });
  art('glide', (a) => {
    const s = window.spKit.svgEl('svg', { viewBox: '0 0 200 48', preserveAspectRatio: 'none', focusable: 'false' }), at = new Map();
    KEYS.forEach((r, y) => [...r].forEach((k, i) => { const l = 5 + (i + (10 - r.length) / 2) * 19, t = 4 + y * 14; at.set(k, [l + 9.5, t + 6]); s.append(window.spKit.svgEl('rect', { x: l + 1, y: t, width: 17, height: 12, rx: 2.5 })); }));
    s.append(window.spKit.svgEl('path', { d: 'M' + [...'sky'].map((k) => at.get(k).join(' ')).join('L') }), window.spKit.svgEl('circle', { cx: at.get('y')[0], cy: at.get('y')[1], r: 4 })); a.append(hold('', s));
  });
  art('widgets', (a) => a.append(hold('', pic('cloud')), hold('r')));
  art('storyboard', (a) => a.prepend(hold('', hold('', view()), hold('', view()), hold('', pic('cloud')))));
  art('kanban', (a, c) => c.append(pic('cloud')));
  art('slides', (a, c) => c.append(pic('cloud')));
  art('whiteboard', (a, c) => c.lastElementChild?.append(hold('', drawing('0 0 100 60', 'M14 34C8 12 40 4 62 6S98 24 90 40 48 58 28 54 6 34 18 20'))));
  art('quiz', (a) => a.append(hold('', hold(''), hold(''), hold(''), hold(''))));
  invalidate();   // in case a line was drawn before this file arrived
})();

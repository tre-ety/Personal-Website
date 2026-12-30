/* Lyrical: twelve Special styles, each with a layout of its own (30 Dec 2026, Miguel: "i need more variety like similar to
   reactions, rich text, voice note, and sleeve"). What they keep from those: a dark, quiet ground, medium letters that are
   never bent, small pictures, words that light up as they are sung. What is new is where things stand:

   - Checklist: the line as things to do, a phrase each, ticked off as it is sung.
   - Timeline: a film editor's track under the sentence, a clip for every word as long as the word is, and a playhead.
   - Poll: the lines are the answers of a poll; the one being sung fills up.
   - Picker: a wheel of lines, as for choosing a time, and a wheel of pictures beside it.
   - Phone call: the line is who is calling, its pictures are the photograph.
   - Boarding pass: a printed pass whose barcode is read as the line is sung.
   - Swatches: a paint card for every phrase, poured in as it is sung.
   - Dictionary: the line's strong words are looked up one after another; the line itself is the example.
   - Glide: a phone's keyboard, and the way a finger goes over it to write each word.
   - Widgets: a home screen, with the line, its picture, the time and the next line in tiles.
   - Countdown: a timer's ring round the line, which runs out as the line does.
   - Storyboard: a frame for every phrase, its picture large and its words as the caption.

   Six more are in special10.js. As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of
   colour are animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the
   finished line is shown, still.

   Uses window.spKit (special.js to special5.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special9.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, LATIN, JOINED, begin, room, lineFont, turn, split, icon, hash } = window.spKit;
  const { pictures, longest, seedOf, follows, keep, clamped, hide } = window.spKit.fifth;
  const px = (v) => v.toFixed(1) + 'px';
  const EASY = 'cubic-bezier(0.3, 0.7, 0.3, 1)';
  const inner = (word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || word;
  const drawing = (box, ...paths) => { const s = svgEl('svg', { viewBox: box, focusable: 'false' }); for (const p of paths) s.append(svgEl('path', typeof p === 'string' ? { d: p } : p)); return hide(s); };
  const deco = (tag, cls, ...kids) => { const e = hide(el(tag, cls)); e.append(...kids); return e; };
  const label = (cls, t) => { const e = hide(el('b', cls)); e.dataset.t = t; return e; };   // words of the drawing, not of the song: written by the CSS, so that they are never copied or read out
  const mins = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ---------- Where the line stands in its song ---------- */
  function place(view) {
    const all = view.lines.map((l, i) => ({ text: l.text, t: l.t, i })).filter((l) => l.text && l.text !== '♪'), at = view.idx;
    return { of: all.length, n: all.filter((l) => l.i <= at).length, before: all.filter((l) => l.i < at).reverse(), after: all.filter((l) => l.i > at), start: view.lines[at]?.t ?? 0 };
  }
  const songName = () => (player.item?.name || 'Lyrics').replace(/\s*[([](?:feat\.?|ft\.?|with)\s[^)\]]*[)\]]/gi, '').trim() || player.item?.name || 'Lyrics';
  const artist = () => player.item?.artists?.[0]?.name || '';

  /* ---------- Parts every one of them uses ---------- */
  /* A box of the style's own, with the line in it wherever the style wants it. */
  const NAMED = new Set(['timeline', 'glide', 'slides', 'whiteboard', 'quiz']);   // in a break these have nothing else to show, so they show the song's name
  function surface(view, name) {
    const b = begin(view, name), box = el('div', 's9 s9-' + name);
    if (b.rtl) box.dir = 'rtl';
    stage.append(box);
    if (b.text) pictures(b.toks, b.text);
    else if (NAMED.has(name)) b.cur.dataset.song = songName();
    return { ...b, box, tall: isPortrait(), short: screenH() < 440, size: currentScale * fontFit() * (b.text ? 1 : 0.62) };
  }
  /* Words as running text, each with its picture before it when it has one. */
  function write(host, toks, pics = true) {
    toks.forEach((t, i) => {
      if (i && !t.glue) host.append(' ');
      t.el = el('span', 's9-w', t.text);
      if (!pics || !t.pic) { host.append(t.el); return; }
      const q = el('span', 's9-g');
      t.ico = icon(t.pic.id, 's9-i');
      q.append(t.ico, t.el); host.append(q);
    });
  }
  function light(toks, fx, on = 'var(--cur)', off = 'var(--unlit)') {
    toks.forEach((t) => {
      turn(t.el, off, on, t.at, fx.start);
      if (!t.ico) return;
      turn(t.ico, off, 'var(--k0)', t.at, fx.start);
      pop(t.ico, t.at, t.next, fx);
    });
  }
  const pop = (e, at, next, fx, from = 0.6) => timeline.add(e, [{ transform: `scale(${from})` }, { transform: 'scale(1.1)', offset: 0.6 }, { transform: 'none' }], { delay: at, duration: Math.max(1, Math.min(280, next - at)), easing: 'ease-out' }, fx.start);
  const show = (e, at, fx, ms = 1) => timeline.add(e, [{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: Math.max(1, Math.min(ms, fx.dur - at)) }, fx.start);
  /* Things that take turns in one place: [{ e, at }], the first from the start of the line. Still: the last of them. */
  function turns(items, fx, bounce) {   // an entry without an element is a time with nothing to see
    if (!fx) { items.slice(0, -1).forEach((q) => { if (q.e) q.e.style.opacity = 0; }); return items; }
    items.forEach((q, i) => {
      if (!q.e) return;
      const next = items[i + 1], f = [], a = i ? Math.max(q.at, 1) : 0;
      if (i) f.push({ at: a - 1, opacity: 0 }, { at: a, opacity: 1, easing: 'step-end' }); else if (next) f.push({ at: 0, opacity: 1, easing: 'step-end' });
      if (next) f.push({ at: Math.max(next.at, a + 1), opacity: 0 });
      if (f.length > 1) track(q.e, f, fx.start);
      if (bounce && i) pop(q.e, a, next ? Math.max(next.at, a + 2) : fx.dur, fx, 0.4);
    });
    return items;
  }
  const tell = (host, list) => list.map(([at, t]) => { const e = label('s9-t', t); host.append(e); return { e, at }; });   // what a counter shows, and from when
  function faces(host, first, toks) {   // a picture's place: something to begin with, then the line's own pictures
    const list = [{ e: first, at: 0 }, ...toks.filter((t) => t.pic).map((t) => ({ e: icon(t.pic.id, 's9-p'), at: t.at }))];
    host.append(...list.map((q) => q.e));
    return list;
  }
  const note = () => icon('music-notes', 's9-p');
  /* The largest size, in px, at which ok() is true. */
  function largest(set, ok, most, least = 14) {
    set(most); if (ok()) return most;
    let lo = least, hi = most;
    while (hi - lo > 0.5) { const m = (lo + hi) / 2; set(m); if (ok()) lo = m; else hi = m; }
    set(lo); return lo;
  }
  const inside = (e) => e.scrollWidth <= e.clientWidth + 1;
  const within = (e, toks) => { const s = getComputedStyle(e), w = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; return inside(e) && toks.every((t) => t.el.offsetWidth <= w); };   // and off its edges
  /* Words in narrow places stay whole, at a smaller size, but for the very long ones. */
  const whole = (cur, toks, most = 13) => { cur.style.overflowWrap = toks.some((t) => t.n > most && LATIN.test(t.text)) ? 'anywhere' : 'normal'; };
  /* A ring that fills or runs down with the line: two halves, each turned behind a window, so that nothing is painted again. */
  function ring(cls, down) {
    const arc = (c) => { const w = el('i', 'w ' + c), a = el('i', 'a'); w.append(a); return Object.assign(w, { a }); }, r = deco('span', 's9-ring ' + cls, el('i', 'rail')), one = arc('one'), two = arc('two'), tip = el('i', 'tip');
    r.append(one, two, el('i', 'root'), tip);
    r.play = (fx) => {
      const D = fx.dur, R = (d) => `rotate(${d}deg)`, [a, b] = down ? [0, 181] : [-181, 0];   // a degree past the edge, so that the half out of sight leaves no hairline
      track(one.a, [{ at: 0, transform: R(a) }, { at: D / 2, transform: R(b) }], fx.start);
      track(two.a, [{ at: D / 2, transform: R(a) }, { at: D, transform: R(b) }], fx.start);
      track(tip, [{ at: 0, transform: R(0) }, { at: D, transform: R(360) }], fx.start);
    };
    return r;
  }
  const lineOf = (text, cls = '') => { const l = lineEl(text, 'context ' + cls); l.dir = 'auto'; return l; };

  /* ---------- Checklist ---------- */
  const TICK = 'M5.200 12.600l4.500 4.500L18.800 7.500';
  function buildChecklist(view) {
    const { cur, toks, text, fx, box, tall, size } = surface(view, 'checklist'), g = room(tall ? 0.88 : 0.8, 0.86);
    const rows = split(toks, { target: tall ? 13 : 18, max: tall ? 20 : 28, most: 5, runs: tall ? 5 : 4 }), head = deco('div', 'ck-h', label('', songName())), count = el('span', 's9-turns');
    head.append(count); box.append(head, cur);
    rows.forEach((p, i) => {
      const r = el('span', 'ck-r'), done = el('i', 'ck-d'), words = el('span', 'ck-t');
      done.append(drawing('0 0 24 24', TICK)); r.append(deco('i', 'ck-o', done), words);
      if (i) cur.append(' ');
      write(words, p); cur.append(r); p.done = done;
    });
    markBacking('checklist');
    const cap = Math.min(g.H * 0.124, g.W * (tall ? 0.094 : 0.074)) * size;
    head.style.fontSize = px(clampN(cap * 0.36, 14, 30));
    fillFit(cur, g.bw, Math.max(60, g.bh - head.offsetHeight), cap, 15);
    box.style.top = px(g.mid);
    const at = rows.map((p) => { const t = p[p.length - 1]; return t.at + Math.min(260, (t.next - t.at) * 0.55); });
    turns(tell(count, text ? [[0, `0 of ${rows.length}`], ...rows.map((_, i) => [at[i], `${i + 1} of ${rows.length}`])] : [[0, '']]), fx);
    if (!text) { rows[0].done.style.opacity = 0; return; }
    if (!fx) return;
    light(toks, fx);
    rows.forEach((p, i) => { show(p.done, at[i], fx); pop(p.done, at[i], fx.dur, fx, 0.3); });
  }

  /* ---------- Timeline ---------- */
  function buildTimeline(view) {
    const { cur, toks, text, fx, box, short, size } = surface(view, 'timeline'), g = room(0.88, 1), { W, H } = g, w = place(view);
    const foot = Math.max(18, H * 0.05), ruler = clampN(H * 0.045, 20, 34), lane = clampN(H * 0.095, 34, 76), lanes = short ? 1 : 2, h = ruler + lanes * (lane + 8) + 10, x0 = W * 0.045, span = W - 2 * x0, D = fx ? fx.dur : Math.max(1, toks[toks.length - 1].next);
    const bed = deco('div', 'tl'), name = lineFont(cur);
    box.append(cur, bed); bed.dir = 'ltr';
    write(cur, toks, short); markBacking('timeline');
    const top = g.top, free = H - foot - h - top - Math.max(14, H * 0.03);
    fillFit(cur, g.bw, free, Math.min(H * 0.12, W * 0.076) * size, 15);
    cur.style.top = px(top + free / 2);
    bed.style.cssText = `bottom:${px(foot)};height:${px(h)};--rule:${px(ruler)};--lane:${px(lane)}`;
    const X = (ms) => x0 + clampN(ms / D, 0, 1) * span, sec = D / 1000, step = [1, 2, 5, 10, 30].find((s) => sec / s <= Math.max(4, W / 170)) || 60;
    if (text) for (let s = Math.ceil(w.start / 1000 / step) * step; s * 1000 < w.start + D - 200; s += step) { const m = label('tl-m', mins(s * 1000)); m.style.left = px(X(s * 1000 - w.start)); bed.append(m); }
    const f = clampN(lane * 0.4, 13, 28), clip = (t, cls, l, wide) => { const c = el('i', 'tl-c ' + cls), on = el('i', 'tl-on'); c.style.cssText = `left:${px(l)};width:${px(wide)}`; c.append(on); bed.append(c); t.clips.push(on); return [c, on]; };
    bed.style.fontSize = px(f);
    const pen = document.createElement('canvas').getContext('2d'); pen.font = `650 ${f}px ${name.family}`;
    if (text) toks.forEach((t) => {
      const l = X(t.at), wide = Math.max(5, X(t.next) - l - 3); t.clips = [];
      const fits = pen.measureText(t.text).width + f * 0.9 <= wide;
      for (const e of clip(t, 'word', l, wide)) if (fits) e.dataset.t = t.text;
      if (t.pic && lanes > 1) for (const e of clip(t, 'pic', l, Math.max(wide, lane * 0.9))) e.prepend(icon(t.pic.id, 'tl-i'));   // first, so the filled clip covers the grey one
    });
    const head = el('i', 'tl-p'); head.style.left = px(x0); bed.append(head);
    if (!text) { head.style.opacity = 0; return; }
    if (!fx) { head.style.transform = `translateX(${px(span)})`; return; }
    light(toks, fx);
    toks.forEach((t) => t.clips.forEach((e) => show(e, t.at, fx)));
    track(head, [{ at: 0, transform: 'translateX(0px)' }, { at: D, transform: `translateX(${px(span)})` }], fx.start);
  }

  /* ---------- Poll ---------- */
  function buildPoll(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'poll'), g = room(tall ? 0.92 : 0.84, 0.94), w = place(view), W = Math.min(g.bw, g.H * 1.7);
    const cap = Math.min(g.H * 0.104, g.W * (tall ? 0.086 : 0.062)) * size, s = clampN(cap * 0.52, 15, 34), head = label('pl-q', text ? `${songName()}, line ${w.n} of ${w.of}` : songName());
    box.style.cssText = `width:${px(W)};top:${px(g.mid)};font-size:${px(s)}`;
    head.style.fontSize = px(clampN(s * 0.72, 13, 24));
    const other = (l, on) => { const o = el('div', 'pl-o' + (on ? ' full' : '')), t = lineOf(l.text, on ? '' : 'far'); o.append(deco('i', 'pl-f'), t, label('pl-n', on ? '100%' : '0%')); return o; };
    const now = el('div', 'pl-o now'), fill = deco('i', 'pl-f'), pct = deco('span', 'pl-n s9-turns');
    now.append(fill, cur, pct);
    const up = short ? [] : w.before.slice(0, 1).map((l) => other(l, true)), down = w.after.slice(0, tall ? 2 : 1).map((l) => other(l));
    box.append(head, ...up, now, ...down);
    write(cur, toks); markBacking('poll');
    const all = toks.reduce((n, t) => n + t.n, 0); let n = 0;
    const share = toks.map((t) => Math.round(((n += t.n) / all) * 100));
    const list = turns(tell(pct, text ? [[0, '0%'], ...toks.map((t, i) => [t.at, share[i] + '%'])] : [[0, '']]), fx);
    const rest = box.offsetHeight - now.offsetHeight, pad = now.offsetHeight - cur.offsetHeight;
    fillFit(cur, cur.clientWidth, Math.max(50, g.bh - rest - pad), cap, 15);
    const way = rtl ? 1 : -1, X = (p) => `translateX(${(way * (100 - p)).toFixed(1)}%)`;
    if (!text) { fill.style.transform = X(0); return; }
    const was = fx && follows('poll', view); keep('poll', view, {});
    if (!fx) return;
    light(toks, fx);
    const f = [{ at: 0, transform: X(0) }];
    toks.forEach((t, i) => f.push({ at: Math.max(1, t.at), transform: X(i ? share[i - 1] : 0), easing: EASY }, { at: t.at + clamped(t, 340), transform: X(share[i]) }));
    track(fill, f, fx.start);
    if (was && up.length) timeline.add(box, [{ transform: `translateY(${px(up[0].offsetHeight)})` }, { transform: 'none' }], { duration: Math.min(320, fx.dur), easing: EASY }, fx.start);
  }

  /* ---------- Picker ---------- */
  function buildPicker(view) {
    const { cur, toks, text, rtl, fx, box, tall, size } = surface(view, 'picker'), g = room(1, 1), { W, H } = g, w = place(view);
    const wide = Math.min(W * (tall ? 0.94 : 0.9), H * 1.8), col = clampN(Math.min(H * 0.2, W * 0.17), 58, 210), cap = Math.min(H * 0.112, W * (tall ? 0.082 : 0.062)) * size, s = clampN(cap * 0.56, 16, 40);
    const band = deco('i', 'pk9-b'), wheel = deco('span', 'pk9-w');
    write(cur, toks, false); box.append(band, wheel, cur); markBacking('picker');
    fillFit(cur, wide - col - W * 0.05, H * 0.42, cap, 15);
    cur.style.width = px(wide - col - W * 0.05);
    const h = Math.max(cur.offsetHeight + H * 0.06, H * 0.2), left = (W - wide) / 2;
    band.style.cssText = `left:${px(left)};width:${px(wide)};top:${px(g.mid - h / 2)};height:${px(h)}`;
    cur.style.top = px(g.mid); cur.style[rtl ? 'right' : 'left'] = px(left + col);
    // The lines on the wheel: one and two steps away from the band, tilted back.
    const step = [h / 2 + s * 1.25, h / 2 + s * 2.75], T = (y, a, k = 1) => `translateY(${px(y)}) perspective(1400px) rotateX(${a}deg) scale(${k})`, slot = (k) => (k === 0 ? T(0, 0) : T(Math.sign(k) * step[Math.abs(k) - 1], -Math.sign(k) * (Math.abs(k) === 1 ? 32 : 54)));
    const spots = [];
    for (const [list, dir] of [[w.before, -1], [w.after, 1]]) list.slice(0, 2).forEach((l, i) => {
      if (g.mid + step[i] + s * 0.7 > H - 14 || g.mid - step[i] - s * 0.7 < g.top) return;
      const e = lineOf(l.text, i ? 'far' : ''); e.style.cssText = `font-size:${px(s)};top:${px(g.mid)};${rtl ? 'right' : 'left'}:${px(left + col)};width:${px(wide - col - W * 0.03)}`;
      box.append(e); e.style.transform = slot(dir * (i + 1)); spots.push([e, dir * (i + 1)]);
    });
    // The wheel of pictures: the one being sung in the band, the last one above it, the next one below.
    const pics = faces(wheel, note(), toks), p = Math.min(col * 0.62, h * 0.7), gap = p * 1.12;
    wheel.style.cssText = `top:${px(g.mid - h / 2)};height:${px(h)};width:${px(col)};${rtl ? 'right' : 'left'}:${px(left)};--p:${px(p)}`;
    const P = (k) => { const c = clampN(k, -2, 2); return { opacity: c === 0 ? 1 : Math.abs(c) === 1 ? 0.34 : 0, transform: `translateY(${px(c * gap)}) perspective(700px) rotateX(${-c * 42}deg) scale(${c ? 0.72 : 1})` }; };
    pics.forEach((q, i) => Object.assign(q.e.style, P(fx ? i : i - pics.length + 1)));
    if (!text) return;
    const was = fx && follows('picker', view); keep('picker', view, {});
    if (!fx) return;
    light(toks, fx);
    if (pics.length > 1) pics.forEach((q, i) => {
      const f = [{ at: 0, ...P(i) }];
      pics.slice(1).forEach((r, k) => { const next = pics[k + 2]?.at ?? fx.dur, ms = Math.max(1, Math.min(300, next - r.at - 1)); f.push({ at: Math.max(1, r.at), ...P(i - k), easing: EASY }, { at: r.at + ms, ...P(i - k - 1) }); });
      track(q.e, f, fx.start);
    });
    if (!was) return;
    const roll = { duration: Math.min(340, fx.dur), easing: EASY };
    spots.forEach(([e, k]) => timeline.add(e, [{ transform: Math.abs(k + 1) > 2 ? T(step[1] + s * 1.5, -72) : slot(k + 1) }, { transform: slot(k) }], roll, fx.start));
    timeline.add(cur, [{ opacity: 0.4, transform: `translateY(${px(h * 0.62)}) perspective(1400px) rotateX(-32deg) scale(0.72)` }, { opacity: 1, transform: 'none' }], roll, fx.start);
  }

  /* ---------- Phone call ---------- */
  const PHONE = {
    mute: ['M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3z', 'M6 12a6 6 0 0 0 12 0', 'M12 18v3'],
    end: ['M12 9C8 9 4.500 10.300 2.500 12.300c-.6.6-.6 1.500 0 2.100l1.800 1.800c.5.5 1.300.6 1.900.2l2.300-1.500c.4-.3.7-.8.7-1.300v-1.500a10 10 0 0 1 5.600 0v1.500c0 .5.3 1 .7 1.300l2.300 1.500c.6.4 1.400.3 1.900-.2l1.800-1.800c.6-.6.6-1.500 0-2.100C19.500 10.300 16 9 12 9z'],
    sound: ['M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z', 'M15.500 9a4.200 4.200 0 0 1 0 6', 'M18 6.500a8 8 0 0 1 0 11'],
  };
  function buildPhoneCall(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'phonecall'), g = room(short ? 0.62 : 0.86, 1), { W, H } = g, w = place(view), D = short ? H * 0.42 : Math.min(H * 0.25, W * 0.4);
    const face = deco('span', 'pc-a'), waves = [el('i', 'pc-r'), el('i', 'pc-r')], first = label('pc-l', [...(artist() || '♪')][0].toUpperCase()), status = deco('div', 'pc-s'), time = el('span', 's9-turns'), body = el('div', 'pc-b');
    if (short) box.classList.add('side');
    const pics = faces(face, first, toks); face.prepend(...waves);
    face.style.cssText = `--d:${px(D)}`;
    if (artist()) status.append(label('', artist() + ' · ')); status.append(time);
    write(cur, toks, false); body.append(cur, status); box.append(face, body); markBacking('phonecall');
    let row = null;
    if (!short) { const z = clampN(H * 0.1, 48, 84); row = deco('div', 'pc-k'); for (const [k, d] of Object.entries(PHONE)) { const b = el('i', k); b.append(drawing('0 0 24 24', ...d)); row.append(b); } row.style.cssText = `--z:${px(z)}`; box.append(row); }
    const cap = Math.min(H * 0.102, W * (tall ? 0.09 : 0.066)) * size;
    status.style.fontSize = px(clampN(cap * 0.42, 15, 32));
    box.style.cssText += `;top:${px(g.top)};bottom:${px(H - g.bottom)}`;
    fillFit(cur, short ? Math.min(g.bw, W * 0.9 - D * 1.25) : g.bw, short ? H * 0.5 : g.bottom - g.top - D * 1.42 - (row ? row.offsetHeight + H * 0.03 : 0) - status.offsetHeight - H * 0.05, cap, 15);
    const from = text ? w.start : 0, secs = fx ? Math.min(60, Math.floor((from + fx.dur) / 1000) - Math.floor(from / 1000)) : 0;
    turns(tell(time, [[0, mins(from)], ...Array.from({ length: secs }, (_, i) => [(Math.floor(from / 1000) + i + 1) * 1000 - from, mins((Math.floor(from / 1000) + i + 1) * 1000)])]), fx);
    turns(pics, fx, true);
    if (!text || !fx) { waves.forEach((e) => { e.style.opacity = 0; }); return; }
    light(toks, fx);
    const beats = pics.map((q) => q.at).filter((t, i, a) => !i || t - a[i - 1] > 500);   // it rings when the line starts and at each new picture
    waves.forEach((e, k) => {
      const f = [];
      beats.forEach((t, i) => { const a = Math.min(t + k * 170, fx.dur - 2), z = Math.min(fx.dur, (beats[i + 1] ?? Infinity) - 40 + k * 170, a + 760); f.push({ at: a, opacity: 0.55, transform: 'scale(1)', easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' }, { at: Math.max(a + 1, z), opacity: 0, transform: 'scale(1.52)', easing: 'step-end' }); });
      track(e, f, fx.start);
    });
  }

  /* ---------- Boarding pass ---------- */
  const BARS = (seed) => Array.from({ length: 34 }, (_, i) => 1 + Math.floor(hash(seed, i) * 3.4));
  function buildBoardingPass(view) {
    const { cur, toks, text, rtl, fx, box, tall, size } = surface(view, 'boardingpass'), g = room(1, 1), { W, H } = g, w = place(view), wide = tall ? Math.min(W * 0.9, H * 0.62) : Math.min(W * 0.92, H * 1.62), u = clampN(tall ? wide / 21 : wide / 44, 12, 28);
    const main = el('div', 'bp-m'), stub = deco('div', 'bp-s'), fields = deco('div', 'bp-f'), pic = el('span', 'bp-i'), bars = BARS(seedOf(text || songName())), code = el('span', 'bp-c'), read = el('span', 'bp-c on'), win = el('i', 'bp-w');
    if (tall) box.classList.add('tall');
    const top = deco('div', 'bp-h', label('', songName()), label('', artist()));
    for (const [k, v] of [['Line', text ? `${w.n} of ${w.of}` : `0 of ${w.of}`], ['Starts', mins(w.start)], ['Next', w.after[0] ? mins(w.after[0].t) : 'Last']]) { const f = el('span'); f.append(label('k', k), label('v', view.synced || k === 'Line' ? v : '-')); fields.append(f); }
    for (const e of [code, read]) bars.forEach((b, i) => { const s = el('i'); s.style.cssText = `flex:${b} 1 0;margin-inline-end:${1 + Math.floor(hash(b, i) * 2)}px`; e.append(s); });
    win.append(read); code.append(win); code.dir = 'ltr';
    const pics = faces(pic, icon('airplane-tilt', 's9-p'), toks);
    main.append(top, cur, fields); stub.append(el('i', 'bp-h'), pic, code); box.append(main, stub);
    write(cur, toks, false); markBacking('boardingpass');
    box.style.cssText = `width:${px(wide)};font-size:${px(u)};top:${px(g.mid)}`;
    const most = g.bottom - g.top, cap = Math.min(wide * (tall ? 0.105 : 0.072), most * 0.16) * size;
    fillFit(cur, cur.clientWidth, Math.max(50, Math.min(most * (tall ? 0.36 : 0.44), most - (box.offsetHeight - cur.offsetHeight))), cap, 15);
    turns(pics, fx, true);
    if (!text) { win.style.opacity = 0; return; }
    if (!fx) return;
    light(toks, fx);
    const B = win.offsetWidth, steps = (k) => { const f = [{ at: 0, transform: `translateX(${px(k * B)})` }]; toks.forEach((t, i) => { const a = i / toks.length, b = (i + 1) / toks.length; f.push({ at: Math.max(1, t.at), transform: `translateX(${px(k * B * (1 - a))})` }, { at: t.at + clamped(t, 420), transform: `translateX(${px(k * B * (1 - b))})` }); }); return f; };
    track(win, steps(-1), fx.start); track(read, steps(1), fx.start);
    const end = toks[toks.length - 1], ms = clamped(end, 260), way = rtl ? -1 : 1;   // torn off at the last word
    timeline.add(stub, [{ transform: 'none' }, { transform: tall ? `translateY(0.5em) rotate(${way * 1.4}deg)` : `translateX(${way * 0.55}em) rotate(${way * 2.2}deg)` }], { delay: end.at, duration: ms, easing: EASY }, fx.start);
  }

  /* ---------- Swatches ---------- */
  function buildSwatches(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'swatches'), g = room(tall ? 0.9 : 0.92, tall ? 0.94 : 0.86), w = place(view), seed = seedOf(text);
    const cards = split(toks, { target: tall ? 9 : 10, max: tall ? 15 : 16, most: 3, runs: tall ? 6 : g.W / g.H > 1.45 ? 5 : 4 }), cols = tall ? Math.min(2, cards.length) : cards.length, rows = Math.ceil(cards.length / cols), gap = Math.max(8, g.W * 0.016);
    box.append(cur);
    const wide = Math.min((g.bw - gap * (cols - 1)) / cols, g.H * (tall ? 0.34 : 0.42)), high = Math.min((g.bh - gap * (rows - 1)) / rows, wide * (tall ? 1.24 : 1.62));
    cur.style.cssText = `grid-template-columns:repeat(${cols}, ${px(wide)});grid-auto-rows:${px(high)};gap:${px(gap)};top:${px(g.mid)}`;
    cards.forEach((p, i) => {
      const c = el('span', 'sw9-c'), paint = deco('i', 'sw9-p'), pour = el('i', 'sw9-on'), words = el('span', 'sw9-t'), k = (seed + i * 3) % 10;
      c.style.setProperty('--s', `var(--s${k})`); c.style.setProperty('--on', `var(--i${k})`);
      if (cards.length % cols && i === cards.length - 1) c.style.gridColumn = '1 / -1';
      paint.append(pour); p.pour = pour; p.pics = p.filter((t) => t.pic).map((t) => ({ e: icon(t.pic.id, 's9-p'), at: t.at })); pour.append(...p.pics.map((q) => q.e));
      if (i) cur.append(' ');
      write(words, p, false); c.append(paint, words, label('sw9-n', text ? `${String(w.n).padStart(2, '0')}-${i + 1}` : '00-0')); cur.append(c); p.words = words;
    });
    markBacking('swatches'); whole(cur, toks);
    largest((s) => { cur.style.fontSize = px(s); }, () => cards.every((p) => within(p.words, p) && p.words.offsetHeight <= high * (short ? 0.62 : 0.52)), Math.min(high * 0.2, wide * 0.235, g.H * 0.09) * Math.min(1.2, size), 13);
    const foot = Math.max(...cards.map((p) => p.words.offsetHeight)); cards.forEach((p) => { p.words.style.height = px(foot); });   // all painted as high
    if (!text) { cards[0].pour.style.opacity = 0; return; }
    if (!fx) { cards.forEach((p) => turns(p.pics, null)); return; }
    light(toks, fx);
    cards.forEach((p, i) => {
      const at = p[0].at, end = cards[i + 1] ? cards[i + 1][0].at : fx.dur, ms = Math.max(1, Math.min(420, end - at));
      timeline.add(p.pour, [{ transform: 'translateY(101%)' }, { transform: 'none' }], { delay: at, duration: ms, easing: EASY }, fx.start);
      if (p.pics.length > 1) turns(p.pics, fx, true); else if (p.pics.length) pop(p.pics[0].e, Math.min(p.pics[0].at + 60, fx.dur - 2), fx.dur, fx, 0.4);
    });
  }

  /* ---------- Dictionary ---------- */
  function buildDictionary(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'dictionary'), g = room(tall ? 0.86 : 0.8, 0.92), plain = (t) => inner(t.text).toLowerCase();
    box.append(cur); write(cur, toks, false); markBacking('dictionary');
    // The words looked up: the ones with a picture, or the line's longest.
    let heads = toks.filter((t) => t.pic);
    if (!heads.length) heads = [longest(toks)];
    const sung = (t) => { let n = 0; for (const l of view.lines) for (const q of (l.text || '').split(/\s+/)) if (inner(q).toLowerCase() === plain(t)) n++; return n < 2 ? 'sung once in this song' : n === 2 ? 'sung twice in this song' : `sung ${n} times in this song`; };
    const top = deco('div', 'dc-h s9-turns'), sub = deco('div', 'dc-m s9-turns');
    const entry = heads.map((t) => { const e = el('span', 'dc-e'), h = label('dc-w', text ? inner(t.text) : '♪'); e.append(h); if (t.pic) { t.ico2 = icon(t.pic.id, 'dc-i'); e.append(t.ico2); } top.append(e); return { e, h, at: t.at }; });
    const about = tell(sub, text ? heads.map((t) => [t.at, `word ${toks.indexOf(t) + 1} of ${toks.length}, ${sung(t)}`]) : [[0, songName()]]);
    box.prepend(top, sub);
    heads.forEach((t) => { if (text) t.el.classList.add('dc-k'); });
    const cap = Math.min(g.H * 0.086, g.W * (tall ? 0.08 : 0.052)) * size, big = cap * (short ? 1.7 : 2.3);
    box.style.cssText = `width:${px(g.bw)};top:${px(g.mid)}`;
    top.style.fontSize = px(big); sub.style.fontSize = px(clampN(cap * 0.52, 14, 34));
    entry.forEach(({ e }) => { for (let k = 1, i = 0; i < 4 && e.scrollWidth > g.bw; i++) { k *= g.bw / e.scrollWidth - 0.005; e.style.fontSize = k.toFixed(3) + 'em'; } });   // more than once: these letters are wider when small
    fillFit(cur, cur.clientWidth, Math.max(50, g.bh - top.offsetHeight - sub.offsetHeight - g.H * 0.05), cap, 15);
    if (!text) return;
    if (!fx) { turns(entry, null); turns(about, null); return; }
    entry[0].at = about[0].at = 0;
    turns(entry, fx, false); turns(about, fx);
    entry.forEach((q, i) => {
      const at = heads[i].at;
      if (i) timeline.add(q.e, [{ transform: 'translateY(0.16em)' }, { transform: 'none' }], { delay: at, duration: Math.max(1, Math.min(240, fx.dur - at)), easing: EASY }, fx.start);
      else { turn(q.h, 'var(--unlit)', 'var(--cur)', at, fx.start); if (heads[0].ico2) turn(heads[0].ico2, 'var(--unlit)', 'var(--k0)', at, fx.start); }
      if (heads[i].ico2) pop(heads[i].ico2, at, fx.dur, fx, i ? 0.4 : 0.8);
    });
    toks.forEach((t) => turn(t.el, 'var(--unlit)', heads.includes(t) ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
  }

  /* ---------- Glide ---------- */
  const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  function buildGlide(view) {
    const { cur, toks, text, fx, box, tall, size } = surface(view, 'glide'), g = room(0.88, 1), { W, H } = g, kb = deco('div', 'gl-k'), pad = W * 0.014, k = (W - pad * 2) / 10, foot = Math.max(10, H * 0.02);
    const row = clampN(Math.min(H * 0.135, k * (tall ? 1.42 : 0.86)), 34, 130), h = row * 3 + pad * 2, spots = new Map();
    box.append(cur, kb); kb.dir = 'ltr';
    kb.style.cssText = `height:${px(h + foot)};--k:${px(k)};--r:${px(row)}`;
    KEYS.forEach((r, y) => [...r].forEach((c, x) => { const l = pad + (x + (10 - r.length) / 2) * k, t = pad + y * row, e = el('i', 'gl-c'); e.dataset.t = c; e.style.cssText = `left:${px(l)};top:${px(t)}`; spots.set(c, [l + k / 2, t + row / 2]); kb.append(e); }));
    write(cur, toks); markBacking('glide');
    const free = H - h - foot - g.top - H * 0.04;
    fillFit(cur, g.bw, free, Math.min(H * 0.112, W * (tall ? 0.088 : 0.07)) * size, 15);
    cur.style.top = px(g.top + free / 2);
    toks.forEach((t) => { t.bar = deco('i', 'gl-u'); if (text) t.el.append(t.bar); });
    if (!text) return;
    const thick = Math.min(k, row) * 0.2, dot = el('i', 'gl-d'), moves = [];
    kb.style.setProperty('--t', px(thick));
    const path = (t) => [...inner(t.text).normalize('NFD').toLowerCase()].filter((c, i, a) => spots.has(c) && c !== a[i - 1]).map((c) => spots.get(c));
    const list = toks.map((t) => ({ t, pts: JOINED.test(t.text) ? [] : path(t) })).filter((q) => q.pts.length), last = list[list.length - 1];
    toks.forEach((t, i) => {
      if (!fx) { if (i + 1 < toks.length) t.bar.style.opacity = 0; return; }
      turns([{ e: null, at: 0 }, { e: t.bar, at: t.at }, ...(toks[i + 1] ? [{ e: null, at: t.next }] : [])], fx);
    });
    if (fx) light(toks, fx);
    for (const q of fx ? list : list.slice(-1)) {
      const { t, pts } = q, way = el('i', 'gl-w'), legs = pts.slice(1).map((b, i) => { const a = pts[i], dx = b[0] - a[0], dy = b[1] - a[1]; return { a, b, len: Math.hypot(dx, dy), deg: (Math.atan2(dy, dx) * 180) / Math.PI }; }), all = legs.reduce((s, l) => s + l.len, 0);
      const ms = clampN(Math.min((t.next - t.at) * 0.94, 150 * pts.length), 60, 1000);
      let gone = 0; q.pts0 = [{ at: t.at, p: pts[0] }];
      const TAIL = 7;   // a long word's way: only the end of it stays
      legs.forEach((l, i) => {
        const s = el('i'), T = (z) => `rotate(${l.deg.toFixed(1)}deg) scaleX(${z})`, a = t.at + (ms * gone) / all, b = t.at + (ms * (gone += l.len)) / all;
        s.style.cssText = `left:${px(l.a[0] - thick / 2)};top:${px(l.a[1] - thick / 2)};width:${px(l.len + thick)};transform-origin:${px(thick / 2)} 50%;transform:${T(1)}`;
        way.append(s); q.pts0.push({ at: b, p: l.b });
        if (fx) track(s, [{ at: a, transform: T(0) }, { at: b, transform: T(1) }], fx.start);
        if (i + TAIL < legs.length) { if (fx) { const off = t.at + (ms * (gone + legs.slice(i + 1, i + TAIL).reduce((z, q2) => z + q2.len, 0))) / all; timeline.add(s, [{ opacity: 1 }, { opacity: 0 }], { delay: off, duration: Math.max(1, Math.min(120, t.at + ms - off)), fill: 'forwards' }, fx.start); } else s.style.opacity = 0; }
      });
      kb.append(way);
      if (fx && q !== last) { const out = list[list.indexOf(q) + 1].t.at; timeline.add(way, [{ opacity: 1 }, { opacity: 0 }], { delay: out, duration: 90, fill: 'forwards' }, fx.start); }
      moves.push(...q.pts0);
    }
    if (!moves.length) return;
    kb.append(dot);
    const at = (p) => `translate(${px(p[0])}, ${px(p[1])})`;
    if (!fx) { dot.style.transform = at(moves[moves.length - 1].p); return; }
    track(dot, moves.map((m) => ({ at: m.at, transform: at(m.p) })), fx.start);
    show(dot, Math.max(0, moves[0].at - 1), fx);
  }

  /* ---------- Widgets ---------- */
  function buildWidgets(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'widgets'), g = room(1, 1), { W, H } = g, w = place(view);
    const gap = clampN(Math.min(W, H) * 0.024, 9, 26), wide = Math.min(W * (tall ? 0.92 : 0.88), H * 1.7), high = tall ? Math.min(g.bottom - g.top, W * 1.55) : g.bottom - g.top;
    box.classList.add(tall ? 'tall' : short ? 'low' : 'wide');
    box.style.cssText = `width:${px(wide)};height:${px(high)};top:${px(g.mid)};gap:${px(gap)};--rad:${px(gap * 1.5)}`;
    const tile = (c, ...kids) => { const e = el('div', 'wg ' + c); e.append(...kids); box.append(e); return e; };
    const main = tile('a', cur), pic = tile('b'), dial = ring('wg-r'), next = w.after[0];
    hide(pic); const pics = faces(pic, note(), toks);
    tile('c', dial);
    const day = label('wg-l', new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', ''));
    const clock = tile('d', day, ...nowIn('wg-n'));
    const more = short ? null : tile('e', label('wg-l', next ? 'Next' : 'Song'), next ? lineOf(next.text) : label('wg-x', songName()));
    write(cur, toks, false); markBacking('widgets');
    const s = getComputedStyle(main), mw = main.clientWidth - parseFloat(s.paddingLeft) * 2, mh = main.clientHeight - parseFloat(s.paddingTop) * 2;
    fillFit(cur, mw, mh, Math.min(H * 0.12, W * (tall ? 0.098 : 0.068)) * size, 15);
    const small = clampN(cur.offsetHeight ? parseFloat(cur.style.fontSize) * 0.42 : 18, 14, 30);
    box.style.fontSize = px(small);
    const n = clock.querySelector('.wg-n'); if (n) largest((z) => { n.style.fontSize = px(z); }, () => n.scrollWidth <= clock.clientWidth - small * 1.6 && clock.scrollHeight <= clock.clientHeight + 1, clock.clientHeight * 0.56, 16);
    if (more) { const l = more.lastElementChild; largest((z) => { l.style.fontSize = px(z); }, () => more.scrollHeight <= more.clientHeight + 1 && inside(l), clampN(small * 1.35, 16, 36), 11); }
    turns(pics, fx, true);
    if (!text) { dial.classList.add('none'); return; }
    if (!fx) return;
    light(toks, fx); dial.play(fx);
  }

  /* ---------- Countdown ---------- */
  function buildCountdown(view) {
    const { cur, toks, text, fx, box, tall, size } = surface(view, 'countdown'), g = room(1, 1), { W, H } = g, D = Math.min(g.bottom - g.top, W * 0.92, H * 0.88), dial = ring('cd-r', true), pic = deco('span', 'cd-i'), left = deco('span', 'cd-s s9-turns');
    box.style.cssText = `--d:${px(D)};top:${px(g.mid)}`;
    const pics = faces(pic, note(), toks);
    write(cur, toks, false); box.append(dial, pic, cur, left); markBacking('countdown');
    const cap = Math.min(D * 0.108, W * (tall ? 0.082 : 0.06)) * size;
    pic.style.fontSize = px(D * 0.13); left.style.fontSize = px(clampN(D * 0.052, 14, 34));
    fillFit(cur, D * 0.74, D * 0.43, cap, 14);
    const secs = fx ? Math.min(60, Math.ceil(fx.dur / 1000)) : 0, say = (s) => '0:' + String(s).padStart(2, '0');
    const list = fx ? Array.from({ length: secs + 1 }, (_, i) => [i ? Math.max(1, fx.dur - (secs - i) * 1000) : 0, say(secs - i)]) : [[0, text ? mins(place(view).start) : '0:00']];
    turns(tell(left, list.filter(([at], i) => !i || at < fx.dur)), fx);
    turns(pics, fx, true);
    if (!text) { dial.classList.add('none'); return; }
    if (!fx) return;
    light(toks, fx); dial.play(fx);
  }

  /* ---------- Storyboard ---------- */
  const VIEW = ['M8 80 34 41l16 23 12-16 31 32z', 'M70 18a10 10 0 1 1 0 20 10 10 0 1 1 0-20z'];
  function buildStoryboard(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'storyboard'), g = room(tall ? 0.9 : 0.92, tall ? 0.94 : 0.9), most = tall ? (g.H > 700 ? 4 : 3) : 4;
    const frames = split(toks, { target: tall ? 14 : 13, max: tall ? 24 : 22, most: 5, runs: most }), n = frames.length, gap = Math.max(10, g.W * (tall ? 0.04 : 0.022));
    box.append(cur); cur.classList.toggle('rows', tall);
    let w, h;
    if (tall) { h = Math.min((g.bh - gap * (n - 1)) / n, g.bw * 0.36); w = Math.min(g.bw * 0.46, h * 1.5); } else { w = Math.min((g.bw - gap * (n - 1)) / n, g.H * 0.62); h = Math.min(w * 0.82, g.H * (short ? 0.42 : 0.46)); }
    cur.style.cssText = `--w:${px(w)};--h:${px(h)};gap:${px(gap)};top:${px(g.mid)}`;
    frames.forEach((p, i) => {
      const c = el('span', 'sb-c'), f = deco('i', 'sb-f'), words = el('span', 'sb-t'), t = p.find((q) => q.pic);
      p.was = el('i', 'sb-was'); p.now = el('i', 'sb-now');
      p.art = t ? icon(t.pic.id, 'sb-i') : text ? deco('span', 'sb-i', drawing('0 0 100 100', ...VIEW)) : icon('music-notes', 'sb-i');
      p.no = label('sb-n', i + 1); f.append(p.was, p.now, p.art, p.no);
      if (i) cur.append(' ');
      write(words, p, false); c.append(f, words); cur.append(c); p.words = words;
    });
    markBacking('storyboard'); whole(cur, toks);
    const room4 = tall ? g.bw - w - gap * 0.7 : w; cur.style.setProperty('--c', px(room4));
    largest((s) => { cur.style.fontSize = px(s); }, () => frames.every((p) => inside(p.words) && p.words.offsetHeight <= (tall ? h : g.bh - h - gap)), Math.min(g.H * 0.082, g.W * (tall ? 0.078 : 0.048)) * size, 14);
    if (!text) { frames[0].now.style.opacity = frames[0].was.style.opacity = 0; frames[0].art.style.color = 'var(--unlit)'; return; }
    const end = frames[n - 1];
    if (!fx) { frames.forEach((p) => { if (p !== end) { p.now.style.opacity = 0; p.art.style.color = 'var(--k0)'; } else p.no.style.color = 'var(--k-ink)'; }); return; }
    light(toks, fx);
    frames.forEach((p, i) => {
      const at = p[0].at, next = frames[i + 1]?.[0].at;
      show(p.was, at, fx); turns([{ e: null, at: 0 }, { e: p.now, at }, ...(next ? [{ e: null, at: next }] : [])], fx);
      turn(p.art, 'var(--unlit)', 'var(--k-ink)', at, fx.start); if (next) turn(p.art, 'var(--k-ink)', 'var(--k0)', next, fx.start, true);
      turn(p.no, 'var(--ctx)', 'var(--k-ink)', at, fx.start); if (next) turn(p.no, 'var(--k-ink)', 'var(--ctx)', next, fx.start, true);
      pop(p.art, at, next ?? fx.dur, fx, 0.8);
    });
  }

  Object.assign(LAYOUTS, { checklist: buildChecklist, timeline: buildTimeline, poll: buildPoll, picker: buildPicker, phonecall: buildPhoneCall, boardingpass: buildBoardingPass, swatches: buildSwatches, dictionary: buildDictionary, glide: buildGlide, widgets: buildWidgets, countdown: buildCountdown, storyboard: buildStoryboard });
  window.spKit.ninth = { px, EASY, inner, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns, tell, faces, note, largest, inside, within, whole, ring, lineOf, TICK, VIEW, KEYS, BARS, PHONE };
  invalidate();   // in case a line was drawn before this file arrived
})();

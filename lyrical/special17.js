/* Lyrical: five Special styles in the manner of Sleeve (2 Jan 2027, Miguel: "Five more styles like sleeve as well"; Artboard took
   the place of Letter board and then Long exposure on the same day).

   In each, the song's own cover comes first, on a dark, quiet ground, and the words have a place of their own beside it.

   - Backlight: the cover on a dark wall with a light behind it, in the colours of its own edges, that swells with the words.
   - Gatefold: a record's sleeve, opened: the cover on the left and the words printed on the page beside it, liner notes below.
   - Tracklist: an album page. Every line is a track, and the one being sung is the row that plays.
   - Waveform: the whole song as a waveform, made from where its words are, filling up under the cover and the words.
   - Artboard: the cover open in a design program, its colours picked from it, and the line in a text box beside it.

   Spotify's rules for a cover (coverImage() in lyrical.js) hold in all five: it is shown whole, square and still, with small
   round corners, and nothing ever passes over it. Backlight and Waveform move their words as Sleeve does (phraseFlow in
   special.js). As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour
   are animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special11.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special17.css; lyric cards at the end. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, room, turn, icon, moving, wordsOf, phraseFlow, pictureFor, keyWord, faint } = window.spKit;
  const { seedOf, follows, keep } = window.spKit.fifth;
  const { px, drawing, deco, label, mins, place, songName, surface, write, pop, largest, within, whole, lineOf } = window.spKit.ninth;
  const { arrive } = window.spKit.eleventh;
  const { film, FRAME } = window.spKit.seventh;
  const { dice } = window.spKit.fifteenth;
  const artists = () => (player.item?.artists || []).map((a) => a.name).join(', ');
  const at = (e, l, t, w, h) => { e.style.cssText = `left:${px(l)};top:${px(t)};width:${px(w)};height:${px(h)}`; return e; };
  const songSeed = () => seedOf(songName() + artists()) % 9973;

  /* The cover at this size: the one <img> that is kept from line to line. A song without one gets a plain square with a note. */
  function sleeve(l, t, side) {
    const e = at(deco('div', 's17-c'), l, t, side, side);
    e.style.setProperty('--side', px(side));
    if (coverReady()) e.append(coverImage(coverOf(player.item))); else { e.classList.add('none'); e.append(icon('music-notes', 's17-n')); }
    return e;
  }
  const credit = (cls) => deco('div', 's17-t ' + cls, label('s17-a', player.item?.name || songName()), label('s17-b', artists()));   // the full name, as Spotify asks beside a cover

  /* Words beside a cover, moved as Sleeve moves them; the whole line, still, whenever nothing may move. box: its place. */
  function words(view, name, b, base, align) {
    const line = view.idx >= 0 ? view.lines[view.idx].text : '', put = (e) => at(e, b.l, b.t, b.w, b.h);
    if (moving(view)) {
      const box = put(el('div', 'line current sp-box ' + align + (line ? '' : ' idle') + (MARKS.test(line) ? ' marks' : '')));
      box.setAttribute('aria-hidden', 'true');   // the whole line is beside it for screen readers
      stage.append(box, el('span', 'sr', line || '♪'));
      phraseFlow(view, box, { top: 0, bottom: b.h, mid: b.h / 2, base }, { mix: true, dim: faint(), rest: 1 });
      return;
    }
    const host = put(el('div', 's17-w ' + align)), w = place(view), q = Math.max(14, base * 0.42), cur = currentEl(view), near = b.h > base * 2.6;
    host.style.setProperty('--q', px(q)); stage.append(host); host.append(cur);
    if (near && w.before[0]) host.prepend(lineOf(w.before[0].text)); if (near && w.after[0]) host.append(lineOf(w.after[0].text));
    fillFit(cur, b.w, Math.max(40, b.h - (near ? q * 5 : 0)), base * (line ? 1 : 0.62), 15); markBacking(name);
  }
  /* Words light up as they are sung, and each picture with its word. */
  const sing = (toks, fx) => toks.forEach((q) => { turn(q.el, 'var(--unlit)', 'var(--cur)', q.at, fx.start); if (q.ico) { turn(q.ico, 'var(--unlit)', 'var(--k0)', q.at, fx.start); pop(q.ico, q.at, q.next, fx, 0.88); } });
  const begin = (view, name) => { resetStage(name); const W = screenW(), H = screenH(); return { W, H, tall: isPortrait(), short: H < 440, size: Math.min(currentScale, 1.3) * fontFit(), g: room(1, 1) }; };

  /* ---------- Backlight ---------- */
  const REST = 0.62;   // how bright the light is between the words
  function buildBacklight(view) {
    const { W, H, tall, short, size, g } = begin(view, 'backlight'), z = clampN(H * 0.02, 13, 22);
    const side = Math.round(short ? Math.min(H * 0.58, W * 0.3) : tall ? Math.min(W * 0.6, H * 0.34) : Math.min(H * 0.42, W * 0.36)), l = short ? W * 0.1 : (W - side) / 2, t = short ? (H - side) / 2 - z : tall ? Math.max(g.top + 12, H * 0.14) : H * 0.14;
    const cover = sleeve(l, t, side), box = deco('div', 's17 bl', el('i', 'bl-g')), glow = box.firstChild, P = album.palette, edge = P?.edge;
    const reach = side * Math.min(0.5, Math.min(l, t) / side + 0.08); at(glow, l - reach, t - reach, side + reach * 2, side + reach * 2);   // gone before the edge of the screen
    if (edge) edge.forEach((c, i) => glow.style.setProperty('--g' + i, c));
    const by = credit(short ? 'left' : 'middle'); by.style.cssText = short ? `left:${px(l)};width:${px(side)};top:${px(t + side + z * 0.8)};font-size:${px(z)}` : `left:${px(W * 0.06)};width:${px(W * 0.88)};bottom:${px(H * 0.035)};font-size:${px(z)}`;
    box.append(cover, by); stage.append(box);
    glow.style.opacity = REST;
    const b = short ? { l: l + side * 1.28, t: g.top * 0.5, w: W * 0.94 - l - side * 1.28, h: H - g.top * 0.5 - 20 } : { l: W * 0.05, t: t + side * 1.16, w: W * 0.9, h: H * 0.965 - z * (tall ? 3.4 : 2) - t - side * 1.16 };
    words(view, 'backlight', b, Math.max(16, Math.min(H * (short ? 0.16 : 0.105), b.w * (tall || short ? 0.125 : 0.085)) * size), short ? 'left' : 'mid');
    const fx = view.idx >= 0 && view.lines[view.idx].text && moving(view) ? lineFx(view) : null;
    if (!fx) return;
    /* It swells at a word and sinks back after it: never more than two or three times a second, and never by much. */
    const keys = [{ at: 0, v: [REST] }]; let last = -1e9;
    for (const q of wordsOf(view, view.idx)) {
      if (q.at - last < 420 || q.at + 300 > fx.dur) continue;
      const a = Math.max(q.at, 1), up = Math.min(a + 180, fx.dur), from = keys[keys.length - 1];
      if (from.at > a) keys.pop(); else if (a > from.at + 1) keys.push({ at: a, v: [from.v[0] === REST ? REST : 0.7] });
      keys.push({ at: up, v: [q.n > 4 ? 1 : 0.88] }, { at: Math.min(up + 900, fx.dur), v: [REST] }); last = q.at;
    }
    film(glow, keys.filter((k, i) => !i || k.at > keys[i - 1].at), ([k]) => ({ opacity: +k.toFixed(3) }), fx, FRAME * 2);
  }

  /* ---------- Gatefold ---------- */
  function buildGatefold(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'gatefold'), g = room(1, 1), { W, H } = g, w = place(view);
    const S = Math.round(tall ? Math.min(W * 0.88, (H - g.top - H * 0.035) / 2) : short ? Math.min(H - 24, (W - 132) / 2) : Math.min(H * 0.76, W * 0.455)), l = tall ? (W - S) / 2 : W / 2 - S, t = tall ? g.top + (H * 0.965 - g.top - S * 2) / 2 : short ? 12 : (H - S) / 2 + H * 0.012, pad = S * 0.075, z = clampN(S * 0.029, 13, 21);
    const page = deco('div', 'gf-p'), L = tall ? l : l + S, T = tall ? t + S : t, head = deco('div', 'gf-h', credit('gf-t'), ...nowIn('gf-n'));
    box.append(sleeve(l, t, S), at(page, L, T, S, S), head); page.append(el('i', 'gf-f')); if (tall) box.classList.add('tall');
    head.style.cssText = `left:${px(L + pad)};width:${px(S - pad * 2)};top:${px(T + pad * 0.9)};font-size:${px(z)}`;
    /* The liner notes: eight lines at a time in small print, the one being sung picked out. */
    const all = view.lines.map((q, i) => ({ text: q.text, i })).filter((q) => q.text && q.text !== '♪'), now = all.findIndex((q) => q.i === view.idx), from = Math.floor(Math.max(0, w.n - 1) / 8) * 8, small = short ? [] : all.slice(from, from + 8);
    const notes = deco('div', 'gf-l', ...small.map((q) => { const e = lineOf(q.text); if (q === all[now]) e.classList.add('on'); return e; })), nz = clampN(S * 0.0265, 12, 18), nh = small.length ? nz * 1.5 * 4 : 0;
    notes.style.cssText = `left:${px(L + pad)};width:${px(S - pad * 2)};bottom:${px(H - T - S + pad * 0.85)};height:${px(nh)};font-size:${px(nz)}`; if (small.length) box.append(notes);
    const best = text && toks.length > 1 ? keyWord(toks.map((q) => q)) : null;
    write(cur, toks, true); box.append(cur); markBacking('gatefold'); if (!text) cur.dataset.song = songName();
    if (best) { best.el.classList.add('gf-k'); best.bar = deco('i', 'gf-b'); best.el.prepend(best.bar); }
    const up = T + pad * 0.9 + z * 3.4, low = T + S - pad * 0.85 - nh - (nh ? z * 1.6 : 0);
    Object.assign(cur.style, { left: px(L + pad), width: px(S - pad * 2) }); whole(cur, toks, 16);
    const f = largest((q) => { cur.style.fontSize = px(q); }, () => cur.offsetHeight <= low - up && within(cur, toks), Math.min(S * 0.155, H * 0.15) * size, 15);
    cur.style.top = px(up + Math.max(0, (low - up - cur.offsetHeight) * 0.42));
    if (!text) return;
    if (best) best.el.style.color = 'var(--k-ink)';
    const was = fx && follows('gatefold', view); keep('gatefold', view, {});
    if (!fx) return;
    sing(toks.filter((q) => q !== best), fx);
    if (best) {
      const a = best.at, ms = clampN(best.next - best.at, 120, 340), flip = rtl ? '100% 50%' : '0 50%'; best.bar.style.transformOrigin = flip;
      if (best.ico) { turn(best.ico, 'var(--unlit)', 'var(--k0)', a, fx.start); pop(best.ico, a, best.next, fx, 0.88); }
      turn(best.el, 'var(--unlit)', 'var(--k-ink)', a + ms * 0.4, fx.start);
      track(best.bar, [{ at: 0, transform: 'scaleX(0)' }, { at: a, transform: 'scaleX(0)', easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }, { at: Math.min(fx.dur, a + ms), transform: 'scaleX(1)' }], fx.start);
    }
    if (was) arrive(cur, { opacity: 0, transform: `translateY(${px(f * 0.34)})` }, fx, 360);
  }

  /* ---------- Tracklist ---------- */
  function buildTracklist(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'tracklist'), g = room(1, 1), { W, H } = g, w = place(view), z = clampN(Math.min(H * 0.023, W * 0.04), 13, 25), row = Math.round(z * 2.35);
    const S = Math.round(short ? Math.min(H * 0.5, W * 0.23) : tall ? Math.min(W * 0.52, H * 0.27) : Math.min(H * 0.34, W * 0.27)), L = tall ? W * 0.05 : W * 0.06, R = W - L, t = short ? 68 : tall ? g.top : Math.max(g.top, H * 0.11), c = tall ? (W - S) / 2 : L;
    const shade = deco('i', 'tk-g'), top = deco('div', 'tk-h', label('tk-k', 'Song'), credit('tk-t'), label('tk-i', [mins(player.durationMs || 0), `${w.of} lines`].join(' \u00B7 ')));
    box.append(shade, sleeve(c, t, S), top); box.classList.add(tall ? 'tall' : short ? 'short' : 'wide');
    top.style.cssText = tall ? `left:${px(L)};width:${px(R - L)};top:${px(t + S + z * 0.9)};font-size:${px(z)}` : short ? `left:${px(L)};width:${px(S)};top:${px(t + S + 8)};font-size:${px(z)}` : `left:${px(c + S + W * 0.026)};right:${px(W - R)};bottom:${px(H - t - S)};font-size:${px(z)}`;
    const title = top.querySelector('.s17-a'); if (!tall && !short) largest((q) => { title.style.fontSize = px(q); }, () => title.scrollWidth <= title.clientWidth + 1, Math.min(H * 0.1, W * 0.07), z * 2);
    const list = el('div', 'tk-l'), l = short ? c + S + W * 0.035 : L, y = short ? 64 : tall ? t + S + top.offsetHeight + z * 2 : t + S + H * 0.045, free = H * (short ? 0.97 : 0.965) - y;
    shade.style.height = px(short ? H : y + H * 0.02);
    /* One line of the song a row. The row that plays is always as high, so the others keep their places. */
    const rest = short ? [1, 1] : tall ? [1, 3] : [1, 3], big = free - (rest[0] + rest[1]) * row, name = (q, k) => { const e = el('div', 'tk-r tk-o'); e.style.height = px(row); if (q) { e.append(label('tk-n', String(k)), lineOf(q.text), label('tk-m', view.synced ? mins(q.t) : '')); } return e; };
    at(list, l, y, R - l, free); list.style.fontSize = px(z);
    const play = el('div', 'tk-r tk-p'), bars = deco('i', 'tk-e', el('i'), el('i'), el('i'), el('i')); play.style.height = px(big);
    play.append(bars, cur, label('tk-m', text && view.synced ? mins(w.start) : ''));
    list.append(name(w.before[0], w.n - 1), play, ...Array.from({ length: rest[1] }, (_, i) => name(w.after[i], w.n + 1 + i))); box.append(list);
    write(cur, toks, true); markBacking('tracklist'); if (!text) cur.dataset.song = songName(); whole(cur, toks, 16);
    largest((q) => { cur.style.fontSize = px(q); }, () => cur.offsetHeight <= big - z * 0.7 && within(cur, toks), Math.min(H * (short ? 0.14 : 0.082), W * (tall ? 0.092 : 0.052)) * size, 14);
    if (!text) { bars.style.opacity = 0; return; }
    const was = fx && follows('tracklist', view); keep('tracklist', view, {});
    if (!fx) return;
    sing(toks, fx);
    const end = Math.min(fx.dur, toks[toks.length - 1].next), m = Math.max(1, Math.round(end / 230));
    [...bars.children].forEach((e, k) => track(e, Array.from({ length: m + 1 }, (_, j) => ({ at: (end * j) / m, transform: j === m ? 'none' : `scaleY(${[0.6, 1.3, 0.85, 1.55, 0.45, 1.1][(j * (k + 2) + k * 3) % 6]})`, easing: 'steps(4)' })), fx.start));
    if (was) { film(list, [{ at: 0, v: [1], ease: (k) => 1 - (1 - k) ** 3 }, { at: Math.min(380, fx.dur * 0.6), v: [0] }], ([k]) => ({ transform: `translateY(${px(k * row)})` }), fx); arrive(cur, { opacity: 0.35, transform: 'none' }, fx, 300); }
  }

  /* ---------- Waveform ---------- */
  /* How loud the song is drawn at a time: more where there are more words, and never the same twice. One song is kept. */
  let wave = null;
  function waveOf(view, n) {
    const key = player.trackId + '/' + view.lines.length + '/' + n; if (wave?.key === key) return wave;
    const D = Math.max(1, player.durationMs || 1), d = dice(songSeed()), sung = new Float32Array(n), seen = new Map();
    view.lines.forEach((q) => { if (q.text) seen.set(q.text, (seen.get(q.text) || 0) + 1); });
    view.lines.forEach((q, i) => {
      if (!q.text || !view.synced) return;
      const a = (q.t / D) * n, b = ((view.lines[i + 1]?.t ?? q.t + 4000) / D) * n, k = Math.min(1, 0.5 + q.text.length / 90) + (seen.get(q.text) > 1 ? 0.22 : 0);   // a line that comes back is in the chorus
      for (let x = Math.max(0, Math.floor(a)); x <= Math.min(n - 1, b); x++) sung[x] = Math.max(sung[x], k);
    });
    const list = Array.from({ length: n }, (_, i) => { const near = (sung[Math.max(0, i - 1)] + sung[i] * 2 + sung[Math.min(n - 1, i + 1)]) / 4, edge = Math.min(1, (i + 1) / (n * 0.03), (n - i) / (n * 0.05)); return clampN(((view.synced ? 0.2 : 0.5) + near * 0.55) * (0.62 + d() * 0.5 + 0.12 * Math.sin(i * 0.9)) * (0.35 + edge * 0.65), 0.07, 1); });
    /* Its comments: the first picture of a line, at its place. */
    const notes = []; if (view.synced) view.lines.forEach((q) => { const p = q.text && q.text.split(/\s+/).map((x) => pictureFor(x, false)).find(Boolean); if (p) notes.push({ id: p.id, at: q.t / D }); });
    return (wave = { key, list, notes, D });
  }
  function buildWaveform(view) {
    const { W, H, tall, short, size, g } = begin(view, 'waveform'), z = clampN(H * 0.021, 12, 23), L = W * 0.055, R = W - L, idx = view.idx, t0 = view.lines[idx]?.t ?? 0, text = idx >= 0 ? view.lines[idx].text : '';
    const S = Math.round(short ? Math.min(H * 0.47, W * 0.24) : tall ? Math.min(W * 0.62, H * 0.31) : Math.min(H * 0.47, W * 0.35)), l = tall ? L : R - S, t = short ? 64 : tall ? g.top : Math.max(g.top, H * 0.105);
    const box = deco('div', 's17 wv'), high = short ? H * 0.17 : H * (tall ? 0.13 : 0.18), foot = H - (short ? 10 : H * 0.045), mid = foot - high * 0.36, top = mid - high;
    const by = credit('wv-t'), head = tall ? t + S + z * 0.9 : short ? 62 : t; by.style.cssText = `left:${px(L)};max-width:${px(tall ? R - L : l - L - W * 0.04)};top:${px(head)};font-size:${px(z)}`;
    box.append(sleeve(l, t, S), by); stage.append(box);
    /* The bars: what has been played, what is still to come, and between them the ones this line fills. */
    const pitch = clampN(W * 0.0052, 4, 9), n = Math.floor((R - L) / pitch), { list, notes, D } = waveOf(view, n), fx = text && moving(view) ? lineFx(view) : null, end = fx ? t0 + fx.dur : t0, at2 = (ms) => clampN(Math.round((ms / D) * n), 0, n), a = view.synced ? at2(t0) : 0, b = fx ? Math.max(a, at2(end)) : a, still = !fx && view.synced && text ? at2(t0 + (lineWindow(view.lines, idx).dur || 0)) : a;
    const s = svgEl('svg', { viewBox: `0 0 ${W} ${high * 1.36}`, class: 'wv-s', 'aria-hidden': 'true', focusable: 'false' }), up = high, bar = (i) => `M${(L + (i + 0.5) * pitch).toFixed(1)} ${(up - 1).toFixed(1)}v${(-list[i] * high + 1).toFixed(1)}`, low = (i) => `M${(L + (i + 0.5) * pitch).toFixed(1)} ${(up + 2).toFixed(1)}v${(list[i] * high * 0.33).toFixed(1)}`;
    const run = (f, from, to) => { let d = ''; for (let i = from; i < to; i++) d += f(i); return d; }, path = (d, cls) => { const e = svgEl('path', { d, class: cls }); s.append(e); return e; };
    s.style.cssText = `top:${px(top)};height:${px(high * 1.36)};--bar:${px(pitch * 0.62)}`;
    const upTo = fx ? a : still;
    path(run(bar, 0, upTo), 'on'); path(run(low, 0, upTo), 'on low'); path(run(bar, b > a ? b : upTo, n), ''); path(run(low, b > a ? b : upTo, n), 'low');
    for (let i = a; i < b; i++) { const e = [path(bar(i), ''), path(low(i), 'low')], when = clampN(((i + 1) / n) * D - t0, 0, fx.dur - 1); e.forEach((q) => { q.style.color = 'var(--k0)'; turn(q, 'var(--off)', 'var(--k0)', when, fx.start); }); }
    box.append(s);
    const r = z * (short ? 0.8 : 0.92); let free = -1e9;
    if (!short) for (const q of notes) {   // on the line between the bars and their reflection, never two on top of each other
      const x = L + q.at * (R - L); if (x - free < r * 2.5 || x > R - r) continue; free = x;
      const e = deco('i', 'wv-c', icon(q.id, 'wv-i')), t1 = q.at * D, past = t1 < t0 - 1, now = fx && !past && t1 < end; at(e, x - r, mid - r + 1, r * 2, r * 2); box.append(e);
      if (past || (!fx && t1 <= t0)) e.classList.add('on');
      if (now) { e.classList.add('on'); const k = Math.max(0, t1 - t0); turn(e, 'var(--chip)', 'var(--k0)', k, fx.start); turn(e.firstChild, 'var(--unlit)', 'var(--k-ink)', k, fx.start); pop(e, k, k + 300, fx, 0.7); }
    }
    if (view.synced) { const times = deco('div', 'wv-m', label('', mins(t0)), label('', mins(D))); times.style.cssText = `left:${px(L)};right:${px(W - R)};top:${px(top - z * (short ? 0.9 : 0.7))};font-size:${px(z * 0.86)}`; box.append(times); }
    const y0 = tall ? head + by.offsetHeight + z : short ? head + by.offsetHeight + 4 : head + by.offsetHeight + z, y1 = top - z * (short ? 1 : 1.4), area = { l: L, t: y0, w: (tall ? R : l - W * 0.035) - L, h: Math.max(40, y1 - y0) };
    words(view, 'waveform', area, Math.max(15, Math.min(H * (short ? 0.13 : 0.1), area.w * 0.125, area.h * 0.42) * size), 'left');
  }

  /* ---------- Artboard ---------- */
  const BARE = ['#F2A65A', '#E0647A', '#C86BD9', '#5B8DEF', '#3E8E9E'];   // for a song without a cover
  const TYPE = { d: 'M5 8V5h14v3M12 5v14M9 19h6' }, PHOTO = { d: 'M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9.5h.01' }, ARROW = 'M5 2.5l14.2 11-6.7.8 3.9 7.1-3.1 1.7-3.9-7.2L5 20.6z';
  /* The cover's colours as they are, and the shade of each that letters on this ground can have: 5:1 at least. The main word
     takes a vivid one in turn: in a dull one it would look as if it were still to come. */
  function picks(box) {
    const own = getComputedStyle(box), x = Object.assign(el('canvas'), { width: 1, height: 1 }).getContext('2d'); x.fillStyle = own.getPropertyValue('--bg').trim() || '#000'; x.fillRect(0, 0, 1, 1);
    const ground = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3), light = relLum(ground) < 0.2, list = album.palette?.chips?.length ? album.palette.chips : BARE;
    return list.map((c) => { const rgb = rgbOf(c), far = contrast(rgb, ground), [L, a, b] = rgbToLab(rgb), C = Math.hypot(a, b); return { c, far, C, ink: far >= 5 ? c : hex(fitTo({ L, C, h: Math.atan2(b, a) }, 5.5, [ground], light)) }; });
  }
  function buildArtboard(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'artboard'), g = room(1, 1), { W, H } = g, w = place(view), z = clampN(Math.min(H * 0.021, W * 0.04), 13, 24), wide = !tall && !short;
    box.dir = 'ltr'; if (rtl) cur.dir = 'rtl';   // the program stays as it is round a line that runs the other way
    const side = wide ? clampN(W * 0.205, 190, 440) : 0, L = wide ? side + W * 0.042 : W * 0.06, gap = z * 0.45, foot = tall ? z * 9.6 : 0;
    const S = Math.round(short ? Math.min(H * 0.5, W * 0.25) : tall ? Math.min(W * 0.62, H * 0.3) : Math.min(H * 0.46, W * 0.27)), t = short ? z * 6.2 : tall ? g.top + z * 2.9 : (H - S) / 2 - z * 0.2;
    /* The artboard: its name above it, as such a program has it, and the colours picked from it. */
    const name = credit('left ab-t'), chips = picks(box), n = chips.length, any = (ok) => chips.map((q, i) => i).filter((i) => ok(chips[i])), vivid = any((q) => q.C >= 0.085 && q.far >= 2.8), pale = any((q) => q.far >= 8), pool = vivid.length ? vivid : pale.length ? pale : [chips.reduce((m, q, i) => (q.far > chips[m].far ? i : m), 0)], k = pool[Math.max(0, w.n - 1) % pool.length];
    name.style.cssText = `left:${px(L)};width:${px(tall ? W - L * 2 : S)};bottom:${px(H - t + z * 0.55)};font-size:${px(z)}`;
    const down = tall, each = (S - gap * 4) / 5, cw = down ? z * 1.9 : each, ch = down ? each : Math.min(each, z * 2.1), spot = (i) => (down ? [L + S + z * 1.1, t + i * (each + gap)] : [L + i * (each + gap), t + S + z * 0.95]), hexes = down ? W - L - S - z * 1.1 - cw > z * 4.9 : each > z * 3.45;
    const pal = chips.map((q, i) => { const e = at(deco('i', 'ab-c'), ...spot(i), cw, ch); e.style.background = q.c; return e; }), ring = at(deco('i', 'ab-o'), ...spot(k), cw, ch);
    box.append(name, sleeve(L, t, S), ...pal, ring);
    if (hexes) chips.forEach((q, i) => { const e = label('ab-x' + (i === k ? ' on' : ''), q.c.toUpperCase()), [x, y] = spot(i); e.style.cssText = down ? `left:${px(x + cw + z * 0.55)};top:${px(y)};height:${px(ch)};font-size:${px(z * 0.82)}` : `left:${px(x)};width:${px(cw)};top:${px(y + ch + z * 0.35)};font-size:${px(Math.max(12, z * 0.76))}`; box.append(e); });
    box.style.setProperty('--k0', vivid.length || pale.length ? chips[k].ink : 'var(--cur)');
    /* The layers: the lines of the song, the one being sung selected. */
    let slide = null, page = 0, row = 0; const rh = z * 2.15, head = deco('div', 'ab-h', label('', 'Layers'), ...nowIn('ab-n'));
    if (short) { head.replaceChildren(...nowIn('ab-n')); head.style.cssText = `left:${px(L)};top:${px(z * 1.3)};font-size:${px(z)}`; box.append(head); }
    else {
      const panel = deco('div', 'ab-p'), list = el('div', 'ab-l'), all = view.lines.map((q, i) => ({ text: q.text, i })).filter((q) => q.text && q.text !== '\u266A');
      at(panel, 0, tall ? H - foot : 0, tall ? W : side, tall ? foot : H); panel.classList.add(tall ? 'foot' : 'side'); head.style.cssText = `font-size:${px(z)};height:${px(rh)}`;
      const top = tall ? H - foot + z * 0.4 : z * 1.2, from0 = top + rh + z * 0.3, many = tall ? 3 : Math.max(3, Math.floor((H - from0 - rh * 2.1) / rh)), now = Math.max(0, all.findLastIndex((q) => q.i <= view.idx)), from = tall ? clampN(now - 1, 0, Math.max(0, all.length - many)) : Math.floor(now / many) * many, shown = all.slice(from, from + many);
      head.style.top = px(top); head.style.width = px(tall ? W : side); page = from; row = now - from;
      at(list, 0, from0, tall ? W : side, rh * many); list.style.fontSize = px(z); const bar = deco('i', 'ab-s'); bar.style.cssText = `top:${px(row * rh)};height:${px(rh)}`; if (text) list.append(bar);
      shown.forEach((q) => { const e = el('div', 'ab-r'), l = lineOf(q.text); e.style.height = px(rh); if (text && q.i === all[now]?.i) e.classList.add('on'); e.append(deco('i', 'ab-i', drawing('0 0 24 24', TYPE)), l); list.append(e); });
      box.append(panel, head, list); slide = text ? bar : null;
      if (!tall) { const base = deco('div', 'ab-r ab-b', deco('i', 'ab-i', drawing('0 0 24 24', PHOTO)), label('', songName())); base.style.cssText = `top:${px(from0 + rh * shown.length + z * 0.3)};height:${px(rh)};width:${px(side)};font-size:${px(z)}`; box.append(base); }
    }
    /* The text box, drawn round the words, its size below it and the pointer at its corner. */
    write(cur, toks, true); box.append(cur); markBacking('artboard'); if (!text) cur.dataset.song = songName();
    const x0 = Math.round(tall ? L : L + S + W * (short ? 0.055 : 0.044)), y0 = tall ? t + S + z * 1.6 : short ? z * 3.4 : g.top * 0.9, wd = Math.floor(W * (tall ? 0.94 : short ? 0.945 : 0.965) - x0 - z), ht = (tall ? H - foot : short ? H : H * 0.95) - z * 3.2 - y0, padX = 0.24, padY = 0.1;
    Object.assign(cur.style, { left: px(x0), maxWidth: px(wd) }); whole(cur, toks, 16); let run = 0; if (toks.some((q) => (run = q.glue ? run + q.n : q.n) > 20)) cur.style.overflowWrap = 'anywhere';   // a very long word comes in parts
    const best = text && toks.length > 1 ? keyWord(toks.map((q) => q)) : null, fits = () => { const m = parseFloat(cur.style.fontSize); return cur.offsetHeight + m * padY * 2 <= ht && cur.scrollWidth <= cur.clientWidth + 1 && toks.every((q) => q.el.offsetWidth <= wd - m * padX * 2); };
    const f = largest((q) => { cur.style.fontSize = px(q); cur.style.padding = `${px(q * padY)} ${px(q * padX)}`; cur.style.width = 'auto'; }, fits, Math.min(H * (short ? 0.17 : 0.12), wd * (tall ? 0.145 : 0.14)) * size, 15);
    if (best) best.el.style.color = 'var(--k0)';
    /* As wide as its longest row, which a balanced text does not say by itself. */
    const rowsOf = () => toks.reduce((out, q) => {   // where each row of words is, and how far it has come after each word
      [...q.el.getClientRects()].forEach((e, k) => { let m = out.find((y) => Math.abs(y.b - e.bottom) < f * 0.5); if (!m) out.push((m = { l: 1e9, r: -1e9, b: e.bottom, steps: [] })); const i = q.ico && !k ? q.ico.getBoundingClientRect() : e; m.l = Math.min(m.l, e.left, i.left); m.r = Math.max(m.r, e.right, i.right); m.b = Math.max(m.b, e.bottom); m.steps.push({ q, l: e.left, r: e.right }); });
      return out;
    }, []), rows = text ? rowsOf() : [], o = cur.getBoundingClientRect();
    const inner = text && rows.length ? Math.max(...rows.map((q) => q.r)) - Math.min(...rows.map((q) => q.l)) : 0, rw = Math.round(inner ? Math.min(wd, Math.ceil(inner + f * padX * 2 + 1)) : Math.min(wd, o.width + 1)); cur.style.width = px(rw);
    const r = { l: rtl && text ? x0 + wd - rw : x0, w: rw, h: cur.offsetHeight }; r.t = Math.round(wide ? clampN(t + S / 2 - r.h / 2, y0, y0 + Math.max(0, ht - r.h)) : y0 + Math.max(0, (ht - r.h) * (tall ? 0.4 : 0.5))); cur.style.left = px(r.l); cur.style.top = px(r.t);
    const edge = (x, y, a, b) => at(deco('i', 'ab-e'), x, y, a, b), line = Math.max(2, Math.round(z * 0.1)), d = Math.round(z * 0.28) * 2, grip = (x, y) => at(deco('i', 'ab-g'), x - d / 2, y - d / 2, d, d), R = r.l + r.w, B = r.t + r.h;
    const size2 = deco('div', 'ab-z', label('', `${Math.round(r.w)} \u00D7 ${Math.round(r.h)}`)), arrow = at(deco('i', 'ab-a', drawing('0 0 24 24', ARROW)), R + d * 0.1, B + d * 0.1, z * 1.55, z * 1.55); size2.style.cssText = `left:${px(r.l + r.w / 2)};top:${px(B + z * 0.75)};font-size:${px(Math.max(13, z * 0.86))}`;
    const parts = [[edge(r.l, r.t - line / 2, r.w, line), 0, 0, 1, 0], [edge(r.l, B - line / 2, r.w, line), 0, 1, 1, 0], [edge(r.l - line / 2, r.t, line, r.h), 0, 0, 0, 1], [edge(R - line / 2, r.t, line, r.h), 1, 0, 0, 1], [grip(r.l, r.t), 0, 0], [grip(R, r.t), 1, 0], [grip(r.l, B), 0, 1], [grip(R, B), 1, 1], [size2, 0.5, 1], [arrow, 1, 1]];   // what it is, which corner it goes with, and how it grows
    box.append(...parts.map((q) => q[0]));
    if (!text) return;
    const was = fx && follows('artboard', view); keep('artboard', view, { r, k, page, row, n });
    /* The line under each row of words, as such a program draws it under a text, as far as it has been sung. */
    const c = box.getBoundingClientRect(), thin = Math.max(1.5, f * 0.045);
    rowsOf().forEach((m) => {
      const e = at(deco('i', 'ab-u'), m.l - c.left, m.b - c.top - thin, m.r - m.l, thin), far = (q) => clampN(rtl ? (m.r - q.l) / (m.r - m.l) : (q.r - m.l) / (m.r - m.l), 0, 1); box.append(e); if (!fx) return;
      e.style.transformOrigin = rtl ? '100% 50%' : '0 50%'; const keys = [{ at: 0, transform: 'scaleX(0)' }]; let done = 0;
      m.steps.forEach((y, i) => { const a = Math.max(y.q.at, keys[keys.length - 1].at + 1), b = Math.min(fx.dur, a + clampN(y.q.next - y.q.at, 60, 420)), to = i === m.steps.length - 1 ? 1 : Math.max(done, far(y)); if (b <= a) return; keys.push({ at: a, transform: `scaleX(${done.toFixed(4)})`, easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' }, { at: b, transform: `scaleX(${to.toFixed(4)})` }); done = to; });
      track(e, keys, fx.start);
    });
    if (!fx) return;
    sing(toks.filter((q) => q !== best), fx);
    if (best) { turn(best.el, 'var(--unlit)', 'var(--k0)', best.at, fx.start); if (best.ico) { turn(best.ico, 'var(--unlit)', 'var(--k0)', best.at, fx.start); pop(best.ico, best.at, best.next, fx, 0.88); } pop(ring, Math.max(1, best.at), best.next, fx, 1); }
    if (!was) return;
    const ms = Math.min(460, fx.dur * 0.5), go = (e, from, time = ms) => timeline.add(e, [{ transform: from }, { transform: e === size2 ? 'translate(-50%, 0) scale(1)' : 'translate(0px, 0px) scale(1, 1)' }], { duration: time, easing: 'cubic-bezier(0.3, 0.8, 0.25, 1)' }, fx.start), o2 = was.r;
    parts.forEach(([e, a, b, sx, sy]) => { const x = o2.l + o2.w * a - (r.l + r.w * a), y = o2.t + o2.h * b - (r.t + r.h * b); go(e, e === size2 ? `translate(calc(-50% + ${px(x)}), ${px(y)}) scale(1)` : `translate(${px(x)}, ${px(y)}) scale(${sx ? (o2.w / r.w).toFixed(4) : 1}, ${sy ? (o2.h / r.h).toFixed(4) : 1})`); });
    if (was.n === n && was.k !== k) { const [a, b] = spot(was.k), [x, y] = spot(k); go(ring, `translate(${px(a - x)}, ${px(b - y)}) scale(1, 1)`); }
    if (slide && was.page === page && was.row !== row) go(slide, `translate(0px, ${px((was.row - row) * rh)}) scale(1, 1)`, Math.min(260, ms));
    arrive(cur, { opacity: 0, transform: 'none' }, fx, 300);
  }

  Object.assign(LAYOUTS, { backlight: buildBacklight, gatefold: buildGatefold, tracklist: buildTracklist, waveform: buildWaveform, artboard: buildArtboard });

  /* ---------- Tiles in the Style panel ---------- */
  const { art, hold } = window.spKit.eleventh;
  const levels = (n, seed) => { const d = dice(seed); return Array.from({ length: n }, (_, i) => clampN((0.3 + 0.5 * Math.abs(Math.sin(i * 0.23 + 0.6))) * (0.6 + d() * 0.6), 0.12, 1)); };
  const ups = (list, from, to, gap, base, h) => { let d = ''; for (let i = from; i < to; i++) d += `M${((i + 0.5) * gap).toFixed(1)} ${base}v${(-list[i] * h).toFixed(1)}`; return d; };
  art('backlight', (a) => a.prepend(hold('g', hold('cv'))));
  art('gatefold', (a) => { const c = a.querySelector('.c'); a.prepend(hold('cv')); c?.append(hold('l', hold(''), hold(''), hold(''), hold(''))); c?.lastElementChild.previousElementSibling?.classList.add('key'); });
  art('tracklist', (a) => { a.prepend(hold('h', hold('cv'), hold('t', hold(''), hold('')))); a.querySelector('.c')?.prepend(hold('e', hold(''), hold(''), hold(''))); });
  art('waveform', (a) => { const l = levels(36, 5), s = drawing('0 0 144 24', { d: ups(l, 0, 15, 4, 24, 22), class: 'on' }, { d: ups(l, 15, 36, 4, 24, 22) }); a.prepend(hold('cv')); a.append(hold('wf', s)); });
  art('artboard', (a) => { a.prepend(hold('cv'), hold('o', ...['#F2A65A', '#E0647A', '#2F4F66'].map((c) => { const e = hold(''); e.style.background = c; return e; }))); a.querySelector('.c')?.append(hold('g'), hold('g'), hold('g'), hold('g')); });

  /* ---------- Lyric cards (drawn by share.js, see special5.js; the helpers are special10.js's) ---------- */
  const { put, rect, dot, panel, look } = window.spKit.tenth, { stroke, fitted, clip } = window.spKit.fifteenth, CENTRE = { align: 'center' };
  /* The cover, whole, with its small round corners; a plain square with a note for a song without one. */
  function coverAt(o, l, t, z) {
    const { x, v } = o, c = o.spec.cover;
    if (!c) { rect(o, l, t, z, z, z * 0.02, o.mix(o.bg, 80, o.cur)); o.picture('music-notes', l + z / 2, t + z / 2, z * 0.36, v('--ctx', '#A3A3AC')); return; }
    const w = c.naturalWidth || c.width || 1, h = c.naturalHeight || c.height || 1, k = z / Math.max(w, h);
    clip(o, l + (z - w * k) / 2, t + (z - h * k) / 2, w * k, h * k, z * 0.02, () => x.drawImage(c, l + (z - w * k) / 2, t + (z - h * k) / 2, w * k, h * k));
  }
  window.spKit.cards = { ...window.spKit.cards,
    backlight: look([0, 6.1, 0], (o) => {
      const { x, p, v, W, rows } = o, z = 4.3 * p, l = (W - z) / 2, t = rows[0].top - 5.25 * p, g = [0, 1, 2, 3].map((i) => album.palette?.edge?.[i] && !myOn() ? album.palette.edge[i] : v('--g' + i, '#F2A65A'));
      [[0.5, 0, 0], [1, 0.5, 1], [0.5, 1, 2], [0, 0.5, 3], [0.04, 0.04, 0], [0.96, 0.04, 1], [0.96, 0.96, 2], [0.04, 0.96, 3]].forEach(([a, b, i]) => { const cx = l + z * a, cy = t + z * b, r = z * 0.5, q = x.createRadialGradient(cx, cy, 0, cx, cy, r); [[0, 62], [0.3, 32], [0.62, 10], [1, 0.4]].forEach(([k, m]) => q.addColorStop(k, o.mix(g[i], m, 'transparent'))); x.fillStyle = q; x.fillRect(cx - r, cy - r, r * 2, r * 2); });
      coverAt(o, l, t, z); o.say();
    }, CENTRE),
    gatefold: look([0.9, 2.5, 1.1], (o) => {
      const { x, p, v, rows } = o, b = panel(o, 2.5, 1.1, v('--page', '#252027'), 0.06), l = rows.reduce((m, r) => Math.min(m, r.l), 1e9), q = x.createLinearGradient(b.l, 0, b.l + b.w * 0.14, 0);
      [[0, 'rgba(0, 0, 0, 0.5)'], [0.12, 'rgba(0, 0, 0, 0.16)'], [0.26, 'rgba(255, 255, 255, 0.07)'], [1, 'rgba(255, 255, 255, 0)']].forEach(([k, c]) => q.addColorStop(k, c)); x.fillStyle = q; x.fillRect(b.l, b.t, b.w * 0.14, b.h);
      put(o, fitted(o, o.spec.title, b.w * 0.7, 0.44 * p, 700), l, b.t + 1.06 * p, 0.44 * p, 700, o.cur); put(o, fitted(o, o.spec.artist, b.w * 0.7, 0.4 * p, 560), l, b.t + 1.62 * p, 0.4 * p, 560, v('--ctx', '#AFA69D')); rect(o, b.r - 1.9 * p, b.t + 0.72 * p, 1 * p, 0.34 * p, 0, v('--k0', '#F0B45A')); o.say();
    }),
    tracklist: look([2, 4.4, 0.8], (o) => {
      const { p, v, rows, area } = o, z = 2.9 * p, t = rows[0].top - 3.9 * p, l = area.l + 2 * p, x0 = l + z + 0.6 * p, w = area.l + area.w - x0;
      coverAt(o, l, t, z); put(o, 'Song', x0, t + z - 1.9 * p, 0.4 * p, 620, o.cur); put(o, fitted(o, o.spec.title, w, 0.9 * p, 820), x0, t + z - 0.8 * p, 0.9 * p, 820, o.cur); put(o, fitted(o, o.spec.artist, w, 0.46 * p, 620), x0, t + z - 0.08 * p, 0.46 * p, 620, v('--ctx', '#A9A9B2'));
      let n = 0; rows.forEach((r, i) => { const e = o.B.rows[i]; if (!e.first) return; let last = i; while (o.B.rows[last + 1] && !o.B.rows[last + 1].first) last++; rect(o, area.l, r.top - 0.06 * p, area.w, rows[last].top - r.top + o.B.rowH + 0.06 * p, 0.14 * p, v('--row', '#212126')); n += 1; if (n === 1) [0.34, 0.6, 0.28, 0.46].forEach((h, k) => rect(o, area.l + (0.62 + k * 0.2) * p, r.bl - h * p, 0.12 * p, h * p, 0.06 * p, v('--k0', '#4ED58A'))); else put(o, String(n), area.l + 1.3 * p, r.bl, 0.56 * p, 560, v('--ctx', '#A9A9B2'), 'right'); });
      o.say();
    }, { lead: 1.24 }),
    waveform: look([0, 0, 3.3], (o) => {
      const { p, v, st, area, bottom } = o, gap = 0.2 * p, n = Math.floor(area.w / gap), l = levels(n, st.plan.seed), h = 1.7 * p, y = bottom + 0.7 * p + h, now = Math.round(n * 0.42), k = v('--k0', '#FF7A3D'), off = v('--off', '#55565F');
      const run = (a, b, c, up) => { let d = ''; for (let i = a; i < b; i++) d += `M${(area.l + (i + 0.5) * gap).toFixed(1)} ${(up ? y : y + 0.06 * p).toFixed(1)}v${(l[i] * h * (up ? -1 : 0.34)).toFixed(1)}`; stroke(o, d, c, gap * 0.6); };
      o.x.save(); run(0, now, k, true); run(now, n, off, true); run(0, now, o.mix(k, 40, o.bg), false); run(now, n, o.mix(off, 40, o.bg), false); o.x.restore();
      st.plan.pics.slice(0, 3).forEach((id, i, all) => { const cx = area.l + gap * now * ((i + 0.7) / all.length), z = 0.42 * p; dot(o, cx, y, z + 0.07 * p, o.bg); dot(o, cx, y, z, k); o.picture(id, cx, y, z * 1.2, v('--k-ink', '#210B02')); }); o.say();
    }),
    artboard: look([0.5, 5.9, 1.3], (o) => {
      const { x, p, v, rows } = o, b = { l: Math.min(...rows.map((q) => q.l)) - 0.5 * p, t: rows[0].top - 0.22 * p, r: Math.max(...rows.map((q) => q.l + q.w)) + 0.5 * p, b: o.bottom + 0.3 * p }, z = 4.3 * p, l = o.area.l, t = rows[0].top - 5.3 * p, list = (!myOn() && album.palette?.chips) || BARE, e = (z - 0.6 * p) / 5, sel = v('--sel', '#4C9DFF');
      coverAt(o, l, t, z); list.forEach((c, i) => rect(o, l + z + 0.45 * p, t + i * (e + 0.15 * p), 1.1 * p, e, 0.1 * p, c));
      x.strokeStyle = sel; x.lineWidth = 0.07 * p; x.strokeRect(b.l, b.t, b.r - b.l, b.b - b.t); [[b.l, b.t], [b.r, b.t], [b.l, b.b], [b.r, b.b]].forEach(([a, c]) => { rect(o, a - 0.2 * p, c - 0.2 * p, 0.4 * p, 0.4 * p, 0, sel); rect(o, a - 0.13 * p, c - 0.13 * p, 0.26 * p, 0.26 * p, 0, '#FFFFFF'); }); o.say();
    }),
  };
})();

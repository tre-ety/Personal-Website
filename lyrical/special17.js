/* Lyrical: five Special styles in the manner of Sleeve (2 Jan 2027, Miguel: "Five more styles like sleeve as well"; Long exposure
   took the place of Letter board on the same day).

   In each, the song's own cover comes first, on a dark, quiet ground, and the words have a place of their own beside it.

   - Backlight: the cover on a dark wall with a light behind it, in the colours of its own edges, that swells with the words.
   - Gatefold: a record's sleeve, opened: the cover on the left and the words printed on the page beside it, liner notes below.
   - Tracklist: an album page. Every line is a track, and the one being sung is the row that plays.
   - Waveform: the whole song as a waveform, made from where its words are, filling up under the cover and the words.
   - Long exposure: the colours along the cover's edge drawn out into streaks of light behind the words, further with each.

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

  /* ---------- Long exposure ---------- */
  const SIDE = 24, BARE = ['#F2A65A', '#E0647A', '#C86BD9', '#5B8DEF', '#3E8E9E'];   // for a song without a cover
  /* The colours along the edge of the cover that faces the words, and the most vivid one of each row behind it, as OKLab. A row
     with no light of its own takes one of the cover's other colours. */
  function edgeOf(foot) {
    const P = album.palette, list = P?.[foot ? 'foot' : 'side'], rest = [P?.main, P?.alt, P?.third].filter(Boolean), lab = (c) => rgbToLab(rgbOf(c));
    if (!list) return [BARE.map(lab), BARE.map(lab)];
    const own = (from) => Array.from({ length: SIDE }, (_, i) => lab('#' + list.slice((from + i) * 6, (from + i) * 6 + 6)));
    return [own(0), own(SIDE).map((c, i) => {
      const k = clampN((0.34 - c[0]) / 0.14, 0, 1); if (!k || !rest.length) return c;
      const g = rest[Math.min(rest.length - 1, Math.floor((i / SIDE) * rest.length))], L = clampN(g.L, 0.45, 0.66);
      return [c[0] + (L - c[0]) * k, c[1] + (g.C * Math.cos(g.h) - c[1]) * k, c[2] + (g.C * Math.sin(g.h) - c[2]) * k];
    })];
  }
  /* Those colours drawn out from the edge, each a streak of its own length, as a small picture that is shown large. By the cover
     they are the edge's own; behind the words, from `words` on, they are the vivid ones, none lighter than the words need it to
     be (or darker, where the words are dark). */
  function streaks([edge, vivid], { words: from, fg, unlit, bg, down, seed }) {
    const N = 120, M = 160, cv = el('canvas'), x = (cv.width = down ? M : N, cv.height = down ? N : M, cv.getContext('2d')), im = x.createImageData(cv.width, cv.height), d = dice(seed), toss = (n) => Array.from({ length: n + 2 }, d), sets = [[toss(9), 9], [toss(28), 28], [toss(80), 80]];
    const ground = rgbToLab(rgbOf(bg))[0], pale = rgbToLab(rgbOf(fg))[0] < ground, cap = pale ? Math.min(0.84, ground) : Math.max(0.43, ground), dim = relLum(rgbOf(unlit)) + 0.05, lim = pale ? dim * 4.3 - 0.05 : dim / 4.3 - 0.05, rgb = (v) => labToRgbLinear(v).map(gam8), mix = (list, p) => { const q = p * (list.length - 1), i = Math.floor(q), a = list[i], b = list[Math.min(list.length - 1, i + 1)]; return Array.isArray(a) ? a.map((v, k) => v + (b[k] - v) * (q - i)) : a + (b - a) * (q - i); };
    for (let j = 0; j < M; j++) {
      const p = j / M, [wide, mid, fine] = sets.map(([l, n]) => mix(l.slice(0, n + 1), p)), bright = clampN(wide * 0.45 + mid * 0.4 + fine * 0.35 - 0.1, 0, 1), c = mix(edge, p), e = mix(vivid, p), C = Math.hypot(e[1], e[2]), more = C > 0.02 ? Math.min(1.25, 0.2 / C) : 1;
      let L = pale ? Math.max(e[0], cap) + (0.97 - Math.max(e[0], cap)) * (1 - bright) : Math.min(Math.max(e[0], 0.3), cap) * (0.56 + 0.44 * bright); const own = rgb(c); let calm = rgb([L, e[1] * more, e[2] * more]); while (pale ? relLum(calm) < lim && L < 1 : relLum(calm) > lim && L > 0) { L += pale ? 0.01 : -0.01; calm = rgb([L, e[1] * more, e[2] * more]); }   // the words still to come can be read on it
      const len = 0.58 + 0.42 * clampN(wide * 0.5 + mid * 0.35 + fine * 0.3, 0, 1), rim = clampN((Math.min(j, M - 1 - j) + 1) / 4, 0, 1);
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1), m = clampN(k / from, 0, 1), o = (down ? i * M + j : j * N + i) * 4, f = clampN((1 - k / len) / 0.72, 0, 1);
        for (let q = 0; q < 3; q++) im.data[o + q] = own[q] + (calm[q] - own[q]) * m;
        im.data[o + 3] = 255 * rim * f * f * (3 - 2 * f);
      }
    }
    x.putImageData(im, 0, 0); return cv;
  }
  const SHORT = 0.42;   // how far the light reaches before a line is sung
  function buildLongExposure(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'longexposure'), g = room(1, 1), { W, H } = g, z = clampN(H * 0.021, 12, 22);
    const S = Math.round(short ? Math.min(H * 0.56, W * 0.28) : tall ? Math.min(W * 0.66, H * 0.34) : Math.min(H * 0.56, W * 0.35)), l = tall ? (W - S) / 2 : W * 0.06, t = tall ? Math.max(g.top, H * 0.1) : (H - S) / 2 - (short ? z * 0.9 : z * 0.4), name = credit(tall ? 'middle' : 'left');
    name.style.cssText = tall ? `left:${px(W * 0.06)};width:${px(W * 0.88)};bottom:${px(H * 0.035)};font-size:${px(z)}` : `left:${px(l)};width:${px(S * 1.06)};top:${px(t + S + z * 0.9)};font-size:${px(z)}`;
    /* The words' place, and the light that runs behind them: gone before the edge of the screen. */
    const gap = tall ? H * 0.045 : W * 0.06, L = tall ? W * 0.06 : l + S + gap, T = tall ? t + S + gap : Math.max(g.top, H * 0.12), w = tall ? W * 0.88 : W * 0.95 - L, h = tall ? H * 0.965 - z * 3.6 - T : Math.min(H * 0.94, 2 * (t + S / 2) - T) - T;
    const reach = tall ? H * 0.93 - t - S : W * 0.97 - l - S, ink = getComputedStyle(box), cv = streaks(edgeOf(tall), { words: (gap * 0.9) / reach, fg: ink.getPropertyValue('--fg').trim(), unlit: ink.getPropertyValue('--unlit').trim(), bg: ink.getPropertyValue('--bg').trim(), down: tall, seed: songSeed() + 1 }), beam = deco('i', 'le-b', cv);
    if (tall) { at(beam, l, t + S - 1, S, reach); beam.classList.add('down'); } else at(beam, l + S - 1, t, reach, S);
    box.append(beam, sleeve(l, t, S), name, cur); if (tall) box.classList.add('tall');
    write(cur, toks, true); markBacking('longexposure'); if (!text) cur.dataset.song = songName();
    Object.assign(cur.style, { left: px(L), width: px(w) }); whole(cur, toks, 16);
    largest((q) => { cur.style.fontSize = px(q); }, () => cur.offsetHeight <= h && within(cur, toks), Math.min(H * (short ? 0.2 : 0.145), w * (tall ? 0.145 : 0.125)) * size, 15);
    cur.style.top = px(T + (h - cur.offsetHeight) * (tall ? 0.42 : 0.5));
    const far = (k) => (tall ? `scaleY(${k.toFixed(4)})` : `scaleX(${k.toFixed(4)})`), was = fx && follows('longexposure', view); beam.style.transform = far(text ? 1 : SHORT);
    if (!text) return;
    keep('longexposure', view, {});
    if (!fx) return;
    /* It draws back as a line starts, and reaches a little further with every word. */
    const all = toks.reduce((s, q) => s + q.n + 1, 0), back = was ? Math.min(420, fx.dur * 0.3, Math.max(60, toks[0].at + 120)) : 0, keys = was ? [{ at: 0, v: [1], ease: (k) => 1 - (1 - k) ** 2 }, { at: back, v: [SHORT] }] : [{ at: 0, v: [SHORT] }]; let sum = 0;
    toks.forEach((q) => {
      const a = Math.max(q.at, back + 1), last = keys[keys.length - 1], end = Math.min(fx.dur, a + clampN(q.next - q.at, 120, 520)); sum += q.n + 1;
      if (end <= last.at + 40) return; if (a > last.at + 40) keys.push({ at: a, v: [...last.v], ease: (k) => 1 - (1 - k) ** 2 }); else last.ease = (k) => 1 - (1 - k) ** 2;
      keys.push({ at: end, v: [SHORT + (1 - SHORT) * (sum / all)] });
    });
    keys[keys.length - 1].v = [1]; film(beam, keys, ([k]) => ({ transform: far(k) }), fx);
    sing(toks, fx);
    /* A word leaves a trail of its own for a moment. */
    toks.forEach((q) => { const e = label('le-g', q.text), end = Math.min(fx.dur, q.at + 360); if (end - q.at < 60) return; q.el.append(e); timeline.add(e, [{ opacity: 0.5, transform: `translateX(${rtl ? 0.42 : -0.42}em)` }, { opacity: 0, transform: 'none' }], { delay: q.at, duration: end - q.at, easing: 'ease-out', fill: 'forwards' }, fx.start); });
  }

  Object.assign(LAYOUTS, { backlight: buildBacklight, gatefold: buildGatefold, tracklist: buildTracklist, waveform: buildWaveform, longexposure: buildLongExposure });

  /* ---------- Tiles in the Style panel ---------- */
  const { art, hold } = window.spKit.eleventh;
  const levels = (n, seed) => { const d = dice(seed); return Array.from({ length: n }, (_, i) => clampN((0.3 + 0.5 * Math.abs(Math.sin(i * 0.23 + 0.6))) * (0.6 + d() * 0.6), 0.12, 1)); };
  const ups = (list, from, to, gap, base, h) => { let d = ''; for (let i = from; i < to; i++) d += `M${((i + 0.5) * gap).toFixed(1)} ${base}v${(-list[i] * h).toFixed(1)}`; return d; };
  art('backlight', (a) => a.prepend(hold('g', hold('cv'))));
  art('gatefold', (a) => { const c = a.querySelector('.c'); a.prepend(hold('cv')); c?.append(hold('l', hold(''), hold(''), hold(''), hold(''))); c?.lastElementChild.previousElementSibling?.classList.add('key'); });
  art('tracklist', (a) => { a.prepend(hold('h', hold('cv'), hold('t', hold(''), hold('')))); a.querySelector('.c')?.prepend(hold('e', hold(''), hold(''), hold(''))); });
  art('waveform', (a) => { const l = levels(36, 5), s = drawing('0 0 144 24', { d: ups(l, 0, 15, 4, 24, 22), class: 'on' }, { d: ups(l, 15, 36, 4, 24, 22) }); a.prepend(hold('cv')); a.append(hold('wf', s)); });
  art('longexposure', (a) => a.prepend(hold('b'), hold('cv')));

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
    longexposure: look([0, 5.2, 0], (o) => {
      const { x, p, v, rows, area } = o, z = 4.2 * p, l = area.l, t = rows[0].top - 5 * p, wide = o.W - l - z - 0.4 * p, cv = streaks(edgeOf(false), { words: 0.9, fg: v('--fg', '#FFFFFF'), unlit: v('--unlit', '#C2C2CB'), bg: o.bg, seed: o.st.plan.seed });
      x.save(); x.imageSmoothingEnabled = true; x.drawImage(cv, l + z - 1, t, wide, z); x.restore(); coverAt(o, l, t, z); o.say();
    }),
  };
})();

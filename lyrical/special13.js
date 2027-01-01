/* Lyrical: the last ten of the twenty-nine Special styles of 1 Jan 2027 (the others are in special11.js, where the rules are,
   and special12.js):

   - Scan: the song's own code beside the line, for a phone to read: it opens the song on Spotify.
   - Venn diagram: what comes before, what comes after, and the word they share.
   - Pulse: a heart monitor, with a beat for every word.
   - Streak: a square for every word of the song, filled in as it is sung.
   - Word cloud: the words the song says most, the larger the more often, lit when one of them is sung.
   - Morse: the line comes over the wire: its code runs past on a paper tape.
   - Daylight: the line is a day: the sun goes over it from the first word to the last.
   - Moon: new as the line starts, full as it ends.
   - Planets: a phrase to each planet, going out from the sun.
   - Garden: a flower comes up for every word. In place of Envelopes (Miguel, 1 Jan 2027, 22:07).

   Everything runs on the song clock, only opacity, transform and one-off changes of colour are animated, and with reduced
   motion, battery saver or untimed lyrics the finished line is shown, still. Looks, clocks and tiles in special13.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, LATIN, room, turn, split, icon, hash, pictureFor, lineFont } = window.spKit;
  const { weak, longest, seedOf, follows, keep, clamped, hide } = window.spKit.fifth;
  const { px, EASY, inner, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns, tell, faces, note, largest, inside, within, whole } = window.spKit.ninth;
  const end = (toks) => toks[toks.length - 1].next;

  /* ---------- Scan ---------- */
  let codeOf = { url: '', d: '', n: 0 }, asked = false;
  function songCode() {   // the code as one drawing; null until qr.js is here, or when the song has no address
    const url = spotifyLink(player.item);
    if (!url) return null;
    if (codeOf.url === url) return codeOf;
    if (!window.QR) {
      if (!asked) { asked = true; const s = el('script'); s.src = '/lyrical/qr.js?v=1'; s.addEventListener('load', () => invalidate()); s.addEventListener('error', () => { asked = false; }); document.head.append(s); }
      return null;
    }
    const m = window.QR.matrix(url); let d = '';
    m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let k = x; while (k < r.length && r[k]) k++; d += `M${x} ${y}h${k - x}v1h${x - k}z`; x = k; } });   // runs of dark squares, so no hairlines between them
    return (codeOf = { url, d, n: m.length });
  }
  function buildScan(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'scan'), g = room(tall ? 0.9 : 0.9, 1), { W, H } = g, free = g.bottom - g.top, D = tall ? Math.min(W * 0.66, free * 0.44) : Math.min(free * 0.7, W * 0.34), code = songCode();
    const card = deco('div', 'qs-c'), beam = el('i', 'qs-b'), s = clampN(D * 0.062, 13, 24);
    if (tall) box.classList.add('tall');
    box.style.cssText = `width:${px(g.bw)};top:${px(g.mid)};--d:${px(D)};font-size:${px(s)}`;
    const face = el('span', 'qs-f');
    if (code) { const q = svgEl('svg', { viewBox: `-3 -3 ${code.n + 6} ${code.n + 6}`, focusable: 'false', 'shape-rendering': 'crispEdges' }); q.append(svgEl('path', { d: code.d })); face.append(q); } else face.append(icon((toks.find((t) => t.pic) || {}).pic?.id || 'music-notes', 'qs-i'));
    card.append(el('i', 'qs-k'), face, beam, label('qs-t', code ? 'Scan for this song' : songName()));
    if (!text) cur.dataset.song = songName();
    box.append(card, cur); write(cur, toks); markBacking('scan');
    fillFit(cur, tall ? g.bw : g.bw - D * 1.32, tall ? free - D * 1.34 : free * 0.84, Math.min(H * 0.11, W * (tall ? 0.092 : 0.062)) * size, 15);
    const Y = (k) => `translateY(${px(D * (0.03 + 0.94 * k))})`;
    beam.style.transform = Y(1);
    if (!text || !fx) { beam.style.opacity = 0; return; }
    light(toks, fx);
    track(beam, [{ at: 0, transform: Y(0), opacity: 1 }, { at: Math.max(1, Math.min(fx.dur - 2, end(toks))), transform: Y(1), opacity: 1, easing: 'step-end' }, { at: Math.max(2, Math.min(fx.dur - 1, end(toks) + 1)), transform: Y(1), opacity: 0 }], fx.start);
  }

  /* ---------- Venn diagram ---------- */
  function buildVenn(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'venn'), g = room(tall ? 0.94 : 0.94, 1), { W, H } = g, free = (g.bottom - g.top) * Math.min(1, 0.97), OV = 0.42, k = 2 - OV, D = tall ? Math.min(g.bw, free / k) : Math.min(free, g.bw / k);
    // The word they share: a strong one near the middle, with a picture if it can be.
    const n = toks.length, all = toks.reduce((a, t) => a + t.n, 0); let mid = n === 1 ? 0 : -1, best = Infinity, run = 0;
    if (n > 2) toks.forEach((t, i) => { const a = run, b = all - run - t.n; run += t.n; if (!i || i === n - 1) return; const c = Math.abs(a - b) / all + (weak(t) ? 0.5 : 0) + (t.pic ? -0.25 : 0) + Math.max(0, t.n - 8) * 0.2 + (t.glue || toks[i + 1].glue ? 1 : 0); if (c < best) { best = c; mid = i; } });
    const parts = n === 1 ? [[], toks, []] : mid < 0 ? [[toks[0]], [], [toks[1]]] : [toks.slice(0, mid), [toks[mid]], toks.slice(mid + 1)];
    const one = el('i', 've-c a'), two = el('i', 've-c b'), lens = el('i', 've-l'), cut = el('i', 've-x'), draw = hide(el('div', 've-d'));
    if (tall) box.classList.add('tall');
    box.style.cssText = `width:${px(tall ? D : D * k)};height:${px(tall ? D * k : D)};top:${px(g.mid)};--d:${px(D)}`;
    lens.append(cut); const on = [one, lens, two].map((e) => { const o = e === lens ? cut : el('i', 've-on'); if (e !== lens) e.append(o); return o; });
    draw.append(one, two, lens); if (rtl) box.classList.add('back');
    box.append(draw, cur);
    parts.forEach((p, i) => {
      if (!p.length) return;
      const c = el('span', 've-t ' + 'lmr'[i]); if (cur.childNodes.length) cur.append(' ');
      if (i === 1 && p[0].pic && text) { p[0].art = icon(p[0].pic.id, 've-i'); c.append(p[0].art); }
      write(c, p, i !== 1); cur.append(c); p.c = c;
    });
    if (!text) { cur.firstElementChild.dataset.song = songName(); }
    markBacking('venn'); whole(cur, toks, 12);
    const live = parts.filter((p) => p.length), lim = (p) => (p === parts[1] ? (tall ? 0.38 : 0.62) : tall ? 0.42 : 0.66) * D;
    largest((z) => { cur.style.fontSize = px(z); }, () => live.every((p) => within(p.c, p) && p.c.offsetHeight <= lim(p)), Math.min(D * 0.124, H * 0.1, W * (tall ? 0.094 : 0.058)) * size, 12);
    if (!text) { on.forEach((e) => { e.style.opacity = 0; }); return; }
    if (!fx) return;
    light(toks, fx);
    const from = [parts[0][0] || toks[0], parts[1][0] || toks.at(-1), parts[2][0] || toks.at(-1)];
    on.forEach((e, i) => { show(e, from[i].at, fx, 260); });
    const t = parts[1][0]; if (t?.art) { turn(t.art, 'var(--unlit)', 'var(--k0, var(--cur))', t.at, fx.start); pop(t.art, t.at, t.next, fx); }
  }

  /* ---------- Pulse ---------- */
  function buildPulse(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'pulse'), g = room(tall ? 0.9 : 0.86, 1), { W, H } = g, free = g.bottom - g.top, h = clampN(H * (tall ? 0.24 : short ? 0.3 : 0.32), 74, 420), foot = Math.max(10, H * (tall ? 0.12 : 0.05)), D = fx ? fx.dur : Math.max(1, end(toks)), s = clampN(h * 0.13, 14, 40);
    const scope = deco('div', 'pu-s'), win = el('i', 'pu-w'), hold = el('i', 'pu-h'), dot = el('i', 'pu-o'), heart = el('span', 'pu-k'), rate = el('span', 's9-turns'), read = deco('div', 'pu-r');
    scope.dir = 'ltr'; scope.style.cssText = `height:${px(h)};bottom:${px(foot)};--cell:${px(Math.max(14, h / 9))};font-size:${px(s)}`;
    const X = (ms) => clampN(ms / D, 0, 1) * W, y0 = h * 0.64, pts = [[0, y0]], seed = seedOf(text);
    const even = !Number.isFinite(D) || !toks.every((t) => Number.isFinite(t.at) && Number.isFinite(t.next)), N = toks.length;   // words without times: beats at even steps
    if (text) toks.forEach((t, i) => {   // a beat: a small wave, the spike, and a wider wave after it
      const x = even ? (W * (i + 0.3)) / N : X(t.at), w = clampN((even ? (W * (i + 1.3)) / N : X(t.next)) - x, W * 0.012, W * 0.085), a = h * (0.26 + Math.min(0.26, t.n * 0.032) + hash(seed, i) * 0.04) * (weak(t) ? 0.66 : 1), put = (k, v) => pts.push([x + w * k, y0 - v]);
      if (x > pts.at(-1)[0] + 0.5) pts.push([x, y0]);
      put(0.12, a); put(0.24, -a * 0.34); put(0.34, 0); put(0.5, 0); put(0.62, a * 0.16); put(0.76, 0); t.peak = [x + w * 0.12, y0 - a];
    });
    pts.push([W, y0]);
    const d = 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L'), trace = (c) => { const q = drawing(`0 0 ${W.toFixed(0)} ${h.toFixed(0)}`, d); q.setAttribute('class', c); q.style.cssText = `width:${px(W)};height:${px(h)}`; return q; };
    hold.append(trace('pu-l')); win.append(hold); scope.append(trace('pu-d'), win);
    toks.forEach((t) => { if (!t.pic || !text) return; const e = icon(t.pic.id, 'pu-i'), z = s * 1.5; e.style.cssText = `left:${px(clampN(t.peak[0] - z / 2, 8, W - z - 8))};top:${px(Math.max(2, t.peak[1] - z * 1.16))};width:${px(z)};height:${px(z)}`; scope.append(e); t.mark = e; });
    scope.append(dot); heart.append(drawing('0 0 24 24', 'M12 20.500S3.500 15.400 3.500 9.300A4.700 4.700 0 0 1 12 6.700a4.700 4.700 0 0 1 8.500 2.600c0 6.100-8.500 11.200-8.500 11.200z'));
    read.append(heart, rate); read.style.fontSize = px(s);
    if (!text) cur.dataset.song = songName();
    box.append(cur, scope, read); write(cur, toks, false); markBacking('pulse');
    const top = free - h - foot - s * 1.6 + H - g.bottom;
    fillFit(cur, g.bw, Math.max(50, top * 0.94), Math.min(H * 0.12, W * (tall ? 0.094 : 0.07)) * size, 15);
    cur.style.top = px(g.top + top / 2); read.style.bottom = px(foot + h + s * 0.2);
    const bpm = toks.map((t) => String(clampN(Math.round(60000 / Math.max(300, t.next - t.at)), 30, 200)));
    turns(tell(rate, text && view.synced ? [[0, bpm[0]], ...toks.slice(1).map((t, i) => [t.at, bpm[i + 1]])] : [[0, '0']]), fx);
    const T = (x, y) => `translate(${px(x)}, ${px(y)})`;
    if (!text) { win.style.opacity = 0; dot.style.transform = T(0, y0); dot.style.opacity = 0; return; }
    if (!fx) { dot.style.opacity = 0; return; }
    light(toks, fx);
    track(win, [{ at: 0, transform: `translateX(${px(-W)})` }, { at: D, transform: 'translateX(0px)' }], fx.start);
    track(hold, [{ at: 0, transform: `translateX(${px(W)})` }, { at: D, transform: 'translateX(0px)' }], fx.start);
    track(dot, pts.map(([x, y]) => ({ at: (x / W) * D, transform: T(x, y) })), fx.start);
    toks.forEach((t) => { if (t.mark) { turn(t.mark, 'var(--unlit)', 'var(--k0)', t.at, fx.start); pop(t.mark, t.at, t.next, fx); } });
    track(heart, toks.flatMap((t) => { const ms = Math.min(300, t.next - t.at - 1); return ms < 40 ? [] : [{ at: t.at, transform: 'scale(1)', easing: 'ease-out' }, { at: t.at + ms * 0.35, transform: 'scale(1.22)', easing: 'ease-in' }, { at: t.at + ms, transform: 'scale(1)' }]; }).concat({ at: fx.dur, transform: 'scale(1)' }), fx.start);
  }

  /* ---------- Streak ---------- */
  const wordsIn = (s) => (s || '').split(/\s+/).filter(Boolean);
  const levelOf = (n) => (n <= 3 ? 0 : n <= 5 ? 1 : n <= 7 ? 2 : 3);
  function buildStreak(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'streak'), g = room(tall ? 0.9 : 0.86, 0.96), { W, H } = g, wide = Math.min(W * (tall ? 0.9 : 0.86), H * 1.7), s = clampN(Math.min(H * 0.028, W * 0.034), 12, 24);
    const before = view.lines.slice(0, Math.max(0, view.idx)).filter((l) => l.text !== '♪').flatMap((l) => wordsIn(l.text)), mine = text ? toks : [], after = view.lines.slice(view.idx + 1).filter((l) => l.text !== '♪').flatMap((l) => wordsIn(l.text)), N = Math.max(1, before.length + mine.length + after.length);
    const area = wide * (g.bh * (short ? 0.34 : tall ? 0.34 : 0.4)), cell = clampN(Math.sqrt(area / N), 7, tall ? 30 : 46), rows = Math.max(3, Math.min(tall ? 14 : 9, Math.floor((area / wide) / cell))), cols = Math.ceil(N / rows), c = Math.min(cell, wide / cols), q = c * 0.8, r = (c * 0.18).toFixed(1);
    const grid = deco('div', 'sk-g'), spot = (i) => [Math.floor(i / rows) * c, (i % rows) * c], sq = (i) => { const [x, y] = spot(i); return `M${(x + +r).toFixed(1)} ${y.toFixed(1)}h${(q - 2 * r).toFixed(1)}a${r} ${r} 0 0 1 ${r} ${r}v${(q - 2 * r).toFixed(1)}a${r} ${r} 0 0 1-${r} ${r}h-${(q - 2 * r).toFixed(1)}a${r} ${r} 0 0 1-${r}-${r}v-${(q - 2 * r).toFixed(1)}a${r} ${r} 0 0 1 ${r}-${r}z`; };
    const gw = cols * c - (c - q), gh = Math.min(N, rows) * c - (c - q), paths = ['', '', '', '', ''];
    for (let i = 0; i < N; i++) { const l = i < before.length ? levelOf(graphemes(inner(before[i])).length) + 1 : 0; paths[l] += sq(i); }
    grid.append(drawing(`0 0 ${gw.toFixed(1)} ${gh.toFixed(1)}`, ...paths.map((d, i) => ({ d, class: 'sk-' + i }))));
    grid.style.cssText = `width:${px(gw)};height:${px(gh)}`;
    mine.forEach((t, i) => { const e = el('i', 'sk-w'), [x, y] = spot(before.length + i); e.style.cssText = `left:${px(x)};top:${px(y)};width:${px(q)};height:${px(q)};border-radius:${r}px;background:var(--l${levelOf(t.n) + 1})`; if (t.pic && q > 13) { e.append(icon(t.pic.id, 'sk-i')); e.style.background = 'var(--k0)'; } grid.append(e); t.sq = e; });
    const count = el('span', 's9-turns'), key = el('span', 'sk-k'), head = deco('div', 'sk-h', count, key); key.append(label('', 'Less'), ...[0, 1, 2, 3, 4].map((i) => { const e = el('i'); e.style.background = `var(--l${i})`; return e; }), label('', 'More'));
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)};font-size:${px(s)}`;
    if (!text) cur.dataset.song = songName();
    if (rtl) box.classList.add('back');
    const hold = el('div', 'sk-b'); hold.append(head, grid); box.append(cur, hold); head.style.width = px(Math.max(gw, Math.min(wide, s * 20)));
    write(cur, toks, false); markBacking('streak');
    fillFit(cur, wide, Math.max(50, g.bh - hold.offsetHeight - s * 2.4), Math.min(H * 0.115, W * (tall ? 0.092 : 0.068)) * size, 15);
    const say = (n) => `${n} of ${N} words`;
    turns(tell(count, [[0, say(before.length)], ...mine.map((t, i) => [t.at, say(before.length + i + 1)])]), fx);
    if (!text || !fx) return;
    light(toks, fx);
    mine.forEach((t) => { show(t.sq, t.at, fx); pop(t.sq, t.at, t.next, fx, 0.3); });
  }

  /* ---------- Word cloud ---------- */
  let cloud = { key: '' };
  const pen = document.createElement('canvas').getContext('2d');
  /* Where the song's words go: the one sung most in the middle, the others round it, each in the first free place out along a
     flat spiral. Worked out once for a song, a screen and a font. */
  function cloudOf(view, font, W, H) {
    const key = [player.trackId, view.lines.length, font.family, font.weight, Math.round(W), Math.round(H), document.fonts.status].join('|');
    if (cloud.key === key) return cloud;
    const n = new Map();
    for (const l of view.lines) for (const q of wordsIn(l.text)) { const w = inner(q), low = w.toLowerCase(), g = graphemes(w).length; if (g < 3 || g > 13 || weak({ text: w }) || !/\p{L}/u.test(w)) continue; const e = n.get(low) || { low, w: low, n: 0, g }; if (w === q && w[0] !== low[0] && e.n === 0) e.w = low; e.n++; n.set(low, e); }
    const list = [...n.values()].sort((a, b) => b.n - a.n || b.g - a.g).slice(0, W > H ? 34 : 24), most = list[0]?.n || 1, out = [], F = 40;
    list.forEach((e, i) => {
      const z = F * (0.44 + 0.56 * Math.pow(e.n / most, 0.62)) * (most === 1 ? 1 - i * 0.014 : 1); pen.font = `${font.weight} ${z}px ${font.family}`;
      const w = pen.measureText(e.w).width + z * 0.34, h = z * 1.12, flat = W / H;
      for (let a = 0; a < 90; a += 0.16) { const d = a * 3.1, x = Math.cos(a) * d * Math.sqrt(flat) - w / 2, y = (Math.sin(a) * d) / Math.sqrt(flat) - h / 2; if (!out.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y)) { out.push({ ...e, z, x, y, w, h }); break; } }
    });
    const l = Math.min(0, ...out.map((o) => o.x)), t = Math.min(0, ...out.map((o) => o.y)), R = Math.max(1, ...out.map((o) => o.x + o.w)), B = Math.max(1, ...out.map((o) => o.y + o.h)), k = Math.min(W / (R - l), H / (B - t), 2.4);
    return (cloud = { key, W: (R - l) * k, H: (B - t) * k, words: out.map((o) => ({ ...o, z: o.z * k, x: (o.x - l) * k, y: (o.y - t) * k, w: o.w * k, h: o.h * k })) });
  }
  function buildCloud(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'wordcloud'), g = room(tall ? 0.92 : 0.86, 0.98), { W, H } = g, bed = deco('div', 'wc-b');
    box.append(bed, cur);
    if (!text) cur.dataset.song = songName();
    write(cur, toks, false); markBacking('wordcloud');
    const c = cloudOf(view, lineFont(cur), W * (tall ? 0.92 : 0.8), g.bh * (short ? 0.44 : 0.54)), at = new Map();
    box.style.cssText = `width:${px(g.bw)};top:${px(g.mid)}`;
    if (c.words.length > 3) { bed.style.cssText = `width:${px(c.W)};height:${px(c.H)}`; c.words.forEach((o) => { const e = label('wc-w', o.w0 || o.low); e.style.cssText = `left:${px(o.x)};top:${px(o.y)};width:${px(o.w)};height:${px(o.h)};font-size:${px(o.z)}`; bed.append(e); at.set(o.low, e); }); } else bed.remove();
    fillFit(cur, g.bw, Math.max(50, g.bh - (bed.isConnected ? c.H + H * 0.05 : 0)), Math.min(H * 0.098, W * (tall ? 0.09 : 0.06)) * size, 15);
    if (!text) return;
    const seen = new Set();
    toks.forEach((t) => {
      const e = at.get(inner(t.text).toLowerCase()); if (!e || seen.has(e)) { if (fx) turn(t.el, 'var(--unlit)', e ? 'var(--k0)' : 'var(--cur)', t.at, fx.start); else if (e) t.el.style.color = 'var(--k0)'; return; }
      seen.add(e); e.classList.add('on');
      if (!fx) { t.el.style.color = e.style.color = 'var(--k0)'; return; }
      turn(t.el, 'var(--unlit)', 'var(--k0)', t.at, fx.start); turn(e, 'var(--ctx-far)', 'var(--k0)', t.at, fx.start);
      timeline.add(e, [{ transform: 'none' }, { transform: 'scale(1.14)', offset: 0.4 }, { transform: 'none' }], { delay: t.at, duration: clamped(t, 320), easing: 'ease-out' }, fx.start);
    });
  }

  /* ---------- Morse ---------- */
  const CODE = Object.fromEntries('a.- b-... c-.-. d-.. e. f..-. g--. h.... i.. j.--- k-.- l.-.. m-- n-. o--- p.--. q--.- r.-. s... t- u..- v...- w.-- x-..- y-.-- z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----.'.split(' ').map((s) => [s[0], s.slice(1)]));
  function buildMorse(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'morse'), g = room(tall ? 0.9 : 0.86, 1), { W, H } = g, h = clampN(H * (tall ? 0.13 : 0.17), 60, 190), foot = H * (short ? 0.06 : tall ? 0.2 : 0.13), tape = deco('div', 'mo-t'), strip = el('div', 'mo-s'), s = clampN(h * 0.19, 13, 30);
    tape.dir = 'ltr'; tape.style.cssText = `height:${px(h)};bottom:${px(foot)};font-size:${px(s)}`;
    const code = (t) => (JOINED_(t.text) ? [] : [...inner(t.text).normalize('NFD').toLowerCase()].map((c) => CODE[c]).filter(Boolean)), list = toks.map((t) => ({ t, code: text ? code(t) : [] }));
    const units = list.reduce((n, q) => n + q.code.reduce((m, c) => m + 3 + [...c].reduce((a, x) => a + (x === '-' ? 4 : 2), 0), 7), 0), u = clampN(Math.min(h * 0.072, 9000 / Math.max(1, units)), 2.6, 13), head = W * (tall ? 0.34 : 0.3), y = h * 0.4; let x = 0, d = '';
    pen.font = `650 ${s}px ${lineFont(cur).family}`;
    list.forEach((q) => {
      q.x = x; let at = x + u / 2;
      q.code.forEach((c) => { for (const k of c) { const w = k === '-' ? 2 * u : 0; d += `M${at.toFixed(1)} ${y.toFixed(1)}h${w ? w.toFixed(1) : '.01'}`; at += w + 2 * u; } at += 2 * u; });
      const wide = Math.max(at - x, pen.measureText(text ? q.t.text : '').width + u * 2); q.w = wide; x += wide + 5 * u;
      const b = label('mo-w', text ? q.t.text : ''); b.style.left = px(q.x); strip.append(b); q.b = b;
    });
    const all = Math.max(1, x), svg = drawing(`0 0 ${all.toFixed(1)} ${h.toFixed(1)}`, d || 'M0 0'); svg.style.cssText = `width:${px(all)};height:${px(h)};stroke-width:${px(u)}`; strip.prepend(svg);
    const mark = deco('i', 'mo-h'); mark.style.left = px(head); tape.append(strip, mark);
    if (!text) cur.dataset.song = songName();
    box.append(cur, tape); write(cur, toks); markBacking('morse');
    const top = H - foot - h - g.top - s;
    fillFit(cur, g.bw, Math.max(50, top * 0.94), Math.min(H * 0.125, W * (tall ? 0.096 : 0.072)) * size, 15);
    cur.style.top = px(g.top + top / 2);
    const X = (v) => `translateX(${px(head - v)})`, last = list.at(-1);
    strip.style.transform = X(last.x + last.w);
    if (!text) { strip.style.opacity = 0; return; }
    if (!fx) { strip.style.transform = `translateX(${px(Math.max(W * 0.05, (W - all) / 2))})`; mark.style.opacity = 0; return; }
    light(toks, fx);
    const f = [{ at: 0, transform: X(-Math.min(W * 0.1, toks[0].at * 0.2)) }];
    list.forEach((q, i) => { f.push({ at: Math.max(1, q.t.at), transform: X(q.x) }); if (i === list.length - 1) f.push({ at: Math.min(fx.dur, q.t.next), transform: X(q.x + q.w) }); });
    track(strip, f, fx.start);
  }
  const JOINED_ = (s) => window.spKit.JOINED.test(s);

  /* ---------- Daylight ---------- */
  function buildDaylight(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'daylight'), g = room(1, 1), { W, H } = g, w = place(view), free = g.bottom - g.top, rx = Math.min(W * (tall ? 0.4 : 0.38), H * 0.9), z = clampN(Math.min(H * 0.15, W * 0.17), 44, 150), ry = tall ? Math.min(rx * 0.86, free * 0.34) : Math.min(free - z * 0.5 - H * 0.1, rx * 0.86), s = clampN(H * 0.028, 13, 24);
    const sky = deco('div', 'dy-s'), sun = el('i', 'dy-o'), face = el('span', 'dy-f'), pics = faces(face, icon('sun', 's9-p'), toks), way = rtl ? -1 : 1, n = tall ? 21 : 33, land = tall ? g.top + z * 0.5 + ry + (free - ry - z) * 0.1 : g.top + z * 0.5 + ry;
    const at = (k) => { const a = Math.PI * (1 - k); return [W / 2 + way * rx * Math.cos(a), land - ry * Math.sin(a)]; }, T = (k) => { const [x, y] = at(k); return `translate(${px(x)}, ${px(y)})`; };
    box.style.setProperty('--z', px(z)); sky.style.fontSize = px(s);
    const dots = Array.from({ length: n }, (_, i) => { const e = el('i', 'dy-d'), on = el('i'); e.style.transform = T(i / (n - 1)); e.append(on); sky.append(e); return on; });
    const ground = el('i', 'dy-h'), from = label('dy-a', text && view.synced ? mins(w.start) : ''), to = label('dy-b', text && view.synced && fx ? mins(w.start + fx.dur) : '');
    ground.style.cssText = `top:${px(land)};left:${px(W / 2 - rx * 1.16)};width:${px(rx * 2.32)}`; from.style.cssText = `top:${px(land)};left:${px(at(0)[0])}`; to.style.cssText = `top:${px(land)};left:${px(at(1)[0])}`;
    sun.append(el('i', 'dy-g'), face); sky.append(ground, from, to, sun); box.append(sky, cur);
    if (!text) cur.dataset.song = songName();
    write(cur, toks, false); markBacking('daylight');
    const wide = tall ? W * 0.9 : rx * 1.44, room4 = tall ? g.bottom - land - s * 2.6 : ry * 0.72;
    fillFit(cur, wide, Math.max(50, room4), Math.min(H * 0.108, W * (tall ? 0.094 : 0.062)) * size, 14);
    cur.style.top = px(tall ? land + s * 2.4 + Math.min(room4, cur.offsetHeight * 1.5) / 2 : land - ry * 0.05 - Math.max(cur.offsetHeight / 2 + s * 0.6, ry * 0.36));
    turns(pics, fx, true);
    sun.style.transform = T(text ? 1 : 0.5);
    if (!text) { dots.forEach((e) => { e.style.opacity = 0; }); return; }
    if (!fx) { sun.style.transform = T(0.5); dots.forEach((e, i) => { if (i > n / 2) e.style.opacity = 0; }); return; }
    light(toks, fx);
    const D = Math.max(1, Math.min(fx.dur, end(toks)));
    track(sun, Array.from({ length: 41 }, (_, i) => ({ at: (D * i) / 40, transform: T(i / 40) })), fx.start);
    dots.forEach((e, i) => show(e, (D * i) / (n - 1), fx));
  }

  /* ---------- Moon ---------- */
  const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon'];
  function buildMoon(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'moon'), g = room(tall ? 0.9 : 0.86, 1), { W, H } = g, free = g.bottom - g.top, D = tall ? Math.min(W * 0.6, free * 0.38) : Math.min(free * (short ? 0.9 : 0.5), W * 0.3), s = clampN(D * 0.064, 13, 24);
    const moon = deco('div', 'mn-m'), part = (c) => el('i', c), glow = part('mn-g'), half = part('mn-r'), dark = part('mn-e off'), lit = part('mn-e on'), say = deco('div', 'mn-p s9-turns'), stars = deco('div', 'mn-s');
    const d = Array.from({ length: 26 }, (_, i) => { const x = hash(77, i) * 100, y = hash(78, i) * 100, r = 0.06 + hash(79, i) * 0.1; return `M${x.toFixed(1)} ${y.toFixed(1)}h.01`; });
    if (short && !tall) box.classList.add('side');
    stars.append(drawing('0 0 100 100', ...d.map((q, i) => ({ d: q, 'stroke-width': (1.4 + (i % 3) * 0.9).toFixed(1), 'vector-effect': 'non-scaling-stroke' })))); stars.firstChild.setAttribute('preserveAspectRatio', 'none');
    const disc = el('span', 'mn-d'); disc.append(half, dark, lit, drawing('0 0 100 100', 'M30 26a9 9 0 1 0 .1 0z', 'M58 18a5 5 0 1 0 .1 0z', 'M66 44a11 11 0 1 0 .1 0z', 'M36 58a7 7 0 1 0 .1 0z', 'M52 76a6 6 0 1 0 .1 0z', 'M20 46a4 4 0 1 0 .1 0z'));
    moon.append(glow, disc);
    box.style.cssText = `--d:${px(D)};font-size:${px(s)}`;
    const col = el('div', 'mn-c'); col.style.top = px(g.mid);
    if (!text) cur.dataset.song = songName();
    const words = el('div', 'mn-t'); words.append(cur, say); col.append(moon, words); box.append(stars, col); write(cur, toks); markBacking('moon');
    fillFit(cur, short && !tall ? W * 0.9 - D * 1.2 : g.bw, short && !tall ? free * 0.7 : free - D * 1.12 - s * 3, Math.min(H * 0.108, W * (tall ? 0.094 : 0.066)) * size, 15);
    const X = (k) => `scaleX(${k})`, E = fx ? Math.max(4, Math.min(fx.dur, toks.at(-1).at + clamped(toks.at(-1), 500))) : 1;
    turns(tell(say, text ? (fx ? PHASES.map((p, i) => [i ? E * [0, 0.08, 0.44, 0.56, 0.96][i] : 0, p]) : [[0, 'Full moon']]) : [[0, 'New moon']]), fx);
    if (!text) { lit.style.transform = X(0); glow.style.opacity = 0; return; }   // dark in the breaks
    dark.style.transform = X(0);
    if (!fx) return;
    light(toks, fx);
    const steps = (f) => Array.from({ length: 9 }, (_, i) => f(i / 8));   // the edge of the shadow goes as the cosine of the moon's way round
    track(dark, steps((k) => ({ at: (E / 2) * k, transform: X(Math.cos((k * Math.PI) / 2).toFixed(4)) })), fx.start);
    track(lit, steps((k) => ({ at: E / 2 + (E / 2) * k, transform: X(Math.sin((k * Math.PI) / 2).toFixed(4)) })), fx.start);
    track(glow, [{ at: 0, opacity: 0 }, { at: E, opacity: 1 }], fx.start);
  }

  /* ---------- Planets ---------- */
  function buildPlanets(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'planets'), g = room(1, 1), { W, H } = g, free = g.bottom - g.top, seed = seedOf(text || songName()), parts = split(toks, { target: tall ? 12 : 11, max: tall ? 22 : 18, most: 4, runs: tall ? 5 : 4 }), n = parts.length, way = rtl ? -1 : 1;
    const sky = deco('div', 'ps-s'), sun = el('i', 'ps-sun'), edge = tall ? 0 : W * 0.115, gap = tall ? free * 0.02 : W * 0.018, step = tall ? Math.min((free * 0.9) / n, H * 0.19) : (W - edge - W * 0.03) / n, big = tall ? Math.min(step * 0.82, W * 0.3) : Math.min(step * 0.66, free * (short ? 0.4 : 0.42)), axis = tall ? W * 0.2 : g.top + free * (short ? 0.3 : 0.4), S = tall ? W * 0.46 : H * 0.72;
    const X = (v) => (rtl ? W - v : v), first = tall ? g.top + free * 0.06 + Math.max(0, (free * 0.9 - step * n) * 0.4) : edge, sc = tall ? [W / 2, -S * 0.25] : [X(-S * 0.36), axis];
    sun.style.cssText = `left:${px(sc[0] - S / 2)};top:${px(sc[1] - S / 2)};width:${px(S)};height:${px(S)}`; sky.append(sun); box.append(sky, cur);
    parts.forEach((p, i) => {
      const k = (seed + i * 2) % 5, d = big * [0.78, 1, 0.66, 0.9, 0.72][(seed + i * 3) % 5], at = first + step * (i + 0.5), cx = tall ? X(axis) : X(at), cy = tall ? at : axis, R = Math.hypot(cx - sc[0], cy - sc[1]), orbit = el('i', 'ps-o'), ball = el('i', 'ps-b'), on = el('i', 'ps-on'), c = el('span', 'ps-t'), t = p.find((q) => q.pic);
      orbit.style.cssText = `left:${px(sc[0] - R)};top:${px(sc[1] - R)};width:${px(R * 2)};height:${px(R * 2)}`;
      ball.style.cssText = `left:${px(cx - d / 2)};top:${px(cy - d / 2)};width:${px(d)};height:${px(d)};--k:var(--p${k})`;
      if (k === 1 || (k === 3 && !t)) ball.append(el('i', 'ps-r'));
      on.append(t ? icon(t.pic.id, 'ps-i') : el('i', 'ps-z')); ball.append(on); sky.append(orbit, ball);
      if (i) cur.append(' ');
      write(c, p, false); if (!text) c.dataset.song = songName(); cur.append(c); Object.assign(p, { c, ball, on, cx, cy });
      c.style.cssText = tall ? `top:${px(cy)};${rtl ? 'right' : 'left'}:${px(axis + big * 0.63 + W * 0.03)};width:${px(W * 0.94 - axis - big * 0.63)}` : `top:${px(axis + big * 0.5 + H * 0.045)};left:${px(cx - (step - gap) / 2)};width:${px(step - gap)}`;
    });
    if (!tall) cur.classList.add('row');
    markBacking('planets'); whole(cur, toks);
    const most = tall ? step * 0.98 : g.bottom - axis - big * 0.5 - H * 0.05;
    largest((z) => { cur.style.fontSize = px(z); }, () => parts.every((p) => within(p.c, p) && p.c.offsetHeight <= most), Math.min(H * 0.09, W * (tall ? 0.09 : 0.05)) * size, 13);
    if (!text) { parts[0].on.style.opacity = 0; return; }
    if (!fx) return;
    light(toks, fx);
    parts.forEach((p) => { show(p.on, p[0].at, fx, 200); timeline.add(p.ball, [{ transform: 'scale(0.9)' }, { transform: 'scale(1.04)', offset: 0.6 }, { transform: 'none' }], { delay: p[0].at, duration: Math.max(1, Math.min(420, fx.dur - p[0].at)), easing: 'ease-out' }, fx.start); });
  }

  /* ---------- Garden ---------- */
  const ring = (n, r, far, off = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + off) / n) * Math.PI * 2; return `M${(50 + Math.cos(a) * far - r).toFixed(1)} ${(50 + Math.sin(a) * far).toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`; }).join('');
  const BLOOMS = [   // petals, then the middle
    [ring(8, 14, 32), ring(1, 17, 0)],
    ['M16 22Q30 26 35 42Q40 20 50 10Q60 20 65 42Q70 26 84 22Q92 84 50 90Q8 84 16 22z', ''],
    [ring(5, 22, 25, 0.25), ring(1, 13, 0)],
    [ring(13, 9, 38), ring(1, 26, 0)],
    [ring(4, 25, 21, 0.5), ring(1, 11, 0)],
  ];
  const LEAF = 'M4 96Q2 30 96 6Q92 84 4 96z';
  function buildGarden(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'garden'), g = room(tall ? 0.9 : 0.86, 1), { W, H } = g, free = g.bottom - g.top, seed = seedOf(text || songName()), foot = H * (tall ? 0.11 : 0.1), n = toks.length, way = rtl ? -1 : 1;
    const P = clampN(free * (tall ? 0.36 : short ? 0.4 : 0.42), 60, 480), gap = Math.min((W * (tall ? 0.9 : 0.86)) / n, P * 0.46), z = clampN(gap * (tall ? 1.06 : 0.84), 14, P * 0.36), thick = clampN(z * 0.085, 2.5, 8);
    const bed = deco('div', 'gd-w'), soil = deco('div', 'gd-g');
    bed.style.cssText = `bottom:${px(foot)};height:${px(P)};--z:${px(z)};--t:${px(thick)}`; soil.style.cssText = `height:${px(foot)};--t:${px(thick)}`;
    if (text) toks.forEach((t, i) => {
      const k = (seed + i * 2 + (i >> 2)) % 5, h = (P - z * 1.15) * (0.5 + 0.5 * ((((i * 3 + seed) % 5) / 4) * 0.72 + hash(seed, i) * 0.28)), x = W / 2 + way * (i - (n - 1) / 2) * gap, plant = el('i', 'gd-p'), head = el('i', 'gd-b'), dot = el('i', 'gd-d');
      plant.style.cssText = `left:${px(x)};height:${px(h)};--k:var(--p${k})`; dot.style.left = px(x);
      const leaves = [0.34, 0.56].map((at, j) => { const l = el('i', 'gd-l' + ((i + j) % 2 ? ' l' : '')); l.style.bottom = (at * 100).toFixed(0) + '%'; l.append(drawing('0 0 100 100', LEAF)); return l; });
      if (t.pic) head.append(icon(t.pic.id, 'gd-i')); else head.append(drawing('0 0 100 100', { d: BLOOMS[k][0], class: 'gd-e' }, { d: BLOOMS[k][1] || 'M0 0', class: 'gd-m' }));
      plant.append(el('i', 'gd-s'), ...leaves, head); bed.append(plant); soil.append(dot); t.plant = { plant, head, leaves, h };
    });
    if (!text) cur.dataset.song = songName();
    box.append(cur, bed, soil); write(cur, toks, false); markBacking('garden');
    const top = (text ? H - foot - P - H * 0.02 : H - foot - P * 0.3) - g.top;
    fillFit(cur, g.bw, Math.max(50, top * 0.94), Math.min(H * 0.12, W * (tall ? 0.096 : 0.07)) * size, 15);
    cur.style.top = px(g.top + top / 2);
    if (!text || !fx) return;
    light(toks, fx);
    toks.forEach((t) => {   // up out of the ground, then the leaves and the flower open
      const { plant, head, leaves, h } = t.plant, ms = Math.max(1, Math.min(clampN((t.next - t.at) * 1.1, 260, 760), fx.dur - t.at)), grow = (e, from, a, b, easing = 'cubic-bezier(0.2, 0.8, 0.3, 1)') => timeline.add(e, [{ transform: from }, { transform: 'none' }], { delay: t.at + ms * a, duration: Math.max(1, ms * (b - a)), easing }, fx.start);
      grow(plant, `translateY(${px(h + z)})`, 0, 0.72); leaves.forEach((l, j) => grow(l, 'scale(0)', 0.3 + j * 0.16, 0.8 + j * 0.16)); grow(head, 'scale(0.16)', 0.36, 1, 'cubic-bezier(0.3, 1.5, 0.5, 1)');
    });
  }

  Object.assign(LAYOUTS, { scan: buildScan, venn: buildVenn, pulse: buildPulse, streak: buildStreak, wordcloud: buildCloud, morse: buildMorse, daylight: buildDaylight, moon: buildMoon, planets: buildPlanets, garden: buildGarden });
  window.spKit.thirteenth = { CODE, levelOf, songCode, cloudOf, BLOOMS, LEAF };

  /* ---------- Pictures in the Style panel ---------- */
  const { art, pic, hold, last } = window.spKit.eleventh;
  art('scan', (a) => a.prepend(hold('', drawing('-1 -1 13 13', 'M0 0h4v4H0zM7 0h4v4H7zM0 7h4v4H0zM5 1h1v2H5zM5 5h2v1H5zM8 5h1v2H8zM10 5h1v1h-1zM1 5h2v1H1zM6 7h1v2H6zM8 8h2v1H8zM10 9h1v2h-1zM6 10h2v1H6z'))));
  art('venn', (a) => a.prepend(hold('')));
  art('pulse', (a) => { const s = drawing('0 0 207 42', 'M0 27H20l5-17 6 24 5-7h14q5-7 10 0h12l5-21 6 29 5-8h12q5-7 10 0h22', 'M137 27h8l5-16 6 23 5-7h12q5-7 10 0h24'); s.setAttribute('preserveAspectRatio', 'none'); s.append(svgEl('circle', { cx: 137, cy: 27, r: 4 })); a.append(hold('', s)); });
  art('streak', (a) => a.append(hold('', ...Array.from({ length: 33 }, (_, i) => { const e = hold(''); if (i < 20) e.style.background = `var(--l${1 + ((i * 7 + (i >> 2)) % 4)})`; return e; }))));
  art('wordcloud', (a) => a.prepend(hold('', ...[['rain', 14, 14, 13], ['city', 118, 10, 15], ['dance', 148, 32, 12], ['night', 8, 66, 15], ['stars', 62, 80, 12], ['heart', 124, 74, 16], ['door', 72, 12, 11], ['fire', 6, 40, 12]].map(([t, x, y, z]) => { const e = hold(''); e.dataset.t = t; e.style.cssText = `left:${x}px;top:${y}px;font-size:${z}px`; return e; }))));
  art('morse', (a) => { const s = drawing('0 0 207 26', 'M8 13h9M24 13h.01M32 13h.01M48 13h.01M56 13h9M74 13h9M100 13h9M118 13h.01M126 13h9M148 13h.01M156 13h.01M164 13h.01M180 13h9M197 13h9'); s.setAttribute('preserveAspectRatio', 'xMinYMid slice'); a.append(hold('', s)); });
  art('daylight', (a) => { const s = drawing('0 0 207 100', 'M28 84A76 66 0 0 1 140 27', 'M14 86h179'); s.append(svgEl('circle', { cx: 148, cy: 32, r: 11 })); a.prepend(hold('', s)); });
  art('garden', (a) => { const s = drawing('0 0 207 56'), put = (x, h, k) => { const f = svgEl('g', { transform: `translate(${x - 11} ${56 - h - 11}) scale(0.22)`, style: `fill:var(--p${k})` }); f.append(svgEl('path', { d: BLOOMS[k][0] }), svgEl('path', { d: BLOOMS[k][1] || 'M0 0', class: 'm' })); s.append(svgEl('path', { d: `M${x} 56v${-h}`, class: 's' }), f); }; [[34, 30, 0], [66, 42, 1], [98, 26, 2], [130, 38, 3], [162, 20, 4]].forEach((q) => put(...q)); a.append(hold('', s)); });
})();

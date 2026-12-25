/* Lyrical: ten more Special styles (24 Dec 2026, Miguel: "add ten more special styles").

   - Carousel: the words stand round a drum, which turns to bring the one being sung to the front.
   - Concertina: rows as wide as the screen. The row being sung stretches tall and squashes the others.
   - Extrude: each word pushes out of the page into a solid block as it is sung.
   - Slice: every word is cut into slanted strips that have slipped; they slide back into line as it is sung.
   - Stripes: three stripes race out of each row to both edges of the screen while it is sung.
   - Corner: the line painted round the corner of a building; the view leans to the wall being sung.
   - Gravity: when a line is over its words fall, and four lines pile up at the bottom before the floor lets go.
   - Word search: the words are hidden in a letter grid, and each is ringed as it is sung.
   - Blueprint: outlined letters on squared paper, coloured in as they are sung, with their real width written under them.
   - Confetti: this website's own specks burst from behind each word.

   As in special2.js: the whole line is on screen from its first moment, words still to come are at 5:1 or more, nothing
   moves once the line is over, and with reduced motion, battery saver or untimed lyrics the line is shown finished and
   still. Copies of a word (Extrude's block, Slice's strips, Blueprint's colour) are drawn from data-t by CSS, so the
   text is in the page once.

   Uses window.spKit (special.js, special2.js) and lyrical.js's page globals. Names are in STYLES (lyrical.js), colours and
   sizes in index.html ("the third ten"), clocks in clock.js, lyric cards in share.js. */
(() => {
  'use strict';
  const { el, svgEl, wordsOf, track, clampN, JOINED, EASE, LATIN, RTL, begin, chop, room, evenRows, rowWidth, ink, lineFont, writeRow, breakRow, turn, boxIn } = window.spKit;
  const px = (v) => v.toFixed(1) + 'px';
  const move = (x, y) => `translate(${px(x)}, ${px(y)})`;
  const NONE = 'none';

  /* ---------- Shared: a line in even rows, all one size, as large as fits ---------- */
  /* Writes the words into `wall` and places the rows. Lengths ending in "em" are in letters' sizes, the rest in px.
     gap: between words (em). air: between rows (em). foot: px kept free under every row. cap: largest size, as a share of the
     screen's height. Each row comes back with y (its baseline), top and bottom (of its letters) and w. */
  function rowsIn(wall, toks, { g, most = 1, f, gap = 0.28, air = 0.18, cap = 0.42, foot = 0, bw = g.bw, bh = g.bh, mid = g.mid, layout, most1 = 14 }) {
    const one = writeRow(wall, toks, 'x3');
    wall.style.setProperty('--gap', gap + 'em');
    one.style.fontSize = '100px';
    if (layout) {   // before measuring: words in brackets are smaller, and so are the copies drawn of them
      markBacking(layout);
      toks.forEach((t) => { if (t.el.querySelector('.bv')) { t.el.textContent = t.text; t.el.classList.add('bv'); } });
    }
    const ws = toks.map((t) => t.el.getBoundingClientRect().width / 100), n = toks.length;
    let up = 0, down = 0.04;
    toks.forEach((t) => { t.shown = f.upper ? t.text.toUpperCase() : t.text; const m = ink(t.shown, f.family, f.weight); t.up = m.up; t.down = m.down; up = Math.max(up, m.up); down = Math.max(down, m.down); });
    const base = ink('H', f.family, f.weight).base, lead = up + down + air;
    let best = null;
    for (let k = 1; k <= Math.min(n, most1); k++) {
      const cuts = evenRows(ws, k, gap), z = Math.min(bw / Math.max(...cuts.map((c) => rowWidth(ws, c, gap))), (bh - foot * k) / (k * lead - air), g.H * cap * currentScale * most);
      if (!best || z > best.z * 1.01) best = { cuts, z };
    }
    const els = breakRow(wall, one, toks, best.cuts, 'x3');
    let z = Math.max(8, best.z);
    els.forEach((r) => { r.style.fontSize = z + 'px'; });
    const wide = Math.max(...els.map((r) => r.scrollWidth));   // fonts drawn relatively wider when small
    if (wide > bw + 0.5) { z *= bw / wide; els.forEach((r) => { r.style.fontSize = z + 'px'; }); }
    const step = lead * z + foot, tall = step * els.length - air * z, y0 = mid - tall / 2 + up * z;
    const rows = els.map((e, i) => {
      const part = toks.slice(...best.cuts[i]), y = y0 + i * step;
      e.style.top = px(y - base * z);
      part.forEach((t) => { t.row = i; });
      return { el: e, toks: part, y, top: y - up * z, bottom: y + down * z, w: e.scrollWidth };
    });
    return { rows, z, up, down, base, air: air * z };
  }
  function pack(view, layout, o = {}) {
    const b = begin(view, layout), g = room(o.w || 0.88, o.h || 0.84), wall = el('div', 'x3-wall');
    b.cur.append(wall);
    const f = lineFont(b.cur);
    return { ...b, g, wall, f, idle: !b.text, ...rowsIn(wall, b.toks, { ...o, ...(o.at ? o.at(g) : {}), g, f, most: b.most, layout }) };
  }
  /* Words take their colours: to come, being sung, sung. */
  function sing(toks, fx, pick = (t) => t.el) {
    toks.forEach((t, i) => {
      turn(pick(t), 'var(--unlit)', 'var(--cur)', t.at, fx.start);
      if (i + 1 < toks.length) turn(pick(t), 'var(--cur)', 'var(--fg)', toks[i + 1].at, fx.start, true);
    });
  }
  const copy = (t, cls) => { const e = el('i', cls); e.dataset.t = t.text; e.setAttribute('aria-hidden', 'true'); return e; };
  const layer = (cls) => { const e = el('div', cls); e.setAttribute('aria-hidden', 'true'); return e; };
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // the same everywhere, every time

  /* ---------- Carousel ---------- */
  function buildCarousel(view) {
    const { cur, toks, g, wall, rows, z, up, down, base, air, fx, idle } = pack(view, 'carousel', { w: 0.78, h: 0.72, gap: 0.3, air: 0.24, cap: 0.27 });
    if (idle) return;
    const S = stage.getBoundingClientRect(), widest = Math.max(...rows.map((r) => r.w)), pad = air * 0.9, y1 = rows[0].top - g.mid - pad, y2 = rows[rows.length - 1].bottom - g.mid + pad;
    const R = Math.max(widest / 1.04, g.W * 0.34), tall = y2 - y1, P = Math.max(R * 1.7, tall * 1.6), side = Math.acos(R / (R + P)), tilt = 0.2 * Math.min(1, (R * 1.7) / tall), sin = Math.sin(tilt), cos = Math.cos(tilt);
    toks.forEach((t) => { const b = boxIn(t.el, S); t.a = ((b.l + b.r) / 2 - g.W / 2) / R; t.w = b.w; });
    cur.classList.add('round');   // the words leave their rows only now that they have been measured
    cur.style.perspective = px(P);
    cur.style.perspectiveOrigin = `50% ${px(g.mid)}`;
    Object.assign(wall.style, { left: '50%', right: 'auto', top: px(g.mid), width: 0, height: 0, transform: `translateY(${px(-R * sin)}) translateZ(${px(-R)}) rotateX(${-tilt}rad)` });
    const half = (up - down) * z * 0.5;   // from the baseline up to the middle of the letters
    rows.forEach((r) => {
      const y = r.y - half - g.mid, turnTo = (a) => `translateY(${px(y)}) rotateY(${(-a).toFixed(4)}rad)`;
      Object.assign(r.el.style, { left: 0, top: 0, transform: turnTo(0) });
      r.toks.forEach((t) => { t.el.style.transform = `rotateY(${t.a.toFixed(4)}rad) translateZ(${px(R)}) translate(${px(-t.w / 2)}, ${px(half - base * z)})`; });
      if (!fx) return;
      // The row turns to each word in turn and, when the next row takes over, back to its middle.
      const first = r.toks[0], last = r.toks[r.toks.length - 1], path = [];
      const go = (from, to, at, T) => path.push({ at, transform: turnTo(from), easing: EASE }, { at: at + T, transform: turnTo(to) });
      if (first === toks[0]) path.push({ at: 0, transform: turnTo(first.a) });
      else go(0, first.a, first.at, Math.max(1, Math.min(420, first.next - first.at)));
      r.toks.slice(1).forEach((t, i) => go(r.toks[i].a, t.a, t.at, Math.max(1, Math.min(420, t.next - t.at))));
      if (last !== toks[toks.length - 1]) go(last.a, 0, last.next, Math.max(1, Math.min(520, fx.dur - last.next)));
      if (path.length < 2) path.push({ ...path[0], at: 1 });
      track(r.el, path, fx.start);
    });
    // Turned to its first or last word a row reaches further to one side: the whole drum is made smaller if that is off the
    // screen. A word is flat, so its ends stand a little proud of the drum.
    const X = (a, w) => Math.abs(R * Math.sin(a) + w * Math.cos(a)) * P / (P + R - R * Math.cos(a) + w * Math.sin(a));
    const reach = Math.max(...rows.map((r) => Math.max(...r.toks.flatMap((c) => r.toks.map((t) => Math.max(X(t.a - c.a, t.w / 2), X(t.a - c.a, -t.w / 2)))))));
    // The drum: its top edge all the way round, its bottom edge in front, and its two sides, where the surface turns away.
    const at = (a, y) => {
      const z0 = R * Math.cos(a), Y = y * cos + z0 * sin - R * sin, k = P / (P + R + y * sin - z0 * cos);
      return `${(g.W / 2 + R * Math.sin(a) * k).toFixed(1)} ${(g.mid + Y * k).toFixed(1)}`;
    };
    const arc = (y, a, b) => Array.from({ length: 49 }, (_, i) => at(a + ((b - a) * i) / 48, y));
    const rim = svgEl('svg', { class: 'cr-drum', 'aria-hidden': 'true' });
    const yOf = (p) => +p.split(' ')[1], fit = Math.min(1, (g.W / 2 - 12) / reach, (g.mid - g.top) / (g.mid - Math.min(yOf(at(0, y1)), yOf(at(side, y1)))), (g.bottom - g.mid) / (Math.max(yOf(at(0, y2)), yOf(at(side, y2))) - g.mid));
    if (fit < 1) { cur.style.transformOrigin = `50% ${px(g.mid)}`; cur.style.scale = fit.toFixed(4); }
    if (yOf(at(Math.PI, y1)) < yOf(at(0, y1))) rim.append(svgEl('path', { class: 'far', d: 'M' + arc(y1, side, Math.PI * 2 - side).join('L') }));   // seen from above; from below, the drum itself hides it
    rim.append(svgEl('path', { d: 'M' + [...arc(y1, -side, side), ...arc(y2, side, -side)].join('L') + 'Z' }));
    cur.prepend(rim);
    if (fx) sing(toks, fx);
  }

  /* ---------- Concertina ---------- */
  const CGAP = 0.22;
  function buildConcertina(view) {
    const { cur, toks, most, fx, text } = begin(view, 'concertina'), g = room(0.93, 0.92), wall = el('div', 'x3-wall');
    cur.append(wall);
    const one = writeRow(wall, toks, 'x3');
    wall.style.setProperty('--gap', CGAP + 'em');
    one.style.fontSize = '100px';
    markBacking('concertina');
    const f = lineFont(cur), ws = toks.map((t) => t.el.getBoundingClientRect().width / 100), n = toks.length, base = ink('H', f.family, f.weight).base;
    toks.forEach((t) => { const m = ink(f.upper ? t.text.toUpperCase() : t.text, f.family, f.weight); t.up = m.up; t.down = m.down; });
    const gap = Math.max(5, g.H * 0.014);
    let best = null;
    for (let k = Math.min(2, n); k <= Math.min(n, 12); k++) {   // as many rows as fill the height with the least stretching
      const rows = evenRows(ws, k, CGAP).map((c) => {
        const part = toks.slice(...c), z = Math.min(g.bw / rowWidth(ws, c, CGAP), g.H * 0.62 * currentScale * most), up = Math.max(...part.map((t) => t.up)), down = Math.max(...part.map((t) => t.down));
        return { c, z, up, down, h: (up + down) * z };
      });
      const free = g.bh - gap * (k - 1), tall = rows.reduce((s, r) => s + r.h, 0), zs = rows.map((r) => r.z);
      const score = -Math.abs(Math.log(free / tall)) - 0.22 * Math.log(Math.max(...zs) / Math.min(...zs));
      if (!best || score > best.score) best = { rows, free, tall, score };
    }
    const { rows, free, tall } = best, els = breakRow(wall, one, toks, rows.map((r) => r.c), 'x3');
    rows.forEach((r, i) => {
      r.el = els[i]; r.el.style.fontSize = r.z + 'px';
      const w = r.el.scrollWidth;
      if (w > g.bw + 0.5) { r.h *= g.bw / w; r.z *= g.bw / w; r.el.style.fontSize = r.z + 'px'; }
    });
    /* How tall each row is with row `on` stretched (-1: all alike): 2.7 times as much as the rest, within what still reads. */
    const shape = (on) => {
      const even = clampN(free / tall, 0.5, 1.7);
      if (on < 0) return place(rows.map(() => even));
      const mine = rows[on].h, rest = tall - mine;
      if (!rest) return place([clampN(free / mine, 0.5, 2.2)]);
      let low = free / (tall + 1.7 * mine), high = low * 2.7;
      if (low < 0.46) { low = 0.46; high = Math.max(0.6, (free - low * rest) / mine); }
      if (high > 2.5) { high = 2.5; low = Math.min(1.5, (free - high * mine) / rest); }
      return place(rows.map((_, i) => (i === on ? high : low)));
    };
    const place = (k) => {
      let y = g.mid - (rows.reduce((s, r, i) => s + r.h * k[i], 0) + gap * (rows.length - 1)) / 2;
      return rows.map((r, i) => { const top = y; y += r.h * k[i] + gap; return `translateY(${px(top - (base - r.up) * r.z * k[i])}) scaleY(${k[i].toFixed(4)})`; });
    };
    const rest = shape(-1);
    rows.forEach((r, i) => { r.el.style.transform = rest[i]; });
    if (!text || !fx) return;
    const starts = rows.map((r) => toks[r.c[0]].at), T = (i) => Math.max(1, Math.min(380, (i + 1 < rows.length ? starts[i + 1] : fx.dur) - starts[i]));
    const states = rows.map((_, i) => shape(i));
    rows.forEach((r, i) => {
      const path = [];
      if (rows.length === 1) path.push({ at: starts[0], transform: place([0.42])[0], easing: EASE }, { at: starts[0] + T(0), transform: states[0][0] });
      else states.forEach((s, q) => path.push({ at: starts[q], transform: (q ? states[q - 1] : rest)[i], easing: EASE }, { at: starts[q] + T(q), transform: s[i] }));
      track(r.el, path, fx.start);
    });
    sing(toks, fx);
  }

  /* ---------- Extrude ---------- */
  function buildExtrude(view) {
    const { toks, z, fx, idle } = pack(view, 'extrude', { at: (q) => ({ bh: Math.min(q.bh, q.bottom - q.top - Math.min(44, q.H * 0.045)) }), w: 0.84, h: 0.8, gap: 0.34, air: 0.3, cap: 0.4 });
    if (idle) return;
    const deep = clampN(z * 0.17, 7, 44), part = deep / 3, steps = Math.max(2, Math.ceil(part / 1.4));   // px the block goes back, right and down; its three parts; steps of a pixel and a half look solid
    const solid = (n) => Array.from({ length: steps }, (_, i) => { const d = px(((i + 1) * part) / steps); return `${d} ${d} 0 var(--so${n})`; }).join(',');
    toks.forEach((t) => {
      const front = el('span', 'ex-f');
      front.append(...t.el.childNodes);
      const block = [3, 2, 1].map((n) => { const b = copy(t, 'ex-b'); b.style.textShadow = solid(n); b.style.color = `var(--so${n})`; return b; });
      t.el.append(...block, front);
      t.front = front;
      const away = -deep / 2;   // the word comes forward by half of the depth, the block goes back by the rest
      block.forEach((b, i) => {
        const to = move(away + part * (2 - i), away + part * (2 - i));
        if (!fx) { b.style.transform = to; return; }
        timeline.add(b, [{ opacity: 0, transform: NONE }, { opacity: 1, transform: NONE, offset: 0.01, easing: EASE }, { opacity: 1, transform: to }], { delay: t.at, duration: Math.max(1, Math.min(260, t.next - t.at)) }, fx.start);
      });
      if (!fx) { front.style.transform = move(away, away); return; }
      timeline.add(front, [{ transform: NONE }, { transform: move(away, away) }], { delay: t.at, duration: Math.max(1, Math.min(260, t.next - t.at)), easing: EASE }, fx.start);
    });
    if (fx) sing(toks, fx, (t) => t.front);
  }

  /* ---------- Slice ---------- */
  const SLANT = -0.13, SLIP = [0.07, -0.06, 0.015];   // the cuts climb to the right; how far each set of strips has slipped along them (em)
  function buildSlice(view) {
    const { toks, z, up, base, down, fx, idle } = pack(view, 'slice', { w: 0.84, h: 0.8, gap: 0.36, air: 0.22, cap: 0.42 });
    if (idle) return;
    const bands = z > 84 ? 5 : 4, band = ((up + down) * z) / bands, slit = clampN(z * 0.014, 1, 3), over = z * 0.4, len = Math.hypot(1, SLANT), ws = toks.map((t) => t.el.getBoundingClientRect().width);   // all measured before anything is added
    toks.forEach((t, k) => {
      const w = ws[k], top = (base - up) * z, rise = Math.abs(SLANT) * (w / 2 + over), sets = ['', '', ''];
      for (let b = Math.floor(-rise / band); b * band < (up + down) * z + rise; b++) {   // strip b, wider than the word at both ends, its cuts half a slit in
        const y = (x, d) => (top + (b + d) * band + (d ? -slit / 2 : slit / 2) + SLANT * (x - w / 2)).toFixed(1), l = -over, r = w + over;
        sets[((b % 3) + 3) % 3] += `M${l.toFixed(1)} ${y(l, 0)}L${r.toFixed(1)} ${y(r, 0)}L${r.toFixed(1)} ${y(r, 1)}L${l.toFixed(1)} ${y(l, 1)}Z`;
      }
      const whole = el('span', 'sl-t');
      whole.append(...t.el.childNodes);
      whole.style.clipPath = `path("${sets.join('')}")`;
      t.el.append(whole);
      if (!fx) return;
      const T = Math.max(1, Math.min(230, t.next - t.at));
      sets.forEach((d, i) => {
        const s = copy(t, 'sl-s'), slip = SLIP[i] * z;
        s.style.clipPath = `path("${d}")`;
        t.el.append(s);
        timeline.add(s, [{ transform: move(slip / len, (slip * SLANT) / len), opacity: 1, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' }, { transform: NONE, opacity: 1, offset: 0.995 }, { transform: NONE, opacity: 0 }], { delay: t.at, duration: T }, fx.start);
      });
      timeline.add(whole, [{ webkitTextFillColor: 'transparent' }, { webkitTextFillColor: 'currentcolor' }], { delay: t.at + T - 1, duration: 1 }, fx.start);   // back to the word itself once its strips are in line
    });
    if (fx) sing(toks, fx);
  }

  /* ---------- Stripes ---------- */
  const LEAN = [-0.5, 0.55, -0.15, 0.6, -0.6, 0.2, -0.35, 0.45];   // where each row stands, as shares of the room beside it
  function buildStripes(view) {
    const { cur, g, wall, rows, z, up, f, fx, idle, toks } = pack(view, 'stripes', { w: 0.74, h: 0.78, gap: 0.28, air: 0.3, cap: 0.34 });
    if (idle) return;
    const tall = Math.min(up, ink('H', f.family, f.weight).up) * z, back = layer('st-back'), pad = z * 0.22;
    rows.forEach((r, i) => {
      const lean = rows.length === 1 ? 0 : LEAN[i % 8] * Math.max(0, (g.W - r.w) / 2 - pad - 24), mid = g.W / 2 + lean, bar = tall / 3;
      r.el.style.left = px(mid);
      const from = r.toks[0].at, last = r.toks[r.toks.length - 1], to = Math.max(from + 1, Math.min(last.next, fx ? fx.dur : Infinity));
      const near = Math.min(0.9, (r.w / 2) / Math.max(mid, g.W - mid));   // already as wide as the words, so they show at once
      for (let k = 0; k < 3; k++) {
        const s = el('i', 'st-bar');
        Object.assign(s.style, { top: px(r.y - tall + bar * k), height: px(bar + 0.5), background: `var(--s${k + 1})`, transformOrigin: `${px(mid)} 50%` });
        back.append(s);
        if (fx) timeline.add(s, [{ transform: `scaleX(${near.toFixed(3)})`, opacity: 0 }, { transform: `scaleX(${near.toFixed(3)})`, opacity: 1, offset: 0.001 }, { transform: NONE, opacity: 1 }], { delay: from, duration: Math.max(1, (to - from) * [0.72, 1, 0.52][k]), easing: 'cubic-bezier(0.25, 0.6, 0.45, 1)' }, fx.start);
      }
      const plate = el('i', 'st-plate');
      Object.assign(plate.style, { left: px(mid - r.w / 2 - pad), width: px(r.w + pad * 2), top: px(r.y - tall - 2), height: px(tall + 4) });
      back.append(plate);
    });
    cur.insertBefore(back, wall);
    if (fx) sing(toks, fx);
  }

  /* ---------- Corner ---------- */
  function buildCorner(view) {
    const { cur, toks: words, most, fx, text } = begin(view, 'corner'), g = room(0.96, 0.8), wall = el('div', 'x3-wall');
    let toks = words;
    toks = chop(toks, 16);   // a very long word takes more than one wall
    if (toks.length === 1 && text && !JOINED.test(text) && toks[0].n > 1) toks = chop(toks, Math.ceil(toks[0].n / 2));   // one word goes round the corner itself
    cur.append(wall);
    const one = writeRow(wall, toks, 'x3'), GAP = 0.26, AWAY = 0.2;   // AWAY: from the corner to the first letter, em (less where the corner is inside a word)
    wall.style.setProperty('--gap', GAP + 'em');
    one.style.fontSize = '100px';
    markBacking('corner');
    const f = lineFont(cur), n = toks.length, ws = toks.map((t) => t.el.getBoundingClientRect().width / 100);
    let up = 0, down = 0.04;
    toks.forEach((t) => { const m = ink(f.upper ? t.text.toUpperCase() : t.text, f.family, f.weight); up = Math.max(up, m.up); down = Math.max(down, m.down); });
    const base = ink('H', f.family, f.weight).base, lead = up + down + 0.26;
    // The walls stand at 38 degrees either side and the view leans 5; a wall is used as far as it stays on screen.
    const ANG = 0.66, SWAY = fx ? 0.085 : 0, P = Math.max(g.W, g.H * 0.8) * 1.15, B = g.bw / 2;
    const reach = (B * P) / (P * Math.cos(ANG - SWAY) - B * Math.sin(ANG - SWAY));
    let best = null;
    for (let m = Math.min(2, n); m <= Math.min(18, n); m++) {   // m pieces of wall, two to a row
      const k = Math.ceil(m / 2), cuts = evenRows(ws, m, GAP), z = Math.min(reach / (Math.max(...cuts.map((c) => rowWidth(ws, c, GAP))) + AWAY), g.bh / (k * lead - 0.26), g.H * 0.4 * currentScale * most);
      if (!best || z > best.z * (m % 2 ? 1.06 : 1.01)) best = { cuts, z, k };   // both walls full, unless leaving one empty helps
    }
    const { cuts, k } = best, els = breakRow(wall, one, toks, cuts, 'x3'), z = best.z, step = lead * z, y0 = -(step * k - 0.26 * z) / 2 + up * z;
    cur.style.perspective = px(P);
    cur.style.perspectiveOrigin = `50% ${px(g.mid)}`;
    Object.assign(wall.style, { left: '50%', right: 'auto', top: px(g.mid), width: 0, height: 0 });
    els.forEach((e) => { e.style.fontSize = z + 'px'; });
    // A right-to-left line starts on the right-hand wall.
    const rtl = cur.dir === 'rtl', cells = els.map((e, i) => ({ e, left: n > 1 && (i % 2 === 0) !== rtl, w: e.scrollWidth, row: n < 2 ? 0 : i >> 1, from: toks[cuts[i][0]].at, away: (toks[cuts[i | 1]?.[0]]?.glue ? 0.05 : AWAY) * z }));
    cells.forEach((c) => {
      const fit = Math.min(1, reach / (c.w + c.away)), x = c.left ? -(c.w * fit + c.away) : c.away, y = y0 + c.row * step - base * z * fit;
      Object.assign(c.e.style, { left: 0, top: 0, transform: `rotateY(${c.left ? -ANG : ANG}rad) translate(${px(x)}, ${px(y)})` + (fit < 1 ? ` scale(${fit.toFixed(3)})` : '') });
    });
    // The courses of the walls: a line between rows, and on past them. Each is a thin strip of its own, as a whole wall in one
    // piece costs four times as much to turn. As long as the screen shows, and
    // enough of them for the far end, where they close up.
    const half = g.W / 2 + 4, far = (half * P) / (P * Math.cos(ANG + SWAY) - half * Math.sin(ANG + SWAY)), tall = g.H * 0.85, every = Math.ceil((tall * 2) / step / 16), courses = [];
    for (let y = ((y0 - up * z - 0.13 * z) % (step * every)) - Math.ceil(tall / step / every) * step * every; y < tall; y += step * every) {
      if (y < -tall) continue;
      for (const a of [ANG, Math.PI - ANG]) {   // both start at the corner: drawn towards it, Chrome sometimes left the last part out
        const c = layer('cn-wall');
        Object.assign(c.style, { left: 0, width: px(far), transformOrigin: '0 0', transform: `translateY(${px(y)}) rotateY(${a}rad)` });
        courses.push(c);
      }
    }
    wall.prepend(...courses);
    if (!fx) return;
    const lean = (c) => `rotateY(${(c.left ? SWAY : -SWAY).toFixed(3)}rad)`, path = [{ at: 0, transform: lean(cells[0]) }];
    cells.slice(1).forEach((c, i) => { const next = cells[i + 2]?.from ?? fx.dur; path.push({ at: c.from, transform: lean(cells[i]), easing: 'cubic-bezier(0.35, 0, 0.2, 1)' }, { at: c.from + Math.max(1, Math.min(620, next - c.from)), transform: lean(c) }); });
    if (path.length > 1) track(wall, path, fx.start); else wall.style.transform = lean(cells[0]);
    sing(toks, fx);
  }

  /* ---------- Gravity ---------- */
  const FOUR = 4;   // lines to a heap
  let heapMemo = { key: '' };
  document.fonts.addEventListener('loadingdone', () => { heapMemo = { key: '' }; });   // measured again in the real font
  /* Where the words of these lines come to rest: dropped one after another onto what is already there, each in the lowest
     of a few places, tipped by what it lands on. Always the same for the same song, screen and font. */
  function heapOf(words, W, high, f, size, key) {
    if (heapMemo.key === key) return heapMemo;
    const pen = document.createElement('canvas').getContext('2d'), COL = 6, cols = Math.ceil(W / COL);
    pen.font = `${f.weight} 100px ${f.family}`;
    const lines = words().map((l) => l.map(({ text }) => ({ text, w: pen.measureText(text).width / 100 })));
    let out;
    for (let z = size; z > 7; z *= 0.9) {
      const sky = new Array(cols).fill(0);
      let top = 0;
      out = lines.map((line, li) => line.map((t, i) => {
        const w = Math.min((t.w + 0.16) * z, W * 0.9), n = Math.max(1, Math.ceil(w / COL)), h = z * 0.86;
        let spot = null;
        for (let q = 0; q < 7; q++) {
          const a = Math.floor(hash(li * 53 + i * 7 + 3, q + t.text.length) * Math.max(1, cols - n)), third = Math.max(1, Math.floor(n / 3));
          const l = Math.max(...sky.slice(a, a + third)), r = Math.max(...sky.slice(a + n - third, a + n)), m = Math.max(...sky.slice(a, a + n));
          const lean = clampN(Math.atan2(l - r, w), -0.24, 0.24), y = Math.max((l + r) / 2, m - Math.abs(Math.sin(lean)) * w * 0.25);
          if (!spot || y < spot.y) spot = { a, y, lean };
        }
        const { a, y, lean } = spot, rot = lean + (hash(i + 11, li + 5) - 0.5) * 0.1;
        for (let c = a; c < Math.min(cols, a + n); c++) sky[c] = Math.max(sky[c], y + h - Math.sin(rot) * ((c - a) * COL - w / 2));
        const rise = Math.abs(Math.sin(rot)) * w * 0.5;
        top = Math.max(top, y + h + rise);
        const wide = (Math.cos(rot) * w + Math.abs(Math.sin(rot)) * z * 1.3) / 2 + 2;   // never over the screen's edge
        return { text: t.text, x: clampN(a * COL + w / 2, Math.min(wide, W / 2), Math.max(W - wide, W / 2)), y: y + h / 2 + rise * 0.4, rot, z, w };
      }));
      if (top <= high && !lines.some((l) => l.some((t) => (t.w + 0.16) * z > W * 0.9))) break;
    }
    heapMemo = { key, out };
    return heapMemo;
  }
  function buildGravity(view) {
    const { lines, idx } = view, H = screenH(), W = screenW(), floor = H - Math.max(10, H * 0.016), pile = clampN(H * 0.24, 60, 230);
    const at = (g) => ({ mid: (g.top + floor - pile - H * 0.03) / 2, bh: Math.min(g.bh, floor - pile - H * 0.03 - g.top) * 0.9 }), shape = { w: 0.86, h: 0.66, gap: 0.28, air: 0.2, cap: 0.3 };
    const { cur, toks, g, z, f, fx, idle } = pack(view, 'gravity', { ...shape, at });
    if (idx < 0) return;
    const bits = (i) => chop(wordsOf(view, i), Math.max(12, Math.floor(W / 14)));   // a line's words, as begin() cuts them
    const S = stage.getBoundingClientRect(), first = idx - (idx % FOUR), heap = layer('gv-heap');
    const size = clampN(Math.min(H * 0.068, W * 0.085) * currentScale * fontFit(), 13, 64);
    const rest = (from) => heapOf(() => lines.slice(from, from + FOUR - 1).map((_, i) => bits(from + i)), W, pile, f, size, [from, W, H, f.family, f.weight, size.toFixed(1), lines.length, lines[from]?.text].join('|')).out;
    const put = (w) => {
      const e = el('b', '', w.text);
      Object.assign(e.style, { left: px(w.x), top: px(floor - w.y), fontSize: px(w.z), rotate: w.rot.toFixed(3) + 'rad' });
      heap.append(e);
      return e;
    };
    let was = [];
    if (idx > 0 && fx && lines[idx - 1].text) {   // where the last line's words were, to fall from there
      const o = el('div', 'x3-wall'), chopped = bits(idx - 1);
      o.dir = RTL.test(lines[idx - 1].text) ? 'rtl' : 'ltr';
      cur.append(o);
      const r = rowsIn(o, chopped, { ...shape, ...at(g), g, f });
      was = chopped.map((t) => { const b = boxIn(t.el, S); return { text: t.text, x: (b.l + b.r) / 2, y: r.rows[t.row].y - r.up * r.z * 0.4, z: r.z }; });
      o.remove();
    }
    const fall = (e, w, from, i, off) => {   // straight down from its place in the line, onto the heap or through the floor
      const T = Math.max(1, Math.min(620, fx.dur * 0.55)), late = Math.min(i * 14, 130, fx.dur * 0.15), k = from ? from.z / w.z : 1, dx = from ? from.x - w.x : 0, dy = from ? from.y - (floor - w.y) : 0;
      const a = `translate(${px(dx)}, ${px(dy)}) rotate(${(-w.rot).toFixed(3)}rad) scale(${k.toFixed(3)})`;
      if (off) timeline.add(e, [{ opacity: from ? 0.3 : 1, transform: from ? a : NONE }, { opacity: from ? 0.3 : 1, transform: `translate(${px(dx * 0.3)}, ${px(H * 0.45)}) rotate(${(w.rot * 2).toFixed(3)}rad)` }], { delay: late, duration: T, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }, fx.start);
      else timeline.add(e, [{ opacity: 0.3, transform: a, easing: 'cubic-bezier(0.4, 0.1, 0.85, 0.6)' }, { opacity: 1, transform: NONE, offset: 0.7, easing: 'ease-out' }, { opacity: 1, transform: `translateY(${px(-w.z * 0.22)})`, offset: 0.84, easing: 'ease-in' }, { opacity: 1, transform: NONE }], { delay: late, duration: T }, fx.start);
    };
    if (idx > first) {
      const lying = rest(first);
      for (let l = first; l < idx; l++) lying[l - first].forEach((w, i) => { const e = put(w), a = l === idx - 1 && was[i]; if (a) fall(e, w, a, i, false); });
    } else if (fx && idx > 0) {   // the fifth line: the floor lets go of the last four
      const lying = rest(first - FOUR);
      lying.forEach((line) => line.forEach((w, i) => fall(put(w), w, null, i, true)));
      was.forEach((a, i) => { const w = { text: a.text, x: a.x, y: pile * 0.4, z: size, rot: (hash(i, 9) - 0.5) * 0.5 }; fall(put(w), w, a, i, true); });
    }
    cur.prepend(heap);
    if (!fx || idle) return;
    const ws = toks.map((t) => t.el.getBoundingClientRect().width);
    sing(toks, fx);
    toks.forEach((t, i) => {   // a word that has been sung hangs a little loose
      const w = ws[i], a = Math.min(0.055, (z * 0.17) / w) * (i % 2 ? -1 : 1);
      timeline.add(t.el, [{ transform: NONE }, { transform: `rotate(${(a * 1.5).toFixed(4)}rad)`, offset: 0.45, easing: 'ease-in-out' }, { transform: `rotate(${a.toFixed(4)}rad)` }], { delay: t.at, duration: Math.max(1, Math.min(300, t.next - t.at)), easing: 'ease-out' }, fx.start);
    });
  }

  /* ---------- Word search ---------- */
  const CONSONANTS = 'BCDFGHJKLMNPRSTVWZKXQ';   // no vowels between the words, so nothing else can be read in the grid
  function buildSearch(view) {
    const { cur, toks: whole, text, rtl, most, fx } = begin(view, 'wordsearch'), g = room(0.95, 0.96);
    const f = lineFont(cur), fit = fontFit(), toks = text ? chop(whole, Math.max(6, Math.floor(g.bw / Math.max(25, Math.min(g.H * 0.07, g.W * 0.075))))) : whole;
    const letters = toks.map((t) => (JOINED.test(t.text) ? null : graphemes(f.upper ? t.text.toUpperCase() : t.text)));
    // The largest cells with room for the line and about as many letters again.
    const mono = 0.6 * fit;   // letter size, as a share of a cell
    let s = Math.min(g.H * 0.135, g.W * 0.13) * currentScale * most, cols, high, cuts, ns;
    for (; ; s *= 0.97) {
      cols = Math.floor(g.bw / s); high = Math.floor(g.bh / s);
      ns = toks.map((t, i) => (letters[i] ? letters[i].length : Math.ceil(ink(t.text, f.family, f.weight).up ? widthIn(t.text, f) * mono + 0.4 : 2)));
      if (s <= 13) break;
      if (Math.max(...ns) + 1 > cols || high < 1) continue;
      const need = ns.reduce((a, b) => a + b + 1, 0);
      if (need > cols * high * 0.66) continue;
      let k = 1;
      for (; k <= high; k++) { cuts = evenRows(ns, Math.min(k, ns.length), 1); if (cuts.every((c) => rowWidth(ns, c, 1) <= cols - 1)) break; if (k >= ns.length) { k = high + 1; break; } }
      if (k <= high) break;
    }
    if (!cuts) { cuts = evenRows(ns, Math.min(ns.length, Math.max(1, high)), 1); cols = Math.max(cols, ...cuts.map((c) => rowWidth(ns, c, 1))); }
    const x0 = (g.W - cols * s) / 2, y0 = g.mid - (high * s) / 2, fs = s * mono, base = ink('H', f.family, f.weight).base, cap = ink('H', f.family, f.weight).up;
    const line = s / 2 + (cap * fs) / 2;   // the baseline, from a cell's top
    cur.style.setProperty('--s', px(s)); cur.style.setProperty('--fs', px(fs));
    const taken = Array.from({ length: high }, () => new Array(cols).fill(false)), words = el('div', 'ws-words'), rings = layer('ws-rings');
    const seed = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
    cuts.forEach((c, r) => {
      const row = clampN(Math.round(((r + 0.5) * high) / cuts.length - 0.5), 0, high - 1), spare = Math.max(0, cols - rowWidth(ns, c, 1)), m = c[1] - c[0];
      let col = 0, left = spare;
      for (let i = c[0]; i < c[1]; i++) {
        const t = toks[i], share = i === c[0] ? Math.round(spare * (m === 1 ? hash(seed, r + 1) : hash(seed, r + 1) * 0.6)) : Math.round((left / (c[1] - i + 0.6)) * (0.4 + hash(seed + i, r)));
        const skip = Math.min(left, share), n = ns[i];
        left -= skip; col += skip;
        const from = rtl ? cols - col - n : col, x = x0 + Math.max(0, from) * s, y = y0 + row * s;
        t.el = el('span', 'x3-w ws-w');
        if (i) words.append(t.glue ? '\u200B' : ' ');
        if (letters[i]) letters[i].forEach((_, j) => t.el.append(el('span', '', graphemes(t.text)[j] ?? letters[i][j]))); else { t.el.textContent = t.text; t.el.style.width = px(n * s); }
        Object.assign(t.el.style, { left: px(x), top: px(y + line - base * fs - (s - fs) / 2) });
        words.append(t.el);
        t.ring = el('i');
        Object.assign(t.ring.style, { left: px(x + s * 0.05), top: px(y + s * 0.08), width: px(n * s - s * 0.1), height: px(s * 0.84) });
        rings.append(t.ring);
        for (let j = 0; j < n; j++) if (taken[row][Math.max(0, from) + j] !== undefined) taken[row][Math.max(0, from) + j] = true;
        col += n + 1;
      }
    });
    // The other cells. Scripts with letters that stand alone are filled with letters of this song's; joined ones with dots.
    const plain = LATIN.test(text) || !text || !/[^\u0000-\u024F\u1E00-\u1EFF\u2000-\u206F]/.test(text), own = plain ? CONSONANTS : toks.some((t) => JOINED.test(t.text)) ? '\u00B7' : [...new Set(view.lines.map((l) => l.text).join('').match(/[\u0370-\u03FF\u0400-\u04FF\u0E01-\u0E2E\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g) || CONSONANTS)];
    const grid = svgEl('svg', { class: 'ws-fill', 'aria-hidden': 'true' });
    for (let r = 0; r < high; r++) {
      const xs = [], cs = [];
      for (let c = 0; c < cols; c++) if (!taken[r][c]) { xs.push((x0 + (c + 0.5) * s).toFixed(1)); cs.push(own[Math.floor(hash(r + 1, c + 1) * own.length)]); }
      const t = svgEl('text', { x: xs.join(' '), y: (y0 + r * s + line).toFixed(1) });
      t.textContent = cs.join('');
      grid.append(t);
    }
    grid.append(svgEl('rect', { x: x0 - s * 0.12, y: y0 - s * 0.12, width: cols * s + s * 0.24, height: high * s + s * 0.24 }));
    words.setAttribute('aria-hidden', 'true');   // cell by cell it would be spelt out: a screen reader gets the line itself
    cur.append(grid, rings, words, el('span', 'sr', text));
    if (!text) { rings.remove(); return; }
    if (!fx) return;
    toks.forEach((t, i) => timeline.add(t.ring, [{ clipPath: rtl ? 'inset(-8% -4% -8% 104%)' : 'inset(-8% 104% -8% -4%)' }, { clipPath: 'inset(-8% -4% -8% -4%)' }], { delay: t.at, duration: Math.max(1, Math.min(320, t.next - t.at)), easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, fx.start));
    sing(toks, fx);
  }
  const wpen = document.createElement('canvas').getContext('2d');
  const widthIn = (text, f) => { wpen.font = `${f.weight} 100px ${f.family}`; return wpen.measureText(text).width / 100; };   // in em

  /* ---------- Blueprint ---------- */
  function buildBlueprint(view) {
    const small = clampN(Math.min(screenH() * 0.022, screenW() * 0.032), 12, 26), { cur, g, toks, rows, wall, z, f, fx, idle } = pack(view, 'blueprint', { w: 0.84, h: 0.86, gap: 0.34, air: 0.16, cap: 0.4, foot: small * 2.1 });
    if (idle) return;
    const S = stage.getBoundingClientRect(), plan = layer('bp-plan');
    plan.style.fontSize = px(small);
    rows.forEach((r) => {   // construction lines across the sheet: the top of the letters and the line they stand on
      for (const y of [r.y - ink('H', f.family, f.weight).up * z, r.y]) { const l = el('i', 'bp-rule'); l.style.top = px(y); plan.append(l); }
    });
    const boxes = toks.map((t) => boxIn(t.el, S));   // all measured before anything is added
    toks.forEach((t, i) => {
      const b = boxes[i], r = rows[t.row], d = el('i', 'bp-dim'), n = el('b', '', String(Math.round(b.w)));   // its width as drawn, in pixels
      const wide = Math.max(b.w, small * 2.4), l = clampN((b.l + b.r) / 2 - wide / 2, 4, g.W - wide - 4);
      Object.assign(d.style, { left: px(l), width: px(wide), top: px(r.bottom + small * 0.45) });
      d.append(n);
      plan.append(d);
      t.fill = copy(t, 'bp-fill');
      t.el.append(t.fill);
      if (!fx) { d.style.visibility = i === toks.reduce((m, w, k) => (w.n > toks[m].n ? k : m), 0) ? '' : 'hidden'; return; }
      const T = Math.max(1, Math.min(360, t.next - t.at));
      timeline.add(t.fill, [{ clipPath: cur.dir === 'rtl' ? 'inset(-20% -10% -30% 110%)' : 'inset(-20% 110% -30% -10%)' }, { clipPath: 'inset(-20% -10% -30% -10%)' }], { delay: t.at, duration: T, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' }, fx.start);
      timeline.add(d, [{ clipPath: 'inset(-50% 50%)' }, { clipPath: 'inset(-50% -1%)' }], { delay: t.at, duration: Math.max(1, Math.min(240, t.next - t.at)), easing: EASE }, fx.start);
      if (i + 1 < toks.length) timeline.add(d, [{ visibility: 'visible' }, { visibility: 'hidden' }], { delay: toks[i + 1].at, duration: 1 }, fx.start);
      if (i + 1 < toks.length) turn(t.fill, 'var(--cur)', 'var(--fg)', toks[i + 1].at, fx.start);
    });
    cur.insertBefore(plan, wall);
  }

  /* ---------- Confetti ---------- */
  /* A set of specks as one drawing: short round-ended strokes, each pointing away from the middle, as on the homepage. */
  function specks(list, box, thick) {   // box: [left, top, width, height]
    const s = svgEl('svg', { viewBox: box.map((v) => v.toFixed(1)).join(' '), focusable: 'false' }), by = ['', '', '', ''];
    for (const { x, y, a, c, len } of list) by[c] += `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a) * len).toFixed(1)} ${(Math.sin(a) * len).toFixed(1)}`;
    by.forEach((d, c) => { if (d) s.append(svgEl('path', { d, class: 'c' + c, 'stroke-width': thick })); });
    return s;
  }
  function buildConfetti(view) {
    const { cur, toks, g, rows, z, up, down, fx, idle, wall } = pack(view, 'confetti', { w: 0.8, h: 0.7, gap: 0.28, air: 0.2, cap: 0.36 });
    const S = stage.getBoundingClientRect(), thick = clampN(Math.min(g.H, g.W * 1.4) * 0.0058, 2.4, 7), len = thick * 2.4;
    // The field: still, always in the same places, left out where there are words.
    const field = [], step = Math.max(26, Math.min(g.W, g.H) * 0.058), far = Math.hypot(g.W, g.H) / 2;
    for (let r = step * 2.2, n = 0; r < far; r += step * 0.92) {
      const many = Math.round((Math.PI * 2 * r) / (step * 1.7));
      for (let i = 0; i < many; i++, n++) {
        const a = ((i + hash(n, 2) * 0.8) / many) * Math.PI * 2, d = r + (hash(n, 3) - 0.5) * step * 0.8, x = Math.cos(a) * d, y = Math.sin(a) * d, X = x + g.W / 2, Y = y + g.mid;
        if (X < 6 || X > g.W - 6 || Y < 76 || Y > g.H - 6) continue;
        if (rows.some((q) => X > g.W / 2 - q.w / 2 - z * 0.35 && X < g.W / 2 + q.w / 2 + z * 0.35 && Y > q.top - z * 0.26 && Y < q.bottom + z * 0.26)) continue;
        field.push({ x, y, a, len, c: Math.floor(hash(n, 5) * 4) });
      }
    }
    const back = layer('cf-field'), art = specks(field, [-g.W / 2, -g.mid, g.W, g.H], thick);
    Object.assign(back.style, { left: 0, top: 0, width: px(g.W), height: px(g.H) });
    back.append(art);
    cur.insertBefore(back, wall);
    if (!fx || idle) return;
    const boxes = toks.map((t) => boxIn(t.el, S));   // all measured before anything is added
    toks.forEach((t, i) => {   // two rings of specks from behind each word: the near one quick, the far one further out
      const b = boxes[i], rx = b.w / 2 + z * 0.12, ry = ((up + down) * z) / 2 + z * 0.06, box = Math.max(rx, ry) + z * 0.5, T = Math.max(1, Math.min(clampN((t.next - t.at) * 1.8, 220, 640), fx.dur - t.at));   // on fast lines sooner over, so they don't pile up behind the words
      for (const ring of [0, 1]) {
        const n = 11 + ring * 3, list = Array.from({ length: n }, (_, k) => {
          const a = ((k + 0.5 * ring + hash(k + i * 17, ring + 1) * 0.5) / n) * Math.PI * 2, out = ring ? 1.16 : 1.02;
          return { x: Math.cos(a) * rx * out, y: Math.sin(a) * ry * out, a: Math.atan2(Math.sin(a) * ry, Math.cos(a) * rx), len: len * 1.5, c: (k + i + ring) % 4 };
        });
        const e = layer('cf-burst');
        Object.assign(e.style, { left: px((b.l + b.r) / 2 - box), top: px((rows[t.row].top + rows[t.row].bottom) / 2 - box), width: px(box * 2), height: px(box * 2) });
        e.append(specks(list, [-box, -box, box * 2, box * 2], thick * 1.5));
        cur.insertBefore(e, wall);
        timeline.add(e, [{ opacity: 0, transform: 'scale(0.62)' }, { opacity: 1, transform: 'scale(0.7)', offset: 0.06, easing: EASE }, { opacity: 1, transform: `scale(${ring ? 1.16 : 1.02})`, offset: 0.6, easing: 'ease-in' }, { opacity: 0, transform: `scale(${ring ? 1.24 : 1.06})` }], { delay: t.at, duration: ring ? T : T * 0.8 }, fx.start);
      }
    });
    sing(toks, fx);
  }

  Object.assign(window.spKit, { pack, sing, hash });   // for special4.js
  Object.assign(LAYOUTS, {
    carousel: buildCarousel, concertina: buildConcertina, extrude: buildExtrude, slice: buildSlice, stripes: buildStripes,
    corner: buildCorner, gravity: buildGravity, wordsearch: buildSearch, blueprint: buildBlueprint, confetti: buildConfetti,
  });
  invalidate();   // in case a line was drawn before this file arrived
})();

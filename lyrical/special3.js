/* Lyrical: three more Special styles (24 Dec 2026, Miguel: "add ten more special styles").

   - Corner: the line painted round the corner of a building; the view leans to the wall being sung.
   - Word search: the words are hidden in a letter grid, and each is ringed as it is sung.
   - Blueprint: outlined letters on squared paper, coloured in as they are sung, with their real width written under them.

   The other seven of the ten (Carousel, Concertina, Extrude, Slice, Stripes, Gravity, Confetti) were taken out the next
   day on Miguel's say, with Slab from special2.js. Their code is in the history, at 05336a0.

   As in special2.js: the whole line is on screen from its first moment, words still to come are at 5:1 or more, nothing
   moves once the line is over, and with reduced motion, battery saver or untimed lyrics the line is shown finished and
   still. Blueprint's coloured copy of a word is drawn from data-t by CSS, so the text is in the page once.

   Uses window.spKit (special.js, special2.js) and lyrical.js's page globals. Names are in STYLES (lyrical.js), colours and
   sizes in index.html ("special3.js"), clocks in clock.js, lyric cards in share.js. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, JOINED, EASE, LATIN, begin, chop, room, evenRows, rowWidth, ink, lineFont, writeRow, breakRow, turn, boxIn } = window.spKit;
  const px = (v) => v.toFixed(1) + 'px';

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

  Object.assign(window.spKit, { pack, sing, hash });   // for special4.js
  Object.assign(LAYOUTS, { corner: buildCorner, wordsearch: buildSearch, blueprint: buildBlueprint });
  invalidate();   // in case a line was drawn before this file arrived
})();

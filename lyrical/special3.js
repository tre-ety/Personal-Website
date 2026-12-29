/* Lyrical: helpers for the Special styles that set the whole line in even rows of one size (24 Dec 2026).

   - pack: begins a style's line, writes its words and places the rows (Cursors in special4.js, Metro in special5.js).
   - sing: the words' colours, to come, being sung and sung.
   - hash: a number from two others, the same everywhere and every time.

   The ten styles this file was written for are gone, on Miguel's say: Carousel, Concertina, Extrude, Slice, Stripes,
   Gravity and Confetti on 25 Dec (their code is in the history, at 05336a0), Corner, Word search and Blueprint on 29 Dec
   (at d288df3).

   Uses window.spKit (special.js, special2.js) and lyrical.js's page globals. The rows' CSS is in index.html (.x3-). */
(() => {
  'use strict';
  const { el, begin, room, evenRows, rowWidth, ink, lineFont, writeRow, breakRow, turn } = window.spKit;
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
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // the same everywhere, every time

  Object.assign(window.spKit, { pack, sing, hash });   // for special4.js and later files
})();

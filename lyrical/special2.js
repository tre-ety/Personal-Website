/* Lyrical: six more Special styles (24 Dec 2026).

   - Star map: each word is a star with its label. One star in the lyric colour travels from word to word, drawing the link.
   - Source: a code editor. The line is a string being typed, the rest of it showing as grey autocomplete.
   - Slab: a wall of capitals, every row the same width. One block of colour slides from word to word.
   - Static: big letters built from their own letters, which settle out of noise at the start of the line.
   - Mixed type: every word in another typeface, about one in three on a label.
   - Sleeve: Cover to look at, with the movements the other Special styles have in common.

   All six show the whole line from its first moment, so it can be read ahead, and mark each word as it is sung. Word times
   are estimates in most lyrics, so nothing here depends on them being exact: a word marked early or late is still readable.
   With reduced motion, battery saver or untimed lyrics, each shows the finished line, still.

   Uses special.js (window.spKit: words with their times) and lyrical.js's page globals. Names are in STYLES (lyrical.js),
   colours and sizes in index.html. */
(() => {
  'use strict';
  const { el, svgEl, wordsOf, track, clampN, moving, JOINED } = window.spKit;
  const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  const RTL = /^[^\p{L}]*[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;
  const LATIN = /^[\u0020-\u017F\u2010-\u2027\u20AC\u2122]*$/;

  /* ---------- Shared: a line as words, the space it may use, and even rows ---------- */
  function begin(view, layout) {
    resetStage(layout);
    const text = view.idx >= 0 ? view.lines[view.idx].text : '';
    const cur = el('div', 'line current ' + layout + (text ? '' : ' idle'));
    if (MARKS.test(text)) cur.classList.add('marks');
    const toks = text ? chop(wordsOf(view, view.idx), layout === 'source' ? Infinity : Math.max(12, Math.floor(screenW() / 14))) : [{ text: '♪', at: 0, next: 1, n: 1, wide: 1 }];
    const rtl = RTL.test(text);
    if (rtl) cur.dir = 'rtl';
    stage.append(cur);
    // most: how much of its usual largest size a line may have; a break's lone note is smaller than a word would be
    return { cur, toks, text, rtl, most: text ? 1 : 0.32, fx: text && moving(view) ? lineFx(view) : null };
  }
  /* A word too long to be written at a readable size on this screen, cut into pieces that follow each other. */
  function chop(toks, max) {
    return toks.flatMap((t) => {
      if (t.n <= max || JOINED.test(t.text)) return [t];
      const g = graphemes(t.text), k = Math.ceil(t.n / max), size = Math.ceil(g.length / k), step = (t.next - t.at) / k;
      return Array.from({ length: k }, (_, i) => { const p = g.slice(i * size, (i + 1) * size); return { ...t, text: p.join(''), n: p.length, glue: i > 0 || t.glue, at: t.at + i * step, next: t.at + (i + 1) * step }; });
    });
  }
  /* The lyrics area without the strip the full-screen button sits in (as #stage's padding), and what Size leaves of it. */
  function room(w, h) {
    const W = screenW(), H = screenH(), top = Math.max(76, H * 0.03), bottom = H - Math.max(28, H * 0.03), side = Math.max(14, W * 0.03);
    return { W, H, top, bottom, mid: (top + bottom) / 2, bw: Math.min(W - side * 2, W * w * currentScale), bh: Math.min(bottom - top, (bottom - top) * h * currentScale) };
  }
  /* Words cut into k rows as even in width as possible: [from, to] pairs. */
  function evenRows(ws, k, gap) {
    const n = ws.length, upTo = [0];
    ws.forEach((w, i) => upTo.push(upTo[i] + w + gap));
    const best = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(Infinity)), from = best.map(() => new Array(n + 1).fill(0));
    best[0][0] = 0;
    for (let r = 1; r <= k; r++) for (let b = r; b <= n; b++) for (let a = r - 1; a < b; a++) {
      const c = best[r - 1][a] + (upTo[b] - upTo[a] - gap) ** 2;
      if (c < best[r][b]) { best[r][b] = c; from[r][b] = a; }
    }
    const out = [];
    for (let b = n, r = k; r > 0; b = from[r][b], r--) out.unshift([from[r][b], b]);
    return out;
  }
  const rowWidth = (ws, [a, b], gap) => ws.slice(a, b).reduce((s, w) => s + w, 0) + gap * (b - a - 1);
  /* How far a text's letters reach above and below the baseline, and where the baseline is in a box one em high, all in em. */
  const pen = document.createElement('canvas').getContext('2d'), inkMemo = new Map();
  function ink(text, family, weight, italic) {
    const font = `${italic ? 'italic ' : ''}${weight} 100px ${family}`, key = font + '|' + text + '|' + document.fonts.check(font);
    if (!inkMemo.has(key)) {
      if (inkMemo.size > 600) inkMemo.clear();
      pen.font = font;
      const m = pen.measureText(text);
      inkMemo.set(key, { up: m.actualBoundingBoxAscent / 100, down: Math.max(0, m.actualBoundingBoxDescent / 100), base: 0.5 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200 });
    }
    return inkMemo.get(key);
  }
  // Before a font's stylesheet is in, fonts.check() says yes to it and the fallback font is measured: forget those sizes.
  document.fonts.addEventListener('loadingdone', () => inkMemo.clear());
  function lineFont(node) { const cs = getComputedStyle(node); return { family: cs.fontFamily, weight: cs.fontWeight, upper: cs.textTransform === 'uppercase' }; }
  /* Rows of words written into `host`, all at 100 px and hidden from nobody: what the wall styles measure from. */
  function writeRow(host, toks, cls) {
    const row = el('div', cls + '-r');
    toks.forEach((t, i) => {
      if (i) row.append(t.glue ? '\u200B' : ' ');   // for screen readers and copying; the gap itself is the row's column-gap
      t.el = el('span', cls + '-w' + (t.glue ? ' glue' : ''), t.text);
      row.append(t.el);
    });
    host.append(row);
    return row;
  }
  /* Break one measured row into the rows chosen. */
  function breakRow(host, row, toks, cuts, cls) {
    const rows = cuts.map(([a, b]) => { const r = el('div', cls + '-r'); toks.slice(a, b).forEach((t, i) => { if (i) r.append(t.glue ? '\u200B' : ' '); t.el.classList.toggle('glue', !!t.glue && i > 0); r.append(t.el); }); return r; });
    row.replaceWith(...rows.flatMap((r, i) => (i && !toks[cuts[i][0]].glue ? [' ', r] : [r])));   // a space between rows too, for copying
    return rows;
  }
  /* A colour that changes at once at a moment of the line. Later changes only hold forwards, so they don't show early. */
  const turn = (e, from, to, at, origin, later) => timeline.add(e, [{ color: from }, { color: to }], { delay: at, duration: 1, ...(later ? { fill: 'forwards' } : {}) }, origin);
  const boxIn = (e, S) => { const r = e.getBoundingClientRect(); return { l: r.left - S.left, r: r.right - S.left, t: r.top - S.top, b: r.bottom - S.top, w: r.width }; };

  /* ---------- Slab ---------- */
  const GAP = 0.24;   // between words, in em (index.html has the same)
  function buildSlab(view) {
    const { cur, toks, rtl, most, fx } = begin(view, 'slab');
    const g = room(0.86, 0.86), wall = el('div', 'slab-wall');
    cur.append(wall);
    const one = writeRow(wall, toks, 'slab');
    one.style.fontSize = '100px';
    markBacking('slab');   // before measuring: words in brackets are smaller
    const f = lineFont(cur), ws = toks.map((t) => t.el.getBoundingClientRect().width / 100);
    const tails = Math.max(0.05, ink('AGJYZ', f.family, f.weight).down);   // a comma may hang below its row; a script font's capitals get room
    toks.forEach((t) => { const m = ink(f.upper ? t.text.toUpperCase() : t.text, f.family, f.weight); t.up = m.up; t.down = LATIN.test(t.text) ? Math.min(m.down, tails) : m.down; });
    const base = ink('H', f.family, f.weight).base;
    const gaps = (rows) => rows.map((r, i) => (i ? (rows[i - 1].z + r.z) * 0.065 : 0));   // above each row, by the size of the rows it parts
    let pick = null;
    for (let k = 1; k <= Math.min(toks.length, 14); k++) {
      const rows = evenRows(ws, k, GAP).map((c) => {
        const part = toks.slice(...c);
        return { c, z: Math.min(g.bw / rowWidth(ws, c, GAP), g.H * 0.5 * currentScale * most), up: Math.max(...part.map((t) => t.up)), down: Math.max(...part.map((t) => t.down)) };
      });
      const gap = gaps(rows), tall = rows.reduce((s, r, i) => s + r.z * (r.up + r.down) + gap[i], 0), fit = Math.min(1, g.bh / tall);
      const score = Math.min(...rows.map((r) => r.z)) * fit * (tall * fit) ** 0.5;   // the smallest row counts most, then a full screen
      if (!pick || score > pick.score) pick = { rows, fit, score };
    }
    const rows = breakRow(wall, one, toks, pick.rows.map((r) => r.c), 'slab');
    pick.rows.forEach((r, i) => { r.z *= pick.fit; rows[i].style.fontSize = r.z + 'px'; });
    // Fonts drawn relatively wider when small (optical sizes): the rows are checked as they are, and even up again.
    pick.rows.forEach((r, i) => { const w = rows[i].scrollWidth, want = g.bw * pick.fit; if (w > want + 0.5) { r.z *= want / w; rows[i].style.fontSize = r.z + 'px'; } });
    const gap = gaps(pick.rows);
    let y = g.mid - pick.rows.reduce((s, r, i) => s + r.z * (r.up + r.down) + gap[i], 0) / 2;
    pick.rows.forEach((r, i) => { y += gap[i]; r.top = y; rows[i].style.top = y - (base - r.up) * r.z + 'px'; y += r.z * (r.up + r.down); r.end = y; });

    // The block: the wall again in the block's colours, shown only through a window that moves from word to word.
    const hi = wall.cloneNode(true), S = stage.getBoundingClientRect(), boxes = [];
    hi.className = 'slab-hi'; hi.setAttribute('aria-hidden', 'true');
    cur.append(hi);
    pick.rows.forEach((r, i) => toks.slice(...r.c).forEach((t) => {   // half-way into the gaps, never over the row above or below
      const b = boxIn(t.el, S), pad = Math.min(r.z * 0.065, (g.W - g.bw) / 2 - 4), over = i ? Math.min(pad, gap[i] * 0.55) : pad, under = i + 1 < pick.rows.length ? Math.min(pad, gap[i + 1] * 0.55) : pad;
      boxes.push([Math.max(0, r.top - over), Math.max(0, S.width - b.r - pad), Math.max(0, S.height - r.end - under), Math.max(0, b.l - pad)]);
    }));
    const clip = (b) => `inset(${b.map((v) => v.toFixed(1) + 'px').join(' ')})`;
    if (!fx) {   // still: the block rests on the longest word
      const k = toks.reduce((m, t, i) => (t.n > toks[m].n ? i : m), 0);
      hi.style.clipPath = cur.classList.contains('idle') ? 'inset(100% 0 0 0)' : clip(boxes[k]);
      return;
    }
    toks.forEach((t, i) => {
      turn(t.el, 'var(--unlit)', 'var(--fg)', t.at, fx.start);
      const b = boxes[i], a = i ? boxes[i - 1] : rtl ? [b[0], b[1], b[2], S.width - b[1]] : [b[0], S.width - b[3], b[2], b[3]];
      timeline.add(hi, [{ clipPath: clip(a) }, { clipPath: clip(b) }], { delay: t.at, duration: Math.max(1, Math.min(230, t.next - t.at)), easing: EASE, fill: i ? 'forwards' : 'both' }, fx.start);
    });
  }

  /* ---------- Static ---------- */
  const MONO = '"Space Mono", ui-monospace, Consolas, monospace';
  const NOISE = '01/\\|<>+=*#%&?', FRAMES = 7;
  function buildStatic(view) {
    needFonts(['mono']);
    const { cur, toks, most, fx } = begin(view, 'static');
    const g = room(0.9, 0.84), wall = el('div', 'static-wall');
    cur.append(wall);
    const one = writeRow(wall, toks, 'static');
    one.style.fontSize = '100px';
    const f = lineFont(cur), ws = toks.map((t) => t.el.getBoundingClientRect().width / 100);
    let up = 0, down = 0;
    toks.forEach((t) => { t.shown = f.upper ? t.text.toUpperCase() : t.text; const m = ink(t.shown, f.family, f.weight); t.up = m.up; t.down = m.down; up = Math.max(up, m.up); down = Math.max(down, m.down); });
    const base = ink('H', f.family, f.weight).base, lead = up + Math.max(down, 0.04) + 0.16;
    let pick = null;
    for (let k = 1; k <= Math.min(toks.length, 14); k++) {
      const cuts = evenRows(ws, k, 0.3), z = Math.min(g.bw / Math.max(...cuts.map((c) => rowWidth(ws, c, 0.3))), g.bh / (k * lead - 0.16), g.H * 0.55 * currentScale * most);
      if (!pick || z > pick.z) pick = { cuts, z };
    }
    const rows = breakRow(wall, one, toks, pick.cuts, 'static');
    let z = pick.z;
    rows.forEach((r) => { r.style.fontSize = z + 'px'; });
    const wide = Math.max(...rows.map((r) => r.scrollWidth));
    if (wide > g.bw + 0.5) { z *= g.bw / wide; rows.forEach((r) => { r.style.fontSize = z + 'px'; }); }
    // A capital is a whole number of cells high, and so is the step from row to row, so no row of cells is half on a letter.
    const capital = ink('H', f.family, f.weight).up;
    let ch, step, tall;
    for (let n = 0; n < 12; n++) {   // rounding up to whole cells can make the block taller than the room it has
      const cap = capital * z;
      ch = cap / Math.max(3, Math.round(cap / clampN(z * 0.103, 7.4, 18))); step = Math.ceil((lead * z) / ch - 0.35) * ch;
      tall = step * (rows.length - 1) + (lead - 0.16) * z;
      if (tall <= g.bottom - g.top) break;
      z *= 0.98;
    }
    rows.forEach((r) => { r.style.fontSize = z + 'px'; });
    // All but the shortest lines: letters this small lose their shape as bright cells on a dim letter, so the letter is whole.
    if (capital * z < 180) { cur.style.setProperty('--st-solid', '100%'); cur.style.setProperty('--st-cell', '62%'); }
    const first = g.mid - tall / 2 + up * z, y0 = first - Math.ceil(first / ch) * ch;   // y0: where the grid starts
    rows.forEach((r, i) => { r.y = first + i * step; r.style.top = r.y - base * z + 'px'; });   // r.y: its baseline
    if (cur.classList.contains('idle')) return;

    /* The letters as cells: each word is drawn once out of sight, and every cell of the grid it covers takes the next letter
       of its own spelling (or a lighter mark at the edges). */
    const px = ch / 1.02, cw = px * cellWidth(), q = 4, S = stage.getBoundingClientRect();
    const cols = Math.ceil(S.width / cw), all = [];
    const layer = el('div', 'static-cells');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.fontSize = px + 'px'; layer.style.lineHeight = ch + 'px';
    cur.append(layer);
    pick.cuts.forEach((c, ri) => toks.slice(...c).forEach((t) => {
      const b = boxIn(t.el, S), k0 = Math.max(0, Math.floor((b.l - z * 0.1) / cw)), k1 = Math.min(cols, Math.ceil((b.r + z * 0.1) / cw));
      const yb = (rows[ri].y - y0) / ch, r0 = Math.max(0, Math.floor(yb - (t.up * z) / ch + 0.3)), r1 = Math.ceil(yb + (t.down * z) / ch - 0.3);
      const nc = Math.max(1, k1 - k0), nr = Math.max(1, r1 - r0);
      cellPen.canvas.width = nc * q; cellPen.canvas.height = nr * q;
      cellPen.setTransform(1, 0, 0, 1, 0, 0);
      cellPen.font = `${f.weight} 100px ${f.family}`;
      cellPen.direction = RTL.test(t.text) ? 'rtl' : 'ltr'; cellPen.textAlign = 'left';
      const drawn = cellPen.measureText(t.shown).width || 1;
      cellPen.setTransform((q / cw) * (b.w / drawn), 0, 0, (q / ch) * (z / 100), (b.l / cw - k0) * q, (yb - r0) * q);
      cellPen.fillText(t.shown, 0, 0);
      const data = cellPen.getImageData(0, 0, nc * q, nr * q).data, own = /^[\u0021-\u017F]+$/.test(t.shown) ? [...t.shown] : [...'#%&@8'];
      const out = [], i = toks.indexOf(t);
      for (let r = 0; r < nr; r++) {
        let s = '', n = r * 3;
        for (let k = 0; k < nc; k++) {
          let a = 0;
          for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) a += data[((r * q + v) * nc * q + k * q + u) * 4 + 3];
          a /= 255 * q * q;
          const c1 = a > 0.5 ? own[n++ % own.length] : a > 0.3 ? ':' : a > 0.14 ? '.' : ' ';
          s += c1;
          if (c1 !== ' ' && fx) all.push({ k: k + k0, r: r + r0, c: c1, at: (i / toks.length) * 0.5 + (((k * 73 + r * 151 + i * 37) % 97) / 97) * 0.5 });
        }
        out.push(s.trimEnd());
      }
      t.cells = el('pre', '', out.join('\n'));
      t.cells.style.left = k0 * cw + 'px'; t.cells.style.top = y0 + r0 * ch + 'px';
      layer.append(t.cells);
    }));
    if (!fx) return;

    // The noise: a few finished pictures shown one after another, each with more of the letters in place. First word first.
    const T = Math.min(560, fx.dur * 0.3), box = el('div', 'static-noise'), nr = Math.ceil((S.height - y0) / ch);
    box.setAttribute('aria-hidden', 'true');
    box.style.fontSize = px + 'px'; box.style.lineHeight = ch + 'px'; box.style.top = y0 + 'px';
    for (let n = 0; n < FRAMES; n++) {
      const p = (n + 0.35) / FRAMES, set = Array.from({ length: nr }, () => []), loose = Array.from({ length: nr }, () => []);
      for (const e of all) {
        if (e.r >= nr) continue;
        if (e.at <= p) set[e.r][e.k] = e.c;
        else { const k = e.k + ((e.k * 7 + e.r * 13 + n * 5) % 9) - 4; if (k >= 0 && k < cols) loose[e.r][k] = NOISE[(e.k * 3 + e.r * 5 + n) % NOISE.length]; }
      }
      const write = (m) => m.map((r) => Array.from(r, (c) => c || ' ').join('')).join('\n'), frame = el('div');
      frame.append(el('pre', 'loose', write(loose)), el('pre', '', write(set)));
      box.append(frame);
      timeline.add(frame, [{ visibility: 'visible' }, { visibility: 'visible' }], { delay: (n / FRAMES) * T, duration: T / FRAMES, fill: 'none' }, fx.start);
    }
    stage.append(box);
    for (const e of [wall, layer]) timeline.add(e, [{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: T, fill: 'backwards' }, fx.start);
    toks.forEach((t, i) => {
      for (const e of [t.el, t.cells]) {
        turn(e, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
        if (i + 1 < toks.length) turn(e, 'var(--cur)', 'var(--fg)', toks[i + 1].at, fx.start, true);
      }
    });
  }
  const cellPen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cellWidth = () => { pen.font = `700 100px ${MONO}`; return pen.measureText('M').width / 100; };   // a cell's width, in em

  /* ---------- Mixed type ---------- */
  /* The faces take turns, starting from a place set by the line's own words, so a chorus looks the same each time it comes
     round. The first is the font picked in Style > Fonts and comes up twice; it also writes any word the others can't. */
  const FACES = [
    { mine: true, k: 0.94 }, { css: '"Playfair Display", "Fraunces", Georgia, serif', w: 700, italic: true, k: 1.1 }, { css: '"Roboto Slab", Georgia, serif', w: 700, k: 0.94 },
    { mine: true, k: 0.94 }, { css: 'Anton, "Bebas Neue", Impact, sans-serif', w: 400, upper: true, k: 1.08 }, { css: 'Caveat, "Comic Sans MS", cursive', w: 700, k: 1.3 },
    { css: '"Space Grotesk", "Inter", system-ui, sans-serif', w: 700, k: 0.98 },
  ];
  const LABELS = [0, 1, 0, 0, 2, 0, 0, 1, 0, 2, 0, 0], NUDGE = [0, 0.05, -0.04, 0.02, -0.05];
  function buildMixed(view) {
    needFonts(['robotoslab', 'anton', 'caveat', 'spacegrotesk'], true);
    const { cur, toks, text, most, fx } = begin(view, 'mixedtype');
    const g = room(0.88, 0.86), seed = [...text].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7), f = lineFont(cur), fit = fontFit();
    toks.forEach((t, i) => {
      const face = LATIN.test(t.text) ? FACES[(seed + i * 3) % 7] : FACES[0];
      const k = face.k * (face.mine ? fit : 1) * (t.n < 4 && toks.length > 1 ? 0.78 : 1) * (t.back ? 0.74 : 1);
      const shown = face.upper ? t.text.toUpperCase() : t.text;
      const m = ink(shown, face.mine ? f.family : face.css, face.mine ? f.weight : face.w, face.italic);
      Object.assign(t, { face, k, up: m.up, down: m.down, base: m.base, label: text ? LABELS[(seed + i) % 12] : 0, nudge: NUDGE[(seed + i) % 5] });
    });
    if (text && !toks.some((t) => t.label)) toks.reduce((m, t) => (t.n > m.n ? t : m)).label = 2;   // every line has at least one
    const one = writeRow(cur, toks, 'mixedtype');
    one.style.fontSize = '100px';
    toks.forEach((t) => {
      const e = t.el, { face } = t;
      e.textContent = '';
      t.bg = el('i'); t.txt = el('span', '', t.text);
      if (t.label) { e.append(t.bg); e.dataset.label = t.label; }
      e.append(t.txt);
      e.style.fontSize = t.k.toFixed(3) + 'em';
      if (!face.mine) { e.style.fontFamily = face.css; e.style.fontWeight = face.w; e.style.letterSpacing = '0'; }
      if (face.italic) e.style.fontStyle = 'italic';
      if (face.upper) e.style.textTransform = 'uppercase';
      e.style.height = (t.up + t.down).toFixed(3) + 'em';   // the letters' own height, so rows can sit close
      t.txt.style.marginTop = (-(t.base - t.up)).toFixed(3) + 'em';
      e.style.translate = `0 ${t.nudge}em`;
    });
    const ws = toks.map((t) => t.el.getBoundingClientRect().width / 100), G = 0.2, GY = 0.2;
    const tallOf = (c) => Math.max(...toks.slice(...c).map((t) => (t.up + t.down + (t.label ? 0.16 : 0)) * t.k));
    let pick = null;
    for (let k = 1; k <= Math.min(toks.length, 14); k++) {
      const cuts = evenRows(ws, k, G), widths = cuts.map((c) => rowWidth(ws, c, G)), widest = Math.max(...widths);
      const grow = widths.map((w) => Math.min(1.35, widest / w)), high = cuts.reduce((s, c, i) => s + tallOf(c) * grow[i] + GY, 0.24 - GY);   // short rows a little larger, for a tight block
      const z = Math.min(g.bw / widest, g.bh / high, g.H * 0.4 * currentScale * most);
      if (!pick || z > pick.z) pick = { cuts, grow, z };
    }
    const rows = breakRow(cur, one, toks, pick.cuts, 'mixedtype');
    let z = pick.z;
    const size = () => { rows.forEach((r, i) => { r.style.fontSize = z * pick.grow[i] + 'px'; }); cur.style.fontSize = z + 'px'; };
    size();
    for (let n = 0; n < 4; n++) {   // as drawn: optical sizes, nudges, labels
      const wide = Math.max(...rows.map((r) => r.scrollWidth)), S = stage.getBoundingClientRect(), bs = toks.map((t) => boxIn(t.label ? t.bg : t.el, S));
      const t0 = Math.min(...bs.map((b) => b.t)), t1 = Math.max(...bs.map((b) => b.b)), k = Math.min(1, g.bw / wide, (g.bottom - g.top) / (t1 - t0));
      if (k > 0.998) { if (t0 < g.top || t1 > g.bottom) cur.style.translate = `0 ${(g.mid - (t0 + t1) / 2).toFixed(1)}px`; break; }
      z *= k; size();
    }
    if (!fx) {   // still: as the line looks once it has been sung
      if (text) for (const t of toks) if (!t.label) t.txt.style.color = 'var(--fg)';
      return;
    }
    const S = stage.getBoundingClientRect(), at = toks.map((t) => boxIn(t.el, S));
    toks.forEach((t, i) => {
      const pop = clampN(1 + (2 * (Math.min(at[i].l, S.width - at[i].r) - 4)) / at[i].w, 1, 1.16);   // never past the screen's edge
      const inkOn = t.label === 1 ? 'var(--mt-a-ink)' : t.label === 2 ? 'var(--mt-b-ink)' : 'var(--cur)', T = Math.max(1, Math.min(200, t.next - t.at));
      turn(t.txt, 'var(--unlit)', inkOn, t.at, fx.start);
      if (!t.label && i + 1 < toks.length) turn(t.txt, 'var(--cur)', 'var(--fg)', toks[i + 1].at, fx.start, true);
      if (t.label) timeline.add(t.bg, [{ opacity: 0 }, { opacity: 1 }], { delay: t.at, duration: 1 }, fx.start);
      timeline.add(t.el, [{ transform: 'none' }, { transform: `scale(${pop.toFixed(3)}) rotate(${pop > 1.1 ? -3 : 0}deg)`, offset: 0.01 }, { transform: 'none' }], { delay: t.at, duration: T, easing: EASE }, fx.start);
    });
  }

  /* ---------- Star map ---------- */
  const STAR = 'M0-1C.09-.12.12-.09 1 0C.12.09.09.12 0 1C-.09.12-.12.09-1 0C-.12-.09-.09-.12 0-1Z';
  const HEIGHTS = [-0.5, 0.45, -0.15, 0.5, -0.4, 0.3, -0.5];   // a fixed scatter, as shares of the free height
  function star(cls) {
    const s = el('i', cls), v = svgEl('svg', { viewBox: '-1 -1 2 2', focusable: 'false' });
    v.append(svgEl('path', { d: STAR }));
    s.append(v);
    return s;
  }
  function buildStars(view) {
    const { cur, toks, rtl, fx } = begin(view, 'starmap');
    const g = room(0.94, 0.94), n = toks.length, words = el('div', 'starmap-words'), sky = el('div', 'starmap-sky');
    sky.setAttribute('aria-hidden', 'true');
    cur.append(sky, words);
    toks.forEach((t, i) => { if (i) words.append(t.glue ? '\u200B' : ' '); t.el = el('b', '', t.text); words.append(t.el); });
    words.style.fontSize = '100px';
    markBacking('starmap');
    const ws = toks.map((t) => t.el.getBoundingClientRect().width / 100), f = lineFont(cur);
    toks.forEach((t) => { const m = ink(t.text, f.family, f.weight); t.up = m.up; t.down = m.down; t.base = m.base; });
    const up = Math.max(0.7, ...toks.map((t) => t.up)), down = Math.max(0.2, ...toks.map((t) => t.down));
    /* A row holds a star (0.55 em either side of its middle), a gap, and its word, which grows to 1.45 while it is sung. */
    const HIGH = 0.6 + 0.62 + (up + down) * 1.45, AIR = 1.15, tall = isPortrait();
    let pick = null;
    for (let k = 1; k <= Math.min(n, 12); k++) {
      const cuts = evenRows(ws, k, AIR), rh = g.bh / k;
      const px = Math.min(g.bw / Math.max(...cuts.map((c) => rowWidth(ws, c, AIR) + AIR * 0.5)), (rh * 0.84) / HIGH, g.H * (n === 1 ? 0.2 : 0.105) * currentScale, g.W * 0.11 * currentScale);
      if (!pick || px > pick.px * 1.02) pick = { cuts, px, rh };
    }
    const { cuts, px, rh } = pick, free = Math.max(0, rh - HIGH * px);
    words.style.fontSize = px + 'px';
    const S = g.W, at = [];
    cuts.forEach((c, r) => {   // each word has a share of the row's width; its star stands in the middle of it
      const [a, b] = c, spare = (g.bw - rowWidth(ws, c, 0) * px) / (b - a), y0 = g.mid - (rh * cuts.length) / 2 + rh * r + free / 2 + 0.6 * px;
      let x = (g.W - g.bw) / 2;
      for (let i = a; i < b; i++) {
        const w = ws[i] * px + spare;
        at[i] = { x: rtl ? S - x - w / 2 : x + w / 2, y: y0 + HEIGHTS[(i + r) % 7] * Math.min(free, g.H * 0.3), r };
        x += w;
      }
    });
    if (n === 1) at[0].y = g.mid - (HIGH * px) / 2 + 0.6 * px;
    toks.forEach((t, i) => {
      const { x, y, r } = at[i], w = ws[i] * px, half = w / 2;
      // As large as 1.45 while it is sung, but clear of the words either side and of the screen's edges.
      const near = [i - 1, i + 1].filter((k) => at[k] && at[k].r === r).map((k) => Math.abs(at[k].x - x) - (ws[k] * px) / 2 - px * 0.18);
      t.grow = clampN(Math.min(...near.map((d) => d / half), (Math.min(x, S - x) - 8) / half), 1.08, n === 1 ? 1.2 : 1.45);
      t.el.style.left = x + 'px';
      t.el.style.top = y + px * (0.62 - (t.base - t.up)) + 'px';
      t.el.style.transformOrigin = `50% ${((t.base - t.up) * px).toFixed(1)}px`;
    });
    // The sky: links first, then a star for each word, then the one that travels.
    const line = (p, q) => {
      const l = el('i', 'starmap-link'), dx = q.x - p.x, dy = q.y - p.y;
      l.style.cssText = `left:${p.x}px;top:${p.y}px;width:${Math.hypot(dx, dy)}px;rotate:${Math.atan2(dy, dx)}rad`;
      sky.append(l);
      if (q.r > p.r) l.classList.add('back');   // from the end of a row to the start of the next
      return l;
    };
    sky.style.fontSize = px + 'px';
    const idle = cur.classList.contains('idle');
    if (n === 1 && !idle) { line({ x: -10, y: at[0].y + px * 0.9 }, at[0]); line(at[0], { x: S + 10, y: at[0].y - px * 0.9 }); }   // one word: a link in from the last line and out to the next
    const links = at.slice(1).map((q, i) => line(at[i], q));
    const stars = at.map((p) => { const s = star('starmap-star'); s.style.left = p.x + 'px'; s.style.top = p.y + 'px'; sky.append(s); return s; });
    if (!fx) return;
    const go = star('starmap-star starmap-go');
    go.append(el('i', 'starmap-ring'));
    sky.append(go);
    const path = [], put = (p, k) => `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${k})`;
    toks.forEach((t, i) => {
      const T = Math.max(1, Math.min(260, t.next - t.at)), p = at[i];
      // the star: arrives at this word, larger as it lands
      if (!i) path.push({ at: t.at, opacity: 0, transform: put({ x: p.x - px * 1.6 * (rtl ? -1 : 1), y: p.y - px }, 1.7), easing: EASE });
      path.push({ at: t.at + T, opacity: 1, transform: put(p, 1) });
      if (i + 1 < n) path.push({ at: toks[i + 1].at, opacity: 1, transform: put(p, 1), easing: EASE });
      if (i) timeline.add(links[i - 1], [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: t.at, duration: T, easing: EASE }, fx.start);
      timeline.add(stars[i], [{ opacity: 0.55, transform: 'scale(0.42)' }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: T, easing: EASE }, fx.start);
      turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
      const big = [{ at: t.at, transform: 'scale(1)', easing: EASE }, { at: t.at + T, transform: `scale(${t.grow.toFixed(3)})` }];
      if (i + 1 < n) {
        const e = toks[i + 1].at;
        big.push({ at: e, transform: `scale(${t.grow.toFixed(3)})`, easing: EASE }, { at: Math.max(e + 1, Math.min(fx.dur, e + 220)), transform: 'scale(1)' });
        turn(t.el, 'var(--cur)', 'var(--fg)', e, fx.start, true);
      }
      track(t.el, big, fx.start);
    });
    track(go, path, fx.start);
  }

  /* ---------- Source ---------- */
  function fileName() {   // the song's title as a file name
    const s = (player.item?.name || 'lyrics').replace(/\s*[([].*?[)\]]/g, '').normalize('NFC').toLowerCase().replace(/['\u2019]/g, '').replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-+|-+$/g, '');
    return ([...(s || 'lyrics')].slice(0, 26).join('').replace(/-+$/, '')) + '.js';
  }
  function buildSource(view) {
    const { cur, toks, text, rtl, fx } = begin(view, 'source');
    const { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    const ed = el('div', 'source-ed'), top = el('div', 'source-top'), body = el('div', 'source-body'), foot = el('div', 'source-foot');
    top.setAttribute('aria-hidden', 'true'); foot.setAttribute('aria-hidden', 'true');
    top.append(el('span', '', fileName()));
    const px = Math.min(H * 0.05, W * (tall ? 0.04 : 0.034)) * clampN(currentScale, 0.9, 1.15);
    stage.style.setProperty('--so', Math.max(13, px) + 'px');
    const row = (i, inner) => { const r = el('div', 'source-r'), no = el('u', '', i < 0 ? '' : String(i + 1)); no.setAttribute('aria-hidden', 'true'); r.append(no, ...inner); return r; };
    const mark = (t, cls) => { const s = el('span', cls, t); s.setAttribute('aria-hidden', 'true'); return s; };
    const side = (i) => {   // a line either side: a call with the line as its argument, cut short if it is too long
      if (i < 0 || i >= lines.length) return null;
      const l = lineEl(lines[i].text || '♪', 'context' + (Math.abs(i - idx) > 1 ? ' far' : ''));
      l.dir = 'auto';
      return row(i, [mark(i < idx ? 'sung' : 'next', 'source-fn'), mark('("'), l, mark('")')]);
    };
    // The line itself: a letter at a time, grey until it is typed.
    cur.remove();
    const vis = el('span', 'source-vis');   // split into letters, so screen readers get the line whole beside it
    vis.setAttribute('aria-hidden', 'true');
    cur.append(vis, el('span', 'sr', text || '♪'));
    const open = mark('"', 'source-l'), close = mark('"', 'source-l');   // inside the first and last words, so a quote is never left on a row of its own
    toks.forEach((t, i) => {
      if (i && !t.glue) vis.append(' ');
      const w = el('span', 'source-w');
      t.units = (JOINED.test(t.text) ? [t.text] : graphemes(t.text)).map((c) => { const l = el('span', 'source-l', c); w.append(l); return l; });
      if (!i) w.prepend(open);
      if (i + 1 === toks.length) w.append(close);
      vis.append(w);
    });
    const now = row(idx, [cur]);
    now.classList.add('now');
    const before = [], after = [];
    for (let k = 1; k <= (tall ? 6 : 2); k++) { const a = side(idx - k), b = side(idx + k); if (a) before.unshift(a); if (b) after.push(b); }
    body.append(...before, now, ...after);
    ed.append(top, body, foot);
    stage.append(ed);
    // As large as half the editor allows; then the furthest lines go until the rest fit.
    const cap = Math.min(H * 0.17, W * 0.105) * currentScale * fontFit(), high = body.clientHeight - px;
    const used = () => body.lastElementChild.getBoundingClientRect().bottom - body.firstElementChild.getBoundingClientRect().top;
    fillFit(cur, cur.clientWidth, high * 0.6, Math.max(18, cap), 15);
    while (used() > high && (before.length || after.length)) (after.length >= before.length ? after.pop() : before.shift()).remove();
    const first = body.firstElementChild;   // the top row stops short of the full-screen button
    if (first !== now && first.getBoundingClientRect().top < 80) first.style.paddingRight = '76px';

    // Status bar: the line and the column really typed so far.
    const count = toks.reduce((s, t, i) => s + t.units.length + (i && !t.glue ? 1 : 0), 0);
    const where = el('span'), win = el('span', 'source-col'), strip = el('span');
    where.append(`Ln ${Math.max(1, idx + 1)}, Col `, win);
    win.append(strip);
    foot.append(where, el('span', '', 'JavaScript'), ...nowIn('source-now'));
    if (!text || !fx) {
      strip.textContent = text ? String(count + 2) : '1';
      if (text) for (const l of cur.querySelectorAll('.source-l')) l.style.color = 'var(--cur)';
      return;
    }
    strip.textContent = Array.from({ length: count + 2 }, (_, i) => i + 1).join('\n');
    const lh = Math.round(foot.clientHeight * 0.6);
    win.style.height = strip.style.lineHeight = lh + 'px';
    open.style.color = 'var(--cur)';
    const caret = el('i', 'source-caret'), C = cur.getBoundingClientRect();
    caret.setAttribute('aria-hidden', 'true');
    caret.append(el('i'));
    cur.append(caret);
    const edge = (l) => { const r = l.getBoundingClientRect(); return `translate(${((rtl ? r.left : r.right) - C.left).toFixed(1)}px, ${(r.top - C.top + r.height / 2).toFixed(1)}px)`; };
    const steps = [{ at: 0, transform: edge(open), easing: 'step-end' }], cols = [{ at: 0, transform: `translateY(${-lh}px)`, easing: 'step-end' }];
    let col = 2;
    const typed = (l, at) => {
      turn(l, 'var(--unlit)', 'var(--cur)', at, fx.start);
      steps.push({ at, transform: edge(l), easing: 'step-end' });
      cols.push({ at, transform: `translateY(${-lh * (col - 1)}px)`, easing: 'step-end' });
    };
    toks.forEach((t, i) => {
      if (i && !t.glue) col++;
      const T = Math.min(240, t.units.length * 34, (t.next - t.at) * 0.9);
      t.units.forEach((l, k) => { col++; typed(l, Math.min(fx.dur, t.at + (T * k) / t.units.length)); });
      if (i + 1 === toks.length) turn(close, 'var(--unlit)', 'var(--cur)', Math.min(fx.dur, t.at + T), fx.start);
    });
    const last = steps[steps.length - 1];
    steps.push({ ...last, at: last.at + 1 }); cols.push({ ...cols[cols.length - 1], at: last.at + 1 });
    track(caret, steps, fx.start);
    track(strip, cols, fx.start);
  }

  /* ---------- Sleeve ---------- */
  /* Cover's picture of the song, moved by what the other Special styles share. Miguel: "harnesses the commonality between
     all styles and have it look the same as 'cover' style but with the animations of the special styles". What they share:
       - the line goes word by word, on the song clock (all eight);
       - a word's letters land one after the other, from low and soft to sharp (Afterglow, Rebus; typed in Source, out of
         noise in Static, word by word in Late texts);
       - the word being sung is a little larger until the next one comes (Late texts, Star map, Mixed type);
       - words still to come wait in grey (Star map, Source, Slab, Static, Mixed type);
       - a finished line rises, shrinks and dims while the next one takes its place (Afterglow, Late texts).
     coverStage() draws it, so once a line has been sung, and whenever nothing may move, every letter stands where Cover puts
     it (upright, steady() below moves the whole block a little). The song's cover itself never moves and nothing passes over
     it (Spotify's rules). */
  const sleeve = { last: null };   // where the lines of the last drawing were: the next one starts from there
  function buildSleeve(view) {
    const was = sleeve.last, { lines, idx } = view, { col, cur, side } = coverStage(view);
    markBacking('sleeve');   // before measuring: words in brackets are smaller
    if (side && isPortrait()) steady(col, cur);
    const S = stage.getBoundingClientRect(), C = cur.getBoundingClientRect(), W = screenW(), H = screenH();
    const px = (e) => parseFloat(getComputedStyle(e).fontSize), kids = [...col.children], first = idx - kids.indexOf(cur);
    const place = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - S.left, t: r.top - S.top, w: r.width, h: r.height, px: px(e) }; };
    const now = sleeve.last = { track: player.trackId, idx, key: [W, H, side, currentScale, currentFont].join(), at: new Map(kids.map((e, k) => [first + k, place(e)])), node: cur.cloneNode(true) };
    if (!moving(view)) return;
    const { start, dur } = lineWindow(lines, idx), text = lines[idx].text;
    if (text) sing(view, cur, C, now.at.get(idx).px, { start, dur });

    /* The change of line: every line moves from where it was to its new place, growing or shrinking on the way. */
    const from = was && was.track === now.track && was.idx === idx - 1 && was.key === now.key ? was : null;
    const T = Math.min(460, dur * 0.7), left = getComputedStyle(cur).textAlign !== 'center', me = now.at.get(idx);
    const move = (e, frames, ms = T, easing = EASE) => timeline.add(e, frames, { duration: ms, easing }, start);
    let below = -Infinity;   // the lines keep clear of each other from the first frame on, though the one that grows may have more rows
    kids.forEach((e, k) => {
      const i = first + k, to = now.at.get(i), old = from?.at.get(i);
      if (e.style.visibility === 'hidden') return;
      e.style.transformOrigin = left ? '0 0' : '50% 0';
      if (i < idx) { if (from) timeline.add(e, [{ opacity: 0 }, { opacity: 1 }], { delay: T * 0.42, duration: T * 0.58 }, start); return; }
      const z = old ? old.px / to.px : 1, y = Math.max(old ? old.t : to.t + me.px * 0.5, below);
      below = y + to.h * z + H * 0.012;
      move(e, [{ ...(old ? {} : { opacity: 0 }), transform: `translateY(${(y - to.t).toFixed(1)}px) scale(${z.toFixed(3)})` }, { ...(old ? {} : { opacity: 1 }), transform: 'none' }]);
    });
    if (!from) return;
    // The finished line rises, shrinks and dims into its place above. In portrait there is none: it goes where it stands, a
    // little upwards, and never as far as the cover.
    const a = from.at.get(idx - 1), b = now.at.get(idx - 1), gone = from.node;
    const top = side && isPortrait() ? col.previousElementSibling.getBoundingClientRect().bottom - S.top : 76;
    gone.className = 'line sp-old sv-old' + (gone.classList.contains('marks') ? ' marks' : '');
    gone.setAttribute('aria-hidden', 'true');
    gone.style.cssText = `left:${a.l}px;top:${a.t}px;width:${a.w}px;font-size:${a.px}px;text-align:${left ? 'left' : 'center'};text-wrap:${left ? 'pretty' : 'balance'};transform-origin:${left ? '0' : '50%'} ${b ? 100 : 0}%`;
    stage.append(gone);
    const up = b ? b.t + b.h - a.t - a.h : -clampN(a.t - top, 0, a.px * 0.6), z = b ? b.px / a.px : 0.87;
    move(gone, [{ transform: 'none' }, { transform: `translateY(${up.toFixed(1)}px) scale(${z.toFixed(3)})` }]);
    move(gone, [{ opacity: 1 }, { opacity: 0 }], T * (b ? 0.55 : 0.3), b ? 'ease-in' : 'ease-out');
  }
  /* Upright, the cover stands above the lyrics, and a line with a row more would push it up. The lyrics get room for three
     rows and the next line from the start, so the cover, and the place where a line begins, stay put (longer lines still move them). */
  function steady(col, cur) {
    const cs = getComputedStyle(cur), rows = (e, n) => parseFloat(getComputedStyle(e).lineHeight) * n, next = cur.nextElementSibling;
    const biggest = Math.min(screenH() * 0.075, col.clientWidth * 0.13) * currentScale * fontFit(), row = rows(cur, 1) * (biggest / parseFloat(cs.fontSize));
    const free = stage.clientHeight - 76 - 28 - screenH() * 0.05 - col.previousElementSibling.offsetHeight;
    col.style.minHeight = Math.min(free, row * 3 + (next ? row * 0.56 * 2 : 0) + parseFloat(getComputedStyle(col).rowGap)) + 'px';
  }
  /* The line being sung: each word waits in grey where it stands, and its letters land on it. */
  function sing(view, cur, C, em, fx) {
    const toks = wordsOf(view, view.idx);
    // The line's own text stays (screen readers, wrapping, kerning); each word gets a span of its own, two where part of it is smaller.
    const walker = document.createTreeWalker(cur, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let n = 0, left = toks[0].text.length;
    toks.forEach((t) => { t.waits = []; });
    for (const node of nodes) {
      const frag = document.createDocumentFragment(), s = node.data;
      for (let i = 0; i < s.length;) {
        const gap = /^\s+/.exec(s.slice(i));
        if (gap || n >= toks.length) { const g = gap ? gap[0] : s.slice(i); frag.append(g); i += g.length; continue; }
        const part = el('span', 'sv-g', s.slice(i, i + left));
        frag.append(part); toks[n].waits.push(part);
        i += part.textContent.length; left -= part.textContent.length;
        if (!left && ++n < toks.length) left = toks[n].text.length;
      }
      node.replaceWith(frag);
    }
    cur.classList.add('sv');
    cur.dataset.full = view.lines[view.idx].text;   // for a tap on it: the letters below repeat the words
    if (RTL.test(cur.dataset.full) || toks.some((t) => RTL.test(t.text))) {   // right to left: the words light up where they are
      cur.classList.add('sv-rtl');
      toks.forEach((t) => t.waits.forEach((w) => turn(w, 'var(--unlit)', 'var(--cur)', t.at, fx.start)));
      return;
    }
    // Where every letter stands, read in one go. In a very long line a word lands in one piece: its letters would be a few
    // hundredths of a second apart, and some four hundred moving pieces take a slow tablet a quarter of a second to set up.
    const range = document.createRange(), whole = toks.reduce((sum, t) => sum + t.text.length, 0) > 70;
    for (const t of toks) {
      t.units = t.waits.flatMap((w) => {
        const node = w.firstChild, small = !!w.closest('.bv');
        let i = 0;
        return (whole || JOINED.test(w.textContent) ? [w.textContent] : graphemes(w.textContent)).map((c) => {
          range.setStart(node, i); range.setEnd(node, i += c.length);
          const r = range.getBoundingClientRect();
          return { c, small, l: r.left - C.left, t: r.top - C.top, r: r.right - C.left, b: r.bottom - C.top };
        });
      });
    }
    const lit = el('span', 'sv-top'), soft = 'cubic-bezier(0.3, 0.6, 0.4, 1)';
    // Every movement lasts the whole line, holding still before and after its own moment: each start and end of an animation
    // is work for the page's main thread, and a line has some hundred of them.
    const run = (e, frames) => track(e, [{ ...frames[0], at: 0, easing: 'linear' }, ...frames, { ...frames[frames.length - 1], at: fx.dur }], fx.start);
    lit.setAttribute('aria-hidden', 'true');
    toks.forEach((t) => {
      const l = Math.min(...t.units.map((u) => u.l)), top = Math.min(...t.units.map((u) => u.t)), w = Math.max(...t.units.map((u) => u.r)) - l, h = Math.max(...t.units.map((u) => u.b)) - top;
      const word = el('span', 'sv-w'), room = t.next - t.at, step = Math.min(38, (room * 0.7) / t.units.length);
      word.style.cssText = `left:${l.toFixed(2)}px;top:${top.toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px`;
      t.units.forEach((u, k) => {
        const at = Math.min(t.at + k * step, Math.max(0, fx.dur - 60)), T = clampN(fx.dur - at, 60, 680), low = at + T * 0.09, sharp = at + T * 0.36;
        const copy = (cls) => {
          const e = el('span', `sv-l ${cls}${u.small ? ' bv' : ''}`, u.c);
          e.style.cssText = `left:${(u.l - l).toFixed(2)}px;top:${(u.t - top).toFixed(2)}px;line-height:${(u.b - u.t).toFixed(2)}px`;
          word.append(e);
          return e;
        };
        const f = (ms, opacity, y, easing) => ({ at: ms, opacity, transform: `translateY(${y}em)`, ...(easing ? { easing } : {}) });
        // Three copies, each only faded and moved: the grey letter sinks out of sight; the letter comes back up in the lyric
        // colour; and out of focus at first, as a shadow of itself that fades while the letter sharpens (a blur filter would
        // keep the page busy on every frame).
        run(copy('sv-grey'), [f(at, 1, 0, 'ease-in'), f(low, 0, 0.2)]);
        run(copy('sv-soft'), [f(low, 0, 0.2, soft), f(low + (sharp - low) * 0.45, 1, 0.13, soft), f(sharp + T * 0.06, 0, 0.06)]);
        run(copy('sv-lit'), [f(low, 0, 0.2, soft), f(sharp, 1, 0.07, 'cubic-bezier(0.25, 0.7, 0.3, 1)'), f(at + T, 1, 0)]);
      });
      lit.append(word);
      // A little larger while it is sung, by less than the gap to its neighbours.
      const pop = 1 + Math.min(0.1, (0.15 * em) / w) * Math.min(1, room / 260), up = t.at + Math.min(200, room * 0.6), end = Math.max(up, Math.min(t.next, fx.dur - 1));
      const z = (ms, k, easing) => ({ at: ms, transform: `scale(${k.toFixed(3)})`, ...(easing ? { easing } : {}) });
      run(word, [z(t.at, 1, EASE), z(up, pop), z(end, pop, EASE), z(Math.max(end + 1, Math.min(fx.dur, end + 260)), 1)]);
    });
    cur.append(lit);
  }

  /* ---------- Fonts a style uses besides the one picked ---------- */
  // Fetched when the style is first drawn; the line is laid out again once they are in (their widths differ).
  const asked = new Set();
  function needFonts(keys, italic) {
    const want = keys.map((k) => [FONTS[k].weight, FONTS[k].css, k]);
    if (italic) want.push(['italic 700', "'Playfair Display'", null]);
    for (const [w, css, key] of want) {
      const id = w + css;
      if (asked.has(id)) continue;
      asked.add(id);
      let link = key && document.getElementById('font-' + key);
      if (key && !link) { loadFont(key); link = document.getElementById('font-' + key); }
      if (!key) {
        link = document.createElement('link');
        link.id = 'font-playfair-italic'; link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,700&display=swap';
        document.head.append(link);
      }
      const get = () => document.fonts.load(`${w} 40px ${css}`).then((got) => { if (got.length) { inkMemo.clear(); invalidate(); } }, () => {});
      if (link.sheet) get(); else { link.addEventListener('load', get, { once: true }); link.addEventListener('error', () => asked.delete(id), { once: true }); }
    }
  }

  Object.assign(window.spKit, { FACES, LABELS, LATIN, STAR, fileName });   // for share.js
  Object.assign(window.spKit, { EASE, RTL, begin, chop, room, evenRows, rowWidth, ink, lineFont, writeRow, breakRow, turn, boxIn, needFonts });   // for special3.js and special4.js
  Object.assign(LAYOUTS, { slab: buildSlab, static: buildStatic, mixedtype: buildMixed, starmap: buildStars, source: buildSource, sleeve: buildSleeve });
  invalidate();   // in case a line was drawn before this file arrived
})();

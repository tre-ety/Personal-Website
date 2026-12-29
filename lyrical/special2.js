/* Lyrical: three more Special styles (24 Dec 2026). Two more, Star map and Static, were taken out on 29 Dec (their code is at
   7a12ec7 and eafe0ee).

   - Source: a code editor. The line is a string being typed, the rest of it showing as grey autocomplete. Since 29 Dec the small
     pictures of its words are typed with it, and the last word that has one is selected, picture and all (closer to Rebus and
     Sleeve, as Miguel asked of every Special style).
   - Mixed type: every word in another typeface, about one in three on a label.
   - Sleeve: Cover to look at, with a mix of Afterglow's and Rebus's movement.

   Source and Mixed type show the whole line from its first moment, so it can be read ahead, and mark each word as it is sung. Word times
   are estimates in most lyrics, so nothing here depends on them being exact: a word marked early or late is still readable.
   With reduced motion, battery saver or untimed lyrics, each shows the finished line, still.

   Uses special.js (window.spKit: words with their times) and lyrical.js's page globals. Names are in STYLES (lyrical.js),
   colours and sizes in index.html. */
(() => {
  'use strict';
  const { el, wordsOf, track, clampN, moving, JOINED, phraseFlow } = window.spKit;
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

  /* ---------- Source ---------- */
  function fileName() {   // the song's title as a file name
    const s = (player.item?.name || 'lyrics').replace(/\s*[([].*?[)\]]/g, '').normalize('NFC').toLowerCase().replace(/['\u2019]/g, '').replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-+|-+$/g, '');
    return ([...(s || 'lyrics')].slice(0, 26).join('').replace(/-+$/, '')) + '.js';
  }
  function buildSource(view) {
    const { cur, toks, text, rtl, fx } = begin(view, 'source'), { pictures, longest } = window.spKit.fifth;   // special5.js, loaded after this file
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
    // What gets selected: the words with a picture or, in a line without one, its longest word (unless all of it is backing vocals).
    const some = pictures(toks, text), alone = text && !some ? longest(toks) : null, picks = toks.filter((t) => t.pic || (t === alone && !t.back));
    toks.forEach((t, i) => {
      if (i && !t.glue) vis.append(' ');
      const w = el('span', 'source-w'), pick = picks.includes(t), k = pick ? el('span', 'source-k') : w;
      if (pick) { t.sel = el('i', 'source-sel'); k.append(t.sel); w.append(k); }
      t.units = (JOINED.test(t.text) ? [t.text] : graphemes(t.text)).map((c) => { const l = el('span', 'source-l', c); k.append(l); return l; });
      if (t.pic) { t.ico = window.spKit.icon(t.pic.id, 'source-p'); t.units[0].before(t.ico); t.units.unshift(t.ico); }   // typed like a letter, before the first one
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
      picks.forEach((t, i) => { if (t.ico) t.ico.style.color = 'var(--fn)'; if (i + 1 < picks.length) t.sel.remove(); });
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
    const edge = (l) => { const r = l.getBoundingClientRect(), y = (l.matches('.source-p') ? l.nextElementSibling : l).getBoundingClientRect(); return `translate(${((rtl ? r.left : r.right) - C.left).toFixed(1)}px, ${(y.top - C.top + y.height / 2).toFixed(1)}px)`; };
    for (const t of picks) { const r = t.sel.getBoundingClientRect(); t.grow = t.units.map((l) => { const q = l.getBoundingClientRect(); return clampN((rtl ? r.right - q.left : q.right - r.left) / Math.max(1, r.width), 0, 1); }); }   // how much of it is selected after each letter
    const steps = [{ at: 0, transform: edge(open), easing: 'step-end' }], cols = [{ at: 0, transform: `translateY(${-lh}px)`, easing: 'step-end' }];
    let col = 2;
    const typed = (l, at) => {
      turn(l, 'var(--unlit)', l.matches('.source-p') ? 'var(--fn)' : 'var(--cur)', at, fx.start);
      steps.push({ at, transform: edge(l), easing: 'step-end' });
      cols.push({ at, transform: `translateY(${-lh * (col - 1)}px)`, easing: 'step-end' });
    };
    toks.forEach((t, i) => {
      if (i && !t.glue) col++;
      const T = Math.min(240, t.units.length * 34, (t.next - t.at) * 0.9);
      const at = t.units.map((l, k) => Math.min(fx.dur, t.at + (T * k) / t.units.length));
      t.units.forEach((l, k) => { col++; typed(l, at[k]); });
      if (t.sel) {   // the selection follows the caret, and goes when the next word with a picture is typed
        const next = picks[picks.indexOf(t) + 1], f = [{ at: 0, transform: 'scaleX(0)', easing: 'step-end' }, ...at.map((a, k) => ({ at: a, transform: `scaleX(${k + 1 < at.length ? t.grow[k].toFixed(3) : 1})`, easing: 'step-end' }))];
        f.push(next ? { at: Math.max(at[at.length - 1] + 1, Math.min(fx.dur, next.at)), transform: 'scaleX(0)' } : { at: at[at.length - 1] + 1, transform: 'scaleX(1)' });
        track(t.sel, f, fx.start);
      }
      if (t.ico) {
        const pop = Math.max(1, Math.min(320, t.next - t.at, fx.dur - at[0]));
        timeline.add(t.ico.firstChild, [{ transform: 'scale(0.6)' }, { transform: 'scale(1.22)', offset: 0.45 }, { transform: 'none' }], { delay: at[0], duration: pop, easing: 'ease-out', fill: 'forwards' }, fx.start);
      }
      if (i + 1 === toks.length) turn(close, 'var(--unlit)', 'var(--cur)', Math.min(fx.dur, t.at + T), fx.start);
    });
    const last = steps[steps.length - 1];
    steps.push({ ...last, at: last.at + 1 }); cols.push({ ...cols[cols.length - 1], at: last.at + 1 });
    track(caret, steps, fx.start);
    track(strip, cols, fx.start);
  }

  /* ---------- Sleeve ---------- */
  /* Cover's picture of the song, moving as a mix of Afterglow and Rebus (Miguel, 25 Dec: "sleeve animations should be a mix of
     afterglow and rebus").
     - Afterglow's: the line two or three words at a time, letters coming out of a blur, each phrase rising, shrinking and
       dimming while the next one starts under it.
     - Rebus's: a small picture beside a word that has one, one word of the line selected, a phrase written from the middle
       (upright) sliding along to make room for its next word, and the letters dropping out in no order at the end.
     phraseFlow() in special.js moves both this and Afterglow; `mix` is Rebus's half. What stays Cover's: the cover with its
     song and artists, the font, the colours, the side the lyrics stand on and the small clock.
     Whenever nothing may move it is Cover, line for line. The cover itself never moves and nothing passes over it (Spotify's rules). */
  function buildSleeve(view) {
    if (!moving(view)) {
      const { col, side } = coverStage(view);
      if (side && isPortrait()) col.style.minHeight = steady(col) + 'px';
      return;
    }
    // Phrases are short, so the cover always has its full size here: it stays the same from the first line to the last.
    const { col, w, h, side } = coverFrame(coverReady() ? coverSide() : 0), upright = isPortrait(), H = screenH();
    Object.assign(col.style, { width: w + 'px', height: (side && upright ? steady(col) : h) + 'px' });
    const line = view.lines[view.idx].text, S = stage.getBoundingClientRect(), C = col.getBoundingClientRect();
    const box = el('div', 'line current sp-box' + (line ? '' : ' idle') + (MARKS.test(line) ? ' marks' : ''));
    box.style.cssText = `left:${(C.left - S.left).toFixed(1)}px;top:${(C.top - S.top).toFixed(1)}px;width:${C.width.toFixed(1)}px;height:${C.height.toFixed(1)}px`;
    box.setAttribute('aria-hidden', 'true');   // the whole line is beside it for screen readers
    stage.append(box, el('span', 'sr', line || '♪'));
    const base = Math.max(16, Math.min(H * (upright ? 0.075 : 0.1), w * 0.13) * currentScale * fontFit());   // as large as Cover writes the line being sung
    phraseFlow(view, box, { top: 0, bottom: C.height, mid: C.height / 2, base }, { mix: true, dim: faint(), rest: 1 });
  }
  /* How faint a phrase may get in this song's colours: Afterglow's 0.62 where the words are near white, less where they carry
     a colour of the cover, as long as it reads at 4:1 on the background (Cover's rule for the lines round the one being sung). */
  function faint() {
    const cs = getComputedStyle(root), [cur, bg] = ['--cur', '--bg'].map((k) => rgbOf(cs.getPropertyValue(k)));
    let k = 0.62;
    while (k < 1 && contrast(cur.map((c, i) => Math.round(bg[i] + (c - bg[i]) * k)), bg) < 4) k += 0.02;
    return Math.min(1, k);
  }
  /* Upright, the cover stands above the lyrics, so a taller column would push it up. The lyrics get the same height for every
     line, room for three rows and the next line, and the cover stays put (only a still line of four rows or more moves it). */
  function steady(col) {
    const row = Math.min(screenH() * 0.075, col.clientWidth * 0.13) * currentScale * fontFit() * (parseFloat(getComputedStyle(root).getPropertyValue('--line-leading')) || 1.1);
    const free = stage.clientHeight - 76 - 28 - screenH() * 0.05 - col.previousElementSibling.offsetHeight;
    return Math.min(free, row * 4.12 + parseFloat(getComputedStyle(col).rowGap));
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

  Object.assign(window.spKit, { FACES, LABELS, LATIN, fileName });   // for share.js
  /* Source's lyric card: the quote, the picture and its word as they are typed, the last picture's word selected, and the number
     of each line in the margin (share.js draws the editor's bar behind it). */
  const MONO = '"Space Mono", ui-monospace, Consolas, monospace';
  const quoted = (w) => (w.startsWith('"') ? ['"', w.slice(1)] : ['', w]);
  window.spKit.cards = { ...window.spKit.cards, source: {
    kind: 'code', scene: 'card', align: 'left', quote: true, lead: 1.4, maxEm: 0.085, prep: (lines) => window.spKit.fifth.cardPlan(lines),
    width: (x, st, w, z) => x.measureText(w + ' ').width - 0.24 * z + (st.plan.get(w)?.id ? 1.22 * z : 0),   // cards put 0.24em between words with a width of their own; here a space is as wide as a letter
    draw(o) {
      const { x, st, p, v, cur, cap, rows, B } = o, fn = v('--fn', '#8FB8FF');
      let pick = null;
      window.spKit.fifth.eachWord(o, (q, r) => { if (st.plan.has(q.word)) pick = { q, r }; });
      if (pick) {
        const [mark, word] = quoted(pick.q.word), l = pick.q.l + x.measureText(mark).width, body = word.replace(/"$/, ''), w = x.measureText(body).width + (st.plan.get(pick.q.word).id ? 1.22 * p : 0);
        const t = pick.r.bl - cap / 2 - 0.62 * p;
        x.save(); o.roundRect(x, l - 0.06 * p, t, w + 0.12 * p, 1.24 * p, 0.1 * p); x.clip(); x.fillStyle = v('--pane', '#0E1015'); x.fillRect(l - p, t, w + 2 * p, 1.24 * p); x.fillStyle = fn; x.fillRect(l - p, t + 1.165 * p, w + 2 * p, 0.075 * p); x.restore();
      }
      window.spKit.fifth.eachWord(o, (q, r) => {
        const [mark, word] = quoted(q.word), c = st.plan.get(q.word), m = x.measureText(mark).width;
        x.fillStyle = cur; if (mark) x.fillText(mark, q.l, r.bl);
        if (c?.id) o.picture(c.id, q.l + m + 0.56 * p, r.bl - cap / 2, 0.98 * p, fn);
        x.fillStyle = cur; x.fillText(word, q.l + m + (c?.id ? 1.22 * p : 0), r.bl);
      });
      x.fillStyle = v('--ctx-far', '#868C9D'); x.textAlign = 'right'; x.font = `400 ${0.6 * p}px ${MONO}`; x.letterSpacing = '0px';
      rows.forEach((r, i) => { if (B.rows[i].first) x.fillText(String(B.rows[i].para + 1), r.l - 0.5 * p, r.bl); });
      x.textAlign = 'left';
    },
  } };
  Object.assign(window.spKit, { EASE, RTL, begin, chop, room, evenRows, rowWidth, ink, lineFont, writeRow, breakRow, turn, boxIn, needFonts });   // for special3.js and special4.js
  Object.assign(LAYOUTS, { mixedtype: buildMixed, sleeve: buildSleeve });
  window.spKit.source = buildSource;   // special4.js switches it on: it needs special5.js's helpers, and a line may be drawn before that file arrives
  invalidate();   // in case a line was drawn before this file arrived
})();

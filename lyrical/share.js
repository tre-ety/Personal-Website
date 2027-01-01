/* Lyric cards (18 Dec 2026; Miguel: "Shareable lyric card: pick 1 to 4 lines and export an image in the current style").
   "Share lines" in the Up next panel opens a dialog: every line of the song as a toggle, a live preview of the card,
   Square (1080 x 1080) or Story (1080 x 1920), then Share (the phone's share sheet, where the browser can share files)
   or Save image (a PNG download).
   - At most 4 lines, next to each other: short excerpts with the song and artist credited on the card, which is what
     quoting lyrics allows. The limit is the point, so do not raise it.
   - The card is drawn on a canvas, not copied from the screen: the lyric styles move, fill and split lines over time,
     and a copy of the DOM would need every font embedded. It uses what the screen uses: the style's colours from the
     CSS custom properties on <html> (so album colours apply too), the style's or chosen font (already loaded by the
     page; canvas text uses document fonts), its capitals, letter spacing, glows and shadows (--cur-shadow), and its
     background. Styles whose letters sit on something of their own (Late texts' bubbles, Lock screen's notification,
     Capsules) draw that too, so every contrast pair is the one the style was checked with. Every selected line counts
     as "the current line" (all in --cur).
   - Separate file so the many hands working on lyrical.js don't collide with it. A classic script loaded after
     lyrical.js: it reads lyrical.js's globals (player, root, currentStyle, album, albumSet, store, graphemes,
     currentView, $) and defines nothing global except window.lyricCard (for tests). Nothing runs on the TV. */
(() => {
  'use strict';
  if (typeof TV === 'undefined' || TV) return;

  const MAX_LINES = 4;
  const FORMAT_KEY = 'lyricsScreen.cardFormat';
  const FORMATS = {
    // pad: [top, sides, bottom] in px. Story keeps clear of the top and bottom where Instagram and others draw
    // their own buttons over a story (about 14% and 16%).
    square: { w: 1080, h: 1080, pad: [92, 92, 92], maxEm: 0.115 },
    story: { w: 1080, h: 1920, pad: [270, 92, 300], maxEm: 0.13 },
  };
  const FOOT_FONT = '"Bricolage Grotesque", system-ui, sans-serif';

  /* ---------- How each style looks on a card ----------
     kind: how the lines are drawn (default 'text'). align: centre or left. maxEm: largest size, as a share of the
     card's width. lead: line height at least this. Anything not listed draws as plain text in the style's colours. */
  const LOOKS = {
    sleeve: { align: 'left' },
    latetexts: { kind: 'bubbles', align: 'left', maxEm: 0.07, ink: '--on-cur' },
    mixedtype: { kind: 'mixed', lead: 1.24, maxEm: 0.15 },
    // special4.js. room: space kept clear round the lines for what they are drawn on, in em [each side, above, below].
    lockscreen: { scene: 'lock', align: 'left', lead: 1.2, maxEm: 0.09, room: [0.6, 1.5, 0.95] },
    voicenote: { scene: 'voice', align: 'left', lead: 1.2, maxEm: 0.09, room: [0.6, 1.9, 0.5] },
    capsules: { scene: 'capsules', lead: 1.22, maxEm: 0.14 },
    ...window.spKit?.cards,   // special5.js and later files bring their own: prep(lines, st), width(x, st, word, px), draw(tools), glow
  };

  /* ---------- Reading the style ---------- */
  function readStyle() {
    const s = getComputedStyle(root);
    const v = (k, d = '') => s.getPropertyValue(k).trim() || d;
    const look = { align: 'centre', kind: 'text', ...(LOOKS[shownStyle()] || window.spKit?.cards?.[shownStyle()] || {}) };
    return {
      v, look,
      font: {
        family: v('--line-font', FOOT_FONT), weight: v('--line-weight', '700'),
        tracking: parseFloat(v('--line-tracking')) || 0, leading: parseFloat(v('--line-leading')) || 1.1,
        condensed: (parseFloat(v('--line-stretch')) || 100) < 95,
      },
      upper: v('--case') === 'uppercase',
    };
  }
  /* text-shadow lists such as "0 0 0.3em rgba(…), 0.09em 0.09em 0 #B0225F" into [{x, y, blur, colour}] in px */
  function shadows(value, em) {
    if (!value || value === 'none') return [];
    return value.split(/,(?![^(]*\))/).map((part) => {
      const p = part.trim();
      const m = p.match(/(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8})\s*$/i) || p.match(/^(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8})/i);
      if (!m) return null;
      const lens = p.replace(m[1], '').trim().split(/\s+/).filter(Boolean).map((t) => (t.endsWith('em') ? parseFloat(t) * em : parseFloat(t) || 0));
      return { x: lens[0] || 0, y: lens[1] || 0, blur: lens[2] || 0, colour: m[1] };
    }).filter(Boolean);
  }

  /* ---------- Text ---------- */
  function setFont(x, f, px) {
    x.font = `${f.weight} ${px}px ${f.family}`;
    x.fontStretch = f.condensed ? 'semi-condensed' : 'normal';   // after .font, which resets it
    x.letterSpacing = (f.tracking * px).toFixed(2) + 'px';
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  }
  const widthOf = (x, s) => x.measureText(s).width;
  /* Split a too-long word (or a line with no spaces, as in Chinese or Japanese) into pieces that fit. */
  function breakWord(x, word, maxW) {
    const out = []; let cur = '';
    for (const g of graphemes(word)) {
      if (cur && widthOf(x, cur + g) > maxW) { out.push(cur); cur = g; } else cur += g;
    }
    if (cur) out.push(cur);
    return out;
  }
  /* Rows of one lyric line at maxW. wordW(word) and gap give the width of a row of words (tape adds padding);
     with `balance` the rows are evened out like CSS text-wrap: balance. Returns null if a word does not fit and
     breaking is not allowed. */
  function wrap(x, text, maxW, opts = {}) {
    const { wordW = (w) => widthOf(x, w), gap = widthOf(x, ' '), balance = true, allowBreak = false } = opts;
    let words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    if (words.some((w) => wordW(w) > maxW)) {
      if (!allowBreak) return null;
      words = words.flatMap((w) => (wordW(w) > maxW ? breakWord(x, w, maxW) : [w]));
    }
    const ws = words.map(wordW);
    const greedy = (limit) => {
      const rows = []; let row = [], w = 0;
      words.forEach((word, i) => {
        const add = row.length ? gap + ws[i] : ws[i];
        if (row.length && w + add > limit) { rows.push(row); row = [word]; w = ws[i]; } else { row.push(word); w += add; }
      });
      if (row.length) rows.push(row);
      return rows;
    };
    let rows = greedy(maxW);
    if (balance && rows.length > 1) {
      let lo = Math.max(...ws), hi = maxW;
      for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (greedy(mid).length <= rows.length) hi = mid; else lo = mid; }
      rows = greedy(hi);
    }
    return rows;
  }
  /* Largest size from hi down to lo at which layout(px, allowBreak) is ok; breaks words only if nothing fits. */
  function fitSize(layout, lo, hi) {
    for (const brk of [false, true]) {
      if (!layout(lo, brk).ok) continue;
      let a = lo, b = hi;
      if (layout(b, brk).ok) return layout(b, brk);
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (layout(m, brk).ok) a = m; else b = m; }
      let px = Math.floor(a * 10) / 10, best = layout(px, brk);
      while (!best.ok && px > lo) best = layout(px = Math.max(lo, px - 0.1), brk);   // letter widths do not shrink evenly: a hair smaller can be a hair wider
      return best;
    }
    return layout(lo, true);
  }
  function metrics(x) {
    const m = x.measureText('Hg');
    return { asc: m.fontBoundingBoxAscent || m.actualBoundingBoxAscent, desc: m.fontBoundingBoxDescent || m.actualBoundingBoxDescent };
  }
  /* Draw one string with the style's shadows under it (CSS paints the first shadow on top, so last first).
     Shadows without blur are drawn as offset copies (they turn with the card's tilt, like CSS); blurred ones use
     the canvas shadow. */
  function paintText(x, str, px, py, fill, sh) {
    for (const s of [...sh].reverse()) {
      x.save();
      x.fillStyle = s.colour;
      if (s.blur) { x.shadowColor = s.colour; x.shadowBlur = s.blur; x.shadowOffsetX = s.x; x.shadowOffsetY = s.y; x.fillText(str, px, py); }
      else x.fillText(str, px + s.x, py + s.y);
      x.restore();
    }
    x.fillStyle = fill;
    x.fillText(str, px, py);
  }

  /* ---------- Backgrounds ---------- */
  /* A colour with nothing of it left, for the end of a fade. Never fade to plain 'transparent' or rgba(0, 0, 0, 0): a canvas
     goes there through grey, which showed as a smudge on pale covers. */
  const clears = new Map(); let dab = null;
  function clear(c) {
    if (!clears.has(c)) {
      dab ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      dab.fillStyle = '#000'; dab.fillStyle = c; dab.fillRect(0, 0, 1, 1);
      const [r, g, b] = dab.getImageData(0, 0, 1, 1).data; if (clears.size > 200) clears.clear();
      clears.set(c, `rgba(${r}, ${g}, ${b}, 0)`);
    }
    return clears.get(c);
  }
  function radial(x, W, H, cx, cy, rx, ry, stops) {
    x.save();
    x.translate(cx * W, cy * H); x.scale(rx * W, ry * H);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    x.fillStyle = g; x.fillRect(-cx / rx - 1, -cy / ry - 1, 1 / rx + 2, 1 / ry + 2);
    x.restore();
  }
  /* A repeating pattern of dots: a cell `size` px square with [x, y, radius, colour] dots in it. */
  function dots(size, list) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const t = c.getContext('2d');
    list.forEach(([dx, dy, r, colour]) => { t.fillStyle = colour; t.beginPath(); t.arc(dx, dy, r, 0, 7); t.fill(); });
    return t.createPattern(c, 'repeat');
  }
  const SURFACES = {
    lockscreen(x, W, H) {   // the wallpaper: ink blue above, a warm band low down
      const v = (k, d) => getComputedStyle(root).getPropertyValue(k).trim() || d, low = v('--ls-a', '#7A3A4C'), high = v('--ls-b', '#2B2F63'), none = (c) => `color-mix(in srgb, ${c} 0.4%, transparent)`;   // clear, but still that colour: a canvas blends towards plain transparent through grey
      radial(x, W, H, 0.2, -0.1, 1.1, 0.7, [[0, high], [0.72, none(high)]]);
      radial(x, W, H, 0.5, 1.12, 1.3, 0.62, [[0, low], [0.74, none(low)]]);
    },
    source(x, W, H) {   // the editor's bar, with the song's file open in it
      const v = (k, d) => getComputedStyle(root).getPropertyValue(k).trim() || d, h = Math.round(W * 0.07), px = Math.round(W * 0.024);
      x.fillStyle = v('--pane', '#0E1015'); x.fillRect(0, 0, W, h);
      x.font = `400 ${px}px "Space Mono", ui-monospace, monospace`; x.letterSpacing = '0px'; x.textAlign = 'left'; x.textBaseline = 'middle';
      const name = window.spKit?.fileName?.() || 'lyrics.js', w = widthOf(x, name) + px * 3.4;
      x.fillStyle = v('--edge-line', '#2B2F3B'); x.fillRect(0, h - 2, W, 2); x.fillRect(w, 0, 2, h);
      x.fillStyle = v('--bg', '#14161D'); x.fillRect(0, 0, w, h);
      x.fillStyle = v('--cur', '#FFB684'); x.fillRect(0, 0, w, 4);
      x.fillStyle = v('--fg', '#E4E7EF'); x.fillText(name, px * 1.2, h / 2);
      x.beginPath(); x.arc(w - px * 1.2, h / 2, px * 0.24, 0, 7); x.fill();
      x.textBaseline = 'alphabetic';
    },
  };
  function paintBackground(x, W, H, st) {
    x.fillStyle = st.v('--bg', '#0D0B0A');
    x.fillRect(0, 0, W, H);
    // "All from cover" replaces the style's surface with a soft glow from the cover (coverVars in lyrical.js).
    const over = typeof albumSet === 'object' && albumSet ? albumSet['--surface'] : undefined;
    if (over !== undefined) {
      const glow = typeof myOn === 'function' && myOn() ? null : album.palette?.full?.glow;   // a style of your own is flat
      if (/radial-gradient/.test(over) && glow) radial(x, W, H, 0.18, 0.12, 0.95, 0.85, [[0, glow], [0.72, clear(glow)]]);
      return;
    }
    SURFACES[shownStyle()]?.(x, W, H);
    if (st.look.glow) radial(x, W, H, ...st.look.glow);   // a style file's own surface: here, not in its draw, so a clip's empty card has it too
  }

  /* ---------- Shapes ---------- */
  function roundRect(x, l, t, w, h, r) { x.beginPath(); x.roundRect(l, t, w, h, r); }

  /* ---------- Laying out the lines ----------
     A block is a list of paragraphs (one per lyric line), each a list of rows, each a list of words.
     Returns { px, rows: [{ words, w, para }], w, h, rowH, ok }. */
  function layoutBlock(x, st, lines, px, maxW, maxH, brk) {
    const L = st.look, f = st.font;
    setFont(x, f, px);
    const lead = Math.max(f.leading, L.lead || 0, st.upper && lines.some((t) => MARKS.test(t)) ? 1.2 : 0);
    const rowH = px * lead;
    const own = L.kind === 'mixed' ? mixedWidth : L.scene === 'capsules' ? capsuleWidth : L.width || null;
    const opts = { allowBreak: brk, balance: L.align !== 'left' };
    if (own) { opts.wordW = (w) => own(x, st, w, px); opts.gap = 0.24 * px; }
    const box = BOX[L.kind];
    const innerW = maxW - (box ? box.x * 2 * px : 0);
    const paraGap = (box ? box.gap : 0.24) * px;
    const rows = []; let h = 0, w = 0;
    for (let p = 0; p < lines.length; p++) {
      const wrapped = wrap(x, lines[p], innerW, opts);
      if (!wrapped) return { ok: false };
      wrapped.forEach((words, r) => {
        const rw = own ? words.reduce((n, word) => n + opts.wordW(word), 0) + opts.gap * (words.length - 1) : widthOf(x, words.join(' '));
        rows.push({ words, w: rw, para: p, first: r === 0, last: r === wrapped.length - 1 });
        w = Math.max(w, rw);
      });
      h += wrapped.length * rowH + (box ? box.y * 2 * px : 0) + (p ? paraGap : 0);
    }
    if (box) w += box.x * 2 * px;
    return { ok: w <= maxW + 0.5 && h <= maxH + 0.5, px, rows, w, h, rowH, paraGap, lead };
  }
  // Paragraph boxes: padding (em) round each lyric line and the gap between boxes.
  const BOX = { bubbles: { x: 0.8, y: 0.45, gap: 0.32 } };
  const MARKS = /[\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]/;

  /* ---------- Drawing a card ---------- */
  function drawCard(canvas, spec) {
    const F = FORMATS[spec.format] || FORMATS.square;
    const W = F.w, H = F.h;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const x = canvas.getContext('2d');
    if (x.reset) x.reset(); else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); }
    const st = readStyle(), L = st.look;
    let lines = spec.lines.map((t) => (st.upper ? t.toLocaleUpperCase() : t));
    if (L.quote) lines = lines.map((t) => `"${t}"`);
    if (L.kind === 'mixed') st.faces = mixedFaces(lines);
    if (L.scene === 'capsules') st.caps = capsulesFor(lines);
    if (L.prep) st.plan = L.prep(lines, st);
    paintBackground(x, W, H, st);

    const [padT, padX, padB] = F.pad;
    const coverSize = Math.round(W * 0.1);
    const footH = coverSize;
    const footGap = Math.round(W * 0.06);
    const area = { l: padX, t: padT, w: W - padX * 2, h: H - padT - padB - footH - footGap };
    const frame = FRAME[L.kind] || 0;   // room (em) the frame round the block takes
    const [roomX, above, below] = L.room || [frame, frame, frame];
    const maxPx = W * (L.maxEm || F.maxEm);
    const lo = 20;
    const B = fitSize((px, brk) => layoutBlock(x, st, lines, px, area.w - roomX * 2 * px, area.h - (above + below) * px, brk), lo, maxPx);
    const bx = L.align === 'left' ? area.l + roomX * B.px : area.l + (area.w - B.w) / 2;
    const by = area.t + (area.h - B.h + (above - below) * B.px) / 2;
    const sh = shadows(st.v('--cur-shadow'), B.px);
    const cur = st.v(st.look.ink || '--cur', '#FBFBFA');

    if (L.scene) drawScene(x, st, B, bx, by, cur, W, H, area, spec);
    else drawRows(x, st, B, bx, by, cur, sh, W);

    // The credit: cover, song and artist.
    const fy = H - padB - footH;
    const colour = st.v('--ctx', 'rgba(251, 251, 250, 0.6)');
    let tx = padX;
    if (spec.cover) {
      // a soft shadow and a hairline, so a cover the colour of the background ("All from cover") still has an edge
      x.save();
      x.shadowColor = 'rgba(0, 0, 0, 0.3)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
      x.fillStyle = colour; roundRect(x, padX, fy, coverSize, coverSize, 10); x.fill();
      x.restore();
      x.save();
      roundRect(x, padX, fy, coverSize, coverSize, 10); x.clip();
      x.drawImage(spec.cover, padX, fy, coverSize, coverSize);
      x.restore();
      x.save(); x.globalAlpha = 0.35; x.strokeStyle = colour; x.lineWidth = 1.5;
      roundRect(x, padX + 0.75, fy + 0.75, coverSize - 1.5, coverSize - 1.5, 9.5); x.stroke(); x.restore();
      tx += coverSize + 28;
    }
    if (L.scene === 'wall') wallLabel(x, st, spec, tx, fy, W - padX - tx, footH);
    else footerText(x, spec, tx, fy + footH / 2 - 44, W - padX - tx, colour);
    return { px: B.px, rows: B.rows.length, box: [bx, by, B.w || 0, B.h || 0], area };   // for tests
  }
  const FRAME = { code: 1 };

  function footerText(x, spec, l, t, maxW, colour) {
    const fit = (s, font) => {
      x.font = font; x.letterSpacing = '0px'; x.fontStretch = 'normal';
      if (widthOf(x, s) <= maxW) return s;
      let a = 0, b = s.length;
      while (a < b) { const m = (a + b + 1) >> 1; if (widthOf(x, s.slice(0, m).trimEnd() + '…') <= maxW) a = m; else b = m - 1; }
      return s.slice(0, a).trimEnd() + '…';
    };
    x.textBaseline = 'top'; x.textAlign = 'left';
    x.fillStyle = colour;
    const title = fit(spec.title, `700 38px ${FOOT_FONT}`); x.fillText(title, l, t);
    x.globalAlpha = 0.86;
    const artist = fit(spec.artist, `500 32px ${FOOT_FONT}`); x.fillText(artist, l, t + 52);
    x.globalAlpha = 1; x.textBaseline = 'alphabetic';
  }

  /* Rows of text, with the per-style treatment of words and paragraphs. */
  function drawRows(x, st, B, bx, by, cur, sh, W) {
    const L = st.look, f = st.font, p = B.px;
    setFont(x, f, p);
    const { asc, desc } = metrics(x);
    const base = (top) => top + (B.rowH - (asc + desc)) / 2 + asc;
    const box = BOX[L.kind];
    let y = by, para = -1;
    // paragraph boxes first (bubbles), so their rows can be laid out inside
    const paras = [];
    B.rows.forEach((r) => { (paras[r.para] ||= []).push(r); });
    paras.forEach((rows, pi) => {
      if (pi) y += B.paraGap;
      const pw = Math.max(...rows.map((r) => r.w));
      const bw = pw + (box ? box.x * 2 * p : 0);
      const bh = rows.length * B.rowH + (box ? box.y * 2 * p : 0);
      const left = L.align === 'left' ? bx : bx + (B.w - bw) / 2;
      if (L.kind === 'bubbles') {
        x.fillStyle = st.v('--bubble-cur', '#EDB183');
        x.beginPath(); x.roundRect(left, y, bw, bh, [1.05 * p, 1.05 * p, 1.05 * p, 0.28 * p]); x.fill();
      }
      let ry = y + (box ? box.y * p : 0);
      rows.forEach((r) => {
        const rowLeft = L.align === 'left' ? left + (box ? box.x * p : 0) : left + (bw - r.w) / 2;
        if (L.kind === 'mixed') {   // Mixed type: each word in its own face, some on a label
          let wx = rowLeft;
          r.words.forEach((word) => {
            const m = st.faces.get(word) || MIXED_PLAIN, ww = mixedWidth(x, st, word, p), k = setFace(x, st, m, p), s = m.face.upper ? word.toLocaleUpperCase() : word;
            const q = x.measureText(s), up = q.actualBoundingBoxAscent, down = q.actualBoundingBoxDescent, mid = ry + B.rowH / 2 + m.nudge * p, wb = mid + (up - down) / 2;
            if (m.label) { x.fillStyle = st.v(m.label === 1 ? '--mt-a' : '--mt-b', '#FFFFFF'); x.fillRect(wx, wb - up - 0.1 * p, ww, up + down + 0.2 * p); }
            paintText(x, s, wx + (m.label ? 0.12 * k : 0), wb, m.label === 1 ? st.v('--mt-a-ink', '#141216') : m.label === 2 ? st.v('--mt-b-ink', '#141216') : st.v('--fg', cur), sh);
            wx += ww + 0.24 * p;
          });
          setFont(x, f, p);
        } else paintText(x, r.words.join(' '), rowLeft, base(ry), cur, sh);
        ry += B.rowH;
      });
      y += bh;
      para = pi;
    });
    return para;
  }

  /* Mixed type: a face, a label and a nudge for each different word, in the order they come (special2.js has the faces). */
  const MIXED_PLAIN = { face: { mine: true, k: 1 }, label: 0, nudge: 0 };
  function mixedFaces(lines) {
    const m = new Map(), { FACES, LABELS, LATIN } = window.spKit;
    for (const w of lines.join(' ').split(/\s+/).filter(Boolean)) {
      const i = m.size;
      if (!m.has(w)) m.set(w, { face: LATIN.test(w) ? FACES[(i * 3) % FACES.length] : FACES[0], label: LABELS[(i + 1) % LABELS.length], nudge: [0, 0.04, -0.03, 0.02, -0.04][i % 5] });
    }
    return m;
  }
  function setFace(x, st, { face }, px) {   // returns the size used
    const k = px * face.k;
    if (face.mine) setFont(x, st.font, k); else setFont(x, { family: face.css, weight: (face.italic ? 'italic ' : '') + face.w, tracking: 0 }, k);
    return k;
  }
  function mixedWidth(x, st, word, px) {
    const m = st.faces.get(word) || MIXED_PLAIN, k = setFace(x, st, m, px), w = widthOf(x, m.face.upper ? word.toLocaleUpperCase() : word) + (m.label ? 0.24 * k : 0);
    setFont(x, st.font, px);
    return w;
  }

  /* ---------- The fourth set (special4.js) ---------- */
  /* Capsules: which words carry a picture (up to three a line, never side by side); a line without one has its longest word in a capsule. */
  function capsulesFor(lines) {
    const m = new Map(), { pictureFor, LATIN } = window.spKit; let k = 0;
    for (const line of lines) {
      const ws = line.split(/\s+/).filter(Boolean); let n = 0, near = -9;
      if (LATIN.test(line)) ws.forEach((w, i) => { const p = i - near > 2 && n < 3 ? pictureFor(w, true) : null; if (p) { if (!m.has(w)) m.set(w, { id: p.id, k: k++ % 3 }); near = i; n++; } });
      const long = ws.reduce((a, w) => (w.length > a.length ? w : a), '');
      if (!n && !m.has(long)) m.set(long, { k: k++ % 3 });
    }
    return m;
  }
  function capsuleWidth(x, st, word, px) { const c = st.caps.get(word); return widthOf(x, word) + (c ? (c.id ? 1.62 : 0.6) * px : 0); }
  /* Gallery: the credit is the museum's label. */
  function wallLabel(x, st, spec, l, t, maxW, h) {
    const w = (s, f) => { x.font = f; x.letterSpacing = '0px'; x.fontStretch = 'normal'; return widthOf(x, s); }, pad = 24;
    const wide = Math.min(maxW, Math.max(w(spec.title, `700 38px ${FOOT_FONT}`), w(spec.artist, `500 32px ${FOOT_FONT}`)) + pad * 2 + 2);
    x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.4)'; x.shadowBlur = 16; x.shadowOffsetY = 5; x.fillStyle = st.v('--card', '#EFE7DA'); x.fillRect(l, t, wide, h); x.restore();
    footerText(x, spec, l + pad, t + h / 2 - 44, wide - pad * 2, st.v('--card-ink', '#2A221A'));
  }
  function drawScene(x, st, B, bx, by, cur, W, H, area, spec) {
    const p = B.px, scene = st.look.scene, v = st.v, fg = v('--fg', cur), bg = v('--bg', '#000000'), kit = window.spKit.fourth, own = scene === 'capsules' ? capsuleWidth : st.look.width || null;
    const mix = (a, n, b) => (!n && b === 'transparent' ? clear(a) : `color-mix(in oklab, ${a} ${n}%, ${b})`), UI = (z, w = 600) => { x.font = `${w} ${z}px "Inter", ${FOOT_FONT}`; x.letterSpacing = '0px'; x.fontStretch = 'normal'; };
    const path = (d, l, t, z, box, fill, stroke) => { x.save(); x.translate(l, t); x.scale(z / box, z / box); const q = new Path2D(d); if (fill) { x.fillStyle = fill; x.fill(q); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = box * 0.09; x.lineCap = x.lineJoin = 'round'; x.stroke(q); } x.restore(); };
    const picture = (id, cx, cy, z, c) => path(WORD_ICONS[id][3], cx - z / 2, cy - z / 2, z, 256, c);
    const cut = (s, maxW) => { let t = s; while (t.length > 1 && widthOf(x, t) > maxW) t = t.slice(0, -2).trimEnd() + '…'; return t; };
    setFont(x, st.font, p);
    const { asc, desc } = metrics(x), cap = x.measureText('H').actualBoundingBoxAscent, gap = own ? 0.24 * p : widthOf(x, ' ');
    let y = by, no = 0;
    const rows = B.rows.map((r, i) => {
      if (i && r.para !== B.rows[i - 1].para) y += B.paraGap;
      const o = { text: r.words.join(' '), l: st.look.align === 'left' ? bx : (W - r.w) / 2, w: r.w, top: y, bl: y + (B.rowH - (asc + desc)) / 2 + asc, last: i === B.rows.length - 1 };
      let l = o.l;
      o.words = r.words.map((word) => { const w = own ? own(x, st, word, p) : widthOf(x, word), q = { word, l, w, no: no++ }; l += w + gap; return q; });
      y += B.rowH;
      return o;
    });
    const end = rows[rows.length - 1], bottom = y, say = (c = cur) => { setFont(x, st.font, p); x.fillStyle = c; rows.forEach((r) => x.fillText(r.text, r.l, r.bl)); };
    // What stands behind the block, on a clip's first frame too (the card before its lines).
    if (scene === 'cursor') { x.fillStyle = dots(40, [[20, 20, 1.6, mix(fg, 18, 'transparent')]]); x.fillRect(0, 0, W, H); }
    else if (scene === 'wall') { const lamp = v('--lamp', '#5A4530'); radial(x, W, H, 0.3, 0.42, 0.8, 0.6, [[0, mix(lamp, 78, 'transparent')], [0.72, mix(lamp, 0.4, 'transparent')]]); }
    st.look.ground?.({ x, W, H, v, mix, fg, bg, radial });   // the same for a style file's own
    if (!end) return;
    const wide = area.w;
    x.save();
    if (st.look.draw) st.look.draw({ x, st, B, rows, end, bottom, p, W, H, area, spec, cur, fg, bg, v, mix, UI, path, picture, cut, say, cap, asc, desc, roundRect, widthOf, setFont, radial });
    else if (scene === 'lock') {   // the notification, with the last two behind it
      const t = by - 1.35 * p, h = bottom + 0.5 * p - t, R = 0.42 * p, z = 0.6 * p;
      for (const [k, n] of [[2, 6], [1, 9]]) { x.fillStyle = mix(fg, n, bg); roundRect(x, area.l + wide * 0.0275 * k, t + h * 0.4 + 0.2 * p * k, wide * (1 - 0.055 * k), h * 0.6, R); x.fill(); }
      x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.3)'; x.shadowBlur = 0.4 * p; x.shadowOffsetY = 0.12 * p; x.fillStyle = mix(fg, 13, bg); roundRect(x, area.l, t, wide, h, R); x.fill(); x.restore();
      x.fillStyle = v('--acc', '#FFB08A'); roundRect(x, bx, t + 0.42 * p, z, z, z * 0.25); x.fill();
      picture('music-notes', bx + z / 2, t + 0.42 * p + z / 2, z * 0.66, v('--on-acc', '#2A130B'));
      UI(0.4 * p); x.fillStyle = v('--ctx', fg); x.textBaseline = 'middle';
      const when = widthOf(x, 'now');
      x.fillText(cut(spec.artist, wide - z - when - 2 * p), bx + z + 0.22 * p, t + 0.42 * p + z / 2 + 0.02 * p); x.fillText('now', area.l + wide - 0.6 * p - when, t + 0.42 * p + z / 2 + 0.02 * p);
      x.textBaseline = 'alphabetic'; say();
    } else if (scene === 'voice') {   // the message, played to its end
      const t = by - 1.75 * p, h = bottom + 0.45 * p - t, d = 1.1 * p, mid = t + 0.45 * p + d / 2, wave = v('--wave', '#6FE0B8'), ink = v('--on-cur', cur);
      x.fillStyle = v('--bubble-cur', '#0F4A45'); x.beginPath(); x.roundRect(area.l, t, wide, h, [0.55 * p, 0.55 * p, 0.14 * p, 0.55 * p]); x.fill();
      x.fillStyle = wave; x.beginPath(); x.arc(bx + d / 2, mid, d / 2, 0, 7); x.fill();
      path(kit.PLAY, bx + d * 0.2, mid - d * 0.31, d * 0.62, 24, bg);
      const l = bx + d + 0.4 * p, room = area.l + wide - 0.6 * p - l, step = Math.max(9, 0.13 * p), many = Math.floor(room / step), all = rows.flatMap((r) => r.words).flatMap((q) => [...kit.strokes({ text: q.word }, q.no), 0.12]);
      x.strokeStyle = wave; x.lineWidth = step * 0.52; x.lineCap = 'round'; x.beginPath();
      for (let i = 0; i < many; i++) { const a = Math.max(step * 0.1, all[i % all.length] * d * 0.5 - step * 0.26), X = l + (i + 0.5) * step; x.moveTo(X, mid - a); x.lineTo(X, mid + a); }
      x.stroke(); say(ink);
    } else if (scene === 'capsules') {
      rows.forEach((r) => r.words.forEach((q) => {
        const c = st.caps.get(q.word), k = c && v('--k' + c.k, '#FFB347'), ink = v('--k-ink', '#15110A'), h = 0.84 * p, mid = r.bl - cap / 2;
        if (c) { x.fillStyle = k; if (c.id) { roundRect(x, q.l, mid - h / 2, 1.5 * p, h, h / 2); x.fill(); picture(c.id, q.l + 0.75 * p, mid, 0.62 * p, ink); } else { roundRect(x, q.l, r.bl - cap - 0.2 * p, q.w, cap + 0.2 * p + Math.max(desc * 0.9, 0.2 * p), 0.56 * p); x.fill(); } }
        x.fillStyle = c && !c.id ? ink : cur; x.fillText(q.word, q.l + (c ? (c.id ? 1.62 : 0.3) * p : 0), r.bl);
      }));
    }
    x.restore();
  }

  /* ---------- The dialog ---------- */
  const dlg = $('shareDialog'), list = $('shareLines'), canvas = $('shareCanvas');
  const btnOpen = $('btnShareLines'), btnSend = $('btnShareSend'), btnSave = $('btnShareSave');
  const hint = $('shareHint'), status = $('shareStatus');
  if (!dlg || !list || !canvas || !btnOpen) return;
  const S = { lines: [], a: -1, b: -1, title: '', artist: '', cover: null, coverFor: '', format: store.get(FORMAT_KEY) === 'story' ? 'story' : 'square', gen: 0, blob: null, blobGen: -1, opener: null };
  const canShareFiles = (() => {
    try { return !!navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array(8)], 'card.png', { type: 'image/png' })] }); } catch { return false; }
  })();
  btnSend.hidden = !canShareFiles;

  // "Share lines" is offered whenever the Up next panel lists the song's lines.
  const songLines = $('songLines');
  const syncOpen = () => { btnOpen.hidden = !songLines.childElementCount; };
  new MutationObserver(syncOpen).observe(songLines, { childList: true });
  syncOpen();

  const picked = () => (S.a < 0 ? [] : S.lines.slice(S.a, S.b + 1).map((l) => l.text));
  function openShare() {
    const L = player.lyrics;
    if (!(L.kind === 'synced' || L.kind === 'plain') || !L.lines?.length) return;
    S.lines = L.lines.map((ln, i) => ({ text: (ln.text || '').replace(/\s+/g, ' ').trim(), i })).filter((l) => l.text);
    if (!S.lines.length) return;
    const item = player.item;
    S.title = item?.name || 'Unknown song';
    S.artist = (item?.artists || []).map((a) => a.name).join(', ') || item?.show?.name || '';
    $('shareSong').textContent = S.artist ? `${S.title} · ${S.artist}` : S.title;
    // Start with the line on screen (or the next one with words).
    const idx = currentView().idx;
    const k = S.lines.findIndex((l) => l.i >= idx);
    S.a = S.b = k >= 0 ? k : S.lines.length - 1;
    status.textContent = '';
    buildList();
    loadCover(item);
    markFormat();
    S.opener = document.activeElement;
    dlg.showModal();
    redraw();
    const sel = list.children[S.a];
    if (sel) list.scrollTop = sel.offsetTop - list.clientHeight / 2 + sel.offsetHeight / 2;
    // Start on the first picked line so the keyboard is where the eye is (Escape or Done close).
    sel?.focus({ preventScroll: true });
  }
  function buildList() {
    list.replaceChildren(...S.lines.map((l, k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'jump'; b.dataset.k = String(k);
      b.textContent = l.text;
      return b;
    }));
    markList();
  }
  function markList() {
    [...list.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k >= S.a && k <= S.b && S.a >= 0)));
    const n = S.a < 0 ? 0 : S.b - S.a + 1;
    hint.textContent = n ? `${n} of ${MAX_LINES} lines.` : 'Tap a line to start.';
    btnSend.disabled = btnSave.disabled = !n;
  }
  function pick(k) {
    const n = S.a < 0 ? 0 : S.b - S.a + 1;
    status.textContent = '';
    if (!n) { S.a = S.b = k; }
    else if (k === S.a - 1 || k === S.b + 1) {
      if (n >= MAX_LINES) { status.textContent = `Up to ${MAX_LINES} lines, so the card stays a short quote.`; return; }
      if (k < S.a) S.a = k; else S.b = k;
    } else if (k === S.a && n > 1) S.a++;
    else if (k === S.b && n > 1) S.b--;
    else if (k === S.a && n === 1) { S.a = S.b = -1; }
    else { S.a = S.b = k; }   // anywhere else: start again from that line
    markList(); redraw();
  }
  function loadCover(item) {
    const imgs = (item?.album?.images || item?.images || []).filter((i) => i?.url);
    // the smallest copy at least 200 px wide (drawn at 108 px), else the biggest there is
    const sorted = [...imgs].sort((a, b) => (a.width || 0) - (b.width || 0));
    const url = (sorted.find((i) => (i.width || 640) >= 200) || imgs[0])?.url || '';
    if (url === S.coverFor) return;
    S.coverFor = url; S.cover = null;
    if (!url) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';   // i.scdn.co allows it, so the card can still be saved (a canvas with a foreign image cannot)
    img.onload = () => { if (S.coverFor === url) { S.cover = img; redraw(); } };
    img.onerror = () => {};
    img.src = url;
  }
  function spec() { return { lines: picked(), title: S.title, artist: S.artist, cover: S.cover, format: S.format }; }
  /* Fonts first (canvas text silently falls back while a font is loading), then draw, then make the PNG ahead of
     a tap on Share: the share sheet must open within the tap's short window. */
  let frame = 0;
  function redraw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(async () => {
      const gen = ++S.gen;
      const sp = spec();
      const st = readStyle();
      await fontsReady(sp);
      if (gen !== S.gen) return;
      if (!sp.lines.length) { const c = canvas.getContext('2d'); paintBackground(c, canvas.width, canvas.height, st); }
      else drawCard(canvas, sp);
      canvas.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
      canvas.setAttribute('aria-label', sp.lines.length
        ? `Card preview: “${sp.lines.join(' / ')}”, ${sp.title}${sp.artist ? ', ' + sp.artist : ''}.` : 'Card preview: no lines picked.');
      S.blob = null;
      if (sp.lines.length) canvas.toBlob((b) => { if (gen === S.gen) { S.blob = b; S.blobGen = gen; } }, 'image/png');
    });
  }
  /* The style's font: its Google Fonts stylesheet first (loadFont adds it when the style is chosen; until it has
     arrived the font is unknown and canvas would draw a fallback), then the letters the card needs. */
  async function fontsReady(sp) {
    const st = readStyle();
    const wait = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
    // Mixed type and Source use other fonts too (asked for by special2.js when it first draws the style).
    const links = [...document.querySelectorAll('link[id^="font-"]')].filter((l) => !l.sheet && (l.id === 'font-' + shownFont() || ['mixed', 'code'].includes(st.look.kind)));
    await Promise.all(links.map((l) => wait(new Promise((r) => { l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); }))));
    const sample = sp.lines.join(' ') || 'Aa';
    const extra = ['lock', 'cursor'].includes(st.look.scene) ? ['600 40px "Inter"'] : st.look.kind === 'mixed' ? window.spKit.FACES.filter((f) => f.css).map((f) => `${f.italic ? 'italic ' : ''}${f.w} 64px ${f.css}`)
      : st.look.kind === 'code' ? ['400 40px "Space Mono"', '700 40px "Space Mono"'] : [];
    await Promise.all([
      ...extra.map((f) => wait(document.fonts.load(f, sample + sample.toLocaleUpperCase()))),
      wait(document.fonts.load(`${st.font.weight} 64px ${st.font.family}`, st.upper ? sample.toLocaleUpperCase() : sample)),
      wait(document.fonts.load(`700 38px ${FOOT_FONT}`, sp.title + sp.artist)),
      wait(document.fonts.load(`500 32px ${FOOT_FONT}`, sp.artist)),
    ]);
  }
  const blobNow = () => (S.blob && S.blobGen === S.gen ? Promise.resolve(S.blob)
    : new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The image could not be made.'))), 'image/png')));
  function fileName() {
    const slug = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    return [slug(S.artist), slug(S.title), 'lyrics'].filter(Boolean).join('-') + (S.format === 'story' ? '-story' : '') + '.png';
  }
  async function shareCard() {
    if (!picked().length) return;
    try {
      const blob = await blobNow();
      const file = new File([blob], fileName(), { type: 'image/png' });
      if (!navigator.canShare?.({ files: [file] })) { saveCard(); return; }
      await navigator.share({ files: [file], title: `${S.title}${S.artist ? ', ' + S.artist : ''}` });
      status.textContent = 'Shared.';
    } catch (err) {
      if (err?.name === 'AbortError') return;   // closed the share sheet
      status.textContent = err?.name === 'NotAllowedError' ? 'Sharing was blocked. Use Save image instead.' : 'Could not share the card. Use Save image instead.';
    }
  }
  async function saveCard() {
    if (!picked().length) return;
    try {
      const blob = await blobNow();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fileName(); a.hidden = true;
      dlg.appendChild(a);   // inside the dialog: everything outside a modal dialog is inert
      a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = `Saved as ${a.download}.`;
    } catch (err) {
      status.textContent = 'Could not save the card: ' + (err?.message || 'unknown error');
    }
  }
  function markFormat() {
    dlg.querySelectorAll('[data-card-format]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cardFormat === S.format)));
    dlg.dataset.format = S.format;
  }

  btnOpen.addEventListener('click', (e) => { e.stopPropagation(); openShare(); });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (b) pick(Number(b.dataset.k));
  });
  dlg.querySelectorAll('[data-card-format]').forEach((b) => b.addEventListener('click', () => {
    S.format = b.dataset.cardFormat; store.set(FORMAT_KEY, S.format); markFormat(); redraw();
  }));
  btnSend.addEventListener('click', shareCard);
  btnSave.addEventListener('click', saveCard);
  $('btnShareDone').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === dlg) dlg.close(); });   // a tap on the dimmed backdrop
  // Keys stay in the dialog: Escape closes only the dialog (not Up next behind it), "/" does not open Search behind it.
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  dlg.addEventListener('close', () => {
    S.gen++;   // drop any draw still waiting for fonts
    const back = S.opener && S.opener.isConnected && !S.opener.closest('[hidden]') ? S.opener : btnOpen;
    if (!btnOpen.hidden || back !== btnOpen) back.focus({ preventScroll: true });
  });
  // A style, font or colour change while the dialog is open (only possible by the cast TV or a test) redraws.
  new MutationObserver(() => { if (dlg.open) redraw(); }).observe(root, { attributes: true, attributeFilter: ['data-style', 'data-font', 'style'] });

  // For tests (and clip.js, 20 Dec): open the dialog, pick lines, draw any card.
  window.lyricCard = { open: openShare, pick, draw: drawCard, fontsReady, redraw, state: S, close: () => dlg.close(), MAX_LINES };   // redraw: clip.js
})();

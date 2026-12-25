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
     background. Styles whose letters sit on something of their own (Sticker, Label maker, Sticky notes, Chat, Slant,
     Receipt, Comic, Stamp, Flipboard, Duo, Colour block, Highlighter) draw that too, so every contrast pair is the one
     the style was checked with. Every selected line counts as "the current line" (all in --cur).
   - Separate file so the many hands working on lyrical.js don't collide with it. A classic script loaded after
     lyrical.js: it reads lyrical.js's globals (player, root, currentStyle, album, albumSet, blockColours, store,
     graphemes, STAMP_TILT, NOTE_TILT, TAPE_TILT, stackRows, currentView, $) and defines nothing global except
     window.lyricCard (for tests). Nothing runs on the TV. */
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
    songbook: { align: 'left' },
    notebook: { align: 'left', kind: 'notebook' },
    typewriter: { align: 'left' },
    terminal: { align: 'left', prefix: '> ' },
    subtitle: { place: 'bottom', maxEm: 0.075 },
    contrast: { maxEm: 0.13 },
    poster: { maxEm: 0.2 },
    solo: { maxEm: 0.16 }, flash: { maxEm: 0.16 }, punch: { maxEm: 0.18 },
    sticker: { kind: 'sticker' },
    labelmaker: { kind: 'tape', maxEm: 0.09 },
    stickynotes: { kind: 'notes', maxEm: 0.085 },
    chat: { kind: 'bubbles', align: 'left', maxEm: 0.07 },
    highlighter: { kind: 'marker' },
    slant: { kind: 'band', maxEm: 0.11 },
    receipt: { kind: 'receipt', align: 'left', maxEm: 0.075 },
    comic: { kind: 'balloon', maxEm: 0.085 },
    stamp: { kind: 'stamp', maxEm: 0.1 },
    headline: { kind: 'headline' },
    duo: { kind: 'duo' },
    block: { kind: 'block' },
    stack: { kind: 'stack' },
    bounce: { words: ['--cur', '--w2', '--w3'] },
    wavy: { kind: 'wavy', words: ['--cur', '--w2'] },
    echo: { kind: 'echo' },
    underline: { kind: 'underline', lead: 1.34 },
    flipboard: { kind: 'cells', maxEm: 0.09 },
    cover: { align: 'left' }, sleeve: { align: 'left' },
    caption: { stroke: '--stroke', maxEm: 0.14 },
    instant: { kind: 'paper', maxEm: 0.09 },
    overprint: { pass: '--ink2' },
    teletext: { align: 'left', maxEm: 0.11 },
    chrome: { metal: true },
    mixtape: { kind: 'paper', align: 'left', maxEm: 0.09 },
    latetexts: { kind: 'bubbles', align: 'left', maxEm: 0.07, ink: '--on-cur' },
    starmap: { kind: 'stars', lead: 2.1, maxEm: 0.1 },
    source: { kind: 'code', align: 'left', quote: true, lead: 1.4, maxEm: 0.085 },
    slab: { kind: 'stack', block: true },
    static: { kind: 'letters', maxEm: 0.2 },
    mixedtype: { kind: 'mixed', lead: 1.24, maxEm: 0.15 },
    carousel: { hand: 'drum', lead: 1.24, maxEm: 0.13 },
    concertina: { kind: 'stack', stretch: true },
    extrude: { hand: 'solid', lead: 1.22, maxEm: 0.15 },
    slice: { hand: 'cut', lead: 1.08, maxEm: 0.16 },
    stripes: { hand: 'bars', lead: 1.26, maxEm: 0.12, narrow: 0.86 },
    corner: { hand: 'walls', lead: 1.16, maxEm: 0.17 },
    gravity: { hand: 'loose', lead: 1.2, maxEm: 0.15 },
    wordsearch: { kind: 'cells', search: true, maxEm: 0.075 },
    blueprint: { hand: 'plan', lead: 1.3, maxEm: 0.14 },
    confetti: { hand: 'burst', lead: 1.14, maxEm: 0.14, narrow: 0.9 },
    // special4.js. room: space kept clear round the lines for what they are drawn on, in em [each side, above, below].
    lockscreen: { scene: 'lock', align: 'left', lead: 1.2, maxEm: 0.09, room: [0.6, 1.5, 0.95] },
    voicenote: { scene: 'voice', align: 'left', lead: 1.2, maxEm: 0.09, room: [0.6, 1.9, 0.5] },
    suggested: { scene: 'search', align: 'left', lead: 1.24, maxEm: 0.09, room: [1.3, 0.45, 0.45] },
    cursors: { scene: 'cursor', lead: 1.5, maxEm: 0.13, room: [0.2, 0.2, 0.7] },
    capsules: { scene: 'capsules', lead: 1.22, maxEm: 0.14 },
    coldwindow: { scene: 'window', lead: 1.2, maxEm: 0.15, room: [0.1, 0, 0.5] },
    autofocus: { scene: 'focus', lead: 1.34, maxEm: 0.13, room: [0.4, 0.2, 0.2] },
    gallery: { scene: 'wall', align: 'left', maxEm: 0.12 },
    shopsigns: { scene: 'signs', lead: 1.5, maxEm: 0.13 },
  };

  /* ---------- Reading the style ---------- */
  function readStyle() {
    const s = getComputedStyle(root);
    const v = (k, d = '') => s.getPropertyValue(k).trim() || d;
    const look = { align: 'centre', place: 'centre', kind: 'text', ...(LOOKS[currentStyle] || {}) };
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
      return layout(Math.floor(a * 10) / 10, brk);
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
    aurora(x, W, H) {
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#0B2226'); g.addColorStop(0.5, '#1B1A2A'); g.addColorStop(1, '#2A1220');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      radial(x, W, H, 0.7, 0.2, 0.4, 0.4, [[0, 'rgba(22, 70, 78, 0.8)'], [0.7, 'rgba(22, 70, 78, 0)']]);
      radial(x, W, H, 0.74, 0.7, 0.55, 0.6, [[0, 'rgba(118, 38, 56, 0.92)'], [0.72, 'rgba(118, 38, 56, 0)']]);
      radial(x, W, H, 0.28, 0.32, 0.6, 0.55, [[0, 'rgba(30, 85, 92, 0.95)'], [0.72, 'rgba(30, 85, 92, 0)']]);
    },
    retro(x, W, H) {
      const b = Math.round(Math.min(W, H) * 0.026);
      ['#B4462B', '#E3A72F', '#E8742B'].forEach((c, i) => { x.fillStyle = c; x.fillRect(0, i * b, W, b); x.fillRect(0, H - (i + 1) * b, W, b); });
    },
    terminal(x, W, H) {
      x.fillStyle = 'rgba(0, 0, 0, 0.3)';
      for (let y = 2; y < H; y += 3) x.fillRect(0, y, W, 1);
      radial(x, W, H, 0.5, 0.5, 1.15, 0.95, [[0.55, 'rgba(0, 0, 0, 0)'], [1, 'rgba(0, 0, 0, 0.6)']]);
    },
    haze(x, W, H) {   // the two soft washes (the first CSS gradient is on top, so drawn last)
      const v = (k, d) => { const c = getComputedStyle(root).getPropertyValue(k).trim(); return /^#[0-9a-f]{6}$/i.test(c) ? c : d; };
      const b = v('--wash-b', '#1D4650'), a = v('--wash-a', '#3B2D58');
      radial(x, W, H, 0.74, 0.72, 0.65, 0.6, [[0, b], [0.72, b + '00']]);
      radial(x, W, H, 0.28, 0.3, 0.7, 0.6, [[0, a], [0.72, a + '00']]);
    },
    rewind(x, W, H) {   // the navy tape picture, scanlines and the dark corners
      const g = x.createLinearGradient(0, 0, 0, H * 0.7); g.addColorStop(0, '#151A36'); g.addColorStop(1, '#0A0B14');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      radial(x, W, H, 0.5, 0.5, 1.2, 1, [[0.55, 'rgba(0, 0, 0, 0)'], [1, 'rgba(0, 0, 0, 0.6)']]);
      x.fillStyle = 'rgba(0, 0, 0, 0.34)';
      for (let y = 2; y < H; y += 4) x.fillRect(0, y, W, 2);
    },
    overprint(x, W, H) {   // the paper's fine grain
      x.fillStyle = dots(3, [[1.5, 1.5, 0.6, 'rgba(60, 40, 20, 0.1)']]); x.fillRect(0, 0, W, H);
      x.fillStyle = dots(5, [[1, 2, 0.5, 'rgba(60, 40, 20, 0.07)']]); x.fillRect(0, 0, W, H);
    },
    led(x, W, H) {   // the grid of unlit LEDs
      const c = Math.max(6, Math.round(W / 154));
      x.fillStyle = dots(c, [[c / 2, c / 2, c * 0.4, '#1A1309']]); x.fillRect(0, 0, W, H);
    },
    horizon(x, W, H) {   // night sky with a low warm glow above the plane
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0C0F22'); g.addColorStop(0.26, '#1A1D3D'); g.addColorStop(0.6, '#0C0F22');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      radial(x, W, H, 0.5, 0.24, 0.9, 0.26, [[0, 'rgba(237, 177, 131, 0.24)'], [0.72, 'rgba(237, 177, 131, 0)']]);
    },
    teletext(x, W, H) {   // the row of block graphics along the top
      const cols = ['#FF0000', '#00FF00', '#FFFF00', '#0000FF', '#FF00FF', '#00FFFF'];
      const b = Math.round(W / 40), top = Math.round(H * 0.045), l = Math.round(W * 0.06), w = W - 2 * l;
      for (let i = 0, n = Math.floor(w / b); i < n; i++) { x.fillStyle = cols[Math.floor((i / n) * 6)]; x.fillRect(l + i * b, top, b - 3, Math.round(b * 0.6)); }
    },
    chrome(x, W, H) {   // the cold glow behind the letters
      radial(x, W, H, 0.5, 0.42, 0.7, 0.45, [[0, 'rgba(88, 110, 200, 0.22)'], [0.7, 'rgba(88, 110, 200, 0)']]);
      radial(x, W, H, 0.82, 0.86, 0.4, 0.3, [[0, 'rgba(170, 90, 200, 0.16)'], [0.7, 'rgba(170, 90, 200, 0)']]);
    },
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
    karaoke(x, W, H) { radial(x, W, H, 0.5, 0.45, 0.8, 0.7, [[0, 'rgba(74, 32, 84, 0.5)'], [0.75, 'rgba(74, 32, 84, 0)']]); },
    typewriter(x, W, H) { radial(x, W, H, 0.5, 0.42, 1.2, 0.95, [[0.62, 'rgba(120, 95, 50, 0)'], [1, 'rgba(120, 95, 50, 0.14)']]); },
    comic(x, W, H) {
      const s = Math.min(W, H) * 0.024, r = s * 0.24;
      x.fillStyle = '#D8925C';
      for (const off of [0, s / 2]) {
        for (let y = off + s / 2; y < H + s; y += s) for (let cx = off + s / 2; cx < W + s; cx += s) { x.beginPath(); x.arc(cx, y, r, 0, 7); x.fill(); }
      }
    },
  };
  function paintBackground(x, W, H, st) {
    const blockNow = st.look.kind === 'block' ? blockOnScreen() : null;
    x.fillStyle = blockNow ? blockNow.bg : st.v('--bg', '#0D0B0A');
    x.fillRect(0, 0, W, H);
    if (blockNow) return;
    // "All from cover" replaces the style's surface with a soft glow from the cover (coverVars in lyrical.js).
    const over = typeof albumSet === 'object' && albumSet ? albumSet['--surface'] : undefined;
    if (over !== undefined) {
      const glow = typeof myOn === 'function' && myOn() ? null : album.palette?.full?.glow;   // a style of your own is flat
      if (/radial-gradient/.test(over) && glow) radial(x, W, H, 0.18, 0.12, 0.95, 0.85, [[0, glow], [0.72, 'rgba(0, 0, 0, 0)']]);
      return;
    }
    SURFACES[currentStyle]?.(x, W, H);
  }
  function blockOnScreen() {
    const B = blockColours();
    const k = Number(document.getElementById('stage')?.dataset.block);
    return B[Number.isInteger(k) && k >= 0 && k < B.length ? k : 0];
  }

  /* ---------- Shapes ---------- */
  function roundRect(x, l, t, w, h, r) { x.beginPath(); x.roundRect(l, t, w, h, r); }
  function tilted(x, cx, cy, deg, fn) { x.save(); x.translate(cx, cy); x.rotate(deg * Math.PI / 180); x.translate(-cx, -cy); fn(); x.restore(); }

  /* ---------- Laying out the lines ----------
     A block is a list of paragraphs (one per lyric line), each a list of rows, each a list of words.
     Returns { px, rows: [{ words, w, para }], w, h, rowH, ok }. */
  function layoutBlock(x, st, lines, px, maxW, maxH, brk) {
    const L = st.look, f = st.font;
    setFont(x, f, px);
    const lead = Math.max(f.leading, L.lead || 0, st.upper && lines.some((t) => MARKS.test(t)) ? 1.2 : 0);
    const rowH = px * lead;
    const tape = L.kind === 'tape', own = L.kind === 'mixed' ? mixedWidth : L.scene === 'signs' ? signWidth : L.scene === 'capsules' ? capsuleWidth : null;
    const padX = tape ? 0.42 * px : 0;
    const opts = { allowBreak: brk, balance: L.align !== 'left' };
    if (tape) { opts.wordW = (w) => widthOf(x, w) + padX * 2; opts.gap = 0.3 * px; }
    if (own) { opts.wordW = (w) => own(x, st, w, px); opts.gap = 0.24 * px; }
    const box = BOX[L.kind];
    const innerW = maxW - (box ? box.x * 2 * px : 0);
    // Notebook keeps every row on a rule, so no extra gap between lines.
    const paraGap = (box ? box.gap : tape ? 0.34 : L.kind === 'underline' ? 0.3 : L.kind === 'notebook' ? 0 : 0.24) * px;
    const rows = []; let h = 0, w = 0;
    for (let p = 0; p < lines.length; p++) {
      const wrapped = wrap(x, lines[p], innerW, opts);
      if (!wrapped) return { ok: false };
      const rowGap = tape ? 0.34 * px : 0;
      wrapped.forEach((words, r) => {
        const rw = tape || own ? words.reduce((n, word) => n + opts.wordW(word), 0) + opts.gap * (words.length - 1) : widthOf(x, words.join(' '));
        rows.push({ words, w: rw, para: p, first: r === 0, last: r === wrapped.length - 1 });
        w = Math.max(w, rw);
      });
      h += wrapped.length * (tape ? rowH * 0.94 + rowGap : rowH) - (tape ? rowGap : 0) + (box ? box.y * 2 * px : 0) + (p ? paraGap : 0);
    }
    if (box) w += box.x * 2 * px;
    return { ok: w <= maxW + 0.5 && h <= maxH + 0.5, px, rows, w, h, rowH, paraGap, lead };
  }
  // Paragraph boxes: padding (em) round each lyric line and the gap between boxes.
  const BOX = { notes: { x: 0.5, y: 0.42, gap: 0.42 }, bubbles: { x: 0.8, y: 0.45, gap: 0.32 }, sticker: { x: 0.14, y: 0.06, gap: 0.3 } };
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
    if (L.prefix) lines = lines.map((t) => L.prefix + t);
    if (L.quote) lines = lines.map((t) => `"${t}"`);
    if (L.kind === 'mixed') st.faces = mixedFaces(lines);
    if (L.scene === 'signs') st.signs = signsFor(lines);
    if (L.scene === 'capsules') st.caps = capsulesFor(lines);
    paintBackground(x, W, H, st);

    const [padT, padX, padB] = F.pad;
    const coverSize = Math.round(W * 0.1);
    const footH = coverSize;
    const footGap = Math.round(W * 0.06);
    let area = { l: padX, t: padT, w: W - padX * 2, h: H - padT - padB - footH - footGap };
    // Duo: lyrics on the ink panel, the credit on the white panel below it.
    let duoSplit = 0;
    if (L.kind === 'duo') {
      duoSplit = Math.round(H - padB - footH - footGap * 1.2);
      x.fillStyle = st.v('--duo-bg', '#0D0B0A'); x.fillRect(0, 0, W, duoSplit);
      x.fillStyle = '#FBFBFA'; x.fillRect(0, duoSplit, W, H - duoSplit);
      area = { l: padX, t: padT, w: W - padX * 2, h: duoSplit - padT - footGap * 0.8 };
    }
    // Receipt: the lyrics and the credit are printed on a strip of paper.
    if (L.kind === 'receipt') area = { l: W * 0.17 + 44, t: padT + 60, w: W * 0.66 - 88, h: H - padT - padB - 60 - 140 };

    const frame = FRAME[L.kind] || 0;   // room (em) the frame or balloon round the block takes
    const [roomX, above, below] = L.room || [frame, frame, frame];
    const maxPx = W * (L.maxEm || F.maxEm);
    const lo = 20;
    let block;
    if (L.kind === 'stack') {
      block = layoutStack(x, st, lines, L.stretch ? { ...area, h: area.h * 1.6 } : area, maxPx);   // Concertina squashes its rows afterwards
      if (L.stretch) block.h = Math.min(block.h, area.h);
    } else if (L.kind === 'cells') block = layoutCells(x, st, lines, area, maxPx);
    else {
      // A balloon holds the text in its middle 1/1.47 (clear of the ellipse's curve); frames take room round it.
      const sizeFor = (px, brk) => (L.kind === 'balloon'
        ? layoutBlock(x, st, lines, px, area.w / 1.47, (area.h / 1.3 - 0.4 * px) / 1.47, brk)
        : layoutBlock(x, st, lines, px, (area.w - roomX * 2 * px) * (L.narrow || 1), area.h - (above + below) * px, brk));
      block = fitSize(sizeFor, lo, maxPx);
    }
    const B = block;
    const bx = L.align === 'left' ? area.l + (L.kind === 'balloon' ? 0 : roomX * B.px) : area.l + (area.w - B.w) / 2;
    let by = area.t + (area.h - B.h + (above - below) * B.px) / 2;
    if (L.place === 'bottom') by = area.t + area.h - B.h;
    const sh = shadows(st.v('--cur-shadow'), B.px);
    const cur = st.v(st.look.ink || '--cur', '#FBFBFA');

    // Shapes behind the whole block
    if (L.kind === 'band') {
      tilted(x, W / 2, by + B.h / 2, 2.4, () => {
        x.fillStyle = st.v('--band', '#EDB183');
        x.fillRect(-W, by - 0.16 * B.px, W * 3, B.h + 0.34 * B.px);
        drawRows(x, st, B, bx, by, cur, sh, W);
      });
    } else if (L.kind === 'stamp') {
      const deg = (typeof STAMP_TILT !== 'undefined' ? STAMP_TILT[0] : -4) * 0.8;
      tilted(x, bx + B.w / 2, by + B.h / 2, deg, () => {
        const p = B.px, bw = Math.max(3, 0.07 * p), ow = Math.max(1.5, 0.03 * p), off = Math.max(3, 0.06 * p);
        const l = bx - 0.42 * p, t = by - 0.16 * p, w = B.w + 0.84 * p, h = B.h + 0.32 * p;
        x.strokeStyle = cur;
        x.lineWidth = bw; roundRect(x, l + bw / 2, t + bw / 2, w - bw, h - bw, 0.1 * p); x.stroke();
        x.lineWidth = ow; x.strokeRect(l - off - ow / 2, t - off - ow / 2, w + 2 * off + ow, h + 2 * off + ow);
        drawRows(x, st, B, bx, by, cur, sh, W);
      });
    } else if (L.kind === 'balloon') {
      // the balloon and its tail (about 0.3 of the balloon's height below it) centred in the space above the credit
      const rx = (B.w * 1.47) / 2, ry = (B.h * 1.47) / 2 + 0.2 * B.px;
      const cx = W / 2, cy = area.t + (area.h - ry * 2.6) / 2 + ry;
      by = cy - B.h / 2;
      const bw = Math.max(4, 0.06 * B.px);
      x.save();
      x.lineWidth = bw; x.strokeStyle = '#0D0B0A'; x.fillStyle = '#FBFBFA'; x.lineJoin = 'round';
      x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      // the tail, from under the balloon towards the bottom left, joined without a line
      const tx = cx - rx * 0.32, ty = cy + ry * 0.9;
      x.beginPath(); x.moveTo(tx - rx * 0.12, ty - bw * 2); x.lineTo(tx - rx * 0.3, ty + ry * 0.42); x.lineTo(tx + rx * 0.12, ty - bw * 2); x.closePath();
      x.fill(); x.stroke();
      x.fillRect(tx - rx * 0.12 + bw, ty - bw * 3.2, rx * 0.24 - bw * 2, bw * 2.6);
      x.restore();
      drawRows(x, st, B, cx - B.w / 2, by, cur, sh, W);
    } else if (L.kind === 'receipt') {
      const l = W * 0.17, w = W * 0.66, t = padT, b = H - padB + 40;
      x.save();
      x.shadowColor = 'rgba(0, 0, 0, 0.45)'; x.shadowBlur = 40;
      x.fillStyle = st.v('--paper', '#FBFBFA');
      x.beginPath(); x.moveTo(l, b);
      for (let i = 0, n = Math.ceil(w / 14); i <= n; i++) x.lineTo(Math.min(l + w, l + i * 14), t + (i % 2 ? 0 : 10));
      x.lineTo(l + w, b); x.closePath(); x.fill();
      x.restore();
      drawRows(x, st, B, bx, by, cur, sh, W);
      // the dashed rule and the credit, printed under the lines
      const ry = b - 150;
      x.fillStyle = st.v('--ctx-far', 'rgba(13, 11, 10, 0.52)');
      for (let px = l + 44; px < l + w - 44; px += 14) x.fillRect(px, ry, 8, 3);
      footerText(x, spec, l + 44, ry + 26, w - 88, st.v('--ctx', 'rgba(13, 11, 10, 0.64)'), st.upper);
    } else if (L.kind === 'headline') {
      const p = B.px, l = Math.min(bx, area.l + area.w * 0.08), r = Math.max(bx + B.w, area.l + area.w * 0.92);
      x.fillStyle = cur;
      x.fillRect(l, by - 0.3 * p - Math.max(3, 0.06 * p), r - l, Math.max(3, 0.06 * p));
      const dh = Math.max(6, 0.1 * p), y2 = by + B.h + 0.34 * p - dh;
      x.fillRect(l, y2, r - l, dh * 0.3); x.fillRect(l, y2 + dh * 0.7, r - l, dh * 0.3);
      drawRows(x, st, B, bx, by, cur, sh, W);
    } else if (L.kind === 'paper') {
      // Instant: the lines written on a white photo strip, straight, with a soft shadow
      const p = B.px, l = bx - 0.5 * p, t = by - 0.4 * p, w = B.w + p, h = B.h + 0.8 * p;
      x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.4)'; x.shadowBlur = 0.4 * p; x.shadowOffsetY = 0.12 * p;
      x.fillStyle = st.v('--paper', '#FBFBF7'); roundRect(x, l, t, w, h, 6); x.fill(); x.restore();
      drawRows(x, st, B, bx, by, cur, sh, W);
    } else if (L.search) drawSearch(x, st, B, area, cur);
    else if (L.kind === 'cells') drawCells(x, st, B, area, cur);
    else if (L.stretch) drawStretch(x, st, B, area);
    else if (L.kind === 'stack') drawStack(x, st, B, area, sh);
    else if (L.hand) drawHand(x, st, B, by, cur, W, H, area);
    else if (L.scene) drawScene(x, st, B, bx, by, cur, W, H, area, spec);
    else if (L.kind === 'block') drawRows(x, st, B, bx, by, blockOnScreen().fg, sh, W);
    else if (L.kind === 'notebook') {
      // ruled lines under the words, the red margin on the left
      x.fillStyle = '#B7C6E4';
      const first = by + B.rowH * 0.92;
      for (let y = first - Math.ceil((first - 0) / B.rowH) * B.rowH; y < H; y += B.rowH) x.fillRect(0, y, W, 2);
      x.fillStyle = '#E59A9A'; x.fillRect(Math.round(W * 0.07) - 1, 0, 2, H);
      drawRows(x, st, B, Math.max(bx, W * 0.07 + 0.4 * B.px), by, cur, sh, W);
    } else drawRows(x, st, B, bx, by, cur, sh, W);

    // The credit: cover, song and artist (Receipt prints its own on the paper).
    if (L.kind !== 'receipt') {
      const fy = H - padB - footH;
      const colour = L.kind === 'duo' ? 'rgba(13, 11, 10, 0.74)' : L.kind === 'block' ? blockOnScreen().fg : st.v('--ctx', 'rgba(251, 251, 250, 0.6)');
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
      else footerText(x, spec, tx, fy + footH / 2 - 44, W - padX - tx, colour, false, L.kind === 'block');
    }
    return { px: block.px, rows: block.rows.length, box: [bx, by, B.w || 0, B.h || 0], area };   // for tests
  }
  const FRAME = { code: 1, stamp: 0.6, band: 0.3, headline: 0.5, balloon: 1, sticker: 0.1, paper: 0.5 };

  function footerText(x, spec, l, t, maxW, colour, upper, solid) {
    const fit = (s, font) => {
      x.font = font; x.letterSpacing = '0px'; x.fontStretch = 'normal';
      if (widthOf(x, s) <= maxW) return s;
      let a = 0, b = s.length;
      while (a < b) { const m = (a + b + 1) >> 1; if (widthOf(x, s.slice(0, m).trimEnd() + '…') <= maxW) a = m; else b = m - 1; }
      return s.slice(0, a).trimEnd() + '…';
    };
    const up = (s) => (upper ? s.toLocaleUpperCase() : s);
    x.textBaseline = 'top'; x.textAlign = 'left';
    x.fillStyle = colour;
    const title = fit(up(spec.title), `700 38px ${FOOT_FONT}`); x.fillText(title, l, t);
    x.globalAlpha = solid ? 0.8 : 0.86;
    const artist = fit(up(spec.artist), `500 32px ${FOOT_FONT}`); x.fillText(artist, l, t + 52);
    x.globalAlpha = 1; x.textBaseline = 'alphabetic';
  }

  /* Rows of text, with the per-style treatment of words and paragraphs. */
  function drawRows(x, st, B, bx, by, cur, sh, W) {
    const L = st.look, f = st.font, p = B.px;
    setFont(x, f, p);
    const { asc, desc } = metrics(x);
    const base = (top) => top + (B.rowH - (asc + desc)) / 2 + asc;
    const box = BOX[L.kind];
    const wordColours = L.words ? L.words.map((k) => st.v(k, cur)) : null;
    let y = by, wordNo = 0, letterNo = 0, para = -1;
    // paragraph boxes first (notes, bubbles), so their rows can be laid out inside
    const paras = [];
    B.rows.forEach((r) => { (paras[r.para] ||= []).push(r); });
    paras.forEach((rows, pi) => {
      if (pi) y += B.paraGap;
      const pw = Math.max(...rows.map((r) => r.w));
      const bw = pw + (box ? box.x * 2 * p : 0);
      const tape = L.kind === 'tape';
      const rowsH = rows.length * (tape ? B.rowH * 0.94 + 0.34 * p : B.rowH) - (tape ? 0.34 * p : 0);
      const bh = rowsH + (box ? box.y * 2 * p : 0);
      const left = L.align === 'left' ? bx : bx + (B.w - bw) / 2;
      const tilt = L.kind === 'notes' ? (NOTE_TILT[pi % NOTE_TILT.length] * 0.5) : L.kind === 'sticker' ? (pi % 2 ? 2.2 : -2.6) : 0;
      tilted(x, left + bw / 2, y + bh / 2, tilt, () => {
        if (L.kind === 'notes') {
          const tone = st.v(['--note-a', '--note-b', '--note-c'][pi % 3], '#EDB183');
          x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.35)'; x.shadowBlur = 0.3 * p; x.shadowOffsetY = 0.1 * p;
          x.fillStyle = tone; x.fillRect(left, y, bw, bh); x.restore();
          const g = x.createLinearGradient(0, y, 0, y + bh * 0.15); g.addColorStop(0, 'rgba(0, 0, 0, 0.07)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          x.fillStyle = g; x.fillRect(left, y, bw, bh);
        } else if (L.kind === 'bubbles') {
          x.fillStyle = st.v('--bubble-cur', '#EDB183');
          x.beginPath(); x.roundRect(left, y, bw, bh, [1.05 * p, 1.05 * p, 1.05 * p, 0.28 * p]); x.fill();
        }
        let ry = y + (box ? box.y * p : 0);
        rows.forEach((r) => {
          const rowLeft = L.align === 'left' ? left + (box ? box.x * p : 0) : left + (bw - r.w) / 2;
          const bl = base(ry);
          const text = L.kind === 'notes' ? '#0D0B0A' : cur;
          if (L.kind === 'tape') {
            let wx = rowLeft;
            r.words.forEach((word, i) => {
              const ww = widthOf(x, word) + 0.84 * p;
              tilted(x, wx + ww / 2, ry + B.rowH * 0.47, TAPE_TILT[(wordNo + i) % TAPE_TILT.length] * 0.8, () => {
                x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.28)'; x.shadowBlur = 0.08 * p; x.shadowOffsetY = 0.04 * p;
                x.fillStyle = st.v('--tape', '#0D0B0A'); x.fillRect(wx, ry, ww, B.rowH * 0.94); x.restore();
                const g = x.createLinearGradient(0, ry, 0, ry + B.rowH * 0.94);
                g.addColorStop(0, 'rgba(255, 255, 255, 0.07)'); g.addColorStop(0.4, 'rgba(255, 255, 255, 0)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
                x.fillStyle = g; x.fillRect(wx, ry, ww, B.rowH * 0.94);
                paintText(x, word, wx + 0.42 * p, base(ry - B.rowH * 0.03), '#FBFBFA', sh);
              });
              wx += ww + 0.3 * p;
            });
            wordNo += r.words.length;
            ry += B.rowH * 0.94 + 0.34 * p;
            return;
          }
          if (L.kind === 'mixed') {   // Mixed type: each word in its own face, some on a label
            let wx = rowLeft;
            r.words.forEach((word, i) => {
              const m = st.faces.get(word) || MIXED_PLAIN, ww = mixedWidth(x, st, word, p), k = setFace(x, st, m, p), s = m.face.upper ? word.toLocaleUpperCase() : word;
              const q = x.measureText(s), up = q.actualBoundingBoxAscent, down = q.actualBoundingBoxDescent, mid = ry + B.rowH / 2 + m.nudge * p, wb = mid + (up - down) / 2;
              if (m.label) { x.fillStyle = st.v(m.label === 1 ? '--mt-a' : '--mt-b', '#FFFFFF'); x.fillRect(wx, wb - up - 0.1 * p, ww, up + down + 0.2 * p); }
              paintText(x, s, wx + (m.label ? 0.12 * k : 0), wb, m.label === 1 ? st.v('--mt-a-ink', '#141216') : m.label === 2 ? st.v('--mt-b-ink', '#141216') : st.v('--fg', cur), sh);
              wx += ww + 0.24 * p;
            });
            setFont(x, f, p);
            ry += B.rowH;
            return;
          }
          if (L.kind === 'letters') { drawLetters(x, st, r.words, rowLeft, bl, p, asc, desc, cur); ry += B.rowH; return; }
          if (L.kind === 'code' && r.first) {   // Source: the line's number in the margin
            x.save(); x.fillStyle = st.v('--ctx-far', '#868C9D'); x.textAlign = 'right'; x.font = `400 ${0.6 * p}px "Space Mono", ui-monospace, monospace`; x.letterSpacing = '0px';
            x.fillText(String(r.para + 1), rowLeft - 0.5 * p, bl); x.restore();
          }
          if (L.kind === 'stars') {   // Star map: a star over each word, joined along the row; the last one is the lyric colour
            const space = widthOf(x, ' '), last = r === B.rows[B.rows.length - 1], fg = st.v('--fg', cur);
            let wx = rowLeft;
            const pts = r.words.map((word) => { const ww = widthOf(x, word), o = { word, l: wx, c: wx + ww / 2, t: bl - (1.2 + [0.1, -0.12, 0.04, -0.06][wordNo % 4]) * p }; wx += ww + space; wordNo++; return o; });
            x.save(); x.strokeStyle = st.v('--link', 'rgba(236, 238, 246, 0.5)'); x.lineWidth = Math.max(2, 0.03 * p); x.lineCap = 'round';
            pts.slice(1).forEach((q, i) => { x.beginPath(); x.moveTo(pts[i].c, pts[i].t); x.lineTo(q.c, q.t); x.stroke(); }); x.restore();
            pts.forEach((q, i) => {
              const hot = last && i === pts.length - 1;
              x.save(); x.translate(q.c, q.t); x.scale((hot ? 0.36 : 0.2) * p, (hot ? 0.36 : 0.2) * p); x.fillStyle = hot ? cur : fg; x.fill(new Path2D(window.spKit.STAR)); x.restore();
              paintText(x, q.word, q.l, bl, hot ? cur : fg, sh);
            });
            ry += B.rowH;
            return;
          }
          if (L.kind === 'marker') {
            x.fillStyle = st.v('--mark', '#FFE45C');
            const top = bl - asc * 0.98, hgt = (asc + desc) * 0.86;
            roundRect(x, rowLeft - 0.12 * p, top + (asc + desc) * 0.06, r.w + 0.24 * p, hgt, 0.12 * p); x.fill();
          }
          if (L.kind === 'echo') {
            const str = r.words.join(' ');
            [[0.15, '--e3', 0.45], [0.1, '--e2', 0.72], [0.05, '--e1', 1]].forEach(([o, k, a]) => {
              x.save(); x.globalAlpha = a; x.strokeStyle = st.v(k, '#D4636E'); x.lineWidth = Math.max(1.5, 0.022 * p); x.lineJoin = 'round';
              x.strokeText(str, rowLeft + o * p, bl + o * p); x.restore();
            });
            x.save(); x.strokeStyle = st.v('--echo-edge', '#0D0B0A'); x.lineWidth = 0.06 * p; x.lineJoin = 'round';
            x.strokeText(str, rowLeft, bl); x.restore();
          }
          if (wordColours || L.kind === 'wavy' || L.kind === 'underline') {
            let wx = rowLeft;
            const space = widthOf(x, ' ');
            r.words.forEach((word) => {
              const colour = wordColours ? wordColours[wordNo % wordColours.length] : cur;
              const ww = widthOf(x, word);
              if (L.kind === 'wavy') {
                let lx = wx;
                for (const g of graphemes(word)) {
                  paintText(x, g, lx, bl + Math.sin(letterNo * 0.62) * 0.065 * p, colour, sh);
                  lx += widthOf(x, g); letterNo++;
                }
              } else paintText(x, word, wx, bl, colour, sh);
              if (L.kind === 'underline') { x.fillStyle = st.v('--lit', '#D4636E'); x.fillRect(wx, bl + 0.2 * p, ww - (f.tracking * p), Math.max(2, 0.08 * p)); }
              wx += ww + space; wordNo++;
            });
          } else {
            if (L.metal) {   // Chrome: the metal gradient on each row, bright, a dark band across the middle, bright
              const g = x.createLinearGradient(0, bl - asc, 0, bl + desc);
              const hi = st.v('--chrome-hi', '#FFFFFF'), mid = st.v('--chrome-mid', '#C9D1E0');
              [[0.1, hi], [0.44, mid], [0.53, text], [0.64, mid], [0.94, hi]].forEach(([o, c]) => g.addColorStop(o, c));
              paintText(x, r.words.join(' '), rowLeft, bl, g, sh);
              ry += B.rowH;
              return;
            }
            if (L.pass) {   // Overprint: the pink pass, printed a little off register; both inks multiply as on screen
              x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = st.v(L.pass, '#FF9ACB');
              x.fillText(r.words.join(' '), rowLeft + 0.05 * p, bl + 0.035 * p); x.restore();
              x.save(); x.globalCompositeOperation = 'multiply'; paintText(x, r.words.join(' '), rowLeft, bl, text, sh); x.restore();
              ry += B.rowH;
              return;
            }
            if (L.stroke) {   // Caption: the outline drawn behind the letters, as paint-order: stroke on screen
              x.save(); x.strokeStyle = st.v(L.stroke, '#000000'); x.lineWidth = Math.max(4, 0.16 * p); x.lineJoin = 'round';
              x.strokeText(r.words.join(' '), rowLeft, bl); x.restore();
            }
            paintText(x, r.words.join(' '), rowLeft, bl, text, sh);
          }
          ry += B.rowH;
        });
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
  /* Static: a row of letters with smaller letters on them, each word written with its own. */
  function drawLetters(x, st, words, l, bl, p, asc, desc, cur) {
    const str = words.join(' '), pad = Math.ceil(0.1 * p), c = document.createElement('canvas'), t = c.getContext('2d');
    c.width = Math.ceil(widthOf(x, str)) + pad * 2; c.height = Math.ceil(asc + desc);
    const mix = (part) => `color-mix(in oklab, ${cur} ${part}, ${st.v('--bg', '#000000')})`;
    const small = p < 130;   // small letters: whole in the lyrics colour with their cells a shade back, as album colours have them
    const solid = small ? '100%' : st.v('--st-solid', '42%'), cell = small ? '62%' : st.v('--st-cell', '100%');
    const q = Math.max(12, p * 0.115);
    t.font = `700 ${q}px "Space Mono", ui-monospace, monospace`; t.textBaseline = 'top'; t.fillStyle = mix(cell);
    const cw = widthOf(t, 'M'), space = widthOf(x, ' ');
    let wx = pad;
    words.forEach((w) => {
      const own = /^[\u0021-\u017F]+$/.test(w) ? [...w] : [...'#%&@8'], ww = widthOf(x, w);
      for (let r = 0; r * q < c.height; r++) for (let k = 0, n = Math.ceil(ww / cw); k < n; k++) t.fillText(own[(r * 3 + k) % own.length], wx + k * cw, r * q);
      wx += ww + space;
    });
    t.globalCompositeOperation = 'destination-in';
    setFont(t, st.font, p); t.fillText(str, pad, asc);
    x.fillStyle = mix(solid); x.fillText(str, l, bl);
    x.drawImage(c, l - pad, bl - asc);
  }

  /* Stack: each lyric line in rows of a word or two, every row as wide as the card allows; rows alternate colours. */
  function layoutStack(x, st, lines, area, maxPx) {
    const f = st.font;
    setFont(x, f, 100);
    const lead = Math.max(0.96, Math.min(f.leading, 1.12));
    const gap = 0.12;
    const total = (rows, s) => s.reduce((n, v, i) => n + v * lead + (i && rows[i].para !== rows[i - 1].para ? v * gap * 2 : 0), 0);
    // As on screen: the split into rows that makes the smallest row as big as possible, every row as wide as it can be.
    // A word too long to be at least 48 px across the card is split, like the other styles do.
    const longest = (area.w * 0.92 * 100) / 48;
    let best = null;
    for (const per of [1, 2, 3, 4, 6, 9, 14]) {
      if (per > 3 && best && best.score >= area.w * 0.045) break;   // rows of more than three words only for long lines
      const rows = [];
      lines.forEach((t, p) => {
        const words = t.split(/\s+/).filter(Boolean).flatMap((w) => (widthOf(x, w) > longest ? breakWord(x, w, longest) : [w]));
        stackRows(words, Math.max(1, Math.ceil(words.length / per))).forEach((ws) => rows.push({ words: ws, para: p, w100: Math.max(1, widthOf(x, ws.join(' '))) }));
      });
      if (rows.length > 18 && best) continue;
      let sizes = rows.map((r) => Math.min(maxPx * 1.8, (area.w * 0.92 * 100) / r.w100));
      const h = total(rows, sizes);
      if (h > area.h) sizes = sizes.map((v) => (v * area.h) / h);
      const score = Math.min(...sizes);
      if (!best || score > best.score + 0.5) best = { rows, sizes, score };
    }
    const { rows, sizes } = best;
    rows.forEach((r, i) => { r.px = sizes[i]; r.w = (r.w100 * sizes[i]) / 100; });
    return { ok: true, px: Math.min(...sizes), rows, w: Math.max(...rows.map((r) => r.w)), h: total(rows, sizes), lead, gap };
  }
  function drawStack(x, st, B, area, sh) {
    const colours = [st.v('--cur', '#FBFBFA'), st.v(st.look.block ? '--cur' : '--row2', '#EDB183')];
    const longest = st.look.block ? B.rows.flatMap((r) => r.words).reduce((m, w) => (graphemes(w).length > graphemes(m).length ? w : m), '') : '';
    let block = !!longest;   // Slab: its block of colour, on the longest word
    let y = area.t + (area.h - B.h) / 2;
    B.rows.forEach((r, i) => {
      if (i && r.para !== B.rows[i - 1].para) y += r.px * B.gap * 2;
      setFont(x, st.font, r.px);
      const { asc, desc } = metrics(x);
      const rh = r.px * B.lead;
      const s = r.words.join(' ');
      paintText(x, s, area.l + (area.w - widthOf(x, s)) / 2, y + (rh - (asc + desc)) / 2 + asc, colours[i % 2], shadows(st.v('--cur-shadow'), r.px));
      const at = block ? r.words.indexOf(longest) : -1;
      if (at >= 0) {
        block = false;
        const bl = y + (rh - (asc + desc)) / 2 + asc, before = r.words.slice(0, at).join(' ') + (at ? ' ' : ''), wl = area.l + (area.w - widthOf(x, s)) / 2 + widthOf(x, before), m = x.measureText(longest), pad = 0.05 * r.px;
        x.fillStyle = st.v('--slab', '#FFC21F'); x.fillRect(wl - pad, bl - m.actualBoundingBoxAscent - pad, widthOf(x, longest) + pad * 2, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2);
        x.fillStyle = st.v('--slab-ink', '#0D0B0A'); x.fillText(longest, wl, bl);
      }
      y += rh;
    });
  }

  /* ---------- The third ten (24 Dec, special3.js) ---------- */
  /* Rows as they look once sung, each style with its own hand. A row has its words, its left edge, width and baseline. */
  function drawHand(x, st, B, by, cur, W, H, area) {
    const p = B.px, hand = st.look.hand, fg = st.v('--fg', cur), bg = st.v('--bg', '#000000');
    setFont(x, st.font, p);
    const { asc, desc } = metrics(x), cap = x.measureText('H').actualBoundingBoxAscent, space = widthOf(x, ' ');
    let y = by, no = 0;
    const rows = B.rows.map((r, i) => {
      if (i && r.para !== B.rows[i - 1].para) y += B.paraGap;
      const o = { text: r.words.join(' '), l: (W - r.w) / 2, w: r.w, top: y, bl: y + (B.rowH - (asc + desc)) / 2 + asc, last: i === B.rows.length - 1 };
      let l = o.l;
      o.words = r.words.map((word) => { const w = widthOf(x, word), q = { word, l, w, no: no++ }; l += w + space; return q; });
      y += B.rowH;
      return o;
    });
    const say = (text, l, bl, c) => { x.fillStyle = c; x.fillText(text, l, bl); };
    const perWord = (fn) => rows.forEach((r) => r.words.forEach((q, i) => fn(q, r, r.last && i === r.words.length - 1 ? cur : fg)));   // the last word is still being sung
    x.save();
    if (hand === 'drum') {
      const R = Math.max(B.w / 1.7, W * 0.34), deep = Math.max(0, Math.min(R * 0.13, (rows[0].bl - cap - 0.36 * p) / 2 - W * 0.012)), side = 1.2, turnBack = (a) => 1 / (1 + 0.45 * (1 - Math.cos(a)));
      const rim = (y0, from, to) => { for (let i = 0; i <= 48; i++) { const a = from + ((to - from) * i) / 48, k = turnBack(a); x[i ? 'lineTo' : 'moveTo'](W / 2 + R * Math.sin(a) * k, y0 - deep * (1 - Math.cos(a))); } };
      const y1 = rows[0].bl - cap - 0.36 * p, y2 = rows[rows.length - 1].bl + 0.4 * p;
      x.strokeStyle = st.v('--rim', fg); x.lineWidth = Math.max(2, W * 0.0022); x.lineJoin = 'round';
      x.beginPath(); rim(y1, 0, Math.PI * 2); x.stroke();
      x.beginPath(); rim(y2, -side, side); x.stroke();
      for (const a of [-side, side]) { const X = W / 2 + R * Math.sin(a) * turnBack(a), d = deep * (1 - Math.cos(a)); x.beginPath(); x.moveTo(X, y1 - d); x.lineTo(X, y2 - d); x.stroke(); }
      perWord((q, r, c) => {
        const a = (q.l + q.w / 2 - W / 2) / R, k = turnBack(a), at = (b) => W / 2 + R * Math.sin(b) * turnBack(b), l = at(a - q.w / 2 / R), e = at(a + q.w / 2 / R);
        x.save(); x.translate((l + e) / 2, r.bl - deep * (1 - Math.cos(a))); x.transform((e - l) / q.w, -0.13 * Math.sin(a), 0, k, 0, 0); say(q.word, -q.w / 2, 0, c); x.restore();
      });
    } else if (hand === 'solid') {
      const deep = Math.min(0.17 * p, 44), n = Math.ceil(deep / 1.5);
      rows.forEach((r) => { for (let i = n; i > 0; i--) { const d = (i / n) * deep - deep / 2; say(r.text, r.l + d, r.bl + d, st.v('--so' + Math.ceil((i / n) * 3), '#3F49E6')); } r.words.forEach((q, i) => say(q.word, q.l - deep / 2, r.bl - deep / 2, r.last && i === r.words.length - 1 ? cur : fg)); });
    } else if (hand === 'cut') {
      const band = (cap + 0.06 * p) / 5, slit = Math.max(1.5, 0.014 * p), slant = -0.13;
      perWord((q, r, c) => {
        const mid = q.l + q.w / 2, reach = q.w / 2 + 0.3 * p, more = Math.ceil((Math.abs(slant) * reach) / band) + 3;
        for (let b = -more; b < 5 + more; b++) {
          const y0 = r.bl - cap - 0.03 * p + b * band, slip = [0.024, -0.02, 0.006][(((b + q.no) % 3) + 3) % 3] * p, at = (X, d) => y0 + d * band + (d ? -slit : slit) / 2 + slant * (X - mid);
          x.save(); x.beginPath(); x.moveTo(mid - reach, at(mid - reach, 0)); x.lineTo(mid + reach, at(mid + reach, 0)); x.lineTo(mid + reach, at(mid + reach, 1)); x.lineTo(mid - reach, at(mid - reach, 1)); x.closePath(); x.clip();
          say(q.word, q.l + slip, r.bl + slip * slant, c); x.restore();
        }
      });
    } else if (hand === 'bars') {
      rows.forEach((r, i) => {
        const lean = rows.length === 1 ? 0 : [-0.5, 0.55, -0.15, 0.6, -0.6, 0.2][i % 6] * Math.max(0, (W - r.w) / 2 - 0.5 * p - W * 0.04);
        ['--s1', '--s2', '--s3'].forEach((k, n) => { x.fillStyle = st.v(k, '#FFC145'); x.fillRect(0, r.bl - cap + (cap * n) / 3, W, cap / 3 + 0.6); });
        x.fillStyle = bg; x.fillRect(r.l + lean - 0.22 * p, r.bl - cap - 2, r.w + 0.44 * p, cap + 4);
        r.words.forEach((q, j) => say(q.word, q.l + lean, r.bl, r.last && j === r.words.length - 1 ? cur : fg));
      });
    } else if (hand === 'walls') {
      x.fillStyle = st.v('--wall-a', bg); x.fillRect(0, 0, W / 2, H); x.fillStyle = st.v('--wall-b', bg); x.fillRect(W / 2, 0, W / 2, H);
      const eye = (rows[0].bl - cap + rows[rows.length - 1].bl) / 2, away = 0.42 / W;   // what is d px from the corner is 1 / (1 + d * away) as large
      x.strokeStyle = st.v('--mortar', fg); x.lineWidth = Math.max(2, W * 0.002);
      const lines = rows.slice(1).map((r, i) => (rows[i].bl + r.bl - cap) / 2), top = (lines[0] ?? rows[0].bl - cap - (B.rowH - cap) / 2 + B.rowH) - B.rowH, foot = (lines[lines.length - 1] ?? top) + B.rowH;
      for (let i = 0; i < 40; i++) lines.push(top - i * B.rowH, foot + i * B.rowH);
      for (const Y of lines) { const far = eye + (Y - eye) / (1 + W * away); x.beginPath(); x.moveTo(0, far); x.lineTo(W / 2, Y); x.lineTo(W, far); x.stroke(); }
      rows.forEach((r) => {   // about half of each row's words on either wall, drawn a slice at a time so they shrink into the distance
        let cut = 1, best = Infinity;
        for (let i = 1; i <= r.words.length; i++) { const l = r.words.slice(0, i).reduce((n, q) => n + q.w + space, -space), d = Math.abs(l - r.w / 2); if (d < best) { best = d; cut = i; } }
        if (r.words.length === 1) cut = 0;
        for (const [ws, dir] of [[r.words.slice(0, cut), -1], [r.words.slice(cut), 1]]) {
          if (!ws.length) continue;
          const w = ws.reduce((n, q) => n + q.w + space, -space), c = document.createElement('canvas'), t = c.getContext('2d'), h = Math.ceil(asc + desc), start = 0.2 * p;
          c.width = Math.ceil(w) + 4; c.height = h; setFont(t, st.font, p);
          let l = 2;
          for (const q of ws) { t.fillStyle = r.last && q === r.words[r.words.length - 1] ? cur : fg; t.fillText(q.word, l, asc); l += q.w + space; }
          const flat = 0.84, put = (d) => (d * flat) / (1 + d * away), room = W * 0.46, squeeze = Math.min(1, room / put(start + w));
          for (let d = 0; d < c.width; d += 2) {   // d: from the corner outwards
            const a = start + d, k = 1 / (1 + a * away), X = put(a) * squeeze, X2 = put(a + 2) * squeeze;
            x.drawImage(c, dir > 0 ? d : c.width - d - 2, 0, 2, h, W / 2 + (dir > 0 ? X : -X2), eye + (r.bl - asc - eye) * k, X2 - X + 0.7, h * k);
          }
        }
      });
    } else if (hand === 'loose') {
      perWord((q, r, c) => tilted(x, q.l + q.w / 2, r.bl - cap / 2, (q.no % 2 ? -1 : 1) * Math.min(3, (0.14 * p * 57.3) / q.w), () => say(q.word, q.l, r.bl, c)));
    } else if (hand === 'plan') {
      const sq = W / 40;
      x.fillStyle = `color-mix(in oklab, ${fg} 9%, transparent)`;
      for (let i = 1; i * sq < Math.max(W, H); i++) { const t = i % 5 ? 1 : 2.5; if (i * sq < W) x.fillRect(i * sq, 0, t, H); if (i * sq < H) x.fillRect(0, i * sq, W, t); }
      x.strokeStyle = st.v('--rule', fg); x.lineWidth = 1.5; x.setLineDash([22, 6, 5, 6]);
      rows.forEach((r) => { for (const Y of [r.bl - cap, r.bl]) { x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); } });
      x.setLineDash([]);
      x.strokeStyle = st.v('--unlit', fg); x.lineWidth = Math.max(3, 0.05 * p); x.lineJoin = 'round';
      rows.forEach((r) => x.strokeText(r.text, r.l, r.bl));
      perWord((q, r, c) => say(q.word, q.l, r.bl, c));
      const r = rows[rows.length - 1], z = Math.max(22, W * 0.022), Y = r.bl + desc * 0.7 + z * 0.9, a = z * 0.5;   // the last row's width, as drawn
      x.fillStyle = x.strokeStyle = fg; x.lineWidth = 2;
      x.beginPath(); x.moveTo(r.l, Y); x.lineTo(r.l + r.w, Y); for (const X of [r.l, r.l + r.w]) { x.moveTo(X, Y - z * 0.6); x.lineTo(X, Y + z * 0.6); } x.stroke();
      for (const [X, d] of [[r.l, 1], [r.l + r.w, -1]]) { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + d * a * 1.3, Y - a * 0.6); x.lineTo(X + d * a * 1.3, Y + a * 0.6); x.closePath(); x.fill(); }
      x.font = `400 ${z}px "Space Mono", ui-monospace, monospace`; x.letterSpacing = '0px';
      const n = String(Math.round(r.w)), w = widthOf(x, n) + z;
      x.fillStyle = bg; x.fillRect(W / 2 - w / 2, Y - z * 0.6, w, z * 1.2); say(n, W / 2 - w / 2 + z / 2, Y + z * 0.34, fg);
    } else if (hand === 'burst') {
      const step = W * 0.058, mid = (rows[0].bl - cap + rows[rows.length - 1].bl) / 2, rnd = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
      x.lineCap = 'round'; x.lineWidth = W * 0.0062;
      for (let d0 = step * 2, n = 0; d0 < H; d0 += step * 0.92) for (let i = 0, many = Math.round((Math.PI * 2 * d0) / (step * 1.7)); i < many; i++, n++) {
        const a = ((i + rnd(n) * 0.8) / many) * Math.PI * 2, d = d0 + (rnd(n + 0.5) - 0.5) * step * 0.8, X = W / 2 + Math.cos(a) * d, Y = mid + Math.sin(a) * d, len = W * 0.014;
        if (X < 12 || X > W - 12 || Y < 12 || Y > area.t + area.h + p * 0.1 || rows.some((r) => X > r.l - 0.4 * p && X < r.l + r.w + 0.4 * p && Y > r.bl - cap - 0.35 * p && Y < r.bl + desc + 0.1 * p)) continue;
        x.strokeStyle = st.v('--k' + Math.floor(rnd(n + 0.25) * 4), '#D4636E'); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len); x.stroke();
      }
      perWord((q, r, c) => say(q.word, q.l, r.bl, c));
    }
    x.restore();
  }
  /* Concertina: every row as wide as the card, one stretched and the others squashed until they fill its height. */
  function drawStretch(x, st, B, area) {
    const gap = 0.012 * area.h, on = Math.floor(B.rows.length / 2), rows = B.rows.map((r) => { setFont(x, st.font, r.px); const m = x.measureText(r.words.join(' ')); return { ...r, up: m.actualBoundingBoxAscent, h: m.actualBoundingBoxAscent + Math.max(0, m.actualBoundingBoxDescent) }; });
    const free = area.h * 0.97 - gap * (rows.length - 1), tall = rows.reduce((n, r) => n + r.h, 0), mine = rows[on].h;
    const low = rows.length < 2 ? 1 : Math.min(1.3, Math.max(0.46, free / (tall + 1.7 * mine))), high = Math.min(2.5, Math.max(0.5, (free - low * (tall - mine)) / mine));
    let y = area.t + (area.h - (low * (tall - mine) + high * mine + gap * (rows.length - 1))) / 2;
    rows.forEach((r, i) => {
      const k = i === on ? high : low;
      setFont(x, st.font, r.px);
      const text = r.words.join(' ');
      x.save(); x.translate(area.l + area.w / 2 - widthOf(x, text) / 2, y + r.up * k); x.scale(1, k); x.fillStyle = i === on ? st.v('--cur', '#A8001A') : st.v('--fg', '#14110A'); x.fillText(text, 0, 0); x.restore();
      y += r.h * k + gap;
    });
  }
  /* Word search: the lines run through a grid of consonants as large as the card, every word ringed. */
  function drawSearch(x, st, B, area, cur) {
    const { px, rows } = B.cells, s = Math.min(px * 1.64, area.w / B.cells.cols, area.h / rows.length), cols = Math.floor(area.w / s), high = Math.floor(area.h / s), l = area.l + (area.w - cols * s) / 2, t = area.t + (area.h - high * s) / 2;
    const fg = st.v('--fg', '#0D0B0A'), fill = st.v('--fill', '#B9B9BE'), spell = 'BCDFGHJKLMNPRSTVWZKXQ', first = Math.floor((high - rows.length) / 2), extra = rows.length > 1 && high >= rows.length * 2 ? 2 : 1;
    setFont(x, { ...st.font, tracking: 0 }, s * 0.6);
    x.textAlign = 'center';
    const cap = x.measureText('H').actualBoundingBoxAscent, lit = [], from = extra === 2 ? Math.floor((high - rows.length * 2 + 1) / 2) : first;
    rows.forEach((row, i) => { const g = [...graphemes(row)], start = Math.floor((cols - g.length) * [0.5, 0.2, 0.8, 0.35][i % 4]); g.forEach((c, k) => { if (c.trim()) (lit[from + i * extra] ||= [])[start + k] = c; }); });
    for (let r = 0; r < high; r++) for (let c = 0; c < cols; c++) {
      const own = lit[r]?.[c], n = Math.sin(r * 127.1 + c * 311.7) * 43758.5453;
      x.fillStyle = own ? fg : fill;
      x.fillText(own || spell[Math.floor((n - Math.floor(n)) * spell.length)], l + (c + 0.5) * s, t + (r + 0.5) * s + cap / 2);
      if (own && !lit[r][c - 1]) { let k = c; while (lit[r][k]) k++; x.strokeStyle = cur; x.lineWidth = Math.max(3, s * 0.05); roundRect(x, l + (c + 0.05) * s, t + (r + 0.08) * s, (k - c - 0.1) * s, s * 0.84, s * 0.42); x.stroke(); }
    }
    x.textAlign = 'left';
    x.strokeStyle = fg; x.lineWidth = Math.max(3, s * 0.045); x.strokeRect(l - s * 0.12, t - s * 0.12, cols * s + s * 0.24, high * s + s * 0.24);
  }

  /* ---------- The fourth set (special4.js) ---------- */
  /* Shop signs: a kind of sign for each different word, and how wide it is with the room its box takes. */
  const SIGN_PAD = { box: 0.34, plate: 0.3, dots: 0.26 };
  function signsFor(lines) {
    const m = new Map(), { SIGNS } = window.spKit.fourth, { LATIN } = window.spKit;
    for (const w of lines.join(' ').split(/\s+/).filter(Boolean)) if (!m.has(w)) { const i = m.size; m.set(w, { s: SIGNS[LATIN.test(w) ? (i * 5 + 1) % SIGNS.length : (i % 2) * 2], odd: i % 2 }); }
    return m;
  }
  function signFont(x, st, word, px) {
    const { s, odd } = st.signs.get(word) || { s: { k: 'halo', k1: 1 }, odd: 0 }, k = px * s.k1;
    if (s.css) setFont(x, { family: s.css, weight: s.w, tracking: 0 }, k); else setFont(x, st.font, k);
    return { s, odd, k, text: s.upper ? word.toLocaleUpperCase() : word, pad: (SIGN_PAD[s.k] || 0) * k };
  }
  function signWidth(x, st, word, px) { const q = signFont(x, st, word, px), w = widthOf(x, q.text) + q.pad * 2; setFont(x, st.font, px); return w; }
  /* Capsules: which words carry a picture (up to three a line, never side by side); a line without one has its longest word in a capsule. */
  function capsulesFor(lines) {
    const m = new Map(), { pictureFor, LATIN } = window.spKit; let k = 0;
    for (const line of lines) {
      const ws = line.split(/\s+/).filter(Boolean); let n = 0, near = -9;
      if (LATIN.test(line)) ws.forEach((w, i) => { const p = i - near > 2 && n < 3 ? pictureFor(w, true) : null; if (p && !(p.id === 'user' && ws.length > 3)) { if (!m.has(w)) m.set(w, { id: p.id, k: k++ % 3 }); near = i; n++; } });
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
    footerText(x, spec, l + pad, t + h / 2 - 44, wide - pad * 2, st.v('--card-ink', '#2A221A'), false, false);
  }
  function drawScene(x, st, B, bx, by, cur, W, H, area, spec) {
    const p = B.px, scene = st.look.scene, v = st.v, fg = v('--fg', cur), bg = v('--bg', '#000000'), kit = window.spKit.fourth, own = scene === 'signs' ? signWidth : scene === 'capsules' ? capsuleWidth : null;
    const mix = (a, n, b) => `color-mix(in oklab, ${a} ${n}%, ${b})`, UI = (z, w = 600) => { x.font = `${w} ${z}px "Inter", ${FOOT_FONT}`; x.letterSpacing = '0px'; x.fontStretch = 'normal'; };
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
    if (!end) return;
    const wide = area.w;
    x.save();
    if (scene === 'lock') {   // the notification, with the last two behind it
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
    } else if (scene === 'search') {
      const t = by - 0.4 * p, h = bottom + 0.4 * p - t, z = 0.74 * p, mid = rows[0].bl - cap / 2;
      x.fillStyle = v('--field', '#1D1B27'); roundRect(x, area.l, t, wide, h, Math.min(0.72 * p, h / 2)); x.fill(); x.strokeStyle = mix(fg, 16, 'transparent'); x.lineWidth = 2; x.stroke();
      path(kit.GLASS, area.l + 0.4 * p, mid - z / 2, z, 24, null, v('--acc', '#B9A2FF'));
      path('M6.500 6.500l11 11M17.500 6.500l-11 11', area.l + wide - 0.4 * p - z, mid - z / 2, z, 24, null, v('--ctx', fg));
      say(); x.fillStyle = v('--acc', '#B9A2FF'); x.fillRect(Math.min(end.l + end.w + 0.04 * p, area.l + wide - 0.2 * p), end.bl - cap * 1.18, Math.max(3, 0.05 * p), cap * 1.4);
    } else if (scene === 'cursor') {   // the last word is selected
      x.fillStyle = dots(40, [[20, 20, 1.6, mix(fg, 18, 'transparent')]]); x.fillRect(0, 0, W, H);
      const c = v('--c1', '#FF8A5C'), q = end.words[end.words.length - 1], a = 0.08 * p, box = [q.l - a, end.bl - cap - 0.2 * p, q.w + a * 2, cap + 0.2 * p + Math.max(desc * 0.75, 0.2 * p)], g = Math.max(12, 0.11 * p), z = Math.max(26, 0.26 * p);
      x.fillStyle = mix(c, 9, 'transparent'); x.fillRect(...box); x.strokeStyle = c; x.lineWidth = Math.max(3, 0.03 * p); x.strokeRect(...box);
      x.fillStyle = c; for (const X of [box[0], box[0] + box[2]]) for (const Y of [box[1], box[1] + box[3]]) x.fillRect(X - g / 2, Y - g / 2, g, g);
      setFont(x, st.font, p); rows.forEach((r) => r.words.forEach((w) => { x.fillStyle = w === q ? c : fg; x.fillText(w.word, w.l, r.bl); }));
      UI(z, 650); const name = cut(spec.artist, W * 0.4), nw = widthOf(x, name) + z * 1.2, X = Math.min(box[0] + box[2] + 4, W - z * 1.6), Y = box[1] + box[3] + 6, flip = X + z * 1.1 + nw > W - 24;
      x.save(); x.translate(X, Y); x.scale(z / 15, z / 15); const arrow = new Path2D(kit.ARROW); x.strokeStyle = bg; x.lineWidth = 1.6; x.stroke(arrow); x.fillStyle = c; x.fill(arrow); x.restore();
      const L = flip ? X - nw - z * 0.1 : X + z * 1.05; x.fillStyle = c; roundRect(x, L, Y + z * 0.55, nw, z * 1.6, z * 0.8); x.fill(); x.fillStyle = v('--c1-ink', '#1F0C05'); x.textBaseline = 'middle'; x.fillText(name, L + z * 0.6, Y + z * 1.38); x.textBaseline = 'alphabetic';
    } else if (scene === 'capsules') {
      rows.forEach((r) => r.words.forEach((q) => {
        const c = st.caps.get(q.word), k = c && v('--k' + c.k, '#FFB347'), ink = v('--k-ink', '#15110A'), h = 0.84 * p, mid = r.bl - cap / 2;
        if (c) { x.fillStyle = k; if (c.id) { roundRect(x, q.l, mid - h / 2, 1.5 * p, h, h / 2); x.fill(); picture(c.id, q.l + 0.75 * p, mid, 0.62 * p, ink); } else { roundRect(x, q.l, r.bl - cap - 0.2 * p, q.w, cap + 0.2 * p + Math.max(desc * 0.9, 0.2 * p), 0.56 * p); x.fill(); } }
        x.fillStyle = c && !c.id ? ink : cur; x.fillText(q.word, q.l + (c ? (c.id ? 1.62 : 0.3) * p : 0), r.bl);
      }));
    } else if (scene === 'window') {   // the street outside, the mist, and the words wiped into it
      const unit = Math.min(W, H) / 100, tone = (k) => v('--k' + k, '#FFC58A'), mist = v('--mist', '#17222C');
      for (const [X, Y, s, k] of kit.LIGHTS) radial(x, W, H, X / 100, Y / 100, (s * unit) / 2 / W, (s * unit) / 2 / H, [[0, mix(tone(k), 14, 'transparent')], [0.74, mix(tone(k), 14, 'transparent')], [1, mix(tone(k), 0.4, 'transparent')]]);
      radial(x, W, H, 0.5, (by + B.h / 2) / H, 0.62, (B.h / 2 + 1.1 * p) / H, [[0, mix(mist, 90, fg)], [0.4, mix(mist, 90, fg)], [1, mix(mist, 0.4, 'transparent')]]);
      const near = (X, Y) => kit.LIGHTS.reduce((m, l) => { const d = Math.hypot((l[0] / 100) * W - X, (l[1] / 100) * H - Y) - l[2] * unit; return d < m.d ? { d, k: l[3] } : m; }, { d: Infinity, k: 0 }).k, lit = (k) => mix(tone(k), 72, cur);
      setFont(x, st.font, p);
      rows.forEach((r) => r.words.forEach((q) => { const g = x.createLinearGradient(q.l, 0, q.l + q.w, 0); g.addColorStop(0, lit(near(q.l, r.bl - cap / 2))); g.addColorStop(1, lit(near(q.l + q.w, r.bl - cap / 2))); x.fillStyle = g; x.fillText(q.word, q.l, r.bl); }));
      const n = end.words.length;
      for (const i of new Set([0, Math.floor(n / 2), n - 1])) {   // a drip from the foot of a letter
        const q = end.words[i], foot = kit.footOf(q.word, st.font, ((i * 37) % 10) / 10); if (!foot) continue;
        const X = q.l + q.w * foot.x, Y = end.bl + (foot.y - 0.05) * p, h = (0.35 + ((i * 7) % 5) * 0.1) * p, g = x.createLinearGradient(0, Y, 0, Y + h), c = lit(near(X, Y)), t = Math.max(4, 0.05 * p);
        g.addColorStop(0, mix(c, 0.4, 'transparent')); g.addColorStop(0.6, c); x.fillStyle = g; roundRect(x, X - t / 2, Y, t, h, t / 2); x.fill();
      }
    } else if (scene === 'focus') {   // the camera has the last row
      say();
      const a = 0.24 * p, l = end.l - a, r = end.l + end.w + a, t = end.bl - cap - a, b = end.bl + Math.max(desc * 0.8, a), z = 0.3 * p;
      x.strokeStyle = v('--acc', '#FFD84A'); x.lineWidth = Math.max(4, 0.045 * p); x.beginPath();
      for (const [X, Y, i, j] of [[l, t, 1, 1], [r, t, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) { x.moveTo(X + i * z, Y); x.lineTo(X, Y); x.lineTo(X, Y + j * z); }
      x.stroke();
    } else if (scene === 'wall') {
      const lamp = v('--lamp', '#5A4530'); radial(x, W, H, 0.3, 0.42, 0.8, 0.6, [[0, mix(lamp, 78, 'transparent')], [0.72, mix(lamp, 0.4, 'transparent')]]); say();
    } else if (scene === 'signs') {
      const tube = v('--tube', '#FFFFFF'), near = parseFloat(v('--glow-near', '38%')), far = parseFloat(v('--glow-far', '50%')), s1 = v('--s1', '#FFD36B'), s2 = v('--s2', '#FF7FB0'), s3 = v('--s3', '#7FE3E0');
      rows.forEach((r) => r.words.forEach((q) => {
        const { s, odd, k, text, pad } = signFont(x, st, q.word, p), m = x.measureText(text), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent, mid = r.top + B.rowH / 2, bl = mid + (up - down) / 2, h = Math.min(B.rowH * 0.92, Math.max(up + down, cap * s.k1) + 0.46 * k), t = mid - h / 2;
        const glow = (c, list) => list.map(([b, n]) => ({ x: 0, y: 0, blur: b * k, colour: mix(c, n, 'transparent') })), board = mix(fg, 5, bg);
        const lamp = (c, b, n) => { x.shadowColor = mix(c, n, 'transparent'); x.shadowBlur = b * k; };
        if (s.k === 'box') { const c = odd ? s3 : s1; x.save(); lamp(c, 0.55, 42); const g = x.createRadialGradient(q.l + q.w / 2, mid, 0, q.l + q.w / 2, mid, q.w * 0.6); g.addColorStop(0, mix(c, 78, tube)); g.addColorStop(1, c); x.fillStyle = g; roundRect(x, q.l, t, q.w, h, 0.14 * k); x.fill(); x.restore(); paintText(x, text, q.l + pad, bl, v('--s-ink', '#14100A'), []); }
        else if (s.k === 'plate') { const c = v('--plate', '#1E4E8C'), ink = v('--plate-ink', '#FFFFFF'), e = 0.065 * k; x.save(); lamp(c, 0.6, 60); x.fillStyle = c; roundRect(x, q.l, t, q.w, h, 0.1 * k); x.fill(); x.restore(); x.strokeStyle = ink; x.lineWidth = Math.max(2, 0.03 * k); roundRect(x, q.l + e, t + e, q.w - e * 2, h - e * 2, 0.06 * k); x.stroke(); paintText(x, text, q.l + pad, bl, ink, []); }
        else if (s.k === 'dots') { x.fillStyle = board; roundRect(x, q.l, t, q.w, h, 0.08 * k); x.fill(); x.strokeStyle = mix(fg, 20, bg); x.lineWidth = Math.max(2, 0.03 * k); x.stroke(); paintText(x, text, q.l + pad, bl, s1, glow(s1, [[0.24, far]])); }
        else if (s.k === 'halo') paintText(x, text, q.l, bl, fg, glow(odd ? s2 : s3, [[0.2, near], [0.46, far]]));
        else { const c = s.k === 'script' ? s3 : odd ? s1 : s2; paintText(x, text, q.l, bl, mix(c, 58, tube), glow(c, [[0.18, near], [0.5, far]])); }
      }));
    }
    x.restore();
  }

  /* Flipboard: letters in split-flap cells on a board. Every cell is the width of the widest letter. */
  function drawCells(x, st, B, area, cur) {
    const { px, cols, rows, cw, ch, g } = B.cells;
    const bw = cols * cw + (cols - 1) * g, bh = rows.length * ch + (rows.length - 1) * g * 1.6;
    const pad = 0.18 * px;
    const l = area.l + (area.w - bw) / 2, t = area.t + (area.h - bh) / 2;
    x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.5)'; x.shadowBlur = 0.4 * px; x.shadowOffsetY = 0.1 * px;
    x.fillStyle = st.v('--board', '#161618'); roundRect(x, l - pad, t - pad, bw + pad * 2, bh + pad * 2, 0.16 * px); x.fill(); x.restore();
    setFont(x, { ...st.font, tracking: 0 }, px);
    const { asc, desc } = metrics(x);
    rows.forEach((row, ri) => {
      const cells = [...graphemes(row)];
      const start = Math.floor((cols - cells.length) / 2);
      for (let c = 0; c < cols; c++) {
        const cx = l + c * (cw + g), cy = t + ri * (ch + g * 1.6);
        x.fillStyle = st.v('--cell', '#28282C'); roundRect(x, cx, cy, cw, ch, 0.07 * px); x.fill();
        const k = c - start, chr = k >= 0 && k < cells.length ? cells[k] : '';
        if (chr.trim()) { x.fillStyle = cur; x.fillText(chr, cx + (cw - widthOf(x, chr)) / 2, cy + (ch - (asc + desc)) / 2 + asc); }
        x.fillStyle = 'rgba(0, 0, 0, 0.6)'; x.fillRect(cx, cy + ch / 2 - Math.max(1, 0.015 * px), cw, Math.max(1, 0.03 * px));
      }
    });
  }
  function layoutCells(x, st, lines, area, maxPx) {
    // Board size from the letters' widest glyph; the column count is chosen to make the cells as big as possible.
    const chars = [...new Set(lines.join('').replace(/\s/g, ''))];
    const test = (px) => {
      setFont(x, { ...st.font, tracking: 0 }, px);
      const cw = Math.max(px * 0.5, ...chars.map((c) => widthOf(x, c))) + 0.16 * px, ch = px * 1.32, g = 0.08 * px;
      const cols = Math.floor((area.w + g) / (cw + g));
      if (cols < 1) return { ok: false };
      const rows = [];
      for (const t of lines) {
        const r = wrapChars(t, cols);
        if (!r) return { ok: false };
        rows.push(...r);
      }
      const used = Math.max(...rows.map((r) => [...graphemes(r)].length));
      const bh = rows.length * ch + (rows.length - 1) * g * 1.6;
      return { ok: bh <= area.h, cells: { px, cols: used, rows, cw, ch, g } };
    };
    let a = 16, b = maxPx;
    if (!test(a).ok) return { ok: true, px: a, rows: [], cells: test(a).cells || { px: a, cols: 1, rows: [], cw: a, ch: a, g: 1 } };
    for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (test(m).ok) a = m; else b = m; }
    const r = test(a);
    return { ok: true, px: a, rows: r.cells.rows, cells: r.cells, w: 0, h: 0 };
  }
  function wrapChars(text, cols) {
    const rows = []; let row = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const n = [...graphemes(word)].length;
      if (n > cols) { if (row) rows.push(row); row = ''; const gs = [...graphemes(word)]; while (gs.length) rows.push(gs.splice(0, cols).join('')); continue; }
      const cand = row ? row + ' ' + word : word;
      if ([...graphemes(cand)].length <= cols) row = cand; else { rows.push(row); row = word; }
    }
    if (row) rows.push(row);
    return rows;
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
    hint.textContent = n ? `${n} of ${MAX_LINES} lines. Tap the line just before or after to add it; tap an end one to drop it.` : 'Tap a line to start.';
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
    if (st.look.scene === 'signs') window.spKit.needFonts(['tiltneon', 'oswald', 'pacifico', 'doto']);
    // Mixed type and Static use other fonts too (asked for by special2.js when it first draws the style).
    const links = [...document.querySelectorAll('link[id^="font-"]')].filter((l) => !l.sheet && (l.id === 'font-' + currentFont || (['mixed', 'code', 'letters'].includes(st.look.kind) || st.look.hand === 'plan' || st.look.scene === 'signs')));
    await Promise.all(links.map((l) => wait(new Promise((r) => { l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); }))));
    const sample = (sp.lines.join(' ') || 'Aa') + (L_PREFIX[currentStyle] || '');
    const extra = st.look.scene === 'signs' ? window.spKit.fourth.SIGNS.filter((s) => s.css).map((s) => `${s.w} 64px ${s.css}`) : ['lock', 'cursor'].includes(st.look.scene) ? ['600 40px "Inter"'] : st.look.kind === 'mixed' ? window.spKit.FACES.filter((f) => f.css).map((f) => `${f.italic ? 'italic ' : ''}${f.w} 64px ${f.css}`)
      : ['code', 'letters'].includes(st.look.kind) || st.look.hand === 'plan' ? ['400 40px "Space Mono"', '700 40px "Space Mono"'] : [];
    await Promise.all([
      ...extra.map((f) => wait(document.fonts.load(f, sample + sample.toLocaleUpperCase()))),
      wait(document.fonts.load(`${st.font.weight} 64px ${st.font.family}`, st.upper ? sample.toLocaleUpperCase() : sample)),
      wait(document.fonts.load(`700 38px ${FOOT_FONT}`, sp.title + sp.artist)),
      wait(document.fonts.load(`500 32px ${FOOT_FONT}`, sp.artist)),
    ]);
  }
  const L_PREFIX = { terminal: '> ' };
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

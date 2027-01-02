/* Lyrical: Map pins, a Special style (30 Dec 2026). Five more were here: Singles, Sing-along, Stories and Lanterns, taken out on
   Miguel's say after a few hours (30 Dec, 12:52 and 12:53; code at `216ab92`), and Envelopes (1 Jan 2027, 22:07; code at `93b0e2c`).

   The same idea as Rebus and Sleeve: one clean sentence on a dark, quiet ground. A word turns into its picture while it
   is sung.

   - Map pins: a flight over a city at night, the words set as directions are. A pin drops in place of a word.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line
   is shown, still.

   Uses window.spKit (special.js to special6.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special7.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, LATIN, turn, boxIn, icon, pictureFor } = window.spKit;
  const { pictures, longest, cardWords, sentence, hide } = window.spKit.fifth;
  const px = (v) => v.toFixed(1) + 'px';
  const fits = (fx, at, ms) => Math.max(1, Math.min(ms, fx.dur - at));   // how long something may take that starts at `at` and would like `ms`

  /* ---------- Shared: one moment a line (second design, 30 Dec 2026) ----------
     Miguel: "do all changes as suggested", then "Both live, then redo the other four". Each has its own lettering and layout,
     so it can be told apart with its pictures hidden, and one moment a line: a word's picture takes the word's place while it
     is sung, then the word comes back.

     Which words: things before the rest, then the later one, as the end of a line is what a singer holds. One in a line; a
     line that comes back (a chorus) gets one more each time, up to three. A line without a picture has none: its longest
     word is marked instead. Worked out from the words alone, so a line knows what the lines before it showed. */
  const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function pick(text, most) {   // [{ k: which word, id: its picture }]
    if (!LATIN.test(text)) return [];
    const out = [];
    let open = false;   // the words in brackets are another voice's
    const able = text.split(/\s+/).filter(Boolean).flatMap((w, k) => {
      open ||= w.includes('(');
      const p = open ? null : pictureFor(w, true);
      if (w.includes(')')) open = false;
      return p ? [{ k, id: p.id, rank: (p.extra ? 0 : 1000) + k }] : [];
    }).sort((x, y) => y.rank - x.rank);
    for (const c of able) if (out.length < most && out.every((o) => Math.abs(o.k - c.k) > 1)) out.push(c);
    return out.sort((x, y) => x.k - y.k);
  }
  let song = { lines: null, list: [] };
  function moments(view) {   // for every line of the song, worked out once
    if (song.lines === view.lines) return song.list;
    const keys = view.lines.map(({ text }) => plain(text)), often = new Map(), sung = new Map();
    for (const k of keys) often.set(k, (often.get(k) || 0) + 1);
    const list = view.lines.map(({ text }, i) => {
      const key = keys[i], n = sung.get(key) || 0;
      sung.set(key, n + 1);
      return Object.assign(key ? pick(text, Math.min(3, n + 1)) : [], { wide: !!key && often.get(key) > 1 });
    });
    song = { lines: view.lines, list };
    return list;
  }
  /* The line's words with a moment, as [token, picture], and the word to mark in a line without one. */
  function starsOf(view, toks) {
    const own = toks.filter((t) => !t.glue), list = moments(view)[view.idx] || [];
    const stars = list.map((m) => { const t = own[m.k]; t.pic = { id: m.id }; return t; });
    return { stars, mark: stars.length ? null : longest(toks) };
  }
  /* From when to when a picture stands in for its word: as long as the word is held, but long enough to be seen; `tail` ms
     are kept after it, and nothing is started that has no time to finish. */
  function stay(t, fx, next, tail, least = 640) {
    const till = Math.min(fx.dur, next ? next.at + tail * 0.6 : Infinity), back = Math.min(Math.max(t.at + least, t.next), till - tail);
    return back - t.at < least * 0.8 ? null : back;
  }
  const away = (t, back, fx) => track(t.el, [{ at: t.at, opacity: 1 }, { at: t.at + 90, opacity: 0 }, { at: back, opacity: 0 }, { at: back + 180, opacity: 1 }], fx.start);
  // The words as they are sung: the ones to come in grey, the marked one in the accent colour from its moment on.
  function sing({ toks, stars, mark, fx }) {
    [...stars, mark].forEach((t) => t && t.el.classList.add('s7-star'));
    if (fx) toks.forEach((t) => turn(t.el, 'var(--unlit)', t === mark || stars.includes(t) ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
  }
  /* A line of words with what stands in for the ones with a moment: make(id) draws it, in the middle of the word's place. */
  function scene(view, layout, { wide, ...more }, make) {   // wide: how many ems across that is
    let stars = [], mark = null;
    const b = sentence(view, layout, {
      ...more,
      prepare: ({ cur, toks, text }) => { cur.classList.add('s7-fit'); if (text) ({ stars, mark } = starsOf(view, toks)); },
      dress: (t) => { if (!stars.includes(t)) return null; const o = make(t.pic.id); o.classList.add('s7-in'); return o; },
    });
    b.cur.classList.remove('s7-fit');   // the size is the words' alone: what is wider than its word would have made them smaller
    for (const t of stars) t.obj.style.fontSize = Math.min(1, (t.el.offsetWidth / b.em + 0.34) / wide).toFixed(3) + 'em';   // no wider than a short word has room for
    const line = { ...b, stars, mark };
    if (b.text) sing(line);
    return line;
  }
  /* The camera ("can we make them more cinematic?" and "build as suggested", 30 Dec 2026): each of the four has a place with a
     depth of its own, one slow movement through it, and one light, which answers the word with the moment. The words stay
     where they are. A line that comes back (a chorus) is seen in a wider shot, and in a line without a picture the camera
     nearly stands still. How far it has got is worked out from the lines before, so it goes on from line to line. */
  let reel = { lines: null, at: [] };
  function shot(view) {   // [from, to]: ms of singing so far, at the start and at the end of this line
    if (reel.lines !== view.lines) {
      let sum = 0;
      const all = moments(view), at = view.lines.map(({ text }, i) => { const from = sum; if (text) sum += Math.min(9000, lineWindow(view.lines, i).dur) * (all[i].length ? 1 : 0.3); return from; });
      reel = { lines: view.lines, at: [...at, sum] };
    }
    return view.idx < 0 ? [0, 0] : [reel.at[view.idx], reel.at[view.idx + 1]];
  }
  const isWide = (view) => !!moments(view)[view.idx]?.wide;
  function behind(cur, cls, ...kids) { const e = hide(el('div', cls)); e.append(...kids); cur.before(e); return e; }
  /* What is behind the words moves like film, at 24 pictures a second, all of it on the same ones: as big as the screen, it is
     by far the dearest thing to draw, and a tablet draws 60 to 120. The words and what stands in for them move at every one.
     keys: [{ at, v: [numbers], ease }], with `ease` how it gets to the next one; draw(numbers) gives the CSS. */
  const FRAME = 1000 / 24, slowly = (k) => 1 - (1 - k) ** 3;
  function film(e, keys, draw, fx, F = FRAME) {
    const most = Math.floor(fx.dur / F), n = (at) => clampN(Math.round(at / F), 0, most), out = [];
    keys.forEach((a, i) => {
      const b = keys[i + 1], from = n(a.at), to = b ? n(b.at) : from, parts = b && a.ease ? clampN(to - from, 1, 7) : 1;
      for (let k = 0; k < parts; k++) {
        const p = k / parts, x = Math.round(from + (to - from) * p), next = Math.round(from + (to - from) * (k + 1) / parts), w = p ? a.ease(p) : 0;
        out.push({ at: x * F, ...draw(b ? a.v.map((v, j) => v + (b.v[j] - v) * w) : a.v), easing: `steps(${Math.max(1, next - x)})` });
      }
    });
    track(e, out, fx.start);
  }
  const glide = (e, vs, draw, fx, F) => film(e, vs.map((v, i) => ({ at: (fx.dur * i) / (vs.length - 1), v: [v] })), draw, fx, F);   // over the whole line
  const opaque = ([o]) => ({ opacity: +o.toFixed(3) });

  function rowsOf(toks, S, em) {   // the rows the words ended up in: { y, l, r, b, toks }
    const rows = [];
    for (const t of toks) {
      const b = boxIn(t.el, S), last = rows[rows.length - 1];
      if (last && Math.abs(b.t - last.y) < em * 0.5) { last.l = Math.min(last.l, b.l); last.r = Math.max(last.r, b.r); last.toks.push(t); } else rows.push({ y: b.t, b: b.b, l: b.l, r: b.r, toks: [t] });
    }
    return rows;
  }

  /* ---------- Map pins ----------
     A slow flight over a city at night, with the words set as directions are: a route down the side with a stop at each row. A
     pin with the picture drops where a word was, and a wave of light goes out over the streets for as long as it is held. */
  const PIN = 'M12 31.500C7 24.500 1 18.600 1 12A11 11 0 0 1 23 12C23 18.600 17 24.500 12 31.500Z';
  function mapPin(id) {
    const o = el('span', 'mp-o'), pin = el('span', 'mp-p'), s = svgEl('svg', { viewBox: '0 0 24 32', focusable: 'false' }), rings = [1, 2].map(() => el('i', 'mp-r'));
    s.append(svgEl('path', { d: PIN }));
    if (id) pin.append(s, icon(id, 'mp-ico')); else pin.append(s, el('i', 'mp-hole'));
    o.append(el('i', 'mp-g'), ...rings, pin);
    return Object.assign(o, { rings, pin });
  }
  /* The map: one square of streets, over and over. Blocks of [left, top, width, height, a park?]; between them are the streets. */
  let maps = 0;   // the panel's tile has a map too, and each needs its own names
  const FLY = 0.044, BLOCK = 480;   // px a ms along the streets, and how often they repeat
  const BLOCKS = [[12, 12, 92, 70], [114, 12, 114, 70], [12, 92, 92, 136], [114, 92, 52, 136], [176, 92, 52, 60], [176, 162, 52, 66], [252, 12, 150, 94], [412, 12, 56, 94], [252, 116, 70, 112], [332, 116, 136, 112, 1], [12, 252, 130, 96], [152, 252, 76, 96], [12, 358, 60, 110], [82, 358, 146, 50], [82, 418, 146, 50], [252, 252, 100, 60], [362, 252, 106, 60], [252, 322, 100, 146], [362, 322, 106, 68], [362, 400, 106, 68]];
  function streetMap(w) {
    const n = ++maps, s = svgEl('svg', { focusable: 'false', class: 'mp-streets' }), defs = svgEl('defs', {}), tile = svgEl('pattern', { id: 'mp-city' + n, x: ((w / 2) % BLOCK) - BLOCK, width: BLOCK, height: BLOCK, patternUnits: 'userSpaceOnUse' });
    const glow = svgEl('linearGradient', { id: 'mp-glow' + n }), road = w / 2 + 240;
    for (const [o, a] of [[0, 0], [0.3, 0.08], [0.5, 0.3], [0.7, 0.08], [1, 0]]) glow.append(svgEl('stop', { offset: o, 'stop-color': 'var(--k0)', 'stop-opacity': a }));
    for (const [x, y, width, height, park] of BLOCKS) tile.append(svgEl('rect', { x, y, width, height, rx: 5, class: park ? 'park' : 'block' }));
    for (let i = 0; i < 6; i++) for (const x of [232, 248]) tile.append(svgEl('circle', { cx: x, cy: 40 + i * 80, r: 2.6, class: 'lamp' }));
    for (let i = 0; i < 6; i++) for (const y of [232, 248]) tile.append(svgEl('circle', { cx: 40 + i * 80, cy: y, r: 2.6, class: 'lamp' }));
    defs.append(tile, glow);
    s.append(defs, svgEl('rect', { width: '100%', height: '100%', fill: `url(#mp-city${n})` }), svgEl('rect', { x: road - 70, width: 140, height: '100%', fill: `url(#mp-glow${n})` }), svgEl('rect', { x: road - 8, width: 16, height: '100%', class: 'way' }));
    return s;
  }
  function buildMapPins(view) {
    const { cur, toks, text: line, rtl, fx, em, stars, g } = scene(view, 'mappins', { wide: 1.02, w: 0.8 / Math.max(1, currentScale * 1.04), size: [0.19, 0.15] }, mapPin);
    // The ground is tilted by 56 degrees and no bigger than what can be seen of it.
    const zoom = clampN(Math.min(g.W, g.H * 1.5) / 1200, 0.5, 1.6) * (isWide(view) ? 0.66 : 1), d = Math.min(g.W, g.H) * 0.9, top = g.H * 0.06, down = (y) => (d * (y - top)) / (d * 0.559 + y * 0.829), deep = down(g.H), W = Math.ceil(g.W / zoom) + 40, H = Math.ceil(deep / zoom) + 40;
    const streets = streetMap(W), wave = el('i', 'mp-wave'), ground = el('div', 'mp-ground'), [from, to] = shot(view), y0 = (from * FLY) % BLOCK, R = (d * 0.66) / zoom;
    ground.append(streets, wave);
    behind(cur, 'mp-land', ground, el('i', 'mp-far')).style.cssText = `perspective:${px(d)};--tw:${px(cur.offsetWidth * 0.62 + em)};--th:${px(cur.offsetHeight * 0.62 + em)}`;   // darker behind the words
    ground.style.cssText = `left:${px((g.W - W) / 2)};width:${W}px;height:${H}px;transform:rotateX(56deg) scale(${zoom.toFixed(3)})`;
    wave.style.cssText = `width:${px(R * 2)};height:${px(R * 2)};margin:${px(-R)} 0 0 ${px(-R)};top:0;border-width:${px(8 / zoom)}`;
    streets.style.transform = `translateY(${px(y0)})`;
    if (!line) return;
    const onGround = (t) => {   // where on the ground a pin stands: [x, y], and how far a wave from there may go
      const b = boxIn(t.el, stage.getBoundingClientRect()), y = down((b.t + b.b) / 2 + em * 0.38);
      return [(((b.l + b.r) / 2 - g.W / 2) * (d - y * 0.829)) / d / zoom, y / zoom, Math.min(1, (d * 1.08 - y) / (d * 0.66))];
    };
    if (fx) { const y1 = y0 + (to - from) * FLY; streets.style.transform = `translateY(${px(y1)})`; glide(streets, [y0, y1], ([y]) => ({ transform: `translateY(${px(y)})` }), fx); }
    // The route, one stop a row and a pin at the last; the words and it are in the middle of the screen together.
    const S = stage.getBoundingClientRect(), rows = rowsOf(toks, S, em), l = Math.min(...rows.map((r) => r.l)), r = Math.max(...rows.map((q) => q.r)), way = rtl ? -1 : 1, side = em * 0.98;
    const move = g.W / 2 - (l + r) / 2 + (way * side) / 2, x = (rtl ? r + side * 0.62 : l - side * 0.62) + move, road = hide(el('div', 'mp-road'));
    cur.style.marginLeft = px(move);
    road.style.fontSize = px(em);
    const mid = (q) => (q.y + q.b) / 2, put = (cls, top, high) => { const e = el('i', cls); e.style.cssText = `left:${px(x)};top:${px(top)}${high ? `;height:${px(high)}` : ''}`; road.append(e); return e; };
    const ways = rows.slice(1).map((q, i) => put('mp-way', mid(rows[i]) + em * 0.24, Math.max(4, mid(q) - mid(rows[i]) - em * (i === rows.length - 2 ? 0.62 : 0.48))));
    const stops = rows.map((q, i) => { if (i < rows.length - 1) return put('mp-stop', mid(q)); const p = mapPin(null); p.classList.add('mp-end'); p.style.cssText = `left:${px(x)};top:${px(mid(q))}`; road.append(p); return p; });
    cur.before(road);
    if (!fx) return;
    stops.forEach((e, i) => turn(e, 'var(--wait)', 'var(--k0)', rows[i].toks[0].at, fx.start));   // reached
    ways.forEach((e, i) => turn(e, 'var(--wait)', 'var(--k0)', rows[i + 1].toks[0].at, fx.start));
    const spots = stars.map(onGround), spread = [];   // the wave over the streets
    stars.forEach((t, i) => {
      const back = stay(t, fx, stars[i + 1], 270), a = t.at, down = a + 170;
      if (back === null) return;
      const T = Math.min(1700, (stars[i + 1]?.at ?? fx.dur) - down);
      if (T > 300) { const [x, y, far] = spots[i]; spread.push({ at: down, v: [0.8, 0.04, x, y], ease: slowly }, { at: down + T, v: [0, far, x, y] }); }
      const { pin, rings } = t.obj;
      away(t, back + 80, fx);
      track(t.obj, [{ at: a, opacity: 0 }, { at: a + 50, opacity: 1 }, { at: back, opacity: 1 }, { at: back + 150, opacity: 0 }], fx.start);
      track(pin, [{ at: a, transform: 'translateY(-0.9em)', easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' }, { at: down, transform: 'none', easing: 'ease-out' }, { at: down + 80, transform: 'scale(1.1, 0.88)', easing: 'ease-out' }, { at: down + 240, transform: 'none' }, { at: back, transform: 'none', easing: 'ease-in' }, { at: back + 150, transform: 'translateY(-0.4em)' }], fx.start);
      // A ring goes out every 0.9 s, the two taking turns.
      const n = clampN(Math.floor((back - down) / 900) + 1, 1, 8);
      rings.forEach((ring, k) => {
        const list = [{ at: down - 1, opacity: 0, transform: 'scale(0.3)' }];
        for (let j = k; j < n; j += 2) { const u = down + j * 900, long = Math.min(1300, back + 140 - u); if (long > 200) list.push({ at: u, opacity: 0, transform: 'scale(0.3)' }, { at: u + 20, opacity: 0.95, transform: 'scale(0.32)', easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' }, { at: u + long, opacity: 0, transform: 'none' }); }
        if (list.length > 1) track(ring, list, fx.start);
      });
    });
    if (spread.length) film(wave, spread, ([o, k, x, y]) => ({ opacity: +o.toFixed(3), transform: `translate(${px(x)}, ${px(y)}) scale(${k.toFixed(3)})` }), fx);
  }

  /* ---------- Lyric cards (drawn by share.js, see special5.js) ----------
     A clip (clip.js) also draws the card without any lines, to know what to write in: prep must take an empty list. */
  const disc = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  // For each line, the word that is marked and its picture if it has one; and every word with that.
  const marks = (lines) => lines.map((text) => { const toks = cardWords(text); return pick(text, 1)[0] || { k: toks.length ? toks.indexOf(longest(toks)) : -1 }; });
  function marked(o, fn) {
    let para = -1, k = 0;
    o.rows.forEach((r, i) => { if (o.B.rows[i].para !== para) { para = o.B.rows[i].para; k = 0; } r.words.forEach((q) => { fn(q, i, o.st.plan[para]?.k === k++); }); });
  }
  const sung = (o) => marked(o, (q, i, m) => { x7(o, m); o.x.fillText(q.word, q.l, o.rows[i].bl); });   // the words, the marked ones in the accent colour
  const x7 = (o, m) => { o.x.fillStyle = m ? o.v('--k0', '#FFFFFF') : o.cur; };
  const shown = (o, other) => o.st.plan.find((m) => m.id)?.id || other;
  const cards = {


    mappins: {   // directions, with a pin at the end of them
      scene: 'card', align: 'left', lead: 1.46, maxEm: 0.112, room: [1.3, 1.1, 0], prep: marks,
      ground({ x, W, H, v, mix, bg }) {   // the streets of the screen, seen from above at the same angle
        const d = Math.min(W, H) * 0.9, z = W / 1050, top = H * 0.02, at = (a, b) => { const y = b * z, k = d / (d - y * 0.829); return [W / 2 + a * z * k, (top + y * 0.559) * k]; }, deep = (d * (H - top)) / (d * 0.559 + H * 0.829) / z + 60;
        const quad = (l, t, w, h, c) => { if (t > deep) return; const b = Math.min(t + h, deep); x.fillStyle = c; x.beginPath(); for (const [a, e] of [[l, t], [l + w, t], [l + w, b], [l, b]]) x.lineTo(...at(a, e)); x.closePath(); x.fill(); };
        for (let i = -3; i < 3; i++) for (let j = -1; j < 5; j++) for (const [a, b, w, h, park] of BLOCKS) { const t = j * BLOCK + b + 180; if (t >= 0) quad(i * BLOCK + a, t, w, h, park ? v('--park', '#182A25') : v('--block', '#18222A')); }
        const k = v('--k0', '#FF7F6E'); quad(214, 0, 52, deep, mix(k, 9, 'transparent')); quad(232, 0, 16, deep, mix(bg, 52, k));
        const f = x.createLinearGradient(0, 0, 0, H); f.addColorStop(0, bg); f.addColorStop(0.6, mix(bg, 0, 'transparent')); x.fillStyle = f; x.fillRect(0, 0, W, H);
        const g = x.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.62); g.addColorStop(0, mix(bg, 50, 'transparent')); g.addColorStop(1, mix(bg, 0, 'transparent')); x.fillStyle = g; x.fillRect(0, 0, W, H);
      },
      draw(o) {
        sung(o);
        const { x, p, v, rows, cap } = o, k = v('--k0', '#FF7F6E'), cx = Math.min(...rows.map((r) => r.l)) - 0.72 * p, y = (r) => r.bl - cap / 2;
        rows.slice(1).forEach((r, i) => { x.save(); x.strokeStyle = k; x.lineWidth = 0.09 * p; x.lineCap = 'round'; x.setLineDash([0, 0.19 * p]); x.beginPath(); x.moveTo(cx, y(rows[i]) + 0.3 * p); x.lineTo(cx, y(r) - (i === rows.length - 2 ? 0.66 : 0.24) * p); x.stroke(); x.restore(); });
        rows.slice(0, -1).forEach((r) => { x.strokeStyle = k; x.lineWidth = 0.075 * p; x.beginPath(); x.arc(cx, y(r), 0.115 * p, 0, 7); x.stroke(); });
        const pin = (l, t, w, id) => { x.save(); x.translate(l, t); x.scale(w / 24, w / 24); x.fillStyle = k; x.fill(new Path2D(PIN)); x.restore(); if (id) o.picture(id, l + w / 2, t + w * 0.5, w * 0.62, v('--k-ink', '#10181B')); else disc(x, cx, t + w * 0.5, w * 0.2, v('--k-ink', '#10181B')); };
        const f = rows[rows.length - 1]; pin(cx - 0.25 * p, y(f) - 0.38 * p, 0.5 * p);
        const id = shown(o), w = 1.06 * p, l = rows[0].l, t = rows[0].bl - cap - 0.5 * p - w * 1.34;
        if (id) { x.strokeStyle = o.mix(k, 60, 'transparent'); x.lineWidth = 0.045 * p; x.beginPath(); x.ellipse(l + w / 2, t + w * 1.32, 0.8 * p, 0.27 * p, 0, 0, 7); x.stroke(); pin(l, t, w, id); }
      },
    },
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };

  Object.assign(LAYOUTS, { mappins: buildMapPins });
  window.spKit.seventh = { shot, isWide, film, glide, FRAME };   // the slow camera, for special15.js
  // The panel's tiles are made before this file runs: the pictures in them. c: the sample's words; w: the one a picture goes with.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c, c.lastElementChild); });
  art('mappins', (c, w) => {
    const way = el('span', 'mp-side'), tilt = el('span', 'mp-tilt');
    w.classList.add('s7-star'); way.append(el('i', 'mp-stop'), el('i', 'mp-way'), mapPin(null)); tilt.append(streetMap(1200)); c.before(tilt); c.prepend(way);
    if (!c.querySelector('svg')) c.append(hide(svgEl('svg', { width: 0, height: 0 })));   // done
  });
})();

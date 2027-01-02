/* Lyrical: nine more of the twenty-eight Special styles of 1 Jan 2027 (the first ten are in special11.js, where the rules are):

   - Magazine: the line is this month's cover: its picture large, the song's name as the masthead, the lines to come down the side.
   - Clapperboard: scene, take and the line on the slate; the sticks come down as it starts.
   - Book stack: a book for every phrase, pulled out of the pile as it is sung.
   - Night train: a window for every word, lit as it is sung, with the line's pictures looking out.
   - Lighthouse: the beam goes from word to word as they are sung, and the line's pictures sail past below it.
   - Record: a record that turns beside the line, its picture on the label, and the arm as far in as the song is.
   - Inventory: the pictures the song has sung so far, kept in the slots at the foot.
   - Dialogue: a role-playing game's box: who is speaking, and what they say, while the picture stands in the scene above.
   - Stairs: a flight of steps at night. Each lights up in a colour of its own as its phrase is sung, and a cat comes down them.

   Everything runs on the song clock, only opacity, transform and one-off changes of colour are animated, and with reduced
   motion, battery saver or untimed lyrics the finished line is shown, still. Looks, clocks and tiles in special12.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, LATIN, room, turn, split, icon, hash, pictureFor } = window.spKit;
  const { pictures, weak, longest, seedOf, follows, keep, clamped } = window.spKit.fifth;
  const { px, EASY, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns, tell, faces, note, largest, inside, within, whole, lineOf, BARS } = window.spKit.ninth;
  const { initial, cutTo, arrive } = window.spKit.eleventh;

  /* ---------- Magazine ---------- */
  function buildMagazine(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'magazine'), g = room(1, 1), { W, H } = g, w = place(view), free = g.bottom - g.top, high = Math.min(free, W * 0.92 * 1.34), wide = Math.min(W * 0.92, high * (short ? 1.1 : 0.76)), s = clampN(wide * 0.032, 11.5, 24);
    box.style.cssText = `width:${px(wide)};height:${px(high)};top:${px(g.mid)};font-size:${px(s)};--tone:var(--t${w.n % 5});--w:${px(wide)}`;
    const head = label('mg-h', songName()), pic = deco('span', 'mg-p'), side = el('div', 'mg-s'), foot = deco('div', 'mg-f'), code = el('span', 'mg-c');
    const pics = faces(pic, text ? el('i') : note(), toks), has = pics.length > 1 || !text;
    BARS(seedOf(text || songName())).slice(0, 22).forEach((b, i) => { const e = el('i'); e.style.cssText = `flex:${b} 1 0;margin-right:${1 + (i % 2)}px`; code.append(e); });
    w.after.slice(0, short ? 0 : 2).forEach((l) => side.append(lineOf(l.text)));
    foot.append(...nowIn('mg-n'), code);
    if (!text) cur.dataset.song = songName();
    box.append(head, pic, side, el('i', 'mg-g'), cur, foot); write(cur, toks, false); markBacking('magazine');
    cutTo(head, wide * 0.27, 16);
    const pad = parseFloat(getComputedStyle(box).paddingLeft), h = head.offsetHeight, most = high - h - pad * 2.1 - foot.offsetHeight;
    fillFit(cur, wide - pad * 2, most * (has ? 0.56 : 0.74), Math.min(wide * 0.138, H * 0.12) * size, 15);
    const gap = most - cur.offsetHeight, z = has ? Math.min(gap * 0.98, wide * 0.66) : 0;
    pic.style.cssText = `width:${px(Math.max(0, z))};height:${px(Math.max(0, z))};top:${px(h + pad * 1.05 + (gap - z) * 0.4)}`;
    if (z < 40) pic.remove();
    side.style.top = px(h + pad * 1.3); if (gap < side.offsetHeight + s) side.remove();
    turns(pics, fx, true);
    if (!text) return;
    const was = fx && follows('magazine', view); keep('magazine', view, {});
    if (!fx) return;
    light(toks, fx);
    const first = toks.find((t) => t.pic); if (first) turn(pic, 'var(--dim)', 'var(--ink)', first.at, fx.start);
    if (was) arrive(box, { opacity: 0, transform: `translateX(${px((rtl ? -1 : 1) * wide * 0.12)}) rotate(${rtl ? -2 : 2}deg)` }, fx, 320);
  }

  /* ---------- Clapperboard ---------- */
  function buildClapper(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'clapper'), g = room(1, 1), { W, H } = g, w = place(view), free = g.bottom - g.top, wide = Math.min(W * (tall ? 0.9 : 0.74), free * (short ? 1.9 : 1.34)), bar = clampN(wide * 0.082, 26, 92), rise = wide * 0.105, high = Math.min(free - bar * 2 - rise, wide * (tall ? 1.04 : 0.56)), s = clampN(wide * (tall ? 0.034 : 0.021), 11.5, 24);
    const board = el('div', 'cb-b'), top = deco('i', 'cb-k top'), low = deco('i', 'cb-k'), take = view.lines.filter((l, i) => i <= view.idx && l.text === text).length, pic = deco('span', 'cb-p');
    const field = (k, v) => { const e = deco('span', 'cb-f'); e.append(label('k', k), ...(typeof v === 'string' ? [label('v', v)] : v)); return e; };
    const pics = faces(pic, text ? el('i') : note(), toks), has = pics.length > 1 || !text, last = el('div', 'cb-r last');
    last.append(field('Roll', songName()), field('Director', artist() || '-'), field('Time', nowIn('v')));
    board.append(deco('div', 'cb-r', field('Scene', String(w.n)), field('Take', String(text ? take : 0)), field('Of', String(w.of))), el('div', 'cb-m'), last);
    const mid = board.children[1]; if (!text) cur.dataset.song = songName();
    mid.append(cur); if (has) mid.append(pic);
    box.append(top, low, board); write(cur, toks, false);
    box.style.cssText = `width:${px(wide)};height:${px(high + bar * 2)};top:${px(g.mid + rise / 2)};font-size:${px(s)};--bar:${px(bar)}`; markBacking('clapper');
    const st = getComputedStyle(mid), iw = mid.clientWidth - 2 * parseFloat(st.paddingLeft), ih = mid.clientHeight - 2 * parseFloat(st.paddingTop), z = has ? Math.min(iw * (tall ? 0.22 : 0.2), ih * 0.7) : 0;
    pic.style.cssText = `width:${px(z)};height:${px(z)}`;
    fillFit(cur, iw - (z ? z + iw * 0.05 : 0), ih, Math.min(H * 0.1, W * (tall ? 0.094 : 0.054)) * size, 14);
    board.querySelectorAll('.v').forEach((e) => { const k = e.scrollWidth / Math.max(1, e.clientWidth); if (k > 1) e.style.fontSize = Math.max(0.55, 1 / k - 0.02).toFixed(3) + 'em'; });
    turns(pics, fx, true);
    const open = 'rotate(-6deg)';
    if (!text) { top.style.transform = open; return; }
    if (!fx) return;
    light(toks, fx);
    const shut = clampN(toks[0].at, 60, Math.max(61, Math.min(360, fx.dur * 0.3)));   // down on the first word
    track(top, [{ at: 0, transform: open, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' }, { at: shut, transform: 'rotate(0deg)', easing: 'ease-out' }, { at: shut + 70, transform: 'rotate(-1.6deg)', easing: 'ease-in' }, { at: shut + 130, transform: 'rotate(0deg)' }], fx.start);
  }

  /* ---------- Book stack ---------- */
  function buildBookStack(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'bookstack'), g = room(tall ? 0.9 : 0.72, 0.94), { W, H } = g, w = place(view), seed = seedOf(text || songName()), wide = Math.min(g.bw, g.H * 1.24);
    const books = split(toks, { target: tall ? 12 : 17, max: tall ? 20 : 27, most: 6, runs: short ? 3 : 5 }), way = rtl ? -1 : 1, end = (cls, t) => { const b = deco('div', 'bk-b end ' + cls); b.append(label('', t)); return b; };
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)}`;
    const top = short || !w.after[0] || !text ? null : el('div', 'bk-b end next'), foot = short ? null : end('song', [text && songName(), artist() || songName()].filter(Boolean).join(', '));
    if (top) top.append(lineOf(w.after[0].text));
    books.forEach((p, i) => {
      const b = el('span', 'bk-b'), on = deco('i', 'bk-on'), words = el('span', 'bk-t'), t = p.find((q) => q.pic), k = (w.n + i) % 5, len = [1, 0.9, 0.96, 0.86, 0.93][(seed + i * 2) % 5], off = [0.01, 0.05, 0, 0.07, 0.03][(seed + i * 3) % 5];
      b.style.cssText = `--c:var(--c${k});width:${(len * 92).toFixed(1)}%;margin-inline-start:${(off * 100).toFixed(1)}%`;
      b.append(on, words); write(words, p, false); if (!text) words.dataset.song = songName();
      if (t) { p.art = icon(t.pic.id, 'bk-i'); p.key = t; b.append(p.art); }
      if (i) cur.append(' ');
      cur.append(b); p.book = b; p.on = on; p.words = words;
    });
    if (top) box.append(top); box.append(cur); if (foot) box.append(foot);
    box.append(deco('i', 'bk-s')); markBacking('bookstack'); whole(cur, toks);
    const cap = Math.min(g.H * 0.092, g.W * (tall ? 0.09 : 0.062)) * size, fit = () => largest((z) => { box.style.fontSize = px(z); }, () => box.offsetHeight <= g.bh && books.every((p) => within(p.words, p)), cap, 14);
    cur.classList.add('one'); if (fit() < cap * 0.6) { cur.classList.remove('one'); fit(); }
    const out = (k = 1) => `translateX(${px(way * wide * 0.045 * k)})`;
    if (!text) { books[0].on.style.opacity = 0.5; return; }
    books.forEach((p) => { p.book.style.transform = fx ? 'none' : p === books.at(-1) ? out() : 'none'; });
    const was = fx && follows('bookstack', view); keep('bookstack', view, {});
    if (!fx) return;
    light(toks, fx);
    books.forEach((p, i) => {
      const at = p[0].at, next = books[i + 1]?.[0].at, ms = Math.max(1, Math.min(260, (next ?? fx.dur) - at - 1));
      show(p.on, at, fx, 160);
      const f = [{ at, transform: 'none', easing: EASY }, { at: at + ms, transform: out() }];
      if (next) f.push({ at: next, transform: out(), easing: EASY }, { at: Math.min(fx.dur, next + 260), transform: 'none' });
      track(p.book, f, fx.start);
      if (p.art) { turn(p.art, 'var(--unlit)', 'var(--k0)', p.key.at, fx.start); pop(p.art, p.key.at, p.key.next, fx, 0.8); }
    });
    if (was && top) arrive(top, { opacity: 0, transform: 'translateY(-60%)' }, fx);
  }

  /* ---------- Night train ---------- */
  function buildNightTrain(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'nighttrain'), g = room(tall ? 0.94 : 0.93, 0.9), { W, H } = g, w = place(view), rows = split(toks, { target: tall ? 13 : 24, max: tall ? 20 : 36, most: tall ? 4 : 7, runs: tall ? 6 : 3 });
    box.append(cur);
    rows.forEach((p, i) => {   // a train to a row; its carriages are the row's words, two or three to each
      const r = el('span', 'nt-r'), cars = split(p, { target: tall ? 9 : 10, max: 17, most: 3, runs: 4 });
      cars.forEach((c, j) => {
        const car = el('span', 'nt-c');
        c.forEach((t, k) => {
          const col = el('span', 'nt-w'), win = deco('i', 'nt-g'), on = el('i', 'nt-on'); win.append(on);
          if (t.pic) { t.ico = icon(t.pic.id, 'nt-i'); on.append(t.ico); }
          t.win = on; t.el = el('span', 's9-w', t.text);
          col.append(win, t.el); if (!text) col.dataset.song = songName(); if (k && !t.glue) car.append(' '); car.append(col);
        });
        if (i + j) cur.append(' '); r.append(car);
      });
      const nose = deco('i', 'nt-n'); r.append(nose); p.nose = nose;
      cur.append(r); p.row = r; p.cars = cars;
    });
    markBacking('nighttrain');
    const cap = Math.min(H * (rows.length > 1 ? 0.092 : 0.11), W * (tall ? 0.082 : 0.058)) * size;
    largest((z) => { cur.style.fontSize = px(z); }, () => cur.offsetHeight <= g.bh && rows.every((p) => p.row.offsetWidth <= g.bw), cap, 11);
    cur.style.top = px(g.mid);
    if (!text) { toks[0].win.style.opacity = 0; return; }
    const was = fx && follows('nighttrain', view); keep('nighttrain', view, {});
    if (!fx) return;
    const way = rtl ? 1 : -1, far = W * 0.012;
    toks.forEach((t) => { turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); show(t.win, t.at, fx, 90); });
    rows.forEach((p, i) => {   // each train rolls on a little for as long as the line lasts; it starts a little later than the one above
      const from = -way * (was || !view.idx ? W * 0.16 : far * 2), ms = Math.min(620, fx.dur * 0.3), rest = -way * far;
      track(p.row, [{ at: 0, transform: `translateX(${px(from * (1 + i * 0.3))})`, opacity: was ? 0 : 1, easing: 'cubic-bezier(0.15, 0.6, 0.35, 1)' }, { at: ms, transform: `translateX(${px(rest)})`, opacity: 1, easing: 'linear' }, { at: fx.dur, transform: `translateX(${px(-rest)})`, opacity: 1 }], fx.start);
    });
  }

  /* ---------- Lighthouse ---------- */
  /* The tower in a box of 120 by 320, its lamp at 60, 47 and its foot at 308; a boat in a box of 100, its picture on the sail. */
  const TOWER = (() => {
    const L = (y) => 42 - (y - 68) * 0.062, band = (a, b) => `M${L(a).toFixed(1)} ${a}H${(120 - L(a)).toFixed(1)}L${(120 - L(b)).toFixed(1)} ${b}H${L(b).toFixed(1)}z`;
    return [{ d: band(68, 308), class: 'w' }, { d: band(116, 164) + band(212, 260), class: 'r' }, { d: 'M74 68H78L92.900 308H78z', class: 's' }, { d: 'M56.500 86h7v12h-7zM56.500 182h7v12h-7zM52 308v-20a8 8 0 0 1 16 0v20z', class: 'd' },
      { d: 'M46 35h28v27H46z', class: 'l' }, { d: 'M55.300 35v27M64.700 35v27', class: 'm' }, { d: 'M42 37C42 25 50 18 60 15C70 18 78 25 78 37zM58.700 6h2.600v12h-2.600zM35 60h50v9H35zM35 50h2v10h-2zM83 50h2v10h-2z', class: 'g' }];
  })();
  const ROCK = 'M0 90C12 66 40 60 64 52C76 32 96 24 118 24H188C212 26 222 44 246 53C274 62 290 72 300 90z';
  const BOAT = { hull: 'M7 75H93L81 94H21z', mast: 'M48.500 4h3v72h-3zM51 4l15 4.500-15 4.500z', sail: 'M19 15H79C87 32 87 50 79 67H19C27 50 27 32 19 15z' };
  window.spKit.sea = { TOWER, ROCK, BOAT };   // for the lyric card (special14.js)
  function buildLighthouse(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'lighthouse'), g = room(1, 1), { W, H } = g, w = place(view), seed = seedOf(text || songName());
    const sea = H * (tall ? 0.85 : 0.81), lx = W * (tall ? 0.24 : 0.125), ly = tall ? H * 0.655 : g.top + (sea - g.top) * (short ? 0.34 : 0.3), u = (sea - H * 0.012 - ly) / 261, x0 = tall ? W * 0.065 : lx + 62 * u + W * 0.045, x1 = W * (tall ? 0.935 : 0.96), low = tall ? ly - 50 * u - H * 0.025 : sea - H * 0.055;
    const scene = deco('div', 'lh-d'), at = (e, l, t, wide, high) => { e.style.cssText = `left:${px(l)};top:${px(t)};width:${px(wide)};height:${px(high)}`; return e; }, beam = el('i', 'lh-b'), far = Math.hypot(x1 - lx, Math.max(ly - g.top, low - ly)) * 1.04;
    if (rtl) scene.style.transform = 'scaleX(-1)';
    if (!text) cur.dataset.song = songName();
    box.append(scene, cur); write(cur, toks, false); markBacking('lighthouse');
    fillFit(cur, x1 - x0, low - g.top, Math.min(H * (short ? 0.17 : 0.125), W * (tall ? 0.128 : 0.072)) * size, 15);
    cur.style.cssText += `;${rtl ? 'right' : 'left'}:${px(x0 + Math.max(0, x1 - x0 - cur.offsetWidth) * (tall ? 0 : 0.36))};top:${px((g.top + low) / 2)}`;

    /* The sea: the horizon, its waves, a steamer as far across as the song has come, and a boat for each of the line's pictures. */
    const S = box.getBoundingClientRect(), r = cur.getBoundingClientRect(), boxOf = (e) => { const q = e.getBoundingClientRect(), x = (q.left + q.right) / 2 - S.left; return { x: rtl ? W - x : x, y: (q.top + q.bottom) / 2 - S.top }; };
    const sky = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, focusable: 'false' }), deep = H - sea; let stars = '', waves = '', glint = '';
    for (let i = 0; i < 34; i++) { const x = hash(seed, i) * W, y = g.top * 0.5 + hash(seed, i + 50) * (sea - g.top * 0.5) * 0.92, z = 0.8 + hash(seed, i + 90) * 0.9; if (x < r.left - S.left - 8 || x > r.right - S.left + 8 || y < r.top - S.top - 8 || y > r.bottom - S.top + 8) stars += `M${x.toFixed(1)} ${y.toFixed(1)}a${z.toFixed(1)} ${z.toFixed(1)} 0 1 0 .01 0z`; }
    for (let j = 0; j < 6; j++) {
      const y = sea + deep * [0.1, 0.24, 0.4, 0.57, 0.75, 0.93][j], q = H * (0.011 + j * 0.0028), n = Math.ceil(W / (q * 13)) + 1;
      for (let i = 0; i < n; i++) { const x = (i + hash(j + 3, i) * 0.7 - 0.3) * q * 13; waves += `M${x.toFixed(1)} ${y.toFixed(1)}q${q.toFixed(1)} ${(-q * 0.62).toFixed(1)} ${(q * 2).toFixed(1)} 0t${(q * 2).toFixed(1)} 0`; }
      const b = (34 - j * 3.5) * u * 0.5; glint += `M${(lx - b + (j % 2 ? 7 : -5) * u * 0.5).toFixed(1)} ${(y + q * 0.5).toFixed(1)}h${(b * 2).toFixed(1)}`;
    }
    sky.append(svgEl('path', { d: stars, class: 'st' })); const water = svgEl('svg', { viewBox: `0 ${sea} ${W} ${deep}`, focusable: 'false' }); water.append(svgEl('path', { d: waves, class: 'wv' }), svgEl('path', { d: glint, class: 'gl' }));
    const sw = H * (short ? 0.09 : 0.066), ship = at(el('i', 'lh-s'), x0 + (x1 - x0 - sw) * (w.of ? w.n / w.of : 0.5), sea - sw * 0.4, sw, sw * 0.44); ship.append(drawing('0 0 60 26', 'M1 14h58l-7 12H7zM13 14V8h26v6zM22 8V1h6v7z', { d: 'M17 10h3v2h-3zM23 10h3v2h-3zM29 10h3v2h-3z', class: 'k' }));
    const pane = at(el('i', 'lh-w'), 0, sea, W, deep), glow = at(el('i', 'lh-g'), lx - 62 * u, ly - 62 * u, 124 * u, 124 * u), rock = at(el('i', 'lh-r'), lx - 86 * u, sea - 24 * u, 172 * u, 51 * u), tower = at(el('i', 'lh-t'), lx - 60 * u, ly - 47 * u, 120 * u, 320 * u);
    pane.append(water); rock.append(drawing('0 0 300 90', ROCK)); tower.append(drawing('0 0 120 320', ...TOWER)); at(beam, lx, ly - far * 0.16, far, far * 0.32);
    scene.append(sky, glow, beam, ship, pane, rock, tower);
    const z = Math.min(H * (tall ? 0.105 : 0.165), W * 0.2), fleet = toks.filter((t) => t.pic); let free = lx + (tall ? 60 : 96) * u;
    fleet.map((t) => ({ t, x: boxOf(t.el).x })).sort((a, b) => a.x - b.x).forEach((b, i, all) => {
      const x = clampN(b.x, free + z * 0.5, W - z * 0.6 - z * 1.08 * (all.length - 1 - i)), y = sea + deep * (i % 2 ? 0.62 : 0.34), o = at(el('i', 'lh-o'), x - z / 2, y - z * 0.94, z, z), on = el('i', 'on'); free = x + z * 0.56;
      on.append(drawing('0 0 100 100', { d: BOAT.sail, class: 'sl' }), icon(b.t.pic.id, 'lh-i')); o.append(drawing('0 0 100 100', { d: BOAT.mast, class: 'ms' }, { d: BOAT.hull, class: 'hl' }, { d: BOAT.sail, class: 'sl' }), icon(b.t.pic.id, 'lh-i'), on); scene.append(o);
      b.t.boat = o; b.t.on = on;
    });

    const aim = (t) => { const c = boxOf(t.el); return (Math.atan2(c.y - ly, c.x - lx) * 180) / Math.PI; }, R = (d) => `rotate(${d.toFixed(2)}deg)`, rest = tall ? -58 : -14, ends = text ? aim(toks[toks.length - 1]) : rest;
    const was = fx && follows('lighthouse', view); keep('lighthouse', view, { deg: ends });
    beam.style.transform = R(ends);
    if (!text || !fx) return;
    const f = [{ at: 0, transform: R(was ? was.deg : rest), easing: 'ease-in-out' }]; let now = was ? was.deg : rest;
    toks.forEach((t, i) => {   // the beam goes over to a word just before it is sung, and waits on it
      const to = aim(t), from = i ? toks[i - 1].at : 0, a = Math.max(from + (t.at - from) * 0.45, t.at - 190), b = Math.min(t.at + 70, (t.at + t.next) / 2);
      f.push({ at: a, transform: R(now), easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, { at: Math.max(a + 1, b), transform: R(to) }); now = to;
      turn(t.el, 'var(--unlit)', 'var(--k0)', t.at, fx.start); turn(t.el, 'var(--k0)', 'var(--cur)', Math.min(t.next, fx.dur - 1), fx.start, true);
      if (t.boat) { const ms = Math.max(1, Math.min(1500, fx.dur - t.at)); show(t.on, t.at, fx, 160); timeline.add(t.boat, [0, -5, 4, -2.4, 1.2, 0].map((d) => ({ transform: R(d), easing: 'ease-in-out' })), { delay: t.at, duration: ms }, fx.start); }
    });
    track(beam, f, fx.start);
    if (was) arrive(cur, { opacity: 0, transform: 'none' }, fx, 180);
  }

  /* ---------- Record ---------- */
  const SPIN = 15;   // degrees a second: slow enough for the picture on the label to be seen
  function buildRecord(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'record'), g = room(tall ? 0.9 : 0.94, 1), { W, H } = g, w = place(view), D = tall ? Math.min(W * 1.16, H * 0.62) : Math.min(H * 1.06, W * 0.62), way = rtl ? -1 : 1;
    const disc = deco('div', 'rd-d'), lab = el('i', 'rd-l'), face = el('span', 'rd-p'), pics = faces(face, note(), toks), arm = el('i', 'rd-a');
    const cx = tall ? W / 2 : rtl ? W - D * 0.27 : D * 0.27, cy = tall ? H - D * 0.24 : H / 2;
    disc.style.cssText = `left:${px(cx - D / 2)};top:${px(cy - D / 2)};width:${px(D)};height:${px(D)};--d:${px(D)}`;
    lab.append(face); disc.append(el('i', 'rd-g'), lab, el('i', 'rd-h'), arm);
    if (tall) disc.classList.add('tall'); else if (rtl) disc.classList.add('back');
    if (!text) cur.dataset.song = songName();
    box.append(disc, cur); write(cur, toks, false); markBacking('record');
    const from = tall ? W * 0.05 : D * 0.77 + W * 0.05, wide = tall ? W * 0.9 : W - from - W * 0.05, high = tall ? cy - D / 2 - g.top - H * 0.05 : g.bh * 0.8;
    fillFit(cur, wide, Math.max(60, high), Math.min(H * 0.11, W * (tall ? 0.096 : 0.06)) * size, 15);
    cur.style.top = px(tall ? g.top + high / 2 : g.mid); cur.style[rtl ? 'right' : 'left'] = px(from);
    turns(pics, fx, true);
    const share = w.of ? [(w.n - 1) / w.of, w.n / w.of] : [0, 0], A = (k) => `rotate(${(way * (4 + 20 * k)).toFixed(2)}deg)`;
    arm.style.transform = A(share[1]);
    if (!text || !fx) return;
    light(toks, fx);
    const half = Math.min(60, (fx.dur / 1000) * SPIN / 2); track(lab, [{ at: 0, transform: `rotate(${(-half).toFixed(1)}deg)` }, { at: fx.dur, transform: `rotate(${half.toFixed(1)}deg)` }], fx.start);
    track(arm, [{ at: 0, transform: A(share[0]) }, { at: fx.dur, transform: A(share[1]) }], fx.start);
  }

  /* ---------- Inventory ---------- */
  const BAG = new Map();   // per song: each line's pictures, found once
  const found = (l) => { if (!BAG.has(l.text)) { if (BAG.size > 400) BAG.clear(); const q = (l.text || '').split(/\s+/).filter(Boolean).map((x) => ({ text: x, back: false })); pictures(q, l.text); BAG.set(l.text, q.filter((t) => t.pic).map((t) => t.pic.id)); } return BAG.get(l.text); };
  function buildInventory(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'inventory'), g = room(tall ? 0.9 : 0.84, 1), { W, H } = g, w = place(view), n = tall ? 6 : 9, z = clampN(Math.min((W * (tall ? 0.9 : 0.66)) / n, H * (short ? 0.17 : 0.125)), 34, 120), foot = Math.max(16, H * 0.05);
    const bag = deco('div', 'iv-b'), name = deco('div', 'iv-n s9-turns'), had = new Map();
    w.before.slice().reverse().forEach((l) => found(l).forEach((id) => { const k = (had.get(id) || 0) + 1; had.delete(id); had.set(id, k); }));   // the latest last
    const mine = toks.filter((t) => t.pic), first = new Map(mine.map((t) => [t.pic.id, t]).reverse()), old = [...had.keys()].filter((id) => !first.has(id)).slice(-(n - Math.min(n, first.size))), slots = [...old, ...[...first.values()].sort((a, b) => a.at - b.at).map((t) => t.pic.id)].slice(-n);
    box.append(cur, name, bag); bag.style.cssText = `--z:${px(z)};bottom:${px(foot)}`;
    const cells = Array.from({ length: n }, (_, i) => { const e = el('i', 'iv-s'), id = slots[i]; if (id) { const t = first.get(id), it = icon(id, 'iv-i'); e.append(it); const c = el('span', 'iv-c s9-turns'), k = had.get(id) || 0; e.append(c); Object.assign(e, { it, t, count: turns(tell(c, [[0, k > 1 ? String(k) : ''], ...mine.filter((q) => q.pic.id === id).map((q, j) => [q.at, k + j + 1 > 1 ? String(k + j + 1) : ''])]), fx), new: !k && t }); } bag.append(e); return e; });
    const sel = el('i', 'iv-x'); bag.append(sel);
    if (!text) cur.dataset.song = songName();
    write(cur, toks, false); markBacking('inventory');
    const spot = (id) => cells[slots.indexOf(id)]?.offsetLeft ?? 0, X = (id) => `translateX(${px(spot(id))})`, before = [...had.keys()].filter((id) => slots.includes(id)).at(-1);
    const s = clampN(z * 0.27, 13, 26); name.style.cssText = `font-size:${px(s)};bottom:${px(foot + z * 1.16)}`;
    turns(tell(name, [[0, before && !mine.length ? '' : ''], ...mine.map((t) => [t.at, `+1 ${t.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()}`])]), fx);
    const free = H - g.top - foot - z * 1.2 - s * 2;
    fillFit(cur, g.bw, free * 0.94, Math.min(H * 0.122, W * (tall ? 0.096 : 0.07)) * size, 15);
    cur.style.top = px(g.top + free / 2);
    sel.style.transform = X(mine.at(-1)?.pic.id ?? before); if (!slots.length) sel.style.opacity = 0;
    if (text && !fx) mine.forEach((t) => { t.el.style.color = 'var(--k0)'; });
    if (!text || !fx) return;
    light(toks, fx);
    const S = box.getBoundingClientRect(), at = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2 - S.left, r.top + r.height / 2 - S.top]; };
    const f = before ? [{ at: 0, transform: X(before) }] : [{ at: 0, transform: X(mine[0]?.pic.id) }];
    mine.forEach((t) => {   // from its word to its slot
      turn(t.el, 'var(--unlit)', 'var(--k0)', t.at, fx.start); f.push({ at: Math.max(1, t.at), transform: f.at(-1).transform, easing: EASY }, { at: t.at + clamped(t, 220), transform: X(t.pic.id) });
      const cell = cells[slots.indexOf(t.pic.id)]; if (!cell) return;
      const a = at(t.el), b = at(cell), ms = Math.min(360, fx.dur - t.at - 1), land = t.at + Math.max(1, ms);
      if (cell.new === t) { const x = a[0] - b[0], y = a[1] - b[1]; timeline.add(cell.it, [{ opacity: 0, transform: `translate(${px(x)}, ${px(y)}) scale(0.7)` }, { opacity: 1, transform: `translate(${px(x * 0.55)}, ${px(y * 0.82)}) scale(1.12)`, offset: 0.4 }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: Math.max(1, ms), easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, fx.start); } else pop(cell.it, Math.min(t.at, land), fx.dur, fx, 0.7);
    });
    if (f.length > 1) track(sel, f, fx.start);
  }

  /* ---------- Dialogue ---------- */
  function buildDialogue(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'dialogue'), g = room(1, 1), { W, H } = g, w = place(view), wide = Math.min(W * 0.92, H * 1.7), foot = Math.max(16, H * 0.055), A = g.bottom - g.top, s = clampN(Math.min(H * 0.046, W * 0.056), 16, 40);
    const panel = el('div', 'dl-b'), who = label('dl-n', artist() || songName()), scene = deco('div', 'dl-s'), next = deco('i', 'dl-v'), sprite = el('span', 'dl-p'), pics = faces(sprite, note(), toks);
    box.style.cssText = `width:${px(wide)};bottom:${px(foot)};font-size:${px(s)};--u:${px(Math.max(2, Math.round(s * 0.1)))}`;
    if (!text) cur.dataset.song = songName();
    scene.append(sprite, el('i', 'dl-f')); panel.append(who, cur, next); box.append(scene, panel); write(cur, toks, false); markBacking('dialogue');
    const st = getComputedStyle(panel), pad = parseFloat(st.paddingLeft), vp = parseFloat(st.paddingTop) + parseFloat(st.paddingBottom);
    cur.style.minHeight = '0';
    fillFit(cur, wide - pad * 2, Math.min(A * (short ? 0.66 : tall ? 0.46 : 0.44), A - vp - s), Math.min(H * 0.12, W * (tall ? 0.104 : 0.07)) * size, 15);
    const z = A - panel.offsetHeight - s * 2.2;
    if (z < 60) scene.remove(); else scene.style.cssText = `height:${px(Math.min(z, H * (tall ? 0.36 : 0.36)))};--z:${px(Math.min(z * 0.86, H * 0.28, W * 0.4))}`;
    turns(pics, fx, true);
    if (!text) { next.style.opacity = 0; return; }
    const was = fx && follows('dialogue', view); keep('dialogue', view, {});
    if (!fx) return;
    light(toks, fx);
    const last = toks.at(-1); show(next, Math.min(fx.dur - 1, last.at + clamped(last, 200)), fx); timeline.add(next, [{ transform: 'translateY(-40%)' }, { transform: 'none' }], { delay: Math.min(fx.dur - 1, last.at + clamped(last, 200)), duration: Math.max(1, Math.min(260, fx.dur - last.at)), easing: 'ease-in-out' }, fx.start);
    if (!was) return;
    arrive(panel, { opacity: 0.35, transform: 'scale(0.985)' }, fx, 180);
  }

  /* ---------- Stairs ---------- */
  /* The cat, in a box of 120 by 90 with its paws on the lower edge. On four legs it has parts (the legs swing), sitting it is one drawing. */
  const HEAD = 'M84 15L87 2C87.400 0.600 89 0.300 90 1.200L97.500 8C99.800 7.600 102.200 7.600 104.500 8L112 1.200C113 0.300 114.600 0.600 115 2L118 15C119.500 18 120 21 119.500 24C118 33 111 37.500 101 37.500C91 37.500 84 33 82.500 24C82 21 82.500 18 84 15Z';
  const SIT = { tail: 'M44 84C26 90 14 82 20 70', body: 'M62 34C50 40 38 56 38 72C38 82 42 88 52 88H88C91 88 92 84 89 82.500L84 81C88 68 90 52 86 36Z', dark: 'M54 88C66 88 70 76 62 67M44 54l9 3M40.500 63l9 2.500M74 13v6M70 13.500l1.400 4.500M78 13.500l-1.400 4.500' };
  const WALK = { tail: 'M27 45C14 42 10 31 13 18', body: 'M24 50C24 38 33 34 46 35C60 36.500 70 37 80 33C90 30 97 38 96 49C95 60 88 66 76 66C62 66 54 63 42 65C30 67 24 61 24 50Z', dark: 'M44 36v9M54 37v8M64 37v8M100 11v6M96 11.500l1.400 4.500M104 11.500l-1.400 4.500' };
  const faceOf = (dx, dy) => ({ d: `M${95 + dx} ${18.5 + dy}a2.500 2.500 0 1 0 .01 0zM${108 + dx} ${18.5 + dy}a2.500 2.500 0 1 0 .01 0zM${99.5 + dx} ${26 + dy}h4l-2 2.500z`, class: 'eye' });
  const catBody = (k, dx, dy, face) => drawing('0 0 120 90', { d: k.tail, class: 'tail' }, { d: k.body }, { d: HEAD, transform: `translate(${dx} ${dy})` }, { d: k.dark, class: 'dark' }, faceOf(dx + face, dy));
  window.spKit.cat = { HEAD, SIT, faceOf };   // for the lyric card (special14.js)
  function catOf() {
    const leg = (cls) => el('i', 'leg ' + cls), legs = ['far back', 'far front', 'back', 'front'].map(leg), walk = el('i', 'walk'), sit = el('i', 'sit'), flip = el('i', 'flip'), cat = deco('div', 'sr-cat', flip);
    walk.append(legs[0], legs[1], catBody(WALK, 0, 0, 3), legs[2], legs[3]); sit.append(catBody(SIT, -24, 2, 0)); flip.append(walk, sit);
    return Object.assign(cat, { legs, walk, sit, flip });
  }
  function buildStairs(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'stairs'), g = room(1, 1), { W, H } = g, steps = split(toks, { target: tall ? 11 : 15, max: tall ? 18 : 24, most: 5, runs: tall ? 5 : short ? 3 : 4 }), n = steps.length;
    const A = g.bottom - g.top, R = Math.min(A / n, H * (tall ? 0.17 : 0.27)), d = R * 0.42, h = R - d, dx = W * (tall ? 0.045 : 0.06), S = tall ? W * 0.93 - dx * (n - 1) : W * 0.62, x0 = (W - S - dx * (n - 1)) / 2, y0 = g.top + (A - R * n) / 2 + d;
    const X = (i) => x0 + dx * i, Y = (i) => y0 + R * i, scene = deco('div', 'sr-d'), all = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, focusable: 'false', class: 'sr-all' }), poly = (cls, pts) => all.append(svgEl('path', { class: cls, d: 'M' + pts.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z' }));
    // The whole flight, from the top of the screen to the foot of it: the side first, then a tread and a riser for each step, each in front of the one above.
    const a = -Math.ceil(y0 / R) - 1, b = n + Math.ceil((H - Y(n - 1)) / R), edge = [];
    for (let i = a; i <= b; i++) edge.push([X(i), Y(i)], [X(i), Y(i) + h]);
    poly('side', [...edge, [X(b), H + R], [X(a), H + R]]);
    for (let i = a; i <= b; i++) {
      poly('tread', [[X(i - 1), Y(i) - d], [X(i - 1) + S, Y(i) - d], [X(i) + S, Y(i)], [X(i), Y(i)]]);
      poly('riser', [[X(i), Y(i)], [X(i) + S, Y(i)], [X(i) + S, Y(i) + h], [X(i), Y(i) + h]]);
    }
    const from = Y(0) - d, to = Y(n - 1) + h; all.style.maskImage = `linear-gradient(transparent ${px(Math.max(0, g.top - R * 0.3))}, #000 ${px(Math.max(g.top, from) + 1)}, #000 ${px(to)}, rgba(0, 0, 0, 0.3) ${px(H)})`;
    scene.append(all);
    steps.forEach((p, i) => {
      const lit = el('i', 'sr-l'), tread = el('i', 't'), words = el('span', 'sr-t');
      lit.style.cssText = `left:${px(X(i - 1))};top:${px(Y(i) - d)};width:${px(S + dx)};height:${px(R)};--dx:${px(dx)};--d:${px(d)};--s:var(--s${i % 5});--h:var(--h${i % 5})`;
      tread.style.clipPath = `polygon(0 0, ${px(S)} 0, ${px(S + dx)} 100%, ${px(dx)} 100%)`; lit.append(tread, el('i', 'r')); scene.append(lit);
      const line = el('span'); words.append(line); write(line, p); if (!text) line.dataset.song = songName();
      words.style.cssText = `top:${px(Y(i))};height:${px(h)};${rtl ? 'right' : 'left'}:${px(X(i) + S * 0.035)}`;
      if (i) cur.append(' ');
      cur.append(words); Object.assign(p, { lit, line });
    });
    const cat = catOf(), ch = d * 1.04, cw = ch * 4 / 3; cat.style.cssText = `width:${px(cw)};height:${px(ch)}`;
    if (rtl) scene.style.transform = 'scaleX(-1)';
    const front = deco('div', 'sr-d', cat); front.style.transform = scene.style.transform;
    box.append(scene, cur, front); markBacking('stairs');
    largest((z) => { cur.style.fontSize = px(z); }, () => steps.every((p) => p.line.offsetWidth <= S * 0.93) && steps[0].line.offsetHeight <= h, Math.min(h * 0.66, H * 0.115, W * (tall ? 0.125 : 0.062)) * size, 13);

    /* The cat follows the light: a step lights up, the cat comes down to it, and walks along it to and fro. It comes down only once the next phrase has begun, so it is never in front of a word that is being sung. */
    const way = (i) => (i % 2 ? -1 : 1), end = (i) => X(i) + S * (i % 2 ? 0.12 : 0.88), at = (i, x, up = 0) => `translate(${px(x - cw / 2 - dx * 0.1)}, ${px(Y(i) - d * 0.1 - ch - up)})`;
    if (!text) steps[0].lit.style.opacity = 0;
    if (!fx) { cat.walk.style.opacity = 0; cat.style.transform = at(n - 1, end(n - 1)); cat.flip.style.transform = `scaleX(${way(n - 1)})`; return; }
    light(toks, fx);
    const begins = (i) => (i ? steps[i][0].at : 0), go = [], pose = [{ at: 0, opacity: 1, easing: 'step-end' }], face = [], swing = cat.legs.map(() => []), legs = (t, v) => swing.forEach((f, k) => f.push({ at: t, transform: `rotate(${v[k]}deg)` })), STAND = [0, 0, 0, 0];
    let x = X(0) + S * 0.28 - dx;   // where it stood before, on the step above
    for (let i = 0; i < n; i++) {
      const t0 = begins(i), t1 = i < n - 1 ? begins(i + 1) : fx.dur, L = Math.min(360, (t1 - t0) * 0.4), land = t0 + L, last = i === n - 1, free = (t1 - land) * (last ? 0.9 : 1), need = Math.abs(end(i) - x - dx), can = free * (last ? 0.0055 : 0.0032) * cw;
      const far = Math.min(need, can), goes = far > cw * 0.3 || last, xs = last ? end(i) - way(i) * far : x + dx, x1 = goes ? xs + way(i) * far : xs, walk = goes ? Math.min(free, far / cw / 0.0016) : 0;
      face.push({ at: t0, transform: `scaleX(${way(i)})`, easing: 'step-end' });
      pose.push({ at: t0, opacity: 1, easing: 'step-end' });
      for (let k = 0; k <= 8; k++) { const u = k / 8; go.push({ at: t0 + L * u, transform: at(i, x + (xs - x) * u, R * (1 - u) + R * 1.1 * u * (1 - u)) }); }   // a step down, in an arc
      legs(t0, STAND); legs(t0 + L * 0.25, [32, -34, 40, -42]); legs(t0 + L * 0.7, [30, -38, 38, -32]); legs(land, STAND);
      if (walk) {
        const m = Math.max(2, Math.round(far / cw / 0.84) * 2);
        for (let k = 1; k < m; k++) { const q = k % 2 ? 21 : -21; legs(land + (walk * k) / m, [q, -q, -q, q]); }
        legs(land + walk, STAND); go.push({ at: land + walk, transform: at(i, x1) });
      }
      if (last || free - walk > 420) pose.push({ at: land + walk, opacity: 0, easing: 'step-end' });   // it sits down to wait
      x = x1;
      if (!last) { go.push({ at: t1, transform: at(i, x) }); legs(t1, STAND); }
    }
    track(cat, go, fx.start); track(cat.flip, face.length > 1 ? face : [...face, { ...face[0], at: 1 }], fx.start); swing.forEach((f, k) => track(cat.legs[k], f, fx.start));
    track(cat.walk, pose, fx.start); track(cat.sit, pose.map((f) => ({ ...f, opacity: 1 - f.opacity })), fx.start);
    steps.forEach((p, i) => show(p.lit, i ? begins(i) : 0, fx, 200));
  }

  Object.assign(LAYOUTS, { magazine: buildMagazine, clapper: buildClapper, bookstack: buildBookStack, nighttrain: buildNightTrain, lighthouse: buildLighthouse, record: buildRecord, inventory: buildInventory, dialogue: buildDialogue, stairs: buildStairs });

  /* ---------- Pictures in the Style panel ---------- */
  const { art, pic, hold, last } = window.spKit.eleventh;
  art('magazine', (a) => a.append(hold('', pic('cloud'))));
  art('lighthouse', (a) => a.prepend(hold('b'), hold('t', drawing('0 0 120 320', ...TOWER))));
  art('inventory', (a) => a.append(hold('', ...['key', 'flower', 'cloud', '', ''].map((id) => hold(id === 'cloud' ? 'on' : '', ...(WORD_ICONS[id] ? [pic(id)] : []))))));
  art('dialogue', (a) => a.prepend(hold('', pic('cloud'))));
  art('stairs', (a) => {
    const step = (i, on) => { const x = 14 + i * 12, y = 13 + i * 31; return [{ d: `M${x - 12} ${y - 11}h150l12 11h-150z`, class: on ? 'tl' : 't' }, { d: `M${x} ${y}h150v20h-150z`, class: on ? 'rl' : 'r' }]; }, s = drawing('0 0 206 100', { d: 'M2 2L14 13v20l12 11v20l12 11v25H2z', class: 'sd' }, ...step(0, true), ...step(1, true), ...step(2)), c = catBody(SIT, -24, 2, 0);
    s.setAttribute('preserveAspectRatio', 'xMinYMin slice');
    c.setAttribute('class', 'cat'); a.prepend(hold('', s, c));
  });
})();

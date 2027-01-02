/* Lyrical: ten more Special styles with a layout of their own (1 Jan 2027, Miguel: "imaginate and idealise more special styles to
   make it into 75 styles. following similar designs and imaginations as the other styles"). The rest of the twenty-eight are in
   special12.js and special13.js. What they keep: a dark, quiet ground, medium letters that are never bent, small pictures, words
   that light up as they are sung. What is new is where things stand:

   - Calendar: the line's phrases are the day's events, and the red line of the hour comes down through them. It says the time.
   - Cinema: the line in changeable letters on the board over the doors. Its rows and its bulbs light up as it is sung.
   - Browser: the lines are tabs; the one being sung is the page that is open, and it loads as it is sung.
   - Picture check: "select all squares that match": the line's words are found among the squares as they are sung.
   - Wallet: every line is a card; the one being sung is at the front.
   - Washing line: every phrase hangs on the line on something of its own, and a bird hops along with the words.
   - Dashboard: a car's instruments: the pace of the singing, how far the song has come, and the pictures as warning lights.
   - Postcard: the line written on the back of a card, its picture on the stamp, the time in the postmark.
   - Pie chart: how much of the line's time each phrase takes.
   - News: the line in the band at the foot of the screen, its picture over the shoulder, the next lines in the ticker.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are animated,
   nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line is shown,
   still. Uses window.spKit (its `ninth` is special9.js's) and lyrical.js's page globals. Names are in STYLES and colours for
   covers in coverVars/albumVars (lyrical.js); looks, clocks and tiles in special11.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, room, turn, split, icon, hash, pictureFor } = window.spKit;
  const { weak, longest, seedOf, follows, keep, clamped, TICK } = window.spKit.fifth;
  const { px, EASY, inner, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns, tell, faces, note, largest, inside, within, whole, lineOf } = window.spKit.ninth;
  const initial = () => ([...(artist() || songName() || '♪')][0] || '♪').toUpperCase();
  const cutTo = (e, most, least = 9) => largest((z) => { e.style.fontSize = px(z); }, () => inside(e), most, least);   // one row of text, as large as its place allows
  /* A cover for a thing that is lit for a while: on from `at`, off again at `until`. */
  const during = (e, at, until, fx) => turns([{ e: null, at: 0 }, { e, at }, ...(until < fx.dur ? [{ e: null, at: until }] : [])], fx);
  /* Everything in a box comes from one line to the next: where it was, and the time it takes. */
  const arrive = (e, from, fx, ms = 340) => timeline.add(e, [from, { opacity: 1, transform: 'none' }], { duration: Math.min(ms, fx.dur), easing: EASY }, fx.start);

  /* ---------- Calendar ---------- */
  function buildCalendar(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'calendar'), g = room(tall ? 0.92 : 0.8, 1), { W, H } = g, w = place(view), wide = Math.min(g.bw, H * 1.42);
    const rows = split(toks, { target: tall ? 13 : 20, max: tall ? 22 : 34, most: 7, runs: short ? 2 : 4 }), cap = Math.min(H * 0.078, W * (tall ? 0.086 : 0.05)) * size, s = clampN(Math.min(cap * 0.42, H * 0.032), 12, 26);
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)};font-size:${px(s)}`;
    const day = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), head = deco('div', 'cal-h', label('', day), label('', songName())), body = el('div', 'cal-b');
    const other = (l) => { const e = el('div', 'cal-o'); e.append(label('cal-t', view.synced ? mins(l.t) : ''), lineOf(l.text)); return e; };
    const prev = short || !text ? null : w.before[0], next = short ? null : w.after[0];
    if (prev) body.append(other(prev));
    body.append(cur); if (next) body.append(other(next));
    box.append(head, body);
    rows.forEach((p, i) => {
      const r = el('span', 'cal-r'), e = el('span', 'cal-e'), words = el('span', 'cal-w'), pics = p.filter((t) => t.pic);
      r.style.setProperty('--k', `var(--k${i % 3})`); p.on = deco('i', 'cal-on');
      write(words, p, false); e.append(p.on, words); if (!text) words.dataset.song = songName();
      if (pics.length) { p.art = deco('span', 'cal-i'); p.list = pics.map((t) => ({ e: icon(t.pic.id, 's9-p'), at: t.at })); p.art.append(...p.list.map((q) => q.e)); e.append(p.art); }
      r.append(label('cal-t', text && view.synced ? mins(w.start + p[0].at) : ''), e);
      if (i) cur.append(' ');
      cur.append(r); p.row = r; p.words = words;
    });
    markBacking('calendar'); whole(cur, toks);
    const most = g.bottom - g.top, rest = box.offsetHeight - cur.offsetHeight, free = Math.max(60, most - rest), long = (p) => (rows[rows.indexOf(p) + 1]?.[0].at ?? p[p.length - 1].next) - p[0].at;
    const f = largest((z) => { cur.style.fontSize = px(z); }, () => cur.offsetHeight <= free && rows.every((p) => within(p.words, p)), cap, 14);
    cur.style.height = px(Math.min(free, Math.max(cur.offsetHeight, rows.length * f * (tall ? 3 : 2.5))));   // what is left over goes to the longer phrases
    rows.forEach((p) => { p.row.style.flexGrow = Math.max(0.4, long(p) / 1000).toFixed(2); });
    const hour = el('div', 'cal-n'), y = (e, k) => cur.offsetTop + e.offsetTop + e.offsetHeight * k;
    hour.append(...nowIn('cal-c'), deco('i', 'cal-d')); body.append(hour);
    const T = (v) => `translateY(${px(v)})`, end = y(rows[rows.length - 1].row, 1) - 2;
    hour.style.transform = T(text ? end : y(rows[0].row, 0));
    if (!text) { rows[0].on.style.opacity = 0; return; }
    const was = fx && follows('calendar', view); keep('calendar', view, {});
    rows.forEach((p) => { if (p.list) turns(p.list.length > 1 ? p.list : [], fx, true); });
    if (!fx) return;
    light(toks, fx);
    const f2 = [];
    rows.forEach((p, i) => {
      show(p.on, p[0].at, fx);
      if (p.list) { const t = p.find((q) => q.pic); turn(p.art, 'var(--unlit)', 'var(--k)', t.at, fx.start); pop(p.list[0].e, t.at, fx.dur, fx, 0.76); }
      f2.push({ at: i ? p[0].at : 0, transform: T(y(p.row, 0) + 2) });
    });
    f2.push({ at: Math.max(f2[f2.length - 1].at + 1, rows[rows.length - 1].at(-1).next), transform: T(end) });
    track(hour, f2, fx.start);
    if (was) arrive(body.firstElementChild === cur ? cur : body, { opacity: 0.3, transform: `translateY(${px(s * 2.4)})` }, fx);
  }

  /* ---------- Cinema ---------- */
  function buildCinema(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'cinema'), g = room(1, 1), { W, H } = g, w = place(view), A = g.bottom - g.top, way = rtl ? -1 : 1;
    const rows = split(toks, { target: tall ? 12 : 18, max: tall ? 18 : 27, most: 6, runs: tall ? 5 : 3 }), n = rows.length;

    /* The front of the house: the sign with the film's name up the side (across the top on a tall screen), the board, and the doors below it between two posters. */
    const ground = g.bottom, hall = short ? 0 : A * (tall ? 0.25 : 0.27), under = short ? 0 : H * 0.03, edge = clampN(Math.min(W, H) * 0.032, 12, 34), blade = tall ? H * 0.07 : Math.min(W * 0.085, H * 0.13), wide = (tall ? W * 0.9 : Math.min(W * 0.78, H * 1.3)) * Math.min(1, 0.9 + currentScale * 0.1), space = ground - hall - under - g.top - (tall ? blade + H * 0.012 : short ? 0 : H * 0.03), deep = Math.min(space, H * (tall ? 0.37 : short ? 0.5 : 0.35) * Math.min(1.1, currentScale) + edge * 2), left = tall ? (W - wide) / 2 : (W - wide - blade * 0.8) / 2 + blade * 0.8, foot = short ? g.top + (A + deep) / 2 : ground - hall - under - (space - deep) * 0.35, top = foot - deep;
    const dw = hall * (tall ? 0.8 : 1.24), at = (e, l, t, x, y) => { e.style.cssText = `left:${px(rtl ? W - l - x : l)};top:${px(t)};width:${px(x)};height:${px(y)}`; return e; }, house = deco('div', 'ci-d'), bulbs = [], row = (t) => { const r = el('i', 'ci-r'), on = el('i', 'on'), q = el('i', 'q'); on.append(q); r.append(on); at(r, left + edge * 0.3, t, wide - edge * 0.6, edge); bulbs.push({ on, q }); return r; };
    const sign = deco('div', 'ci-s' + (tall ? ' across' : ''), label('ci-n', songName())), name = sign.firstChild, face = at(deco('div', 'ci-f'), left, top, wide, deep); box.style.setProperty('--b', px(edge));
    if (tall) at(sign, W * 0.14, top - blade + 1, W * 0.72, blade); else { const up = short ? 0 : H * 0.03, down = short ? 0 : under + hall * 0.5; at(sign, left - blade * 0.86, top - up, blade, deep + up + down); }
    if (!short) {
      const wallTop = top - (tall ? blade * 0.5 : H * 0.014), doors = at(el('i', 'ci-o'), W / 2 - dw / 2 + (tall ? 0 : blade * 0.4), ground - hall * 0.86, dw, hall * 0.86);
      for (let i = 0; i < 4; i++) doors.append(el('i'));
      house.append(at(el('i', 'ci-w'), left + wide * 0.025, wallTop, wide * 0.95, ground - wallTop), at(el('i', 'ci-u'), left, foot, wide, under), doors, at(el('i', 'ci-g'), 0, ground, W, Math.max(2, H * 0.004)));
    }
    house.append(sign, face, row(top), row(foot - edge));
    at(cur, left + edge, top + edge, wide - edge * 2, deep - edge * 2); box.append(house, cur);
    rows.forEach((p, i) => { const r = el('span', 'ci-l'), on = deco('i', 'ci-on'), line = el('span', 'ci-t'); write(line, p, false); if (!text) line.dataset.song = songName(); r.append(on, line); if (i) cur.append(' '); cur.append(r); Object.assign(p, { r, on, line }); });
    markBacking('cinema');
    const high = (deep - edge * 2) / n, most = Math.min(high * 0.84, H * (tall ? 0.1 : 0.17), W * 0.2) * size;
    largest((z) => { cur.style.fontSize = px(z); }, () => rows.every((p) => p.line.offsetWidth <= (wide - edge * 2) * 0.94) && rows[0].line.offsetHeight <= high, most, 12);
    name.style.fontSize = px(blade * 0.62);
    if (tall) cutTo(name, blade * 0.66, 12);
    else { sign.classList.toggle('turned', [...songName()].length > 13 || !/^[\p{L}\p{N}\p{P}\p{Zs}]*$/u.test(songName()) || /[\u0590-\u08FF]/.test(songName())); largest((z) => { name.style.fontSize = px(z); }, () => name.scrollHeight <= name.clientHeight + 1 && name.scrollWidth <= name.clientWidth + 1, blade * 0.68, 9); }

    /* A poster each side of the doors for the line's pictures. */
    const pics = toks.filter((t) => t.pic), cases = [];
    if (!short) {
      const k = Math.max(2, pics.length), ph = hall * 0.66, pw = Math.min(ph * 0.72, (wide * 0.95 - dw) / (k + (k % 2)) - W * 0.012), half = Math.ceil(k / 2), mid = W / 2 + (tall ? 0 : blade * 0.4), step = ((wide * 0.95 - dw) / 2) / half;
      for (let i = 0; i < k; i++) {
        const side = i < half ? -1 : 1, j = i < half ? half - 1 - i : i - half, c = mid + side * (dw / 2 + step * (j + 0.5)), e = at(el('i', 'ci-p'), c - pw / 2, ground - hall * 0.82, pw, ph), t = pics[i];
        e.append(icon(t ? t.pic.id : 'music-notes', 'ci-i')); if (t) { t.lit = el('i', 'on'); t.lit.append(icon(t.pic.id, 'ci-i')); e.append(t.lit); } house.append(e); cases.push(e);
      }
    }
    const total = toks.length, X = (v) => `translateX(${((v - 1) * way * 100).toFixed(2)}%)`, back = (v) => `translateX(${((1 - v) * way * 100).toFixed(2)}%)`;
    if (!text) { bulbs.forEach((b) => { b.on.style.opacity = 0; }); return; }
    const was = fx && follows('cinema', view); keep('cinema', view, {});
    if (!fx) return;
    const count = Math.max(1, Math.round((wide - edge * 0.6) / edge)), lit = (i) => Math.max(1, Math.round((count * (i + 1)) / total)) / count;
    for (const b of bulbs) { const f = (fn) => [{ at: 0, transform: fn(0), easing: 'step-end' }, ...toks.map((t, i) => ({ at: Math.max(1, t.at), transform: fn(lit(i)), easing: 'step-end' })), { at: Math.max(fx.dur, toks[total - 1].at + 2), transform: fn(1) }]; track(b.on, f(X), fx.start); track(b.q, f(back), fx.start); }
    rows.forEach((p, i) => {
      show(p.on, p[0].at, fx, 140);
      p.forEach((t, k) => track(t.el, [{ at: 0, color: 'var(--unlit)', easing: 'step-end' }, { at: Math.max(1, p[0].at), color: k ? 'var(--soon)' : 'var(--cur)', easing: 'step-end' }, ...(k ? [{ at: Math.max(2, t.at), color: 'var(--cur)', easing: 'step-end' }] : []), { at: Math.max(fx.dur, t.at + 1), color: 'var(--cur)' }], fx.start));
      if (was) arrive(p.line, { opacity: 0, transform: `translateX(${px((i % 2 ? -1 : 1) * wide * 0.06)})` }, fx, 300);   // the letters are slid in along their rails
    });
    pics.forEach((t) => { if (t.lit) { show(t.lit, t.at, fx, 90); pop(t.lit.firstChild, t.at, t.next, fx, 0.75); } });
  }

  /* ---------- Browser ---------- */
  const NAV = [['M14.500 5.500L8 12l6.500 6.500'], ['M9.500 5.500L16 12l-6.500 6.500'], ['M19 12a7 7 0 1 1-2.200-5.100', 'M19.300 3.500v4h-4']], LOCK = ['M7 10.500h10a1 1 0 0 1 1 1v6.500a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-6.500a1 1 0 0 1 1-1z', 'M8.800 10.500V8a3.200 3.200 0 0 1 6.400 0v2.500'];
  const slugOf = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'song';
  function buildBrowser(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'browser'), g = room(1, 1), { W, H } = g, w = place(view), wide = Math.min(W * (tall ? 0.93 : 0.88), H * 1.72), high = Math.min(g.bottom - g.top, wide * (tall ? 1.24 : 0.66)), s = clampN(Math.min(H * 0.03, W * (tall ? 0.034 : 0.019)), 11.5, 25);
    box.style.cssText = `width:${px(wide)};height:${px(high)};top:${px(g.mid)};font-size:${px(s)}`;
    const tab = (l, on) => { const t = el('div', 'br-t' + (on ? ' on' : '')), p = l && l.text.split(/\s+/).map((x) => pictureFor(x, true)).find(Boolean), dot = deco('span', 'br-i'); if (p) dot.append(icon(p.id, 's9-p')); else dot.classList.add('none'); t.append(dot, on ? label('br-x', text || songName()) : lineOf(l.text), deco('i', 'br-c')); return t; };
    const tabs = el('div', 'br-s'), bar = deco('div', 'br-b'), page = el('div', 'br-g'), pic = deco('span', 'br-p'), load = el('i', 'br-l'), done = el('i');
    const around = [...(text ? w.before.slice(0, tall || short ? 0 : 1) : []), null, ...w.after.slice(0, tall ? 1 : 2)];
    tabs.append(...around.map((l) => tab(l || { text: text || '' }, !l)));
    const url = deco('span', 'br-u'); url.dir = 'ltr'; url.append(drawing('0 0 24 24', ...LOCK), label('', `${slugOf(songName())}/${text ? w.n : ''}`));
    bar.append(...NAV.map((d) => drawing('0 0 24 24', ...d)), url); load.append(done); bar.append(load);
    const pics = faces(pic, text ? el('i') : note(), toks), has = pics.length > 1 || !text;
    if (!text) cur.dataset.song = songName();
    page.append(cur); if (has) page.append(pic);
    box.append(tabs, bar, page); write(cur, toks, false); markBacking('browser');
    const st = getComputedStyle(page), iw = page.clientWidth - 2 * parseFloat(st.paddingLeft), ih = page.clientHeight - 2 * parseFloat(st.paddingTop), z = has ? (tall ? Math.min(ih * 0.4, iw * 0.5) : Math.min(iw * 0.27, ih * 0.66)) : 0;
    pic.style.cssText = `width:${px(z)};height:${px(z)}`;
    fillFit(cur, tall ? iw : iw - (z ? z + iw * 0.05 : 0), tall ? ih - z - (z ? s : 0) : ih, Math.min(H * 0.125, W * (tall ? 0.1 : 0.072)) * size, 15);
    const X = (k) => `translateX(${((rtl ? 1 : -1) * 100 * (1 - k)).toFixed(1)}%)`;
    turns(pics, fx, true);
    if (!text) { done.style.transform = X(0); return; }
    const was = fx && follows('browser', view); keep('browser', view, {});
    if (!fx) { done.style.opacity = 0; return; }
    light(toks, fx);
    const f = [{ at: 0, transform: X(0.04) }]; let n = 0; const all = toks.reduce((m, t) => m + t.n, 0);
    toks.forEach((t) => { const a = n / all; n += t.n; f.push({ at: Math.max(1, t.at), transform: X(Math.max(0.04, a)), easing: EASY }, { at: t.at + clamped(t, 380), transform: X(n / all) }); });
    track(done, f, fx.start);
    if (was) { arrive(page.firstElementChild, { opacity: 0, transform: `translateX(${px((rtl ? -1 : 1) * wide * 0.05)})` }, fx, 260); }
  }

  /* ---------- Picture check ---------- */
  const SQUARES = ['car-profile', 'tree', 'bridge', 'umbrella', 'boat', 'bird', 'house', 'flower', 'cat', 'train', 'mountains', 'camera', 'guitar', 'key', 'cloud', 'fish', 'leaf', 'bell'];
  function buildCheck(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'captcha'), g = room(1, 1), { W, H } = g, free = g.bottom - g.top, seed = seedOf(text || songName());
    const D = tall ? Math.min(W * 0.9, free * 0.6) : Math.min(free, W * 0.44), gap = Math.max(4, D * 0.014), q = (D - gap * 2) / 3, side = tall ? D : Math.min(W * 0.92 - D, D * 1.16), s = clampN(D * (tall ? 0.04 : 0.032), 12, 24);
    const head = el('div', 'ca-h'), grid = deco('div', 'ca-g'), count = el('span', 's9-turns'), foot = deco('div', 'ca-f', label('', 'Found'), count);
    if (tall) box.classList.add('tall');
    box.style.cssText = `top:${px(g.mid)};font-size:${px(s)};--q:${px(q)};--gap:${px(gap)};--d:${px(D)};--side:${px(side)}`;
    if (!text) cur.dataset.song = songName();
    head.append(deco('div', 'ca-q', label('', 'Select all squares that match')), cur, foot); box.append(head, grid);
    // The squares to find: the words with a picture, and the strong ones until there are a few.
    const strong = toks.filter((t) => t.pic || (!weak(t) && t.n < 12 && t.n > 1 && !t.back)), pick = new Set(strong.filter((t) => t.pic).slice(0, 4)), seen = new Set([...pick].map((t) => inner(t.text).toLowerCase()));
    for (const t of [...strong].sort((a, b) => b.n - a.n)) { const k = inner(t.text).toLowerCase(); if (pick.size < 4 && !seen.has(k)) { pick.add(t); seen.add(k); } }
    const find = text ? (pick.size ? toks.filter((t) => pick.has(t)) : [longest(toks)]) : [], used = new Set(find.map((t) => t.pic?.id)), spare = SQUARES.filter((id) => !used.has(id)).map((id, i) => [id, hash(seed, i)]).sort((a, b) => a[1] - b[1]).map(([id]) => ({ id }));
    const order = Array.from({ length: 9 }, (_, i) => [i, hash(seed, i + 40)]).sort((a, b) => a[1] - b[1]).map(([i]) => i), cells = new Array(9);
    find.forEach((t, i) => { cells[order[i]] = { t }; }); let k = 0;
    for (let i = 0; i < 9; i++) {
      const c = cells[i] ||= spare[k++], e = el('i', 'ca-t'), face = el('i', 'ca-s');
      if (c.t && !c.t.pic) { const b = label('ca-w', inner(c.t.text)); face.append(b); } else face.append(icon(c.t ? c.t.pic.id : c.id, 'ca-i'));
      e.append(face); grid.append(e); c.face = face;
      if (!c.t) continue;
      const on = el('i', 'ca-v'), face2 = face.cloneNode(true), lit = el('i', 'ca-on'); on.append(drawing('0 0 24 24', TICK)); lit.append(...face2.childNodes); face.append(lit); e.append(on); c.on = on; c.lit = lit;
    }
    grid.querySelectorAll('.ca-w').forEach((e) => cutTo(e, q * 0.3, 8));
    write(cur, toks, false); markBacking('captcha');
    const st = getComputedStyle(head), iw = head.clientWidth - 2 * parseFloat(st.paddingLeft), room4 = (tall ? free - D - gap : D) - (head.scrollHeight - cur.offsetHeight);
    if (tall) head.style.minHeight = px(0);
    fillFit(cur, iw, Math.max(50, room4), Math.min(D * 0.15, W * (tall ? 0.09 : 0.06), H * 0.115) * size, 15);
    const got = cells.filter((c) => c.t).sort((a, b) => a.t.at - b.t.at);
    turns(tell(count, [[0, text ? `0 of ${got.length}` : '0 of 0'], ...got.map((c, i) => [c.t.at, `${i + 1} of ${got.length}`])]), fx);
    if (!text) return;
    got.forEach((c) => { c.face.style.transform = 'scale(0.84)'; });
    if (!fx) return;
    light(toks, fx);
    got.forEach((c) => {
      const o = { delay: c.t.at, duration: clamped(c.t, 220), easing: EASY };
      timeline.add(c.face, [{ transform: 'none' }, { transform: 'scale(0.84)' }], o, fx.start);
      show(c.lit, c.t.at, fx); show(c.on, c.t.at, fx); pop(c.on, c.t.at, c.t.at + 260, fx, 0.3);
    });
  }

  /* ---------- Wallet ---------- */
  function buildWallet(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'wallet'), g = room(1, 1), { W, H } = g, w = place(view), A = H - g.top, wide = Math.min(W * (tall ? 0.9 : 0.66), H * (short ? 1.5 : 1.02)), strip = clampN(A * 0.105, 38, 92), up = text ? w.before.slice(0, short ? 0 : tall ? 3 : 2).reverse() : [], down = w.after.slice(0, short ? 1 : tall ? 2 : 1);
    const high = Math.min(A - (up.length + down.length) * strip - A * 0.02, wide * (tall ? 0.86 : 0.62)), s = clampN(strip * 0.34, 13, 27), total = up.length * strip + high + down.length * strip, top = g.top + Math.max(0, (A - total) * (down.length ? 0.5 : 0.36));
    box.style.cssText = `width:${px(wide)};font-size:${px(s)};--strip:${px(strip)};--rad:${px(clampN(wide * 0.032, 14, 34))}`;
    const tone = (n) => `var(--c${(((n % 5) + 5) % 5)})`, cards = [], put = (e, n, y, h) => { e.style.cssText = `top:${px(y)};height:${px(h)};--c:${tone(n)}`; box.append(e); cards.push(e); return e; };
    const other = (l) => { const c = el('div', 'wa-c'), t = l.text.split(/\s+/).map((x) => pictureFor(x, true)).find(Boolean); c.append(lineOf(l.text)); if (t) c.append(icon(t.id, 'wa-i')); return c; };
    up.forEach((l, i) => put(other(l), w.n - up.length + i, top + i * strip, high));
    const y0 = top + up.length * strip, main = put(el('div', 'wa-c on'), w.n, y0, high + (down.length ? strip : 0)), pic = deco('span', 'wa-p');
    const pics = faces(pic, note(), toks), chip = deco('i', 'wa-k');
    if (!text) cur.dataset.song = songName();
    main.append(deco('div', 'wa-h', label('', songName())), pic, cur, deco('div', 'wa-f', label('', `•••• ${String(w.n || 0).padStart(4, '0')}`), label('', text && view.synced ? mins(w.start) : '')));
    main.style.setProperty('--foot', px(down.length ? strip : 0));
    down.forEach((l, i) => put(other(l), w.n + 1 + i, y0 + high + i * strip, high));
    write(cur, toks, false); markBacking('wallet');
    const st = getComputedStyle(main), pad = parseFloat(st.paddingLeft), h = main.querySelector('.wa-h').offsetHeight, f = main.querySelector('.wa-f').offsetHeight;
    fillFit(cur, wide - pad * 2, high - pad * 2 - h - f - s * 0.8, Math.min(H * 0.105, W * (tall ? 0.09 : 0.06)) * size, 15);
    turns(pics, fx, true);
    if (!text) return;
    const was = fx && follows('wallet', view); keep('wallet', view, {});
    if (!fx) return;
    light(toks, fx);
    if (!was) return;
    const o = { duration: Math.min(360, fx.dur), easing: EASY };
    cards.forEach((c) => timeline.add(c, [{ transform: `translateY(${px(c === main ? high : strip)})` }, { transform: 'none' }], o, fx.start));
  }

  /* ---------- Washing line ---------- */
  /* What hangs there, drawn to the size its words need: in px, from the line it is pegged to. */
  const CLOTHS = {
    shirt: (w, h) => { const s = Math.min(w * 0.13, h * 0.2), a = s, b = w - s, k = Math.min(w * 0.13, 60), y = Math.min(h * 0.34, w * 0.26); return `M${w / 2 - k} 0Q${w / 2} ${k * 0.95} ${w / 2 + k} 0L${b - s * 0.1} ${h * 0.03}Q${b + s * 0.2} ${h * 0.05} ${w} ${y}L${w - s * 0.95} ${y * 1.3}L${b} ${y * 1.02}V${h - 3}Q${w / 2} ${h + 4} ${a} ${h - 3}V${y * 1.02}L${s * 0.95} ${y * 1.3}L0 ${y}Q${a - s * 0.2} ${h * 0.05} ${a + s * 0.1} ${h * 0.03}z`; },
    towel: (w, h) => `M0 0H${w}L${w - 2} ${h}H2z`,
    sheet: (w, h) => { const n = 4, q = w / n; return `M0 0H${w}V${h - q * 0.07}${Array.from({ length: n }, () => `q${-q / 2} ${q * 0.15} ${-q} 0`).join('')}z`; },
  };
  const BIRD = ['M12 34C4 30 1 22 2 15L14 24C17 12 28 5 39 8C47 10 51 16 51 22L60 25L50 28C47 38 36 43 26 41C20 40 15 38 12 34z', { d: 'M17 26C24 21 33 22 38 28C32 36 22 36 17 26z', class: 'w' }, { d: 'M43 17.500a2 2 0 1 0 .01 0z', class: 'e' }, { d: 'M27 41v8M34 41v8', class: 'f' }];
  window.spKit.wash = { CLOTHS, BIRD };   // for the lyric card (special14.js)
  const FRAME = 1000 / 24;
  function buildWashing(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'washing'), g = room(1, 1), { W, H } = g, seed = seedOf(text || songName()), way = rtl ? -1 : 1;
    const parts = split(toks, { target: tall ? 13 : 12, max: tall ? 20 : 19, most: 4, runs: tall ? 4 : short ? 4 : 6 }), n = parts.length, rows = tall ? n : n > 4 || (n > 3 && !short) ? 2 : 1, per = Math.ceil(n / rows);
    const A = g.bottom - g.top, R = A / rows, sag = Math.min(R * 0.07, W * 0.02), lean = (j) => (j % 2 ? -1 : 1) * Math.min(R * 0.04, W * 0.016), y0 = (j) => g.top + R * j + R * (rows > 1 ? 0.06 : 0.1) + (short ? 0 : H * 0.012), ropeY = (j, x) => { const k = x / W; return y0(j) + lean(j) * (k - 0.5) * 2 + sag * 4 * k * (1 - k); }, slope = (j, x) => (Math.atan((lean(j) * 2 + sag * 4 * (1 - (2 * x) / W)) / W) * 180) / Math.PI;
    const scene = deco('div', 'ws-d'), art = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, focusable: 'false' }), add = (cls, d) => art.append(svgEl('path', { class: cls, d }));

    /* The houses behind: roofs against the night, a few windows still lit. */
    let roofs = '', panes = ''; const u = Math.min(W, H * 1.3) * 0.1;
    for (let x = -u * hash(seed, 1), i = 0; x < W; i++) {
      const wide = u * (1.1 + hash(seed, i + 10) * 1.1), high = u * (0.9 + hash(seed, i + 30) * 1.3), t = H - high, peak = hash(seed, i + 50) > 0.45 ? u * 0.5 : 0, c = x + wide * (0.2 + hash(seed, i + 70) * 0.3);
      roofs += `M${x} ${H}V${t}${peak ? `L${x + wide / 2} ${t - peak}L${x + wide} ${t}` : `H${x + wide}`}V${H}zM${c} ${t + u * 0.1}v${-u * (peak ? 0.62 : 0.3)}h${u * 0.16}v${u * (peak ? 0.62 : 0.3)}z`;
      for (let k = 0; k < 2; k++) if (hash(seed, i * 3 + k + 90) > 0.5) panes += `M${x + wide * (0.24 + k * 0.34)} ${t + high * (0.28 + 0.2 * hash(seed, i + k))}h${u * 0.15}v${u * 0.2}h${-u * 0.15}z`;
      x += wide;
    }
    add('rf', roofs); add('pn', panes);
    for (let j = 0; j < rows; j++) { const p = Array.from({ length: 25 }, (_, i) => { const x = W * (-0.02 + (1.04 * i) / 24); return `${x.toFixed(1)} ${ropeY(j, x).toFixed(1)}`; }); add('rp', 'M' + p.join('L')); }
    scene.append(art); box.append(scene, cur);

    /* A cloth for every phrase. All the words are one size, the largest at which each phrase fits its own. */
    const kinds = ['shirt', 'towel', 'sheet'], gap = W * (tall ? 0.06 : 0.026), cell = (W * (tall ? 0.9 : 0.95) - gap * (per - 1)) / per, room4 = R * (rows > 1 ? 0.8 : 0.74) - sag;
    parts.forEach((p, i) => {
      const e = el('span', 'ws-c'), body = el('span', 'ws-t'), t = p.find((q) => q.pic), j = Math.floor(i / per), kind = kinds[(seed + i) % 3]; p.kind = kind;
      e.style.cssText = `--c:var(--c${(seed + i) % 5});--u:var(--u${(seed + i) % 5})`;
      if (t && !short) { p.ico = icon(t.pic.id, 'ws-i'); p.key = t; body.append(p.ico); }
      const line = el('span', 'ws-l'); write(line, p, false); if (!text) line.dataset.song = songName();
      body.append(line); e.append(body); if (i) cur.append(' '); cur.append(e); Object.assign(p, { e, body, line, j });
    });
    markBacking('washing'); whole(cur, toks, 15);
    const wide = tall ? Math.min(cell, W * 0.8) : Math.min(cell, H * 0.62), inner = (p) => wide * (p.kind === 'shirt' ? 0.64 : 0.86);
    parts.forEach((p) => { p.line.style.maxWidth = px(inner(p)); });
    const z = largest((v) => { cur.style.fontSize = px(v); }, () => parts.every((p) => p.body.offsetHeight <= room4 * 0.8 && p.line.scrollWidth <= inner(p) + 1 && p.every((t) => t.el.offsetWidth <= inner(p) + 1)), Math.min(H * (tall ? 0.07 : 0.1), W * (tall ? 0.125 : 0.066)) * size, 13);
    parts.forEach((p, i) => {
      const count = Math.min(per, n - p.j * per), k = i % per, x0 = tall ? W / 2 + (n > 1 ? (i % 2 ? 1 : -1) * way * (W * 0.47 - wide / 2) * 0.72 : 0) : W / 2 + way * (k - (count - 1) / 2) * Math.min((wide + gap) * 1.22, count > 1 ? (W * 0.93 - wide) / (count - 1) : W), high = clampN(p.body.offsetHeight + z * (p.kind === 'shirt' ? 1.5 : 1.25), wide * (tall ? 0.42 : p.kind === 'shirt' ? 0.86 : 0.74), room4), y = ropeY(p.j, x0);
      p.x = x0; p.w = wide; p.y = y;
      p.e.style.cssText += `;left:${px(x0 - wide / 2)};top:${px(y)};width:${px(wide)};height:${px(high)};rotate:${slope(p.j, x0).toFixed(2)}deg`;
      const cloth = (cls) => { const s = drawing(`0 0 ${wide.toFixed(1)} ${high.toFixed(1)}`, { d: CLOTHS[p.kind](wide, high), class: 'cl' }, ...(p.kind === 'towel' ? [{ d: `M0 ${high - wide * 0.1}H${wide}M0 ${high - wide * 0.055}H${wide}`, class: 'st' }] : p.kind === 'sheet' ? [{ d: `M0 ${wide * 0.05}H${wide}`, class: 'st' }] : [])); s.setAttribute('class', cls); return s; }, pegs = drawing(`0 0 ${wide.toFixed(1)} 40`, ...(p.kind === 'shirt' ? [0.25, 0.75] : [0.05, 0.95]).map((q) => ({ d: `M${(wide * q - 3.5).toFixed(1)} 0h7v${(H * 0.03).toFixed(1)}h-7z`, class: 'pg' })));
      pegs.setAttribute('class', 'ws-p'); pegs.style.cssText = `height:40px;top:${px(-H * 0.012)}`; pegs.style.width = px(wide);
      if (p.kind === 'towel') p.body.style.top = px(-wide * 0.045);   // clear of its stripes
      p.e.prepend(cloth('ws-s')); p.e.append(pegs);
    });

    /* A bird goes along the line with the words: a hop for each, and over to the next cloth when its phrase begins. */
    const bz = Math.min(H * 0.062, W * 0.1), bird = deco('i', 'ws-b', drawing('0 0 62 50', ...BIRD)); bird.style.cssText = `width:${px(bz * 1.24)};height:${px(bz)}`;
    const spot = (p, k) => { const x = p.x + way * p.w * (p.length > 1 ? 0.3 * ((2 * k) / (p.length - 1) - 1) : 0); return [x, ropeY(p.j, x)]; }, put = ([x, y], up = 0) => `translate(${px(x - bz * 0.62)}, ${px(y - bz * 0.97 - up)}) scaleX(${way})`;
    box.append(bird);
    const end = parts[n - 1], home = spot(end, end.length - 1);
    bird.style.transform = put(home);
    if (!text) { parts[0].e.classList.add('off'); return; }
    const was = fx && follows('washing', view); keep('washing', view, {});
    if (!fx) return;
    const hops = []; let now = [spot(parts[0], 0)[0] - way * parts[0].w * 0.2, 0]; now[1] = ropeY(0, now[0]);
    hops.push({ at: 0, transform: put(now) });
    parts.forEach((p, i) => {
      p.forEach((t, k) => {
        const to = spot(p, k), far = Math.hypot(to[0] - now[0], to[1] - now[1]), from = Math.max(hops.at(-1).at, t.at - Math.min(90, t.at / 2)), ms = Math.max(1, Math.min(k || !i ? 240 : 420, t.next - from - 10)), up = k || !i ? bz * 0.7 : Math.min(bz * 1.6, far * 0.3);
        hops.push({ at: from, transform: put(now) }); for (let q = 1; q <= 6; q++) { const v = q / 6; hops.push({ at: from + ms * v, transform: put([now[0] + (to[0] - now[0]) * v, now[1] + (to[1] - now[1]) * v], up * 4 * v * (1 - v)) }); } now = to;
        track(t.el, [{ at: 0, color: 'var(--unlit)', easing: 'step-end' }, { at: Math.max(1, k ? p[0].at : t.at), color: k ? 'var(--u)' : 'var(--cur)', easing: 'step-end' }, ...(k ? [{ at: Math.max(2, t.at), color: 'var(--cur)', easing: 'step-end' }] : []), { at: Math.max(fx.dur, t.at + 1), color: 'var(--cur)' }], fx.start);
      });
      const at = p[0].at, side = i % 2 ? -1 : 1, from = Math.round(at / FRAME) * FRAME, ms = Math.max(1, Math.min(1250, fx.dur - from)), steps = Math.max(1, Math.round(ms / FRAME));
      // The cloth itself changes colour, in four steps: a second cloth faded in over it would be one more large layer to draw.
      p.e.querySelectorAll('.ws-s path').forEach((q) => { const [a, b, k] = q.matches('.cl') ? ['--dry', '--c', 'fill'] : ['--dry-2', '--hem', 'stroke']; track(q, [{ at: 0, [k]: `var(${a})`, easing: 'step-end' }, { at: Math.max(1, at), [k]: `var(${a})`, easing: 'steps(4)' }, { at: Math.max(2, at + 160), [k]: `var(${b})` }], fx.start); });
      // The breeze, at 24 pictures a second and all the cloths on the same ones: they are large and turned, the dearest thing here to draw.
      timeline.add(p.e, Array.from({ length: steps + 1 }, (_, q) => ({ transform: `rotate(${(2.6 * side * Math.exp((-2.5 * q) / steps) * Math.sin((4 * Math.PI * q) / steps)).toFixed(2)}deg)`, easing: 'step-end' })), { delay: from, duration: ms }, fx.start);
      if (p.ico) { turn(p.ico, 'var(--unlit)', 'var(--k0)', p.key.at, fx.start); pop(p.ico, p.key.at, p.key.next, fx, 0.8); }
    });
    track(bird, hops, fx.start);
    if (was) arrive(cur, { opacity: 0, transform: `translateX(${px(way * W * 0.16)})` }, fx, 460);   // the next wash is pulled out along the line
  }

  /* ---------- Dashboard ---------- */
  const LAMPS = ['lightbulb', 'key', 'drop', 'lock', 'fire', 'snowflake', 'bell', 'lightning'], SWEEP = 250;
  function gauge(cls, major, minor) {   // the ticks are one drawing, the hand a thing of its own that turns
    const g = deco('div', 'da-g ' + cls), R = (d) => ((d - 90) * Math.PI) / 180, line = (d, a, b) => `M${(100 + a * Math.cos(R(d))).toFixed(1)} ${(100 + a * Math.sin(R(d))).toFixed(1)}L${(100 + b * Math.cos(R(d))).toFixed(1)} ${(100 + b * Math.sin(R(d))).toFixed(1)}`, at = (i, n) => -SWEEP / 2 + (SWEEP * i) / n;
    const s = drawing('0 0 200 200', { class: 'da-lo', d: Array.from({ length: major * minor + 1 }, (_, i) => (i % minor ? line(at(i, major * minor), 88, 95) : '')).join('') }, { class: 'da-hi', d: Array.from({ length: major + 1 }, (_, i) => line(at(i, major), 80, 95)).join('') }), hand = el('i', 'da-n'), read = el('span', 'da-r s9-turns');
    g.append(s, hand, el('i', 'da-o'), read);
    return Object.assign(g, { hand, read, T: (k) => `rotate(${(-SWEEP / 2 + SWEEP * clampN(k, 0, 1)).toFixed(1)}deg)` });
  }
  function buildDashboard(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'dashboard'), g = room(1, 1), { W, H } = g, w = place(view), free = g.bottom - g.top, D = tall ? Math.min(W * 0.42, free * 0.3) : Math.min(W * 0.245, free * 0.62);
    const pace = gauge('pace', 6, 5), way = gauge('way', 4, 4), mid = el('div', 'da-m'), lamps = deco('div', 'da-l'), z = clampN(D * 0.15, 20, 50);
    if (tall) box.classList.add('tall');
    box.style.cssText = `width:${px(Math.min(W * (tall ? 0.92 : 0.94), H * 1.9))};top:${px(g.mid)};--d:${px(D)};--z:${px(z)}`;
    pace.append(label('da-u', 'words a minute')); way.append(label('da-u', 'line'));
    if (!text) cur.dataset.song = songName();
    mid.append(cur, lamps); box.append(pace, mid, way);
    const own = toks.filter((t) => t.pic), ids = new Set(own.map((t) => t.pic.id)), rest = LAMPS.filter((id) => !ids.has(id)), n = Math.max(6, own.length), from = Math.floor((n - own.length) / 2);
    Array.from({ length: n }, (_, i) => own[i - from] || null).forEach((t, i) => { const e = el('span', 'da-i'), off = icon(t ? t.pic.id : rest[i % rest.length], 's9-p'); e.append(off); if (t) { const on = icon(t.pic.id, 's9-p on'); on.style.color = `var(--k${i % 3})`; e.append(on); t.lamp = on; } lamps.append(e); });
    write(cur, toks, false); markBacking('dashboard');
    fillFit(cur, mid.clientWidth, (tall ? free - D - H * 0.06 : free * 0.8) - lamps.offsetHeight, Math.min(H * 0.105, W * (tall ? 0.088 : 0.054)) * size, 15);
    const rate = toks.map((t) => (text ? clampN(Math.round(60000 / Math.max(140, t.next - t.at)), 20, 300) : 0)), share = w.of ? [(w.n - 1) / w.of, w.n / w.of] : [0, 0];
    turns(tell(pace.read, text && view.synced ? [[0, '0'], ...toks.map((t, i) => [t.at, String(rate[i])])] : [[0, '0']]), fx);
    turns(tell(way.read, [[0, text ? `${w.n}/${w.of}` : `0/${w.of}`]]), fx);
    pace.hand.style.transform = pace.T(text && view.synced && !fx ? rate.at(-1) / 300 : 0); way.hand.style.transform = way.T(text ? share[1] : 0);
    if (!text || !fx) return;
    light(toks, fx);
    const f = [{ at: 0, transform: pace.T(0) }];
    toks.forEach((t, i) => { f.push({ at: Math.max(1, t.at), transform: pace.T(i ? rate[i - 1] / 300 : 0), easing: EASY }, { at: t.at + clamped(t, 300), transform: pace.T(rate[i] / 300) }); if (t.lamp) { show(t.lamp, t.at, fx); pop(t.lamp, t.at, t.next, fx); } });
    track(pace.hand, f, fx.start);
    track(way.hand, [{ at: 0, transform: way.T(share[0]) }, { at: fx.dur, transform: way.T(share[1]) }], fx.start);
  }

  /* ---------- Postcard ---------- */
  function buildPostcard(view) {
    const { cur, toks, text, fx, box, tall, size } = surface(view, 'postcard'), g = room(1, 1), { W, H } = g, w = place(view), free = g.bottom - g.top, wide = tall ? Math.min(W * 0.9, free * 0.74) : Math.min(W * 0.86, free * 1.56), high = tall ? Math.min(free, wide * 1.36) : Math.min(free, wide * 0.64), u = clampN(Math.min(wide, high * 1.5) * (tall ? 0.05 : 0.028), 13, 34);
    const note_ = el('div', 'pt-m'), side = el('div', 'pt-s'), stamp = deco('span', 'pt-t'), face = el('span', 'pt-i'), mark = el('div', 'pt-k'), lines = deco('div', 'pt-a');
    if (tall) box.classList.add('tall');
    box.style.cssText = `width:${px(wide)};height:${px(high)};top:${px(g.mid)};font-size:${px(u)}`;
    const pics = faces(face, icon('airplane-tilt', 's9-p'), toks);
    stamp.append(face); mark.append(hide9(drawing('0 0 200 100', 'M50 4a46 46 0 1 0 0 92 46 46 0 1 0 0-92z', 'M50 15a35 35 0 1 0 0 70 35 35 0 1 0 0-70z', 'M98 26q12-9 24 0t24 0 24 0 24 0', 'M101 42q12-9 24 0t24 0 24 0 24 0', 'M101 58q12-9 24 0t24 0 24 0 24 0', 'M98 74q12-9 24 0t24 0 24 0 24 0')), ...nowIn('pt-c'));
    lines.append(label('', songName()), label('', artist()), label('', text ? `Line ${w.n} of ${w.of}` : ''));
    side.append(stamp, mark, lines); note_.append(cur); box.append(...(tall ? [side, note_] : [note_, side]));
    if (!text) cur.dataset.song = songName();
    write(cur, toks, false); markBacking('postcard');
    const st = getComputedStyle(note_), iw = note_.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight), ih = note_.clientHeight - 2 * parseFloat(st.paddingTop);
    fillFit(cur, iw, ih, Math.min(free * 0.19, wide * (tall ? 0.15 : 0.092)) * size, 16);
    lines.querySelectorAll('b').forEach((e) => { const k = e.scrollWidth / Math.max(1, e.clientWidth); if (k > 1) e.style.fontSize = Math.max(0.6, 1 / k - 0.02).toFixed(3) + 'em'; });
    turns(pics, fx, true);
    if (!text || !fx) return;
    const was = follows('postcard', view); keep('postcard', view, {});
    light(toks, fx);
    if (was) arrive(box, { opacity: 0, transform: `translateY(${px(high * 0.05)}) rotate(0.8deg)` }, fx, 300);
  }
  const hide9 = (e) => { e.setAttribute('aria-hidden', 'true'); return e; };

  /* ---------- Pie chart ---------- */
  function wedge(a, b, r0 = 27, r1 = 48) {   // degrees from the top, clockwise; a ring cut into pieces with straight gaps
    const P = (r, d) => { const q = ((d - 90) * Math.PI) / 180; return `${(50 + r * Math.cos(q)).toFixed(2)} ${(50 + r * Math.sin(q)).toFixed(2)}`; }, big = b - a > 180 ? 1 : 0, g1 = 0.7, g0 = (g1 * r1) / r0;
    if (b - a > 359) return `M50 ${50 - r1}A${r1} ${r1} 0 1 1 49.990 ${50 - r1}ZM50 ${50 - r0}A${r0} ${r0} 0 1 0 50.010 ${50 - r0}Z`;
    return `M${P(r1, a + g1)}A${r1} ${r1} 0 ${big} 1 ${P(r1, b - g1)}L${P(r0, b - g0)}A${r0} ${r0} 0 ${big} 0 ${P(r0, a + g0)}Z`;
  }
  function buildPie(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'piechart'), g = room(tall ? 0.9 : 0.9, 0.94), w = place(view), D = tall ? Math.min(g.bw * 0.74, g.bh * 0.42) : Math.min(g.bh * 0.86, g.bw * 0.38), rows = split(toks, { target: tall ? 13 : 15, max: tall ? 22 : 24, most: 4, runs: short ? 3 : 5 });
    const pie = deco('div', 'pi-p'), hub = el('span', 'pi-h'), pics = faces(hub, note(), toks), total = Math.max(1, rows.at(-1).at(-1).next - rows[0][0].at);
    if (tall) box.classList.add('tall');
    box.style.cssText = `top:${px(g.mid)};--d:${px(D)}`;
    if (!text) cur.dataset.song = songName();
    box.append(pie, cur);
    const part = rows.map((p, i) => Math.max(0.05, ((rows[i + 1]?.[0].at ?? p.at(-1).next) - p[0].at) / total || 1 / rows.length)), sum = part.reduce((a, b) => a + b, 0);
    let a = 0, pc = 0;
    rows.forEach((p, i) => {
      const b = i === rows.length - 1 ? 360 : a + (part[i] / sum) * 360, cut = i === rows.length - 1 ? 100 - pc : Math.round((part[i] / sum) * 100), slice = el('i', 'pi-s'), on = el('i', 'pi-on'), d = wedge(a, b), m = (((a + b) / 2 - 90) * Math.PI) / 180;
      pc += cut; slice.style.setProperty('--k', `var(--p${i % 5})`);
      if (text) { on.append(drawing('0 0 100 100', d)); slice.append(drawing('0 0 100 100', d), on); pie.append(slice); } else if (!i) { slice.append(drawing('0 0 100 100', wedge(0, 360))); pie.append(slice); }
      p.slice = slice; p.lit = on; p.out = rows.length > 1 ? `translate(${px(D * 0.026 * Math.cos(m))}, ${px(D * 0.026 * Math.sin(m))})` : 'none'; a = b;
      const r = el('span', 'pi-r'), key = deco('i', 'pi-k'), words = el('span', 'pi-t'), dot = el('i'); key.append(dot); key.style.setProperty('--k', `var(--p${i % 5})`); p.dot = dot;
      if (i) cur.append(' ');
      write(words, p, false); r.append(key, words, label('pi-n', text ? cut + '%' : '')); cur.append(r); p.words = words;
    });
    pie.append(hub); markBacking('piechart'); whole(cur, toks);
    const wide = tall ? g.bw : Math.min(g.bw - D * 1.16, g.H * 1.1), free = tall ? g.bh - D * 1.1 : g.bh;
    cur.style.maxWidth = px(wide);
    const most = Math.min(g.H * 0.096, g.W * (tall ? 0.088 : 0.056)) * size, fit = () => largest((z) => { cur.style.fontSize = px(z); }, () => cur.offsetHeight <= free && inside(cur) && rows.every((p) => within(p.words, p)), most, 14);
    cur.classList.add('one'); if (fit() < most * 0.64) { cur.classList.remove('one'); fit(); }   // a phrase on one row each, unless that makes them small
    turns(pics, fx, true);
    if (!text) return;
    if (!fx) { rows.at(-1).slice.style.transform = rows.at(-1).out; return; }
    light(toks, fx);
    rows.forEach((p, i) => {
      const at = p[0].at, next = rows[i + 1]?.[0].at;
      show(p.lit, at, fx); show(p.dot, at, fx);
      const f = [{ at, transform: 'none', easing: EASY }, { at: at + Math.min(220, (next ?? fx.dur) - at - 1), transform: p.out }];
      if (next) f.push({ at: next, transform: p.out, easing: EASY }, { at: Math.min(fx.dur, next + 220), transform: 'none' });
      if (rows.length > 1) track(p.slice, f, fx.start);
    });
  }

  /* ---------- News ---------- */
  function buildNews(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'news'), g = room(1, 1), { W, H } = g, w = place(view), pad = Math.max(16, W * (tall ? 0.05 : 0.055)), t = clampN(Math.min(H * 0.052, W * 0.06), 26, 56), foot = Math.max(12, H * (tall ? 0.07 : 0.05));
    const tag = deco('div', 'ne-g', label('ne-l', 'Live'), label('ne-s', [songName(), artist()].filter(Boolean).join(', '))), band = el('div', 'ne-b'), tick = el('div', 'ne-k'), run = el('div', 'ne-r'), pic = deco('div', 'ne-p'), shot = el('span', 'ne-i');
    const pics = faces(shot, note(), toks);
    box.style.cssText = `--pad:${px(pad)};--t:${px(t)};bottom:${px(foot)}`;
    if (!text) cur.dataset.song = songName();
    band.append(cur); tick.append(...nowIn('ne-c'), run);
    w.after.slice(0, 4).forEach((l) => run.append(lineOf(l.text), deco('i', 'ne-d')));
    if (!w.after.length) run.append(label('', 'Last line'));
    write(cur, toks, false); pic.append(shot); box.append(pic, tag, band, tick); markBacking('news');
    const A = H - g.top - foot, rest = tag.offsetHeight + tick.offsetHeight, st = getComputedStyle(band), vp = 2 * parseFloat(st.paddingTop);
    fillFit(cur, W - pad * 2, Math.min(A * (short ? 0.62 : tall ? 0.42 : 0.4), A - rest - vp), Math.min(H * 0.118, W * (tall ? 0.094 : 0.066)) * size, 15);
    const z = A - rest - band.offsetHeight - H * 0.045;
    if (z < 70) pic.remove(); else { const h = Math.min(z, H * (tall ? 0.34 : 0.4)), wd = Math.min(W - pad * 2, h * 1.42); pic.style.cssText = `height:${px(h)};width:${px(wd)};bottom:calc(100% + ${px(Math.min((z - h) / 2 + H * 0.03, H * 0.09))})`; }
    turns(pics, fx, true);
    if (!text) return;
    const was = fx && follows('news', view); keep('news', view, {});
    if (!fx) return;
    light(toks, fx);
    if (!was) return;
    const way = rtl ? -1 : 1, o = { duration: Math.min(420, fx.dur), easing: EASY };   // the ticker moves on by one
    timeline.add(run, [{ transform: `translateX(${px(way * Math.min(W * 0.5, (run.firstElementChild?.offsetWidth || 0) + t))})` }, { transform: 'none' }], o, fx.start);
    arrive(cur, { opacity: 0, transform: `translateY(${px(t * 0.5)})` }, fx, 240);
  }

  Object.assign(LAYOUTS, { calendar: buildCalendar, cinema: buildCinema, browser: buildBrowser, captcha: buildCheck, wallet: buildWallet, washing: buildWashing, dashboard: buildDashboard, postcard: buildPostcard, piechart: buildPie, news: buildNews });
  window.spKit.eleventh = { initial, cutTo, during, arrive, slugOf, wedge, gauge, NAV, LOCK, SQUARES };

  /* ---------- Pictures in the Style panel ---------- */
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .tile-art`).forEach((a) => { if (!a.querySelector(':scope > i, svg')) fn(a, a.querySelector('.c')); });
  const pic = (id) => icon(id, 't9-i'), hold = (cls, ...kids) => { const e = el('i', cls); e.append(...kids); return e; }, last = (c) => c?.lastElementChild?.textContent || '';
  const line9 = (d, cls) => { const s = drawing('0 0 24 24', d); if (cls) s.setAttribute('class', cls); return s; };
  art('cinema', (a) => a.prepend(hold('')));
  art('browser', (a) => a.prepend(hold('', hold(''), hold(''))));
  art('captcha', (a) => a.append(hold('', ...['key', 'cloud', 'flower', 'cloud', 'door', 'cloud', 'snowflake', 'key', 'flower'].map((id) => hold(id === 'cloud' ? 'on' : '', WORD_ICONS[id] ? pic(id) : hold(''))))));
  art('washing', (a) => a.prepend(hold('', drawing('0 0 62 50', ...BIRD))));
  art('dashboard', (a) => { const s = drawing('0 0 120 64', 'M8 58A52 52 0 0 1 15 32M22 23A52 52 0 0 1 40 10M50 7A52 52 0 0 1 70 7M80 10A52 52 0 0 1 98 23M105 32A52 52 0 0 1 112 58', 'M60 56L86 24'); s.append(svgEl('circle', { cx: 60, cy: 56, r: 6 })); a.prepend(hold('', s)); });
  art('postcard', (a) => a.append(hold('', pic('cloud'))));
  Object.assign(window.spKit.eleventh, { art, pic, hold, last });
})();

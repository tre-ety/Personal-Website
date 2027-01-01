/* Lyrical: ten more Special styles with a layout of their own (1 Jan 2027, Miguel: "imaginate and idealise more special styles to
   make it into 75 styles. following similar designs and imaginations as the other styles"). The rest of the twenty-eight are in
   special12.js and special13.js. What they keep: a dark, quiet ground, medium letters that are never bent, small pictures, words
   that light up as they are sung. What is new is where things stand:

   - Calendar: the line's phrases are the day's events, and the red line of the hour comes down through them. It says the time.
   - Post: the line is a post with its picture attached, in a thread between the last line and the next.
   - Browser: the lines are tabs; the one being sung is the page that is open, and it loads as it is sung.
   - Picture check: "select all squares that match": the line's words are found among the squares as they are sung.
   - Wallet: every line is a card; the one being sung is at the front.
   - Word bank: the line's words lie mixed up at the foot, and fly to their places.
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

  /* ---------- Post ---------- */
  const ACTS = {
    reply: ['M20.500 11.500a8 8 0 0 1-11.700 7.100L4 20l1.400-4.600A8 8 0 1 1 20.500 11.500z'],
    again: ['M4.500 10.500v-1a3 3 0 0 1 3-3h10', 'M14.800 3.600l2.900 2.900-2.900 2.900', 'M19.500 13.500v1a3 3 0 0 1-3 3h-10', 'M9.200 20.400l-2.900-2.900 2.900-2.900'],
    like: ['M12 20S4 15.200 4 9.400A4.400 4.400 0 0 1 12 6.900a4.400 4.400 0 0 1 8 2.500C20 15.200 12 20 12 20z'],
  };
  function buildPost(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'post'), g = room(tall ? 0.92 : 0.72, 1), { W, H } = g, w = place(view), wide = Math.min(g.bw, H * 1.2);
    const cap = Math.min(H * (short ? 0.11 : 0.082), W * (tall ? 0.088 : 0.05)) * size, s = clampN(Math.min(cap * 0.46, H * 0.036), 13, 28);
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)};font-size:${px(s)}`;
    const face = (cls, t) => { const e = deco('span', 'po-a ' + cls); e.append(...(t ? [t] : [label('', initial())])); return e; };
    const other = (l, cls) => { const r = el('div', 'po-o ' + cls), t = l.text.split(/\s+/).map((x) => pictureFor(x, true)).find(Boolean); r.append(face('', t && icon(t.id, 'po-p')), lineOf(l.text)); return r; };
    const row = el('div', 'po-r'), main = el('div', 'po-m'), likes = el('span', 's9-turns'), heart = deco('span', 'po-k like');
    const all = view.lines.filter((l) => l.text && l.text === text).length, act = (k, n) => { const e = deco('span', 'po-k ' + k); e.append(drawing('0 0 24 24', ...ACTS[k]), n); return e; };
    const on = drawing('0 0 24 24', ...ACTS.like), off = drawing('0 0 24 24', ...ACTS.like); on.setAttribute('class', 'on'); off.setAttribute('class', 'off');
    const two = el('i', 'po-y'), lit = el('i', 'po-on'); lit.append(on); two.append(off, lit); heart.append(two, likes);
    const media = el('div', 'po-v'), pics = toks.some((t) => t.pic) || !text ? faces(media, text ? el('i') : note(), toks) : null;
    if (text && pics) { pics[1].at = 0; pics.shift().e.remove(); }   // the first picture is there from the start: a post comes with it
    media.setAttribute('aria-hidden', 'true');
    main.append(deco('div', 'po-h', label('po-n', artist() || songName()), label('po-t', text && view.synced ? mins(w.start) : '')), cur);
    if (pics && !(short && text)) main.append(media);
    main.append(deco('div', 'po-f', act('reply', label('', w.after.length)), act('again', label('', Math.max(0, all - 1))), heart));
    row.append(face('me'), main);
    if (text && w.before[0] && !short) box.append(other(w.before[0], 'up'));
    box.append(row);
    if (w.after[0] && !short) box.append(other(w.after[0], 'down'));
    if (!text) cur.dataset.song = songName();
    write(cur, toks, false); markBacking('post');
    const most = g.bottom - g.top;
    media.style.height = px(0);
    const spare = most - (box.offsetHeight - cur.offsetHeight), wish = pics && media.isConnected ? clampN(H * (tall ? 0.24 : 0.26), 60, main.clientWidth * 0.5) : 0;
    fillFit(cur, main.clientWidth, Math.max(50, spare - wish * 0.6 - s), cap, 15);
    const high = Math.min(wish, spare - cur.offsetHeight - s * 0.7);
    if (high > 44) media.style.height = px(high); else media.remove();
    if (pics) turns(pics, fx, true);
    turns(tell(likes, text ? [[0, '0'], ...toks.map((t, i) => [t.at, String(i + 1)])] : [[0, '0']]), fx);
    if (!text) { lit.style.opacity = 0; return; }
    const was = fx && follows('post', view); keep('post', view, {});
    if (!fx) return;
    light(toks, fx);
    const first = toks.find((t) => t.pic); if (first && media.isConnected) turn(media, 'var(--unlit)', 'var(--k0)', first.at, fx.start);
    const last = toks[toks.length - 1]; show(lit, last.at, fx); pop(lit, last.at, fx.dur, fx, 0.5);
    if (was) { const up = box.querySelector('.up'); arrive(box, { opacity: 0.4, transform: `translateY(${px((up?.offsetHeight || s * 3) * 0.9)})` }, fx); }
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

  /* ---------- Word bank ---------- */
  function buildWordBank(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'wordbank'), g = room(tall ? 0.9 : 0.8, 0.96), wide = Math.min(g.bw, g.H * 1.5), bank = deco('div', 'wk-b'), seed = seedOf(text);
    box.style.cssText = `width:${px(wide)};top:${px(g.mid)}`;
    if (!text) cur.dataset.song = songName();
    toks.forEach((t, i) => { if (i && !t.glue) cur.append(' '); t.el = el('span', 's9-w wk-s', t.text); t.set = deco('i', 'wk-on'); if (text) t.el.append(t.set); cur.append(t.el); });
    box.append(cur, bank); markBacking('wordbank');
    const list = text ? toks.map((t, i) => [t, hash(seed, i + 3)]).sort((a, b) => a[1] - b[1]).map(([t]) => t) : [];
    list.forEach((t) => { const hole = el('i', 'wk-h'), c = el('i', 'wk-c'); if (t.pic) c.append(icon(t.pic.id, 'wk-i')); c.append(label('', t.text)); hole.append(c); bank.append(hole); t.chip = c; });
    const cap = Math.min(g.H * 0.105, g.W * (tall ? 0.1 : 0.062)) * size;
    whole(cur, toks, 14);
    largest((z) => { box.style.fontSize = px(z); }, () => box.offsetHeight <= g.bh && inside(cur) && inside(bank) && toks.every((t) => t.el.offsetWidth <= wide + 1), cap, short ? 13 : 15);
    if (!text) { bank.remove(); return; }
    list.forEach((t) => { t.chip.style.opacity = 0; });
    if (!fx) return;
    const S = box.getBoundingClientRect(), at = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    light(toks.map((t) => ({ ...t, ico: null })), fx);
    toks.forEach((t) => {
      const a = at(t.chip), b = at(t.el), x = b[0] - a[0], y = b[1] - a[1], ms = clamped(t, 300), from = Math.max(0, t.at - Math.min(120, t.at)), land = Math.min(fx.dur - 1, from + ms);
      track(t.chip, [{ at: from, opacity: 1, transform: 'none', easing: 'cubic-bezier(0.3, 0.6, 0.25, 1)' }, { at: land, opacity: 1, transform: `translate(${px(x)}, ${px(y)})`, easing: 'step-end' }, { at: land + 1, opacity: 0, transform: `translate(${px(x)}, ${px(y)})` }], fx.start);
      show(t.set, land, fx);
    });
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

  Object.assign(LAYOUTS, { calendar: buildCalendar, post: buildPost, browser: buildBrowser, captcha: buildCheck, wallet: buildWallet, wordbank: buildWordBank, dashboard: buildDashboard, postcard: buildPostcard, piechart: buildPie, news: buildNews });
  window.spKit.eleventh = { initial, cutTo, during, arrive, slugOf, wedge, gauge, ACTS, NAV, LOCK, SQUARES };

  /* ---------- Pictures in the Style panel ---------- */
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .tile-art`).forEach((a) => { if (!a.querySelector(':scope > i, svg')) fn(a, a.querySelector('.c')); });
  const pic = (id) => icon(id, 't9-i'), hold = (cls, ...kids) => { const e = el('i', cls); e.append(...kids); return e; }, last = (c) => c?.lastElementChild?.textContent || '';
  const line9 = (d, cls) => { const s = drawing('0 0 24 24', d); if (cls) s.setAttribute('class', cls); return s; };
  art('post', (a) => { a.prepend(hold('', pic('cloud'))); a.append(hold('', line9('M4 5h16v11H11l-4 4v-4H4z'), line9('M12 20S4 15 4 9.500A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 8 2C20 15 12 20 12 20z', 'on'), line9('M12 15V4m-4 4 4-4 4 4M5 13v6h14v-6'))); });
  art('browser', (a) => a.prepend(hold('', hold(''), hold(''))));
  art('captcha', (a) => a.append(hold('', ...['key', 'cloud', 'flower', 'cloud', 'door', 'cloud', 'snowflake', 'key', 'flower'].map((id) => hold(id === 'cloud' ? 'on' : '', WORD_ICONS[id] ? pic(id) : hold(''))))));
  art('wordbank', (a, c) => { const h = hold(''); h.dataset.t = last(c); a.append(h); });
  art('dashboard', (a) => { const s = drawing('0 0 120 64', 'M8 58A52 52 0 0 1 15 32M22 23A52 52 0 0 1 40 10M50 7A52 52 0 0 1 70 7M80 10A52 52 0 0 1 98 23M105 32A52 52 0 0 1 112 58', 'M60 56L86 24'); s.append(svgEl('circle', { cx: 60, cy: 56, r: 6 })); a.prepend(hold('', s)); });
  art('postcard', (a) => a.append(hold('', pic('cloud'))));
  Object.assign(window.spKit.eleventh, { art, pic, hold, last });
})();

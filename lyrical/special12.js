/* Lyrical: nine more of the twenty-eight Special styles of 1 Jan 2027 (the first ten are in special11.js, where the rules are):

   - Magazine: the line is this month's cover: its picture large, the song's name as the masthead, the lines to come down the side.
   - Clapperboard: scene, take and the line on the slate; the sticks come down as it starts.
   - Book stack: a book for every phrase, pulled out of the pile as it is sung.
   - Night train: a window for every word, lit as it is sung, with the line's pictures looking out.
   - Metronome: the arm swings over on every word.
   - Record: a record that turns beside the line, its picture on the label, and the arm as far in as the song is.
   - Inventory: the pictures the song has sung so far, kept in the slots at the foot.
   - Dialogue: a role-playing game's box: who is speaking, and what they say, while the picture stands in the scene above.
   - Stairs: a step down for every phrase.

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

  /* ---------- Metronome ---------- */
  function buildMetronome(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'metronome'), g = room(tall ? 0.9 : 0.88, 0.94), { W, H } = g, w = place(view), D = tall ? Math.min(g.bw * 0.72, g.bh * 0.44) : Math.min(g.bh * 0.86, g.bw * 0.4);
    const body = deco('div', 'me-b'), arm = el('i', 'me-a'), bob = el('span', 'me-o'), pics = faces(bob, note(), toks), read = el('span', 'me-r s9-turns');
    if (tall) box.classList.add('tall');
    box.style.cssText = `top:${px(g.mid)};--d:${px(D)};width:${px(g.bw)}`;
    body.append(drawing('0 0 100 100', { class: 'me-case', d: 'M37 8h26a4 4 0 0 1 3.900 3l16.600 78a5 5 0 0 1-4.900 6H21.400a5 5 0 0 1-4.900-6L33.100 11A4 4 0 0 1 37 8z' }, { class: 'me-face', d: 'M41 18h18l11 52H30z' }, { class: 'me-ticks', d: Array.from({ length: 9 }, (_, i) => `M${i % 2 ? 46 : 43} ${24 + i * 5.2}h${i % 2 ? 8 : 14}`).join('') }), el('i', 'me-p'));
    arm.append(el('i', 'me-s'), bob); body.append(arm, read);
    if (!text) cur.dataset.song = songName();
    box.append(body, cur); write(cur, toks, false); markBacking('metronome');
    fillFit(cur, tall ? g.bw : g.bw - D * 1.1, tall ? g.bh - D * 1.14 : g.bh * 0.8, Math.min(H * 0.108, W * (tall ? 0.09 : 0.06)) * size, 15);
    const gap = (i) => Math.max(140, toks[i].next - toks[i].at), rate = text && view.synced ? toks.map((_, i) => String(clampN(Math.round(60000 / gap(i)), 20, 300))) : [];
    turns(tell(read, rate.length ? [[0, rate[0]], ...toks.slice(1).map((t, i) => [t.at, rate[i + 1]])] : [[0, '']]), fx);
    turns(pics, fx, false);
    const R = (d) => `rotate(${d}deg)`, lean = 24;
    arm.style.transform = R(text ? (toks.length % 2 ? lean : -lean) : 0);
    if (!text || !fx) return;
    light(toks, fx);
    const f = [{ at: 0, transform: R(-lean), easing: 'ease-in-out' }];
    toks.forEach((t, i) => { const to = i % 2 ? -lean : lean, from = i ? toks[i - 1].at : 0; if (t.at - from > 700) f.push({ at: t.at - 520, transform: R(-to), easing: 'ease-in-out' }); f.push({ at: Math.max(1, t.at), transform: R(to), easing: 'ease-in-out' }); });   // it reaches the side as the word is sung, and waits there through a pause
    track(arm, f, fx.start);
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
  function buildStairs(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'stairs'), g = room(1, 1), { W, H } = g, w = place(view), steps = split(toks, { target: tall ? 11 : 13, max: tall ? 18 : 22, most: 4, runs: tall ? 5 : short ? 3 : 4 }), n = steps.length;
    box.append(cur);
    steps.forEach((p, i) => {
      const r = el('span', 'sr-s'), words = el('span', 'sr-t'), tread = deco('i', 'sr-e'), on = el('i'), pics = p.filter((t) => t.pic);
      tread.append(on); write(words, p, false); r.append(words); if (!text) words.dataset.song = songName();
      if (pics.length) { p.art = icon(pics[0].pic.id, 'sr-i'); p.key = pics[0]; r.append(p.art); }
      if (i) cur.append(' ');
      r.append(tread); cur.append(r); Object.assign(p, { r, words, on });
    });
    markBacking('stairs');
    const side = W * (tall ? 0.05 : 0.055), D = W - side, A = g.bottom - g.top, top = g.top + (short ? 0 : A * 0.04), step = (A - (short ? 0 : A * 0.08)) / n, ahead = tall ? Math.min(W * 0.1, (W * 0.34) / Math.max(1, n - 1)) : n > 1 ? (D - side) * (n === 2 ? 0.36 : n === 3 ? 0.27 : 0.215) : 0;
    const row = Math.min(step, H * (tall ? 0.15 : 0.215)), y0 = Math.max(top - row * 0.3, top + (A * (short ? 1 : 0.92) - row * n) / 2 - row * 0.34), cap = Math.min(row * 0.58, H * 0.108, W * (tall ? 0.092 : 0.056)) * size;
    cur.style.setProperty('--row', px(row));
    steps.forEach((p, i) => { p.x = side + ahead * i; p.r.style.cssText = `top:${px(y0 + row * i)};height:${px(row)};${rtl ? 'right' : 'left'}:${px(p.x)};width:${px(W - p.x)}`; });
    const wide = (p) => p.words.offsetWidth + (p.art ? p.art.offsetWidth * 1.3 : 0);
    largest((z) => { cur.style.fontSize = px(z); }, () => steps.every((p) => p.x + wide(p) <= W - side * 0.5) && steps[0].words.offsetHeight <= row * 0.98, cap, 13);
    if (!text) { steps[0].on.style.opacity = 0; return; }
    const X = (k) => `translateX(${((rtl ? 1 : -1) * 100 * (1 - k)).toFixed(1)}%)`;
    if (!fx) return;
    light(toks, fx);
    steps.forEach((p, i) => {
      const at = p[0].at, end = steps[i + 1]?.[0].at ?? Math.min(fx.dur, p.at(-1).next);
      track(p.on, [{ at, transform: X(0), easing: 'cubic-bezier(0.3, 0.4, 0.5, 1)' }, { at: Math.max(at + 1, Math.min(end, at + 620)), transform: X(1) }], fx.start);
      if (p.art) { const k = p.key, ms = clamped(k, 300); turn(p.art, 'var(--unlit)', 'var(--k0)', k.at, fx.start); timeline.add(p.art, [{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-26%)', offset: 0.45, easing: 'ease-in' }, { transform: 'none' }], { delay: k.at, duration: ms }, fx.start); }
    });
  }

  Object.assign(LAYOUTS, { magazine: buildMagazine, clapper: buildClapper, bookstack: buildBookStack, nighttrain: buildNightTrain, metronome: buildMetronome, record: buildRecord, inventory: buildInventory, dialogue: buildDialogue, stairs: buildStairs });

  /* ---------- Pictures in the Style panel ---------- */
  const { art, pic, hold, last } = window.spKit.eleventh;
  art('magazine', (a) => a.append(hold('', pic('cloud'))));
  art('metronome', (a) => { const s = drawing('0 0 62 76', { d: 'M18 3h26l15 70H3z', class: 'a' }, { d: 'M21 14h20l7 42H14z', class: 'b' }, { d: 'M31 58L19 6', class: 'l' }); s.append(svgEl('rect', { x: 15, y: 14, width: 16, height: 16, rx: 4, transform: 'rotate(-13 23 22)' }), svgEl('circle', { cx: 31, cy: 58, r: 4 })); a.prepend(hold('', s)); });
  art('inventory', (a) => a.append(hold('', ...['key', 'flower', 'cloud', '', ''].map((id) => hold(id === 'cloud' ? 'on' : '', ...(WORD_ICONS[id] ? [pic(id)] : []))))));
  art('dialogue', (a) => a.prepend(hold('', pic('cloud'))));
})();

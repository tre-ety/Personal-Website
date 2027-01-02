/* Lyrical: four more Special styles (2 Jan 2027, Miguel: "remove and replace washing line, garden, and stairs", "remove and
   replace lighthouse as well"). Those were drawn scenes; these are things everybody has had in front of them.

   - Redacted: a declassified file. The black bars slide off the words as they are sung.
   - Departures: the board in a terminal, a row a phrase: on time, boarding, departed.
   - Video call: each phrase has a tile of its own, and the one being sung is lit.
   - Thermostat: a round dial on the wall. Its ticks light up with the words and the ring turns warm.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line is
   shown, still.

   Uses window.spKit (special.js to special11.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special16.css; lyric cards at the end. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, room, turn, split, icon } = window.spKit;
  const { seedOf, follows, keep, hide } = window.spKit.fifth;
  const { px, EASY, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns, tell, faces, largest, within, whole, lineOf, PHONE } = window.spKit.ninth;
  const { arrive } = window.spKit.eleventh;
  const { film } = window.spKit.seventh;

  /* ---------- Redacted ---------- */
  function buildRedacted(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'redacted'), g = room(1, 1), { W, H } = g, w = place(view), pw = tall ? W * 0.93 : Math.min(W * 0.78, H * 1.4), pad = pw * (tall ? 0.07 : 0.075), z = clampN(H * 0.022, 12, 22);
    const top = short ? g.top - 4 : g.top + H * 0.012, file = String(1000 + (seedOf(songName()) % 9000)), d = new Date(), pics = toks.filter((t) => t.pic);
    const stamp = deco('div', 'rf-s', label('rf-d', 'Declassified')), when = el('span', 'rf-w'); when.append(label('', d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })), ...nowIn('rf-n')); stamp.append(when);
    const head = deco('div', 'rf-h', label('rf-f', `File ${file}`), label('rf-t', songName())), bars = (t) => { const r = deco('i', 'rf-r'); for (const word of t.split(/\s+/).filter(Boolean).slice(0, 14)) { const b = el('i'); b.style.width = (clampN([...word].length, 1, 14) * 0.56).toFixed(2) + 'em'; r.append(b); } return r; };
    box.style.cssText = `left:${px((W - pw) / 2)};top:${px(top)};width:${px(pw)};height:${px(H - top + 2)};padding:${px(short ? z * 0.8 : z * 1.5)} ${px(pad)} 0;--z:${px(z)}`;
    const body = el('div', 'rf-b'), prev = short || !text ? null : w.before[0], rest = el('div', 'rf-x'); hide(rest);
    box.append(head, stamp); if (prev) { const p = el('div', 'rf-p'); p.append(label('rf-k', w.n - 1 + '.'), lineOf(prev.text)); box.append(p); }
    body.append(cur); box.append(body);
    toks.forEach((t, i) => {
      t.el = el('span', 's9-w rf-g', t.text); if (t.pic) { t.mark = deco('i', 'rf-m'); t.el.prepend(t.mark); }
      if (text) { t.bar = deco('i', 'rf-o'); t.el.append(t.bar); } if (i && !t.glue) cur.append(' '); cur.append(t.el);
    });
    if (!text) cur.dataset.song = songName();
    let photo = null;
    if (pics.length && !short) { photo = deco('i', 'rf-e', el('i', 'rf-c')); const shot = el('i', 'rf-v'); photo.list = pics.map((t) => ({ e: icon(t.pic.id, 's9-p'), at: t.at })); shot.append(...photo.list.map((q) => q.e)); photo.bar = el('i', 'rf-o'); shot.append(photo.bar); photo.append(shot); }
    markBacking('redacted');
    const ew = tall ? pw * 0.32 : Math.min(pw * 0.2, H * 0.26), y0 = body.offsetTop, under = short ? 0 : z * 4.6, free = g.bottom - top - y0 - under, side = photo && !tall ? ew + pad * 0.7 : 0, eh = photo && tall ? ew * 1.24 + z : 0;
    cur.style.width = px(pw - pad * 2 - side);
    fillFit(cur, pw - pad * 2 - side, Math.max(60, free - eh), Math.min(H * (short ? 0.17 : 0.12), W * (tall ? 0.105 : 0.068)) * size, 15);
    if (photo) { photo.style.cssText = `width:${px(ew)};height:${px(ew * 1.16)};${tall ? `top:${px(y0 + cur.offsetHeight + z * 1.3)}` : `top:${px(y0 - z * 0.4)}`}`; box.append(photo); }
    if (!short) { for (const l of w.after.slice(0, 4)) rest.append(bars(l.text)); rest.style.top = px(y0 + cur.offsetHeight + z * 2 + eh); box.append(rest); }
    if (!text) return;
    toks.forEach((t) => { t.bar.style.transform = 'scaleX(0)'; });
    if (photo) { photo.bar.style.transform = 'scaleX(0)'; turns(photo.list, fx); }
    const was = fx && follows('redacted', view); keep('redacted', view, {});
    if (!fx) return;
    /* A bar slides off to where the line goes on, a little before its word, as one reads. */
    const off = (e, t, ms) => { const from = Math.max(0, t - 60), to = Math.min(fx.dur, from + ms); track(e, [{ at: 0, transform: 'scaleX(1)' }, { at: from, transform: 'scaleX(1)', easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }, { at: Math.max(from + 1, to), transform: 'scaleX(0)' }], fx.start); };
    toks.forEach((t) => { off(t.bar, t.at, clampN(t.next - t.at, 140, 360)); if (t.mark) show(t.mark, t.at + 120, fx, 260); });
    if (photo) off(photo.bar, pics[0].at, 420);
    if (was) arrive(body, { opacity: 1, transform: `translateY(${px(z * 1.6)})` }, fx, 300);
  }

  /* ---------- Departures ---------- */
  function buildDepartures(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'departures'), g = room(tall ? 0.94 : 0.9, 1), { W, H } = g, w = place(view), seed = seedOf(text), z = clampN(Math.min(H * 0.03, W * 0.045), 13, 30);
    const rows = split(toks, { target: tall ? 13 : 18, max: tall ? 20 : 27, most: 6, runs: tall ? 4 : short ? 2 : 4 }), high = short ? 0 : H * (tall ? 0.085 : 0.11);
    box.style.cssText = `width:${px(g.bw)};top:${px(short ? g.top : g.top)};height:${px(g.bottom - g.top)};--z:${px(z)}`;
    const head = deco('div', 'dp-h', icon('airplane-tilt', 'dp-a'), label('dp-t', 'Departures'), label('dp-s', songName()), ...(short ? [] : nowIn('dp-n')));
    const names = deco('div', 'dp-k', label('', 'Time'), label('dp-to', 'To'), label('', 'Gate'), label('', 'Status')), gate = (i) => 'ABCDE'[(seed + i * 2) % 5] + (1 + ((seed + i * 7) % 28));
    box.append(head); if (!tall && !short) box.append(names); box.append(cur);
    rows.forEach((p, i) => {
      const r = el('span', 'dp-r'), to = el('span', 'dp-to'), on = deco('i', 'dp-on'), stat = deco('span', 'dp-u s9-turns'), a = p[0].at, b = Math.max(a + 1, p[p.length - 1].next), pics = p.filter((t) => t.pic), logo = deco('i', 'dp-l');
      write(to, p, false); if (!text) to.dataset.song = songName();
      p.face = pics.length ? faces(logo, el('i', 'dp-b'), p) : []; if (!pics.length) logo.append(el('i', 'dp-b'));
      p.stat = tell(stat, text ? [...(a > 0 && fx ? [[0, 'On time']] : []), [Math.max(0, a), 'Boarding'], ...(b < (fx?.dur ?? 1e9) - 40 || !fx ? [[b, 'Departed']] : [[Math.max(a + 2, (fx?.dur ?? 0) - 2), 'Departed']])] : [[0, 'Delayed']]);
      p.stat.forEach((q, j) => q.e.classList.add(j === p.stat.length - 1 && text ? 'gone' : p.stat.length - j === 2 ? 'go' : 'wait'));
      r.append(on, label('dp-m', text && view.synced ? mins(w.start + a) : '--:--'), logo, to, label('dp-g', gate(i)), stat); if (i) cur.append(' '); cur.append(r); Object.assign(p, { r, to, on, a, b });
    });
    const next = short ? [] : w.after.slice(0, tall ? 4 : 2).map((l, i) => { const r = el('div', 'dp-r dp-x'); const to = el('span', 'dp-to'); to.append(lineOf(l.text, i ? 'far' : '')); r.append(label('dp-m', view.synced ? mins(l.t) : ''), deco('i', 'dp-l', el('i', 'dp-b')), to, label('dp-g', gate(i + 5)), label('dp-u', 'On time')); return r; });
    box.append(...next); if (tall) box.classList.add('tall'); if (short) box.classList.add('short');
    markBacking('departures'); whole(cur, toks);
    const free = g.bottom - g.top - cur.offsetTop - next.reduce((s, e) => s + e.offsetHeight, 0), cap = Math.min(H * (short ? 0.15 : 0.1), W * (tall ? 0.105 : 0.056)) * size;
    const f = largest((q) => { cur.style.fontSize = px(q); }, () => cur.offsetHeight <= free && rows.every((p) => within(p.to, p)), cap, 14);
    cur.style.height = px(Math.min(free, Math.max(cur.offsetHeight, rows.length * f * (tall ? 3.3 : 2.8))));
    rows.forEach((p) => { if (p.face.length) turns(p.face, fx, true); turns(p.stat, fx); });
    if (!text) { rows[0].on.style.opacity = 0; return; }
    const was = fx && follows('departures', view); keep('departures', view, {});
    if (!fx) { rows.forEach((p) => { p.on.style.opacity = 0; }); return; }
    light(toks, fx);
    rows.forEach((p) => { const a = Math.max(0, p.a), b = Math.min(p.b, fx.dur - 1); track(p.on, [...(a > 0 ? [{ at: 0, opacity: 0 }, { at: a, opacity: 0 }] : []), { at: a + (a > 0 ? 160 : 0), opacity: 1 }, { at: Math.max(a + 170, b), opacity: 1 }, { at: Math.max(a + 180, Math.min(fx.dur, b + 220)), opacity: 0 }], fx.start); });
    if (was) arrive(cur, { opacity: 0.2, transform: `translateY(${px(z * 1.6)})` }, fx, 320);
  }

  /* ---------- Video call ---------- */
  const CALL = { mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4', cam: 'M3 7.500A1.500 1.500 0 0 1 4.500 6h9A1.500 1.500 0 0 1 15 7.500v9a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 3 16.500zM15 11l6-3.500v9L15 13z', up: 'M12 16V6M8 10l4-4 4 4M4 20h16', chat: 'M4 5h16v11H10l-4.500 4v-4H4z' };
  function buildVideoCall(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'videocall'), g = room(0.96, 1), { W, H } = g, w = place(view), z = clampN(H * 0.022, 12, 21), bar = short ? 0 : clampN(H * 0.07, 42, 66), gap = clampN(Math.min(W, H) * 0.014, 6, 14);
    const rows = split(toks, { target: tall ? 14 : 16, max: tall ? 24 : 26, most: 6, runs: tall ? 3 : short ? 2 : 4 }), n = rows.length, wide = Math.min(W * 0.96, (g.bottom - g.top - bar) * (tall ? 9 : 1.95)), high = g.bottom - g.top - (bar ? bar + gap * 1.6 : 0);
    const who = (player.item?.artists || []).map((a) => a.name).filter(Boolean), name = (i) => who[i] || (i ? 'Guest ' + (i + 1 - Math.min(i, who.length - 1)) : artist() || 'Singer');
    box.style.cssText = `width:${px(wide)};top:${px(g.top)};height:${px(g.bottom - g.top)};--z:${px(z)};--g:${px(gap)};--b:${px(bar)}`;
    const other = !short && text && n % 2 && w.after[0] ? w.after[0] : null, cells = n + (other ? 1 : 0), cols = tall ? 1 : Math.min(2, cells), lines = Math.ceil(cells / cols);
    cur.style.cssText = `height:${px(high)};grid-template:${tall && other ? `repeat(${n}, minmax(0, 1fr)) minmax(0, 0.62fr)` : `repeat(${lines}, minmax(0, 1fr))`} / repeat(${cols}, minmax(0, 1fr))`;
    const tag = (t, off) => deco('span', 'vc-t', drawing('0 0 24 24', CALL.mic, ...(off ? ['M4 4l16 16'] : [])), label('', t));
    rows.forEach((p, i) => {
      const r = el('span', 'vc-c c' + (i % 4)), words = el('span', 'vc-w'), ring = deco('i', 'vc-r'), face = deco('i', 'vc-f'), pics = p.filter((t) => t.pic), says = deco('i', 'vc-v', el('i'), el('i'), el('i'));
      write(words, p, false); if (!text) words.dataset.song = songName();
      p.list = pics.length ? pics.map((t) => ({ e: icon(t.pic.id, 's9-p'), at: t.at })) : [{ e: label('vc-a', ([...name(i)][0] || '♪').toUpperCase()), at: 0 }]; face.append(...p.list.map((q) => q.e)); if (pics.length) face.classList.add('pic');
      r.append(ring, face, words, tag(name(i)), says); if (i) cur.append(' '); cur.append(r); Object.assign(p, { r, words, ring, face, says });
    });
    box.append(cur);
    if (other) { const r = el('div', 'vc-c vc-o'), l = lineOf(other.text); r.append(l, tag('Up next', true)); r.style.cssText = tall ? '' : ''; box.append(r); cur.append(deco('i', 'vc-gap')); r.hole = cur.lastChild; box.other = r; }
    const info = deco('div', 'vc-i', ...nowIn('vc-n'), label('vc-s', songName()));
    if (bar) { const but = (k) => deco('i', 'vc-b', drawing('0 0 24 24', CALL[k])), foot = deco('div', 'vc-h', el('i', 'vc-q')); foot.firstChild.append(but('mic'), but('cam'), but('up'), but('chat'), deco('i', 'vc-b end', drawing('0 0 24 24', ...PHONE.end))); box.append(foot); if (!tall) foot.append(info); }
    if (tall || !bar) { info.classList.add('up'); box.style.setProperty('--up', px(16 - g.top)); box.append(info); }
    markBacking('videocall'); whole(cur, toks);
    if (box.other) { const s = box.other.hole, r = box.other; r.style.cssText = `left:${px(s.offsetLeft)};top:${px(s.offsetTop)};width:${px(s.offsetWidth)};height:${px(s.offsetHeight)}`; }
    const ch = rows[0].r.clientHeight, cw = rows[0].r.clientWidth, slim = ch < z * 11, cap = Math.min(ch * (slim ? 0.34 : 0.27), cw * 0.16, H * 0.11) * size;
    cur.style.setProperty('--f', px(clampN(ch * (slim ? 0.42 : 0.34), 30, 130))); if (slim) cur.classList.add('slim');
    largest((q) => { cur.style.fontSize = px(q); }, () => rows.every((p) => within(p.words, p) && p.words.scrollHeight <= p.words.clientHeight + 1 && p.words.offsetTop + p.words.offsetHeight <= p.r.clientHeight - z * 1.2), cap, 13);
    rows.forEach((p) => { if (p.list.length > 1) turns(p.list, fx, true); });
    if (!text) { rows[0].ring.style.opacity = 0; rows[0].says.style.opacity = 0; return; }
    const was = fx && follows('videocall', view); keep('videocall', view, {});
    turns(rows.map((p, i) => ({ e: p.ring, at: i ? p[0].at : 0 })), fx); turns(rows.map((p, i) => ({ e: p.says, at: i ? p[0].at : 0 })), fx);
    if (!fx) return;
    light(toks, fx);
    rows.forEach((p, i) => {   // the little meter moves while its tile is sung
      const a = i ? p[0].at : 0, b = Math.min(fx.dur, Math.max(a + 200, p[p.length - 1].next)), beat = 420, m = Math.max(1, Math.floor((b - a) / beat));
      [...p.says.children].forEach((e, k) => { const f = []; for (let j = 0; j <= m; j++) f.push({ at: a + ((b - a) * j) / m, transform: j === m ? 'none' : `scaleY(${[0.5, 1, 0.66, 1.25, 0.4][(j * 2 + k * 3 + i) % 5]})`, easing: 'ease-in-out' }); track(e, f, fx.start); });
      if (p.list.length === 1 && p.face.classList.contains('pic')) pop(p.list[0].e, p.list[0].at, fx.dur, fx, 0.8);
    });
    if (was) arrive(cur, { opacity: 0.4, transform: 'scale(0.985)' }, fx, 260);
  }

  /* ---------- Thermostat ---------- */
  function buildThermostat(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'thermostat'), g = room(1, 1), { W, H } = g, R = Math.min((short ? H - 24 : g.bottom - g.top + (tall ? 0 : H * 0.035)) / 2, W * 0.475, H * 0.44), cy = short ? H / 2 : tall ? g.mid : Math.max(g.top - H * 0.035 + R, g.mid - H * 0.01), cx = W / 2, n = 108, z = clampN(R * 0.075, 12, 30);
    const s = svgEl('svg', { viewBox: `${-R} ${-R} ${R * 2} ${R * 2}`, focusable: 'false' }), A = (i) => ((135 + (270 * i) / (n - 1)) * Math.PI) / 180, tick = (i, a, b) => `M${(Math.cos(A(i)) * R * a).toFixed(1)} ${(Math.sin(A(i)) * R * a).toFixed(1)}L${(Math.cos(A(i)) * R * b).toFixed(1)} ${(Math.sin(A(i)) * R * b).toFixed(1)}`;
    /* A share of the ticks for each word, as long as it is sung. */
    const end = toks[toks.length - 1].next, timed = text && end > 0 && end < 1e9, total = timed ? end : 1, cut = toks.map((t, i) => (timed ? Math.round((n * (i + 1 < toks.length ? toks[i + 1].at : total)) / total) : text ? Math.round((n * (i + 1)) / toks.length) : 0)), sets = [];
    toks.forEach((t, i) => { const from = i ? cut[i - 1] : 0, to = Math.max(from, i === toks.length - 1 && text ? n : cut[i]), p = svgEl('path', { d: Array.from({ length: to - from }, (_, k) => tick(from + k, 0.84, 0.93)).join('') }); p.warm = `color-mix(in oklab, var(--hot) ${Math.round(((from + to) / 2 / n) * 100)}%, var(--cold))`; p.style.color = p.warm; p.end = to; s.append(p); sets.push(p); });
    if (!text) { sets[0].setAttribute('d', Array.from({ length: n }, (_, k) => tick(k, 0.84, 0.93)).join('')); sets[0].style.color = 'var(--off)'; }
    const ember = deco('i', 'th-e'), hand = deco('i', 'th-p'), dial = deco('div', 'th-d', el('i', 'th-b'), ember, s, hand), temp = deco('div', 'th-c s9-turns'), face = deco('i', 'th-i'), time = deco('div', 'th-n', ...nowIn('th-t')), D = (v) => (v / 2).toFixed(1) + '\u00B0', start = 34 + (seedOf(songName()) % 5);
    dial.style.cssText = `left:${px(cx - R)};top:${px(cy - R)};width:${px(R * 2)};height:${px(R * 2)};--r:${px(R)}`;
    box.append(dial, temp, cur, face, time); temp.style.cssText = `top:${px(cy - R * 0.72)};font-size:${px(z * 1.5)}`; time.style.cssText = `top:${px(cy + R * 0.86)};font-size:${px(z * 1.15)}`;
    const hot = tell(temp, text ? toks.map((t, i) => [i ? t.at : 0, D(start + Math.round((i / Math.max(1, toks.length - 1)) * 7))]) : [[0, D(start)]]), list = toks.filter((t) => t.pic).map((t) => ({ e: icon(t.pic.id, 's9-p'), at: t.at }));
    face.append(...list.map((q) => q.e)); face.style.cssText = `top:${px(cy + R * 0.5)};--d:${px(R * 0.24)}`;
    write(cur, toks, false); markBacking('thermostat'); if (!text) cur.dataset.song = songName();
    /* On a tall screen the line before stands over the dial and the next ones under it. */
    if (tall && text) { const w = place(view), q = Math.min(W * 0.05, H * 0.03), put = (l, up, cls) => { if (!l) return 0; const e = lineOf(l.text, cls); e.classList.add('th-o'); e.style.cssText = `font-size:${px(q)};width:${px(W * 0.84)};${up ? `bottom:${px(H - (cy - R - q * 1.3))}` : `top:${px(cy + R + q * 1.3)}`}`; box.append(e); return e; }; put(w.before[0], true, ''); put(w.after[0], false, ''); }
    /* The words in the round: every row inside the ring of ticks. */
    const IN = R * 0.77, up = -R * 0.47, low = list.length ? R * 0.46 : R * 0.56, mid = (up + low) / 2;
    cur.style.overflowWrap = 'anywhere'; const long = toks.some((t) => t.n > 13);
    const fits = () => { const h = cur.offsetHeight, far = Math.max(Math.abs(mid - h / 2), Math.abs(mid + h / 2)) * 0.9; if (h > low - up || far >= IN) return false; cur.style.width = px(Math.sqrt(IN * IN - far * far) * 2); return cur.offsetHeight <= low - up && cur.offsetHeight <= h + 1 && (long || toks.every((t) => t.el.getClientRects().length < 2 && t.el.offsetWidth <= cur.clientWidth)); };
    largest((q) => { cur.style.fontSize = px(q); cur.style.width = px(IN * 1.62); }, fits, Math.min(R * 0.27, H * 0.13) * size, 13);
    cur.style.left = px(cx); cur.style.top = px(cy + mid);
    const T = (k) => `rotate(${(-135 + 270 * k).toFixed(1)}deg)`; hand.style.transform = T(text ? 1 : 0);
    if (!text) { ember.style.opacity = 0; return; }
    turns(hot, fx); turns(list.length ? [...(list[0].at > 0 ? [{ e: null, at: 0 }] : []), ...list] : [], fx, true);
    if (!fx) return;
    light(toks, fx);
    sets.forEach((p, i) => turn(p, 'var(--off)', p.warm, toks[i].at, fx.start));
    track(hand, [{ at: 0, transform: T(0) }, ...toks.map((t, i) => ({ at: clampN(t.next, 1, fx.dur), transform: T(sets[i].end / n) }))], fx.start);
    film(ember, [{ at: 0, v: [0.1] }, { at: Math.min(fx.dur, total), v: [1] }], ([k]) => ({ opacity: +k.toFixed(3) }), fx);
  }

  Object.assign(LAYOUTS, { redacted: buildRedacted, departures: buildDepartures, videocall: buildVideoCall, thermostat: buildThermostat });

  /* ---------- Tiles in the Style panel ---------- */
  const { art, pic, hold } = window.spKit.eleventh;
  const ticks = (n, a, b, from = 0, to = n) => Array.from({ length: to - from }, (_, k) => { const u = ((135 + (270 * (from + k)) / (n - 1)) * Math.PI) / 180; return `M${(50 + Math.cos(u) * a).toFixed(1)} ${(50 + Math.sin(u) * a).toFixed(1)}L${(50 + Math.cos(u) * b).toFixed(1)} ${(50 + Math.sin(u) * b).toFixed(1)}`; }).join('');
  art('redacted', (a) => { a.querySelector('.c')?.prepend(hold('h', hold(''), hold('k'))); a.querySelector('.c')?.append(hold('r', hold(''), hold(''), hold(''))); });
  art('departures', (a) => a.prepend(hold('h', pic('airplane-tilt'), hold('')), hold('r', hold('t'), hold('l', pic('star')))));
  art('videocall', (a) => { const face = (id, c) => hold('v ' + c, hold('f', pic(id))); a.prepend(face('star', 'one'), face('cat', 'two')); a.append(hold('b', hold(''), hold(''), hold('end'))); });
  art('thermostat', (a) => a.prepend(hold('', drawing('0 0 100 100', { d: ticks(48, 40, 46, 30), class: 'off' }, { d: ticks(48, 40, 46, 0, 15), class: 'cold' }, { d: ticks(48, 40, 46, 15, 30), class: 'hot' }))));

  /* ---------- Lyric cards (drawn by share.js, see special5.js; the helpers are special10.js's) ---------- */
  const { put, rect, dot, strokeOf, panel, look, wordsOf } = window.spKit.tenth, { stroke, fitted, clip, pics, dice } = window.spKit.fifteenth, TAU = Math.PI * 2, CENTRE = { align: 'center' };
  window.spKit.cards = { ...window.spKit.cards,
    redacted: look([0.9, 2.5, 1.9], (o) => {
      const { x, p, v, st } = o, b = panel(o, 2.5, 1.9, v('--card', '#DDD5C3'), 0.06), ink = v('--bar', '#15120F'), red = v('--k0', '#A3261F'), d = dice(st.plan.seed), l = b.l + 0.9 * p, w = b.w - 1.8 * p;
      put(o, 'File ' + (1000 + (st.plan.seed % 9000)), l, b.t + 0.94 * p, 0.42 * p, 560, v('--typed', '#5F5749')); put(o, fitted(o, o.spec.title, w * 0.5, 0.5 * p, 640), l, b.t + 1.62 * p, 0.5 * p, 640, o.cur); rect(o, l, b.t + 2 * p, w, 0.05 * p, 0, v('--rule', '#BDB39C'));
      x.save(); x.translate(b.r - 2.45 * p, b.t + 1.06 * p); x.rotate(-0.09); x.strokeStyle = red; x.lineWidth = 0.08 * p; o.roundRect(x, -1.72 * p, -0.5 * p, 3.44 * p, 1 * p, 0.14 * p); x.stroke(); put(o, 'DECLASSIFIED', 0, 0.17 * p, 0.46 * p, 700, red, 'center'); x.restore();
      wordsOf(o).forEach((q) => { if (st.plan.toks.some((t) => t.pic && t.text === q.word)) rect(o, q.l - 0.08 * p, q.bl - o.cap - 0.14 * p, q.w + 0.16 * p, o.cap + 0.32 * p, 0, v('--hi', '#F2D34B')); });
      for (const y of [0, 1]) for (let a = l, i = 0; i < 9 && a < l + w * (y ? 0.5 : 0.84); i++) { const n = Math.min((0.5 + d() * 1.5) * p, l + w - a); rect(o, a, o.bottom + (0.44 + y * 0.66) * p, n, 0.4 * p, 0, ink); a += n + 0.18 * p; }
      o.say();
    }, { lead: 1.3 }),
    departures: look([0.6, 1.9, 0.5], (o) => {
      const { p, v, rows, area } = o, k = v('--k0', '#FFC21A'), ink = v('--k-ink', '#17130A'), t = rows[0].top - 1.86 * p, B = o.B;
      rect(o, area.l, t, area.w, 1.3 * p, 0, k); o.picture('airplane-tilt', area.l + 0.9 * p, t + 0.65 * p, 0.8 * p, ink); put(o, 'Departures', area.l + 1.6 * p, t + 0.85 * p, 0.56 * p, 700, ink); put(o, fitted(o, o.spec.title, area.w * 0.4, 0.44 * p, 560), area.l + area.w - 0.6 * p, t + 0.81 * p, 0.44 * p, 560, ink, 'right');
      rows.forEach((r, i) => { const h = B.rowH - 0.07 * p; rect(o, area.l, r.top, area.w, h, 0, v('--row', '#101216')); if (B.rows[i].first) rect(o, area.l, r.top, 0.14 * p, h, 0, k); }); o.say();
    }, { lead: 1.5 }),
    videocall: look([0.9, 2.7, 1.3], (o) => {
      const { x, p, v, st } = o, b = panel(o, 2.7, 1.3, v('--t0', '#1D2638'), 0.5), e = 0.12 * p, r = 0.86 * p, cy = b.t + 1.5 * p;
      x.strokeStyle = v('--k0', '#6FA8FF'); x.lineWidth = e; o.roundRect(x, b.l + e / 2, b.t + e / 2, b.w - e, b.h - e, 0.46 * p); x.stroke();
      dot(o, o.W / 2, cy, r, v('--f0', '#4F7FE0')); o.picture(pics(o, 1)[0], o.W / 2, cy, 1 * p, v('--on-f', '#FFFFFF'));
      strokeOf(o, CALL.mic, b.l + 0.44 * p, b.b - 0.84 * p, 0.48 * p, 24, v('--ctx', '#A6ACB9'), 2); put(o, fitted(o, o.spec.artist, b.w * 0.6, 0.42 * p, 560), b.l + 1.06 * p, b.b - 0.46 * p, 0.42 * p, 560, v('--ctx', '#A6ACB9'));
      [0.5, 0.9, 0.62].forEach((h, i) => rect(o, b.r - (0.96 - i * 0.18) * p, b.b - (0.6 + h * 0.25) * p, 0.1 * p, h * 0.5 * p, 0.05 * p, v('--k0', '#6FA8FF'))); o.say();
    }, CENTRE),
    thermostat: look([0, 4.9, 0], (o) => {
      const { x, p, v, W, st } = o, R = 2.2 * p, cy = o.rows[0].top - 2.55 * p, n = 60, on = 0.72, A = (i) => ((135 + (270 * i) / (n - 1)) * Math.PI) / 180;
      dot(o, W / 2, cy, R, v('--rim', '#2A2D36')); dot(o, W / 2, cy, R * 0.965, v('--face', '#14161B')); const g = x.createRadialGradient(W / 2, cy, R * 0.45, W / 2, cy, R * 0.965), em = v('--ember', '#6B2A10'); g.addColorStop(0, o.mix(em, 0.4, 'transparent')); g.addColorStop(1, o.mix(em, 80, 'transparent')); dot(o, W / 2, cy, R * 0.965, g);
      for (let i = 0; i < n; i++) { const u = A(i), c = i / n < on ? o.mix(v('--hot', '#FF7A33'), Math.round((i / n / on) * 100), v('--cold', '#6FC3FF')) : v('--off', '#3A3E49'); stroke(o, `M${W / 2 + Math.cos(u) * R * 0.82} ${cy + Math.sin(u) * R * 0.82}L${W / 2 + Math.cos(u) * R * 0.91} ${cy + Math.sin(u) * R * 0.91}`, c, 0.045 * p); }
      o.picture(pics(o, 1)[0], W / 2, cy - 0.42 * p, 1.2 * p, v('--k0', '#FFA24D')); put(o, ((38 + (st.plan.seed % 9)) / 2).toFixed(1) + '\u00B0', W / 2, cy + 0.9 * p, 0.78 * p, 640, o.cur, 'center'); o.say();
    }, CENTRE),
  };
})();

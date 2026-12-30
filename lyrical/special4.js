/* Lyrical: eight more Special styles (25 Dec 2026, Miguel: "these are my favourites, give me new styles ... similar or inspired
   from these chosen"). Each takes after one of his six favourites:

   - Lock screen (Late texts): every line is a notification under a large clock; the last ones wait in a pile behind it.
   - Voice note (Late texts): the line as a voice message, its wave drawn from its letters and played as it is sung.
   - Suggested (Source): a search box. The line is typed over its own grey completion; the next lines are the suggestions, each
     with its picture. The box's own picture changes as the words that have one are typed.
   - Cursors (Rebus): the artist's cursor brings each picture to its place in the sentence and selects it with its word.
   - Capsules (Rebus): the sentence opens up and a coloured capsule with a picture grows between the words.
   - Autofocus (Afterglow): the line in one to four phrases, a row each; a camera focuses on each in turn, with the lights
     of a city out of focus behind it.
   - Gallery (Sleeve): the song's cover hung on a wall, the lyrics beside it with small framed pictures among them.
   - Shop signs (Mixed type): one lit sign a line, a picture and its word, switched on as it is sung.

   Suggested, Cursors, Autofocus, Gallery and Shop signs were reworked on 29 Dec, after Miguel asked for every Special style to be
   "similar to that of rebus, sleeve": medium letters of one font with small pictures among them. Their first form is at c59e2be.
   Autofocus and Shop signs were made more like film on 30 Dec ("can we make them more cinematic?"): see "Like film" below.

   The ninth, Cold window, was taken out the same evening on Miguel's say. Its code is in the history, at 9d1c2fb.

   What the six favourites share, and these keep: a dark, quiet background, words of a middling size that are never bent,
   one familiar object, words landing one by one, and one coloured thing per line. No border that moves (24 Dec).

   As in the other files: everything runs on the song clock, one animation per element and property where possible, nothing
   moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line is shown, still.

   Uses window.spKit (special.js, special2.js, special3.js, and special5.js, which is loaded before this file) and lyrical.js's page globals. Names are in STYLES and colours for
   covers in coverVars/albumVars (lyrical.js); looks, clocks and tiles in special4.css. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, EASE, LATIN, JOINED, begin, room, evenRows, rowWidth, turn, boxIn, split, pictureFor, icon, hash } = window.spKit;
  const { pictures, weak, longest, seedOf, sentence, cardPlan, cardWords, eachWord, follows, keep, clamped, hide } = window.spKit.fifth;
  const px = (v) => v.toFixed(1) + 'px';
  const alone = (toks) => { const t = longest(toks); return t.back ? null : t; };   // the word that stands in for a picture in a line without one (Cursors, Gallery); nothing in a line of backing vocals only
  const drawing = (box, ...paths) => { const s = svgEl('svg', { viewBox: box, focusable: 'false' }); for (const p of paths) s.append(svgEl('path', typeof p === 'string' ? { d: p } : p)); return hide(s); };

  /* The words written into `host` as running text, each in a span of its own. */
  function write(host, toks, layout) {
    toks.forEach((t, i) => { if (i && !t.glue) host.append(' '); t.el = el('span', 's4-w', t.text); host.append(t.el); });
    markBacking(layout);   // before anything is measured: words in brackets are smaller
  }
  /* Words wait in grey, take the lyric colour as they are sung, and are a little larger until the next one comes. */
  function say(toks, fx, { now = 'var(--cur)', then = 'var(--fg)', pop = 1.05, W = screenW() } = {}) {
    const at = pop > 1 ? toks.map((t) => t.el.getBoundingClientRect()) : [], left = pop > 1 ? stage.getBoundingClientRect().left : 0;
    toks.forEach((t, i) => {
      const last = i + 1 === toks.length;
      turn(t.el, 'var(--unlit)', now, t.at, fx.start);
      if (!last && then !== now) turn(t.el, now, then, toks[i + 1].at, fx.start, true);
      if (pop <= 1) return;
      const r = at[i], k = Math.min(pop, 1 + (2 * Math.max(0, Math.min(r.left - left, W - r.right + left) - 4)) / Math.max(1, r.width));   // never past the edge
      const up = t.at + clamped(t, 160), end = Math.max(up, Math.min(t.next, fx.dur - 1));
      track(t.el, [{ at: t.at, transform: 'scale(1)', easing: EASE }, { at: up, transform: `scale(${k.toFixed(3)})` }, { at: end, transform: `scale(${k.toFixed(3)})`, easing: EASE }, { at: Math.max(end + 1, Math.min(fx.dur, end + 220)), transform: 'scale(1)' }], fx.start);
    });
  }

  /* ---------- Like film (30 Dec 2026) ----------
     Miguel: "can we make them more cinematic?", then "Cinematic Autofocus and Shop signs". Three things do most of it: a light
     behind the words, short lines as close-ups, and an opening shot. All of them stand still. A slow camera move, a wet street
     and film grain were tried and left out: they took two to five times the work and dropped frames without a graphics chip.
     For other styles too: window.spKit.fourth. */

  /* The opening shot: the song's title and artists before the first line and in a break, instead of a lone note. Null in a gap
     too short to read them in, and where the song has no name (a file of one's own). */
  const OPEN_MS = 4000;
  function opening(view) {
    const { lines, idx } = view, text = idx >= 0 ? (lines[idx].text || '').trim() : '', name = player.item?.name?.trim();
    if (!view.synced || view.reading || (text && text !== '♪') || !name) return null;
    const start = idx >= 0 ? lines[idx].t : 0, dur = (lines[idx + 1]?.t ?? player.durationMs) - start;
    if (!(dur >= OPEN_MS)) return null;
    const by = (player.item.artists || []).map((a) => a.name).filter(Boolean), low = by.map((a) => a.toLowerCase());
    const title = name
      .replace(/\s*[([](?:feat\.?|ft\.?|with)\s([^)\]]*)[)\]]/gi, (all, who) => (low.some((a) => who.toLowerCase().includes(a)) ? '' : all))   // they are named below
      .replace(/\s+-\s+[^-]*\b(?:remaster(?:ed)?|version|edit|mono|stereo)\b[^-]*$/i, '').trim() || name;
    return { title, by: by.length > 3 ? by.slice(0, 2).join(', ') + ' and others' : by.join(', '), fx: noMotion() || behindDialog() ? null : { start, dur, ms: (want) => Math.min(want, dur) } };
  }
  /* A title in as few rows as give it its largest size: up to three (five on a phone held upright), as even as they can be. `host` has the lettering; `side`:
     what stands beside the widest row, in em. */
  function titleRows(host, title, { cap, bw, bh, lead, side }) {
    const words = title.split(/\s+/), probe = el('span', 's4-w');
    host.style.fontSize = '100px'; host.append(probe);
    const wide = (s) => { probe.textContent = s; return probe.getBoundingClientRect().width / 100; };
    const ws = words.map(wide), gap = words.length > 1 ? wide(words[0] + ' ' + words[1]) - ws[0] - ws[1] : 0;
    let best = null;
    for (let k = 1; k <= Math.min(isPortrait() ? 5 : 3, words.length); k++) {
      const cut = evenRows(ws, k, gap), w = Math.max(...cut.map((c) => rowWidth(ws, c, gap))), z = Math.min(cap, bw / (w + side), bh / (k * lead));
      if (!best || z > best.z * 1.08) best = { z, w, rows: cut.map(([a, b]) => words.slice(a, b).join(' ')) };
    }
    probe.remove();
    host.style.fontSize = px(best.z);
    return best;
  }
  /* The light behind the words, drawn once a line; the line before's fades out under it. Not after a jump. */
  function lightBehind(key, view, light, fx) {
    const was = fx && follows(key, view)?.light;
    stage.prepend(hide(light));
    if (was) { stage.prepend(was); timeline.add(was, [{ opacity: 1 }, { opacity: 0 }], { duration: fx.ms(420) }, fx.start); }
    keep(key, view, { light });
    return !!was;
  }
  /* The word to mark in a line without a picture: one that says something. Not a filler ("never", "tell", "yeah"), and the later
     of two much the same, as the end of a line is what a singer holds. Null when the line has none. */
  const EMPTY = new Set(("oh ooh ooo oooh uh uhh um huh hm hmm mm mmm ah ahh aah eh ey ayy ay hey yeah yea yeh yuh yes yep nah nope la na da doo ba bah woah whoa wo ha haha okay ok alright brr brrr duh la-la " +
    "never ever always still even only really very too much many more most less such maybe again away back out up down off over under into onto through around about after before until till while since because cause 'cause cos though although yet then now right well else every each any some other another both own same one ones enough first last along anyway anyways whatever nevertheless almost quite " +
    "everything everybody everyone everywhere anything anybody anyone anywhere something somebody someone somewhere nothing nobody none thing things stuff way kind sort lot bit " +
    "tell told say says said saying talk ask know knew known knows think thought guess mean means want wants wanted wanna need needs needed gonna gotta gotten get gets got getting give gives gave given giving take takes took taken taking make makes made making put puts keep keeps kept let lets let's go goes going gone went come comes came coming do does doing done did didn't don't doesn't have has had having haven't hasn't hadn't been being was wasn't were weren't isn't aren't ain't won't wouldn't can't cannot couldn't should shouldn't may might must try tried trying seem seems look looks see saw seen show use used like likes liked feel feels felt " +
    "him ya y'all bout 'bout tryna lil lil' hol hol' till 'til gon gon' ima i'ma imma " +
    "where who whom whose why which those these them theirs mine yours hers ours myself yourself himself herself itself ourselves themselves i'd you'd he'd she'd we'd they'd you'll he'll she'll we'll they'll you're we're they're you've we've they've he's she's that's there's here's what's who's where's how's how'd why'd without within between").split(' '));
  const LATE = new Set('over away again back down out up off through around together'.split(' '));   // fillers, unless a line ends on one: "it's not over"
  const RUDE = /^(?:mother)?(?:f+u+c+k|shit|bullshit|bitch|hoes?$|pussy|dick|cunt|n[i]gg)/;   // sung, but not put up in lights
  const bareWord = (s) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '').replace(/in'$/, 'ing');
  function matters(toks) {
    let best = null, most = 0;
    const end = toks.filter((t) => !t.back).pop();
    toks.forEach((t, i) => {
      const w = bareWord(t.text);
      if (t === end && !best && LATE.has(w)) { best = t; return; }
      if (t.back || t.glue || weak(t) || w.split('-').every((p) => EMPTY.has(p) || EMPTY.has(p.replace(/^'|'$/g, ''))) || RUDE.test(w) || /^(?:(.)\1+|o+h+|a+h+|u+h+|h*m+|e+y+|y+e+a+h+)$/.test(w) || !/\p{L}/u.test(w)) return;
      const score = Math.min(t.n, 8) + (3 * (i + 1)) / toks.length;
      if (score >= most) { best = t; most = score; }
    });
    return best;
  }

  /* ---------- Lock screen ---------- */
  const artistName = () => player.item?.artists?.[0]?.name || player.item?.name || 'Lyrical';
  function buildLock(view) {
    const { cur, toks, fx, text: line } = begin(view, 'lockscreen'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const box = el('div', 'lo'), pile = el('div', 'lo-pile'), big = H >= 480;
    const T = big ? Math.min(H * 0.17, W * (tall ? 0.25 : 0.17)) : 0, top = big ? H * (tall ? 0.09 : 0.065) : 76;
    box.style.top = px(top); box.style.width = px(Math.min(W * (tall ? 0.9 : 0.72), H * 1.3));
    if (big) {
      const head = el('div', 'lo-head'), d = new Date();
      head.style.fontSize = px(T);
      head.append(hide(el('span', 'lo-date', d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''))), ...nowIn('lo-now'));
      box.append(head);
    }
    // The notification: who, when, the line, and a picture if a word in it has one.
    const front = el('div', 'lo-card'), bar = hide(el('div', 'lo-bar')), body = el('div', 'lo-body'), app = el('span', 'lo-app');
    app.append(icon('music-notes', 'lo-ico'));
    bar.append(app, el('b', '', artistName()), el('span', 'lo-when', idx < 0 ? '' : 'now'));
    write(cur, toks, 'lockscreen');
    body.append(cur);
    const pic = line ? toks.map((t) => pictureFor(t.text, false)).filter(Boolean).pop() : null, thumb = pic && hide(el('span', 'lo-pic'));
    if (thumb) { thumb.append(icon(pic.id, 'lo-ico')); body.append(thumb); }
    front.append(bar, body);
    let earlier = 0;
    for (let i = idx - 1; i >= 0 && earlier < 2; i--) if (lines[i].text) earlier++;
    const backs = Array.from({ length: earlier }, (_, k) => { const c = hide(el('div', 'lo-card lo-back')); c.dataset.k = k + 1; return c; });
    pile.append(...backs.slice().reverse(), front);
    box.append(pile);
    stage.append(box);
    const cap = Math.min(H * 0.088, W * (tall ? 0.082 : 0.062)) * currentScale * fontFit(), left = stage.getBoundingClientRect().top + H - Math.max(28, H * 0.05) - pile.getBoundingClientRect().top;
    bar.style.fontSize = px(clampN(cap * 0.4, 14, 34));
    if (thumb) thumb.style.fontSize = px(cap);
    fillFit(cur, cur.clientWidth, Math.max(60, left - bar.offsetHeight - cap * 1.4), Math.max(18, cap), 15);
    const peek = clampN(cap * 0.34, 10, 26), tallest = Math.min(left - peek * 2, bar.offsetHeight + cap * 3.7);
    if (front.offsetHeight < tallest && line) front.style.minHeight = px(Math.min(tallest, front.offsetHeight + cap * 1.2));   // room for a second row, so the pile hardly changes height
    const pose = (k) => `translateY(${px(peek * k)}) scale(${(1 - 0.055 * k).toFixed(3)})`;
    backs.forEach((c, i) => { c.style.transform = pose(i + 1); });
    const was = fx && follows('lock', view);
    keep('lock', view, { node: front.cloneNode(true) });
    if (!fx) return;
    // It drops in from above; the one that was there goes back a place in the pile, and so does the one behind that.
    const D = fx.ms(440);
    timeline.add(front, [{ opacity: 0, transform: `translateY(${px(-cap * 0.8)}) scale(0.94)` }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], { duration: D, easing: 'cubic-bezier(0.2, 1.05, 0.3, 1)' }, fx.start);
    if (was) {
      backs.forEach((c, i) => timeline.add(c, [{ transform: i ? pose(i) : 'none' }, { transform: pose(i + 1) }], { duration: D, easing: EASE }, fx.start));
      if (backs[0]) {   // its words fade as it goes back
        const old = el('div', 'lo-gone');
        old.append(...was.node.childNodes);
        old.querySelector('.line')?.classList.remove('current');
        backs[0].append(old);
        timeline.add(old, [{ opacity: 1 }, { opacity: 0 }], { duration: D * 0.6 }, fx.start);
      }
    }
    if (thumb) timeline.add(thumb, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { delay: Math.min(260, fx.dur * 0.2), duration: fx.ms(320), easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' }, fx.start);
    say(toks, fx, { pop: 1.04, then: 'var(--cur)' });
  }

  /* ---------- Voice note ---------- */
  /* The wave comes from the letters, not from the music (Spotify gives web apps no sound to read): a stroke or two a letter,
     vowels tall, other letters lower, and a low stroke for each space. The same words always look the same. */
  const strokes = (t, i) => graphemes(t.text).flatMap((c, k) => {
    const open = /[aeiouyàâäáãåéèêëíìîïóòôöõúùûü]/i.test(c), h = hash(c.codePointAt(0), k + i * 7);
    return [open ? 0.62 + h * 0.38 : 0.26 + h * 0.36];
  });
  function wave(toks, width, high, cls) {   // one drawing a word, so that a word can jump by itself
    const all = toks.map((t, i) => [...strokes(t, i), 0.12]), n = all.reduce((s, a) => s + a.length, 0) - 1, most = Math.floor(width / 7);
    const per = Math.max(1, Math.ceil(n / most)), k = Math.max(1, Math.min(4, Math.floor(most / Math.max(1, n))));   // long lines leave strokes out, short ones repeat them
    const list = all.map((a, i) => (per > 1 ? a.filter((_, j) => j % per === 0) : a.flatMap((h, j) => Array.from({ length: k }, (_, q) => clampN(h * (q ? 0.62 + hash(j + i, q) * 0.5 : 1), 0.1, 1)))));
    const count = list.reduce((s, a) => s + a.length, 0), step = Math.min(width / count, high * 0.3), w = hide(el('div', cls));
    let x = 0;
    const parts = list.map((a) => {
      const g = el('span', 'vn-g'), s = svgEl('svg', { viewBox: `0 0 ${(a.length * step).toFixed(1)} ${high.toFixed(1)}`, focusable: 'false' });
      s.append(svgEl('path', { 'stroke-width': (step * 0.52).toFixed(2), d: a.map((h, j) => { const half = Math.max(0.1, (h * high) / 2 - step * 0.26); return `M${((j + 0.5) * step).toFixed(1)} ${(high / 2 - half).toFixed(1)}v${(half * 2).toFixed(1)}`; }).join('') }));
      g.append(s);
      Object.assign(g.style, { left: px(x), width: px(a.length * step), height: px(high) });
      w.append(g);
      const p = { g, x, r: x + (a.length - (per > 1 ? 0.5 : k)) * step };
      x += a.length * step;
      return p;
    });
    w.style.width = px(x); w.style.height = px(high);
    return { w, parts, width: x };
  }
  const PLAY = 'M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z', PAUSE = 'M7 5h3.4v14H7ZM13.6 5H17v14h-3.4Z';
  const clockOf = (ms) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const sideAt = (lines, i) => { let n = 0; for (let k = 0; k < i; k++) if (lines[k].text) n++; return (n >> 1) % 2; };   // two lines to a side, as in Late texts
  function buildVoice(view) {
    const { cur, toks, fx, text: line, rtl } = begin(view, 'voicenote'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const cap = Math.min(H * 0.092, W * (tall ? 0.088 : 0.062)) * currentScale * fontFit(), wide = Math.min(W * (tall ? 0.9 : 0.74), H * 1.5), high = clampN(cap * 1.35, 30, H * 0.15), pad = cap * 0.55;
    const thread = el('div', 'vn'), side = idx >= 0 ? sideAt(lines, idx) : 0;
    thread.style.width = px(Math.min(W * 0.94, wide * (tall ? 1.02 : 1.16)));
    // The message before: played, small, its words beside it.
    let p = idx - 1;
    while (p >= 0 && !lines[p].text) p--;
    let old = null;
    if (p >= 0 && H > 420) {
      old = el('div', 'vn-b vn-old');
      old.dataset.side = sideAt(lines, p) ? 'right' : 'left';
      const l = lineEl(lines[p].text, 'context'), s = clampN(cap * 0.46, 15, 34), mini = wave(lines[p].text.split(/\s+/).filter(Boolean).slice(0, 6).map((t) => ({ text: t })), s * 4, s * 1.1, 'vn-wave');
      old.style.fontSize = px(s);
      old.append(hide(Object.assign(el('span', 'vn-play'), {})), mini.w, l);
      old.firstChild.append(drawing('0 0 24 24', PLAY));
      thread.append(old);
    }
    const b = el('div', 'vn-b vn-now' + (line ? '' : ' idle')), row = el('div', 'vn-row'), btn = hide(el('span', 'vn-play'));
    b.dataset.side = side ? 'right' : 'left';
    b.style.width = px(wide); b.style.padding = `${px(pad * 0.8)} ${px(pad)}`; b.style.fontSize = px(cap);
    btn.append(drawing('0 0 24 24', PAUSE));
    btn.style.fontSize = px(high * 0.92);
    const when = hide(el('span', 'vn-when', idx >= 0 ? clockOf(lines[idx].t) : '0:00'));
    when.style.fontSize = px(clampN(cap * 0.38, 14, 30));
    row.append(btn, when);
    write(cur, toks, 'voicenote');
    b.append(row, cur);
    thread.append(b);
    stage.append(thread);
    fillFit(cur, cur.clientWidth, H * (old ? 0.44 : 0.52), cap, 15);
    const free = row.clientWidth - btn.offsetWidth - when.offsetWidth - pad * 1.5;
    const grey = wave(line ? toks : [{ text: '.' }], free, high, 'vn-wave'), box = el('div', 'vn-track');
    box.style.width = px(grey.width); box.style.height = px(high);
    if (rtl) box.style.scale = '-1 1';
    const lit = wave(line ? toks : [{ text: '.' }], free, high, 'vn-wave vn-lit'), mask = hide(el('div', 'vn-mask')), dot = hide(el('i', 'vn-dot'));
    mask.append(lit.w);
    box.append(grey.w, mask, dot);
    btn.after(box);
    if (!fx) { if (!line) mask.style.visibility = dot.style.visibility = 'hidden'; else dot.style.transform = `translateX(${px(grey.width)})`; return; }
    // Played: a window opens over the coloured wave, word by word, with a dot at its edge.
    const X = grey.width, path = [];
    toks.forEach((t, i) => { path.push({ at: t.at, x: grey.parts[i].x }, { at: Math.max(t.at + 1, Math.min(t.next, fx.dur)), x: i + 1 < toks.length ? grey.parts[i + 1].x : X }); });
    const go = (e, f) => track(e, path.map((q) => ({ at: q.at, transform: `translateX(${px(f(q.x))})` })), fx.start);
    go(mask, (x) => x - X); go(lit.w, (x) => X - x); go(dot, (x) => x);
    toks.forEach((t, i) => {
      const T = clamped(t, 420);
      for (const w of [grey, lit]) timeline.add(w.parts[i].g, [{ transform: 'none', easing: 'ease-out' }, { transform: 'scaleY(1.32)', offset: 0.3, easing: 'ease-in-out' }, { transform: 'scaleY(0.9)', offset: 0.68 }, { transform: 'none' }], { delay: t.at, duration: T }, fx.start);
    });
    const D = fx.ms(420), rise = b.offsetHeight * 0.5;
    timeline.add(b, [{ opacity: 0, transform: `translateY(${px(rise)}) scale(0.94)` }, { opacity: 1, transform: 'none' }], { duration: D, easing: 'cubic-bezier(0.22, 1.12, 0.36, 1)' }, fx.start);
    if (old) timeline.add(old, [{ opacity: 0, transform: `translateY(${px(rise)})` }, { opacity: 1, transform: 'none' }], { duration: D, easing: EASE }, fx.start);
    say(toks, fx, { pop: 1.04, now: 'var(--ink)', then: 'var(--ink)' });
  }

  /* ---------- Suggested ---------- */
  const GLASS = { d: 'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.300 15.300L20.500 20.500', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' };
  const AGAIN = { d: 'M4.200 9.500a8.200 8.200 0 1 1-.4 4.200M3.600 4.800v4.900h4.900M12 7.800v4.600l3.100 1.900', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const CROSS = { d: 'M6.500 6.500l11 11M17.500 6.500l-11 11', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' };
  const ENTER = { d: 'M19 6v5.500a2 2 0 0 1-2 2H5.500M9.500 9.300L5.300 13.500l4.200 4.200', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const pictureOf = (line) => { const t = cardWords(line); pictures(t, line); return t.find((q) => q.pic)?.pic || null; };   // a whole line's picture: its first word that has one
  function buildSuggested(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'suggested'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const cap = Math.min(H * 0.086, W * (tall ? 0.078 : 0.056)) * currentScale * fontFit(), box = el('div', 'su'), field = el('div', 'su-field'), list = el('div', 'su-list');
    const top = Math.max(84, H * (tall ? 0.16 : 0.13));
    box.style.top = px(top); box.style.width = px(Math.min(W * (tall ? 0.92 : 0.8), H * 1.55));
    // The line, a letter at a time: grey until it is typed. Letters are for the eye; the line whole is beside them.
    const vis = hide(el('span', 'su-vis')), caret = hide(el('i', 'su-caret'));
    toks.forEach((t, i) => {
      if (i && !t.glue) vis.append(' ');
      const w = el('span', 's4-w');
      t.units = (JOINED.test(t.text) ? [t.text] : graphemes(t.text)).map((c) => { const l = el('span', 'su-l', c); w.append(l); return l; });
      vis.append(w);
    });
    cur.append(vis, el('span', 'sr', line || '♪'));
    const side = (d, cls) => { const s = hide(el('span', cls)); s.append(drawing('0 0 24 24', d)); return s; };
    // The square at the start of the box: a magnifying glass until a word with a picture is typed, then that picture.
    const tile = hide(el('span', 'su-t')), glass = side(GLASS, 'su-ico');
    pictures(toks, line);
    const shown = toks.filter((t) => t.pic);
    tile.append(glass);
    shown.forEach((t) => { t.obj = icon(t.pic.id, 'su-p'); tile.append(t.obj); });
    field.append(tile, cur, side(CROSS, 'su-ico su-x'));
    box.append(field, list);
    stage.append(box);
    markBacking('suggested');
    field.style.fontSize = px(cap);
    fillFit(cur, cur.clientWidth, H * 0.42, cap, 15);
    // The suggestions: the lines to come, each with its own picture. One without has a clock if it was sung before, like a search made before.
    const s = clampN(cap * 0.52, 16, 40), rowH = s * 2.2, room4 = H - Math.max(28, H * 0.04) - (list.getBoundingClientRect().top - stage.getBoundingClientRect().top) - s * 0.8, rows = [];
    list.style.fontSize = px(s);
    for (let i = idx + 1; i < lines.length && rows.length < 5 && (rows.length + 1) * rowH <= room4; i++) {
      if (!lines[i].text) continue;
      const r = el('div', 'su-r'), said = lines.slice(0, Math.max(0, idx + 1)).some((l) => l.text === lines[i].text), l = lineEl(lines[i].text, 'context' + (rows.length ? ' far' : '')), pic = pictureOf(lines[i].text), t = hide(el('span', 'su-t'));
      r.style.height = px(rowH);
      l.dir = 'auto';
      t.append(pic ? icon(pic.id, 'su-p') : side(said ? AGAIN : GLASS, 'su-ico'));
      r.append(t, l);
      list.append(r);
      rows.push(r);
    }
    if (!rows.length) list.remove();
    const was = fx && follows('suggested', view);
    keep('suggested', view, {});
    if (!line) return;
    if (!fx) {   // still: the line typed, and its last picture
      for (const l of vis.querySelectorAll('.su-l')) l.style.color = 'var(--cur)';
      if (shown.length) glass.style.opacity = 0;
      shown.slice(0, -1).forEach((t) => { t.obj.style.opacity = 0; });
      return;
    }
    // One picture gives way to the next as its word is typed.
    [{ obj: glass, at: 0 }, ...shown].forEach((t, i, all) => {
      const next = all[i + 1], f = [], T = i ? clamped(t, 300) : 1;
      if (i) f.push({ at: t.at, opacity: 0, transform: 'scale(0.3)', easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' });
      f.push({ at: t.at + (i ? T : 0), opacity: 1, transform: 'none' });
      if (next) f.push({ at: Math.max(t.at + T, next.at), opacity: 1, transform: 'none', easing: EASE }, { at: Math.max(t.at + T, next.at) + 110, opacity: 0, transform: 'scale(0.5)' });
      if (f.length > 1) track(t.obj, f, fx.start);
    });
    const C = cur.getBoundingClientRect(), edge = (l, at) => { const r = l.getBoundingClientRect(); return { at, transform: `translate(${px((rtl ? r.left : r.right) - C.left)}, ${px(r.top - C.top + r.height / 2)})`, easing: 'step-end' }; };
    const first = toks[0].units[0].getBoundingClientRect(), steps = [{ at: 0, transform: `translate(${px((rtl ? first.right : first.left) - C.left - 2)}, ${px(first.top - C.top + first.height / 2)})`, easing: 'step-end' }];
    caret.append(el('i'));
    cur.append(caret);
    toks.forEach((t) => {
      const T = Math.min(260, t.units.length * 36, (t.next - t.at) * 0.9);
      t.units.forEach((l, k) => { const at = Math.min(fx.dur, t.at + (T * k) / t.units.length); turn(l, 'var(--unlit)', 'var(--cur)', at, fx.start); steps.push(edge(l, at)); });
    });
    steps.push({ ...steps[steps.length - 1], at: steps[steps.length - 1].at + 1 });
    track(caret, steps, fx.start);
    // The list moves up a row as the line that was first in it is taken into the box.
    const D = fx.ms(360);
    if (was) rows.forEach((r, i) => timeline.add(r, [{ transform: `translateY(${px(rowH)})`, opacity: i + 1 === rows.length ? 0 : 1 }, { transform: 'none', opacity: 1 }], { duration: D, easing: EASE }, fx.start));
    // Just before the next line, its row is picked, as with the down arrow.
    const gone = idx + 1 < lines.length ? lines[idx + 1].t - lines[idx].t : null, sung = toks[toks.length - 1];
    if (rows[0] && gone && lines[idx + 1].text) {
      const hi = hide(el('i', 'su-hi')), key = side(ENTER, 'su-key');
      rows[0].prepend(hi); rows[0].append(key);
      const at = Math.max(sung.at + 60, gone - 520);
      if (gone - at > 90) for (const e of [hi, key]) timeline.add(e, [{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: Math.min(120, gone - at) }, fx.start);
      else { hi.style.opacity = 0; key.style.opacity = 0; }
    }
  }

  /* ---------- Cursors ---------- */
  const ARROW = 'M2 1.600L2 17.800L6.400 13.900L9.300 20.400L12.200 19.100L9.400 12.800L15.200 12.500Z';
  function pointer(name) {   // an arrow with its owner's name on a tag: one to its right and one to its left, for words near the right-hand edge
    const c = hide(el('div', 'cu-c'));
    c.append(drawing('0 0 17 22', ARROW), el('b', '', name), el('b', 'left', name));
    return c;
  }
  const allArtists = () => { const a = (player.item?.artists || []).map((x) => x.name), s = a.slice(0, 2).join(' & '); return !a.length ? 'Lyrics' : a.length > 1 && s.length <= 24 && a.length < 3 ? s : a[0] + (a.length > 1 ? ' +' + (a.length - 1) : ''); };
  const tagSize = (W, H) => clampN(Math.min(H * 0.026, W * 0.038), 13, 26);
  /* The sentence stands on a drawing board with an empty place before some of its words. The artist's cursor carries each
     picture to its place as the word is sung, then drags a selection round the two. A line without a picture has its longest
     word selected. */
  function buildCursors(view) {
    const W = screenW(), H = screenH(), tag = tagSize(W, H);
    let whole = null;
    const { cur, toks, text: line, fx, em } = sentence(view, 'cursors', {
      w: 0.74, size: [0.112, 0.098], foot: tag,
      prepare: ({ cur: c, toks: all, text }) => { c.style.setProperty('--foot', px(tag * 1.7)); if (text && !pictures(all, text)) whole = alone(all); },   // --foot: room under each row for the arrow and its name
      dress: (t) => { if (!t.pic) return null; const s = el('span', 'cu-s'); s.append(el('i', 'cu-d'), icon(t.pic.id, 'cu-p')); return s; },
    });
    if (!line) return;
    const picks = toks.filter((t) => t.pic || t === whole), S = stage.getBoundingClientRect(), pad = em * 0.12;
    if (!picks.length) { if (fx) toks.forEach((t) => turn(t.el, 'var(--unlit)', 'var(--fg)', t.at, fx.start)); return; }
    picks.forEach((t) => {   // the selection: a thin frame with a handle at each corner
      const host = t.obj ? t.obj.parentElement : t.el, r = boxIn(host, S);
      t.f = hide(el('i', 'cu-f'));
      t.r = r; t.c = t.obj ? boxIn(t.obj, S) : null;
      host.classList.add('cu-g'); host.append(t.f);
      t.spot = { x: Math.min(r.r + pad, W - tag * 1.5), y: Math.min(r.b + pad * 0.2, H - tag * 2.2) };
    });
    const put = (p, k = 1) => `translate(${px(p.x)}, ${px(p.y)}) scale(${k})`, ink = 'var(--c1)', h = pointer(allArtists()), [, right, left] = h.children;
    h.style.fontSize = px(tag); h.style.setProperty('--tag', px(Math.min(tag * 14, W / 2 - tag * 1.6 - 8)));   // under half the screen, so that it fits on one side or the other
    stage.append(h);
    const wide = h.offsetWidth, end = picks[picks.length - 1];
    picks.forEach((t) => { t.left = t.spot.x + wide > W - 8; });
    if (!fx) {   // still: the pictures in their places and the last of them selected
      toks.forEach((t) => { if (t.obj) t.obj.firstChild.remove(); });
      end.f.style.opacity = 1; end.el.style.color = ink;
      h.style.transform = put(end.spot); (end.left ? right : left).remove();
      return;
    }
    const from = follows('cursors', view)?.rest || { x: W * 0.86, y: H * 0.9 }, path = [], tags = [[], []];
    keep('cursors', view, { rest: end.spot });
    toks.forEach((t) => { if (!t.f) turn(t.el, 'var(--unlit)', 'var(--fg)', t.at, fx.start); });
    picks.forEach((t, n) => {
      const prev = n ? picks[n - 1].spot : from, free = n ? picks[n - 1].done + 30 : 0, next = picks[n + 1];
      const go = Math.min(fx.dur - 3, Math.max(free, t.at - 340)), land = Math.min(fx.dur - 2, Math.max(go + 120, t.at + 90)), done = t.done = land + Math.max(1, Math.min(190, (next ? next.at : fx.dur - 60) - land)), off = next ? Math.min(fx.dur, Math.max(done + 30, next.at - 340)) : null, ends = (at) => Math.min(fx.dur, at);
      const hold = t.c ? { x: (t.c.l + t.c.r) / 2 + em * 0.2, y: (t.c.t + t.c.b) / 2 + em * 0.2 } : { x: t.r.l - pad, y: t.r.t };   // where the arrow holds a picture: a little below its middle
      path.push({ at: go, transform: put(prev), easing: 'cubic-bezier(0.45, 0, 0.2, 1)' }, { at: land, transform: put(hold, 0.92), easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }, { at: done, transform: put(t.spot) });
      if (t.c) {
        const p = t.obj.lastChild, dx = prev.x - hold.x, dy = prev.y - hold.y;
        track(p, [{ at: go, opacity: 0, transform: `translate(${px(dx)}, ${px(dy)}) scale(1.16)`, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' }, { at: go + (land - go) * 0.3, opacity: 1 }, { at: land, opacity: 1, transform: 'translate(0px, 0px) scale(1.16)', easing: EASE }, { at: done, opacity: 1, transform: 'translate(0px, 0px) scale(1)' }], fx.start);
        timeline.add(t.obj.firstChild, [{ opacity: 1 }, { opacity: 0 }], { delay: land, duration: Math.max(1, Math.min(90, fx.dur - land)) }, fx.start);
      }
      const f = [{ at: land, opacity: 0, transform: 'scale(0.4)', easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }, { at: land + 1, opacity: 1 }, { at: done, opacity: 1, transform: 'none' }];
      if (off !== null) f.push({ at: off, opacity: 1, transform: 'none' }, { at: ends(off + 90), opacity: 0, transform: 'none' });
      track(t.f, f, fx.start);
      turn(t.el, 'var(--unlit)', ink, t.at, fx.start);
      if (off !== null) turn(t.el, ink, 'var(--fg)', off, fx.start, true);
      tags.forEach((g, k) => { const on = t.left === !!k ? 1 : 0; g.push({ at: done, opacity: 0 }, { at: ends(done + 90), opacity: on }); if (off !== null) g.push({ at: off, opacity: on }, { at: ends(off + 90), opacity: 0 }); });   // the name is put away while the arrow crosses the words
    });
    track(h, path, fx.start);
    tags.forEach((g, k) => { const b = k ? left : right; if (g.some((q) => q.opacity)) track(b, g, fx.start); else b.remove(); });
  }

  /* ---------- Capsules ---------- */
  function buildCapsules(view) {
    const { cur, toks, text: line, rtl, fx } = begin(view, 'capsules'), g = room(0.86, 0.78);
    /* Up to three words with a picture get a capsule before them, not next to each other; a line without one has its longest
       word written in a capsule instead. */
    let n = 0, near = -9;
    if (line && LATIN.test(line)) toks.forEach((t, i) => { const p = i - near > 2 && n < 3 && !t.back ? pictureFor(t.text, true) : null; if (p) { t.pic = p; near = i; n++; } });
    toks.forEach((t, i) => {
      if (i && !t.glue) cur.append(' ');
      if (t.pic) { t.cap = hide(el('span', 'cp-c')); t.cap.append(icon(t.pic.id, 'cp-ico')); }
      t.el = el('span', 's4-w', t.text);
      if (t.cap) { const w = el('span', 'cp-w'); w.append(t.cap, t.el); cur.append(w); } else cur.append(t.el);
    });
    let c = [...line].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 3;   // the colours take turns, from a place set by the line
    toks.forEach((t) => { if (t.cap) t.cap.style.setProperty('--k', `var(--k${c++ % 3})`); });
    const whole = line && !n ? longest(toks) : null;
    if (whole) { whole.el.classList.add('cp-in'); whole.el.style.setProperty('--k', `var(--k${c % 3})`); }
    markBacking('capsules');
    cur.style.maxWidth = px(g.bw);
    fillFit(cur, g.bw, g.bh, Math.min(g.H * 0.2, g.W * 0.16) * currentScale * fontFit() * (line ? 1 : 0.5), 15);
    cur.style.top = px(g.mid);
    if (!line || !fx) return;
    // Before its capsule opens, a row is closed up: what stands left of it is half its width further right, and the rest further left.
    const S = stage.getBoundingClientRect(), at = toks.map((t) => boxIn(t.el, S)), caps = toks.map((t) => (t.cap ? boxIn(t.cap, S) : null)), em = parseFloat(getComputedStyle(cur).fontSize);
    const sameRow = (a, b) => Math.abs((a.t + a.b) / 2 - (b.t + b.b) / 2) < em * 0.5;
    toks.forEach((t, i) => {
      const steps = toks.map((q, j) => (q.cap && sameRow(at[i], caps[j]) ? { q, by: ((caps[j].w + em * 0.1) / 2) * (j > i ? 1 : -1) * (rtl ? -1 : 1) } : null)).filter(Boolean);
      if (steps.length) {
        let x = steps.reduce((s, a) => s + a.by, 0);
        const f = [];
        for (const { q, by } of steps) { f.push({ at: q.at, transform: `translateX(${px(x)})`, easing: 'cubic-bezier(0.25, 1.1, 0.35, 1)' }); x -= by; f.push({ at: q.at + clamped(q, 340), transform: `translateX(${px(x)})` }); }
        for (let k = 1; k < f.length; k++) f[k].at = Math.max(f[k].at, f[k - 1].at);
        track(t.el, f, fx.start);
      }
      if (t.cap) {
        const T = clamped(t, 380);
        timeline.add(t.cap, [{ opacity: 0, transform: 'scale(0.1, 0.5)' }, { opacity: 1, transform: 'scale(1.06, 1.03)', offset: 0.66 }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: T, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' }, fx.start);
        timeline.add(t.cap.firstChild, [{ opacity: 0, transform: 'translateX(-0.5em) rotate(-30deg)' }, { opacity: 1, transform: 'none' }], { delay: t.at + T * 0.3, duration: T * 0.7, easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' }, fx.start);
      }
      if (t === whole) {
        const bg = hide(el('i', 'cp-bg'));
        t.el.classList.add('live'); t.el.prepend(bg);
        timeline.add(bg, [{ opacity: 0, transform: 'scale(0.7, 0.5)' }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: clamped(t, 300), easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' }, fx.start);
        turn(t.el, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start);
      } else turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
    });
  }

  /* ---------- Autofocus ---------- */
  /* It hunts for a moment, as a lens does: sharp, a little past, sharp. */
  const hunt = (at, T) => ({
    sharp: [{ at, opacity: 0 }, { at: at + T * 0.5, opacity: 0.95 }, { at: at + T * 0.72, opacity: 0.6 }, { at: at + T, opacity: 1 }],
    soft: [{ at, opacity: 1 }, { at: at + T * 0.5, opacity: 0.1 }, { at: at + T * 0.72, opacity: 0.5 }, { at: at + T, opacity: 0 }],
    marks: [{ at, opacity: 0, transform: 'scale(1.08, 1.24)', easing: EASE }, { at: at + T, opacity: 1, transform: 'none' }],
  });
  /* Nine discs, clear of the words and of the time, so no letter loses contrast on them. Placed by the line's own words: a
     chorus has the same ones each time. */
  function discs(seed, W, H, clear, wide) {
    const u = Math.min(H, W * 1.1), out = [];
    for (let k = 0; out.length < 9 && k < 240; k++) {
      const at = (n) => hash(seed, k * 4 + n), r = u * (0.08 + at(0) * (wide ? 0.34 : 0.24)) / 2, x = at(1) * W, y = at(2) * H;
      if (clear.some((b) => Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) < r * 1.04)) continue;
      const o = 0.16 + at(3) * 0.26;
      out.push({ x, y, r, c: '--b' + (out.length % 4), in: 33 * o, rim: 53 * o });   // a lens draws a point of light as a disc, a little brighter at its rim
    }
    return out;
  }
  function cityLights(seed, words, wide) {   // one layer, painted once
    const S = stage.getBoundingClientRect(), light = el('i', 's4-back'), clear = [...words, $('now')?.lastElementChild].filter(Boolean).map((e) => boxIn(e, S));
    light.style.background = discs(seed, screenW(), screenH(), clear, wide).map(({ x, y, r, c, in: a, rim }) => {
      const mix = (n) => `color-mix(in oklab, var(${c}) ${n.toFixed(1)}%, transparent)`;
      return `radial-gradient(closest-side, ${mix(a)} 78%, ${mix(rim)} 90%, transparent) ${px(x - r)} ${px(y - r)} / ${px(r * 2)} ${px(r * 2)} no-repeat`;
    }).join(', ');
    return light;
  }
  function openFocus(view, { title, by, fx }) {
    const { cur } = begin(view, 'autofocus'), g = room(0.86, 0.62), lead = 1.16;
    cur.classList.remove('idle'); cur.classList.add('opening');
    const e = el('div', 'af-p af-title'), sharp = el('span', 'af-s'), soft = hide(el('span', 'af-o')), marks = hide(el('i', 'af-b')), who = el('div', 'af-by', by);
    e.append(sharp); cur.append(e, who);
    const { rows } = titleRows(e, title, { cap: Math.min(g.H * 0.19, g.W * 0.2) * currentScale * fontFit(), bw: g.bw, bh: g.bh, lead, side: 0.7 });
    rows.forEach((r, i) => { const o = el('i'); o.dataset.t = r; soft.append(o); if (i) sharp.append(' '); sharp.append(el('span', 'af-r', r)); });
    e.append(soft, marks);
    who.style.maxWidth = px(g.bw);
    const h = e.offsetHeight, gap = Math.max(18, h * 0.16 / rows.length + g.H * 0.02), all = h + (by ? gap + who.offsetHeight : 0);
    e.style.top = px(g.mid - all / 2); who.style.top = px(g.mid - all / 2 + h + gap);
    lightBehind('autofocus', view, cityLights(seedOf(title), by ? [e, who] : [e], true), fx);
    if (!fx) { soft.style.visibility = 'hidden'; return; }
    const T = fx.ms(1100), k = hunt(0, T);
    track(sharp, k.sharp, fx.start); track(soft, k.soft, fx.start); track(marks, k.marks, fx.start);
    turn(marks, 'var(--fg)', 'var(--acc)', T, fx.start);
    timeline.add(who, [{ opacity: 0 }, { opacity: 1 }], { delay: T * 0.8, duration: 500 }, fx.start);
  }
  /* One to four phrases, a row each, all of one size: as large as they fit, so a short line is a close-up. A camera has one of
     them sharp at a time; a picture comes up with its word. Behind them the lights of a city, far out of focus. */
  function buildFocus4(view) {
    const shot = opening(view);
    if (shot) { openFocus(view, shot); return; }
    const { cur, toks, text: line, fx } = begin(view, 'autofocus'), g = room(0.86, 0.78), tall = isPortrait();
    const parts = line ? split(toks, { target: tall ? 12 : 18, max: tall ? 18 : 28, most: 4, runs: fx ? Math.min(tall ? 6 : 4, Math.max(1, Math.floor(toks[toks.length - 1].at / 420) + 1)) : 4 }) : [toks];   // untimed lyrics have no times to count from
    if (line) pictures(toks, line);
    const list = parts.map((p, i) => {
      const e = el('div', 'af-p'), sharp = el('span', 'af-s');
      p.forEach((t, k) => {
        if (k && !t.glue) sharp.append(' ');
        t.el = el('span', 's4-w', t.text);
        if (t.pic) { t.obj = hide(icon(t.pic.id, 'af-i')); sharp.append(t.obj); }
        sharp.append(t.el);
      });
      if (i) cur.append(' ');
      e.append(sharp);
      e.style.fontSize = '100px';
      cur.append(e);
      return { e, sharp, p };
    });
    markBacking('autofocus');
    let w = list.map((q) => q.e.getBoundingClientRect().width / 100);
    const k = list.length, lead = 1.3, air = 0.34;
    let z = Math.min(Math.min(g.H * 0.115, g.W * 0.1) * currentScale * fontFit() * (line ? 2.1 : 0.7), g.bw / (Math.max(...w) + 0.5), g.bh / (k * (lead + air) - air));
    list.forEach((q) => { q.e.style.fontSize = px(z); });
    w = list.map((q) => q.e.getBoundingClientRect().width / z);   // again at its own size: some fonts are wider when they are small
    z = Math.min(z, g.bw / (Math.max(...w) + 0.5));
    const step = (lead + air) * z, y0 = g.mid - (step * k - air * z) / 2;
    list.forEach((q, i) => Object.assign(q.e.style, { fontSize: px(z), left: px((g.W - w[i] * z) / 2), top: px(y0 + i * step), height: px(lead * z) }));
    lightBehind('autofocus', view, cityLights(seedOf(line || '♪'), list.map((q) => q.e), !line), fx);
    if (!line) return;
    list.forEach((q) => {
      // The phrase out of focus: its words again as their own shadow, drawn by CSS from data-t, and its pictures blurred.
      q.soft = hide(el('span', 'af-o'));
      q.p.forEach((t, i) => { if (i && !t.glue) q.soft.append(' '); if (t.pic) q.soft.append(icon(t.pic.id, 'af-i')); const s = el('i', t.el.querySelector('.bv') ? 'bv' : ''); s.dataset.t = t.text; q.soft.append(s); });
      q.b = hide(el('i', 'af-b'));
      q.e.append(q.soft, q.b);
    });
    if (!fx) { list.forEach((q, i) => { if (i) q.b.style.visibility = 'hidden'; q.soft.style.visibility = 'hidden'; }); toks.forEach((t) => { if (t.obj) t.obj.style.color = 'var(--acc)'; }); return; }
    list.forEach((q, i) => {
      const at = q.p[0].at, next = i + 1 < k ? list[i + 1].p[0].at : null, T = Math.max(1, Math.min(300, (next ?? fx.dur) - at)), from = i ? at : 0, off = next !== null ? Math.max(from + T, next - 40) : null;
      const { sharp, soft, marks } = hunt(from, T);
      if (off !== null) {
        const E = Math.max(1, Math.min(320, fx.dur - off));
        sharp.push({ at: off, opacity: 1 }, { at: off + E, opacity: 0.12 }); soft.push({ at: off, opacity: 0 }, { at: off + E, opacity: 0.9 });
        marks.push({ at: off, opacity: 1, transform: 'none' }, { at: off + E * 0.4, opacity: 0, transform: 'none' });
        turn(q.soft, 'var(--unlit)', 'var(--ctx)', off, fx.start);
      }
      track(q.sharp, sharp, fx.start); track(q.soft, soft, fx.start); track(q.b, marks, fx.start);
      turn(q.b, 'var(--fg)', 'var(--acc)', from + T, fx.start);   // white while it looks, the accent once it has it
      q.p.forEach((t) => {
        turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
        if (!t.obj) return;
        turn(t.obj, 'var(--unlit)', 'var(--acc)', t.at, fx.start);
        timeline.add(t.obj, [{ transform: 'none', easing: 'ease-out' }, { transform: 'scale(1.3)', offset: 0.35, easing: 'ease-in-out' }, { transform: 'none' }], { delay: t.at, duration: clamped(t, 340) }, fx.start);
      });
    });
  }

  /* ---------- Gallery ---------- */
  /* Spotify's rules for a cover hold here as in Cover: whole, still, 4 to 8 px corners, nothing on it. The frame stands
     round it, clear of its edges. Beside it the words, with small framed pictures among them. They hang crooked and in the dark;
     as its word is sung, each swings straight and its light comes on. A line without a picture has its longest word framed. */
  function buildGallery(view) {
    const { cur, toks, text: line, fx } = begin(view, 'gallery'), { lines, idx } = view, W = screenW(), H = screenH(), tall = isPortrait();
    cur.remove();
    const url = coverOf(player.item), has = !!url && !artFailed.has(url) && Math.min(W, H) >= 340;
    const side = has ? Math.round(tall ? Math.min(W * 0.56, H * 0.32) : Math.min(H * 0.54, W * 0.34)) : 0, box = el('div', 'ga'), wall = el('div', 'ga-wall');
    if (has) {
      const frame = hide(el('div', 'ga-frame'));
      frame.style.setProperty('--side', side + 'px');
      frame.append(coverImage(url));
      box.append(frame);
      box.style.setProperty('--lx', tall ? '50%' : px(W * 0.07 + side * 0.62));
      box.style.setProperty('--ly', tall ? px(H * 0.1 + side * 0.5) : '46%');
    }
    // The label: artist, title, year, and which line of the song this is.
    const label = hide(el('div', 'ga-label')), item = player.item, year = /^\d{4}/.exec(item?.album?.release_date || '')?.[0], said = lines.filter((l) => l.text).length, now = lines.slice(0, idx + 1).filter((l) => l.text).length;
    label.append(el('b', '', (item?.artists || []).map((a) => a.name).join(', ') || 'Unknown artist'), el('span', '', ''), el('small', '', `${now ? `Line ${now} of ${said}` : `${said} lines`}`));
    label.children[1].append(el('i', '', item?.name || ''), year ? ', ' + year : '');
    const whole = line && !pictures(toks, line) ? alone(toks) : null;
    toks.forEach((t, i) => {
      if (i && !t.glue) cur.append(' ');
      t.el = el('span', 's4-w', t.text);
      if (t.pic) {
        const group = el('span', 'ga-g'), lit = el('i', 'ga-on');
        t.obj = hide(el('span', 'ga-p')); lit.append(icon(t.pic.id, 'ga-ico')); t.obj.append(icon(t.pic.id, 'ga-ico'), lit);
        group.append(t.obj, t.el); cur.append(group);
      } else {
        if (t === whole) { t.el.classList.add('ga-in'); t.obj = hide(el('i', 'ga-bg')); t.el.prepend(t.obj); }
        cur.append(t.el);
      }
    });
    markBacking('gallery');
    wall.append(cur, label);
    box.append(wall);
    stage.prepend(hide(el('div', 'ga-light')));
    stage.append(box);
    stage.firstChild.style.cssText = `--lx:${box.style.getPropertyValue('--lx') || '50%'};--ly:${box.style.getPropertyValue('--ly') || '40%'}`;
    const cap = Math.min(H * (tall ? 0.072 : 0.108), W * (tall ? 0.1 : 0.062)) * currentScale * fontFit() * (line ? 1 : 0.6), lh = clampN(cap * 0.22, 13, 24);
    label.style.fontSize = px(lh);
    fillFit(cur, cur.clientWidth, H - 76 - 28 - label.offsetHeight - lh * 2.4 - (tall ? side + H * 0.1 : 0), cap, 16);
    if (!line) return;
    if (!fx) { if (whole) whole.el.style.color = 'var(--card-ink)'; return; }
    timeline.add(cur, [{ opacity: 0 }, { opacity: 1 }], { duration: fx.ms(320), easing: 'ease-out' }, fx.start);
    toks.forEach((t, i) => {
      if (t === whole) turn(t.el, 'var(--unlit)', 'var(--card-ink)', t.at, fx.start);
      else { turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); if (i + 1 < toks.length) turn(t.el, 'var(--cur)', 'var(--fg)', toks[i + 1].at, fx.start, true); }
      if (!t.obj) return;
      if (t === whole) { timeline.add(t.obj, [{ opacity: 0, transform: 'scale(1.12, 1.3)' }, { opacity: 1, transform: 'none' }], { delay: t.at, duration: clamped(t, 260), easing: EASE }, fx.start); return; }
      const T = Math.max(1, Math.min(1000, fx.dur - t.at)), way = hash(i, 5) > 0.5 ? 1 : -1, r = (d) => `rotate(${(d * way).toFixed(1)}deg)`;
      timeline.add(t.obj, [{ transform: r(-6), easing: 'ease-in-out' }, { transform: r(7), offset: 0.26, easing: 'ease-in-out' }, { transform: r(-4), offset: 0.52, easing: 'ease-in-out' }, { transform: r(2), offset: 0.77, easing: 'ease-in-out' }, { transform: r(0) }], { delay: t.at, duration: T }, fx.start);
      timeline.add(t.obj.lastChild, [{ opacity: 0 }, { opacity: 1 }], { delay: t.at, duration: clamped(t, 160) }, fx.start);
    });
  }

  /* ---------- Shop signs ---------- */
  /* The street at night: one sign a line, a picture and its word, off until the word is sung; then it lights the dark round
     it and the ground below. The longest word that has a picture is the sign; in a line without one, a word that says something,
     and in a line of small words nothing. Kinds of sign and their colours take turns from a place set by the line's own words,
     so a chorus is the same street each time. */
  const signOf = (line) => { const n = seedOf(line); return { kind: ['box', 'neon'][n % 2], k: 1 + (n % 3) }; };
  /* What a sign throws on the dark behind the words. Drawn after they are laid out, so it takes no room among them. */
  function signLight(sign, c) {
    const r = boxIn(sign, stage.getBoundingClientRect()), z = parseFloat(getComputedStyle(sign).fontSize), light = el('i', 's4-back sh-light');
    for (const [k, v] of Object.entries({ '--c': c, '--x': px((r.l + r.r) / 2), '--y': px((r.t + r.b) / 2), '--rx': px(r.w / 2 + 3.6 * z), '--ry': px((r.b - r.t) / 2 + 2.9 * z) })) light.style.setProperty(k, v);
    return light;
  }
  /* A tube catches: on, a dip, on. One dip, and never the whole screen. */
  function strike(sign, light, at, T, fx) {
    const on = [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0.7, offset: 0.36 }, { opacity: 1, offset: 0.62 }, { opacity: 1 }];
    timeline.add(sign.on, on, { delay: at, duration: T }, fx.start);
    timeline.add(light, on, { delay: at, duration: T }, fx.start);
    turn(sign.off, 'var(--unlit)', 'var(--lit)', at + T * 0.62, fx.start);   // the letters beneath, in case an edge of them shows
  }
  /* The same rows, written larger: a short line is a close-up. A little above the middle, over its light on the ground. */
  function closeUp(cur, g, { most, w, h }) {
    const r = cur.getBoundingClientRect(), tall = g.bottom - g.top, k = clampN(Math.min((g.W * w) / r.width, (tall * h) / r.height), Math.min(1, (tall * 0.96) / r.height), most), high = r.height * k;
    cur.style.maxWidth = px(parseFloat(cur.style.maxWidth) * k + 2);
    cur.style.fontSize = px(parseFloat(cur.style.fontSize) * k);
    cur.style.top = px(g.top + Math.max(high / 2 + Math.min((tall - high) / 2, tall * 0.03), tall * 0.42));
  }
  function openSigns(view, { title, by, fx }) {
    const { cur } = begin(view, 'shopsigns'), g = room(0.84, 0.56), lead = 1.16, sign = el('span', 'sh-w sh-title'), off = el('span', 'sh-off'), on = hide(el('span', 'sh-on')), who = el('div', 'sh-by', by), c = 'var(--s1)';
    cur.classList.remove('idle'); cur.classList.add('opening');
    sign.dataset.sign = 'neon'; sign.style.setProperty('--c', c);
    sign.append(off, on); cur.append(sign, who);
    const { rows } = titleRows(off, title, { cap: Math.min(g.H * 0.18, g.W * 0.2) * currentScale * fontFit(), bw: g.bw, bh: g.bh, lead, side: 0.8 });
    sign.style.fontSize = off.style.fontSize; off.style.fontSize = '';
    rows.forEach((r, i) => { const o = el('i'); o.dataset.t = r; on.append(o); if (i) off.append(' '); off.append(el('span', 'sh-r', r)); });
    cur.style.maxWidth = 'none'; who.style.maxWidth = px(g.bw);
    cur.style.top = px(g.top + (g.bottom - g.top) * 0.46);
    const light = signLight(sign, c);
    lightBehind('shopsigns', view, light, fx);
    if (fx) strike({ on, off }, light, 260, fx.ms(620), fx); else off.style.color = 'var(--lit)';
  }
  function buildSigns(view) {
    const shot = opening(view);
    if (shot) { openSigns(view, shot); return; }
    let one = null, s = null;
    const { cur, g, toks, text: line, fx } = sentence(view, 'shopsigns', {
      w: 0.76, size: [0.115, 0.1],
      prepare: ({ toks: all, text }) => {
        if (!text) return;
        pictures(all, text);
        const own = all.filter((t) => t.pic);
        one = own.length ? longest(own) : matters(all); s = signOf(text);
        own.forEach((t) => { if (t !== one) t.pic = null; });
      },
      word: (t) => {
        if (t !== one) return null;
        const w = el('span', 's5-w sh-w'), fill = (cls) => { const e = el('span', cls); if (t.pic) e.append(hide(icon(t.pic.id, 'sh-ico'))); return e; };
        w.dataset.sign = s.kind; w.style.setProperty('--c', `var(--s${s.k})`);
        t.off = fill('sh-off'); t.off.append(t.text);
        t.on = hide(fill('sh-on')); t.on.append(el('i')); t.on.lastChild.dataset.t = t.text;
        w.append(t.off, t.on);
        return w;
      },
    });
    if (!line) return;
    closeUp(cur, g, { most: 2, w: 0.8, h: 0.56 });
    const light = one ? signLight(one.el, `var(--s${s.k})`) : el('i', 's4-back');
    lightBehind('shopsigns', view, light, fx);
    if (!fx) { if (one) one.off.style.color = 'var(--lit)'; return; }
    toks.forEach((t) => {
      if (t !== one) { turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start); return; }
      const T = clamped(t, 260);
      strike(t, light, t.at, T, fx);
      timeline.add(t.el, [{ transform: 'none' }, { transform: 'scale(1.045)', offset: 0.5 }, { transform: 'none' }], { delay: t.at, duration: Math.max(1, Math.min(360, T * 1.6, fx.dur - t.at)), easing: 'ease-out' }, fx.start);
    });
  }

  /* ---------- Lyric cards (drawn by share.js, see special5.js) ---------- */
  const wider = (some, whole) => (x, st, w, z) => { const c = st.plan.get(w); return x.measureText(w).width + (c ? (c.id ? some : whole) * z : 0); };
  const picsOnly = (lines) => cardPlan(lines, false);
  const lastPick = (o) => { let hit = null; eachWord(o, (q, r) => { if (o.st.plan.has(q.word)) hit = { q, r }; }); return hit || { q: o.end.words[o.end.words.length - 1], r: o.end }; };
  const corners = (x, l, t, r, b, z) => { x.beginPath(); for (const [X, Y, i, j] of [[l, t, 1, 1], [r, t, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) { x.moveTo(X + i * z, Y); x.lineTo(X, Y); x.lineTo(X, Y + j * z); } x.stroke(); };
  const cards = {
    suggested: {
      scene: 'card', align: 'left', lead: 1.24, maxEm: 0.09, room: [1.55, 0.45, 0.45], prep: picsOnly,
      draw(o) {
        const { x, st, p, v, cap, area, end, rows, fg } = o, wide = area.w, t = rows[0].top - 0.4 * p, h = o.bottom + 0.4 * p - t, mid = rows[0].bl - cap / 2, acc = v('--acc', '#B9A2FF'), z = 1.12 * p, pic = [...st.plan.values()].pop();
        x.fillStyle = v('--field', '#1D1B27'); o.roundRect(x, area.l, t, wide, h, Math.min(0.72 * p, h / 2)); x.fill(); x.strokeStyle = o.mix(fg, 16, 'transparent'); x.lineWidth = 2; x.stroke();
        x.fillStyle = o.mix(acc, 20, o.bg); o.roundRect(x, area.l + 0.26 * p, mid - z / 2, z, z, 0.3 * p); x.fill();
        if (pic) o.picture(pic.id, area.l + 0.26 * p + z / 2, mid, 0.76 * p, acc); else o.path(GLASS.d, area.l + 0.26 * p + z / 2 - 0.35 * p, mid - 0.35 * p, 0.7 * p, 24, null, acc);
        o.path(CROSS.d, area.l + wide - 0.95 * p, mid - 0.3 * p, 0.6 * p, 24, null, v('--ctx', fg));
        o.say(); x.fillStyle = acc; x.fillRect(Math.min(end.l + end.w + 0.04 * p, area.l + wide - 0.2 * p), end.bl - cap * 1.18, Math.max(3, 0.05 * p), cap * 1.4);
      },
    },
    cursors: {
      scene: 'cursor', lead: 1.5, maxEm: 0.12, room: [0.2, 0.2, 0.7], prep: (lines) => cardPlan(lines), width: wider(1.06, 0),
      draw(o) {   // the last picture and its word are selected
        const { x, st, p, v, cap, W, fg } = o, c = v('--c1', '#FF8A5C'), { q, r } = lastPick(o), a = 0.1 * p, up = Math.max(cap / 2 + 0.24 * p, 0.56 * p), mid = r.bl - cap / 2, box = [q.l - a, mid - up, q.w + a * 2, up * 2], g = Math.max(12, 0.11 * p), z = Math.max(26, 0.26 * p);
        x.fillStyle = o.mix(c, 9, 'transparent'); x.fillRect(...box); x.strokeStyle = c; x.lineWidth = Math.max(3, 0.03 * p); x.strokeRect(...box);
        x.fillStyle = c; for (const X of [box[0], box[0] + box[2]]) for (const Y of [box[1], box[1] + box[3]]) x.fillRect(X - g / 2, Y - g / 2, g, g);
        o.setFont(x, st.font, p);
        eachWord(o, (w, row) => { const d = st.plan.get(w.word); if (d?.id) o.picture(d.id, w.l + 0.46 * p, row.bl - cap / 2, 0.86 * p, c); x.fillStyle = w === q ? c : fg; x.fillText(w.word, w.l + (d?.id ? 1.06 * p : 0), row.bl); });
        o.UI(z, 650); const name = o.cut(o.spec.artist, W * 0.4), nw = o.widthOf(x, name) + z * 1.2, X = Math.min(box[0] + box[2] + 4, W - z * 1.6), Y = box[1] + box[3] + 6, flip = X + z * 1.1 + nw > W - 24;
        x.save(); x.translate(X, Y); x.scale(z / 15, z / 15); const arrow = new Path2D(ARROW); x.strokeStyle = o.bg; x.lineWidth = 1.6; x.stroke(arrow); x.fillStyle = c; x.fill(arrow); x.restore();
        const L = flip ? X - nw - z * 0.1 : X + z * 1.05; x.fillStyle = c; o.roundRect(x, L, Y + z * 0.55, nw, z * 1.6, z * 0.8); x.fill(); x.fillStyle = v('--c1-ink', '#1F0C05'); x.textBaseline = 'middle'; x.fillText(name, L + z * 0.6, Y + z * 1.38); x.textBaseline = 'alphabetic';
      },
    },
    autofocus: {
      scene: 'card', lead: 1.5, maxEm: 0.12, room: [0.4, 0.2, 0.2], prep: picsOnly, width: wider(1.04, 0),
      ground({ x, W, H, v, mix, radial }) {   // the lights, round the words and clear of the credit: [across, down, size, strength, colour]
        const u = Math.min(W, H);
        for (const [X, Y, r, o, c] of [[0.09, 0.06, 0.13, 0.3, 0], [0.19, 0.12, 0.055, 0.42, 1], [0.8, 0.03, 0.17, 0.34, 1], [0.94, 0.13, 0.08, 0.26, 2], [0.985, 0.4, 0.05, 0.3, 0], [0.015, 0.56, 0.045, 0.34, 3], [0.95, 0.87, 0.16, 0.36, 0], [0.85, 0.965, 0.075, 0.3, 3]]) {
          const k = v('--b' + c, '#FFC24A'), at = (n) => mix(k, n * o, 'transparent');
          radial(x, W, H, X, Y, (r * u) / W, (r * u) / H, [[0, at(33)], [0.78, at(33)], [0.9, at(53)], [1, at(0)]]);
        }
      },
      draw(o) {   // the camera has the last row
        const { x, st, p, v, cur, cap, desc, end } = o, acc = v('--acc', '#FFD84A'), a = 0.26 * p;
        eachWord(o, (q, r) => { const c = st.plan.get(q.word); if (c) o.picture(c.id, q.l + 0.45 * p, r.bl - cap / 2, 0.86 * p, acc); x.fillStyle = cur; x.fillText(q.word, q.l + (c ? 1.04 * p : 0), r.bl); });
        x.strokeStyle = acc; x.lineWidth = Math.max(4, 0.045 * p); corners(x, end.l - a, end.bl - cap - a, end.l + end.w + a, end.bl + Math.max(desc * 0.8, a), 0.3 * p);
      },
    },
    gallery: {
      scene: 'wall', align: 'left', lead: 1.3, maxEm: 0.13, prep: (lines) => cardPlan(lines), width: wider(1.14, 0.36),
      draw(o) {
        const { x, st, p, v, cap, desc, bg, fg } = o, card = v('--card', '#EFE7DA'), ink = v('--card-ink', '#2A221A');
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), mid = r.bl - cap / 2;
          if (c?.id) {
            const z = 0.98 * p, t = mid - z / 2;
            x.save(); x.shadowColor = 'rgba(0, 0, 0, 0.45)'; x.shadowBlur = 0.12 * p; x.shadowOffsetY = 0.05 * p; x.fillStyle = o.mix(bg, 62, '#000000'); x.fillRect(q.l, t, z, z); x.restore();
            x.strokeStyle = o.mix(fg, 34, bg); x.lineWidth = Math.max(2, 0.025 * p); x.strokeRect(q.l, t, z, z);
            x.fillStyle = card; x.fillRect(q.l + 0.09 * p, t + 0.09 * p, z - 0.18 * p, z - 0.18 * p); o.picture(c.id, q.l + z / 2, mid, 0.62 * p, ink);
          } else if (c) { x.fillStyle = card; x.fillRect(q.l, r.bl - cap - 0.2 * p, q.w, cap + 0.2 * p + Math.max(desc * 0.9, 0.2 * p)); }
          x.fillStyle = c && !c.id ? ink : fg; x.fillText(q.word, q.l + (c ? (c.id ? 1.14 : 0.18) * p : 0), r.bl);
        });
      },
    },
    shopsigns: {
      scene: 'card', lead: 1.44, maxEm: 0.12,
      ground({ x, W, H, v, mix, radial }) { const c = v('--s1', '#FFD36B'), n = parseFloat(v('--lit-floor', '10%')); radial(x, W, H, 0.5, 1, 0.8, 0.42, [[0, mix(c, n * 1.4, 'transparent')], [1, mix(c, 0, 'transparent')]]); },   // the street in their light
      prep: (lines) => {   // a sign a line
        const m = new Map();
        lines.forEach((line) => { const t = cardWords(line); if (!t.length) return; pictures(t, line); const own = t.filter((q) => q.pic), one = own.length ? longest(own) : matters(t); if (one && !m.has(one.text)) m.set(one.text, { id: one.pic?.id, ...signOf(line) }); });
        if (!m.size) { const t = lines.flatMap(cardWords).filter((q) => !q.back); if (t.length) m.set(longest(t).text, signOf(lines[0])); }   // a card has at least one
        return m;
      },
      width: wider(1.58, 0.6),
      draw(o) {
        const { x, st, p, v, cur, cap, bg } = o, tube = v('--tube', '#FFFFFF'), near = parseFloat(v('--glow-near', '38%')), far = parseFloat(v('--glow-far', '50%')), done = new Set();
        eachWord(o, (q, r) => {
          const c = st.plan.get(q.word), mid = r.bl - cap / 2, h = 1.2 * p, t = mid - h / 2;
          if (!c) { x.fillStyle = cur; x.fillText(q.word, q.l, r.bl); return; }
          const k = v('--s' + c.k, '#FFD36B'), ink = c.kind === 'box' ? v('--s-ink', '#14100A') : o.mix(k, 58, tube);
          x.save(); x.shadowColor = o.mix(k, 42, 'transparent'); x.shadowBlur = 0.5 * p;
          if (c.kind === 'box') { x.fillStyle = k; o.roundRect(x, q.l, t, q.w, h, 0.22 * p); x.fill(); }
          else { x.fillStyle = o.mix(k, 9, bg); o.roundRect(x, q.l, t, q.w, h, 0.3 * p); x.fill(); x.strokeStyle = ink; x.lineWidth = 0.055 * p; x.stroke(); x.shadowColor = o.mix(k, near, 'transparent'); x.shadowBlur = 0.2 * p; }
          if (c.kind === 'box') x.shadowColor = 'transparent';
          if (c.id) o.picture(c.id, q.l + 0.74 * p, mid, 0.78 * p, ink);
          x.fillStyle = ink; x.fillText(q.word, q.l + (c.id ? 1.28 : 0.3) * p, r.bl); x.restore();
        });
      },
    },
  };

  window.spKit.fourth = { PLAY, strokes, opening, titleRows, lightBehind, matters };   // the first two for Voice note's lyric card (share.js)
  window.spKit.cards = { ...window.spKit.cards, ...cards };
  Object.assign(LAYOUTS, {
    lockscreen: buildLock, voicenote: buildVoice, suggested: buildSuggested, cursors: buildCursors, capsules: buildCapsules,
    autofocus: buildFocus4, gallery: buildGallery, shopsigns: buildSigns, source: window.spKit.source,
  });
  // The panel's tiles are made before this file runs: the pictures in these styles' previews.
  const art = (kind, fn) => document.querySelectorAll(`[data-pick-style="${kind}"] .c`).forEach((c) => { if (!c.querySelector('svg')) fn(c); });
  const beforeLast = (c, ...things) => c.lastElementChild?.before(...things);
  art('capsules', (c) => { const p = el('span', 'cp-c'); p.append(icon('cloud', 'cp-ico')); beforeLast(c, p, ' '); });
  art('source', (c) => { c.querySelector('.w')?.prepend(icon('music-notes', 'source-p')); });   // special2.js's
  art('cursors', (c) => { const w = c.lastElementChild; w?.prepend(icon('music-notes', 'cu-p')); });
  art('autofocus', (c) => { c.prepend(icon('lightbulb', 'af-i')); });
  art('suggested', (c) => { c.prepend(icon('music-notes', 'su-p')); });
  art('gallery', (c) => { const p = el('span', 'ga-p'), on = el('i', 'ga-on'); on.append(icon('music-notes', 'ga-ico')); p.append(on); c.prepend(p); });
  art('shopsigns', (c) => { c.lastElementChild?.prepend(icon('cloud', 'sh-ico')); });
  invalidate();   // in case a line was drawn before this file arrived
})();

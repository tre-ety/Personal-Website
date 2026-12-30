/* Lyrical: the Special styles (24 Dec 2026, Miguel: "Can you replicate this for Lyrical", "Make it as a "Special" Style"),
   each made after one of three screen recordings he sent of a desktop lyrics app:

   - Afterglow (first video): a line two or three words at a time. Letters blur in left to right, low then up into place;
     when the last word of a phrase lands, the phrase rises, shrinks and dims while the next one starts under it.
     A few nouns carry a small picture. The time and date at the top.
   - Late texts (second video): the lyrics as a text conversation. Bubbles push up from below, two lines to a side; each
     word swells up from small and settles when the next one comes. Now and then a bubble carries a map with a pin.
   - Rebus (third video): one or two rows in the cover's colour, centred again at each word, with a picture beside every
     word that has one, one key word selected as if with a mouse, and the letters dropping out at random at the end.

   Not copied: the light running round the screen's edge (built, then taken out: Miguel, 24 Dec, "remove this moving
   border animation"), the recordings' cover art that glitches to the beat (Spotify gives web apps no sound to follow, and its
   rules forbid animating a cover), Apple's maps and symbols, and place names made up for a lyric. A map card's caption is
   a place only when the lyric names one; else it is the point in the song.

   Reads lyrical.js's page globals (LAYOUTS, timeline, lineFx, wordStarts, ...) and WORD_ICONS (word-icons.js).
   The styles' names are in STYLES (lyrical.js) and their look is in index.html, as for every other style. */
(() => {
  'use strict';

  /* ---------- Small helpers ---------- */
  const SVG = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const svgEl = (tag, attrs) => { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

  const PICTURE = new Map();   // word: { id, extra: Rebus only, place }
  for (const [id, [base, extra, place]] of Object.entries(typeof WORD_ICONS === 'undefined' ? {} : WORD_ICONS)) {
    for (const w of base.split(' ')) if (w) PICTURE.set(w, { id, extra: false, place: !!place });
    for (const w of extra.split(' ')) if (w) PICTURE.set(w, { id, extra: true, place: false });
  }
  const bare = (w) => w.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/in'$/, 'ing');
  function pictureFor(word, all) {
    const own = Filipino.here() ? Filipino.picture(word) : undefined;   // null: looks like an English word and is not one ("'king")
    if (own === null) return null;
    const w = own || bare(word), p = PICTURE.get(w) || PICTURE.get(w.replace(/'s$/, '')) || PICTURE.get(w.replace(/in$/, 'ing'));   // "dancin", as some lyrics have it
    return p && (all || !p.extra) ? p : null;
  }
  function icon(id, cls = 'sp-ico') {   // in a span, because Chrome moves an <svg> on the main thread and a span on the GPU
    const s = svgEl('svg', { viewBox: '0 0 256 256', focusable: 'false' }), box = el('span', cls);
    s.append(svgEl('path', { d: WORD_ICONS[id][3] }));
    box.append(s);
    box.setAttribute('aria-hidden', 'true');
    return box;
  }

  /* ---------- A line as timed words ---------- */
  // Scripts whose letters join or stack are never split into letters; scripts without spaces are split into words.
  const JOINED = /[\u0590-\u08FF\u0900-\u109F\u1780-\u18AF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  const SPACELESS = /[\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]/;
  const WIDE = /[\u1100-\u11FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/;
  const wordSeg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
  const WEAK = new Set(("a an the of in on at to for from with by and but or if as so is it's i i'm i'll i've my your his her its our their " +
    "we you he she they that this than when").split(' '));
  function pieces(word) {   // a run of Chinese, Japanese or Thai as its words, closing marks kept with the word before
    if (!wordSeg || !SPACELESS.test(word) || graphemes(word).length < 5) return [word];
    const out = [];
    for (const { segment } of wordSeg.segment(word)) {
      if (out.length && !/[\p{L}\p{N}]/u.test(segment)) out[out.length - 1] += segment; else out.push(segment);
    }
    return out;
  }
  /* The words of line i: { text, at, next (ms from the line's start), glue (no space before), back (in brackets), n, wide }.
     They start over the first 85% of the line, but no slower than a slow singer's syllables (longestSung), so a short line
     before a long break is not dragged out; or at their own times, where the lyrics have them. */
  function wordsOf(view, i) {
    const v = i === view.idx ? view : { ...view, idx: i };
    const words = (view.lines[i]?.text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const { dur } = lineWindow(view.lines, i);
    const D = Math.max(1, Math.min(dur * 0.85, longestSung(words)));
    const at = wordStarts(words, D, v).map((t) => clampN(t, 0, Math.max(0, dur - 80)));
    const out = [];
    let open = false;
    words.forEach((w, k) => {
      const parts = pieces(w), end = Math.max(at[k] + 1, k + 1 < words.length ? at[k + 1] : Math.min(dur, Math.max(D, at[k] + 300)));
      const total = parts.reduce((n, p) => n + p.length, 0);
      let n = 0;
      parts.forEach((p, j) => {
        if (p.includes('(')) open = true;
        const g = graphemes(p).length;
        out.push({ text: p, glue: j > 0, back: open, n: g, wide: g * (WIDE.test(p) ? 1.8 : 1), at: at[k] + (end - at[k]) * (n / total) });
        n += p.length;
        if (p.includes(')')) open = false;
      });
      out[out.length - 1].next = end;
    });
    out.forEach((t, k) => { if (k + 1 < out.length) t.next = Math.max(t.at + 1, out[k + 1].at); });
    return out;
  }
  /* When the next line starts, from line i's start; null after the last line. */
  const untilNext = (lines, i) => (i + 1 < lines.length ? Math.max(1, lines[i + 1].t - lines[i].t) : null);
  /* Split words into runs of about `target` letters, at most `max` letters and `most` words where that is possible, and at
     most `runs` of them (fast lines). Breaks after a comma are liked, and after "the", "my" or "and" avoided (in Filipino also
     before the small words that follow theirs: "puso ko", my heart). */
  function split(toks, { target, max, most, runs, fil = Filipino.here() }) {
    const n = toks.length;
    if (n < 2) return n ? [toks] : [];
    const cost = (a, b) => {
      const seg = toks.slice(a, b);
      const len = seg.reduce((s, t) => s + t.wide + (t.glue ? 0 : 1) + (t.pic ? 2 : 0), -1);
      let c = (b - a === 1 && len < 8 ? 2 : 0) + ((len - target) / target) ** 2 * 6 + (len > max ? 30 + (len - max) ** 2 : 0) + Math.max(0, b - a - most) * 9;
      if (b < n) {
        const last = seg[seg.length - 1].text;
        if (/[,.;:!?\u2026)]$/.test(last)) c -= 4; else if (WEAK.has(bare(last)) || (fil && (Filipino.leads(last) || Filipino.trails(toks[b].text)))) c += 3;
      }
      return c;
    };
    const K = Math.min(n, Math.max(1, runs));
    const best = Array.from({ length: K + 1 }, () => new Array(n + 1).fill(Infinity)), from = best.map(() => new Array(n + 1).fill(0));
    best[0][0] = 0;
    for (let k = 1; k <= K; k++) for (let b = k; b <= n; b++) for (let a = k - 1; a < b; a++) {
      const c = best[k - 1][a] + cost(a, b);
      if (c < best[k][b]) { best[k][b] = c; from[k][b] = a; }
    }
    let k = 1;
    for (let j = 2; j <= K; j++) if (best[j][n] < best[k][n]) k = j;
    const out = [];
    for (let b = n; k > 0; b = from[k][b], k--) out.unshift(toks.slice(from[k][b], b));
    return out;
  }
  /* Put the words into `host` as spans of letters. Each word keeps its parts for the animations: t.word (the whole),
     t.ico, t.txt (its letters' box) and t.units (what lands one after the other). */
  function writeWords(host, toks) {
    toks.forEach((t, i) => {
      if (i && !t.glue) host.append(' ');
      t.word = el('span', 'sp-w');
      t.units = [];
      if (t.pic) { t.ico = icon(t.pic.id); t.word.append(t.ico); t.units.push(t.ico); }
      t.txt = el('span', 'sp-t');
      for (const g of JOINED.test(t.text) ? [t.text] : graphemes(t.text)) { const l = el('span', 'sp-l', g); t.txt.append(l); t.units.push(l); }
      t.word.append(t.txt);
      host.append(t.word);
    });
  }
  /* One animation from keyframes given by time (`at`, in ms from the line's start). Two animations of the same property on
     one element run on the main thread in Chrome, so whatever happens to an element is a single one. */
  function track(e, frames, origin) {
    const from = frames[0].at, T = Math.max(1, frames[frames.length - 1].at - from);
    let last = 0;
    const list = frames.map(({ at, ...f }) => { last = Math.max(last, clampN((at - from) / T, 0, 1)); return { ...f, offset: last }; });
    list[list.length - 1].offset = 1;
    timeline.add(e, list, { delay: from, duration: T }, origin);
  }
  // Blur is an animation of its own, as short as it can be: Chrome works it out on the main thread, frame by frame.
  const BLUR = [{ filter: 'blur(0.14em)' }, { filter: 'none' }];
  /* The same landing without the filter (Sleeve): a shadow of the letter, out of focus, comes first and fades as the letter
     itself sharpens on top of it. Only opacity and position change, which Chrome does off the main thread; and each of the
     three lasts the whole line, holding still before and after its moment, because every start and end of an animation is
     work for the main thread and a line has some hundred of them. */
  function hazy(u, f, delay, T, fx) {
    const lit = el('span', 'sp-lit'), soft = el('span', 'sp-soft'), rest = f[2].opacity, off = f.slice(3).map(({ at, opacity }) => ({ at, opacity }));   // off: dropping out
    const run = (e, frames) => track(e, [{ ...frames[0], at: 0, easing: 'linear' }, ...frames, { ...frames[frames.length - 1], at: Math.max(frames[frames.length - 1].at, fx.dur) }], fx.start);
    lit.append(...u.childNodes);   // a letter, or a small picture
    soft.append(...[...lit.childNodes].map((c) => c.cloneNode(true)));
    u.replaceChildren(lit, soft);
    run(u, f.map(({ opacity, ...k }) => k));
    run(lit, [{ at: delay, opacity: 0 }, { at: delay + T * 0.05, opacity: 0.12 }, { at: delay + T * 0.17, opacity: 0.85 }, { at: delay + T * 0.3, opacity: rest }, ...off]);
    run(soft, [{ at: delay, opacity: 0 }, { at: delay + T * 0.08, opacity: 0.6 }, { at: delay + T * 0.26, opacity: 0 }]);
  }
  /* A word landing: letter by letter, each from low, blurred and unseen to sharp (about a quarter of a second) and then
     slowly up into place, so a long word droops to the right and straightens. `rest` is how bright it stays. */
  function landWord(t, fx, end, rest = 1, exit = null, haze = false) {   // exit: ms at which each letter starts to drop out, and how long that takes
    const { step, landed } = landing(t), low = (k) => `translateY(${+(k * (t.dip ?? 1)).toFixed(3)}em)`;
    t.units.forEach((u, i) => {
      const delay = Math.min(t.at + i * step, end - 60), T = clampN(end - delay, 60, 860), soft = 'cubic-bezier(0.3, 0.6, 0.4, 1)';
      const f = [
        { at: delay, opacity: 0, transform: low(0.26), easing: soft },
        { at: delay + T * 0.3, opacity: 1, transform: low(0.11), easing: 'cubic-bezier(0.25, 0.7, 0.3, 1)' },
        { at: delay + T, opacity: rest, transform: 'translateY(0)' },
      ];
      if (exit) {
        const x = Math.max(exit(), delay + T);
        f.push({ at: x, opacity: rest, transform: 'translateY(0)' }, { at: Math.max(x + 1, Math.min(exit.end, x + exit.ms)), opacity: 0, transform: 'translateY(-0.12em)' });
      }
      if (haze) { hazy(u, f, delay, T, fx); return; }
      track(u, f, fx.start);
      timeline.add(u, BLUR, { delay, duration: T * 0.3, easing: soft }, fx.start);
    });
    t.landed = landed;
  }
  function landing(t) {   // from its letters and picture alone, so a word that has not been drawn has one too
    const units = (JOINED.test(t.text) ? 1 : t.n) + (t.pic ? 1 : 0), step = Math.min(38, ((t.next - t.at) * 0.7) / units);
    return { step, landed: t.at + units * step + 260 };
  }
  // Letters dropping out in no order: each call gives the next letter's moment, between `at` and `at` + `out`.
  function scatter(at, out) {
    let n = 0;
    return Object.assign(() => at + (((n++ * 7919 + 13) % 97) / 97) * out * 0.55, { ms: Math.max(1, out * 0.4), end: at + out });
  }

  /* ---------- Shared layout ---------- */
  const text = (view) => (view.idx >= 0 ? view.lines[view.idx].text : '');
  const moving = (view) => view.synced && !noMotion() && !behindDialog() && !view.reading && view.idx >= 0;
  /* The part of the screen under the clock (or the full-screen button), and the size the words are written at. */
  function room() {
    const H = screenH(), W = screenW();
    const c = clock.box.hidden ? null : clock.time.getBoundingClientRect(), s = $('screen').getBoundingClientRect();
    const top = c && c.height ? c.bottom - s.top + H * 0.02 : Math.min(80, H * 0.22), bottom = H * 0.95;
    const base = Math.min(W * 0.1, H * 0.115, (bottom - top) / 2.5) * Math.min(currentScale, 1.3) * fontFit();
    return { H, W, top, bottom, base: Math.max(16, base) };
  }
  /* The line at rest, for reduced motion, battery saver, untimed lyrics, reading ahead and before the first line: the
     whole line with its pictures, the lines before and after it dim. */
  function still(view, layout, all, after) {
    resetStage(layout);
    stage.dataset.still = 'yes';
    const { lines, idx } = view, g = room();
    const cur = currentEl(view);
    const before = lineEl(textOf(lines, idx - 1) || ' ', 'context');
    if (idx < 1) before.style.visibility = 'hidden';
    stage.style.paddingTop = g.top + 'px';
    stage.append(before, cur, nextEl(view));
    if (idx < 0 || !lines[idx].text) return null;
    const words = lines[idx].text.split(/\s+/).filter(Boolean).map((t) => ({ text: t, at: 0, next: 1, n: graphemes(t).length, back: /[()]/.test(t), pic: pictureFor(t, all) }));
    const sr = el('span', 'sr', lines[idx].text), vis = el('span', 'sp-vis');
    vis.setAttribute('aria-hidden', 'true');
    cur.textContent = '';
    writeWords(vis, words);
    cur.append(vis, sr);
    cur.dir = 'auto';
    after?.(words);
    cur.style.fontSize = g.base + 'px';
    fitHeight(cur, (g.bottom - g.top) * 0.5);
    keepWords(cur, 18);
    trimToFit(cur);
    return cur;
  }
  /* The box the phrases of the line being sung are drawn in: decoration, with the whole line beside it for screen readers. */
  function stageBox(view, layout) {
    resetStage(layout);
    const line = text(view);
    const box = el('div', 'line current sp-box' + (line ? '' : ' idle'));
    box.setAttribute('aria-hidden', 'true');
    if (MARKS.test(line)) box.classList.add('marks');
    stage.append(box, el('span', 'sr', line || '♪'));
    return box;
  }

  /* ---------- Afterglow ---------- */
  const RISEN = 0.87;   // the size of a phrase once it has moved up
  const DROP = 260;   // ms, at most, for the letters of a phrase of Sleeve to drop out
  const LINGER = 500;   // ms the last phrase stays into a break
  function phrases(view, i, pictures, mix) {
    const toks = wordsOf(view, i);
    if (!toks.length) return [];
    if (mix) allPictures(toks); else if (pictures) toks.forEach((t) => { t.pic = pictureFor(t.text, false); });
    const D = toks[toks.length - 1].at + 1;
    const out = split(toks, { target: 11, max: 17, most: 3, runs: Math.max(1, Math.floor(D / 420) + 1) });
    // one picture a phrase, on its last word that has one (rather a thing than one of Rebus's extras)
    out.forEach((p) => { const own = p.filter((t) => t.pic), last = own.filter((t) => !t.pic.extra).pop() || own.pop(); p.forEach((t) => { if (t !== last) t.pic = null; }); });
    return out;
  }
  /* When each phrase of a line goes up, and for how long: just after its last word starts to land, or (a long wait for the
     next phrase) just before that one comes. next: when that is; null at the end of the song. */
  function rises(list, gone, dur) {
    return list.map((toks, k) => {
      const last = toks[toks.length - 1].at, next = k + 1 < list.length ? list[k + 1][0].at : gone, wait = (next ?? dur) - last;
      const at = last + Math.max(Math.min(220, wait * 0.42), wait - 520);
      return { at, ms: clampN((next ?? dur) - at - 20, 40, 420), next };
    });
  }
  // Sleeve: when the phrase above goes, a little before phrase k comes up into its place.
  const parting = (list, up, k) => up[k].at - Math.min(150, (up[k].at - list[k][0].at) * 0.7);
  /* Sleeve: the word of a line to select, of those that stay long enough to be selected and then seen so. after: when the
     line's last phrase goes, in the next line. */
  function chosen(list, up, after) {
    if (list.flat().length < 2) return null;
    list.forEach((toks, k) => {
      const till = !up[k + 1] ? after : up[k + 1].next === null ? Infinity : parting(list, up, k + 1);
      toks.forEach((t) => { t.room = till - landing(t).landed > 340 + sweepMs(t); });
    });
    return keyWord(list.flat());
  }
  function buildAfterglow(view) {
    if (!moving(view)) { still(view, 'afterglow', false); return; }
    const box = stageBox(view, 'afterglow'), g = room();
    phraseFlow(view, box, { ...g, mid: g.H * 0.5 });
  }
  /* The movement itself, also half of Sleeve's (special2.js). box: the element the line's phrases are drawn in. g: its top and
     bottom, the middle the two places stand round, and `base`, the size of the letters, all in px from the box's top.
     pictures: small pictures beside a few nouns. dim: how faint a phrase gets before it leaves. rest: how bright a landed
     letter stays. mix: with Rebus's ways: its larger set of pictures, one word of the line selected, a phrase written from the
     middle sliding along to make room for its next word, and its letters dropping out in no order instead of blurring away.
     It blurs without the filter: see hazy(). */
  function phraseFlow(view, box, g, { pictures = true, dim = 0.62, rest = 0.9, mix = false } = {}) {
    const { lines, idx } = view;
    const dur = lineWindow(lines, idx).dur, fx = { start: lines[idx].t, dur }, gone = untilNext(lines, idx);
    const list = text(view) ? phrases(view, idx, pictures, mix) : [[{ text: '♪', at: 0, next: 400, n: 1 }]], ups = rises(list, gone, dur);
    // what is left of the line before, unless Medley drew that one in another style
    const same = (i) => (window.medleyAt?.(i) || shownStyle()) === shownStyle();
    const past = idx > 0 && lines[idx - 1].text && same(idx - 1) ? phrases(view, idx - 1, pictures, mix) : [];
    let picked = null;   // the word to select
    if (mix && text(view)) {   // a word of the last phrase may have to be selected after the next line has begun, up in the upper place
      const nl = gone !== null && same(idx + 1) ? phrases(view, idx + 1, false, true) : null;
      const after = gone === null ? Infinity : gone + (!nl ? 0 : nl.length ? parting(nl, rises(nl, untilNext(lines, idx + 1), lineWindow(lines, idx + 1).dur), 0) : LINGER);
      picked = chosen(list, ups, after);
    }
    const old = past[past.length - 1], marked = new Map();   // marked: each phrase's selected word, as drawn
    const put = (toks, host) => {
      const p = el('div', 'sp-p'), inner = mix ? el('span', 'sp-ri') : p;   // the part that slides
      p.dir = inner.dir = 'auto';
      writeWords(inner, toks);
      if (mix) p.append(inner);
      host.append(p);
      return p;
    };
    const els = list.map((toks) => put(toks, box));
    if (picked) marked.set(els[list.findIndex((toks) => toks.includes(picked))], { ...select(picked), t: picked, start: fx.start });   // before its letters are split into their copies
    let up = null;
    if (old) {   // the end of the line before, still in the upper place; a tap on it goes back to that line
      const holder = el('div', 'line sp-box sp-old');
      holder.style.cssText = box.style.cssText;
      holder.setAttribute('aria-hidden', 'true');
      holder.dataset.full = lines[idx - 1].text;
      if (MARKS.test(lines[idx - 1].text)) holder.classList.add('marks');
      stage.prepend(holder);
      up = put(old, holder);
      if (mix) {   // selected already, or about to be, if its word was
        const from = lines[idx - 1].t, till = lines[idx].t - from, t = chosen(past, rises(past, untilNext(lines, idx - 1), lineWindow(lines, idx - 1).dur), till + (text(view) ? parting(list, ups, 0) : LINGER));
        if (old.includes(t)) marked.set(up, { ...select(t), t, start: from });
      }
    }
    // Two places, the same for every phrase: the lower one grows downwards and the upper one upwards, so nothing jumps
    // when a phrase needs two rows.
    const gap = g.base * 0.06, row = g.base * 1.14, pair = row * (1 + RISEN) + gap;
    const mid = clampN(g.mid, g.top + pair / 2, Math.max(g.top + pair / 2, g.bottom - pair / 2));
    const low = mid - pair / 2 + row * RISEN + gap;
    const all = up ? [up, ...els] : els;
    all.forEach((p) => { p.style.top = low + 'px'; p.style.fontSize = g.base + 'px'; });
    const wide = all.map((p) => p.scrollWidth / p.clientWidth);
    all.forEach((p, i) => {
      if (wide[i] <= 1) return;
      if (wide[i] <= 1.4) { p.style.fontSize = (g.base / wide[i]) * 0.985 + 'px'; return; }
      p.classList.add('wrap');
      fillFit(p, p.clientWidth, Math.min(row * 1.9, (low - g.top) / RISEN), g.base * 0.86);
    });
    const tall = new Map(all.map((p) => [p, p.offsetHeight]));   // in px: a share of its own height would move on the main thread
    marked.forEach((m) => { m.w = selWidth(m); });   // measured together with the rest, before anything moves
    // As in Rebus: how far a phrase is shifted while only its first words show. Only where it is written from the middle.
    const shift = mix && getComputedStyle(els[0]).textAlign === 'center' ? els.map((p, i) => (p.classList.contains('wrap') ? null : shifts(p.firstChild, list[i]))) : [];
    const raised = (p, extra, k) => `translateY(${(-tall.get(p) - gap - extra).toFixed(1)}px) scale(${k})`;
    // What happens to each phrase after its words have landed: up, slowly dimmer, then out. `since`: when it is up.
    const life = new Map(all.map((p) => [p, []])), add = (p, ...f) => life.get(p).push(...f);
    const leave = (p, at, ms) => {
      if (mix) {   // the letters of this line's own phrases have it in their landing; the last line's are still to be told
        const out = Math.min(ms, DROP), sel = marked.get(p), t = raised(p, 0, RISEN);
        add(p, { at, opacity: dim, transform: t }, { at: at + out, opacity: dim, transform: t }, { at: at + out + 1, opacity: 0, transform: t });
        if (sel) timeline.add(sel.mask, [{ opacity: 1 }, { opacity: 0 }], { delay: at, duration: Math.min(90, out), fill: 'forwards' }, fx.start);
        if (p !== up) return;
        const go = scatter(at, out);
        for (const u of old.flatMap((w) => w.units)) {
          const x = go(), on = { opacity: 1, transform: 'translateY(0)' }, off = { opacity: 0, transform: 'translateY(-0.12em)' };
          track(u, [{ at: 0, ...on }, { at: x, ...on }, { at: x + go.ms, ...off }, { at: Math.max(dur, x + go.ms), ...off }], fx.start);
        }
        return;
      }
      const end = at + Math.max(1, ms), extra = clampN(low - gap - tall.get(p) * RISEN - g.top, 0, g.base * 0.5);   // never into the clock
      add(p, { at, opacity: dim, transform: raised(p, 0, RISEN), easing: 'ease-in' }, { at: end, opacity: 0, transform: raised(p, extra, RISEN * 0.96) });
      timeline.add(p, [{ filter: 'blur(0)' }, { filter: 'blur(0.16em)' }], { delay: at, duration: Math.max(1, ms), easing: 'ease-in' }, fx.start);
    };
    const play = () => life.forEach((f, p) => { if (f.length > 1) track(p, f, fx.start); });
    if (up) { up.style.transform = raised(up, 0, RISEN); add(up, { at: 0, opacity: 1, transform: raised(up, 0, RISEN) }); }

    marked.forEach((m) => sweep(m, m.t, m));
    if (!text(view)) {   // a break: the last phrase fades, a quiet note takes its place until the next line
      if (up) leave(up, LINGER, 700);
      play();
      const d = gone ?? dur, inMs = Math.min(600, d * 0.4), at = Math.min(700, d * 0.3);
      timeline.add(els[0], [{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: inMs }, fx.start);
      if (gone) timeline.add(els[0], [{ opacity: 1 }, { opacity: 0 }], { delay: Math.max(at + inMs, d - 260), duration: Math.max(1, Math.min(240, d - at - inMs)), fill: 'forwards' }, fx.start);
      return;
    }
    let above = up, since = 0;
    list.forEach((toks, k) => {
      const { at, ms, next } = ups[k], end = Math.min(next ?? dur, dur), then = ups[k + 1];
      const exit = mix && then && then.next !== null ? scatter(parting(list, ups, k + 1), Math.min(then.ms + 100, DROP)) : null;
      toks.forEach((t) => landWord(t, fx, Math.max(t.at + 60, end), rest, exit, mix));
      if (shift[k]) glide(els[k].firstChild, toks, shift[k], end, fx);
      if (above && next !== null) leave(above, mix ? parting(list, ups, k) : at, mix ? ms + 100 : Math.min(ms, 320));
      else if (above) add(above, { at: Math.min(dur, since + 1200), opacity: dim, transform: raised(above, 0, RISEN) });
      if (next === null) return;   // the end of the song: the last phrase stays
      add(els[k], { at, opacity: 1, transform: 'translateY(0) scale(1)', easing: 'cubic-bezier(0.3, 0, 0.15, 1)' }, { at: at + ms, opacity: 1, transform: raised(els[k], 0, RISEN) });
      for (const t of toks) {   // its picture flashes as it goes up
        if (!t.ico) continue;
        const f = icon(t.pic.id, 'sp-ico sp-flash');
        t.word.append(f);
        timeline.add(f, [{ opacity: 0 }, { opacity: 0.95, offset: 0.35 }, { opacity: 0 }], { delay: at, duration: ms }, fx.start);
      }
      above = els[k]; since = at + ms;
    });
    play();
  }

  /* ---------- Rebus ---------- */
  // Also Sleeve's, by way of phraseFlow: the pictures, the word to select, the sliding rows and the selection's sweep.
  function allPictures(toks) { toks.forEach((t) => { t.pic = pictureFor(t.text, true); }); }
  function keyWord(words) {   // the word to select: a thing with a picture, then any with a picture, then the longest
    const worth = (t) => (t.pic ? (t.pic.extra ? 4 : 7) : 0) + t.n;
    const fit = words.filter((t) => !t.back && t.n > 2 && t.n < 14 && !WEAK.has(bare(t.text)) && !(Filipino.here() && Filipino.small(t.text)) && /\p{L}/u.test(t.text) && t.room !== false);
    return fit.sort((a, b) => worth(b) - worth(a))[0] || null;
  }
  /* How far a row is shifted while only its first words show, so what shows is centred. Measured before anything moves. */
  function shifts(row, toks) {
    if (getComputedStyle(row).direction === 'rtl') return null;
    const b = row.getBoundingClientRect();
    return toks.map((t) => (b.right - t.word.getBoundingClientRect().right) / 2);
  }
  function glide(row, toks, x, end, fx) {   // along, as each word comes
    if (toks.length < 2) return;
    const from = toks[0].at, to = Math.min(toks[toks.length - 1].at + 260, end), T = Math.max(1, to - from), f = [];
    toks.forEach((t, j) => {
      if (j) f.push({ transform: `translateX(${x[j - 1].toFixed(1)}px)`, offset: clampN((t.at - from) / T, 0, 1), easing: EASE });
      const till = Math.min(t.at + 260, j + 1 < toks.length ? toks[j + 1].at : to);
      f.push({ transform: `translateX(${x[j].toFixed(1)}px)`, offset: clampN((till - from) / T, 0, 1) });
    });
    f[0].offset = 0; f[f.length - 1].offset = 1;
    for (let j = 1; j < f.length; j++) f[j].offset = Math.max(f[j].offset, f[j - 1].offset);
    timeline.add(row, f, { delay: from, duration: T }, fx.start);
  }
  const sweepMs = (t) => clampN(t.n * 42, 160, 380), selWidth = (sel) => Math.ceil(sel.mask.offsetWidth * 1.01);
  function sweep(sel, t, fx) {   // the selection uncovered from the right, once the word has landed
    const at = landing(t).landed + 90, ms = sweepMs(t), w = sel.w || selWidth(sel);
    timeline.add(sel.mask, [{ transform: `translateX(${w}px)` }, { transform: 'none' }], { delay: at, duration: ms, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' }, fx.start);
    timeline.add(sel.inner, [{ transform: `translateX(${-w}px)` }, { transform: 'none' }], { delay: at, duration: ms, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' }, fx.start);
  }
  function buildRebus(view) { rebusFlow(view, 'rebus'); }
  /* The movement itself, also of the fourteen styles in Rebus's look (special8.js). kin: what one of those does with it, or
     nothing for Rebus. dress(t, key): changes a written word (t.ico is its picture's box) into what the style has there; key:
     it is the word Rebus would select. play({ words, key, screens, fx, dur }): moves that, once the words have their times
     (t.at, t.landed, t.out: when they leave). t.land: a word's own way in. t.dip: how far below its place it starts (1 as in Rebus). */
  function rebusFlow(view, name, kin) {
    if (!moving(view)) {
      still(view, name, true, (words) => { const t = words.length > (kin ? 0 : 1) && keyWord(words); if (!kin) { if (t) select(t); return; } words.forEach((w) => kin.dress(w, w === t)); kin.screen?.({ el: words[0].word.parentNode }); });
      return;
    }
    const box = stageBox(view, name), { lines, idx } = view, g = room();
    const fx = { start: lines[idx].t }, dur = lineWindow(lines, idx).dur, gone = untilNext(lines, idx);
    if (!text(view)) {
      const p = el('div', 'sp-s', '♪'); p.style.fontSize = g.base + 'px'; p.style.top = (g.top + g.bottom) / 2 + 'px';
      box.append(p);
      timeline.add(p, [{ opacity: 0 }, { opacity: 1 }], { delay: Math.min(500, dur * 0.3), duration: Math.min(500, dur * 0.4) }, fx.start);
      return;
    }
    const toks = wordsOf(view, idx);
    allPictures(toks);
    const tall = isPortrait();
    const rows = split(toks, { target: tall ? 13 : 19, max: tall ? 18 : 27, most: tall ? 4 : 6, runs: Math.max(1, Math.floor(toks[toks.length - 1].at / 380) + 1) });
    const screens = [];
    for (let i = 0; i < rows.length; i += 2) screens.push({ rows: rows.slice(i, i + 2) });
    screens.forEach((s, k) => {   // when each goes, and which words then stay long enough to be selected
      s.words = s.rows.flat(); s.next = k + 1 < screens.length ? screens[k + 1].rows[0][0].at : gone;
      const end = s.next ?? dur;
      s.out = s.next === null ? 0 : Math.min(210, (end - s.words[s.words.length - 1].at) * 0.3); s.end = end - s.out;
      s.words.forEach((t) => { t.landed = landing(t).landed; t.out = s.end; t.off = Math.min(90, s.out); t.room = s.end - t.landed > 420; });
    });
    const t = toks.length > (kin ? 0 : 1) && keyWord(toks);
    for (const s of screens) {
      s.el = el('div', 'sp-s');
      s.lines = s.rows.map((r) => { const d = el('div', 'sp-r'), inner = el('span', 'sp-ri'); d.dir = inner.dir = 'auto'; writeWords(inner, r); if (kin) r.forEach((w) => kin.dress(w, w === t)); d.append(inner); s.el.append(d); return inner; });
      kin?.screen?.(s);
      box.append(s.el);
      s.el.style.top = clampN((g.top + g.bottom) / 2, g.H * 0.4, g.H * 0.6) + 'px';
      s.el.style.fontSize = g.base + 'px';
    }
    markBacking(name);   // before measuring: words in brackets are smaller
    const over = Math.max(...screens.flatMap((s) => s.lines.map((r) => r.offsetWidth / r.parentElement.clientWidth)));
    const high = Math.max(...screens.map((s) => s.el.offsetHeight / (g.bottom - g.top)));
    if (Math.max(over, high) > 1) {
      const px = Math.max(g.base / Math.max(over, high) * 0.985, g.base * 0.5);
      for (const s of screens) { s.el.style.fontSize = px + 'px'; if (px * over > g.base) s.el.classList.add('wrap'); }   // one very long word
    }
    for (const s of screens) s.shift = s.lines.map((r, i) => (s.el.classList.contains('wrap') ? null : shifts(r, s.rows[i])));
    screens.forEach((s) => {
      const exit = s.out ? scatter(s.end, s.out) : null;   // at the end
      s.words.forEach((w) => (w.land || landWord)(w, fx, Math.max(w.at + 60, Math.min(s.end, dur)), 1, exit));
      s.rows.forEach((row, i) => { if (s.shift[i]) glide(s.lines[i], row, s.shift[i], s.next ?? dur, fx); });
    });
    if (kin) { kin.play({ words: toks, key: t || null, screens, fx, dur, gone }); return; }
    if (!t) return;
    const s = screens.find((q) => q.rows.flat().includes(t)), sel = select(t);
    sweep(sel, t, fx);
    if (s.end < (gone ?? Infinity) || gone) timeline.add(sel.mask, [{ opacity: 1 }, { opacity: 0 }], { delay: s.end, duration: 90, fill: 'forwards' }, fx.start);
  }
  /* A word as selected text: the same letters, dark, on a box of the word's colour, uncovered from the right. */
  function select(t) {
    const mask = el('span', 'rb-sel'), inner = el('span', 'rb-in');
    for (const l of t.txt.querySelectorAll('.sp-l')) inner.append(el('span', 'sp-c', l.textContent));
    mask.setAttribute('aria-hidden', 'true');
    mask.append(inner); t.txt.append(mask);
    return { mask, inner };
  }

  /* ---------- Late texts ---------- */
  const PLACES = new RegExp('\\b(' + ('New York City|New York|Brooklyn|Manhattan|Harlem|Los Angeles|Hollywood|Malibu|Compton|San Francisco|Oakland|California|Las Vegas|Vegas|' +
    'Seattle|Texas|Houston|Dallas|Chicago|Detroit|Atlanta|Memphis|Nashville|Tennessee|New Orleans|Miami|Boston|Philadelphia|Philly|Toronto|Mexico|Havana|Jamaica|Kingston|' +
    'London|Manchester|Liverpool|Dublin|Paris|Rome|Milan|Berlin|Amsterdam|Barcelona|Madrid|Ibiza|Lisbon|Stockholm|Moscow|Cairo|Lagos|Dubai|Mumbai|Tokyo|Seoul|Hong Kong|' +
    'Shanghai|Singapore|Bangkok|Bali|Manila|Cebu|Sydney|Honolulu|Hawaii').replace(/ /g, '\\s') + ')\\b');
  const cards = new WeakMap();   // lines of a song: which of them carry a map card (at least four lines apart)
  function cardFor(lines, i) {
    if (!cards.has(lines)) {
      const m = new Map();
      let last = -9;
      lines.forEach((ln, k) => {
        if (!ln.text || k - last < 4) return;
        const place = ln.text.match(PLACES)?.[0];
        const pic = ln.text.split(/\s+/).map((w) => pictureFor(w, false)).filter((p) => p?.place).pop();
        if (!place && !pic) return;
        m.set(k, { pin: pic ? pic.id : 'buildings', place: place ? place.replace(/\s/g, ' ') : null });
        last = k;
      });
      cards.set(lines, m);
    }
    return cards.get(lines).get(i) || null;
  }
  const songName = () => (player.item?.name || '').replace(/\s*[([](feat|ft|with)\.?\s[^)\]]*[)\]]/i, '').trim();
  /* A made-up street map in the style's colours (no real place, no map service), seen from another spot for each line. */
  function mapArt(seed) {
    const m = el('span', 'tx-map'), pan = el('span', 'tx-pan');
    const x = (seed * 137) % 300, y = (seed * 89) % 210;
    const s = svgEl('svg', { viewBox: `${x} ${y} 300 110`, preserveAspectRatio: 'xMidYMid slice', focusable: 'false' });
    const path = (cls, d) => s.append(svgEl('path', { class: cls, d }));
    path('land', 'M0 0H620V340H0Z');
    path('park', 'M392 26l92 24-18 62-94-20ZM60 214l84 20-20 66-84-18ZM470 232l66 16-14 52-66-14Z');
    path('block', [[30, 24], [92, 38], [36, 78], [100, 92], [28, 142], [92, 156], [500, 60], [560, 74], [488, 116], [548, 130], [380, 142], [434, 156], [368, 196], [420, 210], [556, 184], [176, 262], [236, 276], [300, 262], [352, 290]]
      .map(([a, b]) => `M${a} ${b}l40 10-8 30-40-10Z`).join(''));
    path('river', 'M168 -10C150 60 232 96 262 150S250 250 330 350L262 350C196 268 214 214 178 164S86 70 96 -10Z');
    path('road', 'M-10 60L330 146 640 220M-10 190L250 254 640 346M20 -10L-20 150M80 -10L20 230M330 146L380 -10M330 146L280 350M450 -10L370 350M540 -10L450 350M620 40L540 350M340 100L640 30M150 350L170 250');
    path('main', 'M-10 118L120 126 250 176 420 186 640 268M390 -10L300 350');
    path('bridge', 'M112 122L262 180');
    pan.append(s);
    m.append(pan);
    m.setAttribute('aria-hidden', 'true');
    return { m, pan };
  }
  function pin(id) {
    const p = el('span', 'tx-pin'), ring = el('span', 'tx-ripple'), drop = el('span', 'tx-drop');
    drop.append(svgEl('svg', { viewBox: '0 0 100 128', class: 'tx-shape' }), icon(id, 'tx-in'));
    drop.firstChild.append(svgEl('path', { d: 'M50 0a47 47 0 0 1 24 87.400L50 126 26 87.400A47 47 0 0 1 50 0Z' }));
    p.append(ring, drop);
    return { p, ring, drop };
  }
  /* What was said before the first line: the song and who sings it. */
  function opening() {
    const artists = (player.item?.artists || []).map((a) => a.name), out = [];
    if (!songName()) return out;
    out.push({ key: 'title', text: songName() + ' lyrics', side: 0, card: { pin: 'music-notes', place: player.item.album?.name || artists[0] || '' }, seed: songName().length * 7 + 3 });
    if (artists.length) out.push({ key: 'by', text: artists.length > 1 ? artists[0] + ' feat. ' + artists.slice(1).join(', ') : 'by ' + artists[0], side: 0 });
    return out;
  }
  // Two lines to a side, starting on the left. Lines are counted without the breaks. A line all in brackets answers from the other side.
  const sides = new WeakMap();
  function sideOf(lines, i) {
    if (!sides.has(lines)) {
      let n = 0;
      sides.set(lines, lines.map((ln) => {
        if (!ln.text) return 0;
        if (/^\(.*\)$/.test(ln.text)) return (n ? (n - 1) >> 1 : 1) % 2 ? 0 : 1;
        return (n++ >> 1) % 2;
      }));
    }
    return sides.get(lines)[i];
  }
  function message(m, now) {
    const b = el('div', 'line tx-b' + (now ? ' current' : ''));
    b.dataset.side = m.side ? 'right' : 'left';
    if (m.card) b.classList.add('tx-card');
    if (m.line !== undefined) b.dataset.full = m.text;
    if (MARKS.test(m.text)) b.classList.add('marks');
    b.dir = 'auto';
    if (m.card) {
      const { m: map, pan } = mapArt(m.seed), q = pin(m.card.pin);
      map.append(q.p); b.append(map);
      Object.assign(m, { map, pan, pin: q });
    }
    m.words = m.text.split(/\s+/).filter(Boolean);
    const body = el('span', 'tx-text');
    m.spans = m.words.map((w, i) => { if (i) body.append(' '); const s = el('span', 'tx-w', w); body.append(s); return s; });
    b.append(body);
    if (m.card) {
      const cap = el('span', 'tx-cap'), id = m.line === undefined ? 'music-notes' : 'map-pin';
      cap.append(svgEl('svg', { viewBox: '0 0 256 256', 'aria-hidden': 'true', class: 'tx-mark' }), m.card.place || mmss(m.t) + ', ' + songName());
      cap.firstChild.append(svgEl('path', { d: id === 'map-pin' ? 'M128 16a88 88 0 0 0-88 88c0 75 80 132 83 134a8 8 0 0 0 9 0c4-2 84-59 84-134a88 88 0 0 0-88-88Zm0 56a32 32 0 1 1-32 32 32 32 0 0 1 32-32Z' : WORD_ICONS['music-notes'][3] }));
      cap.setAttribute('aria-hidden', 'true');
      b.append(cap);
      m.cap = cap;
    }
    m.el = b;
    return b;
  }
  function buildTexts(view) {
    resetStage('latetexts');
    const { lines, idx } = view, H = screenH(), W = screenW(), tall = isPortrait();
    const px = Math.max(15, Math.min(tall ? W * 0.066 : W * 0.042, tall ? H * 0.045 : H * 0.066)) * currentScale * fontFit();
    stage.style.setProperty('--tx', px + 'px');
    const limit = tall ? 76 : Math.min(60, Math.max(52, H * 0.09));   // below the time
    stage.style.setProperty('--tx-top', limit + 'px');
    const cut = el('div', 'tx-cut'), thread = el('div', 'tx-thread');
    cut.append(thread);
    stage.append(cut);
    const now = idx >= 0 && lines[idx].text ? { line: idx, text: lines[idx].text, side: sideOf(lines, idx), card: cardFor(lines, idx), seed: idx + 1, t: lines[idx].t } : null;
    // Newest last. More than can fit are never needed: the oldest are taken off again below.
    const past = [];
    for (let i = idx - 1; i >= 0 && past.length < 7; i--) if (lines[i].text) past.unshift({ line: i, text: lines[i].text, side: sideOf(lines, i), card: cardFor(lines, i), seed: i + 1, t: lines[i].t });
    if (past.length < 7) past.unshift(...opening());
    past.forEach((m) => thread.append(message(m, false)));
    let bubble;
    if (now) bubble = message(now, true);
    else { bubble = typingBubble(); bubble.classList.add('tx-b'); bubble.classList.remove('bubble'); bubble.dataset.side = 'left'; }
    thread.append(bubble);
    const seq = [...past, { side: now ? now.side : 0, el: bubble }];
    seq.forEach((m, i) => {   // the last bubble of a run on one side has the tail; runs stand a little apart
      const nextOne = seq[i + 1], before = seq[i - 1];
      if (!nextOne || nextOne.side !== m.side) m.el.classList.add('tx-last');
      if (before && before.side !== m.side) m.el.classList.add('turn');
    });
    fitHeight(bubble, H * (now?.card ? 0.62 : 0.5));
    keepWords(bubble, 14);
    // Older bubbles run out of sight under the top edge. One that is cut there is for the eye (and a tap) only, one past it goes.
    const s = cut.getBoundingClientRect().top, box = (e) => e.getBoundingClientRect();
    const fx = now && moving(view) ? lineFx(view) : null;
    const prevEmpty = idx === 0 || (idx > 0 && !lines[idx - 1].text);
    const push = bubble.offsetHeight + (parseFloat(getComputedStyle(bubble).marginTop) || 0) - (prevEmpty ? px * 2.1 : 0);
    while (thread.children.length > 1 && box(thread.firstElementChild).bottom + (fx ? Math.max(0, push) : 0) < s) thread.firstElementChild.remove();
    for (const e of thread.children) if (e !== bubble && box(e).top < s + px * 0.9) for (const c of e.children) c.setAttribute('aria-hidden', 'true');
    if (!fx) { if (now && !view.reading) enter(bubble); return; }

    const slide = fx.ms(420);
    timeline.add(thread, [{ transform: `translateY(${push.toFixed(1)}px)` }, { transform: 'none' }], { duration: slide, easing: 'cubic-bezier(0.22, 1.12, 0.36, 1)' }, fx.start);
    timeline.add(bubble, [{ opacity: 0, transform: 'scale(0.86)' }, { opacity: 1, transform: 'none' }], { duration: fx.ms(280), easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' }, fx.start);

    // Words: up from small and low to a little too large, held while sung, down to size as the next one comes.
    const D = Math.min(fx.dur * 0.85, longestSung(now.words)), at = wordStarts(now.words, D, view).map((t) => clampN(t, 0, Math.max(0, fx.dur - 120)));
    const wide = bubble.offsetWidth - px * 0.6, big = now.spans.map((w) => clampN(wide / Math.max(1, w.offsetWidth), 1, 1.1).toFixed(3));   // no word swells past its bubble
    now.spans.forEach((w, k) => {
      const a = at[k], b = Math.max(a + 1, k + 1 < at.length ? at[k + 1] : Math.min(fx.dur - Math.min(220, (fx.dur - a) * 0.4), Math.max(D, a + 420)));
      const end = Math.min(fx.dur, b + 220), T = Math.max(1, end - a), up = Math.min(170, (b - a) * 0.6);
      timeline.add(w, [
        { opacity: 0, transform: 'translate(0.1em, 0.42em) scale(0.55)', easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.15)' },
        { opacity: 1, transform: `translateY(-0.04em) scale(${big[k]})`, offset: clampN(up / T, 0, 1) },
        { opacity: 1, transform: `translateY(-0.04em) scale(${big[k]})`, offset: clampN(Math.max(b - a, up) / T, 0, 1), easing: 'ease-out' },
        { opacity: 1, transform: 'none' },
      ], { delay: a, duration: T }, fx.start);
      timeline.add(w, BLUR, { delay: a, duration: Math.max(1, up * 0.8) }, fx.start);
    });
    // A thin line runs outwards from the bubble on the line's longest word.
    const longest = now.words.reduce((m, w, k) => (graphemes(w).length > graphemes(now.words[m]).length ? k : m), 0);
    if (graphemes(now.words[longest]).length > 3) {
      const ring = el('span', 'tx-ring'), w = bubble.offsetWidth, h = bubble.offsetHeight, grow = px * 0.9;
      ring.setAttribute('aria-hidden', 'true');
      bubble.append(ring);
      timeline.add(ring, [{ opacity: 0, transform: 'none' }, { opacity: 0.85, transform: 'none', offset: 0.05 }, { opacity: 0, transform: `scale(${((w + grow) / w).toFixed(3)}, ${((h + grow) / h).toFixed(3)})` }],
        { delay: Math.min(at[longest] + 60, Math.max(0, fx.dur - 700)), duration: fx.ms(640), easing: 'ease-out' }, fx.start);
    }
    if (now.card) {   // the map settles, the pin drops with a ripple, then where it is
      timeline.add(now.pan, [{ transform: 'scale(1.22)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: fx.ms(900), easing: EASE }, fx.start);
      timeline.add(now.pin.drop, [
        { opacity: 0, transform: 'translateY(-0.9em) scale(0.3)', easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' },
        { opacity: 1, transform: 'translateY(0) scale(1.12)', offset: 0.6 }, { opacity: 1, transform: 'none' },
      ], { delay: fx.ms(260), duration: fx.ms(420) }, fx.start);
      timeline.add(now.pin.ring, [{ opacity: 0, transform: 'scale(0.2)' }, { opacity: 0.9, transform: 'scale(0.7)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.7)' }],
        { delay: fx.ms(480), duration: fx.ms(900), easing: 'ease-out' }, fx.start);
      timeline.add(now.cap, [{ opacity: 0 }, { opacity: 1 }], { delay: fx.ms(500), duration: fx.ms(300) }, fx.start);
    }
  }

  /* ---------- The clock (behind the lyrics, kept from line to line) ---------- */
  const clock = { box: el('div'), date: el('span', 'd'), time: el('span', 't'), shown: '' };
  clock.box.id = 'spClock'; clock.box.hidden = true;
  clock.box.append(clock.date, clock.time);
  $('backdrop').append(clock.box);
  const bigClock = new Set(['afterglow', 'rebus']);   // the styles with this clock; special8.js adds its own. Read by clock.js too
  function tick() {
    if (!bigClock.has(shownStyle())) return;
    const hide = screenH() < 400 || root.classList.contains('has-art');
    if (clock.box.hidden !== hide) { clock.box.hidden = hide; if (stage.childElementCount) invalidate(); }
    const d = new Date();
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    if (time === clock.shown) return;
    const old = clock.shown;
    clock.shown = time;
    clock.date.textContent = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
    clock.time.replaceChildren(...[...time].map((c, i) => {
      const s = el('span', c === ':' ? 'c' : '', c);
      if (old && old[i] !== c && !noMotion()) s.animate([{ opacity: 0, transform: 'translateY(0.35em)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: EASE });
      return s;
    }));
  }
  renderHooks.push(tick);

  window.wordIcon = (id) => icon(id);   // Rebus's and Sleeve's previews in the Style panel; the panel's first tiles are made before this file runs
  document.querySelectorAll('[data-pick-style="rebus"] .c').forEach((c) => { if (!c.querySelector('svg')) c.lastElementChild?.before(icon('cloud')); });
  document.querySelectorAll('[data-pick-style="sleeve"] .c').forEach((c) => { if (!c.querySelector('svg')) c.firstElementChild?.before(icon('music-notes')); });

  window.spKit = { el, svgEl, wordsOf, track, clampN, moving, JOINED, split, pictureFor, icon, phraseFlow, rebusFlow, writeWords, landing, select, sweepMs, allPictures, keyWord, bigClock, tick };   // for special2.js and special4.js

  Object.assign(LAYOUTS, { afterglow: buildAfterglow, latetexts: buildTexts, rebus: buildRebus });
  tick();
  invalidate();   // in case a line was drawn before this file arrived
})();

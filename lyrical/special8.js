/* Lyrical: two more Special styles in Rebus's look (30 Dec 2026): Score and Tuner. They are Rebus: a black ground, one colour,
   medium letters, one or two rows centred again at each word, words that land one at a time, a picture beside every word that has
   one, and the large clock. The movement is Rebus's own (rebusFlow, special.js). What each adds is small and stands in the line:

   - Score: a scrap of stave over each word with its note; the picked word gets a run of them.
   - Tuner: a dial under the words, turned on at each of them; the picked word comes in as two that become one.

   Twelve others like them were made that day and never went live (Miguel: "i need more variety"): the ones with a layout of
   their own are in special9.js and special10.js.

   As in the other files: everything runs on the song clock, only opacity and transform move, nothing does once the line is
   over, and with reduced motion, battery saver or untimed lyrics the finished line is shown, still: the CSS (special8.css) is how a thing
   looks when it is done, and what is here is how it gets there.

   Uses window.spKit (special.js to special3.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in coverVars and
   albumVars (as Rebus's), in lyrical.js. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, JOINED, hash, rebusFlow, writeWords, allPictures, keyWord, bigClock } = window.spKit;
  const { seedOf } = window.spKit.fifth;
  const n2 = (v) => +v.toFixed(2), px = (v) => v.toFixed(1) + 'px', many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const svg = (box, cls, ...kids) => { const s = svgEl('svg', { viewBox: box, focusable: 'false', ...(cls ? { class: cls } : {}) }); s.append(...kids); return s; };
  const path = (d, cls) => svgEl('path', { d, ...(cls ? { class: cls } : {}) });

  /* ---------- What a style is made of ---------- */
  const extra = (t, cls, host = t.word, ...kids) => { const e = el('i', cls); e.append(...kids); host.append(e); return e; };

  /* How things move, for one line. Times are ms from its start, and nothing outlasts the word it belongs to. */
  function mover({ words, screens, fx, dur }) {
    const stays = new Set(screens.filter((s) => s.next === null).flatMap((s) => s.words)), till = (t) => Math.min(t.out, dur);
    const run = (t, e, f) => track(e, f.map((k) => ({ ...k, at: Math.min(k.at, till(t)) })), fx.start);
    const gone = (t) => (stays.has(t) ? [] : [{ at: t.out, opacity: 1 }, { at: t.out + t.off, opacity: 0 }]);
    return {
      words, fx, till, run,
      show: (t, e, at = t.at, ms = 180) => track(e, [{ at, opacity: 0 }, { at: at + ms, opacity: 1 }, ...gone(t)], fx.start),   // comes, and goes with its word
    };
  }
  /* ---------- The drawings ---------- */
  const note = () => svg('0 0 20 44', 'r8-nt', svgEl('ellipse', { cx: 8, cy: 37, rx: 7, ry: 5, transform: 'rotate(-20 8 37)' }), path('M13.200 4h1.800v32h-1.800z'));
  function dial() {
    const d = el('div', 'r8-dial'), tk = el('i', 'r8-tk');
    d.append(tk, el('b', 'r8-nd'));
    return Object.assign(d, { tk });
  }

  /* ---------- The two ---------- */
  const KINDS = {
    score: {
      dress(t, key) {
        const n = key ? clampN(Math.ceil(t.n / 2), 2, 4) : 1, low = Math.floor(hash(seedOf(t.text), 1) * (key ? 3 : 6));
        t.stave = extra(t, 'r8-st');
        t.notes = many(n, (k) => { const e = extra(t, 'r8-n', t.stave, note()); e.style.cssText = `left:${n2(((k + 0.5) / n) * 100)}%;bottom:${n2((low + k * 1.4) * 12.5)}%`; return e; });
      },
      play(m) {
        m.words.forEach((t) => {
          m.show(t, t.stave);
          t.notes.forEach((e, k) => { const at = t.at + 40 + k * Math.min(90, (t.next - t.at) / 5); m.run(t, e, [{ at, opacity: 0, transform: 'translateY(0.22em)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, { at: at + 150, opacity: 1, transform: 'translateY(-0.05em)', easing: 'ease-in-out' }, { at: at + 280, opacity: 1, transform: 'translateY(0em)' }]); });
        });
      },
    },
    tuner: {
      dress(t, key) { if (key && !JOINED.test(t.text)) t.ghosts = [-1, 1].map((s) => { const g = extra(t, 'r8-gh', t.txt, t.text); g.s = s; return g; }); },
      screen(s) { s.el.append(s.dial = dial()); },
      play(m, { screens, fx }) {
        const STEP = 0.62;
        for (const s of screens) {   // on by a little at each word, a touch too far and back
          let x = 0;
          const f = [{ at: 0, transform: 'translateX(0em)' }];
          s.words.forEach((t) => { const to = x - STEP, ms = Math.min(240, t.next - t.at); f.push({ at: t.at, transform: `translateX(${n2(x)}em)`, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)' }, { at: t.at + ms * 0.7, transform: `translateX(${n2(to - 0.05)}em)` }, { at: t.at + ms, transform: `translateX(${n2(to)}em)` }); x = to; });
          s.dial.tk.style.width = n2(9 - x) + 'em';
          m.run(s.words[0], s.dial.tk, f); m.show(s.words[0], s.dial);
        }
        m.words.forEach((t) => t.ghosts?.forEach((g) => { const ms = clampN(t.landed - t.at, 160, 460); m.run(t, g, [{ at: t.at, opacity: 0, transform: `translateX(${g.s * 0.34}em)` }, { at: t.at + ms * 0.3, opacity: 0.75, transform: `translateX(${g.s * 0.26}em)`, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' }, { at: t.at + ms, opacity: 0, transform: 'translateX(0em)' }]); }));
      },
    },
  };
  for (const [id, k] of Object.entries(KINDS)) {
    const kin = { dress: (t, key) => { if (t.ico) t.word.classList.add('r8-w'); k.dress(t, key); }, screen: k.screen, play: (o) => k.play(mover(o), o) };
    LAYOUTS[id] = (view) => rebusFlow(view, id, kin);
    bigClock.add(id);
  }
  /* ---------- Lyric cards (share.js) ----------
     The same line as on screen, at rest: every word that has one with its picture, one word a line picked out. Sizes are in
     em of the letters: PIC, how much room a picture takes with the space after it. */
  const PIC = 1.06;
  function planOf(lines) {
    const m = new Map();
    for (const l of lines) {
      const toks = l.split(/\s+/).filter(Boolean).map((text) => ({ text, n: graphemes(text).length, back: /[()]/.test(text), at: 0, next: 1 }));
      allPictures(toks);
      const key = keyWord(toks);
      for (const t of toks) if (!m.has(t.text) || t === key) m.set(t.text, { id: t.pic?.id, key: t === key || !!m.get(t.text)?.key });
    }
    return m;
  }
  const cardWidth = (x, st, word, p) => (st.plan.get(word)?.id ? PIC * p : 0) + x.measureText(word).width;
  const ROWS = {   // what stands above, under or behind a word, picked or not. l, w: the word with its picture; tl, tw: its letters
    score: ({ x, p, ...o }, q, c, bl, last) => {
      const t = bl - o.cap - 0.66 * p, w = q.w + (last ? 0.04 : 0.28) * p, n = c.key ? clampN(Math.ceil(graphemes(q.word).length / 2), 2, 4) : 1, low = Math.floor(hash(seedOf(q.word), 1) * (c.key ? 3 : 6));
      x.fillStyle = o.ico; for (let k = 0; k < 5; k++) x.fillRect(q.l - 0.04 * p, t + k * 0.11 * p, w + 0.04 * p, Math.max(1.5, 0.02 * p));
      for (let k = 0; k < n; k++) { const cx = q.l + ((k + 0.5) / n) * q.w, y = t + 0.44 * p - (low + k * 1.4) * 0.055 * p; x.save(); x.translate(cx, y); x.rotate(-0.35); x.fillStyle = o.cur; x.beginPath(); x.ellipse(0, 0, 0.09 * p, 0.062 * p, 0, 0, 7); x.fill(); x.restore(); x.fillRect(cx + 0.062 * p, y - 0.4 * p, 0.024 * p, 0.39 * p); }
    },
  };
  const drawCard = (id) => (all) => {
    const o = { ...all, ico: all.v('--ico', all.cur) }, { x, p, rows, st, cap } = o;
    rows.forEach((r) => r.words.forEach((q, j) => {
      const c = st.plan.get(q.word) || {};
      x.save(); ROWS[id]?.(o, q, c, r.bl, j + 1 === r.words.length); x.restore();
      if (c.id) { x.save(); o.picture(c.id, q.l + 0.47 * p, r.bl - cap / 2, 0.94 * p, o.ico); x.restore(); }
      x.fillStyle = o.cur; x.fillText(q.word, q.l + (c.id ? PIC * p : 0), r.bl);
    }));
    if (id === 'tuner') {
      const W = 9 * p, l = (o.W - W) / 2, b = o.bottom + 0.62 * p, g = x.createLinearGradient(l, 0, l + W, 0); g.addColorStop(0, o.mix(o.ico, 0, 'transparent')); g.addColorStop(0.34, o.ico); g.addColorStop(0.66, o.ico); g.addColorStop(1, o.mix(o.ico, 0, 'transparent'));
      x.fillStyle = g; for (let k = 0; k <= 72; k++) { const big = k % 5 === 1; x.fillRect(l + k * 0.124 * p, b - (big ? 0.34 : 0.18) * p, (big ? 0.035 : 0.02) * p, (big ? 0.34 : 0.18) * p); }
      x.fillStyle = o.cur; o.roundRect(x, o.W / 2 - 0.03 * p, b - 0.62 * p, 0.06 * p, 0.62 * p, 0.03 * p); x.fill();
    }
  };
  window.spKit.cards = { ...window.spKit.cards, ...Object.fromEntries(Object.keys(KINDS).map((id) => [id, { scene: 'card', lead: id === 'score' ? 1.9 : 1.42, maxEm: 0.12, room: id === 'tuner' ? [0, 0, 0.8] : [0, 0.4, 0], prep: planOf, width: cardWidth, draw: drawCard(id) }])) };

  /* The panel's tiles are made before this file runs: the same words, dressed. */
  for (const [id, k] of Object.entries(KINDS)) document.querySelectorAll(`[data-pick-style="${id}"] .c`).forEach((c) => {
    if (c.querySelector('.sp-w')) return;
    const toks = c.textContent.split(/\s+/).map((text) => ({ text, n: text.length, at: 0, next: 1 }));
    allPictures(toks); c.replaceChildren(); writeWords(c, toks);
    toks.forEach((t) => k.dress(t, t === toks[toks.length - 1]));
    k.screen?.({ el: c });
    if (!c.querySelector('svg')) c.append(svgEl('svg', { width: 0, height: 0 }));
  });
  window.spKit.tick();
  invalidate();   // in case a line was drawn before this file arrived
})();

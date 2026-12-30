/* Lyrical: fourteen more Special styles (30 Dec 2026, Miguel: "imaginate ten more styles so the total reaches 100", then
   "remove and replace lanterns", "do the same for stories, sing-along, and singles", and "all the new styles should be
   similar in style and design/vibe of rebus").

   So they are Rebus: a black ground, one colour, medium letters, one or two rows centred again at each word, words that land
   one at a time, a picture beside every word that has one, one word of the line picked out, and the large clock. The movement is
   Rebus's own (rebusFlow, special.js). What each adds is small and stands in the line:

   - Score: a scrap of stave over each word with its note; the picked word gets a run of them.
   - Tuner: a dial under the words, turned on at each of them; the picked word comes in as two that become one.
   - Glide: the way a finger would go over a keyboard to write the word, drawn behind it; pictures as the keyboard offers them.
   - Stained glass: pictures in a round leaded window that lights up; the picked word on panes.
   - Stitches: a running stitch under the words; pictures as patches, the picked word sewn on.
   - Beads: the picked word threaded, a bead a letter; pictures as charms.
   - Shelves: words are put down on a shelf; the picked one is a book on it.
   - Neighbours: pictures behind a window whose curtains open; a blind goes up from the picked word.
   - Jigsaw: the picked word is a piece, its picture the one that clicks into it.
   - Pop-up: pictures and the picked word fold up from the page.
   - Claw machine: a claw puts the picked word down in its place.
   - Scratch card: pictures and the picked word are under silver, rubbed off as they are sung.
   - Snow globe: pictures in a globe that is shaken; snow settles on the picked word.
   - Lift: doors open on pictures and on the picked word.

   Their first form, each with a scene of its own (a keyboard, a book, blocks of flats), was never live.

   As in the other files: everything runs on the song clock, only opacity and transform move, nothing does once the line is
   over, and with reduced motion, battery saver or untimed lyrics the finished line is shown, still: the CSS (special8.css) is how a thing
   looks when it is done, and what is here is how it gets there.

   Uses window.spKit (special.js to special3.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in coverVars and
   albumVars (as Rebus's), in lyrical.js. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, JOINED, icon, hash, rebusFlow, writeWords, landing, select, sweepMs, allPictures, keyWord, bigClock } = window.spKit;
  const { seedOf } = window.spKit.fifth;
  const n2 = (v) => +v.toFixed(2), px = (v) => v.toFixed(1) + 'px', many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const svg = (box, cls, ...kids) => { const s = svgEl('svg', { viewBox: box, focusable: 'false', ...(cls ? { class: cls } : {}) }); s.append(...kids); return s; };
  const path = (d, cls) => svgEl('path', { d, ...(cls ? { class: cls } : {}) });

  /* ---------- What a style is made of ---------- */
  function thing(t, cls, ...kids) {   // the word's picture as something else, in the picture's own box: it lands as that does
    t.ico.className = 'sp-ico r8-o ' + cls;
    t.ico.replaceChildren(...kids);
    return t.ico;
  }
  const pic = (t, cls = '') => icon(t.pic.id, 'r8-i ' + cls);
  const panel = (t, cls) => { const s = select(t); t.word.classList.add('r8-pk'); s.mask.classList.add('r8-k', ...cls.split(' ').filter(Boolean).map((c) => 'k-' + c)); return (t.sel = s); };   // dark letters on the word's colour, as Rebus's selected word
  const extra = (t, cls, host = t.word, ...kids) => { const e = el('i', cls); e.append(...kids); host.append(e); return e; };

  /* How things move, for one line. Times are ms from its start, and nothing outlasts the word it belongs to. */
  function mover({ words, screens, fx, dur }) {
    const stays = new Set(screens.filter((s) => s.next === null).flatMap((s) => s.words)), till = (t) => Math.min(t.out, dur);
    const run = (t, e, f) => track(e, f.map((k) => ({ ...k, at: Math.min(k.at, till(t)) })), fx.start);
    const gone = (t) => (stays.has(t) ? [] : [{ at: t.out, opacity: 1 }, { at: t.out + t.off, opacity: 0 }]);
    return {
      words, fx, till, run,
      show: (t, e, at = t.at, ms = 180) => track(e, [{ at, opacity: 0 }, { at: at + ms, opacity: 1 }, ...gone(t)], fx.start),   // comes, and goes with its word
      leave: (t, e) => { if (!stays.has(t)) timeline.add(e, [{ opacity: 1 }, { opacity: 0 }], { delay: t.out, duration: Math.max(1, t.off), fill: 'forwards' }, fx.start); },
      /* Uncovered from one side: a window over it and what is in it move against each other. */
      wipe: (t, win, inner, at, ms, x, y = 0) => {
        const T = (a, b) => `translate(${px(a)}, ${px(b)})`, ease = 'cubic-bezier(0.4, 0, 0.4, 1)';
        run(t, win, [{ at, transform: T(x, y), easing: ease }, { at: at + ms, transform: T(0, 0) }]);
        run(t, inner, [{ at, transform: T(-x, -y), easing: ease }, { at: at + ms, transform: T(0, 0) }]);
      },
      here: (t) => t.at + Math.min(220, (landing(t).landed - t.at) * 0.6),   // its picture has landed enough to be seen doing something
      key: (t) => ({ at: t.landed + 60, ms: clampN(sweepMs(t) * 1.1, 240, 400) }),
    };
  }
  /* A word that comes in some other way than Rebus's: every part of it from `from` through `over` to `rest`. */
  const landBy = (from, over, rest = 'translateY(0em)', T0 = 420, together = false) => (t, fx, end, _, exit) => {
    const { step, landed } = landing(t);
    t.units.forEach((u, i) => {
      const at = Math.min(t.at + (together ? 0 : i * step), end - 60), T = clampN(end - at, 60, T0);
      const move = [{ at, transform: from, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, { at: at + T * 0.68, transform: over, easing: 'ease-in-out' }, { at: at + T, transform: rest }], seen = [{ at, opacity: 0 }, { at: at + T * 0.3, opacity: 1 }];
      if (exit) { const x = Math.max(exit(), at + T); seen.push({ at: x, opacity: 1 }, { at: Math.max(x + 1, Math.min(exit.end, x + exit.ms)), opacity: 0 }); }
      track(u, move, fx.start); track(u, seen, fx.start);
    });
    t.landed = landed;
  };

  /* ---------- The drawings ---------- */
  const note = () => svg('0 0 20 44', 'r8-nt', svgEl('ellipse', { cx: 8, cy: 37, rx: 7, ry: 5, transform: 'rotate(-20 8 37)' }), path('M13.200 4h1.800v32h-1.800z'));
  // Where a finger goes on a phone's keyboard to write a word, squeezed over the word itself: along as its letters, up and down as their keys.
  const ROW = new Map(['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].flatMap((r, i) => [...r].map((k) => [k, 24 + i * 27])));
  function way(text) {
    const list = [...text.normalize('NFD').toLowerCase()].filter((c) => /[^\p{M}]/u.test(c)), wide = list.map((c) => (/[iljtfr'.,!]/.test(c) ? 0.55 : /[mw]/.test(c) ? 1.5 : 1)), all = wide.reduce((a, b) => a + b, 0);
    let l = 0;
    const pts = list.flatMap((c, i) => { const x = ((l + wide[i] / 2) / all) * 100; l += wide[i]; return ROW.has(c) ? [[x, ROW.get(c)]] : []; });
    if (pts.length < 2) return null;
    const out = [pts[0]];   // a curve through them all
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b, c, d] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]];
      for (let s = 1; s <= 5; s++) { const u = s / 5, q = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3); out.push([q(0), q(1)]); }
    }
    return out;
  }
  const polar = (r, a) => `${n2(50 + r * Math.cos(a))} ${n2(50 + r * Math.sin(a))}`;
  const sector = (i, n, r, R, gap) => { const s = (2 * Math.PI) / n, a = i * s - Math.PI / 2, b = a + s, g = gap / r, G = gap / R; return `M${polar(R, a + G)}A${R} ${R} 0 0 1 ${polar(R, b - G)}L${polar(r, b - g)}A${r} ${r} 0 0 0 ${polar(r, a + g)}Z`; };
  const RING = many(8, (i) => sector(i, 8, 32, 47, 1.6));
  const CLAW = { hub: 'M-13-10H13L18 6Q0 15-18 6Z', arm: 'M-4 0C-34 8-42 34-31 58C-28 66-20 72-10 74L-14 63C-21 59-24 52-25 45C-27 29-20 16-2 10Z' };
  const BASE = 'M20 0H80L88 22Q88 28 82 28H18Q12 28 12 22Z', DRIFT = 'M0 100V62C6 40 14 36 22 44C30 18 44 10 54 34C62 20 74 22 80 42C88 34 96 42 100 60V100Z';
  const FOIL = 7, strip = (k) => { const a = (k / FOIL) * 114 - 1, b = ((k + 1) / FOIL) * 114 + 1.5; return `polygon(${n2(a)}% 0,${n2(b)}% 0,${n2(b - 5)}% 34%,${n2(b - 5.5)}% 40%,${n2(b - 14)}% 100%,${n2(a - 14)}% 100%,${n2(a - 5.5)}% 40%,${n2(a - 5)}% 34%)`; };
  function foil(host) { const f = extra({}, 'r8-foil', host); f.parts = many(FOIL, (k) => { const s = el('i'); s.style.clipPath = strip(k); f.append(s); return s; }); return f; }
  function doors(host) { return { l: extra({}, 'r8-d l', host), r: extra({}, 'r8-d r', host) }; }
  function dial() {
    const d = el('div', 'r8-dial'), tk = el('i', 'r8-tk');
    d.append(tk, el('b', 'r8-nd'));
    return Object.assign(d, { tk });
  }

  /* ---------- The fourteen ---------- */
  const rub = (m, t, f, at, ms) => f.parts.forEach((s, k) => { const a = at + (ms * k) / FOIL; m.run(t, s, [{ at: a, opacity: 1 }, { at: a + 50, opacity: 0 }]); });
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
    glide: {
      dress(t, key) {
        if (t.ico) thing(t, 'r8-chip', pic(t));
        t.way = JOINED.test(t.text) ? null : way(t.text);
        if (!t.way) return;
        const s = svg('0 0 100 100', '', path('M' + t.way.map((q) => q.map(n2).join(' ')).join('L')));
        s.setAttribute('preserveAspectRatio', 'none'); s.firstChild.setAttribute('vector-effect', 'non-scaling-stroke');
        t.tr = extra(t, 'r8-tr' + (key ? ' key' : ''), t.txt, el('i')); t.tr.firstChild.append(s); t.isKey = key;
      },
      play(m) {
        const list = m.words.filter((t) => t.way), size = list.map((t) => [t.tr.offsetWidth, t.tr.offsetHeight]);
        list.forEach((t, i) => {
          const [w, h] = size[i], ms = clampN(Math.min(t.next - t.at, 90 * t.n), 80, 620), end = Math.min(t.at + ms, m.till(t)), dot = extra(t, 'r8-dot', t.txt), a = t.way[0][0], b = t.way[t.way.length - 1][0], when = (x) => t.at + ((x - a) / Math.max(1, b - a)) * (end - t.at);
          const X = (x) => (x / 100) * w, pad = 0.12 * parseFloat(getComputedStyle(t.txt).fontSize);
          m.run(t, t.tr, [{ at: t.at, opacity: 1, transform: `translateX(${px(X(a) - w - pad)})` }, { at: end, opacity: 1, transform: `translateX(${px(X(b) - w + pad)})` }, ...(t.isKey ? [{ at: t.out, opacity: 1, transform: `translateX(${px(X(b) - w + pad)})` }] : [{ at: end + 90, opacity: 1, transform: `translateX(${px(X(b) - w + pad)})` }, { at: end + 420, opacity: 0, transform: `translateX(${px(X(b) - w + pad)})` }])]);
          m.run(t, t.tr.firstChild, [{ at: t.at, transform: `translateX(${px(w + pad - X(a))})` }, { at: end, transform: `translateX(${px(w - pad - X(b))})` }]);
          m.run(t, dot, [...t.way.filter((_, k) => k % 2 === 0 || k + 1 === t.way.length).map((q, k) => ({ at: when(q[0]), opacity: k ? 1 : 0, transform: `translate(${px(X(q[0]))}, ${px(((q[1] - 50) / 100) * h)})` })), { at: end + 110, opacity: 0, transform: `translate(${px(X(b))}, ${px(((t.way[t.way.length - 1][1] - 50) / 100) * h)})` }]);
          if (t.isKey) m.leave(t, t.tr.firstChild);
        });
      },
    },
    stainedglass: {
      dress(t, key) {
        if (t.ico) {
          const g = (k) => svg('0 0 100 100', '', ...RING.flatMap((d, i) => (i % 3 === k ? [path(d, 't' + (i % 3))] : [])));
          t.lit = many(3, (k) => { const e = el('i', 'r8-lit'); e.append(g(k)); return e; });
          t.eye = el('i', 'r8-eye'); t.eye.append(pic(t, 'ink'));
          thing(t, 'r8-pane', svg('0 0 100 100', 'dark', ...RING.map((d) => path(d)), svgEl('circle', { cx: 50, cy: 50, r: 28.500 })), ...t.lit, t.eye);
        }
        if (key) panel(t, 'glass');
      },
      play(m, { key }) {
        m.words.forEach((t) => { if (!t.lit) return; const at = m.here(t); [t.eye, ...t.lit].forEach((e, k) => m.run(t, e, [{ at: at + k * 80, opacity: 0 }, { at: at + k * 80 + 170, opacity: 1 }])); });
        if (key) { const k = m.key(key), w = key.sel.mask.offsetWidth * 1.01; m.wipe(key, key.sel.mask, key.sel.inner, k.at, k.ms, -w); m.leave(key, key.sel.mask); }
      },
    },
    stitches: {
      dress(t, key) {
        if (t.ico) thing(t, 'r8-patch', pic(t, 'ink'));
        t.seam = extra(t, 'r8-ru', t.word, el('i'));
        if (key) panel(t, 'sewn');
      },
      play(m, { key }) {
        const w = m.words.map((t) => t.seam.offsetWidth);
        m.words.forEach((t, i) => { const ms = clampN((t.next - t.at) * 0.9, 90, 420); m.wipe(t, t.seam, t.seam.firstChild, t.at + 40, ms, -w[i]); m.leave(t, t.seam); });
        if (key) { const k = m.key(key), W = key.sel.mask.offsetWidth * 1.01; m.wipe(key, key.sel.mask, key.sel.inner, k.at, k.ms, -W); m.leave(key, key.sel.mask); }
      },
    },
    beads: {
      dress(t, key) {
        if (t.ico) thing(t, 'r8-charm', el('b'), pic(t, 'ink'));
        if (!key) return;
        if (JOINED.test(t.text) || t.n > 10) { panel(t, ''); return; }
        t.word.classList.add('r8-bd'); t.string = extra(t, 'r8-thread', t.txt);
        t.land = landBy('translateX(0.7em)', 'translateX(-0.03em)', 'translateX(0em)');
      },
      play(m, { key }) {
        if (key?.string) m.show(key, key.string, key.at, 120);
        if (key?.sel) { const k = m.key(key), w = key.sel.mask.offsetWidth * 1.01; m.wipe(key, key.sel.mask, key.sel.inner, k.at, k.ms, -w); m.leave(key, key.sel.mask); }
      },
    },
    shelves: {
      dress(t, key) {
        t.dip = -1.1;
        t.board = extra(t, 'r8-sh');
        if (key) panel(t, 'book');
      },
      play(m, { key }) {
        m.words.forEach((t) => m.show(t, t.board, t.at, 120));
        if (key) { const k = m.key(key), h = key.sel.mask.offsetHeight * 1.02; m.wipe(key, key.sel.mask, key.sel.inner, k.at, k.ms, 0, h); m.leave(key, key.sel.mask); }
      },
    },
    neighbours: {
      dress(t, key) {
        if (t.ico) { t.room8 = el('i', 'r8-lit'); t.room8.append(pic(t, 'ink')); t.cur = [el('i', 'r8-cu l'), el('i', 'r8-cu r')]; const w = el('i', 'r8-in'); w.append(t.room8, ...t.cur); thing(t, 'r8-win', w); }
        if (key) { panel(t, 'blind'); t.slats = extra(t, 'r8-bl', t.sel.mask); }
      },
      play(m, { key }) {
        const w = Math.max(0, ...m.words.map((t) => (t.cur ? t.cur[0].offsetWidth : 0)));
        m.words.forEach((t) => {
          if (!t.cur) return;
          const at = m.here(t);
          m.run(t, t.room8, [{ at: at - 60, opacity: 0 }, { at: at + 60, opacity: 1 }]);
          t.cur.forEach((c, i) => m.run(t, c, [{ at: at + 40, transform: 'translateX(0px)', easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }, { at: at + 400, transform: `translateX(${px((i ? 1 : -1) * w * 0.78)})` }]));
        });
        if (!key) return;
        const { at, ms } = m.key(key), h = key.sel.mask.offsetHeight, down = at + ms * 0.36;
        m.run(key, key.slats, [{ at, transform: `translateY(${px(-h)})`, easing: 'ease-in' }, { at: down, transform: 'translateY(0px)', easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, { at: at + ms * 1.1, transform: `translateY(${px(-h * 0.9)})` }]);
        m.run(key, key.sel.inner, [{ at: down - 1, opacity: 0 }, { at: down, opacity: 1 }]); m.leave(key, key.sel.mask);
      },
    },
    jigsaw: {
      dress(t, key) {
        if (t.ico) thing(t, 'r8-piece' + (key ? ' on' : ''), el('b'), pic(t, 'ink'));
        if (key) { panel(t, 'piece' + (t.ico ? ' notch' : '')); t.sel.knob = extra(t, 'r8-kn', t.sel.mask); }
      },
      play(m, { key }) {
        if (!key) return;
        const { at, ms } = m.key(key);
        m.run(key, key.sel.mask, [{ at, opacity: 0, transform: 'translate(0.16em, -0.3em) rotate(5deg)', easing: 'cubic-bezier(0.4, 0, 0.6, 1)' }, { at: at + ms * 0.4, opacity: 1, transform: 'translate(0.1em, -0.14em) rotate(3deg)', easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' }, { at: at + ms * 0.75, opacity: 1, transform: 'translate(-0.02em, 0.02em) rotate(0deg)' }, { at: at + ms, opacity: 1, transform: 'translate(0em, 0em) rotate(0deg)' }]);
        m.leave(key, key.sel.inner); m.leave(key, key.sel.knob);
      },
    },
    popup: {
      dress(t, key) {
        if (t.ico) { t.up = el('i', 'r8-up'); t.up.append(pic(t, 'back'), pic(t)); thing(t, 'r8-pop', el('b'), t.up); }
        if (key) { t.word.classList.add('r8-fold'); t.crease = extra(t, 'r8-cr', t.txt); t.land = landBy('perspective(3em) rotateX(-88deg)', 'perspective(3em) rotateX(16deg)', 'perspective(3em) rotateX(0deg)', 560); }
      },
      play(m, { key }) {
        m.words.forEach((t) => {
          if (!t.up) return;
          const at = t.at + 60, T = (a) => `perspective(3em) rotateX(${a}deg)`;
          m.run(t, t.up, [{ at, transform: T(-88), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, { at: at + 330, transform: T(18), easing: 'ease-in-out' }, { at: at + 520, transform: T(0) }]);
        });
        if (key) m.show(key, key.crease);
      },
    },
    claw: {
      dress(t, key) {
        if (!key) return;
        const arm = (c) => svg('-50 -10 100 100', 'r8-arm ' + c, path(CLAW.arm)), h = extra(t, 'r8-hook', t.word, el('i'));
        t.arms = ['l', 'r'].map((c) => { const e = el('span', 'r8-a ' + c); e.append(arm(c)); h.append(e); return e; });
        h.append(svg('-50 -20 100 100', 'r8-hub', path(CLAW.hub)));
        t.hook = h;
        t.land = landBy('translateY(-1.1em)', 'translateY(0.03em)', 'translateY(0em)', 640, true);
      },
      play(m, { key }) {
        if (!key) return;
        const T = clampN(m.till(key) - key.at, 60, 640), at = key.at, down = at + T * 0.68, end = Math.max(down + 60, at + T);
        m.run(key, key.hook, [{ at, transform: 'translateY(-1.1em)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, { at: down, transform: 'translateY(0.03em)', easing: 'ease-in-out' }, { at: end, transform: 'translateY(0em)' }, { at: end + 60, transform: 'translateY(0em)', easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }, { at: end + 380, transform: 'translateY(-0.2em)' }]);
        m.show(key, key.hook, at, 110);
        key.arms.forEach((a, i) => m.run(key, a, [{ at: end - 40, transform: `rotate(${i ? 17 : -17}deg)` }, { at: end + 90, transform: 'rotate(0deg)' }]));
      },
    },
    scratchcard: {
      dress(t, key) {
        if (t.ico) { const p = el('i', 'r8-in'); p.append(pic(t, 'ink')); thing(t, 'r8-panel', p); t.foil = foil(t.ico); }
        if (key) { panel(t, 'card'); t.cover = foil(t.sel.mask); }
      },
      play(m, { key }) {
        m.words.forEach((t) => { if (t.foil) rub(m, t, t.foil, m.here(t) + 60, 330); });
        if (!key) return;
        const { at, ms } = m.key(key), s = key.sel;
        m.show(key, s.mask, key.at, 110); m.run(key, s.mask, [{ at: key.at, transform: 'translateY(0.16em)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, { at: key.at + 240, transform: 'translateY(0em)' }]);
        rub(m, key, key.cover, Math.min(at - 60, key.at + 340), ms);
      },
    },
    snowglobe: {
      dress(t, key) {
        if (t.ico) {
          const ball = el('i', 'r8-ball'), lit = el('i', 'r8-lit'); lit.append(pic(t));
          t.snow = many(9, (i) => { const f = el('i', 'r8-f'), u = (i + 0.5) / 9; f.style.cssText = `left:${n2(16 + u * 68)}%;top:${n2(74 + 9 * Math.sin(Math.PI * u) + hash(i, 5) * 5)}%;--z:${n2(0.05 + hash(i, 7) * 0.035)}em`; return f; });
          ball.append(lit, el('i', 'r8-dr'), ...t.snow, el('i', 'r8-gl')); t.lit = lit; t.globe = el('i', 'r8-gb'); t.globe.append(svg('0 0 100 28', 'r8-bs', path(BASE)), ball);
          thing(t, 'r8-globe', t.globe);
        }
        if (key) { panel(t, 'snowy'); const c = extra(t, 'r8-cap', t.sel.mask, svg('0 0 100 100', '', path(DRIFT))); c.firstChild.setAttribute('preserveAspectRatio', 'none'); t.cap = c; t.falls = many(5, (i) => { const f = extra(t, 'r8-f out', t.sel.mask); f.style.cssText = `left:${n2(9 + i * 20 + hash(i, 3) * 7)}%;--z:${n2(0.06 + hash(i, 9) * 0.03)}em`; return f; }); }
      },
      play(m, { key }) {
        m.words.forEach((t) => {
          if (!t.snow) return;
          const at = m.here(t), r = (a) => ({ transform: `rotate(${a}deg)` });
          m.run(t, t.globe, [{ at, ...r(0) }, { at: at + 70, ...r(-9) }, { at: at + 160, ...r(8) }, { at: at + 250, ...r(-5) }, { at: at + 330, ...r(0) }]);
          t.snow.forEach((f, i) => { const x = (hash(i, 12) - 0.5) * 0.44, y = -0.3 - hash(i, 13) * 0.5; m.run(t, f, [{ at: at + 30, transform: 'translate(0em, 0em)', easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' }, { at: at + 250, transform: `translate(${n2(x)}em, ${n2(y)}em)`, easing: 'cubic-bezier(0.4, 0, 0.8, 0.8)' }, { at: at + 900 + hash(i, 4) * 500, transform: `translate(${n2(x * 0.3)}em, 0em)` }]); });
        });
        if (!key) return;
        const { at, ms } = m.key(key), s = key.sel;
        m.run(key, s.inner, [{ at, opacity: 0 }, { at: at + 110, opacity: 1 }]); m.leave(key, s.mask);
        m.run(key, key.cap, [{ at: at + ms * 0.45, opacity: 0, transform: 'scaleY(0)' }, { at: at + ms * 0.5, opacity: 1, transform: 'scaleY(0.1)', easing: 'ease-out' }, { at: at + ms * 1.9, opacity: 1, transform: 'scaleY(1)' }]);
        key.falls.forEach((f, i) => { const a = at + ms * 0.15 + i * 55; m.run(key, f, [{ at: a, opacity: 0, transform: 'translateY(-0.7em)' }, { at: a + 60, opacity: 1, transform: 'translateY(-0.55em)' }, { at: a + 330, opacity: 1, transform: 'translateY(0em)' }, { at: a + 360, opacity: 0, transform: 'translateY(0em)' }]); });
      },
    },
    lift: {
      dress(t, key) {
        t.dip = 1.7;
        if (t.ico) { const c = el('i', 'r8-in'); c.append(pic(t, 'ink')); t.gates = doors(c); thing(t, 'r8-car', c); }
        if (key) { panel(t, 'car'); t.doors = doors(t.sel.mask); }
      },
      play(m, { key }) {
        const open = (t, d, w, at, ms, k) => [[d.l, -1], [d.r, 1]].forEach(([e, s]) => m.run(t, e, [{ at, transform: 'translateX(0px)', easing: 'cubic-bezier(0.5, 0, 0.2, 1)' }, { at: at + ms, transform: `translateX(${px(s * w * k)})` }]));
        const w = Math.max(0, ...m.words.map((t) => (t.gates ? t.gates.l.offsetWidth : 0)));
        m.words.forEach((t) => { if (t.gates) open(t, t.gates, w, m.here(t) + 60, 380, 0.76); });
        if (!key) return;
        const { at, ms } = m.key(key), W = key.doors.l.offsetWidth, shut = at + ms * 0.32;
        [[key.doors.l, -1], [key.doors.r, 1]].forEach(([e, s]) => m.run(key, e, [{ at, transform: `translateX(${px(s * W)})`, easing: 'ease-in' }, { at: shut, transform: 'translateX(0px)' }, { at: shut + 50, transform: 'translateX(0px)', easing: 'cubic-bezier(0.5, 0, 0.2, 1)' }, { at: at + ms * 1.25, transform: `translateX(${px(s * W * 0.93)})` }]));
        m.run(key, key.sel.inner, [{ at: shut - 1, opacity: 0 }, { at: shut, opacity: 1 }]); m.leave(key, key.sel.mask);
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
  const SHADE = (o) => [[0.07, o.ico], [0.052, o.ico], [0.036, o.bg], [0.018, o.bg]];   // Pop-up: a shadow set off from its letter, so that the letter keeps its edge
  const PIC = { score: 1.06, tuner: 1.06, glide: 1.4, stainedglass: 1.52, stitches: 1.4, beads: 1.2, shelves: 1.06, neighbours: 1.36, jigsaw: 1.26, popup: 1.36, claw: 1.06, scratchcard: 1.54, snowglobe: 1.38, lift: 1.26 };
  const ONPANEL = new Set(['stainedglass', 'stitches', 'shelves', 'neighbours', 'jigsaw', 'scratchcard', 'snowglobe', 'lift']);
  const threads = (id, c, word) => id === 'beads' && c.key && !JOINED.test(word) && graphemes(word).length <= 10;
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
  const wide = (x, word) => x.measureText(word).width;
  const cardWidth = (id) => (x, st, word, p) => {
    const c = st.plan.get(word) || {}, key = c.key && (ONPANEL.has(id) || (id === 'beads' && !threads(id, c, word)));
    return (c.id ? PIC[id] * p : 0) + (threads(id, c, word) ? graphemes(word).length * 0.89 * p : wide(x, word)) + (key ? 0.22 * p : 0);
  };
  const disc = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const shape = (x, d, l, t, k, c, ky = k) => { x.save(); x.translate(l, t); x.scale(k, ky); x.fillStyle = c; x.fill(new Path2D(d)); x.restore(); };
  const dashes = (x, p, w, a, b, c) => { x.save(); x.strokeStyle = c; x.lineWidth = w * p; x.setLineDash([a * p, b * p]); x.stroke(); x.restore(); };
  function hatch(o, l, t, w, h, r, clip) {   // the silver
    const { x, p } = o; x.save(); o.roundRect(x, l, t, w, h, r); x.clip(); clip?.();
    x.fillStyle = o.ico; x.fillRect(l, t, w, h); x.fillStyle = o.mix(o.ico, 80, o.cur);
    for (let k = -h; k < w + h; k += 0.2 * p) { x.beginPath(); x.moveTo(l + k, t + h); x.lineTo(l + k + 0.1 * p, t + h); x.lineTo(l + k + 0.1 * p + h * 0.46, t); x.lineTo(l + k + h * 0.46, t); x.fill(); }
    x.restore();
  }
  /* A picture's thing, from l, the letters' middle at m. */
  const THINGS = {
    glide: (o, id, l, m) => { const { x, p } = o; x.fillStyle = o.mix(o.cur, 20, o.bg); o.roundRect(x, l, m - 0.56 * p, 1.2 * p, 1.12 * p, 0.3 * p); x.fill(); o.picture(id, l + 0.6 * p, m, 0.8 * p, o.cur); },
    stainedglass: (o, id, l, m) => { const { x, p } = o, k = 0.0134 * p; disc(x, l + 0.67 * p, m, 0.67 * p, o.ico); disc(x, l + 0.67 * p, m, 0.64 * p, o.bg); RING.forEach((d, i) => shape(x, d, l, m - 0.67 * p, k, [o.ico, o.mix(o.cur, 82, o.ico), o.mix(o.ico, 66, o.bg)][i % 3])); disc(x, l + 0.67 * p, m, 0.4 * p, o.cur); o.picture(id, l + 0.67 * p, m, 0.62 * p, o.bg); },
    stitches: (o, id, l, m) => { const { x, p } = o; disc(x, l + 0.6 * p, m, 0.6 * p, o.cur); x.beginPath(); x.arc(l + 0.6 * p, m, 0.51 * p, 0, 7); dashes(x, p, 0.04, 0.11, 0.07, o.ico); o.picture(id, l + 0.6 * p, m, 0.72 * p, o.bg); },
    beads: (o, id, l, m) => { const { x, p } = o; x.strokeStyle = o.ico; x.lineWidth = 0.04 * p; x.beginPath(); x.arc(l + 0.51 * p, m - 0.58 * p, 0.1 * p, 0, 7); x.stroke(); disc(x, l + 0.51 * p, m, 0.51 * p, o.ico); o.picture(id, l + 0.51 * p, m, 0.66 * p, o.bg); },
    neighbours: (o, id, l, m) => { const { x, p } = o, t = m - 0.56 * p; x.fillStyle = o.ico; x.fillRect(l, t, 1.12 * p, 1.12 * p); x.fillRect(l - 0.09 * p, t + 1.09 * p, 1.3 * p, 0.09 * p); x.fillStyle = o.cur; x.fillRect(l + 0.17 * p, t + 0.055 * p, 0.78 * p, 1 * p); o.picture(id, l + 0.56 * p, m, 0.72 * p, o.bg); },
    jigsaw: (o, id, l, m) => { const { x, p } = o; x.fillStyle = o.ico; o.roundRect(x, l, m - 0.51 * p, 1.02 * p, 1.02 * p, 0.07 * p); x.fill(); disc(x, l + 1.09 * p, m, 0.145 * p, o.ico); o.picture(id, l + 0.51 * p, m, 0.8 * p, o.bg); },
    popup: (o, id, l, m) => { const { x, p } = o; for (const [k, c] of SHADE(o)) o.picture(id, l + (0.62 + k) * p, m - (0.06 - k * 0.88) * p, 1.14 * p, c); o.picture(id, l + 0.62 * p, m - 0.06 * p, 1.14 * p, o.cur); x.fillStyle = o.mix(o.ico, 62, o.bg); x.fillRect(l + 0.07 * p, m + 0.55 * p, 1.1 * p, 0.05 * p); },
    scratchcard: (o, id, l, m) => { const { x, p } = o, t = m - 0.53 * p; x.fillStyle = o.cur; o.roundRect(x, l, t, 1.3 * p, 1.06 * p, 0.09 * p); x.fill(); hatch(o, l, t, 1.3 * p, 1.06 * p, 0.09 * p, () => { x.beginPath(); for (const a of [0, 1.14]) { x.moveTo(l + a * p, t); x.lineTo(l + (a + 0.2) * p, t); x.lineTo(l + (a + 0.02) * p, t + 1.06 * p); x.lineTo(l + (a - 0.2) * p, t + 1.06 * p); x.closePath(); } x.clip(); }); o.picture(id, l + 0.65 * p, m, 0.84 * p, o.bg); },
    snowglobe: (o, id, l, m) => {
      const { x, p } = o, r = 0.6 * p, cx = l + r, cy = m - 0.06 * p, snow = o.mix(o.cur, 40, '#FFFFFF');
      shape(x, BASE, l + 0.1 * p, cy + 0.48 * p, 0.01 * p, o.ico); disc(x, cx, cy, r, o.bg); disc(x, cx, cy, r, o.mix(o.ico, 30, o.bg));
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip(); o.picture(id, cx, cy - 0.02 * p, 0.76 * p, o.cur); x.fillStyle = snow; x.beginPath(); x.ellipse(cx, cy + 0.8 * p, 0.72 * p, 0.35 * p, 0, 0, 7); x.fill();
      for (let i = 0; i < 11; i++) { const a = hash(i, 2) * 6.283, d = Math.sqrt(hash(i, 3)) * r * 0.86; disc(x, cx + Math.cos(a) * d, cy + Math.sin(a) * d, (0.025 + hash(i, 5) * 0.018) * p, snow); }
      x.restore(); x.strokeStyle = o.ico; x.lineWidth = 0.045 * p; x.beginPath(); x.arc(cx, cy, r - 0.022 * p, 0, 7); x.stroke();
    },
    lift: (o, id, l, m) => { const { x, p } = o, t = m - 0.58 * p; x.fillStyle = o.ico; x.fillRect(l, t, 1.02 * p, 1.16 * p); x.fillStyle = o.cur; x.fillRect(l + 0.17 * p, t + 0.055 * p, 0.68 * p, 1.08 * p); x.fillStyle = o.ico; x.beginPath(); x.moveTo(l + 0.51 * p, t - 0.17 * p); x.lineTo(l + 0.6 * p, t - 0.05 * p); x.lineTo(l + 0.42 * p, t - 0.05 * p); x.fill(); o.picture(id, l + 0.51 * p, m, 0.78 * p, o.bg); },
  };
  /* What goes over the panel of a picked word: l, t, w and h are the panel's. */
  const PANELS = {
    stainedglass: ({ x, p, ...o }, l, t, w, h) => { x.save(); o.roundRect(x, l, t, w, h, 0.09 * p); x.clip(); const at = [0, 0.17, 0.39, 0.58, 0.81, 1.2], d = h * 0.25; at.slice(0, -1).forEach((a, i) => { x.fillStyle = [o.cur, o.mix(o.cur, 88, o.ico), o.mix(o.cur, 88, '#FFFFFF'), o.cur, o.mix(o.cur, 88, o.ico)][i]; x.beginPath(); x.moveTo(l + a * w + (i ? d / 2 : -9), t); x.lineTo(l + w + 9, t); x.lineTo(l + w + 9, t + h); x.lineTo(l + a * w - (i ? d / 2 : 9), t + h); x.fill(); if (i) { x.strokeStyle = o.mix(o.cur, 58, o.ico); x.lineWidth = 0.03 * p; x.beginPath(); x.moveTo(l + a * w + d / 2, t); x.lineTo(l + a * w - d / 2, t + h); x.stroke(); } }); x.restore(); },
    stitches: ({ x, p, ...o }, l, t, w, h) => { o.roundRect(x, l + 0.06 * p, t + 0.06 * p, w - 0.12 * p, h - 0.12 * p, 0.05 * p); dashes(x, p, 0.035, 0.11, 0.07, o.mix(o.ico, 80, o.bg)); },
    shelves: ({ x, p, ...o }, l, t, w, h) => { x.fillStyle = o.ico; x.fillRect(l + 0.06 * p, t, 0.04 * p, h); x.fillRect(l + w - 0.1 * p, t, 0.04 * p, h); },
    neighbours: ({ x, p, ...o }, l, t, w) => { x.fillStyle = o.ico; x.fillRect(l, t, w, 0.13 * p); },
    jigsaw: ({ x, p, ...o }, l, t, w) => disc(x, l + w - 0.42 * p, t - 0.06 * p, 0.15 * p, o.cur),
    snowglobe: ({ x, p, ...o }, l, t, w) => shape(x, DRIFT, l - 0.03 * p, t - 0.14 * p, (w + 0.06 * p) / 100, o.mix(o.cur, 40, '#FFFFFF'), 0.002 * p),
    lift: ({ x, p, ...o }, l, t, w, h) => { x.fillStyle = o.ico; x.fillRect(l, t, 0.06 * p, h); x.fillRect(l + w - 0.06 * p, t, 0.06 * p, h); },
  };
  const ROWS = {   // what stands above, under or behind a word, picked or not. l, w: the word with its picture; tl, tw: its letters
    score: ({ x, p, ...o }, q, c, bl, last) => {
      const t = bl - o.cap - 0.66 * p, w = q.w + (last ? 0.04 : 0.28) * p, n = c.key ? clampN(Math.ceil(graphemes(q.word).length / 2), 2, 4) : 1, low = Math.floor(hash(seedOf(q.word), 1) * (c.key ? 3 : 6));
      x.fillStyle = o.ico; for (let k = 0; k < 5; k++) x.fillRect(q.l - 0.04 * p, t + k * 0.11 * p, w + 0.04 * p, Math.max(1.5, 0.02 * p));
      for (let k = 0; k < n; k++) { const cx = q.l + ((k + 0.5) / n) * q.w, y = t + 0.44 * p - (low + k * 1.4) * 0.055 * p; x.save(); x.translate(cx, y); x.rotate(-0.35); x.fillStyle = o.cur; x.beginPath(); x.ellipse(0, 0, 0.09 * p, 0.062 * p, 0, 0, 7); x.fill(); x.restore(); x.fillRect(cx + 0.062 * p, y - 0.4 * p, 0.024 * p, 0.39 * p); }
    },
    glide: ({ x, p, ...o }, q, c, bl) => { const pts = c.key && !JOINED.test(q.word) && way(q.word); if (!pts) return; x.strokeStyle = o.ico; x.lineWidth = 0.075 * p; x.lineCap = x.lineJoin = 'round'; x.beginPath(); pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](q.tl + (a / 100) * q.tw, bl + (0.2 + b * 0.0036) * p)); x.stroke(); },
    stitches: ({ x, p, ...o }, q, c, bl) => { x.beginPath(); x.moveTo(q.l, bl + 0.36 * p); x.lineTo(q.l + q.w, bl + 0.36 * p); dashes(x, p, 0.07, 0.17, 0.1, o.ico); },
    beads: ({ x, p, ...o }, q, c, bl) => { if (!threads('beads', c, q.word)) return; x.fillStyle = o.ico; x.fillRect(q.tl - 0.2 * p, bl - o.cap / 2 - 0.022 * p, q.tw + 0.4 * p, 0.045 * p); },
    shelves: ({ x, p, ...o }, q, c, bl, last) => { x.fillStyle = o.ico; x.fillRect(q.l - 0.14 * p, bl + 0.02 * p, q.w + (last ? 0.28 : 0.5) * p, 0.075 * p); },
    popup: ({ x, p, ...o }, q, c, bl) => { if (!c.key) return; x.fillStyle = o.mix(o.ico, 62, o.bg); x.fillRect(q.tl, bl + 0.1 * p, q.tw, 0.05 * p); for (const [k, c] of SHADE(o)) { x.fillStyle = c; x.fillText(q.word, q.tl + k * p, bl + k * 0.88 * p); } },
    claw: ({ x, p, ...o }, q, c, bl) => {
      if (!c.key) return;
      const cx = q.l + q.w / 2, y = bl - o.cap - 0.62 * p, k = 0.01 * p, g = x.createLinearGradient(0, y - 0.7 * p, 0, y); g.addColorStop(0, o.mix(o.ico, 0, 'transparent')); g.addColorStop(1, o.ico);
      x.fillStyle = g; x.fillRect(cx - 0.025 * p, y - 0.7 * p, 0.05 * p, 0.7 * p);
      for (const s of [1, -1]) { x.save(); x.translate(cx, y); x.scale(s * k, k); x.fillStyle = o.ico; x.fill(new Path2D(CLAW.arm)); x.restore(); }
      shape(x, CLAW.hub, cx, y, k, o.ico);
    },
  };
  const LEAD = { score: 1.9, glide: 1.6, claw: 1.76, stitches: 1.5 };
  const drawCard = (id) => (all) => {
    const o = { ...all, ico: all.v('--ico', all.cur) }, { x, p, rows, st, cap } = o;
    for (const behind of [true, false]) rows.forEach((r) => r.words.forEach((q, j) => {
      const c = st.plan.get(q.word) || {}, m = r.bl - cap / 2, on = c.key && (ONPANEL.has(id) || (id === 'beads' && !threads(id, c, q.word))), room = c.id ? PIC[id] * p : 0;
      q.tl = q.l + room + (on ? 0.09 * p : 0); q.tw = q.w - room - (on ? 0.22 * p : 0);
      if (behind) { x.save(); ROWS[id]?.(o, q, c, r.bl, j + 1 === r.words.length); x.restore(); return; }
      if (on) { const l = q.tl - 0.15 * p, t = r.bl - cap - 0.26 * p, w = q.tw + 0.3 * p, h = cap + (id === 'shelves' ? 0.26 : 0.54) * p; x.fillStyle = o.cur; o.roundRect(x, l, t, w, h, 0.08 * p); x.fill(); x.save(); PANELS[id]?.(o, l, t, w, h); x.restore(); }
      if (c.id) { x.save(); (THINGS[id] || ((e, pid, l, y) => e.picture(pid, l + 0.47 * p, y, 0.94 * p, e.ico)))(o, c.id, q.l, m); x.restore(); }
      if (threads(id, c, q.word)) {
        graphemes(q.word).forEach((g, i) => { const cx = q.tl + (i + 0.5) * 0.89 * p, f = x.createRadialGradient(cx - 0.14 * p, m - 0.19 * p, 0, cx - 0.14 * p, m - 0.19 * p, 0.5 * p); f.addColorStop(0, o.mix(o.cur, 62, '#FFFFFF')); f.addColorStop(1, o.cur); disc(x, cx, m, 0.435 * p, f); });
        o.setFont(x, st.font, p * 0.66); x.fillStyle = o.bg; x.textAlign = 'center'; graphemes(q.word).forEach((g, i) => x.fillText(g, q.tl + (i + 0.5) * 0.89 * p, r.bl - cap * 0.17)); o.setFont(x, st.font, p); return;
      }
      x.fillStyle = on ? o.bg : o.cur; x.fillText(q.word, q.tl, r.bl);
    }));
    if (id === 'tuner') {
      const W = 9 * p, l = (o.W - W) / 2, b = o.bottom + 0.62 * p, g = x.createLinearGradient(l, 0, l + W, 0); g.addColorStop(0, o.mix(o.ico, 0, 'transparent')); g.addColorStop(0.34, o.ico); g.addColorStop(0.66, o.ico); g.addColorStop(1, o.mix(o.ico, 0, 'transparent'));
      x.fillStyle = g; for (let k = 0; k <= 72; k++) { const big = k % 5 === 1; x.fillRect(l + k * 0.124 * p, b - (big ? 0.34 : 0.18) * p, (big ? 0.035 : 0.02) * p, (big ? 0.34 : 0.18) * p); }
      x.fillStyle = o.cur; o.roundRect(x, o.W / 2 - 0.03 * p, b - 0.62 * p, 0.06 * p, 0.62 * p, 0.03 * p); x.fill();
    }
  };
  window.spKit.cards = { ...window.spKit.cards, ...Object.fromEntries(Object.keys(KINDS).map((id) => [id, { scene: 'card', lead: LEAD[id] || 1.42, maxEm: 0.12, room: id === 'tuner' ? [0, 0, 0.8] : id === 'claw' || id === 'score' ? [0, 0.4, 0] : undefined, prep: planOf, width: cardWidth(id), draw: drawCard(id) }])) };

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

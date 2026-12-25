// The time, on every style (24 Dec 2026, Miguel: "on every style. always add the current time somewhere and has to match the
// style and vibe of the style chosen"). Always on, 24-hour, no setting.
//
// Two ways it is drawn:
//   1. #now, one clock in the top band beside the full-screen button (16 to 68 px from the top), which every layout already
//      keeps clear of lyrics. It outlives the lines, so a new line never redraws it. DRESS says what each style writes round
//      the digits (words, a date, a digit at a time), CLOCK_CSS how it looks. It uses the style's own font and colours
//      (--line-font, --cur, --ctx...), so a font change, album colours and "All from cover" carry over by themselves.
//   2. .now-in, a clock inside a layout that already has a place for the time: Rewind's tape display, Teletext's header,
//      Receipt's dashed line, Mixtape's band and Source's status bar ask for one with nowIn() (lyrical.js). While one is on screen #now is hidden.
//   Afterglow and Rebus came with their own large clock (#spClock, special.js); #now stands in where that one is left out
//   (short screens, and songs without lyrics).
//
// A NEW STYLE gets a plain clock in its own font and neighbouring-line colour without doing anything. To give it its own
// look, add a rule to CLOCK_CSS and, if it writes more than the digits, an entry to DRESS. Test: lyrics-tests/clock.py.
(() => {
  const two = (n) => String(n).padStart(2, '0');
  const date = (o) => (d) => d.toLocaleDateString('en-GB', o).replace(',', '');
  const DRESS = {
    subtitle: { pre: '[', post: ']' },                                             // as captions mark a sound: [music]
    songbook: { pre: '– ', post: ' –' },                                          // a page number at the head of the page
    notebook: { pre: date({ day: 'numeric', month: 'short' }), gap: ', ' },
    typewriter: { pre: date({ day: 'numeric', month: 'long', year: 'numeric' }), gap: ', ' },   // the date at the head of a letter
    headline: { pre: date({ weekday: 'long', day: 'numeric', month: 'long' }), gap: ' ' },      // the masthead's dateline
    stamp: { pre: date({ day: '2-digit', month: 'short' }), gap: ' ' },            // a date stamp
    arcade: { pre: () => 'Time' },
    comic: { pre: () => 'Meanwhile', gap: ', ' },                                  // the narrator's box
    latetexts: { pre: () => 'Today', gap: ' ' }, voicenote: { pre: () => 'Today', gap: ' ' },
    blueprint: { pre: () => 'Time' },
    source: { pre: '// ' },                                                        // a comment; with lyrics on, it is in the editor's status bar
  };
  /* What a digit does when it changes, once a minute at most per digit. Styles not named: a short rise, as #spClock. Stamped,
     printed and screen-drawn ones just change, as the real thing does. */
  const RISE = [[{ opacity: 0, transform: 'translateY(0.35em)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }];
  const POP = [[{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(0.95)', offset: 0.65 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }];
  const CHANGE = {
    flipboard: [[{ transform: 'rotateX(-90deg)' }, { transform: 'rotateX(14deg)', offset: 0.72 }, { transform: 'none' }], { duration: 300 }],
    bounce: [[{ opacity: 0, transform: 'translateY(-1em)' }, { opacity: 1, transform: 'translateY(0.08em)', offset: 0.7 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }],
    static: [[{ opacity: 0.35, transform: 'translate(0.16em, 0)' }, { opacity: 0.7, transform: 'translate(-0.1em, 0.05em)', offset: 0.34 }, { opacity: 0.5, transform: 'translate(0.05em, -0.04em)', offset: 0.67 }, { transform: 'none' }], { duration: 300, easing: 'step-end' }],
    carousel: [[{ transform: 'rotateY(80deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }],
    concertina: [[{ transform: 'scaleY(0.1)' }, { transform: 'scaleY(1.12)', offset: 0.6 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' }],
    gravity: [[{ opacity: 0, transform: 'translateY(-1.1em) rotate(-20deg)' }, { opacity: 1, transform: 'translateY(0.04em)', offset: 0.62 }, { transform: 'translateY(-0.08em)', offset: 0.8 }, {}], { duration: 460, easing: 'ease-in' }],
    punch: POP, confetti: POP, sticker: POP, comic: POP, stickynotes: POP,
  };
  for (const k of ['slice', 'wordsearch', 'led', 'teletext', 'terminal', 'typewriter', 'arcade', 'rewind', 'receipt', 'stamp', 'karaoke', 'echo', 'overprint', 'chrome', 'horizon']) CHANGE[k] = null;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const now = el('aside'); now.id = 'now';   // a landmark of its own, since it is outside the lyrics
  now.setAttribute('aria-label', 'Time');
  const say = el('time', 'sr'), box = el('span', 'nw');   // read out once as "21:47"; the drawn digits are hidden from readers
  box.setAttribute('aria-hidden', 'true');
  now.append(say, box);

  let style = '', shown = '', day = '', timer = 0;
  const hm = (d) => two(d.getHours()) + ':' + two(d.getMinutes());
  const face = (d, sec) => hm(d) + (sec ? '/' + two(d.getSeconds()) : '');   // Teletext wrote its seconds after a stroke

  function draw(d) {
    const t = hm(d), dress = DRESS[currentStyle] || {}, sameStyle = style === currentStyle;
    const pre = typeof dress.pre === 'function' ? dress.pre(d) : dress.pre || '';
    const old = sameStyle && day === pre ? [...box.querySelectorAll('.d')].map((x) => x.textContent) : null;
    if (!old) {
      const digit = () => el('i', 'd'), h = el('b', 'h'), m = el('b', 'm');
      h.append(digit(), digit()); m.append(digit(), digit());
      const time = el('span', 't');
      time.append(h, el('i', 'c', ':'), m);
      box.replaceChildren();
      if (pre) box.append(el('span', 'pre', pre + (dress.gap || '')));
      box.append(time);
      if (dress.post) box.append(el('span', 'post', dress.post));
    }
    const time = box.querySelector('.t');
    time.dataset.t = box.dataset.t = t;   // Karaoke's fill, the copies behind Echo's and Overprint's digits and Slice's lower half
    const move = currentStyle in CHANGE ? CHANGE[currentStyle] : RISE;
    box.querySelectorAll('.d').forEach((x, i) => {
      const c = t.replace(':', '')[i];
      if (x.textContent === c) return;
      x.textContent = c;
      if (old && move && !noMotion() && !now.hidden) x.animate(...move);
    });
    say.textContent = say.dateTime = t;
    style = currentStyle; shown = t; day = pre;
  }
  /* Karaoke fills its digits through the minute, one step a second; Teletext shows seconds. The rest wake once a minute. */
  const everySecond = () => currentStyle === 'karaoke' || currentStyle === 'teletext';
  function tick() {
    clearTimeout(timer);
    if (document.hidden) return;   // drawn again on return
    const d = new Date();
    if (hm(d) !== shown || style !== currentStyle) draw(d);
    if (currentStyle === 'karaoke') box.style.setProperty('--fill', noMotion() ? '0%' : (100 - ((d.getSeconds() + 1) / 60) * 100).toFixed(1) + '%');
    for (const x of document.querySelectorAll('#stage .now-in')) { const t = face(d, x.dataset.sec); if (x.textContent !== t) { x.textContent = t; x.dateTime = hm(d); } }
    timer = setTimeout(tick, everySecond() ? 1010 - d.getMilliseconds() : (60 - d.getSeconds()) * 1000 + 20 - d.getMilliseconds());
  }
  /* A clock for a layout to place (see nowIn in lyrical.js). */
  window.clockEl = (cls, sec) => {
    const x = el('time', 'now-in ' + cls), d = new Date();
    if (sec) x.dataset.sec = '1';
    x.textContent = face(d, sec); x.dateTime = hm(d);
    return x;
  };

  const css = el('style'); css.id = 'clockStyles'; css.textContent = CLOCK_CSS();
  document.head.append(css);
  $('screen').append(now);
  renderHooks.push(() => {
    if (style !== currentStyle) tick();
    const own = $('spClock'), hide = !!own && !own.hidden && (currentStyle === 'afterglow' || currentStyle === 'rebus');
    if (now.hidden !== hide) now.hidden = hide;
  });
  document.addEventListener('visibilitychange', tick);
  tick();
  invalidate();   // a line may have been drawn before this file arrived, without the clock some layouts hold

  function CLOCK_CSS() { return `
  #now {
    --px: clamp(22px, min(5.4cqh, 7.4cqw), 48px); --x: max(24px, 4cqw, env(safe-area-inset-left));
    position: absolute; z-index: 4; top: max(16px, env(safe-area-inset-top)); left: var(--x); height: 52px; display: flex; align-items: center; pointer-events: none;
    font-family: var(--line-font); font-weight: var(--line-weight); font-stretch: var(--line-stretch); letter-spacing: var(--line-tracking); font-synthesis: none;
    font-size: calc(var(--px) * var(--font-fit)); line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; color: var(--ctx);
  }
  #now[hidden], #stage:has(.now-in) ~ #now { display: none; }
  #now i, #now b { font-style: normal; font-weight: inherit; display: inline-block; }
  #now .t { position: relative; display: inline-block; }
  #now .pre { white-space: pre; }
  html.lk-burn #now { translate: var(--lk-bx, 0) var(--lk-by, 0); }
  @container screen (max-height: 340px) { #now { --px: 22px; top: 8px; height: 40px; } }
  /* A song without lyrics shows its cover on a colour from the cover: the clock keeps its style and takes that screen's ink */
  html.has-art #now { --bg: var(--art-bg); --fg: var(--art-fg); --cur: var(--art-fg); --ctx: var(--art-fg); --ctx-far: var(--art-fg); --lit: var(--art-fg); --unsung: var(--art-fg); --accent: var(--art-fg);
    --row2: var(--art-fg); --w2: var(--art-fg); --w3: var(--art-fg); --clock: var(--art-fg); --osd: var(--art-fg); --fs-fg: var(--art-fg); --link: var(--art-fg); --haze-glow: transparent; --cur-shadow: none; --ctx-shadow: none; }

  /* Spotlight's and Credits' lines roll away under the top edge: gone before they reach the clock */
  #stage:is([data-layout="spotlight"], [data-layout="credits"])::before { height: max(16cqh, 128px); background: linear-gradient(var(--bg) 74px, transparent); }

  /* Where the digits are small, their colour is part of the way from the neighbouring lines to the current one */
  /* ---------- Classic ---------- */
  html[data-style="amber"] #now .c { color: var(--cur); }
  html[data-style="spotlight"] #now { --x: 9cqw; & .m { color: var(--cur); } }   /* the minute in the light, the hour out of it */
  html[data-style="subtitle"] #now { color: color-mix(in oklab, var(--cur) 65%, var(--ctx)); font-weight: 600; font-size: calc(var(--px) * var(--font-fit) * 0.8); }
  html:is([data-style="cover"], [data-style="sleeve"]) #now { color: color-mix(in oklab, var(--cur) 65%, var(--ctx)); font-weight: 700; font-size: calc(var(--px) * var(--font-fit) * 0.72); }
  /* ---------- Calm ---------- */
  html[data-style="songbook"] #now { --x: 9cqw; color: color-mix(in oklab, var(--cur) 65%, var(--ctx)); font-weight: 500; font-variant-numeric: oldstyle-nums; font-size: calc(var(--px) * var(--font-fit) * 0.78); }
  html[data-style="notebook"] #now {   /* written on the ruled line above the first line of lyrics */
    --x: 9cqw; top: calc(round(up, 76px, var(--rule)) - var(--rule)); height: var(--rule); font-size: min(calc(var(--rule) * 0.66), calc(var(--px) * var(--font-fit))); line-height: var(--rule);
  }
  html[data-style="aurora"] #now { font-weight: 300; font-stretch: 100%; color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 1.1); }
  html[data-style="credits"] #now { color: color-mix(in oklab, var(--cur) 65%, var(--ctx)); left: 0; right: 0; justify-content: center; font-weight: 500; letter-spacing: 0.32em; text-indent: 0.32em; font-size: calc(var(--px) * var(--font-fit) * 0.7); }
  html[data-style="typewriter"] #now { color: color-mix(in oklab, var(--cur) 65%, var(--ctx)); --x: 10cqw; font-size: calc(var(--px) * var(--font-fit) * 0.72); }
  html[data-style="haze"] #now { text-shadow: 0 0 0.26em var(--haze-glow, var(--ctx-far)); font-size: calc(var(--px) * var(--font-fit) * 1.05); }
  /* ---------- Bold ---------- */
  html:is([data-style="solo"], [data-style="contrast"], [data-style="flash"], [data-style="punch"]) #now { color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 1.12); }
  html[data-style="flash"] #now .c { color: var(--accent); }
  html[data-style="poster"] #now .nw { background: var(--cur); color: var(--bg); padding: 0.12em 0.3em 0.14em; }
  html[data-style="outline"] #now { font-size: calc(var(--px) * var(--font-fit) * 1.12); -webkit-text-fill-color: transparent; -webkit-text-stroke: max(1.4px, 0.034em) var(--ctx); letter-spacing: 0.01em; }
  html[data-style="neon"] #now { & .h { color: var(--cur); text-shadow: var(--cur-shadow); } & .m { text-shadow: var(--ctx-shadow); } }
  html:not(.screen-portrait) #stage[data-layout="duo"] ~ #now {   /* either side of the seam: the hour on the ink panel, the minute on the pale one */
    left: 0; right: 0; & .nw { width: 100%; } & .t { display: grid; grid-template-columns: 1fr 1fr; } & .c { display: none; }
    & .h { text-align: right; padding-right: 0.24em; color: var(--cur); } & .m { padding-left: 0.24em; color: rgba(13, 11, 10, 0.74); }
  }
  html[data-style="stack"] #now {   /* a row for the hour and a row for the minute, as the lyrics are stacked */
    font-size: min(calc(var(--px) * var(--font-fit) * 0.96), 36px); line-height: 0.86; color: var(--cur); & .c { display: none; } & :is(.h, .m) { display: block; } & .m { color: var(--row2); }
  }
  html[data-style="block"] #now { color: var(--fs-fg); }
  html[data-style="highlighter"] #now { color: var(--cur); & .nw { padding: 0.08em 0.16em; border-radius: 0.12em; background: linear-gradient(to bottom, transparent 0 14%, var(--mark) 14% 90%, transparent 90%); } }
  html[data-style="focus"] #now { color: var(--cur); & .h { color: var(--lit); } }
  html[data-style="slant"] #now {   /* a second band, run off the left edge */
    left: 0; color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 0.86);
    & .nw { background: var(--band); padding: 0.16em 0.6em 0.18em var(--x); clip-path: polygon(0 0, 100% 0, calc(100% - 0.34em) 100%, 0 100%); }
  }
  html[data-style="underline"] #now { color: var(--cur); & .m { box-shadow: 0 0.13em 0 0 var(--lit); } }
  html[data-style="headline"] #now {
    color: var(--cur); font-weight: 500; letter-spacing: 0; font-size: max(14px, calc(var(--px) * var(--font-fit) * 0.54));
    & .nw { border: solid currentColor; border-width: max(2px, 0.09em) 0 1px; padding: 0.28em 0 0.34em; } & .t { font-weight: 800; padding-left: 0.5em; }
  }
  html[data-style="caption"] #now { color: var(--lit); -webkit-text-stroke: max(3px, 0.16em) var(--stroke); paint-order: stroke fill; stroke-linejoin: round; }
  html[data-style="swell"] #now { color: var(--cur); & .h .d:first-child { font-weight: 250; } & .h .d:last-child { font-weight: 420; } & .m .d:first-child { font-weight: 600; } }   /* heavier towards the end */
  html[data-style="led"] #now { color: var(--cur); text-shadow: var(--cur-shadow); font-size: calc(var(--px) * var(--font-fit) * 1.12); }
  html[data-style="horizon"] #now { color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 0.8); & .nw { margin-bottom: 0.34em; -webkit-box-reflect: below -0.06em linear-gradient(transparent 52%, rgba(0, 0, 0, 0.42)); } }
  html[data-style="chrome"] #now .t {
    color: var(--cur); background: linear-gradient(180deg, var(--chrome-hi) 12%, var(--chrome-mid) 44%, var(--cur) 54%, var(--chrome-mid) 66%, var(--chrome-hi) 92%);
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
  }
  html.has-art[data-style="chrome"] #now { --chrome-hi: var(--art-fg); --chrome-mid: var(--art-fg); }
  /* ---------- Playful ---------- */
  html[data-style="karaoke"] #now { color: var(--unsung); & .t::after { content: attr(data-t); position: absolute; left: 0; top: 0; color: var(--cur); clip-path: inset(-10% var(--fill, 0%) -10% 0); } }
  html[data-style="arcade"] #now {
    font-size: clamp(14px, calc(var(--px) * var(--font-fit) * 0.96), 26px); color: var(--cur); text-shadow: var(--cur-shadow);
    & .nw { display: grid; gap: 0.4em; } & .pre { font-size: max(10px, 0.54em); color: var(--ctx); text-transform: uppercase; text-shadow: none; }
  }
  html[data-style="retro"] #now { color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 0.84); & .nw { background: var(--bg); border-radius: 9em; padding: 0.2em 0.62em 0.24em; text-shadow: var(--cur-shadow); } }   /* a plate over the stripes */
  html[data-style="terminal"] #now { --x: 7cqw; font-size: calc(var(--px) * var(--font-fit) * 0.8); & .nw { background: var(--cur); color: var(--bg); padding: 0 0.4em; } }   /* a status line in reverse video */
  html:is([data-style="chat"], [data-style="latetexts"]) #now { left: 0; right: 0; justify-content: center; font-weight: 600; letter-spacing: 0; font-size: max(16px, calc(var(--px) * var(--font-fit) * 0.54)); }
  html[data-style="chat"] #now .nw { background: var(--bubble); border-radius: 9em; padding: 0.42em 1em; }
  html[data-style="latetexts"] #now .t { font-weight: 500; }
  html[data-style="sticker"] #now { color: var(--cur); rotate: -5deg; text-shadow: var(--cur-shadow); }
  html[data-style="comic"] #now {
    color: #0D0B0A; font-size: max(14px, calc(var(--px) * var(--font-fit) * 0.62)); text-transform: uppercase; rotate: -1.4deg;
    & .nw { background: #FBFBFA; border: max(2px, 0.1em) solid #0D0B0A; box-shadow: 0.16em 0.16em 0 #0D0B0A; padding: 0.24em 0.6em 0.26em; }
  }
  html[data-style="bounce"] #now { color: var(--cur); & .d { position: relative; } & .h .d:last-child { color: var(--w2); top: -0.09em; } & .m .d:first-child { color: var(--w3); top: 0.06em; } & .m .d:last-child { top: -0.05em; } }
  html[data-style="flipboard"] #now {
    color: var(--cur); letter-spacing: 0; font-size: calc(var(--px) * var(--font-fit) * 0.9); & .t { display: flex; align-items: center; gap: 0.07em; } & b { display: flex; gap: 0.07em; }
    & .d { position: relative; width: 0.66em; padding: 0.14em 0 0.06em; text-align: center; background: var(--cell); border-radius: 0.08em; }
    & .d::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: max(1px, 0.03em); background: rgba(0, 0, 0, 0.6); }
  }
  html[data-style="labelmaker"] #now {
    color: #FBFBFA; font-size: calc(var(--px) * var(--font-fit) * 0.84); letter-spacing: 0.06em; text-shadow: var(--cur-shadow); rotate: -1.2deg;
    & .nw { background: linear-gradient(to bottom, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0) 40%, rgba(0, 0, 0, 0.22)), var(--tape); border-radius: 0.07em; padding: 0.2em 0.4em 0.2em 0.46em; box-shadow: 0 0.04em 0.08em rgba(0, 0, 0, 0.28); }
  }
  html[data-style="echo"] #now {
    color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 0.94); & .t { isolation: isolate; }
    & .t::before, & .t::after { content: attr(data-t); position: absolute; left: 0; top: 0; z-index: -1; -webkit-text-fill-color: transparent; -webkit-text-stroke: 1.3px var(--e1); transform: translate(0.07em, 0.07em); }
    & .t::after { -webkit-text-stroke-color: var(--e2); transform: translate(0.14em, 0.14em); opacity: 0.72; }
  }
  html[data-style="stickynotes"] #now {
    color: #0D0B0A; font-size: calc(var(--px) * var(--font-fit) * 0.7); rotate: -4deg;
    & .nw { background: linear-gradient(to bottom, rgba(0, 0, 0, 0.07), rgba(0, 0, 0, 0) 22%), var(--note-b); box-shadow: 0 0.6vmin 1.8vmin rgba(0, 0, 0, 0.35); padding: 0.5em 0.5em 0.34em; }
  }
  html[data-style="receipt"] #now { color: #0D0B0A; font-size: calc(var(--px) * var(--font-fit) * 0.8); & .nw { background: var(--paper); padding: 0.24em 0.5em; } }
  html[data-style="wavy"] #now { color: var(--cur); & .d { position: relative; } & .h .d:first-child { top: 0.05em; } & .h .d:last-child { top: -0.08em; } & .m { color: var(--w2); } & .m .d:first-child { top: 0.08em; } & .m .d:last-child { top: -0.04em; } }
  html[data-style="stamp"] #now {
    color: var(--cur); font-size: max(14px, calc(var(--px) * var(--font-fit) * 0.58)); text-transform: uppercase; rotate: -3deg;
    & .nw { border: 2px solid; outline: 1px solid; outline-offset: 2px; border-radius: 0.12em; padding: 0.26em 0.5em 0.3em; }
  }
  html[data-style="instant"] #now { color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 0.84); rotate: -2deg; & .nw { background: var(--paper); border-radius: 2px; padding: 0.18em 0.5em 0.2em; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4); } }
  html.has-art[data-style="instant"] #now { --cur: #1E2A47; }
  html.has-art:is([data-style="highlighter"], [data-style="slant"], [data-style="chat"]) #now { --cur: var(--art-bg); --ctx: var(--art-bg); --mark: var(--art-fg); --band: var(--art-fg); --bubble: var(--art-fg); }   /* the band in that screen's ink, the digits cut out of it */
  html.has-art[data-style="flipboard"] #now { --cell: var(--art-fg); --cur: var(--art-bg); }
  html.has-art:is([data-style="slab"], [data-style="mixedtype"]) #now { --slab: var(--art-fg); --slab-ink: var(--art-bg); --mt-b: var(--art-fg); --mt-b-ink: var(--art-bg); }
  html.has-art:is([data-style="carousel"], [data-style="extrude"], [data-style="stripes"], [data-style="corner"], [data-style="blueprint"], [data-style="confetti"]) #now {
    --unlit: var(--art-fg); --rim: var(--art-fg); --solid: color-mix(in oklab, var(--art-fg) 45%, var(--art-bg)); --so1: var(--solid); --so2: var(--solid); --so3: var(--solid); --wall-a: var(--art-bg); --k0: var(--art-fg); --k1: var(--art-fg); --k2: var(--art-fg); --k3: var(--art-fg); }
  html.has-art[data-style="extrude"] #now .t { text-shadow: none; }   /* no room for a third colour on every cover */
  html[data-style="overprint"] #now {
    color: var(--cur); & .t { isolation: isolate; } & .t::before { content: attr(data-t); position: absolute; left: 0; top: 0; z-index: -1; color: var(--ink2); transform: translate(0.07em, 0.05em); }
  }
  html:is([data-style="rewind"], [data-style="teletext"]) #now { font-family: "VT323", "Space Mono", ui-monospace, monospace; font-weight: 400; letter-spacing: 0.04em; font-size: calc(var(--px) * 1.2); color: var(--osd, var(--cur)); }
  html[data-style="mixtape"] #now {
    font-family: "Permanent Marker", "Kalam", cursive; font-weight: 400; color: var(--mx-band-ink); font-size: calc(var(--px) * 0.72); rotate: -0.6deg;
    & .nw { background: var(--mx-band); border-radius: 5px; padding: 0.24em 0.6em 0.2em; }
  }
  /* ---------- Special ---------- */
  html:is([data-style="afterglow"], [data-style="rebus"]) #now { color: var(--clock); font-weight: 700; }
  html[data-style="starmap"] #now {   /* a star with its label, written as a star's place in the sky: 21h 47m. The link runs in from the edge */
    color: var(--fg); & .nw { position: relative; padding-left: 1.1em; }
    & .nw::before { content: ""; position: absolute; left: 0; top: 50%; width: 0.8em; height: 0.8em; margin-top: -0.4em; background: var(--cur); clip-path: polygon(50% 0, 57% 43%, 100% 50%, 57% 57%, 50% 100%, 43% 57%, 0 50%, 43% 43%); }
    & .nw::after { content: ""; position: absolute; right: calc(100% + 0.1em); top: 50%; width: var(--x); height: max(1px, 0.045em); margin-top: calc(max(1px, 0.045em) / -2); background: var(--link); }
    & .c { font-size: 0; } & .c::after, & .m::after { font-size: calc(var(--px) * var(--font-fit) * 0.52); vertical-align: 0.5em; margin-inline: 0.08em 0.3em; color: var(--cur); } & .c::after { content: "h"; } & .m::after { content: "m"; margin-inline-end: 0; }
  }
  html[data-style="slab"] #now {   /* the block is on the minute */
    color: var(--cur); font-size: calc(var(--px) * var(--font-fit) * 0.94); & .c { display: none; } & .m { background: var(--slab); color: var(--slab-ink); padding: 0.1em 0.16em 0.12em; margin-left: 0.14em; }
  }
  html[data-style="static"] #now {   /* letters made of cells, the minute in the lyrics colour */
    color: var(--fg); font-size: calc(var(--px) * var(--font-fit) * 1.08); & .m { color: var(--cur); }
    & .d { --cut: color-mix(in oklab, currentColor 48%, var(--bg)); -webkit-text-fill-color: transparent; background: repeating-linear-gradient(90deg, var(--cut) 0 1px, transparent 1px 4px), repeating-linear-gradient(0deg, var(--cut) 0 1px, transparent 1px 4px), currentColor; -webkit-background-clip: text; background-clip: text; }
  }
  html[data-style="mixedtype"] #now {   /* every digit in another face, one on a label */
    color: var(--cur); & .t { display: flex; align-items: center; gap: 0.06em; } & b { display: flex; align-items: center; gap: 0.08em; } & .c { color: var(--fg); }
    & .h .d:first-child { color: var(--fg); }
    & .h .d:last-child { font: 400 1.12em/1 Anton, "Bebas Neue", Impact, sans-serif; letter-spacing: 0; }
    & .m .d:first-child { font-family: "Roboto Slab", Georgia, serif; font-weight: 700; letter-spacing: 0; background: var(--mt-b); color: var(--mt-b-ink); padding: 0.06em 0.16em 0.1em; }
    & .m .d:last-child { font: 700 1.36em/1 Caveat, "Comic Sans MS", cursive; letter-spacing: 0; color: var(--fg); }
  }
  /* The third ten */
  html[data-style="carousel"] #now {   /* on a small drum of its own, the digits at its sides turned away */
    color: var(--fg); font-size: calc(var(--px) * var(--font-fit) * 0.86);
    & .nw { position: relative; padding: 0.24em 0.5em 0.12em; perspective: 5em; }
    & .nw::before { content: ""; position: absolute; inset: 0; border: 1.5px solid var(--rim); border-top-color: transparent; border-radius: 0 0 50% 50% / 0 0 0.36em 0.36em; }
    & .nw::after { content: ""; position: absolute; left: 0; right: 0; top: -0.16em; height: 0.34em; border: 1.5px solid var(--rim); border-radius: 50%; }
    & .h .d:first-child { transform: rotateY(-38deg); } & .m .d:last-child { transform: rotateY(38deg); } & .m { color: var(--cur); }
  }
  html[data-style="concertina"] #now {   /* the hour squashed, the minute stretched */
    color: var(--fg); font-size: calc(var(--px) * var(--font-fit) * 0.9); & .t { display: flex; align-items: flex-end; } & .c { display: none; }
    & .h { transform: scaleY(0.6); transform-origin: 50% 88%; } & .m { transform: scaleY(1.26); transform-origin: 50% 88%; margin-left: 0.12em; color: var(--cur); }
  }
  html[data-style="extrude"] #now { color: var(--fg); & .t { text-shadow: 1px 1px 0 var(--so1), 2px 2px 0 var(--so1), 3px 3px 0 var(--so2), 4px 4px 0 var(--so2), 5px 5px 0 var(--so3), 6px 6px 0 var(--so3); } }
  html[data-style="slice"] #now {   /* cut in two, the halves a little apart */
    color: var(--fg); font-size: calc(var(--px) * var(--font-fit) * 0.94); & .t { clip-path: polygon(-5% 0, 105% 0, 105% 47%, -5% 55%); transform: translateX(-0.045em); }
    & .nw { position: relative; } & .nw::after { content: attr(data-t); position: absolute; left: 0; top: 0; clip-path: polygon(-5% 58.5%, 105% 50.5%, 105% 100%, -5% 100%); transform: translateX(0.045em); }
  }
  html[data-style="stripes"] #now {   /* three stripes in from the edge of the screen */
    color: var(--fg); & .nw { position: relative; padding-left: 0.3em; }
    & .nw::before { content: ""; position: absolute; right: 100%; top: 50%; width: var(--x); height: 0.66em; margin-top: -0.33em; background: linear-gradient(var(--s1) 33.3%, var(--s2) 33.3% 66.6%, var(--s3) 66.6%); }
  }
  html[data-style="corner"] #now {   /* a street sign screwed to the left-hand wall */
    color: var(--wall-a); font-size: calc(var(--px) * var(--font-fit) * 0.82);
    & .nw { background: var(--fg); padding: 0.24em 0.5em 0.2em; border-radius: 3px; box-shadow: inset 0 0 0 2px var(--fg), inset 0 0 0 max(3px, 0.12em) var(--wall-a); transform: perspective(6em) rotateY(-14deg); transform-origin: 100% 50%; }
  }
  html[data-style="gravity"] #now {   /* the digits have dropped, each at its own angle */
    color: var(--fg); & .h .d:first-child { transform: rotate(-9deg) translateY(0.05em); } & .h .d:last-child { transform: rotate(6deg) translateY(-0.03em); }
    & .m { color: var(--cur); } & .m .d:first-child { transform: rotate(-4deg); } & .m .d:last-child { transform: rotate(13deg) translateY(0.06em); }
  }
  html[data-style="wordsearch"] #now {   /* four letters of the grid with a ring round them */
    color: var(--fg); font-size: calc(var(--px) * var(--font-fit) * 0.78); letter-spacing: 0;
    & .t { border: max(2px, 0.07em) solid var(--cur); border-radius: 9em; padding: 0.12em 0.34em 0.14em; } & .d { width: 0.94em; text-align: center; } & .c { color: var(--cur); }
  }
  html[data-style="blueprint"] #now {   /* the drawing's title block */
    color: var(--fg); font-size: calc(var(--px) * var(--font-fit) * 0.74);
    & .nw { display: flex; align-items: stretch; border: 1.5px solid var(--unlit); background: var(--bg); } & .pre { display: grid; place-items: center; padding: 0 0.7em; font: 400 max(11px, 0.42em)/1 "Space Mono", ui-monospace, monospace; letter-spacing: 0.04em; border-right: 1.5px solid var(--unlit); color: var(--unlit); }
    & .t { padding: 0.24em 0.42em; }
  }
  html[data-style="confetti"] #now {   /* specks thrown out from behind it */
    color: var(--fg); & .nw { position: relative; } & .m { color: var(--cur); }
    & .nw::before { content: ""; position: absolute; inset: -0.34em -0.62em; background: conic-gradient(from 20deg, var(--k0) 0 40deg, var(--k1) 0 95deg, var(--k2) 0 150deg, var(--k3) 0 185deg, var(--k0) 0 240deg, var(--k2) 0 290deg, var(--k1) 0 330deg, var(--k3) 0);
      -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 90' preserveAspectRatio='none'%3E%3Cpath d='M32 14l-9-6M62 8l-3-7M96 7l1-6M128 10l5-7M154 18l8-5M168 40l9-1M165 66l9 5M138 80l5 7M106 83l1 6M72 82l-3 7M40 77l-7 7M14 60l-9 4M11 34l-9-2' fill='none' stroke='%23000' stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E") center / 100% 100% no-repeat; mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 90' preserveAspectRatio='none'%3E%3Cpath d='M32 14l-9-6M62 8l-3-7M96 7l1-6M128 10l5-7M154 18l8-5M168 40l9-1M165 66l9 5M138 80l5 7M106 83l1 6M72 82l-3 7M40 77l-7 7M14 60l-9 4M11 34l-9-2' fill='none' stroke='%23000' stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
  }

  /* The clocks inside a layout */
  .now-in { flex: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rw-osd .now-in { margin-inline-start: 0.9em; }
  .tt-head .now-in { margin-inline-start: auto; color: var(--tt-head, #FFFFFF); }
  .mx-band .now-in { margin-inline-start: auto; }
  .source-foot .now-in { margin-inline-start: 2ch; color: var(--fg); font-size: max(13px, 1em); } .source-foot span:nth-child(2) { margin-inline-start: auto; }
  .rc-time { display: flex; align-items: center; gap: 0.7em; font-family: var(--line-font); font-weight: var(--line-weight); letter-spacing: 0; color: var(--ctx); line-height: 1; font-size: max(14px, calc(var(--base-ctx) * 0.6 * var(--scale) * var(--font-fit))); }
  .rc-time .rc-rule { flex: 1; } .rc-time .rc-rule:last-child { flex: none; width: 1.6em; }
  `; }
})();

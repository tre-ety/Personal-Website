// The time, on every style (24 Dec 2026, Miguel: "on every style. always add the current time somewhere and has to match the
// style and vibe of the style chosen"). Always on, 24-hour, no setting.
//
// Two ways it is drawn:
//   1. #now, one clock in the top band beside the full-screen button (16 to 68 px from the top), which every layout already
//      keeps clear of lyrics. It outlives the lines, so a new line never redraws it. DRESS says what each style writes round
//      the digits, CLOCK_CSS how it looks. It uses the style's own font and colours
//      (--line-font, --cur, --ctx...), so a font change, album colours and "All from cover" carry over by themselves.
//   2. .now-in, a clock inside a layout that already has a place for the time: Source's status bar asks for one with nowIn()
//      (lyrical.js). While one is on screen #now is hidden.
//   Afterglow and Rebus came with their own large clock (#spClock, special.js); #now stands in where that one is left out
//   (short screens, and songs without lyrics).
//
// A NEW STYLE gets a plain clock in its own font and neighbouring-line colour without doing anything. To give it its own
// look, add a rule to CLOCK_CSS and, if it writes more than the digits, an entry to DRESS. Test: lyrics-tests/clock.py.
(() => {
  const two = (n) => String(n).padStart(2, '0');
  const DRESS = {
    latetexts: { pre: () => 'Today', gap: ' ' }, voicenote: { pre: () => 'Today', gap: ' ' },
    source: { pre: '// ' },                                                        // a comment; with lyrics on, it is in the editor's status bar
  };
  /* What a digit does when it changes: a short rise, as #spClock. */
  const RISE = [[{ opacity: 0, transform: 'translateY(0.35em)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }];

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const now = el('aside'); now.id = 'now';   // a landmark of its own, since it is outside the lyrics
  now.setAttribute('aria-label', 'Time');
  const say = el('time', 'sr'), box = el('span', 'nw');   // read out once as "21:47"; the drawn digits are hidden from readers
  box.setAttribute('aria-hidden', 'true');
  now.append(say, box);

  let style = '', shown = '', day = '', timer = 0;
  const hm = (d) => two(d.getHours()) + ':' + two(d.getMinutes());

  function draw(d) {
    const t = hm(d), dress = DRESS[shownStyle()] || {}, sameStyle = style === shownStyle();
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
    box.querySelectorAll('.d').forEach((x, i) => {
      const c = t.replace(':', '')[i];
      if (x.textContent === c) return;
      x.textContent = c;
      if (old && !noMotion() && !now.hidden) x.animate(...RISE);
    });
    say.textContent = say.dateTime = t;
    style = shownStyle(); shown = t; day = pre;
  }
  /* Wakes once a minute. */
  function tick() {
    clearTimeout(timer);
    if (document.hidden) return;   // drawn again on return
    const d = new Date();
    if (hm(d) !== shown || style !== shownStyle()) draw(d);
    for (const x of document.querySelectorAll('#stage .now-in')) if (x.textContent !== hm(d)) x.textContent = x.dateTime = hm(d);
    timer = setTimeout(tick, (60 - d.getSeconds()) * 1000 + 20 - d.getMilliseconds());
  }
  /* A clock for a layout to place (see nowIn in lyrical.js). */
  window.clockEl = (cls) => {
    const x = el('time', 'now-in ' + cls);
    x.textContent = x.dateTime = hm(new Date());
    return x;
  };

  const css = el('style'); css.id = 'clockStyles'; css.textContent = CLOCK_CSS();
  document.head.append(css);
  $('screen').append(now);
  renderHooks.push(() => {
    if (style !== shownStyle()) tick();
    const own = $('spClock'), hide = !!own && !own.hidden && window.spKit.bigClock.has(shownStyle());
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
  html.has-art #now { --bg: var(--art-bg); --fg: var(--art-fg); --cur: var(--art-fg); --ctx: var(--art-fg); --ctx-far: var(--art-fg); --lit: var(--art-fg);
    --clock: var(--art-fg); --link: var(--art-fg); --cur-shadow: none; --ctx-shadow: none; }

  html[data-style="sleeve"] #now { color: color-mix(in oklab, var(--cur) 65%, var(--ctx)); font-weight: 700; font-size: calc(var(--px) * var(--font-fit) * 0.72); }
  html[data-style="latetexts"] #now { left: 0; right: 0; justify-content: center; font-weight: 600; letter-spacing: 0; font-size: max(16px, calc(var(--px) * var(--font-fit) * 0.54)); }
  html[data-style="latetexts"] #now .t { font-weight: 500; }
  html.has-art[data-style="mixedtype"] #now { --mt-b: var(--art-fg); --mt-b-ink: var(--art-bg); }
  html:is([data-style="afterglow"], [data-style="rebus"]) #now { color: var(--clock); font-weight: 700; }
  html[data-style="mixedtype"] #now {   /* every digit in another face, one on a label */
    color: var(--cur); & .t { display: flex; align-items: center; gap: 0.06em; } & b { display: flex; align-items: center; gap: 0.08em; } & .c { color: var(--fg); }
    & .h .d:first-child { color: var(--fg); }
    & .h .d:last-child { font: 400 1.12em/1 Anton, "Bebas Neue", Impact, sans-serif; letter-spacing: 0; }
    & .m .d:first-child { font-family: "Roboto Slab", Georgia, serif; font-weight: 700; letter-spacing: 0; background: var(--mt-b); color: var(--mt-b-ink); padding: 0.06em 0.16em 0.1em; }
    & .m .d:last-child { font: 700 1.36em/1 Caveat, "Comic Sans MS", cursive; letter-spacing: 0; color: var(--fg); }
  }

  /* The clocks inside a layout */
  .now-in { flex: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .source-foot .now-in { margin-inline-start: 2ch; color: var(--fg); font-size: max(13px, 1em); } .source-foot span:nth-child(2) { margin-inline-start: auto; }
  `; }
})();

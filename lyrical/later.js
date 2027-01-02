/* Most openings draw one style, and the files of the other seventy made them wait. So only the styles of special.js and
   special2.js (Sleeve, the style Lyrical opens in, Rebus, Afterglow, Late texts, Mixed type) are always part of the page.
   The rest come with it only as far as the saved style needs them, each file using the ones before it, and after it otherwise:
   style sheets first, switched on together so that the page is worked out again once, then a file at a time between lines.
   A style picked before then shows plain words for a moment, asks for them at once (render in lyrical.js) and is drawn again
   when they arrive.

   index.html names this file twice: in the head, where the style sheets go (the order of the rules matters), and among the
   scripts, where the files go. A new style: its id beside its file here. Bump a file's version here and in sw.js. */
(() => {
  'use strict';
  const FILES = [   // [script, style sheet, the styles that are drawn once it is here]
    ['special5.js?v=6', 'special5.css?v=2', 'switches wayfinding richtext metro'],
    ['special4.js?v=7', 'special4.css?v=4', 'source lockscreen voicenote suggested cursors capsules autofocus gallery shopsigns'],
    ['special6.js?v=3', 'special6.css?v=2', 'peek reactions island keycaps cells redstring'],
    ['special7.js?v=7', 'special7.css?v=5', 'mappins'],
    ['special8.js?v=2', 'special8.css?v=1', 'score tuner'],
    ['special9.js?v=2', 'special9.css?v=1', 'checklist timeline poll picker phonecall boardingpass swatches dictionary glide widgets countdown storyboard'],
    ['special10.js?v=3', '', 'mixer kanban slides ereader whiteboard quiz'],   // their looks are in special9.css
    ['special11.js?v=3', 'special11.css?v=3', 'calendar cinema browser captcha wallet dashboard postcard piechart news'],
    ['special12.js?v=4', 'special12.css?v=4', 'magazine clapper bookstack nighttrain record inventory dialogue'],
    ['special13.js?v=2', 'special13.css?v=2', 'scan venn pulse streak wordcloud morse daylight moon planets'],
    ['special15.js?v=2', 'special15.css?v=2', 'nightdrive flightmap streetmap rainradar trailrun'],
    ['special16.js?v=1', 'special16.css?v=1', 'redacted departures videocall thermostat'],
    ['special17.js?v=2', 'special17.css?v=2', 'backlight gatefold tracklist waveform longexposure'],
    ['special14.js?v=4', '', 'medley'],   // the lyric cards of special11 to special13; and Medley wears them all
  ], at = (f) => '/lyrical/' + f;
  const SHEETS = ['special4', 'special5', 'special6', 'special7', 'special8', 'special9', 'special11', 'special12', 'special13', 'special15', 'special16', 'special17'].map((n) => FILES.find((f) => f[1].startsWith(n + '.'))[1]);   // in the order of their rules

  if (!window.laterNow) {   // in the head
    let saved = ''; try { saved = localStorage.getItem('lyricsScreen.style') || ''; } catch { /* storage unavailable */ }
    const now = FILES.slice(0, FILES.findIndex((f) => f[2].split(' ').includes(saved)) + 1), sheets = SHEETS.filter((s) => now.some((f) => f[1] === s));
    window.laterNow = { now, mark: document.currentScript };
    document.write(sheets.map((s) => `<link rel="stylesheet" href="${at(s)}">`).join('') + now.map((f) => `<link rel="preload" as="script" href="${at(f[0])}">`).join(''));
    return;
  }

  const { now, mark } = window.laterNow, rest = FILES.slice(now.length);
  document.write(now.map((f) => `<script src="${at(f[0])}"></` + 'script>').join(''));   // written, so that they run here and wait for their style sheets
  const ready = (e, place) => new Promise((ok, no) => { e.addEventListener('load', ok, { once: true }); e.addEventListener('error', no, { once: true }); place(e); });
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1000 }) : setTimeout(r, 60)));
  const link = (o) => Object.assign(document.createElement('link'), o);
  let asked = null, hurry = false, fetched = false;
  async function fetchAll() {
    // Each style sheet goes where it would have been, switched off until all of them are here.
    const links = []; let after = mark;
    for (const s of SHEETS) {
      const there = document.head.querySelector(`link[href="${at(s)}"]`);
      if (there) { after = there; continue; }
      const l = link({ rel: 'stylesheet', media: 'not all', href: at(s) });
      links.push([l, ready(l, (e) => { after.after(e); after = e; })]);
    }
    try { await Promise.all(links.map((l) => l[1])); } catch (e) { links.forEach((l) => l[0].remove()); throw e; }
    links.forEach((l) => { l[0].media = 'all'; });
    while (rest.length) {
      if (!hurry) await idle();
      else if (!fetched) { fetched = true; document.head.append(...rest.map((f) => link({ rel: 'preload', as: 'script', href: at(f[0]) }))); }   // all fetched at once; they still run in turn
      await ready(Object.assign(document.createElement('script'), { src: at(rest[0][0]) }), (e) => document.head.append(e));
      rest.shift();
      styleHere();   // the line on screen may be waiting for it
    }
  }
  // now: don't wait for quiet moments
  window.lateStyles = (now = true) => {
    hurry ||= now;
    if (!rest.length) return Promise.resolve();
    return asked ||= fetchAll().catch(() => { asked = null; fetched = false; });   // offline without them saved: the next line of such a style asks again
  };
  addEventListener('load', () => idle().then(() => lateStyles(false)), { once: true });
})();

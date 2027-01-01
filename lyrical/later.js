/* The twenty-nine styles of 1 January 2027 (special11.js to special14.js and their three style sheets) make opening Lyrical
   slower, and most openings don't use them. So they come with the page only when the saved style needs them: one of them, or
   Medley, which uses them all. Otherwise they are fetched once the page is up, one file at a time so that the lyrics don't
   stutter. A style picked before then shows plain words for a moment, asks for them at once (render in lyrical.js) and is
   drawn again when they arrive. Bump a file's version here and in sw.js. */
(() => {
  'use strict';
  const CSS = ['special11.css?v=1', 'special12.css?v=2', 'special13.css?v=1'], JS = ['special11.js?v=1', 'special12.js?v=2', 'special13.js?v=1', 'special14.js?v=2'], at = (f) => '/lyrical/' + f;
  const missing = () => { const s = STYLES[currentStyle]; return s.mix || !LAYOUTS[s.layout]; };
  const last = [...document.head.querySelectorAll('link[rel="stylesheet"]')].pop();   // theirs go after it, in order
  const sheet = (f) => Object.assign(document.createElement('link'), { rel: 'stylesheet', href: at(f) });
  const ready = (e, place) => new Promise((ok, no) => { e.addEventListener('load', ok, { once: true }); e.addEventListener('error', no, { once: true }); place(e); });
  let asked = null;

  if (missing()) {   // needed for the first line: with the page, as the other styles are
    document.write(CSS.map((f) => `<link rel="stylesheet" href="${at(f)}">`).join('') + JS.map((f) => `<script src="${at(f)}"></` + 'script>').join(''));   // written, not added: then the scripts wait for the style sheets
    window.lateStyles = () => Promise.resolve();
    return;
  }
  const rest = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1000 }) : setTimeout(r, 60)));
  window.lateStyles = (now = true) => {
    if (now) lateStyles.hurry = true;
    return asked ||= (async () => {
      let after = last;
      await Promise.all(CSS.map((f) => ready(sheet(f), (e) => { after.after(e); after = e; })));
      for (const f of JS) { if (!lateStyles.hurry) await rest(); await ready(Object.assign(document.createElement('script'), { src: at(f) }), (e) => document.head.append(e)); }
      if (lateStyles.hurry) applyStyle();   // one of them, or Medley, is waiting for them
    })().catch(() => { asked = null; });   // offline without them saved: the next line of such a style asks again
  };
  addEventListener('load', () => rest().then(() => lateStyles(false)), { once: true });
})();

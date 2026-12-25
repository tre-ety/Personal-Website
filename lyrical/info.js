/* Info buttons (25 Dec 2026, Miguel: "Move all descritpve texts behind an info button for hovering or sticking when
   clicking on it"). What a control does or how to use it sits behind a small (i) beside its heading. Hovering the button,
   or reaching it with the Tab key, shows the text in a bubble. A click or a tap sticks it: the text moves into the panel
   under the heading, where it covers nothing, and stays until the button is pressed again. A screen reader reads it with
   the button either way.
   Behind the button: descriptions. Never behind it: what is happening now, counts, errors, empty lists, what is needed
   first, and anything the reader agrees to.
   To add one, put infoMark() in the markup where the heading goes, then call infoSet() on what holds it. In index.html it
   is written out: <h3 id="xTitle" data-info="xTip">Title</h3> … <p id="xTip" hidden>Text.</p>
   The text can change at any time (textContent); while it is empty the button is hidden. */
const INFO_SHOW_MS = 120, INFO_HIDE_MS = 220;   // a pointer passing over shows nothing, and there is time to move on to the bubble
const INFO_BOX = '.sheet-body, .dlg-body, .my-body, .ed-body, .ex-body, .share-side, .sheet, dialog, #setup';   // what a bubble has to fit inside
const INFO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/>' +
  '<path d="M12 5.6a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9zM10.8 10.2h2.4v7.6h-2.4z"/></svg>';
const info = { peek: null, timer: 0, stuck: new Set() };   // stuck: ids, so a list drawn again keeps its text open

// A heading with its description (both plain text written in the code, never a song's or a person's words).
const infoMark = (tag, title, tip, text, id = '', name = '') =>
  `<${tag}${id && ` id="${id}"`} data-info="${tip}"${name && ` data-info-name="${name}"`}>${title}</${tag}><p id="${tip}" hidden>${text}</p>`;
function infoDraw(tip, how) {   // '' (closed), 'peek' or 'stuck'
  tip.hidden = !how;
  tip.style.top = tip.style.maxHeight = '';
  tip.classList.toggle('is-peek', how === 'peek');
  tip.infoRow.querySelector('.info-btn').setAttribute('aria-expanded', String(how === 'stuck'));
}
function infoUnpeek() {
  clearTimeout(info.timer);
  const tip = info.peek;
  info.peek = null;
  if (tip && !info.stuck.has(tip.id)) infoDraw(tip, '');
}
function infoPeek(tip) {
  if (info.peek === tip || info.stuck.has(tip.id)) return;
  infoUnpeek();
  info.peek = tip;
  tip.classList.remove('is-up');
  infoDraw(tip, 'peek');
  // Under a title bar it hangs from the bar. Under any other heading it goes above when there is no room below, and
  // scrolls when there is little room either way (a small phone's panel).
  const bar = tip.classList.contains('is-under') && tip.previousElementSibling;
  if (bar) tip.style.top = bar.offsetTop + bar.offsetHeight - 8 + 'px';
  const box = tip.closest(INFO_BOX).getBoundingClientRect(), row = (bar || tip.infoRow).getBoundingClientRect();
  const under = Math.min(box.bottom, innerHeight) - row.bottom - 14, over = bar ? 0 : row.top - Math.max(box.top, 0) - 14;
  tip.classList.toggle('is-up', tip.offsetHeight > under && over > under);
  tip.style.maxHeight = Math.max(under, over) + 'px';
}
function infoPress(tip) {
  infoUnpeek();
  if (info.stuck.delete(tip.id)) { infoDraw(tip, ''); return; }
  info.stuck.add(tip.id);
  infoDraw(tip, 'stuck');
  tip.scrollIntoView({ block: 'nearest', behavior: noMotion() ? 'auto' : 'smooth' });
}
function infoSet(host) {
  for (const head of host.querySelectorAll('[data-info]')) {
    const tip = host.querySelector('#' + head.dataset.info);
    const row = document.createElement('div');
    row.className = 'info-head is-' + head.tagName.toLowerCase();
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'info-btn'; btn.innerHTML = INFO_ICON;
    btn.setAttribute('aria-label', head.dataset.infoName || 'About ' + head.textContent);
    btn.setAttribute('aria-controls', tip.id); btn.setAttribute('aria-describedby', tip.id);
    delete head.dataset.info; delete head.dataset.infoName;
    head.replaceWith(row);
    tip.classList.add('info-tip');
    tip.infoRow = row;
    row.append(head, btn, tip);
    const bar = row.closest('header');   // a title bar has no room for the text: it goes under the bar
    if (bar) { bar.after(tip); tip.classList.add('is-under'); }
    infoDraw(tip, info.stuck.has(tip.id) ? 'stuck' : '');
    const enter = (then) => (e) => { if (e.pointerType === 'touch') return; clearTimeout(info.timer); then?.(); };
    const leave = enter(() => { info.timer = setTimeout(infoUnpeek, INFO_HIDE_MS); });
    btn.addEventListener('pointerenter', enter(() => { info.timer = setTimeout(infoPeek, INFO_SHOW_MS, tip); }));
    tip.addEventListener('pointerenter', enter());
    btn.addEventListener('pointerleave', leave);
    tip.addEventListener('pointerleave', leave);
    btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) infoPeek(tip); });
    btn.addEventListener('blur', infoUnpeek);
    btn.addEventListener('click', () => infoPress(tip));
  }
}
// Escape puts a bubble away first; the panel or dialog behind it closes on the next press.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !info.peek) return;
  e.preventDefault(); e.stopPropagation();
  infoUnpeek();
}, true);

/* :not(#_) only adds weight, so these win over each panel's own rules for its headings, buttons and paragraphs. */
const INFO_CSS = `
  .info-head { position: relative; display: flex; flex-wrap: wrap; align-items: center; min-width: 0; min-height: 24px; margin: 18px 0 12px; }
  .info-head.is-h4 { margin: 14px 0 12px; }
  .info-head.is-h2, .info-head.is-label { margin: 0; }
  .info-head.is-label { min-height: 36px; }
  .info-head.is-h2 { flex: 1 1 auto; }
  .info-head.is-h1 { margin: 0 0 18px; }
  .colour-pick > .info-head { margin-top: 0; }
  .info-head > :first-child:not(#_) { margin: 0; min-width: 0; max-width: calc(100% - 48px); }
  /* 48 px to press, drawn as a 22 px disc; the margins keep it from making the heading's row any taller */
  .info-head > .info-btn:not(#_) {
    flex: none; display: grid; place-items: center; width: 48px; height: 48px; min-height: 0; margin: -12px 0; padding: 0;
    border-radius: 50%; background: transparent; color: var(--site-ink); box-shadow: none; cursor: pointer;
  }
  .info-head.is-h2 > .info-btn:not(#_) { margin: -12px -12px -12px -8px; }   /* title bars are short of width on phones */
  .info-head.is-h2 > :first-child:not(#_) { max-width: calc(100% - 28px); }
  .info-btn svg { width: 22px; height: 22px; }
  .info-btn circle { fill: var(--site-panel-2); }
  .info-btn path { fill: currentColor; }
  .info-btn:active circle { fill: var(--g-press); }
  @media (hover: hover) { .info-btn:hover circle { fill: var(--g-press); } }
  .info-head > .info-btn[aria-expanded="true"] circle { fill: currentColor; }
  .info-head > .info-btn[aria-expanded="true"] path { fill: var(--site-bg); }
  .info-head > .info-btn:not(#_):focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: -10px; }
  :is(.info-head:has(> .info-tip:empty), header:has(+ .info-tip:empty)) .info-btn, .info-tip:is([hidden], :empty) { display: none !important; }
  /* Stuck: in the panel, under the heading */
  .info-tip.info-tip:not(#_) {
    order: 9; flex: 1 0 100%; box-sizing: border-box; max-width: 100%; margin: 10px 0 2px; padding: 10px 14px;
    border-radius: 16px; background: var(--site-panel); color: var(--site-ink);
    font-size: 14px; font-weight: 400; line-height: 1.45; letter-spacing: 0; text-align: left; overflow-wrap: anywhere;
    -webkit-user-select: text; user-select: text;
  }
  .info-tip.is-under:not(#_) { order: 0; flex: none; max-width: none; margin: 12px 20px 0; }
  /* Hovering: a solid bubble over what is under it */
  .info-tip.is-peek:not(#_) {
    position: absolute; z-index: 5; top: calc(100% + 6px); left: 0; width: max-content; margin: 0; padding: 12px 16px; overflow-y: auto;
    background: var(--g-base);
    box-shadow: 0 0 0 1px var(--site-line-2), 0 8px 28px color-mix(in srgb, var(--raw-ink) 42%, transparent);
    transition: opacity 120ms ease-out;
  }
  .info-tip.is-peek.is-under:not(#_) { left: 20px; max-width: min(100% - 40px, 440px); }
  @starting-style { .info-tip.is-peek:not(#_) { opacity: 0; } }
  .info-tip.is-peek.is-up:not(#_) { top: auto; bottom: calc(100% + 6px); }
  @media (prefers-reduced-motion: reduce) { .info-tip.is-peek:not(#_) { transition: none; } }
`;
{
  const style = document.createElement('style');
  style.id = 'infoStyles'; style.textContent = INFO_CSS;
  document.head.append(style);
}
infoSet(document);   // the ones in index.html

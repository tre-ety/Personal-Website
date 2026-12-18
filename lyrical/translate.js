// Lyrical: translation and romanisation (18 Dec 2026). Miguel asked for a toggle that shows a translated or romanised
// line for songs that are not in English. Loaded after lyrical.js as a classic script: it uses lyrical.js's globals
// (player, store, render, ...), and its own functions are page globals that the tests call. Everything about the
// feature is in this file (its CSS and markup too); lyrical.js only calls trTick() from render() and passes the
// setting to the TV in castSettings() / applyCastSettings().
//
// - Setting: Style panel > Styles tab > Translation: Off (the default), English, Romanised or Both. Saved in
//   lyricsScreen.translate (kept on Sign out, like the style). It follows the phone to the TV when casting.
// - Source: Google Translate's public web endpoint (translate.googleapis.com/translate_a/single, client=gtx). Free, no
//   key and no account; it answers browsers directly (Access-Control-Allow-Origin: *). It is unofficial, so Google may
//   change or limit it: any failure only hides the strip and says so in the Style panel. Nothing is sent while the
//   setting is Off. With it on, each new song's distinct lines go once, in one POST (no cookies, no referrer), joined
//   by CR LF, which keeps the line breaks in the romanised text of every script tried (Japanese drops a plain LF).
//   Results are kept per track (lyricsScreen.translations, the last 60 songs), so a song is never sent twice.
// - Display: a strip under the lyrics area (#trBar) shows the current line's romanised form and/or its English. Like
//   the dock (--hud-h), it takes its height from the lyrics area (--tr-h), so the lyrics refit above it and no line is
//   ever under it. Its height is fixed for the whole song (one or two rows per row type, text shrinks to fit), so
//   the lyrics refit at most once per song, not line by line. It appears only for songs with something to add:
//   English lines get nothing, and Romanised only covers lines written in another script (Korean, Japanese, Chinese,
//   Cyrillic, Arabic, Devanagari, Greek, Thai, ...). The Up next panel shows the same under every line.
// - Colours: the strip sits on the style's own background (--bg) with the style's text colour (--fg) when that reads
//   at 4.5:1, otherwise ink or paper, whichever reads better. Bricolage Grotesque, never the lyric font.
'use strict';

const TR_MODES = ['off', 'en', 'rom', 'both'];
const TR_KEY = 'lyricsScreen.translate';
const TR_CACHE_KEY = 'lyricsScreen.translations';
const TR_CACHE_MAX = 60;
const TR_SINGLE = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&dt=rm';
const TR_LINES = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&tl=en';   // one answer per line
const TR_CHUNK = 4000;                      // characters per request (a 400-line test song of 5,900 went in one)
const TR_RETRY_MS = [20000, 60000, 180000]; // after a failure; then it stops trying for that song
// A letter from any script other than Latin: only lines with one of these get a romanised form.
const TR_OTHER_SCRIPT = /(?!\p{Script=Latin})\p{L}/u;

const tr = {
  mode: TR_MODES.includes(store.get(TR_KEY)) ? store.get(TR_KEY) : 'off',
  track: null,       // the song tr.entry belongs to
  entry: null,       // { at, lang, lines: { "<line>": ["<English>", "<romanised>"] } }; '' where there is nothing to add
  state: 'idle',     // idle, loading, ready, failed
  doneFor: null,     // the player.lyrics object whose every line is in tr.entry
  inflight: null,    // the track being fetched
  tries: 0, retryAt: 0,
  barKey: '', shown: '', fgKey: '', hintKey: '',
  songFirst: null, songKey: '',
};
const trMem = new Map(Object.entries(store.json(TR_CACHE_KEY) || {}));

/* ---------- Fetching ---------- */
const trNorm = (s) => (s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const trHasLyrics = () => !!player.trackId && (player.lyrics.kind === 'synced' || player.lyrics.kind === 'plain');
// The song's distinct lines that have letters in them (not "♪" or "...").
const trTexts = () => [...new Set(player.lyrics.lines.map((l) => (l.text || '').trim()).filter((t) => /\p{L}/u.test(t)))];

async function trPost(url, params) {
  const res = await fetch(url, {
    method: 'POST', body: new URLSearchParams(params),   // form-encoded: a simple request, no CORS preflight
    credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!res.ok) throw new Error('Google Translate ' + res.status);
  return res.json();
}
/* One request for a group of lines: English and romanised text of each. Google splits its answer into sentences; a
   source sentence that ends with a line break closes a line. The romanised text comes as one string, split at the
   line breaks. If either count does not match the lines, that part is not trusted: English is then asked again line
   by line (translate_a/t takes one q per line and answers in the same order), and romanised forms are left out. */
async function trChunk(lines) {
  const data = await trPost(TR_SINGLE, { q: lines.join('\r\n') });
  const out = []; let src = '', dst = '', rom = '';
  for (const s of Array.isArray(data?.[0]) ? data[0] : []) {
    if (!Array.isArray(s)) continue;
    if (s[0] == null && s[1] == null) { if (typeof s[3] === 'string') rom += s[3]; continue; }
    src += s[1] || ''; dst += s[0] || '';
    if (/[\r\n]\s*$/.test(s[1] || '')) { out.push(dst.trim()); src = ''; dst = ''; }
  }
  if (src || dst) out.push(dst.trim());
  let english = out;
  if (out.length !== lines.length) {
    const each = await trPost(TR_LINES, lines.map((q) => ['q', q]));
    english = lines.map((_, i) => (Array.isArray(each?.[i]) ? each[i][0] : each?.[i]) || '');
  }
  const roms = rom ? rom.trim().split(/\s*(?:\r\n?|\n)\s*/) : [];
  return {
    lang: typeof data?.[2] === 'string' ? data[2] : '',
    pairs: lines.map((line, i) => [String(english[i] || '').trim(), roms.length === lines.length ? roms[i].trim() : '']),
  };
}
async function trFetch(lines) {
  const chunks = [[]]; let size = 0;
  for (const l of lines) {
    if (size + l.length > TR_CHUNK && chunks[chunks.length - 1].length) { chunks.push([]); size = 0; }
    chunks[chunks.length - 1].push(l); size += l.length + 2;
  }
  const result = { lang: '', lines: {} };
  for (const chunk of chunks) {
    const { lang, pairs } = await trChunk(chunk);
    result.lang = result.lang || lang;
    chunk.forEach((line, i) => {
      let [en, rom] = pairs[i];
      if (!en || trNorm(en) === trNorm(line)) en = '';   // already English (or untranslatable): nothing to add
      if (!rom || !TR_OTHER_SCRIPT.test(line) || trNorm(rom) === trNorm(line)) rom = '';
      result.lines[line] = [en, rom];
    });
  }
  return result;
}
function trRemember(id, entry) {
  trMem.set(id, entry);
  if (trMem.size > TR_CACHE_MAX) {
    [...trMem.keys()].sort((a, b) => trMem.get(a).at - trMem.get(b).at).slice(0, trMem.size - TR_CACHE_MAX).forEach((k) => trMem.delete(k));
  }
  store.set(TR_CACHE_KEY, JSON.stringify(Object.fromEntries(trMem)));   // if storage is full it still works for the visit
}
/* Make sure the song on screen has its translation, or is being fetched. Called on every render while the setting
   is on; cheap once the song is complete (tr.doneFor). */
function trKick() {
  const id = player.trackId;
  if (tr.mode === 'off' || !trHasLyrics()) return;
  if (tr.track !== id) {
    tr.track = id; tr.entry = trMem.get(id) || null; tr.doneFor = null;
    tr.tries = 0; tr.retryAt = 0; tr.state = tr.entry ? 'ready' : 'idle';
  }
  if (tr.doneFor === player.lyrics || tr.inflight === id) return;
  const missing = trTexts().filter((t) => !tr.entry || !(t in tr.entry.lines));
  if (!missing.length) { tr.doneFor = player.lyrics; tr.state = 'ready'; return; }
  if (Date.now() < tr.retryAt || tr.tries > TR_RETRY_MS.length || navigator.onLine === false) return;
  tr.inflight = id; tr.state = 'loading';
  trFetch(missing).then((got) => {
    const entry = trMem.get(id) || { lang: '', lines: {} };
    Object.assign(entry.lines, got.lines);
    entry.lang = entry.lang || got.lang; entry.at = Date.now();
    trRemember(id, entry);
    if (tr.track === id) { tr.entry = entry; tr.state = 'ready'; tr.tries = 0; }
  }).catch(() => {
    if (tr.track !== id) return;
    tr.retryAt = Date.now() + TR_RETRY_MS[Math.min(tr.tries, TR_RETRY_MS.length - 1)];
    tr.tries++; tr.state = 'failed';
  }).finally(() => {
    if (tr.inflight === id) tr.inflight = null;
    tr.barKey = ''; render();
  });
}
window.addEventListener('online', () => { tr.tries = 0; tr.retryAt = 0; });

/* ---------- What to show ---------- */
// [romanised, English] for one line, as the setting asks.
function trCaption(text) {
  const [en, rom] = (tr.entry && tr.entry.lines[(text || '').trim()]) || ['', ''];
  return [tr.mode === 'en' ? '' : rom, tr.mode === 'rom' ? '' : en];
}
// Does the song on screen have anything to show for the setting? (Decides whether the strip is there at all.)
function trSongHas() {
  const e = tr.track === player.trackId ? tr.entry : null;
  if (!e || tr.mode === 'off') return false;
  return Object.values(e.lines).some(([en, rom]) => (tr.mode !== 'rom' && en) || (tr.mode !== 'en' && rom));
}
function trLangName(code) {
  if (!code) return 'This song';
  try { return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(code.split('-')[0]) || code; } catch { return code; }
}
function trHintText() {
  if (tr.mode === 'off') return 'For songs in other languages: an English line under the lyrics, the words in Latin letters, or both. Uses Google Translate.';
  const sent = ' Each song’s lyrics go to Google Translate once.';
  if (!trHasLyrics()) return 'Play a song in another language to see it here.' + sent;
  if (tr.track !== player.trackId || tr.state === 'idle' || tr.state === 'loading') return 'Translating this song…';
  if (tr.state === 'failed') {
    return tr.tries > TR_RETRY_MS.length ? 'Couldn’t reach Google Translate for this song.' : 'Couldn’t reach Google Translate. Lyrical will try again shortly.';
  }
  const e = tr.entry, name = trLangName(e.lang), vals = Object.values(e.lines);
  const hasEn = vals.some(([en]) => en), hasRom = vals.some(([, rom]) => rom);
  if (!hasEn && !hasRom) return (e.lang === 'en' ? 'This song is in English' : 'This song needs no translation') + ', so there’s nothing to add.';
  if (tr.mode === 'rom' && !hasRom) return name + ' is already written in Latin letters. Pick English or Both for a translation.';
  if (tr.mode === 'en' && !hasEn) return 'This song is in English, so there’s nothing to add.';
  return name + (tr.mode === 'en' ? ': English under the lyrics.' : tr.mode === 'rom' ? ': Latin letters under the lyrics.'
    : hasRom && hasEn ? ': Latin letters and English under the lyrics.' : hasEn ? ': English under the lyrics.' : ': Latin letters under the lyrics.');
}
function trMark() {
  document.querySelectorAll('#styleSheet [data-pick-tr]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pickTr === tr.mode)));
  const hint = $('trHint');
  if (hint) hint.textContent = trHintText();
}

/* ---------- The strip under the lyrics ---------- */
// The strip's text colour: the style's own when it reads on the style's background, else ink or paper.
function trColour(bar) {
  const cs = getComputedStyle(root);
  const bg = cs.getPropertyValue('--bg').trim(), fg = cs.getPropertyValue('--fg').trim();
  const key = bg + '|' + fg;
  if (key === tr.fgKey) return;
  tr.fgKey = key;
  const b = rgbOf(bg);
  const pick = fg && contrast(rgbOf(fg), b) >= 4.5 ? fg : contrast(INK, b) >= contrast(WHITE, b) ? 'var(--site-ink)' : 'var(--site-bg)';
  bar.style.setProperty('--tr-fg', pick);
  tr.shown = '';
}
// Shrink the text until it fits the strip (very long lines only; the strip's height never changes within a song).
function trFit(bar) {
  const inner = bar.firstElementChild;
  inner.style.fontSize = '';
  const cs = getComputedStyle(bar);
  const room = bar.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let size = parseFloat(getComputedStyle(inner).fontSize), guard = 0;
  while (inner.offsetHeight > room + 1 && size > 13 && guard++ < 30) { size *= 0.92; inner.style.fontSize = size + 'px'; }
}
function trShowLine(bar) {
  const view = currentView();
  const text = view.idx >= 0 ? (view.lines[view.idx].text || '') : '';
  const key = [player.trackId, tr.mode, text, tr.barKey, tr.fgKey, tr.entry?.at].join('|');
  if (key === tr.shown) return;
  tr.shown = key;
  const [rom, en] = trCaption(text);
  const romEl = bar.querySelector('.tr-rom'), enEl = bar.querySelector('.tr-en');
  romEl.textContent = rom; romEl.hidden = !rom;   // always as text, never HTML
  romEl.lang = (tr.entry?.lang || 'und').split('-')[0] + '-Latn';
  enEl.textContent = en; enEl.hidden = !en;
  trFit(bar);
}
/* Up next: the same lines under every lyric in the list (refreshSongPanel rebuilds the list on a new song). */
function trSub(text, cls, lang) {
  const s = document.createElement('span');
  s.className = 'tr-sub ' + cls; s.lang = lang; s.textContent = text;
  return s;
}
function trDecorateSong() {
  const box = $('songLines');
  const on = trSongHas();
  const key = [player.trackId, tr.mode, on ? tr.entry.at : 0, box.childElementCount].join('|');
  if (box.firstElementChild === tr.songFirst && key === tr.songKey) return;
  tr.songFirst = box.firstElementChild; tr.songKey = key;
  box.querySelectorAll('.tr-sub').forEach((s) => s.remove());
  if (!on || !trHasLyrics()) return;
  const lines = player.lyrics.lines, lang = (tr.entry.lang || 'und').split('-')[0] + '-Latn';
  [...box.children].forEach((el, i) => {
    const [rom, en] = trCaption(lines[i]?.text);
    if (rom) el.append(trSub(rom, 'tr-rom', lang));
    if (en) el.append(trSub(en, 'tr-en', 'en'));
  });
}
/* Called by render() before it draws: shows or hides the strip (refitting the lyrics when its height changes, in the
   same frame, as the dock does), puts the current line's caption in it, and keeps Up next and the hint current. */
function trTick() {
  const bar = $('trBar');
  if (!bar) return;
  if (tr.mode !== 'off') trKick();
  // Past the end of the song (Spotify out of reach, see render()): no line to caption.
  const ended = player.playing && player.durationMs > 0 && positionMs() - offsetMs > player.durationMs + 2000;
  const show = trHasLyrics() && trSongHas() && !ended;
  if (bar.hidden === show) bar.hidden = !show;
  const rows = tr.mode === 'both' ? '3' : '2';
  if (bar.dataset.rows !== rows) bar.dataset.rows = rows;
  const key = show ? [tr.mode, innerWidth, innerHeight, root.style.getPropertyValue('--scale'), root.classList.contains('panel-open')].join('|') : 'none';
  if (key !== tr.barKey) {
    tr.barKey = key; tr.shown = '';
    const h = (show ? bar.offsetHeight : 0) + 'px';
    if (root.style.getPropertyValue('--tr-h') !== h) { root.style.setProperty('--tr-h', h); syncShape(); invalidate(); }
  }
  if (show) { trColour(bar); trShowLine(bar); }
  if (songOpen()) trDecorateSong();
  const hintKey = [tr.mode, player.trackId, player.lyrics.kind, tr.state, tr.tries, tr.entry?.at].join('|');
  if (hintKey !== tr.hintKey) { tr.hintKey = hintKey; trMark(); }
}

/* ---------- Setting ---------- */
function trMode() { return tr.mode; }
function trSetMode(mode, fromPhone = false) {
  if (!TR_MODES.includes(mode)) return;
  tr.mode = mode; store.set(TR_KEY, mode);
  tr.tries = 0; tr.retryAt = 0; tr.doneFor = null; tr.barKey = ''; tr.hintKey = '';
  trMark();
  if (!fromPhone) { invalidate(); render(); castSendSettings(); }
}
// The TV: the setting as the phone sent it (anything unknown is ignored). applyCastSettings() re-renders.
function trApply(mode) { if (mode !== tr.mode) trSetMode(mode, true); }

/* ---------- Markup and styles (kept here so the feature is one file) ---------- */
const TR_CSS = `
  #trBar {
    --tr-size: calc(clamp(16px, min(3.3vh, 5.4vw), 34px) * var(--scale, 1));
    --tr-pad: clamp(8px, 1.6vh, 16px);
    position: fixed; z-index: 1; left: 0; right: var(--panel-right, 0px); bottom: calc(var(--panel-bottom, 0px) + var(--hud-h, 0px));
    height: calc(var(--tr-rows, 2) * 1.3 * var(--tr-size) + 2 * var(--tr-pad));
    display: flex; align-items: center; justify-content: center; overflow: hidden;
    padding: var(--tr-pad) max(4vw, 20px, env(safe-area-inset-right)) var(--tr-pad) max(4vw, 20px, env(safe-area-inset-left));
    background: var(--bg); color: var(--tr-fg, var(--fg));
    border-top: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    font-family: "Bricolage Grotesque", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-optical-sizing: auto;
    text-align: center; cursor: none;
  }
  #trBar[hidden], html.in-setup #trBar { display: none; }
  #trBar[data-rows="3"] { --tr-rows: 3; }
  html.show-cursor #trBar { cursor: default; }
  #trBar .tr-in { font-size: var(--tr-size); line-height: 1.3; max-width: 62em; }
  #trBar p { margin: 0; text-wrap: balance; overflow-wrap: anywhere; font-synthesis: none; }
  #trBar p[hidden] { display: none; }
  #trBar .tr-rom { font-weight: 600; }
  #trBar .tr-en { font-weight: 400; }
  #trBar .tr-rom:not([hidden]) + .tr-en { font-size: 0.88em; }
  .tr-pick { padding: 18px 0 6px; }
  .tr-pick h3 { margin: 0 0 10px; }
  .tr-pick .seg { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .tr-pick .seg button {
    min-height: 48px; border-radius: var(--site-radius-pill); background: transparent; color: var(--site-ink); font-weight: 600;
    padding: 8px 4px; line-height: 1.2; box-shadow: inset 0 0 0 1px var(--site-line-strong); overflow-wrap: anywhere;
  }
  .tr-pick .seg button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .tr-pick .seg button:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  .jump .tr-sub { display: block; font-size: 14px; line-height: 1.35; font-weight: 400; color: var(--site-muted); margin-top: 1px; }
  .jump .tr-sub.tr-rom { font-weight: 500; margin-top: 3px; }
  .jump[aria-current] .tr-sub { color: inherit; }
`;
function trSetup() {
  const style = document.createElement('style');
  style.id = 'trStyles'; style.textContent = TR_CSS;
  document.head.append(style);
  const bar = document.createElement('div');
  bar.id = 'trBar'; bar.hidden = true;
  bar.innerHTML = '<div class="tr-in"><p class="tr-rom"></p><p class="tr-en" lang="en"></p></div>';
  // A tap on the strip does what a tap on the lyrics does (show or hide the controls, close a panel).
  bar.addEventListener('click', (e) => { e.stopPropagation(); stage.click(); });
  screenEl.after(bar);
  const pick = document.querySelector('#panel-styles .colour-pick');
  if (pick) {
    const box = document.createElement('div');
    box.className = 'tr-pick';
    box.innerHTML = '<h3 id="trTitle">Translation</h3>' +
      '<div class="seg" role="group" aria-labelledby="trTitle">' +
      '<button type="button" data-pick-tr="off">Off</button>' +
      '<button type="button" data-pick-tr="en">English</button>' +
      '<button type="button" data-pick-tr="rom">Romanised</button>' +
      '<button type="button" data-pick-tr="both">Both</button></div>' +
      '<p class="hint" id="trHint"></p>';
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick-tr]');
      if (b) trSetMode(b.dataset.pickTr);
    });
    pick.after(box);
  }
  trMark();
  render();
}
trSetup();

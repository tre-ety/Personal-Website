// Lyrical: translation and romanisation (18 Dec 2026). Miguel asked for a toggle that shows a translated or romanised
// line for songs that are not in English. Loaded after lyrical.js as a classic script: it uses lyrical.js's globals
// (player, store, render, ...), and its own functions are page globals that the tests call. Everything about the
// feature is in this file (its CSS and markup too); lyrical.js only calls trTick() from render() and passes the
// setting to the TV in castSettings() / applyCastSettings().
//
// - Setting: Settings > Translation (Style panel until batch 2): Off (the default), the chosen language (English unless changed under "Translate into", 19 Dec), Romanised or Both. Saved in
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
//   Since 29 Dec its phrases light up as they are sung (trPhrases), and in the Special styles it has no bar of its own:
//   the style's background carries on under it.
// - Filipino: contractions are written out before they are sent, and the language is named (filipino.js, 29 Dec).
'use strict';

const TR_MODES = ['off', 'en', 'rom', 'both'];
const TR_KEY = 'lyricsScreen.translate';
const TR_CACHE_KEY = 'lyricsScreen.translations';
const TR_CACHE_MAX = 60;
const TR_SINGLE = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&dt=rm&sl=';
const TR_LINES = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=';   // one answer per line
/* The language to translate into (19 Dec, backlog L5): English unless picked under Settings > Translation. The "en"
   mode and the [translation, romanised] pairs keep their names; they hold the chosen language. Songs are kept per
   language (the cache key is the song id, plus "|" and the language when it is not English). */
const TR_TO_KEY = 'lyricsScreen.translateTo';
const TR_LANGS = ['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'sv', 'pl', 'tr', 'ru', 'ar', 'hi', 'id', 'tl', 'vi', 'th', 'ja', 'ko', 'zh-CN', 'zh-TW'];
const TR_CHUNK = 4000;                      // characters per request (a 400-line test song of 5,900 went in one)
const TR_RETRY_MS = [20000, 60000, 180000]; // after a failure; then it stops trying for that song
// A letter from any script other than Latin: only lines with one of these get a romanised form.
const TR_OTHER_SCRIPT = /(?!\p{Script=Latin})\p{L}/u;

const tr = {
  mode: TR_MODES.includes(store.get(TR_KEY)) ? store.get(TR_KEY) : 'off',
  to: TR_LANGS.includes(store.get(TR_TO_KEY)) ? store.get(TR_TO_KEY) : 'en',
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
const trKeyFor = (id) => (tr.to === 'en' ? id : id + '|' + tr.to);
// The chosen language's name in English ("Spanish"), and its BCP 47 code for lang attributes.
function trToName(code = tr.to) {
  try { return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(code) || code; } catch { return code; }
}

/* ---------- Fetching ---------- */
const trNorm = (s) => (s || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// "Ah-ha, ah" and "pa-ra-ra": sounds, not words. Google turns them into others, and that one line gave a whole English song a strip.
const TR_SOUND = /^(?:a+h*|o+h*|h+[ao]+h*|u+h+|e+h+|y+e+a+h*|h*m+|w+h*o+a*h*|la|na|da|ra|pa|ri|ta|du|doo|hey|ay|rap)$/;
const trOnlySounds = (line) => line.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean).every((w) => TR_SOUND.test(w));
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
   by line (translate_a/t takes one q per line and answers in the same order), and romanised forms are left out.
   A Filipino song is sent as Filipino, its contractions written out (filipino.js, 29 Dec): Google took "'king" (my) for a name. */
async function trChunk(lines, fil) {
  const asked = fil ? lines.map(Filipino.plain) : lines, langs = (fil ? 'tl' : 'auto') + '&tl=' + encodeURIComponent(tr.to);
  const data = await trPost(TR_SINGLE + langs, { q: asked.join('\r\n') });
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
    const each = await trPost(TR_LINES + langs, asked.map((q) => ['q', q]));
    english = lines.map((_, i) => (Array.isArray(each?.[i]) ? each[i][0] : each?.[i]) || '');
  }
  const roms = rom ? rom.trim().split(/\s*(?:\r\n?|\n)\s*/) : [];
  return {
    lang: typeof data?.[2] === 'string' ? data[2] : '',
    pairs: lines.map((line, i) => [String(english[i] || '').trim(), roms.length === lines.length ? roms[i].trim() : '']),
  };
}
async function trFetch(lines, fil) {
  const chunks = [[]]; let size = 0;
  for (const l of lines) {
    if (size + l.length > TR_CHUNK && chunks[chunks.length - 1].length) { chunks.push([]); size = 0; }
    chunks[chunks.length - 1].push(l); size += l.length + 2;
  }
  const result = { lang: '', lines: {} };
  for (const chunk of chunks) {
    const { lang, pairs } = await trChunk(chunk, fil);
    result.lang = result.lang || lang;
    chunk.forEach((line, i) => {
      let [en, rom] = pairs[i];
      if (!en || trOnlySounds(line) || trNorm(en) === trNorm(line) || (fil && trNorm(en) === trNorm(Filipino.plain(line)))) en = '';   // already in that language (or untranslatable): nothing to add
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
  const id = trKeyFor(player.trackId);
  if (tr.mode === 'off' || !trHasLyrics()) return;
  if (tr.track !== id) {
    tr.track = id; tr.entry = trMem.get(id) || null; tr.doneFor = null;
    tr.tries = 0; tr.retryAt = 0; tr.state = tr.entry ? 'ready' : 'idle';
  }
  if (tr.doneFor === player.lyrics || tr.inflight === id) return;
  const fil = Filipino.here(), old = fil && !tr.entry?.fil;   // Filipino songs saved before 29 Dec are asked for again
  const missing = trTexts().filter((t) => old || !tr.entry || !(t in tr.entry.lines));
  if (!missing.length) { tr.doneFor = player.lyrics; tr.state = 'ready'; return; }
  if (Date.now() < tr.retryAt || tr.tries > TR_RETRY_MS.length || navigator.onLine === false) return;
  tr.inflight = id; tr.state = 'loading';
  trFetch(missing, fil).then((got) => {
    const entry = trMem.get(id) || { lang: '', lines: {} };
    Object.assign(entry.lines, got.lines);
    entry.lang = entry.lang || got.lang; entry.at = Date.now(); if (fil) entry.fil = 1;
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
  const e = tr.track === trKeyFor(player.trackId) ? tr.entry : null;
  if (!e || tr.mode === 'off') return false;
  return Object.values(e.lines).some(([en, rom]) => (tr.mode !== 'rom' && en) || (tr.mode !== 'en' && rom));
}
function trLangName(code) {
  if (!code) return 'This song';
  try { return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(code.split('-')[0]) || code; } catch { return code; }
}
function trHintText() {
  const to = trToName();
  if (tr.mode === 'off') return '';   // what it does is behind the info button (trMark)
  if (!trHasLyrics()) return 'Play a song in another language to see it here.';
  if (tr.track !== trKeyFor(player.trackId) || tr.state === 'idle' || tr.state === 'loading') return 'Translating this song…';
  if (tr.state === 'failed') {
    return tr.tries > TR_RETRY_MS.length ? 'Couldn’t reach Google Translate for this song.' : 'Couldn’t reach Google Translate. Lyrical will try again shortly.';
  }
  const e = tr.entry, name = trLangName(e.lang), vals = Object.values(e.lines);
  const hasEn = vals.some(([en]) => en), hasRom = vals.some(([, rom]) => rom);
  const same = e.lang && e.lang.split('-')[0] === tr.to.split('-')[0];
  if (!hasEn && !hasRom) return (same ? `This song is in ${to}` : 'This song needs no translation') + ', so there’s nothing to add.';
  if (tr.mode === 'rom' && !hasRom) return name + ` is already written in Latin letters. Pick ${to} or Both for a translation.`;
  if (tr.mode === 'en' && !hasEn) return `This song is already in ${to}, so there’s nothing to add.`;
  return name + (tr.mode === 'en' ? `: ${to} under the lyrics.` : tr.mode === 'rom' ? ': Latin letters under the lyrics.'
    : hasRom && hasEn ? `: Latin letters and ${to} under the lyrics.` : hasEn ? `: ${to} under the lyrics.` : ': Latin letters under the lyrics.');
}
function trMark() {
  document.querySelectorAll('[data-pick-tr]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pickTr === tr.mode)));
  const hint = $('trHint');
  if (!hint) return;
  hint.textContent = trHintText();
  $('trTip').textContent = `For songs in other languages. Adds a line in ${trToName()} under the lyrics, the words in Latin letters, or both. ` +
    'Each song’s lyrics are sent to Google Translate once.';
}

/* ---------- The strip under the lyrics ---------- */
// The strip's text colour: the style's own when it reads on the style's background, else ink or paper.
function trColour(bar) {
  const cs = getComputedStyle(root);
  const bg = cs.getPropertyValue('--bg').trim(), fg = cs.getPropertyValue('--fg').trim();
  const open = bar.classList.contains('open'), key = bg + '|' + fg + '|' + open;
  if (key === tr.fgKey) return;
  tr.fgKey = key;
  const b = rgbOf(bg), own = fg && contrast(rgbOf(fg), b) >= 4.5, dark = contrast(INK, b) >= contrast(WHITE, b);
  bar.style.setProperty('--tr-fg', own ? fg : dark ? 'var(--site-ink)' : 'var(--site-bg)');
  // The words not sung yet: half way to the background, or as near to it as still reads at 5:1. In the Special styles
  // what shows behind them can be lighter than --bg (Lock screen's glow, the dots of Cursors), so there they stay brighter.
  const f = own ? rgbOf(fg) : dark ? INK : WHITE, mix = (a) => f.map((v, i) => Math.round(v * a + b[i] * (1 - a)));
  let a = 0.5;
  while (a < 1 && contrast(mix(a), b) < (open ? 7.4 : 5)) a += 0.05;
  bar.style.setProperty('--tr-dim', a < 1 ? `rgb(${mix(a).join(' ')})` : 'var(--tr-fg)');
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
/* The translation follows the singing (29 Dec, Miguel: "how they show up on special styles or dynamic lyrical styles"): it
   stands there whole, and each of its phrases lights up as that part of the line is sung. The two languages put their
   words in another order, so it goes by the phrase, not the word: part by part where both have as many commas and stops,
   else by how far the line has got. */
const trTimes = { ...timeline, items: [] };   // its own animations: the lyrics clear theirs whenever they are drawn again
const trParts = (words) => {
  const out = [[]];
  words.forEach((w, i) => { out[out.length - 1].push(i); if (i < words.length - 1 && /[,.;:!?\u2026)]["'\u201D\u2019]*$/.test(w)) out.push([]); });
  return out;
};
function trPhrases(text, view) {   // [phrase, ms from the line's start]
  const sung = view.lines[view.idx].text.split(/\s+/).filter(Boolean), times = wordTimings(view, sung), words = text.split(/\s+/).filter(Boolean);
  let from = trParts(sung), to = trParts(words);
  if (from.length !== to.length) { from = [sung.map((_, i) => i)]; to = [words.map((_, i) => i)]; }
  return to.flatMap((part, k) => {
    const last = times[from[k][from[k].length - 1]], start = times[from[k][0]][0], long = last[0] + last[1] - start;
    const toks = part.map((i) => ({ text: words[i], wide: words[i].length }));
    const runs = window.spKit ? window.spKit.split(toks, { target: 15, max: 26, most: 4, runs: 6, fil: false }) : [toks];
    const all = toks.reduce((n, t) => n + t.wide, 0);
    let done = 0;
    return runs.map((run) => { const at = start + (done / all) * long; done += run.reduce((n, t) => n + t.wide, 0); return [run.map((t) => t.text).join(' '), at]; });
  });
}
function trWrite(el, text, view) {
  el.textContent = text; el.hidden = !text;   // always as text, never HTML
  if (!text || !animated(view) || view.reading) return;
  const { start, dur } = lineWindow(view.lines, view.idx), phrases = trPhrases(text, view);
  if (phrases.length < 2) return;
  el.replaceChildren(...phrases.flatMap(([words, at], i) => {
    const s = document.createElement('span');
    s.textContent = words;
    trTimes.add(s, [{ color: 'var(--tr-dim)' }, { color: 'var(--tr-fg)' }], { delay: Math.min(at, Math.max(0, dur - 200)), duration: Math.min(180, dur) }, start);
    return i ? [' ', s] : [s];
  }));
}
function trShowLine(bar) {
  const view = currentView();
  const text = view.idx >= 0 ? (view.lines[view.idx].text || '') : '';
  const key = [player.trackId, tr.mode, text, view.idx, animated(view) && !view.reading, tr.barKey, tr.fgKey, tr.entry?.at].join('|');
  if (key === tr.shown) return;
  tr.shown = key;
  trTimes.clear();
  const [rom, en] = trCaption(text);
  const romEl = bar.querySelector('.tr-rom'), enEl = bar.querySelector('.tr-en');
  trWrite(romEl, rom, view); trWrite(enEl, en, view);
  romEl.lang = (tr.entry?.lang || 'und').split('-')[0] + '-Latn';
  enEl.lang = tr.to;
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
    if (en) el.append(trSub(en, 'tr-en', tr.to));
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
    if ((root.style.getPropertyValue('--tr-h') || '0px') !== h) { root.style.setProperty('--tr-h', h); syncShape(); invalidate(); }
  }
  if (show) {
    const open = STYLES[shownStyle()]?.group === 'Special';
    if (bar.classList.contains('open') !== open) bar.classList.toggle('open', open);
    trColour(bar); trShowLine(bar); trTimes.sync();
  } else if (trTimes.items.length) { trTimes.clear(); tr.shown = ''; }
  if (songOpen()) trDecorateSong();
  const hintKey = [tr.mode, player.trackId, player.lyrics.kind, tr.state, tr.tries, tr.entry?.at].join('|');
  if (hintKey !== tr.hintKey) { tr.hintKey = hintKey; trMark(); }
}

/* ---------- Setting ---------- */
function trMode() { return tr.mode; }
function trTo() { return tr.to; }
function trSetTo(code, fromPhone = false) {
  if (!TR_LANGS.includes(code) || code === tr.to) return;
  tr.to = code; store.set(TR_TO_KEY, code);
  tr.track = null; tr.entry = null; tr.inflight = null; tr.tries = 0; tr.retryAt = 0; tr.doneFor = null; tr.barKey = ''; tr.hintKey = ''; tr.shown = '';
  const sel = $('trTo'); if (sel && sel.value !== code) sel.value = code;
  const b = document.querySelector('[data-pick-tr="en"]'); if (b) b.textContent = trToName();
  trMark();
  if (!fromPhone) { invalidate(); render(); castSendSettings(); }
}
function trToApply(code) { if (code && code !== tr.to) trSetTo(code, true); }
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
  #trBar.open { background: none; border-top-color: transparent; }   /* the Special styles' own background carries on under it */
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
  @media (max-width: 440px) { .tr-pick .seg { grid-template-columns: repeat(2, minmax(0, 1fr)); } }   /* four across broke "Romanised" in two */
  .tr-pick .seg button {
    min-height: 48px; border-radius: var(--site-radius-pill); background: var(--site-panel); color: var(--site-ink); font-weight: 600;
    padding: 8px 4px; line-height: 1.2; overflow-wrap: anywhere;
  }
  .tr-pick .seg button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .tr-pick .seg button:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  .tr-pick .tr-to { display: block; margin: 14px 0 6px; font-size: 14px; font-weight: 600; color: var(--site-ink-2); }
  .tr-pick select {
    width: 100%; min-height: 48px; padding: 0 12px; border: 0; border-radius: var(--site-radius-pill); font: inherit; font-size: 16px;
    background: var(--site-panel); color: var(--site-ink); box-shadow: inset 0 0 0 1px var(--site-line-strong);
  }
  .tr-pick select:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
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
    box.innerHTML = infoMark('h3', 'Translation', 'trTip', '', 'trTitle') +
      '<div class="seg" role="group" aria-labelledby="trTitle">' +
      '<button type="button" data-pick-tr="off">Off</button>' +
      '<button type="button" data-pick-tr="en"></button>' +
      '<button type="button" data-pick-tr="rom">Romanised</button>' +
      '<button type="button" data-pick-tr="both">Both</button></div>' +
      '<label class="tr-to" for="trTo">Translate into</label><select id="trTo"></select>' +
      '<p class="hint" id="trHint"></p>';
    infoSet(box);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick-tr]');
      if (b) trSetMode(b.dataset.pickTr);
    });
    const sel = box.querySelector('#trTo');
    const names = TR_LANGS.map((c) => [c, trToName(c)]).sort((a, b) => (a[0] === 'en' ? -1 : b[0] === 'en' ? 1 : a[1].localeCompare(b[1], 'en-GB')));
    for (const [code, name] of names) sel.append(new Option(name, code, false, code === tr.to));
    sel.addEventListener('change', () => trSetTo(sel.value));
    box.querySelector('[data-pick-tr="en"]').textContent = trToName();
    pick.after(box);
  }
  trMark();
  render();
}
trSetup();

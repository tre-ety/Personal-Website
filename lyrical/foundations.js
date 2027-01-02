// Lyrical: batch 1 of the 19 Dec 2026 feature backlog ("fix and foundations"). Miguel asked for the backlog to be
// built batch by batch. Loaded after lyrical.js as a classic script, like translate.js: it uses lyrical.js's globals
// (player, store, render, ...), and keeps each feature's CSS and markup here. lyrical.js has only small hooks:
// lookupLyrics() asks window.lyricsPicked(), render() runs renderHooks, renderJumps() asks
// window.usedJump(), openChooser() fires 'lyrical:chooser', the panels close each other through morePanels, and
// castSettings() / applyCastSettings() carry the chosen versions to the TV.
//
// - L1 Other versions: Up next > Lyrics > "Other versions" (or "Find lyrics" when there are none) lists LRCLIB's
//   matches for the song, closest length and timed first. Choosing one shows it at once and remembers it for that
//   song (lyricsScreen.lyricsPicks = { song id: LRCLIB id, or 0 for "show no lyrics" }, the last 500 songs). The choice
//   feeds everything that reads lyrics: the saved copy (offline), cards, translation and Search favourites. It
//   follows the phone to the TV.
// - F1 What's new: a panel like Up next that lists what changed. It opens by itself once per update, only while
//   nothing plays (never over a sung line) and never on the TV; Style > Size > "What's new" opens it any time.
// - F2 Most used: time on screen per style and per font, counted on this device only (lyricsScreen.usage, every 15 s
//   while a song with lyrics plays and Lyrical is on screen). The Style panel lists the most used at the top, and
//   after two weeks the ones never tried.
// - L2 Break countdown: in a long instrumental gap (the intro, a blank line, or a sung line held well past its time),
//   a strip under the lyrics counts down to the next line and shows it. Like the translation strip it takes its
//   height from the lyrics area (--brk-h), so no line is ever under it. No progress bar under reduced motion.
'use strict';

/* ---------- L1: another lyrics version for a song ---------- */
const PICKS_KEY = 'lyricsScreen.lyricsPicks';
const PICKS_MAX = 500;    // songs remembered on this device
const PICKS_SEND = 100;   // the most recent ones sent to the TV with the other settings
function readPicks(v) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [id, n] of Object.entries(v)) {
    if (id && id.length <= 200 && Number.isSafeInteger(n) && n >= 0) out[id] = n;
  }
  return out;
}
let lyricsPicks = readPicks(store.json(PICKS_KEY));
function savePicks() {
  const ids = Object.keys(lyricsPicks);
  for (const id of ids.slice(0, Math.max(0, ids.length - PICKS_MAX))) delete lyricsPicks[id];
  store.set(PICKS_KEY, JSON.stringify(lyricsPicks));
}
function setPick(id, n) {
  delete lyricsPicks[id];               // last changed last, so the oldest go first
  if (n !== undefined) lyricsPicks[id] = n;
  savePicks();
}
// lyrical.js lookupLyrics(): the LRCLIB id chosen for the song, 0 for "show no lyrics", undefined for automatic.
window.lyricsPicked = (id) => (Object.hasOwn(lyricsPicks, id) ? lyricsPicks[id] : undefined);
window.lyricsPicksToSend = () => Object.fromEntries(Object.entries(lyricsPicks).slice(-PICKS_SEND));
// The TV: the phone's choices. A song whose choice changed is read again (its saved copy is from the old choice).
window.lyricsPicksApply = (v) => {
  if (!TV || !v || typeof v !== 'object') return;
  const sent = readPicks(v);
  let reload = false;
  for (const [id, n] of Object.entries(sent)) {
    if (lyricsPicks[id] === n) continue;
    setPick(id, n);
    store.del(KEY.lyrics + id);
    if (id === player.trackId) reload = true;
  }
  if (reload && player.item) loadLyrics(player.item);
};

const pick = { item: null, results: [], run: 0, before: null };
const sameRecord = (a, b) => (!a && !b) || (!!a && !!b && a.instrumental === b.instrumental &&
  (a.syncedLyrics || null) === (b.syncedLyrics || null) && (a.plainLyrics || null) === (b.plainLyrics || null));
const songArtists = (item) => (item?.artists || []).map((a) => a.name).join(', ');

function openPick() {
  const item = player.item;
  if (!item || !player.trackId) return;
  pick.item = item;
  $('pickSong').textContent = item.name + (songArtists(item) ? ' · ' + songArtists(item) : '');
  $('pickInput').value = cleanTitle(item.name) + ' ' + (item.artists?.[0]?.name || '');
  $('pickList').replaceChildren();
  markPickButtons();
  $('pickDialog').showModal();
  pickSearch(true);
}
function closePick() { if ($('pickDialog').open) $('pickDialog').close(); }
async function pickSearch(first) {
  const item = pick.item, run = ++pick.run;
  const note = $('pickNote');
  note.textContent = 'Searching LRCLIB…';
  $('pickList').replaceChildren();
  let results = [];
  try {
    const typed = $('pickInput').value.trim();
    results = first
      ? await lrclib('search', { track_name: cleanTitle(item.name), artist_name: item.artists?.[0]?.name || '' }) || []
      : typed ? await lrclib('search', { q: typed }) || [] : [];
    // A strict first search with nothing in it: try the looser free-text form once.
    if (first && !results.length && typed) results = await lrclib('search', { q: typed }) || [];
  } catch {
    if (run === pick.run) note.textContent = "Couldn't reach LRCLIB. Check the connection and try again.";
    return;
  }
  if (run !== pick.run) return;
  const want = Math.round((item.duration_ms || 0) / 1000);
  const off = (r) => Math.abs((Number(r.duration) || 0) - want);
  pick.results = results.filter((r) => r && Number.isSafeInteger(r.id) && (r.syncedLyrics || r.plainLyrics || r.instrumental))
    .sort((a, b) => (off(a) > 4) - (off(b) > 4) || !!b.syncedLyrics - !!a.syncedLyrics || off(a) - off(b))
    .slice(0, 20);
  note.textContent = pick.results.length ? '' : 'Nothing found. Try other words, such as the song title alone.';
  showPickResults();
}
function showPickResults() {
  const item = pick.item, want = Math.round((item.duration_ms || 0) / 1000);
  const now = cacheGet(item.id, false)?.record;   // the saved copy is what shows for the song
  const chosen = window.lyricsPicked(item.id);
  $('pickList').replaceChildren(...pick.results.map((r, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pick-row'; b.dataset.i = String(i);
    const showing = now !== undefined && sameRecord(keepRecord(r), now) && chosen !== 0;
    b.setAttribute('aria-pressed', String(showing));
    const name = document.createElement('strong');
    name.textContent = r.trackName || r.name || 'Untitled';
    const by = document.createElement('span');
    by.textContent = [r.artistName, r.albumName].filter(Boolean).join(' · ');
    const meta = document.createElement('span');
    meta.className = 'meta';
    const d = Number(r.duration) || 0, diff = Math.round(d - want);
    const kind = r.instrumental ? 'Instrumental' : r.hasWordSync ? 'Timed word by word' : r.syncedLyrics ? 'Timed' : 'Not timed';
    meta.textContent = [mmss(d * 1000), diff === 0 ? 'same length' : Math.abs(diff) + ' s ' + (diff > 0 ? 'longer' : 'shorter'), kind].join(' · ');
    b.append(name, by, meta);
    const first = firstLine(r);
    if (first) { const p = document.createElement('span'); p.className = 'first'; p.textContent = '“' + first + '”'; b.append(p); }
    if (showing) { const t = document.createElement('span'); t.className = 'now'; t.textContent = 'Showing now'; b.append(t); }
    li.append(b);
    return li;
  }));
}
function firstLine(r) {
  const L = toLyrics(keepRecord(r));
  return (L.lines || []).map((l) => (l.text || '').trim()).find((t) => t && t !== '♪') || '';
}
function markPickButtons() {
  const chosen = pick.item ? window.lyricsPicked(pick.item.id) : undefined;
  $('btnPickNone').setAttribute('aria-pressed', String(chosen === 0));
  $('btnPickAuto').disabled = chosen === undefined;
}
// Show a record for the song now, keep it as its saved copy, and update Search favourites if the song is in it.
function applyRecord(item, record) {
  cachePut(item.id, record);
  if (player.trackId === item.id) { player.lyrics = toLyrics(record); invalidate(); render(); }
  const saved = findStored();
  if (saved.songs[item.id]) {
    saved.songs[item.id] = findPack(item, record);
    findSave(saved);
    if (find.loaded && find.songs.has(item.id)) find.songs.set(item.id, findEntry(item.id, saved.songs[item.id]));
  }
  castSendSettings();
}
function choose(item, n, record, message) {
  window.edForget?.(item.id);   // a fix made by hand (edit.js, 20 Dec) gives way to the version picked
  const before = { n: window.lyricsPicked(item.id), record: cacheGet(item.id, false)?.record ?? null };
  setPick(item.id, n);
  applyRecord(item, record);
  closePick();
  toast(message, UNDO_MS);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.textContent = 'Undo';
  btn.setAttribute('aria-label', 'Undo, back to the lyrics shown before');
  btn.addEventListener('click', () => {
    clearTimeout(toastTimer); $('toast').hidden = true;
    setPick(item.id, before.n);
    applyRecord(item, before.record);
  });
  $('toast').append(' ', btn);
}
async function useAutomatic() {
  const item = pick.item;
  if (!item) return;
  const before = window.lyricsPicked(item.id);
  setPick(item.id, undefined);
  $('pickNote').textContent = 'Finding the automatic match…';
  let record;
  try { record = await lookupLyrics(item); record = await addWords(item, record).catch(() => record); }
  catch {
    setPick(item.id, before);
    $('pickNote').textContent = "Couldn't reach LRCLIB. Check the connection and try again.";
    return;
  }
  setPick(item.id, before);   // so Undo in choose() knows what it was
  choose(item, undefined, record, 'Back to the automatic match for this song.');
}

/* ---------- F2: most used styles and fonts ---------- */
const USAGE_KEY = 'lyricsScreen.usage';
const USAGE_STEP_S = 15;
const USAGE_TOP = 6, USAGE_MIN_S = 120, UNTRIED_AFTER_MS = 14 * 86400000;
function readUsage(v) {
  const clean = (o, known) => {
    const out = {};
    if (o && typeof o === 'object') for (const [k, s] of Object.entries(o)) if (Object.hasOwn(known, k) && Number.isFinite(s) && s > 0) out[k] = s;
    return out;
  };
  const since = Number.isFinite(v?.since) && v.since <= Date.now() ? v.since : 0;
  return { since, styles: clean(v?.styles, STYLES), fonts: clean(v?.fonts, FONTS) };
}
const usage = readUsage(store.json(USAGE_KEY));
if (!usage.since && !TV) { usage.since = Date.now(); store.set(USAGE_KEY, JSON.stringify(usage)); }
function usageTick() {
  if (TV || document.hidden || !started || !$('setup').hidden || !player.playing) return;
  const k = player.lyrics.kind;
  if (k !== 'synced' && k !== 'plain') return;
  usage.styles[currentStyle] = (usage.styles[currentStyle] || 0) + USAGE_STEP_S;
  if (currentFont !== 'own') usage.fonts[currentFont] = (usage.fonts[currentFont] || 0) + USAGE_STEP_S;   // Medley's fonts are its styles' own
  store.set(USAGE_KEY, JSON.stringify(usage));
}
setInterval(usageTick, USAGE_STEP_S * 1000);
const usageOf = (kind) => (kind === 'style' ? usage.styles : usage.fonts);
function topUsed(kind) {
  const counts = usageOf(kind);
  return Object.keys(counts).filter((id) => counts[id] >= USAGE_MIN_S).sort((a, b) => counts[b] - counts[a]).slice(0, USAGE_TOP);
}
function untried(kind) {
  if (!usage.since || Date.now() - usage.since < UNTRIED_AFTER_MS) return [];
  const counts = usageOf(kind);
  return Object.keys(kind === 'style' ? STYLES : FONTS).filter((id) => !counts[id]);
}
function spent(s) {
  const m = Math.round(s / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
}
const sinceText = () => new Date(usage.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
// A card's time on screen, after its name
function usedTime(c, s) {
  const t = document.createElement('span');
  t.className = 'used-t'; t.textContent = ' ' + spent(s);
  c.querySelector('.tile-name')?.append(t);
}
// Sort by > Most used puts every style in this order with its time, so the row of six would only say it twice.
const sortedByUse = (kind) => kind === 'style' && styleSort === 'used';
window.styleUse = (id) => usage.styles[id] || 0;
function usedRender(kind) {
  const host = kind === 'style' ? $('styleGroups') : $('fontGroups');
  host.querySelector(':scope > .used-block')?.remove();
  if (kind === 'style') {
    orderStyles();
    $('styleSort').querySelector('[value="used"]').disabled = !Object.keys(usage.styles).length;
    host.querySelectorAll(':scope > .tiles .used-t').forEach((t) => t.remove());
    if (sortedByUse(kind)) for (const c of host.querySelectorAll(':scope > .tiles > .card')) {
      const s = window.styleUse(c.firstElementChild.dataset.pickStyle);
      if (s >= 30) usedTime(c, s);
    }
  }
  const top = sortedByUse(kind) ? [] : topUsed(kind), never = untried(kind);
  if (!top.length && !never.length) return;
  const block = document.createElement('div');
  block.className = 'used-block';
  if (top.length) {
    block.innerHTML = infoMark('h3', 'Most used', 'usedTip-' + kind, 'The times are how long each one has been on screen on this device since ' + sinceText() + '.', 'grp-' + kind + '-used');
    block.firstChild.className = 'grp';
    infoSet(block);
    const grid = document.createElement('div');
    grid.className = kind === 'style' ? 'tiles' : 'tiles fonts';
    for (const id of top) {
      const c = kind === 'style' ? styleCard(id) : fontCard(id);
      usedTime(c, usageOf(kind)[id]);
      grid.append(c);
    }
    block.append(grid);
  }
  if (never.length) {
    const h = document.createElement('h3');
    h.className = 'grp'; h.id = 'grp-' + kind + '-untried';
    h.textContent = 'Not tried yet';
    const row = document.createElement('div');
    row.className = 'untried';
    for (const id of never) {
      const b = document.createElement('button');
      b.type = 'button';
      if (kind === 'style') { b.dataset.pickStyle = id; b.textContent = STYLES[id].name; }
      else { b.dataset.pickFont = id; b.textContent = FONTS[id].name; }
      row.append(b);
    }
    block.append(h, row);
  }
  const fav = host.querySelector(':scope > .fav-block');
  if (fav) fav.after(block); else host.prepend(block);
}
window.usedJump = (kind) => { const n = sortedByUse(kind) ? 0 : topUsed(kind).length; return n ? ['Most used', n, 'used'] : null; };
function usedRefresh() {
  for (const kind of ['style', 'font']) { usedRender(kind); renderJumps(kind); }
  markChooser();
}
document.addEventListener('lyrical:chooser', usedRefresh);

/* ---------- L2: countdown in long instrumental breaks ---------- */
const BREAK_BLANK_MS = 10000;   // the intro or a blank line: a gap at least this long gets the countdown at once
const BREAK_HELD_MS = 15000;    // a sung line followed by a gap this long ...
const BREAK_HOLD_MS = 6000;     // ... gets it once the line has been up this long, and, where the lyrics have word times, once
const BREAK_LEFT_MS = 6000;     // its last word is sung and at least this long is left (29 Dec: slow ballads got it in the middle of a line)
const brk = { key: '', fgKey: '', text: '', next: '' };
function breakState() {
  const L = player.lyrics;
  if (!player.trackId || L.kind !== 'synced' || !$('message').hidden || !$('art').hidden) return null;
  if (player.playing && player.durationMs > 0 && positionMs() - offsetMs > player.durationMs + 2000) return null;
  const view = currentView();
  const { lines, idx, pos } = view;
  const next = lines[idx + 1];
  if (!next) return null;
  const from = idx >= 0 ? lines[idx].t : 0;
  const text = idx >= 0 ? (lines[idx].text || '').trim() : '';
  const blank = idx < 0 || !text || text === '♪';
  const gap = next.t - from, left = next.t - pos, held = blank ? 0 : Math.max(from + BREAK_HOLD_MS, lineSung(lines[idx]) + 500);
  const show = left > 0 && (blank ? gap >= BREAK_BLANK_MS : gap >= BREAK_HELD_MS && pos >= held && next.t - held >= BREAK_LEFT_MS);
  if (!show) return null;
  // The line to come: the next one with words in it.
  let preview = '';
  for (let i = idx + 1; i < lines.length && !preview; i++) { const t = (lines[i].text || '').trim(); if (t && t !== '♪') preview = t; }
  return { left, gap, from, pos, intro: idx < 0, preview };
}
function breakColour(bar) {
  const cs = getComputedStyle(root);
  const bg = cs.getPropertyValue('--bg').trim(), fg = cs.getPropertyValue('--fg').trim();
  const key = bg + '|' + fg;
  if (key === brk.fgKey) return;
  brk.fgKey = key;
  const b = rgbOf(bg);
  const ok = fg && b && contrast(rgbOf(fg), b) >= 4.5;
  bar.style.setProperty('--brk-fg', ok ? fg : !b || contrast(INK, b) >= contrast(WHITE, b) ? 'var(--site-ink)' : 'var(--site-bg)');
}
function breakTick() {
  const bar = $('brkBar');
  if (!bar) return;
  const st = breakState();
  const show = !!st;
  if (show) {   // the words first, so the strip is measured with them in it
    breakColour(bar);
    const secs = Math.max(1, Math.ceil(st.left / 1000));
    const text = (st.intro ? 'First line in ' : 'Next line in ') + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
    if (text !== brk.text) { brk.text = text; bar.querySelector('.brk-when').textContent = text; }
    if (st.preview !== brk.next) { brk.next = st.preview; bar.querySelector('.brk-next').textContent = st.preview; }
    const done = Math.min(1, Math.max(0, (st.pos - st.from) / st.gap));
    bar.style.setProperty('--brk-done', done.toFixed(3));
  }
  if (bar.hidden === show) bar.hidden = !show;
  // Its height is taken from the lyrics area (refit once as it appears and once as it goes, with the next line).
  const key = show ? [innerWidth, innerHeight, root.style.getPropertyValue('--scale'), root.classList.contains('panel-open'), !!st.preview].join('|') : 'none';
  if (key !== brk.key) {
    brk.key = key;
    const h = (show ? bar.offsetHeight : 0) + 'px';
    if ((root.style.getPropertyValue('--brk-h') || '0px') !== h) { root.style.setProperty('--brk-h', h); syncShape(); invalidate(); }
  }
}

/* Called by render() before it draws (renderHooks). */
let pickBtnKey = '';
renderHooks.push(() => {
  breakTick();
  const btn = $('btnPickLyrics');
  if (btn && songOpen()) {
    const L = player.lyrics;
    const key = [player.trackId, L.kind].join('|');
    if (key !== pickBtnKey) {
      pickBtnKey = key;
      btn.hidden = TV || !player.trackId || L.kind === 'loading';
      btn.textContent = L.kind === 'none' ? 'Find lyrics' : 'Other versions';
    }
  }
});

/* ---------- F1: What's new ---------- */
const NEWS_KEY = 'lyricsScreen.newsSeen';
const NEWS = [   // newest first; a new release takes the next v and opens the sheet once on each device
  { v: 41, date: '2 January 2027', items: [
    { title: 'New style: Artboard', text: 'The song’s cover is open in a design program. Five colours are picked from it, the line sits in a selected text box beside it, and its main word takes one of those colours. The lines of the song are the layers.', go: 'style', sec: 'grp-style-special' },
    { title: 'Long exposure is gone', text: 'A screen that was using it now opens in Sleeve. A style of your own made from it keeps its colours and font. There are 85 styles, as before.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 40, date: '2 January 2027', items: [
    { title: 'Two new styles: Street map and Rain radar', text: 'Street map: the line is written along the streets of a town, and the route lights up under each word as it is sung. Rain radar: rain blows over a map of Britain and Ireland, and the line’s pictures land on the towns it reaches.', go: 'style', sec: 'grp-style-special' },
    { title: 'Drone show, Arena and Letter board are gone', text: 'A screen that was using one of these three now opens in Sleeve. A style of your own made from one keeps its colours and font. There are 85 styles, as before.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 39, date: '2 January 2027', items: [
    { title: 'Four new styles with the cover, like Sleeve', text: 'Backlight: the cover on a dark wall, lit from behind in its own colours, and the light swells with the words. Gatefold: the sleeve open flat, with the line printed on the inside page and one word on a block of colour. Tracklist: the lyrics as the songs of an album, the line you hear playing. Waveform: the whole song as bars, louder where it has more words, with its pictures along it.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 38, date: '2 January 2027', items: [
    { title: 'Three new styles that move like Map pins', text: 'Night drive: the line’s pictures are the road signs, and they light up and pass as their words are sung. Flight map: every line is a flight between two real cities. Trail run: a run drawn over the hills, with a photo for every picture.', go: 'style', sec: 'grp-style-special' },
    { title: 'And four more: Redacted, Departures, Video call and Thermostat', text: 'Redacted takes the black bars off the words as they are sung. Departures gives each phrase a row on the airport board. Video call gives each phrase a tile, lit while it is sung. Thermostat lights its ring with the words and warms up as the line goes on.', go: 'style', sec: 'grp-style-special' },
    { title: 'Washing line, Garden, Stairs and Lighthouse are gone', text: 'A screen that was using one of these four now opens in Sleeve. A style of your own made from one keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 37, date: '2 January 2027', items: [
    { title: 'Sort the styles', text: 'Sort by, above the styles, puts them A to Z, newest first or most used first. Your favourites stay at the top and follow the same order. Lyrical remembers the choice on this device.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 36, date: '2 January 2027', items: [
    { title: 'Three new Special styles: Lighthouse, Washing line and Cinema', text: 'Lighthouse turns its beam from word to word, and the line’s pictures sail past on boats. Washing line pegs each phrase up on something of its own, with a bird that hops along with the words. Cinema puts the line on the board over the doors, and its bulbs light as it is sung.', go: 'style', sec: 'grp-style-special' },
    { title: 'Medley stays longer', text: 'Each style now keeps for three or four lines, at random, before the next one comes. It was one line.', go: 'style', sec: 'grp-style-special' },
    { title: 'Metronome, Word bank and Post are gone', text: 'The three new styles have taken their places. A screen that was using one of them now opens in Sleeve. A style of your own made from one keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 35, date: '1 January 2027, evening', items: [
    { title: 'Twenty-nine new Special styles, 75 in all', text: 'Each has a layout of its own. From a screen: Calendar, Post, Browser, Picture check, Wallet, Word bank, Dashboard, Streak, Scan and News. On paper and in the room: Postcard, Magazine, Book stack, Clapperboard, Record, Metronome and Pie chart. From a game: Inventory, Dialogue and Stairs. In the sky: Daylight, Moon, Planets and Night train. From a lesson: Venn diagram, Pulse, Word cloud and Morse. In Garden a flower grows for every word. Medley uses all of them too.', go: 'style', sec: 'grp-style-special' },
    { title: 'Envelopes is gone', text: 'Garden has taken its place. A screen that was using Envelopes now opens in Sleeve. A style of your own made from it keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 34, date: '1 January 2027', items: [
    { title: 'Only the Special styles are left', text: 'The 53 styles in Classic, Calm, Bold and Playful have been taken out. A screen that was using one now opens in Sleeve, which has Cover’s look. Song rules and presets that used one are ignored, and a style of your own made from one keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 33, date: '30 December 2026, evening', items: [
    { title: 'Twenty new Special styles', text: 'Each has a layout of its own. Things you know from a phone: Checklist, Poll, Picker, Phone call, Widgets, Countdown, Glide and Quiz. Things from a desk: Timeline, Mixer, Board, Slides, Storyboard, Whiteboard and Swatches. Things to read: Dictionary, E-reader and Boarding pass. Score and Tuner work like Rebus. Medley uses all of them too.', go: 'style', sec: 'grp-style-special' },
    { title: 'Ten styles are gone', text: 'Singles, Sing-along, Stories, Lanterns, Jackpot, Face up, Marbles, Loupe, Tickets and Doodles have been taken out. A screen that was using one now opens in Ink. A style of your own made from one keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 32, date: '30 December 2026', items: [
    { title: 'Autofocus and Shop signs, more like film', text: 'Autofocus has the lights of a city out of focus behind the words. In Shop signs, the lit sign lights the street round it. In both, short lines fill the screen, and the song\u2019s title comes up before the first line and in breaks of four seconds or more. Shop signs now lights a word that says something, or none.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 31, date: '30 December 2026', items: [
    { title: 'Four Special styles like films', text: 'Singles has a record as big as a planet with the sun behind it. Sing-along is a cinema, lit by the ball. Map pins flies over a city at night. In Stories, a word\u2019s picture fills the screen behind the lines. Each has a slow camera, a wider view for choruses and its own lettering.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 30, date: '30 December 2026', items: [
    { title: 'Envelopes and Lanterns, redesigned', text: 'Envelopes is typed and set like an address. Lanterns has a string of lanterns across the top that fills as the song goes on. In both, a word turns into its picture while it is sung, for as long as it is held, and a chorus shows more pictures each time.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 29, date: '30 December 2026', items: [
    { title: 'Clearer pictures', text: 'In the Special styles, only words a picture can show now get one. Lost, find, leave, hold, baby, say and you have none. Kiss, cry, run, walk, wind and storm have their own, and diamonds, waves and snow are drawn better.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 28, date: '30 December 2026', items: [
    { title: 'Six new Special styles', text: 'Singles pulls a small record out of its sleeve. Sing-along bounces a ball from word to word. Map pins drops a pin at each picture. Stories lights a ring round it. Envelopes opens a letter with the picture in it. Lanterns lights a paper lantern. Medley uses all six too.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 27, date: '29 December 2026, late', items: [
    { title: 'Static is gone', text: 'A screen that was using it now opens in Ink. Song rules and presets that used it are ignored, and a style of your own made from it keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 26, date: '29 December 2026, late', items: [
    { title: 'Source types pictures too', text: 'The code editor now types a small picture in front of a word that has one, and selects the two together. The rest of the editor is as it was.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 25, date: '29 December 2026, late', items: [
    { title: 'Five Special styles, reworked', text: 'Cursors, Autofocus, Suggested, Gallery and Shop signs now have smaller letters and small pictures among the words, like Rebus and Sleeve. Cursors carries each picture to its place. Gallery hangs it on the wall in a frame. Shop signs lights one sign a line.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 24, date: '29 December 2026, late', items: [
    { title: 'Star map is gone', text: 'A screen that was using it now opens in Ink. Song rules and presets that used it are ignored, and a style of your own made from it keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 23, date: '29 December 2026, night', items: [
    { title: 'Corner, Word search and Blueprint are gone', text: 'A screen that was using one now opens in Ink. Song rules and presets that used one are ignored, and a style of your own made from one keeps its colours and font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 22, date: '29 December 2026', items: [
    { title: 'Filipino songs, put right', text: 'Words in slow lines now light up when they’re sung, however long the line lasts. Google Translate gets every contraction written out, so ’king and ’kin come back as “my” and “me”. In the Special styles, words such as puso, buwan and ulan have their pictures, and phrases break where a singer would.' },
    { title: 'Translations follow the singing', text: 'In every language, each part of the translation lights up as that part of the line is sung. In the Special styles the bar behind it is gone.', go: 'settings', sec: 'trTitle' },
  ] },
  { v: 21, date: '27 December 2026', items: [
    { title: 'See when Spotify is back', text: 'Spotify stops answering for a while when Lyrical has asked it too much. Settings now counts down to when it’s back, and the lyrics screen says so too.', go: 'settings', sec: 'limitTitle' },
  ] },
  { v: 20, date: '26 December 2026', items: [
    { title: 'Words light up closer to the singing', text: 'More songs have real word times, taken from other versions of their lyrics. For the rest, Lyrical estimates from each word’s syllables and the song’s pace. Flash, Punch, Bounce and Underline now follow the words too.' },
    { title: 'The next song starts on time', text: 'Lyrical changes to the next song as this one ends. A first line sung straight away used to show late.' },
    { title: 'Tap along to fix the timing', text: 'Press the timing in the controls, then tap when you hear each line start. After four taps Lyrical shows how early or late the lyrics are, and can fix this song or every song. Earlier and Later now move by 0.1 s.', go: 'tap' },
  ] },
  { v: 19, date: '25 December 2026, night', items: [
    { title: 'Ten new Special styles', text: 'In Peek, small pictures look out from behind their words. Face up turns playing cards over among them. Reactions drops a word’s picture under the line and counts it. Island shows a phrase at a time in a pill. In Keycaps every word is a lit key, and Cells is a spreadsheet. Loupe moves a magnifying glass along the line, Doodles draws round the key words, Red string joins pinned photos and Tickets tear off their stubs.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 18, date: '25 December 2026, night', items: [
    { title: 'Descriptions behind an info button', text: 'What a setting does now sits behind the small i beside its heading. Rest the pointer on it to read the description, or click or tap it to keep the text open. Press it again to close it.', go: 'settings' },
  ] },
  { v: 17, date: '25 December 2026, late', items: [
    { title: 'Six new Special styles', text: 'Jackpot spins a reel to each word’s picture. Switches turns a control on as its word is sung. Marbles rolls one into every “o”. Wayfinding sets the line as airport signs. Rich text formats the words as they come. Metro makes each word a stop on a line.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 16, date: '25 December 2026, late', items: [
    { title: 'Sleeve mixes Afterglow and Rebus', text: 'Beside the cover, words still blur in two or three at a time and rise. Now some have a small picture, one word of the line is selected, and the letters drop out in no order.', go: 'style', sec: 'grp-style-special' },
    { title: 'Cold window is gone', text: 'A screen that was using it now opens in Ink. Song rules and presets that used it are ignored.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 15, date: '25 December 2026, late', items: [
    { title: 'Medley mixes all the Special styles', text: 'The lines of a song appear in one Special style after another, three or four lines in each. Every song has its own order. Mixed type is still there, unchanged.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 14, date: '25 December 2026, late', items: [
    { title: 'Favourites go with your Spotify account', text: 'Starred styles and fonts are now saved to the account you sign in with. You’ll find them on every device, and anyone else who signs in has their own. The ones you had on each device have been put together.', go: 'settings', sec: 'acTitle' },
  ] },
  { v: 13, date: '25 December 2026, night', items: [
    { title: 'Eight new Special styles', text: 'Lock screen drops each line in as a notification. Voice note plays it as a message. Suggested types it into a search box. Cursors picks out each word with the artist’s arrow. Capsules sets pictures between the words. Autofocus sharpens a phrase at a time. Gallery hangs the cover on a wall beside them. Shop signs lights every word as its own sign.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 12, date: '25 December 2026', items: [
    { title: 'Sleeve moves like Afterglow', text: 'Beside the cover, the words blur in two or three at a time. Each finished phrase rises, shrinks and fades as the next one starts.', go: 'style', sec: 'grp-style-special' },
    { title: 'Eight Special styles are gone', text: 'Slab, Carousel, Concertina, Extrude, Slice, Stripes, Gravity and Confetti have been taken out. A screen that was using one now opens in Ink. Song rules and presets that used one are ignored, and a style of your own made from one keeps its colours and font.' },
  ] },
  { v: 10, date: '24 December 2026, afternoon', items: [
    { title: 'Sleeve, a Special style', text: 'Like Cover, it puts the song’s cover beside the lyrics. The lyrics in this one move.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 9, date: '24 December 2026, afternoon', items: [
    { title: 'The time, in every style', text: 'Every style now shows the time, drawn the way that style draws its lyrics: split-flap digits on Flipboard, a date stamp on Stamp, the status bar in Source, the line on the receipt.', go: 'style', sec: '' },
  ] },
  { v: 8, date: '24 December 2026, afternoon', items: [
    { title: 'Two more Special styles', text: 'Source types the lyrics in a code editor. Mixed type gives every word its own font.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 7, date: '24 December 2026', items: [
    { title: 'Special styles', text: 'Style has a new group, Special, with three moving styles. Afterglow blurs the words in two or three at a time, Late texts turns the song into a text conversation with map cards, and Rebus sets a picture beside the words that have one.', go: 'style', sec: 'grp-style-special' },
  ] },
  { v: 6, date: '20 December 2026, night', items: [
    { title: 'Sync settings', text: 'Settings > Sync settings keeps styles, favourites, timings, rules, presets and your own styles the same on your phone, tablet and laptop. Turn it on on each of them. Each one needs your Lyrical key (the #statskey link). Text size and dim are set on each device.', go: 'settings', sec: 'syTitle' },
    { title: 'Sign in with your phone', text: 'On a new laptop or a TV’s web browser, Sign in with my phone on the first page shows a QR code. Scan it with your phone, check both show the same code, and that screen signs in with your styles and settings.' },
    { title: 'TV remote', text: 'While casting, the TV remote’s play, pause and skip buttons (and OK, left and right) control Spotify. Not every TV passes them on, but the phone’s controls always work.' },
  ] },
  { v: 5, date: '20 December 2026, evening', items: [
    { title: 'Make your own style', text: 'Style > Your styles > Make your own: start from any style, pick a background, a lyrics colour and a font. Lyrical keeps every line easy to read, and says when it had to adjust a colour.', go: 'mine' },
    { title: 'Lyric clips', text: 'Up next > Share lines > Make a clip records a 5 to 15 second video for Stories, with the lines writing themselves in, in your style. It has no sound, so add the song in the app you post it to.', go: 'share' },
    { title: 'Lyrical Wrapped', text: 'Settings > Lyrical Wrapped shows your time with lyrics up and your top songs, artists and styles, for this month, last month or this year. It counts on this device only, starting on 20 December.', go: 'wrapped' },
    { title: 'Floating window', text: 'On a computer in Chrome or Edge: Settings > Floating window, or press P, for a small window with the current line that stays on top while you work.', go: 'settings', sec: 'pipTitle', need: 'pip' },
  ] },
  { v: 4, date: '20 December 2026, later', items: [
    { title: 'Words on their beat', text: 'Where LRCLIB has a time for every word, Karaoke, Focus, Caption, Swell and Haze now light each word as it is sung. Before, they estimated it. Settings > Diagnostics counts how many of your songs have it.' },
    { title: 'Fix lyrics', text: 'Up next > Fix lyrics: change a wrong word, move a line earlier or later, or set it to the moment playing. Lyrical keeps the fix for that song on this device and the TV.', go: 'fix' },
    { title: 'Time lyrics yourself', text: 'If a song has words but no times, press Fix lyrics > Time the lines, play the song and tap Next line as each line starts. If it has no lyrics at all, press Add lyrics, paste them in, then time them.', go: 'fix' },
    { title: 'Send your fix to LRCLIB', text: 'A saved fix can be sent to LRCLIB, so every app that uses it gets your version. It becomes public, so Lyrical asks first.' },
  ] },
  { v: 3, date: '20 December 2026', items: [
    { title: 'Save to Liked Songs', text: 'Settings > Saving: the Save button can add the song to Liked Songs, to your Lyrics favourites playlist, or to both. Reconnect Spotify once on each device, the TV included, to allow it.', go: 'settings', sec: 'lbSaveTitle' },
    { title: 'History', text: 'Search > History lists the last 50 songs you played on Spotify, with a line from each one this device has shown. Open the lyrics or play it again.', go: 'history' },
    { title: 'Saved lines', text: 'In Up next > Share lines, Save lines keeps the lines you picked. Search > Saved lines plays the song from that line, or makes a card from it while it plays.', go: 'lines' },
    { title: 'Copy the words', text: 'Share lines > Copy text copies the lines with the song and the artist, ready to paste in a message.' },
    { title: 'Back up your settings', text: 'Settings > Backup saves your styles, favourites, timings, presets and saved lines to a file to load on another device. Your Spotify sign-in is never in it.', go: 'settings', sec: 'lbBackupTitle' },
    { title: 'Swipe and keys', text: 'Settings > Gestures and keys: swipe the lyrics left or right to skip (off until you turn it on). With a keyboard, Space plays or pauses, the arrows skip, and ? lists every key.', go: 'settings', sec: 'lbKeysTitle' },
  ] },
  { v: 2, date: '19 December 2026, later', items: [
    { title: 'Settings', text: 'The gear in the controls opens Settings: sleep timer, translation, timing for all songs, the screen options below, and Diagnostics if something isn’t working.', go: 'settings' },
    { title: 'More playback controls', text: 'A song position bar, shuffle and repeat, and the speaker button to move the music to another device or change its volume.' },
    { title: 'Sleep timer', text: 'Settings > Sleep timer stops the music after 15, 30 or 60 minutes or at the end of the song. The lyrics fade over the last minute.' },
    { title: 'Take a song out of favourites', text: 'Tap Saved again to take the song out of Lyrics favourites. Undo is in the message that appears.' },
    { title: 'Cleaner lyrics', text: 'Section names such as [Chorus] are no longer shown, and backing vocals in brackets are drawn smaller (Settings > Backing vocals).' },
    { title: 'Lyrics for any song', text: 'Search > All of Spotify finds any song: read its lyrics without playing it, play it, or add it to the end of the queue.', go: 'any' },
    { title: 'Read ahead', text: 'Drag the lyrics up or down to read ahead or back. Tap the pill, or wait 5 seconds, to return to the song.' },
    { title: 'Translate into 21 languages', text: 'Settings > Translation > Translate into now has Spanish, French, Japanese, Korean and more, as well as English.' },
    { title: 'Share a song to Lyrical', text: 'Share a Spotify song to Lyrical to open its lyrics, or long-press the home-screen icon for shortcuts. Reinstall Lyrical from /lyrical/ once to get both.' },
    { title: 'A look for a song or artist', text: 'Style panel > Keep this look for: this song, or every song by this artist, always opens in the style and font you chose.', go: 'keep' },
    { title: 'Shuffle and presets', text: 'Settings > Automatic looks gives each song another of your starred styles. Settings > Presets saves a whole look under a name, for set hours if you like.', go: 'settings', sec: 'lkAutoTitle' },
    { title: 'Clock, dim and burn-in guard', text: 'After 2 minutes paused a dim clock with the last cover appears; tap for the lyrics. Settings > Screen also dims the lyrics for night and moves them a few pixels now and then for OLED screens.', go: 'settings', sec: 'lkScreenTitle' },
    { title: 'Line and letter spacing', text: 'Settings > Spacing loosens or tightens the lines and letters in every style.', go: 'settings', sec: 'lkSpaceTitle' },
    { title: 'Battery saver', text: 'When the battery is under 20% and not charging, the lyrics stop moving until the tablet charges. The style stays the same.' },
  ] },
  { v: 1, date: '19 December 2026', items: [
    { title: 'Pick the right lyrics', text: 'If a song has the wrong words, or none at all, Up next > Other versions lists every match LRCLIB has for it. Lyrical remembers your pick for that song, on the TV too.', go: 'versions' },
    { title: 'A countdown in long breaks', text: 'In an intro or a long instrumental, a strip under the lyrics counts down to the next line and shows it.' },
    { title: 'Your most used styles', text: 'The Style panel now starts with the styles and fonts you use most. They are counted on this device only. After two weeks it also lists the ones you have not tried.', go: 'style' },
    { title: 'The screen can sleep', text: 'After 10 minutes with nothing playing and no taps, Lyrical lets the screen turn off. Play a song or tap the screen to keep it on.' },
    { title: 'Covers shown in full', text: 'Songs without lyrics show the cover whole and sharp, on a colour from the cover. The Spotify icon in the controls opens the song in Spotify.' },
    { title: 'Fixed', text: 'Lyrics with a time on every word no longer show codes such as <00:12.34> between the words.' },
  ] },
];
const NEWS_V = NEWS[0].v;
const newsOpen = () => !$('newsSheet').hidden;
let newsSeen = Number(store.get(NEWS_KEY)) || 0;
// A first visit (not signed in yet) has nothing "new" to read about.
if (!newsSeen && !store.json(KEY.tokens)) { newsSeen = NEWS_V; store.set(NEWS_KEY, String(NEWS_V)); }
function buildNews() {
  const body = $('newsBody');
  body.replaceChildren();
  for (const rel of NEWS) {
    const h = document.createElement('h3');
    h.textContent = rel.date;
    const list = document.createElement('ul');
    list.className = 'news-list';
    for (const it of rel.items) {
      const li = document.createElement('li');
      const t = document.createElement('strong'); t.textContent = it.title;
      const p = document.createElement('p'); p.textContent = it.text;
      li.append(t, p);
      if (it.go && !(it.need === 'pip' && !('documentPictureInPicture' in window))) {   // the floating window only where it works
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'small'; b.dataset.go = it.go; b.textContent = 'Try it';
        if (it.sec) b.dataset.sec = it.sec;
        b.setAttribute('aria-label', 'Try it: ' + it.title);
        li.append(b);
      }
      list.append(li);
    }
    body.append(h, list);
  }
}
function openNews() {
  if (newsOpen() || TV) return;
  closeChooser(); closeSong(); closeFind(); closeMorePanels();   // closeMorePanels: Settings too (batch 2)
  hideHud();
  newsSeen = NEWS_V; store.set(NEWS_KEY, String(NEWS_V));
  $('newsSheet').hidden = false;
  root.classList.add('show-cursor', 'panel-open');
  syncShape(); invalidate(); render();
  $('btnNewsDone').focus({ preventScroll: true });
}
function closeNews() {
  if (!newsOpen()) return;
  const hadFocus = $('newsSheet').contains(document.activeElement);
  $('newsSheet').hidden = true;
  root.classList.remove('show-cursor', 'panel-open');
  syncShape(); invalidate(); render();
  if (hadFocus) document.activeElement.blur();
}
morePanels.push({ isOpen: newsOpen, close: closeNews });
// Opens by itself once per update: only after Lyrical has been up a few seconds with nothing playing, no panel or
// dialog open and the controls hidden, so it never lands on a sung line.
let calmSince = 0;
const startedAt = Date.now();
setInterval(() => {
  if (TV || newsSeen >= NEWS_V || document.hidden || !started || !$('setup').hidden) return;
  const busy = player.playing || chooserOpen() || songOpen() || findOpen() || newsOpen() || !$('hud').hidden ||
    document.querySelector('dialog[open]') || Date.now() - startedAt < 4000;
  if (busy) { calmSince = 0; return; }
  if (!calmSince) { calmSince = Date.now(); return; }
  if (Date.now() - calmSince >= 3000) openNews();
}, 1000);

/* ---------- Markup and styles (kept here so the features are one file) ---------- */
const FND_CSS = `
  /* L1: the Lyrics heading's two buttons, and the versions dialog */
  .q-acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .q-head .q-acts button[hidden] { display: none; }
  #pickDialog {
    width: min(640px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0;
    overflow: hidden; cursor: default;
  }
  .pick { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); }
  .pick header {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex: none;
    padding: 10px 12px 10px 20px; border-bottom: 1px solid var(--site-line);
  }
  .pick h2 { margin: 0; font-size: 22px; font-weight: 500; letter-spacing: -0.022em; line-height: 1.15; }
  .pick .summary { margin: 2px 0 0; font-size: 14px; color: var(--site-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pick .sheet-title { min-width: 0; }
  .pick header button { min-height: 48px; padding: 10px 24px; flex: none; }
  .pick form { flex: none; padding: 14px 20px 4px; }
  .pick label { display: block; font-size: 14px; font-weight: 600; color: var(--site-ink-2); margin-bottom: 6px; }
  .pick .row { display: flex; gap: 8px; }
  .pick input {
    flex: 1 1 auto; min-width: 0; min-height: 48px; padding: 0 14px; font: inherit; font-size: 16px; color: var(--site-ink);
    background: var(--site-panel); border: 0; border-radius: var(--site-radius-pill); box-shadow: inset 0 0 0 1px var(--site-line-strong);
  }
  .pick input:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 1px; }
  .pick form button { min-height: 48px; padding: 0 20px; flex: none; }
  .pick-body { flex: 1 1 auto; min-height: 120px; overflow-y: auto; overscroll-behavior: contain; padding: 6px 20px 10px; }
  .pick-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .pick-row {
    display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; min-height: 56px; text-align: left;
    padding: 10px 14px; border-radius: var(--site-radius-panel); background: var(--site-panel); color: var(--site-ink);
    font-size: 15px; line-height: 1.35; font-weight: 400;
  }
  .pick-row:hover { background: var(--site-panel-2); }
  .pick-row strong { font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
  .pick-row span { color: var(--site-ink-2); overflow-wrap: anywhere; }
  .pick-row .meta { color: var(--site-muted); font-size: 14px; }
  .pick-row .first { font-style: italic; }
  .pick-row .now {
    margin-top: 4px; padding: 2px 10px; border-radius: var(--site-radius-chip); font-size: 13px; font-weight: 600;
    background: var(--site-lead); color: var(--site-on-lead);
  }
  .pick-row[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--site-lead); }
  .pick-row:focus-visible, .pick-foot button:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  .pick-foot { flex: none; display: flex; gap: 8px; flex-wrap: wrap; padding: 12px 20px 16px; border-top: 1px solid var(--site-line); }
  .pick-foot button {
    min-height: 48px; padding: 0 18px; background: var(--site-panel); color: var(--site-ink); font-weight: 500;
  }
  .pick-foot button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .pick-foot button:disabled { opacity: 0.5; cursor: default; }
  @media (max-width: 520px) {
    #pickDialog { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); height: calc(100dvh - 16px); border-radius: 28px; }
    .pick { max-height: calc(100dvh - 16px); height: 100%; }
  }

  /* F1: What's new, a side panel like Up next */
  #newsSheet { position: fixed; z-index: 8; top: 0; right: 0; bottom: 0; width: var(--panel-w); }
  #newsSheet header button { min-height: 48px; padding: 10px 24px; }   /* 48 px like the other panels' Done */
  @media (orientation: portrait) {
    #newsSheet { top: auto; left: 0; width: auto; height: var(--panel-h); }
  }
  #newsSheet[hidden] { display: none; }
  html.tv #newsSheet, html.tv #pickDialog, html.tv #findSheet { display: none !important; }
  .news-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .news-list li { padding: 12px 14px; border-radius: var(--site-radius-panel); background: var(--site-panel); }
  .news-list strong { display: block; font-size: 16px; font-weight: 600; color: var(--site-ink); }
  .news-list p { margin: 4px 0 0; font-size: 15px; line-height: 1.45; color: var(--site-ink-2); }
  .news-list button.small {
    margin-top: 10px; min-height: 44px; padding: 0 16px; font-size: 14px; background: var(--site-panel); color: var(--site-ink);
  }
  .news-open { margin-top: 22px; }
  .news-open button {
    min-height: 48px; padding: 0 18px; background: var(--site-panel); color: var(--site-ink); font-weight: 500;
  }

  /* F2: Most used and Not tried yet, at the top of Styles and Fonts */
  #styleSheet .used-block .grp { color: var(--site-lead-ink); }
  .tile-name:has(.used-t) { flex-wrap: wrap; align-content: center; row-gap: 0; }   /* the time in one piece: under the name where a narrow card has no room beside it */
  .tile-name .used-t { font-weight: 400; color: var(--site-muted); white-space: nowrap; }
  .tile[aria-pressed="true"] .used-t { color: inherit; }   /* the pale grey can't be read on the teal of the style in use */
  .untried { display: flex; flex-wrap: wrap; gap: 8px; }
  .untried button {
    min-height: 44px; padding: 0 14px; border-radius: var(--site-radius-pill); background: var(--site-panel); color: var(--site-ink);
    font-size: 14px; font-weight: 500;
  }
  .untried button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }

  /* L2: the break countdown, a strip under the lyrics (above the translation strip and the dock) */
  #brkBar {
    --brk-size: calc(clamp(15px, min(3vh, 4.8vw), 30px) * var(--scale, 1));
    position: fixed; z-index: 1; left: 0; right: var(--panel-right, 0px);
    bottom: calc(var(--panel-bottom, 0px) + var(--hud-h, 0px) + var(--tr-h, 0px));
    display: flex; flex-direction: column; justify-content: center; gap: 0.35em; overflow: hidden;
    padding: clamp(8px, 1.6vh, 16px) max(4vw, 20px, env(safe-area-inset-right)) clamp(10px, 1.8vh, 18px) max(4vw, 20px, env(safe-area-inset-left));
    background: var(--bg); color: var(--brk-fg, var(--fg)); font-size: var(--brk-size); line-height: 1.3; text-align: center;
    font-family: "Bricolage Grotesque", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-optical-sizing: auto;
    cursor: none;
  }
  #brkBar[hidden], html.in-setup #brkBar { display: none; }
  html.show-cursor #brkBar { cursor: default; }
  #brkBar .brk-when { font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
  #brkBar .brk-next:empty { display: none; }
  #brkBar .brk-next {
    font-weight: 400; opacity: 0.86; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
  }
  #brkBar .brk-track { height: 4px; border-radius: 2px; background: color-mix(in srgb, currentColor 22%, transparent); overflow: hidden; margin: 0.2em auto 0; width: min(420px, 60%); }
  #brkBar .brk-fill { height: 100%; background: currentColor; transform-origin: left; transform: scaleX(var(--brk-done, 0)); }
  @media (prefers-reduced-motion: reduce) { #brkBar .brk-track { display: none; } }
`;
function fndSetup() {
  const style = document.createElement('style');
  style.id = 'fndStyles'; style.textContent = FND_CSS;
  document.head.append(style);

  // L1: "Other versions" beside "Share lines", and the dialog.
  const share = $('btnShareLines');
  const acts = document.createElement('div');
  acts.className = 'q-acts';
  const btn = document.createElement('button');
  btn.id = 'btnPickLyrics'; btn.type = 'button'; btn.className = 'small share-open';
  btn.setAttribute('aria-haspopup', 'dialog'); btn.textContent = 'Other versions'; btn.hidden = true;
  share.parentElement.append(acts);
  acts.append(btn, share);
  btn.addEventListener('click', (e) => { e.stopPropagation(); openPick(); });
  const dlg = document.createElement('dialog');
  dlg.id = 'pickDialog'; dlg.setAttribute('aria-labelledby', 'pickTitle');
  // Fixed markup: no lyrics or saved data in it (results are added as text).
  dlg.innerHTML = '<div class="pick">' +
    '<header><div class="sheet-title"><h2 id="pickTitle">Lyrics versions</h2><p class="summary" id="pickSong"></p></div>' +
    '<button id="btnPickClose" type="button">Close</button></header>' +
    '<form id="pickForm"><label for="pickInput">Search LRCLIB</label><div class="row">' +
    '<input id="pickInput" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
    '<button type="submit">Search</button></div></form>' +
    '<div class="pick-body"><p id="pickNote" class="q-note" aria-live="polite"></p><ol id="pickList" class="pick-list"></ol></div>' +
    '<div class="pick-foot"><button id="btnPickAuto" type="button">Use the automatic match</button>' +
    '<button id="btnPickNone" type="button" aria-pressed="false">Show no lyrics</button></div></div>';
  document.body.append(dlg);
  dlg.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === dlg) { closePick(); return; }   // a tap on the backdrop
    const row = e.target.closest('.pick-row');
    if (row && pick.item) {
      const r = pick.results[Number(row.dataset.i)];
      if (r) choose(pick.item, r.id, keepRecord(r), 'Lyrics changed for this song.');
    }
  });
  dlg.addEventListener('close', () => { pick.run++; });
  $('btnPickClose').addEventListener('click', closePick);
  $('pickForm').addEventListener('submit', (e) => { e.preventDefault(); pickSearch(false); });
  $('btnPickNone').addEventListener('click', () => { if (pick.item) choose(pick.item, 0, null, 'No lyrics for this song.'); });
  $('btnPickAuto').addEventListener('click', useAutomatic);

  // F1: the panel, and a way to open it from Style > Size.
  const news = document.createElement('div');
  news.id = 'newsSheet'; news.hidden = true;
  news.innerHTML = '<div class="sheet" role="dialog" aria-modal="false" aria-labelledby="newsTitle">' +
    '<header><h2 id="newsTitle">What’s new</h2><button id="btnNewsDone" type="button">Done</button></header>' +
    '<div class="sheet-body" id="newsBody"></div></div>';
  $('findSheet').after(news);
  buildNews();
  news.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'btnNewsDone') { closeNews(); return; }
    if (b.dataset.go === 'versions') { closeNews(); openSong(); $('btnPickLyrics').focus({ preventScroll: true }); }
    else if (b.dataset.go === 'settings') {   // batch 2-5 entries: Settings, at a section if named
      closeNews(); window.openSettings?.();
      const h = b.dataset.sec && $(b.dataset.sec);
      if (h) h.scrollIntoView({ block: 'start' });
    } else if (['any', 'history', 'lines'].includes(b.dataset.go)) { closeNews(); openFind(); window.exSetMode?.(b.dataset.go); }
    else if (b.dataset.go === 'tap') { closeNews(); tapOpen(); }
    else if (b.dataset.go === 'fix') { closeNews(); openSong(); $('btnEditLyrics')?.focus({ preventScroll: false }); }
    else if (b.dataset.go === 'keep') {
      closeNews(); openChooser(); showChooserTab('styles');
      $('lkKeep')?.scrollIntoView({ block: 'start' });
    } else if (b.dataset.go === 'mine') {   // batch 7 (20 Dec)
      closeNews(); openChooser(); showChooserTab('styles');
      $('grp-style-mine')?.scrollIntoView({ block: 'start' });
      $('myNew')?.focus({ preventScroll: true });
    } else if (b.dataset.go === 'share') {   // Share lines shows once the song's lines are listed (share.js watches for them)
      closeNews(); openSong(); setTimeout(() => $('btnShareLines')?.focus({ preventScroll: false }), 0);
    }
    else if (b.dataset.go === 'wrapped') { closeNews(); window.wrOpen?.(); }
    else if (b.dataset.go === 'style') {
      closeNews(); openChooser(); showChooserTab('styles');
      const h = (b.dataset.sec && $(b.dataset.sec)) || $('grp-style-used') || $('grp-style-fav');
      if (h) h.scrollIntoView({ block: 'start' });
    }
  });
  const account = document.querySelector('#panel-size .account');
  if (account) {
    const box = document.createElement('div');
    box.className = 'news-open';
    box.innerHTML = '<h3>Updates</h3><button id="btnNewsOpen" type="button">What’s new in Lyrical</button>';
    account.before(box);
    $('btnNewsOpen').addEventListener('click', (e) => { e.stopPropagation(); openNews(); });
  }

  // L2: the strip.
  const bar = document.createElement('div');
  bar.id = 'brkBar'; bar.hidden = true;
  bar.setAttribute('aria-hidden', 'true');   // a count every second would drown the lyrics for a screen reader
  bar.innerHTML = '<span class="brk-when"></span><span class="brk-next"></span><span class="brk-track"><span class="brk-fill"></span></span>';
  bar.addEventListener('click', (e) => { e.stopPropagation(); stage.click(); });
  screenEl.after(bar);

  usedRefresh();
  render();
}
fndSetup();

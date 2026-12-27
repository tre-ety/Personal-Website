// Lyrical: batch 3 of the 19 Dec 2026 backlog (Miguel: "divide these by batch creation and do each batch one by one").
// Loaded after playback.js as a classic script: it uses lyrical.js's globals (player, spotify, toast, itemRow, ...).
// - L6 lyrics for any song: Search panel > "All of Spotify" searches Spotify's catalogue (10 results, Spotify's limit
//   per call). A result opens its lyrics without playing it, with Play and Add to queue; a line of synced lyrics plays
//   the song from that line.
// - P4 Add to queue: on those results and on every Search favourites result. Spotify's API adds to the end of its
//   queue and cannot take a song out again, so there is no Undo (said in the toast).
// - L7 Spotify's share menu: the installed app is a share target (manifest share_target). A shared song link opens
//   that song's lyrics as above. Albums, playlists and podcasts are refused with a toast. Signed out, the share waits
//   until Spotify is connected.
// - D1 home-screen shortcuts (manifest shortcuts): /lyrical/?go=find, ?go=any, ?go=clock (batch 4), ?go=settings.
//   In that order: Android shows only the first three (it keeps the fourth place for its own "Site settings"), and
//   Settings is the one with a button in the dock.
// - L8 read ahead: drag the lyrics up or down to read ahead or back (the window moves a line per step); they return
//   to the song 5 s after the finger lifts, or at once from the "Back to the song" button. Not on the TV.
// - L4 setting: Settings > Backing vocals, Smaller (default) or Same size. The drawing is in lyrical.js (markBacking).
// Lyric text is always inserted as text, never HTML.
'use strict';

const EX_RESULTS = 10;          // Spotify's search returns at most 10 per call (Dec 2026)
const EX_TYPE_MS = 350;         // pause in typing before a search is sent
const RA_BACK_MS = 5000;        // read ahead: back to the song this long after the finger lifts
const RA_START_PX = 24;         // a drag shorter than this is still a tap
const BV_KEY = 'lyricsScreen.backing';

const ex = { mode: 'favs', timer: 0, run: 0, results: [], track: null, lyrics: null, open: false };

/* ---------- Helpers ---------- */
const exTrackId = (text) => {
  const m = String(text || '').match(/(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/);
  return m ? m[1] : null;
};
const exIsOther = (text) => /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:album|playlist|artist|show|episode)\/|spotify:(?:album|playlist|artist|show|episode):/.test(String(text || ''));
const exArtists = (t) => (t?.artists || []).map((a) => a.name).join(', ');
function exButton(label, data, cls = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.textContent = label;
  Object.assign(b.dataset, data);
  return b;
}

/* ---------- P4: add to Spotify's queue ---------- */
async function queueTrack(uri, name) {
  if (needScopes() || !uri) return;
  try {
    await spotify('POST', '/me/player/queue?' + new URLSearchParams({ uri }));
    toast((name ? name + ' is' : 'Added') + ' in your Spotify queue. Spotify can’t take songs back out of it.', 5000);
    quickPolls = 2; schedulePoll(600);
  } catch (err) { controlError(err); }
}
window.queueTrack = queueTrack;
async function playTrack(track, positionMs = 0) {
  if (needScopes() || !track?.uri) return;
  cmdGuard = null;
  try {
    await spotify('PUT', '/me/player/play', { uris: [track.uri], position_ms: Math.max(0, Math.round(positionMs)) });
    toast('Playing ' + track.name + (positionMs ? ' from that line.' : '.'));
    exClose();
    closeFind();
  } catch (err) { controlError(err); }
  quickPolls = 4; schedulePoll(300);
}

/* ---------- L6: All of Spotify in the Search panel ---------- */
// Modes: 'favs' (Search favourites), 'any' (All of Spotify) and, from library.js (batch 5), 'history' and 'lines'.
// Each: the panel's title, the label over the box, and what the info button says.
const EX_MODES = {
  favs: ['Search favourites', 'Words you remember from a song', 'Looks through the lyrics of every song in your Lyrics favourites. Tap a line to play the song from there.'],
  any: ['Search Spotify', 'Song or artist', 'Finds any song on Spotify. Tap Lyrics to read a song’s lyrics without playing it, or play it, or add it to your queue.'],
  history: ['Recently played', 'Filter by song or artist', 'The last songs you played on Spotify, each with a line from its lyrics if this device has shown them. Spotify lists a song once it has played for 30 seconds.'],
  lines: ['Saved lines', 'Filter by words, song or artist', 'The lines you kept with Save lines, which is in Up next under Share lines. They stay on this device unless Sync settings is on.'],
};
function exSetMode(mode) {
  ex.mode = Object.prototype.hasOwnProperty.call(EX_MODES, mode) ? mode : 'favs';
  const any = ex.mode === 'any', favs = ex.mode === 'favs';
  document.querySelectorAll('[data-find-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.findMode === ex.mode)));
  [$('findTitle').textContent, $('findLabel').textContent, $('findTip').textContent] = EX_MODES[ex.mode];
  for (const id of ['findCount', 'findResults', 'findProgress']) $(id).hidden = !favs;
  document.querySelector('#findSheet .find-actions').hidden = !favs;
  $('exList').hidden = !any; $('exNote').hidden = !any;
  window.libMode?.(ex.mode);   // library.js shows its own list for history and saved lines
  if (any) exSearchSoon(0); else if (favs) findShow();
}
function exSearchSoon(ms = EX_TYPE_MS) {
  clearTimeout(ex.timer);
  ex.timer = setTimeout(exSearch, ms);
}
async function exSearch() {
  if (ex.mode !== 'any') return;
  const q = $('findInput').value.trim(), note = $('exNote'), list = $('exList');
  const run = ++ex.run;
  if (q.length < 2) {
    ex.results = []; list.replaceChildren();
    note.textContent = q ? 'Type at least two letters.' : '';
    return;
  }
  if (!hasControlScopes()) { note.textContent = 'Reconnect Spotify once to search here.'; return; }
  note.textContent = 'Searching Spotify…';
  try {
    const data = await spotify('GET', '/search?' + new URLSearchParams({ q, type: 'track', limit: String(EX_RESULTS) }));
    if (run !== ex.run) return;
    ex.results = (data?.tracks?.items || []).filter((t) => t && t.id && t.uri);
    list.replaceChildren(...ex.results.map(exRow));
    note.textContent = ex.results.length ? `${ex.results.length} song${ex.results.length > 1 ? 's' : ''}.` : 'Nothing on Spotify matches that.';
  } catch (err) {
    if (run !== ex.run) return;
    noteError('Spotify search', err);
    note.textContent = navigator.onLine === false ? 'Offline: Spotify search needs a connection.' : err.status === 429 ? limitSay(err) : 'Couldn’t search Spotify. Try again in a moment.';
  }
}
function exRow(t, i) {
  const li = document.createElement('li');
  li.className = 'ex-song';
  li.append(itemRow(t, 'div'));
  const acts = document.createElement('div');
  acts.className = 'ex-acts';
  acts.append(exButton('Lyrics', { ex: 'lyrics', i: String(i) }), exButton('Play', { ex: 'play', i: String(i) }, 'secondary'),
    exButton('Add to queue', { ex: 'queue', i: String(i) }, 'secondary'));
  for (const b of acts.children) b.setAttribute('aria-label', b.textContent + ': ' + t.name + ', ' + exArtists(t));
  li.append(acts);
  return li;
}

/* The lyrics of one song, in a dialog, without playing it. */
async function exShow(track) {
  ex.track = track; ex.lyrics = null;
  const dlg = $('exDialog');
  $('exTitle').textContent = track.name;
  $('exBy').textContent = exArtists(track);
  $('exLines').replaceChildren();
  $('exHint').textContent = $('exTip').textContent = '';
  $('exState').textContent = 'Finding the lyrics…'; $('exState').hidden = false;
  if (!dlg.open) dlg.showModal();
  ex.open = true;
  let L;
  try { L = await findLyrics(track, false); }
  catch (err) { noteError('LRCLIB', err); L = { kind: 'none', failed: true }; }
  if (ex.track !== track) return;
  ex.lyrics = L;
  const state = $('exState'), box = $('exLines');
  if (L.kind === 'instrumental') { state.textContent = 'This song is instrumental.'; return; }
  if (L.kind !== 'synced' && L.kind !== 'plain') {
    state.textContent = L.failed ? 'Couldn’t reach the lyrics service. Try again in a moment.' : 'No lyrics found for this song.';
    return;
  }
  state.hidden = true;
  const synced = L.kind === 'synced';
  const items = [];
  for (const ln of L.lines) {
    if (!ln.text) continue;
    const li = document.createElement('li');
    if (synced) {
      const b = exButton(ln.text, { exAt: String(ln.t) }, 'jump');
      b.setAttribute('aria-label', 'Play from: ' + ln.text);
      li.append(b);
    } else li.textContent = ln.text;
    items.push(li);
  }
  box.replaceChildren(...items);
  box.classList.toggle('timed', synced);
  $('exTip').textContent = synced ? 'Tap a line to play the song from there.' : '';
  $('exHint').textContent = synced ? '' : 'These lyrics have no timings.';
}
function exClose() {
  const dlg = $('exDialog');
  ex.open = false; ex.track = null;
  if (dlg.open) dlg.close();
}

/* ---------- L7 + D1: arriving from Spotify's share menu or a home-screen shortcut ---------- */
const EX_PARAMS = ['share_text', 'share_url', 'share_title', 'go'];
let exPending = null;   // { go } or { share } to act on once Lyrical is running
// Kept in the tab as well until it is acted on (25 Dec): connecting Spotify leaves the page, and a song shared to a
// signed-out Lyrical used to be forgotten on the way back. A song shared with no signal waits the same way. Dropped
// after 15 minutes.
const EX_KEPT = 'lyricsScreen.arrival', EX_KEPT_MS = 15 * 60000;
const EX_RETRY_MS = 5000;   // a song shared with no signal: how often Spotify is asked again
let exRetryAt = 0;
function exKeep(p) {
  try { if (p) sessionStorage.setItem(EX_KEPT, JSON.stringify({ at: Date.now(), ...p })); else sessionStorage.removeItem(EX_KEPT); }
  catch { /* storage unavailable: only an arrival while signed out is lost */ }
}
function exKept() {
  try {
    const p = JSON.parse(sessionStorage.getItem(EX_KEPT));
    if (p && Date.now() - p.at < EX_KEPT_MS && (typeof p.share === 'string' || typeof p.go === 'string')) return p;
  } catch { /* nothing usable */ }
  return null;
}
(function readArrival() {
  if (TV) return;
  const q = new URLSearchParams(location.search);
  if (!EX_PARAMS.some((k) => q.has(k))) { exPending = exKept(); return; }
  const shared = [q.get('share_url'), q.get('share_text'), q.get('share_title')].filter(Boolean).join(' ');
  if (shared) exPending = { share: shared };
  else if (q.get('go')) exPending = { go: q.get('go') };
  exKeep(exPending);
  for (const k of EX_PARAMS) q.delete(k);
  const rest = q.toString();
  history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
})();
async function exArrive() {
  if (!exPending || !started || TV || !$('setup').hidden || Date.now() < exRetryAt) return;
  const p = exPending; exPending = null; exKeep(null);
  if (p.go === 'find') { openFind(); exSetMode('favs'); return; }
  if (p.go === 'any') { openFind(); exSetMode('any'); return; }
  if (p.go === 'settings') { window.openSettings?.(); return; }
  // S4 clock (looks.js, which loads after this file: if it isn't there yet it opens the clock when it starts)
  if (p.go === 'clock') { if (window.lkOpenClock) window.lkOpenClock(); else window.lkClockAsked = true; return; }
  if (!p.share) return;
  const id = exTrackId(p.share);
  if (!id) {
    toast(exIsOther(p.share) ? 'Lyrical opens songs. Share a song from Spotify, not an album, playlist or podcast.' : 'That share had no Spotify song in it.', 6000);
    return;
  }
  if (player.trackId === id) { toast('That song is playing now.'); return; }
  try {
    const track = await spotify('GET', '/tracks/' + id);
    if (track?.uri) exShow(track);
  } catch (err) {
    // No answer at all: no signal. The song waits, and opens once Spotify can be reached (unless another came meanwhile).
    const at = p.at || Date.now();
    if (err.status || err.code || Date.now() - at > EX_KEPT_MS) { controlError(err); return; }
    if (exPending) return;
    if (!p.waiting) toast('No connection. The song opens when Spotify can be reached.', 6000);
    exPending = { ...p, at, waiting: true }; exKeep(exPending);
    exRetryAt = Date.now() + EX_RETRY_MS;
  }
}
window.addEventListener('online', () => { exRetryAt = 0; });

/* ---------- L8: read ahead ---------- */
const ra = { id: null, x0: 0, y0: 0, from: 0, step: 64, active: false, timer: 0, endedAt: -Infinity };   // endedAt: when the last drag ended (none yet)
function raLines() { const L = player.lyrics; return (L.kind === 'synced' || L.kind === 'plain') ? L.lines : null; }
function raEnd() {
  clearTimeout(ra.timer);
  if (readAt === null) return;
  readAt = null;
  $('raBack').hidden = true;
  invalidate(); render();
}
function raLabel(lines) {
  const real = currentRealIdx();
  const d = readAt - real;
  const where = d > 0 ? `${d} line${d > 1 ? 's' : ''} ahead` : d < 0 ? `${-d} line${d < -1 ? 's' : ''} back` : 'At the song';
  $('raText').textContent = where + ' · Back to the song';
  $('raBack').setAttribute('aria-label', `Reading ${where.toLowerCase()} (line ${readAt + 1} of ${lines.length}). Back to the song`);
}
function currentRealIdx() {
  const saved = readAt; readAt = null;
  const v = currentView();
  readAt = saved;
  return Math.max(0, v.idx);
}
stage.addEventListener('pointerdown', (e) => {
  if (TV || !e.isPrimary || e.button > 0 || !raLines()) return;
  if (chooserOpen() || songOpen() || findOpen() || morePanelOpen()) return;
  ra.id = e.pointerId; ra.x0 = e.clientX; ra.y0 = e.clientY; ra.active = false;
});
stage.addEventListener('pointermove', (e) => {
  if (e.pointerId !== ra.id) return;
  const lines = raLines();
  if (!lines) return;
  const dy = e.clientY - ra.y0;
  if (!ra.active) {
    if (Math.abs(dy) < RA_START_PX || Math.abs(dy) < Math.abs(e.clientX - ra.x0)) return;
    ra.active = true;
    clearTimeout(ra.timer);
    ra.from = readAt ?? currentRealIdx();
    const h = stage.querySelector('.line.current')?.getBoundingClientRect().height || 64;
    ra.step = Math.max(40, Math.min(110, h * 0.7));
    ra.y0 = e.clientY;
    try { stage.setPointerCapture(e.pointerId); } catch { /* not supported */ }
  }
  const to = Math.max(0, Math.min(lines.length - 1, ra.from + Math.round(-(e.clientY - ra.y0) / ra.step)));
  if (to !== readAt) {
    readAt = to;
    $('raBack').hidden = false;
    raLabel(lines);
    invalidate(); render();
  }
});
function raLift(e) {
  if (e.pointerId !== ra.id) return;
  ra.id = null;
  if (!ra.active) return;
  ra.active = false; ra.endedAt = performance.now();
  clearTimeout(ra.timer);
  ra.timer = setTimeout(raEnd, RA_BACK_MS);
}
stage.addEventListener('pointerup', raLift);
stage.addEventListener('pointercancel', raLift);
// The click that ends a drag is not a tap: it must not jump the song or show the controls.
stage.addEventListener('click', (e) => {
  if (performance.now() - ra.endedAt < 450) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
// A new song ends reading ahead at once.
let raTrack = null;
renderHooks.push(() => {
  if (raTrack !== player.trackId) { raTrack = player.trackId; if (readAt !== null) { readAt = null; $('raBack').hidden = true; } }
  if (exPending) exArrive();
});

/* ---------- Markup and styles (kept here so the batch is one file) ---------- */
const EX_CSS = `
  #stage { touch-action: pinch-zoom; }   /* L8: a drag on the lyrics reads ahead instead of panning the page */
  .find-mode { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
  .find-mode button, .bv-pick button {
    min-height: 48px; border-radius: var(--site-radius-pill); background: var(--site-panel); color: var(--site-ink); font-weight: 600;
  }
  .find-mode button[aria-pressed="true"], .bv-pick button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .find-mode button:focus-visible, .bv-pick button:focus-visible, .ex-acts button:focus-visible, .find-queue:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  #exList { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
  #exList[hidden], #exNote[hidden] { display: none; }
  .ex-song { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding-bottom: 14px; border-bottom: 1px solid var(--site-line); }
  .ex-acts { display: flex; flex-wrap: wrap; gap: 8px; }
  .ex-acts button, .find-queue {
    min-height: 48px; padding: 0 16px; border-radius: var(--site-radius-pill); font-weight: 600; font-size: 15px;
    background: var(--site-ink); color: var(--site-bg);
  }
  .ex-acts button.secondary, .find-queue { background: var(--site-panel); color: var(--site-ink); }
  .find-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .find-head .q-row { flex: 1 1 auto; min-width: 0; }
  .find-queue { flex: none; padding: 0 12px; font-size: 14px; }
  #exDialog {
    width: min(620px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0;
    overflow: hidden; cursor: default;
  }
  #exDialog .dlg { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); }
  #exDialog header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 14px 12px 12px 20px; border-bottom: 1px solid var(--site-line); }
  #exDialog h2 { margin: 0; font-size: 20px; line-height: 1.25; overflow-wrap: anywhere; }
  #exBy { margin: 2px 0 0; color: var(--site-muted); font-size: 15px; }
  #exDialog header button { flex: none; min-height: 48px; padding: 0 18px; border-radius: var(--site-radius-pill); background: var(--site-ink); color: var(--site-bg); font-weight: 600; }
  .ex-body { overflow: auto; padding: 12px 20px; flex: 1 1 auto; }
  #exState { margin: 12px 0; color: var(--site-ink-2); }
  #exLines { list-style: none; margin: 0; padding: 0; font-size: 17px; line-height: 1.45; }
  #exLines li { padding: 3px 0; overflow-wrap: anywhere; }
  #exLines.timed li { padding: 0; }
  #exLines .jump { display: block; width: 100%; min-height: 44px; text-align: left; padding: 8px 10px; border-radius: var(--site-radius-pill); background: transparent; color: var(--site-ink); font: inherit; }
  #exLines .jump:active { background: var(--site-panel); }
  #exLines .jump:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: -2px; }
  #exDialog footer { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 20px 16px; border-top: 1px solid var(--site-line); }
  #exHint { flex: 1 1 12em; margin: 0; color: var(--site-muted); font-size: 14px; }
  #raBack {
    position: fixed; z-index: 7; top: max(16px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
    display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: var(--site-radius-pill);
    background: var(--site-panel); color: var(--site-ink); font-weight: 600; font-size: 15px;
    box-shadow: 0 0 0 1px var(--site-line-2), 0 8px 24px color-mix(in srgb, var(--site-ink) 25%, transparent);
  }
  #raBack[hidden] { display: none; }
  #raBack:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  html.tv #raBack, html.tv #exDialog { display: none !important; }
  .bv-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
`;
function exSetup() {
  const style = document.createElement('style');
  style.id = 'exStyles'; style.textContent = EX_CSS;
  document.head.append(style);

  // L6: Favourites / All of Spotify, above the search box.
  const bar = document.querySelector('#findSheet .find-bar');
  const label = bar.querySelector('label');
  label.id = 'findLabel';
  $('findTip').textContent = EX_MODES.favs[2];
  const seg = document.createElement('div');
  seg.className = 'find-mode'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Search in');
  seg.append(exButton('Favourites', { findMode: 'favs' }), exButton('All of Spotify', { findMode: 'any' }));
  seg.firstChild.setAttribute('aria-pressed', 'true'); seg.lastChild.setAttribute('aria-pressed', 'false');
  bar.prepend(seg);
  const note = document.createElement('p');
  note.id = 'exNote'; note.className = 'find-count'; note.hidden = true; note.setAttribute('aria-live', 'polite');
  const list = document.createElement('ol');
  list.id = 'exList'; list.hidden = true;
  $('findResults').before(note, list);
  seg.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-find-mode]');
    if (b) { exSetMode(b.dataset.findMode); $('findInput').focus({ preventScroll: true }); }
  });
  list.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-ex]');
    if (!b) return;
    const t = ex.results[Number(b.dataset.i)];
    if (!t) return;
    if (b.dataset.ex === 'lyrics') exShow(t);
    else if (b.dataset.ex === 'play') playTrack(t);
    else if (b.dataset.ex === 'queue') queueTrack(t.uri, t.name);
  });
  $('findInput').addEventListener('input', () => { if (ex.mode === 'any') exSearchSoon(); });
  $('findInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && ex.mode === 'any') exSearchSoon(0); });

  // The lyrics dialog.
  const dlg = document.createElement('dialog');
  dlg.id = 'exDialog'; dlg.setAttribute('aria-labelledby', 'exTitle');
  dlg.innerHTML = '<div class="dlg"><header><div>' + infoMark('h2', '', 'exTip', '', 'exTitle', 'About these lyrics') + '<p id="exBy"></p></div>' +
    '<button id="btnExClose" type="button" autofocus>Close</button></header>' +
    '<div class="ex-body"><p id="exState" aria-live="polite"></p><ol id="exLines"></ol></div>' +
    '<footer><p id="exHint"></p><div class="ex-acts"><button id="btnExPlay" type="button">Play</button>' +
    '<button id="btnExQueue" class="secondary" type="button">Add to queue</button></div></footer></div>';
  infoSet(dlg);
  document.body.append(dlg);
  dlg.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === dlg) { exClose(); return; }   // a tap on the backdrop
    const b = e.target.closest('button');
    if (!b || !ex.track) return;
    if (b.id === 'btnExClose') exClose();
    else if (b.id === 'btnExPlay') playTrack(ex.track);
    else if (b.id === 'btnExQueue') queueTrack(ex.track.uri, ex.track.name);
    else if (b.dataset.exAt) {
      const off = clampOffset(baseOffsetMs + trackOffset(ex.track.id));
      playTrack(ex.track, Number(b.dataset.exAt) - off - FIND_LEAD_MS);
    }
  });
  dlg.addEventListener('close', () => { ex.open = false; ex.track = null; });

  // L8: back to the song.
  const back = document.createElement('button');
  back.id = 'raBack'; back.type = 'button'; back.hidden = true;
  back.innerHTML = '<span id="raText"></span>';
  back.addEventListener('click', (e) => { e.stopPropagation(); raEnd(); });
  document.body.append(back);

  // L4: Settings > Backing vocals, after Translation.
  const body = $('setBody');
  if (body) {
    const sec = document.createElement('section');
    sec.className = 'set-sec'; sec.setAttribute('aria-labelledby', 'bvTitle');
    sec.innerHTML = infoMark('h3', 'Backing vocals', 'bvTip', 'Backing vocals are the words in round brackets, such as “(ooh)”. Smaller draws them smaller than the lead line. Section names such as “[Chorus]” are never shown.', 'bvTitle') +
      '<div class="bv-pick" role="group" aria-labelledby="bvTitle">' +
      '<button type="button" data-bv="small">Smaller</button><button type="button" data-bv="same">Same size</button></div>';
    infoSet(sec);
    const after = body.querySelector('.tr-pick');
    if (after) after.after(sec); else body.prepend(sec);
    const mark = () => sec.querySelectorAll('[data-bv]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.bv === 'small') === backingSmall)));
    mark();
    sec.addEventListener('click', (e) => {
      const b = e.target.closest('[data-bv]');
      if (!b) return;
      backingSmall = b.dataset.bv === 'small';
      store.set(BV_KEY, b.dataset.bv);
      mark(); invalidate(); render();
    });
  }
  if (exPending) exArrive();
}
exSetup();

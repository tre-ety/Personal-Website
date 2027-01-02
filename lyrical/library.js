/* Lyrical: library, history and keys (19 Dec 2026, backlog batch 5). Everything for these features is in this one
   file, CSS and markup included, except saving to Liked Songs, which lives with Lyrics favourites in lyrical.js
   (saveCurrent, saveTarget, LIBRARY_SCOPES), and the Search panel's mode switch in explore.js (exSetMode).

   - P8 Liked Songs: Settings > Saving: Saved goes to Lyrics favourites (default), Liked Songs, or both.
   - H1 History: Search > History lists the last 50 songs Spotify played (it counts a song after 30 s), newest first,
     each with a line from its lyrics when they are on this device. Lyrics opens them without playing; Play plays.
   - H2 Saved lines: Share lines (Up next) > Save lines keeps the picked lines (at most 4) with the song and the time
     of the first line, on this device only (lyricsScreen.savedLines, at most 300). Search > Saved lines lists them:
     Play from here, Card (when the song is playing: opens Share lines with those lines picked), Delete (with Undo).
   - H3 Backup: Settings > Backup saves the settings to a file and loads them on another device. Only the keys in
     BACKUP_KEYS go in: never the Spotify sign-in, the stats key, or the caches.
   - C1 Copy lines: Share lines > Copy text copies the picked lines with the song and artist.
   - P9 Swipe for songs: Settings > Gestures, off by default. A quick sideways swipe on the lyrics: left for the next
     song, right for the previous. Not from the screen's edges (Android's back gesture) and not up or down (dragging
     up and down reads ahead).
   - P10 Keyboard: Space play or pause, left and right arrows previous and next song, [ and ] lyrics earlier and
     later, F full screen, / search (already), ? this list. Never while typing or while a button or slider has focus.
   Personal tier note: the history and Liked Songs permissions are new, so each device (TV included) signs in once more.
*/

const LIB = {
  lines: 'lyricsScreen.savedLines',   // [{ id, uri, name, artist, cover, lines: [..], at, saved }], newest first
  swipe: 'lyricsScreen.swipe',   // 'on' or absent
};
const LIB_MAX_LINES = 300;
const HISTORY_FRESH_MS = 60 * 1000;
// H3: what a backup holds (settings only). Anything not listed here never leaves the device.
const BACKUP_KEYS = ['style', 'font', 'scale', 'colourMode', 'favStyles', 'favFonts', 'styleSort', 'offsetMs', 'trackOffsets', 'translate',
  'translateTo', 'backing', 'lyricsPicks', 'usage', 'cardFormat', 'styleRules', 'shuffleStars', 'presets', 'clock', 'dim',
  'burnIn', 'spacing', 'batterySaver', 'saveTo', 'swipe', 'savedLines', 'edits', 'myStyles', 'myStyle', 'wrapped'].map((k) => 'lyricsScreen.' + k);
const SWIPE_MIN_PX = 90, SWIPE_EDGE_PX = 28, SWIPE_MAX_MS = 700;

const lib = {
  mode: 'favs',
  history: null, historyAt: 0, historyRun: 0,
  lines: lbReadLines(),
  swipe: store.get(LIB.swipe) === 'on',
  pendingImport: null,
};

function lbReadLines() {
  const a = store.json(LIB.lines);
  if (!Array.isArray(a)) return [];
  return a.filter((e) => e && typeof e.id === 'string' && Array.isArray(e.lines) && e.lines.length).slice(0, LIB_MAX_LINES).map((e) => ({
    id: e.id, uri: typeof e.uri === 'string' ? e.uri : '', name: String(e.name || ''), artist: String(e.artist || ''),
    cover: typeof e.cover === 'string' && e.cover.startsWith('https://') ? e.cover : '',
    lines: e.lines.slice(0, 4).map((l) => String(l).slice(0, 300)), at: Number.isFinite(e.at) ? e.at : null, saved: Number(e.saved) || 0,
  }));
}
function lbSaveLines() {
  lib.lines = lib.lines.slice(0, LIB_MAX_LINES);
  store.set(LIB.lines, JSON.stringify(lib.lines));
}
const lbArtists = (t) => (t?.artists || []).map((a) => a.name).join(', ');
const lbEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
function lbButton(label, data, cls = '') {
  const b = lbEl('button', cls, label);
  b.type = 'button';
  Object.assign(b.dataset, data);
  return b;
}
function lbAgo(ms) {
  const d = new Date(ms), now = Date.now(), mins = Math.round((now - ms) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => new Date(x).toDateString();
  if (day(ms) === day(now)) return hm;
  if (day(ms) === day(now - 86400000)) return 'Yesterday ' + hm;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
// A line from a song's lyrics, if they are on this device: the one sung most often (the hook), else the first.
function lbHook(id) {
  const hit = cacheGet(id, false);
  if (!hit) return '';
  const L = toLyrics(hit.record);
  const lines = (L.lines || []).map((l) => (l.text || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t !== '♪');
  if (!lines.length) return '';
  const count = new Map();
  for (const t of lines) count.set(t.toLowerCase(), (count.get(t.toLowerCase()) || 0) + 1);
  let best = lines[0], n = 1;
  for (const t of lines) { const c = count.get(t.toLowerCase()); if (c > n) { best = t; n = c; } }
  return best;
}

/* ---------- Search panel: History and Saved lines ---------- */
window.libMode = (mode) => {
  lib.mode = mode;
  const mine = mode === 'history' || mode === 'lines';
  $('libNote').hidden = !mine; $('libList').hidden = !mine;
  if (mode === 'history') lbHistory();
  else if (mode === 'lines') lbShowLines();
};
const lbFilter = () => $('findInput').value.trim().toLowerCase();
async function lbHistory(force = false) {
  const note = $('libNote'), list = $('libList');
  if (!hasLibraryScopes()) {
    list.replaceChildren();
    note.textContent = 'History needs one more Spotify permission. Reconnect once on this device. ';
    note.append(lbButton('Reconnect', { lib: 'reconnect' }, 'set-plain'));
    return;
  }
  if (lib.history && !force && Date.now() - lib.historyAt < HISTORY_FRESH_MS) { lbShowHistory(); return; }
  const run = ++lib.historyRun;
  note.textContent = 'Asking Spotify…';
  try {
    const r = await spotify('GET', '/me/player/recently-played?limit=50');
    if (run !== lib.historyRun) return;
    const seen = new Set();
    lib.history = (r?.items || []).filter((x) => x?.track?.uri && !seen.has(x.track.id) && seen.add(x.track.id))
      .map((x) => ({ track: x.track, at: Date.parse(x.played_at) || 0 }));
    lib.historyAt = Date.now();
    lbShowHistory();
  } catch (err) {
    if (run !== lib.historyRun) return;
    noteError('History', err);
    note.textContent = err.status === 403 ? 'Spotify didn’t allow the history. Reconnect once on this device. ' : err.status === 429 ? limitSay(err) + ' ' : 'Couldn’t reach Spotify. Check the Wi-Fi and try again. ';
    note.append(lbButton(err.status === 403 ? 'Reconnect' : 'Try again', { lib: err.status === 403 ? 'reconnect' : 'retry' }, 'set-plain'));
  }
}
function lbShowHistory() {
  if (lib.mode !== 'history') return;
  const q = lbFilter(), list = $('libList');
  const rows = (lib.history || []).filter((h) => !q || (h.track.name + ' ' + lbArtists(h.track)).toLowerCase().includes(q));
  $('libNote').textContent = !lib.history?.length ? 'Spotify has no recent songs for you yet. It lists a song once it has played for 30 seconds.'
    : rows.length ? `${rows.length} of the last ${lib.history.length} songs you played, newest first.` : 'None of your recent songs match.';
  list.replaceChildren(...rows.map((h) => {
    const li = lbEl('li', 'lib-row');
    const text = lbEl('div', 'lib-text');
    text.append(lbEl('strong', '', h.track.name), lbEl('span', '', [lbArtists(h.track), lbAgo(h.at)].filter(Boolean).join(' · ')));
    const hook = lbHook(h.track.id);
    if (hook) text.append(lbEl('q', '', hook));
    const i = String(lib.history.indexOf(h));
    const acts = lbEl('div', 'ex-acts');
    acts.append(lbButton('Lyrics', { lib: 'h-lyrics', i }), lbButton('Play', { lib: 'h-play', i }, 'secondary'));
    li.append(text, acts);
    return li;
  }));
}
function lbShowLines() {
  if (lib.mode !== 'lines') return;
  const q = lbFilter(), list = $('libList');
  const rows = lib.lines.filter((e) => !q || (e.lines.join(' ') + ' ' + e.name + ' ' + e.artist).toLowerCase().includes(q));
  $('libNote').textContent = !lib.lines.length ? 'No saved lines yet. In Up next, Share lines > Save lines keeps up to 4 lines from the song playing.'
    : rows.length ? `${rows.length} saved, newest first.` : 'No saved lines match.';
  list.replaceChildren(...rows.map((e) => {
    const k = String(lib.lines.indexOf(e));
    const li = lbEl('li', 'lib-row');
    const text = lbEl('div', 'lib-text');
    const quote = lbEl('q', 'lib-lines');
    e.lines.forEach((l, n) => { if (n) quote.append(document.createElement('br')); quote.append(l); });
    text.append(quote, lbEl('span', '', [e.name, e.artist, lbAgo(e.saved)].filter(Boolean).join(' · ')));
    const acts = lbEl('div', 'ex-acts');
    acts.append(lbButton(e.at !== null ? 'Play from here' : 'Play', { lib: 'l-play', k }));
    if (player.trackId === e.id) acts.append(lbButton('Card', { lib: 'l-card', k }, 'secondary'));
    acts.append(lbButton('Delete', { lib: 'l-del', k }, 'secondary'));
    li.append(text, acts);
    return li;
  }));
}
function lbPlayLine(e) {
  const track = { id: e.id, uri: e.uri, name: e.name };
  const off = clampOffset(baseOffsetMs + trackOffset(e.id));
  playTrack(track, e.at !== null ? e.at - off - FIND_LEAD_MS : 0);
}
// Card: Share lines with these lines picked (the song must be the one playing, whose lyrics are loaded).
function lbCard(e) {
  closeFind();
  openSong();
  window.lyricCard?.open();
  const S = window.lyricCard?.state;
  if (!S || !S.lines.length) return;
  const want = e.lines.map((l) => l.toLowerCase());
  for (let a = 0; a + want.length <= S.lines.length; a++) {
    if (want.every((w, n) => S.lines[a + n].text.toLowerCase() === w)) {
      S.a = S.b = -1;
      for (let k = a; k < a + want.length; k++) window.lyricCard.pick(k);
      $('shareLines').children[a]?.focus({ preventScroll: false });
      return;
    }
  }
  $('shareStatus').textContent = 'Those lines aren’t in the lyrics showing now (another version?). Pick them again.';
}
function lbDelete(k) {
  const e = lib.lines[k];
  if (!e) return;
  lib.lines.splice(k, 1); lbSaveLines(); lbShowLines();
  toast('Saved line deleted.', UNDO_MS);
  const undo = lbButton('Undo', {});
  undo.setAttribute('aria-label', 'Undo, keep the saved line');
  undo.addEventListener('click', () => {
    clearTimeout(toastTimer); $('toast').hidden = true;
    lib.lines.splice(Math.min(k, lib.lines.length), 0, e); lbSaveLines(); lbShowLines();
  });
  $('toast').append(' ', undo);
}

/* ---------- Share lines: Copy text (C1) and Save lines (H2) ---------- */
function lbPicked() {
  const S = window.lyricCard?.state;
  if (!S || S.a < 0) return null;
  const picked = S.lines.slice(S.a, S.b + 1);
  const L = player.lyrics;
  const first = picked[0] && L.kind === 'synced' ? L.lines[picked[0].i]?.t : null;
  return { S, texts: picked.map((l) => l.text), at: Number.isFinite(first) ? first : null };
}
async function lbCopy() {
  const p = lbPicked();
  if (!p) return;
  const credit = '— ' + p.S.title + (p.S.artist ? ', ' + p.S.artist : '');
  const text = p.texts.join('\n') + '\n' + credit;
  try {
    await navigator.clipboard.writeText(text);
    $('shareStatus').textContent = `Copied ${p.texts.length === 1 ? 'the line' : p.texts.length + ' lines'} with the song and artist.`;
  } catch {
    $('shareStatus').textContent = 'This browser didn’t allow copying. Try Share instead.';
  }
}
function lbSaveLinesNow() {
  const p = lbPicked(), item = player.item;
  if (!p || !item?.id) return;
  const key = p.texts.join('\n').toLowerCase();
  lib.lines = lib.lines.filter((e) => !(e.id === item.id && e.lines.join('\n').toLowerCase() === key));   // saved again: moves to the top
  const imgs = (item.album?.images || []).filter((i) => i?.url).sort((a, b) => (a.width || 0) - (b.width || 0));
  lib.lines.unshift({ id: item.id, uri: item.uri || '', name: item.name || '', artist: lbArtists(item),
    cover: (imgs.find((i) => (i.width || 0) >= 64) || imgs[0])?.url || '', lines: p.texts, at: p.at, saved: Date.now() });
  lbSaveLines();
  $('shareStatus').textContent = 'Saved. Search > Saved lines lists them.';
}

/* ---------- H3 backup ---------- */
function lbExport() {
  const settings = {};
  for (const k of BACKUP_KEYS) { const v = store.get(k); if (v !== null) settings[k] = v; }
  const file = { app: 'Lyrical', kind: 'settings', v: 1, saved: new Date().toISOString(), settings };
  const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `lyrical-settings-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $('lbBackupNote').textContent = `Saved ${Object.keys(settings).length} settings to ${a.download}. No Spotify sign-in is in it.`;
}
function lbReadFile(file) {
  const note = $('lbBackupNote');
  lib.pendingImport = null; $('lbLoadYes').hidden = $('lbLoadNo').hidden = true;
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { note.textContent = 'That file is too big to be a Lyrical settings file.'; return; }
  file.text().then((t) => {
    let data = null;
    try { data = JSON.parse(t); } catch { /* not JSON */ }
    const s = data && data.app === 'Lyrical' && data.kind === 'settings' && data.settings && typeof data.settings === 'object' ? data.settings : null;
    if (!s) { note.textContent = 'That isn’t a Lyrical settings file.'; return; }
    const keys = Object.keys(s).filter((k) => BACKUP_KEYS.includes(k) && typeof s[k] === 'string' && s[k].length < 1000000);
    if (!keys.length) { note.textContent = 'That file has no Lyrical settings in it.'; return; }
    lib.pendingImport = Object.fromEntries(keys.map((k) => [k, s[k]]));
    note.textContent = `Load ${keys.length} settings from this file? They replace the ones on this device, except favourites, which are added to yours, and Lyrical restarts.`;
    $('lbLoadYes').hidden = $('lbLoadNo').hidden = false;
    $('lbLoadYes').focus();
  }, () => { note.textContent = 'Couldn’t read that file.'; });
}
function lbImport() {
  const s = lib.pendingImport;
  if (!s) return;
  for (const [k, v] of Object.entries(s)) store.set(k, v);
  window.favsLoaded?.();   // account.js: the file's favourites join the account's, and never take one away
  $('lbBackupNote').textContent = 'Loaded. Restarting…';
  setTimeout(() => location.reload(), 600);
}

/* ---------- P10 keyboard ---------- */
const lbTyping = (t) => !!t?.closest?.('input, textarea, select, [contenteditable], button, [role="slider"], a[href]');
function lbKey(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || TV || !started || !$('setup').hidden || document.querySelector('dialog[open]')) return;
  const t = e.target;
  if (e.key === '?') {
    if (t?.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault(); lbHelp(); return;
  }
  if (lbTyping(t)) return;
  const act = {
    ' ': () => { showHud(); togglePlay(); },
    ArrowRight: () => { showHud(); skip('next'); },
    ArrowLeft: () => { showHud(); skip('previous'); },
    '[': () => nudge(+100),   // as the dock's Earlier
    ']': () => nudge(-100),   // as Later
    f: () => toggleFullscreen(), F: () => toggleFullscreen(),
  }[e.key];
  if (!act) return;
  e.preventDefault();
  act();
}
function lbHelp() {
  const d = $('lbKeys');
  if (!d.open) d.showModal();
}

/* ---------- P9 swipe ---------- */
const sw = { id: null, x: 0, y: 0, t: 0, endedAt: -Infinity };
function lbSwipeSetup() {
  stage.addEventListener('pointerdown', (e) => {
    if (!lib.swipe || TV || !e.isPrimary || e.pointerType === 'mouse') { sw.id = null; return; }
    if (e.clientX < SWIPE_EDGE_PX || e.clientX > innerWidth - SWIPE_EDGE_PX) { sw.id = null; return; }   // Android's back gesture
    sw.id = e.pointerId; sw.x = e.clientX; sw.y = e.clientY; sw.t = performance.now();
  });
  const end = (e) => {
    if (e.pointerId !== sw.id) return;
    sw.id = null;
    if (e.type === 'pointercancel' && !lib.swipe) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y, ms = performance.now() - sw.t;
    if (ms > SWIPE_MAX_MS || Math.abs(dx) < Math.max(SWIPE_MIN_PX, innerWidth * 0.18) || Math.abs(dy) > Math.abs(dx) * 0.5) return;
    if (chooserOpen() || songOpen() || findOpen() || morePanelOpen() || readAt !== null) return;
    sw.endedAt = performance.now();
    toast(dx < 0 ? 'Next song' : 'Previous song', 1500);
    skip(dx < 0 ? 'next' : 'previous');
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  // The click that ends a swipe is not a tap (no jump to a line, no controls).
  stage.addEventListener('click', (e) => {
    if (performance.now() - sw.endedAt < 450) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}

/* ---------- Markup ---------- */
const LIB_CSS = `
  .find-mode { grid-template-columns: 1fr 1fr; }
  /* A phone: the four modes in one row that scrolls sideways, so the search box and the first result stay on screen
     above the keyboard (two rows of buttons pushed them off a 360 x 740 phone). */
  @media (max-width: 520px) {
    .find-mode { display: flex; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; padding: 2px; margin: -2px -2px 6px; }
    .find-mode::-webkit-scrollbar { display: none; }
    .find-mode button { flex: 0 0 auto; padding: 0 18px; }
  }
  #libList { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
  #libList[hidden], #libNote[hidden] { display: none; }
  .lib-row { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding-bottom: 14px; border-bottom: 1px solid var(--site-line); }
  .lib-text { display: grid; gap: 3px; min-width: 0; }
  .lib-text strong { overflow-wrap: anywhere; }
  .lib-text span { font-size: 14px; color: var(--site-muted); overflow-wrap: anywhere; }
  .lib-text q { quotes: none; font-size: 15px; color: var(--site-ink); overflow-wrap: anywhere; }
  .lib-text q.lib-lines { font-weight: 600; }
  #libNote .set-plain { margin-left: 4px; }
  .share-more { display: flex; gap: 10px; margin-top: 10px; }
  .share-more button { flex: 1 1 0; min-height: 48px; background: var(--site-panel); color: var(--site-ink); }
  .share-more button:disabled { opacity: 0.45; cursor: default; }
  /* Phones: the extra row costs 58 px, so on shorter screens the card preview gives it up, and the side column
     scrolls rather than cutting anything off. */
  @media (max-width: 760px), (orientation: portrait) {
    .share-side { overflow-y: auto; overscroll-behavior: contain; }
  }
  @media ((max-width: 760px) or (orientation: portrait)) and (min-height: 601px) and (max-height: 860px) {
    .share-preview canvas, #shareDialog[data-format="story"] .share-preview canvas { max-height: min(32dvh - 16px, 520px); }
  }
  .share-more button:focus-visible, .lb-pick button:focus-visible, #lbBackup button:focus-visible, #lbKeys button:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  .lb-pick { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 8px; }
  .lb-pick button {
    min-height: 48px; border-radius: var(--site-radius-pill); background: var(--site-panel); color: var(--site-ink); font-weight: 600;
    padding: 8px 4px; line-height: 1.2; font-size: 14px; overflow-wrap: anywhere;
  }
  .lb-pick button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  #lbBackup { display: flex; flex-wrap: wrap; gap: 8px; }
  #lbBackup button[hidden] { display: none; }
  #lbKeys { width: min(460px, calc(100vw - 32px)); padding: 0; border: 0; overflow: hidden; }
  #lbKeys .k-body { max-height: calc(100dvh - 32px); overflow-y: auto; padding: 20px 22px 22px; }
  #lbKeys h2 { margin: 0 0 12px; font-size: 20px; }
  #lbKeys dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0 0 16px; }
  #lbKeys dt { font-weight: 700; }
  #lbKeys kbd { font: inherit; padding: 1px 8px; border-radius: 6px; box-shadow: inset 0 0 0 1px var(--site-line-strong); }
  #lbKeys dd { margin: 0; }
  #lbKeys .set-plain { width: 100%; }
`;

function lbSetup() {
  const style = document.createElement('style');
  style.textContent = LIB_CSS;
  document.head.append(style);

  // Search panel: two more modes, and their list
  const seg = document.querySelector('#findSheet .find-mode');
  if (seg) {
    seg.append(lbButton('History', { findMode: 'history' }), lbButton('Saved lines', { findMode: 'lines' }));
    seg.querySelectorAll('[data-find-mode]').forEach((b) => { if (!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', 'false'); });
  }
  const note = lbEl('p', 'find-count'); note.id = 'libNote'; note.hidden = true; note.setAttribute('aria-live', 'polite');
  const list = lbEl('ol'); list.id = 'libList'; list.hidden = true;
  $('findResults').before(note, list);
  $('findInput').addEventListener('input', () => { if (lib.mode === 'history') lbShowHistory(); else if (lib.mode === 'lines') lbShowLines(); });
  const onList = (e) => {
    const b = e.target.closest('[data-lib]');
    if (!b) return;
    e.stopPropagation();
    const h = lib.history?.[Number(b.dataset.i)], l = lib.lines[Number(b.dataset.k)];
    if (b.dataset.lib === 'reconnect') startSignIn().catch((err) => toast('Could not start sign-in: ' + err.message));
    else if (b.dataset.lib === 'retry') lbHistory(true);
    else if (b.dataset.lib === 'h-lyrics' && h) exShow(h.track);
    else if (b.dataset.lib === 'h-play' && h) playTrack(h.track);
    else if (b.dataset.lib === 'l-play' && l) lbPlayLine(l);
    else if (b.dataset.lib === 'l-card' && l) lbCard(l);
    else if (b.dataset.lib === 'l-del') lbDelete(Number(b.dataset.k));
  };
  list.addEventListener('click', onList);
  note.addEventListener('click', onList);

  // Share lines: Copy text and Save lines
  const acts = document.querySelector('#shareDialog .share-actions');
  if (acts) {
    const more = lbEl('div', 'share-more');
    const copy = lbButton('Copy text', {}); copy.id = 'btnShareCopy';
    const keep = lbButton('Save lines', {}); keep.id = 'btnShareKeep';
    more.append(copy, keep);
    acts.after(more);
    copy.addEventListener('click', lbCopy);
    keep.addEventListener('click', lbSaveLinesNow);
    // Enabled with the Share buttons (share.js disables them with no line picked)
    const sync = () => { copy.disabled = keep.disabled = $('btnShareSave').disabled; };
    new MutationObserver(sync).observe($('btnShareSave'), { attributes: true, attributeFilter: ['disabled'] });
    sync();
  }

  // Settings: Saving, Gestures and keys, Backup (after Presets, or Backing vocals)
  const body = $('setBody');
  if (body) {
    const mk = (id, head, html) => {
      const sec = lbEl('section', 'set-sec lb-sec'); sec.setAttribute('aria-labelledby', id);
      sec.innerHTML = head + html;
      infoSet(sec);
      return sec;
    };
    const pick = (name, opts, label) => `<div class="lb-pick" role="group" aria-label="${label}" style="--n:${opts.length}">` +
      opts.map(([v, t]) => `<button type="button" data-lb-set="${name}" data-v="${v}">${t}</button>`).join('') + '</div>';
    const saving = mk('lbSaveTitle', infoMark('h3', 'Saving', 'lbSaveTip', '', 'lbSaveTitle'),
      pick('saveTo', [['playlist', 'Lyrics favourites'], ['liked', 'Liked Songs'], ['both', 'Both']], 'Saved goes to') +
      '<p class="hint" id="lbSaveHint"></p><button id="lbReconnect" class="set-plain" type="button" hidden>Reconnect Spotify</button>');
    const keys = mk('lbKeysTitle', '<h3 id="lbKeysTitle">Gestures and keys</h3>',
      infoMark('h4', 'Swipe for songs', 'lbSwipeTip', 'Swipe the lyrics left for the next song, or right for the previous one. It’s off to begin with, so a stray swipe can’t skip a song.') +
      pick('swipe', [['off', 'Off'], ['on', 'On']], 'Swipe for songs') +
      '<button id="lbKeysOpen" class="set-plain" type="button">Keyboard shortcuts</button>');
    const backup = mk('lbBackupTitle',
      infoMark('h3', 'Backup', 'lbBackupTip', 'The file holds your styles, favourites, timings, rules, presets, saved lines and the rest of these settings, to load on another device. Your Spotify sign-in is never in it.', 'lbBackupTitle'),
      '<div id="lbBackup"><button id="lbExport" class="set-plain" type="button">Save settings to a file</button>' +
      '<button id="lbLoad" class="set-plain" type="button">Load settings from a file</button>' +
      '<button id="lbLoadYes" class="set-plain" type="button" hidden>Load them</button><button id="lbLoadNo" class="set-plain" type="button" hidden>Cancel</button></div>' +
      '<input id="lbFile" type="file" accept="application/json,.json" hidden>' +
      '<p class="hint" id="lbBackupNote" aria-live="polite"></p>');
    const anchor = $('lkPresetTitle')?.closest('section') || $('bvTitle')?.closest('section') || body.querySelector('.tr-pick');
    if (anchor) anchor.after(saving, keys, backup); else body.prepend(saving, keys, backup);
    for (const sec of [saving, keys, backup]) {
      sec.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.lbSet === 'saveTo') { store.set(SAVE_TO_KEY, b.dataset.v); updateControls(); }
        else if (b.dataset.lbSet === 'swipe') { lib.swipe = b.dataset.v === 'on'; store.set(LIB.swipe, b.dataset.v); }
        else if (b.id === 'lbReconnect') startSignIn().catch((err) => toast('Could not start sign-in: ' + err.message));
        else if (b.id === 'lbKeysOpen') lbHelp();
        else if (b.id === 'lbExport') lbExport();
        else if (b.id === 'lbLoad') $('lbFile').click();
        else if (b.id === 'lbLoadYes') lbImport();
        else if (b.id === 'lbLoadNo') { lib.pendingImport = null; $('lbLoadYes').hidden = $('lbLoadNo').hidden = true; $('lbBackupNote').textContent = 'Nothing loaded.'; }
        lbMark();
      });
    }
    $('lbFile').addEventListener('change', (e) => { lbReadFile(e.target.files?.[0]); e.target.value = ''; });
    $('btnSettings')?.addEventListener('click', lbMark);
  }

  // Keyboard shortcuts list
  const d = document.createElement('dialog');
  d.id = 'lbKeys'; d.setAttribute('aria-labelledby', 'lbKeysH');
  d.innerHTML = '<div class="k-body"><h2 id="lbKeysH">Keyboard shortcuts</h2><dl>' +
    [['Space', 'Play or pause'], ['← →', 'Previous or next song'], ['[ ]', 'Lyrics earlier or later (this song)'], ['F', 'Full screen'],
      ['/', 'Search favourites'], ...('documentPictureInPicture' in window ? [['P', 'Floating window']] : []), ['Esc', 'Close a panel'], ['?', 'This list']].map(([k, t]) => `<dt><kbd>${k}</kbd></dt><dd>${t}</dd>`).join('') +
    '</dl><button class="set-plain" type="button" id="lbKeysDone">Done</button></div>';
  document.body.append(d);
  $('lbKeysDone').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === d) d.close(); });   // outside the box
  document.addEventListener('keydown', lbKey);

  lbSwipeSetup();
  lbMark();
}
function lbMark() {
  const now = { saveTo: saveTarget(), swipe: lib.swipe ? 'on' : 'off' };
  document.querySelectorAll('[data-lb-set]').forEach((b) => b.setAttribute('aria-pressed', String(now[b.dataset.lbSet] === b.dataset.v)));
  const hint = $('lbSaveHint');
  if (!hint) return;
  const scoped = hasLibraryScopes();
  $('lbSaveTip').textContent = (now.saveTo === 'playlist' ? 'Save adds the song to your private Lyrics favourites playlist.'
    : now.saveTo === 'liked' ? 'Save adds the song to Liked Songs in Spotify.' : 'Save adds the song to Lyrics favourites and Liked Songs.') +
    ' Tap Saved to take it back out.';
  hint.textContent = scoped ? '' : 'Liked Songs and History need one more Spotify permission. Reconnect once on each device, the TV included.';
  $('lbReconnect').hidden = scoped;
}
lbSetup();

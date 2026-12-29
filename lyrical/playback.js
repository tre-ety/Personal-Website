// Lyrical: batch 2 of the 19 Dec 2026 feature backlog ("Settings panel and playback"). Loaded last, as a classic
// script like translate.js and foundations.js: it uses lyrical.js's globals and keeps each feature's CSS and markup
// here. lyrical.js has small hooks only: renderHooks (run by render()), the 'lyrical:hud' event when the dock
// appears, errorLog / noteError() for Diagnostics, window.offerDevices() after "No active Spotify device", and the
// second tap on Save (unsaveCurrent, P3) is in lyrical.js itself.
//
// - F3 Settings: a panel like Up next, opened by the gear at the end of the panel buttons in the dock. It holds what is not
//   a look: the sleep timer, translation, the lyrics timing for all songs, What's new, the Spotify account and
//   Diagnostics. Style keeps styles, fonts, colours and size.
// - F4 Diagnostics: Settings > Diagnostics shows the version, Spotify's answer times, how far apart its answers
//   put the song, the lyrics saved, storage used and the last errors, with "Copy report". The report never holds a
//   sign-in token, the Client ID or any lyrics.
// - P1 Song position: a line in the dock with the time gone and the time left; drag (or arrow keys) to move in
//   the song. It holds the dock open while dragged and only seeks when let go.
// - P2 Devices and P7 Volume: the speaker button at the end of that bar lists Spotify Connect devices; a tap moves
//   playback there. The device playing gets a volume slider when Spotify says it allows one. "No active Spotify
//   device" offers the same list.
// - P5 Sleep timer: Settings > Sleep timer pauses Spotify after 15, 30 or 60 minutes or at the end of the song. The
//   lyrics dim over the last minute (at once under reduced motion). Checked on every render and Spotify answer, not
//   by a page timer, which Android stops with the screen off. Not on the TV view.
// - P6 Shuffle and repeat: two buttons either side of the playback row, read back from Spotify (GET /me/player)
//   each time the dock appears, as the phone can change them too.
'use strict';

const ICON = {
  gear: 'M19.4 13a7.7 7.7 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.7 7.7 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.6h4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5zM13 15.4a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
  shuffle: 'M14.8 4H20v5.2l-1.9-1.9-3.6 3.6-1.4-1.4 3.6-3.6zM4 5.4 5.4 4l14.6 14.6V14l-1.9 1.9-1.9-1.9-1.4 1.4 1.9 1.9L14.8 20H20v-5.2l-1.9 1.9-1.9-1.9zM4 18.6 9.2 13.4l1.4 1.4L5.4 20z',
  repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z',
  speaker: 'M5 9v6h4l5 5V4L9 9zm11.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
};
const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}><path d="${d}"/></svg>`;

/* ---------- F3: the Settings panel ---------- */
const setOpen = () => !$('setSheet').hidden;
function openSettings() {
  if (setOpen() || TV) return;
  closeChooser(); closeSong(); closeFind(); closeMorePanels();
  hideHud();
  $('setSheet').hidden = false;
  root.classList.add('show-cursor', 'panel-open');
  $('btnSettings').setAttribute('aria-expanded', 'true');
  sleepMark();
  syncShape(); invalidate(); render();
  $('btnSetDone').focus({ preventScroll: true });
}
function closeSettings() {
  if (!setOpen()) return;
  const hadFocus = $('setSheet').contains(document.activeElement);
  $('setSheet').hidden = true;
  root.classList.remove('show-cursor', 'panel-open');
  $('btnSettings').setAttribute('aria-expanded', 'false');
  syncShape(); invalidate(); render();
  if (hadFocus) document.activeElement.blur();
}
morePanels.push({ isOpen: setOpen, close: closeSettings });

/* ---------- P5: sleep timer ---------- */
const SLEEP_KEY = 'lyricsScreen.sleepTimer';   // { mode: 'min' | 'end', until (ms, for 'min'), track (for 'end') }
const SLEEP_DIM_MS = 60000;
let sleep = (() => {
  const v = store.json(SLEEP_KEY);
  if (v && v.mode === 'min' && Number.isFinite(v.until) && v.until > Date.now() - 60000) return { mode: 'min', until: v.until, minutes: Number(v.minutes) || 0 };
  if (v && v.mode === 'end' && typeof v.track === 'string') return { mode: 'end', track: v.track };
  return null;
})();
function setSleep(choice) {
  if (choice === 'off') sleep = null;
  else if (choice === 'end') sleep = player.trackId ? { mode: 'end', track: player.trackId } : null;
  else sleep = { mode: 'min', until: Date.now() + Number(choice) * 60000, minutes: Number(choice) };
  if (sleep) store.set(SLEEP_KEY, JSON.stringify(sleep)); else store.del(SLEEP_KEY);
  if (choice === 'end' && !sleep) toast('Nothing playing: start a song first.');
  root.classList.remove('sleep-dim');
  sleepMark();
}
// What is left, in ms (Infinity when off). "End of song" counts down the song's own time left.
function sleepLeft() {
  if (!sleep) return Infinity;
  if (sleep.mode === 'min') return sleep.until - Date.now();
  if (!player.trackId) return Infinity;            // not known yet (just opened) or nothing playing
  if (player.trackId !== sleep.track) return 0;   // the song ended (or was skipped) while away
  return player.durationMs - (positionMs() - offsetMs) - 1200;   // pause just before the next song starts
}
function sleepCheck() {
  if (TV || !sleep) return;
  const left = sleepLeft();
  // Dim over the last minute, only while a song plays (the pause brings the lyrics back up for a moment).
  const dim = left <= SLEEP_DIM_MS && player.playing;
  if (root.classList.contains('sleep-dim') !== dim) root.classList.toggle('sleep-dim', dim);
  if (left > 0) return;
  sleep = null; store.del(SLEEP_KEY);
  root.classList.remove('sleep-dim');
  sleepMark();
  if (player.playing && player.trackId) {
    togglePlay();
    toast('Sleep timer: Spotify paused.');
  }
  idleFrom = 0;   // let the screen sleep straight away (F5), rather than after 10 more minutes
}
function sleepText() {
  if (!sleep) return '';
  if (sleep.mode === 'end') return 'Pauses at the end of this song.';
  const at = new Date(sleep.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return 'Pauses at ' + at + ' (' + Math.max(1, Math.ceil(sleepLeft() / 60000)) + ' min left).';
}
function sleepMark() {
  const on = !sleep ? 'off' : sleep.mode === 'end' ? 'end' : String(sleep.minutes);
  document.querySelectorAll('#setSheet [data-sleep]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sleep === on)));
  const hint = $('sleepHint');
  if (hint) hint.textContent = sleepText();
}

/* ---------- P1: song position in the dock ---------- */
const seek = { dragging: false, shownKey: '' };
// The filled part of the line ends under the middle of the 20 px knob.
function seekFill() {
  const range = $('seekRange'), f = Number(range.value) / (Number(range.max) || 1);
  range.style.setProperty('--at', `calc(${(f * 100).toFixed(2)}% + ${(10 - 20 * f).toFixed(1)}px)`);
}
function seekShow() {
  const bar = $('hudSeek');
  if (!bar || $('hud').hidden) return;
  const ok = hasControlScopes() && !!player.trackId && player.durationMs > 0;
  if (bar.hidden === ok) bar.hidden = !ok;
  if (!ok) return;
  const range = $('seekRange');
  const total = Math.round(player.durationMs / 1000);
  if (range.max !== String(total)) range.max = String(total);
  const at = seek.dragging ? Number(range.value) : Math.max(0, Math.min(total, Math.floor((positionMs() - offsetMs) / 1000)));
  const key = at + '|' + total;
  if (key === seek.shownKey) return;
  seek.shownKey = key;
  if (!seek.dragging) range.value = String(at);
  seekFill();
  $('seekNow').textContent = mmss(at * 1000);
  $('seekLeft').textContent = '-' + mmss((total - at) * 1000);
  range.setAttribute('aria-valuetext', mmss(at * 1000) + ' of ' + mmss(total * 1000));
}

/* ---------- P6: shuffle and repeat (and the device, for P2 / P7) ---------- */
const pb = { at: 0, shuffle: false, repeat: 'off', device: null, loading: null };
const REPEAT_NEXT = { off: 'context', context: 'track', track: 'off' };
const REPEAT_LABEL = { off: 'Repeat: off', context: 'Repeat: all', track: 'Repeat: this song' };
async function readPlayback(force = false) {
  if (!hasControlScopes() || (!force && Date.now() - pb.at < 4000)) return;
  if (pb.loading) return pb.loading;
  pb.at = Date.now();
  pb.loading = spotify('GET', '/me/player').then((data) => {
    if (!data) return;   // 204: no device playing
    pb.shuffle = !!data.shuffle_state;
    pb.repeat = REPEAT_NEXT[data.repeat_state] ? data.repeat_state : 'off';
    pb.device = data.device || null;
    markPlayback();
  }).catch((err) => { if (err.code === 'signed_out') controlError(err); }).finally(() => { pb.loading = null; });
  return pb.loading;
}
function markPlayback() {
  const sh = $('btnShuffle'), rp = $('btnRepeat');
  if (!sh) return;
  sh.setAttribute('aria-pressed', String(pb.shuffle));
  sh.title = pb.shuffle ? 'Shuffle is on' : 'Shuffle is off';
  rp.dataset.state = pb.repeat;
  rp.setAttribute('aria-label', REPEAT_LABEL[pb.repeat]);
  rp.title = REPEAT_LABEL[pb.repeat];
  rp.setAttribute('aria-pressed', String(pb.repeat !== 'off'));
  const dev = $('btnDevices');
  dev.title = pb.device?.name ? 'Playing on ' + pb.device.name : 'Devices';
  dev.setAttribute('aria-label', pb.device?.name ? 'Devices. Playing on ' + pb.device.name : 'Devices');
}
async function toggleShuffle() {
  if (needScopes()) return;
  const next = !pb.shuffle;
  pb.shuffle = next; markPlayback();
  try { await spotify('PUT', '/me/player/shuffle?state=' + next); }
  catch (err) { pb.shuffle = !next; markPlayback(); controlError(err); return; }
  setTimeout(() => readPlayback(true), 800);
}
async function cycleRepeat() {
  if (needScopes()) return;
  const was = pb.repeat, next = REPEAT_NEXT[was];
  pb.repeat = next; markPlayback();
  try { await spotify('PUT', '/me/player/repeat?state=' + next); }
  catch (err) { pb.repeat = was; markPlayback(); controlError(err); return; }
  setTimeout(() => readPlayback(true), 800);
}

/* ---------- P2 / P7: devices and volume ---------- */
const DEVICE_TYPE = { computer: 'Computer', smartphone: 'Phone', tablet: 'Tablet', speaker: 'Speaker', tv: 'TV', castvideo: 'Chromecast', castaudio: 'Cast speaker', avr: 'Receiver', stb: 'Set-top box', audiodongle: 'Audio dongle', gameconsole: 'Games console', automobile: 'Car' };
const dev = { list: [], run: 0, volTimer: 0 };
function openDevices() {
  if (needScopes()) return;
  $('devDialog').showModal();
  loadDevices();
}
async function loadDevices() {
  const run = ++dev.run, note = $('devNote');
  note.textContent = 'Looking for devices…';
  let list;
  try { list = (await spotify('GET', '/me/player/devices'))?.devices || []; }
  catch (err) {
    if (run !== dev.run) return;
    if (err.code === 'signed_out') { $('devDialog').close(); controlError(err); return; }
    note.textContent = "Couldn't reach Spotify. Check the Wi-Fi and try again.";
    return;
  }
  if (run !== dev.run) return;
  dev.list = list.filter((d) => d && typeof d.name === 'string');
  const active = dev.list.find((d) => d.is_active) || null;
  pb.device = active; markPlayback();
  note.textContent = dev.list.length ? '' : 'No devices found. Open Spotify on the phone, speaker or computer you want, then tap Refresh.';
  $('devList').replaceChildren(...dev.list.map((d, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dev-row'; b.dataset.i = String(i);
    b.setAttribute('aria-pressed', String(!!d.is_active));
    const name = document.createElement('strong'); name.textContent = d.name;
    const kind = document.createElement('span');
    const type = DEVICE_TYPE[String(d.type || '').toLowerCase()] || d.type || 'Device';
    kind.textContent = d.is_restricted ? type + ' · can’t be controlled from Lyrical' : d.is_active ? type + ' · playing here' : type;
    if (d.is_restricted) b.disabled = true;
    b.append(name, kind);
    li.append(b);
    return li;
  }));
  // P7: volume, only for the device playing and only when Spotify says it allows it.
  const vol = $('devVolume'), volNote = $('devVolumeNote');
  const canVol = !!active && active.supports_volume !== false && Number.isFinite(active.volume_percent) && !active.is_restricted;
  vol.hidden = !canVol;
  volNote.textContent = active && !canVol ? active.name + ' doesn’t allow its volume to be changed from other apps.' : '';
  if (canVol) { $('volRange').value = String(active.volume_percent); $('volValue').textContent = active.volume_percent + '%'; }
}
async function moveTo(d) {
  if (!d?.id || d.is_active) { $('devDialog').close(); return; }
  try {
    await spotify('PUT', '/me/player', { device_ids: [d.id], play: player.playing || !player.trackId });
    $('devDialog').close();
    toast('Playing on ' + d.name + '.');
    pb.device = d; markPlayback();
    quickPolls = 4; schedulePoll(600);
    setTimeout(() => readPlayback(true), 1500);
  } catch (err) {
    $('devDialog').close();
    controlError(err);
  }
}
async function setVolume(v) {
  try { await spotify('PUT', '/me/player/volume?volume_percent=' + v); }
  catch (err) {
    if (err.status === 403 || err.status === 400) $('devVolumeNote').textContent = 'This device doesn’t allow its volume to be changed from other apps.';
    else controlError(err);
  }
}
// lyrical.js controlError(): "No active Spotify device" gets a way to choose one.
window.offerDevices = () => {
  if (TV || !hasControlScopes()) return;
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = 'Choose a device';
  b.addEventListener('click', () => { clearTimeout(toastTimer); $('toast').hidden = true; openDevices(); });
  $('toast').append(' ', b);
};

/* ---------- F4: diagnostics ---------- */
addEventListener('error', (e) => noteError('Page', e.error || e.message));
addEventListener('unhandledrejection', (e) => noteError('Page', e.reason));
const loadedAt = Date.now();
const clockText = (ms) => new Date(ms).toLocaleTimeString('en-GB');
async function diagReport() {
  const v = (name) => (document.querySelector(`script[src*="/${name}.js"]`)?.getAttribute('src') || '').split('v=')[1] || '?';
  let cache = '?';
  try { cache = (await caches.keys()).filter((k) => k.startsWith('lyrical-')).join(', ') || 'none'; } catch { /* no Cache Storage */ }
  let bytes = 0, songs = 0, timed = 0, wordTimed = 0, unchecked = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), val = localStorage.getItem(k) || '';
      bytes += (k.length + val.length) * 2;
      if (k.startsWith(KEY.lyrics)) {
        songs++;
        // L3 (20 Dec): how many saved songs have word times, the coverage check for real word timing
        const r = store.json(k)?.record;
        if (r?.syncedLyrics) { timed++; if (r.ws === 1) wordTimed++; else if (r.ws === undefined) unchecked++; }
      }
    }
  } catch { /* no storage */ }
  const ua = await navigator.userAgentData?.getHighEntropyValues(['fullVersionList', 'platformVersion', 'model']).catch(() => null);
  const tok = store.json(KEY.tokens);
  const granted = (tok?.scope || '').split(' ').filter(Boolean);
  const trips = clock.samples.map((x) => Math.round(x.w * 2)).sort((a, b) => a - b);
  const starts = clock.samples.map((x) => x.s);
  const spread = starts.length > 1 ? Math.round(Math.max(...starts) - Math.min(...starts)) : null;
  const L = player.lyrics;
  const lines = [
    'Lyrical diagnostics, ' + new Date().toLocaleString('en-GB'),
    '',
    'Version: lyrical.js ' + v('lyrical') + ', foundations.js ' + v('foundations') + ', playback.js ' + v('playback') + ', translate.js ' + v('translate') + ', share.js ' + v('share'),
    'Offline copy: ' + cache + (navigator.serviceWorker?.controller ? ' (in use)' : ' (not in use)'),
    'Opened: ' + clockText(loadedAt) + (installedFullscreen() ? ', from the home screen' : ', in the browser') + (TV ? ', TV view' : ''),
    'Device: ' + navigator.userAgent,
    'Browser: ' + (ua ? (ua.fullVersionList || []).filter((b) => !/not/i.test(b.brand)).map((b) => b.brand + ' ' + b.version).join(', ') + '; ' + ua.platform + ' ' + ua.platformVersion + (ua.model ? '; ' + ua.model : '') : 'no details given'),
    'Screen: ' + innerWidth + ' x ' + innerHeight + ' of ' + screen.width + ' x ' + screen.height + ' at ' + devicePixelRatio + 'x; ' + (navigator.onLine ? 'online' : 'offline'),
    'Window: strip ' + barGap() + ' px' + (document.fullscreenElement ? ', full screen' : '') + '; ' + gapLog.join(', '),
    '',
    'Spotify: ' + (tok ? 'signed in' : 'signed out') + (tok ? '; controls ' + (hasControlScopes() ? 'on' : 'off (needs Reconnect)') : '') + (granted.length ? '; permissions: ' + granted.join(', ') : ''),
    'Spotify answers: ' + (trips.length ? 'round trip ' + trips[Math.floor(trips.length / 2)] + ' ms (fastest ' + trips[0] + ', slowest ' + trips[trips.length - 1] + ', last ' + trips.length + ')' : 'none timed yet') +
      '; failures in a row: ' + failures,
    'Spotify limit: ' + limitReport(),
    'Sync: ' + (spread === null ? 'not enough answers yet' : 'answers agree to within ' + spread + ' ms') + '; timing this song ' + trackOffset() + ' ms, all songs ' + baseOffsetMs + ' ms',
    'Now: ' + (player.trackId ? (player.playing ? 'playing' : 'paused') + ', lyrics ' + L.kind + (L.lines ? ' (' + L.lines.length + ' lines)' : '') + (L.failed ? ', failed to load' : '') + (window.lyricsPicked?.(player.trackId) !== undefined ? ', version chosen by hand' : '') : 'nothing playing'),
    'Style: ' + currentStyle + ', font ' + currentFont + ', size ' + currentScale + ', colours ' + currentColours + ', translation ' + (window.trMode?.() || 'off'),
    'Casting: ' + casting.state + (casting.device ? ' (' + casting.device + ')' : ''),
    '',
    'Saved lyrics: ' + songs + ' songs; Search favourites: ' + find.songs.size + ' songs; storage used about ' + Math.round(bytes / 1024) + ' KB',
    'Word timing: ' + wordTimed + ' of ' + timed + ' timed songs have a time for every word' + (unchecked ? ' (' + unchecked + ' saved before 20 Dec, checked when they next play)' : '') +
      '; this song ' + (L.lines?.some((l) => l.ws) ? 'has word times' : 'has line times only'),
    '',
    'Recent errors:',
    ...(errorLog.length ? errorLog.slice().reverse().map((e) => '  ' + clockText(e.at) + '  ' + e.where + ': ' + e.msg) : ['  none']),
  ];
  return lines.join('\n');
}
async function openDiag() {
  $('diagText').textContent = 'Reading…';
  $('diagDialog').showModal();
  $('diagText').textContent = await diagReport();
}
async function copyDiag() {
  const text = $('diagText').textContent;
  try { await navigator.clipboard.writeText(text); toast('Report copied.'); }
  catch {
    const r = document.createRange(); r.selectNodeContents($('diagText'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    $('diagCopyNote').textContent = 'Couldn’t copy by itself: the report is selected, so use Copy from the menu.';
  }
}

/* ---------- Every render ---------- */
renderHooks.push(() => { sleepCheck(); seekShow(); });
document.addEventListener('lyrical:hud', () => { seek.shownKey = ''; seekShow(); readPlayback(); });

/* ---------- Markup and styles (kept here so the features are one file) ---------- */
const PB_CSS = `
  /* F3: the gear is the last button in the panel buttons' capsule */
  #setSheet { position: fixed; z-index: 8; top: 0; right: 0; bottom: 0; width: var(--panel-w); }
  @media (orientation: portrait) {
    #setSheet { top: auto; left: 0; width: auto; height: var(--panel-h); }
  }
  #setSheet[hidden] { display: none; }
  #setSheet header button { min-height: 48px; padding: 10px 24px; }
  html.tv #setSheet, html.tv #devDialog, html.tv #diagDialog { display: none !important; }
  #setSheet .hint { margin: 10px 0 0; font-size: 14px; color: var(--site-muted); line-height: 1.4; }
  #setSheet .set-sec { padding: 4px 0 18px; border-bottom: 1px solid var(--site-line); }
  #setSheet .set-sec:last-child { border-bottom: 0; }
  #setSheet .tr-pick { padding: 4px 0 18px; border-bottom: 1px solid var(--site-line); }
  #setSheet .tr-pick h3 { margin: 18px 0 10px; }
  #setSheet .all-timing { padding-bottom: 18px; border-bottom: 1px solid var(--site-line); }
  #setSheet .news-open { margin-top: 0; }
  #setSheet .account { margin-top: 0; border-top: 0; }
  .sleep-pick { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  .sleep-pick button {
    min-height: 48px; border-radius: var(--site-radius-pill); background: var(--site-panel); color: var(--site-ink); font-weight: 600;
    padding: 8px 4px; line-height: 1.2; font-size: 14px; overflow-wrap: anywhere;
  }
  .sleep-pick button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .sleep-pick button:focus-visible, .set-plain:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  .set-plain {
    min-height: 48px; padding: 0 18px; background: var(--site-panel); color: var(--site-ink); font-weight: 500;
  }
  /* P5: the lyrics dim over the sleep timer's last minute */
  #ground, #screen, #trBar, #brkBar { transition: filter 1s linear; }
  html.sleep-dim #ground, html.sleep-dim #screen, html.sleep-dim #trBar, html.sleep-dim #brkBar { filter: brightness(0.4); transition: filter 60s linear; }
  @media (prefers-reduced-motion: reduce) {
    #ground, #screen, #trBar, #brkBar, html.sleep-dim #ground, html.sleep-dim #screen, html.sleep-dim #trBar, html.sleep-dim #brkBar { transition: none; }
  }
  html.tv.sleep-dim #ground, html.tv.sleep-dim #screen { filter: none; }

  /* P1: song position, between timing and Save (a row of its own on narrower windows; the layout is in index.html).
     A line that thickens while it is held, as in Apple's players; the knob shows under a pointer, a finger or the keyboard. */
  #hudSeek { grid-area: seek; flex: 1 1 auto; display: flex; align-items: center; gap: 10px; min-width: 0; }
  #hudSeek[hidden] { display: none; }
  #hudSeek .t { flex: none; min-width: 3.2em; font-size: 14px; font-variant-numeric: tabular-nums; color: var(--g-soft); }
  #hudSeek .t:first-child { text-align: right; }
  #seekRange {
    --track: linear-gradient(to right, var(--g-ink) var(--at, 0%), color-mix(in srgb, var(--g-ink) 30%, transparent) var(--at, 0%));
    -webkit-appearance: none; appearance: none; flex: 1 1 auto; min-width: 0; height: 44px; margin: 0; cursor: pointer;
    background: transparent; border-radius: 999px;
  }
  #seekRange::-webkit-slider-runnable-track { height: 7px; border-radius: 999px; background: var(--track); transition: height 160ms ease-out; }
  #seekRange::-moz-range-track { height: 7px; border-radius: 999px; background: var(--track); }
  #seekRange:active::-webkit-slider-runnable-track { height: 12px; }
  #seekRange:active::-moz-range-track { height: 12px; }
  #seekRange::-webkit-slider-thumb {
    -webkit-appearance: none; width: 20px; height: 20px; margin-top: -6.5px; border-radius: 50%; background: var(--g-ink);
    box-shadow: 0 1px 5px color-mix(in srgb, var(--site-ink) 45%, transparent); opacity: 0; transition: opacity 160ms ease-out;
  }
  #seekRange::-moz-range-thumb { width: 20px; height: 20px; border: 0; border-radius: 50%; background: var(--g-ink); opacity: 0; }
  #seekRange:active::-webkit-slider-thumb { margin-top: -4px; }
  #seekRange:is(:hover, :active, :focus-visible)::-webkit-slider-thumb { opacity: 1; }
  #seekRange:is(:hover, :active, :focus-visible)::-moz-range-thumb { opacity: 1; }
  #seekRange:focus-visible { outline: none; }   /* the ring goes round the knob */
  #seekRange:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--g-ink); outline-offset: 3px; }
  #seekRange:focus-visible::-moz-range-thumb { outline: 2px solid var(--g-ink); outline-offset: 3px; }
  @media (forced-colors: active) { #seekRange { -webkit-appearance: auto; appearance: auto; } }
  #hud #btnDevices { flex: none; width: 44px; padding: 0; background: var(--g-fill); }
  /* P6: shuffle and repeat either side of the playback buttons; inverted while on */
  #hud .transport .mode { width: 44px; height: 44px; }
  #hud .transport .mode svg { width: 23px; height: 23px; }
  #hud .transport .mode[aria-pressed="true"] { background: var(--g-ink); color: var(--g-on); }
  #btnRepeat { position: relative; }
  #btnRepeat .one { display: none; position: absolute; top: 6px; right: 7px; font-size: 10px; font-weight: 800; line-height: 1; }
  #btnRepeat[data-state="track"] .one { display: block; }

  /* P2 / P7 and F4: dialogs like the lyrics versions one */
  #devDialog, #diagDialog {
    width: min(560px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0;
    overflow: hidden; cursor: default;
  }
  #diagDialog { width: min(760px, calc(100vw - 32px)); }
  .dlg { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); }
  .dlg header {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; flex: none;   /* wraps: Diagnostics has two buttons, one was cut off on phones */
    padding: 10px 12px 10px 20px; border-bottom: 1px solid var(--site-line);
  }
  .dlg h2 { margin: 0; font-size: 22px; font-weight: 500; letter-spacing: -0.022em; line-height: 1.15; }
  .dlg header .acts { display: flex; gap: 8px; }
  .dlg header button { min-height: 48px; padding: 10px 20px; flex: none; }
  .dlg header button.ghost { background: var(--site-panel); color: var(--site-ink); }
  .dlg-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 12px 20px 18px; }
  .dev-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .dev-row {
    display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; min-height: 56px; text-align: left;
    padding: 10px 14px; border-radius: var(--site-radius-panel); background: var(--site-panel); color: var(--site-ink); font-size: 15px; font-weight: 400;
  }
  .dev-row strong { font-size: 16px; font-weight: 600; }
  .dev-row span { color: var(--site-muted); font-size: 14px; }
  .dev-row[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--site-lead); }
  .dev-row[aria-pressed="true"] span { color: var(--site-lead-ink); }
  .dev-row:disabled { opacity: 0.6; cursor: default; }
  .dev-row:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  .dev-vol { margin-top: 16px; }
  .dev-vol[hidden] { display: none; }
  .dev-vol label { display: flex; justify-content: space-between; font-size: 14px; font-weight: 600; color: var(--site-ink-2); }
  #volRange { width: 100%; height: 44px; margin: 4px 0 0; accent-color: var(--site-ink); }
  #diagText {
    margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.5 ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
    color: var(--site-ink-2); background: var(--site-panel); border-radius: var(--site-radius-panel); padding: 12px 14px; user-select: text;
  }
`;
function pbSetup() {
  const style = document.createElement('style');
  style.id = 'pbStyles'; style.textContent = PB_CSS;
  document.head.append(style);

  // F3: the gear in the dock, last of the panel buttons.
  const gear = document.createElement('button');
  gear.id = 'btnSettings'; gear.type = 'button'; gear.className = 'quiet';
  gear.setAttribute('aria-label', 'Settings'); gear.title = 'Settings';
  gear.setAttribute('aria-controls', 'setSheet'); gear.setAttribute('aria-expanded', 'false');
  gear.innerHTML = svg(ICON.gear);
  document.querySelector('#hud .dock-panels').append(gear);
  gear.addEventListener('click', (e) => { e.stopPropagation(); openSettings(); });

  const sheet = document.createElement('div');
  sheet.id = 'setSheet'; sheet.hidden = true;
  // Fixed markup; the moved sections below keep their own listeners.
  sheet.innerHTML = '<div class="sheet" role="dialog" aria-modal="false" aria-labelledby="setTitle">' +
    '<header><h2 id="setTitle">Settings</h2><button id="btnSetDone" type="button">Done</button></header>' +
    '<div class="sheet-body" id="setBody">' +
    '<section class="set-sec" aria-labelledby="sleepTitle">' +
    infoMark('h3', 'Sleep timer', 'sleepTip', 'Pauses Spotify when the time is up. The lyrics dim over the last minute.', 'sleepTitle') +
    '<div class="sleep-pick" role="group" aria-labelledby="sleepTitle">' +
    '<button type="button" data-sleep="off">Off</button><button type="button" data-sleep="15">15 min</button>' +
    '<button type="button" data-sleep="30">30 min</button><button type="button" data-sleep="60">60 min</button>' +
    '<button type="button" data-sleep="end">End of song</button></div><p class="hint" id="sleepHint"></p></section>' +
    '</div></div>';
  infoSet(sheet);
  $('findSheet').after(sheet);
  const body = $('setBody');
  limitSetup(body);   // limit.js: when Spotify's request limit ends
  // Moved from the Style panel: translation (translate.js), timing for all songs, What's new, the account.
  for (const sel of ['.tr-pick', '#panel-size .all-timing', '#panel-size .news-open', '#panel-size .account']) {
    const el = document.querySelector(sel);
    if (el) body.append(el);
  }
  const diag = document.createElement('section');
  diag.className = 'set-sec';
  diag.innerHTML = infoMark('h3', 'Something not working?', 'diagTip', 'Diagnostics shows what Lyrical can see, as a report you can copy and send. Your Spotify sign-in is never in it.') +
    '<button id="btnDiag" class="set-plain" type="button">Diagnostics</button>';
  infoSet(diag);
  body.append(diag);
  sheet.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'btnSetDone') closeSettings();
    else if (b.dataset.sleep) setSleep(b.dataset.sleep);
    else if (b.id === 'btnDiag') openDiag();
  });
  // P1 + P2: song position row with the Devices button at its end.
  const row = document.createElement('div');
  row.id = 'hudSeek'; row.hidden = true;
  row.innerHTML = '<span class="t" id="seekNow">0:00</span>' +
    '<input id="seekRange" type="range" min="0" max="1" step="1" value="0" aria-label="Song position">' +
    '<span class="t" id="seekLeft">-0:00</span>' +
    '<button id="btnDevices" class="quiet" type="button" aria-label="Devices" title="Devices" aria-haspopup="dialog">' + svg(ICON.speaker) + '</button>';
  document.querySelector('#hud .save-zone').before(row);
  const range = $('seekRange');
  range.addEventListener('input', () => {
    seek.dragging = true; seek.shownKey = '';
    seekFill();
    const at = Number(range.value), total = Number(range.max);
    $('seekNow').textContent = mmss(at * 1000);
    $('seekLeft').textContent = '-' + mmss((total - at) * 1000);
    showHud();   // keeps the dock up while the bar is dragged
  });
  range.addEventListener('change', () => {
    const to = Number(range.value) * 1000;
    seek.dragging = false; seek.shownKey = '';
    seekTo(to);
    showHud();
  });
  range.addEventListener('pointerdown', (e) => e.stopPropagation());
  $('btnDevices').addEventListener('click', () => { showHud(); openDevices(); });

  // P6: shuffle before Previous, repeat after Next.
  const sh = document.createElement('button');
  sh.id = 'btnShuffle'; sh.type = 'button'; sh.className = 'mode'; sh.setAttribute('aria-label', 'Shuffle'); sh.setAttribute('aria-pressed', 'false');
  sh.innerHTML = svg(ICON.shuffle);
  const rp = document.createElement('button');
  rp.id = 'btnRepeat'; rp.type = 'button'; rp.className = 'mode'; rp.dataset.state = 'off';
  rp.innerHTML = svg(ICON.repeat) + '<span class="one" aria-hidden="true">1</span>';
  $('btnPrev').before(sh);
  $('btnNext').after(rp);
  sh.addEventListener('click', () => { showHud(); toggleShuffle(); });
  rp.addEventListener('click', () => { showHud(); cycleRepeat(); });
  markPlayback();

  // P2 / P7: the devices dialog.
  const dd = document.createElement('dialog');
  dd.id = 'devDialog'; dd.setAttribute('aria-labelledby', 'devTitle');
  dd.innerHTML = '<div class="dlg"><header>' + infoMark('h2', 'Play on', 'devTip', 'A phone only shows here while its Spotify app is open.', 'devTitle') +
    '<div class="acts">' +
    '<button id="btnDevRefresh" class="ghost" type="button">Refresh</button><button id="btnDevClose" type="button" autofocus>Close</button></div></header>' +
    '<div class="dlg-body"><p id="devNote" class="q-note" aria-live="polite"></p><ul id="devList" class="dev-list"></ul>' +
    '<div class="dev-vol" id="devVolume" hidden><label for="volRange"><span>Volume</span><span id="volValue"></span></label>' +
    '<input id="volRange" type="range" min="0" max="100" step="1"></div><p id="devVolumeNote" class="q-note"></p></div></div>';
  infoSet(dd);
  document.body.append(dd);
  dd.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === dd) { dd.close(); return; }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'btnDevClose') dd.close();
    else if (b.id === 'btnDevRefresh') loadDevices();
    else if (b.classList.contains('dev-row')) moveTo(dev.list[Number(b.dataset.i)]);
  });
  $('volRange').addEventListener('input', () => { $('volValue').textContent = $('volRange').value + '%'; });
  $('volRange').addEventListener('change', () => setVolume(Number($('volRange').value)));
  dd.addEventListener('close', () => { dev.run++; });

  // F4: the diagnostics dialog.
  const dg = document.createElement('dialog');
  dg.id = 'diagDialog'; dg.setAttribute('aria-labelledby', 'diagTitle');
  dg.innerHTML = '<div class="dlg"><header><h2 id="diagTitle">Diagnostics</h2><div class="acts">' +
    '<button id="btnDiagCopy" class="ghost" type="button">Copy report</button><button id="btnDiagClose" type="button">Close</button></div></header>' +
    '<div class="dlg-body"><p id="diagCopyNote" class="q-note" aria-live="polite"></p><pre id="diagText"></pre></div></div>';
  document.body.append(dg);
  dg.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === dg) { dg.close(); return; }
    const b = e.target.closest('button');
    if (b?.id === 'btnDiagClose') dg.close();
    else if (b?.id === 'btnDiagCopy') copyDiag();
  });

  sleepMark();
}
pbSetup();

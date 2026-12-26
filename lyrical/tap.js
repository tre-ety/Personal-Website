/* Tap along (26 Dec 2026): someone taps as they hear each line start, and Lyrical works out how early or late the lyrics
   are for them, speaker delay and all, then fixes this song or every song. The sums are tapOffset() in timing.js.
   Opened from the timing in the dock and from Settings > Lyrics timing for all songs. Not on the TV view.
   Taps are kept as positions in the song, whatever the timing in use, so a change of timing meanwhile does not spoil them. */
'use strict';
const TAP_SAME_MS = 100;   // closer than this counts as in time: people do not tap more steadily than that
const TAP_CSS = `
  #tapDialog { width: min(520px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0; overflow: hidden; cursor: default; }
  #tapDialog .dlg-body { display: flex; flex-direction: column; gap: 14px; }
  #tapDialog p { margin: 0; }
  #taLine { min-height: 2.6em; font-size: 18px; line-height: 1.3; font-weight: 600; text-wrap: balance; overflow-wrap: anywhere; }
  #taLine span { display: block; font-size: 14px; font-weight: 500; color: var(--site-muted); }
  #taTap { min-height: clamp(96px, 24dvh, 180px); border-radius: 28px; font-size: 22px; font-weight: 600; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
  #taTap:active { transform: scale(0.98); }
  #taState { min-height: 2.8em; font-size: 16px; line-height: 1.4; color: var(--site-ink-2); }
  #tapDialog .row { display: flex; flex-wrap: wrap; gap: 8px; }
  #tapDialog .row button { flex: 1 1 auto; min-height: 48px; padding: 0 16px; background: var(--site-panel); color: var(--site-ink); font-weight: 500; }
  #tapDialog .row button.go:not(:disabled) { background: var(--site-ink); color: var(--site-bg); }
  #tapDialog .row button:disabled { opacity: 0.6; cursor: default; }
  @media (max-height: 480px) { #tapDialog .dlg-body { gap: 8px; padding-bottom: 12px; } #taState { min-height: 1.4em; } #taTap { min-height: 80px; } }
  @media (prefers-reduced-motion: reduce) { #taTap:active { transform: none; } }
`;
const along = { track: null, taps: [], last: 0, found: null };

function tapReset() { along.track = player.trackId; along.taps = []; along.found = null; tapDraw(); }
function tapNote(stamp) {
  const now = performance.now(), at = stamp > 0 && now - stamp < 1000 ? stamp : now;
  along.last = now;
  if (!player.playing) { togglePlay(); return; }
  if (player.lyrics.kind !== 'synced') return;
  if (along.track !== player.trackId) tapReset();
  along.taps.push(positionMs() - offsetMs - (now - at));
  if (along.taps.length > 24) along.taps.shift();
  along.found = tapOffset(along.taps, player.lyrics.lines, offsetMs);
  tapDraw();
}
const tapSeconds = (ms) => (Math.abs(ms) / 1000).toFixed(ms % 100 ? 2 : 1) + ' s';
// The line to listen for. It moves on partway through a line, so that it gives no hint of when the next one starts.
function tapLine() {
  const L = player.lyrics;
  if (L.kind !== 'synced') return '';
  const pos = positionMs(), i = currentIndex(L.lines, pos), here = L.lines[i], next = L.lines[i + 1];
  const from = here && next && pos - here.t < Math.min(1500, (next.t - here.t) * 0.4) ? i : i + 1;
  return L.lines.slice(Math.max(0, from)).find((l) => l.text)?.text || '';
}
function tapDraw() {
  const timed = player.lyrics.kind === 'synced', n = along.taps.length, found = along.found;
  const by = found === null ? 0 : clampOffset(found) - offsetMs, right = found !== null && Math.abs(by) < TAP_SAME_MS;
  const say = !player.trackId || !timed ? 'This needs a song with timed lyrics.'
    : found !== null ? (right ? 'The lyrics are in time.' : `The lyrics are ${tapSeconds(by)} ${by > 0 ? 'late' : 'early'}.`)
    : n === 0 ? 'Four taps are enough. More make it surer.'
    : n < TAPS_NEEDED ? `${n} of ${TAPS_NEEDED} taps.`
    : 'Your taps don’t match the lines yet. Keep going, or start again.';
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  set($('taState'), say);
  set($('taTap'), player.playing || !timed ? 'Tap' : 'Play');
  $('taTap').disabled = !timed;
  const line = timed ? tapLine() : '';
  $('taLine').hidden = !line;
  set($('taWords'), line);
  $('taSong').disabled = $('taAll').disabled = found === null || right;
  $('taAgain').disabled = n === 0;
}
function tapFix(all) {
  if (along.found === null || along.track !== player.trackId) return;
  const id = player.trackId, was = { song: trackOffset(id), all: baseOffsetMs }, by = clampOffset(along.found) - offsetMs;
  if (all) { baseOffsetMs = clampOffset(along.found - was.song); saveOffsets(); } else setTrackOffset(id, along.found - was.all);
  timingChanged();
  $('tapDialog').close();
  toast(`Lyrics now show ${tapSeconds(by)} ${by > 0 ? 'earlier' : 'later'}${all ? ' for all songs' : ''}.`, UNDO_MS);
  const undo = document.createElement('button');
  undo.type = 'button'; undo.textContent = 'Undo';
  undo.addEventListener('click', () => {
    clearTimeout(toastTimer); $('toast').hidden = true;
    if (all) { baseOffsetMs = was.all; saveOffsets(); } else setTrackOffset(id, was.song);
    timingChanged();
  });
  $('toast').append(' ', undo);
}
function tapOpen() {
  closeMorePanels(); hideHud();
  tapReset();
  $('tapDialog').showModal();
}

if (!TV) {
  const style = document.createElement('style');
  style.textContent = TAP_CSS;
  document.head.append(style);
  const d = document.createElement('dialog');
  d.id = 'tapDialog'; d.setAttribute('aria-labelledby', 'taTitle');
  d.innerHTML = '<div class="dlg"><header>' + infoMark('h2', 'Tap along', 'taTip',
    'Tap when you hear each line start. Go by your ears, because the words on screen may be what’s out of time. After four taps Lyrical works out how early or late they are, including any delay from your speaker.', 'taTitle') +
    '<button id="taClose" class="ghost" type="button">Close</button></header>' +
    '<div class="dlg-body"><p id="taLine"><span>Listen for</span><b id="taWords"></b></p>' +
    '<button id="taTap" type="button" autofocus aria-describedby="taState">Tap</button><p id="taState" aria-live="polite"></p>' +
    '<div class="row"><button id="taSong" class="go" type="button">Fix this song</button><button id="taAll" type="button">Fix all songs</button>' +
    '<button id="taAgain" type="button">Start again</button></div></div></div>';
  infoSet(d);
  document.body.append(d);
  // The tap counts from the moment the finger or key goes down, not when the click arrives.
  $('taTap').addEventListener('pointerdown', (e) => { if (e.isPrimary && e.button === 0) tapNote(e.timeStamp); });
  $('taTap').addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) tapNote(e.timeStamp);
  });
  d.addEventListener('keydown', (e) => e.stopPropagation());   // Space here is a tap, not play or pause
  d.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === d) { d.close(); return; }
    const id = e.target.closest('button')?.id;
    if (id === 'taClose') d.close();
    else if (id === 'taTap') { if (performance.now() - along.last > 700) tapNote(e.timeStamp); }   // a press from a screen reader
    else if (id === 'taSong' || id === 'taAll') tapFix(id === 'taAll');
    else if (id === 'taAgain') { tapReset(); $('taTap').focus({ preventScroll: true }); }
  });
  renderHooks.push(() => {
    if (!d.open) return;
    if (along.track !== player.trackId) tapReset(); else tapDraw();
  });
  for (const id of ['btnTapSong', 'btnTapAll']) $(id).addEventListener('click', (e) => { e.stopPropagation(); tapOpen(); });
}

// Lyrical to the Listening page (18 Dec 2026): counts the songs whose lyrics Jio has up most, for the "Lyrics I keep
// pulling up" list on /listening. Off on every device until /lyrical/#statskey=<key> has been opened there once (the
// key is the music Worker's LYRICAL_KEY secret; it lives in the address's #part, so it never reaches a server log or
// the offline copy). /lyrical/#statskey=off switches it off again.
// Once per play, after a song's lyrics (synced or plain) have been on screen for 30 seconds while it plays and the
// page is visible, this sends music.jiomiguelong.uk the Spotify track ID, when that play started and the song's
// length. Nothing else leaves the device: no lyric text, no song names, no device. The Worker looks names and covers
// up with its own Spotify app and drops a play another device already reported.
// Never counted: the TV (the phone counts while casting), Spotify private sessions (checked with Spotify just before
// sending; if that check fails, the play is not counted), local files, adverts, podcasts and songs without lyrics.
// Reads lyrical.js's page globals (player, TV, store, toast, spotify, positionMs, offsetMs, pagePath), so it loads
// after lyrical.js.
(() => {
  'use strict';
  const API = 'https://music.jiomiguelong.uk/lyrical/view';
  const STATS_KEY = 'lyricsScreen.statsKey';
  const NEED_MS = 30000;   // lyrics on screen this long, while the song plays, before a play counts
  const TICK_MS = 5000;
  const SPOTIFY_ID = /^[0-9A-Za-z]{22}$/;   // local files have a URI instead

  // #statskey=… stores the key on this device (or #statskey=off clears it), then leaves the address.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has('statskey')) {
    const k = (hash.get('statskey') || '').trim();
    let note = '';
    if (/^[A-Za-z0-9_-]{16,128}$/.test(k)) { store.set(STATS_KEY, k); note = 'Listening stats are on for this device'; }
    else if (k === '' || k.toLowerCase() === 'off') { store.del(STATS_KEY); note = 'Listening stats are off for this device'; }
    hash.delete('statskey');
    history.replaceState(null, '', pagePath() + location.search + (hash.toString() ? '#' + hash : ''));
    if (note) setTimeout(() => toast(note), 1500);
  }
  if (TV) return;

  let play = null;   // { id, shown (ms of lyrics on screen), top (furthest position seen), sent }
  let lastTick = performance.now();
  setInterval(tick, TICK_MS);

  function tick() {
    const now = performance.now(), dt = Math.min(now - lastTick, TICK_MS * 2);
    lastTick = now;
    const key = store.get(STATS_KEY);
    const id = player.trackId;
    if (!key || !id || !SPOTIFY_ID.test(id)) { play = null; return; }
    const pos = positionMs() - offsetMs;
    // A new play: another song, or the same one started again (repeat one, or skipped back to the start).
    if (!play || play.id !== id || (pos < 15000 && play.top > pos + 20000)) play = { id, shown: 0, top: pos, sent: false };
    play.top = Math.max(play.top, pos);
    const kind = player.lyrics && player.lyrics.kind;
    if (player.playing && !document.hidden && (kind === 'synced' || kind === 'plain')) play.shown += dt;
    if (!play.sent && play.shown >= NEED_MS) { play.sent = true; send(play.id, key); }
  }

  async function send(id, key) {
    try {
      // Spotify's playback state says whether the playing device is in a private session; count only on a clear no.
      const state = await spotify('GET', '/me/player');
      if (!state || !state.device || state.device.is_private_session !== false) return;
      if (player.trackId !== id) return;   // the song changed while asking
      const body = JSON.stringify({ key, id, start: Math.round(Date.now() - (positionMs() - offsetMs)), dur: player.durationMs || 0 });
      await fetch(API, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', keepalive: true });
    } catch { /* offline, signed out or the Worker is down: this play is not counted */ }
  }
})();

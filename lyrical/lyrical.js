// Lyrical: the lyrics screen's behaviour. Loaded by /lyrical/index.html as a classic script (not a module), so
// its functions are page globals, which the test scripts in _not-for-repo/lyrics-tests rely on. Kept in its own
// file so the Content Security Policy needs no 'unsafe-inline' for scripts.
'use strict';

/* ---------- Configuration ---------- */
// Jio's Spotify developer app. A Client ID is public by design (PKCE has no secret); in Development
// Mode only accounts listed under User Management in the Spotify dashboard can sign in with it.
const DEFAULT_CLIENT_ID = 'd30acb6acac8486c9efc2a7b7eae6253';
// Reading what plays, plus (12 Dec) controlling playback and the "Lyrics favourites" playlist. Tokens from
// before 12 Dec lack the newer scopes: the lyrics keep working and the controls offer "Reconnect Spotify".
// 19 Dec (backlog batch 5): Liked Songs and listening history. Sign-ins from before then lack these three; everything
// else keeps working, and saving to Liked Songs or opening History offers "Reconnect Spotify".
const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state ' +
  'playlist-read-private playlist-modify-private playlist-modify-public ' +
  'user-library-read user-library-modify user-read-recently-played';
const CONTROL_SCOPES = ['user-modify-playback-state', 'playlist-read-private', 'playlist-modify-private'];
const LIBRARY_SCOPES = ['user-library-read', 'user-library-modify', 'user-read-recently-played'];
/* How often Spotify is asked what is playing. Spotify allows an unpublished number of requests a day, and asking every 2 s
   all through each song used it up in a long day (98% of Lyrical's requests). 28 Dec 2026, Miguel's choice: every 2 s only
   while it matters, which is a song's first 20 s (half his skips, and the clock settling), its last seconds, and after a
   seek, a touch or an answer that disagrees with the clock. The lyrics run on Lyrical's own clock in between; only a skip,
   pause or seek made on another device shows later, by up to 6 s. */
const POLL_PLAYING_MS = 2000;     // while it matters
const POLL_STEADY_MS = 6000;      // the rest of a song
const POLL_SETTLE_MS = 20000;     // it matters this long after a song starts, moves or resumes, or the screen is touched
const POLL_PAUSED_MS = 5000;      // while paused
const POLL_IDLE_MS = 10000;       // nothing playing
const POLL_QUIET_MS = 15000;      // paused or nothing playing for POLL_QUIET_AFTER_MS, with no touch
const POLL_QUIET_AFTER_MS = 5 * 60000;
const HUD_TIMEOUT_MS = 5000;
// Offline lyrics (18 Dec): the lyrics of the last LYRICS_CACHE_MAX songs shown (about 1 MB) stay on the device, the
// songs played most kept longest, and the next LYRICS_AHEAD songs in the Spotify queue are fetched ahead, so bad or no
// signal does not leave the screen blank. Kept in localStorage (see cacheIndex), so the service worker is not involved.
const LYRICS_CACHE_MAX = 300;
const LYRICS_AHEAD = 3;
const LRCLIB_TIMEOUT_MS = 12000;  // weak signal can leave a request hanging for minutes; give up and try again later
const LYRICS_RETRY_MS = 30000;    // after three failed tries, try a song's lyrics again this often while it plays
/* Work other scripts do on every render() before the lyrics are drawn (foundations.js: the break countdown, which may
   shorten the lyrics area; playback.js: the dock's song position). Each is a function with no arguments. */
const renderHooks = [];
/* The last few things that went wrong (Spotify, LRCLIB, page errors), newest last, for Settings > Diagnostics. Only a
   short message and the time: never a token or a request body. */
const errorLog = [];
function noteError(where, err) {
  const msg = String(err?.message || err || '').slice(0, 200);
  errorLog.push({ at: Date.now(), where, msg: (err?.status ? err.status + ' ' : '') + msg });
  if (errorLog.length > 20) errorLog.shift();
}
const KEY = {
  clientId: 'lyricsScreen.clientId',
  tokens: 'lyricsScreen.tokens',
  verifier: 'lyricsScreen.pkceVerifier',
  state: 'lyricsScreen.oauthState',
  offset: 'lyricsScreen.offsetMs',   // lyrics timing for every song (Style > Size); before 18 Dec the only timing
  trackOffsets: 'lyricsScreen.trackOffsets',   // lyrics timing per song (18 Dec): { trackId: ms }, last changed last
  cache: 'lyricsScreen.lyricsCache',   // before 18 Dec: every song's lyrics in one entry (moved to the two below)
  lyrics: 'lyricsScreen.lyrics.',   // + song id: one song's lyrics (see cacheIndex)
  edits: 'lyricsScreen.edits',   // lyrics fixed by hand (20 Dec, edit.js): { song id: { synced, plain, name, ... } }
  lyricsIndex: 'lyricsScreen.lyricsIndex',   // { song id: when last fetched or shown }
  theme: 'lyricsScreen.theme',   // the old "Look", read once to carry it over
  style: 'lyricsScreen.style',
  font: 'lyricsScreen.font',
  scale: 'lyricsScreen.scale',
  favStyles: 'lyricsScreen.favStyles',   // favourites, oldest first
  favFonts: 'lyricsScreen.favFonts',
  colours: 'lyricsScreen.colourMode',   // 'text' (default: lyrics from the cover), 'cover' (background too) or 'style'
  albumCache: 'lyricsScreen.albumColours',   // palettes of the last 80 covers, by cover URL
  castApp: 'lyricsScreen.castAppId',   // a Cast App ID set on this device with ?castapp= (else CAST_APP_ID)
  tvTokens: 'lyricsScreen.tvTokens',   // phone or tablet: a copy of the TV's own Spotify sign-in (see Casting)
  tvSignInAt: 'lyricsScreen.tvSignInAt',   // when this device last sent the TV to sign in (stops a loop)
  findIndex: 'lyricsScreen.findIndex',   // Search favourites: the lyrics of every song in Lyrics favourites
};
// Casting (16 Dec): the App ID of Lyrical's Custom Receiver in the Google Cast SDK Developer Console (8 letters and
// numbers, registered by Jio on 17 Dec 2026 with the receiver URL https://jiomiguelong.uk/lyrical/tv/). Empty: no
// Cast button. While the app is unpublished it launches only on Cast devices registered for testing in that console.
// Opening /lyrical/?castapp=ABCD1234 once stores an App ID on that device without a code change (?castapp=off clears it).
const CAST_APP_ID = '0219BB00';
const CAST_NS = 'urn:x-cast:uk.jiomiguelong.lyrical';   // the channel the phone and the TV talk on (JSON messages)
// This page running on the TV, opened by the Cast app (/lyrical/tv/ forwards to /lyrical/?tv).
const TV = new URLSearchParams(location.search).has('tv');
// Casting state (see "Casting" below). Declared here because applyStyle() reads it while the page loads.
// Never call anything `cast` or `chrome` at the top level: the Google Cast libraries define those globals.
const casting = {
  ctx: null,             // phone: cast.framework.CastContext; TV: cast.framework.CastReceiverContext
  session: null,         // phone: the CastSession while connected to a TV
  state: 'none',         // phone: 'none' (no Cast library or no TV on the Wi-Fi), 'off', 'connecting', 'on'
  device: '',            // phone: the TV's name
  requestedAt: 0,        // phone: when the Cast button last opened the device list
  confirmUntil: 0,       // phone: a second tap on "On TV" before this time stops casting
  tvNeedsSignIn: false,  // phone: the TV said it has no working Spotify sign-in
  note: '',              // phone: the result of a TV sign-in, shown once the page is up
  loading: false,        // phone: the sender library has been asked for
  tvWaiting: true,       // TV: not polling Spotify (no sign-in yet, or signed out)
  idleSince: 0,          // TV: since when nothing has played
};

/* ---------- Small helpers ---------- */
const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
  json(k) { try { return JSON.parse(this.get(k)); } catch { return null; } },
};

function clientId() { return store.get(KEY.clientId) || DEFAULT_CLIENT_ID; }
let editingClientId = false;

// Spotify sends sign-ins back here. This must be exactly the redirect URI in the Spotify dashboard (app Client ID
// d30acb6a...). On 25 Dec 2026 that list held only https://jiomiguelong.uk/lyrical/, so the old /lyrics/ was refused
// ("redirect_uri: Not matching configuration") and no new device could sign in. /lyrics/ now only forwards old links.
const SPOTIFY_RETURN_PATH = '/lyrical/';
function redirectUri() { return location.origin + SPOTIFY_RETURN_PATH; }
// This page's own clean address (/lyrical/ and /lyrical/index.html are the same page).
function pagePath() { return location.pathname.replace(/index\.html$/, ''); }

/* ---------- Spotify sign-in (Authorization Code with PKCE, no server needed) ---------- */
function randomString(len) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}
function base64Url(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// forTv: a separate sign-in for the TV (see Casting); its state starts "tv." so the return knows where it belongs.
// 'qr': a separate sign-in for another screen (handover.js, 20 Dec); its state starts "qr.".
async function startSignIn(forTv = false) {
  const id = clientId();
  if (!id) return;
  const verifier = randomString(64);
  const state = (forTv === 'qr' ? 'qr.' : forTv ? 'tv.' : '') + randomString(16);
  store.set(KEY.verifier, verifier);
  store.set(KEY.state, state);
  const challenge = base64Url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const params = new URLSearchParams({
    client_id: id, response_type: 'code', redirect_uri: redirectUri(),
    scope: SCOPES, code_challenge_method: 'S256', code_challenge: challenge, state,
  });
  location.assign('https://accounts.spotify.com/authorize?' + params);
}

async function tokenRequest(body) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error_description || data.error || ('HTTP ' + res.status));
    err.code = data.error;
    throw err;
  }
  return data;
}
function tokenSet(data, previousRefresh, previousScope) {
  return {
    access: data.access_token,
    // Spotify may rotate the refresh token; keep the old one if none is returned.
    refresh: data.refresh_token || previousRefresh,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    scope: data.scope || previousScope || '',   // what Spotify actually granted (space-separated)
    savedAt: Date.now(),   // casting: of two copies of the TV's sign-in, the newer one wins
  };
}
function saveTokens(data, previousRefresh, previousScope) {
  const tokens = tokenSet(data, previousRefresh, previousScope);
  // Whose sign-in this is (account.js asks Spotify once). A renewed one keeps it; a new sign-in starts without it.
  const before = previousRefresh ? store.json(KEY.tokens) : null;
  if (before?.user) { tokens.user = before.user; tokens.name = before.name; }
  store.set(KEY.tokens, JSON.stringify(tokens));
  // On the TV: Spotify has just replaced the refresh token, so the phone's copy must be replaced too.
  if (TV) tvSend({ type: 'tokens', tokens });
  return tokens;
}
async function handleCallback() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return false;
  history.replaceState(null, '', pagePath());
  const forTv = (q.get('state') || '').startsWith('tv.');
  const forQr = (q.get('state') || '').startsWith('qr.');
  // Another screen's sign-in (handover.js) stays in this tab until handover.js locks it and sends it on.
  const toScreen = (k, v) => { try { sessionStorage.setItem('lyricsScreen.' + k, v); } catch { /* not kept */ } window.hoAfterSignIn?.(); };
  try {
    if (q.get('error')) throw new Error('Spotify sign-in was cancelled or refused (' + q.get('error') + ').');
    if (q.get('state') !== store.get(KEY.state)) throw new Error('Sign-in check failed (state mismatch). Please try again.');
    const data = await tokenRequest({
      grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(),
      client_id: clientId(), code_verifier: store.get(KEY.verifier),
    });
    store.del(KEY.verifier); store.del(KEY.state);
    // The TV's own sign-in is kept for the TV only; this device's sign-in is untouched.
    if (forTv) { store.set(KEY.tvTokens, JSON.stringify(tokenSet(data))); casting.note = 'tv-ok'; return true; }
    if (forQr) { toScreen('handTokens', JSON.stringify(tokenSet(data))); return true; }
    saveTokens(data);
    return true;
  } catch (err) {
    if (forQr) { toScreen('handFailed', err.message); return false; }   // this device's own sign-in is not touched
    if (!forTv) throw err;
    // A failed TV sign-in must not sign this device out: say so once the page is up instead.
    casting.note = 'The TV could not connect to Spotify: ' + err.message;
    return false;
  }
}

let refreshing = null;
async function accessToken(forceRefresh = false) {
  const tokens = store.json(KEY.tokens);
  if (!tokens) throw Object.assign(new Error('Not signed in'), { code: 'signed_out' });
  if (!forceRefresh && Date.now() < tokens.expiresAt - 60000) return tokens.access;
  if (!refreshing) {
    refreshing = tokenRequest({
      grant_type: 'refresh_token', refresh_token: tokens.refresh, client_id: clientId(),
    }).then((data) => saveTokens(data, tokens.refresh, tokens.scope).access)
      .catch((err) => {
        if (err.code === 'invalid_grant' || err.code === 'invalid_client') {
          store.del(KEY.tokens);
          err.code = 'signed_out';
        }
        throw err;
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

/* ---------- Spotify: what's playing ---------- */
async function fetchNowPlaying(retried = false) {
  limitGate('/me/player/currently-playing');   // limit.js: not while Spotify's request limit is used up
  const token = await accessToken();
  const sentAt = performance.now();
  const res = await fetch('https://api.spotify.com/v1/me/player/currently-playing?market=from_token', {
    headers: { Authorization: 'Bearer ' + token },
  });
  const receivedAt = performance.now();
  if (res.status === 401 && !retried) { await accessToken(true); return fetchNowPlaying(true); }
  if (res.status === 429) throw limitHit('/me/player/currently-playing', res, await res.json().catch(() => null));
  limitClear('now');
  if (res.status === 204) return { nothing: true };
  if (res.status === 403) {
    throw Object.assign(new Error('Spotify refused access (403). Check the app owner has Premium and that your account is listed under User Management in the Spotify developer dashboard.'), { code: 'forbidden' });
  }
  if (!res.ok) throw new Error('Spotify error ' + res.status);
  const data = await res.json();
  // Treat the progress value as true at the midpoint of the request.
  return { data, sentAt, receivedAt, sampledAt: (sentAt + receivedAt) / 2 };
}

/* ---------- Lyrics (LRCLIB) ---------- */
function cleanTitle(title) {
  return title
    .replace(/\s*[([](?:feat\.?|ft\.?|with)\s[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+.*(?:remaster|version|edit|live|mono|stereo|mix|demo|acoustic).*$/i, '')
    .trim();
}
const WORD_TAG = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;
const WORD_TAG_TIME = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/g;
/* Section labels (19 Dec, backlog L4): "[Chorus]", "(Verse 2)", "Bridge:", "[Hook: Drake]" are not sung, so they are not
   shown. A synced line keeps its time with no words (it shows as a pause); a plain one is left out. Only lines that are
   a label and nothing else, in brackets or ending in a colon, so a sung line such as "Hook me up" stays. */
const SECTION_WORDS = '(?:intro|verse|pre[- ]?chorus|chorus|post[- ]?chorus|hook|pre[- ]?hook|bridge|refrain|outro|interlude|breakdown|instrumental|drop|skit|spoken|rap|part|coro|estribillo|puente|ritornello|couplet|refrain)';
const SECTION_TAIL = '(?:\\s*\\d+|\\s*x\\s?\\d)?';   // "Verse 2", "Chorus x2"
const SECTION_LABEL = new RegExp('^(?:[\\[(]\\s*' + SECTION_WORDS + SECTION_TAIL + '(?:\\s*[-–:][^\\])]*)?\\s*[\\])]|' +
  SECTION_WORDS + SECTION_TAIL + '(?:\\s*[-–][^:]*)?:)$', 'i');
const isSectionLabel = (text) => text.length <= 60 && SECTION_LABEL.test(text);
const lrcMs = (m, sec) => (parseInt(m, 10) * 60 + parseFloat(sec.replace(':', '.'))) * 1000;
/* Real word timing (20 Dec, backlog L3). Word-timed ("enhanced") LRC puts a time before each word:
   "[00:12.00]<00:12.00>Hold <00:12.40>me <00:12.90>close<00:13.60>". LRCLIB's word-synced Lyricsfiles are turned into
   that form when they are kept (keepRecord), so every song with word times arrives here the same way. The words come
   back in the same order and spelling as the line's text split on spaces, each with its start (song ms) or null, and
   the time the last word ends (a time tag with nothing after it), or null. A time inside a word (by syllable) keeps the
   word's first time. */
function wordTimes(body) {
  const parts = [];
  let last = 0, at = null;
  for (const m of body.matchAll(WORD_TAG_TIME)) {
    parts.push([at, body.slice(last, m.index)]);
    at = lrcMs(m[1], m[2]); last = m.index + m[0].length;
  }
  parts.push([at, body.slice(last)]);
  const words = [];
  let cur = null, end = null;
  for (const [t, seg] of parts) {
    if (!seg.trim()) { if (t !== null && words.length) end = t; if (seg) cur = null; continue; }
    let fresh = true;
    for (const r of seg.match(/\s+|\S+/g)) {
      if (/^\s/.test(r)) { cur = null; continue; }
      if (cur) cur.w += r;
      else { cur = { w: r, s: fresh ? t : null }; words.push(cur); }
      fresh = false;
    }
    end = null;
  }
  return { words, end };
}
/* The line's word starts (song ms, one per word of `text`) and the end of its last word, when the times fit the text:
   the same words, at least half of them timed, in order. Untimed words between two timed ones share the gap by their
   letters. Otherwise null, and the styles use an estimate (wordTimings). */
function lineWords(body, text, t) {
  if (!WORD_TAG.test(body)) return null;
  WORD_TAG.lastIndex = 0;
  const { words, end } = wordTimes(body);
  const want = text.split(/\s+/).filter(Boolean);
  if (!want.length || words.length !== want.length || words.some((w, i) => w.w !== want[i])) return null;
  if (words.filter((w) => w.s !== null).length * 2 < words.length) return null;
  const s = words.map((w) => w.s);
  const first = s.find((x) => x !== null);
  if (first < t - 1000 || first > t + 10000) return null;   // times for another line, or another copy of this one
  if (s[0] === null) s[0] = t;
  for (let i = 1; i < s.length; i++) {
    if (s[i] !== null) { if (s[i] < s[i - 1]) return null; continue; }
    let j = i; while (j < s.length && s[j] === null) j++;
    const to = j < s.length ? s[j] : (end ?? s[i - 1] + 400 * (j - i + 1));
    const letters = words.slice(i - 1, j).reduce((n, w) => n + w.w.length + 1, 0);
    let acc = words[i - 1].w.length + 1;
    for (let k = i; k < j; k++) { s[k] = s[i - 1] + ((to - s[i - 1]) * acc) / letters; acc += words[k].w.length + 1; }
    i = j - 1;
  }
  return { ws: s, we: end !== null && end > s[s.length - 1] ? end : null };
}
function parseLrc(lrc) {
  const lines = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    // Word times, <00:12.34>, are taken out of the text (19 Dec) and kept as the line's word timing (20 Dec, L3).
    const body = raw.replace(/\[[^\]]*\]/g, '');
    let text = body.replace(WORD_TAG, '').replace(/\s{2,}/g, ' ').trim();
    if (isSectionLabel(text)) text = '';
    for (const m of stamps) {
      const t = lrcMs(m[1], m[2]);
      const line = { t, text };
      // only for the line's first time: a repeated line ([00:12.00][00:40.00]) has word times for one of them at most
      const timed = text && m === stamps[0] ? lineWords(body, text, t) : null;
      if (timed) { line.ws = timed.ws; line.we = timed.we; }
      lines.push(line);
    }
  }
  return lines.sort((a, b) => a.t - b.t);
}
function toLyrics(record) {
  if (!record) return { kind: 'none' };
  if (record.instrumental) return { kind: 'instrumental' };
  if (record.syncedLyrics) {
    const lines = parseLrc(record.syncedLyrics);
    if (lines.length) return { kind: 'synced', lines };
  }
  if (record.plainLyrics) {
    const lines = record.plainLyrics.split(/\r?\n/).map((s) => s.replace(WORD_TAG, '').replace(/\s{2,}/g, ' ').trim()).filter((s) => s && !isSectionLabel(s)).map((text) => ({ text }));
    if (lines.length) return { kind: 'plain', lines };
  }
  return { kind: 'none' };
}
async function lrclib(path, params) {
  const signal = AbortSignal.timeout ? AbortSignal.timeout(LRCLIB_TIMEOUT_MS) : undefined;
  const res = await fetch('https://lrclib.net/api/' + path + '?' + new URLSearchParams(params), { signal });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('LRCLIB error ' + res.status);
  return res.json();
}
/* The lyrics cache (18 Dec): one localStorage entry per song, KEY.lyrics + id = { record, at }. record is what
   toLyrics() reads (null: LRCLIB has none), at is when it was fetched. KEY.lyricsIndex = { id: when last fetched or
   shown } decides which go first once LYRICS_CACHE_MAX songs are kept. Saving one song is about 4 KB of work; the old
   single entry (KEY.cache, moved over on first use) had to be rewritten whole, which for 300 songs (about 1 MB) took
   about 60 ms on a slow CPU, enough to make a line late. */
function cacheIndex() {
  const index = store.json(KEY.lyricsIndex);
  if (index) return index;
  // First use, or the index was lost: list the songs already on the device, then move the old single entry over.
  const fresh = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(KEY.lyrics)) fresh[k.slice(KEY.lyrics.length)] = store.json(k)?.at || 0;
    }
  } catch { return fresh; /* no storage */ }
  const old = store.json(KEY.cache);
  if (old) {
    for (const [id, entry] of Object.entries(old)) {
      if (id in fresh || !entry) continue;
      store.set(KEY.lyrics + id, JSON.stringify({ record: entry.record, at: entry.at }));
      fresh[id] = entry.at;
    }
    store.del(KEY.cache);
  }
  cacheSave(KEY.lyricsIndex, JSON.stringify(fresh), fresh);
  return fresh;
}
// touch: the song is being shown, so it counts as recent (the look-ahead only checks, so it does not).
function cacheGet(id, touch = true) {
  const index = cacheIndex();
  const hit = store.json(KEY.lyrics + id);
  if (!hit) return undefined;
  // Re-check songs that had no lyrics once a day, in case someone has added them to LRCLIB.
  if (hit.record === null && Date.now() - hit.at > 86400000) return undefined;
  // Stamped at most once an hour, so a song on repeat does not rewrite the index each time.
  if (touch && hit.record && Date.now() - (index[id] || 0) > 3600000) {
    index[id] = Date.now();
    cacheSave(KEY.lyricsIndex, JSON.stringify(index), index, id);
  }
  return hit;
}
function cachePut(id, record) {
  const index = cacheIndex();
  index[id] = Date.now();
  const extra = Object.keys(index).length - LYRICS_CACHE_MAX;
  if (extra > 0) cacheDrop(index, extra, id);
  if (!cacheSave(KEY.lyrics + id, JSON.stringify({ record, at: Date.now() }), index, id)) delete index[id];
  cacheSave(KEY.lyricsIndex, JSON.stringify(index), index, id);
}
// Drops the n least recent songs (never keep).
function cacheDrop(index, n, keep) {
  Object.keys(index).filter((k) => k !== keep).sort((a, b) => index[a] - index[b]).slice(0, n)
    .forEach((k) => { delete index[k]; store.del(KEY.lyrics + k); });
}
// If the browser's storage is full, drop the least recent half of the songs and try again, so new lyrics are still kept.
function cacheSave(key, value, index, keep) {
  for (let tries = 0; tries < 4; tries++) {
    try { localStorage.setItem(key, value); return true; } catch { /* full, or no storage */ }
    if (Object.keys(index).length < 2) return false;
    cacheDrop(index, Math.ceil(Object.keys(index).length / 2), keep);
    if (key === KEY.lyricsIndex) value = JSON.stringify(index);
  }
  return false;
}
// Change Client ID (a different Spotify app or account): forget every saved song.
function cacheClear() {
  for (const id of Object.keys(cacheIndex())) store.del(KEY.lyrics + id);
  store.del(KEY.lyricsIndex); store.del(KEY.cache);
}
const lyricsAhead = new Map();   // song id -> the look-ahead's fetch under way (see prefetchUpcoming)
async function findLyrics(item, touch = true) {
  // Lyrics fixed or timed by hand on this device (20 Dec, backlog L9/L10, edit.js) come first, whatever LRCLIB has.
  const edited = editedRecord(item.id);
  if (edited) return toLyrics(edited);
  const cached = cacheGet(item.id, touch);
  if (cached) { if (touch) checkAgain(item, cached); return toLyrics(cached.record); }
  // The look-ahead may be fetching this song already: wait for it rather than ask LRCLIB twice.
  const ahead = lyricsAhead.get(item.id);
  if (ahead) {
    await ahead.catch(() => {});
    const got = cacheGet(item.id, touch);
    if (got) return toLyrics(got.record);
  }
  let record = await lookupLyrics(item);
  // The look-ahead has time to find word times before the song starts. A song already playing shows its lines at once,
  // and the word times follow (checkAgain).
  if (!touch) record = await addWords(item, record).catch(() => record);
  // Cache misses too (as null) so a song without lyrics isn't searched again on every poll.
  cachePut(item.id, record);
  if (touch) checkAgain(item, { record, at: 0 }, true);
  return toLyrics(record);
}
/* L9 (20 Dec): lyrics fixed by hand, kept by edit.js under KEY.edits = { song id: { synced, plain, ... } }. Read here,
   not in edit.js, so the first song of a visit finds its fix even if Spotify answers before edit.js has loaded. */
function editedRecord(id) {
  const e = id ? store.json(KEY.edits)?.[id] : null;
  if (!e || typeof e !== 'object') return null;
  const synced = typeof e.synced === 'string' && e.synced.length < 200000 ? e.synced : null;
  const plain = typeof e.plain === 'string' && e.plain.length < 200000 ? e.plain : null;
  return synced || plain ? { instrumental: false, syncedLyrics: synced, plainLyrics: synced ? null : plain, ws: 0, edited: true } : null;
}
/* Word times come from LRCLIB's Lyricsfile for the song or, when it has none, from another version of the same recording
   that does (timing.js withWordTimes; one search). A song timed by hand keeps its lines where they were, or that timing
   would no longer fit. A version picked by hand (Up next > Other versions) is used exactly as it is. */
async function addWords(item, record) {
  if (!record?.syncedLyrics || record.ws || window.lyricsPicked?.(item.id)) return record;
  return keepPlace(item, record, withWordTimes(record, await lyricsSearch(item), item.duration_ms) || record);
}
const keepPlace = (item, old, fresh) => (trackOffset(item.id) ? inPlaceOf(old, fresh) : fresh);
/* Saved lyrics are looked up again in the background as the song plays, in case LRCLIB has something better by now
   (26 Dec; before, a copy without word times was never checked again): lyrics where there were none, line times where there
   was only text, or word times. Every CHECK_AGAIN_MS until the copy has word times, and once for every copy saved
   before CHECKS_SINCE, when their last word's end began to be kept. Better lyrics show at once; if there is nothing better
   the copy stays as it is. A fix made by hand meanwhile (edit.js) is left alone. fetched: the record has only just come
   from LRCLIB, so only its word times are looked for. */
const CHECK_AGAIN_MS = 14 * 86400000;
const CHECKS_SINCE = Date.UTC(2026, 11, 26, 1, 30);
const WORDS_SINCE = Date.UTC(2026, 11, 29, 21);   // and a copy without word times saved before this: more versions count as the same song since
const checkedAgain = new Set();
function checkAgain(item, { record, at }, fetched = false) {
  const due = fetched ? record?.syncedLyrics && !record.ws : at < CHECKS_SINCE || (!record?.ws && (Date.now() - at > CHECK_AGAIN_MS || at < WORDS_SINCE));
  if (!due || record?.instrumental || checkedAgain.has(item.id) || navigator.onLine === false) return;
  checkedAgain.add(item.id);
  (async () => {
    // the first song of a visit can get here before foundations.js has loaded (applyRecord, lyricsPicked)
    if (document.readyState === 'loading') await new Promise((go) => document.addEventListener('DOMContentLoaded', go, { once: true }));
    const picked = window.lyricsPicked?.(item.id);
    const found = keepPlace(item, record, fetched ? record : await lookupLyrics(item));
    const fresh = await addWords(item, found);
    if (editedRecord(item.id) || window.lyricsPicked?.(item.id) !== picked) return;   // changed by hand meanwhile
    const level = (r) => (!r ? 0 : r.syncedLyrics ? (r.ws ? 3 : 2) : 1);
    const better = level(fresh) > level(record) || (level(fresh) === 3 && fresh.syncedLyrics !== record.syncedLyrics);
    if (better) applyRecord(item, fresh);
    else if (!fetched) cachePut(item.id, record);   // checked today
  })().catch(() => { checkedAgain.delete(item.id); });
}
const lyricsSearch = async (item) => (await lrclib('search', { track_name: cleanTitle(item.name), artist_name: item.artists?.[0]?.name || '' })) || [];
// The LRCLIB lookup alone, with no cache: the record kept (see below), or null when LRCLIB has nothing for the song.
// Also used by Search favourites, which keeps its own copy of the lyrics.
async function lookupLyrics(item) {
  // A version chosen by hand in Up next > Other versions (foundations.js, 19 Dec): its LRCLIB id, or 0 for "no lyrics".
  const picked = window.lyricsPicked?.(item.id);
  if (picked === 0) return null;
  if (picked) {
    const chosen = await lrclib('get/' + picked, {});
    if (chosen) return keepRecord(chosen);   // gone from LRCLIB (404): back to the automatic match below
  }
  const artist = item.artists?.[0]?.name || '';
  const album = item.album?.name || '';
  const duration = Math.round(item.duration_ms / 1000);
  const titles = [...new Set([item.name, cleanTitle(item.name)])];

  let record = null;
  for (const title of titles) {
    record = await lrclib('get', { track_name: title, artist_name: artist, album_name: album, duration });
    if (record) break;
  }
  if (!record || (!record.syncedLyrics && !record.instrumental)) {
    // Nothing, or only the text: search, then keep only results within a few seconds of the track length. Timed ones
    // first, then the nearest in length (a second's difference counts less than word times).
    let results = [];
    try { results = await lyricsSearch(item); } catch (err) { if (!record) throw err; }
    const off = (r) => Math.abs((r.duration || 0) - item.duration_ms / 1000) - (r.hasWordSync ? 1 : 0);
    const close = results.filter((r) => Math.abs((r.duration || 0) - duration) <= 4).sort((a, b) => off(a) - off(b));
    record = close.find((r) => r.syncedLyrics) || record || close.find((r) => r.plainLyrics || r.instrumental) || null;
  }
  return keepRecord(record);
}
// Keep only what toLyrics() uses: the timed lyrics, or the plain text when there are none that parse. A Lyricsfile with
// word times (LRCLIB's hasWordSync, 20 Dec L3) is kept as word-timed LRC instead of the line-timed copy. ws: 1 when the
// kept lyrics have word times, 0 when not (see checkAgain).
function keepRecord(record) {
  if (!record) return null;
  let synced = record.syncedLyrics && parseLrc(record.syncedLyrics).length ? record.syncedLyrics : null;
  if (record.hasWordSync && typeof record.lyricsfile === 'string') {
    const lrc = lyricsfileLrc(record.lyricsfile);
    if (lrc && parseLrc(lrc).some((l) => l.ws)) synced = lrc;
  }
  const ws = synced && parseLrc(synced).some((l) => l.ws) ? 1 : 0;
  return { instrumental: !!record.instrumental, syncedLyrics: synced, plainLyrics: synced ? null : record.plainLyrics || null, ws };
}
/* Lyricsfile (LRCLIB's YAML lyrics format, github.com/tranxuanthang/lyricsfile) to word-timed LRC. Reads only what it
   needs: lines[].start_ms, end_ms and lines[].words[] {text, start_ms, end_ms} (a word's text keeps its trailing space).
   The last word nearly always has no end of its own (99 of 100 lines, 26 Dec), so it is held until the line's end.
   Anything it can't read gives null, and the line-timed copy is used. */
function lyricsfileLrc(yaml) {
  let doc;
  try { doc = miniYaml(yaml); } catch { return null; }
  const lines = Array.isArray(doc?.lines) ? doc.lines : null;
  if (!lines?.length) return null;
  const stamp = (ms) => {
    const t = Math.max(0, Math.round(Number(ms) / 10)), m = Math.floor(t / 6000), sec = (t % 6000) / 100;
    return String(m).padStart(2, '0') + ':' + sec.toFixed(2).padStart(5, '0');
  };
  const clean = (x) => String(x ?? '').replace(/[\r\n<>\[\]]/g, ' ');
  const out = [];
  for (const ln of lines) {
    if (!ln || !Number.isFinite(Number(ln.start_ms))) continue;
    const words = Array.isArray(ln.words) ? ln.words.filter((w) => w && Number.isFinite(Number(w.start_ms))) : [];
    if (!words.length) { out.push(`[${stamp(ln.start_ms)}]${clean(ln.text)}`); continue; }
    const last = words[words.length - 1], held = Number(last.end_ms ?? NaN), lineEnd = Number(ln.end_ms ?? NaN);
    const end = Number.isFinite(held) ? held : lineEnd >= Number(last.start_ms) + 150 ? lineEnd : null;
    out.push(`[${stamp(ln.start_ms)}]` + words.map((w) => `<${stamp(w.start_ms)}>${clean(w.text)}`).join('') +
      (end !== null ? `<${stamp(end)}>` : ''));
  }
  return out.length ? out.join('\n') : null;
}
/* A small YAML reader for Lyricsfiles: block mappings and lists, quoted and plain scalars, | and > text blocks, # comments.
   Not a general YAML parser (no anchors, flow collections beyond [] and {}, or multi-document files). */
function miniYaml(src) {
  const rows = src.replace(/\t/g, '  ').split(/\r?\n/).map((raw) => ({ ind: raw.length - raw.trimStart().length, text: raw.trim(), raw }));
  let i = 0;
  const skip = () => { while (i < rows.length && (!rows[i].text || rows[i].text.startsWith('#') || rows[i].text === '---')) i++; };
  const scalar = (v) => {
    v = v.trim();
    if (v.startsWith("'")) { const e = v.lastIndexOf("'"); return v.slice(1, e > 0 ? e : undefined).replace(/''/g, "'"); }
    if (v.startsWith('"')) { const e = v.lastIndexOf('"'); try { return JSON.parse(v.slice(0, e + 1)); } catch { return v.slice(1, e); } }
    v = v.replace(/\s+#.*$/, '');
    if (v === '' || v === '~' || v === 'null') return null;
    if (v === '[]') return [];
    if (v === '{}') return {};
    if (v === 'true' || v === 'false') return v === 'true';
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    return v;
  };
  const block = (ind) => {   // the indented lines after "key: |"
    const out = [];
    while (i < rows.length && (!rows[i].text || rows[i].ind > ind)) { out.push(rows[i].raw); i++; }
    const cut = Math.min(...out.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
    return out.map((l) => l.slice(cut)).join('\n').replace(/\s+$/, '');
  };
  const keyValue = (text) => { const m = /^((?:'[^']*'|"[^"]*"|[^:#])+?)\s*:(?:\s+(.*)|$)/.exec(text); return m ? [scalar(m[1]), m[2] ?? ''] : null; };
  function node(ind) {
    skip();
    if (i >= rows.length || rows[i].ind < ind) return null;
    return rows[i].text.startsWith('- ') || rows[i].text === '-' ? list(rows[i].ind) : map(rows[i].ind);
  }
  function value(rest, ind) {
    if (rest === '|' || rest === '|-' || rest === '>' || rest === '>-') return block(ind);
    if (rest.trim() === '') { skip(); return i < rows.length && rows[i].ind > ind ? node(rows[i].ind) : (i < rows.length && rows[i].ind === ind && rows[i].text.startsWith('- ') ? list(ind) : null); }
    return scalar(rest);
  }
  function map(ind) {
    const obj = {};
    while (true) {
      skip();
      if (i >= rows.length || rows[i].ind !== ind || rows[i].text.startsWith('- ')) return obj;
      const kv = keyValue(rows[i].text);
      if (!kv) throw new Error('yaml');
      i++;
      obj[kv[0]] = value(kv[1], ind);
    }
  }
  function list(ind) {
    const arr = [];
    while (true) {
      skip();
      if (i >= rows.length || rows[i].ind !== ind || !(rows[i].text.startsWith('- ') || rows[i].text === '-')) return arr;
      const rest = rows[i].text.slice(1).trimStart();
      const kv = keyValue(rest);
      if (kv && !/^['"]/.test(rest)) {
        // "- key: value" starts a mapping whose keys sit two spaces in
        const inner = ind + (rows[i].text.length - rest.length);
        rows[i] = { ind: inner, text: rest, raw: ' '.repeat(inner) + rest };
        arr.push(map(inner));
      } else { i++; arr.push(rest ? scalar(rest) : node(ind + 1)); }
    }
  }
  return node(0);
}

/* ---------- Playback clock ---------- */
const player = {
  trackId: null, item: null, playing: false,
  progressMs: 0, sampledAt: 0, durationMs: 0,
  lyrics: { kind: 'loading' },
  lyricsLoading: false, lyricsAttempts: 0,
  lyricsTriedAt: 0,      // when the lyrics were last asked for (after three failures, tried again every LYRICS_RETRY_MS)
  idleMessage: '',       // shown when there is no track: nothing playing, an advert, a podcast, or a Spotify refusal
  clockGen: 0,           // bumped whenever the playback clock is re-anchored
};
/* Lyrics timing (18 Dec; Jio asked for a nudge per song that is remembered). Two parts, added together:
   - baseOffsetMs, for every song: a speaker that plays late (Bluetooth adds 100-300 ms). Style > Size, "All songs".
   - trackOffsets[trackId], for one song whose lyrics file is timed early or late: the dock's Earlier and Later. Kept
     per song on this device (the newest TRACK_OFFSETS_MAX), so the song is in time again the next time it plays.
   offsetMs is the sum for the song playing now; everything that keeps time reads offsetMs, never the parts. A larger
   offset shows each line earlier (position = progress + offset). */
const OFFSET_LIMIT_MS = 30000;
const TRACK_OFFSETS_MAX = 300;
const clampOffset = (ms) => Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, Math.round((Number(ms) || 0) / 50) * 50));
// A clean copy of a stored or received { trackId: ms } map: no prototype (so "__proto__" is just a key), only
// sensible ids and non-zero times, at most TRACK_OFFSETS_MAX entries (the last ones, which are the newest).
function readTrackOffsets(obj) {
  const out = Object.create(null);
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  const entries = Object.keys(obj).filter((id) => id && id.length <= 512).map((id) => [id, clampOffset(obj[id])]).filter(([, ms]) => ms);
  for (const [id, ms] of entries.slice(-TRACK_OFFSETS_MAX)) out[id] = ms;
  return out;
}
let baseOffsetMs = clampOffset(store.get(KEY.offset));
let trackOffsets = readTrackOffsets(store.json(KEY.trackOffsets));
const trackOffset = (id = player.trackId) => (id && Object.prototype.hasOwnProperty.call(trackOffsets, id) ? trackOffsets[id] : 0);
let offsetMs = 0;
// Recalculate offsetMs for the song playing now (after a track change or a timing change). True if it changed.
function refreshOffset() {
  const next = clampOffset(baseOffsetMs + trackOffset());
  if (next === offsetMs) return false;
  offsetMs = next;
  return true;
}
refreshOffset();
function saveOffsets() {
  store.set(KEY.offset, String(baseOffsetMs));
  if (Object.keys(trackOffsets).length) store.set(KEY.trackOffsets, JSON.stringify(trackOffsets)); else store.del(KEY.trackOffsets);
}
function setTrackOffset(id, ms) {
  ms = clampOffset(ms);
  delete trackOffsets[id];   // set again below, so it moves to the end (newest)
  if (ms) trackOffsets[id] = ms;
  const ids = Object.keys(trackOffsets);
  for (const old of ids.slice(0, Math.max(0, ids.length - TRACK_OFFSETS_MAX))) delete trackOffsets[old];
  saveOffsets();
}

function positionMs() {
  const elapsed = player.playing ? performance.now() - player.sampledAt : 0;
  return player.progressMs + elapsed + offsetMs;
}
/* The song clock. Spotify read progress_ms at some moment between sending our request and our receiving the
   answer, so each answer says the song started (on the performance.now() clock) at about
   mid - progress, give or take half the round trip. Spotify's progress_ms is itself an estimate (the server
   extrapolates from the playing device's last report), so answers carry their own jitter of tens of ms and now
   and then an out-of-date value hundreds of ms behind. So the clock does not trust any one answer:
   - while the same song plays on, it keeps the last few answers and uses the start most of them agree on
     (see clockStart; one noisy or slow answer cannot move it);
   - an answer that puts the song more than OUTLIER_MS further on is a skip forward, believed at once (stale
     answers are only ever behind). One that puts it more than OUTLIER_MS behind is held back and checked again
     1 s later: only if the next answer agrees is it a seek back (or buffering); otherwise it was a stray value
     and is dropped. A jump of more than SEEK_MS either way is a seek straight away.
   - a new track, pause or resume starts afresh, followed by two quick checks. */
const clock = { samples: [], track: null, pending: null };
const CLOCK_KEEP = 9;           // answers kept (about 18 s of song)
const OUTLIER_MS = 250;         // further than this (beyond the round trip) from the clock: check before believing
const SEEK_MS = 2000;           // further than this: a seek, believed at once
let clockFresh = 0;             // answers to fetch quickly after the clock was reset or an answer was held back
const CLOCK_PAD_MS = 25;         // Spotify's own jitter, added to each answer's round-trip window
/* An answer whose window misses the clock by more than ODD_MS: noise, or the song hung for a moment on the device playing
   it. Six quick checks settle which, as a majority of the answers kept must agree before the clock moves. At most every
   ODD_GAP_MS, so a jittery connection does not keep them going. */
const ODD_MS = 40, ODD_CHECKS = 6, ODD_GAP_MS = 20000;
let oddAt = -ODD_GAP_MS;
let settleFrom = 0;             // performance.now() when the song last started, moved or resumed, or the screen was touched
function clockStart() {
  // Marzullo's algorithm (as NTP uses): the start time that the most answers' windows agree on, and the middle
  // of that agreement. With clean answers this is the intersection of all of them (precise to a few ms); a stray
  // answer is simply outvoted instead of dragging the clock.
  const edges = [];
  for (const x of clock.samples) { const w = x.w + CLOCK_PAD_MS; edges.push([x.s - w, -1], [x.s + w, 1]); }
  edges.sort((p, q) => p[0] - q[0] || p[1] - q[1]);   // opening edges first at equal times
  let count = 0, best = 0, lo = 0, hi = 0;
  for (let i = 0; i < edges.length; i++) {
    count -= edges[i][1];
    if (count > best) { best = count; lo = edges[i][0]; hi = edges[i + 1][0]; }
  }
  return (lo + hi) / 2;
}
function anchorTo(start, force) {
  // start: performance.now() at which the song (with progress 0) would have started
  const was = player.sampledAt - player.progressMs;
  if (!force && Math.abs(start - was) < 4) return;   // no visible change
  if (!force && start > was && player.lyrics.kind === 'synced') {
    // A correction that moves the song back must not take back a line already shown: go back only as far as
    // the start of the line on screen; later answers carry on from there.
    const now = performance.now(), lines = player.lyrics.lines;
    const shown = currentIndex(lines, now - was + offsetMs + showLead());
    if (shown >= 0 && currentIndex(lines, now - start + offsetMs + showLead()) < shown) start = Math.min(start, now + offsetMs + showLead() - lines[shown].t);
    if (Math.abs(start - was) < 4) return;
  }
  player.progressMs = 0; player.sampledAt = start;
  player.clockGen++;
}
function applySample(data, sample) {
  const reported = data.progress_ms || 0;
  const sameTrack = data.item && data.item.id === player.trackId;
  const playing = !!data.is_playing;
  const playStateChanged = playing !== player.playing;
  player.playing = playing;
  if (!playing) {
    // Paused: the position is exact and does not move.
    clock.samples = []; clock.pending = null;
    if (playStateChanged || !sameTrack || player.progressMs !== reported || player.sampledAt !== 0) {
      player.progressMs = reported; player.sampledAt = 0; player.clockGen++;
    }
    return;
  }
  const smp = { s: (sample.sentAt + sample.receivedAt) / 2 - reported, w: (sample.receivedAt - sample.sentAt) / 2 };
  const restart = (list) => {
    clock.samples = list; clock.track = player.trackId; clock.pending = null;
    clockFresh = 2; settleFrom = performance.now();
    // The song was started by songEnds, and this is Spotify's first word on it: a small correction, not a jump.
    const small = upNext.ended && upNext.ended.next === player.trackId && Math.abs(clockStart() - player.sampledAt) < 1500;
    if (upNext.ended) upNext.ended.next = null;
    anchorTo(clockStart(), !small);
  };
  if (!sameTrack || clock.track !== player.trackId || playStateChanged || !clock.samples.length) return restart([smp]);
  const diff = smp.s - clockStart(), d = Math.abs(diff);
  // Allow for the round trip of this answer and of the best answer the clock rests on (wide after a slow one).
  const clockW = Math.min(...clock.samples.map((x) => x.w));
  if (d > SEEK_MS) return restart([smp]);
  // Further on than we thought: out-of-date answers are only ever behind, so this is a skip forward.
  if (diff < -(OUTLIER_MS + smp.w + clockW)) return restart([smp]);
  if (d > smp.w + ODD_MS && performance.now() - oddAt > ODD_GAP_MS) { oddAt = performance.now(); clockFresh = Math.max(clockFresh, ODD_CHECKS); }
  if (d > OUTLIER_MS + smp.w + clockW) {
    const p = clock.pending;
    if (p && Math.abs(smp.s - p.s) <= OUTLIER_MS + p.w + smp.w) return restart([p, smp]);   // confirmed: a seek
    clock.pending = smp; clockFresh = Math.max(clockFresh, 1);                               // check again soon
    return;
  }
  clock.pending = null;
  clock.samples.push(smp);
  if (clock.samples.length > CLOCK_KEEP) clock.samples.shift();
  anchorTo(clockStart(), false);
}

/* ---------- Rendering ---------- */
const stage = $('stage');
const root = document.documentElement;
/* The lyrics area (#screen): the whole window, less the Style panel while it is open. Layouts size
   themselves to this box, never to the window. It starts at the window's top left corner, so its
   coordinates are the same as getBoundingClientRect()'s. */
const screenEl = $('screen');
const screenW = () => screenEl.clientWidth || window.innerWidth;
const screenH = () => screenEl.clientHeight || window.innerHeight;
/* Portrait styling follows the lyrics area's own shape (CSS reads html.screen-portrait). */
function syncShape() { root.classList.toggle('screen-portrait', screenH() > screenW()); }
syncShape();
let renderedKey = '';   // what is on screen now (style, track, layout generation, line)
let builtKey = '';      // the same without the line: unchanged means a layout can update in place
let layoutGen = 0;      // bumped whenever the screen must be rebuilt (style, font, size, resize, sync)
let started = false;    // nothing is drawn until main() has checked the sign-in
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
/* Battery saver (19 Dec, backlog D4, looks.js): while the battery is low the lyrics are drawn as with reduced motion
   (same style, nothing moving). Every motion check goes through noMotion(). */
let stillMode = false;
const noMotion = () => reducedMotion.matches || stillMode;
function invalidate() { layoutGen++; renderedKey = ''; }
/* Behind an open dialog the lyrics change line by line but nothing moves (24 Dec): a dialog is glass, and with movement
   behind it its blur was worked out again on every frame (Afterglow without a graphics chip: 23 fps, now 58). Closing
   the dialog draws the line again, moving from where the song is. */
const behindDialog = () => !!document.querySelector('dialog[open]');
document.addEventListener('close', (e) => { if (e.target instanceof HTMLDialogElement && !behindDialog()) { invalidate(); render(); } }, true);
if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', invalidate);
const isPortrait = () => root.classList.contains('screen-portrait');

function setMessage(text) {
  const el = $('message');
  if (text) {
    if (renderedKey === 'msg:' + text && !el.hidden) return;   // already showing (render runs several times a second)
    el.textContent = text; el.hidden = false;
    stage.replaceChildren(); resetStage('message');
    renderedKey = 'msg:' + text; builtKey = '';
  } else { el.hidden = true; }
}
function resetStage(layout, opts = {}) {
  timeline.clear();
  fadeLead = 0;
  stage.replaceChildren();   // every rebuild starts from an empty screen
  stage.removeAttribute('style');
  delete stage.dataset.block;
  restoreFsFg();   // Colour block sets the full-screen button's colour per block
  stage.dataset.layout = layout;
  stage.dataset.align = opts.align || 'centre';
  stage.dataset.place = opts.place || 'centre';
}
// Latin letters with accents or other marks (À-ÿ without × ÷, Latin Extended, Vietnamese).
const MARKS = /[\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]/;
function lineEl(text, cls) {
  const el = document.createElement('div');
  el.className = 'line ' + cls;
  el.textContent = text || '♪';   // lyrics are always inserted as plain text
  if (MARKS.test(el.textContent)) el.classList.add('marks');
  return el;
}
/* How far apart rows of accented capitals must be (in em) for the accents to clear the row above: the
   tallest accented capital above the baseline, plus a small gap above the row's baseline.
   0 when the style and font draw lower case, whose accents ordinary spacing already clears. */
const marksCache = new Map(), marksCanvas = document.createElement('canvas').getContext('2d');
function marksNeed() {
  const cs = getComputedStyle(root);
  const font = `${cs.getPropertyValue('--line-weight').trim() || 700} 100px ${cs.getPropertyValue('--line-font').trim()}`;
  const upper = cs.getPropertyValue('--case').trim() === 'uppercase';
  const key = [font, upper, document.fonts.check(font)].join('|');
  if (!marksCache.has(key)) {
    marksCanvas.font = font;
    const m = (t) => marksCanvas.measureText(t);
    const caps = upper || m('x').actualBoundingBoxAscent > 0.9 * m('X').actualBoundingBoxAscent;
    marksCache.set(key, caps ? m('ÁÉÍÓÚÀÂÑÜ').actualBoundingBoxAscent / 100 + 0.08 : 0);
  }
  return marksCache.get(key);
}
function currentIndex(lines, pos) {
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= pos) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
  }
  return ans;
}
/* The time, for a layout that has a place for it (clock.js, 24 Dec); nothing until that file has loaded. */
const nowIn = (cls, seconds) => (window.clockEl ? [window.clockEl(cls, seconds)] : []);
function enter(el) {
  if (!el || noMotion()) return;
  fadesIn();
  el.classList.add('enter');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('enter')));
}

/* Shrink an element's text until it is no taller than maxH. */
function fitHeight(el, maxH) {
  if (!el) return;
  let size = parseFloat(getComputedStyle(el).fontSize);
  let guard = 0;
  while (el.scrollHeight > maxH && size > 14 && guard++ < 40) {
    size *= 0.92;
    el.style.fontSize = size + 'px';
  }
}
/* Height of the text as drawn: glyphs can rise above or drop below a tight line height. */
function inkHeight(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = [...range.getClientRects()].filter((r) => r.height > 0);
  if (!rects.length) return 0;
  return Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.top));
}
/* Find the largest font size (up to maxPx) at which the text fits maxW x maxH without breaking words. */
function fillFit(el, maxW, maxH, maxPx, minPx = 16) {
  el.style.maxWidth = maxW + 'px';
  el.style.overflowWrap = 'normal';
  const fits = (px) => {
    el.style.fontSize = px + 'px';
    return el.scrollHeight <= maxH + 1 && inkHeight(el) <= maxH + 1 && el.scrollWidth <= el.clientWidth + 1;
  };
  if (fits(maxPx)) return maxPx;
  if (!fits(minPx)) {               // a single word too long even at the minimum: allow breaking it
    el.style.overflowWrap = 'anywhere';
    fitHeight(el, maxH);
    return parseFloat(el.style.fontSize);
  }
  let lo = minPx, hi = maxPx;
  while (hi - lo > 0.5) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }   // half a pixel is enough
  fits(lo);
  return lo;
}
/* Total height the stage's lines need, including gaps and padding. */
function stageContentHeight() {
  const cs = getComputedStyle(stage);
  const kids = [...stage.children];
  const gap = parseFloat(cs.rowGap) || 0;
  return kids.reduce((h, k) => h + k.getBoundingClientRect().height, 0)
    + gap * Math.max(0, kids.length - 1) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
}
/* Drop the furthest neighbouring lines until everything fits on screen. */
function trimToFit(current, limit = stage.clientHeight) {
  let guard = 0;
  while (stageContentHeight() > limit + 1 && guard++ < 16) {
    const kids = [...stage.children];
    const ci = kids.indexOf(current);
    const afterN = kids.length - 1 - ci;
    if (ci <= 0 && afterN <= 0) break;
    (afterN >= ci ? kids[kids.length - 1] : kids[0]).remove();
  }
}

/* The lines and position everything is drawn from. */
/* Lines are chosen this much ahead of the song clock, so that the frame showing a new line reaches the screen
   at the line's time rather than after building and painting it. Measured on the device: a running average of
   the time from choosing a new line to the frame that shows it (render() and the next frame), 0-80 ms. */
let lineLead = 16;
/* A line that fades in (enter) can be read about FADE_LEAD_MS into its fade, so in those styles it starts that much
   sooner and is readable as it is sung (26 Dec). Styles whose effects follow the song clock are not moved. */
const FADE_LEAD_MS = 80;
let fadeLead = 0;
const showLead = () => lineLead + fadeLead;
const fadesIn = () => { if (!STYLES[currentStyle].mix) fadeLead = FADE_LEAD_MS; };   // Medley's next line may not fade
function noteLineLatency(startedAt) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const took = Math.min(120, performance.now() - startedAt);
    lineLead = Math.max(0, Math.min(80, lineLead * 0.8 + took * 0.2));
  }));
}
function currentView() {
  const L = player.lyrics;
  const pos = positionMs();
  if (L.kind === 'instrumental') return { lines: [{ t: 0, text: '♪' }], idx: 0, synced: false, pos, instrumental: true };
  const synced = L.kind === 'synced';
  const idx = synced
    ? currentIndex(L.lines, pos + (player.playing ? showLead() : 0))
    // Unsynced lyrics: estimate the line from how far through the song we are.
    : Math.min(L.lines.length - 1, Math.max(0, Math.floor((pos / Math.max(player.durationMs, 1)) * L.lines.length)));
  // Read ahead (19 Dec, backlog L8, explore.js): while the lyrics are dragged, show the window around the line read to.
  if (readAt !== null && L.lines?.length) return { lines: L.lines, idx: Math.max(0, Math.min(L.lines.length - 1, readAt)), synced, pos, reading: true, realIdx: idx };
  return { lines: L.lines, idx, synced, pos };
}
let readAt = null;   // the line index read to by dragging the lyrics, or null for the song's own line

/* ---------- Layouts ---------- */
const WINDOW_DEFAULTS = { before: [1, 3], after: [2, 4], align: 'centre', place: 'centre', maxCur: 0.55 };

/* The classic layout: the current line large, with dimmed lines either side. */
function buildWindow(view, style) {
  const o = { ...WINDOW_DEFAULTS, ...(style.win || {}) };
  resetStage('window', o);
  const portrait = isPortrait();
  let before = o.before[portrait ? 1 : 0];
  let after = o.after[portrait ? 1 : 0];
  if (currentScale > 1.1) {           // large text: fewer neighbouring lines
    if (before >= 2) before--;
    if (after >= 2) after--;
  }
  const { lines, idx } = view;
  const frag = document.createDocumentFragment();
  let current = null;
  // idx is -1 before the first sung line: a dim note stands in for the current line.
  for (let i = idx - before; i <= idx + after; i++) {
    let el;
    if (i === idx) {
      el = idx >= 0 ? lineEl(lines[idx].text, 'current') : lineEl('♪', 'current idle');
      current = el;
    } else if (i >= 0 && i < lines.length) {
      el = lineEl(lines[i].text, 'context' + (Math.abs(i - idx) > 1 ? ' far' : ''));
    } else {
      el = lineEl(' ', 'context');
      el.style.visibility = 'hidden';   // keeps the current line in place at the start and end of a song
    }
    frag.appendChild(el);
  }
  stage.replaceChildren(frag);
  fitHeight(current, screenH() * o.maxCur);
  trimToFit(current);
  enter(current);
}

/* Solo: only the current line, as large as fits. */
function buildSolo(view) {
  resetStage('solo');
  const { lines, idx } = view;
  const el = idx >= 0 ? lineEl(lines[idx].text, 'current') : lineEl('♪', 'current idle');
  stage.replaceChildren(el);
  const H = screenH(), W = screenW();
  // Size sets how much of the screen the line may use (M: three quarters of the free height).
  const usable = H - 104;            // stage padding top and bottom
  fillFit(el, W * 0.9, usable * Math.min(1, 0.75 * currentScale), H * 0.3 * currentScale);
  enter(el);
}

/* Notebook: every line the same size, sitting on ruled lines drawn behind it. */
function buildNotebook(view, style) {
  const o = { before: [2, 3], after: [3, 4] };
  const H = screenH(), W = screenW();
  const portrait = isPortrait();
  const fit = parseFloat(getComputedStyle(root).getPropertyValue('--font-fit')) || 1;
  let size = Math.min(W * (portrait ? 0.066 : 0.05), H * (portrait ? 0.044 : 0.074)) * currentScale * fit;
  let before = o.before[portrait ? 1 : 0], after = o.after[portrait ? 1 : 0];
  if (currentScale > 1.1) { before--; after--; }
  let current, rule;
  for (let attempt = 0; attempt < 10; attempt++) {
    rule = Math.round(size * Math.max(1.34, parseFloat(getComputedStyle(root).getPropertyValue('--line-leading')) || 1.1));
    root.style.setProperty('--rule', rule + 'px');
    resetStage('notebook', { align: 'left' });
    stage.style.setProperty('--note-size', size + 'px');
    const frag = document.createDocumentFragment();
    const { lines, idx } = view;
    current = null;
    for (let i = Math.max(-1, idx - before); i <= Math.min(lines.length - 1, idx + after); i++) {
      if (i < 0 && i !== idx) continue;
      const el = i === idx
        ? (idx >= 0 ? lineEl(lines[idx].text, 'current') : lineEl('♪', 'current idle'))
        : lineEl(lines[i].text, 'context' + (Math.abs(i - idx) > 1 ? ' far' : ''));
      if (i === idx) current = el;
      frag.appendChild(el);
    }
    stage.replaceChildren(frag);
    // The current line alone may use at most 70% of the page; otherwise write smaller.
    if (current.getBoundingClientRect().height > (H - 2 * rule) * 0.7 && size > 16) { size *= 0.88; continue; }
    break;
  }
  trimToFit(current, H - 2 * rule);
  const contentH = [...stage.children].reduce((h, k) => h + k.getBoundingClientRect().height, 0);
  const rows = Math.round(contentH / rule);
  const pageRows = Math.floor(H / rule);
  // Start on a ruled line, with the block roughly centred and clear of the full-screen button.
  const topRow = Math.max(Math.ceil(76 / rule), Math.floor((pageRows - rows) / 2));
  stage.style.paddingTop = topRow * rule + 'px';
  stage.style.paddingBottom = '0px';
  enter(current);
}

const LAYOUTS = {
  window: buildWindow,
  solo: buildSolo,
  notebook: buildNotebook,
};

/* ---------- Song-clock animations ---------- */
// Effects that follow the song (Karaoke fill, typing, Flash words, the Credits roll) are Web
// Animations anchored to a song position (`origin`, in ms). Their start time on the page clock is
// worked out from the playback position, so pausing, seeking and the sync offset keep them in step,
// and an animation that has already finished is never restarted.
const timeline = {
  items: [], gen: -1, playing: null,
  clear() {
    for (const it of this.items) it.anim.cancel();
    this.items = []; this.gen = -1;
  },
  add(el, keyframes, timing, origin) {
    const anim = el.animate(keyframes, { fill: 'both', easing: 'linear', ...timing });
    anim.pause();
    this.items.push({ anim, origin });
    this.gen = -1;
    return anim;
  },
  sync() {
    if (this.gen === player.clockGen && this.playing === player.playing) return;
    const pos = positionMs();
    const now = performance.now();   // same clock as positionMs(); the frame time is stale after a slow rebuild
    for (const { anim, origin } of this.items) {
      const local = pos - origin;
      if (player.playing) anim.startTime = now - local;
      else { anim.pause(); anim.currentTime = local; }
    }
    this.gen = player.clockGen; this.playing = player.playing;
  },
};
// Timed effects only for synced lyrics, with motion allowed, once the first line has started.
const animated = (view) => view.synced && !noMotion() && !behindDialog() && view.idx >= 0 && !!view.lines[view.idx].text;
/* When a line's last word has been sung (song ms, a moment to spare), or 0 where the lyrics have no word times. */
const lineSung = ({ ws, we }) => (ws?.length ? Math.max(ws[ws.length - 1] + 600, (we ?? 0) + 200) : 0);
/* How long a line's effect may take: until the next line, at most 8 s (4 s for the last line), or until its last word is
   sung where the lyrics have word times: slow ballads hold a line for 16 s, and their later words all came at once at 8 s
   (29 Dec 2026). */
function lineWindow(lines, idx) {
  const start = lines[idx].t;
  const nextT = idx + 1 < lines.length ? lines[idx + 1].t : Infinity;
  const end = Math.min(nextT, Math.max(start + (nextT === Infinity ? 4000 : 8000), lineSung(lines[idx])));
  return { start, dur: Math.max(end - start, 1) };
}
/* Shrink until the text fits both the height and its own width (long words in inline blocks). */
function fitBox(el, maxH) {
  let size = parseFloat(getComputedStyle(el).fontSize);
  let guard = 0;
  while ((el.scrollHeight > maxH || el.scrollWidth > el.clientWidth + 1) && size > 14 && guard++ < 40) {
    size *= 0.92;
    el.style.fontSize = size + 'px';
  }
}
const textOf = (lines, i) => (i >= 0 && i < lines.length ? lines[i].text || '♪' : '');
/* L3 (20 Dec): the current line's real word times, as [start, length] in ms from the line's start, when the lyrics have
   them for exactly these n words (see lineWords); else null and the style keeps its estimate. A word lasts until the
   next one starts; the last until its own end, or as long as the others on average (within the line). */
function realWords(view, n) {
  const ln = view.idx >= 0 ? view.lines[view.idx] : null;
  if (!ln?.ws || ln.ws.length !== n || !n) return null;
  const { dur } = lineWindow(view.lines, view.idx);
  const at = ln.ws.map((x) => Math.max(0, x - ln.t));
  const avg = n > 1 ? (at[n - 1] - at[0]) / (n - 1) : 600;
  const endLast = ln.we !== null && ln.we !== undefined ? ln.we - ln.t : at[n - 1] + Math.max(200, avg);
  return at.map((a, k) => [a, Math.max(1, Math.min(dur, k + 1 < n ? at[k + 1] : endLast) - a)]);
}
/* Each word of the current line as [start, length] in ms from the line's start: its real times or, where the lyrics have
   none, the estimate (timing.js), which ends within `most`. Every style that follows the words reads them here. */
function wordTimings(view, words, most = Infinity) {
  return realWords(view, words.length) || wordEstimate(words, lineWindow(view.lines, view.idx).dur, most, view.lines);
}
const wordStarts = (words, most, view) => wordTimings(view, words, most).map((w) => w[0]);
const lineHasWords = (view) => view.idx >= 0 && !!view.lines[view.idx]?.ws;
function currentEl(view) {
  return view.idx >= 0 ? lineEl(view.lines[view.idx].text, 'current') : lineEl('♪', 'current idle');
}
function nextEl(view, cls = 'context') {
  const text = textOf(view.lines, view.idx + 1);
  const el = lineEl(text || ' ', cls);
  if (!text) el.style.visibility = 'hidden';
  return el;
}
function fontFit() { return parseFloat(getComputedStyle(root).getPropertyValue('--font-fit')) || 1; }

/* Karaoke: the current line fills from dim to amber, word by word, as it is sung. */
function buildKaraoke(view) {
  resetStage('karaoke');
  const H = screenH();
  const cur = currentEl(view);
  const wipes = [];
  if (animated(view)) {
    const words = view.lines[view.idx].text.split(/\s+/).filter(Boolean);
    const { start } = lineWindow(view.lines, view.idx), times = wordTimings(view, words);
    cur.textContent = '';
    words.forEach((w, i) => {
      if (i) cur.appendChild(document.createTextNode(' '));
      const kw = document.createElement('span'); kw.className = 'kw';
      const base = document.createElement('span'); base.className = 'kw-base'; base.textContent = w;
      const mask = document.createElement('span'); mask.className = 'kw-mask'; mask.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span'); fill.className = 'kw-fill'; fill.textContent = w;
      mask.style.transform = 'translateX(-100%)'; fill.style.transform = 'translateX(100%)';
      mask.appendChild(fill); kw.append(base, mask); cur.appendChild(kw);
      wipes.push([mask, fill, times[i][0], times[i][1], start]);
    });
  }
  stage.append(cur, nextEl(view));
  fitBox(cur, H * 0.55);
  trimToFit(cur);
  for (const [mask, fill, delay, duration, origin] of wipes) {
    timeline.add(mask, [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }], { delay, duration }, origin);
    timeline.add(fill, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], { delay, duration }, origin);
  }
  enter(cur);
}

/* Poster: capitals scaled to span the width, with one small next line. */
function buildPoster(view) {
  resetStage('poster');
  const H = screenH(), W = screenW();
  const cur = currentEl(view);
  const nxt = nextEl(view);
  stage.append(cur, nxt);
  fitHeight(nxt, H * 0.14);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.024;
  fillFit(cur, W * 0.92, usable * Math.min(1, 0.82 * currentScale), H * 0.5 * currentScale);
  enter(cur);
}

/* Duo: current line on an ink panel, next line on a ground panel. */
function buildDuo(view) {
  resetStage('duo');
  const a = document.createElement('div'); a.className = 'duo-panel cur';
  const b = document.createElement('div'); b.className = 'duo-panel nxt';
  const cur = currentEl(view);
  const nextText = textOf(view.lines, view.idx + 1);
  const nxt = lineEl(nextText || '♪', 'next' + (nextText ? '' : ' idle'));
  a.appendChild(cur); b.appendChild(nxt);
  stage.append(a, b);
  const inner = (p) => {
    const r = p.getBoundingClientRect(), cs = getComputedStyle(p);
    return { w: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h: r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) };
  };
  const ia = inner(a), ib = inner(b);
  const px = fillFit(cur, ia.w, ia.h * Math.min(1, 0.78 * currentScale), Math.min(ia.h, ia.w) * 0.42 * currentScale);
  fillFit(nxt, ib.w, ib.h * 0.7, Math.max(16, px * 0.78));
  enter(cur);
}

/* When each character is typed, in ms from the line's start: with real word times, each word as it is sung (its letters at
   most `each` ms apart); else at an even speed over `duration`. */
function typeTimes(view, text, duration, each) {
  const chars = [...text], words = text.split(/\s+/).filter(Boolean), real = realWords(view, words.length);
  const step = duration / Math.max(chars.length, 1);
  if (!real) return chars.map((_, i) => step * i);
  let k = -1, at = 0, gap = 0, space = true;
  return chars.map((c) => {
    if (/\s/.test(c)) space = true;
    else if (space) { space = false; k++; at = real[k][0]; gap = Math.min(each, (real[k][1] * 0.8) / [...words[k]].length); }
    else at += gap;
    return at;
  });
}
/* Reveal text one character at a time, each at its own time (typeTimes); returns the character spans. */
function typeOut(el, text, origin, times) {
  el.textContent = '';
  const chars = [...text];
  const spans = chars.map((ch) => {
    const s = document.createElement('span');
    s.textContent = ch; s.style.opacity = '0';
    el.appendChild(s);
    return s;
  });
  spans.forEach((s, i) => timeline.add(s, [{ opacity: 0 }, { opacity: 1 }], { delay: times[i], duration: 1 }, origin));
  return spans;
}
/* Typing speed: about 45 ms a character, finishing within 55% of the line's time (or word by word, see typeTimes). */
const typingTime = (chars, dur) => Math.max(250, Math.min(chars * 45, dur * 0.55));

/* Terminal: earlier lines scroll up; the current line types out with a block cursor. */
function buildTerminal(view) {
  resetStage('terminal', { align: 'left' });
  const H = screenH();
  const { lines, idx } = view;
  let before = isPortrait() ? 5 : 3;
  if (currentScale > 1.1) before--;
  for (let i = Math.max(0, idx - before); i < idx; i++) {
    stage.appendChild(lineEl('> ' + (lines[i].text || '♪'), 'context' + (idx - i > 2 ? ' far' : '')));
  }
  const cur = document.createElement('div');
  cur.className = 'line current term';
  const prompt = document.createElement('span'); prompt.className = 'prompt'; prompt.textContent = '> ';
  const txt = document.createElement('span');
  const cursor = document.createElement('span'); cursor.className = 'cursor'; cursor.setAttribute('aria-hidden', 'true');
  const text = idx >= 0 ? lines[idx].text || '♪' : '';
  txt.textContent = text;
  cur.append(prompt, txt, cursor);
  stage.appendChild(cur);
  fitBox(cur, H * 0.5);
  trimToFit(cur);
  // Cursor positions: after the prompt, then after each character in turn.
  const box = cur.getBoundingClientRect();
  const at = (r, right) => ({ x: (right ? r.right : r.left) - box.left, y: r.top - box.top, h: r.height });
  let spans = [];
  let T = 0, origin = 0, times = [];
  if (animated(view)) {
    const w = lineWindow(lines, idx);
    origin = w.start;
    T = typingTime([...text].length, w.dur);
    times = typeTimes(view, text, T, 45);
    spans = typeOut(txt, text, origin, times);
    T = times[times.length - 1] + T / times.length;
  }
  const promptRect = at(prompt.getBoundingClientRect(), true);
  cursor.style.height = promptRect.h * 0.82 + 'px';
  const place = (p) => `translate(${p.x + 2}px, ${p.y + p.h * 0.09}px)`;
  if (spans.length) {
    const pts = [promptRect, ...spans.map((s) => at(s.getBoundingClientRect(), true))];
    const frames = pts.map((p, i) => ({ transform: place(p), offset: i ? Math.min(1, times[i - 1] / T) : 0, easing: 'steps(1, end)' }));
    frames.push({ transform: place(pts[pts.length - 1]), offset: 1 });   // and stays after the last character
    timeline.add(cursor, frames, { duration: T }, origin);
  } else {
    // Not typing: the cursor waits after the last character.
    const last = txt.getClientRects();
    const r = last.length ? at(last[last.length - 1], true) : promptRect;
    cursor.style.transform = place(r);
  }
  if (!noMotion()) {
    // A steady blink once typing has finished (or straight away when nothing is being typed).
    const blinkFrames = [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }];
    if (spans.length) timeline.add(cursor, blinkFrames, { delay: T, duration: 1060, iterations: Infinity, composite: 'replace' }, origin);
    else cursor.animate(blinkFrames, { duration: 1060, iterations: Infinity });
  }
}

/* Typewriter: a page fills line by line, each typed in turn; a full page starts again at the top. */
const twPages = { key: '', starts: [] };
function buildTypewriter(view) {
  resetStage('typewriter');
  const H = screenH(), W = screenW();
  const { lines, idx } = view;
  const size = (isPortrait() ? Math.min(W * 0.068, H * 0.042) : Math.min(W * 0.048, H * 0.066)) * currentScale * fontFit();
  stage.style.setProperty('--tw-size', size + 'px');
  const cs = getComputedStyle(stage);
  const pageH = H - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const width = W - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const gap = parseFloat(cs.rowGap) || 0;
  // Work out the pages once per song, style, size and screen: which line starts each page.
  const key = [player.trackId, layoutGen, size, width, pageH].join('|');
  if (twPages.key !== key) {
    const m = document.createElement('div');
    m.className = 'tw-measure'; m.style.width = width + 'px';
    const els = lines.map((l) => { const e = lineEl(l.text, 'typed'); m.appendChild(e); return e; });
    stage.appendChild(m);
    const heights = els.map((e) => Math.min(e.getBoundingClientRect().height, pageH));
    m.remove();
    const starts = [0];
    let used = 0;
    heights.forEach((h, i) => {
      if (i > 0 && used + gap + h > pageH) { starts.push(i); used = h; } else used += (i > 0 && used > 0 ? gap : 0) + h;
    });
    twPages.key = key; twPages.starts = starts;
  }
  if (idx < 0) { stage.appendChild(lineEl('♪', 'current idle')); return; }
  let first = 0;
  for (const s of twPages.starts) if (s <= idx) first = s;
  let cur = null;
  for (let i = first; i <= idx; i++) {
    const el = lineEl(lines[i].text, i === idx ? 'current' : 'typed');
    stage.appendChild(el);
    if (i === idx) cur = el;
  }
  fitHeight(cur, pageH);
  if (animated(view) && lines[idx].text) {
    const w = lineWindow(lines, idx);
    const text = lines[idx].text, all = Math.max(250, Math.min([...text].length * 55, w.dur * 0.6));
    typeOut(cur, text, w.start, typeTimes(view, text, all, 55));
  }
}

/* Spotlight and Credits: every line in one column, moved so the current line sits in place. */
const roll = { key: '', rows: [], el: null, centres: [], tops: [], heights: [] };
function buildRoll(view, sameBase, mode) {
  const H = screenH(), W = screenW();
  const { lines, idx } = view;
  const key = [mode, builtKeyFor(view)].join('|');
  if (!(sameBase && roll.key === key && roll.el && roll.el.isConnected)) {
    resetStage(mode);
    const portrait = isPortrait();
    const size = (mode === 'spotlight'
      ? (portrait ? Math.min(W * 0.074, H * 0.046) : Math.min(W * 0.056, H * 0.076))
      : (portrait ? Math.min(W * 0.066, H * 0.04) : Math.min(W * 0.048, H * 0.066))) * currentScale * fontFit();
    const el = document.createElement('div');
    el.className = 'roll';
    el.style.setProperty('--roll-size', size + 'px');
    el.style.setProperty('--roll-gap', (mode === 'spotlight' ? 2.8 : 3.4) * H / 100 + 'px');
    // Row 0 is a note standing for the time before the first line.
    const rows = [lineEl('♪', 'intro'), ...lines.map((l) => lineEl(l.text, ''))];
    rows.forEach((r) => el.appendChild(r));
    stage.appendChild(el);
    rows.forEach((r) => { if (r.getBoundingClientRect().height > H * 0.5) fitHeight(r, H * 0.5); });
    roll.key = key; roll.el = el; roll.rows = rows;
    roll.tops = rows.map((r) => r.offsetTop);
    roll.heights = rows.map((r) => r.offsetHeight);
    roll.centres = rows.map((r, i) => roll.tops[i] + roll.heights[i] / 2);
    if (mode === 'credits' && view.synced && !noMotion()) {
      // One continuous roll for the whole song: each line crosses the middle at its timestamp.
      const mid = H / 2, top = Math.max(84, H * 0.16);   // while current, a line stays below the top fade (16vh)
      const pts = [[0, mid - roll.centres[0]]];
      lines.forEach((l, i) => {
        let t = Math.max(l.t, pts[pts.length - 1][0]);
        // A tall line would otherwise end its time partly off the top: hold its top at `top` until the next
        // line starts, then catch up quickly (that next line reaches the middle up to 0.45 s late).
        const hold = top - roll.tops[i];
        if (mid - roll.centres[i + 1] < hold) {
          pts.push([t, hold]);
          const nextT = i + 1 < lines.length ? lines[i + 1].t : t + 4000;
          t += Math.max(1, Math.min(450, (nextT - t) * 0.3));
        }
        pts.push([t, mid - roll.centres[i + 1]]);
      });
      const lastT = pts[pts.length - 1][0] + 6000;
      pts.push([lastT, pts[pts.length - 1][1] - H * 0.5]);
      const D = Math.max(lastT, 1);
      const frames = pts.map(([t, y]) => ({ transform: `translate3d(0, ${y}px, 0)`, offset: t / D }));
      timeline.add(el, frames, { duration: D }, 0);
    }
  }
  const row = idx + 1;   // the intro note is row 0
  roll.rows.forEach((r, i) => {
    r.classList.toggle('current', i === row);
    if (mode === 'spotlight') {
      r.classList.toggle('sung', i < row);
      r.classList.toggle('out', i < row - 2 || i > row + 4);   // 5-7 lines in view
    }
  });
  if (mode === 'spotlight') {
    // The current line's top sits about 40% down, moved up if the line is too tall to fit below.
    const anchor = Math.max(84, Math.min(H * 0.4, H - 24 - roll.heights[row]));
    roll.el.style.transform = `translate3d(0, ${anchor - roll.tops[row]}px, 0)`;
  } else if (!(view.synced && !noMotion())) {
    // Credits without timing or motion: step so the current line is in the middle.
    roll.el.style.transform = `translate3d(0, ${H / 2 - roll.centres[row]}px, 0)`;
  }
}
const builtKeyFor = () => [player.trackId, player.lyrics.kind, layoutGen, currentStyle].join('|');

/* Flash: one word of the current line at a time (small groups when words come faster than 4 a second). */
function buildFlash(view, mode = 'flash') {
  resetStage(mode);
  const H = screenH();
  const { lines, idx } = view;
  const box = document.createElement('div');
  box.className = 'line current flash-box' + (idx < 0 ? ' idle' : '');
  if (idx >= 0 && MARKS.test(lines[idx].text)) box.classList.add('marks');
  const caption = lineEl(idx >= 0 ? lines[idx].text : textOf(lines, 0), 'context flash-caption');
  stage.append(box, caption);
  if (caption.textContent.trim()) {
    box.style.bottom = (H - caption.getBoundingClientRect().top + H * 0.03) + 'px';
  }
  const boxR = box.getBoundingClientRect();
  const maxPx = H * 0.36 * currentScale;
  const make = (text) => {
    const w = document.createElement('div');
    w.className = 'flash-word'; w.textContent = text;
    box.appendChild(w);
    fillFit(w, boxR.width, boxR.height, maxPx);
    return w;
  };
  if (!animated(view)) {
    box.classList.add('whole');
    make(idx >= 0 ? lines[idx].text || '♪' : '♪');
    if (idx >= 0) caption.style.visibility = 'hidden';
    return;
  }
  const words = lines[idx].text.split(/\s+/).filter(Boolean);
  const { start, dur } = lineWindow(lines, idx);
  // Each word shows as it is sung, and stays until the next. Words sung closer together than this share the screen.
  const least = Math.min(220, dur / 2), starts = wordStarts(words, dur * 0.86, view), groups = [];
  words.forEach((word, i) => {
    const g = groups[groups.length - 1];
    if (g && (starts[i] - g.at < least || dur - starts[i] < least)) g.text += ' ' + word;
    else groups.push({ text: word, at: g ? starts[i] : 0 });   // the first shows with the line: no empty screen
  });
  // The words are the effect; the caption under them carries the line for screen readers.
  box.setAttribute('aria-hidden', 'true');
  groups.forEach((g, k) => {
    const w = make(g.text);
    w.style.opacity = '0';
    const last = k === groups.length - 1, a = g.at, b = last ? dur : groups[k + 1].at, slice = b - a, fade = Math.min(70, slice / 4);
    // Punch: each word lands from large with a small overshoot; Flash: a quick fade and settle.
    // A word that already fills the box starts less large, so no frame spills off the box (and screen).
    const pin = Math.min(180, slice * 0.45);
    let big = 1.4;
    if (mode === 'punch') { const t = textBox(w); big = Math.max(1, Math.min(1.4, boxR.width / (t.right - t.left), boxR.height / (t.bottom - t.top))); }
    // [ms from the line's start, opacity, scale, easing]; each word's animation ends at its last change,
    // so nothing is still running when the line is done.
    const at = mode === 'punch'
      ? [[0, 0, big], [a, 0, big, 'cubic-bezier(0.2, 0.8, 0.3, 1)'], [a + pin, 1, 0.95], [a + pin * 1.4, 1, 1]]
      : [[0, 0, 0.94], [a, 0, 0.94], [a + fade, 1, 1]];
    if (!last) at.push([b - fade, 1, 1], [b, 0, 1]);
    const end = at[at.length - 1][0];
    const frames = at.map(([t, o, sc, easing]) => ({ opacity: o, transform: `scale(${sc})`, offset: t / end, ...(easing ? { easing } : {}) }));
    timeline.add(w, frames, { duration: end }, start);
  });
}

/* Chat: each line arrives as a message bubble; older ones move up and leave at the top. */
const chat = { idx: null, key: '' };
function bubbleEl(text, current) {
  const b = lineEl(text, 'bubble' + (current ? ' current' : ''));
  return b;
}
function typingBubble() {
  const b = document.createElement('div');
  b.className = 'line bubble typing-bubble current idle';
  const t = document.createElement('span'); t.className = 'typing';
  for (let i = 0; i < 3; i++) t.appendChild(document.createElement('i'));
  b.appendChild(t);
  return b;
}
function buildChat(view, sameBase) {
  const H = screenH(), W = screenW();
  const { lines, idx } = view;
  const key = builtKeyFor(view);
  let thread = stage.querySelector('.thread');
  const size = (isPortrait() ? Math.min(W * 0.064, H * 0.039) : Math.min(W * 0.043, H * 0.06)) * currentScale * fontFit();
  const fitBubble = (b) => fitHeight(b, H * 0.55);
  const topLimit = 84;
  if (sameBase && chat.key === key && thread && thread.isConnected && idx === chat.idx + 1 && idx >= 0) {
    const old = [...thread.children];
    const before = old.map((b) => b.getBoundingClientRect().top);
    old.forEach((b) => b.classList.remove('current'));
    old.filter((b) => b.classList.contains('typing-bubble')).forEach((b) => b.remove());
    const kept = old.filter((b) => b.isConnected);
    const nb = bubbleEl(lines[idx].text, true);
    thread.appendChild(nb);
    fitBubble(nb);
    const after = kept.map((b) => b.getBoundingClientRect().top);
    if (!noMotion()) {
      kept.forEach((b, i) => {
        const dy = before[old.indexOf(b)] - after[i];
        if (dy) b.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      });
      fadesIn();
      nb.animate([{ opacity: 0, transform: 'translateY(18px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
    }
    // Bubbles pushed past the top fade away and are removed.
    kept.forEach((b, i) => {
      if (after[i] < topLimit) {
        if (noMotion()) b.remove();
        else b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(() => b.remove()).catch(() => {});
      }
    });
  } else {
    resetStage('chat');
    stage.style.setProperty('--chat-size', size + 'px');
    thread = document.createElement('div');
    thread.className = 'thread';
    stage.appendChild(thread);
    if (idx < 0) thread.appendChild(typingBubble());
    else {
      for (let i = Math.max(0, idx - 7); i <= idx; i++) {
        const b = bubbleEl(lines[i].text, i === idx);
        thread.appendChild(b);
        if (i === idx) fitBubble(b);
      }
      while (thread.children.length > 1 && thread.firstElementChild.getBoundingClientRect().top < topLimit) thread.firstElementChild.remove();
      enter(thread.lastElementChild);
    }
  }
  chat.idx = idx; chat.key = key;
}

Object.assign(LAYOUTS, {
  karaoke: buildKaraoke,
  poster: buildPoster,
  duo: buildDuo,
  terminal: buildTerminal,
  typewriter: buildTypewriter,
  spotlight: (view, style, sameBase) => buildRoll(view, sameBase, 'spotlight'),
  credits: (view, style, sameBase) => buildRoll(view, sameBase, 'credits'),
  flash: buildFlash,
  chat: (view, style, sameBase) => buildChat(view, sameBase),
});

/* ---------- Bold layouts: Stack, Colour block, Highlighter, Focus (Punch is buildFlash) ---------- */

/* Stack: the line in rows of a word or two, each row scaled to the full width. */
function stackRows(words, R) {
  // Contiguous rows of about equal length in characters.
  const total = words.reduce((n, w) => n + w.length + 1, 0), target = total / R;
  const rows = [];
  let row = [], len = 0;
  words.forEach((w, i) => {
    const left = words.length - i, slots = R - rows.length;
    if (row.length && (len + w.length / 2 > target || left < slots) && rows.length < R - 1) { rows.push(row); row = []; len = 0; }
    row.push(w); len += w.length + 1;
  });
  if (row.length) rows.push(row);
  return rows;
}
function buildStack(view) {
  resetStage('stack');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  el.classList.add('stack');
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.textContent = '';
  stage.replaceChildren(el);
  const maxW = W * 0.86, availH = (H - 104) * Math.min(1, 0.8 * currentScale), cap = H * 0.36 * currentScale;
  const probe = document.createElement('span');
  probe.className = 'srow-probe';
  el.appendChild(probe);
  const widths = new Map();
  const widthOf = (t) => { if (!widths.has(t)) { probe.textContent = t; widths.set(t, probe.getBoundingClientRect().width || 1); } return widths.get(t); };
  let best = null;
  for (let R = 1; R <= Math.min(words.length, 18); R++) {
    const rows = stackRows(words, R).map((r) => r.join(' '));
    const sizes = rows.map((t) => Math.min(cap, (maxW / widthOf(t)) * 100));
    const h = sizes.reduce((a, b) => a + b * 1.1, 0);
    const shrink = Math.min(1, availH / h);
    const score = Math.min(...sizes) * shrink;          // the smallest row, after fitting the height
    if (!best || score > best.score + 0.5) best = { rows, sizes, shrink, score };
  }
  probe.remove();
  best.rows.forEach((t, i) => {
    const r = document.createElement('div');
    r.className = 'srow';
    r.textContent = t + ' ';
    r.style.fontSize = best.sizes[i] * best.shrink + 'px';
    el.appendChild(r);
  });
  // Fonts with optical sizing (Bricolage, Fraunces, Inter) are relatively wider when smaller, so the
  // probe's estimate is checked against the real rows: too-wide rows shrink, then the whole stack
  // shrinks if its letters (tall line boxes in fonts such as Poppins) run past the height allowed.
  const rows = [...el.children];
  const size = (r, k) => { r.style.fontSize = parseFloat(r.style.fontSize) * k + 'px'; };
  for (let pass = 0; pass < 3; pass++) {
    const ws = rows.map((r) => { const t = textBox(r); return t.right - t.left; });
    rows.forEach((r, i) => { if (ws[i] > maxW + 0.5) size(r, (maxW - 1) / ws[i]); });
  }
  for (let pass = 0; pass < 2; pass++) {
    const t = textBox(el), h = t.bottom - t.top;
    if (h <= availH + 0.5) break;
    rows.forEach((r) => size(r, availH / h));
  }
  // The stack is centred, so a full-height one can put the end of its top row under the full-screen
  // button (portrait, large text): shrink it about its centre until the top row clears the button.
  const fsr = $('btnFs').getBoundingClientRect();
  for (let pass = 0; pass < 3 && fsr.width > 0; pass++) {
    const top = textBox(rows[0]);
    if (top.right <= fsr.left - 4 || top.top >= fsr.bottom + 4) break;
    const all = textBox(el), c = (all.top + all.bottom) / 2;
    rows.forEach((r) => size(r, Math.max(0.5, Math.min(0.99, (c - fsr.bottom - 6) / (c - all.top)))));
  }
  const fx = lineFx(view);
  if (!fx) return;
  const anim = Math.min(300, fx.dur * 0.4);
  const step = best.rows.length > 1 ? Math.max(0, Math.min(70, (Math.min(fx.dur * 0.5, 900) - anim) / (best.rows.length - 1))) : 0;
  rows.forEach((r, i) => timeline.add(r, [
    { opacity: 0, transform: `translateX(${i % 2 ? 8 : -8}%)` },
    { opacity: 1, transform: 'translateX(0)' },
  ], { delay: step * i, duration: anim, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, fx.start));
}

/* Colour block: the line on a full-screen colour that changes with the lines, never more than once a second. */
const BLOCKS = [
  { bg: '#EDB183', fg: '#0D0B0A' },
  { bg: '#1E555C', fg: '#FBFBFA' },
  { bg: '#D4636E', fg: '#0D0B0A' },
  { bg: '#0D0B0A', fg: '#EDB183' },
  { bg: '#FBFBFA', fg: '#1E555C' },
];
function blockIndex(lines, idx) {
  let n = 0, last = -Infinity;
  for (let i = 0; i <= idx; i++) if (lines[i].t - last >= 1000) { n++; last = lines[i].t; }
  return n % blockColours().length;
}
function buildBlock(view) {
  resetStage('block');
  const H = screenH(), W = screenW();
  const k = view.idx >= 0 ? blockIndex(view.lines, view.idx) : 0;
  const was = view.idx > 0 ? blockIndex(view.lines, view.idx - 1) : k;
  const fx = lineFx(view);
  const B = blockColours();   // with album colours, blocks made from the cover's colours
  const block = (i) => { const b = document.createElement('div'); b.className = 'cblock'; b.style.background = B[i].bg; b.setAttribute('aria-hidden', 'true'); return b; };
  const over = block(k);
  const el = currentEl(view);
  el.style.color = B[k].fg;
  if (el.classList.contains('idle')) el.style.opacity = '0.6';   // before the first line
  if (fx && was !== k) stage.append(block(was));
  stage.append(over, el);
  stage.dataset.block = String(k);
  root.style.setProperty('--fs-fg', B[k].fg);
  root.style.setProperty('--block-bg', B[k].bg);   // behind the floating controls and panels
  glassTone();
  fillFit(el, W * 0.9, (H - 104) * Math.min(1, 0.75 * currentScale), H * 0.3 * currentScale);
  if (fx && was !== k) {
    // the new colour wipes up from the bottom
    timeline.add(over, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)' }], { duration: fx.ms(320), easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' }, fx.start);
  }
  if (fx) timeline.add(el, [{ opacity: 0, transform: 'translateY(0.15em)' }, { opacity: 1, transform: 'none' }], { duration: fx.ms(260), delay: Math.min(120, fx.dur * 0.2), easing: 'ease-out' }, fx.start);
}

/* Highlighter: ink on paper; a marker band sweeps in behind the line as it starts. */
function buildHighlighter(view) {
  resetStage('highlighter');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const text = el.textContent;
  el.textContent = '';
  const mark = document.createElement('span');
  mark.className = 'mark'; mark.textContent = text;
  el.appendChild(mark);
  stage.replaceChildren(el);
  fillFit(el, W * 0.86, (H - 104) * Math.min(1, 0.72 * currentScale), H * 0.28 * currentScale);
  const fx = lineFx(view);
  if (fx) timeline.add(mark, [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }], { duration: fx.ms(Math.min(650, fx.dur * 0.5)), easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, fx.start);
}

/* Focus: the whole line large; each word lights up in turn (by its share of the line) and stays sung. */
function buildFocus(view) {
  resetStage('focus');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.textContent = '';
  const spans = words.map((w, i) => {
    if (i) el.appendChild(document.createTextNode(' '));
    const s = document.createElement('span');
    s.className = 'fw'; s.textContent = w;
    el.appendChild(s);
    return s;
  });
  stage.replaceChildren(el);
  fillFit(el, W * 0.9, (H - 104) * Math.min(1, 0.75 * currentScale), H * 0.3 * currentScale);
  const fx = lineFx(view);
  if (!fx) return;
  const cs = getComputedStyle(root);
  const lit = cs.getPropertyValue('--lit').trim() || '#EDB183', unlit = cs.getPropertyValue('--unlit').trim() || '#7E7C7B';
  const sung = cs.getPropertyValue('--cur').trim() || '#FBFBFA';
  // Each word lights as it is sung. The animations end with the last word, so the line is still (last word lit,
  // the rest sung) for the rest of its time.
  // Each change of colour is its own 1 ms animation, and fill holds the colour in between (18 Dec, optimisation
  // audit). One animation across the whole line restyled the page on every frame (about 60 times a second) just to
  // hold a colour, because colour cannot be animated off the main thread.
  const times = wordTimings(view, words);
  spans.forEach((s, k) => {
    const on = times[k][0], off = on + times[k][1], last = k === spans.length - 1;
    timeline.add(s, [{ color: on > 0 ? unlit : lit }, { color: lit }], { delay: on, duration: 1 }, fx.start);
    // fill 'forwards': until it starts, the lit animation above decides the colour
    if (!last) timeline.add(s, [{ color: lit }, { color: sung }], { delay: off, duration: 1, fill: 'forwards' }, fx.start);
  });
}

/* ---------- Playful layouts: Sticker, Comic, Bounce, Flipboard, Label maker, Echo, Sticky notes ---------- */
// Each new line gets one short entrance effect, anchored to the line's start on the song clock, so pause,
// seek and the sync buttons keep it in step and it never runs past its own line. With reduced motion, or
// lyrics without timings, the line is simply shown.
function lineFx(view) {
  if (!animated(view)) return null;
  const { start, dur } = lineWindow(view.lines, view.idx);
  return { start, dur, ms: (want) => Math.max(1, Math.min(want, dur)) };
}
const lineText = (view) => (view.idx >= 0 ? view.lines[view.idx].text || '♪' : '♪');
/* Where the text is drawn (glyph boxes, after any tilt or offset). */
function textBox(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
  if (!rects.length) return el.getBoundingClientRect();
  return {
    left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)),
    top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)),
  };
}
/* Keep a tilted or decorated line, with `padEm` of decoration round it, on screen and clear of the
   full-screen button and the time (clock.js), writing it smaller if needed. */
function keepClear(el, padEm, sizeEl = el) {
  const fs = $('btnFs').getBoundingClientRect(), ck = $('now')?.lastChild.getBoundingClientRect();
  const W = screenW(), H = screenH();
  for (let i = 0; i < 40; i++) {
    const px = parseFloat(getComputedStyle(sizeEl).fontSize);
    const pad = padEm * px, r = textBox(el);
    const under = (fs.width > 0 && r.right + pad > fs.left - 6 && r.top - pad < fs.bottom + 6)
      || (ck?.width > 0 && r.left - pad < ck.right + 6 && r.right + pad > ck.left - 6 && r.top - pad < ck.bottom + 6);
    if (r.left - pad >= 6 && r.right + pad <= W - 6 && r.top - pad >= 6 && r.bottom + pad <= H - 6 && !under) return;
    if (px <= 12) return;
    sizeEl.style.fontSize = px * 0.95 + 'px';
  }
}

/* Sticker: one line as a die-cut sticker, tilted left and right in turn, slapped on with a small overshoot. */
function buildSticker(view) {
  resetStage('sticker');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const n = Math.max(view.idx, 0);
  el.style.rotate = (n % 2 ? 1 : -1) * (2.2 + (n % 3) * 0.7) + 'deg';
  stage.replaceChildren(el);
  fillFit(el, W * 0.82, (H - 104) * Math.min(1, 0.7 * currentScale), H * 0.3 * currentScale);
  keepClear(el, 0.26);
  const fx = lineFx(view);
  if (fx) {
    timeline.add(el, [
      { opacity: 0, transform: 'scale(1.32)', easing: 'cubic-bezier(0.3, 0, 0.7, 1)' },
      { opacity: 1, transform: 'scale(0.95)', offset: 0.62, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: fx.ms(380) }, fx.start);
  }
}

/* Comic: the line in a speech balloon (an ellipse round the text, with a tail), the next line in a caption. */
const SVG_NS = 'http://www.w3.org/2000/svg';
function buildComic(view) {
  resetStage('comic');
  const H = screenH(), W = screenW();
  const art = document.createElement('div'); art.className = 'comic-art';
  const balloon = document.createElement('div'); balloon.className = 'balloon';
  const cur = currentEl(view);
  balloon.appendChild(cur); art.appendChild(balloon);
  const nextText = textOf(view.lines, view.idx + 1);
  const cap = document.createElement('div'); cap.className = 'caption';
  const nxt = lineEl(nextText || ' ', 'context');
  cap.appendChild(nxt);
  if (!nextText) cap.hidden = true;
  stage.append(art, cap);
  fitHeight(nxt, H * 0.1);
  const bw = Math.max(3, Math.min(7, Math.min(W, H) * 0.006));
  const tailH = H * 0.075;
  const top = 80;
  const bottom = (nextText ? cap.getBoundingClientRect().top - H * 0.025 : H - 20) - tailH;
  const availW = W * 0.9, availH = (bottom - top) * Math.min(1, 0.9 * currentScale);
  // The text uses the middle of the balloon, so an ellipse drawn round it clears every corner of the text.
  const K = 1.47;
  balloon.style.setProperty('--bw', bw + 'px');
  fillFit(cur, availW / K - 2 * bw, availH / K - 2 * bw, H * 0.26 * currentScale);
  const t = textBox(cur);
  const tw = t.right - t.left, th = t.bottom - t.top;
  const BW = Math.min(availW, Math.max(tw * K + 2 * bw, (th * K + 2 * bw) * 1.25));
  const BH = Math.min(availH, Math.max(th * K + 2 * bw, BW * 0.36));
  const cx = W / 2, cy = top + (bottom - top) / 2;
  Object.assign(balloon.style, { width: BW + 'px', height: BH + 'px', left: cx - BW / 2 + 'px', top: cy - BH / 2 + 'px' });
  // Tail: drawn over the balloon so it joins without a line; its white covers the border where it meets.
  const a = BW / 2, b = BH / 2;
  const edgeY = (x) => cy + b * Math.sqrt(Math.max(0, 1 - ((x - cx) / a) ** 2));
  const x1 = cx - a * 0.46, x2 = cx - a * 0.16;
  const tip = { x: Math.max(W * 0.04, cx - a * 0.7), y: cy + b + tailH * 0.92 };
  const y1 = edgeY(x1) - bw / 2, y2 = edgeY(x2) - bw / 2;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'tail'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const fill = document.createElementNS(SVG_NS, 'path');
  fill.setAttribute('d', `M${x1} ${y1 - bw} L${tip.x} ${tip.y} L${x2} ${y2 - bw} Z`);
  fill.setAttribute('fill', '#FBFBFA');
  const edge = document.createElementNS(SVG_NS, 'path');
  edge.setAttribute('d', `M${x1} ${y1} L${tip.x} ${tip.y} L${x2} ${y2}`);
  edge.setAttribute('fill', 'none'); edge.setAttribute('stroke', '#0D0B0A');
  edge.setAttribute('stroke-width', bw); edge.setAttribute('stroke-linejoin', 'round');
  svg.append(fill, edge);
  art.appendChild(svg);
  art.style.transformOrigin = `${tip.x}px ${tip.y}px`;
  const fx = lineFx(view);
  if (fx) {
    timeline.add(art, [
      { opacity: 0, transform: 'scale(0.25)', easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      { opacity: 1, transform: 'scale(1.05)', offset: 0.7, easing: 'ease-in-out' },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: fx.ms(340) }, fx.start);
  }
}

/* Bounce: the line sized to fill; its words drop in one at a time and stay. */
function buildBounce(view) {
  resetStage('bounce');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.textContent = '';
  const spans = words.map((w, i) => {
    if (i) el.appendChild(document.createTextNode(' '));
    const s = document.createElement('span');
    s.className = 'bw'; s.dataset.c = String(i % 3); s.textContent = w;
    el.appendChild(s);
    return s;
  });
  stage.replaceChildren(el);
  fillFit(el, W * 0.9, (H - 104) * Math.min(1, 0.72 * currentScale), H * 0.3 * currentScale);
  const fx = lineFx(view);
  if (!fx) return;
  // Each word touches down as it is sung (halfway through its fall and bounce) and is still before the line ends.
  const anim = Math.min(420, Math.max(fx.dur * 0.3, Math.min(120, fx.dur)));
  const at = wordStarts(words, fx.dur * 0.7, view);
  spans.forEach((s, k) => {
    const delay = Math.max(0, Math.min(fx.dur - anim, at[k] - anim / 2));
    timeline.add(s, [
      { opacity: 0, transform: 'translateY(-0.75em)', easing: 'cubic-bezier(0.5, 0, 1, 0.6)' },
      { opacity: 1, transform: 'translateY(0)', offset: 0.5, easing: 'cubic-bezier(0, 0.4, 0.5, 1)' },
      { opacity: 1, transform: 'translateY(-0.17em)', offset: 0.74, easing: 'cubic-bezier(0.5, 0, 1, 0.6)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { delay, duration: anim }, fx.start);
  });
}

/* Flipboard: a split-flap board in capitals, one character per cell, flipping left to right. */
const flipCanvas = document.createElement('canvas').getContext('2d');
function flipMetrics(el, chars) {
  const cs = getComputedStyle(el);
  flipCanvas.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
  let w = 0, asc = 0, desc = 0;
  for (const ch of new Set(chars)) {
    if (!ch.trim()) continue;
    const m = flipCanvas.measureText(ch);
    w = Math.max(w, m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    asc = Math.max(asc, m.actualBoundingBoxAscent); desc = Math.max(desc, m.actualBoundingBoxDescent);
  }
  const f = flipCanvas.measureText('H');
  // Cell width: the widest character plus a margin. Height: every glyph, accents included, plus a margin.
  return {
    kw: Math.max(w, 30) / 100 + 0.16, kh: Math.max((asc + desc) / 100, 0.75) + 0.3,
    asc: asc / 100, desc: desc / 100, fa: f.fontBoundingBoxAscent / 100, fd: f.fontBoundingBoxDescent / 100,
  };
}
/* Rows of at most `cols` characters, keeping words whole where they fit. */
function flipRows(text, cols) {
  const rows = [];
  let row = [], broke = false;
  for (let w of text.split(' ').filter(Boolean).map((x) => [...x])) {
    while (w.length > cols) {
      if (row.length) { rows.push(row); row = []; }
      rows.push(w.slice(0, cols)); w = w.slice(cols); broke = true;
    }
    if (!w.length) continue;
    if (!row.length) row = w;
    else if (row.length + 1 + w.length <= cols) row = [...row, ' ', ...w];
    else { rows.push(row); row = w; }
  }
  if (row.length) rows.push(row);
  return { rows: rows.length ? rows : [[' ']], broke };
}
function fillBoard(board, rows, cols, px, M, centre) {
  const pad = 0.32, g = 0.1 * M.kw + 0.03;
  board.style.fontSize = px + 'px';
  board.style.setProperty('--cols', cols);
  board.style.setProperty('--cw', M.kw + 'em'); board.style.setProperty('--ch', M.kh + 'em');
  board.style.setProperty('--g', g + 'em'); board.style.setProperty('--rg', g * 1.3 + 'em');
  board.style.setProperty('--pad', pad + 'em');
  // Centre the glyphs' ink (capitals, accents and descenders) in each cell.
  const base = (M.kh - (M.fa + M.fd)) / 2 + M.fa;
  board.style.setProperty('--shift', (M.kh / 2 - (base + (M.desc - M.asc) / 2)) + 'em');
  const cells = [];
  const frag = document.createDocumentFragment();
  rows.forEach((row, r) => {
    const off = centre ? Math.floor((cols - row.length) / 2) : 0;
    for (let c = 0; c < cols; c++) {
      const ch = row[c - off] ?? ' ';
      const cell = document.createElement('span');
      cell.className = 'cell'; cell.setAttribute('aria-hidden', 'true');
      let glyph = null;
      if (ch.trim()) {
        glyph = document.createElement('span');
        glyph.className = 'ch'; glyph.textContent = ch;
        cell.appendChild(glyph);
      }
      frag.appendChild(cell);
      cells.push({ glyph, r, c });
    }
  });
  board.appendChild(frag);
  return { cells, wU: cols * M.kw + (cols - 1) * g + 2 * pad, hU: rows.length * M.kh + (rows.length - 1) * g * 1.3 + 2 * pad };
}
function buildFlipboard(view) {
  resetStage('flipboard');
  const H = screenH(), W = screenW();
  const text = lineText(view);
  const board = currentEl(view);
  board.classList.add('board');
  board.textContent = '';
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = text;   // read once, as words
  board.appendChild(sr);
  stage.replaceChildren(board);
  const upper = getComputedStyle(board).textTransform === 'uppercase';
  const shown = (t) => (upper ? t.toLocaleUpperCase('es') : t);
  const prevText = view.idx > 0 ? view.lines[view.idx - 1].text || '♪' : '';
  const M = flipMetrics(board, [...shown(text + prevText)]);
  const g = 0.1 * M.kw + 0.03, pad = 0.32;
  const availW = W * 0.92, availH = (H - 84 - 24) * Math.min(1, 0.84 * currentScale);
  const maxPx = H * 0.24 * currentScale;
  const size = (cols, n) => Math.min(availW / (cols * M.kw + (cols - 1) * g + 2 * pad), availH / (n * M.kh + (n - 1) * g * 1.3 + 2 * pad), maxPx);
  let best;
  if (text.trim() === '♪') best = { cols: 7, rows: [['♪']], px: size(7, 1), centre: true };
  else {
    // Words stay whole unless that would make the board too small to read; at equal size, fewer rows.
    const chars = [...shown(text)].length;
    let whole = null, split = null;
    for (let cols = 1; cols <= Math.max(1, chars); cols++) {
      const { rows, broke } = flipRows(shown(text), cols);
      const used = Math.max(...rows.map((r) => r.length));
      const px = size(used, rows.length);
      const score = px - rows.length * 0.01;
      const cand = { cols: used, rows, px, score };
      if (broke) { if (!split || score > split.score) split = cand; }
      else if (!whole || score > whole.score) whole = cand;
    }
    best = whole && (whole.px >= Math.max(22, H * 0.03) || !split) ? whole : split;
  }
  const { cells, hU, wU } = fillBoard(board, best.rows, best.cols, best.px, M, best.centre);
  // The line before stays on a dimmed row above, when there is room.
  if (prevText) {
    const pPx = Math.max(12, best.px * 0.36);
    const cols = Math.max(1, Math.floor(((wU * best.px) / pPx - 2 * pad + g) / (M.kw + g)));
    let chars = [...shown(prevText)];
    if (chars.length > cols) {
      chars = chars.slice(0, Math.max(1, cols - 1));
      const sp = chars.lastIndexOf(' ');
      if (sp > cols * 0.5) chars = chars.slice(0, sp);
      chars.push('…');
    }
    const gap = best.px * 0.3;
    const prevH = (M.kh + 2 * pad) * pPx;
    if (prevH + gap + hU * best.px <= (H - 84 - 24) * Math.min(1, 0.92 * currentScale)) {
      const prev = lineEl('', 'context board prev');
      prev.textContent = '';
      const psr = document.createElement('span'); psr.className = 'sr'; psr.textContent = prevText;
      prev.appendChild(psr);
      prev.style.setProperty('--prev-gap', gap + 'px');
      fillBoard(prev, [chars], cols, pPx, M, false);
      stage.insertBefore(prev, board);
    }
  }
  const fx = lineFx(view);
  if (!fx) return;
  const flip = Math.min(240, fx.dur * 0.3);
  const spread = Math.max(0, Math.min(800, fx.dur * 0.55, fx.dur - flip));
  const R = best.rows.length;
  for (const { glyph, r, c } of cells) {
    if (!glyph) continue;
    const delay = spread * 0.9 * (best.cols > 1 ? c / (best.cols - 1) : 0) + spread * 0.1 * (R > 1 ? r / (R - 1) : 0);
    timeline.add(glyph, [
      { transform: 'rotateX(-90deg)', opacity: 0 },
      { transform: 'rotateX(-90deg)', opacity: 1, offset: 0.01 },
      { transform: 'rotateX(14deg)', offset: 0.72 },
      { transform: 'rotateX(0deg)' },
    ], { delay, duration: flip }, fx.start);
  }
}

/* Label maker: each word on its own strip of embossed tape, a degree or two off straight. */
const TAPE_TILT = [-1.6, 1.1, -0.7, 1.8, -1.2, 0.8, -1.9, 1.4];
function buildLabel(view) {
  resetStage('labelmaker');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  el.classList.add('tapes');
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.textContent = '';
  const first = Math.max(view.idx, 0) * 3;
  const tapes = words.map((w, i) => {
    if (i) el.appendChild(document.createTextNode(' '));
    const t = document.createElement('span');
    t.className = 'tape'; t.textContent = w;
    t.style.rotate = TAPE_TILT[(first + i) % TAPE_TILT.length] + 'deg';
    el.appendChild(t);
    return t;
  });
  stage.replaceChildren(el);
  fillFit(el, W * 0.88, (H - 104) * Math.min(1, 0.7 * currentScale), H * 0.2 * currentScale);
  keepClear(el, 0.5);
  const fx = lineFx(view);
  if (!fx) return;
  const anim = Math.min(180, fx.dur * 0.4);
  const step = tapes.length > 1 ? Math.max(0, Math.min(110, (Math.min(fx.dur * 0.5, 1100) - anim) / (tapes.length - 1))) : 0;
  tapes.forEach((t, i) => timeline.add(t, [
    { opacity: 0, transform: 'translateY(-0.3em) scale(1.08)' },
    { opacity: 1, transform: 'translateY(0.03em) scale(0.99)', offset: 0.7 },
    { opacity: 1, transform: 'none' },
  ], { delay: step * i, duration: anim }, fx.start));
}

/* Echo: the line solid, with three outlined copies stacked behind it that spring out on each new line. */
function buildEcho(view) {
  resetStage('echo');
  const H = screenH(), W = screenW();
  const cur = currentEl(view);
  const text = cur.textContent;
  cur.textContent = '';
  const main = document.createElement('span');
  main.className = 'echo-main'; main.textContent = text;
  cur.appendChild(main);
  const nxt = nextEl(view);
  stage.append(cur, nxt);
  fitHeight(nxt, H * 0.12);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.024;
  fillFit(cur, W * 0.84, usable * Math.min(1, 0.76 * currentScale), H * 0.3 * currentScale);
  // Copies are added after sizing (their offsets would otherwise count as overflow); screen readers skip them.
  const copies = [3, 2, 1].map((k) => {
    const c = document.createElement('span');
    c.className = 'echo-copy e' + k; c.dataset.k = String(k); c.textContent = text;
    c.setAttribute('aria-hidden', 'true');
    return c;
  });
  cur.prepend(...copies);
  keepClear(cur, 0.14);
  const fx = lineFx(view);
  if (!fx) return;
  const duration = Math.max(1, Math.min(560, fx.dur - 90));
  for (const c of copies) {
    const k = Number(c.dataset.k), d = 0.05 * k, op = [1, 0.72, 0.45][k - 1];
    timeline.add(c, [
      { transform: 'translate(0em, 0em)', opacity: 0 },
      { transform: `translate(${d * 1.7}em, ${d * 1.7}em)`, opacity: op, offset: 0.45, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
      { transform: `translate(${d * 0.85}em, ${d * 0.85}em)`, opacity: op, offset: 0.75 },
      { transform: `translate(${d}em, ${d}em)`, opacity: op },
    ], { delay: (k - 1) * Math.min(45, fx.dur * 0.04), duration }, fx.start);
  }
}

/* Sticky notes: each line on its own note; the two before it peek out behind, dimmed. */
const NOTE_TILT = [-3.2, 2.6, -1.8, 3.4, -2.6, 1.9];
const NOTE_SPOTS = [{ x: 0, y: 0 }, { x: -0.11, y: -0.065 }, { x: 0.1, y: -0.1 }, { x: 0.18, y: -0.2 }];
function buildNotes(view) {
  resetStage('stickynotes');
  const H = screenH(), W = screenW();
  const { lines, idx } = view;
  const fsr = $('btnFs').getBoundingClientRect();
  const tilt = (i) => NOTE_TILT[((i % 6) + 6) % 6];
  const place = (spot, i, side) => `translate(${spot.x * side}px, ${spot.y * side}px) rotate(${tilt(i)}deg)`;
  const cx = W / 2, cy = 84 + (H - 84 - 24) / 2;
  const tall = isPortrait() ? 1.3 : 1;          // portrait: a taller note uses the height
  let side = Math.min(W * (isPortrait() ? 0.74 : 0.56), ((H - 84 - 24) * 0.84) / tall);
  let notes = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    stage.replaceChildren();
    notes = [];
    for (let back = 2; back >= 0; back--) {
      const i = idx - back;
      if (back > 0 && i < 0) continue;            // nothing sung before it yet
      const n = document.createElement('div');
      n.className = 'note' + (back ? ' back' : ' front');
      n.dataset.tone = String((((i < 0 ? 0 : i) % 3) + 3) % 3);
      Object.assign(n.style, { width: side + 'px', height: side * tall + 'px', left: cx - side / 2 + 'px', top: cy - (side * tall) / 2 + 'px' });
      n.style.setProperty('--note-pad', side * 0.09 + 'px');
      n.style.transform = place(NOTE_SPOTS[back], i, side);
      const line = back ? lineEl(lines[i].text, 'context') : currentEl(view);
      n.appendChild(line);
      if (back) {
        const shade = document.createElement('div'); shade.className = 'shade';
        n.appendChild(shade);
      }
      stage.appendChild(n);
      fillFit(line, side * 0.82, (side * tall - side * 0.18) * (back ? 1 : Math.min(1, 0.8 * currentScale)), H * 0.22 * currentScale);
      notes.push({ el: n, back, i, line });
    }
    const boxes = notes.map((n) => n.el.getBoundingClientRect());
    const front = textBox(notes[notes.length - 1].line);
    const inside = boxes.every((b) => b.left >= 8 && b.right <= W - 8 && b.top >= 8 && b.bottom <= H - 8);
    const under = fsr.width > 0 && boxes.some((b) => b.right > fsr.left - 6 && b.top < fsr.bottom + 6)
      && front.right > fsr.left - 6 && front.top < fsr.bottom + 6;
    if (inside && !under) break;
    side *= 0.93;
  }
  const fx = lineFx(view);
  if (!fx) return;
  const d = fx.ms(440);
  for (const { el, back, i } of notes) {
    const to = place(NOTE_SPOTS[back], i, side);
    if (!back) {
      timeline.add(el, [
        { opacity: 0, transform: `translate(0px, ${-0.35 * side}px) rotate(${tilt(i) - 9}deg) scale(1.06)`, easing: 'cubic-bezier(0.3, 0.1, 0.4, 1)' },
        { opacity: 1, transform: `translate(0px, ${0.012 * side}px) rotate(${tilt(i) + 0.8}deg) scale(1)`, offset: 0.78 },
        { opacity: 1, transform: to },
      ], { duration: d }, fx.start);
    } else {
      // the notes underneath move back one place as the new one lands
      timeline.add(el, [{ transform: place(NOTE_SPOTS[back - 1], i, side) }, { transform: to }], { duration: d, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)' }, fx.start);
      if (back === 1) timeline.add(el.querySelector('.shade'), [{ opacity: 0 }, { opacity: 1 }], { duration: d }, fx.start);
    }
  }
  // The note that was third slides away and fades.
  if (idx - 3 >= 0) {
    const n = document.createElement('div');
    n.className = 'note gone'; n.dataset.tone = String((idx - 3) % 3); n.setAttribute('aria-hidden', 'true');
    Object.assign(n.style, { width: side + 'px', height: side * tall + 'px', left: cx - side / 2 + 'px', top: cy - (side * tall) / 2 + 'px', opacity: '0' });
    const shade = document.createElement('div'); shade.className = 'shade';
    n.appendChild(shade);
    stage.prepend(n);
    timeline.add(n, [
      { opacity: 1, transform: place(NOTE_SPOTS[2], idx - 3, side) },
      { opacity: 0, transform: place(NOTE_SPOTS[3], idx - 3, side) },
    ], { duration: d }, fx.start);
  }
}

/* ---------- Six styles added 12 Dec: Bold (Slant, Underline, Headline), Playful (Receipt, Wavy, Stamp) ---------- */
// Same rules as the others: one entrance effect per line on the song clock (lineFx), nothing moving once it
// has finished, and with reduced motion or untimed lyrics the line is simply shown.

/* Slant: the line on a tilted band of colour that runs off both edges of the screen; the next line below. */
function buildSlant(view) {
  resetStage('slant');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  el.style.rotate = '2.4deg';   // right side down, away from the full-screen button
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.12);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.09;
  fillFit(el, W * 0.84, usable * Math.min(1, 0.72 * currentScale), H * 0.28 * currentScale);
  keepClear(el, 0.24);
  const fx = lineFx(view);
  if (fx) {
    // the band sweeps in from the left, uncovering the line
    timeline.add(el, [{ clipPath: 'inset(-0.1em 100% -0.1em -100vmax)' }, { clipPath: 'inset(-0.1em -100vmax -0.1em -100vmax)' }],
      { duration: fx.ms(380), easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' }, fx.start);
  }
}

/* Underline: the line large; a thick bar slides under each word as it is sung, and stops under the last.
   Without motion every word is underlined. */
function buildUnderline(view) {
  resetStage('underline');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.textContent = '';
  const spans = words.map((w, i) => {
    if (i) el.appendChild(document.createTextNode(' '));
    const s = document.createElement('span');
    s.className = 'uw';
    const base = document.createElement('span'); base.className = 'ub'; base.setAttribute('aria-hidden', 'true');
    s.append(base, w);   // an empty inline-block sits on the baseline: its top is where the baseline is
    el.appendChild(s);
    return s;
  });
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.12);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.03;
  fillFit(el, W * 0.88, usable * Math.min(1, 0.74 * currentScale), H * 0.3 * currentScale);
  const fx = lineFx(view);
  if (!fx) { el.classList.add('ruled'); return; }
  const sr = stage.getBoundingClientRect(), px = parseFloat(getComputedStyle(el).fontSize);
  const at = spans.map((s) => {
    const r = s.getBoundingClientRect(), b = s.firstChild.getBoundingClientRect();
    return `translate(${r.left - sr.left}px, ${b.top - sr.top + px * 0.2}px) scaleX(${r.width / 100})`;
  });
  const bar = document.createElement('div');
  bar.className = 'ubar'; bar.setAttribute('aria-hidden', 'true');
  bar.style.height = Math.max(3, px * 0.08) + 'px';
  stage.appendChild(bar);
  const starts = wordStarts(words, fx.dur * 0.85, view);
  const D = Math.max(1, Math.min(fx.dur, starts[starts.length - 1] + 200)), move = Math.min(160, D * 0.2) / D;
  const ons = starts.map((t) => Math.min(1, t / D));
  const frames = [{ transform: at[0], opacity: 0, offset: 0 }, { transform: at[0], opacity: 0, offset: ons[0] },
    { transform: at[0], opacity: 1, offset: Math.min(1, ons[0] + move) }];
  for (let k = 1; k < at.length; k++) {
    const from = Math.max(ons[k], frames[frames.length - 1].offset);
    const to = Math.min(1, from + move, k + 1 < ons.length ? Math.max(from, ons[k + 1]) : 1);
    frames.push({ transform: at[k - 1], opacity: 1, offset: from }, { transform: at[k], opacity: 1, offset: to });
  }
  frames.push({ transform: at[at.length - 1], opacity: 1, offset: 1 });
  timeline.add(bar, frames, { duration: D, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }, fx.start);
}

/* Headline: a newspaper front page. Ink on newsprint between a heavy rule and a double rule, the next line
   below as the standfirst. The rules draw out from the middle. */
function buildHeadline(view) {
  resetStage('headline');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.12);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.03;
  fillFit(el, W * 0.84, usable * Math.min(1, 0.74 * currentScale), H * 0.26 * currentScale);
  const fx = lineFx(view);
  if (!fx) return;
  for (const pseudoElement of ['::before', '::after']) {
    timeline.add(el, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: fx.ms(460), easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', pseudoElement }, fx.start);
  }
  timeline.add(el, [{ opacity: 0 }, { opacity: 1 }], { duration: fx.ms(260), delay: Math.min(120, fx.dur * 0.2) }, fx.start);
}

/* Receipt: a till roll rising from the bottom edge. The line just sung prints at the bottom, the ones before
   it above in grey; each new line feeds the paper up by one line. */
function buildReceipt(view) {
  resetStage('receipt');
  const H = screenH(), W = screenW(), portrait = isPortrait();
  const strip = document.createElement('div'); strip.className = 'receipt';
  let before = portrait ? 4 : 2;
  if (currentScale > 1.1) before--;
  const { lines, idx } = view;
  for (let i = Math.max(0, idx - before); i < idx; i++) strip.appendChild(lineEl(lines[i].text, 'context' + (idx - i > 1 ? ' far' : '')));
  const rule = document.createElement('div'); rule.className = 'rc-rule'; rule.setAttribute('aria-hidden', 'true');
  const cur = currentEl(view);
  // the time is printed on the dashed line above the line being sung
  const end = rule.cloneNode(), row = document.createElement('div');
  row.className = 'rc-time'; row.append(rule, ...nowIn('rc-now'), end);
  strip.append(row, cur);
  stage.appendChild(strip);
  const sw = Math.min(W * (portrait ? 0.84 : 0.58), 1100);
  strip.style.width = sw + 'px';
  const pad = parseFloat(getComputedStyle(strip).paddingLeft) * 2;
  const top = 84;   // clear of the full-screen button
  fillFit(cur, sw - pad, (H - top - 40) * Math.min(0.62, 0.5 * currentScale), H * 0.16 * currentScale);
  cur.style.maxWidth = 'none';
  let guard = 0;
  while (strip.getBoundingClientRect().top < top && strip.children.length > 2 && guard++ < 8) strip.firstChild.remove();
  const fx = lineFx(view);
  if (!fx) return;
  const feed = cur.getBoundingClientRect().height + parseFloat(getComputedStyle(strip).rowGap || 0) + row.getBoundingClientRect().height;
  timeline.add(strip, [{ transform: `translate(-50%, ${feed}px)` }, { transform: 'translate(-50%, 0)' }],
    { duration: fx.ms(420), easing: 'cubic-bezier(0.25, 0.7, 0.25, 1)' }, fx.start);
}

/* Wavy: the letters sit on a gentle wave, words in two colours; on each new line a ripple runs through them
   once, left to right. */
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((g) => g.segment) : [...s]);
function buildWavy(view) {
  resetStage('wavy');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const text = el.textContent;
  el.textContent = '';
  const vis = document.createElement('span'); vis.className = 'wv'; vis.setAttribute('aria-hidden', 'true');
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = text;
  const letters = [];
  let word = 0;
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    if (/^\s+$/.test(part)) { vis.append(' '); continue; }
    const w = document.createElement('span'); w.className = 'ww'; w.dataset.c = String(word++ % 2);
    for (const g of graphemes(part)) {
      const l = document.createElement('span'); l.className = 'wl'; l.textContent = g;
      l.style.translate = `0 ${(Math.sin(letters.length * 0.62) * 0.065).toFixed(3)}em`;
      w.appendChild(l); letters.push(l);
    }
    vis.appendChild(w);
  }
  el.append(vis, sr);
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.12);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.03;
  fillFit(el, W * 0.88, usable * Math.min(1, 0.72 * currentScale), H * 0.28 * currentScale);
  keepClear(el, 0.1);
  const fx = lineFx(view);
  if (!fx || !letters.length) return;
  const anim = Math.min(300, Math.max(1, fx.dur * 0.3));
  const spread = Math.max(0, Math.min(1000, fx.dur * 0.6) - anim);
  const step = letters.length > 1 ? spread / (letters.length - 1) : 0;
  // With real word times the wave goes through each word as it is sung; else through the whole line at one speed.
  const real = realWords(view, vis.children.length), times = real && [...vis.children].flatMap((w, k) => {
    const n = w.children.length, gap = Math.min(45, (real[k][1] * 0.8) / n);
    return Array.from({ length: n }, (_, i) => Math.min(real[k][0] + i * gap, Math.max(0, fx.dur - anim)));
  });
  letters.forEach((l, i) => timeline.add(l, [
    { transform: 'translateY(0)' },
    { transform: 'translateY(-0.26em)', offset: 0.42, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
    { transform: 'translateY(0.04em)', offset: 0.78 },
    { transform: 'translateY(0)' },
  ], { delay: times ? times[i] : step * i, duration: anim, easing: 'ease-out' }, fx.start));
}

/* Stamp: the line pressed on in a rubber-stamp frame, a few degrees off straight (changing by line), and
   slammed down with a small bounce. The next line sits small below. */
const STAMP_TILT = [-4, 3, -2.5, 4.5, -3.5, 2];
function buildStamp(view) {
  resetStage('stamp');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  el.style.rotate = STAMP_TILT[Math.max(view.idx, 0) % STAMP_TILT.length] + 'deg';
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.1);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.08;
  fillFit(el, W * 0.76, usable * Math.min(1, 0.66 * currentScale), H * 0.24 * currentScale);
  keepClear(el, 0.62);
  const fx = lineFx(view);
  if (!fx) return;
  timeline.add(el, [
    { opacity: 0, transform: 'scale(1.7)', easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' },
    { opacity: 1, transform: 'scale(0.96)', offset: 0.62, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
    { opacity: 1, transform: 'scale(1)' },
  ], { duration: fx.ms(300) }, fx.start);
}

/* ---------- Twelve styles added 19 Dec (Miguel: "add all twelve", from the new-styles research) ----------
   Batch 1: Cover (Classic), Haze (Calm), Caption (Bold). */

/* Words of a line as spans (class `cls`), with the spaces between them kept as text. */
function wordSpans(el, cls) {
  const words = el.textContent.split(/\s+/).filter(Boolean);
  el.textContent = '';
  return words.map((w, i) => {
    if (i) el.appendChild(document.createTextNode(' '));
    const s = document.createElement('span');
    s.className = cls; s.textContent = w;
    el.appendChild(s);
    return s;
  });
}
/* Shrink a line until none of its words has to be broken across rows (down to minPx; a word too long even then
   may break, as everywhere else). */
function keepWords(el, minPx = 16) {
  el.style.overflowWrap = 'normal';
  let size = parseFloat(getComputedStyle(el).fontSize), guard = 0;
  while (el.scrollWidth > el.clientWidth + 1 && size > minPx && guard++ < 40) { size *= 0.93; el.style.fontSize = size + 'px'; }
  if (el.scrollWidth > el.clientWidth + 1) el.style.overflowWrap = '';
}
/* Cover: the song's cover beside the lyrics (landscape) or above them (portrait), as Spotify's own lyrics view
   and Apple Music now show it. Spotify's rules for showing cover art (developer.spotify.com design guidelines): the
   whole cover, never cropped, blurred, moved or drawn over, with 4 to 8 px rounded corners. So the cover is one
   still image: it never animates and nothing sits on it, and object-fit: contain keeps a cover that is not square
   whole. One <img> is kept from line to line, so a new line never reloads or flashes it. No cover (or one that
   fails to load), or no room for one (a short screen, the Style panel open), and the lyrics take the whole screen. */
const coverArt = { img: null, url: '' };
function coverImage(url) {
  if (!coverArt.img) {
    const img = coverArt.img = new Image();
    img.className = 'cv-img'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    img.addEventListener('error', () => { if (coverArt.url) artFailed.add(coverArt.url); invalidate(); render(); });
  }
  if (coverArt.url !== url) { coverArt.url = url; coverArt.img.src = url; }
  return coverArt.img;
}
// The cover's side: as large as leaves the lyrics room.
const coverSide = () => (isPortrait() ? Math.min(screenW() * 0.6, screenH() * 0.34) : Math.min(screenH() * 0.6, screenW() * 0.36));
const coverReady = () => { const url = coverOf(player.item); return !!url && !artFailed.has(url); };
/* Starts the stage with the cover at this size, its song and artists under it, and an empty column for the lyrics beside it
   (below it, upright). Under 96 px the cover is left out. Returns the column, the room the lyrics have, and the cover's side
   (0: none). */
function coverFrame(size) {
  const H = screenH(), W = screenW(), portrait = isPortrait(), side = Math.round(size), art = side >= 96;
  resetStage('cover');
  stage.dataset.art = art ? 'yes' : 'no';
  let w = W * 0.84, h = H - 104;
  if (art) {
    const fig = document.createElement('div');
    fig.className = 'cv-side'; fig.setAttribute('aria-hidden', 'true');
    fig.style.setProperty('--side', side + 'px');
    const img = coverImage(coverOf(player.item));
    const cap = document.createElement('div'); cap.className = 'cv-cap';
    const t = document.createElement('span'); t.textContent = player.item?.name || '';
    const a = document.createElement('span'); a.textContent = (player.item?.artists || []).map((x) => x.name).join(', ');
    cap.append(t, a);
    fig.append(img, cap);
    stage.appendChild(fig);
    if (portrait) { w = W * 0.86; h = H - 76 - side - cap.getBoundingClientRect().height - H * 0.05 - 28; }
    else w = W * 0.88 - side - W * 0.05;
  }
  const col = document.createElement('div');
  col.className = 'cv-text';
  if (art) col.style.width = w + 'px';
  stage.appendChild(col);
  return { col, w, h, side: art ? side : 0 };
}
/* Draws the cover and the lyrics round the current line, still. Sleeve (special2.js) uses it too whenever nothing may move,
   so the two look the same. Returns the lyrics column, the current line in it, and the cover's side (0: none). */
function coverStage(view) {
  const H = screenH(), portrait = isPortrait();
  const { lines, idx } = view;
  let drawn = null;
  // A line too long to read beside the cover shrinks it, or leaves it out.
  for (const k of coverReady() ? [1, 0.72, 0] : [0]) {
    const { col, w: textW, h: textH, side } = coverFrame(coverSide() * k);
    const before = portrait || currentScale > 1.1 ? 0 : 1, after = portrait ? 1 : currentScale > 1.1 ? 1 : 2;
    let current = null;
    for (let i = idx - before; i <= idx + after; i++) {
      let el;
      if (i === idx) el = current = currentEl(view);
      else if (i >= 0 && i < lines.length) el = lineEl(lines[i].text, 'context' + (Math.abs(i - idx) > 1 ? ' far' : ''));
      else { el = lineEl(' ', 'context'); el.style.visibility = 'hidden'; }   // keeps the current line in place
      col.appendChild(el);
    }
    const cap = Math.min(H * (portrait ? 0.075 : 0.1), textW * 0.13) * currentScale * fontFit();
    const px = fillFit(current, textW, textH * Math.min(1, 0.58 * currentScale), cap);
    // neighbouring lines a little over half the current line's size
    for (const c of col.querySelectorAll('.context')) { c.style.fontSize = Math.max(15, Math.min(px * 0.56, cap * 0.5)) + 'px'; keepWords(c, 13); }
    // drop the furthest neighbouring lines until the column fits
    for (let g = 0; g < 6 && col.getBoundingClientRect().height > textH + 1; g++) {
      const kids = [...col.children], ci = kids.indexOf(current);
      const afterN = kids.length - 1 - ci;
      if (ci <= 0 && afterN <= 0) break;
      (afterN >= ci ? kids[kids.length - 1] : kids[0]).remove();
    }
    // a line that would be too small beside the cover gets more room (a smaller cover, then none)
    drawn = { col, cur: current, side };
    if (!side || px >= Math.min(26, cap * 0.5) || k === 0) break;
  }
  return drawn;
}
function buildCover(view) {
  const { cur } = coverStage(view);
  // the new line rises into place (on the song clock, so pause and seek hold it); the cover never moves
  const fx = lineFx(view);
  if (fx && cur) timeline.add(cur, [{ opacity: 0, transform: 'translateY(0.3em)' }, { opacity: 1, transform: 'none' }],
    { duration: fx.ms(360), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, fx.start);
}

/* Haze: a calm column; the further a line is from the one being sung, the smaller, fainter and softer it is (a
   glow of its own colour round crisp letters on lines two or more away: a real blur took them below 3:1). The words
   of the current line brighten as they are sung. The background is a still, soft wash of colour (from the cover with
   "All from cover"). Neighbouring lines keep their measured colours (4:1 next to the current line, 3:1 further). */
function buildHaze(view) {
  resetStage('haze');
  const portrait = isPortrait();
  let before = portrait ? 3 : 2, after = portrait ? 4 : 3;
  if (currentScale > 1.1) { before--; after--; }
  const { lines, idx } = view;
  const frag = document.createDocumentFragment();
  let current = null;
  for (let i = idx - before; i <= idx + after; i++) {
    let el;
    if (i === idx) el = current = currentEl(view);
    else if (i >= 0 && i < lines.length) el = lineEl(lines[i].text, 'context' + (Math.abs(i - idx) > 1 ? ' far' : ''));
    else { el = lineEl(' ', 'context'); el.style.visibility = 'hidden'; }
    if (i !== idx && el.textContent !== '♪') el.dataset.d = String(Math.min(3, Math.abs(i - idx)));   // a glow would swamp a lone ♪
    frag.appendChild(el);
  }
  stage.replaceChildren(frag);
  const spans = current.classList.contains('idle') ? [] : wordSpans(current, 'hw');
  fitHeight(current, screenH() * 0.42);
  for (const el of stage.children) keepWords(el, el === current ? 18 : 13);
  trimToFit(current);
  const fx = lineFx(view);
  if (!fx) return;
  timeline.add(current, [{ opacity: 0, transform: 'translateY(0.25em)' }, { opacity: 1, transform: 'none' }],
    { duration: fx.ms(420), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, fx.start);
  // Each word brightens at its start (one 1 ms step, held by fill: see Focus) over the first 85% of the line.
  const cs = getComputedStyle(root);
  const dim = cs.getPropertyValue('--unlit').trim(), lit = cs.getPropertyValue('--cur').trim();
  const at = wordStarts(spans.map((s) => s.textContent), fx.ms(fx.dur * 0.85), view);
  spans.forEach((s, k) => timeline.add(s, [{ color: dim }, { color: lit }], { delay: at[k], duration: 1 }, fx.start));
}

/* Caption: the line two or three words at a time, in heavy outlined capitals as in short-video captions; the word
   being sung turns amber and grows a little. Words are never split between pieces, every piece of a line is the same
   size, and a grown word stays inside the box. The pieces are decoration (aria-hidden); a hidden copy of the whole
   line is what screen readers read. With reduced motion or untimed lyrics the whole line shows at once. */
function captionChunks(words, maxChunks) {
  const k = Math.max(1, Math.min(Math.ceil(words.length / 3), maxChunks));
  const base = Math.floor(words.length / k), extra = words.length % k;
  const out = [];
  for (let i = 0, at = 0; i < k; i++) { const n = base + (i < extra ? 1 : 0); out.push(words.slice(at, at + n)); at += n; }
  return out.filter((c) => c.length);
}
const CAPTION_GROW = 1.08;
function buildCaption(view) {
  resetStage('caption');
  const H = screenH();
  const { lines, idx } = view;
  const box = document.createElement('div');
  box.className = 'line current cap-box' + (idx < 0 ? ' idle' : '');
  box.setAttribute('aria-hidden', 'true');
  const text = idx >= 0 ? lines[idx].text || '♪' : '♪';
  if (MARKS.test(text)) box.classList.add('marks');
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = text;
  stage.append(box, sr);
  const boxR = box.getBoundingClientRect();
  const maxPx = H * 0.17 * currentScale * fontFit();
  const piece = (words) => {
    const c = document.createElement('div');
    c.className = 'cap-chunk';
    const spans = words.map((w, i) => {
      if (i) c.append(' ');
      const s = document.createElement('span'); s.className = 'cw'; s.textContent = w;
      c.appendChild(s);
      return s;
    });
    box.appendChild(c);
    return { c, spans };
  };
  // every piece at the size the largest of them fits, with room for a grown word
  const fitAll = (ps) => {
    const px = Math.min(...ps.map(({ c }) => fillFit(c, boxR.width / CAPTION_GROW, boxR.height * 0.7, maxPx)));
    ps.forEach(({ c }) => { c.style.fontSize = px + 'px'; });
  };
  const fx = lineFx(view);
  if (!fx) {
    box.classList.add('whole');
    fitAll([piece(text.split(/\s+/).filter(Boolean))]);
    return;
  }
  const words = text.split(/\s+/).filter(Boolean);
  const D = fx.ms(fx.dur * 0.85);
  const ps = captionChunks(words, Math.max(1, Math.floor(fx.dur / 300))).map(piece);
  fitAll(ps);
  const at = wordStarts(words, D, view);
  const cs = getComputedStyle(root);
  const plain = cs.getPropertyValue('--cur').trim(), lit = cs.getPropertyValue('--lit').trim();
  let w = 0;
  ps.forEach(({ c, spans }, k) => {
    const a = at[w], last = k === ps.length - 1;
    const b = last ? null : at[w + spans.length];
    const pop = Math.max(1, Math.min(110, ((b ?? D) - a) / 3));
    timeline.add(c, [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }],
      { delay: a, duration: pop, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }, fx.start);
    // fill 'forwards': until it starts, the animation above decides
    if (!last) timeline.add(c, [{ opacity: 1 }, { opacity: 0 }], { delay: b, duration: 1, fill: 'forwards' }, fx.start);
    spans.forEach((s, j) => {
      const on = at[w], next = w + 1 < words.length ? at[w + 1] : null;
      // colour in one 1 ms step (colour cannot run off the main thread); the grow is a short transform
      timeline.add(s, [{ color: plain }, { color: lit }], { delay: on, duration: 1 }, fx.start);
      timeline.add(s, [{ transform: 'none' }, { transform: `scale(${CAPTION_GROW})` }],
        { delay: on, duration: Math.max(1, Math.min(80, ((next ?? D) - on) / 2)), easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }, fx.start);
      if (next !== null) timeline.add(s, [{ color: lit, transform: `scale(${CAPTION_GROW})` }, { color: plain, transform: 'none' }],
        { delay: next, duration: 1, fill: 'forwards' }, fx.start);
      w++;
    });
  });
}

/* Batch 2 (19 Dec): Swell (Bold), Instant (Playful), Rewind (Playful). */

/* Swell: the whole line large; each word starts thin and dim and swells to heavy as it is sung, then holds. Every
   word sits in a box as wide as the word at its heaviest, so the line never reflows as words grow. The weight
   changes in three steps per word and the colour in one (not one animation across the line: see Focus). A font
   with a single weight only changes colour. */
function buildSwell(view) {
  resetStage('swell');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const spans = el.classList.contains('idle') ? [] : wordSpans(el, 'sw');
  stage.replaceChildren(el);
  fillFit(el, W * 0.88, (H - 104) * Math.min(1, 0.74 * currentScale), H * 0.28 * currentScale);
  keepClear(el, 0);
  const fx = lineFx(view);
  if (!fx || !spans.length) return;
  const ws = spans.map((s) => s.getBoundingClientRect().width);   // laid out at the heaviest weight
  spans.forEach((s, i) => { s.style.width = ws[i] + 'px'; });
  const cs = getComputedStyle(root);
  const heavy = parseFloat(cs.getPropertyValue('--line-weight')) || 800;
  const light = heavy > 500 ? 300 : heavy;
  const dim = cs.getPropertyValue('--unlit').trim(), lit = cs.getPropertyValue('--cur').trim();
  const D = fx.ms(fx.dur * 0.85), at = wordStarts(spans.map((s) => s.textContent), D, view);
  spans.forEach((s, k) => {
    const next = k + 1 < at.length ? at[k + 1] : D;
    timeline.add(s, [{ color: dim }, { color: lit }], { delay: at[k], duration: 1 }, fx.start);
    if (light !== heavy) timeline.add(s, [{ fontWeight: light }, { fontWeight: heavy }],
      { delay: at[k], duration: Math.max(1, Math.min(240, (next - at[k]) * 0.8)), easing: 'steps(3, end)' }, fx.start);
  });
}

/* Instant: the song's cover as an instant photo, straight and still, with the line handwritten on the white strip
   under it; the photos of the lines before lie face down behind it, tilted. Spotify's cover rules hold: the cover is
   whole (contain), never tilted, moved or drawn on, with 4 px corners; only the blank backs behind are tilted. No
   cover (or one that fails): the photo is an undeveloped grey. The line writes itself in from the left; the next
   line sits small below. A line too long for the strip gets a smaller photo and a deeper strip. */
const INSTANT_BACKS = [[-7, -0.07, 0.03], [5.5, 0.06, -0.02]];   // tilt (deg), shift across and down (share of the photo)
function buildInstant(view) {
  const H = screenH(), W = screenW(), portrait = isPortrait();
  const url = coverOf(player.item);
  const hasCover = !!url && !artFailed.has(url);
  let P = 0, el = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    resetStage('instant');
    const nxt = nextEl(view);
    stage.appendChild(nxt);
    fitHeight(nxt, H * 0.1);
    const T = H - 76 - 28 - nxt.getBoundingClientRect().height - H * 0.04;   // height for the photo and its frame
    if (!attempt) P = portrait ? Math.min(W * 0.7, T * 0.62) : Math.min(T * 0.66, W * 0.42);
    const pad = Math.round(P * 0.06);
    // the strip under the photo: an instant photo's proportions, deeper only when the line needs it
    const S = Math.max(P * 0.3, Math.min(attempt ? P * 1.1 : P * 0.36, T - P - pad));
    const wrap = document.createElement('div');
    wrap.className = 'ins-wrap';
    wrap.style.setProperty('--p', P + 'px'); wrap.style.setProperty('--pad', pad + 'px'); wrap.style.setProperty('--strip', S + 'px');
    wrap.style.setProperty('--side', P + 'px');
    INSTANT_BACKS.forEach(([deg, dx, dy], i) => {
      if (view.idx - i - 1 < 0) return;   // only as many backs as lines already sung
      const b = document.createElement('div');
      b.className = 'ins-back'; b.setAttribute('aria-hidden', 'true');
      b.style.transform = `translate(${dx * P}px, ${dy * P}px) rotate(${deg}deg)`;
      wrap.appendChild(b);
    });
    const frame = document.createElement('div'); frame.className = 'ins-frame';
    let photo;
    if (hasCover) photo = coverImage(url);
    else { photo = document.createElement('div'); photo.className = 'ins-blank'; }
    photo.setAttribute('aria-hidden', 'true');
    const strip = document.createElement('div'); strip.className = 'ins-strip';
    el = currentEl(view);
    strip.appendChild(el);
    frame.append(photo, strip);
    wrap.appendChild(frame);
    stage.insertBefore(wrap, nxt);
    const px = fillFit(el, P * 0.98, S * 0.86, Math.max(18, S * 0.5) * currentScale);
    if (px >= 22 || attempt === 3) break;
    P *= 0.82;
  }
  const fx = lineFx(view);
  if (fx) timeline.add(el, [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)' }],
    { duration: fx.ms(Math.min(650, fx.dur * 0.5)), easing: 'cubic-bezier(0.3, 0.4, 0.4, 1)' }, fx.start);
}

/* Rewind: a home-video tape. Scanlines, letters split into red and blue edges, PLAY in the corner (PAUSE while
   paused), and one tracking glitch as each new line arrives: the line jolts sideways and a band of noise rolls down
   the screen (both transforms, over within 260 ms). The next line sits small below. */
function buildRewind(view) {
  resetStage('rewind');
  const H = screenH(), W = screenW();
  const osd = document.createElement('div'); osd.className = 'rw-osd'; osd.setAttribute('aria-hidden', 'true');
  const play = document.createElement('span'); play.className = 'rw-play'; play.textContent = 'PLAY ▶';
  const pause = document.createElement('span'); pause.className = 'rw-pause'; pause.textContent = 'PAUSE ❚❚';
  osd.append(play, pause, ...nowIn('rw-now'));
  const sp = document.createElement('div'); sp.className = 'rw-sp'; sp.setAttribute('aria-hidden', 'true'); sp.textContent = 'SP';
  const band = document.createElement('div'); band.className = 'rw-band'; band.setAttribute('aria-hidden', 'true');
  const el = currentEl(view), nxt = nextEl(view);
  stage.append(osd, sp, band, el, nxt);
  fitHeight(nxt, H * 0.1);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.04;
  fillFit(el, W * 0.86, usable * Math.min(1, 0.7 * currentScale), H * 0.26 * currentScale);
  keepClear(el, 0.1);
  const fx = lineFx(view);
  if (!fx) return;
  const d = fx.ms(260);
  timeline.add(el, [
    { transform: 'translateX(-0.09em) skewX(-12deg)', opacity: 0.35 },
    { transform: 'translateX(0.06em) skewX(7deg)', opacity: 1, offset: 0.3 },
    { transform: 'translateX(-0.02em) skewX(-2deg)', offset: 0.65 },
    { transform: 'none' },
  ], { duration: d }, fx.start);
  timeline.add(band, [{ transform: 'translateY(-110%)' }, { transform: `translateY(${H + 20}px)` }], { duration: d }, fx.start);
}

/* Batch 3 (19 Dec): Overprint (Playful), LED (Bold), Horizon (Bold). */

/* Overprint: a two-colour print on grainy paper. The line is printed in deep blue with a fluorescent pink pass
   slightly out of register under it (both multiply, so where they overlap the ink is darker, as in print). The blue
   carries the contrast; the pink is decoration (aria-hidden). Each new line's pink pass slides into its resting
   misregistration. The next line sits below in pink-red ink. */
function buildOverprint(view) {
  resetStage('overprint');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const text = el.textContent;
  el.textContent = '';
  const ink = document.createElement('span'); ink.className = 'op-main'; ink.textContent = text;
  el.append(ink);
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.1);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.04;
  fillFit(el, W * 0.84, usable * Math.min(1, 0.7 * currentScale), H * 0.27 * currentScale);
  keepClear(el, 0.12);
  // the pink pass goes in after fitting: its offset would otherwise count as overflow
  const pass = document.createElement('span'); pass.className = 'op-pass'; pass.textContent = text; pass.setAttribute('aria-hidden', 'true');
  el.prepend(pass);
  const fx = lineFx(view);
  if (!fx) return;
  timeline.add(pass, [{ transform: 'translate(0.2em, -0.1em)', opacity: 0 }, { transform: 'translate(0.05em, 0.035em)', opacity: 1 }],
    { duration: fx.ms(320), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, fx.start);
}

/* LED: one line, huge, on a stadium dot-matrix board: glowing dotted letters (Doto) over a grid of unlit LEDs. Each
   new line switches on from left to right in a few columns at a time (a stepped wipe). Only the current line. */
function buildLed(view) {
  resetStage('led');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  stage.replaceChildren(el);
  fillFit(el, W * 0.9, (H - 104) * Math.min(1, 0.78 * currentScale), H * 0.32 * currentScale);
  keepClear(el, 0.1);
  const fx = lineFx(view);
  if (fx) timeline.add(el, [{ clipPath: 'inset(-10% 100% -10% 0)' }, { clipPath: 'inset(-10% 0% -10% 0)' }],
    { duration: fx.ms(Math.min(420, fx.dur * 0.4)), easing: 'steps(12, end)' }, fx.start);
}

/* Horizon: earlier lines lie on a plane tilted away towards a soft horizon glow, smaller and fainter the further
   back they are, fading into the horizon. The line being sung stands flat and large in front of the plane (easy to
   read), with the next line small below it. A new line pushes the others back: the column on the plane slides up it
   (a transform) as the new line rises into place. */
function buildHorizon(view) {
  resetStage('horizon');
  const H = screenH(), W = screenW(), portrait = isPortrait();
  const { lines, idx } = view;
  const flat = document.createElement('div'); flat.className = 'hz-flat';
  const el = currentEl(view), nxt = nextEl(view);
  flat.append(el, nxt);
  const plane = document.createElement('div'); plane.className = 'hz-plane'; plane.setAttribute('aria-hidden', 'true');
  const col = document.createElement('div'); col.className = 'hz-col';
  plane.appendChild(col);
  const back = portrait ? 5 : 4;
  for (let i = Math.max(0, idx - back); i < idx; i++) col.appendChild(lineEl(lines[i].text, 'context hz-past' + (idx - i > 1 ? ' far' : '')));
  stage.append(plane, flat);
  fitHeight(nxt, H * 0.08);
  fillFit(el, W * 0.86, (H - 104) * (portrait ? 0.42 : 0.36) * Math.min(1, currentScale), H * 0.2 * currentScale);
  keepClear(el, 0);
  plane.style.bottom = (H - flat.getBoundingClientRect().top + H * 0.02) + 'px';
  for (const c of col.children) keepWords(c, 13);
  const fx = lineFx(view);
  if (!fx) return;
  timeline.add(el, [{ opacity: 0, transform: 'translateY(0.35em)' }, { opacity: 1, transform: 'none' }],
    { duration: fx.ms(420), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, fx.start);
  const last = col.lastElementChild;
  if (last) timeline.add(col, [{ transform: `translateY(${last.offsetHeight + (parseFloat(getComputedStyle(col).rowGap) || 0)}px)` }, { transform: 'none' }],
    { duration: fx.ms(480), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }, fx.start);
}

/* Batch 4 (19 Dec): Teletext (Playful), Chrome (Bold), Mixtape (Playful). */

/* Teletext: a 1980s TV text page. A header row with a page number (a new page for each line), LYRICAL on a blue
   band and the song's name, then a row of block graphics in teletext's colours. The line being sung is in double
   height (yellow), the line before it in green and the next in cyan, all on black and set from the left. Each new
   page draws in from the top a few rows at a time (a stepped wipe), as a set redraws a page. */
function buildTeletext(view) {
  resetStage('teletext');
  const H = screenH(), W = screenW();
  const { lines, idx } = view;
  const head = document.createElement('div'); head.className = 'tt-head'; head.setAttribute('aria-hidden', 'true');
  const page = document.createElement('span'); page.textContent = 'P' + (101 + (Math.max(0, idx) % 799));
  const band = document.createElement('span'); band.className = 'tt-band'; band.textContent = 'LYRICAL';
  const song = document.createElement('span'); song.className = 'tt-song'; song.textContent = (player.item?.name || '').toUpperCase();
  head.append(page, band, song, ...nowIn('tt-now', true));
  const blocks = document.createElement('div'); blocks.className = 'tt-blocks'; blocks.setAttribute('aria-hidden', 'true');
  const body = document.createElement('div'); body.className = 'tt-body';
  const prev = idx > 0 ? lineEl(lines[idx - 1].text, 'context tt-prev') : null;
  const el = currentEl(view), nxt = nextEl(view);
  if (prev) body.append(prev);
  body.append(el, nxt);
  stage.append(head, blocks, body);
  const top = blocks.getBoundingClientRect().bottom + H * 0.03;
  body.style.top = top + 'px';
  const bodyH = H - top - Math.max(16, H * 0.04);
  for (const c of [prev, nxt]) if (c) { fitHeight(c, H * 0.1); keepWords(c, 14); }
  const gap = parseFloat(getComputedStyle(body).rowGap) || 0;
  const rest = (prev ? prev.getBoundingClientRect().height + gap : 0) + nxt.getBoundingClientRect().height + gap;
  // fitted at single height, then drawn twice as tall: the space below it is kept by a margin
  fillFit(el, W * 0.88, Math.max(40, (bodyH - rest) / 2) * Math.min(1, 0.9 * currentScale), H * 0.13 * currentScale);
  el.classList.add('tt-dh');
  el.style.marginBottom = el.getBoundingClientRect().height + 'px';
  keepClear(el, 0.05);
  el.style.marginBottom = el.offsetHeight + 'px';
  const fx = lineFx(view);
  if (fx) timeline.add(el, [{ clipPath: 'inset(-10% -4% 110% -4%)' }, { clipPath: 'inset(-10% -4% -10% -4%)' }],
    { duration: fx.ms(Math.min(360, fx.dur * 0.4)), easing: 'steps(4, end)' }, fx.start);
}

/* Chrome: Y2K liquid-metal lettering. The line being sung is filled with a chrome gradient (bright at the top, a
   dark horizon band across the middle, bright again below), repeated on each row, on a deep night background with a
   cold glow. As each line arrives a glint sweeps across the letters once (a background move, over within 700 ms).
   The darkest band of the metal (--cur) keeps 4.5:1 against the background. The next line sits below in silver. */
function buildChrome(view) {
  resetStage('chrome');
  const H = screenH(), W = screenW();
  const el = currentEl(view);
  const text = el.textContent;
  el.textContent = '';
  const metal = document.createElement('span'); metal.className = 'cr-metal'; metal.textContent = text;
  el.append(metal);
  const nxt = nextEl(view);
  stage.append(el, nxt);
  fitHeight(nxt, H * 0.1);
  const usable = H - 104 - nxt.getBoundingClientRect().height - H * 0.04;
  fillFit(el, W * 0.88, usable * Math.min(1, 0.72 * currentScale), H * 0.26 * currentScale);
  keepClear(el, 0.08);
  const fx = lineFx(view);
  if (fx) timeline.add(metal, [{ backgroundPosition: '-80% 0, 0 0' }, { backgroundPosition: '180% 0, 0 0' }],
    { duration: fx.ms(Math.min(700, fx.dur * 0.6)), easing: 'cubic-bezier(0.4, 0, 0.3, 1)' }, fx.start);
}

/* Mixtape: the lyrics written by hand on a cassette's paper insert. A band across the top of the card says SIDE A
   and the song's name; the lines already sung stay on the card in paler ink and the line being sung is written
   large, its words going down one after another (a quick write, over within half a second, so the line can be read
   well before it is sung). Each word sits at its own slight angle. The next line waits below the card. */
function buildMixtape(view) {
  const H = screenH(), W = screenW(), portrait = isPortrait();
  const { lines, idx } = view;
  let el = null, words = [];
  for (let back = Math.min(portrait ? 2 : 1, Math.max(0, idx)); back >= 0; back--) {
    resetStage('mixtape');
    const card = document.createElement('div'); card.className = 'mx-card';
    const band = document.createElement('div'); band.className = 'mx-band'; band.setAttribute('aria-hidden', 'true');
    const side = document.createElement('span'); side.textContent = 'SIDE A';
    const song = document.createElement('span'); song.className = 'mx-song'; song.textContent = player.item?.name || '';
    band.append(side, song, ...nowIn('mx-now'));
    const body = document.createElement('div'); body.className = 'mx-body';
    const prevs = [];
    for (let i = idx - back; i < idx; i++) { const c = lineEl(lines[i].text, 'context mx-prev'); body.appendChild(c); prevs.push(c); }
    el = currentEl(view);
    words = wordSpans(el, 'mx-w');
    body.appendChild(el);
    card.append(band, body);
    const nxt = nextEl(view);
    stage.append(card, nxt);
    fitHeight(nxt, H * 0.08);
    const cardW = portrait ? W * 0.9 : Math.min(W * 0.8, H * 1.6);
    card.style.width = cardW + 'px';
    for (const c of prevs) keepWords(c, 14);
    const cs = getComputedStyle(body), gap = parseFloat(cs.rowGap) || 0;
    const used = band.getBoundingClientRect().height + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
      + prevs.reduce((n, c) => n + c.getBoundingClientRect().height + gap, 0);
    const free = H - 76 - 28 - nxt.getBoundingClientRect().height - H * 0.04 - used;
    const px = fillFit(el, body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      Math.max(40, free) * Math.min(1, 0.85 * currentScale), H * 0.18 * currentScale);
    if (px >= 28 || back === 0) {
      // the card as wide as its writing needs (rows keep their breaks), not narrower than half the room
      const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const textW = Math.max(...[el, ...prevs].map((c) => { const r = textBox(c); return r.right - r.left; }));
      card.style.width = Math.min(cardW, Math.max(cardW * 0.55, textW + padX + 4)) + 'px';
      break;
    }
  }
  const fx = lineFx(view);
  if (!fx || words.length < 2) return;
  const step = Math.min(110, fx.ms(480) / words.length);
  words.forEach((w, i) => {
    if (i) timeline.add(w, [{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: Math.min(i * step, fx.dur - 1) }, fx.start);
  });
}

Object.assign(LAYOUTS, {
  stack: buildStack,
  block: buildBlock,
  highlighter: buildHighlighter,
  focus: buildFocus,
  punch: (view) => buildFlash(view, 'punch'),
  sticker: buildSticker,
  comic: buildComic,
  bounce: buildBounce,
  flipboard: buildFlipboard,
  labelmaker: buildLabel,
  echo: buildEcho,
  stickynotes: buildNotes,
  slant: buildSlant,
  underline: buildUnderline,
  headline: buildHeadline,
  receipt: buildReceipt,
  wavy: buildWavy,
  stamp: buildStamp,
  cover: buildCover,
  haze: buildHaze,
  caption: buildCaption,
  swell: buildSwell,
  instant: buildInstant,
  rewind: buildRewind,
  overprint: buildOverprint,
  led: buildLed,
  horizon: buildHorizon,
  teletext: buildTeletext,
  chrome: buildChrome,
  mixtape: buildMixtape,
});

// Counts the rows the text is laid out in (rows past the clamp are laid out too). Not scrollHeight:
// that also counts letters drawn above or below a tightly spaced line.
function fitsRows(el) {
  const vis = el.querySelector(':scope > .ctx-vis') || el;
  const range = document.createRange(); range.selectNodeContents(vis);
  const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
  const tops = [];
  for (const r of range.getClientRects()) {
    if (r.width > 0 && r.height > 0 && !tops.some(t => Math.abs(t - r.top) < lh * 0.5)) tops.push(r.top);
    if (tops.length > 2) return false;
  }
  return true;
}
// Only plain-text lines that the clamp applies to: sticky notes show the whole line, and Flipboard's
// previous row is a board of cells.
function clamped(el) {
  const cs = getComputedStyle(el);
  return cs.webkitLineClamp === '2' && !/grid|flex|none/.test(cs.display)   // Chrome reports flow-root or -webkit-box
    && [...el.children].every((c) => c.classList.contains('ctx-vis') || c.classList.contains('sr'));
}
// Neighbouring lines take at most two rows (the clamp in the CSS). Afterwards each is unclipped, so
// nothing above or below its letters is lost; one longer than two rows is first shortened to whole words.
// Reads all, then writes all, so the page lays out once unless a line has to be shortened.
/* Backing vocals (19 Dec, backlog L4): words in round brackets, such as "(ooh)" or "(on my way)", drawn smaller, so the
   lead line reads first. Applied after a style has built its lines, to the text it put on screen; a style that draws its
   letters one cell at a time or types them out over time is left as it is. Settings > Backing vocals > Same size turns
   it off (some songs put sung words in brackets). Copies of a word (Karaoke's base and fill) keep separate track of
   brackets, so both copies shrink together. */
const BV_SKIP = new Set(['typewriter', 'terminal', 'led', 'teletext', 'flipboard', 'source', 'mixedtype']);   // Mixed type sizes them itself
let backingSmall = store.get('lyricsScreen.backing') !== 'same';
function markBacking(layout) {
  if (!backingSmall || BV_SKIP.has(layout)) return;
  for (const line of stage.querySelectorAll('.line')) {
    if (!line.textContent.includes('(') || line.classList.contains('opening') || line.querySelector('.bv')) continue;   // opening: a song's title (special4.js)
    const inside = new Map();   // per kind of text holder: whether the last bracket seen was an opening one
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest('.sr') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const holder = node.parentElement.classList[0] || node.parentElement.tagName;
      let open = inside.get(holder) || false, from = open ? 0 : -1;
      const text = node.data, cuts = [];
      for (let i = 0; i < text.length; i++) {
        if (text[i] === '(' && !open) { open = true; from = i; }
        else if (text[i] === ')' && open) { open = false; cuts.push([from, i + 1]); from = -1; }
      }
      if (open && from >= 0) cuts.push([from, text.length]);
      inside.set(holder, open);
      if (!cuts.length) continue;
      const frag = document.createDocumentFragment();
      let pos = 0;
      for (const [a, b] of cuts) {
        if (a > pos) frag.append(text.slice(pos, a));
        const span = document.createElement('span');
        span.className = 'bv';
        span.textContent = text.slice(a, b);
        frag.append(span);
        pos = b;
      }
      if (pos < text.length) frag.append(text.slice(pos));
      node.replaceWith(frag);
    }
  }
}
function clipContext() {
  const els = [...stage.querySelectorAll('.line.context')].filter(clamped);
  for (const el of els) {
    el.classList.remove('ctx-fits', 'ctx-cut');
    if (el.querySelector(':scope > .ctx-vis')) el.textContent = el.dataset.full;   // shortened on an earlier pass
  }
  const fits = els.map(fitsRows);
  els.forEach((el, i) => { if (fits[i]) el.classList.add('ctx-fits'); else shortenContext(el); });
}
function shortenContext(el) {
  const full = el.textContent, words = full.split(/\s+/).filter(Boolean);
  const vis = document.createElement('span'); vis.className = 'ctx-vis'; vis.setAttribute('aria-hidden', 'true');
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = full;
  const show = (n) => { vis.textContent = words.slice(0, n).join(' ').replace(/[\s,;:.!?¿¡–—-]+$/, '') + '…'; };
  el.dataset.full = full;
  el.replaceChildren(vis, sr);
  let lo = 0, hi = words.length - 1;                // lo words fit; hi words may not
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; show(mid); if (fitsRows(el)) lo = mid; else hi = mid - 1; }
  if (lo === 0) { el.textContent = full; el.classList.add('ctx-cut'); return; }
  show(lo);
  el.classList.add('ctx-fits');
}

// render() runs on a 250 ms interval and, while synced lyrics play, exactly when the next line is due.
let lineTimer = null;
function scheduleNextLine(view) {
  clearTimeout(lineTimer);
  if (!player.playing || !view.synced) return;
  const next = view.lines[(view.reading ? view.realIdx : view.idx) + 1];   // the song's own next line, also while reading ahead
  if (next) lineTimer = setTimeout(render, Math.max(0, next.t - showLead() - view.pos) + 1);
}
function render() {
  // Screen off or Lyrical in the background (18 Dec, optimisation audit): nothing is drawn, not even the line timer's
  // next line, which used to keep building lines all the while. Coming back draws at once (see visibilitychange).
  if (!started || document.hidden || !$('setup').hidden) return;
  const L = player.lyrics;
  if (root.classList.contains('paused') === player.playing) root.classList.toggle('paused', !player.playing);   // Rewind's PLAY / PAUSE
  idleCheck();
  watchSongEnd();
  if (songOpen()) refreshSongPanel();
  window.trTick?.();   // translation strip under the lyrics (translate.js); may shorten the lyrics area first
  if (STYLES[currentStyle].mix) window.medleyWear?.();   // the style of the line now sung, before anything is drawn in it (the clock too)
  for (const hook of renderHooks) hook();   // other scripts' per-frame work (foundations.js, playback.js); may refit first
  // Out of signal and this song should have ended: say so, rather than hold its last line as if it still played.
  const limited = limitLong(limitOf('now'));   // or Spotify isn't answering because its request limit is used up
  if (player.trackId && player.playing && (limited || spotifyUnreachable()) && positionMs() - offsetMs > player.durationMs + 2000) {
    hideArt();
    return setMessage(limited ? limitScreen() : "Can't reach Spotify\nThe next song's lyrics will show when the connection is back");
  }
  // No lyrics, or an instrumental: the song's cover instead (when it has one and it loads).
  if (player.trackId && (L.kind === 'none' || L.kind === 'instrumental') && showArt(L.kind)) {
    if (renderedKey !== 'art:' + player.trackId) {
      setMessage(''); resetStage('message');
      renderedKey = 'art:' + player.trackId; builtKey = '';
    }
    return;
  }
  hideArt();
  if (!player.trackId) {
    // No idleMessage: Spotify has not answered yet, so nothing is known about what is playing (25 Dec: opened with no
    // signal, this used to say "Nothing playing on Spotify" until the first check failed).
    return setMessage(player.idleMessage || (failures ? "Can't reach Spotify\nWaiting for a connection" : 'Connecting…'));
  }
  if (L.kind === 'loading') {
    if (renderedKey !== 'loading:' + player.trackId) { setMessage(''); stage.replaceChildren(); renderedKey = 'loading:' + player.trackId; builtKey = ''; }
    return;
  }
  if (L.kind === 'none') {
    const artists = (player.item?.artists || []).map((a) => a.name).join(', ');
    // failed: LRCLIB could not be reached and there is no saved copy (not the same as "this song has none").
    return setMessage((L.failed ? "Couldn't load the lyrics\n" : 'No lyrics found\n') +
      (player.item?.name || '') + (artists ? ' · ' + artists : '') + (L.failed ? '\nTrying again' : ''));
  }
  const view = currentView();
  const style = STYLES[shownStyle()];
  const song = [currentStyle, player.trackId, L.kind, layoutGen].join('|') + '|';
  const base = song + shownStyle();
  const key = base + '|' + view.idx;
  scheduleNextLine(view);
  if (key === renderedKey) { timeline.sync(); return; }
  setMessage('');
  if (builtKey.startsWith(song) && view.synced && player.playing && !view.reading) noteLineLatency(performance.now());   // a line change, not a rebuild
  const need = String(marksNeed());   // a change on the root restyles the whole page, so only when it differs
  if (root.style.getPropertyValue('--marks-need') !== need) root.style.setProperty('--marks-need', need);
  (LAYOUTS[style.layout] || buildWindow)(view, style, base === builtKey);
  markBacking(style.layout || 'window');
  clipContext();
  renderedKey = key;
  builtKey = base;
  timeline.gen = -1;
  timeline.sync();
}

function loadLyrics(item) {
  player.lyrics = { kind: 'loading' };
  player.lyricsLoading = true;
  player.lyricsAttempts++;
  player.lyricsTriedAt = Date.now();
  invalidate();
  findLyrics(item)
    .then((lyrics) => { if (player.trackId === item.id) player.lyrics = lyrics; })
    .catch((err) => { noteError('LRCLIB', err); if (player.trackId === item.id) player.lyrics = { kind: 'none', failed: true }; })
    .finally(() => {
      player.lyricsLoading = false; invalidate(); render();
      if (player.trackId === item.id) setTimeout(prefetchUpcoming, 1500);
    });
}

/* Look-ahead (18 Dec): once a song's lyrics are in, fetch the lyrics of the next LYRICS_AHEAD songs in the Spotify
   queue into the cache, one at a time. A song that then starts on weak signal, or just after a dead patch, needs
   only Spotify's small "what's playing" answer to show its lyrics. Once per song; failures are left for the next. */
let aheadFor = null;   // the song the queue was last looked ahead from
async function prefetchUpcoming() {
  if (!player.trackId || aheadFor === player.trackId || document.hidden || navigator.onLine === false) return;
  aheadFor = player.trackId;
  // The answer from the end of the last song still holds (nextFrom moved it on), so that is one queue request a song.
  if (upNext.from !== player.trackId || upNext.list.length < LYRICS_AHEAD || performance.now() - upNext.at > NEXT_KEEP_MS) {
    try { await askNext(); } catch { aheadFor = null; return; }
  }
  await fetchAhead(upNext.list.filter((it) => it?.id && it.type !== 'episode').slice(0, LYRICS_AHEAD));
}
async function fetchAhead(items) {
  for (const it of items) {
    if (cacheGet(it.id, false) || lyricsAhead.has(it.id)) continue;
    const fetching = findLyrics(it, false);
    lyricsAhead.set(it.id, fetching);
    try { await fetching; } catch { /* weak signal: the song is tried again when it plays */ }
    finally { lyricsAhead.delete(it.id); }
  }
}
/* The next song on time (26 Dec). Spotify is asked what is playing every 2 s and just after a song should end, so the next
   song's lyrics used to come up some way into it, too late for a first line sung in its first second (a quarter of
   Miguel's songs). Lyrical knows what comes next (Spotify's queue, asked at the start of a song and again
   NEXT_CHECK_MS before its end) and when this song ends, so it changes over by itself at that moment, and Spotify's next
   answer confirms it and sets the clock. With no signal it carries on like this through the songs it has looked ahead to.
   ended: the song just left, whose last seconds Spotify may go on reporting for a moment. If the song had not ended after
   all (Repeat song, a pause, a changed queue), the next answer puts it right, and that song is not cut short again. */
const NEXT_CHECK_MS = 10000;
const NEXT_KEEP_MS = 30000;   // how long an answer about the queue is good for
/* fades: Spotify may move on before a song's end (its Crossfade setting, up to 12 s), which Lyrical can't predict, so the
   last FADE_MS are checked every 2 s. Taken to be on until a song plays to its end. */
const FADE_MS = 14000;
const upNext = { from: null, list: [], at: 0, checked: null, ended: null, wrong: null, timer: null, alone: 0, fades: true };   // alone: songs started since Spotify last answered
const songLeft = () => player.durationMs - (positionMs() - offsetMs);
async function askNext() {
  const from = player.trackId, data = await spotify('GET', '/me/player/queue');
  if (player.trackId !== from) return;
  const now = data?.currently_playing;
  if (now && (now.id || now.uri) !== from) return;   // Spotify has moved on: its next answer says so
  const list = (data?.queue || []).filter(Boolean);
  for (const it of list) it.id = it.id || it.uri;    // local files have no Spotify ID (as in poll)
  upNext.from = from; upNext.list = list; upNext.at = performance.now();
}
// The song after `from` has started: the rest of the queue follows it.
function nextFrom(from, id) {
  if (upNext.from === from && upNext.list[0]?.id === id) { upNext.from = id; upNext.list = upNext.list.slice(1); }
}
function watchSongEnd() {   // from render(), several times a second
  if (!player.playing || !player.trackId || upNext.timer) return;
  const left = songLeft();
  if (left < NEXT_CHECK_MS && left > 1500 && upNext.checked !== player.trackId && navigator.onLine !== false) {
    upNext.checked = player.trackId;
    askNext().then(() => fetchAhead(upNext.list.slice(0, 1).filter((it) => it.id && it.type !== 'episode')), () => {});
  }
  if (left < 400 && left > -400) upNext.timer = setTimeout(() => { upNext.timer = null; songEnds(); }, Math.max(0, left));
}
function songEnds() {
  const left = songLeft(), id = player.trackId, it = upNext.from === id ? upNext.list[0] : null;
  if (!it?.id || !it.duration_ms || it.type === 'episode' || it.id === id || upNext.wrong === id) return;
  if (upNext.alone >= LYRICS_AHEAD) return;
  if (!player.playing || document.hidden || left > 30 || left < -1000 || (typeof pb !== 'undefined' && pb.repeat === 'track')) return;
  const at = performance.now() + left;
  upNext.ended = { id, until: at + 4000, next: it.id };
  nextFrom(id, it.id); upNext.alone++; upNext.fades = false;
  clock.samples = []; clock.pending = null; clock.track = null;
  player.progressMs = 0; player.sampledAt = at; player.clockGen++;
  startSong(it);
  render();
  schedulePoll(400);
}
// An answer still about the song that has just ended, in its last seconds.
const stillEnded = (data) => !!upNext.ended && data.item.id === upNext.ended.id && player.trackId !== upNext.ended.id &&
  performance.now() < upNext.ended.until && (data.progress_ms || 0) > data.item.duration_ms - 6000;
function startSong(item) {
  if (upNext.ended?.id === item.id && performance.now() < upNext.ended.until + 10000) upNext.wrong = item.id;   // it had not ended
  else if (upNext.wrong && upNext.wrong !== player.trackId) upNext.wrong = null;
  player.trackId = item.id; player.item = item; player.durationMs = item.duration_ms;
  player.lyricsAttempts = 0;
  refreshOffset(); updateOffsetLabel();   // this song's own timing, if it was nudged before
  loadLyrics(item);
  albumColours(item);
}
// Spotify has not answered the last two checks (no signal, or Spotify is down). The song plays on from the clock.
const spotifyUnreachable = () => failures >= 2;

/* ---------- Polling loop ---------- */
let pollTimer = null;
let failures = 0;

let pollAt = 0;   // when Spotify was last asked (the floating window, pip.js, asks itself while the tab is hidden)
let pollEvery = 0;   // ms its answer is good for, when that is longer than usual (for pip.js)
let quietFrom = Date.now();   // since when nothing has played and nobody has touched the screen, for the polling
/* Someone is at the screen: ask at once if the last answer is over 2 s old, and often for a while. */
function pollTouched() {
  quietFrom = Date.now(); settleFrom = performance.now();
  if (started && Date.now() - pollAt > POLL_PLAYING_MS && $('setup').hidden && store.json(KEY.tokens)) schedulePoll(0);
}
document.addEventListener('pointerdown', pollTouched, true);
document.addEventListener('keydown', pollTouched, true);
function schedulePoll(ms) {
  clearTimeout(pollTimer);
  if (document.hidden) return; // resumes when the screen is visible again (or the floating window keeps asking)
  if (TV && casting.tvWaiting) return;   // the TV waits for the phone to sign it in
  pollTimer = setTimeout(poll, ms);
}
async function poll() {
  pollAt = Date.now(); pollEvery = 0;
  const quiet = pollAt - quietFrom > POLL_QUIET_AFTER_MS;
  let next = POLL_IDLE_MS;
  try {
    const result = await fetchNowPlaying();
    // Spotify answers again after failing: the signal is back, even when the browser never said it went (weak
    // signal, a tunnel), so lyrics that failed meanwhile get a fresh set of tries.
    if (failures > 0 && player.lyrics.failed) player.lyricsAttempts = 0;
    failures = 0; upNext.alone = 0;
    const data = result.data;
    if (result.nothing || !data || !data.item) {
      player.trackId = null; player.item = null; player.playing = false;
      player.idleMessage = data && data.currently_playing_type === 'ad' ? 'Advert playing' :
        data && data.currently_playing_type === 'episode' ? 'Podcast playing, no lyrics' : 'Nothing playing on Spotify';
      next = quiet ? POLL_QUIET_MS : POLL_IDLE_MS;
    } else {
      const item = data.item;
      item.id = item.id || item.uri; // local files have no Spotify ID
      const behind = stillEnded(data);
      if (behind) { /* the next song is already showing (songEnds) */ }
      else if (item.id !== player.trackId) {
        const left = songLeft();
        if (player.playing && left > 1500 && left < FADE_MS) upNext.fades = true;
        nextFrom(player.trackId, item.id);
        startSong(item);
      }
      else if (player.lyrics.failed && !player.lyricsLoading &&
          (player.lyricsAttempts < 3 || Date.now() - player.lyricsTriedAt > LYRICS_RETRY_MS)) {
        loadLyrics(item); // LRCLIB was unreachable last time; try again
      }
      player.idleMessage = '';
      // An answer from before our own play, pause or seek reached Spotify is ignored; ask again shortly.
      const held = behind || guardRejects(data, result);
      if (!held) applySample(data, result);
      if (held) {
        next = 500;
      } else if (player.playing) {
        // Check again shortly after the song should end, so the next song's lyrics appear quickly.
        const remaining = songLeft(), end = upNext.fades ? FADE_MS : 2000;
        const steady = performance.now() - settleFrom > POLL_SETTLE_MS && remaining > end;
        next = Math.max(800, Math.min(steady ? POLL_STEADY_MS : POLL_PLAYING_MS, remaining + 300));
        // and just before it, so a late pause or seek is known before the next song comes up (songEnds).
        if (steady) next = Math.min(next, Math.max(1000, remaining - end + 200));
        quietFrom = Date.now();
        // Just after a new song, seek or resume: two quicker checks narrow the song clock (see applySample).
        if (clockFresh > 0) { clockFresh--; next = Math.min(next, 1000); }
        if (steady) pollEvery = next;
      } else {
        next = quiet ? POLL_QUIET_MS : POLL_PAUSED_MS;
      }
      if (quickPolls > 0) { quickPolls--; next = Math.min(next, 500); }
    }
  } catch (err) {
    if (err.code === 'signed_out') { showSetup('Your Spotify sign-in expired. Please connect again.'); return; }
    if (err.code === 'forbidden') {
      // Shown in place of the lyrics until Spotify allows access (render would otherwise replace it).
      player.trackId = null; player.item = null; player.playing = false; player.idleMessage = err.message;
      next = 60000;
    }
    else if (err.code === 'rate_limited') { next = err.waitMs; limitIdle(); if (err.sent) noteError('Spotify', err); }
    // Back off to at most 15 s (was a minute), so a short spell of signal, such as a Tube station, is not missed.
    else { failures++; next = Math.min(15000, 5000 * 2 ** Math.min(failures - 1, 4)); noteError('Spotify', err); }
  }
  if (!player.trackId && quickPolls > 0) { quickPolls--; next = Math.min(next, 500); }
  if (!player.playing && next === POLL_QUIET_MS) pollEvery = next;
  render();   // apply a new clock, track or message now rather than on the next tick
  schedulePoll(next);
}

/* ---------- Screen awake + full screen ---------- */
let wakeLock = null;
/* Screen sleep when idle (19 Dec, backlog F5): after IDLE_RELEASE_MS with nothing playing (paused, stopped or no
   song) and no touch or key, the screen lock is let go, so the tablet's own screen timeout applies again. A song
   playing again, or a touch, takes it back. window.holdAwake() (a later clock screen) can keep it held. */
const IDLE_RELEASE_MS = 10 * 60 * 1000;
let idleFrom = Date.now();   // since when nothing has played and nobody has touched the screen
let sleepy = false;          // the lock was let go for being idle
function noteActive() {
  idleFrom = Date.now();
  if (sleepy) { sleepy = false; keepAwake(); }
}
function idleCheck() {
  if (player.playing) { noteActive(); return; }
  if (sleepy || Date.now() - idleFrom < IDLE_RELEASE_MS || window.holdAwake?.()) return;
  sleepy = true;
  if (wakeLock && !wakeLock.released) wakeLock.release().catch(() => {});
}
document.addEventListener('pointerdown', noteActive, true);
document.addEventListener('keydown', noteActive, true);
async function keepAwake() {
  try {
    if (sleepy) return;   // let go for being idle (see idleCheck): a touch or a song takes it back
    if (wakeLock && !wakeLock.released) return;   // already held (it is released when the page is hidden)
    if ('wakeLock' in navigator && !document.hidden) {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch { /* not supported or refused; the tablet's own settings still apply */ }
}
const installedFullscreen = () => matchMedia('(display-mode: fullscreen)').matches;
function toggleFullscreen() {
  if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
  const el = document.documentElement;
  if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
let fsTimer = null;
function refreshFsButton() {
  const btn = $('btnFs');
  const fs = !!document.fullscreenElement;
  // Opened from the home-screen icon it is already full screen, so the button has nothing to do (nor when closing the strip below made it so).
  btn.hidden = installedFullscreen() && (!fs || gapFull);
  document.documentElement.classList.toggle('is-fs', fs);
  btn.setAttribute('aria-label', fs ? 'Exit full screen' : 'Enter full screen');
  btn.title = fs ? 'Exit full screen' : 'Full screen';
  btn.classList.remove('faded');
  clearTimeout(fsTimer);
  // In full screen the button fades after 3 seconds and comes back on a tap.
  if (fs) fsTimer = setTimeout(() => btn.classList.add('faded'), 3000);
}
document.addEventListener('fullscreenchange', refreshFsButton);

/* Opened from the home-screen icon, Chrome on Android (seen in 160) hides the status bar but can leave its space as an
   empty strip along one edge. The strip is outside the page, so no style can colour it in. Two ways past it:
   1. Changing viewport-fit and putting it back makes Chrome lay the window out again. No tap needed, nothing shown.
   2. If that didn't help (Miguel's tablet, 29 Dec), the first tap asks for the same full screen as the button in the
      browser, which does fill his screen. Chrome only allows it after a tap. Tablets only: on a phone the strip belongs
      to the camera hole, and full screen doesn't remove that one.
   Only for a gap the size of a system bar: a keyboard or a split screen takes far more. */
const BAR_GAP_MAX = 100, GAP_WAITS = [50, 700, 1500];   // three tries at most
const gapLog = [];   // for Settings > Diagnostics
let gapTry = 0, gapTimer = null, gapFull = false, gapFullUseless = false;
const gapNote = (what) => { gapLog.push(what + ' ' + innerWidth + 'x' + innerHeight); if (gapLog.length > 12) gapLog.shift(); };
function barGap() {
  if (!installedFullscreen() || document.fullscreenElement || document.hidden) return 0;
  const w = screen.width - innerWidth, h = screen.height - innerHeight, gap = Math.max(w, h);
  return Math.min(w, h) > -3 && gap > 1 && gap <= BAR_GAP_MAX ? gap : 0;   // a pixel or two either way is rounding
}
function closeBarGap() {
  clearTimeout(gapTimer);
  if (gapTry >= GAP_WAITS.length) return;
  gapTimer = setTimeout(() => {
    if (!barGap()) { gapTry = 0; return; }   // none, or the app is hidden
    gapTry++; gapNote('try ' + gapTry);
    const meta = document.querySelector('meta[name="viewport"]'), was = meta.content;
    meta.content = was.replace('viewport-fit=cover', 'viewport-fit=auto');
    setTimeout(() => { meta.content = was; closeBarGap(); }, 100);
  }, GAP_WAITS[gapTry]);
}
gapNote('start');
window.addEventListener('resize', () => { gapNote('resize'); closeBarGap(); });
document.addEventListener('visibilitychange', closeBarGap);
closeBarGap();
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { gapFull = false; closeBarGap(); } });
document.addEventListener('pointerup', () => {
  if (gapTry < GAP_WAITS.length || gapFullUseless || !barGap() || Math.min(screen.width, screen.height) < 600) return;
  const was = innerWidth * innerHeight;
  gapNote('tap'); gapFull = true;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    .then(() => setTimeout(() => { gapNote('full'); if (innerWidth * innerHeight <= was) { gapFullUseless = true; document.exitFullscreen().catch(() => {}); } }, 1500))
    .catch((e) => { gapFull = false; gapNote('refused (' + e.message + ')'); });
}, true);
$('btnFs').addEventListener('click', (e) => { e.stopPropagation(); toggleFullscreen(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(pollTimer); }
  // Back on screen: the song may have been moved or paused meanwhile, so the next answer starts the clock afresh.
  else { keepAwake(); clock.samples = []; quietFrom = Date.now(); render(); if ($('setup').hidden && store.json(KEY.tokens)) poll(); }
});
// Back online (the tablet's Wi-Fi dropped): ask Spotify straight away instead of waiting out the back-off
// (up to a minute), and give lyrics that failed to load while offline a fresh set of tries.
window.addEventListener('online', () => {
  if (!started || document.hidden || !$('setup').hidden || !store.json(KEY.tokens)) return;
  failures = 0;
  if (player.lyrics.failed) player.lyricsAttempts = 0;
  poll();
});

/* ---------- Hidden controls ---------- */
let hudTimer = null;
function offsetText(ms, zero) {
  const s = Math.abs(ms / 1000).toFixed(2) + ' s';
  return ms === 0 ? zero : ms > 0 ? s + ' earlier' : s + ' later';
}
// The dock shows this song's own timing (the all-songs timing is in Style > Size); with no song, there is nothing to nudge.
function updateOffsetLabel() {
  $('offsetLabel').textContent = offsetText(trackOffset(), 'In sync');
  $('baseOffsetLabel').textContent = offsetText(baseOffsetMs, 'No change');
  $('btnEarlier').disabled = $('btnLater').disabled = $('btnTapSong').disabled = !player.trackId;
}
/* The controls dock, a card floating near the bottom edge (24 Dec). While it shows, the lyrics area gives up the card's
   height and the gap under it (--hud-h), so the lyrics refit above it (same mechanics as the Style panel) and no line
   is ever under a button. The style's background (#ground) stays full height and shows all round the card. */
function fitHud() {
  const hud = $('hud');
  const h = hud.hidden ? 0 : hud.offsetHeight + (parseFloat(getComputedStyle(hud).bottom) || 0);
  if (root.style.getPropertyValue('--hud-h') !== h + 'px') { root.style.setProperty('--hud-h', h + 'px'); return true; }
  return false;
}
/* The controls are glass (24 Dec: the bar, the panels, the dialogs, the messages): dark glass over a dark background,
   light glass over a light one, whichever its words read better on. Asked again whenever the background changes: a
   style, a cover, a colour block, the album-art screen, the set-up page (paper). */
let toneOf = null;
function glassTone(styleBg) {
  if (TV) return;   // no controls on the TV
  const bg = root.classList.contains('in-setup') ? '#FBFBFA'
    : root.classList.contains('has-art') ? $('ground').style.getPropertyValue('--art-bg')
      : currentStyle === 'block' && root.style.getPropertyValue('--block-bg') || styleBg || getComputedStyle(root).getPropertyValue('--bg');
  if (bg === toneOf) return;   // the same background as last time
  toneOf = bg;
  root.style.setProperty('--behind', currentStyle === 'duo' ? '#FBFBFA' : bg.trim() || '#0D0B0A');   // what is behind a panel, for the chips' row in the Style panel (Duo: its white half)
  const c = rgbOf(bg.trim() || '#0D0B0A');
  const tone = contrast(WHITE, c) >= contrast(INK, c) ? 'dark' : 'light';
  if (root.dataset.tone !== tone) root.dataset.tone = tone;
}
function showHud() {
  const artists = (player.item?.artists || []).map((a) => a.name).join(', ');
  const kind = player.lyrics.failed ? "Lyrics couldn't load" :
    { plain: 'Lyrics not time-synced', instrumental: 'Instrumental', none: 'No lyrics found' }[player.lyrics.kind] || '';
  $('hudTitle').textContent = player.item ? player.item.name : 'Lyrical';
  const onTv = casting.state === 'on' && casting.device ? 'On ' + casting.device : '';
  const offline = spotifyUnreachable() ? "Can't reach Spotify" : '';
  $('hudSub').textContent = [artists, kind, onTv, offline].filter(Boolean).join(' · ');
  const art = coverOf(player.item, true);
  if (art) $('hudArt').src = art; else $('hudArt').removeAttribute('src');
  // Spotify's attribution rule (19 Dec, backlog F6): its icon, linking back to the song in Spotify.
  const link = spotifyLink(player.item);
  $('hudSpotify').hidden = !link;
  if (link) $('hudSpotify').href = link;
  const wasHidden = $('hud').hidden;
  $('hud').hidden = false;
  updateControls();
  updateOffsetLabel();
  root.classList.add('show-cursor');
  if (wasHidden) document.dispatchEvent(new Event('lyrical:hud'));   // playback.js reads shuffle, repeat and the device
  if (wasHidden && fitHud()) { syncShape(); invalidate(); render(); }
  clearTimeout(hudTimer);
  hudTimer = setTimeout(hideHud, HUD_TIMEOUT_MS);
}
function hideHud() {
  clearTimeout(hudTimer);
  if ($('hud').hidden) return;
  $('hud').hidden = true;
  root.classList.remove('show-cursor');
  if (fitHud()) { syncShape(); invalidate(); render(); }
}

/* ---------- Styles ---------- */
// A style bundles colours and background (CSS, by data-style), a layout and a default font.
// `win` adjusts the classic window layout: lines before/after the current one as
// [landscape, portrait], alignment, placement and the share of the height the current line may use.
// `tile` picks the preview layout in the chooser.
const GROUPS = ['Special', 'Classic', 'Calm', 'Bold', 'Playful'];   // the order in the Style panel. Special first (Miguel, 24 Dec): layouts in special.js, special2.js and special3.js
const STYLES = {
  ink:      { name: 'Ink', group: 'Classic', font: 'bricolage', layout: 'window' },
  amber:    { name: 'Amber', group: 'Classic', font: 'bricolage', layout: 'window' },
  paper:    { name: 'Paper', group: 'Classic', font: 'bricolage', layout: 'window' },
  spotlight: { name: 'Spotlight', group: 'Classic', font: 'inter', layout: 'spotlight', tile: 'spotlight' },
  subtitle: { name: 'Subtitle', group: 'Classic', font: 'inter', layout: 'window', tile: 'subtitle',
              win: { before: [0, 0], after: [1, 1], place: 'bottom', maxCur: 0.3 } },
  cover:    { name: 'Cover', group: 'Classic', font: 'inter', layout: 'cover', tile: 'cover' },
  songbook: { name: 'Songbook', group: 'Calm', font: 'fraunces', layout: 'window', tile: 'left',
              win: { before: [2, 3], after: [3, 4], align: 'left', maxCur: 0.42 } },
  notebook: { name: 'Notebook', group: 'Calm', font: 'caveat', layout: 'notebook', tile: 'notebook' },
  aurora:   { name: 'Aurora', group: 'Calm', font: 'bricolage', layout: 'window' },
  night:    { name: 'Night', group: 'Calm', font: 'inter', layout: 'window' },
  credits:  { name: 'Credits', group: 'Calm', font: 'inter', layout: 'credits', tile: 'credits' },
  typewriter: { name: 'Typewriter', group: 'Calm', font: 'specialelite', layout: 'typewriter', tile: 'typewriter',
              sample: ['and the city lights go low', 'Sing it back to me', ''] },
  haze:     { name: 'Haze', group: 'Calm', font: 'instrument', layout: 'haze', tile: 'haze' },
  solo:     { name: 'Solo', group: 'Bold', font: 'bricolage', layout: 'solo', tile: 'solo' },
  poster:   { name: 'Poster', group: 'Bold', font: 'anton', layout: 'poster', tile: 'poster',
              sample: ['', 'Sing it back', 'under a silver sky'] },
  contrast: { name: 'High Contrast', group: 'Bold', font: 'atkinson', layout: 'window', tile: 'contrast',
              win: { before: [0, 0], after: [1, 1], maxCur: 0.6 } },
  outline:  { name: 'Outline', group: 'Bold', font: 'bricolage', layout: 'window' },
  duo:      { name: 'Duo', group: 'Bold', font: 'bricolage', layout: 'duo', tile: 'duo',
              sample: ['', 'Sing it back to me', 'under a silver sky'] },
  flash:    { name: 'Flash', group: 'Bold', font: 'bricolage', layout: 'flash', tile: 'flash',
              sample: ['', 'Sing', 'Sing it back to me'] },
  neon:     { name: 'Neon', group: 'Bold', font: 'tiltneon', layout: 'window' },
  stack:    { name: 'Stack', group: 'Bold', font: 'oswald', layout: 'stack', tile: 'stack' },
  block:    { name: 'Colour block', group: 'Bold', font: 'syne', layout: 'block', tile: 'block' },
  highlighter: { name: 'Highlighter', group: 'Bold', font: 'youngserif', layout: 'highlighter', tile: 'highlighter' },
  focus:    { name: 'Focus', group: 'Bold', font: 'spacegrotesk', layout: 'focus', tile: 'focus' },
  punch:    { name: 'Punch', group: 'Bold', font: 'anton', layout: 'punch', tile: 'punch',
              sample: ['', 'Sing', 'Sing it back to me'] },
  slant:    { name: 'Slant', group: 'Bold', font: 'archivoblack', layout: 'slant', tile: 'slant' },
  underline: { name: 'Underline', group: 'Bold', font: 'alfaslab', layout: 'underline', tile: 'underline' },
  headline: { name: 'Headline', group: 'Bold', font: 'playfair', layout: 'headline', tile: 'headline' },
  caption:  { name: 'Caption', group: 'Bold', font: 'poppins', layout: 'caption', tile: 'caption',
              sample: ['', 'Sing it back', ''] },
  swell:    { name: 'Swell', group: 'Bold', font: 'bricolage', layout: 'swell', tile: 'swell' },
  led:      { name: 'LED', group: 'Bold', font: 'doto', layout: 'led', tile: 'led' },
  horizon:  { name: 'Horizon', group: 'Bold', font: 'anton', layout: 'horizon', tile: 'horizon' },
  chrome:   { name: 'Chrome', group: 'Bold', font: 'syne', layout: 'chrome', tile: 'chrome' },
  karaoke:  { name: 'Karaoke', group: 'Playful', font: 'bricolage', layout: 'karaoke', tile: 'karaoke' },
  arcade:   { name: 'Arcade', group: 'Playful', font: 'pressstart', layout: 'window' },
  retro:    { name: 'Retro', group: 'Playful', font: 'righteous', layout: 'window' },
  terminal: { name: 'Terminal', group: 'Playful', font: 'vt323', layout: 'terminal', tile: 'terminal',
              sample: ['> the city lights go low', '> Sing it back', ''] },
  chat:     { name: 'Chat', group: 'Playful', font: 'inter', layout: 'chat', tile: 'chat',
              sample: ['the city lights go low', 'Sing it back to me', ''] },
  sticker:  { name: 'Sticker', group: 'Playful', font: 'fredoka', layout: 'sticker', tile: 'sticker' },
  comic:    { name: 'Comic', group: 'Playful', font: 'marker', layout: 'comic', tile: 'comic' },
  bounce:   { name: 'Bounce', group: 'Playful', font: 'poppins', layout: 'bounce', tile: 'bounce' },
  flipboard: { name: 'Flipboard', group: 'Playful', font: 'bebas', layout: 'flipboard', tile: 'flipboard',
               sample: ['the city lights', 'Sing it back', ''] },
  labelmaker: { name: 'Label maker', group: 'Playful', font: 'mono', layout: 'labelmaker', tile: 'labelmaker' },
  echo:     { name: 'Echo', group: 'Playful', font: 'archivoblack', layout: 'echo', tile: 'echo' },
  stickynotes: { name: 'Sticky notes', group: 'Playful', font: 'kalam', layout: 'stickynotes', tile: 'stickynotes' },
  receipt:  { name: 'Receipt', group: 'Playful', font: 'mono', layout: 'receipt', tile: 'receipt',
              sample: ['and the city lights go low', 'Sing it back to me', ''] },
  wavy:     { name: 'Wavy', group: 'Playful', font: 'fredoka', layout: 'wavy', tile: 'wavy' },
  stamp:    { name: 'Stamp', group: 'Playful', font: 'robotoslab', layout: 'stamp', tile: 'stamp' },
  instant:  { name: 'Instant', group: 'Playful', font: 'gochi', layout: 'instant', tile: 'instant' },
  rewind:   { name: 'Rewind', group: 'Playful', font: 'vt323', layout: 'rewind', tile: 'rewind' },
  overprint: { name: 'Overprint', group: 'Playful', font: 'archivoblack', layout: 'overprint', tile: 'overprint' },
  teletext: { name: 'Teletext', group: 'Playful', font: 'vt323', layout: 'teletext', tile: 'teletext',
              sample: ['the city lights go low', 'Sing it back', 'under a silver sky'] },
  mixtape:  { name: 'Mixtape', group: 'Playful', font: 'marker', layout: 'mixtape', tile: 'mixtape' },
  afterglow: { name: 'Afterglow', group: 'Special', font: 'inter', layout: 'afterglow', tile: 'afterglow',
              sample: ['and the city', 'lights go low', ''] },
  latetexts: { name: 'Late texts', group: 'Special', font: 'inter', layout: 'latetexts', tile: 'latetexts',
              sample: ['and the city lights go low', 'Sing it back to me', ''] },
  rebus:    { name: 'Rebus', group: 'Special', font: 'inter', layout: 'rebus', tile: 'rebus',
              sample: ['', 'under a silver sky', ''] },
  source:   { name: 'Source', group: 'Special', font: 'mono', layout: 'source', tile: 'source',
              sample: ['city lights', 'Sing it back', 'silver sky'] },
  mixedtype: { name: 'Mixed type', group: 'Special', font: 'archivoblack', layout: 'mixedtype', tile: 'mixedtype' },
  sleeve:   { name: 'Sleeve', group: 'Special', font: 'inter', layout: 'sleeve', tile: 'sleeve' },
  lockscreen: { name: 'Lock screen', group: 'Special', font: 'inter', layout: 'lockscreen', tile: 'lockscreen',
              sample: ['', 'Sing it back to me', ''] },
  voicenote: { name: 'Voice note', group: 'Special', font: 'inter', layout: 'voicenote', tile: 'voicenote',
              sample: ['', 'Sing it back to me', ''] },
  suggested: { name: 'Suggested', group: 'Special', font: 'inter', layout: 'suggested', tile: 'suggested',
              sample: ['', 'Sing it back', 'under a silver sky'] },
  cursors:  { name: 'Cursors', group: 'Special', font: 'inter', layout: 'cursors', tile: 'cursors',
              sample: ['', 'Sing it back', ''] },
  capsules: { name: 'Capsules', group: 'Special', font: 'bricolage', layout: 'capsules', tile: 'capsules',
              sample: ['', 'under a silver sky', ''] },
  autofocus: { name: 'Autofocus', group: 'Special', font: 'spacegrotesk', layout: 'autofocus', tile: 'autofocus',
              sample: ['and the city', 'lights go low', ''] },
  gallery:  { name: 'Gallery', group: 'Special', font: 'instrument', layout: 'gallery', tile: 'gallery' },
  shopsigns: { name: 'Shop signs', group: 'Special', font: 'poppins', layout: 'shopsigns', tile: 'shopsigns',
              sample: ['', 'under a silver sky', ''] },
  switches: { name: 'Switches', group: 'Special', font: 'inter', layout: 'switches', tile: 'switches',
              sample: ['', 'under a silver sky', ''] },
  wayfinding: { name: 'Wayfinding', group: 'Special', font: 'atkinson', layout: 'wayfinding', tile: 'wayfinding',
              sample: ['', 'under a silver sky', ''] },
  richtext: { name: 'Rich text', group: 'Special', font: 'inter', layout: 'richtext', tile: 'richtext',
              sample: ['', 'Sing it back', ''] },
  metro:    { name: 'Metro', group: 'Special', font: 'spacegrotesk', layout: 'metro', tile: 'metro',
              sample: ['', 'Sing it back', ''] },
  peek: { name: 'Peek', group: 'Special', font: 'bricolage', layout: 'peek', tile: 'peek',
              sample: ['', 'under a silver sky', ''] },
  reactions: { name: 'Reactions', group: 'Special', font: 'inter', layout: 'reactions', tile: 'reactions',
              sample: ['', 'under the sky', ''] },
  island: { name: 'Island', group: 'Special', font: 'inter', layout: 'island', tile: 'island',
              sample: ['', 'the silver sky', ''] },
  keycaps: { name: 'Keycaps', group: 'Special', font: 'inter', layout: 'keycaps', tile: 'keycaps',
              sample: ['', 'under the sky', ''] },
  cells: { name: 'Cells', group: 'Special', font: 'inter', layout: 'cells', tile: 'cells',
              sample: ['', 'up in the silver sky', ''] },
  redstring: { name: 'Red string', group: 'Special', font: 'bricolage', layout: 'redstring', tile: 'redstring',
              sample: ['', 'under a silver sky', ''] },
  mappins: { name: 'Map pins', group: 'Special', font: 'oswald', layout: 'mappins', tile: 'mappins',
              sample: ['', 'under a silver sky', ''] },
  envelopes: { name: 'Envelopes', group: 'Special', font: 'specialelite', layout: 'envelopes', tile: 'envelopes',
              sample: ['', 'under the sky', ''] },
  score: { name: 'Score', group: 'Special', font: 'atkinson', layout: 'score', tile: 'score',
              sample: ['', 'under the sky', ''] },
  tuner: { name: 'Tuner', group: 'Special', font: 'spacegrotesk', layout: 'tuner', tile: 'tuner',
              sample: ['', 'under the sky', ''] },
  checklist: { name: 'Checklist', group: 'Special', font: 'inter', layout: 'checklist', tile: 'checklist',
              sample: ['', 'under the sky', ''] },
  timeline: { name: 'Timeline', group: 'Special', font: 'inter', layout: 'timeline', tile: 'timeline',
              sample: ['', 'under the sky', ''] },
  poll: { name: 'Poll', group: 'Special', font: 'inter', layout: 'poll', tile: 'poll',
              sample: ['We danced', 'under the sky', 'till morning'] },
  picker: { name: 'Picker', group: 'Special', font: 'inter', layout: 'picker', tile: 'picker',
              sample: ['We danced', 'under the sky', 'till morning'] },
  phonecall: { name: 'Phone call', group: 'Special', font: 'inter', layout: 'phonecall', tile: 'phonecall',
              sample: ['', 'under the sky', ''] },
  boardingpass: { name: 'Boarding pass', group: 'Special', font: 'inter', layout: 'boardingpass', tile: 'boardingpass',
              sample: ['', 'under the sky', ''] },
  swatches: { name: 'Swatches', group: 'Special', font: 'inter', layout: 'swatches', tile: 'swatches',
              sample: ['', 'under the sky', ''] },
  dictionary: { name: 'Dictionary', group: 'Special', font: 'fraunces', layout: 'dictionary', tile: 'dictionary',
              sample: ['', 'under the sky', ''] },
  glide: { name: 'Glide', group: 'Special', font: 'inter', layout: 'glide', tile: 'glide',
              sample: ['', 'under the sky', ''] },
  widgets: { name: 'Widgets', group: 'Special', font: 'inter', layout: 'widgets', tile: 'widgets',
              sample: ['', 'under the sky', ''] },
  countdown: { name: 'Countdown', group: 'Special', font: 'inter', layout: 'countdown', tile: 'countdown',
              sample: ['', 'under the sky', ''] },
  storyboard: { name: 'Storyboard', group: 'Special', font: 'poppins', layout: 'storyboard', tile: 'storyboard',
              sample: ['', 'under the sky', ''] },
  mixer: { name: 'Mixer', group: 'Special', font: 'spacegrotesk', layout: 'mixer', tile: 'mixer',
              sample: ['', 'under the sky', ''] },
  kanban: { name: 'Board', group: 'Special', font: 'inter', layout: 'kanban', tile: 'kanban',
              sample: ['', 'under the sky', ''] },
  slides: { name: 'Slides', group: 'Special', font: 'bricolage', layout: 'slides', tile: 'slides',
              sample: ['', 'under the sky', ''] },
  ereader: { name: 'E-reader', group: 'Special', font: 'fraunces', layout: 'ereader', tile: 'ereader',
              sample: ['We danced', 'under the sky', 'till morning'] },
  whiteboard: { name: 'Whiteboard', group: 'Special', font: 'gochi', layout: 'whiteboard', tile: 'whiteboard',
              sample: ['', 'under the sky', ''] },
  quiz: { name: 'Quiz', group: 'Special', font: 'poppins', layout: 'quiz', tile: 'quiz',
              sample: ['', 'under the sky', ''] },
  medley:   { name: 'Medley', group: 'Special', font: 'own', layout: 'medley', tile: 'medley', mix: true },   // each line in another Special style (medley.js)
};
// Special styles taken out on Miguel's say (nine on 25 Dec 2026, five on 29 Dec, ten on 30 Dec). Only their names are kept, for past stats (wrapped.js) and for
// what a device had saved in them (tidyLook, myStyles). Never use these ids again.
const GONE_STYLES = { slab: 'Slab', carousel: 'Carousel', concertina: 'Concertina', extrude: 'Extrude', slice: 'Slice', stripes: 'Stripes', gravity: 'Gravity', confetti: 'Confetti',
  coldwindow: 'Cold window', corner: 'Corner', wordsearch: 'Word search', blueprint: 'Blueprint', starmap: 'Star map', static: 'Static',
  singles: 'Singles', singalong: 'Sing-along', stories: 'Stories', lanterns: 'Lanterns',
  jackpot: 'Jackpot', faceup: 'Face up', marbles: 'Marbles', loupe: 'Loupe', tickets: 'Tickets', doodles: 'Doodles' };
const SCALES = [0.85, 1, 1.15, 1.3];
// Google Fonts families for each choice; Bricolage is already loaded by the page head.
// `group` sets where the font appears in the chooser; the CSS for each key is under [data-font].
const FONT_GROUPS = ['Sans', 'Serif', 'Display', 'Handwriting', 'Mono and retro'];
const FONTS = {
  bricolage:    { name: 'Bricolage', group: 'Sans', css: "'Bricolage Grotesque'", weight: 800, family: null },
  inter:        { name: 'Inter', group: 'Sans', css: 'Inter', weight: 800, family: 'Inter:wght@400..900' },
  poppins:      { name: 'Poppins', group: 'Sans', css: 'Poppins', weight: 700, family: 'Poppins:wght@700' },
  spacegrotesk: { name: 'Space Grotesk', group: 'Sans', css: "'Space Grotesk'", weight: 700, family: 'Space+Grotesk:wght@700' },
  atkinson:     { name: 'Atkinson', group: 'Sans', css: "'Atkinson Hyperlegible'", weight: 700, family: 'Atkinson+Hyperlegible:wght@400;700' },
  fredoka:      { name: 'Fredoka', group: 'Sans', css: 'Fredoka', weight: 600, family: 'Fredoka:wght@600' },
  fraunces:     { name: 'Fraunces', group: 'Serif', css: 'Fraunces', weight: 600, family: 'Fraunces:opsz,wght@9..144,400..700' },
  playfair:     { name: 'Playfair', group: 'Serif', css: "'Playfair Display'", weight: 700, family: 'Playfair+Display:wght@400..900' },
  instrument:   { name: 'Instrument Serif', group: 'Serif', css: "'Instrument Serif'", weight: 400, family: 'Instrument+Serif' },
  robotoslab:   { name: 'Roboto Slab', group: 'Serif', css: "'Roboto Slab'", weight: 700, family: 'Roboto+Slab:wght@700' },
  youngserif:   { name: 'Young Serif', group: 'Serif', css: "'Young Serif'", weight: 400, family: 'Young+Serif' },
  alfaslab:     { name: 'Alfa Slab One', group: 'Serif', css: "'Alfa Slab One'", weight: 400, family: 'Alfa+Slab+One' },
  bebas:        { name: 'Bebas', group: 'Display', css: "'Bebas Neue'", weight: 400, family: 'Bebas+Neue' },
  anton:        { name: 'Anton', group: 'Display', css: 'Anton', weight: 400, family: 'Anton' },
  oswald:       { name: 'Oswald', group: 'Display', css: 'Oswald', weight: 600, family: 'Oswald:wght@600' },
  archivoblack: { name: 'Archivo Black', group: 'Display', css: "'Archivo Black'", weight: 400, family: 'Archivo+Black' },
  syne:         { name: 'Syne', group: 'Display', css: 'Syne', weight: 800, family: 'Syne:wght@800' },
  tiltneon:     { name: 'Tilt Neon', group: 'Display', css: "'Tilt Neon'", weight: 400, family: 'Tilt+Neon' },
  caveat:       { name: 'Caveat', group: 'Handwriting', css: 'Caveat', weight: 700, family: 'Caveat:wght@400..700' },
  marker:       { name: 'Permanent Marker', group: 'Handwriting', css: "'Permanent Marker'", weight: 400, family: 'Permanent+Marker' },
  pacifico:     { name: 'Pacifico', group: 'Handwriting', css: 'Pacifico', weight: 400, family: 'Pacifico' },
  kalam:        { name: 'Kalam', group: 'Handwriting', css: 'Kalam', weight: 700, family: 'Kalam:wght@700' },
  amatic:       { name: 'Amatic SC', group: 'Handwriting', css: "'Amatic SC'", weight: 700, family: 'Amatic+SC:wght@700' },
  gochi:        { name: 'Gochi Hand', group: 'Handwriting', css: "'Gochi Hand'", weight: 400, family: 'Gochi+Hand' },
  mono:         { name: 'Space Mono', group: 'Mono and retro', css: "'Space Mono'", weight: 700, family: 'Space+Mono:wght@400;700' },
  vt323:        { name: 'VT323', group: 'Mono and retro', css: 'VT323', weight: 400, family: 'VT323' },
  specialelite: { name: 'Special Elite', group: 'Mono and retro', css: "'Special Elite'", weight: 400, family: 'Special+Elite' },
  pressstart:   { name: 'Press Start', group: 'Mono and retro', css: "'Press Start 2P'", weight: 400, family: 'Press+Start+2P' },
  righteous:    { name: 'Righteous', group: 'Mono and retro', css: 'Righteous', weight: 400, family: 'Righteous' },
  doto:         { name: 'Doto', group: 'Mono and retro', css: 'Doto', weight: 900, family: 'Doto:wght@900' },
};
// Medley's font: every style it goes through in its own. Not a font to pick, so the lists of fonts leave it out (not enumerable).
Object.defineProperty(FONTS, 'own', { value: { name: 'own fonts', group: '', css: 'Inter', weight: 800, family: null } });

// Saved choices. Before styles existed there was a "Look" (ink, amber, paper, or the older "serif"):
// carry it over once, keeping the saved font and size.
(function migrate() {
  if (store.get(KEY.style)) return;
  const look = store.get(KEY.theme);
  if (look === 'serif') { store.set(KEY.style, 'ink'); store.set(KEY.font, 'fraunces'); }
  else if (look && look in STYLES) store.set(KEY.style, look);
})();
/* A saved style that Lyrical no longer has goes back to `style`, and its font with it: each style comes with a font of its
   own, and Ink in Gravity's round letters is nobody's choice. A style of the user's own keeps its font (myStyles). Its song
   rules, presets, stars and time used are passed over where each is read. */
function tidyLook(style = 'ink', font = '') {
  const had = store.get(KEY.style);
  if (!had || Object.hasOwn(STYLES, had)) return;
  store.set(KEY.style, style);
  if (font) store.set(KEY.font, font); else if (!store.get('lyricsScreen.myStyle')) store.del(KEY.font);
}
tidyLook();
let currentStyle = store.get(KEY.style) in STYLES ? store.get(KEY.style) : 'ink';
let currentFont = store.get(KEY.font) in FONTS ? store.get(KEY.font) : STYLES[currentStyle].font;
let currentScale = SCALES.includes(Number(store.get(KEY.scale))) ? Number(store.get(KEY.scale)) : 1;
/* Medley (25 Dec 2026, medley.js) draws every line in another Special style. `currentStyle` stays the style that was picked:
   what is saved, marked in the panel, cast and counted. `worn` is the one the line on screen is drawn in, and whatever is
   about how the screen looks asks shownStyle() and shownFont(). In every other style they are the same thing. */
let worn = '';
const shownStyle = () => (STYLES[currentStyle].mix && worn) || currentStyle;
const shownFont = () => (currentFont === 'own' ? STYLES[shownStyle()].font : currentFont);

/* ---------- Album colours (12 Dec) ----------
   The lyric text takes its colours from the song's cover; the background stays the style's own (Jio, 12 Dec:
   "the font colour changes ... and the background stays black"). The current line gets the cover's main colour,
   neighbouring lines its second colour, each kept in hue but moved in lightness (and chroma, if the screen
   cannot show it) until it meets the contrast rules against the style's background and anything painted on it:
   current line 4.8:1, neighbouring lines 4:1 and 3.4:1 (as Ink). A grey cover gives grey and white text; no cover,
   or one that cannot be read, leaves the style's own colours. Night keeps its own dim colours; "Style's colours"
   in the Style panel turns it off. */
const lin8 = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const gam8 = (c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055; return Math.round(Math.min(1, Math.max(0, v)) * 255); };
function rgbToLab(rgb) {
  const [r, g, b] = rgb.map(lin8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function labToRgbLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}
/* OKLCH (h in radians) to sRGB, lowering chroma until the colour is one the screen can show. */
function lchRgb(L, C, h) {
  L = Math.min(1, Math.max(0, L));
  for (let c = C; ; c *= 0.9) {
    const v = labToRgbLinear([L, c * Math.cos(h), c * Math.sin(h)]);
    if (c < 0.003 || v.every((x) => x >= -0.0005 && x <= 1.0005)) return v.map(gam8);
  }
}
// The current line's contrast: 4.8:1, more while the screen is dimmed (looks.js, Settings > Dim) so it still has 4.5:1 under the dim.
const curTarget = (behind) => Math.max(4.8, window.lkDimTarget?.(behind) || 0);
const relLum = (rgb) => { const [r, g, b] = rgb.map(lin8); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
function contrast(a, b) { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
const worst = (c, behind) => Math.min(...behind.map((s) => contrast(c, s)));
const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const hueGap = (a, b) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
const PALETTE_V = 3;   // bump when coverColours changes, so saved palettes are worked out again
const INK = [13, 11, 10], WHITE = [251, 251, 250];

/* Groups the cover's pixels by hue (30-degree steps) and lightness (thirds); greys by lightness alone. */
function coverGroups(px) {
  const bins = new Map();
  let total = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [L, a, b] = rgbToLab([px[i], px[i + 1], px[i + 2]]);
    const C = Math.hypot(a, b), h = Math.atan2(b, a);
    const key = C < 0.04 ? 'n' + Math.min(4, Math.floor(L * 5))
      : Math.floor((h + Math.PI) / (Math.PI / 6)) % 12 + ':' + Math.min(2, Math.floor(L * 3));
    let g = bins.get(key);
    if (!g) bins.set(key, g = { n: 0, L: 0, a: 0, b: 0, grey: C < 0.04 });
    g.n++; g.L += L; g.a += a; g.b += b; total++;
  }
  return [...bins.values()].map((g) => {
    const L = g.L / g.n, a = g.a / g.n, b = g.b / g.n;
    return { share: g.n / total, L, C: Math.hypot(a, b), h: Math.atan2(b, a), grey: g.grey };
  }).sort((x, y) => y.share - x.share);
}

/* The cover's colours, from its pixels (RGBA; 48 x 48 is used). main = the most vivid colour that covers a good
   part of the cover (a grey cover gives a grey); alt = the most vivid other colour at least 25 degrees of hue
   away; third = one more. Stored as OKLCH (L, C, h in radians). */
function coverColours(px) {
  const groups = coverGroups(px);
  if (!groups.length) return null;
  // one hue split across lightness thirds counts together
  const hueShare = (g) => groups.filter((o) => !o.grey && hueGap(o.h, g.h) < 0.3).reduce((s, o) => s + o.share, 0);
  const vivid = groups.filter((g) => !g.grey && g.C >= 0.06 && g.share >= 0.015);
  const score = (g) => Math.sqrt(hueShare(g)) * g.C;
  const best = (list) => list.sort((x, y) => score(y) - score(x))[0] || null;
  const main = best(vivid.filter((g) => hueShare(g) >= 0.08)) || best([...vivid]) || groups[0];
  const away = (g, from) => !from || from.grey || hueGap(g.h, from.h) >= 0.44;
  const alt = best(vivid.filter((g) => g !== main && away(g, main)));
  const third = alt && best(vivid.filter((g) => g !== main && g !== alt && away(g, main) && away(g, alt)));
  const keep = (g) => g && { L: +g.L.toFixed(3), C: +g.C.toFixed(3), h: +g.h.toFixed(3) };
  return { main: keep(main), alt: keep(alt), third: keep(third) };
}
/* A colour of this hue moved lighter (on a dark background) or darker (on a light one) until it has `target`
   contrast with everything in `behind`; plain light or dark if even that fails. */
function fitTo(g, target, behind, light) {
  const C = Math.min(g.C, 0.22);
  let L = light ? Math.min(0.9, Math.max(g.L, 0.6)) : Math.max(0.25, Math.min(g.L, 0.5));
  let c = lchRgb(L, C, g.h);
  while (worst(c, behind) < target && L > 0 && L < 1) { L += light ? 0.01 : -0.01; c = lchRgb(L, C, g.h); }
  return worst(c, behind) >= target ? c : light ? [250, 250, 250] : [10, 10, 10];
}
/* `c` faded towards the background as far as `target` contrast allows (solid colours, not opacity). */
function fadeTo(c, target, behind) {
  const A = rgbToLab(c), B = rgbToLab(behind[0]);
  const at = (t) => labToRgbLinear(A.map((v, k) => v + (B[k] - v) * t)).map(gam8);
  let lo = 0, hi = 1;
  for (let i = 0; i < 18; i++) { const t = (lo + hi) / 2; if (worst(at(t), behind) >= target) lo = t; else hi = t; }
  return at(lo);
}
/* Lyric colours from the cover for one background (plus any colours painted over it, `behind`). */
function textPalette(cc, behind) {
  const light = relLum(behind[0]) < 0.2;   // light text on a dark background, dark on a light one
  const fg = lchRgb(light ? 0.96 : 0.22, Math.min(cc.main.C, 0.02), cc.main.h);
  const cur = fitTo(cc.main, curTarget(behind), behind, light);
  const alt = cc.alt ? fitTo(cc.alt, curTarget(behind), behind, light) : fg;
  return {
    cur: hex(cur), alt: hex(alt), fg: hex(fg),
    ctx: hex(fadeTo(alt, 4, behind)), ctxFar: hex(fadeTo(alt, 3.4, behind)),   // as Ink's neighbouring lines
    unsung: hex(fadeTo(fg, 3.6, behind)), dim: hex(fadeTo(fg, 5.2, behind)),   // Focus's unlit words, Terminal's prompt (sits in the glow)
  };
}

/* Album colours: state, the custom properties each style takes, and fetching the cover. */
const COLOURS = ['text', 'cover', 'style'];
let currentColours = COLOURS.includes(store.get(KEY.colours)) ? store.get(KEY.colours) : 'text';
const album = { want: '', palette: null, state: 'none', blocks: null };   // state: none (no cover), loading, ready, failed
const albumMemo = new Map(Object.entries(store.json(KEY.albumCache) || {}));
let albumSet = {};   // the properties album colours put on <html>, so they can be taken off again
/* "Cover background" mode: the full palette for one cover, from its pixels (RGBA, any size; 48 x 48 is used). */
function paletteFromPixels(px) {
  const groups = coverGroups(px);
  if (!groups.length) return null;
  // The main colour is the largest group; a large lot of one hue split across lightness thirds counts together.
  const hueShare = (g) => groups.filter((o) => !o.grey && !g.grey && hueGap(o.h, g.h) < 0.3).reduce((s, o) => s + o.share, 0);
  let dom = groups[0];
  for (const g of groups) if (!g.grey && hueShare(g) > (dom.grey ? dom.share : hueShare(dom)) && g.share > 0.08) dom = g;
  const vivid = groups.filter((g) => !g.grey && g.C >= 0.06 && g.share >= 0.015);
  const distinct = (g, from) => from.grey || hueGap(g.h, from.h) >= 0.44;   // 25 degrees
  const score = (g) => Math.sqrt(g.share) * g.C;
  const acc = vivid.filter((g) => g !== dom && distinct(g, dom)).sort((x, y) => score(y) - score(x))[0] || null;
  const acc2 = acc && vivid.filter((g) => g !== dom && g !== acc && distinct(g, dom) && distinct(g, acc)).sort((x, y) => score(y) - score(x))[0];

  const hue = dom.h, chroma = dom.grey ? Math.min(dom.C, 0.03) : Math.min(dom.C, 0.18);
  // Light text on the colour darkened, or dark text on it lightened: whichever moves it least, so an orange
  // cover stays orange (dark text) and a deep red one stays red (light text). Body text 6:1 against both the
  // background and the glow behind it.
  const scheme = (dark) => {
    const fg = dark ? lchRgb(0.97, Math.min(0.015, chroma), acc ? acc.h : hue) : lchRgb(0.24, Math.min(0.06, chroma), hue);
    const glowOf = (L) => lchRgb(dark ? L + 0.06 : L - 0.04, chroma, hue);
    let L = dark ? Math.min(dom.L, 0.62) : Math.max(dom.L, 0.5);
    let bg = lchRgb(L, chroma, hue), glow = glowOf(L);
    while (worst(fg, [bg, glow]) < 6 && L > 0.03 && L < 1) {
      L += dark ? -0.01 : 0.01;
      bg = lchRgb(L, chroma, hue); glow = glowOf(L);
    }
    return { dark, fg, bg, glow, move: Math.abs(L - dom.L) + (dark ? 0 : 0.04) };
  };
  const a1 = scheme(true), a2 = scheme(false);
  const { dark, fg, bg, glow } = a2.move < a1.move ? a2 : a1;
  const behind = [bg, glow];
  // a text colour in this hue, moved away from the background until it meets `target`
  const fit = (g, target) => {
    let L = dark ? Math.max(g.L, 0.72) : Math.min(g.L, 0.45);
    const C = Math.min(g.C, 0.2);
    let c = lchRgb(L, C, g.h);
    while (worst(c, behind) < target && L > 0 && L < 1) { L += dark ? 0.01 : -0.01; c = lchRgb(L, C, g.h); }
    return worst(c, behind) >= target ? c : fg;
  };
  const cur = acc ? fit(acc, curTarget(behind)) : fg;
  // neighbouring lines: the body colour faded towards the background, just to the contrast wanted
  const fade = (target) => {
    const A = rgbToLab(fg), B = rgbToLab(bg);
    let lo = 0, hi = 1;
    for (let i = 0; i < 18; i++) {
      const t = (lo + hi) / 2;
      const c = labToRgbLinear(A.map((v, k) => v + (B[k] - v) * t)).map(gam8);
      if (worst(c, behind) >= target) lo = t; else hi = t;
    }
    return labToRgbLinear(A.map((v, k) => v + (B[k] - v) * lo)).map(gam8);
  };
  const onCur = contrast(INK, cur) >= contrast(WHITE, cur) ? INK : WHITE;
  const bubbleL = dark ? 0.09 : -0.06;
  let bubble = lchRgb(rgbToLab(bg)[0] + bubbleL, chroma, hue);
  if (contrast(fg, bubble) < 4.8) bubble = bg;
  const blocks = [{ bg: hex(bg), fg: hex(cur) }];
  if (acc && contrast(onCur, cur) >= 4.5 && cur !== fg) blocks.push({ bg: hex(cur), fg: hex(onCur) });
  blocks.push({ bg: hex(fg), fg: hex(bg) });
  return {
    dark,
    bg: hex(bg), glow: hex(glow), fg: hex(fg), cur: hex(cur), onCur: hex(onCur),
    ctx: hex(fade(4)), ctxFar: hex(fade(3.4)), dim: hex(fade(5.2)),
    acc2: hex(acc2 ? fit(acc2, 4.6) : fg), bubble: hex(bubble),
    paper: hex(lchRgb(0.97, Math.min(chroma, 0.03), hue)),
    mark: (acc || !dom.grey) ? hex(lchRgb(0.88, Math.min((acc || dom).C, 0.16), (acc || dom).h)) : '#FFE45C',
    blocks,
  };
}
/* "All from cover" mode: what each style takes when the background comes from the cover too. Most styles
   take every colour. Styles whose current line sits on its own painted card (Sticker, Label maker, Sticky notes, Comic, Flipboard, Slant, Receipt) keep that card and their letters
   and take the background (and neighbouring lines where those sit on it). Night keeps its own dim colours. */
function coverVars(style, p) {
  if (style === 'night') return null;
  const base = { '--bg': p.bg, '--fg': p.fg, '--surface': `radial-gradient(95% 85% at 18% 12%, ${p.glow}, transparent 72%)`,
    '--surface-pos': '0 0', '--fs-fg': p.fg, '--accent': p.cur };
  const near = { '--ctx': p.ctx, '--ctx-far': p.ctxFar, '--ctx-shadow': 'none' };
  const text = { ...near, '--cur': p.cur, '--cur-shadow': 'none', '--unsung': p.ctx, '--lit': p.cur, '--unlit': p.dim,
    '--row2': p.fg, '--w2': p.fg, '--w3': p.acc2, '--e1': p.cur, '--e2': p.fg, '--e3': p.cur,
    '--echo-edge': p.bg, '--dim': p.dim };   // Echo's edge round the letters is the background colour
  switch (style) {
    case 'comic': case 'flipboard': case 'stickynotes': case 'block': return base;
    case 'sticker': case 'labelmaker': case 'slant': return { ...base, ...near };   // Slant keeps its amber band and ink letters
    case 'receipt': return base;   // the paper and its print stay as they are
    case 'highlighter': return { '--bg': p.paper, '--surface': 'none', '--mark': p.mark };   // ink on tinted paper
    case 'chat': return { ...base, '--ctx': p.fg, '--ctx-far': p.ctxFar, '--bubble': p.bubble, '--bubble-cur': p.cur, '--cur': p.onCur };
    case 'duo': return { ...text, '--bg': p.bg, '--duo-bg': p.bg, '--duo-fs': p.fg };   // the next-line panel stays white
    case 'caption': return { ...base, ...near, '--cur': p.fg, '--lit': p.cur, '--stroke': p.dark ? '#000000' : '#FBFBFA' };
    case 'haze': return { ...base, ...text, '--ctx-far': p.ctx, '--haze-glow': 'transparent' };
    case 'instant': return { ...base, ...near };   // the white frame and its ink stay
    case 'overprint': return { '--bg': p.paper, '--ink2': p.mark };   // paper tinted by the cover (multiplied inks need paper), a pale second ink
    case 'rewind': { const t = { ...base, ...text, '--osd': p.fg }; delete t['--cur-shadow']; delete t['--ctx-shadow']; return t; }   // on the cover's own colours the thin far lines need the 4:1 colour and no glow
    case 'teletext': return { ...base, ...text, '--tt-prev': p.ctx, '--tt-head': p.fg, '--tt-song': p.fg };   // the header readable on the cover's colour
    case 'chrome': return p.dark ? { ...base, ...text }   // dark metal on a pale cover, with no white glint
      : { ...base, ...text, '--chrome-hi': p.fg, '--chrome-mid': p.fg, '--chrome-glint': 'transparent' };
    case 'mixtape': return { ...base, ...near };   // the card, its band and its ink stay
    // Special: the pictures in the lyrics' own colours, on a flat background
    case 'afterglow': return { ...base, ...near, '--surface': 'none', '--cur': p.fg, '--ico': p.cur, '--clock': p.ctx };
    case 'rebus':
    case 'score': case 'tuner':   // and the two in its look (special8.js)
      return { ...base, ...text, '--surface': 'none', '--ico': 'color-mix(in oklab, var(--cur) 74%, var(--bg))', '--clock': p.ctx };
    case 'latetexts': return { ...base, '--surface': 'none', '--cur': p.fg, '--ctx': p.fg, '--ctx-far': p.ctxFar, '--bubble': p.bubble, '--bubble-cur': p.cur, '--on-cur': p.onCur };
    // Source: the panes and the highlighted row a step away from the letters, so nothing loses contrast on them
    case 'source': { const away = (k) => `color-mix(in oklab, ${p.bg} ${k}%, ${p.dark ? '#000000' : '#FFFFFF'})`;
      return { ...base, ...text, '--surface': 'none', '--fn': p.acc2, '--row': away(74), '--pane': away(56), '--edge-line': `color-mix(in oklab, ${p.bg} 82%, ${p.fg})` }; }
    case 'mixedtype': return { ...base, ...text, '--mt-a': p.fg, '--mt-a-ink': p.bg, '--mt-b': p.cur, '--mt-b-ink': p.bg };
    // The fourth set (special4.js)
    case 'lockscreen': return { ...base, ...near, '--cur': p.fg, '--unlit': p.dim, '--acc': p.cur, '--on-acc': p.bg, '--ls-a': p.glow, '--ls-b': 'transparent', '--ls-c': p.bg };
    case 'voicenote': return { ...base, '--surface': 'none', '--cur': p.fg, '--ctx': p.fg, '--ctx-far': p.ctxFar, '--unlit': p.dim, '--bubble': p.bubble, '--bubble-cur': p.bubble, '--on-cur': p.fg, '--wave': p.cur };
    case 'suggested': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--acc': p.cur, '--field': `color-mix(in oklab, ${p.bg} 74%, ${p.dark ? '#000000' : '#FFFFFF'})` };
    case 'cursors': return { ...base, ...text, '--surface': 'var(--grid)', '--c1': p.cur, '--c1-ink': p.bg, '--c2': p.acc2, '--c2-ink': p.bg };
    case 'capsules': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.fg, '--k-ink': p.bg };
    case 'autofocus': return { ...base, ...text, '--cur': p.fg, '--acc': p.cur, '--b0': p.dark ? p.cur : '#FFFFFF', '--b1': p.dark ? p.acc2 : '#FFFFFF', '--b2': p.dark ? p.fg : '#FFFFFF', '--b3': p.dark ? p.cur : '#FFFFFF' };   // the lights behind: on a pale cover, paler still
    case 'gallery': return { ...base, ...text, '--cur': p.fg, '--card': p.fg, '--card-ink': p.bg, '--lamp': p.glow, '--surface': 'none' };
    case 'shopsigns': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--s1': p.cur, '--s2': p.acc2, '--s3': p.fg, '--s-ink': p.bg, '--tube': p.dark ? '#FFFFFF' : '#000000', '--glow-near': p.dark ? '14%' : '8%', '--glow-far': p.dark ? '24%' : '10%', '--lit-near': p.dark ? '12%' : '8%', '--lit-far': p.dark ? '4%' : '3%', '--lit-floor': p.dark ? '8%' : '4%' };
    // The fifth set (special5.js)
    case 'switches': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.fg, '--k-ink': p.bg, '--off': p.bubble, '--knob': p.bg, '--knob-ink': p.fg, '--slide': p.fg };
    case 'wayfinding': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--sign': p.cur, '--on': p.bg, '--on-dim': p.bg };
    case 'richtext': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.cur, '--k2': p.acc2, '--k-ink': p.bg, '--sel': p.bubble, '--bar': p.bubble };
    case 'metro': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.cur, '--k-ink': p.bg, '--stop': p.fg };
    // The sixth set (special6.js)
    case 'peek': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.cur, '--k-ink': p.bg };
    case 'reactions': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.cur, '--k-ink': p.bg, '--pill': p.bubble };
    case 'island': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--pill': p.bubble, '--k0': p.cur, '--k-ink': p.bg };
    case 'keycaps': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--cap-a': p.bubble, '--cap-b': p.bubble, '--lip': `color-mix(in oklab, ${p.bg} 62%, #000000)`, '--lamp': p.cur, '--k0': p.cur, '--k1': p.acc2, '--k2': p.fg, '--k-ink': p.bg };
    case 'cells': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--head': p.bubble, '--rule': `color-mix(in oklab, ${p.bg} 82%, ${p.fg})`, '--sel': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.cur, '--k-ink': p.bg };
    case 'redstring': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--paper': p.fg, '--k0': p.bg, '--k1': p.bg, '--k2': p.bg, '--k-ink': p.fg, '--on-paper': p.bg, '--string': p.cur, '--pin': p.cur };
    // The seventh set (special7.js)
    case 'mappins': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.cur, '--k-ink': p.bg, '--lamp': `color-mix(in oklab, ${p.bg} 55%, ${p.fg})`, '--block': `color-mix(in oklab, ${p.bg} 95%, ${p.fg})`, '--park': `color-mix(in oklab, ${p.bg} 92%, ${p.cur})` };
    case 'envelopes': return { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.cur, '--k-ink': p.bg, '--card': p.fg };
    // The ones with a layout of their own (special9.js, special10.js): their panels recede from the letters (deeper on a deep
    // cover, paler on a pale one), so nothing loses contrast on them; cards that are paper keep their paper and ink
    case 'checklist': case 'timeline': case 'poll': case 'picker': case 'phonecall': case 'boardingpass': case 'swatches': case 'dictionary': case 'glide':
    case 'widgets': case 'countdown': case 'storyboard': case 'mixer': case 'kanban': case 'slides': case 'ereader': case 'whiteboard': case 'quiz': {
      const away = (k) => `color-mix(in oklab, ${p.bg} ${k}%, ${p.dark ? '#000000' : '#FFFFFF'})`, to = (k) => `color-mix(in oklab, ${p.bg} ${k}%, ${p.fg})`;
      const own = { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.fg, '--k-ink': p.bg, '--ctx-far': p.ctx, '--off': away(76), '--rail': to(80) };
      const swatch = [[p.cur, p.bg], [p.acc2, p.bg], [p.glow, p.fg], [p.fg, p.bg], [p.bg, p.fg]], deep = p.dark ? p.bg : p.fg;
      return { ...own, ...{
        checklist: { '--off': to(56) },
        timeline: { '--k0': p.acc2, '--bed': away(80), '--off': to(86), '--clip': p.cur, '--on-clip': p.bg, '--head': p.fg, '--rule-c': to(72) },
        poll: { '--off': away(84), '--fill': p.dark ? away(46) : p.mark, '--fill-2': p.dark ? away(66) : `color-mix(in oklab, ${p.mark} 50%, ${p.bg})` },
        phonecall: { '--surface': base['--surface'], '--glow': p.bg, '--off': to(84), '--end': p.fg, '--on-end': p.bg },
        glide: { '--bed': away(80), '--off': to(88), '--on-off': p.fg, '--dot': p.fg },
        storyboard: { '--off': to(70), '--tint': away(66) },
        mixer: { '--seg': to(80), '--slot': away(40), '--knob': p.fg, '--knob-off': to(50) },
        kanban: { '--off': away(86), '--card': away(70), '--on-card': away(52), '--edge': p.cur },
        slides: { '--slide': away(56), '--thumb': away(74) },
        ereader: { '--mark': p.dark ? away(40) : p.mark },
        quiz: { '--dot': away(48) },
        boardingpass: { '--cur': '#10182B', '--unlit': '#646C80', '--k0': deep, '--k-ink': '#FFFFFF' },
        swatches: { '--cur': '#17171B', '--unlit': '#6B6B74', '--k0': '#F1EFEA', '--k-ink': '#17171B', '--off': '#DDDAD2', ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => swatch[i % 5]).flatMap(([c, ink], i) => [[`--s${i}`, c], [`--i${i}`, ink]])) },
      }[style] };
    }
    default: return { ...base, ...text };
  }
}
/* A solid block in the cover's own main colour with letters on it: white where the colour is deep enough, else ink on the
   colour made light enough. The block itself stands out from what is behind it (2.6:1 or more). */
function solidBlock(g, bg) {
  let L = Math.min(0.88, Math.max(0.5, g.L)), c = lchRgb(L, Math.min(g.C, 0.24), g.h);
  while (contrast(c, bg) < 2.6 && L < 0.9) { L += 0.01; c = lchRgb(L, Math.min(g.C, 0.24), g.h); }
  return contrast(WHITE, c) >= 4.6 ? { bg: hex(c), ink: '#FFFFFF' } : { bg: hex(fitTo({ ...g, L }, 5.5, [INK], true)), ink: INK_HEX };
}
/* Colours painted over a style's background that lyrics can sit on, so the text is fitted against them too. */
const SURFACES = { aurora: ['#1E555C', '#762638', '#16464E'], karaoke: ['#2E1A35'], typewriter: ['#E2D8C0'], notebook: ['#B7C6E4'], haze: ['#3B2D58', '#1D4650'], rewind: ['#151A36', '#2A2E4A'], chrome: ['#191E38'], source: ['#1F222C'] };   // Source: the highlighted row. Rewind: the top of its picture and its scanline glow
const INK_HEX = '#0D0B0A';
const rgbOf = (v) => {   // any CSS colour to [r, g, b]
  const x = document.createElement('canvas').getContext('2d');
  x.fillStyle = '#000'; x.fillStyle = v.trim() || '#000';
  const f = x.fillStyle;
  if (f[0] === '#') return [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16));
  return f.match(/[\d.]+/g).slice(0, 3).map(Number);
};
/* What album colours change in each style: the lyric colours, never the background. Styles whose current line
   sits on its own card get the card in the cover's colour instead (Sticky notes, Highlighter's marker, Chat's
   bubble, Label maker's tape, Slant's band) or dark letters in it (Sticker, Receipt); Comic is left alone; Night keeps its own. */
function albumVars(style, cc, from = root) {
  if (style === 'night' || style === 'comic') return null;
  const own = (k) => rgbOf(getComputedStyle(from).getPropertyValue(k));
  const bg = own('--bg');
  const behind = [bg, ...(SURFACES[style] || []).map(rgbOf)];
  const p = textPalette(cc, behind);
  const near = { '--ctx': p.ctx, '--ctx-far': p.ctxFar, '--ctx-shadow': 'none' };
  const text = { ...near, '--cur': p.cur, '--accent': p.cur, '--cur-shadow': 'none', '--unsung': p.unsung, '--lit': p.cur,
    '--unlit': p.dim, '--dim': p.dim, '--row2': p.alt, '--w2': p.alt, '--w3': p.fg, '--e1': p.cur, '--e2': p.alt, '--e3': p.cur };
  const card = (g) => hex(fitTo(g || cc.main, 7, [INK], true));   // pale, for ink letters
  const deeper = () => {   // Rebus's and Sleeve's pictures: a deeper shade of the words' colour, as strong
    const [L, a, b] = rgbToLab(rgbOf(p.cur)), deep = (k) => labToRgbLinear([L * k, a, b]).map(gam8);
    let k = 0.74;
    while (k < 1 && worst(deep(k), behind) < 3) k += 0.02;
    return hex(deep(k));
  };
  switch (style) {
    case 'neon': case 'terminal': case 'led': {   // a glow in its own colour, which lifts what is behind the letters a little
      const glow = hex(fitTo(cc.main, 5.6, behind, relLum(bg) < 0.2));
      return { ...text, '--cur': glow, '--lit': glow, '--e1': glow, '--cur-shadow': `0 0 0.3em ${glow}4D` };
    }
    case 'sticker': return { ...near, '--cur': hex(fitTo(cc.main, 7, [WHITE], false)) };
    case 'labelmaker': return { ...near, '--tape': hex(fitTo(cc.main, 7, [WHITE], false)) };
    case 'slant': return { ...near, '--band': card(cc.main) };   // the band in a pale cover colour, ink letters
    case 'receipt': return { '--cur': hex(fitTo(cc.main, 7, [WHITE], false)) };   // printed in a deep cover colour on the white paper
    case 'stickynotes': return { '--note-a': card(cc.main), '--note-b': card(cc.alt), '--note-c': card(cc.third || cc.alt) };
    case 'highlighter': return { '--mark': card(cc.main) };
    case 'chat': return { '--bubble-cur': card(cc.main) };
    case 'flipboard': {
      const q = textPalette(cc, [own('--cell'), own('--board')]);
      return { ...near, '--cur': q.cur };
    }
    case 'duo': {   // the current line's panel is ink whatever the background
      const q = textPalette(cc, [INK]);
      return { '--cur': q.cur, '--ctx': q.ctx, '--ctx-far': q.ctxFar };
    }
    case 'block': return {};   // blockColours()
    case 'caption': return { ...near, '--cur': p.fg, '--lit': p.cur };   // plain words near white, the sung word in the cover's colour
    case 'instant': return { ...near, '--cur': hex(fitTo(cc.main, 7, [WHITE], false)) };   // written in a deep cover colour on the white strip
    case 'overprint': {   // the main ink in the cover's colour (deep enough for the paper), the second pass in a light one,
      const g = cc.alt || cc.main;   // light enough that the main ink keeps 4.5:1 where the two meet
      return { ...text, '--ink2': hex(fitTo(g, 4.6, [rgbOf(p.cur)], true)) };
    }
    case 'rewind': { const t = { ...text }; delete t['--cur-shadow']; delete t['--ctx-shadow']; return t; }   // keeps its red and blue edges
    case 'teletext': return { ...text, '--tt-prev': p.ctx };   // the header and its blocks keep teletext's own colours
    case 'mixtape': {   // written in a deep cover colour on the card; the band in the cover's colour under pale lettering
      const paper = own('--paper');
      return { ...near, '--cur': hex(fitTo(cc.main, 7, [paper], false)), '--paper-ctx': hex(fitTo(cc.alt || cc.main, 4.6, [paper], false)),
        '--mx-band': hex(fitTo(cc.main, 5, [WHITE], false)) };
    }
    // Special, as the recordings colour them. Afterglow: near-white words, the cover in the pictures.
    // Rebus: everything in the cover's main colour. Late texts: the bubbles on the right and the pins in it.
    case 'afterglow': case 'rebus': case 'latetexts':
    case 'score': case 'tuner': {   // the two in Rebus's look
      const second = cc.alt || cc.main, lit = (g, k) => hex(fitTo(g, k, behind, true));
      if (style === 'afterglow') return { '--cur': p.fg, '--ico': lit(second, 5.5) };
      if (style !== 'latetexts') {
        return { '--cur': p.cur, '--fg': p.cur, '--ico': deeper(), '--ctx': hex(fadeTo(rgbOf(p.cur), 4, behind)), '--ctx-far': hex(fadeTo(rgbOf(p.cur), 3.4, behind)) };
      }
      return { '--bubble-cur': hex(fitTo(cc.main, 5, [own('--on-cur')], false)), '--pin': lit(second, 7) };
    }
    case 'sleeve': return { ...text, '--ico': deeper() };
    case 'source': return { ...text, '--fn': p.alt };
    case 'mixedtype': { const b = solidBlock(cc.main, bg); return { ...text, '--mt-b': b.bg, '--mt-b-ink': b.ink }; }
    /* The fourth set (special4.js): the words stay near white and one thing in each carries the cover, as in the styles they
       take after: the app's icon, the wave, the arrow, the capsules, the brackets, the signs. */
    case 'autofocus': {   // the city's lights too, as the signs below
      const lit = (g) => hex(fitTo(g, 5, behind, true)), a = lit(cc.main);
      return { ...near, '--cur': p.fg, '--unlit': p.dim, '--acc': hex(fitTo(cc.main, 6, behind, true)), '--b0': a, '--b1': lit(cc.alt || { ...cc.main, L: 0.9, C: cc.main.C * 0.45 }), '--b2': lit({ ...cc.main, L: 0.86, C: cc.main.C * 0.75 }), '--b3': lit(cc.third || cc.main) };
    }
    case 'lockscreen': case 'suggested': return { ...near, '--cur': p.fg, '--unlit': p.dim, '--acc': hex(fitTo(cc.main, 6, behind, true)) };
    case 'voicenote': { const onCur = own('--on-cur');   // the bubble on the right in the cover's colour, the wave in its lighter one
      const b = fitTo(cc.main, 6, [onCur], false); return { '--bubble-cur': hex(b), '--wave': hex(fitTo(cc.alt || cc.main, 4.5, [b, own('--bubble')], true)) }; }
    case 'cursors': return { ...near, '--unlit': p.dim, '--c1': hex(fitTo(cc.main, 7, [INK], true)), '--c2': hex(fitTo(cc.alt || { ...cc.main, L: 0.92, C: cc.main.C * 0.4 }, 7, [INK], true)) };
    case 'capsules': case 'shopsigns': {
      const lit = (g) => hex(fitTo(g, 7, [INK], true)), [a, b, c] = [cc.main, cc.alt || { ...cc.main, L: 0.9, C: cc.main.C * 0.45 }, cc.third || cc.alt || { ...cc.main, L: 0.95, C: cc.main.C * 0.2 }];
      if (style === 'shopsigns') return { ...near, '--unlit': `color-mix(in oklab, ${p.dim} 84%, ${p.fg})`, '--s1': lit(a), '--s2': lit(b), '--s3': lit(c) };
      return { ...near, '--unlit': p.dim, '--k0': lit(a), '--k1': lit(b), '--k2': lit(c) };
    }
    case 'gallery': return { ...near, '--unlit': p.dim, '--cur': p.cur };
    /* The fifth set (special5.js): the same, the words near white and the things among them in the cover's colours. */
    case 'wayfinding': { const sign = fitTo(cc.main, 8, [INK], true); return { ...near, '--unlit': p.dim, '--sign': hex(sign), '--on-dim': hex(fadeTo(INK, 4.6, [sign])) }; }
    case 'switches': case 'richtext': case 'metro':
    case 'peek': case 'reactions': case 'island': case 'keycaps': case 'cells': case 'redstring':   // and the sixth (special6.js)
    case 'mappins': case 'envelopes': {   // and the seventh (special7.js)
      const lit = (g) => hex(fitTo(g, 7, [INK], true)), a = cc.main, b = cc.alt || { ...cc.main, L: 0.9, C: cc.main.C * 0.45 }, c = cc.third || cc.alt || { ...cc.main, L: 0.95, C: cc.main.C * 0.2 };
      const more = { keycaps: { '--lamp': lit(a) }, cells: { '--sel': lit(a) }, redstring: { '--string': hex(fitTo(a, 4.5, behind, true)), '--pin': lit(a) } }[style];
      return { ...near, '--unlit': p.dim, '--k0': lit(a), '--k1': lit(b), '--k2': lit(c), ...more };
    }
    /* The ones with a layout of their own (special9.js, special10.js): the panels stay their neutral selves, and the one
       colour in each is the cover's; where the panel is the colour (a slide, the poll's bar), a deep shade of it. */
    case 'checklist': case 'timeline': case 'poll': case 'picker': case 'phonecall': case 'boardingpass': case 'swatches': case 'dictionary': case 'glide':
    case 'widgets': case 'countdown': case 'storyboard': case 'mixer': case 'kanban': case 'slides': case 'ereader': case 'whiteboard': case 'quiz': {
      const a = cc.main, b = cc.alt || { ...a, L: 0.9, C: a.C * 0.45 }, c = cc.third || cc.alt || { ...a, L: 0.95, C: a.C * 0.2 }, lit = (g) => hex(fitTo(g, 7, [INK], true));
      const under = (g, k, on, L = 1) => hex(fitTo({ ...g, L: Math.min(g.L, L) }, k, [on], false)), shade = (L, C) => hex(lchRgb(L, Math.min(a.C, C), a.h));   // dark enough for letters in `on`; a dark shade of the cover
      const more = {
        timeline: () => ({ '--k0': lit(b), '--clip': under(a, 6, WHITE) }),
        poll: () => ({ '--fill': under(a, 4.1, own('--unlit'), 0.42), '--fill-2': shade(0.27, 0.03) }),
        phonecall: () => ({ '--glow': shade(0.27, 0.07) }),
        boardingpass: () => ({ '--k0': under(a, 5.4, WHITE), '--k-ink': '#FFFFFF' }),
        swatches: () => ({ '--k0': hex(own('--k0')), '--k-ink': hex(own('--k-ink')), ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => { const g = [a, b, c][i % 3], t = lchRgb([0.66, 0.8, 0.48, 0.88][Math.floor(i / 3)], Math.min(g.C, 0.17), g.h); return [[`--s${i}`, hex(t)], [`--i${i}`, contrast(INK, t) >= contrast(WHITE, t) ? INK_HEX : '#FFFFFF']]; }).flat()) }),
        storyboard: () => ({ '--tint': shade(0.29, 0.045) }),
        kanban: () => ({ '--on-card': shade(0.29, 0.05), '--edge': shade(0.56, 0.15), '--unlit': hex(fadeTo(own('--cur'), 4.4, [lchRgb(0.29, Math.min(a.C, 0.05), a.h)])) }),
        slides: () => { const back = fitTo({ ...a, L: Math.min(a.L, 0.42), C: Math.min(a.C, 0.12) }, 8, [own('--cur')], false); return { '--k0': hex(fitTo(b, 6, [back], true)), '--slide': hex(back), '--thumb': shade(0.27, 0.035), '--unlit': hex(fadeTo(own('--cur'), 4.2, [back])), '--ctx': hex(fadeTo(own('--cur'), 6, [back])) }; },
        ereader: () => ({ '--mark': under(a, 6, own('--cur'), 0.46) }),
      }[style];
      return { '--k0': lit(a), '--k1': lit(b), '--k2': lit(c), '--k-ink': INK_HEX, ...(more ? more() : {}) };
    }
    default: return text;
  }
}
/* Colour block's screens in the cover's colours: pale main with ink, deep main with white, pale second with ink. */
function albumBlocks(cc) {
  const pale = (g) => hex(fitTo(g, 7, [INK], true));
  const b = [{ bg: pale(cc.main), fg: INK_HEX }, { bg: hex(fitTo(cc.main, 7, [WHITE], false)), fg: '#FBFBFA' }];
  if (cc.alt) b.push({ bg: pale(cc.alt), fg: INK_HEX });
  return b;
}
/* ---------- Your styles (20 Dec 2026, backlog S6) ----------
   A style made in Style > Your styles (mystyles.js): one of the styles for its layout and movement, a background
   colour, a lyrics colour and a font. Kept on this device (lyricsScreen.myStyles, at most 12). It is on while
   lyricsScreen.myStyle names it and the style in use is the one it was made from, so a song rule, shuffle or preset
   that puts another style on for a song leaves it off for that song. Picking a style card or a Colours choice turns it
   off. Its colours go through the same per-style rules as "All from cover" (coverVars), from a palette made here, so
   every style keeps its checked contrast: the lyrics colour moves lighter or darker only as far as the current line
   needs for 4.8:1 (more under Dim), the background only as far as body text needs for 6:1. Night can't be a base
   (it keeps its own dim colours). Here, not in mystyles.js, so the first paint of a visit is already in it. */
const MY = { list: 'lyricsScreen.myStyles', on: 'lyricsScreen.myStyle', max: 12 };
const HEX6 = /^#[0-9A-F]{6}$/i;
const myOk = (d) => !!d && typeof d === 'object' && Object.hasOwn(STYLES, d.base) && d.base !== 'night' && HEX6.test(d.bg) && HEX6.test(d.ink);
let myCast = null;   // the TV: the phone's own style, from the cast settings
function myStyles() {
  const v = store.json(MY.list);
  if (!Array.isArray(v)) return [];
  return v.map((d) => (d && Object.hasOwn(GONE_STYLES, d.base) ? { ...d, base: 'ink' } : d))   // made from a style that has gone: its colours and font stay, on Ink
    .filter((d) => myOk(d) && typeof d.id === 'string').slice(0, MY.max);
}
function myOn() {
  const d = TV ? myCast : (store.get(MY.on) ? myStyles().find((x) => x.id === store.get(MY.on)) : null);
  return d && d.base === currentStyle ? d : null;
}
function myPalette(bgHex, inkHex) {
  const lch = (rgb) => { const [L, a, b] = rgbToLab(rgb); return { L, C: Math.hypot(a, b), h: Math.atan2(b, a) }; };
  const want = rgbOf(bgHex), B = lch(want);
  const dark = contrast(WHITE, want) >= contrast(INK, want);   // light text on it, or dark
  const fg = dark ? lchRgb(0.97, Math.min(0.015, B.C), B.h) : lchRgb(0.22, Math.min(0.04, B.C), B.h);
  let bg = want, L = B.L;
  while (contrast(fg, bg) < 6 && L > 0.01 && L < 0.99) { L += dark ? -0.01 : 0.01; bg = lchRgb(L, B.C, B.h); }
  const behind = [bg], target = curTarget(behind);
  const ink = rgbOf(inkHex), K = lch(ink);
  let cur = ink;
  if (worst(cur, behind) < target) {
    let l = K.L;
    do { l += dark ? 0.01 : -0.01; cur = lchRgb(l, K.C, K.h); } while (worst(cur, behind) < target && l > 0 && l < 1);
    if (worst(cur, behind) < target) cur = fg;
  }
  const onCur = contrast(INK, cur) >= contrast(WHITE, cur) ? INK : WHITE;
  let bubble = lchRgb(rgbToLab(bg)[0] + (dark ? 0.09 : -0.06), Math.min(B.C, 0.18), B.h);
  if (contrast(fg, bubble) < 4.8) bubble = bg;
  const blocks = [{ bg: hex(bg), fg: hex(cur) }];
  if (contrast(onCur, cur) >= 4.5 && hex(cur) !== hex(fg)) blocks.push({ bg: hex(cur), fg: hex(onCur) });
  blocks.push({ bg: hex(fg), fg: hex(bg) });
  return {
    dark, bg: hex(bg), glow: hex(bg), fg: hex(fg), cur: hex(cur), onCur: hex(onCur),
    ctx: hex(fadeTo(cur, 4, behind)), ctxFar: hex(fadeTo(cur, 3.4, behind)), dim: hex(fadeTo(fg, 5.2, behind)),
    acc2: hex(fadeTo(cur, 4.6, behind)), bubble: hex(bubble),
    paper: hex(lchRgb(0.97, Math.min(B.C, 0.03), B.h)), mark: hex(lchRgb(0.88, Math.min(K.C, 0.16), K.h)), blocks,
    moved: { bg: hex(bg) !== bgHex.toUpperCase(), ink: hex(cur) !== inkHex.toUpperCase() },
  };
}
const albumOn = () => currentColours !== 'style' && !!album.palette && currentStyle !== 'night' && (currentColours === 'cover' || currentStyle !== 'comic');
/* What a style takes from the cover, or from a style of your own (S6), which comes first. `from`: where to read the style's own
   background; Medley asks for its next styles while another one is on screen. */
function coloursFor(style, from = root) {
  const mine = myOn();
  if (mine) return coverVars(style, myPalette(mine.bg, mine.ink)) || {};
  return (albumOn() && (currentColours === 'cover' ? coverVars(style, album.palette.full) : albumVars(style, album.palette, from))) || {};
}
let coloursGen = 0;   // counts every change of cover, colours or style: what Medley worked out before it no longer holds
function applyAlbum(next) {   // next: the same cover and choices, Medley's next line in another style: { set, bg }
  for (const k of Object.keys(albumSet)) root.style.removeProperty(k);
  const mine = myOn();
  if (!next) {
    coloursGen++;
    root.classList.remove('album');
    album.blocks = currentStyle !== 'block' ? null : mine ? myPalette(mine.bg, mine.ink).blocks
      : albumOn() ? (currentColours === 'cover' ? album.palette.full.blocks : albumBlocks(album.palette)) : null;
  }
  albumSet = next ? next.set : coloursFor(shownStyle());
  for (const [k, v] of Object.entries(albumSet)) root.style.setProperty(k, v);
  if (!next) root.classList.toggle('album', !!mine || albumOn());
  const bg = next ? next.bg : getComputedStyle(root).getPropertyValue('--bg').trim() || '#0D0B0A';
  document.querySelector('meta[name="theme-color"]').content = bg;
  if (!next) root.style.setProperty('--msg', messageColour(bg));
  if (!next || !$('styleSheet').hidden) markColours();
  glassTone(bg);
}
/* The colour of a message on the empty screen ("Nothing playing on Spotify", "No lyrics found"). It is the neighbouring
   lines' colour, which is meant for large lyrics (about 4:1) and in some styles only for a note, a bubble or a receipt:
   on the bare background Receipt's message could not be seen at all (22 Dec). So the same colour, less see-through,
   until it has 4.8:1; plain paper or ink, faded, if it can't. Night stays dim on purpose. */
function messageColour(bg) {
  const behind = rgbOf(bg), el = $('message');
  root.style.removeProperty('--msg');
  const own = getComputedStyle(el).color, n = /^rgba?\(/.test(own) ? own.match(/[\d.]+/g).map(Number) : null;
  if (!n || currentStyle === 'night') return own;
  for (let a = n[3] ?? 1; ; a = Math.min(1, a + 0.02)) {
    const c = n.slice(0, 3).map((v, i) => Math.round(v * a + behind[i] * (1 - a)));
    if (contrast(c, behind) >= 4.8) return hex(c);
    if (a >= 1) break;
  }
  return hex(fadeTo(contrast(WHITE, behind) >= contrast(INK, behind) ? WHITE : INK, 7, [behind]));
}
/* resetStage takes off the full-screen button colour Colour block sets per block; this puts album's back. */
function restoreFsFg() {
  if (albumSet['--fs-fg']) root.style.setProperty('--fs-fg', albumSet['--fs-fg']);
  else root.style.removeProperty('--fs-fg');
}
const blockColours = () => ((myOn() || albumOn()) && album.blocks) || BLOCKS;
function setPalette(p, state) {
  album.state = state;
  if (JSON.stringify(p) === JSON.stringify(album.palette)) { markColours(); markChooser(); return; }
  album.palette = p;
  applyAlbum();
  markChooser();   // the summary line says whether cover colours are in use
  if (currentStyle === 'block') invalidate();   // its colours are set by the layout
  render();
}
function rememberPalette(url, p) {
  albumMemo.delete(url); albumMemo.set(url, p);
  while (albumMemo.size > 80) albumMemo.delete(albumMemo.keys().next().value);
  store.set(KEY.albumCache, JSON.stringify(Object.fromEntries(albumMemo)));
}
/* Called when the song changes. The last song's colours stay until the new cover has been read. */
function albumColours(item) {
  const url = coverOf(item, true);   // the smallest cover (64 px) is plenty for colours
  album.want = url;
  if (!url) { setPalette(null, 'none'); return; }
  const known = albumMemo.get(url);
  if (known && known.v === PALETTE_V) { setPalette(known, 'ready'); return; }
  album.state = 'loading';
  const img = new Image();
  img.crossOrigin = 'anonymous';   // Spotify's image server allows it, so the pixels can be read
  img.onload = () => {
    if (album.want !== url) return;
    let p = null;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 48;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 48, 48);
      const px = x.getImageData(0, 0, 48, 48).data;
      p = coverColours(px);
      if (p) p.full = paletteFromPixels(px);   // for "All from cover"
    } catch { p = null; }   // a cover that cannot be read
    if (p) { p.v = PALETTE_V; rememberPalette(url, p); }
    setPalette(p, p ? 'ready' : 'failed');
  };
  img.onerror = () => { if (album.want === url) setPalette(null, 'failed'); };
  img.src = url;
}
/* The Colours switch at the top of the Styles tab. What each choice does is behind its info button; the line under the
   switch says why the choice doesn't show here (a style that keeps its own colours, a song with no cover). */
function markColours() {
  const mine = myOn();
  document.querySelectorAll('#styleSheet [data-pick-colours]').forEach((b) => b.setAttribute('aria-pressed', String(!mine && b.dataset.pickColours === currentColours)));
  const hint = $('colourHint'), sw = $('colourSwatches');
  if (!hint) return;
  const p = album.palette;
  sw.replaceChildren();
  if (mine || albumOn()) {
    const v = getComputedStyle(root);
    ['--cur', '--ctx', '--bg'].forEach((k) => { const s = document.createElement('span'); s.style.background = v.getPropertyValue(k).trim(); sw.append(s); });
  }
  sw.hidden = !sw.childElementCount;
  hint.textContent = mine ? `“${mine.name || 'Your style'}” uses its own colours. Pick one of these to go back to the cover’s or the style’s.`
    : currentColours === 'style' ? ''
    : currentStyle === 'night' ? 'Night always uses its own dim colours.'
    : currentStyle === 'comic' && currentColours === 'text' ? 'Comic keeps its own colours here. Pick All from cover to colour it too.'
    : !p && album.state !== 'loading' && player.trackId ? 'This song has no cover, so you’re seeing the style’s own colours.' : '';
  const own = currentColours !== 'text' ? ''
    : currentStyle === 'afterglow' ? ' Afterglow keeps its words near white, and its pictures take the cover’s colours.'
    : currentStyle === 'latetexts' ? ' In Late texts, the bubbles on the right and the map pins take the cover’s colours.'
    : currentStyle === 'medley' ? ' In Medley, each line takes the cover’s colours the way its own style does, and the backgrounds stay as they are.' : '';
  $('colourTip').textContent = 'Lyrics from cover colours the words from the song’s cover and leaves the background as it is. ' +
    'All from cover colours the background too. Style’s own uses the colours each style came with.' + own +
    ' The cards below always show each style’s usual colours.';
}

function loadFont(key) {
  const f = FONTS[key];
  if (!f || !f.family || document.getElementById('font-' + key)) return;
  const link = document.createElement('link');
  link.id = 'font-' + key; link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=' + f.family + '&display=swap';
  // Re-fit once the font has arrived, as widths change. If it never arrives, the font stack in the
  // CSS falls back to one of the existing fonts.
  link.addEventListener('load', () => {
    if (key === shownFont()) document.fonts.load(FONTS[key].weight + ' 40px ' + FONTS[key].css).then(invalidate, invalidate);
  });
  document.head.appendChild(link);
}
/* The Style panel (19 Dec, optimisation audit): its tiles out of view are not drawn until they are scrolled near
   (content-visibility in the CSS), and a font's file is only fetched once text uses it. So fetch every font's file
   when the panel opens, as happened before, and each preview is already in its own typeface when it scrolls in. */
function warmFont(key) {
  const f = FONTS[key];
  if (!f || !f.family) return;
  loadFont(key);
  const link = document.getElementById('font-' + key);
  const fetchFile = () => { document.fonts.load(f.weight + ' 40px ' + f.css).catch(() => {}); };
  if (link.sheet) fetchFile(); else link.addEventListener('load', fetchFile, { once: true });
}
// Re-fit when the font on screen finishes loading: until then the text is laid out in the fallback font,
// and a wider or taller real font would otherwise overflow.
document.fonts.addEventListener('loadingdone', (e) => {
  const fam = FONTS[shownFont()].css.replace(/["']/g, '');
  if (e.fontfaces.some((ff) => ff.family.replace(/["']/g, '') === fam)) invalidate();
});
function applyStyle() {
  root.dataset.style = shownStyle();
  root.dataset.font = shownFont();
  root.toggleAttribute('data-mix', !!STYLES[currentStyle].mix);
  root.style.setProperty('--scale', String(currentScale));
  window.lkStyled?.();   // looks.js: line and letter spacing on top of the font's own (Settings > Spacing)
  loadFont(shownFont());
  applyAlbum();   // also sets the theme colour
  markChooser();
  invalidate();
  render();
  castSendSettings();   // casting: the TV follows every style, font, size and colour change
}

/* ---------- Style chooser ---------- */
const SAMPLE = ['and the city lights go low', 'Sing it back to me', 'under a silver sky'];
/* Some previews need their sample split into words or letters, or copied for an echo. */
function decorateTile(art, kind) {
  const c = art.querySelector('.c');
  const text = c.textContent;
  const span = (cls, t) => { const e = document.createElement('span'); e.className = cls; e.textContent = t; return e; };
  if (kind === 'bounce' || kind === 'labelmaker') {
    c.textContent = '';
    text.split(' ').forEach((w, i) => { if (i) c.append(' '); c.appendChild(span('w', w)); });
  } else if (kind === 'flipboard') {
    c.textContent = '';
    text.split(' ').forEach((w, i) => {   // words stay whole when the preview wraps
      if (i) c.appendChild(span('k', ''));
      const g = span('kw', '');
      [...w].forEach((ch) => g.appendChild(span('k', ch)));
      c.appendChild(g);
    });
  } else if (kind === 'stack' || kind === 'medley') {
    c.textContent = '';
    ['Sing it', 'back', 'to me'].forEach((t) => c.appendChild(span('r', t)));
  } else if (kind === 'highlighter') {
    c.textContent = '';
    c.appendChild(span('m', text));
  } else if (kind === 'focus' || kind === 'underline' || kind === 'caption' || kind === 'swell' || kind === 'mixtape' || kind === 'afterglow' || kind === 'rebus' || kind === 'source' || kind === 'mixedtype' || kind === 'sleeve'
    || ['lockscreen', 'voicenote', 'suggested', 'cursors', 'capsules', 'autofocus', 'gallery', 'shopsigns', 'switches', 'wayfinding', 'richtext', 'metro', 'peek', 'reactions', 'island', 'keycaps', 'cells', 'redstring', 'mappins', 'envelopes', 'score', 'tuner', 'checklist', 'timeline', 'poll', 'picker', 'phonecall', 'boardingpass', 'swatches', 'dictionary', 'glide', 'widgets', 'countdown', 'storyboard', 'mixer', 'kanban', 'slides', 'ereader', 'whiteboard', 'quiz'].includes(kind)) {
    c.textContent = '';
    text.split(' ').forEach((w, i) => { if (i) c.append(' '); c.appendChild(span('w', w)); });
    if (kind === 'rebus' && window.wordIcon) c.lastElementChild.before(window.wordIcon('cloud'));
    if (kind === 'sleeve') {   // a picture, and a word selected in the phrase that has risen
      if (window.wordIcon) c.firstElementChild.before(window.wordIcon('music-notes'));
      const p = art.querySelector('.p'), words = p.textContent.split(' ').slice(-3);
      p.replaceChildren(words.slice(0, -1).join(' ') + ' ', span('m', words[words.length - 1]));
    }
  } else if (kind === 'wavy') {
    c.textContent = '';
    let n = 0;
    text.split(' ').forEach((w, i) => {
      if (i) c.append(' ');
      const g = span('w', '');
      [...w].forEach((ch) => { const l = span('l', ch); l.style.translate = `0 ${(Math.sin(n++ * 0.62) * 0.065).toFixed(3)}em`; g.appendChild(l); });
      c.appendChild(g);
    });
  } else if (kind === 'echo') {
    c.textContent = '';
    [3, 2, 1].forEach((k) => c.appendChild(span('e e' + k, text)));
    c.appendChild(span('m', text));
  }
}
/* A card: the button that chooses (a preview and the name) and, beside it, the favourite star. */
const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.6l2.8 6 6.5.75-4.85 4.45 1.32 6.42L12 16.98l-5.77 3.24 1.32-6.42L2.7 9.35l6.5-.75z"/></svg>';
function card(pick, art, label, kind, id) {
  const wrap = document.createElement('div');
  wrap.className = 'card';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'tile' + (kind === 'font' ? ' font-tile' : '');
  btn.dataset[pick] = id;
  const name = document.createElement('span');
  name.className = 'tile-name'; name.textContent = label;
  btn.append(art, name);
  const star = document.createElement('button');
  star.type = 'button'; star.className = 'fav'; star.dataset.fav = kind + ':' + id; star.dataset.name = label;
  star.innerHTML = STAR_SVG;            // fixed markup, no lyrics or saved data in it
  wrap.append(btn, star);
  return wrap;
}
function styleCard(id) {
  const s = STYLES[id];
  const art = document.createElement('span');
  art.className = 'tile-art';
  art.dataset.style = id; art.dataset.font = s.font; art.dataset.layout = s.tile || s.layout;
  art.setAttribute('aria-hidden', 'true');
  ['p', 'c', 'n'].forEach((cls, i) => {
    const t = document.createElement('span');
    t.className = cls; t.textContent = (s.sample || SAMPLE)[i];
    art.appendChild(t);
  });
  decorateTile(art, s.tile || s.layout);
  return card('pickStyle', art, s.name, 'style', id);
}
// Font tiles: the sample line in each font, in the colours of the style now selected.
function fontCard(key) {
  const art = document.createElement('span');
  art.className = 'tile-art';
  art.dataset.style = currentStyle; art.dataset.font = key; art.dataset.layout = 'font';
  art.setAttribute('aria-hidden', 'true');
  const t = document.createElement('span');
  t.className = 'c'; t.textContent = SAMPLE[1];
  art.appendChild(t);
  return card('pickFont', art, FONTS[key].name, 'font', key);
}

/* Favourites: two lists (styles, fonts), oldest first: those of the Spotify account signed in (account.js).
   Names that no longer exist are dropped; an unreadable value starts empty. */
function loadFavs(key, known) {
  const v = store.json(key);
  const list = Array.isArray(v) ? [...new Set(v.filter((id) => typeof id === 'string' && Object.hasOwn(known, id)))] : [];
  if (Array.isArray(v) && list.length !== v.length) store.set(key, JSON.stringify(list));
  return list;
}
const favs = { style: loadFavs(KEY.favStyles, STYLES), font: loadFavs(KEY.favFonts, FONTS) };
/* The Favourites row at the top of the Style or Font section; not shown when empty. */
function renderFavs(kind) {
  const host = kind === 'style' ? $('styleGroups') : $('fontGroups');
  host.querySelector(':scope > .fav-block')?.remove();
  if (!favs[kind].length) { renderJumps(kind); return; }
  const block = document.createElement('div');
  block.className = 'fav-block';
  const h = document.createElement('h3');
  h.className = 'grp'; h.id = 'grp-' + kind + '-fav';
  h.textContent = 'Favourites';
  const grid = document.createElement('div');
  grid.className = kind === 'style' ? 'tiles' : 'tiles fonts';
  for (const id of favs[kind]) grid.appendChild(kind === 'style' ? styleCard(id) : fontCard(id));
  block.append(h, grid);
  host.prepend(block);
  renderJumps(kind);
}
/* The sticky row of group chips at the top of Styles and Fonts: Favourites (when there are any), then each
   group with its count. A chip scrolls its group to the top of the list. */
function renderJumps(kind) {
  const bar = $(kind === 'style' ? 'styleJumps' : 'fontJumps');
  const groups = kind === 'style'
    ? GROUPS.map((g) => [g, Object.values(STYLES).filter((x) => x.group === g).length])
    : FONT_GROUPS.map((g) => [g, Object.values(FONTS).filter((x) => x.group === g).length]);
  const used = window.usedJump?.(kind);   // "Most used" (foundations.js), when there is one
  const items = (favs[kind].length ? [['Favourites', favs[kind].length, 'fav']] : []).concat(used ? [used] : [], groups.map(([g, n]) => [g, n, slug(g)]));
  const row = document.createElement('div'); row.className = 'jumps-row';
  bar.replaceChildren(row);
  row.append(...items.map(([label, n, key]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.jump = 'grp-' + kind + '-' + key;
    // named by its own words ("Bold 20"), so voice control finds what is on the screen; the star is only decoration
    if (label === 'Favourites') { const s = document.createElement('span'); s.setAttribute('aria-hidden', 'true'); s.textContent = '★ '; b.append(s); }
    b.append(label === 'Mono and retro' ? 'Mono' : label, ' ');
    const c = document.createElement('span'); c.className = 'n'; c.textContent = n; b.append(c);
    return b;
  }));
}
const slug = (g) => g.toLowerCase().replace(/[^a-z]+/g, '-');
/* Selected marks and stars, on every copy of a card. */
function markChooser() {
  const mine = myOn();   // a style of your own is on: its card is the selected one (mystyles.js marks it)
  document.querySelectorAll('#styleSheet [data-pick-style]').forEach((b) => b.setAttribute('aria-pressed', String(!mine && b.dataset.pickStyle === currentStyle)));
  window.myMark?.();
  document.querySelectorAll('#styleSheet [data-pick-font]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pickFont === currentFont)));
  document.querySelectorAll('#fontGroups .tile-art').forEach((a) => { a.dataset.style = currentStyle; });
  document.querySelectorAll('#styleSheet [data-pick-scale]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pickScale) === currentScale)));
  document.querySelectorAll('#styleSheet [data-fav]').forEach((b) => {
    const [kind, id] = b.dataset.fav.split(':');
    const on = favs[kind].includes(id);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', (on ? 'Remove ' : 'Add ') + b.dataset.name + (on ? ' from favourites' : ' to favourites'));
  });
  // "Style's font" on the font card that belongs to the style in use
  const own = STYLES[currentStyle].font;
  document.querySelectorAll('#fontGroups [data-pick-font]').forEach((b) => {
    b.querySelector('.own')?.remove();
    if (b.dataset.pickFont === own) {
      const t = document.createElement('span'); t.className = 'own'; t.textContent = 'Style\u2019s font';
      b.append(t);   // a badge over the preview's top left corner; read out with the card's name
    }
  });
  // One line in the header saying what is in use; and, when the font is not the style's own, a way back.
  const sizeName = { 0.85: 'S', 1: 'M', 1.15: 'L', 1.3: 'XL' }[currentScale] || 'M';
  const sum = $('styleSummary');
  sum.replaceChildren();
  const bit = (t) => { const e = document.createElement('b'); e.textContent = t; return e; };
  sum.append(bit(mine ? mine.name || 'Your style' : STYLES[currentStyle].name), ' · ', FONTS[currentFont].name, ' · Size ', sizeName,
    mine ? ' · Your colours' : albumOn() ? (currentColours === 'cover' ? ' · All from cover' : ' · Lyrics from cover') : '');
  $('fontReset').hidden = currentFont === own;
  $('fontResetUsing').textContent = FONTS[currentFont].name;
  $('fontResetName').textContent = FONTS[own].name;
}
/* Star or un-star. Only stars: never chooses the card or changes the lyrics. The card tapped stays where
   it is on screen while the Favourites row above it appears, grows, shrinks or goes. */
function toggleFav(star, fromKeyboard) {
  const [kind, id] = star.dataset.fav.split(':');
  const list = favs[kind];
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1); else list.push(id);
  store.set(kind === 'style' ? KEY.favStyles : KEY.favFonts, JSON.stringify(list));
  window.favToggled?.(kind, id, at < 0);   // account.js: into the Spotify account's own list
  const body = document.querySelector('#styleSheet .sheet-body');
  const before = star.getBoundingClientRect().top;
  renderFavs(kind);
  markChooser();
  if (star.isConnected) body.scrollTop += star.getBoundingClientRect().top - before;
  else if (fromKeyboard) {
    // Un-starred from the Favourites row with a keyboard: carry on from the same card in its group.
    const twin = [...document.querySelectorAll('#styleSheet [data-fav]')].find((b) => b.dataset.fav === star.dataset.fav);
    twin?.focus();
  }
}

function buildChooser() {
  const groups = $('styleGroups');
  for (const group of GROUPS) {
    const ids = Object.keys(STYLES).filter((id) => STYLES[id].group === group);
    if (!ids.length) continue;
    groups.append(groupHeading('style', group, ids.length));
    const grid = document.createElement('div');
    grid.className = 'tiles';
    for (const id of ids) grid.appendChild(styleCard(id));
    groups.append(grid);
  }
  for (const group of FONT_GROUPS) {
    const keys = Object.keys(FONTS).filter((k) => FONTS[k].group === group);
    const grid = document.createElement('div');
    grid.className = 'tiles fonts';
    for (const key of keys) grid.appendChild(fontCard(key));
    $('fontGroups').append(groupHeading('font', group, keys.length), grid);
  }
  renderFavs('style'); renderJumps('style');
  renderFavs('font'); renderJumps('font');
  [['S', 'Small', 0.85], ['M', 'Medium', 1], ['L', 'Large', 1.15], ['XL', 'Extra large', 1.3]].forEach(([label, long, v]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.pickScale = String(v); b.setAttribute('aria-label', label + ', ' + long.toLowerCase());
    const aa = document.createElement('span'); aa.className = 'aa'; aa.style.fontSize = Math.round(20 * v) + 'px';
    aa.setAttribute('aria-hidden', 'true');
    const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label; l.setAttribute('aria-hidden', 'true');
    b.append(aa, l);
    $('sizeChips').appendChild(b);
  });
}
function groupHeading(kind, group, n) {
  const h = document.createElement('h3');
  h.className = 'grp'; h.id = 'grp-' + kind + '-' + slug(group);
  h.append(group);
  const c = document.createElement('span'); c.className = 'n'; c.textContent = String(n);
  c.setAttribute('aria-hidden', 'true');
  h.append(c);
  return h;
}
/* Tabs: Styles, Fonts, Size. Arrow keys move between them (one tab stop); each keeps its own scroll. */
const TABS = ['styles', 'fonts', 'size'];
let chooserTab = 'styles';
const tabScroll = {};
function showChooserTab(name, focus = false) {
  const body = document.querySelector('#styleSheet .sheet-body');
  tabScroll[chooserTab] = body.scrollTop;
  chooserTab = name;
  for (const t of TABS) {
    const tab = $('tab-' + t), on = t === name;
    tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1;
    $('panel-' + t).hidden = !on;
  }
  body.scrollTop = tabScroll[name] || 0;
  if (focus) $('tab-' + name).focus();
}
document.querySelector('#styleSheet .tabs').addEventListener('keydown', (e) => {
  const i = TABS.indexOf(chooserTab);
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  showChooserTab(TABS[(to + TABS.length) % TABS.length], true);
});
/* The lyrics area changed size (rotation, window resize, Style panel opened or closed): fit again,
   once per frame however many times this is called. */
let relayoutFrame = 0;
function relayout() {
  cancelAnimationFrame(relayoutFrame);
  relayoutFrame = requestAnimationFrame(() => { fitHud(); syncShape(); invalidate(); render(); });
}
const chooserOpen = () => !$('styleSheet').hidden;
/* Panels added by other scripts (foundations.js: What's new), each { isOpen(), close() }: opening any panel closes
   the rest, and a tap on the lyrics or Escape closes them, as for the three panels here. */
const morePanels = [];
function closeMorePanels() { for (const p of morePanels) p.close(); }
const morePanelOpen = () => morePanels.some((p) => p.isOpen());
/* Opening the panel narrows (or shortens) the lyrics area at once and fits the lyrics to it in the same
   frame, so the lyrics never sit under the panel. */
function openChooser() {
  if (chooserOpen()) return;
  closeSong(); closeFind(); closeMorePanels();
  document.dispatchEvent(new Event('lyrical:chooser'));   // foundations.js refreshes "Most used" first
  Object.keys(FONTS).forEach(warmFont);   // so every preview and font button shows its own typeface
  hideHud();
  $('styleSheet').hidden = false;
  root.classList.add('show-cursor', 'panel-open');
  syncShape(); invalidate(); render();
  $('btnStyle').setAttribute('aria-expanded', 'true');
  if (chooserTab !== 'size') {
    const sel = chooserTab === 'styles' ? '#styleGroups > .tiles [data-pick-style][aria-pressed="true"]' : '#fontGroups > .tiles [data-pick-font][aria-pressed="true"]';
    const selected = document.querySelector(sel);
    // keep it clear of the sticky group chips
    if (selected) { selected.style.scrollMarginTop = '76px'; selected.scrollIntoView({ block: 'nearest' }); }
  }
  $('btnStyleDone').focus({ preventScroll: true });
}
function closeChooser() {
  if (!chooserOpen()) return;
  const hadFocus = $('styleSheet').contains(document.activeElement);
  $('styleSheet').hidden = true;
  root.classList.remove('show-cursor', 'panel-open');
  $('btnStyle').setAttribute('aria-expanded', 'false');
  syncShape(); invalidate(); render();
  if (hadFocus) document.activeElement.blur();   // the controls it came from are hidden again
}
$('btnStyle').addEventListener('click', (e) => { e.stopPropagation(); openChooser(); });
$('btnStyleDone').addEventListener('click', (e) => { e.stopPropagation(); closeChooser(); });
$('styleSheet').addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.fav) { toggleFav(b, e.detail === 0); return; }   // detail 0: Enter or Space, not a tap
  if (b.dataset.tab) { showChooserTab(b.dataset.tab); return; }
  if (b.dataset.jump) {
    const h = $(b.dataset.jump);
    if (h) h.scrollIntoView({ block: 'start', behavior: noMotion() ? 'auto' : 'smooth' });
    return;
  }
  if (b.id === 'btnFontReset') {
    currentFont = STYLES[currentStyle].font; store.set(KEY.font, currentFont);
    applyStyle(); return;
  }
  if (b.dataset.pickStyle) {
    // A style resets the font to its own; Size stays as chosen.
    currentStyle = b.dataset.pickStyle; currentFont = STYLES[currentStyle].font;
    store.set(KEY.style, currentStyle); store.set(KEY.font, currentFont); store.del(MY.on);
  } else if (b.dataset.pickFont) {
    currentFont = b.dataset.pickFont; store.set(KEY.font, currentFont);
  } else if (b.dataset.pickScale) {
    currentScale = Number(b.dataset.pickScale); store.set(KEY.scale, String(currentScale));
  } else if (b.dataset.pickColours) {
    currentColours = b.dataset.pickColours; store.set(KEY.colours, currentColours); store.del(MY.on);
    invalidate();   // Colour block draws its colours in the layout
  } else return;
  applyStyle();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeChooser(); closeSong(); closeFind(); closeMorePanels(); } });
buildChooser();
applyStyle();

// The dock's Earlier and Later: this song only, remembered for it (see "Lyrics timing" at the playback clock).
function nudge(ms) {
  if (!player.trackId) return;
  setTrackOffset(player.trackId, trackOffset() + ms);
  timingChanged();
  showHud();
}
// Style > Size, "All songs": every song (a speaker's delay).
function nudgeAll(ms) {
  baseOffsetMs = clampOffset(baseOffsetMs + ms);
  saveOffsets();
  timingChanged();
}
function timingChanged() {
  refreshOffset();
  updateOffsetLabel(); invalidate(); render();
  castSendSettings();
}
// Tap the lyrics to show the controls; tap again to hide them.
// While the Style panel is open, a tap on the lyrics closes it instead.
stage.addEventListener('click', (e) => {
  keepAwake(); refreshFsButton();
  if (chooserOpen()) { closeChooser(); return; }
  if (songOpen()) { closeSong(); return; }
  if (findOpen()) { closeFind(); return; }
  if (morePanelOpen()) { closeMorePanels(); return; }
  // A tap on a lyric line other than the current one jumps the song to it. A finger or pen does this straight
  // away (18 Dec); a mouse needs the controls showing first, because the pointer is hidden until then and a
  // blind click meant to show them must not jump the song. A tap on the current line or between lines still
  // shows or hides the controls. Not on the TV view, which has no toast to undo from.
  const hudOn = !$('hud').hidden;
  const direct = !TV && e.pointerType !== 'mouse' && hasControlScopes();
  if ((hudOn || direct) && seekToTapped(e.target)) { if (hudOn) showHud(); return; }
  if ($('hud').hidden) showHud(); else hideHud();
});
// The background beside and under the floating controls: a tap there puts them away, like a tap on the lyrics.
$('ground').addEventListener('click', hideHud);
// position = progress + offset, so a larger offset makes each line appear earlier.
$('btnEarlier').addEventListener('click', (e) => { e.stopPropagation(); nudge(+100); });
$('btnLater').addEventListener('click', (e) => { e.stopPropagation(); nudge(-100); });
$('btnAllEarlier').addEventListener('click', (e) => { e.stopPropagation(); nudgeAll(+100); });
$('btnAllLater').addEventListener('click', (e) => { e.stopPropagation(); nudgeAll(-100); });
$('btnSignOut').addEventListener('click', (e) => {
  e.stopPropagation();
  store.del(KEY.tokens);
  // Signing out signs the TV out too (it has its own sign-in, made from this device).
  store.del(KEY.tvTokens); castSend({ type: 'signOut' });
  findForget();   // the searchable lyrics list someone's favourites: the next account starts from its own
  clearTimeout(pollTimer);
  showSetup('Signed out.');
});

/* ---------- Spotify controls (12 Dec): play, pause, skip, jump to a line, up next, Lyrics favourites ----------
   All of these need Spotify Premium and the newer scopes (CONTROL_SCOPES). Spotify only controls a device
   that is already playing or paused, so with nothing active the calls fail with 404 and say so. */
function hasControlScopes() {
  const granted = (store.json(KEY.tokens)?.scope || '').split(' ');
  return CONTROL_SCOPES.every((s) => granted.includes(s));
}
function hasLibraryScopes() {
  const granted = (store.json(KEY.tokens)?.scope || '').split(' ');
  return LIBRARY_SCOPES.every((s) => granted.includes(s));
}
// A Reconnect button in the toast on screen (a sign-in from before a feature's Spotify permission).
function offerReconnect() {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.textContent = 'Reconnect';
  btn.setAttribute('aria-label', 'Reconnect Spotify');
  btn.addEventListener('click', () => startSignIn().catch((err) => toast('Could not start sign-in: ' + err.message)));
  $('toast').append(' ', btn);
}
async function spotify(method, path, body, retried = false) {
  limitGate(path);
  const token = await accessToken();
  const url = path.startsWith('https://') ? path : 'https://api.spotify.com/v1' + path;
  const headers = { Authorization: 'Bearer ' + token };
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && !retried) { await accessToken(true); return spotify(method, path, body, true); }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* the player answers some calls with plain text */ }
  if (res.status === 429) throw limitHit(path, res, data);
  limitClear(limitKind(path));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error?.message || 'Spotify error ' + res.status),
      { status: res.status, reason: data?.error?.reason || '' });
  }
  return data;
}
function controlError(err) {
  if (err.code === 'signed_out') { showSetup('Your Spotify sign-in expired. Please connect again.'); return; }
  noteError('Spotify control', err);
  const msg = String(err.message || '');
  let text = 'Could not reach Spotify. Check the Wi-Fi and try again.';
  if (err.status === 404) text = 'No active Spotify device. Start playing on a device, then try again.';
  else if (err.status === 403 && err.reason === 'PREMIUM_REQUIRED') text = 'This needs Spotify Premium.';
  else if (err.status === 403 && /scope/i.test(msg)) text = 'Reconnect Spotify to allow this (tap Reconnect).';
  else if (err.status === 403) text = 'Spotify did not allow that: ' + msg;
  else if (err.status === 429) text = limitSay(err);
  else if (err.status) text = 'Spotify error ' + err.status + (msg ? ': ' + msg : '');
  toast(text);
  if (err.status === 404) window.offerDevices?.();   // playback.js: a Choose a device button in the toast
}
let toastTimer = null;
const UNDO_MS = 6000;   // a toast with Undo stays a little longer than the usual 4 s
function toast(text, ms = 4000) {
  const el = $('toast');
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/* Our own play, pause or seek changes the clock at once. Spotify's next answers can still describe the moment
   before the command arrived, so for a few seconds answers that disagree with it are ignored (see poll). */
let cmdGuard = null;
let quickPolls = 0;   // after a command, ask Spotify every 0.5 s a few times so its effect shows quickly
function setLocalPlayback(playing, progress) {
  const now = performance.now();
  player.playing = playing;
  clock.samples = []; clock.pending = null; clockFresh = 2;
  if (playing) { player.progressMs = 0; player.sampledAt = now - progress; }
  else { player.progressMs = progress; player.sampledAt = 0; }
  player.clockGen++;
  cmdGuard = { until: now + 3000, track: player.trackId, playing, start: now - progress, progress };
  invalidate(); render(); updateControls();
}
function guardRejects(data, sample) {
  if (!cmdGuard) return false;
  if (performance.now() > cmdGuard.until || !data.item || data.item.id !== cmdGuard.track) { cmdGuard = null; return false; }
  if (!!data.is_playing !== cmdGuard.playing) return true;
  const expected = cmdGuard.playing ? (sample.sentAt + sample.receivedAt) / 2 - cmdGuard.start : cmdGuard.progress;
  if (Math.abs((data.progress_ms || 0) - expected) > 1500) return true;
  cmdGuard = null;
  return false;
}
function needScopes() {
  if (hasControlScopes()) return false;
  toast('Reconnect Spotify once to turn on the controls.');
  showHud();
  return true;
}
async function togglePlay() {
  if (needScopes()) return;
  const wasPlaying = player.playing;
  if (player.trackId) setLocalPlayback(!wasPlaying, Math.max(0, positionMs() - offsetMs));
  try {
    await spotify('PUT', '/me/player/' + (wasPlaying ? 'pause' : 'play'));
  } catch (err) { cmdGuard = null; controlError(err); }
  quickPolls = 3; schedulePoll(400);
}
async function skip(direction) {
  if (needScopes()) return;
  cmdGuard = null;
  try { await spotify('POST', '/me/player/' + direction); } catch (err) { controlError(err); }
  quickPolls = 4; schedulePoll(300);
}
async function seekTo(progress) {
  if (needScopes()) return;
  progress = Math.round(Math.max(0, Math.min(progress, (player.durationMs || Infinity) - 500)));
  setLocalPlayback(player.playing, progress);
  try { await spotify('PUT', '/me/player/seek?position_ms=' + progress); }
  catch (err) { cmdGuard = null; controlError(err); schedulePoll(0); return; }
  quickPolls = 3; schedulePoll(500);
}
// The song position that puts line i on screen: lines show when progress + offset reaches their time.
const lineProgress = (i) => player.lyrics.lines[i].t - offsetMs + 30;
/* A tap on the lyrics while the controls show: find the line tapped (by its text, as every style draws lines
   its own way) and jump there. The current line, or anything that is not a line, returns false. */
const normLine = (t) => (t || '').replace(/\s+/g, ' ').trim().toLowerCase();
function seekToTapped(target) {
  if (player.lyrics.kind !== 'synced') return false;
  const lines = player.lyrics.lines, view = currentView();
  for (let el = target; el && el !== stage; el = el.parentElement) {
    if (el.getAttribute('aria-hidden') === 'true' && el.parentElement !== stage) continue;
    const text = normLine(el.dataset.full || el.querySelector(':scope > .sr')?.textContent || el.textContent);
    if (!text) continue;
    // The nearest line with that text (a chorus repeats: the copy nearest the current line is the one shown).
    for (let d = 0; d < lines.length; d++) {
      for (const i of d ? [view.idx - d, view.idx + d] : [view.idx]) {
        if (i < 0 || i >= lines.length || normLine(lines[i].text || '♪') !== text) continue;
        if (i === view.idx) return false;
        if (needScopes()) return true;
        const from = Math.max(0, positionMs() - offsetMs), to = lineProgress(i);
        seekTo(to);
        offerUndo(from, to);
        return true;
      }
    }
  }
  return false;
}
/* After a jump by tapping a line, the toast offers Undo, which goes back to where the song was (a tap meant to
   show the controls can land on a line). Only for the same song. If the seek fails, its error toast replaces this. */
const mmss = (ms) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
function offerUndo(from, to) {
  const track = player.trackId;
  toast('Jumped to ' + mmss(Math.max(0, to)) + '.', UNDO_MS);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.textContent = 'Undo';
  btn.setAttribute('aria-label', 'Undo jump, back to ' + mmss(from));
  btn.addEventListener('click', () => {
    clearTimeout(toastTimer); $('toast').hidden = true;
    if (player.trackId === track) seekTo(from);
  });
  $('toast').append(' ', btn);
}

/* Lyrics favourites: a private playlist of Jio's, found by name (created on first save). Looked up once per
   visit rather than remembered, so a playlist deleted in Spotify is not written to again. */
const FAV_NAME = 'Lyrics favourites';
const fav = { id: null, ids: null, loading: null };
const apiNext = (page) => page?.next || null;
async function favPlaylist(create) {
  if (fav.id) return fav.id;
  const me = await spotify('GET', '/me');
  for (let url = '/me/playlists?limit=50', n = 0; url && n < 20; n++) {
    const page = await spotify('GET', url);
    const hit = (page?.items || []).find((p) => p && p.name === FAV_NAME && p.owner?.id === me.id);
    if (hit) { fav.id = hit.id; return fav.id; }
    url = apiNext(page);
  }
  if (!create) return null;
  const made = await spotify('POST', '/me/playlists', {
    name: FAV_NAME, public: false, description: 'Songs saved from Lyrical, the lyrics screen.',
  });
  fav.id = made.id; fav.ids = fav.ids || new Set();   // a new playlist is empty
  return fav.id;
}
function favIds() {
  if (fav.ids) return Promise.resolve(fav.ids);
  if (!fav.loading) {
    fav.loading = (async () => {
      const id = await favPlaylist(false);
      const ids = new Set();
      if (id) {
        for (let url = `/playlists/${id}/items?limit=50`, n = 0; url && n < 40; n++) {
          const page = await spotify('GET', url);
          for (const x of page?.items || []) { const t = x?.item || x?.track; if (t?.id) ids.add(t.id); }
          url = apiNext(page);
        }
      }
      fav.ids = ids;
      return ids;
    })().finally(() => { fav.loading = null; });
  }
  return fav.loading;
}
const canSave = (item) => !!item && !item.is_local && /^spotify:track:/.test(item.uri || '');
/* Where Saved goes (19 Dec, backlog P8; Settings > Saving): 'playlist' (Lyrics favourites, the default), 'liked'
   (Spotify's Liked Songs) or 'both'. Liked Songs needs the library permissions (hasLibraryScopes). */
const SAVE_TO_KEY = 'lyricsScreen.saveTo';
const saveTarget = () => (['liked', 'both'].includes(store.get(SAVE_TO_KEY)) ? store.get(SAVE_TO_KEY) : 'playlist');
const LIKED = 'Liked Songs';
const placeName = (list, liked) => (list && liked ? FAV_NAME + ' and ' + LIKED : liked ? LIKED : FAV_NAME);
const liked = new Map();   // song id: in Liked Songs (asked once per visit)
const likedLoading = new Set();
async function likedHas(item) {
  if (liked.has(item.id)) return liked.get(item.id);
  const r = await spotify('GET', '/me/library/contains?uris=' + encodeURIComponent(item.uri));
  liked.set(item.id, !!(Array.isArray(r) && r[0]));
  return liked.get(item.id);
}
const likeIt = (item, on) => spotify(on ? 'PUT' : 'DELETE', '/me/library?uris=' + encodeURIComponent(item.uri)).then(() => liked.set(item.id, on));
async function saveCurrent() {
  if (needScopes()) return;
  const item = player.item;
  if (!canSave(item)) { toast(item ? 'Only Spotify songs can be saved, not local files or podcasts.' : 'Nothing playing to save.'); return; }
  const to = saveTarget();
  if (to !== 'playlist' && !hasLibraryScopes()) { toast('Reconnect Spotify once to save to ' + LIKED + '.', UNDO_MS); offerReconnect(); return; }
  const btn = $('btnSave');
  btn.disabled = true;
  try {
    const ids = to === 'liked' ? null : await favIds();
    const inList = !!ids?.has(item.id);
    const isLiked = to === 'playlist' ? false : await likedHas(item);
    // a second tap takes it out (19 Dec, backlog P3), of every place it is in
    if (inList || isLiked) await unsaveCurrent(item, ids, { list: inList, liked: isLiked });
    else {
      if (to !== 'liked') {
        const id = await favPlaylist(true);
        await spotify('POST', `/playlists/${id}/items`, { uris: [item.uri] });
        ids.add(item.id);
      }
      if (to !== 'playlist') await likeIt(item, true);
      toast('Saved to ' + placeName(to !== 'liked', to !== 'playlist') + '.');
    }
  } catch (err) { controlError(err); }
  btn.disabled = false;
  updateControls();
}

/* Out of Lyrics favourites and/or Liked Songs: every copy of the song in that playlist goes (Spotify removes by song,
   not by place), and Search favourites forgets it. Undo in the toast puts it back where it was (at the end of the
   playlist, as a new save would). */
async function unsaveCurrent(item, ids, where = { list: true, liked: false }) {
  if (where.list) {
    const id = await favPlaylist(false);
    if (id) await spotify('DELETE', `/playlists/${id}/items`, { items: [{ uri: item.uri }] });
    ids.delete(item.id);
    findDrop(item.id);
  }
  if (where.liked) await likeIt(item, false);
  const name = placeName(where.list, where.liked);
  toast('Removed from ' + name + '.', UNDO_MS);
  const undo = document.createElement('button');
  undo.type = 'button'; undo.textContent = 'Undo';
  undo.setAttribute('aria-label', 'Undo, put it back in ' + name);
  undo.addEventListener('click', async () => {
    clearTimeout(toastTimer); $('toast').hidden = true;
    try {
      if (where.list) {
        const pid = await favPlaylist(true);
        await spotify('POST', `/playlists/${pid}/items`, { uris: [item.uri] });
        ids.add(item.id);
        find.listedAt = 0;   // Search favourites reads the list again next time it opens
      }
      if (where.liked) await likeIt(item, true);
      toast('Back in ' + name + '.');
    } catch (err) { controlError(err); }
    updateControls();
  });
  $('toast').append(' ', undo);
}
// Search favourites: forget one song (it left Lyrics favourites).
function findDrop(id) {
  const saved = findStored();
  if (saved.songs[id] || saved.order.includes(id)) {
    delete saved.songs[id];
    saved.order = saved.order.filter((x) => x !== id);
    findSave(saved);
  }
  find.songs.delete(id);
  find.order = find.order.filter((x) => x !== id);
  if (findOpen()) findShow();
}

/* The controls' state: play or pause, saved or not, or Reconnect when the sign-in predates the controls. */
function updateControls() {
  const ok = hasControlScopes();
  $('hudPlay').hidden = !ok;
  $('btnReconnect').hidden = ok;
  const playing = player.playing && !!player.trackId;
  $('btnPlay').classList.toggle('is-playing', playing);
  $('btnPlay').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('btnPlay').title = playing ? 'Pause' : 'Play';
  const item = player.item, to = saveTarget();
  const inList = to !== 'liked' && !!(fav.ids && item && fav.ids.has(item.id));
  const isLiked = to !== 'playlist' && !!(item && liked.get(item.id));
  const saved = inList || isLiked;
  const where = saved ? placeName(inList, isLiked) : placeName(to !== 'liked', to !== 'playlist');
  const btn = $('btnSave');
  $('saveLabel').textContent = saved ? 'Saved' : 'Save';
  btn.setAttribute('aria-label', saved ? `Saved to ${where}. Tap to remove it` : 'Save to ' + where);
  btn.title = saved ? 'Remove from ' + where : 'Save to ' + where;
  btn.setAttribute('aria-pressed', String(saved));
  btn.classList.toggle('is-saved', saved);
  if (ok && to !== 'liked' && !fav.ids && !fav.loading && canSave(item)) favIds().then(updateControls, () => {});
  if (ok && to !== 'playlist' && hasLibraryScopes() && canSave(item) && !liked.has(item.id) && !likedLoading.has(item.id)) {
    likedLoading.add(item.id);
    likedHas(item).then(updateControls, () => {}).finally(() => likedLoading.delete(item.id));
  }
}
$('hud').addEventListener('click', (e) => e.stopPropagation());
$('btnPlay').addEventListener('click', () => { showHud(); togglePlay(); });
$('btnPrev').addEventListener('click', () => { showHud(); skip('previous'); });
$('btnNext').addEventListener('click', () => { showHud(); skip('next'); });
$('btnSave').addEventListener('click', () => { showHud(); saveCurrent(); });
$('btnReconnect').addEventListener('click', () => {
  startSignIn().catch((err) => toast('Could not start sign-in: ' + err.message));
});

/* Album art when there are no lyrics (or an instrumental). Since 19 Dec (backlog F6) it follows Spotify's display
   rules: the cover whole (not cropped, blurred or covered), small rounded corners, on a colour taken from the cover,
   with Spotify's icon. */
function spotifyLink(item) {
  const url = item?.external_urls?.spotify;
  if (typeof url === 'string' && url.startsWith('https://open.spotify.com/')) return url;
  return item?.id && /^[A-Za-z0-9]{22}$/.test(item.id) ? 'https://open.spotify.com/track/' + item.id : '';
}
const artFailed = new Set();
function coverOf(item, small) {
  const imgs = item?.album?.images || item?.images || item?.show?.images || [];
  if (!imgs.length) return '';
  return (small ? imgs[imgs.length - 1] : imgs[0]).url || '';
}
function showArt(kind) {
  const url = coverOf(player.item);
  if (!url || artFailed.has(url)) { hideArt(); return false; }
  const art = $('art');
  const failed = !!player.lyrics.failed;
  const key = url + '|' + kind + '|' + failed + '|' + player.trackId;
  // The colour behind the cover: the cover's own background colour once it has been read, else near-black.
  const full = album.state === 'ready' && album.want === coverOf(player.item, true) ? album.palette?.full : null;
  const bg = full?.bg || '#0D0B0A', fg = full?.fg || '#FBFBFA';
  if (art.dataset.bg !== bg + fg) {
    art.dataset.bg = bg + fg;
    screenEl.style.setProperty('--art-bg', bg); screenEl.style.setProperty('--art-fg', fg);   // on #screen: the time uses them too
    $('ground').style.setProperty('--art-bg', bg);   // the same colour round the floating controls
    if (!art.hidden) glassTone();
    // Spotify's icon only in white or black: whichever reads better on that colour.
    const b = rgbOf(bg);
    art.style.setProperty('--art-sp', contrast([255, 255, 255], b) >= contrast([0, 0, 0], b) ? '#FFFFFF' : '#000000');
  }
  if (art.dataset.key !== key) {
    art.dataset.key = key;
    $('artCover').src = url;
    const artists = (player.item?.artists || []).map((a) => a.name).join(', ');
    $('artNote').textContent = kind === 'instrumental' ? 'Instrumental' : failed ? "Lyrics couldn't load" : 'No lyrics found';
    $('artTitle').textContent = player.item?.name || '';
    $('artArtist').textContent = artists;
  }
  if (art.hidden) { art.hidden = false; root.classList.add('has-art'); glassTone(); }
  return true;
}
function hideArt() {
  const art = $('art');
  if (art.hidden) return;
  art.hidden = true; root.classList.remove('has-art');
  glassTone();
}
$('artCover').addEventListener('error', () => {
  const url = $('artCover').getAttribute('src');
  if (!url) return;
  artFailed.add(url); hideArt(); $('art').dataset.key = '';
  invalidate(); render();
});

/* Up next: a panel like Style's (beside the lyrics, which keep playing), with Spotify's queue and every line of
   the song; tapping a line jumps there. */
const songOpen = () => !$('songSheet').hidden;
const song = { key: '', idx: -2, queueAt: 0, queueTrack: null, scrolledAt: -1e9 };
function openSong() {
  if (songOpen()) return;
  closeChooser(); closeFind(); closeMorePanels();
  hideHud();
  $('songSheet').hidden = false;
  root.classList.add('show-cursor', 'panel-open');
  $('btnSong').setAttribute('aria-expanded', 'true');
  song.key = ''; song.idx = -2;
  syncShape(); invalidate(); render();
  loadQueue();
  $('btnSongDone').focus({ preventScroll: true });
}
function closeSong() {
  if (!songOpen()) return;
  const hadFocus = $('songSheet').contains(document.activeElement);
  $('songSheet').hidden = true;
  root.classList.remove('show-cursor', 'panel-open');
  $('btnSong').setAttribute('aria-expanded', 'false');
  syncShape(); invalidate(); render();
  if (hadFocus) document.activeElement.blur();
}
function itemRow(item, tag = 'li') {
  const row = document.createElement(tag);
  row.className = 'q-row';
  const src = coverOf(item, true);
  const img = document.createElement(src ? 'img' : 'span');
  img.className = 'q-art';
  if (src) { img.src = src; img.alt = ''; img.loading = 'lazy'; }
  const text = document.createElement('span');
  text.className = 'q-text';
  const name = document.createElement('strong');
  name.textContent = item?.name || 'Unknown';
  const by = document.createElement('span');
  by.textContent = (item?.artists || []).map((a) => a.name).join(', ') || item?.show?.name || '';
  text.append(name, by);
  row.append(img, text);
  return row;
}
async function loadQueue() {
  song.queueAt = performance.now(); song.queueTrack = player.trackId;
  const list = $('queueList'), note = $('queueNote');
  try {
    const data = await spotify('GET', '/me/player/queue');
    const items = (data?.queue || []).filter(Boolean).slice(0, 10);
    list.replaceChildren(...items.map((it) => itemRow(it)));
    note.textContent = items.length ? '' : 'Nothing queued.';
  } catch (err) {
    list.replaceChildren();
    note.textContent = err.status === 404 || !player.trackId ? 'Nothing playing.' : err.status === 429 ? limitSay(err) : 'Could not load the queue.';
    if (err.code === 'signed_out') controlError(err);
  }
}
function refreshSongPanel() {
  const L = player.lyrics;
  // A new song: the queue has moved on as well.
  if (song.queueTrack !== player.trackId && performance.now() - song.queueAt > 1500) loadQueue();
  const key = [player.trackId, L.kind, L.lines?.length || 0, offsetMs].join('|');
  const box = $('songLines'), note = $('songLinesNote');
  if (key !== song.key) {
    song.key = key; song.idx = -2;
    const lines = L.kind === 'synced' || L.kind === 'plain' ? L.lines : [];
    box.replaceChildren(...lines.map((ln, i) => {
      const b = document.createElement(L.kind === 'synced' ? 'button' : 'p');
      b.className = 'jump';
      b.textContent = ln.text || '♪';
      if (L.kind === 'synced') { b.type = 'button'; b.dataset.line = String(i); }
      return b;
    }));
    $('songLinesTip').textContent = L.kind === 'synced' ? 'Tap a line to jump to it.' : '';
    note.textContent = L.kind === 'synced' ? '' :
      L.kind === 'plain' ? 'These lyrics are not timed, so they cannot jump to a line.' :
      L.kind === 'loading' ? 'Finding the lyrics…' : L.kind === 'instrumental' ? 'Instrumental.' : 'No lyrics for this song.';
  }
  if (L.kind !== 'synced') return;
  const idx = currentView().idx;
  if (idx === song.idx) return;
  box.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const cur = box.children[idx];
  if (cur) {
    cur.setAttribute('aria-current', 'true');
    // Keep the current line in view, unless the list was scrolled by hand in the last few seconds.
    const first = song.idx === -2;
    if (first || performance.now() - song.scrolledAt > 5000) {
      // Scroll the list itself (not the panel), with the current line in the middle.
      box.scrollTo({ top: cur.offsetTop - box.clientHeight / 2 + cur.offsetHeight / 2, behavior: first || noMotion() ? 'instant' : 'smooth' });
    }
  }
  song.idx = idx;
}
$('btnSong').addEventListener('click', (e) => { e.stopPropagation(); openSong(); });
$('btnSongDone').addEventListener('click', (e) => { e.stopPropagation(); closeSong(); });
$('songSheet').addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button[data-line]');
  if (b && player.lyrics.kind === 'synced') seekTo(lineProgress(Number(b.dataset.line)));
});
['wheel', 'touchmove'].forEach((t) => $('songSheet').addEventListener(t, () => { song.scrolledAt = performance.now(); }, { passive: true }));
$('btnRefreshQueue').addEventListener('click', (e) => { e.stopPropagation(); loadQueue(); });

/* ---------- Search favourites (18 Dec) ----------
   "Which song had that line?" Jio types words he remembers; every song in Lyrics favourites (the playlist Save adds
   to) whose lyrics hold them is listed, with the matching lines. A panel like Up next (beside the lyrics, which keep
   playing), opened from Search in the dock or with the / key.
   - Nothing is fetched until the panel first opens. Then the song list is read from Spotify (again after 10 minutes),
     and each song's lyrics come from the lyrics cache if it was played lately, otherwise from LRCLIB, two at a time.
   - The lyrics are kept in their own store (KEY.findIndex: text only, newest saved first), so indexing a long list
     never pushes recent songs out of the 60-song lyrics cache, and the next search needs no network at all. A song
     taken out of the playlist is dropped; one LRCLIB had nothing for is asked about again after a week; one that
     failed (no network) on the next visit. Sign out and Change Client ID clear it.
   - Matching ignores case, accents, apostrophes and punctuation, and runs across line breaks, so a remembered phrase
     can span two lines. Songs with a whole-word match come first. With no exact match and two or more words typed,
     lines holding every word are listed instead.
   - A line plays its song from just before that line, inside the favourites playlist (so Spotify carries on through
     the favourites); the song already playing only jumps. Untimed lyrics play from the start.
   - Text only, never HTML: song names and lyrics are put in with textContent and text nodes. */
const FIND_LEAD_MS = 1500;               // start a found line this long before it, to hear it arrive
const FIND_RETRY_MS = 7 * 86400000;      // ask LRCLIB again about a song it had no lyrics for
const FIND_LIST_MS = 10 * 60000;         // read the playlist again when the panel opens after this long
const FIND_SHOW_SONGS = 40, FIND_SHOW_LINES = 3;
const find = {
  songs: new Map(),   // id -> { id, name, artists, cover, uri, kind ('s' timed, 'p' untimed, 'i' instrumental, 'n' none), lines, norm, starts }
  order: [],          // ids, newest saved first
  state: 'new',       // new, listing, reading, ready, empty, offline, noScopes
  loaded: false, listedAt: 0, run: 0,
  todo: 0, done: 0, failed: 0, tooBig: false,
  typing: 0, rerun: 0, shown: '',
};
// Search form of a text: lower case, no accents, no apostrophes, any other run of punctuation or spaces one space.
// withMap also gives, for each character of the result, its index in the original (to highlight matches there).
const FIND_DROP = /['\u2018\u2019\u00B4\u02BC`]/;
function findNorm(text, withMap = false) {
  let out = '', space = true;
  const map = withMap ? [] : null;
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i), w = cp > 0xffff ? 2 : 1;
    let n;
    if (cp < 128) {
      n = (cp >= 48 && cp <= 57) || (cp >= 97 && cp <= 122) ? text[i]
        : cp >= 65 && cp <= 90 ? String.fromCharCode(cp + 32) : cp === 39 || cp === 96 ? '' : ' ';
    } else {
      const ch = String.fromCodePoint(cp);
      n = FIND_DROP.test(ch) ? '' : ch.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, ' ');
    }
    for (const c of n) {
      if (c === ' ') { if (space) continue; space = true; } else space = false;
      out += c;
      if (map) map.push(i);
    }
    i += w;
  }
  if (space && out) { out = out.slice(0, -1); if (map) map.pop(); }
  return withMap ? { text: out, map } : out;
}
// Stored form of one song: name, artists, small cover, URI, kind and the lines (timed ones as "ms<TAB>text").
function findPack(t, record) {
  const L = toLyrics(record);
  const k = { synced: 's', plain: 'p', instrumental: 'i' }[L.kind] || 'n';
  const rows = (L.lines || []).filter((ln) => ln.text && ln.text.trim())
    .map((ln) => (k === 's' ? Math.round(ln.t) + '\t' : '') + ln.text.replace(/[\t\r\n]+/g, ' '));
  return { n: t.name || '', a: (t.artists || []).map((x) => x.name).join(', '), c: coverOf(t, true), u: t.uri, k, L: rows.join('\n'), at: Date.now() };
}
// In memory: each line with its search form, and the song's search text (lines joined by a space) with where each
// line starts in it.
function findEntry(id, p) {
  const lines = (p.L ? p.L.split('\n') : []).map((row) => {
    let t = null, text = row;
    if (p.k === 's') { const tab = row.indexOf('\t'); t = Number(row.slice(0, tab)) || 0; text = row.slice(tab + 1); }
    return { t, text, n: findNorm(text) };
  });
  let norm = '';
  const starts = [];
  for (const ln of lines) {
    starts.push(norm.length + (norm && ln.n ? 1 : 0));
    if (ln.n) norm += (norm ? ' ' : '') + ln.n;
  }
  return { id, name: p.n, artists: p.a, cover: p.c, uri: p.u, kind: p.k, lines, norm, starts };
}
function findStored() {
  const s = store.json(KEY.findIndex);
  return s && s.v === 1 && s.songs && Array.isArray(s.order) ? s : { v: 1, order: [], songs: {} };
}
function findSave(saved) {
  try { localStorage.setItem(KEY.findIndex, JSON.stringify(saved)); find.tooBig = false; }
  catch { find.tooBig = true; }   // storage full: searching still works, but this visit's lyrics are read again next time
}
function findForget() {
  store.del(KEY.findIndex);
  find.run++;
  Object.assign(find, { songs: new Map(), order: [], state: 'new', loaded: false, listedAt: 0, todo: 0, done: 0, failed: 0, shown: '' });
}
// Every Spotify song in Lyrics favourites, newest saved first. Also tells Save which songs are in already.
async function findList() {
  const id = await favPlaylist(false);
  const tracks = [];
  if (id) {
    for (let url = `/playlists/${id}/items?limit=50`, n = 0; url && n < 40; n++) {
      const page = await spotify('GET', url);
      for (const x of page?.items || []) { const t = x?.item || x?.track; if (t?.id && canSave(t)) tracks.push(t); }
      url = apiNext(page);
    }
  }
  fav.ids = new Set(tracks.map((t) => t.id));
  const seen = new Set();
  return tracks.reverse().filter((t) => !seen.has(t.id) && seen.add(t.id));
}
async function findIndex() {
  const run = ++find.run;
  find.state = 'listing'; findShow();
  let tracks;
  try { tracks = await findList(); }
  catch (err) {
    if (run !== find.run) return;
    if (err.code === 'signed_out') { controlError(err); return; }
    find.state = 'offline'; findShow(); return;
  }
  if (run !== find.run) return;
  find.listedAt = Date.now();
  updateControls();
  const old = findStored().songs, saved = { v: 1, order: tracks.map((t) => t.id), songs: {} }, todo = [];
  for (const t of tracks) {
    const p = old[t.id];
    if (p && !(p.k === 'n' && Date.now() - p.at > FIND_RETRY_MS)) { saved.songs[t.id] = p; continue; }
    const cached = cacheGet(t.id, false);   // false: a background read, not a play (once the cache keeps play order)
    if (cached) { saved.songs[t.id] = findPack(t, cached.record); continue; }
    todo.push(t);
  }
  // The list as Spotify has it now: songs taken out are gone, songs still to read show up as they arrive.
  find.order = saved.order;
  find.songs = new Map(Object.entries(saved.songs).map(([id, p]) => [id, findEntry(id, p)]));
  find.todo = todo.length; find.done = 0; find.failed = 0;
  find.state = !tracks.length ? 'empty' : todo.length ? 'reading' : 'ready';
  findSave(saved); findShow();
  let next = 0;
  const worker = async () => {
    while (run === find.run && next < todo.length) {
      const t = todo[next++];
      try {
        const p = findPack(t, await lookupLyrics(t));
        if (run !== find.run) return;
        saved.songs[t.id] = p; find.songs.set(t.id, findEntry(t.id, p));
      } catch { find.failed++; }   // no network or LRCLIB trouble: asked again next visit
      find.done++;
      if (find.done % 10 === 0) findSave(saved);
      findProgress();
    }
  };
  await Promise.all([worker(), worker()]);
  if (run !== find.run) return;
  if (find.state === 'reading') find.state = 'ready';
  findSave(saved); findShow();
}

const findOpen = () => !$('findSheet').hidden;
function openFind() {
  if (findOpen()) return;
  closeChooser(); closeSong(); closeMorePanels();
  hideHud();
  $('findSheet').hidden = false;
  root.classList.add('show-cursor', 'panel-open');
  $('btnFind').setAttribute('aria-expanded', 'true');
  syncShape(); invalidate(); render();
  if (!find.loaded) {
    find.loaded = true;
    const s = findStored();
    find.order = s.order.filter((id) => s.songs[id]);
    find.songs = new Map(find.order.map((id) => [id, findEntry(id, s.songs[id])]));
  }
  if (!hasControlScopes()) find.state = 'noScopes';
  else if (find.state !== 'listing' && find.state !== 'reading' && Date.now() - find.listedAt > FIND_LIST_MS) findIndex();
  findShow();
  $('findInput').focus({ preventScroll: true });
}
function closeFind() {
  if (!findOpen()) return;
  const hadFocus = $('findSheet').contains(document.activeElement);
  $('findSheet').hidden = true;
  root.classList.remove('show-cursor', 'panel-open');
  $('btnFind').setAttribute('aria-expanded', 'false');
  syncShape(); invalidate(); render();
  if (hadFocus) document.activeElement.blur();
}
// What the list holds and where reading it has got to (not a live region: it changes with every song read).
function findProgress() {
  const n = find.songs.size, none = [...find.songs.values()].filter((s) => !s.lines.length).length;
  const left = find.todo - find.done;
  let text = '';
  if (find.state === 'noScopes') text = 'Reconnect Spotify once to search your favourites.';
  else if (find.state === 'listing' && !n) text = 'Reading Lyrics favourites from Spotify…';
  else if (find.state === 'empty') text = 'No favourites yet. Save a song with the heart in the controls, then search its lyrics here.';
  else if (find.state === 'offline' && !n) text = 'Could not reach Spotify. Check the Wi-Fi and try again.';
  else {
    text = (find.state === 'offline' ? 'Offline: searching the ' : 'Searching ') + n + (n === 1 ? ' favourite' : ' favourites') +
      (none ? ` (${none} without lyrics)` : '') + '.';
    if (find.state === 'reading' && left > 0) text += ` Reading lyrics for ${left} more…`;
    else if (find.failed) text += ` ${find.failed} could not be read; Lyrical tries again next time.`;
    if (find.tooBig) text += ' Too many to keep on this device, so they are read again each visit.';
  }
  $('findProgress').textContent = text;
  $('btnFindReconnect').hidden = find.state !== 'noScopes';
  $('btnFindRetry').hidden = !(find.state === 'offline');
  // New songs arrived while something is typed: search again, at most twice a second.
  if (find.state === 'reading' && !find.rerun && findNorm($('findInput').value).length >= 2) {
    find.rerun = setTimeout(() => { find.rerun = 0; findSearch(); }, 500);
  }
}
function findShow() { findProgress(); findSearch(); }
// Which line of a song a position in its search text falls in.
function findLineAt(s, pos) {
  let lo = 0, hi = s.starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (s.starts[mid] <= pos) lo = mid; else hi = mid - 1; }
  return lo;
}
// The phrase anywhere in a song, across line breaks. One row per different line (a chorus is listed once).
function findPhrase(q) {
  const hits = [];
  find.order.forEach((id, rank) => {
    const s = find.songs.get(id);
    if (!s || !s.norm) return;
    const rows = [], seen = new Set();
    let whole = false;
    for (let at = s.norm.indexOf(q); at !== -1; at = s.norm.indexOf(q, at + 1)) {
      const end = at + q.length, a = findLineAt(s, at), b = findLineAt(s, end - 1);
      if ((at === 0 || s.norm[at - 1] === ' ') && (end === s.norm.length || s.norm[end] === ' ')) whole = true;
      const key = s.lines.slice(a, b + 1).map((ln) => ln.n).join('/');
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ a, b, ranges: [[at, end]] });
    }
    if (rows.length) hits.push({ s, rows, whole, rank });
  });
  return hits.sort((x, y) => (y.whole - x.whole) || (x.rank - y.rank));
}
// No exact match: lines that hold every word typed, in any order.
function findWords(words) {
  const hits = [];
  find.order.forEach((id, rank) => {
    const s = find.songs.get(id);
    if (!s) return;
    const rows = [], seen = new Set();
    s.lines.forEach((ln, i) => {
      if (!ln.n || seen.has(ln.n) || !words.every((w) => ln.n.includes(w))) return;
      seen.add(ln.n);
      rows.push({ a: i, b: i, ranges: words.map((w) => { const at = s.starts[i] + ln.n.indexOf(w); return [at, at + w.length]; }) });
    });
    if (rows.length) hits.push({ s, rows, whole: false, rank });
  });
  return hits;
}
// One line with the matched parts marked (ranges are in the song's search text).
function findMarked(s, i, ranges) {
  const ln = s.lines[i], frag = document.createDocumentFragment();
  const { map } = findNorm(ln.text, true), lo = s.starts[i], hi = lo + ln.n.length, cuts = [];
  for (const [x, y] of ranges) {
    const a = Math.max(x, lo) - lo, b = Math.min(y, hi) - lo;
    if (b <= a) continue;
    const last = map[b - 1];
    cuts.push([map[a], last + (ln.text.codePointAt(last) > 0xffff ? 2 : 1)]);
  }
  cuts.sort((p, q) => p[0] - q[0]);
  let pos = 0;
  for (const [from, to] of cuts) {
    if (from < pos) continue;
    if (from > pos) frag.append(ln.text.slice(pos, from));
    const m = document.createElement('mark');
    m.textContent = ln.text.slice(from, to);
    frag.append(m);
    pos = to;
  }
  frag.append(ln.text.slice(pos));
  return frag;
}
function findRow(hit) {
  const s = hit.s, li = document.createElement('li');
  li.className = 'find-song';
  const row = itemRow({ name: s.name, artists: [{ name: s.artists }], album: { images: s.cover ? [{ url: s.cover }] : [] } }, 'div');
  // Add to queue (19 Dec, backlog P4; explore.js does the asking).
  const head = document.createElement('div');
  head.className = 'find-head';
  const queue = document.createElement('button');
  queue.type = 'button'; queue.className = 'find-queue'; queue.textContent = 'Add to queue';
  queue.dataset.queue = s.uri; queue.dataset.name = s.name;
  queue.setAttribute('aria-label', 'Add to queue: ' + s.name);
  head.append(row, queue);
  const box = document.createElement('div');
  box.className = 'find-lines';
  for (const row of hit.rows.slice(0, FIND_SHOW_LINES)) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'jump find-line';
    b.dataset.find = s.id; b.dataset.line = String(row.a);
    for (let i = row.a; i <= Math.min(row.b, row.a + 2); i++) {
      if (!s.lines[i].n) continue;
      if (b.childNodes.length) b.append(' / ');
      b.append(findMarked(s, i, row.ranges));
    }
    box.append(b);
  }
  li.append(head, box);
  const more = hit.rows.length - FIND_SHOW_LINES;
  if (more > 0) {
    const p = document.createElement('p');
    p.className = 'q-note';
    p.textContent = `and ${more} more line${more > 1 ? 's' : ''}`;
    li.append(p);
  }
  return li;
}
function findSearch() {
  clearTimeout(find.typing);
  const q = findNorm($('findInput').value), list = $('findResults'), count = $('findCount');
  let hits = [], loose = false, text = '';
  if (q.length >= 2) {
    hits = findPhrase(q);
    if (!hits.length && q.includes(' ')) { hits = findWords(q.split(' ')); loose = hits.length > 0; }
    const n = hits.length, songs = n + (n === 1 ? ' song' : ' songs');
    const reading = find.state === 'reading' || find.state === 'listing';
    if (!n) text = reading ? 'Nothing yet. Still reading lyrics…' : find.songs.size ? 'No favourite has that line.' : '';
    else text = (loose ? `No exact match. ${songs} with all those words` : songs) +
      (n > FIND_SHOW_SONGS ? `, the first ${FIND_SHOW_SONGS} shown.` : '.');
  } else if (q) text = 'Type at least two letters.';
  // Redraw only when the results change, so a result keeps focus while lyrics are still being read.
  const key = q + '|' + hits.slice(0, FIND_SHOW_SONGS).map((h) => h.s.id + ':' + h.rows.length + ':' + h.rows.slice(0, FIND_SHOW_LINES).map((r) => r.a).join(',')).join(';');
  if (key !== find.shown) { find.shown = key; list.replaceChildren(...hits.slice(0, FIND_SHOW_SONGS).map(findRow)); }
  if (count.textContent !== text) count.textContent = text;
}
// Play a found line: from just before it, inside the favourites (or a jump, when it is the song playing now).
async function findPlay(id, i) {
  if (needScopes()) return;
  const s = find.songs.get(id);
  if (!s) return;
  const t = s.kind === 's' ? s.lines[i]?.t || 0 : 0;
  const off = clampOffset(baseOffsetMs + trackOffset(id));   // that song's own lyrics timing, as it will show
  const pos = t ? Math.max(0, Math.round(t - off - FIND_LEAD_MS)) : 0;
  if (player.trackId === id && player.playing) { seekTo(pos); return; }
  cmdGuard = null;
  const body = fav.id ? { context_uri: 'spotify:playlist:' + fav.id, offset: { uri: s.uri }, position_ms: pos } : { uris: [s.uri], position_ms: pos };
  try {
    await spotify('PUT', '/me/player/play', body);
    toast('Playing ' + s.name + (t ? ' from that line.' : '.'));
  } catch (err) { controlError(err); }
  quickPolls = 4; schedulePoll(300);
}
$('btnFind').addEventListener('click', (e) => { e.stopPropagation(); openFind(); });
$('btnFindDone').addEventListener('click', (e) => { e.stopPropagation(); closeFind(); });
$('findSheet').addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.find) findPlay(b.dataset.find, Number(b.dataset.line));
  else if (b.dataset.queue) window.queueTrack?.(b.dataset.queue, b.dataset.name);
  else if (b.id === 'btnFindRetry') findIndex();
  else if (b.id === 'btnFindReconnect') startSignIn().catch((err) => toast('Could not start sign-in: ' + err.message));
});
$('findInput').addEventListener('input', () => { clearTimeout(find.typing); find.typing = setTimeout(findSearch, 150); });
$('findInput').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault(); findSearch();
  if (matchMedia('(pointer: coarse)').matches) e.target.blur();   // put the on-screen keyboard away to show the results
});
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || TV || !started || !$('setup').hidden) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  e.preventDefault(); openFind();
});

/* ---------- Casting to a TV (16 Dec) ----------
   Jio asked for casting from his Android phone. Chrome on Android cannot cast an ordinary web page, so Lyrical has its
   own Google Cast app (a Custom Receiver, App ID in CAST_APP_ID) whose page is this one, opened on the TV as
   /lyrical/?tv (the registered URL /lyrical/tv/ forwards there).
   - Phone or tablet (the sender): a Cast button in the dock, shown only when the Cast library sees a TV on the Wi-Fi.
     It opens Chrome's own device list. While casting, the button reads "On TV"; a second tap within 4 s stops casting.
   - TV (the receiver): runs Lyrical by itself. It asks Spotify what is playing and fetches the lyrics, so it keeps time
     when the phone sleeps or closes the page. It has no controls; the phone's dock still plays, pauses, skips and saves.
     Style, font, size, colours and lyrics timing follow the phone (sent on every change).
   - Sign-in: the TV has its OWN Spotify sign-in, made by the phone (startSignIn(true): a quick trip to Spotify and back,
     no consent screen once the app is approved). Spotify replaces the refresh token on every refresh and the old one
     stops working, so a phone and a TV sharing one sign-in would sign each other out. The TV keeps its sign-in in its
     own storage and sends every refreshed copy to the phone, which keeps it (KEY.tvTokens) for the next time; of two
     copies the newer (savedAt) wins.
   - Messages on CAST_NS (JSON). Phone to TV: hello {clientId, tokens, settings} on connecting; settings {settings};
     signOut. TV to phone: tokens {tokens} (its current sign-in, after hello and after each refresh); needSignIn.
   - The TV closes itself after 30 minutes with nothing playing and no phone connected. */
function castAppId() { return store.get(KEY.castApp) || CAST_APP_ID; }
// /lyrical/?castapp=ABCD1234 stores an App ID on this device (for trying the Cast app before it is in the code).
function takeCastAppParam() {
  const q = new URLSearchParams(location.search);
  if (!q.has('castapp')) return;
  const id = (q.get('castapp') || '').trim().toUpperCase();
  if (/^[0-9A-F]{8}$/.test(id)) store.set(KEY.castApp, id);
  else if (id === 'OFF' || id === '') store.del(KEY.castApp);
  q.delete('castapp');
  history.replaceState(null, '', pagePath() + (q.toString() ? '?' + q : '') + location.hash);
}
function castSettings() {
  // offset: the all-songs timing (before 18 Dec the only one, so an older TV still reads it); trackOffsets: per song,
  // all of them, so the TV keeps each song in time by itself while the phone sleeps.
  return { style: currentStyle, font: currentFont, scale: currentScale, colours: currentColours, offset: baseOffsetMs, trackOffsets,
    translate: window.trMode?.(), translateTo: window.trTo?.(), backing: backingSmall ? 'small' : 'same', picks: window.lyricsPicksToSend?.(),
    looks: window.lkCast?.(), edit: window.edToSend?.(), mine: myOn() };
}

/* Phone or tablet: the sender */
function castSend(msg) {
  if (TV || !casting.session) return;
  try { Promise.resolve(casting.session.sendMessage(CAST_NS, msg)).catch(() => {}); } catch { /* the TV went away */ }
}
let castSettingsTimer = 0;
function castSendSettings() {
  if (TV || !casting.session) return;
  clearTimeout(castSettingsTimer);   // a quick run of taps sends once
  castSettingsTimer = setTimeout(() => castSend({ type: 'settings', settings: castSettings() }), 150);
}
// Google's sender library loads only when an App ID is set, after the lyrics are up.
function loadCastSender() {
  if (TV || casting.loading || !castAppId()) return;
  if (!window.chrome) return;   // only Chrome casts (not Safari, iOS or Firefox): don't fetch Google's script there
  casting.loading = true;
  window.__onGCastApiAvailable = (available) => { if (available) initCastSender(); };
  const s = document.createElement('script');
  s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
  s.async = true;
  document.head.appendChild(s);
}
function initCastSender() {
  const fw = window.cast && window.cast.framework;
  if (!fw || casting.ctx) return;
  casting.ctx = fw.CastContext.getInstance();
  casting.ctx.setOptions({
    receiverApplicationId: castAppId(),
    // Rejoin a session this site started, e.g. after the trip to Spotify that signs the TV in.
    autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
  });
  casting.ctx.addEventListener(fw.CastContextEventType.CAST_STATE_CHANGED, castStateChanged);
  casting.ctx.addEventListener(fw.CastContextEventType.SESSION_STATE_CHANGED, (e) => {
    const S = fw.SessionState;
    if (e.sessionState === S.SESSION_STARTED || e.sessionState === S.SESSION_RESUMED) castConnected(e.session || casting.ctx.getCurrentSession());
    else if (e.sessionState === S.SESSION_ENDED) castEnded();
  });
  castStateChanged();
  if (casting.ctx.getCurrentSession()) castConnected(casting.ctx.getCurrentSession());
  // Back from signing the TV in, but the session did not come back by itself: say how to finish.
  setTimeout(() => {
    if (casting.note && !casting.session) { toast('The TV is signed in to Spotify. Tap Cast and choose it again to finish.'); casting.note = ''; showHud(); }
  }, 8000);
}
function castStateChanged() {
  const S = window.cast.framework.CastState;
  const st = casting.ctx.getCastState();
  casting.state = st === S.CONNECTED ? 'on' : st === S.CONNECTING ? 'connecting' : st === S.NOT_CONNECTED ? 'off' : 'none';
  updateCastButton();
}
function castConnected(session) {
  if (!session || casting.session === session) return;
  casting.session = session;
  casting.state = 'on';
  casting.tvNeedsSignIn = false;
  const device = session.getCastDevice && session.getCastDevice();
  casting.device = (device && device.friendlyName) || 'the TV';
  session.addMessageListener(CAST_NS, (ns, text) => {
    let msg = text;
    if (typeof text === 'string') { try { msg = JSON.parse(text); } catch { return; } }
    onTvMessage(msg);
  });
  castSend({ type: 'hello', clientId: clientId(), tokens: store.json(KEY.tvTokens), settings: castSettings() });
  if (casting.note) {
    toast(casting.note === 'tv-ok' ? 'Lyrics on ' + casting.device + '.' : casting.note);
    casting.note = '';
  } else if (Date.now() - casting.requestedAt < 120000) toast('Lyrics on ' + casting.device + '.');
  updateCastButton();
}
function castEnded() {
  casting.session = null; casting.device = ''; casting.tvNeedsSignIn = false; casting.confirmUntil = 0;
  if (casting.state === 'on') casting.state = 'off';
  updateCastButton();
}
function onTvMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'tokens' && msg.tokens && msg.tokens.refresh) {
    store.set(KEY.tvTokens, JSON.stringify(msg.tokens));
    if (casting.tvNeedsSignIn) { casting.tvNeedsSignIn = false; updateCastButton(); }
  } else if (msg.type === 'needSignIn') {
    store.del(KEY.tvTokens);
    casting.tvNeedsSignIn = true;
    updateCastButton();
    // Straight after the Cast button was used, sign the TV in at once (a quick trip to Spotify and back). Otherwise
    // (the phone has just woken up, say) wait for a tap, and never more than once a minute by itself.
    const last = Number(store.get(KEY.tvSignInAt)) || 0;
    if (!document.hidden && Date.now() - casting.requestedAt < 120000 && Date.now() - last > 60000) startTvSignIn();
    else { toast('The TV needs to connect to Spotify. Tap Connect TV.'); if ($('setup').hidden) showHud(); }
  }
}
function startTvSignIn() {
  store.set(KEY.tvSignInAt, String(Date.now()));
  toast('Connecting the TV to Spotify…');
  startSignIn(true).catch((err) => toast('Could not start the TV sign-in: ' + err.message));
}
function updateCastButton() {
  const btn = $('btnCast');
  const show = !TV && !!casting.ctx && casting.state !== 'none';
  if (btn.hidden !== !show) {
    btn.hidden = !show;
    if (!$('hud').hidden && fitHud()) { syncShape(); invalidate(); render(); }
  }
  if (!show) return;
  const on = casting.state === 'on';
  const name = casting.device || 'the TV';
  const confirm = on && !casting.tvNeedsSignIn && performance.now() < casting.confirmUntil;
  $('castLabel').textContent = casting.state === 'connecting' ? 'Connecting' : !on ? 'Cast'
    : casting.tvNeedsSignIn ? 'Connect TV' : confirm ? 'Stop casting?' : 'On TV';
  btn.setAttribute('aria-label', casting.state === 'connecting' ? 'Connecting to the TV'
    : !on ? 'Cast lyrics to a TV'
    : casting.tvNeedsSignIn ? 'Connect TV: sign ' + name + ' in to Spotify'
    : confirm ? 'Stop casting? Tap again to stop casting to ' + name
    : 'On TV: casting to ' + name + '. Tap to stop');   // names start with the visible label (WCAG 2.5.3)
  btn.title = btn.getAttribute('aria-label');
  btn.classList.toggle('is-on', on && !confirm);
  btn.classList.toggle('is-confirm', confirm);
}
$('btnCast').addEventListener('click', (e) => {
  e.stopPropagation();
  showHud();
  if (!casting.ctx) return;
  if (casting.state === 'on') {
    if (casting.tvNeedsSignIn) { startTvSignIn(); return; }
    if (performance.now() < casting.confirmUntil) {
      const name = casting.device;
      casting.confirmUntil = 0;
      casting.ctx.endCurrentSession(true);   // true: also closes Lyrical on the TV
      toast('Stopped casting to ' + name + '.');
      updateCastButton();
      return;
    }
    casting.confirmUntil = performance.now() + 4000;
    toast('Tap again to stop casting to ' + casting.device + '.');
    updateCastButton();
    setTimeout(updateCastButton, 4050);
    return;
  }
  if (casting.state === 'connecting') return;
  casting.requestedAt = Date.now();
  Promise.resolve(casting.ctx.requestSession()).catch(() => { /* the device list was closed: nothing to say */ });
});

/* TV: the receiver */
function tvSend(msg, senderId) {
  if (!TV || !casting.ctx) return;
  try { casting.ctx.sendCustomMessage(CAST_NS, senderId, msg); } catch { /* no phone connected right now */ }
}
// Older TV sticks may not know container units (cqw, cqh). On the TV the lyrics area is always the whole screen, so
// the same rules in viewport units (vw, vh) give the same result.
function tvUnitFallback() {
  if (window.CSS && CSS.supports && CSS.supports('width', '1cqw')) return;
  const style = document.querySelector('head style');
  if (style) style.textContent = style.textContent.replace(/(\d)cq(w|h)\b/g, '$1v$2');
}
function tvWait(text) {
  clearTimeout(pollTimer);
  casting.tvWaiting = true;
  player.trackId = null; player.item = null; player.playing = false;
  player.idleMessage = text;
  hideArt();
  if (started) { invalidate(); render(); } else setMessage(text);
}
function tvSignedOut() {
  tvSend({ type: 'needSignIn' });
  tvWait('Lyrical\nThe TV needs to connect to Spotify.\nTap Connect TV in Lyrical on your phone.');
}
function tvBegin() {
  if (!casting.tvWaiting) return;
  casting.tvWaiting = false;
  player.idleMessage = 'Connecting…';
  failures = 0;
  if (!started) {
    started = true;
    setMessage('Connecting…');
    setInterval(() => { if (!document.hidden) render(); }, 250);
    window.addEventListener('resize', relayout);
  }
  poll();
}
function adoptTokens(tokens) {
  if (!tokens || typeof tokens !== 'object' || !tokens.refresh || !tokens.access) return;
  const mine = store.json(KEY.tokens);
  if (!mine || (Number(tokens.savedAt) || 0) > (Number(mine.savedAt) || 0)) store.set(KEY.tokens, JSON.stringify(tokens));
}
const ownKey = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
function applyCastSettings(s) {
  if (!s || typeof s !== 'object') return;
  if (ownKey(STYLES, s.style)) {   // a phone with an older Lyrical may send a style that has gone: the TV keeps its own
    currentStyle = s.style;
    currentFont = ownKey(FONTS, s.font) ? s.font : STYLES[currentStyle].font;
  }
  if (SCALES.includes(Number(s.scale))) currentScale = Number(s.scale);
  if (COLOURS.includes(s.colours)) currentColours = s.colours;
  if (Number.isFinite(Number(s.offset))) baseOffsetMs = clampOffset(s.offset);
  // An older phone sends no per-song timings: the TV keeps its own.
  if (s.trackOffsets && typeof s.trackOffsets === 'object' && !Array.isArray(s.trackOffsets)) trackOffsets = readTrackOffsets(s.trackOffsets);
  if (s.backing === 'small' || s.backing === 'same') backingSmall = s.backing === 'small';   // Backing vocals (19 Dec)
  window.trToApply?.(s.translateTo);   // the language to translate into (19 Dec), before the mode so one fetch
  window.trApply?.(s.translate);   // translation setting (translate.js checks it)
  window.lyricsPicksApply?.(s.picks);   // lyrics versions chosen by hand (foundations.js checks them)
  window.edApply?.(s.edit);   // the playing song's lyrics fixed by hand (20 Dec, edit.js checks it)
  window.lkCastApply?.(s.looks);   // spacing, dim, clock and burn-in guard (looks.js checks them)
  // a style of the phone's own (20 Dec, S6): only its parts, checked; an older phone sends none
  myCast = myOk(s.mine) ? { id: 'cast', name: String(s.mine.name || '').slice(0, 40), base: s.mine.base, bg: s.mine.bg, ink: s.mine.ink } : null;
  refreshOffset();
  // Kept on the TV too, so the next cast opens in the same look before the phone has said anything.
  store.set(KEY.style, currentStyle); store.set(KEY.font, currentFont);
  store.set(KEY.scale, String(currentScale)); store.set(KEY.colours, currentColours); saveOffsets();
  updateOffsetLabel();
  applyStyle();
}
function onPhoneMessage(msg, senderId) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'hello' || msg.type === 'tokens') {
    // A sign-in belongs to one Spotify app (Client ID): a different one makes the TV's own useless.
    if (typeof msg.clientId === 'string' && /^[0-9a-f]{32}$/i.test(msg.clientId) && msg.clientId !== clientId()) {
      store.set(KEY.clientId, msg.clientId); store.del(KEY.tokens);
    }
    adoptTokens(msg.tokens);
    if (msg.settings) applyCastSettings(msg.settings);
    const mine = store.json(KEY.tokens);
    if (mine) { tvSend({ type: 'tokens', tokens: mine }, senderId); tvBegin(); }
    else {
      tvSend({ type: 'needSignIn' }, senderId);
      tvWait('Lyrical\nConnecting this TV to Spotify on your phone…');
    }
  } else if (msg.type === 'settings') {
    applyCastSettings(msg.settings);
  } else if (msg.type === 'signOut') {
    store.del(KEY.tokens);
    tvWait('Lyrical\nSigned out of Spotify on your phone.');
  }
}
function initTvReceiver() {
  const fw = window.cast && window.cast.framework;
  if (!fw || !fw.CastReceiverContext) { tvWait('Lyrical\nThis TV view opens from the Cast button in Lyrical.'); return; }
  const ctx = casting.ctx = fw.CastReceiverContext.getInstance();
  ctx.addCustomMessageListener(CAST_NS, (e) => {
    let msg = e.data;
    if (typeof msg === 'string') { try { msg = JSON.parse(msg); } catch { return; } }
    onPhoneMessage(msg, e.senderId);
  });
  /* TV remote (20 Dec, backlog D5). Android TV and Google TV turn the remote's play, pause and skip buttons into Cast
     media messages. Lyrical loads no media of its own, so they are caught here and sent to Spotify instead.
     Not yet tried on a real TV: some set-ups may send them only while a media item is loaded (see tvKey too). */
  // Skip arrives as QUEUE_UPDATE with a jump of 1 or -1: the library (CAF 3.0.0162) refuses an interceptor for
  // QUEUE_NEXT or QUEUE_PREV ("Unknown message type"), as it turns those into QUEUE_UPDATE itself.
  try {
    const pm = ctx.getPlayerManager(), M = fw.messages.MessageType, C = fw.messages.Command;
    const on = (type, fn) => { try { pm.setMessageInterceptor(type, fn); } catch (err) { noteError('TV remote', err); } };
    try { pm.setSupportedMediaCommands(C.PAUSE | C.QUEUE_NEXT | C.QUEUE_PREV, true); } catch (err) { noteError('TV remote', err); }
    on(M.PLAY, () => { tvRemote('play'); return null; });
    on(M.PAUSE, () => { tvRemote('pause'); return null; });
    on(M.QUEUE_UPDATE, (req) => {
      const jump = Number(req && req.jump);
      if (jump > 0) tvRemote('next'); else if (jump < 0) tvRemote('previous');
      return null;
    });
  } catch (err) { noteError('TV remote', err); }   // an older receiver library: the keys (tvKey) still work
  try {
    ctx.start({
      statusText: 'Lyrical',
      disableIdleTimeout: true,   // no video plays, so the Cast idle timer would otherwise close it
      skipPlayersLoad: true,      // and no media player libraries are needed
      customNamespaces: { [CAST_NS]: fw.system.MessageType.JSON },
    });
  } catch {
    tvWait('Lyrical\nThis TV view opens from the Cast button in Lyrical.');
    return;
  }
  // The TV's sign-in from the last cast: start with it now (the phone's hello may still bring a newer one).
  if (store.json(KEY.tokens)) tvBegin();
  // Nothing playing and no phone connected for 30 minutes: close, so the TV goes back to its own screen.
  setInterval(() => {
    if (player.trackId && player.playing) { casting.idleSince = 0; return; }
    if (!casting.idleSince) casting.idleSince = Date.now();
    const phones = ctx.getSenders ? ctx.getSenders().length : 0;
    if (Date.now() - casting.idleSince > 30 * 60000 && phones === 0) ctx.stop();
  }, 60000);
}
/* TV remote, part two: remotes whose buttons reach the page as keys (media keys, and the D-pad's OK, left and right,
   as Lyrical's TV view has nothing else to move between). A second press within 0.6 s is dropped. */
let tvRemoteAt = 0;
function tvRemote(act) {
  if (performance.now() - tvRemoteAt < 600) return;
  tvRemoteAt = performance.now();
  if (casting.tvWaiting || !store.json(KEY.tokens)) return;
  if (act === 'toggle') act = player.playing ? 'pause' : 'play';
  if ((act === 'play' && player.playing) || (act === 'pause' && !player.playing)) return;   // already so
  if (act === 'play' || act === 'pause') togglePlay(); else skip(act);
  toast({ play: 'Playing', pause: 'Paused', next: 'Next song', previous: 'Previous song' }[act], 1500);
}
const TV_KEYS = { MediaPlayPause: 'toggle', MediaPlay: 'play', MediaPause: 'pause', MediaStop: 'pause', MediaTrackNext: 'next',
  MediaTrackPrevious: 'previous', MediaFastForward: 'next', MediaRewind: 'previous', Enter: 'toggle', ' ': 'toggle',
  ArrowRight: 'next', ArrowLeft: 'previous' };
function tvKey(e) {
  const act = Object.hasOwn(TV_KEYS, e.key) ? TV_KEYS[e.key] : null;
  if (!act || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  tvRemote(act);
}
function startTv() {
  root.classList.add('tv');
  document.addEventListener('keydown', tvKey);
  tvUnitFallback();
  closeChooser(); closeSong(); closeFind(); hideHud();
  $('btnFs').hidden = true;
  tvWait('Lyrical\nWaiting for your phone…');
  const s = document.createElement('script');
  s.src = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
  s.addEventListener('load', initTvReceiver);
  s.addEventListener('error', () => tvWait('Lyrical\nThis TV view opens from the Cast button in Lyrical.'));
  document.head.appendChild(s);
}

/* ---------- Set-up screen ---------- */
function showSetup(errorText = '') {
  if (TV) { tvSignedOut(); return; }   // the TV has no set-up screen: the phone signs it in
  closeChooser(); closeSong(); closeFind(); hideArt();
  clearTimeout(pollTimer);
  stage.replaceChildren(); setMessage('');
  hideHud();
  const hasId = !!clientId() && !editingClientId;
  $('clientBlock').hidden = hasId;
  $('btnChangeId').hidden = !hasId;
  $('setupIntro').hidden = hasId;   // the one-off steps
  $('setupTip').textContent = hasId ? 'Connect your Spotify account and Lyrical shows the lyrics of whatever you’re playing.' : '';
  $('clientId').value = editingClientId ? '' : clientId();
  $('redirectUri').textContent = redirectUri();
  $('setupError').textContent = errorText;
  $('setup').hidden = false;
  document.documentElement.classList.add('in-setup');
  glassTone();
}
$('btnCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(redirectUri()); $('btnCopy').textContent = 'Copied'; }
  catch { $('btnCopy').textContent = 'Select and copy'; }
});
$('btnChangeId').addEventListener('click', () => {
  store.del(KEY.tokens); cacheClear(); store.del(KEY.tvTokens); findForget();
  editingClientId = true;
  showSetup();
});
$('btnConnect').addEventListener('click', () => {
  if (editingClientId || !clientId()) {
    const id = $('clientId').value.trim();
    if (!/^[0-9a-f]{32}$/i.test(id)) { $('setupError').textContent = 'That does not look like a Client ID (it should be 32 letters and numbers).'; return; }
    store.set(KEY.clientId, id);
    editingClientId = false;
  }
  startSignIn().catch((err) => { $('setupError').textContent = 'Could not start sign-in: ' + err.message; });
});

/* ---------- Start ---------- */
async function main() {
  updateOffsetLabel();
  refreshFsButton();
  if (TV) { startTv(); return; }
  takeCastAppParam();
  if (!window.isSecureContext || !crypto.subtle) {
    showSetup('This page must be opened over HTTPS for Spotify sign-in to work.');
    return;
  }
  try {
    await handleCallback();
  } catch (err) {
    showSetup(err.message);
    return;
  }
  if (!clientId() || !store.json(KEY.tokens)) { showSetup(); return; }
  $('setup').hidden = true;
  document.documentElement.classList.remove('in-setup');
  glassTone();
  started = true;
  setMessage('Connecting…');
  keepAwake();
  poll();
  window.accountReady?.();   // account.js, when this sign-in took long enough for it to have loaded first
  setInterval(() => { if (!document.hidden) render(); }, 250);   // nothing to draw while the screen is off
  // A rotation fires several resize events: rebuild once per frame, not once per event.
  window.addEventListener('resize', relayout);
  loadCastSender();
}
if (!TV && 'serviceWorker' in navigator) navigator.serviceWorker.register('/lyrical/sw.js', { scope: '/lyrical/' }).catch(() => {});
main();

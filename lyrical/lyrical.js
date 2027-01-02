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
  style: 'lyricsScreen.style',
  font: 'lyricsScreen.font',
  scale: 'lyricsScreen.scale',
  favStyles: 'lyricsScreen.favStyles',   // favourites, oldest first
  favFonts: 'lyricsScreen.favFonts',
  styleSort: 'lyricsScreen.styleSort',   // the order of the styles in the Style panel (SORTS)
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
/* A style's file has just run: if the line on screen had to do with plain words, it is drawn in its style now. Nothing else
   is drawn again (each of them used to call invalidate(), and opening built the first line up to eight times). */
function styleHere() { if (builtKey.endsWith('/plain')) render(); }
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
function resetStage(layout) {
  timeline.clear();
  fadeLead = 0;
  stage.replaceChildren();   // every rebuild starts from an empty screen
  stage.removeAttribute('style');
  stage.dataset.layout = layout;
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
const nowIn = (cls) => (window.clockEl ? [window.clockEl(cls)] : []);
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
const WINDOW_DEFAULTS = { before: [1, 3], after: [2, 4], maxCur: 0.55 };

/* The plain layout: the current line large, with dimmed lines either side. No style asks for it since 1 Jan 2027; it stands
   in until a Special style's own file has loaded, or if that file never does. */
function buildWindow(view) {
  const o = WINDOW_DEFAULTS;
  resetStage('window');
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

const LAYOUTS = {};   // the styles' own, added by special.js and the files after it

/* ---------- Song-clock animations ---------- */
// Effects that follow the song (words lighting up, typing, a phrase rising) are Web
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

/* Late texts: the three dots while the next message is on its way. */
function typingBubble() {
  const b = document.createElement('div');
  b.className = 'line bubble typing-bubble current idle';
  const t = document.createElement('span'); t.className = 'typing';
  for (let i = 0; i < 3; i++) t.appendChild(document.createElement('i'));
  b.appendChild(t);
  return b;
}

// Each new line gets one short entrance effect, anchored to the line's start on the song clock, so pause,
// seek and the sync buttons keep it in step and it never runs past its own line. With reduced motion, or
// lyrics without timings, the line is simply shown.
function lineFx(view) {
  if (!animated(view)) return null;
  const { start, dur } = lineWindow(view.lines, view.idx);
  return { start, dur, ms: (want) => Math.max(1, Math.min(want, dur)) };
}

/* Text as the letters a reader sees: an accent or an emoji's parts stay together. */
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((g) => g.segment) : [...s]);

/* Shrink a line until none of its words has to be broken across rows (down to minPx; a word too long even then
   may break, as everywhere else). */
function keepWords(el, minPx = 16) {
  el.style.overflowWrap = 'normal';
  let size = parseFloat(getComputedStyle(el).fontSize), guard = 0;
  while (el.scrollWidth > el.clientWidth + 1 && size > minPx && guard++ < 40) { size *= 0.93; el.style.fontSize = size + 'px'; }
  if (el.scrollWidth > el.clientWidth + 1) el.style.overflowWrap = '';
}
/* The song's cover beside the lyrics (landscape) or above them (portrait), as Spotify's own lyrics view and Apple Music
   show it: Sleeve (special2.js), and the Cover style before it (out since 1 Jan 2027). Spotify's rules for showing cover art (developer.spotify.com design guidelines): the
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
/* Draws the cover and the lyrics round the current line, still: Sleeve whenever nothing may move. Returns the lyrics column, the current line in it, and the cover's side (0: none). */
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
// Only plain-text lines that the clamp applies to.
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
   it off (some songs put sung words in brackets). Copies of a word keep separate track of
   brackets, so both copies shrink together. */
const BV_SKIP = new Set(['source', 'mixedtype']);   // Mixed type sizes them itself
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
  const base = song + shownStyle() + (LAYOUTS[style.layout] ? '' : '/plain');   // drawn again once the style's own file is here
  const key = base + '|' + view.idx;
  scheduleNextLine(view);
  if (key === renderedKey) { timeline.sync(); return; }
  setMessage('');
  if (builtKey.startsWith(song) && view.synced && player.playing && !view.reading) noteLineLatency(performance.now());   // a line change, not a rebuild
  const need = String(marksNeed());   // a change on the root restyles the whole page, so only when it differs
  if (root.style.getPropertyValue('--marks-need') !== need) root.style.setProperty('--marks-need', need);
  if (!LAYOUTS[style.layout]) window.lateStyles?.();   // later.js: plain words until the style's own file is here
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
   style, a cover, the album-art screen, the set-up page (paper). */
let toneOf = null;
function glassTone(styleBg) {
  if (TV) return;   // no controls on the TV
  const bg = root.classList.contains('in-setup') ? '#FBFBFA'
    : root.classList.contains('has-art') ? $('ground').style.getPropertyValue('--art-bg')
      : styleBg || getComputedStyle(root).getPropertyValue('--bg');
  if (bg === toneOf) return;   // the same background as last time
  toneOf = bg;
  root.style.setProperty('--behind', bg.trim() || '#0D0B0A');   // what is behind a panel, for the chips' row in the Style panel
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
const GROUPS = ['Special'];   // the order in the Style panel. Only Special since 1 Jan 2027 (Miguel: Classic, Calm, Bold and Playful out); layouts in special.js to special10.js
const STYLES = {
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
  // The twenty-eight that make seventy-five (1 Jan 2027; special11.js to special13.js)
  calendar: { name: 'Calendar', group: 'Special', font: 'inter', layout: 'calendar', tile: 'calendar',
              sample: ['', 'under the sky', ''] },
  cinema: { name: 'Cinema', group: 'Special', font: 'bebas', layout: 'cinema', tile: 'cinema',
              sample: ['', 'under the sky', ''] },
  browser: { name: 'Browser', group: 'Special', font: 'inter', layout: 'browser', tile: 'browser',
              sample: ['We danced', 'under the sky', 'till morning'] },
  captcha: { name: 'Picture check', group: 'Special', font: 'inter', layout: 'captcha', tile: 'captcha',
              sample: ['', 'under the sky', ''] },
  wallet: { name: 'Wallet', group: 'Special', font: 'inter', layout: 'wallet', tile: 'wallet',
              sample: ['We danced', 'under the sky', 'till morning'] },
  dashboard: { name: 'Dashboard', group: 'Special', font: 'spacegrotesk', layout: 'dashboard', tile: 'dashboard',
              sample: ['', 'under the sky', ''] },
  postcard: { name: 'Postcard', group: 'Special', font: 'caveat', layout: 'postcard', tile: 'postcard',
              sample: ['', 'under the sky', ''] },
  piechart: { name: 'Pie chart', group: 'Special', font: 'inter', layout: 'piechart', tile: 'piechart',
              sample: ['', 'under the sky', ''] },
  news: { name: 'News', group: 'Special', font: 'poppins', layout: 'news', tile: 'news',
              sample: ['', 'under the sky', ''] },
  magazine: { name: 'Magazine', group: 'Special', font: 'bricolage', layout: 'magazine', tile: 'magazine',
              sample: ['', 'under the sky', ''] },
  clapper: { name: 'Clapperboard', group: 'Special', font: 'marker', layout: 'clapper', tile: 'clapper',
              sample: ['', 'under the sky', ''] },
  bookstack: { name: 'Book stack', group: 'Special', font: 'youngserif', layout: 'bookstack', tile: 'bookstack',
              sample: ['', 'under the sky', ''] },
  nighttrain: { name: 'Night train', group: 'Special', font: 'inter', layout: 'nighttrain', tile: 'nighttrain',
              sample: ['', 'under the sky', ''] },
  record: { name: 'Record', group: 'Special', font: 'bricolage', layout: 'record', tile: 'record',
              sample: ['', 'under the sky', ''] },
  inventory: { name: 'Inventory', group: 'Special', font: 'spacegrotesk', layout: 'inventory', tile: 'inventory',
              sample: ['', 'under the sky', ''] },
  dialogue: { name: 'Dialogue', group: 'Special', font: 'vt323', layout: 'dialogue', tile: 'dialogue',
              sample: ['', 'under the sky', ''] },
  scan: { name: 'Scan', group: 'Special', font: 'inter', layout: 'scan', tile: 'scan',
              sample: ['', 'under the sky', ''] },
  venn: { name: 'Venn diagram', group: 'Special', font: 'poppins', layout: 'venn', tile: 'venn',
              sample: ['', 'under the sky', ''] },
  pulse: { name: 'Pulse', group: 'Special', font: 'spacegrotesk', layout: 'pulse', tile: 'pulse',
              sample: ['', 'under the sky', ''] },
  streak: { name: 'Streak', group: 'Special', font: 'inter', layout: 'streak', tile: 'streak',
              sample: ['', 'under the sky', ''] },
  wordcloud: { name: 'Word cloud', group: 'Special', font: 'bricolage', layout: 'wordcloud', tile: 'wordcloud',
              sample: ['', 'under the sky', ''] },
  morse: { name: 'Morse', group: 'Special', font: 'youngserif', layout: 'morse', tile: 'morse',
              sample: ['', 'under the sky', ''] },
  daylight: { name: 'Daylight', group: 'Special', font: 'bricolage', layout: 'daylight', tile: 'daylight',
              sample: ['', 'under the sky', ''] },
  moon: { name: 'Moon', group: 'Special', font: 'fraunces', layout: 'moon', tile: 'moon',
              sample: ['', 'under the sky', ''] },
  planets: { name: 'Planets', group: 'Special', font: 'poppins', layout: 'planets', tile: 'planets',
              sample: ['', 'under the sky', ''] },
  nightdrive: { name: 'Night drive', group: 'Special', font: 'atkinson', layout: 'nightdrive', tile: 'nightdrive',
              sample: ['', 'under the sky', ''] },
  flightmap: { name: 'Flight map', group: 'Special', font: 'inter', layout: 'flightmap', tile: 'flightmap',
              sample: ['', 'under the sky', ''] },
  streetmap: { name: 'Street map', group: 'Special', font: 'poppins', layout: 'streetmap', tile: 'streetmap',
              sample: ['', 'under the sky', ''] },
  rainradar: { name: 'Rain radar', group: 'Special', font: 'inter', layout: 'rainradar', tile: 'rainradar',
              sample: ['', 'under the sky', ''] },
  trailrun: { name: 'Trail run', group: 'Special', font: 'poppins', layout: 'trailrun', tile: 'trailrun',
              sample: ['', 'under the sky', ''] },
  redacted: { name: 'Redacted', group: 'Special', font: 'specialelite', layout: 'redacted', tile: 'redacted',
              sample: ['', 'under the sky', ''] },
  departures: { name: 'Departures', group: 'Special', font: 'poppins', layout: 'departures', tile: 'departures',
              sample: ['', 'under the sky', ''] },
  videocall: { name: 'Video call', group: 'Special', font: 'inter', layout: 'videocall', tile: 'videocall',
              sample: ['', 'under the sky', ''] },
  thermostat: { name: 'Thermostat', group: 'Special', font: 'bricolage', layout: 'thermostat', tile: 'thermostat',
              sample: ['', 'under the sky', ''] },
  backlight: { name: 'Backlight', group: 'Special', font: 'bricolage', layout: 'backlight', tile: 'backlight',
              sample: ['', 'under the sky', ''] },
  gatefold: { name: 'Gatefold', group: 'Special', font: 'instrument', layout: 'gatefold', tile: 'gatefold',
              sample: ['', 'under the sky', ''] },
  tracklist: { name: 'Tracklist', group: 'Special', font: 'inter', layout: 'tracklist', tile: 'tracklist',
              sample: ['', 'under the sky', ''] },
  waveform: { name: 'Waveform', group: 'Special', font: 'poppins', layout: 'waveform', tile: 'waveform',
              sample: ['', 'under the sky', ''] },
  artboard: { name: 'Artboard', group: 'Special', font: 'bricolage', layout: 'artboard', tile: 'artboard',
              sample: ['', 'under the sky', ''] },
  medley:   { name: 'Medley', group: 'Special', font: 'own', layout: 'medley', tile: 'medley', mix: true },   // each line in another Special style (medley.js)
};
// The day each style came, for Sort by > Newest first. A new style's id goes at the top, under its day; one that is missing counts as the newest.
const ADDED = {
  '2027-01-02': 'artboard streetmap rainradar backlight gatefold tracklist waveform nightdrive flightmap trailrun redacted departures videocall thermostat cinema',
  '2027-01-01': 'calendar browser captcha wallet dashboard postcard piechart news magazine clapper bookstack nighttrain record inventory dialogue scan venn pulse streak wordcloud morse daylight moon planets',
  '2026-12-30': 'mappins score tuner glide checklist timeline poll picker phonecall boardingpass swatches dictionary widgets countdown storyboard mixer kanban slides ereader whiteboard quiz',
  '2026-12-25': 'lockscreen voicenote suggested cursors capsules autofocus gallery shopsigns medley switches wayfinding richtext metro peek reactions island keycaps cells redstring',
  '2026-12-24': 'afterglow latetexts rebus source mixedtype sleeve',
};
// Styles taken out on Miguel's say: Special ones (nine on 25 Dec 2026, five on 29 Dec, ten on 30 Dec) and, on 1 Jan 2027, all 53 in
// Classic, Calm, Bold and Playful (their code is in the repo at 1d05d91). Only their names are kept, for past stats (wrapped.js) and
// for what a device had saved in them (tidyLook, myStyles). Never use these ids again.
const GONE_STYLES = { slab: 'Slab', carousel: 'Carousel', concertina: 'Concertina', extrude: 'Extrude', slice: 'Slice', stripes: 'Stripes', gravity: 'Gravity', confetti: 'Confetti',
  coldwindow: 'Cold window', corner: 'Corner', wordsearch: 'Word search', blueprint: 'Blueprint', starmap: 'Star map', static: 'Static',
  singles: 'Singles', singalong: 'Sing-along', stories: 'Stories', lanterns: 'Lanterns',
  jackpot: 'Jackpot', faceup: 'Face up', marbles: 'Marbles', loupe: 'Loupe', tickets: 'Tickets', doodles: 'Doodles', envelopes: 'Envelopes',
  arena: 'Arena', droneshow: 'Drone show', letterboard: 'Letter board', longexposure: 'Long exposure',
  // Classic, Calm, Bold and Playful
  ink: 'Ink', amber: 'Amber', paper: 'Paper', spotlight: 'Spotlight', subtitle: 'Subtitle', songbook: 'Songbook', notebook: 'Notebook', aurora: 'Aurora', night: 'Night',
  credits: 'Credits', typewriter: 'Typewriter', haze: 'Haze', solo: 'Solo', poster: 'Poster', contrast: 'High Contrast', outline: 'Outline', duo: 'Duo', flash: 'Flash',
  neon: 'Neon', stack: 'Stack', block: 'Colour block', highlighter: 'Highlighter', focus: 'Focus', punch: 'Punch', slant: 'Slant', underline: 'Underline',
  headline: 'Headline', caption: 'Caption', swell: 'Swell', led: 'LED', horizon: 'Horizon', chrome: 'Chrome', karaoke: 'Karaoke', arcade: 'Arcade', retro: 'Retro',
  terminal: 'Terminal', chat: 'Chat', sticker: 'Sticker', comic: 'Comic', bounce: 'Bounce', flipboard: 'Flipboard', labelmaker: 'Label maker', echo: 'Echo',
  stickynotes: 'Sticky notes', receipt: 'Receipt', wavy: 'Wavy', stamp: 'Stamp', instant: 'Instant', rewind: 'Rewind', overprint: 'Overprint', teletext: 'Teletext',
  mixtape: 'Mixtape', cover: 'Cover',
  // Three of the twenty-nine of 1 Jan 2027, replaced a day later
  metronome: 'Metronome', wordbank: 'Word bank', post: 'Post', washing: 'Washing line', garden: 'Garden', stairs: 'Stairs', lighthouse: 'Lighthouse' };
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

/* The style a first visit opens in, and the one a device goes to when its own has been taken out: Sleeve, with the song's cover,
   title and artist beside the words, which needs no explaining (1 Jan 2027; it was Ink). */
const DEFAULT_STYLE = 'sleeve';
/* A saved style that Lyrical no longer has goes back to `style`, and its font with it: each style comes with a font of its
   own, and Sleeve in Gravity's round letters is nobody's choice. A style of the user's own keeps its font (myStyles). Its song
   rules, presets, stars and time used are passed over where each is read. */
function tidyLook(style = DEFAULT_STYLE, font = '') {
  const had = store.get(KEY.style);
  if (!had || Object.hasOwn(STYLES, had)) return;
  store.set(KEY.style, style);
  if (font) store.set(KEY.font, font); else if (!store.get('lyricsScreen.myStyle')) store.del(KEY.font);
}
tidyLook();
let currentStyle = store.get(KEY.style) in STYLES ? store.get(KEY.style) : DEFAULT_STYLE;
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
   current line 4.8:1, neighbouring lines 4:1 and 3.4:1. A grey cover gives grey and white text; no cover,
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
/* The colour of a light behind each edge of the cover (top, right, bottom, left): that edge's own, made bright enough for a
   lamp. An edge that is nearly black has no light to give, so there it takes one of the cover's other colours. */
function coverEdges(px, p) {
  const n = Math.sqrt(px.length / 4), deep = Math.round(n / 6), own = [p.main, p.alt || p.main, p.third || p.main, p.alt || p.main];
  return ['t', 'r', 'b', 'l'].map((side, k) => {
    let L = 0, a = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < deep; j++) {
      const [x, y] = { t: [i, j], b: [i, n - 1 - j], l: [j, i], r: [n - 1 - j, i] }[side], q = (y * n + x) * 4, lab = rgbToLab([px[q], px[q + 1], px[q + 2]]);
      L += lab[0]; a += lab[1]; b += lab[2]; c++;
    }
    const C = Math.hypot(a, b) / c, g = L / c < 0.24 ? own[k] : { L: L / c, C, h: Math.atan2(b, a) };
    return hex(lchRgb(Math.min(0.82, Math.max(0.6, g.L)), Math.min(0.19, g.C * 1.35), g.h));
  });
}
/* For Artboard: up to five colours of the cover as a design program picks them: each a good share of it, and none close to another. */
function coverChips(px) {
  const bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const c = [px[i], px[i + 1], px[i + 2]], k = c.map((v) => v >> 5).join(), g = bins.get(k) || { n: 0, c: [0, 0, 0] };
    g.n++; c.forEach((v, m) => { g.c[m] += v; }); bins.set(k, g);
  }
  const all = px.length / 4, list = [...bins.values()].map((g) => { const c = g.c.map((v) => Math.round(v / g.n)), lab = rgbToLab(c); return { c, lab, w: Math.sqrt(g.n / all) * (0.35 + Math.min(1, Math.hypot(lab[1], lab[2]) / 0.16)) }; }).filter((g) => g.w > 0.016).sort((x, y) => y.w - x.w);
  const out = []; for (const least of [0.16, 0.1]) for (const g of list) if (out.length < 5 && out.every((o) => Math.hypot(...o.lab.map((v, m) => v - g.lab[m])) > least)) out.push(g);
  return out.map((g) => hex(g.c));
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
    ctx: hex(fadeTo(alt, 4, behind)), ctxFar: hex(fadeTo(alt, 3.4, behind)),   // neighbouring lines
    dim: hex(fadeTo(fg, 5.2, behind)),   // words still to come
  };
}

/* Album colours: state, the custom properties each style takes, and fetching the cover. */
const COLOURS = ['text', 'cover', 'style'];
let currentColours = COLOURS.includes(store.get(KEY.colours)) ? store.get(KEY.colours) : 'text';
const album = { want: '', palette: null, state: 'none' };   // state: none (no cover), loading, ready, failed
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
  return {
    dark,
    bg: hex(bg), glow: hex(glow), fg: hex(fg), cur: hex(cur), onCur: hex(onCur),
    ctx: hex(fade(4)), ctxFar: hex(fade(3.4)), dim: hex(fade(5.2)),
    acc2: hex(acc2 ? fit(acc2, 4.6) : fg), bubble: hex(bubble),
    mark: (acc || !dom.grey) ? hex(lchRgb(0.88, Math.min((acc || dom).C, 0.16), (acc || dom).h)) : '#FFE45C',
  };
}
/* "All from cover" mode: what each style takes when the background comes from the cover too. */
function coverVars(style, p) {
  const base = { '--bg': p.bg, '--fg': p.fg, '--surface': `radial-gradient(95% 85% at 18% 12%, ${p.glow}, transparent 72%)`,
    '--surface-pos': '0 0' };
  const near = { '--ctx': p.ctx, '--ctx-far': p.ctxFar, '--ctx-shadow': 'none' };
  const text = { ...near, '--cur': p.cur, '--cur-shadow': 'none', '--lit': p.cur, '--unlit': p.dim };
  switch (style) {
    // The pictures in the lyrics' own colours, on a flat background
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
    case 'calendar': case 'cinema': case 'browser': case 'captcha': case 'wallet': case 'dashboard': case 'postcard': case 'piechart': case 'news':
    case 'magazine': case 'clapper': case 'bookstack': case 'nighttrain': case 'record': case 'inventory': case 'dialogue': case 'scan':
    case 'venn': case 'pulse': case 'streak': case 'wordcloud': case 'morse': case 'daylight': case 'moon': case 'planets':
    case 'nightdrive': case 'flightmap': case 'streetmap': case 'rainradar': case 'trailrun': case 'redacted': case 'departures': case 'videocall': case 'thermostat':
    case 'backlight': case 'gatefold': case 'tracklist': case 'waveform': case 'artboard': {
      // Those of 1 and 2 Jan 2027 (special11.js to special16.js), by the same rule. A cover that is nearly white or nearly
      // black has no room left to recede into, so there a panel takes a little of the letters' colour instead.
      const lum = relLum(rgbOf(p.bg)), ends = lum > 0.6 || lum < 0.012, to = (k, c = p.fg) => `color-mix(in oklab, ${p.bg} ${k}%, ${c})`;
      const away = (k) => (ends ? to(Math.round(100 - (100 - k) * 0.24)) : `color-mix(in oklab, ${p.bg} ${k}%, ${p.dark ? '#000000' : '#FFFFFF'})`);
      const own = { ...base, ...text, '--surface': 'none', '--cur': p.fg, '--k0': p.cur, '--k1': p.acc2, '--k2': p.fg, '--k-ink': p.bg, '--ctx-far': p.ctx, '--off': away(80), '--rule': to(78), '--edge': to(68) };
      const row = (pre, list) => Object.fromEntries(list.map((c, i) => [`--${pre}${i}`, c])), deep = p.dark ? p.bg : p.fg;
      return { ...own, ...{
        calendar: { '--ev': away(58), '--hour': p.cur, '--on-hour': p.bg },
        cinema: { '--lit': '#F3E0B2', '--cur': '#1C1408', '--unlit': '#A89A7C', '--k0': '#FFD476', '--ctx': '#A79F92', '--ctx-far': '#928A7E', '--frame': ends ? to(60, p.cur) : away(54), '--frame-2': away(38), '--on-frame': p.fg, '--bulb': to(66), '--wall': away(86), '--door': away(46), '--pane': to(34, p.cur), '--case': away(70), '--pavement': to(80) },
        browser: { '--page': away(84), '--strip': away(60), '--field': away(56) },
        captcha: { '--k0': away(58), '--k-ink': p.fg, '--sq': away(78), '--on-sq': p.ctx, '--lit-sq': p.fg, '--on-lit': p.bg },
        wallet: row('c', [46, 62, 76, 54, 69].map(away)),
        dashboard: { '--tick': to(62), '--major': p.ctx, '--hand': p.cur, '--lamp': to(76), '--clk': to(88) },
        postcard: { '--cur': '#2A2420', '--unlit': '#7C7062', '--k0': deep, '--k-ink': '#FFFFFF' },
        piechart: { '--k0': p.fg, ...row('p', [p.cur, p.acc2, p.fg, to(42, p.cur), to(42, p.acc2)]) },
        news: { '--band': away(66), '--tag': p.cur, '--on-tag': p.bg, '--sub': p.fg, '--on-sub': p.bg, '--tick': away(48), '--shot': away(54) },
        magazine: p.dark ? { '--cur': INK_HEX, '--ink': INK_HEX, ...row('t', [p.mark, p.fg, p.mark, p.cur, p.mark]) } : { '--cur': '#FFFFFF', '--ink': '#FFFFFF', ...row('t', [100, 84, 100, 92, 88].map((k) => `color-mix(in oklab, ${p.fg} ${k}%, #000000)`)) },
        clapper: { '--slate': away(64), '--stick': p.fg, '--stick-2': away(38) },
        bookstack: { ...row('c', [46, 62, 76, 54, 69].map(away)), '--off': away(84), '--shelf': to(72) },
        nighttrain: { '--car': away(60), '--pane': away(28), '--rail': to(66), '--stripe': p.cur },
        record: { '--disc': away(52), '--groove': away(74), '--arm': p.ctx },
        inventory: { '--slot': away(62), '--sel': p.fg },
        dialogue: { '--panel': away(60), '--edge': p.fg, '--floor': to(76) },
        scan: { '--note': p.ctx },
        venn: { '--a': away(54), '--b': away(66), '--both': away(36), '--off': away(88), '--off-2': away(78) },
        pulse: { '--grid': to(90), '--dim': to(70) },
        streak: { '--clk': to(88), ...row('l', [to(88), to(72, p.cur), to(52, p.cur), to(28, p.cur), p.cur]) },
        morse: { '--head': deep },
        daylight: { '--dot': to(70), '--land': to(60) },
        moon: { '--dark': to(88), '--sea': to(30, p.cur), '--star': to(62) },
        planets: { '--sun': p.cur, '--orbit': to(88), '--off': to(84), ...row('p', [p.acc2, p.fg, p.cur, to(36, p.acc2), to(36, p.cur)]) },
        nightdrive: { '--glow': to(70, p.cur), '--land': away(92), '--road': away(78), '--road-2': away(64), '--mark': p.fg, '--lamp': p.cur, ...row('s', [p.cur, p.acc2, p.cur]), '--on-s': p.bg, '--post': to(50), '--dash': away(84) },
        flightmap: { '--land': to(72), '--city': p.cur, '--chip': away(66), '--strip': away(72), '--rule': to(80), '--route': to(50) },
        streetmap: { '--k0': away(24), '--k1': p.cur, '--way': away(72), '--unlit': ends ? to(26) : p.dim, '--case': p.bg, '--chip': away(56), '--land': p.bg, '--block': away(88), '--green': away(78), '--water': away(66), '--street': to(88), '--road': to(80), '--card': away(60), '--on-card': p.fg },
        rainradar: { '--land': to(86), '--coast': to(44), '--chip': away(56), '--rail': to(74), '--bubble': p.fg, '--on-bubble': p.bg, ...row('r', [to(78, p.acc2), to(60, p.acc2), to(44, p.acc2), to(36, p.cur), p.cur]) },
        trailrun: { '--rise': to(40), '--chip': away(64), '--route': to(56), '--prof': to(82) },
        redacted: { '--fg': '#1B1815', '--cur': '#1B1815', '--unlit': '#1B1815', '--k0': '#A3261F' },
        departures: { '--row': away(86), '--now': away(66), '--logo': away(54), '--go': p.cur },
        videocall: { '--tile': away(86), ...row('t', [64, 54, 74, 60].map(away)), ...row('f', [p.cur, p.acc2, p.cur, p.acc2]), '--on-f': p.bg, '--but': away(56) },
        backlight: { '--g0': p.cur, '--g1': p.acc2, '--g2': p.cur, '--g3': p.fg },
        gatefold: { '--page': away(80), '--k0': p.cur },
        tracklist: { '--head': away(66), '--row': away(74) },
        waveform: { '--off': to(66), '--chip': away(64) },
        artboard: { '--sel': p.cur, '--on-sel': p.bg, '--panel': away(82), '--seam': to(82), '--row': to(80, p.cur) },
        thermostat: { '--cold': to(46, p.acc2), '--hot': p.cur, '--off': to(72), '--face': away(86), '--rim': away(62), '--rim-2': away(92), '--ember': away(44) },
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
const SURFACES = { source: ['#1F222C'] };   // Source: the highlighted row
const INK_HEX = '#0D0B0A';
const rgbOf = (v) => {   // any CSS colour to [r, g, b]
  const x = document.createElement('canvas').getContext('2d');
  x.fillStyle = '#000'; x.fillStyle = v.trim() || '#000';
  const f = x.fillStyle;
  if (f[0] === '#') return [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16));
  return f.match(/[\d.]+/g).slice(0, 3).map(Number);
};
/* What album colours change in each style: the lyric colours, never the background. */
function albumVars(style, cc, from = root) {
  const own = (k) => rgbOf(getComputedStyle(from).getPropertyValue(k));
  const bg = own('--bg');
  const behind = [bg, ...(SURFACES[style] || []).map(rgbOf)];
  const p = textPalette(cc, behind);
  const near = { '--ctx': p.ctx, '--ctx-far': p.ctxFar, '--ctx-shadow': 'none' };
  const text = { ...near, '--cur': p.cur, '--cur-shadow': 'none', '--lit': p.cur, '--unlit': p.dim };
  const deeper = () => {   // Rebus's and Sleeve's pictures: a deeper shade of the words' colour, as strong
    const [L, a, b] = rgbToLab(rgbOf(p.cur)), deep = (k) => labToRgbLinear([L * k, a, b]).map(gam8);
    let k = 0.74;
    while (k < 1 && worst(deep(k), behind) < 3) k += 0.02;
    return hex(deep(k));
  };
  switch (style) {
    // As the recordings colour them. Afterglow: near-white words, the cover in the pictures.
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
    case 'mappins': {   // and the seventh (special7.js)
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
    case 'calendar': case 'cinema': case 'browser': case 'captcha': case 'wallet': case 'dashboard': case 'postcard': case 'piechart': case 'news':
    case 'magazine': case 'clapper': case 'bookstack': case 'nighttrain': case 'record': case 'inventory': case 'dialogue': case 'scan':
    case 'venn': case 'pulse': case 'streak': case 'wordcloud': case 'morse': case 'daylight': case 'moon': case 'planets':
    case 'nightdrive': case 'flightmap': case 'streetmap': case 'rainradar': case 'trailrun': case 'redacted': case 'departures': case 'videocall': case 'thermostat':
    case 'backlight': case 'gatefold': case 'tracklist': case 'waveform': case 'artboard': {
      // Those of 1 and 2 Jan 2027 (special11.js to special16.js): the same, each panel that has a colour in a deep shade of the cover's
      const a = cc.main, b = cc.alt || { ...a, L: 0.9, C: a.C * 0.45 }, c = cc.third || cc.alt || { ...a, L: 0.95, C: a.C * 0.2 }, lit = (g) => hex(fitTo(g, 7, [INK], true));
      const tint = (g, L, C) => hex(lchRgb(L, Math.min(g.C, C), g.h)), under = (g, k, on, L = 1) => hex(fitTo({ ...g, L: Math.min(g.L, L) }, k, [on], false)), row = (pre, list) => Object.fromEntries(list.map((v, i) => [`--${pre}${i}`, v]));
      const quiet = (k, panel) => hex(fadeTo(own('--cur'), k, [rgbOf(panel)])), spines = () => row('c', [[a, 0.36], [b, 0.39], [c, 0.34], [a, 0.43], [b, 0.32]].map(([g, L]) => tint(g, L, 0.085)));
      const more = {
        calendar: () => ({ '--hour': lit(a), '--on-hour': INK_HEX }),
        cinema: () => ({ '--k0': lit(b), '--frame': tint(a, 0.42, 0.13), '--frame-2': tint(a, 0.31, 0.1), '--on-frame': '#FFFFFF', '--lit': tint(a, 0.91, 0.05), '--pane': tint(b, 0.72, 0.11) }),
        captcha: () => { const back = hex(fitTo({ ...a, L: Math.min(a.L, 0.42), C: Math.min(a.C, 0.13) }, 8, [WHITE], false)); return { '--k0': back, '--k-ink': '#FFFFFF', '--unlit': quiet(4.3, back), '--ctx': quiet(6, back), '--ctx-far': quiet(4.6, back), '--on-lit': under(a, 6, own('--lit-sq')) }; },
        wallet: spines,
        dashboard: () => ({ '--hand': lit(a), '--k0': lit(b) }),
        postcard: () => ({ '--k0': under(a, 5.4, own('--card')), '--k-ink': '#FFFFFF', '--ink2': under(b, 4.6, own('--card')) }),
        piechart: () => ({ '--k0': hex(own('--k0')), ...row('p', [lit(a), lit(b), lit(c), tint(a, 0.62, 0.15), tint(b, 0.62, 0.13)]) }),
        news: () => ({ '--k0': lit(b), '--band': tint(a, 0.27, 0.05), '--tag': under(a, 5, WHITE), '--shot': tint(a, 0.33, 0.06), '--tick': tint(a, 0.2, 0.03) }),
        magazine: () => row('t', [tint(a, 0.84, 0.12), tint(b, 0.86, 0.1), tint(c, 0.85, 0.1), tint(a, 0.92, 0.05), tint(b, 0.8, 0.12)]),
        bookstack: spines,
        nighttrain: () => ({ '--car': tint(a, 0.29, 0.05), '--pane': tint(a, 0.19, 0.03), '--stripe': tint(b, 0.62, 0.16) }),
        dialogue: () => { const panel = tint(a, 0.26, 0.07); return { '--k0': lit(b), '--panel': panel, '--unlit': quiet(4.6, panel) }; },
        venn: () => ({ '--k0': lit(b), '--a': tint(a, 0.38, 0.1), '--b': tint(b, 0.4, 0.1), '--both': tint(c, 0.3, 0.08) }),
        pulse: () => ({ '--grid': tint(a, 0.22, 0.02), '--dim': tint(a, 0.37, 0.05) }),
        streak: () => ({ '--l1': tint(a, 0.37, 0.08), '--l2': tint(a, 0.5, 0.12), '--l3': tint(a, 0.63, 0.15), '--l4': lit(a) }),
        morse: () => ({ '--head': under(a, 4, own('--tape')) }),
        moon: () => ({ '--k0': tint(a, 0.93, 0.06), '--sea': tint(a, 0.77, 0.06) }),
        planets: () => ({ '--sun': lit(a), ...row('p', [lit(b), lit(c), tint(a, 0.68, 0.14), tint(b, 0.66, 0.13), lit(a)]) }),
        nightdrive: () => ({ '--glow': tint(a, 0.4, 0.07), '--lamp': tint(b, 0.86, 0.1), ...row('s', [a, b, c].map((g) => under(g, 4.6, WHITE, 0.52))) }),
        flightmap: () => ({ '--land': tint(a, 0.41, 0.06), '--city': tint(b, 0.9, 0.08) }),
        streetmap: () => ({ '--k0': under(a, 4.8, WHITE, 0.56), '--k1': lit(b), '--way': tint(a, 0.33, 0.06), '--unlit': quiet(5.4, tint(a, 0.33, 0.06)) }),
        rainradar: () => ({ '--land': tint(a, 0.27, 0.03) }),
        trailrun: () => ({ '--rise': tint(b, 0.6, 0.06), '--chip': tint(b, 0.28, 0.02) }),
        redacted: () => ({ '--k0': under(a, 5, own('--card')), '--hi': tint(b, 0.88, 0.13) }),
        departures: () => ({ '--go': lit(b) }),
        videocall: () => ({ ...row('t', [[a, 0.28], [b, 0.27], [c, 0.27], [a, 0.31]].map(([g, L]) => tint(g, L, 0.05))), ...row('f', [a, b, c, a].map((g) => under(g, 3.4, WHITE, 0.62))) }),
        backlight: () => ({ '--cur': p.cur, '--ico': deeper() }),
        gatefold: () => { const page = tint(a, 0.27, 0.05); return { '--page': page, '--unlit': quiet(4.3, page), '--ctx': quiet(5.4, page), '--ctx-far': quiet(4.3, page) }; },
        tracklist: () => ({ '--head': tint(a, 0.4, 0.1) }),
        waveform: () => ({ '--cur': p.cur, '--ico': deeper(), '--chip': tint(b, 0.29, 0.02) }),
        thermostat: () => ({ '--cold': tint(b, 0.8, 0.1), '--hot': tint(a, 0.74, 0.16), '--ember': tint(a, 0.33, 0.09) }),
      }[style];
      return { '--k0': lit(a), '--k1': lit(b), '--k2': lit(c), '--k-ink': INK_HEX, ...(more ? more() : {}) };
    }
    default: return text;
  }
}
/* ---------- Your styles (20 Dec 2026, backlog S6) ----------
   A style made in Style > Your styles (mystyles.js): one of the styles for its layout and movement, a background
   colour, a lyrics colour and a font. Kept on this device (lyricsScreen.myStyles, at most 12). It is on while
   lyricsScreen.myStyle names it and the style in use is the one it was made from, so a song rule, shuffle or preset
   that puts another style on for a song leaves it off for that song. Picking a style card or a Colours choice turns it
   off. Its colours go through the same per-style rules as "All from cover" (coverVars), from a palette made here, so
   every style keeps its checked contrast: the lyrics colour moves lighter or darker only as far as the current line
   needs for 4.8:1 (more under Dim), the background only as far as body text needs for 6:1. Here, not in mystyles.js, so the first paint of a visit is already in it. */
const MY = { list: 'lyricsScreen.myStyles', on: 'lyricsScreen.myStyle', max: 12 };
const HEX6 = /^#[0-9A-F]{6}$/i;
const myOk = (d) => !!d && typeof d === 'object' && Object.hasOwn(STYLES, d.base) && HEX6.test(d.bg) && HEX6.test(d.ink);
let myCast = null;   // the TV: the phone's own style, from the cast settings
function myStyles() {
  const v = store.json(MY.list);
  if (!Array.isArray(v)) return [];
  return v.map((d) => (d && Object.hasOwn(GONE_STYLES, d.base) ? { ...d, base: DEFAULT_STYLE } : d))   // made from a style that has gone: its colours and font stay, on the opening style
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
  return {
    dark, bg: hex(bg), glow: hex(bg), fg: hex(fg), cur: hex(cur), onCur: hex(onCur),
    ctx: hex(fadeTo(cur, 4, behind)), ctxFar: hex(fadeTo(cur, 3.4, behind)), dim: hex(fadeTo(fg, 5.2, behind)),
    acc2: hex(fadeTo(cur, 4.6, behind)), bubble: hex(bubble),
    mark: hex(lchRgb(0.88, Math.min(K.C, 0.16), K.h)),
    moved: { bg: hex(bg) !== bgHex.toUpperCase(), ink: hex(cur) !== inkHex.toUpperCase() },
  };
}
const albumOn = () => currentColours !== 'style' && !!album.palette;
/* What a style takes from the cover, or from a style of your own (S6), which comes first. `from`: where to read the style's own
   background; Medley asks for its next styles while another one is on screen. */
function coloursFor(style, from = root) {
  const mine = myOn();
  if (mine) return coverVars(style, myPalette(mine.bg, mine.ink));
  return !albumOn() ? {} : currentColours === 'cover' ? coverVars(style, album.palette.full) : albumVars(style, album.palette, from);
}
let coloursGen = 0;   // counts every change of cover, colours or style: what Medley worked out before it no longer holds
function applyAlbum(next) {   // next: the same cover and choices, Medley's next line in another style: { set, bg }
  for (const k of Object.keys(albumSet)) root.style.removeProperty(k);
  const mine = myOn();
  if (!next) {
    coloursGen++;
    root.classList.remove('album');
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
   lines' colour, which is meant for large lyrics (about 4:1) and in some styles only for a bubble or a card. So the same colour, less see-through,
   until it has 4.8:1; plain paper or ink, faded, if it can't. */
function messageColour(bg) {
  const behind = rgbOf(bg), el = $('message');
  root.style.removeProperty('--msg');
  const own = getComputedStyle(el).color, n = /^rgba?\(/.test(own) ? own.match(/[\d.]+/g).map(Number) : null;
  if (!n) return own;
  for (let a = n[3] ?? 1; ; a = Math.min(1, a + 0.02)) {
    const c = n.slice(0, 3).map((v, i) => Math.round(v * a + behind[i] * (1 - a)));
    if (contrast(c, behind) >= 4.8) return hex(c);
    if (a >= 1) break;
  }
  return hex(fadeTo(contrast(WHITE, behind) >= contrast(INK, behind) ? WHITE : INK, 7, [behind]));
}
function setPalette(p, state) {
  album.state = state;
  if (JSON.stringify(p) === JSON.stringify(album.palette)) { markColours(); markChooser(); return; }
  album.palette = p;
  applyAlbum();
  markChooser();   // the summary line says whether cover colours are in use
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
  const kept = known && known.v === PALETTE_V ? known : null;
  if (kept) setPalette(kept, 'ready');
  if (kept?.edge && kept.chips) return;   // one saved before Backlight and Artboard came lacks their colours: shown at once, and the cover is read again for them
  if (!kept) album.state = 'loading';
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
      if (p) Object.assign(p, { edge: coverEdges(px, p), chips: coverChips(px) });   // for Backlight and Artboard
    } catch { p = null; }   // a cover that cannot be read
    if (p) { p.v = PALETTE_V; rememberPalette(url, p); }
    setPalette(p || kept, p || kept ? 'ready' : 'failed');
  };
  img.onerror = () => { if (album.want === url && !kept) setPalette(null, 'failed'); };
  img.src = url;
}
/* The Colours switch at the top of the Styles tab. What each choice does is behind its info button; the line under the
   switch says why the choice doesn't show here (a song with no cover). */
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
/* Most previews need their sample split into words. */
function decorateTile(art, kind) {
  const c = art.querySelector('.c');
  const text = c.textContent;
  const span = (cls, t) => { const e = document.createElement('span'); e.className = cls; e.textContent = t; return e; };
  if (kind === 'medley') {
    c.textContent = '';
    ['Sing it', 'back', 'to me'].forEach((t) => c.appendChild(span('r', t)));
  } else if (['afterglow', 'rebus', 'source', 'mixedtype', 'sleeve', 'lockscreen', 'voicenote', 'suggested', 'cursors', 'capsules', 'autofocus', 'gallery', 'shopsigns', 'switches', 'wayfinding', 'richtext', 'metro', 'peek', 'reactions', 'island', 'keycaps', 'cells', 'redstring', 'mappins', 'score', 'tuner', 'checklist', 'timeline', 'poll', 'picker', 'phonecall', 'boardingpass', 'swatches', 'dictionary', 'glide', 'widgets', 'countdown', 'storyboard', 'mixer', 'kanban', 'slides', 'ereader', 'whiteboard', 'quiz',
      'calendar', 'cinema', 'browser', 'captcha', 'wallet', 'dashboard', 'postcard', 'piechart', 'news', 'magazine', 'clapper', 'bookstack', 'nighttrain', 'record', 'inventory', 'dialogue', 'scan', 'venn', 'pulse', 'streak', 'wordcloud', 'morse', 'daylight', 'moon', 'planets', 'nightdrive', 'flightmap', 'streetmap', 'rainradar', 'trailrun', 'redacted', 'departures', 'videocall', 'thermostat', 'backlight', 'gatefold', 'tracklist', 'waveform', 'artboard'].includes(kind)) {
    c.textContent = '';
    text.split(' ').forEach((w, i) => { if (i) c.append(' '); c.appendChild(span('w', w)); });
    if (kind === 'rebus' && window.wordIcon) c.lastElementChild.before(window.wordIcon('cloud'));
    if (kind === 'sleeve') {   // a picture, and a word selected in the phrase that has risen
      if (window.wordIcon) c.firstElementChild.before(window.wordIcon('music-notes'));
      const p = art.querySelector('.p'), words = p.textContent.split(' ').slice(-3);
      p.replaceChildren(words.slice(0, -1).join(' ') + ' ', span('m', words[words.length - 1]));
    }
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
/* Sort by (2 Jan 2027, Miguel: "add a sorty by button for the styles"): the order of the cards in the Styles tab, the
   Favourites row too, kept on this device. Nothing else follows it: Medley, the "Start from" list and the shuffle keep to STYLES. */
const SORTS = { standard: 'Sort by', az: 'A to Z', new: 'Newest', used: 'Most used' };   // and what the button then says
let styleSort = Object.hasOwn(SORTS, store.get(KEY.styleSort) || '') ? store.get(KEY.styleSort) : 'standard';
function sortStyles(ids) {
  const day = (id) => Object.keys(ADDED).find((d) => ADDED[d].split(' ').includes(id)) || '9999';
  const use = window.styleUse || (() => 0);   // seconds on screen (foundations.js, which is not here yet when the panel is built)
  const by = {
    az: (a, b) => STYLES[a].name.localeCompare(STYLES[b].name, 'en'),
    new: (a, b) => day(b).localeCompare(day(a)),
    used: (a, b) => use(b) - use(a),
  }[styleSort];
  return by ? [...ids].sort(by) : [...ids];   // equals stay as they were
}
// The cards already there change places.
function orderStyles() {
  for (const group of GROUPS) {
    const grid = $('grp-style-' + slug(group))?.nextElementSibling;
    if (!grid) continue;
    const cards = [...grid.children], idOf = (c) => c.firstElementChild.dataset.pickStyle;
    const ids = sortStyles(Object.keys(STYLES).filter((id) => STYLES[id].group === group));
    if (!ids.every((id, i) => idOf(cards[i]) === id)) grid.append(...ids.map((id) => cards.find((c) => idOf(c) === id)));
  }
  $('styleSort').value = styleSort;
  $('styleSortNow').textContent = SORTS[styleSort];
}
$('styleSort').addEventListener('change', (e) => {
  styleSort = e.target.value;
  store.set(KEY.styleSort, styleSort);
  orderStyles(); renderFavs('style');
  window.usedRefresh?.();   // foundations.js: "Most used", the chips and the marks
  $('grp-style-' + slug(GROUPS[0])).scrollIntoView({ block: 'start' });   // the new order, from its start
});
$('styleSort').addEventListener('keydown', (e) => {   // Escape closes the list of choices, not the panel behind it too
  let open = false;
  try { open = e.currentTarget.matches(':open'); } catch { /* an older browser: its list takes the key itself */ }
  if (e.key === 'Escape' && open) e.stopPropagation();
});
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
  for (const id of kind === 'style' ? sortStyles(favs.style) : favs.font) grid.appendChild(kind === 'style' ? styleCard(id) : fontCard(id));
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
  bar.hidden = items.length < 2;   // one group and nothing else: nowhere to jump to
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
  orderStyles();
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
  window.lateStyles?.();   // later.js: the previews' looks, if they are not here yet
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

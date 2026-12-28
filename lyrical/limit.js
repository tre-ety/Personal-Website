/* Lyrical: when Spotify's request limit ends (27 Dec 2026, Miguel: "add a timer in the settings as to when Spotfy resets the
   api connection as I keep having to guess"). Loaded before lyrical.js, which asks it before each request (limitGate) and
   tells it about each answer (limitHit, limitClear).
   - Spotify answers 429 when an app has asked too much. Two sorts: a short burst limit (seconds), and the quota that all
     the apps on one developer account share (`reason: QUOTA_EXCEEDED`, can be hours). Either way a Retry-After header has the
     seconds until it answers again, but Spotify doesn't let a web page read that header. So Lyrical asks the music Worker
     (POST music.jiomiguelong.uk/lyrical/limit, see _not-for-repo/music-worker), which can: once per block, or when Check now
     is pressed. The Spotify access token goes in that request and is never stored there.
   - Without an answer no time is made up: Settings says since when, and when Lyrical checks again (1 to 15 minutes apart).
   - Limits differ by group of endpoints (Spotify doesn't publish the groups), so each kind of request below has its own.
     While one is blocked Lyrical doesn't send it, as Spotify asks. Check now sends one anyway.
   - Kept on the device (LIMIT_KEY), so the time is still there after a reload. */
'use strict';

const LIMIT_API = 'https://music.jiomiguelong.uk/lyrical/limit';
const LIMIT_KEY = 'lyricsScreen.spotifyLimits';   // { kind: { since, until (0: not known), again (next try), quota, tries } }
const LIMIT_WAITS = [1, 2, 5, 10, 15];   // minutes between tries while Spotify's own time isn't known
const LIMIT_BURST_MS = 30000;   // a short limit with no time given
const LIMIT_MAX_MS = 7 * 86400000;   // a stored or given time further off than this is a mistake
// kind: [what it is on screen, its paths, the request Check now sends]. LIMIT_PROBES in the Worker has the same names.
const LIMIT_KINDS = {
  now: ['Song and lyrics', /^\/me\/player\/currently-playing/, '/me/player/currently-playing'],
  queue: ['Up next', /^\/me\/player\/queue/, '/me/player/queue'],
  recent: ['History', /^\/me\/player\/recently-played/, '/me/player/recently-played?limit=1'],
  player: ['Playback controls', /^\/me\/player/, '/me/player'],
  search: ['Search', /^\/search/, '/search?q=a&type=track&limit=1'],
  playlists: ['Playlists', /^\/(me\/)?playlists/, '/me/playlists?limit=1'],
  library: ['Liked Songs', /^\/me\/library/, '/me/library/contains?uris=spotify:track:4uLU6hMCjMI75M1A2tKUQC'],
  track: ['Shared songs', /^\/tracks/, '/tracks/4uLU6hMCjMI75M1A2tKUQC'],
  me: ['Account', /^/, '/me'],
};
const limit = { all: null, asking: new Set(), told: 0, checked: 0, shown: '' };

function limitKind(path) {
  const p = path.replace('https://api.spotify.com/v1', '');
  return Object.keys(LIMIT_KINDS).find((k) => LIMIT_KINDS[k][1].test(p));
}
function limitAll() {
  if (limit.all) return limit.all;
  limit.all = {};
  const saved = store.json(LIMIT_KEY), far = Date.now() + LIMIT_MAX_MS;
  for (const kind of Object.keys(LIMIT_KINDS)) {
    const b = saved && Object.hasOwn(saved, kind) ? saved[kind] : null;
    if (b && [b.since, b.until, b.again, b.tries].every((n) => Number.isFinite(n) && n >= 0 && n < far)) limit.all[kind] = b;
  }
  return limit.all;
}
function limitSave() { store.set(LIMIT_KEY, JSON.stringify(limit.all)); }
// The block on this kind of request, or null when there is none or its time has passed.
function limitOf(kind) {
  const b = limitAll()[kind], now = Date.now();
  if (!b) return null;
  if (b.until) return b.until > now ? b : null;
  return (b.quota ? now - b.since < 86400000 : b.again > now) ? b : null;
}
const limitLong = (b) => !!b && (b.quota || b.until - Date.now() > 60000);   // worth telling anyone about
const limitEnd = (b) => b.until || b.again;

function limitError(kind, sent) {
  const b = limitAll()[kind];
  return Object.assign(new Error('Too many requests' + (sent ? '' : ' (not sent)')),
    { status: 429, reason: b.quota ? 'QUOTA_EXCEEDED' : '', code: 'rate_limited', kind, sent, waitMs: Math.max(1000, limitEnd(b) - Date.now()) });
}
// Before a request: throws while Spotify is known not to answer this kind.
function limitGate(path) {
  const kind = limitKind(path), b = limitOf(kind);
  if (b && (b.until || (b.quota && b.again > Date.now()))) throw limitError(kind, false);
}
// After a 429 (data: its JSON body). Returns the error to throw.
function limitHit(path, res, data) {
  const kind = limitKind(path), all = limitAll(), old = all[kind], now = Date.now();
  const after = Number(res.headers.get('Retry-After'));   // null (so 0) in a browser, until Spotify lets pages read it
  const same = old && now - Math.max(old.until, old.again) < 120000;   // still the block from before
  const tries = !same ? 1 : old.again > now ? old.tries : old.tries + 1;   // several refused at once are one try
  const quota = data?.error?.reason === 'QUOTA_EXCEEDED';
  const b = all[kind] = {
    since: same ? old.since : now, quota, tries,
    until: after > 0 && after * 1000 < LIMIT_MAX_MS ? now + (after + 1) * 1000 : same && old.until > now ? old.until : 0,
    again: now + (quota ? LIMIT_WAITS[Math.min(tries, LIMIT_WAITS.length) - 1] * 60000 : LIMIT_BURST_MS),
  };
  limitSave();
  if (!(after > 0) && (quota || tries > 1)) limitAsk(kind); else limitTell(kind);
  if (b.until) limitWake(kind);
  return limitError(kind, true);
}
// After any other answer.
function limitClear(kind) {
  if (!limitAll()[kind]) return;
  delete limit.all[kind];
  limitSave();
}
async function limitAsk(kind) {
  if (limit.asking.has(kind)) return;
  limit.asking.add(kind);
  try {
    const res = await fetch(LIMIT_API, {
      method: 'POST', body: JSON.stringify({ token: await accessToken(), kind }),
      headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', cache: 'no-store',
    });
    if (!res.ok) throw Object.assign(new Error('no reset time from the server'), { status: res.status });
    const d = await res.json(), b = limitAll()[kind];
    if (b && d.limited && d.retryAfter > 0 && d.retryAfter * 1000 < LIMIT_MAX_MS) {
      b.until = Date.now() + (d.retryAfter + 1) * 1000;   // a second over, so the next request isn't just too early
      b.quota = !!d.quota;
      limitSave();
      limitWake(kind);
    }
  } catch (err) { noteError('Spotify limit', err); }
  finally { limit.asking.delete(kind); limitTell(kind); }
}
// The time is known: ask Spotify what is playing then, and no sooner.
function limitWake(kind) {
  if (kind === 'now' && started && $('setup').hidden) schedulePoll(limitEnd(limitAll().now) - Date.now());
}
// Once per block, when the time is known or can't be: the lyrics may be about to fall out of step.
function limitTell(kind) {
  const b = limitOf(kind);
  if (kind !== 'now' || !limitLong(b)) return;
  limitIdle();
  if (started) render();
  if (limit.told === b.since || TV || !player.trackId) return;   // with no song showing it is on the screen already
  limit.told = b.since;
  toast(limitSay({ kind }));
}

/* ---------- In words ---------- */
const limitClock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function limitWhen(ms) {   // rounded up to the minute, so nobody tries too early
  const d = new Date(Math.ceil(ms / 60000) * 60000), day = (x) => new Date(x).setHours(0, 0, 0, 0);
  const days = Math.round((day(d) - day(Date.now())) / 86400000), at = 'at ' + limitClock(d);
  return days < 1 ? at : days === 1 ? 'tomorrow ' + at : 'on ' + d.toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + at;
}
function limitSay(err) {   // a toast or a note under a list
  const b = limitOf(err.kind);
  if (!limitLong(b)) return 'Spotify is busy. Try again in a moment.';
  return 'Spotify’s request limit is used up. ' + (b.until ? 'Back ' + limitWhen(b.until) + '.' : 'Settings shows when it’s back.');
}
// In place of the lyrics while no song is known.
function limitIdle() {
  if (!player.trackId && limitLong(limitOf('now'))) player.idleMessage = limitScreen();
}
function limitScreen() {
  const b = limitOf('now');
  return 'Spotify’s request limit is used up\n' + (b.until ? 'Back ' + limitWhen(b.until) : 'Lyrical checks again ' + limitWhen(b.again));
}
const limitReport = () => Object.keys(LIMIT_KINDS).filter(limitOf).map((k) => {   // for Diagnostics
  const b = limitOf(k);
  return k + (b.quota ? ' quota' : ' burst') + ' since ' + limitClock(b.since) + ', ' + (b.until ? 'until ' + limitClock(b.until) : 'end not known, next try ' + limitClock(b.again));
}).join('; ') || 'none';

/* ---------- Settings > Spotify limit ---------- */
const LIMIT_CSS = `
  .limit-list { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .limit-list:empty { display: none; }
  .limit-list li { padding: 12px 14px 13px; border-radius: var(--site-radius-panel); background: var(--site-panel); font-size: 14px; line-height: 1.4; color: var(--site-muted); }
  .limit-list b { display: block; font-size: 32px; font-weight: 500; line-height: 1.1; letter-spacing: -0.022em; font-variant-numeric: tabular-nums; color: var(--site-ink); margin-bottom: 4px; }
  .limit-list strong { display: block; font-size: 15px; font-weight: 600; color: var(--site-ink); }
  #setSheet #limitNote { margin: 0; }
  #btnLimit { margin-top: 12px; }
`;
function limitSetup(body) {   // from playback.js, which makes the panel
  const css = document.createElement('style');
  css.textContent = LIMIT_CSS;
  document.head.append(css);
  const sec = document.createElement('section');
  sec.className = 'set-sec'; sec.setAttribute('aria-labelledby', 'limitTitle');
  sec.innerHTML = infoMark('h3', 'Spotify limit', 'limitTip', 'Spotify answers a set number of requests and doesn’t publish the number. Once it’s used up, Spotify stops answering until the time shown here. Every app on the same Spotify developer account shares the limit. To make it last, Lyrical checks the song every 2 seconds for its first 20 seconds, then every 6.', 'limitTitle') +
    '<ul id="limitList" class="limit-list"></ul><p class="hint" id="limitNote" role="status"></p>' +
    '<button id="btnLimit" class="set-plain" type="button" hidden>Check now</button>';
  infoSet(sec);
  body.prepend(sec);
  $('btnLimit').addEventListener('click', limitCheck);
  renderHooks.push(() => { if (!$('setSheet').hidden) limitShow(); });
}
const limitLeft = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), two = (n) => String(n).padStart(2, '0');
  return s < 3600 ? Math.floor(s / 60) + ':' + two(s % 60) : Math.floor(s / 3600) + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
};
// On every render while Settings is open. Kinds that end within a minute or so of each other share a row.
function limitShow() {
  const now = Date.now(), rows = [];
  for (const kind of Object.keys(LIMIT_KINDS)) {
    const b = limitOf(kind);
    if (!b) continue;
    const sort = b.until ? 'end' : limit.asking.has(kind) ? 'asking' : b.quota ? 'quota' : 'burst';
    let row = rows.find((r) => r.sort === sort && (sort !== 'end' || Math.abs(r.end - b.until) < 90000));
    if (!row) rows.push(row = { sort, names: [], end: b.until, since: b.since, again: 0 });
    row.names.push(LIMIT_KINDS[kind][0]);
    row.end = Math.max(row.end, b.until); row.since = Math.min(row.since, b.since);
    if (kind === 'now') row.again = b.again;   // only this one is asked again by itself
  }
  if (!rows.length && limit.checked > 0) limit.checked = 0;
  for (const r of rows) {
    r.say = { end: () => 'Back ' + limitWhen(r.end) + '.', asking: () => 'Asking Spotify when it ends…', burst: () => 'Too many requests at once. Lyrical tries again in a moment.',
      quota: () => 'Blocked since ' + limitClock(r.since) + '. Spotify hasn’t said when it ends.' + (r.again ? ' Lyrical checks again ' + limitWhen(r.again) + '.' : '') }[r.sort]();
  }
  const left = rows.map((r) => (r.end ? limitLeft(r.end - now) : ''));
  const key = JSON.stringify([rows.map((r) => [r.names, r.say]), limit.checked]);
  if (key !== limit.shown) {
    limit.shown = key;
    $('limitList').replaceChildren(...rows.map((r) => {
      const li = document.createElement('li'), time = document.createElement('b'), what = document.createElement('strong');
      time.setAttribute('aria-hidden', 'true');   // the line under it says the time once, instead of every second
      time.hidden = !r.end;
      what.textContent = r.names.join(', ');
      li.append(time, what, r.say);
      return li;
    }));
    const busy = limit.checked < 0, btn = $('btnLimit');
    $('limitNote').textContent = !rows.length ? 'No limit right now.' : limit.checked > 0 ? 'Checked at ' + limitClock(limit.checked) + ': still blocked.' : '';
    if (!rows.length && !busy && document.activeElement === btn) $('btnSetDone').focus({ preventScroll: true });
    btn.hidden = !rows.length && !busy;   // not disabled while checking: that would drop the keyboard's place
    btn.textContent = busy ? 'Checking…' : 'Check now';
  }
  left.forEach((t, i) => { const el = $('limitList').children[i].firstChild; if (el.textContent !== t) el.textContent = t; });
}
// One request of each blocked kind, sent whatever the time says.
async function limitCheck() {
  if (limit.checked < 0) return;
  limit.checked = -1; limitShow();
  try {
    const token = await accessToken();
    await Promise.all(Object.keys(LIMIT_KINDS).filter(limitOf).map(async (kind) => {
      const path = LIMIT_KINDS[kind][2];
      const res = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: 'Bearer ' + token } });
      if (res.status === 429) limitHit(path, res, await res.json().catch(() => null));
      else if (res.status < 500) { limitClear(kind); if (kind === 'now') poll(); }
    }));
    limit.checked = Date.now();
  } catch (err) { limit.checked = 0; controlError(err); }
  limitShow();
}

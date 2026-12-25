/* Lyrical: settings sync (20 Dec 2026, backlog H4).
   Settings > Sync settings: off until it is switched on, on each device. Where it is on, styles, per-song
   timings, style rules, presets, spacing, your own styles, saved lines, lyrics fixes and chosen lyrics versions stay
   the same, through the music Worker (POST music.jiomiguelong.uk/lyrical/sync, see _not-for-repo/music-worker).
   - Needs the Lyrical key on the device: the same #statskey link as listening stats. Without it the section says so.
   - The last change wins, setting by setting: each setting carries the time it was last changed on its device.
     Settings this device has never changed lose to the ones already in the sync, so switching it on adds this
     device's other settings and takes the rest.
   - Not synced (they belong to the screen): text size, all-songs timing (it often makes up for a speaker's delay),
     dim, clock, burn-in guard, battery saver, swipe, usage counts and Wrapped. Never the Spotify sign-in or the key.
   - When: 4 s after a change, on open, on coming back to Lyrical, and every 5 minutes while it shows. One request
     each time; the Worker writes only when something changed (Cloudflare's free tier allows 1,000 writes a day).
   - Favourites are not in it since 25 Dec: they belong to the Spotify account (account.js), not to this key.
   - Style, font, colours, timings, rules, presets, spacing, translation and saved lines change on screen
     at once; a lyrics fix for the song playing shows from the next time that song loads.
   - The TV never syncs: it takes the phone's settings while casting, as before.
*/
(() => {
  'use strict';
  if (TV) return;
  const API = 'https://music.jiomiguelong.uk/lyrical/sync';
  const PRE = 'lyricsScreen.';
  const SY = { on: PRE + 'sync', meta: PRE + 'syncMeta', statsKey: PRE + 'statsKey' };
  const NAMES = ['style', 'font', 'colourMode', 'trackOffsets', 'translate', 'translateTo', 'backing',
    'lyricsPicks', 'cardFormat', 'styleRules', 'shuffleStars', 'presets', 'spacing', 'saveTo', 'savedLines', 'edits', 'myStyles', 'myStyle'];
  const SET = new Set(NAMES);
  const PUSH_AFTER_MS = 4000, EVERY_MS = 5 * 60 * 1000, RETRY_MS = 60000, MAX_VALUE = 400 * 1024;

  const nameOf = (k) => (typeof k === 'string' && k.startsWith(PRE) && SET.has(k.slice(PRE.length)) ? k.slice(PRE.length) : '');
  function readMeta() {
    const m = store.json(SY.meta);
    const o = m && typeof m === 'object' && !Array.isArray(m) ? m : {};
    const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
    return {
      dev: typeof o.dev === 'string' && /^[A-Za-z0-9]{8,32}$/.test(o.dev) ? o.dev : randomString(16),
      rev: Number.isInteger(o.rev) && o.rev >= 0 ? o.rev : 0,
      at: obj(o.at), pend: obj(o.pend), last: Number(o.last) || 0,
    };
  }
  const meta = readMeta();
  const sy = { busy: false, timer: 0, state: '', skipped: [] };
  const on = () => store.get(SY.on) === 'on';
  const saveMeta = () => rawSet(SY.meta, JSON.stringify(meta));

  // Every change to a synced setting is noted, wherever it is made (a pick, a preset, an import, a rule).
  const rawSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
  const rawDel = (k) => { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } };
  let applying = false;
  store.set = (k, v) => {
    const n = applying ? '' : nameOf(k);
    const before = n ? store.get(k) : null;
    rawSet(k, v);
    if (n && before !== String(v)) mark(n);
  };
  store.del = (k) => {
    const n = applying ? '' : nameOf(k);
    const had = n ? store.get(k) !== null : false;
    rawDel(k);
    if (had) mark(n);
  };
  function mark(n) {
    meta.at[n] = Date.now();
    if (on()) { meta.pend[n] = 1; schedule(PUSH_AFTER_MS); }
    saveMeta();
  }
  function schedule(ms) {
    clearTimeout(sy.timer);
    if (on()) sy.timer = setTimeout(run, ms);
  }

  async function run() {
    clearTimeout(sy.timer);
    if (!on() || sy.busy) return;
    const key = store.get(SY.statsKey);
    if (!key) { show('nokey'); return; }
    sy.busy = true;
    const put = {}, skipped = [];
    for (const n of Object.keys(meta.pend)) {
      if (!SET.has(n)) { delete meta.pend[n]; continue; }
      const v = store.get(PRE + n);
      if (v !== null && v.length > MAX_VALUE) { skipped.push(n); continue; }
      put[n] = { v, at: meta.at[n] || 1 };
    }
    let next = EVERY_MS;
    try {
      const res = await fetch(API, {
        method: 'POST', body: JSON.stringify({ key, dev: meta.dev, rev: meta.rev, put }),
        headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', cache: 'no-store',
      });
      if (!res.ok) {
        show(res.status === 404 ? 'worker' : res.status === 403 ? 'badkey' : res.status === 413 ? 'big' : 'error');
        next = res.status === 404 || res.status === 403 ? EVERY_MS : RETRY_MS;
      } else {
        const d = await res.json();
        for (const n of Object.keys(put)) if ((meta.at[n] || 1) === put[n].at) delete meta.pend[n];
        const changed = take(d.items);
        if (Number.isInteger(d.rev) && d.rev >= 0) meta.rev = d.rev;
        meta.last = Date.now();
        saveMeta();
        sy.skipped = skipped;
        show('ok');
        if (changed.length) live(changed);
      }
    } catch (err) {
      noteError('sync', err);
      show('offline');
      next = RETRY_MS;
    } finally {
      sy.busy = false;
    }
    const waiting = Object.keys(meta.pend).some((n) => !skipped.includes(n));
    schedule(waiting && next === EVERY_MS ? PUSH_AFTER_MS : next);
  }

  // Settings from the sync that are newer than this device's own: stored as they are (each script checks what it
  // reads, as for a backup file), without marking them as this device's changes.
  function take(items) {
    const changed = [];
    if (!items || typeof items !== 'object') return changed;
    for (const [n, it] of Object.entries(items)) {
      if (!SET.has(n) || !it || typeof it !== 'object' || (it.v !== null && typeof it.v !== 'string')) continue;
      const at = Number(it.at) || 0;
      if ((meta.at[n] || 0) >= at) continue;   // this device's own change is as new, or newer (and on its way)
      const k = PRE + n;
      if (store.get(k) !== it.v) {
        applying = true;
        try { if (it.v === null) store.del(k); else store.set(k, it.v); } finally { applying = false; }
        changed.push(n);
      }
      meta.at[n] = at;
      delete meta.pend[n];
    }
    return changed;
  }

  // Put what arrived on screen now, where the script that owns it can take it again.
  function live(changed) {
    const has = (...a) => a.some((n) => changed.includes(n));
    const step = (fn) => { try { fn(); } catch (err) { noteError('sync', err); } };
    if (has('style', 'font', 'colourMode', 'myStyle')) step(() => {
      applying = true;   // a style that has gone, from a device with an older Lyrical: this one keeps its own look
      try { tidyLook(currentStyle, currentFont); } finally { applying = false; }
      const st = store.get(KEY.style);
      if (ownKey(STYLES, st)) currentStyle = st;
      const f = store.get(KEY.font);
      currentFont = ownKey(FONTS, f) ? f : STYLES[currentStyle].font;
      const c = store.get(KEY.colours);
      if (COLOURS.includes(c)) currentColours = c;
    });
    if (has('trackOffsets')) step(() => { trackOffsets = readTrackOffsets(store.json(KEY.trackOffsets)); refreshOffset(); updateOffsetLabel(); });
    if (has('backing')) step(() => { backingSmall = store.get(PRE + 'backing') !== 'same'; });
    if (has('translateTo')) step(() => window.trToApply?.(store.get(PRE + 'translateTo')));
    if (has('translate')) step(() => window.trApply?.(store.get(PRE + 'translate')));
    if (has('lyricsPicks')) step(() => { lyricsPicks = readPicks(store.json(PICKS_KEY)); });
    if (has('styleRules')) step(() => { lk.rules = lkReadRules(); });
    if (has('shuffleStars')) step(() => { lk.shuffle = store.get(LK.shuffle) === 'on'; });
    if (has('presets')) step(() => { lk.presets = lkReadPresets(); lkRenderPresets(); });
    if (has('spacing')) step(() => { lk.spacing = lkReadSpacing(); lkSpacing(); });
    if (has('savedLines')) step(() => { lib.lines = lbReadLines(); });
    if (has('myStyles', 'myStyle')) step(() => window.myRender?.());
    step(() => { invalidate(); applyStyle(); });
    step(() => { markChooser(); markColours(); });
    step(() => { lkMarkSettings(); lbMark(); updateControls(); });
    step(() => castSendSettings());
    toast(changed.length === 1 ? 'A setting changed on another device.' : 'Settings changed on another device.');
  }

  /* ---------- Settings > Sync settings ---------- */
  function show(state) {
    sy.state = state;
    const note = $('syNote');
    if (!note) return;
    document.querySelectorAll('[data-sy]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.sy === 'on') === on())));
    $('syNow').hidden = !on() || !store.get(SY.statsKey);
    if (!on()) {
      note.textContent = '';
      return;
    }
    const ago = meta.last ? Math.round((Date.now() - meta.last) / 60000) : -1;
    const when = ago < 0 ? 'not yet' : ago < 1 ? 'just now' : ago === 1 ? 'a minute ago' : ago < 60 ? ago + ' minutes ago' : 'over an hour ago';
    note.textContent = {
      nokey: 'Sync needs your Lyrical key on this device: open the #statskey link once here, as for listening stats.',
      worker: 'Your music server doesn’t have sync yet, so nothing has been sent. Lyrical tries again every 5 minutes.',
      badkey: 'Your music server didn’t take this device’s key. Open the #statskey link again here.',
      big: 'Your settings are too big for the sync (over 512 KB, most likely lyrics fixes). Nothing was sent.',
      error: 'Your music server had a problem. Lyrical tries again in a minute.',
      offline: 'Can’t reach your music server. Lyrical tries again in a minute.',
      ok: 'On. Last synced ' + when + '.' + (sy.skipped.length ? ' Too big to sync: ' + sy.skipped.join(', ') + '.' : ''),
      '': 'On.',
    }[state] ?? 'On.';
  }
  function setOn(v) {
    if (v === on()) return;
    if (v) {
      rawSet(SY.on, 'on');
      // Everything set on this device goes up once; ones never changed here carry time 1, so the sync's win.
      for (const n of NAMES) if (store.get(PRE + n) !== null) { meta.pend[n] = 1; if (!meta.at[n]) meta.at[n] = 1; }
      meta.rev = 0;
      saveMeta();
      show('');
      run();
    } else {
      rawDel(SY.on);
      meta.pend = {};
      saveMeta();
      clearTimeout(sy.timer);
      show('');
    }
  }

  const body = $('setBody');
  if (body) {
    const sec = document.createElement('section');
    sec.className = 'set-sec lb-sec'; sec.setAttribute('aria-labelledby', 'syTitle');
    sec.innerHTML = infoMark('h3', 'Sync settings', 'syTip', 'Keeps styles, timings, rules, presets, your own styles, saved lines and lyrics fixes the same on every device where sync is on. ' +
      'Favourites don’t need it, because they go with your Spotify account. Text size, timing for all songs, dim and the clock are set on each device.', 'syTitle') +
      '<div class="lb-pick" role="group" aria-label="Sync settings" style="--n:2">' +
      '<button type="button" data-sy="off">Off</button><button type="button" data-sy="on">On</button></div>' +
      '<p class="hint" id="syNote" aria-live="polite"></p>' +
      '<button id="syNow" class="set-plain" type="button" hidden>Sync now</button>';
    infoSet(sec);
    const anchor = $('lbBackupTitle')?.closest('section');
    if (anchor) anchor.after(sec); else body.append(sec);
    sec.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.sy) setOn(b.dataset.sy === 'on');
      else if (b.id === 'syNow') run();
    });
    $('btnSettings')?.addEventListener('click', () => show(sy.state));
  }
  show('');

  if (on()) setTimeout(run, 1500);
  document.addEventListener('visibilitychange', () => {
    if (!on()) return;
    if (document.hidden) { if (Object.keys(meta.pend).length) run(); }   // a change made just before leaving
    else if (Date.now() - meta.last > 20000) run();
  });

  window.syncNow = run;   // for tests
  window.syncState = () => ({ on: on(), state: sy.state, rev: meta.rev, pend: Object.keys(meta.pend), dev: meta.dev });
  window.syncNames = NAMES;
})();

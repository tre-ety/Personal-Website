/* Lyrical Wrapped (20 Dec 2026, backlog H5): a recap of this month, last month or this year. Settings > Lyrical Wrapped >
   "Open your recap": time with lyrics up, songs and plays, top songs, top artists, top styles and the lines saved.
   - Counted on this device only, from 20 Dec 2026 (nothing before that was kept), and nothing leaves the device. The
     Listening page's counts (stats.js, sent to the music Worker) are separate and stay as they are.
   - What counts: lyrics (timed or plain) on screen while the song plays, with the page visible or the floating window
     open (pip.js), in steps of 5 seconds. A play is a song's lyrics on screen for 30 seconds, as stats.js counts.
   - Kept as lyricsScreen.wrapped = { v: 1, since, months: { 'YYYY-MM': { s, songs: { id: [name, artist, plays, s] },
     styles: { styleId or 'my:' + name: s } } } }: the last 13 months, at most 200 songs a month (the least read go
     first). Written every 30 seconds and when the page is hidden. Never on the TV (the phone counts while casting).
   Reads lyrical.js's page globals (player, currentStyle, STYLES, myOn, store, TV, $). CSS and markup injected here. */
(() => {
  'use strict';
  if (typeof TV === 'undefined' || TV) return;

  const WR_KEY = 'lyricsScreen.wrapped';
  const WR_STEP_MS = 5000, WR_SAVE_MS = 30000, WR_PLAY_S = 30, WR_MONTHS = 13, WR_SONGS = 200, WR_TOP = 5;
  const wr = { data: wrRead(), play: null, dirty: false, savedAt: Date.now(), period: 'month' };

  function wrRead() {
    const v = store.json(WR_KEY);
    if (!v || typeof v !== 'object' || v.v !== 1 || typeof v.months !== 'object' || !v.months) return { v: 1, since: Date.now(), months: {} };
    return v;
  }
  const monthKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  function wrSave() {
    if (!wr.dirty) return;
    const keys = Object.keys(wr.data.months).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - WR_MONTHS))) delete wr.data.months[k];
    store.set(WR_KEY, JSON.stringify(wr.data));
    wr.dirty = false; wr.savedAt = Date.now();
  }
  function wrTick() {
    const id = player.trackId, item = player.item, kind = player.lyrics?.kind;
    const showing = !document.hidden || window.pipOpen?.();
    if (!id || !item || !player.playing || !showing || (kind !== 'synced' && kind !== 'plain')) return;
    const pos = positionMs() - offsetMs;
    if (!wr.play || wr.play.id !== id || (pos < 15000 && wr.play.top > pos + 20000)) wr.play = { id, shown: 0, top: pos, counted: false };
    wr.play.top = Math.max(wr.play.top, pos);
    wr.play.shown += WR_STEP_MS / 1000;
    const mk = monthKey();
    const m = wr.data.months[mk] || (wr.data.months[mk] = { s: 0, songs: {}, styles: {} });
    const step = WR_STEP_MS / 1000;
    m.s += step;
    const song = m.songs[id] || (m.songs[id] = [String(item.name || '').slice(0, 120), String(item.artists?.[0]?.name || '').slice(0, 120), 0, 0]);
    song[3] += step;
    if (!wr.play.counted && wr.play.shown >= WR_PLAY_S) { wr.play.counted = true; song[2] += 1; }
    const mine = typeof myOn === 'function' ? myOn() : null;
    const sk = mine ? 'my:' + (mine.name || 'Your style').slice(0, 40) : currentStyle;
    m.styles[sk] = (m.styles[sk] || 0) + step;
    const ids = Object.keys(m.songs);
    if (ids.length > WR_SONGS) {
      ids.sort((a, b) => m.songs[a][3] - m.songs[b][3]);
      for (const x of ids.slice(0, ids.length - WR_SONGS)) if (x !== id) delete m.songs[x];
    }
    wr.dirty = true;
    if (Date.now() - wr.savedAt >= WR_SAVE_MS) wrSave();
  }
  setInterval(wrTick, WR_STEP_MS);
  document.addEventListener('visibilitychange', () => { if (document.hidden) wrSave(); });
  window.addEventListener('pagehide', wrSave);

  /* ---------- The recap ---------- */
  function wrMonths(period) {
    const now = new Date();
    if (period === 'month') return [monthKey(now)];
    if (period === 'last') return [monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1))];
    return Object.keys(wr.data.months).filter((k) => k.startsWith(String(now.getFullYear())));
  }
  function wrRange(period) {
    const now = new Date();
    if (period === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), Infinity];
    if (period === 'last') return [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime()];
    return [new Date(now.getFullYear(), 0, 1).getTime(), Infinity];
  }
  function wrSum(period) {
    const out = { s: 0, songs: {}, styles: {} };
    for (const k of wrMonths(period)) {
      const m = wr.data.months[k];
      if (!m) continue;
      out.s += m.s || 0;
      for (const [id, [name, artist, plays, s]] of Object.entries(m.songs || {})) {
        const t = out.songs[id] || (out.songs[id] = { name, artist, plays: 0, s: 0 });
        t.plays += plays; t.s += s;
      }
      for (const [st, s] of Object.entries(m.styles || {})) out.styles[st] = (out.styles[st] || 0) + s;
    }
    return out;
  }
  const spent = (s) => {
    const min = Math.round(s / 60);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), r = min % 60;
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  };
  const styleName = (k) => (k.startsWith('my:') ? k.slice(3) + ' (yours)' : STYLES[k]?.name || k);
  const PERIODS = [['month', 'This month'], ['last', 'Last month'], ['year', 'This year']];
  function wrDraw() {
    wrSave();
    const period = wr.period, sum = wrSum(period);
    document.querySelectorAll('#wrPick button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wr === period)));
    const body = $('wrBody');
    body.replaceChildren();
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const songs = Object.values(sum.songs).filter((x) => x.s >= 30);
    const plays = songs.reduce((n, x) => n + x.plays, 0);
    const label = PERIODS.find(([k]) => k === period)[1].toLowerCase();
    if (sum.s < 60 || !songs.length) {
      body.append(el('p', 'wr-empty', `Nothing to sum up for ${label} yet. Lyrical counts a song once its lyrics have been on screen for 30 seconds while it plays.`));
    } else {
      const big = el('div', 'wr-big');
      for (const [n, t] of [[spent(sum.s), 'with lyrics up'], [String(songs.length), songs.length === 1 ? 'song' : 'songs'], [String(plays), plays === 1 ? 'play' : 'plays']]) {
        const c = el('p', 'wr-n'); c.append(el('strong', '', n), el('span', '', t)); big.append(c);
      }
      body.append(big);
      const list = (title, rows) => {
        if (!rows.length) return;
        const sec = el('section', 'wr-sec');
        sec.append(el('h3', '', title));
        const ol = el('ol');
        for (const [a, b] of rows) { const li = el('li'); li.append(el('span', 'wr-a', a), el('span', 'wr-b', b)); ol.append(li); }
        sec.append(ol);
        body.append(sec);
      };
      const top = songs.sort((x, y) => y.s - x.s || y.plays - x.plays).slice(0, WR_TOP);
      list('Top songs', top.map((x) => [x.name + (x.artist ? ' · ' + x.artist : ''), spent(x.s) + (x.plays ? ' · ' + x.plays + (x.plays === 1 ? ' play' : ' plays') : '')]));
      const artists = {};
      for (const x of songs) if (x.artist) artists[x.artist] = (artists[x.artist] || 0) + x.s;
      list('Top artists', Object.entries(artists).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a, s]) => [a, spent(s)]));
      list('Top styles', Object.entries(sum.styles).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, s]) => [styleName(k), spent(s)]));
    }
    const [from, to] = wrRange(period);
    const saved = (store.json('lyricsScreen.savedLines') || []).filter((x) => x && Number(x.saved) >= from && Number(x.saved) < to);
    if (saved.length) {
      const sec = el('section', 'wr-sec');
      sec.append(el('h3', '', saved.length === 1 ? 'The line you saved' : `Lines you saved (${saved.length})`));
      const q = el('blockquote', 'wr-q');
      q.append(el('p', '', (saved[0].lines || []).slice(0, 4).join('\n')), el('p', 'wr-by', [saved[0].name, saved[0].artist].filter(Boolean).join(' · ')));
      sec.append(q);
      body.append(sec);
    }
    const since = new Date(wr.data.since || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    body.append(el('p', 'wr-note', `Counted on this device since ${since}. It stays on this device.`));
  }
  function wrOpen() {
    const d = $('wrDialog');
    wrDraw();
    if (!d.open) d.showModal();
    $('wrClose').focus();
  }
  window.wrOpen = wrOpen;

  const WR_CSS = `
    #wrDialog {
      width: min(560px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0;
      border-radius: var(--site-radius-card); background: var(--site-bg); color: var(--site-ink); overflow: hidden; cursor: default;
      box-shadow: 0 0 0 1px var(--site-line-2), 0 24px 64px color-mix(in srgb, var(--site-ink) 30%, transparent);
    }
    #wrDialog::backdrop { background: color-mix(in srgb, var(--site-ink) 62%, transparent); }
    #wrDialog .pick { max-height: calc(100dvh - 32px); }
    #wrPick { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 12px 20px 0; }
    #wrPick button {
      min-height: 48px; border-radius: var(--site-radius-pill); background: transparent; color: var(--site-ink); font-weight: 600;
      font-size: 14px; padding: 8px 4px; box-shadow: inset 0 0 0 1px var(--site-line-strong);
    }
    #wrPick button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
    #wrBody { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 12px 20px 20px; display: flex; flex-direction: column; gap: 16px; }
    .wr-big { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .wr-n { margin: 0; padding: 12px; border-radius: var(--site-radius-panel); background: var(--site-panel); display: flex; flex-direction: column; gap: 2px; }
    .wr-n strong { font-size: clamp(20px, 5vw, 28px); font-weight: 600; letter-spacing: -0.02em; line-height: 1.1; }
    .wr-n span { font-size: var(--site-t-sm); color: var(--site-muted); }
    .wr-sec h3 { margin: 0 0 8px; font-size: 15px; font-weight: 600; }
    .wr-sec ol { margin: 0; padding-left: 22px; display: flex; flex-direction: column; gap: 6px; }
    .wr-sec li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; }
    .wr-a { font-weight: 500; overflow-wrap: anywhere; }
    .wr-b { color: var(--site-muted); font-size: var(--site-t-sm); font-variant-numeric: tabular-nums; }
    .wr-q { margin: 0; padding: 12px 14px; border-left: 3px solid var(--site-lead); background: var(--site-panel); border-radius: 0 var(--site-radius-panel) var(--site-radius-panel) 0; }
    .wr-q p { margin: 0; white-space: pre-line; }
    .wr-q .wr-by { margin-top: 6px; font-size: var(--site-t-sm); color: var(--site-muted); }
    .wr-empty, .wr-note { margin: 0; color: var(--site-muted); font-size: var(--site-t-sm); }
    #wrPick button:focus-visible, #wrClose:focus-visible, #wrOpenBtn:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
  `;
  const css = document.createElement('style');
  css.textContent = WR_CSS;
  document.head.append(css);
  const d = document.createElement('dialog');
  d.id = 'wrDialog'; d.setAttribute('aria-labelledby', 'wrTitle');
  d.innerHTML = '<div class="pick"><header><div class="sheet-title"><h2 id="wrTitle">Lyrical Wrapped</h2></div>' +
    '<button id="wrClose" type="button">Close</button></header>' +
    '<div id="wrPick" role="group" aria-label="Which time">' + PERIODS.map(([k, t]) => `<button type="button" data-wr="${k}" aria-pressed="false">${t}</button>`).join('') + '</div>' +
    '<div id="wrBody" aria-live="polite"></div></div>';
  document.body.append(d);
  $('wrClose').addEventListener('click', () => d.close());
  $('wrPick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { wr.period = b.dataset.wr; wrDraw(); } });
  d.addEventListener('keydown', (e) => e.stopPropagation());   // Escape closes this, not the panel behind it too
  d.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === d) d.close(); });

  const body = $('setBody');
  if (body) {
    const sec = document.createElement('section');
    sec.className = 'set-sec'; sec.setAttribute('aria-labelledby', 'wrSetTitle');
    sec.innerHTML = '<h3 id="wrSetTitle">Lyrical Wrapped</h3><button id="wrOpenBtn" class="set-plain" type="button">Open your recap</button>' +
      '<p class="hint">This month, last month or this year: time with lyrics up, top songs, artists and styles. Counted on this device only.</p>';
    const anchor = $('lbBackupTitle')?.closest('section');
    if (anchor) anchor.before(sec); else body.append(sec);
    $('wrOpenBtn').addEventListener('click', wrOpen);
  }
  window.wrTick = wrTick;   // for tests
  window.wrSave = wrSave;
})();

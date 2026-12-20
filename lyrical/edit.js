/* Lyrical: fix, time and publish lyrics (20 Dec 2026, backlog batch 6). Everything for these features is in this one
   file, CSS and markup included, except real word timing (L3: lineWords, lyricsfileLrc and realWords in lyrical.js)
   and LRCLIB's proof of work (pow.js, a worker).

   - L9 Fix lyrics: Up next > Fix lyrics opens the song's lines, each with its time and its words. Change the words,
     move a line earlier or later (0.1 s), set it to the moment playing now, add or delete lines, or edit everything as
     text. Saved for that song on this device (lyricsScreen.edits, at most 200 songs), shown at once and on the TV, and
     kept whatever LRCLIB later sends (a refreshed or re-picked copy never replaces it). "Use LRCLIB's version" drops it.
     The song's own timing (Earlier/Later) is folded into the saved times, so publishing sends times that fit the song.
   - L10 Time the lyrics: for a song with plain lyrics only (or to re-time any song): play it and tap Next line as each
     line starts. A tap counts ED_REACT_MS earlier than it lands (people tap a little after they hear). Undo steps
     back. Pasting lyrics for a song LRCLIB has nothing for (Add lyrics) works the same way.
   - L11 Send to LRCLIB: a saved fix can be published to LRCLIB after a clear warning (it becomes public, for every app
     that reads LRCLIB). LRCLIB wants proof of work first: pow.js finds it in up to four workers (seconds to a minute).
     Word times are not sent (line times only). If the browser can't reach LRCLIB, Copy as LRC gives the file to send
     another way.
   Assumption: LRCLIB allows publishing from a web page (CORS for POST /api/publish with X-Publish-Token). Not
   checkable from the cloud workspace; the error message says so if it refuses.
*/

const ED_KEY = KEY.edits;   // { songId: { synced, plain, name, artist, album, duration, tr, at, sentAt } }
const ED_MAX = 200;
const ED_REACT_MS = 150;
const ED_STEP_MS = 100;
const POW_TIMEOUT_MS = 4.5 * 60 * 1000;   // LRCLIB's challenge lasts 5 minutes

const ed = {
  item: null, rows: [], orig: [], sel: -1, mode: 'rows', had: null,
  time: null,   // L10: { k: next row to time, taps: [ms per row], from: 'rows' }
  sending: false, workers: [],
};

/* ---------- Storage ---------- */
function edAll() {
  const o = store.json(ED_KEY);
  return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
}
function edGet(id) {
  const e = id ? edAll()[id] : null;
  if (!e || typeof e !== 'object') return null;
  const synced = typeof e.synced === 'string' && e.synced.length < 200000 ? e.synced : null;
  const plain = typeof e.plain === 'string' && e.plain.length < 200000 ? e.plain : null;
  return synced || plain ? { ...e, synced, plain } : null;
}
function edPut(id, e) {
  const all = edAll();
  delete all[id];
  if (e) all[id] = e;
  const ids = Object.keys(all);
  for (const old of ids.slice(0, Math.max(0, ids.length - ED_MAX))) delete all[old];
  if (Object.keys(all).length) store.set(ED_KEY, JSON.stringify(all)); else store.del(ED_KEY);
}
// lyrical.js findLyrics reads the fixes itself (editedRecord), as a record for toLyrics(), or null.
window.lyricsEdited = editedRecord;
// Casting: the playing song's fix goes with the settings, and the TV keeps it like a phone would.
window.edToSend = () => { const e = edGet(player.trackId); return player.trackId ? { id: player.trackId, e } : null; };
window.edApply = (x) => {
  if (!TV || !x || typeof x.id !== 'string') return;
  const next = x.e && typeof x.e === 'object' && (typeof x.e.synced === 'string' || typeof x.e.plain === 'string') ? x.e : null;
  if (JSON.stringify(edAll()[x.id] || null) === JSON.stringify(next)) return;
  edPut(x.id, next);
  if (player.trackId === x.id) edShowNow(x.id);
};
// Up next > Other versions: picking another version drops the fix, so the pick shows.
window.edForget = (id) => {
  const e = edGet(id);
  if (!e) return;
  edPut(id, null);
  if (e.tr) { setTrackOffset(id, trackOffset(id) + e.tr); timingChanged(); }
};
// Show the song's lyrics again now (after a fix is saved or dropped).
function edShowNow(id) {
  if (player.trackId !== id || !player.item) return;
  findLyrics(player.item, false).then((L) => { if (player.trackId === id) { player.lyrics = L; invalidate(); render(); } }, () => {});
}

/* ---------- Times ---------- */
const edStamp = (ms) => {
  const t = Math.max(0, Math.round(ms / 10)), m = Math.floor(t / 6000), s = (t % 6000) / 100;
  return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
};
const edShow = (ms) => {   // 1:23.4 on screen
  if (ms === null || ms === undefined) return '–:––';
  const t = Math.max(0, Math.round(ms / 100)), m = Math.floor(t / 600), s = (t % 600) / 10;
  return m + ':' + s.toFixed(1).padStart(4, '0');
};
// The moment playing now, in the lyrics' own time (what the line times are compared with).
const edNow = () => Math.max(0, Math.round(positionMs()));

/* ---------- The rows ---------- */
function edRowsFrom(L) {
  if (L.kind === 'synced') return L.lines.map((l) => ({ t: l.t, text: l.text || '', ws: l.ws || null, we: l.we ?? null }));
  if (L.kind === 'plain') return L.lines.map((l) => ({ t: null, text: l.text || '', ws: null, we: null }));
  return [];
}
const edTimed = (rows) => rows.some((r) => r.t !== null);
// The rows as LRC. Word times stay only on a line whose words weren't changed (moved with the line).
function edLrc(rows, shift = 0, words = true) {
  return rows.map((r) => {
    const t = r.t - shift;
    const o = r.orig;
    if (words && r.ws && o && r.text === o.text) {
      const d = r.t - o.t;
      const parts = r.text.split(/\s+/).filter(Boolean);
      if (parts.length === r.ws.length) {
        return `[${edStamp(t)}]` + parts.map((w, k) => `<${edStamp(r.ws[k] + d - shift)}>${w}${k < parts.length - 1 ? ' ' : ''}`).join('') +
          (r.we !== null ? `<${edStamp(r.we + d - shift)}>` : '');
      }
    }
    return `[${edStamp(t)}]${r.text}`;
  }).join('\n');
}
const edPlain = (rows) => rows.map((r) => r.text.trim()).filter(Boolean).join('\n');

/* ---------- The dialog ---------- */
function edOpen() {
  const item = player.item, L = player.lyrics;
  if (!item?.id || TV || L.kind === 'loading' || L.kind === 'instrumental') return;
  ed.item = item;
  ed.rows = edRowsFrom(L);
  ed.rows.forEach((r) => { r.orig = { t: r.t, text: r.text }; });
  ed.orig = JSON.stringify(ed.rows.map((r) => [r.t, r.text]));
  ed.had = edGet(item.id);
  ed.sel = -1; ed.time = null;
  ed.mode = ed.rows.length ? 'rows' : 'text';
  $('edSong').textContent = [item.name, (item.artists || []).map((a) => a.name).join(', ')].filter(Boolean).join(' · ');
  $('edTitle').textContent = ed.rows.length ? 'Fix lyrics' : 'Add lyrics';
  $('edMsg').textContent = '';
  closeSong();
  $('edDialog').showModal();
  edDraw();
}
function edClose() {
  edStopTiming(false);
  if ($('edDialog').open) $('edDialog').close();
}
function edDraw() {
  const rowsMode = ed.mode === 'rows', textMode = ed.mode === 'text', timeMode = ed.mode === 'time', sendMode = ed.mode === 'send';
  $('edRows').hidden = !rowsMode; $('edTools').hidden = !rowsMode;
  $('edArea').hidden = !textMode;
  $('edTime').hidden = !timeMode;
  $('edSend').hidden = !sendMode;
  $('edFoot').hidden = timeMode || sendMode;
  const saved = !!edGet(ed.item?.id);
  $('edDrop').hidden = !saved;
  $('edPublish').hidden = !saved;
  $('edCopy').hidden = !edTimed(ed.rows);
  $('edAsText').textContent = textMode ? 'Edit line by line' : 'Edit as text';
  $('edAsText').hidden = !ed.rows.length && textMode;
  $('edTimeBtn').textContent = edTimed(ed.rows) ? 'Time the lines again' : 'Time the lines';
  $('edTimeBtn').disabled = !textMode && !ed.rows.some((r) => r.text.trim());   // as text: checked when pressed
  const timed = edTimed(ed.rows);
  $('edNote').textContent = textMode
    ? (ed.rows.length ? 'One line per row. Times in [m:ss.xx] at the start of a line are kept.' : 'LRCLIB has no lyrics for this song. Paste or type them, one line per row, then time them.')
    : rowsMode ? (timed ? 'Tap a time to pick that line, then move it, or set it to the moment playing now.' : 'These lyrics have no times. Time the lines to make them follow the song.') : '';
  if (rowsMode) edDrawRows();
  if (textMode && document.activeElement !== $('edArea')) $('edArea').value = edTimed(ed.rows) ? edLrc(ed.rows, 0, false) : edPlain(ed.rows);
  if (timeMode) edDrawTime();
  edDrawTools();
}
function edDrawRows() {
  const list = $('edRows');
  list.replaceChildren(...ed.rows.map((r, k) => {
    const li = document.createElement('li');
    li.className = 'ed-row';
    if (k === ed.sel) li.setAttribute('aria-current', 'true');
    const t = document.createElement('button');
    t.type = 'button'; t.className = 'ed-t'; t.dataset.k = String(k);
    t.textContent = edShow(r.t);
    t.setAttribute('aria-label', `Line ${k + 1}, at ${edShow(r.t)}: pick this line`);
    t.setAttribute('aria-pressed', String(k === ed.sel));
    const x = document.createElement('input');
    x.type = 'text'; x.className = 'ed-x'; x.dataset.k = String(k); x.value = r.text;
    x.setAttribute('aria-label', `Line ${k + 1} words`);
    x.setAttribute('autocomplete', 'off'); x.spellcheck = true;
    li.append(t, x);
    return li;
  }));
}
function edDrawTools() {
  const r = ed.rows[ed.sel];
  const timed = !!r && r.t !== null;
  $('edEarlier').disabled = $('edLater').disabled = !timed;
  $('edSetNow').disabled = !r || !player.trackId || player.trackId !== ed.item?.id;
  $('edDel').disabled = !r;
  $('edAdd').disabled = ed.rows.length >= 400;
  $('edSel').textContent = r ? `Line ${ed.sel + 1}: ${edShow(r.t)}` : 'No line picked';
}
function edPick(k) {
  ed.sel = k;
  document.querySelectorAll('#edRows .ed-row').forEach((li, i) => {
    li.toggleAttribute('aria-current', i === k);
    li.querySelector('.ed-t').setAttribute('aria-pressed', String(i === k));
  });
  edDrawTools();
}
function edMoveSel(ms) {
  const r = ed.rows[ed.sel];
  if (!r || r.t === null) return;
  r.t = Math.max(0, r.t + ms);
  edRefreshTime(ed.sel);
}
function edSetNow() {
  const r = ed.rows[ed.sel];
  if (!r) return;
  r.t = edNow();
  edRefreshTime(ed.sel);
}
function edRefreshTime(k) {
  const b = $('edRows').children[k]?.querySelector('.ed-t');
  if (b) { b.textContent = edShow(ed.rows[k].t); b.setAttribute('aria-label', `Line ${k + 1}, at ${edShow(ed.rows[k].t)}: pick this line`); }
  edDrawTools();
}
function edAddLine() {
  const at = ed.sel >= 0 ? ed.sel + 1 : ed.rows.length;
  const prev = ed.rows[at - 1], next = ed.rows[at];
  const t = !edTimed(ed.rows) ? null : prev?.t !== null && prev?.t !== undefined ? (next?.t != null ? Math.round((prev.t + next.t) / 2) : prev.t + 2000) : 0;
  ed.rows.splice(at, 0, { t, text: '', ws: null, we: null, orig: null });
  ed.sel = at;
  edDrawRows(); edDrawTools();
  $('edRows').children[at]?.querySelector('.ed-x')?.focus();
}
function edDelLine() {
  if (ed.sel < 0) return;
  ed.rows.splice(ed.sel, 1);
  ed.sel = Math.min(ed.sel, ed.rows.length - 1);
  edDrawRows(); edDrawTools();
}
// Text mode: read the box back into rows ([m:ss.xx] at a line's start keeps its time).
function edFromText() {
  const raw = $('edArea').value.replace(/\r/g, '').split('\n');
  const rows = [];
  for (const line of raw) {
    const m = /^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]\s?(.*)$/.exec(line);
    if (m) rows.push({ t: lrcMs(m[1], m[2]), text: m[3].replace(WORD_TAG, '').trim(), ws: null, we: null });
    else if (line.trim()) rows.push({ t: null, text: line.replace(WORD_TAG, '').trim(), ws: null, we: null });
  }
  // keep word times for lines that are unchanged from before
  const before = new Map(ed.rows.filter((r) => r.ws).map((r) => [r.t + '|' + r.text, r]));
  for (const r of rows) { const o = before.get(r.t + '|' + r.text); if (o) { r.ws = o.ws; r.we = o.we; r.orig = o.orig; } }
  ed.rows = rows;
}

/* ---------- L10: time the lines ---------- */
function edStartTiming() {
  if (ed.mode === 'text') edFromText();
  if (!ed.rows.some((r) => r.text.trim())) { $('edMsg').textContent = 'Type or paste the lyrics first.'; return; }
  ed.time = { k: 0, taps: [] };
  ed.mode = 'time';
  edDraw();
  $('edNext').focus();
}
function edDrawTime() {
  const T = ed.time, rows = ed.rows;
  const playing = player.trackId === ed.item?.id;
  $('edTPrev').textContent = T.k > 0 ? rows[T.k - 1].text || '♪' : '';
  $('edTCur').textContent = T.k < rows.length ? rows[T.k].text || '♪ (a pause)' : 'All lines timed';
  $('edTNext').textContent = T.k + 1 < rows.length ? rows[T.k + 1].text || '♪' : '';
  $('edTCount').textContent = `${Math.min(T.k, rows.length)} of ${rows.length} lines timed`;
  $('edNext').disabled = !playing || T.k >= rows.length;
  $('edUndoTap').disabled = !T.k;
  $('edTWarn').textContent = playing ? (player.playing ? '' : 'Press Play from the start, or play the song, then tap Next line as each line begins.')
    : 'Play this song to time it.';
}
function edTap() {
  const T = ed.time;
  if (!T || T.k >= ed.rows.length || player.trackId !== ed.item?.id) return;
  const at = Math.max(0, edNow() - ED_REACT_MS);
  const prev = T.k ? T.taps[T.k - 1] : -1;
  T.taps[T.k] = Math.max(at, prev + 50);   // never before the line above
  T.k++;
  edDrawTime();
  if (T.k >= ed.rows.length) edStopTiming(true);
}
function edUndoTap() {
  const T = ed.time;
  if (!T || !T.k) return;
  T.k--; T.taps.length = T.k;
  edDrawTime();
}
async function edPlayFromStart() {
  if (player.trackId !== ed.item?.id) return;
  if (!player.playing) await togglePlay();
  await seekTo(0);
  ed.time.k = 0; ed.time.taps = [];
  edDrawTime();
  $('edNext').focus();
}
// done: every line was tapped; otherwise the lines tapped so far keep their new times and the rest are left as they were
function edStopTiming(done) {
  const T = ed.time;
  if (!T) return;
  ed.time = null;
  if (T.k) {
    const last = ed.rows[T.k - 1].t, timedBefore = last !== null;
    T.taps.forEach((ms, k) => { ed.rows[k].t = ms; });   // word times move with their line (edLrc)
    // Stopped part way: the lines not tapped move with the last one tapped (keeping their spacing), or, if they had no
    // times, get one every 3 s after it, so every line has a time in order. They can be fixed one by one after.
    let prev = T.taps[T.k - 1];
    const d = timedBefore ? prev - last : 0;
    for (let k = T.k; k < ed.rows.length; k++) {
      const r = ed.rows[k];
      r.t = Math.max(prev + 50, r.t !== null && timedBefore ? r.t + d : prev + 3000);
      prev = r.t;
    }
  }
  ed.mode = 'rows';
  if ($('edDialog').open) {
    edDraw();
    $('edMsg').textContent = done ? `All ${ed.rows.length} lines timed. Check them, then Save.` : T.k ? `${T.k} lines timed. Check them, then Save.` : '';
  }
}

/* ---------- Save, drop, copy ---------- */
function edSave() {
  if (ed.mode === 'text') edFromText();
  const id = ed.item.id;
  const rows = ed.rows.filter((r) => r.t !== null || r.text.trim());
  const timed = rows.filter((r) => r.t !== null).length;
  if (timed && timed < rows.length) { $('edMsg').textContent = 'Some lines have a time and some don’t. Time the lines, or give each line a time.'; return; }
  if (!rows.some((r) => r.text.trim())) { $('edMsg').textContent = 'There are no words to save.'; return; }
  if (JSON.stringify(rows.map((r) => [r.t, r.text])) === ed.orig && !ed.had) { $('edMsg').textContent = 'Nothing changed.'; return; }
  rows.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  // The song's own timing (Earlier/Later) goes into the times, and is then set back to none, so the lines look the same
  // and the saved times fit the song itself (for LRCLIB). Kept in the fix so dropping it brings the timing back.
  const tr = timed ? trackOffset(id) : 0;
  const before = edGet(id);
  const item = ed.item;
  const e = {
    synced: timed ? edLrc(rows, tr) : null, plain: timed ? null : edPlain(rows),
    name: item.name || '', artist: item.artists?.[0]?.name || '', album: item.album?.name || '',
    duration: Math.round((item.duration_ms || 0) / 1000), tr: (before?.tr || 0) + tr, at: Date.now(), sentAt: null,
  };
  edPut(id, e);
  if (tr) { setTrackOffset(id, 0); timingChanged(); }
  edShowNow(id);
  castSendSettings();
  edClose();
  toast('Your fix is saved for this song on this device.', UNDO_MS);
  const undo = document.createElement('button');
  undo.type = 'button'; undo.textContent = 'Undo';
  undo.setAttribute('aria-label', 'Undo, back to the lyrics before the fix');
  undo.addEventListener('click', () => {
    clearTimeout(toastTimer); $('toast').hidden = true;
    edPut(id, before);
    if (tr) { setTrackOffset(id, trackOffset(id) + tr); timingChanged(); }
    edShowNow(id); castSendSettings();
  });
  $('toast').append(' ', undo);
}
function edDrop() {
  const id = ed.item?.id, e = edGet(id);
  if (!e) return;
  edPut(id, null);
  if (e.tr) { setTrackOffset(id, trackOffset(id) + e.tr); timingChanged(); }
  edShowNow(id); castSendSettings();
  edClose();
  toast('Back to LRCLIB’s lyrics for this song.');
}
async function edCopy() {
  const rows = ed.rows.filter((r) => r.t !== null);
  const text = edLrc(rows, trackOffset(ed.item.id), false);   // the song's own timing in, as Save does
  try { await navigator.clipboard.writeText(text); $('edMsg').textContent = 'Copied as an LRC file (line times only).'; }
  catch { $('edMsg').textContent = 'This browser didn’t allow copying.'; }
}

/* ---------- L11: send to LRCLIB ---------- */
function edAskSend() {
  const e = edGet(ed.item?.id);
  if (!e) return;
  ed.mode = 'send';
  edDraw();
  const what = e.synced ? 'timed lyrics' : 'lyrics (no times)';
  $('edSendText').textContent = `Send your ${what} for “${e.name}” by ${e.artist} to LRCLIB? They become public: anyone, and every app that ` +
    'reads LRCLIB, will get them for this song, and you can’t take them back from here. Only send words you have checked. ' +
    'LRCLIB asks your device to do a short sum first, which can take up to a minute.';
  $('edSendStatus').textContent = e.sentAt ? 'You sent a version of this song on ' + new Date(e.sentAt).toLocaleDateString('en-GB') + '.' : '';
  $('edSendGo').disabled = false;
  $('edSendGo').focus();
}
function edStopWorkers() { ed.workers.forEach((w) => w.terminate()); ed.workers = []; }
function edSolve(prefix, target) {
  return new Promise((resolve, reject) => {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    let done = false, tried = 0;
    const timer = setTimeout(() => { if (!done) { done = true; edStopWorkers(); reject(new Error('timeout')); } }, POW_TIMEOUT_MS);
    for (let k = 0; k < n; k++) {
      const w = new Worker('/lyrical/pow.js?v=1');
      w.onmessage = (m) => {
        if (done) return;
        if (m.data.nonce !== undefined) { done = true; clearTimeout(timer); edStopWorkers(); resolve(m.data.nonce); return; }
        tried += 200000;
        $('edSendStatus').textContent = `Working it out… ${Math.round(tried / 1e6 * 10) / 10} million tries so far.`;
      };
      w.onerror = () => { if (!done) { done = true; clearTimeout(timer); edStopWorkers(); reject(new Error('worker')); } };
      w.postMessage({ prefix, target, start: k, step: n });
      ed.workers.push(w);
    }
  });
}
async function edSend() {
  const id = ed.item?.id, e = edGet(id);
  if (!e || ed.sending) return;
  ed.sending = true;
  $('edSendGo').disabled = true;
  const status = $('edSendStatus');
  try {
    status.textContent = 'Asking LRCLIB…';
    const ch = await fetch('https://lrclib.net/api/request-challenge', { method: 'POST' }).then((r) => {
      if (!r.ok) throw Object.assign(new Error('challenge ' + r.status), { status: r.status });
      return r.json();
    });
    if (!ch?.prefix || !ch?.target) throw new Error('challenge');
    status.textContent = 'Working it out…';
    const nonce = await edSolve(ch.prefix, ch.target);
    status.textContent = 'Sending…';
    const L = toLyrics(window.lyricsEdited(id));
    const body = {
      trackName: e.name, artistName: e.artist, albumName: e.album, duration: e.duration,
      plainLyrics: (L.lines || []).map((l) => l.text).filter(Boolean).join('\n'),
      syncedLyrics: L.kind === 'synced' ? L.lines.map((l) => `[${edStamp(l.t)}]${l.text}`).join('\n') : undefined,
    };
    const res = await fetch('https://lrclib.net/api/publish', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Publish-Token': ch.prefix + ':' + nonce }, body: JSON.stringify(body),
    });
    if (res.status !== 201 && !res.ok) {
      let msg = '';
      try { msg = (await res.json())?.message || ''; } catch { /* no body */ }
      throw Object.assign(new Error('publish ' + res.status + (msg ? ': ' + msg : '')), { status: res.status, msg });
    }
    edPut(id, { ...e, sentAt: Date.now() });
    status.textContent = 'Sent. LRCLIB has your version of this song now.';
  } catch (err) {
    noteError('LRCLIB publish', err);
    status.textContent = err.message === 'timeout' ? 'That took too long. Try again on a faster device, or use Copy as LRC.'
      : err.status ? `LRCLIB said no (${err.status}${err.msg ? ': ' + err.msg : ''}).`
        : 'Couldn’t reach LRCLIB from this page (it may not allow sending from a browser). Use Copy as LRC to send it another way.';
    $('edSendGo').disabled = false;
  }
  ed.sending = false;
}

/* ---------- Markup ---------- */
const ED_CSS = `
  #edDialog {
    width: min(720px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0;
    border-radius: var(--site-radius-card); background: var(--site-bg); color: var(--site-ink); overflow: hidden; cursor: default;
    box-shadow: 0 0 0 1px var(--site-line-2), 0 24px 64px color-mix(in srgb, var(--site-ink) 30%, transparent);
  }
  #edDialog::backdrop { background: color-mix(in srgb, var(--site-ink) 62%, transparent); }
  #edDialog .pick { height: calc(100dvh - 32px); }
  #edDialog [hidden] { display: none !important; }
  .ed-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 10px 20px; display: flex; flex-direction: column; gap: 10px; }
  .ed-body > p { margin: 0; }
  #edRows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .ed-row { display: flex; gap: 8px; align-items: center; padding: 2px; border-radius: var(--site-radius-panel); }
  .ed-row[aria-current] { background: var(--site-panel); box-shadow: inset 0 0 0 2px var(--site-lead); }
  .ed-t {
    flex: none; width: 84px; min-height: 44px; padding: 0 8px; border-radius: var(--site-radius-pill); font-variant-numeric: tabular-nums;
    background: transparent; color: var(--site-ink); font-weight: 600; font-size: 15px; box-shadow: inset 0 0 0 1px var(--site-line-strong);
  }
  .ed-t[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .ed-x, #edArea {
    flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 0 12px; font: inherit; font-size: 16px; color: var(--site-ink);
    background: var(--site-bg); border: 0; border-radius: var(--site-radius-chip); box-shadow: inset 0 0 0 1px var(--site-line);
  }
  #edArea { min-height: 50dvh; padding: 10px 12px; line-height: 1.5; resize: vertical; font-variant-numeric: tabular-nums; }
  .ed-x:focus-visible, #edArea:focus-visible, .ed-t:focus-visible, .ed-bar button:focus-visible, #edTime button:focus-visible, #edSend button:focus-visible {
    outline: 2px solid var(--site-lead-ink); outline-offset: 1px;
  }
  .ed-bar { flex: none; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; padding: 10px 20px; border-top: 1px solid var(--site-line); }
  .ed-bar button {
    min-height: 48px; padding: 0 16px; background: transparent; color: var(--site-ink); box-shadow: inset 0 0 0 1px var(--site-ink); font-weight: 500;
  }
  .ed-bar button.go { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .ed-bar button:disabled, #edTime button:disabled, #edSend button:disabled { opacity: 0.45; cursor: default; }
  #edSel { flex: 1 1 100%; margin: 0; font-size: 14px; color: var(--site-muted); }
  #edMsg { margin: 0; flex: 1 1 100%; font-size: 14px; color: var(--site-ink-2); min-height: 0; }
  #edMsg:empty { display: none; }
  #edTime { display: flex; flex-direction: column; gap: 12px; text-align: center; padding: 8px 0; }
  #edTime .ed-tl { margin: 0; overflow-wrap: anywhere; }
  #edTPrev, #edTNext { color: var(--site-muted); font-size: 16px; min-height: 1.3em; }
  #edTCur { font-size: clamp(22px, 4.5vw, 34px); font-weight: 700; line-height: 1.2; min-height: 2.4em; display: grid; place-items: center; }
  #edNext { min-height: 96px; font-size: 22px; font-weight: 700; background: var(--site-ink); color: var(--site-bg); border-radius: var(--site-radius-card); }
  #edTime .row, #edSend .row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
  #edTime .row button, #edSend .row button {
    min-height: 48px; padding: 0 16px; background: transparent; color: var(--site-ink); box-shadow: inset 0 0 0 1px var(--site-ink); font-weight: 500;
  }
  #edSend .row button.go { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  #edTCount, #edTWarn, #edSendStatus { margin: 0; font-size: 14px; color: var(--site-ink-2); }
  @media (max-width: 600px) {
    #edDialog { width: 100vw; max-height: 100dvh; height: 100dvh; border-radius: 0; }
    #edDialog .pick { height: 100dvh; max-height: 100dvh; }
    .ed-t { width: 74px; font-size: 14px; }
    .ed-bar button { padding: 0 12px; flex: 1 1 auto; }
  }
  html.tv #edDialog { display: none !important; }
`;

function edSetup() {
  const style = document.createElement('style');
  style.textContent = ED_CSS;
  document.head.append(style);

  // Up next: "Fix lyrics" beside Other versions and Share lines
  const acts = document.querySelector('#songSheet .q-acts') || $('btnShareLines')?.parentElement;
  if (acts) {
    const b = document.createElement('button');
    b.id = 'btnEditLyrics'; b.type = 'button'; b.className = 'small share-open'; b.hidden = true;
    b.setAttribute('aria-haspopup', 'dialog'); b.textContent = 'Fix lyrics';
    acts.prepend(b);
    b.addEventListener('click', (e) => { e.stopPropagation(); edOpen(); });
  }

  const d = document.createElement('dialog');
  d.id = 'edDialog'; d.setAttribute('aria-labelledby', 'edTitle');
  // Fixed markup only: the song's words go in as text (edDrawRows, textContent and input values).
  d.innerHTML = '<div class="pick">' +
    '<header><div class="sheet-title"><h2 id="edTitle">Fix lyrics</h2><p class="summary" id="edSong"></p></div>' +
    '<button id="edClose" type="button">Close</button></header>' +
    '<div class="ed-body"><p id="edNote" class="q-note"></p>' +
    '<ol id="edRows"></ol>' +
    '<label for="edArea" class="sr" id="edAreaLabel">Lyrics as text</label><textarea id="edArea" spellcheck="true" autocomplete="off" hidden></textarea>' +
    '<div id="edTime" hidden><p id="edTCount" aria-live="polite"></p><p id="edTPrev" class="ed-tl"></p><p id="edTCur" class="ed-tl" aria-live="polite"></p>' +
    '<p id="edTNext" class="ed-tl"></p><button id="edNext" type="button">Next line</button><p id="edTWarn"></p>' +
    '<div class="row"><button id="edUndoTap" type="button">Undo tap</button><button id="edFromStart" type="button">Play from the start</button>' +
    '<button id="edStopTime" type="button">Stop timing</button></div></div>' +
    '<div id="edSend" hidden><p id="edSendText"></p><div class="row"><button id="edSendGo" class="go" type="button">Send to LRCLIB</button>' +
    '<button id="edSendBack" type="button">Back</button></div><p id="edSendStatus" aria-live="polite"></p></div>' +
    '</div>' +
    '<div class="ed-bar" id="edTools" role="group" aria-label="Picked line"><p id="edSel" aria-live="polite"></p>' +
    '<button id="edEarlier" type="button">0.1 s earlier</button><button id="edSetNow" type="button">Set to now</button>' +
    '<button id="edLater" type="button">0.1 s later</button><button id="edAdd" type="button">Add line</button><button id="edDel" type="button">Delete line</button></div>' +
    '<div class="ed-bar" id="edFoot"><p id="edMsg" aria-live="polite"></p><button id="edSave" class="go" type="button">Save</button>' +
    '<button id="edTimeBtn" type="button">Time the lines</button><button id="edAsText" type="button">Edit as text</button>' +
    '<button id="edCopy" type="button">Copy as LRC</button><button id="edPublish" type="button">Send to LRCLIB…</button>' +
    '<button id="edDrop" type="button">Use LRCLIB’s version</button></div></div>';
  document.body.append(d);
  d.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === d) { edClose(); return; }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('ed-t')) { edPick(Number(b.dataset.k)); return; }
    ({
      edClose, edEarlier: () => edMoveSel(-ED_STEP_MS), edLater: () => edMoveSel(ED_STEP_MS), edSetNow, edAdd: edAddLine, edDel: edDelLine,
      edSave, edTimeBtn: edStartTiming, edCopy, edPublish: edAskSend, edDrop,
      edAsText: () => { if (ed.mode === 'text') { edFromText(); ed.mode = 'rows'; } else ed.mode = 'text'; edDraw(); },
      edNext: edTap, edUndoTap, edFromStart: edPlayFromStart, edStopTime: () => edStopTiming(false),
      edSendGo: edSend, edSendBack: () => { edStopWorkers(); ed.sending = false; ed.mode = 'rows'; edDraw(); },
    }[b.id] || (() => {}))();
  });
  d.addEventListener('keydown', (e) => e.stopPropagation());   // typing here never reaches Lyrical's own keys
  d.addEventListener('focusin', (e) => { const x = e.target.closest?.('.ed-x'); if (x) edPick(Number(x.dataset.k)); });
  d.addEventListener('input', (e) => {
    const x = e.target.closest?.('.ed-x');
    if (x && ed.rows[Number(x.dataset.k)]) ed.rows[Number(x.dataset.k)].text = x.value.replace(/\s+/g, ' ').replace(/^ /, '');
  });
  d.addEventListener('close', () => { edStopWorkers(); ed.sending = false; ed.time = null; });

  // Keep the button in step with the song (Up next open)
  let key = '';
  renderHooks.push(() => {
    const b = $('btnEditLyrics');
    if (!b || !songOpen()) return;
    const L = player.lyrics, k = [player.trackId, L.kind].join('|');
    if (k === key) return;
    key = k;
    b.hidden = TV || !player.trackId || L.kind === 'loading' || L.kind === 'instrumental';
    b.textContent = L.kind === 'none' ? 'Add lyrics' : 'Fix lyrics';
  });
  // Timing: the line count and the Next button follow play and pause
  renderHooks.push(() => { if (ed.mode === 'time' && ed.time && $('edDialog').open) { const p = player.playing + '|' + player.trackId; if (p !== ed.tkey) { ed.tkey = p; edDrawTime(); } } });
}
edSetup();

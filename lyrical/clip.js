/* Lyrical: animated lyric clips (20 Dec 2026, backlog C2). Share lines > "Make a clip" records the card as a short
   video (5 to 15 seconds): the card's background and credit first, then each line written in from the left at the
   pace it is sung (the song's own line times, or 2 seconds a line without them), then a pause on the whole card.
   Share clip (the phone's share sheet, where it takes videos) or Save clip.
   - No sound: the song's audio can't be put in a file (rights). Stories apps can add the song themselves.
   - The frames are the lyric card itself (share.js's drawCard, in the style's colours, fonts, shapes and the card shape
     picked), so a clip looks exactly like the image. What is revealed is found by comparing the card with the same
     card drawn without its lines, so every style's shapes (notes, balloons, tape, paper) come in with their words.
   - MP4 (H.264) where the browser records it (Chrome on Android and computers since 2024), else WebM, which some apps
     (Instagram among them) may not take: the status line says which it made.
   - Recorded in real time, so Lyrical must stay on screen while it records; it stops if the page is hidden.
   Reads share.js's window.lyricCard and lyrical.js's page globals (player, noMotion, store, $, TV). */
(() => {
  'use strict';
  if (typeof TV === 'undefined' || TV || !window.lyricCard || typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return;

  const CLIP_FPS = 30, CLIP_MIN_S = 5, CLIP_MAX_S = 15, CLIP_LEAD_S = 0.6, CLIP_HOLD_S = 2, CLIP_LINE_S = 2;
  const CLIP_TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4D0028', 'video/mp4;codecs=avc1.42E028', 'video/mp4',
    'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const clip = { busy: false, blob: null, ext: '', stop: null, gen: 0 };
  const card = window.lyricCard, S = card.state;
  const typeNow = () => CLIP_TYPES.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || '';

  /* Each picked line's time on screen: its own (from the song's times, 1.2 to 4 s), scaled so the clip is 5 to 15 s. */
  function lineTimes(n) {
    const L = player.lyrics, picked = S.lines.slice(S.a, S.b + 1);
    let each = picked.map(() => CLIP_LINE_S);
    if (L?.kind === 'synced') {
      each = picked.map((l) => {
        const t = L.lines[l.i]?.t, next = L.lines.slice(l.i + 1).find((x) => x.t > t)?.t;
        return Number.isFinite(t) && Number.isFinite(next) ? Math.min(4, Math.max(1.2, (next - t) / 1000)) : CLIP_LINE_S;
      });
    }
    let total = each.reduce((a, b) => a + b, 0);
    const room = [CLIP_MIN_S - CLIP_LEAD_S - CLIP_HOLD_S, CLIP_MAX_S - CLIP_LEAD_S - CLIP_HOLD_S];
    const k = total < room[0] ? room[0] / total : total > room[1] ? room[1] / total : 1;
    each = each.map((x) => x * k); total *= k;
    return { total, n };
  }
  /* Where the card's lines are: rows (and their left and right ends) where the card differs from the same card
     drawn with no lines. Rows closer than a fifth of a line height join into one band. */
  function bands(full, bare) {
    const W = full.width, H = full.height;
    const a = full.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const b = bare.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    const rows = [];
    for (let y = 0; y < H; y++) {
      let l = -1, r = -1;
      for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) { if (l < 0) l = x; r = x; }
      }
      rows.push(l < 0 ? null : [l, r]);
    }
    const out = [];
    let cur = null, gap = 0;
    for (let y = 0; y < H; y++) {
      const row = rows[y];
      if (row) {
        if (cur && gap <= 14) { cur.b = y; cur.l = Math.min(cur.l, row[0]); cur.r = Math.max(cur.r, row[1]); }
        else { cur = { t: y, b: y, l: row[0], r: row[1] }; out.push(cur); }
        gap = 0;
      } else gap++;
    }
    return out.filter((x) => x.b - x.t >= 3).map((x) => ({ t: Math.max(0, x.t - 4), h: Math.min(H, x.b + 5) - Math.max(0, x.t - 4), l: Math.max(0, x.l - 6), r: Math.min(W, x.r + 8) }));
  }
  /* One frame at time s (seconds): the bare card, then each band revealed from the left as its turn comes, with a
     soft 48 px edge. */
  function frame(x, full, bare, list, s, revealS) {
    x.drawImage(bare, 0, 0);
    const widths = list.map((b) => b.r - b.l), sum = widths.reduce((a, b) => a + b, 0) || 1;
    let at = CLIP_LEAD_S;
    list.forEach((b, k) => {
      const dur = (revealS * widths[k]) / sum;
      const p = Math.max(0, Math.min(1, (s - at) / dur));
      at += dur;
      if (p <= 0) return;
      const edge = 48, span = b.r - b.l, xEnd = b.l + (span + edge) * p;
      const solid = Math.min(b.r, xEnd - edge);
      if (solid > b.l) x.drawImage(full, b.l, b.t, solid - b.l, b.h, b.l, b.t, solid - b.l, b.h);
      if (p < 1) for (let j = 0; j < 4; j++) {
        const x0 = Math.max(b.l, xEnd - edge + j * 12), w = Math.min(12, b.r - x0);
        if (w <= 0) continue;
        x.globalAlpha = 0.8 - j * 0.2;
        x.drawImage(full, x0, b.t, w, b.h, x0, b.t, w, b.h);
        x.globalAlpha = 1;
      }
    });
  }

  async function makeClip() {
    if (clip.busy || S.a < 0) return;
    const type = typeNow();
    if (!type) { say('This browser can’t record video.'); return; }
    clip.busy = true; clip.blob = null; const gen = ++clip.gen;
    mark();
    const spec = { lines: S.lines.slice(S.a, S.b + 1).map((l) => l.text), title: S.title, artist: S.artist, cover: S.cover, format: S.format };
    try {
      await card.fontsReady(spec);
      const full = document.createElement('canvas'), bare = document.createElement('canvas'), out = document.createElement('canvas');
      card.draw(full, spec);
      card.draw(bare, { ...spec, lines: [] });
      out.width = full.width; out.height = full.height;
      const list = bands(full, bare);
      if (!list.length) throw new Error('Nothing to animate on this card.');
      const { total: revealS } = lineTimes(spec.lines.length);
      const length = CLIP_LEAD_S + revealS + CLIP_HOLD_S;
      const x = out.getContext('2d');
      frame(x, full, bare, list, 0, revealS);
      const stream = out.captureStream(CLIP_FPS);
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6000000 });
      const parts = [];
      rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
      const done = new Promise((res, rej) => { rec.onstop = res; rec.onerror = (e) => rej(e.error || new Error('The recording failed.')); });
      const shown = $('shareCanvas'), mirror = !noMotion();
      let stopped = '';
      clip.stop = (why) => { stopped = why; if (rec.state !== 'inactive') rec.stop(); };
      const onHide = () => { if (document.hidden) clip.stop('Recording stopped: Lyrical went into the background. Try again and keep it on screen.'); };
      document.addEventListener('visibilitychange', onHide);
      rec.start(1000);
      const t0 = performance.now();
      await new Promise((res) => {
        const step = () => {
          if (rec.state === 'inactive') { res(); return; }
          const s = (performance.now() - t0) / 1000;
          frame(x, full, bare, list, s, revealS);
          if (mirror && shown) shown.getContext('2d').drawImage(out, 0, 0, shown.width, shown.height);
          say(`Recording… ${Math.min(Math.ceil(s), Math.ceil(length))} s of ${Math.ceil(length)} s. Keep Lyrical on screen.`);
          if (s >= length) { rec.stop(); res(); return; }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      await done;
      document.removeEventListener('visibilitychange', onHide);
      stream.getTracks().forEach((t) => t.stop());
      if (gen !== clip.gen) return;
      if (stopped) { say(stopped); return; }
      clip.blob = new Blob(parts, { type: type.split(';')[0] });
      clip.ext = type.startsWith('video/mp4') ? 'mp4' : 'webm';
      const mb = (clip.blob.size / 1048576).toFixed(1);
      say(clip.ext === 'mp4' ? `Clip ready: ${Math.round(length)} s, MP4, ${mb} MB, no sound.`
        : `Clip ready: ${Math.round(length)} s, WebM, ${mb} MB, no sound. Some apps (Instagram among them) may not take WebM.`);
    } catch (err) {
      if (gen === clip.gen) say('Could not make the clip: ' + (err?.message || 'unknown error') + '.');
    } finally {
      if (gen === clip.gen) { clip.busy = false; clip.stop = null; mark(); }
      card.redraw?.();
    }
  }
  function fileName() {
    const slug = (s) => (s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    return [slug(S.artist), slug(S.title), 'lyrics', 'clip'].filter(Boolean).join('-') + (S.format === 'story' ? '-story' : '') + '.' + clip.ext;
  }
  async function shareClip() {
    if (!clip.blob) return;
    const file = new File([clip.blob], fileName(), { type: clip.blob.type });
    try {
      if (!navigator.canShare?.({ files: [file] })) { saveClip(); return; }
      await navigator.share({ files: [file], title: `${S.title}${S.artist ? ', ' + S.artist : ''}` });
      say('Shared.');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      say('Could not share the clip. Use Save clip instead.');
    }
  }
  function saveClip() {
    if (!clip.blob) return;
    const url = URL.createObjectURL(clip.blob);
    const a = document.createElement('a');
    a.href = url; a.download = fileName(); a.hidden = true;
    $('shareDialog').appendChild(a);   // inside the dialog: everything outside a modal dialog is inert
    a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say(`Saved as ${a.download}.`);
  }
  const say = (t) => { $('clipStatus').textContent = t; };
  function mark() {
    const none = $('btnShareSave').disabled;
    $('btnClip').disabled = none || clip.busy;
    $('btnClip').textContent = clip.busy ? 'Recording…' : clip.blob ? 'Make it again' : 'Make a clip';
    $('btnClipStop').hidden = !clip.busy;
    $('btnClipShare').hidden = !clip.blob || clip.busy;
    $('btnClipSave').hidden = !clip.blob || clip.busy;
  }

  const CLIP_CSS = `
    .share-clip { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .share-clip button { flex: 1 1 0; min-width: 120px; min-height: 48px; background: transparent; color: var(--site-ink); box-shadow: inset 0 0 0 1px var(--site-ink); }
    .share-clip button:disabled { opacity: 0.45; cursor: default; }
    .share-clip button[hidden] { display: none; }
    .share-clip button:focus-visible { outline: 2px solid var(--site-lead-ink); outline-offset: 2px; }
    .share-clip p { flex: 1 1 100%; margin: 0; font-size: var(--site-t-sm); }
    .share-clip p:empty { display: none; }
  `;
  const css = document.createElement('style'); css.textContent = CLIP_CSS; document.head.append(css);
  const row = document.createElement('div');
  row.className = 'share-clip';
  row.innerHTML = '<button id="btnClip" type="button">Make a clip</button><button id="btnClipStop" type="button" hidden>Stop</button>' +
    '<button id="btnClipShare" type="button" hidden>Share clip</button><button id="btnClipSave" type="button" hidden>Save clip</button>' +
    '<p id="clipStatus" role="status"></p>';
  const after = $('btnShareCopy')?.closest('.share-more') || $('btnShareSave').closest('.share-actions');
  after.after(row);
  $('btnClip').addEventListener('click', makeClip);
  $('btnClipStop').addEventListener('click', () => clip.stop?.('Stopped. Nothing was kept.'));
  $('btnClipShare').addEventListener('click', shareClip);
  $('btnClipSave').addEventListener('click', saveClip);
  new MutationObserver(mark).observe($('btnShareSave'), { attributes: true, attributeFilter: ['disabled'] });
  // A new pick or card shape makes the clip out of date; closing the dialog stops a recording and drops the clip.
  const stale = () => { if (clip.busy) return; if (clip.blob) { clip.blob = null; say(''); } mark(); };
  $('shareLines').addEventListener('click', stale);
  $('shareDialog').querySelectorAll('[data-card-format]').forEach((b) => b.addEventListener('click', stale));
  $('shareDialog').addEventListener('close', () => { clip.gen++; clip.stop?.(''); clip.busy = false; clip.blob = null; say(''); mark(); });
  mark();
  window.lyricClip = { make: makeClip, state: clip, bands, frame, lineTimes, typeNow };   // for tests
})();

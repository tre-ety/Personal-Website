/* Lyrical: hand over by QR (20 Dec 2026, backlog D3).
   A new screen (a laptop, a TV's web browser, a borrowed tablet) signs in from the phone where Lyrical is set up:
   - New screen: the set-up page's "Sign in with my phone" shows a QR code and a check code (such as 4F7K-2QX9). The
     QR holds only /lyrical/#hand=<public key>: a P-256 key made for this one hand-over, whose private half never
     leaves the screen's memory. The screen asks the music Worker every 2.5 s for its box (code = the first 22
     characters of the key's SHA-256), for at most 10 minutes.
   - Phone: the camera opens that link; Lyrical shows the check code and asks first. On yes, it goes to Spotify for a
     separate sign-in for that screen (as it does for the TV, so the two never share a refresh token that Spotify
     rotates), then locks the sign-in, the Lyrical key and this phone's settings (the Backup list, less usage counts
     and Wrapped) with a key only the new screen can work out (ECDH + HKDF + AES-GCM) and leaves the box with the Worker
     (POST /lyrical/hand, which needs the Lyrical key). The phone's own sign-in is not touched.
   - The Worker hands the box over once and deletes it, or drops it after 10 minutes. It never sees the sign-in: the
     QR, the address and the Worker hold nothing that opens the box, so a photo of the QR is not enough either.
   - Needs the Lyrical key on the phone (the #statskey link), and the Worker's /lyrical/hand route.
*/
(() => {
  'use strict';
  if (TV) return;
  const API = 'https://music.jiomiguelong.uk/lyrical/hand';
  const PRE = 'lyricsScreen.';
  const STATS_KEY = PRE + 'statsKey';
  const PEND = PRE + 'handOver';   // sessionStorage, phone: { pub, at } while it signs in for the other screen
  const TOKENS = PRE + 'handTokens';   // sessionStorage, phone: that sign-in, from the return from Spotify
  const FAILED = PRE + 'handFailed';   // sessionStorage, phone: why that sign-in failed
  const NOT_SENT = new Set([PRE + 'usage', PRE + 'wrapped']);   // counted per device
  const BOX_MAX = 200 * 1024;   // characters of settings and sign-in before locking
  const DROP_FIRST = ['edits', 'savedLines', 'lyricsPicks', 'styleRules', 'trackOffsets'].map((k) => PRE + k);
  const POLL_MS = 2500, LIFE_MS = 10 * 60 * 1000;
  const PUB = /^[A-Za-z0-9_-]{87}$/;   // an uncompressed P-256 public key, base64url
  const INFO = new TextEncoder().encode('Lyrical hand-over 1');

  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* storage unavailable */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* storage unavailable */ } },
  };
  const b64u = (buf) => base64Url(buf);
  function unb64u(s) {
    const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    return Uint8Array.from(t, (c) => c.charCodeAt(0));
  }
  async function codeOf(pubRaw) { return b64u(await crypto.subtle.digest('SHA-256', pubRaw)).slice(0, 22); }
  // A check code both screens show, from the same key: 8 letters and digits that can't be mixed up, as 4F7K-2QX9.
  async function checkOf(pubRaw) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', pubRaw));
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const s = Array.from(h.slice(16, 24), (b) => A[b % 32]).join('');
    return s.slice(0, 4) + '-' + s.slice(4);
  }
  async function boxKey(priv, pub, salt, use) {
    const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
    const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
  }
  const importPub = (raw) => crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  const canHand = () => !!(window.crypto && crypto.subtle && window.isSecureContext);

  /* ---------- The dialog both sides use ---------- */
  const d = document.createElement('dialog');
  d.id = 'hoDialog'; d.setAttribute('aria-labelledby', 'hoTitle');
  d.innerHTML = '<div class="ho-body"><h2 id="hoTitle"></h2><canvas id="hoQr" role="img" hidden></canvas>' +
    '<p id="hoCheck" class="ho-check" hidden></p><p id="hoText"></p><p id="hoMsg" class="hint" aria-live="polite"></p>' +
    '<div class="ho-acts"><button id="hoGo" class="set-plain" type="button" hidden></button>' +
    '<button id="hoClose" class="set-plain" type="button">Cancel</button></div></div>';
  document.body.append(d);
  const css = document.createElement('style');
  css.textContent = `
  #hoDialog { max-width: min(420px, calc(100vw - 32px)); padding: 0; border: 0; border-radius: var(--site-radius-lg, 16px);
    background: var(--site-bg); color: var(--site-ink); box-shadow: var(--site-shadow-lg, 0 20px 60px rgba(0,0,0,.35)); }
  #hoDialog::backdrop { background: rgba(0, 0, 0, .55); }
  .ho-body { display: grid; gap: 12px; padding: 22px; }
  .ho-body h2 { margin: 0; font-size: 22px; line-height: 1.2; }
  .ho-body p { margin: 0; line-height: 1.45; }
  #hoQr { width: min(264px, 70vw); height: auto; aspect-ratio: 1; justify-self: center; image-rendering: pixelated; border-radius: 8px; }
  #hoQr[hidden], #hoCheck[hidden], #hoGo[hidden] { display: none; }
  .ho-check { justify-self: center; font: 700 26px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: .08em; }
  .ho-acts { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
  .ho-acts button { min-height: 48px; }
  #btnHandOver { margin-top: 0; }
  `;
  document.head.append(css);
  const ui = { mode: '', timer: 0, until: 0, priv: null, code: '', stop: false };
  const text = (id, s) => { $(id).textContent = s; };
  function close() {
    ui.stop = true; clearTimeout(ui.timer); ui.priv = null;
    if (d.open) d.close();
  }
  $('hoClose').addEventListener('click', close);
  d.addEventListener('close', () => { ui.stop = true; clearTimeout(ui.timer); ui.priv = null; });
  d.addEventListener('keydown', (e) => e.stopPropagation());
  d.addEventListener('click', (e) => e.stopPropagation());
  $('hoGo').addEventListener('click', () => { if (ui.mode === 'phone') phoneGo(); else if (ui.mode === 'expired') newScreen(); });

  /* ---------- New screen ---------- */
  let qrLoading = null;
  function loadQr() {
    if (window.QR) return Promise.resolve();
    if (!qrLoading) {
      qrLoading = new Promise((ok, fail) => {
        const s = document.createElement('script');
        s.src = '/lyrical/qr.js?v=1';
        s.addEventListener('load', ok); s.addEventListener('error', () => { qrLoading = null; fail(new Error('qr.js')); });
        document.head.append(s);
      });
    }
    return qrLoading;
  }
  async function newScreen() {
    ui.mode = 'screen'; ui.stop = false; clearTimeout(ui.timer);
    text('hoTitle', 'Sign in with your phone');
    text('hoText', 'Scan this with the camera on the phone where Lyrical is set up, then check the phone shows the same code. It works once, for 10 minutes.');
    text('hoMsg', ''); $('hoGo').hidden = true; text('hoClose', 'Cancel');
    $('hoQr').hidden = true; $('hoCheck').hidden = true;
    if (!d.open) d.showModal();
    try {
      await loadQr();
      const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
      const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
      ui.priv = pair.privateKey;
      ui.code = await codeOf(raw);
      const link = location.origin + pagePath() + '#hand=' + b64u(raw);
      window.QR.draw($('hoQr'), link, 6);
      $('hoQr').setAttribute('aria-label', 'QR code that opens Lyrical on your phone to sign this screen in');
      $('hoQr').hidden = false;
      text('hoCheck', await checkOf(raw)); $('hoCheck').hidden = false;
      ui.until = Date.now() + LIFE_MS;
      poll();
    } catch (err) {
      noteError('Hand-over', err);
      text('hoMsg', 'Couldn’t make a code on this screen. Sign in with Connect Spotify instead.');
    }
  }
  async function poll() {
    if (ui.stop || ui.mode !== 'screen') return;
    if (Date.now() > ui.until) {
      ui.mode = 'expired'; $('hoQr').hidden = true; $('hoCheck').hidden = true;
      text('hoText', 'This code has run out.'); text('hoGo', 'Make a new code'); $('hoGo').hidden = false; text('hoMsg', '');
      return;
    }
    let next = POLL_MS;
    try {
      const res = await fetch(API + '?c=' + encodeURIComponent(ui.code), { credentials: 'omit', cache: 'no-store' });
      if (res.status === 404) { text('hoMsg', 'Your music server doesn’t have hand-over yet. Use Connect Spotify for now.'); return; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const got = await res.json();
      if (got && typeof got.box === 'string' && typeof got.pub === 'string') { await open(got); return; }
      text('hoMsg', 'Waiting for your phone…');
    } catch (err) {
      noteError('Hand-over', err);
      text('hoMsg', 'Can’t reach your music server. Still trying…');
      next = POLL_MS * 2;
    }
    if (!ui.stop) ui.timer = setTimeout(poll, next);
  }
  async function open(got) {
    try {
      if (!PUB.test(got.pub) || !/^[A-Za-z0-9_-]+$/.test(got.box)) throw new Error('bad box');
      const box = unb64u(got.box), key = await boxKey(ui.priv, await importPub(unb64u(got.pub)), unb64u(ui.code), 'decrypt');
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12) }, key, box.slice(12));
      const p = JSON.parse(new TextDecoder().decode(plain));
      take(p);
      text('hoMsg', 'Signed in. Starting Lyrical…');
      setTimeout(() => location.replace(pagePath()), 700);
    } catch (err) {
      noteError('Hand-over', err);
      ui.mode = 'expired';
      text('hoText', 'That didn’t work: the box from your phone couldn’t be opened here.'); text('hoMsg', '');
      $('hoQr').hidden = true; $('hoCheck').hidden = true; text('hoGo', 'Make a new code'); $('hoGo').hidden = false;
    }
  }
  // What came from the phone, checked as a backup file is: only known settings, only text.
  function take(p) {
    if (!p || p.app !== 'Lyrical' || p.kind !== 'hand' || p.v !== 1) throw new Error('not a hand-over');
    const t = p.tokens;
    if (!t || typeof t.refresh !== 'string' || typeof t.access !== 'string' || !t.refresh || t.refresh.length > 2000) throw new Error('no sign-in');
    if (typeof p.clientId === 'string' && /^[0-9a-f]{32}$/i.test(p.clientId) && p.clientId !== DEFAULT_CLIENT_ID) store.set(KEY.clientId, p.clientId);
    if (p.settings && typeof p.settings === 'object') {
      for (const [k, v] of Object.entries(p.settings)) {
        if (BACKUP_KEYS.includes(k) && !NOT_SENT.has(k) && typeof v === 'string' && v.length < 1000000) store.set(k, v);
      }
    }
    if (typeof p.statsKey === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(p.statsKey)) store.set(STATS_KEY, p.statsKey);
    if (p.sync === true) store.set(PRE + 'sync', 'on');
    store.set(KEY.tokens, JSON.stringify({
      access: t.access, refresh: t.refresh, expiresAt: Number(t.expiresAt) || 0,
      scope: typeof t.scope === 'string' ? t.scope.slice(0, 1000) : '', savedAt: Date.now(),
    }));
  }

  /* ---------- Phone ---------- */
  function phoneAsk(pub) {
    ui.mode = 'phone'; ui.stop = false;
    text('hoTitle', 'Sign in the other screen?');
    $('hoQr').hidden = true;
    $('hoCheck').hidden = false; text('hoCheck', '…');
    checkOf(unb64u(pub)).then((c) => text('hoCheck', c), () => {});
    text('hoClose', 'Cancel'); text('hoMsg', '');
    if (!store.get(STATS_KEY)) {
      text('hoText', 'This phone needs your Lyrical key first: open the #statskey link from your notes once on this phone, then scan the code again.');
      $('hoGo').hidden = true;
    } else {
      text('hoText', 'The screen showing this code will be signed in to Spotify as you, with your Lyrical styles and settings. Only go on if that screen is in front of you. Spotify may ask you to agree once more.');
      text('hoGo', 'Sign in that screen'); $('hoGo').hidden = false;
    }
    if (!d.open) d.showModal();
  }
  function phoneGo() {
    const pend = ss.get(PEND);
    if (!pend) { close(); return; }
    text('hoMsg', 'Going to Spotify…'); $('hoGo').disabled = true;
    startSignIn('qr').catch((err) => { $('hoGo').disabled = false; text('hoMsg', 'Couldn’t start the sign-in: ' + err.message); });
  }
  // Back from Spotify with the other screen's sign-in (lyrical.js keeps it in this tab's session storage).
  async function phoneSend() {
    const raw = ss.get(TOKENS), failed = ss.get(FAILED), pendRaw = ss.get(PEND);
    ss.del(TOKENS); ss.del(FAILED);
    if (!raw && !failed) return;
    ss.del(PEND);
    if (failed) { toast('The other screen wasn’t signed in: ' + failed, 6000); return; }
    let pend = null, tokens = null;
    try { pend = JSON.parse(pendRaw); tokens = JSON.parse(raw); } catch { /* checked below */ }
    if (!pend || !PUB.test(pend.pub || '') || !tokens?.refresh) { toast('The other screen wasn’t signed in. Scan its code again.', 6000); return; }
    if (Date.now() - (Number(pend.at) || 0) > LIFE_MS) { toast('That screen’s code has run out. Make a new one there and scan it again.', 6000); return; }
    const key = store.get(STATS_KEY);
    if (!key) { toast('This phone needs your Lyrical key before it can sign in another screen.', 6000); return; }
    try {
      const theirsRaw = unb64u(pend.pub);
      const code = await codeOf(theirsRaw);
      const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
      const aes = await boxKey(mine.privateKey, await importPub(theirsRaw), unb64u(code), 'encrypt');
      const settings = {}, left = [];
      for (const k of BACKUP_KEYS) { const v = store.get(k); if (v !== null && !NOT_SENT.has(k)) settings[k] = v; }
      const body = () => JSON.stringify({ app: 'Lyrical', kind: 'hand', v: 1, clientId: clientId(), tokens, statsKey: key,
        sync: store.get(PRE + 'sync') === 'on', settings });
      let plain = body();
      for (const k of DROP_FIRST) {
        if (plain.length <= BOX_MAX) break;
        if (k in settings) { delete settings[k]; left.push(k.slice(PRE.length)); plain = body(); }
      }
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(plain)));
      const box = new Uint8Array(12 + ct.length); box.set(iv); box.set(ct, 12);
      const res = await fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, credentials: 'omit',
        body: JSON.stringify({ key, code, box: b64u(box), pub: b64u(await crypto.subtle.exportKey('raw', mine.publicKey)) }),
      });
      if (res.ok) toast('Sent. The other screen signs in within a few seconds.' + (left.length ? ' Too big to copy: ' + left.join(', ') + '.' : ''), 6000);
      else toast({ 404: 'Your music server doesn’t have hand-over yet.', 403: 'Your music server didn’t take this phone’s key.',
        409: 'That screen already has a sign-in waiting.', 413: 'Your settings are too big to send.' }[res.status] || 'Your music server had a problem. Try again.', 6000);
    } catch (err) {
      noteError('Hand-over', err);
      toast('Couldn’t reach your music server. Scan the code again in a moment.', 6000);
    }
  }
  window.hoAfterSignIn = phoneSend;

  // The link from the QR: #hand=<the screen's public key>. Kept for this tab only, then taken off the address.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has('hand')) {
    const pub = (hash.get('hand') || '').trim();
    hash.delete('hand');
    history.replaceState(null, '', pagePath() + location.search + (hash.toString() ? '#' + hash : ''));
    if (PUB.test(pub) && canHand()) {
      ss.set(PEND, JSON.stringify({ pub, at: Date.now() }));
      setTimeout(() => phoneAsk(pub), 300);
    } else if (PUB.test(pub)) {
      setTimeout(() => toast('This browser can’t do the hand-over. Open the link in Chrome.', 6000), 300);
    }
  }
  phoneSend();

  // Set-up page: the way in for a new screen.
  const acts = document.querySelector('#setup .actions');
  if (acts && canHand()) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'btnHandOver'; b.className = 'secondary'; b.textContent = 'Sign in with my phone';
    acts.append(b);
    b.addEventListener('click', () => newScreen());
  }
  window.hoNewScreen = newScreen;   // for tests
})();

/* Lyrical: floating window (20 Dec 2026, backlog D2). On a computer, in a browser with Document Picture-in-Picture
   (Chrome and Edge 116+, Firefox 151+ on desktop; not Safari, not Chrome for Android), Settings > Floating window >
   "Pop out the lyrics" (or the P key) opens a small window that stays on top of every other window: the song, the
   current line large and the next one smaller, in the style's colours and font, with previous, play or pause and next.
   - It is a plain two-line view, not the style itself: the styles' layouts and movement need the full lyrics area.
   - The window keeps time by itself, so it carries on while Lyrical's tab is in the background: the page stops
     drawing and asking Spotify while it is hidden, so while the window is open the window asks Spotify every few
     seconds instead (pollAt in lyrical.js says when it last did).
   - Where the browser can't do it, the Settings section is not shown and P does nothing.
   Reads lyrical.js's page globals (player, currentView, positionMs, poll, pollAt, skip, togglePlay, root, TV, started,
   toast, $). CSS and markup are injected here; the window gets the page's style sheets and fonts. */
(() => {
  'use strict';
  if (typeof TV === 'undefined' || TV || !('documentPictureInPicture' in window)) return;

  const PIP_TICK_MS = 200;
  const PIP_POLL_MS = 4000;   // how stale Spotify's answer may get while the tab is hidden
  const pip = { win: null, timer: 0, key: '' };
  window.pipOpen = () => !!pip.win;

  const PIP_CSS = `
    html, body { margin: 0; height: 100%; }
    body { background: var(--pip-bg); color: var(--pip-cur); overflow: hidden; }
    .pip { box-sizing: border-box; height: 100%; display: flex; flex-direction: column; gap: 6px; padding: 12px 16px 10px; }
    .pip-song { margin: 0; font: 600 13px/1.3 "Bricolage Grotesque", system-ui, sans-serif; color: var(--pip-ctx); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pip-lines { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 6px; overflow: hidden; }
    .pip-cur, .pip-next { margin: 0; font-family: var(--pip-font); font-weight: var(--pip-weight); letter-spacing: var(--pip-tracking); text-transform: var(--pip-case); overflow-wrap: anywhere; }
    .pip-cur { font-size: clamp(18px, 6.4vw, 44px); line-height: 1.15; color: var(--pip-cur); }
    .pip-next { font-size: clamp(14px, 4vw, 26px); line-height: 1.2; color: var(--pip-ctx); }
    .pip-bar { flex: none; display: flex; justify-content: center; gap: 8px; }
    .pip-bar button {
      width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; cursor: pointer;
      background: color-mix(in srgb, var(--pip-cur) 14%, transparent); color: var(--pip-cur);
    }
    .pip-bar button:focus-visible { outline: 2px solid var(--pip-cur); outline-offset: 2px; }
    .pip-bar svg { width: 22px; height: 22px; fill: currentColor; display: block; margin: auto; }
    .pip-bar .i-pause { display: none; }
    .pip.playing .pip-bar .i-play { display: none; }
    .pip.playing .pip-bar .i-pause { display: inline; }
    @media (max-height: 150px) { .pip-next, .pip-song { display: none; } }
  `;
  const PIP_HTML = '<div class="pip" id="pipRoot"><p class="pip-song" id="pipSong"></p>' +
    '<div class="pip-lines" aria-live="polite"><p class="pip-cur" id="pipCur"></p><p class="pip-next" id="pipNext"></p></div>' +
    '<div class="pip-bar"><button type="button" id="pipPrev" aria-label="Previous song"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9.5 12z"/></svg></button>' +
    '<button type="button" id="pipPlay" aria-label="Play or pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M7 4.5v15L19.5 12z"/><path class="i-pause" d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg></button>' +
    '<button type="button" id="pipNext2" aria-label="Next song"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l10.5-7z"/></svg></button></div></div>';

  /* The style's colours and font, read off the page each tick (they change with the song's cover and the style). */
  function pipLook(d) {
    const s = getComputedStyle(root);
    const v = (k, dflt) => s.getPropertyValue(k).trim() || dflt;
    const look = [v('--bg', '#0D0B0A'), v('--cur', '#FBFBFA'), v('--ctx', 'rgba(251, 251, 250, 0.7)'), v('--line-font', 'system-ui'),
      v('--line-weight', '700'), v('--line-tracking', '0'), v('--case', 'none')];
    const key = look.join('|');
    if (key === pip.key) return;
    pip.key = key;
    const r = d.documentElement.style;
    ['--pip-bg', '--pip-cur', '--pip-ctx', '--pip-font', '--pip-weight', '--pip-tracking', '--pip-case'].forEach((k, i) => r.setProperty(k, look[i]));
  }
  function pipTick() {
    const w = pip.win;
    if (!w) return;
    const d = w.document;
    pipLook(d);
    const item = player.item;
    const song = item ? [item.name, item.artists?.map((a) => a.name).join(', ')].filter(Boolean).join(' · ') : 'Nothing playing';
    let cur = '', next = '';
    const L = player.lyrics;
    if (item && L && (L.kind === 'synced' || L.kind === 'plain' || L.kind === 'instrumental')) {
      const view = currentView();
      const at = view.reading ? view.realIdx : view.idx;
      cur = view.lines[at]?.text || (view.instrumental ? '♪' : '♪');
      next = view.lines[at + 1]?.text || '';
    } else if (item) cur = L?.kind === 'loading' ? 'Finding the lyrics…' : 'No lyrics for this song';
    else cur = player.idleMessage || 'Play a song on Spotify.';
    if (d.getElementById('pipSong').textContent !== song) d.getElementById('pipSong').textContent = song;
    if (d.getElementById('pipCur').textContent !== cur) d.getElementById('pipCur').textContent = cur;
    if (d.getElementById('pipNext').textContent !== next) d.getElementById('pipNext').textContent = next;
    d.getElementById('pipRoot').classList.toggle('playing', !!player.playing);
    // The tab may be hidden (it stops asking Spotify then): ask from here instead, every few seconds.
    if (document.hidden && started && Date.now() - (pollAt || 0) > Math.max(PIP_POLL_MS, pollEvery)) poll();
  }
  async function pipStart() {
    if (pip.win) { pip.win.focus(); return; }
    let w;
    try { w = await documentPictureInPicture.requestWindow({ width: 420, height: 220 }); }
    catch (err) { toast('The floating window could not open: ' + (err?.message || 'the browser said no') + '.'); return; }
    pip.win = w; pip.key = '';
    const d = w.document;
    d.title = 'Lyrical';
    // the page's style sheets (its fonts come with them), then this window's own
    for (const n of document.querySelectorAll('link[rel="stylesheet"], style')) d.head.append(n.cloneNode(true));
    const css = d.createElement('style'); css.textContent = PIP_CSS; d.head.append(css);
    d.body.innerHTML = PIP_HTML;   // fixed markup; song names and lyrics go in as text (pipTick)
    d.getElementById('pipPrev').addEventListener('click', () => skip('previous'));
    d.getElementById('pipPlay').addEventListener('click', () => togglePlay());
    d.getElementById('pipNext2').addEventListener('click', () => skip('next'));
    d.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('button')) return;
      if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight') skip('next');
      else if (e.key === 'ArrowLeft') skip('previous');
    });
    w.addEventListener('pagehide', pipStop);
    pip.timer = w.setInterval(pipTick, PIP_TICK_MS);   // the window's own clock: it keeps going while the tab is hidden
    pipTick();
    pipMark();
  }
  function pipStop() {
    if (!pip.win) return;
    try { pip.win.clearInterval(pip.timer); } catch { /* already gone */ }
    pip.win = null; pip.timer = 0;
    pipMark();
    if (!document.hidden && started) poll();   // back to the page's own rhythm
  }
  function pipClose() { const w = pip.win; pipStop(); try { w?.close(); } catch { /* gone */ } }
  function pipMark() {
    const b = $('pipBtn');
    if (b) b.textContent = pip.win ? 'Close the floating window' : 'Pop out the lyrics';
  }
  window.pipToggle = () => (pip.win ? pipClose() : pipStart());

  // Settings: Floating window (after Backup, or at the end)
  const body = $('setBody');
  if (body) {
    const sec = document.createElement('section');
    sec.className = 'set-sec'; sec.setAttribute('aria-labelledby', 'pipTitle');
    sec.innerHTML = infoMark('h3', 'Floating window', 'pipTip', 'A small window with the current line. It stays on top of your other windows while you work. The P key opens and closes it too.', 'pipTitle') +
      '<button id="pipBtn" class="set-plain" type="button">Pop out the lyrics</button>';
    infoSet(sec);
    const anchor = $('lbBackupTitle')?.closest('section');
    if (anchor) anchor.after(sec); else body.append(sec);
    $('pipBtn').addEventListener('click', () => window.pipToggle());
  }
  // P: pop out or close (as the other keys: never while typing, on a focused control, with a modifier, or in a dialog)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'p' && e.key !== 'P') return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !started || !$('setup').hidden || document.querySelector('dialog[open]')) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable], button, [role="slider"], a[href]')) return;
    e.preventDefault();
    window.pipToggle();
  });
})();

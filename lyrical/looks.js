/* Lyrical: looks and screen (19 Dec 2026, backlog batch 4). Everything for these features is in this one file,
   CSS and markup included. lyrical.js only calls window.lkStyled() in applyStyle(), asks window.lkDimTarget() how
   much contrast album colours need under the dim, has `stillMode` for the battery saver, and sends lkCast() to the TV.

   - S1 Style rules: Style panel > "Keep this look for": This song / This artist. The style and font on screen are
     kept and come back whenever that song or artist plays. Picking another style mid-song changes no rule; pressing
     the button again saves the new look (or, when the look is the same, removes the rule).
   - S2 Shuffle starred styles: Settings > Automatic looks. Each new song opens in another starred style (needs two).
   - S3 Presets: Settings > Presets. The style, font, size, colours and translation on screen, under a name. Use puts
     them all on and keeps them. A preset with hours: the first song in those hours opens in its look (style, font,
     size, colours), and the first song after them goes back to the saved look. Translation changes only with Use.
   - Order for each new song (phone or tablet; the TV shows what the phone sends): song rule, artist rule, shuffle,
     a preset whose hours include now, then the saved look. The choice is made before the new song is drawn, so the
     old look never shows with the new song.
   - D4 Battery saver: Settings > Automatic looks. Under 20% and not charging (where the browser reports the
     battery: Chrome), the lyrics stop moving, as with the system's reduced motion, in the same style, until the
     tablet charges or reaches 25%. Since nothing moves, every style is light, so shuffle keeps all of them.
   - S4 Clock: Settings > Screen. After 2 minutes with nothing playing and no touch, a dim clock with the last
     song's cover (uncropped, not blurred, still, nothing over it, 6 px corners). A tap brings the lyrics back.
     "On, screen stays on" keeps the screen awake while it shows (lyrical.js otherwise lets it sleep after 10 min).
     /lyrical/?go=clock (home-screen shortcut) opens it at once.
   - S5 Dim: Settings > Screen. Darker and warmer (CSS filter on the lyrics area). The current line keeps 4.5:1:
     album colours are fitted to the dim (lkDimTarget), and the dim is held back where a style's own colours can't
     take it. Styles that show the cover only darken (no warm tint), so the artwork's colours are not changed.
   - S7 Burn-in guard: Settings > Screen, on by default. The lyrics, dock, strips and clock move by up to 4 px every
     3 minutes, so nothing sits on the same pixels for hours (OLED screens).
   - S8 Spacing: Settings > Spacing. Line and letter spacing on top of each font's own, in every style.
*/

const LK = {
  rules: 'lyricsScreen.styleRules',   // { song: { id: { style, font, name } }, artist: { id: {...} } }, last changed last
  shuffle: 'lyricsScreen.shuffleStars',   // 'on' or absent
  presets: 'lyricsScreen.presets',   // [{ name, style, font, scale, colours, tr, trTo, from, to }]
  clock: 'lyricsScreen.clock',   // 'on' (default), 'off' or 'awake'
  dim: 'lyricsScreen.dim',   // 'off' (default), '1', '2' or '3'
  burn: 'lyricsScreen.burnIn',   // 'off' or absent (on)
  spacing: 'lyricsScreen.spacing',   // { line, letter }
  battery: 'lyricsScreen.batterySaver',   // 'off' or absent (on)
};
const LK_LINE = { tighter: 0.9, normal: 1, looser: 1.15, loosest: 1.3 };
const LK_LETTER = { normal: 0, wider: 0.03, widest: 0.06 };   // em, added to the font's own
const LK_DIM = { off: null, 1: { b: 0.78, s: 0.25 }, 2: { b: 0.62, s: 0.4 }, 3: { b: 0.48, s: 0.55 } };   // brightness, warm tint
const LK_COVER_STYLES = new Set(['cover', 'instant', 'sleeve']);   // styles that show the artwork: dim without the tint
const CLOCK_AFTER_MS = 2 * 60 * 1000;
const BURN_EVERY_MS = 3 * 60 * 1000, BURN_PX = 4;
const LK_MAX = { presets: 8, song: 500, artist: 200 };
const LK_LOW = 0.2, LK_OK = 0.25;   // battery saver on at 20% or less (not charging), off again at 25% or charging

function lkRead(key, pick, fallback) { const v = store.get(key); return pick.includes(v) ? v : fallback; }
function lkReadRules() {
  const r = store.json(LK.rules);
  const clean = (o) => {
    const out = {};
    if (o && typeof o === 'object' && !Array.isArray(o)) {
      for (const [k, v] of Object.entries(o)) {
        if (v && ownKey(STYLES, v.style)) out[k] = { style: v.style, font: ownKey(FONTS, v.font) ? v.font : STYLES[v.style].font, name: String(v.name || '').slice(0, 120) };
      }
    }
    return out;
  };
  return { song: clean(r?.song), artist: clean(r?.artist) };
}
const lkHour = (h) => (h === '' || h === null || h === undefined || !Number.isInteger(Number(h)) || h < 0 || h > 23 ? '' : Number(h));
function lkReadPresets() {
  const a = store.json(LK.presets);
  if (!Array.isArray(a)) return [];
  return a.filter((p) => p && typeof p.name === 'string' && p.name.trim() && ownKey(STYLES, p.style)).slice(0, LK_MAX.presets).map((p) => ({
    name: p.name.trim().slice(0, 24), style: p.style, font: ownKey(FONTS, p.font) ? p.font : STYLES[p.style].font,
    scale: SCALES.includes(Number(p.scale)) ? Number(p.scale) : 1, colours: COLOURS.includes(p.colours) ? p.colours : 'text',
    tr: typeof p.tr === 'string' ? p.tr : 'off', trTo: typeof p.trTo === 'string' ? p.trTo : 'en', from: lkHour(p.from), to: lkHour(p.to),
  }));
}
function lkReadSpacing() {
  const s = store.json(LK.spacing) || {};
  return { line: ownKey(LK_LINE, s.line) ? s.line : 'normal', letter: ownKey(LK_LETTER, s.letter) ? s.letter : 'normal' };
}

const lk = {
  rules: lkReadRules(),
  shuffle: store.get(LK.shuffle) === 'on',
  presets: lkReadPresets(),
  clock: lkRead(LK.clock, ['on', 'off', 'awake'], 'on'),
  dim: lkRead(LK.dim, ['off', '1', '2', '3'], 'off'),
  burn: store.get(LK.burn) !== 'off',
  spacing: lkReadSpacing(),
  battery: store.get(LK.battery) !== 'off',
  trackId: undefined,   // the song the look was last chosen for
  why: '', whyName: '', whyStyle: '',   // why the look on screen was chosen ('song', 'artist', 'shuffle', 'preset')
  presetShown: '',      // the preset whose hours are on (its toast shows once)
  applying: false,
  low: false, batt: null,   // battery saver state; the BatteryManager where the browser has one
  pausedFrom: Date.now(), touchedAt: Date.now(), clockOn: false, clockForced: false, lastItem: null, clockMin: '',
  bx: 0, by: 0, dimUsed: null, dimF: '', dimTimer: 0,
};

/* ---------- S1 + S2 + S3: the look for each new song ---------- */
const lkArtist = (item) => { const a = item?.artists?.[0]; return a ? (a.id || (a.name ? 'name:' + a.name : null)) : null; };
function lkSaveRules() {
  for (const kind of ['song', 'artist']) {   // the oldest go first
    const keys = Object.keys(lk.rules[kind]);
    for (let i = 0; i < keys.length - LK_MAX[kind]; i++) delete lk.rules[kind][keys[i]];
  }
  store.set(LK.rules, JSON.stringify(lk.rules));
}
function lkPresetNow(now = new Date()) {
  const h = now.getHours();
  return lk.presets.find((p) => p.from !== '' && p.to !== '' && p.from !== p.to &&
    (p.from < p.to ? h >= p.from && h < p.to : h >= p.from || h < p.to)) || null;
}
function lkSaved() {
  const style = ownKey(STYLES, store.get(KEY.style)) ? store.get(KEY.style) : 'ink';
  return {
    style, font: ownKey(FONTS, store.get(KEY.font)) ? store.get(KEY.font) : STYLES[style].font,
    scale: SCALES.includes(Number(store.get(KEY.scale))) ? Number(store.get(KEY.scale)) : 1,
    colours: COLOURS.includes(store.get(KEY.colours)) ? store.get(KEY.colours) : 'text',
  };
}
function lkDecide(item) {
  const sr = lk.rules.song[item.id];
  if (sr) return { style: sr.style, font: sr.font, why: 'song' };
  const ak = lkArtist(item), ar = ak && lk.rules.artist[ak];
  if (ar) return { style: ar.style, font: ar.font, why: 'artist' };
  if (lk.shuffle) {
    const pool = favs.style.filter((s) => ownKey(STYLES, s) && s !== currentStyle);
    if (pool.length && favs.style.length >= 2) {
      const s = pool[Math.floor(Math.random() * pool.length)];
      return { style: s, font: STYLES[s].font, why: 'shuffle' };
    }
  }
  const p = lkPresetNow();
  if (p) return { style: p.style, font: p.font, scale: p.scale, colours: p.colours, why: 'preset', name: p.name };
  return null;
}
function lkNewSong(item) {
  const pick = lkDecide(item);
  const want = { ...lkSaved(), ...(pick || {}) };
  delete want.why; delete want.name;
  lk.why = pick ? pick.why : ''; lk.whyName = pick?.name || ''; lk.whyStyle = want.style;
  if (pick?.why === 'preset' && lk.presetShown !== pick.name) toast(`${pick.name}: the look for these hours`);
  lk.presetShown = pick?.why === 'preset' ? pick.name : (lkPresetNow() ? lk.presetShown : '');
  if (want.style !== currentStyle || want.font !== currentFont || want.scale !== currentScale || want.colours !== currentColours) {
    currentStyle = want.style; currentFont = want.font; currentScale = want.scale; currentColours = want.colours;
    lk.applying = true;
    try { applyStyle(); } finally { lk.applying = false; }
  }
  lkMarkKeep();
}
function lkKeep(kind) {
  const item = player.item;
  if (!item) return;
  const key = kind === 'song' ? item.id : lkArtist(item);
  if (!key) return;
  const bag = lk.rules[kind], had = bag[key];
  const name = kind === 'song' ? (item.name || '') : (item.artists?.[0]?.name || '');
  const look = STYLES[currentStyle].name;
  if (had && had.style === currentStyle && had.font === currentFont) {
    delete bag[key];
    toast(kind === 'song' ? `“${name}” no longer keeps its own look.` : `Songs by ${name} no longer keep their own look.`);
  } else {
    delete bag[key];   // re-added last, so it is the newest
    bag[key] = { style: currentStyle, font: currentFont, name };
    toast(kind === 'song' ? `“${name}” will always open in ${look}.` : `Songs by ${name} will open in ${look}.`);
  }
  lk.why = '';
  lkSaveRules(); lkMarkKeep(); lkMarkSettings();
}
function lkMarkKeep() {
  const box = $('lkKeep');
  if (!box) return;
  const item = player.item;
  const sk = item?.id, ak = item && lkArtist(item);
  const sr = sk && lk.rules.song[sk], ar = ak && lk.rules.artist[ak];
  box.querySelectorAll('[data-lk-keep]').forEach((b) => {
    b.disabled = !item;
    b.setAttribute('aria-pressed', String(b.dataset.lkKeep === 'song' ? !!sr : !!ar));
  });
  const say = [];
  if (!item) say.push('Play a song to keep a look for it or its artist.');
  else {
    if (sr) say.push(`This song always opens in ${STYLES[sr.style].name}.`);
    if (ar) say.push(`Songs by ${item.artists[0].name} open in ${STYLES[ar.style].name}${sr ? ', except this one' : ''}.`);
    if (lk.why === 'shuffle') say.push(`Shuffle chose ${STYLES[currentStyle].name} for this song.`);
    if (lk.why === 'preset') say.push(`${lk.whyName} preset: the look for these hours.`);
  }
  if (lk.low) say.push('Battery saver: nothing moves until the tablet charges.');
  $('lkKeepHint').textContent = say.join(' ');
}

/* ---------- S8 spacing (called by applyStyle in lyrical.js, before the lyrics are laid out) ---------- */
function lkSpacing() {
  root.style.removeProperty('--line-leading'); root.style.removeProperty('--line-tracking');
  const { line, letter } = lk.spacing;
  if (line === 'normal' && letter === 'normal') return;
  const cs = getComputedStyle(root);   // the font's own spacing, now that the inline values are gone
  const lead = parseFloat(cs.getPropertyValue('--line-leading')) || 1.1;
  const track = parseFloat(cs.getPropertyValue('--line-tracking')) || 0;
  root.style.setProperty('--line-leading', (lead * LK_LINE[line]).toFixed(3));
  root.style.setProperty('--line-tracking', (track + LK_LETTER[letter]).toFixed(3) + 'em');
}
window.lkStyled = () => {
  lkSpacing();
  if (!lk.applying && lk.why && currentStyle !== lk.whyStyle) lk.why = '';   // picked by hand: no longer the rule's
  lkMarkKeep();
  clearTimeout(lk.dimTimer);
  lk.dimTimer = setTimeout(lkDimApply, 60);   // after the new look is drawn
};

/* ---------- S5 dim ---------- */
const lkLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
function lkParse(c) {
  const s = String(c || '').trim();
  const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/);
  if (m) return { rgb: [m[1], m[2], m[3]].map((x) => Math.round(Number(x))), a: m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1) };
  const h = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (h) {
    const x = h[1].length === 3 ? [...h[1]].map((d) => d + d).join('') : h[1];
    return { rgb: [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)), a: 1 };
  }
  return null;
}
const lkOver = (top, under) => top.rgb.map((v, i) => Math.round(v * top.a + under[i] * (1 - top.a)));
/* The current line's colour and what is behind it, as drawn now (before the dim). */
function lkPair() {
  const el = document.querySelector('#stage .current');
  if (!el) return null;
  const rs = getComputedStyle(root);
  const base = (lkParse(rs.getPropertyValue('--bg')) || { rgb: [0, 0, 0] }).rgb;
  const cs = getComputedStyle(el);
  let t = lkParse(cs.webkitTextFillColor);
  if (!t || t.a === 0) {
    const stroke = parseFloat(cs.webkitTextStrokeWidth) > 0 ? lkParse(cs.webkitTextStrokeColor) : null;
    t = stroke && stroke.a > 0 ? stroke : (lkParse(rs.getPropertyValue('--cur')) || lkParse(rs.getPropertyValue('--fg')));
  }
  if (!t) return null;
  let bg = base;
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const b = lkParse(getComputedStyle(n).backgroundColor);
    if (b && b.a > 0) { bg = b.a >= 1 ? b.rgb : lkOver(b, base); break; }
  }
  return { fg: t.a >= 1 ? t.rgb : lkOver(t, bg), bg };
}
/* sepia(s) then brightness(b), as the CSS filter does it (Filter Effects, sRGB values). */
function lkFiltered(rgb, b, s) {
  const [r, g, bl] = rgb.map((v) => v / 255), k = 1 - s;
  const out = [
    (0.393 + 0.607 * k) * r + (0.769 - 0.769 * k) * g + (0.189 - 0.189 * k) * bl,
    (0.349 - 0.349 * k) * r + (0.686 + 0.314 * k) * g + (0.168 - 0.168 * k) * bl,
    (0.272 - 0.272 * k) * r + (0.534 - 0.534 * k) * g + (0.131 + 0.869 * k) * bl,
  ];
  return out.map((v) => Math.round(Math.min(1, Math.max(0, v)) * b * 255));
}
function lkDimFor(level) {
  const d = LK_DIM[level];
  if (!d) return null;
  let b = d.b, s = LK_COVER_STYLES.has(shownStyle()) ? 0 : d.s;
  const pair = lkPair();
  if (pair && contrast(pair.fg, pair.bg) >= 4.5) {
    const ok = (bb, ss) => contrast(lkFiltered(pair.fg, bb, ss), lkFiltered(pair.bg, bb, ss)) >= 4.5;
    while (b < 1 && !ok(b, s)) b = Math.min(1, Math.round((b + 0.02) * 100) / 100);
    if (!ok(b, s)) s = 0;
  }
  return { b, s, held: b > d.b + 0.001 };
}
function lkDimApply() {
  const sleepDim = root.classList.contains('sleep-dim');
  const d = lk.dim === 'off' || sleepDim ? null : lkDimFor(lk.dim);
  lk.dimUsed = d;
  const f = d ? `sepia(${d.s}) brightness(${d.b})` : '';
  if (f !== lk.dimF) {   // checked every second: only a change restyles the page
    lk.dimF = f;
    root.classList.toggle('lk-dim', !!d);
    if (d) root.style.setProperty('--lk-dim', f); else root.style.removeProperty('--lk-dim');
  }
  const hint = $('lkDimHint');
  if (hint) {
    hint.textContent = lk.dim !== 'off' && d?.held ? `Held at ${Math.round(d.b * 100)}% brightness in this style, so the current line stays readable.` : '';
  }
}
/* lyrical.js: the contrast an album colour needs (before the dim) to keep 4.7:1 under it (4.5:1 plus room for the tint). */
window.lkDimTarget = (behind) => {
  const d = LK_DIM[lk.dim];
  if (!d || !behind?.length) return 0;
  const k = lkLin(d.b), Lbg = relLum(behind[0]), T = 4.7;
  if (Lbg < 0.2) {   // light text on a dark background
    const Lt = (T * (k * Lbg + 0.05) - 0.05) / k;
    return Lt > 1 ? 21 : (Lt + 0.05) / (Lbg + 0.05);
  }
  const Lt = ((k * Lbg + 0.05) / T - 0.05) / k;   // dark text on a light one
  return Lt < 0 ? 21 : (Lbg + 0.05) / (Lt + 0.05);
};

/* ---------- S4 clock ---------- */
function lkPanelOpen() {
  return ['styleSheet', 'songSheet', 'findSheet', 'setSheet'].some((id) => $(id) && !$(id).hidden) ||
    morePanelOpen() || !!document.querySelector('dialog[open]');
}
function lkCoverUrl(item) {
  const imgs = item?.album?.images || [];
  const ok = imgs.filter((i) => i.url && (!i.width || i.width >= 280)).sort((a, b) => (a.width || 0) - (b.width || 0));
  return (ok[0] || imgs[0])?.url || '';
}
function lkClockFill(now = new Date()) {
  const t = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (t !== lk.clockMin) {
    lk.clockMin = t;
    $('lkTime').textContent = t; $('lkTime').dateTime = t;
    $('lkDate').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  const item = lk.lastItem, img = $('lkCover');
  const url = lkCoverUrl(item);
  if (img.dataset.src !== url) {
    img.dataset.src = url;
    if (url) img.src = url; else img.removeAttribute('src');
    img.hidden = !url;
  }
  const song = item ? [item.name, (item.artists || []).map((a) => a.name).join(', ')].filter(Boolean).join(' · ') : '';
  $('lkSong').textContent = song;
  $('lkFig').hidden = !song && !url;
  $('lkState').textContent = player.item ? (player.playing ? '' : 'Paused') : (player.idleMessage || 'Nothing playing');
}
function lkShowClock(forced = false) {
  lk.clockForced = forced;
  if (lk.clockOn) return;
  lk.clockOn = true;
  lkClockFill();
  $('lkClock').hidden = false;
  root.classList.add('lk-clock');
  hideHud();
}
function lkHideClock() {
  if (!lk.clockOn) return;
  lk.clockOn = false; lk.clockForced = false;
  $('lkClock').hidden = true;
  root.classList.remove('lk-clock');
  lk.touchedAt = Date.now();
  noteActive();   // the screen lock comes back with the lyrics
  invalidate(); render();
}
window.lkOpenClock = () => lkShowClock(true);   // ?go=clock (explore.js). Not named lkShowClock: that is window.lkShowClock already
window.holdAwake = () => lk.clockOn && lk.clock === 'awake';
function lkClockTick(now) {
  if (player.item) lk.lastItem = player.item;
  if (player.playing) lk.pausedFrom = now;
  const setupShown = $('setup') && !$('setup').hidden;
  const want = lk.clockForced || (lk.clock !== 'off' && !player.playing && !setupShown && !lkPanelOpen() &&
    now - Math.max(lk.pausedFrom, lk.touchedAt) >= CLOCK_AFTER_MS);
  if (want && !lk.clockOn) lkShowClock(lk.clockForced);
  else if (!want && lk.clockOn) lkHideClock();
  if (lk.clockOn) lkClockFill();
}

/* ---------- S7 burn-in guard ---------- */
function lkBurn(move) {
  root.classList.toggle('lk-burn', lk.burn);
  if (!lk.burn) return;
  if (!move) return;
  let x, y;
  do { x = Math.round(Math.random() * 2 * BURN_PX - BURN_PX); y = Math.round(Math.random() * 2 * BURN_PX - BURN_PX); }
  while (Math.abs(x - lk.bx) + Math.abs(y - lk.by) < 3);
  lk.bx = x; lk.by = y;
  root.style.setProperty('--lk-bx', x + 'px'); root.style.setProperty('--lk-by', y + 'px');
}

/* ---------- D4 battery saver ---------- */
function lkBattery() {
  const b = lk.batt;
  const was = lk.low;
  if (!b || !lk.battery || TV) lk.low = false;
  else if (!b.charging && b.level <= LK_LOW) lk.low = true;
  else if (b.charging || b.level >= LK_OK) lk.low = false;
  stillMode = lk.low;
  root.classList.toggle('still', lk.low);
  if (lk.low !== was) {
    if (lk.low) toast('Battery low: the lyrics stop moving until the tablet charges.');
    invalidate(); render(); lkMarkKeep();
  }
  const hint = $('lkBattHint');
  if (hint) {
    hint.textContent = !navigator.getBattery ? 'This browser doesn’t report the battery, so the saver never comes on here.'
      : lk.low ? 'On now: the battery is low and not charging.' : '';
  }
}
if (navigator.getBattery && !TV) {
  navigator.getBattery().then((b) => {
    lk.batt = b;
    for (const ev of ['levelchange', 'chargingchange']) b.addEventListener(ev, lkBattery);
    lkBattery();
  }).catch(() => {});
}

/* ---------- TV: spacing, dim, clock and burn-in follow the phone ---------- */
window.lkCast = () => ({ spacing: lk.spacing, dim: lk.dim, clock: lk.clock, burn: lk.burn });
window.lkCastApply = (o) => {
  if (!o || typeof o !== 'object') return;
  if (o.spacing && typeof o.spacing === 'object') {
    lk.spacing = { line: ownKey(LK_LINE, o.spacing.line) ? o.spacing.line : 'normal', letter: ownKey(LK_LETTER, o.spacing.letter) ? o.spacing.letter : 'normal' };
  }
  if (['off', '1', '2', '3'].includes(o.dim)) lk.dim = o.dim;
  if (['on', 'off', 'awake'].includes(o.clock)) lk.clock = o.clock;
  if (typeof o.burn === 'boolean') lk.burn = o.burn;
  lkBurn(false);   // applyCastSettings() calls applyStyle() next: spacing and dim follow
};

/* ---------- Settings markup ---------- */
const lkPick = (name, opts, label) => `<div class="lk-pick" role="group" aria-label="${label}" style="--n:${opts.length}">` +
  opts.map(([v, t]) => `<button type="button" data-lk-set="${name}" data-v="${v}">${t}</button>`).join('') + '</div>';
const lkHours = (id) => `<select id="${id}"><option value="">Any time</option>` +
  Array.from({ length: 24 }, (_, h) => `<option value="${h}">${String(h).padStart(2, '0')}:00</option>`).join('') + '</select>';
function lkMarkSettings() {
  const now = { clock: lk.clock, dim: lk.dim, burn: lk.burn ? 'on' : 'off', line: lk.spacing.line, letter: lk.spacing.letter,
    shuffle: lk.shuffle ? 'on' : 'off', battery: lk.battery ? 'on' : 'off' };
  document.querySelectorAll('[data-lk-set]').forEach((b) => b.setAttribute('aria-pressed', String(now[b.dataset.lkSet] === b.dataset.v)));
  const sh = $('lkShufHint');
  if (sh) {
    const n = favs.style.length;
    sh.textContent = n >= 2 ? '' : `Star at least two styles in the Style panel first (${n} starred now).`;
    $('lkShufTip').textContent = `Each new song opens in another of your ${n >= 2 ? n + ' ' : ''}starred styles. A song or artist with its own look keeps it.`;
  }
  const songs = Object.keys(lk.rules.song).length, artists = Object.keys(lk.rules.artist).length;
  const rh = $('lkRulesHint');
  if (rh) {
    rh.textContent = songs || artists
      ? `${songs} ${songs === 1 ? 'song' : 'songs'} and ${artists} ${artists === 1 ? 'artist' : 'artists'} keep their own look.`
      : 'None keep their own look yet.';
    $('lkClear').hidden = !(songs || artists);
  }
  lkRenderPresets();
}
function lkRenderPresets() {
  const ul = $('lkPresets');
  if (!ul) return;
  ul.textContent = '';
  for (const [i, p] of lk.presets.entries()) {
    const li = document.createElement('li');
    const txt = document.createElement('div');
    const n = document.createElement('strong'); n.textContent = p.name;
    const d = document.createElement('span');
    const hours = p.from !== '' && p.to !== '' && p.from !== p.to ? ` · ${String(p.from).padStart(2, '0')}:00–${String(p.to).padStart(2, '0')}:00` : '';
    d.textContent = `${STYLES[p.style].name} · ${FONTS[p.font]?.name || p.font} · ${Math.round(p.scale * 100)}%${hours}`;
    txt.append(n, d);
    const use = document.createElement('button'); use.type = 'button'; use.className = 'set-plain'; use.textContent = 'Use';
    use.dataset.lkUse = String(i); use.setAttribute('aria-label', `Use ${p.name}`);
    const del = document.createElement('button'); del.type = 'button'; del.className = 'set-plain'; del.textContent = 'Delete';
    del.dataset.lkDel = String(i); del.setAttribute('aria-label', `Delete ${p.name}`);
    li.append(txt, use, del);
    ul.append(li);
  }
  ul.hidden = !lk.presets.length;
  const full = lk.presets.length >= LK_MAX.presets;
  $('lkSave').disabled = false;
  $('lkPresetHint').textContent = full ? `That’s ${LK_MAX.presets} presets, the most there can be. Saving under a name you already have replaces that one.` : '';
}
function lkSavePreset() {
  const name = $('lkName').value.trim().slice(0, 24);
  if (!name) { $('lkName').focus(); toast('Give the preset a name first.'); return; }
  const at = lk.presets.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
  if (at < 0 && lk.presets.length >= LK_MAX.presets) { toast(`There can be ${LK_MAX.presets} presets: delete one, or use an existing name.`); return; }
  let from = lkHour($('lkFrom').value === '' ? '' : Number($('lkFrom').value)), to = lkHour($('lkTo').value === '' ? '' : Number($('lkTo').value));
  if (from === '' || to === '' || from === to) { from = ''; to = ''; }
  // The saved look, not one a rule, shuffle or preset put on for this song.
  const p = { name, style: currentStyle, font: currentFont, scale: currentScale, colours: currentColours,
    tr: window.trMode?.() || 'off', trTo: window.trTo?.() || 'en', from, to };
  if (at >= 0) lk.presets[at] = p; else lk.presets.push(p);
  store.set(LK.presets, JSON.stringify(lk.presets));
  $('lkName').value = '';
  toast(at >= 0 ? `${name} updated.` : `${name} saved.`);
  lkMarkSettings();
}
function lkUsePreset(i) {
  const p = lk.presets[i];
  if (!p) return;
  currentStyle = p.style; currentFont = p.font; currentScale = p.scale; currentColours = p.colours;
  store.set(KEY.style, currentStyle); store.set(KEY.font, currentFont);
  store.set(KEY.scale, String(currentScale)); store.set(KEY.colours, currentColours);
  window.trSetTo?.(p.trTo, true); window.trSetMode?.(p.tr, true);
  lk.why = '';
  invalidate(); applyStyle();
  toast(`${p.name} is on.`);
}
function lkSet(name, v) {
  if (name === 'clock') { lk.clock = v; store.set(LK.clock, v); }
  else if (name === 'dim') { lk.dim = v; store.set(LK.dim, v); invalidate(); applyStyle(); }   // album colours refit to the dim
  else if (name === 'burn') { lk.burn = v === 'on'; store.set(LK.burn, v); lkBurn(false); castSendSettings(); }
  else if (name === 'line' || name === 'letter') {
    lk.spacing = { ...lk.spacing, [name]: v }; store.set(LK.spacing, JSON.stringify(lk.spacing));
    invalidate(); applyStyle();
  } else if (name === 'shuffle') { lk.shuffle = v === 'on'; store.set(LK.shuffle, v); }
  else if (name === 'battery') { lk.battery = v === 'on'; store.set(LK.battery, v); lkBattery(); }
  if (name === 'clock') castSendSettings();
  lkMarkSettings();
}

const LK_CSS = `
  /* S5 dim: the lyrics area only (the controls stay as they are); the sleep timer's own fade wins over it */
  html.lk-dim:not(.sleep-dim) #ground, html.lk-dim:not(.sleep-dim) #screen, html.lk-dim:not(.sleep-dim) #trBar, html.lk-dim:not(.sleep-dim) #brkBar { filter: var(--lk-dim); }
  /* S7 burn-in guard: a few pixels, every few minutes */
  html.lk-burn #stage, html.lk-burn #hud, html.lk-burn #trBar, html.lk-burn #brkBar, html.lk-burn .lk-face { translate: var(--lk-bx, 0) var(--lk-by, 0); }
  /* D4 battery saver: as reduced motion */
  html.still #stage[data-layout="spotlight"] .roll, html.still .roll .line { transition: none !important; }
  html.still .typing i { animation: none; opacity: 0.6; }
  html.still .line { transition: none; }
  html.still .line.enter { opacity: 1; transform: none; }
  html.still[data-style="aurora"] #backdrop { animation: none; transform: none; }

  /* S4 clock */
  #lkClock {
    position: fixed; inset: 0; z-index: 7; display: grid; place-items: center; padding: 24px;
    background: var(--site-ink); color: var(--site-bg); cursor: default;
  }
  #lkClock[hidden] { display: none; }
  .lk-face { display: grid; justify-items: center; gap: 1.6vmin; text-align: center; max-width: 92vw; }
  #lkTime { font: 700 min(26vmin, 220px)/1 "Bricolage Grotesque", system-ui, sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; opacity: 0.72; }
  #lkDate { margin: 0; font-size: min(4.4vmin, 28px); opacity: 0.62; }
  #lkFig { margin: 3vmin 0 0; display: grid; justify-items: center; gap: 1.4vmin; }
  #lkFig[hidden] { display: none; }
  #lkCover { width: min(30vmin, 260px); height: auto; aspect-ratio: auto; object-fit: contain; border-radius: 6px; }
  #lkCover[hidden] { display: none; }
  #lkSong { font-size: min(3.6vmin, 22px); opacity: 0.62; max-width: 80vw; overflow-wrap: anywhere; }
  #lkState, .lk-tap { margin: 0; font-size: min(3.2vmin, 18px); opacity: 0.56; }
  html.tv .lk-tap { display: none; }

  /* Style panel: Keep this look for */
  .lk-keep .seg { grid-template-columns: 1fr 1fr; }
  .lk-keep .seg button:disabled { opacity: 0.5; cursor: default; }

  /* Settings */
  #setSheet .lk-sec h4 { margin: 16px 0 8px; font-size: 15px; font-weight: 600; color: var(--site-ink); }
  .lk-pick { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 8px; }
  .lk-pick button {
    min-height: 48px; border-radius: var(--site-radius-pill); background: var(--site-panel); color: var(--site-ink); font-weight: 600;
    padding: 8px 4px; line-height: 1.2; font-size: 14px; overflow-wrap: anywhere;
  }
  .lk-pick button[aria-pressed="true"] { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
  .lk-pick button:focus-visible, #lkPresets button:focus-visible, .lk-form select:focus-visible, .lk-form input:focus-visible, #lkSave:focus-visible, #lkClear:focus-visible {
    outline: 2px solid var(--site-lead-ink); outline-offset: 2px;
  }
  #lkClear { margin-top: 10px; }
  #lkPresets { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  #lkPresets[hidden] { display: none; }
  #lkPresets li { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--site-line); }
  #lkPresets li div { display: grid; gap: 2px; min-width: 0; }
  #lkPresets li span { font-size: 13px; color: var(--site-muted); overflow-wrap: anywhere; }
  #lkPresets .set-plain { padding: 0 14px; }
  .lk-form { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin-top: 12px; }
  .lk-form label { display: grid; gap: 4px; font-size: 14px; color: var(--site-muted); }
  .lk-form label.wide { grid-column: 1 / -1; }
  .lk-form input, .lk-form select {
    min-height: 48px; padding: 0 12px; font: inherit; color: var(--site-ink); background: var(--site-panel);
    border: 1px solid var(--site-line-strong); border-radius: var(--site-radius-chip);
  }
  #lkSave { grid-column: 1 / -1; }
`;

function lkSetup() {
  const style = document.createElement('style');
  style.textContent = LK_CSS;
  document.head.append(style);

  // S4: the clock (outside #screen, so the dim and the lyrics' own colours don't touch it)
  const clock = document.createElement('div');
  clock.id = 'lkClock'; clock.hidden = true;
  clock.innerHTML = '<div class="lk-face"><time id="lkTime"></time><p id="lkDate"></p>' +
    '<figure id="lkFig"><img id="lkCover" alt="" decoding="async" draggable="false" hidden><figcaption id="lkSong"></figcaption></figure>' +
    '<p id="lkState"></p><p class="lk-tap">Tap for the lyrics</p></div>';
  clock.addEventListener('click', (e) => { e.stopPropagation(); lkHideClock(); });
  document.body.append(clock);
  document.addEventListener('pointerdown', () => { lk.touchedAt = Date.now(); }, true);
  document.addEventListener('keydown', (e) => {
    lk.touchedAt = Date.now();
    if (lk.clockOn) { e.preventDefault(); lkHideClock(); }
  }, true);

  // S1: Style panel > Keep this look for (after Colours)
  const colours = document.querySelector('#panel-styles .colour-pick');
  if (colours) {
    const keep = document.createElement('div');
    keep.className = 'colour-pick lk-keep'; keep.id = 'lkKeep';
    keep.innerHTML = infoMark('h3', 'Keep this look for', 'lkKeepTip', 'Press one, and the style and font on screen now come back whenever that song or artist plays.', 'lkKeepTitle') +
      '<div class="seg" role="group" aria-labelledby="lkKeepTitle">' +
      '<button type="button" data-lk-keep="song" aria-pressed="false">This song</button>' +
      '<button type="button" data-lk-keep="artist" aria-pressed="false">This artist</button></div><p class="hint" id="lkKeepHint"></p>';
    infoSet(keep);
    keep.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lk-keep]');
      if (b && !b.disabled) lkKeep(b.dataset.lkKeep);
    });
    colours.after(keep);
  }

  // Settings: Screen, Spacing, Automatic looks, Presets (after Backing vocals)
  const body = $('setBody');
  if (body) {
    const mk = (id, head, html) => {
      const sec = document.createElement('section');
      sec.className = 'set-sec lk-sec'; sec.setAttribute('aria-labelledby', id);
      sec.innerHTML = head + html;
      infoSet(sec);
      return sec;
    };
    const screen = mk('lkScreenTitle', '<h3 id="lkScreenTitle">Screen</h3>',
      infoMark('h4', 'Clock when nothing plays', 'lkClockTip', 'After 2 minutes paused, a dim clock appears with the last song’s cover. Tap it to bring the lyrics back.') +
      lkPick('clock', [['off', 'Off'], ['on', 'On'], ['awake', 'On, screen stays on']], 'Clock when nothing plays') +
      infoMark('h4', 'Dim', 'lkDimTip', 'Makes the lyrics darker and warmer for night. The current line always stays readable.') +
      lkPick('dim', [['off', 'Off'], ['1', 'Dim'], ['2', 'Dimmer'], ['3', 'Dimmest']], 'Dim') +
      '<p class="hint" id="lkDimHint"></p>' +
      infoMark('h4', 'Burn-in guard', 'lkBurnTip', 'Moves the lyrics, controls and clock a few pixels every 3 minutes, so nothing stays on the same pixels of an OLED screen.') +
      lkPick('burn', [['on', 'On'], ['off', 'Off']], 'Burn-in guard'));
    const spacing = mk('lkSpaceTitle',
      infoMark('h3', 'Spacing', 'lkSpaceTip', 'This is added to each font’s own spacing, in every style.', 'lkSpaceTitle'),
      '<h4>Line spacing</h4>' + lkPick('line', [['tighter', 'Tighter'], ['normal', 'Normal'], ['looser', 'Looser'], ['loosest', 'Loosest']], 'Line spacing') +
      '<h4>Letter spacing</h4>' + lkPick('letter', [['normal', 'Normal'], ['wider', 'Wider'], ['widest', 'Widest']], 'Letter spacing'));
    const auto = mk('lkAutoTitle', '<h3 id="lkAutoTitle">Automatic looks</h3>',
      infoMark('h4', 'Shuffle starred styles', 'lkShufTip', '') + lkPick('shuffle', [['off', 'Off'], ['on', 'On']], 'Shuffle starred styles') +
      '<p class="hint" id="lkShufHint"></p>' +
      infoMark('h4', 'Battery saver', 'lkBattTip', 'When the battery is under 20% and not charging, the lyrics stop moving until it charges or reaches 25%. The style stays the same.') +
      lkPick('battery', [['on', 'On'], ['off', 'Off']], 'Battery saver') +
      '<p class="hint" id="lkBattHint"></p>' +
      infoMark('h4', 'Songs and artists', 'lkRulesTip', 'A song or artist you gave its own look always opens in it. Set one in the Style panel, under Keep this look for.') +
      '<p class="hint" id="lkRulesHint"></p><button id="lkClear" class="set-plain" type="button">Clear all</button>');
    const presets = mk('lkPresetTitle', infoMark('h3', 'Presets', 'lkPresetTip', 'A preset saves the style, font, size, colours and translation on screen now. If you give it hours, the first song in them opens in this look, and the first song after them goes back to yours. Translation only changes when you press Use.', 'lkPresetTitle'),
      '<ul id="lkPresets" hidden></ul>' +
      '<div class="lk-form"><label class="wide" for="lkName">Name<input id="lkName" type="text" maxlength="24" autocomplete="off" placeholder="Bedtime"></label>' +
      `<label for="lkFrom">From${lkHours('lkFrom')}</label><label for="lkTo">Until${lkHours('lkTo')}</label>` +
      '<button id="lkSave" class="set-plain" type="button">Save current look</button></div><p class="hint" id="lkPresetHint"></p>');
    const anchor = $('bvTitle')?.closest('section') || body.querySelector('.tr-pick');
    if (anchor) anchor.after(screen, spacing, auto, presets); else body.prepend(screen, spacing, auto, presets);
    let clearArmed = 0;
    for (const sec of [screen, spacing, auto, presets]) {
      sec.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.lkSet) lkSet(b.dataset.lkSet, b.dataset.v);
        else if (b.id === 'lkSave') lkSavePreset();
        else if (b.dataset.lkUse) lkUsePreset(Number(b.dataset.lkUse));
        else if (b.dataset.lkDel) {
          const p = lk.presets[Number(b.dataset.lkDel)];
          if (!p) return;
          lk.presets.splice(Number(b.dataset.lkDel), 1);
          store.set(LK.presets, JSON.stringify(lk.presets));
          toast(`${p.name} deleted.`);
          lkMarkSettings();
        } else if (b.id === 'lkClear') {
          // Two presses, so one stray tap can't wipe them
          if (Date.now() - clearArmed > 5000) { clearArmed = Date.now(); b.textContent = 'Press again to clear all'; return; }
          clearArmed = 0; b.textContent = 'Clear all';
          lk.rules = { song: {}, artist: {} }; lkSaveRules();
          toast('No song or artist keeps its own look now.');
          lkMarkKeep(); lkMarkSettings();
        }
      });
    }
    $('lkName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lkSavePreset(); } });
    document.addEventListener('lyrical:chooser', lkMarkKeep);
    // Stars change in the Style panel: the shuffle hint counts them when Settings opens
    $('btnSettings')?.addEventListener('click', lkMarkSettings);
  }

  // The look for each new song is chosen before that song is drawn (microtask: before the next paint).
  renderHooks.push(() => {
    if (TV) return;
    const id = player.trackId;
    if (id && id !== lk.trackId && player.item) {
      lk.trackId = id;
      const item = player.item;
      queueMicrotask(() => { if (player.trackId === id) lkNewSong(item); });
    }
  });
  let lastBurn = Date.now();
  setInterval(() => {
    if (document.hidden) return;
    const now = Date.now();
    lkClockTick(now);
    if (lk.burn && now - lastBurn >= BURN_EVERY_MS) { lastBurn = now; lkBurn(true); }
    if (lk.dim !== 'off' && !lk.clockOn) lkDimApply();   // album colours arrive after the song starts
  }, 1000);
  lkBurn(false);
  lkBattery();
  lkMarkSettings();
  lkMarkKeep();
  if (window.lkClockAsked) { window.lkClockAsked = false; lkShowClock(true); }   // ?go=clock arrived before this file
  window.lkStyled();   // spacing and dim for the look already on screen
  if (lk.spacing.line !== 'normal' || lk.spacing.letter !== 'normal' || lk.dim !== 'off') { invalidate(); applyStyle(); }
}
lkSetup();

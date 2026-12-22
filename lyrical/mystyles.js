/* Lyrical: your own styles (20 Dec 2026, backlog S6; Miguel: "divide these by batch creation and do each batch one by
   one"). Style > Styles > Your styles: "Make your own" opens a small editor: a name, the style to start from (its
   layout, movement and letters), a background colour, a lyrics colour and a font, with a live preview card. Save
   uses it at once. Each card of your own has an Edit button (Delete is in the editor, with Undo).
   - What a style of your own is, how it is kept (lyricsScreen.myStyles, at most 12; lyricsScreen.myStyle = the one
     on) and how its colours are made readable (myPalette) live in lyrical.js, next to album colours, so the first
     paint of a visit is already in it and the TV can show the phone's. This file is only the cards and the editor.
   - Contrast is never left to the colour picked: the editor says when a colour was moved to read well, and by how
     much the current line now contrasts with the background.
   - Song rules, shuffle and presets (looks.js) still keep built-in styles: a style of your own stays on for every
     song whose look is the style it was made from.
   Reads lyrical.js's page globals (STYLES, FONTS, GROUPS, FONT_GROUPS, MY, myStyles, myOn, myPalette, coverVars,
   styleCard, currentStyle, currentFont, applyStyle, store, KEY, toast, UNDO_MS, toastTimer, contrast, rgbOf, $).
   CSS and markup are injected here. Nothing runs on the TV. */
(() => {
  'use strict';
  if (typeof TV === 'undefined' || TV) return;

  const MY_BG = [['Ink', '#0D0B0A'], ['Navy', '#14213D'], ['Forest', '#12372A'], ['Plum', '#3A1636'],
    ['Rust', '#7A2E12'], ['Paper', '#F4EFE6'], ['Sand', '#E8D5B0'], ['Sky', '#CFE3F5']];
  const MY_INK = [['White', '#FBFBFA'], ['Yellow', '#FFE45C'], ['Pink', '#FF9ACB'], ['Mint', '#7FE3C2'],
    ['Blue', '#8EC5FF'], ['Orange', '#FF8A3D'], ['Berry', '#B0225F'], ['Ink', '#0D0B0A']];
  const PENCIL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13 7 4 4"/></svg>';
  const my = { draft: null, editing: null };

  /* ---------- Cards ---------- */
  const fontOf = (d) => (d.font && Object.hasOwn(FONTS, d.font) ? d.font : STYLES[d.base].font);
  function myArt(d) {
    const art = styleCard(d.base).querySelector('.tile-art');
    art.dataset.font = fontOf(d);
    for (const [k, v] of Object.entries(coverVars(d.base, myPalette(d.bg, d.ink)) || {})) art.style.setProperty(k, v);
    return art;
  }
  function myCard(d) {
    const wrap = document.createElement('div');
    wrap.className = 'card';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tile'; btn.dataset.pickMine = d.id;
    const name = document.createElement('span');
    name.className = 'tile-name'; name.textContent = d.name;
    btn.append(myArt(d), name);
    const edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'fav my-edit'; edit.dataset.myEdit = d.id;
    edit.setAttribute('aria-label', 'Edit ' + d.name);
    edit.innerHTML = PENCIL_SVG;   // fixed markup
    wrap.append(btn, edit);
    return wrap;
  }
  function myRender() {
    const host = $('myBlock');
    const list = myStyles();
    const h = document.createElement('h3');
    h.className = 'grp'; h.id = 'grp-style-mine';
    h.append('Your styles');
    const n = document.createElement('span'); n.className = 'n'; n.textContent = String(list.length); n.setAttribute('aria-hidden', 'true');
    h.append(n);
    const grid = document.createElement('div');
    grid.className = 'tiles';
    for (const d of list) grid.appendChild(myCard(d));
    const add = document.createElement('button');
    add.type = 'button'; add.className = 'tile my-new'; add.id = 'myNew';
    const art = document.createElement('span'); art.className = 'my-plus'; art.setAttribute('aria-hidden', 'true'); art.textContent = '+';
    const name = document.createElement('span'); name.className = 'tile-name'; name.textContent = 'Make your own';
    add.append(art, name);
    grid.appendChild(add);
    host.replaceChildren(h, grid);
    myMark();
  }
  function myMark() {
    const on = myOn();
    document.querySelectorAll('#myBlock [data-pick-mine]').forEach((b) => b.setAttribute('aria-pressed', String(!!on && b.dataset.pickMine === on.id)));
  }
  window.myMark = myMark;

  function myUse(d) {
    store.set(MY.on, d.id);
    currentStyle = d.base; currentFont = fontOf(d);
    store.set(KEY.style, currentStyle); store.set(KEY.font, currentFont);
    applyStyle();
  }

  /* ---------- Editor ---------- */
  function myOpen(d) {
    const list = myStyles();
    if (!d && list.length >= MY.max) { toast(`You can keep ${MY.max} styles of your own. Edit or delete one first.`); return; }
    my.editing = d ? d.id : null;
    const base = currentStyle === 'night' ? 'ink' : currentStyle;
    my.draft = d ? { ...d } : { id: '', name: '', base, bg: MY_BG[0][1], ink: MY_INK[1][1], font: '' };
    $('myTitle').textContent = d ? 'Edit your style' : 'Make your own style';
    $('myName').value = my.draft.name;
    $('myName').placeholder = 'My style ' + (list.length + 1);
    $('myBase').value = my.draft.base;
    $('myFont').value = my.draft.font || '';
    $('myDelete').hidden = !d;
    $('myMsg').textContent = '';
    myDraw();
    $('myDialog').showModal();
    $('myName').focus();
  }
  function myClose() { if ($('myDialog').open) $('myDialog').close(); }
  function myDraw() {
    const d = my.draft;
    loadFont(fontOf(d));
    $('myPreview').replaceChildren(myArt(d));
    $('myBg').value = d.bg.toLowerCase(); $('myBgHex').textContent = d.bg.toUpperCase();
    $('myInk').value = d.ink.toLowerCase(); $('myInkHex').textContent = d.ink.toUpperCase();
    document.querySelectorAll('#myBgSw button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === d.bg.toUpperCase())));
    document.querySelectorAll('#myInkSw button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === d.ink.toUpperCase())));
    const pal = myPalette(d.bg, d.ink);
    const ratio = contrast(rgbOf(pal.cur), rgbOf(pal.bg));
    const notes = [];
    if (pal.moved.ink) notes.push(`The lyrics colour is made ${pal.dark ? 'lighter' : 'darker'} so the current line reads clearly.`);
    if (pal.moved.bg) notes.push(`The background is made ${pal.dark ? 'darker' : 'lighter'} so every line reads clearly.`);
    notes.push(`Current line ${ratio.toFixed(1)}:1 against the background (4.5:1 is the minimum).`);
    $('myNote').textContent = notes.join(' ');
  }
  function mySave() {
    const d = my.draft;
    const list = myStyles();
    d.name = ($('myName').value.trim() || $('myName').placeholder).slice(0, 30);
    if (my.editing) {
      const at = list.findIndex((x) => x.id === my.editing);
      if (at < 0) { $('myMsg').textContent = 'That style was deleted. Save it as a new one?'; my.editing = null; $('myDelete').hidden = true; return; }
      list[at] = { ...d, id: my.editing };
    } else {
      if (list.length >= MY.max) { $('myMsg').textContent = `You can keep ${MY.max} styles of your own. Delete one first.`; return; }
      d.id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ ...d });
    }
    store.set(MY.list, JSON.stringify(list));
    const saved = list.find((x) => x.id === (my.editing || d.id));
    myClose();
    myRender();
    myUse(saved);
    toast(`${saved.name} is on.`);
  }
  function myDelete() {
    const id = my.editing;
    const before = store.get(MY.list), wasOn = store.get(MY.on);
    const list = myStyles(), gone = list.find((x) => x.id === id);
    if (!gone) { myClose(); return; }
    store.set(MY.list, JSON.stringify(list.filter((x) => x.id !== id)));
    if (wasOn === id) store.del(MY.on);
    myClose();
    myRender();
    applyStyle();   // back to the style it was made from, in that style's colours
    toast(`${gone.name} deleted.`, UNDO_MS);
    const undo = document.createElement('button');
    undo.type = 'button'; undo.textContent = 'Undo';
    undo.setAttribute('aria-label', 'Undo, keep ' + gone.name);
    undo.addEventListener('click', () => {
      clearTimeout(toastTimer); $('toast').hidden = true;
      if (before) store.set(MY.list, before);
      if (wasOn) store.set(MY.on, wasOn);
      myRender(); applyStyle();
    });
    $('toast').append(' ', undo);
  }

  /* ---------- Markup and CSS ---------- */
  const MY_CSS = `
    #myBlock:empty { display: none; }
    .my-new { min-height: 148px; }
    .my-plus {
      display: flex; align-items: center; justify-content: center; height: 100px; font-size: 40px; font-weight: 300; line-height: 1;
      color: var(--site-ink); background: var(--site-bg); box-shadow: inset 0 0 0 1px var(--site-line-strong);
      border-radius: var(--site-radius-card) var(--site-radius-card) 0 0;
    }
    .my-edit svg { fill: none; }
    .my-edit svg path { stroke-linecap: round; }
    #myDialog {
      width: min(560px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; border: 0;
      border-radius: var(--site-radius-card); background: var(--site-bg); color: var(--site-ink); overflow: hidden; cursor: default;
      box-shadow: 0 0 0 1px var(--site-line-2), 0 24px 64px color-mix(in srgb, var(--site-ink) 30%, transparent);
    }
    #myDialog::backdrop { background: color-mix(in srgb, var(--site-ink) 62%, transparent); }
    #myDialog [hidden] { display: none !important; }
    #myDialog .pick { max-height: calc(100dvh - 32px); }
    .my-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 12px 20px; display: flex; flex-direction: column; gap: 12px; }
    .my-prev .tile-art { height: 130px; border-radius: var(--site-radius-panel); box-shadow: 0 0 0 1px var(--site-line-2); }
    .my-note, .my-hint { margin: 0; font-size: var(--site-t-sm); color: var(--site-muted); }
    #myDialog .my-f { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; border: 0; min-width: 0; color: var(--site-ink); font-size: 15px; font-weight: 400; }
    .my-f > span, .my-f > legend { font-weight: 600; font-size: 15px; padding: 0; }
    .my-f > legend { margin-bottom: 10px; }   /* a legend takes no part in the gap, and the picked colour's ring touched it */
    #myDialog .my-f input[type="text"], #myDialog .my-f select {
      min-height: 48px; padding: 0 12px; font: inherit; font-size: 16px; color: var(--site-ink); background: var(--site-bg);
      border: 0; border-radius: var(--site-radius-chip); box-shadow: inset 0 0 0 1px var(--site-line-strong);
    }
    .my-sw { display: flex; flex-wrap: wrap; gap: 6px; }
    .my-sw button {
      width: 44px; height: 44px; padding: 0; border-radius: 50%; background: var(--c);
      box-shadow: inset 0 0 0 1px var(--site-line-strong);
    }
    .my-sw button[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--site-bg), 0 0 0 4px var(--site-lead); }
    #myDialog .my-pick { display: flex; align-items: center; gap: 10px; min-height: 48px; margin: 0; font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 400; color: var(--site-ink); }
    #myDialog .my-pick input { flex: none; width: 56px; height: 44px; padding: 0; border: 0; border-radius: var(--site-radius-chip); background: none; box-shadow: none; cursor: pointer; }
    .my-f input:focus-visible, .my-f select:focus-visible, .my-sw button:focus-visible, .my-pick input:focus-visible, .my-bar button:focus-visible {
      outline: 2px solid var(--site-lead-ink); outline-offset: 2px;
    }
    .my-bar { flex: none; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; padding: 10px 20px; border-top: 1px solid var(--site-line); }
    .my-bar button { min-height: 48px; padding: 0 16px; background: transparent; color: var(--site-ink); box-shadow: inset 0 0 0 1px var(--site-ink); font-weight: 500; }
    .my-bar #mySave { background: var(--site-ink); color: var(--site-bg); box-shadow: none; }
    .my-bar p { margin: 0; flex: 1 1 100%; font-size: var(--site-t-sm); }
    .my-bar p:empty { display: none; }
  `;
  function mySetup() {
    const css = document.createElement('style');
    css.textContent = MY_CSS;
    document.head.append(css);

    const block = document.createElement('div');
    block.id = 'myBlock';
    $('styleGroups').before(block);

    const d = document.createElement('dialog');
    d.id = 'myDialog'; d.setAttribute('aria-labelledby', 'myTitle');
    d.innerHTML = '<div class="pick">' +
      '<header><div class="sheet-title"><h2 id="myTitle">Make your own style</h2></div><button id="myClose" type="button">Close</button></header>' +
      '<div class="my-body">' +
      '<div id="myPreview" class="my-prev" aria-hidden="true"></div>' +
      '<p id="myNote" class="my-note" role="status"></p>' +
      '<label class="my-f"><span>Name</span><input id="myName" type="text" maxlength="30" autocomplete="off" spellcheck="false"></label>' +
      '<label class="my-f"><span>Start from</span><select id="myBase"></select></label>' +
      '<p class="my-hint">The layout, the way lines move and the letters come from this style.</p>' +
      '<fieldset class="my-f"><legend>Background</legend><div class="my-sw" id="myBgSw"></div>' +
      '<label class="my-pick"><input id="myBg" type="color" aria-describedby="myBgHex"> Any colour <span id="myBgHex"></span></label></fieldset>' +
      '<fieldset class="my-f"><legend>Lyrics colour</legend><div class="my-sw" id="myInkSw"></div>' +
      '<label class="my-pick"><input id="myInk" type="color" aria-describedby="myInkHex"> Any colour <span id="myInkHex"></span></label></fieldset>' +
      '<label class="my-f"><span>Font</span><select id="myFont"></select></label>' +
      '</div>' +
      '<div class="my-bar"><button id="mySave" type="button">Save and use</button><button id="myDelete" type="button">Delete</button>' +
      '<p id="myMsg" role="status"></p></div></div>';
    document.body.append(d);

    // Start from: every style but Night (which keeps its own dim colours), in the Style panel's groups
    const base = $('myBase');
    for (const g of GROUPS) {
      const og = document.createElement('optgroup'); og.label = g;
      for (const id of Object.keys(STYLES).filter((k) => STYLES[k].group === g && k !== 'night')) {
        const o = document.createElement('option'); o.value = id; o.textContent = STYLES[id].name; og.append(o);
      }
      base.append(og);
    }
    const font = $('myFont');
    const own = document.createElement('option'); own.value = ''; own.textContent = 'The style’s own'; font.append(own);
    for (const g of FONT_GROUPS) {
      const og = document.createElement('optgroup'); og.label = g;
      for (const k of Object.keys(FONTS).filter((f) => FONTS[f].group === g)) {
        const o = document.createElement('option'); o.value = k; o.textContent = FONTS[k].name; og.append(o);
      }
      font.append(og);
    }
    const swatches = (host, list, what) => {
      for (const [name, c] of list) {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.c = c; b.style.setProperty('--c', c);
        b.setAttribute('aria-label', `${name} ${what}`);
        host.append(b);
      }
    };
    swatches($('myBgSw'), MY_BG, 'background');
    swatches($('myInkSw'), MY_INK, 'lyrics');

    $('myBgSw').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { my.draft.bg = b.dataset.c; myDraw(); } });
    $('myInkSw').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { my.draft.ink = b.dataset.c; myDraw(); } });
    $('myBg').addEventListener('input', (e) => { my.draft.bg = e.target.value.toUpperCase(); myDraw(); });
    $('myInk').addEventListener('input', (e) => { my.draft.ink = e.target.value.toUpperCase(); myDraw(); });
    base.addEventListener('change', () => { my.draft.base = base.value; myDraw(); });
    font.addEventListener('change', () => { my.draft.font = font.value; myDraw(); });
    $('mySave').addEventListener('click', mySave);
    $('myDelete').addEventListener('click', myDelete);
    $('myClose').addEventListener('click', myClose);
    d.addEventListener('keydown', (e) => { e.stopPropagation(); });   // Escape closes this, not the Style panel too
    d.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === d) myClose(); });   // a tap on the backdrop

    block.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'myNew') { myOpen(null); return; }
      if (b.dataset.myEdit) { const x = myStyles().find((s) => s.id === b.dataset.myEdit); if (x) myOpen(x); return; }
      if (b.dataset.pickMine) { const x = myStyles().find((s) => s.id === b.dataset.pickMine); if (x) myUse(x); }
    });
    myRender();
    window.myRender = myRender;
  }
  mySetup();
})();

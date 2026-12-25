/* Lyrical: favourites per Spotify account (25 Dec 2026).
   Starred styles and fonts belong to the Spotify account that is signed in: another account on the same device has its
   own, and the same account finds its stars on every device. Nothing to switch on and no Lyrical key.
   - The rest of Lyrical still reads and writes one list of each kind (KEY.favStyles, KEY.favFonts, `favs`): the ones of
     the account in use. This file keeps every account's list beside them and swaps them when the account changes.
   - A list is { id: when it was starred (ms), or minus the time the star was taken off }, so two devices' changes go
     together star by star: the later change wins, and nothing starred on one device is lost to the other.
   - Where: on this device (AC.lists), and on the music Worker (POST music.jiomiguelong.uk/lyrical/favs, see
     _not-for-repo/music-worker), which asks Spotify whose the sign-in is and keeps only the names and times, under a
     hash of the account's id. The Spotify access token goes in the request for that check and is never stored there.
     Without the Worker's route (404) or a connection, the lists stay per account on this device.
   - When: 2 s after opening (at once after a new sign-in), 3 s after a star, on coming back to Lyrical and on opening the Style panel (at most once
     a minute for those two). No request while the lyrics simply show.
   - Favourites from before this (no owner yet) go to the first account to use the device. They count as older than any
     change, so a star taken off elsewhere since stays off.
   - AC.shown is what this file last put in KEY.fav*, so stars changed before the account was known can be told apart
     from styles this version of Lyrical doesn't have (yet).
   - A backup file adds its favourites and never takes any away, as that would reach every device of the account.
   - The TV has no favourites: it shows what the phone sends.
*/
(() => {
  'use strict';
  if (TV) return;
  const API = 'https://music.jiomiguelong.uk/lyrical/favs';
  const AC = { owner: 'lyricsScreen.favOwner', lists: 'lyricsScreen.favAccounts', shown: 'lyricsScreen.favShown' };
  const KINDS = { style: [KEY.favStyles, STYLES], font: [KEY.favFonts, FONTS] };
  const OPEN_MS = 2000, CHANGE_MS = 3000, AGAIN_MS = 60000, RETRIES = 3;
  const ac = { user: '', busy: false, again: false, timer: 0, waiting: false, last: 0, tries: 0, state: '' };
  const signIn = () => store.json(KEY.tokens);

  /* ---------- The lists ---------- */
  const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  function listOf(x) {
    const out = { style: {}, font: {} };
    for (const kind of Object.keys(out)) {
      for (const [id, t] of Object.entries(obj(obj(x)[kind]))) if (/^[A-Za-z0-9-]{1,40}$/.test(id) && Number.isFinite(t) && t) out[kind][id] = t;
    }
    return out;
  }
  // Read afresh each time: Lyrical may be open twice (the app and a browser tab).
  // Where the device won't save (storage full or blocked) the lists live in memory for this visit.
  let unsaved = null;
  const readAll = () => unsaved || obj(store.json(AC.lists));
  const readList = (user) => { const all = readAll(); return listOf(Object.hasOwn(all, user) ? all[user] : null); };
  function saveList(user, list) {
    const all = { ...readAll(), [user]: list }, text = JSON.stringify(all);
    store.set(AC.lists, text);
    unsaved = store.get(AC.lists) === text ? null : all;
  }
  const at = (map, id) => (Object.hasOwn(map, id) ? map[id] : 0);
  // Later than whatever is there, even if this device's clock is behind the one that wrote it.
  const mark = (map, id, starred, now = Date.now()) => { const t = Math.max(now, Math.abs(at(map, id)) + 1); map[id] = starred ? t : -t; };
  const star = (map, id, i, all) => { if (!(at(map, id) > 0)) mark(map, id, true, Date.now() - all.length + i); };   // several at once, in order
  const starred = (map, known) => Object.keys(map).filter((id) => map[id] > 0 && Object.hasOwn(known, id))
    .sort((a, b) => map[a] - map[b] || (a < b ? -1 : 1));   // oldest first, the same on every device

  // The list on screen and in KEY.fav*: the account's.
  function show(list) {
    let changed = false;
    const shown = {};
    for (const [kind, [key, known]] of Object.entries(KINDS)) {
      const ids = shown[kind] = starred(list[kind], known), text = JSON.stringify(ids);
      if (store.get(key) !== text) store.set(key, text);
      if (JSON.stringify(favs[kind]) === text) continue;
      favs[kind] = ids;
      changed = true;
      // The Favourites row grows or shrinks above whatever is being looked at: keep that where it is.
      const body = document.querySelector('#styleSheet .sheet-body');
      const first = document.querySelector(`#${kind}Groups > :not(.fav-block)`);
      const before = first?.getBoundingClientRect().top;
      renderFavs(kind);
      if (body && first) body.scrollTop += first.getBoundingClientRect().top - before;
    }
    store.set(AC.shown, JSON.stringify(shown));
    if (changed) { markChooser(); lkMarkSettings(); }
  }

  // The signed-in account takes over this device's favourites.
  function adopt(user) {
    if (ac.user === user) return;
    const owner = store.get(AC.owner), list = readList(user), shown = obj(store.json(AC.shown));
    for (const [kind, [key, known]] of Object.entries(KINDS)) {
      if (store.get(key) === null) continue;   // nothing saved here
      const here = loadFavs(key, known), map = list[kind];
      const base = Array.isArray(shown[kind]) ? shown[kind].filter((id) => Object.hasOwn(known, id)) : [];
      if (!owner) { here.forEach((id, i) => { if (!at(map, id)) map[id] = i + 1; }); continue; }   // from before accounts
      // Changed since the sign-in, before the account was known. Another account's own stars stay out of it.
      here.filter((id) => !base.includes(id)).forEach((id, i, all) => star(map, id, i, all));
      if (owner === user) base.filter((id) => !here.includes(id)).forEach((id) => mark(map, id, false));
    }
    if (owner && owner !== user) findForget();   // the searchable lyrics are of the other account's songs
    ac.user = user;
    store.set(AC.owner, user);
    saveList(user, list);
    show(list);
  }

  // Whose sign-in this is: asked once, then kept with the sign-in itself (saveTokens), so a new sign-in asks again.
  async function whoami() {
    const t = signIn();
    if (!t || t.user) return t?.user || '';
    const me = await spotify('GET', '/me');
    const now = signIn();   // the call may have renewed it
    if (!now || typeof me?.id !== 'string' || !me.id) return '';
    now.user = me.id;
    now.name = String(me.display_name || me.id).slice(0, 60);
    store.set(KEY.tokens, JSON.stringify(now));
    return now.user;
  }

  /* ---------- The Worker ---------- */
  function schedule(ms) { clearTimeout(ac.timer); ac.waiting = true; ac.timer = setTimeout(run, ms); }
  async function run() {
    clearTimeout(ac.timer); ac.waiting = false;
    if (ac.busy) { ac.again = true; return; }
    if (!signIn()) return;
    ac.busy = true;
    let ok = false;
    try {
      const user = await whoami();
      if (!user) return;
      adopt(user);
      say();
      const res = await fetch(API, {
        method: 'POST', body: JSON.stringify({ token: await accessToken(), favs: readList(user) }),
        headers: { 'Content-Type': 'text/plain' }, credentials: 'omit', cache: 'no-store',
      });
      ok = res.ok || res.status === 404 || res.status === 429;   // no route yet, or today's changes used up: no use asking again soon
      ac.state = res.ok ? 'ok' : res.status === 404 ? 'device' : 'later';
      if (res.ok) take(user, listOf((await res.json()).favs));
    } catch (err) {
      ok = err.code === 'signed_out';   // the poll shows the set-up screen for that
      if (!ok) noteError('Favourites', err);
      ac.state = 'later';
    } finally {
      ac.busy = false; ac.last = Date.now();
      ac.tries = ok ? 0 : ac.tries + 1;
      say();
      if (ac.again) { ac.again = false; schedule(CHANGE_MS); }
      else if (!ok && ac.tries <= RETRIES) schedule(AGAIN_MS);
    }
  }
  // The account's list from the Worker, with anything starred here while it was on its way.
  function take(user, got) {
    const list = readList(user);
    let news = false;
    for (const kind of Object.keys(KINDS)) {
      for (const [id, t] of Object.entries(got[kind])) {
        const mine = at(list[kind], id);
        if (Math.abs(t) > Math.abs(mine) || (Math.abs(t) === Math.abs(mine) && t > mine)) { list[kind][id] = t; news = true; }
      }
    }
    if (!news) return;
    saveList(user, list);
    if (signIn()?.user === user) show(list);
  }

  /* ---------- Changes, and Settings > Spotify account ---------- */
  function change(fn) {
    if (!ac.user || signIn()?.user !== ac.user) return;   // not known yet: adopt() takes in what changed
    const list = readList(ac.user);
    fn(list);
    saveList(ac.user, list);
    show(list);
    ac.tries = 0;
    schedule(CHANGE_MS);
  }
  window.favToggled = (kind, id, on) => change((list) => mark(list[kind], id, on));   // toggleFav()
  window.favsLoaded = () => change((list) => {   // a backup file has just written KEY.fav*
    for (const [kind, [key, known]] of Object.entries(KINDS)) loadFavs(key, known).forEach((id, i, all) => star(list[kind], id, i, all));
  });
  // Hand-over: the favourites about to arrive with the sign-in are that account's, not those of whoever used this screen.
  window.favsNewOwner = () => { if (store.get(AC.owner)) [AC.owner, AC.shown, KEY.favStyles, KEY.favFonts].forEach((k) => store.del(k)); };

  function say() {
    const note = $('acNote'), t = signIn();
    if (!note || !t?.user) return;
    note.textContent = `Connected as ${t.name || t.user}. ` + ({
      ok: 'Your favourite styles and fonts are saved to this account, so you’ll find them wherever you sign in to Lyrical.',
      later: 'Your favourite styles and fonts are saved here for this account. Lyrical couldn’t reach the server, so your other devices will get them later.',
    }[ac.state] || 'Your favourite styles and fonts are saved for this account on this device.');
  }

  const fresh = () => { if (signIn() && Date.now() - ac.last > AGAIN_MS) { ac.tries = 0; run(); } };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fresh();
    else if (ac.waiting && ac.last) run();   // a star given just before leaving
  });
  $('btnStyle').addEventListener('click', fresh);
  window.accountReady = () => schedule(signIn()?.user ? OPEN_MS : 0);   // main(), once signed in; at once when it is a new sign-in
  if (signIn()?.user) adopt(signIn().user);
  say();
  if (started) window.accountReady();
  window.accountState = () => ({ ...ac, timer: undefined });   // for tests
})();

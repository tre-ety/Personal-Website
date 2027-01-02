/* Lyrical: Medley, the Special style that goes through all the others (25 Dec 2026; Miguel: "a mixture of all current special
   styles", and "make that a different mixed style, keep current one": Mixed type is another style and stays as it was).
   Every three or four lines are drawn in another Special style: its layout, movement, font, colours, background and clock.

   - The styles are whatever the Special group holds, so one added to or taken out of it joins or leaves by itself.
   - They are dealt like cards: all of them once, in an order of the song's own, before any comes back. The order comes from the
     song, so a line looks the same each time it is played, after a jump back, and on the TV.
   - The past ten styles are never among the next ten (Miguel, 1 Jan 2027; four until that evening), so any twenty styles in a row
     are all different. This comes before every other rule here. deal() sees to it within a song, choruses too; fresh() checks each new line against what
     was really on screen, for the next song, a jump ahead and lines that went by behind a dialog. The one exception is a jump
     back: a line you have already seen keeps its style.
   - A style stays for three or four lines, which of the two being chance (Miguel, 2 Jan 2027), but the same each time the song
     is played. A break does not count as a line, and never changes the style.
   - A line that comes back (a chorus) and begins a new style gets the one it had, unless that was one of the last nineteen:
     so only in a song of some seventy lines or more.
   - A style stays at least HOLD ms, so that a very quick verse can still be read.
   - Nothing changes style while the lyrics are dragged to read ahead or behind an open dialog.
   How a style is put on: `worn`, shownStyle() and shownFont() in lyrical.js. All the grounds are dark, so a change of style is never a flash of light: keep that so when a Special style is added. */
(() => {
  'use strict';
  const HOLD = 1800;
  const STAY = [3, 4];   // how many lines a style is kept for: one or the other, at random (Miguel, 2 Jan 2027; one line until then)
  const GAP = 19;   // how many other styles come before one is back: the past ten and the next ten, less itself
  const gapOf = (all) => Math.min(GAP, all.length - 1);   // with fewer than twenty styles, as many as there are
  const parts = () => Object.keys(STYLES).filter((id) => STYLES[id].group === 'Special' && !STYLES[id].mix && LAYOUTS[STYLES[id].layout]);
  // Rebus is about its pictures, so it waits for a line that has one.
  const suits = (id, text) => id !== 'rebus' || text.split(/\s+/).some((w) => window.spKit?.pictureFor(w, true));
  const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  function dice(seed) {   // the same numbers for the same song (mulberry32)
    let a = 0;
    for (const c of seed) a = Math.imul(a ^ c.codePointAt(0), 0x5BD1E995) ^ (a >>> 15);
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /* The style of every line of a song. */
  function deal(lines, seed, all) {
    const roll = dice(seed), stay = dice(seed + ' stay'), out = [], had = new Map();
    let deck = [], last = '', since = -Infinity, left = 0;   // left: lines this style still has
    const recent = [];   // the styles dealt so far, the newest first
    const tooSoon = (id) => recent.slice(0, gapOf(all)).includes(id);
    const draw = (text) => {
      const at = () => deck.findIndex((id) => !tooSoon(id) && suits(id, text));
      let k = at();
      if (k < 0) {   // none left that goes with this line: a freshly shuffled pack under what is left
        const pack = [...all];
        for (let i = pack.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; }
        const fresh = pack.filter((id) => !deck.includes(id)), soon = recent.slice(0, Math.floor(all.length / 3));
        deck.push(...fresh.filter((id) => !soon.includes(id)), ...fresh.filter((id) => soon.includes(id)));   // the ones just seen go to the bottom
        k = at();
      }
      if (k < 0) k = deck.findIndex((id) => !tooSoon(id));   // a very small group, and only Rebus is left
      return deck.splice(k, 1)[0];
    };
    lines.forEach((line, i) => {
      const words = plain(line.text || '');
      if (last && (!line.text || --left > 0 || line.t - since < HOLD)) { out.push(last); return; }   // a break, its next line, or too soon
      const before = had.get(words), id = before && !tooSoon(before) ? before : draw(line.text || '');
      if (words && !before) had.set(words, id);
      if (line.text) { since = line.t; left = STAY[Math.floor(stay() * STAY.length)]; }
      out.push(last = id);
      recent.unshift(id);
    });
    return out;
  }

  let shown = [];   // the styles that have been on screen, the newest first
  const dealt = { lines: null, all: '', list: [], track: null, far: -1, swaps: new Map() };   // far: the furthest line seen; swaps: see fresh()
  function styleOf(lines, i) {
    const all = parts();
    if (dealt.track !== player.trackId) Object.assign(dealt, { lines: null, track: player.trackId, far: -1, swaps: new Map() });
    if (dealt.lines !== lines || dealt.all !== all.join()) {
      if (dealt.lines === lines) {   // more styles have arrived (later.js): the lines already seen, and the one on screen to its end, stay as they were
        let end = dealt.far + 1; while (end && end < lines.length && dealt.list[end] === dealt.list[dealt.far]) end++;
        dealt.list.slice(0, end).forEach((id, j) => dealt.swaps.set(j, id));
      }
      Object.assign(dealt, { lines, all: all.join(), list: all.length ? deal(lines, player.trackId || '', all) : [] });
      dealt.swaps.forEach((id, j) => { if (j < lines.length && all.includes(id)) dealt.list[j] = id; });
      new Set(all.map((id) => STYLES[id].font)).forEach(warmFont);   // here before their line is
    }
    return dealt.list[Math.max(0, Math.min(lines.length - 1, i))] || '';
  }
  /* The style for the line now sung. One that was on screen too recently is swapped for another, for as many lines as it was dealt. */
  function fresh(lines, i) {
    const id = styleOf(lines, i), n = Math.max(0, i);
    if (n === 0 && dealt.far > 0) dealt.far = -1;   // the song from the top again
    const far = dealt.far;
    if (n <= far) return id;   // seen before, or still the same line
    dealt.far = n;
    const list = dealt.list, all = parts(), near = shown.slice(0, gapOf(all));
    if (!near.includes(id) || (far >= 0 && id === worn && list.slice(far, n).every((x) => x === id))) return id;
    let end = n; while (list[end] === id) end++;
    const ahead = [];   // the styles that come next
    for (let j = end; j < list.length && ahead.length < GAP; j++) if (list[j] !== ahead.at(-1)) ahead.push(list[j]);
    const fit = all.filter((x) => !near.includes(x) && suits(x, lines[n].text || '')), clear = fit.filter((x) => !ahead.includes(x)), unused = clear.filter((x) => !list.includes(x));
    const from = [unused, clear, fit].find((x) => x.length);
    if (!from) return id;
    const other = from[Math.floor(dice(player.trackId + n)() * from.length)];
    for (let j = n; j < end; j++) { list[j] = other; dealt.swaps.set(j, other); }
    return other;
  }
  window.medleyAt = (i) => (STYLES[currentStyle].mix && player.lyrics.lines?.length ? styleOf(player.lyrics.lines, i) : '');

  /* The colours of every style, worked out between lines (on a tablet it takes about as long as drawing the line). They are
     read from `probe`, an element that is never shown, so the style on screen is left alone. */
  const probe = document.createElement('i');
  probe.hidden = true; probe.dataset.mix = '';
  document.body.append(probe);
  const ready = { gen: -1, of: new Map(), timer: 0 };
  function coloursOf(id) {
    if (ready.gen !== coloursGen) { ready.gen = coloursGen; ready.of.clear(); }
    if (!ready.of.has(id)) {
      probe.dataset.style = id;
      const set = coloursFor(id, probe);
      ready.of.set(id, { set, bg: set['--bg'] || getComputedStyle(probe).getPropertyValue('--bg').trim() });
    }
    return ready.of.get(id);
  }
  function prepare() {
    clearTimeout(ready.timer);
    if (!STYLES[currentStyle].mix) return;
    const id = parts().find((p) => ready.gen !== coloursGen || !ready.of.has(p));
    if (id) { coloursOf(id); ready.timer = setTimeout(prepare, 60); }
  }

  function wear(id) {
    if (id === worn) return;
    worn = id;
    if (id && id !== shown[0]) shown = [id, ...shown].slice(0, GAP);
    root.dataset.style = shownStyle();
    if (root.dataset.font !== shownFont()) { root.dataset.font = shownFont(); loadFont(shownFont()); }
    window.lkStyled?.();   // the spacing chosen, on top of this font's own
    applyAlbum(id ? coloursOf(id) : undefined);
    if (parts().some((p) => !ready.of.has(p))) { clearTimeout(ready.timer); ready.timer = setTimeout(prepare, 400); }   // once this line is up
  }
  /* Called by render() before a line is drawn. */
  window.medleyWear = () => {
    const L = player.lyrics;
    if (L.kind === 'loading') return;   // between two songs: as it is
    if (!player.trackId || !L.lines?.length || (L.kind !== 'synced' && L.kind !== 'plain')) { wear(''); return; }
    const view = currentView();
    if (worn && STYLES[worn] && (view.reading || behindDialog())) return;
    wear(fresh(L.lines, view.idx));
  };
  styleHere();
})();

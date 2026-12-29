/* Lyrics timing (26 Dec 2026, Miguel: "improve timings of lyrics and all that similar"). The sums behind it: nothing here
   draws or fetches. Loaded before lyrical.js, which calls these and lends them parseLrc and lyricsfileLrc. Three parts:
   1. withWordTimes(): real word times from another LRCLIB version of the same recording, when ours has none.
   2. wordEstimate(): when each word is sung, for the lines that have no word times.
   3. tapOffset(): how early or late the lyrics are, from someone tapping along to the lines.
   The numbers were fitted and checked on 170 songs from Miguel's playlists with real word times, and on 79 other songs
   timed word by word by hand (JamendoLyrics). HANDOVER.md, Lyrics screen > "Timing check", has the results, and why Lyrical
   does not move a song to where most LRCLIB versions put it (most of them are copies of one another). */
'use strict';

const timingNorm = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const sungLines = (lines) => lines.filter((l) => l.text);

/* ---------- 1. Word times from another version ---------- */
const SAME_LENGTH_S = 1.5;     // further from the song's own length than this, it may be another recording
const LONGER_S = 6;            // ... but up to this it may only have a longer ending: taken when nearly every line has its pair
const SAME_WORDS = 0.93;       // share of words two versions must have in common
const SAME_PLACE_MS = 1000;    // their lines may start this far apart on average ...
const SAME_SPREAD_MS = 250;    // ... but by about the same amount all through the song

/* Pairs of the same line in two versions, [index in a, index in b], in order. A line the other version splits, joins or
   spells another way has no pair. */
function pairLines(a, b) {
  const kb = b.map((l) => timingNorm(l.text)), out = [];
  let j = 0;
  a.forEach((l, i) => {
    const k = timingNorm(l.text);
    if (!k) return;
    for (let x = j; x < Math.min(b.length, j + 8); x++) {
      if (kb[x] === k && Math.abs(b[x].t - l.t) < 6000) { out.push([i, x]); j = x + 1; break; }
    }
  });
  return out;
}
// How much two lists share, from 0 to 1, in any order.
function shareOf(a, b) {
  const left = new Map();
  for (const w of a) left.set(w, (left.get(w) || 0) + 1);
  let same = 0;
  for (const w of b) { const n = left.get(w); if (n) { same++; left.set(w, n - 1); } }
  return a.length + b.length ? (2 * same) / (a.length + b.length) : 0;
}
function sharedWords(a, b) {
  const words = (lines) => lines.flatMap((l) => l.text.split(/\s+/)).map(timingNorm).filter(Boolean);
  return shareOf(words(a), words(b));
}
/* The same without the spaces, three letters at a time: Filipino is written "sa'yo", "sa 'yo" and "sayo" for the same words,
   which kept versions of one recording apart (29 Dec 2026). */
function sharedLetters(a, b) {
  const threes = (lines) => { const t = lines.map((l) => timingNorm(l.text)).join(''); return Array.from({ length: Math.max(0, t.length - 2) }, (_, i) => t.slice(i, i + 3)); };
  return shareOf(threes(a), threes(b));
}
/* An LRC file with every time (lines and words) moved by ms. */
function moveLrc(lrc, ms) {
  if (!ms) return lrc;
  return lrc.replace(/([[<])(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)(?=[\]>])/g, (all, open, m, s) => {
    const c = Math.max(0, Math.round(((parseInt(m, 10) * 60 + parseFloat(s.replace(':', '.'))) * 1000 + ms) / 10));
    return open + String(Math.floor(c / 6000)).padStart(2, '0') + ':' + ((c % 6000) / 100).toFixed(2).padStart(5, '0');
  });
}
/* How far b's lines are from a's: { by: ms to add to b, spread, pairs }, or null with too few lines in common. */
function placeOf(a, b) {
  const pairs = pairLines(a, b);
  if (pairs.length < 5 || pairs.length < Math.min(sungLines(a).length, sungLines(b).length) * 0.4) return null;
  const gaps = pairs.map(([i, j]) => a[i].t - b[j].t), by = middle(gaps);
  return { by, spread: middle(gaps.map((g) => Math.abs(g - by))), pairs: pairs.length };
}
/* record: what is kept for the song (keepRecord), timed by the line. rows: LRCLIB's other versions, as its search gives them.
   Gives back a record with word times, or null when no version fits. Files with word times were also found to have the
   better line times, so the whole version is taken. */
function withWordTimes(record, rows, durationMs) {
  if (!record?.syncedLyrics || record.ws) return null;
  const ours = sungLines(parseLrc(record.syncedLyrics)), tried = new Set(), off = (r) => Math.abs((Number(r.duration) || 0) - durationMs / 1000);
  if (ours.length < 5) return null;
  const others = (rows || []).filter((r) => r?.hasWordSync && typeof r.lyricsfile === 'string' && off(r) <= LONGER_S).sort((a, b) => off(a) - off(b));
  for (const r of others) {
    const id = r.lyricsfile.slice(r.lyricsfile.indexOf('\nlines:'));
    if (tried.has(id)) continue;   // versions of a song mostly share one file of word times
    tried.add(id);
    const lrc = lyricsfileLrc(r.lyricsfile);
    const lines = lrc ? sungLines(parseLrc(lrc)) : [];
    if (lines.filter((l) => l.ws).length < lines.length * 0.8 || Math.max(sharedWords(ours, lines), sharedLetters(ours, lines)) < SAME_WORDS) continue;
    const place = placeOf(ours, lines);
    if (!place || Math.abs(place.by) > SAME_PLACE_MS || place.spread > SAME_SPREAD_MS) continue;
    if (off(r) > SAME_LENGTH_S && (place.pairs < Math.min(ours.length, lines.length) * 0.9 || Math.abs(place.by) > SAME_SPREAD_MS)) continue;
    return { ...record, syncedLyrics: lrc, ws: 1 };
  }
  return null;
}
/* The new copy of a song's lyrics, moved so its lines start where the old copy's did (for a song timed by hand). */
function inPlaceOf(old, fresh) {
  if (!old?.syncedLyrics || !fresh?.syncedLyrics || old.syncedLyrics === fresh.syncedLyrics) return fresh;
  const place = placeOf(parseLrc(old.syncedLyrics), parseLrc(fresh.syncedLyrics));
  return place && place.by ? { ...fresh, syncedLyrics: moveLrc(fresh.syncedLyrics, place.by) } : fresh;
}

/* ---------- 2. When each word is sung, estimated ---------- */
/* Before, a line's words shared the first 85% of the time to the next line by their letters, so a short line before a break
   crawled and a long word with one syllable was held too long. Now a word's share is its syllables, its letters and a rest
   after a comma or full stop, and the line lasts as long as the song's own pace says, never past that 85%. */
function syllables(word) {
  let w = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
  if (!w) return 0;
  if (/[a-z]/.test(w)) {
    // the silent endings of English: love, walked, times (not wanted, roses)
    w = w.replace(/([^aeiouy])e$/, '$1').replace(/([^aeiouytd])ed$/, '$1d').replace(/([^aeiouyszcxg])es$/, '$1s');
    return Math.max(1, (w.match(/[aeiouy]+/g) || []).length);
  }
  if (/[\u0400-\u04ff]/.test(w)) return Math.max(1, (w.match(/[аеёиоуыэюяіїє]/g) || []).length);
  return Math.max(1, [...w].length);   // Japanese, Korean, Chinese and others: about one a character
}
const wordShare = (w) => 0.5 + syllables(w) + 0.3 * [...w].length + (/[,;.!?…]$/.test(w) ? 2 : 0);
const lineShare = (text) => text.split(/\s+/).filter(Boolean).reduce((n, w) => n + wordShare(w), 0);
const paces = new WeakMap();   // a song's lines -> shares sung per ms when it is not resting
function songPace(lines) {
  if (!paces.has(lines)) {
    const rates = [];
    lines.forEach((l, i) => { if (l.text && i + 1 < lines.length) rates.push(lineShare(l.text) / Math.max(200, Math.min(8000, lines[i + 1].t - l.t))); });
    rates.sort((a, b) => a - b);
    paces.set(lines, rates.length < 4 ? 0 : rates[Math.floor(rates.length * 0.75)]);
  }
  return paces.get(lines);
}
/* The longest these words take to sing, for a short line before a long break. By the syllable: a limit of 700 ms a word, as
   the Special styles had until 29 Dec 2026, hurried Filipino's long words along (middle error 453 ms, now 371 on 9,900
   words; English 365, now 348). */
const SLOWEST_SYLLABLE_MS = 650;
const longestSung = (words) => SLOWEST_SYLLABLE_MS * words.reduce((n, w) => n + Math.max(1, syllables(w)), 0);
/* Each word's start and length in ms from the line's start, within `most`. dur: the line's time on screen. */
function wordEstimate(words, dur, most, lines) {
  const shares = words.map(wordShare), total = shares.reduce((a, b) => a + b, 0) || 1, pace = lines ? songPace(lines) : 0;
  const sung = pace ? Math.min(most, dur * 0.86, 0.93 * Math.pow(total / pace, 0.8) * Math.pow(dur, 0.2)) : Math.min(most, dur * 0.86);
  let acc = 0;
  return shares.map((s) => { const at = (acc / total) * sung; acc += s; return [at, Math.max(1, (s / total) * sung)]; });
}

/* ---------- 3. Tapping along ---------- */
const TAP_REACT_MS = 150;     // people tap a little after they hear (the same allowance as Fix lyrics > Time the lines)
const TAP_NEAR_MS = 220;      // a tap this close to a line's start belongs to it
const TAPS_NEEDED = 4;        // this many taps must fit
/* taps: song positions (ms) at which each line was heard to start. lines: the song's lines. now: the timing in use, ms.
   Gives the timing (as offsetMs: larger shows lines earlier) that puts the most taps on the start of a line, the nearest to
   the one in use when several fit; or null while the taps do not agree. */
function tapOffset(taps, lines, now) {
  const starts = sungLines(lines).map((l) => l.t), heard = taps.map((p) => p - TAP_REACT_MS);
  if (heard.length < TAPS_NEEDED || !starts.length) return null;
  const fit = (off) => heard.map((p) => { let g = Infinity; for (const t of starts) if (Math.abs(t - p - off) < Math.abs(g)) g = t - p - off; return g; });
  let best = null;
  for (const p of heard) for (const t of starts) {
    const off = t - p;
    if (Math.abs(off - now) > 5000) continue;
    const hits = fit(off).filter((g) => Math.abs(g) <= TAP_NEAR_MS);
    const score = hits.length - Math.abs(off - now) / 2500;   // a whole tap better is worth moving 2.5 s further
    if (!best || score > best.score) best = { off: off + middle(hits), n: hits.length, score };
  }
  return best && best.n >= TAPS_NEEDED && best.n >= heard.length * 0.7 ? Math.round(best.off / 10) * 10 : null;
}

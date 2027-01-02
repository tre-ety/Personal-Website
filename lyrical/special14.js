/* Lyrical: the lyric cards of the twenty-nine Special styles of 1 Jan 2027 (special11.js to special13.js). Drawn by share.js, see
   special5.js; the helpers are special10.js's (`tenth`). Each has its style's own surroundings round the lines. A clip also
   draws the card without any lines, so every one of them must cope with an empty list. */
(() => {
  'use strict';
  const { hash, clampN } = window.spKit, { weak } = window.spKit.fifth, { BARS } = window.spKit.ninth;
  const { wordsOf, put, rect, dot, strokeOf, panel, look } = window.spKit.tenth, { BIRD } = window.spKit.wash, { TOWER, ROCK, BOAT } = window.spKit.sea, { CODE, BLOOMS, LEAF, songCode } = window.spKit.thirteenth;
  const TAU = Math.PI * 2, CENTRE = { align: 'center' };
  const pic = (o, other = 'music-notes') => o.st.plan.pics[0] || other, first = (o, i) => o.B.rows[i].first;
  const clip = (o, l, t, w, h, r, fn) => { const { x } = o; x.save(); o.roundRect(x, l, t, w, h, r); x.clip(); fn(x); x.restore(); };
  const line = (o, pts, c, w, dash) => { const { x } = o; x.save(); x.strokeStyle = c; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; if (dash) x.setLineDash(dash); x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.stroke(); x.restore(); };
  const arc = (o, cx, cy, r, a, b, c, w, dash) => { const { x } = o; x.save(); x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; if (dash) x.setLineDash(dash); x.beginPath(); x.arc(cx, cy, r, a, b); x.stroke(); x.restore(); };
  const fitted = (o, s, wide, z, w) => { o.UI(z, w); return o.cut(s || '', wide); };   // cut to a width in the lettering it will be in
  const top = (o) => o.rows[0].top, midOf = (o) => o.W / 2;

  const cards = {
    calendar: look([0.9, 1.1, 1.1], (o) => {
      const { p, v, area } = o, k = v('--k0', '#6FA8FF'), hour = v('--hour', '#FF5A4F'), b = panel(o, 0.5, 0.5, v('--ev', '') || o.mix(k, 26, o.bg), 0.24), rule = v('--rule', '#2A2C35');
      rect(o, area.l, b.t - 0.4 * p, area.w, 0.03 * p, 0, rule); rect(o, area.l, b.b + 0.4 * p, area.w, 0.05 * p, 0, hour); dot(o, area.l, b.b + 0.425 * p, 0.17 * p, hour);
      clip(o, b.l, b.t, b.w, b.h, 0.24 * p, () => rect(o, b.l, b.t, 0.18 * p, b.h, 0, k)); o.say();
    }),
    cinema: look([1.1, 2.9, 2.1], (o) => {
      const { x, p, v } = o, red = v('--frame', '#9E2A2B'), dark = v('--frame-2', '#6D1B20'), k = v('--k0', '#FFD476'), b = panel(o, 1.5, 1.5, red, 0.2), u = 0.58 * p, n = Math.round(b.w / u), ink = v('--on-frame', '#FFE9C4'), title = (o.spec.title || '').toLocaleUpperCase();
      if (title) { const name = fitted(o, title, b.w * 0.7, 0.62 * p, 700), wide = x.measureText(name).width + 1.1 * p; rect(o, midOf(o) - wide / 2, b.t - 1.06 * p, wide, 1.1 * p, 0.12 * p, red); put(o, name, midOf(o), b.t - 0.3 * p, 0.62 * p, 700, ink, 'center'); }
      rect(o, b.l + 0.6 * p, b.t + 0.6 * p, b.w - 1.2 * p, b.h - 1.2 * p, 0, v('--lit', '#F3E0B2'));
      for (let i = 0; i < n; i++) for (const y of [b.t + 0.3 * p, b.b - 0.3 * p]) dot(o, b.l + (b.w * (i + 0.5)) / n, y, 0.13 * p, k);
      x.fillStyle = dark; x.beginPath(); [[b.l, b.b - 1], [b.r, b.b - 1], [b.r - 0.5 * p, b.b + 0.42 * p], [b.l + 0.5 * p, b.b + 0.42 * p]].forEach(([a, q]) => x.lineTo(a, q)); x.fill(); o.say();
    }, CENTRE),
    browser: look([0.8, 2.9, 0.8], (o) => {
      const { p, v } = o, b = panel(o, 2.9, 0.8, v('--page', '#171920'), 0.3), ctx = v('--ctx', '#A0A3AF'), k = v('--k0', '#5CC8FF');
      clip(o, b.l, b.t, b.w, b.h, 0.3 * p, () => { rect(o, b.l, b.t, b.w, 0.96 * p, 0, v('--strip', '#24262E')); rect(o, b.l + 0.3 * p, b.t + 0.2 * p, 4.2 * p, 1.2 * p, 0.2 * p, v('--page', '#171920')); });
      o.picture(pic(o), b.l + 0.72 * p, b.t + 0.6 * p, 0.44 * p, k); put(o, fitted(o, o.spec.title, 3 * p, 0.36 * p, 640), b.l + 1.1 * p, b.t + 0.74 * p, 0.36 * p, 640, o.cur);
      rect(o, b.l + 0.5 * p, b.t + 1.2 * p, b.w - 1 * p, 0.76 * p, 0.38 * p, v('--field', '#111318')); put(o, fitted(o, o.spec.artist, b.w - 2.4 * p, 0.36 * p, 560), b.l + 0.9 * p, b.t + 1.7 * p, 0.36 * p, 560, ctx); rect(o, b.l, b.t + 2.12 * p, b.w, 0.07 * p, 0, k); o.say();
    }),
    captcha: look([0.7, 0.7, 3.3], (o) => {
      const { p, v, st } = o, b = panel(o, 0.7, 0.7, v('--k0', '#1F4FC4'), 0), gap = 0.14 * p, n = 4, z = (b.w - gap * (n - 1)) / n, h = Math.min(z, 2.4 * p), t = b.b + gap, pics = [...st.plan.pics, 'key', 'flower', 'cloud', 'door'].slice(0, n), lit = Math.max(1, Math.min(st.plan.pics.length, n));
      pics.forEach((id, i) => { const l = b.l + i * (z + gap), on = i < lit; rect(o, l, t, z, h, 0, on ? v('--lit-sq', '#E9ECF6') : v('--sq', '#262932')); o.picture(id, l + z / 2, t + h / 2, h * 0.58, on ? v('--on-lit', '#1A3F9E') : v('--on-sq', '#9EA2B0')); }); o.say();
    }),
    wallet: look([0.8, 2.4, 0.9], (o) => {
      const { p, v, area } = o, t = top(o) - 1 * p, h = o.bottom + 0.9 * p - t; [2, 1, 0].forEach((i) => rect(o, area.l, t - i * 0.62 * p, area.w, h, 0.42 * p, v('--c' + i, ['#2B3A80', '#1E5247', '#6E2A45'][i])));
      o.picture(pic(o), area.l + area.w - 0.9 * p, t + 0.8 * p, 0.86 * p, v('--k0', '#FFD37A')); o.say();
    }),
    washing: look([1, 1.6, 1.7], (o) => {
      const { x, p, v, st, W } = o, c = v('--c' + (st.plan.seed % 5), '#35509E'), b = panel(o, 1.3, 1.6, c, 0.04), rope = v('--rope', '#6B7592'), y = b.t + 0.05 * p, z = 1.15 * p;
      x.strokeStyle = v('--u' + (st.plan.seed % 5), '#BCCAF2'); x.lineWidth = 0.07 * p; x.globalAlpha = 0.5; for (const q of [0.46, 0.78]) { x.beginPath(); x.moveTo(b.l, b.b - q * p); x.lineTo(b.r, b.b - q * p); x.stroke(); } x.globalAlpha = 1;
      line(o, [[0, y - 0.5 * p], [b.l, y], [b.r, y], [W, y - 0.5 * p]], rope, 0.08 * p); for (const l of [b.l + 0.5 * p, b.r - 0.7 * p]) rect(o, l, y - 0.22 * p, 0.2 * p, 0.66 * p, 0.05 * p, v('--peg', '#D9B98A'));
      const l = b.r - 3.1 * p, t = y - z * 0.97; o.path(BIRD[0], l, t, z, 50, v('--bird', '#F2C14E')); o.path(BIRD[1].d, l, t, z, 50, v('--bird-2', '#C98F24')); o.path(BIRD[2].d, l, t, z, 50, v('--eye', '#2A1C05')); strokeOf(o, BIRD[3].d, l, t, z, 50, v('--bird-2', '#C98F24'), 2.4); o.say();
    }),
    dashboard: look([0, 4, 0], (o) => {
      const { p, v } = o, cx = midOf(o), r = 2.5 * p, cy = top(o) - 1 * p, a0 = Math.PI * 1.04, a1 = Math.PI * 1.96, hand = v('--hand', '#FF4D3D');
      for (let i = 0; i <= 24; i++) { const a = a0 + ((a1 - a0) * i) / 24, big = i % 4 === 0, q = r * (big ? 0.84 : 0.91); line(o, [[cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a) * q, cy + Math.sin(a) * q]], big ? v('--major', '#C9CCD6') : v('--tick', '#4A4E59'), (big ? 0.08 : 0.045) * p); }
      const a = a0 + (a1 - a0) * 0.72; line(o, [[cx, cy], [cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78]], hand, 0.12 * p); dot(o, cx, cy, 0.26 * p, hand);
      o.st.plan.pics.slice(0, 2).forEach((id, i, all) => o.picture(id, cx + (all.length > 1 ? (i ? 1 : -1) * 0.72 * p : 0), cy - 1.1 * p, 0.7 * p, v('--k0', '#FFB02E'))); o.say();
    }, CENTRE),
    postcard: look([0.9, 2.9, 0.9], (o) => {
      const { x, p, v } = o, b = panel(o, 2.9, 0.9, v('--card', '#EFE6D4'), 0.18), w = 1.8 * p, h = 2.1 * p, l = b.r - 0.6 * p - w, t = b.t + 0.5 * p, ink = v('--ink2', '#46598A');
      rect(o, l, t, w, h, 0, '#FFFDF8'); rect(o, l + 0.14 * p, t + 0.14 * p, w - 0.28 * p, h - 0.28 * p, 0, v('--k0', '#B8402F')); o.picture(pic(o), l + w / 2, t + h / 2, 1.06 * p, v('--k-ink', '#FFF4E6'));
      x.save(); x.globalAlpha = 0.62; const cx = l - 0.9 * p, cy = t + 1 * p; [0.9, 0.68].forEach((r) => arc(o, cx, cy, r * p, 0, TAU, ink, 0.05 * p)); [0, 1, 2].forEach((i) => line(o, Array.from({ length: 25 }, (_, j) => [cx - 1.1 * p - j * 0.13 * p, cy + (i - 1) * 0.36 * p + Math.sin(j * 0.8) * 0.08 * p]), ink, 0.05 * p)); x.restore(); o.say();
    }, { lead: 1.24 }),
    piechart: look([1, 4, 0], (o) => {
      const { x, p, v, rows, area } = o, n = rows.length, R = 1.55 * p, cx = area.l + R, cy = top(o) - 0.7 * p - R, list = ['#5CC8FF', '#FF9F5A', '#B08CFF', '#63D2A0', '#FF7D9C'], col = (i) => v('--p' + (i % 5), list[i % 5]), sum = rows.reduce((s, r) => s + r.w, 0) || 1; let a = -Math.PI / 2;
      rows.forEach((r, i) => { const e = a + (r.w / sum) * TAU, m = n > 1 ? 0.03 : 0; x.strokeStyle = col(i); x.lineWidth = R * 0.62; x.beginPath(); x.arc(cx, cy, R * 0.69, a + m, e - m); x.stroke(); a = e; rect(o, r.l - 0.96 * p, r.bl - o.cap / 2 - 0.27 * p, 0.54 * p, 0.54 * p, 0.14 * p, col(i)); });
      if (o.st.plan.pics[0]) o.picture(pic(o), cx, cy, 0.84 * p, o.cur); o.say();
    }),
    news: look([0, 1.9, 2], (o) => {
      const { p, v, W, area, bottom } = o, t = top(o) - 0.6 * p, h = bottom + 0.6 * p - t, z = 0.9 * p, name = fitted(o, o.spec.artist, area.w * 0.6, 0.42 * p, 680);
      rect(o, 0, t, W, h, 0, v('--band', '#15233F')); rect(o, 0, t + h, W, 0.96 * p, 0, v('--tick', '#0F1420'));
      o.UI(0.42 * p, 680); const w1 = o.x.measureText('Live').width + 0.7 * p, w2 = o.x.measureText(name).width + 0.7 * p; rect(o, area.l, t - z, w1, z, 0, v('--tag', '#C9262C')); rect(o, area.l + w1, t - z, w2, z, 0, v('--sub', '#E9ECF3'));
      put(o, 'Live', area.l + 0.35 * p, t - z * 0.34, 0.42 * p, 680, v('--on-tag', '#FFFFFF')); put(o, name, area.l + w1 + 0.35 * p, t - z * 0.34, 0.42 * p, 680, v('--on-sub', '#141925')); put(o, fitted(o, o.spec.title, area.w, 0.38 * p, 560), area.l, t + h + 0.62 * p, 0.38 * p, 560, v('--ctx', '#B9C2D8')); o.say();
    }),
    magazine: look([0.8, 3.4, 1.9], (o) => {
      const { x, p, v, st } = o, ink = o.cur, b = panel(o, 3.4, 1.9, v('--t' + (st.plan.seed % 5), '#E8C34A'), 0), wide = b.w - 1.2 * p, title = (o.spec.title || '').toLocaleUpperCase();
      let z = 2.3 * p; o.setFont(x, o.st.font, z); const w = x.measureText(title).width || 1; z = Math.min(z, (z * wide) / w); if (z < 0.8 * p) z = 0.8 * p; o.setFont(x, o.st.font, z); x.fillStyle = ink; x.fillText(o.cut(title, wide), b.l + 0.6 * p, b.t + 0.55 * p + z * 0.74);
      const bars = BARS(st.plan.seed).slice(0, 22), u = (2.4 * p) / bars.reduce((s, q) => s + q + 1.3, 0); let l = b.r - 0.6 * p - 2.4 * p; for (const q of bars) { x.fillRect(l, b.b - 1.3 * p, q * u, 0.8 * p); l += (q + 1.3) * u; }
      if (st.plan.pics[0]) o.picture(pic(o), b.l + 1.1 * p, b.b - 0.9 * p, 0.9 * p, ink); o.setFont(x, o.st.font, p); o.say();
    }, { lead: 1.08 }),
    clapper: look([0.8, 2.9, 0.9], (o) => {
      const { x, p, v, area } = o, b = panel(o, 0.9, 0.9, v('--slate', '#1B1C20'), 0.2), h = 0.84 * p, bar = (t, way) => { x.fillStyle = v('--stick-2', '#17181B'); x.fillRect(b.l, t, b.w, h); x.save(); x.beginPath(); x.rect(b.l, t, b.w, h); x.clip(); x.fillStyle = v('--stick', '#F1EFE8'); for (let l = b.l - h; l < b.r + h; l += h * 1.9) { x.beginPath(); x.moveTo(l, t); x.lineTo(l + h * 0.95, t); x.lineTo(l + h * 0.95 - way * h * 0.5, t + h); x.lineTo(l - way * h * 0.5, t + h); x.fill(); } x.restore(); };
      bar(b.t - h + 1, -1); x.save(); x.translate(b.l, b.t - h); x.rotate(-0.07); x.translate(-b.l, -(b.t - h)); bar(b.t - 2 * h, 1); x.restore(); o.say();
    }, { lead: 1.24 }),
    bookstack: look([0.7, 0.3, 0.8], (o) => {
      const { p, v, rows, area } = o, h = 1.42 * p; rows.forEach((r, i) => { const t = r.bl - o.cap / 2 - h / 2, l = area.l + (i % 2) * 0.2 * p, w = area.w - (i % 3) * 0.26 * p; rect(o, l, t, w, h, 0.1 * p, v('--c' + (i % 5), ['#7A2E2B', '#245347', '#2C4373', '#6B4A1C', '#5A3566'][i % 5])); for (const q of [l + 0.28 * p, l + w - 0.34 * p]) { o.x.globalAlpha = 0.6; rect(o, q, t, 0.07 * p, h, 0, v('--k0', '#F2CF7C')); o.x.globalAlpha = 1; } });
      rect(o, area.l - 0.3 * p, rows.at(-1).bl - o.cap / 2 + h / 2 + 0.04 * p, area.w + 0.6 * p, 0.2 * p, 0.1 * p, v('--shelf', '#3A3029')); o.say();
    }, { lead: 1.5 }),
    nighttrain: look([0.8, 2.3, 1.3], (o) => {
      const { p, v, st, W } = o, b = panel(o, 2.3, 0.8, v('--car', '#1D2A44'), 0.36), n = 4, gap = 0.3 * p, z = (b.w - 1.2 * p - gap * (n - 1)) / n, rail = v('--rail', '#39455F'), k = v('--k0', '#FFD27A');
      clip(o, b.l, b.t, b.w, b.h, 0.36 * p, () => rect(o, b.l, b.b - 0.2 * p, b.w, 0.2 * p, 0, v('--stripe', '#C8503C'))); [b.l + 1.4 * p, b.l + 2.2 * p, b.r - 1.4 * p, b.r - 2.2 * p].forEach((cx) => dot(o, cx, b.b + 0.16 * p, 0.28 * p, rail)); rect(o, 0, b.b + 0.44 * p, W, 0.08 * p, 0, rail);
      for (let i = 0; i < n; i++) { const l = b.l + 0.6 * p + i * (z + gap); rect(o, l, b.t + 0.5 * p, z, 1.3 * p, 0.18 * p, k); if (st.plan.pics[i]) o.picture(st.plan.pics[i], l + z / 2, b.t + 1.2 * p, 1 * p, v('--k-ink', '#3A2606')); } o.say();
    }),
    lighthouse: look([0, 6.2, 0], (o) => {
      const { x, p, v, W, area } = o, sea = top(o) - 1.9 * p, foot = top(o) - 0.95 * p, h = 4.1 * p, u = h / 261, lx = area.l + 1.1 * p, ly = sea - h, k = v('--beam', '#FFDF9C'), far = W - lx - 0.3 * p, fill = { w: v('--tower', '#DDD5C4'), r: v('--band', '#B23A30'), d: v('--iron', '#2A3350'), g: v('--iron', '#2A3350'), l: k };
      const g = x.createLinearGradient(lx, 0, lx + far, 0); g.addColorStop(0, k); g.addColorStop(1, 'transparent'); x.save(); x.globalAlpha = 0.34; x.fillStyle = g; x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx + far, ly - 0.2 * p); x.lineTo(lx + far, ly + 2 * p); x.fill(); x.restore();
      rect(o, 0, sea, W, foot - sea, 0, v('--sea', '#12203F')); o.path(ROCK, lx - 1.35 * p, sea - 0.42 * p, 2.7 * p, 300, v('--rock', '#1C2236'));
      for (const q of TOWER) if (fill[q.class]) o.path(q.d, lx - 60 * u, ly - 47 * u, 120 * u, 120, fill[q.class]);
      (o.st.plan.pics.length ? o.st.plan.pics.slice(0, 2) : ['music-notes']).forEach((id, i) => { const z = 1.9 * p, l = lx + (2.7 + i * 2.7) * p, t = sea - z * 0.72 + (i % 2) * 0.2 * p; for (const [d, c] of [[BOAT.mast, v('--unlit', '#8F9AB8')], [BOAT.hull, v('--band', '#B23A30')], [BOAT.sail, v('--sail', '#F6EBD3')]]) o.path(d, l, t, z, 100, c); o.picture(id, l + z * 0.51, t + z * 0.41, z * 0.4, v('--k-ink', '#1B2136')); }); o.say();
    }),
    record: look([0, 5.2, 0], (o) => {
      const { x, p, v, W } = o, R = Math.min(W * 0.36, 3.4 * p), cy = top(o) - 0.6 * p - R * 0.46, cx = W * 0.5; x.save(); x.beginPath(); x.rect(0, 0, W, top(o) - 0.5 * p); x.clip();
      dot(o, cx, cy, R, v('--disc', '#17171B')); for (let r = R * 0.44; r < R * 0.96; r += R * 0.045) arc(o, cx, cy, r, 0, TAU, v('--groove', '#26262C'), R * 0.008); dot(o, cx, cy, R * 0.36, v('--k0', '#FF8A5C')); o.picture(pic(o), cx, cy, R * 0.36, v('--k-ink', '#2A0E03'));
      const arm = v('--arm', '#C9CCD6'), ax = cx + R * 1.06, ay = cy - R * 0.72; line(o, [[ax, ay], [cx + R * 0.66, cy + R * 0.2]], arm, R * 0.032); dot(o, ax, ay, R * 0.085, arm); x.restore(); o.say();
    }, CENTRE),
    inventory: look([0, 0, 2.7], (o) => {
      const { x, p, v, st, area, bottom } = o, n = 6, gap = 0.18 * p, z = Math.min((area.w - gap * (n - 1)) / n, 1.7 * p), t = bottom + 0.85 * p, l0 = midOf(o) - (z * n + gap * (n - 1)) / 2, pics = [...st.plan.pics, ...(st.plan.pics.length ? [] : ['music-notes'])].slice(0, n);
      for (let i = 0; i < n; i++) { const l = l0 + i * (z + gap), on = i === pics.length - 1, w = (on ? 0.1 : 0.05) * p; rect(o, l, t, z, z, 0.16 * p, on ? v('--sel', '#F3F6F0') : v('--edge', '#343B34')); rect(o, l + w, t + w, z - 2 * w, z - 2 * w, 0.1 * p, v('--slot', '#1A1E1A')); if (pics[i]) o.picture(pics[i], l + z / 2, t + z / 2, z * 0.6, v('--k0', '#9BE36B')); } o.say();
    }, CENTRE),
    dialogue: look([1, 3.5, 1.1], (o) => {
      const { x, p, v } = o, b = panel(o, 1.1, 1.1, v('--edge', '#F5F5FF'), 0.3), face = v('--panel', '#171A3A'), u = 0.09 * p; rect(o, b.l + u, b.t + u, b.w - 2 * u, b.h - 2 * u, 0.22 * p, face);
      o.picture(pic(o), midOf(o), b.t - 1.35 * p, 2.1 * p, v('--k0', '#FFD95C')); const name = fitted(o, o.spec.artist || '♪', b.w * 0.6, 0.5 * p, 700); const w = x.measureText(name).width; rect(o, b.l + 0.8 * p, b.t - 0.44 * p, w + 0.7 * p, 0.88 * p, 0.12 * p, v('--edge', '#F5F5FF')); put(o, name, b.l + 1.15 * p, b.t + 0.18 * p, 0.5 * p, 700, face);
      const l = b.r - 1.2 * p, t = b.b - 0.72 * p; x.fillStyle = v('--k0', '#FFD95C'); x.beginPath(); x.moveTo(l, t); x.lineTo(l + 0.5 * p, t); x.lineTo(l + 0.25 * p, t + 0.34 * p); x.fill(); o.say();
    }, { lead: 1.1 }),
    stairs: look([1.1, 0, 0.5], (o) => {
      const { x, p, v, rows, area } = o, n = rows.length, lead = o.st.look.lead * p, pad = 0.42 * p, wide = Math.max(...rows.map((r) => r.w), 0), dx = n > 1 ? clampN((area.w - wide - 2 * pad) / (n - 1), 0, 0.5 * p) : 0.4 * p;
      if (!n) return;
      const S = Math.max(wide + 2 * pad, area.w - dx * (n - 1)), h = 1.34 * p, d = lead - h, X = (i) => area.l + dx * i, Y = (i) => rows[i].bl - 1.02 * p, fill = (c, pts) => { x.fillStyle = c; x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.fill(); };
      const foot = Y(n - 1) + h, deep = (i) => (i ? Y(i) - Y(i - 1) - h : d), edge = rows.flatMap((_, i) => [[X(i) - dx, Y(i) - deep(i)], [X(i), Y(i)]]); fill(o.mix(v('--off', '#161B31'), 46, v('--bg', '#0A0C16')), [...edge, [X(n - 1), foot], [X(0) - dx, foot]]);
      rows.forEach((r, i) => {
        const a = X(i), t = Y(i), c = v('--s' + (i % 5), '#2F3B8C'), g = v('--h' + (i % 5), '#9DB0FF');
        fill(o.mix(c, 74, g), [[a - dx, t - deep(i)], [a - dx + S, t - deep(i)], [a + S, t], [a, t]]); rect(o, a, t, S, h, 0, c); rect(o, a, t, S, 0.06 * p, 0, g);
      });
      x.fillStyle = o.cur; rows.forEach((r, i) => r.words.forEach((q) => x.fillText(q.word, q.l - r.l + X(i) + pad, r.bl)));
      const { HEAD, SIT, faceOf } = window.spKit.cat, k = (d * 1.04) / 90, draw = (path, c, w) => { const q = new Path2D(path); if (w) { x.strokeStyle = c; x.lineWidth = w; x.stroke(q); } else { x.fillStyle = c; x.fill(q); } }, cat = v('--cat', '#FFE8C7');
      x.save(); x.translate(X(n - 1) + S - dx * 0.5 - 112 * k, Y(n - 1) - d * 0.1 - 90 * k); x.scale(k, k); x.lineCap = 'round';
      draw(SIT.tail, cat, 7); draw(SIT.body, cat); x.save(); x.translate(-24, 2); draw(HEAD, cat); x.restore(); draw(SIT.dark, v('--cat-2', '#DDB487'), 2.6); draw(faceOf(-24, 2).d, v('--eye', '#2A2038')); x.restore();
    }, { lead: 2.1 }),
    scan: look([0, 5, 0], (o) => {
      const { x, p, v } = o, z = 3.7 * p, cx = midOf(o), t = top(o) - 0.9 * p - z, l = cx - z / 2, k = v('--k0', '#4FD1C5'), e = 0.34 * p, a = 0.8 * p, code = o.spec.title && o.spec.title === player.item?.name ? songCode() : null;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = cx + sx * (z / 2 + e), py = t + z / 2 + sy * (z / 2 + e); line(o, [[px - sx * a, py], [px, py], [px, py - sy * a]], k, 0.1 * p); }
      rect(o, l, t, z, z, 0.18 * p, '#FFFFFF'); if (code) { const u = z / (code.n + 6); x.save(); x.translate(l + 3 * u, t + 3 * u); x.scale(u, u); x.fillStyle = '#0B0B0C'; x.fill(new Path2D(code.d)); x.restore(); } else o.picture(pic(o), cx, t + z / 2, z * 0.56, '#0B0B0C'); o.say();
    }, CENTRE),
    venn: look([0.4, 0, 0], (o) => o.say(), { ...CENTRE, maxEm: 0.084, ground: ({ x, W, H, v }) => {
      const tall = H > W * 1.2, R = W * (tall ? 0.44 : 0.33), d = R * 0.6, cy = H * (tall ? 0.45 : 0.43), c = tall ? [[W / 2, cy - d], [W / 2, cy + d]] : [[W / 2 - d, cy], [W / 2 + d, cy]], ball = ([a, b]) => { x.beginPath(); x.arc(a, b, R, 0, TAU); };
      ball(c[0]); x.fillStyle = v('--a', '#2A3E78'); x.fill(); ball(c[1]); x.fillStyle = v('--b', '#7A2F58'); x.fill(); x.save(); ball(c[0]); x.clip(); ball(c[1]); x.fillStyle = v('--both', '#4B2A72'); x.fill(); x.restore();
    } }),
    pulse: look([0, 0, 3.4], (o) => {
      const { x, p, v, W, st, bottom } = o, t = bottom + 0.9 * p, h = 2.4 * p, grid = v('--grid', '#10201A'), y = t + h * 0.62, n = clampN(st.plan.toks.length, 3, 9), w = W / (n + 0.6), pts = [[0, y]], toks = st.plan.toks; x.fillStyle = grid; x.globalAlpha = 0.5; x.fillRect(0, t, W, h); x.globalAlpha = 1;
      for (let a = 0; a <= W; a += 0.5 * p) x.fillRect(a, t, 2, h); for (let b = t; b <= t + h; b += 0.5 * p) x.fillRect(0, b, W, 2);
      for (let i = 0; i < n; i++) { const a = w * (0.3 + i), k = h * (0.3 + Math.min(0.24, (toks[i]?.n || 3) * 0.034)); for (const [q, e] of [[0, 0], [0.1, k], [0.2, -k * 0.36], [0.28, 0], [0.46, 0], [0.56, k * 0.17], [0.68, 0]]) pts.push([a + q * w, y - e]); }
      pts.push([W, y]); line(o, pts, v('--k0', '#4DF0A0'), 0.09 * p); o.say();
    }, CENTRE),
    streak: look([0, 0, 3.6], (o) => {
      const { p, v, st, area, bottom } = o, rows = 4, c = 0.68 * p, cols = Math.floor((area.w + c * 0.2) / c), t = bottom + 0.9 * p, toks = st.plan.toks, all = rows * cols, from = Math.floor(all * 0.55), L = ['#1B222C', '#17492B', '#1F7A3F', '#2FA957', '#56E07C'];
      for (let i = 0; i < all; i++) { const now = i - from, k = i < from ? 1 + Math.floor(hash(st.plan.seed, i) * 4) : now < toks.length ? 4 : 0, l = area.l + Math.floor(i / rows) * c, y = t + (i % rows) * c; rect(o, l, y, c * 0.8, c * 0.8, c * 0.18, v('--l' + k, L[k])); if (toks[now]?.pic) o.picture(toks[now].pic.id, l + c * 0.4, y + c * 0.4, c * 0.6, v('--k-ink', '#06210F')); } o.say();
    }),
    wordcloud: look([0, 3.3, 0], (o) => {
      const { x, p, v, st, area } = o, seen = new Set(), words = st.plan.toks.map((t) => t.text.replace(/[^\p{L}\p{N}'’-]/gu, '')).filter((w) => w.length > 2 && !weak({ text: w }) && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase())).slice(0, 9), key = st.plan.key?.text, k = v('--k0', '#FFB86B'), rows = [[], [], []], cx = midOf(o);
      words.forEach((w, i) => rows[[1, 0, 2][i % 3]].push(w)); rows.forEach((r, i) => { const z = [0.72, 1.1, 0.72][i] * p, gap = 0.5 * p; o.setFont(x, o.st.font, z); let w = r.reduce((s, q) => s + x.measureText(q).width + gap, -gap), f = Math.min(1, area.w / Math.max(1, w)); o.setFont(x, o.st.font, z * f); let l = cx - (w * f) / 2; r.forEach((q) => { x.fillStyle = key && key.includes(q) ? k : v('--ctx-far', '#6F6A82'); x.fillText(q, l, top(o) - (0.9 + (2 - i) * 1.02) * p); l += x.measureText(q).width + gap * f; }); });
      o.setFont(x, o.st.font, p); o.say();
    }, CENTRE),
    morse: look([0, 0, 2.6], (o) => {
      const { x, p, v, W, st, bottom } = o, t = bottom + 0.9 * p, h = 1.7 * p, y = t + h / 2, u = 0.15 * p, ink = v('--ink', '#2A2218'); rect(o, 0, t, W, h, 0, v('--tape', '#E9DDC4')); rect(o, 0, t, W, 0.05 * p, 0, v('--tape-2', '#D5C6A8')); rect(o, 0, t + h - 0.05 * p, W, 0.05 * p, 0, v('--tape-2', '#D5C6A8'));
      let l = 0.5 * p; for (const q of st.plan.toks) { for (const c of q.text.normalize('NFD').toLowerCase()) { const d = CODE[c]; if (!d) continue; for (const k of d) { const w = k === '-' ? 2 * u : 0; if (l + w < W - 0.3 * p) line(o, [[l, y], [l + w + 0.01, y]], ink, u); l += w + 2 * u; } l += 2 * u; } l += 4 * u; } o.say();
    }, CENTRE),
    daylight: look([0, 4.7, 0], (o) => {
      const { p, v, W } = o, cx = W / 2, R = Math.min(W * 0.36, 4.3 * p), cy = top(o) - 0.9 * p, k = v('--k0', '#FFC94D'), a = Math.PI * 1.68, ry = Math.min(R, 3.5 * p), at = (q) => [cx + Math.cos(q) * R, cy + Math.sin(q) * ry];
      for (let i = 0; i <= 26; i++) { const q = Math.PI * (1 + i / 26); dot(o, ...at(q), 0.06 * p, q < a ? k : v('--dot', '#2B3350')); } rect(o, cx - R * 1.16, cy, R * 2.32, 0.05 * p, 0, v('--land', '#4A5472'));
      const [sx, sy] = at(a); dot(o, sx, sy, 0.92 * p, o.mix(k, 18, o.bg)); dot(o, sx, sy, 0.76 * p, k); o.picture(pic(o, 'sun'), sx, sy, 0.86 * p, v('--k-ink', '#3A2702')); o.say();
    }, CENTRE),
    moon: look([0, 4.9, 0], (o) => {
      const { x, p, v } = o, r = 1.75 * p, cx = midOf(o), cy = top(o) - 1.15 * p - r, k = v('--k0', '#F1EBD6'), g = x.createRadialGradient(cx, cy, r, cx, cy, r * 1.6); g.addColorStop(0, o.mix(k, 24, o.bg)); g.addColorStop(1, o.mix(k, 0, o.bg)); dot(o, cx, cy, r * 1.6, g);
      dot(o, cx, cy, r, k); x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip(); const sea = o.mix(v('--sea', '#B9B19A'), 50, k); for (const [a, b, q] of [[30, 35, 9], [58, 23, 5], [66, 55, 11], [36, 65, 7], [52, 82, 6], [20, 50, 4]]) dot(o, cx + ((a - 50) / 50) * r, cy + ((b - 50) / 50) * r, (q / 50) * r, sea);
      x.restore(); o.say();
    }, { ...CENTRE, ground: ({ x, W, H, v }) => { x.fillStyle = v('--star', '#4C5168'); for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(hash(77, i) * W, hash(78, i) * H, 1.6 + (i % 3) * 0.9, 0, TAU); x.fill(); } } }),
    planets: look([0, 4.3, 0], (o) => {
      const { p, v, W, st } = o, cy = top(o) - 2.3 * p, L = ['#F08A5D', '#E8CF8A', '#6FB7E9', '#B89BEF', '#7FD1A6'], ink = v('--k-ink', '#14121C'), R = 4.4 * p, sx = -R * 0.62; dot(o, sx, cy, R, v('--sun', '#F2A93B'));
      [0.4, 0.64, 0.86].forEach((q, i) => { const cx = W * q, k = (st.plan.seed + i * 2) % 5, c = v('--p' + k, L[k]), r = [1.05, 1.3, 0.86][i] * p, id = st.plan.pics[i], d = Math.hypot(cx - sx, 0), a = Math.min(0.9, (3.6 * p) / d); arc(o, sx, cy, d, -a, Math.min(a, (2 * p) / d), v('--orbit', '#232640'), 0.04 * p); if (k === 1) { o.x.strokeStyle = o.mix(c, 60, o.bg); o.x.lineWidth = 0.09 * p; o.x.beginPath(); o.x.ellipse(cx, cy, r * 1.5, r * 0.3, -0.28, 0, TAU); o.x.stroke(); } dot(o, cx, cy, r, c); if (id) o.picture(id, cx, cy, r * 1.06, ink); else clip(o, cx - r, cy - r, 2 * r, 2 * r, r, () => rect(o, cx - r, cy - r * 0.2, 2 * r, r * 0.34, 0, o.mix(ink, 16, c))); }); o.say();
    }, CENTRE),
    garden: look([0, 0, 4.5], (o) => {
      const { x, p, v, W, st, area, bottom } = o, n = clampN(st.plan.toks.length, 3, 9), z = Math.min(1.3 * p, (area.w / n) * 0.9), y = bottom + 4.1 * p, stem = v('--stem', '#4C9A63'), L = ['#FFD166', '#FF7F7A', '#C6A2FF', '#FF9F5A', '#7CC6FF'];
      for (let i = 0; i < n; i++) { const k = (st.plan.seed + i * 2 + (i >> 2)) % 5, cx = area.l + (area.w * (i + 0.5)) / n, h = (1.5 + (((i * 3 + st.plan.seed) % 5) / 4) * 1.1) * p, c = v('--p' + k, L[k]), id = st.plan.toks[i]?.pic?.id, l = cx - z / 2, t = y - h - z / 2; rect(o, cx - 0.045 * p, y - h, 0.09 * p, h, 0, stem); [0.34, 0.56].forEach((q, j) => { x.save(); x.translate(cx, y - h * q); x.scale((((i + j) % 2 ? -1 : 1) * z * 0.38) / 100, (z * 0.38) / 100); x.translate(0, -100); x.fillStyle = stem; x.fill(new Path2D(LEAF)); x.restore(); }); if (id) o.picture(id, cx, y - h, z, c); else { o.path(BLOOMS[k][0], l, t, z, 100, c); if (BLOOMS[k][1]) o.path(BLOOMS[k][1], l, t, z, 100, v('--mid', '#3A2410')); } }
      rect(o, 0, y, W, 0.09 * p, 0, stem); o.say();
    }, CENTRE),
  };
  window.spKit.cards = { ...window.spKit.cards, ...cards };
})();

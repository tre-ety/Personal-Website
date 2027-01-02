/* Lyrical: five Special styles in the manner of Map pins (2 Jan 2027, Miguel: "give me five more styles similar to Map pins").
   Street map and Rain radar took the places of Drone show and Arena on the same day ("Replace arena and drone show").

   Each is a real view that the line moves through, in the dark, with the words set in it, a slow camera and one light that
   answers the word being sung.

   - Night drive: an empty motorway at night. Road signs with the line's pictures come up and go by as their words are sung.
   - Flight map: the map on an aeroplane's screen. Every line is a flight between two real cities, its pictures on the way.
   - Street map: the line is written along the streets of a town, and the route lights up under each word.
   - Rain radar: rain blows over a map of Britain and Ireland, and the line's pictures land on the towns it reaches.
   - Trail run: a run drawn over a relief map, as a running app plays it back, with the climb of the whole song below.

   As in the other files: everything runs on the song clock, only opacity, transform and one-off changes of colour are
   animated, nothing moves once the line is over, and with reduced motion, battery saver or untimed lyrics the finished line is
   shown, still. What is large moves at 24 pictures a second (film, special7.js).

   Uses window.spKit (special.js to special11.js) and lyrical.js's page globals. Names are in STYLES and colours for covers in
   coverVars/albumVars (lyrical.js); looks, clocks and tiles in special15.css; lyric cards at the end. */
(() => {
  'use strict';
  const { el, svgEl, track, clampN, room, turn, icon } = window.spKit;
  const { seedOf, follows, keep, hide } = window.spKit.fifth;
  const { px, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns, largest, lineOf } = window.spKit.ninth;
  const { shot, film, FRAME } = window.spKit.seventh;
  const at = (e, l, t, w, h) => { e.style.cssText = `left:${px(l)};top:${px(t)};width:${px(w)};height:${px(h)}`; return e; };
  const scene = (w, h, cls) => svgEl('svg', { viewBox: `0 0 ${w} ${h}`, focusable: 'false', class: cls, 'aria-hidden': 'true' });
  const dots = (list) => list.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join('');
  const dice = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };   // the same throws each time
  const songSeed = () => seedOf(songName() + artist());
  const sungBy = (toks, fx) => Math.min(fx.dur, toks[toks.length - 1].next);   // when the last word is over
  const grad = (kind, id, attrs, stops) => { const e = svgEl(kind, { id, gradientUnits: 'userSpaceOnUse', ...attrs }); for (const [o, c, a = 1] of stops) e.append(svgEl('stop', { offset: o, 'stop-color': c, 'stop-opacity': a })); return e; };
  let names = 0;   // the panel's tiles have gradients too, and each needs a name of its own
  const left = (view) => Math.max(0, (player.durationMs || 0) - (view.lines[view.idx]?.t ?? 0));
  /* The words in a place of their own, in the middle of its height: as large as it allows. */
  function seat(cur, l, t, w, h, cap, least = 15) {
    cur.style.left = px(l); cur.style.width = px(w);
    fillFit(cur, w, Math.max(40, h), Math.max(least, cap), least);
    cur.style.top = px(t + (h - cur.offsetHeight) / 2);
    return parseFloat(cur.style.fontSize);
  }
  /* A window on a drawing as large as the screen, which opens from the left: to(x) is how far. Two boxes that move against
     each other, so that nothing is painted again. Both cover the whole screen, so they move only a few times a second. */
  function opening(cls, W, H, drawn) {
    const e = deco('i', 's15-w ' + cls), box = el('i'), put = (x) => [`translateX(${px(x - W)})`, `translateX(${px(W - x)})`];
    box.append(drawn); e.append(box);
    e.to = (x) => { [e.style.transform, box.style.transform] = put(x); };
    e.play = (from, to, T, fx) => { const easing = `steps(${Math.max(2, Math.round(T / 240))}, jump-none)`; [e, box].forEach((q, i) => track(q, [{ at: 0, transform: put(from)[i], easing }, { at: T, transform: put(to)[i] }], fx.start)); };
    return e;
  }
  /* A way that is drawn as something goes along it: short pieces, each of which appears under what is on its way, so that
     only that bit of the screen is painted. at(k) is the place on it, k from 0 to 1. */
  function drawnWay(s, place, n = 44) {
    const on = (k) => place(k).slice(0, 2).map((v) => v.toFixed(1)).join(' ');
    const list = Array.from({ length: n }, (_, i) => svgEl('path', { d: `M${on(i / n)}L${on((i + 0.5) / n)}L${on((i + 1) / n)}` })); s.append(...list);
    return { show: (on) => list.forEach((e) => { e.style.color = on ? 'var(--k0)' : 'transparent'; }), play: (T, fx) => list.forEach((e, i) => turn(e, 'transparent', 'var(--k0)', (T * (i + 0.55)) / n, fx.start)) };
  }
  const lump = (x, y, s) => { const k = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return k - Math.floor(k); }, ease = (t) => t * t * (3 - 2 * t);
  function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), a = lump(i, j, s), b = lump(i + 1, j, s), c = lump(i, j + 1, s), d = lump(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  const slowly = (k) => 1 - (1 - k) ** 4;   // fast, then a long way to rest

  /* ---------- Night drive ---------- */
  const DEEP = 640, GAP = 300, BEATS = 18;   // how far away a thing is at its own size; between two lane marks; pictures (24 a second) for one of them
  const SPEED = GAP / (BEATS * FRAME);
  function roadOf(W, H, hz, lane, G, seed) {
    const s = scene(W, H, 'nd-road'), n = ++names, cx = W / 2, far = (H - hz) / G, d = dice(seed), defs = svgEl('defs', {});
    const ray = (a, b, fill) => svgEl('path', { d: `M${cx} ${hz}L${(cx + b * far).toFixed(1)} ${H}H${(cx + a * far).toFixed(1)}Z`, fill });
    defs.append(grad('linearGradient', 'nd-t' + n, { x1: 0, x2: 0, y1: hz, y2: H }, [[0, 'var(--bg)'], [0.24, 'var(--road)'], [1, 'var(--road-2)']]),
      grad('linearGradient', 'nd-e' + n, { x1: 0, x2: 0, y1: hz, y2: H }, [[0, 'var(--mark)', 0], [0.12, 'var(--mark)', 0.25], [0.6, 'var(--mark)', 0.9]]),
      grad('radialGradient', 'nd-g' + n, { cx: 0, cy: 0, r: 1, gradientTransform: `translate(${cx} ${hz}) scale(${W * 0.46} ${H * 0.2})` }, [[0, 'var(--glow)', 0.9], [0.5, 'var(--glow)', 0.3], [1, 'var(--glow)', 0]]));
    const lamps = Array.from({ length: Math.round(W / 15) }, () => { const r = d(); return [d() * W, hz - 1 - r * r * H * 0.03]; }), car = (r) => dots([-1, 1].map((k) => [cx + k * lane * 0.045, hz + G * 0.085])) ;
    s.append(defs, svgEl('rect', { y: 0, width: W, height: hz, fill: `url(#nd-g${n})` }), svgEl('rect', { y: hz, width: W, height: H - hz, class: 'nd-land' }), ray(-1.3 * lane, 1.62 * lane, `url(#nd-t${n})`), ray(-0.545 * lane, -0.485 * lane, `url(#nd-e${n})`), ray(1.46 * lane, 1.52 * lane, `url(#nd-e${n})`),
      svgEl('path', { d: dots(lamps.filter((_, i) => i % 3)), class: 'nd-lamp' }), svgEl('path', { d: dots(lamps.filter((_, i) => !(i % 3))), class: 'nd-lamp big' }), svgEl('path', { d: car(), class: 'nd-tail halo', 'stroke-width': lane * 0.06 }), svgEl('path', { d: car(), class: 'nd-tail', 'stroke-width': Math.max(2.5, lane * 0.02) }));
    return s;
  }
  function roadSign(t, kind) {
    const e = deco('i', 'nd-s'), face = el('i', 'nd-f');
    face.append(icon(t, 'nd-i')); e.append(el('i', 'nd-p'), el('i', 'nd-l'), face);
    e.style.setProperty('--s', `var(--s${kind})`);
    return Object.assign(e, { face, ico: face.firstChild, lit: e.children[1] });
  }
  function buildNightDrive(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'nightdrive'), g = room(0.9, 1), { W, H } = g, cx = W / 2;
    const hz = Math.round(H * (tall ? 0.55 : short ? 0.62 : 0.57)), S = clampN(Math.min(W * 0.25, (H - hz) * 0.46), 46, 210), X = Math.min(cx - S * 0.62 - 8, S * 2.5), lane = (X - S * 0.6) / 1.52, G = S * 0.92, far = (H - hz) / G;
    const [from, to] = shot(view), step = (ms) => Math.floor(((ms * SPEED) / GAP) * BEATS) % BEATS / BEATS, deep = el('div', 'nd-d');
    /* The road stands still; what is painted on it goes by: lane marks with a cat's eye between them, red studs along the near side, amber along the far one. */
    const near = DEEP * (1 - 1 / far), long = near + DEEP * 9;
    deep.style.cssText = `perspective:${DEEP}px;perspective-origin:50% ${px(hz)}`;
    for (const [cls, x, w] of [['mid', 0.5 * lane, lane * 0.055], ['red', -0.6 * lane, lane * 0.05], ['amber', 1.58 * lane, lane * 0.05]]) {
      const e = deco('i', 'nd-m ' + cls), run = el('i'), T = (k) => `translateY(${px(-GAP * k)})`;
      e.style.cssText = `left:${px(cx + x - w / 2)};top:${px(hz)};width:${px(w)};height:${px(long)};transform:translate3d(0, ${px(G)}, ${px(near)}) rotateX(-90deg)`;
      run.style.transform = T(step(to)); e.append(run); deep.append(e);
      if (fx) timeline.add(run, [{ transform: T(0), easing: `steps(${BEATS})` }, { transform: T(1) }], { duration: BEATS * FRAME, iterations: Math.max(0.01, fx.dur / (BEATS * FRAME)), iterationStart: step(from) }, fx.start);
    }
    deep.append(deco('i', 'nd-fog')); box.append(roadOf(W, H, hz, lane, G, songSeed()), deep, cur);
    box.style.setProperty('--hz', px(hz)); box.style.setProperty('--z', px(S));
    const bar = deco('div', 'nd-h', label('nd-n', songName()), label('nd-t', player.durationMs && view.synced ? mins(left(view)) + ' to go' : ''));
    bar.style.fontSize = px(clampN(H * 0.026, 13, 24)); if (!short) box.append(bar);   // the top of the dashboard
    write(cur, toks, false); markBacking('nightdrive');
    if (!text) cur.dataset.song = songName();
    seat(cur, (W - g.bw) / 2, g.top, g.bw, hz - S * 0.58 - g.top, Math.min(H * 0.13, W * (tall ? 0.118 : 0.082)) * size);

    /* The signs: left and right in turn, at their own size and lit by the headlights as their word is sung, past you a moment later. */
    const seed = seedOf(text), pics = toks.filter((t) => t.pic).filter((t, i, all) => !i || !fx || t.at - all[i - 1].at > 420), sign = (id, k, side) => { const e = roadSign(id, k % 3); e.style.left = px(cx + side * X - S / 2); deep.append(e); return e; };
    const PASS = Math.min(0.86, 1 - (X - S * 0.9) / cx);   // where it is out of sight, light and all
    const Z = (z) => `translateZ(${px(z)})`, drive = (e, tw, first) => {   // tw: when it is at its own size
      const z = (t) => (t - tw) * SPEED, end = Math.min(fx.dur, tw + (DEEP * PASS) / SPEED), f = [{ at: 0, transform: Z(z(0)), opacity: first ? 0 : 1 }];
      if (first && end > 500) f.push({ at: 420, transform: Z(z(420)), opacity: 1 });
      f.push({ at: Math.max(1, end), transform: Z(z(end)), opacity: 1 }); if (end < fx.dur) f.push({ at: end + 1, transform: Z(z(end)), opacity: 0 });
      track(e, f, fx.start);
    };
    toks.forEach((t) => { if (t.pic) t.el.classList.add('s15-star'); });
    if (fx) toks.forEach((t) => turn(t.el, 'var(--unlit)', t.pic ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
    const was = fx && follows('nightdrive', view), last = pics[pics.length - 1];
    if (was?.sign) { const s = was.sign, tw = s.t - fx.start, e = sign(s.id, s.k, s.side); if (tw + (DEEP * PASS) / SPEED > 120) drive(e, tw); else e.remove(); }   // the one from the line before is still on its way past
    const turnOf = (i) => ((was?.sign ? was.sign.side : 1) * (i % 2 ? 1 : -1));
    pics.forEach((t, i) => {
      const side = fx ? turnOf(i) : i % 2 ? 1 : -1, e = sign(t.pic.id, seed + i, side);
      if (!fx) { if (i < pics.length - 2) e.style.opacity = 0; else e.style.transform = Z(i === pics.length - 1 ? 0 : -DEEP * 0.6); return; }
      turn(e.face, 'var(--s-off)', 'var(--s)', t.at, fx.start); turn(e.ico, 'var(--unlit)', 'var(--on-s)', t.at, fx.start); show(e.lit, t.at, fx, 260);
      drive(e, t.at, true);
    });
    if (text) keep('nightdrive', view, { sign: last && fx ? { id: last.pic.id, k: seed + pics.length - 1, side: turnOf(pics.length - 1), t: fx.start + last.at } : null });
  }

  /* ---------- Flight map ---------- */
  const LAND = 'z132441311123312A6r1X1433k24Z4A3232141J7p111Y11i18Q21FW411K121EKf1g29MRN814s251134E31CNc1g25QRP11172s2A6434152CLZ1h24C1Ac146C2x2H133A2FJY1g24D4211q1AAV2L1V42F473JGX1g24B_12KR1IGI19H453LDX1i19N3A61s2b1P2H2G29441EC31Se1JD1A5261_22813Ar11B3317245BDRe1P524N1l3Aq2422A9Ll1R322P1q3422m28D7KB152SS1p43n2136A22AGDAQN5i4527k2154DDCGAOC2C1k4A26f2332198DAK4Ph5Gf282211525G8l1D3-4Ff2F7M7l1D3g41EJ11H1r1G9L5m1D3d4411AO119129l1G932b2E5Z454Y112511Ej1FFu111293265u3H3e1213Gi1FFs16B12511311q3H6b13Ml1812Gt14A3154r3I7Y14Pp15Jp16A76q3I7X12U11n12Nl1A862w311F7T111X121n12Nk14245g4D4a212m12Oj14172i4C3N2m1e2k12371j4C2g2b212p151i412B1j2y1111244q1l412x2z156m1n421y2y167m1l431z2-111w1d11C3r241z2W2w1W13F4r2Z3v113z1F2E51394r253x2t141u1G342CC83q265v2t1z1C61134AD74l294y2s1z1C61243B16485i2A1-2q1W2A7244161O3a217B2-2o1X298261333N4Y22313C2_2m1Y29F2342N5W274A2W3l1Z28A13352112N4a24393X3k1c243AB14-25465Y3j1c232CD2712q26438Y3i1c2IPq26238d3d1d2JOs2513411h3b1d2O54Bs292l3a1d2R38222u281n321W1d2a4x3Q62d2w12e2y311GD3a2z12d2x331EE3Z2l11E3b2z331DF2Y2m12E421_1W412CG1X2o12F321-1W422BJ1-1o12F14Aq121_322An2q12L9n132a49D6z1r13L9l141b497374x1s12KBJ3Lw21o196494v1t12JEE5F31z21o1954E4q1t13HEE7D32n4H912711o1s13GGBAC31B1e4Ee2t13EHABDD3f4CQ1i1v12CJ9CEC2j4139Z2v12AM6HCB2o49Y2w127O6IBB3p47Y2x114R7HCA4r44B1s1-181L5C15219B112r4395r1x153O5I236D112q437A14k1Y2P4I244B124r43222Fl1X2P311H251C13211t431Jk1W2R121H2H154u412Jk1_1T3H2L5x4Lk1y1V2I2E262y4Ph1B4i1k1233D3Z5Qh12Dg1m1224A5Z5Rx111b1o122395a5Sy1a1q131277Z5Tx1a1q11164A82t4Ux1Y1u155A1521i429Y1u1Y1v145911214124n4a1s1X1w164725114512j4d111o1Vy163723622315g4g1o1T-1461132431131Cc4j1m1T_13D4CB52-3k1l1RX22G1B1391421y3k1l1SX2421M13A71y3k1l1RZ27H169c4i1m1Rd2817B6238111v3i1m1Rl2142F24482v3g1n1So21O2a4f1o1Sv2481i4d1p1S81n2643h4c1p1T72m2743i4b1p1T73g231754i4a1p1T55f2D45i4Z1o1T46f2G25L1B1i3X1o1R66e2OW11k3W1p1P76e2Pk4Vr1M95e2Rj4Vr1M95a2W1F1z3Tt1L8661x1Z1F1x3Tu1M75X2c1g4Qx1M75X2c1g4Oz1L94X2d1f4N_1IB2a2d1e4N_1Im2e1e4N_1In2e1c4NX2Go2e1c4MZ2Eq2d1c4MZ2Eq2c1d4Lb2Cr2c1d4Kc2Bs2C6Kd4Jd29u29BHe4If23z24G11Ee4GY611CM2m3Ga6BO1l3Hb6AO2k3Gd66R4i3Ci73j3Co61N122j3911m64N4j3Cm63N3n38p61M4n39f74n38g74n39g73p3AzAA-A9e41s67YB683tA7YB6aB7S1cA3t7';   // the world's land from 78 N to 56 S, a degree to a place, as run lengths, sea first (from listening-map.json)
  const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  let land = null;
  function onLand(lo, la) {
    if (!land) { land = new Uint8Array(360 * 134); let p = 0, on = 0, n = 0, by = 0; for (const c of LAND) { const v = DIGITS.indexOf(c); n |= (v & 31) << by; by += 5; if (v < 32) { if (on) land.fill(1, p, p + n); p += n; on ^= 1; n = by = 0; } } }
    const y = Math.floor(78 - la);
    return y >= 0 && y < 134 && land[y * 360 + ((Math.floor(lo + 180) % 360) + 360) % 360];
  }
  const TOURS = [   // round the world, always eastwards: [city, latitude, longitude]
    [['London', 51.5, -0.1], ['Delhi', 28.6, 77.2], ['Tokyo', 35.7, 139.7], ['Honolulu', 21.3, -157.9], ['New York', 40.7, -74]],
    [['Lisbon', 38.7, -9.1], ['Dubai', 25.2, 55.3], ['Manila', 14.6, 121], ['Nadi', -17.8, 177.4], ['Lima', -12, -77]],
    [['S\u00E3o Paulo', -23.5, -46.6], ['Nairobi', -1.3, 36.8], ['Singapore', 1.3, 103.8], ['Brisbane', -27.5, 153], ['Papeete', -17.5, -149.6]],
    [['Vancouver', 49.3, -123.1], ['Reykjavik', 64.1, -21.9], ['Istanbul', 41, 29], ['Bangkok', 13.8, 100.5], ['Seoul', 37.5, 127]],
  ];
  const LIGHTS = [51, 0, 49, 2, 40, -4, 53, 13, 45, 9, 42, 12, 52, 21, 56, 38, 60, 30, 41, 29, 38, 24, 30, 31, 33, 44, 36, 51, 25, 55, 25, 47, 25, 67, 28, 77, 19, 73, 23, 88, 13, 80, 24, 90, 14, 100, 1, 104, -6, 107, 15, 121, 10, 124, 21, 106, 11, 107, 22, 114, 31, 121, 40, 116, 30, 104, 38, 127, 35, 136, 36, 140, 43, 141, -34, 151, -38, 145, -27, 153, -32, 116, -37, 175, 21, -158, 34, -118, 38, -122, 47, -122, 49, -123, 33, -112, 30, -95, 33, -97, 42, -88, 43, -79, 41, -74, 39, -77, 34, -84, 26, -80, 19, -99, 23, -82, 5, -74, 10, -67, -12, -77, -33, -71, -35, -58, -23, -46, -23, -43, -8, -35, -16, -48, 7, 3, 5, 0, 15, -17, 34, -7, 37, 3, 9, 39, -1, 37, -4, 15, -26, 28, -34, 18, -30, 31, 55, 83, 43, 77, 41, 69, 64, -22, 59, 18, 60, 11, 53, -6, 39, -9];
  const merc = (la) => (-Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360)) * 180) / Math.PI, unmerc = (y) => (Math.atan(Math.exp((-y * Math.PI) / 180)) * 360) / Math.PI - 90;
  function legOf(i) {   // one line, one flight
    const s = songSeed(), tour = TOURS[s % TOURS.length], n = tour.length, k = Math.floor(s / TOURS.length) % n, a = tour[(i + k) % n], b = tour[(i + k + 1) % n], rad = Math.PI / 180;
    const half = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[2] - a[2]) * rad) / 2) ** 2;
    return { a: a[0], b: b[0], from: [a[2], merc(a[1])], to: [b[2] < a[2] ? b[2] + 360 : b[2], merc(b[1])], km: 2 * 6371 * Math.asin(Math.sqrt(half)) };
  }
  /* The map turned and sized so that the flight goes from P to Q on the screen: x and y from degrees, and back. */
  function aim({ from, to }, P, Q) {
    const dx = to[0] - from[0], dy = to[1] - from[1], D = dx * dx + dy * dy, vx = Q[0] - P[0], vy = Q[1] - P[1], u = (vx * dx + vy * dy) / D, v = (vy * dx - vx * dy) / D, e = P[0] - u * from[0] + v * from[1], f = P[1] - v * from[0] - u * from[1], m = u * u + v * v;
    return { k: Math.sqrt(m), turn: Math.atan2(v, u), at: (x, y) => [u * x - v * y + e, v * x + u * y + f], back: (x, y) => [(u * (x - e) + v * (y - f)) / m, (u * (y - f) - v * (x - e)) / m] };
  }
  /* The land as dots, for the screens that `views` are (this line's map, and the one before while it moves over). */
  function landOf(now, views, W, H, gap) {
    const q = gap / now.k, list = [], lamps = [], edge = 30, seen = (x, y) => views.some((v) => { const [a, b] = v.at(x, y); return a > -edge && a < W + edge && b > -edge && b < H + edge; });
    const corners = views.flatMap((v) => [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => v.back(x, y))), xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let j = Math.floor(y0 / (q * 0.866)); j * q * 0.866 < y1; j++) { const y = j * q * 0.866, la = unmerc(y); for (let i = Math.floor(x0 / q); i * q < x1; i++) { const x = (i + (j % 2 ? 0.5 : 0)) * q; if (onLand(x, la) && seen(x, y)) list.push(now.at(x, y)); } }
    for (let i = 0; i < LIGHTS.length; i += 2) for (const r of [-360, 0, 360, 720]) { const x = LIGHTS[i + 1] + r, y = merc(LIGHTS[i]); if (x > x0 && x < x1 && seen(x, y)) lamps.push(now.at(x, y)); }
    return [list, lamps];
  }
  function mapOf(W, H, [list, lamps], gap) {
    const s = scene(W, H, 'fm-land'), p = (l, cls, w) => svgEl('path', { d: dots(l), class: cls, 'stroke-width': w });
    s.append(p(list, 'fm-l', gap * 0.56), p(lamps, 'fm-c halo', gap * 1.9), p(lamps, 'fm-c', gap * 0.56));
    return s;
  }
  const PLANE = 'M30 0C30 -2.200 27 -3.200 23 -3.200H9L-4 -24H-10L-3 -3.200H-15L-21 -10H-25L-21.500 0L-25 10H-21L-15 3.200H-3L-10 24H-4L9 3.200H23C27 3.200 30 2.200 30 0Z';   // seen from above, flying to the right
  const arcOf = (P, Q, h) => (f) => { const u = f * 2 - 1, a = Math.abs(u); return [P[0] + (Q[0] - P[0]) * f, P[1] - h * (1 - a ** 2.3), Math.atan2(h * 2.3 * a ** 1.3 * Math.sign(u) * 2, Q[0] - P[0])]; };
  const curve = (arc, n = 44) => Array.from({ length: n + 1 }, (_, i) => { const [x, y] = arc(i / n); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
  function buildFlightMap(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'flightmap'), g = room(tall ? 0.9 : 0.64, 1), { W, H } = g, w = place(view), gap = clampN(Math.min(W, H) * 0.0155, 8, 16);
    const z = clampN(H * 0.028, 13, 26), strip = z * (short ? 2.2 : 3), D = clampN(Math.min(H * 0.075, W * 0.12), 30, 66), crown = g.top + (short ? 0 : D * 1.3), h = H * (tall ? 0.19 : short ? 0.1 : 0.33), P = [W * (tall ? 0.13 : 0.1), crown + h], Q = [W - P[0], P[1]], arc = arcOf(P, Q, h), foot = g.bottom - strip, n = Math.max(0, w.n - 1);
    const leg = legOf(n), now = aim(leg, P, Q), was = fx && follows('flightmap', view), before = was && n ? aim(legOf(n - 1), P, Q) : null, old = before && { ...before, at: before.at };
    /* The line before landed where this one starts, so the map moves over and turns until that city is on the left. */
    let shift = 0; if (old) { const end = legOf(n - 1).to, r = Math.round((end[0] - leg.from[0]) / 360) * 360; shift = r; }
    const prev = old && { at: (x, y) => old.at(x + shift, y), back: (x, y) => { const q = old.back(x, y); return [q[0] - shift, q[1]]; } };
    const ground = deco('div', 'fm-m', mapOf(W, H, landOf(now, prev ? [now, prev] : [now], W, H, gap), gap)), over = el('div', 'fm-o'), path = curve(arc), line = (cls) => { const s = scene(W, H, cls); s.append(svgEl('path', { d: path })); return s; };
    const drawn = scene(W, H, 'fm-on'), flown = drawnWay(drawn, arc), plane = deco('i', 'fm-p', drawing('-32 -32 64 64', PLANE)), city = (name, [x, y]) => { const e = deco('i', 'fm-t', label('', name)); e.style.cssText = `left:${px(x)};top:${px(y)};font-size:${px(z * 0.94)}`; return e; };
    plane.style.setProperty('--d', px(D * (short ? 0.9 : 0.84)));
    over.append(line('fm-off'), drawn, city(leg.a, P), city(leg.b, Q));
    box.append(ground, deco('i', 'fm-far'), hide(over), cur);
    const cell = (v, t) => deco('span', 'fm-v', v, label('fm-k', t)), km = label('fm-x', Math.round(leg.km).toLocaleString('en-GB') + ' km'), bar = deco('div', 'fm-b', cell(nowIn('fm-n')[0] || label('', ''), 'Local time'), cell(km, 'This flight'), cell(label('fm-x', player.durationMs && view.synced ? mins(left(view)) : '-'), 'Time to go'));
    if (tall) box.classList.add('tall'); else bar.prepend(cell(label('fm-x', songName()), artist() || 'Now playing'));
    bar.style.cssText = `top:${px(foot)};height:${px(strip)};font-size:${px(z)}`; box.append(bar);
    write(cur, toks, false); markBacking('flightmap');
    if (!text) cur.dataset.song = songName();
    const t0 = tall || short ? P[1] + z * (tall ? 2.4 : 0.6) : crown + h * 0.52, f = seat(cur, (W - g.bw) / 2, t0, g.bw, foot - z - t0, Math.min(H * 0.115, W * (tall ? 0.108 : 0.064)) * size);
    box.style.setProperty('--th', px(Math.max(f * 1.6, cur.offsetHeight * 0.62 + f))); box.style.setProperty('--ty', px(cur.offsetTop + cur.offsetHeight / 2)); box.style.setProperty('--tw', px(g.bw * 0.62 + f));
    const T = fx ? sungBy(toks, fx) : 1, fly = (k) => { const [x, y, a] = arc(k); return `translate(${px(x)}, ${px(y)}) rotate(${((a * 180) / Math.PI).toFixed(1)}deg)`; };
    over.append(plane); plane.style.transform = fly(text ? 1 : 0); flown.show(text);

    /* The pictures on the way, each where the plane is when its word is sung. */
    const pins = toks.filter((t) => t.pic), xs = pins.map((t, i) => arc(fx ? clampN(t.at / T, 0.04, 0.96) : (i + 1) / (pins.length + 1))[0]);
    for (let k = 0; k < 8; k++) xs.forEach((x, i) => { const o = D * 1.1 - (x - xs[i - 1]); if (i && o > 0) { xs[i - 1] -= o / 2; xs[i] += o / 2; } });
    pins.forEach((t, i) => {
      const x = clampN(xs[i], P[0], Q[0]), [, y] = arc((x - P[0]) / (Q[0] - P[0])), e = deco('i', 'fm-i', icon(t.pic.id, 'fm-g'));
      e.style.cssText = `left:${px(x)};top:${px(y)};--d:${px(D * (short ? 0.8 : 1))}`; over.append(e); t.el.classList.add('s15-star');
      if (!fx) return;
      turn(e, 'var(--chip)', 'var(--k0)', t.at, fx.start); turn(e.firstChild, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start); pop(e, t.at, t.next, fx, 0.84);
    });
    if (!text) return;
    keep('flightmap', view, {});
    if (!fx) return;
    toks.forEach((t) => turn(t.el, 'var(--unlit)', t.pic ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
    flown.play(T, fx);
    const steps = 22; track(plane, Array.from({ length: steps + 1 }, (_, i) => ({ at: (T * i) / steps, transform: fly(i / steps) })), fx.start);
    if (!prev) return;
    const long = Math.min(1500, fx.dur * 0.7), a0 = old.turn - now.turn, s0 = old.k / now.k, keys = [{ at: 0, v: [0], ease: slowly }, { at: long, v: [1] }];
    film(ground, keys, ([k]) => ({ transform: `translate(${px(P[0] + (Q[0] - P[0]) * (1 - k))}, ${px(P[1])}) rotate(${(a0 * (1 - k)).toFixed(4)}rad) scale(${(s0 ** (1 - k)).toFixed(4)}) translate(${px(-P[0])}, ${px(-P[1])})` }), fx);
    film(over, keys, ([k]) => ({ transform: `translateX(${px((Q[0] - P[0]) * (1 - k))})` }), fx);
  }

  /* ---------- Street map ----------
     One town for the whole song, in units of the distance between two of its main streets, which is the distance between two
     rows of words. u goes along the streets and v across them; every street follows the same gentle bend. Each line is a place
     in that town, so the map moves on to it, and in or out to the size of its words. */
  const chance = (a, b, k) => { let h = Math.imul(a + 7919, 374761393) ^ Math.imul(b + 104729, 668265263) ^ Math.imul(k + 31, 2147483629); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };   // the same answer for the same corner
  function townOf(seed, tall) {
    const tilt = (seed % 2 ? 1 : -1) * (tall ? 0.045 : 0.06 + (seed % 5) * 0.008), q = (seed % 63) / 10, s = seed % 9973;
    const bend = (u) => tilt * u + 0.15 * Math.sin(u * 0.66 + q) + 0.02 * Math.sin(u * 1.7 + q * 2), lean = (u) => tilt + 0.099 * Math.cos(u * 0.66 + q) + 0.034 * Math.cos(u * 1.7 + q * 2);
    const side = (v) => -tilt * v + 0.16 * Math.sin(v * 0.52 + q), cross = (m) => m * 2.9 + chance(m, 0, s) * 0.9;   // the avenues across
    return { s, tilt, bend, lean, side, cross };
  }
  /* The streets in sight of any of the cameras, as `at` puts them on the screen. */
  function streets(town, at, P, [u0, u1, v0, v1], W, H) {
    const { s, bend, side, cross } = town, e = scene(W, H, 'sm-g'), xy = (u, v) => at(u, v + bend(u)).map((n) => n.toFixed(1)).join(' '), run = (a, b, f, d) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => `${i ? 'L' : 'M'}${f(a + ((b - a) * i) / n)}`).join(''); };
    const along = (v, a, b) => run(a, b, (u) => xy(u, v), 0.3), over = (c, a, b) => run(a, b, (v) => xy(c + side(v), v), 0.3), big = [], mid = [], small = [], green = [], water = [], pale = [];
    const r0 = Math.floor(v0) - 1, r1 = Math.ceil(v1) + 1, m0 = Math.floor((u0 - Math.abs(side(v0)) - Math.abs(side(v1))) / 2.9) - 1, m1 = Math.ceil((u1 + Math.abs(side(v0)) + Math.abs(side(v1))) / 2.9) + 1;
    for (let v = r0; v <= r1; v++) big.push(along(v, u0 - 0.5, u1 + 0.5));
    for (let m = m0; m <= m1; m++) {
      const c = cross(m), d = cross(m + 1); mid.push(over(c, r0, r1));
      if (((m % 4) + 4) % 4 === 1) { const q = c + (d - c) * 0.5; water.push(run(r0, r1, (v) => xy(q + 0.7 * Math.sin(v * 0.42 + s), v), 0.3)); }
      for (let v = r0; v < r1; v++) {
        const a = (k) => c + (d - c) * k + side(v + 0.5), k = chance(m, v, s), cell = (p, q, lo, hi) => `${run(p, q, (u) => xy(u + side(lo) - side(v + 0.5), lo), 0.4)}${run(q, p, (u) => xy(u + side(hi) - side(v + 0.5), hi), 0.4).replace('M', 'L')}Z`;
        if (k < 0.13) { green.push(cell(a(0), a(1), v, v + 1)); continue; }
        if (k > 0.8) pale.push(cell(a(0.34), a(0.67), v, v + 1));
        [0.34, 0.67].forEach((n, i) => { if (chance(m * 3 + i, v, s + 1) < 0.78) small.push(run(v, v + 1, (w) => xy(c + (d - c) * n + side(w), w), 0.5)); });
        if (chance(m, v, s + 2) < 0.5) small.push(along(v + 0.5, a(chance(m, v, s + 3) < 0.5 ? 0 : 0.34), a(1)));
      }
    }
    const put = (list, cls, w) => svgEl('path', { d: list.join(''), class: cls, ...(w ? { 'stroke-width': (w * P).toFixed(1) } : {}) });
    e.append(put(pale, 'b'), put(green, 'g'), put(water, 'w', 0.62), put(small, 's', 0.06), put(mid, 'm', 0.14), put(big, 'm', 0.2));
    return e;
  }
  const TURN = 'M7 20V13.500Q7 9 11.500 9H19M14.500 4.500L19 9l-4.500 4.500';
  function buildStreetMap(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'streetmap'), g = room(tall ? 0.9 : 0.86, 1), { W, H } = g, w = place(view), n = Math.max(0, view.idx), town = townOf(songSeed(), tall), { bend, lean } = town;
    const z = clampN(H * 0.027, 13, 24), next = w.after[0]?.text, deep = z * (short ? 2.3 : tall && next ? 5.2 : 3.4), foot = g.bottom - deep, U = n * 1.9 + Math.sin(n * 2.1) * 1.3, R = n * 3;
    box.append(cur); write(cur, toks, false); markBacking('streetmap');
    if (!text) cur.dataset.song = songName();
    /* The words, as large as the bend of their streets leaves room for. */
    const room4 = foot - g.top - z * 0.8, parts = text ? toks.map((t) => t.el) : [cur]; let l = 0;
    cur.style.top = '0'; cur.style.overflowWrap = 'normal';   // a word stays in one piece, on one street
    let P = 0, seats = [];
    const lay = (f) => {
      const wide = Math.min(g.bw, W - f * 1.9 - 12); l = (W - wide) / 2;   // room for the round ends of the streets
      cur.style.fontSize = px(f); cur.style.left = px(l); cur.style.width = px(wide); P = parseFloat(getComputedStyle(cur).lineHeight) || f * 2;
      if (!text) { cur.style.width = 'max-content'; cur.style.maxWidth = px(wide); l = (W - cur.offsetWidth) / 2; cur.style.left = px(l); }   // a break: the song's name
      let row = -1, last = -1e9;
      seats = parts.map((e) => { const own = e === cur, x = own ? W / 2 : l + e.offsetLeft + e.offsetWidth / 2, y = own ? 0 : e.offsetTop; if (y > last + P * 0.5) { row += 1; last = y; } const u = U + (x - W / 2) / P; return { e, row, x, w: e.offsetWidth, mid: y + e.offsetHeight / 2, u, k: bend(u) - bend(U), a: Math.atan(lean(u)) }; });
    };
    const ends = () => [Math.min(...seats.map((q) => q.row + q.k)) - (short ? 0.42 : 0.72), Math.max(...seats.map((q) => q.row + q.k)) + 0.42];
    const f = largest(lay, () => { const [a, b] = ends(); return (b - a) * P <= room4 && cur.scrollWidth <= cur.clientWidth + 1; }, Math.min(H * (short ? 0.16 : 0.12), W * (tall ? 0.115 : 0.074)) * size, 13);
    lay(f);
    const [hi, lo] = ends(), cy = g.top + (room4 - (lo - hi) * P) / 2 - hi * P, cam = { U, C: R + bend(U), P, y: cy };   // where row 0's street is at the middle of the screen
    const through = (c) => (u, v) => [W / 2 + (u - c.U) * c.P, c.y + (v - c.C) * c.P], at = through(cam);
    seats.forEach((q) => { q.y = cy + (q.row + q.k) * P; if (q.e !== cur) q.e.style.transform = `translateY(${px(q.y - q.mid)}) rotate(${q.a.toFixed(4)}rad)`; else { cur.style.top = px(q.y - q.mid); cur.style.transform = `rotate(${q.a.toFixed(4)}rad)`; } });

    /* The map under it: of this line's place, and of the way there from the line before. */
    const was = fx && follows('streetmap', view), views = was ? [cam, was.cam] : [cam], seen = views.map((c) => { const a = c.U - W / 2 / c.P, b = c.U + W / 2 / c.P, y0 = c.C - c.y / c.P, y1 = c.C + (H - c.y) / c.P, ks = Array.from({ length: 9 }, (_, i) => bend(a + ((b - a) * i) / 8)); return [a, b, y0 - Math.max(...ks), y1 - Math.min(...ks)]; });
    const reach = [Math.min(...seen.map((q) => q[0])), Math.max(...seen.map((q) => q[1])), Math.min(...seen.map((q) => q[2])), Math.max(...seen.map((q) => q[3]))], ground = deco('div', 'sm-m', streets(town, at, P, reach, W, H)), BAND = 0.67;
    /* A stretch of a street in the colour of the route, from x a to x b of a row. */
    const on = (c, r) => (x) => { const u = c.U + (x - W / 2) / c.P, [a, b] = at(u, c.C - bend(c.U) + r + bend(u)); return `${a.toFixed(1)} ${b.toFixed(1)}`; }, strip = (p, a, b) => { const m = Math.max(2, Math.ceil(Math.abs(b - a) / (P * 0.2))); return 'M' + Array.from({ length: m + 1 }, (_, i) => p(a + ((b - a) * i) / m)).join('L'); };
    const rows = []; seats.forEach((q) => { const r = (rows[q.row] ??= { a: 1e9, b: -1e9 }); r.a = Math.min(r.a, q.x - q.w / 2); r.b = Math.max(r.b, q.x + q.w / 2); });
    const pad = f * 0.2, way = scene(W, H, 'sm-r'), lit = scene(W, H, 'sm-r on'); way.append(svgEl('path', { d: rows.map((r, i) => strip(on(cam, i), r.a - pad, r.b + pad)).join(''), 'stroke-width': P * BAND, class: 'e' }), svgEl('path', { d: rows.map((r, i) => strip(on(cam, i), r.a - pad, r.b + pad)).join(''), 'stroke-width': P * BAND - Math.max(3, f * 0.07) }));
    for (const e of [way, lit]) e.style.setProperty('--w', px(P * BAND - Math.max(3, f * 0.07)));
    if (was) { const old = scene(W, H, 'sm-r'), k = P / was.cam.P; old.append(svgEl('path', { d: was.rows.map((r, i) => strip(on(was.cam, i), r.a, r.b)).join(''), 'stroke-width': was.cam.P * BAND * k })); ground.append(old); timeline.add(old, [{ opacity: 1 }, { opacity: 0 }], { duration: Math.min(450, fx.dur) }, fx.start); }
    box.prepend(ground, deco('i', 'sm-far'), hide(way), hide(lit));

    /* At the foot: where it goes next, the time, and how long it still takes. */
    const bar = el('div', 'sm-b' + (tall ? ' tall' : '')), left4 = player.durationMs && view.synced ? mins(left(view)) : '', times = deco('span', 'sm-v', ...nowIn('sm-n'), ...(left4 ? [label('sm-k', left4 + ' to go')] : []));
    if (next && !short) bar.append(deco('i', 'sm-a', drawing('0 0 24 24', TURN)), lineOf(next, 'sm-t')); else if (!short) bar.append(label('sm-t', songName()));
    bar.append(times); bar.style.cssText = `top:${px(foot)};height:${px(deep)};font-size:${px(z)}`; box.append(bar);
    if (!text) { way.style.opacity = 0.7; return; }

    /* The street under each word lights up bit by bit as it is sung. */
    const many = Math.max(1, Math.ceil(seats.reduce((a, q) => a + q.w, 0) / (P * 0.17) / 90));   // at most some ninety bits
    toks.forEach((t, i) => {
      const q = seats[i], r = rows[q.row], first = !i || seats[i - 1].row !== q.row, end = i === toks.length - 1 || seats[i + 1].row !== q.row, rtl = seats[i + 1] && !end ? seats[i + 1].x < q.x : !first && seats[i - 1].x > q.x;
      let a = first ? (rtl ? r.b + pad : r.a - pad) : (rtl ? (q.x + q.w / 2 + seats[i - 1].x - seats[i - 1].w / 2) / 2 : (q.x - q.w / 2 + seats[i - 1].x + seats[i - 1].w / 2) / 2), b = end ? (rtl ? r.a - pad : r.b + pad) : (rtl ? (q.x - q.w / 2 + seats[i + 1].x + seats[i + 1].w / 2) / 2 : (q.x + q.w / 2 + seats[i + 1].x - seats[i + 1].w / 2) / 2);
      const m = Math.max(1, Math.round(Math.abs(b - a) / (P * 0.17 * many))), long = fx ? Math.min(t.next - t.at, 900) : 0, p = on(cam, q.row);
      for (let k = 0; k < m; k++) { const e = svgEl('path', { d: strip(p, a + ((b - a) * k) / m, a + ((b - a) * (k + 1)) / m + (end && k === m - 1 ? 0 : Math.sign(b - a) * 1.5)), class: (first && !k) || (end && k === m - 1) ? 'end' : '' }); lit.append(e); if (fx) turn(e, 'transparent', 'var(--k0)', t.at + (long * k) / m, fx.start); }
      if (fx) turn(t.el, 'var(--unlit)', 'var(--cur)', t.at, fx.start);
    });
    /* A place on the map for each picture, at the side of the street over its word. */
    const D = f * 0.84; toks.forEach((t, i) => {
      if (!t.pic) return; const q = seats[i], e = deco('i', 'sm-p', icon(t.pic.id, 'sm-i')), up = P * BAND * 0.5 + D * 0.34;
      e.style.cssText = `left:${px(q.x + Math.sin(q.a) * up)};top:${px(q.y - Math.cos(q.a) * up)};--d:${px(D)}`; box.append(e);
      if (!fx) return; turn(e, 'var(--chip)', 'var(--k1)', t.at, fx.start); turn(e.firstChild, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start); pop(e, t.at, t.next, fx, 0.8);
    });
    keep('streetmap', view, { cam, rows: rows.map((r) => ({ a: r.a - pad, b: r.b + pad })) });
    if (!fx) return;
    show(way, 0, fx, 140);
    if (was) {
      const o = was.cam, to = (k) => { const P1 = o.P * (P / o.P) ** k, s = P1 / P, c = { U: o.U + (U - o.U) * k, C: o.C + (cam.C - o.C) * k, y: o.y + (cy - o.y) * k }; return { transform: `translate(${px(W / 2 + (U - c.U) * P1 - (s * W) / 2)}, ${px(c.y + (cam.C - c.C) * P1 - s * cy)}) scale(${s.toFixed(4)})` }; };
      film(ground, [{ at: 0, v: [0], ease: slowly }, { at: Math.min(1300, fx.dur * 0.7), v: [1] }], ([k]) => to(k), fx);
    }
  }

  /* ---------- Rain radar ----------
     Britain, Ireland and the coast across the water (Natural Earth, public domain), in twentieths of a degree of longitude from
     14 W and 62.5 N, in Mercator's projection. */
  const COAST = 'M531 263l0 4-5 3-2 4 4 3 0 3-6 4-1 13-4 1-4-14-7-1-3-4 1-5-4-9 6-1 4-7 3 0 1 1 0 7 2 1 3-7-2-3 7-5 8 2zM493 269l3 10 0 7-3 3-4 0-9-4-3-7 0-6 9-3 4 2zM218 162l0 4-2 4-16 13-1 4 4 2-6 9 15-5 7 1 19-1 5 3 1 5-4 8-5 15-7 11-14 7 8-1 5 3 0 2-2 2-5 0-7 6-9-2 4 3 11 2 4-3 5 0 9 5 10 11 8 31 12 7 11 13-2 3 6 14-7-4-8 0 7 1 11 12 2 6-6 9 5 3 2-1 3-4 10 0 7 2 5 5 2 9-3 12-4 4-3 0 1 4-2 2-5 0-4 2 3 1 0 4-10 4 3-1 3 3 4 1 10 0 0 6-7 4-2 4-4 0-11 5-8-2-12 2-12-4 1 2-3 3-11 0 2 3-2 1-6-1-2 1-7-3-4 0-8 2-6 12-2 1-8-5-11 3-5 4-2 4-3 0-4-2-3 1-1-2 6-4 9-9 6-7 2-7 4-1 2-5 7-2 14 1 14-17-17 11-5-1-7-5-7 0 3-3-6-2-4 0-6 4-5-4-2-5 1-2 20-11 4-8-2-2 0-11-12 4 9-11 9-6 7-1 3 0 4 3-1-5 2-1 3 4 3 0-3-1-3-6 2-7-2-1 0-5 3-2 1-6 0-1-6 2-8-12-1-3 3-8 4-4 4-2-10 0-8 6-4 0-2-2-5 3-6-3-2 5-3-2-2-8 2 0 7-18-4-7 1-6 1-3 4 0-5-4 1-4-3 5-6 5 1-6 2-5-6 7 1 6-4 16-1 2-3 0 1-10 4-7-2 0 0-9 4-16 4-9-9 8-4-1-2-5-4 0 8-6-2-2 5-7 1-5-5-7 4-4-2-1-1-4 3-8 9 0-5-7 1-6 7-1-2-5 2-7 4 0 2 2 4-2 1 2 24-5 4 1zM136 289l3-1 2-4 10-2 6 1 9 14 0 2-4 2 0 2 6-1 3 6-1 2-3-4 0 6 2 0-1 4-5 1-3 6-4-1 1 2-4 1 4 14 2 22-3 13-5 6 3 3-5 2-5 0-2 1-1-3-1 3-11 2-2 4-4 1-4 4-7-2 1 5-9 5-10 3-3-1-8 1 7-6-12 2 10-9-10 4-5-1-1-2 10-9-10 0 1-2 4-3 8 1-3-5 5-4 17-5-4-2-3 4-8-1-7 3 8-7 2-4-1-2 3-5 7-3-4-2-7 1-2-4-6 0 2-2-6 0 1-2-1-3 8-2-4-1 0-3 6-2 0-3-6 1 1-8-2 0-1-3-2 1 0-2 2-3 9-1 5 1 3 3 3-3 9 2-1-4 7-5 2-5-6 1-6-2 7-8 0-4 3-5 10-1 0-2 2 0 2 4-2 5 3-2 0-7 4-2-1-2 1 0 7 4-4 4zM600 0l0 603-22 0-7-8-3-2-2 1-4 9-7 0-2-3-3-11 6-4-3-4-4 2-5-2-3 4-11 5-1 0 1-2-5 3-1 5 5 7-273 0 2-15 5 4 3 9 3 2-5-13-8-7 0-2 3 1-2-16-5-1-8-5-6-11 2-5-4-3 2-3 7 1-4-3-11 0-1-2 2-2-2-2-4 0-1-3-5 0-2-2-6 0-9-4-8 0-3-4-5-2 7-4-5-4 7 0-3-2-6 0 0-5 3-3 10-2 7 0 5-4 4 0 5 1 6 8 5-4 7 1 2 1 2-3 2 2 8-1-3-4-1-12-4-9-1-6 12 0 2 9 20 3 11-5-5-2 1-6 8-5 13-4 3-3 4-5 0-15 3-6 14-5 20-10 9 1 6-1-4-2-4 1-4-1-3-3 6-2 8 5 3-1-6-4 4 0-5-6 2-4 9-13 5-21 3 2 3-2 6-5 4-5 10-5 15-1 3 4 5 1-3-3 3-9 9-2 7 0 3 5-1 3 2 1 3-6 3 3 0 4 1-13 1-3 6 2 6-1 8 8 4 2-3-2-7-8-6-3-2-2 0-9-2-2-3 1 0-4 6-2 0-3-5-8-3-12 2-1 0-6-1-3-9-7 1-13-2-6 1-17 8 2 2 2 5-8 3-3 3 4 1-11-3-2-2 1-5 11-6 2-4-3 1-4 6-9 17-2 10-16 6-1 7-4-3 4 1 14-4 9 0 14 4 3 7 0 2 3-1 3-1 3-5 3-3-3-2 1-3 14-6 1 2 3-8 9 1 8-4 8 5 1 1 7 3 1 2 4 1 3-4 4 6-1 1 3 3-1 8 4 5-2 1 3-1 4-4 3 1 3 11 2 8-7 6-1 10-10 9 2 2 4 6 5 6 0 4 12 13 5-1-6-12-2-2-8 8 6 3 0 32-11 0-69-3 4-4-3-19 2 1 4-4-1-7 8 0 4 3 7-3 5-8-2-10 3-8-2 1-12-10-19 5 2 2-1-3-7 4 0 1-2 0-4-4-2-6-9-5-11-2-9-2 1-1-9-3-2-1-9-3-1-2-5 0-8-4-1-2-24 1-4 2 0 2 2 0-1-1-2-10-3-4-8-1-15-1 3 0 4-3 3 1 10-5 10-2-1-5 3-4-6-2 0 3 4-1 2-7 4 2 2-2 2-23 23-14 5-9 0-2-5-2 0-1 3-3-1-1-1 3-4-1-1-5 0-14-10-4-8 1-10 1-1 10 5 5-5-5 2-4-5 1-4 0-4 9-10-17 10-4 5-4 0 0-2 2-14 4-6 6 3 2-3 7-4-7 1-2-3 6-8 2-6 7-7 1 2 0 8 3-11 6-4-13 4-4 3-5 11-4 3-4 7-7 7-1-7 2-10 6 0 4-2-8-3-3-10 10-10-8 5-3-3-2-16 2-2 8 1 10-2 8 1 8-3 3 4 2 4 0-5 11-5-4-1-1-3 2-6-2 3-1 8-3 1-10-2-1-4-2 6-2 1-6-2-15 3-5-3-2-3 0-8 7-2-8-9 1-8 9 0 11 5 9-1 6-3-12 1-14-4-4 0-2-1-1-3 1-5 2-2 2 2 4-7 7-4 4 3 10-3 2-3-11 3 1-4zM192 319l-4 4-4-1 2-5 5-6 2 5zM178 275l-5-1-1-5 2-3 3 1zM164 243l-10 2 0-2 2-1 1-4-3-3 0-2 4-1 3 4 4 2zM157 258l2 8-5 3 0-6-4 3 1-4zM161 262l-2 0 0-3 3-3-1-1 0-1 4-3zM259 83l-2-3 1-5 2 1zM254 82l0 3 1-1 2 3 2-1-5 23-1-1 1-10 0-2-4 1-3-4 6-2-2-6-2-1 4-5 1 0zM264 71l-1 5-1 0 0-5zM217 151l-3 1-2-5 3 0zM196 348l3 0-1 2-5 4-4-4 0-4 5-1zM219 142l5 2 0 3-8-1-1-3-2 2 0-4 2-3 4 2zM148 30l-1 1-5-5 5 1zM146 45l-4-4-1-4 4 3zM136 16l3 2-1 1-6-1 0-3zM147 12l0 5-4-1 2 8-5-7-3-8 4-1zM225 136l-1 1-1-3-4-4 1 0zM152 10l-1 4-2-1 0-7zM156 168l-3 7-4 3 3 1 0 2-11 10-1 0-2-2 5-4-4-3 1-2-2-2 0-3 2-2 2 2 3 0-1-5 11-7zM157 200l0 7 10 3-6 7-1 0-1-6-5 0-3-4-5-1-1-3 3-3 0-2 4-1 1-3 2 1zM136 194l2 2-2 3-6-2 1-2zM135 215l-3-1 0-9 3 0zM582 290l-8-3 1-7 8 5zM554 312l0 3-4-2-2 3-4-2 0-8 3-5 1 0 2 3 3 2-1 3zM507 294l8 3 0 5-6 1-8-5 0-5 4-1zM481 294l-5 0 0-6 4 3zM492 263l-1 0 0-8 2 5zM506 311l-3 0-3-2 1-2 4 1zM446 298l0-4 3-5-1 5 5 0-6 2zM259 433l-4 4-6-3 5-3zM573 603l-4-3 2-3 5 6zM359 400l2 3-2 0-5-2zM379 60l-3 0 1-5 2 2zM382 92l0 4-3-2 0-8z';
  const onMap = (la, lo) => [(lo + 14) * 20, (merc(la) - merc(62.5)) * 20];
  const TOWNS = [['London', 51.51, -0.13, 1], ['Plymouth', 50.37, -4.14], ['Cardiff', 51.48, -3.18, 1], ['Birmingham', 52.48, -1.9], ['Norwich', 52.63, 1.3], ['Manchester', 53.48, -2.24, 1], ['Newcastle', 54.98, -1.61], ['Edinburgh', 55.95, -3.19, 1], ['Inverness', 57.48, -4.22], ['Aberdeen', 57.15, -2.09], ['Belfast', 54.6, -5.93, 1], ['Dublin', 53.35, -6.26]];
  const STEP = 250, LEVELS = [0.5, 0.57, 0.64, 0.71, 0.78];
  /* The rain: two fields of squares that blow over from the west, a front and the showers behind it, one a square every STEP
     and the other half as fast. Each column is worked out once and kept for the lines after it. */
  let sky = { key: '' };
  function column(layer, i, rows, s) {
    const key = `${s}/${rows}`; if (sky.key !== key) sky = { key, cols: [new Map(), new Map()] };
    const kept = sky.cols[layer]; let c = kept.get(i); if (c) return c;
    if (kept.size > 1200) kept.clear();
    c = new Uint8Array(rows); kept.set(i, c);
    const q = 64 / rows;   // as large on a small screen as on a large one
    for (let j = 0; j < rows; j++) {
      const x = i * q, y = j * q, rough = noise(x * 0.085, y * 0.1, s + layer) * 0.62 + noise(x * 0.21, y * 0.24, s + 3) * 0.26 + noise(x * 0.52, y * 0.55, s + 7) * 0.12;
      const way = (((x + y * 0.55 + noise(0, y * 0.07, s) * 22) % 118) + 118) % 118 - 59, v = layer ? rough * 1.02 - 0.06 : rough * 0.66 + 0.4 * Math.exp(-(way * way) / 190);
      c[j] = LEVELS.filter((l) => v > l).length;
    }
    return c;
  }
  /* The colours of the rain as numbers. A canvas works out any kind of colour the style sheet may hold. */
  function shades(box) {
    const own = getComputedStyle(box), cv = el('canvas'), x = (cv.width = LEVELS.length, cv.height = 1, cv.getContext('2d', { willReadFrequently: true }));
    LEVELS.forEach((_, i) => { x.fillStyle = '#2B86D9'; x.fillStyle = own.getPropertyValue('--r' + i).trim(); x.fillRect(i, 0, 1, 1); });
    const d = x.getImageData(0, 0, LEVELS.length, 1).data; return LEVELS.map((_, i) => [...d.slice(i * 4, i * 4 + 3)]);
  }
  const blown = (layer, t) => Math.floor(t / (STEP * (layer + 1)));   // how many squares it has come by then
  function buildRainRadar(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'rainradar'), g = room(tall ? 0.9 : 0.5, 1), { W, H } = g, s = songSeed() % 97, z = clampN(H * 0.026, 13, 24);
    const [cx, cy] = onMap(54.45, -2.7), k = Math.min((H * (tall ? 0.42 : 0.84)) / 303, (W * (tall ? 0.86 : 0.33)) / 168), X0 = W * (tall ? 0.52 : 0.735), Y0 = tall ? g.top + H * 0.2 : H * 0.475, at = (x, y) => [X0 + (x - cx) * k, Y0 + (y - cy) * k];
    const map = (cls) => { const e = scene(W, H, cls); e.append(svgEl('path', { d: COAST, transform: `translate(${(X0 - cx * k).toFixed(1)} ${(Y0 - cy * k).toFixed(1)}) scale(${k.toFixed(3)})`, 'vector-effect': 'non-scaling-stroke' })); return e; };
    const foot = g.bottom - z * (short ? 2.5 : 3.2), most = STEP * 200, dur = Math.min(fx ? fx.dur : 0, most), start = view.lines[view.idx]?.t ?? 0, t0 = fx || !text || !view.synced ? start : start + Math.min(lineWindow(view.lines, view.idx).dur || 0, most), t1 = t0 + dur;   // still: as it is at the end of the line

    /* The rain, drawn one dot a square and shown that much larger. */
    const C = Math.round(clampN(Math.min(H * 0.0145, W * 0.02), 6, 15)), rows = Math.ceil(H / C), cols = Math.ceil(W / C), rgb = shades(box);
    const wet = (x, y, t) => Math.max(...[0, 1].map((l) => column(l, Math.floor(x / C) - blown(l, t), rows, s)[clampN(Math.floor(y / C), 0, rows - 1)])), rain = deco('div', 'rr-r');
    [1, 0].forEach((l) => {
      const a = blown(l, t0), b = blown(l, t1), n = cols + b - a, cv = el('canvas'), x = (cv.width = n, cv.height = rows, cv.getContext('2d')), im = x.createImageData(n, rows), T = (m) => `translateX(${px((m - b) * C)})`;
      for (let i = 0; i < n; i++) { const c = column(l, i - b, rows, s); for (let j = 0; j < rows; j++) if (c[j]) { const o = (j * n + i) * 4, [r, v, u] = rgb[c[j] - 1]; im.data[o] = r; im.data[o + 1] = v; im.data[o + 2] = u; im.data[o + 3] = 255; } }
      x.putImageData(im, 0, 0); cv.style.cssText = `width:${px(n * C)};height:${px(rows * C)};transform:${T(b)}`; rain.append(cv);
      if (fx && b > a) { const S = STEP * (l + 1), first = S - (t0 % S); track(cv, Array.from({ length: b - a + 1 }, (_, m) => ({ at: m ? Math.min(dur, first + (m - 1) * S) : 0, transform: T(a + m), easing: 'step-end' })), fx.start); }
    });
    box.append(hide(map('rr-land')), rain, hide(map('rr-coast')), deco('i', 'rr-far' + (tall ? ' tall' : '')), cur);

    /* Towns. The pictures of the line go to those it rains on as their words are sung, as far as there is room. */
    const D = clampN(Math.min(H * 0.072, W * 0.11), 28, 62), small = k * 303 < 420, spots = TOWNS.map(([name, la, lo, big]) => { const [x, y] = at(...onMap(la, lo)); return { name, x, y, big }; }).filter((q) => q.y > g.top * 0.9 && q.y < foot - z && (tall || q.x > W * 0.53)), used = [], y0 = tall ? Y0 + k * 154 : g.top, low = tall ? y0 : foot;   // the words start at y0
    const pins = toks.filter((t) => t.pic); pins.forEach((t) => {
      const free = spots.filter((q) => !used.includes(q) && q.y + D * 0.5 + z * 1.3 < low && used.every((o) => Math.abs(o.y - q.y) > D * 1.42 || Math.abs(o.x - q.x) > Math.max(D * 1.5, z * 4.6))), when = t0 + (fx ? t.at : 0), best = free.map((q, i) => [wet(q.x, q.y, when) + lump(i, t.at % 97, s) * 0.5, q]).sort((a, b) => b[0] - a[0])[0]?.[1];
      if (best) { used.push(best); best.t = t; }
    });
    spots.forEach((q) => {
      const long = z * 0.6 * (q.name.length + 1), west = small && q.x < X0, near = !q.t && used.some((o) => Math.abs(o.y + D * 0.2 - q.y) < D * 0.72 + z * 0.5 && o.x > q.x - D - (west ? long : 0) && o.x < q.x + (west ? 0 : long) + D * 0.8); if (near || (small && !q.big && !q.t) || (!q.t && q.y + z * 0.7 > low)) return;   // no room for its name
      const e = deco('i', 'rr-t' + (q.t ? ' has' : west ? ' west' : ''), el('i', 'rr-d'), label('rr-n', q.name)); e.style.cssText = `left:${px(q.x)};top:${px(q.y)};font-size:${px(z * (small ? 0.84 : 0.8))};--d:${px(D)}`; box.append(e);
      if (!q.t) return;
      const t = q.t, p = el('i', 'rr-p'), ico = icon(t.pic.id, 'rr-i'); p.append(ico); e.prepend(p);
      if (!fx) return; turn(p, 'var(--chip)', 'var(--k0)', t.at, fx.start); turn(ico, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start); pop(p, t.at, t.next, fx, 0.84);
    });

    /* The words, over open water. */
    write(cur, toks, false); markBacking('rainradar'); pins.forEach((t) => t.el.classList.add('s15-star'));
    if (!text) cur.dataset.song = songName();
    cur.classList.toggle('mid', tall);
    const l0 = tall ? (W - g.bw) / 2 : Math.max(W * 0.055, 20);
    seat(cur, l0, y0, tall ? g.bw : Math.min(g.bw, W * 0.53 - l0), foot - z * 0.6 - y0, Math.min(H * (short ? 0.19 : 0.13), W * (tall ? 0.118 : 0.066)) * size);

    /* The bar at the foot: how far the song is, with the time of day on its handle, and what the colours mean. */
    const all = player.durationMs || 0, edge = Math.max(W * 0.055, 20), key = short || tall ? 0 : z * 13, len = W - edge * 2 - key, f = (t) => (all && view.synced ? clampN(t / all, 0, 1) : 0), bar = deco('div', 'rr-b'), knob = el('i', 'rr-k'), fill = el('i', 'rr-f'), rail = el('i', 'rr-l');
    const pos = (t) => `translateX(${px(len * f(t))})`, grow = (t) => `scaleX(${Math.max(0.0001, f(t)).toFixed(5)})`, tag = el('i', 'rr-c');
    tag.append(...nowIn('rr-w')); rail.append(fill); bar.append(rail, knob, tag);
    if (key) bar.append(deco('span', 'rr-y', label('', 'Light'), ...LEVELS.map((_, i) => { const e = el('i'); e.style.background = `var(--r${i})`; return e; }), label('', 'Heavy')));
    bar.style.cssText = `left:${px(edge)};right:${px(edge)};top:${px(foot)};font-size:${px(z)};--len:${px(len)}`; box.append(bar);
    knob.style.transform = pos(t1); fill.style.transform = grow(t1);
    const half = z * 2.1, tagAt = (t) => `translateX(${px(clampN(len * f(t), half, Math.max(half, len - half)))})`; tag.style.transform = tagAt(t1);
    if (!fx) return;
    const easing = `steps(${Math.max(2, Math.round(dur / STEP))}, jump-none)`; [[knob, pos], [fill, grow], [tag, tagAt]].forEach(([e, p]) => track(e, [{ at: 0, transform: p(t0), easing }, { at: dur, transform: p(t1) }], fx.start));
    toks.forEach((t) => turn(t.el, 'var(--unlit)', t.pic ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
  }

  /* ---------- Trail run ---------- */
  const hill = (x, z, s) => (noise(x * 2.3, z * 2.2, s) * 0.8 + noise(x * 5.1 + 9, z * 4.9, s) * 0.2 - 0.5) * 1.3 + 0.5;   // 0 to 1; x: lines sung, z: how far from you
  const trail = (x, s) => 0.3 + 0.34 * noise(x * 1.6, 3.7, s + 5) + 0.06 * noise(x * 6, 8.1, s);
  /* Contour lines of the land from x0 to x1, each drawn as high as it is, so that the hills stand up. */
  function relief(s, x0, x1, to, W, H) {
    const nz = 42, nx = Math.round(76 * (x1 - x0)), low = 0.06, by = 0.055, count = 17, out = Array.from({ length: count }, () => []), v = [];
    for (let j = 0; j <= nz; j++) { v.push([]); for (let i = 0; i <= nx; i++) v[j].push(hill(x0 + ((x1 - x0) * i) / nx, j / nz, s)); }
    const P = (i, j, h) => { const [x, y] = to(x0 + ((x1 - x0) * i) / nx, j / nz, h); return x.toFixed(1) + ' ' + y.toFixed(1); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], d = v[j + 1][i], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
      for (let k = Math.max(0, Math.ceil((lo - low) / by)); k < count && low + k * by < hi; k++) {
        const h = low + k * by, q = [];
        if (a < h !== b < h) q.push(P(i + (h - a) / (b - a), j, h)); if (b < h !== c < h) q.push(P(i + 1, j + (h - b) / (c - b), h)); if (d < h !== c < h) q.push(P(i + (h - d) / (c - d), j + 1, h)); if (a < h !== d < h) q.push(P(i, j + (h - a) / (d - a), h));
        for (let m = 0; m + 1 < q.length; m += 2) out[k].push(`M${q[m]}L${q[m + 1]}`);
      }
    }
    const e = scene(W, H, 'hk-land'); out.forEach((l, k) => { if (l.length) e.append(svgEl('path', { d: l.join(''), style: `--h:${Math.round(20 + (k / (count - 1)) * 80)}%` })); });
    return e;
  }
  const climb = (p, s) => 0.16 + 0.84 * (noise(p * 5, 1.3, s + 20) * 0.7 + noise(p * 17, 4.1, s) * 0.22 + noise(p * 40, 2, s) * 0.08);   // the whole song's run, 0 to 1
  function buildTrailRun(view) {
    const { cur, toks, text, rtl, fx, box, tall, short, size } = surface(view, 'trailrun'), g = room(0.9, 1), { W, H } = g, w = place(view), s = songSeed() % 97, n = Math.max(0, w.n - 1), z = clampN(H * 0.024, 12, 23), edge = (W - W * 0.9) / 2;
    const ph = short ? 0 : H * 0.085, foot = g.bottom - (short ? 0 : z * 1.9), top = H * (tall ? 0.43 : short ? 0.5 : 0.44), low = foot - ph - H * (short ? 0.02 : 0.05), span = W * (tall ? 1.3 : 0.92), a = tall ? 0.24 : 0.14, D = clampN(Math.min(H * 0.075, W * 0.12), 30, 64);
    /* x in lines sung, z from you (0) to the far side (1), h the height: to the screen. */
    const to = (x, d, h) => { const k = 1 / (1 + d * 0.9); return [W / 2 + (x - n - 0.5) * span * (0.78 + 0.22 * ((k - 0.526) / 0.474)) , low - ((1 - k) / 0.474) * (low - top) * 0.86 - (h - 0.45) * H * (short ? 0.16 : 0.2) * (0.55 + 0.45 * k)]; };
    const spot = (x) => { const d = trail(x, s); return to(x, d, hill(x, d, s)); }, x0 = n - (text ? 1.1 : 0.2), x1 = n + 1.25, x = (k) => n + a + (1 - 2 * a) * k, way = (p, q, m) => Array.from({ length: m + 1 }, (_, i) => { const [u, v] = spot(p + ((q - p) * i) / m); return `${i ? 'L' : 'M'}${u.toFixed(1)} ${v.toFixed(1)}`; }).join('');
    const ground = deco('div', 'hk-g'), route = deco('div', 'hk-g'), path = way(x0, x1, 90), line = (cls) => { const e = scene(W, H, cls); e.append(svgEl('path', { d: path })); return e; }, drawn = scene(W, H, 'hk-on'), run = (drawn.append(svgEl('path', { d: way(x0, x(0), 40) })), drawnWay(drawn, (k) => spot(x(k)), 36)), dot = deco('i', 'hk-d'), R = (k) => { const [u, v] = spot(x(k)); return `translate(${px(u)}, ${px(v)})`; };
    const was = fx && n ? follows('trailrun', view) : null, from = -1 + 2 * a;   // the next stretch comes in from the right, so the runner is back on the left
    ground.append(relief(s, was ? n - 1.25 : n - 0.25, n + 1.25, to, W, H)); route.append(line('hk-off'), drawn, dot);
    box.append(ground, deco('i', 'hk-far'), route, cur);
    /* The climb of the whole song, and how much of it is done. */
    const all = player.durationMs || 1, t0 = view.lines[view.idx]?.t ?? 0, done = (t) => edge + clampN(t / all, 0, 1) * (W - edge * 2);
    let prof = null;
    if (!short && view.synced) {
      const mark = deco('i', 'hk-k'), shape = `M${edge} ${foot}` + Array.from({ length: 121 }, (_, i) => `L${(edge + (i / 120) * (W - edge * 2)).toFixed(1)} ${(foot - climb(i / 120, s) * ph).toFixed(1)}`).join('') + `L${W - edge} ${foot}Z`, area = (cls) => { const e = scene(W, H, cls); e.append(svgEl('path', { d: shape })); return e; };
      prof = { on: opening('hk-e', W, H, area('hk-a')), mark, T: (t) => `translateX(${px(done(t))})` }; mark.style.cssText = `top:${px(foot - ph * 1.16)};height:${px(ph * 1.16)}`;
      let up = 0; for (let i = 1, k = (t0 / all) * 120; i <= k; i++) up += Math.max(0, climb(i / 120, s) - climb((i - 1) / 120, s)) * 90;
      const stat = (v, k) => deco('span', 'hk-v', label('hk-x', v), ...(tall ? [] : [label('hk-u', k)])), stats = deco('div', 'hk-b', stat(((t0 / 60000) * 0.2).toFixed(2) + ' km', 'distance'), stat('+' + Math.round(up) + ' m', 'climb'), stat(mins(t0), 'time'));
      stats.style.cssText = `top:${px(foot + z * 0.45)};font-size:${px(z)};left:${px(edge)};right:${px(edge)}`; box.append(hide(area('hk-a off')), prof.on, mark, stats);
    }
    dot.style.transform = R(text ? 1 : 0); run.show(text);
    if (prof) { const e = text ? w.start + (fx ? fx.dur : lineWindow(view.lines, view.idx).dur || 0) : t0; prof.on.to(done(e)); prof.mark.style.transform = prof.T(e); }

    /* Photos taken on the way, each where the runner is as its word is sung. */
    const T = fx ? sungBy(toks, fx) : 1, pins = toks.filter((t) => t.pic), ks = pins.map((t, i) => (fx ? clampN(t.at / T, 0.03, 0.97) : (i + 1) / (pins.length + 1)));
    for (let k = 0; k < 8; k++) ks.forEach((q, i) => { const o = (D * 1.12) / (span * (1 - 2 * a) * 0.9) - (q - ks[i - 1]); if (i && o > 0) { ks[i - 1] -= o / 2; ks[i] += o / 2; } });
    pins.forEach((t, i) => {
      const [u, v] = spot(x(clampN(ks[i], 0, 1))), e = deco('i', 'hk-p', icon(t.pic.id, 'hk-i')); t.high = v - D * 1.5;
      e.style.cssText = `left:${px(u)};top:${px(v)};--d:${px(D)}`; route.append(e);
      if (!fx) return;
      turn(e, 'var(--chip)', 'var(--k0)', t.at, fx.start); turn(e.firstChild, 'var(--unlit)', 'var(--k-ink)', t.at, fx.start); pop(e, t.at, t.next, fx, 0.84);
    });
    write(cur, toks, false); markBacking('trailrun'); pins.forEach((t) => t.el.classList.add('s15-star'));
    if (!text) cur.dataset.song = songName();
    const below = Math.min(top + (low - top) * (short ? 0.1 : 0.06) - H * 0.02, ...pins.map((t) => t.high - H * 0.012));   // the words end above the photos
    seat(cur, edge, g.top, Math.min(W - edge * 2, g.bw), Math.max(H * 0.2, below - g.top), Math.min(H * (short ? 0.17 : 0.13), W * (tall ? 0.118 : 0.08)) * size);
    if (!text) return;
    keep('trailrun', view, {});
    if (!fx) return;
    toks.forEach((t) => turn(t.el, 'var(--unlit)', t.pic ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
    const steps = 24;
    track(dot, Array.from({ length: steps + 1 }, (_, i) => ({ at: (T * i) / steps, transform: R(i / steps) })), fx.start);
    run.play(T, fx);
    if (prof) { prof.on.play(done(t0), done(t0 + fx.dur), fx.dur, fx); track(prof.mark, [{ at: 0, transform: prof.T(t0), easing: `steps(${Math.max(2, Math.round(fx.dur / 240))}, jump-none)` }, { at: fx.dur, transform: prof.T(t0 + fx.dur) }], fx.start); }
    if (was) { const gone = spot(x(1))[0] - spot(x(0))[0]; for (const e of [ground, route]) film(e, [{ at: 0, v: [1], ease: slowly }, { at: Math.min(1400, fx.dur * 0.7), v: [0] }], ([k]) => ({ transform: `translateX(${px(gone * k)})` }), fx); }
  }

  Object.assign(LAYOUTS, { nightdrive: buildNightDrive, flightmap: buildFlightMap, streetmap: buildStreetMap, rainradar: buildRainRadar, trailrun: buildTrailRun });

  /* ---------- Tiles in the Style panel ---------- */
  const { art, pic, hold } = window.spKit.eleventh;
  const sheet = (w, h, ...list) => drawing(`0 0 ${w} ${h}`, ...list);
  art('nightdrive', (a) => a.prepend(hold('', sheet(207, 100, { d: 'M0 62H207V100H0z', class: 'ln' }, { d: 'M98 62h5L168 100H14z', class: 'rd' }, { d: 'M100.500 66l.6 5h1.300l-1.100-5zM102 75l1.600 8h3l-3-8zM105 88l3.500 12h6L109.500 88z', class: 'mk' })), hold('s', pic('star'))));
  art('flightmap', (a) => a.prepend(hold('', sheet(207, 50, { d: 'M26 40Q100-14 181 34', class: 'way' }, { d: 'M26 40Q76 4 122 11', class: 'on' })), hold('p', drawing('-32 -32 64 64', PLANE))));
  art('streetmap', (a) => a.prepend(hold('', sheet(207, 110, { d: 'M0 6H30V34H0z M142 60H207V96H142z', class: 'g' }, { d: 'M178-4Q160 50 196 114', class: 'w' }, { d: 'M28-4L42 114M66-4L80 114M148-4L160 114', class: 's' }, { d: 'M0 40Q104 42 207 18M0 92Q104 92 207 68M104-4L118 114', class: 'm' }, { d: 'M34 39Q90 38 124 31', class: 'r on' }, { d: 'M36 90Q100 88 142 79', class: 'r' })), hold('b', pic('star'))));
  art('rainradar', (a) => a.prepend(hold('m', sheet(170, 300, { d: COAST, transform: 'translate(-148 -72)' })), hold('r', sheet(92, 92, { d: 'M12 27h18M6 33h30M12 39h24M30 45h18M36 51h18M42 57h24M54 63h18', class: 'a' }, { d: 'M18 33h12M24 39h12M36 51h12M54 57h12', class: 'e' }, { d: 'M24 33h6M42 51h6', class: 'f' }))));
  art('trailrun', (a) => a.append(hold('', sheet(207, 40, { d: 'M0 40V30L24 24 48 27 78 12 104 17 128 8 150 22 180 18 207 26V40z', class: 'off' }, { d: 'M0 40V30L24 24 48 27 78 12 104 17 118 12V40z', class: 'on' })), hold('k')));

  /* ---------- Lyric cards (drawn by share.js, see special5.js; the helpers are special10.js's) ---------- */
  const { put, rect, dot, look } = window.spKit.tenth, TAU = Math.PI * 2, CENTRE = { align: 'center' };
  const stroke = (o, d, c, w, dash) => { const { x } = o; x.save(); x.strokeStyle = c; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; if (dash) x.setLineDash(dash); x.stroke(new Path2D(d)); x.restore(); };
  const fitted = (o, s, wide, z, w) => { o.UI(z, w); return o.cut(s || '', wide); };   // cut to a width in the lettering it will be in
  const clip = (o, l, t, w, h, r, fn) => { const { x } = o; x.save(); o.roundRect(x, l, t, w, h, r); x.clip(); fn(x); x.restore(); };
  const pics = (o, n) => { const l = o.st.plan.pics.slice(0, n); return l.length ? l : ['music-notes']; };
  window.spKit.cards = { ...window.spKit.cards,
    nightdrive: look([0, 0, 4.6], (o) => {
      const { x, p, v, W, bottom } = o, hz = bottom + 2.2 * p, foot = hz + 2.2 * p, cx = W / 2, ray = (a, b, c) => { x.fillStyle = c; x.beginPath(); [[cx, hz], [cx + b, foot], [cx + a, foot]].forEach((q) => x.lineTo(...q)); x.fill(); };
      const road = x.createLinearGradient(0, hz, 0, foot); road.addColorStop(0, v('--bg', '#070A11')); road.addColorStop(1, v('--road-2', '#222936')); rect(o, 0, hz, W, foot - hz, 0, v('--land', '#090D14')); ray(-W * 0.44, W * 0.5, road);
      const edge = o.mix(v('--mark', '#C9D2DF'), 70, 'transparent'); ray(-W * 0.43, -W * 0.418, edge); ray(W * 0.47, W * 0.482, edge);
      for (const [a, b] of [[0.14, 0.2], [0.3, 0.42], [0.62, 0.9]]) { x.fillStyle = v('--mark', '#C9D2DF'); x.beginPath(); [[cx + W * 0.03 * a - 0.07 * p * a, a], [cx + W * 0.03 * a + 0.07 * p * a, a], [cx + W * 0.03 * b + 0.07 * p * b, b], [cx + W * 0.03 * b - 0.07 * p * b, b]].forEach(([l, k]) => x.lineTo(l, hz + (foot - hz) * k)); x.fill(); }
      [-1, 1].forEach((k) => dot(o, cx + k * 0.14 * p, hz + 0.2 * p, 0.05 * p, v('--tail', '#FF3B30')));
      pics(o, 2).forEach((id, i) => { const z = (i ? 1.05 : 1.5) * p, c = cx + (i ? 1 : -1) * (i ? 2.5 : 3.1) * p, t = hz - z * 0.72; rect(o, c - z * 0.26, t + z, z * 0.06, z * 0.34, 0, v('--post', '#59616E')); rect(o, c + z * 0.2, t + z, z * 0.06, z * 0.34, 0, v('--post', '#59616E')); rect(o, c - z / 2, t, z, z, 0.1 * z, v('--s' + i, ['#1559B3', '#0B6B4F'][i])); o.picture(id, c, t + z / 2, z * 0.64, v('--on-s', '#FFFFFF')); });
      o.say();
    }, CENTRE),
    flightmap: look([0, 0, 4.3], (o) => {
      const { x, p, v, W, area, bottom } = o, t = bottom + 1.2 * p, land = v('--land', '#2C4A6B'), k = v('--k0', '#FFC24A'), l = area.l + 0.5 * p, r = area.l + area.w - 0.5 * p, low = t + 2.2 * p, peak = t - 0.4 * p, q = (u) => [(1 - u) ** 2 * l + 2 * u * (1 - u) * W / 2 + u * u * r, (1 - u) ** 2 * low + 2 * u * (1 - u) * peak + u * u * (low - 0.5 * p)];
      const g = W / 88, from = -14; x.fillStyle = o.mix(land, 70, o.bg); for (let j = 0; j < 17; j++) for (let i = 0; i < 88; i++) { const lon = from + (i + (j % 2) / 2) * 1.5, y = merc(62) + (merc(8) - merc(62)) * (j / 16); if (onLand(lon, unmerc(y))) { x.beginPath(); x.arc((i + (j % 2) / 2) * g, bottom + 0.5 * p + j * g * 0.866, g * 0.3, 0, TAU); x.fill(); } }
      const way = (a, b) => 'M' + Array.from({ length: 31 }, (_, i) => q(a + ((b - a) * i) / 30).map((n) => n.toFixed(1)).join(' ')).join('L'), now = 0.66, [cx, cy] = q(now), [ax, ay] = q(now + 0.02);
      stroke(o, way(0, 1), v('--route', '#57708F'), 0.07 * p, [0.01, 0.22 * p]); stroke(o, way(0, now), k, 0.09 * p); [q(0), q(1)].forEach(([a, b]) => { dot(o, a, b, 0.2 * p, o.cur); dot(o, a, b, 0.1 * p, o.bg); });
      pics(o, 2).forEach((id, i, all) => { const [a, b] = q(all.length > 1 ? [0.16, 0.42][i] : 0.34), z = 0.86 * p; rect(o, a - 0.02 * p, b - 0.7 * p, 0.04 * p, 0.7 * p, 0, k); dot(o, a, b - 1 * p, z / 2, k); o.picture(id, a, b - 1 * p, z * 0.6, v('--k-ink', '#241703')); });
      x.save(); x.translate(cx, cy); x.rotate(Math.atan2(ay - cy, ax - cx)); x.scale(0.021 * p, 0.021 * p); x.strokeStyle = o.bg; x.lineWidth = 7; x.fillStyle = o.cur; const plane = new Path2D(PLANE); x.stroke(plane); x.fill(plane); x.restore(); o.say();
    }),
    streetmap: look([1.5, 1, 1.5], (o) => {
      const { x, p, v, W, rows, bottom } = o, t = rows[0].top - 1.7 * p, h = bottom + 1.6 * p - t, mid = t + h / 2, road = v('--road', '#2D3A4D'), street = v('--street', '#232E3E'), k = v('--k0', '#2563EB');
      x.save(); o.roundRect(x, 0, t, W, h, 0); x.clip(); rect(o, 0, t, W, h, 0, v('--land', '#10161F')); x.translate(W / 2, mid); x.rotate(-0.055); x.translate(-W / 2, -mid);
      const across = (y, c, w) => stroke(o, `M${-W * 0.1} ${y}Q${W * 0.3} ${y + 0.4 * p} ${W * 0.55} ${y}T${W * 1.1} ${y}`, c, w), down = (l, c, w) => stroke(o, `M${l} ${t - 3 * p}Q${l + 0.5 * p} ${mid} ${l - 0.2 * p} ${t + h + 3 * p}`, c, w);
      stroke(o, `M${W * 0.8} ${t - 3 * p}Q${W * 0.68} ${mid} ${W * 0.86} ${t + h + 3 * p}`, v('--water', '#0F2A45'), 1.1 * p); [0.2, 0.34, 0.62, 0.95].forEach((q) => down(W * q, street, 0.12 * p)); for (let y = t - p; y < t + h + p; y += 1.9 * p) across(y + 0.95 * p, street, 0.12 * p), across(y, road, 0.32 * p); [0.08, 0.48, 0.76].forEach((q) => down(W * q, road, 0.28 * p));
      rows.forEach((r) => { const y = r.bl - o.cap / 2; rect(o, r.l - 0.6 * p, y - 0.74 * p, r.w + 1.2 * p, 1.48 * p, 0.74 * p, v('--case', '#0A0E15')); rect(o, r.l - 0.54 * p, y - 0.68 * p, r.w + 1.08 * p, 1.36 * p, 0.68 * p, k); });
      o.say('#FFFFFF'); const r = rows[rows.length - 1], a = r.l + r.w * 0.82, b = r.bl + 0.95 * p; dot(o, a, b, 0.52 * p, v('--case', '#0A0E15')); dot(o, a, b, 0.45 * p, v('--k1', '#FFC04D')); o.picture(pics(o, 1)[0], a, b, 0.58 * p, v('--k-ink', '#241600')); x.restore();
      const g = x.createLinearGradient(0, t - 2, 0, t + h + 2); [[0, 1], [0.16, 0], [0.84, 0], [1, 1]].forEach(([q, a2]) => g.addColorStop(q, a2 ? o.bg : o.mix(o.bg, 0.4, 'transparent'))); x.fillStyle = g; x.fillRect(0, t - 2, W, 1.3 * p); x.fillRect(0, t + h - 1.2 * p, W, 1.3 * p);
    }, { align: 'center', lead: 1.86 }),
    rainradar: look([0, 0, 6.4], (o) => {
      const { x, p, v, W, bottom, st } = o, t = bottom + 0.6 * p, h = 5.9 * p, q = h / 292, [cx, cy] = onMap(54.5, -2.7), at = (a, b) => [W * 0.56 + (a - cx) * q, t + h * 0.48 + (b - cy) * q], s = st.plan.seed % 97, c = 0.17 * p, land = new Path2D(), [l0, t0] = at(0, 0);
      land.addPath(new Path2D(COAST), new DOMMatrix([q, 0, 0, q, l0, t0])); x.save(); x.beginPath(); x.rect(0, t, W, h); x.clip(); x.fillStyle = v('--land', '#1B2634'); x.fill(land);
      const shade = LEVELS.map((_, i) => o.mix(v('--r' + i, ['#1F4E9E', '#2B86D9', '#2FAE7A', '#F2C230', '#F0792B'][i]), 84, 'transparent')), J = Math.ceil(h / c), cell = Array.from({ length: Math.ceil(W / c) }, (_, i) => column(0, i + 8, 64, s));
      cell.forEach((col, i) => { for (let j = 0; j < J; j++) { const n = col[Math.floor((j / J) * 64)]; if (n) { x.fillStyle = shade[n - 1]; x.fillRect(Math.round(i * c), Math.round(t + j * c), Math.round((i + 1) * c) - Math.round(i * c), Math.round(t + (j + 1) * c) - Math.round(t + j * c)); } } });
      x.strokeStyle = v('--coast', '#7F93AB'); x.lineWidth = Math.max(1, 0.03 * p); x.stroke(land);
      const edge = (a, b, l, y, w, k) => { const g = x.createLinearGradient(...a, ...b); g.addColorStop(0, o.bg); g.addColorStop(1, o.mix(o.bg, 0.4, 'transparent')); x.fillStyle = g; x.fillRect(l, y, w, k); }; edge([0, t], [0, t + 1.1 * p], 0, t, W, 1.1 * p); edge([0, t + h], [0, t + h - 1.1 * p], 0, t + h - 1.1 * p, W, 1.1 * p); edge([0, 0], [W * 0.2, 0], 0, t, W * 0.2, h); edge([W, 0], [W * 0.84, 0], W * 0.84, t, W * 0.16, h); x.restore();
      pics(o, 2).forEach((id, i) => { const [, la, lo] = TOWNS[[5, 7][i]], [a, b] = at(...onMap(la, lo)); dot(o, a, b, 0.56 * p, o.bg); dot(o, a, b, 0.48 * p, v('--k0', '#FFD15C')); o.picture(id, a, b, 0.6 * p, v('--k-ink', '#241900')); }); o.say();
    }),
    trailrun: look([0, 0, 3.9], (o) => {
      const { x, p, v, st, W, area, bottom } = o, h = 1.5 * p, t = bottom + 2 * p, n = 40, f = (i) => t + h * (1 - (0.34 + 0.3 * Math.sin(i * 0.21 + (st.plan.seed % 7)) + 0.14 * Math.sin(i * 0.53 + 1))), X = (i) => area.l + (area.w * i) / n, k = v('--k0', '#FF8A3D'), now = Math.round(n * 0.68);
      const shape = (to, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(X(0), t + h); for (let i = 0; i <= to; i++) x.lineTo(X(i), f(i)); x.lineTo(X(to), t + h); x.fill(); };
      shape(n, v('--prof', '#24332C')); shape(now, o.mix(k, 34, o.bg)); stroke(o, 'M' + Array.from({ length: now + 1 }, (_, i) => `${X(i).toFixed(1)} ${f(i).toFixed(1)}`).join('L'), k, 0.1 * p);
      pics(o, 3).forEach((id, i, all) => { const q = Math.round(now * ((i + 0.6) / all.length)), z = 0.94 * p; rect(o, X(q) - 0.02 * p, f(q) - 0.56 * p, 0.04 * p, 0.56 * p, 0, k); rect(o, X(q) - z / 2, f(q) - 0.5 * p - z, z, z, 0.26 * z, k); o.picture(id, X(q), f(q) - 0.5 * p - z / 2, z * 0.64, v('--k-ink', '#1F0E02')); });
      dot(o, X(now), f(now), 0.24 * p, k); dot(o, X(now), f(now), 0.13 * p, '#FFFFFF'); o.say();
    }),
  };
  window.spKit.fifteenth = { stroke, fitted, clip, pics, dice };   // for special16.js
})();

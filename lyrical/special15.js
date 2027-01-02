/* Lyrical: five Special styles in the manner of Map pins (2 Jan 2027, Miguel: "give me five more styles similar to Map pins").

   Each is a real view that the line moves through, in the dark, with the words set in it, a slow camera and one light that
   answers the word being sung.

   - Night drive: an empty motorway at night. Road signs with the line's pictures come up and go by as their words are sung.
   - Flight map: the map on an aeroplane's screen. Every line is a flight between two real cities, its pictures on the way.
   - Drone show: a hundred drones over dark water fly into the shape of each word's picture.
   - Arena: a concert from the back of the hall. The line is on the big screen, and the phones in the crowd light up with it.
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
  const { px, EASY, drawing, deco, label, mins, place, songName, artist, surface, write, light, pop, show, turns } = window.spKit.ninth;
  const { shot, isWide, film, glide, FRAME } = window.spKit.seventh;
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

  /* ---------- Drone show ---------- */
  const shapes = new Map(), FREE = {   // what they fly in a line without a picture
    heart: (i, n) => { const a = (i / n) * 2 * Math.PI; return [(16 * Math.sin(a) ** 3) / 34, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 34 - 0.07]; },
    sphere: (i, n) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [(Math.cos(a) * r) / 2.1, (y * 0.94 + Math.sin(a) * r * 0.3) / 2.1]; },
    helix: (i, n) => { const k = i % 2, p = (i - k) / (n - 2), a = p * 4 * Math.PI + k * Math.PI; return [(p - 0.5) * 1.5, Math.sin(a) * 0.27]; },
    star: (i, n) => { const p = (i / n) * 10, k = Math.floor(p), at5 = (j) => { const r = j % 2 ? 0.22 : 0.52, a = (j * Math.PI) / 5 - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; }, [a, b] = [at5(k), at5(k + 1)]; return [a[0] + (b[0] - a[0]) * (p - k), a[1] + (b[1] - a[1]) * (p - k) + 0.04]; },
  };
  function shapeOf(id, n) {   // n places along the outline of a picture, in a box one wide with its middle at 0
    const key = id + n;
    if (!shapes.has(key)) {
      if (FREE[id]) shapes.set(key, Array.from({ length: n }, (_, i) => FREE[id](i, n)));
      else { const p = svgEl('path', { d: WORD_ICONS[id][3] }), L = p.getTotalLength(); shapes.set(key, Array.from({ length: n }, (_, i) => { const q = p.getPointAtLength(((i + 0.5) / n) * L); return [q.x / 256 - 0.5, q.y / 256 - 0.5]; })); }
    }
    return shapes.get(key);
  }
  function pairUp(from, to, d) {   // for each drone the nearest place nobody has taken
    const order = from.map((_, i) => i).sort(() => d() - 0.5), free = to.slice(), out = [];
    for (const i of order) { let b = 0, m = 1e9; free.forEach(([x, y], j) => { const k = (x - from[i][0]) ** 2 + (y - from[i][1]) ** 2; if (k < m) { m = k; b = j; } }); out[i] = free.splice(b, 1)[0]; }
    return out;
  }
  const shore = (W, H, y, seed) => { const d = dice(seed), s = scene(W, H, 'ds-shore'), on = Array.from({ length: Math.round(W / 16) }, () => [d() * W, y - 1.5 - d() ** 3 * H * 0.02]); s.append(svgEl('path', { d: dots(on), class: 'ds-c' }), svgEl('path', { d: on.filter((_, i) => i % 2).map(([x]) => `M${x.toFixed(1)} ${(y + H * 0.012).toFixed(1)}v${(H * (0.012 + d() * 0.03)).toFixed(1)}`).join(''), class: 'ds-r' })); return s; };
  function buildDroneShow(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'droneshow'), g = room(tall ? 0.9 : 0.84, 1), { W, H } = g, n = short ? 76 : 104, d = dice(seedOf(text) + 3), sea = H * (short ? 0.93 : 0.9);
    const high = (sea - g.top) * (short ? 0.46 : 0.56), D = Math.min(high * 0.98, W * (tall ? 0.78 : 0.5)), cx = W / 2, cy = g.top + high * 0.5 - (short ? 20 : 0), put = (list) => list.map(([x, y]) => [cx + x * D, cy + y * D]);
    const glow = deco('i', 'ds-g'), pool = deco('i', 'ds-p'), sky = deco('div', 'ds-s'), list = [];
    glow.style.cssText = `left:${px(cx)};top:${px(cy)};--d:${px(D * 1.9)}`; pool.style.cssText = `left:${px(cx)};top:${px(sea)};--d:${px(Math.min(W * 0.9, D * 1.7))};height:${px(H - sea)}`;
    box.append(shore(W, H, sea, songSeed()), deco('i', 'ds-sea'), glow, pool, sky, cur); box.style.setProperty('--sea', px(sea)); box.style.setProperty('--r', px(clampN(D * 0.021, 4.5, 9)));
    write(cur, toks, false); markBacking('droneshow');
    if (!text) cur.dataset.song = songName();
    const t0 = g.top + high + H * 0.02; seat(cur, (W - g.bw) / 2, t0, g.bw, sea - H * 0.02 - t0, Math.min(H * 0.105, W * (tall ? 0.11 : 0.066)) * size);
    /* Where they fly: into each word's picture, in place by the time it is sung. */
    const pics = toks.filter((t) => t.pic), kinds = Object.keys(FREE), flights = [];
    pics.forEach((t) => { t.el.classList.add('s15-star'); const f = flights[flights.length - 1], up = fx ? Math.max(f ? f.end + 420 : 0, t.at - 620) : 0; if (fx && f && t.at - f.t < 1150) return; flights.push({ id: t.pic.id, t: fx ? t.at : 0, up, end: up + 760 }); });
    if (!flights.length) flights.push({ id: text ? kinds[seedOf(text) % kinds.length] : 'heart', t: 0, up: 0, end: 1100 });
    const was = text && fx ? follows('droneshow', view) : null, places = [was?.at || Array.from({ length: n }, (_, i) => [cx + (((i % 23) / 22) - 0.5) * Math.min(W * 0.8, D * 1.5), sea - 3 - Math.floor(i / 23) * 7])];
    const use = fx ? flights : flights.slice(-1);
    use.forEach((f) => places.push(pairUp(places[places.length - 1], put(shapeOf(f.id, n)), d)));
    const end = places[places.length - 1];
    for (let i = 0; i < n; i++) { const e = el('i', 'ds-d'); e.style.transform = `translate(${px(end[i][0])}, ${px(end[i][1])})`; sky.append(e); list.push(e); }
    if (!text) return;
    keep('droneshow', view, { at: end });
    if (!fx) return;
    toks.forEach((t) => turn(t.el, 'var(--unlit)', t.pic ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
    list.forEach((e, i) => {
      const f = [{ at: 0, transform: `translate(${px(places[0][i][0])}, ${px(places[0][i][1])})` }], wait = d() * 160;
      use.forEach((q, j) => { const T = (k) => `translate(${px(places[k][i][0])}, ${px(places[k][i][1])})`; f.push({ at: q.up + wait, transform: T(j), easing: 'cubic-bezier(0.45, 0, 0.2, 1)' }, { at: Math.min(q.end + wait, fx.dur), transform: T(j + 1) }); });
      track(e, f, fx.start);
    });
    for (const e of [glow, pool]) {   // and the light of it, in the sky and on the water
      const f = [{ at: 0, opacity: was ? 0.5 : 0 }];
      use.forEach((q, j) => { const t = Math.max(q.t, q.up + 300), next = use[j + 1]; f.push({ at: t, opacity: 0.35 }, { at: Math.min(t + 420, fx.dur), opacity: 1 }); if (next) f.push({ at: Math.max(t + 430, next.up), opacity: 1 }, { at: Math.max(t + 440, next.up + 300), opacity: 0.35 }); });
      track(e, f, fx.start);
    }
  }

  /* ---------- Arena ---------- */
  function crowdOf(W, H, top, groups, seed, many) {   // rows of people from behind, larger towards you; `groups` shares of phones held up
    const s = scene(W, H, 'ar-crowd'), d = dice(seed), rows = 9, lamps = [], heads = [];
    for (let r = 0; r < rows; r++) {
      const k = r / (rows - 1), R = H * (0.011 + 0.03 * k ** 1.5), y = top + (H - top) * (0.06 + 0.84 * k ** 1.35), step = R * 2.7;
      let p = ''; for (let x = -R * d() * 2; x < W + R; x += step * (0.86 + d() * 0.3)) {
        const v = y + (d() - 0.5) * R * 0.9, q = R * (0.9 + d() * 0.2);
        p += `M${(x - q).toFixed(1)} ${v.toFixed(1)}a${q.toFixed(1)} ${(q * 1.16).toFixed(1)} 0 1 1 ${(q * 2).toFixed(1)} 0a${q.toFixed(1)} ${(q * 1.2).toFixed(1)} 0 0 1 ${(-q * 0.55).toFixed(1)} ${q.toFixed(1)}c${(q * 1.1).toFixed(1)} ${(q * 0.3).toFixed(1)} ${(q * 1.5).toFixed(1)} ${q.toFixed(1)} ${(q * 1.5).toFixed(1)} ${(q * 2.4).toFixed(1)}V${H + 9}h${(-q * 3.9).toFixed(1)}V${(v + q * 3.4).toFixed(1)}c0 ${(-q * 1.4).toFixed(1)} ${(q * 0.4).toFixed(1)} ${(-q * 2.1).toFixed(1)} ${(q * 1.5).toFixed(1)} ${(-q * 2.4).toFixed(1)}z`;
        if (d() < many * (0.62 - k * 0.2)) { const a = x + (d() < 0.5 ? -1 : 1) * q * 1.3, b = v - q * (2.2 + d()); lamps.push([a, b, Math.max(1.3, R * 0.15), r]); p += `M${(a - q * 0.2).toFixed(1)} ${(b + q * 0.3).toFixed(1)}h${(q * 0.42).toFixed(1)}l${(q * 0.2).toFixed(1)} ${(q * 3.4).toFixed(1)}h${(-q * 0.8).toFixed(1)}z`; }
      }
      heads.push(svgEl('path', { d: p, class: 'ar-h', style: `--r:${Math.round(k * 100)}%` }));
    }
    const ball = ([x, y, r], k) => `M${(x - r * k).toFixed(1)} ${y.toFixed(1)}a${(r * k).toFixed(1)} ${(r * k).toFixed(1)} 0 1 0 ${(r * k * 2).toFixed(1)} 0a${(r * k).toFixed(1)} ${(r * k).toFixed(1)} 0 1 0 ${(-r * k * 2).toFixed(1)} 0z`;
    const lit = Array.from({ length: groups }, () => []); lamps.sort(() => d() - 0.5).forEach((l, i) => lit[i % groups].push(l));
    const sets = lit.map((l) => { const e = svgEl('g', { class: 'ar-l' }); e.append(svgEl('path', { d: l.map((q) => ball(q, 4.4)).join(''), class: 'halo' }), svgEl('path', { d: l.map((q) => ball(q, 1)).join('') })); return e; });
    s.append(...heads, ...sets);
    return Object.assign(s, { sets });
  }
  function beamsOf(W, y) {   // from the lights over the stage
    const s = scene(W, y, 'ar-beams'), n = ++names, defs = svgEl('defs', {});
    defs.append(grad('linearGradient', 'ar-b' + n, { x1: 0, x2: 0, y1: 0, y2: y }, [[0, 'var(--beam)', 0.5], [1, 'var(--beam)', 0]])); s.append(defs);
    for (const [a, b] of [[0.2, 0.02], [0.34, 0.24], [0.66, 0.76], [0.8, 0.98]]) s.append(svgEl('path', { d: `M${(a * W - 3).toFixed(1)} 0h6L${(b * W + W * 0.07).toFixed(1)} ${y.toFixed(1)}h${(-W * 0.14).toFixed(1)}Z`, fill: `url(#ar-b${n})` }));
    return s;
  }
  function buildArena(view) {
    const { cur, toks, text, fx, box, tall, short, size } = surface(view, 'arena'), g = room(1, 1), { W, H } = g, grow = Math.min(1.12, 0.88 + currentScale * 0.12);
    const wide = (tall ? W * 0.94 : Math.min(W * 0.6, H * 1.2)) * (tall ? 1 : grow), deep = (tall ? H * 0.33 : short ? H * 0.5 : H * 0.43) * grow, sw = tall ? W * 0.3 : Math.min(W * 0.15, H * 0.26), sh = tall ? H * 0.13 : deep * 0.78, top = g.top + (tall ? sh + H * 0.018 : 0), stand = top + deep, y = stand + H * (short ? 0.02 : 0.05);
    const pad = Math.min(wide, deep) * 0.08, wall = at(deco('i', 'ar-s'), (W - wide) / 2, top, wide, deep), cams = [], pics = toks.filter((t) => t.pic);
    for (const side of tall ? [0] : [-1, 1]) {
      const c = deco('i', 'ar-v' + (side ? '' : ' mid')), x = side ? W / 2 + side * (wide / 2 + sw / 2 + W * 0.018) - sw / 2 : (W - sw) / 2;
      at(c, x, side ? top + (deep - sh) * 0.3 : g.top, sw, sh); if (side) c.style.transform = `perspective(${px(W)}) rotateY(${side * -24}deg)`;
      c.list = [{ e: icon('music-notes', 'ar-i'), at: 0 }, ...pics.map((t) => ({ e: icon(t.pic.id, 'ar-i'), at: t.at }))]; c.append(...c.list.map((q) => q.e)); cams.push(c);
    }
    const crowd = deco('div', 'ar-c', crowdOf(W, H - y, H * 0.05, clampN(toks.length, 1, 24), songSeed(), tall ? 0.55 : 0.42)), stageAt = at(deco('i', 'ar-f'), W / 2 - wide * 0.62, stand, wide * 1.24, y - stand + H * 0.05);
    at(crowd, 0, y, W, H - y); box.append(deco('i', 'ar-glow'), hide(beamsOf(W, stand)), stageAt, ...cams, wall, cur, crowd); box.style.setProperty('--y', px(top + deep * 0.6)); if (isWide(view)) box.classList.add('wide');
    write(cur, toks, false); markBacking('arena');
    if (!text) cur.dataset.song = songName();
    seat(cur, (W - wide) / 2 + pad, top + pad * 0.7, wide - pad * 2, deep - pad * 1.4, Math.min(H * (short ? 0.16 : 0.12), W * (tall ? 0.125 : 0.07)) * size);
    const sets = crowd.firstChild.sets, [from, to] = shot(view), swing = (ms) => 1.03 - 0.03 * Math.cos((ms / 26000) * 2 * Math.PI), S = ([k]) => ({ transform: `scale(${k.toFixed(4)})` });   // the camera goes in, and out again, over some 26 s of singing
    crowd.style.transform = S([swing(to)]).transform;
    cams.forEach((c) => turns(text ? c.list : c.list.slice(0, 1), fx));
    if (!text) { sets.forEach((e) => { e.style.color = 'var(--off)'; }); return; }
    toks.forEach((t) => { if (t.pic) t.el.classList.add('s15-star'); });
    if (!fx) return;
    toks.forEach((t) => turn(t.el, 'var(--unlit)', t.pic ? 'var(--k0)' : 'var(--cur)', t.at, fx.start));
    sets.forEach((e, i) => turn(e, 'var(--off)', 'var(--lamp)', toks[Math.floor((i * toks.length) / sets.length)].at, fx.start));
    glide(crowd, [swing(from), swing((from + to) / 2), swing(to)], S, fx, FRAME * 2);   // so little at a time that half as often looks the same
  }

  /* ---------- Trail run ---------- */
  const lump = (x, y, s) => { const k = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return k - Math.floor(k); }, ease = (t) => t * t * (3 - 2 * t);
  function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), a = lump(i, j, s), b = lump(i + 1, j, s), c = lump(i, j + 1, s), d = lump(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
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

  Object.assign(LAYOUTS, { nightdrive: buildNightDrive, flightmap: buildFlightMap, droneshow: buildDroneShow, arena: buildArena, trailrun: buildTrailRun });

  /* ---------- Tiles in the Style panel ---------- */
  const { art, pic, hold } = window.spKit.eleventh;
  const sheet = (w, h, ...list) => drawing(`0 0 ${w} ${h}`, ...list);
  art('nightdrive', (a) => a.prepend(hold('', sheet(207, 100, { d: 'M0 62H207V100H0z', class: 'ln' }, { d: 'M98 62h5L168 100H14z', class: 'rd' }, { d: 'M100.500 66l.6 5h1.300l-1.100-5zM102 75l1.600 8h3l-3-8zM105 88l3.500 12h6L109.500 88z', class: 'mk' })), hold('s', pic('star'))));
  art('flightmap', (a) => a.prepend(hold('', sheet(207, 50, { d: 'M26 40Q100-14 181 34', class: 'way' }, { d: 'M26 40Q76 4 122 11', class: 'on' })), hold('p', drawing('-32 -32 64 64', PLANE))));
  art('droneshow', (a) => a.prepend(hold('', sheet(100, 100, dots(shapeOf('star', 34).map(([x, y]) => [50 + x * 90, 50 + y * 90]))))));
  art('arena', (a) => { a.prepend(hold('b')); a.append(hold('h', sheet(207, 26, dots(Array.from({ length: 30 }, (_, i) => [i * 7.2 + (i % 3), 13 + ((i * 5) % 4) * 1.6]))), sheet(207, 26, dots([[26, 8], [61, 5], [97, 9], [133, 6], [176, 8]])))); });
  art('trailrun', (a) => a.append(hold('', sheet(207, 40, { d: 'M0 40V30L24 24 48 27 78 12 104 17 128 8 150 22 180 18 207 26V40z', class: 'off' }, { d: 'M0 40V30L24 24 48 27 78 12 104 17 118 12V40z', class: 'on' })), hold('k')));

  /* ---------- Lyric cards (drawn by share.js, see special5.js; the helpers are special10.js's) ---------- */
  const { put, rect, dot, strokeOf, panel, look } = window.spKit.tenth, TAU = Math.PI * 2, CENTRE = { align: 'center' };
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
    droneshow: look([0, 5.2, 0], (o) => {
      const { p, v, W } = o, cy = o.rows[0].top - 2.9 * p, z = 4 * p, halo = o.mix(v('--halo', '#38B6F0'), 30, 'transparent'), c = v('--dot', '#E8FAFF'), list = shapeOf(pics(o, 1)[0], 84).map(([a, b]) => [W / 2 + a * z, cy + b * z]);
      list.forEach(([a, b]) => dot(o, a, b, 0.1 * p, halo)); list.forEach(([a, b]) => dot(o, a, b, 0.045 * p, c)); o.say();
    }, { align: 'center', ground: ({ x, W, H, v, mix, bg, radial }) => { const g = v('--deep', '#0B1830'); if (g !== bg) radial(x, W, H, 0.5, 1, 0.9, 0.5, [[0, g], [1, mix(g, 0, 'transparent')]]); } }),
    arena: look([0.9, 0.9, 2.5], (o) => {
      const { x, p, v, W, bottom, st } = o, b = panel(o, 0.9, 0.9, v('--panel', '#2A1458'), 0.16), t = b.b + 0.5 * p, d = dice(st.plan.seed);
      clip(o, b.l, b.t, b.w, b.h, 0.16 * p, () => { const g = x.createLinearGradient(b.l, b.t, b.r, b.b); g.addColorStop(0, v('--panel-2', '#4A1D6E')); g.addColorStop(0.7, v('--panel', '#2A1458')); x.fillStyle = g; x.fillRect(b.l, b.t, b.w, b.h); x.fillStyle = 'rgba(0, 0, 0, 0.12)'; for (let l = b.l; l < b.r; l += 0.11 * p) x.fillRect(l, b.t, 0.02 * p, b.h); for (let y = b.t; y < b.b; y += 0.11 * p) x.fillRect(b.l, y, b.w, 0.02 * p); });
      for (let row = 0; row < 3; row++) { const r = (0.3 + row * 0.1) * p, n = Math.ceil(W / (r * 2.1)), c = o.mix(v('--head', '#0B0812'), 28 + row * 32, v('--head-2', '#2A1C45')); for (let i = 0; i <= n; i++) { const cx = (i + d() * 0.4) * r * 2.1, cy = t + row * 0.5 * p + d() * 0.16 * p; dot(o, cx, cy, r * 0.56, c); rect(o, cx - r, cy + r * 0.5, r * 2, b.b + 2.3 * p - cy - r * 0.5, r * 0.7, c); if (d() > 0.74) { dot(o, cx + r, cy - 0.24 * p, 0.17 * p, o.mix(v('--lamp', '#F2F6FF'), 16, 'transparent')); dot(o, cx + r, cy - 0.24 * p, 0.06 * p, v('--lamp', '#F2F6FF')); } } }
      const fade = x.createLinearGradient(0, t, 0, b.b + 2.3 * p); fade.addColorStop(0, o.mix(o.bg, 0.4, 'transparent')); fade.addColorStop(1, o.bg); x.fillStyle = fade; x.fillRect(0, t, W, b.b + 2.34 * p - t); o.say();
    }, CENTRE),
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

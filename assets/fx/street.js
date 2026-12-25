/* The street (23 Dec 2026): a row of London street trees, planes with a cherry or two, that changes through the year. It
   is the picture the seasons share: the same trees all year (their branches come from fixed seeds, so a visitor in June
   sees the tree they saw in December), drawn in the homepage's specks (round-ended dashes).
     winter  a bank of snow, snow along the branches and in the air, strings of warm bulbs, the planes' seed balls
     spring  the cherry in blossom, petals coming down, daffodils and crocuses (bluebells later), the planes in new leaf
     summer  full leaf, long grass with poppies, daisies and cornflowers, ring-necked parakeets
     autumn  leaves turn, thin out, fall and pile up on the ground
   Spring and autumn move with the date: season.js says how far through the season today is (data-season-at).

   Where it stands: either side of the name on the homepage, its ground the top edge of the photo reel; on the right of
   page openers that have no photograph and no record; along the foot of every closing band. On phones it is a low row in
   the same places. The ground runs the whole width, and openers with a photograph or a record have the ground alone.
   shared.css (SEASONS) keeps the room for it.

   Rules (DESIGN.md, Motion): decoration only, so aria-hidden, behind the text and never touching it; each picture grows
   once, in about a second, when it first comes on screen, then one short fall of snow, petals or leaves comes down
   beside the words (under five seconds in all) and it is still. Brushing a tree with the mouse, or tapping it, shakes a
   few more loose, which stay where they land; nothing loops. With reduced motion, or after Pause motion on the homepage,
   it is simply there. */
(function () {
  'use strict';
  var doc = document.documentElement, season = doc.getAttribute('data-season'), at = parseFloat(doc.getAttribute('data-season-at'));
  if (!season || !window.matchMedia || !document.createElement('canvas').getContext) return;
  if (!(at >= 0 && at <= 1)) at = 0.5;
  var reduceQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  function still() {
    if (reduceQ.matches) return true;
    try { return window.sessionStorage.getItem('bh-still') === '1'; } catch (e) { return false; }
  }

  /* ---------- What the season does to a tree ---------- */

  function ramp(a, b) { var t = Math.max(0, Math.min(1, (at - a) / (b - a))); return t * t * (3 - 2 * t); }
  /* how full the crowns are (0 to 1), what they are made of, and what lies on the ground */
  var LOOK = {
    winter: { plane: 0, cherry: 0, fallen: 0 },
    spring: { plane: 0.1 + 0.7 * ramp(0.25, 1), cherry: 0.35 + 0.65 * ramp(0, 0.3), fallen: 0.25 + 0.75 * ramp(0.2, 0.8), leafy: ramp(0.55, 0.95) },
    summer: { plane: 1, cherry: 0.95, fallen: 0 },
    autumn: { plane: 0.95 - 0.75 * ramp(0.35, 1), cherry: 0.9 - 0.8 * ramp(0.25, 0.85), fallen: 0.22 + 0.78 * ramp(0, 0.7), green: 1 - ramp(0, 0.45) }
  }[season];
  if (!LOOK) return;

  /* Colours on the three grounds the street stands on: paper, a dark plate, and the plum plate (Research) */
  var INKS = {
    paper: {
      bark: ['#6F665B', '#8E8577', '#ABA394', '#544C44'], cherryBark: ['#5B3B36', '#775049', '#432A27'],
      ball: '#7D654A', bulb: '#DE9320', glow: 0, wire: 'rgba(13,11,10,.3)', snow: ['#D3E2EF', '#BCD2E6', '#A6C2DC', '#8FB1D0'], flake: ['#8FB1D0', '#7BA1C5', '#A6C2DC'],
      leaf: ['#2F6B3C', '#47843F', '#6FA043', '#1F5233'], cherryLeaf: ['#3F6B34', '#5B7F36', '#2E5A33'], bud: ['#8FB339', '#A9C65A', '#6E9A34'],
      blossom: ['#EFA6BC', '#E488A4', '#F4BECD', '#D66F8F'], turn: ['#D29A22', '#B5701B', '#8A4A1A', '#E0B845'], cherryTurn: ['#C2452A', '#D9702F', '#9E2F27'],
      late: ['#7E8F3A', '#5F7A35'], grass: ['#CDB25C', '#B89A45', '#8FA24A', '#6E9440'], turf: ['#5C8A3A', '#7BA34A', '#48752F'], stem: '#5C8A3A', daffodil: ['#F2C21E', '#E9AF14'], trumpet: '#DE7F12', crocus: ['#7B5BB0', '#9A7CCB', '#6A4A9E'], bluebell: ['#5566C4', '#6F7FD6'], poppy: ['#D93A2B', '#C42A22'], daisy: '#8D96A6', eye: '#E3A81A', corn: ['#3F62C8', '#5577DA'], pip: '#2B1512', bird: '#3FA52B', beak: '#D8343A'
    },
    dark: {
      bark: ['#B4B1A6', '#D6D1C4', '#8E9691', '#EAE4D6'], cherryBark: ['#A89792', '#C9B8B2', '#8B7B78'],
      ball: '#D8CBB4', bulb: '#FFD182', glow: 0.2, wire: 'rgba(240,235,227,.34)', snow: ['#FFFFFF', '#EAF2FA', '#D2E2F1', '#B6CEE4'], flake: ['#FFFFFF', '#E3EEF8', '#C9DCEE'],
      leaf: ['#8CC77A', '#B5DB8A', '#5FA86A', '#D3E7A0'], cherryLeaf: ['#7DB36C', '#9CC878', '#5C9A5E'], bud: ['#C4DE7E', '#A5CC5C', '#DCEBA6'],
      blossom: ['#F7C3D1', '#F2A4BA', '#FBE0E7', '#E78BA6'], turn: ['#F0BE55', '#E39A3C', '#F7D98A', '#C97A33'], cherryTurn: ['#F08A5B', '#E5654A', '#F5B07A'],
      late: ['#B9C26A', '#98A850'], grass: ['#E6D08A', '#CDB25C', '#A9C86E', '#8DBB62'], turf: ['#8DBB62', '#A9D07A', '#6FA24E'], stem: '#8DBB62', daffodil: ['#FFDE55', '#FFE98A'], trumpet: '#FF9F2E', crocus: ['#C3A6F2', '#DCC8FA', '#A988E2'], bluebell: ['#93A4F5', '#B2BEFA'], poppy: ['#FF6B57', '#F4523F'], daisy: '#FFFFFF', eye: '#FFCF4A', corn: ['#8FB0FF', '#AFC6FF'], pip: '#3A1512', bird: '#A6EC5F', beak: '#FF7B70'
    },
    plum: {
      bark: ['#2A1316', '#3D1D21', '#54282E', '#1B0C0E'], cherryBark: ['#2A1316', '#46222A', '#1B0C0E'],
      ball: '#3D1D21', bulb: '#FFE2A8', glow: 0.24, wire: 'rgba(13,11,10,.42)', snow: ['#FFFFFF', '#FDF1F3', '#F8DEE2', '#F0C6CC'], flake: ['#FFFFFF', '#FDF1F3', '#F8DEE2'],
      leaf: ['#1F3B28', '#2B5233', '#16301F', '#3C6B3D'], cherryLeaf: ['#24432C', '#2F5535', '#1A3523'], bud: ['#D9E88F', '#C2D86A', '#2B5233'],
      blossom: ['#FBE0E7', '#FFF2F4', '#F7C3D1', '#FCE9ED'], turn: ['#FFD98A', '#5A1F14', '#F7C25E', '#7A2C16'], cherryTurn: ['#5A1F14', '#FFC08A', '#7A2316'],
      late: ['#2F4A2B', '#446032'], grass: ['#FBE3AE', '#F2CF86', '#2F5535', '#1F3B28'], turf: ['#1F3B28', '#2F5535', '#16301F'], stem: '#1F3B28', daffodil: ['#FFE27A', '#FFEFA8'], trumpet: '#C9510F', crocus: ['#4B2A72', '#5F3B8C', '#F3E6FF'], bluebell: ['#2F3C8F', '#43519F'], poppy: ['#8E1414', '#A81C17'], daisy: '#FFFFFF', eye: '#FFD04A', corn: ['#2C3F96', '#3E53AE'], pip: '#1B0C0E', bird: '#C6F58A', beak: '#5A0F14'
    }
  };

  function shuffler(n) {   /* a small seeded random, so each tree is the same tree on every visit */
    return function () { n = n + 0x6D2B79F5 | 0; var t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function pick(list, r) { return list[Math.floor(r() * list.length)]; }

  /* ---------- A tree's branches, one unit tall, its foot at 0, 0 and up positive ---------- */

  var SHAPES = {
    /* a London plane: tall clear trunk, limbs that sweep up and out, a broad round crown */
    plane: { trunk: 0.25, w: 0.05, first: 3, open: 0.5, fork: 0.36, limb: 0.27, shrink: 0.75, up: 0.34, depth: 5, shoots: 3 },
    /* a street cherry: short trunk, low spreading vase */
    cherry: { trunk: 0.2, w: 0.052, first: 4, open: 0.9, fork: 0.48, limb: 0.27, shrink: 0.76, up: 0.12, depth: 4, shoots: 1 }
  };
  /* the trees on the street, by seed: the best-shaped of the first few dozen */
  var PLANES = [3, 10, 2, 13, 11, 9, 30], CHERRIES = [7, 10, 1];
  var grown = {};
  function tree(kind, seed) {
    var key = kind + seed;
    if (grown[key]) return grown[key];
    var s = SHAPES[kind], r = shuffler(seed * 7919 + 13), limbs = [], tips = [];
    (function branch(x, y, ang, len, w, depth, from) {
      var pts = [[x, y]], n = depth ? 5 : 4, a = ang, bend = (r() - 0.5) * 0.22;
      for (var i = 0; i < n; i++) {
        a += bend / n - a * s.up / n + (r() - 0.5) * 0.12;   /* wanders, and turns up towards the light */
        x += Math.sin(a) * len / n; y += Math.cos(a) * len / n;
        pts.push([x, y]);
        if (depth >= s.depth - 2 && i > 1) tips.push([x, y, depth]);
      }
      limbs.push({ pts: pts, w: w, depth: depth, from: from, len: len });
      if (depth >= s.depth) return;
      if (depth && depth <= s.shoots) {   /* side shoots halfway along, which fill the crown out below its top */
        var m = pts[Math.ceil(n / 2)], turn = r() < 0.5 ? -1 : 1;
        branch(m[0], m[1], a + turn * (0.75 + r() * 0.3), len * 0.72, w * 0.5, depth + 1, from + len * 0.5);
      }
      var kids = depth ? (r() < 0.34 ? 3 : 2) : s.first, open = depth ? s.fork + r() * 0.22 : s.open;
      for (var k = 0; k < kids; k++) {
        var side = kids === 1 ? 0 : k / (kids - 1) * 2 - 1;
        branch(x, y, a + side * open + (r() - 0.5) * 0.24, (depth ? len * s.shrink : s.limb) * (side ? 0.86 + r() * 0.28 : 1.12), w * (depth ? 0.62 : 0.6), depth + 1, from + len);
      }
    })(0, 0, (r() - 0.5) * 0.08, s.trunk, s.w, 0, 0);
    /* to one unit tall, leaving room above the top twigs for leaves */
    var top = 0, left = 0, right = 0;
    tips.forEach(function (t) { top = Math.max(top, t[1]); left = Math.min(left, t[0]); right = Math.max(right, t[0]); });
    var k = 0.95 / top;
    limbs.forEach(function (l) { l.pts.forEach(function (p) { p[0] *= k; p[1] *= k; }); l.w *= k; l.from *= k; l.len *= k; });
    tips.forEach(function (t) { t[0] *= k; t[1] *= k; });
    /* l and r: how far the crown reaches either side of the trunk, leaves included */
    return (grown[key] = { limbs: limbs, tips: tips, l: left * k - 0.1, r: right * k + 0.1, foot: (s.trunk + 0.06) * k });
  }

  /* ---------- Small shapes, each a few of the same dashes fanned round a point ---------- */

  function shape(out, kind, when, x, y, turn, s, c, c2, o) {
    function arm(a, from, to, w, col) { out.push([when, x + Math.cos(a) * from, y - Math.sin(a) * from, x + Math.cos(a) * to, y - Math.sin(a) * to, w, col || c, o || 1]); }
    var i;
    if (kind === 'flake') for (i = 0; i < 3; i++) arm(turn + i * 1.0472, -s, s, Math.max(1.2, s * 0.26));
    else if (kind === 'leaf') {   /* a plane leaf: five lobes and a stalk */
      for (i = -2; i < 3; i++) arm(turn + i * 0.86, s * 0.1, s * [1, 0.92, 0.66][Math.abs(i)], s * 0.44);
      arm(turn + 3.1416, 0, s * 0.95, Math.max(1, s * 0.16));
    } else if (kind === 'blade') arm(turn, -s * 0.62, s * 0.62, s * 0.62);   /* a cherry leaf, or a petal */
    else {   /* flowers: petals round an eye */
      var n = { blossom: 5, daffodil: 6, daisy: 9, poppy: 4, corn: 7 }[kind], fat = { blossom: 0.7, daffodil: 0.52, daisy: 0.34, poppy: 1, corn: 0.3 }[kind];
      for (i = 0; i < n; i++) arm(turn + i * 6.2832 / n, s * 0.42, s * 0.86, s * fat);
      out.push([when, x, y, s * { blossom: 0.22, daffodil: 0.44, daisy: 0.4, poppy: 0.34, corn: 0.24 }[kind], null, 0, c2, 1]);
    }
  }

  /* ---------- Laying a tree out as strokes ----------
     A stroke is [when, x1, y1, x2, y2, width, colour, opacity], or [when, x, y, radius, null, glow, colour, opacity] for a
     dot; `when` runs 0 to 1 over the time the picture takes to grow. */

  function plant(out, spec, ink) {
    var t = tree(spec.kind, spec.seed), H = spec.h, X = spec.x, Y = spec.y, r = shuffler(spec.seed * 104729 + Math.round(H));
    var small = H < 200, lw = small ? 1.5 : 2, deep = H > 260 ? 9 : H > 150 ? 4 : 3;
    var cherry = spec.kind === 'cherry', bark = cherry ? ink.cherryBark : ink.bark;
    t.limbs.forEach(function (l) {
      if (l.depth > deep) return;
      var w = l.w * H, rows = Math.max(1, Math.round(w / (small ? 2.1 : 2.7)));
      for (var row = 0; row < rows; row++) {
        var off = rows > 1 ? (row / (rows - 1) - 0.5) * (w - lw) : 0, i = 0, p = l.pts, gap = r() * 4, on = true, need = 3 + r() * 6;
        var x = p[0][0] * H, y = p[0][1] * H, run = 0;
        while (i < p.length - 1) {   /* walk the limb, laying a dash, leaving a gap */
          var bx = p[i + 1][0] * H, by = p[i + 1][1] * H, dx = bx - x, dy = by - y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < 0.5) { x = bx; y = by; i++; continue; }
          var go = Math.min(d, on ? need : gap), nx = x + dx / d * go, ny = y + dy / d * go, taper = off * (1 - 0.35 * (run / (l.len * H || 1)));
          if (on) out.push([0.5 * Math.min(1, (l.from + run / H) / 0.95), X + x + dy / d * taper, Y - y + dx / d * taper, X + nx + dy / d * taper, Y - ny + dx / d * taper, lw, pick(bark, r), 0.7 + r() * 0.3]);
          if (on) { need -= go; if (need < 0.6) { on = false; gap = lw + 1 + r() * 1.5; } } else { gap -= go; if (gap < 0.6) { on = true; need = (small ? 3 : 4) + r() * (small ? 4 : 6); } }
          run += go; x = nx; y = ny;
        }
      }
    });

    /* the crown: dashes scattered round the outer twigs, as many as its size and the season call for */
    var fill = cherry ? LOOK.cherry : LOOK.plane, tips = t.tips.filter(function (q) { return q[2] <= deep + 1; });
    if (!tips.length) tips = t.tips;
    var step = small ? 5.4 : 8.2, n = Math.round(fill * (t.r - t.l) * H * H * 0.62 / (step * step) * 1.15);
    function leafColour() {
      if (season === 'spring') return cherry ? (r() < LOOK.leafy ? pick(ink.cherryLeaf, r) : pick(ink.blossom, r)) : pick(ink.bud, r);
      if (season === 'summer') return cherry ? pick(ink.cherryLeaf, r) : pick(ink.leaf, r);
      return r() < LOOK.green ? pick(ink.late, r) : pick(cherry ? ink.cherryTurn : ink.turn, r);
    }
    function near(q, spread) {   /* a spot round a twig, thick in the middle */
      var a = r() * 6.283, d = (r() + r()) / 2 * spread * H;
      return [X + q[0] * H + Math.cos(a) * d, Y - q[1] * H - Math.sin(a) * d * 0.85];
    }
    for (var i = 0; i < n; i++) {
      var s = near(pick(tips, r), 0.13), a = r() * 3.1416, len = (small ? 2.4 + r() * 3 : 3.5 + r() * 6) / 2;
      if (s[1] > Y - t.foot * H * 0.92) continue;   /* a crown never hangs down over the trunk */
      if (!small && r() < 0.13) {   /* here and there a whole leaf or flower */
        if (season === 'autumn') { shape(out, cherry ? 'blade' : 'leaf', 0.5 + 0.4 * r(), s[0], s[1], r() * 6.28, 4.6 + r() * 2.4, leafColour()); continue; }
        if (season === 'spring' && cherry && r() > LOOK.leafy) { shape(out, 'blossom', 0.5 + 0.4 * r(), s[0], s[1], r() * 6.28, 4.4 + r() * 1.8, pick(ink.blossom, r), ink.eye); continue; }
      }
      out.push([0.4 + 0.5 * r(), s[0] - Math.cos(a) * len, s[1] - Math.sin(a) * len, s[0] + Math.cos(a) * len, s[1] + Math.sin(a) * len, lw, leafColour(), 0.72 + r() * 0.28]);
    }

    if (season === 'winter') {
      t.limbs.forEach(function (l) {   /* snow lies along the top of every limb that is not too steep */
        if (l.depth > (small ? 3 : 5) || !l.depth) return;
        for (var j = 0; j < l.pts.length - 1; j++) {
          var a = l.pts[j], b = l.pts[j + 1], dx = b[0] - a[0], dy = b[1] - a[1];
          if (Math.abs(dx) < Math.abs(dy) * 0.3 || r() < 0.12) continue;
          var up = l.w * H / 2 + (small ? 0.6 : 1), thick = Math.max(small ? 1.7 : 2.2, Math.min(5, l.w * H * 0.6));
          out.push([0.62 + 0.3 * r(), X + a[0] * H, Y - a[1] * H - up, X + b[0] * H, Y - b[1] * H - up, thick, ink.snow[r() < 0.7 ? 0 : 1], 1]);
        }
      });
      if (!cherry) for (i = 0; i < tips.length; i++) {   /* the plane's seed balls hang on all winter */
        if (r() > (small ? 0.12 : 0.1)) continue;
        var bx = X + tips[i][0] * H, by = Y - tips[i][1] * H, drop = small ? 3 + r() * 3 : 4 + r() * 6;
        out.push([0.55 + 0.2 * r(), bx, by, bx, by + drop, 1, ink.ball, 0.6]);
        out.push([0.6 + 0.2 * r(), bx, by + drop + 1.5, small ? 1.4 : 2.2, null, 0, ink.ball, 0.95]);
      }
      var bulbs = Math.round(H * (small ? 0.16 : 0.12));   /* a few bulbs wound into the branches */
      for (i = 0; i < bulbs; i++) {
        var l = pick(t.limbs, r); if (!l.depth || l.depth > 3) continue;
        var q = pick(l.pts, r);
        out.push([0.8 + 0.2 * r(), X + q[0] * H, Y - q[1] * H, small ? 1.4 : 2, null, ink.glow, ink.bulb, 1]);
      }
    }
    if (season === 'summer' && !small) for (i = 0; i < 5; i++) perch(out, near(pick(tips, r), 0.06), r, ink);
    /* what brushing the tree reads: the crown's box and where its ground is */
    return { l: X + t.l * H, r: X + t.r * H, t: Y - H, b: Y - t.foot * H, y: Y, tips: tips, H: H, X: X, small: small, cherry: cherry, down: 0 };
  }

  function perch(out, s, r, ink) {   /* a parakeet: body, long tail, red beak */
    var f = r() < 0.5 ? -1 : 1, x = s[0], y = s[1];
    out.push([0.9, x, y, x - f * 4, y + 9, 5, ink.bird, 1], [0.92, x - f * 4.6, y + 12, x - f * 9.6, y + 23, 2.2, ink.bird, 1], [0.95, x + f * 2.6, y - 2.4, x + f * 4, y - 1.4, 2.8, ink.beak, 1]);
  }

  /* Strings of bulbs from tree to tree, each hanging in its own weight; they light one after the other */
  function string(out, trees, ink) {
    for (var i = 0; i < trees.length - 1; i++) {
      var a = trees[i], b = trees[i + 1], k = 0.58, ax = a.X, ay = a.y - a.H * k, bx = b.X, by = b.y - b.H * k;
      var span = bx - ax, sag = Math.min(span * 0.16, 34), n = Math.max(6, Math.round(span / (a.small ? 11 : 20))), px = ax, py = ay;
      for (var j = 1; j <= n; j++) {
        var t = j / n, x = ax + span * t, y = ay + (by - ay) * t + 4 * sag * t * (1 - t), when = 0.7 + 0.28 * (i + t) / trees.length;
        out.push([0.68, px, py, x, y, 1, ink.wire, 1]);
        if (j < n) out.push([when, x, y + 3, a.small ? 1.5 : 2.3, null, ink.glow, ink.bulb, 1]);
        px = x; py = y;
      }
    }
  }

  /* What lies or grows on the ground from g0 to g1. plan.cap(x) is the most room there is at x, in px: the ground runs
     under the words too, and stays below them. */
  function ground(out, plan, trees, seed, small, ink) {
    var r = shuffler(seed * 31 + 5), g0 = plan.g0 || 0, g1 = plan.g1 || plan.w, w = g1 - g0, y = plan.h, lw = small ? 1.6 : 2.2;
    var a = r() * 6, b = r() * 6, i, j, x, n, k = small ? 0.62 : 1;
    function rise(x) {   /* uneven, and rounded off where the ground ends in mid-air */
      var end = plan.g0 ? Math.min(1, Math.sqrt(Math.max(0, Math.min(x - g0, g1 - x)) / 46)) : 1;
      return plan.cap(x) * end * (0.66 + 0.22 * Math.sin(x / 88 + a) + 0.12 * Math.sin(x / 34 + b));
    }
    function heap(x) {   /* 1 at a trunk, falling away from it */
      var h = 0; trees.forEach(function (t) { var d = (x - t.X) / (t.H * 0.36); h = Math.max(h, Math.exp(-d * d)); }); return h;
    }
    function under(x) { var best = null, d = 1e9; trees.forEach(function (t) { var q = Math.abs(t.X - x) / t.H; if (q < d) { d = q; best = t; } }); return best || { cherry: r() < 0.3 }; }
    function sweep(x) { return 0.5 + 0.42 * (x - g0) / w + 0.08 * r(); }
    function dash(when, x, y, a, len, c, wd) { out.push([when, x, y, x + Math.cos(a) * len, y - Math.sin(a) * len, wd || lw, c, 1]); }
    plan.rise = rise;

    if (season === 'winter') {   /* a bank of snow, palest along its crest */
      var th = small ? 2.6 : 3.4, step = th * 0.86;
      for (x = g0; x < g1; x += th * 1.25) {
        var h = rise(x) * (0.8 + 0.2 * heap(x)), slope = Math.atan2(rise(x + 6) - rise(x - 6), 12);
        for (j = plan.g0 ? 0 : -1; j * step < h - th / 2; j++) {
          var up = j * step + r() * 1.2, deep = (h - up) / Math.max(8, h), len = th * (1.6 + r() * 1.8);
          if (x + len > g1) len = g1 - x;
          dash(sweep(x), x, y - th / 2 - up, slope * (1 - deep) + (r() - 0.5) * 0.16, len, ink.snow[deep < 0.3 ? (r() < 0.8 ? 0 : 1) : deep < 0.62 ? 1 : r() < 0.55 ? 2 : r() < 0.4 ? 3 : 1], th);
        }
      }
    }
    if (season === 'spring') {
      for (i = 0, n = w / (small ? 5 : 5.4); i < n; i++) { x = g0 + r() * w; dash(sweep(x), x, y, 1.57 + (r() - 0.5) * 0.8, Math.min(rise(x) * 0.5, (4 + r() * 8) * k), pick(ink.turf, r)); }
      var late = ramp(0.45, 0.85), early = 1 - ramp(0.1, 0.5);
      for (i = 0, n = w / (small ? 27 : 32); i < n; i++) {   /* daffodils in clumps, crocuses before them, bluebells after */
        var cx = g0 + 8 + r() * (w - 16), what = r();
        for (j = 0; j < 3; j++) {
          x = cx + ((j - 1) * 9 + (r() - 0.5) * 5) * k;
          if (x < g0 + 5 || x > g1 - 5) continue;
          var tall = Math.min(rise(x) - 5 * k, (15 + r() * 15) * k), lean = 1.57 + (r() - 0.5) * 0.3;
          if (tall < 4) continue;
          var hx = x + Math.cos(lean) * tall, hy = y - tall;
          if (what < 0.62 - 0.45 * late) { dash(sweep(x), x, y, lean, tall, ink.stem); shape(out, 'daffodil', sweep(x) + 0.02, hx, hy, r() * 6.28, (small ? 3.5 : 5.6) + r(), pick(ink.daffodil, r), ink.trumpet); }
          else if (what < 0.62 + 0.38 * early) { hy = y - Math.min(tall, 9 * k); dash(sweep(x), x, y, 1.57, 6 * k, ink.stem); for (var q = -1; q < 2; q++) dash(sweep(x) + 0.02, x, hy + 3 * k, 1.57 + q * 0.42, 7 * k, pick(ink.crocus, r), 3.6 * k); }
          else if (late) { dash(sweep(x), x, y, lean, tall, ink.stem); for (q = 0; q < 4; q++) dash(sweep(x) + 0.02, hx + (q % 2 ? 2.6 : -1) * k, hy + q * 3.4 * k, -1.2, 3 * k, pick(ink.bluebell, r), 3 * k); }
        }
      }
      litter(0.9, function (t) { return t.cherry ? 1 : 0.12; });
    }
    if (season === 'summer') {   /* long grass, and the flowers councils now leave the verges to grow */
      for (i = 0, n = w / (small ? 2.9 : 3.1); i < n; i++) { x = g0 + r() * w; dash(sweep(x), x, y, 1.57 + (r() - 0.5) * 0.7, rise(x) * (0.3 + 0.7 * r() * r() + 0.1), pick(ink.grass, r)); }
      for (i = 0, n = w / (small ? 17 : 21); i < n; i++) {
        x = g0 + 6 + r() * (w - 12); var hh = rise(x) * (0.55 + 0.4 * r()) - 4 * k, z = r(), ln = 1.57 + (r() - 0.5) * 0.3;
        if (hh < 4) continue;
        dash(sweep(x), x, y, ln, hh, ink.stem);
        shape(out, z < 0.42 ? 'poppy' : z < 0.76 ? 'daisy' : 'corn', sweep(x) + 0.02, x + Math.cos(ln) * hh, y - hh, r() * 6.28, ((z < 0.42 ? 4.6 : 5.2) + r() * 1.6) * (small ? 0.66 : 1), z < 0.42 ? pick(ink.poppy, r) : z < 0.76 ? ink.daisy : pick(ink.corn, r), z < 0.42 ? ink.pip : z < 0.76 ? ink.eye : pick(ink.corn, r));
      }
    }
    if (season === 'autumn') litter(1, function () { return 1; });

    /* what has come down: a carpet, heaped at each trunk, with whole leaves on top */
    function litter(much, share) {
      for (i = 0, n = LOOK.fallen * much * w / (small ? 1.5 : 1.25); i < n; i++) {
        x = g0 + 5 + r() * (w - 10);
        var t = under(x), pile = heap(x);
        if (r() > (0.62 + 0.38 * pile) * share(t)) continue;
        var up = Math.pow(r(), 0.8) * Math.max(2, rise(x) * (0.5 + 0.5 * pile) * (0.35 + 0.65 * LOOK.fallen) - 7 * k), c = colour(t, ink, r), size = (small ? 3.2 : 5.4) + r() * (small ? 1.6 : 3.6);
        if (season === 'autumn' && r() < 0.6) shape(out, t.cherry ? 'blade' : 'leaf', sweep(x), x, y - size * 0.7 - up, r() * 6.28, size, c);
        else dash(sweep(x), x, y - 1.5 - up * 0.8, (r() - 0.5) * 0.9, (small ? 3 : 4) + r() * 5 * k, c, season === 'spring' ? 3 * k : lw);
      }
    }
  }

  /* Snow, petals or leaves caught in the air, beside the words and never over them */
  function air(out, plan, trees, small, ink) {
    var each = { winter: small ? 520 : 1050, spring: small ? 900 : 1500, autumn: small ? 1000 : 1900 }[season], r = shuffler(77);
    if (!each) return;
    (plan.zones || []).forEach(function (z) {
      for (var i = 0, n = (z[1] - z[0]) * plan.h / each * (season === 'winter' ? 1 : LOOK.fallen); i < n; i++) {
        var x = z[0] + 5 + r() * (z[1] - z[0] - 10), y = 6 + r() * (plan.h - 16), when = 0.45 + 0.5 * r(), best = null;
        if (season === 'winter') {
          if (r() < 0.24) shape(out, 'flake', when, x, y, r() * 3, (small ? 2.6 : 4) + r() * (small ? 1.2 : 2.4), pick(ink.flake, r));
          else out.push([when, x, y, (small ? 0.9 : 1.2) + r() * (small ? 0.7 : 1.3), null, 0, pick(ink.flake, r), 0.95]);
          continue;
        }
        trees.forEach(function (t) { if (x > t.l - 20 && x < t.r + 20 && y > t.t + (t.b - t.t) * 0.3) best = t; });   /* only what could have come off a tree */
        if (!best || (season === 'spring' && !best.cherry)) continue;
        if (season === 'autumn') shape(out, best.cherry ? 'blade' : 'leaf', when, x, y, r() * 6.28, (small ? 3 : 5) + r() * 2, colour(best, ink, r));
        else shape(out, 'blade', when, x, y, r() * 6.28, (small ? 2.6 : 4) + r() * 1.4, colour(best, ink, r));
      }
    });
  }
  /* the colour of something that comes off this tree */
  function colour(t, ink, r) {
    if (season === 'winter') return pick(ink.flake, r);
    if (season === 'spring') return pick(t.cherry ? ink.blossom : ink.bud, r);
    if (season === 'summer') return pick(t.cherry ? ink.cherryLeaf : ink.leaf, r);
    return pick(t.cherry ? ink.cherryTurn : ink.turn, r);
  }

  /* ---------- Where the street stands ---------- */

  function textEdge(els) {   /* the widest line of text among els: left and right, in window px */
    var l = 1e9, r = -1e9, range = document.createRange();
    els.forEach(function (el) {
      if (!el) return;
      range.selectNodeContents(el);
      [].forEach.call(range.getClientRects(), function (q) { if (q.width > 1) { l = Math.min(l, q.left); r = Math.max(r, q.right); } });
    });
    return [l, r];
  }
  function row(W, H, y, from) {   /* planted at even steps, as street trees are, and running off both ends */
    var n = Math.max(3, Math.round(W / (H * (W < 600 ? 0.84 : 0.98)))), gap = W / n, r = shuffler(from), list = [];
    for (var i = 0; i <= n; i++) {
      var cherry = (i + from) % 4 === 1, k = i + from;
      list.push({ kind: cherry ? 'cherry' : 'plane', seed: cherry ? CHERRIES[k % 3] : PLANES[k % 7], x: i * gap + (r() - 0.5) * gap * 0.12, y: y, h: H * (0.8 + r() * 0.2) * (cherry ? 0.72 : 1) });
    }
    return list;
  }
  function group(W, H) {   /* a clump at the right edge: the tallest runs off it, and the last to fit stays clear of the words */
    var list = [], edge = 0;
    for (var i = 0; i < 9; i++) {
      var cherry = i % 3 === 1, kind = cherry ? 'cherry' : 'plane', seed = cherry ? CHERRIES[(i / 3 | 0) % 3] : PLANES[i % 7];
      var t = tree(kind, seed), h = H * (cherry ? 0.62 : [0.97, 0, 0.8, 0.9, 0, 0.74][i % 6]), wide = t.r - t.l;
      if (!i) edge = W + wide * h * 0.2;
      if (edge < wide * h) { if (i && edge < wide * h * 0.62) break; h = edge / wide; }
      list.push({ kind: kind, seed: seed, x: edge - t.r * h, y: H, h: h });
      edge -= wide * h * (i ? 0.86 : 0.64);   /* the first cherry stands in front of the tall plane's trunk */
    }
    return list.reverse();
  }

  function flat(h) { return function () { return h; }; }
  function slope(room, side, mid, w, right) {   /* deep beside the words, shallow under them */
    return function (x) { var in_ = Math.max(right ? 0 : room - x, x - (w - room)), t = Math.max(0, Math.min(1, in_ / 90)); return mid + (side - mid) * t; };
  }

  var hero = document.querySelector('.hero'), reel = document.querySelector('.reel');
  var PLACES = [];
  if (hero && reel) PLACES.push({ el: hero, tone: 'paper', plan: function () {
    var b = hero.getBoundingClientRect(), q = reel.getBoundingClientRect(), nav = 64, wide = window.innerWidth > 900;
    /* the reel slides up as the page opens: its place in the layout is what counts, not where it is mid-slide */
    var foot = reel.offsetTop, left = q.left - b.left, W = q.width;
    if (!wide) return { x: left, y: foot - 112, w: W, h: 112, g0: 6, g1: W - 6, trees: row(W, 102, 112, 3), zones: [[0, W]], cap: flat(17) };
    var over = Math.min(70, Math.max(0, q.left - 10)), e = textEdge([hero.querySelector('.nameplate'), hero.querySelector('.hero-lede')]);
    var room = e[0] - q.left + over - 20, h = foot - nav, w = W + over * 2, a = tree('plane', PLANES[0]), c = tree('cherry', CHERRIES[0]);
    var cta = hero.querySelector('.hero-cta'), gap = cta ? foot - cta.offsetTop - cta.offsetHeight : 0, mid = Math.max(6, Math.min(24, gap - 18));
    if (room < 120) return null;
    var big = Math.min(h * 0.95, room / (a.r - a.l)), low = Math.min(h * 0.74, room / (c.r - c.l));
    return { x: left - over, y: nav, w: w, h: h, g0: over + 4, g1: w - over - 4, split: true, zones: [[0, room], [w - room, w]], cap: slope(room, 46, mid, w), trees: [
      { kind: 'plane', seed: PLANES[0], x: room / 2 - (a.l + a.r) / 2 * big, y: h, h: big }, { kind: 'cherry', seed: CHERRIES[0], x: w - room / 2 - (c.l + c.r) / 2 * low, y: h, h: low }] };
  } });
  [].forEach.call(document.querySelectorAll('.page-head'), function (el) {
    var photo = el.querySelector('.opener-photo'), record = el.classList.contains('lis-head');
    PLACES.push({ el: el, tone: el.classList.contains('plate-plum') ? 'plum' : 'dark', plan: function () {
      var W = el.clientWidth, H = el.clientHeight, top = el.getBoundingClientRect().top, small = window.innerWidth <= 1000;
      if (photo) {   /* the ground alone: up to the photograph beside it, or along the top edge of the one below */
        var q = photo.getBoundingClientRect(), beside = q.left > W * 0.3, y = beside ? H : q.top - top;
        return { x: 0, y: y - 60, w: beside ? q.left : W, h: 60, trees: [], small: small, cap: flat(beside ? 40 : 20) };
      }
      var words = 0; [].forEach.call(el.querySelectorAll('h1, p, a, dl, ul, button, .now-card, .btn'), function (n) { var b = n.getBoundingClientRect(); if (b.height) words = Math.max(words, b.bottom - top); });
      var low = Math.max(0, Math.min(small ? 20 : 38, H - words - 18));   /* the room under the words */
      if (record) return low < 8 ? null : { x: 0, y: H - 60, w: W, h: 60, trees: [], small: small, cap: flat(low) };
      if (small) return { x: 0, y: H - 128, w: W, h: 128, trees: row(W, 118, 128, 5), zones: [[0, W]], cap: flat(20) };
      var e = textEdge([el.querySelector('h1'), el.querySelector('.lede')]), x0 = e[1] - el.getBoundingClientRect().left + 40, room = W - x0;
      if (room < 150) return { x: 0, y: H - 60, w: W, h: 60, trees: [], cap: flat(low) };
      var trees = group(room, H - 84); trees.forEach(function (t) { t.x += x0; t.y += 20; });
      return { x: 0, y: 64, w: W, h: H - 64, trees: trees, zones: [[x0, W]], cap: slope(W - x0, 50, low, W, true) };
    } });
  });
  [].forEach.call(document.querySelectorAll('.cta-band, .contact'), function (el) {
    PLACES.push({ el: el, tone: 'dark', plan: function () {
      var W = el.clientWidth, h = window.innerWidth <= 820 ? 116 : 178;
      return { x: 0, y: el.clientHeight - h, w: W, h: h, trees: row(W, h - 10, h, 2), zones: [[0, W]], cap: flat(h > 120 ? 34 : 20) };
    } });
  });
  if (!PLACES.length) return;

  /* ---------- Drawing ---------- */

  var GROW = 1100, dpr = Math.min(window.devicePixelRatio || 1, 2);
  /* On phones the processor draws the picture: thousands of short strokes in a second can choke a phone's graphics chip,
     and Chrome on Android then stops scrolling. The first getContext sets this for good, so it is only said once. */
  var HOW = window.matchMedia('(hover: none)').matches ? { willReadFrequently: true } : undefined;
  function css(p, k, v) { p.style[k] = v; }
  function stroke(g, s) {
    g.globalAlpha = s[7];
    if (s[4] === null) {
      if (s[5]) { g.fillStyle = s[6]; g.globalAlpha = s[5]; g.beginPath(); g.arc(s[1], s[2], s[3] * 3.4, 0, 6.2832); g.fill(); g.globalAlpha = s[7]; }
      g.fillStyle = s[6]; g.beginPath(); g.arc(s[1], s[2], s[3], 0, 6.2832); g.fill();
      return;
    }
    g.strokeStyle = s[6]; g.lineWidth = s[5];
    g.beginPath(); g.moveTo(s[1], s[2]); g.lineTo(s[3], s[4]); g.stroke();
  }

  function prepare(p) {   /* measures the place, lays out its strokes, sizes its canvas */
    var plan = p.plan();
    if (!plan) { if (p.cv) p.cv.style.display = 'none'; p.strokes = null; return false; }
    if (!p.cv) {
      p.cv = document.createElement('canvas'); p.cv.className = 'street'; p.cv.setAttribute('aria-hidden', 'true');
      p.base = document.createElement('canvas');
      p.el.insertBefore(p.cv, p.el.firstChild);
    }
    css(p.cv, 'display', ''); css(p.cv, 'left', plan.x + 'px'); css(p.cv, 'top', plan.y + 'px'); css(p.cv, 'width', plan.w + 'px'); css(p.cv, 'height', plan.h + 'px');
    [p.cv, p.base].forEach(function (c) {
      c.width = Math.round(plan.w * dpr); c.height = Math.round(plan.h * dpr);
      var g = c.getContext('2d', HOW); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round';
    });
    p.W = plan.w; p.H = plan.h; p.air = []; p.at = 0; p.lies = plan;
    var out = [], ink = INKS[p.tone], small = plan.trees[0] ? plan.trees[0].h < 200 : !!plan.small;
    p.trees = plan.trees.map(function (t) { return plant(out, t, ink); });
    if (season === 'winter' && !plan.split && p.trees.length) string(out, p.trees, ink);
    ground(out, plan, p.trees, 7, small, ink);
    air(out, plan, p.trees, small, ink);
    p.strokes = out.sort(function (a, b) { return a[0] - b[0]; });
    p.width = window.innerWidth;
    return true;
  }
  function lay(p, upTo) {   /* adds the strokes due by now to the finished picture, then shows it */
    var g = p.base.getContext('2d'), s = p.strokes;
    while (p.at < s.length && s[p.at][0] <= upTo) stroke(g, s[p.at++]);
    g.globalAlpha = 1;
  }
  function show(p) {
    var g = p.cv.getContext('2d');
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, p.cv.width, p.cv.height); g.drawImage(p.base, 0, 0); g.restore();
    for (var i = 0; i < p.air.length; i++) draw(g, p.air[i]);
    g.globalAlpha = 1;
  }

  /* What falls steps by the clock: dt is 1 at 60 frames a second, 0.25 at 240. Counting frames, as it did until 23 Dec, a
     240 Hz screen had the whole fall over in under a second. */
  var running = false, last = 0;
  function frame(now) {
    var busy = false, dt = Math.min(3, Math.max(0.1, (now - last) * 0.06));
    last = now;
    PLACES.forEach(function (p) {
      if (!p.strokes || !p.open) return;
      var growing = p.at < p.strokes.length;
      if (!growing && !p.air.length && p.fell) return;
      if (growing) {
        /* under the first-visit intro's cover (transition.js) it waits, and grows as the cover fades */
        if (doc.classList.contains('bh-intro-hold')) { busy = true; return; }
        if (!p.t0) p.t0 = now;
        var t = Math.min(1, (now - p.t0) / GROW);
        lay(p, still() ? 1 : 1 - Math.pow(1 - t, 1.6));
      }
      if (p.at >= p.strokes.length && !p.fell && !still()) {
        if (doc.classList.contains('bh')) { busy = true; return; }   /* the black hole is still rebuilding the page */
        p.fell = true; flurry(p);
      }
      if (still()) p.air = [];   /* Pause motion, pressed part-way through the fall */
      p.air = p.air.filter(function (f) { return fall(p, f, dt); });
      show(p);
      if (p.at < p.strokes.length || p.air.length) busy = true;
    });
    if (busy && !document.hidden) requestAnimationFrame(frame); else running = false;
  }
  function wake() { if (!running && !document.hidden) { running = true; requestAnimationFrame(frame); } }

  function open(p) {   /* the first time it is on screen */
    if (p.open) return;
    p.open = true;
    if (!prepare(p)) return;
    /* a page arrived at through the black hole is rebuilt from its own picture, so the trees are already grown in it */
    if (still() || doc.classList.contains('bh')) { lay(p, 1); show(p); }
    if (still()) p.fell = true; else wake();
  }

  /* ---------- Brushing a tree ---------- */

  /* What comes down once, after the picture has grown: snow over the whole space beside the words, petals from the
     cherries, leaves from every tree. In summer a parakeet goes up instead. */
  function flurry(p) {
    var ink = INKS[p.tone], r = Math.random, zones = p.lies.zones || [];
    if (season === 'winter') zones.forEach(function (z) {
      for (var i = 0, n = Math.min(110, (z[1] - z[0]) / 7); i < n; i++) loose(p, null, z[0] + 6 + r() * (z[1] - z[0] - 12), -8 - r() * 20, r() * 95, ink.flake);
    });
    else p.trees.forEach(function (t) {
      if (season === 'summer') { if (!t.small && !t.cherry) bird(p, t, ink); return; }
      if (season === 'spring' && !t.cherry) return;
      for (var i = 0, n = t.small ? 8 : 26; i < n; i++) { var q = pick(t.tips, r); loose(p, t, t.X + q[0] * t.H, t.y - q[1] * t.H, r() * 80, null); }
    });
  }
  function loose(p, t, x, y, wait, list) {
    var r = Math.random, small = t ? t.small : p.H < 200, k = small ? 0.62 : 1, ink = INKS[p.tone];
    var kind = season === 'winter' ? (r() < 0.4 ? 'flake' : 'dot') : season === 'autumn' && !t.cherry ? 'leaf' : 'blade';
    p.air.push({ t: t, x: x, y: y, vx: 0, vy: 0, a: r() * 3.14, va: (r() - 0.5) * 0.1, ph: r() * 6.3, top: (2.6 + r() * 1.8) * k, kind: kind, s: ({ flake: 4.4, dot: 1.7, leaf: 5.6, blade: 4.6 }[kind] + r() * 1.8) * (small ? 0.62 : 1),
      c: list ? pick(list, r) : colour(t, ink, r), rest: r() * 0.8 * (p.lies.rise ? p.lies.rise(x) : 4), wait: wait, age: 0 });
  }
  function bird(p, t, ink) {   /* a parakeet goes up */
    var s = pick(t.tips, Math.random), way = t.X < p.W / 2 ? -1 : 1;   /* away from the words */
    p.air.push({ bird: way, x: t.X + s[0] * t.H * 0.6, y: t.y - s[1] * t.H, vx: way * 0.6, vy: -1.2, age: 0, c: ink.bird, k: ink.beak });
  }

  function shake(p, t) {
    if (t.down >= 48) return;   /* enough on the ground */
    var ink = INKS[p.tone], n = t.small ? 5 : 9, r = Math.random;
    if (season === 'summer' && !t.small && t.down < 24) { bird(p, t, ink); n = 4; }
    if ((t.cherry ? LOOK.cherry : LOOK.plane) < 0.15 && season === 'autumn') n = Math.ceil(n / 3);
    for (var i = 0; i < n; i++) {
      var q = pick(t.tips, r);
      loose(p, t, t.X + q[0] * t.H + (r() - 0.5) * 12, t.y - q[1] * t.H + (r() - 0.5) * 12, r() * 14, null);
      t.down++;
    }
    wake();
  }
  function fall(p, f, dt) {   /* one step; false once it has landed or gone */
    f.age += dt;
    if (f.bird) {
      f.vx += f.bird * 0.07 * dt; f.vy += (f.age < 24 ? -0.02 : 0.012) * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      return f.age < 80 && f.x > -20 && f.x < p.W + 20 && f.y > -20;
    }
    if (f.wait > 0) { f.wait -= dt; return true; }
    f.vy += (f.top - f.vy) * 0.05 * dt; f.vx = Math.sin(f.age * 0.07 + f.ph) * 0.6;   /* sways as it comes down */
    f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt;
    if (f.y < p.H - 1 - f.rest) return true;
    if (p.lies.g0 && (f.x < p.lies.g0 || f.x > p.lies.g1)) return f.y < p.H + 10;   /* past the end of the ground */
    f.y = p.H - 1 - f.rest;
    draw(p.base.getContext('2d'), f);   /* it stays where it lands */
    return false;
  }
  function draw(g, f) {
    if (f.bird) {
      var way = f.vx < 0 ? -1 : 1, flap = Math.sin(f.age * 0.75) * 6;
      g.globalAlpha = Math.min(1, (80 - f.age) / 24); g.strokeStyle = f.c;
      g.lineWidth = 3; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x - way * 7, f.y + 2); g.stroke();
      g.lineWidth = 1.6; g.beginPath(); g.moveTo(f.x - way * 8, f.y + 2); g.lineTo(f.x - way * 17, f.y + 4); g.moveTo(f.x - way * 3, f.y); g.lineTo(f.x - way * 7, f.y - flap); g.stroke();
      g.strokeStyle = f.k; g.lineWidth = 2; g.beginPath(); g.moveTo(f.x + way * 2.4, f.y); g.lineTo(f.x + way * 3, f.y + 0.6); g.stroke();
      return;
    }
    if (f.wait > 0) return;
    if (f.kind === 'dot') return stroke(g, [0, f.x, f.y, f.s, null, 0, f.c, 0.95]);
    var bits = []; shape(bits, f.kind, 0, f.x, f.y, f.a, f.s, f.c);
    bits.forEach(function (b) { stroke(g, b); });
  }

  var under = null, due = null;
  function brush(x, y, tap) {   /* one shake each time the pointer comes into a crown */
    var hit = null;
    for (var i = 0; i < PLACES.length && !hit; i++) {
      var p = PLACES[i];
      if (!p.strokes || !p.open || p.at < p.strokes.length) continue;
      var b = p.cv.getBoundingClientRect(), cx = x - b.left, cy = y - b.top;
      if (cx < 0 || cy < 0 || cx > b.width || cy > b.height) continue;
      for (var j = 0; j < p.trees.length; j++) {
        var t = p.trees[j], ex = (cx - t.X) / ((t.r - t.l) / 2), ey = (cy - (t.t + t.b) / 2) / ((t.b - t.t) / 2);
        if (ex * ex + ey * ey < 1) { hit = t; if ((tap || t !== under) && !still()) shake(p, t); break; }
      }
    }
    under = hit;
  }

  /* ---------- Starting up ---------- */

  function start() {
    var io = 'IntersectionObserver' in window && new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        PLACES.forEach(function (p) { if (p.el === e.target) open(p); });
      });
    }, { rootMargin: '0px 0px -60px 0px' });
    PLACES.forEach(function (p) { if (io) io.observe(p.el); else open(p); });

    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (!due) requestAnimationFrame(function () { var d = due; due = null; brush(d[0], d[1], false); });
      due = [e.clientX, e.clientY];
    }, { passive: true });
    /* a tap, not the touch that starts a scroll */
    window.addEventListener('click', function (e) { if (e.detail && !(e.target.closest && e.target.closest('a, button'))) brush(e.clientX, e.clientY, true); });

    var timer = null;
    function again() {   /* the layout moved: the same trees, already grown, in their new places */
      PLACES.forEach(function (p) { if (p.open && prepare(p)) { lay(p, 1); show(p); } });
    }
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (PLACES.some(function (p) { return p.open && p.width !== window.innerWidth; })) again(); }, 160);
    });
    document.addEventListener('visibilitychange', wake);
  }
  function ready() { if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start(); }   /* the text's real width decides the room */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();

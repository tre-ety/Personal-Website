/* Black-hole page transition (13 Dec 2026). A jump from the top bar or the Ctrl+K palette opens a black hole at
   the spot you clicked. The page breaks into confetti specks, top first (the homepage's shape and size: short round
   dashes, 2 px by 3 to 10 px, in the page's own colours), and they spiral into the hole with a swirl of brand-colour
   specks; then the same specks come back out in reverse order (the last one in is the first one out, so the bottom
   lands first), taking the new page's colours as they fly, and land as the new page (Miguel: "split into particle
   blocks tiny and get sucked", "rebuilt with the same particles in reverse order", "as long as needed as long as the
   animation is smooth", "the particles have to be the same confetti shape and size as seen on the homepage"). The
   swirl's colours are read from shared.css, so they follow the design.

   - Cross-document View Transitions (Chrome and Edge 126+, Safari 18.2+, Firefox 162+). Anywhere else, and for
     every other way of moving (footer, links in the text, back and forward, reload), the page loads as before.
   - Reduced motion and the homepage's Pause motion both switch it off. A jump that took more than 1.5 seconds to
     load skips it, so a slow connection never waits for an animation as well.
   - How: each page is drawn once, roughly, into a small canvas (backgrounds, borders, pictures and text), one pixel
     per particle. The old page's drawing is handed to the new page in sessionStorage; the new page draws itself the
     same way, and the particles fly on the GPU (WebGL points; the motion is worked out in the shader, so the page's
     own thread only ticks a clock). The real pages are wiped away and back by a soft-edged mask in step with the
     particles, so the swap from page to particles never shows. No WebGL: the same wipes, without particles.
   - The new page is whole at twice the time the hole takes to fill (1.5 to 1.9 s after it is ready, depending on
     how far the farthest particles have to fly); nothing takes clicks meanwhile. The particles keep time with the
     page wipe's own animation clock, so the two never drift apart, even on a slow machine.
   - Loaded in <head> without defer on every page with the top bar: the arriving page has to read the click
     point before its first frame. The fixed parts are in shared.css (search "page transition").
   - Lyrical (/lyrical/) is left out: it does not opt in, and a jump there is never recorded. */
(function () {
  'use strict';
  var KEY = 'bh-jump', STILL = 'bh-still', GRAIN = 'bh-grain', MAX_WAIT = 1500;
  /* ms. The old page is wiped from the top down over WIPE, and each particle lifts off as the wipe passes it (up to
     JIT later) and takes FLY plus FLY_FAR per pixel of distance (at most FLY_MAX) to reach the hole. The middle
     ("mid") is when the last particle is all but in (90% of its flight, when it has all but faded), plus PAUSE;
     everything after it is the same film run backwards, with the new page's colours, so the new page is whole at
     2 x mid. BAND is the soft edge of the wipe, in px. The specks gather until mid and burst for BURST. */
  var WIPE = 300, JIT = 60, FLY = 300, FLY_FAR = 0.25, FLY_MAX = 560, PAUSE = 30, BAND = 90, BURST = 820;
  var doc = document.documentElement, ss;
  try { ss = window.sessionStorage; ss.getItem(KEY); } catch (e) { return; }
  if (!window.matchMedia || !window.URL) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* "/work", "/work.html" and "/work/" are the same page; "" is the homepage. Null for other sites. */
  function path(href) {
    var u = new URL(href, location.href);
    return u.origin !== location.origin ? null : u.pathname.replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/$/, '');
  }
  function read() { try { return JSON.parse(ss.getItem(KEY) || 'null'); } catch (e) { return null; } }

  /* One speck for every S x S pixels of the page: 5 px on a laptop, 6 or 7 on a big monitor, 4 on a phone, so the
     homepage-sized specks (3 to 10 px) overlap enough to carry the page's shapes. */
  function cell() { return Math.max(4, Math.min(7, Math.ceil(Math.sqrt(window.innerWidth * window.innerHeight / 48000)))); }

  /* ---------- Leaving a page ---------- */

  /* Pause motion lives on the homepage only; its state is remembered for the visit, so pausing there also stills
     the jumps from every other page. Without the button on the page, the last state seen stands. */
  function still() {
    var t = document.querySelector('.motion-toggle');
    if (t && !t.hidden) {
      var s = /play/i.test(t.textContent);   /* the label reads "Play motion" while paused */
      try { ss.setItem(STILL, s ? '1' : ''); } catch (e) {}
      return s;
    }
    return ss.getItem(STILL) === '1';
  }

  /* Notes where a jump started, for the next page to read. palette.js calls this as window.siteJump. */
  function jump(href, x, y) {
    try {
      var to = path(href);
      if (to === null || to === path(location.href) || /^\/lyric/.test(to)) { ss.removeItem(KEY); return; }
      ss.setItem(KEY, JSON.stringify({ to: to, x: Math.round(x), y: Math.round(y), t: Date.now(), still: still() }));
    } catch (e) {}
  }
  window.siteJump = jump;

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target : null;
    if (!el) return;
    if (el.closest('.motion-toggle')) { setTimeout(still, 0); return; }
    var a = el.closest('a[href]');
    if (!a || !a.closest('.nav') || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
        (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var x = e.clientX, y = e.clientY;
    if (!e.detail) { var r = a.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }   /* Enter on a focused link */
    jump(a.href, x, y);
  });

  /* The last moment on the old page: anything but a fresh top-bar or palette jump to this exact page skips the
     transition (a normal load). For a jump, the top bar is named so it stays still, and the page as it looks now is
     drawn into particles for the next page to fly. */
  window.addEventListener('pageswap', function (e) {
    var vt = e.viewTransition, act = e.activation;
    if (!vt) return;
    var j = read();
    try { ss.removeItem(GRAIN); } catch (err) {}
    if (!j || j.still || reduce.matches || !act || !act.entry || path(act.entry.url) !== j.to ||
        (act.navigationType !== 'push' && act.navigationType !== 'replace') || Date.now() - j.t > MAX_WAIT) {
      try { ss.removeItem(KEY); } catch (err) {}
      vt.skipTransition();
      return;
    }
    /* on a phone the jump comes from the open menu: shut it first, so the bar matches the next page's and stays put */
    var tg = document.querySelector('.nav-toggle[aria-expanded="true"]'), menu = tg && document.getElementById(tg.getAttribute('aria-controls'));
    if (menu) { tg.setAttribute('aria-expanded', 'false'); menu.classList.remove('is-open'); }
    doc.classList.add('bh-out');
    try {
      var g = grain(cell());
      if (g) { g.to = j.to; ss.setItem(GRAIN, JSON.stringify(g)); }
    } catch (err) {}
  });
  window.addEventListener('pageshow', function (e) {   /* back from the cache: the page is whole again */
    if (e.persisted) doc.classList.remove('bh-out');
  });

  /* ---------- The page as particles ---------- */

  /* Draws what is on screen (not the top bar, which stays put) into a canvas two pixels per particle, then averages
     each 2 x 2 into one particle: { S, cols, rows, pal: [[r, g, b, a], ...], g: one character per particle, char
     code 32 for none, else 33 plus its colour's place in pal }. Rough on purpose: backgrounds, borders, pictures from this site
     and text in its own font; no shadows or gradients. Cross-site pictures are left out (they would lock the canvas). */
  var SKIP = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|LINK|META|TITLE|IFRAME|VIDEO|AUDIO|OBJECT|EMBED|svg)$/;
  function grain(S, noPics) {
    var W = window.innerWidth, H = window.innerHeight, cols = Math.ceil(W / S), rows = Math.ceil(H / S);
    var cv = document.createElement('canvas');
    cv.width = cols * 2; cv.height = rows * 2;
    var g = cv.getContext('2d', { willReadFrequently: true });
    if (!g || !document.body) return null;
    g.setTransform(2 / S, 0, 0, 2 / S, 0, 0);
    g.textBaseline = 'middle';
    var nav = document.querySelector('.nav'), navBottom = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
    var rng = document.createRange(), canRound = typeof g.roundRect === 'function', spacing = 'letterSpacing' in g;

    function onScreen(r) { return r.bottom > 0 && r.top < H && r.right > 0 && r.left < W; }
    function none(c) { return !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c); }
    function mine(u) {
      if (/^(data|blob):/.test(u)) return true;
      try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; }
    }
    function box(el, cs, r) {
      var bg = cs.backgroundColor;
      if (el !== document.body && !none(bg)) {
        g.fillStyle = bg;
        var rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
        if (rad > 1 && canRound) { g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, rad); g.fill(); }
        else g.fillRect(r.left, r.top, r.width, r.height);
      }
      var t = parseFloat(cs.borderTopWidth) || 0, b = parseFloat(cs.borderBottomWidth) || 0,
          l = parseFloat(cs.borderLeftWidth) || 0, rr = parseFloat(cs.borderRightWidth) || 0;
      if (t && !none(cs.borderTopColor)) { g.fillStyle = cs.borderTopColor; g.fillRect(r.left, r.top, r.width, t); }
      if (b && !none(cs.borderBottomColor)) { g.fillStyle = cs.borderBottomColor; g.fillRect(r.left, r.bottom - b, r.width, b); }
      if (l && !none(cs.borderLeftColor)) { g.fillStyle = cs.borderLeftColor; g.fillRect(r.left, r.top, l, r.height); }
      if (rr && !none(cs.borderRightColor)) { g.fillStyle = cs.borderRightColor; g.fillRect(r.right - rr, r.top, rr, r.height); }
      if (noPics) return;
      var pic = el.tagName === 'IMG' ? el.complete && el.naturalWidth && (el.crossOrigin != null || mine(el.currentSrc || el.src))
              : el.tagName === 'CANVAS' && el.width && el.height;
      if (!pic) return;
      var iw = el.naturalWidth || el.width, ih = el.naturalHeight || el.height, sx = 0, sy = 0, sw = iw, sh = ih;
      if (cs.objectFit === 'cover') {
        var k = Math.max(r.width / iw, r.height / ih);
        sw = r.width / k; sh = r.height / k; sx = (iw - sw) / 2; sy = (ih - sh) / 2;
      }
      try { g.drawImage(el, sx, sy, sw, sh, r.left, r.top, r.width, r.height); } catch (e) {}
    }
    function write(t, q, tt) {
      if (tt === 'uppercase') t = t.toUpperCase(); else if (tt === 'lowercase') t = t.toLowerCase();
      g.fillText(t, q.left, q.top + q.height / 2);
    }
    function words(node, cs) {
      var s = node.nodeValue;
      if (!/\S/.test(s) || none(cs.color)) return;
      rng.selectNodeContents(node);
      var lines = rng.getClientRects();
      if (!lines.length || !onScreen(rng.getBoundingClientRect())) return;
      g.fillStyle = cs.color;
      g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      if (spacing) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      var tt = cs.textTransform, m, re = /\S+/g;
      if (lines.length === 1) {   /* one line: in one go */
        var a = s.search(/\S/), z = s.replace(/\s+$/, '').length;
        rng.setStart(node, a); rng.setEnd(node, z);
        write(s.slice(a, z), rng.getBoundingClientRect(), tt);
        return;
      }
      while ((m = re.exec(s))) {   /* wrapped text: word by word, where each one landed */
        rng.setStart(node, m.index); rng.setEnd(node, m.index + m[0].length);
        var q = rng.getBoundingClientRect();
        if (q.top >= H) break;
        if (q.bottom > 0) write(m[0], q, tt);
      }
    }
    (function paint(el, op) {
      var cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      op *= parseFloat(cs.opacity);
      if (!(op > 0.03)) return;
      var r = el.getBoundingClientRect(), shown = cs.visibility !== 'hidden', on = r.width > 0 && r.height > 0 && onScreen(r);
      if (on && shown) { g.globalAlpha = op; box(el, cs, r); }
      /* a block wholly off screen: its contents are too (near enough) */
      if (!on && r.height > 0 && (r.top >= H || r.bottom <= 0) && cs.position !== 'fixed' && cs.position !== 'absolute') return;
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 1) {
          if (n !== nav && !SKIP.test(n.tagName) && !(n.classList && n.classList.contains('bh-confetti'))) paint(n, op);
        } else if (n.nodeType === 3 && shown) { g.globalAlpha = op; words(n, cs); }
      }
    })(document.body, 1);

    var d;
    try { d = g.getImageData(0, 0, cols * 2, rows * 2).data; }
    catch (e) { return noPics ? null : grain(S, true); }   /* a picture locked the canvas: again without pictures */
    var pal = [], seen = {}, codes = new Array(cols * rows), w2 = cols * 2, skip = Math.ceil(navBottom / S);
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        var A = 0, R = 0, G = 0, B = 0, code = 0;
        for (var dy = 0; dy < 2; dy++) {
          for (var dx = 0; dx < 2; dx++) {
            var o = ((j * 2 + dy) * w2 + i * 2 + dx) * 4, a = d[o + 3];
            A += a; R += d[o] * a; G += d[o + 1] * a; B += d[o + 2] * a;
          }
        }
        if (A > 40 && j >= skip) {   /* at least 4% covered, and not under the top bar */
          var key = ((R / A) >> 4) << 11 | ((G / A) >> 4) << 7 | ((B / A) >> 4) << 3 | Math.min(7, Math.round(A / 1020 * 7));
          if (!(key in seen)) { seen[key] = pal.length; pal.push([((key >> 11) & 15) * 17, ((key >> 7) & 15) * 17, ((key >> 3) & 15) * 17, Math.max(1, key & 7) / 7]); }
          code = seen[key] + 1;
        }
        codes[j * cols + i] = code + 32;   /* printable, so the note stays short in sessionStorage */
      }
    }
    var str = '';
    for (var c = 0; c < codes.length; c += 8192) str += String.fromCharCode.apply(null, codes.slice(c, c + 8192));
    return { S: S, cols: cols, rows: rows, pal: pal, g: str };
  }

  /* ---------- Arriving on a page ---------- */

  var j = read(), x = 0, y = 0;
  try { ss.removeItem(KEY); } catch (e) {}   /* a note is good for one page load only */
  var go = !!j && j.to === path(location.href) && !j.still && !reduce.matches && Date.now() - j.t < MAX_WAIT;
  if (go) {
    var w = window.innerWidth, h = window.innerHeight;
    x = Math.max(0, Math.min(w, j.x)); y = Math.max(0, Math.min(h, j.y));
    doc.style.setProperty('--bh-x', x + 'px');
    doc.style.setProperty('--bh-y', y + 'px');
    doc.classList.add('bh');
  }
  function tidy() {
    doc.classList.remove('bh');
    ['--bh-x', '--bh-y'].forEach(function (p) { doc.style.removeProperty(p); });
    if (!doc.getAttribute('style')) doc.removeAttribute('style');
  }

  window.addEventListener('pagereveal', function (e) {
    var vt = e.viewTransition;
    if (!vt) { if (go) { go = false; tidy(); } return; }
    if (!go) { vt.skipTransition(); return; }   /* only top-bar and palette jumps animate */
    go = false;
    var old = null, neu = null, S = cell();
    try { old = JSON.parse(ss.getItem(GRAIN) || 'null'); ss.removeItem(GRAIN); } catch (err) {}
    if (!old || old.to !== path(location.href) || old.S !== S || old.cols !== Math.ceil(window.innerWidth / S) ||
        old.rows !== Math.ceil(window.innerHeight / S)) old = null;
    try { neu = grain(S); } catch (err) {}
    var fx = show(old, neu);
    /* the real pages: the old one wiped away from the top as its particles lift off, the new one uncovered from the
       bottom up as they land (the same wipe backwards) */
    var style = document.createElement('style');
    style.textContent =
      'html.bh::view-transition-old(root){animation:bh-wipe ' + WIPE + 'ms linear both}' +
      'html.bh::view-transition-new(root){animation:bh-wipe ' + WIPE + 'ms linear ' + (2 * fx.mid - WIPE) + 'ms both reverse}';
    document.head.appendChild(style);
    function done() {   /* the new page is whole: the particles' layer goes too (its clock went with the transition) */
      fx.stop();
      if (style.parentNode) style.parentNode.removeChild(style);
      tidy();
    }
    /* the particles run on the new page wipe's clock (it runs from 0 to the end, delay included), so they stay in
       step with the real pages whatever the frame rate; without it, on a clock started now */
    vt.ready.then(function () {
      var clock = null;
      try {
        clock = document.getAnimations().filter(function (a) {
          return a.effect && a.effect.pseudoElement === '::view-transition-new(root)' && a.animationName === 'bh-wipe';
        })[0] || null;
      } catch (err) {}
      fx.sync(clock);
    }, fx.stop);   /* skipped or failed: nothing to show */
    vt.finished.then(done, done);
  });

  /* The particles (WebGL) and the specks (a 2D canvas on top), in one layer named "bh-confetti" in CSS so the
     transition shows it live, above both pages. It removes itself when the new page is whole. */
  function show(old, neu) {
    var body = document.body, none = { sync: function () {}, stop: function () {} };
    if (!body || !window.requestAnimationFrame) return none;
    var W = window.innerWidth, H = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var layer = document.createElement('div');
    layer.className = 'bh-confetti'; layer.setAttribute('aria-hidden', 'true');
    var gcv = document.createElement('canvas'), cv = document.createElement('canvas');
    gcv.width = cv.width = Math.round(W * dpr); gcv.height = cv.height = Math.round(H * dpr);
    layer.appendChild(gcv); layer.appendChild(cv);
    body.appendChild(layer);
    var flock = particles(gcv, old, neu, W, H);
    var mid = flock ? flock.mid : WIPE + 160, END = 2 * mid;   /* no particles: just the wipes, out and back */
    var specks = confetti(cv, W, H, dpr, mid);

    var t0 = null, clock = null, over = false;
    function stop() {
      if (over) return;
      over = true;
      if (flock) flock.free();
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }
    setTimeout(stop, END + 1500);   /* a hidden tab pauses animation frames: never leave the layer behind */
    function frame() {
      if (over) return;
      var t = clock ? +clock.currentTime || 0 : t0 === null ? 0 : performance.now() - t0;   /* 0 until the animations begin */
      if (t >= END) { stop(); return; }
      if (flock) flock.draw(t);
      if (specks) specks(t);
      requestAnimationFrame(frame);
    }
    frame();
    return {
      mid: mid, stop: stop,
      sync: function (c) { if (t0 === null) { t0 = performance.now(); clock = c || null; } }
    };
  }

  /* One confetti speck per particle, the homepage's shape and size: a dash 2 px wide with round ends, 3 to 10 px
     long, lying at a random angle while it sits, turning to point along its path and stretching by half once it
     moves (as the homepage's specks do in the ring). Each is drawn as a small quad round the dash (instanced, so
     the GPU only colours the pixels near it). Per speck: where it sits, its old and new colour, when it lifts off,
     how long it flies, how far it turns, its length and resting angle. The vertex shader places it at time t: at
     home until it lifts off (fading in as the wipe uncovers it), then spiralling into the hole, gathering speed and
     fading at the end; after mid the same path backwards, its colour turning into the new page's, until it sits at
     home and fades as the new page is uncovered under it. */
  var VS =
    'attribute vec2 corner;attribute vec2 p;attribute vec4 c0;attribute vec4 c1;attribute vec3 m;attribute vec2 k;' +
    'uniform float t,mid,band,wipe,h;uniform vec2 hole,view;varying vec4 col;varying vec2 lc;varying float hl;' +
    'vec2 place(float tt,out float u){' +
    ' u=clamp((tt-m.x)/m.y,0.0,1.0);float e=1.0-cos(u*1.5707963);' +
    ' vec2 d=p-hole;float a=atan(d.y,d.x)+m.z*e;' +
    ' return u>0.0?hole+length(d)*(1.0-e)*vec2(cos(a),sin(a)):p;}' +
    'void main(){' +
    ' float back=step(mid,t);float tt=mix(t,2.0*mid-t,back);' +
    ' float u,u2;vec2 q=place(tt,u);vec2 q2=place(tt+6.0,u2);' +
    ' float f=smoothstep(0.0,0.3,u);vec2 dir=q2-q;float dl=length(dir);' +
    ' vec2 hd=vec2(cos(k.y),sin(k.y));if(dl>0.001)hd=normalize(mix(hd,dir/dl,f)+vec2(1e-5,0.0));' +
    ' float hk=0.5*k.x*(1.0+0.5*f);vec2 ex=vec2(hk+1.5,1.5);' +
    ' lc=corner*ex;hl=hk;' +
    ' vec2 pos=q+hd*lc.x+vec2(-hd.y,hd.x)*lc.y;' +
    ' vec4 c=mix(c0,c1,back*(1.0-u));' +
    ' float fr=-0.5*band+(h+band)*clamp(tt/wipe,0.0,1.0);float v=clamp((p.y-fr)/band+0.5,0.0,1.0);' +
    ' float al=c.a*(u>0.0?1.0-smoothstep(0.75,1.0,u):min(1.0,2.0*(1.0-v)));' +
    ' col=vec4(c.rgb*al,al);' +
    ' gl_Position=vec4(pos.x/view.x*2.0-1.0,1.0-pos.y/view.y*2.0,0.0,1.0);' +
    '}';
  /* round-ended dash of radius 1 px round a core 2 x hl long, its edge softened over one device pixel */
  var FS =
    'precision mediump float;uniform float dpr;varying vec4 col;varying vec2 lc;varying float hl;' +
    'void main(){float d=length(vec2(max(abs(lc.x)-hl,0.0),lc.y));' +
    'gl_FragColor=col*clamp((1.0-d)*dpr+0.5,0.0,1.0);}';

  function particles(cv, old, neu, W, H) {
    if (!old && !neu) return null;
    var S = (old || neu).S, cols = (old || neu).cols, rows = (old || neu).rows;
    var gl = null;
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (e) {}
    if (!gl) return null;
    var inst = gl.getExtension('ANGLE_instanced_arrays');
    if (!inst) return null;
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

    function colour(gr, k) {   /* [r, g, b, a] 0 to 1, or null */
      var c = gr ? gr.g.charCodeAt(k) - 32 : 0;
      if (!(c > 0)) return null;
      var v = gr.pal[c - 1];
      return [v[0] / 255, v[1] / 255, v[2] / 255, v[3]];
    }
    var F = 15, data = new Float32Array(cols * rows * F), n = 0, last = 0;
    for (var k = 0; k < cols * rows; k++) {
      var a = colour(old, k), b = colour(neu, k);
      if (!a && !b) continue;
      if (!a) a = [b[0], b[1], b[2], 0];   /* only on the new page: comes out of the hole without having gone in */
      if (!b) b = [a[0], a[1], a[2], 0];   /* only on the old page: goes in, and fades on the way back */
      var px = (k % cols + 0.5) * S, py = (Math.floor(k / cols) + 0.5) * S;
      var dist = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y));
      var lift = WIPE * (py + BAND / 2) / (H + BAND) + Math.random() * JIT;
      var fly = Math.min(FLY_MAX, FLY + FLY_FAR * dist + Math.random() * 60);
      var o = n * F;
      data[o] = px; data[o + 1] = py;
      data[o + 2] = a[0]; data[o + 3] = a[1]; data[o + 4] = a[2]; data[o + 5] = a[3];
      data[o + 6] = b[0]; data[o + 7] = b[1]; data[o + 8] = b[2]; data[o + 9] = b[3];
      data[o + 10] = lift; data[o + 11] = fly; data[o + 12] = 1.5 + Math.random() * 1.1;
      data[o + 13] = 3 + Math.random() * 7; data[o + 14] = Math.random() * 6.2832;   /* the homepage's length and angle */
      n++;
      last = Math.max(last, lift + 0.9 * fly);
    }
    if (!n) return null;
    var mid = Math.round(Math.max(WIPE + 120, last + PAUSE));
    gl.useProgram(prog);
    var quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var cl = gl.getAttribLocation(prog, 'corner');
    gl.enableVertexAttribArray(cl);
    gl.vertexAttribPointer(cl, 2, gl.FLOAT, false, 0, 0);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * F), gl.STATIC_DRAW);
    [['p', 2, 0], ['c0', 4, 2], ['c1', 4, 6], ['m', 3, 10], ['k', 2, 13]].forEach(function (at) {
      var loc = gl.getAttribLocation(prog, at[0]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, at[1], gl.FLOAT, false, F * 4, at[2] * 4);
      inst.vertexAttribDivisorANGLE(loc, 1);
    });
    function u(name) { return gl.getUniformLocation(prog, name); }
    gl.uniform1f(u('mid'), mid); gl.uniform1f(u('dpr'), cv.width / W);
    gl.uniform1f(u('band'), BAND); gl.uniform1f(u('wipe'), WIPE); gl.uniform1f(u('h'), H);
    gl.uniform2f(u('hole'), x, y); gl.uniform2f(u('view'), W, H);
    var ut = u('t');
    gl.viewport(0, 0, cv.width, cv.height);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    return {
      mid: mid,
      draw: function (t) { gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(ut, t); inst.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, n); },
      free: function () { var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    };
  }

  /* The specks: a swirl of the homepage's dashes gathers into the hole until mid, then the pop throws them clear as
     the particles come back out. No dot marks the hole (Miguel, 13 Dec: "Remove the black circle"). */
  function confetti(cv, W, H, dpr, mid) {
    var ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round'; ctx.lineWidth = 2;
    var css = getComputedStyle(doc);
    function tok(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
    var BRAND = [tok('--teal', '#1E555C'), tok('--plum', '#D4636E'), tok('--amber', '#EDB183')], INK = tok('--ink', '#0D0B0A');
    var R0 = Math.max(90, Math.min(180, Math.min(W, H) * 0.24));         /* the ring, as on the homepage (110 to 200) */
    var FAR = Math.max(260, Math.min(760, Math.sqrt(W * W + H * H) * 0.42));   /* how far the burst throws */
    var n = Math.max(40, Math.min(110, Math.round(W * H / 11000))), specks = [];
    for (var i = 0; i < n; i++) {
      var a0 = Math.random() * 6.2832, swirl = 1.6 + Math.random() * 1.2;
      specks.push({
        a0: a0, r0: R0 * (0.55 + Math.random() * 0.95), swirl: swirl, rEnd: 5 + Math.random() * 9,
        out: a0 + swirl + 0.35 + (Math.random() - 0.5) * 0.6,            /* leaves roughly where it settled, still turning */
        d: FAR * (0.3 + Math.random() * 0.7), len: 3 + Math.random() * 7,
        c: Math.random() < 0.78 ? BRAND[i % 3] : INK, o: 0.7 + Math.random() * 0.3
      });
    }
    function near(px, py) {   /* specks within 40 px of the hole fade away, so they never ring it */
      var d = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y)), k = Math.max(0, Math.min(1, (d - 12) / 28));
      return k * k * (3 - 2 * k);
    }
    function line(px, py, hx, hy, len) {
      ctx.beginPath(); ctx.moveTo(px - hx * len / 2, py - hy * len / 2); ctx.lineTo(px + hx * len / 2, py + hy * len / 2); ctx.stroke();
    }
    return function (t) {
      ctx.clearRect(0, 0, W, H);
      var k, s, p, e, b, ang, r, px, py, hx, hy, hl;
      if (t < mid) {
        /* in: each speck spirals down towards the hole, pointing round it; ease-in-out, so the swirl gathers rather
           than snapping, and they fade as they close in, so they never settle into a visible ring */
        p = t / mid; e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
        var gone = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
        gone = gone * gone * (3 - 2 * gone);
        for (k = 0; k < n; k++) {
          s = specks[k]; ang = s.a0 + s.swirl * e; r = s.r0 * (1 - e) + s.rEnd;
          px = x + Math.cos(ang) * r; py = y + Math.sin(ang) * r;
          ctx.globalAlpha = s.o * Math.min(1, t / 160) * gone * near(px, py);
          ctx.strokeStyle = s.c;
          line(px, py, -Math.sin(ang), Math.cos(ang), s.len * (1 + e * 0.5));
        }
      } else if (t < mid + BURST) {
        /* out: the pop throws them clear from round the hole (ease-out), turning from round it to outwards,
           drifting up a little like the homepage specks; they fade in as they leave and fade out at the end */
        var q = (t - mid) / BURST, fade = q < 0.4 ? Math.min(1, q / 0.15) : 1 - (q - 0.4) / 0.6;
        e = 1 - Math.pow(1 - q, 3); b = Math.min(1, q / 0.6);
        fade = fade * fade * (3 - 2 * fade);
        for (k = 0; k < n; k++) {
          s = specks[k]; ang = s.a0 + s.swirl;
          px = x + Math.cos(ang) * s.rEnd + Math.cos(s.out) * s.d * e;
          py = y + Math.sin(ang) * s.rEnd + Math.sin(s.out) * s.d * e - 24 * q;
          hx = -Math.sin(ang) * (1 - b) + Math.cos(s.out) * b; hy = Math.cos(ang) * (1 - b) + Math.sin(s.out) * b;
          hl = Math.sqrt(hx * hx + hy * hy) || 1;
          ctx.globalAlpha = s.o * fade * near(px, py);
          ctx.strokeStyle = s.c;
          line(px, py, hx / hl, hy / hl, s.len * (1.5 - 0.6 * q));
        }
      }
      ctx.globalAlpha = 1;
    };
  }
})();

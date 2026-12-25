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
   - Lyrical (/lyrical/) is left out: it does not opt in, and a jump there is never recorded.
   This file also holds the first-visit intro (the jm mark lines up confetti like a magnet, then lets it go): see
   the second part, after the transition. */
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
    var more = document.querySelector('.nav-more[aria-expanded="true"]');   /* and the open "Creatives" list */
    if (more) more.setAttribute('aria-expanded', 'false');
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
          if (n !== nav && !SKIP.test(n.tagName) && !(n.classList && (n.classList.contains('bh-confetti') || n.classList.contains('bh-intro-layer')))) paint(n, op);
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

/* First-visit intro: Magnet (23 Dec 2026; it replaced the ink curtain of 13 Dec). Miguel picked it from five options,
   then: "the position of the magnetised confetti should imprint on the background of the live website and then start
   to fall off continuing its current live movement".

   An ink cover on which the jm mark draws itself in white, exactly as it did under the curtain (Miguel, 23 Dec: "the
   logo should load as it does today but with the magnetised effect on top"; 13 Dec: "it should always be white logo for
   this intro", so it is fixed white, not a token). Round it lies the homepage's confetti, at random, like iron filings.
   As the page loads the specks line up round the mark along the field of a bar magnet, from the mark outwards: how far
   they have got is how much of the page is ready. Then the ink fades and every speck is still exactly where it was, now
   part of the page, in the brand colours. The magnet lets go, furthest specks first:
   - Homepage: the specks its own field needs (index.html) are handed to it in place. Each dips as it comes loose and is
     carried off by the field's usual drift, so there is one confetti throughout and no restart. The rest, which only
     the magnet needed, fall away behind the page and fade.
   - Every other page has no field, so all of them fall away and fade, in colours that suit the ground under them.
   The pattern is background: it lies immediately behind everything on the page (Miguel, 23 Dec: "it has to be
   immediately behind the elements. it has to be background"). On the homepage it is a real layer under the trees and
   the text. Elsewhere the openers are solid plates with nothing to slide a layer under, so it is drawn above the page
   with every element cut out of it, which looks the same. Both use the cut-out below (gather, refresh, cut): words,
   pictures, cards, buttons, rules, the top bar and the trees, so no speck shows between letters or branches either.
   It must stay unlike the black hole above: no hole, no page turned to particles, nothing pulled in.

   - When: the first page of a visit (one per tab, sessionStorage "bh-intro"), and only when the visitor came from
     outside the site: a search result, another site, a typed or bookmarked address. Any page counts (a blog post or
     a Work case from a search too), because that is where the visitor first meets the site. A reload, back/forward,
     a link opened from the site in a new tab, a page in a frame, crawlers and link-preview bots never get it.
   - Never in the way: off with reduced motion, Save-Data or a 2G connection. The page is clear about 1.8 s after the
     first paint when it loads quickly, and by 4 s whatever happens. Any key, click, tap or wheel lets go at once.
   - "Ready" means the HTML is read, the typeface is in and the pictures on the first screen have arrived.
   - A tab opened in the background, or a page the browser prerendered from the search results, holds the cover still
     and plays when the visitor first sees it.
   - The homepage's hero is in place, solid, when the ink fades, with no entrance of its own: fading in, it would let the
     pattern show through. Its highlight and the street trees (assets/fx/street.js) wait for html.bh-intro-hold to go.
   - Smooth on a 240 Hz screen, where a frame is 4 ms (Miguel, 23 Dec: "too laggy once the confetti falls"): one WebGL draw
     call moves every speck (0.01 ms on his machine; drawing them one by one took 2 to 4), and the cut-out is one image,
     redrawn only while the trees grow or the page scrolls. Without a graphics card it is drawn on a plain canvas, with
     fewer specks.
   - The mark is the one in .github/icons/make_icons.js (strokes 10, rings 5, scale .7). If its shape changes, change
     it here too.
   - ?intro in the address plays it anyway (to preview it), unless reduced motion is on.
   - 404.html opts out with data-intro="off" on <html>. Lyrical does not load this file. */
(function () {
  'use strict';
  var KEY = 'bh-intro', doc = document.documentElement, ss = null, seen = false;
  /* the mark, [start, length] in ms from the first paint: the ring draws, the letters write, the dot lands (as it always
     has: Miguel, 13 Dec, "make it slower so it's more obvious") */
  var RING = [80, 820], JM = [320, 760], DOT = [980, 300], DRAWN = 1350;
  /* ms: the quickest the specks can line up, the pause once they have, the ink's fade, how long the finished pattern
     stays on the page, and when to stop waiting for a slow file */
  var SPREAD = 1150, REST = 120, FADE = 440, STAY = 420, GIVE_UP = 2200, SKIP_FADE = 160;
  var force = /[?&]intro\b/.test(location.search);
  try { ss = window.sessionStorage; seen = !!ss.getItem(KEY); ss.setItem(KEY, '1'); } catch (e) {}
  if (!ss && !force) return;
  if (!window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.requestAnimationFrame || !document.createElement('canvas').getContext) return;
  if (!force) {
    if (seen || doc.getAttribute('data-intro') === 'off') return;
    try { if (window.top !== window.self) return; } catch (e) { return; }
    var ref = document.referrer;
    if (ref) { try { if (new URL(ref).origin === location.origin) return; } catch (e) {} }
    var nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (nav && nav.type !== 'navigate' && nav.type !== 'prerender') return;
    if (/bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headlesschrome/i.test(navigator.userAgent || '')) return;
    var net = navigator.connection;
    if (net && (net.saveData || /2g/.test(net.effectiveType || ''))) return;
  }

  /* From here the cover is up from the first paint. html.bh-intro::before covers the page until the cover element is
     in (it goes in as soon as <body> exists, before anything in it is painted). */
  doc.classList.add('bh-intro', 'bh-intro-hold');
  var css = document.createElement('style');
  css.textContent =
    '@media (prefers-reduced-motion:no-preference){' +
    'html.bh-intro::before{content:"";position:fixed;top:0;left:0;width:100%;height:100%;z-index:2147482000;background:var(--ink,#0D0B0A)}' +
    'html.bh-intro.bh-intro-in::before{content:none}' +
    '.bh-intro-layer{position:fixed;top:0;left:0;width:100%;height:100%;z-index:2147482000;pointer-events:none}' +
    '.bh-intro-layer canvas{position:absolute;top:0;left:0;width:100%;height:100%}' +
    '.bh-intro-layer.bh-intro-under{z-index:-2}' +   /* the homepage: with its own field, behind the trees and every section */
    '.bh-intro-cover{position:absolute;top:0;left:0;width:100%;height:100%;background:var(--ink,#0D0B0A);pointer-events:auto;' +
      'display:flex;align-items:center;justify-content:center}' +
    '.bh-intro-mark{width:clamp(92px,10vw,140px);height:auto;overflow:visible}' +
    '.bh-intro-mark g{fill:none;stroke:#fff}' +
    '.bh-i-ring,.bh-i-jm{animation:bh-draw var(--d) cubic-bezier(.2,.7,.2,1) var(--w) both}' +
    '.bh-i-ring{--w:' + RING[0] + 'ms;--d:' + RING[1] + 'ms}.bh-i-jm{--w:' + JM[0] + 'ms;--d:' + JM[1] + 'ms}' +
    '.bh-i-dot{transform-box:fill-box;transform-origin:center;animation:bh-dot ' + DOT[1] + 'ms cubic-bezier(.2,.7,.2,1) ' + DOT[0] + 'ms both}' +
    '.bh-intro-paused *{animation-play-state:paused!important}' +
    '@keyframes bh-draw{to{stroke-dashoffset:0}}' +
    '@keyframes bh-dot{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}' +
    '}@media print{html.bh-intro::before{content:none}.bh-intro-layer{display:none}}';
  document.head.appendChild(css);

  var layer = null, cover = null, logo = null, paint = null;
  var over = false, running = false, freed = 0, fade = FADE, safety = 0, W = 0, H = 0, dpr = 1, reach = 0, far = 1;
  var specks = [], home = false;
  var EVENTS = ['pointerdown', 'keydown', 'wheel'];

  function smooth(p) { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); }
  function listen(on) {
    EVENTS.forEach(function (n) { window[on ? 'addEventListener' : 'removeEventListener'](n, skip, on ? { capture: true, passive: true } : true); });
  }
  function end() {   /* everything off: the page as it always is */
    if (over) return;
    over = true;
    clearTimeout(safety);
    listen(false);
    window.removeEventListener('scroll', drop);
    window.removeEventListener('resize', fit);
    document.removeEventListener('visibilitychange', wake);
    document.removeEventListener('prerenderingchange', wake);
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
    if (paint) paint.free();
    doc.classList.remove('bh-intro', 'bh-intro-in', 'bh-intro-hold');
  }
  listen(true);
  window.addEventListener('pagehide', end);

  /* ---------- The specks ---------- */

  /* The homepage's dash (2 px, round ends, 3 to 10 px long at rest), stretched while the magnet holds it. Per speck:
     x, y; d, how far it is from the mark; rest and to, its angles before and after it lines up; a and k, its angle and how
     far it has lined up when the magnet lets go; len and o, its length and strength at rest; ml and mo, the same while
     held; c, its brand colour; ink, whether it goes back to ink (as 7 in 10 do on the homepage); cov, its colour on the
     ink cover. */
  var BRAND = [[237, 177, 131], [30, 85, 92], [212, 99, 110]], ON_INK = [[237, 177, 131], [159, 211, 218], [212, 99, 110]], WHITE = [255, 255, 255];
  function scatter(most) {
    var small = W < 600, C = Math.max(small ? 19 : 27, Math.sqrt(W * H / most)), M = Math.max(92, Math.min(140, W * 0.1)) * 0.56;
    far = Math.sqrt(W * W + H * H) / 2;
    for (var j = 0; j * C < H + C; j++) {
      for (var i = 0; i * C < W + C; i++) {
        var x = (i + Math.random() * 0.8 - 0.1) * C, y = (j + Math.random() * 0.8 - 0.1) * C, dx = x - W / 2, dy = y - H / 2, d = Math.sqrt(dx * dx + dy * dy);
        if (d < M || x > W + 6 || y > H + 6) continue;
        /* the field of a bar magnet standing on end: at angle th round it, the line points along 2 th + 90 degrees.
           Each speck takes the shorter way round to it. */
        var rest = Math.random() * Math.PI, to = 2 * Math.atan2(dy, dx) + Math.PI / 2, c = Math.floor(Math.random() * 3), ink = Math.random() < 0.66;
        to -= Math.round((to - rest) / Math.PI) * Math.PI;
        specks.push({
          x: x, y: y, d: d, a: rest, rest: rest, to: to, k: 0,
          len: 3 + Math.random() * 7, ml: (small ? 9.5 : 12) + Math.random() * 8, o: 0.3 + Math.random() * 0.35, mo: 0.64 + Math.random() * 0.28,
          c: BRAND[c], ink: ink, cov: ink ? WHITE : ON_INK[c],
          /* how it falls: its top speed in px per ms, its sway, its tumble and how long it takes to fade */
          vt: 0.09 + Math.random() * 0.13, sw: 5 + Math.random() * 12, ph: Math.random() * 6.3, sp: (Math.random() - 0.5) * 0.006, life: 900 + Math.random() * 700, go: 0
        });
      }
    }
  }

  /* ---------- Drawing them ---------- */

  /* Two painters with the same four calls: load(), after specks change; mask(canvas), after the cut-out changes; draw(v);
     and free(). v is the moment: t, ms since the ink started to go (-1 before); reach, how far from the mark the specks
     have lined up; hue, 0 to 1 from their cover colours to the page's; mine, how strongly to draw the ones the homepage's
     field has taken over; cut, how far the page is cut out of them.
     A speck lines up as reach passes it, keeps its place until its turn (go), then falls like paper, swaying and
     tumbling, and fades. The arithmetic is in the shader and, for machines without a graphics card, again in plain(). */
  var VERT = 'attribute vec4 p;attribute vec4 n;attribute vec3 c0;attribute vec3 c1;attribute vec4 m;attribute vec2 w;' +
    'uniform vec2 view;uniform float dpr;uniform float t;uniform float reach;uniform float hue;uniform float mine;' +
    'varying vec2 dir;varying float hl;varying vec4 col;void main(){' +
    'float k=smoothstep(0.0,1.0,(reach-p.z)/170.0),a=mix(n.x,n.y,k),al=n.z*(0.28+0.72*k)*mix(1.0,mine,n.w),age=t-m.x;vec2 q=p.xy;' +
    'if(t>=0.0&&age>0.0){float e=min(1.0,age/400.0);' +
    'q.y+=m.z*(age-220.0*(1.0-exp(-age/220.0)));q.x+=(sin(w.y+age*0.004)-sin(w.y))*w.x*e;a+=m.w*age*e;' +
    'al*=1.0-smoothstep(0.0,1.0,(age/m.y-0.3)/0.7);}' +
    'hl=p.w*(0.37+0.13*k);dir=vec2(cos(a),sin(a));col=vec4(mix(c0,c1,hue)*al,al);gl_PointSize=(hl*2.0+4.0)*dpr;' +
    'gl_Position=al<0.004?vec4(2.0,2.0,2.0,1.0):vec4(q.x/view.x*2.0-1.0,1.0-q.y/view.y*2.0,0.0,1.0);}';
  var FRAG = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
    'varying vec2 dir;varying float hl;varying vec4 col;uniform sampler2D page;uniform vec2 px;uniform float sharp;uniform float cut;void main(){' +
    'vec2 q=(gl_PointCoord-0.5)*(hl*2.0+4.0);float d=length(q-dir*clamp(dot(q,dir),-hl,hl));' +
    'gl_FragColor=col*clamp((1.0-d)*sharp+0.5,0.0,1.0)*(1.0-cut*texture2D(page,vec2(gl_FragCoord.x/px.x,1.0-gl_FragCoord.y/px.y)).a);}';

  function graphics() {
    var cv = canvas(), gl = null, F = 20, count = 0, up = false, page = null, U = {}, how = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true };
    try { gl = cv.getContext('webgl', how); } catch (e) {}
    /* a graphics card played by the processor is slower than the plain painter, and not every browser owns up to it */
    var card = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (!gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) { layer.removeChild(cv); return null; }
    var later = gl.getExtension('KHR_parallel_shader_compile'), prog = gl.createProgram(), buf = gl.createBuffer();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (x) {
      var sh = gl.createShader(x[0]);
      gl.shaderSource(sh, x[1]); gl.compileShader(sh); gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    cv.addEventListener('webglcontextlost', function () { if (!over) swap(); });
    function ready() {   /* the shader compiles off the main thread where it can, so the page's own loading never waits for it */
      if (up) return true;
      if (later && !gl.getProgramParameter(prog, later.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { swap(); return false; }
      gl.useProgram(prog);
      ['view', 'dpr', 't', 'reach', 'hue', 'mine', 'px', 'sharp', 'cut'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      [['p', 4, 0], ['n', 4, 4], ['c0', 3, 8], ['c1', 3, 11], ['m', 4, 14], ['w', 2, 18]].forEach(function (at) {
        var loc = gl.getAttribLocation(prog, at[0]);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, at[1], gl.FLOAT, false, F * 4, at[2] * 4);
      });
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U.view, W, H); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.sharp, dpr); gl.uniform2f(U.px, cv.width, cv.height);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
      return (up = true);
    }
    return {
      most: 2200,
      load: function () {
        var all = specks.concat(handed), data = new Float32Array(all.length * F);
        all.forEach(function (s, i) {
          data.set([s.x, s.y, s.d, s.ml, s.rest, s.to, s.mo, i < specks.length ? 0 : 1, s.cov[0] / 255, s.cov[1] / 255, s.cov[2] / 255,
            s.c[0] / 255, s.c[1] / 255, s.c[2] / 255, s.go - freed, s.life, s.vt, s.sp, s.sw, s.ph], i * F);
        });
        count = all.length;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      },
      mask: function (image) { page = image; },
      draw: function (v) {
        if (!ready()) return;
        if (page) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page); page = null; }
        gl.clear(gl.COLOR_BUFFER_BIT);
        ['t', 'reach', 'hue', 'mine', 'cut'].forEach(function (n) { gl.uniform1f(U[n], v[n]); });
        gl.drawArrays(gl.POINTS, 0, count);
      },
      free: function () { var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    };
  }
  function plain() {
    var g = canvas().getContext('2d'), image = null;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineWidth = 2;
    function one(s, v, own) {
      var k = smooth((v.reach - s.d) / 170), a = s.rest + (s.to - s.rest) * k, al = s.mo * (0.28 + 0.72 * k) * own, x = s.x, y = s.y, age = v.t - (s.go - freed);
      if (v.t >= 0 && age > 0) {
        var e = Math.min(1, age / 400);
        y += s.vt * (age - 220 * (1 - Math.exp(-age / 220)));
        x += (Math.sin(s.ph + age * 0.004) - Math.sin(s.ph)) * s.sw * e;
        a += s.sp * age * e;
        al *= 1 - smooth((age / s.life - 0.3) / 0.7);
      }
      if (al < 0.004) return;
      var h = s.ml * (0.37 + 0.13 * k), dx = Math.cos(a) * h, dy = Math.sin(a) * h;
      g.globalAlpha = al;
      g.strokeStyle = 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(s.cov[i] + (s.c[i] - s.cov[i]) * v.hue); }) + ')';
      g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
    }
    return {
      most: 1000, slow: true,
      load: function () {},
      mask: function (m) { image = m; },
      draw: function (v) {
        g.clearRect(0, 0, W, H);
        specks.forEach(function (s) { one(s, v, 1); });
        if (v.mine > 0) handed.forEach(function (s) { one(s, v, v.mine); });
        g.globalAlpha = 1;
        if (image) cut(g, v.cut);
      },
      free: function () {}
    };
  }
  function canvas() {
    var cv = document.createElement('canvas');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    layer.appendChild(cv);
    return cv;
  }
  function swap() {   /* the graphics card let us down part-way: carry on with the plain painter, same specks, same places */
    layer.removeChild(layer.lastChild);
    paint = plain();
    if (mask) paint.mask(mask.canvas);
  }

  /* ---------- How much of the page is ready, 0 to 1 ---------- */

  var pics = null, got = 0, gotAt = 0, shown = 0, speed = 0;
  function ready(t) {
    var parsed = document.readyState !== 'loading', p = 0.15;
    if (parsed) {
      if (!pics) pics = [].filter.call(document.images, function (m) {
        var r = m.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.top < H && r.bottom > 0 && r.left < W && r.right > 0;
      });
      var done = pics.filter(function (m) { return m.complete; }).length;
      p = 0.5 + (!document.fonts || document.fonts.status === 'loaded' ? 0.2 : 0) + 0.3 * (pics.length ? done / pics.length : 1);
    }
    if (t > GIVE_UP || p > 0.995) p = 1;
    if (p > got) { got = p; gotAt = t; }
    return got;
  }
  /* The specks follow it smoothly, no faster than SPREAD from nothing to all. While a file is slow they creep a little
     past the last thing to arrive, so it never looks stuck, but never finish early. True once they are all lined up. */
  function follow(t, dt) {
    var r = ready(t), aim = r < 1 ? r + 0.08 * (1 - Math.exp(-(t - gotAt) / 900)) : 1.02;
    speed += (Math.max(0, Math.min(1, (aim - shown) / 0.1)) - speed) * Math.min(1, dt / 90);
    shown = Math.min(1, shown + speed * dt / (SPREAD - 90));
    reach = shown * (far + 175);
    return shown >= 0.995;
  }

  /* ---------- Handing over to the page ---------- */

  /* when each speck is let go, in ms from now: the magnet weakens from the outside in */
  function release(now, first, across, loose) {
    specks.forEach(function (s) {
      s.go = now + first + across * Math.max(0, 1 - s.d / far) + Math.random() * loose;
      s.k = smooth((reach - s.d) / 170); s.a = s.rest + (s.to - s.rest) * s.k;
    });
  }
  function reveal(now, hurry) {
    if (freed) return;
    freed = now; fade = hurry ? SKIP_FADE : FADE;
    clearTimeout(safety);
    safety = setTimeout(end, 7000);
    listen(false);
    cover.style.pointerEvents = 'none';
    if (hurry) release(now, SKIP_FADE, 450, 200); else release(now, FADE + STAY, 900, 380);
    /* Does this page have a field of its own? The homepage answers by taking the specks it needs, at random from all
       over the screen, and keeping them where they are. */
    var ask;
    try {
      ask = new CustomEvent('bh-intro-specks', { cancelable: true, detail: {
        take: function (n) {
          var mine = [];
          for (n = Math.min(n, specks.length); n > 0; n--) mine.push(specks.splice(Math.floor(Math.random() * specks.length), 1)[0]);
          handed = mine;
          return mine;
        },
        drop: drop,
        veil: veil
      } });
      home = !document.dispatchEvent(ask);
    } catch (e) { home = false; }
    if (!home && hurry) specks.length = 0;   /* in a hurry elsewhere: they go with the cover */
    else {
      if (!known) gather();
      if (!home) {
        grounds();
        EVENTS.concat('scroll').forEach(function (n) { window.addEventListener(n, drop, { passive: true, once: true }); });
      }
      refresh(now);
    }
    last = specks.reduce(function (m, s) { return Math.max(m, s.go + s.life - freed); }, 0);
    paint.load();
    if (sized) drop();
    doc.classList.remove('bh-intro-hold');   /* the hero's highlight and the street trees can go */
  }
  var handed = [], dropped = 0, last = 0, sized = false;   /* last: when the last speck will have faded, in ms from freed */
  /* the specks still falling fade at once: scrolling or clicking on a page where they lie over it, or Pause motion */
  function drop() { if (freed && !dropped) dropped = performance.now(); }
  /* and when the window changes width, as nothing is where the pattern was made to fit any more */
  function fit() { if (layer && layer.clientWidth !== W) { sized = true; drop(); } }
  function skip() {   /* any key, click, tap or wheel: let go at once */
    if (over || freed) return;
    if (!running) { end(); return; }
    reveal(performance.now(), true);
  }

  /* Pages without a field: what each speck lies on decides its colours. plates are the page's solid panels in order, so
     the last one a speck is on is the one that shows. */
  function grounds() {
    var DARK = [[237, 177, 131], [159, 211, 218], [255, 255, 255]];
    specks.forEach(function (s) {
      for (var i = plates.length - 1; i >= 0; i--) {
        var b = plates[i];
        if (s.x >= b[0] && s.x < b[2] && s.y >= b[1] && s.y < b[3]) { if (b[4]) s.c = DARK[BRAND.indexOf(s.c)]; return; }
      }
    });
  }

  /* ---------- The cut-out: everything on the page that the pattern lies behind ---------- */

  /* parts: what is on or just below the screen, found once, just before the ink goes (computed styles are the slow bit).
     Each is { n, lh } for a run of text and its line height, or { el, box, r, top, right, bottom, left } for something with
     a face of its own (box, with corner radius r) or only a rule along some of its sides. Plates as wide as the page are
     ground, not elements, except on the homepage, where they do cover the field. */
  var parts = [], trees = [], plates = [], known = false, mask = null, shape = null, woods = [], cutAt = 0, cutY = -1, bare = false;
  var SOLID = /^(IMG|VIDEO|IFRAME|BUTTON|INPUT|SELECT|TEXTAREA|CANVAS|svg)$/;
  function alpha(c) { var m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return c === 'transparent' ? 0 : 1; m = m[1].split(','); return m.length > 3 ? +m[3] : 1; }
  function ground(el) {   /* the colour an element stands on: a panel in the same colour has no edge to hide behind */
    while ((el = el.parentElement)) { var c = getComputedStyle(el).backgroundColor; if (alpha(c) > 0.6) return c; }
    return '';
  }
  function gather() {
    var field = !!document.querySelector('.speck-field');
    known = true;
    var walk = document.createTreeWalker(document.body, 5, { acceptNode: function (n) {
      if (n.nodeType === 3) return /\S/.test(n.nodeValue) ? 1 : 3;
      if (n === layer || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|svg)$/.test(n.parentNode.nodeName)) return 2;
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.nodeName)) return 2;
      return 1;
    } }), n;
    while ((n = walk.nextNode())) {
      if (n.nodeType === 3) { parts.push({ n: n, lh: parseFloat(getComputedStyle(n.parentNode).lineHeight) || 0 }); continue; }
      if (n.nodeName === 'CANVAS' && n.getAttribute('aria-hidden')) { if (/\bstreet\b/.test(n.className)) trees.push(n); continue; }
      var q = n.getBoundingClientRect();
      if (q.width < 1 || q.height < 1 || q.bottom < 0 || q.top > 2 * H) continue;
      var c = getComputedStyle(n), wide = q.width > W * 0.97, p = { el: n, box: false, r: parseFloat(c.borderTopLeftRadius) || 0 }, sides = 0, face = alpha(c.backgroundColor);
      if (face > 0.6 && !field && (!n.checkVisibility || n.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) {
        var v = /([\d.]+), ([\d.]+), ([\d.]+)/.exec(c.backgroundColor);
        if (v) plates.push([q.left, q.top, q.right, q.bottom, 0.2126 * v[1] + 0.7152 * v[2] + 0.0722 * v[3] < 140]);
      }
      ['top', 'right', 'bottom', 'left'].forEach(function (k) {
        var K = k.charAt(0).toUpperCase() + k.slice(1), w = c['border' + K + 'Style'] === 'none' ? 0 : parseFloat(c['border' + K + 'Width']);
        if (w && alpha(c['border' + K + 'Color']) > 0.02) { p[k] = w; sides++; }
      });
      p.open = n.classList.contains('marquee');   /* its words move, so the whole strip is cut out rather than each word */
      p.box = p.open || SOLID.test(n.nodeName) || n.nodeName === 'NAV' && n.classList.contains('nav') ||
        (wide ? field && face > 0.9 : face > 0.02 && (field || c.backgroundColor !== ground(n)) || c.backgroundImage !== 'none' || sides === 4);
      if (p.box || (sides && !wide)) parts.push(p);
    }
  }
  /* The cut-out is one image, solid where the page has something. It is made again when the page scrolls, once the ink has
     gone, and ten times a second while the trees grow; at any other time this does nothing. */
  function refresh(now) {
    var clear = now - freed > fade, moved = !mask || cutY !== window.scrollY || bare !== clear;
    if (!moved && !(trees.length && now - freed < 2000 && now - cutAt >= 100)) return;
    if (!mask) {   /* on touch screens the processor draws it, like the street scene (street.js): Chrome on Android froze otherwise */
      mask = document.createElement('canvas').getContext('2d', window.matchMedia('(hover: none)').matches ? { willReadFrequently: true } : undefined);
      mask.canvas.width = W; mask.canvas.height = H;
    }
    cutAt = now; cutY = window.scrollY; bare = clear;
    if (moved) outline(clear);
    mask.clearRect(0, 0, W, H); mask.fill(shape);
    /* the trees, a few px fatter than drawn, so the specks stop short of the branches instead of filling the gaps */
    woods = [];
    trees.forEach(function (cv) {
      var q = cv.getBoundingClientRect(), x = Math.max(0, Math.floor(q.left) - 4), y = Math.max(0, Math.floor(q.top) - 4);
      if (!cv.width || !q.width || q.bottom <= 0 || q.top >= H) return;
      [[0, 0], [-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(function (o) { mask.drawImage(cv, q.left + o[0], q.top + o[1], q.width, q.height); });
      woods.push([x, y, Math.min(W, Math.ceil(q.right) + 4) - x, Math.min(H, Math.ceil(q.bottom) + 4) - y]);
    });
    paint.mask(mask.canvas);
  }
  function outline(clear) {   /* every face, rule and line of text in one path: all wound one way, so it fills as their union */
    var g = shape = new Path2D(), rg = document.createRange();
    parts.forEach(function (p) {
      var el = p.el || p.n.parentElement;
      if (p.box && !p.open && home && clear) return;   /* the ink has gone: solid things on the homepage hide the field themselves */
      if (!el || el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
      if (p.n) { rg.selectNodeContents(p.n); var t = rg.getBoundingClientRect(); if (!t.width || t.bottom <= 0 || t.top >= H) return; }
      [].forEach.call((p.n ? rg : p.el).getClientRects(), function (q) {
        if (q.width < 1 || q.height < 1 || q.bottom <= 0 || q.top >= H) return;
        if (p.n) { var by = Math.max(1, (p.lh - q.height) / 2 + 0.5); g.rect(q.left - 4, q.top - by, q.width + 8, q.height + 2 * by); }   /* to the next line, so no crumbs of specks lie between lines */
        else if (p.box) { if (p.r && g.roundRect) g.roundRect(q.left - 1, q.top - 1, q.width + 2, q.height + 2, Math.min(p.r + 1, q.height / 2 + 1, q.width / 2 + 1)); else g.rect(q.left - 1, q.top - 1, q.width + 2, q.height + 2); }
        else {
          if (p.top) g.rect(q.left, q.top - 1, q.width, p.top + 2);
          if (p.bottom) g.rect(q.left, q.bottom - p.bottom - 1, q.width, p.bottom + 2);
          if (p.left) g.rect(q.left - 1, q.top, p.left + 2, q.height);
          if (p.right) g.rect(q.right - p.right - 1, q.top, p.right + 2, q.height);
        }
      });
    });
  }
  function cut(g, p) {
    if (!mask || p <= 0) return;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = Math.min(1, p);
    if (!paint.slow) g.drawImage(mask.canvas, 0, 0, W, H);
    else {   /* without a graphics card a picture the size of the screen is the dear bit: only the parts that hold trees */
      g.fill(shape);
      woods.forEach(function (r) { g.drawImage(mask.canvas, r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3]); });
    }
    g.restore();
  }
  /* the homepage's field cuts itself with this until its specks are back to normal. False once there is no more to do;
     until then, what to cut and how far, for a field drawn by the graphics card (g is a plain canvas, cut here). */
  function veil(g, now) {
    var t = now - freed, p = 1 - smooth((t - 2200) / 1400);
    if (t > 3600 || dropped) return false;
    refresh(now);
    if (g) cut(g, p);
    return { image: mask.canvas, made: cutAt, strength: p };
  }

  /* ---------- The run ---------- */

  function play() {
    if (running || over) return;
    running = true;
    safety = setTimeout(end, GIVE_UP + 2500);   /* whatever happens, the page is never left covered */
    var t0 = null, prev = null, set = 0;
    function frame(now) {
      if (over) return;
      try { draw(now); } catch (e) { end(); return; }
      if (!over) requestAnimationFrame(frame);
    }
    function draw(now) {
      if (t0 === null) { t0 = prev = now; }
      var dt = Math.min(50, now - prev); prev = now;
      if (!freed) {
        if (follow(now - t0, dt)) {
          if (!set) set = now;
          else if (!known) gather();   /* in the pause, so the frame in which the ink starts to go has less to do */
          if (now - set >= REST && now - t0 >= DRAWN) reveal(now);
        }
        if (!freed) { paint.draw({ t: -1, reach: reach, hue: 0, mine: 1, cut: 0 }); return; }
      }
      var t = now - freed, p = Math.min(1, t / fade), q = smooth(p);
      refresh(now);
      if (p < 1) { cover.style.opacity = 1 - q; logo.style.opacity = 1 - smooth(p * 2.4); }
      else if (cover.parentNode) { layer.removeChild(cover); if (home) layer.classList.add('bh-intro-under'); }
      /* What is on the page is cut out of the pattern before the ink is thin enough to see any of it. On the homepage the
         field's own specks lie in the page behind already, so here they turn their colour, then give way to those. */
      paint.draw({ t: t, reach: reach, hue: home ? smooth(p / 0.55) : q, mine: 1 - smooth((p - 0.55) / 0.45), cut: smooth(p / 0.35) });
      if (dropped) layer.lastChild.style.opacity = Math.max(0, 1 - (now - dropped) / 180);
      if (p >= 1 && (t > last || (dropped && now - dropped > 180))) end();
    }
    requestAnimationFrame(frame);
  }

  function hidden() { return document.hidden || document.prerendering; }
  function wake() {   /* a background tab or a prerendered page: play once it is seen */
    if (!layer || over || hidden() || running) return;
    layer.classList.remove('bh-intro-paused');
    play();
  }
  function build() {
    if (layer || over || !document.body) return;
    try { make(document.body); } catch (e) { end(); }   /* never leave the page covered */
  }
  function make(body) {
    layer = document.createElement('div');
    layer.className = 'bh-intro-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML =
      '<div class="bh-intro-cover"><svg class="bh-intro-mark" viewBox="-50 -50 100 100" focusable="false">' +
      '<g transform="scale(.7)" stroke-width="5"><circle class="bh-i-ring" r="64.3" transform="rotate(-90)"/>' +
      '<g transform="translate(-5.5 -14)"><circle class="bh-i-dot" cy="-28.45" r="6"/>' +
      '<path class="bh-i-jm" stroke-width="10" d="M-28 34V44A14 14 0 0 0 0 44V0A11 11 0 0 1 22 0V20M22 0A11 11 0 0 1 44 0V20"/>' +
      '</g></g></svg></div>';
    cover = layer.firstChild; logo = cover.firstChild;
    /* the strokes start undrawn: a dash as long as the stroke, pushed off by its own length */
    [['.bh-i-ring', 404.01], ['.bh-i-jm', 207.1]].forEach(function (s) {
      var el = layer.querySelector(s[0]), len = s[1];
      try { len = el.getTotalLength() || len; } catch (e) {}
      el.style.strokeDasharray = len + ' ' + (len + 1);
      el.style.strokeDashoffset = len;
    });
    if (hidden()) layer.classList.add('bh-intro-paused');
    body.insertBefore(layer, body.firstChild);
    doc.classList.add('bh-intro-in');
    /* the layer's own size, not the window's: a scroll bar takes some of the window */
    W = layer.clientWidth || window.innerWidth; H = layer.clientHeight || window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    paint = graphics() || plain();
    scatter(paint.most); paint.load(); paint.draw({ t: -1, reach: 0, hue: 0, mine: 1, cut: 0 });
    window.addEventListener('resize', fit);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('prerenderingchange', wake);
    if (!hidden()) play();
  }

  /* a cover that never got going (no <body> in time, a script error) is taken down; a hidden tab waits to be seen */
  setTimeout(function check() {
    if (over || running) return;
    if (layer && hidden()) { setTimeout(check, 2500); return; }
    end();
  }, 2500);
  if (document.body) build();
  else if (window.MutationObserver) {
    var mo = new MutationObserver(function () { if (document.body) { mo.disconnect(); build(); } });
    mo.observe(doc, { childList: true });
  }
  document.addEventListener('DOMContentLoaded', build);
})();

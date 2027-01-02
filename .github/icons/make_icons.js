// Regenerates every logo and icon from the colour tokens in shared.css, so the icons always follow the design.
// The site's own icons (favicon, home-screen icon, share image) wear the season's colours, like the pages do: the
// html[data-season] block in shared.css for today's date in London. Lyrical has no seasons, and the private brand
// files are kept for a long time, so those two use the base colours from :root.
// Half of all visits get the normal design (season.js), so every page points its own mark at assets/mark/<design>.svg,
// one for each season and "normal" for the base. The files above can only be one of them, and stay the season's.
// Runs automatically on GitHub (.github/workflows/icons.yml) whenever shared.css changes and on the first day of
// each season. Locally:
//   node .github/icons/make_icons.js .                         (site icons)
//   SEASON=spring node .github/icons/make_icons.js .           (as they will look in another season; "none" for base)
//   node .github/icons/make_icons.js . _not-for-repo/brand     (also the private brand files)
// Needs Node and Playwright (npm i playwright; npx playwright install chromium).
// Rule (Jio, 12 Dec 2026): backgrounds are always neutral (--bg paper, or --ink for dark variants);
// the accent (--lead, and its "-light" partner on ink) goes on the mark.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [site, brand] = process.argv.slice(2);
const css = fs.readFileSync(path.join(site, 'shared.css'), 'utf8');
const read = (block) => { const v = {}; for (const m of block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+)\s*:\s*([^;}]+)/g)) v[m[1]] = m[2].trim(); return v; };
const base = read(css.match(/:root\s*\{([\s\S]*?)\n\}/)[1]);
// The same dates as season.js: Met Office seasons, by the date in London.
const month = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', month: 'numeric' }).format(new Date());
const season = process.env.SEASON || ['winter', 'spring', 'summer', 'autumn'][Math.floor((month % 12) / 3)];
function palette(vars) {
  const get = (n) => { let v = vars[n]; for (let i = 0; i < 5 && v && v.startsWith('var('); i++) v = vars[v.slice(6, -1)]; if (!v) throw new Error('missing --' + n); return v; };
  return { paper: get('bg'), ink: get('ink'), teal: get('lead'), tealLight: get('lead-light'), muted: vars.muted || 'rgba(13,11,10,.66)' };
}
function seasonal(name) {
  const own = name === 'none' ? '' : (css.match(new RegExp('html\\[data-season="' + name + '"\\]\\s*\\{([^}]*)\\}')) || [])[1];
  if (own === undefined) throw new Error('shared.css has no colours for ' + name);
  return palette({ ...base, ...read(own) });
}
const T = palette(base), S = seasonal(season);
console.log('base', T, '\n' + season, S);
const LETTERS = '<circle cy="-28.45" r="6" stroke-width="5"/><path d="M-28 34V44A14 14 0 0 0 0 44V0A11 11 0 0 1 22 0V20M22 0A11 11 0 0 1 44 0V20"/>';
const head = (vb,w,h,c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}" role="img" aria-label="Jio Miguel Ong">\n  <!-- ${c} -->\n`;
const favicon = (rx=22, S=seasonal(season)) => head('0 0 100 100',100,100,`jm monogram: the j's stem rises into the m's first arch, a lens ring is its dot, and its bowl
       hooks left below the m, all inside a ring. Neutral ground, lead-colour strokes. Generated from shared.css by .github/icons/make_icons.js: do not edit by hand.
       Mark units: strokes 10, rings 5, arches radius 11.`)+
`  <rect width="100" height="100" rx="${rx}" fill="${S.paper}"/>
  <g transform="translate(50 50) scale(.7)" fill="none" stroke="${S.teal}" stroke-width="5">
    <circle r="64.3"/>
    <g transform="translate(-5.5 -14)">
      <circle cy="-28.45" r="6"/>
      <path d="M-28 34V44A14 14 0 0 0 0 44V0A11 11 0 0 1 22 0V20M22 0A11 11 0 0 1 44 0V20" stroke-width="10"/>
    </g>
  </g>
</svg>
`;
const brandSvgs = {
 'profile.svg': head('0 0 1024 1024',1024,1024,'Paper profile picture, teal letters, with the ring, sized to sit inside a circular crop. Letters as in assets/favicon.svg; (5.5, 14) is their centre in mark units.')+
  `  <rect width="1024" height="1024" fill="${T.paper}"/>\n  <g transform="translate(512 512) scale(6.44)" fill="none" stroke="${T.teal}" stroke-width="10">\n    <circle r="64.3" stroke-width="5"/>\n    <g transform="translate(-5.5 -14)">${LETTERS}</g>\n  </g>\n</svg>\n`,
 'profile-plain.svg': head('0 0 1024 1024',1024,1024,'Paper profile picture, teal letters, without the ring. Letters as in assets/favicon.svg; (5.5, 14) is their centre in mark units.')+
  `  <rect width="1024" height="1024" fill="${T.paper}"/>\n  <g transform="translate(512 512) scale(7.3)" fill="none" stroke="${T.teal}" stroke-width="10">\n    <g transform="translate(-5.5 -14)">${LETTERS}</g>\n  </g>\n</svg>\n`,
 'profile-plain-dark.svg': head('0 0 1024 1024',1024,1024,'Ink profile picture without the ring, letters in teal-light (teal on dark grounds). Letters as in assets/favicon.svg.')+
  `  <rect width="1024" height="1024" fill="${T.ink}"/>\n  <g transform="translate(512 512) scale(7.3)" fill="none" stroke="${T.tealLight}" stroke-width="10">\n    <g transform="translate(-5.5 -14)">${LETTERS}</g>\n  </g>\n</svg>\n`,
 'profile-seal.svg': head('0 0 1024 1024',1024,1024,'Seal: an ink disc on a transparent ground with the jm in teal-light. Letters as in assets/favicon.svg.')+
  `  <circle cx="512" cy="512" r="512" fill="${T.ink}"/>\n  <g transform="translate(512 512) scale(7.68)" fill="none" stroke="${T.tealLight}" stroke-width="10">\n    <g transform="translate(-5.5 -14)">${LETTERS}</g>\n  </g>\n</svg>\n`,
 'jm-mark.svg': head('-33 -37 82 100',82,100,'The jm on its own: no ring, no background. Teal on paper; teal-light on ink. Backgrounds are always neutral.')+
  `  <g fill="none" stroke="${T.teal}" stroke-width="10">${LETTERS}</g>\n</svg>\n`,
 'jm-c-line.svg': head('0 0 100 100',100,100,`Option C: closest to the hand sketch. A fine single line, the m's arches meeting at a point
       on the baseline, a small lens ring, and a thin encircling ring. Mark units: strokes 6, rings 3.5. Paper ground, teal strokes.`)+
  `  <rect width="100" height="100" rx="22" fill="${T.paper}"/>\n  <g transform="translate(50 50) scale(.755)" fill="none" stroke="${T.teal}" stroke-width="3.5">\n    <circle r="60.5"/>\n    <g transform="translate(-6 -15)" stroke-width="6">\n      <circle cy="-22" r="4.5" stroke-width="3.5"/>\n      <path d="M-26 30V44A13 13 0 0 0 0 44V6C0-16 20-16 22 22M22 22C24-16 44-16 44 6V22"/>\n    </g>\n  </g>\n</svg>\n`,
};
// Rule (Jio, 12 Dec 2026): backgrounds are always neutral (paper, or ink for dark variants); the accent is on the mark.
// Lyrical: opening quote marks joined by a beam, so they are two music notes as well (2 Jan 2027, in place of three
// centred lines, which read as an align button). On ink, because Lyrical's own screen is dark and the installed app
// opens on ink (background_color in the manifest). One path, one colour; it stays inside the maskable safe circle.
// rx=0 => full-bleed (maskable/apple).
const LYRICAL = 'M120 320V210A78 78 0 0 1 198 132H372A20 20 0 0 1 372 172H346A38 38 0 0 0 308 210V262A62 62 0 1 1 268 320V210A78 78 0 0 1 277.9 172H198A38 38 0 0 0 160 210V262A62 62 0 1 1 120 320Z';
const lyrical = (rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<rect width="512" height="512" rx="${rx}" fill="${T.ink}"/>
<path fill="${T.tealLight}" d="${LYRICAL}"/></svg>`;
// Lyrical's home-screen shortcuts (manifest.webmanifest): one glyph each, so they can be told apart (25 Dec 2026; all
// four used to show the app icon). The glyphs are the ones on Lyrical's own buttons, on its 24-unit grid. The ground is a
// circle, not the app icon's square: Android puts a shortcut's icon inside a white circle of its own, where a square
// showed as a faint box and left the glyph tiny (seen on Android 16).
const SHORTCUTS = {
  find: 'M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  any: 'M3 5h13v2H3zM3 10h13v2H3zM3 15h8v2H3zM18 10v7.2a2.8 2.8 0 1 0 2 2.68V12h2v-2z',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM11 7.5h2v4.1l3 1.8-1 1.7-4-2.4z',
  settings: 'M19.4 13a7.7 7.7 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.7 7.7 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.6h4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5zM13 15.4a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
};
const shortcut = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<circle cx="256" cy="256" r="256" fill="${T.ink}"/>
<path transform="translate(46 46) scale(17.5)" fill="${T.tealLight}" d="${d}"/></svg>`;
const fontCss = ['core','latin','latin-ext','latin-rest'].map(n=>`@font-face{font-family:B;src:url(data:font/woff2;base64,${fs.readFileSync(path.resolve(site,'assets/fonts/bricolage-grotesque-'+n+'.woff2')).toString('base64')});font-weight:200 800;font-stretch:75% 100%}`).join('');
const og = `<html><head><style>${fontCss}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:${S.paper};font-family:B;color:${S.ink};position:relative;overflow:hidden}
.m{position:absolute;left:96px;top:84px;width:120px;height:120px}
h1{position:absolute;left:90px;top:250px;font-size:96px;font-weight:600;letter-spacing:-.035em;line-height:1}
p{position:absolute;left:96px;top:374px;font-size:32px;color:${S.muted};letter-spacing:-.005em}
.b{position:absolute;left:0;right:0;bottom:0;height:100px;background:${S.ink};color:${S.paper};display:flex;justify-content:space-between;align-items:center;padding:0 96px;font-size:26px;font-weight:600}
</style></head><body><img class="m" src="data:image/svg+xml;base64,${Buffer.from(favicon()).toString('base64')}">
<h1>Jio Miguel Ong</h1><p>Product Owner, London. Politics graduate and communications officer.</p>
<div class="b"><span>jiomiguelong.uk</span><span>Product · Strategy · Communications</span></div></body></html>`;

function writeIco(pngs, out) { // PNG-in-ICO, sizes 16/32/48
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = 6 + 16 * pngs.length; const dir = [], data = [];
  for (const [size, buf] of pngs) { const e = Buffer.alloc(16); e[0] = size; e[1] = size; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8); e.writeUInt32LE(off, 12); off += buf.length; dir.push(e); data.push(buf); }
  fs.writeFileSync(out, Buffer.concat([head, ...dir, ...data]));
}
(async () => {
  fs.writeFileSync(path.join(site,'assets/favicon.svg'), favicon());
  fs.mkdirSync(path.join(site,'assets/mark'), { recursive: true });
  for (const n of ['winter','spring','summer','autumn']) fs.writeFileSync(path.join(site,'assets/mark',n+'.svg'), favicon(22, seasonal(n)));
  fs.writeFileSync(path.join(site,'assets/mark/normal.svg'), favicon(22, T));
  if (brand) for (const [n,s] of Object.entries(brandSvgs)) fs.writeFileSync(path.join(brand,n), s);
  const b = await chromium.launch(); const pg = await b.newPage();
  const shot = async (html, w, h, out, transparent=false) => {
    await pg.setViewportSize({width:w,height:h});
    await pg.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
    await pg.evaluate(()=>document.fonts.ready);
    await pg.screenshot({path:out, omitBackground:transparent, clip:{x:0,y:0,width:w,height:h}});
  };
  const svgAt = (svg,w,h) => svg.replace(/width="\d+" height="\d+"/, `width="${w}" height="${h}" style="display:block"`);
  await shot(svgAt(favicon(0),180,180),180,180,path.join(site,'assets/apple-touch-icon.png'));
  const fav = [];
  for (const s of [16,32,48]) { const f = path.join(require('os').tmpdir(), `fav-${s}.png`); await shot(svgAt(favicon(),s,s),s,s,f,true); fav.push([s, fs.readFileSync(f)]); }
  writeIco(fav, path.join(site,'favicon.ico'));
  fs.writeFileSync(path.join(site,'lyrical/icon.svg'), lyrical(112) + '\n');   // Lyrical's browser tab
  await shot(svgAt(lyrical(112),192,192),192,192,path.join(site,'lyrical/icon-192.png'),true);
  await shot(svgAt(lyrical(112),512,512),512,512,path.join(site,'lyrical/icon-512.png'),true);
  await shot(svgAt(lyrical(0),512,512),512,512,path.join(site,'lyrical/icon-maskable-512.png'));
  for (const [n, d] of Object.entries(SHORTCUTS)) await shot(svgAt(shortcut(d),192,192),192,192,path.join(site,`lyrical/shortcut-${n}.png`),true);
  await pg.setViewportSize({width:1200,height:630}); await pg.setContent(og); await pg.evaluate(()=>document.fonts.ready);
  await pg.waitForTimeout(300); await pg.screenshot({path:path.join(site,'og-image.png')});
  if (brand) {
  const pngs = { 'profile':1024, 'profile-plain':1024, 'profile-plain-dark':1024, 'profile-seal':1024 };
  for (const [n] of Object.entries(pngs)) for (const s of [1024,2048]) await shot(svgAt(brandSvgs[n+'.svg'],s,s),s,s,path.join(brand,`${n}-${s}.png`),n==='profile-seal');
  await shot(svgAt(brandSvgs['jm-mark.svg'],1640,2000),1640,2000,path.join(brand,'jm-mark-2000.png'),true);
  }
  await b.close();
})();

/* Lyrical: what it knows of Filipino (29 Dec 2026, Miguel: "fix the timings for filipino songs and translations and how they
   show up on special styles or dynamic lyrical styles"). Checked on the 119 songs of his OPM playlist. Words only: nothing
   here draws or fetches. Loaded before special.js and translate.js, which ask it four things:
   1. song(lines): is this song in Filipino?
   2. plain(line): the line with its contractions written out, for Google Translate.
   3. picture(word): the English word whose picture (word-icons.js) goes with a Filipino one.
   4. LEAD, TAIL, small(word): the small words, for where a phrase may break and which word may stand out. */
'use strict';
const Filipino = (() => {
  const set = (s) => new Set(s.split(/\s+/).filter(Boolean));
  const clean = (w) => String(w || '').toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/^[^\p{L}']+|[^\p{L}]+$/gu, '');

  /* ---------- 1. Is it Filipino? ---------- */
  // Words other languages don't share. They are 14 to 40% of the words of his Filipino songs, 5% of a Cebuano one, 0 to 1% of his English ones.
  const TELL = set(`ang ng mga ako ako'y ikaw ika'y ko mo hindi 'di kung lang nang iyong aking ating kong mong tayo tayo'y kita kahit
    wala walang bakit ba't naman natin namin siya sila ito nga pa'no paano sa'yo sayo sa'kin sakin sa'n saan alam gusto puso mahal lahat
    hanggang ngunit dahil lamang ngayon isang akin iyo yong 'yong 'wag wag huwag parang`);
  const songs = new WeakMap();   // a song's lines -> true or false
  function song(lines) {
    if (!lines || typeof lines !== 'object') return false;
    if (!songs.has(lines)) {
      const words = lines.flatMap((l) => (l.text || '').split(/\s+/)).map(clean).filter(Boolean);
      songs.set(lines, words.length > 0 && words.filter((w) => TELL.has(w)).length >= Math.max(3, words.length * 0.09));
    }
    return songs.get(lines);
  }
  const here = () => song(player.lyrics?.lines);   // the song on screen

  /* ---------- 2. For the translator ---------- */
  /* Songs drop letters, and Google reads what is left as a name or another word: "sa 'king puso" came back as "in 'king heart".
     Written out in full it knows them all. Also a few words it gets wrong, each as one it gets right (harana: "harem"). */
  const FULL = {
    "'di": 'hindi', "'yo": 'iyo', "'yo'y": 'iyo ay', "'yong": 'iyong', "'wag": 'huwag', "'ko": 'ako', "'to": 'ito', "'tong": 'itong', "'king": 'aking', "'kong": 'akong',
    "'pag": 'kapag', "'ting": 'ating', "'kin": 'akin', "'tin": 'atin', "'sang": 'isang', "'yon": 'iyon', "'yun": 'iyon', "'yan": 'iyan', "'yoko": 'ayoko', "'yokong": 'ayokong',
    "'pagkat": 'sapagkat', "'lam": 'alam', "'kaw": 'ikaw', "'kala": 'akala', "'sandal": 'isandal', "'sisigaw": 'isisigaw', "'pinagdarasal": 'ipinagdarasal', "'hahatid": 'ihahatid',
    "ba't": 'bakit', "sa'n": 'saan', "sa'n-sa'n": 'saan-saan', "pa'no": 'paano', "no'ng": 'noong', "nu'ng": 'noong', "no'n": 'noon', "na'ng": 'na ang', "pa'ng": 'pa ang', "ko'ng": 'ko ang', "ba'ng": 'ba ang',
    "mayro'n": 'mayroon', "mayro'ng": 'mayroong', "ano'ng": 'anong', "nasa'n": 'nasaan', "asa'n": 'nasaan', "gano'n": 'ganoon', "ganu'n": 'ganoon', "gan'to": 'ganito', "ga'no": 'gaano',
    "do'n": 'doon', "du'n": 'doon', "dal'wa": 'dalawa', "dalawa'y": 'dalawa ay', "tal'ga": 'talaga', "tal'gang": 'talagang', "t'wing": 'tuwing', "d'yan": 'diyan', "nar'yan": 'nariyan', "nand'yan": 'nandiyan', "and'yan": 'nandiyan',
    "nandyad'yan": 'nandiyan', "s'ya": 'siya', "s'yang": 'siyang', "s'ya'y": 'siya ay', "n'ya": 'niya', "n'yo": 'ninyo', "sa'yo": 'sa iyo', "sa'kin": 'sa akin', "mapasa'kin": 'maging akin', "mapapasa'kin": 'magiging akin', "mapasa'yo": 'maging iyo', "'tang": 'putang',
    kala: 'akala', harana: 'serenade', haranang: 'serenade na', tala: 'bituin', talang: 'bituing', dagitab: 'kislap', giliw: 'sinta',
  };
  const PHRASES = [[/kathang[ -]isip/gi, 'imahinasyon'], [/nakakaputang ina/gi, 'sobrang nakakainis'], [/(?:'di|hindi) ba't(?![\p{L}'])/giu, 'hindi ba']];
  function plain(line) {
    let text = line.replace(/[\u2018\u2019`]/g, "'");
    for (const [from, to] of PHRASES) text = text.replace(from, (m) => (/^'?\p{Lu}/u.test(m) ? to[0].toUpperCase() + to.slice(1) : to));
    return text.split(/(\s+)/).map((part) => {
      const [, before, word, after] = part.match(/^([^\p{L}']*)(.*?)([^\p{L}]*)$/su);
      const full = Object.hasOwn(FULL, word.toLowerCase()) ? FULL[word.toLowerCase()] : null;
      if (full === null) return part;
      return before + (/\p{Lu}/u.test(word.replace(/^'/, '')[0] || '') ? full[0].toUpperCase() + full.slice(1) : full) + after;
    }).join('');
  }

  /* ---------- 3. Pictures ---------- */
  // Filipino words by the English word whose picture they carry. Words with a second common meaning are left out (puno: tree, full).
  const PICTURES = {
    car: 'kotse sasakyan jeep jeepney dyip', city: 'lungsod siyudad bayan', building: 'gusali', house: 'bahay tahanan', store: 'tindahan', church: 'simbahan', hospital: 'ospital', bridge: 'tulay',
    road: 'daan kalsada kalye landas lansangan', island: 'isla pulo dalampasigan paraiso', mountain: 'bundok burol', plane: 'eroplano', fly: 'lipad lumipad lilipad lumilipad', train: 'tren', boat: 'bangka barko',
    sea: 'dagat alon ilog karagatan', drown: 'lunod nalunod nalulunod malunod lumulunod lumangoy', forest: 'gubat kagubatan', world: 'mundo daigdig', moon: 'buwan', night: 'gabi hatinggabi hating-gabi gabi-gabi magdamag',
    sun: 'araw', day: 'araw-araw', sunrise: 'liwayway bukang-liwayway takipsilim dapithapon', morning: 'umaga', star: 'bituin tala', wish: 'hiling hiniling hinihiling humiling bulalakaw', universe: 'kalawakan sansinukob planeta',
    fire: 'apoy', burn: 'nasusunog nag-aalab nagliliyab', rain: 'ulan bagyo umuulan', cloud: 'ulap alapaap', sky: 'langit himpapawid', cold: 'lamig malamig nilalamig', lightning: 'kidlat kulog', water: 'tubig', tears: 'luha',
    cry: 'iyak umiyak umiiyak iiyak lumuluha', umbrella: 'payong', flower: 'bulaklak', rose: 'rosas sampaguita', leaves: 'dahon', butterfly: 'paruparo paru-paro', bird: 'ibon', wings: 'pakpak', dog: 'aso', cat: 'pusa', horse: 'kabayo', fish: 'isda',
    heart: 'puso', love: 'mahal minahal minamahal mamahalin magmahal pag-ibig pagibig pagmamahal pagmamahalan ibigin iibigin iniibig umiibig umibig', heartbroken: 'sawi', broken: 'wasak nawasak durog nadurog basag',
    phone: 'telepono', call: 'tawag tumawag tatawag tinatawag', letter: 'liham sulat', say: 'sabi sinabi sabihin sasabihin sinasabi salita', picture: 'larawan litrato', television: 'telebisyon', radio: 'radyo',
    song: 'awit awitin kanta musika himig', sing: 'kumanta kakanta umawit aawit umaawit inaawit harana', guitar: 'gitara', microphone: 'mikropono', dance: 'sayaw sumayaw isayaw isasayaw sasayaw sumasayaw magsayaw nagsasayaw',
    wine: 'alak', drunk: 'lasing nalasing', drink: 'tagay', coffee: 'kape', birthday: 'kaarawan', crown: 'korona', king: 'hari', queen: 'reyna', diamond: 'diyamante brilyante', ring: 'singsing', money: 'pera salapi', rich: 'mayaman',
    gift: 'regalo handog', key: 'susi', lock: 'kandado', door: 'pinto pintuan', bed: 'kama higaan', sleep: 'tulog matulog natutulog natulog', clock: 'orasan relo', time: 'oras panahon minuto', light: 'ilaw liwanag', shoes: 'sapatos',
    run: 'takbo tumakbo tatakbo tumatakbo', shirt: 'damit', suitcase: 'maleta bagahe', leave: 'umalis aalis iniwan iiwan iiwanan lumisan', ghost: 'multo', skull: 'kalansay bungo', die: 'mamatay namatay patay kamatayan', bomb: 'bomba', bell: 'kampana',
    cigarette: 'sigarilyo yosi', smoke: 'usok', eye: 'mata', look: 'tingin tumingin tumitingin titingin nakatingin pagtingin titig nakatitig', see: 'makita nakita nakikita makikita', hear: 'dinig marinig naririnig narinig makinig pakinggan',
    mind: 'isip isipan iniisip naiisip isipin iisipin', goodbye: 'paalam', hand: 'kamay', hold: 'hawak hawakan', pray: 'dasal panalangin dalangin', god: 'diyos panginoon', lost: 'ligaw naligaw maliligaw nawala nawawala mawawala',
    find: 'hanap hahanapin hanapin hinahanap natagpuan matagpuan', smile: 'ngiti ngumiti nakangiti', happy: 'masaya saya ligaya maligaya', sad: 'malungkot lungkot lumbay kalungkutan', alone: 'mag-isa nag-iisa', baby: 'sinta giliw irog',
    you: 'ikaw', friends: 'kaibigan', people: 'tao',
  };
  const ENGLISH = new Map(Object.entries(PICTURES).flatMap(([en, words]) => words.split(' ').map((w) => [w, en])));
  // In a Filipino song these are 'king (my), 'sang (one), 'ring, and "along" is a wave only by its spelling.
  const NOT_ENGLISH = set('king sang ring along'), NOT_ROOTS = set('unang sayang');
  /* The English word to look a word's picture up by: null for a word that must not have one, undefined when it is not known here. */
  function picture(word) {
    const w = clean(word);
    if (NOT_ENGLISH.has(w.replace(/^'/, ''))) return null;
    if (w.startsWith("'")) return FULL[w] && ENGLISH.get(FULL[w]) || null;
    if (ENGLISH.has(w)) return ENGLISH.get(w);
    // "puso'y" (heart is), "puso't" (heart and), "pusong" and "buwang" (heart, moon, before another word)
    const root = w.replace(/'(y|t|ng|n)$/, '');
    if (root !== w) return ENGLISH.get(root);
    return w.endsWith('ng') && !NOT_ROOTS.has(w) ? ENGLISH.get(w.slice(0, -2)) || ENGLISH.get(w.slice(0, -1)) : undefined;
  }

  /* ---------- 4. Small words ---------- */
  // LEAD words belong to the word after them ("ang puso"), TAIL words to the one before ("puso ko"); a phrase breaks at neither.
  const LEAD = set(`ang ng sa mga ay at o si ni kay sina nina kina nang kung para pag kapag habang dahil kahit pero ngunit upang bawat tuwing may mayroong walang
    isang sang aking king ating ting iyong hindi di wag huwag hanggang parang tila sana'y kong mong nasa mas ba't`);
  const TAIL = set("ko mo ka na pa ba nga lang lamang din rin daw raw naman niya nila namin natin po muna man yo kin tin siya kita ako tayo kami sila to ito yan yon");
  const bareWord = (w) => clean(w).replace(/^'/, '');
  const small = (word) => { const w = bareWord(word); return [w, w.replace(/'[yt]$/, '')].some((x) => LEAD.has(x) || TAIL.has(x)); };
  return { song, here, plain, picture, small, leads: (w) => LEAD.has(bareWord(w)) || /'[yt]$/.test(clean(w)), trails: (w) => TAIL.has(bareWord(w)) };
})();

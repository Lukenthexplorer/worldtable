// "Design a look": builds a character's sprite out of parts. Loaded after guide/make.js. The drawing runs in workers that start when the designer opens.
// A finished look is an ordinary saved sprite (sprites/<id>) whose PNG also carries the choices, so it can be opened and changed again. The server needs nothing new.
const Looks = (() => {
  const L = LookParts, HERE = 'looks/', KEY = 'look';
  const d = document.createElement('dialog'); d.id = 'looks'; d.setAttribute('aria-label', 'Design a look'); document.body.append(d);
  const q = s => d.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)');
  let st = null, roster = null;

  /* ---------- drawing, in workers ---------- */
  let pool = null, jobs = [], count = 0; const open_ = new Map();
  function workers() { return pool ||= Array.from({length: Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1))}, () => { const w = new Worker(HERE + 'looks-worker.js'); w.free = true; w.onmessage = e => { const j = open_.get(e.data.n); open_.delete(e.data.n); w.free = true; next(); j && (e.data.bad ? j.no(Error(e.data.bad)) : j.ok(e.data)); }; w.onerror = e => { e.preventDefault(); w.dead = true; for (const [n, j] of open_) if (j.w == w) { open_.delete(n); j.no(Error('worker')); } if (pool.every(w => w.dead)) { for (const j of jobs.splice(0)) j.no(Error('worker')); failed(); } }; return w; }); }
  function next() { for (const w of workers()) if (w.free && !w.dead && jobs.length) { let b = 0; for (let i = 1; i < jobs.length; i++) if (jobs[i].rank < jobs[b].rank) b = i; const j = jobs.splice(b, 1)[0]; j.w = w; w.free = false; open_.set(j.m.n, j); w.postMessage(j.m); } }
  const ask = (m, rank, tag) => new Promise((ok, no) => { m.n = ++count; jobs.push({m, rank, tag, ok, no}); next(); });
  const drop = tag => { for (const j of jobs.filter(j => j.tag == tag)) { jobs.splice(jobs.indexOf(j), 1); j.no(Error('old')); } };
  const picture = r => { const c = document.createElement('canvas'); c.width = c.height = r.size; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data), r.size, r.size), 0, 0); c.foot = r.foot; c.tall = r.tall; return c; };
  const people = async () => roster ||= new Map((await ask({roster: 1}, 0)).roster);
  function failed() { const e = q('#lk-msg'); if (e) { e.hidden = false; e.textContent = 'The pictures didn’t load. Check your connection, then close this and open it again.'; } }

  /* ---------- the choices inside a PNG ---------- */
  const TABLE = Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const chunk = (t, b) => { const o = new Uint8Array(b.length + 12), v = new DataView(o.buffer); v.setUint32(0, b.length); for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i); o.set(b, 8); let x = ~0; for (let i = 4; i < b.length + 8; i++) x = TABLE[(x ^ o[i]) & 255] ^ (x >>> 8); v.setUint32(b.length + 8, ~x >>> 0); return o; };
  const note = o => chunk('tEXt', new TextEncoder().encode(KEY + '\0' + JSON.stringify(o)));
  function read(png) {
    try { const b = Uint8Array.from(atob(png.slice(22)), c => c.charCodeAt(0)), v = new DataView(b.buffer); for (let i = 8; i < b.length - 12;) { const n = v.getUint32(i), t = String.fromCharCode(...b.subarray(i + 4, i + 8)); if (t == 'IDAT') return null; if (t == 'tEXt') { const s = new TextDecoder().decode(b.subarray(i + 8, i + 8 + n)); if (s.startsWith(KEY + '\0')) return L.clean(JSON.parse(s.slice(KEY.length + 1))); } i += n + 12; } } catch { } return null;
  }
  // all 32 pictures as one PNG with its own colour table; past 255 colours the rarest ones become their nearest neighbour
  async function sheetPng(o) {
    const R = L.ready(o), got = await Promise.all(Array.from({length: 32}, (_, i) => ask({o: R, dir: i >> 3, col: i % 8}, 1, 'sheet'))), z = got[0].size, W = z * 8, H = z * 4, px = new Uint32Array(W * H);
    got.forEach((r, i) => { const s = new Uint32Array(r.data), X = i % 8 * z, Y = (i >> 3) * z; for (let y = 0; y < z; y++) px.set(s.subarray(y * z, y * z + z), (Y + y) * W + X); });
    const n = new Map(); for (let i = 0; i < px.length; i++) { if (!(px[i] >>> 24)) px[i] = 0; else n.set(px[i], (n.get(px[i]) || 0) + 1); }
    const by = [...n].sort((a, b) => b[1] - a[1]).map(a => a[0]), keep = by.slice(0, 255), at = new Map([[0, 0], ...keep.map((c, i) => [c, i + 1])]);
    for (const c of by.slice(255)) { let best = 0, far = 1e9; keep.forEach((k, i) => { let s = 0; for (const h of [0, 8, 16, 24]) s += ((c >>> h & 255) - (k >>> h & 255)) ** 2; if (s < far) { far = s; best = i + 1; } }); at.set(c, best); }
    const pal = [0, ...keep], rows = new Uint8Array((W + 1) * H); for (let i = 0; i < px.length; i++) rows[(i / W | 0) * (W + 1) + 1 + i % W] = at.get(px[i]);
    const zip = window.CompressionStream ? new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()) : stored(rows), hd = new Uint8Array(13), hv = new DataView(hd.buffer); hv.setUint32(0, W); hv.setUint32(4, H); hd[8] = 8; hd[9] = 3;
    const file = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('PLTE', new Uint8Array(pal.flatMap(v => [v & 255, v >>> 8 & 255, v >>> 16 & 255]))), chunk('tRNS', new Uint8Array(pal.map(v => v >>> 24))), note(o), chunk('IDAT', zip), chunk('IEND', new Uint8Array())]);
    const png = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.replace(/^data:[^,]*/, 'data:image/png;base64')); f.onerror = no; f.readAsDataURL(file); }); if (png.length > 200000) throw Error('big'); return png;
  }
  const stored = () => { throw Error('old browser'); };

  /* ---------- which look a character has ---------- */
  const PLAIN = {race: 'human', skin: '#c98d62', hair: 'short', hairc: '#5a3a24', outfit: 'tunic', c1: '#3f7060', c2: '#c9b27a', c3: '#4b4453', boots: '#4a3428'};
  async function recipe(key) { key = String(key || ''); if (key.startsWith('my:')) { const s = get('sprites', key.slice(3)); return s && read(s.png); } if (key.startsWith('s:')) { const o = (await people()).get(key.slice(2)); return o ? L.modern(o) : null; } return null; }
  // the same saved sprite is used again only if it is a look, belongs to this person and nobody else wears it
  function sameSprite(key, char) { key = String(key || ''); if (!key.startsWith('my:')) return ''; const s = get('sprites', key.slice(3)); return s && s.mine !== false && read(s.png) && !all('chars').some(c => c.id != char && c.sprite == key) ? s.id : ''; }

  /* ---------- the preview ---------- */
  const looks = () => JSON.stringify(st.o);
  function shot(dir, col, rank) { const k = dir + ',' + col, me = st, v = st.v; if (st.pics.has(k)) return st.pics.get(k); st.pics.set(k, null); ask({o: L.ready(st.o), dir, col}, rank, 'see').then(r => { if (st == me && v == me.v) me.pics.set(k, picture(r)); }).catch(() => { }); return null; }
  const COLS = {stand: [0], walk: [0, 1, 2, 3], fight: [4, 5, 6, 0]};
  let last = 0, faceSoon;
  function portrait() { clearTimeout(faceSoon); faceSoon = setTimeout(() => { if (!st) return; const me = st, v = st.v; drop('face'); ask({o: L.ready({mouth: 'flat', ...st.o}), face: 128}, 1, 'face').then(r => { const c = q('#lk-face'); if (st != me || me.v != v || !c) return; c.hidden = false; c.getContext('2d').clearRect(0, 0, 128, 128); c.getContext('2d').drawImage(picture(r), 0, 0); }).catch(() => { }); }, 60); }
  const face = async (o, z) => picture(await ask({o: L.ready(L.clean(o)), face: z}, 3, 'portrait'));
  function loop(t) {
    if (!d.open || !st) return; requestAnimationFrame(loop); if (t - last < 60) return; last = t;
    const cs = COLS[st.does], i = still.matches && st.does == 'walk' ? 0 : Math.floor(t / (st.does == 'fight' ? 230 : 150)) % cs.length; let f = shot(st.dir, cs[i], 0); for (const c of cs) shot(st.dir, c, 0); f ||= st.shown; if (!f) return; st.shown = f;
    const c = q('#lk-see'), z = 96, off = f.width / 2 - 48, y = f.width - f.foot; c.width = z; c.height = 96; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = '#33291f'; g.beginPath(); g.ellipse(58, 82, 32, 10, 0, 0, 7); g.fill(); g.drawImage(f, 10 - off, 82 - y);
  }

  /* ---------- the little pictures ---------- */
  const thumbs = new Map(), VIEW = {face: [0, 0, 32], head: [0, 0, 46], bust: [0, 0, 58], body: [0, 0, 84], side: [1, 1, 84], back: [3, 0, 84], swing: [1, 5, 96]};
  function crop(p, at) { const n = VIEW[at][2], c = document.createElement('canvas'); c.width = c.height = n; const base = p.width - p.foot, hy = base - 43 * p.tall, y = at == 'face' ? hy - 14 : at == 'head' ? hy - 24 : at == 'bust' ? hy - 24 : base - n + (at == 'swing' ? 16 : 9); c.getContext('2d').drawImage(p, p.width / 2 - n / 2 - (at == 'swing' ? 12 : 0), y, n, n, 0, 0, n, n); return c; }
  // a new kind brings its usual skin along, unless someone picked a special one
  const SKIN = {orc: '#7d9a5a', goblin: '#7d9a5a', troll: '#5f8f7a', ogre: '#c9a27a', tiefling: '#b0584c', dragonborn: '#d8a23c', lizard: '#5f8f7a', goliath: '#9aa4ae', keim: '#8a7a80', zombie: '#8a9a7a'}, usual = c => !c || Object.values(SKIN).includes(c) || L.P.skin.slice(0, 8).includes(c);
  const kind = (o, race) => L.clean({...o, race, skin: usual(o.skin) ? SKIN[race] || (Object.values(SKIN).includes(o.skin) ? '#c98d62' : o.skin) : o.skin});
  const tryOn = (g, v) => { if (g.k == 'race') return kind(st.o, v); const o = {...st.o, [g.k]: v}; if (v === '') delete o[g.k]; if (g.k == 'shield' && v && o.item == 'bow') delete o.item; if (g.k == 'capek' && v) o.cape ||= '#8c2f34'; return L.clean(o); };
  function fill() {
    drop('thumb'); const me = st, tiles = [...d.querySelectorAll('canvas[data-g]')]; if (!tiles.length) return; const box = q('#lk-page').getBoundingClientRect();
    for (const c of tiles) { const g = L.GROUPS.find(g => g.k == c.dataset.g), v = g.all[c.dataset.i][0], at = g.at, r = c.getBoundingClientRect(), key = at + JSON.stringify(tryOn(g, v)); const put = p => { if (!c.isConnected) return; c.width = c.height = p.width; c.getContext('2d').drawImage(p, 0, 0); };
      if (thumbs.has(key)) { put(thumbs.get(key)); continue; } const far = Math.max(0, r.top - box.bottom, box.top - r.bottom);
      ask({o: L.ready(tryOn(g, v)), dir: VIEW[at][0], col: VIEW[at][1], fast: 1}, 2 + far / 100, 'thumb').then(r => { const p = crop(picture(r), at); if (thumbs.size > 900) thumbs.clear(); thumbs.set(key, p); if (st == me) put(p); }).catch(() => { }); }
  }
  function ideas() { drop('idea'); const me = st; for (const c of d.querySelectorAll('canvas[data-idea]')) { const o = st.six[c.dataset.idea], key = 'idea' + JSON.stringify(o), put = p => { c.width = c.height = p.width; c.getContext('2d').drawImage(p, 0, 0); }; if (thumbs.has(key)) { put(thumbs.get(key)); continue; } ask({o: L.ready(o), dir: 0, col: 0, fast: 1}, 1, 'idea').then(r => { const p = crop(picture(r), 'body'); thumbs.set(key, p); if (st == me && c.isConnected) put(p); }).catch(() => { }); } }
  let later; const fillSoon = ms => { clearTimeout(later); later = setTimeout(() => d.open && fill(), ms); };

  /* ---------- the page ---------- */
  const on = g => String(st.o[g.k] ?? (g.all[0][0] === '' ? '' : g.k == 'hair' ? 'none' : g.all[0][0]));
  const shows = (g, c) => { const k = c[0], v = st.o[g.k]; if (c[3]) return c[3](st.o); if (['race', 'eyek', 'brow', 'outfit', 'bootk', 'mouth'].includes(g.k)) return k != 'lipc' || v; if (k == 'hornc' || k == 'tailc') return v && v != 'none' || ['tiefling', 'dragonborn'].includes(st.o.race); if (g.k == 'belt') return v && v != 'none'; return v && v != 'none'; };
  const FREE = new Set(['iris', 'iris2', 'eyes', 'streak', 'browc', 'beardc', 'petc', 'tailc', 'hornc', 'fur', 'sc', 'sc2', 'lipc']); // may be left to the drawing
  const colour = ([k, t, pal]) => { const v = st.o[k] || '', l = L.P[pal]; return html`<div class="lk-col" role="group" aria-label="${t}"><b>${t}</b><div>${FREE.has(k) ? html`<button type="button" class="lk-auto" data-lk="col" data-k="${k}" data-v="" aria-pressed="${!v}">${['iris2', 'streak', 'eyes'].includes(k) ? 'None' : 'Auto'}</button>` : ''}${l.map((c, i) => html`<button type="button" data-lk="col" data-k="${k}" data-v="${c}" aria-pressed="${v == c}" aria-label="${t} ${i + 1}" style="--c:${c}"></button>`)}<label class="lk-any" title="Any color"><input type="color" data-k="${k}" value="${v || l[0]}" aria-label="${t}, any color"><span>Any</span></label></div></div>`; };
  // only the usual choices show at first; the rest is one press away
  const FIRST = {race: 'human elf dwarf orc keim halfling', hair: 'short parted curly afro long ponytail braids none', outfit: 'shirt tunic leather chain plate coat robe dress', item: ' sword axe dagger bow spear staff hammer', hat: ' hood cap bandana helm crown wizard feathers'}, FEW = 8;
  const some = g => { const l = g.all.map((a, i) => [a, i]); if (st.more.has(g.k) || g.all.length <= FEW + 2) return l; const f = FIRST[g.k]?.split(' '), first = f ? f.map(v => l.find(x => String(x[0][0]) === v)).filter(Boolean) : l.slice(0, FEW), cur = l.find(x => String(x[0][0]) === on(g)); return cur && !first.includes(cur) ? [...first.slice(0, -1), cur] : first; };
  const weapon = () => { const n = st.weapon; return n && WEAR[n] ? html`<button type="button" class="lk-mine" data-lk="mine">Carry my ${n.toLowerCase()}</button>` : ''; };
  const group = g => g.when && !g.when(st.o) ? '' : html`<section><h3>${g.t}</h3>${g.tip ? html`<p class="tip">${g.tip}</p>` : ''}<div class="lk-tiles ${g.at}" role="group" aria-label="${g.t}">${some(g).map(([[v, n], i]) => html`<button type="button" data-lk="pick" data-k="${g.k}" data-v="${i}" aria-pressed="${on(g) === String(v)}"><canvas width="48" height="48" data-g="${g.k}" data-i="${i}" aria-hidden="true"></canvas><span>${n}</span></button>`)}</div>${st.more.has(g.k) || g.all.length <= FEW + 2 ? '' : html`<button type="button" class="quiet lk-more" data-lk="more" data-v="${g.k}">Show all ${g.all.length}</button>`}${g.k == 'item' ? weapon() : ''}${(g.c || []).filter(c => shows(g, c) && (st.full || !['streak', 'c2', 'c3'].includes(c[0]))).map(colour)}</section>`;
  const byKey = k => L.GROUPS.find(g => g.k == k);
  const SIMPLE = () => html`<section><h3>Pick someone you like</h3><div class="lk-tiles lk-six" role="group" aria-label="Ideas">${st.six.map((o, i) => html`<button type="button" data-lk="six" data-v="${i}" aria-pressed="${JSON.stringify(o) == looks()}" aria-label="Idea ${i + 1}"><canvas width="84" height="84" data-idea="${i}" aria-hidden="true"></canvas></button>`)}</div><button type="button" data-lk="others">Show me six others</button></section><section><h3>Make it yours</h3><p class="tip">Change as much or as little as you want.</p>${colour(['skin', 'Skin', 'skin'])}</section>${['hair', 'outfit', 'item'].map(k => group(byKey(k)))}<section class="lk-all"><button type="button" data-lk="full">Change every detail</button><p class="tip">Faces, scars, hats, capes, pets and much more.</p></section>`;
  const START = () => html`<section><h3>Start from someone</h3><p class="tip">Pick a ready-made person, then change anything about them.</p><div class="lk-tiles ready">${PACK.folk.filter(s => s.k == 'person').map(s => html`<button type="button" data-lk="from" data-v="${s.id}">${spr('s:' + s.id, 'lg')}<span>${packName(s.id)}</span></button>`)}</div></section>`;
  function page(top) { const p = q('#lk-page'), y = p.scrollTop, had = new Map([...p.querySelectorAll('canvas[data-g]')].map(c => [c.dataset.g + c.dataset.i, c])); p.innerHTML = st.tab == 'simple' ? SIMPLE() : st.tab == 'start' ? START() : html`${L.PAGES.find(x => x[0] == st.tab)[2].map(group)}`; for (const c of p.querySelectorAll('canvas[data-g]')) { const o = had.get(c.dataset.g + c.dataset.i); if (o) { c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0); } } p.scrollTop = top ? 0 : y; for (const b of d.querySelectorAll('[role=tab]')) { b.setAttribute('aria-selected', b.dataset.v == st.tab); b.tabIndex = b.dataset.v == st.tab ? 0 : -1; } if (st.tab == 'start') paintSprites(p); else fill(); if (st.tab == 'simple') ideas(); bar(); }
  function bar() { q('[data-lk=undo]').disabled = !st.past.length; for (const b of d.querySelectorAll('[data-lk=does]')) b.setAttribute('aria-pressed', b.dataset.v == st.does); q('.lk-tabs').hidden = !st.full; q('[data-lk=luck]').hidden = !st.full; q('[data-lk=mix]').hidden = !st.full || ['start', 'simple'].includes(st.tab); }
  function frame() {
    d.innerHTML = html`<div class="dh"><div><h2 tabindex="-1">Design ${st.name ? html`${st.name}’s look` : 'your look'}</h2><small>Looks never change your numbers, so pick what you like.</small></div><button type="button" class="x" data-lk="close" aria-label="Close without saving">✕</button></div>
    <div class="lk-body"><div class="lk-left"><div class="lk-stage"><canvas id="lk-face" width="128" height="128" hidden aria-hidden="true"></canvas><canvas id="lk-see" width="96" height="96" role="img" aria-label="How the character looks now"></canvas><button type="button" data-lk="turn" data-v="-1" aria-label="Turn left">↺</button><button type="button" data-lk="turn" data-v="1" aria-label="Turn right">↻</button></div>
      <div class="row seg" role="group" aria-label="What they do">${[['stand', 'Stand'], ['walk', 'Walk'], ['fight', 'Fight']].map(([v, t]) => html`<button type="button" data-lk="does" data-v="${v}">${t}</button>`)}</div>
      <div class="row lk-tools"><button type="button" data-lk="luck">Surprise me</button><button type="button" data-lk="mix">Shuffle this page</button><button type="button" data-lk="undo">Undo</button></div></div>
    <div class="lk-right"><div class="lk-tabs" role="tablist" aria-label="Parts">${[['simple', 'Simple'], ['start', 'Ready-made'], ...L.PAGES].map(p => html`<button type="button" role="tab" id="lk-t-${p[0]}" aria-controls="lk-page" data-lk="tab" data-v="${p[0]}">${p[1]}</button>`)}</div><div id="lk-page" role="tabpanel" tabindex="-1"></div></div></div>
    <p id="lk-msg" class="tip" role="status" hidden></p><div class="gfoot"><button type="button" data-lk="close">Cancel</button><button type="button" class="main" data-lk="save">Use this look</button></div>`; page(1); portrait();
  }
  function set(o, whole) { const now = L.clean(o); if (JSON.stringify(now) == looks()) return; st.past.push(st.o); if (st.past.length > 60) st.past.shift(); fresh(now); page(whole); }
  function fresh(o) { st.o = o; st.v++; st.pics = new Map(); drop('see'); portrait(); }

  /* ---------- chance ---------- */
  const any = l => l[Math.floor(Math.random() * l.length)], maybe = p => Math.random() < p;
  function shuffle(o, tab) {
    const g = L.PAGES.find(p => p[0] == tab)[2], keepKind = tab == 'body', n = {...o}; for (const x of g) { if (keepKind && x.k == 'race') continue; const odd = x.all[0][0] === '' && !['tall', 'build', 'eyek', 'brow', 'mouth', 'nosek'].includes(x.k); if (odd && !maybe({beard: .35, item: .85, shield: .3, off: .25, hat: .4, capek: .35, pattern: .3, tat: .2, scars: .25, facek: .2, horns: .08, tails: .06, ears: .1, metal: .2, pet: .15}[x.k] ?? .35)) delete n[x.k]; else n[x.k] = any(x.all.filter(a => !(x.k == 'eyek' && a[0] == 'closed') && !(x.k == 'back' && /wings/.test(a[0]) && maybe(.8))))[0]; for (const [k, , pal] of x.c || []) { if (FREE.has(k) && k != 'iris') { delete n[k]; if (['sc', 'petc'].includes(k) && maybe(.5)) n[k] = any(L.P[pal]); } else n[k] = k == 'skin' && ['human', 'elf', 'dwarf', 'halfling', 'gnome', 'goliath', 'child'].includes(n.race || 'human') ? any(L.P.skin.slice(0, 8)) : any(L.P[pal]); } } return n;
  }
  const luck = () => { let o = {race: st.o.race || 'human', skin: st.o.skin}; for (const p of ['body', 'face', 'hair', 'clothes', 'extras', 'weapons']) o = shuffle(o, p); if (maybe(.8)) { delete o.facek; delete o.tails; delete o.horns; delete o.ears; } if (maybe(.5)) o.hairc = any(L.P.hair.slice(0, 10)); return o; };

  // six people worth playing: clothes and weapons from the ready-made heroes, in colours that go together
  const PALS = [['#4f6b42', '#c9b27a', '#4a3428'], ['#6a2434', '#d9a441', '#2a2632'], ['#3f4fa0', '#c9b27a', '#4b4453'], ['#2f7a8a', '#f0ead8', '#4a3428'], ['#6b4630', '#c9b27a', '#4b4453'], ['#4b4453', '#a83a3a', '#2a2632'], ['#d07a2c', '#f0ead8', '#6b4630'], ['#6a4a8a', '#d9a441', '#2a2632'], ['#f0ead8', '#3f7fc0', '#4b4453'], ['#3f7060', '#d07a2c', '#4a3428']];
  const HEROES = {Fighter: 'fighter-m fighter-f paladin-m swashbuckler marine soldier-isteros', Rogue: 'rogue-m rogue-f ranger-m bard-m swashbuckler', Barbarian: 'barbarian-m barbarian-f orc-hero settler-m keim-hunter', Monk: 'monk-m monk-f sailor-f elf-blade', Bard: 'bard-m bard-f', Cleric: 'cleric-m cleric-f', Druid: 'druid-m druid-f', Paladin: 'paladin-m paladin-f', Ranger: 'ranger-m ranger-f', Sorcerer: 'sorcerer-m sorcerer-f', Warlock: 'warlock-m warlock-f', Wizard: 'wizard-m wizard-f'};
  const WEAR = {Greatsword: 'greatsword', Longsword: 'sword', Shortsword: 'sword', Rapier: 'rapier', Scimitar: 'scimitar', Dagger: 'dagger', Battleaxe: 'axe', Handaxe: 'axe', Greataxe: 'greataxe', Warhammer: 'hammer', 'Light Hammer': 'hammer', Maul: 'hammer', Mace: 'mace', Morningstar: 'mace', Flail: 'flail', Club: 'club', Greatclub: 'club', Spear: 'spear', Javelin: 'spear', Pike: 'spear', Lance: 'spear', Halberd: 'halberd', Glaive: 'halberd', Trident: 'trident', Quarterstaff: 'staff', Shortbow: 'bow', Longbow: 'bow', 'Light Crossbow': 'crossbow', 'Heavy Crossbow': 'crossbow', 'Hand Crossbow': 'crossbow', Musket: 'musket', Pistol: 'musket', Whip: 'whip', 'War Pick': 'warpick'};
  const some6 = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function six() {
    const ids = (HEROES[st.cls] || Object.values(HEROES).join(' ')).split(' '), race = st.o.race || 'human', pals = some6(PALS), base = some6(ids), h = some6(['short', 'parted', 'curly', 'afro', 'long', 'ponytail', 'braids', 'wavy', 'bob', 'bun', 'spiky', 'dreads', 'topknot', 'sidebraid', 'slick']), skins = some6(L.P.skin.slice(0, 8)), hc = some6(L.P.hair.slice(0, 9));
    return Array.from({length: 6}, (_, i) => { const o = L.modern(roster?.get(base[i % base.length]) || PLAIN), p = pals[i]; for (const k of ['race', 'fur', 'beard', 'beardc', 'eyes', 'ears', 'horns', 'tails']) delete o[k]; if (o.hat && (i % 3 || /hood|helm|plume|winged/.test(o.hat))) { delete o.hat; delete o.hatc; delete o.hat2; } Object.assign(o, {skin: skins[i], hair: h[i], hairc: hc[i], iris: any(L.P.eye.slice(0, 7)), c1: o.outfit == 'plate' ? o.c1 : p[0], c2: p[1], c3: p[2], mouth: any(['smile', 'flat', 'smirk'])}); if (i % 3 == 1) o.beard = any(['short', 'full', 'goatee', 'stubble', 'moustache']); if (o.shield) o.sc = p[0]; if (o.cape) o.cape = p[0]; const w = WEAR[st.weapon]; if (w) { o.item = w; if (/great|bow|hammer|spear|staff|halberd/.test(w)) delete o.shield; delete o.off; } return kind(o, race); });
  }

  /* ---------- clicks ---------- */
  const DO = {
    close() { d.close(); }, tab(v) { st.tab = v; if (v == 'simple') st.full = false; page(1); }, more(v) { st.more.add(v); page(); q(`[data-lk=pick][data-k="${v}"]`)?.focus({preventScroll: true}); }, full() { st.full = true; st.tab = 'face'; page(1); q('#lk-t-face').focus({preventScroll: true}); },
    six(v) { st.dir = 0; set(st.six[v]); q(`[data-lk=six][data-v="${v}"]`)?.focus({preventScroll: true}); }, others() { st.six = six(); page(); q('[data-lk=others]').focus({preventScroll: true}); }, mine() { const o = {...st.o, item: WEAR[st.weapon]}; if (o.item == 'bow') delete o.shield; delete o.off; set(o); }, does(v) { st.does = v; bar(); }, turn(v) { const r = [0, 1, 3, 2]; st.dir = r[(r.indexOf(st.dir) + +v + 4) % 4]; },
    pick(v, b) { const g = L.GROUPS.find(g => g.k == b.dataset.k), i = b.dataset.v; set(tryOn(g, g.all[i][0])); if (g.at == 'back') st.dir = st.o[g.k] ? 3 : 0; else if (['face', 'head', 'bust', 'body'].includes(g.at)) st.dir = 0; q(`[data-lk=pick][data-k="${g.k}"][data-v="${i}"]`)?.focus({preventScroll: true}); },
    col(v, b) { const o = {...st.o, [b.dataset.k]: v}; if (!v) delete o[b.dataset.k]; if (b.dataset.k == 'iris' && v) delete o.eyes; set(o); q(`[data-lk=col][data-k="${b.dataset.k}"][data-v="${v}"]`)?.focus({preventScroll: true}); },
    async from(v) { const me = st, o = await recipe('s:' + v).catch(() => null); if (o && st == me) { set(o, 1); page(1); } }, luck() { set(luck()); }, mix() { set(shuffle(st.o, st.tab)); }, undo() { const o = st.past.pop(); if (o) { fresh(o); page(); } },
    async save(_, b) {
      if (st.busy) return; const me = st; me.busy = true; b.disabled = true; b.textContent = 'Saving…'; drop('thumb'); drop('see'); const say = t => { const e = q('#lk-msg'); e.hidden = !t; e.textContent = t; }; say('');
      try {
        if (S.state != 'ready') throw Error('closed'); const png = await sheetPng(me.o); if (st != me || !d.open) return; const id = sameSprite(me.key, me.char) || newId(), old = get('sprites', id);
        if (!old && isPlayer() && all('sprites').filter(s => s.mine).length >= 12) throw Error('full');
        const c = me.char && ch(me.char), {id: _i, by: _b, ...was} = old || {}; S.commit([{col: 'sprites', id, doc: {...was, name: (me.name || c?.name || 'My character').slice(0, 60), png, ...(isPlayer() ? {mine: true} : {})}}, ...(c && c.sprite != 'my:' + id ? [{col: 'chars', id: me.char, doc: {...c, sprite: 'my:' + id}}] : [])]);
        d.close(); if (me.done) me.done('my:' + id, me.o); else toast(`${c?.name || 'Your character'} has a new look.`, 1);
      } catch (e) { console.warn(e); if (st == me && d.open) { say({full: 'You already have 12 sprites. Delete one under Sprites, then save again.', big: 'This look is too detailed to save. Take off a few things and try again.', closed: 'The saved world isn’t open, so this can’t be saved right now.', 'old browser': 'This browser is too old to save a look. Try another one.'}[e.message] || 'The look wasn’t saved. Try again.'); page(); } }
      finally { me.busy = false; if (b.isConnected) { b.disabled = false; b.textContent = 'Use this look'; } }
    }
  };
  d.addEventListener('click', e => { const b = e.target.closest('[data-lk]'); if (b && !b.disabled && st) DO[b.dataset.lk](b.dataset.v, b); });
  d.addEventListener('input', e => { if (e.target.type != 'color' || !st) return; const o = L.clean({...st.o, [e.target.dataset.k]: e.target.value}); if (!st.picking) { st.past.push(st.o); st.picking = 1; } fresh(o); fillSoon(300); });
  d.addEventListener('change', e => { if (e.target.type == 'color' && st) { st.picking = 0; page(); } });
  d.addEventListener('keydown', e => { if (e.target.getAttribute?.('role') != 'tab' || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); const t = [...d.querySelectorAll('[role=tab]')], n = t[(t.indexOf(e.target) + (e.key == 'ArrowRight' ? 1 : -1) + t.length) % t.length]; DO.tab(n.dataset.v); n.focus(); });
  d.addEventListener('close', () => { drop('thumb'); drop('see'); drop('sheet'); drop('idea'); clearTimeout(later); st = null; });
  // {char} an existing character, or {key, name, done(key, choices)} for one that isn't saved yet
  async function open({char = '', key = '', name = '', race = '', cls = '', weapon: carry = '', done} = {}) {
    if (d.open) return; const c = char && ch(char); key = key || c?.sprite || ''; st = {o: L.clean(PLAIN), v: 0, pics: new Map(), past: [], tab: 'simple', full: false, more: new Set(), six: [], cls: cls || c?.classes?.[0]?.name || '', weapon: carry || c?.attacks?.find(a => WEAR[a.name])?.name || '', dir: 0, does: 'walk', char, key, name: name || c?.name || '', done}; const me = st;
    d.innerHTML = '<p class="empty">Opening…</p>'; d.showModal(); const [o] = await Promise.all([recipe(key).catch(() => null), people().catch(() => null)]); if (st != me || !d.open) return; if (o && Object.keys(o).length) st.o = o; if (race && !key.startsWith('my:') && race != st.o.race) st.o = kind(st.o, race); st.six = six(); frame(); requestAnimationFrame(loop); q('h2').focus({preventScroll: true});
  }
  A.looks = id => open({char: id});
  // the button on every character sheet, for whoever may edit it
  const pick = spritePick; spritePick = c => new Safe(String(pick(c)).replace('<div class="row mid">', '<p class="tip">Choose hair, face, clothes, weapons and colors.</p><div class="row mid">').replace(/(<canvas[^>]*><\/canvas>)/, (_, x) => x + btn('looks', c.id, 'Design the look…', 'main')).replace(/class="main" data-act="sprites"/, 'class="" data-act="sprites"'));
  return {open, read, recipe, face, count: L.count};
})();

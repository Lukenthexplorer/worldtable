// The "Make a sprite from a picture" page. It owns one element and talks to the app only through the
// functions given to mount(), so it can sit in any version of the site.
const SpriteMaker = (() => {
  const R = SpriteRead, P = SpritePixel, NAMES = {
    race: ['Kind', {human: 'Human', elf: 'Elf', dwarf: 'Dwarf', orc: 'Orc', halfling: 'Halfling', goblin: 'Goblin', keim: 'Keim', skeleton: 'Skeleton', zombie: 'Zombie', ogre: 'Ogre', troll: 'Troll', lizard: 'Lizard or dragon folk', child: 'Child'}],
    hair: ['Hair', {none: 'None', short: 'Short', parted: 'Parted', long: 'Long', bun: 'Bun', ponytail: 'Ponytail', braids: 'Braids', spiky: 'Spiky', mohawk: 'Mohawk', wild: 'Wild', balding: 'Balding'}],
    beard: ['Beard', {'': 'None', stubble: 'Stubble', short: 'Short', long: 'Long', braid: 'Braided', moustache: 'Moustache'}],
    hat: ['On the head', {'': 'Nothing', hood: 'Hood', helm: 'Open helmet', fullhelm: 'Closed helmet', plume: 'Plumed helmet', winged: 'Winged helmet', horned: 'Horned helmet', wizard: 'Wizard hat', tricorn: 'Tricorn', cap: 'Cap', fur: 'Fur hat', crown: 'Crown', bird: 'Feathered crown', band: 'Headband', turban: 'Turban', goggles: 'Goggles', mask: 'Mask', plague: 'Plague mask', antlers: 'Antlers', feathers: 'Feathers', straw: 'Straw hat', tophat: 'Top hat'}],
    outfit: ['Clothes', {tunic: 'Tunic', shirt: 'Shirt', leather: 'Leather armor', plate: 'Plate armor', tabard: 'Tabard', coat: 'Coat', coatlong: 'Long coat', robe: 'Robe', dress: 'Dress', apron: 'Apron', furs: 'Furs', rags: 'Rags', loin: 'Bare chest', feather: 'Feather cloak'}],
    item: ['In the right hand', {'': 'Nothing', sword: 'Sword', greatsword: 'Greatsword', sabre: 'Sabre', dagger: 'Dagger', axe: 'Axe', greataxe: 'Greataxe', hammer: 'Hammer', mace: 'Mace', club: 'Club', spear: 'Spear', halberd: 'Halberd', trident: 'Trident', bow: 'Bow', crossbow: 'Crossbow', musket: 'Musket', staff: 'Magic staff', royalstaff: 'Royal staff', cane: 'Cane', scythe: 'Scythe', pick: 'Pickaxe', torch: 'Torch', lantern: 'Lantern', book: 'Book', lute: 'Lute', key: 'Key', mug: 'Mug', wrench: 'Wrench', hook: 'Hook'}],
    shield: ['Shield', {'': 'None', round: 'Round', kite: 'Kite', tower: 'Tower'}], cloak: ['Cape', {'': 'None', on: 'Cape'}]
  }, COLOURS = [['skin', 'Skin'], ['hairc', 'Hair'], ['hatc', 'Hat or helmet'], ['c1', 'Clothes'], ['c2', 'Trim'], ['c3', 'Trousers'], ['boots', 'Boots'], ['capec', 'Cape']];
  const VIEWS = {body: 'Whole body', waist: 'Waist up', head: 'Head and shoulders'};
  let el, api, st = null, busy = 0, want = '', raf = 0, still = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = s => el.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const opts = (list, on) => list.map(([v, t]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}>${esc(t)}</option>`).join('');

  function mount(root, functions) {
    el = root; api = functions; el.classList.add('mk');
    el.innerHTML = `<h1>Make a sprite from a picture</h1><p class="mk-lead">Drop in a picture of your character and it becomes a sprite that walks on the maps.</p>
    <div class="mk-drop" id="mk-drop"><canvas id="mk-demo" width="288" height="96" aria-hidden="true"></canvas><b>Drop a picture here</b><button type="button" class="main" data-mk="choose">Choose a picture</button><small>One character facing you works best. A whole body, a portrait, a drawing or a photo are all fine. The picture stays on your device, and only the finished sprite is saved.</small></div>
    <input type="file" id="mk-file" accept="image/*" hidden aria-label="Choose a picture"><p id="mk-msg" role="status" hidden></p>
    <div id="mk-work" hidden><section class="mk-pic"><h2>Your picture</h2><canvas id="mk-cut" tabindex="0" aria-label="Your picture without its background. Drag the box onto the face, or move it with the arrow keys."></canvas>
      <div class="row" role="group" aria-label="Fix the picture"><button type="button" data-mk="tool" data-v="guide">Move the marks</button><button type="button" data-mk="tool" data-v="erase">Erase</button><button type="button" data-mk="tool" data-v="keep">Bring back</button><button type="button" data-mk="tool" data-v="crop">Pick one person</button></div>
      <p class="tip" id="mk-tip"></p><label class="fld" id="mk-brushl"><span>Brush size</span><input type="range" id="mk-brush" min="4" max="60" value="18"></label>
      <label class="fld"><span>The picture shows</span><select id="mk-view">${opts(Object.entries(VIEWS))}</select></label><div class="row"><button type="button" data-mk="back">Undo brush</button><button type="button" data-mk="choose">Use another picture</button></div></section>
    <section class="mk-out"><h2>Your sprite</h2><canvas id="mk-stage" aria-label="The sprite walking around"></canvas>
      <div class="mk-styles" role="group" aria-label="Style"><button type="button" data-mk="style" data-v="pic"><canvas width="96" height="96" id="mk-pic" aria-hidden="true"></canvas><span><b>From the picture</b><small>Keeps the look of your art</small></span></button><button type="button" data-mk="style" data-v="game"><canvas width="96" height="96" id="mk-game" aria-hidden="true"></canvas><span><b>Game style</b><small>Matches everyone else, and you pick the parts</small></span></button></div>
      <div id="mk-ctl"></div></section>
    <section class="mk-save"><h2>Save it</h2><div class="mk-line"><label class="fld"><span>Name</span><input id="mk-name" maxlength="60" autocomplete="off" placeholder="Your character’s name"></label><label class="fld"><span>Use it for</span><select id="mk-char"></select></label><button type="button" class="main" data-mk="save">Save sprite</button></div></section></div>
    <section class="mk-mine"><h2>Sprites made from pictures</h2><ul id="mk-list" class="mk-list"></ul></section>`;
    el.addEventListener('click', e => { const b = e.target.closest('[data-mk]'); if (b && !b.disabled) ACT[b.dataset.mk]?.(b.dataset.v, b); });
    $('#mk-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); });
    for (const k of ['dragenter', 'dragover']) el.addEventListener(k, e => { e.preventDefault(); $('#mk-drop').classList.add('on'); });
    el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) $('#mk-drop').classList.remove('on'); });
    el.addEventListener('drop', e => { e.preventDefault(); $('#mk-drop').classList.remove('on'); const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); f ? load(f) : say('That wasn’t a picture file. If you dragged it from a website, save it first, then drop the saved file.', 1); });
    document.addEventListener('paste', e => { if (!shown()) return; const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); load(f); } });
    el.addEventListener('input', e => { const t = e.target, k = t.dataset.k; if (!st) return; if (t.id == 'mk-view') { setView(t.value); return; } if (!k) return; const o = st[t.dataset.s]; o[k] = t.type == 'range' ? +t.value : t.value; if (['c3', 'boots'].includes(k)) st.game[k] = st.pic[k] = t.value; change(t.dataset.s); if (k == 'race' || k == 'cloak') controls(); });
    el.addEventListener('change', e => { if (e.target.dataset.use) { const v = e.target.value; e.target.value = ''; if (v) api.use(e.target.dataset.use, v); } });
    const c = $('#mk-cut'); c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, up); c.addEventListener('keydown', keys);
    demo(); refresh(); loop();
  }
  const shown = () => el && el.offsetParent !== null || el?.getClientRects().length > 0;
  function say(t, bad) { const m = $('#mk-msg'); m.hidden = !t; m.textContent = t || ''; m.className = bad ? 'bad' : ''; }
  function demo() { const g = $('#mk-demo').getContext('2d'); [{skin: '#c98d62', hair: 'long', hairc: '#3a2620', outfit: 'coat', c1: '#8a3a6a', c2: '#e2b04a', item: 'staff'}, {race: 'dwarf', skin: '#e0ac84', hair: 'balding', hairc: '#b5602e', beard: 'long', outfit: 'plate', c1: '#8f9bad', c2: '#3f62a8', item: 'axe', shield: 'round'}, {race: 'elf', skin: '#f0c8a4', hair: 'ponytail', hairc: '#d9c27a', outfit: 'leather', c1: '#4d6b3c', c2: '#a8834e', item: 'bow'}].forEach((o, i) => { const f = VE.render(VE.person(o), {w: 96, h: 96, oy: 76, scale: 1, shadow: 'blob'}); g.putImageData(new ImageData(f.data, 96, 96), i * 96, 0); }); }

  /* ---------- opening and reading a picture ---------- */
  async function load(file, box) {
    const me = ++busy, live = () => me == busy; say('Opening the picture…'); $('#mk-drop').classList.add('wait');
    try {
      const c = await R.open(file, box); if (!live()) return; say('Finding the character…'); await new Promise(r => setTimeout(r, 30));
      const M = await R.cut(c, p => live() && p < 1 && say(`Getting the picture tools ready, ${Math.round(p * 100)}%. This is only slow the first time.`)); if (!live()) return; say('Looking at the face, hair and clothes…'); await new Promise(r => setTimeout(r, 30));
      const kind = await R.parts(c, M.mask), A = R.measure(c, M.mask, kind); if (!live()) return; if (!A) throw Error('empty');
      const keep = st && box ? st.name : ''; st = {file, box, src: c, mask: M.mask, kind, A, style: st?.style || 'pic', tool: 'guide', past: [], pic: {big: 85, tall: 58, crisp: 40, colours: 20}, game: null, v: {pic: 0, game: 0}, cache: {pic: new Map(), game: new Map()}}; guess();
      $('#mk-work').hidden = false; $('#mk-drop').classList.add('small'); $('#mk-view').value = A.view; const n = (file.name || '').replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim(); $('#mk-name').value = keep || api.chars().find(c => c.id == $('#mk-char').value)?.name || (/^(img|image|screenshot|dsc|photo|download|unnamed|whatsapp|\d)/i.test(n) ? '' : n.slice(0, 60)); chars(); tool('guide'); controls(); change('pic');
      say(A.faces > 1 && !box ? 'There seems to be more than one person here. Choose “Pick one person” and drag a box around yours.' : !A.found ? 'I couldn’t find a face, so check the marks: drag the box onto the head.' : M.how == 'basic' ? 'The background may not be fully gone. Use Erase to clean it up.' : ''); if (!box) $('#mk-work').scrollIntoView({block: 'start', behavior: still.matches ? 'auto' : 'smooth'});
    } catch (e) { if (!live()) return; console.warn(e); say(e.message == 'empty' ? 'I couldn’t find a character in that picture. Try one where they stand out from the background.' : 'That picture couldn’t be opened. Try a JPG or PNG file.', 1); }
    finally { if (live()) $('#mk-drop').classList.remove('wait'); }
  }
  function guess() { const D = R.describe(st.src, st.mask, st.kind, st.A); st.game = {...D, cloak: '', capec: D.c2, hatc: D.hatc || D.c1}; st.pic.c3 = D.c3; st.pic.boots = D.boots; st.read = D; }
  function setView(v) { const A = st.A; A.view = v; A.hip = v == 'body' ? A.chin + (A.foot - A.chin) * .44 : A.foot; tool('guide'); change('pic'); controls(); }

  /* ---------- the sprite ---------- */
  let timer; function change(s) { clearTimeout(timer); timer = setTimeout(() => { if (!st) return; if (s != 'game') { st.front = null; st.cache.pic.clear(); } if (s != 'pic') st.cache.game.clear(); if (s == 'all') st.cache.pic.clear(); paintCut(); }, 90); }
  const recipe = () => { const o = {...st.game}; o.cape = o.cloak ? o.capec : ''; for (const k of ['beard', 'hat', 'item', 'shield', 'cape']) if (!o[k]) delete o[k]; if (o.hair == 'none') delete o.hair; if (o.race == 'keim') o.fur = o.hairc; return o; };
  const size = s => s == 'game' ? VE.personSpec(st.game).size : 96;
  function frame(s, dir, col) {
    const k = dir + ',' + col, hit = st.cache[s].get(k); if (hit) return hit; let d, z = size(s);
    if (s == 'pic') { st.front ||= P.front(R.cutout(st.src, st.mask), st.A, {...st.pic, big: st.pic.big / 100, crisp: st.pic.crisp / 100, skin: st.read.skin, hairc: st.read.hairc, hair: st.read.hair, hat: st.read.hat, split: R.legGap(st.mask, st.src.width, st.A)}); if (!st.front) return null; d = P.frame(st.front, dir, col); }
    else { const o = recipe(), sp = VE.personSpec(o), pose = VE.POSES[col]; d = VE.render(VE.turn(VE.person(o, pose), VE.DIRS[dir]), {w: z, h: z, oy: z - sp.foot, scale: 1, shadow: pose.down ? 'cast' : 'blob', blob: sp.blob}).data; }
    const c = R.canvas(z, z); c.getContext('2d').putImageData(new ImageData(d, z, z), 0, 0); st.cache[s].set(k, c); return c;
  }
  // the whole sheet as a small PNG with its own colour table
  async function sheetPng(s) {
    const z = size(s), W = z * 8, H = z * 4, c = R.canvas(W, H), g = R.ctx(c); for (let d = 0; d < 4; d++) { for (let k = 0; k < 8; k++) g.drawImage(frame(s, d, k), k * z, d * z); await new Promise(r => setTimeout(r)); }
    const px = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer), pal = new Map([[0, 0]]), rows = new Uint8Array((W + 1) * H); for (let i = 0; i < px.length; i++) { let v = px[i]; if (!(v >>> 24)) v = 0; let n = pal.get(v); if (n == null) { if (pal.size > 255) return c.toDataURL('image/png'); pal.set(v, n = pal.size); } rows[(i / W | 0) * (W + 1) + 1 + i % W] = n; }
    if (!window.CompressionStream) return c.toDataURL('image/png');
    const zip = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), T = Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const chunk = (t, d) => { const o = new Uint8Array(d.length + 12), v = new DataView(o.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i); o.set(d, 8); let x = ~0; for (let i = 4; i < d.length + 8; i++) x = T[(x ^ o[i]) & 255] ^ (x >>> 8); v.setUint32(d.length + 8, ~x >>> 0); return o; }, hd = new Uint8Array(13), hv = new DataView(hd.buffer); hv.setUint32(0, W); hv.setUint32(4, H); hd[8] = 8; hd[9] = 3;
    const keys = [...pal.keys()], file = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('PLTE', new Uint8Array(keys.flatMap(v => [v & 255, v >>> 8 & 255, v >>> 16 & 255]))), chunk('tRNS', new Uint8Array(keys.map(v => v >>> 24))), chunk('IDAT', zip), chunk('IEND', new Uint8Array())]);
    return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.replace(/^data:[^,]*/, 'data:image/png;base64')); f.onerror = no; f.readAsDataURL(file); });
  }
  // a saved sprite as a record like the sprite pack's. The frame size comes from the PNG's own header.
  const record = doc => Maker.record(doc);

  /* ---------- the walking preview ---------- */
  function loop(t = 0) {
    raf = requestAnimationFrame(loop); if (!st || !shown() || t - (loop.t || 0) < 40) return; const dt = Math.min(.1, (t - (loop.t || t)) / 1000); loop.t = t;
    const c = $('#mk-stage'), w = Math.max(200, c.clientWidth / 2 | 0), h = 130; if (c.width != w || c.height != h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y += 12) for (let x = 0; x < w; x += 12) { const n = (x * 7 + y * 13) % 5; g.fillStyle = ['#5d8a4c', '#588447', '#62904f', '#5d8a4c', '#5a8749'][n]; g.fillRect(x, y, 12, 12); if (n == 2) { g.fillStyle = '#78a75c'; g.fillRect(x + 4, y + 5, 1, 3); g.fillRect(x + 6, y + 4, 1, 4); } }
    const a = st.walk ||= {x: 0, d: 2, y: 0, t: 0}, still0 = still.matches, sp = 42; if (!still0) { a.t += dt * 8; const mx = w / 2 - 34; if (a.d == 2) { a.x += sp * dt; if (a.x > mx) a.d = 0; } else if (a.d == 0) { a.y += sp * dt; if (a.y > 24) a.d = 1; } else if (a.d == 1) { a.x -= sp * dt; if (a.x < -mx) a.d = 3; } else { a.y -= sp * dt; if (a.y < -14) a.d = 2; } }
    const col = still0 ? 0 : Math.floor(a.t) % 4, s = st.style; let f = frame(s, still0 ? 0 : a.d, col); if (f) g.drawImage(f, Math.round(w / 2 + (still0 ? 0 : a.x) - f.width / 2), Math.round(82 + a.y - (f.width > 100 ? 102 : 76)));
    for (const k of ['pic', 'game']) { const q = $('#mk-' + k), v = q.getContext('2d'), n = frame(k, 0, still0 ? 0 : col); v.clearRect(0, 0, 96, 96); v.imageSmoothingEnabled = false; if (n) v.drawImage(n, 0, 0, 96, 96); }
  }

  /* ---------- the controls ---------- */
  function controls() {
    const s = st.style, o = st[s], slide = (k, l, a, b) => `<label class="fld"><span>${l}</span><input type="range" data-s="pic" data-k="${k}" id="mk-${k}" min="${a}" max="${b}" value="${o[k]}"></label>`, col = (s, k, l) => `<label class="mk-col"><input type="color" data-s="${s}" data-k="${k}" id="mk-${s}-${k}" value="${o[k]}"><span>${l}</span></label>`;
    for (const b of el.querySelectorAll('[data-mk=style]')) b.setAttribute('aria-pressed', b.dataset.v == s);
    $('#mk-ctl').innerHTML = s == 'pic' ? `<div class="mk-grid">${slide('big', 'Head size', 0, 100)}${slide('tall', 'Height', 40, 66)}${slide('crisp', 'Sharpness', 0, 100)}${slide('colours', 'Number of colors', 10, 40)}</div>${st.A.view == 'body' ? '' : `<p class="tip">The legs aren’t in your picture, so I drew them. Pick their colors:</p><div class="mk-cols">${col('pic', 'c3', 'Trousers')}${col('pic', 'boots', 'Boots')}</div>`}`
      : `<p class="tip">I guessed these from your picture. Change anything that’s wrong, and add a weapon.</p><div class="mk-grid">${Object.entries(NAMES).map(([k, [l, list]]) => `<label class="fld"><span>${l}</span><select data-s="game" data-k="${k}" id="mk-g-${k}">${opts(Object.entries(list), o[k] || '')}</select></label>`).join('')}</div><div class="mk-cols">${COLOURS.filter(([k]) => k != 'capec' || o.cloak).map(([k, l]) => col('game', k, l)).join('')}</div><div class="row"><button type="button" data-mk="guess">Guess from the picture again</button></div>`;
  }
  const TIP = {guide: 'Drag the box so it covers the face from hairline to chin.', erase: 'Paint over anything that isn’t the character.', keep: 'Paint over parts of the character that went missing.', crop: 'Drag a box around the one person you want.'};
  function tool(t) { st.tool = t; for (const b of el.querySelectorAll('[data-mk=tool]')) b.setAttribute('aria-pressed', b.dataset.v == t); $('#mk-tip').textContent = t == 'guide' && st.A.view == 'body' ? TIP.guide.slice(0, -1) + ', and the line to the waist.' : TIP[t]; $('#mk-brushl').hidden = !['erase', 'keep'].includes(t); $('#mk-cut').dataset.tool = t; paintCut(); }
  const ACT = {
    choose() { $('#mk-file').click(); }, tool, style(s) { st.style = s; controls(); }, guess() { guess(); controls(); change('all'); },
    back() { const m = st.past.pop(); if (m) { st.mask = m; change('pic'); } },
    async save(_, b) { if (st.saving) return; const job = st, s = st.style, name = $('#mk-name').value.trim(), char = $('#mk-char').value; job.saving = true; b.disabled = true; b.textContent = 'Saving…'; clearTimeout(timer); job.front = null; job.cache.pic.clear(); job.cache.game.clear(); try { const png = await sheetPng(s); if (png.length > 200000) throw Error('big'); await api.save({name: name || 'My character', png, char}); say(char ? 'Saved. Your character uses it now, on their sheet and on the maps.' : 'Saved. You can give it to a character below.'); } catch (e) { console.warn(e); say(e.message == 'big' ? 'That sprite is too detailed to save. Lower the number of colors and try again.' : e.say || 'The sprite wasn’t saved. Try again.', 1); } job.saving = false; b.disabled = false; b.textContent = 'Save sprite'; refresh(); },
    remove(id) { api.remove(id); refresh(); }
  };
  function chars() { const s = $('#mk-char'), was = want || s.value; s.innerHTML = opts([['', 'Nobody yet'], ...api.chars().map(c => [c.id, c.name || 'Unnamed'])], was); want = ''; if (was && !$('#mk-name').value) $('#mk-name').value = api.chars().find(c => c.id == was)?.name || ''; }
  // draws the saved sprites again; the app calls this when they change
  function refresh() {
    if (!el) return; if (!el.contains(document.activeElement) || document.activeElement.tagName != 'SELECT') chars(); const l = api.sprites(), key = JSON.stringify([l.map(s => [s.id, s.name, s.mine, s.png.length]), api.chars().map(c => [c.id, c.name])]); if (key == refresh.key) return; refresh.key = key;
    $('#mk-list').innerHTML = l.map(s => `<li><canvas width="96" height="96" data-id="${esc(s.id)}" aria-hidden="true"></canvas><b>${esc(s.name)}</b><select data-use="${esc(s.id)}" aria-label="Give ${esc(s.name)} to a character"><option value="">Give to…</option>${opts(api.chars().map(c => [c.id, c.name || 'Unnamed']))}</select>${s.mine === false ? '' : `<button type="button" class="quiet" data-mk="remove" data-v="${esc(s.id)}">Delete</button>`}</li>`).join('') || '<li class="empty">None yet. The ones you save will be here.</li>';
    for (const c of el.querySelectorAll('#mk-list canvas')) { const r = record(l.find(s => s.id == c.dataset.id)), im = new Image(); im.onload = () => { const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, r.w, r.h, 0, 0, 96, 96); }; im.src = r.sheet; }
  }

  /* ---------- the picture: marks and brushes ---------- */
  function paintCut() {
    if (!st) return; const c = $('#mk-cut'), {src, A} = st, w = src.width, h = src.height; if (c.width != w || c.height != h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.clearRect(0, 0, w, h);
    if (st.tool != 'guide') { g.globalAlpha = st.tool == 'crop' ? 1 : .28; g.drawImage(src, 0, 0); g.globalAlpha = 1; } if (st.tool != 'crop') g.drawImage(R.cutout(src, st.mask), 0, 0); const u = w / Math.max(1, c.clientWidth || w), line = (f, col) => { g.strokeStyle = '#0c151b'; g.lineWidth = 5 * u; f(); g.stroke(); g.strokeStyle = col; g.lineWidth = 2.5 * u; f(); g.stroke(); };
    if (st.tool == 'guide') { const F = A.face; line(() => { g.beginPath(); g.rect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0); }, '#ffe58a'); g.fillStyle = '#ffe58a'; const z = 7 * u; g.fillRect(F.x1 - z, F.y1 - z, z * 2, z * 2); const tag = (t, x, y) => { g.font = `700 ${14 * u}px "Atkinson Hyperlegible", system-ui`; g.lineWidth = 4 * u; g.strokeStyle = '#0c151b'; g.strokeText(t, x, y); g.fillText(t, x, y); }; tag('Face', F.x0, Math.max(14 * u, F.y0 - 6 * u)); if (A.view == 'body') { line(() => { g.beginPath(); g.moveTo(0, A.hip); g.lineTo(w, A.hip); }, '#8fe3ee'); g.fillStyle = '#8fe3ee'; tag('Waist', 6 * u, A.hip - 6 * u); } }
    if (st.drag?.box) { const [a, b, x, y] = st.drag.box; line(() => { g.beginPath(); g.rect(a, b, x - a, y - b); }, '#ffe58a'); }
  }
  const spot = e => { const c = $('#mk-cut'), r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height, c.width / r.width]; };
  function down(e) { if (!st || e.button) return; const [x, y, u] = spot(e), A = st.A, F = A.face; e.target.setPointerCapture?.(e.pointerId); if (st.tool == 'crop') st.drag = {box: [x, y, x, y]}; else if (st.tool != 'guide') { st.past.push(st.mask.slice()); if (st.past.length > 30) st.past.shift(); st.drag = {brush: 1, x, y}; brush(x, y); } else if (Math.hypot(x - F.x1, y - F.y1) < 22 * u) st.drag = {size: 1}; else if (x > F.x0 - 8 * u && x < F.x1 + 8 * u && y > F.y0 - 8 * u && y < F.y1 + 8 * u) st.drag = {face: 1, dx: x - F.x0, dy: y - F.y0}; else if (A.view == 'body' && Math.abs(y - A.hip) < 18 * u) st.drag = {hip: 1}; }
  function brush(x, y) { const {src, mask, drag, tool} = st, w = src.width, r = +$('#mk-brush').value / 2 * (w / Math.max(1, $('#mk-cut').clientWidth)), n = Math.max(1, Math.hypot(x - drag.x, y - drag.y) / (r * .4) | 0), v = tool == 'keep' ? 1 : 0; for (let i = 0; i <= n; i++) { const cx = drag.x + (x - drag.x) * i / n, cy = drag.y + (y - drag.y) * i / n; for (let b = Math.max(0, cy - r | 0); b < Math.min(src.height, cy + r); b++) for (let a = Math.max(0, cx - r | 0); a < Math.min(w, cx + r); a++) if ((a - cx) ** 2 + (b - cy) ** 2 < r * r) mask[b * w + a] = v; } drag.x = x; drag.y = y; cancelAnimationFrame(st.pf); st.pf = requestAnimationFrame(paintCut); }
  function marks() { const A = st.A, F = A.face, fh = F.y1 - F.y0; A.cx = (F.x0 + F.x1) / 2; A.chin = Math.min(A.foot - 2, F.y1 + fh * .04); A.headTop = Math.max(A.top, F.y0 - fh * 1.25); A.found = true; if (A.view == 'body') A.hip = Math.max(A.chin + 6, Math.min(A.foot - 6, A.hip)); }
  function move(e) { const D = st?.drag; if (!D) return; const [x, y] = spot(e), A = st.A, F = A.face; if (D.box) { D.box[2] = x; D.box[3] = y; } else if (D.brush) return brush(x, y); else if (D.hip) A.hip = y; else if (D.size) { F.x1 = Math.max(F.x0 + 8, x); F.y1 = Math.max(F.y0 + 8, y); } else { const w = F.x1 - F.x0, h = F.y1 - F.y0; F.x0 = x - D.dx; F.y0 = y - D.dy; F.x1 = F.x0 + w; F.y1 = F.y0 + h; } marks(); D.moved = 1; paintCut(); }
  function up() {
    const D = st?.drag; if (!D) return; st.drag = null;
    if (D.box) { const [a, b, c, d] = D.box, x = Math.max(0, Math.min(a, c)), y = Math.max(0, Math.min(b, d)), w = Math.min(st.src.width, Math.max(a, c)) - x, h = Math.min(st.src.height, Math.max(b, d)) - y; if (w > 16 && h > 16) crop(x, y, w, h); else paintCut(); return; }
    if (D.brush) { let top = 1e9, foot = 0, l = 1e9, r = 0; const w = st.src.width; for (let i = 0; i < st.mask.length; i++) if (st.mask[i]) { const x = i % w, y = i / w | 0; if (y < top) top = y; if (y > foot) foot = y; if (x < l) l = x; if (x > r) r = x; } if (foot) { Object.assign(st.A, {top, foot, l, r}); if (st.A.view != 'body') st.A.hip = foot; marks(); } change('pic'); } else if (D.moved) change('pic');
  }
  async function crop(x, y, w, h) { const old = st.box || [0, 0], bmp = await createImageBitmap(st.file), full = st.box ? st.box[2] : bmp.width, k = full / st.src.width; load(st.file, [old[0] + x * k, old[1] + y * k, w * k, h * k]); }
  function keys(e) { if (!st || st.tool != 'guide') return; const s = e.shiftKey ? 1 : 4, k = {ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s]}[e.key], F = st.A.face; if (!k) return; e.preventDefault(); F.x0 += k[0]; F.x1 += k[0]; F.y0 += k[1]; F.y1 += k[1]; marks(); paintCut(); change('pic'); }

  return {mount, refresh, record, load, start(char) { want = char || ''; if (el) { chars(); if (st && char) $('#mk-name').value = api.chars().find(c => c.id == char)?.name || $('#mk-name').value; } }, get state() { return st; }};
})();

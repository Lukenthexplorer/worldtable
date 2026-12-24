// Local maps in the app: the list of maps, playing on one, and the editor. Drawing and walking live in local.js.
const lm = () => ui.route.v == 'm' ? get('locals', ui.route.id) : null;
const tokensOn = id => all('tokens').filter(t => t.map == id);
const tokenOf = c => all('tokens').find(t => t.char == c);
const mapOfGroup = g => { const n = {}; for (const c of g.members || []) { const t = tokenOf(c); if (t && get('locals', t.map)) n[t.map] = (n[t.map] || 0) + 1; } return get('locals', Object.keys(n).sort((a, b) => n[b] - n[a])[0]); };
const packName = id => PACK.by.get(id)?.name || id;
const seeMap = m => m && !(ui.safe && m.hidden);
const L0 = {build: false, tool: 'move', floor: 'cobble', wall: 'stone', shape: 'paint', wshape: 'room', withFloor: true, on: 'on-wall-door-wood', stuff: 'table', folk: '', q: '', cat: 'Furniture', fcat: '', reveal: 1, follow: true, grid: true, sel: null, info: false, walked: {}};
const LM = {...L0}, U = () => LM;

// everything the drawing code needs to know about one token
function tokenInfo(t) {
  const c = t.char && get('chars', t.char); if (!c) return {s: spriteOf('s:' + t.sprite) || PACK.by.get('villager-m'), name: t.name || (isPlayer() ? '' : packName(t.sprite)), pc: false, max: 0, down: t.down, conds: t.conds || []};
  if (c.card && c.kind == 'pc') { const hp = curHp(c, c.max); return {s: spriteOf(c.sprite) || PACK.by.get('fighter-m'), name: c.name, pc: true, max: c.max, hp, down: hp <= 0, conds: c.conds || [], c}; }
  const pc = c.kind == 'pc', max = pc ? calcPC(c).hp : calcNPC(c).hp, hp = pc ? curHp(c, max) : t.hp ?? max;
  return {s: spriteOf(c.sprite) || PACK.by.get(pc ? 'fighter-m' : 'villager-m'), name: ui.safe && c.unknown ? '' : t.name || c.name || 'Unnamed', pc, max, hp, down: hp <= 0, conds: (pc ? c.conds : t.conds) || [], c};
}
const exitName = e => { const m = get('locals', e.to); return e.label || (seeMap(m) ? 'To ' + m.name : e.to ? 'Way out' : 'To the world map'); };

const lmap = new LocalView($('#lmap'), {
  exitName, view() { },
  pick(type, id, x, y) {
    const u = U(), m = lm(); if (!m) return;
    if (u.build) { u.sel = type ? type + '/' + id : null; u.info = false; lmap.pickId = type == 'tokens' ? id : null; return render(); }
    const mine = lmap.rt.get(lmap.pickId), at = [Math.floor(x ?? -1), Math.floor(y ?? -1)];
    if (type == 'tokens') { if (id == lmap.pickId) { u.sel = u.sel ? null : 'tokens/' + id; return render(); } lmap.pickId = id; u.sel = 'tokens/' + id; ui.exit = null; return render(); }
    if (type == 'on') return door(id);
    if (type == 'things') { u.sel = 'things/' + id; return render(); }
    if (type == 'exits') { ui.exit = id; const e = lmap.L.exits[id]; if (mine) lead(lmap.pickId, e.x, e.y); return render(); }
    ui.exit = null; if (mine && lmap.inside(...at)) { if (lead(lmap.pickId, ...at)) { if (innerWidth < 800) u.sel = null; } } else u.sel = null; render();
  },
  door(i) { door(i); },
  moved(type, id, x, y) {
    const m = lm(); if (type == 'tokens') { const t = get('tokens', id), [a, b] = lmap.snap(type, id, [x, y]); return S.commit([{col: 'tokens', id, doc: {...t, x: a, y: b}}], 'move'); }
    const l = structuredClone(m[type]), [a, b] = lmap.snap(type, id, [x, y]); Object.assign(l[id], {x: a, y: b}); saveMap({[type]: l});
  },
  put(x, y) { const u = U(), a = Math.floor(x), b = Math.floor(y); if (lmap.inside(a, b)) (PUT[u.tool] || (() => { }))(a, b, u); },
  painted() { const L = lmap.L, k = lmap.cleared, ch = {}; lmap.cleared = null; if (k) { const hit = (x, y, a = 1, b = 1) => { for (let j = Math.floor(y); j < y + b; j++) for (let i = Math.floor(x); i < x + a; i++) if (k.has(j * L.w + i)) return true; }; ch.on = L.on.filter(o => !hit(o.x, o.y)); ch.exits = L.exits.filter(o => !hit(o.x, o.y)); ch.things = L.things.filter(o => !hit(o.x, o.y, ...(PACK.by.get(o.id)?.t || []))); U().sel = null; } else ch.on = L.on.filter(o => L.wall[o.y * L.w + o.x]); saveMap(ch); },
  boxed(x0, y0, x1, y1) {
    const u = U(), L = lmap.L, ink = (x, y, k) => lmap.set(x, y, k);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const edge = x == x0 || y == y0 || x == x1 || y == y1; if (u.tool == 'walls') { if (u.withFloor) ink(x, y, {floor: u.floor}); if (edge) ink(x, y, {wall: u.wall}); } else ink(x, y, lmap.ink); }
    this.painted();
  },
  stepped(id, was, to, r) {
    const m = lm(), u = U(), o = tokenInfo(r.d); if (!m) return; S.db?.step?.(id, ...to, r.dir); walking.add(id); if (r.lead) { u.walked[id] = (u.walked[id] || 0) + 5; trail.push(was); followers(id).forEach((f, i) => { const g = trail.at(-1 - i), q = lmap.rt.get(f); if (g && q) { const at = q.path[0] || [Math.round(q.x), Math.round(q.y)]; q.path = [...(q.path.length ? [at] : []), ...(lmap.way(at, g) || [])]; } }); }
    if (o.pc && m.fog && !isPlayer() && lmap.look(...to, m.light == 'dark' ? 7 : m.light == 'night' ? 10 : 16)) lmap.unsaved = true;
  },
  arrived(id) { const r = lmap.rt.get(id), i = r ? lmap.L.exits.findIndex(e => e.x == r.x && e.y == r.y) : -1; if (id == lmap.pickId) ui.exit = i >= 0 ? i : null; saveWalk(); render(); }
});
lmap.info = tokenInfo;
let trail = []; const walking = new Set(); let wt;
// people of the same group walk behind the one you lead
const canLead = id => !isPlayer() || (isMine(get('tokens', id)?.char) && !W().still);
function followers(id) { if (!U().follow) return []; if (isPlayer()) return tokensOn(lm()?.id).filter(x => x.id != id && isMine(x.char)).map(x => x.id); const t = get('tokens', id), g = t && groupOfChar(t.char); return g ? tokensOn(t.map).filter(x => x.id != id && g.members.includes(x.char) && !tokenInfo(x).down).map(x => x.id) : []; }
function lead(id, x, y) { if (!canLead(id)) { if (W().still) toast('The master has paused walking.'); return 0; } trail = []; const n = lmap.walkTo(id, x, y); return n; }
function saveWalk() {
  clearTimeout(wt); wt = setTimeout(() => {
    if ([...walking].some(i => lmap.rt.get(i)?.path.length)) return saveWalk(); if (isPlayer()) { keepSteps(r => [Math.round(r.x), Math.round(r.y)]); return render(); } const m = lmap.doc, ops = [];
    for (const id of walking) { const r = lmap.rt.get(id), t = get('tokens', id); if (r && t && (t.x != r.x || t.y != r.y)) ops.push({col: 'tokens', id, doc: {...t, x: Math.round(r.x), y: Math.round(r.y), dir: r.dir}}); } walking.clear();
    if (m && lmap.unsaved && get('locals', m.id)) { lmap.unsaved = false; ops.push({col: 'locals', id: m.id, doc: {...get('locals', m.id), seen: lmap.dump().seen}}); }
    if (ops.length) S.commit(ops, 'walk');
  }, 350);
}
// the server already knows where a player's character walked; only this screen's copy has to catch up
function keepSteps(at) { for (const id of walking) { const r = lmap.rt.get(id), t = get('tokens', id); if (r && t) { const [x, y] = at(r); S.data.tokens.set(id, {...t, x, y, dir: r.dir}); } } walking.clear(); lmap.unsaved = false; }
// leaving a map mid-walk: put everyone where they were heading
function endWalk() { clearTimeout(wt); lmap.keys.clear(); if (isPlayer()) { for (const r of lmap.rt.values()) if (!r.stroll) r.path = []; return keepSteps(r => r.last || [Math.round(r.x), Math.round(r.y)]); } const ops = []; for (const [id, r] of lmap.rt) if (!r.stroll && (r.path.length || walking.has(id))) { const [x, y] = lmap.cell(r), t = get('tokens', id); if (t && (t.x != x || t.y != y)) ops.push({col: 'tokens', id, doc: {...t, x, y, dir: r.dir}}); r.path = []; } walking.clear(); const m = lmap.doc; if (m && lmap.unsaved && get('locals', m.id)) ops.push({col: 'locals', id: m.id, doc: {...get('locals', m.id), seen: lmap.dump().seen}}); lmap.unsaved = false; lmap.keys.clear(); if (ops.length) S.commit(ops, 'walk'); }
const saveMap = (ch, label = 'map') => { const m = lm(); if (m) S.commit([{col: 'locals', id: m.id, doc: {...m, ...lmap.dump(), ...ch}}], label); };
const WHY = {far: 'Walk closer to the door first.', locked: 'It’s locked.', blocked: 'Someone is standing in the doorway.', shut: 'You can’t go that way yet.'};
function door(i) { if (isPlayer()) { const o = lm().on[i]; return S.db.door(lm().id, o.x, o.y).catch(e => toast(WHY[e.code] || 'That didn’t work.')); } const m = lm(), on = structuredClone(m.on); if (!on[i]) return; const o = on[i]; if (!o.open || !tokensOn(m.id).some(t => { const r = lmap.rt.get(t.id); return r && Math.round(r.x) == o.x && Math.round(r.y) == o.y; })) { if (o.locked && !o.open && ui.safe) return toast('It’s locked.'); o.open = !o.open; saveMap({on}); const t = lmap.rt.get(lmap.pickId); if (t && m.fog && tokenInfo(t.d).pc && lmap.look(Math.round(t.x), Math.round(t.y), 10)) { lmap.unsaved = true; saveWalk(); } } else toast('Someone is standing in the doorway.'); }
// free squares closest to a spot, for putting a whole group down
function spots(m, x, y, n) {
  const v = lm()?.id == m.id && lmap.L ? lmap : Object.assign(Object.create(LocalView.prototype), {L: {w: m.w, h: m.h, fp: m.fp, wp: m.wp, floor: dec(m.floor, m.w * m.h), wall: dec(m.wall, m.w * m.h), on: m.on || [], things: m.things || []}}); if (v != lmap) v.solids();
  const used = new Set(tokensOn(m.id).map(t => t.x + ',' + t.y)), out = [], seen = new Set([x + ',' + y]), q = [[x, y]];
  for (let i = 0; i < q.length && out.length < n; i++) { const [a, b] = q[i], free = v.free(a, b); if (free && !used.has(a + ',' + b)) out.push([a, b]); if (free || !out.length) for (const [u, w] of STEP) { const k = (a + u) + ',' + (b + w); if (!seen.has(k) && v.inside(a + u, b + w)) { seen.add(k); q.push([a + u, b + w]); } } }
  while (out.length < n) out.push([x, y]); return out;
}
const startOf = m => m.start || [m.w >> 1, m.h >> 1];
function arrive(m, chars, x, y) { const at = spots(m, x, y, chars.length), L = {w: m.w, h: m.h}, ops = chars.map((c, i) => { const t = tokenOf(c); return {col: 'tokens', id: t?.id || newId(), doc: {...t, char: c, map: m.id, x: at[i][0], y: at[i][1], dir: 0, hidden: false}}; });
  if (m.fog) { const v = Object.assign(Object.create(LocalView.prototype), {L: {w: m.w, h: m.h, fp: m.fp, wp: m.wp, floor: dec(m.floor, m.w * m.h), wall: dec(m.wall, m.w * m.h), seen: decBits(m.seen, m.w * m.h), on: m.on || [], things: m.things || []}}); v.solids(); for (const [a, b] of at) v.look(a, b, m.light == 'dark' ? 7 : 12); ops.push({col: 'locals', id: m.id, doc: {...m, seen: encBits(v.L.seen)}}); } return ops; }

const PUT = {
  doors(x, y, u) { const L = lmap.L, w = (a, b) => lmap.inside(a, b) && L.wall[b * L.w + a]; if (!w(x, y) && w(x, y + 1)) y++; if (!w(x, y)) return toast('Doors and wall decorations go on a wall.'); const id = u.on, d = isDoor(id); saveMap({on: [...L.on.filter(o => !(o.x == x && o.y == y && (d || !isDoor(o.id)))), {x, y, id}]}); },
  stuff(x, y, u) { saveMap({things: [...lmap.L.things, {id: u.stuff, x, y}]}); },
  people(x, y, u) { if (!u.folk) return; const [k, id] = u.folk.split('|'), m = lm(); if (k == 'c') { const c = get('chars', id), old = c.kind == 'pc' && tokenOf(id); S.commit([{col: 'tokens', id: old?.id || newId(), doc: {...old, char: id, map: m.id, x, y, dir: 0, hidden: c.kind != 'pc' && !!c.unknown}}]); } else S.commit([{col: 'tokens', id: newId(), doc: {sprite: id, map: m.id, x, y, dir: 0, walk: false}}]); },
  exit(x, y, u) { const l = [...lmap.L.exits.filter(e => e.x != x || e.y != y), {x, y, to: '', label: ''}]; saveMap({exits: l}); u.tool = 'move'; u.sel = 'exits/' + (l.length - 1); render(); },
  start(x, y, u) { saveMap({start: [x, y]}); u.tool = 'move'; render(); }
};

/* ---------- pages and panels ---------- */
const light = m => LIGHT[m.light]?.[0] || 'Daylight';
function mapsView() {
  const l = all('locals').filter(seeMap), at = m => get('places', m.place)?.name || '~';
  return html`<div class="ptop"><h1>Maps to walk in</h1><div class="row">${ui.safe ? '' : btn('newMap', '', 'New map', 'main')}</div></div><p class="tip">Towns, dungeons and rooms where characters walk around. Open one, click a character, then click where they should go.</p>
  <ul class="mcards">${l.sort((a, b) => at(a).localeCompare(at(b)) || byName(a, b)).map(m => mapCard(m, 1))}</ul>${l.length ? '' : html`<p class="empty">No maps yet. Make a town square or a dungeon and bring a group in.</p>`}`;
}
const mapCard = (m, place) => { const p = place && get('places', m.place), gs = all('groups').filter(g => mapOfGroup(g)?.id == m.id); return html`<li><a href="#m-${m.id}"><canvas data-lm="${m.id}" aria-hidden="true"></canvas><b>${m.name || 'Unnamed map'}</b>${place ? html`<small>${p && visible(p) ? p.name : 'Not on the world map yet'}</small>` : ''}<small>${m.w} × ${m.h} squares · ${light(m)}${m.hidden ? ' · hidden' : ''}</small><span class="dots">${gs.map(g => html`<i style="background:${g.color}"></i><small>${g.name}</small>`)}</span></a></li>`; };
const mapsAt = p => { const l = all('locals').filter(m => m.place == p.id && seeMap(m)).sort(byName); return l.length || !ui.safe ? html`<section><h3>Maps here</h3>${l.length ? html`<ul class="mcards one">${l.map(m => mapCard(m))}</ul>` : html`<p class="empty">Nothing to walk around in yet.</p>`}${ui.safe ? '' : html`<div class="row">${btn('newMap', p.id, 'New map here')}</div>`}</section>` : ''; };

function mapBar(m) {
  if (playing() && !U().build) return playBar(m);
  const u = U(), away = all('groups').filter(g => (g.members || []).length);
  return html`<b>${m.name || 'Unnamed map'}</b>${ui.safe ? '' : btn('mBuild', '', u.build ? 'Done building' : 'Build', u.build ? 'main' : '')}${u.build ? btn('undo', '', 'Undo') : ''}
  ${u.build ? '' : html`${away.length && !ui.safe ? html`<select data-pick="bring" data-arg="${m.id}" aria-label="Bring a group in"><option value="">Bring a group in…</option>${away.map(g => html`<option value="${g.id}">${g.name}</option>`)}</select>` : ''}<button type="button" data-act="mFollow" aria-pressed="${u.follow}">Walk together</button><button type="button" data-act="mGrid" aria-pressed="${u.grid}">Grid</button>`}${btn('mInfo', '', 'About this map')}${S.me && !ui.safe ? html`<button type="button" data-act="mStill" aria-pressed="${!!W().still}">${W().still ? 'Players are paused' : 'Pause players'}</button>` : ''}`;
}
const thumbs = (l, on, act, pre = '') => html`<div class="th">${l.map(s => html`<button type="button" data-act="${act}" data-arg="${pre + s.id}" aria-pressed="${on == pre + s.id}" title="${s.name}"><canvas data-th="${s.id}" aria-hidden="true"></canvas><span>${s.name.replace(/^(Floor|Wall): /, '')}</span></button>`)}</div>`;
const kinds = k => PACK.items.filter(s => k.includes(s.k));
const seg = (l, on, act, label) => html`<div class="seg wrap" role="group" aria-label="${label}">${l.map(([k, t]) => html`<button type="button" data-act="${act}" data-arg="${k}" aria-pressed="${on == k}">${t}</button>`)}</div>`;
const LTOOLS = [['move', 'Select'], ['floor', 'Floor'], ['walls', 'Walls'], ['doors', 'Doors'], ['stuff', 'Things'], ['people', 'People'], ['exit', 'Way out'], ['erase', 'Erase'], ['fog', 'Fog'], ['pan', 'Look around']];
function mapTools(m) {
  const u = U(), q = u.q.toLowerCase(), size = html`<h4>Brush size</h4>${seg([1, 3, 5, 9].map(x => [x, x]), lmap.brush, 'mBrush', 'Brush size')}`, search = html`<input id="mq" type="search" value="${u.q}" data-lui="q" placeholder="Search" aria-label="Search">`;
  const pickCat = (cats, cur, key) => html`<select data-pick="lset" data-arg="${key}" class="att" aria-label="Kind">${cats.map(c => html`<option ${c == cur ? new Safe('selected') : ''}>${c}</option>`)}</select>`;
  const body = {
    move: () => html`<p class="tip">Drag anything to move it. Click it to see its options.</p>`, pan: () => html`<p class="tip">Drag to look around. Scroll or pinch to zoom.</p>`,
    floor: () => html`${seg([['paint', 'Brush'], ['box', 'Box'], ['fill', 'Fill']], u.shape, 'mShape', 'How to paint')}${u.shape == 'paint' ? size : ''}${thumbs(kinds(['floor']), 'floor-' + u.floor, 'mFloor')}`,
    walls: () => html`${seg([['room', 'Room'], ['paint', 'Line']], u.wshape, 'mWshape', 'How to build')}<p class="tip">${u.wshape == 'room' ? 'Drag a box to build a room.' : 'Drag to draw a wall.'}</p>${u.wshape == 'room' ? html`<button type="button" data-act="mWith" aria-pressed="${u.withFloor}">Floor inside: ${u.withFloor ? packName('floor-' + u.floor) : 'keep'}</button>` : ''}${thumbs(kinds(['wall']), 'wall-' + u.wall, 'mWall')}`,
    doors: () => html`<p class="tip">Click a wall to add a door, window, torch or banner.</p>${thumbs(kinds(['wall-overlay']).filter(s => !s.id.endsWith('-open')), u.on, 'mOn')}`,
    stuff: () => { const l = kinds(['building', 'scenery', 'vehicle', 'item']), cats = [...new Set(l.map(s => s.cat))]; return html`${search}${q ? '' : pickCat(cats, u.cat, 'cat')}${thumbs(l.filter(s => q ? Lang.has([s.name, s.cat], q) : s.cat == u.cat).slice(0, 120), u.stuff, 'mStuff')}`; },
    people: () => { const cs = all('chars').filter(c => !q || Lang.has([c.name, c.role], q)).sort((a, b) => b.kind.localeCompare(a.kind) || byName(a, b)), l = kinds(['person', 'animal', 'monster']), cats = [...new Set(l.map(s => s.cat))]; return html`${search}<h4>Your characters</h4><div class="th">${cs.slice(0, 60).map(c => html`<button type="button" data-act="mFolk" data-arg="c|${c.id}" aria-pressed="${u.folk == 'c|' + c.id}">${spr(c.sprite)}<span>${c.name || 'Unnamed'}</span></button>`)}</div><h4>Passers-by, without a sheet</h4>${q ? '' : pickCat(cats, u.fcat || 'Townsfolk', 'fcat')}${thumbs(l.filter(s => q ? s.name.toLowerCase().includes(q) : s.cat == (u.fcat || 'Townsfolk')).slice(0, 90), u.folk, 'mFolk', 's|')}`; },
    exit: () => html`<p class="tip">Click a square that leads to another map. Then choose where it goes.</p>`, start: () => html`<p class="tip">Click the square where groups arrive.</p>`,
    erase: () => html`<p class="tip">Removes walls, doors and things. The floor stays.</p>${size}`,
    fog: () => html`<label class="chk"><input type="checkbox" id="mfog" data-set="locals/${m.id}/fog" data-t="b" ${m.fog ? new Safe('checked') : ''}><span>Dark until explored</span></label>${m.fog ? html`${seg([[1, 'Reveal'], [0, 'Cover']], u.reveal, 'mReveal', 'Fog brush')}${size}<div class="row">${btn('mFogAll', 1, 'Reveal all')}${btn('mFogAll', 0, 'Cover all')}</div>` : html`<p class="tip">When this is on, players only see what their characters have reached.</p>`}`
  };
  return html`<h2>Map builder</h2>${seg(LTOOLS, u.tool, 'mTool', 'Tool')}${(body[u.tool] || body.move)()}${['move', 'exit'].includes(u.tool) ? html`<div class="row">${btn('mTool', 'start', 'Set where groups arrive')}</div>` : ''}${LIGHT[m.light]?.[1] ? html`<button type="button" data-act="mBright" aria-pressed="${!!lmap.bright}">Bright while building</button>` : ''}`;
}
const closeSel = () => btn('mClose', '', '✕', 'x', new Safe('aria-label="Close"'));
const head = (t, sub, pic = '', extra = '') => html`<header class="ghead plain">${pic}<div class="gt"><h2>${t}</h2><p>${sub}</p></div><div class="tools">${extra}${closeSel()}</div></header>`;
function mapSide(m) {
  const u = U(); if (u.info) return mapInfo(m); if (!u.sel) return null; const [k, id] = u.sel.split('/'), key = 'locals/' + m.id, ed = u.build && !ui.safe;
  if (k == 'tokens') { const t = get('tokens', id); return t?.map == m.id && !(ui.safe && t.hidden) ? tokenSide(t) : null; }
  const o = m[k]?.[id]; if (!o) return null; const pic = o.id ? html`<canvas data-th="${o.id}" class="pli" aria-hidden="true"></canvas>` : '', f = p => `${key}/${k}.${id}.${p}`;
  if (k == 'things') return html`${head(o.name || packName(o.id), ed ? 'Thing on this map' : '', pic)}${ed ? html`<section>${field(f('name'), 'Name', o.name, {ph: packName(o.id)})}${field(f('say'), 'What players find when they click it', o.say, {area: 1, rows: 3})}${secretBox(f('secret'), 'Master only', o.secret, 'Traps, hidden loot')}<div class="row">${btn('mCopy', '', 'Make a copy')}${btn('mDel', '', 'Delete', 'quiet')}</div></section>` : html`<section>${paras(o.say)}${o.secret && !ui.safe ? html`<div class="secret read"><b>Master only</b>${paras(o.secret)}</div>` : ''}</section>`}`;
  if (k == 'on') return html`${head(packName(o.id), 'On the wall', pic)}<section>${isDoor(o.id) ? html`${check(f('open'), 'Open', o.open)}${check(f('locked'), 'Locked while secrets are hidden', o.locked)}` : ''}<div class="row">${btn('mDel', '', 'Delete', 'quiet')}</div></section>`;
  if (k == 'exits') { const to = get('locals', o.to); return html`${head('Way out', exitName(o))}<section>${field(f('to'), 'Leads to', o.to, {opts: [['', 'The world map'], ...all('locals').filter(x => x.id != m.id).sort(byName).map(x => [x.id, x.name])]})}${field(f('label'), 'Sign', o.label, {ph: exitName({...o, label: ''})})}<div class="row">${to && !(to.exits || []).some(e => e.to == m.id) ? btn('mBack', id, 'Add the way back') : ''}${to ? btn('open', 'm-' + to.id, 'Open ' + to.name) : ''}${btn('mDel', '', 'Delete', 'quiet')}</div></section>`; }
}
function mapInfo(m) {
  const key = 'locals/' + m.id, p = get('places', m.place), who = tokensOn(m.id).filter(t => t.char && get('chars', t.char) && !(ui.safe && (t.hidden || !tokenInfo(t).pc)));
  return html`${head(m.name || 'Unnamed map', p && visible(p) ? p.name : 'Not on the world map')}
  ${ui.safe ? html`<section>${paras(m.text)}</section>` : html`<section class="editing">${field(key + '/name', 'Name', m.name)}<div class="grid2">${field(key + '/place', 'Where it is', m.place, {opts: [['', 'Nowhere yet'], ...all('places').sort(byName).map(p => [p.id, p.name])]})}${field(key + '/light', 'Light', m.light || 'day', {opts: Object.entries(LIGHT).map(([k, v]) => [k, v[0]])})}${field(key + '/weather', 'Weather', m.weather || '', {opts: Object.entries(WEATHER)})}</div>
    ${check(key + '/fog', 'Dark until explored', m.fog)}${check(key + '/hidden', 'Hidden from players', m.hidden)}${field(key + '/text', 'What players know', m.text, {area: 1, rows: 3})}${secretBox(key + '/secret', 'Master only', m.secret, 'Traps, plans, who is waiting')}</section>`}
  ${p && visible(p) ? html`<section>${btn('open', 'p-' + p.id, 'Show ' + p.name + ' on the world map')}</section>` : ''}
  ${who.length ? html`<section><h3>Who is here</h3><ul class="links">${who.map(t => html`<li><button type="button" class="quiet" data-act="mFind" data-arg="${t.id}">${tokenInfo(t).name}</button></li>`)}</ul></section>` : ''}
  ${ui.safe ? '' : html`<section><h3>Size</h3><div class="row"><label class="fld amt"><span>Wide</span><input type="number" id="mw" min="6" max="100" value="${m.w}"></label><label class="fld amt"><span>High</span><input type="number" id="mh" min="6" max="100" value="${m.h}"></label>${btn('mSize', '', 'Change size')}</div><p class="tip">One square is 5 feet. New land is added on the right and at the bottom.</p></section><section><div class="row">${btn('mDup', m.id, 'Make a copy of this map')}${btn('mDelMap', m.id, 'Delete map', 'quiet')}</div></section>`}`;
}
function tokenSide(t) {
  const o = tokenInfo(t), c = o.c, k = c && (c.card ? {classText: c.cls, speed: 30} : o.pc ? calcPC(c) : calcNPC(c)), key = 'tokens/' + t.id, walked = U().walked[t.id] || 0, speed = c ? o.pc ? k.speed : num(String(c.speedText || '30').match(/\d+/)?.[0], 30) : 30, full = c && (o.pc ? !c.card && (!isPlayer() || isMine(c.id)) : !ui.safe);
  const atk = !full ? [] : o.pc ? (c.attacks || []).map(a => { const x = calcAttack(c, k, a); return [a.name, x.hit - k.down, x.dmg]; }) : (c.actions || []).map(a => { const h = String(a.text).match(/Attack Roll:\s*([+−-]\d+)/); return h && [a.name, +h[1].replace('−', '-'), String(a.text).match(/\((\d+d\d+(?:\s*[+−-]\s*\d+)?)\)/)?.[1]]; }).filter(Boolean);
  return html`${head(o.name || 'Stranger', o.pc ? k.classText : c && !ui.safe ? c.role || c.type || '' : '', spr(c ? c.sprite : 's:' + t.sprite))}
  ${full && isPlayer() ? html`<section><div class="hp"><span>${hpBar(o.hp, o.max)}<small><b>${o.hp}</b> of ${o.max} HP · AC ${k.ac}</small></span></div></section>` : full ? html`<section><div class="hp"><button type="button" data-act="mHp" data-arg="${t.id}|-1" aria-label="Take 1 damage">−</button><span>${hpBar(o.hp, o.max)}<small><b>${o.hp}</b> of ${o.max} HP · AC ${k.ac}</small></span><button type="button" data-act="mHp" data-arg="${t.id}|1" aria-label="Heal 1">+</button></div>
    <div class="row"><label class="fld amt"><span>Amount</span><input type="number" id="amt-${t.id}" inputmode="numeric" min="0" value="${ui.amount[t.id] ?? ''}" data-amt="${t.id}" data-dmg="mDmg"></label>${btn('mDmg', t.id, 'Damage', 'red')}${btn('mHeal', t.id, 'Heal', 'main')}</div></section>` : ''}
  ${full ? html`<section><h3>Fight</h3>${rb(o.name + ', Initiative', `1d20 ${k.init - (k.down || 0) < 0 ? '-' : '+'} ${Math.abs(k.init - (k.down || 0))}`, 'Roll initiative')}<ul class="atk">${atk.map(([n, h, d]) => html`<li><b>${n}</b><button type="button" class="roll" data-act="mStrike" data-arg="${t.id}|${o.name}, ${n}|1d20 ${h < 0 ? '-' : '+'} ${Math.abs(h)}">${sign(h)} to hit</button>${d ? rb(o.name + ', ' + n + ' damage', d, d) : ''}</li>`)}</ul>
    <details data-open="tc${t.id}" ${ui.open.has('tc' + t.id) ? new Safe('open') : ''}><summary>Conditions${o.conds.length ? ': ' + o.conds.join(', ') : ''}</summary><div class="chips">${Object.entries(CONDITIONS).map(([n, x]) => html`<button type="button" data-act="mCond" data-arg="${t.id}|${n}" aria-pressed="${o.conds.includes(n)}" title="${x}">${n}</button>`)}</div></details></section>` : ''}
  ${isPlayer() && !isMine(t.char) ? '' : html`<section><h3>Walking</h3><p>Walked <b>${walked}</b> of ${speed} feet this turn. ${btn('mTurn', t.id, 'New turn')}</p><p class="tip">Click a square or use the arrow keys.</p></section>`}
  ${ui.safe ? c && o.pc ? html`<section>${btn('open', 'c-' + c.id, 'Open sheet')}</section>` : '' : html`<section>${check(key + '/hidden', 'Hidden from players', t.hidden)}${o.pc ? '' : html`${check(key + '/walk', 'Strolls around nearby', t.walk)}${field(key + '/name', 'Name on this map', t.name, {ph: c ? c.name : packName(t.sprite)})}`}<div class="row">${c ? btn('open', 'c-' + c.id, 'Open sheet') : ''}${o.pc ? '' : btn('mTwin', t.id, 'Add another')}${btn('mGone', t.id, 'Take off this map', 'quiet')}</div></section>`}`;
}

/* ---------- called on every redraw ---------- */
const INKS = {floor: u => ({floor: u.floor}), walls: u => ({wall: u.wall}), erase: () => ({clear: 1}), fog: u => ({seen: +u.reveal})};
const GHOST = {doors: u => u.on, stuff: u => u.stuff, people: u => { const [k, id] = u.folk.split('|'); return k == 's' ? id : k == 'c' ? String(get('chars', id)?.sprite || '').replace(/^s:/, '') : ''; }};
function drawLocal() {
  const m = lm(), u = U(), on = !!m && seeMap(m), cv = $('#lmap'); if (ui.safe) u.build = false; const was = cv.hidden; cv.hidden = !on; $('#map').hidden = on; $('#lbar').hidden = !on; document.body.classList.toggle('inmap', on); document.body.classList.toggle('mbuild', on && u.build);
  if (!on) { if (!was) { endWalk(); lmap.setMap(null); } return; }
  if (was) { lmap.size(); } const fresh = lmap.doc?.id != m.id; if (fresh) { trail = []; walking.clear(); lmap.pickId = null; }
  lmap.padL = u.build && innerWidth >= 800 ? 312 : 0; lmap.safe = ui.safe; lmap.setMap(m); lmap.setTokens(tokensOn(m.id)); lmap.build = u.build; lmap.grid = u.grid; lmap.sel = u.sel;
  const t = u.tool; lmap.tool = !u.build ? 'pan' : t == 'floor' ? u.shape : t == 'walls' ? u.wshape == 'room' ? 'box' : 'paint' : t == 'erase' || t == 'fog' ? 'paint' : t == 'move' || t == 'pan' ? t : 'put'; lmap.ink = INKS[t]?.(u) || {}; lmap.ghost = GHOST[t]?.(u); if (t == 'walls') lmap.brush = 1; if (t == 'fog' && !m.fog) lmap.tool = 'pan';
  if (fresh) { const pcs = tokensOn(m.id).filter(t => tokenInfo(t).pc).sort((a, b) => isMine(b.char) - isMine(a.char)), at = pcs[0] ? [pcs[0].x, pcs[0].y] : startOf(m); lmap.z = Math.max(lmap.minZ, innerWidth < 800 ? .9 : 1.25); lmap.cx = (at[0] + .5) * LT; lmap.cy = (at[1] + .5) * LT; if (pcs[0] && !u.build) lmap.pickId = pcs[0].id; }
  lmap.clamp(); mount($('#lbar'), mapBar(m)); lmap.dirty = true;
}
function mapHint(m) {
  if (!m || U().build) return null; const e = ui.exit != null && (m.exits || [])[ui.exit]; if (e) { const t = get('tokens', lmap.pickId), n = t && tokenInfo(t).pc ? 1 + followers(t.id).length : t ? 1 : 0; return html`${exitName(e)} ${btn('mTravel', ui.exit, e.to ? n > 1 ? 'Take the group there' : n ? 'Go there' : 'Open that map' : 'Open the world map', 'main')} ${btn('mStay', '', 'Stay')}`; }
  return null;
}
// a small picture of a map: floors, walls and the sprites that stand on it
function thumb(c, m, seen, S = 6) {
  c.width = m.w * S; c.height = m.h * S; const g = c.getContext('2d'), F = dec(m.floor, m.w * m.h), Wl = dec(m.wall, m.w * m.h), dark = (x, y) => seen && !seen[Math.min(m.h - 1, Math.floor(y)) * m.w + Math.min(m.w - 1, Math.floor(x))]; g.imageSmoothingQuality = 'medium';
  for (let i = 0; i < F.length; i++) { const x = i % m.w, y = i / m.w | 0; g.fillStyle = dark(x, y) ? '#0c151b' : Wl[i] ? PACK.by.get('wall-' + m.wp[Wl[i] - 1])?.col || '#777' : PACK.by.get('floor-' + m.fp[F[i]])?.col || '#456'; g.fillRect(x * S, y * S, S, S); if (Wl[i] && !dark(x, y) && !Wl[i + m.w]) { g.fillStyle = '#00000040'; g.fillRect(x * S, y * S + S / 2, S, S / 2); } }
  for (const t of [...(m.things || [])].sort((a, b) => a.y - b.y)) { const s = PACK.by.get(t.id), im = s && sheet(s.sheet); if (!im?.complete || !im.naturalWidth || dark(t.x, t.y)) continue; const [a, b] = s.t || [1, 1], k = S / 48; g.drawImage(im, s.x, s.y, s.w, s.h, (t.x + a / 2) * S - s.ax * k, (t.y + b / 2) * S - s.ay * k, s.w * k, s.h * k); }
}
function paintMaps(root) {
  for (const c of root.querySelectorAll('canvas[data-lm]')) { const m = get('locals', c.dataset.lm); if (m) thumb(c, m, ui.safe && m.fog && decBits(m.seen, m.w * m.h)); }
  if (sketch && $('#nm-pic')) thumb($('#nm-pic'), sketch.doc, null, 8);
  for (const c of root.querySelectorAll('canvas[data-th]')) { const s = PACK.by.get(c.dataset.th), im = s && sheet(s.sheet); if (!im?.naturalWidth) continue; const [l, t, r, b] = s.k == 'floor' ? [0, 0, 96, 96] : s.k == 'wall' ? [96, 192, 144, 288] : s.bb || [0, 0, s.w, s.h], w = r - l, h = b - t; c.width = w; c.height = h; c.getContext('2d').drawImage(im, s.x + l, s.y + t, w, h, 0, 0, w, h); }
}

S.onRoll = r => { ui.rolls.unshift(r); if (ui.tray) render(); else toast(`${r.by}: ${r.label} ${r.total}`); };
// the server refused a step: go back to where it says
S.onStep = m => { const r = lmap.rt.get(m.id), t = get('tokens', m.id); if (r && t) { r.path = []; r.last = null; r.x = m.x; r.y = m.y; walking.delete(m.id); S.data.tokens.set(m.id, {...t, x: m.x, y: m.y}); lmap.dirty = true; } };
// when the master moves the group to another map, a player's screen goes along
let hadMap = null;
S.listeners.push(col => { if (col == 'hello' && S.rolls?.length && !ui.rolls.length) ui.rolls = S.rolls; if (!isPlayer()) return; const t = all('tokens').find(t => isMine(t.char)), was = hadMap; hadMap = t?.map; if (was && hadMap && was != hadMap && ui.route.v == 'm' && ui.route.id == was) setTimeout(() => go('m-' + hadMap), 100); });

/* ---------- actions ---------- */
const tset = (id, ch) => S.commit([{col: 'tokens', id, doc: {...get('tokens', id), ...ch}}]);
function thurt(id, n) { const t = get('tokens', id), o = tokenInfo(t); if (o.pc) hurt(t.char, n); else if (o.max) tset(id, {hp: Math.max(0, Math.min(o.max, o.hp + n))}); const r = lmap.rt.get(id); if (n < 0 && r) lmap.fx.push({id: 'fx-impact', x: r.x + .5, y: r.y + .3, t: 0}); }
const lset = ch => { Object.assign(U(), ch); draw(); }; // at once, so the next click on the map already uses the new choice
const MA = {
  open(h) { go(h); }, mStill() { S.patch('world', 'main', 'still', !W().still); render(); },
  pGone(id) { const p = S.folk.find(p => p.id == id); ui.ask = ''; S.db.unperson(id); toast(`${p.name} can no longer come in. Their character is kept.`); },
  pCopy() { navigator.clipboard.writeText(ui.link.url).then(() => toast('Link copied. Keep it to yourself.'), () => { $('#p-url').select(); toast('Copy the marked link.'); }); }, pDrop(a) { const [id, c] = a.split('|'), p = S.folk.find(p => p.id == id); S.db.person({id, chars: p.chars.filter(x => x != c)}); }, nmAgain() { drawSketch(); }, newMap(p) { openNewMap(p); },
  mBuild() { const u = U(); endWalk(); lset({build: !u.build, sel: null, info: false}); lmap.pickId = null; ui.exit = null; }, mFollow() { lset({follow: !U().follow}); }, mGrid() { lset({grid: !U().grid}); }, mInfo() { lset({info: !U().info, sel: null}); }, mClose() { lset({info: false, sel: null}); }, mBright() { lmap.bright = !lmap.bright; render(); },
  mTool(t) { lset({tool: t, sel: null, q: ''}); }, mShape(s) { lset({shape: s}); }, mWshape(s) { lset({wshape: s}); }, mWith() { lset({withFloor: !U().withFloor}); }, mBrush(b) { lmap.brush = +b; draw(); }, mReveal(r) { lset({reveal: +r}); },
  mFloor(i) { lset({floor: i.slice(6)}); }, mWall(i) { lset({wall: i.slice(5)}); }, mOn(i) { lset({on: i}); }, mStuff(i) { lset({stuff: i}); }, mFolk(i) { lset({folk: i}); },
  mFogAll(v) { lmap.L.seen.fill(+v); saveMap({}); },
  mDel() { const [k, i] = U().sel.split('/'), m = lm(); U().sel = null; saveMap({[k]: m[k].filter((_, j) => j != i)}); toast('Deleted.', 1); },
  mCopy() { const [, i] = U().sel.split('/'), m = lm(), o = m.things[i]; U().sel = 'things/' + m.things.length; saveMap({things: [...m.things, {...o, x: Math.min(m.w - 1, o.x + 1), y: o.y}]}); },
  mBack(i) { const m = lm(), e = m.exits[i], to = get('locals', e.to), [x, y] = startOf(to); S.commit([{col: 'locals', id: to.id, doc: {...to, exits: [...(to.exits || []), {x, y, to: m.id, tx: e.x, ty: e.y, label: ''}]}}]); toast(`Added a way back where groups arrive in ${to.name}. Move it there if you like.`, 1); },
  mFind(id) { const u = U(); u.info = false; u.sel = 'tokens/' + id; if (!u.build) lmap.pickId = id; draw(); lmap.centre(id); },
  mHp(a) { const [id, n] = a.split('|'); thurt(id, +n); }, mDmg(id) { const n = amount(id); if (n) thurt(id, -n); }, mHeal(id) { const n = amount(id); if (n) thurt(id, n); },
  mCond(a) { const [id, n] = a.split('|'), t = get('tokens', id), o = tokenInfo(t); if (o.pc) A.cond(t.char + '|' + n); else tset(id, {conds: o.conds.includes(n) ? o.conds.filter(x => x != n) : [...o.conds, n]}); },
  mStrike(a) { const [id, l, e] = a.split('|'), r = lmap.rt.get(id); if (r) { r.atk = .42; const [u, v] = STEP[r.dir]; lmap.fx.push({id: 'fx-slash', x: r.x + .5 + u * .8, y: r.y + .4 + v * .8, t: -.1, flip: r.dir == 1}); } roll(l, e); },
  mTurn(id) { for (const t of tokensOn(get('tokens', id).map)) if (t.id == id || followers(id).includes(t.id)) U().walked[t.id] = 0; render(); },
  mGone(id) { const n = tokenInfo(get('tokens', id)).name; S.commit([{col: 'tokens', id, doc: null}]); if (lmap.pickId == id) lmap.pickId = null; toast(`Took ${n} off this map.`, 1); },
  mTwin(id) { const t = get('tokens', id), [[x, y]] = spots(lm(), t.x, t.y, 1); const n = newId(); S.commit([{col: 'tokens', id: n, doc: {...t, x, y, hp: null, conds: []}}]); U().sel = 'tokens/' + n; if (!U().build) lmap.pickId = n; render(); },
  mStay() { ui.exit = null; render(); },
  mTravel(i) { if (isPlayer()) { ui.exit = null; if (!lm().exits[i].to) return go('map'); return S.db.travel(lmap.pickId).then(to => setTimeout(() => go('m-' + to), 200), e => toast(WHY[e.code] || 'That didn’t work.')); } const m = lm(), e = m.exits[i], to = get('locals', e.to), t = get('tokens', lmap.pickId); ui.exit = null; if (!to) { const g = t && groupOfChar(t.char); return go(g ? 'g-' + g.id : get('places', m.place) ? 'p-' + m.place : 'map'); } endWalk(); if (t) { const ids = [t.id, ...followers(t.id)], now = get('locals', to.id), at = e.tx != null ? [e.tx, e.ty] : startOf(now), pcs = ids.map(x => get('tokens', x)); if (t.char && tokenInfo(t).pc) S.commit(arrive(now, pcs.map(x => x.char), ...at)); else { const [[x, y]] = spots(now, ...at, 1); tset(t.id, {map: to.id, x, y}); } } go('m-' + to.id); },
  mSize() { const m = lm(), n = v => Math.max(6, Math.min(100, Math.round(num($(v).value, 20)))), w = n('#mw'), h = n('#mh'), L = lmap.L, re = a => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = x < L.w && y < L.h ? a[y * L.w + x] : 0; return o; }, inn = o => o.x < w && o.y < h;
    const moved = tokensOn(m.id).filter(t => !inn(t)).map(t => ({col: 'tokens', id: t.id, doc: {...t, x: Math.min(w - 1, t.x), y: Math.min(h - 1, t.y)}})); document.activeElement?.blur?.(); S.commit([{col: 'locals', id: m.id, doc: {...m, fp: L.fp, wp: L.wp, w, h, floor: enc(re(L.floor)), wall: enc(re(L.wall)), seen: encBits(re(L.seen)), on: m.on.filter(inn), things: m.things.filter(inn), exits: m.exits.filter(inn), start: startOf(m).map((v, i) => Math.min(v, [w, h][i] - 1))}}, ...moved]); toast(`The map is now ${w} by ${h} squares.`, 1); },
  mDup(id) { const m = get('locals', id), n = newId(); S.commit([{col: 'locals', id: n, doc: {...structuredClone(m), name: m.name + ' (copy)', seen: ''}}, ...tokensOn(id).filter(t => !tokenInfo(t).pc).map((t, i) => ({col: 'tokens', id: newId() + i, doc: {...t, map: n}}))]); go('m-' + n); toast('This is the copy.', 1); },
  mDelMap(id) { const m = get('locals', id), p = m.place; lmap.unsaved = false; walking.clear(); S.commit([{col: 'locals', id, doc: null}, ...tokensOn(id).map(t => ({col: 'tokens', id: t.id, doc: null}))]); go('maps'); toast(`Deleted ${m.name || 'the map'}. Characters are kept.`, 1); }
};
function bring(mid, gid) { const m = get('locals', mid), g = get('groups', gid), cs = (g.members || []).filter(c => get('chars', c)); if (!cs.length) return; S.commit(arrive(m, cs, ...startOf(m))); const t = tokenOf(cs[0]); lmap.pickId = t.id; U().sel = null; draw(); lmap.rt.forEach(r => { r.x = r.d.x; r.y = r.d.y; }); lmap.centre(t.id); }
// what the new-map window has made so far, so the picture and the map are the same
let sketch = null;
function openNewMap(place) {
  ui.pn = null; sketch = null; const d = $('#dlg'), plain = ['grass', 'snow', 'sand', 'jungle', 'cobble', 'ice', 'dirt', 'basalt'], opts = (o, k) => Object.entries(o).map(([v, x]) => html`<option value="${k}|${v}">${x[0]}</option>`);
  d.innerHTML = html`<div class="dh"><h2>New map</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><form id="nmap"><canvas id="nm-pic" aria-hidden="true"></canvas><div class="row">${btn('nmAgain', '', 'Make a different one')}</div><label class="fld"><span>Name</span><input id="nm-name" placeholder="Market square, old crypt" autocomplete="off"></label><div class="grid2"><label class="fld"><span>What kind of place</span><select id="nm-kind"><optgroup label="Rooms with furniture">${opts(INSIDE, 'i')}</optgroup><optgroup label="Outdoors">${opts(OUTSIDE, 'u')}</optgroup><optgroup label="Empty ground, to draw on yourself">${plain.map(f => html`<option value="o|${f}">${packName('floor-' + f)}</option>`)}</optgroup><optgroup label="A copy of">${all('locals').sort(byName).map(m => html`<option value="c|${m.id}">${m.name}</option>`)}</optgroup></select></label><label class="fld"><span>Where it is</span><select id="nm-place"><option value="">Nowhere yet</option>${all('places').sort(byName).map(p => html`<option value="${p.id}" ${p.id == place ? new Safe('selected') : ''}>${p.name}</option>`)}</select></label><label class="fld"><span>Squares wide</span><input id="nm-w" type="number" min="16" max="100" value="40"></label><label class="fld"><span>Squares high</span><input id="nm-h" type="number" min="16" max="100" value="30"></label></div><button class="main">Create map</button></form>`; d.showModal(); drawSketch(); for (const i of ['#nm-kind', '#nm-w', '#nm-h']) $(i).onchange = drawSketch;
}
function drawSketch() {
  const [k, v] = $('#nm-kind').value.split('|'), n = s => Math.max(16, Math.min(100, Math.round(num($(s).value, 30)))), w = n('#nm-w'), h = n('#nm-h'), rest = {weather: '', hidden: false, text: '', secret: '', exits: [], seen: ''};
  if (k == 'c') sketch = {doc: {...structuredClone(get('locals', v)), seen: ''}, folk: tokensOn(v).filter(t => !tokenInfo(t).pc)}; else if (k == 'o') sketch = {doc: {...rest, w, h, light: 'day', fog: false, fp: [v], wp: [], floor: enc(new Uint8Array(w * h)), wall: '', on: [], things: [], start: [w >> 1, h >> 1]}, folk: []};
  else { const g = (k == 'i' ? makeInside : makeOutside)(v, w, h), dark = v != 'house' && (k == 'i' || v == 'cave'); sketch = {doc: {...rest, light: dark ? 'dark' : 'day', fog: dark, ...g.doc()}, folk: g.folk, name: (k == 'i' ? INSIDE : OUTSIDE)[v][0]}; }
  thumb($('#nm-pic'), sketch.doc, null, 8);
}
function createMap() {
  if (!sketch) return; const [k] = $('#nm-kind').value.split('|'), name = $('#nm-name').value.trim(), place = $('#nm-place').value, id = newId(), {doc, folk, name: kind} = sketch; sketch = null;
  $('#dlg').close(); S.commit([{col: 'locals', id, doc: {...doc, name: name || kind || 'New map', place}}, ...folk.map((t, i) => ({col: 'tokens', id: newId() + i, doc: {...t, map: id}}))]); if (ui.pn) { setDoc('groups', ui.pn, {nextMap: id}); if (PL() && !playing()) settle([setPlay({...PL(), map: id})]); ui.pg = ui.pn; ui.pn = null; } Object.assign(U(), {build: true, tool: k == 'o' ? 'floor' : 'move', sel: null, info: false}); go('m-' + id);
}
const WASD = {w: 'up', a: 'left', s: 'down', d: 'right', arrowup: 'up', arrowleft: 'left', arrowdown: 'down', arrowright: 'right'};
document.addEventListener('keydown', e => {
  if (!lm() || $('#dlg').open || textual(e.target) || e.target.tagName == 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return; const k = WASD[e.key.toLowerCase()], u = U();
  if (k && !u.build && lmap.rt.get(lmap.pickId) && canLead(lmap.pickId)) { if (!lmap.keys.size) trail = trail.slice(-12); lmap.keys.add(k); /* the first step is taken here: on a slow computer a quick tap is over before the next picture is drawn */ if (!e.repeat) lmap.nudge(); lmap.dirty = true; e.preventDefault(); e.stopPropagation(); }
  else if ((e.key == 'Delete' || e.key == 'Backspace') && u.build && u.sel) { e.preventDefault(); u.sel.startsWith('tokens/') ? (MA.mGone(u.sel.slice(7)), u.sel = null) : MA.mDel(); }
  else if (e.key == 'Escape' && (u.sel || u.info)) { e.stopPropagation(); MA.mClose(); }
}, true);
document.addEventListener('keyup', e => { const k = WASD[e.key.toLowerCase()]; if (k) lmap.keys.delete(k); });
addEventListener('blur', () => lmap.keys.clear());
Object.assign(A, MA);
boot();

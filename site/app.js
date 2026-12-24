// Pages, panels and actions. Everything shown is built from the store, so nothing about the story lives in the code.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const html = (p, ...v) => new Safe(p.reduce((a, s, i) => { const x = v[i - 1]; return a + (Array.isArray(x) ? x.map(y => y instanceof Safe ? y.s : esc(y)).join('') : x instanceof Safe ? x.s : x === false || x == null ? '' : esc(x)) + s; }));
const paras = t => String(t || '').split(/\n+/).filter(Boolean).map(x => html`<p>${x}</p>`);
const S = Store, all = c => S.all(c), get = (c, i) => S.get(c, i), W = () => get('world', 'main') || {};
const byName = (a, b) => String(a.name || '').localeCompare(b.name || '');
const COLORS = ['#e4572e', '#2a9d8f', '#9b5de5', '#f2b632', '#ef6f9f', '#4ea8de', '#80b918', '#f1f1e6'];
const ATT = ['Friendly', 'Indifferent', 'Hostile', 'Unknown'];
// on its own server the app knows who is looking; elsewhere it is always the master
const isPlayer = () => S.me?.role == 'player', isMine = id => isPlayer() && S.me.chars.includes(id), locked = c => ui.safe && !isMine(c.id);
const ui = {route: {v: 'map'}, edit: new Set(), full: false, safe: false, tool: 'move', q: '', kind: 'all', grp: '', adv: 0, rolls: [], tray: false, amount: {}, put: null, open: new Set()};
try { Object.assign(ui, JSON.parse(localStorage.getItem('rpg-ui') || '{}')); } catch { }
// the "Hide my notes" button was taken away, so the master always starts with notes shown (players are still kept safe below)
ui.safe = false;
const remember = () => { try { localStorage.setItem('rpg-ui', JSON.stringify({safe: ui.safe, kind: ui.kind})); localStorage.setItem('rpg-cam', JSON.stringify([map.cx, map.cy, map.z])); } catch { } };

/* ---------- sprites ---------- */
const PACK = {items: [], folk: [], by: new Map()};
function spriteOf(key) { key = String(key || ''); return key.startsWith('s:') ? PACK.by.get(key.slice(2)) : key.startsWith('my:') ? PACK.by.get(key) : null; }
// Stands a sprite in a box: feet on the bottom edge, still frame or walking (frames 0 to 3).
function drawPerson(g, key, fr, x, y, w, h) {
  const s = spriteOf(key); g.imageSmoothingEnabled = false;
  if (s && sheet(s.sheet).naturalWidth) { const [l, t, r, b] = s.bb, k = Math.min(h / (b - t), w * 1.7 / (r - l)); g.drawImage(sheet(s.sheet), s.x + s.w * (fr % 4), s.y, s.w, s.h, x + w / 2 - (l + r) / 2 * k, y + h - b * k, s.w * k, s.h * k); }
  else if (!s && !String(key || '').startsWith('s:')) g.drawImage(person(key || 'p:0:0:0:0', fr % 2), x, y, w, h);
}
const sheets = {}; let repaint = 0;
// A picture has a size before it has arrived in full, and drawing it then gives nothing. So a sheet has no size until it can be drawn.
const WIDE = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'naturalWidth').get, WHOLE = {get() { return this.complete ? WIDE.call(this) : 0; }};
function sheet(f) { return sheets[f] ||= Object.assign(Object.defineProperty(new Image(), 'naturalWidth', WHOLE), {src: f.startsWith('data:') ? f : 'sprites/' + f, onload() { map.dirty = lmap.dirty = true; clearTimeout(repaint); repaint = setTimeout(() => paintSprites(document), 30); }}); }
function paintSprites(root) {
  paintMaps(root);
  for (const c of root.querySelectorAll('canvas[data-sp]')) { const g = c.getContext('2d'); c.width = 64; c.height = 72; drawPerson(g, c.dataset.sp, 0, 10, 6, 44, 62); }
  for (const c of root.querySelectorAll('canvas[data-pl]')) { const im = placeIcon(c.dataset.pl); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); }
  for (const c of root.querySelectorAll('canvas[data-ter]')) { c.width = 48; c.height = 36; const w = new WorldCanvas(4, 3); w.grid.fill(+c.dataset.ter); w.redraw(); c.getContext('2d').drawImage(w.cv, 0, 0); }
}
const spr = (k, cls = '') => html`<canvas class="sp ${cls}" data-sp="${k || 'p:0:0:0:0'}" aria-hidden="true"></canvas>`;

/* ---------- small form pieces ---------- */
const fid = p => 'f-' + p.replace(/[^a-z0-9]/gi, '-');
function field(path, label, val, o = {}) {
  const a = html`id="${fid(path)}" data-set="${path}" ${o.type == 'number' ? html`data-t="n"` : ''}`;
  const inner = o.area ? html`<textarea ${a} rows="${o.rows || 2}" placeholder="${o.ph || ''}">${val ?? ''}</textarea>`
    : o.opts ? html`<select ${a}>${o.opts.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return html`<option value="${v}" ${String(val ?? '') === String(v) ? new Safe('selected') : ''}>${t}</option>`; })}</select>`
      : html`<input ${a} type="${o.type || 'text'}" value="${val ?? ''}" placeholder="${o.ph ?? ''}" ${o.list ? html`list="${o.list}"` : ''} ${o.type == 'number' ? new Safe('inputmode="numeric" step="any"') : ''} autocomplete="off">`;
  return html`<label class="fld ${o.cls || ''}"><span>${label}</span>${inner}</label>`;
}
const check = (path, label, on) => html`<label class="chk"><input type="checkbox" id="${fid(path)}" data-set="${path}" data-t="b" ${on ? new Safe('checked') : ''}><span>${label}</span></label>`;
const btn = (act, arg, label, cls = '', o = '') => html`<button type="button" class="${cls}" data-act="${act}" data-arg="${arg ?? ''}" ${o}>${label}</button>`;
const secretBox = (path, label, val, ph) => ui.safe ? '' : html`<div class="secret">${field(path, label, val, {area: 1, ph})}</div>`;

/* ---------- lookups ---------- */
const sessionsOf = g => all('sessions').filter(s => s.group == g).sort((a, b) => num(b.n) - num(a.n));
const groupOfChar = id => all('groups').find(g => (g.members || []).includes(id));
const groupsOfNpc = id => all('groups').filter(g => (g.npcs || []).some(n => n.id == id));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const visible = p => !(ui.safe && p.hidden);
function whereIs(o) {
  const p = all('places').filter(visible).sort((a, b) => dist(a, o) - dist(b, o))[0], r = all('regions').filter(r => !r.sea).sort((a, b) => dist(a, o) - dist(b, o))[0];
  const land = r ? ', ' + r.name : ''; if (p && dist(p, o) < 4) return p.name + land; if (p && dist(p, o) < 11) return 'near ' + p.name + land; return r ? 'in ' + r.name : 'on the map';
}
// the pack's other markers (extra towns, caves, flags) can stand for a place too
const moreMarkers = () => PACK.items.filter(s => s.k == 'map-marker' && !Object.values(MARKERS).includes(s.id));
const markerOpts = () => [...Object.entries(PLACES).map(([k, v]) => [k, v[0]]), ...moreMarkers().map(s => [s.id, s.name])], markerName = k => PLACES[k]?.[0] || PACK.by.get(k)?.name;
const placeOpts = () => [['', 'Where the group is now'], ...all('places').sort(byName).map(p => [p.id, p.name])];
const ago = d => { if (!d) return ''; const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'}); };
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };

/* ---------- group page ---------- */
const hpBar = (cur, max) => { const p = Math.max(0, Math.min(100, cur / Math.max(1, max) * 100)); return html`<i class="bar"><i style="width:${p}%;background:${p > 50 ? '#5fb865' : p > 25 ? '#e0a63a' : '#d9513c'}"></i></i>`; };
const curHp = (c, max) => c.hpNow == null || c.hpNow === '' ? max : num(c.hpNow);
function playerCard(c, gid) {
  if (c.card) return html`<li class="pc"><a class="who" href="#c-${c.id}">${spr(c.sprite)}<span><b>${c.name || 'Unnamed'}</b><small>${[c.cls, c.species, c.player && 'played by ' + c.player].filter(Boolean).join(' · ')}</small></span></a><div class="hp"><span>${hpBar(curHp(c, c.max), c.max)}<small><b>${curHp(c, c.max)}</b> of ${c.max} HP</small></span></div>${(c.conds || []).length ? html`<p class="tags">${c.conds.map(x => html`<span title="${CONDITIONS[x]}">${x}</span>`)}</p>` : ''}</li>`;
  const k = calcPC(c), hp = curHp(c, k.hp);
  return html`<li class="pc"><a class="who" href="#c-${c.id}">${spr(c.sprite)}<span><b>${c.name || 'Unnamed'}</b><small>${k.classText}${c.species ? ' · ' + c.species : ''}${c.player ? ' · played by ' + c.player : ''}</small></span></a>
  <div class="hp">${isPlayer() ? '' : html`<button type="button" data-act="hp" data-arg="${c.id}|-1" aria-label="Take 1 damage">−</button>`}<span>${hpBar(hp, k.hp)}<small><b>${hp}</b> of ${k.hp} HP${num(c.temp) ? ' +' + c.temp + ' temporary' : ''}</small></span>${isPlayer() ? '' : html`<button type="button" data-act="hp" data-arg="${c.id}|1" aria-label="Heal 1">+</button>`}</div>
  <dl class="mini">${[['AC', k.ac], ['Initiative', sign(k.init)], ['Speed', k.speed], ['Passive', k.passive], ...ABIL.map((a, i) => [a.slice(0, 3), sign(k.m[i])])].map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>
  ${(c.conds || []).length || num(c.exhaustion) ? html`<p class="tags">${(c.conds || []).map(x => html`<span title="${CONDITIONS[x]}">${x}</span>`)}${num(c.exhaustion) ? html`<span>Exhaustion ${c.exhaustion}</span>` : ''}</p>` : ''}
  ${gid ? btn('leave', gid + '|' + c.id, 'Remove from group', 'quiet') : ''}</li>`;
}
function sessionItem(s, g) {
  const key = 'sessions/' + s.id, ed = ui.edit.has(key) && !ui.safe, p = get('places', s.place);
  if (ed) return html`<li class="ses editing"><div class="grid2">${field(key + '/title', 'Title', s.title, {ph: 'What was this session about?'})}${field(key + '/date', 'Date played', s.date, {type: 'date'})}
    ${field(key + '/place', 'Where it ended', s.place, {opts: placeOpts()})}${field(key + '/when', 'Date in the world', s.when, {ph: 'Year 402, winter'})}</div>
    ${field(key + '/summary', 'What happened', s.summary, {area: 1, rows: 3})}${field(key + '/ending', 'How it ended', s.ending, {area: 1, rows: 2, ph: 'The last scene, so you can pick up from there'})}
    ${secretBox(key + '/notes', 'Master’s notes', s.notes, 'Only for you')}
    <div class="row">${btn('done', key, 'Done', 'main')}${btn('pinSession', s.id, 'Pick the spot on the map')}${btn('del', key, 'Delete session', 'quiet')}</div></li>`;
  return html`<li class="ses"><button type="button" class="dot" data-act="fly" data-arg="${s.x ?? g.x},${s.y ?? g.y}" aria-label="Show session ${s.n} on the map" style="background:${g.color}">${s.n}</button>
    <div><h4>${s.title || 'Session ' + s.n}</h4><small>${[ago(s.date), s.when, p && visible(p) ? p.name : ''].filter(Boolean).join(' · ')}</small>${paras(s.summary)}${s.ending ? html`<p class="end"><b>Ended:</b> ${s.ending}</p>` : ''}
    ${s.notes && !ui.safe ? html`<div class="secret read"><b>Your notes</b>${paras(s.notes)}</div>` : ''}${ui.safe ? '' : btn('edit', key, 'Edit session', 'quiet')}</div></li>`;
}
function groupView(g) {
  const ss = sessionsOf(g.id), last = ss[0], key = 'groups/' + g.id, mem = (g.members || []).map(i => get('chars', i)).filter(Boolean), npcs = (g.npcs || []).map(n => ({n, c: get('chars', n.id)})).filter(x => x.c && !(ui.safe && x.c.unknown));
  const spare = all('chars').filter(c => c.kind == 'pc' && !(g.members || []).includes(c.id)).sort(byName), spareN = all('chars').filter(c => c.kind == 'npc' && !npcs.some(x => x.c.id == c.id)).sort(byName), ed = ui.edit.has(key) && !ui.safe;
  return html`<header class="ghead" style="--gc:${g.color}"><div class="flag"></div><div class="gt"><h2>${g.name || 'Unnamed group'}</h2><p>${whereIs(g)[0].toUpperCase() + whereIs(g).slice(1)}</p>${seeMap(mapOfGroup(g)) ? html`<a class="chip" href="#m-${mapOfGroup(g).id}">Open map: ${mapOfGroup(g).name}</a>` : ''}</div>
    <div class="tools">${btn('fly', g.x + ',' + g.y, 'Show on map', ui.full ? '' : 'wideonly')}${btn('full', '', ui.full ? 'Back to map' : 'Open full page')}${ui.safe ? '' : btn(ed ? 'done' : 'edit', key, ed ? 'Done' : 'Edit')}${ui.full ? '' : btn('close', '', '✕', 'x', new Safe('aria-label="Close"'))}</div></header>
  ${ed ? html`<section class="editing"><div class="grid2">${field(key + '/name', 'Group name', g.name)}${field(key + '/leader', 'Shown on the map as', g.leader, {opts: [['', 'First player'], ...mem.map(c => [c.id, c.name])]})}</div>
    <fieldset class="cols"><legend>Banner colour</legend>${COLORS.map(c => html`<button type="button" data-act="color" data-arg="${key}|${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${g.color == c}"></button>`)}</fieldset>
    ${field(key + '/about', 'What this campaign is about', g.about, {area: 1})}<div class="row">${btn('moveGroup', g.id, 'Move on the map')}${btn('delGroup', g.id, 'Delete group', 'quiet')}</div></section>` : g.about ? html`<section class="about">${paras(g.about)}</section>` : ''}
  <div class="gbody"><div>
  <section class="last"><h3>Last session</h3>${last ? html`<h4>${last.title ? last.n + '. ' + last.title : 'Session ' + last.n}</h4><small>${ago(last.date)}</small><p class="big">${last.ending || last.summary || 'Nothing written yet.'}</p>` : html`<p>No sessions yet. The first one starts from the button below.</p>`}${ui.safe ? '' : PL()?.g == g.id ? html`<a class="btnlike" href="#play">Session ${PL().n} is open</a>` : PL() ? '' : btn('playOpen', g.id, last ? 'Start next session' : 'Start first session', 'main big')}</section>
  ${ui.safe ? '' : html`<section class="secret">${field(key + '/next', 'Plan for next time', g.next, {area: 1, rows: 2, ph: 'Scenes, clues, who shows up'})}${field(key + '/notes', 'Master’s notes on this group', g.notes, {area: 1, rows: 3, ph: 'Secrets, promises, loose ends'})}</section>`}
  <section><h3>Timeline</h3>${ss.length ? html`<ol class="tl">${ss.map(s => sessionItem(s, g))}</ol>` : html`<p class="empty">Each session appears here and marks its spot on the map.</p>`}${ui.safe ? '' : btn('newSession', g.id, 'Add a past session', 'quiet')}</section></div>
  <div><section><h3>Players</h3><ul class="pcs">${mem.map(c => playerCard(c, ed ? g.id : ''))}</ul>${mem.length ? '' : html`<p class="empty">Nobody has joined this group yet.</p>`}
    ${ui.safe ? '' : html`<div class="row">${btn('newPC', g.id, 'New player character')}${spare.length ? html`<select data-pick="join" data-arg="${g.id}" aria-label="Add an existing character"><option value="">Add existing…</option>${spare.map(c => html`<option value="${c.id}">${c.name}</option>`)}</select>` : ''}</div>`}</section>
  <section><h3>NPCs in this campaign</h3><ul class="npcs">${npcs.map(({n, c}) => { const k = calcNPC(c); return html`<li><a class="who" href="#c-${c.id}">${spr(c.sprite)}<span><b>${c.name}</b><small>${c.role || c.type || ''}</small>${ui.safe ? '' : html`<small>AC ${k.ac} · ${k.hp} HP · CR ${crText(num(c.cr))}</small>`}</span></a>
    ${ui.safe ? html`<span class="att ${n.att}">${n.att || 'Unknown'}</span>` : html`<select class="att ${n.att}" data-pick="att" data-arg="${g.id}|${c.id}" aria-label="Attitude of ${c.name}">${ATT.map(a => html`<option ${a == (n.att || 'Unknown') ? new Safe('selected') : ''}>${a}</option>`)}</select>${ed ? btn('dropNpc', g.id + '|' + c.id, 'Remove', 'quiet') : ''}`}</li>`; })}</ul>${npcs.length ? '' : html`<p class="empty">No NPCs linked yet.</p>`}
    ${ui.safe ? '' : html`<div class="row">${btn('newNPC', g.id, 'New NPC')}${btn('srd', 'mon|' + g.id, 'From a monster…')}${spareN.length ? html`<select data-pick="meet" data-arg="${g.id}" aria-label="Add an existing NPC"><option value="">Add existing…</option>${spareN.map(c => html`<option value="${c.id}">${c.name}</option>`)}</select>` : ''}</div>`}</section></div></div>`;
}

/* ---------- places and lands ---------- */
function thingView(col, o) {
  const key = col + '/' + o.id, pl = col == 'places', ed = !ui.safe && (ui.edit.has(key) || ui.route.v == 'build');
  const visits = pl ? all('sessions').filter(s => s.place == o.id) : [], folk = pl ? all('chars').filter(c => c.home == o.id && !(ui.safe && c.unknown)) : all('places').filter(p => p.region == o.id && visible(p)).sort(byName);
  return html`<header class="ghead plain">${pl ? html`<canvas data-pl="${o.kind}" class="pli" aria-hidden="true"></canvas>` : ''}<div class="gt"><h2>${o.name || 'Unnamed'}</h2><p>${pl ? [markerName(o.kind), get('regions', o.region)?.name].filter(Boolean).join(' · ') : o.sub || 'Land'}</p></div><div class="tools">${ui.route.v == 'build' || ui.safe ? '' : btn(ed ? 'done' : 'edit', key, ed ? 'Done' : 'Edit')}${btn('close', '', '✕', 'x', new Safe('aria-label="Close"'))}</div></header>
  ${ed ? html`<section class="editing">${field(key + '/name', 'Name', o.name)}${pl ? html`<div class="grid2">${field(key + '/kind', 'Drawn as', o.kind, {opts: markerOpts()})}${field(key + '/region', 'Land', o.region, {opts: [['', 'None'], ...all('regions').map(r => [r.id, r.name])]})}</div>${check(key + '/hidden', 'Hidden from players', o.hidden)}` : html`${field(key + '/sub', 'Short description', o.sub)}<div class="grid2">${field(key + '/size', 'Text size on the map', o.size, {type: 'number', ph: '26'})}${check(key + '/sea', 'This is a sea', o.sea)}</div>`}
    ${field(key + '/text', 'What everyone knows', o.text, {area: 1, rows: 4})}${secretBox(key + '/secret', 'Master only', o.secret, 'Secrets and hooks')}<div class="row">${btn('del', key, 'Delete', 'quiet')}</div></section>`
      : html`<section>${paras(o.text)}${o.text ? '' : html`<p class="empty">Nothing written yet.</p>`}${o.secret && !ui.safe ? html`<div class="secret read"><b>Master only</b>${paras(o.secret)}</div>` : ''}</section>`}
  ${pl ? mapsAt(o) : ''}
  ${pl && visits.length ? html`<section><h3>Sessions here</h3><ul class="links">${visits.map(s => { const g = get('groups', s.group); return g ? html`<li><a href="#g-${g.id}"><i style="background:${g.color}"></i>${g.name}, session ${s.n}: ${s.title}</a></li>` : ''; })}</ul></section>` : ''}
  ${folk.length ? html`<section><h3>${pl ? 'People here' : 'Places'}</h3><ul class="links">${folk.map(c => html`<li><a href="#${pl ? 'c' : 'p'}-${c.id}">${c.name}</a></li>`)}</ul></section>` : ''}`;
}

/* ---------- character sheets ---------- */
const rb = (label, expr, txt, cls = '') => html`<button type="button" class="roll ${cls}" data-act="roll" data-arg="${label}|${expr}" title="Roll ${expr}">${txt}</button>`;
const d20 = (label, b, txt, cls) => rb(label, `1d20 ${b < 0 ? '-' : '+'} ${Math.abs(b)}`, txt ?? sign(b), cls);
const pips = (n, used, act, arg, label) => html`<span class="pips" role="group" aria-label="${label}">${Array.from({length: n}, (_, i) => html`<button type="button" data-act="${act}" data-arg="${arg}|${i}" aria-pressed="${i < used}" aria-label="${label} ${i + 1}"></button>`)}</span>`;
function dicey(t, name) {
  return paras(t).map(p => new Safe(p.s.replace(/(Attack Roll:\s*)([+−-]\d+)/g, (_, a, b) => a + d20(name, +b.replace('−', '-'), b).s).replace(/\((\d+d\d+(?:\s*[+−-]\s*\d+)?)\)/g, (_, e) => '(' + rb(name, e, e).s + ')')));
}
const vital = (l, v, extra = '') => html`<div class="vital"><dt>${l}</dt><dd>${v}</dd>${extra}</div>`;
function hpBox(c, max) {
  const hp = curHp(c, max), down = c.kind == 'pc' && hp <= 0;
  return html`<section class="hpbox"><div class="hpn"><b data-c="hp">${hp}</b><span>of ${max} Hit Points${num(c.temp) ? `, plus ${c.temp} temporary` : ''}</span>${hpBar(hp, max)}</div>
    ${isPlayer() ? html`<p class="tip">The master changes these when you’re hurt or healed. If you drink a potion or cast a healing spell, tell them.</p>` : html`<div class="row"><label class="fld amt"><span>Amount</span><input type="number" id="amt-${c.id}" inputmode="numeric" min="0" value="${ui.amount[c.id] ?? ''}" data-amt="${c.id}"></label>${btn('dmg', c.id, 'Damage', 'red')}${btn('heal', c.id, 'Heal', 'main')}${btn('temp', c.id, 'Temporary')}</div>`}
    ${down ? html`<div class="death"><p>At 0 Hit Points, roll a d20 each turn. 10 or higher is a success. Three successes and you’re stable, three failures and you die.</p>${isPlayer() ? html`${A.gDeath && playing() ? btn('gDeath', c.id, 'Roll death save', 'main') : ''}<span>Successes ${num(c.ds?.ok)} of 3</span><span>Failures ${num(c.ds?.no)} of 3</span></div>` : html`${rb('Death save', '1d20', 'Roll death save')}<span>Successes ${pips(3, num(c.ds?.ok), 'ds', c.id + '|ok', 'Success')}</span><span>Failures ${pips(3, num(c.ds?.no), 'ds', c.id + '|no', 'Failure')}</span></div>`}` : ''}</section>`;
}
// one button for each kind of Hit Die
const hitDice = (c, k) => html`<p class="mid">${Object.entries(k.dice).map(([d, n]) => { const left = n - num(c.hdUsed?.[d]); return html`<button type="button" data-act="hd" data-arg="${c.id}|${d}" ${left <= 0 ? new Safe('disabled') : ''}>Spend a d${d} Hit Die</button> <small>${left} of ${n} left</small> `; })}</p>`;
const condBox = c => html`<section><h3>Conditions</h3><div class="chips">${Object.entries(CONDITIONS).map(([n, t]) => html`<button type="button" data-act="cond" data-arg="${c.id}|${n}" aria-pressed="${(c.conds || []).includes(n)}" title="${t}">${n}</button>`)}</div>
  ${(c.conds || []).map(n => html`<p class="tip"><b>${n}:</b> ${CONDITIONS[n]}</p>`)}<div class="row mid">Exhaustion ${pips(6, num(c.exhaustion), 'exh', c.id, 'Exhaustion level')}${num(c.exhaustion) ? html`<small>−${num(c.exhaustion) * 2} on d20 rolls, −${num(c.exhaustion) * 5} feet</small>` : ''}</div></section>`;
function sheetHead(c, sub) {
  const g = c.kind == 'pc' ? groupOfChar(c.id) : null, ed = ui.edit.has('chars/' + c.id) && !locked(c);
  return html`<header class="shead">${spr(c.sprite, 'lg')}<div class="gt"><h2>${c.name || 'Unnamed'}</h2><p>${sub}</p>${g ? html`<a class="chip" href="#g-${g.id}"><i style="background:${g.color}"></i>${g.name}</a>` : groupsOfNpc(c.id).map(g => html`<a class="chip" href="#g-${g.id}"><i style="background:${g.color}"></i>${g.name}</a>`)}</div>
  <div class="tools">${btn('back', '', 'Back')}${locked(c) ? '' : btn(ed ? 'done' : 'edit', 'chars/' + c.id, ed ? 'Done editing' : 'Edit character', ed ? 'main' : '')}</div></header>`;
}
function pcSheet(c) {
  if (c.card) return html`${sheetHead(c, [c.cls, c.species, c.player && 'played by ' + c.player].filter(Boolean).join(' · '))}<div class="cols3"><section><h3>Hit Points</h3>${hpBar(curHp(c, c.max), c.max)}<p>${curHp(c, c.max)} of ${c.max}</p><p class="empty">Only ${c.player || 'their player'} and the master can open this sheet.</p></section></div>`;
  const k = calcPC(c), key = 'chars/' + c.id, showMagic = c.magic && !(locked(c) && !c.magicKnown);
  const uses = (c.features || []);
  return html`${sheetHead(c, [k.classText, c.species, c.background, c.player && 'played by ' + c.player].filter(Boolean).join(' · '))}
  <div class="psheet"><dl class="vitals">${vital('Armor Class', k.ac)}${vital('Initiative', d20('Initiative', k.init - k.down, sign(k.init)))}${vital('Speed', k.speed + ' ft.')}${vital('Proficiency', sign(k.pb))}${vital('Passive Perception', k.passive)}${vital('Inspiration', btn('toggle', key + '|insp', c.insp ? 'Yes' : 'No', c.insp ? 'main' : ''))}</dl>
  <div class="abils">${ABIL.map((a, i) => html`<div><h4>${a}</h4>${d20(a + ' check', k.m[i] - k.down, sign(k.m[i]), 'huge')}<small>Score ${num(c.ab?.[i], 10)}</small><span>Save ${d20(a + ' save', k.saves[i] - k.down, sign(k.saves[i]))}${k.saveProf.includes(i) ? html`<i class="tr" title="Trained: includes your Proficiency Bonus"></i>` : ''}</span></div>`)}</div>
  <div class="cols3"><div>${hpBox(c, k.hp)}
    <section><h3>Rest</h3>${isPlayer() ? PL()?.rest ? hitDice(c, k) : html`<p>${Object.entries(k.dice).map(([d, n]) => html`<b>${n - num(c.hdUsed?.[d])}</b> of ${n} d${d} Hit Dice left. `)}</p><p class="tip">The master starts a rest for the whole group. During a short rest you can spend Hit Dice here to heal.</p>` : html`<div class="row">${btn('rest', c.id + '|short', 'Short rest')}${btn('rest', c.id + '|long', 'Long rest')}</div>${hitDice(c, k)}`}</section>
    ${condBox(c)}</div>
  <div><section class="s-atk"><h3>Attacks</h3><ul class="atk">${(c.attacks || []).map(a => { const x = calcAttack(c, k, a); return html`<li><b>${a.name}</b>${d20(a.name + ' attack', x.hit - k.down, sign(x.hit) + ' to hit')}${rb(a.name + ' damage', x.dmg, x.dmg)}<small>${[a.type, a.note].filter(Boolean).join(' · ')}</small></li>`; })}</ul>${(c.attacks || []).length ? '' : html`<p class="empty">Add weapons under Edit character.</p>`}</section>
    ${showMagic ? magicBox(c, k) : ''}
    <section><h3>Features</h3>${uses.length ? uses.map((f, i) => html`<details ${ui.open.has(c.id + 'f' + i) ? new Safe('open') : ''} data-open="${c.id}f${i}"><summary>${f.name || 'Feature'}${num(f.max) ? pips(Math.min(20, num(f.max)), num(f.used), 'use', c.id + '|' + i, 'Use') : ''}</summary>${paras(f.text)}${num(f.max) ? html`<small>Comes back after a ${f.reset == 'short' ? 'short' : 'long'} rest</small>` : ''}</details>`) : html`<p class="empty">Class and species features go here.</p>`}</section>
    <section><h3>Carried</h3>${(c.items || []).length ? html`<ul class="items">${c.items.map(i => html`<li><span>${i.name}${num(i.qty, 1) != 1 ? ' × ' + i.qty : ''}${i.att ? html` <em>attuned</em>` : ''}</span><small>${i.note || ''}</small></li>`)}</ul>` : html`<p class="empty">Nothing yet.</p>`}<small>${(c.items || []).reduce((a, i) => a + num(i.wt) * num(i.qty, 1), 0)} of ${k.carry} lb. carried${['pp', 'gp', 'ep', 'sp', 'cp'].filter(x => num(c.coins?.[x])).map(x => ` · ${c.coins[x]} ${x.toUpperCase()}`)}</small></section></div>
  <div><section class="s-skill"><h3>Skills</h3><ul class="skills">${Object.entries(SKILLS).map(([n, a]) => html`<li><i class="tr t${num(c.skills?.[n])}"></i><span>${n} <small>${AB[a]}</small></span>${d20(n, k.skills[n] - k.down, sign(k.skills[n]))}</li>`)}</ul></section>
    ${(c.custom || []).length ? html`<section><h3>More</h3><dl class="kv">${c.custom.map(x => html`<div><dt>${x.name}</dt><dd>${x.val}</dd></div>`)}</dl></section>` : ''}
    <section><h3>About</h3><dl class="kv">${[['Alignment', c.align], ['Languages', c.langs], ['Tools and training', c.tools]].filter(x => x[1]).map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>${paras(c.story)}${field(key + '/notes', 'Notes', c.notes, {area: 1, rows: 3})}</section>
    ${secretBox(key + '/secret', 'Master only', c.secret, 'What the player doesn’t know')}</div></div></div>`;
}
function magicBox(c, k) {
  const pact = k.pact;
  return html`<section class="magic"><h3>Magic</h3>${c.magicKnown ? '' : html`<p class="tip">Secret: the other players don’t know. Someone may see a spell being cast.</p>`}
    ${k.cast.map(x => html`<p>${k.cast.length > 1 ? x.name + ': ' : ''}Save DC <b>${x.dc}</b>, spell attack ${d20('Spell attack', x.atk - k.down)}</p>`)}${k.cast.length ? '' : html`<p class="tip">None of this character’s classes cast spells, so there are no spell slots.</p>`}
    ${k.slots.map((n, i) => html`<div class="slot"><span>Level ${i + 1}</span>${pips(n, num(c.slotUsed?.[i + 1]), 'slot', c.id + '|' + (i + 1), 'Level ' + (i + 1) + ' slot')}</div>`)}${pact ? html`<div class="slot"><span>Pact, level ${pact.lv}</span>${pips(pact.n, num(c.slotUsed?.p), 'slot', c.id + '|p', 'Pact slot')}</div>` : ''}
    ${[...(c.spells || [])].map((s, i) => ({s, i})).sort((a, b) => num(a.s.lv) - num(b.s.lv) || byName(a.s, b.s)).map(({s, i}) => html`<details data-open="${c.id}s${i}" ${ui.open.has(c.id + 's' + i) ? new Safe('open') : ''}><summary>${s.name} <small>${num(s.lv) ? 'level ' + s.lv : 'cantrip'}${s.conc ? ', Concentration' : ''}</small></summary><small>${[s.time, s.range, s.dur, s.comp].filter(Boolean).join(' · ')}</small>${paras(s.desc)}</details>`)}
    ${locked(c) ? '' : btn('srd', 'spell|' + c.id, 'Add a spell…')}</section>`;
}
function npcSheet(c) {
  const k = calcNPC(c), key = 'chars/' + c.id, kinds = {trait: 'Traits', action: 'Actions', bonus: 'Bonus Actions', reaction: 'Reactions', legendary: 'Legendary Actions'};
  const tw = x => typeof Lang != 'undefined' && x ? Lang.tr(x) : x, sub = [c.role, [c.size, c.type].filter(Boolean).map(tw).join(' '), tw(c.align)].filter(Boolean).join(' · ');
  if (ui.safe) return html`${sheetHead(c, c.role || '')}<div class="cols3"><section>${paras(c.story)}</section></div>`;
  return html`${sheetHead(c, sub)}
  <dl class="vitals">${vital('Armor Class', k.ac)}${vital('Initiative', d20('Initiative', k.init))}${vital('Speed', k.speed)}${vital('Challenge', crText(num(c.cr)), html`<small>${k.xp.toLocaleString()} XP</small>`)}${vital('Passive Perception', k.passive)}</dl>
  <div class="abils">${ABIL.map((a, i) => html`<div><h4>${a}</h4>${d20(a + ' check', k.m[i], sign(k.m[i]), 'huge')}<small>Score ${num(c.ab?.[i], 10)}</small><span>Save ${d20(a + ' save', k.saves[i])}</span></div>`)}</div>
  <div class="cols3"><div>${hpBox(c, k.hp)}${condBox(c)}</div>
  <div>${Object.entries(kinds).map(([t, l]) => { const a = (c.actions || []).filter(x => (x.kind || 'action') == t); return a.length ? html`<section><h3>${l}</h3>${a.map(x => html`<div class="act"><h4>${x.name}</h4>${dicey(x.text, x.name)}</div>`)}</section>` : ''; })}${(c.actions || []).length ? '' : html`<section><h3>Actions</h3><p class="empty">Add attacks and traits under Edit character.</p></section>`}</div>
  <div><section><h3>About</h3><dl class="kv">${[['Lives in', get('places', c.home)?.name], ['Skills', Object.entries(c.sk || {}).filter(x => x[1] != null).map(([a, b]) => a + ' ' + sign(num(b))).join(', ')], ['Resists', c.res], ['Immune to', c.imm], ['Vulnerable to', c.vul], ['Senses', c.senses], ['Languages', c.langs]].filter(x => x[1]).map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>${paras(c.story)}${field(key + '/notes', 'Notes', c.notes, {area: 1, rows: 3})}</section>
  ${secretBox(key + '/secret', 'Master only', c.secret, 'Goals, lies, secrets')}</div></div>`;
}
// repeating rows: [field, label, options]
function rows(key, list, name, cols, add) {
  return html`${(list || []).map((r, i) => html`<div class="rrow">${cols.map(([f, l, o]) => o == 'check' ? check(`${key}/${name}.${i}.${f}`, l, r[f]) : field(`${key}/${name}.${i}.${f}`, l, r[f], o || {}))}${btn('delRow', `${key}|${name}|${i}`, 'Remove', 'quiet')}</div>`)}${add ? btn('addRow', key + '|' + name, add) : ''}`;
}
function spritePick(c) {
  const key = 'chars/' + c.id, cur = String(c.sprite || 'p:0:0:0:0'), built = cur.startsWith('p:') ? cur.split(':').slice(1) : [0, 0, 0, 0];
  const cyc = [['Clothes', OUTFITS.length], ['Hair', HAIRS.length], ['Skin', SKINS.length], ['Head', HATS.length]];
  return html`<section><h3>Sprite</h3><div class="row mid">${spr(cur, 'lg')}${PACK.items.length ? btn('sprites', c.id, 'Choose a sprite…', 'main') : ''}${btn('maker', c.id, 'Make one from a picture')}${cyc.map(([l, n], i) => btn('look', `${c.id}|${i}|${n}`, 'Change ' + l.toLowerCase()  ))}</div></section>`;
}
function charEdit(c) {
  const key = 'chars/' + c.id, k = c.kind == 'pc' ? calcPC(c) : calcNPC(c), abil = html`<div class="grid6">${ABIL.map((a, i) => field(`${key}/ab.${i}`, a, c.ab?.[i], {type: 'number', ph: '10'}))}</div>`;
  const end = isPlayer() ? '' : html`<section class="secret">${field(key + '/secret', 'Master only', c.secret, {area: 1, rows: 3})}</section><section><div class="row">${btn('copyChar', c.id, 'Make a copy')}${btn('delChar', c.id, 'Delete character', 'quiet')}</div></section>`;
  const endN = html`<section><div class="row">${btn('copyChar', c.id, 'Make a copy')}${btn('delChar', c.id, 'Delete character', 'quiet')}</div></section>`;
  if (c.kind == 'npc') return html`${sheetHead(c, 'Editing')}<div class="cols2"><div><section><h3>Who they are</h3>${c.name || !A.npcMake ? '' : html`<div class="row">${btn('npcMake', c.id, 'Make one up for me', 'main')}</div>`}<div class="grid2">${field(key + '/name', 'Name', c.name)}${field(key + '/role', 'Role', c.role, {ph: 'Innkeeper, spy, dragon'})}${field(key + '/home', 'Lives in', c.home, {opts: [['', 'Nowhere yet'], ...all('places').sort(byName).map(p => [p.id, p.name])]})}</div>${check(key + '/unknown', 'Players haven’t met them yet', c.unknown)}${field(key + '/story', 'What players may know', c.story, {area: 1, rows: 3})}${field(key + '/secret', 'Only for you', c.secret, {area: 1, rows: 3, ph: 'What they want, what they hide'})}</section></div><div>${spritePick(c)}</div></div>
    <details class="more" data-open="${key}/more" ${ui.open.has(key + '/more') ? new Safe('open') : ''}><summary>More details: numbers, attacks and traits</summary><div class="cols2"><div><section><div class="grid2">${field(key + '/type', 'Creature type', c.type, {ph: 'humanoid'})}${field(key + '/size', 'Size', c.size, {opts: ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']})}${field(key + '/align', 'Alignment', c.align)}</div></section>
    <section><h3>Numbers</h3>${abil}<div class="grid4">${field(key + '/ac', 'Armor Class', c.ac, {type: 'number', ph: '10'})}${field(key + '/hpMax', 'Hit Points', c.hpMax, {type: 'number', ph: '4'})}${field(key + '/cr', 'Challenge', c.cr, {opts: Object.keys(CR_XP).sort((a, b) => a - b).map(x => [x, crText(+x)])})}${field(key + '/init', 'Initiative', c.init, {type: 'number', ph: String(k.m[1])})}</div><div class="grid2">${field(key + '/speedText', 'Speed', c.speedText, {ph: '30 ft.'})}${field(key + '/senses', 'Senses', c.senses)}${field(key + '/langs', 'Languages', c.langs)}${field(key + '/res', 'Resists', c.res)}${field(key + '/imm', 'Immune to', c.imm)}${field(key + '/vul', 'Vulnerable to', c.vul)}</div>
    <h4>Saving throws</h4><div class="grid6">${ABIL.map((a, i) => field(`${key}/sv.${AB[i]}`, a, c.sv?.[AB[i]], {type: 'number', ph: String(k.m[i])}))}</div><h4>Skills</h4><div class="grid4">${Object.entries(SKILLS).map(([n, a]) => field(`${key}/sk.${n}`, n, c.sk?.[n], {type: 'number', ph: String(k.m[a])}))}</div></section></div>
    <div><section><h3>Traits and actions</h3>${rows(key, c.actions, 'actions', [['name', 'Name'], ['kind', 'Kind', {opts: [['action', 'Action'], ['trait', 'Trait'], ['bonus', 'Bonus Action'], ['reaction', 'Reaction'], ['legendary', 'Legendary']]}], ['text', 'Text', {area: 1, rows: 3, ph: 'Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) Bludgeoning damage.', cls: 'wide'}]], 'Add a trait or action')}</section>${endN}</div></div></details>`;
  return html`${sheetHead(c, 'Editing')}<div class="cols2"><div><section><h3>Who they are</h3><div class="grid2">${field(key + '/name', 'Name', c.name)}${field(key + '/player', 'Played by', c.player)}${field(key + '/species', 'Species', c.species, {list: 'dl-species'})}${field(key + '/background', 'Background', c.background)}${field(key + '/align', 'Alignment', c.align, {ph: 'Neutral Good'})}${field(key + '/speed', 'Speed in feet', c.speed, {type: 'number', ph: '30'})}</div>${field(key + '/story', 'Story', c.story, {area: 1, rows: 3})}</section>${spritePick(c)}
    <section><h3>Class and level</h3><p class="tip">New to this? Fighter and Rogue are the simplest to play. Classes that cast spells need magic turned on below.</p>${rows(key, c.classes, 'classes', [['name', 'Class', {list: 'dl-class'}], ['lv', 'Level', {type: 'number', ph: '1'}], ['sub', 'Subclass', {ph: 'From level 3'}], ['hd', 'Hit Die', {type: 'number', ph: '8'}], ['cast', 'Spellcasting', {opts: [['', 'As the class'], ['none', 'None'], ['full', 'Full'], ['half', 'Half'], ['pact', 'Pact']]}]], 'Add a class')}</section>
    <section><h3>Ability scores</h3>${abil}<p class="tip">A quick set for a new character: 15, 14, 13, 12, 10 and 8 in any order, then the background’s increases.</p><h4>Skills</h4><div class="chips">${Object.keys(SKILLS).map(n => { const v = num(c.skills?.[n]); return html`<button type="button" data-act="skill" data-arg="${c.id}|${n}" class="s${v}" aria-pressed="${v > 0}">${n}${['', ' · trained', ' · expert'][v]}</button>`; })}</div><h4>Trained saving throws</h4><div class="chips">${ABIL.map((a, i) => html`<button type="button" data-act="save" data-arg="${c.id}|${i}" aria-pressed="${k.saveProf.includes(i)}">${a}</button>`)}</div></section>
    <section class="magic"><h3>Magic</h3>${isPlayer() ? html`<p class="tip">${c.magic ? c.magicKnown ? '' : 'The other players don’t know you can use magic.' : 'The master decides who can use magic.'}</p>` : check(key + '/magic', 'This character can use magic', c.magic)}${c.magic ? isPlayer() ? '' : check(key + '/magicKnown', 'The other players know', c.magicKnown) : k.cast.length ? html`<p class="tip">${k.cast.map(x => x.name).join(' and ')} casts spells, but magic is off, so the sheet hides it. Most people in this world think magic isn’t real.</p>` : ''}${c.magic ? html`${rows(key, c.spells, 'spells', [['name', 'Spell'], ['lv', 'Level', {type: 'number', ph: '0'}], ['desc', 'What it does', {area: 1, cls: 'wide'}]], 'Write your own spell')}${btn('srd', 'spell|' + c.id, 'Add from the rules…')}` : ''}</section></div>
  <div><section><h3>Armor and defence</h3><div class="grid2">${field(key + '/armor', 'Armor', c.armor || 'No armor', {opts: Object.keys(ARMOR)})}${field(key + '/acBonus', 'Extra AC', c.acBonus, {type: 'number', ph: '0'})}</div>${check(key + '/shield', 'Carries a shield (+2)', c.shield)}<p class="tip">Total: AC <b data-c="ac">${k.ac}</b>, <b data-c="mhp">${k.hp}</b> Hit Points, Proficiency <b data-c="pb">${sign(k.pb)}</b>.</p></section>
    <section><h3>Attacks</h3>${rows(key, c.attacks, 'attacks', [['name', 'Name'], ['dmg', 'Damage dice', {ph: '1d8'}], ['type', 'Damage type'], ['kind', 'Uses', {opts: [['', 'Strength'], ['f', 'Best of Strength or Dexterity'], ['r', 'Dexterity']]}], ['bonus', 'Magic bonus', {type: 'number', ph: '0'}], ['note', 'Notes']])}<div class="row"><select data-pick="weapon" data-arg="${c.id}" aria-label="Add a weapon"><option value="">Add a weapon…</option>${WEAPONS.map((w, i) => html`<option value="${i}">${w[0]} (${w[1]})</option>`)}</select>${btn('addRow', key + '|attacks', 'Add your own')}</div></section>
    <section><h3>Features</h3>${rows(key, c.features, 'features', [['name', 'Name'], ['max', 'Uses', {type: 'number', ph: 'No limit'}], ['reset', 'Comes back after', {opts: [['long', 'Long rest'], ['short', 'Short rest']]}], ['text', 'What it does', {area: 1, cls: 'wide'}]], 'Add a feature')}</section>
    <section><h3>Carried</h3>${rows(key, c.items, 'items', [['name', 'Item'], ['qty', 'How many', {type: 'number', ph: '1'}], ['wt', 'Pounds each', {type: 'number', ph: '0'}], ['note', 'Notes'], ['att', 'Attuned', 'check']], 'Add an item')}<div class="grid5">${[['pp', 'Platinum'], ['gp', 'Gold'], ['ep', 'Electrum'], ['sp', 'Silver'], ['cp', 'Copper']].map(([a, b]) => field(`${key}/coins.${a}`, b, c.coins?.[a], {type: 'number', ph: '0'}))}</div></section>
    <section><h3>Languages and tools</h3>${field(key + '/langs', 'Languages', c.langs, {ph: 'Common, Isteroth'})}${field(key + '/tools', 'Tools and training', c.tools)}</section>
    <section><h3>Your own stats</h3><p class="tip">Anything your world adds: sanity, reputation, cold resistance.</p>${rows(key, c.custom, 'custom', [['name', 'Name'], ['val', 'Value']], 'Add a stat')}</section>
    <section><h3>House rules</h3><p class="tip">Leave these empty to use the calculated number.</p><div class="grid5">${[['hp', 'Hit Points', k.hp], ['ac', 'Armor Class', k.ac], ['init', 'Initiative', k.init], ['speed', 'Speed', k.speed], ['pb', 'Proficiency', k.pb]].map(([a, b, p]) => field(`${key}/over.${a}`, b, c.over?.[a], {type: 'number', ph: String(p)}))}</div></section>${end}</div></div>`;
}

/* ---------- people, lore ---------- */
function peopleView() {
  const q = ui.q.toLowerCase(), list = all('chars').filter(c => (ui.kind == 'all' || c.kind == ui.kind) && !(ui.safe && c.unknown) && (!q || Lang.has([c.name, c.role, c.player, c.species, c.type, ...(c.classes || []).map(k => k.name)], q))).sort((a, b) => b.kind.localeCompare(a.kind) || byName(a, b));
  return html`<div class="ptop"><h1>Characters</h1><div class="row">${isPlayer() ? S.me.chars.some(ch) ? '' : btn('newPC', '', 'Create my character', 'main') : ui.safe ? '' : html`${btn('newPC', '', 'New player character', 'main')}${btn('newNPC', '', 'New NPC', 'main')}${btn('srd', 'mon|', 'From a monster…')}${S.me ? btn('sheetOpen', '', 'From a sheet (PDF)…') : ''}`}</div></div>
  <div class="filters"><label class="fld"><span>Search</span><input id="people-q" type="search" value="${ui.q}" data-ui="q" placeholder="Name, class, role"></label><div class="seg" role="group" aria-label="Show">${[['all', 'Everyone'], ['pc', 'Players'], ['npc', 'NPCs']].map(([k, l]) => html`<button type="button" data-act="kind" data-arg="${k}" aria-pressed="${ui.kind == k}">${l}</button>`)}</div></div>
  <ul class="cards">${list.map(c => { const pc = c.kind == 'pc', k = c.card ? {classText: c.cls} : pc ? calcPC(c) : calcNPC(c), gs = pc ? [groupOfChar(c.id)].filter(Boolean) : groupsOfNpc(c.id); return html`<li><a href="#c-${c.id}">${spr(c.sprite, 'lg')}<b>${c.name || 'Unnamed'}</b><small>${pc ? k.classText : c.role || c.type || 'NPC'}</small>${(pc || !ui.safe) && !c.card ? html`<small>AC ${k.ac} · ${k.hp} HP</small>` : ''}<span class="dots">${gs.map(g => html`<i style="background:${g.color}" title="${g.name}"></i>`)}</span></a></li>`; })}</ul>${list.length ? '' : html`<p class="empty">${all('chars').length ? 'Nobody matches that search.' : 'No characters yet. Create the first one above.'}</p>`}`;
}
function loreView() {
  const w = W(), off = num(w.offset), ev = all('events').filter(e => !(ui.safe && e.hidden)).sort((a, b) => num(b.year) - num(a.year)), ex = all('groups').some(g => g.example);
  const wk = 'world/main', ed = ui.edit.has(wk) && !ui.safe;
  return html`<div class="ptop"><h1>${w.name || 'World'}</h1><div class="row">${ui.safe ? '' : btn(ed ? 'done' : 'edit', wk, ed ? 'Done' : 'Edit world details')}</div></div>
  <div class="cols2"><div>${ed ? html`<section class="editing"><div class="grid2">${field(wk + '/name', 'World name', w.name)}${field(wk + '/offset', 'Second calendar is ahead by (years)', w.offset, {type: 'number'})}${field(wk + '/cal1', 'Main calendar', w.cal1, {ph: 'Dynasty year'})}${field(wk + '/cal2', 'Second calendar', w.cal2, {ph: 'Common Era'})}</div>${field(wk + '/text', 'About the world', w.text, {area: 1, rows: 4})}${secretBox(wk + '/secret', 'Master only', w.secret)}</section>` : html`<section class="lead">${paras(w.text)}${w.secret && !ui.safe ? html`<div class="secret read"><b>Master only</b>${paras(w.secret)}</div>` : ''}</section>`}
  <section><h3>World timeline</h3>${ui.safe ? '' : btn('newEvent', '', 'Add an event')}<ol class="years">${ev.map(e => { const k = 'events/' + e.id; return ui.edit.has(k) && !ui.safe ? html`<li class="editing"><div class="grid2">${field(k + '/year', w.cal1 || 'Year', e.year, {type: 'number'})}${field(k + '/title', 'Event', e.title)}</div>${field(k + '/text', 'Details', e.text, {area: 1})}${check(k + '/hidden', 'Hidden from players', e.hidden)}<div class="row">${btn('done', k, 'Done', 'main')}${btn('del', k, 'Delete', 'quiet')}</div></li>`
    : html`<li><span class="yr"><b>${e.year}</b>${off ? html`<small>${num(e.year) + off}</small>` : ''}</span><div><b>${e.title}</b>${e.hidden ? html` <small>hidden</small>` : ''}${paras(e.text)}</div>${ui.safe ? '' : btn('edit', k, 'Edit', 'quiet')}</li>`; })}</ol>${off ? html`<small>Large: ${w.cal1 || 'main calendar'}. Small: ${w.cal2 || 'second calendar'}.</small>` : ''}</section></div>
  <div><section><h3>Lands</h3><ul class="links">${all('regions').sort(byName).map(r => html`<li><a href="#l-${r.id}">${r.name}</a><small>${r.sub || ''}</small></li>`)}</ul></section><section><h3>Places</h3><ul class="links pl">${all('places').filter(visible).sort(byName).map(p => html`<li><a href="#p-${p.id}"><canvas data-pl="${p.kind}" aria-hidden="true"></canvas>${p.name}</a><small>${get('regions', p.region)?.name || ''}${p.hidden ? ' · hidden' : ''}</small></li>`)}</ul></section>
  ${ui.safe ? '' : html`<section><h3>Backup</h3><p>Everything here can be saved to one file and loaded again, here or in a later version of the app.</p><div class="row">${btn('backup', '', 'Save a backup file')}<label class="btnlike">Load a backup<input type="file" id="restore" accept=".json,application/json"></label></div>${ex ? html`<p>The example groups and their characters are only there to show how things work.</p>${btn('noExamples', '', 'Delete the examples')}` : ''}</section>`}
  <section class="credit"><small>This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <a href="https://www.dndbeyond.com/srd">dndbeyond.com/srd</a>. The SRD 5.2.1 is licensed under the <a href="https://creativecommons.org/licenses/by/4.0/legalcode">Creative Commons Attribution 4.0 International License</a>. Condition texts are shortened.</small></section></div></div>`;
}

/* ---------- builder and dice ---------- */
function buildView() {
  const tl = (t, l) => html`<button type="button" data-act="tool" data-arg="${t}" aria-pressed="${ui.tool == t}">${l}</button>`;
  return html`<h2>World builder</h2><div class="seg wrap" role="group" aria-label="Tool">${tl('move', 'Select and move')}${tl('pan', 'Look around')}${tl('paint', 'Paint land')}${tl('fill', 'Fill area')}</div>
  ${ui.tool == 'paint' || ui.tool == 'fill' ? html`${ui.tool == 'paint' ? html`<div class="seg" role="group" aria-label="Brush size">${[1, 3, 5, 9, 15].map(b => html`<button type="button" data-act="brush" data-arg="${b}" aria-pressed="${map.brush == b}">${b}</button>`)}</div>` : html`<p class="tip">Click a patch of land to change all of it.</p>`}
    <div class="ter">${TERRAIN.map((t, i) => html`<button type="button" data-act="terrain" data-arg="${i}" aria-pressed="${map.paint == i}"><canvas data-ter="${i}" aria-hidden="true"></canvas>${t.id}</button>`)}</div>` : html`<p class="tip">${ui.tool == 'move' ? 'Drag places, land names and groups. Click one to edit it.' : 'Drag to look around and scroll or pinch to zoom.'}</p>`}
  <h3>Add to the map</h3><div class="row">${btn('put', 'groups', 'Group')}${btn('put', 'regions', 'Land name')}</div><div class="plg">${Object.entries(PLACES).map(([k, v]) => html`<button type="button" data-act="put" data-arg="places|${k}"><canvas data-pl="${k}" aria-hidden="true"></canvas>${v[0]}</button>`)}${moreMarkers().map(s => html`<button type="button" data-act="put" data-arg="places|${s.id}"><canvas data-pl="${s.id}" aria-hidden="true"></canvas>${s.name}</button>`)}</div>`;
}
function trayView() {
  return html`<div class="dice">${[4, 6, 8, 10, 12, 20, 100].map(d => html`<button type="button" data-act="roll" data-arg="d${d}|1d${d}">d${d}</button>`)}</div><div class="seg" role="group" aria-label="d20 rolls">${[[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']].map(([v, l]) => html`<button type="button" data-act="adv" data-arg="${v}" aria-pressed="${ui.adv == v}">${l}</button>`)}</div>
  <form class="row" id="dform"><input id="dexpr" aria-label="Dice to roll" placeholder="2d6 + 3" autocomplete="off"><button class="main">Roll</button></form>${S.me && !isPlayer() ? html`<label class="chk"><input type="checkbox" id="showrolls" data-show="1" ${ui.show ? new Safe('checked') : ''}><span>Players see my rolls</span></label>` : ''}<ol class="log">${ui.rolls.slice(0, 12).map(r => html`<li class="${r.nat == 20 ? 'crit' : r.nat == 1 ? 'miss' : ''}"><b>${r.total}</b><span>${r.by ? r.by + ': ' : ''}${r.label}<small>${r.detail}</small></span></li>`)}</ol>`;
}
function roll(label, expr) {
  if (S.db?.roll) { const adv = ui.adv; ui.adv = 0; S.db.roll({label, expr, adv, quiet: !isPlayer() && !ui.show}).then(r => { ui.rolls.unshift({...r, by: ''}); ui.rolls.length = Math.min(40, ui.rolls.length); ui.tray = true; render(); }, e => toast(e.code == 'invalid_argument' ? 'That isn’t a roll I can read. Try 2d6 + 3.' : 'That roll didn’t go through. Try again.')); return render(); }
  let r, detail, nat = 0; const m = expr.match(/^1d20\b(.*)$/);
  if (m && ui.adv) { const a = rollDice(expr), b = rollDice(expr), k = (ui.adv > 0) == (a.total >= b.total) ? a : b; r = k; detail = `${ui.adv > 0 ? 'Advantage' : 'Disadvantage'}: ${a.total} and ${b.total}`; ui.adv = 0; }
  else { r = rollDice(expr); if (!r) return toast('That isn’t a roll I can read. Try 2d6 + 3.'); detail = r.parts; }
  if (m) nat = +r.parts.match(/\[(\d+)/)[1];
  if (nat == 20) detail += ' · natural 20'; if (nat == 1) detail += ' · natural 1';
  ui.rolls.unshift({label, total: r.total, detail, nat}); ui.rolls.length = Math.min(40, ui.rolls.length); ui.tray = true; render();
}

/* ---------- drawing the page ---------- */
let downNow = false, queued = 0;
const textual = e => e && (e.tagName == 'TEXTAREA' || (e.tagName == 'INPUT' && !/checkbox|radio|file|button/.test(e.type)));
function mount(el, view, show = true) {
  el.hidden = !show; if (!show) { el._h = null; el.innerHTML = ''; return; }
  const s = String(view); if (el._h === s) return; const a = document.activeElement;
  if (textual(a) && el.contains(a) && !a.dataset.ui && !a.dataset.lui) { // typing: only refresh the calculated numbers, the rest waits
    const t = document.createElement('template'); t.innerHTML = s; for (const n of t.content.querySelectorAll('[data-c]')) { const o = el.querySelector(`[data-c="${n.dataset.c}"]`); if (o) o.textContent = n.textContent; } return;
  }
  const id = el.contains(a) ? a.id || null : null, act = el.contains(a) && !id && a.dataset?.act ? [a.dataset.act, a.dataset.arg] : null, sel = id && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null, top = el.scrollTop, key = el._k == el.dataset.k;
  el._h = s; el.innerHTML = s; el._k = el.dataset.k; el.scrollTop = key ? top : 0; paintSprites(el);
  const f = id ? document.getElementById(id) : act ? [...el.querySelectorAll('[data-act]')].find(b => b.dataset.act == act[0] && b.dataset.arg == act[1]) : null;
  if (f) { f.focus({preventScroll: true}); if (sel) try { f.setSelectionRange(...sel); } catch { } }
}
function render() { if (queued) return; queued = setTimeout(function go() { if (downNow) { queued = setTimeout(go, 70); return; } queued = 0; draw(); }, 0); }
function draw() {
  if (document.readyState == 'loading') return render(); // not all scripts are here yet
  if (isPlayer()) ui.safe = true;
  drawLocal(); const r = ui.route, side = $('#side'), page = $('#page'), ok = S.state == 'ready' || all('world').length;
  document.body.classList.toggle('safe', ui.safe); $('#safe').setAttribute('aria-pressed', ui.safe); $('#safe').textContent = ui.safe ? 'Show my notes' : 'Hide my notes'; $('#home').textContent = W().name || 'World map'; const hl = $('nav a[href="#home"]'), hn = isPlayer() ? 'Home' : 'Sessions'; if (hl && hl.dataset.n != hn) { hl.dataset.n = hn; hl.textContent = hn; }
  for (const a of $$('nav a')) a.toggleAttribute('aria-current', a.hash == '#' + ({s: 'home', sn: 'home', g: 'map', p: 'map', l: 'map', c: 'people', m: 'tools', maps: 'tools', sprites: isPlayer() ? 'sprites' : 'tools', build: 'tools', players: 'tools', cut: 'tools', cutscenes: 'tools', books: isPlayer() ? 'books' : 'tools'}[r.v] || r.v)); drawPlay(r);
  const g = r.v == 'g' && get('groups', r.id), p = r.v == 'p' && get('places', r.id), l = r.v == 'l' && get('regions', r.id), c = r.v == 'c' && get('chars', r.id);
  const sel = r.v == 'build' && ui.sel ? ui.sel.split('/') : null, so = sel && get(...sel);
  const m = seeMap(lm()) ? lm() : null;
  const sideHtml = m ? mapSide(m) : g && !ui.full ? groupView(g) : p && visible(p) ? thingView('places', p) : l ? thingView('regions', l) : so ? sel[0] == 'groups' ? groupView(so) : thingView(...[sel[0], so]) : null;
  Maker.draw(r.v == 'sprites'); Cuts.draw(['cut', 'cutscenes'].includes(r.v) && !ui.safe, r.id);
  const pageHtml = !isPlayer() && ui.safe && ['players', 'build', 'cut', 'cutscenes'].includes(r.v) ? html`<div class="lobby"><h1>Your notes are hidden</h1><p class="tip">This page is only for you, so it stays closed while players can see your screen.</p>${btn('safe', '', 'Show my notes', 'main big')}</div>` : ['s', 'sn'].includes(r.v) ? typeof Table == 'undefined' || isPlayer() ? null : Table.sessionView(r) : r.v == 'home' ? typeof Table == 'undefined' ? null : Table.homeView() : r.v == 'play' ? S.state == 'ready' ? playView() : null : r.v == 'tools' && !isPlayer() ? toolsView() : r.v == 'books' ? Books.view() : r.v == 'people' ? peopleView() : r.v == 'lore' ? loreView() : r.v == 'maps' ? mapsView() : r.v == 'account' && S.me ? accountView() : r.v == 'players' && S.me && !ui.safe ? playersView() : r.v == 'm' && !m && S.state == 'ready' ? html`<p class="empty">This map isn’t here. <a href="#maps">See all maps</a></p>` : g && ui.full ? groupView(g) : c && !(ui.safe && c.unknown) ? ui.edit.has('chars/' + c.id) && !locked(c) ? charEdit(c) : c.kind == 'pc' ? pcSheet(c) : npcSheet(c) : r.v == 'c' && S.state == 'ready' ? html`<p class="empty">This character no longer exists. <a href="#people">See all characters</a></p>` : null;
  side.dataset.k = page.dataset.k = r.v + (r.id || '') + (ui.sel || '') + (m ? (U().sel || '') + U().info : ''); page.classList.toggle('gfull', !!(g && ui.full));
  mount(side, sideHtml, !!sideHtml); mount(page, pageHtml, !!pageHtml); const mk = m && U().build && !ui.safe; mount($('#build'), mk ? mapTools(m) : r.v == 'build' ? buildView() : null, (mk || r.v == 'build') && !ui.safe); $('#build').dataset.k = r.v + U().tool;
  mount($('#tray'), ui.tray ? trayView() : null, ui.tray); $('#dicebtn').setAttribute('aria-expanded', ui.tray);
  const wide = innerWidth >= 800; map.padL = r.v == 'build' && wide ? 312 : 0; map.padR = sideHtml && wide ? side.offsetWidth : 0; map.padB = sideHtml && !wide ? side.offsetHeight : 0;
  if (m) { const a = lmap.padR, b = lmap.padB; lmap.padR = sideHtml && wide ? side.offsetWidth : 0; lmap.padB = sideHtml && !wide ? side.offsetHeight : 0; if (a != lmap.padR || b != lmap.padB) lmap.clamp(); }
  map.tool = r.v == 'build' && !ui.safe ? ui.put ? 'put' : ui.tool : ui.put ? 'put' : 'pan';
  map.regions = all('regions'); map.places = all('places').filter(visible).map(x => ({...x})); map.sel = g ? 'groups/' + g.id : p ? 'places/' + p.id : l ? 'regions/' + l.id : ui.sel || null;
  map.groups = all('groups').map(x => ({...x, sprite: (get('chars', x.leader) || get('chars', x.members?.[0]))?.sprite || 'p:1:0:0:1'}));
  const rg = g || (sel?.[0] == 'groups' && so); map.routes = rg ? [{color: rg.color, pts: [...sessionsOf(rg.id).reverse().filter(s => s.x != null).map(s => [s.x, s.y]), [rg.x, rg.y]]}] : [];
  map.dirty = true;
  const st = $('#status'), bad = S.failed; st.className = bad || ['offline', 'lost'].includes(S.state) ? 'bad' : '';
  st.textContent = S.state == 'offline' ? 'Can’t save here' : S.state == 'lost' ? 'Connection lost' : S.state == 'slow' ? 'Still connecting' : bad ? bad == 'quota_exceeded' ? 'Storage is full' : 'Not saved yet' : S.state == 'loading' ? 'Opening' : S.wait.size || S.busy.size ? 'Saving' : 'Saved';
  const hint = $('#hint'), none = S.state == 'ready' && !all('terrain').length, mh = mapHint(m);
  hint.hidden = !(ui.put || mh || (none && !isPlayer()) || !ok); if (!hint.hidden) { const h = mh || (ui.put ? html`${ui.put.text} ${btn('cancelPut', '', 'Cancel')}` : none ? html`This world is empty. ${btn('newWorld', '', 'Start a new map', 'main')} ${S.me ? html`<label class="btnlike">Load a backup<input type="file" id="restore" accept=".json,application/json"></label>` : ''}` : html`${S.state == 'loading' ? 'Opening the world…' : S.state == 'slow' ? 'The saved world is taking a while to answer. It will appear here as soon as it does.' : 'The saved world can’t be reached. Open this page while signed in to Claude, or reload it.'}`); if (hint._h !== String(h)) { hint._h = String(h); hint.innerHTML = h; } } else hint._h = null;
  $('#undo').disabled = !S.undo.length; $('#redo').disabled = !S.redo.length;
}
let tt; function toast(t, undo) { const e = $('#toast'); e.innerHTML = html`<span>${t}</span>${undo ? btn('undo', '', 'Undo') : ''}`; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 6000); }

/* ---------- map wiring ---------- */
const map = new MapView($('#map'), {
  pick(type, id) { if (ui.route.v == 'build') { ui.sel = type ? type + '/' + id : null; if (type == 'groups') ui.edit.add(ui.sel); return render(); } if (!type) { if (['g', 'p', 'l'].includes(ui.route.v)) go('map'); return; } go({groups: 'g', places: 'p', regions: 'l'}[type] + '-' + id); },
  moved(type, id, x, y) { S.commit([{col: type, id, doc: {...get(type, id), x, y}}], 'move'); },
  put(x, y) { const p = ui.put; ui.put = null; p?.go(x, y); render(); },
  painted(stroke) { const g = map.world.grid, t = [...stroke].map(([i, b]) => [i, b, g[i]]); S.undo.push({label: 'painting', tiles: t}); S.redo = []; saveBands(t.map(x => x[0])); render(); },
  view: remember
});
const BAND = 16;
function saveBands(ix) { const w = map.world; for (const b of new Set(ix.map(i => Math.floor(i / w.w / BAND)))) { const id = 'b' + String(b).padStart(2, '0'); let s = ''; for (let i = b * BAND * w.w; i < Math.min(w.grid.length, (b + 1) * BAND * w.w); i++) s += CODE[w.grid[i]]; S.data.terrain.set(id, {id, t: s}); S.queue('terrain', id, {whole: true}); } }
S.onTiles = list => { const w = map.world, b = [1e9, 1e9, 0, 0]; for (const [i, t] of list) { w.grid[i] = t; const x = i % w.w, y = i / w.w | 0; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } w.redraw(...b); saveBands(list.map(x => x[0])); map.dirty = true; };
function loadTerrain(ids) {
  const w = W(); if (!w.w || !all('terrain').length) return; const first = !map.world || map.world.w != w.w || map.world.h != w.h; if (first) { map.world = new WorldCanvas(w.w, w.h); ids = [...S.data.terrain.keys()]; }
  let lo = 1e9, hi = -1; for (const id of ids) { const d = get('terrain', id); if (!d) continue; const b = +id.slice(1); for (let i = 0; i < d.t.length; i++) map.world.grid[b * BAND * w.w + i] = CODE.indexOf(d.t[i]); lo = Math.min(lo, b * BAND); hi = Math.max(hi, (b + 1) * BAND - 1); }
  if (hi >= 0) map.world.redraw(0, lo, w.w - 1, hi);
  if (first) { let c; try { c = JSON.parse(localStorage.getItem('rpg-cam')); } catch { } if (c && ui.route.v == 'map') [map.cx, map.cy, map.z] = c; else { map.cx = w.w * TILE / 2; map.cy = w.h * TILE / 2; map.z = Math.max(map.minZ, innerWidth < 800 ? map.vh / map.world.cv.height : 0); } map.clamp(); focusRoute(); }
}
function focusRoute() { const r = ui.route, o = r.v == 'g' ? get('groups', r.id) : r.v == 'p' ? get('places', r.id) : r.v == 'l' ? get('regions', r.id) : null; if (o && map.world && !ui.full) { draw(); map.goTo(o.x, o.y, r.v == 'l' ? 1 : Math.max(1.3, map.z)); } }
S.listeners.push((col, ids) => { if (col == 'terrain' || col == 'world') loadTerrain(col == 'terrain' ? ids : []); if (col == 'groups' && ui.route.v == 'g' && !ui.seen) { ui.seen = 1; setTimeout(focusRoute); } render(); });

/* ---------- actions ---------- */
const go = h => { if (location.hash == '#' + h) route(); else location.hash = h; };
function route() {
  if (location.hash == '#mine') { const id = S.me?.chars.find(ch); return location.replace(id ? '#c-' + id : '#people'); }
  const h = location.hash.slice(1) || 'home', m = h.match(/^([gcplm]|cut|sn?)-([a-z0-9]+)$/i); const was = ui.route;
  ui.route = m ? {v: m[1], id: m[2]} : {v: ['home', 'map', 'people', 'lore', 'build', 'maps', 'players', 'sprites', 'play', 'tools', 'cutscenes', 'books', 'account'].includes(h) ? h : 'map'}; ui.sel = null; ui.exit = null; Object.assign(U(), {sel: null, info: false}); if (was.v == 'm' && was.id != ui.route.id && !$('#lmap').hidden) { endWalk(); if (ui.route.v != 'm') U().build = false; } if (ui.route.v != 'g') ui.full = false; if (was.v != 'c') ui.from = '#' + (was.v + (was.id ? '-' + was.id : '')); if (ui.put && !ui.put.stay) ui.put = null;
  S.flushAll(); ui.tray = false; document.activeElement?.blur?.(); draw(); focusRoute();
}
const setDoc = (col, id, ch, label) => S.commit([{col, id, doc: {...get(col, id), ...ch}}], label);
const ch = id => get('chars', id);
const maxHp = c => c.kind == 'pc' ? calcPC(c).hp : calcNPC(c).hp;
// what a rest gives back
function rested(c, long) { const o = {features: (c.features || []).map(f => long || f.reset == 'short' ? {...f, used: 0} : f)}; const u = {...c.slotUsed}; if (long) for (const k in u) u[k] = 0; else if ('p' in u) u.p = 0; o.slotUsed = u; if (long) Object.assign(o, {hpNow: calcPC(c).hp, temp: 0, hdUsed: Object.fromEntries(Object.keys(c.hdUsed || {}).map(k => [k, 0])), exhaustion: Math.max(0, num(c.exhaustion) - 1), ds: {ok: 0, no: 0}}); return o; }
// shows a roll that the server made
function rolled(r) { ui.rolls.unshift(r); ui.rolls.length = Math.min(40, ui.rolls.length); if (typeof Dice != 'undefined') Dice.show(r); render(); }
function hurt(id, n) { const c = ch(id), max = maxHp(c), hp = curHp(c, max); if (n < 0) { let d = -n, t = num(c.temp); const a = Math.min(t, d); t -= a; d -= a; setDoc('chars', id, {temp: t, hpNow: Math.max(0, hp - d)}); } else setDoc('chars', id, {hpNow: Math.min(max, hp + n), ...(hp <= 0 && n ? {ds: {ok: 0, no: 0}} : {})}); }
const amount = id => { const n = Math.abs(Math.round(num(ui.amount[id]))); if (!n) { $('#amt-' + id)?.focus(); return 0; } ui.amount[id] = ''; const i = $('#amt-' + id); if (i) i.value = ''; return n; };
const randomLook = kind => PACK.items.length ? 's:' + (kind == 'pc' ? 'fighter-m' : 'villager-m') : 'p:' + [OUTFITS.length, HAIRS.length, 4, HATS.length].map(n => Math.floor(Math.random() * n)).join(':');
const toggleN = (cur, i) => cur > i ? i : i + 1;
function placeOn(text, fn, stay) { ui.put = {text, go: fn, stay}; }
function removeChar(id) { return [{col: 'chars', id, doc: null}, ...all('tokens').filter(t => t.char == id).map(t => ({col: 'tokens', id: t.id, doc: null})), ...all('groups').filter(g => (g.members || []).includes(id) || (g.npcs || []).some(n => n.id == id)).map(g => ({col: 'groups', id: g.id, doc: {...g, members: (g.members || []).filter(x => x != id), npcs: (g.npcs || []).filter(n => n.id != id)}}))]; }
const A = {
  close() { if (ui.route.v == 'build') { ui.sel = null; render(); } else go('map'); }, back() { const f = ui.from; go(f && f != '#map' && !f.startsWith('#c-') ? f.slice(1) : 'people'); },
  full() { ui.full = !ui.full; if (ui.route.v == 'build') return go('g-' + ui.sel.split('/')[1]); draw(); if (!ui.full) focusRoute(); },
  fly(a) { const [x, y] = a.split(',').map(Number); if (ui.full) { ui.full = false; draw(); } map.goTo(x, y, 2); },
  edit(k) { ui.edit.add(k); render(); }, done(k) { ui.edit.delete(k); render(); },
  undo() { document.activeElement?.blur?.(); const e = S.step('undo', 'redo', 'before'); $('#toast').hidden = true; if (e) render(); }, redo() { document.activeElement?.blur?.(); S.step('redo', 'undo', 'after'); render(); },
  color(a) { const [k, c] = a.split('|'), [col, id] = k.split('/'); setDoc(col, id, {color: c}); },
  del(k) { const [col, id] = k.split('/'), o = get(col, id); S.commit([{col, id, doc: null}]); toast(`Deleted ${o.name || o.title || 'it'}.`, 1); if (['p', 'l'].includes(ui.route.v)) go('map'); ui.sel = null; render(); },
  delGroup(id) { const g = get('groups', id); S.commit([{col: 'groups', id, doc: null}, ...sessionsOf(id).map(s => ({col: 'sessions', id: s.id, doc: null}))]); toast(`Deleted ${g.name} and its sessions. Its characters are kept.`, 1); go(ui.route.v == 'build' ? 'build' : 'map'); },
  delChar(id) { const c = ch(id); S.commit(removeChar(id)); toast(`Deleted ${c.name || 'the character'}.`, 1); go('people'); },
  copyChar(id) { const n = newId(); S.commit([{col: 'chars', id: n, doc: {...structuredClone(ch(id)), name: ch(id).name + ' (copy)', example: null, ...(ch(id).kind == 'npc' ? {unknown: true} : {})}}]); ui.edit.add('chars/' + n); go('c-' + n); },
  newSession(gid) { const g = get('groups', gid), id = newId(), n = Math.max(0, ...sessionsOf(gid).map(s => num(s.n))) + 1; S.commit([{col: 'sessions', id, doc: {group: gid, n, title: '', date: today(), when: '', place: '', summary: '', ending: '', notes: '', x: g.x, y: g.y}}]); ui.edit.add('sessions/' + id); draw(); const f = document.getElementById(fid(`sessions/${id}/title`)); f?.scrollIntoView({block: 'center'}); f?.focus({preventScroll: true}); },
  pinSession(id) { ui.full = false; placeOn('Click the map where this session ended.', (x, y) => moveSession(id, x, y, ''), 1); draw(); },
  moveGroup(id) { ui.full = false; placeOn('Click the map where the group is now.', (x, y) => setDoc('groups', id, {x, y}), 1); draw(); },
  leave(a) { const [g, c] = a.split('|'), o = get('groups', g); setDoc('groups', g, {members: o.members.filter(x => x != c)}); }, dropNpc(a) { const [g, c] = a.split('|'), o = get('groups', g); setDoc('groups', g, {npcs: o.npcs.filter(x => x.id != c)}); },
  newPC(gid) { const id = newId(), _ = isPlayer() && S.me.chars.push(id), g = gid && get('groups', gid); S.commit([{col: 'chars', id, doc: {kind: 'pc', name: '', sprite: randomLook('pc'), classes: [{name: '', lv: 1}], ab: [10, 10, 10, 10, 10, 10], armor: 'No armor', magic: false}}, ...(g ? [{col: 'groups', id: gid, doc: {...g, members: [...(g.members || []), id]}}] : [])]); ui.edit.add('chars/' + id); go('c-' + id); },
  newNPC(gid, base = {}) { const id = newId(), g = gid && get('groups', gid); S.commit([{col: 'chars', id, doc: {kind: 'npc', name: '', role: '', size: 'Medium', type: 'humanoid', ab: [10, 10, 10, 10, 10, 10], ac: 10, hpMax: 4, cr: 0, sprite: randomLook(), unknown: true, ...base}}, ...(g ? [{col: 'groups', id: gid, doc: {...g, npcs: [...(g.npcs || []), {id, att: 'Unknown'}]}}] : [])]); if (!base.name) ui.edit.add('chars/' + id); go('c-' + id); },
  newEvent() { const id = newId(); S.commit([{col: 'events', id, doc: {year: Math.max(0, ...all('events').map(e => num(e.year))), title: '', text: '', hidden: true}}]); ui.edit.add('events/' + id); render(); },
  hp(a) { const [id, n] = a.split('|'); hurt(id, +n); }, dmg(id) { const n = amount(id); if (n) hurt(id, -n); }, heal(id) { const n = amount(id); if (n) hurt(id, n); }, temp(id) { const n = amount(id); if (n) setDoc('chars', id, {temp: Math.max(n, num(ch(id).temp))}); },
  ds(a) { const [id, k, i] = a.split('|'), c = ch(id); setDoc('chars', id, {ds: {ok: 0, no: 0, ...c.ds, [k]: toggleN(num(c.ds?.[k]), +i)}}); },
  cond(a) { const [id, n] = a.split('|'), l = ch(id).conds || []; setDoc('chars', id, {conds: l.includes(n) ? l.filter(x => x != n) : [...l, n]}); }, exh(a) { const [id, i] = a.split('|'); setDoc('chars', id, {exhaustion: toggleN(num(ch(id).exhaustion), +i)}); },
  use(a) { const [id, f, i] = a.split('|'), fs = structuredClone(ch(id).features); fs[f].used = toggleN(num(fs[f].used), +i); setDoc('chars', id, {features: fs}); }, slot(a) { const [id, l, i] = a.split('|'), u = ch(id).slotUsed || {}; setDoc('chars', id, {slotUsed: {...u, [l]: toggleN(num(u[l]), +i)}}); },
  toggle(a) { const [k, f] = a.split('|'), [col, id] = k.split('/'); setDoc(col, id, {[f]: !get(col, id)[f]}); },
  rest(a) { const [id, t] = a.split('|'), long = t == 'long'; setDoc('chars', id, rested(ch(id), long)); toast(long ? 'Long rest: Hit Points, Hit Dice, slots and features are back.' : 'Short rest: short-rest features are back. Spend Hit Dice to heal.', 1); },
  hd(a) { const [id, d] = a.split('|'), c = ch(id); if (isPlayer()) return S.db.hd(id, d).then(r => { rolled(r); toast(`You heal ${Math.max(1, r.total)} Hit Points.`); }, e => toast(e.code == 'failed_precondition' ? curHp(c, maxHp(c)) >= maxHp(c) ? 'You’re already at full Hit Points.' : 'You can spend Hit Dice while the master lets the group rest.' : 'That didn’t go through. Try again.')); const k = calcPC(c), r = Math.max(1, rollDice('1d' + d).total + k.m[2]), hp = curHp(c, k.hp); setDoc('chars', id, {hdUsed: {...c.hdUsed, [d]: num(c.hdUsed?.[d]) + 1}, hpNow: Math.min(k.hp, hp + r)}); toast(`Healed ${r} Hit Points.`, 1); },
  skill(a) { const [id, n] = a.split('|'), c = ch(id); setDoc('chars', id, {skills: {...c.skills, [n]: (num(c.skills?.[n]) + 1) % 3}}); }, save(a) { const [id, i] = a.split('|'), c = ch(id), l = calcPC(c).saveProf; setDoc('chars', id, {saves: l.includes(+i) ? l.filter(x => x != +i) : [...l, +i]}); },
  look(a) { const [id, i, n] = a.split('|').map((x, j) => j ? +x : x), c = ch(id), p = String(c.sprite || '').startsWith('p:') ? c.sprite.split(':') : ['p', 0, 0, 0, 0]; p[i + 1] = (num(p[i + 1]) + 1) % n; setDoc('chars', id, {sprite: p.join(':')}); },
  addRow(a) { const [k, f] = a.split('|'), [col, id] = k.split('/'), l = get(col, id)[f] || []; setDoc(col, id, {[f]: [...l, f == 'classes' ? {name: '', lv: 1} : {name: ''}]}); draw(); document.getElementById(fid(`${k}/${f}.${l.length}.name`))?.focus(); },
  delRow(a) { const [k, f, i] = a.split('|'), [col, id] = k.split('/'); setDoc(col, id, {[f]: get(col, id)[f].filter((_, j) => j != i)}); },
  roll(a) { const i = a.lastIndexOf('|'); roll(a.slice(0, i), a.slice(i + 1)); }, adv(v) { ui.adv = +v; render(); }, tray() { ui.tray = !ui.tray; render(); }, safe() { ui.safe = !ui.safe;  remember(); render(); }, kind(k) { ui.kind = k; remember(); render(); },
  tool(t) { ui.tool = t; ui.put = null; render(); }, brush(b) { map.brush = +b; render(); }, terrain(t) { map.paint = +t; render(); },
  put(a) { const [col, kind] = a.split('|'); placeOn(`Click the map to place ${col == 'groups' ? 'the group' : col == 'regions' ? 'the land name' : 'a ' + markerName(kind).toLowerCase()}.`, (x, y) => {
    const id = newId(), near = all('regions').filter(r => !r.sea).sort((p, q) => dist(p, {x, y}) - dist(q, {x, y}))[0]?.id || '';
    S.commit([{col, id, doc: col == 'groups' ? {name: 'New group', color: COLORS[all('groups').length % COLORS.length], x, y, members: [], npcs: [], notes: '', next: '', about: ''} : col == 'regions' ? {name: 'New land', sub: '', x, y, size: 26, text: '', secret: '', sea: map.world.at(Math.floor(x), Math.floor(y)) < 2} : {name: 'New ' + markerName(kind).toLowerCase(), kind, x, y, region: near, text: '', secret: '', hidden: true}}]);
    ui.edit.add(col + '/' + id); ui.tool = 'move'; ui.sel = col + '/' + id; draw(); const f = document.getElementById(fid(`${col}/${id}/name`)); f?.focus(); f?.select(); }); draw(); },
  cancelPut() { ui.put = null; render(); }, zin() { (lm() ? lmap : map).zoom(1.5); remember(); }, zout() { (lm() ? lmap : map).zoom(1 / 1.5); }, zall() { const v = lm() ? lmap : map; v.goal = null; v.z = 0; v.clamp(); remember(); },
  newWorld() { const w = 240, h = 160; S.commit([{col: 'world', id: 'main', doc: {name: 'New world', w, h, cal1: 'Year', cal2: '', offset: 0, ...W()}}]); map.world = new WorldCanvas(W().w, W().h); map.world.redraw(); saveBands(Array.from({length: Math.ceil(W().h / BAND)}, (_, i) => i * BAND * W().w)); map.z = 0; map.clamp(); go('build'); },
  noExamples() { const gs = all('groups').filter(g => g.example), cs = all('chars').filter(c => c.example), ids = new Set(cs.map(c => c.id)); S.commit([...gs.map(g => ({col: 'groups', id: g.id, doc: null})), ...all('sessions').filter(s => gs.some(g => g.id == s.group)).map(s => ({col: 'sessions', id: s.id, doc: null})), ...cs.map(c => ({col: 'chars', id: c.id, doc: null})), ...all('tokens').filter(t => ids.has(t.char)).map(t => ({col: 'tokens', id: t.id, doc: null})), ...all('groups').filter(g => !g.example && [...(g.members || []), ...(g.npcs || []).map(n => n.id)].some(i => ids.has(i))).map(g => ({col: 'groups', id: g.id, doc: {...g, members: (g.members || []).filter(i => !ids.has(i)), npcs: (g.npcs || []).filter(n => !ids.has(n.id))}}))]); toast('Deleted the examples.', 1); },
  async backup() { const data = JSON.stringify({app: 'rpg', v: 1, data: Object.fromEntries(COLS.map(c => [c, all(c)]))}); try { const d = await window.claude?.use?.('downloads'); if (!d) throw 0; await d.save({filename: `${(W().name || 'world').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${today()}.json`, data}); } catch { toast('The file wasn’t saved.'); } },
  srd(a) { openSrd(...a.split('|')); }, sprites(id) { openSprites(id); }, closeDlg() { $('#dlg').close(); }
};
function moveSession(id, x, y, place) { const s = get('sessions', id), g = get('groups', s.group), ops = [{col: 'sessions', id, doc: {...s, x, y, place}}]; if (sessionsOf(s.group)[0]?.id == id) ops.push({col: 'groups', id: g.id, doc: {...g, x, y}}); S.commit(ops); map.goTo(x, y); }
const PICK = {
  bring(m, g) { bring(m, g); }, lset(k, v) { lset({[k]: v}); }, give(id, c) { const p = S.folk.find(p => p.id == id); S.db.person({id, chars: [...(p.chars || []), c]}); }, pgroup(id, g) { S.db.person({id, group: g == '-' ? '' : g}); },
  join(g, c) { const o = get('groups', g), ops = all('groups').filter(x => x.id != g && (x.members || []).includes(c)).map(x => ({col: 'groups', id: x.id, doc: {...x, members: x.members.filter(m => m != c)}})); S.commit([...ops, {col: 'groups', id: g, doc: {...o, members: [...(o.members || []), c]}}]); },
  meet(g, c) { const o = get('groups', g); setDoc('groups', g, {npcs: [...(o.npcs || []), {id: c, att: 'Unknown'}]}); },
  att(a, v) { const [g, c] = a.split('|'), o = get('groups', g); setDoc('groups', g, {npcs: o.npcs.map(n => n.id == c ? {...n, att: v} : n)}); },
  weapon(id, i) { const w = WEAPONS[i], c = ch(id); setDoc('chars', id, {attacks: [...(c.attacks || []), {name: w[0], dmg: w[1], type: w[2], kind: w[3], bonus: 0, note: [w[4], w[5] && 'Mastery: ' + w[5]].filter(Boolean).join(' · ')}]}); }
};

/* ---------- pickers ---------- */
const srdCache = {};
async function openSrd(what, arg) {
  const d = $('#dlg'), mon = what == 'mon'; d.innerHTML = html`<div class="dh"><h2>${mon ? 'Start from a monster' : 'Add a spell'}</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><input id="srdq" type="search" placeholder="Search by name" aria-label="Search by name"><div id="srdl" class="srdl"><p class="empty">Loading the rules…</p></div>`; d.showModal();
  let list; try { list = srdCache[what] ||= await (await fetch(mon ? 'srd-monsters.json' : 'srd-spells.json')).json(); } catch { $('#srdl').innerHTML = html`<p class="empty">The rules didn’t load. Close this and try again.</p>`; return; }
  const show = () => { const q = $('#srdq').value.trim().toLowerCase(), l = list.filter(x => !q || Lang.has([x.name, x.type || x.cls].flat(), q)); $('#srdl').innerHTML = html`${l.slice(0, 80).map(x => html`<button type="button" data-srd="${x.name}"><b>${x.name}</b><small>${mon ? `${x.size} ${x.type} · CR ${crText(x.cr)} · AC ${x.ac} · ${x.hp} HP` : `${x.lv ? 'Level ' + x.lv : 'Cantrip'} · ${x.school} · ${x.cls.join(', ')}`}</small></button>`)}${l.length > 80 ? html`<p class="empty">${l.length - 80} more. Type to narrow the list.</p>` : ''}${l.length ? '' : html`<p class="empty">Nothing matches.</p>`}`; };
  show(); $('#srdq').oninput = show; $('#srdq').focus();
  $('#srdl').onclick = e => { const b = e.target.closest('[data-srd]'); if (!b) return; const x = list.find(y => y.name == b.dataset.srd); d.close();
    if (mon) A.newNPC(arg, {name: x.name, role: '', size: x.size.split(' ')[0], type: x.type, align: x.align, ac: x.ac, hpMax: x.hp, speedText: x.speed, ab: x.ab, sv: x.sv, sk: x.sk, res: x.res, imm: x.imm, vul: x.vul, senses: x.senses, langs: x.lang, cr: x.cr, ...(x.init != null ? {init: x.init} : {}), actions: x.act.map(([kind, name, text]) => ({kind, name, text})), sprite: guessSprite(x)});
    else { const c = ch(arg); setDoc('chars', arg, {spells: [...(c.spells || []), {name: x.name, lv: x.lv, time: x.time, range: x.range, dur: x.dur, comp: x.comp, conc: x.conc, desc: x.desc}]}); toast(`Added ${x.name}.`, 1); } };
}
// best match by shared words, so a black dragon gets the black dragon drawing
function guessSprite(x) {
  const w = new Set(x.name.toLowerCase().split(/\W+/)); let best = null, top = 0;
  for (const s of PACK.folk) { const p = s.name.toLowerCase().split(/\W+/), n = p.filter(q => w.has(q)).length, k = n && n - p.length * .1 + (w.has(p.at(-1)) ? .5 : 0); if (k > top) { top = k; best = s; } }
  return best ? 's:' + best.id : randomLook();
}
function openSprites(id) {
  const d = $('#dlg'), folk = [...Maker.mine(), ...PACK.folk], cats = [...new Set(folk.map(s => s.cat))]; const cat = ch(id).kind == 'pc' ? 'Player heroes' : '';
  d.innerHTML = html`<div class="dh"><h2>Choose a sprite</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><div class="row"><input id="spq" type="search" placeholder="Search" aria-label="Search sprites"><select id="spc" aria-label="Kind"><option value="">All kinds</option>${cats.map(c => html`<option ${c == cat ? new Safe('selected') : ''}>${c}</option>`)}</select></div><div id="spl" class="spl"></div>`; d.showModal();
  const show = () => { const q = $('#spq').value.toLowerCase(), c = $('#spc').value; $('#spl').innerHTML = html`${folk.filter(s => (!c || s.cat == c) && (!q || Lang.has([s.name, s.cat], q))).map(s => html`<button type="button" data-spr="${s.id}">${spr(s.id.startsWith('my:') ? s.id : 's:' + s.id, 'lg')}<small>${s.name}</small></button>`)}`; paintSprites($('#spl')); };
  show(); $('#spq').oninput = show; $('#spc').onchange = show; $('#spl').onclick = e => { const b = e.target.closest('[data-spr]'); if (b) { d.close(); setDoc('chars', id, {sprite: (b.dataset.spr.startsWith('my:') ? '' : 's:') + b.dataset.spr}); } };
}

/* ---------- events ---------- */
document.addEventListener('pointerdown', () => { downNow = true; }, true);
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => setTimeout(() => { downNow = false; }, 60), true);
document.addEventListener('focusout', () => setTimeout(render));
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (b && !b.disabled) { if (b.closest('summary')) e.preventDefault(); A[b.dataset.act]?.(b.dataset.arg); }
  if (!e.target.closest('#find')) $('#found').hidden = true;
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.open; if (k) e.target.open ? ui.open.add(k) : ui.open.delete(k); }, true);
document.addEventListener('input', e => {
  const t = e.target, s = t.dataset;
  if (s.amt) ui.amount[s.amt] = t.value; if (s.show) { ui.show = t.checked; render(); } if (s.ui) { ui[s.ui] = t.value; render(); } if (s.lui) lset({[s.lui]: t.value});
  if (!s.set) return; const [col, id, ...p] = s.set.split('/'), v = s.t == 'b' ? t.checked : s.t == 'n' ? t.value === '' ? null : +t.value : t.value;
  if (col == 'sessions' && p[0] == 'place') { const pl = get('places', v), g = get('groups', get('sessions', id).group); return moveSession(id, pl?.x ?? g.x, pl?.y ?? g.y, v); }
  S.patch(col, id, p.join('/'), v);
  if (p[0] == 'classes.0.name' && CLASSES[v] && /^s:(fighter|barbarian|bard|cleric|druid|monk|paladin|ranger|rogue|sorcerer|warlock|wizard)-m$/.test(get(col, id).sprite)) S.patch(col, id, 'sprite', `s:${v.toLowerCase()}-m`);
});
document.addEventListener('change', e => {
  const s = e.target.dataset; if (s?.pick && e.target.value !== '') { PICK[s.pick](s.arg, e.target.value); if (!e.target.classList.contains('att')) e.target.value = ''; }
  if (e.target.id == 'restore' && e.target.files[0]) e.target.files[0].text().then(t => { const j = JSON.parse(t); if (j.app != 'rpg') throw 0; const ops = []; for (const c of COLS) { if (!j.data[c]) continue; const inc = new Set((j.data[c] || []).map(x => x.id)); for (const x of all(c)) if (!inc.has(x.id)) ops.push({col: c, id: x.id, doc: null}); for (const x of j.data[c] || []) if (JSON.stringify(x) != JSON.stringify(get(c, x.id))) ops.push({col: c, id: x.id, doc: x}); } S.commit(ops); toast('Backup loaded.', 1); }).catch(() => toast('That file isn’t a backup of this app.'));
});
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id == 'nmap') createMap(); if (e.target.id == 'dform') { const v = $('#dexpr').value.trim(); if (v) roll(v, v); } });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'z' && !textual(e.target)) { e.preventDefault(); e.shiftKey ? A.redo() : A.undo(); }
  if (e.key == 'Escape' && !$('#dlg').open) { if (ui.put) A.cancelPut(); else if (!textual(e.target) && ['g', 'p', 'l'].includes(ui.route.v)) ui.full ? A.full() : go('map'); }
  if (e.key == 'Enter' && e.target.dataset?.amt) A[e.target.dataset.dmg || 'dmg'](e.target.dataset.amt);
});
$('#findq').addEventListener('input', () => {
  const q = $('#findq').value.trim().toLowerCase(), f = $('#found'); f.hidden = !q; if (!q) return;
  const hit = [['g', 'groups', 'Group'], ['c', 'chars', ''], ['p', 'places', 'Place'], ['l', 'regions', 'Land'], ['m', 'locals', 'Map']].flatMap(([k, c, l]) => all(c).filter(o => Lang.has(o.name, q) && visible(o) && !(ui.safe && o.unknown)).map(o => [k + '-' + o.id, o.name, l || (o.kind == 'pc' ? 'Player' : 'NPC')])), rules = Object.entries(CONDITIONS).filter(([n]) => Lang.has(n, q));
  f.innerHTML = html`${hit.slice(0, 9).map(([h, n, l]) => html`<a href="#${h}">${n}<small>${l}</small></a>`)}${rules.slice(0, 3).map(([n, t]) => html`<p><b>${n}:</b> ${t}</p>`)}${hit.length || rules.length ? '' : html`<p>Nothing found.</p>`}`;
});
$('#found').addEventListener('click', e => { if (e.target.closest('a')) { $('#found').hidden = true; $('#findq').value = ''; } });
addEventListener('hashchange', route); addEventListener('resize', render); addEventListener('pagehide', () => { S.flushAll(); remember(); });
document.addEventListener('visibilitychange', () => document.hidden && S.flushAll());
$('#lists').innerHTML = html`<datalist id="dl-class">${Object.keys(CLASSES).map(c => html`<option value="${c}">`)}</datalist><datalist id="dl-species">${SPECIES.map(c => html`<option value="${c}">`)}</datalist>`;
function loadPack(list) { PACK.items = list; PACK.folk = list.filter(s => ['person', 'animal', 'monster'].includes(s.k)); for (const s of list) PACK.by.set(s.id, s); map.dirty = lmap.dirty = true; for (const e of $$('#page,#side,#build')) e._h = null; render(); paintSprites(document); }
// maps.js calls this once everything is loaded
function boot() {
  fetch('sprites/manifest.json').then(r => r.ok ? r.json() : null).then(m => { if (m) loadPack(m); }).catch(() => { });
  route(); S.open(); document.fonts?.ready.then(() => map.dirty = true);
}

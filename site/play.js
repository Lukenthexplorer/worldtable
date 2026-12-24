// Playing a session: choosing where it starts, the waiting room, and the screen everyone shares while it runs.
// What is going on is kept in the world document as play: {g: group, n: number, map, sid: session, on: started}.
const PL = () => W().play || null, playing = () => !!PL()?.on, nextN = g => Math.max(0, ...sessionsOf(g.id).map(s => num(s.n))) + 1;
const crowd = g => isPlayer() ? (S.here || []).filter(p => p.g.includes(g?.id)) : (S.folk || []).filter(p => p.group == g.id || (p.chars || []).some(c => (g.members || []).includes(c))).map(p => ({name: p.name, on: p.on, ready: p.ready, char: (p.chars || []).find(c => get('chars', c))}));
const startMap = g => get('locals', g.nextMap) || mapOfGroup(g) || all('locals').find(m => { const p = get('places', m.place); return p && dist(p, g) < 4; }) || all('locals').sort(byName)[0];
const sessionMap = () => { const p = PL(), g = p && get('groups', p.g); return g && (isPlayer() ? get('locals', (all('tokens').find(t => isMine(t.char)) || all('tokens').find(t => (g.members || []).includes(t.char)))?.map) : mapOfGroup(g) || get('locals', p.map)); };
// starting and ending are not steps to undo by accident while playing
const settle = ops => { S.commit(ops); S.undo.pop(); S.flushAll(); };
const setPlay = play => ({col: 'world', id: 'main', doc: {...W(), play, still: false}});

// the group that played last, or the first one that has characters
const lastGroup = gs => { const full = gs.filter(g => (g.members || []).some(c => get('chars', c))), last = all('sessions').filter(s => full.some(g => g.id == s.group)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || num(b.n) - num(a.n))[0]; return full.find(g => g.id == last?.group) || full[0] || gs[0]; };
function playView() {
  const p = PL(), gs = all('groups').sort(byName);
  if (p) { const g = get('groups', p.g); return p.on ? html`<div class="lobby"><h1>Session ${p.n} is on</h1><p class="tip">${isPlayer() && !sessionMap() ? 'You’ll enter the map as soon as the master puts your character on it.' : g?.name}</p>${sessionMap() ? btn('playBack', '', 'Go to the map', 'main big') : ''}</div>` : lobby(p, g); }
  if (isPlayer()) return html`<div class="lobby"><h1>${ui.over ? `End of session ${ui.over}` : 'No session right now'}</h1><p class="tip">When the master starts the next session, it opens here by itself.</p><a class="btnlike" href="#mine">My character</a></div>`;
  const g = get('groups', ui.pg) || lastGroup(gs); if (!gs.length) return html`<div class="lobby"><h1>Start session</h1><p class="tip">A session needs a group of players first.</p>${btn('playGroup', '', 'Make a group', 'main big')}</div>`;
  const m = g && startMap(g), mem = g ? (g.members || []).map(i => get('chars', i)).filter(Boolean) : [];
  return html`<h1>Start session</h1>
  ${m && mem.length ? html`<div class="go">${btn('playStart', g.id, `Start session ${nextN(g)}`, 'main big')}<p class="tip"><b>${g.name}</b> in <b>${m.name || 'Unnamed map'}</b>. ${S.me ? 'Players wait in one room, then everyone goes in together.' : ''}</p></div>` : ''}
  ${choices(g, m)}
  ${!g || mem.length ? '' : html`<p class="tip">Nobody is in this group yet. <a href="#g-${g.id}">Add characters</a></p>`}`;
}
// the group and the map, to change before it starts
function choices(g, m) {
  const gs = all('groups').sort(byName);
  const out = g ? (S.folk || []).filter(p => p.group != g.id && !(p.chars || []).some(c => (g.members || []).includes(c))) : [];
  return html`${out.length ? html`<section><h3>Players in other groups</h3><div class="row">${out.map(p => btn('playJoin', g.id + '|' + p.id, `Bring in ${p.name}`, crowd(g).length ? '' : 'main'))}</div></section>` : ''}${gs.length > 1 ? html`<section><h3>Who is playing?</h3><div class="pick">${gs.map(x => html`<button type="button" data-act="playPick" data-arg="${x.id}" aria-pressed="${x == g}"><i style="background:${x.color}"></i><b>${x.name}</b><span class="faces">${(x.members || []).slice(0, 6).map(i => spr(get('chars', i)?.sprite))}</span></button>`)}</div></section>` : ''}
  ${g ? html`<section><h3>Where does it start?</h3><div class="pick maps">${all('locals').filter(x => x == m || seeMap(x)).sort((a, b) => (b == m) - (a == m) || byName(a, b)).map(x => html`<button type="button" data-act="playMap" data-arg="${g.id}|${x.id}" aria-pressed="${x == m}"><canvas data-lm="${x.id}" aria-hidden="true"></canvas><b>${x.name || 'Unnamed map'}</b></button>`)}<button type="button" data-act="playNewMap" data-arg="${g.id}"><b>Make a new map</b></button></div></section>` : ''}`;
}
function lobby(p, g) {
  const who = g ? crowd(g) : [], here = who.filter(x => x.on && x.ready).length, m = !isPlayer() && get('locals', p.map);
  return html`<div class="lobby"><h1>Session ${p.n}</h1><p class="sub">${g?.name || ''}${m ? ', starting in ' + m.name : ''}</p>
  <ul class="seats">${who.map(x => { const c = get('chars', x.char); return html`<li class="${x.on ? 'in' : ''}">${spr(c?.sprite, 'lg')}<b>${c?.name || x.name}</b><small>${c && c.name != x.name ? x.name + ' · ' : ''}${!x.on ? 'not here yet' : x.ready ? 'ready' : c ? 'getting ready' : 'making a character'}</small></li>`; })}</ul>
  ${isPlayer() ? html`<p class="big" role="status">${!S.me.chars.some(c => get('chars', c)) ? 'Make your character to join in.' : here < who.length ? 'Waiting for everyone to come in' : 'Waiting for the master to start'}</p>${S.me.chars.some(c => get('chars', c)) ? html`<a class="btnlike" href="#mine">My character</a>` : btn('newPC', '', 'Make my character', 'main big')}`
    : html`<p class="big" role="status">${!who.length ? S.folk?.length ? 'Nobody is in this group yet. Bring in your players below.' : 'No players have an account yet.' : ui.auto ? 'Everyone is here. Starting…' : `${here} of ${who.length} ready. It starts by itself when everyone is ready.`}</p>
    <div class="row mid">${btn('playGo', '', who.length && here < who.length ? 'Start without waiting' : 'Start now', 'main big')}${who.length ? '' : html`<a class="btnlike" href="#players">Add players</a>`}${btn('playCancel', '', 'Not now', 'quiet')}</div>`}</div>${isPlayer() ? '' : html`<div class="choices">${choices(g, m)}</div>`}`;
}
// the row of heroes along the bottom of the map
function partyBar() {
  const g = get('groups', PL().g), who = g ? crowd(g) : []; if (!g) return '';
  return html`${[...(g.members || [])].sort((a, b) => isMine(b) - isMine(a)).map(id => { const c = get('chars', id); if (!c) return ''; const t = tokenOf(id), max = c.card ? c.max : calcPC(c).hp, hp = curHp(c, max), w = who.find(x => x.char == id), here = t && t.map == ui.route.id;
    return html`<button type="button" class="${here ? '' : 'away'}" data-act="playFind" data-arg="${id}" aria-pressed="${!!here && lmap.pickId == t.id}">${spr(c.sprite)}<span><b>${c.name || 'Unnamed'}</b>${hpBar(hp, max)}<small>${hp} of ${max}${w && !w.on ? ' · offline' : ''}</small></span></button>`; })}`;
}
function playBar(m) {
  const all = ui.more ? html`<button type="button" data-act="mFollow" aria-pressed="${U().follow}">Walk together</button><button type="button" data-act="mGrid" aria-pressed="${U().grid}">Grid</button>${btn('mInfo', '', 'About this map')}` : '';
  return html`<b>Session ${PL().n}: ${m.name || 'Unnamed map'}</b>${isPlayer() ? '' : html`${S.me ? html`<button type="button" data-act="mStill" aria-pressed="${!!W().still}">${W().still ? 'Players are paused' : 'Pause players'}</button>` : ''}${btn('cutPick', '', 'Play cutscene')}${ui.safe ? '' : btn('mBuild', '', 'Build')}${btn('playEnd', '', 'End session')}`}${all}`;
}
let readied = false; S.listeners.push(c => { if (c == 'hello') readied = false; });
function drawPlay(r) {
  const p = PL(), on = playing() && r.v == 'm', link = $('#playlink'), m = playing() && sessionMap();
  document.body.classList.toggle('playing', on && !U().build); document.body.classList.toggle('more', !!ui.more);
  link.textContent = playing() ? 'Back to the map' : p ? 'Waiting room' : 'Play'; link.setAttribute('href', m ? '#m-' + m.id : '#play'); link.toggleAttribute('aria-current', r.v == 'play' || on);
  // the master can start from every page, also while the notes are hidden
  const idle = !isPlayer() && !p && S.state == 'ready'; $('#startnow').hidden = !idle; link.hidden = !isPlayer() && !p;
  // the session waits for players who are still busy with their character
  const mine = isPlayer() && S.me.chars.map(c => get('chars', c)).find(Boolean), set = !!(mine?.name && r.v == 'play' && p && !p.on); if (isPlayer() && set != readied) { readied = set; S.db.ready?.(set); }
  $('#more').setAttribute('aria-pressed', !!ui.more); mount($('#party'), on ? partyBar() : null, on && !U().build);
}
const toolsView = () => html`<h1>Master tools</h1><div class="pick tools">${[['maps', 'Maps', 'Towns, dungeons and rooms to walk in'], ['build', 'World builder', 'Paint land, add places and groups'], ['sprites', 'Sprites', 'Turn a picture into a character'], ['lore', 'Lore', 'History, places and people of the world'], ['cutscenes', 'Cutscenes', 'Small films that play on the players’ screens'], ...(S.me ? [['books', 'Rulebooks', 'Drop in a PDF and use what’s in it'], ['players', 'Players', 'Their accounts, and who plays whom']] : [])].map(([h, t, x]) => html`<a href="#${h}"><b>${t}</b><small>${x}</small></a>`)}</div>`;

/* ---------- following along ---------- */
let entered = null, last = null, team = null;
S.listeners.push(col => {
  if (S.state != 'ready' && !S.me) return; const p = PL(), g = p && get('groups', p.g), key = p && `${p.g}|${p.n}|${p.on ? 1 : 0}`;
  if (!p) { clearTimeout(ui.auto); ui.auto = null; if (last && isPlayer()) { ui.over = last.on ? last.n : 0; setTimeout(() => go('play')); } entered = last = team = null; return; }
  last = p; if (!g) return;
  if (key != entered) { if (!p.on) { entered = key; ui.over = 0; if (isPlayer()) setTimeout(() => go('play')); } else { const m = sessionMap(); if (m && (!isPlayer() || all('tokens').some(t => isMine(t.char)))) { entered = key; setTimeout(() => go('m-' + m.id)); } } }
  if (isPlayer()) return;
  // someone who joins the group halfway comes in next to the others
  if (p.on) { const now = g.members || [], add = team ? now.filter(c => !team.includes(c) && get('chars', c) && !tokenOf(c)) : []; team = [...now]; const m = sessionMap(); if (add.length && m) setTimeout(() => comeIn(m, add)); return; }
  const who = crowd(g), full = who.length && who.every(x => x.on && x.char && x.ready); if (!full) { clearTimeout(ui.auto); ui.auto = null; } else if (!ui.auto && ui.route.v == 'play') ui.auto = setTimeout(() => { ui.auto = null; if (PL() && !playing()) A.playGo(); }, 3000);
});
function comeIn(m, chars) { const t = (get('groups', PL()?.g)?.members || []).map(tokenOf).find(t => t?.map == m.id), n = chars.filter(c => !tokenOf(c) || tokenOf(c).map != m.id); if (n.length) settle(arrive(m, n, ...(t ? [t.x, t.y] : startOf(m)))); }

Object.assign(A, {
  // back to the waiting room when the character is done
  done(k) { ui.edit.delete(k); if (isPlayer() && PL() && !playing() && k.startsWith('chars/')) go('play'); render(); },
  playOpen(g) { ui.pg = g; go('play'); }, playPick(id) { ui.pg = id; const p = PL(), g = get('groups', id); if (p && !p.on && g) settle([setPlay({...p, g: id, n: nextN(g), map: startMap(g)?.id || ''})]); render(); },
  playMap(a) { const [g, m] = a.split('|'), p = PL(); if (p && !p.on) settle([setPlay({...p, map: m})]); else setDoc('groups', g, {nextMap: m}); render(); }, playNewMap(g) { openNewMap(''); ui.pn = g; },
  playGroup() { const id = newId(); S.commit([{col: 'groups', id, doc: {name: 'New group', color: COLORS[0], x: num(W().w, 240) / 2, y: num(W().h, 160) / 2, members: [], npcs: [], notes: '', next: '', about: ''}}]); ui.edit.add('groups/' + id); go('g-' + id); },
  // one press: the group that played last, on its own map. With player accounts everyone meets in the waiting room, where both can still be changed; without them it starts at once
  playStart(id) {
    if (isPlayer()) return; if (PL()) return go('play'); const g = get('groups', id || ui.pg) || lastGroup(all('groups').sort(byName)); if (!g) return A.playGroup();
    if (!S.folk?.length && !(g.members || []).some(c => get('chars', c))) { go('g-' + g.id); return toast('Add a character to this group first.'); }
    const m = startMap(g); if (!m) { go('maps'); return toast('Make a map first. The session starts on it.'); }
    settle([setPlay({g: g.id, n: nextN(g), map: m.id, on: false})]); if (!S.folk?.length) A.playGo(); else { go('play'); render(); }
  },
  // a player changes group, with the character they play
  async playJoin(a) { const [id, pid] = a.split('|'), p = S.folk.find(p => p.id == pid), c = (p?.chars || []).find(c => get('chars', c)); if (!p) return; try { await S.db.person({id: pid, group: id}); } catch { return toast('That didn’t go through. Try again.'); } if (c && !(get('groups', id).members || []).includes(c)) PICK.join(id, c); render(); toast(`${p.name} plays in ${get('groups', id).name} now.`); },
  playCancel() { settle([setPlay(null)]); render(); }, playBack() { const m = sessionMap(); if (m) go('m-' + m.id); }, more() { ui.more = !ui.more; render(); },
  playGo() {
    const p = PL(); if (!p || p.on) return; clearTimeout(ui.auto); ui.auto = null; const g = get('groups', p.g), was = get('locals', p.map) || startMap(g); if (!was) return toast('Choose a map first.');
    const m = {...was, hidden: false}, at = get('places', m.place) || g, sid = newId(), mem = (g.members || []).filter(c => get('chars', c)), out = mem.filter(c => tokenOf(c)?.map != m.id), ops = out.length ? arrive(m, out, ...startOf(m)) : [];
    if (was.hidden && !ops.some(o => o.col == 'locals')) ops.push({col: 'locals', id: m.id, doc: m});
    settle([...ops, {col: 'groups', id: g.id, doc: {...g, x: at.x, y: at.y, nextMap: ''}}, {col: 'sessions', id: sid, doc: {group: g.id, n: p.n, title: '', date: today(), when: '', place: m.place || '', summary: '', ending: '', notes: '', x: at.x, y: at.y}}, setPlay({...p, map: m.id, sid, on: true})]);
    Object.assign(U(), {build: false, sel: null, info: false}); ui.more = false; go('m-' + m.id);
  },
  playFind(id) { const t = tokenOf(id); if (t && t.map == ui.route.id) return MA.mFind(t.id); if (isPlayer()) return; comeIn(lm(), [id]); toast(`${get('chars', id).name || 'The character'} joined this map.`); },
  // the group rests together. During a short rest players may spend Hit Dice, until the master ends it
  restAsk() { if (isPlayer() || !playing()) return; const d = $('#dlg'); d.innerHTML = html`<div class="dh"><h2>The group rests</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><div class="row">${btn('restAll', 'short', 'Short rest', 'main')}${btn('restAll', 'long', 'Long rest', 'main')}</div><p class="tip"><b>Short rest, an hour:</b> players can spend Hit Dice to heal, and some features come back.</p><p class="tip"><b>Long rest, a night:</b> everyone gets all their Hit Points, Hit Dice, spell slots and features back.</p>`; d.showModal(); },
  restAll(t) { if (isPlayer() || !playing()) return; $('#dlg').close(); const long = t == 'long', g = get('groups', PL().g), mem = (g?.members || []).map(ch).filter(Boolean); S.commit([...mem.map(c => ({col: 'chars', id: c.id, doc: {...c, ...rested(c, long)}})), setPlay({...PL(), rest: !long})]); render(); toast(long ? 'Everyone is rested.' : 'Players can spend Hit Dice now. End the rest when they’re done.'); },
  restEnd() { if (!isPlayer() && playing()) settle([setPlay({...PL(), rest: false})]); render(); },
  playEnd() { const p = PL(), d = $('#dlg'), g = get('groups', p.g); d.innerHTML = html`<div class="dh"><h2>End session ${p.n}</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><form id="pend"><label class="fld"><span>How did it end? Players can read this.</span><textarea id="pe-end" rows="5" placeholder="One sentence is enough. It opens the next session."></textarea></label>${ui.safe ? '' : html`<details><summary>Your plan for next time</summary><label class="fld"><span>Only you see this.</span><textarea id="pe-next" rows="6">${g?.next || ''}</textarea></label></details>`}<div class="row"><button class="main">End session</button>${btn('closeDlg', '', 'Keep playing')}</div></form>`; d.showModal(); }
});
document.addEventListener('submit', e => { if (e.target.id != 'pend') return; const p = PL(), g = p && get('groups', p.g), s = p && get('sessions', p.sid), end = $('#pe-end').value.trim(), next = $('#pe-next')?.value.trim() ?? g?.next ?? ''; $('#dlg').close(); if (!p) return; endWalk(); settle([...(s ? [{col: 'sessions', id: s.id, doc: {...s, ending: end}}] : []), ...(g ? [{col: 'groups', id: g.id, doc: {...g, next}}] : []), setPlay(null)]); go(g ? 'g-' + g.id : 'map'); toast(`Session ${p.n} is saved in the timeline.`); });

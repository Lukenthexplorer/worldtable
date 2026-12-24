// The guide in play: getting ready, the master's screen, turn order, "What can I do?", short tips and the help page.
// Loaded last. Nothing here is saved in the world except the turn order (world/main, play.turns) and what the master writes in their plan.
Object.assign(Guide, (() => {
  const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
  const main = $('main'), add = (tag, id) => { const e = document.createElement(tag); e.id = id; e.hidden = true; main.append(e); return e; };
  const strip = add('div', 'turns'), card = add('div', 'myturn'), tip = add('div', 'gtip'), more = add('button', 'gbtn'); strip.setAttribute('aria-label', 'Turn order'); tip.setAttribute('role', 'status'); more.type = 'button'; more.dataset.act = 'guide';
  const dlg = document.createElement('dialog'); dlg.id = 'ghelp'; dlg.setAttribute('aria-label', 'How to play'); document.body.append(dlg);
  const me = () => isPlayer() ? S.me.chars.map(ch).find(c => c && !c.card) : null, any = l => l[Math.floor(Math.random() * l.length)];
  const g = {open: read('guide-open', '') == '1', tab: 'now', skip: new Set(), npc: null, twist: '', q: '', fold: false, mute: false};

  /* ---------- turn order ---------- */
  const turns = () => { if (!playing()) return null; const t = isPlayer() ? W().turns : PL().turns; return t?.list?.length ? t : null; };
  const tok = x => x && get('tokens', x.id), info = x => { const t = tok(x); return t ? tokenInfo(t) : null; }, nameOf = x => info(x)?.name || 'Someone';
  const can = id => { const t = get('tokens', id); return canAct(t, t && get('chars', t.char)); };
  const saveTurns = t => { S.commit([{col: 'world', id: 'main', doc: {...W(), play: {...PL(), turns: t}}}]); S.undo.pop(); S.flushAll(); };
  // "One at a time" is the same order without a fight: only the party, no initiative. t.calm marks it.
  const party = m => tokensOn(m.id).filter(t => get('chars', t.char)?.kind == 'pc'), myTurn = () => { const t = turns(); return !t || isMine(tok(now(t))?.char); };
  const now = t => t && !t.wait ? t.list[t.at] : null;
  const upNext = t => { if (!t || t.wait || t.at < 0) return null; const n = nextTurn(t, isPlayer() ? id => !!get('tokens', id) && !get('tokens', id).down : can); return n.list[n.at]; };
  const initOf = t => { const c = get('chars', t.char), k = c.kind == 'pc' ? calcPC(c) : calcNPC(c); return k.init - (k.down || 0); }, plus = n => `${n < 0 ? '-' : '+'} ${Math.abs(n)}`;
  const rollInit = t => rollDice('1d20 ' + plus(initOf(t))).total;
  const fighters = m => tokensOn(m.id).filter(t => get('chars', t.char) && !tokenInfo(t).down || get('chars', t.char)?.kind == 'pc');
  // the group and its enemies start in the fight. Everyone else on the map is a bystander until the master picks them
  const picked = t => { const c = get('chars', t.char), foe = c.foe || (get('groups', PL()?.g)?.npcs || []).find(n => n.id == t.char)?.att == 'Hostile'; return (!t.hidden && (c.kind == 'pc' || !!foe)) != g.skip.has(t.id); };
  const ready = t => t.list.every(x => x.n != null) ? {list: inOrder(t.list), at: 0, round: 1} : t;
  Object.assign(A, {
    fight() { if (isPlayer()) return; if (!playing()) return toast('Start the session first. Then you can start a fight on the map.'); Object.assign(g, {open: true, tab: 'fight'}); U().sel = null; const m = sessionMap(); if (m && ui.route.id != m.id) go('m-' + m.id); render(); },
    turns() {
      if (isPlayer()) return; if (!playing()) return toast('Start the session first.'); if (turns()) return turns().calm ? A.gPeace() : toast('A fight already goes one at a time. Choose “End fight” to stop it.');
      const m = sessionMap(), l = m ? party(m) : []; if (!l.length) return toast('Put the group on the map first.'); saveTurns({list: l.map(t => ({id: t.id})), at: 0, round: 1, calm: true});
    },
    gFight() {
      const m = lm(), l = m ? fighters(m).filter(picked) : []; if (!l.some(t => get('chars', t.char).kind != 'pc')) return toast('Pick at least one enemy first.'); if (l.length < 2) return toast('Pick at least two who are in the fight.');
      const here = new Set((S.folk || []).filter(p => p.on).flatMap(p => p.chars || [])); // players who are here roll for themselves
      const t = ready({list: l.map(t => ({id: t.id, n: get('chars', t.char).kind == 'pc' && here.has(t.char) ? null : rollInit(t)})), at: 0, round: 1, wait: true}); saveTurns(t); if (!t.wait) begin(t);
    },
    gRest() { const t = turns(); if (!t?.wait) return; const n = ready({...t, list: t.list.map(x => x.n == null && tok(x) ? {...x, n: rollInit(tok(x))} : x).filter(tok)}); saveTurns(n); begin(n); },
    gNext() { const t = turns(); if (t && !t.wait) saveTurns(nextTurn(t, can)); },
    gTurnTo(i) { const t = turns(); if (t && !t.wait) saveTurns({...t, at: +i}); },
    gJoin(id) { const t = turns(), k = get('tokens', id); if (!t || !k) return; const at = now(t)?.id, l = inOrder([...t.list, {id, ...(t.calm ? {} : {n: rollInit(k)})}]); saveTurns({...t, list: l, at: Math.max(0, l.findIndex(x => x.id == at))}); },
    gOut(id) { const t = turns(); if (!t) return; const i = t.list.findIndex(x => x.id == id), was = i == t.at && !t.wait ? nextTurn(t, x => x != id && can(x)) : t, at = was.list[was.at]?.id, l = t.list.filter(x => x.id != id); if (l.length < (t.calm ? 1 : 2)) return A.gPeace(); saveTurns({...was, list: l, at: Math.max(0, l.findIndex(x => x.id == at))}); },
    gPeace() { const {turns: was, ...p} = PL() || {}; if (!playing() || !was) return; S.commit([{col: 'world', id: 'main', doc: {...W(), play: p}}]); S.undo.pop(); S.flushAll(); g.skip.clear(); toast(was.calm ? 'Everyone can act at any time again.' : 'The fight is over.'); },
    gInit() { const c = me(); if (!c) return; const k = calcPC(c); return roll('Initiative', '1d20 ' + plus(k.init - k.down)); },
    gPass() { S.db?.pass?.().catch(() => toast('It isn’t your turn any more.')); },
    gPickF(id) { g.skip.has(id) ? g.skip.delete(id) : g.skip.add(id); render(); },
    gFoes: openFoes, gGo: walkUp, gBring: bring, gAtk(i) { g.atk = +i; render(); }, gStrike: strike, gHurt: wound, gBlow() { g.blow = null; render(); },
    async gDeath(id) { const c = ch(id); if (!c) return; if (isPlayer()) return S.db.death(id).then(r => { rolled(r); if (r.nat == 20) toast('A 20! You wake up with 1 Hit Point.'); }, e => toast(e.code == 'failed_precondition' ? 'One death save each turn. Wait for your next turn.' : 'That roll didn’t go through. Try again.')); const r = await S_roll('Death save', '1d20'); const n = r?.nat || r?.total, x = ch(id); if (!n || !x) return; const s = {ok: 0, no: 0, ...x.ds}; if (n == 20) { setDoc('chars', id, {hpNow: 1, ds: {ok: 0, no: 0}}); return toast('A 20! You wake up with 1 Hit Point.'); } n >= 10 ? s.ok = Math.min(3, num(s.ok) + 1) : s.no = Math.min(3, num(s.no) + (n == 1 ? 2 : 1)); setDoc('chars', id, {ds: s}); }
  });
  const S_roll = (l, e) => { ui.adv = 0; return Promise.resolve(roll(l, e)); };
  const begin = t => { const x = now(t); if (x) { U().sel = null; lmap.pickId = x.id; } };
  // a player's initiative roll reaches the master like any other roll, and is written into the order
  const heard = S.onRoll; S.onRoll = r => { heard?.(r); if (isPlayer() || !r.char || r.label != 'Initiative') return; const t = turns(); if (!t?.wait) return; const i = t.list.findIndex(x => tok(x)?.char == r.char && x.n == null); if (i < 0) return; const n = ready({...t, list: t.list.map((x, j) => j == i ? {...x, n: r.total} : x)}); saveTurns(n); if (!n.wait) begin(n); };

  // true once every enemy in the fight is down
  const won = t => { if (!t || t.wait || t.calm || isPlayer()) return false; const gr = get('groups', PL()?.g), l = t.list.filter(x => { const c = get('chars', tok(x)?.char); return c && c.kind != 'pc' && (gr?.npcs || []).find(n => n.id == c.id)?.att != 'Friendly'; }); return l.length > 0 && l.every(x => info(x)?.down); };
  function stripView() {
    const t = turns(); if (!t || U().build) return null; const cur = now(t), nx = upNext(t), mine = x => isMine(tok(x)?.char);
    const who = html`<ol>${t.list.map((x, i) => { const o = info(x); if (!o) return ''; const on = x == cur; return html`<li class="${on ? 'on' : ''} ${o.down ? 'down' : ''} ${o.pc ? 'pc' : ''}" ${on ? new Safe('aria-current="true"') : ''}><button type="button" data-act="mFind" data-arg="${x.id}" title="${o.name || 'Someone'}">${spr(o.c?.sprite || 's:' + tok(x).sprite)}<span>${o.name || 'Someone'}</span></button></li>`; })}</ol>`;
    if (t.wait) { const left = t.list.filter(x => isPlayer() ? x.wait : x.n == null); return html`<p><b>A fight begins!</b> ${left.length ? `Waiting for ${left.map(nameOf).join(', ')} to roll initiative` : ''}</p>${!isPlayer() ? btn('gRest', '', 'Roll for them') : ''}`; }
    return html`<b class="rnd">${t.calm ? 'One at a time' : `Round ${t.round}`}</b>${who}${isPlayer() ? cur && mine(cur) ? '' : html`<p>${!cur ? 'Something you can’t see is moving' : nx && mine(nx) ? html`<b>You’re next.</b> Think about your move` : `${nameOf(cur)}’s turn`}</p>` : html`<span class="gact">${!t.calm && cur && get('chars', tok(cur)?.char)?.kind == 'npc' && !(g.open && g.tab == 'fight') && !won(t) ? btn('fight', '', 'Attack') : ''}${won(t) && !(g.open && g.tab == 'fight') ? html`<b>Every enemy is down</b>` : ''}${btn('gNext', '', nx ? `Next: ${nameOf(nx)}` : 'Next', won(t) ? '' : 'main')}${t.calm ? party(lm()).filter(x => !t.list.some(y => y.id == x.id)).map(x => btn('gJoin', x.id, `Add ${tokenInfo(x).name}`)) : ''}${btn('gPeace', '', t.calm ? 'Stop turns' : 'End fight', won(t) ? 'main' : '')}</span>`}`;
  }
  // three things worth doing right now, for someone who doesn't know what to do
  function ideas(c, t) {
    const k = calcPC(c), hp = curHp(c, k.hp), far = x => Math.max(Math.abs(x.x - t.x), Math.abs(x.y - t.y)) * 5, others = tokensOn(t.map).filter(x => x.id != t.id), T = turns(), foes = others.filter(x => T?.list.some(y => y.id == x.id) && !tokenInfo(x).pc && !x.down && !['Friendly'].includes(attOf(x))).sort((a, b) => far(a) - far(b)), hurtF = others.find(x => tokenInfo(x).pc && tokenInfo(x).down), l = [];
    const near = foes[0] && far(foes[0]) <= 5, name = x => tokenInfo(x).name || 'the enemy', shoot = (c.attacks || []).find(a => a.kind == 'r'), hit = (c.attacks || []).find(a => a.kind != 'r'), run = foes[0] && far(foes[0]) - 5 <= k.speed;
    if (hurtF) l.push(`${name(hurtF)} is down. Go to them and give first aid: roll Medicine, and 10 or more steadies them.`);
    if (hp <= k.hp / 4) l.push(near ? 'You’re badly hurt. Disengage, then move away.' : 'You’re badly hurt. Get behind something, or Dodge.');
    const heal = (c.features || []).find(f => f.name == 'Second Wind' && num(f.used) < num(f.max)); if (heal && hp <= k.hp / 2) l.push('Tell the master you use Second Wind, to get some Hit Points back. It’s a Bonus Action, so you can still attack.');
    if (near && hit) l.push(`${name(foes[0])} is right next to you. Attack with your ${hit.name.toLowerCase()}.`); else if (foes[0] && run && hit) l.push(`Walk up to ${name(foes[0])} and attack with your ${hit.name.toLowerCase()}.`); else if (foes[0] && shoot) l.push(`Shoot ${name(foes[0])} with your ${shoot.name.toLowerCase()}.`); else if (foes[0]) l.push(`Dash towards ${name(foes[0])}.`);
    if (near && shoot) l.push('Shooting with an enemy beside you has Disadvantage. Use something else, or Disengage and step back first.');
    l.push('Help a friend: stand next to their enemy, and their next attack has Advantage.', 'Use the room. Tip a table, douse the light, shut a door. Ask the master what it would do.'); return l.slice(0, 3);
  }
  const attOf = t => { const gr = groupOfChar(me()?.id); return (gr?.npcs || []).find(n => n.id == t.char)?.att; };
  // one death save a turn: the server keeps the turn of the last one
  const held = c => { const t = turns(); return !!t && String(c.ds?.at || '').startsWith(`${PL()?.n}|${t.round}|`); };
  function deathView(c) { const s = c.ds || {}; return num(s.ok) >= 3 ? html`<h3>You’re stable</h3><p>You’re unconscious, but you won’t die from this. Any healing wakes you.</p>` : num(s.no) >= 3 ? html`<h3>This is where it ends</h3><p>Three failures. Talk to the master about what happens now.</p>` : html`<h3>You’re down, but not dead</h3><p>Roll a d20. 10 or more is a success. Three successes and you’re stable, three failures and you die. Healing wakes you.</p><p class="gds">Successes <b>${num(s.ok)}</b> of 3 · Failures <b>${num(s.no)}</b> of 3</p>${held(c) ? html`<p><b>You’ve rolled this turn.</b> Hold on until your next one.</p>` : btn('gDeath', c.id, 'Roll to hold on', 'main')}`; }
  function turnView() {
    const t = turns(), c = me(), cur = now(t), k = c && calcPC(c), pick = !!A.doing; if (c && t?.wait && t.list.some(x => x.wait && isMine(tok(x)?.char))) return html`<header><h3>A fight begins!</h3></header><p>Roll to see how fast you react. The highest goes first.</p><div class="row">${btn('gInit', '', 'Roll initiative', 'main')}</div>`;
    if (!c || !cur || !isMine(tok(cur)?.char) || U().sel || g.open) return null;
    const id = cur.id, done = typeof Table == 'object' && Table.acted ? !!Table.acted() && !document.querySelector('#act:not([hidden]) [data-act=actGo]') : true, end = btn('gPass', '', 'End my turn', done ? 'main' : ''); if (curHp(c, k.hp) <= 0) return html`${deathView(c)}<div class="row">${btn('gPass', '', 'End my turn', held(c) || num(c.ds?.ok) >= 3 || num(c.ds?.no) >= 3 ? 'main' : '')}</div>`; if (g.fold) return html`<div class="row"><b>Your turn</b>${btn('gFold', '', innerWidth < 800 ? 'Help' : 'Help me choose')}${end}</div>`;
    if (t.calm) return html`<div class="row"><b>Your turn.</b> <span>Say what you do. When you’re done, pass it on.</span>${end}</div>`;
    const walked = U().walked[id] || 0;
    return html`<header><h3>Your turn</h3>${btn('gFold', '', 'Hide', 'quiet')}</header><ul><li><b>Move</b> <span>${tap} a square. ${walked} of ${k.speed} feet walked.</span></li><li><b>Do one thing</b> ${pick ? html`<span>${tap} an enemy on the map and choose an attack. If it’s close enough, you walk up to it by yourself. For anything else, write it at the bottom.</span>` : html`<span class="gatk">${(c.attacks || []).slice(0, 4).map(a => { const x = calcAttack(c, k, a); return html`<span>${rb(a.name + ' attack', `1d20 ${plus(x.hit - k.down)}`, `${a.name} ${sign(x.hit - k.down)}`)}${rb(a.name + ' damage', x.dmg, x.dmg)}</span>`; })}</span>`}</li></ul>
      ${pick ? '' : html`<p class="tip">Roll the first button to hit. If the master says it hits, roll the second for damage.</p>`}<details data-open="gid" ${ui.open.has('gid') ? new Safe('open') : ''}><summary>I don’t know what to do</summary><ul class="gideas">${ideas(c, tok(cur)).map(x => html`<li>${x}</li>`)}</ul></details><details data-open="gac" ${ui.open.has('gac') ? new Safe('open') : ''}><summary>Other things I can do</summary>${actions()}</details><div class="row">${end}</div>`;
  }
  const actions = () => html`<dl class="gdl">${Guide.ACTIONS.map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>`;

  /* ---------- the panel beside the map ---------- */
  const top = (t, sub) => html`<header class="ghead plain"><div class="gt"><h2>${t}</h2><p>${sub}</p></div><div class="tools">${btn('gShut', '', '✕', 'x', new Safe('aria-label="Close"'))}</div></header>`;
  // an enemy's turn: choose the attack, then who it hits. The site compares it with their Armor Class and takes off the damage
  const hits = c => (c.actions || []).filter(a => a.kind == 'action').map(a => { const s = String(a.text), h = s.match(/Attack Roll:\s*([+−-]\s*\d+)/), d = s.match(/Hit:[^(]*\((\d+d\d+(?:\s*[+−-]\s*\d+)?)\)/) || s.match(/Hit:\s*(\d+)/); return h && {name: a.name, hit: +h[1].replace('−', '-').replace(/\s/g, ''), dmg: (d?.[1] || '').replace('−', '-'), reach: num(s.match(/(?:reach|range)\s*(\d+)/)?.[1], 5)}; }).filter(Boolean);
  const feet = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 5;
  // how an enemy gets beside someone: the squares it walks this turn, as far as its Speed lets it
  function approach(k, x, reach) {
    const c = get('chars', k.char), left = Math.max(0, num(String(calcNPC(c).speed).match(/\d+/)?.[0], 30) - (U().walked[k.id] || 0)), n = Math.floor(left / 5), taken = new Set(tokensOn(k.map).filter(o => o.id != k.id && !tokenInfo(o).down).map(o => o.x + ',' + o.y)), r = Math.max(1, Math.floor(reach / 5)); if (!n || lm()?.id != k.map) return null; let best = null;
    for (let y = x.y - r; y <= x.y + r; y++) for (let a = x.x - r; a <= x.x + r; a++) { if (!lmap.free(a, y) || taken.has(a + ',' + y)) continue; const p = lmap.way([k.x, k.y], [a, y]); if (p?.length && (!best || p.length < best.length)) best = p; }
    if (!best) return null; let i = Math.min(n, best.length) - 1; while (i >= 0 && taken.has(best[i].join())) i--; return i < 0 ? null : {to: best[i], feet: (i + 1) * 5, there: i == best.length - 1};
  }
  function foeView(t) {
    const cur = now(t), k = tok(cur), c = k && get('chars', k.char); if (!c || c.kind == 'pc') return ''; const l = hits(c), i = Math.min(g.atk || 0, l.length - 1), a = l[i], w = g.blow?.id == cur.id && g.blow.round == t.round ? g.blow : null, who = nameOf(cur);
    if (!l.length) return html`<section><h3>${who}’s turn</h3><p>It has no attack on its sheet. Say what it does, then go to the next turn.</p></section>`;
    if (w) { const n = nameOf({id: w.to}); return html`<section class="gblow"><h3>${who}’s turn</h3><p class="big" role="status">${w.total} against Armor Class ${w.ac}. <b>${w.hit ? w.crit ? 'A critical hit!' : 'It hits.' : 'It misses.'}</b>${w.took != null ? ` ${n} loses ${w.took} Hit Points.` : ''}</p><div class="row">${w.hit && w.took == null && w.dmg ? btn('gHurt', '', `Roll damage for ${n}`, 'main') : ''}${btn('gBlow', '', 'Attack again', 'quiet')}</div></section>`; }
    const to = tokensOn(k.map).filter(x => get('chars', x.char)?.kind == 'pc' && !tokenInfo(x).down).sort((x, y) => feet(k, x) - feet(k, y));
    const go = to[0] && feet(k, to[0]) > a.reach && !w ? approach(k, to[0], a.reach) : null, near = to.filter(x => feet(k, x) <= a.reach);
    return html`<section class="gblow"><h3>${who}’s turn</h3><p class="tip">${near.length ? 'Choose who it attacks.' : go ? 'It’s too far away to attack. Let it walk, or drag it yourself.' : 'It can’t reach anyone this turn. Say what it does, then go to the next turn.'}</p>${go ? html`<div class="row">${btn('gGo', to[0].id, `Walk to ${tokenInfo(to[0]).name}`, 'main')}</div>` : ''}${l.length > 1 ? html`<div class="seg" role="group" aria-label="Attack">${l.map((x, j) => html`<button type="button" data-act="gAtk" data-arg="${j}" aria-pressed="${j == i}">${x.name}</button>`)}</div>` : ''}<div class="row">${to.map(x => html`<button type="button" data-act="gStrike" data-arg="${x.id}">${a.name} ${tokenInfo(x).name}<small>${feet(k, x) <= a.reach ? 'close enough' : 'too far away'}</small></button>`)}</div></section>`;
  }
  function walkUp(id) { const t = turns(), k = tok(now(t)), x = get('tokens', id), l = k && hits(get('chars', k.char) || {}), p = x && l?.length && approach(k, x, l[Math.min(g.atk || 0, l.length - 1)].reach); if (!p) return; U().walked[k.id] = (U().walked[k.id] || 0) + p.feet; setDoc('tokens', k.id, {x: p.to[0], y: p.to[1]}); render(); }
  async function strike(id) { // players may hear the roll, so it only names what they know
    const t = turns(), cur = now(t), k = tok(cur), x = get('tokens', id), c = k && get('chars', k.char); if (!c || !x) return; const l = hits(c), a = l[Math.min(g.atk || 0, l.length - 1)], pc = get('chars', x.char), seen = k.hidden ? 'Something you can’t see' : k.name || (c.unknown ? 'Someone' : c.name), r = await Promise.resolve(roll(`${seen}: ${a.name}`, '1d20 ' + plus(a.hit))); if (!r) return;
    const ac = calcPC(pc).ac, nat = r.nat || 0; g.blow = {id: cur.id, round: t.round, to: id, ac, total: r.total, crit: nat == 20, hit: nat == 20 || nat != 1 && r.total >= ac, dmg: a.dmg, name: a.name}; render();
  }
  async function wound() {
    const w = g.blow; if (!w?.hit || w.took != null || w.busy) return; w.busy = true; const e = w.crit ? w.dmg.replace(/^(\d+)d/, (_, n) => n * 2 + 'd') : w.dmg, n = /d/.test(e) ? (await S_roll(`${w.name} damage`, e))?.total : +e; w.busy = false; if (!n) return; w.took = Math.max(0, n); thurt(w.to, -w.took); render();
  }
  // enemies from the rules, easiest first, put a few steps from the group
  let rules; const tap = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  async function openFoes() {
    const d = $('#dlg'), m = sessionMap(); if (isPlayer() || !m) return; let n = 0;
    d.innerHTML = html`<div class="dh"><h2>Add an enemy</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><p class="tip" id="gfs" role="status">They appear near the group, and players see them straight away. Two of these are enough for a first fight.</p><input id="gfq" type="search" placeholder="Search all monsters" aria-label="Search all monsters" autocomplete="off"><div id="gfl" class="gfoes"></div><div class="row">${btn('closeDlg', '', 'Done', 'main')}</div>`; if (!d.open) d.showModal();
    try { rules ||= await (await fetch('srd-monsters.json')).json(); } catch { $('#gfs').textContent = 'The list didn’t load. Close this and try again.'; return; }
    const show = () => { const q = $('#gfq').value.trim().toLowerCase(), l = q ? rules.filter(x => Lang.has(x.name, q)).slice(0, 40) : Guide.FOES.map(k => rules.find(x => x.name == k)).filter(Boolean); $('#gfl').innerHTML = html`${l.map(x => html`<button type="button" data-foe="${x.name}">${spr(guessSprite(x))}<span><b>${x.name}</b><small>${x.hp} HP · ${x.cr <= .125 ? 'weak' : x.cr <= .5 ? 'easy' : x.cr <= 2 ? 'strong' : 'very dangerous'}</small></span></button>`)}${l.length ? '' : html`<p class="empty">Nothing matches.</p>`}`; paintSprites($('#gfl')); };
    show(); $('#gfq').oninput = show; $('#gfl').onclick = e => { const b = e.target.closest('[data-foe]'); if (!b) return; const name = putFoe(m, rules.find(x => x.name == b.dataset.foe)); $('#gfs').textContent = `${name} is on the map. ${++n > 1 ? `That’s ${n}. ` : ''}Add another, or choose Done.`; };
  }
  // people and animals on the map that are only a picture: choosing one for the fight gives it a page from the rules, picked by what it looks like
  const plainOnes = m => { const from = party(m)[0] || {x: 0, y: 0}, far = t => Math.max(Math.abs(t.x - from.x), Math.abs(t.y - from.y)); return tokensOn(m.id).filter(t => !get('chars', t.char) && !t.down && !(ui.safe && t.hidden)).sort((a, b) => far(a) - far(b)).slice(0, 8); };
  const others = m => { const l = plainOnes(m); return l.length ? html`<h4>Also on this map</h4><ul class="gwho">${l.map(x => html`<li><button type="button" data-act="gBring" data-arg="${x.id}" aria-pressed="false">${spr('s:' + x.sprite)}<span>${tokenInfo(x).name}</span></button></li>`)}</ul>` : ''; };
  async function bring(id) {
    const m = sessionMap(); if (isPlayer() || !m) return; try { rules ||= await (await fetch('srd-monsters.json')).json(); } catch { return toast('The list of creatures didn’t load. Try again.'); }
    const t = get('tokens', id); if (!t || get('chars', t.char)) return; const x = rules.find(r => r.name == (Guide.LOOKS.find(([re]) => re.test(t.sprite)) || [0, 'Commoner'])[1]), kind = t.name || packName(t.sprite), n = all('chars').filter(c => c.look == kind).length, name = kind + (n ? ' ' + (n + 1) : ''), cid = newId();
    g.skip.delete(id); S.commit([{col: 'chars', id: cid, doc: {...foeDoc(x), look: kind, name, sprite: 's:' + t.sprite}}, {col: 'tokens', id, doc: {...t, char: cid, name}}]); const f = turns(); if (f && !f.wait && !f.calm) A.gJoin(id); render();
  }
  const foeDoc = x => ({kind: 'npc', foe: x.name, role: '', size: x.size.split(' ')[0], type: x.type, align: x.align, ac: x.ac, hpMax: x.hp, speedText: x.speed, ab: x.ab, sv: x.sv, sk: x.sk, res: x.res, imm: x.imm, vul: x.vul, senses: x.senses, langs: x.lang, cr: x.cr, ...(x.init != null ? {init: x.init} : {}), actions: x.act.map(([kind, name, text]) => ({kind, name, text})), sprite: guessSprite(x), unknown: true});
  function putFoe(m, x) {
    const near = party(m).find(t => t.id == lmap.pickId) || party(m)[0], from = near ? [near.x, near.y] : startOf(m), all4 = spots(m, ...from, 60), far = all4.findIndex(([a, b]) => Math.max(Math.abs(a - from[0]), Math.abs(b - from[1])) >= 4), at = all4[far < 0 ? 0 : far];
    // one that was used before and is no longer on a map is used again
    const same = all('chars').filter(c => c.foe == x.name && !c.look), free = same.find(c => !tokenOf(c.id)), id = free?.id || newId(), tid = newId(), name = free?.name || x.name + (same.length ? ' ' + (same.length + 1) : '');
    S.commit([...(free ? [] : [{col: 'chars', id, doc: {...foeDoc(x), name}}]), {col: 'tokens', id: tid, doc: {char: id, name, map: m.id, x: at[0], y: at[1], dir: 0, hidden: false}}]); // the name on the token is what players see
    const t = turns(); if (t && !t.wait && !t.calm) A.gJoin(tid); render(); return name;
  }
  function meter(m) {
    const gr = get('groups', PL().g), pcs = (gr?.members || []).map(ch).filter(Boolean), l = fighters(m).filter(t => get('chars', t.char).kind != 'pc' && picked(t) && (gr?.npcs || []).find(n => n.id == t.char)?.att != 'Friendly').map(t => get('chars', t.char)); if (!pcs.length) return ''; if (!l.length) return html`<div class="gmeter"><b>Nobody to fight yet</b><span>Pick someone above, or add an enemy.</span></div>`;
    const lv = pcs.map(c => calcPC(c).level), sum = [0, 1, 2].map(i => lv.reduce((a, x) => a + (Guide.BUDGET[Math.min(10, x) - 1][i]), 0)), xp = l.reduce((a, c) => a + calcNPC(c).xp, 0), i = xp > sum[2] ? 3 : xp > sum[1] ? 2 : xp > sum[0] ? 1 : 0, big = l.find(c => num(c.cr) > Math.max(...lv)); if (Math.max(...lv) > 10) return '';
    return html`<div class="gmeter m${i}"><b>${['Easy fight', 'Fair fight', 'Hard fight', 'Too much for this group'][i]}</b><span>${['Good for learning.', 'It will cost them something.', 'Someone may fall.', 'They could all fall. Take someone out, or give them a way to escape.'][i]}</span>${big ? html`<span>${big.name} is stronger than anyone here, and could drop a character in one turn.</span>` : ''}</div>`;
  }
  function masterView(m) {
    const gr = get('groups', PL().g), t = turns(), k = g.tab, tab = (v, l) => html`<button type="button" data-act="gTab" data-arg="${v}" aria-pressed="${k == v}">${l}</button>`;
    const body = {
      now: () => html`<section><h3>What to do now</h3><ol class="gloop"><li>Say what they see, one other sense, and one thing they can touch or talk to.</li><li>Ask one of them by name: “What do you do?”</li><li>If it could fail and that would matter, ask for a roll. If not, it works.</li><li>Say what happens. If they failed, something changes or it costs them. Never “nothing happens”.</li></ol><div class="row">${A.tell ? btn('tell', '', 'Tell the scene', 'main') : ''}${A.ask ? btn('ask', '', 'Ask for a roll') : ''}</div></section>
        <section class="secret">${gr && !ui.safe ? field('groups/' + gr.id + '/next', 'Your plan for tonight', gr.next, {area: 1, rows: 5, ph: 'Write how it starts, and a few things that might happen'}) : ''}</section>
        <section><h3>Which roll?</h3><p class="tip">Say 10 for easy, 15 for medium, 20 for hard. Don’t tell the players the number.</p><ul class="gchk">${Guide.CHECKS.slice(0, 12).map(([a, b]) => html`<li><span>${a}</span><b>${b}</b></li>`)}</ul></section>`,
      fight: () => t && !t.calm ? html`${won(t) ? html`<section><h3>Every enemy is down</h3><p>Say how it ends, then end the fight.</p><div class="row">${btn('gPeace', '', 'End the fight', 'main')}</div></section>` : foeView(t)}<section><h3>${t.wait ? 'Rolling initiative' : 'Round ' + t.round}</h3>${t.wait ? html`<p>Players roll on their own screens. You can roll for anyone who isn’t here.</p><div class="row">${btn('gRest', '', 'Roll for everyone left', 'main')}</div>` : html`<p class="tip">Say whose turn it is, and who’s next. Offer a beginner two or three choices.</p>`}<ol class="gorder">${t.list.map((x, i) => { const o = info(x); return o && !(ui.safe && x.hidden) ? html`<li class="${!t.wait && i == t.at ? 'on' : ''}"><button type="button" class="quiet" data-act="mFind" data-arg="${x.id}">${o.name}</button><small>${x.n ?? '…'}${o.max && (o.pc || !ui.safe) ? ` · ${o.hp} of ${o.max} HP` : ''}${o.down ? ' · down' : !o.pc && o.hp <= o.max / 2 ? ' · Bloodied, tell them' : ''}</small>${!t.wait && i != t.at ? btn('gTurnTo', i, 'Turn') : ''}${btn('gOut', x.id, 'Remove', 'quiet')}</li>` : ''; })}</ol>
        ${(l => l.length ? html`<details data-open="gadd" ${ui.open.has('gadd') ? new Safe('open') : ''}><summary>Bring in someone who’s here</summary><div class="row">${l}</div></details>` : '')([...fighters(m).filter(x => !t.list.some(y => y.id == x.id)).map(x => btn('gJoin', x.id, tokenInfo(x).name || 'Someone they haven’t met')), ...(t.wait ? [] : plainOnes(m).slice(0, 6).map(x => btn('gBring', x.id, tokenInfo(x).name)))])}<div class="row">${t.wait ? btn('gPeace', '', 'Call it off', 'quiet') : btn('gFoes', '', 'Add an enemy')}</div></section><section><h3>If it isn’t fun any more</h3><dl class="gdl">${Guide.STUCK.filter(x => /fight/.test(x[0])).map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl></section>`
        : html`<section><h3>Who is fighting?</h3><ul class="gwho">${fighters(m).filter(x => !(ui.safe && x.hidden)).map(x => { const o = tokenInfo(x), on = picked(x); return html`<li><button type="button" data-act="gPickF" data-arg="${x.id}" aria-pressed="${on}">${spr(o.c.sprite)}<span>${o.name || 'Someone they haven’t met'}${x.hidden ? html`<small>hidden from players</small>` : ''}</span></button></li>`; })}</ul>${others(m)}${meter(m)}<div class="row">${(foe => html`${btn('gFoes', '', 'Add an enemy', foe ? '' : 'main')}${btn('gFight', '', 'Roll initiative', foe ? 'main' : '')}`)(fighters(m).some(x => get('chars', x.char).kind != 'pc' && picked(x)))}</div><p class="tip">Everyone rolls to see who acts first, and the site keeps the order.</p></section>`,
      stuck: () => html`<section><h3>Give me an idea</h3><div class="row">${btn('gTwist', '', g.twist ? 'Another surprise' : 'Something happens', 'main')}${btn('gNpc', '', g.npc ? 'Another person' : 'I need a person')}</div>${g.twist ? html`<p class="gidea">${g.twist}</p>` : ''}${g.npc ? html`<p class="gidea"><b>${g.npc[0]}</b> ${g.npc[1]}, ${g.npc[2]}, and ${g.npc[3]}.</p>${btn('gNpcAdd', '', 'Save as an NPC')}` : ''}</section><section><h3>What’s wrong?</h3>${Guide.STUCK.map(([a, b], i) => html`<details data-open="gs${i}" ${ui.open.has('gs' + i) ? new Safe('open') : ''}><summary>${a}</summary><p>${b}</p></details>`)}</section>`,
      notes: () => ui.safe ? html`<section><p>Your notes are hidden.</p></section>` : gr ? html`<section class="secret">${field('groups/' + gr.id + '/notes', 'Your notes on this group', gr.notes, {area: 1, rows: 8, ph: 'Names, promises, secrets, loose ends'})}</section>${(gr.members || []).map(ch).filter(c => c?.story).map(c => html`<section><h3>${c.name || 'Unnamed'}</h3>${paras(c.story)}</section>`)}<section><h3>Last time</h3>${paras(sessionsOf(gr.id).find(x => x.id != PL().sid)?.ending || 'Nothing written yet.')}</section>` : ''
    };
    return html`${top('Master’s screen', ui.safe ? 'Your notes are hidden' : 'Only you see this')}<div class="gtabs">${tab('now', 'Now')}${tab('fight', 'Fight')}${tab('stuck', 'I’m stuck')}${tab('notes', 'Notes')}</div>${body[k]()}<section><div class="row">${btn('guide', 'home', 'All the help')}</div></section>`;
  }
  function playerView(m) {
    const c = me(), k = c && calcPC(c), t = turns();
    return html`${top('What can I do?', 'Anything. Say it in your own words')}
      ${c && curHp(c, k.hp) <= 0 ? html`<section class="gdown">${deathView(c)}</section>` : t && !t.calm ? html`<section><h3>In a fight</h3><p>On your turn you can move and do one of these.</p>${actions()}</section>` : html`<section><h3>Say what your character does</h3><p class="big">“I hide behind the cart.” “I offer him my ring.” “I ask her why she’s crying.”</p><p>${A.doing ? `Say it out loud, or write it at the bottom. You can also ${tap.toLowerCase()} someone on the map to see what you can do with them. You’ll see what to roll, and the master decides how it ends.` : 'The master tells you what happens. If it could go wrong, they ask you for a roll. If not, it just works.'}</p></section>`}
      ${c && (c.conds || []).length ? html`<section><h3>What’s affecting you</h3><dl class="gdl">${c.conds.map(x => html`<div><dt>${x}</dt><dd>${CONDITIONS[x]}</dd></div>`)}</dl><p class="tip">Ask the master how to end it.</p></section>` : ''}
      <section><h3>What you’re good at</h3>${c ? html`<ul class="gchk">${[...Guide.CHECKS].filter(x => x[1] != 'Arcana' || c.magic).map((x, i) => [x, i]).sort(([a, i], [b, j]) => k.skills[b[1]] - k.skills[a[1]] || i - j).map(([[a, b]]) => html`<li><span>${a}</span>${d20(b, k.skills[b] - k.down, `${b} ${sign(k.skills[b] - k.down)}`)}</li>`)}</ul><p class="tip">The best comes first. A roll is a d20 plus the number.</p>` : html`<p>You need a character first.</p>${btn('newPC', '', 'Make my character', 'main')}`}</section>
      <section><h3>Stuck?</h3><ul class="gideas">${Guide.HELP.find(x => x[1].startsWith('What to say'))[2].map(x => html`<li>${x}</li>`)}</ul><div class="row">${btn('guide', 'home', 'How to play')}</div></section>`;
  }
  mapSide = (was => m => was(m) || (g.open && playing() && !U().build ? isPlayer() ? playerView(m) : masterView(m) : null))(mapSide);

  /* ---------- getting ready ---------- */
  const theGroup = () => PL() && get('groups', PL().g) || get('groups', ui.pg) || lastGroup(all('groups').sort(byName)) || all('groups')[0];
  function steps() {
    const gr = theGroup(), folk = (S.folk || []).filter(p => gr && (p.group == gr.id || (p.chars || []).some(c => (gr.members || []).includes(c)))), mem = (gr?.members || []).filter(ch), no = folk.filter(p => !(p.chars || []).some(ch));
    return [
      [!!gr, 'Make a group', 'The people who play together, and their place on the map.', gr ? btn('open', 'g-' + gr.id, 'Open ' + gr.name) : above('playGroup') ? '' : btn('playGroup', '', 'Make a group', 'main')],
      ...(S.me ? [[!!folk.length, 'Add your players', folk.length ? `${folk.map(p => p.name).join(', ')} can sign in.` : S.folk?.length ? `${S.folk.map(p => p.name).join(', ')} can sign in. Bring them into this group when you start the session.` : 'Everyone gets their own way to sign in.', btn('open', 'players', folk.length ? 'Players' : 'Add a player', gr && !folk.length ? 'main' : '')]] : []),
      [!!mem.length && !no.length, 'Give everyone a character', no.length ? `${no.map(p => p.name).join(', ')} still ${no.length == 1 ? 'needs' : 'need'} one. They can make it when they sign in.` : mem.length ? `${mem.map(i => ch(i).name || 'Unnamed').join(', ')}` : 'Players can make their own when they sign in, or you can do it for them.', gr ? btn('gMake', gr.id, 'Make one together') : ''],
      [!!gr && !!(get('locals', gr.nextMap) || mapOfGroup(gr)), 'Choose where it starts', 'A map the group can walk around in.', gr ? btn('playOpen', gr.id, 'Choose a map') : ''],
      [!!gr?.next?.trim(), 'Plan the evening', 'Four questions. One line each is enough.', gr ? btn('gPlan', gr.id, gr.next?.trim() ? 'Change the plan' : 'Answer them') : '']];
  }
  // the page's own big button may already offer the same thing
  const above = a => !!document.querySelector(`#page .next [data-act="${a}"]`);
  function homeView(who) {
    if (who == 'player') { const c = me(), d = Practice.did('scene'); return html`<h3>${!c ? 'First, your character' : d ? 'You’re ready' : 'Never played before?'}</h3><p>${!c ? 'Answer five short questions, and you have someone to play.' : d ? 'When the master opens the session, it starts here by itself.' : 'Try a practice scene on your own. It takes a few minutes, and teaches you all you need.'}</p><div class="row">${!c && !above('newPC') ? btn('newPC', '', 'Make my character', 'main') : ''}${btn('gScene', '', d ? 'Play the practice again' : 'Play the practice scene', c && !d ? 'main' : '')}${btn('guide', 'home', 'How to play')}</div>`; }
    const l = steps(), left = l.filter(x => !x[0]).length, first = l.findIndex(x => !x[0]), row = ([ok, t, x, b], i) => html`<li class="${ok ? 'ok' : i == first ? 'cur' : ''}"><i aria-label="${ok ? 'Done' : 'To do'}">${ok ? '✓' : i + 1}</i><div><b>${t}</b><small>${x}</small></div>${b}</li>`;
    const tut = !PL() && theGroup()?.id != 'tut' && !all('sessions').some(s => s.group == 'tut') && get('groups', 'tut');
    return html`${tut ? html`<p class="gfirst">First time as the master? Start with a ready-made evening. ${btn('playPick', 'tut', tut.name)}</p>` : ''}<h3>${left ? 'Getting ready' : 'You’re ready to play'}</h3>${left ? html`<ol class="gsteps">${l.map((s, i) => s[0] ? '' : row(s, i))}</ol>` : ''}${left < l.length ? html`<details class="gdone" data-open="gdone" ${ui.open.has('gdone') ? new Safe('open') : ''}><summary>${left ? `${l.length - left} of ${l.length} done` : 'See or change what’s ready'}</summary><ol class="gsteps">${l.map((s, i) => s[0] ? row(s, i) : '')}</ol></details>` : ''}<div class="row">${btn('gTable', '', Practice.did('table') ? 'Practise being the master again' : 'Practise being the master', '')}${btn('guide', 'home', 'How to play')}</div>`;
  }
  // a plan is written into the group's own "Plan for next time", so it can be read and changed anywhere
  const ALSO = ['rest', 'Anything else'];
  function openPlan(id) { const gr = get('groups', id), was = {}, d = $('#dlg'); const ALL = [...Guide.PLAN, ALSO]; let rest = gr.next || ''; for (const [k, q] of ALL) { const h = q + '\n', i = rest.indexOf(h); if (i < 0) continue; const e = Math.min(...ALL.map(p => rest.indexOf('\n\n' + p[1] + '\n', i)).filter(x => x >= 0), rest.length); was[k] = rest.slice(i + h.length, e); rest = (rest.slice(0, i) + rest.slice(e)).trim(); } rest = [rest, was.rest].filter(Boolean).join('\n\n');
    d.innerHTML = html`<div class="dh"><h2>Plan the evening</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><form id="gplan" data-id="${id}">${Guide.PLAN.map(([k, q, h]) => html`<label class="fld"><span>${q}</span><textarea id="gp-${k}" rows="2" placeholder="${h}">${was[k] || ''}</textarea></label>`)}${rest ? html`<label class="fld"><span>${ALSO[1]}</span><textarea id="gp-rest" rows="2">${rest}</textarea></label>` : ''}<p class="tip">Only you see this. Leave out whatever you like. You’ll have it beside the map while you play.</p><div class="row"><button class="main">Save the plan</button></div></form>`; d.showModal(); }
  document.addEventListener('submit', e => { if (e.target.id != 'gplan') return; e.preventDefault(); const v = k => $('#gp-' + k)?.value.trim(), next = [...Guide.PLAN, ALSO].map(([k, q]) => v(k) && q + '\n' + v(k)).filter(Boolean).join('\n\n'); setDoc('groups', e.target.dataset.id, {next}); $('#dlg').close(); toast('Your plan is saved.', 1); });

  /* ---------- the help page ---------- */
  function sheetHelp() {
    const c = me(); if (!c) return ''; const k = calcPC(c), a = c.attacks?.[0], x = a && calcAttack(c, k, a), best = Object.entries(k.skills).sort((p, q) => q[1] - p[1])[0], ab = SKILLS[best[0]], abA = a && (a.ab ?? (a.kind == 'r' ? 1 : a.kind == 'f' && k.m[1] > k.m[0] ? 1 : 0)), tr = num(c.skills?.[best[0]]);
    return html`<section><h3>${c.name || 'Your character'}, explained</h3><dl class="gnum"><div><dt>${k.hp}</dt><dd><b>Hit Points.</b> How much you can take. At 0 you fall.</dd></div><div><dt>${k.ac}</dt><dd><b>Armor Class.</b> What an enemy has to roll to hit you.</dd></div>${a ? html`<div><dt>${sign(x.hit)}</dt><dd><b>${a.name}.</b> Your ${ABIL[abA]} gives ${sign(k.m[abA])}${a.prof === false ? '' : ` and your training gives ${sign(k.pb)}`}${num(a.bonus) ? `, and the weapon ${sign(num(a.bonus))}` : ''}. If you hit, roll ${x.dmg}.</dd></div>` : ''}<div><dt>${sign(best[1])}</dt><dd><b>${best[0]}.</b> Your best skill. Your ${ABIL[ab]} gives ${sign(k.m[ab])}${tr ? ` and your training gives ${sign(k.pb * tr)}` : ''}.</dd></div></dl></section>`;
  }
  function helpList() {
    const who = isPlayer() ? 'player' : 'master', q = g.q.trim().toLowerCase(), hit = s => Lang.has(s, q), l = Guide.HELP.filter(x => (!x[0] || x[0] == who || q) && (!q || hit(x[1]) || x[2].some(hit))).sort((a, b) => (b[0] == who) - (a[0] == who) || 0), con = Object.entries(CONDITIONS).filter(([n, t]) => q && (hit(n) || hit(t))), act = Guide.ACTIONS.filter(([n, t]) => q && (hit(n) || hit(t))), chk = Guide.CHECKS.filter(([a, b]) => q && (hit(a) || hit(b)));
    return html`${q ? '' : sheetHelp()}${con.length || act.length || chk.length ? html`<section><h3>In short</h3><dl class="gdl">${[...act, ...con, ...chk.map(([a, b]) => [b, a + '.'])].map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl></section>` : ''}${l.map(([w, t, x]) => html`<section><h3>${t}</h3><ul class="gideas">${x.map(y => html`<li>${y}</li>`)}</ul></section>`)}${l.length || con.length || act.length || chk.length ? '' : html`<p class="empty">Nothing about that here. Ask the master, or decide something fair and keep playing.</p>`}`;
  }
  function openHelp() {
    g.q = ''; dlg.innerHTML = html`<div class="dh"><h2>How to play</h2><button type="button" class="x" data-act="gHelpX" aria-label="Close">✕</button></div><div class="row">${isPlayer() ? btn('gScene', '', 'Play the practice scene', 'main') : html`${btn('gTable', '', 'Practise being the master', 'main')}${btn('gScene', '', 'See the players’ practice')}`}</div><input id="ghq" type="search" placeholder="Search: prone, sneak, dying" aria-label="Search the help" autocomplete="off"><div id="ghl"></div><section><h3>Tips while you play</h3><div class="seg" role="group" aria-label="Tips">${[['on', 'Show tips'], ['off', 'No tips']].map(([v, t]) => html`<button type="button" data-act="gTips" data-arg="${v}" aria-pressed="${read('tips', 'on') == v}">${t}</button>`)}${btn('gTipsNew', '', 'Show them all again', 'quiet')}</div></section>`;
    const f = () => { $('#ghl').innerHTML = String(helpList()).replace(/\bClick\b/g, tap).replace(/\bclick\b/g, tap.toLowerCase()); }; f(); $('#ghq').oninput = e => { g.q = e.target.value; f(); }; dlg.showModal(); dlg.scrollTop = 0; dlg.querySelector('h2').focus?.();
  }

  /* ---------- one short tip at the right moment ---------- */
  // the first steps are learned by doing them: each one leaves by itself once it's done
  const learning = () => isPlayer() && playing() && ui.route.v == 'm' && !turns() && !!me(), leading = () => !isPlayer() && playing() && ui.route.v == 'm' && !U().build && !turns();
  const mine = () => (PL()?.acts || []).filter(a => isMine(a.char)); let opened = false; new MutationObserver(() => { const v = $('#verbs'); if (v && !v.hidden && !opened) { opened = true; render(); } }).observe(main, {subtree: true, attributes: true, attributeFilter: ['hidden']});
  const STEPS = [['p1', 'p2', 'p3'], ['m1', 'm2']];
  const TIPS = [
    ['down', () => isPlayer() && playing() && me() && curHp(me(), calcPC(me()).hp) <= 0, 'You’ve fallen, but you’re not dead. On your turn, roll to hold on. Any healing wakes you.'],
    ['cond', () => isPlayer() && playing() && me()?.conds?.length, () => { const n = me().conds.at(-1); return `${n}: ${CONDITIONS[n]}`; }],
    ['p1', () => learning() && !W().still, () => `${tap} the ground to walk there.`, () => read('walked')],
    ['p2', () => learning(), () => `${tap} a person or a thing to see what you can do.`, () => opened || mine().length],
    ['p3', () => learning(), 'Or write anything you like at the bottom. You can try whatever you want.', () => mine().length],
    ['hurt', () => isPlayer() && playing() && me() && curHp(me(), calcPC(me()).hp) <= calcPC(me()).hp / 2 && curHp(me(), calcPC(me()).hp) > 0, 'You’re at half your Hit Points or less. Tell the others, and think about pulling back.'],
    ['sheet', () => isPlayer() && ui.route.v == 'c' && isMine(ui.route.id) && !ui.edit.has('chars/' + ui.route.id), tap + ' any number on your sheet and the site rolls it for you, with the bonus added.'],
    ['m1', () => leading(), 'Say what they see and hear. “Tell the scene” puts it on their screens.', () => PL().say || PL().acts?.length],
    ['m2', () => leading(), 'Now ask one of them by name: “What do you do?” Their answer shows up here.', () => PL().acts?.length],
    ['mfight', () => !isPlayer() && turns() && !turns().wait && !turns().calm, 'Say whose turn it is and who’s next. On an enemy’s turn, choose who it attacks, and the site does the numbers.'],
    ['mbuild', () => !isPlayer() && ui.route.v == 'm' && U().build, 'Pick what to add on the left, then click the map. Nothing is final, and Undo is at the top.'],
    ['mnpc', () => !isPlayer() && ui.route.v == 'c' && ch(ui.route.id)?.kind == 'npc' && ui.edit.has('chars/' + ui.route.id), 'A name, what they want and one habit are enough. You only need numbers if they might fight.'],
    ['mworld', () => !isPlayer() && ui.route.v == 'build', 'Paint the land, then place towns and groups. Players see your changes straight away, unless you mark a place as hidden.']];
  let showing = null, seen = new Set(read('tips-seen', '').split(',').filter(Boolean)); const seeKey = k => k == 'cond' ? 'cond-' + me()?.conds?.at(-1) : k;
  function tipView() {
    for (const [k, on, , did] of TIPS) if (did && !seen.has(k) && on() && did()) { seen.add(k); keep('tips-seen', [...seen].join(',')); if (k == 'p3') toast('That’s all you need. The rest is up to you.', 1); }
    if (read('tips', 'on') != 'on' || document.querySelector('dialog[open]') || $('#start') || (S.state != 'ready' && !S.me) || !card.hidden || innerWidth < 800 && !$('#side').hidden || ['#tell', '#ask'].some(q => $(q) && !$(q).hidden)) return null;
    const x = TIPS.find(([k, f]) => { try { return !seen.has(seeKey(k)) && f(); } catch { return false; } }); showing = x ? seeKey(x[0]) : null; if (!x) return null;
    const set = STEPS.find(l => l.includes(x[0])); if (set) return html`<p>${typeof x[2] == 'function' ? x[2]() : x[2]}</p><div class="row"><small class="gstep">${set.indexOf(x[0]) + 1} of ${set.length}</small>${btn('gGot', '', 'Skip', 'quiet')}</div>`;
    return html`<p>${typeof x[2] == 'function' ? x[2]() : x[2]}</p><div class="row">${btn('gGot', '', 'Got it', 'main')}${btn('gMore', '', 'Tell me more', 'quiet')}</div>`;
  }
  const got = () => { if (showing) { seen.add(showing); keep('tips-seen', [...seen].join(',')); } };
  Object.assign(A, {
    guide(where) { if (where == 'home' || !playing() || ui.route.v != 'm') return openHelp(); g.open = !(g.open && !U().sel); keep('guide-open', g.open ? 1 : ''); U().sel = null; U().info = false; render(); },
    gShut() { g.open = false; keep('guide-open', ''); render(); }, gTab(t) { g.tab = t; render(); }, gFold() { g.fold = !g.fold; render(); }, gPlan: openPlan, gGot() { got(); render(); }, gMore() { got(); render(); openHelp(); }, gHelpX() { dlg.close(); },
    gTwist() { g.twist = any(Guide.TWISTS.filter(x => x != g.twist)); render(); }, gNpc() { g.npc = [any(Guide.NAMES), any(Guide.WANTS), any(Guide.HABITS), any(Guide.SECRETS)]; render(); },
    npcMake(id) { const n = any(Guide.NAMES), w = any(Guide.WANTS), h = any(Guide.HABITS), x = any(Guide.SECRETS); setDoc('chars', id, {name: n, role: any(['Innkeeper', 'Guard', 'Miner', 'Trader', 'Hunter', 'Smith', 'Sailor', 'Healer', 'Messenger', 'Farmer']), story: `${n} ${h}.`, secret: `${n} ${w}, and ${x}.`}); render(); },
    gNpcAdd() { const [n, w, h, s] = g.npc, id = newId(), gr = get('groups', PL()?.g); S.commit([{col: 'chars', id, doc: {kind: 'npc', name: n, role: '', size: 'Medium', type: 'humanoid', ab: [10, 10, 10, 10, 10, 10], ac: 10, hpMax: 4, cr: 0, sprite: randomLook(), unknown: true, secret: `${n} ${w}, ${h}, and ${s}.`}}, ...(gr ? [{col: 'groups', id: gr.id, doc: {...gr, npcs: [...(gr.npcs || []), {id, att: 'Unknown'}]}}] : [])]); g.npc = null; toast(`${n} is under Characters. Put them on the map with Build, then People.`, 1); },
    gTips(v) { keep('tips', v); for (const b of dlg.querySelectorAll('[data-act=gTips]')) b.setAttribute('aria-pressed', b.dataset.arg == v); render(); }, gTipsNew() { seen = new Set(); keep('tips-seen', ''); A.gTips('on'); toast('You’ll see the tips again.'); }
  });

  /* ---------- any rules word on a sheet explains itself ---------- */
  const word = document.createElement('div'); word.id = 'gword'; word.hidden = true; word.setAttribute('role', 'status'); document.body.append(word); let onWord = null;
  const shutWord = () => { word.hidden = true; onWord = null; };
  const wordAt = e => e.target.closest?.('.gwhat'), tell = el => { if (onWord == el) return shutWord(); onWord = el; const n = el.dataset.w; word.innerHTML = html`<b>${n}</b><p>${Guide.WORDS[n]}</p>`; word.hidden = false; const r = el.getBoundingClientRect(), h = word.offsetHeight; word.style.left = Math.max(12, Math.min(r.left, innerWidth - word.offsetWidth - 12)) + 'px'; word.style.top = (r.bottom + 6 + h < innerHeight ? r.bottom + 6 : r.top - h - 6) + 'px'; };
  document.addEventListener('click', e => { const el = wordAt(e); if (el) { e.preventDefault(); tell(el); } else if (!word.hidden) shutWord(); });
  document.addEventListener('keydown', e => { if (e.key == 'Escape' && !word.hidden) shutWord(); const el = wordAt(e); if (el && (e.key == 'Enter' || e.key == ' ')) { e.preventDefault(); tell(el); } }); addEventListener('scroll', shutWord, true);
  const markWords = () => { if (ui.route.v != 'c') return; for (const el of document.querySelectorAll('#page .vital dt, #page .abils h4, #page .skills li>span')) { if (el.classList.contains('gwhat')) continue; const n = el.firstChild?.textContent.trim(); if (!Guide.WORDS[n]) continue; el.classList.add('gwhat'); el.dataset.w = n; el.tabIndex = 0; el.setAttribute('role', 'button'); } };

  /* ---------- joining the page ---------- */
  // the server refuses these steps too; this says why, before anyone starts walking
  lead = (was => (id, x, y) => { if (isPlayer() && !myTurn()) { const t = turns(), c = now(t); toast(t.wait ? 'Roll initiative first.' : c ? `It’s ${nameOf(c)}’s turn. You can walk on yours.` : 'It isn’t your turn. You can walk on yours.'); return 0; } return was(id, x, y); })(lead);
  const link = Object.assign(document.createElement('a'), {href: '#guide', id: 'ghow', textContent: 'How to play'}); $('nav').append(link); link.addEventListener('click', e => { e.preventDefault(); openHelp(); });
  let last = ''; const drew = draw;
  draw = function () {
    const t = turns(), cur = now(t), key = cur ? t.round + '|' + cur.id : ''; let show = null; if (key != last) { last = key; show = cur && !U().build && (!isPlayer() || isMine(tok(cur)?.char)) ? cur.id : null; if (show && !isPlayer()) lmap.pickId = show; g.atk = 0; g.blow = null; if (!isPlayer() && cur && !t.calm && get('chars', tok(cur)?.char)?.kind == 'npc') g.tab = 'fight'; if (cur) { U().walked[cur.id] = 0; if (isMine(tok(cur)?.char)) { g.fold = innerWidth < 800; if (innerWidth < 800) g.open = false; lmap.pickId = cur.id; U().sel = null; document.title = 'Your turn!'; } } if (!cur || !isMine(tok(cur)?.char)) document.title = W().name || 'Our world'; }
    drew(); markWords(); if (onWord && !onWord.isConnected) shutWord(); if (show) lmap.centre(show); const inPlay = playing() && ui.route.v == 'm' && !!lm();
    for (const [e, f] of [[strip, () => inPlay ? stripView() : null], [card, () => inPlay && isPlayer() ? turnView() : null], [tip, tipView]]) { const v = f(); mount(e, v, !!v); } // in this order: a tip never shows over the card
    more.hidden = !inPlay || U().build || innerWidth < 800 && !card.hidden || [...main.querySelectorAll('[data-act="guide"]')].some(b => b != more && !b.closest('#side') && b.offsetParent); if (!more.hidden) { more.textContent = isPlayer() ? 'What can I do?' : 'Master’s screen'; more.setAttribute('aria-pressed', g.open); }
    const h = $('#page #guide'); if (h) { const v = String(homeView(h.dataset.for || (isPlayer() ? 'player' : 'master'))); if (h._h != v) { h._h = v; h.innerHTML = v; paintSprites(h); } }
    // the strip sits under the map's bar, however many rows that has, and story cards sit under the strip
    const bar = $('#lbar'), css = document.documentElement.style; if (!strip.hidden) { strip.style.top = bar.offsetTop + bar.offsetHeight + 8 + 'px'; css.setProperty('--under', strip.offsetTop + strip.offsetHeight + 10 + 'px'); }
    document.body.classList.toggle('turning', !strip.hidden); document.body.classList.toggle('rolling', !card.hidden && (!!t?.wait || !!card.querySelector('[data-act=gDeath]')));
  };
  return {turns, myTurn, steps, homeView, open: openHelp};
})());
render();

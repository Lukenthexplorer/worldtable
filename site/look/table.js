// The table: a home page for the master and for players, the master's words on everyone's screen, and rolls the master asks for.
// Kept in the world document while a session runs: play.say {id, text, by, sprite, about}, play.ask {id, chars, what, label, why, about, adv, dc}, play.hurt {token, name, total} (damage the master can take off; players never get it)
// and play.acts [{id, char, text, what, target}], what players do: in their own words, or one of the rolls below, and the token they do it to. Each player gets only their own; about shows it to all once the master answers.
// The difficulty (dc) is only for the master; the server leaves it out of what players get (see cloud/src/view.js).
const Table = (() => {
  const main = $('main'), box = id => { const e = document.createElement('div'); e.id = id; e.hidden = true; main.append(e); return e; }, told = box('tell'), asked = box('ask'), doing = box('act'); told.setAttribute('role', 'status'); asked.setAttribute('role', 'status');
  const mind = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) || '' : sessionStorage.setItem(k, v); } catch { return ''; } };
  const helper = () => !!A.guide, guideBtn = (where, label) => helper() ? btn('guide', where, label) : '';
  const change = (ch, more = []) => settle([...more, {col: 'world', id: 'main', doc: {...W(), play: {...PL(), ...ch}}}]);

  /* ----- home ----- */
  const before = g => sessionsOf(g.id).find(s => (s.ending || s.summary) && !(PL()?.g == g.id && num(s.n) == num(PL().n)));
  const recap = g => { const s = before(g); return s ? html`<section class="parch"><small>${[`Session ${s.n}`, ago(s.date)].filter(Boolean).join(' · ')}</small><h2>${s.title || 'Last time'}</h2><div class="prose">${paras(s.summary)}${s.ending ? html`<p class="ending">${s.ending}</p>` : ''}</div></section>` : html`<section class="parch"><h2>The story so far</h2><div class="prose">${g.about ? paras(g.about) : html`<p>The first page is still blank. It fills up as you play.</p>`}</div></section>`; };
  const line = c => { const k = c.card ? null : calcPC(c); return [k ? k.classText : c.cls, c.species].filter(Boolean).join(' · '); }, life = c => { const max = c.card ? c.max : calcPC(c).hp; return html`${hpBar(curHp(c, max), max)}<small>${curHp(c, max)} of ${max} hit points</small>`; };
  // full: for the master's home, each one's hit points and Armor Class too
  const ac = c => c.card ? c.ac : calcPC(c).ac;
  function heroes(g, who, full) {
    return html`<ul class="heroes">${(g.members || []).map(i => get('chars', i)).filter(Boolean).map(c => { const p = who.find(x => x.char == c.id); return html`<li><a href="#c-${c.id}">${spr(c.sprite, 'lg')}<span><b>${c.name || 'Unnamed'}</b><small>${line(c)}</small><small class="${p?.on ? 'on' : ''}">${p ? `${p.name}, ${p.on ? 'here now' : 'not here'}` : c.player ? 'Played by ' + c.player : isPlayer() ? '' : 'No player yet'}</small>${full ? html`<span class="stat">${life(c)}<small class="ac">Armor Class ${ac(c) ?? '?'}</small></span>` : ''}</span></a></li>`; })}</ul>`;
  }
  // setup steps still to do (the guide's list), so that box only opens by itself while something is left
  const prepLeft = () => { try { return Guide.steps().some(x => !x[0]); } catch { return false; } };
  function homeView() {
    if (S.state != 'ready' && !all('world').length) return null; const p = PL();
    if (isPlayer()) {
      const me = S.me.chars.map(i => get('chars', i)).find(Boolean), g = (me && groupOfChar(me.id)) || all('groups')[0], on = p?.on && sessionMap();
      return html`<div class="thome"><header><small>${W().name || ''}</small><h1>${me ? me.name || 'Your character' : `Welcome, ${S.me.name}`}</h1><p>${me ? line(me) : 'Every player tells the story of one character. Yours comes first.'}</p></header>
      <div class="next">${!me ? btn('newPC', '', 'Make my character', 'main big') : p ? on ? btn('playBack', '', 'Go to the table', 'main big') : html`<a class="btnlike main big" href="#play">Take my seat</a>` : ''}<p>${!me ? 'It takes a few minutes, and you can change everything later.' : p ? p.on ? `Session ${p.n} is being played right now.` : `The master has opened session ${p.n}.` : 'No session is open right now. When the master opens one, this page takes you there.'}</p></div>
      <div id="guide" data-for="player"></div>
      <div class="tcols"><div>${g ? recap(g) : ''}</div><div>${me ? html`<section class="mine"><h3>My character</h3><a href="#c-${me.id}">${spr(me.sprite, 'lg')}</a><div>${life(me)}<p>Armor Class ${calcPC(me).ac}</p><a class="btnlike" href="#c-${me.id}">Open my sheet</a></div></section>` : ''}${g && (g.members || []).some(i => i != me?.id && get('chars', i)) ? html`<section><h3>Your companions</h3>${heroes({members: g.members.filter(i => i != me?.id)}, crowd(g))}<div class="row"><a class="btnlike" href="#people">Everyone I know</a></div></section>` : ''}</div></div></div>`;
    }
    const gs = all('groups').sort(byName), g = gs.length ? get('groups', p?.g || ui.pg) || lastGroup(gs) : null;
    if (!g) return html`<div class="thome"><header><small>${W().name || ''}</small><h1>Sessions</h1><p>A campaign starts with a group of characters.</p></header><div class="next">${btn('playGroup', '', 'Make the first group', 'main big')}</div><div id="guide" data-for="master"></div></div>`;
    // the master's home is a short list of sessions: the one being played, the next one of each group, and the ones already played. Each opens its own page
    const past = all('sessions').filter(x => get('groups', x.group)).sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')) || num(y.n) - num(x.n));
    const item = (href, t, sub, tag, on) => html`<li><a href="${href}"><span><b>${t}</b><small>${sub}</small></span>${tag ? html`<em class="${on ? 'on' : ''}">${tag}</em>` : ''}</a></li>`;
    return html`<div class="thome shome"><header><small>${W().name || ''}</small><h1>Sessions</h1></header>
    <div class="next">${goBtn(g)}<p>${g.name || 'Unnamed group'}</p></div>
    ${p ? html`<section><h3>Happening now</h3><ul class="slist">${item('#sn-' + p.g, `Session ${p.n}`, get('groups', p.g)?.name || 'Unnamed group', p.on ? 'Being played' : 'Waiting room', 1)}</ul></section>` : ''}
    ${gs.some(x => x.id != p?.g) ? html`<section><h3>Coming up</h3><ul class="slist">${gs.filter(x => x.id != p?.g).map(x => item('#sn-' + x.id, `Session ${nextN(x)}`, x.name || 'Unnamed group', x.next ? 'Plan written' : 'No plan yet'))}</ul></section>` : ''}
    <section><h3>Already played</h3>${past.length ? html`<ul class="slist">${past.map(x => item('#s-' + x.id, sesName(x), [get('groups', x.group)?.name, ago(x.date)].filter(Boolean).join(' · ')))}</ul>` : html`<p class="empty">None yet.</p>`}</section>
    <details class="mprep" data-open="mprep" ${prepLeft() || ui.open.has('mprep') ? new Safe('open') : ''}><summary>Setup and help</summary><div id="guide" data-for="master"></div></details></div>`;
  }
  const sesName = x => x.title ? `Session ${x.n}: ${x.title}` : `Session ${x.n}`;
  // the big button for a group's next session: start it, or go back to it while it's open
  function goBtn(g) {
    const p = PL(), some = (g.members || []).some(i => get('chars', i)), alone = !!S.folk && !S.folk.length; // alone: no player accounts yet
    if (p && p.g != g.id) return html`<a class="btnlike big" href="#sn-${p.g}">Session ${p.n} of ${get('groups', p.g)?.name || 'another group'} is open</a>`;
    return p ? p.on ? btn('playBack', '', `Go back to session ${p.n}`, 'main big') : html`<a class="btnlike main big" href="#play">Waiting room for session ${p.n}</a>` : some ? btn('playStart', g.id, `Start session ${nextN(g)}`, alone ? 'big' : 'main big') : btn('newPC', g.id, 'Add the first character', 'main big');
  }
  // one session's own page. sn-<group>: the next one (or the one being played), with the plan and the party. s-<session>: one already played
  function sessionView(r) {
    const back = html`<p class="back"><a href="#home">← All sessions</a></p>`;
    if (r.v == 's') {
      const x = get('sessions', r.id), g = x && get('groups', x.group); if (!x) return html`<p class="empty">This session isn’t here. <a href="#home">See all sessions</a></p>`;
      return html`<div class="thome">${back}<header><small>${[g?.name, ago(x.date)].filter(Boolean).join(' · ')}</small><h1>${sesName(x)}</h1>${x.when ? html`<p>${x.when}</p>` : ''}</header>
      <div class="tcols"><div><section class="parch"><h2>What happened</h2><div class="prose">${x.summary ? paras(x.summary) : html`<p>Nothing written yet.</p>`}${x.ending ? html`<p class="ending">${x.ending}</p>` : ''}</div></section>${x.notes ? html`<section class="secret"><h3>Master’s notes</h3><div class="prose">${paras(x.notes)}</div></section>` : ''}</div>
      <div>${g ? html`<section><h3>The party</h3>${heroes(g, crowd(g), true)}<div class="row"><a class="btnlike" href="#g-${g.id}">Edit in the campaign</a></div></section>` : ''}</div></div></div>`;
    }
    const g = get('groups', r.id), p = PL(); if (!g) return html`<p class="empty">This group isn’t here. <a href="#home">See all sessions</a></p>`;
    const mine = p && p.g == g.id, here = whereIs(g), who = crowd(g), some = (g.members || []).some(i => get('chars', i)), alone = !!S.folk && !S.folk.length;
    return html`<div class="thome">${back}<header><small>${g.name || 'Unnamed group'}</small><h1>Session ${mine ? p.n : nextN(g)}</h1><p>${here[0].toUpperCase() + here.slice(1)}</p></header>
    <div class="next">${goBtn(g)}<p>${mine ? p.on ? 'It is being played right now.' : 'Players are taking their seats.' : p ? '' : some ? alone ? 'No player can join yet. You can still start it to try things alone.' : `It opens in ${startMap(g)?.name || 'a new map'}. ${!S.me ? '' : who.length ? 'You can change that in the waiting room.' : 'You bring in your players in the waiting room.'}` : 'A session needs at least one character in the group.'}</p></div>
    <div class="tcols"><div><section class="secret"><h3>Your plan for next time</h3>${field(`groups/${g.id}/next`, 'Only you see this.', g.next, {area: 1, rows: 10, ph: 'Where does it open? What do they find? Who wants something from them?'})}</section>${recap(g)}</div>
    <div><section><h3>The party</h3>${heroes(g, who, true)}<div class="row">${btn('newPC', g.id, 'New character')}<a class="btnlike" href="#g-${g.id}">Whole campaign</a></div></section></div></div></div>`;
  }

  /* ----- the master's words ----- */
  const speakers = () => { const g = get('groups', PL().g), near = new Set(tokensOn(ui.route.id).map(t => t.char)), mine = new Set((g?.npcs || []).map(n => n.id)); return all('chars').filter(c => c.kind == 'npc').sort((a, b) => near.has(b.id) - near.has(a.id) || mine.has(b.id) - mine.has(a.id) || byName(a, b)); };
  const dialog = (title, body) => { const d = $('#dlg'); d.innerHTML = html`<div class="dh"><h2>${title}</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div>${body}`; d.showModal(); paintSprites(d); return d; };
  let draft = '', about = null; // about: what this answers, {act, ask, text}
  function tell(lead = '', why = null, by = '') {
    if (!playing() || isPlayer()) return; about = why; const g = get('groups', PL().g);
    dialog(lead || 'Tell the scene', html`<form id="ftell">${why?.text ? html`<p class="quote">${why.text}</p>` : ''}<p class="tip">Read it aloud too. It appears on every player’s screen as a page of the story.</p>
    <label class="fld"><span>${by ? 'What do they say?' : lead ? 'What happens?' : 'What do they see, hear or smell?'}</span><textarea id="tl-text" rows="6" maxlength="4000" required placeholder="Snow falls on the empty road. Far ahead, one window is lit.">${draft}</textarea></label>
    <label class="fld"><span>Who is speaking?</span><select id="tl-by"><option value="">You, the narrator</option>${speakers().map(c => html`<option value="${c.id}">${ui.safe && c.unknown ? 'Someone they haven’t met' : c.name || 'Unnamed'}</option>`)}</select></label>
    <label class="chk"><input type="checkbox" id="tl-keep" checked><span>Add it to this session’s story</span></label>
    ${g?.next && !ui.safe ? html`<details class="secret read"><summary>Your plan for tonight</summary>${paras(g.next)}</details>` : ''}
    <div class="row"><button class="main">Show it to the players</button>${btn('cutPick', '', 'Play a cutscene instead')}</div></form>`);
    $('#tl-by').value = by; $('#tl-text').focus(); $('#tl-text').oninput = e => draft = e.target.value;
  }
  const acts = () => PL()?.acts || [], without = id => acts().filter(a => a.id != id), quote = a => `${get('chars', a.char)?.name || 'Someone'}: “${a.text}”`;
  function say() {
    const text = $('#tl-text').value.trim(), c = get('chars', $('#tl-by').value), keep = $('#tl-keep').checked; if (!text || !playing()) return; const s = get('sessions', PL().sid), on = about?.text || ''; draft = ''; $('#dlg').close();
    const by = c ? c.unknown ? '???' : c.name || '' : ''; // someone they haven't met keeps their name
    change({say: {id: newId(), text, by, sprite: c?.sprite || '', about: on}, ...(about?.act ? {acts: without(about.act)} : {}), ...(about?.ask ? {ask: null} : {})}, keep && s ? [{col: 'sessions', id: s.id, doc: {...s, summary: [s.summary, on, c ? `${by}: “${text}”` : text].filter(Boolean).join('\n')}}] : []); render();
  }

  /* ----- rolls the master asks for ----- */
  const PLAIN = [['Notice something', 'Perception'], ['Search for clues', 'Investigation'], ['Sneak or hide', 'Stealth'], ['Convince someone', 'Persuasion'], ['Lie to someone', 'Deception'], ['Frighten someone', 'Intimidation'], ['Tell if someone is lying', 'Insight'], ['Climb, jump or swim', 'Athletics'], ['Balance or tumble', 'Acrobatics'], ['Pick a pocket', 'Sleight of Hand'], ['Know about magic', 'Arcana'], ['Remember the past', 'History'], ['Know about gods', 'Religion'], ['Know about nature', 'Nature'], ['Find food or tracks', 'Survival'], ['Help the wounded', 'Medicine'], ['Calm an animal', 'Animal Handling'], ['Put on a show', 'Performance']];
  const HARD = [['Easy', 10], ['Medium', 15], ['Hard', 20], ['Very hard', 25]], theirs = k => { try { return Guide[k]; } catch { return null; } };
  const names = () => [['Do something', theirs('CHECKS') || PLAIN], ['Resist something', ABIL.map(a => [{Strength: 'Hold on or push back', Dexterity: 'Dodge', Constitution: 'Endure poison or pain', Intelligence: 'See through an illusion', Wisdom: 'Resist fear or charm', Charisma: 'Resist being possessed'}[a] || a, a + ' save'])], ['Something else', [...ABIL.map(a => [`Plain ${a}`, a]), ['Who acts first', 'Initiative']]]];
  const title = w => w in SKILLS || ABIL.includes(w) ? w + ' check' : w;
  const weapon = (c, w) => w.startsWith('attack:') && (c.attacks || []).find(a => a.name == w.slice(7)), said = (c, w) => w.startsWith('attack:') ? `${w.slice(7)} attack` : title(w);
  const plain = w => w.startsWith('attack:') ? `Attack with ${w.slice(7)}` : ((theirs('CHECKS') || PLAIN).find(x => x[1] == w) || [title(w)])[0];
  const bonus = (c, w) => { const k = calcPC(c), a = weapon(c, w); if (w.startsWith('attack:')) return (a ? calcAttack(c, k, a).hit : 0) - k.down; const i = ABIL.indexOf(w.replace(/ save$/, '')); return (w in SKILLS ? k.skills[w] : w == 'Initiative' ? k.init : / save$/.test(w) ? k.saves[i] : k.m[i]) - k.down; };
  const dice = b => `1d20 ${b < 0 ? '-' : '+'} ${Math.abs(b)}`;
  function ask(who = '', what = '', why = null) {
    if (!playing() || isPlayer()) return; about = why; const mem = (get('groups', PL().g)?.members || []).map(i => get('chars', i)).filter(Boolean); if (!mem.length) return toast('Nobody is in this group yet.');
    dialog('Ask for a roll', html`<form id="fask">${why?.text ? html`<p class="quote">${why.text}</p>` : html`<p class="tip">Only ask when failing would be interesting too. Otherwise it simply works.</p>`}<label class="fld"><span>What are they trying to do?</span><select id="as-what">${names().map(([l, o]) => html`<optgroup label="${l}">${o.map(([t, w]) => html`<option value="${w}" ${w == what ? new Safe('selected') : ''}>${t} (${title(w)})</option>`)}</optgroup>`)}</select></label>
    <fieldset class="who"><legend>Who rolls?</legend>${mem.map(c => html`<label class="chk"><input type="checkbox" name="who" value="${c.id}" ${!who || who == c.id ? new Safe('checked') : ''}>${spr(c.sprite)}<span>${c.name || 'Unnamed'}</span></label>`)}</fieldset>
    <fieldset class="who" ${ui.safe ? new Safe('hidden') : ''}><legend>How hard is it? Only you see this.</legend>${[['I’ll decide', 0], ...HARD].map(([l, n]) => html`<label class="chk"><input type="radio" name="dc" value="${n}" ${n ? '' : new Safe('checked')}><span>${l}${n ? `: ${n}` : ''}</span></label>`)}</fieldset>
    <fieldset class="who"><legend>Does something help or get in the way?</legend>${[['No', 0], ['Something or a friend helps (advantage)', 1], ['It gets in the way (disadvantage)', -1]].map(([l, n]) => html`<label class="chk"><input type="radio" name="adv" value="${n}" ${n ? '' : new Safe('checked')}><span>${l}</span></label>`)}</fieldset>
    <label class="fld"><span>Why? Players read this. You can leave it empty.</span><input id="as-why" maxlength="200" autocomplete="off" placeholder="The guard turns his lantern your way."></label>
    <div class="row"><button class="main">Ask for the roll</button></div></form>`);
  }
  function send(f) {
    const chars = [...f.querySelectorAll('[name=who]:checked')].map(e => e.value), what = $('#as-what').value; if (!chars.length) return toast('Choose who rolls.'); if (!playing()) return;
    const on = n => +f.querySelector(`[name=${n}]:checked`).value; $('#dlg').close(); change({ask: {id: newId(), chars, what, label: title(what), why: $('#as-why').value.trim(), about: about?.text || '', adv: on('adv'), dc: on('dc')}, ...(about?.act ? {acts: without(about.act)} : {})}); render();
  }
  // what came back, for the question that is open now
  // kept by question (a character each) and by a player's own action
  let got = {}; const keepGot = () => { got = Object.fromEntries(Object.entries(got).slice(-60)); mind('got', JSON.stringify(got)); };
  try { got = JSON.parse(mind('got')); } catch { }
  const heard = (r, id) => {
    if (!r) return; const own = (S.folk || []).find(p => p.id == r.who)?.chars || [r.char], keep = k => { got[k] = {total: r.total, nat: r.nat || 0}; keepGot(); render(); };
    const x = acts().find(x => x.what && !got[x.id] && (id ? x.id == id : own.includes(x.char) && r.label == said(get('chars', x.char), x.what))); if (x) { keep(x.id); return change({acts: acts().map(a => a.id == x.id ? {...a, done: true} : a)}); }
    const s = PL()?.say; if (s?.hit && own.includes(s.hit) && r.label == `${s.with.slice(7)} damage`) return change({say: null, hurt: {token: s.target || '', name: s.targetName || '', total: r.total}});
    const a = PL()?.ask; if (!a || r.label != a.label) return; const c = id || a.chars.find(c => own.includes(c) && !got[a.id + c]); if (c && !got[a.id + c]) keep(a.id + c);
  };
  // the dice take over S.onRoll once every script has loaded, so this waits for them
  addEventListener('DOMContentLoaded', () => { const was = S.onRoll; S.onRoll = r => { was?.(r); if (!isPlayer()) heard(r); }; });
  const rolled = () => { try { return (localStorage.getItem('rolled') || '').split(' '); } catch { return []; } }, mark = k => { try { localStorage.setItem('rolled', rolled().slice(-20).concat(k).join(' ')); } catch { } };
  const did = (a, c) => !!a.done || rolled().includes(a.id + c); let busy = false;
  async function answer(id) {
    const a = PL()?.ask, c = get('chars', id); if (!a || !c || c.card || busy) return; busy = true; ui.adv = a.adv || 0; let r; try { r = await roll(a.label, dice(bonus(c, a.what))); } finally { busy = false; } if (!r) return;
    if (isPlayer()) mark(a.id + id); else heard(r, id); render();
  }

  /* ----- the cards over the map ----- */
  // a player rolls for the action they picked, or the master does it for them
  async function actGo(id) {
    const a = acts().find(a => a.id == id), c = a && get('chars', a.char); if (!c || c.card || busy) return; busy = true; let r; try { r = await roll(said(c, a.what), dice(bonus(c, a.what))); } finally { busy = false; } if (!r) return;
    if (isPlayer()) mark(a.id + a.char); else heard(r, id); render();
  }


  /* ----- clicking someone on the map: what you can do to them, right there ----- */
  // the character a player acts with: the one whose turn it is, then the one they lead, then the first in the group
  const hero = () => { if (!isPlayer()) return null; const g = get('groups', PL()?.g), l = S.me.chars.map(i => get('chars', i)).filter(c => c && !c.card && (g?.members || []).includes(c.id)), t = PL()?.turns || W().turns, on = i => l.find(c => c.id == get('tokens', i)?.char); return on(t?.list?.[t.at]?.id) || on(lmap.pickId) || l[0] || null; };
  const DEED = {Persuasion: n => `Persuade ${n}`, Intimidation: n => `Frighten ${n}`, Deception: n => `Lie to ${n}`, Insight: n => n == 'them' ? 'Are they lying?' : `Work out if ${n} is lying`, 'Sleight of Hand': n => `Steal from ${n}`, Medicine: n => `Tend to ${n}`, 'Animal Handling': n => `Calm ${n}`, Investigation: n => `Search ${n}`, Athletics: n => `Grab or shove ${n}`, Perception: n => `Look closely at ${n}`, Stealth: n => `Sneak past ${n}`};
  // a name every player may read: only what the map already tells them
  const openName = t => { const c = get('chars', t?.char); return t?.name || (c && !c.unknown && c.name) || 'someone'; };
  const deed = (a, name = openName) => { const t = a.target && get('tokens', a.target), n = t && (name(t) || 'them'); return !n ? plain(a.what) : a.what.startsWith('attack:') ? `Attack ${n} with ${a.what.slice(7)}` : DEED[a.what]?.(n) || `${plain(a.what)}: ${n}`; };
  const seenName = t => tokenInfo(t).name;
  const masterName = t => tokenInfo(t).name || openName(t);
  const menu = box('verbs'); let aim = null, spot = null, whole = false; addEventListener('pointerup', e => { if (e.target.tagName == 'CANVAS') spot = [e.clientX, e.clientY]; }, true);
  const shut = () => { aim = spot = null; };
  // the page would open an empty panel for someone else's character, and walk with them instead of your own
  function aimed() {
    const u = U(), id = String(u.sel || '').startsWith('tokens/') && u.sel.slice(7); if (!id) { whole = false; return; } if (!isPlayer() || !playing() || u.build || whole) return; const t = get('tokens', id); if (!t) return;
    u.sel = null; const c = hero(), own = c && tokenOf(c.id); if (isMine(t.char)) lmap.pickId = id; else if (own) lmap.pickId = own.id; aim = id;
  }
  const picked = lmap.on.pick; lmap.on.pick = function (type, id, x, y) {
    if (ui.barMore) { ui.barMore = false; render(); }
    if (type != 'tokens') aim = null; const i = isPlayer() && playing() && !U().build ? type == 'things' ? id : type ? -1 : thingAt(Math.floor(x ?? -1), Math.floor(y ?? -1)) : -1; if (i >= 0) { aim = '#' + i; U().sel = null; return render(); }
    return picked.apply(this, arguments);
  };
  // something in the way on that square, such as a chest or a table. What you can walk over doesn't count
  const thingAt = (x, y) => lmap.inside(x, y) && lmap.seenAt(x, y) && !lmap.free(x, y) ? lm().things.findLastIndex(o => { const [w, h] = PACK.by.get(o.id)?.t || [1, 1]; return x >= Math.floor(o.x) && x < o.x + w && y >= Math.floor(o.y) && y < o.y + h; }) : -1;
  const thing = () => String(aim || '')[0] == '#' ? lm()?.things?.[aim.slice(1)] : null, thingName = o => o.name || packName(o.id);
  function thingView(o) {
    const c = hero(), wait = c && !turn(), off = wait || !c ? new Safe('disabled') : '', b = (w, l) => html`<button type="button" data-act="actAim" data-arg="${w}" ${off}><b>${l}</b><small>${w ? `${w} ${sign(bonus(c, w))}` : 'No roll'}</small></button>`;
    return html`<header><div><h3>${thingName(o)}</h3></div>${btn('aimShut', '', '✕', 'x', new Safe('aria-label="Close"'))}</header>${o.say ? paras(o.say) : ''}${!c ? '' : html`${wait ? html`<p class="wait">You can do this when it’s your turn.</p>` : ''}<div class="acts">${b('Perception', 'Look closely')}${b('Investigation', 'Search it')}${b('', 'Use it')}${b('Athletics', 'Force or break it')}${b('Sleight of Hand', 'Pick a lock or trap')}${b('Stealth', 'Hide behind it')}</div><div class="row">${walkBtn()}${btn('aimMore', '', 'Something else…', 'quiet', off)}</div>`}`;
  }
  const walkBtn = () => W().still || !turn() ? '' : btn('aimGo', '', 'Walk over', 'quiet');
  const WORD = {far: 'Too far away', walk: 'Walk there and attack', throw: 'Throw'};
  const apart = (t, me) => { const at = i => { const r = lmap.rt.get(i.id); return r ? [Math.round(r.x), Math.round(r.y)] : [i.x, i.y]; }, [a, b] = at(t), [x, y] = at(me); return Math.max(Math.abs(a - x), Math.abs(b - y)) * 5; };
  const reach = w => /reach/i.test(w.note || '') ? 10 : 5, stepsLeft = (c, me) => fighting() ? Math.max(0, Math.floor((calcPC(c).speed - (U().walked[me.id] || 0)) / 5)) : 99;
  const howTo = (c, w, me, far) => !w || w.kind == 'r' || !me || far <= reach(w) ? '' : /thrown/i.test(w.note || '') && far <= 60 ? 'throw' : W().still || !stepsLeft(c, me) ? 'far' : 'walk';
  // walks up to someone, no further than the turn allows; true once they are within reach
  async function walkUp(c, me, t, w, again = 2) {
    t = get('tokens', t.id) || t; me = get('tokens', me.id) || me; // where they really stand: on a slow screen the pictures come later
    const to = lmap.rt.get(t.id), r = lmap.rt.get(me.id); if (!to || !r) return false; const x = t.x, y = t.y, full = new Set(tokensOn(t.map).filter(k => k.id != me.id && !tokenInfo(k).down).map(k => k.x + ',' + k.y));
    let best = null; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (!i && !j || !lmap.inside(X, Y) || !lmap.free(X, Y) || full.has(X + ',' + Y)) continue; const p = lmap.way([Math.round(r.x), Math.round(r.y)], [X, Y]), end = p?.at(-1); if (end && end[0] == X && end[1] == Y && (!best || p.length < best.length)) best = p; }
    if (!best) { toast('There is no way to get next to them.'); return false; } lmap.pickId = me.id; if (!lead(me.id, ...best.at(-1))) return false; r.path.length = Math.min(r.path.length, stepsLeft(c, me));
    for (let i = 0; i < 60 && r.path.length; i++) await new Promise(ok => setTimeout(ok, 150)); if (apart(t, me) <= reach(w)) return true; if (again && stepsLeft(c, me) > 0) return walkUp(c, me, t, w, again - 1); toast('They’re still too far away. You walked as far as you can this turn.'); return false;
  }
  function menuView() {
    const o1 = thing(); if (o1 && isPlayer() && playing() && ui.route.v == 'm' && lm()?.id == sessionMap()?.id && S.db?.act) return thingView(o1);
    const t = aim && get('tokens', aim), m = sessionMap(); if (!t || !isPlayer() || !playing() || ui.route.v != 'm' || t.map != m?.id || !S.db?.act) { aim = null; return null; }
    const c = hero(), o = tokenInfo(t), n = o.name || 'them', me = c && tokenOf(c.id), self = isMine(t.char), far = me && me.map == t.map ? Math.max(Math.abs(me.x - t.x), Math.abs(me.y - t.y)) * 5 : 0, wait = c && !turn(); let off = wait || !c ? new Safe('disabled') : '';
    const down = c && curHp(c, calcPC(c).hp) <= 0; if (down && !wait) off = new Safe('disabled');
    const b = (w, label, small = '', dead = false) => { const k = bonus(c, w); return html`<button type="button" data-act="actAim" data-arg="${w}" ${dead ? new Safe('disabled') : off}><b>${label}</b><small>${small || `${w.startsWith('attack:') ? 'To hit' : w} ${sign(k)}`}</small></button>`; }, one = l => l.map(w => b(w, DEED[w]('them')));
    const head = html`<header>${spr(o.c ? o.c.sprite : 's:' + t.sprite)}<div><h3>${o.name || 'Someone you don’t know'}</h3><small>${self ? 'You' : [o.down ? 'Down' : '', far ? `${far} feet away` : ''].filter(Boolean).join(' · ')}</small></div>${btn('aimShut', '', '✕', 'x', new Safe('aria-label="Close"'))}</header>`;
    if (!c) return html`${head}<p>You need a character in this group first. Ask the master to add yours.</p>`;
    const why = wait ? html`<p class="wait">You can do this when it’s your turn.</p>` : '', more = btn('aimMore', '', 'Something else…', 'quiet', off);
    if (self) return html`${head}${why}<div class="acts">${b('Perception', 'Look around')}${b('Stealth', 'Hide')}${b('Investigation', 'Search here')}</div><div class="row">${more}${btn('aimSelf', '', 'Hit points and conditions', 'quiet')}</div>`;
    const beast = /wolf|\brat\b|horse|dog|hound|bear|boar|deer|crow|raven|\bcat\b|goat|cow|sheep|spider|snake|\bbat\b|\bbird\b|fish|elk|moose/.test(String(o.s?.id || '')); // told from the picture, the only thing a player is given
    const hit = (c.attacks || []).filter(a => a.name).slice(0, 4), talk = html`<button type="button" data-act="aimTalk" ${off}><b>Talk to them</b><small>No roll</small></button>`;
    return html`${head}${why}${o.pc ? html`<div class="acts">${talk}${b('Medicine', 'Tend their wounds')}${b('Insight', 'Read their mood')}</div>` : html`${hit.length ? html`<h4>Attack</h4><div class="acts">${hit.map(a => { const h = howTo(c, a, me, far); return b('attack:' + a.name, a.name, h && `${WORD[h]}${h == 'far' ? '' : ` ${sign(bonus(c, 'attack:' + a.name))}`}`, h == 'far'); })}</div>` : ''}<h4>${o.down ? 'They’re down' : beast ? 'Tame or scare' : 'Talk'}</h4><div class="acts">${o.down ? one(['Investigation', 'Medicine']) : beast ? one(['Animal Handling', 'Intimidation']) : html`${talk}${one(['Persuasion', 'Intimidation', 'Deception'])}`}</div>${o.down ? '' : html`<h4>Try something</h4><div class="acts">${one([beast ? 'Stealth' : 'Insight', ...(beast ? [] : ['Sleight of Hand']), 'Athletics', 'Perception'])}</div>`}`}<div class="row">${far > 5 ? walkBtn() : ''}${more}</div>`;
  }
  function place() { // beside the one who was clicked; on a phone the style sheet puts it at the bottom
    if (menu.hidden || innerWidth < 800) { menu.style.left = menu.style.top = ''; return; } const m = main.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, [x, y] = spot ? [spot[0] - m.left, spot[1] - m.top] : [m.width / 2 - w / 2 - 36, m.height / 2]; const left = x + 36 + w < m.width - 12 ? x + 36 : x - w - 36;
    menu.style.left = Math.max(12, Math.min(left, m.width - w - 12)) + 'px'; menu.style.top = Math.max(70, Math.min(y - h / 2, m.height - h - 12)) + 'px';
  }
  // tells the master what a player does, and to whom
  async function act(text, what, target = '') {
    const c = hero(); if (!c) return false; try { await S.db.act(text, what, target, c.id); mind('acted', turnKey()); return true; } catch (e) { toast(e.code == 'failed_precondition' ? 'It isn’t your turn yet.' : 'That didn’t reach the master. Try again.'); return false; }
  }
  addEventListener('keydown', e => { if (e.key == 'Escape' && aim && !$('#dlg').open) { shut(); render(); } });


  /* ----- marks over the map: who is being targeted, and spots people point at ----- */
  const over2 = box('marks'), points = []; over2.hidden = false; over2.setAttribute('aria-hidden', 'true');
  const aims = () => { if (!playing() || ui.route.v != 'm' || lm()?.id != sessionMap()?.id || U().build) return []; const c = hero(); return [...new Set([aim, ...acts().filter(a => !isPlayer() || a.char == c?.id).map(a => a.target)])].filter(i => i && lmap.rt.get(i)); };
  let marking = 0; function marks() {
    marking = 0; const now = Date.now(), at = lmap.cv.getBoundingClientRect(), base = main.getBoundingClientRect(), L = [], ox = at.left - base.left, oy = at.top - base.top; while (points[0] && now - points[0].t > 4500) points.shift();
    for (const id of aims()) { const h = lmap.hits.findLast(h => h.type == 'tokens' && h.item.id == id); if (h) L.push(['t' + id, 'aim', h.x + h.w / 2 + ox, h.y + oy - 6, '']); }
    for (const p of points) if (ui.route.v == 'm' && p.map == lm()?.id) { const [x, y] = lmap.toScreen(p.x, p.y).map((v, i) => v + (i ? oy : ox)), X = Math.max(26, Math.min(x, base.width - 26)), Y = Math.max(80, Math.min(y, base.height - 100)); L.push(['p' + p.t + p.who, x == X && y == Y ? 'spot' : 'spot far', X, Y, p.who]); }
    const keep = new Set(L.map(l => l[0])); for (const e of [...over2.children]) if (!keep.has(e.dataset.k)) e.remove();
    for (const [k, cls, x, y, name] of L) { let e = [...over2.children].find(e => e.dataset.k == k); if (!e) { e = document.createElement('div'); e.dataset.k = k; e.append(document.createElement('i')); if (name) { const s = document.createElement('span'); s.textContent = name; e.append(s); } over2.append(e); } e.className = cls; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
    if (L.length) marking = requestAnimationFrame(marks);
  }
  const mark2 = () => { if (!marking) marking = requestAnimationFrame(marks); };
  S.onPoint = m => { points.push({...m, t: Date.now()}); if (m.map == lm()?.id) Game.play('page'); mark2(); };
  // hold still on the map to point at a spot for everyone
  let hold = 0, from = null; const letGo = () => { clearTimeout(hold); from = null; };
  addEventListener('pointerdown', e => { letGo(); if (e.target.tagName != 'CANVAS' || e.button || !main.contains(e.target) || !playing() || ui.route.v != 'm' || U().build || !S.db?.point) return; from = [e.clientX, e.clientY]; const [x, y] = lmap.tileAt(e.offsetX, e.offsetY); hold = setTimeout(() => { if (!from || lmap.ptr.size != 1 || !lmap.inside(Math.floor(x), Math.floor(y))) return; lmap.moved = 99; S.db.point(lm().id, x, y); }, 550); }, true);
  addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) letGo(); }, true); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, letGo, true);

  let shown = '', opening = '';
  const BRIEF = /^It (works|doesn’t work|hits|misses)\.$/; let fading = '';
  function tellView() {
    const p = PL(); if (!p?.on) return null; const g = get('groups', p.g), key = `${p.g}|${p.n}`, s = g && before(g), first = g && mind('opened') != key && (s || g.about);
    if (first) { opening = key; return html`<div class="parch page"><small>${s ? 'Last time' : 'The story begins'}</small><h2>${s ? s.title || `Session ${s.n}` : g.name}</h2><div class="prose">${paras(s ? s.ending || s.summary : g.about)}</div><div class="row">${btn('tellShut', 'open', isPlayer() ? 'Begin' : 'I’ve read it aloud. Begin', 'main')}</div></div>`; }
    const t = p.say; if (!t || mind('heard') == t.id) return null; const mine = !isPlayer();
    if (BRIEF.test(t.text) && t.about) { if (fading != t.id) { fading = t.id; setTimeout(() => { mind('heard', t.id); render(); }, 7000); } return html`<div class="parch brief"><div class="prose"><i>${t.about}</i><b>${t.text}</b></div>${t.score ? html`<span class="score">${t.score}</span>` : ''}${btn('tellShut', t.id, '✕', 'x', new Safe('aria-label="Close"'))}</div>`; }
    return html`<div class="parch page ${mine ? 'small' : ''}">${t.about ? html`<p class="quote">${t.about}</p>` : ''}${t.by ? html`<div class="voice">${t.sprite ? spr(t.sprite) : ''}<h2>${t.by}</h2></div>` : ''}<div class="prose">${paras(t.text)}</div>${t.score ? html`<p class="score">${t.score}</p>` : ''}<div class="row">${mine ? html`<small>On every player’s screen</small>${btn('tellEnd', '', 'Put it away for everyone')}` : btn('tellShut', t.id, 'Close', 'main')}</div></div>`;
  }
  // what the players say they do, waiting for the master's answer
  const hurtView = () => { const h = PL().hurt; return h ? html`<div class="parch"><h3>${h.total} damage${h.name ? ` to ${h.name}` : ''}</h3><div class="row">${get('tokens', h.token) ? tokenInfo(get('tokens', h.token)).max ? btn('hurtTake', '', 'Take it off', 'main') : btn('hurtFall', '', 'They fall', 'main') : html`<small>Take it off their Hit Points.</small>`}${btn('hurtNo', '', !get('tokens', h.token) ? 'Done' : tokenInfo(get('tokens', h.token)).max ? 'Dismiss' : 'Still standing', 'quiet')}</div></div>` : ''; };
  const enough = n => n >= 20 ? 'Enough even for something hard (20).' : n >= 15 ? 'Enough for medium (15), not for hard (20).' : n >= 10 ? 'Enough for easy (10), not for medium (15).' : 'Not enough, even for something easy (10).';
  const actsView = () => isPlayer() || !playing() ? '' : html`${hurtView()}${acts().filter(a => get('chars', a.char)).map(a => {
    const c = get('chars', a.char), mine = got[a.id], vs = foeOf(a), both = mine && vs, wins = both && (a.what.startsWith('attack:') && mine.nat ? mine.nat == 20 : mine.total >= vs.total + (vs.tie ? 1 : 0)), hit = a.what.startsWith('attack:'), alone = mine && !vs && !aimAt(a) && !hit, roll = hit ? 'It hits' : 'It works';
    return html`<div class="parch"><div class="voice">${spr(c.sprite)}<b>${c.name || 'Unnamed'}</b></div><p class="prose">${a.what ? deed(a, masterName) : ''}${a.text ? html`${a.what ? ': ' : ''}<i>${a.text}</i>` : ''}</p>
    ${a.what ? html`<ul><li><b>${said(c, a.what)}</b>${mine ? html`<strong>${mine.total}</strong>` : html`<span>Rolling…</span>`}</li>${vs ? html`<li><b>${vs.name}</b><strong>${ui.safe && vs.dc ? '?' : vs.total}</strong></li>` : ''}</ul>${both ? html`<em class="${wins ? 'yes' : 'no'}">${a.what.startsWith('attack:') && vs.dc ? wins ? 'Enough to hit' : 'Not enough to hit' : wins ? `${c.name} wins` : `${vs.name} wins`}</em>` : ''}
      ${alone ? html`<small>${enough(mine.total)}</small>` : ''}<div class="row">${vs ? '' : aimAt(a) ? html`${btn('actVs', a.id, `Roll ${PAIR[a.what]} for ${masterName(aimAt(a))}`, 'main')}` : hit || !mine ? btn('actVs', a.id, hit ? 'Who is it?' : 'Roll against it', hit ? 'main' : '') : ''}${mine ? html`${btn('actEnd', a.id + '|1', roll, both && wins || alone ? 'main' : '')}${btn('actEnd', a.id + '|0', roll == 'It works' ? 'It doesn’t work' : 'It misses', both && !wins || alone ? 'main' : '')}` : hit ? '' : html`</div><div class="row skip"><small>Or no roll at all:</small>${btn('actEnd', a.id + '|1', 'It works')}${btn('actEnd', a.id + '|0', 'It fails')}`}</div><div class="row rest">${alone ? btn('actVs', a.id, 'Roll against it', 'quiet') : ''}${mine ? '' : btn('actRollFor', a.id, 'Roll for them', 'quiet')}${(!vs || !foe[a.id]) && aimAt(a) ? btn('actVsPick', a.id, 'Someone else', 'quiet') : ''}${btn('actNo', a.id, 'Dismiss', 'quiet')}</div>`
      : html`<div class="row">${get('chars', get('tokens', a.target)?.char)?.kind == 'npc' ? btn('actSay', a.id, `Answer as ${masterName(get('tokens', a.target))}`, 'main') : btn('actYes', a.id, 'It works', 'main')}${btn('actRoll', a.id, 'Ask for a roll')}${btn('actMore', a.id, 'Ask how')}${btn('actNo', a.id, 'Dismiss', 'quiet')}</div>`}</div>`; })}`;
  // players get the turn order beside play, the master inside it
  const fighting = () => { const t = PL()?.turns || W().turns; return !!t && !t.calm; };
  // one action in a turn: after it, ending the turn is the next step
  const turnKey = () => { const t = PL()?.turns || W().turns; return t ? `${PL()?.n}|${t.round}|${t.at}` : ''; }, acted = () => fighting() && mind('acted') == turnKey();
  const turn = () => { try { return Guide.myTurn ? Guide.myTurn() : true; } catch { return true; } };
  // in a fight the closest enemies are here too: on a phone they may stand outside the picture
  const near = c => { const T = PL()?.turns || W().turns, me = tokenOf(c.id); return !fighting() || !me ? [] : T.list.map(x => get('tokens', x.id)).filter(t => t && t.map == me.map && !tokenInfo(t).pc && !tokenInfo(t).down).map(t => [t, Math.max(Math.abs(me.x - t.x), Math.abs(me.y - t.y)) * 5]).sort((a, b) => a[1] - b[1]).slice(0, 2); };
  let over = ''; // the action a player wants to change
  const wishView = (c, was) => html`<form id="fwish"><input id="wish" maxlength="400" autocomplete="off" aria-label="What do you do?" placeholder="What do you do?"><button class="${acted() ? '' : 'main'}">Tell the master</button></form><div class="quick">${near(c).map(([t, d]) => html`<button type="button" class="foe" data-act="aimAt" data-arg="${t.id}">${seenName(t) || 'Enemy'}<small>${d} feet</small></button>`)}${(fighting() ? [['Stealth', 'Hide']] : [['Perception', 'Look around'], ['Stealth', 'Hide'], ['Investigation', 'Search']]).map(([w, l]) => html`<button type="button" data-act="actQuick" data-arg="${w}">${l}</button>`)}${btn('doing', '', 'More…')}${was ? btn('actKeep', '', 'Never mind', 'quiet') : ''}</div><small>${acted() ? 'You’ve acted this turn. End your turn when you’re ready.' : `${matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click'} someone or something on the map to act on it.`}</small>`;
  function doView() {
    const p = PL(), c = p?.on && hero(), me = c?.id; if (p?.on && isPlayer() && !me && ui.route.v == 'm') return html`<div class="sent"><span>You have no character in this group yet.<small>Ask the master to add yours, or make one now.</small></span>${btn('newPC', '', 'Make my character', 'main')}</div>`; if (!p?.on || !me || ui.route.v != 'm' || !S.db?.act || (p.ask && p.ask.chars.some(c => isMine(c) && !did(p.ask, c)))) return null; const a = acts().find(a => a.char == me);
    if (curHp(c, calcPC(c).hp) <= 0) { const d = c.ds || {}, ok = num(d.ok), no = num(d.no), tally = `${ok} of 3 successes, ${no} of 3 failures`, line = (t, x) => html`<div class="sent"><span>${t}<small>${x}</small></span></div>`; return ok >= 3 ? line('You’re stable.', 'You won’t die from this. Any healing wakes you.') : no >= 3 ? line('This is where it ends.', 'Talk to the master about what happens now.') : !turn() ? line('You’re down, but not dead.', `On your turn, roll to hold on. ${tally}.`) : fighting() ? null /* the turn card has the button */ : html`<div class="roll-it"><span><b>You’re down, but not dead</b><small>10 or higher is good. ${tally}.</small></span>${btn('gDeath', c.id, 'Roll to hold on', 'main')}</div>`; }
    const s = p.say, w = s?.hit == me && mind('hurt') != s.id && weapon(c, s.with); if (w && !a) return html`<div class="roll-it"><span><b>${s.crit ? 'A critical hit!' : 'It hits!'}</b><small>${s.crit ? 'Twice the dice for damage.' : 'Now see how much it hurts.'}</small></span>${btn('actHurt', '', s.crit ? 'Roll double damage' : 'Roll damage', 'main')}</div>`;
    if (!turn()) { if (!a || a.what && !did(a, me)) return html`<div class="free"><b>Wait for your turn</b></div>`; }
    else if (!a || over == a.id || (fighting() && !acted() && (!a.what || did(a, me)))) return wishView(c, a && over == a.id);
    if (a?.what && !did(a, me) && turn()) { const b = bonus(c, a.what); return html`<div class="roll-it"><span><b>${deed(a, seenName)}</b><small>${b ? `A d20 ${b < 0 ? 'minus' : 'plus'} ${Math.abs(b)}` : 'A d20'}. High is good.</small></span>${btn('actGo', a.id, `Roll ${said(c, a.what)}`, 'main')}${btn('again', '', 'Change', 'quiet')}</div>`; }
    if (a && (!a.what || did(a, me))) return html`<div class="sent"><span>${a.what ? deed(a, seenName) : `“${a.text}”`}<small>The master is deciding what happens.</small></span>${turn() ? btn('again', '', a.what ? 'Do something else' : 'Change', 'quiet') : ''}</div>`;
    return null;
  }
  // what a player can do, in plain words
  function choose(target = '') {
    const c = hero(), at = get('tokens', target); if (!c || !playing()) return; const b = w => { const n = bonus(c, w); return html`<button type="button" data-act="actPick" data-arg="${w}"><b>${plain(w)}</b><small>${w.startsWith('attack:') ? 'Attack' : w} ${sign(n)}</small></button>`; };
    const hit = (c.attacks || []).some(a => a.name) ? html`<h3>Attack</h3><div class="acts">${c.attacks.filter(a => a.name).map(a => b('attack:' + a.name))}</div>` : '', attempt = html`<h3>Try something</h3><div class="acts">${(theirs('CHECKS') || PLAIN).map(([, w]) => b(w))}</div>`;
    dialog('What do you do?', html`<div id="fdo" data-target="${at ? target : ''}">${at ? html`<p class="quote">To ${seenName(at) || 'the one you clicked'}</p>` : ''}<label class="fld"><span>Details for the master. You can leave this empty.</span><input id="do-text" maxlength="400" autocomplete="off" placeholder="behind the barrels, before the guard turns"></label>
    ${fighting() ? html`${hit}${attempt}` : html`${attempt}${hit}`}
    <h3>Something else</h3><p class="tip">Write it above, or just say it aloud. The master picks the roll.</p>${btn('actPick', '', 'Send to the master')}</div>`);
  }
  async function pick(what) {
    const text = $('#do-text').value.trim(); if (!what && !text) { $('#do-text').focus(); return toast('Write what you do first.'); }
    if (await act(text, what, $('#fdo').dataset.target)) $('#dlg').close(); render();
  }
  // the master's roll against a player's: hidden from the players until the master says how it ends
  const PAIR = {Stealth: 'Perception', 'Sleight of Hand': 'Perception', Deception: 'Insight', Persuasion: 'Insight', Insight: 'Deception', Intimidation: 'Insight', Athletics: 'Athletics', Acrobatics: 'Athletics'};
  const theirBonus = (c, w) => { if (!c) return 2; if (c.kind == 'pc') return bonus(c, w); const k = calcNPC(c); return num(c.sk?.[w], k.m[SKILLS[w]] ?? 0); };
  let foe = {}; try { foe = JSON.parse(mind('foe')); } catch { }
  // who an action is done to, when the site knows what they roll against it
  const aimAt = a => { const t = a?.target && get('tokens', a.target), c = t; return c && (a.what.startsWith('attack:') || PAIR[a.what]) ? t : null; };
  const armor = (a, t) => { const name = masterName(t); setFoe(a.id, {name: `${name}’s armor`, who: openName(t), token: t.id, total: acOf(t), dc: 1}); };
  const acOf = t => { const c = get('chars', t.char); return !c ? 12 : c.kind == 'pc' ? calcPC(c).ac : calcNPC(c).ac; }; // no sheet: an ordinary guard
  async function oppose(a, c, w, name) { let r; try { r = await S.db.roll({label: `${name}: ${w}`, expr: dice(theirBonus(c, w)), adv: 0, skin: 6, quiet: true}); } catch { return toast('That roll didn’t go through. Try again.'); } ui.rolls.unshift(r); Dice.show(r); setFoe(a.id, {name, what: w, total: r.total, tie: 1}); }
  const foeOf = a => { const t = !foe[a.id] && a.what?.startsWith('attack:') && aimAt(a); return t ? {name: `${masterName(t)}’s armor`, who: openName(t), token: t.id, total: acOf(t), dc: 1} : foe[a.id]; };
  function counter(id) { const a = acts().find(a => a.id == id), t = aimAt(a); if (!t) return against(id); a.what.startsWith('attack:') ? armor(a, t) : oppose(a, get('chars', t.char), PAIR[a.what], masterName(t)); }
  function against(id) {
    const a = acts().find(a => a.id == id); if (!a) return; const c = get('chars', a.char), hit = a.what.startsWith('attack:'), near = new Set(tokensOn(ui.route.id).map(t => t.char)), folk = speakers(), here = folk.filter(c => near.has(c.id)), far = folk.filter(c => !near.has(c.id)), opts = l => l.map(c => html`<option value="${c.id}">${c.name || 'Unnamed'}</option>`), stand = hit ? tokensOn(sessionMap()?.id).filter(t => t.char && t.char != a.char && tokenInfo(t).max).sort((x, y) => tokenInfo(x).pc - tokenInfo(y).pc || tokenInfo(x).down - tokenInfo(y).down || dist(x, tokenOf(a.char) || x) - dist(y, tokenOf(a.char) || y)) : [], def = PAIR[a.what] || 'Perception';
    dialog(hit ? 'Against their armor' : 'Roll against it', html`<form id="fvs" data-id="${id}"><p class="quote">${c?.name}: ${plain(a.what)}</p>
    ${folk.length || stand.length ? html`<label class="fld"><span>${hit ? 'Who are they attacking?' : 'Who is trying to stop them?'}</span><select id="vs-who">${stand.length ? html`<optgroup label="On this map, nearest first">${stand.map(t => { const o = tokenInfo(t); return html`<option value="t:${t.id}">${o.name || 'Someone they haven’t met'}${ui.safe && !o.pc ? '' : ` (${o.hp} of ${o.max} Hit Points)`}</option>`; })}</optgroup>` : here.length ? html`<optgroup label="On this map">${opts(here)}</optgroup>` : ''}${far.length ? html`<optgroup label="Everyone else">${opts(far)}</optgroup>` : ''}</select></label>
    ${hit ? '' : html`<label class="fld"><span>What do they roll?</span><select id="vs-what">${Object.keys(SKILLS).map(s => html`<option ${s == def ? new Safe('selected') : ''}>${s}</option>`)}</select></label>`}<div class="row"><button class="main">${hit ? 'Use their Armor Class' : 'Roll for them'}</button></div>` : ''}
    <h3>Nobody there? Pick how hard it is</h3><div class="row">${HARD.map(([l, n]) => btn('actDc', `${id}|${n}`, `${l}: ${n}`))}</div><p class="tip">Players don’t see this.</p></form>`);
  }
  const setFoe = (id, o) => { foe = Object.fromEntries(Object.entries({...foe, [id]: o}).slice(-30)); mind('foe', JSON.stringify(foe)); $('#dlg').close(); render(); };
  async function versus(f) {
    const a = acts().find(a => a.id == f.dataset.id), v = $('#vs-who')?.value || '', tk = v.startsWith('t:') && get('tokens', v.slice(2)), c = get('chars', tk ? tk.char : v); if (!a || !c) return; if (a.what.startsWith('attack:')) return tk ? armor(a, tk) : setFoe(a.id, {name: `${c.name}’s armor`, who: c.name, token: '', total: c.kind == 'pc' ? calcPC(c).ac : calcNPC(c).ac, dc: 1});
    oppose(a, c, $('#vs-what').value, c.name);
  }
  function finish(id, ok) {
    const a = acts().find(a => a.id == id); if (!a) return; const c = get('chars', a.char), hit = a.what.startsWith('attack:'), vs = foeOf(a), n = got[id]?.total, s = get('sessions', PL().sid), end = hit ? ok ? 'It hits.' : 'It misses.' : ok ? 'It works.' : 'It doesn’t work.';
    const line = `${c.name}: ${deed(a)}${a.text ? `, ${a.text}` : ''}`; change({say: {id: newId(), text: end, by: '', sprite: '', about: line, score: n == null ? '' : vs?.what ? `${a.what} ${n} against ${vs.what} ${vs.total}` : `${said(c, a.what)} ${n}`, ...(hit && ok ? {hit: a.char, with: a.what, crit: got[id]?.nat == 20, target: vs?.token || '', targetName: vs?.who || ''} : {})}, acts: without(id)}, s ? [{col: 'sessions', id: s.id, doc: {...s, summary: [s.summary, `${line}. ${end}`].filter(Boolean).join('\n')}}] : []); render();
  }
  const walked = () => { try { return localStorage.getItem('walked'); } catch { return 1; } };
  const stepped = lmap.on.stepped; lmap.on.stepped = function () { if (isPlayer() && !walked()) { try { localStorage.setItem('walked', 1); } catch { } render(); } return stepped?.apply(this, arguments); };
  // a player who is hurt can spend Hit Dice while the group rests
  const restView = () => { const c = isPlayer() && PL()?.on && PL().rest && !fighting() && S.me.chars.map(i => get('chars', i)).find(c => c && !c.card); if (!c) return ''; const k = calcPC(c), hp = curHp(c, k.hp); return html`<div class="parch"><small>The group is resting</small><h3>${hp} of ${k.hp} Hit Points</h3>${hp < k.hp ? html`<p class="prose">Spend Hit Dice to heal.</p>${hitDice(c, k)}` : html`<p class="prose">You’re in full health.</p>`}</div>`; };
  function askView() {
    const p = PL(), a = p?.on && p.ask, rest = restView(); if (!a) return rest || actsView();
    if (isPlayer()) return html`${rest}${a.chars.filter(c => isMine(c) && get('chars', c) && !did(a, c)).map(id => { const c = get('chars', id), b = bonus(c, a.what); return html`<div class="parch"><small>The master asks ${c.name || 'you'} for a roll</small>${a.about ? html`<p class="quote">${a.about}</p>` : ''}${a.why ? html`<p class="prose">${a.why}</p>` : ''}${btn('askRoll', id, `Roll ${a.label}`, 'main big')}<small>${b ? `A d20 ${b < 0 ? 'minus' : 'plus'} ${Math.abs(b)}` : 'A d20'}${a.adv > 0 ? ', rolled twice, keeping the higher' : a.adv < 0 ? ', rolled twice, keeping the lower' : ''}. High is good.</small></div>`; })}`;
    const left = a.chars.some(c => !gotNow(a)[c] && get('chars', c));
    return html`${actsView()}<div class="parch">${a.about ? html`<p class="quote">${a.about}</p>` : ''}<small>${ui.safe ? '' : a.dc ? `They need ${a.dc} or more` : 'You decide what is enough'}</small><h3>${a.label}</h3><ul>${a.chars.map(id => { const c = get('chars', id), r = gotNow(a)[id]; return c ? html`<li>${spr(c.sprite)}<b>${c.name || 'Unnamed'}</b>${r ? html`<strong>${r.total}</strong>${a.dc ? html`<em class="${r.total >= a.dc ? 'yes' : 'no'}">${r.total >= a.dc ? 'Enough' : 'Not enough'}</em>` : ''}` : html`<span>Waiting</span>${btn('askRoll', id, 'Roll for them', 'quiet')}`}</li>` : ''; })}</ul>${Object.keys(gotNow(a)).length ? html`<small>Now tell them what happens.</small><div class="row">${[['yes', 'It works'], ['but', 'It works, but…'], ['no', 'It doesn’t, and…']].map(([k, l]) => btn('askTell', l, l, 'main'))}</div>` : ''}${btn('askEnd', '', left ? 'Never mind' : 'Done', 'quiet')}</div>`;
  }
  const gotNow = a => Object.fromEntries(a.chars.filter(c => got[a.id + c]).map(c => [c, got[a.id + c]]));
  // the part of the map under the bars at the bottom counts as covered, so a character is never kept behind them
  let side = 0, bars = 0; Object.defineProperty(lmap, 'padB', {get: () => Math.max(side, bars), set(v) { side = v || 0; }});
  const watched = new Set(), sizes = new ResizeObserver(() => clearBars()); // a card can open without the page being drawn again
  function clearBars() {
    const at = main.getBoundingClientRect(), low = [$('#act'), $('#party'), innerWidth < 800 && $('#myturn')].filter(Boolean); for (const e of low) if (!watched.has(e)) { watched.add(e); sizes.observe(e); }
    document.documentElement.style.setProperty('--act', doing.offsetHeight + 'px'); const lb = $('#lbar'); if (lb.offsetHeight) document.documentElement.style.setProperty('--bar', lb.offsetTop + lb.offsetHeight + 10 + 'px');
    const top = low.filter(e => !e.hidden && e.offsetHeight).map(e => e.getBoundingClientRect().top - at.top), now = top.length ? Math.round(Math.max(0, Math.min(at.height * .65, at.height - Math.min(...top)))) : 0; if (Math.abs(now - bars) < 4) return; const grew = now > bars; bars = now; lmap.clamp();
    const r = lmap.rt.get(lmap.pickId); if (grew && r && ui.route.v == 'm' && !lmap.build && ((r.y + 1 - lmap.cy / LT) * LT * lmap.z + lmap.vh / 2) > lmap.vh - now) lmap.centre(lmap.pickId);
  }
  let lastTurn = '';
  function cards() {
    // when the turn moves on, how the last action ended is put away, and so is an action that was never rolled
    const k = turnKey(); if (k != lastTurn) { const T = PL()?.turns || W().turns, who = T && !T.wait && T.list?.[T.at]?.id; if (who && isPlayer() && ui.route.v == 'm' && !document.body.classList.contains('closeup') && lmap.rt.get(who)) lmap.centre(who); if (lastTurn && k && !isPlayer()) setTimeout(() => { if (!playing()) return; const left = acts().filter(a => !a.what || a.done || got[a.id]), shut = !!PL().say?.score; if (shut || left.length < acts().length) change({acts: left, ...(shut ? {say: null} : {})}); }); lastTurn = k; }
    const v = ui.route.v; document.body.classList.toggle('open', !!PL()); document.body.classList.toggle('athome', v == 'home'); document.body.classList.toggle('nodice', !['m', 'c'].includes(v) && !ui.tray);
    const t = tellView(), a = String(askView() || ''), id = t && (PL().say?.id || opening); mount(told, t, !!t); mount(asked, a ? new Safe(a) : null, !!a.trim());
    const d = doView(); mount(doing, d, !!d); clearBars(); if (t && id != shown && isPlayer()) Game.play('page'); shown = t ? id : '';
  }
  const drew = draw; draw = function () { aimed(); drew(); cards(); const v = menuView(); mount(menu, v, !!v); place(); if (aims().length) mark2(); };

  /* ----- the two bars during a session ----- */
  playBar = m => {
    const more = ui.barMore, boss = !isPlayer(), small = innerWidth < 800; // a phone keeps only what is used all the time
    const turnsBtn = A.turns && (!PL().turns || PL().turns.calm) ? btn('turns', '', 'One at a time', '', new Safe(`aria-pressed="${!!PL().turns}"`)) : '';
    const fight = html`${A.fight && !PL().turns ? btn('fight', '', 'Start a fight') : ''}`, rest = html`${S.me ? html`<button type="button" data-act="mStill" aria-pressed="${!W().still}">Walking: ${W().still ? 'off' : 'on'}</button>` : ''}${small || PL().turns ? turnsBtn : ''}`;
    const moreBtn = html`<button type="button" data-act="barMore" aria-expanded="${!!more}">${more ? 'Less' : 'More'}</button>`;
    return html`<b>${m.name || 'Unnamed map'}</b>${boss ? html`${btn('tell', '', 'Tell the scene', 'main')}${btn('ask', '', 'Ask for a roll')}${small ? '' : fight}${PL().rest ? btn('restEnd', '', 'End the rest', 'main') : ''}${guideBtn('master', 'Help')}${small ? '' : rest}` : ''}${moreBtn}
    ${more ? html`<div class="morebox">${boss ? html`<h3>This session</h3><div>${small ? html`${fight}${rest}` : turnsBtn}${btn('restAsk', '', 'Rest')}${btn('cutPick', '', 'Play cutscene')}<button type="button" data-act="mFollow" aria-pressed="${U().follow}">Walk together</button>${btn('playEnd', '', 'End session')}</div>` : ''}<h3>This map</h3><div>${boss && !ui.safe ? btn('mBuild', '', 'Build') : ''}<button type="button" data-act="mGrid" aria-pressed="${U().grid}">Grid</button>${btn('mInfo', '', 'About this map')}</div><h3>Sound and picture</h3><div>${Game.settings()}</div></div>` : ''}`;
  };
  partyBar = (was => () => { const h = was(); if (!isPlayer() || !h) return h; const me = S.me.chars.find(c => get('chars', c)), s = PL().say; return html`${me ? html`<div class="can"><a class="btnlike" href="#c-${me}">My sheet</a>${guideBtn('player', innerWidth < 800 ? 'Help' : 'What can I do?')}${A.closeup ? btn('closeup', '', document.body.classList.contains('closeup') ? 'From above' : 'Close-up') : ''}${s && mind('heard') == s.id ? btn('tellAgain', '', 'Read again') : ''}</div>` : ''}${h}`; })(partyBar);

  /* ----- players see their own people first ----- */
  peopleView = (was => () => {
    if (!isPlayer() || ui.q || ui.kind != 'all') return was(); const mine = S.me.chars.map(i => get('chars', i)).filter(Boolean), rest = all('chars').filter(c => !isMine(c.id) && !c.unknown).sort(byName), list = (t, l, none = '') => l.length ? html`<h2>${t}</h2><ul class="cards">${l.map(c => html`<li><a href="#c-${c.id}">${spr(c.sprite, 'lg')}<b>${c.name || 'Unnamed'}</b><small>${c.kind == 'pc' ? line(c) : c.role || ''}</small></a></li>`)}</ul>` : none;
    return html`<h1>Characters</h1>${list('Mine', mine, html`<p>${btn('newPC', '', 'Make my character', 'main big')}</p>`)}${list('My companions', rest.filter(c => c.kind == 'pc'))}${list('People of this world', rest.filter(c => c.kind != 'pc'))}`;
  })(peopleView);

  document.addEventListener('submit', e => { if (e.target.id == 'fwish') $('#wish').value.trim() ? A.actQuick('') : $('#wish').focus(); if (e.target.id == 'ftell') say(); if (e.target.id == 'fask') send(e.target); if (e.target.id == 'fvs') versus(e.target); });
  const forAct = id => { const a = acts().find(a => a.id == id); return a && {act: a.id, char: a.char, text: quote(a)}; };
  Object.assign(A, {
    actYes(id) { const a = forAct(id); if (a) tell('It works', a); }, actRoll(id) { const a = forAct(id); if (a) ask(a.char, '', a); }, actNo(id) { change({acts: without(id)}); render(); }, doing() { const t = $('#wish')?.value || ''; shut(); render(); choose(); if (t && $('#do-text')) $('#do-text').value = t; }, actKeep() { over = ''; render(); }, actPick: pick, actGo, actRollFor: actGo, actDc(a) { const [id, n] = a.split('|'); setFoe(id, {name: 'Difficulty', total: +n, dc: 1}); }, actEnd(a) { const [id, ok] = a.split('|'); finish(id, +ok); },
    actVs: counter, actVsPick: against, actSay(id) { const a = forAct(id), t = get('tokens', acts().find(a => a.id == id)?.target); if (a && t) tell(`Answer as ${masterName(t)}`, a, t.char); },
    async actAim(w) { const id = aim, t = get('tokens', id), o = thing(), c = hero(), me = c && tokenOf(c.id), arm = t && w.startsWith('attack:') && weapon(c, w), h = arm && howTo(c, arm, me, apart(t, me)); if (h == 'far') return; if (h == 'walk') { shut(); render(); if (!await walkUp(c, me, t, arm)) return render(); } if (await act(o ? w ? thingName(o) : `I use this: ${thingName(o)}` : '', w, t && !isMine(t.char) ? id : '')) shut(); render(); }, aimGo() { const o = thing() || get('tokens', aim), c = hero(), me = c && tokenOf(c.id); shut(); if (o && me) { lmap.pickId = me.id; lead(me.id, Math.floor(o.x), Math.floor(o.y)); } render(); }, async actQuick(w) { const t = $('#wish')?.value.trim() || ''; $('#wish')?.blur(); if (await act(t, w)) over = ''; render(); }, again() { over = acts().find(a => a.char == hero()?.id)?.id || ''; render(); }, async aimTalk() { const t = get('tokens', aim); if (t && await act(`I talk to ${seenName(t) || 'them'}.`, '', aim)) shut(); render(); },
    aimMore() { const id = aim, t = get('tokens', id), o = thing(); shut(); render(); choose(t && !isMine(t.char) ? id : ''); if (o) $('#do-text').value = `${thingName(o)}: `; }, aimAt(id) { spot = null; aim = id; render(); }, aimShut() { shut(); render(); }, aimSelf() { const id = aim; shut(); whole = true; U().sel = 'tokens/' + id; render(); },
    // walking on or off counts at once, not when typing settles
    mStill() { settle([{col: 'world', id: 'main', doc: {...W(), still: !W().still}}]); render(); },
    actHurt() { const s = PL()?.say, c = s && get('chars', s.hit), w = c && !c.card && weapon(c, s.with); if (!w || busy) return; mind('hurt', s.id); const d = calcAttack(c, calcPC(c), w).dmg; roll(`${w.name} damage`, s.crit ? d.replace(/(\d+)d(\d+)/g, (_, n, k) => n * 2 + 'd' + k) : d); render(); },
    hurtFall() { const h = PL()?.hurt; if (get('tokens', h?.token)) settle([{col: 'tokens', id: h.token, doc: {...get('tokens', h.token), down: true, walk: false}}]); change({hurt: null}); render(); },
    hurtTake() { const h = PL()?.hurt; if (h && get('tokens', h.token)) { thurt(h.token, -h.total); toast(`${h.name} loses ${h.total} Hit Points.`, 1); } change({hurt: null}); render(); }, hurtNo() { change({hurt: null}); render(); },
    actMore(id) { const a = forAct(id); if (!a) return; change({say: {id: newId(), text: 'How exactly do you do that?', by: '', sprite: '', about: a.text}, acts: without(id)}); render(); },
    askTell(l) { const a = PL()?.ask; if (a) tell(l, {ask: a.id, text: a.about}); },
    tell() { tell(); }, ask(a) { ask(...String(a || '').split('|')); }, askRoll: answer, askEnd() { change({ask: null}); render(); }, tellEnd() { change({say: null}); render(); }, tellAgain() { mind('heard', '-'); render(); },
    tellShut(id) { id == 'open' ? mind('opened', opening) : mind('heard', id); render(); }});
  return {homeView, sessionView, tell, ask, acted};
})();

// The opening page, place names, quiet notices when a sheet changes, and sound.
// All of it is worked out on this screen from what the site already shows; nothing extra is saved or sent.
const Game = (() => {
  const main = document.querySelector('main'), add = (tag, id, o = {}) => { const e = Object.assign(document.createElement(tag), {id, ...o}); main.append(e); return e; };
  const ban = add('div', 'banner', {hidden: true}), finds = add('div', 'finds'), fade = add('div', 'fade'); ban.setAttribute('role', 'status'); finds.setAttribute('role', 'status');
  /* ----- sound, made on the spot, so there are no files to load ----- */
  const quiet = () => { try { return localStorage.getItem('sound') == 'off'; } catch { return false; } }; let ac, out, air, airKind;
  const wake = () => { if (quiet()) return null; if (!ac) try { ac = new AudioContext(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); } catch { return null; } if (ac.state == 'suspended') ac.resume(); return ac; };
  let hiss; const noise = () => { if (hiss) return hiss; hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return hiss; };
  const puff = (at, len, freq, q, vol, type = 'bandpass') => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0004, at + len); s.connect(f).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + len); };
  const tone = (at, len, a, b, vol, type = 'sine') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(a, at); o.frequency.exponentialRampToValueAtTime(b, at + len); g.gain.setValueAtTime(0.0004, at); g.gain.exponentialRampToValueAtTime(vol, at + Math.min(.03, len / 4)); g.gain.exponentialRampToValueAtTime(.0004, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len + .02); };
  const SOUND = {
    page: t => { puff(t, .28, 2400, .5, .16); puff(t + .12, .3, 1500, .6, .12); }, step: t => puff(t, .07, 260 + Math.random() * 160, 1.2, .13), 
    door: t => { tone(t, .34, 130, 85, .09, 'sawtooth'); puff(t + .26, .18, 180, 1, .5); }, place: t => { [98, 147, 196].forEach((f, i) => tone(t + i * .05, 2.6, f, f, .13)); [392, 587].forEach((f, i) => tone(t + .35 + i * .22, 1.8, f, f, .05)); puff(t, 1.6, 300, .6, .06); }
  };
  const play = n => { if (document.hidden || !wake()) return; SOUND[n](ac.currentTime + .005); };
  // wind, rain or a crackling fire under everything, very quiet
  function mood(kind) { if (kind == airKind) return; airKind = kind; if (air) { const a = air; air = null; a.g.gain.linearRampToValueAtTime(0, ac.currentTime + 1); setTimeout(() => a.s.stop(), 1200); } if (!kind || quiet() || !ac) { if (kind && !ac) airKind = null; return; } const [f, q, v] = {wind: [380, .9, .07], rain: [2600, .3, .05], indoors: [150, .7, .06], water: [620, .5, .035]}[kind]; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); s.buffer = noise(); s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; g.gain.linearRampToValueAtTime(v, ac.currentTime + 2); l.frequency.value = .13; lg.gain.value = f * .45; l.connect(lg).connect(b.frequency); l.start(); s.connect(b).connect(g).connect(out); s.start(); air = {s, g}; }
  setInterval(() => { if (!ac || quiet() || document.hidden || lmap.cv.hidden) return; if ((lmap.lampsNow || []).some(l => l.spark && !l.cold && Math.hypot(l.x - lmap.cx / LT, l.y - lmap.cy / LT) < 7)) for (let i = Math.random() * 4 | 0; i--;) puff(ac.currentTime + Math.random() * .4, .02 + Math.random() * .03, 1800 + Math.random() * 2600, 2, .05); }, 420);
  document.addEventListener('pointerdown', wake, true);

  /* ----- banners and finds ----- */
  let bt; const banner = (big, small = '', cls = '', snd = 'place') => { ban.hidden = true; void ban.offsetWidth; ban.className = cls; ban.innerHTML = html`${small ? html`<small>${small}</small>` : ''}<i></i><b>${big}</b><i></i>`; ban.hidden = false; play(snd); clearTimeout(bt); bt = setTimeout(() => ban.hidden = true, 3400); };
  const found = (small, big) => { const d = document.createElement('div'); d.innerHTML = html`<small>${small}</small><b>${big}</b>`; finds.append(d); while (finds.children.length > 4) finds.firstChild.remove(); setTimeout(() => d.remove(), 6000); };

  /* ----- what changed since the last time we looked ----- */
  const sheets = new Map(), doors = new Map(); let place = null, warm = false;
  const level = c => (c.classes || []).reduce((a, x) => a + num(x.lv), 0), mineToSee = c => !isPlayer() ? c.kind == 'pc' : isMine(c.id), bag = c => new Map((c.items || []).filter(i => i.name).map(i => [i.name, num(i.qty, 1)]));
  function look() {
    if (!all('world').length) return; const m = seeMap(lm()) ? lm() : null;
    for (const c of all('chars')) { if (c.card || c.kind != 'pc' || !mineToSee(c)) continue; const now = {lv: level(c), bag: bag(c)}, was = sheets.get(c.id); if (ui.edit.has('chars/' + c.id)) { if (!was) sheets.set(c.id, now); continue; } sheets.set(c.id, now); if (!was || !warm) continue; if (now.lv > was.lv && was.lv) found(c.name || 'A hero', `Now level ${now.lv}`); for (const [k, n] of now.bag) if (n > (was.bag.get(k) || 0)) found(isPlayer() ? 'You now carry' : `${c.name || 'A hero'} now carries`, k + (n - (was.bag.get(k) || 0) > 1 ? ' × ' + (n - (was.bag.get(k) || 0)) : '')); }
    if (m) { const d = JSON.stringify((m.on || []).map(o => !!o.open)), w = doors.get(m.id); doors.set(m.id, d); if (w && w != d && !U().build && warm) play('door'); }
    const mine = isPlayer() && all('tokens').filter(t => isMine(t.char)).map(tokenInfo); if (Look.on) Look.hurt = mine?.length && m && mine.every(o => o.max && o.hp / o.max <= .25) ? .85 : 0;
    if (!m && ui.route.v != 'map') ban.hidden = true; const k = m ? m.id : ui.route.v == 'map' ? 'world' : null; if (k && k != place) { const from = place; place = k; if (m) { fade.classList.remove('on'); void fade.offsetWidth; fade.classList.add('on'); const p = get('places', m.place); if (!U().build) banner(m.name || 'Unknown place', playing() ? `Session ${PL().n}` : p && visible(p) ? p.name : ''); if (Look.on && !Look.still.matches) push(); } else if (from) mood('wind'); }
    if (m) mood(m.weather && /rain|storm/.test(m.weather) ? 'rain' : ['fx-snow', 'fx-blizzard', 'fx-ash'].includes(m.weather) ? 'wind' : m.light == 'dark' ? 'indoors' : (m.fp || []).some(f => WET.has(f) && f != 'void') ? 'water' : 'wind');
    warm ||= S.state == 'ready';
  }
  // the camera settles onto the group when a map opens
  function push() { const pc = tokensOn(place).filter(t => tokenInfo(t).pc), mine = pc.filter(t => isMine(t.char)), l = mine.length ? mine : pc; const m = lm(), at = l.length ? l : [m.start ? {x: m.start[0], y: m.start[1]} : {x: m.w / 2, y: m.h / 2}], x = at.reduce((a, t) => a + t.x, 0) / at.length + .5, y = at.reduce((a, t) => a + t.y, 0) / at.length + .5; setTimeout(() => { if (lmap.doc?.id != place || lmap.ptr.size || lmap.build) return; const z = innerWidth < 800 ? 1.1 : 1.45; lmap.cx = x * LT; lmap.cy = y * LT; lmap.z = z * .72; lmap.clamp(); lmap.goTo(x, y, z); if (lmap.goal) lmap.goal.t0 = 0; }, 30); }
  let q; const soon = () => { clearTimeout(q); q = setTimeout(look, 40); }; S.listeners.push(soon);
  const drew = draw; draw = function () { drew(); document.body.classList.toggle('paged', !$('#page').hidden && $('#start') == null); for (const b of $$('#party button')) { const c = get('chars', b.dataset.arg), max = c && (c.card ? c.max : calcPC(c).hp); b.classList.toggle('low', !!max && curHp(c, max) / max <= .25); } soon(); };
  const stepped = lmap.on.stepped; lmap.on.stepped = function (id, a, b, r) { if (id == lmap.pickId || (r.lead && Math.random() < .4)) play('step'); return stepped?.apply(this, arguments); };

  /* ----- fewer buttons on screen ----- */
  const sound = () => html`<button type="button" data-act="sound" aria-pressed="${!quiet()}">Sound</button><button type="button" data-act="effects" aria-pressed="${!!Look.on}">Effects</button>`;
  mapBar = (was => m => {
    if (playing() && !U().build) return was(m); if (U().build) return was(m);
    const away = all('groups').filter(g => (g.members || []).length), more = ui.barMore;
    return html`<b>${m.name || 'Unnamed map'}</b>${ui.safe ? '' : html`${btn('mBuild', '', 'Build')}${away.length ? html`<select data-pick="bring" data-arg="${m.id}" aria-label="Bring a group in"><option value="">Bring a group in…</option>${away.map(g => html`<option value="${g.id}">${g.name}</option>`)}</select>` : ''}`}<button type="button" data-act="barMore" aria-expanded="${!!more}">${more ? 'Less' : 'More'}</button>
    ${more ? html`<button type="button" data-act="mFollow" aria-pressed="${U().follow}">Walk together</button><button type="button" data-act="mGrid" aria-pressed="${U().grid}">Grid</button>${btn('mInfo', '', 'About this map')}${S.me && !ui.safe ? html`<button type="button" data-act="mStill" aria-pressed="${!!W().still}">${W().still ? 'Players are paused' : 'Pause players'}</button>` : ''}${sound()}` : ''}`;
  })(mapBar);
  Object.assign(A, {effects() { try { localStorage.setItem('effects', Look.on ? 'off' : 'on'); } catch { } S.flushAll(); setTimeout(() => location.reload(), 900); }, barMore() { ui.barMore = !ui.barMore; render(); }, sound() { try { localStorage.setItem('sound', quiet() ? 'on' : 'off'); } catch { } if (quiet()) { mood(null); } else { wake(); place = null; soon(); } render(); }});

  /* ----- opening page: only when the site is opened at its front door ----- */
  const bare = !location.hash || location.hash == '#', first = () => { try { return !sessionStorage.getItem('in'); } catch { return true; } };
  function title() {
    const s = document.createElement('div'); s.id = 'start'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-label', 'Opening page'); document.body.append(s); let t0 = 0, open = true;
    const fill = () => { if (!open) return; const on = playing(), me = isPlayer(), l = !all('world').length ? [] : [on && sessionMap() ? ['#m-' + sessionMap().id, 'Return to the table'] : ['#home', 'Take your seat']];
      const h = String(html`<h1>${W().name || 'Velha Era'}</h1><p>${me ? `Welcome, ${S.me.name}` : l.length ? 'The table is set' : 'Opening the world'}</p><ul>${l.map(([a, b]) => html`<li><a href="${a}">${b}</a></li>`)}</ul>`); if (s._h == h) return; const had = s.querySelector('li'), f = s.contains(document.activeElement); s._h = h; s.innerHTML = h; if (l.length && (!had || f)) s.querySelector('a').focus({preventScroll: true}); };
    const shut = () => { if (!open) return; open = false; try { sessionStorage.setItem('in', 1); } catch { } s.classList.add('gone'); setTimeout(() => { s.remove(); render(); }, 700); };
    s.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); wake(); play('place'); shut(); go(a.getAttribute('href').slice(1)); });
    s.addEventListener('keydown', e => { const l = [...s.querySelectorAll('a')], i = l.indexOf(document.activeElement); if (e.key == 'ArrowDown' || e.key == 'ArrowUp') { e.preventDefault(); l[(i + (e.key == 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); } else if (e.key == 'Escape') { shut(); go('home'); } else if (e.key == 'Tab') { e.preventDefault(); l[(i + (e.shiftKey ? l.length - 1 : 1)) % l.length]?.focus(); } });
    S.listeners.push(fill); fill(); const cam = t => { if (!open) return; requestAnimationFrame(cam); if (!map.world || document.hidden || !Look.on || Look.still.matches) return; t0 ||= t; const a = (t - t0) / 1000, w = map.world.cv; map.z = Math.max(map.minZ * 1.05, 1.05); map.cx = w.width * (.5 + .26 * Math.sin(a / 31 + 2.6)); map.cy = w.height * (.5 + .2 * Math.cos(a / 23)); map.clamp(); map.dirty = true; }; requestAnimationFrame(cam);
    const end = () => { if (open && location.hash && location.hash != '#home') shut(); }; addEventListener('hashchange', end);
  }
  if (bare && first()) title();
  return {banner, found, play, quiet, settings: sound};
})();

// Connects the app to its own server. It stands in for the saved-data service the app was first written for,
// and adds what only a server can do: people signing in, steps and dice shown live to everyone.
(() => {
  const subs = new Map(), data = Object.fromEntries(COLS.map(c => [c, new Map()])), waiting = new Map(); let ws, n = 0, tries = 0, gone = false, moving = false, hiddenAt = 0;
  const S = Store, snap = (id, d) => ({id, exists: !!d, data: () => d || {}, metadata: {}}), fire = c => subs.get(c)?.({docs: [...data[c]].map(([id, d]) => snap(id, d)), metadata: {fromCache: false}});
  const fail = code => Object.assign(new Error(code), {code}), open = () => ws?.readyState == 1;
  const ask = o => new Promise((ok, no) => { if (!open()) return no(fail('unavailable')); o.n = ++n; waiting.set(o.n, {ok, no}); ws.send(JSON.stringify(o)); }), tell = o => { if (open()) ws.send(JSON.stringify(o)); };
  const own = (k, f) => { const [c, id] = k.split('/'); if (S.me?.role == 'master') { const d = f(data[c].get(id)); d ? data[c].set(id, d) : data[c].delete(id); } };
  const db = {
    collection: c => ({onSnapshot(f) { subs.set(c, f); if (S.me) fire(c); }}),
    doc: k => ({
      async set(d) { await ask({op: 'set', k, d}); own(k, () => ({...d, id: k.split('/')[1]})); },
      async update(d) { await ask({op: 'update', k, d}); own(k, o => ({...o, ...d})); },
      async delete() { await ask({op: 'del', k}); own(k, () => null); }
    }),
    step: (id, x, y, dir) => tell({op: 'step', id, x, y, dir}), point: (map, x, y) => tell({op: 'point', map, x, y}), door: (map, x, y) => ask({op: 'door', map, x, y}), travel: id => ask({op: 'travel', id}), pass: () => ask({op: 'pass'}), roll: r => ask({op: 'roll', ...r}), relink: async password => ask({op: 'relink', ...(password ? {key: await SignIn.key(S.account.user, password)} : {})}).then(async t => { await SignIn.post('join', {token: t}); await mine(); return t; }),
    hd: (id, d) => ask({op: 'hd', id, d}), death: id => ask({op: 'death', id}), act: (text, what, target, char) => ask({op: 'act', text, what, target, char}), person: p => ask({op: 'person', ...p}),
    ready: on => tell({op: 'ready', on}),
    // a player's account, new or with a new first password; and your own
    account: async ({user, password, ...p}) => ask({op: 'account', ...p, user, key: await SignIn.key(user, password)}),
    async password(o) { moving = true; try { const bad = await SignIn.change(o); if (!bad) await mine(); return bad; } finally { moving = false; tries = 0; setTimeout(connect, 50); } },
    async leave() { gone = true; await SignIn.post('leave').catch(() => { }); try { sessionStorage.clear(); localStorage.removeItem('rpg-cam'); } catch { } location.href = '/'; },
    link: id => ask({op: 'link', id}), cut: (id, to) => ask({op: 'cut', id, to}), cutGo: o => tell({op: 'cutGo', ...o}), cutEnd: () => tell({op: 'cutEnd'}), cutAsk: () => tell({op: 'cutAsk'}), unperson: id => ask({op: 'unperson', id})
  };
  const hears = {
    hello(m) { S.me = m.me; S.rolls = m.rolls; for (const c of COLS) data[c] = new Map((m.data[c] || []).map(d => [d.id, d])); S.state = 'ready'; document.body.classList.toggle('player', m.me.role == 'player'); document.body.classList.toggle('online', true); for (const c of COLS) fire(c); S.tell('hello'); S.flushAll(); },
    me(m) { S.me = m.me; S.tell('status'); },
    put(m) { const t = new Set([...Object.keys(m.put), ...Object.keys(m.del)]); for (const c in m.put) for (const d of m.put[c]) data[c].set(d.id, d); for (const c in m.del) for (const id of m.del[c]) data[c].delete(id); for (const c of t) fire(c); },
    ok(m) { waiting.get(m.n)?.ok(m.r); waiting.delete(m.n); }, no(m) { waiting.get(m.n)?.no(fail(m.code)); waiting.delete(m.n); },
    step(m) { S.onStep?.(m); }, point(m) { S.onPoint?.(m); }, roll(m) { S.onRoll?.(m.r); }, cut(m) { S.onCut ? S.onCut(m) : S.cutWait = m; }, cutAt(m) { S.onCut?.(m); }, cutEnd(m) { S.cutWait = null; S.onCut?.(m); }, here(m) { S.here = m.people; S.tell('status'); }, folk(m) { S.folk = m.people; S.tell('status'); }
  };
  function connect() {
    if (open() || ws?.readyState == 0 || gone) return; ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/live');
    ws.onopen = () => { tries = 0; }; ws.onmessage = e => { const m = JSON.parse(e.data); hears[m.t]?.(m); };
    ws.onclose = e => { for (const w of waiting.values()) w.no(fail('unavailable')); waiting.clear(); if (e.code == 4001 && moving) return; if (e.code == 4001) { gone = true; return SignIn.screen('in', {note: 'You were signed out. Sign in again to go on.'}).then(() => location.reload()); } if (e.code == 4002) { gone = true; return SignIn.stop('You opened the world in several other tabs. Close some and reload this page.'); } if (S.me) { S.state = 'lost'; S.tell('status'); } if (!document.hidden || !hiddenAt) setTimeout(connect, Math.min(20000, 800 * 2 ** tries++) + Math.random() * 400); };
  }
  const mine = async () => { const r = await fetch('/api/me'); return S.account = r.ok ? await r.json() : {status: r.status}; };
  // a tab left open in the background lets go of the server and comes back when you look at it
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); setTimeout(() => { if (document.hidden && hiddenAt && Date.now() - hiddenAt > 590000) ws?.close(); }, 600000); } else { hiddenAt = 0; tries = 0; connect(); } });
  addEventListener('online', connect);
  const later = v => { try { if (v) sessionStorage.setItem('later', 1); return sessionStorage.getItem('later'); } catch { } }; // asked once for each open tab
  // the way in: a private link in the address, a device that is already signed in, or the sign-in screen
  const ready = (async () => {
    let note = ''; const t = location.hash.match(/^#join=([a-z0-9]{32})$/)?.[1], wait = 'Too many tries. Wait a minute and reload the page.';
    if (t) { const r = await SignIn.post('join', {token: t}); if (r.status == 429) { gone = true; SignIn.stop(wait); return null; } if (!r.ok) note = 'That link no longer works. Sign in with your username and password.'; history.replaceState(null, '', location.pathname + '#home'); if (document.readyState == 'loading') await new Promise(ok => addEventListener('DOMContentLoaded', ok, {once: true})); dispatchEvent(new Event('hashchange')); }
    for (;;) {
      const me = await mine(); if (me.status == 429) { gone = true; SignIn.stop(wait); return null; } if (me.status && me.status != 401) throw me;
      if (me.status) { await SignIn.screen('in', {note}); note = ''; continue; } if (me.starter) { if (!await SignIn.screen('starter', {name: me.name, user: me.user})) continue; await mine(); }
      if (me.role == 'master' && !me.user && !later()) { if (await SignIn.screen('master')) await mine(); else later(1); } break;
    }
    connect(); return db;
  })().catch(e => { console.warn(e); gone = true; SignIn.stop('The world can’t be reached right now. Check your connection and reload the page.'); return null; });
  const downloads = {async save({filename, data}) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], {type: 'application/json'})); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }};
  window.claude = {use: async name => name == 'db' ? ready : name == 'downloads' ? downloads : null};
})();

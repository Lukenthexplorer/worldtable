// One shared world: a Worker that serves the site, and one Durable Object that keeps the saved data and talks to everyone who has it open.
import {DurableObject} from 'cloudflare:workers';
import {COLS, viewer, cleanSheet, okSprite} from './view.js';
import {rollDice, calcPC} from '../../site/rules.js';
import {cutPack, cutPlan} from '../../site/cutscenes/cut-data.js';
import FILES from './files.json';
import {nextTurn, canAct} from '../../site/guide/turns.js';
import {Books} from './books.js';
import {Accounts, okLogin, okKey} from './accounts.js';
import {free, look, spots, seenBits, packBits, inside, isDoor} from './grid.js';

const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', ...headers}});
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const random = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => (b % 36).toString(36)).join('') + [...crypto.getRandomValues(new Uint8Array(12))].map(b => (b % 36).toString(36)).join('');
const TOKEN = /^[a-z0-9]{32}$/, chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const cookie = r => (r.headers.get('cookie') || '').match(/(?:^|;\s*)seat=([a-z0-9]{32})(?:;|$)/)?.[1];
const seated = (req, t) => ({'set-cookie': `seat=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${t ? 31536000 : 0}${new URL(req.url).protocol == 'https:' ? '; Secure' : ''}`});
const BIG = new Set(['terrain', 'sprites']); // the same for everyone and large, so only sent when they change
const ID = /^[A-Za-z0-9_-]{1,40}$/;

// The site's own files. Unchanged ones are answered from the browser's copy; scripts and pages are always checked for a newer one.
async function file(req, u, env) {
  let p; try { p = decodeURIComponent(u.pathname).slice(1) || 'index.html'; } catch { } const f = Object.hasOwn(FILES.files, p) ? FILES.files[p] : null, headers = {...FILES.headers};
  if (!['GET', 'HEAD'].includes(req.method)) return new Response(null, {status: 405, headers}); if (!f) return new Response('Not found', {status: 404, headers});
  Object.assign(headers, {'content-type': f[1], etag: `"${f[0]}"`, 'cache-control': /^(sprites\/sheets|sprite-maker\/ai|fonts|look\/fonts|books\/pdf)/.test(p) ? 'public, max-age=86400' : 'no-cache'});
  if ((req.headers.get('if-none-match') || '').includes(f[0])) return new Response(null, {status: 304, headers}); if (req.method == 'HEAD') return new Response(null, {headers});
  const body = await env.FILES.get(f[0], {type: 'stream', cacheTtl: 86400}); return body ? new Response(body, {headers}) : new Response('Not ready', {status: 503, headers: FILES.headers});
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.protocol == 'http:' && !['localhost', '127.0.0.1'].includes(u.hostname)) return Response.redirect('https:' + u.href.slice(5), 301);
    if (!u.pathname.startsWith('/api/')) return file(req, u, env);
    const from = req.headers.get('origin'); if (from) { let h = ''; try { h = new URL(from).host; } catch { } if (h != u.host) return json({error: 'origin'}, 403); }
    // strangers are answered here, so they never wake the world itself
    const post = req.method == 'POST', join = post && u.pathname == '/api/join', login = post && u.pathname == '/api/login';
    if (!join && !login && !cookie(req)) return json({error: 'signin'}, 401);
    const gate = /^\/api\/books(\/|$)/.test(u.pathname) ? env.READS : env.LIMIT; if (gate && !(await gate.limit({key: req.headers.get('cf-connecting-ip') || 'local'})).success) return json({error: 'slow'}, 429);
    if (join || login) {
      const len = +(req.headers.get('content-length') || 0); if (!len || len > 200) return json({error: 'wrong'}, 403); const body = await req.text(); let d; try { d = JSON.parse(body); } catch { }
      if (!d || (join ? typeof d.token != 'string' || !TOKEN.test(d.token) : !okLogin(d.user, d.key))) return json({error: 'wrong'}, 403); req = new Request(req.url, {method: 'POST', headers: req.headers, body});
    }
    return env.WORLD.get(env.WORLD.idFromName('main')).fetch(req);
  }
};

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.live = new Set(); this.rolls = []; this.dirty = new Set(); this.budget = new Map();
    this.sql.exec('CREATE TABLE IF NOT EXISTS docs (k TEXT PRIMARY KEY, d TEXT NOT NULL)'); this.sql.exec('CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, hash TEXT UNIQUE, d TEXT NOT NULL)');
    this.accounts = new Accounts(this.sql, hash, random);
    this.D = Object.fromEntries(COLS.map(c => [c, new Map()])); for (const r of this.sql.exec('SELECT k, d FROM docs')) { const [c, id] = r.k.split('/'); this.D[c]?.set(id, JSON.parse(r.d)); }
    this.people = new Map(); for (const r of this.sql.exec('SELECT id, hash, d FROM people')) this.people.set(r.id, {...JSON.parse(r.d), id: r.id, hash: r.hash});
    if (env.FIRST) ctx.blockConcurrencyWhile(() => this.first(env.FIRST));
    const own = this.people.get('master'); this.people.delete('master'); if (own?.base == (env.MASTER_HASH || '')) this.masterHash = own.hash; // a master link made on the site, until the setting itself is changed
  }
  // The accounts a new site starts with, from the setting FIRST: {master: {user, key}, players: [{name, user, key, group}]}. Made with first-accounts.js, which also removes the setting again.
  // An account that is already there is never changed
  async first(text) {
    try {
      const {master, players = []} = JSON.parse(text);
      if (master && okLogin(master.user, master.key) && !this.accounts.of('master') && !this.accounts.taken(master.user)) await this.accounts.save('master', master.user, master.key, false);
      for (const p of players) if (okLogin(p.user, p.key) && !this.accounts.taken(p.user)) { const id = 'u' + random().slice(0, 12); this.savePerson({id, name: String(p.name).slice(0, 60), group: this.D.groups.has(p.group) ? p.group : '', chars: [], hash: null}); await this.accounts.save(id, p.user, p.key, false); }
    } catch (e) { console.error(e); }
  }
  // link: came in with a private link instead of a password
  async who(token) {
    if (!token) return null; const h = await hash(token), boss = {id: 'master', role: 'master', name: 'Master', chars: []}, id = this.accounts.whose(h); if (id) return id == 'master' ? boss : this.people.get(id) || null;
    const master = this.masterHash || this.env.MASTER_HASH; if (master && h == master) return {...boss, link: true}; const p = [...this.people.values()].find(p => p.hash == h); return p ? {...p, link: true} : null;
  }
  async fetch(req) {
    const p = new URL(req.url).pathname, post = req.method == 'POST', ip = req.headers.get('cf-connecting-ip') || 'local';
    if (p == '/api/join' && post) { let t; try { t = (await req.json()).token; } catch { } if (typeof t != 'string' || !TOKEN.test(t) || !(await this.who(t))?.link) return json({error: 'wrong'}, 403); return json({ok: true}, 200, seated(req, t)); }
    if (p == '/api/login' && post) {
      let d; try { d = await req.json(); } catch { } if (!d || !okLogin(d.user, d.key)) return json({error: 'wrong'}, 403); const id = await this.accounts.check(d.user, d.key, ip); if (id == 'wait') return json({error: 'slow'}, 429);
      if (!id || (id != 'master' && !this.people.has(id))) return json({error: 'wrong'}, 403); return json({ok: true}, 200, seated(req, await this.accounts.seat(id)));
    }
    if (p == '/api/leave' && post) { const t = cookie(req); if (t) { const h = await hash(t); this.accounts.leave(h); for (const s of [...this.live]) if (s.seat == h) { this.live.delete(s); try { s.ws.close(4001, 'left'); } catch { } } this.folk(); } return json({ok: true}, 200, seated(req, '')); }
    const me = await this.who(cookie(req)); if (!me) return json({error: 'signin'}, 401); const login = this.accounts.of(me.id), starter = !!login?.starter && !me.link;
    if (p == '/api/me') return json({id: me.id, name: me.name, role: me.role || 'player', user: login?.user || '', starter, link: !!me.link});
    // your own password. The old one is needed, except the first time and after coming in with the master's private link, which is the way back in
    if (p == '/api/password' && post) {
      const len = +(req.headers.get('content-length') || 0); if (!len || len > 400) return json({error: 'invalid'}, 400); let d; try { d = JSON.parse(await req.text()); } catch { } const user = me.id == 'master' ? d?.user : login?.user; if (!d || !okLogin(user, d.key)) return json({error: 'invalid'}, 400);
      if (login && !starter && !(me.link && me.id == 'master')) { const ok = okKey(d.old) ? await this.accounts.check(login.user, d.old, ip) : null; if (ok == 'wait') return json({error: 'slow'}, 429); if (ok != me.id) return json({error: 'wrong'}, 403); }
      if (starter && await this.accounts.same(me.id, d.key)) return json({error: 'same'}, 400);
      if (!await this.accounts.save(me.id, user, d.key, false)) return json({error: 'taken'}, 409); this.kick(me.id); this.folk(); return json({ok: true}, 200, seated(req, await this.accounts.seat(me.id)));
    }
    if (starter) return json({error: 'starter'}, 403);
    if (p == '/api/books' || p.startsWith('/api/books/')) return (this.books ||= new Books(this.sql)).answer(req, p.slice(10), me.role == 'master');
    if (p == '/api/live' && req.headers.get('upgrade') == 'websocket') {
      const seat = await hash(cookie(req)); if (!await this.who(cookie(req))) return json({error: 'signin'}, 401); const [a, b] = Object.values(new WebSocketPair()); b.accept(); const open = [...this.live].filter(s => s.id == me.id); if (open.length > 2) { this.live.delete(open[0]); try { open[0].ws.close(4002, 'elsewhere'); } catch { } }
      const s = {ws: b, id: me.id, master: me.role == 'master', seat, link: !!me.link, ip, sent: new Map()}; this.live.add(s);
      b.addEventListener('message', e => { try { this.hear(s, e.data); } catch (x) { console.error(x); this.say(s, {t: 'no', code: 'internal'}); } });
      for (const k of ['close', 'error']) b.addEventListener(k, () => { this.live.delete(s); this.folk(); });
      this.hello(s); this.folk(); return new Response(null, {status: 101, webSocket: a});
    }
    return json({error: 'missing'}, 404);
  }
  say(s, o) { try { s.ws.send(JSON.stringify(o)); } catch { this.live.delete(s); } }
  person(s) { return s.master ? {id: 'master', role: 'master', chars: []} : this.people.get(s.id); }
  me(s) { const p = this.person(s); return {id: s.id, role: s.master ? 'master' : 'player', name: s.master ? 'Master' : p.name, chars: p.chars || [], group: p.group || ''}; }
  hello(s) { const data = {}, v = s.master ? null : viewer(this.D, this.person(s)); s.sent.clear(); for (const c of COLS) { data[c] = []; for (const [id, o] of this.D[c]) { const d = v ? v.see(c, id) : o; if (!d) continue; data[c].push({...d, id}); if (v) s.sent.set(c + '/' + id, BIG.has(c) ? 1 : JSON.stringify(d)); } } this.say(s, {t: 'hello', me: this.me(s), data, rolls: this.rolls.filter(r => this.hears(s, r)).map(({g, ...r}) => r)}); this.say(s, this.cutFor(s) || {t: 'cutEnd'}); }
  folk() { const on = new Set([...this.live].map(s => s.id)), set = new Set([...this.live].filter(s => s.ready).map(s => s.id)); for (const s of this.live) if (s.master) this.say(s, {t: 'folk', people: [...this.people.values()].map(({hash, ...p}) => ({...p, linked: !!hash, user: this.accounts.of(p.id)?.user || '', starter: !!this.accounts.of(p.id)?.starter, on: on.has(p.id), ready: set.has(p.id)}))}); else { const mine = this.teams(this.person(s)); this.say(s, {t: 'here', people: mine.length ? [...this.people.values()].map(p => ({name: p.name, char: p.chars.find(c => this.D.chars.has(c)) || '', on: on.has(p.id), ready: set.has(p.id), g: this.teams(p).filter(g => mine.includes(g))})).filter(p => p.g.length) : []}); } }
  /* ----- the cutscene that is playing ----- */
  // It is kept here only while it plays. Someone who comes in late or reloads joins at the same moment as the others.
  cutNow() { const c = this.cut; if (!c) return null; c.pos = Math.min(c.stop ?? c.plan.total, c.base + (c.paused ? 0 : Date.now() - c.since)); return c.pos >= c.plan.total ? this.cut = null : c; }
  cutSees(c, s) { return s.master || !c.to || this.teams(this.person(s)).includes(c.to); }
  cutFor(s) { const c = this.cutNow(); return c && this.cutSees(c, s) ? {t: 'cut', id: c.id, show: c.show, now: c.pos, stop: c.stop, paused: c.paused, ...(s.master ? {scene: c.scene, to: c.to} : {})} : null; }
  cutTell(f) { const c = this.cut; for (const s of [...this.live]) if (c && this.cutSees(c, s)) this.say(s, f(s)); }
  // the table a roll is heard at: the master, whoever rolled it, and the players who share a group with them
  hears(s, r) { return s.master || (!r.quiet && (r.who == s.id || !r.g || this.teams(this.person(s)).some(g => r.g.includes(g)))); }
  // the groups someone plays in
  teams(p) { return p ? [...this.D.groups].filter(([id, g]) => id == p.group || (g.members || []).some(c => p.chars.includes(c))).map(([id]) => id) : []; }

  /* ----- saving and telling everyone ----- */
  // tokens and explored squares change with every step, so those are written once things settle
  put(k, doc, later) {
    const [c, id] = k.split('/'); if (doc) this.D[c].set(id, doc); else this.D[c].delete(id);
    if (later) { this.dirty.add(k); this.timer ||= setTimeout(() => this.settle(), 3000); } else { this.dirty.delete(k); this.write(k); }
  }
  write(k) { const [c, id] = k.split('/'), d = this.D[c].get(id); if (d) this.sql.exec('INSERT INTO docs (k, d) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET d = excluded.d', k, JSON.stringify(d)); else this.sql.exec('DELETE FROM docs WHERE k = ?', k); }
  settle() { this.timer = null; for (const k of this.dirty) this.write(k); this.dirty.clear(); }
  savePerson(p) { const {id, hash, ...d} = p; this.people.set(id, p); this.sql.exec('INSERT INTO people (id, hash, d) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET hash = excluded.hash, d = excluded.d', id, hash || null, JSON.stringify(d)); }
  // keys: what changed; each player is sent only the differences in what they are allowed to see
  spread(keys, but, stepOnly) {
    for (const s of this.live) {
      const put = {}, del = {}; let any = false; const out = (c, id, d) => { any = true; d ? (put[c] ||= []).push({...d, id}) : (del[c] ||= []).push(id); };
      if (s.master) { if (s == but) continue; for (const k of keys) { const [c, id] = k.split('/'); out(c, id, this.D[c].get(id)); } }
      else {
        const p = this.person(s); if (!p) { s.ws.close(4001, 'left'); this.live.delete(s); continue; } const v = viewer(this.D, p), ks = stepOnly ? new Set(keys) : new Set([...keys, ...s.sent.keys(), ...COLS.filter(c => c != 'terrain').flatMap(c => [...this.D[c].keys()].map(id => c + '/' + id))]);
        if (stepOnly && keys.some(k => k.startsWith('locals/'))) for (const c of ['tokens', 'sprites']) for (const id of this.D[c].keys()) ks.add(c + '/' + id);
        for (const k of ks) { const [c, id] = k.split('/'); if (c == 'terrain' && !keys.includes(k)) continue; const d = v.see(c, id); if (d && BIG.has(c) && s.sent.has(k) && !keys.includes(k)) continue; const j = d ? BIG.has(c) ? 1 : JSON.stringify(d) : undefined, old = s.sent.get(k); if (j === old && !BIG.has(c)) continue; if (d) s.sent.set(k, j); else { if (old === undefined) continue; s.sent.delete(k); } if (s == but && c == 'tokens' && stepOnly && keys.includes(k)) continue; out(c, id, d); }
      }
      if (any) this.say(s, {t: 'put', put, del});
    }
  }

  /* ----- what people ask for ----- */
  hear(s, raw) {
    if (!this.live.has(s)) return; // signed out, but still holding the line open
    if (typeof raw != 'string' || raw.length > 400000) return; if (!s.master && !this.allow(s.id, 'any')) { if (++this.budget.get(s.id).bad > 300) { this.budget.get(s.id).bad = 0; this.kick(s.id, 4008); } return; }
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m != 'object') return;
    if (!s.master && m.op != 'step' && !this.allow(s.id, 'save')) return this.say(s, {t: 'no', n: m.n, code: 'resource_exhausted'});
    const f = s.master ? this.masterDo[m.op] || this.playerDo[m.op] : this.playerDo[m.op]; const no = code => this.say(s, {t: 'no', n: m.n, code}); if (!f || !Object.hasOwn(s.master && this.masterDo[m.op] ? this.masterDo : this.playerDo, m.op)) return no('permission_denied');
    if (!s.master && !this.person(s)) return s.ws.close(4001, 'left'); f.call(this, s, m, r => m.n && this.say(s, {t: 'ok', n: m.n, r}), no);
  }
  // counted for each person over all their open pages: how fast, and how much in a day
  allow(id, kind) {
    const now = Date.now(), day = Math.floor(now / 864e5), [rate, burst, most] = kind == 'any' ? [40, 160, 60000] : [5, 20, 5000]; let b = this.budget.get(id); if (!b || b.day != day) this.budget.set(id, b = {day, bad: 0});
    const k = b[kind] ||= {left: burst, at: now, used: 0}; k.left = Math.min(burst, k.left + (now - k.at) / 1000 * rate); k.at = now; if (k.left < 1 || k.used >= most) return false; k.left--; k.used++; return true;
  }
  key(k) { const [c, id, x] = String(k).split('/'); return COLS.includes(c) && ID.test(id || '') && x === undefined ? [c, id] : null; }
  masterDo = {
    set(s, m, ok, no) { if (!this.key(m.k) || !m.d || typeof m.d != 'object' || (m.k.startsWith('sprites/') && !okSprite(m.d))) return no('invalid_argument'); this.put(m.k, m.d); ok(); this.spread([m.k], s); this.around(m.k); if (m.k.startsWith('groups/')) this.folk(); },
    update(s, m, ok, no) { const k = this.key(m.k); if (!k || !m.d || typeof m.d != 'object') return no('invalid_argument'); const old = this.D[k[0]].get(k[1]), doc = {...old, ...m.d}; if (k[0] == 'sprites' && !okSprite(doc)) return no('invalid_argument'); this.put(m.k, doc); ok(); this.spread([m.k], s); this.around(m.k); if (k[0] == 'groups') this.folk(); },
    del(s, m, ok, no) { if (!this.key(m.k)) return no('invalid_argument'); this.put(m.k, null); ok(); if (m.k.startsWith('chars/')) for (const p of this.people.values()) if (p.chars.includes(m.k.slice(6))) this.savePerson({...p, chars: p.chars.filter(c => c != m.k.slice(6)), had: m.k.slice(6)}); this.spread([m.k], s); this.folk(); },
    // to: a group, or '' for everyone. Notes, and characters' ids and secrets, are left out by cutPack
    cut(s, m, ok, no) {
      const doc = this.D.scenes.get(String(m.id)), to = m.to ? String(m.to) : ''; if (!doc || (to && !this.D.groups.has(to))) return no('invalid_argument');
      const show = cutPack(doc, (c, id) => this.D[c]?.get(id), to || this.D.world.get('main')?.play?.g), plan = cutPlan(show.shots); if (!show.shots.length) return no('invalid_argument');
      if (this.cutNow()) this.cutTell(() => ({t: 'cutEnd'})); this.cut = {id: random().slice(0, 12), scene: String(m.id), to, show, plan, base: 0, since: Date.now(), paused: false, stop: plan.holds[0] ?? null}; ok(); this.cutTell(x => this.cutFor(x));
    },
    cutGo(s, m) { const c = this.cutNow(); if (!c) return; const at = Number.isFinite(m.at) ? Math.max(0, m.at) : c.pos; if (at >= c.plan.total) return this.masterDo.cutEnd.call(this); Object.assign(c, {base: at, since: Date.now(), paused: !!m.paused, stop: Number.isFinite(m.at) ? c.plan.holds.find(h => h > at) ?? null : c.stop}); this.cutTell(() => ({t: 'cutAt', id: c.id, now: at, stop: c.stop, paused: c.paused})); },
    cutEnd() { this.cutTell(() => ({t: 'cutEnd'})); this.cut = null; },
    person(s, m, ok) { const old = this.people.get(m.id), p = {...old, id: old?.id || 'u' + random().slice(0, 12), name: String(m.name ?? old?.name ?? '').slice(0, 60), group: String(m.group ?? old?.group ?? ''), chars: (m.chars || old?.chars || []).filter(c => typeof c == 'string')}; this.savePerson(p); ok(p.id); this.renew(p.id); this.folk(); },
    // a player's account: a new one, or a new password for one that exists. The old link and every signed-in device stop working
    account(s, m, ok, no) {
      const old = m.id ? this.people.get(m.id) : null; if (!okLogin(m.user, m.key) || (m.id && !old)) return no('invalid_argument'); if (this.accounts.taken(m.user, old?.id)) return no('taken');
      const p = {name: String(m.name ?? '').slice(0, 60), group: String(m.group ?? ''), chars: [], ...old, id: old?.id || 'u' + random().slice(0, 12), hash: null};
      this.accounts.save(p.id, m.user, m.key, true).then(done => { if (!done) return no('taken'); if (old && !this.people.has(p.id)) return this.accounts.gone(p.id); this.savePerson(old ? {...this.people.get(p.id), hash: null} : p); this.kick(p.id); ok(p.id); this.folk(); });
    },
    link(s, m, ok, no) { const p = this.people.get(m.id); if (!p) return no('invalid_argument'); const t = random(); hash(t).then(h => { this.savePerson({...p, hash: h}); this.kick(p.id); ok(t); this.folk(); }); },
    // a new link for the master: every other device that is signed in as the master has to use it.
    // The link can set a new password, so whoever came in with the password has to type it again first
    async relink(s, m, ok, no) {
      const mine = this.accounts.of('master'); if (mine && !s.link) { const who = okKey(m.key) ? await this.accounts.check(mine.user, m.key, s.ip) : null; if (who == 'wait') return no('resource_exhausted'); if (who != 'master') return no('wrong'); }
      const t = random(), base = this.env.MASTER_HASH || ''; hash(t).then(h => { this.sql.exec('INSERT INTO people (id, hash, d) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET hash = excluded.hash, d = excluded.d', 'master', h, JSON.stringify({base})); this.masterHash = h; this.accounts.out('master'); for (const x of [...this.live]) if (x.master && x != s) { this.live.delete(x); try { x.ws.close(4001, 'left'); } catch { } } ok(t); });
    },
    unperson(s, m, ok, no) { if (!this.people.delete(m.id)) return no('invalid_argument'); this.accounts.gone(m.id); this.sql.exec('DELETE FROM people WHERE id = ?', String(m.id)); this.kick(m.id); ok(); this.folk(); }
  };
  kick(id, code = 4001) { for (const s of [...this.live]) if (s.id == id) { this.live.delete(s); try { s.ws.close(code, 'left'); } catch { } } }
  renew(id) { for (const s of this.live) if (s.id == id) this.hello(s); }
  notTurn(char) { const p = this.D.world.get('main')?.play, t = p?.on && p.turns; return !!t && Array.isArray(t.list) && !!t.list.length && (!!t.wait || this.D.tokens.get(t.list[t.at]?.id)?.char != char); }
  own(s, id) { const t = this.D.tokens.get(id); return t && (s.master || this.person(s).chars.includes(t.char)) ? t : null; }
  // an id that a group, a player or a map still points to can't be taken for a new character
  known(id, but) { return [...this.D.groups.values()].some(g => (g.members || []).includes(id) || (g.npcs || []).some(n => n.id == id)) || [...this.people.values()].some(p => p.id != but && (p.chars.includes(id) || p.had == id)) || [...this.D.tokens.values()].some(t => t.char == id); }
  reveal(mapId, spotsSeen) { const m = this.D.locals.get(mapId); if (!m?.fog) return []; const b = seenBits(m); let hit = false; for (const [x, y] of spotsSeen) hit = look(m, b, x, y) || hit; if (!hit) return []; this.put('locals/' + mapId, {...m, seen: packBits(b)}, true); return ['locals/' + mapId]; }
  // characters always see the ground they stand on, also when the master puts them somewhere or turns the fog on
  around(k) { const [c, id] = k.split('/'), map = c == 'locals' ? id : c == 'tokens' ? this.D.tokens.get(id)?.map : null; if (!map) return; const r = this.reveal(map, [...this.D.tokens.values()].filter(t => t.map == map && this.D.chars.get(t.char)?.kind == 'pc').map(t => [t.x, t.y])); if (r.length) this.spread(r); }
  playerDo = {
    // ends the turn in a fight, only for the player whose character it is
    // while the master lets the group rest, a player spends a Hit Die. The die is rolled here, so nobody can choose the number
    hd(s, m, ok, no) {
      const c = this.D.chars.get(m.id), play = this.D.world.get('main')?.play, d = String(m.d ?? ''); if (!c || c.kind != 'pc' || !this.person(s).chars.includes(m.id)) return no('permission_denied');
      const k = calcPC(c), n = Object.hasOwn(k.dice, d) ? k.dice[d] : 0, used = +c.hdUsed?.[d] || 0, hp = c.hpNow == null || c.hpNow === '' ? k.hp : +c.hpNow || 0;
      if (!play?.on || !play.rest || play.turns && !play.turns.calm || !this.D.groups.get(play.g)?.members?.includes(m.id) || used >= n || hp >= k.hp) return no('failed_precondition');
      const b = k.m[2]; this.playerDo.roll.call(this, s, {label: 'Hit Die', expr: `1d${d} ${b < 0 ? '-' : '+'} ${Math.abs(b)}`, skin: m.skin}, r => { this.put('chars/' + m.id, {...c, hdUsed: {...c.hdUsed, [d]: used + 1}, hpNow: Math.min(k.hp, hp + Math.max(1, r.total)), ...(hp <= 0 ? {ds: {ok: 0, no: 0}} : {})}); ok(r); this.spread(['chars/' + m.id]); }, no);
    },
    // at 0 Hit Points: one death save each turn, rolled here
    death(s, m, ok, no) {
      const c = this.D.chars.get(m.id), play = this.D.world.get('main')?.play, t = play?.on && play.turns, at = t ? `${play.n}|${t.round}|${t.at}` : '', ds = {ok: +c?.ds?.ok || 0, no: +c?.ds?.no || 0}; if (!c || c.kind != 'pc' || !this.person(s).chars.includes(m.id)) return no('permission_denied');
      if (!play?.on || c.hpNow == null || c.hpNow === '' || +c.hpNow > 0 || ds.ok >= 3 || ds.no >= 3 || this.notTurn(m.id) || (at && c.ds?.at == at)) return no('failed_precondition');
      this.playerDo.roll.call(this, s, {label: 'Death save', expr: '1d20', skin: m.skin}, r => { const n = r.nat || r.total; n >= 10 ? ds.ok = Math.min(3, ds.ok + 1) : ds.no = Math.min(3, ds.no + (n == 1 ? 2 : 1)); this.put('chars/' + m.id, {...c, ...(n == 20 ? {hpNow: 1, ds: {ok: 0, no: 0}} : {ds: {...ds, at}})}); ok(r); this.spread(['chars/' + m.id]); }, no);
    },
    pass(s, m, ok, no) {
      const w = this.D.world.get('main'), p = w?.play, t = p?.turns, now = p?.on && t && !t.wait && Array.isArray(t.list) && this.D.tokens.get(t.list[t.at]?.id), can = id => { const k = this.D.tokens.get(id); return canAct(k, k && this.D.chars.get(k.char)); };
      if (!now || !this.person(s).chars.includes(now.char)) return no('permission_denied'); this.put('world/main', {...w, play: {...p, turns: nextTurn(t, can)}}); ok(); this.spread(['world/main']);
    },
    // a player who has a character and looks at the waiting room
    ready(s, m) { if (s.master || !!s.ready == (m.on === true)) return; s.ready = m.on === true; this.folk(); },
    cutAsk(s) { const c = this.cutNow(); if (c && this.cutSees(c, s)) this.say(s, {t: 'cutAt', id: c.id, now: c.pos, stop: c.stop, paused: c.paused}); },
    // a player's own sheet, or their first one
    set(s, m, ok, no) { return this.playerDo.update.call(this, s, m, ok, no); },
    update(s, m, ok, no) {
      const k = this.key(m.k), p = this.person(s);
      if (k?.[0] == 'sprites') { const old = this.D.sprites.get(k[1]), d = {...old, ...m.d}; if (old ? old.by != p.id : [...this.D.sprites.values()].filter(x => x.by == p.id).length >= 12) return no('permission_denied'); if (!okSprite(d)) return no('invalid_argument'); this.put(m.k, {name: String(d.name || '').slice(0, 60), png: d.png, by: p.id}); ok(); return this.spread([m.k]); }
      if (!k || k[0] != 'chars' || !m.d || typeof m.d != 'object' || JSON.stringify(m.d).length > 150000) return no('permission_denied'); let old = this.D.chars.get(k[1]); const keys = [m.k];
      if (!old && !p.chars.some(c => this.D.chars.has(c)) && !this.known(k[1], p.id)) { old = {kind: 'pc', name: '', magic: false}; this.savePerson({...p, chars: [k[1]]}); const g = this.D.groups.get(p.group); if (g) { this.put('groups/' + p.group, {...g, members: [...(g.members || []), k[1]]}); keys.push('groups/' + p.group); } this.folk(); this.say(s, {t: 'me', me: this.me(s)}); }
      else if (!old || !p.chars.includes(k[1])) return no('permission_denied');
      const doc = cleanSheet(m.d, old); if (!doc) return no('invalid_argument'); this.put(m.k, doc, true); ok(); this.spread(keys);
    },
    del(s, m, ok, no) { const k = this.key(m.k); if (k?.[0] != 'sprites' || this.D.sprites.get(k[1])?.by != this.person(s).id) return no('permission_denied'); this.put(m.k, null); ok(); this.spread([m.k]); },
    // one step of a walk. Players: next to where they stand, and not through anything
    step(s, m, ok) {
      const t = this.own(s, m.id), map = t && this.D.locals.get(t.map); if (!map) return; const back = () => this.say(s, {t: 'step', id: m.id, x: t.x, y: t.y, dir: t.dir || 0, stop: true});
      if (!inside(map, m.x, m.y) || (!s.master && (this.notTurn(t.char) || this.D.world.get('main')?.still || Math.max(Math.abs(m.x - t.x), Math.abs(m.y - t.y)) > 1 || !free(map, m.x, m.y)))) return back();
      const k = 'tokens/' + m.id; this.put(k, {...t, x: m.x, y: m.y, dir: [0, 1, 2, 3].includes(m.dir) ? m.dir : 0}, true); const pc = this.D.chars.get(t.char)?.kind == 'pc'; this.spread([k, ...(pc ? this.reveal(t.map, [[m.x, m.y]]) : [])], s, true);
    },
    point(s, m) {
      const play = this.D.world.get('main')?.play, map = this.D.locals.get(m.map), on = p => [...this.D.tokens.values()].some(t => t.map == m.map && p.chars.includes(t.char)), p = this.person(s); if (!play?.on || !map || !Number.isFinite(m.x) || !Number.isFinite(m.y) || !inside(map, Math.floor(m.x), Math.floor(m.y)) || !s.master && (!on(p) || !this.teams(p).includes(play.g))) return;
      const who = s.master ? 'Master' : this.D.chars.get(p.chars.find(c => [...this.D.tokens.values()].some(t => t.map == m.map && t.char == c)))?.name || p.name; for (const x of this.live) if (x.master || this.teams(this.person(x)).includes(play.g) && on(this.person(x))) this.say(x, {t: 'point', map: m.map, x: m.x, y: m.y, who});
    },
    door(s, m, ok, no) {
      const map = this.D.locals.get(m.map), i = (map?.on || []).findIndex(o => o.x == m.x && o.y == m.y && isDoor(o.id)), mine = [...this.D.tokens.values()].filter(t => t.map == m.map && this.person(s).chars.includes(t.char)); if (this.D.world.get('main')?.still) return no('failed_precondition');
      const near = mine.filter(t => Math.max(Math.abs(t.x - m.x), Math.abs(t.y - m.y)) <= 2), d = map?.on?.[i]; if (!near.length || !d) return no('far'); if (d.locked && !d.open) return no('locked'); if (d.open && [...this.D.tokens.values()].some(t => t.map == m.map && t.x == m.x && t.y == m.y)) return no('blocked');
      this.put('locals/' + m.map, {...map, on: map.on.map((o, j) => j == i ? {...o, open: !o.open} : o)}); this.reveal(m.map, near.map(t => [t.x, t.y])); ok(); this.spread(['locals/' + m.map]);
    },
    travel(s, m, ok, no) {
      const t = this.own(s, m.id), map = t && this.D.locals.get(t.map), e = (map?.exits || []).find(e => e.x == t.x && e.y == t.y), to = e && this.D.locals.get(e.to); if (!to || this.D.world.get('main')?.still) return no('failed_precondition'); if (to.hidden) return no('shut');
      const chars = this.person(s).chars, go = [...this.D.tokens].filter(([id, x]) => id == m.id || (x.map == t.map && chars.includes(x.char) && Math.hypot(x.x - t.x, x.y - t.y) < 6)), start = e.tx != null ? [e.tx, e.ty] : to.start || [to.w >> 1, to.h >> 1], at = spots(to, ...start, go.length, new Set([...this.D.tokens.values()].filter(x => x.map == e.to).map(x => x.x + ',' + x.y)));
      go.forEach(([id, x], i) => this.put('tokens/' + id, {...x, map: e.to, x: at[i][0], y: at[i][1], dir: 0})); this.reveal(e.to, at); ok(e.to); this.spread([...go.map(([id]) => 'tokens/' + id), 'locals/' + e.to]);
    },
    // Dice are rolled here, so nobody can send a result of their own. The request only says which dice, a label and a colour.
    // dice: [sides, value, dropped, subtracted] for each die. g: the groups that hear it (null: all), never sent on.
    act(s, m, ok, no) {
      const w = this.D.world.get('main'), play = w?.play, text = String(m.text ?? '').trim().slice(0, 400), what = String(m.what ?? '').slice(0, 80), members = this.D.groups.get(play?.g)?.members || [], own = (this.person(s).chars || []).filter(c => members.includes(c) && this.D.chars.has(c)), char = own.includes(m.char) ? m.char : own[0]; if (!play?.on || !(text || what) || !char) return no('invalid_argument');
      if (this.notTurn?.(char)) return no('failed_precondition'); // someone else's turn
      // the one they do it to has to stand on the same map, where players can see them
      const at = [...this.D.tokens.values()].find(t => t.char == char), to = this.D.tokens.get(String(m.target ?? '')), target = to && at && to.map == at.map && viewer(this.D, this.person(s)).see('tokens', m.target) ? {target: m.target} : {};
      const a = {id: random().slice(0, 12), char, text, what, ...target}; this.put('world/main', {...w, play: {...play, acts: [...(play.acts || []).filter(x => x.char != char), a]}}); ok(a.id); this.spread(['world/main']);
    },
    roll(s, m, ok, no) {
      const expr = String(m.expr ?? '').slice(0, 60), one = () => rollDice(expr, chance), p = this.person(s); let a = one(), adv = 0, drop = []; if (!a || a.dice.some(d => d[0] > 1000) || Math.abs(a.mod) > 9999) return no('invalid_argument');
      const d20 = /^\s*1?d20(?!\d)/i.test(expr); let detail = a.parts;
      if (d20 && (m.adv === 1 || m.adv === -1)) { const b = one(), x = a, y = b; adv = m.adv; if ((adv > 0) != (x.total >= y.total)) a = b; drop = [[20, (a == x ? y : x).dice[0][1], 1, 0]]; detail = `${adv > 0 ? 'Advantage' : 'Disadvantage'}: ${x.total} and ${y.total}`; }
      const nat = d20 && [1, 20].includes(a.dice[0][1]) ? a.dice[0][1] : 0; if (nat) detail += ' · natural ' + nat;
      const r = {by: this.me(s).name, who: s.id, char: s.master ? '' : p.chars.find(c => this.D.chars.has(c)) || '', label: String(m.label ?? '').slice(0, 160), expr, total: a.total, detail: detail.slice(0, 700), dice: [...a.dice.map(([n, v, k]) => [n, v, 0, k]), ...drop], mod: a.mod, adv, nat, skin: Number.isInteger(m.skin) && m.skin >= 0 && m.skin < 8 ? m.skin : 0, ...(s.master && m.quiet ? {quiet: true} : {})};
      const play = this.D.world.get('main')?.play; this.rolls.unshift({...r, g: s.master ? play?.g ? [play.g] : null : this.teams(p)}); this.rolls.length = Math.min(40, this.rolls.length); ok(r); for (const x of this.live) if (x != s && this.hears(x, this.rolls[0])) this.say(x, {t: 'roll', r});
    }
  };
}

// Signing in with a username and a password.
// The browser turns the password into a key first (600,000 rounds, see sign-in.js), so the password itself never comes here and
// the heavy work isn't done on the server. Of that key only a salted hash is kept. A device that is signed in holds a random
// ticket in its cookie, and only the ticket's hash is kept as well.
const USER = /^[a-z0-9][a-z0-9._-]{1,23}$/, KEY = /^[0-9a-f]{64}$/, DAY = 864e5, STAY = 90 * DAY, WAIT = 10 * 60e3;
export const okLogin = (user, key) => typeof user == 'string' && USER.test(user) && typeof key == 'string' && KEY.test(key);
export const okKey = key => typeof key == 'string' && KEY.test(key);
// Only this account can be the master, and no player can take its name.
export const MASTER_USER = 'lukenthemaster';
export const okSeat = (id, user) => (id == 'master') == (user == MASTER_USER);

export class Accounts {
  constructor(sql, hash, random) {
    Object.assign(this, {sql, hash, random, misses: new Map()});
    sql.exec('CREATE TABLE IF NOT EXISTS logins (id TEXT PRIMARY KEY, user TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, key TEXT NOT NULL, starter INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS seats (hash TEXT PRIMARY KEY, id TEXT NOT NULL, at INTEGER NOT NULL)');
  }
  row(q, ...a) { return [...this.sql.exec(q, ...a)][0] || null; }
  of(id) { return this.row('SELECT user, starter FROM logins WHERE id = ?', id); }
  taken(user, id) { const r = this.row('SELECT id FROM logins WHERE user = ?', user); return !!r && r.id != id; }

  /* ----- guessing is slowed down: for one name from one place, for one place, and for one name from everywhere ----- */
  keys(user, ip) { const net = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; return [[`${user}|${net}`, 8], [`|${net}`, 40], [`${user}|`, 60]]; }
  blocked(user, ip) { const now = Date.now(); return this.keys(user, ip).some(([k, most]) => { const m = this.misses.get(k); return m && m.until > now && m.n >= most; }); }
  missed(user, ip) {
    const now = Date.now(); if (this.misses.size > 5000) for (const [k, m] of this.misses) if (m.until <= now || this.misses.size > 20000) this.misses.delete(k);
    for (const [k] of this.keys(user, ip)) { const m = this.misses.get(k); if (m && m.until > now) m.n++; else this.misses.set(k, {n: 1, until: now + WAIT}); }
  }

  // who signs in with this, or null. A name that doesn't exist takes the same work and gets the same answer.
  // The try is counted before the work starts, so many at once can't slip past the limit
  async check(user, key, ip) {
    if (this.blocked(user, ip)) return 'wait'; this.missed(user, ip); const r = this.row('SELECT * FROM logins WHERE user = ?', user), h = await this.hash((r?.salt || 'nobody') + key);
    if (!r || h != r.key) return null; for (const [k] of this.keys(user, ip)) { const m = this.misses.get(k); if (k[0] == '|') { if (m) m.n--; } else this.misses.delete(k); } return r.id;
  }
  async same(id, key) { const r = this.row('SELECT salt, key FROM logins WHERE id = ?', id); return !!r && await this.hash(r.salt + key) == r.key; }
  // starter: made by the master, so the player chooses their own before coming in. Every device has to sign in again
  async save(id, user, key, starter) {
    if (!okSeat(id, user)) return false;
    const salt = this.random(), h = await this.hash(salt + key); if (this.taken(user, id)) return false;
    this.sql.exec('INSERT INTO logins (id, user, salt, key, starter) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET user = excluded.user, salt = excluded.salt, key = excluded.key, starter = excluded.starter', id, user, salt, h, starter ? 1 : 0); this.out(id); return true;
  }
  async seat(id) {
    const t = this.random(), h = await this.hash(t), now = Date.now(); this.sql.exec('DELETE FROM seats WHERE at < ?', now - STAY); this.sql.exec('INSERT INTO seats (hash, id, at) VALUES (?, ?, ?)', h, id, now);
    this.sql.exec('DELETE FROM seats WHERE id = ? AND hash NOT IN (SELECT hash FROM seats WHERE id = ? ORDER BY at DESC, rowid DESC LIMIT 12)', id, id); return t;
  }
  whose(h) { const r = this.row('SELECT id, at FROM seats WHERE hash = ?', h), now = Date.now(); if (!r || r.at < now - STAY) return null; if (r.at < now - DAY) this.sql.exec('UPDATE seats SET at = ? WHERE hash = ?', now, h); return r.id; }
  leave(h) { this.sql.exec('DELETE FROM seats WHERE hash = ?', h); }
  out(id) { this.sql.exec('DELETE FROM seats WHERE id = ?', id); }
  gone(id) { this.out(id); this.sql.exec('DELETE FROM logins WHERE id = ?', id); }
}

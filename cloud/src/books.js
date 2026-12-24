// Rulebooks, kept apart from the world so that a whole book is never sent when someone connects.
// The PDF itself never comes here: the master's browser reads it and sends only what it found.
export const KINDS = ['mon', 'spell', 'class', 'species', 'background', 'feat', 'weapon', 'armor', 'magic', 'text'];
const SECRET = new Set(['mon', 'magic']), ALWAYS = new Set(['weapon', 'armor']); // never for players; always for players, because their sheets add up with these
const PART = 1_200_000, BOOK = 12_000_000, ALL = 80_000_000, MOST = 40, ID = /^[a-z0-9]{4,24}$/;
const json = (o, status = 200) => new Response(typeof o == 'string' ? o : JSON.stringify(o), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}});
const text = (v, n) => String(v ?? '').slice(0, n), whole = v => Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0;

export class Books {
  constructor(sql) { this.sql = sql; sql.exec('CREATE TABLE IF NOT EXISTS books (k TEXT PRIMARY KEY, d TEXT NOT NULL)'); }
  all() { return [...this.sql.exec("SELECT k, d FROM books WHERE k LIKE 'meta/%'")].map(r => ({...JSON.parse(r.d), id: r.k.slice(5)})); }
  meta(id) { const r = [...this.sql.exec('SELECT d FROM books WHERE k = ?', 'meta/' + id)][0]; return r ? {...JSON.parse(r.d), id} : null; }
  parts(id, kind) { return [...this.sql.exec('SELECT d FROM books WHERE k >= ? AND k < ? ORDER BY k', `part/${id}/${kind}/`, `part/${id}/${kind}0`)].map(r => r.d); }
  size(like) { return [...this.sql.exec('SELECT coalesce(sum(length(d)), 0) AS n FROM books WHERE k LIKE ?', like)][0].n; }

  // p: the address after /api/books, already known to come from someone who is signed in
  async answer(req, p, master) {
    const [, id, kind, n, x] = p.split('/'), get = req.method == 'GET';
    if (x !== undefined || (id && !ID.test(id)) || (kind !== undefined && !KINDS.includes(kind)) || (n !== undefined && !/^\d{1,2}$/.test(n))) return json({error: 'missing'}, 404);
    if (get && !id) return json({books: this.all().filter(b => master || (b.on && (b.share || b.id == 'builtin' || b.counts?.armor || b.counts?.weapon))).map(b => master ? b : {id: b.id, name: b.share ? b.name : '', on: b.on, share: !!b.share, at: b.at, pages: b.pages, counts: Object.fromEntries(Object.entries(b.counts || {}).filter(([k]) => b.share ? !SECRET.has(k) : ALWAYS.has(k)))})});
    if (get && kind && n === undefined) {
      const b = this.meta(id); if (!b || (!master && (!b.on || SECRET.has(kind) || !(b.share || ALWAYS.has(kind))))) return json({error: 'missing'}, 404);
      const ps = this.parts(id, kind); if (!master && kind == 'text') return json(ps.flatMap(d => JSON.parse(d)).filter(s => !s.gm)); return json('[' + ps.map(d => d.slice(1, -1)).filter(Boolean).join(',') + ']');
    }
    if (get) return json({error: 'missing'}, 404);
    if (!master) return json({error: 'permission_denied'}, 403);
    if (req.method == 'DELETE' && id && !kind) { this.sql.exec('DELETE FROM books WHERE k = ? OR (k >= ? AND k < ?)', 'meta/' + id, `part/${id}/`, `part/${id}0`); return json({ok: true}); }
    if (req.method != 'POST' || !id) return json({error: 'missing'}, 404);
    if (+(req.headers.get('content-length') || 0) > PART * 4) return json({error: 'large'}, 413); const raw = await req.text(); if (raw.length > PART) return json({error: 'large'}, 413); let d; try { d = JSON.parse(raw); } catch { return json({error: 'invalid'}, 400); }
    if (kind) {
      // one piece of a book; ?of=3 also clears pieces left over from a longer version
      if (n === undefined || !Array.isArray(d) || !d.every(o => o && typeof o == 'object' && !Array.isArray(o) && typeof (kind == 'text' ? o.t : o.name) == 'string')) return json({error: 'invalid'}, 400);
      const s = JSON.stringify(d), k = `part/${id}/${kind}/${n.padStart(2, '0')}`; if (new TextEncoder().encode(s).length > 1_900_000 || this.size(`part/${id}/%`) + s.length > BOOK || this.size('part/%') + s.length > ALL) return json({error: 'full'}, 413);
      this.sql.exec('INSERT INTO books (k, d) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET d = excluded.d', k, s);
      const of = +new URL(req.url).searchParams.get('of'); if (Number.isInteger(of) && of > 0 && of < 100) this.sql.exec('DELETE FROM books WHERE k >= ? AND k < ?', `part/${id}/${kind}/${String(of).padStart(2, '0')}`, `part/${id}/${kind}0`); return json({ok: true});
    }
    // the book's own card, sent last, so a half-sent book is never listed
    if (!d || typeof d != 'object' || Array.isArray(d)) return json({error: 'invalid'}, 400); const old = this.meta(id); if (!old && this.all().length >= MOST) return json({error: 'full'}, 413);
    const b = {...old, ...d}, m = {name: text(b.name, 120), pages: whole(b.pages), at: old?.at || Date.now(), on: b.on !== false, share: id != 'builtin' && b.share === true, counts: Object.fromEntries(KINDS.map(k => [k, whole(b.counts?.[k])]).filter(x => x[1])), check: whole(b.check)};
    this.sql.exec('INSERT INTO books (k, d) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET d = excluded.d', 'meta/' + id, JSON.stringify(m));
    for (const { k } of [...this.sql.exec("SELECT k FROM books WHERE k LIKE 'part/%'")]) if (!old && !this.meta(k.split('/')[1])) this.sql.exec('DELETE FROM books WHERE k = ?', k); // pieces of an import that was stopped halfway
    return json({ok: true});
  }
}

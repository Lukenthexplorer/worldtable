// Saved data. Every collection is mirrored in memory, edits show at once and are written a moment later.
const COLS = ['world', 'terrain', 'regions', 'places', 'groups', 'sessions', 'chars', 'events', 'locals', 'tokens', 'sprites', 'scenes'];
const Store = {
  data: Object.fromEntries(COLS.map(c => [c, new Map()])), ready: new Set(), db: null, state: 'loading', undo: [], redo: [], wait: new Map(), busy: new Set(), listeners: [],
  get(col, id) { return this.data[col].get(id); },
  all(col) { return [...this.data[col].values()]; },
  tell(col, ids) { for (const f of this.listeners) f(col, ids); },
  async open() {
    const late = setTimeout(() => { if (this.state == 'loading') { this.state = 'slow'; this.tell('status'); } }, 10000);
    let db = null; try { db = await window.claude?.use?.('db'); } catch { }
    if (!db) { clearTimeout(late); this.state = 'offline'; return this.tell('status'); }
    this.db = db;
    for (const col of COLS) db.collection(col).onSnapshot(snap => {
      const seen = new Set(), changed = [];
      for (const d of snap.docs) { seen.add(d.id); if (this.pending(col, d.id)) continue; const v = {...d.data(), id: d.id}, old = this.data[col].get(d.id); if (JSON.stringify(old) !== JSON.stringify(v)) { this.data[col].set(d.id, v); changed.push(d.id); } }
      if (!snap.metadata.fromCache) { for (const id of [...this.data[col].keys()]) if (!seen.has(id) && !this.pending(col, id)) { this.data[col].delete(id); changed.push(id); } this.ready.add(col); }
      if (this.ready.size == COLS.length && this.state != 'ready') { clearTimeout(late); this.state = 'ready'; this.tell('status'); }
      if (changed.length) this.tell(col, changed);
    }, () => { clearTimeout(late); this.state = 'lost'; this.tell('status'); });
  },
  pending(col, id) { return this.wait.has(col + '/' + id) || this.busy.has(col + '/' + id); },
  // one entry of the undo list: whole documents before and after
  commit(ops, label, key) {
    const e = {label, key, at: Date.now(), docs: ops.map(o => ({col: o.col, id: o.id, before: this.get(o.col, o.id), after: o.doc && {...o.doc, id: o.id}}))};
    const top = this.undo.at(-1);
    if (key && top?.key == key && e.at - top.at < 4000) { top.docs[0].after = e.docs[0].after; top.at = e.at; } else this.undo.push(e);
    if (this.undo.length > 150) this.undo.shift(); this.redo = [];
    for (const d of e.docs) this.apply(d.col, d.id, d.after);
  },
  apply(col, id, doc) {
    if (doc) this.data[col].set(id, doc); else this.data[col].delete(id);
    this.queue(col, id, {whole: true}); this.tell(col, [id]);
  },
  patch(col, id, path, value) {
    const old = this.get(col, id); if (!old) return; const doc = structuredClone(old), ks = path.split('.'); let o = doc;
    ks.slice(0, -1).forEach((k, i) => { if (o[k] == null || typeof o[k] != 'object') o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k]; }); o[ks.at(-1)] = value;
    const key = `${col}/${id}/${path}`, top = this.undo.at(-1), now = Date.now();
    if (top?.key == key && now - top.at < 4000) { top.docs[0].after = doc; top.at = now; } else this.undo.push({label: 'edit', key, at: now, docs: [{col, id, before: old, after: doc}]});
    this.redo = []; this.data[col].set(id, doc); this.queue(col, id, {field: ks[0]}); this.tell(col, [id]);
  },
  queue(col, id, {whole, field}) {
    const k = col + '/' + id, w = this.wait.get(k) || {fields: new Set()}; if (whole) w.whole = true; else w.fields.add(field);
    clearTimeout(w.t); w.t = setTimeout(() => this.flush(k), 600); this.wait.set(k, w); this.tell('status');
  },
  async flush(k, tries = 0) {
    const w = this.wait.get(k); if (!w || this.busy.has(k)) return; if (!this.db) return; clearTimeout(w.t);
    this.wait.delete(k); this.busy.add(k); const [col, id] = k.split('/'), doc = this.get(col, id), ref = this.db.doc(k); let again = 0;
    try {
      if (!doc) await ref.delete();
      else { const {id: _, ...body} = doc; if (w.whole) await ref.set(body); else await ref.update(Object.fromEntries([...w.fields].map(f => [f, body[f] ?? null]))); }
      this.failed = false;
    } catch (e) {
      if (e?.code == 'permission_denied' && this.me) { this.busy.delete(k); this.failed = false; return this.tell('status'); }
      const n = this.wait.get(k) || {fields: new Set()}; n.whole ||= w.whole; w.fields.forEach(f => n.fields.add(f)); this.wait.set(k, n);
      this.failed = e?.code || 'error'; if (['unavailable', 'resource_exhausted'].includes(e?.code) && tries < 6) again = 1500 * 2 ** tries + Math.random() * 500;
    }
    this.busy.delete(k); this.tell('status');
    if (again) setTimeout(() => this.flush(k, tries + 1), again); else if (!this.failed && this.wait.has(k)) this.flush(k);
  },
  flushAll() { for (const k of [...this.wait.keys()]) this.flush(k); },
  step(from, to, side) {
    const e = this[from].pop(); if (!e) return null; this[to].push(e); e.key = null;
    if (e.tiles) this.onTiles(e.tiles.map(([i, b, a]) => [i, side == 'before' ? b : a])); else for (const d of e.docs) this.apply(d.col, d.id, d[side]);
    return e;
  }
};
const newId = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

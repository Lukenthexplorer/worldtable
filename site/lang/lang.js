// The site in another language. The code keeps its English text; this changes what is on the page just before it is drawn.
// A text without a translation stays in English, so other parts can change their words without touching this folder.
const Lang = (() => {
  const KEY = 'rpg-lang', NAMES = {en: 'English', pt: 'Português'}, SKIP = 'script,style,textarea,[translate=no],.cut-say,.cut-title', ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  let now = 'pt'; try { now = NAMES[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : 'pt'; } catch { }
  const on = now != 'en', exact = new Map(), low = new Map(), back = new Map(), sums = new Map(), pats = [], cache = new Map(), done = new WeakMap(); let ctx = {}, words = [], mine = new Set(), canvas = {};

  /* ---------- finding a translation ---------- */
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), letters = s => /\p{L}{2}/u.test(s), lower = s => s.toLowerCase();
  const metres = s => s.replace(/\d+(?:\.\d+)?/g, n => String(Math.round(n * 3) / 10).replace('.', ','));
  // a short sum of a text, so that long rules text doesn't have to be stored in English a second time
  const sum = s => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 13; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  const OK = {n: s => /^[\d\s+−–.,/d()×-]*$/i.test(s), a: () => true, x: () => true, t: s => find(s, 1) != null, N: s => find(s, 1) != null || /^[\p{Lu}\d“?]/u.test(s) && !/[.!?:]\s/.test(s.replace(/^Example: /, '')) && s.length < 60, k: s => s in COLOURS};
  const LABEL = /^(Wants|Afraid of|Habit|Personality|Ideals|Bonds|Flaws|Notable Feat|Backed by|Master)$/;
  const COLOURS = {Black: 'Negro', Blue: 'Azul', Brass: 'de Latão', Bronze: 'de Bronze', Copper: 'de Cobre', Gold: 'de Ouro', Green: 'Verde', Red: 'Vermelho', Silver: 'de Prata', White: 'Branco'};
  function pattern(en, pt) {
    let types = []; pt = pt.replace(/^\[([a-zN,]+)\]/, (_, t) => { types = t.split(','); return ''; }); let i = 0; const kinds = [];
    const re = new RegExp('^' + en.split('{}').map(escRe).join('\u0000').replace(/\u0000/g, () => { const t = types[i++] || 'a'; kinds.push(t); return t == 'n' ? '([\\d\\s+−–.,/d()×-]*?)' : t == 'a' ? '(.*?)' : '(.+?)'; }) + '$');
    let k = 0; const parts = pt.split(/(\{\d?m?\})/).map(p => { const m = p.match(/^\{(\d?)(m?)\}$/); if (!m) return p; const at = m[1] ? +m[1] - 1 : k; k++; return {at, m: !!m[2]}; });
    pats.push({re, kinds, parts, size: en.replace(/\{\}/g, '').length});
  }
  function statline(s) { // "fly 60 ft. (hover)", "Darkvision 60 ft.; passive perception 12"
    if (!words.length || s.length > 240) return null; let hit = false; const cap = /^\p{Lu}/u.test(s); let rest = s.replace(/(\d+) (?:ft\.|feet|foot)/g, (_, n) => { hit = true; return metres(n) + ' m'; });
    const out = []; let r = rest; while (r) { let m = r.match(/^(?:[\s\d+.,;:()/−×–-]+|\d*d\d+| m\b)/); if (m) { out.push(m[0]); r = r.slice(m[0].length); continue; } if (/^m(?=[\s,;)]|$)/.test(r)) { out.push('m'); r = r.slice(1); continue; } const w = words.find(([e, , re]) => re.test(r)); if (!w) return null; hit = true; out.push(w[1]); r = r.slice(w[0].length); }
    if (!hit) return null; const t = out.join(''); return cap ? t[0].toUpperCase() + t.slice(1) : t;
  }
  function look(s, deep) {
    if (mine.has(s)) return null; let t = exact.get(s); if (t != null) return t;
    t = low.get(lower(s)); if (t != null) return s == lower(s) ? lower(t) : t;
    if (s.length > 15 && sums.size && (t = sums.get(sum(s))) != null) return t;
    if (deep > 4) return null;
    for (const p of pats) { const m = p.re.exec(s); if (!m || !p.kinds.every((k, i) => OK[k](m[i + 1]))) continue; return p.parts.map(q => typeof q == 'string' ? q : p.kinds[q.at] == 'k' ? COLOURS[m[q.at + 1]] : q.m ? metres(m[q.at + 1]) : piece(m[q.at + 1], deep + 1)).join('').replace(/\s+$/, ''); }
    if (/^“[^“”]+”$/.test(s)) return (t = find(s.slice(1, -1), deep + 1)) == null ? null : `“${t}”`;
    if (/·/.test(s)) { let hit = false; const l = s.split(/(\s*·\s*)/).map(x => { const y = letters(x) ? find(x, deep + 1) : null; if (y != null) hit = true; return y ?? x; }); if (hit) return l.join(''); }
    if (/, /.test(s) && s.length < 200) { const l = s.split(', ').map(x => letters(x) ? exact.get(x) ?? low.get(lower(x)) ?? (/^.{2,40} (?:[+×−–-] ?\d+|\([\w ]+\))$/.test(x) ? find(x, deep + 1) : null) : x); if (l.every(x => x != null) && l.some(letters)) { const e = s.split(', '); return l.map((x, i) => /^\p{Ll}/u.test(e[i]) ? x[0].toLowerCase() + x.slice(1) : x).join(', '); }; }
    if ((t = statline(s)) != null) return t;
    // "Wants: To find my brother", "Head jailer: Hit Die": a label or a name, then a text; what isn't known stays as it is
    const c = s.match(/^([^:.!?]{2,60}): ([^]+)$/); if (c) { const x = find(c[1], deep + 1), y = letters(c[2]) ? find(c[2], deep + 1) : null; if (y != null && (x != null || OK.N(c[1])) || x != null && LABEL.test(c[1])) return `${x ?? c[1]}: ${y ?? c[2]}`; }
    const e = s.match(/^([^]*[^.!?…:,])([.!?…:,]+)$/); if (e && !/[.!?]\s/.test(s) && (t = find(e[1], deep + 1)) != null) return t + e[2];
    const l = s.split(/(?<=[.!?…”])\s+(?=[\p{Lu}\d“])/u); if (l.length > 1) { const o = l.map(x => letters(x) ? find(x, deep + 1) : x); if (o.every(x => x != null)) return o.join(' '); }
    return null;
  }
  function find(s, deep = 0) { if (!letters(s) && !exact.has(s)) return null; const k = s; if (cache.has(k)) return cache.get(k); const t = look(s, deep); if (cache.size > 20000) cache.clear(); cache.set(k, t); return t; }
  const piece = (s, deep) => { const a = s.match(/^\s*/)[0], z = s.slice(a.length).match(/\s*$/)[0], m = s.slice(a.length, s.length - z.length); return a + (find(m, deep) ?? m) + z; };
  // the whole text in this language, or the same text back
  function tr(s) { if (!on || typeof s != 'string' || !s) return s; const a = s.match(/^\s*/)[0], z = s.slice(a.length).match(/\s*$/)[0], m = s.slice(a.length, s.length - z.length).replace(/\s+/g, ' '); if (!m) return s; const t = find(m); if (t == null) { if (Lang.miss && letters(m)) Lang.miss.add(m); return s; } return a + t + z; }

  /* ---------- the page ---------- */
  const inPlace = (s, el) => { const l = ctx[s.trim()]; if (l) for (const [sel, t] of l) if (el.closest(sel)) return s.replace(s.trim(), t); return tr(s); };
  function text(n) { const el = n.parentElement; if (!el || el.closest(SKIP)) return; const v = n.nodeValue; if (!v.trim()) return; const was = done.get(n), en = was && was.pt == v ? was.en : v, pt = inPlace(en, el); if (pt == v) return; if (el.tagName == 'OPTION' && !el.hasAttribute('value')) el.value = en.trim(); done.set(n, {en, pt}); n.nodeValue = pt; }
  function attrs(el) {
    if (el.closest('[translate=no]')) return; let was = done.get(el);
    for (const a of ATTRS) { const v = el.getAttribute(a); if (!v) continue; const en = was?.[a]?.pt == v ? was[a].en : v, pt = tr(en); if (pt == v) continue; if (!was) done.set(el, was = {}); was[a] = {en, pt}; el.setAttribute(a, pt); }
    if (el.tagName == 'OPTION' && el.parentElement?.tagName == 'DATALIST') { const pt = tr(el.value); if (pt != el.value) el.value = pt; }
    if (el.tagName == 'INPUT' && el.hasAttribute('list') && el != document.activeElement && el.value) { const pt = tr(el.value); if (pt != el.value) { back.set(pt, el.value); el.value = pt; } }
  }
  const PICK = ATTRS.map(a => `[${a}]`).join() + ',option,input[list]';
  function walk(n) { if (n.nodeType == 3) return text(n); if (n.nodeType != 1 && n.nodeType != 9 && n.nodeType != 11) return; if (n.nodeType == 1 && n.matches('script,style')) return; const w = document.createTreeWalker(n, 4), l = []; while (w.nextNode()) l.push(w.currentNode); l.forEach(text); if (n.nodeType == 1 && n.matches(PICK)) attrs(n); n.querySelectorAll(PICK).forEach(attrs); }
  function start() {
    document.documentElement.lang = 'pt-BR';
    const mo = new MutationObserver(l => { for (const m of l) { if (m.type == 'childList') m.addedNodes.forEach(walk); else if (m.type == 'characterData') text(m.target); else attrs(m.target); } mo.takeRecords(); }), opt = {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS};
    mo.observe(document, opt); walk(document); Lang.again = () => { cache.clear(); walk(document); mo.takeRecords(); };
    // words painted on the maps
    const P = CanvasRenderingContext2D.prototype; for (const f of ['fillText', 'strokeText', 'measureText']) { const was = P[f]; P[f] = function (s, ...o) { return was.call(this, canvas[s] ?? (typeof s == 'string' && letters(s) ? tr(s) : s), ...o); }; }
    const day = Date.prototype.toLocaleDateString, count = Number.prototype.toLocaleString; Date.prototype.toLocaleDateString = function (l, o) { return day.call(this, l || 'pt-BR', o); }; Number.prototype.toLocaleString = function (l, o) { return count.call(this, l || 'pt-BR', o); };
    // a class or a species is kept in English, because the rules look it up by that name
    let held; for (const k of ['input', 'change']) { addEventListener(k, e => { held = null; const t = e.target; if (t.tagName != 'INPUT' || !t.hasAttribute('list')) return; const en = back.get(t.value.trim()); if (en) { held = [t, t.value, t.selectionStart, t.selectionEnd]; t.value = en; } }, true); addEventListener(k, () => { if (!held) return; const [t, v, a, b] = held; held = null; t.value = v; try { t.setSelectionRange(a, b); } catch { } }); }
  }
  // words: {exact, patterns: [[en, pt]], ctx, glossary, canvas}, from pt.js
  function add(w) {
    for (const en in w.exact) { const pt = w.exact[en]; exact.set(en, pt); if (!low.has(lower(en))) low.set(lower(en), pt); }
    for (const [en, pt] of w.patterns) pattern(en, pt); pats.sort((a, b) => b.size - a.size); ctx = w.ctx; canvas = w.canvas; for (const en of w.lists) back.set(exact.get(en), en);
    words = Object.entries(w.glossary).sort((a, b) => b[0].length - a[0].length).map(([e, p]) => [e, p, new RegExp('^' + escRe(e) + '(?!\\p{L})', 'iu')]); start();
  }
  // names that people chose stay as they wrote them
  const keep = l => { const n = new Set(l.filter(Boolean).map(x => String(x).trim())); if (n.size == mine.size && [...n].every(x => mine.has(x))) return; mine = n; cache.clear(); };
  const flat = s => lower(String(s)).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // for search boxes: is q somewhere in the text, in English or as it reads on the page?
  const has = (s, q) => { q = lower(q); if (!on) return lower([s].flat().join(' ')).includes(q); return [s].flat().filter(Boolean).some(x => lower(String(x)).includes(q) || flat(tr(String(x))).includes(flat(q))); };
  async function set(l) { try { localStorage.setItem(KEY, l); } catch { } try { Store.flushAll(); for (let i = 0; i < 20 && (Store.wait.size || Store.busy.size) && Store.db; i++) await new Promise(ok => setTimeout(ok, 100)); } catch { } location.reload(); }
  const L = {on, now, NAMES, other: on ? 'en' : 'pt', tr, find, has, add, keep, set, sum, sums, again() { }, miss: null, isKnown: s => exact.has(s)};
  return L;
})();
if (Lang.on) document.write('<script src="lang/pt.js"><\/script>');

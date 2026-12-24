// The parts of a local map the server must know itself: what blocks walking, and what a character can see from a square.
import blocks from './blocks.json';
const CODE = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
const AT = Object.fromEntries([...CODE].map((c, i) => [c, i]));
const WET = new Set(['water', 'water-jungle', 'water-toxic', 'water-ice', 'water-deep', 'ether', 'lava', 'void']);
export const isDoor = id => /on-wall-(door|gate|portcullis)/.test(id);
export const seenBits = m => { const n = m.w * m.h, s = m.seen || '', a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (AT[s[i / 6 | 0]] || 0) >> (i % 6) & 1; return a; };
export const packBits = a => { let s = ''; for (let i = 0; i < a.length; i += 6) { let v = 0; for (let j = 0; j < 6; j++) if (a[i + j]) v |= 1 << j; s += CODE[v]; } return s; };
export const inside = (m, x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < m.w && y < m.h;
const walled = (m, x, y) => (AT[(m.wall || '')[y * m.w + x]] || 0) > 0 && !(m.on || []).some(o => o.x == x && o.y == y && o.open && isDoor(o.id));
export function free(m, x, y) {
  if (!inside(m, x, y) || walled(m, x, y) || WET.has((m.fp || [])[AT[(m.floor || '')[y * m.w + x]] || 0])) return false;
  return !(m.things || []).some(t => { const b = blocks[t.id]; return b && t.x % 1 == 0 && t.y % 1 == 0 && x >= t.x && y >= t.y && x < t.x + b[0] && y < t.y + b[1]; });
}
// marks what is visible from here in `seen`; true when something new came into view
export function look(m, seen, x, y) {
  const R = m.light == 'dark' ? 7 : m.light == 'night' ? 10 : 16; let hit = false; const see = (a, b) => { const i = b * m.w + a; if (!seen[i]) { seen[i] = 1; hit = true; } }; see(x, y);
  for (let k = 0; k < 120; k++) { const c = Math.cos(k * Math.PI / 60), s = Math.sin(k * Math.PI / 60); for (let d = .5; d <= R; d += .5) { const a = Math.round(x + c * d), b = Math.round(y + s * d); if (!inside(m, a, b)) break; see(a, b); if (walled(m, a, b)) break; } }
  return hit;
}
// free squares closest to a spot
export function spots(m, x, y, n, taken) {
  const out = [], seen = new Set([x + ',' + y]), q = [[x, y]];
  for (let i = 0; i < q.length && out.length < n; i++) { const [a, b] = q[i], ok = free(m, a, b); if (ok && !taken.has(a + ',' + b)) out.push([a, b]); if (ok || !out.length) for (const [u, v] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) { const k = (a + u) + ',' + (b + v); if (!seen.has(k) && inside(m, a + u, b + v)) { seen.add(k); q.push([a + u, b + v]); } } }
  while (out.length < n) out.push([x, y]); return out;
}
// what is left of a map once everything unexplored is taken out
export function known(m, bits) {
  const at = (x, y) => inside(m, Math.floor(x), Math.floor(y)) && bits[Math.floor(y) * m.w + Math.floor(x)], mask = s => { let o = ''; for (let i = 0; i < m.w * m.h; i++) o += bits[i] ? (s || '')[i] || '0' : '0'; return o; };
  const thing = t => { const [a, b] = blocks[t.id] || [1, 1]; for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) if (at(t.x + x, t.y + y)) return true; return false; };
  // floor and wall kinds that only exist in unexplored parts lose their names too
  const floor = mask(m.floor), wall = mask(m.wall), names = (l, s, from) => { const on = new Set([...s].map(c => AT[c] - from)); return (l || []).map((v, i) => on.has(i) ? v : ''); };
  return {floor, wall, fp: names(m.fp, floor, 0), wp: names(m.wp, wall, 1), on: (m.on || []).filter(o => at(o.x, o.y)), things: (m.things || []).filter(thing), exits: (m.exits || []).filter(e => at(e.x, e.y))};
}

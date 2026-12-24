// Local maps: towns, dungeons and rooms on a grid of 48-pixel squares, with characters that walk.
// Drawing rules come from the sprite pack: floors are 3 by 3 patterns, soft ground has edge pieces on a
// half-square grid, walls pick their piece from their neighbours, and everything standing is sorted by its feet.
const LT = 48, CN = 10;
const CH64 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
// soft ground, lowest first: later kinds spill over earlier ones
const SOFT = ['grass', 'grass-dry', 'jungle', 'forest', 'mist-moss', 'snow', 'dirt', 'mud', 'sand', 'gravel', 'cobble', 'basalt', 'lichen', 'lung-moss', 'swamp', 'water', 'water-jungle', 'water-toxic', 'water-ice', 'water-deep', 'ice', 'ether', 'lava', 'void'];
const WET = new Set(['water', 'water-jungle', 'water-toxic', 'water-ice', 'water-deep', 'ether', 'lava', 'void']);
const LIGHTS = {campfire: 150, brazier: 130, 'lamp-ether': 130, 'lamp-oil': 120, fireplace: 130, candles: 80, 'ether-core': 110, 'ether-crystal-big': 90, 'ether-crystal': 60, 'on-wall-torch': 130, 'on-wall-torch-ether': 130, 'on-wall-window-lit': 70, 'mine-entrance-ether': 120, boiler: 70, 'cook-pot': 90, 'heart-of-ice': 160, forge: 120, 'magic-circle': 90, portal: 110, 'heater-ether': 110, 'mushroom-glow': 60, stove: 70};
const LIGHT = {day: ['Daylight', null], dusk: ['Evening', '#1a2a5c', .34], night: ['Night', '#0b1030', .55], dark: ['Pitch dark', '#04050a', .9]};
const WEATHER = {'': 'Clear', 'fx-rain': 'Rain', 'fx-storm': 'Storm', 'fx-snow': 'Snow', 'fx-blizzard': 'Blizzard', 'fx-ash': 'Ash', 'fx-embers': 'Embers', 'fx-leaves': 'Falling leaves', 'fx-ether-motes': 'Ether motes', 'fx-fog': 'Fog', 'fx-mist-green': 'Green mist', 'fx-smog': 'Smog'};
// small things that lie on open ground, so large areas don't look stamped: [how many, colours, shape]
const SPECKS = {grass: [2.2, ['#7fae52', '#4d7535', '#8fbf5e'], 'blade'], 'grass-dry': [1.8, ['#c9ae62', '#8f7a3b'], 'blade'], forest: [2, ['#6b5a34', '#59703a', '#7a4f2c'], 'leaf'], jungle: [2.4, ['#4f9950', '#235c2c', '#69b058'], 'blade'], dirt: [1.2, ['#94765a', '#54402f'], 'stone'], mud: [.8, ['#6d5643', '#33271f'], 'stone'], sand: [.9, ['#f0dca6', '#b89a5e'], 'stone'], gravel: [.5, ['#9a968c', '#4c4a48'], 'stone'], snow: [.9, ['#ffffff', '#b9c4dd'], 'stone'], cobble: [.5, ['#5f7d46', '#4a653a'], 'moss'], basalt: [.4, ['#6b6880', '#2c2a3a'], 'stone'], slabs: [.35, ['#5d7a48'], 'moss'], 'slabs-dark': [.4, ['#2a2b3c', '#7a7c96'], 'stone'], prison: [.4, ['#23253a', '#6a6d88'], 'stone'], mine: [1, ['#77675c', '#2b2422'], 'stone'], cave: [.6, ['#6c6a80', '#262433'], 'stone'], sandstone: [.4, ['#c19a55', '#8a6a35'], 'stone']};
const GLOW = {campfire: 'f', brazier: 'f', fireplace: 'f', candles: 'f', 'on-wall-torch': 'f', 'on-wall-window-lit': 'f', forge: 'f', stove: 'f', 'cook-pot': 'f', 'lamp-oil': 'f', boiler: 'f'};
// slow light and dark over the ground, the same for every map
let toneCv; const toneMap = () => { if (toneCv) return toneCv; const a = document.createElement('canvas'), g = a.getContext('2d'), n = 32; a.width = a.height = n; const im = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = Math.sin(i * 127.1 + (i / n | 0) * 311.7) * 43758.5, f = v - Math.floor(v), d = f < .5; im.data.set(d ? [10, 20, 50, (.5 - f) * 120] : [255, 240, 190, (f - .5) * 66], i * 4); } g.putImageData(im, 0, 0); toneCv = document.createElement('canvas'); toneCv.width = toneCv.height = 960; const w = document.createElement('canvas'), p = w.getContext('2d'); w.width = w.height = n * 3; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) p.drawImage(a, x * n, y * n); const q = toneCv.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(w, -960, -960, 2880, 2880); return toneCv; };
const STEP = [[0, 1], [-1, 0], [1, 0], [0, -1]];
const isDoor = id => /on-wall-(door|gate|portcullis)/.test(id);
const enc = a => { let s = ''; for (const v of a) s += CH64[v]; return s; }, dec = (s, n) => { const a = new Uint8Array(n); for (let i = 0; i < n && i < (s || '').length; i++) a[i] = Math.max(0, CH64.indexOf(s[i])); return a; };
const encBits = a => { let s = ''; for (let i = 0; i < a.length; i += 6) { let v = 0; for (let j = 0; j < 6; j++) if (a[i + j]) v |= 1 << j; s += CH64[v]; } return s; }, decBits = (s, n) => { const a = new Uint8Array(n); if (s) for (let i = 0; i < n; i++) a[i] = CH64.indexOf(s[i / 6 | 0] || '0') >> (i % 6) & 1; return a; };

class LocalView extends MapView {
  constructor(cv, on) {
    super(cv, on); Object.assign(this, {T: LT, maxZ: 4, padT: 64, L: null, doc: null, chunks: new Map(), rt: new Map(), fx: [], keys: new Set(), mask: document.createElement('canvas'), shade: document.createElement('canvas'), pickId: null, grid: true, safe: false, build: false, zt: performance.now()});
  }
  /* ----- loading ----- */
  setMap(doc) {
    if (doc === this.doc) return; const fresh = doc?.id != this.doc?.id || doc?.w != this.doc?.w || doc?.h != this.doc?.h; this.doc = doc; if (!doc) { this.L = null; return; }
    const n = doc.w * doc.h, old = this.L, L = this.L = {id: doc.id, w: doc.w, h: doc.h, fp: [...(doc.fp || ['grass'])], wp: [...(doc.wp || [])], floor: dec(doc.floor, n), wall: dec(doc.wall, n), seen: decBits(doc.seen, n), on: doc.on || [], things: doc.things || [], exits: doc.exits || []};
    if (!fresh && this.unsaved && old) old.seen.forEach((v, i) => { if (v) L.seen[i] = 1; }); // walked since the last save
    this.world = {w: doc.w, h: doc.h, cv: {width: doc.w * LT, height: doc.h * LT}};
    if (fresh) { this.chunks.clear(); this.rt.clear(); this.fx = []; this.cx = doc.w * LT / 2; this.cy = doc.h * LT / 2; this.z = 0; this.clamp(); }
    else for (let i = 0; i < n; i++) if (old.fp[old.floor[i]] != L.fp[L.floor[i]]) this.stale(i % L.w, i / L.w | 0);
    this.solids(); this.fogDirty = true; this.dirty = true;
  }
  floorId(v) { let i = this.L.fp.indexOf(v); if (i < 0) i = this.L.fp.push(v) - 1; return i; }
  wallId(v) { if (!v) return 0; let i = this.L.wp.indexOf(v); if (i < 0) i = this.L.wp.push(v) - 1; return i + 1; }
  // everything the map saves about itself
  dump() { const L = this.L; return {fp: L.fp, wp: L.wp, floor: enc(L.floor), wall: enc(L.wall), seen: encBits(L.seen)}; }
  solids() {
    const {w, h, floor, wall, fp, on, things} = this.L, s = this.solid = new Uint8Array(w * h), v = this.opaque = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { if (WET.has(fp[floor[i]])) s[i] = 1; if (wall[i]) s[i] = v[i] = 1; }
    if (this.doc?.fog && isPlayer()) for (let i = 0; i < w * h; i++) if (!this.L.seen[i]) s[i] = 1; // a player's screen doesn't know what is there
    for (const o of on) if (isDoor(o.id) && o.open) { const i = o.y * w + o.x; if (wall[i]) s[i] = v[i] = 0; }
    for (const t of things) { const r = PACK.by.get(t.id); if (!r?.b || t.x % 1 || t.y % 1) continue; const [a, b] = r.t || [1, 1]; for (let y = t.y; y < t.y + b; y++) for (let x = t.x; x < t.x + a; x++) if (x >= 0 && y >= 0 && x < w && y < h) s[y * w + x] = 1; }
  }
  inside(x, y) { return this.L && x >= 0 && y >= 0 && x < this.L.w && y < this.L.h; }
  free(x, y) { return this.inside(x, y) && !this.solid[y * this.L.w + x]; }
  doorAt(x, y) { return this.L.on.findIndex(o => o.x == x && o.y == y && isDoor(o.id)); }
  /* ----- walking ----- */
  setTokens(list) {
    const seen = new Set(); this.tokens = list;
    for (const t of list) { seen.add(t.id); let r = this.rt.get(t.id); if (!r) this.rt.set(t.id, r = {x: t.x, y: t.y, path: [], t: 0, dir: t.dir || 0, wait: 1 + Math.random() * 4}); r.d = t; if ((!r.path.length || r.remote) && !r.own && (r.hx != t.x || r.hy != t.y)) { const at = this.cell(r), P = !this.build && this.solid && Math.hypot(at[0] - t.x, at[1] - t.y) < 9 ? this.way(at, [t.x, t.y], 12) : null, end = P?.at(-1); if (end && end[0] == t.x && end[1] == t.y) { r.path.push(...P); r.stroll = r.remote = true; } else { r.path = []; r.x = t.x; r.y = t.y; r.stroll = r.remote = false; } } r.hx = t.x; r.hy = t.y; r.own = false; if (!r.go) r.dir = t.dir ?? r.dir; }
    for (const id of [...this.rt.keys()]) if (!seen.has(id)) this.rt.delete(id); this.dirty = true;
  }
  cell(r) { return r.path.length ? r.path.at(-1) : [Math.round(r.x), Math.round(r.y)]; }
  // shortest way in squares; diagonal steps cost the same, as in the 2024 rules, but never cut a corner
  way(a, b, max = 1e9) {
    const {w, h} = this.L, from = new Int32Array(w * h).fill(-1), s = a[1] * w + a[0], q = [s]; if (!this.inside(...a)) return null; from[s] = s; let best = s, far = Infinity;
    for (let i = 0; i < q.length; i++) { const k = q[i], x = k % w, y = k / w | 0, d = Math.hypot(x - b[0], y - b[1]); if (d < far) { far = d; best = k; } if (!d) break; for (const [u, v] of [...STEP, [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const n = (y + v) * w + x + u; if (!this.free(x + u, y + v) || from[n] >= 0 || (u && v && !(this.free(x + u, y) && this.free(x, y + v)))) continue; from[n] = k; q.push(n); } }
    const P = []; for (let k = best; k != s; k = from[k]) P.unshift([k % w, k / w | 0]); return P.slice(0, max);
  }
  walkTo(id, x, y) { const r = this.rt.get(id); if (!r) return; if (r.stroll) { [r.x, r.y] = this.cell(r); r.path = []; r.stroll = r.remote = false; } const at = [Math.round(r.x), Math.round(r.y)], near = r.path[0] || at, P = this.way(near, [x, y]); r.path = r.path.length ? [near, ...(P || [])] : P || []; r.lead = true; this.dirty = true; return r.path.length; }
  nudge() {
    const r = this.rt.get(this.pickId), k = this.keys; if (!r || !k.size || r.path.length) return; let u = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), v = (k.has('down') ? 1 : 0) - (k.has('up') ? 1 : 0); if (!u && !v) return;
    const x = Math.round(r.x), y = Math.round(r.y); if (u && v && !(this.free(x + u, y + v) && this.free(x + u, y) && this.free(x, y + v))) { if (this.free(x + u, y)) v = 0; else u = 0; }
    r.dir = u ? u < 0 ? 1 : 2 : v < 0 ? 3 : 0; if (this.free(x + u, y + v)) { r.path = [[x + u, y + v]]; r.lead = true; } else { const d = this.inside(x + u, y + v) ? this.doorAt(x + u, y + v) : -1; if (d >= 0 && !this.L.on[d].open && this.bump != d) { this.bump = d; this.on.door?.(d, true); } }
  }
  tick(dt) {
    if (!this.L) return; let busy = false; this.nudge();
    for (const [id, r] of this.rt) {
      r.go = false; if (r.atk > 0) { r.atk -= dt; busy = true; }
      if (r.path.length) {
        busy = r.go = true; let left = dt * (r.lead ? 5.4 : 5.4 + Math.max(0, r.path.length - 1) * 2) * (r.remote ? 1.15 : r.stroll ? .3 : 1);
        while (left > 0 && r.path.length) {
          const [a, b] = r.path[0], dx = a - r.x, dy = b - r.y, d = Math.max(Math.abs(dx), Math.abs(dy)); if (d > 1e-4) r.dir = Math.abs(dx) >= Math.abs(dy) ? dx < 0 ? 1 : 2 : dy < 0 ? 3 : 0;
          if (d <= left) { left -= d; const was = r.last || [Math.round(r.x), Math.round(r.y)]; r.x = a; r.y = b; r.path.shift(); r.last = [a, b]; if (!r.stroll) { this.on.stepped?.(id, was, [a, b], r); if (r.lead) this.nudge(); } if (!r.path.length) { r.last = null; if (!r.stroll) { r.lead = false; r.own = true; this.on.arrived?.(id); } r.stroll = r.remote = false; } }
          else { r.x += dx / d * left; r.y += dy / d * left; left = 0; }
        }
        r.t += dt * 8;
      } else r.t = 0;
      // townsfolk stroll near their own square; this is only for show and is never saved
      if (r.d?.walk && !r.path.length && !this.still.matches && !this.build && this.pickId != id && (r.wait -= dt) < 0) { r.wait = 2 + Math.random() * 5; const [u, v] = STEP[Math.random() * 4 | 0], x = Math.round(r.x) + u, y = Math.round(r.y) + v; if (this.free(x, y) && Math.abs(x - r.d.x) < 3 && Math.abs(y - r.d.y) < 3) { r.path = [[x, y]]; r.stroll = true; } }
    }
    if (!this.keys.size) this.bump = null;
    for (const f of this.fx) { f.t += dt; busy = true; } this.fx = this.fx.filter(f => f.t < (PACK.by.get(f.id)?.c || 1) * .085);
    if (busy) this.dirty = true;
  }
  // which squares can be seen from here: straight lines, stopped by walls and closed doors
  look(x, y, R) {
    const {w, seen} = this.L; let hit = false; const see = (a, b) => { const i = b * w + a; if (!seen[i]) { seen[i] = 1; hit = true; } };
    see(x, y); for (let k = 0; k < 120; k++) { const c = Math.cos(k * Math.PI / 60), s = Math.sin(k * Math.PI / 60); for (let d = .5; d <= R; d += .5) { const a = Math.round(x + c * d), b = Math.round(y + s * d); if (!this.inside(a, b)) break; see(a, b); if (this.opaque[b * w + a]) break; } }
    if (hit) this.fogDirty = true; return hit;
  }
  // where a dragged thing lands: whole squares, centred on the pointer
  snap(type, id, [x, y]) { const [a, b] = type == 'things' ? PACK.by.get(this.L.things[id]?.id)?.t || [1, 1] : [1, 1]; return [Math.max(0, Math.min(this.L.w - 1, Math.round(x - a / 2))), Math.max(0, Math.min(this.L.h - 1, Math.round(y - b / 2)))]; }
  held(type, id) { const d = this.drag; return d?.at && d.h.type == type && d.h.item.id == id ? this.snap(type, id, d.at) : null; }
  /* ----- building ----- */
  down(e) { if (this.tool == 'box' && !this.ptr.size && !e.button) { this.cv.setPointerCapture?.(e.pointerId); this.ptr.set(e.pointerId, {x: e.offsetX, y: e.offsetY}); this.moved = 0; const c = this.tileAt(e.offsetX, e.offsetY).map(Math.floor); this.box = [...c, ...c]; this.dirty = true; return; } if (this.box) this.box = null; super.down(e); }
  move(e) { if (this.box && this.ptr.has(e.pointerId)) { const c = this.tileAt(e.offsetX, e.offsetY).map(Math.floor); this.box[2] = c[0]; this.box[3] = c[1]; this.dirty = true; return; } super.move(e); if (this.tool != 'pan' && this.tool != 'move') this.dirty = true; }
  up(e, k) { if (this.box && this.ptr.delete(e.pointerId)) { const [a, b, c, d] = this.box, L = this.L; this.box = null; this.dirty = true; const x0 = Math.max(0, Math.min(a, c)), y0 = Math.max(0, Math.min(b, d)), x1 = Math.min(L.w - 1, Math.max(a, c)), y1 = Math.min(L.h - 1, Math.max(b, d)); if (k == 'pointerup' && x1 >= x0 && y1 >= y0) this.on.boxed?.(x0, y0, x1, y1); return; } super.up(e, k); }
  spot(cx, cy) { const r = (this.brush - 1) / 2; for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (this.inside(x, y)) this.set(x, y, this.ink); this.dirty = true; }
  // ink: {floor}, {wall}, {seen}, or {clear: 1}
  set(x, y, k) {
    const L = this.L, i = y * L.w + x; if (k.floor) { const f = this.floorId(k.floor); if (L.floor[i] != f) { L.floor[i] = f; this.stale(x, y); } }
    if ('wall' in k) L.wall[i] = this.wallId(k.wall); if (k.clear) { L.wall[i] = 0; this.cleared ||= new Set(); this.cleared.add(i); } if ('seen' in k) { L.seen[i] = k.seen; this.fogDirty = true; }
  }
  endStroke() { this.stroke = this.lastDab = null; this.on.painted?.(); }
  flood(x, y) { const [a, b] = this.tileAt(x, y).map(Math.floor), L = this.L; if (!this.inside(a, b)) return; const f = L.floor[b * L.w + a], w = L.wall[b * L.w + a], done = new Uint8Array(L.w * L.h), q = [[a, b]]; while (q.length) { const [x, y] = q.pop(), i = y * L.w + x; if (!this.inside(x, y) || done[i] || L.floor[i] != f || L.wall[i] != w) continue; done[i] = 1; this.set(x, y, this.ink); for (const [u, v] of STEP) q.push([x + u, y + v]); } this.on.painted?.(); }
  /* ----- drawing ----- */
  stale(x, y) { for (const [a, b] of [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]]) { const k = Math.floor(a / CN) + ',' + Math.floor(b / CN); for (let f = 0; f < 4; f++) this.chunks.delete(k + ',' + f); } this.dirty = true; }
  chunk(cx, cy, f) {
    const L = this.L; let moves = false; const key = cx + ',' + cy, x1 = Math.min(L.w, (cx + 1) * CN), y1 = Math.min(L.h, (cy + 1) * CN), at = (x, y) => L.fp[L.floor[Math.max(0, Math.min(L.h - 1, y)) * L.w + Math.max(0, Math.min(L.w - 1, x))]];
    const hit = this.chunks.get(key + ',' + f) || this.chunks.get(key + ',0'); if (hit && (!hit.moves || this.chunks.has(key + ',' + f))) return hit.c;
    const c = document.createElement('canvas'); c.width = c.height = CN * LT; const g = c.getContext('2d'), X = cx * CN, Y = cy * CN; let ok = true;
    const pic = id => { const s = PACK.by.get(id), im = s && sheet(s.sheet); if (!im?.complete || !im.naturalWidth) { ok = false; return null; } return [s, im]; };
    const tile = (id, px, py, i, j) => { const p = pic('floor-' + id); if (!p) return; const [s, im] = p; if (s.c > 1) moves = true; g.drawImage(im, s.x + (f % (s.c || 1)) * 144 + ((i % 3 + 3) % 3) * LT, s.y + ((j % 3 + 3) % 3) * LT, LT, LT, px, py, LT, LT); };
    for (let y = Y; y <= y1; y++) for (let x = X; x <= x1; x++) {
      const p = [at(x - 1, y - 1), at(x, y - 1), at(x, y), at(x - 1, y)].map(v => SOFT.indexOf(v)), kinds = [...new Set(p)].filter(v => v >= 0).sort((a, b) => a - b); if (!kinds.length) continue; const px = (x - X) * LT - 24, py = (y - Y) * LT - 24;
      tile(SOFT[kinds[0]], px, py, x + 1, y + 1);
      for (const k of kinds.slice(1)) { const m = p.reduce((a, v, i) => a | (v >= k ? 1 << i : 0), 0); if (m == 15) { tile(SOFT[k], px, py, x + 1, y + 1); continue; } const e = pic('edge-' + SOFT[k]); if (e) g.drawImage(e[1], e[0].x + (m % 4) * LT, e[0].y + (m >> 2) * LT, LT, LT, px, py, LT, LT); if (WET.has(SOFT[k])) moves = true; }
    }
    for (let y = Y; y < y1; y++) for (let x = X; x < x1; x++) { const v = at(x, y); if (!SOFT.includes(v)) tile(v, (x - X) * LT, (y - Y) * LT, x, y); }
    if (ok) this.dress(g, X, Y, at);
    if (ok) { this.chunks.set(key + ',' + f, {c, moves}); if (this.chunks.size > 180) this.chunks.delete(this.chunks.keys().next().value); } return c;
  }
  // deeper water away from the shore, small things on the ground, and soft patches of light
  dress(g, X, Y, at) {
    const L = this.L, n = CN + 2, wet = (x, y) => WET.has(at(x, y)), im = new ImageData(n, n); let deep = false;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = X + x - 1, b = Y + y - 1; if (!wet(a, b)) continue; let far = 4; for (let v = -3; v < 4; v++) for (let u = -3; u < 4; u++) if (!wet(a + u, b + v)) far = Math.min(far, Math.hypot(u, v)); if (far > 1.2) { deep = true; im.data.set([6, 18, 58, Math.min(105, (far - 1) * 36)], (y * n + x) * 4); } }
    if (deep) { const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(c, -LT, -LT, n * LT, n * LT); }
    for (let y = Y; y < Math.min(L.h, Y + CN); y++) for (let x = X; x < Math.min(L.w, X + CN); x++) {
      const s = SPECKS[at(x, y)]; if (!s || L.wall[y * L.w + x]) continue; let r = Math.imul(x * 7349 + y * 9151 + 77, 2654435761) >>> 0; const next = () => { r = Math.imul(r ^ r >>> 15, 2246822519) >>> 0; r = (r ^ r >>> 13) >>> 0; return r / 4294967296; };
      for (let k = Math.floor(s[0] * 2 * next() + .5); k--;) { const px = Math.floor((x - X) * LT + next() * 40 + 3), py = Math.floor((y - Y) * LT + next() * 38 + 5); g.fillStyle = s[1][Math.floor(next() * s[1].length)]; if (s[2] == 'blade') { g.fillRect(px, py - 4, 1, 5); g.fillRect(px + 2, py - 6, 1, 7); g.fillRect(px + 4, py - 3, 1, 4); } else if (s[2] == 'leaf') { g.fillRect(px, py, 3, 2); g.fillRect(px + 1, py - 1, 3, 1); } else if (s[2] == 'moss') { for (let j = 0; j < 7; j++) g.fillRect(px + Math.floor(next() * 12), py + Math.floor(next() * 8), 2, 2); } else { const w = 2 + Math.floor(next() * 3); g.fillRect(px, py, w, 2); g.fillStyle = '#00000030'; g.fillRect(px, py + 2, w, 1); } }
    }
    const t = toneMap(), ox = (X * LT) % 960, oy = (Y * LT) % 960; g.globalAlpha = .75; for (const x of [0, 960]) for (const y of [0, 960]) g.drawImage(t, x - ox, y - oy); g.globalAlpha = 1;
  }
  // walls keep the floor beside them a little darker
  corners(x0, y0, x1, y1) {
    const {g, L} = this, w = (x, y) => this.inside(x, y) && L.wall[y * L.w + x]; for (let y = Math.max(0, y0); y < Math.min(L.h, y1 + 1); y++) for (let x = Math.max(0, x0); x < Math.min(L.w, x1); x++) { if (w(x, y)) continue; const X = x * LT, Y = y * LT; if (w(x, y - 1)) for (const [h, a] of [[20, .16], [12, .16], [5, .2]]) { g.fillStyle = `rgba(6,8,22,${a})`; g.fillRect(X, Y, LT, h); } if (w(x - 1, y)) for (const [h, a] of [[14, .14], [6, .16]]) { g.fillStyle = `rgba(6,8,22,${a})`; g.fillRect(X, Y, h, LT); } if (w(x + 1, y)) { g.fillStyle = 'rgba(6,8,22,.12)'; g.fillRect(X + LT - 6, Y, 6, LT); } }
  }
  // one drawable per wall, piece of scenery and person, sorted by where it touches the ground
  draw(now = 0) {
    const {g, vw, vh, dpr, L} = this; if (!vw || this.cv.hidden) return; const t = performance.now(), dt = Math.min(.06, (t - this.zt) / 1000); this.zt = t; this.dirty = false; this.tick(dt); this.hits = [];
    const follow = this.rt.get(this.pickId); if (follow?.go && follow.lead && !this.ptr.size) { const mx = vw * .3 / this.z, pb = (this.padB || 0) / this.z, my = (vh / this.z - pb) * .28, px = (follow.x + .5) * LT, py = (follow.y + .5) * LT, off = (this.padR || 0) / 2 / this.z; this.cx = Math.max(px - mx + off, Math.min(px + mx + off, this.cx)); this.cy = Math.max(py - my + pb / 2, Math.min(py + my + pb / 2, this.cy)); this.clamp(); }
    const z = this.z; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0c151b'; g.fillRect(0, 0, this.cv.width, this.cv.height); if (!L || !PACK.items.length) return;
    const k = z * dpr, ox = Math.round((vw / 2 - this.cx * z) * dpr), oy = Math.round((vh / 2 - this.cy * z) * dpr), [x0, y0] = this.tileAt(0, 0).map(Math.floor), [x1, y1] = this.tileAt(vw, vh).map(Math.ceil), pulse = this.still.matches ? 0 : Math.floor(t / 170), wave = (pulse >> 1) % 4;
    g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'medium';
    g.save(); g.beginPath(); g.rect(ox, oy, L.w * LT * k, L.h * LT * k); g.clip();
    for (let b = Math.max(0, Math.floor(y0 / CN)); b * CN < Math.min(L.h, y1); b++) for (let a = Math.max(0, Math.floor(x0 / CN)); a * CN < Math.min(L.w, x1); a++) { const X = Math.round(ox + a * CN * LT * k), Y = Math.round(oy + b * CN * LT * k); g.drawImage(this.chunk(a, b, wave), X, Y, Math.round(ox + (a + 1) * CN * LT * k) - X, Math.round(oy + (b + 1) * CN * LT * k) - Y); }
    g.setTransform(k, 0, 0, k, ox, oy);
    this.corners(x0, y0, x1, y1);
    if (this.grid || this.build) { g.strokeStyle = '#00000038'; g.lineWidth = 1 / k; g.beginPath(); for (let x = Math.max(0, x0); x <= Math.min(L.w, x1); x++) { g.moveTo(x * LT, Math.max(0, y0) * LT); g.lineTo(x * LT, Math.min(L.h, y1) * LT); } for (let y = Math.max(0, y0); y <= Math.min(L.h, y1); y++) { g.moveTo(Math.max(0, x0) * LT, y * LT); g.lineTo(Math.min(L.w, x1) * LT, y * LT); } g.stroke(); }
    const list = [], flat = [], put = d => { const im = sheet(d.s.sheet); if (im.naturalWidth) g.drawImage(im, d.s.x + d.col * d.s.w, d.s.y + (d.row || 0) * d.s.h, d.s.w, d.s.h, d.x, d.y, d.s.w, d.s.h); };
    L.things.forEach((o, i) => { const s = PACK.by.get(o.id); if (!s) return; const [a, b] = s.t || [1, 1], ex = this.held('things', i) || [o.x, o.y], x = (ex[0] + a / 2) * LT - s.ax, y = (ex[1] + b / 2) * LT - s.ay; if (x > x1 * LT || y > y1 * LT || x + s.w < x0 * LT || y + s.h < y0 * LT) return; (s.f ? flat : list).push({s, x: Math.round(x), y: Math.round(y), key: (ex[1] + b / 2) * LT, col: pulse % (s.c || 1), i, tall: s.h > 60}); });
    for (let y = Math.max(0, y0); y < Math.min(L.h, y1 + 2); y++) for (let x = Math.max(0, x0); x < Math.min(L.w, x1); x++) { const w = L.wall[y * L.w + x]; if (!w) continue; const s = PACK.by.get('wall-' + L.wp[w - 1]), on = (a, b) => this.inside(a, b) && L.wall[b * L.w + a]; if (s) { const m = (on(x, y - 1) ? 1 : 0) | (on(x + 1, y) ? 2 : 0) | (on(x, y + 1) ? 4 : 0) | (on(x - 1, y) ? 8 : 0); list.push({s, x: x * LT, y: (y - 1) * LT, key: (y + 1) * LT - 1, col: m % 4, row: m >> 2}); } }
    L.on.forEach((o, i) => { let s = PACK.by.get(o.id), a = 1; if (!s) return; const at = this.held('on', i); if (at) o = {...o, x: at[0], y: at[1]}; if (o.open) { const n = PACK.by.get(o.id + '-open'); if (n) s = n; else a = .3; } list.push({s, x: o.x * LT, y: (o.y - 1) * LT, key: (o.y + 1) * LT - .5, col: pulse % (s.c || 1), a, back: a < 1}); });
    flat.sort((a, b) => a.key - b.key).forEach(put);
    if (this.trail) { g.fillStyle = '#ffffff40'; for (const [x, y] of this.trail) g.fillRect(x * LT + 17, y * LT + 17, 14, 14); }
    for (const e of L.exits) if (!this.safe || this.seenAt(e.x, e.y)) { const p = PACK.by.get('fx-square-yellow'); if (p) { g.globalAlpha = .55 + .25 * Math.sin(t / 400); put({s: p, x: e.x * LT, y: e.y * LT, col: 0}); g.globalAlpha = 1; } }
    if (this.build && this.doc.start) { const p = PACK.by.get('fx-square-green'); if (p) put({s: p, x: this.doc.start[0] * LT, y: this.doc.start[1] * LT, col: 0}); }
    const pc = []; for (const [id, r] of this.rt) { const o = this.info(r.d), s = o.s; if (!s) continue; if (this.safe && (r.d.hidden || (!o.pc && !this.seenAt(Math.round(r.x), Math.round(r.y))))) continue; const dr = this.held('tokens', id) || [r.x, r.y], X = (dr[0] + .5) * LT, Y = (dr[1] + .72) * LT; const d = {s, x: Math.round(X - s.ax), y: Math.round(Y - s.ay), key: Y, row: o.down ? 0 : r.dir, col: o.down ? 7 : r.atk > 0 ? 4 + Math.min(2, Math.floor((.42 - r.atk) / .14)) : r.go ? Math.floor(r.t) % 4 : 0, id, o, X, Y, a: r.d.hidden ? .5 : 1, person: 1}; list.push(d); if (o.pc) pc.push(d); }
    const mine = list.find(d => d.person && d.id == this.pickId);
    if (mine) { const s = PACK.by.get('fx-ring-' + (mine.o.pc ? 'blue' : 'yellow')); if (s) put({s, x: mine.X - s.ax, y: mine.Y - s.ay, col: pulse % (s.c || 1)}); }
    for (const d of list.sort((a, b) => a.key - b.key)) {
      let a = d.a ?? 1; if (d.tall && !this.build && pc.some(p => d.key > p.key && p.X > d.x + 6 && p.X < d.x + d.s.w - 6 && p.Y - 20 > d.y && p.Y - 20 < d.y + d.s.h - 8)) a = .45;
      if (d.back) { g.fillStyle = '#0b0d12'; g.fillRect(d.x + 8, d.y + 54, 32, 42); } g.globalAlpha = a; put(d); g.globalAlpha = 1;
    }
    for (const f of this.fx) { const s = PACK.by.get(f.id); if (!s || f.t < 0) continue; g.save(); g.translate(f.x * LT, f.y * LT); if (f.flip) g.scale(-1, 1); put({s, x: -s.ax, y: -s.ay, col: Math.min((s.c || 1) - 1, Math.floor(f.t / .085))}); g.restore(); }
    const [, tint, deep] = LIGHT[this.doc.light] || LIGHT.day; if (tint && !(this.build && this.bright)) this.lamps(tint, deep, list, pc, ox, oy, k, t);
    const wx = PACK.by.get(this.doc.weather), wi = wx && sheet(wx.sheet); if (wi?.naturalWidth && !this.still.matches && !this.build) { const f = Math.floor(t / 90) % (wx.c || 1); g.setTransform(dpr * 1.5, 0, 0, dpr * 1.5, 0, 0); for (let y = 0; y < vh / 1.5; y += 96) for (let x = 0; x < vw / 1.5; x += 96) g.drawImage(wi, wx.x + f * 96, wx.y, 96, 96, x, y, 96, 96); this.dirty = true; }
    if (this.doc.fog) this.fog(ox, oy, k);
    g.restore(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false; g.textAlign = 'center'; g.textBaseline = 'middle';
    // clickable areas, names and markers, at screen size
    const S2 = (x, y) => [(ox / dpr) + x * z, (oy / dpr) + y * z], hot = (type, id, x, y, w, h) => { const [a, b] = S2(x, y); this.hits.push({type, item: {id}, x: a, y: b, w: w * z, h: h * z}); };
    if (this.build) for (const d of [...flat, ...list]) if (d.i != null) { const b = d.s.bb || [0, 0, d.s.w, d.s.h]; hot('things', d.i, d.x + b[0], d.y + b[1], b[2] - b[0], b[3] - b[1]); } else;
    else L.things.forEach((o, i) => { if ((o.say || (o.secret && !this.safe)) && (!this.safe || this.seenAt(Math.floor(o.x), Math.floor(o.y)))) { const s = PACK.by.get(o.id), [a, b] = s?.t || [1, 1]; hot('things', i, o.x * LT, o.y * LT, a * LT, b * LT); const [x, y] = S2((o.x + a / 2) * LT, o.y * LT); this.text('?', x, y, '600 20px "Pixelify Sans", system-ui', '#8fe3ee'); } });
    L.on.forEach((o, i) => { if (this.build || isDoor(o.id)) hot('on', i, o.x * LT + 2, o.y * LT - 4, 44, 50); });
    for (const [i, e] of L.exits.entries()) { if (this.safe && !this.seenAt(e.x, e.y)) continue; hot('exits', i, e.x * LT, e.y * LT, LT, LT); if (z > .55) { const [x, y] = S2((e.x + .5) * LT, (e.y + 1.15) * LT); this.text(this.on.exitName(e), x, y, '700 13px "Atkinson Hyperlegible", system-ui', '#ffe58a'); } }
    for (const d of list.filter(d => d.person)) {
      const b = d.s.bb || [0, 0, d.s.w, d.s.h]; hot('tokens', d.id, d.x + b[0], d.y + b[1], b[2] - b[0], b[3] - b[1]); const [x, y] = S2(d.X, d.y + b[1]), [, fy] = S2(0, d.Y + 12);
      if (d.o.max && (d.o.pc || !this.safe) && (d.o.hp < d.o.max || d.id == this.pickId)) { const w = Math.max(26, 34 * z); g.fillStyle = '#0c151b'; g.fillRect(x - w / 2 - 2, y - 11, w + 4, 8); const p = Math.max(0, d.o.hp / d.o.max); g.fillStyle = p > .5 ? '#5fb865' : p > .25 ? '#e0a63a' : '#d9513c'; g.fillRect(x - w / 2, y - 9, w * p, 4); }
      (d.o.conds || []).slice(0, 4).forEach((c, i, a) => { const s = PACK.by.get('fx-status-' + c.toLowerCase()), im = s && sheet(s.sheet); if (im?.naturalWidth) g.drawImage(im, s.x, s.y, 32, 32, x - a.length * 9 + i * 18, y - 30, 18, 18); });
      if (d.o.name && (z > .8 || d.id == this.pickId || this.pickHover == d.id) && (d.o.pc || d.id == this.pickId || !r0(this, d.id))) this.text(d.o.name, x, fy + 6, '700 13px "Atkinson Hyperlegible", system-ui', d.o.pc ? '#fff' : '#ffd9c9');
    }
    if (this.sel && this.build) { const h = this.hits.find(h => h.type + '/' + h.item.id == this.sel); if (h) this.ring(h.x - 3, h.y - 3, h.w + 6, h.h + 6); }
    const frame = (a, b, c, d, col) => { const [x, y] = S2(a * LT, b * LT); g.strokeStyle = '#0c151b'; g.lineWidth = 4; g.strokeRect(x, y, (c - a) * LT * z, (d - b) * LT * z); g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x, y, (c - a) * LT * z, (d - b) * LT * z); };
    if (this.box) { const [a, b, c, d] = this.box; frame(Math.min(a, c), Math.min(b, d), Math.max(a, c) + 1, Math.max(b, d) + 1, '#8fe3ee'); }
    else if (this.hover && ['paint', 'box', 'fill', 'put'].includes(this.tool)) {
      const [a, b] = this.tileAt(this.hover.x, this.hover.y).map(Math.floor), r = this.tool == 'paint' ? (this.brush - 1) / 2 : 0, s = this.tool == 'put' && PACK.by.get(this.ghost), im = s && sheet(s.sheet), [tw, th] = s?.k == 'wall-overlay' ? [1, 1] : s?.t || [1, 1];
      if (im?.naturalWidth) { const w = s.k == 'wall-overlay', p = ['person', 'animal', 'monster'].includes(s.k), [x, y] = w ? S2(a * LT, (b - 1) * LT) : S2((a + tw / 2) * LT - s.ax, (b + (p ? .72 : th / 2)) * LT - s.ay); g.globalAlpha = .7; g.drawImage(im, s.x, s.y, s.w, s.h, x, y, s.w * z, s.h * z); g.globalAlpha = 1; }
      frame(a - r, b - r, a + r + tw, b + r + th, '#fff');
    }
  }
  seenAt(x, y) { return !this.doc.fog || (this.inside(x, y) && this.L.seen[y * this.L.w + x]); }
  lamps(tint, deep, list, pc, ox, oy, k, t) {
    const c = this.shade, q = c.getContext('2d'), d = 5, W = Math.ceil(this.cv.width / d), H = Math.ceil(this.cv.height / d); if (c.width != W || c.height != H) { c.width = W; c.height = H; }
    q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, W, H); q.globalAlpha = this.safe || deep < .8 ? deep : .68; q.fillStyle = tint; q.fillRect(0, 0, W, H); q.globalAlpha = 1; q.globalCompositeOperation = 'destination-out';
    const lamp = (x, y, r) => { x = (x * k + ox) / d; y = (y * k + oy) / d; r = r * k / d; if (x < -r || y < -r || x > W + r || y > H + r) return; const e = q.createRadialGradient(x, y, 0, x, y, r); e.addColorStop(0, 'rgba(0,0,0,.95)'); e.addColorStop(.5, 'rgba(0,0,0,.55)'); e.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = e; q.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const p of pc) lamp(p.X, p.Y - 20, 150); for (const l of list) { const r = LIGHTS[l.s.id]; if (r) lamp(l.x + l.s.w / 2, l.y + l.s.h * (l.s.k == 'wall-overlay' ? .7 : .6), r + (this.still.matches ? 0 : Math.sin(t / 130 + l.x) * 4)); }
    this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.imageSmoothingEnabled = true; this.g.drawImage(c, 0, 0, W * d, H * d);
    // and the colour of the flame itself
    const G = this.g; G.globalCompositeOperation = 'lighter'; for (const l of list) { const r = LIGHTS[l.s.id]; if (!r) continue; const x = (l.x + l.s.w / 2) * k + ox, y = (l.y + l.s.h * (l.s.k == 'wall-overlay' ? .7 : .6)) * k + oy, R = r * k * 1.05; if (x < -R || y < -R || x > this.cv.width + R || y > this.cv.height + R) continue; const [a, b, c2] = GLOW[l.s.id] ? [255, 138, 46] : [60, 190, 255], e = G.createRadialGradient(x, y, 0, x, y, R); e.addColorStop(0, `rgba(${a},${b},${c2},.30)`); e.addColorStop(.4, `rgba(${a},${b},${c2},.13)`); e.addColorStop(1, `rgba(${a},${b},${c2},0)`); G.fillStyle = e; G.fillRect(x - R, y - R, R * 2, R * 2); } G.globalCompositeOperation = 'source-over';
  }
  fog(ox, oy, k) {
    const {w, h, seen} = this.L, c = this.mask; if (c.width != w + 2 || c.height != h + 2) { c.width = w + 2; c.height = h + 2; this.fogDirty = true; }
    if (this.fogDirty) { const q = c.getContext('2d'), im = q.createImageData(w + 2, h + 2); for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) { const a = Math.min(w - 1, Math.max(0, x - 1)), b = Math.min(h - 1, Math.max(0, y - 1)), i = (y * (w + 2) + x) * 4; im.data[i] = 8; im.data[i + 1] = 12; im.data[i + 2] = 18; im.data[i + 3] = seen[b * w + a] ? 0 : 255; } q.putImageData(im, 0, 0); this.fogDirty = false; }
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = this.safe ? 1 : .5; g.imageSmoothingEnabled = true; g.drawImage(c, ox - LT * k, oy - LT * k, (w + 2) * LT * k, (h + 2) * LT * k); g.globalAlpha = 1;
  }
  centre(id) { const r = this.rt.get(id); if (r) this.goTo(r.x + .5, r.y + .5, Math.max(1.2, Math.min(2, this.z))); }
}
// walk-on townsfolk keep their names to themselves until picked
const r0 = (v, id) => { const t = v.rt.get(id)?.d; return t && !t.char; };


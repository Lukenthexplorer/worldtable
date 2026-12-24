// Draws whole maps: ground with natural edges, paths, buildings without roofs and rooms with furniture that suits them.
// The starter maps (tools/maps.js) and "New map" in the app are both made with this.
const EDGY = new Set(['water', 'water-jungle', 'water-toxic', 'water-ice', 'water-deep', 'ether', 'lava', 'void']);
class Draft {
  constructor(w, h, base, seed = 1) { const n = w * h; Object.assign(this, {w, h, n, seed, s: seed * 7919 + 13, F: Array(n).fill(base), W: Array(n).fill(''), on: [], things: [], folk: [], exits: [], full: new Uint8Array(n), kept: new Uint8Array(n), start: [w >> 1, h >> 1]}); }
  rnd() { let t = this.s += 0x6d2b79f5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  int(a, b) { return a + Math.floor(this.rnd() * (b - a + 1)); }
  pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  dice(x, y) { let t = Math.imul(x * 374761 + y * 668265 + this.seed * 9781, 1274126177); t ^= t >>> 13; t = Math.imul(t, 1103515245); return ((t ^ t >>> 16) >>> 0) / 4294967296; }
  noise(x, y) { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = t => t * t * (3 - 2 * t), m = (p, q, t) => p + (q - p) * t; return m(m(this.dice(a, b), this.dice(a + 1, b), f(u)), m(this.dice(a, b + 1), this.dice(a + 1, b + 1), f(u)), f(v)); }
  has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  i(x, y) { return y * this.w + x; }
  floor(x, y) { return this.has(x, y) ? this.F[this.i(x, y)] : ''; }
  wall(x, y) { return this.has(x, y) ? this.W[this.i(x, y)] : ''; }
  door(x, y) { return this.on.find(o => o.x == x && o.y == y && /door|gate|portcullis/.test(o.id)); }
  open(x, y) { return this.has(x, y) && !this.full[this.i(x, y)] && !EDGY.has(this.floor(x, y)) && (!this.wall(x, y) || !!this.door(x, y)); }
  /* ground */
  each(f) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) f(x, y); return this; }
  lay(floor, test) { return this.each((x, y) => { if (test(x, y)) this.F[this.i(x, y)] = floor; }); }
  rect(floor, x, y, w, h) { return this.lay(floor, (a, b) => a >= x && b >= y && a < x + w && b < y + h); }
  blob(floor, cx, cy, rx, ry, rough = .35, on) { return this.lay(floor, (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry) + (this.noise(x / 2.7, y / 2.7) - .5) * rough * 2 < 1 && (!on || on.includes(this.floor(x, y)))); }
  patches(floor, on, amount = .3, size = 5) { return this.lay(floor, (x, y) => on.includes(this.floor(x, y)) && this.noise(x / size + 40, y / size + 90) < amount); }
  path(floor, pts, width, sway = 1.2, keep = []) {
    for (let k = 0; k < pts.length - 1; k++) { const [a, b, c, d] = [pts[k - 1] || pts[k], pts[k], pts[k + 1], pts[k + 2] || pts[k + 1]], far = Math.hypot(c[0] - b[0], c[1] - b[1]) * 3; for (let j = 0; j <= far; j++) { const t = j / far, q = i => .5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3); const x = q(0) + (this.noise(q(1) / 4, k) - .5) * sway, y = q(1) + (this.noise(q(0) / 4, k + 9) - .5) * sway, r = width / 2; for (let v = Math.floor(y - r); v <= y + r; v++) for (let u = Math.floor(x - r); u <= x + r; u++) if (this.has(u, v) && Math.hypot(u - x, v - y) <= r + .05 && !keep.includes(this.floor(u, v))) this.F[this.i(u, v)] = floor; } } return this;
  }
  /* walls */
  line(wall, x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.has(x, y)) this.W[this.i(x, y)] = wall; return this; }
  // x, y, w, h count the walls; the inside starts one square in
  room(x, y, w, h, floor, wall) { this.rect(floor, x, y, w, h); this.line(wall, x, y, x + w - 1, y).line(wall, x, y + h - 1, x + w - 1, y + h - 1).line(wall, x, y, x, y + h - 1).line(wall, x + w - 1, y, x + w - 1, y + h - 1); return this; }
  gap(x, y, w = 1, h = 1) { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { this.W[this.i(a, b)] = ''; this.keep(a - 1, b - 1, 3, 3); } return this; }
  gate(x, y, id = 'on-wall-door-wood', o = {}) { this.on = this.on.filter(d => d.x != x || d.y != y); this.on.push({x, y, id, ...o}); this.keep(x, y - 1, 1, 3); return this; }
  deco(x, y, id) { if (this.wall(x, y) && !this.wall(x, y + 1) && !this.on.some(o => o.x == x && o.y == y)) this.on.push({x, y, id}); return this; }
  keep(x, y, w = 1, h = 1) { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if (this.has(a, b)) this.kept[this.i(a, b)] = 1; return this; }
  /* things */
  size(id) { const s = PACK.by.get(id); if (!s) throw Error('no sprite ' + id); return [...(s.t || [1, 1]), !!s.b, !!s.f]; }
  // room for it, and nobody gets walled in by it
  fits(id, x, y, wet) {
    const [w, h, solid, flat] = this.size(id); for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if (!this.has(a, b) || this.wall(a, b) || this.full[this.i(a, b)] || EDGY.has(this.floor(a, b)) != !!wet || (!flat && this.kept[this.i(a, b)])) return false;
    if (!solid || wet) return true; const ring = []; for (let a = x - 1; a <= x + w; a++) ring.push([a, y - 1]); for (let b = y; b < y + h; b++) ring.push([x + w, b]); for (let a = x + w; a >= x - 1; a--) ring.push([a, y + h]); for (let b = y + h - 1; b >= y; b--) ring.push([x - 1, b]);
    const o = ring.map(([a, b]) => this.open(a, b)), corner = ring.map(([a, b]) => (a < x || a >= x + w) && (b < y || b >= y + h)); if (o.every(v => v)) return true; let runs = 0; for (let i = 0; i < o.length; i++) if (o[i] && !o[(i + o.length - 1) % o.length]) { let k = i, real = false; while (o[k % o.length] && k < i + o.length) { if (!corner[k % o.length]) real = true; k++; } if (real) runs++; } return runs < 2;
  }
  put(id, x, y, more = {}) { const [w, h, solid] = this.size(id); this.things.push({id, x, y, ...more}); for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if (this.has(a, b)) { if (solid) this.full[this.i(a, b)] = 1; this.kept[this.i(a, b)] = 1; } return this; }
  try(id, x, y, more, wet) { if (!this.fits(id, x, y, wet)) return false; this.put(id, x, y, more); return true; }
  house(id, x, y, more) { const [w, h] = this.size(id); this.put(id, x, y, more).keep(x - 1, y - 2, w + 2, h + 4); return this; }
  // things that grow or lie around: ids with weights, how thick, and where
  strew(ids, thick, test, wet) { const l = Object.entries(ids).flatMap(([k, n]) => Array(n).fill(k)); return this.each((x, y) => { if (this.rnd() < thick && test(x, y)) this.try(this.pick(l), x, y, undefined, wet); }); }
  who(sprite, x, y, walk = true, more = {}) { for (let r = 0; r < 4; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (this.open(x + a, y + b) && !this.wall(x + a, y + b) && !this.folk.some(f => f.x == x + a && f.y == y + b)) { this.folk.push({sprite, x: x + a, y: y + b, dir: 0, walk, ...more}); return this; } return this; }
  /* furniture. x, y, w, h are the inside of the room */
  furnish(theme, x, y, w, h) {
    const T = ROOMS[theme], doorX = a => !!this.door(a, y - 1) || !this.wall(a, y - 1), last = y + h - 1; if (T.floor) this.lay(T.floor, (a, b) => a >= x && b >= y && a < x + w && b <= last && this.noise(a / 2 + 7, b / 2) < (T.much ?? 1.1));
    for (let a = x; a < x + w; a++) if (this.wall(a, y - 1) && !this.wall(a, y) && !doorX(a)) { const v = (a - x) % 3; if (T.wall && v == 1) this.deco(a, y - 1, this.pick(T.wall)); }
    if (T.lamp) for (let a = x; a < x + w; a += 4) this.deco(a, y - 1, T.lamp);
    const row = [...(T.must || [])]; for (const id of row) { const at = [...Array(w).keys()].map(k => x + k).sort((p, q) => Math.abs(p - x - w / 2) - Math.abs(q - x - w / 2)); at.find(a => a + this.size(id)[0] <= x + w && this.try(id, a, y)); }
    if (T.back) for (let a = x; a < x + w;) { const id = this.pick(T.back), [iw] = this.size(id); if (a + iw <= x + w && this.rnd() < (T.packed || .75)) this.try(id, a, y); a += iw; }
    if (T.mid == 'tables') for (let b = y + 2; b < last; b += 3) for (let a = x + 1; a < x + w - 2; a += 4) { const long = this.rnd() < .4 && a + 3 < x + w, id = long ? 'table-long' : this.pick(['table', 'table-round']); if (this.try(id, a + 1, b)) { this.try(this.pick(['chair', 'stool']), a, b); this.try(this.pick(['chair', 'stool']), a + (long ? 3 : 2), b); } }
    if (T.mid == 'pillars') for (let b = y + 1; b < last; b += 3) for (const a of new Set([x + 1, x + w - 2])) this.try(T.pillar, a, b);
    if (T.mid == 'pews') for (let b = y + 3; b < last; b += 2) for (let a = x + 1; a < x + w - 1; a++) if (Math.abs(a - (x + (w - 1) / 2)) > .8) this.try('bench', a, b);
    if (T.mid && PACK.by.get(T.mid)) { const [iw, ih] = this.size(T.mid); this.try(T.mid, x + Math.round((w - iw) / 2), y + Math.round((h - ih) / 2)); }
    if (T.rug && w > 3 && h > 2) this.try(this.pick(T.rug), x + ((w - 2) >> 1), y + (h >> 1));
    if (T.side) for (let b = y + 1; b < last; b++) for (const [a, o] of [[x, x - 1], [x + w - 1, x + w]]) if (this.wall(o, b) && this.rnd() < (T.lined || .4)) this.try(this.pick(T.side), a, b);
    if (T.loose) for (let k = Math.ceil(w * h / 14); k--;) this.try(this.pick(T.loose), this.int(x, x + w - 1), this.int(y, last - 1)); return this;
  }
  // can everything be reached from where the group arrives?
  lost() { const seen = new Uint8Array(this.n), q = [this.start]; seen[this.i(...this.start)] = 1; while (q.length) { const [x, y] = q.pop(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.open(x + u, y + v) && !seen[this.i(x + u, y + v)]) { seen[this.i(x + u, y + v)] = 1; q.push([x + u, y + v]); } } const out = []; this.each((x, y) => { if (this.open(x, y) && !seen[this.i(x, y)]) out.push([x, y]); }); return out; }
  doc() { const fp = [], wp = [], at = (l, v) => { const i = l.indexOf(v); return i < 0 ? l.push(v) - 1 : i; }; return {w: this.w, h: this.h, floor: enc(this.F.map(v => at(fp, v))), wall: enc(this.W.map(v => v ? at(wp, v) + 1 : 0)), fp, wp, on: this.on, things: this.things, exits: this.exits, start: this.start}; }
}
// must: always there, in the middle of the back wall. back: along it. side: along the left and right. loose: anywhere.
const ROOMS = {
  tavern: {must: ['fireplace', 'bar'], back: ['barrel', 'barrels', 'shelf-goods', 'cabinet'], mid: 'tables', side: ['barrel', 'plant-pot', 'bench'], wall: ['on-wall-painting', 'on-wall-trophy', 'on-wall-shelf', 'on-wall-window-lit']},
  kitchen: {must: ['stove', 'kitchen'], back: ['shelf-goods', 'cabinet', 'barrel-water'], mid: 'table', side: ['sack', 'basket', 'crate', 'barrel'], wall: ['on-wall-shelf']},
  bedroom: {must: ['bed-blue'], back: ['wardrobe', 'candles', 'mirror', 'cabinet'], rug: ['rug-red', 'rug-blue', 'rug-green'], side: ['chest', 'desk', 'plant-pot'], wall: ['on-wall-window-lit', 'on-wall-painting'], lined: .3},
  dorm: {back: ['bunk', 'bunk', 'chest'], packed: .9, rug: ['rug-green'], side: ['bunk', 'chest'], wall: ['on-wall-window-lit']},
  store: {back: ['crates', 'barrels', 'shelf-goods', 'crate'], side: ['barrel', 'crate', 'sack', 'crates'], loose: ['crate', 'sack', 'barrel', 'pot'], packed: .9, lined: .6},
  smithy: {must: ['forge'], back: ['weapon-rack', 'armor-stand', 'workbench', 'grindstone'], mid: 'anvil', side: ['barrel-water', 'weapon-rack', 'crate'], wall: ['on-wall-shelf']},
  chapel: {must: ['altar'], back: ['candles', 'urn'], mid: 'pews', side: ['candles', 'plant-pot'], wall: ['on-wall-window-stained'], lined: .15},
  study: {must: ['desk'], back: ['bookshelf', 'bookshelf-dark', 'cabinet', 'globe'], mid: 'table-round', side: ['bookshelf', 'telescope', 'candles'], wall: ['on-wall-map', 'on-wall-painting', 'on-wall-clock'], packed: .9},
  lab: {must: ['alchemy', 'research-bench'], back: ['shelf-potions', 'bookshelf-dark'], mid: 'cauldron', side: ['shelf-potions', 'crate-ether', 'urn'], wall: ['on-wall-shelf']},
  cell: {must: ['straw-bed'], side: ['bucket'], loose: ['bones'], wall: ['on-wall-chains', 'on-wall-window-barred'], lined: .3},
  oldcell: {side: ['skeleton-remains', 'bucket'], loose: ['bones', 'cobweb', 'skulls'], wall: ['on-wall-chains'], floor: 'dungeon-blood', much: .4},
  guard: {back: ['weapon-rack', 'armor-stand', 'chest-iron'], mid: 'tables', side: ['barrel', 'stool', 'crate'], wall: ['on-wall-map', 'on-wall-banner-farlands']},
  torture: {must: ['iron-maiden'], back: ['rack', 'cage', 'cage-skeleton'], mid: 'rack', side: ['cage-hanging', 'stocks', 'brazier'], loose: ['bones', 'skulls'], wall: ['on-wall-chains'], floor: 'dungeon-blood', much: .5},
  armory: {back: ['weapon-rack', 'armor-stand', 'weapon-rack'], side: ['weapon-rack', 'crate', 'barrel-powder'], loose: ['target', 'dummy'], packed: .9, lined: .5},
  crypt: {must: ['sarcophagus'], back: ['coffin', 'urn', 'candles', 'coffin-open'], side: ['coffin', 'urn', 'skulls'], loose: ['bones', 'cobweb', 'skeleton-remains']},
  temple: {must: ['altar-blood'], back: ['brazier', 'urn'], mid: 'pillars', pillar: 'pillar-temple', side: ['statue-temple', 'urn'], loose: ['gold-pile', 'bones'], lined: .3},
  hoard: {must: ['chest-gold'], back: ['gold-pile', 'chest', 'urn', 'chest-iron'], side: ['gold-pile', 'urn'], loose: ['gold-pile', 'item-gem-ruby', 'item-coins-gold', 'item-goblet'], packed: .8},
  shrine: {must: ['statue-temple'], back: ['brazier', 'candles'], rug: ['rug-red'], side: ['urn', 'candles']},
  cave: {back: ['stalagmite', 'rock', 'rock-moss'], side: ['stalagmite', 'mushroom-glow', 'rock'], loose: ['bones', 'mushroom-red', 'rock', 'cobweb'], packed: .4},
  dig: {back: ['ore-iron', 'ore-ether', 'mine-support', 'ore-coal'], side: ['ore-ether', 'wood-pile', 'crate', 'lamp-oil'], loose: ['mine-cart-ore', 'item-pick', 'rock', 'crates'], packed: .7},
  hall: {must: ['throne'], back: ['brazier', 'statue-knight'], mid: 'pillars', pillar: 'pillar-stone', rug: ['rug-red'], wall: ['on-wall-banner-red']},
  bare: {loose: ['bones', 'pot', 'cobweb', 'rock'], side: ['barrel', 'pot'], lined: .15}
};

/* ---------- maps made on the spot ---------- */
const INSIDE = {
  dungeon: ['Stone dungeon', 'slabs-dark', 'stone', 'void', 'on-wall-door-wood', 'on-wall-torch', ['guard', 'crypt', 'store', 'armory', 'hoard', 'torture', 'lab', 'bare', 'shrine'], 'skeleton'],
  prison: ['Prison', 'prison', 'helland', 'void', 'on-wall-door-cell', 'on-wall-torch', ['cell', 'cell', 'oldcell', 'guard', 'torture', 'store', 'dorm'], 'guard-helland'],
  mine: ['Mine', 'mine', 'mine', 'void', 'on-wall-door-iron', 'on-wall-torch-ether', ['dig', 'dig', 'cave', 'store', 'guard'], 'miner-m'],
  temple: ['Lost temple', 'sandstone', 'temple-ruin', 'jungle', 'on-wall-door-temple', 'on-wall-torch', ['shrine', 'crypt', 'hoard', 'bare', 'store'], 'lizardfolk'],
  house: ['Big house', 'wood', 'plaster', 'grass', 'on-wall-door-wood', 'on-wall-window-lit', ['tavern', 'kitchen', 'bedroom', 'study', 'store', 'dorm'], 'villager-m']
};
const OUTSIDE = {
  forest: ['Forest clearing', 'grass', 'forest', 'dirt', {oak: 5, 'oak-big': 2, birch: 2, pine: 2, bush: 2}, {fern: 4, flowers: 4, bush: 2, 'mushroom-red': 1, stump: 1, log: 1, rock: 1, 'bush-berry': 1}, 'water', ['campfire', 'log', 'tent']],
  snow: ['Snowfield', 'snow', 'ice', 'gravel', {'pine-snow': 6, 'pine-small-snow': 3, 'tree-dead-snow': 1}, {'rock-snow': 2, 'snow-pile': 3, 'bush-snow': 2, 'ice-crystal': 1}, 'ice', ['campfire', 'hide-tent', 'sled']],
  jungle: ['Jungle', 'jungle', 'forest', 'dirt', {'jungle-tree': 3, palm: 3, bamboo: 2}, {fern: 6, 'jungle-flower': 3, 'mushroom-glow': 1, roots: 1, 'rock-moss': 2}, 'water-jungle', ['campfire', 'totem', 'hut']],
  desert: ['Dry road', 'sand', 'grass-dry', 'dirt', {cactus: 3, palm: 1, 'tree-dead': 1}, {'rock-sand': 4, cactus: 1, bones: 1, 'rock-big': 1}, 'water', ['campfire', 'wagon', 'tent-red']],
  village: ['Small village', 'grass', 'grass-dry', 'dirt', {oak: 4, 'tree-apple': 2, birch: 1}, {flowers: 4, bush: 2, fern: 2, 'hay-bale': 1}, 'water', ['well', 'notice-board', 'cart-hay']],
  cave: ['Natural cave', 'basalt', 'gravel', 'dirt', {stalagmite: 4, rock: 2}, {'mushroom-glow': 3, 'rock': 2, bones: 1, 'mushroom-red': 2, cobweb: 1}, 'water', ['campfire', 'bedroll', 'chest']]
};
// other floors for some of the rooms, and what creeps over all of them
const FLOORS = {dungeon: [['slabs', 'slabs-dark'], 'slabs-mossy'], prison: [['slabs-dark', 'prison'], ''], mine: [['cave', 'mine'], 'mine-crystal'], temple: [['temple-gold', 'sandstone', 'sandstone'], 'slabs-mossy'], house: [['wood-dark', 'parquet', 'tiles-tavern', 'wood-pale'], '']};
const makeSeed = () => 1 + Math.floor(Math.random() * 1e6);
// rooms side by side with doors between them, each with its own purpose
function makeInside(style, w, h, seed = makeSeed()) {
  const [, floor, wall, out, door, lamp, themes, folk] = INSIDE[style], d = new Draft(w, h, out, seed), leaves = [], halls = [], min = 5;
  // split the space with corridors until the rooms are a good size
  const split = (x, y, a, b, deep) => { const canV = a >= min * 2 + 5, canH = b >= min * 2 + 5; if ((!canV && !canH) || (deep > 1 && a * b < 64 && d.rnd() < .5)) return leaves.push([x, y, a, b]); const v = canV && (!canH || a > b * 1.1), wide = deep ? 1 : 2, L = v ? a : b, c = d.int(min, L - min - wide); halls.push(v ? [x + c, y, wide, b] : [x, y + c, a, wide]); v ? (split(x, y, c, b, deep + 1), split(x + c + wide, y, a - c - wide, b, deep + 1)) : (split(x, y, a, c, deep + 1), split(x, y + c + wide, a, b - c - wide, deep + 1)); };
  split(1, 2, w - 2, h - 3, 0); d.lay(floor, (x, y) => x > 0 && y > 1 && x < w - 1 && y < h - 1); d.line(wall, 1, 2, w - 2, h - 2);
  for (const [x, y, a, b] of halls) for (let v = y; v < y + b; v++) for (let u = x; u < x + a; u++) if (u > 1 && v > 2 && u < w - 2 && v < h - 2) { d.W[d.i(u, v)] = ''; d.keep(u, v); }
  const rooms = leaves.map(([x, y, a, b]) => [x + 1, y + 1, a - 2, b - 2]).filter(r => r[2] > 1 && r[3] > 1); for (const [x, y, a, b] of rooms) for (let v = y; v < y + b; v++) for (let u = x; u < x + a; u++) if (u > 1 && v > 2 && u < w - 2 && v < h - 2) d.W[d.i(u, v)] = '';
  // every room opens onto a corridor or a neighbour; doors go in walls that face south
  const free = (x, y) => d.has(x, y) && !d.wall(x, y) && !EDGY.has(d.floor(x, y)), hall = (x, y) => halls.some(q => x >= q[0] && y >= q[1] && x < q[0] + q[2] && y < q[1] + q[3]);
  for (const [x, y, a, b] of rooms) { const up = [], side = [], g = []; for (let u = x; u < x + a; u++) for (const v of [y - 1, y + b]) if (d.wall(u, v) && free(u, v - 1) && free(u, v + 1)) (hall(u, v - 1) || hall(u, v + 1) ? up : g).push([u, v]); for (let v = y; v < y + b - 1; v++) for (const u of [x - 1, x + a]) if (d.wall(u, v) && free(u - 1, v) && free(u + 1, v)) side.push([u, v]); const at = d.pick(up.length ? up : side.length ? side : g.length ? g : [null]); if (at) up.includes(at) || g.includes(at) ? d.gate(...at, door) : d.gap(...at); if (side.length && d.rnd() < .35) d.gap(...d.pick(side)); }
  // anything still cut off gets a way in
  const first = halls[0] ? [Math.max(2, Math.min(w - 3, halls[0][0] + (halls[0][2] >> 1))), Math.max(3, Math.min(h - 3, halls[0][1] + (halls[0][3] >> 1)))] : [rooms[0][0] + 1, rooms[0][1] + 1]; d.start = first;
  for (let k = 0; k < 40; k++) { const lost = d.lost(); if (!lost.length) break; const L = new Set(lost.map(([x, y]) => y * w + x)); let done = false; for (const [x, y] of lost.sort(() => d.rnd() - .5)) { for (const [u, v] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const a = x + u * 2, b = y + v * 2; if (d.wall(x + u, y + v) && free(a, b) && !L.has(b * w + a)) { v ? d.gate(x, y + v, door) : d.gap(x + u, y); done = true; break; } } if (done) break; } if (!done) break; }
  rooms.sort((p, q) => q[2] * q[3] - p[2] * p[3]).forEach(([x, y, a, b], k) => { if (d.rnd() < .6) d.rect(d.pick(FLOORS[style][0]), x, y, a, b); if (FLOORS[style][1]) d.lay(FLOORS[style][1], (u, v) => u >= x && v >= y && u < x + a && v < y + b && d.noise(u / 2.2, v / 2.2) < .27); const t = style == 'house' && !k ? 'tavern' : a * b > 40 && style != 'house' && !k ? {mine: 'dig', temple: 'temple', prison: 'guard'}[style] || 'hall' : themes[(k + seed) % themes.length]; d.furnish(t, x, y, a, b); if (d.rnd() < .5 && !['cell', 'hoard'].includes(t)) d.who(folk, x + (a >> 1), y + (b >> 1)); if (['cell'].includes(t) && d.rnd() < .7) d.who(d.pick(['prisoner-m', 'prisoner-f', 'prisoner-elf']), x + (a >> 1), y + (b >> 1)); });
  for (const o of halls) for (let x = o[0] + 1; x < o[0] + o[2]; x += 5) d.deco(x, o[1] - 1, lamp); d.each((x, y) => { if (hall(x, y) && !d.wall(x, y) && d.wall(x, y - 1) && x % 6 == 2) d.deco(x, y - 1, lamp); });
  d.strew({bones: 2, cobweb: 1, rock: 2, pot: 1, 'barrel': 1}, style == 'house' ? 0 : .025, (x, y) => !d.wall(x, y) && x > 1 && y > 2 && x < w - 2 && y < h - 2);
  // a way out at the bottom, onto open ground where there is any
  if (style == 'house' || style == 'temple') { const xs = []; for (let x = 3; x < w - 3; x++) if (free(x, h - 3)) xs.push(x); const x = d.pick(xs); if (x) { d.gate(x, h - 2, door); d.start = [x, h - 1]; d.keep(x - 1, h - 1, 3, 1); } }
  return d;
}
function makeOutside(style, w, h, seed = makeSeed()) {
  const [, base, second, way, trees, small, wet, camp] = OUTSIDE[style], d = new Draft(w, h, base, seed), mx = w * (.42 + d.rnd() * .16), my = h * (.42 + d.rnd() * .16), cave = style == 'cave', ring = (x, y) => Math.max(Math.abs(x - mx) / (w / 2), Math.abs(y - my) / (h / 2)); d.patches(second, [base], style == 'snow' ? .14 : .36, 6);
  if (cave) { d.each((x, y) => { const e = Math.min(x, y, w - 1 - x, h - 1 - y); if (e < 1 || (d.noise(x / 5 + 3, y / 5) < .42 - Math.min(.3, e * .02) && Math.hypot(x - mx, y - my) > 5)) d.W[d.i(x, y)] = 'cave'; }); }
  const a = [-1, h * (.25 + d.rnd() * .5)], b = [w, h * (.25 + d.rnd() * .5)], sx = Math.round(w * (.35 + d.rnd() * .3)), wetAt = d.rnd() < .5 ? .16 : .84, clear = () => { if (cave) d.each((x, y) => { if (d.floor(x, y) == way && x && y && x < w - 1 && y < h - 1) d.W[d.i(x, y)] = ''; }); };
  if (d.rnd() < .5 && !cave) d.path(wet, [[w * wetAt, -1], [w * (wetAt + .06), h * .35], [w * (wetAt - .05), h * .7], [w * wetAt, h]], 4, 2); else d.blob(wet, w * wetAt, h * (.25 + d.rnd() * .5), w * .1 + 1.5, h * .13 + 1.5);
  d.path(way, [a, [mx, my], b], 2.6, 2); d.path(way, [[mx, my], [sx, h * .8], [sx, h]], 2.6, 1.5); d.blob(way, mx, my, 4.5, 3.4, .3, [base, second, way]); clear();
  if (cave) { d.each((x, y) => { if (!x || !y || x == w - 1 || y == h - 1) d.W[d.i(x, y)] = x == sx && y == h - 1 ? '' : 'cave'; }); } d.start = [Math.min(w - 2, Math.max(1, sx)), h - 2]; if (!d.open(...d.start)) d.F[d.i(...d.start)] = way; d.keep(d.start[0] - 1, h - 3, 3, 3);
  d.each((x, y) => { if (d.floor(x, y) == way && Math.hypot(x - mx, y - my) > 3) d.keep(x, y); });
  if (style == 'village') for (const id of ['tavern', 'cottage', 'cottage-blue', 'smithy', 'cottage-thatched', 'chapel', 'barn', 'cottage-green', 'windmill', 'shop-general', 'townhouse', 'cottage']) for (let k = 0; k < 60; k++) { const [iw, ih] = d.size(id), x = d.int(2, w - iw - 2), y = d.int(3, h - ih - 3); let near = false, ok = true; for (let v = y - 2; v < y + ih + 1; v++) for (let u = x - 1; u <= x + iw; u++) if (d.full[d.i(u, v)] || d.kept[d.i(u, v)] || EDGY.has(d.floor(u, v))) ok = false; for (let u = x - 3; u < x + iw + 3; u++) for (let v = y + ih; v < y + ih + 4; v++) if (d.floor(u, v) == way) near = true; if (ok && near) { d.house(id, x, y); d.path(way, [[x + iw / 2, y + ih], [x + iw / 2, y + ih + 1]], 1.4, 0); break; } }
  camp.forEach((id, k) => { for (let r = 0; r < 12; r++) if (d.try(id, Math.round(mx + [0, -3, 2][k] + d.int(-1, 1)), Math.round(my + [0, 1, -2][k]) + (r > 5 ? d.int(-1, 1) : 0))) break; });
  d.strew(trees, style == 'village' ? .3 : .42, (x, y) => ring(x, y) > (style == 'village' ? .72 : .55) + d.noise(x / 4, y / 4) * .5 - .1 && d.floor(x, y) != way); d.strew(trees, .025, (x, y) => d.floor(x, y) != way); d.strew(small, .11, (x, y) => d.floor(x, y) != way || Math.hypot(x - mx, y - my) > 3 && d.rnd() < .1); if (/water/.test(wet) && !cave) { d.strew({'lily-pads': 1}, .06, () => true, true); d.strew({reeds: 1}, .5, (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([u, v]) => d.floor(x + u, y + v) == wet)); }
  for (const s of {forest: ['deer', 'crow', 'wolf'], snow: ['white-wolf', 'reindeer'], jungle: ['parrot', 'jaguar', 'frog'], desert: ['scorpion', 'merchant', 'pack-mule'], village: ['villager-m', 'villager-f', 'child-m', 'dog', 'farmer', 'innkeeper'], cave: ['bat', 'spider', 'bat']}[style]) d.who(s, d.int(4, w - 5), d.int(4, h - 5)); return d;
}

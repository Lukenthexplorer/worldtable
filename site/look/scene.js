// Hands the maps over to light.js: the world is drawn small and unlit on a hidden canvas, names and markers stay sharp on top.
if (Look.on) {
  const T48 = LT, main = document.querySelector('main'); main.prepend(Look.cv); document.documentElement.classList.add('lit');
  // a page or a cutscene fills the screen: nothing of the map can be seen, so nothing is drawn
  const covered = () => document.body.classList.contains('paged') || !!document.querySelector('#cut[open]');
  const plainLocal = LocalView.prototype.draw, plainWorld = MapView.prototype.draw;
  const F1 = '600 16px "Cinzel", Georgia, serif', NAME = '700 13px "Atkinson Hyperlegible", system-ui';
  const FIRE = [1, .47, .15], ICE = [.16, .66, 1], MOON = [.95, .78, .55];
  const BIG = {campfire: 14, brazier: 10, fireplace: 10, forge: 14, 'on-wall-torch': 6, 'on-wall-torch-ether': 8, 'ether-core': 16, 'ether-crystal-big': 9, 'heart-of-ice': 18, portal: 14, 'lamp-ether': 5};
  const SEETHRU = /cell|gate|portcullis/;
  // black cut-outs of sprites, laid on the ground as shadows
  const cuts = new Map(); function cut(s, col, row) { const k = s.id + col + ',' + row; let c = cuts.get(k); if (c) return c; const im = sheet(s.sheet); if (!im.naturalWidth) return null; if (cuts.size > 500) cuts.clear(); c = document.createElement('canvas'); c.width = s.w; c.height = s.h; const g = c.getContext('2d'); g.drawImage(im, s.x + col * s.w, s.y + row * s.h, s.w, s.h, 0, 0, s.w, s.h); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#04060f'; g.fillRect(0, 0, s.w, s.h); cuts.set(k, c); return c; }
  function gridOf(v) {
    const L = v.L, n = L.w * L.h, a = new Uint8Array(n * 4), b = new Uint8Array(n * 4), wall = (x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h && L.wall[y * L.w + x], doors = new Map(L.on.filter(o => isDoor(o.id)).map(o => [o.y * L.w + o.x, o]));
    // under a roof: rooms you can't reach from the map's edge without a door, and floors that only exist indoors
    const out = new Uint8Array(n), q = [], ground = i => L.fp[L.floor[i]] || '', go = (x, y) => { const i = y * L.w + x; if (x < 0 || y < 0 || x >= L.w || y >= L.h || out[i] || L.wall[i] || ground(i) == 'void') return; out[i] = 1; q.push([x, y]); };
    for (let x = 0; x < L.w; x++) { go(x, 0); go(x, L.h - 1); } for (let y = 0; y < L.h; y++) { go(0, y); go(L.w - 1, y); } while (q.length) { const [x, y] = q.pop(); go(x + 1, y); go(x - 1, y); go(x, y + 1); go(x, y - 1); }
    const HOME = /^(wood|parquet|tiles|carpet|hay|mine|cave|prison|dungeon|bones|grate|iron|runes|slabs-dark)/, first = i => L.wall[i] || ground(i) == 'void' || HOME.test(ground(i)) || !out[i] && !/grass|snow|forest|jungle/.test(ground(i)) ? 1 : 0, deep = (x, y) => { let k = 0, m = 0; for (let v = -2; v < 3; v++) for (let u = -2; u < 3; u++) if (x + u >= 0 && y + v >= 0 && x + u < L.w && y + v < L.h) { m++; const i = (y + v) * L.w + x + u; k += L.wall[i] || ground(i) == 'void' || HOME.test(ground(i)) ? 1 : 0; } return k / m > .5; };
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x, f = L.fp[L.floor[i]], w = L.wall[i], d = doors.get(i), solid = w ? d ? d.open ? 0 : SEETHRU.test(d.id) ? 105 : 255 : 255 : 0;
      const roof = first(i) || /^(dirt|gravel|mud|basalt|lichen|cobble)$/.test(f) && deep(x, y), kind = wall(x, y + 1) ? 2 : w ? 1 : 0;
      a.set([solid, kind, 0, 255], i * 4); b.set([WET.has(f) && f != 'void' && f != 'lava' && !w ? 255 : 0, roof ? 255 : 0, L.seen[i] ? 255 : 0, solid], i * 4);
    }
    return [a, b];
  }
  LocalView.prototype.draw = function (now = 0) {
    if (this.cv.id != 'lmap') return plainLocal.call(this, now);
    const {vw, vh, dpr, L, cv} = this; if (!vw || cv.hidden || covered()) return; const t = performance.now(), dt = Math.min(.06, (t - this.zt) / 1000); this.zt = t; this.dirty = false; this.tick(dt); this.eye?.(dt); this.hits = [];
    const G = cv.getContext('2d'); this.g = G; G.setTransform(1, 0, 0, 1, 0, 0); G.clearRect(0, 0, cv.width, cv.height); if (!L || !PACK.items.length) { this.lit = null; return; }
    const z = this.z, k = Math.min(1, z * dpr), left = this.cx - vw / 2 / z, top = this.cy - vh / 2 / z, sx = Math.floor(left * k) / k - 2 / k, sy = Math.floor(top * k) / k - 2 / k, SC = this.sc ||= document.createElement('canvas'), sw = Math.ceil(vw / z * k) + 6, sh = Math.ceil(vh / z * k) + 6;
    if (SC.width != sw || SC.height != sh) { SC.width = sw; SC.height = sh; } const g = this.g = SC.getContext('2d', {alpha: false}), ox = -sx * k, oy = -sy * k;
    const [x0, y0] = this.tileAt(0, 0).map(Math.floor), [x1, y1] = this.tileAt(vw, vh).map(Math.ceil), pulse = this.still.matches ? 0 : Math.floor(t / 130), wave = (Math.floor(t / 340) % 4 + 4) % 4, day = (this.doc.light || 'day') == 'day';
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#0a090c'; g.fillRect(0, 0, sw, sh); g.imageSmoothingEnabled = k < 1; g.imageSmoothingQuality = 'medium';
    for (let b = Math.max(0, Math.floor(y0 / CN)); b * CN < Math.min(L.h, y1); b++) for (let a = Math.max(0, Math.floor(x0 / CN)); a * CN < Math.min(L.w, x1); a++) { const X = Math.round(ox + a * CN * LT * k), Y = Math.round(oy + b * CN * LT * k); g.drawImage(this.chunk(a, b, wave), X, Y, Math.round(ox + (a + 1) * CN * LT * k) - X, Math.round(oy + (b + 1) * CN * LT * k) - Y); }
    g.setTransform(k, 0, 0, k, ox, oy);
    if (this.grid || this.build) { g.strokeStyle = this.build ? '#00000050' : '#0000001c'; g.lineWidth = 1 / k; g.beginPath(); for (let x = Math.max(0, x0); x <= Math.min(L.w, x1); x++) { g.moveTo(x * LT + .5, Math.max(0, y0) * LT); g.lineTo(x * LT + .5, Math.min(L.h, y1) * LT); } for (let y = Math.max(0, y0); y <= Math.min(L.h, y1); y++) { g.moveTo(Math.max(0, x0) * LT, y * LT + .5); g.lineTo(Math.min(L.w, x1) * LT, y * LT + .5); } g.stroke(); }
    const list = [], flat = [], put = d => { const im = sheet(d.s.sheet); if (im.naturalWidth) g.drawImage(im, d.s.x + d.col * d.s.w, d.s.y + (d.row || 0) * d.s.h, d.s.w, d.s.h, d.x, d.y, d.s.w, d.s.h); };
    L.things.forEach((o, i) => { const s = PACK.by.get(o.id); if (!s) return; const [a, b] = s.t || [1, 1], ex = this.held('things', i) || [o.x, o.y], x = (ex[0] + a / 2) * LT - s.ax, y = (ex[1] + b / 2) * LT - s.ay; if (x > x1 * LT + 260 || y > y1 * LT + 260 || x + s.w < x0 * LT - 260 || y + s.h < y0 * LT - 260) return; (s.f ? flat : list).push({s, x: Math.round(x), y: Math.round(y), key: (ex[1] + b / 2) * LT, col: pulse % (s.c || 1), i, tall: s.h > 60, X: (ex[0] + a / 2) * LT, Y: (ex[1] + b / 2) * LT}); });
    for (let y = Math.max(0, y0); y < Math.min(L.h, y1 + 2); y++) for (let x = Math.max(0, x0); x < Math.min(L.w, x1); x++) { const w = L.wall[y * L.w + x]; if (!w) continue; const s = PACK.by.get('wall-' + L.wp[w - 1]), on = (a, b) => this.inside(a, b) && L.wall[b * L.w + a]; if (s) { const m = (on(x, y - 1) ? 1 : 0) | (on(x + 1, y) ? 2 : 0) | (on(x, y + 1) ? 4 : 0) | (on(x - 1, y) ? 8 : 0); list.push({s, x: x * LT, y: (y - 1) * LT, key: (y + 1) * LT - 1, col: m % 4, row: m >> 2}); } }
    L.on.forEach((o, i) => { let s = PACK.by.get(o.id), a = 1; if (!s) return; const at = this.held('on', i); if (at) o = {...o, x: at[0], y: at[1]}; if (o.open) { const n = PACK.by.get(o.id + '-open'); if (n) s = n; else a = .3; } list.push({s, x: o.x * LT, y: (o.y - 1) * LT, key: (o.y + 1) * LT - .5, col: pulse % (s.c || 1), a, back: a < 1, wx: o.x, wy: o.y}); });
    flat.sort((a, b) => a.key - b.key).forEach(put);
    if (this.trail) { g.fillStyle = '#ffe9b080'; for (const [x, y] of this.trail) { g.fillRect(x * LT + 20, y * LT + 18, 8, 12); g.fillRect(x * LT + 18, y * LT + 20, 12, 8); } }
    for (const e of L.exits) if (!this.safe || this.seenAt(e.x, e.y)) { const p = PACK.by.get('fx-square-yellow'); if (p) { g.globalAlpha = .45 + .25 * Math.sin(t / 400); put({s: p, x: e.x * LT, y: e.y * LT, col: 0}); g.globalAlpha = 1; } }
    if (this.build && this.doc.start) { const p = PACK.by.get('fx-square-green'); if (p) put({s: p, x: this.doc.start[0] * LT, y: this.doc.start[1] * LT, col: 0}); }
    const pc = []; for (const [id, r] of this.rt) { const o = this.info(r.d), s = o.s; if (!s) continue; if (this.safe && (r.d.hidden || (!o.pc && !this.seenAt(Math.round(r.x), Math.round(r.y))))) continue; const dr = this.held('tokens', id) || [r.x, r.y], X = (dr[0] + .5) * LT, Y = (dr[1] + .72) * LT; const bob = !r.go && !o.down && r.atk <= 0 && !this.still.matches ? Math.round(Math.sin(t / 420 + dr[0] * 5 + dr[1]) * .6 - .4) : 0; const d = {s, x: Math.round(X - s.ax), y: Math.round(Y - s.ay) + bob, key: Y, row: o.down ? 0 : r.dir, col: o.down ? 7 : r.atk > 0 ? 4 + Math.min(2, Math.floor((.42 - r.atk) / .14)) : r.go ? Math.floor(r.t) % 4 : 0, id, o, X, Y, a: r.d.hidden ? .5 : 1, person: 1}; list.push(d); if (o.pc) pc.push(d); }
    // the lamps, for light.js. x, y is the foot of the lamp and fx, fy the flame
    const lamps = []; for (const l of list) { const r = LIGHTS[l.s.id]; if (!r) continue; const warm = GLOW[l.s.id], wall = l.wx != null, lx = wall ? l.wx + .5 : l.X / LT, ly = wall ? l.wy + 1.14 : l.Y / LT + .05; if (this.safe && !this.seenAt(Math.floor(lx), Math.floor(ly))) continue; lamps.push({x: lx, y: ly, fx: lx, fy: (l.y + l.s.h * (wall ? .68 : .45)) / LT, r: r / LT * 1.95, k: r / 130 * (/window|candles/.test(l.s.id) ? .8 : 1.15), col: warm ? FIRE : ICE, cold: !warm, flick: warm, spark: BIG[l.s.id] || 0, seen: 1}); }
    for (const p of pc) lamps.push({x: p.X / LT, y: p.Y / LT, fx: p.X / LT, fy: p.Y / LT - .35, r: day ? 2.5 : 4.4, k: day ? .05 : .2 / Math.sqrt(pc.length), col: MOON, seen: 1});
    lamps.sort((a, b) => Math.hypot(a.x - this.cx / LT, a.y - this.cy / LT) - Math.hypot(b.x - this.cx / LT, b.y - this.cy / LT)); lamps.length = Math.min(lamps.length, Look.low ? 18 : 44); this.lampsNow = lamps;
    // shadows, away from the closest lamp, or from the sun when nothing is lit nearby
    const outside = (x, y) => this.inside(x, y) && (SOFT.includes(L.fp[L.floor[y * L.w + x]]) || /cobble|dock|bridge|farm/.test(L.fp[L.floor[y * L.w + x]]));
    for (const d of list) { if (d.X == null || d.s.w > 150 || (!d.person && (d.s.h < 40 || LIGHTS[d.s.id])) || d.o?.down) continue; let best = 0, l; for (const q of lamps) { if (q.col == MOON) continue; const e = Math.hypot(q.x - d.X / LT, q.y - d.Y / LT), n = q.k * Math.max(0, 1 - e / q.r); if (n > best && e > .3) { best = n; l = q; } }
      const sun = outside(Math.floor(d.X / LT), Math.floor(d.Y / LT)) && this.doc.light != 'dark'; let vx, vy, len, al; if (l && best > (sun ? .4 : .05)) { vx = d.X / LT - l.x; vy = d.Y / LT - l.y; const n = Math.hypot(vx, vy); vx /= n; vy /= n; len = .55 + Math.min(.6, n * .14); al = Math.min(.5, best * .85); } else if (sun) { vx = .82; vy = .57; len = .5; al = day ? .30 : .22; } else continue;
      const c = cut(d.s, d.col, d.row || 0); if (!c) continue; const foot = d.person ? d.s.bb?.[3] - 3 || d.s.ay : d.s.ay + 4; g.save(); g.globalAlpha = al * (d.a ?? 1); g.translate(d.X, d.person ? d.y + foot : d.Y + 4); const px = Math.abs(vy) < .25 ? .3 : Math.abs(vy); g.transform(Math.max(.55, px), -vx * vy * .25, -vx * len, -vy * len, 0, 0); g.drawImage(c, -d.s.ax, -foot); g.restore(); }
    const mine = list.find(d => d.person && d.id == this.pickId);
    const turns = PL()?.turns || W().turns, foes = turns && !turns.calm ? new Set(turns.list.map(x => x.id)) : null; // enemies stand on a red ring while a fight lasts
    if (foes) for (const d of list) if (d.person && d !== mine && !d.o.pc && !d.o.down && foes.has(d.id)) { const s = PACK.by.get('fx-ring-red'); if (s) put({s, x: d.X - s.ax, y: d.Y - s.ay, col: 0}); }
    if (mine) { const s = PACK.by.get('fx-ring-' + (mine.o.pc ? 'blue' : 'yellow')); if (s) put({s, x: mine.X - s.ax, y: mine.Y - s.ay, col: pulse % (s.c || 1)}); }
    for (const d of list.sort((a, b) => a.key - b.key)) {
      let a = d.a ?? 1; if (d.tall && !this.build && pc.some(p => d.key > p.key && p.X > d.x + 6 && p.X < d.x + d.s.w - 6 && p.Y - 20 > d.y && p.Y - 20 < d.y + d.s.h - 8)) a = .45;
      if (d.back) { g.fillStyle = '#0b0d12'; g.fillRect(d.x + 8, d.y + 54, 32, 42); } g.globalAlpha = a; put(d); g.globalAlpha = 1;
    }
    for (const f of this.fx) { const s = PACK.by.get(f.id); if (!s || f.t < 0) continue; g.save(); g.translate(f.x * LT, f.y * LT); if (f.flip) g.scale(-1, 1); put({s, x: -s.ax, y: -s.ay, col: Math.min((s.c || 1) - 1, Math.floor(f.t / .085))}); g.restore(); }
    this.g = G; this.marks({G, flat, list}); this.pulse = pulse; this.lit = {pic: SC, sk: k, at: [sx, sy], size: [sw, sh]}; Look.want = this; Look.paint(this);
  };
  // names, health, clickable places: everything that has to stay sharp and readable
  LocalView.prototype.marks = function ({G: g, flat, list}) {
    const {L, dpr, z, vw, vh} = this, S2 = (x, y) => [(x - this.cx) * z + vw / 2, (y - this.cy) * z + vh / 2], hot = (type, id, x, y, w, h) => { const [a, b] = S2(x, y); this.hits.push({type, item: {id}, x: a, y: b, w: w * z, h: h * z}); }, tm = performance.now();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (this.build) { for (const d of [...flat, ...list]) if (d.i != null) { const b = d.s.bb || [0, 0, d.s.w, d.s.h]; hot('things', d.i, d.x + b[0], d.y + b[1], b[2] - b[0], b[3] - b[1]); } }
    else L.things.forEach((o, i) => { if ((o.say || (o.secret && !this.safe)) && (!this.safe || this.seenAt(Math.floor(o.x), Math.floor(o.y)))) { const s = PACK.by.get(o.id), [a, b] = s?.t || [1, 1]; hot('things', i, o.x * LT, o.y * LT, a * LT, b * LT); const [x, y] = S2((o.x + a / 2) * LT, o.y * LT), r = 9 + Math.sin(tm / 350 + i) * (this.still.matches ? 0 : 1); g.save(); g.translate(x, y - 4); g.rotate(Math.PI / 4); g.fillStyle = '#15110ce0'; g.fillRect(-r, -r, r * 2, r * 2); g.strokeStyle = o.secret && !o.say ? '#c69ae8' : '#e2b45c'; g.lineWidth = 1.5; g.strokeRect(-r, -r, r * 2, r * 2); g.restore(); g.font = '700 13px "Cinzel", Georgia, serif'; g.fillStyle = '#ffe6ae'; g.fillText('?', x, y - 3); } });
    L.on.forEach((o, i) => { if (this.build || isDoor(o.id)) hot('on', i, o.x * LT + 2, o.y * LT - 4, 44, 50); });
    for (const [i, e] of L.exits.entries()) { if (this.safe && !this.seenAt(e.x, e.y)) continue; hot('exits', i, e.x * LT, e.y * LT, LT, LT); if (z > .55) { const [x, y] = S2((e.x + .5) * LT, (e.y + 1.15) * LT); this.text(this.on.exitName(e), x, y, F1.replace('16', '14'), '#ffdf94', '#0d0a08', 4); } }
    const names = []; // names that would cover each other are set one under the other
    for (const d of list.filter(d => d.person)) {
      const b = d.s.bb || [0, 0, d.s.w, d.s.h]; hot('tokens', d.id, d.x + b[0], d.y + b[1], b[2] - b[0], b[3] - b[1]); const [x, y] = S2(d.X, d.y + b[1]), [, fy] = S2(0, d.Y + 12);
      if (d.o.max && (d.o.pc || !this.safe) && (d.o.hp < d.o.max || d.id == this.pickId)) { const w = Math.max(30, 38 * z); g.fillStyle = '#0b0807'; g.fillRect(x - w / 2 - 2, y - 13, w + 4, 9); g.strokeStyle = '#a88444'; g.lineWidth = 1; g.strokeRect(x - w / 2 - 1.5, y - 12.5, w + 3, 8); const p = Math.max(0, d.o.hp / d.o.max); g.fillStyle = p > .5 ? '#4f9a4e' : p > .25 ? '#d59a35' : '#c5402f'; g.fillRect(x - w / 2, y - 11, w * p, 5); g.fillStyle = '#ffffff40'; g.fillRect(x - w / 2, y - 11, w * p, 1.5); }
      (d.o.conds || []).slice(0, 4).forEach((c, i, a) => { const s = PACK.by.get('fx-status-' + c.toLowerCase()), im = s && sheet(s.sheet); if (im?.naturalWidth) g.drawImage(im, s.x, s.y, 32, 32, x - a.length * 10 + i * 20, y - 34, 20, 20); });
      if (d.o.name && (z > .8 || d.id == this.pickId) && (d.o.pc || d.id == this.pickId || !r0(this, d.id))) { g.font = NAME; const w = g.measureText(d.o.name).width / 2 + 3; let y = fy + 7; for (let i = 0; i < 6; i++) { const o = names.find(o => Math.abs(o[0] - x) < o[2] + w && Math.abs(o[1] - y) < 15); if (!o) break; y = o[1] + 15; } names.push([x, y, w]); this.text(d.o.name, x, y, NAME, d.o.pc ? '#fff3d6' : '#ffc9b4', '#0d0a08', 4); }
    }
    if (this.sel && this.build) { const h = this.hits.find(h => h.type + '/' + h.item.id == this.sel); if (h) this.ring(h.x - 3, h.y - 3, h.w + 6, h.h + 6); }
    const frame = (a, b, c, d, col) => { const [x, y] = S2(a * LT, b * LT); g.strokeStyle = '#0c151b'; g.lineWidth = 4; g.strokeRect(x, y, (c - a) * LT * z, (d - b) * LT * z); g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x, y, (c - a) * LT * z, (d - b) * LT * z); };
    if (this.box) { const [a, b, c, d] = this.box; frame(Math.min(a, c), Math.min(b, d), Math.max(a, c) + 1, Math.max(b, d) + 1, '#ffd98a'); }
    else if (this.hover && ['paint', 'box', 'fill', 'put'].includes(this.tool)) {
      const [a, b] = this.tileAt(this.hover.x, this.hover.y).map(Math.floor), r = this.tool == 'paint' ? (this.brush - 1) / 2 : 0, s = this.tool == 'put' && PACK.by.get(this.ghost), im = s && sheet(s.sheet), [tw, th] = s?.k == 'wall-overlay' ? [1, 1] : s?.t || [1, 1];
      if (im?.naturalWidth) { const w = s.k == 'wall-overlay', p = ['person', 'animal', 'monster'].includes(s.k), [x, y] = w ? S2(a * LT, (b - 1) * LT) : S2((a + tw / 2) * LT - s.ax, (b + (p ? .72 : th / 2)) * LT - s.ay); g.globalAlpha = .7; g.drawImage(im, s.x, s.y, s.w, s.h, x, y, s.w * z, s.h * z); g.globalAlpha = 1; }
      frame(a - r, b - r, a + r + tw, b + r + th, '#fff');
    }
  };
  // wear on indoor floors: cracks in stone, and frost creeping in from the walls where it is cold
  const dress = LocalView.prototype.dress, STONE = /slabs|prison|dungeon|marble|sandstone|brick|temple|mine|cave|bones/;
  LocalView.prototype.dress = function (g, X, Y, at) {
    dress.call(this, g, X, Y, at); const L = this.L, wall = (x, y) => this.inside(x, y) && L.wall[y * L.w + x], cold = /snow|blizzard/.test(this.doc.weather || '') || L.wp.some(w => /helland|ice|snow/.test(w));
    for (let y = Y; y < Math.min(L.h, Y + CN); y++) for (let x = X; x < Math.min(L.w, X + CN); x++) {
      const f = at(x, y); if (!f || wall(x, y) || SOFT.includes(f)) continue; const px = (x - X) * LT, py = (y - Y) * LT; let r = Math.imul(x * 5381 + y * 7907 + 31, 2654435761) >>> 0; const next = () => { r = Math.imul(r ^ r >>> 15, 2246822519) >>> 0; r = (r ^ r >>> 13) >>> 0; return r / 4294967296; };
      if (STONE.test(f) && next() < .13) { let u = px + 14 + next() * 20, v = py + 14 + next() * 20, a = next() * 6.3; for (let i = 0; i < 22; i++) { a += (next() - .5) * 1.1; u = Math.min(px + 46, Math.max(px + 1, u + Math.cos(a) * 1.6)); v = Math.min(py + 46, Math.max(py + 1, v + Math.sin(a) * 1.6)); g.fillStyle = '#05060cb0'; g.fillRect(u | 0, v | 0, i % 7 ? 1 : 2, 2); g.fillStyle = '#ffffff20'; g.fillRect(u | 0, (v | 0) + 2, 1, 1); } }
      if (!cold || /wood|carpet|parquet|tavern/.test(f)) continue; const N = wall(x, y - 1), W = wall(x - 1, y), E = wall(x + 1, y), S = wall(x, y + 1) || wall(x, y + 2), corner = (N || S ? 1 : 0) + (W || E ? 1 : 0); if (!corner) continue;
      for (let i = corner > 1 ? 190 : 40; i--;) { let u = next(), v = next(); if (corner < 2 && hash(Math.floor((x + u) * 2.5), Math.floor((y + v) * 2.5), 5) < .55) continue; const p = next() ** 2.2 * (corner > 1 ? .62 : .24); if (corner > 1) { u = W ? p * 1.1 : 1 - p * 1.1; v = N ? next() ** 2 * .7 : 1 - next() ** 2 * .7; } else if (N) continue; else if (S) v = 1 - p; else if (W) u = p; else u = 1 - p; const s = next() < .3 ? 3 : 2; g.fillStyle = next() < .35 ? '#e6f3ff90' : '#a9c9ea58'; g.fillRect(px + (u * 46 | 0), py + (v * 46 | 0), s, 2); }
    }
  };
  // walls, floors or explored squares changed: tell the card
  for (const f of ['setMap', 'solids', 'look', 'set']) { const was = LocalView.prototype[f]; LocalView.prototype[f] = function (...a) { this.gridOld = true; return was.apply(this, a); }; }

  /* ----- the world map ----- */
  const redraw = WorldCanvas.prototype.redraw; WorldCanvas.prototype.redraw = function (...a) { this.fresh = true; return redraw.apply(this, a); };
  MapView.prototype.draw = function (t = 0) {
    if (this.cv.id != 'map') return plainWorld.call(this, t);
    const {vw, vh, dpr, z, cv, world} = this; if (!vw || cv.hidden || covered()) return; const g = this.g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); this.hits = []; if (!world) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; g.imageSmoothingEnabled = false; const near = Math.min(1, Math.max(0, (3.2 - z) / .8)), small = vw < 600;
    const k = Math.max(Math.min(.95, z * 2.6), Math.min(2, z * .8)), glow = (x, y, r, c, a) => { const e = g.createRadialGradient(x, y, 0, x, y, r); e.addColorStop(0, c); e.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = e; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
    for (const p of [...this.places].sort((a, b) => a.y - b.y)) {
      const im = placeIcon(p.kind), [x, y] = this.toScreen(p.x, p.y), w = im.width * k, h = im.height * k; if (x < -90 || y < -90 || x > vw + 90 || y > vh + 90) continue; const sel = this.sel == 'places/' + p.id, over = this.hover && Math.abs(this.hover.x - x) < w / 2 && this.hover.y < y && this.hover.y > y - h;
      if (sel || over) glow(x, y - h * .4, Math.max(w, h) * .95, '#ffcf6b', .55); g.globalAlpha = p.hidden ? .72 : 1; g.fillStyle = '#050a1266'; g.beginPath(); g.ellipse(x + w * .08, y, w * .5, 4 * k, 0, 0, 7); g.fill(); g.drawImage(im, x - w / 2, y - h, w, h);
      if (z > .8 || sel || over) this.text(p.name, x, y + 12, '600 14px "Cinzel", Georgia, serif', p.hidden ? '#cbbfa6' : '#fff1cf', '#0d0a08', 4); g.globalAlpha = 1; this.hits.push({type: 'places', item: p, x: x - w / 2, y: y - h, w, h: h + 16}); if (sel) this.ring(x - w / 2 - 4, y - h - 4, w + 8, h + 8);
    }
    if (near) { g.save(); g.globalAlpha = near; for (const r of this.regions) { if ((r.size || 26) < 20 && z < .4 && this.sel != 'regions/' + r.id) continue; const [x, y] = this.toScreen(r.x, r.y), s = Math.max(small ? 13 : 16, Math.min(46, (r.size || 26) * (.46 + z * .5))); g.letterSpacing = Math.round(s * .2) + 'px'; g.shadowColor = '#000'; g.shadowBlur = 8; const w = this.text(r.name.toUpperCase(), x, y, `600 ${s | 0}px "Cinzel", Georgia, serif`, r.sea ? '#bfe6ee' : '#ffeec4', r.sea ? '#0a2536' : '#1a120a', Math.max(3, s * .16)); g.shadowBlur = 0; this.hits.push({type: 'regions', item: r, x: x - w / 2, y: y - s / 2, w, h: s}); if (this.sel == 'regions/' + r.id) this.ring(x - w / 2 - 6, y - s / 2 - 4, w + 12, s + 8); } g.restore(); g.letterSpacing = '0px'; }
    for (const r of this.routes) { if (r.pts.length < 2) continue; const P = r.pts.map(([a, b]) => this.toScreen(a, b)); g.lineCap = 'round'; for (const [c, w, d] of [['#0b0807b0', 7, []], [r.color, 3.5, [2, 9]]]) { g.setLineDash(d); g.lineDashOffset = this.still.matches ? 0 : -t / 60; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); P.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [a, b] = P[i - 1]; g.quadraticCurveTo((a + x) / 2 + (b - y) * .14, (b + y) / 2 + (x - a) * .14, x, y); }); g.stroke(); } g.setLineDash([]); P.forEach(([x, y], i) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = '#0b0807'; g.fillRect(-7, -7, 14, 14); g.fillStyle = r.color; g.fillRect(-5, -5, 10, 10); g.strokeStyle = '#ffe2a0'; g.lineWidth = 1; g.strokeRect(-5, -5, 10, 10); g.restore(); }); }
    for (const p of [...this.groups].sort((a, b) => a.y - b.y)) {
      const [x, y] = this.toScreen(p.x, p.y), on = this.sel == 'groups/' + p.id, s = on ? 2.9 : 2.4, fr = this.still.matches ? 0 : Math.floor(t / 260 + p.x) % 4; if (x < -90 || y < -90 || x > vw + 90 || y > vh + 120) continue;
      const w = 16 * s, h = 24 * s, wave = i => this.still.matches ? 0 : Math.sin(t / 260 + i * .9) * 2; glow(x, y - h * .3, h * 1.25, p.color, on ? .75 : .45); g.fillStyle = '#05080f80'; g.beginPath(); g.ellipse(x, y, w * .75, 5, 0, 0, 7); g.fill();
      const px = x + w * .44, py = y - h * 1.5; g.fillStyle = '#1b120b'; g.fillRect(px - 1, py - 3, 5, h * 1.5 + 3); g.fillStyle = '#c79a4a'; g.fillRect(px, py - 3, 2, h * 1.5); g.fillRect(px - 1, py - 6, 4, 4); for (let i = 0; i < 13; i++) { const u = wave(i) * i / 12, H = i > 9 ? 17 - (i - 9) * 2.2 : 17; g.fillStyle = p.color; g.fillRect(px + 3 + i * 2, py + u, 2.3, H); g.fillStyle = i % 5 < 2 ? '#00000028' : '#ffffff1c'; g.fillRect(px + 3 + i * 2, py + u, 2.3, H); }
      drawPerson(g, p.sprite, fr, x - w / 2, y - h, w, h);
      g.font = F1; const tw = g.measureText(p.name).width, bx = x - tw / 2 - 14, bw = tw + 28; g.fillStyle = '#120e0be8'; g.fillRect(bx, y + 7, bw, 27); g.strokeStyle = on ? '#ffdf94' : '#9a783c'; g.lineWidth = 1.2; g.strokeRect(bx + .5, y + 7.5, bw - 1, 26); g.fillStyle = p.color; g.fillRect(bx + 3, y + 10, 4, 21); g.fillStyle = '#ffeec4'; g.fillText(p.name, x + 2, y + 21.5);
      this.hits.push({type: 'groups', item: p, x: x - Math.max(bw / 2, 22), y: y - h - 14, w: Math.max(bw, 44), h: h + 50});
    }
    if (this.tool == 'paint' && this.hover) { const [a, b] = this.tileAt(this.hover.x, this.hover.y).map(Math.floor), r = (this.brush - 1) / 2, [x, y] = this.toScreen(a - r, b - r); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x, y, this.brush * this.T * z, this.brush * this.T * z); }
    Look.want = this; Look.paint(this);
  };
  MapView.prototype.ring = function (x, y, w, h) { const g = this.g; for (const [c, o, l] of [['#0b0807', 0, 5], ['#ffd98a', 0, 2.2]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (const [a, b, u, v] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.moveTo(a + u * 12, b); g.lineTo(a, b); g.lineTo(a, b + v * 12); } g.stroke(); } };

  /* ----- every frame ----- */
  let done = 0, slow = 0, count = 0, prev = 0, lvl = 0, tries = 2; try { lvl = +sessionStorage.getItem('pace') || 0; } catch { }
  const settle = () => { lvl = Math.min(4, lvl); Look.q = [1, .8, .62, .62, .55][lvl]; Look.low = lvl > 2 ? 1 : 0; Look.calm = lvl > 3; try { sessionStorage.setItem('pace', lvl); } catch { } }; settle();
  Look.paint = v => {
    done = performance.now(); const {vw, vh, dpr, z} = v, u = v.T * z;
    const w = {vw, vh, dpr, cam: [(v.cx - vw / 2 / z) / v.T, (v.cy - vh / 2 / z) / v.T], span: [vw / u, vh / u]};
    if (v.cv.id == 'map') { const c = v.world; if (!c) return; if (c.fresh || Look.kept != c) { w.pic = c.cv; const b = new Uint8Array(c.w * c.h * 4); c.grid.forEach((t, i) => b.set([TERRAIN[t]?.water ? 255 : 0, 0, 0, 255], i * 4)); w.sea = b; c.fresh = false; Look.kept = c; } return Look.world({...w, dim: [c.w, c.h], size: [c.cv.width, c.cv.height]}); }
    const L = v.L, S = v.lit; if (!L || !S) return; if (v.gridOld || v.gridFor != L) { w.grid = gridOf(v); v.gridOld = false; v.gridFor = L; } if (S.pic) w.pic = S.pic; S.pic = null;
    const M = v.doc.light || 'day'; Look.local({...w, dim: [L.w, L.h], sk: S.sk, at: S.at, size: S.size, mood: v.build && v.bright ? 'day' : M, weather: v.doc.weather, fog: v.doc.fog ? v.safe ? 1 : .5 : 0, lamps: v.lampsNow || [], build: v.build});
  };
  Look.lost = () => { Look.kept = null; map.dirty = true; lmap.gridOld = lmap.dirty = true; };
  const beat = t => {
    requestAnimationFrame(beat); const v = !lmap.cv.hidden ? lmap : map; if (document.hidden || Look.cv.offsetParent == null || covered()) { prev = 0; return; }
    if (v == lmap && v.lit && Math.floor(performance.now() / 130) != v.pulse && !still() && !Look.calm) v.dirty = true;
    if (!still() && t - done > (Look.calm ? 1000 : 26) && (v == map ? v.world : v.lit)) { if (v == map) { v.draw(t); v.dirty = false; } else Look.paint(v); }
    // slower computers and phones get fewer pixels, then fewer effects, and in the end a picture that only moves when something happens
    if (prev && t - prev < 1500 && performance.now() > 5000) { slow += t - prev; if (++count > 11 && slow > 1300) { const ms = slow / count; count = slow = 0; if (ms > 44 && lvl < 4) { lvl += ms > 110 ? 2 : 1; settle(); } else if (ms < 22 && lvl && !Look.calm && tries-- > 0) { lvl--; settle(); } } } prev = t;
  }; requestAnimationFrame(beat);
  function still() { return Look.still.matches; }
}

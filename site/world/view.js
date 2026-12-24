// What moves and what is written on the world map. Replaces MapView.draw for #map: load it after look/scene.js and land.js.
// Nothing here is saved: ships, birds and mist are worked out from the land and the clock, so every screen looks alike.
{
  const plain = MapView.prototype.draw, T = TILE, PLATE = '600 16px "Cinzel", Georgia, serif', TAU = Math.PI * 2;
  const covered = () => document.body.classList.contains('paged') || !!document.querySelector('#cut[open]'), lit = () => typeof Look != 'undefined' && Look.on;
  const DEEP = 0, SHALLOW = 1, SNOW = 3, PEAK = 4, MIST = 8, MARBLE = 18;

  /* ----- where things can sail and fly, worked out again when the land changes ----- */
  function life(world) {
    if (world.life && !world.stale) return world.life; world.stale = false; const {w, h, grid} = world, room = new Uint8Array(w * h).fill(255), q = [];
    for (let i = 0; i < room.length; i++) if (grid[i] > SHALLOW) { room[i] = 0; q.push(i); } for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, v = room[i] + 1; for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < room.length && room[n] > v) { room[n] = v; q.push(n); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) room[y * w + x] = Math.min(room[y * w + x], x + 1, y + 1, w - x, h - y);
    const far = (l, x, y, d) => l.every(p => Math.hypot(p.x - x, p.y - y) > d), pick = (test, n, d, s) => { const o = []; for (let k = 0; k < 900 && o.length < n; k++) { const x = Math.floor(hash(k, 1, s) * w), y = Math.floor(hash(k, 2, s) * h); if (test(y * w + x, x, y) && far(o, x, y, d)) o.push({x: x + .5, y: y + .5, k, r: room[y * w + x]}); } return o; };
    const seas = []; for (let i = 0; i < room.length; i++) if (room[i] > 4 && room[i] < 255) seas.push(i); seas.sort((a, b) => room[b] - room[a]);
    // the compass sits in the open water nearest the lower right corner
    let rose = null, best = 1e9; for (const i of seas) { if (room[i] < 11) break; const d = Math.hypot(w - i % w, h - (i / w | 0)); if (d < best) { best = d; rose = {x: i % w + .5, y: (i / w | 0) + .5}; } }
    const deep = seas[0] != null && room[seas[0]] < 255 ? seas.find(i => !rose || Math.hypot(i % w - rose.x, (i / w | 0) - rose.y) > 24) : null, city = {x: 0, y: 0, n: 0}; for (let i = 0; i < grid.length; i++) if (grid[i] == MARBLE) { city.x += i % w; city.y += i / w | 0; city.n++; }
    return world.life = {rose, beast: deep != null && room[deep] > 7 ? {x: deep % w + .5, y: (deep / w | 0) + .5} : null, ships: pick(i => room[i] > 4 && room[i] < 255, 9, 24, 51), birds: pick(i => grid[i] == PEAK, 4, 30, 52), planes: city.n > 60 ? {x: w / 2, y: h * .4} : null,
      mist: pick(i => grid[i] == MIST, 26, 9, 53), snow: pick(i => grid[i] == SNOW, 16, 9, 54)};
  }
  const again = WorldCanvas.prototype.redraw; WorldCanvas.prototype.redraw = function (...a) { this.stale = true; return again.apply(this, a); };
  let puff; const cloud = () => puff ||= art(128, 128, (p, g) => { for (const [x, y, r, a] of [[64, 70, 56, .5], [38, 74, 34, .4], [90, 66, 36, .4], [62, 50, 34, .35]]) { const e = g.createRadialGradient(x, y, 0, x, y, r); e.addColorStop(0, `rgba(232,244,240,${a})`); e.addColorStop(1, 'rgba(232,244,240,0)'); g.fillStyle = e; g.fillRect(0, 0, 128, 128); } });
  let roseArt; const rose = () => roseArt ||= art(240, 240, (p, g) => {
    g.translate(120, 120); g.strokeStyle = '#d9bd7e'; for (const [r, l] of [[84, 2], [78, 1], [40, 1]]) { g.lineWidth = l; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); } for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * TAU); g.fillStyle = '#d9bd7e'; g.fillRect(-.5, -84, 1, i % 6 ? 4 : 9); g.restore(); }
    for (const [n, R, r] of [[4, 52, 9], [0, 92, 14]]) for (let i = 0; i < 4; i++) { g.save(); g.rotate(i / 4 * TAU + (n ? TAU / 8 : 0)); for (const [s, c] of [[-1, '#f1dda6'], [1, '#8d6b36']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, -R); g.lineTo(s * r, -r); g.lineTo(0, 0); g.fill(); } g.restore(); }
    g.font = '700 20px "Cinzel", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3dfae'; for (const [s, x, y] of [['N', 0, -105], ['S', 0, 106], ['W', -107, 1], ['E', 106, 1]]) g.fillText(s, x, y);
  });
  // one picture of a sprite, turned the way it is going
  const show = (g, id, fr, row, x, y, k, flip, a = 1) => { const s = PACK.by.get(id), im = s && sheet(s.sheet); if (!im?.naturalWidth) return; const w = s.w * k, h = s.h * k; g.save(); g.globalAlpha *= a; g.translate(x, y); if (flip) g.scale(-1, 1); g.drawImage(im, s.x + s.w * (fr % (s.c || (s.k == 'monster' ? 4 : 1))), s.y + s.h * row, s.w, s.h, -w / 2, -h / 2, w, h); g.restore(); };

  function alive(v, g, t, under) {
    const {z, vw, vh, world} = v, L = life(world), still = v.still.matches, s = still ? 40 : t / 1000, f = Math.floor(s * 4), k = Math.max(.42, Math.min(1.5, z * .62)), on = (x, y, m = 90) => x > -m && y > -m && x < vw + m && y < vh + m, calm = lit() && Look.calm;
    if (under) {
      if (L.rose) { const [x, y] = v.toScreen(L.rose.x, L.rose.y), r = 240 * z * .82; if (on(x, y, r)) { g.imageSmoothingEnabled = true; g.globalAlpha = .62; g.drawImage(rose(), x - r / 2, y - r / 2, r, r); g.globalAlpha = 1; g.imageSmoothingEnabled = false; } }
      if (calm) return; const mist = (l, size, a) => { g.imageSmoothingEnabled = true; for (const p of l) { const sway = Math.sin(s * .05 + p.k) * 3, [x, y] = v.toScreen(p.x + sway, p.y + Math.sin(s * .037 + p.k * 2)), w = size * T * z; if (!on(x, y, w / 2)) continue; g.globalAlpha = a * (.65 + .35 * Math.sin(s * .16 + p.k * 1.7)); g.drawImage(cloud(), x - w / 2, y - w * .3, w, w * .6); } g.globalAlpha = 1; g.imageSmoothingEnabled = false; };
      mist(L.mist, 22, .42); mist(L.snow, 20, .3);
      for (const p of L.ships) { const R = Math.max(1.2, p.r - 2.4), a = s * (.16 / R) * (p.k % 2 ? 1 : -1) * 3 + p.k, x0 = p.x + Math.cos(a) * R, y0 = p.y + Math.sin(a) * R * .8, dx = -Math.sin(a) * (p.k % 2 ? 1 : -1), [x, y] = v.toScreen(x0, y0); if (!on(x, y)) continue; g.fillStyle = '#d9f2f0'; g.globalAlpha = .35; for (let i = 1; i < 4; i++) g.fillRect(x - Math.sign(dx) * (12 + i * 7) * k, y + 15 * k, 5 * k, Math.max(1, 1.5 * k)); g.globalAlpha = 1; show(g, 'map-ship', f, 0, x, y + (still ? 0 : Math.sin(s * 1.6 + p.k)), k * .8, dx < 0); }
      if (L.beast) { const c = (s % 46) / 46, up = still ? 1 : Math.min(1, Math.max(0, Math.min(c - .5, .92 - c) * 14)), [x, y] = v.toScreen(L.beast.x, L.beast.y); if (up > 0 && on(x, y, 160)) { const q = k * 1.05; g.save(); g.beginPath(); g.rect(x - 200, y - 200, 400, 200 + 22 * q); g.clip(); show(g, 'kraken', Math.floor(s * 2) % 4, 0, x, y + (1 - up) * 90 * q, q * .8, false); g.restore(); g.strokeStyle = '#cfeef0'; g.globalAlpha = .5 * up; g.lineWidth = 1.5; for (const r of [1, 1.25]) { g.beginPath(); g.ellipse(x, y + 21 * q, 44 * q * r, 9 * q * r, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1; } }
      return;
    }
    if (calm || still) return;
    for (const p of L.birds) for (let i = 0; i < 3; i++) { const a = s * .11 + p.k + i * .16, X = p.x + Math.cos(a) * 15, Y = p.y - 2 + Math.sin(a * 1.4) * 6 + i * 1.1, dx = -Math.sin(a), [x, y] = v.toScreen(X, Y); if (on(x, y)) show(g, 'storm-bird', Math.floor(s * 5 + i), dx < 0 ? 1 : 2, x, y - 12 * k, k * .26, false, .95); }
    if (L.planes) for (let i = 0; i < 3; i++) { const c = (s * .012 + i / 3) % 1, X = -14 + c * (world.w + 28), Y = L.planes.y + (i - 1) * world.h * .3 + Math.sin(c * 5 + i * 2) * 12, right = i != 1, [x, y] = v.toScreen(right ? X : world.w - X, Y); if (on(x, y)) show(g, 'map-airship', Math.floor(s * 9), 0, x, y, k * .85, !right); }
  }

  /* ----- groups walk to where they were put ----- */
  function walk(v, p, t) {
    const at = v.steps ||= new Map(); let a = at.get(p.id); if (!a || a.world != v.world) { at.set(p.id, a = {world: v.world, x: p.x, y: p.y, tx: p.x, ty: p.y}); return a; }
    const held = v.drag?.h.type == 'groups' && v.drag.h.item.id == p.id; if (held || v.still.matches) { Object.assign(a, {x: p.x, y: p.y, tx: p.x, ty: p.y, t0: 0, go: 0}); return a; }
    if (Math.hypot(p.x - a.tx, p.y - a.ty) > .05) { Object.assign(a, {fx: a.x, fy: a.y, tx: p.x, ty: p.y, t0: t, go: 1, ms: Math.min(5200, 900 + Math.hypot(p.x - a.x, p.y - a.y) * 75)}); }
    if (a.go) { const c = Math.min(1, (t - a.t0) / a.ms), e = c < .5 ? 2 * c * c : 1 - 2 * (1 - c) ** 2; a.x = a.fx + (a.tx - a.fx) * e; a.y = a.fy + (a.ty - a.fy) * e; const dx = a.tx - a.fx, dy = a.ty - a.fy; a.row = Math.abs(dx) > Math.abs(dy) * .7 ? dx < 0 ? 1 : 2 : dy < 0 ? 3 : 0; if (c == 1) a.go = 0; } return a;
  }
  // the map only redraws a few times a second; somebody walking needs more
  const loop = () => { requestAnimationFrame(loop); if (map.steps && !document.hidden) for (const a of map.steps.values()) if (a.go) { map.dirty = true; break; } }; requestAnimationFrame(loop);
  function person2(g, key, fr, row, x, y, w, h) { const s = row && spriteOf(key); if (!s || (s.rows || s.r || 4) < 4 || !sheet(s.sheet).naturalWidth) return drawPerson(g, key, fr, x, y, w, h); const [l, t, r, b] = s.bb, k = Math.min(h / (b - t), w * 1.7 / (r - l)); g.drawImage(sheet(s.sheet), s.x + s.w * (fr % 4), s.y + s.h * row, s.w, s.h, x + w / 2 - (l + r) / 2 * k, y + h - b * k, s.w * k, s.h * k); }

  MapView.prototype.draw = function (t = 0) {
    if (this.cv.id != 'map') return plain.call(this, t);
    const {vw, vh, dpr, z, cv, world} = this; if (!vw || cv.hidden || covered()) return; const g = this.g = cv.getContext('2d'), glows = lit(); g.setTransform(1, 0, 0, 1, 0, 0); this.hits = [];
    if (glows || !world) g.clearRect(0, 0, cv.width, cv.height); if (!world) return; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!glows) { g.fillStyle = '#0f2c42'; g.fillRect(0, 0, vw, vh); const ox = Math.round((vw / 2 - this.cx * z) * dpr) / dpr, oy = Math.round((vh / 2 - this.cy * z) * dpr) / dpr; g.imageSmoothingEnabled = z * dpr < 1; g.imageSmoothingQuality = 'high'; g.drawImage(world.cv, ox, oy, world.cv.width * z, world.cv.height * z); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.imageSmoothingEnabled = false; const small = vw < 600, near = Math.min(1, Math.max(0, (3.2 - z) / .8)), k = Math.max(Math.min(small ? .72 : .85, z * 2.2), Math.min(2, z * .8));
    const glow = (x, y, r, c, a) => { const e = g.createRadialGradient(x, y, 0, x, y, r); e.addColorStop(0, c); e.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = e; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
    alive(this, g, t, true);
    /* names look for free room, the most important first: groups, then lands, then places */
    const taken = [], free = (x, y, w, h) => taken.every(b => x + w < b[0] || x > b[0] + b[2] || y + h < b[1] || y > b[1] + b[3]), claim = (x, y, w, h) => taken.push([x, y, w, h]);
    const groups = [...this.groups].sort((a, b) => a.y - b.y).map(p => { const a = walk(this, p, t), [x, y] = this.toScreen(a.x, a.y), on = this.sel == 'groups/' + p.id, s = on ? 2.9 : small ? 2 : 2.4; g.font = PLATE; const full = p.name || 'Group', max = small ? 150 : 330; let name = full; if (!on && g.measureText(name).width > max) { while (name.length > 4 && g.measureText(name + '…').width > max) name = name.slice(0, -1); name = name.trim() + '…'; } const tw = g.measureText(name).width, bw = tw + 28; let py = y + 7; for (const d of [0, 30, 60]) if (free(x - bw / 2, y + 7 + d, bw, 27)) { py = y + 7 + d; break; } claim(x - bw / 2 - 2, py - 2, bw + 4, 31); claim(x - 8 * s, y - 24 * s, 16 * s, 24 * s); return {p, a, x, y, on, s, name, tw, bw, py}; });
    const icons = [...this.places].sort((a, b) => a.y - b.y).map(p => { const im = placeIcon(p.kind), [x, y] = this.toScreen(p.x, p.y), w = im.width * k, h = im.height * k; return {p, im, x, y, w, h, sel: this.sel == 'places/' + p.id, over: this.hover && Math.abs(this.hover.x - x) < w / 2 && this.hover.y < y && this.hover.y > y - h}; });
    for (const i of icons) claim(i.x - i.w * .38, i.y - i.h * .8, i.w * .76, i.h * .8);
    const lands = near ? this.regions.map(r => { const sel = this.sel == 'regions/' + r.id, size = r.size || 26; if (size < 20 && z < .62 && !sel) return null; const s = Math.max(small ? 13 : 16, Math.min(46, size * (.46 + z * .5))) | 0, sp = Math.round(s * .2), text = String(r.name || '').toUpperCase(); g.font = `600 ${s}px "Cinzel", Georgia, serif`; g.letterSpacing = sp + 'px'; const w = g.measureText(text).width; g.letterSpacing = '0px'; return {r, sel, s, sp, text, w, size}; }).filter(Boolean).sort((a, b) => b.sel - a.sel || b.size - a.size).filter(o => { const [x, y] = this.toScreen(o.r.x, o.r.y); o.x = x; for (const d of [0, 1.1, -1.1, 2.1, -2.1, 3.1, -3.1]) if (free(x - o.w / 2, y + d * o.s - o.s / 2, o.w, o.s)) { o.y = y + d * o.s; claim(x - o.w / 2, o.y - o.s / 2, o.w, o.s); return true; } o.y = y; if (o.size >= 20 || o.sel) { claim(x - o.w / 2, y - o.s / 2, o.w, o.s); return true; } return false; }) : [];
    const font = `600 ${small ? 13 : 14}px "Cinzel", Georgia, serif`; g.font = font; for (const i of icons) { if (!(z > .5 || i.sel || i.over)) continue; const w = g.measureText(i.p.name || '').width + 8; for (const y of [i.y + 5, i.y - i.h - 17, i.y + 21]) if (free(i.x - w / 2, y, w, 15)) { i.ty = y + 8; claim(i.x - w / 2, y, w, 15); break; } if (!i.ty && (i.sel || i.over)) i.ty = i.y + 13; }

    for (const r of this.routes) { if (r.pts.length < 2) continue; const P = r.pts.map(([a, b]) => this.toScreen(a, b)); g.lineCap = 'round'; for (const [c, w, d] of [['#0b0807b0', 7, []], [r.color, 3.5, [2, 9]]]) { g.setLineDash(d); g.lineDashOffset = this.still.matches ? 0 : -t / 60; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); P.forEach(([x, y], i) => { if (!i) return g.moveTo(x, y); const [a, b] = P[i - 1]; g.quadraticCurveTo((a + x) / 2 + (b - y) * .14, (b + y) / 2 + (x - a) * .14, x, y); }); g.stroke(); } g.setLineDash([]); P.forEach(([x, y]) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = '#0b0807'; g.fillRect(-7, -7, 14, 14); g.fillStyle = r.color; g.fillRect(-5, -5, 10, 10); g.strokeStyle = '#ffe2a0'; g.lineWidth = 1; g.strokeRect(-5, -5, 10, 10); g.restore(); }); }
    for (const {p, im, x, y, w, h, sel, over, ty} of icons) {
      if (x < -120 || y < -120 || x > vw + 120 || y > vh + 120) continue; if (sel || over) glow(x, y - h * .4, Math.max(w, h) * .95, '#ffcf6b', .55);
      g.globalAlpha = p.hidden ? .72 : 1; g.fillStyle = '#050a1266'; g.beginPath(); g.ellipse(x + w * .08, y, w * .5, 4 * k, 0, 0, 7); g.fill(); g.drawImage(im, x - w / 2, y - h, w, h);
      if (ty) this.text(p.name, x, ty, font, p.hidden ? '#cbbfa6' : '#fff1cf', '#0d0a08', 4); g.globalAlpha = 1; this.hits.push({type: 'places', item: p, x: x - w / 2, y: y - h, w, h: h + 16}); if (sel) this.ring(x - w / 2 - 4, y - h - 4, w + 8, h + 8);
    }
    if (lands.length) { g.save(); g.globalAlpha = near; for (const {r, sel, s, sp, text, w, x, y} of lands) { if (x < -w || y < -60 || x > vw + w || y > vh + 60) continue; g.letterSpacing = sp + 'px'; g.shadowColor = '#000'; g.shadowBlur = 8; this.text(text, x, y, `600 ${s}px "Cinzel", Georgia, serif`, r.sea ? '#bfe6ee' : '#ffeec4', r.sea ? '#0a2536' : '#1a120a', Math.max(3, s * .16)); g.shadowBlur = 0; this.hits.push({type: 'regions', item: r, x: x - w / 2, y: y - s / 2, w, h: s}); if (sel) this.ring(x - w / 2 - 6, y - s / 2 - 4, w + 12, s + 8); } g.restore(); g.letterSpacing = '0px'; }
    for (const {p, a, x, y, on, s, name, tw, bw, py} of groups) {
      if (a.go) { const [fx, fy] = this.toScreen(a.fx, a.fy); g.strokeStyle = p.color; g.lineWidth = 3; g.lineCap = 'round'; g.setLineDash([1, 8]); g.beginPath(); g.moveTo(fx, fy); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
      if (x < -140 || y < -120 || x > vw + 140 || y > vh + 140) continue; const w = 16 * s, h = 24 * s, fr = this.still.matches ? 0 : Math.floor(t / (a.go ? 130 : 260) + p.x) % 4, wave = i => this.still.matches ? 0 : Math.sin(t / 260 + i * .9) * 2; glow(x, y - h * .3, h * 1.25, p.color, on ? .75 : .45); g.fillStyle = '#05080f80'; g.beginPath(); g.ellipse(x, y, w * .75, 5, 0, 0, 7); g.fill();
      const px = x + w * .44, fy = y - h * 1.5; g.fillStyle = '#1b120b'; g.fillRect(px - 1, fy - 3, 5, h * 1.5 + 3); g.fillStyle = '#c79a4a'; g.fillRect(px, fy - 3, 2, h * 1.5); g.fillRect(px - 1, fy - 6, 4, 4); for (let i = 0; i < 13; i++) { const u = wave(i) * i / 12, H = i > 9 ? 17 - (i - 9) * 2.2 : 17; g.fillStyle = p.color; g.fillRect(px + 3 + i * 2, fy + u, 2.3, H); g.fillStyle = i % 5 < 2 ? '#00000028' : '#ffffff1c'; g.fillRect(px + 3 + i * 2, fy + u, 2.3, H); }
      person2(g, p.sprite, fr, a.go ? a.row : 0, x - w / 2, y - h, w, h);
      const bx = x - bw / 2; g.font = PLATE; g.fillStyle = '#120e0be8'; g.fillRect(bx, py, bw, 27); g.strokeStyle = on ? '#ffdf94' : '#9a783c'; g.lineWidth = 1.2; g.strokeRect(bx + .5, py + .5, bw - 1, 26); g.fillStyle = p.color; g.fillRect(bx + 3, py + 3, 4, 21); g.fillStyle = '#ffeec4'; g.fillText(name, x + 2, py + 14.5);
      this.hits.push({type: 'groups', item: p, x: x - Math.max(bw / 2, 22), y: y - h - 14, w: Math.max(bw, 44), h: h + 14 + py - y + 27});
    }
    alive(this, g, t, false);
    if (this.tool == 'paint' && this.hover) { const [a, b] = this.tileAt(this.hover.x, this.hover.y).map(Math.floor), r = (this.brush - 1) / 2, [x, y] = this.toScreen(a - r, b - r); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x, y, this.brush * T * z, this.brush * T * z); }
    if (glows) { Look.want = this; Look.paint(this); }
  };

  /* ----- "Bring a group here" on a place, for the master ----- */
  const was = thingView; thingView = function (col, o) {
    const v = was(col, o); if (col != 'places' || ui.safe || isPlayer() || ui.route.v == 'build') return v;
    const away = all('groups').filter(g => dist(g, o) > 3); if (!away.length) return v;
    return html`${v}<section><h3>Travel</h3><div class="row">${away.map(g => btn('travel', g.id + '|' + o.id, 'Bring ' + g.name + ' here'))}</div></section>`;
  };
  A.travel = a => { const [g, p] = a.split('|'), o = get('places', p), was = get('groups', g); if (!o || !was) return; setDoc('groups', g, {x: Math.round((o.x + 1.5) * 10) / 10, y: Math.round((o.y + 1.8) * 10) / 10}, 'travel'); toast(`${was.name} set out for ${o.name}.`, true); };
}

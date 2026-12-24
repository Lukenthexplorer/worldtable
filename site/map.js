// The map view: pan, zoom, landmarks, groups and the master's painting tools.
class MapView {
  constructor(cv, on) {
    Object.assign(this, {cv, on, g: cv.getContext('2d'), cx: 1440, cy: 960, z: .5, world: null, regions: [], places: [], groups: [], routes: [], sel: null, tool: 'pan', brush: 3, paint: 5, dirty: true, ptr: new Map(), hits: [], hover: null, T: TILE, maxZ: 5});
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    new ResizeObserver(() => this.size()).observe(cv);
    cv.addEventListener('pointerdown', e => this.down(e)); cv.addEventListener('pointermove', e => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => this.up(e, k));
    cv.addEventListener('pointerleave', () => { this.hover = null; this.dirty = true; });
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.offsetX, e.offsetY); }, {passive: false});
    cv.addEventListener('keydown', e => {
      const s = 90 / this.z, k = {ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s]}[e.key];
      if (k) { this.cx += k[0]; this.cy += k[1]; } else if (e.key == '+' || e.key == '=') this.zoom(1.3); else if (e.key == '-') this.zoom(1 / 1.3); else return;
      e.preventDefault(); this.clamp();
    });
    this.size(); let last = 0;
    const loop = t => { requestAnimationFrame(loop); this.fly(t); if (this.dirty || (!this.still.matches && t - last > 260 && cv.offsetParent)) { last = t; this.dirty = false; this.draw(t); } };
    requestAnimationFrame(loop);
  }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; this.vw = r.width; this.vh = r.height; this.dpr = d; this.cv.width = r.width * d; this.cv.height = r.height * d; this.clamp(); }
  get minZ() { return this.world ? Math.min((this.vw - (this.padL || 0)) / this.world.cv.width, (this.vh - (this.padT || 0)) / this.world.cv.height) : .3; }
  clamp() {
    if (!this.world || !this.vw) return; this.z = Math.min(this.maxZ, Math.max(this.minZ, this.z));
    const pad = (this.padR || 0) / this.z, hw = this.vw / 2 / this.z, hh = this.vh / 2 / this.z, W = this.world.cv.width, H = this.world.cv.height;
    // when the whole world fits, keep it in the middle; otherwise stop at its edges
    const lim = (c, half, len, extra, before) => len + extra + before <= half * 2 ? len / 2 + (extra - before) / 2 : Math.max(half - before, Math.min(len - half + extra, c));
    this.cx = lim(this.cx, hw, W, pad, (this.padL || 0) / this.z); this.cy = lim(this.cy, hh, H, (this.padB || 0) / this.z, (this.padT || 0) / this.z); this.dirty = true;
  }
  zoom(f, x = this.vw / 2, y = this.vh / 2) { this.goal = null; const [wx, wy] = this.toWorld(x, y); this.z = Math.min(this.maxZ, Math.max(this.minZ, this.z * f)); this.cx = wx - (x - this.vw / 2) / this.z; this.cy = wy - (y - this.vh / 2) / this.z; this.clamp(); this.on.view?.(); }
  toWorld(x, y) { return [this.cx + (x - this.vw / 2) / this.z, this.cy + (y - this.vh / 2) / this.z]; }
  toScreen(tx, ty) { return [(tx * this.T - this.cx) * this.z + this.vw / 2, (ty * this.T - this.cy) * this.z + this.vh / 2]; }
  goTo(tx, ty, z = Math.max(this.z, 1.4)) {
    if (!this.vw) return; z = Math.max(this.minZ, z);
    const to = {cx: tx * this.T + (this.padR || 0) / 2 / z, cy: ty * this.T + (this.padB || 0) / 2 / z, z};
    if (this.still.matches) { Object.assign(this, to); return this.clamp(); }
    this.goal = {from: {cx: this.cx, cy: this.cy, z: this.z}, to, t0: 0};
  }
  fly(t) { const G = this.goal; if (!G) return; G.t0 ||= t; const k = Math.min(1, (t - G.t0) / 550), e = 1 - (1 - k) ** 3; for (const p of ['cx', 'cy', 'z']) this[p] = G.from[p] + (G.to[p] - G.from[p]) * e; if (k == 1) { this.goal = null; this.on.view?.(); } this.clamp(); }
  tileAt(x, y) { const [a, b] = this.toWorld(x, y); return [a / this.T, b / this.T]; }
  hit(x, y) { return this.hits.findLast(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h); }
  down(e) {
    this.cv.setPointerCapture?.(e.pointerId); this.goal = null;
    this.ptr.set(e.pointerId, {x: e.offsetX, y: e.offsetY}); this.moved = 0;
    if (this.ptr.size == 2) { if (this.stroke) this.endStroke(); this.drag = null; this.multi = true; return; }
    this.multi = false; const mid = e.button == 1 || e.button == 2;
    if (!mid && (this.tool == 'paint')) { this.stroke = new Map(); this.dab(e.offsetX, e.offsetY); return; }
    if (!mid && this.tool == 'move') { const h = this.hit(e.offsetX, e.offsetY); if (h) this.drag = {h, x: e.offsetX, y: e.offsetY}; }
  }
  move(e) {
    const p = this.ptr.get(e.pointerId); this.hover = {x: e.offsetX, y: e.offsetY};
    if (!p) { const h = this.hit(e.offsetX, e.offsetY); this.cv.style.cursor = this.tool == 'pan' || this.tool == 'move' ? h ? 'pointer' : 'grab' : 'crosshair'; if (this.tool == 'paint') this.dirty = true; return; }
    const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
    if (this.ptr.size == 2) {
      const o = [...this.ptr].find(([i]) => i != e.pointerId)[1], a = Math.hypot(p.x - o.x, p.y - o.y); p.x = e.offsetX; p.y = e.offsetY;
      const b = Math.hypot(p.x - o.x, p.y - o.y); if (a) this.zoom(b / a, (p.x + o.x) / 2, (p.y + o.y) / 2); this.cx -= dx / 2 / this.z; this.cy -= dy / 2 / this.z; this.moved = 99; return this.clamp();
    }
    this.moved += Math.abs(dx) + Math.abs(dy); p.x = e.offsetX; p.y = e.offsetY;
    if (this.stroke) return this.dab(p.x, p.y);
    if (this.drag) { if (this.moved > 5) { const [a, b] = this.tileAt(p.x, p.y); this.drag.at = [a, b]; this.drag.h.item.x = a; this.drag.h.item.y = b; this.dirty = true; } return; }
    this.cx -= dx / this.z; this.cy -= dy / this.z; this.clamp();
  }
  up(e, kind) {
    if (!this.ptr.delete(e.pointerId)) return;
    if (this.stroke) return this.endStroke();
    const click = this.moved < 7 && !this.multi && kind == 'pointerup';
    if (this.drag) { const d = this.drag; this.drag = null; if (d.at) return this.on.moved?.(d.h.type, d.h.item.id, ...d.at.map(v => Math.round(v * 10) / 10)); if (click) this.on.pick?.(d.h.type, d.h.item.id); return; }
    if (!click) { this.on.view?.(); return; }
    if (this.tool == 'fill') return this.flood(e.offsetX, e.offsetY);
    if (this.tool == 'put') { const [x, y] = this.tileAt(e.offsetX, e.offsetY).map(v => Math.round(v * 10) / 10); return this.on.put?.(x, y); }
    const h = this.hit(e.offsetX, e.offsetY); this.on.pick?.(h?.type, h?.item.id, ...this.tileAt(e.offsetX, e.offsetY));
  }
  dab(x, y) {
    const [a, b] = this.tileAt(x, y).map(Math.floor), L = this.lastDab, n = L ? Math.max(Math.abs(a - L[0]), Math.abs(b - L[1]), 1) : 1;
    for (let i = 1; i <= n; i++) this.spot(L ? Math.round(L[0] + (a - L[0]) * i / n) : a, L ? Math.round(L[1] + (b - L[1]) * i / n) : b);
    this.lastDab = [a, b];
  }
  spot(cx, cy) {
    const w = this.world, r = (this.brush - 1) / 2, box = [1e9, 1e9, -1, -1];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= w.w || y >= w.h || Math.hypot(x - cx, y - cy) > r + .4) continue;
      this.setTile(y * w.w + x, this.paint) && (box[0] = Math.min(box[0], x), box[1] = Math.min(box[1], y), box[2] = Math.max(box[2], x), box[3] = Math.max(box[3], y));
    }
    if (box[2] >= 0) { w.redraw(...box); this.dirty = true; }
  }
  setTile(i, t) { const g = this.world.grid; if (g[i] == t) return false; if (!this.stroke.has(i)) this.stroke.set(i, g[i]); g[i] = t; return true; }
  endStroke() { const s = this.stroke; this.stroke = this.lastDab = null; if (s.size) this.on.painted?.(s); }
  flood(x, y) {
    const [a, b] = this.tileAt(x, y).map(Math.floor), w = this.world; if (a < 0 || b < 0 || a >= w.w || b >= w.h) return;
    const from = w.grid[b * w.w + a]; if (from == this.paint) return; this.stroke = new Map(); const q = [b * w.w + a];
    while (q.length) { const i = q.pop(); if (w.grid[i] != from) continue; this.setTile(i, this.paint); const c = i % w.w; if (c) q.push(i - 1); if (c < w.w - 1) q.push(i + 1); if (i >= w.w) q.push(i - w.w); if (i < w.w * (w.h - 1)) q.push(i + w.w); }
    w.redraw(); this.dirty = true; this.endStroke();
  }
  text(s, x, y, font, fill, edge = '#0d2230', lw = 4) { const g = this.g; g.font = font; g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = edge; g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y); return g.measureText(s).width; }
  draw(t = 0) {
    const {g, z, vw, vh, world} = this; if (!vw) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.fillStyle = '#0f2c42'; g.fillRect(0, 0, vw, vh); this.hits = []; if (!world) return;
    const ox = Math.round((vw / 2 - this.cx * z) * this.dpr) / this.dpr, oy = Math.round((vh / 2 - this.cy * z) * this.dpr) / this.dpr;
    g.imageSmoothingEnabled = z * this.dpr < 1; g.imageSmoothingQuality = 'high'; g.drawImage(world.cv, ox, oy, world.cv.width * z, world.cv.height * z);
    // light on the water
    if (!this.still.matches && z > .45) { const step = 5, f = Math.floor(t / 520), [x0, y0] = this.tileAt(0, 0), [x1, y1] = this.tileAt(vw, vh); g.fillStyle = '#bfe9ef55';
      for (let y = Math.floor(y0 / step) * step; y < y1; y += step) for (let x = Math.floor(x0 / step) * step; x < x1; x += step) { const r = hash(x, y, 8); if ((Math.floor(r * 12) + f) % 6 || world.at(x, y) > 1) continue; g.fillRect((x + r) * this.T * z + ox, (y + r) * this.T * z + oy, 9 * z, z * 1.5); } }
    g.imageSmoothingEnabled = false; g.textAlign = 'center'; g.textBaseline = 'middle';
    const near = Math.min(1, Math.max(0, (3.2 - z) / .8)), small = vw < 600;
    if (near) { g.save(); g.globalAlpha = near; for (const r of this.regions) { if ((r.size || 26) < 20 && z < .4 && this.sel != 'regions/' + r.id) continue; const [x, y] = this.toScreen(r.x, r.y), s = Math.max(small ? 15 : 19, Math.min(44, (r.size || 26) * (.55 + z * .55))); g.letterSpacing = Math.round(s * .12) + 'px'; const w = this.text(r.name, x, y, `600 ${s}px "Pixelify Sans", system-ui`, r.sea ? '#a8dbe6' : '#ffffff', '#0d2230', 5); this.hits.push({type: 'regions', item: r, x: x - w / 2, y: y - s / 2, w, h: s}); if (this.sel == 'regions/' + r.id) this.ring(x - w / 2 - 6, y - s / 2 - 4, w + 12, s + 8); } g.restore(); }
    const k = Math.max(Math.min(.8, z * 2.4), Math.min(2, z * .8));
    for (const p of [...this.places].sort((a, b) => a.y - b.y)) {
      const im = placeIcon(p.kind), [x, y] = this.toScreen(p.x, p.y), w = im.width * k, h = im.height * k; if (x < -90 || y < -90 || x > vw + 90 || y > vh + 90) continue;
      g.globalAlpha = p.hidden ? .72 : 1; g.fillStyle = '#0a1a2455'; g.fillRect(x - w * .46, y - 2, w, 4 * k); g.drawImage(im, x - w / 2, y - h, w, h);
      if (z > .8 || this.sel == 'places/' + p.id) this.text(p.name, x, y + 11, '700 13px "Atkinson Hyperlegible", system-ui', p.hidden ? '#c9d8dc' : '#fff');
      g.globalAlpha = 1; this.hits.push({type: 'places', item: p, x: x - w / 2, y: y - h, w, h: h + 16}); if (this.sel == 'places/' + p.id) this.ring(x - w / 2 - 4, y - h - 4, w + 8, h + 8);
    }
    for (const r of this.routes) { if (r.pts.length < 2) continue; g.setLineDash([7, 6]); for (const [c, w] of [['#0d2230', 6], [r.color, 3]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); r.pts.forEach(([a, b], i) => { const [x, y] = this.toScreen(a, b); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } g.setLineDash([]);
      r.pts.forEach(([a, b], i) => { const [x, y] = this.toScreen(a, b); g.fillStyle = '#0d2230'; g.fillRect(x - 6, y - 6, 12, 12); g.fillStyle = r.color; g.fillRect(x - 4, y - 4, 8, 8); }); }
    for (const p of [...this.groups].sort((a, b) => a.y - b.y)) {
      const [x, y] = this.toScreen(p.x, p.y), on = this.sel == 'groups/' + p.id, s = on ? 2.6 : 2.1, fr = this.still.matches ? 0 : Math.floor(t / 260 + p.x) % 4; if (x < -90 || y < -90 || x > vw + 90 || y > vh + 120) continue;
      const w = 16 * s, h = 24 * s; g.fillStyle = '#0a1a2466'; g.beginPath(); g.ellipse(x, y, w * .75, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#2a1c14'; g.fillRect(x + w * .42, y - h * 1.35, 3, h * 1.35); g.fillStyle = p.color; g.fillRect(x + w * .42 + 3, y - h * 1.35 + 1, 19, 13); g.fillRect(x + w * .42 + 3, y - h * 1.35 + 14, 12, 4); g.fillStyle = '#ffffff40'; g.fillRect(x + w * .42 + 3, y - h * 1.35 + 1, 19, 3);
      drawPerson(g, p.sprite, fr, x - w / 2, y - h, w, h);
      g.font = '600 16px "Pixelify Sans", system-ui'; const tw = g.measureText(p.name).width; g.fillStyle = '#0d2230'; g.fillRect(x - tw / 2 - 9, y + 5, tw + 18, 23); g.fillStyle = p.color; g.fillRect(x - tw / 2 - 9, y + 5, 4, 23); g.fillStyle = '#fff'; g.fillText(p.name, x + 1, y + 17);
      this.hits.push({type: 'groups', item: p, x: x - Math.max(tw / 2 + 9, 22), y: y - h - 14, w: Math.max(tw + 18, 44), h: h + 44}); if (on) this.ring(x - w / 2 - 7, y - h - 4, w + 14, h + 8);
    }
    if (this.tool == 'paint' && this.hover) { const [a, b] = this.tileAt(this.hover.x, this.hover.y).map(Math.floor), r = (this.brush - 1) / 2, [x, y] = this.toScreen(a - r, b - r); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x, y, this.brush * this.T * z, this.brush * this.T * z); }
  }
  ring(x, y, w, h) { const g = this.g, c = 9; g.fillStyle = '#fff'; for (const [a, b, u, v] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.fillRect(a, b, u * c, v * 3); g.fillRect(a, b, u * 3, v * c); } }
}

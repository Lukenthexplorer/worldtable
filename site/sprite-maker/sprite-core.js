// Velha Era sprite engine: small 3D models rendered down to shaded pixel art.
// Axes: X right, Y toward the viewer (south), Z up. One unit is one sprite pixel.
var VE = globalThis.VE || (globalThis.VE = {});
(() => {
const { sin, cos, PI, sqrt, max, min, floor, abs, hypot } = Math;

VE.rng = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
VE.hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ---- colour ramps -------------------------------------------------------
const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const gam = c => Math.round(255 * min(1, max(0, c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)));
function toLab(hex) {
  if (hex.length === 4) hex = '#' + [...hex.slice(1)].map(c => c + c).join('');
  const n = parseInt(hex.slice(1), 16), r = lin(n >> 16), g = lin(n >> 8 & 255), b = lin(n & 255);
  const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b);
  return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s];
}
function toRgb([L, a, b]) {
  const l = (L + .3963 * a + .2158 * b) ** 3, m = (L - .1056 * a - .0639 * b) ** 3, s = (L - .0895 * a - 1.2915 * b) ** 3;
  return [gam(4.0767 * l - 3.3077 * m + .231 * s), gam(-1.2684 * l + 2.6098 * m - .3413 * s), gam(-.0042 * l - .7034 * m + 1.7076 * s)];
}
// Six tones, dark to light; shadows lean blue-violet and lights lean warm.
VE.ramp = (hex, contrast = 1) => {
  const [L, a, b] = toLab(hex);
  return [-.27, -.18, -.09, 0, .075, .15].map((d, i) => {
    const k = i < 3 ? (3 - i) / 3 : 0, w = i > 3 ? (i - 3) / 2 : 0, f = 1 - k * .15 - w * .12;
    return toRgb([min(.985, max(.05, L + d * contrast * (d < 0 ? .45 + L * .75 : 1))), a * f + k * .008, b * f - k * .028 + w * .014]);
  });
};
const cache = {};
VE.mat = (hex, o) => {
  if (typeof hex !== 'string') return hex;
  if (!o) return cache[hex] || (cache[hex] = { r: VE.ramp(hex) });
  return { r: VE.ramp(hex, o.contrast), ...o };
};

// ---- model builder ------------------------------------------------------
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => {
  const o = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
    o.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0));
  return o;
};
const norm = v => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

class Model {
  constructor() { this.parts = []; this.m = I; this.stack = []; }
  push() { this.stack.push(this.m); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z) { this.m = mul(this.m, [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); return this; }
  scale(x, y = x, z = x) { this.m = mul(this.m, [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); return this; }
  rx(a) { const c = cos(a), s = sin(a); this.m = mul(this.m, [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); return this; }
  ry(a) { const c = cos(a), s = sin(a); this.m = mul(this.m, [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); return this; }
  rz(a) { const c = cos(a), s = sin(a); this.m = mul(this.m, [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); return this; }
  // run f inside its own transform
  in(f) { this.push(); f(this); return this.pop(); }
  mesh(vs, faces, mat, smooth) {
    const m = this.m, p = vs.map(v => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]]);
    const tris = [], acc = smooth && vs.map(() => [0, 0, 0]);
    const flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]) < 0 ? -1 : 1;
    for (const f of faces) for (let i = 1; i < f.length - 1; i++) {
      const a = f[0], b = f[i], c = f[i + 1], n = cross(sub(p[b], p[a]), sub(p[c], p[a])).map(x => x * flip);
      if (n[0] === 0 && n[1] === 0 && n[2] === 0) continue;
      if (smooth) for (const q of [a, b, c]) for (let k = 0; k < 3; k++) acc[q][k] += n[k];
      tris.push([a, b, c, n]);
    }
    const ns = smooth && acc.map(norm), out = [];
    for (const [a, b, c, n] of tris) {
      const fn = smooth ? null : norm(n);
      out.push([p[a], p[b], p[c], smooth ? ns[a] : fn, smooth ? ns[b] : fn, smooth ? ns[c] : fn]);
    }
    this.parts.push({ mat: VE.mat(mat), tris: out });
    return this;
  }
  rings(rs, mat, smooth, capA, capB) { // rs: list of rings with the same point count
    const n = rs[0].length, vs = rs.flat(), f = [];
    for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      f.push([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j]);
    }
    this.mesh(vs, f, mat, smooth);
    const cap = [...Array(n).keys()];
    if (capA) this.mesh(rs[0], [cap.slice().reverse()], mat);
    if (capB) this.mesh(rs[rs.length - 1], [cap], mat);
    return this;
  }
  ball(x, y, z, r, mat, seg = 14) {
    const [a, b, c] = Array.isArray(r) ? r : [r, r, r], rs = [], h = max(6, seg >> 1) + 1;
    for (let i = 0; i <= h; i++) {
      const t = -PI / 2 + PI * i / h, q = max(.001, cos(t)), ring = [];
      for (let j = 0; j < seg; j++) { const u = 2 * PI * j / seg; ring.push([x + a * q * cos(u), y + b * q * sin(u), z + c * sin(t)]); }
      rs.push(ring);
    }
    return this.rings(rs, mat, true);
  }
  // tube through points with a radius at each one; round ends unless flat
  tube(pts, rad, mat, { seg = 9, flat = false } = {}) {
    let P = pts, R = Array.isArray(rad) ? rad : pts.map(() => rad);
    if (!flat) {
      const ext = (a, b, r) => { const d = norm(sub(a, b)); return [.55, .87, 1].map((k, i) => [a.map((v, q) => v + d[q] * r * k), r * [.83, .5, .03][i]]); };
      const s = ext(P[0], P[1], R[0]).reverse(), e = ext(P[P.length - 1], P[P.length - 2], R[R.length - 1]);
      P = [...s.map(q => q[0]), ...P, ...e.map(q => q[0])]; R = [...s.map(q => q[1]), ...R, ...e.map(q => q[1])];
    }
    let side = null;
    const rs = P.map((p, i) => {
      const d = norm(sub(P[min(P.length - 1, i + 1)], P[max(0, i - 1)]));
      if (!side) side = norm(cross(d, abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1]));
      const up = norm(cross(side, d)); side = norm(cross(d, up));
      const ring = [];
      for (let j = 0; j < seg; j++) { const u = 2 * PI * j / seg, c = cos(u) * R[i], s = sin(u) * R[i]; ring.push([0, 1, 2].map(k => p[k] + side[k] * c + up[k] * s)); }
      return ring;
    });
    return this.rings(rs, mat, true, flat, flat);
  }
  limb(a, b, ra, rb, mat, o) { return this.tube([a, b], [ra, rb], mat, o); }
  cyl(a, b, ra, rb, mat, seg = 12) { return this.tube([a, b], [ra, max(rb, .01)], mat, { seg, flat: true }); }
  // turned shape: profile is [radius, height] pairs from the bottom up
  lathe(prof, mat, { seg = 16, sx = 1, sy = 1, smooth = true, turn = 0 } = {}) {
    const rs = prof.map(([r, z]) => Array.from({ length: seg }, (_, j) => { const u = turn + 2 * PI * j / seg, q = max(.01, r); return [q * cos(u) * sx, q * sin(u) * sy, z]; }));
    return this.rings(rs, mat, smooth, true, true);
  }
  box(x, y, z, w, d, h, mat) { // centred on x,y with its base at z
    const a = w / 2, b = d / 2;
    const v = [[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [-a, -b, h], [a, -b, h], [a, b, h], [-a, b, h]].map(p => [p[0] + x, p[1] + y, p[2] + z]);
    return this.mesh(v, [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], mat);
  }
  // flat plate: 2D outline (x,z) with a thickness along y
  plate(poly, t, mat) {
    const n = poly.length;
    const f = poly.map(([x, z]) => [x, t / 2, z]), b = poly.map(([x, z]) => [x, -t / 2, z]);
    const area = poly.reduce((s, p, i) => { const q = poly[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    const o = area > 0 ? [...Array(n).keys()].reverse() : [...Array(n).keys()];
    const c = [0, 1].map(k => poly.reduce((s, p) => s + p[k], 0) / n);
    const fan = (v, y, ord) => this.mesh([...v, [c[0], y, c[1]]], ord.map((q, i) => [n, q, ord[(i + 1) % n]]), mat);
    fan(f, t / 2, o); fan(b, -t / 2, o.slice().reverse());
    return t > .3 ? this.mesh([...f, ...b], f.map((_, i) => [i, (i + 1) % n, n + (i + 1) % n, n + i]), mat) : this;
  }
  quad(a, b, c, d, mat) { return this.mesh([a, b, c, d], [[0, 1, 2, 3]], mat); }
  // gable roof with the ridge along x
  gable(x, y, z, w, d, h, mat, end) {
    const a = w / 2, b = d / 2, v = [[x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z], [x - a, y, z + h], [x + a, y, z + h]];
    this.mesh(v, [[3, 2, 5, 4], [1, 0, 4, 5]], mat);
    return this.mesh(v, [[0, 3, 4], [2, 1, 5]], end || mat);
  }
  spike(x, y, z, r, h, mat, dx = 0, dy = 0, seg = 6) { return this.cyl([x, y, z], [x + dx, y + dy, z + h], r, .05, mat, seg); }
}
VE.Model = Model;

// ---- renderer -----------------------------------------------------------
const L = norm([-.55, .5, .8]);
const LU = norm(cross([0, 0, 1], L)), LV = cross(L, LU);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16 - .5);

function raster(A, B, C, W, H, px) {
  const x0 = max(0, floor(min(A[0], B[0], C[0]))), x1 = min(W - 1, floor(max(A[0], B[0], C[0]) + 1));
  const y0 = max(0, floor(min(A[1], B[1], C[1]))), y1 = min(H - 1, floor(max(A[1], B[1], C[1]) + 1));
  const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
  if (abs(d) < 1e-9) return;
  const ax = A[0], bx = B[0], cx = C[0];
  for (let y = y0; y <= y1; y++) { const qy = y + .5, ay = A[1] - qy, by = B[1] - qy, cy = C[1] - qy; for (let x = x0; x <= x1; x++) {
    const qx = x + .5, u = ((bx - qx) * cy - (cx - qx) * by) / d; if (!(u >= 0)) continue;
    const v = ((cx - qx) * ay - (ax - qx) * cy) / d, w = 1 - u - v;
    if (v >= 0 && w >= 0) px(y * W + x, u, v, w);
  } }
}

// opts: w,h size; ox,oy ground anchor; tilt 0..1 ground squash; scale; shadow 'blob'|'cast'|none
VE.render = (model, { w, h, ox = w / 2, oy = h - 10, tilt = .5, scale = 1, shadow = 'cast', blob, self = true, outline = true, ss = 3 }) => {
  const ct = tilt, st = sqrt(1 - tilt * tilt), W = w * ss, H = h * ss, N = W * H;
  const depth = new Float32Array(N).fill(-1e9), tone = new Float32Array(N), id = new Int16Array(N).fill(-1);
  const mats = model.parts.map(p => p.mat), view = [0, st, ct];
  const proj = p => [(p[0] * scale + ox) * ss, (oy + (p[1] * ct - p[2] * st) * scale) * ss, p[1] * st + p[2] * ct];
  // light-space depth map for self shadowing
  const SW = 256, k = SW / (max(w, h) * 2.1 / scale), sm = self && new Float32Array(SW * SW).fill(-1e9);
  const lp = p => [dot(p, LU) * k + SW / 2, SW * .62 - dot(p, LV) * k, dot(p, L)];
  if (self) for (const part of model.parts) if (!part.mat.glow && !part.mat.noshade) for (const t of part.tris) {
    const a = lp(t[0]), b = lp(t[1]), c = lp(t[2]);
    raster(a, b, c, SW, SW, (i, u, v, q) => { const z = a[2] * u + b[2] * v + c[2] * q; if (z > sm[i]) sm[i] = z; });
  }
  model.parts.forEach((part, pi) => {
    const mt = part.mat, bias = mt.lift || 0;
    for (const t of part.tris) {
      const a = proj(t[0]), b = proj(t[1]), c = proj(t[2]);
      const [A, B, C, NA, NB, NC] = t, a2 = a[2], b2 = b[2], c2 = c[2];
      raster(a, b, c, W, H, (i, u, v, q) => {
        const z = a2 * u + b2 * v + c2 * q + bias;
        if (z <= depth[i]) return;
        const X = A[0] * u + B[0] * v + C[0] * q, Y = A[1] * u + B[1] * v + C[1] * q, Z = A[2] * u + B[2] * v + C[2] * q;
        if (mt.hole && mt.hole(X, Y, Z)) return;
        depth[i] = z; id[i] = pi;
        let nx = NA[0] * u + NB[0] * v + NC[0] * q, ny = NA[1] * u + NB[1] * v + NC[1] * q, nz = NA[2] * u + NB[2] * v + NC[2] * q;
        const len = hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
        if (nx * view[0] + ny * view[1] + nz * view[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
        let l = nx * L[0] + ny * L[1] + nz * L[2], T;
        if (mt.glow) T = 3.2 + (nx * view[0] + ny * view[1] + nz * view[2]) * 2.2;
        else {
          let lit = max(0, l);
          if (self && lit > 0) {
            const sx = floor((X * LU[0] + Y * LU[1] + Z * LU[2]) * k + SW / 2), sy = floor(SW * .62 - (X * LV[0] + Y * LV[1] + Z * LV[2]) * k);
            if (sx >= 0 && sy >= 0 && sx < SW && sy < SW && sm[sy * SW + sx] > (X * L[0] + Y * L[1] + Z * L[2]) + 2.2 / scale + (1 - l) * 2.5) lit *= .25;
          }
          T = 1.15 + lit * 3.7 + nz * .35;
          if (mt.shine && l > .9) T += (l - .9) * 22;
        }
        if (mt.tex) T += mt.tex(X, Y, Z, [nx, ny, nz]);
        tone[i] = T;
      });
    }
  });
  // vote each block of samples down to one pixel
  const out = new Uint8ClampedArray(w * h * 4), pid = new Int16Array(w * h).fill(-1), pt = new Int8Array(w * h), pd = new Float32Array(w * h).fill(-1e9);
  const need = ss * ss * .45;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cnt = new Map(); let cov = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const s = (y * ss + j) * W + x * ss + i;
      if (id[s] < 0) continue;
      cov++;
      const mt = mats[id[s]]; let e = cnt.get(mt);
      if (!e) cnt.set(mt, e = [0, 0, -1e9, id[s], 0]);
      e[0] += mt.pri || 1; e[1] += tone[s]; e[2] = max(e[2], depth[s]); e[4]++;
    }
    if (cov < need) continue;
    let best; for (const e of cnt.values()) if (!best || e[0] > best[0]) best = e;
    const mt = mats[best[3]], q = y * w + x;
    const T = best[1] / best[4] + (mt.dither ? BAYER[(y & 3) * 4 + (x & 3)] * mt.dither : 0);
    pid[q] = best[3]; pd[q] = best[2]; pt[q] = max(0, min(5, floor(T)));
  }
  // darken creases where something nearer overlaps
  const crease = 3.5 / Math.max(scale, .6);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x; if (pid[q] < 0) continue;
    const mt = mats[pid[q]]; let t = pt[q];
    if (!mt.glow && !mt.pri) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const r = Y * w + X;
      if (pid[r] >= 0 && pd[r] - pd[q] > crease) { t = max(0, t - (mats[pid[r]] !== mt ? 2 : 1)); break; }
    }
    const c = mt.r[t];
    out.set([c[0], c[1], c[2], mt.a || 255], q * 4);
  }
  if (outline) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x; if (pid[q] >= 0) continue;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const r = Y * w + X; if (pid[r] < 0) continue;
      const mt = mats[pid[r]]; if (mt.glow || mt.a) break;
      const c = mt.r[0]; out.set([c[0] * .42, c[1] * .38, c[2] * .5, 255], q * 4); break;
    }
  }
  if (shadow) {
    const mask = new Uint8Array(w * h);
    if (shadow === 'blob') {
      const [rx, ry] = blob || [13, 6];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x + .5 - ox) / rx) ** 2 + ((y + .5 - oy) / ry) ** 2 <= 1) mask[y * w + x] = 1;
    } else for (const part of model.parts) if (!part.mat.glow) for (const t of part.tris) {
      const g = p => [ox + (p[0] + max(0, p[2]) * .42) * scale, oy + (p[1] - max(0, p[2]) * .12) * ct * scale];
      raster(g(t[0]), g(t[1]), g(t[2]), w, h, i => { mask[i] = 1; });
    }
    for (let i = 0; i < w * h; i++) if (mask[i] && !out[i * 4 + 3]) out.set([12, 10, 30, 88], i * 4);
  }
  return { w, h, data: out };
};

VE.image = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
VE.blit = (dst, src, dx, dy, sx = 0, sy = 0, w = src.w, h = src.h) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = dx + x, Y = dy + y; if (X < 0 || Y < 0 || X >= dst.w || Y >= dst.h) continue;
    const s = ((sy + y) * src.w + sx + x) * 4, a = src.data[s + 3]; if (!a) continue;
    const d = (Y * dst.w + X) * 4;
    if (a === 255 || !dst.data[d + 3]) { for (let k = 0; k < 4; k++) dst.data[d + k] = src.data[s + k]; continue; }
    const f = a / 255; for (let k = 0; k < 3; k++) dst.data[d + k] = src.data[s + k] * f + dst.data[d + k] * (1 - f);
    dst.data[d + 3] = max(dst.data[d + 3], a);
  }
  return dst;
};
})();

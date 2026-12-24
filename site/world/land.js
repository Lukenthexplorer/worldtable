// Paints the world map from the same saved land grid as before: only the drawing changes, never the data.
// It replaces WorldCanvas.redraw from tiles.js. Load it after look/scene.js.
{
  const N = 256, M = N - 1, T = TILE, [DEEP, SHALLOW, ICE, SNOW, PEAK, GRASS, FOREST, JUNGLE, MIST, MOUNT, HILL, FARM, TOWN, SAND, ROCK, SWAMP, ROAD, RIVER, MARBLE, DOCK] = TERRAIN.keys();
  /* ----- repeating noise, made once ----- */
  const val = (s, cell) => { const o = new Float32Array(N * N), k = N / cell, f = t => t * t * (3 - 2 * t); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = x / cell | 0, b = y / cell | 0, u = f(x % cell / cell), v = f(y % cell / cell), h = (p, q) => hash(p % k + 11, q % k + 7, s); o[y * N + x] = (h(a, b) * (1 - u) + h(a + 1, b) * u) * (1 - v) + (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u) * v; } return o; };
  let Z; const noises = () => {
    if (Z) return Z; const a = val(1, 16), b = val(2, 16), a2 = val(3, 4), b2 = val(4, 4), c = val(5, 64), d = val(6, 32), e = val(7, 8), big = new Float32Array(N * N), wx = new Float32Array(N * N), wy = new Float32Array(N * N), rel = new Float32Array(N * N), crack = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { big[i] = c[i] * .5 + d[i] * .3 + e[i] * .2; wx[i] = (a[i] - .5) * 15 + (a2[i] - .5) * 5; wy[i] = (b[i] - .5) * 15 + (b2[i] - .5) * 5; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) rel[y * N + x] = big[(y - 3 & M) * N + (x - 3 & M)] - big[(y + 3 & M) * N + (x + 3 & M)];
    // distance to the edge between cells: ice floes, cracked rock
    const C = 16, G = N / C; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let p = 1e9, q = 1e9; const cx = x / C | 0, cy = y / C | 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const gx = cx + u, gy = cy + v, sx = (gx + hash(gx & G - 1, gy & G - 1, 21)) * C, sy = (gy + hash(gx & G - 1, gy & G - 1, 22)) * C, r = Math.hypot(sx - x, (sy - y) * 1.3); if (r < p) { q = p; p = r; } else if (r < q) q = r; } crack[y * N + x] = q - p; }
    return Z = {big, wx, wy, rel, crack};
  };
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16 - .5);
  /* ----- colours: [base, dark speck, light speck] ----- */
  const P = []; const pal = (t, ...c) => P[t] = c.map(rgb);
  pal(ICE, '#cfe6ee', '#b9d8e5', '#e9f6f9'); pal(SNOW, '#e6edf1', '#d6e1e9', '#f7fafb'); pal(PEAK, '#c3ced8', '#aebbc8', '#dde5ea'); pal(GRASS, '#84a552', '#77994a', '#93b35e'); pal(FOREST, '#5b8443', '#4e773b', '#68914c'); pal(JUNGLE, '#3a7038', '#306332', '#478043'); pal(MIST, '#4a7264', '#3f6659', '#588072');
  pal(MOUNT, '#8d8674', '#7c7565', '#9e9784'); pal(HILL, '#8c9857', '#7f8c4e', '#9ba663'); pal(FARM, '#c2ad63', '#b39d56', '#cfbc74'); pal(TOWN, '#a39478', '#93856b', '#b1a388'); pal(SAND, '#e0cd98', '#d3be87', '#ebdcae'); pal(ROCK, '#5a5a68', '#4b4b58', '#6a6a79'); pal(SWAMP, '#62784c', '#546a44', '#748a58'); pal(MARBLE, '#d3cdbb', '#c4bda9', '#e2ddce'); pal(DOCK, '#8d6340', '#7a5335', '#a07549'); P[ROAD] = P[GRASS]; P[RIVER] = P[DEEP] = P[SHALLOW] = P[GRASS];
  const SEA = ['#79c7c0', '#4fa9b1', '#358fa2', '#2a7892', '#206383', '#1a5273', '#154465', '#113a59'].map(rgb), FIELD = [['#cdb35c', '#b99d48'], ['#a9b159', '#939c49'], ['#d9c578', '#c6b062'], ['#8aa552', '#799447'], ['#a5845a', '#92724b'], ['#9db560', '#8ca452']].map(p => p.map(rgb));
  // what a cliff looks like where the land drops to the sea
  const CLIFF = []; for (const [t, c] of [[ICE, '#8fc0d6'], [SNOW, '#93abc0'], [PEAK, '#6d7f93'], [MOUNT, '#645c4e'], [ROCK, '#3a3a47'], [MIST, '#4f5a50'], [HILL, '#7b7350'], [MARBLE, '#a59f8d'], [TOWN, '#77694f'], [FOREST, '#7d7350'], [JUNGLE, '#6d6846']]) CLIFF[t] = rgb(c); const EARTH = rgb('#b59c68');
  const BEACH = new Set([GRASS, FARM, FOREST, JUNGLE, SAND, HILL]), HIGH = []; HIGH[PEAK] = 1; HIGH[MOUNT] = .72; HIGH[HILL] = .34; HIGH[ROCK] = .2; HIGH[MIST] = .22; HIGH[JUNGLE] = .14; HIGH[FOREST] = .14; HIGH[SNOW] = .16; HIGH[ICE] = .06;

  /* ----- little drawings, each with its own shadow ----- */
  let A; const shade = (im, w = .5, h = .16) => { const pad = Math.ceil(im.width * .3); return art(im.width + pad, im.height + 2, (p, g) => { g.fillStyle = '#0a182038'; g.beginPath(); g.ellipse(im.width * .62, im.height - 1, im.width * w, Math.max(1.5, im.width * h), 0, 0, 7); g.fill(); g.drawImage(im, 0, 0); }); };
  function peak(w, h, seed, L, D, S, SD, cap, K) { // a rocky point with ribs, lit from the left
    return shade(art(w, h, p => {
      const px = w * (.4 + .2 * hash(seed, 1)); let split = px, l = px, r = px;
      for (let y = 0; y < h; y++) { const t = (y + 1) / h, e = t ** .86; l = Math.max(0, px - px * e + (hash(y >> 1, seed, 2) - .5) * 2.4); r = Math.min(w - 1, px + (w - 1 - px) * e + (hash(y >> 1, seed, 3) - .5) * 2.4); split += (hash(y >> 1, seed, 4) - .42) * 1.7; split = Math.min(r - 1, Math.max(l + 1, split)); const a = Math.round(l), b = Math.round(r), m = Math.round(split);
        p(a, y, m - a, 1, L); p(m, y, b - m + 1, 1, D); for (let x = a; x <= b; x++) { const rib = Math.sin((x - px) / (1.2 + y * .16) * 2.1 + seed) + (hash(x, y >> 1, seed) - .5) * 1.3, snow = y < cap * h + Math.sin(x * 1.1 + seed) * h * .09; if (snow) p(x, y, 1, 1, x < m ? rib > 1 ? SD : S : rib > .3 ? D : SD); else if (rib > .85) p(x, y, 1, 1, K); else if (x < m && rib < -.9) p(x, y, 1, 1, S == '#fdfefe' && cap > .3 ? '#c7d3dc' : '#b6ad98'); } }
    }), .46, .09);
  }
  const leafy = (w, h, L, C, D, trunk) => shade(art(w, h, p => { p((w >> 1) - 1, h - 3, 2, 3, trunk); const H = h - 2; for (let y = 0; y < H; y++) { const t = (y + .5) / H * 2 - 1, r = Math.sqrt(1 - t * t) * w / 2, a = Math.round(w / 2 - r), b = Math.round(w / 2 + r); for (let x = a; x < b; x++) { const u = (x - w * .36) / w + (y - H * .3) / H + (hash(x >> 1, y >> 1, w) - .5) * .5; p(x, y, 1, 1, u < -.05 ? L : u < .42 ? C : D); } } }));
  const fir = (w, h, L, D, snow) => shade(art(w, h, p => { p((w >> 1) - 1, h - 2, 2, 2, '#4a3527'); for (let y = 0; y < h - 2; y++) { const q = y % 4, r = .7 + y / h * w * .42 + q * .35 - (q == 0 ? .8 : 0), a = Math.round(w / 2 - r), b = Math.round(w / 2 + r); p(a, y, b - a, 1, D); p(a, y, Math.ceil((b - a) * .5), 1, L); if (snow && q < 2) p(a, y, Math.ceil((b - a) * .7), 1, '#f2f7f9'); } }));
  const cot = (w, h, roof, dark, wall, wd) => shade(art(w, h, p => { const r = Math.ceil(h * .5); p(1, r, w - 2, h - r, wall); p(w - 3, r, 2, h - r, wd); p(0, 1, w, r, roof); p(1, 0, w - 2, 1, roof); p(0, r, w, 1, dark); p(w >> 1, 0, 1, r, dark); p(Math.floor(w / 2), 1, Math.ceil(w / 2), r - 1, dark); p(0, 1, Math.floor(w / 2), 1, '#ffffff40'); p(2, h - 3, 2, 3, '#4b3428'); if (w > 8) p(w - 4, r + 2, 1, 1, '#ffe39a'); }), .45, .1);
  const spiry = (w, h, roof, dark) => shade(art(w, h, p => { const c = w >> 1, r = Math.round(h * .38); p(1, r, w - 2, h - r, '#f1ecdd'); p(c + 1, r, w - c - 2, h - r, '#c9c3b0'); for (let y = 0; y < r; y++) { const q = y / r * (w / 2); p(Math.round(c - q), y, Math.max(1, Math.round(q)), 1, roof); p(c, y, Math.max(1, Math.round(q)), 1, dark); } p(0, r, w, 1, '#fffaf0'); for (let y = r + 3; y < h - 2; y += 4) p(c - 1, y, 1, 2, '#4d7389'); }), .4, .14);
  function drawings() {
    if (A) return A; const S = '#fdfefe', SD = '#b9cad8', sz = [[13, 9], [16, 12], [22, 17], [26, 19], [34, 27], [40, 32], [46, 34]];
    A = {
      peak: sz.map(([w, h], i) => peak(w, h, i + 1, '#9dabb8', '#64748a', S, SD, .62, '#55647a')), mount: sz.map(([w, h], i) => peak(w, h, i + 31, '#a89e88', '#6c6455', S, SD, i > 3 ? .26 : 0, '#575044')), ruddy: sz.map(([w, h], i) => peak(w, h, i + 51, '#98917a', '#5e5a4c', S, SD, i > 4 ? .16 : 0, '#4b483d')),
      hill: [[15, 7], [19, 9], [23, 10]].map(([w, h], i) => art(w, h, p => { for (let y = 0; y < h; y++) { const r = Math.sqrt(1 - (1 - (y + .6) / h) ** 2) * w / 2; for (let x = Math.round(w / 2 - r); x < w / 2 + r; x++) p(x, y, 1, 1, x + (hash(x, y, i) - .5) * 5 < w * .55 ? y < 2 ? '#adb873' : '#9ba65f' : y > h * .6 ? '#74813f' : '#8a9650'); } })),
      tree: [leafy(9, 10, '#83b45a', '#558f43', '#38693a', '#5d4129'), leafy(10, 11, '#79ab51', '#4c873f', '#336336', '#5d4129'), leafy(8, 9, '#90ba5c', '#629a48', '#437440', '#5d4129'), fir(8, 12, '#4f8a4d', '#30613b')], fir: [fir(8, 13, '#5b8a6a', '#35604c', 1), fir(7, 10, '#5b8a6a', '#35604c', 1), fir(9, 15, '#4c7d60', '#2d5644', 1)],
      jungle: [leafy(11, 11, '#5da54c', '#32803d', '#1d5630', '#4a3622'), leafy(9, 9, '#74b552', '#3f8c40', '#25633a', '#4a3622'), shade(palm(0)), leafy(12, 13, '#4a9847', '#287238', '#174a2b', '#4a3622'), shade(palm(1))],
      mist: [leafy(12, 14, '#78ab96', '#437c6b', '#264f45', '#3f3a35'), fir(10, 17, '#558f7c', '#295447'), leafy(10, 11, '#6a9f8a', '#3a6f60', '#214a40', '#3f3a35'), fir(9, 14, '#5f9a86', '#30604f')], bush: [leafy(6, 5, '#8db55f', '#649646', '#477a3c', '#649646'), leafy(5, 4, '#9cbf6a', '#719f4e', '#55873f', '#719f4e')],
      house: [['#b9573d', '#8a3d2c'], ['#7d8c99', '#596672'], ['#c17a45', '#925529'], ['#a5503c', '#7a3829'], ['#4f7f8c', '#365e6b']].flatMap(([r, d]) => [cot(8, 8, r, d, '#eadfc4', '#c3b190'), cot(10, 9, r, d, '#e4d5b4', '#b9a580')]), fine: [['#5a9db6', '#3b7690'], ['#c9a14f', '#9a7734'], ['#ded8c6', '#b3ac98']].flatMap(([r, d]) => [cot(8, 8, r, d, '#f5f1e4', '#cfc8b4'), cot(10, 10, r, d, '#f5f1e4', '#cfc8b4')]),
      spire: [spiry(6, 14, '#5fb0c9', '#38809b'), spiry(6, 17, '#d2a956', '#9a7734'), spiry(7, 21, '#4e9fbd', '#2f7391'), spiry(8, 25, '#5fb0c9', '#38809b')], mill: [shade(art(13, 15, p => { p(4, 5, 5, 10, '#e9dfc6'); p(7, 5, 2, 10, '#bfae8a'); p(4, 3, 5, 3, '#a5503c'); for (let i = 0; i < 6; i++) { p(i, i, 1, 2, '#f6f0df'); p(12 - i, i, 1, 2, '#f6f0df'); p(i, 12 - i, 1, 1, '#d8ceb4'); p(12 - i, 12 - i, 1, 1, '#d8ceb4'); } p(5, 5, 2, 2, '#5b4030'); p(5, 12, 2, 3, '#5b4030'); }))],
      rock: [peak(9, 8, 71, '#7d7d8d', '#454550', S, SD, 0, '#383842'), peak(13, 12, 72, '#777788', '#3f3f4a', S, SD, .1, '#33333d'), peak(17, 16, 73, '#7d7d8d', '#41414d', S, SD, .2, '#33333d')], berg: [peak(11, 8, 81, '#e6f5fa', '#94c3d8', S, '#bfe0ec', .5, '#a9d2e2')],
      reed: [art(9, 7, p => { for (const [x, y] of [[1, 2], [3, 0], [5, 3], [7, 1]]) { p(x, y, 1, 7 - y, '#a2b268'); p(x, y, 1, 2, '#7a5a35'); } }), leafy(7, 7, '#8a9c5c', '#637848', '#475b3c', '#4a3a2c')], stone: [art(4, 3, p => { p(0, 1, 4, 2, '#8f8d80'); p(1, 0, 2, 1, '#b9b6a6'); p(0, 2, 4, 1, '#63614f'); })]
    }; return A;
  }

  /* ----- what every square needs to know about the squares around it ----- */
  const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function reach(w, h, from, cap) { const d = new Uint8Array(w * h).fill(cap), q = []; for (let i = 0; i < d.length; i++) if (from(i)) { d[i] = 0; q.push(i); } for (let k = 0; k < q.length; k++) { const i = q[k], x = i % w, v = d[i] + 1; if (v >= cap) continue; if (x && d[i - 1] > v) { d[i - 1] = v; q.push(i - 1); } if (x < w - 1 && d[i + 1] > v) { d[i + 1] = v; q.push(i + 1); } if (i >= w && d[i - w] > v) { d[i - w] = v; q.push(i - w); } if (i + w < d.length && d[i + w] > v) { d[i + w] = v; q.push(i + w); } } return d; }
  function blur(a, w, h) { const o = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = (u ? 1 : 2) * (v ? 1 : 2); s += a[Y * w + X] * k; n += k; } o[y * w + x] = s / n; } return o; }
  // roads and rivers painted two squares wide become one line; anything three wide stays a lake or a square
  function thin(G, w, h) {
    const L = new Int8Array(w * h).fill(-1); for (const t of [RIVER, ROAD]) { const a = (x, y) => x >= 0 && y >= 0 && x < w && y < h && G[y * w + x] == t, full = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y)) { L[y * w + x] = t; let k = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) k += a(x + u, y + v); if (k == 9) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) full[(y + v) * w + x + u] = 1; }
      const o = (x, y) => x >= 0 && y >= 0 && x < w && y < h && L[y * w + x] == t ? 1 : 0, ring = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!o(x, y) || full[y * w + x]) continue; const n = ring.map(([u, v]) => o(x + u, y + v)), k = n.reduce((p, q) => p + q); if (k < 2) continue; let c = 0; for (let i = 0; i < 8; i += 2) if (!n[i] && (n[i + 1] || n[(i + 2) % 8])) c++; if (c == 1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => { const q = x + u, r = y + v, z = q < 0 || r < 0 || q >= w || r >= h ? -1 : G[r * w + q]; return z == t || t == RIVER ? z != ROAD && z != DEEP && z != SHALLOW : z != RIVER && z != TOWN && z != MARBLE; })) L[y * w + x] = -1; }
    } return L;
  }
  function survey(c) {
    const {w, h, grid: G} = c, B = G.slice(), at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1 : G[y * w + x];
    // roads and rivers are thin lines over whatever land lies beside them
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = G[y * w + x]; if (t != ROAD && t != RIVER) continue; let best = GRASS, n = 0; const seen = {}; for (let r = 1; r < 4 && !n; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const k = at(x + u, y + v); if (k < ICE || k == ROAD || k == RIVER || k == TOWN || k == MARBLE) continue; seen[k] = (seen[k] || 0) + 1; if (seen[k] > n) { n = seen[k]; best = k; } } B[y * w + x] = best; }
    const land = reach(w, h, i => B[i] > SHALLOW, 9), wet = reach(w, h, i => B[i] < ICE, 9), cold = reach(w, h, i => B[i] == SNOW || B[i] == PEAK && i / w < h * .4 || B[i] == ICE, 6), rocky = reach(w, h, i => B[i] != PEAK && B[i] != MOUNT, 7), city = reach(w, h, i => B[i] != MARBLE && B[i] != TOWN, 9);
    let e = new Float32Array(w * h), d = new Float32Array(w * h); for (let i = 0; i < e.length; i++) { const t = B[i], hi = HIGH[t] || .1; e[i] = t < ICE ? 0 : t == PEAK || t == MOUNT ? hi + Math.min(5, rocky[i]) * .08 : hi + Math.min(3, wet[i]) * .03; d[i] = t < ICE ? Math.min(1, land[i] / 8) * (t == DEEP ? 1 : .62) + (t == DEEP ? .1 : 0) : t == ICE ? .2 : 0; }
    e = blur(e, w, h); d = blur(d, w, h); const s = new Float32Array(w * h), g = (x, y) => e[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s[y * w + x] = Math.max(-.4, Math.min(.13, (g(x + 1, y) - g(x - 1, y) + g(x, y + 1) - g(x, y - 1)) * .8));
    return {B, d, s, cold, rocky, city, wet, L: thin(G, w, h)};
  }

  WorldCanvas.prototype.redraw = function (x0 = 0, y0 = 0, x1 = this.w - 1, y1 = this.h - 1) {
    this.fresh = true; const {w, h, g, grid} = this, F = survey(this), {B, d: DP, s: SH} = F, {big, wx: NX, wy: NY, rel, crack} = noises(), O = drawings();
    x0 = Math.max(0, x0 - 5); y0 = Math.max(0, y0 - 5); x1 = Math.min(w - 1, x1 + 5); y1 = Math.min(h - 1, y1 + 6);
    const X = x0 * T, Y = y0 * T, W = (x1 - x0 + 1) * T, H = (y1 - y0 + 1) * T, R = 6, S = W + R * 2, pick = new Uint8Array(S * (H + R * 2)), mx = w * T - 1, my = h * T - 1;
    for (let j = 0, q = 0; j < H + R * 2; j++) { const wy = Y + j - R; for (let i = 0; i < S; i++, q++) { const wx = X + i - R, n = (wy & M) << 8 | wx & M; let a = wx + NX[n], b = wy + NY[n]; a = a < 0 ? 0 : a > mx ? mx : a; b = b < 0 ? 0 : b > my ? my : b; pick[q] = B[(b / T | 0) * w + (a / T | 0)]; } }
    const im = g.createImageData(W, H), D = im.data, lx = new Int32Array(W), lf = new Float32Array(W); for (let i = 0; i < W; i++) { const v = Math.min(w - 1, Math.max(0, (X + i + .5) / T - .5)); lx[i] = Math.min(w - 2, v | 0); lf[i] = v - lx[i]; }
    for (let j = 0, k = 0; j < H; j++) {
      const wy = Y + j, fy = Math.min(h - 1, Math.max(0, (wy + .5) / T - .5)), ty = Math.min(h - 2, fy | 0), v = fy - ty, row = ty * w; let q = (j + R) * S + R;
      for (let i = 0; i < W; i++, k += 4, q++) {
        const t = pick[q], wx = X + i, n = (wy & M) << 8 | wx & M, a = row + lx[i], u = lf[i], u1 = 1 - u, dit = BAY[(wy & 3) << 2 | wx & 3], sp = hash(wx >> 1, wy >> 1, 9); let r, G, b;
        if (t < ICE) { // sea: gets darker away from the shore, with a line of foam
          const dp = (DP[a] * u1 + DP[a + 1] * u) * (1 - v) + (DP[a + w] * u1 + DP[a + w + 1] * u) * v; let l = dp * 7.2 * (.72 + big[(wy >> 1 & M) << 8 | wx >> 1 & M] * .62) + (big[n] - .5) * 1.5 + dit * .9; l = l < 0 ? 0 : l > 7 ? 7 : l | 0; [r, G, b] = SEA[l];
          if (pick[q - 1] >= ICE || pick[q + 1] >= ICE || pick[q - S] >= ICE || pick[q + S] >= ICE) { r = 226; G = 243; b = 238; } else if ((pick[q - 4] >= ICE || pick[q + 4] >= ICE || pick[q - 4 * S] >= ICE || pick[q + 4 * S] >= ICE) && sp > .45) { r += 48; G += 40; b += 34; }
        } else {
          const p = P[t]; let c = p[sp < .15 ? 1 : sp > .87 ? 2 : 0], f = 1; const bg = big[n];
          if (t == FARM) { const a1 = wx + NX[n] * .35 + (wy >> 5) * 17, ry = wy + NY[n] * .35, cw = 44, cx = Math.floor(a1 / cw), oy = ry + hash(cx, 3, 4) * 30, cy = Math.floor(oy / 28), F2 = FIELD[Math.floor(hash(cx, cy, 5) * 6)], gx = a1 - cx * cw, gy = oy - cy * 28; c = (hash(cx, cy, 6) < .5 ? gx % 4 < 2 : gy % 4 < 2) ? F2[0] : F2[1]; if (gx < 2 || gy < 2) { c = P[FOREST][sp < .5 ? 0 : 1]; f = .92; } }
          else if (t == ICE) { if (crack[n] < 1.6 + (bg - .35) * 5) c = SEA[2]; else if (crack[n] < 3.2 + (bg - .35) * 5) c = p[2]; }
          else if (t == SNOW) { if (bg < .42) f = .955; if (bg < .33) f = .92; }
          else if (t == ROCK) { if (crack[n] < 1.1) f = .72; else if (bg + (sp - .5) * .025 > .6) c = P[SNOW][sp < .2 ? 1 : 0], f = .93; else if (bg > .52) f = 1.1; }
          else if (t == SWAMP) { if (bg < .43) { c = SEA[4]; f = 1; r = 0; c = bg < .4 ? [62, 92, 88] : [84, 108, 82]; } }
          else if (t == MARBLE || t == TOWN) { const e = pick[q - 4] != t && pick[q - 4] != TOWN || pick[q + 4] != t && pick[q + 4] != TOWN || pick[q - 4 * S] != t && pick[q - 4 * S] != TOWN || pick[q + 4 * S] != t && pick[q + 4 * S] != TOWN; if (t == MARBLE && e) { c = (wx + wy) % 6 < 3 ? [250, 246, 234] : [214, 207, 190]; if (pick[q - S * 2] != t && pick[q - S * 2] != TOWN) f = 1.02; } else if ((wx + 3) % 6 < 1 || wy % 5 < 1) f = .94; }
          else if (t == GRASS || t == HILL) f = bg > .6 ? 1.07 : bg < .38 ? .93 : 1; else if (bg < .4) f = .93;
          let l = (SH[a] * u1 + SH[a + 1] * u) * (1 - v) + (SH[a + w] * u1 + SH[a + w + 1] * u) * v; l = 1 + l * (t == SNOW ? .75 : 1.05) + rel[n] * -1.1 * (t == MOUNT || t == PEAK || t == HILL ? 1 : .45); l = Math.round(l * 14 + dit) / 14 * f; r = c[0] * l; G = c[1] * l; b = c[2] * l;
          if (pick[q + S] < ICE || pick[q + 2 * S] < ICE || pick[q + 3 * S] < ICE || pick[q + 4 * S] < ICE) { const e = CLIFF[t] || EARTH, m = pick[q + S] < ICE ? .7 : pick[q + 4 * S] < ICE && pick[q + 3 * S] >= ICE ? 1.18 : wx % 5 < 1 ? .82 : .95; r = e[0] * m; G = e[1] * m; b = e[2] * m; }
          else if (BEACH.has(t) && (pick[q + 6 * S] < ICE || pick[q - 5] < ICE || pick[q + 5] < ICE || pick[q - 4 * S] < ICE || pick[q - 3] < ICE || pick[q + 3] < ICE)) { const e = P[SAND][sp < .15 ? 1 : sp > .85 ? 2 : 0]; r = e[0]; G = e[1]; b = e[2]; }
        }
        D[k] = r; D[k + 1] = G; D[k + 2] = b; D[k + 3] = 255;
      }
    }
    g.putImageData(im, X, Y); g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.imageSmoothingEnabled = false;
    lines(this, F, x0 - 2, y0 - 2, x1 + 2, y1 + 2);
    /* things that stand on the land, from the back to the front */
    const at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1 : grid[y * w + x], list = [], add = (im, x, y) => list.push([im, Math.round(x - im.width * .4), Math.round(y - im.height), y]);
    const some = (l, x, y, s) => l[Math.floor(hash(x, y, s) * l.length)];
    for (let y = Math.max(0, y0 - 2); y <= Math.min(h - 1, y1 + 4); y++) {
      for (let x = Math.max(0, x0 - 4); x <= Math.min(w - 1, x1 + 3); x++) {
        const i = y * w + x, t = grid[i]; if (t < ICE || t == ROAD || t == RIVER || t == SAND || t == DOCK) continue; const r = hash(x, y, 3), px = x * T + 6 + (hash(x, y, 6) - .5) * 9, py = y * T + 9 + (hash(x, y, 7) - .5) * 6, bg = big[(y * T & M) << 8 | x * T & M];
        if (t == PEAK || t == MOUNT) { const D = F.rocky[i], l = t == PEAK ? O.peak : F.wet[i] > 2 && x > w * .6 ? O.ruddy : O.mount; if (D > 2 && r < .17) add(l[4 + Math.floor(hash(x, y, 4) * 3)], px, py + 5); else if (D > 1 && r < .42) add(l[2 + Math.floor(hash(x, y, 4) * 2)], px, py + 3); else if (r < .62) add(l[Math.floor(hash(x, y, 4) * 2)], px, py + 1); continue; }
        if (t == FOREST || t == JUNGLE || t == MIST) { if (bg > .67 && t == FOREST) { if (r < .2) add(some(O.bush, x, y, 4), px, py); continue; } const l = t == JUNGLE ? O.jungle : t == MIST ? O.mist : F.cold[i] < 4 ? O.fir : O.tree; for (let n = 0; n < 2; n++) if (hash(x, y, 30 + n) < (t == MIST ? .62 : .8)) add(some(l, x, y, 34 + n), x * T + n * 6 + 3 + (hash(x, y, 36 + n) - .5) * 5, y * T + 7 + n * 3 + (hash(x, y, 38 + n) - .5) * 8); continue; }
        if (t == HILL) { if (r < .4) add(some(O.hill, x, y, 4), px, py); else if (r > .93) add(some(O.tree, x, y, 4), px, py); }
        else if (t == GRASS) { if (r < .035 || bg > .62 && r < .16) add(some(O.tree, x, y, 4), px, py); else if (r < .09) add(some(O.bush, x, y, 4), px, py); else if (r > .985) add(O.stone[0], px, py); else if (r > .975 && F.wet[i] > 3) add(some(O.house, x, y, 4), px, py); }
        else if (t == FARM) { if (r < .035) add(some(O.house, x, y, 4), px, py); else if (r < .042) add(O.mill[0], px, py); else if (r < .1) add(some(O.tree, x, y, 4), px, py); }
        else if (t == SNOW) { if (bg > .56 && r < .5) add(some(O.fir, x, y, 4), px, py); else if (r < .03) add(some(O.fir, x, y, 4), px, py); else if (r > .985) add(O.berg[0], px, py); }
        else if (t == ROCK) { if (r < .1) add(O.rock[2], px, py); else if (r < .3) add(O.rock[Math.floor(hash(x, y, 4) * 2)], px, py); }
        else if (t == SWAMP) { if (r < .5) add(some(O.reed, x, y, 4), px, py); } else if (t == ICE && r > .985) add(O.berg[0], px, py);
      }
      // towns stand in rows along their streets
      const lotY = 11; for (let ly = Math.ceil(y * T / lotY) * lotY; ly < (y + 1) * T; ly += lotY) { const n = ly / lotY; if (n % 4 == 3) continue; for (let lx = Math.floor((x0 - 2) * T / 10) * 10; lx < (x1 + 2) * T; lx += 10) { const c = lx / 10, tx = lx / T | 0, t = at(tx, y); if (t != TOWN && t != MARBLE || (c + (n >> 2)) % 6 == 0) continue; const r = hash(c, n, 12), D = F.city[y * w + tx], X2 = lx + 4 + (hash(c, n, 13) - .5) * 2, Y2 = ly + 6 + (hash(c, n, 14) - .5) * 2; if (at(tx, y + 1) < ICE || at(tx, y - 1) == ROAD) continue; if (t == TOWN) { if (r < .84) add(some(O.house, c, n, 15), X2, Y2); else if (r > .95) add(some(O.tree, c, n, 15), X2, Y2); } else if (r < (D > 6 ? .42 : D > 3 ? .2 : .06)) add(O.spire[Math.min(3, Math.floor(hash(c, n, 16) * 2 + (D > 5 ? 2 : 0)))], X2, Y2); else if (r < .93) add(some(O.fine, c, n, 15), X2, Y2); else if (r > .955) add(some(O.tree, c, n, 15), X2, Y2); } }
    }
    list.sort((a, b) => a[3] - b[3] || a[1] - b[1]); for (const [im, x, y] of list) if (x + im.width > X && y + im.height > Y && x < X + W && y < Y + H) g.drawImage(im, x, y); g.restore();
  };

  /* ----- roads, rivers and the bridges where they meet ----- */
  function lines(c, F, x0, y0, x1, y1) {
    const {g, w, h, grid} = c, at = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return -1; const i = y * w + x, t = grid[i]; return t == ROAD || t == RIVER ? F.L[i] : t; }, mid = (x, y) => [x * T + 6 + (hash(x, y, 41) - .5) * 5, y * T + 6 + (hash(x, y, 42) - .5) * 5];
    const dot = (x, y, r, col) => { g.fillStyle = col; const a = Math.round(x - r), b = Math.round(y - r), d = Math.round(r * 2); if (d < 3) return g.fillRect(a, b, d, d); g.fillRect(a + 1, b, d - 2, d); g.fillRect(a, b + 1, d, d - 2); }, run = (a, m, b, r, col, dash) => { const n = Math.ceil(Math.hypot(a[0] - m[0], a[1] - m[1]) + Math.hypot(b[0] - m[0], b[1] - m[1])); for (let i = 0; i <= n; i++) { if (dash && i % 5 > 1) continue; const t = i / n, u = 1 - t; dot(u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], r, col); } };
    const across = (x, y, t) => [[1, 0], [0, 1], [1, 1], [1, -1]].find(([u, v]) => at(x + u, y + v) == t && at(x - u, y - v) == t);
    const bridges = [];
    for (const [t, looks] of [[RIVER, [[3.5, '#5d7a55'], [2.6, '#2f86ab'], [1, '#5aa9c6']]], [ROAD, [[2.6, '#8b744f'], [1.6, '#d2b684'], [.6, '#e6d0a4', 1]]]]) {
      const segs = [], other = t == RIVER ? ROAD : RIVER;
      for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
        const k = at(x, y), over = k == other && across(x, y, t); if (k != t && !over) continue; const m = mid(x, y); if (over) { const [u, v] = over; segs.push([mid(x - u, y - v), m, mid(x + u, y + v)]); if (t == RIVER) bridges.push([m, [v ? 1 : 0, u ? 1 : 0]]); else bridges.push([m, over]); continue; }
        const near = []; for (const [u, v] of STEPS) if (at(x + u, y + v) == t) near.push([x + u, y + v]); for (const u of [-1, 1]) for (const v of [-1, 1]) if (at(x + u, y + v) == t && at(x + u, y) != t && at(x, y + v) != t) near.push([x + u, y + v]);
        if (near.length < 2) for (const [u, v] of STEPS) { const q = at(x + u, y + v); if (t == RIVER ? q == DEEP || q == SHALLOW : q == TOWN || q == MARBLE) { near.push([x + u, y + v, 1]); break; } }
        const ends = near.map(([a, b, full]) => { const e = mid(a, b); return full ? e : [(e[0] + m[0]) / 2, (e[1] + m[1]) / 2]; }); if (!ends.length) segs.push([m, m, m]); else if (ends.length == 2) segs.push([ends[0], m, ends[1]]); else for (const e of ends) segs.push([e, m, m]);
        if (at(x + 1, y) == t && at(x, y + 1) == t && at(x + 1, y + 1) == t) segs.push([m, mid(x + 1, y + 1), mid(x + 1, y + 1), 5]);
      }
      for (const [r, col, dash] of looks) for (const [a, m, b, wide] of segs) run(a, m, b, wide && !dash ? wide + r - 2 : r, col, dash);
    }
    for (const [[x, y], [u, v]] of bridges) for (let i = -6; i <= 6; i++) { const a = Math.round(x + u * i), b = Math.round(y + v * i); g.fillStyle = i % 3 ? '#a77b4d' : '#7f5936'; u ? (g.fillRect(a, b - 2, 1, 5), g.fillStyle = '#5b4030', g.fillRect(a, b - 3, 1, 1), g.fillRect(a, b + 3, 1, 1)) : (g.fillRect(a - 2, b, 5, 1), g.fillStyle = '#5b4030', g.fillRect(a - 3, b, 1, 1), g.fillRect(a + 3, b, 1, 1)); }
  }
  // paint it again if the land was already there when this file loaded
  if (typeof map != 'undefined' && map.world) { map.world.redraw(); map.dirty = true; }
}

// Reads a character picture: cuts the character out, finds face, hair and clothes, and guesses the parts
// for a sprite in the game's style. Everything runs in the browser, so pictures are never sent anywhere.
const SpriteRead = (() => {
  const HERE = new URL('.', document.currentScript.src).href, MAX = 512;
  const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, LIN = Float32Array.from({length: 256}, (_, i) => lin(i));
  const lab = (r, g, b) => {
    r = LIN[r]; g = LIN[g]; b = LIN[b];
    const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b);
    return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s];
  };
  const gam = c => Math.round(255 * Math.min(1, Math.max(0, c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)));
  const unlab = ([L, a, b]) => { const l = (L + .3963 * a + .2158 * b) ** 3, m = (L - .1056 * a - .0639 * b) ** 3, s = (L - .0895 * a - 1.2915 * b) ** 3; return [gam(4.0767 * l - 3.3077 * m + .231 * s), gam(-1.2684 * l + 2.6098 * m - .3413 * s), gam(-.0042 * l - .7034 * m + 1.7076 * s)]; };
  const hex = c => '#' + unlab(c).map(v => v.toString(16).padStart(2, '0')).join('');
  const unhex = h => lab(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const far = (a, b) => Math.hypot((a[0] - b[0]) * .8, a[1] - b[1], a[2] - b[2]), chroma = c => Math.hypot(c[1], c[2]), hue = c => (Math.atan2(c[2], c[1]) * 180 / Math.PI + 360) % 360;
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
  const ctx = c => c.getContext('2d', {willReadFrequently: true});

  // groups colours; returns [{c, n}] with the biggest group first. The start is fixed, so the same picture gives the same result.
  function groups(list, k, rounds = 8) {
    if (!list.length) return []; const step = Math.max(1, Math.floor(list.length / 6000)), P = list.filter((_, i) => i % step == 0), C = [P[P.length >> 1].slice()], d = P.map(() => Infinity);
    while (C.length < k) { let best = 0, at = 0; P.forEach((p, i) => { d[i] = Math.min(d[i], far(p, C.at(-1))); if (d[i] > best) { best = d[i]; at = i; } }); if (best < .02) break; C.push(P[at].slice()); }
    let n; for (let r = 0; r < rounds; r++) { const s = C.map(() => [0, 0, 0]); n = C.map(() => 0); for (const p of P) { let b = 0, bd = 9; C.forEach((c, i) => { const e = far(p, c); if (e < bd) { bd = e; b = i; } }); n[b]++; for (let j = 0; j < 3; j++) s[b][j] += p[j]; } C.forEach((c, i) => { if (n[i]) for (let j = 0; j < 3; j++) c[j] = s[i][j] / n[i]; }); }
    return C.map((c, i) => ({c, n: n[i] / P.length})).filter(g => g.n).sort((a, b) => b.n - a.n);
  }
  const middle = list => { if (!list.length) return null; const s = [...list].sort((a, b) => a[0] - b[0]), cut = s.slice(s.length * .35 | 0, Math.max(1, s.length * .85 | 0)); return [0, 1, 2].map(j => { const v = cut.map(p => p[j]).sort((a, b) => a - b); return v[v.length >> 1]; }); };

  /* ---------- the two small models ---------- */
  const script = src => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), {src, onload: ok, onerror: () => no(Error('load ' + src))})));
  async function bytes(name, tell) {
    const r = await fetch(HERE + 'ai/' + name); if (!r.ok) throw Error(name + ' ' + r.status); const all = [], rd = r.body.getReader(); let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; all.push(value); n += value.length; tell(n); } const out = new Uint8Array(n); let o = 0; for (const a of all) { out.set(a, o); o += a.length; } return out;
  }
  let cutter, parter; const SIZE = {'cutout.bin': 4574861, 'ort.wasm': 11246032, 'parts.bin': 16371837}, got = {}; let onLoad = () => { };
  const track = n => v => { got[n] = v; onLoad(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / Object.values(SIZE).reduce((a, b) => a + b, 0))); };
  const getCutter = () => cutter ||= (async () => {
    const [model, wasm] = await Promise.all([bytes('cutout.bin', track('cutout.bin')), bytes('ort.wasm', track('ort.wasm')), script(HERE + 'ai/ort.js')]);
    const e = ort.env.wasm; e.numThreads = 1; e.wasmBinary = wasm.buffer; e.wasmPaths = {mjs: HERE + 'ai/ort-loader.js'}; return ort.InferenceSession.create(model, {executionProviders: ['wasm']});
  })().catch(e => { cutter = null; throw e; });
  const getParter = () => parter ||= (async () => {
    const [V, model] = await Promise.all([import(HERE + 'ai/vision.js'), bytes('parts.bin', track('parts.bin'))]);
    return V.ImageSegmenter.createFromOptions({wasmLoaderPath: HERE + 'ai/vision_wasm_internal.js', wasmBinaryPath: HERE + 'ai/vision_wasm_internal.wasm'}, {baseOptions: {modelAssetBuffer: model, delegate: 'CPU'}, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false});
  })().catch(e => { parter = null; throw e; });

  async function smartMask(c) {
    const S = await getCutter(), Z = 320, q = ctx(canvas(Z, Z)); q.fillStyle = '#808080'; q.fillRect(0, 0, Z, Z); q.drawImage(c, 0, 0, Z, Z); const d = q.getImageData(0, 0, Z, Z).data, f = new Float32Array(3 * Z * Z), M = [.485, .456, .406], D = [.229, .224, .225]; let mx = 1;
    for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > mx) mx = d[i];
    for (let p = 0; p < Z * Z; p++) for (let k = 0; k < 3; k++) f[k * Z * Z + p] = (d[p * 4 + k] / mx - M[k]) / D[k];
    const a = (await S.run({[S.inputNames[0]]: new ort.Tensor('float32', f, [1, 3, Z, Z])}))[S.outputNames[0]].data; let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const im = q.createImageData(Z, Z); for (let p = 0; p < Z * Z; p++) im.data[p * 4 + 3] = 255 * (a[p] - lo) / (hi - lo || 1); q.putImageData(im, 0, 0);
    const o = ctx(canvas(c.width, c.height)); o.imageSmoothingQuality = 'high'; o.drawImage(q.canvas, 0, 0, c.width, c.height); const od = o.getImageData(0, 0, c.width, c.height).data, m = new Uint8Array(c.width * c.height); for (let i = 0; i < m.length; i++) m[i] = od[i * 4 + 3] > 118 ? 1 : 0; return m;
  }
  // how much of the picture's edge is one plain colour, and that background filled inwards from the edge
  function plainMask(d, w, h, tol = .075) {
    const at = i => lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), edge = []; for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x); for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
    const G = groups(edge.map(at), 4), bg = [G[0].c, ...G.slice(1).filter(g => g.n > .12 && far(g.c, G[0].c) < .16).map(g => g.c)], near = i => { const c = at(i); return bg.some(b => far(b, c) < tol); };
    const m = new Uint8Array(w * h).fill(1), q = edge.filter(near), share = q.length / edge.length; for (const i of q) m[i] = 0;
    while (q.length) { const i = q.pop(), x = i % w; for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && m[n] && near(n)) { m[n] = 0; q.push(n); } } return {m, share};
  }
  // keeps the main piece and anything sizeable, fills pinholes
  function tidy(m, w, h) {
    const id = new Int32Array(w * h), size = [0]; for (let s = 0; s < w * h; s++) { if (id[s]) continue; const v = m[s], n = size.length, q = [s]; id[s] = n; let c = 0; while (q.length) { const i = q.pop(), x = i % w; c++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !id[j] && m[j] == v) { id[j] = n; q.push(j); } } size.push(c); }
    let top = 0; for (let i = 0; i < w * h; i++) if (m[i] && size[id[i]] > top) top = size[id[i]]; for (let i = 0; i < w * h; i++) { const c = size[id[i]]; if (m[i] ? c < top * .06 : c < w * h * .0006) m[i] ^= 1; } return m;
  }

  /* ---------- opening a picture ---------- */
  async function open(file, box) {
    const im = file instanceof HTMLCanvasElement ? file : await createImageBitmap(file).catch(() => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }));
    const [bx, by, bw, bh] = box || [0, 0, im.width, im.height], k = Math.min(1, MAX / Math.max(bw, bh)), c = canvas(Math.max(8, bw * k | 0), Math.max(8, bh * k | 0)), g = ctx(c); g.imageSmoothingQuality = 'high'; g.drawImage(im, bx, by, bw, bh, 0, 0, c.width, c.height); return c;
  }
  async function cut(c, note = () => { }) {
    const w = c.width, h = c.height, d = ctx(c).getImageData(0, 0, w, h).data; let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) clear++;
    if (clear > w * h * .04) { const m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0; return {mask: tidy(m, w, h), how: 'clear'}; }
    const P = plainMask(d, w, h), left = P.m.reduce((a, v) => a + v, 0) / (w * h);
    try { onLoad = note; const s = await smartMask(c), n = s.reduce((a, v) => a + v, 0);
      // on a plain background the fill has crisper edges, so use it where the two agree
      if (P.share > .9 && left > .04 && left < .85) { let both = 0, either = 0; for (let i = 0; i < s.length; i++) { both += s[i] & P.m[i]; either += s[i] | P.m[i]; } if (both / either > .8) return {mask: tidy(P.m, w, h), how: 'plain'}; }
      if (n > w * h * .02) return {mask: tidy(s, w, h), how: 'smart'}; } catch (e) { console.warn('cutout', e); return {mask: tidy(left > .03 ? P.m : P.m.fill(1), w, h), how: P.share > .6 ? 'plain' : 'basic'}; }
    return {mask: tidy(left > .03 ? P.m : P.m.fill(1), w, h), how: 'plain'};
  }
  // 1 hair, 2 skin, 3 face, 4 clothes, 5 other things such as hats and weapons
  async function parts(c, mask) {
    try { const S = await getParter(), flat = canvas(c.width, c.height), g = ctx(flat); g.fillStyle = '#8a8f94'; g.fillRect(0, 0, c.width, c.height); g.drawImage(cutout(c, mask), 0, 0);
      const r = S.segment(flat), m = r.categoryMask, a = m.getAsUint8Array(), out = new Uint8Array(c.width * c.height); for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) out[y * c.width + x] = a[(y * m.height / c.height | 0) * m.width + (x * m.width / c.width | 0)]; r.close?.(); return out;
    } catch (e) { console.warn('parts', e); return null; }
  }
  function cutout(c, mask) { const o = canvas(c.width, c.height), g = ctx(o), im = ctx(c).getImageData(0, 0, c.width, c.height); for (let i = 0; i < mask.length; i++) if (!mask[i]) im.data[i * 4 + 3] = 0; g.putImageData(im, 0, 0); return o; }

  /* ---------- where things are ---------- */
  function measure(c, mask, kind) {
    const w = c.width, h = c.height; let top = h, foot = 0, l = w, r = 0, n = 0; const rows = new Int32Array(h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { rows[y]++; n++; if (x < l) l = x; if (x > r) r = x; } if (!n) return null;
    for (let y = 0; y < h; y++) if (rows[y] > 2) { top = Math.min(top, y); foot = y; } const H = foot - top + 1; let face = null, faces = 0;
    if (kind) { // the biggest blob of face
      const seen = new Uint8Array(w * h); let best = 0; for (let s = 0; s < w * h; s++) { if (seen[s] || kind[s] != 3 || !mask[s]) continue; const q = [s], b = {x0: w, y0: h, x1: 0, y1: 0, n: 0}; seen[s] = 1; while (q.length) { const i = q.pop(), x = i % w, y = i / w | 0; b.n++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && kind[j] == 3 && mask[j]) { seen[j] = 1; q.push(j); } } if (b.n > n * .0025 && b.y1 - b.y0 > (b.x1 - b.x0) * .7) faces++; const score = b.n * Math.max(.02, 1 - 2.4 * (b.y0 - top) / H); if (score > best) { best = score; face = b; } }
      if (face && (face.n < n * .003 || face.y0 - top > H * .4)) face = null;
    }
    const found = !!face; if (!face) { // no face found: a creature or a closed helmet. Take the top of the figure as its head.
      const hh = H * .2; let sx = 0, sn = 0; for (let y = top; y < top + hh; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { sx += x; sn++; } const cx = sx / sn, f = hh * .34; face = {x0: cx - f, x1: cx + f, y0: top + hh * .3, y1: top + hh, n: 0};
    }
    let fw = face.x1 - face.x0, fh = face.y1 - face.y0; if (fh < fw * .95) { fh = fw * 1.1; face.y1 = Math.min(foot, face.y0 + fh); } // masks and beards hide the chin
    if (fh > fw * 1.7) { fh = fw * 1.7; face.y1 = face.y0 + fh; }
    const cx = (face.x0 + face.x1) / 2, chin = Math.min(foot - 2, face.y1 + fh * .04), unit = Math.max(fh * 1.3, 4), left = (foot - chin) / unit;
    const view = left > 4.3 ? 'body' : left > 1.3 ? 'waist' : 'head';
    return {top, foot, l, r, cx, face, faces, found, chin, unit, view, headTop: Math.max(top, face.y0 - fh * 1.25), legs: view == 'body', hip: view == 'body' ? chin + (foot - chin) * .44 : view == 'waist' ? foot : foot, w, h};
  }

  /* ---------- what the character looks like ---------- */
  function describe(c, mask, kind, A) {
    const w = c.width, h = c.height, d = ctx(c).getImageData(0, 0, w, h).data, F = A.face, fw = F.x1 - F.x0, fh = F.y1 - F.y0, at = i => lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    const pick = (x0, y0, x1, y1, ok = () => 1) => { const o = []; x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, x1 | 0); y1 = Math.min(h, y1 | 0); const s = Math.max(1, Math.sqrt((x1 - x0) * (y1 - y0) / 9000) | 0); for (let y = y0; y < y1; y += s) for (let x = x0; x < x1; x += s) { const i = y * w + x; if (mask[i] && ok(kind ? kind[i] : 0, x, y)) o.push(at(i)); } return o; };
    const share = (x0, y0, x1, y1) => { const n = [0, 0, 0, 0, 0, 0]; let t = 0; if (kind) for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) { const i = y * w + x; if (mask[i]) { n[kind[i]]++; t++; } } return n.map(v => v / (t || 1)); };
    const o = {race: 'human', hair: 'none', beard: '', hat: '', item: '', shield: '', cape: ''};
    // skin: the middle of the face, without the shadows
    let skin = middle(pick(F.x0 + fw * .15, F.y0 + fh * .15, F.x1 - fw * .15, F.y0 + fh * .7, k => !kind || !A.found || k == 3)) || [.75, .05, .06]; const plainGrey = middle(pick(A.l, A.chin, A.r, A.foot)), bone = A.found && chroma(skin) < .018 && skin[0] > .6 && !!plainGrey && spreadOf(pick(A.l, A.top, A.r, A.foot)) > .012;
    if (A.found && !bone) { const hu = hue(skin); if (chroma(skin) > .035 && hu > 100 && hu < 200) { o.race = 'orc'; skin[0] = Math.min(.68, Math.max(.45, skin[0])); } else if (hu > 25 && hu < 100) { skin[0] = Math.min(.86, skin[0] + .03); const ch = chroma(skin), k = Math.min(1, .1 / ch); skin[1] *= k; skin[2] *= k; } }
    o.skin = hex(skin);
    // hair, a hat or a hood: what lies over and beside the face
    const over = share(F.x0 - fw * .1, F.y0 - fh * .75, F.x1 + fw * .1, F.y0), hairAt = pick(F.x0 - fw * 1.2, F.y0 - fh, F.x1 + fw * 1.2, A.foot, k => k == 1), crown = pick(F.x0 - fw * .1, F.y0 - fh * .75, F.x1 + fw * .1, F.y0, k => k != 3), top = groups(crown, 3)[0]?.c;
    const hairN = kind ? hairAt.length : 0, below = share(F.x0 - fw * 1.1, A.chin, F.x1 + fw * 1.1, A.chin + fh * .8)[1], beside = share(F.x0 - fw * .6, F.y0, F.x1 + fw * .6, F.y1)[1]; let hairc = hairN > 25 ? middle(hairAt) : null;
    if (!kind || !A.found) { o.hair = 'short'; hairc = top || [.3, .03, .03]; }
    else {
      if (hairc && (over[1] > .22 || beside > .1)) o.hair = below > .09 ? 'long' : beside > .3 ? 'parted' : 'short';
      if (over[4] + over[5] > .5 && over[1] < .3 && top) { const wide = (() => { let m = 0; for (let y = Math.max(0, F.y0 - fh * .6 | 0); y < F.y0; y++) { let n = 0; for (let x = 0; x < w; x++) if (mask[y * w + x] && kind[y * w + x] != 1 && Math.abs(x - A.cx) < fw * 2) n++; m = Math.max(m, n); } return m / fw; })(), grey = chroma(top) < .035;
        o.hat = over[4] > over[5] * 1.3 ? grey && top[0] > .42 ? 'helm' : 'hood' : grey && top[0] > .42 ? 'helm' : wide > 1.7 ? 'straw' : wide < 1.35 && beside > .08 ? 'band' : 'cap'; o.hatc = hex(top); if (o.hair == 'none' && hairN > 10) o.hair = below > .05 ? 'long' : 'short'; }
    }
    if (hairc) o.hairc = hex(hairc); else o.hairc = '#3d2b22';
    if (A.found && kind) { // a beard: the lower face and what hangs from the chin look like hair, not skin
      const low = groups(pick(F.x0 + fw * .2, F.y1 - fh * .22, F.x1 - fw * .2, F.y1 + fh * .1), 2)[0]?.c, hang = groups(pick(F.x0 + fw * .25, F.y1, F.x1 - fw * .25, F.y1 + fh * .35), 2)[0]?.c, like = x => x && (hairc ? far(x, skin) > .13 && far(x, hairc) < .1 : far(x, skin) > .06 && chroma(x) < Math.min(.03, chroma(skin) * .6) && x[0] > .5); const chestC = groups(pick(A.cx - fw * 2, F.y1 + fh * .8, A.cx + fw * 2, F.y1 + fh * 2), 3)[0]?.c; if (fw > 26 && o.hat != 'hood') { if (like(low)) o.beard = 'short'; if (like(hang) && (!hairc || like(low)) && (!chestC || far(hang, chestC) > .12)) o.beard = 'long'; } if (o.beard && !hairc) o.beardc = hex(like(low) ? low : hang);
    }
    // clothes: biggest colours on the chest, then the legs and feet if they are in the picture
    const bodyW = Math.max(fw * 2.2, (A.r - A.l) * .3), chestEnd = A.view == 'body' ? A.hip : A.foot, isC = k => !kind || k == 4 || (k == 5 && !A.found), chest = pick(A.cx - bodyW, A.chin + fh * .1, A.cx + bodyW, chestEnd, isC), C = groups(chest.length > 40 ? chest : pick(A.cx - bodyW, A.chin, A.cx + bodyW, chestEnd), 5);
    const lift = c => { c = [...c]; if (c[0] < .3) c[0] = .22 + c[0] * .3; const k = chroma(c); if (k > .03) { const f = Math.min(1.3, .2 / k); c[1] *= f; c[2] *= f; } return c; }, c1 = C[0]?.c || [.5, .02, -.05], second = C.slice(1).filter(g => g.n > .07 && far(g.c, c1) > .1).sort((a, b) => chroma(b.c) * 2 + b.n - chroma(a.c) * 2 - a.n)[0]?.c || [c1[0] > .55 ? c1[0] - .22 : c1[0] + .22, c1[1], c1[2] + .01];
    o.c1 = hex(lift(c1)); o.c2 = hex(lift(second));
    if (A.view == 'body') { const L = A.foot - A.hip, leg = pick(A.cx - bodyW, A.hip + L * .25, A.cx + bodyW, A.hip + L * .7), ft = pick(A.l, A.foot - L * .13, A.r, A.foot); o.c3 = hex(lift(groups(leg, 3)[0]?.c || c1)); o.boots = hex(lift(groups(ft, 3)[0]?.c || [.35, .03, .03])); }
    else { o.c3 = hex([Math.max(.24, c1[0] * .72), c1[1] * .5, c1[2] * .5]); o.boots = '#4a3428'; }
    const S = share(A.cx - bodyW, A.chin + fh * .2, A.cx + bodyW, chestEnd), spread = chest.length ? Math.sqrt(chest.reduce((a, p) => a + (p[0] - c1[0]) ** 2, 0) / chest.length) : 0, greyish = chest.filter(p => chroma(p) < .03 && p[0] > .3).length / (chest.length || 1), gap = A.view == 'body' && legGap(mask, w, A);
    o.outfit = S[2] + S[3] > .55 ? 'loin' : greyish > .5 && spread > .15 ? 'plate' : A.view == 'body' && !gap ? 'robe' : hue(c1) > 30 && hue(c1) < 90 && chroma(c1) > .025 && c1[0] < .55 ? 'leather' : 'tunic';
    if (bone) { o.race = 'skeleton'; o.hair = 'none'; o.beard = ''; } return o;
  }
  const spreadOf = l => l.reduce((a, c) => a + chroma(c), 0) / (l.length || 1);
  function legGap(mask, w, A) { let n = 0, t = 0; for (let y = A.hip + (A.foot - A.hip) * .45 | 0; y < A.foot - 3; y++) { let runs = 0, on = 0; for (let x = A.l; x <= A.r; x++) { const v = mask[y * w + x]; if (v && !on) runs++; on = v; } t++; if (runs > 1) n++; } return n > t * .3; }
  return {legGap, open, cut, parts, cutout, measure, describe, groups, lab, unlab, hex, unhex, far, chroma, canvas, ctx, tidy};
})();

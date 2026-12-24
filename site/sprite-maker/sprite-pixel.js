// Turns the cut-out picture itself into a walking sprite sheet: 8 columns (4 walk, 3 attack, 1 down) by
// 4 rows (down, left, right, up) of 96 by 96, like every other person in the sprite pack.
const SpritePixel = (() => {
  const R = SpriteRead, F = 96, S = 3, N = F * S, CX = 48 * S, FOOT = 80;
  // The picture is first pressed into game proportions on one 3x canvas, then reduced to a few flat colours.
  // o: {big 0..1 head size, tall 40..62, colours, crisp, hairc, c3, boots, skin}
  function front(cut, A, o) {
    const big = o.big ?? .85, H = (o.tall || 58) * S, W = cut.width, src = R.ctx(cut).getImageData(0, 0, W, cut.height).data, at = (x, y) => (y * W + x) * 4;
    const body = A.view == 'body', real = body ? (A.chin - A.headTop) / (A.foot - A.headTop) : .17, headH = H * (real + (.4 - real) * big), legH = H * (body ? .27 + (1 - big) * .14 : .27), torH = H - headH - legH;
    const y0 = FOOT * S - H, yc = y0 + headH, yh = yc + torH, y1 = FOOT * S, kh = headH / (A.chin - A.headTop), hipY = body ? A.hip : A.foot;
    const run = (y, c) => { y = Math.max(0, Math.min(cut.height - 1, y | 0)); let a = Math.max(0, Math.min(W - 1, c | 0)), b = a; while (a > 0 && src[at(a - 1, y) + 3] > 99) a--; while (b < W - 1 && src[at(b + 1, y) + 3] > 99) b++; return [a, b]; };
    // shoulders: a typical width of the chest rows; weapons and cloaks may reach past it
    const ws = [], cs = []; for (let i = 1; i < 14; i++) { const y = A.chin + (hipY - A.chin) * (.12 + i * .045), [a, b] = run(y, A.cx); if (b - a > 4) { ws.push(b - a); cs.push((a + b) / 2); } }
    const med = l => [...l].sort((a, b) => a - b)[l.length >> 1], fw = A.face.x1 - A.face.x0, sw = Math.min(ws.length ? med(ws) : fw * 2.4, fw * 3.4), tc = A.cx + Math.max(-fw * .7, Math.min(fw * .7, (cs.length ? med(cs) : A.cx) - A.cx)), kt = Math.min(27 * S / sw, kh * 1.15), kv = torH / Math.max(1, hipY - A.chin);
    const px = new Uint8ClampedArray(N * N * 4), hold = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
    const legC = body ? (() => { let s = 0, n = 0; for (let y = A.hip | 0; y < A.foot; y += 2) for (let x = 0; x < W; x += 2) if (src[at(x, y) + 3] > 99 && Math.abs(x - A.cx) < sw) { s += x; n++; } return n ? s / n : tc; })() : tc;
    const c3 = R.unhex(o.c3), bt = R.unhex(o.boots);
    for (let Y = Math.max(0, y0 - 6 * S | 0); Y < y1; Y++) {
      let sy, k, c, vs; if (Y < yc) { sy = A.chin - (yc - Y) / kh; k = hold(kh, kt, 1 - (yc - Y) / (3 * S)); c = hold(A.cx, tc, 1 - (yc - Y) / (3 * S)); vs = kh; } else if (Y < yh) { sy = A.chin + (Y - yc) / kv; k = kt; c = body ? hold(tc, legC, (Y - yh) / (4 * S) + 1) : tc; vs = kv; } else { vs = legH / (A.foot - A.hip); sy = A.hip + (Y - yh) / vs; k = kt; c = legC; }
      if (Y >= yh && !body) { // the picture stops at the waist: give it plain legs
        const t = (Y - yh) / legH; for (let X = CX - 9 * S; X < CX + 9 * S; X++) { const u = Math.abs(X - CX) / S; if (u < .6 + t || u > 7.4 + (t > .85 ? 1 : 0)) continue; const b = t > .52 ? bt : c3, sh = (X < CX ? u > 5.6 : u < 2.4) ? .05 : (X < CX ? u < 2.6 : u > 5.4) ? -.07 : 0, p = R.unlab([Math.max(.08, b[0] + sh - (t < .12 ? .06 : 0)), b[1], b[2]]), j = (Y * N + X) * 4; px[j] = p[0]; px[j + 1] = p[1]; px[j + 2] = p[2]; px[j + 3] = 255; } continue;
      }
      const ry = Math.max(0, .5 / vs), rx = .5 / k; for (let X = 0; X < N; X++) { const sx = c + (X + .5 - CX) / k; if (sx < 0 || sx >= W || sy < 0 || sy >= cut.height) continue; let r = 0, g = 0, b = 0, a = 0, n = 0;
        for (let v = Math.max(0, Math.round(sy - ry)); v <= Math.min(cut.height - 1, Math.max(Math.round(sy - ry), Math.ceil(sy + ry) - 1)); v++) for (let u = Math.max(0, Math.round(sx - rx)); u <= Math.min(W - 1, Math.max(Math.round(sx - rx), Math.ceil(sx + rx) - 1)); u++) { const i = at(u, v), q = src[i + 3]; n++; r += src[i] * q; g += src[i + 1] * q; b += src[i + 2] * q; a += q; }
        if (a < n * 120) continue; const j = (Y * N + X) * 4; px[j] = r / a; px[j + 1] = g / a; px[j + 2] = b / a; px[j + 3] = 255; }
    }
    // stretch the tones, so dark pictures still read at this size, and strengthen edges
    const L = [], C = new Array(N * N); for (let i = 0; i < N * N; i++) if (px[i * 4 + 3]) L.push((C[i] = R.lab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]))[0]); if (!L.length) return null; L.sort((a, b) => a - b); const lo = L[L.length * .03 | 0], hi = L[L.length * .97 | 0], gain = Math.min(1.7, .72 / Math.max(.2, hi - lo)), base = Math.max(.17, Math.min(lo, .24)), sharp = o.crisp ?? .4, B = new Float32Array(N * N), T = C.map(c => c && c[0]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (!C[y * N + x]) continue; let s = 0, n = 0; for (let v = -4; v <= 4; v += 2) for (let u = -4; u <= 4; u += 2) { const t = T[(y + v) * N + x + u]; if (t != null && x + u >= 0 && x + u < N) { s += t; n++; } } B[y * N + x] = s / n; }
    const list = []; for (let i = 0; i < N * N; i++) { const c = C[i]; if (!c) continue; c[0] = Math.max(.1, Math.min(.97, base + (c[0] - lo) * gain + (c[0] - B[i]) * sharp * 1.6)); c[1] *= 1.18; c[2] *= 1.18; list.push(c); }
    const face = i => { const x = i % N, y = i / N | 0; return Math.abs(x - CX) < fw * kh * .55 && y > yc - (A.chin - A.face.y0) * kh && y < yc; }, faces = []; for (let i = 0; i < N * N; i++) if (C[i] && face(i)) faces.push(C[i]);
    const G = [...R.groups(list, (o.colours || 20) - 5, 10), ...R.groups(faces, 5, 8)].map(g => g.c), pal = [], add = c => { let i = pal.findIndex(p => R.far(p.c, c) < .022); if (i < 0) i = pal.push({c, rgb: R.unlab(c), line: R.unlab([Math.max(.07, c[0] * .42), c[1] * .55, c[2] * .55 - .012])}) - 1; return i; }; G.forEach(add); const own = pal.length;
    const tex = new Int16Array(N * N).fill(-1); for (let i = 0; i < N * N; i++) if (C[i]) { let b = 0, bd = 9; for (let j = 0; j < own; j++) { const e = R.far(pal[j].c, C[i]); if (e < bd) { bd = e; b = j; } } tex[i] = b; }
    // the back of the head: hair, hat or hood in three tones
    const crown = []; for (let y = y0 | 0; y < yc - (A.chin - A.face.y0) * kh; y++) for (let x = CX - fw * kh * .5 | 0; x < CX + fw * kh * .5; x++) if (C[y * N + x]) crown.push(C[y * N + x]); const m = o.bald ? R.unhex(o.skin) : crown.length > 60 ? R.groups(crown, 3)[0].c : R.unhex(o.hair == 'none' && !o.hat ? o.skin : o.hairc), back = [.06, 0, -.07].map(v => add([Math.max(.1, Math.min(.95, m[0] + v)), m[1], m[2]]));
    // how far the body itself reaches on each row, apart from weapons
    const half = new Float32Array(N); for (let y = 0; y < N; y++) { let a = 0, b = 0; while (tex[y * N + CX - a - 1] >= 0 && a < CX - 1) a++; while (tex[y * N + CX + b] >= 0 && b < CX - 1) b++; half[y] = Math.min(Math.max(a, b), (y < yc ? 14 : 13.5) * S); } for (let y = 1; y < N; y++) if (!half[y]) half[y] = half[y - 1]; { const raw = half.slice(); for (let y = 0; y < N; y++) { let s = 0, n = 0; for (let v = -5; v <= 5; v++) if (raw[y + v] && (y + v < yc) == (y < yc)) { s += raw[y + v]; n++; } if (n) half[y] = s / n; } }
    return {split: !body || o.split !== false, drawn: !body, tex, pal, back, half, y0, yc, yh, y1, fw: fw * kh / 2, fy: yc - (A.chin - A.face.y0) * kh};
  }

  function frame(T, dir, col) {
    const {tex, pal, back, half, yc, yh, y1} = T, side = dir == 1 ? -1 : dir == 2 ? 1 : 0, up = dir == 3, big = new Int16Array(N * N).fill(-1), down = col == 7, step = col == 1 ? 1 : col == 3 ? -1 : 0, atk = col >= 4 && col < 7 ? col - 3 : 0; if (down) return lay(T);
    const shade = i => { const p = pal[i]; if (p.dark == null) { const c = [p.c[0] * .74, p.c[1] * .9, p.c[2] * .9 - .01]; let k = pal.findIndex(q => R.far(q.c, c) < .02); if (k < 0) k = pal.push({c, rgb: R.unlab(c), line: R.unlab([Math.max(.06, c[0] * .42), c[1] * .5, c[2] * .5 - .01])}) - 1; p.dark = k; } return p.dark; };
    const read = (x, y) => { x = Math.round(x); return x < 0 || x >= N || y < 0 || y >= N ? -1 : tex[y * N + x]; };
    // the colour seen at u (from the middle) on row y once the figure has turned
    const see = (u, y, leg) => {
      const head = y < yc, h = half[y] || 1, isFace = x => head && y > T.fy - 2 && Math.abs(x) < T.fw * 1.25, rear = x => back[x < -h * .25 - (y - T.fy) * .12 ? 0 : x > h * .5 - (y - T.fy) * .15 ? 2 : 1];
      if (!side && !up) return read(CX + u, y);
      if (up) { const v = read(CX - u, y); return v < 0 ? v : isFace(u) ? rear(u) : v; }
      const q = head ? .94 : leg ? .74 : .72, s = u * side; // s > 0 is the way the figure faces
      if (Math.abs(u) <= h * q) { const a = Math.asin(s / (h * q)) - (head ? .78 : .6); if (a > -1.45) { if (head && a < -.95 && y > T.fy - 2) return rear(u); const x = Math.sin(a) * h, v = read(CX + x * side, y); if (v >= 0) return v; for (let k = 1; k < 8 * S; k++) { const w = read(CX + (x + k * (x < 0 ? 1 : -1)) * side, y); if (w >= 0) return w; } return -1; } return head ? rear(u) : read(CX + Math.sin(-a - Math.PI) * h * side, y); }
      if (s > 0) return read(CX + side * (h + (s - h * q) * 1.5), y); return read(CX + side * -(h + (-s - h * q) * 2.4), y);
    };
    const bob = step ? S : 0, lean = [0, -.09, .2, .12][atk], push = [0, -1, 4, 2][atk] * S;
    for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) {
      const swing = side ? side * (lean * (y1 - Y) + push * (Y < yh ? 1 : .4)) : 0, vy = !side && atk ? (up ? -1 : 1) * push * .6 : 0, u = X - CX - swing, Y2 = Y - vy; let v = -1;
      if (Y2 - bob < yh) v = see(u, Math.round(Y2 - bob), false);
      if (v < 0 && Y2 >= yh - 2 * S && Y2 < y1) { const t = (Y2 - yh) / (y1 - yh), tt = Math.max(0, t);
        if (side) { const open = (atk == 2 ? 6 : step ? 5.5 : 1) * S * tt, near = (step || 1) * side, lift = step ? 1.6 * S * tt : 0;
          for (const [k, dim] of [[1, 0], [-1, 1]]) { const y = Math.round(Y2 + (dim ? lift : 0)); if (y >= y1) continue; const uu = u - near * k * open, w = T.drawn ? 4.6 * S : half[Math.max(yh | 0, y)] * .5, v2 = T.split ? Math.abs(uu) < Math.min(w, 5 * S) ? read(CX + k * w + uu * side, Math.max(yh | 0, y)) : -1 : see(uu * 1.1, Math.max(yh | 0, y), true); if (v2 >= 0) { v = dim ? shade(v2) : v2; break; } } }
        else { const left = u < 0 ? 1 : -1, lift = step == left ? 2.6 * S * tt : 0, y = Math.round(Y2 + lift); if (y < y1) v = see(u + (step ? left * S * .5 * tt : 0), Math.max(yh | 0, y), true); if (v >= 0 && step && step == left && t > .4) v = shade(v); } }
      big[Y * N + X] = v;
    }
    const f = reduce(big, pal); return f;
  }
  // knocked down: the front view on its side
  function lay(T) { const big = new Int16Array(N * N).fill(-1), k = 1.08; for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) { const y = Math.round(T.y1 - (X - 17 * S) * k), x = Math.round(CX + (Y - 71 * S) * 1.55); if (x >= 0 && x < N && y >= 0 && y < T.y1) big[Y * N + X] = T.tex[y * N + x]; } return reduce(big, T.pal, [31, 7]); }

  // 3x3 samples vote for one pixel; a small dark detail such as an eye counts double. Then outline and shadow.
  function reduce(big, pal, blob = [13, 6]) {
    const id = new Int16Array(F * F).fill(-1), out = new Uint8ClampedArray(F * F * 4), put = (i, c, a = 255) => { out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = a; };
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) { const n = new Map(); let c = 0, l = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = big[(y * S + j) * N + x * S + i]; if (v >= 0) { c++; l += pal[v].c[0]; n.set(v, (n.get(v) || 0) + 1); } } if (c < 4) continue; l /= c; let b = -1, bn = 0; for (const [v, k] of n) { const w = k * (1 + Math.max(0, l - pal[v].c[0]) * 3.2 + Math.max(0, pal[v].c[0] - l) * 1.2); if (w > bn) { bn = w; b = v; } } id[y * F + x] = b; }
    // lone pixels take their neighbours' colour
    for (let y = 1; y < F - 1; y++) for (let x = 1; x < F - 1; x++) { const i = y * F + x, v = id[i]; if (v < 0) continue; const q = [id[i - 1], id[i + 1], id[i - F], id[i + F]]; if (!q.includes(v) && q.every(p => p >= 0)) { const s = q.sort((a, b) => R.far(pal[a].c, pal[v].c) - R.far(pal[b].c, pal[v].c)); if (R.far(pal[s[0]].c, pal[v].c) < .1) id[i] = s[0]; } }
    for (let i = 0; i < F * F; i++) { if (id[i] >= 0) { put(i, pal[id[i]].rgb); continue; } const x = i % F; for (const j of [i + F, x < F - 1 ? i + 1 : -1, x ? i - 1 : -1, i - F]) if (j >= 0 && j < F * F && id[j] >= 0) { put(i, pal[id[j]].line); break; } }
    const cy = blob[0] > 20 ? 78 : 77, cx = 48; for (let y = 60; y < F; y++) for (let x = 0; x < F; x++) { const i = y * F + x; if (!out[i * 4 + 3] && ((x + .5 - cx) / blob[0]) ** 2 + ((y + .5 - cy) / blob[1]) ** 2 <= 1) put(i, [12, 10, 30], 88); } return out;
  }
  return {front, frame, F};
})();

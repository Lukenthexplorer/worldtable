// Dice everyone sees: the tray, the 3D throw over the map and the result cards.
// Loaded after maps.js. It takes over trayView, roll, the Hit Dice button and S.onRoll from the app.
// The server decides every number; this file only shows them.
const Dice = (() => {
  const SKINS = [['Ice', '#2f8fa8'], ['Ember', '#c2452d'], ['Moss', '#4c7f3a'], ['Gold', '#c08a2c'], ['Violet', '#7650a8'], ['Bone', '#d8cdb0'], ['Shadow', '#3a3f4c'], ['Rose', '#bb4f7c']];
  const KINDS = [4, 6, 8, 10, 12, 20, 100], MOST = 24; // more dice than this are added up but not drawn
  const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ----- the shapes ----- */
  const add = (a, b) => a.map((x, i) => x + b[i]), sub = (a, b) => a.map((x, i) => x - b[i]), mul = (a, k) => a.map(x => x * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => mul(a, 1 / Math.hypot(...a));
  const P = (1 + Math.sqrt(5)) / 2, both = [-1, 1], turns = (a, b) => both.flatMap(i => both.flatMap(j => [[0, i * a, j * b], [i * a, j * b, 0], [j * b, 0, i * a]]));
  const cube = both.flatMap(x => both.flatMap(y => both.map(z => [x, y, z])));
  const POINTS = {
    4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 6: cube, 8: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
    10: [...Array.from({length: 10}, (_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? .1056 : -.1056]), [0, 0, 1], [0, 0, -1]],
    12: [...cube, ...turns(1 / P, P)], 20: turns(1, P)
  };
  // every flat side of a convex solid, found from its corners
  function solid(n) {
    const v = POINTS[n].map(p => mul(p, 1 / Math.max(...POINTS[n].map(q => Math.hypot(...q))))), F = [];
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) for (let k = j + 1; k < v.length; k++) {
      let m = cross(sub(v[j], v[i]), sub(v[k], v[i])); if (Math.hypot(...m) < 1e-6) continue; m = unit(m); let d = dot(m, v[i]); if (d < 0) { m = mul(m, -1); d = -d; }
      if (v.some(p => dot(m, p) > d + 1e-3) || F.some(f => dot(f.n, m) > .9999)) continue;
      const on = v.map((_, q) => q).filter(q => Math.abs(dot(m, v[q]) - d) < 1e-3), c = mul(on.reduce((a, q) => add(a, v[q]), [0, 0, 0]), 1 / on.length), x = unit(sub(v[on[0]], c)), y = cross(m, x);
      on.sort((a, b) => Math.atan2(dot(sub(v[a], c), y), dot(sub(v[a], c), x)) - Math.atan2(dot(sub(v[b], c), y), dot(sub(v[b], c), x)));
      const tip = n == 10 ? on.find(q => q > 9) : on[0]; // which way the number stands
      F.push({n: m, c, on, up: n == 6 ? unit(sub(mul(add(v[on[0]], v[on[1]]), .5), c)) : mul(unit(sub(v[tip], c)), n == 10 ? -1 : 1)});
    }
    // opposite sides add up to one more than the highest number, as on real dice
    let next = 1; for (const f of F) { if (f.v) continue; f.v = next; const o = F.find(g => dot(g.n, f.n) < -.999); if (o) o.v = F.length + 1 - next; next++; }
    return {v, F};
  }
  const made = {}, shape = n => made[n] ||= solid(n);
  const M = (r, p) => [dot(r[0], p), dot(r[1], p), dot(r[2], p)], MM = (a, b) => { const t = [0, 1, 2].map(i => b.map(r => r[i])); return a.map(r => t.map(c => dot(r, c))); };
  const spin = (ax, t) => { const [x, y, z] = ax, c = Math.cos(t), s = Math.sin(t), k = 1 - c; return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]; };
  // the turn that puts side n towards the viewer with its number upright (y grows downwards on the screen)
  const facing = (n, up) => [cross(up, n), mul(up, -1), n];
  function rest(n, value) {
    const s = shape(n), f = s.F.find(f => f.v == value) || s.F[0]; return facing(f.n, f.up);
  }

  /* ----- colours ----- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k)), css = a => `rgb(${a})`;
  const ramps = SKINS.map(([, h]) => { const c = rgb(h); return [mix(c, [8, 6, 18], .84), mix(c, [10, 8, 22], .66), mix(c, [10, 8, 22], .46), mix(c, [12, 10, 26], .24), c, mix(c, [255, 246, 222], .34)].map(css); });
  const GOLD = ['#6b4312', '#8f5f18', '#b8801f', '#dca32c', '#f5c94e', '#ffeaa0'], BLOOD = ['#250608', '#430b0e', '#661216', '#8a1b1d', '#ad2a27', '#d2473a'];
  const inkOn = i => i == 5 ? '#3a2410' : '#ffe7ae', LIGHT = unit([-.45, -.62, .75]);

  /* ----- drawing one die ----- */
  function draw(g, o) { // o: {n, r: turn, x, y, size, ramp, ink, text(value), alpha}
    const s = shape(o.n), pts = s.v.map(p => { const [x, y, z] = M(o.r, p), k = o.size * (1 + z * .12); return [o.x + x * k, o.y + y * k]; });
    g.save(); g.globalAlpha = o.alpha ?? 1; g.lineJoin = 'round';
    // a dark rim around the whole die, then gold-inlaid edges and numbers
    g.beginPath(); for (const f of s.F) { if (M(o.r, f.n)[2] <= .02) continue; f.on.forEach((q, j) => j ? g.lineTo(...pts[q]) : g.moveTo(...pts[q])); g.closePath(); } g.lineWidth = o.size * .15; g.strokeStyle = 'rgba(8,5,12,.9)'; g.stroke();
    const seen = s.F.map(f => ({f, n: M(o.r, f.n)})).filter(x => x.n[2] > .02).sort((a, b) => a.n[2] - b.n[2]);
    for (const {f, n} of seen) {
      const b = Math.max(0, dot(n, LIGHT)) * .82 + n[2] * .24, i = Math.max(0, Math.min(5, Math.round(b * 5))); g.beginPath(); f.on.forEach((q, j) => j ? g.lineTo(...pts[q]) : g.moveTo(...pts[q])); g.closePath();
      const top = pts[f.on.reduce((a, q) => pts[q][0] + pts[q][1] < pts[a][0] + pts[a][1] ? q : a)], low = pts[f.on.reduce((a, q) => pts[q][0] + pts[q][1] > pts[a][0] + pts[a][1] ? q : a)], w = g.createLinearGradient(...top, ...low);
      w.addColorStop(0, o.ramp[Math.min(5, i + 1)]); w.addColorStop(.55, o.ramp[i]); w.addColorStop(1, o.ramp[Math.max(0, i - 1)]); g.fillStyle = w; g.fill(); g.lineWidth = Math.max(1, o.size * .035); g.strokeStyle = o.edge || (i > 2 ? '#e2b765' : '#94703a'); g.stroke();
      if (n[2] > .55) { const m = o.size, q = g.createRadialGradient(o.x - m * .38, o.y - m * .5, 0, o.x - m * .38, o.y - m * .5, m * .75); q.addColorStop(0, 'rgba(255,250,235,.3)'); q.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = q; g.fill(); }
      if (n[2] < .3) continue; const put = (p, up, t, big) => {
        const c = M(o.r, p), u = M(o.r, up), r = M(o.r, cross(up, f.n)), k = o.size * (1 + c[2] * .12); g.save(); g.transform(r[0], r[1], -u[0], -u[1], o.x + c[0] * k, o.y + c[1] * k); g.font = `700 ${Math.round(o.size * big)}px "Atkinson Hyperlegible",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.globalAlpha = (o.alpha ?? 1) * Math.min(1, (n[2] - .3) * 3); g.fillStyle = o.ink; g.fillText(t, 0, o.size * big * .05); if (/^[69]$/.test(t) && o.n > 8) g.fillRect(-o.size * big * .24, o.size * big * .42, o.size * big * .48, Math.max(1, o.size * .035)); g.restore();
      };
      put(f.c, f.up, o.text(f.v), {4: .72, 6: .85, 8: .6, 10: .5, 12: .5, 20: .4}[o.n]);
    }
    g.restore();
  }
  // pictures for the buttons, drawn once for each colour
  const pics = {};
  function pic(n, skin, size = 48) {
    return pics[n + '|' + skin + '|' + size] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = size * 2; const m = n == 100 ? 10 : n, r = MM(spin([1, 0, 0], m == 4 ? .2 : m == 6 ? -.5 : -.12), MM(spin([0, 0, 1], m == 6 ? .5 : 0), rest(m, m == 4 ? 4 : m))); draw(c.getContext('2d'), {n: m, r, x: size, y: size * (m == 4 ? 1.1 : 1), size: size * .9, ramp: ramps[skin], ink: inkOn(skin), text: v => n == 100 ? '00' : String(v)}); return c.toDataURL(); })();
  }

  /* ----- sound, made here so there is nothing to load ----- */
  let ac = null, hiss = null; const loud = () => read('sound', 'on') != 'off';
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (!loud()) return; try { ac ||= new AudioContext(); if (ac.state == 'suspended') ac.resume(); } catch { } }, {passive: true});
  const can = () => loud() && ac?.state == 'running' && !document.hidden;
  function clack(vol) {
    if (!can()) return; if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * .06, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; s.playbackRate.value = .8 + Math.random() * .5; f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 1500; f.Q.value = 1.6; g.gain.value = vol * .55; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  function notes(list, type, vol) { if (!can()) return; list.forEach(([hz, at, len]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02); }); }
  const cheer = () => notes([[523, 0, .3], [659, .09, .3], [784, .18, .35], [1047, .28, .8], [1319, .28, .8]], 'triangle', .13), groan = () => notes([[196, 0, .4], [185, .17, .4], [147, .36, .9]], 'sawtooth', .06);

  /* ----- throwing ----- */
  const host = document.querySelector('main'), cv = document.createElement('canvas'), g = cv.getContext('2d'), cards = document.createElement('div'); cv.id = 'dicefly'; cv.hidden = true; cv.setAttribute('aria-hidden', 'true'); cards.id = 'dicecards'; cards.setAttribute('role', 'status'); host.append(cv, cards);
  const throws = []; let running = false;
  const SPOTS = [[.5, .4], [.24, .3], [.76, .3], [.24, .68], [.76, .68]], TALL = [[.5, .3], [.5, .62]];
  // where dice may land: the part of the screen that no panel covers
  const area = () => { const W = host.clientWidth, H = host.clientHeight, s = document.getElementById('side'), on = s && !s.hidden, wide = innerWidth >= 800; const q = document.getElementById('ask'), by = wide && q && !q.hidden && !document.body.classList.contains('player') ? q.offsetWidth + 20 : 0; return {w: (on && wide ? W - s.offsetWidth : W) - by, h: on && !wide ? H - s.offsetHeight : H}; };
  // the dice of a roll as things to draw. A d100 is two ten-sided dice
  function pieces(r) {
    const out = []; for (const [s, v, drop] of r.dice || []) { const o = {drop: !!drop, s, v};
      if (s == 100) { const t = Math.floor(v % 100 / 10), u = v % 10; out.push({...o, n: 10, side: t || 10, text: x => x % 10 + '0'}, {...o, n: 10, side: u || 10, text: x => String(x % 10)}); }
      else { const n = KINDS.find(k => k >= s && k < 100) || 20, side = (v - 1) % n + 1; out.push({...o, n, side, text: x => String(x == side ? v : x > s ? '•' : x)}); } }
    return out.slice(0, MOST);
  }
  function show(r) {
    const a = area(), P = pieces(r), n = P.length, spots = a.w < 700 ? TALL : SPOTS; let slot = spots.findIndex((_, i) => !throws.some(t => t.slot == i)); if (slot < 0) { const old = throws.shift(); old.card?.remove(); slot = old.slot; }
    const base = Math.min(a.w, a.h) < 480 ? 38 : 50, size = n > 12 ? base * .56 : n > 6 ? base * .72 : n > 3 ? base * .86 : base, cols = Math.min(n, Math.max(1, Math.min(6, Math.floor(a.w * .9 / (size * 2.3)), Math.ceil(Math.sqrt(n * 1.8))))), rows = Math.ceil(n / cols);
    const cx = a.w * spots[slot][0], cy = Math.max(size * (rows * 1.1 + .3), a.h * spots[slot][1]), side = [...String(r.who || r.by || '')].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7), dir = side % 3 == 0 ? 1 : side % 3 == 1 ? -1 : 0, still = calm.matches || document.hidden;
    P.forEach((p, i) => {
      const row = Math.floor(i / cols), len = row == rows - 1 ? n - row * cols : cols; p.x = cx + ((i % cols) - (len - 1) / 2) * size * 2.25 + (Math.random() - .5) * size * .2; p.y = cy + (row - (rows - 1) / 2) * size * 2.2 + (Math.random() - .5) * size * .24;
      p.sx = dir ? (dir > 0 ? -size * 3 : host.clientWidth + size * 3) : cx + (Math.random() - .5) * 200; p.sy = dir ? p.y + a.h * .22 + (Math.random() - .5) * 120 : host.clientHeight + size * 3;
      p.t = 950 + Math.random() * 380 + i * 22; const dx = p.x - p.sx, dy = p.y - p.sy, l = Math.hypot(dx, dy) || 1; p.axis = unit([-dy / l, dx / l, (Math.random() - .5) * .5]); p.turn = Math.max(5, l / size * .8) + Math.random() * 2;
      p.end = MM(spin([1, 0, 0], p.n == 4 ? .2 : -.16), MM(spin([0, 0, 1], (Math.random() - .5) * .5), rest(p.n, p.side))); p.hits = 0;
    });
    const last = Math.max(300, ...P.map(p => p.t)), hold = r.nat == 20 || r.nat == 1 ? 4200 : 3300;
    throws.push({r, P, slot, size, cx, bottom: cy + rows * size * 1.15 + 12, at: performance.now() - (still ? last : 0), last, hold, bits: []}); if (!running) { running = true; requestAnimationFrame(frame); }
  }
  const BOUNCE = [[0, .46, 1], [.46, .74, .42], [.74, .9, .16]]; // from, to, height
  function frame(now) {
    const W = host.clientWidth, H = host.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (cv.width != Math.round(W * k) || cv.height != Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); } cv.hidden = false; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    for (const t of [...throws]) {
      const age = now - t.at, out = Math.max(0, Math.min(1, (age - t.last - t.hold) / 350)); if (out >= 1) { throws.splice(throws.indexOf(t), 1); t.card?.remove(); continue; }
      if (age >= t.last && !t.card) land(t); if (out && t.card) t.card.style.opacity = 1 - out;
      const flat = t.P.map(p => {
        const u = Math.max(0, Math.min(1, age / p.t)), e = 1 - (1 - u) ** 2.3, b = BOUNCE.find(b => u >= b[0] && u < b[1]), q = b ? (u - b[0]) / (b[1] - b[0]) : 0, h = b ? 4 * q * (1 - q) * b[2] : 0;
        const hits = BOUNCE.filter(b => u >= b[1]).length; if (hits > p.hits) { p.hits = hits; clack([0, .9, .5, .25][hits]); }
        const x = p.sx + (p.x - p.sx) * e, y = p.sy + (p.y - p.sy) * e; return {p, x, y, h, u, r: u < 1 ? MM(spin(p.axis, -p.turn * (1 - e)), p.end) : p.end};
      });
      for (const d of flat) { const s = t.size * (1 + d.h * .25); g.fillStyle = `rgba(4,3,10,${(.42 - d.h * .26) * (1 - out)})`; g.beginPath(); g.ellipse(d.x + s * (.16 + d.h * .5), d.y + s * (.34 + d.h * .9), s * .98, s * .82, 0, 0, 7); g.fill(); }
      const done = age >= t.last, since = age - t.last, nat = done ? t.r.nat : 0;
      if (nat == 20) { const p = t.P.find(p => p.s == 20 && !p.drop); if (p) { const rays = Math.min(1, since / 250) * (1 - out); g.save(); g.translate(p.x, p.y); g.rotate(calm.matches ? 0 : now / 2600); const w = g.createRadialGradient(0, 0, t.size * .5, 0, 0, t.size * 3.4); w.addColorStop(0, `rgba(255,214,96,${.75 * rays})`); w.addColorStop(1, 'rgba(255,190,60,0)'); g.fillStyle = w; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-t.size * .5, -t.size * 3.4); g.lineTo(t.size * .5, -t.size * 3.4); g.fill(); } g.restore(); } }
      for (const d of flat) { const p = d.p, star = nat && p.s == 20 && !p.drop, skin = t.r.skin ?? 0; draw(g, {n: p.n, r: d.r, x: d.x, y: d.y - d.h * t.size * 1.5, size: t.size * (1 + d.h * .25), ramp: star ? nat == 20 ? GOLD : BLOOD : ramps[skin], edge: star ? nat == 20 ? '#fff3c4' : '#e0584a' : 0, ink: star && nat == 20 ? '#3a2206' : star ? '#fff' : inkOn(skin), text: p.text, alpha: (1 - out) * (done && p.drop ? .32 : 1)}); }
      for (const b of t.bits) { const s = since / 1000; if (s > b.life) continue; g.globalAlpha = (1 - s / b.life) * (1 - out); g.fillStyle = b.c; g.fillRect(Math.round(b.x + b.vx * s), Math.round(b.y + b.vy * s + 260 * s * s), b.s, b.s); } g.globalAlpha = 1;
    }
    if (throws.length) requestAnimationFrame(frame); else { running = false; cv.hidden = true; }
  }
  const person = r => { const c = r.char && get('chars', r.char); return {name: c?.name || r.by || 'You', sprite: c?.sprite}; };
  // "1d20 + 5" with 12 rolled becomes "12 + 5"
  const sum = r => { const n = r.dice?.length || 0; if (!n) return r.detail || ''; if (n > MOST) return `${n} dice${r.mod ? ' ' + sign(r.mod) : ''}`; const kept = r.dice.filter(d => !d[2]); return kept.map(([, v,, neg], i) => (neg ? '− ' : i ? '+ ' : '') + v).join(' ') + (r.mod ? ` ${r.mod < 0 ? '−' : '+'} ${Math.abs(r.mod)}` : ''); };
  const extra = r => { const d = r.dice?.find(d => d[2]); return d ? `${r.adv > 0 ? 'Advantage' : 'Disadvantage'}, dropped ${d[1]}` : ''; };
  function land(t) {
    const r = t.r, w = person(r), e = document.createElement('div'), a = area(); t.card = e; e.className = 'dcard' + (r.nat == 20 ? ' crit' : r.nat == 1 ? ' miss' : '');
    e.innerHTML = html`${w.sprite ? spr(w.sprite) : ''}<div><b>${w.name}</b><span>${r.label}</span><small>${[sum(r), extra(r)].filter(Boolean).join(' · ')}</small>${r.nat == 20 || r.nat == 1 ? html`<em>Natural ${r.nat}${r.nat == 20 ? '!' : ''}</em>` : ''}${r.quiet ? html`<small class="mum">Only you see this</small>` : ''}</div><strong>${r.total}</strong>`;
    cards.append(e); paintSprites(e); const half = e.offsetWidth / 2 + 8; e.style.left = Math.max(half, Math.min(a.w - half, t.cx)) + 'px'; e.style.top = Math.min(t.bottom, a.h - e.offsetHeight - 8) + 'px';
    if (r.nat != 20 && r.nat != 1) return; r.nat == 20 ? cheer() : groan(); if (calm.matches) return; const p = t.P.find(p => p.s == 20 && !p.drop); if (!p) return;
    const good = r.nat == 20; t.bits = Array.from({length: good ? 70 : 26}, () => { const a = Math.random() * 7, v = (good ? 120 : 50) + Math.random() * (good ? 330 : 90); return {x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (good ? 130 : 0), s: 3 + Math.floor(Math.random() * 3) * 2, life: .7 + Math.random() * 1.1, c: (good ? GOLD : BLOOD)[2 + Math.floor(Math.random() * 4)]}; });
    if (good) { host.classList.remove('dshake'); void host.offsetWidth; host.classList.add('dshake'); setTimeout(() => host.classList.remove('dshake'), 450); }
  }

  /* ----- the tray ----- */
  const hand = {n: {}, mod: 0, rolled: false}; let skin = +read('dice-skin', -1), open = read('dice-open', 'on') != 'off'; if (!(skin >= 0 && skin < SKINS.length)) skin = Math.floor(Math.random() * SKINS.length), keep('dice-skin', skin);
  const expr = () => { const d = KINDS.filter(k => hand.n[k]).map(k => hand.n[k] + 'd' + k).join(' + ') || '1d20'; return d + (hand.mod ? ` ${hand.mod < 0 ? '-' : '+'} ${Math.abs(hand.mod)}` : ''); };
  const nice = e => e.replace(/\b1d/g, 'd').replace(/-/g, '−'), fresh = () => { if (hand.rolled) { hand.n = {}; hand.mod = 0; hand.rolled = false; } };
  const master = () => S.me && !isPlayer();
  function view() {
    const e = expr(), held = Object.values(hand.n).some(Boolean) || hand.mod, one = /^1d20\b/.test(e);
    return html`<div class="dkinds">${KINDS.map(k => html`<button type="button" data-act="dAdd" data-arg="${k}" aria-label="Add a d${k}${hand.n[k] ? `, ${hand.n[k]} picked` : ''}"><img src="${pic(k, skin)}" alt="">${hand.n[k] ? html`<i>${hand.n[k]}</i>` : ''}<span>d${k}</span></button>`)}</div>
    <div class="dmod"><span>Bonus</span>${btn('dMod', -1, '−', '', new Safe('aria-label="Lower the bonus"'))}<b>${sign(hand.mod)}</b>${btn('dMod', 1, '+', '', new Safe('aria-label="Raise the bonus"'))}${held ? btn('dClear', '', 'Clear', 'quiet') : ''}</div>
    ${one || ui.adv ? html`<div class="seg" role="group" aria-label="d20 rolls">${[[-1, 'Disadvantage'], [0, 'Normal'], [1, 'Advantage']].map(([v, l]) => html`<button type="button" data-act="adv" data-arg="${v}" aria-pressed="${ui.adv == v}">${l}</button>`)}</div>` : ''}
    ${btn('dRoll', '', `Roll ${nice(e)}${hand.rolled ? ' again' : ''}`, 'main dgo')}
    ${master() ? html`<div class="seg" role="group" aria-label="Who sees my rolls">${[['on', 'Everyone sees'], ['off', 'Only me']].map(([v, l]) => html`<button type="button" data-act="dOpen" data-arg="${v}" aria-pressed="${open == (v == 'on')}">${l}</button>`)}</div>` : ''}
    <ol class="log">${ui.rolls.length ? '' : html`<li class="empty">Rolls show up here for the whole table.</li>`}${ui.rolls.slice(0, 12).map(r => html`<li class="${r.nat == 20 ? 'crit' : r.nat == 1 ? 'miss' : ''}"><b>${r.total}</b><span><i style="background:${SKINS[r.skin ?? 0][1]}"></i>${person(r).name}: ${r.label}<small>${[sum(r), extra(r), r.quiet ? 'only you' : ''].filter(Boolean).join(' · ')}</small></span></li>`)}</ol>
    <div class="dmine"><div role="group" aria-label="My dice colour">${SKINS.map(([n, c], i) => html`<button type="button" data-act="dSkin" data-arg="${i}" aria-pressed="${i == skin}" aria-label="${n} dice" title="${n}" style="background:${c}"></button>`)}</div>${btn('dSound', '', loud() ? 'Sound on' : 'Sound off', 'quiet')}</div>`;
  }
  // monsters the players haven't met, or that are hidden on this map, never give themselves away through a roll
  function hush() {
    const v = ui.route.v; if (v == 'c') { const c = get('chars', ui.route.id); return !!c && c.kind != 'pc' && !!c.unknown; }
    if (v == 'm' && String(U().sel).startsWith('tokens/')) { const t = get('tokens', U().sel.slice(7)), c = t && get('chars', t.char); return !!t && (!!t.hidden || (c?.kind != 'pc' && !!c?.unknown)); } return false;
  }
  const log = r => { ui.rolls.unshift(r); ui.rolls.length = Math.min(40, ui.rolls.length); show(r); render(); };
  // without a server there is nobody to share with, so the dice are rolled on this page
  function alone(label, e, adv) {
    const one = /^1d20\b/.test(e), a = rollDice(e); if (!a) return null; let k = a, drop = []; if (one && adv) { const b = rollDice(e); if ((adv > 0) != (a.total >= b.total)) k = b; drop = [[20, (k == a ? b : a).dice[0][1], 1]]; }
    return {by: 'You', label, total: k.total, detail: k.parts, dice: [...k.dice.map(([s, v, neg]) => [s, v, 0, neg]), ...drop], mod: k.mod, adv: one ? adv : 0, nat: one && [1, 20].includes(k.dice[0][1]) ? k.dice[0][1] : 0, skin};
  }
  async function go(label, e, sheet) {
    const adv = ui.adv; ui.adv = 0; if (innerWidth < 800) ui.tray = false; render();
    if (!S.db?.roll) { const r = alone(label, e, adv); if (!r) { toast('That isn’t a roll I can read.'); return null; } log(r); return r; }
    try { const r = await S.db.roll({label, expr: e, adv, skin, quiet: !!master() && (!open || (!!sheet && hush()))}); log(r); return r; }
    catch (x) { toast(x.code == 'invalid_argument' ? 'That isn’t a roll I can read.' : x.code == 'resource_exhausted' ? 'Slow down a little, then roll again.' : 'That roll didn’t go through. Try again.'); return null; }
  }
  Object.assign(A, {
    dAdd(k) { fresh(); if (Object.values(hand.n).reduce((a, b) => a + b, 0) < 40) hand.n[k] = (hand.n[k] || 0) + 1; render(); }, dMod(v) { fresh(); hand.mod = Math.max(-99, Math.min(99, hand.mod + +v)); render(); }, dClear() { hand.n = {}; hand.mod = 0; hand.rolled = false; render(); },
    dRoll() { const e = expr(); hand.rolled = true; return go(nice(e), e); }, dOpen(v) { open = v == 'on'; keep('dice-open', v); render(); }, dSkin(i) { skin = +i; keep('dice-skin', i); button(); render(); }, dSound() { keep('sound', loud() ? 'off' : 'on'); render(); },
    // a Hit Die is rolled like everything else, and heals what it shows
    // for a player the server rolls it and writes the Hit Points
    hd: (was => a => { if (isPlayer()) return was(a); const [id, d] = a.split('|'), k = calcPC(get('chars', id)); return go('Hit Die', `1d${d} ${k.m[2] < 0 ? '-' : '+'} ${Math.abs(k.m[2])}`, true).then(r => { const c = get('chars', id); if (!r || !c) return; const n = Math.max(1, r.total), max = calcPC(c).hp; setDoc('chars', id, {hdUsed: {...c.hdUsed, [d]: num(c.hdUsed?.[d]) + 1}, hpNow: Math.min(max, curHp(c, max) + n)}); toast(`Healed ${n} Hit Points.`, 1); }); })(A.hd)
  });
  const button = () => { const b = document.getElementById('dicebtn'); b.innerHTML = html`<img src="${pic(20, skin)}" alt=""><span>Dice</span>`; }; button();
  S.onRoll = log;
  return {view, roll: (label, e) => go(label, e, true), show, solid: shape, rest, turn: M, pieces, throws};
})();
trayView = Dice.view; roll = Dice.roll;

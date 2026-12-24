// Plays a cutscene over the whole screen, with sound, and keeps every player at the same moment.

/* ---------- sound: made here from simple tones, so there are no music files ---------- */
const CUT_TUNES = { // speed (milliseconds a step), chords (semitones from A2), melody over 32 steps, sound of each part
  calm: {ms: 300, ch: [[0, 7, 12, 16], [5, 12, 17, 21], [9, 16, 21, 24], [7, 14, 19, 23]], me: '4..7..9.7..4..2.4..7..b.9..7....', pad: .5, arp: 1},
  wonder: {ms: 210, ch: [[0, 7, 16, 23], [5, 12, 21, 28], [2, 9, 18, 24], [7, 14, 23, 26]], me: 'b...g...e...b..9b...i...g.......', pad: .7, arp: 1, bell: 1},
  road: {ms: 170, ch: [[0, 7, 12, 16], [7, 14, 19, 23], [9, 16, 21, 24], [5, 12, 17, 21]], me: '4.47.9.7c...9.7.9.9b.c.be...c...', bass: 1, arp: .7, drum: 'k...h...k.k.h...'},
  mystery: {ms: 260, ch: [[0, 7, 12, 15], [1, 8, 13, 17], [0, 7, 12, 15], [-2, 5, 10, 14]], me: '7.....6.7.......3.....2.0.......', pad: .8, arp: .5, bell: 1},
  sad: {ms: 340, ch: [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]], me: 'c..b..7.8..7..3.7..5..3.2.......', pad: .7, arp: .6},
  tension: {ms: 180, ch: [[0, 7, 12], [0, 7, 13], [0, 6, 12], [1, 8, 13]], me: '................................', pad: .5, bass: 1, drum: 'k.......k.k.....'},
  battle: {ms: 125, ch: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [-5, 2, 7, 11]], me: 'c.cf.c.ej.h.f.e.f.fh.f.ch.j.k.j.', bass: 1.3, arp: .6, drum: 'k.h.s.hkk.h.s.hh'},
  horror: {ms: 380, ch: [[0, 6, 13], [-1, 5, 12], [0, 6, 13], [1, 7, 11]], me: 'k.......j.......l...........i...', pad: 1, bell: .6, low: 1},
  triumph: {ms: 160, ch: [[0, 7, 12, 16], [5, 12, 17, 21], [7, 14, 19, 23], [0, 7, 12, 16]], me: 'c.c.c...e.c.e...g.g.h.g.e.g.j...', bass: 1, pad: .5, arp: .5, brass: 1, drum: 'k...s...k.k.s.ss'}
};
class CutSound {
  constructor(ctx) { this.on = true; if (ctx) this.wire(ctx); }
  wire(c) { this.c = c; const lim = c.createDynamicsCompressor(); this.main = c.createGain(); this.main.gain.value = this.on ? .9 : 0; this.main.connect(lim); lim.connect(c.destination); const n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
  start() { try { if (!this.c) this.wire(new AudioContext()); if (this.c.state != 'running') this.c.resume(); } catch { } }
  get ok() { return this.c?.state == 'running'; }
  mute(off) { this.on = !off; if (this.c) this.main.gain.setTargetAtTime(this.on ? .9 : 0, this.c.currentTime, .05); }
  tone(f, at, len, vol, type = 'square', out = this.main, slide) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(.02, len / 4)); g.gain.exponentialRampToValueAtTime(.0008, at + len); o.connect(g); g.connect(out); o.start(at); o.stop(at + len + .03); }
  hiss(at, len, vol, freq, type = 'lowpass', out = this.main, to, q = .7) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, at); if (to) f.frequency.exponentialRampToValueAtTime(to, at + len); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0008, at + len); s.connect(f); f.connect(g); g.connect(out); s.start(at, Math.random()); s.stop(at + len); }
  music(name) {
    if (!name || name == this.tune || !this.c) return; this.tune = name; clearInterval(this.beat); const c = this.c; if (this.bus) { const b = this.bus; b.gain.setTargetAtTime(0, c.currentTime, .35); setTimeout(() => b.disconnect(), 2500); this.bus = null; } const T = CUT_TUNES[name]; if (!T) return;
    const bus = this.bus = c.createGain(); bus.gain.value = 0; bus.gain.setTargetAtTime(.8, c.currentTime, .5); bus.connect(this.main); let step = 0, at = c.currentTime + .08; const go = () => { while (at < c.currentTime + .5) { this.step(T, step++, at, bus); at += T.ms / 1000; } }; go(); this.beat = setInterval(go, 160);
  }
  step(T, n, at, out) {
    const hz = s => 110 * 2 ** (s / 12), ch = T.ch[Math.floor(n / 16) % 4], q = n % 16, S = T.ms / 1000, m = T.me[n % 32], late = Math.floor(n / 32) % 4; // the melody rests every fourth time round
    if (T.pad && q == 0) for (const x of ch) { this.tone(hz(x), at, S * 17, .05 * T.pad, 'triangle', out); this.tone(hz(x) * 1.004, at, S * 17, .03 * T.pad, 'sawtooth', out); }
    if (T.low && q == 0) this.tone(hz(ch[0] - 12), at, S * 15, .16, 'sine', out);
    if (T.bass && q % 2 == 0) this.tone(hz(ch[q % 8 == 6 ? 1 : 0] - 12), at, S * 1.7, .11 * T.bass, 'triangle', out); if (T.arp) this.tone(hz(ch[[0, 2, 1, 3, 2, 1, 3, 2][q % 8] % ch.length] + 12), at, S * 1.6, .035 * T.arp, 'square', out);
    if (m != '.' && late != 3) { const f = hz(parseInt(m, 36) + 24); this.tone(f, at, S * (T.bell ? 7 : 3), T.bell ? .07 * T.bell : .05, T.bell ? 'sine' : T.brass ? 'sawtooth' : 'square', out); if (T.bell) this.tone(f * 2.76, at, S * 2, .015, 'sine', out); }
    const d = T.drum?.[q]; if (d == 'k') this.tone(130, at, .16, .3, 'sine', out, 42); if (d == 's') this.hiss(at, .13, .13, 1800, 'highpass', out); if (d == 'h') this.hiss(at, .04, .05, 7000, 'highpass', out);
  }
  place(a) { // the sound of the place itself
    if (a == this.amb || !this.c) return; this.amb = a; clearInterval(this.bits); const c = this.c; if (this.air) { const [g, s] = this.air; g.gain.setTargetAtTime(0, c.currentTime, .3); setTimeout(() => { try { s.stop(); } catch { } g.disconnect(); }, 2000); this.air = null; }
    const W = {wind: [420, .09, .13], sea: [600, .1, .12], rain: [2600, .07, 0], fire: [900, .03, 0], hum: [150, .09, .2]}[a]; if (W) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = W[0]; g.gain.value = 0; g.gain.setTargetAtTime(W[1], c.currentTime, .6); l.frequency.value = W[2] || .1; lg.gain.value = W[2] ? W[1] * .55 : 0; l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(this.main); s.start(); l.start(); this.air = [g, s]; }
    const bit = {fire: [170, () => Math.random() < .5 && this.hiss(c.currentTime, .03, .12 * Math.random(), 3000, 'highpass')], birds: [1500, () => { if (Math.random() < .5) { const f = 2200 + Math.random() * 1500; for (let i = 0; i < 3; i++) this.tone(f, c.currentTime + i * .11, .07, .02, 'sine', this.main, f * 1.3); } }], drip: [1900, () => Math.random() < .6 && this.tone(1500, c.currentTime, .12, .06, 'sine', this.main, 700)]}[a]; if (bit) this.bits = setInterval(() => this.ok && bit[1](), bit[0]);
  }
  hit(k) {
    if (!this.ok && !(this.c instanceof OfflineAudioContext)) return; const t = this.c.currentTime + .01, N = (...a) => this.hiss(...a), O = (...a) => this.tone(...a);
    ({shake: () => { N(t, 1.3, .5, 160); O(48, t, 1.2, .35, 'sine'); }, flash: () => O(900, t, .5, .08, 'sine', this.main, 1800), lightning: () => { N(t, .18, .6, 5000, 'highpass'); N(t + .05, 2.2, .6, 900, 'lowpass', this.main, 70); }, roar: () => { O(150, t, 1.5, .28, 'sawtooth', this.main, 55); O(97, t, 1.6, .28, 'sawtooth', this.main, 40); N(t, 1.5, .4, 900, 'bandpass', this.main, 220); },
      explosion: () => { N(t, 1.6, .8, 1600, 'lowpass', this.main, 60); O(110, t, .8, .5, 'sine', this.main, 28); }, ether: () => { N(t, 1.4, .5, 2400, 'lowpass', this.main, 90); O(1400, t, .9, .1, 'sine', this.main, 160); O(110, t, .7, .4, 'sine', this.main, 30); }, arcane: () => { N(t, 1, .35, 3000, 'bandpass', this.main, 300); O(500, t, .8, .1, 'triangle', this.main, 1600); O(100, t, .6, .35, 'sine', this.main, 34); }, fire: () => N(t, 1.2, .5, 500, 'bandpass', this.main, 1600), burn: () => N(t, 1.4, .3, 700, 'bandpass', this.main, 1200), ice: () => { for (let i = 0; i < 6; i++) O(1800 + Math.random() * 2200, t + i * .05, .25, .05, 'sine'); N(t, .3, .25, 5000, 'highpass'); },
      slash: () => N(t, .22, .45, 5200, 'bandpass', this.main, 900), claw: () => { for (const d of [0, .07, .14]) N(t + d, .14, .35, 3800, 'bandpass', this.main, 900); }, blood: () => { N(t, .16, .5, 700); O(140, t, .16, .3, 'sine', this.main, 60); }, heal: () => [0, 4, 7, 12, 16].forEach((s, i) => O(523 * 2 ** (s / 12), t + i * .09, .7, .07, 'sine')), bless: () => [0, 7, 12, 19].forEach((s, i) => O(440 * 2 ** (s / 12), t + i * .12, 1.1, .07, 'sine')), shield: () => O(300, t, .7, .1, 'triangle', this.main, 620), teleport: () => { O(300, t, .6, .08, 'square', this.main, 2400); N(t, .6, .15, 3000, 'bandpass'); }, dark: () => { O(70, t, 2, .3, 'sine', this.main, 38); N(t, 1.8, .2, 300); }, smoke: () => N(t, .8, .25, 1200, 'lowpass', this.main, 200),
      pulse: () => { for (let i = 0; i < 3; i++) for (const [d, v] of [[0, .6], [.33, .4]]) O(70, t + i * 1.5 + d, .26, v, 'sine', this.main, 38); }, alert: () => { O(700, t, .09, .09); O(1050, t + .1, .16, .09); }, bell: () => { for (const [f, v] of [[1, .2], [2.4, .09], [3.9, .05]]) O(196 * f, t, 3, v, 'sine'); }})[k]?.();
  }
  blip(i) { if (this.ok) this.tone(i, this.c.currentTime, .035, .022, 'square'); }
  end() { if (!this.c) return; this.music('off'); this.place(''); this.tune = this.amb = null; }
}

/* ---------- the screen ---------- */
const Cut = {
  snd: new CutSound(), ui: null, live: null, // live: {id, show, plan, from, now, stop, paused, mine, preview, notes, done}
  build() {
    const d = document.createElement('dialog'); d.id = 'cut'; d.setAttribute('aria-label', 'Cutscene'); d.innerHTML = html`<div class="cut-stage"><canvas></canvas><div class="cut-title"><b></b><span></span></div></div><div class="cut-say" hidden><canvas data-sp="" aria-hidden="true"></canvas><div><b></b><p><span></span><i></i></p></div></div><p class="cut-hear" aria-live="polite"></p><div class="cut-bar"></div>`; document.body.append(d);
    const q = s => d.querySelector(s); this.ui = {d, cv: q('.cut-stage canvas'), title: q('.cut-title'), say: q('.cut-say'), bar: q('.cut-bar'), hear: q('.cut-hear')}; this.stage = new CutStage(this.ui.cv);
    d.addEventListener('cancel', e => { e.preventDefault(); if (this.live?.preview) this.close(); });
    // on the window, so that no key reaches the map underneath even when nothing here has the focus
    addEventListener('keydown', e => { const L = this.live; if (!L) return; e.stopPropagation(); if (!L.mine) return; if (e.key == ' ' && e.target.tagName != 'BUTTON') { e.preventDefault(); this.act('pause'); } if (e.key == 'ArrowRight') this.act('next'); if (e.key == 'ArrowLeft') this.act('back'); if (e.key == 'Escape' && L.preview) this.close(); }, true);
    d.addEventListener('click', e => { const b = e.target.closest('[data-cut]'); this.snd.start(); if (b) { e.stopPropagation(); this.act(b.dataset.cut); } }); d.addEventListener('pointerdown', () => this.snd.start());
  },
  // m: {id, show, now, stop, paused}, as the server sends it; o.preview: only on this screen
  open(m, o = {}) {
    if (this.live && this.live.id == m.id) return this.sync(m); if (!m.show?.shots?.length) return; if (!this.ui) this.build(); const plan = cutPlan(m.show.shots);
    this.live = {id: m.id, show: m.show, plan, mine: !!o.mine, preview: !!o.preview, notes: o.notes || [], name: o.name || '', i: -1, sent: o.sent}; this.sync(m); if (!this.ui.d.open) this.ui.d.showModal(); this.ui.d.classList.toggle('mine', !!o.mine); this.snd.start(); this.snd.mute(this.muted); this._bar = null; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(t => this.frame(t));
    if (!o.preview) for (const w of [1200, 5000]) setTimeout(() => this.live?.id == m.id && S.db.cutAsk(), w); // a page that was still loading starts late, so it asks again where the others are
  },
  sync(m) { const L = this.live; if (!L || (m.id && m.id != L.id)) return; const off = L.at ? m.now - this.time() : 1e9; L.stop = m.stop; if (Math.abs(off) < 120 && L.paused == !!m.paused) return; L.base = m.now; L.at = performance.now(); L.paused = !!m.paused; if (Math.abs(off) > 1500) L.i = -1; },
  time() { const L = this.live; return Math.min(L.stop ?? L.plan.total, L.base + (L.paused ? 0 : performance.now() - L.at)); },
  frame() {
    const L = this.live; if (!L) return; this.raf = requestAnimationFrame(() => this.frame()); const T = this.time(); if (T >= L.plan.total) return this.finish(); let i = L.plan.starts.findLastIndex(s => T >= s); const s = L.show.shots[i], K = s._T ||= cutTimes(s), t = T - L.plan.starts[i], U = this.ui, slow = !this.ready(L, i);
    const box = U.cv.getBoundingClientRect(); if (box.width) this.stage.size(box.width * Math.min(2, devicePixelRatio || 1)); this.stage.draw(L.show, i, t, {clock: performance.now()}); if (slow) { const g = this.stage.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, U.cv.width, U.cv.height); }
    if (i != L.i) { const jump = L.i < 0; L.i = i; L.heard = new Set(); L.ln = -2; U.title.children[0].textContent = s.title; U.title.children[1].textContent = s.sub; U.title.hidden = !s.title && !s.sub; U.title.className = 'cut-title' + (s.set == 'worldmap' || s.cast.length || s.lines.length ? ' up' : ''); if (jump) for (let j = i; j >= 0; j--) if (L.show.shots[j].mus) { this.snd.music(L.show.shots[j].mus); break; } if (s.title) U.hear.textContent = [s.title, s.sub].filter(Boolean).join('. '); }
    if (this.snd.ok) { let j = i; while (j > 0 && !L.show.shots[j].mus) j--; this.snd.music(L.show.shots[j].mus || 'off'); this.snd.place(/rain|storm/.test(s.wx) ? 'rain' : /blizzard/.test(s.wx) ? 'wind' : CUT_SETS[s.set]?.amb || ''); }
    U.title.style.opacity = Math.max(0, Math.min(1, (t - 500) / 700, (K.dur - t) / 500 + (s.hold ? 1 : 0)));
    s.fx.forEach((f, j) => { const w = f.at == 'start' ? 350 : f.at == 'end' ? Math.max(400, K.dur - 1500) : K.dur * .5; if (t >= w && !L.heard.has(j)) { L.heard.add(j); if (t - w < 400) this.snd.hit(f.k); } });
    let n = K.lines.findIndex(([a, b]) => t >= a && t < b && b > a); if (n < 0 && s.hold && K.lines.length && t >= K.lines.at(-1)[1]) n = K.lines.length - 1; if (n != L.ln || (L.faced === false && s.lines[n]?.w >= 0 && cutSprite(s.cast[s.lines[n].w]?.k, L.show))) { L.ln = n; L.shown = 0; const l = s.lines[n]; U.say.hidden = !l; if (l) { const c = s.cast[l.w], pic = U.say.querySelector('canvas'); U.say.className = 'cut-say' + (l.loud ? ' loud' : '') + (l.n ? '' : ' tell'); pic.hidden = !c || !/^(s|my|p):/.test(c.k); L.faced = !!cutSprite(c?.k, L.show) || /^p:/.test(c?.k || ''); if (!pic.hidden) { pic.width = 64; pic.height = 60; this.face(pic, c.k, L.show); } U.say.querySelector('b').textContent = l.n; U.hear.textContent = (l.n ? l.n + ': ' : '') + l.text; } }
    if (n >= 0) { const l = s.lines[n], k = Math.min(l.text.length, Math.floor((t - K.lines[n][0]) / 34) + 1); if (k != L.shown) { L.shown = k; const [a, b] = U.say.querySelectorAll('p>*'); a.textContent = l.text.slice(0, k); b.textContent = l.text.slice(k); if (k % 2 && k < l.text.length && /\S/.test(l.text[k - 1]) && l.n) this.snd.blip(170 + (l.w + 2) * 67 % 260); } }
    this.bar(i, T);
  },
  // starts loading every picture the cutscene needs; a shot stays black for a moment if its own aren't there yet
  ready(L, i) {
    if (!PACK.by.size) return performance.now() - (L.t0 ||= performance.now()) > 5000; if (!L.need) { L.t0 ||= performance.now(); L.need = L.show.shots.map(s => { const d = CUT_SETS[s.set] || {}, k = [d.wall, d.wx, s.wx, ...(d.floors || []).map(f => f[0]), ...(d.on || []).map(o => o[0]), ...s.fx.map(f => CUT_FXPIC[f.k]?.[0])].map(id => PACK.by.get(id)).concat((d.props || []).map(p => cutPic(p[0])), s.cast.map(c => cutSprite(c.k, L.show))); return [...new Set(k.filter(Boolean).map(s => s.sheet))]; }); for (const l of L.need) l.forEach(sheet); }
    return L.need[i].every(f => sheet(f).complete) || performance.now() - L.t0 > 5000;
  },
  // a close picture of whoever is talking
  face(cv, k, show) { const g = cv.getContext('2d'), s = cutSprite(k, show); g.imageSmoothingEnabled = false; if (!s) return drawPerson(g, k, 0, 0, 0, 64, 90); const im = sheet(s.sheet), draw = () => { if (!im.naturalWidth) return; g.clearRect(0, 0, 64, 60); const [l, t, r, b] = s.bb || [0, 0, s.w, s.h], z = s.k == 'person' ? 60 / ((b - t) * .6) : Math.min(64 / (r - l), 60 / (b - t)); g.drawImage(im, s.x, s.y, s.w, s.h, 32 - (l + r) / 2 * z, 2 - t * z, s.w * z, s.h * z); }; draw(); im.addEventListener('load', draw, {once: true}); },
  bar(i, T) {
    const L = this.live, wait = L.stop != null && T >= L.stop, last = i == L.show.shots.length - 1, key = [i, L.paused, wait, this.muted, this.snd.ok].join(); if (key == this._bar) return; this._bar = key; const b = (k, t, c = '') => html`<button type="button" data-cut="${k}" class="${c}">${t}</button>`, sound = b('sound', this.muted || !this.snd.ok ? 'Turn sound on' : 'Sound off', this.snd.ok || this.muted ? 'quiet' : '');
    this.ui.bar.innerHTML = L.mine ? html`${L.notes[i] ? html`<p class="cut-note"><b>Only you see this:</b> ${L.notes[i]}</p>` : ''}<span>${L.preview ? 'Preview, only on your screen' : 'Playing for ' + L.sent}</span><span>Shot ${i + 1} of ${L.show.shots.length}</span>${b('back', 'Back')}${wait ? b('go', last ? 'Finish' : 'Continue', 'main') : html`${b('pause', L.paused ? 'Resume' : 'Pause', L.paused ? 'main' : '')}${b('next', last ? 'Finish' : 'Next shot')}`}${sound}${b('end', L.preview ? 'Close preview' : 'End for everyone', L.preview ? '' : 'red')}` : html`${L.paused ? html`<span>The master paused</span>` : ''}${sound}`;
  },
  act(k) {
    const L = this.live; if (!L) return; const T = this.time(), i = Math.max(0, L.i), P = L.plan;
    if (k == 'sound') { if (this.snd.ok) this.muted = !this.muted; else { this.muted = false; this.snd.start(); } this.snd.mute(this.muted); this._bar = null; return; } if (!L.mine) return;
    if (k == 'end') return L.preview ? this.close() : S.db.cutEnd(); if (k == 'back') return this.seek(P.starts[T - P.starts[i] > 1500 ? i : Math.max(0, i - 1)], false); if (k == 'pause') return this.seek(null, !L.paused); if (k == 'next' || k == 'go') return this.seek(P.starts[i + 1] ?? P.total, false);
  },
  seek(at, paused) { const L = this.live, now = at ?? this.time(); if (!L.preview) return S.db.cutGo({at, paused}); this.sync({now, paused, stop: L.plan.holds.find(h => h > now) ?? null}); },
  finish() { const L = this.live; this.close(); if (L.mine && !L.preview) toast('The cutscene is over.'); },
  close() { this.live = null; cancelAnimationFrame(this.raf); this.snd.end(); if (this.ui?.d.open) this.ui.d.close(); if (this.ui) { this.ui.say.hidden = true; this.ui.hear.textContent = ''; } },

  /* ----- from the saved cutscene ----- */
  notes: d => (d.shots || []).map(s => s.note || ''),
  to: d => get('groups', d.group)?.name || (d.group ? 'nobody' : 'everyone'),
  preview(d, from = 0) { const show = cutPack(d, get, d.group || PL()?.g || all('groups')[0]?.id || ''), plan = cutPlan(show.shots), now = plan.starts[from] || 0; this.close(); this.open({id: 'preview', show, now, stop: plan.holds.find(h => h > now) ?? null}, {mine: true, preview: true, notes: this.notes(d)}); },
  // the master starts it on everybody's screen
  async play(id) {
    const d = get('scenes', id); if (!d?.shots?.length) return; this.snd.start(); if (!S.me) return this.preview(d); S.flushAll();
    for (let i = 0; i < 60 && S.pending('scenes', id); i++) await new Promise(r => setTimeout(r, 100)); if (S.pending('scenes', id)) return toast('Your last changes aren’t saved yet. Check your connection and try again.');
    try { await S.db.cut(id, d.group || ''); } catch { toast('The cutscene couldn’t start. Try again.'); }
  }
};
S.onCut = m => {
  if (m.t == 'cutEnd') { if (Cut.live && !Cut.live.preview) Cut.close(); return; } if (m.t == 'cutAt') return Cut.live?.preview ? null : Cut.sync(m); const d = m.scene && get('scenes', m.scene);
  if (Cut.live?.preview) Cut.close(); $('#dlg').open && $('#dlg').close(); Cut.open(m, isPlayer() ? {} : {mine: true, notes: d ? Cut.notes(d) : [], sent: get('groups', m.to)?.name || 'everyone'});
};
if (S.cutWait) { const m = S.cutWait; S.cutWait = null; setTimeout(() => S.onCut(m)); }

/* ---------- where the app meets it ---------- */
const Cuts = {
  el: null,
  async draw(on, id) {
    const box = $('#cuts'); if (box) box.hidden = !on; if (!on) { if (this.el) CutEditor.off(); return; } if (this.el) return CutEditor.show(id); if (this.loading) return; this.loading = true;
    const root = box || Object.assign(document.createElement('div'), {id: 'cuts'}); if (!box) $('#page').after(root); root.innerHTML = '<p class="empty">Opening the cutscenes…</p>';
    try { await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), {src: 'cutscenes/cut-editor.js', onload: ok, onerror: no}))); CutEditor.mount(root); this.el = root; } catch (e) { console.warn(e); root.innerHTML = '<p class="empty">The cutscene editor didn’t load. Check your connection and open this page again.</p>'; } this.loading = false; if (this.el) render();
  },
  pick() { // during a session: choose one and it plays
    const g = PL()?.g, l = all('scenes').sort((a, b) => (b.group == g) - (a.group == g) || byName(a, b)), d = $('#dlg'); d.innerHTML = html`<div class="dh"><h2>Play a cutscene</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div>${l.length ? html`<ul class="cutpick">${l.map(x => html`<li><span><b>${x.name || 'Unnamed cutscene'}</b><small>For ${Cut.to(x)}, ${cutLength(x)}</small></span>${btn('cutPlay', x.id, 'Play now', 'main')}</li>`)}</ul>` : html`<p>You haven’t made any cutscenes yet.</p>`}<div class="row">${btn('cutAll', '', l.length ? 'Edit or make cutscenes' : 'Make a cutscene', l.length ? '' : 'main')}</div>`; d.showModal();
  }
};
const cutLength = d => { const s = Math.round(cutPlan((d.shots || []).map(s => ({...s, lines: (s.lines || []).filter(l => l.text)}))).total / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
Object.assign(A, {cutPick() { Cuts.pick(); }, cutPlay(id) { $('#dlg').open && $('#dlg').close(); Cut.play(id); }, cutAll() { $('#dlg').close(); go('cutscenes'); }});

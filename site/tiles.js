// The world map's look: every land type, its colours and the little drawings on top.
// Codes are saved in the map data, so add new types at the end and never reorder.
const TILE = 12;
const TERRAIN = [
  {id: 'Deep sea', c: ['#16405f', '#184565', '#143b59'], water: 1}, {id: 'Shallow sea', c: ['#2b7892', '#2f8099', '#27708a'], water: 1},
  {id: 'Pack ice', c: ['#cfe9ef', '#bfe0ea', '#e3f4f6']}, {id: 'Snow', c: ['#eaf1f3', '#e0eaee', '#f5f9f9']},
  {id: 'Snowy peaks', c: ['#dfe9ee', '#d2dfe7', '#eef4f6'], o: 'peak'}, {id: 'Grass', c: ['#7fa94f', '#769f49', '#88b257']},
  {id: 'Forest', c: ['#5f9145', '#578840', '#67994a'], o: 'tree'}, {id: 'Jungle', c: ['#2f7440', '#2a6a3a', '#357e47'], o: 'jungle'},
  {id: 'Mist forest', c: ['#3f6f62', '#39675b', '#46786a'], o: 'old'}, {id: 'Mountains', c: ['#8b8578', '#817b6f', '#959082'], o: 'mount'},
  {id: 'Hills', c: ['#93a457', '#8a9b50', '#9cac60'], o: 'hill'}, {id: 'Farmland', c: ['#d1b45c', '#c4a64f', '#dcc06b'], o: 'farm'},
  {id: 'Town', c: ['#a99a83', '#9f907a', '#b3a48d'], o: 'house'}, {id: 'Beach', c: ['#e2cf98', '#d9c58c', '#ead9a6']},
  {id: 'Dark rock', c: ['#565665', '#4d4d5b', '#5f5f6f'], o: 'rock'}, {id: 'Swamp', c: ['#5f7a4d', '#4f6e54', '#6a8455'], o: 'reed'},
  {id: 'Road', c: ['#c2a273', '#b89868', '#cbac7e']}, {id: 'River', c: ['#3f93b4', '#4a9ebd', '#3889aa'], water: 1},
  {id: 'Marble city', c: ['#dcd8c9', '#d2cebf', '#e6e2d5'], o: 'marble'}, {id: 'Wooden dock', c: ['#8d6340', '#7f5838', '#99704a']}
];
const CODE = '0123456789abcdefghijklmnopqrstuvwxyz';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function art(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw((x, y, a, b, col) => { g.fillStyle = col; g.fillRect(x, y, a, b); }, g); return c; }
function peakArt(w, h, seed, L, D, cap, K) {
  return art(w, h, p => {
    const px = Math.floor(w * (.42 + .16 * hash(seed, 1)));
    let l = px, r = px, split = px;
    for (let y = 0; y < h; y++) {
      const t = y / (h - 1);
      l = Math.max(0, Math.round(px - px * t + (hash(y, seed, 2) - .5) * 2)); r = Math.min(w - 1, Math.round(px + (w - 1 - px) * t + (hash(y, seed, 3) - .5) * 2));
      split += hash(y, seed, 4) > .45 ? 1 : hash(y, seed, 4) < .15 ? -1 : 0; split = Math.min(r, Math.max(l, split));
      p(l, y, split - l + 1, 1, L); p(split, y, r - split + 1, 1, D);
      const snow = cap * h + (hash(y, seed, 6) - .5) * 4;
      if (y < snow) { p(l, y, split - l + 1, 1, '#fbfdfd'); p(split, y, r - split + 1, 1, '#b7cbd9'); }
      else if (hash(y, seed, 5) > .55) p(l + Math.floor((split - l) * hash(y, seed, 7)), y, 2, 1, K);
      p(l, y, 1, 1, K); if (y > 2) p(r, y, 1, 1, K);
    }
  });
}
const round = (w, h, L, M, D, trunk) => art(w, h, p => {
  if (trunk) p((w >> 1) - 1, h - 4, 2, 4, trunk);
  const H = h - (trunk ? 3 : 0);
  for (let y = 0; y < H; y++) { const t = (y + .5) / H * 2 - 1, r = Math.sqrt(1 - t * t) * w / 2, a = Math.round(w / 2 - r), b = Math.round(w / 2 + r);
    p(a, y, b - a, 1, y > H * .66 ? D : M); if (y < H * .6) p(a + 1, y, Math.max(1, (b - a) * .5 | 0), 1, L); }
  p(w * .6 | 0, H * .45 | 0, 1, 1, L); p(w * .3 | 0, H * .72 | 0, 2, 1, M);
});
const pine = (w, h, L, D) => art(w, h, p => { for (let y = 0; y < h - 2; y++) { const r = 1 + (y % 4) * .8 + y * .28, a = Math.max(0, Math.round(w / 2 - r)), b = Math.min(w, Math.round(w / 2 + r)); p(a, y, b - a, 1, D); p(a, y, Math.ceil((b - a) / 2), 1, L); } p((w >> 1) - 1, h - 2, 2, 2, '#4a3527'); });
const palm = s => art(12, 14, p => { p(5, 6, 2, 8, '#6b4a2c'); for (const [x, y, w] of [[1, 3, 10], [0, 4, 4], [8, 4, 4], [3, 1, 6], [0, 6, 2], [10, 6, 2], [4, 5, 4]]) p(x, y, w, 2, s ? '#2f8a45' : '#46a350'); p(3, 1, 4, 1, '#7cc55f'); p(1, 3, 5, 1, '#6bbb59'); });
const house = (roof, dark, wall = '#eaddc0') => art(9, 10, p => { p(1, 5, 7, 5, wall); p(6, 5, 2, 5, '#c5b18d'); p(0, 3, 9, 3, roof); p(1, 1, 7, 2, roof); p(5, 1, 3, 2, dark); p(6, 3, 3, 3, dark); p(3, 7, 2, 3, '#5b4030'); p(1, 1, 7, 1, '#ffffff33'); });
const spire = (h, roof) => art(8, h, p => { p(1, 7, 6, h - 7, '#f3efe2'); p(5, 7, 2, h - 7, '#c6c1b0'); p(3, 0, 2, 3, roof); p(2, 3, 4, 2, roof); p(1, 5, 6, 2, roof); p(4, 0, 1, 7, '#00000030'); for (let y = 10; y < h - 2; y += 4) p(3, y, 1, 2, '#53788c'); p(2, h - 3, 2, 3, '#8b7a5c'); });
let OBJ;
function makeObjects() {
  OBJ = {
    peak: [1, 2, 3, 4].map(s => peakArt(38 + s % 3 * 5, 25 + s * 2, s, '#a3b3c0', '#6d7f93', .62, '#59697c')),
    mount: [5, 6, 7, 8].map(s => peakArt(34 + s % 3 * 5, 20 + s % 4 * 3, s, '#a39a88', '#6e675d', .2, '#574f48')),
    hill: [0, 1].map(s => round(16 + s * 4, 9, '#b0be72', '#93a457', '#73853f')),
    tree: [[10, 12], [9, 11], [11, 13]].map(([w, h]) => round(w, h, '#6faa4b', '#4a8a3d', '#326a34', '#5d4129')).concat(pine(10, 14, '#4d8a4a', '#33683c')),
    jungle: [round(13, 13, '#3f9a4b', '#2a7a3c', '#1a5a31', '#4a3622'), palm(0), round(11, 12, '#57ad4d', '#33843f', '#1f6234', '#4a3622'), palm(1)],
    old: [round(14, 17, '#5fa08c', '#3a7567', '#245248', '#3f3a35'), pine(12, 19, '#4c8a7b', '#28594f'), round(12, 15, '#4d8f80', '#2f6a5d', '#1e4a42', '#3f3a35')],
    farm: [art(12, 12, p => { for (let y = 1; y < 12; y += 3) { p(0, y, 12, 1, '#a98a3c'); p(0, y + 1, 12, 1, '#ead07c'); } }), art(12, 12, p => { for (let x = 1; x < 12; x += 3) { p(x, 0, 1, 12, '#8fa04a'); p(x + 1, 0, 1, 12, '#b9c262'); } }), art(12, 12, p => { for (let y = 2; y < 12; y += 4) p(0, y, 12, 1, '#b3914a'); })],
    house: [house('#b5523b', '#8c3b2c'), house('#7f8f9c', '#5e6c79'), house('#c47a42', '#985a2f'), house('#4c7f8d', '#36606d')],
    marble: [spire(17, '#4b9fb8'), spire(23, '#c79a45'), spire(13, '#5aaec4'), house('#e6e1d0', '#bdb7a4', '#f7f4ea')],
    rock: [peakArt(11, 10, 11, '#7b7b8c', '#45454f', 0, '#36363f'), peakArt(15, 15, 12, '#74748a', '#3f3f4b', .15, '#30303a')],
    reed: [art(10, 8, p => { p(1, 2, 1, 6, '#8ba35c'); p(4, 0, 1, 8, '#a3b36a'); p(7, 3, 1, 5, '#7c9552'); p(0, 7, 10, 1, '#3f6d74'); })]
  };
}
const KEEP = {peak: .36, mount: .38, hill: .4, tree: .8, jungle: .85, old: .8, farm: 1, house: .72, marble: .6, rock: .13, reed: .4};

// Draws the terrain grid on one canvas. Only the touched part is redrawn when the master paints.
class WorldCanvas {
  constructor(w, h) {
    this.w = w; this.h = h; this.grid = new Uint8Array(w * h);
    this.cv = document.createElement('canvas'); this.cv.width = w * TILE; this.cv.height = h * TILE; this.g = this.cv.getContext('2d', {willReadFrequently: false});
    this.pal = TERRAIN.map(t => t.c.map(rgb)); if (!OBJ) makeObjects();
  }
  at(x, y) { x = x < 0 ? 0 : x >= this.w ? this.w - 1 : x; y = y < 0 ? 0 : y >= this.h ? this.h - 1 : y; return this.grid[y * this.w + x]; }
  redraw(x0 = 0, y0 = 0, x1 = this.w - 1, y1 = this.h - 1) {
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(this.w - 1, x1 + 2); y1 = Math.min(this.h - 1, y1 + 3);
    const X = x0 * TILE, Y = y0 * TILE, W = (x1 - x0 + 1) * TILE, H = (y1 - y0 + 1) * TILE, im = this.g.createImageData(W, H), d = im.data;
    const smooth = (x, y, s) => { const a = x >> 3, b = y >> 3, u = (x & 7) / 8, v = (y & 7) / 8; return (hash(a, b, s) * (1 - u) + hash(a + 1, b, s) * u) * (1 - v) + (hash(a, b + 1, s) * (1 - u) + hash(a + 1, b + 1, s) * u) * v; };
    const pick = new Uint8Array((W + 4) * (H + 4)), S = W + 4;
    for (let j = 0; j < H + 4; j++) for (let i = 0; i < S; i++) {
      const wx = X + i - 2, wy = Y + j - 2;
      pick[j * S + i] = this.at(Math.floor((wx + (smooth(wx + 4096, wy + 4096, 1) - .5) * 13) / TILE), Math.floor((wy + (smooth(wx + 4096, wy + 4096, 2) - .5) * 13) / TILE));
    }
    const wet = TERRAIN.map(t => t.water);
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
      const q = (j + 2) * S + i + 2, t = pick[q], wx = X + i, wy = Y + j;
      const n = hash(wx >> 1, wy >> 1, 9), c = this.pal[t][n < .16 ? 1 : n > .88 ? 2 : 0]; let [r, g, b] = c;
      if (wet[t]) {
        if (!wet[pick[q - 2]] || !wet[pick[q + 2]] || !wet[pick[q - 2 * S]] || !wet[pick[q + 2 * S]]) { r += 70; g += 70; b += 60; }
        else if (!wet[pick[q - 1]] || !wet[pick[q + 1]]) { r += 40; g += 40; b += 40; }
      } else if (wet[pick[q + S]] || wet[pick[q + 2 * S]]) { r *= .66; g *= .66; b *= .7; }
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
    }
    const g = this.g; g.putImageData(im, X, Y); g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip();
    for (const flat of [1, 0]) for (let y = y0 - 1; y <= Math.min(this.h - 1, y1 + 3); y++) for (let x = x0 - 2; x <= x1 + 2; x++) {
      if (x < 0 || y < 0 || x >= this.w) continue;
      const o = TERRAIN[this.at(x, y)]?.o; if (!o || (o == 'farm') != !!flat) continue;
      const r = hash(x, y, 3); if (r > KEEP[o]) continue;
      if (flat) { const s = OBJ.farm[Math.floor(hash(x >> 2, y >> 2, 5) * 3)]; if (this.at(x + 1, y) == 11 && this.at(x - 1, y) == 11 && this.at(x, y + 1) == 11 && this.at(x, y - 1) == 11) g.drawImage(s, x * TILE, y * TILE); continue; }
      const a = OBJ[o], s = a[Math.floor(hash(x, y, 4) * a.length)], jx = Math.round((hash(x, y, 6) - .5) * 5);
      const px = x * TILE + ((TILE - s.width) >> 1) + jx, py = y * TILE + TILE - s.height;
      g.fillStyle = '#0a1a2430'; g.fillRect(px + 2, py + s.height - 2, s.width, 2);
      g.drawImage(s, px, py);
    }
    g.restore();
  }
}

// Landmarks: larger drawings for the places the master pins.
const PLACES = {
  capital: ['Capital', 40, 44, p => { for (const [x, y, w, r] of [[2, 22, 8, '#4b9fb8'], [30, 22, 8, '#4b9fb8'], [8, 13, 9, '#c79a45'], [23, 13, 9, '#c79a45'], [14, 6, 12, '#4b9fb8']]) { p(x, y, w, 44 - y, '#f4f0e4'); p(x + w - 3, y, 3, 44 - y, '#c3bda9'); p(x, y - 2, w, 2, r); p(x + 1, y - 4, w - 2, 2, r); p(x + (w >> 1) - 1, y - 6, 2, 2, r); for (let j = y + 4; j < 38; j += 6) p(x + 2, j, 2, 3, '#42687c'); } p(0, 36, 40, 8, '#dcd6c4'); p(0, 34, 40, 2, '#fbf9f0'); p(17, 37, 6, 7, '#5b4030'); p(19, 0, 2, 2, '#9ff0fa'); }],
  city: ['City', 34, 28, p => { p(0, 18, 34, 10, '#b8ac93'); p(0, 16, 34, 2, '#d9cfb8'); for (const [x, y, r] of [[3, 7, '#b5523b'], [13, 3, '#4c7f8d'], [23, 8, '#c47a42']]) { p(x, y + 4, 8, 14, '#efe5cd'); p(x + 5, y + 4, 3, 14, '#c9b995'); p(x - 1, y + 2, 10, 3, r); p(x + 1, y, 6, 2, r); p(x + 2, y + 8, 2, 3, '#4b6472'); } p(14, 20, 6, 8, '#5b4030'); }],
  village: ['Village', 26, 16, (p, g) => { g.drawImage(house('#b5523b', '#8c3b2c'), 0, 5); g.drawImage(house('#c47a42', '#985a2f'), 9, 0); g.drawImage(house('#7f8f9c', '#5e6c79'), 17, 6); }],
  fortress: ['Fortress or prison', 38, 40, p => { for (const [x, y, w] of [[2, 16, 8], [28, 14, 8], [10, 8, 8], [20, 4, 8]]) { p(x, y, w, 40 - y, '#4b4f60'); p(x, y, 3, 40 - y, '#6a7083'); p(x + (w >> 1) - 1, y - 4, 2, 4, '#363a48'); p(x + 1, y - 2, w - 2, 2, '#363a48'); p(x, y, w, 1, '#dfeaf0'); p(x + 3, y + 7, 2, 4, '#8fe3ee'); } p(0, 28, 38, 12, '#3b3f4e'); for (let x = 0; x < 38; x += 5) p(x, 26, 3, 3, '#3b3f4e'); p(0, 28, 38, 1, '#dfeaf0'); p(16, 31, 7, 9, '#1d1f28'); p(18, 31, 1, 9, '#6a7083'); p(21, 31, 1, 9, '#6a7083'); }],
  port: ['Port', 36, 32, p => { p(0, 24, 36, 4, '#8d6340'); for (const x of [2, 11, 20, 29]) p(x, 27, 2, 5, '#5e4029'); p(4, 12, 11, 12, '#efe5cd'); p(3, 9, 13, 4, '#4c7f8d'); p(8, 18, 4, 6, '#5b4030'); p(24, 4, 2, 17, '#5e4029'); p(18, 7, 6, 10, '#f6f1e2'); p(26, 6, 6, 9, '#e7dfc9'); p(18, 20, 15, 4, '#7a4b2f'); p(20, 23, 11, 2, '#5e3823'); p(26, 2, 5, 3, '#d9513c'); }],
  temple: ['Temple', 34, 28, p => { ['#b8862f', '#c99639', '#d8a745', '#e6bb59'].forEach((c, i) => { p(i * 4, 22 - i * 6, 34 - i * 8, 6, c); p(i * 4, 22 - i * 6, 34 - i * 8, 1, '#f7da8c'); p(28 - i * 4 + 0, 23 - i * 6, 3, 5, '#93661f'); }); p(14, 4, 6, 24, '#f0cf7a'); p(15, 1, 4, 5, '#3c2a17'); for (let y = 9; y < 28; y += 2) p(14, y, 6, 1, '#b8862f'); }],
  ruin: ['Ruins', 30, 22, p => { for (const [x, y] of [[1, 8], [8, 3], [16, 10], [24, 5]]) { p(x, y, 4, 22 - y, '#b9b6a8'); p(x + 3, y, 1, 22 - y, '#7f7d73'); p(x - 1, y, 6, 2, '#d3d0c2'); p(x, y + 8, 2, 2, '#5f8a4b'); } p(8, 1, 11, 3, '#c7c4b6'); p(0, 20, 30, 2, '#8c897d'); }],
  mine: ['Mine or cave', 28, 22, p => { for (let y = 0; y < 22; y++) p(Math.max(0, 11 - y), y, Math.min(28, 6 + y * 2), 1, y % 5 ? '#7d766b' : '#8e877a'); p(8, 9, 12, 13, '#6b4a2c'); p(10, 11, 8, 11, '#17130f'); p(9, 20, 10, 1, '#b9b6a8'); p(12, 17, 5, 3, '#9ba4ab'); }],
  bridge: ['Bridge city', 46, 26, p => { p(0, 12, 46, 5, '#cfc6b0'); p(0, 11, 46, 1, '#f1ead6'); for (const x of [4, 17, 30]) { p(x, 17, 3, 9, '#a49b86'); p(x + 9, 17, 3, 9, '#a49b86'); p(x + 3, 17, 6, 2, '#b8af99'); } for (const [x, h, r] of [[3, 8, '#b5523b'], [12, 11, '#4c7f8d'], [21, 9, '#c47a42'], [29, 12, '#4b9fb8'], [38, 7, '#b5523b']]) { p(x, 12 - h + 2, 6, h - 2, '#efe5cd'); p(x + 4, 12 - h + 2, 2, h - 2, '#c9b995'); p(x - 1, 12 - h, 8, 2, r); } }],
  tower: ['Tower', 16, 34, p => { p(3, 9, 10, 25, '#c9c3b2'); p(9, 9, 4, 25, '#98917f'); p(1, 7, 14, 3, '#4c7f8d'); p(3, 4, 10, 3, '#4c7f8d'); p(6, 0, 4, 4, '#36606d'); for (let y = 13; y < 27; y += 6) p(6, y, 2, 4, '#42687c'); p(6, 28, 4, 6, '#5b4030'); }],
  spirit: ['Spirit site', 28, 32, p => { p(11, 14, 6, 18, '#3f5a50'); p(9, 10, 10, 8, '#587a6c'); for (const s of [0, 1]) { const f = x => s ? 27 - x : x; for (const [x, y, w, h] of [[8, 5, 2, 6], [5, 3, 2, 5], [2, 0, 2, 5], [6, 7, 3, 2]]) p(s ? 28 - x - w : x, y, w, h, '#9adfe0'); p(f(11), 13, 1, 1, '#d7ffff'); } p(4, 28, 20, 4, '#46786a'); p(6, 27, 16, 1, '#8fd1c4'); }],
  mountain: ['Mountain pass', 34, 30, (p, g) => g.drawImage(peakArt(34, 30, 21, '#a3b3c0', '#6d7f93', .55, '#59697c'), 0, 0)],
  ship: ['Ship or steel bird', 30, 26, p => { p(14, 2, 2, 18, '#5e4029'); p(5, 4, 9, 11, '#f6f1e2'); p(16, 6, 8, 9, '#e0d8c1'); p(2, 18, 26, 4, '#7a4b2f'); p(5, 22, 20, 3, '#5e3823'); p(16, 1, 6, 3, '#d9513c'); }],
  secret: ['Mystery', 22, 28, p => { for (let y = 0; y < 26; y++) { const r = y < 9 ? y + 1 : (26 - y) * .56; p(Math.round(11 - r), y, Math.round(r), 1, '#bff6fb'); p(11, y, Math.round(r), 1, '#5cc3d6'); } p(8, 5, 2, 12, '#ffffff'); p(3, 26, 16, 2, '#33606f'); }]
};
// The sprite pack's markers replace these drawings once they have loaded. Its other markers can be picked too.
const MARKERS = {capital: 'map-capital', city: 'map-city', village: 'map-village', fortress: 'map-fortress', port: 'map-port', temple: 'map-temple', ruin: 'map-ruins', mine: 'map-mine', bridge: 'map-longbridge', tower: 'map-tower', spirit: 'map-spirit', mountain: 'map-pass', ship: 'map-ship', secret: 'map-mystery'};
const placeArt = {};
function placeIcon(k) {
  const s = PACK.by.get(MARKERS[k] || k), im = s && sheet(s.sheet);
  if (im?.naturalWidth) return placeArt['+' + k] ||= art(s.w, s.h, (p, g) => g.drawImage(im, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h));
  const o = PLACES[k]?.[3] ? k : 'village'; return placeArt[o] ||= art(PLACES[o][1], PLACES[o][2], PLACES[o][3]);
}

// Stand-in people, used until a character is given a drawn sprite. "p:cloth:hair:skin:hat"
const OUTFITS = ['#8c3b2c', '#36606d', '#5f7a3d', '#6a4b86', '#a8743a', '#4b4f60', '#c9c3b2', '#a34a68'], HAIRS = ['#2c211c', '#6b4326', '#b98a4b', '#d9d4c8', '#8c3b2c', '#3f4654'], SKINS = ['#f0c7a0', '#d69f72', '#a56f48', '#6e4630', '#eef3f5'];
const HATS = ['Hair', 'Hood', 'Helmet', 'Cap'];
const personCache = {};
function person(key, frame = 0) {
  const id = key + '|' + frame; if (personCache[id]) return personCache[id];
  const [, o = 0, hr = 0, sk = 0, ht = 0] = String(key).split(':').map(Number), C = OUTFITS[o] || OUTFITS[0], R = HAIRS[hr] || HAIRS[0], K = SKINS[sk] || SKINS[0];
  return personCache[id] = art(16, 24, p => {
    const b = frame ? 1 : 0, dk = '#00000038', out = '#1c1a22';
    p(4, 1 + b, 8, 9, out); p(3, 2 + b, 10, 7, out); p(3, 10 + b, 10, 8, out); p(2, 11 + b, 12, 6, out); p(4, 17, 3, 6, out); p(9, 17, 3, 6, out); p(4, 22, 8, 1, out);
    p(5, 17, 2, 5, '#4a3a33'); p(9, 17, 2, 5, '#4a3a33');
    p(4, 11 + b, 8, 7, C); p(9, 11 + b, 3, 7, dk); p(3, 12 + b, 1, 4, C); p(12, 12 + b, 1, 4, C); p(3, 15 + b, 1, 1, K); p(12, 15 + b, 1, 1, K); p(4, 15 + b, 8, 1, '#3a2c22'); p(7, 15 + b, 2, 1, '#d8b35a');
    p(4, 3 + b, 8, 6, K); p(5, 2 + b, 6, 1, K); p(10, 3 + b, 2, 6, '#00000022'); p(5, 6 + b, 1, 2, out); p(9, 6 + b, 1, 2, out);
    if (ht == 1) { p(4, 2 + b, 8, 2, C); p(3, 3 + b, 2, 7, C); p(11, 3 + b, 2, 7, C); p(5, 1 + b, 6, 1, C); p(11, 3 + b, 2, 7, dk); }
    else if (ht == 2) { p(4, 2 + b, 8, 3, '#aab4bb'); p(5, 1 + b, 6, 1, '#d5dde1'); p(3, 3 + b, 1, 5, '#aab4bb'); p(12, 3 + b, 1, 5, '#7f8b94'); p(7, 4 + b, 2, 4, '#7f8b94'); }
    else { p(4, 2 + b, 8, 2, R); p(5, 1 + b, 6, 1, R); p(3, 3 + b, 2, 4, R); p(11, 3 + b, 2, 4, R); if (ht == 3) { p(3, 2 + b, 10, 2, C); p(5, 0 + b, 6, 2, C); } }
  });
}

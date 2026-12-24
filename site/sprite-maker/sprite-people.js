// Humanoid rig: one body, many races, outfits, hair, hats and weapons.
(() => {
const { sin, cos, PI, max } = Math, { mat, rng, Model } = VE;
let STEEL = mat('#8f9bad', { shine: 1 }), DARK = mat('#3a3f4d', { shine: 1 }), GOLD = mat('#d9a441', { shine: 1 }), WOOD = mat('#7a5233'), LEATHER = mat('#6b4630');
const ICE = mat('#5fd4f4', { glow: 1 }), INK = { ...mat('#1b1626', {}), pri: 2.2, lift: 1.5 }, WHITE = { ...mat('#f4f0ea', {}), pri: 1.6, lift: 1 };
let BONE = mat('#ddd3b8'), SILVER = mat('#c3ccd8', { shine: 1 });
Object.assign(VE, { M: { STEEL, DARK, GOLD, WOOD, LEATHER, ICE, INK, WHITE, BONE, SILVER } });

VE.RACES = {
  human: { }, elf: { h: 1.05, w: .92, ears: 'long' }, dwarf: { h: .78, w: 1.2, head: 1.08 }, orc: { h: 1.08, w: 1.22, tusks: 1, jaw: 1, ears: 'point' },
  halfling: { h: .7, w: .85, head: 1.02, ears: 'point' }, goblin: { h: .68, w: .82, head: 1.12, ears: 'wide' },
  keim: { h: 1.32, w: 1.5, head: 1.02, fur: '#e9eef2', tusks: 1, flat: 1, bare: 1 },
  skeleton: { bones: 1, w: .9 }, zombie: { ears: 'none' }, ogre: { h: 1.5, w: 1.75, head: .92, jaw: 1, tusks: 1, ears: 'point', bare: 1 },
  troll: { h: 1.55, w: 1.25, head: .9, ears: 'point', tusks: 1, bare: 1, nose: 1 }, lizard: { h: 1.02, w: 1.05, snout: 1, tail: 1, ears: 'none' },
  child: { h: .66, w: .74, head: .98 },
  tiefling: { ears: 'point', horns: 'curved', tails: 'devil' }, dragonborn: { h: 1.08, w: 1.14, snout: 1, tail: 1, ears: 'none', horns: 'back' }, gnome: { h: .66, w: .82, head: 1.1, ears: 'point' },
  goliath: { h: 1.17, w: 1.2, jaw: 1 },
};

const tufts = (m, n, seed, f, c) => { const r = rng(seed); for (let i = 0; i < n; i++) f(m, r, c); };

const HAIR = {
  none() {},
  short(m, c) { m.ball(0, -1.7, 1.9, [10.4, 9.8, 9.9], c); m.ball(-3.6, 5.6, 6.4, [4.8, 3.8, 2.8], c); m.ball(3.8, 5.4, 6.6, [4.6, 3.8, 2.6], c); },
  parted(m, c) { HAIR.short(m, c); m.ball(-6.6, 4, 3, [3.6, 4.6, 5.4], c); },
  long(m, c) { HAIR.short(m, c); m.ball(0, -5.2, -6, [9.6, 5.4, 12], c); m.ball(-8.6, 0, -3.5, [2.8, 4.8, 8], c); m.ball(8.6, 0, -3.5, [2.8, 4.8, 8], c); },
  bun(m, c) { HAIR.short(m, c); m.ball(0, -6, 10.5, 4.8, c); },
  ponytail(m, c) { HAIR.short(m, c); m.tube([[0, -9, 6], [0, -14, 3], [0, -14, -6], [0, -12, -12]], [3, 3.8, 3.2, 1], c); },
  braids(m, c) { HAIR.short(m, c); for (const s of [-1, 1]) m.tube([[s * 9, 2, -1], [s * 9.6, 4, -7], [s * 8.6, 5.5, -14]], [2.8, 2.6, 1.6], c); },
  spiky(m, c) { HAIR.short(m, c); for (const [x, y, dx, dy] of [[-6, 2, -5, 1], [0, 4, 0, 3], [6, 2, 5, 1], [-4, -5, -4, -5], [4, -5, 4, -5], [0, -1, 0, 0]]) m.spike(x, y, 6.5, 4, 9, c, dx, dy); },
  mohawk(m, c) { for (let i = -4; i <= 4; i++) m.spike(0, i * 2.2, 7.5 - i * i * .25, 2.6, 8 - Math.abs(i) * .6, c, 0, -1.5); },
  wild(m, c) { HAIR.long(m, c); tufts(m, 16, 5, (q, r) => { const a = r() * PI * 2; q.spike(cos(a) * 8, sin(a) * 7 - 3, -2 + r() * 8, 3, -8 - r() * 4, c, cos(a) * 3, sin(a) * 3); }); },
  curly(m, c) { HAIR.short(m, c); const r = rng(7); for (let i = 0; i < 26; i++) { const a = -PI * 1.15 + r() * PI * 1.3, z = r() * 11, q = Math.sqrt(Math.max(.05, 1 - (z / 13) ** 2)) * 10; m.ball(cos(a) * q, sin(a) * q - 1, z, 2.7, c, 8); } for (const x of [-6, -2, 2, 6]) m.ball(x, 6.6, 7.4, 2.7, c, 8); },
  afro(m, c) { m.ball(0, -2.6, 4.6, [14.4, 12, 13], c); m.ball(-5, 5, 8, [5, 4, 3.6], c); m.ball(5, 5, 8, [5, 4, 3.6], c); },
  dreads(m, c) { HAIR.short(m, c); for (let i = 0; i < 11; i++) { const a = PI * .94 + i * PI * 1.12 / 10, x = cos(a), y = sin(a); m.tube([[x * 8.6, y * 8 - 1, 6], [x * 11, y * 10 - 1, -1], [x * 11.4, y * 10.4 - 1, -9 - i % 3 * 2]], [1.9, 1.8, 1.2], c, { seg: 7 }); } },
  bob(m, c) { HAIR.short(m, c); m.ball(0, -4.6, -2, [11, 6.4, 8.6], c); for (const s of [-1, 1]) m.ball(s * 9.2, 1.4, -2.6, [2.9, 5.4, 6.4], c); },
  wavy(m, c) { HAIR.short(m, c); m.ball(0, -5.4, -4, [10, 5.4, 10], c); for (const s of [-1, 1]) m.tube([[s * 8, 3, 6], [s * 10.6, 2.4, 0], [s * 8.8, 3.6, -5], [s * 11, 3.6, -10], [s * 8.6, 4.6, -15]], [2.4, 3, 2.8, 2.6, .9], c); },
  verylong(m, c) { HAIR.long(m, c); m.tube([[0, -7.5, 0], [0, -10.5, -12], [0, -10.5, -24], [0, -9.5, -33]], [8, 7.6, 6, 2.4], c); },
  topknot(m, c) { m.ball(0, -1.4, 3.4, [9.9, 9.2, 8.4], c); m.ball(0, -2, 13, [3.8, 3.8, 3.4], c); m.cyl([0, -2, 9.4], [0, -2, 11.4], 2.6, 2.6, LEATHER, 8); },
  buns(m, c) { HAIR.short(m, c); for (const s of [-1, 1]) m.ball(s * 8, -2.4, 9.4, 4.6, c); },
  pigtails(m, c) { HAIR.short(m, c); for (const s of [-1, 1]) m.tube([[s * 9, -2, 5], [s * 14, -2, 4], [s * 14.6, -1, -4], [s * 12.6, 0, -11]], [2.4, 3.6, 3, .8], c); },
  sideshave(m, c) { m.ball(2.2, -1, 4.4, [8.8, 9, 8], c); m.ball(8.6, 1.4, -1, [3.2, 5.6, 8.4], c); m.ball(4.4, 6, 6.2, [5.2, 3.4, 3], c); m.ball(-6.4, -1.4, 2, [3.6, 7.4, 6], { ...mat('#6d5b50') }); },
  slick(m, c) { m.ball(0, -3, 2.8, [10, 9.2, 8.6], c); m.ball(0, 1.4, 6, [8.6, 6.6, 4.4], c); m.tube([[0, -9.4, 2], [0, -11, -4], [0, -10.4, -8]], [5.4, 4.4, 1.4], c); },
  crownbraid(m, c) { HAIR.short(m, c); for (let i = 0; i < 16; i++) { const a = i * PI / 8; m.ball(cos(a) * 9.8, sin(a) * 9.4 - .6, 6 + (i % 2) * .9, 2.4, c, 8); } },
  sidebraid(m, c) { HAIR.short(m, c); for (let i = 0; i < 7; i++) m.ball(8.6 - i * .35, 2 + i * 1.15, -1 - i * 2.9, 2.9 - i * .2, c, 8); m.ball(6.2, 9.6, -21, 1.3, GOLD); },
  highpony(m, c) { HAIR.short(m, c); m.cyl([0, -4, 9], [0, -5, 13], 2.4, 2.4, LEATHER, 8); m.tube([[0, -5, 13], [0, -11, 15], [0, -15, 8], [0, -15.4, -4], [0, -13, -15]], [2.8, 4, 4, 3.2, .8], c); },
  balding(m, c) { m.ball(0, -3, -.5, [10.6, 8.8, 6.4], c); },
};
// hair over the forehead, on top of any style
const FRINGE = {
  straight(m, c) { for (const x of [-6.4, -3.2, 0, 3.2, 6.4]) m.limb([x, 6.4 - Math.abs(x) * .12, 8.4], [x, 9.4 - Math.abs(x) * .3, 3.6], 2.3, 1.7, c, { seg: 7 }); },
  side(m, c) { m.tube([[6, 6, 8.4], [0, 8.8, 7], [-5, 8.6, 4], [-8.4, 5.4, 0]], [2.2, 2.9, 2.6, 1], c); },
  eye(m, c) { m.tube([[4, 5.6, 9], [-1, 8.8, 7.4], [-4.4, 9.8, 2.6], [-5.6, 8.4, -4]], [2.4, 3.2, 3, .8], c); },
  curtain(m, c) { for (const s of [-1, 1]) m.tube([[s * .8, 6.4, 9.2], [s * 5, 8.4, 5.8], [s * 8.6, 5.4, -1]], [1.9, 2.6, .9], c); },
  lock(m, c) { m.tube([[1.6, 6.6, 8.6], [2, 9.6, 5.4], [.4, 10.4, 2]], [2, 1.6, .5], c); },
};
const BEARD = {
  goatee(m, c) { m.ball(0, 8, -9, [3, 2.4, 3.2], c); BEARD.moustache(m, c); }, chin(m, c) { m.tube([[0, 7.6, -8], [0, 9, -12], [0, 8.6, -16]], [2.8, 2.2, .7], c); },
  sideburns(m, c) { for (const s of [-1, 1]) m.ball(s * 8.4, 3.6, -4.4, [2.2, 3.6, 5], c); }, full(m, c) { m.ball(0, 4.6, -7.4, [8.8, 5.8, 5.6], c); BEARD.moustache(m, c); },
  forked(m, c) { m.ball(0, 6, -7, [7, 4.6, 4.4], c); for (const s of [-1, 1]) m.tube([[s * 2.6, 8.4, -9], [s * 4, 9.6, -14], [s * 5.6, 9, -19]], [3.4, 2.6, .6], c); }, handlebar(m, c) { for (const s of [-1, 1]) m.tube([[s * .6, 9.8, -4], [s * 4.4, 9.6, -5], [s * 7.4, 8.6, -3], [s * 8, 8.4, -.6]], [1.5, 1.5, 1, .4], { ...c, lift: 1 }); },
  short(m, c) { m.ball(0, 5, -6.5, [6.8, 4.8, 3.8], c); }, stubble(m, c) { m.ball(0, 5.6, -6, [6.2, 4, 3], c); },
  long(m, c) { m.ball(0, 6, -7, [7, 4.6, 4.4], c); m.tube([[0, 8, -8], [0, 9.5, -13], [0, 9, -19]], [5.4, 4.4, 1.2], c); },
  braid(m, c) { m.ball(0, 6, -7, [7.4, 4.6, 4.6], c); for (const s of [-3, 3]) m.tube([[s, 9, -9], [s, 10, -14], [s, 9.5, -18]], [2.8, 2.4, 1.6], c); m.ball(-3, 10, -17, 2, GOLD); m.ball(3, 10, -17, 2, GOLD); },
  moustache(m, c) { m.ball(-2.6, 9.2, -3.8, [3, 1.6, 1.3], c); m.ball(2.6, 9.2, -3.8, [3, 1.6, 1.3], c); },
};
const HAT = {
  helm(m, c) { m.lathe([[11.4, 0], [11.3, 4], [9.4, 9], [5, 12.4], [.5, 13.6]], c); m.box(0, 10.6, -5, 2.4, 1.6, 8, c); },
  fullhelm(m, c) { m.lathe([[9, -9], [11.2, -6], [11.6, 3], [9.4, 9], [5, 12.4], [.5, 13.6]], c); m.box(0, 10.9, -.2, 13, 2, 2.6, INK); m.box(0, 11.2, -8, 1.8, 1.8, 8, INK); },
  plume(m, c, d) { HAT.fullhelm(m, c); m.tube([[0, 5, 13], [0, 0, 19], [0, -8, 18], [0, -14, 9]], [1.4, 3.4, 3.8, 1.4], d); },
  winged(m, c, d) { HAT.helm(m, c); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.limb([s * 10.5, -1 - i, 3 + i * 2.6], [s * (15 + i), -5 - i * 2, 9 + i * 4], 1.8, .6, d); },
  horned(m, c) { HAT.helm(m, c); for (const s of [-1, 1]) m.tube([[s * 10, 0, 5], [s * 16, 1, 7], [s * 18, 2, 14]], [2.8, 2.2, .5], BONE); },
  hood(m, c) { m.ball(0, -2.6, .8, [11.9, 11, 11.6], c); m.spike(0, -8, 7, 6, 6, c, 0, -7, 9); for (const s of [-1, 1]) m.tube([[s * 9.4, 4.6, -7], [s * 10, 5.4, 0], [s * 6.4, 6.2, 7.4], [0, 6.6, 9.8]], 2.4, c); },
  wizard(m, c, d) { m.lathe([[17, 4.5], [16.5, 5.5], [10.6, 6.4], [10, 9]], c); m.tube([[0, 0, 8], [0, -1, 15], [1, -4, 22], [4, -8, 26]], [9.6, 6.4, 3.4, .6], c); m.lathe([[10.8, 6.2], [10.4, 9]], d); },
  tricorn(m, c, d) { m.lathe([[10.4, 5], [9.6, 10], [6, 12]], c); for (let i = 0; i < 3; i++) m.in(q => { q.rz(i * 2 * PI / 3 + PI / 3); q.plate([[-15, 5], [15, 5], [9, 11.5], [-9, 11.5]], 1.6, c); }), m.in(q => q); for (let i = 0; i < 3; i++) m.in(q => { q.rz(i * 2 * PI / 3 + PI / 3).at(0, 9.6, 0); q.plate([[-15.5, 4.6], [15.5, 4.6], [9, 11.6], [-9, 11.6]], 1.8, c); q.at(0, .8, 0).plate([[-10, 11], [10, 11], [9.4, 12.6], [-9.4, 12.6]], 2, d); }); },
  cap(m, c, d) { m.lathe([[10.8, 4], [11.4, 7], [10.8, 10.5], [2, 11.6]], c); m.ball(0, 8.5, 5, [7.4, 6, 1.3], d); },
  fur(m, c) { m.lathe([[10.8, 2], [11.4, 6], [9.4, 11], [2, 13]], c); m.tube(Array.from({ length: 13 }, (_, i) => [cos(i * PI / 6) * 10.8, sin(i * PI / 6) * 10.6 - .5, 4.6]), 2.8, '#e4ddd0'); },
  crown(m, c, d) { m.lathe([[9.6, 6], [10.4, 9.6]], c); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; m.spike(cos(a) * 9.8, sin(a) * 9.8, 9, 2.2, 5.6, c); } m.ball(0, 10.6, 8.2, 1.7, d); },
  bird(m, c, d) { HAT.crown(m, c, d); for (let i = -3; i <= 3; i++) m.tube([[i * 2.2, -7, 7], [i * 4.4, -10, 16], [i * 6, -12, 22 - Math.abs(i) * 1.6]], [1.4, 2.6, .8], i % 2 ? d : '#e9e2f0'); },
  band(m, c) { m.lathe([[10.9, 3.6], [10.9, 6.6]], c); m.tube([[0, -10.6, 5], [-3, -14, 2], [-4, -14, -3]], [1.8, 1.8, .8], c); },
  turban(m, c, d) { m.lathe([[10.8, 3], [12.6, 7], [11, 11], [4, 13.4]], c); m.tube([[-10, 5, 5], [0, 11.4, 9], [10, 3, 11]], 1.8, c); m.ball(0, 12, 8.6, 2, d); },
  goggles(m, c, d) { m.lathe([[10.9, 4], [10.9, 6]], LEATHER); for (const s of [-1, 1]) { m.cyl([s * 4, 8, 5.4], [s * 4, 11.6, 6.6], 3.2, 3.2, c); m.ball(s * 4, 11.4, 6.6, [2.2, 1.4, 2.2], d); } },
  mask(m, c) { m.ball(0, 2.6, -3.4, [9.6, 8.2, 5.4], c); },
  plague(m, c) { HAT.hood(m, '#2c2b36'); m.ball(0, 3, -2, [8.6, 7.4, 7.6], c); m.cyl([0, 9, -2], [0, 19, -6], 3.4, .6, c); },
  antlers(m, c) { for (const s of [-1, 1]) { m.tube([[s * 5, 0, 8], [s * 11, -2, 14], [s * 12, 0, 22]], [1.7, 1.4, .5], c); m.limb([s * 10.6, -2, 13], [s * 17, 1, 17], 1.2, .4, c); } },
  feathers(m, c, d) { m.lathe([[10.9, 4], [10.9, 6.8]], d); for (let i = -2; i <= 2; i++) m.tube([[i * 3, -8, 5], [i * 5, -10, 13], [i * 6.4, -11, 19 - Math.abs(i) * 2]], [1.2, 2.3, .6], i % 2 ? c : d); },
  straw(m, c) { m.lathe([[17, 4.5], [10.5, 6.4], [9.6, 10.5], [3, 12]], c); },
  witch(m, c, d) { m.lathe([[19, 4], [18.6, 5], [10.8, 6.6], [10, 9]], c); m.tube([[0, 0, 8], [0, -1, 14], [-2, -4, 20], [-7, -7, 22]], [9.4, 6, 3.2, .5], c); m.lathe([[10.9, 6.4], [10.4, 9.4]], d); m.box(0, 10.6, 6.4, 3.4, 1.4, 3.2, GOLD); },
  bandana(m, c, d) { m.ball(0, -1.4, 3.4, [10.8, 10, 8.6], c); m.lathe([[10.9, 3], [10.9, 5.4]], c); m.tube([[7, -8, 4], [10, -11, 0], [10, -12, -6]], [1.8, 2.2, .7], c); for (const [x, y, z] of [[-5, 7.4, 7.6], [0, 9, 7], [5, 7.4, 7.6]]) m.ball(x, y, z, 1.1, { ...d, lift: 2 }); },
  beret(m, c, d) { m.lathe([[10.4, 5.4], [10.4, 7]], d); m.ball(-2.4, -1, 9.4, [12.4, 11.4, 4], c); m.ball(-2.4, -1, 13.4, 1.1, d); },
  circlet(m, c, d) { m.lathe([[10.7, 3.8], [10.7, 5.6]], c); m.ball(0, 10.6, 5, [1.8, 1.2, 2.1], { ...d, lift: 1.5 }); },
  flowers(m, c, d) { for (let i = 0; i < 12; i++) { const a = i * PI / 6 + .26; m.ball(cos(a) * 10.2, sin(a) * 10 - .4, 6 + (i % 2), i % 3 ? 2.3 : 1.7, i % 3 == 0 ? mat('#5d8a3c') : i % 3 == 1 ? c : d, 8); } },
  laurel(m, c) { for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = PI / 2 - s * (.35 + i * .42); m.spike(cos(a) * 10.4, sin(a) * 10 - .4, 4, 1.9, 5.4, c, -s * 1.6 * sin(a), s * 1.6 * cos(a)); } },
  scarfhead(m, c, d) { m.ball(0, -2.2, .4, [11.6, 10.6, 11.4], c); for (const s of [-1, 1]) m.tube([[s * 7, 5, -8.6], [s * 10, 5, 0], [s * 6.4, 6.8, 7.2], [0, 7.6, 9]], 1.9, d); m.ball(0, 3, -10.4, [7.6, 5.4, 3.4], c); },
  samurai(m, c, d) { m.lathe([[14, 1], [11.4, 5], [10.4, 9], [5, 12.6], [.5, 13.4]], c); for (const s of [-1, 1]) m.tube([[s * 2, 11, 7], [s * 7, 12, 11], [s * 10, 11, 18]], [1.8, 1.8, .4], d); m.ball(0, 11.2, 7, 2, d); },
  skullcap(m, c) { m.ball(0, -.6, 5, [10.4, 10, 8.4], c); m.ball(0, 9, 5.4, [6.4, 3.4, 4], c); for (const s of [-1, 1]) m.ball(s * 3, 11.4, 6, [1.9, 1, 2], INK); m.spike(0, 10.6, 1.4, 1.2, 2.4, { ...INK, lift: 2 }); for (const s of [-1, 1]) m.tube([[s * 9, -1, 9], [s * 13, -1, 12], [s * 13, 0, 18]], [2.2, 1.8, .4], c); },
  wolf(m, c, d) { m.ball(0, -2, 2.4, [11.8, 11, 10.8], c); m.ball(0, 9, 8.4, [5, 5.4, 3.4], c); m.ball(0, 14, 8.6, 1.5, INK); for (const s of [-1, 1]) { m.spike(s * 7, -1, 10, 3, 7, c, s * 1.4, 0); m.ball(s * 3.8, 10.4, 11, 1.2, { ...d, lift: 2 }); } },
  veil(m, c, d) { m.lathe([[10.8, 4.6], [10.8, 6.4]], d); m.ball(0, -4.6, -1, [11.8, 8.4, 11.6], c); m.tube([[0, -8, -4], [0, -11, -14], [0, -11, -24]], [9.4, 9, 7], c); },
  tophat(m, c, d) { m.lathe([[14.5, 5], [14, 6.2], [9.8, 6.6], [10.4, 18]], c); m.lathe([[10.3, 7], [10.3, 9.6]], d); },
};

// Weapons are built with the grip at the origin and the business end along +Z.
const ITEM = {
  katana(m) { m.cyl([0, 0, -6], [0, 0, 3], 1.2, 1.2, DARK, 6); m.cyl([0, 0, 3], [0, 0, 4], 2.8, 2.8, GOLD, 8); m.in(q => q.rz(PI / 2).plate([[-1.4, 4], [1.2, 4], [1.8, 16], [3.6, 28], [-.2, 18]], 1.4, SILVER)); },
  rapier(m) { m.cyl([0, 0, -3], [0, 0, 2], 1.1, 1.1, LEATHER, 6); m.ball(0, 0, 2.6, [2.6, 3.4, 2.2], GOLD); m.cyl([0, 0, 3], [0, 0, 27], .9, .4, SILVER, 6); },
  scimitar(m) { m.cyl([0, 0, -3], [0, 0, 2], 1.3, 1.3, LEATHER, 6); m.box(0, 0, 2, 2.4, 6.4, 1.6, GOLD); m.in(q => q.rz(PI / 2).plate([[-1.6, 3], [1.4, 3], [3.4, 12], [6.6, 20], [2.4, 19], [-1.4, 12]], 1.6, SILVER)); },
  flail(m) { m.cyl([0, 0, -6], [0, 0, 12], 1.3, 1.3, WOOD, 6); m.tube([[0, 0, 12], [0, 3, 15], [0, 6, 14]], .7, DARK); m.ball(0, 8, 11, 3.6, STEEL); for (const a of [0, 1, 2, 3, 4]) m.spike(0, 8 + cos(a * 1.26) * 3, 11 + sin(a * 1.26) * 3, 1.3, sin(a * 1.26) * 2.6, STEEL, 0, cos(a * 1.26) * 2.6); },
  warpick(m) { m.cyl([0, 0, -7], [0, 0, 18], 1.3, 1.3, WOOD, 6); m.box(0, 0, 14, 3.4, 5, 4, STEEL); m.tube([[0, 2, 16], [0, 7, 15.6], [0, 11, 13]], [2, 1.5, .3], STEEL); },
  whip(m) { m.cyl([0, 0, -5], [0, 0, 3], 1.4, 1.2, LEATHER, 6); m.tube([[0, 0, 3], [0, 5, 9], [0, 1, 15], [0, -4, 11], [0, -1, 6], [0, 4, 4]], [1, 1, .9, .8, .7, .3], LEATHER); },
  wand(m, g = ICE) { m.cyl([0, 0, -3], [0, 0, 11], 1.1, .7, WOOD, 6); m.ball(0, 0, 12, 2, g); },
  orb(m, g = ICE) { m.ball(0, 1, 4, 4, g); },
  scroll(m) { m.cyl([-5, 1, 1], [5, 1, 1], 2.2, 2.2, WHITE, 8); m.box(0, 2.6, -6, 8, .8, 7, WHITE); },
  potion(m, g = mat('#d0508a', { glow: 1 })) { m.ball(0, 1, -1, 3.2, g); m.cyl([0, 1, 1.4], [0, 1, 5], 1.2, 1.2, WHITE, 6); m.ball(0, 1, 5.4, 1.3, WOOD); },
  flower(m, g = mat('#d9506a')) { m.cyl([0, 0, -4], [0, 0, 7], .8, .8, mat('#4d7a3a'), 5); for (let i = 0; i < 5; i++) m.ball(0, cos(i * 1.257) * 2.4, 9 + sin(i * 1.257) * 2.4, 1.7, g, 8); m.ball(1, 0, 9, 1.5, GOLD); },
  flute(m) { m.cyl([-1, 2, 2], [9, 4, 3], 1.1, 1.1, SILVER, 6); }, fan(m, g = mat('#b8322e')) { m.in(q => q.rz(PI / 2).plate([[0, 0], [8, 7], [5, 11], [0, 12.6], [-5, 11], [-8, 7]], 1, g)); },
  bomb(m) { m.ball(0, 1, 2, 4, DARK); m.tube([[0, 1, 5.6], [0, 2, 8], [0, 3.6, 9]], .7, WOOD); m.ball(0, 3.8, 9.4, 1.4, mat('#ffb03a', { glow: 1 })); },
  flag(m, g = mat('#8c2f34')) { m.cyl([0, 0, -20], [0, 0, 32], 1.1, 1.1, WOOD, 6); m.ball(0, 0, 33, 1.8, GOLD); m.plate([[0, 14], [0, 31], [-15, 30], [-11, 22.5], [-15, 15]], 1.2, g); },
  sword(m) { m.cyl([0, 0, -4], [0, 0, 2], 1.3, 1.3, LEATHER, 6); m.box(0, 0, 2, 2.6, 8, 1.8, GOLD); m.in(q => q.rz(PI / 2).plate([[-2, 3], [2, 3], [2, 20], [0, 25], [-2, 20]], 1.6, SILVER)); },
  greatsword(m) { m.cyl([0, 0, -6], [0, 0, 4], 1.4, 1.4, LEATHER, 6); m.box(0, 0, 4, 3, 11, 2, GOLD); m.in(q => q.rz(PI / 2).plate([[-3, 5], [3, 5], [3, 29], [0, 35], [-3, 29]], 1.8, SILVER)); },
  sabre(m) { m.cyl([0, 0, -3], [0, 0, 2], 1.3, 1.3, LEATHER, 6); m.tube([[0, 3, -3], [0, 4, 0], [0, 2, 3]], 1, GOLD); m.in(q => q.rz(PI / 2).plate([[-1.6, 2], [1.6, 2], [3, 13], [1, 23], [-1.4, 14]], 1.5, SILVER)); },
  dagger(m) { m.cyl([0, 0, -3], [0, 0, 1], 1.2, 1.2, LEATHER, 6); m.box(0, 0, 1, 2, 5.4, 1.4, DARK); m.in(q => q.rz(PI / 2).plate([[-1.6, 2], [1.6, 2], [1.4, 8], [0, 12], [-1.4, 8]], 1.4, SILVER)); },
  axe(m) { m.cyl([0, 0, -7], [0, 0, 18], 1.2, 1.2, WOOD, 6); m.in(q => q.rz(PI / 2).plate([[0, 11], [6, 8.4], [9, 13.5], [6, 19], [0, 16.5]], 2, STEEL)); },
  greataxe(m) { m.cyl([0, 0, -10], [0, 0, 26], 1.5, 1.5, WOOD, 6); m.in(q => q.rz(PI / 2).plate([[0, 16], [8, 12], [12, 19.5], [8, 27], [0, 23], [-8, 27], [-12, 19.5], [-8, 12]], 2.4, STEEL)); },
  hammer(m) { m.cyl([0, 0, -7], [0, 0, 20], 1.4, 1.4, WOOD, 6); m.box(0, 0, 14, 7, 13, 7.5, STEEL); },
  mace(m) { m.cyl([0, 0, -5], [0, 0, 14], 1.2, 1.2, DARK, 6); m.ball(0, 0, 17, 4.2, STEEL); for (let i = 0; i < 6; i++) m.in(q => q.at(0, 0, 17).rz(i * PI / 3).rx(PI / 2).spike(0, 0, 3, 1.4, 4, STEEL)); },
  club(m) { m.cyl([0, 0, -5], [0, 0, 20], 1.5, 4.4, WOOD, 8); m.ball(0, 0, 20, 4.4, WOOD); for (const a of [0, 2, 4]) m.spike(cos(a) * 3.6, sin(a) * 3.6, 16, 1.2, 1, STEEL, cos(a) * 4, sin(a) * 4); },
  spear(m) { m.cyl([0, 0, -20], [0, 0, 26], 1.1, 1.1, WOOD, 6); m.in(q => q.rz(PI / 2).plate([[-1, 25], [0, 24], [1, 25], [3, 29], [0, 37], [-3, 29]], 1.8, SILVER)); m.ball(0, 0, 24.5, 1.7, GOLD); },
  halberd(m) { m.cyl([0, 0, -20], [0, 0, 28], 1.2, 1.2, WOOD, 6); m.in(q => q.rz(PI / 2).plate([[0, 20], [7, 17], [9, 23], [6, 28], [0, 27], [0, 37], [-1.6, 27], [-6, 24], [-1.6, 21]], 2, STEEL)); },
  trident(m) { m.cyl([0, 0, -20], [0, 0, 24], 1.1, 1.1, WOOD, 6); m.box(0, 0, 23, 2, 10, 2, GOLD); for (const y of [-4.4, 0, 4.4]) m.spike(0, y, 24, 1.4, 11 - Math.abs(y) * .6, GOLD); },
  staff(m, g = ICE) { m.tube([[0, 0, -20], [0, 0, 4], [0, 0, 24]], [1.1, 1.3, 1.5], WOOD); for (const s of [-1, 1]) m.tube([[0, 0, 22], [0, s * 4, 26], [0, s * 2.4, 31]], [1.2, 1.2, .6], WOOD); m.ball(0, 0, 28, 2.9, g); },
  cane(m) { m.cyl([0, 0, -14], [0, 0, 5], 1, 1, DARK, 6); m.ball(0, 0, 5, 1.9, GOLD); },
  royalstaff(m) { m.cyl([0, 0, -20], [0, 0, 24], 1.4, 1.4, GOLD, 8); m.lathe([[1.4, 21], [4.4, 24], [2, 25]], GOLD); for (const s of [-1, 1]) m.tube([[0, s * 3, 24], [0, s * 7, 30], [0, s * 5, 38]], [1.4, 1.4, .4], GOLD); m.lathe([[.4, 24], [4.4, 30], [3.2, 35], [.3, 42]], ICE, { seg: 6, smooth: false }); },
  pick(m) { m.cyl([0, 0, -8], [0, 0, 17], 1.3, 1.3, WOOD, 6); m.tube([[0, -10, 12], [0, 0, 17.5], [0, 10, 12]], [.5, 2, .5], STEEL); },
  torch(m) { m.cyl([0, 0, -6], [0, 0, 10], 1.2, 1.9, WOOD, 6); m.ball(0, 0, 12.5, [3.4, 3.4, 4.6], mat('#ff8a2a', { glow: 1 })); m.spike(0, 0, 14, 2.4, 7, mat('#ffd257', { glow: 1 })); },
  lantern(m) { m.cyl([0, 0, 0], [0, 0, -3], .6, .6, DARK, 5); m.lathe([[3.4, -13], [3.4, -12], [2.8, -11.6]], DARK); m.lathe([[2.8, -12], [2.8, -5]], ICE, { seg: 6 }); m.lathe([[3.6, -5], [.6, -2.4]], DARK); },
  book(m, g) { m.in(q => { q.rx(.5); q.box(0, 2, -1, 10, 4.4, 10, g || '#7a2f3b'); q.box(.7, 2, -.4, 9.4, 2.8, 10.2, WHITE); q.box(0, 4.4, 2.6, 3.4, .8, 3.4, GOLD); }); },
  wrench(m) { m.cyl([0, 0, -5], [0, 0, 9], 1.3, 1.3, STEEL, 6); for (const s of [-1, 1]) m.tube([[0, 0, 9], [0, s * 4, 11.5], [0, s * 2.6, 16]], [1.6, 1.7, 1], STEEL); },
  key(m) { m.cyl([0, 0, -9], [0, 0, 1], .9, .9, GOLD, 6); m.tube(Array.from({ length: 9 }, (_, i) => [0, sin(i * PI / 4) * 3, 4 + cos(i * PI / 4) * 3]), 1, GOLD); m.box(0, 2, -9, 1.4, 4, 1.6, GOLD); },
  mug(m) { m.lathe([[2.8, -3], [3.2, 4]], WOOD); m.ball(0, 0, 4.4, [3, 3, 1.6], WHITE); },
  scythe(m) { m.cyl([0, 0, -20], [0, 0, 28], 1.2, 1.2, WOOD, 6); m.tube([[0, 0, 27], [0, 8, 29], [0, 16, 25], [0, 21, 18]], [1.6, 2, 1.6, .3], SILVER); },
  hook(m) { m.tube([[0, 0, 0], [0, 0, 5], [0, 4, 9], [0, 7, 5], [0, 5, 2]], [1.6, 1.3, 1.2, 1, .3], SILVER); },
  lute(m) { m.in(q => { q.rx(-.5); q.ball(0, 0, -4, [5.4, 3, 7], '#b06a34'); q.cyl([0, .6, 2], [0, .6, 18], 1.2, 1, WOOD, 6); q.ball(0, 2.6, -3, [1.8, 1, 1.8], INK); }); },
  crossbow(m) { m.box(0, 0, -3, 2.6, 3, 16, WOOD); m.tube([[-9, 0, 8], [-5, 0, 12], [0, 0, 13], [5, 0, 12], [9, 0, 8]], [.7, 1.2, 1.4, 1.2, .7], DARK); m.cyl([0, 1.6, 0], [0, 1.6, 15], .7, .4, SILVER, 5); },
  musket(m) { m.box(0, 0, -9, 2.8, 4, 10, WOOD); m.cyl([0, 0, 0], [0, 0, 26], 1.3, 1.3, DARK, 7); m.box(0, 0, 0, 2.8, 2.6, 12, WOOD); m.ball(0, 1.6, 2, 1.8, ICE); },
};
VE.ITEM = ITEM;
const TWOHAND = new Set(['flag', 'spear', 'halberd', 'staff', 'royalstaff', 'trident', 'scythe', 'cane']); // carried upright
const bow = m => { m.tube([[0, -2, -17], [0, 4, -12], [0, 6, 0], [0, 4, 12], [0, -2, 17]], [.7, 1.4, 1.6, 1.4, .7], WOOD); m.cyl([0, -2, -17], [0, -2, 17], .45, .45, WHITE, 4); };
const SHIELD = {
  round(m, a, b) { m.in(q => { q.rx(-PI / 2); q.lathe([[10, 0], [9.6, 2], [0, 3.4]], a); q.lathe([[10.6, -.4], [10.4, 2.2], [8.8, 2.6]], b); q.ball(0, 0, 3, 2.9, b); }); },
  kite(m, a, b) { m.plate([[-8.6, 9], [0, 11.5], [8.6, 9], [7.6, -4], [0, -13], [-7.6, -4]], 2, b); m.at(0, 1.2, 0).plate([[-6.8, 7.6], [0, 9.6], [6.8, 7.6], [6, -3.4], [0, -10.4], [-6, -3.4]], 1.6, a); m.plate([[-1.2, 8], [1.2, 8], [1.2, -8], [-1.2, -8]], 2.6, b); },
  tower(m, a, b) { m.box(0, 0, -15, 17, 2, 28, b); m.box(0, 1.2, -13.4, 14, 1.4, 25, a); m.ball(0, 2.4, -1, 3, b); },
};

// What a metal thing is made of
const METAL = { gold: ['#d9a441', { shine: 1 }], black: ['#34303f', { shine: 1 }], bronze: ['#b0703a', { shine: 1 }], bone: ['#ddd3b8'], red: ['#a8323a', { shine: 1 }], green: ['#4f8a5a', { shine: 1 }], ice: ['#5fd4f4', { glow: 1 }], fire: ['#ff8a2a', { glow: 1 }], poison: ['#8fe06a', { glow: 1 }], shadow: ['#a45ae0', { glow: 1 }], holy: ['#ffe27a', { glow: 1 }] };
const made = (metal, f) => { const k = METAL[metal]; if (!k) return f(); const s = STEEL, v = SILVER; STEEL = SILVER = mat(...k); try { f(); } finally { STEEL = s; SILVER = v; } };
// Signs for chest, shield and cape: flat shapes about 2 across, standing up and facing +Y
const ring = (n, r, r2 = r, t = 0) => Array.from({ length: n }, (_, i) => { const a = i * 2 * PI / n + PI / 2 + t, q = i % 2 ? r2 : r; return [cos(a) * q, sin(a) * q]; });
const SIGN = {
  star: [ring(10, 1.15, .5)], sun: [ring(16, 1.2, .7)], diamond: [[[0, 1.2], [.8, 0], [0, -1.2], [-.8, 0]]], cross: [[[-.28, 1.1], [.28, 1.1], [.28, -1.2], [-.28, -1.2]], [[-.9, .6], [.9, .6], [.9, .1], [-.9, .1]]],
  moon: [[[.35, 1.1], [-.5, .9], [-1, .1], [-.7, -.8], [.2, -1.1], [.7, -.8], [0, -.5], [-.3, .1], [0, .7]]], heart: [[[0, -1.1], [-1, .1], [-.95, .7], [-.5, .95], [0, .55], [.5, .95], [.95, .7], [1, .1]]],
  bolt: [[[.2, 1.2], [-.7, -.1], [-.05, -.1], [-.3, -1.2], [.7, .25], [.05, .25], [.6, 1.2]]], arrow: [[[0, 1.2], [.95, .1], [.95, -.6], [0, .4], [-.95, -.6], [-.95, .1]]], drop: [[[0, 1.2], [.6, .1], [.75, -.5], [.4, -1], [-.4, -1], [-.75, -.5], [-.6, .1]]],
  tree: [[[0, 1.2], [.9, -.4], [-.9, -.4]], [[-.22, -.3], [.22, -.3], [.22, -1.2], [-.22, -1.2]]], crown: [[[-1, .8], [-.45, .1], [0, 1], [.45, .1], [1, .8], [.8, -.8], [-.8, -.8]]], eye: [[[-1.2, 0], [0, .75], [1.2, 0], [0, -.75]]],
  flame: [[[0, 1.25], [.35, .5], [.75, .55], [.8, -.3], [.4, -1.05], [-.4, -1.05], [-.8, -.3], [-.5, .4], [-.25, .1]]], skull: [ring(10, .85, .85).map(([x, z]) => [x, z + .25]), [[-.5, -.4], [.5, -.4], [.4, -1.1], [-.4, -1.1]]], wing: [[[-1.2, 1], [0, .1], [1.2, 1], [.9, -.1], [.4, -.5], [0, -1.1], [-.4, -.5], [-.9, -.1]]],
};
const sign = (m, k, size, c) => { if (!SIGN[k]) return; const p = { ...c, pri: 1.5, lift: 1.4 }; for (const poly of SIGN[k]) m.plate(poly.map(([x, z]) => [x * size, z * size]), .8, p); if (k == 'eye') m.ball(0, .5, 0, size * .32, { ...INK, lift: 2 }); if (k == 'skull') for (const s of [-1, 1]) m.ball(s * size * .36, .6, size * .25, size * .22, { ...INK, lift: 2 }); };
// colour patterns: is this spot in the second colour?
const PATTERN = { stripes: (x, y) => Math.floor((Math.atan2(y, x) / PI + 1) * 7) % 2 == 0, bands: (x, y, z) => Math.floor(z / 3.4) % 2 == 0, checks: (x, y, z) => (Math.floor((Math.atan2(y, x) / PI + 1) * 6) + Math.floor(z / 4)) % 2 == 0, split: x => x > 0, hem: (x, y, z) => z < 17.4, sash: (x, y, z) => y > -2 && Math.abs(z - 27 - x * .95) < 3 || y <= -2 && Math.abs(z - 27 - x * .95) < 3, dots: (x, y, z) => { const a = (Math.atan2(y, x) / PI + 1) * 6, b = z / 4.2; return Math.hypot(a % 1 - .5, b % 1 - .5) < .34; } };
const HORNS = {
  small(m, c) { for (const s of [-1, 1]) m.spike(s * 5, 4.4, 7, 1.9, 5, c, s * 1.2, 1); }, curved(m, c) { for (const s of [-1, 1]) m.tube([[s * 5.4, 4, 7], [s * 8.4, 3, 11.6], [s * 9.6, -1, 15.4], [s * 8, -4, 18]], [2.2, 2, 1.5, .3], c); },
  back(m, c) { for (const s of [-1, 1]) m.tube([[s * 5.6, 1, 7.4], [s * 7.4, -5, 11], [s * 8.4, -12, 12.4]], [2.4, 1.9, .3], c); }, ram(m, c) { for (const s of [-1, 1]) m.tube([[s * 6, 2, 7.4], [s * 11.4, -1, 9], [s * 14, -1, 3.4], [s * 12.6, 2.6, -1.4], [s * 10.6, 5.6, 1]], [2.8, 2.9, 2.5, 1.9, .6], c); },
  tall(m, c) { for (const s of [-1, 1]) m.tube([[s * 4.6, 3, 7.4], [s * 6.6, 2, 14], [s * 5.4, 1, 20]], [2, 1.6, .3], c); }, bull(m, c) { for (const s of [-1, 1]) m.tube([[s * 7, 1, 6.6], [s * 14, 1.6, 7.4], [s * 17, 2, 14]], [2.6, 2.1, .4], c); }, one(m, c) { m.spike(0, 8, 6, 2, 11, c, 0, 4); },
  broken(m, c) { m.tube([[5.4, 4, 7], [8.4, 3, 11.6], [9.6, -1, 15.4], [8, -4, 18]], [2.2, 2, 1.5, .3], c); m.cyl([-5.4, 4, 6.6], [-7.4, 3.4, 10], 2.2, 1.7, c, 7); }, antlers(m, c) { HAT.antlers(m, c); },
};
const TAILS = {
  devil(m, c, w) { m.tube([[0, -4, 19], [0, -11, 10], [w * 3 + 3, -17, 8], [w * 5 + 7, -19, 14], [w * 5 + 8, -19, 19]], [2, 1.7, 1.4, 1.1, .8], c); m.spike(w * 5 + 8, -19, 18, 2.6, 5, c); }, cat(m, c, w) { m.tube([[0, -4, 19], [0, -12, 12], [w * 3 - 2, -17, 14], [w * 4 - 4, -18, 22]], [2, 2.1, 2, 1.5], c); },
  fox(m, c, w) { m.tube([[0, -4, 19], [w * 2, -12, 12], [w * 4, -20, 11], [w * 5, -26, 16]], [2, 4, 5, 1], c); m.ball(w * 5, -25, 15, 2.6, WHITE); }, lizard(m, c, w) { m.tube([[0, -4, 20], [0, -11, 12], [w * 4, -18, 6], [w * 6, -25, 6]], [4.6, 3.8, 2.6, .6], c); }, short(m, c) { m.ball(0, -8, 18, 3.4, c); },
};
// Sits on the left shoulder. Drawn looking the same way as its owner.
const bird = (m, c, d, w = 1) => { m.ball(0, -1, 4.4, [2.9 * w, 3.6, 3.9], c); m.ball(0, 1, 9, 2.7 * w, c); m.spike(0, 3, 8.8, 1.1, -.8, mat('#d9a441'), 0, 3.4); m.limb([0, -3.6, 3], [0, -8, -.6], 1.7, .8, c); for (const s of [-1, 1]) { m.ball(s * 1.5, 3, 9.8, .75, { ...d, lift: 2 }); m.ball(s * 2.6 * w, -1.4, 4.4, [1, 3, 3.2], c); } };
const PET = {
  raven(m, c) { bird(m, c || mat('#2c2a3a'), mat('#f0ead8')); }, parrot(m, c) { bird(m, c || mat('#c23a34'), INK); m.ball(2.7, -1.6, 3.4, [1, 2.8, 2.6], mat('#3f7fc0')); m.ball(-2.7, -1.6, 3.4, [1, 2.8, 2.6], mat('#3f7fc0')); },
  owl(m, c) { c ||= mat('#9a7a58'); m.ball(0, -.6, 4.4, [3.8, 3.6, 4.6], c); m.ball(0, .4, 9.6, [3.8, 3.3, 3.2], c); for (const s of [-1, 1]) { m.ball(s * 1.7, 3, 10, 1.7, WHITE); m.ball(s * 1.7, 4.2, 10, .9, { ...INK, lift: 2 }); m.spike(s * 2.4, 0, 11.4, 1.1, 2.6, c, s * .6, 0); } m.spike(0, 3.2, 9, .8, -1.6, GOLD, 0, 1.4); },
  cat(m, c) { c ||= mat('#4a4450'); m.ball(0, -2, 3, [3.6, 4.8, 3.2], c); m.ball(0, 2.4, 6.6, [3.4, 3, 3], c); for (const s of [-1, 1]) { m.spike(s * 2, 2, 8.6, 1.4, 3, c, s * .5, 0); m.ball(s * 1.4, 5, 7, .8, { ...mat('#d8e06a', { glow: 1 }), lift: 2, pri: 2 }); } m.tube([[0, -6, 3], [2, -9, 0], [2, -9.6, -6]], [1.4, 1.3, .8], c); },
  mouse(m, c) { c ||= mat('#a89a8c'); m.ball(0, -.6, 2.4, [2.4, 3.4, 2.4], c); m.ball(0, 2.4, 3.8, 2, c); for (const s of [-1, 1]) { m.ball(s * 1.7, 1.4, 5.8, [1.4, .7, 1.4], mat('#d9a49a')); m.ball(s * .9, 4.2, 4.2, .6, { ...INK, lift: 2 }); } m.tube([[0, -3.6, 2], [1, -7, 0], [2, -8, -4]], .6, mat('#d9a49a')); },
  dragon(m, c) { c ||= mat('#4f8a5a'); m.ball(0, -1, 3.6, [2.9, 4, 3.4], c); m.limb([0, 1, 5], [0, 2.6, 9], 1.9, 1.7, c); m.ball(0, 3.6, 10, [2.2, 3.4, 2], c); for (const s of [-1, 1]) { m.spike(s * 1.2, 1.6, 11, .8, 3, BONE, s * .5, -1.6); m.ball(s * 1.5, 4.8, 10.8, .7, { ...mat('#ffd257', { glow: 1 }), lift: 2, pri: 2 }); m.in(q => q.at(s * 2.4, -2, 5).rz(s * .5).plate([[0, 0], [s * 7, 7], [s * 6, 1.4], [s * 3, 0]], .8, c)); } m.tube([[0, -4, 3], [2, -8, 0], [3, -8, -6]], [1.8, 1.3, .4], c); },
  snake(m, c) { c ||= mat('#6a9a4a'); m.tube([[-8, 3, 3.4], [-3, -5, 4], [4, -4.6, 3.4], [6.4, 2, 1], [3, 5, 1.6], [3, 6, 6]], [1, 1.8, 2, 2, 1.8, 1.6], c); m.ball(3, 7, 8, [2, 2.6, 1.7], c); for (const s of [-1, 1]) m.ball(3 + s, 9, 8.6, .6, { ...mat('#ffd257', { glow: 1 }), lift: 2 }); },
};
const BACK = {
  pack(m, c, W) { m.box(0, -10 * Math.sqrt(W), 22, 13, 7, 14, c); m.limb([-7, -10, 38], [7, -10, 38], 2.8, 2.8, '#b8a888'); }, bedroll(m, c, W) { m.limb([-9, -9 * W, 25], [9, -9 * W, 25], 3.8, 3.8, c); for (const s of [-1, 1]) m.cyl([s * 5, -9 * W, 25], [s * 6.4, -9 * W, 25], 4.3, 4.3, LEATHER, 10); },
  sword(m, c, W) { m.in(q => { q.at(9, -8.6 * W, 40).ry(PI + .62); ITEM.sword(q); }); }, greatsword(m, c, W) { m.in(q => { q.at(11, -8.8 * W, 43).ry(PI + .62); ITEM.greatsword(q); }); }, swords(m, c, W) { for (const s of [-1, 1]) m.in(q => { q.at(s * 9, (-8.4 - (s > 0 ? 1.2 : 0)) * W, 40).ry(PI + s * .62); ITEM.sword(q); }); },
  axe(m, c, W) { m.in(q => { q.at(-7, -8.8 * W, 14).ry(.5).rz(PI / 2); ITEM.greataxe(q); }); }, staff(m, c, W) { m.in(q => { q.at(0, -8.8 * W, 26).ry(-.5); ITEM.staff(q); }); }, bow(m, c, W) { m.in(q => { q.at(0, -9 * W, 27).ry(.5).rz(-PI / 2); bow(q); }); BACK.quiver(m); },
  quiver(m) { m.in(q => { q.at(4, -8, 27).ry(.35); q.cyl([0, 0, 0], [0, 0, 15], 2.6, 3, LEATHER, 8); for (const d of [-1.2, 1.2]) q.cyl([d, 0, 14], [d, 0, 20], .8, 1.1, WHITE, 5); }); }, lute(m, c, W) { m.in(q => { q.at(3, -9.6 * W, 27).ry(.5).rz(PI); ITEM.lute(q); }); },
  shield(m, c, W) { m.in(q => { q.at(0, -9 * W, 29).rz(PI); SHIELD.round(q, c, GOLD); }); }, basket(m, c, W) { m.in(q => { q.at(0, -11 * W, 19); q.lathe([[5.6, 0], [7, 14], [6.2, 15]], c); for (const [x, y] of [[-2, 0], [2, 1], [0, -2]]) q.ball(x, y, 15.4, 2.8, mat('#6d8a4a'), 8); }); },
  wings(m, c, W) { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) m.tube([[s * 3, -6.4 * W, 35], [s * (11 + i * 1.2), -10 * W, 42 - i * 4.6], [s * (17 - i * 1.4), -11 * W, 33 - i * 6]], [2.2, 3.1, .7], c, { seg: 7 }); }, batwings(m, c, W) { for (const s of [-1, 1]) m.in(q => { q.at(s * 3, -7 * W, 34).rz(s * .35); q.plate([[0, 0], [s * 11, 13], [s * 20, 8], [s * 18, -5], [s * 13, -1], [s * 10, -10], [s * 6, -4]], 1.1, c); q.tube([[0, 0, 0], [s * 11, 0, 13], [s * 20, 0, 8]], [1.6, 1.3, .5], c); }); },
};
const NECK = {
  scarf(m, c, W) { m.tube(Array.from({ length: 13 }, (_, i) => [cos(i * PI / 6) * 6.6 * W, sin(i * PI / 6) * 5.8, 40]), 2.6, c); m.tube([[3, 6.6, 39], [4.4, 8.4, 33], [4, 8, 26]], [2.4, 2.4, 1.8], c); }, longscarf(m, c, W, st) { m.tube(Array.from({ length: 13 }, (_, i) => [cos(i * PI / 6) * 6.8 * W, sin(i * PI / 6) * 5.8, 40]), 2.8, c); m.tube([[4, -6, 39], [7, -12, 34], [8 + st * 2, -17, 26], [9 + st * 3, -20, 20]], [2.4, 2.6, 2.6, 1.6], c); },
  fur(m, c, W) { for (let i = 0; i < 14; i++) { const a = i * PI / 7; m.limb([cos(a) * 6.4 * W, sin(a) * 5 * W, 41], [cos(a) * 10.4 * W, sin(a) * 7.6 * W, 36.4], 2.9, 1.3, c, { seg: 6 }); } }, high(m, c, W) { m.lathe([[6 * W, 37], [7.6 * W, 41], [8.8 * W, 46]].map(([r, z]) => [r, z]), { ...c, hole: null }, { sy: .8 }); },
  necklace(m, c, W) { m.tube(Array.from({ length: 9 }, (_, i) => { const a = PI + i * PI / 8; return [cos(a) * 5.6 * W, 6 + sin(-a) * 1.6, 38.6 + sin(a) * 5]; }), .9, { ...c, lift: 1.2 }); }, amulet(m, c, W) { NECK.necklace(m, GOLD, W); m.ball(0, 8.6, 32.6, [2.1, 1.3, 2.4], { ...c, lift: 2, pri: 1.6 }); },
  beads(m, c, W) { for (let i = 0; i < 9; i++) { const a = PI + i * PI / 8; m.ball(cos(a) * 6.4 * W, 6 + sin(-a) * 2, 39 + sin(a) * 6.4, 1.7, { ...c, lift: 1 }, 8); } }, ruff(m, c, W) { for (let i = 0; i < 14; i++) { const a = i * PI / 7; m.ball(cos(a) * 7.8 * W, sin(a) * 6.6, 40.4, [2.4, 2.4, 1.7], c, 8); } }, bandana(m, c, W) { m.lathe([[7.4 * W, 37.6], [6.6 * W, 41.4]], c, { sy: .86 }); m.plate([[-6, 40], [6, 40], [0, 31.4]], 13.4, c); },
  chain(m, c, W) { for (let i = 0; i < 9; i++) { const a = PI + i * PI / 8; m.ball(cos(a) * 6 * W, 6.4 + sin(-a) * 1.6, 39 + sin(a) * 6, [1.6, 1, 1.6], { ...(i % 2 ? c : GOLD), lift: 1 }, 8); } },
};
const BELT = {
  sash(m, c, W, L) { L([[8.8, 19.6], [8.8, 24.4]], c, .76); m.tube([[-4, 6.8, 22], [-5.4, 8, 16], [-5, 8, 10]], [2.4, 2, 1.4], c); }, pouches(m, c, W, L) { L([[8.7, 20.4], [8.6, 23.4]], c, .75); for (const [a, k] of [[.6, 1], [1.35, .8], [2.5, 1], [4, .9], [5.4, .9]]) m.ball(cos(a) * 9.4 * W, sin(a) * 6.8, 19.6, [2.7 * k, 2, 2.9 * k], c); },
  wide(m, c, W, L) { L([[8.8, 18.6], [8.9, 25.4]], c, .76); m.box(0, 6.6 * Math.max(1, W * .92), 19.6, 5, 1.6, 4.8, GOLD); }, rope(m, c, W, L) { L([[8.9, 20.6], [8.8, 23]], c, .76); m.tube([[2, 7, 21], [3, 8, 15], [2.6, 7.6, 11]], [1.1, 1, 1.4], c); }, bandolier(m, c, W, L) { L([[8.7, 20.4], [8.6, 23.4]], c, .75); m.tube([[-8.4 * W, 4, 37], [0, 7.9, 30], [8 * W, 5, 23]], 1.6, c); for (const k of [-.55, -.1, .35, .75]) m.ball(k * 7 * W, 8.6 - Math.abs(k) * 2, 30 - k * 7.4, [1.3, 1.1, 1.9], { ...GOLD, lift: 1 }); },
  chains(m, c, W, L) { L([[8.7, 20.4], [8.6, 23.4]], c, .75); m.tube([[-8 * W, 4, 21], [-4, 7.6, 16.4], [2, 8, 17], [7 * W, 5, 21]], .9, { ...SILVER, lift: 1 }); },
  none() {},
};

// Everything below o.pack is optional and only the look designer sets it: tall, build, form, ears, horns, hornc, tails, tailc, iris, eyek, brow, mouth, lipc, nosek, scars, tat, tatc, freckles, facek, facec, earring, fringe, streak,
// sleeve, pattern, patc, emblem, emblemc, neck, neckc, belt, beltc, padk, legs, bootk, capek, back, backc, metal, metal2, pet, petc. pose.face is the angle VE.turn will use afterwards, so patterns stay on the cloth.
// o: race, skin, hair, hairc, beard, eyes, outfit, c1 main, c2 trim, c3 trousers, boots, hat, hatc, hat2, cape, item, off, shield, pack
VE.person = (o, pose = {}) => {
  const R = VE.RACES[o.race || 'human'], m = new Model(), BW = { slim: .86, strong: 1.13, heavy: 1.24 }[o.build] || 1, W = (R.w || 1) * BW, HS = (R.h || 1) * (o.tall || 1), hs = (R.head || 1) / Math.sqrt(HS);
  const S = mat(o.skin || '#e0ac84'), fur = R.fur && mat(o.fur || R.fur), c1 = mat(o.c1 || '#4a6a9c'), c2 = mat(o.c2 || '#c9b27a'), c3 = mat(o.c3 || '#4b4453'), boots = mat(o.boots || '#4a3428');
  const fit = o.outfit || 'tunic', bones = R.bones, step = pose.walk || 0, atk = pose.atk || 0, robe = ['robe', 'dress', 'feather', 'coatlong', 'gown', 'cassock'].includes(fit), plate = fit === 'plate', bare = fit === 'loin';
  if (pose.down) m.at(-30 * HS, 0, 7 * W).rz(-PI / 2).rx(-PI / 2 + .12).rz(.25);
  m.scale(HS);
  const bob = step ? -1 : 0, lean = atk === 2 ? .16 : atk === 1 ? -.1 : 0;
  // legs
  const bk = o.bootk, shorts = o.legs === 'shorts' || o.legs === 'skirt' || o.legs === 'kilt', legM = bones ? BONE : bare && !o.legs ? fur || S : plate ? c1 : c3, bootM = bones ? BONE : bk === 'bare' ? S : bare && !bk ? S : boots, shinM = bk === 'low' || bk === 'sandals' || bk === 'bare' ? shorts ? S : legM : null, pc = o.pattern && mat(o.patc || '#e8dcc0'), lr = bones ? 1.5 : plate ? 4.6 : 4;
  for (const s of [-1, 1]) {
    const a = step * s * .62 + (atk === 2 ? s * -.4 : 0), hx = s * 4.4 * W, fy = sin(a) * 13, fz = max(0, -a) * 4.5, ky = fy * .55 + 1.6, kz = 11 + fz * .7;
    m.limb([hx, 0, 21 + bob], [hx, ky, kz], lr * Math.sqrt(W), lr * .9, shorts && o.legs !== 'shorts' && !bones ? S : o.pattern === 'split' && s > 0 && !plate && !bare && !bones ? pc : legM);
    if (!bones && shinM && bk !== 'bare') m.cyl([hx, fy, 3 + fz], [hx, fy + 1, 5.6 + fz], 3.9, 3.7, boots, 9); if (bk === 'sandals') for (const k of [6.4, 9]) m.cyl([hx, fy + (ky - fy) * (k - 4) / 8, k + fz], [hx, fy + (ky - fy) * (k - 3) / 8, k + 1 + fz], 4, 4, boots, 9); if (bk === 'tall') m.cyl([hx, ky, kz - 1], [hx, ky + .2, kz + 2.4], 4.6, 5, boots, 9); if (bk === 'plated') { m.limb([hx, ky + .6, kz], [hx, fy + .6, 4 + fz], lr * .95, lr * .86, STEEL); m.ball(hx, ky + 2, kz, 3.3, STEEL); m.ball(hx, fy + 2, 2.8 + fz, [3.9, 5.6, 3], STEEL); } if (bk === 'fur') for (let i = 0; i < 7; i++) { const q = i * PI / 3.5; m.limb([hx + cos(q) * 2.6, ky + sin(q) * 2.6, kz + 1], [hx + cos(q) * 5, ky + sin(q) * 5, kz - 3], 2, .8, '#cbbba0', { seg: 5 }); }
    m.limb([hx, ky, kz], [hx, fy, 4 + fz], lr * .9, lr * .8, bones ? BONE : shinM || (bare && !bk ? legM : o.pattern === 'split' && s > 0 && !plate && !bk ? bootM : bootM));
    m.ball(hx, fy + 1.8, 2.6 + fz, bones ? [2, 4, 1.6] : [3.7 * Math.sqrt(W), 5.4, 2.8], bk === 'sandals' ? S : bootM);
    if (plate) m.ball(hx, ky + 2, kz, 3.4, c2);
  }
  m.at(0, 0, bob).rx(-lean);
  const tk = o.tails ?? R.tails; if (TAILS[tk]) TAILS[tk](m, mat(o.tailc || (['cat', 'fox', 'short'].includes(tk) ? o.hairc || '#4a3022' : o.skin || '#e0ac84')), step); const tail = R.tail && o.tails == null; if (tail) m.tube([[0, -4, 20], [0, -11, 12], [step * 4, -18, 6], [step * 6, -25, 6]], [4.6, 3.8, 2.6, .6], S);
  // torso
  const sway = step * 1.2, form = { broad: z => z > 30 && z < 40 ? 1.16 : z < 28 && z > 15 ? .92 : 1, narrow: z => z > 20 && z < 29 ? .8 : z >= 29 && z < 39 ? .9 : z < 20 ? 1.08 : 1, round: z => z > 13 && z < 33 ? 1.2 : 1 }[o.form] || (() => 1), L = (p, c, k = .68) => m.lathe(p.map(([r, z]) => [r * W * form(z), z]), c, { sy: k });
  const fa = pose.face || 0, fc = cos(fa), fs = sin(fa), PT = PATTERN[o.pattern], pcm = PT && { ...pc, hole: (X, Y, Z) => !PT((X * fc + Y * fs) / HS, (Y * fc - X * fs) / HS, Z / HS) };
  const C = (p, c, k) => { L(p, c, k); if (PT && !bones && c === c1) L(p.map(([r, z]) => [r + .5, z]), pcm, k); };
  if (bones) {
    m.tube([[0, -1, 20], [0, -2, 30], [0, -1, 40]], 1.6, BONE); m.ball(0, 0, 20, [6, 3.6, 3], BONE);
    for (let i = 0; i < 4; i++) m.tube(Array.from({ length: 13 }, (_, k) => [cos(k * PI / 6) * (7.6 - i * .5), sin(k * PI / 6) * 4.8, 37 - i * 3.6]), 1, BONE);
    if (fit === 'tunic' || fit === 'plate') L([[9, 15], [7.6, 21], [8.4, 26]], c1);
    if (robe) L([[12, 3], [9, 14], [7.4, 24], [9, 37], [5, 40]], c1);
  } else if (robe) {
    m.in(q => { q.at(0, sway * .5, 0); const sk = (fit === 'gown' ? [[15.6, 2], [15, 4], [12.4, 13], [7.6, 23]] : fit === 'cassock' ? [[10.6, 2], [10.4, 4], [9.2, 14], [7.8, 23]] : [[12.6, 2], [12, 4], [9.8, 14], [7.6, 23]]).map(([r, z]) => [r * W, z]); q.lathe(sk, c1, { sy: .78 }); if (PT) q.lathe(sk.map(([r, z]) => [r + .5, z]), pcm, { sy: .78 }); q.lathe((fit === 'gown' ? [[16, 1.6], [15.6, 4.8]] : fit === 'cassock' ? [[10.9, 1.6], [10.8, 3.4]] : [[13, 1.6], [12.7, 4.6]]).map(([r, z]) => [r * W, z]), c2, { sy: .79 }); });
    C([[7.6, 22], [8.6, 30], [9.4, 36], [6, 40], [3, 41]], c1);
    if (!o.belt) L([[8.2, 22], [8.2, 24.6]], c2, .74);
    if (fit === 'gown') { m.ball(0, 4.4, 36, [6 * W, 2.8, 2.6], S); for (const s of [-1, 1]) m.ball(s * 9.6 * W, 0, 36.6, [4.6, 4.4, 3.8], c2); }
    if (fit === 'cassock') { for (let z = 8; z < 38; z += 4) m.ball(0, z < 24 ? 8.4 * W : 6.6 * W, z, 1, { ...c2, lift: 1.4 }); L([[6.4, 38.6], [5.6, 41.6]], WHITE, .8); }
    if (fit === 'coatlong') m.box(0, 6.6, 10, 5, 2.6, 26, c3);
    if (fit === 'robe') m.box(0, 7, 6, 3.4, 3.2, 28, c2);
    if (fit === 'dress') m.ball(0, 4, 33, [6.4 * W, 3.2, 3.4], S);
    if (fit === 'feather') { const cols = ['#5b7fd6', '#3cc0c9', '#e9e2f0', '#8a5fd0', '#d9a441'].map(c => mat(c)); for (let r = 0; r < 5; r++) for (let i = 0; i < 14; i++) { const a = i * PI / 7 + r * .22, z = 36 - r * 6.4, d = (8 + r * 1.5) * W; m.tube([[cos(a) * d, sin(a) * d * .78, z], [cos(a) * (d + 2.4), sin(a) * (d + 2.4) * .8, z - 8]], [2.5, .7], cols[(i + r * 2) % 5], { seg: 6 }); } }
  } else {
    const T = bare ? fur || S : c1;
    if (bare) { L([[7.4, 17], [7.8, 24], [9.6, 33], [8, 39], [4, 41]], T, .72); L([[8.6, 13], [8.2, 21.6]], c1, .76); L([[8.7, 20.4], [8.5, 23]], c2, .78); if (!fur) { m.ball(-4 * W, 4.6 * W, 33, [4 * W, 2.4, 3.2], S); m.ball(4 * W, 4.6 * W, 33, [4 * W, 2.4, 3.2], S); } }
    else {
      const tex = { chain: (x, y, z) => (Math.floor(z / 1.7) + Math.floor((x - y) / 1.7)) % 2 ? .75 : -.65, scale: (x, y, z) => z / 3.2 % 1 > .62 ? -1.1 : .35, padded: (x, y, z) => Math.abs(((Math.atan2(y * fc - x * fs, x * fc + y * fs) / PI + 1) * 7) % 1 - .5) > .36 || z / 6 % 1 > .84 ? -1.1 : .2 }[fit], T = bare ? fur || S : tex ? { ...c1, tex, ...(fit === 'padded' ? {} : { shine: 1 }) } : c1;
      C([[fit === 'coat' ? 10.6 : 9.4, ['shirt', 'vest', 'jacket', 'overalls', 'breast', 'sleeveless'].includes(fit) ? 18 : 12.4], [8, 21], [8.6, 28], [9.8, 35], [6.6, 39.6], [3.4, 41]], T);
      if (T !== c1 && PT) L([[9.9, 12.4], [8.5, 21], [9.1, 28], [10.3, 35], [7.1, 39.6]], pcm);
      if (!o.belt) L([[8.5, 20.4], [8.4, 23.4]], fit === 'plate' ? c2 : LEATHER, .74); if (!o.belt) m.ball(0, 6.4 * Math.max(1, W * .9), 22, [2.2, 1.4, 2], GOLD);
      if (fit === 'coat') { m.box(0, 6.4, 13, 3.6, 3, 25, c2); for (const z of [27, 31, 35]) { m.ball(-3.6, 7, z, 1.1, GOLD); m.ball(3.6, 7, z, 1.1, GOLD); } }
      if (fit === 'leather') { m.tube([[-8 * W, 4.4, 36], [0, 7.4, 29], [7 * W, 5, 23]], 1.5, c2); for (const s of [-1, 1]) m.ball(s * 5, 6, 20, [2.6, 1.8, 2.6], c2); }
      if (fit === 'tabard') m.plate([[-5, 38], [5, 38], [5.6, 10], [0, 7.6], [-5.6, 10]], 13.6 * Math.sqrt(W), c2);
      if (plate) { m.ball(0, 3.4, 32, [7.6 * W, 4.6, 6], c1); m.box(0, 7.8, 26, 1.8, 2, 11, c2); }
      if (fit === 'apron') m.box(0, 6.2, 9, 11, 2, 24, c2);
      if (fit === 'vest' || fit === 'jacket') { m.plate([[-3.2, 38.6], [3.2, 38.6], [2.4, 19], [-2.4, 19]], 14.2 * Math.sqrt(W), c2); if (fit === 'jacket') { for (const s of [-1, 1]) m.tube([[s * 5.4, 2, 40], [s * 4.4, 6.6, 36], [s * 3, 7.4, 28]], [2, 1.7, .9], c1); } }
      if (fit === 'breast') { m.ball(0, 2.6, 32, [8 * W, 5, 6.4], { ...c1, shine: 1 }); m.ball(0, 2.4, 25, [7.4 * W, 4.4, 3.6], { ...c1, shine: 1 }); m.box(0, 7.4, 26, 1.6, 1.6, 11, c2); L([[9.4, 17], [8.8, 20.6]], c2, .74); }
      if (fit === 'chain' || fit === 'scale') L([[9.8, 11.8], [9.6, 13.8]], c2, .7);
      if (fit === 'padded') { L([[9.8, 11.8], [9.6, 13.6]], c2, .7); L([[6.8, 38.4], [5.4, 41.6]], c2, .8); }
      if (fit === 'wrap') { for (const s of [1, -1]) m.tube([[s * 5.4 * W, 3.4, 40], [s * 1.6, 7.2, 34], [-s * 5.4 * W, 5.6, 24]], [1.7, 1.7, 1.3], c2); m.ball(0, 5.4, 38, [2.6, 1.6, 3], S); }
      if (fit === 'doublet') { for (const s of [-1, 1]) { m.ball(s * 10 * W, 0, 35.6, [5, 5, 4.8], c2); for (const z of [26, 30, 34]) m.ball(s * 2.8, 6.8 * Math.sqrt(W), z, .95, { ...GOLD, lift: 1 }); } m.plate([[-1.2, 39], [1.2, 39], [1.2, 13], [-1.2, 13]], 14 * Math.sqrt(W), c2); L([[7, 39], [6, 41.4]], WHITE, .82); }
      if (fit === 'poncho') { C([[15.4, 19], [13.6, 26], [10.6, 35], [5, 41]], c1, .8); L([[15.8, 18.6], [15, 21.4]], c2, .8); }
      if (fit === 'overalls') { m.plate([[-5, 33], [5, 33], [6.4, 19], [-6.4, 19]], 14 * Math.sqrt(W), c3); for (const s of [-1, 1]) { m.tube([[s * 4, 7, 33], [s * 5.4, 3, 40], [s * 4, -6, 34]], 1.2, c3); m.ball(s * 4, 7.6, 32.6, 1.1, { ...GOLD, lift: 1 }); } L([[9, 16], [8.8, 22]], c3, .74); }
      if (o.legs === 'skirt' || o.legs === 'kilt') { const kp = o.legs === 'skirt' ? [[12.4, 9], [11.4, 13], [8.4, 22]] : [[11, 11], [10.4, 14], [8.6, 22]]; L(kp, c3, .8); L([[kp[0][0] + .4, kp[0][1] - .4], [kp[0][0] + .1, kp[0][1] + 1.8]], c2, .8); }
      if (fit === 'rags') { const r = rng(9); for (let i = 0; i < 12; i++) { const a = i * PI / 6; m.spike(cos(a) * 8.6 * W, sin(a) * 6, 15, 3, -4 - r() * 4, c1); } m.ball(3, 6, 30, [2.4, 1.4, 2], c2); }
      if (fit === 'furs') for (let i = 0; i < 16; i++) { const a = i * PI / 8; m.limb([cos(a) * 7.4 * W, sin(a) * 5.4 * W, 39], [cos(a) * 11 * W, sin(a) * 8 * W, 34], 2.8, 1.4, c2, { seg: 6 }); }
    }
  }
  if (fur) { // shaggy coat over what clothing leaves bare
    const r = rng(41), low = bare ? 15 : 36;
    for (let i = 0; i < (bare ? 70 : 26); i++) { const a = r() * PI * 2, z = low + r() * (41 - low), d = 8.6 * W; m.limb([cos(a) * d, sin(a) * d * .72, z], [cos(a) * (d + 2), sin(a) * (d + 2) * .75, z - 6], 2.4, .4, fur, { seg: 5 }); }
  }
  const neckM = mat(o.neckc || o.c2 || '#c9b27a'); if (!bones || o.neck) NECK[o.neck]?.(m, neckM, Math.sqrt(W), step); if (BELT[o.belt]) BELT[o.belt](m, mat(o.beltc || '#6b4630'), W, L);
  if (SIGN[o.emblem] && !bones) m.in(q => sign(q.at(0, (robe ? 7 : 7.4) * Math.max(1, Math.sqrt(W)), 31), o.emblem, 3.9, mat(o.emblemc || '#f0e6c8')));
  if (BACK[o.back]) made(o.metal2 || o.metal, () => BACK[o.back](m, mat(o.backc || '#6b4630'), Math.max(1, W * .9)));
  if (PET[o.pet]) m.in(q => { q.at(12.4 * W, -1, 39.4); PET[o.pet](q, o.petc && mat(o.petc)); });
  if (o.cape) { const c = mat(o.cape), f = step * 1.6 + (atk === 2 ? 4 : 0); const row = (z, w, y) => [-1, -.5, 0, .5, 1].map((k, i) => [k * w * W, y - (i % 2 ? 1.4 : 0) + Math.abs(k) * 3.4, z]); const ck = o.capek, CR = ck === 'short' ? [row(40, 8, -5), row(32, 10.6, -8), row(23, 11.8, -9.6 - f * .4)] : ck === 'half' ? [row(40, 8, -5), row(30, 11, -8.4), row(16, 12.6, -10.4 - f * .6), row(5, 13.6, -12 - f)].map(r => r.map(([x, y, z]) => [Math.max(x, -1.5 * W), y, z])) : ck === 'torn' ? [row(40, 8, -5), row(30, 11, -8.4), row(16, 12.6, -10.4 - f * .6), row(7, 13.2, -12 - f).map(([x, y, z], i) => [x, y, z + (i % 2 ? 6 : 0)])] : [row(40, 8, -5), row(30, 11, -8.4), row(16, 12.6, -10.4 - f * .6), row(5, 13.6, -12 - f)]; if (SIGN[o.emblem]) m.in(q => sign(q.at(0, -12.6 - f * .3, 23).rx(-.13).rz(PI), o.emblem, 6.4, mat(o.emblemc || '#f0e6c8'))); if (ck === 'fur') NECK.fur(m, mat('#cbbba0'), W * 1.1); if (ck === 'half') m.ball(9.6 * W, 0, 38, [5, 5, 3.4], c); m.rings(CR.map(r => [...r, ...r.slice().reverse().map(p => [p[0], p[1] - 1, p[2]])]), c, true); m.tube([[-8 * W, 1, 38], [0, 5, 39.6], [8 * W, 1, 38]], 2, c); }
  if (o.pack) { m.box(0, -10 * Math.sqrt(W), 22, 13, 7, 14, mat(o.pack)); m.limb([-7, -10, 38], [7, -10, 38], 2.8, 2.8, '#b8a888'); }
  // arms: angle 0 hangs straight down, positive swings forward
  const sleeve = bones ? BONE : bare ? fur || S : plate ? c1 : fit === 'apron' || fit === 'rags' || fit === 'sleeveless' ? S : ['vest', 'breast', 'chain', 'scale'].includes(fit) ? fit === 'vest' || fit === 'breast' ? c2 : c1 : c1, ar = bones ? 1.3 : plate ? 3.6 : 3.2, up = TWOHAND.has(o.item);
  const arm = (s, a, bend, build) => {
    const sx = s * 9.8 * W, out = s * 2.6;
    const ex = sx + out, ey = sin(a) * 8.5, ez = 36 - cos(a) * 8.5, b = a + bend, hx = ex - (bend > .8 ? s * 1 : 0), hy = ey + sin(b) * 8.5, hz = ez - cos(b) * 8.5;
    m.limb([sx, 0, 36], [ex, ey, ez], ar * 1.1 * Math.sqrt(W), ar * Math.sqrt(W), o.sleeve === 'none' && !plate && !bones && !bare ? S : o.pattern === 'split' && s > 0 && sleeve === c1 ? pc : sleeve);
    m.limb([ex, ey, ez], [hx, hy, hz], ar * Math.sqrt(W), ar * .85 * Math.sqrt(W), o.sleeve && !plate && !bones && !bare ? S : sleeve === S || bare || bones ? sleeve : o.cuffs ? mat(o.cuffs) : o.pattern === 'split' && s > 0 && sleeve === c1 ? pc : sleeve);
    if (o.handk === 'bracers' || o.handk === 'wraps') m.limb([ex + (hx - ex) * .35, ey + (hy - ey) * .35, ez + (hz - ez) * .35], [ex + (hx - ex) * .86, ey + (hy - ey) * .86, ez + (hz - ez) * .86], ar * 1.12 * Math.sqrt(W), ar * 1.05 * Math.sqrt(W), mat(o.handc || '#6b4630'));
    if (robe && !bones && !o.sleeve && fit !== 'cassock' && fit !== 'gown') m.cyl([ex, ey, ez], [hx, hy, hz], 3.4, 4.8, c1);
    if (plate) { m.ball(sx + s, 0, 37.6, [5.2, 5, 4.4], c1); m.ball(sx + s, .6, 39.8, [3.4, 3.6, 2.6], c2); }
    if (o.pads && (o.padk !== 'one' || s > 0)) { const P = mat(o.pads), k = o.padk; if (k === 'fur') for (let i = 0; i < 7; i++) { const q = i * PI / 3.5; m.limb([sx + s + cos(q) * 2, sin(q) * 2, 40], [sx + s + cos(q) * 5.4, sin(q) * 5.4, 35.4], 2.8, 1.2, P, { seg: 6 }); } else m.ball(sx + s, 0, 37.4, k === 'big' ? [6.4, 6, 4.8] : [4.8, 4.6, 3.6], P); if (k === 'spikes') for (const [x, y] of [[0, 0], [2.6, 2.4], [2.6, -2.4]]) m.spike(sx + s + s * x, y, 39.4 - x * .5, 1.4, 5.4, STEEL, s * (1 + x * .8), y * .4); if (k === 'layers') for (const i of [1, 2]) m.ball(sx + s + s * i * 1.1, 0, 37.4 - i * 2.4, [4.8, 4.8, 2.4], P); if (k === 'skull') { m.ball(sx + s, 3, 39.4, [3.2, 3, 3.2], BONE); for (const j of [-1, 1]) m.ball(sx + s + j * 1.3, 5.8, 39.6, .9, { ...INK, lift: 2 }); } }
    m.ball(hx, hy, hz, bones ? 1.9 : 3.1 * Math.sqrt(W), plate || o.gloves ? mat(o.gloves || c2) : bones ? BONE : o.handk === 'gloves' || o.handk === 'wraps' ? mat(o.handc || '#6b4630') : S);
    if (o.handk === 'claws') for (const j of [-1, 0, 1]) m.spike(hx + j * 1.4, hy + 1, hz - 2, .8, -3.4, STEEL, 0, 1.6);
    if (o.handk === 'glow') m.ball(hx, hy, hz, 4.2, mat(o.handc || '#5fd4f4', { glow: 1 }));
    if (build) m.in(q => { q.at(hx, hy, hz); build(q, b); });
  };
  const swing = -step * .55, bowman = o.item === 'bow';
  const ra = bowman ? [swing, .35, .5, .5][atk] : up ? [.35, .1, 1.05, .8][atk] : [swing + .15, 2.75, 1.25, .55][atk], rb = bowman ? [.3, 1.5, 1.7, .3][atk] : up ? [1.1, 1, .45, .6][atk] : [.75, .2, .15, .3][atk];
  arm(-1, ra, rb, o.item && !bowman && ((q, b) => {
    if (up) q.rx([0, .25, -1.25, -.9][atk]); else if (o.item === 'lantern' || o.item === 'key') q.rx(0); else if (o.item === 'book' || o.item === 'mug') q.at(1.5, 1, 1);
    else if (o.item === 'crossbow' || o.item === 'musket') q.rx(atk ? -1.45 : -.45).at(0, 0, 3); else q.rx(b - PI + [1.35, .9, 1.5, 1.5][atk]).rz(0).ry(atk ? 0 : -.42);
    made(o.metal, () => ITEM[o.item](q, o.itemc && mat(o.itemc, o.itemglow ? { glow: 1 } : undefined)));
  }));
  const la = bowman ? [.5, 1.4, 1.45, 1.2][atk] : o.shield ? .5 : [-swing, .4, -.5, -.2][atk], lb = o.shield ? 1.05 : bowman ? .12 : .4;
  arm(1, la, lb, (q, b) => {
    if (o.shield) { q.at(1.6, 3, 1).rz(-.35); SHIELD[o.shield](q, mat(o.sc || c1), mat(o.sc2 || GOLD)); if (SIGN[o.emblem]) sign(q.at(0, 3.2, o.shield === 'kite' ? 1 : 0), o.emblem, o.shield === 'round' ? 5.4 : 5, mat(o.emblemc || '#f0e6c8')); }
    else if (bowman) bow(q.ry(-.12)); else if (o.off) { if (o.off !== 'lantern') q.rx(b - PI + 1.35).ry(.42); made(o.metal2 || o.metal, () => ITEM[o.off](q, o.offc && mat(o.offc))); }
  });
  if (bowman || o.quiver) m.in(q => { q.at(4, -8, 27).ry(.35); q.cyl([0, 0, 0], [0, 0, 15], 2.6, 3, LEATHER, 8); for (const d of [-1.2, 1.2]) q.cyl([d, 0, 14], [d, 0, 20], .8, 1.1, WHITE, 5); });
  // head
  m.at(0, 0, 49.5 + (hs - 1) * 8).scale(hs * (W > 1.3 ? 1.12 : 1), hs, hs);
  const hd = bones ? BONE : S;
  if (!bones) m.limb([0, -1, -13], [0, 0, -7], 4.2, 4, S);
  m.ball(0, 0, 0, bones ? [9, 9, 9.4] : [9.6, 9.3, 9.9], hd);
  if (bones) { m.box(0, 5, -10.6, 8, 6, 4.6, BONE); for (const s of [-1, 1]) m.ball(s * 3.8, 8, -.8, [2.7, 2, 3], INK); m.ball(0, 9, -4.4, [1.1, 1, 1.5], INK); if (o.eyes) for (const s of [-1, 1]) m.ball(s * 3.8, 10, -.8, 1.2, mat(o.eyes, { glow: 1, pri: 3, lift: 2 })); }
  else {
    const jw = R.jaw || R.flat ? 1 : 0;
    m.ball(0, 2.4, -4.6, [7 + jw * 1.6, 6.6, 5.2 + jw * .6], S);
    if (R.snout) { m.ball(0, 9, -3.4, [5, 7, 3.8], S); m.ball(-2, 15, -2, .9, INK); m.ball(2, 15, -2, .9, INK); for (let i = 0; i < 4; i++) m.spike(0, 3 - i * 4, 9 - i * 1.6, 2, 4, c2, 0, -2); }
    else m.ball(0, 9.6, -2.6, R.nose ? [2.2, 4.4, 2.2] : R.flat ? [2.8, 1.2, 1.5] : [1.3, 1.5, 1.6], S);
    const ey = R.snout ? 7.2 : 8.7, E = o.eyes ? mat(o.eyes, { glow: 1, pri: 2.4, lift: 1.5 }) : INK, EK = { narrow: [1, .62], wide: [1.18, 1.25], tired: [1, .8], sharp: [1.15, .75], closed: [1.2, .3] }[o.eyek] || [1, 1], iris = o.iris && !o.eyes && { ...mat(o.iris), pri: 2.6, lift: 1.9 }, BR = { ...mat(o.browc || o.hairc || (fur ? '#b9c3cc' : '#3d2b22'), {}), pri: 1.3, lift: .6 };
    for (const s of [-1, 1]) {
      if (!o.eyes) m.ball(s * 4.1, ey - .6, -.6, [1.9 * EK[0], 1, 2.2 * EK[1]], o.sclera ? { ...mat(o.sclera), pri: 1.6, lift: 1 } : WHITE);
      m.ball(s * 3.8, ey, -.7, [1.25, 1, 2 * EK[1]], s > 0 && o.iris2 && !o.eyes ? { ...mat(o.iris2), pri: 2.6, lift: 1.9 } : iris || E); if (o.fine && !o.eyes && o.eyek !== 'closed') { if (iris || s > 0 && o.iris2) m.ball(s * 3.8, ey + .5, -.7, [.75, .9, 1.2 * EK[1]], { ...INK, lift: 2.4, pri: 3 }); m.ball(s * 3.8 + .6, ey + .9, .3, [.42, .5, .5], { ...WHITE, lift: 3.2, pri: 3 }); } if (o.eyek === 'tired') m.ball(s * 4, ey - .2, -3.2, [1.7, .8, .7], { ...mat('#7a5a62'), pri: 1.4, lift: 1 }); if (o.lashes) m.limb([s * 2.6, ey + .3, 1.5], [s * 6.2, ey - 1, 1.9], .75, .5, { ...INK, lift: 2 });
      if (!o.brow) m.ball(s * 4, 8.3, 3, [2.3, 1, .75], BR); else if (o.brow !== 'none') { const [a, b, t] = { angry: [1.7, 4, .9], sad: [4, 2.2, .8], thick: [3, 3, 1.3], raised: s > 0 ? [4.2, 4.6, .8] : [2.9, 2.9, .8], thin: [3.2, 3.2, .45], one: [2.9, 3.1, 1.1] }[o.brow] || [3, 3, .75]; m.limb([s * (o.brow === 'one' ? .4 : 2), 8.9, a], [s * 6.2, 7.8, b], t, t, { ...BR, lift: 1.4, pri: 1.6 }); }
    }
    const el = o.ears || R.ears, es = el === 'long' ? [6, 7] : el === 'point' ? [3, 4] : el === 'wide' ? [9, 3] : el === 'droop' ? [6, -7] : null;
    for (const s of [-1, 1]) if (es) m.tube([[s * 8.6, 0, -1.4], [s * (10 + es[0] * .5), -.8, -.6 + es[1] * .3], [s * (9.6 + es[0]), -2, es[1]]], [2.4, 2.1, .4], S); else if (el === 'cat' || el === 'fox') { const k = el === 'fox' ? 1.35 : 1, c = mat(o.hairc || '#4a3022'); m.spike(s * 6, 0, 7, 3.4, 7.4 * k, c, s * 1.6, 0); m.spike(s * 6, 1.6, 7.4, 1.8, 5 * k, { ...mat('#d9a49a'), lift: 1 }, s * 1.4, .4); } else if (el === 'bunny') { const c = mat(o.hairc || '#4a3022'); m.tube([[s * 4, -1, 8], [s * 5.4, -1, 16], [s * 7, -2, 23]], [2.2, 2.8, 1.2], c); } else if (el !== 'none') m.ball(s * 9.6, 0, -1.4, [1.6, 2, 2.6], S);
    if (R.tusks) for (const s of [-1, 1]) m.spike(s * 3.6, 8.6, -7, 1.5, R.fur ? 6 : 4.4, { ...BONE, pri: 1.5, lift: 1 }, s * .8, 1);
    if (fur) { m.ball(0, -2.2, 1.6, [11, 10, 10.6], fur); const r = rng(17); for (let i = 0; i < 34; i++) { const a = -PI * 1.12 + r() * PI * 1.24, z = -6 + r() * 12, q = Math.sqrt(1 - (z / 13) ** 2) * 10.4; m.limb([cos(a) * q, sin(a) * q - 1, z], [cos(a) * (q + 2.4), sin(a) * (q + 2.4) - 1, z - 5.5], 2.6, .4, fur, { seg: 5 }); } m.ball(0, 4.6, -9, [7.4, 4, 3.6], fur); }
    if (o.beard) BEARD[o.beard](m, mat(o.beardc || o.hairc || '#4a3022'));
    if (el === 'cat' || el === 'fox' || el === 'bunny') ; if (o.earring) for (const s of [-1, 1]) if (s > 0 || o.earring !== 'one') { const G = { ...mat(o.earc || '#d9a441', { shine: 1 }), lift: 2, pri: 2 }; if (o.earring === 'hoops') m.tube(Array.from({ length: 7 }, (_, i) => [s * 10 + sin(i * PI / 3) * 1.6, 1.6, -5.4 + cos(i * PI / 3) * 1.9]), .6, G, { seg: 5 }); else m.ball(s * 10.2, 1.8, -4.2, o.earring === 'drops' ? [1, 1, 2.6] : 1.2, G, 8); }
    const mk = { ...mat(o.lipc || '#7a3a3c'), pri: 2, lift: 1.7 }, my = R.snout ? 14.6 : 8.9; if (!R.snout) ({ smile() { m.tube([[-2.8, my - .6, -5.4], [0, my, -6.8], [2.8, my - .6, -5.4]], .6, mk); }, grin() { m.ball(0, my - .5, -6.2, [3.2, .9, 1.3], { ...WHITE, lift: 1.7, pri: 2 }); m.tube([[-3.4, my - .7, -5.2], [0, my, -7.5], [3.4, my - .7, -5.2]], .5, mk); }, smirk() { m.tube([[-2, my - .2, -6.6], [1, my, -6.4], [3.4, my - .8, -4.9]], .6, mk); }, frown() { m.tube([[-2.8, my - .8, -7], [0, my, -5.8], [2.8, my - .8, -7]], .6, mk); }, flat() { m.limb([-2.6, my - .4, -6.2], [2.6, my - .4, -6.2], .6, .6, mk); }, lips() { m.ball(0, my - .3, -6, [2.5, .9, 1.25], mk); }, open() { m.ball(0, my - .3, -6.4, [1.9, .9, 1.8], { ...INK, lift: 1.8 }); }, fangs() { m.limb([-2.8, my - .4, -5.6], [2.8, my - .4, -5.6], .6, .6, mk); for (const s of [-1, 1]) m.spike(s * 1.8, my, -5.8, .9, -2.6, { ...WHITE, lift: 2.4, pri: 2.6 }); } })[o.mouth]?.();
    if (!R.snout && !R.flat) ({ big() { m.ball(0, 10.2, -2.8, [2.3, 2.6, 2.4], S); }, long() { m.limb([0, 9, .4], [0, 11.4, -3.6], 1.1, 1.6, S); }, wide() { m.ball(0, 9.6, -3, [2.8, 1.6, 1.6], S); }, red() { m.ball(0, 10, -2.7, [2, 2, 1.9], { ...mat('#c9564c'), pri: 1.5, lift: 1 }); } })[o.nosek]?.();
    if (o.freckles) for (const [x, z] of [[-6, -3], [-4.6, -4.4], [-3, -3.2], [3, -3.2], [4.6, -4.4], [6, -3]]) m.ball(x, 8.6 - Math.abs(x) * .26, z, .7, { ...mat('#9a5a3c'), pri: 1.6, lift: 1.4 }, 6); if (o.blush) for (const s of [-1, 1]) m.ball(s * 5.4, 7.4, -3.8, [1.9, .9, 1.1], { ...mat('#d9786c'), pri: 1.4, lift: 1.2 });
    const SC = { ...mat('#a8483e'), pri: 2, lift: 1.6 }, cut = (a, b, t = .65) => m.limb(a, b, t, t * .8, SC), TC = { ...mat(o.tatc || '#3f7fc0'), pri: 1.9, lift: 1.55 }, ln = (a, b, t = .75) => m.limb(a, b, t, t, TC);
    ({ eye: () => cut([-3.4, 9.2, 4.6], [-5.4, 7.6, -4.6]), cheek: () => cut([3, 8.9, -3.4], [7.4, 6, -5.6]), nose: () => cut([-3.6, 9.4, -1], [3.8, 9.8, -3]), mouth: () => cut([1.4, 9.4, -3.8], [2.6, 8.6, -8.4]), cross: () => { cut([3.4, 8.8, -2.6], [6.8, 6.6, -6.2]); cut([6.8, 7, -2.6], [3.4, 8.4, -6.2]); }, claw: () => { for (const x of [-1.8, .4, 2.6]) cut([x + 2.4, 8.8, 5], [x + 4, 7.6, -5.4], .5); }, burn: () => m.ball(5.8, 5.8, -1.4, [3.4, 3.4, 5.4], { ...mat('#b8685a'), pri: 1.1, lift: .5 }) })[o.scars]?.();
    ({ stripes: () => { for (const s of [-1, 1]) for (const z of [-2.8, -5]) ln([s * 3, 8.9, z], [s * 7.4, 6, z + .8]); }, band: () => m.ball(0, .8, -.6, [9.8, 9, 2.6], { ...TC, pri: 1, lift: .35 }), chin: () => { for (const x of [-2, 0, 2]) ln([x, 8.9, -7], [x, 7.6, -10], .6); }, forehead: () => { ln([0, 9, 7], [0, 9.8, 3.4], .9); for (const s of [-1, 1]) ln([s * 2.4, 8.8, 6.6], [s * 1.6, 9.4, 4], .6); }, tears: () => { for (const s of [-1, 1]) ln([s * 4, 9, -3], [s * 4.2, 7.9, -8]); }, half: () => m.ball(2.4, .5, -.6, [7.5, 9.1, 9.4], { ...TC, pri: 1, lift: .3 }), dots: () => { for (const s of [-1, 1]) for (const [x, z] of [[4, -4], [6, -3], [5.6, -5.6]]) m.ball(s * x, 9 - x * .3, z, .8, TC, 6); }, eyes: () => { for (const s of [-1, 1]) m.ball(s * 4.2, 7.6, -.4, [3.4, 1.6, 3.4], { ...TC, pri: 1.1, lift: .6 }); }, spiral: () => m.tube(Array.from({ length: 12 }, (_, i) => [5 + cos(i * .8) * (3 - i * .24), 7.8, -4 + sin(i * .8) * (3 - i * .24)]), .55, TC, { seg: 5 }) })[o.tat]?.();
    if (o.scar) m.limb([3.4, 9.2, 4.4], [5.4, 7.6, -4.6], .7, .6, { ...mat('#a8483e'), pri: 2, lift: 1.5 });
    if (o.paint) for (const s of [-1, 1]) m.limb([s * 2.6, 8.9, -3.6], [s * 7, 6.6, -2.4], .8, .8, { ...mat(o.paint), pri: 2, lift: 1.5 });
    if (o.glasses) for (const s of [-1, 1]) m.tube(Array.from({ length: 9 }, (_, i) => [s * 4 + cos(i * PI / 4) * 2.7, 9.6, -.6 + sin(i * PI / 4) * 2.7]), .55, { ...GOLD, lift: 1.5 });
    if (o.patch) m.ball(3.9, 8.6, -.4, [2.8, 1.4, 2.8], { ...INK, lift: 2.4 });
  }
  const HN = o.horns ?? R.horns; if (HORNS[HN] && !(o.hat && ['fullhelm', 'plume', 'plague'].includes(o.hat))) HORNS[HN](m, mat(o.hornc || (o.horns === 'antlers' ? '#cdb98f' : '#4a4048')));
  if (!bones || o.facek) { const F = mat(o.facec || '#2a2632'), Z = { ...F, lift: 1.6 }; ({ glasses: () => { for (const s of [-1, 1]) m.tube(Array.from({ length: 9 }, (_, i) => [s * 4 + cos(i * PI / 4) * 2.7, 9.6, -.6 + sin(i * PI / 4) * 2.7]), .55, Z); m.limb([-1.4, 10, 0], [1.4, 10, 0], .5, .5, Z); }, shades: () => { for (const s of [-1, 1]) m.ball(s * 4, 9, -.5, [3.1, 1.1, 2.6], { ...F, lift: 2.4, pri: 2.4, shine: 1 }); m.limb([-1.4, 10, 0], [1.4, 10, 0], .5, .5, Z); }, monocle: () => { m.tube(Array.from({ length: 9 }, (_, i) => [4 + cos(i * PI / 4) * 2.8, 9.8, -.6 + sin(i * PI / 4) * 2.8]), .6, { ...GOLD, lift: 1.6 }); m.tube([[6.6, 8.6, -2], [8, 6.6, -6], [7, 6, -11]], .4, { ...GOLD, lift: 1.6 }); }, patch: () => { m.ball(3.9, 8.6, -.4, [2.9, 1.5, 2.9], { ...F, lift: 2.4, pri: 2.4 }); m.tube([[9, 3, -2], [3.9, 9.2, 0], [-2, 9.4, 5], [-7.6, 6, 7]], .6, Z); }, patch2: () => { m.ball(-3.9, 8.6, -.4, [2.9, 1.5, 2.9], { ...F, lift: 2.4, pri: 2.4 }); m.tube([[-9, 3, -2], [-3.9, 9.2, 0], [2, 9.4, 5], [7.6, 6, 7]], .6, Z); }, cloth: () => HAT.mask(m, F), blindfold: () => { m.ball(0, .3, -.4, [10.4, 9.8, 2.8], { ...F, lift: 1.4, pri: 2.4 }); m.tube([[0, -9, 0], [3, -13, -3], [4, -14, -9]], [1.6, 1.8, .7], F); }, half: () => m.ball(3.2, 1.4, .4, [7, 9, 8.4], { ...F, lift: .3 }), domino: () => { for (const s of [-1, 1]) m.ball(s * 4.2, 6.6, -.4, [4.4, 2.8, 3], { ...F, lift: .4 }); }, skull: () => { m.ball(0, 2.4, -5.4, [8.8, 7.6, 5.2], BONE); for (const x of [-3, -1, 1, 3]) m.box(x, 9.7, -8, .6, .8, 3, { ...INK, lift: 1.8 }); }, oni: () => { m.ball(0, 2.6, -4, [9.6, 8.2, 5.6], F); for (const s of [-1, 1]) m.spike(s * 3.4, 9.6, -7.4, 1.2, 4.6, WHITE, s * .8, 1); m.limb([-4, 9.6, -6.4], [4, 9.6, -6.4], .9, .9, { ...INK, lift: 1.4 }); }, veil: () => m.ball(0, 3.4, -5, [9, 7.4, 6.4], { ...F }), goggles: () => HAT.goggles(m, GOLD, mat(o.facec || '#5fd4f4')) })[o.facek]?.(); }
  const covered = o.hat && ['hood', 'fullhelm', 'plume', 'plague', 'scarfhead', 'wolf'].includes(o.hat); if (o.fringe && !(o.hat && ['fullhelm', 'plume', 'plague'].includes(o.hat)) && o.hair && o.hair !== 'none') FRINGE[o.fringe]?.(m, mat(o.hairc || '#4a3022'));
  if (o.streak && !covered && o.hair && o.hair !== 'none') { const c = { ...mat(o.streak), lift: 1.6 }; m.tube([[-3.4, 9, 6], [-4.2, 5.4, 10.4], [-4.2, -3, 11.4], [-3.6, -9.6, 6]], [1, 1.7, 1.8, 1.4], c); }
  if (o.hair && !(o.hat && ['hood', 'fullhelm', 'plume', 'plague', 'scarfhead', 'wolf'].includes(o.hat))) HAIR[o.hair](m, mat(o.hairc || '#4a3022'));
  if (o.hat) HAT[o.hat](m, mat(o.hatc || c1), mat(o.hat2 || GOLD));
  return m;
};
VE.PARTS = { race: Object.keys(VE.RACES), hair: Object.keys(HAIR), beard: ['', ...Object.keys(BEARD)], hat: ['', ...Object.keys(HAT)], item: ['', 'bow', ...Object.keys(ITEM)], shield: ['', ...Object.keys(SHIELD)], outfit: ['tunic', 'shirt', 'leather', 'plate', 'tabard', 'coat', 'coatlong', 'robe', 'dress', 'apron', 'furs', 'rags', 'loin', 'feather', 'jacket', 'vest', 'sleeveless', 'wrap', 'doublet', 'padded', 'chain', 'scale', 'breast', 'poncho', 'overalls', 'gown', 'cassock'], fringe: Object.keys(FRINGE), sign: Object.keys(SIGN), horns: Object.keys(HORNS), tails: Object.keys(TAILS), pet: Object.keys(PET), back: Object.keys(BACK), neck: Object.keys(NECK), belt: Object.keys(BELT), metal: Object.keys(METAL), pattern: Object.keys(PATTERN) };

// Every creature sheet: 4 rows (down, left, right, up) by 8 columns (4 walk, 3 attack, 1 downed).
VE.DIRS = [0, PI / 2, -PI / 2, PI];
VE.POSES = [{}, { walk: 1 }, {}, { walk: -1 }, { atk: 1 }, { atk: 2 }, { atk: 3 }, { down: 1 }];
VE.turn = (model, a) => { const c = cos(a), s = sin(a), f = p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; const n = new Model(); n.parts = model.parts.map(p => ({ mat: p.mat, tris: p.tris.map(t => t.map(f)) })); return n; };
VE.sheet = (build, { size, scale = 1, blob = [13, 6], foot = 14, fly = 0 }, cols = 8, rows = [0, 1, 2, 3]) => {
  const out = VE.image(size * cols, size * rows.length);
  rows.forEach((d, r) => { for (let c = 0; c < cols; c++) {
    const pose = VE.POSES[c], f = VE.render(VE.turn(build(pose), VE.DIRS[d]), { w: size, h: size, oy: size - foot, scale, shadow: pose.down ? 'cast' : 'blob', blob });
    VE.blit(out, f, c * size, r * size);
  } });
  return out;
};
VE.personSpec = o => { const R = VE.RACES[o.race || 'human'], hs = (R.h || 1) * (o.tall || 1), big = hs > 1.2 || hs > 1.08 && (['wizard', 'witch', 'bird', 'tophat', 'antlers', 'samurai', 'feathers'].includes(o.hat) || ['tall', 'antlers'].includes(o.horns) || o.ears === 'bunny') || o.item === 'flag' || ['wings', 'batwings'].includes(o.back) && hs > 1.02; return big ? { size: 128, blob: (R.h || 1) > 1.2 ? [22, 10] : [13 * (R.w || 1) * ({ slim: .92, strong: 1.06, heavy: 1.14 }[o.build] || 1), 6], foot: 26, scale: 1 } : { size: 96, blob: [13 * (R.w || 1) * ({ slim: .92, strong: 1.06, heavy: 1.14 }[o.build] || 1), 6], foot: 20, scale: 1 }; };
})();

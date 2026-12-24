// D&D 2024 (SRD 5.2.1) numbers. Pure functions: a character document in, totals out.
// Everything here can be overridden from the sheet, because house rules win.
const ABIL = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SKILLS = {Acrobatics: 1, 'Animal Handling': 4, Arcana: 3, Athletics: 0, Deception: 5, History: 3, Insight: 4, Intimidation: 5, Investigation: 3, Medicine: 4, Nature: 3, Perception: 4, Performance: 5, Persuasion: 5, Religion: 3, 'Sleight of Hand': 1, Stealth: 1, Survival: 4};
// hit die, saving throws, casting type, casting ability
const CLASSES = {
  Barbarian: [12, [0, 2], 'none', 4], Bard: [8, [1, 5], 'full', 5], Cleric: [8, [4, 5], 'full', 4], Druid: [8, [3, 4], 'full', 4],
  Fighter: [10, [0, 2], 'none', 3], Monk: [8, [0, 1], 'none', 4], Paladin: [10, [4, 5], 'half', 5], Ranger: [10, [0, 1], 'half', 4],
  Rogue: [8, [1, 3], 'none', 3], Sorcerer: [6, [2, 5], 'full', 5], Warlock: [8, [4, 5], 'pact', 5], Wizard: [6, [3, 4], 'full', 3]
};
const SPECIES = ['Human', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Goliath', 'Halfling', 'Orc', 'Tiefling', 'Arhto-Keim'];
const SLOTS = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
// base, highest Dexterity bonus (null = no limit), extra ability that is added
const ARMOR = {
  'No armor': [10, null], 'Padded': [11, null], 'Leather': [11, null], 'Studded leather': [12, null], 'Hide': [12, 2], 'Chain shirt': [13, 2], 'Scale mail': [14, 2], 'Breastplate': [14, 2], 'Half plate': [15, 2],
  'Ring mail': [14, 0], 'Chain mail': [16, 0], 'Splint': [17, 0], 'Plate': [18, 0], 'Unarmored Defense (Barbarian)': [10, null, 2], 'Unarmored Defense (Monk)': [10, null, 4], 'Mage Armor': [13, null]
};
const CR_XP = {0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000};
const crText = c => ({0.125: '1/8', 0.25: '1/4', 0.5: '1/2'})[c] ?? String(c ?? 0);
const crBonus = c => Math.max(2, 2 + Math.floor((Math.ceil(c || 0) - 1) / 4));
const CONDITIONS = {
  Blinded: 'Can’t see. Attacks against you have Advantage; yours have Disadvantage.',
  Charmed: 'Can’t harm the charmer, who has Advantage when talking to you.',
  Deafened: 'Can’t hear, and fails checks that need hearing.',
  Frightened: 'Disadvantage on checks and attacks while the source is in sight. Can’t move closer to it.',
  Grappled: 'Speed 0. Disadvantage on attacks against anyone but the grappler.',
  Incapacitated: 'No actions, Bonus Actions or Reactions. Concentration ends. Can’t speak.',
  Invisible: 'Unseen. Advantage on your attacks and Disadvantage on attacks against you.',
  Paralyzed: 'Incapacitated, Speed 0, fails Strength and Dexterity saves. Hits from within 5 feet are critical.',
  Petrified: 'Turned to stone: Incapacitated, Speed 0, Resistance to all damage.',
  Poisoned: 'Disadvantage on attack rolls and ability checks.',
  Prone: 'Crawl, or spend half your Speed to stand. Disadvantage on your attacks; nearby attackers have Advantage.',
  Restrained: 'Speed 0. Your attacks and Dexterity saves have Disadvantage; attacks against you have Advantage.',
  Stunned: 'Incapacitated, fails Strength and Dexterity saves. Attacks against you have Advantage.',
  Unconscious: 'Incapacitated and Prone. Hits from within 5 feet are critical.'
};
// name, damage, type, '' strength / 'f' finesse / 'r' ranged, properties, mastery
const WEAPONS = [
["Battleaxe","1d8","Slashing","","Versatile","Topple"],
["Blowgun","1","Piercing","r","Ammunition, Loading","Vex"],
["Club","1d4","Bludgeoning","","Light","Slow"],
["Dagger","1d4","Piercing","f","Finesse, Light, Thrown","Nick"],
["Dart","1d4","Piercing","r","Finesse, Thrown","Vex"],
["Flail","1d8","Bludgeoning","","","Sap"],
["Glaive","1d10","Slashing","","Heavy, Reach, Two-Handed","Graze"],
["Greataxe","1d12","Slashing","","Heavy, Two-Handed","Cleave"],
["Greatclub","1d8","Bludgeoning","","Two-Handed","Push"],
["Greatsword","2d6","Slashing","","Heavy, Two-Handed","Graze"],
["Halberd","1d10","Slashing","","Heavy, Reach, Two-Handed","Cleave"],
["Hand Crossbow","1d6","Piercing","r","Ammunition, Light, Loading","Vex"],
["Handaxe","1d6","Slashing","","Light, Thrown","Vex"],
["Heavy Crossbow","1d10","Piercing","r","Ammunition, Heavy, Loading, Two-Handed","Push"],
["Javelin","1d6","Piercing","","Thrown","Slow"],
["Lance","1d10","Piercing","","Heavy, Reach, Two-Handed","Topple"],
["Light Crossbow","1d8","Piercing","r","Ammunition, Loading, Two-Handed","Slow"],
["Light Hammer","1d4","Bludgeoning","","Light, Thrown","Nick"],
["Longbow","1d8","Piercing","r","Ammunition, Heavy, Two-Handed","Slow"],
["Longsword","1d8","Slashing","","Versatile","Sap"],
["Mace","1d6","Bludgeoning","","","Sap"],
["Maul","2d6","Bludgeoning","","Heavy, Two-Handed","Topple"],
["Morningstar","1d8","Piercing","","","Sap"],
["Musket","1d12","Piercing","r","Ammunition, Loading, Two-Handed","Slow"],
["Pike","1d10","Piercing","","Heavy, Reach, Two-Handed","Push"],
["Pistol","1d10","Piercing","r","Ammunition, Loading","Vex"],
["Quarterstaff","1d6","Bludgeoning","","Versatile","Topple"],
["Rapier","1d8","Piercing","f","Finesse","Vex"],
["Scimitar","1d6","Slashing","f","Finesse, Light","Nick"],
["Shortbow","1d6","Piercing","r","Ammunition, Two-Handed","Vex"],
["Shortsword","1d6","Piercing","f","Finesse, Light","Vex"],
["Sickle","1d4","Slashing","","Light","Nick"],
["Sling","1d4","Piercing","r","Ammunition","Slow"],
["Spear","1d6","Piercing","","Thrown, Versatile","Sap"],
["Trident","1d6","Piercing","","Thrown, Versatile","Topple"],
["Warhammer","1d8","Bludgeoning","","Versatile","Push"],
["War Pick","1d8","Piercing","","Versatile","Sap"],
["Whip","1d4","Slashing","f","Finesse, Reach","Slow"]
];
const num = (v, d = 0) => v === '' || v == null || isNaN(+v) ? d : +v;
const mod = s => Math.floor((num(s, 10) - 10) / 2);
const sign = n => (n < 0 ? '−' : '+') + Math.abs(n);
const profBonus = lv => 2 + Math.floor((Math.max(1, lv) - 1) / 4);
const casterOf = c => c.cast || CLASSES[c.name]?.[2] || 'none';

function calcPC(c) {
  const cls = (c.classes || []).filter(k => k.name || k.lv), level = Math.min(20, cls.reduce((a, k) => a + num(k.lv, 1), 0)) || 1;
  const m = AB.map((_, i) => mod(c.ab?.[i])), pb = num(c.over?.pb, null) ?? profBonus(level), ex = num(c.exhaustion), down = ex * 2;
  const saveProf = c.saves || CLASSES[cls[0]?.name]?.[1] || [];
  const saves = m.map((x, i) => x + (saveProf.includes(i) ? pb : 0) + num(c.saveBonus));
  const skills = {};
  for (const [k, a] of Object.entries(SKILLS)) skills[k] = m[a] + pb * num(c.skills?.[k]);
  let hp = 0;
  cls.forEach((k, i) => {
    const d = num(k.hd, CLASSES[k.name]?.[0] || 8), lv = num(k.lv, 1), avg = d / 2 + 1;
    hp += (i ? 0 : d - avg) + avg * lv + m[2] * lv;
  });
  hp = Math.max(level, hp + num(c.hpBonus));
  const ar = ARMOR[c.armor] || ARMOR['No armor'];
  const ac = ar[0] + (ar[1] == null ? m[1] : Math.min(ar[1], ar[1] ? m[1] : 0)) + (ar[2] ? m[ar[2]] : 0) + (c.shield ? 2 : 0) + num(c.acBonus);
  // spell slots: whole caster classes count fully, half casters count half, rounded up
  const cl = cls.reduce((a, k) => a + ({full: num(k.lv, 1), half: Math.ceil(num(k.lv, 1) / 2)}[casterOf(k)] || 0), 0);
  const pl = cls.reduce((a, k) => a + (casterOf(k) == 'pact' ? num(k.lv, 1) : 0), 0);
  const slots = SLOTS[Math.min(20, cl)] || [];
  const pact = pl ? {n: pl == 1 ? 1 : pl < 11 ? 2 : pl < 17 ? 3 : 4, lv: Math.min(5, Math.ceil(pl / 2))} : null;
  const cast = cls.filter(k => casterOf(k) != 'none').map(k => {
    const a = num(k.ab, CLASSES[k.name]?.[3] ?? 3);
    return {name: k.name, ab: a, dc: 8 + pb + m[a], atk: pb + m[a]};
  });
  const o = c.over || {}, ov = (k, v) => o[k] === '' || o[k] == null ? v : num(o[k]);
  const dice = {};
  cls.forEach(k => { const d = num(k.hd, CLASSES[k.name]?.[0] || 8); dice[d] = (dice[d] || 0) + num(k.lv, 1); });
  return {level, m, pb, saves, saveProf, skills, hp: ov('hp', hp), ac: ov('ac', ac), init: ov('init', m[1] + num(c.initBonus)),
    speed: Math.max(0, ov('speed', num(c.speed, 30)) - ex * 5), passive: 10 + skills.Perception, down, slots, pact, cast, dice, carry: num(c.ab?.[0], 10) * 15,
    magic: !!c.magic, classText: cls.map(k => `${k.name || 'Class'} ${num(k.lv, 1)}`).join(', ') || 'No class yet'};
}
function calcAttack(c, k, a) {
  let ab = a.ab;
  if (ab === '' || ab == null) ab = a.kind == 'r' ? 1 : a.kind == 'f' ? (k.m[1] > k.m[0] ? 1 : 0) : 0;
  const x = k.m[num(ab)];
  return {hit: x + (a.prof === false ? 0 : k.pb) + num(a.bonus), dmg: joinDice(a.dmg || '1', x + num(a.bonus))};
}
const joinDice = (d, n) => n ? `${d} ${n < 0 ? '-' : '+'} ${Math.abs(n)}` : String(d);
function calcNPC(c) {
  const m = AB.map((_, i) => mod(c.ab?.[i])), pb = crBonus(num(c.cr));
  const saves = m.map((x, i) => num(c.sv?.[AB[i]], x));
  return {m, pb, saves, hp: num(c.hpMax, 4), ac: num(c.ac, 10), init: num(c.init, m[1]), speed: c.speedText || '30 ft.', passive: 10 + num(c.sk?.Perception, m[4]), xp: CR_XP[num(c.cr)] ?? 0};
}
// "2d6 + 3" → {total, parts}. rng returns 0..1
function rollDice(expr, rng = Math.random) {
  const s = String(expr).replace(/−/g, '-').replace(/\s/g, '').toLowerCase();
  if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s)) return null;
  let total = 0, count = 0, mod = 0; const parts = [], dice = [];
  for (const [, sg, t] of s.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const k = sg == '-' ? -1 : 1;
    if (t.includes('d')) {
      const [n, d] = t.split('d').map(Number), q = n || 1;
      if (!d || (count += q) > 200) return null;
      const r = Array.from({length: q}, () => 1 + Math.floor(rng() * d));
      total += k * r.reduce((a, b) => a + b, 0); for (const v of r) dice.push([d, v, k < 0 ? 1 : 0]); parts.push((k < 0 ? '−' : '') + '[' + r.join(', ') + ']');
    } else { total += k * +t; mod += k * +t; parts.push((k < 0 ? '−' : '+') + t); }
  }
  return {total, parts: parts.join(' '), dice, mod};
}
if (typeof module == 'object') module.exports = {calcPC, calcNPC, calcAttack, rollDice, mod, profBonus, crBonus, crText};

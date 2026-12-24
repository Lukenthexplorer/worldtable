// Everything the look designer offers. To add a choice: draw it in sprite-maker/sprite-people.js, then name it here.
// page > groups. A group: k = the setting, all = [value, name] pairs, at = how its little pictures are framed, c = colours that belong to it [setting, name, palette], when = only shown if this is true.
const LookParts = (() => {
  const P = {
    skin: ['#f7dcc4', '#f0c8a4', '#e0ac84', '#c98d62', '#a56c45', '#7d4e33', '#5a3826', '#3e2820', '#7d9a5a', '#5f8f7a', '#6f9fc8', '#8a7ac0', '#b0584c', '#d8a23c', '#9aa4ae', '#e8e6ee'],
    hair: ['#1d1a22', '#3a2620', '#5a3a24', '#8a5a34', '#b5602e', '#c8904a', '#e0c878', '#f0e6c8', '#c9c3bb', '#f4f2f0', '#a83a3a', '#d9608a', '#8a4ab0', '#3f62a8', '#4aa8d8', '#3f8f6a'],
    cloth: ['#f0ead8', '#c9b27a', '#d9a441', '#d07a2c', '#a83a3a', '#6a2434', '#8a3a6a', '#6a4a8a', '#3f4fa0', '#3f7fc0', '#2f7a8a', '#3f7060', '#4f6b42', '#6b4630', '#4a3428', '#8f9bad', '#4b4453', '#2a2632'],
    eye: ['#5a3a24', '#8a5a2a', '#3f7a4a', '#4aa05a', '#3a8ad0', '#7fb8d8', '#8a8f9c', '#7a4ab0', '#c23a34', '#d9a441'],
    glow: ['#7fe6ff', '#a4f060', '#ff9a4a', '#d48aff', '#ff5a4a', '#ffe27a']
  };
  const l = s => s.split(', ').map(x => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; });
  const PAGES = [
    ['body', 'Body', [
      {k: 'race', t: 'Kind', at: 'body', all: l('human:Human, elf:Elf, dwarf:Dwarf, halfling:Halfling, orc:Orc, gnome:Gnome, goliath:Goliath, tiefling:Tiefling, dragonborn:Dragonborn, keim:Arhto-Keim, goblin:Goblin, lizard:Lizard folk, skeleton:Skeleton, zombie:Zombie, ogre:Ogre, troll:Troll, child:Child'), c: [['skin', 'Skin', 'skin'], ['fur', 'Fur', 'hair', o => o.race == 'keim']]},
      {k: 'build', t: 'Build', at: 'body', all: l(':Average, slim:Slim, strong:Strong, heavy:Heavy')}, {k: 'form', t: 'Shape', at: 'body', all: l(':Even, broad:Broad shoulders, narrow:Narrow waist, round:Round belly')},
      {k: 'tall', t: 'Height', at: 'body', all: [[.88, 'Short'], [.94, 'A bit short'], ['', 'Average'], [1.06, 'A bit tall'], [1.12, 'Tall']]},
      {k: 'ears', t: 'Ears', at: 'head', all: l(':As their kind, round:Round, point:Pointed, long:Long, wide:Wide, droop:Drooping, cat:Cat, fox:Fox, bunny:Rabbit, none:None')},
      {k: 'horns', t: 'Horns', at: 'head', all: l(':As their kind, none:None, small:Small, curved:Curved, back:Swept back, ram:Ram, tall:Tall, bull:Bull, one:One, broken:One broken off, antlers:Antlers'), c: [['hornc', 'Horns', 'hair']]},
      {k: 'tails', t: 'Tail', at: 'side', all: l(':As their kind, none:None, devil:Pointed, cat:Cat, fox:Fox, lizard:Lizard, short:Short'), c: [['tailc', 'Tail', 'skin']]}
    ]],
    ['face', 'Face', [
      {k: 'eyek', t: 'Eyes', at: 'face', all: l(':Normal, wide:Wide, narrow:Narrow, sharp:Sharp, tired:Tired, closed:Closed'), c: [['iris', 'Eye color', 'eye'], ['iris2', 'One eye different', 'eye'], ['eyes', 'Glowing eyes', 'glow']]},
      {k: 'lashes', t: 'Eyelashes', at: 'face', all: [['', 'Plain'], [1, 'Long']]},
      {k: 'brow', t: 'Eyebrows', at: 'face', all: l(':Normal, thin:Thin, thick:Thick, angry:Angry, sad:Worried, raised:One raised, one:Joined, none:None'), c: [['browc', 'Eyebrows', 'hair']]},
      {k: 'mouth', t: 'Mouth', at: 'face', all: l(':Hidden, smile:Smile, grin:Grin, smirk:Smirk, flat:Straight, frown:Frown, lips:Full lips, open:Open, fangs:Fangs'), c: [['lipc', 'Lips', 'cloth']]},
      {k: 'nosek', t: 'Nose', at: 'face', all: l(':Small, big:Big, long:Long, wide:Wide, red:Red')}, {k: 'freckles', t: 'Freckles', at: 'face', all: [['', 'None'], [1, 'Freckles']]}, {k: 'blush', t: 'Cheeks', at: 'face', all: [['', 'Plain'], [1, 'Rosy']]},
      {k: 'scars', t: 'Scars', at: 'face', all: l(':None, eye:Over the eye, cheek:Cheek, nose:Across the nose, mouth:Mouth, cross:Cross, claw:Claw marks, burn:Burn')},
      {k: 'tat', t: 'Tattoos and face paint', at: 'face', all: l(':None, stripes:Stripes, band:Band, eyes:Around the eyes, forehead:Forehead, chin:Chin, tears:Tears, dots:Dots, half:Half the face, spiral:Spiral'), c: [['tatc', 'Paint', 'cloth']]},
      {k: 'facek', t: 'Glasses and masks', at: 'face', all: l(':Nothing, glasses:Glasses, shades:Dark glasses, monocle:Monocle, patch:Eyepatch, patch2:Eyepatch on the other eye, goggles:Goggles, blindfold:Blindfold, domino:Thief’s mask, cloth:Cloth mask, veil:Face veil, half:Half mask, oni:Demon mask, skull:Bone mask'), c: [['facec', 'Glasses or mask', 'cloth']]},
      {k: 'earring', t: 'Earrings', at: 'face', all: l(':None, studs:Studs, one:Only one, hoops:Hoops, drops:Drops'), c: [['earc', 'Earrings', 'cloth']]}
    ]],
    ['hair', 'Hair', [
      {k: 'hair', t: 'Hair', at: 'head', all: l('none:None, short:Short, parted:Parted, slick:Combed back, spiky:Spiky, curly:Curly, afro:Afro, balding:Balding, bob:Bob, long:Long, wavy:Wavy, verylong:Very long, wild:Wild, ponytail:Ponytail, highpony:High ponytail, pigtails:Pigtails, bun:Bun, buns:Two buns, topknot:Topknot, braids:Two braids, sidebraid:Side braid, crownbraid:Braided crown, dreads:Dreadlocks, mohawk:Mohawk, sideshave:Shaved side'), c: [['hairc', 'Hair', 'hair'], ['streak', 'A streak in it', 'hair']]},
      {k: 'fringe', t: 'Over the forehead', at: 'head', when: o => o.hair && o.hair != 'none', all: l(':Nothing extra, straight:Straight, side:To the side, eye:Over one eye, curtain:Parted, lock:One lock')},
      {k: 'beard', t: 'Beard', at: 'head', all: l(':None, stubble:Stubble, moustache:Moustache, handlebar:Curled moustache, goatee:Goatee, chin:Chin beard, sideburns:Sideburns, short:Short, full:Full, long:Long, forked:Forked, braid:Braided'), c: [['beardc', 'Beard', 'hair']]}
    ]],
    ['clothes', 'Clothes', [
      {k: 'outfit', t: 'Clothes and armor', at: 'body', all: l('tunic:Tunic, shirt:Shirt, sleeveless:Sleeveless, vest:Vest, jacket:Jacket, wrap:Wrapped, doublet:Doublet, overalls:Overalls, apron:Apron, coat:Coat, coatlong:Long coat, poncho:Poncho, robe:Robe, cassock:Buttoned robe, dress:Dress, gown:Gown, furs:Furs, rags:Rags, loin:Bare chest, feather:Feathers, padded:Padded armor, leather:Leather armor, chain:Chain mail, scale:Scale mail, breast:Breastplate, tabard:Tabard, plate:Plate armor'), c: [['c1', 'Main color', 'cloth'], ['c2', 'Second color', 'cloth'], ['c3', 'Trousers or skirt', 'cloth']]},
      {k: 'pattern', t: 'Pattern', at: 'body', when: o => o.outfit != 'loin', all: l(':Plain, stripes:Stripes, bands:Bands, checks:Checks, dots:Dots, split:Two halves, hem:Edge, sash:Sash'), c: [['patc', 'Pattern', 'cloth']]},
      {k: 'sleeve', t: 'Sleeves', at: 'body', when: o => !['plate', 'loin'].includes(o.outfit), all: l(':Long, short:Short, none:None')},
      {k: 'legs', t: 'Legs', at: 'body', when: o => !['robe', 'dress', 'feather', 'coatlong', 'gown', 'cassock', 'plate'].includes(o.outfit), all: l(':Trousers, shorts:Shorts, skirt:Skirt, kilt:Kilt')},
      {k: 'bootk', t: 'Shoes', at: 'body', all: l(':Boots, low:Shoes, tall:Tall boots, fur:Fur boots, plated:Metal boots, sandals:Sandals, bare:Barefoot'), c: [['boots', 'Shoes', 'cloth']]},
      {k: 'handk', t: 'Hands', at: 'body', all: l(':Bare, gloves:Gloves, bracers:Bracers, wraps:Wraps, claws:Claws, glow:Glowing'), c: [['handc', 'Gloves', 'cloth']]}
    ]],
    ['extras', 'Extras', [
      {k: 'hat', t: 'On the head', at: 'head', all: l(':Nothing, band:Headband, bandana:Bandana, hood:Hood, scarfhead:Headscarf, veil:Veil, cap:Cap, beret:Beret, fur:Fur hat, straw:Straw hat, tricorn:Tricorn, tophat:Top hat, wizard:Wizard hat, witch:Witch hat, turban:Turban, circlet:Circlet, crown:Crown, bird:Feathered crown, feathers:Feathers, flowers:Flowers, laurel:Leaves, antlers:Antlers, helm:Helmet, fullhelm:Closed helmet, plume:Plumed helmet, winged:Winged helmet, horned:Horned helmet, samurai:Wide helmet, skullcap:Skull, wolf:Wolf skin, plague:Plague mask'), c: [['hatc', 'Hat', 'cloth'], ['hat2', 'Hat details', 'cloth']]},
      {k: 'neck', t: 'Around the neck', at: 'bust', all: l(':Nothing, scarf:Scarf, longscarf:Long scarf, bandana:Bandana, fur:Fur collar, ruff:Ruff, necklace:Necklace, amulet:Amulet, beads:Beads, chain:Gold chain'), c: [['neckc', 'Neck', 'cloth']]},
      {k: 'padk', t: 'Shoulders', at: 'bust', all: l(':Nothing, one:One plate, round:Plates, big:Big plates, layers:Layers, spikes:Spikes, fur:Fur, skull:Skulls'), c: [['pads', 'Shoulders', 'cloth']]},
      {k: 'belt', t: 'Belt', at: 'body', all: l(':Normal, wide:Wide, sash:Sash, rope:Rope, pouches:Pouches, chains:Chains, bandolier:Across the chest, none:None'), c: [['beltc', 'Belt', 'cloth']]},
      {k: 'capek', t: 'Cape', at: 'back', all: l(':None, full:Long, short:Short, half:Over one shoulder, torn:Torn, fur:Fur trimmed'), c: [['cape', 'Cape', 'cloth']]},
      {k: 'emblem', t: 'Your sign', tip: 'Shown on your chest, cape and shield.', at: 'body', all: l(':None, star:Star, sun:Sun, moon:Moon, cross:Cross, diamond:Diamond, heart:Heart, bolt:Lightning, flame:Flame, drop:Drop, tree:Tree, crown:Crown, eye:Eye, wing:Wings, arrow:Arrow, skull:Skull'), c: [['emblemc', 'Sign', 'cloth']]},
      {k: 'pet', t: 'A friend on your shoulder', at: 'bust', all: l(':Nobody, raven:Raven, owl:Owl, parrot:Parrot, cat:Cat, mouse:Mouse, snake:Snake, dragon:Tiny dragon'), c: [['petc', 'Animal', 'cloth']]}
    ]],
    ['weapons', 'Weapons', [
      {k: 'item', t: 'Right hand', at: 'swing', all: l(':Nothing, sword:Sword, greatsword:Greatsword, katana:Katana, rapier:Rapier, sabre:Sabre, scimitar:Scimitar, dagger:Dagger, axe:Axe, greataxe:Greataxe, hammer:Hammer, mace:Mace, flail:Flail, warpick:War pick, club:Club, spear:Spear, halberd:Halberd, trident:Trident, scythe:Scythe, whip:Whip, hook:Hook, bow:Bow, crossbow:Crossbow, musket:Musket, staff:Staff, royalstaff:Royal staff, wand:Wand, orb:Orb, book:Book, scroll:Scroll, potion:Potion, bomb:Bomb, torch:Torch, lantern:Lantern, lute:Lute, flute:Flute, fan:Fan, flag:Flag, flower:Flower, mug:Mug, key:Key, cane:Cane, pick:Pickaxe, wrench:Wrench')},
      {k: 'metal', t: 'Made of', at: 'swing', when: o => o.item || o.off || o.back, all: l(':Steel, black:Black steel, gold:Gold, bronze:Bronze, red:Red steel, green:Green steel, bone:Bone, ice:Ice, fire:Fire, poison:Poison, shadow:Shadow, holy:Light')},
      {k: 'shield', t: 'Shield', at: 'body', when: o => o.item != 'bow', all: l(':None, round:Round, kite:Pointed, tower:Tall'), c: [['sc', 'Shield', 'cloth'], ['sc2', 'Shield edge', 'cloth']]},
      {k: 'off', t: 'Left hand', at: 'body', when: o => !o.shield && o.item != 'bow', all: l(':Nothing, sword:Sword, dagger:Dagger, sabre:Sabre, katana:Katana, axe:Axe, hammer:Hammer, club:Club, hook:Hook, wand:Wand, orb:Orb, book:Book, potion:Potion, bomb:Bomb, torch:Torch, lantern:Lantern, mug:Mug, flower:Flower')},
      {k: 'back', t: 'On your back', at: 'back', all: l(':Nothing, pack:Backpack, bedroll:Bedroll, basket:Basket, quiver:Quiver, bow:Bow, sword:Sword, swords:Two swords, greatsword:Greatsword, axe:Axe, staff:Staff, shield:Shield, lute:Lute, wings:Feathered wings, batwings:Leather wings'), c: [['backc', 'Back', 'cloth']]}
    ]]
  ];
  const GROUPS = PAGES.flatMap(p => p[2]), COLOURS = GROUPS.flatMap(g => g.c || []), KEYS = new Map(GROUPS.map(g => [g.k, new Set(g.all.map(a => a[0]))]));
  // settings of the ready-made people that have no group of their own
  const OLD = {pads: 'c', cuffs: 'c', gloves: 'c', paint: 'c', itemc: 'c', offc: 'c', pack: 'c', scar: 'n', glasses: 'n', patch: 'n', itemglow: 'n', quiver: 'n'}, hex = v => typeof v == 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? (v.length == 4 ? '#' + [...v.slice(1)].map(c => c + c).join('') : v).toLowerCase() : '';
  // only known settings with known values come through, whoever made the sprite
  function clean(x) { const o = {}; if (!x || typeof x != 'object') return o; for (const [k, s] of KEYS) if (Object.hasOwn(x, k) && x[k] !== '' && s.has(x[k])) o[k] = x[k]; for (const [k] of COLOURS) if (Object.hasOwn(x, k) && hex(x[k])) o[k] = hex(x[k]); for (const k in OLD) if (Object.hasOwn(x, k)) { if (OLD[k] == 'c') { if (hex(x[k])) o[k] = hex(x[k]); } else if (x[k]) o[k] = 1; } return o; }
  // a ready-made person in the designer's own words, so every part of them can be changed
  function modern(x) { const o = {...x}, move = (a, f) => { if (o[a]) { f(o[a]); delete o[a]; } }; move('paint', v => { o.tat = 'stripes'; o.tatc = v; }); move('scar', () => o.scars = 'eye'); move('glasses', () => { o.facek = 'glasses'; o.facec = '#d9a441'; }); move('patch', () => o.facek = 'patch'); move('pack', v => { o.back = 'pack'; o.backc = v; }); move('quiver', () => o.back ||= 'quiver'); if (o.hat == 'mask') { o.facek = 'cloth'; o.facec = o.hatc || '#2a2632'; delete o.hat; delete o.hatc; } if (o.hat == 'goggles') { o.facek = 'goggles'; o.facec = o.hat2 || '#5fd4f4'; delete o.hat; delete o.hatc; delete o.hat2; } if (o.pads && !o.padk) o.padk = 'round'; if (o.cape && !o.capek) o.capek = 'full'; o.outfit ||= 'tunic'; o.race ||= 'human'; o.hair ||= 'none'; return clean(o); }
  // what the drawing code gets: colours that belong to nothing are left out
  function ready(o) { const r = {...o}; if (r.capek) r.cape ||= r.c2 || '#8c2f34'; else delete r.cape; if (r.padk) r.pads ||= '#8f9bad'; else delete r.pads; if (r.hair == 'none') delete r.hair; if (r.off && (r.shield || r.item == 'bow')) delete r.off; if (r.item == 'bow') delete r.shield; if (r.race == 'human') delete r.race; return r; }
  return {P, PAGES, GROUPS, COLOURS, clean, modern, ready, count: GROUPS.reduce((n, g) => n + g.all.length, 0)};
})();

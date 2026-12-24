// What a player may receive and change. The master gets everything; players only ever get what these functions return,
// so a secret that is not listed here never leaves the server.
import {seenBits, known, inside} from './grid.js';
import {calcPC} from '../../site/rules.js';
export const COLS = ['world', 'terrain', 'regions', 'places', 'groups', 'sessions', 'chars', 'events', 'locals', 'tokens', 'sprites', 'scenes'];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

// D: {collection: Map(id → document)}, who: {id, chars, group}
export function viewer(D, who) {
  const mine = new Set(who.chars), groups = new Set([...D.groups].filter(([id, g]) => id == who.group || (g.members || []).some(c => mine.has(c))).map(([id]) => id));
  const party = new Set([...mine, ...[...groups].flatMap(g => D.groups.get(g)?.members || [])]), maps = new Set([...D.tokens.values()].filter(t => party.has(t.char)).map(t => t.map)), bits = new Map();
  // made sprites go only to their owner and to those who can already see someone using them
  let used; const inUse = id => { if (!used) { used = new Set(); for (const c of ['chars', 'tokens']) for (const [k, o] of D[c]) { const d = pub[c](o, k); if (String(d?.sprite || '').startsWith('my:')) used.add(d.sprite.slice(3)); } } return used.has(id); };
  const seen = id => { if (!bits.has(id)) { const m = D.locals.get(id); bits.set(id, m && m.fog ? seenBits(m) : null); } return bits.get(id); };
  const pub = {
    world: o => ({...pick(o, ['name', 'w', 'h', 'cal1', 'cal2', 'offset', 'text', 'still']), ...(groups.has(o.play?.g) && o.play.on && o.play.turns ? {turns: turnsFor(o.play.turns)} : {}), ...(groups.has(o.play?.g) ? {play: {g: o.play.g, n: +o.play.n || 1, on: !!o.play.on, ...(o.play.on && o.play.rest ? {rest: true} : {}), ...(o.play.say ? {say: pick(o.play.say, ['id', 'text', 'by', 'sprite', 'about', 'score', 'hit', 'with', 'crit'])} : {}), ...(o.play.ask ? {ask: pick(o.play.ask, ['id', 'chars', 'what', 'label', 'why', 'about', 'adv'])} : {}), ...(o.play.acts?.some(a => mine.has(a.char)) ? {acts: o.play.acts.filter(a => mine.has(a.char))} : {})}} : {})}),
    terrain: o => o,
    scenes: () => null, // cutscenes are the master's alone; players get one only while it plays, from cutPack
    sprites: (o, id) => who.id == o.by ? {name: o.name || '', png: o.png, mine: true} : inUse(id) ? {name: '', png: o.png, mine: false} : null,
    regions: o => pick(o, ['name', 'sub', 'x', 'y', 'size', 'sea', 'text']),
    places: o => o.hidden ? null : pick(o, ['name', 'kind', 'x', 'y', 'region', 'text']),
    groups: (o, id) => groups.has(id) ? {...pick(o, ['name', 'color', 'x', 'y', 'leader', 'members', 'about']), npcs: (o.npcs || []).filter(n => D.chars.get(n.id) && !D.chars.get(n.id).unknown)} : null,
    sessions: o => groups.has(o.group) ? pick(o, ['group', 'n', 'title', 'date', 'when', 'place', 'summary', 'ending', 'x', 'y']) : null,
    events: o => o.hidden ? null : pick(o, ['year', 'title', 'text']),
    chars(o, id) {
      if (mine.has(id)) { const {secret, ...own} = o; return own; }
      if (o.kind != 'pc') return o.unknown ? null : {...pick(o, ['kind', 'name', 'role', 'sprite', 'story']), ...(o.home && D.places.get(o.home) && !D.places.get(o.home).hidden ? {home: o.home} : {}), card: true};
      // another player's character: enough to show them on the map, not their sheet
      return party.has(id) ? {...pick(o, ['kind', 'name', 'player', 'species', 'sprite', 'conds', 'hpNow', 'temp', 'exhaustion']), ...(o.magic && !o.magicKnown ? {} : {cls: calcPC(o).classText}), max: calcPC(o).hp, card: true} : null;
    },
    locals(o, id) {
      if (!maps.has(id)) return null; const b = seen(id), place = o.place && D.places.get(o.place), m = {...pick(o, ['name', 'w', 'h', 'light', 'weather', 'fog', 'text', 'start', 'fp', 'wp', 'floor', 'wall', 'seen', 'on', 'things', 'exits']), ...(b ? known(o, b) : {}), ...(place && !place.hidden ? {place: o.place} : {})}; m.on = (m.on || []).map(t => pick(t, ['id', 'x', 'y', 'open'])); if (b) delete m.start;
      m.things = (m.things || []).map(t => t.say ? pick(t, ['id', 'x', 'y', 'name', 'say']) : pick(t, ['id', 'x', 'y'])); m.exits = (m.exits || []).map(e => ({x: e.x, y: e.y, label: e.label || '', to: e.to ? 'x' : ''})); return m;
    },
    tokens(o) {
      if (!maps.has(o.map)) return null; if (party.has(o.char)) return o.hidden && !mine.has(o.char) ? null : pick(o, ['map', 'char', 'x', 'y', 'dir']);
      const m = D.locals.get(o.map), b = seen(o.map); if (o.hidden || !m || (b && !(inside(m, o.x, o.y) && b[o.y * m.w + o.x]))) return null;
      const c = o.char && D.chars.get(o.char); if (c?.kind == 'pc') return {...pick(o, ['map', 'x', 'y', 'dir']), sprite: String(c.sprite || '').replace(/^s:/, ''), name: c.name || ''};
      return {...pick(o, ['map', 'x', 'y', 'dir', 'walk']), conds: o.conds || [], sprite: c ? String(c.sprite || '').replace(/^s:/, '') : o.sprite, name: o.name || (c && !c.unknown ? c.name : ''), ...((c ? o.hp != null && o.hp <= 0 : o.down) ? {down: true} : {})};
    }
  };
  const turnsFor = t => { const list = []; let at = -1; (t.list || []).forEach((x, i) => { const k = D.tokens.get(x.id); if (!k || !pub.tokens(k)) return; if (i == t.at) at = list.length; list.push({id: x.id, ...(t.wait && x.n == null ? {wait: true} : {})}); }); return {list, at, round: +t.round || 1, wait: !!t.wait, calm: !!t.calm}; };
  return {mine, party, groups, maps, see: (col, id) => { const o = D[col].get(id); return o ? pub[col](o, id) : null; }};
}

// a real PNG of one of the two sheet sizes; anything larger could freeze the browsers of everyone who loads it
export function okSprite(d) {
  if (typeof d.png != 'string' || d.png.length > 200000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(d.png)) return false;
  let b; try { b = atob(d.png.slice(22, 66)); } catch { return false; } const n = i => ((b.charCodeAt(i) << 24) | (b.charCodeAt(i + 1) << 16) | (b.charCodeAt(i + 2) << 8) | b.charCodeAt(i + 3)) >>> 0;
  return b.startsWith('\x89PNG\r\n\x1a\n') && b.slice(12, 16) == 'IHDR' && (n(16) == 768 && n(20) == 384 || n(16) == 1024 && n(20) == 512);
}

/* ----- what a player may write to their own sheet ----- */
// Hit Points, Hit Dice and death saves are not here: the master changes them, or the server does after its own roll (hd and death in index.js)
const LISTS = {classes: 1, features: 1, items: 1, attacks: 1, spells: 1, custom: 1}, FLAT = {ab: 1, conds: 1, saves: 1}, MAPS = {skills: 1, coins: 1, over: 1, slotUsed: 1};
const TEXT = new Set(['name', 'player', 'species', 'background', 'align', 'story', 'notes', 'armor', 'langs', 'tools', 'sprite']), NUMBER = new Set(['speed', 'acBonus', 'exhaustion', 'hpBonus', 'saveBonus']), YES = new Set(['shield', 'insp']);
const small = v => v == null || typeof v == 'boolean' || (typeof v == 'number' && Number.isFinite(v)) || (typeof v == 'string' && v.length <= 20000);
const obj = v => v && typeof v == 'object' && !Array.isArray(v), okKey = k => /^[\w -]{1,40}$/.test(k) && k != '__proto__' && k != 'constructor' && k != 'prototype';
const flat = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => okKey(k) && small(v)).slice(0, 60));
// keeps only known fields of the right shape; the master's fields always come from the saved sheet
export function cleanSheet(input, old) {
  const out = {...old};
  for (const [k, v] of Object.entries(input)) {
    if (TEXT.has(k)) { if (v == null || (typeof v == 'string' && v.length <= 20000)) out[k] = v ?? ''; }
    else if (NUMBER.has(k)) { if (v == null || (typeof v == 'number' && Number.isFinite(v))) out[k] = v; }
    else if (YES.has(k)) out[k] = !!v;
    else if (Object.hasOwn(LISTS, k)) { if (Array.isArray(v)) out[k] = v.filter(obj).slice(0, 200).map(flat); }
    else if (Object.hasOwn(FLAT, k)) { if (v == null) out[k] = k == 'saves' ? null : []; else if (Array.isArray(v)) out[k] = v.filter(small).slice(0, 40); }
    else if (Object.hasOwn(MAPS, k)) { if (v == null) out[k] = {}; else if (obj(v)) out[k] = flat(v); }
  }
  return new TextEncoder().encode(JSON.stringify(out)).length > 300000 ? null : out;
}

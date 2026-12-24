// What a cutscene is made of, how long it lasts, and what the players get to see of it.
// The server uses cutPack and cutTimes too, so both sides agree and the master's notes never leave the server.
const CUT_SKY = {day: 'Day', dusk: 'Sunset', night: 'Night', storm: 'Dark storm'};
const CUT_WX = {'': 'The place’s own', none: 'Clear', 'fx-rain': 'Rain', 'fx-storm': 'Storm', 'fx-snow': 'Snow', 'fx-blizzard': 'Blizzard', 'fx-ash': 'Ash', 'fx-embers': 'Embers', 'fx-leaves': 'Falling leaves', 'fx-ether-motes': 'Ether motes', 'fx-fog': 'Fog', 'fx-mist-green': 'Green mist', 'fx-smog': 'Smog'};
const CUT_CAM = {still: 'Stay still', in: 'Move in slowly', out: 'Pull back slowly', left: 'Glide left', right: 'Glide right', talk: 'Close on who is speaking', first: 'Close on the first character'};
const CUT_IN = {here: 'Is already there', left: 'Walks in from the left', right: 'Walks in from the right', back: 'Comes from far away', sky: 'Comes down from the sky', rise: 'Rises from the ground', fade: 'Appears slowly', boom: 'Appears in a flash'};
const CUT_ACT = {stand: 'Stands', walk: 'Keeps walking', attack: 'Attacks', fly: 'Floats', shake: 'Trembles', fall: 'Falls at the end', down: 'Lies defeated'};
const CUT_OUT = {stay: 'Stays', left: 'Leaves to the left', right: 'Leaves to the right', sky: 'Flies away', fade: 'Fades away'};
const CUT_FACE = {d: 'The players', l: 'Left', r: 'Right', u: 'Away'};
const CUT_SIZE = {'0.7': 'Small', '1': 'Normal', '1.5': 'Large', '2': 'Huge', '3': 'Gigantic'};
const CUT_FX = {shake: 'The ground shakes', flash: 'Bright flash', lightning: 'Lightning strikes', roar: 'Roar', explosion: 'Explosion', ether: 'Ether explosion', arcane: 'Magic explosion', fire: 'Pillar of fire', burn: 'Fire on the ground', ice: 'Ice spikes', slash: 'Sword slash', claw: 'Claws', blood: 'Wound', heal: 'Healing light', bless: 'Blessing', shield: 'Magic shield', teleport: 'Teleport', dark: 'Darkness', smoke: 'Smoke', pulse: 'Heartbeat', alert: 'Exclamation mark', bell: 'Bell rings'};
const CUT_WHEN = {start: 'At the start', mid: 'In the middle', end: 'Near the end'};
const CUT_TRANS = {fade: 'Fade from black', cut: 'Straight away', white: 'Fade from white', iris: 'Opening circle', wipe: 'Sliding curtain'};
const CUT_MUSIC = {'': 'Same as before', off: 'Silence', calm: 'Calm', wonder: 'Wonder', road: 'On the road', mystery: 'Mystery', sad: 'Sad', tension: 'Tension', battle: 'Battle', horror: 'Horror', triumph: 'Triumph'};

// Times in milliseconds. lead: before the first line; lines: when each one starts and ends
function cutTimes(s) {
  const lead = (s.cast || []).some(c => c.in && c.in != 'here') ? 1700 : 700, lines = []; let t = lead;
  for (const l of s.lines || []) { const n = String(l.text || '').length; if (!n) { lines.push([t, t]); continue; } const d = 1300 + n * 62; lines.push([t, t + d]); t += d; }
  const least = s.set == 'worldmap' ? 6500 : s.title ? 4600 : 3600, leave = (s.cast || []).some(c => c.out && c.out != 'stay' || c.act == 'fall') ? 1500 : 0;
  return {lead, lines, talk: t, dur: Math.round(Math.min(120000, Math.max(least, t + 500 + leave, (+s.secs || 0) * 1000)))};
}
// starts: when each shot begins; holds: the moments where it waits for the master
function cutPlan(shots) { let at = 0; const starts = [], holds = []; for (const s of shots) { starts.push(at); at += cutTimes(s).dur; if (s.hold) holds.push(at - 60); } return {starts, holds, total: at}; }

// doc: the saved cutscene, look(collection, id): finds a document, gid: the group it plays for ('' is everyone).
// Only what is listed here is sent. Characters are sent as a picture and a name, never by their id.
// keep: only for the editor, to know which picture on the stage is which character
function cutPack(doc, look, gid, keep) {
  const S = (v, n = 400) => String(v ?? '').slice(0, n), N = (v, a, b, d) => v == null || v === '' || !Number.isFinite(+v) ? d : Math.min(b, Math.max(a, +v)), one = (v, of, d) => Object.hasOwn(of, v) ? v : d;
  const pngs = {}, pics = {}, group = look('groups', gid || doc.group), who = id => { const c = look('chars', id); if (!c) return null; const k = S(c.sprite, 80); if (k.startsWith('my:')) { const p = look('sprites', k.slice(3)); if (p?.png) pngs[k] = p.png; } return {k, n: c.unknown ? '???' : S(c.name, 60)}; };
  const spot = v => { if (v == 'g') return group ? {x: N(group.x, 0, 9999, 0), y: N(group.y, 0, 9999, 0)} : null; const p = v && look('places', v); return p ? {x: N(p.x, 0, 9999, 0), y: N(p.y, 0, 9999, 0)} : null; };
  const shots = (doc.shots || []).slice(0, 40).map(s => {
    const cast = [], ids = {};
    for (const c of (s.cast || []).slice(0, 24)) {
      const base = {x: N(c.x, -20, 120, 50), y: N(c.y, 0, 1, .55), f: one(c.f, CUT_FACE, 'd'), z: N(c.z, .3, 4, 1), in: one(c.in, CUT_IN, 'here'), act: one(c.act, CUT_ACT, 'stand'), out: one(c.out, CUT_OUT, 'stay'), ...(keep ? {id: c.id} : {})}, ref = S(c.ref, 60);
      if (ref == 'g') { const all = (group?.members || []).map(who).filter(Boolean), gap = Math.min(15, 62 / Math.max(1, all.length)) * base.z; ids[c.id] = cast.length; all.forEach((p, i) => cast.push({...base, ...p, x: base.x + (i - (all.length - 1) / 2) * gap, y: Math.min(1, base.y + (i % 2 ? .1 : 0))})); continue; }
      const p = ref.startsWith('c:') ? who(ref.slice(2)) : {k: ref, n: ''}; if (!p) continue; ids[c.id] = cast.length; cast.push({...base, ...p, n: S(c.n, 60) || p.n});
    }
    if (s.set == 'pic' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(doc.pics?.[s.pic])) pics[s.pic] = doc.pics[s.pic];
    return {
      set: S(s.set, 30) || 'black', sky: one(s.sky, CUT_SKY, 'day'), wx: one(s.wx, CUT_WX, ''), cam: one(s.cam, CUT_CAM, 'still'), trans: one(s.trans, CUT_TRANS, 'fade'), mus: one(s.mus, CUT_MUSIC, ''), title: S(s.title, 120), sub: S(s.sub, 200), secs: N(s.secs, 0, 120, 0), hold: !!s.hold, cast,
      lines: (s.lines || []).slice(0, 20).filter(l => String(l.text || '').trim()).map(l => { const i = ids[l.who]; return {w: i ?? -1, n: i == null || (s.cast || []).find(c => c.id == l.who)?.ref == 'g' ? S(l.n, 60) : cast[i]?.n || '', text: S(l.text, 600), loud: !!l.loud}; }),
      fx: (s.fx || []).slice(0, 6).filter(f => Object.hasOwn(CUT_FX, f.k)).map(f => ({k: f.k, w: ids[f.on] ?? -1, at: one(f.at, CUT_WHEN, 'mid')})),
      ...(s.set == 'pic' ? {pic: S(s.pic, 40)} : {}), ...(s.set == 'worldmap' ? {a: spot(s.a), b: spot(s.b)} : {})
    };
  });
  return {shots, pngs, pics};
}
if (typeof module == 'object') module.exports = {cutTimes, cutPlan, cutPack};

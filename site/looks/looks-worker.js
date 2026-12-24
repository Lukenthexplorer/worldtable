// Draws people away from the page, so the screen never stutters. One message in: {n, o, dir, col, fast} for a picture of the sprite, or {n, o, face} for a portrait. One out: {n, size, foot, tall, data}.
importScripts('../sprite-maker/sprite-core.js', '../sprite-maker/sprite-people.js', 'roster.js');
onmessage = e => {
  const {n, o, dir, col, roster, face, fast} = e.data;
  if (roster) return postMessage({n, roster: VE.PEOPLE.map(p => [p.id, p.o, p.group])});
  try {
    const R = VE.RACES[o.race] || {}, tall = (R.h || 1) * (o.tall || 1);
    if (face) { // head and shoulders, turned a little, seen from eye level
      const z = face, a = -.32, tilt = .16, scale = z / 44 / Math.sqrt(tall), f = VE.render(VE.turn(VE.person({...o, fine: 1}, {face: a}), a), {w: z, h: z, ox: z / 2, oy: z * .54 + 47 * tall * Math.sqrt(1 - tilt * tilt) * scale, scale, tilt, shadow: null, ss: 2});
      return postMessage({n, size: z, foot: 0, tall, data: f.data.buffer}, [f.data.buffer]);
    }
    const s = VE.personSpec(o), pose = {...VE.POSES[col], face: VE.DIRS[dir]};
    const f = VE.render(VE.turn(VE.person(o, pose), VE.DIRS[dir]), {w: s.size, h: s.size, oy: s.size - s.foot, scale: 1, shadow: pose.down ? 'cast' : 'blob', blob: s.blob, ...(fast ? {ss: 2} : {})});
    postMessage({n, size: s.size, foot: s.foot, tall, data: f.data.buffer}, [f.data.buffer]);
  } catch (err) { postMessage({n, bad: String(err)}); }
};

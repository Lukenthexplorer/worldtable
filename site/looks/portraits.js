// Portraits: head and shoulders of anyone whose sprite is made of parts, on sheets and when they speak. Drawn from the look itself, so nothing is saved or sent.
// A sprite made from a picture has no parts, and an animal has none either: those keep their sprite.
const Portraits = (() => {
  const Z = 176, made = new Map(), MOOD = {down: {eyek: 'closed', mouth: 'flat', brow: 'sad'}, hurt: {eyek: 'tired', mouth: 'frown', brow: 'sad'}, loud: {mouth: 'open', brow: 'angry'}, ask: {brow: 'raised'}, happy: {mouth: 'smile'}, sad: {mouth: 'frown', brow: 'sad'}};
  const src = key => key.startsWith('my:') ? get('sprites', key.slice(3))?.png : spriteOf(key)?.k == 'person' ? key : null;
  function draw(c, p) { c.width = c.height = Z; c.getContext('2d').drawImage(p, 0, 0); c.classList.add('drawn'); }
  // the canvas may belong to a page that is gone by the time the picture is ready; then only the memory keeps it
  function paint(c) {
    const key = c.dataset.sp || '', mood = c.dataset.mood || '', png = src(key), id = key + '|' + mood; c.classList.remove('drawn'); if (!png) return; let e = made.get(id);
    if (!e || e.png != png) { if (made.size > 80) made.delete(made.keys().next().value); e = {png}; made.set(id, e); e.wait = Looks.recipe(key).then(o => o && Object.keys(o).length ? Looks.face({mouth: 'flat', ...o, ...MOOD[mood]}, Z) : null).then(p => { e.pic = p; }).catch(() => { made.delete(id); }); }
    if (e.pic) return draw(c, e.pic); e.wait.then(() => { if (e.pic && c.isConnected && c.dataset.sp == key && (c.dataset.mood || '') == mood) draw(c, e.pic); });
  }
  // how someone says it, read from their own words
  const tone = t => /\b(ha ?ha|laugh|smil|grin|welcome|thank)/i.test(t) ? 'happy' : /!/.test(t) ? 'loud' : /\?/.test(t) ? 'ask' : /…|\b(sorry|afraid|please|cry|sob|dead|lost)/i.test(t) ? 'sad' : '';
  const health = c => { if (c.kind != 'pc') return ''; const max = c.card ? c.max : calcPC(c).hp, hp = curHp(c, max); return hp <= 0 ? 'down' : hp < max / 2 ? 'hurt' : ''; };
  const head = sheetHead; sheetHead = function (c) { return new Safe(String(head.apply(this, arguments)).replace('class="sp lg"', `class="sp lg face" data-mood="${health(c)}"`)); };
  const paintAll = paintSprites; paintSprites = function (root) {
    paintAll.apply(this, arguments);
    for (const c of root.querySelectorAll('.voice canvas[data-sp]')) { c.classList.add('face'); const w = c.closest('.parch')?.querySelector('.prose'); if (w) c.dataset.mood = tone(w.textContent); }
    for (const c of root.querySelectorAll('.gmeet canvas[data-sp]')) c.classList.add('face');
    for (const c of root.querySelectorAll('canvas.face[data-sp]')) paint(c);
  };
  return {paint, tone};
})();

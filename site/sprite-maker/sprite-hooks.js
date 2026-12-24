// Joins the sprite maker to the app. Loaded after app.js. The maker itself only loads when its page opens.
const Maker = {
  files: ['sprite-core.js', 'sprite-people.js', 'sprite-read.js', 'sprite-pixel.js', 'sprite-maker.js'], el: null, char: '', was: '',
  // A saved sprite as a record like the sprite pack's. The frame size comes from the PNG's own header.
  record(doc) {
    let w = 768; try { const b = atob(String(doc.png).slice(22, 54)); w = b.charCodeAt(18) * 256 + b.charCodeAt(19); } catch { } const z = w == 1024 ? 128 : 96;
    return {id: 'my:' + doc.id, name: doc.name || 'Sprite', k: 'person', cat: 'Made from pictures', sheet: doc.png, x: 0, y: 0, w: z, h: z, c: 8, r: 4, ax: z / 2, ay: z == 128 ? 102 : 76, bb: z == 128 ? [26, 16, 102, 110] : [22, 18, 74, 82]};
  },
  sync() { for (const k of [...PACK.by.keys()]) if (String(k).startsWith('my:') && !get('sprites', k.slice(3))) PACK.by.delete(k); for (const d of all('sprites')) if (/^data:image\/png;base64,/.test(d.png)) PACK.by.set('my:' + d.id, this.record(d)); if (this.el) SpriteMaker.refresh(); map.dirty = lmap.dirty = true; clearTimeout(this.t); this.t = setTimeout(() => paintSprites(document), 40); },
  mine() { return [...PACK.by.values()].filter(s => String(s.id).startsWith('my:')); },
  chars() { return all('chars').filter(c => isPlayer() ? isMine(c.id) : !(ui.safe && c.unknown)).sort((a, b) => b.kind.localeCompare(a.kind) || byName(a, b)); },
  use(id, char) { if (!ch(char)) return; setDoc('chars', char, {sprite: 'my:' + id}); toast(`${ch(char).name || 'The character'} has a new sprite.`, 1); },
  // called whenever the page is drawn; shows or hides the maker
  async draw(on) {
    const box = $('#maker'); if (box) box.hidden = !on; if (!on || this.loading) return; if (this.el) { if (this.char) { SpriteMaker.start(this.char); this.char = ''; } return; }
    this.loading = true; const root = box || Object.assign(document.createElement('div'), {id: 'maker', className: 'mk'}); if (!box) $('#page').after(root); root.innerHTML = '<p class="empty">Opening the sprite maker…</p>';
    try { for (const f of this.files) if (!this.got?.includes(f)) { await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), {src: 'sprite-maker/' + f, onload: ok, onerror: no}))); (this.got ||= []).push(f); }
      SpriteMaker.mount(root, {chars: () => this.chars(), sprites: () => all('sprites'), use: (id, c) => this.use(id, c), remove: id => { const s = get('sprites', id); S.commit([{col: 'sprites', id, doc: null}]); toast(`Deleted ${s?.name || 'the sprite'}.`, 1); },
        save: ({name, png, char}) => { if (S.state != 'ready') throw Object.assign(Error(), {say: 'The saved world isn’t open, so this can’t be saved right now.'}); if (isPlayer() && all('sprites').filter(s => s.mine).length >= 12) throw Object.assign(Error(), {say: 'You already have 12 sprites. Delete one below, then save again.'}); const id = newId(); S.commit([{col: 'sprites', id, doc: {name, png, ...(isPlayer() ? {mine: true} : {})}}, ...(char && ch(char) ? [{col: 'chars', id: char, doc: {...ch(char), sprite: 'my:' + id}}] : [])]); }});
      this.el = root; SpriteMaker.start(this.char); this.char = '';
    } catch (e) { console.warn(e); root.innerHTML = '<p class="empty">The sprite maker didn’t load. Check your connection and open this page again.</p>'; } this.loading = false;
  }
};
S.listeners.push(col => { if (col == 'sprites') Maker.sync(); else if (col == 'chars' && Maker.el) SpriteMaker.refresh(); });
A.maker = id => { Maker.char = id || ''; go('sprites'); };

// A character from a filled-in sheet: the master picks the PDF, looks over what was read, and saves it.
// The PDF is read here in the browser and never sent anywhere.
const Sheets = {
  now: null, turn: 0,
  open() { this.now = null; this.turn++; this.draw(); const d = $('#dlg'); if (!d.open) d.showModal(); },
  frame: (title, body) => html`<div class="dh"><h2>${title}</h2>${btn('closeDlg', '', '✕', 'x', new Safe('aria-label="Close"'))}</div><div class="shimp">${body}</div>`,
  draw(say = '', err = '') {
    $('#dlg').innerHTML = this.frame('Character from a sheet', say ? html`<p class="big" role="status">${say}…</p>` : html`<div class="bdrop"><label><b>Drop the character sheet here</b><span class="btnlike">Choose the PDF</span><input type="file" id="sheetfile" accept="application/pdf,.pdf"></label>${err ? html`<p class="berr" role="alert">${err}</p>` : ''}</div>
      <p class="tip">Works best with the official D&amp;D sheet, filled in on a computer or printed to PDF, in English or Portuguese. Photos and scans of paper can’t be read. You check everything before it is saved.</p>`);
  },
  async pdf() { return Books.pdf ||= await import('./pdf.min.mjs').catch(() => { throw {say: 'The reader didn’t load. Check your connection and try again.'}; }); },
  async take(file) {
    if (!file) return; const turn = ++this.turn; let task; this.draw('Reading the sheet');
    try {
      if (!/\.pdf$/i.test(file.name) && file.type != 'application/pdf') throw {say: 'That file isn’t a PDF.'}; if (file.size > 60e6) throw {say: 'That PDF is over 60 MB, which is too big for a character sheet.'};
      if (typeof SheetRead == 'undefined') await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), {src: 'books/sheet-read.js', onload: ok, onerror: () => no({say: 'The reader didn’t load. Check your connection and try again.'})})));
      const P = await this.pdf(); P.GlobalWorkerOptions.workerSrc = new URL('books/pdf.worker.min.mjs', document.baseURI).href; task = P.getDocument({data: new Uint8Array(await file.arrayBuffer()), verbosity: 0, disableFontFace: true, enableXfa: false, isEvalSupported: false});
      const doc = await task.promise.catch(e => { throw {say: e?.name == 'PasswordException' ? 'This PDF is locked with a password. Save an unlocked copy and try that.' : 'This file is damaged or isn’t really a PDF.'}; }); if (doc.numPages > 20) throw {say: 'This PDF has more than 20 pages, so it doesn’t look like a character sheet. Rulebooks go in Master tools, Rulebooks.'};
      const pages = []; for (let p = 1; p <= doc.numPages; p++) pages.push(await this.page(await doc.getPage(p)));
      const got = SheetRead.read(pages); if (got.found < 3) throw {say: got.letters < 40 && !got.filled ? 'This sheet is a picture, so there are no words to read. Fill in a PDF sheet on a computer and try that.' : got.how != 'words' ? 'I couldn’t find a filled-in character in this PDF. If it was filled in, print it to PDF and try that copy.' : 'I couldn’t make sense of this sheet. If it’s a character sheet, fill in the official D&D one and try that.'};
      const spells = await this.spells(), {doc: c, check} = SheetRead.build(got.o, {calcPC, calcAttack, WEAPONS, ARMOR, CLASSES}, spells); if (turn != this.turn || !$('#dlg').open) return; this.now = {c, check, file: file.name}; this.review();
    } catch (e) { if (e?.say == null) console.warn(e); if (turn == this.turn && $('#dlg').open) this.draw('', e?.say ?? 'Something went wrong while reading this sheet. Nothing was saved.'); } finally { task?.destroy(); }
  },
  async page(g) {
    const v = g.getViewport({scale: 1}), text = [], fields = []; for (const i of (await g.getTextContent()).items) if (i.str?.trim()) { const [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]); text.push({t: i.str, x, y, w: i.width, s: Math.hypot(i.transform[2], i.transform[3])}); }
    for (const a of await g.getAnnotations()) { const r = [...v.convertToViewportPoint(a.rect[0], a.rect[3]), ...v.convertToViewportPoint(a.rect[2], a.rect[1])]; if (a.subtype == 'Widget' && a.fieldName) { const cb = !!(a.checkBox || a.radioButton); fields.push({n: a.fieldName, cb, on: cb && !!a.fieldValue && a.fieldValue != 'Off' && (a.checkBox || a.fieldValue == a.buttonValue), v: cb ? '' : [a.fieldValue ?? ''].flat().join(', ').slice(0, 20000), r}); } else if (a.subtype == 'FreeText' && a.contentsObj?.str) fields.push({n: '', cb: false, v: a.contentsObj.str.slice(0, 20000), r}); }
    return {fields: fields.slice(0, 3000), text: text.slice(0, 20000), w: v.width, h: v.height};
  },
  async spells() { const all = []; try { all.push(...(srdCache.spell ||= await (await fetch('srd-spells.json')).json())); } catch { } try { all.push(...await Books.every('spell')); } catch { } return all; },
  review() {
    const {c, check} = this.now, k = calcPC(c), box = (id, l, v, t = 'text', list = '') => html`<label class="fld"><span>${l}</span><input id="sh-${id}" type="${t}" value="${v ?? ''}" ${list ? new Safe(`list="${list}"`) : ''} ${t == 'number' ? new Safe('inputmode="numeric"') : new Safe('maxlength="80"')}></label>`;
    const folk = [...(S.folk || [])].sort(byName), who = folk.find(p => c.player && SheetRead.plain(p.name) == SheetRead.plain(c.player)), part = (l, n, body) => n ? html`<details><summary>${l} <small>${n}</small></summary>${body}</details>` : '', names = l => html`<p>${l.join(', ')}</p>`;
    $('#dlg').innerHTML = this.frame('Check the character', html`${check.length ? html`<div class="shchk"><h3>Look at these</h3><ul>${check.slice(0, 14).map(x => html`<li>${x}</li>`)}</ul>${check.length > 14 ? html`<p>And ${check.length - 14} more small differences.</p>` : ''}</div>` : html`<p class="tip">Everything on the sheet adds up.</p>`}
      ${box('name', 'Name', c.name)}<div class="grid2">${c.classes.map((x, i) => html`${box('cls' + i, i ? 'Another class' : 'Class', x.name, 'text', 'dl-class')}${box('lv' + i, 'Level', x.lv, 'number')}`)}${box('species', 'Species', c.species, 'text', 'dl-species')}${box('background', 'Background', c.background)}</div>
      <div class="grid6">${ABIL.map((a, i) => box('ab' + i, a, c.ab[i], 'number'))}</div><div class="grid6">${box('ac', 'Armor Class', k.ac, 'number')}${box('hp', 'Hit Points', k.hp, 'number')}${box('speed', 'Speed', k.speed, 'number')}</div>
      ${part('Skills', Object.keys(c.skills || {}).length, names(Object.entries(c.skills || {}).map(([n, v]) => n + ' ' + sign(k.skills[n]) + (v > 1 ? ' (expert)' : ''))))}${part('Attacks', c.attacks?.length, html`<ul>${(c.attacks || []).map(a => { const x = calcAttack(c, k, a); return html`<li>${a.name}: ${sign(x.hit)} to hit, ${x.dmg} ${a.type}</li>`; })}</ul>`)}${part('Spells', c.spells?.length, names((c.spells || []).map(s => s.name + (num(s.lv) ? ` (level ${s.lv})` : ' (cantrip)'))))}${part('Features', c.features?.length, names((c.features || []).map(f => f.name)))}${part('Carried', c.items?.length, names((c.items || []).map(i => i.name + (i.qty > 1 ? ' × ' + i.qty : ''))))}${part('Story', c.story ? 1 : 0, paras(c.story))}
      ${c.spells ? html`<label class="chk"><input type="checkbox" id="sh-magic" checked><span>This character can use magic. The other players won’t be told.</span></label>` : ''}
      ${folk.length ? html`<label class="fld"><span>Whose character is this?</span><select id="sh-who"><option value="">Nobody yet</option>${folk.map(p => html`<option value="${p.id}" ${p == who ? new Safe('selected') : ''}>${p.name || 'Unnamed player'}</option>`)}</select></label>` : ''}
      <div class="row">${btn('sheetSave', '', 'Save the character', 'main')}${btn('sheetOpen', '', 'Choose another file')}</div>`); $('#dlg').scrollTop = 0;
  },
  save() {
    if (!this.now || isPlayer() || ui.safe) return; const c = structuredClone(this.now.c), val = id => $('#sh-' + id)?.value.trim() ?? '', whole = (id, lo, hi, d) => { const v = val(id); return v === '' || !Number.isFinite(+v) ? d : Math.min(hi, Math.max(lo, Math.round(+v))); }, was = calcPC(c);
    c.name = val('name'); if (!c.name) { toast('Give the character a name first.'); $('#sh-name').focus(); return; } c.species = val('species'); c.background = val('background'); c.classes.forEach((k, i) => { k.name = val('cls' + i); k.lv = whole('lv' + i, 1, 20, k.lv); }); c.ab = c.ab.map((a, i) => whole('ab' + i, 1, 30, a)); if (c.spells) c.magic = $('#sh-magic').checked;
    // numbers the master typed win; the rest is worked out by the site
    const o = {...c.over}, hp = whole('hp', 1, 9999, was.hp), ac = whole('ac', 1, 99, was.ac), sp = whole('speed', 0, 999, was.speed); delete o.hp; delete o.ac; c.over = o; if (sp != was.speed) { delete o.speed; c.speed = sp; } const k = calcPC(c); if (hp != k.hp) o.hp = hp; if (ac != k.ac) o.ac = ac; if (!Object.keys(o).length) delete c.over; if (c.hpNow >= hp) delete c.hpNow;
    const id = newId(), who = $('#sh-who')?.value, p = who && S.folk.find(p => p.id == who), g = p?.group && get('groups', p.group); S.commit([{col: 'chars', id, doc: {...c, ...(p ? {player: p.name} : {}), sprite: randomLook('pc')}}, ...(g ? [{col: 'groups', id: p.group, doc: {...g, members: [...(g.members || []), id]}}] : [])]); if (p) S.db.person({id: who, chars: [...(p.chars || []), id]});
    this.now = null; $('#dlg').close(); go('c-' + id); toast(p ? `Saved ${c.name} for ${p.name}.` : `Saved ${c.name}.`);
  }
};
Object.assign(A, {sheetOpen() { if (!isPlayer() && !ui.safe) Sheets.open(); }, sheetSave() { Sheets.save(); }});
document.addEventListener('change', e => { if (e.target.id == 'sheetfile' && e.target.files[0]) Sheets.take(e.target.files[0]); });
for (const k of ['dragover', 'drop']) $('#dlg').addEventListener(k, e => { if (!$('#sheetfile') || ![...e.dataTransfer?.types || []].includes('Files')) return; e.preventDefault(); e.stopPropagation(); if (k == 'drop') Sheets.take(e.dataTransfer.files[0]); });

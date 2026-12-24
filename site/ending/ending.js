// What players see when a session ends: the master's closing words, one good moment for each character, and the evening's story.
// Replaces playView() for players only while there is an evening to look back on. Nothing is saved in the world or sent.
const Ending = (() => {
  const read = () => { try { return JSON.parse(sessionStorage.getItem('night')) || null; } catch { return null; } }, sign = r => r ? [r.who, r.label, r.total, r.detail].join('|') : '';
  let night = read();
  // the best of each character's rolls this session. Only highest values are kept, so reading a roll twice changes nothing
  function gather() {
    const p = PL(); if (!isPlayer() || !p?.on) return; const key = `${p.g}|${p.n}`, rolls = ui.rolls || [];
    if (night?.key != key) night = {key, from: sign(rolls[0]), best: {}}; // rolls from before this session don't count
    for (const r of rolls) {
      if (night.from && sign(r) == night.from) break; if (!r.char) continue; const b = night.best[r.char] ||= {};
      if (r.nat == 20) b.twenty = r.label; else if (/ damage$/.test(r.label)) { if (!(b.hurt?.[0] >= r.total)) b.hurt = [r.total, r.label.replace(/ damage$/, '')]; } else if (/^1?d20/.test(r.expr || '') && !(b.high?.[0] >= r.total)) b.high = [r.total, r.label];
    }
    try { sessionStorage.setItem('night', JSON.stringify(night)); } catch { }
  }
  const moment = (key, id) => { const b = night?.key == key && night.best[id]; return !b ? '' : b.twenty ? `Rolled a natural 20: ${b.twenty}` : b.hurt ? `Biggest hit: ${b.hurt[0]} with ${b.hurt[1]}` : b.high ? `Best roll: ${b.high[0]}, ${b.high[1]}` : ''; };
  // players only get their own groups' sessions. The one that has just ended, or the one played today when the page was opened again
  function tonight() {
    const l = all('sessions').filter(s => get('groups', s.group)).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || num(b.n) - num(a.n));
    return ui.over ? l.find(s => num(s.n) == num(ui.over)) : l[0]?.ending && l[0].date == today() ? l[0] : null;
  }
  const was = playView;
  playView = function () {
    const s = isPlayer() && !PL() && tonight(); if (!s) return was(); const g = get('groups', s.group), key = `${s.group}|${s.n}`;
    return html`<div class="lobby ending"><small>${g?.name || ''}</small><h1>End of session ${s.n}</h1>
    <section class="parch"><div class="prose">${paras(s.ending || 'The master closes the book for tonight.')}</div></section>
    <ul class="seats">${(g?.members || []).map(i => get('chars', i)).filter(Boolean).map(c => html`<li class="in">${spr(c.sprite, 'lg')}<b>${c.name || 'Unnamed'}</b><small>${moment(key, c.id)}</small></li>`)}</ul>
    ${s.summary ? html`<details><summary>Read the whole evening</summary><section class="parch"><div class="prose">${paras(s.summary)}</div></section></details>` : ''}
    <a class="btnlike" href="#mine">My character</a><p class="tip">When the master starts the next session, it opens here by itself.</p></div>`;
  };
  S.listeners.push(gather);
  return {gather, tonight};
})();

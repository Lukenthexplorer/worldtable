// Adds the close-up view to the site: players start in it, the master can look through it, and everyone can switch. The choice is kept on this device.
if (Close.on) {
  document.querySelector('main').prepend(Close.cv);
  const kept = () => { try { return localStorage.getItem('closeup'); } catch { } }; let chosen = kept();
  // nobody has chosen yet: players see it, the master sees the map from above
  const wanted = () => chosen ? chosen == 'on' : isPlayer(), apply = () => { if (Close.active != wanted()) { Close.show(wanted()); const r = lmap.rt.get(lmap.pickId); if (!Close.active && r) { lmap.cx = (r.x + .5) * LT; lmap.cy = (r.y + .5) * LT; lmap.clamp(); } lmap.dirty = true; } };
  A.closeup = () => { chosen = wanted() ? 'off' : 'on'; try { localStorage.setItem('closeup', chosen); } catch { } apply(); render(); };
  const local = drawLocal; drawLocal = function () { apply(); Close.grid = U().grid && !isPlayer(); return local.apply(this, arguments); };
  // while a session is played, the players' own bar has this button already
  const button = () => U().build || (playing() && String(partyBar()?.s).includes('data-act="closeup"')) ? '' : html`<button type="button" data-act="closeup" aria-pressed="${isPlayer() ? false : Close.active}">${isPlayer() ? Close.active ? 'From above' : 'Close-up' : 'Close-up'}</button>`;
  const bar = mapBar; mapBar = m => html`${bar(m)}${button()}`;
  const beat = t => { requestAnimationFrame(beat); Close.beat(lmap, t); }; requestAnimationFrame(beat);
}

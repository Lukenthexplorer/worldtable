// The language button, and the few places where translating the page isn't enough. Load it after every other script.
{
  const L = Lang, go = e => { const b = e.target.closest?.('[data-lang]'); if (!b) return; e.preventDefault(); e.stopPropagation(); b.disabled = true; L.set(b.dataset.lang); };
  addEventListener('click', go, true);
  const make = c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lang ' + c; b.dataset.lang = L.other; b.lang = L.other == 'pt' ? 'pt-BR' : 'en'; b.setAttribute('translate', 'no'); b.textContent = c ? L.NAMES[L.other] : L.other.toUpperCase(); b.title = L.other == 'pt' ? 'Ver o site em português' : 'See the site in English'; return b; };
  document.querySelector('.top nav')?.append(make(''));
  // the screens before the world opens
  const gate = () => { const f = document.querySelector('#gate form'); if (f && !f.querySelector('.lang')) f.append(make('ingate')); }; new MutationObserver(gate).observe(document.body, {childList: true}); gate();

  if (L.on) {
    /* names people chose are never translated; a monster or a ready-made person keeps its name from the rules, so that one is */
    let wait = 0; const names = () => {
      wait = 0; const l = [], people = new Set(PACK.items.filter(s => !String(s.id).startsWith('my:')).map(s => s.name));
      for (const c of all('chars')) { l.push(c.player); if (c.kind == 'pc' || !(people.has(c.name) || L.monsters?.has(c.name))) l.push(c.name); }
      for (const c of ['groups', 'places', 'regions', 'locals', 'scenes', 'sprites']) for (const o of all(c)) l.push(o.name); for (const s of all('sessions')) l.push(s.title); for (const p of [...(S.folk || []), ...(S.here || [])]) l.push(p.name); const w = W(); l.push(w.name, w.cal1, w.cal2, S.account?.name, S.account?.user); L.keep(l.filter(x => typeof x == 'string' && x != 'Master'));
    }, soon = () => { wait ||= setTimeout(names, 0); };
    const tell = S.tell; S.tell = function (c, ids) { if (['hello', 'status', 'chars', 'groups', 'places', 'regions', 'locals', 'sessions', 'scenes', 'sprites', 'world'].includes(c)) c == 'status' || typeof ids == 'undefined' ? soon() : names(); return tell.call(this, c, ids); };

    /* things that start with a ready-made text are saved in the master's language */
    const START = /^(groups|regions|places|locals|scenes|world)$/, READY = /^(New |A |The |Last time$|Title of|Disaster$|Victory$|Every story|Write here|After many|So, you|You |In one moment|Something under|Open the door|Our world$|Market square)/;
    const fresh = v => typeof v == 'string' ? READY.test(v) ? L.tr(v) : v : Array.isArray(v) ? v.map(fresh) : v && typeof v == 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(pics|text|about|seen|floor|wall)$/.test(k) && typeof x == 'string' && x.length > 400 ? x : fresh(x)])) : v;
    const commit = S.commit; S.commit = function (ops, ...o) { return commit.call(this, ops.map(x => x.doc && START.test(x.col) && !this.get(x.col, x.id) ? {...x, doc: x.col == 'scenes' ? fresh(x.doc) : {...x.doc, name: x.col == 'locals' && L.isKnown(x.doc.name) ? L.tr(x.doc.name) : fresh(x.doc.name)}} : x), ...o); };

    /* the invitation for a new player */
    const cb = navigator.clipboard; if (cb?.writeText) { const w = cb.writeText.bind(cb); try { cb.writeText = t => w(String(t).split('\n').map(x => /^https?:/.test(x) ? x : L.tr(x)).join('\n')); } catch { } }

    /* the free rules: spells and monsters, fetched the first time they may be needed */
    let rules; const load = () => rules ||= fetch('lang/pt-rules.json').then(r => r.json()).then(j => { for (const k in j.text) L.sums.set(k, j.text[k]); L.monsters = new Set(j.monsters); names(); L.again(); }).catch(() => { rules = null; });
    setTimeout(load, 2500); const was = window.fetch; window.fetch = function (u, ...o) { if (/^srd-/.test(u)) load(); return was.call(this, u, ...o); };
    // a monster's text is cut into pieces around its dice, so it has to change before that
    const dice = dicey; dicey = function (t, name) { return dice(String(t || '').split(/\n+/).map(x => L.tr(x)).join('\n'), name); };
  }
}

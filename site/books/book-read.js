// Turns the words on a rulebook's pages into things the site can use. Pure functions: positioned words in, a book out.
// Knows the layouts of the 2024 and 2014 rules in English and Portuguese, and simple home-made ones. Whatever it can't sort stays readable as text.
const BookRead = (() => {
  const med = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0, most = m => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
  const num = s => +String(s).replace(/[−–‐]/g, '-').replace(/\s/g, ''), clean = s => String(s).replace(/[\u00ad\u200b]/g, '').replace(/\s+/g, ' ').trim();
  const title = s => { s = clean(s); return /[a-zà-ÿ]/.test(s) && !/[a-zà-ÿ][A-Z](?![a-zà-ÿ]{2})/.test(s.replace(/\b(Mc|Mac)(?=[A-Z])/g, '')) ? s : s.toLowerCase().replace(/(^|[\s(\-/])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (Of|The|And|De|Da|Do|Das|Dos|E|Em|Of The)(?= )/g, x => x.toLowerCase()); };
  const plain = s => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /* ----- a page: words into lines, in the order a person reads them ----- */
  // items: {t, x, y (from the top), w, s (size), f (font)}
  function rowsOf(items) {
    const rows = []; for (const i of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) { let r = null; for (let k = rows.length - 1; k >= 0 && k > rows.length - 6; k--) if (Math.abs(rows[k].y - i.y) < Math.max(rows[k].s, i.s) * .32) { r = rows[k]; break; } if (r) { r.i.push(i); if (i.s > r.s) { r.s = i.s; r.y = i.y; } } else rows.push({y: i.y, s: i.s, i: [i]}); }
    for (const r of rows) r.i.sort((a, b) => a.x - b.x); return rows;
  }
  const runsOf = r => { const out = []; for (const i of r.i) { const l = out.at(-1); if (l && i.x - l.x1 < r.s * 1.05) { l.x1 = Math.max(l.x1, i.x + i.w); l.n += i.t.length; } else out.push({x: i.x, x1: i.x + i.w, y: r.y, n: i.t.length}); } return out; };
  function toLine(r, p, col) {
    let t = '', end = null, solid = null; const runs = [], cells = [], sizes = new Map();
    for (const i of r.i) { const gap = end == null ? 0 : i.x - end, sp = gap > r.s * 2 ? '  ' : gap > r.s * .13 ? ' ' : ''; const s = (/\s$/.test(t) && sp != '  ' ? '' : sp) + i.t; t += s; const l = runs.at(-1); if (l && l.f == i.f) l.t += s; else if (!i.t.trim() && l) l.t += s; else runs.push({t: s, f: i.f}); end = i.x + i.w; if (i.t.trim()) { const g = i.x - solid; if (g > r.s * .6 || !cells.length) cells.push({x: i.x, t: i.t}); else cells.at(-1).t += (g > r.s * .13 && !/\s$/.test(cells.at(-1).t) ? ' ' : '') + i.t; solid = i.x + i.w; } if (i.t.trim()) sizes.set(i.s, (sizes.get(i.s) || 0) + i.t.trim().length); }
    t = t.replace(/[-\u00ad\u2010\u2011]*[\u2010\u2011][-\u00ad\u2010\u2011]*/g, '-').replace(/[\u00a0\u2002-\u200a]/g, ' ').replace(/[\u00ad]+(?=.)/g, ''); return {p, col, x: r.i[0].x, x1: end, y: r.y, s: Math.max(...sizes.keys(), 0), t: t.trim(), runs, cells};
  }
  function gutters(rows, w) {
    const runs = rows.flatMap(runsOf); if (runs.length < 12) return []; const lo = Math.min(...runs.map(r => r.x)), hi = Math.max(...runs.map(r => r.x1)), found = []; let a = null;
    const hit = x => runs.filter(r => r.x < x && r.x1 > x).length, most = runs.length * .05;
    for (let x = lo + (hi - lo) * .2; x <= lo + (hi - lo) * .8; x += 1.5) { if (hit(x) <= most) a ??= x; else if (a != null) { if (x - a >= 6) found.push([a, x]); a = null; } }
    const edges = found.map(([a, b]) => (a + b) / 2), all = [lo - 1, ...edges, hi + 1], keep = [];
    // a real column holds sentences; the columns of a table hold a few words each
    const wide = (a, b) => { const q = runs.filter(r => (r.x + r.x1) / 2 > a && (r.x + r.x1) / 2 < b).map(r => r.x1 - r.x).sort((x, y) => y - x); return q.length < 4 ? 0 : q[q.length >> 2] / (b - a); }; let from = all[0];
    edges.forEach((e, i) => { if (e - from > w * .2 && wide(from, e) > .6 && wide(e, all[i + 2]) > .45) { keep.push(e); from = e; } }); return keep;
  }
  function page(items, p, w, h, hint) {
    items = items.filter(i => i.s > 3 && i.x > -5 && i.x < w && i.y > 0 && i.y < h); const rows = rowsOf(items); let g = gutters(rows, w); if (!g.length && hint?.length) { const runs = rows.flatMap(runsOf); if (hint.every(x => runs.filter(r => r.x < x - 2 && r.x1 > x + 2).length <= Math.max(1, runs.length * .12))) g = hint; }
    const wide = rows.map(r => toLine(r, p, 0)).filter(l => l.t); if (!g.length) return {lines: wide, wide, g};
    const lines = [], cols = Array.from({length: g.length + 1}, () => []), flush = () => { cols.forEach((c, k) => { for (const r of rowsOf(c)) { const l = toLine(r, p, k); if (l.t) lines.push(l); } c.length = 0; }); };
    for (const r of rows) {
      const cross = runsOf(r).filter(q => g.some(x => q.x < x - 3 && q.x1 > x + 3)); if (cross.length) { flush(); const l = toLine(r, p, 0); if (l.t) lines.push(l); continue; }
      for (const i of r.i) { const m = i.x + i.w / 2; cols[g.filter(x => m > x).length].push(i); }
    }
    flush(); return {lines, wide, g};
  }

  // raw: [[items, page number, width, height]…]. A page that is hard to judge is read like most of the others.
  function layout(raw) {
    const out = raw.map(a => page(...a)), count = new Map(); for (const o of out) if (o.g.length) { const k = o.g.map(x => Math.round(x / 6)).join(); count.set(k, (count.get(k) || 0) + 1); }
    const k = most(count), hint = k && count.get(k) > raw.length * .2 ? out.find(o => o.g.map(x => Math.round(x / 6)).join() == k).g : null; if (hint) out.forEach((o, i) => { if (!o.g.length) out[i] = page(...raw[i], hint); });
    return join(out, Object.fromEntries(raw.map(a => [a[1], a[3]])));
  }

  /* ----- the whole book as one run of lines ----- */
  function join(pages, heights) {
    const seen = new Map(), k = l => Math.round(l.y / 5) + plain(l.t).replace(/\d+/g, '#').replace(/\s/g, ''), edge = l => l.y < heights[l.p] * .08 || l.y > heights[l.p] * .91, n = pages.length;
    for (const q of pages) for (const x of new Set(q.lines.filter(edge).map(k))) seen.set(x, (seen.get(x) || 0) + 1);
    const dots = l => /(?:\.\s?){6,}\s*\d+\s*$/.test(l.t), drop = l => dots(l) || edge(l) && (/^[\divxlc\s|·.-]{1,8}$/i.test(l.t) || (n > 3 && seen.get(k(l)) > Math.max(2, n * .15)));
    const lines = pages.flatMap(q => q.lines).filter(l => !drop(l)), wide = pages.flatMap(q => q.wide).filter(l => !drop(l));
    const sizes = new Map(), fonts = new Map(); for (const l of lines) { sizes.set(l.s, (sizes.get(l.s) || 0) + l.t.length); for (const r of l.runs) fonts.set(r.f, (fonts.get(r.f) || 0) + r.t.length); }
    const body = most(sizes) || 10, font = most(fonts), leads = new Map();
    for (const l of lines) { l.head = l.s >= body * 1.1 && l.t.length < 90 && /[a-zà-ÿ]{2}/i.test(l.t) && !/^[a-zà-ÿ].*[.,]$/.test(l.t); const r = l.runs[0]; if (l.runs.length > 1 && r.f != font && /[.!?]["”’)]?\s*$/.test(r.t)) leads.set(r.f, (leads.get(r.f) || 0) + 1); }
    const uses = new Map(); for (const l of lines) for (const r of l.runs) uses.set(r.f, (uses.get(r.f) || 0) + 1); // a font that mostly starts paragraphs
    const leadFonts = new Set([...leads].filter(([f, c]) => c >= 2 && c >= uses.get(f) * .25).map(([f]) => f));
    for (const l of lines) { const r = l.runs[0]; l.lead = ''; if (l.head || !leadFonts.has(r.f)) continue; let k = 0; for (let j = 1; j < Math.min(6, l.runs.length); j++) if (leadFonts.has(l.runs[j].f) || (k == j - 1 && /^[.!?)”’\s]+$/.test(l.runs[j].t))) k = j; const t = clean(l.runs.slice(0, k + 1).map(r => r.t).join('')); if (t.length > 2 && t.length < 90 && !/^[a-zà-ÿ]/.test(t) && /[.!?]["”’)]?$/.test(t) && !/[.!?]\s/.test(t.slice(0, -1))) l.lead = t.replace(/[.]$/, ''); }
    const words = new Set(); for (const l of lines) for (const w of l.t.toLowerCase().match(/[a-zà-ÿ]+(?:-[a-zà-ÿ]+)*/g) || []) words.add(w);
    return {lines, wide, body, words, pages: n};
  }
  function glue(a, b, words) { const m = a.match(/([A-Za-zÀ-ÿ]+)[-‐\u00ad]$/), k = b.match(/^[a-zà-ÿ]+/); if (!m || !k) return a + ' ' + b; const one = (m[1] + k[0]).toLowerCase(), two = (m[1] + '-' + k[0]).toLowerCase(); return a.slice(0, -1) + (!words.has(one) && words.has(two) ? '-' : '') + b; }
  function para(ls, B) {
    const out = []; let last = null; const gaps = ls.slice(1).map((l, i) => l.y - ls[i].y).filter(g => g > 0 && g < B.body * 2.2), pitch = med(gaps) || B.body * 1.25;
    for (const l of ls) { const t = l.t.replace(/ {2,}/g, '  '); const fresh = !last || l.lead || (l.p == last.p && l.col == last.col && (l.y - last.y > pitch * 1.18 || (l.x - last.x > B.body * .8 && l.x - last.x < B.body * 3))) || /^[•●▪–]\s/.test(t); if (fresh && last && !/[-‐,]$/.test(last.t)) out.push(t); else if (!last) out.push(t); else out[out.length - 1] = glue(out.at(-1), t, B.words); last = l; }
    return out.join('\n').replace(/ {2,}/g, '  ').trim();
  }
  const flow = (ls, B) => clean(ls.reduce((a, l) => a ? glue(a, l.t, B.words) : l.t, ''));

  /* ----- words to look for ----- */
  const SIZE = {tiny: 'Tiny', small: 'Small', medium: 'Medium', large: 'Large', huge: 'Huge', gargantuan: 'Gargantuan', miudo: 'Tiny', miuda: 'Tiny', minusculo: 'Tiny', minuscula: 'Tiny', pequeno: 'Small', pequena: 'Small', medio: 'Medium', media: 'Medium', grande: 'Large', enorme: 'Huge', imenso: 'Gargantuan', imensa: 'Gargantuan', colossal: 'Gargantuan', descomunal: 'Gargantuan'};
  const SIZES = new RegExp('\\b(' + Object.keys(SIZE).join('|') + ')\\b'), AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'], ABW = ['STR|FOR', 'DEX|DES', 'CON', 'INT', 'WIS|SAB', 'CHA|CAR'];
  const szx = '(?:' + Object.keys(SIZE).map(k => [...k].map(c => ({a: '[aáâã]', e: '[eéê]', i: '[ií]', o: '[oóô]', u: '[uú]'})[c] || c).join('')).join('|') + ')', SIZEX = new RegExp(`(?:^|\\s)${szx}(?:\\s+(?:or|ou)\\s+(?:smaller|larger|menor|maior|${szx}))?(?=\\s|$)`, 'i');
  const FULL = [/^(strength|forca)/, /^(dexterity|destreza)/, /^constitui?[ct]/, /^(intelligence|inteligencia)/, /^(wisdom|sabedoria)/, /^(charisma|carisma)/], abil = s => FULL.findIndex(r => r.test(plain(s)));
  const SK = {Acrobatics: 'acrobacia', 'Animal Handling': 'adestrar animais|lidar com animais|trato com animais', Arcana: 'arcanismo', Athletics: 'atletismo', Deception: 'enganacao', History: 'historia', Insight: 'intuicao', Intimidation: 'intimidacao', Investigation: 'investigacao', Medicine: 'medicina', Nature: 'natureza', Perception: 'percepcao', Performance: 'atuacao|performance', Persuasion: 'persuasao', Religion: 'religiao', 'Sleight of Hand': 'prestidigitacao', Stealth: 'furtividade', Survival: 'sobrevivencia'};
  const skillsIn = t => { const o = {}; for (const [k, pt] of Object.entries(SK)) { const m = plain(t).match(new RegExp('\\b(?:' + k.toLowerCase() + '|' + pt + ')\\b\\s*([+−–-]\\s*\\d+)?')); if (m) o[k] = m[1] ? num(m[1]) : null; } return o; };
  const AC = /^(?:AC|CA|C\.A\.|Armor Class|Classe de Armadura|Defesa)\b\s*[:.]?\s*(\d{1,2})\b/i, HP = /\b(?:HP|PV|Hit Points|Pontos de Vida|Vida)\b\s*[:.]?\s*(\d[\d.,]*)\s*(\([^)]*\))?/i;
  const FIELD = [['speed', /^(?:Speed|Deslocamento|Velocidade)\b/i], ['sv', /^(?:Saving Throws?|Testes? de Resist[êe]ncia|Salvaguardas?)\b/i], ['sk', /^(?:Skills?|Per[íi]cias?)\b/i], ['vul', /^(?:Damage )?Vulnerabilit(?:y|ies)\b|^Vulnerabilidades?(?: a(?: Danos?)?)?\b/i], ['res', /^(?:Damage )?Resistances?\b|^Resist[êe]ncias?(?: a(?: Danos?)?)?\b/i], ['cimm', /^Condition Immunities\b|^Imunidades? a Condi[çc](?:ão|ões)\b/i], ['imm', /^(?:Damage )?Immunit(?:y|ies)\b|^Imunidades?(?: a(?: Danos?)?)?\b/i], ['gear', /^(?:Gear|Equipamento)\b/i], ['senses', /^(?:Senses|Sentidos)\b/i], ['langs', /^(?:Languages?|Idiomas?|L[íi]nguas?)\b/i], ['cr', /^(?:CR|ND|Challenge(?: Rating)?|(?:N[íi]vel|Grau) de Desafio|Desafio)\b/i], ['pb', /^(?:Proficiency Bonus|B[ôo]nus de Profici[êe]ncia)\b/i], ['hab', /^(?:Habitat|Treasure)\s*:/i]];
  const PARTS = [['trait', /^(traits|tracos|caracteristicas|habilidades especiais)$/], ['action', /^(actions|acoes)$/], ['bonus', /^(bonus actions|acoes bonus|acao bonus)$/], ['reaction', /^(reactions|reacoes)$/], ['legendary', /^(legendary actions|acoes lendarias|mythic actions|lair actions|acoes de covil)$/]], partOf = l => l.t.length < 40 && PARTS.find(([, r]) => r.test(plain(l.t).replace(/[:.]$/, '')))?.[0];
  const SCHOOL = {abjur: 'Abjuration', conjur: 'Conjuration', divin: 'Divination', adivinh: 'Divination', enchant: 'Enchantment', encant: 'Enchantment', evoc: 'Evocation', illus: 'Illusion', ilus: 'Illusion', necrom: 'Necromancy', transm: 'Transmutation'}, SCH = new RegExp('\\b(' + Object.keys(SCHOOL).join('|') + ')');
  const CAST = /^(?:Casting Time|Tempo de (?:Conjura[çc][ãa]o|Execu[çc][ãa]o|Formula[çc][ãa]o))\b/i, SF = [['time', CAST], ['range', /^(?:Range(?:\/Area)?|Alcance|Dist[âa]ncia)\s*:/i], ['comp', /^Component(?:es|s|e)?\s*:?/i], ['dur', /^(?:Duration|Dura[çc][ãa]o)\s*:?/i]];
  const DIE = /(?:Hit Point Die|Hit Dice|Hit Die|Dados? de (?:Pontos? de )?Vida)\s*:?\s*1?\s*[dD](\d{1,2})\b/i, RARE = /\b(very rare|muito rar[oa]|uncommon|incomum|common|comum|rare|rar[oa]|legendary|lendari[oa]|artifact|artefato|rarity varies|raridade varia)/, MAGIC = /^(armor|potion|ring|rod|scroll|staff|wand|weapon|wondrous item|armadura|escudo|pocao|anel|bastao|pergaminho|cajado|varinha|arma|item maravilhoso|item magico)\b/;
  const FEAT = /^(?:(origin|general|fighting style|epic boon) feat|talento (?:de )?(origem|geral|estilo de luta|dadiva epica|epico))\b/;
  const KNOWN = {barbarian: 'none', bard: 'full', cleric: 'full', druid: 'full', fighter: 'none', monk: 'none', paladin: 'half', ranger: 'half', rogue: 'none', sorcerer: 'full', warlock: 'pact', wizard: 'full', barbaro: 'none', bardo: 'full', clerigo: 'full', druida: 'full', guerreiro: 'none', monge: 'none', paladino: 'half', patrulheiro: 'half', guardiao: 'half', ladino: 'none', feiticeiro: 'full', bruxo: 'pact', mago: 'full'};
  const fields = (ls, defs, B) => { const o = {}; let k = null; for (const l of ls) { const d = /^[A-ZÀ-Ý]/.test(l.t) && defs.find(([, r]) => r.test(l.t)); if (d) { k = d[0]; o[k] = clean(l.t.replace(d[1], '').replace(/^\s*[:.]\s*/, '')); } else if (k) o[k] = glue(o[k], l.t, B.words); } return o; };

  function convert(B) {
    const L = B.lines, out = {mon: [], spell: [], class: [], species: [], background: [], feat: [], weapon: [], armor: [], magic: [], text: []}, taken = new Uint8Array(L.length), starts = new Set();
    // the name is the line above; it may run over two lines of the same size
    const nameAt = i => { let a = i; while (a > 0 && L[a].head && L[a - 1].head && Math.abs(L[a].s - L[a - 1].s) < .3 && L[a - 1].p == L[a].p && L[a - 1].col == L[a].col && L[a].y - L[a - 1].y < L[a].s * 1.5 && !starts.has(a - 1)) a--; return [a, title(L.slice(a, i + 1).map(l => l.t).join(' '))]; };
    const goodName = (t, i) => t.length > 1 && t.length < 70 && /[a-zà-ÿ]/i.test(t) && (L[i].head || !/[.;:,]$/.test(t)) && !partOf(L[i]);
    const headsUp = i => { for (let k = i; k >= 0 && k > i - 60; k--) if (L[k].head) return k; return -1; };
    const found = []; const add = (kind, at, from, name, extra) => { if (starts.has(at)) return; starts.add(at); found.push({kind, at, from, name, ...extra}); };

    /* where each thing starts */
    for (let i = 1; i < L.length; i++) {
      const t = L[i].t, q = plain(t);
      if (AC.test(t) && HP.test(L.slice(i, i + 4).map(l => l.t).join('  '))) {
        let k = i - 1, type = null; for (let j = i - 1; j >= Math.max(0, i - 3); j--) if (!L[j].head && L[j].t.length < 130 && SIZES.test(plain(L[j].t))) { type = [j, i]; k = j - 1; break; } if (k < 0) continue; const [a, name] = nameAt(k); if (goodName(name, k)) add('mon', a, i, name, {type}); continue;
      }
      if (CAST.test(t)) { const near = L.slice(i, i + 16); if (!near.some(l => SF[1][1].test(l.t) || /\b(?:Range|Alcance)\s*:/i.test(l.t)) || !near.some(l => /\b(?:Duration|Dura[çc][ãa]o)\s*:/i.test(l.t))) continue; let k = -1; for (let j = i - 1; j >= Math.max(1, i - 4); j--) { const x = plain(L[j].t); if (!L[j].head && (SCH.test(x) || /\b(cantrip|truque)\b/.test(x)) && /\b(level|nivel|circulo|cantrip|truque)\b/.test(x)) { k = j; break; } } const n = k > 0 ? k - 1 : headsUp(i - 1); if (n < 0) continue; const [a, name] = nameAt(n); if (goodName(name, n)) add('spell', a, i, name, {lvl: k > 0 ? [k, i] : null}); continue; }
      if (DIE.test(t) || DIE.test(t + ' ' + (L[i + 1]?.t || '')) && /(?:Die|Dice|Vida)\s*:?$/i.test(t)) {
        const near = L.slice(Math.max(0, i - 6), i + 3).map(l => l.t).join(' '), m = near.match(/(?:per|por n[íi]vel de) (.+?)(?: level|$|\s{2}| Hit| Pontos| Saving| Testes)/i), core = near.match(/Core (.+?) Traits|Tra[çc]os (?:Básicos|Principais) d[eoa] (.+?)(?:$|\s{2})/i), want = plain(core?.[1] || core?.[2] || m?.[1] || ''); let k = -1;
        for (let j = i; j >= 0 && j > i - 400; j--) if (L[j].head && (want ? plain(L[j].t) == want : L[j].s > B.body * 1.4)) { k = j; if (want) break; else break; } if (k < 0) k = headsUp(i); if (k >= 0) add('class', nameAt(k)[0], i, title(L[k].t)); continue;
      }
      if (/^(creature type|tipo de criatura)\s*:/.test(q) || /^(ability score increase|aumento (no|de|do) valor de habilidade|aumento de atributo)/.test(q)) { let k = headsUp(i); if (k < 0) continue; let n = title(L[k].t).replace(/ Traits$/i, '').replace(/^Tra[çc]os (Raciais )?(d[eoa]s? )?/i, ''); if (/^(ability score increase|aumento )/.test(plain(n))) continue; if (/^(traits|tracos|tracos raciais)$/.test(plain(n)) && k > 0) { k = headsUp(k - 1); n = title(L[k].t); } add('species', nameAt(k)[0], i, n); continue; }
      if (/^(ability scores?|valores de habilidade|atributos)\s*:/.test(q) && /(feat|talento|skill proficienc|pericia)/.test(plain(L.slice(i, i + 5).map(l => l.t).join(' ')))) { const k = headsUp(i); if (k >= 0) add('background', nameAt(k)[0], i, title(L[k].t)); continue; }
      if (/^(skill proficienc(y|ies)|proficiencias? em pericias?)\s*:/.test(q)) { const k = headsUp(i); if (k >= 0 && i - k < 40 && ![...starts].some(s => s >= k && s <= i)) add('background', nameAt(k)[0], i, title(L[k].t)); continue; }
      if (FEAT.test(q) && L[i - 1].head) { const [a, n] = nameAt(i - 1); add('feat', a, i, n); continue; }
      const two = q + ' ' + plain(L[i + 1]?.t || ''); if (L[i - 1].head && !L[i].head && MAGIC.test(q) && /,/.test(two) && RARE.test(two.slice(0, 160))) { const [a, n] = nameAt(i - 1); add('magic', a, i, n); }
    }
    found.sort((a, b) => a.at - b.at);

    /* and where it ends: at the next one, or at a heading as large as its own */
    found.forEach((f, n) => {
      const h = L[f.at], next = found.slice(n + 1).find(g => !(f.kind == 'class' && !['class', 'species', 'background', 'feat', 'spell', 'mon', 'magic'].includes(g.kind)))?.at ?? L.length; let e = f.from + 1;
      for (; e < next; e++) if (L[e].head && !partOf(L[e]) && (h.head ? L[e].s >= h.s - .3 : true)) break; f.end = e;
      const b = L.slice(f.from, e); if (f.kind != 'class') for (let i = f.at; i < e; i++) taken[i] = 1;
      const x = READ[f.kind](f, b, L, B); if (x) out[f.kind].push({name: f.name, p: h.p, ...x}); else for (let i = f.at; i < e; i++) taken[i] = 0;
    });
    tables(B, out);

    /* everything else, by heading */
    let s = null, path = []; const close = () => { if (s && (s.ls.length || s.l == 1)) { const x = para(s.ls, B); out.text.push({t: s.t, l: s.l, p: s.p, x, ...(s.gm ? {gm: 1} : {})}); } };
    const sizes = [...new Set(L.filter(l => l.head).map(l => Math.round(l.s * 2) / 2))].sort((a, b) => b - a), lvl = l => Math.min(5, 1 + sizes.findIndex(x => Math.abs(x - l.s) < .4));
    for (let i = 0; i < L.length; i++) { const l = L[i]; if (l.head && !taken[i]) { if (s && !s.ls.length && L[i - 1]?.head && Math.abs(L[i - 1].s - l.s) < .3 && L[i - 1].p == l.p && l.y - L[i - 1].y > 0 && l.y - L[i - 1].y < l.s * 1.5) { s.t = title(s.t + ' ' + l.t); continue; } close(); const v = lvl(l); path = path.filter(p => p.l < v); const gm = path.some(p => p.gm) || /\b(monsters?|monstros?|creatures?|criaturas?|bestiari[oy]|magic items?|itens magicos|treasures?|tesouros?|(dungeon|game) masters?|mestre|adventures?|aventuras?)\b/.test(plain(l.t)); path.push({l: v, gm}); s = {t: title(l.t), l: v, p: l.p, ls: [], gm}; } else if (!taken[i]) { s ??= {t: '', l: 1, p: l.p, ls: []}; s.ls.push(l); } }
    close(); for (const k in out) if (k != 'text') { const by = new Map(); for (const x of out[k]) { const o = by.get(plain(x.name)); if (!o || JSON.stringify(x).length > JSON.stringify(o).length) by.set(plain(x.name), x); } out[k] = [...by.values()]; }
    return out;
  }

  // run-in names ("Bite. Melee Attack…") split a block into its parts
  function entries(ls, B, first = 'trait') {
    const out = []; let kind = first, cur = null; const byFont = ls.some(l => l.lead), start = l => l.lead || l.t.match(/^([A-Z][^.:]{2,40})\. (?:Melee|Ranged)(?: or Ranged)? (?:Weapon |Spell )?Attack/)?.[1] || (!byFont && l.t.match(/^([A-ZÀ-Ý][^.:!?]{1,55}(?:\([^)]*\))?)[.](?=\s|$)/)?.[1]) || '';
    for (const l of ls) { const p = partOf(l); if (p) { kind = p; cur = null; continue; } const n = start(l); if (n && n.length < 90) { cur = {kind, name: title(n), ls: [{...l, lead: '', t: l.t.slice(l.t.search(/[.!?]["”’)]?(\s|$)/) + 1).replace(/^["”’)]?\s*/, '')}]}; const at = l.t.indexOf(n); if (at >= 0) cur.ls[0].t = l.t.slice(at + n.length).replace(/^[.\s]+/, ''); out.push(cur); } else if (cur) cur.ls.push(l); else if (kind != 'legendary') { cur = {kind, name: '', ls: [l]}; out.push(cur); } }
    if (first == 'trait' && !ls.some(partOf)) for (const e of out) if (/^\W*(?:\w+ ){0,3}(?:attack|ataque)|^[+]\d|\bto hit\b|para (?:acertar|atingir)/i.test(e.ls.map(l => l.t).join(' ').trim())) e.kind = 'action';
    return out.map(e => ({kind: e.kind, name: e.name, text: para(e.ls.filter(l => l.t), B)})).filter(e => e.name || e.text.length > 3);
  }
  const READ = {
    mon(f, b, L, B) {
      let cut = b.findIndex((l, i) => i && (partOf(l) || l.lead)); const cr = b.findIndex(l => FIELD[10][1].test(l.t)); if (cr >= 0 && (cut < 0 || cut < cr)) cut = cr + 1; else if (cr >= 0 && cut > cr) while (cut > cr + 1 && !partOf(b[cut - 1]) && !FIELD.some(([, r]) => r.test(b[cut - 1].t))) cut--;
      if (cr >= 0) { cut = cr + 1; while (b[cut] && (/^(?:XP|PB|in lair|\(|or |[\d,.]+ (?:XP|in lair))/i.test(b[cut].t) || FIELD[11][1].test(b[cut].t) || (b[cut - 1].t.includes('(') && !b[cut - 1].t.includes(')')))) cut++; }
      if (cut < 0) { cut = b.length; for (let i = 1; i < b.length; i++) if (/^[A-ZÀ-Ý][^.:]{1,50}\.\s/.test(b[i].t) && !FIELD.some(([, r]) => r.test(b[i].t))) { cut = i; break; } }
      const top = b.slice(0, cut), t = top.map(l => l.t).join('  '), ty = f.type ? flow(L.slice(...f.type), B) : '', ab = [], sv = {};
      const row = t.match(new RegExp('(?:' + ABW.map(a => `(?:${a})`).join(')\\s+(?:') + ')((?:\\s+\\d{1,2}(?:\\s*\\([^)]*\\))?){6})', 'i')); if (row) for (const m of row[1].matchAll(/(\d{1,2})(?:\s*\([^)]*\))?/g)) ab.push(+m[1]);
      else ABW.forEach((a, i) => { const m = t.match(new RegExp(`\\b(?:${a})(?![a-z])\\s*:?\\s*(\\d{1,2})\\b\\s*(?:\\(?([+−–-]\\s*\\d+)\\)?)?\\s*([+−–-]\\s*\\d+)?`, 'i')); if (m) { ab[i] = +m[1]; const base = Math.floor((ab[i] - 10) / 2); if (m[3] && num(m[3]) != base) sv[AB[i]] = num(m[3]); } });
      const o = fields(top.filter(l => !/^(?:MOD|SAVE|STR|FOR)\b/i.test(l.t) || FIELD.some(([, r]) => r.test(l.t))).filter(l => !new RegExp('^(?:' + ABW.join('|') + ')\\b\\s*:?\\s*\\d', 'i').test(l.t) && !/^\d{1,2} \([+−–-]/.test(l.t)), FIELD, B), act = entries(b.slice(cut), B), has = [0, 1, 2, 3, 4, 5].filter(i => ab[i] > 0).length; if ((!has && !ty && !act.length) || !HP.test(t)) return null;
      if (o.sv) for (const m of plain(o.sv).matchAll(/([a-z]{3})[a-z]*\.?\s*([+−–-]\s*\d+)/g)) { const i = ABW.findIndex(a => a.toLowerCase().split('|').includes(m[1])); if (i >= 0) sv[AB[i]] = num(m[2]); }
      const hp = t.match(HP), z = SIZE[plain(ty).match(SIZES)?.[1]] || 'Medium', bits = ty.split(/,(?![^(]*\))/), init = t.match(/(?:Initiative|Iniciativa)\s*:?\s*([+−–-]\s*\d+)/i), c = (o.cr || '').match(/(\d+)\s*\/\s*(\d+)|\d+/), sk = skillsIn(o.sk || ''); for (const k in sk) if (sk[k] == null) delete sk[k];
      const type = clean(bits[0].replace(SIZEX, ' '));
      return {size: z, type: type.toLowerCase(), align: clean(bits.slice(1).join(',')).toLowerCase(), ac: +t.match(AC)[1], hp: +hp[1].replace(/[.,](?=\d{3})/g, ''), hd: clean((hp[2] || '').replace(/[()]/g, '')), speed: (o.speed || '').replace(/\s*(?:MOD|SAVE|STR|FOR)\b.*$/, ''), ab: AB.map((_, i) => ab[i] || 10), sv, sk, res: o.res || '', imm: [o.imm, o.cimm].filter(Boolean).join('; '), vul: o.vul || '', senses: o.senses || '', lang: o.langs || '', cr: c ? c[2] ? c[1] / c[2] : +c[0] : 0, init: init ? num(init[1]) : null, act: act.map(a => [a.kind, a.name || '…', a.text]), ...(has < 6 || !c ? {check: has < 6 ? 'Some ability scores weren’t found' : 'No Challenge Rating found'} : {})};
    },
    spell(f, b, L, B) {
      const lv = f.lvl ? flow(L.slice(...f.lvl), B) : '', q = plain(lv), m = q.match(/(?:level|nivel)\s*(\d)\b/) || q.match(/\b(\d)\s*(?:st|nd|rd|th|o|º|°|ª|a)?[\s-]*(?:level|nivel|circulo)/); let d = b.findIndex(l => SF[3][1].test(l.t)); if (d < 0) d = Math.min(3, b.length - 1); if (b[d + 1] && /^[a-z(]/.test(b[d + 1].t)) d++;
      const o = fields(b.slice(0, d + 1), SF, B), conc = /concentra/i.test(o.dur || ''), cls = lv.match(/\(([^)]+)\)/)?.[1] || '', ritual = /\britual\b/i.test(lv + ' ' + o.time);
      return {lv: m ? +m[1] : 0, school: SCHOOL[q.match(SCH)?.[1]] || '', cls: cls.split(/,\s*/).filter(x => x && !/^ritual$/i.test(x)), time: (o.time || '').replace(/\s+(?:or|ou) Ritual$/i, ''), ritual, range: o.range || '', comp: o.comp || '', dur: (o.dur || '').replace(/^Concentra(?:tion|ção),?\s*/i, ''), conc, desc: para(b.slice(d + 1), B), ...(f.lvl ? {} : {check: 'No spell level found'})};
    },
    class(f, b, L, B) {
      const all = L.slice(f.at, f.end), t = all.slice(0, 160).map(l => l.t).join(' '), hd = +(b[0].t + ' ' + (b[1]?.t || '')).match(DIE)[1], sv = plain(L.slice(f.from, Math.min(f.end, f.from + 110)).map(l => l.t).join('  ')).match(/(?:saving throws?(?: proficiencies)?|testes de resistencia|salvaguardas)\s*:?\s*([a-z, ]{5,60})/)?.[1] || '', saves = sv.split(/,|\band\b|\be\b|\s{2,}/).map(x => abil(x.trim())).filter(i => i >= 0).slice(0, 2), feats = []; let cur = null, sub = '';
      const skip = /^(class features|caracteristicas de classe|hit points|pontos de vida|proficienc|equipment|equipamento|quick build|criando|creating|becoming|core |multiclass|.* class features$|.* spell list|as a (level 1|multiclass))/;
      // a heading over two lines is one heading
      const body = []; for (const l of L.slice(f.from, f.end)) { const o = body.at(-1); if (l.head && o?.head && Math.abs(o.s - l.s) < .3 && o.p == l.p && o.col == l.col && l.y - (o.y2 ?? o.y) > 0 && l.y - (o.y2 ?? o.y) < l.s * 1.45) { o.t += ' ' + l.t; o.y2 = l.y; } else body.push({...l}); }
      const LEVEL = /^(?:Level|N[íi]vel) (\d+)\s*[:.–-]\s*(.+)$/i, numbered = body.some(l => l.head && LEVEL.test(l.t)), own = new RegExp('^(?:(?:the|o|a|os|as) )?' + plain(f.name).replace(/[^a-z0-9 ]/g, '.') + 's?$'); let size = 0, opt = '';
      for (const l of body) {
        if (!l.head) { cur?.ls.push(l); continue; } const h = title(l.t), m = h.match(LEVEL), s = h.match(/(?:Subclass|Subclasse)\s*:\s*(.+)$/i); if (s) { sub = s[1]; cur = null; opt = ''; continue; } if (skip.test(plain(h)) || own.test(plain(h))) { cur = null; continue; }
        if (numbered && !m) { opt = opt || h; cur = {name: h, lv: 1, sub: opt, ls: []}; feats.push(cur); continue; } if (m) opt = '';
        if (!m && !size) size = l.s; if (!m && l.s > size + .3) { sub = h; cur = null; continue; } if (!m && l.s < size - .3 && feats.length) { cur = feats.at(-1); cur.ls.push({...l, head: false, lead: h, t: h + '.'}); continue; }
        cur = {name: m ? m[2] : h, lv: m ? +m[1] : 0, sub, ls: []}; feats.push(cur);
      }
      const fs = feats.map(x => { const text = para(x.ls, B), q = plain(text).slice(0, 230), m = q.match(/\b(?:at|by|reach|reaches|starting at|beginning at|when you reach) (\d+)(?:st|nd|rd|th) level/) || q.match(/\b(?:no|ao|a partir do|do|quando (?:voce )?(?:alcanca|atinge|chega ao)(?: o)?) (\d+)\s*[o°ºa]?\s*nivel/); return {name: x.name, lv: x.lv || (m ? Math.min(20, +m[1]) : 1), text, ...(x.sub ? {sub: x.sub} : {})}; }).filter(x => x.text), id = plain(f.name).split(' ')[0], casts = fs.some(x => !x.sub && /^(spellcasting|conjuracao|pact magic|magia de pacto|conjurar magias)/.test(plain(x.name))), m = plain(t + ' ' + fs.map(x => x.text).join(' ')).match(/(intelligence|wisdom|charisma|inteligencia|sabedoria|carisma) (?:is your|e (?:a )?sua) (?:spellcasting ability|habilidade)/);
      return {hd, saves, cast: KNOWN[id] || (casts ? 'full' : 'none'), ab: m ? abil(m[1]) : null, feats: fs, ...(saves.length < 2 ? {check: 'Saving throws weren’t found'} : casts && !KNOWN[id] ? {check: 'Check if it casts as a full or a half caster'} : {})};
    },
    species(f, b, L, B) { const t = b.map(l => l.t).join('  '), sp = plain(t).match(/(?:speed|deslocamento|velocidade)[^\d]{0,60}(\d+(?:[.,]\d+)?)\s*(feet|ft|met|m\b)?/), v = sp ? +sp[1].replace(',', '.') : null; return {speed: sp && /^m/.test(sp[2] || '') ? Math.round(v / .3 / 5) * 5 : v, traits: entries(b, B).filter(x => x.name && !/^(age|alignment|size|speed|languages|idade|tendencia|alinhamento|tamanho|deslocamento|idiomas|ability score increase|aumento .*)$/.test(plain(x.name))).map(x => [x.name, x.text]), text: para(b.slice(0, 40), B)}; },
    background(f, b, L, B) { const t = para(b, B); return {skills: Object.keys(skillsIn((t.match(/(?:Skill Proficienc(?:y|ies)|Per[íi]cias?)\s*:([^\n]*?)(?:Tool|Ferramenta|Equip|Language|Idioma|\n|$)/i) || ['', t])[1])), text: t}; },
    feat: (f, b, L, B) => ({kind: clean(b[0].t), text: para(b.slice(1), B)}),
    magic(f, b, L, B) { let k = 1; while (k < 3 && b[k] && (!RARE.test(plain(flow(b.slice(0, k), B))) || (flow(b.slice(0, k), B).split('(').length > flow(b.slice(0, k), B).split(')').length))) k++; const t = flow(b.slice(0, k), B); return {kind: t, att: /attunement|sintoniza/i.test(t), text: para(b.slice(k), B)}; }
  };
  const COST = /\s+[\d.,]+\s*(?:cp|sp|ep|gp|pp|po|pc|pe|pl)\b/i, TYPES = [[/slashing|cortante/i, 'Slashing'], [/piercing|perfurante/i, 'Piercing'], [/bludgeoning|concuss[ãa]o|contundente/i, 'Bludgeoning']], MASTER = /\b(Cleave|Graze|Nick|Push|Sap|Slow|Topple|Vex)\b/;
  const PROP = /finesse|light|heavy|reach|thrown|versatile|two-handed|ammunition|loading|acuidade|leve|pesad[ao]|alcance|arremesso|vers[áa]til|duas m[ãa]os|muni[çc][ãa]o|recarga/i;
  // a row whose cells run over several lines, put back together cell by cell
  const KEY = /^(?:\d+d\d+|1\d\s*(?:\+|$)|20$)/, key = l => l.cells.some(c => KEY.test(c.t.trim()));
  function whole(ls, i) {
    const a = ls[i], mid = [a]; if (!key(a)) return clean(a.t); const near = (p, q) => q && !q.head && !key(q) && q.p == a.p && q.col == a.col && Math.abs(q.y - p.y) <= a.s * 1.22 && q.cells.every(c => c.t.length < 60);
    for (let k = i - 1; k > i - 4 && near(mid[0], ls[k]); k--) mid.unshift(ls[k]); for (let k = i + 1; k < i + 5 && near(mid.at(-1), ls[k]); k++) mid.push(ls[k]);
    // lines above only belong here when they sit closer than a full line, as in tables centred row by row
    const at = mid.indexOf(a); if (at && Math.abs((a.y - mid[0].y) - (mid.at(-1).y - a.y)) > a.s * .4) mid.splice(0, a.y - mid[at - 1].y < a.s * .8 ? at - 1 : at);
    const cs = []; for (const l of mid) for (const c of l.cells) { const q = cs.find(q => Math.abs(q.x - c.x) < 4); if (!q) cs.push({x: c.x, t: c.t.trim()}); else q.t = /[a-zà-ÿ][-‐]$/.test(q.t) ? q.t.slice(0, -1) + c.t.trim() : q.t + ' ' + c.t.trim(); }
    return clean(cs.sort((a, b) => a.x - b.x).map(c => c.t).join('  '));
  }
  // tables are read twice, down the columns and across the page, because either may be how the page is laid out
  function tables(B, out) {
    const wBy = new Map(), aBy = new Map(), keep = (by, x, full) => { const k = plain(x.name), o = by.get(k); if (!o || (full && !o.full)) by.set(k, {full, x}); };
    for (const ls of [B.lines, B.wide]) ls.forEach((l, i) => {
      if (l.head || !/\d+d\d+|\b1\d?\b|\b20\b/.test(l.t)) return;
      for (const t of new Set([whole(ls, i), clean(l.t)])) {
        if (t.length > 190 || !/^[A-ZÀ-Ý]/.test(t)) continue; let m = t.match(/^((?:(?:Crossbow|Besta), )?[^\d.:;,]{2,34}?)((?:\s+[\d.,]+\s*(?:cp|sp|ep|gp|pp|po|pc|pe|pl))?)\s+(\d{1,2}d\d{1,2}|1)\s+(?:de\s+)?(slashing|piercing|bludgeoning|cortante|perfurante|concuss[ãa]o|contundente)\b(?!\s+(?:damage|dano))(.*)$/i);
        if (m && m[1].trim().split(' ').length < 6) { const rest = m[5], wt = rest.match(/([\d.,/]+)\s*(lb|kg)/i), mas = rest.match(MASTER)?.[1] || '', cost = COST.test(rest) || !!m[2]; if (!wt && !mas && !cost && !PROP.test(rest)) continue; const note = clean(rest.replace(/([\d.,/]+)\s*(lb|kg)s?\b\.?/i, '').replace(COST, '').replace(MASTER, '').replace(/(^|\s)[—–](?=\s|$)/g, ' ').replace(/\s+,/g, ',')).replace(/^[\s,]+|[\s,]+$/g, ''); if (/\b(deals?|your|takes?|causa|seu|sua)\b/i.test(m[1])) continue; keep(wBy, {name: title(m[1].replace(/^(?:(?:Simple|Martial) (?:Melee|Ranged) Weapons|Armas (?:Simples|Marciais) (?:Corpo a Corpo|[àa] Dist[âa]ncia))\s+/i, '').replace(/^(\w+), (\w+)$/, (_, a, b) => b[0].toUpperCase() + b.slice(1) + ' ' + a.toLowerCase())), p: l.p, dmg: m[3], type: TYPES.find(([r]) => r.test(m[4]))[1], kind: /ammunition|muni[çc][ãa]o/i.test(rest) || /^(dart|dardo)/i.test(t) ? 'r' : /finesse|acuidade/i.test(rest) ? 'f' : '', note, mas, wt: wt ? weight(wt) : 0}, !!wt && cost); break; }
        m = t.match(/^([^\d.:;,]{3,34}?)(?:\s+[\d.,]+\s*(?:cp|sp|ep|gp|pp|po|pc|pe|pl))?\s+(1\d|20)\s*(\+\s*(?:Dex|modificador de Des|mod\.? (?:de )?Des|Des)\w*\.?(?:\s*modifier)?(?:\s*\((?:max|m[áa]x)[^)\d]*(\d)\))?)?(?=\s|$)(.*)$/i);
        if (m && (m[3] || /^\s+(?:Str|For|—|–|-)/.test(m[5])) && /lb|kg|—|–|gp|po/i.test(m[5])) { keep(aBy, {name: title(m[1]), p: l.p, base: +m[2], dex: m[3] ? m[4] ? +m[4] : null : 0}, /lb|kg/i.test(m[5])); break; }
      }
    });
    out.weapon = [...wBy.values()].map(o => o.x); out.armor = [...aBy.values()].map(o => o.x); for (const k of ['weapon', 'armor']) out[k] = out[k].filter(a => !out[k].some(b => b != a && b.p == a.p && b.name.startsWith(a.name + ' ') && b.base == a.base && b.dmg == a.dmg && !b.wt == !a.wt));
  }
  const weight = m => { const v = m[1].includes('/') ? m[1].split('/')[0] / m[1].split('/')[1] : +m[1].replace(',', '.'); return /kg/i.test(m[2]) ? Math.round(v * 2) : v; };
  return {layout, convert, plain, clean};
})();
if (typeof module == 'object') module.exports = BookRead;

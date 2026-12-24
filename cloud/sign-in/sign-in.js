// The screens before the world opens: signing in, choosing your own password, and the master's first account.
// A password never leaves this page. It's turned into a key here, slowly on purpose, so that a stolen copy of the server's data can't be guessed quickly.
const SignIn = (() => {
  const clean = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, '.');
  const okUser = u => /^[a-z0-9][a-z0-9._-]{1,23}$/.test(u);
  async function key(user, password) {
    const b = s => new TextEncoder().encode(s.normalize('NFC')), k = await crypto.subtle.importKey('raw', b(password), 'PBKDF2', false, ['deriveBits']);
    return [...new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: b('rpg-world/' + user), iterations: 600000}, k, 256))].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  // a first password that is easy to read out loud: no letters or numbers that look alike
  function starter() { const a = 'abcdefghjkmnpqrstuvwxyz23456789', o = []; while (o.length < 10) { const [n] = crypto.getRandomValues(new Uint8Array(1)); if (n < 248) o.push(a[n % 31]); } return o.slice(0, 5).join('') + '-' + o.slice(5).join(''); }
  const weak = (p, user, least) => p.length < least ? `Use at least ${least} characters.` : clean(p).includes(user) || /^(.)\1+$/.test(p) || /^(12345678|password|senha|qwerty|abc123|dungeons|velhaera|velha.era)/i.test(p) ? 'That one is too easy to guess. Try three or four words together.' : '';
  const post = (p, d = {}) => fetch('/api/' + p, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(d)});
  const SLOW = 'Too many tries. Wait a few minutes, then try again.', LOST = 'The world can’t be reached right now. Check your connection and try again.';

  // change your own password. old: the one in use, when it's asked for
  async function change({user, password, old, least = 8}) {
    user = clean(user); if (!okUser(user)) return 'Use 2 to 24 letters or numbers for the username.'; const w = weak(password, user, least); if (w) return w;
    try { const r = await post('password', {user, key: await key(user, password), ...(old != null ? {old: await key(user, old)} : {})}), e = r.ok ? '' : (await r.json().catch(() => ({}))).error; if (r.ok) try { sessionStorage.removeItem('easy'); } catch { } return r.ok ? '' : {wrong: 'The current password isn’t right.', slow: SLOW, same: 'Choose a different password from the one you were given.', taken: 'Someone else has that username.', signin: 'You were signed out. Reload the page and sign in again.'}[e] || LOST; } catch { return LOST; }
  }

  const KIND = {
    in: {lead: 'Sign in to enter the world', go: 'Enter', busy: 'Opening the gate', user: 1, pass: 'Password', auto: 'current-password', foot: 'The master makes the accounts. If you have none, or forgot your password, ask them.'},
    starter: {lead: 'Choose your own password', go: 'Save and enter', busy: 'Saving', pass: 'New password', auto: 'new-password', foot: 'At least 8 characters. Only you will know it.'},
    master: {lead: 'Create your master account', go: 'Save and enter', busy: 'Saving', user: 1, pass: 'Password', auto: 'new-password', later: 1, foot: 'From now on you sign in with these. Keep your private link somewhere safe: if you forget the password, it lets you back in to choose a new one.'}
  };
  // shows a screen and answers once the person is through it
  function screen(kind, {note = '', name = '', user = ''} = {}) {
    const k = KIND[kind], d = document.createElement('div'); d.id = 'gate'; document.getElementById('gate')?.remove();
    d.innerHTML = `<form novalidate><h1>Velha Era</h1><h2></h2><p class="note" role="alert" hidden></p>${k.user ? '<label><span>Username</span><input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="40"></label>' : '<input name="username" autocomplete="username" hidden>'}<label><span></span><span class="pw"><input name="password" type="password" maxlength="200"><button type="button" class="see" aria-pressed="false">Show</button></span></label><button class="enter"></button>${k.later ? '<button type="button" class="later">Later</button>' : ''}<small></small></form>`;
    const f = d.querySelector('form'), say = d.querySelector('.note'), u = f.username, p = f.password, b = d.querySelector('.enter'), see = d.querySelector('.see'), tell = t => { say.hidden = !t; say.textContent = t; };
    d.querySelector('h2').textContent = name ? `${name}, ${k.lead[0].toLowerCase()}${k.lead.slice(1)}` : k.lead; f.querySelectorAll('label > span:first-child')[k.user ? 1 : 0].textContent = k.pass; p.autocomplete = k.auto; b.textContent = k.go; d.querySelector('small').textContent = k.foot; u.value = user; if (kind == 'master') { u.value = 'lukenthemaster'; u.readOnly = true; } tell(note);
    see.onclick = () => { const on = p.type == 'password'; p.type = on ? 'text' : 'password'; see.textContent = on ? 'Hide' : 'Show'; see.setAttribute('aria-pressed', on); p.focus(); };
    document.body.append(d); (k.user && !u.value ? u : p).focus({preventScroll: true});
    return new Promise(done => {
      if (k.later) d.querySelector('.later').onclick = () => { d.remove(); done(false); };
      f.onsubmit = async e => {
        e.preventDefault(); if (b.disabled) return; const who = clean(u.value); if (!who) { tell('Type your username.'); return u.focus(); } if (!p.value) { tell('Type your password.'); return p.focus(); }
        b.disabled = true; b.textContent = k.busy + '…'; tell(''); let bad = '';
        if (kind == 'in') { try { const r = okUser(who) ? await post('login', {user: who, key: await key(who, p.value)}) : {status: 403}; bad = r.ok ? '' : r.status == 429 ? SLOW : r.status == 403 ? 'That username and password don’t match.' : LOST; } catch { bad = LOST; } }
        else bad = await change({user: who, password: p.value, least: kind == 'master' ? 10 : 8});
        if (!bad && kind == 'in') try { weak(p.value, who, 8) ? sessionStorage.setItem('easy', who) : sessionStorage.removeItem('easy'); } catch { }
        if (bad) { b.disabled = false; b.textContent = k.go; tell(bad); p.select(); return p.focus(); } d.classList.add('through'); setTimeout(() => d.remove(), 600); done(true);
      };
    });
  }
  // a plain message, for when signing in again isn't the answer
  function stop(text) { const d = document.createElement('div'); d.id = 'gate'; d.innerHTML = '<form><h1>Velha Era</h1><p class="note"></p></form>'; d.querySelector('p').textContent = text; document.getElementById('gate')?.remove(); document.body.append(d); }
  // true after signing in with a password that anyone could guess
  const easy = () => { try { return !!sessionStorage.getItem('easy'); } catch { return false; } };
  return {easy, clean, okUser, key, starter, change, screen, stop, post};
})();

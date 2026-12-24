// Loaded before every test (see run.js): on a Mac, use the Chrome that is installed there instead of /usr/bin/google-chrome.
// The site opens in Portuguese for the group; the tests were written for the English texts, so a test page starts in English
// unless it has already chosen a language.
const M = require('module'), load = M._load, MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
M._load = function (id, ...a) {
  const m = load.call(this, id, ...a);
  if (/playwright$/.test(id) && !m._chromePath) {
    m._chromePath = true; const go = m.chromium.launch.bind(m.chromium);
    m.chromium.launch = async (o = {}, ...r) => {
      const b = await go(process.platform == 'darwin' && o.executablePath == '/usr/bin/google-chrome' ? {...o, executablePath: MAC} : o, ...r), nc = b.newContext.bind(b);
      b.newContext = async (...x) => { const c = await nc(...x); await c.addInitScript(() => { try { if (!localStorage.getItem('rpg-lang')) localStorage.setItem('rpg-lang', 'en'); } catch { } }); return c; };
      return b;
    };
  }
  return m;
};

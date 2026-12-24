// npm test runs everything, npm test -- play dice-server runs only those. Each test gets its own empty copy of the site.
// The browser tests need Chromium once: npx playwright install chromium
const fs = require('fs'), os = require('os'), path = require('path'), {spawn, execFileSync} = require('child_process'), root = path.join(__dirname, '..');
const PLAIN = ['rules', 'kinds']; // these need no server
const SERVER = ['server', 'dice-server', 'books-server', 'login', 'browser', 'play', 'table', 'guide prepare', 'guide play', 'dice-browser', 'cutscenes', 'closeup walk', 'closeup view', 'closeup play', 'looks', 'lang', 'ending', 'maps', 'world'];
const want = process.argv.slice(2), pick = l => l.filter(t => !want.length || want.includes(t) || want.includes(t.split(' ')[0]));
fs.mkdirSync('/tmp', {recursive: true}); // the tests leave their pictures here
const seed = JSON.parse(fs.readFileSync(path.join(root, 'example/world.json'))), data = {}; for (const k in seed) { const [c, i] = k.split('/'); (data[c] ||= []).push({...seed[k], id: i}); } data.locals.find(m => m.id == 'prison').fog = true;
fs.writeFileSync('/tmp/backup.json', JSON.stringify({app: 'rpg', v: 1, data}));
const run = (args, env = {}) => new Promise(ok => { let out = ''; const p = spawn(process.execPath, args, {cwd: __dirname, env: {...process.env, ...env}}), t = setTimeout(() => p.kill(), 300000); for (const s of [p.stdout, p.stderr]) s.on('data', b => out += b); p.on('exit', c => { clearTimeout(t); ok([c, out]); }); });
const failed = [], say = (t, [c, out]) => { console.log(c === 0 ? 'ok    ' : 'FAILED', t); if (c !== 0) { failed.push(t); console.log(out.slice(-1500)); } };
async function one(t, port) {
  const [name, part] = t.split(' '), dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'velha-')), 'data'), srv = spawn(process.execPath, [path.join(root, 'start.js'), '--port', port, '--data', dir, '--empty', '--once'], {stdio: ['ignore', 'pipe', 'pipe']});
  let log = ''; const up = await new Promise(ok => { srv.stdout.on('data', b => /Ready/.test(log += b) && ok(true)); srv.stderr.on('data', b => log += b); srv.on('exit', () => ok(false)); });
  const args = name == 'guide' ? ['', part] : part ? [part] : [];
  say(t, up ? await run(['-r', './chrome-path.js', ...(name == 'login' ? [] : ['-r', './test-setup.js']), `test-${name}.js`, port, ...args], name == 'table' ? {NOFX: '1'} : {}) : [1, log]);
  srv.kill(); await new Promise(r => setTimeout(r, 500)); fs.rmSync(path.dirname(dir), {recursive: true, force: true, maxRetries: 5});
}
(async () => {
  for (const t of pick(PLAIN)) say(t, await run([`test-${t}.js`]));
  const list = pick(SERVER); let port = +process.env.PORT || 8800; for (const t of list) await one(t, port++);
  console.log(failed.length ? `\n${failed.length} failed: ${failed.join(', ')}` : '\nAll passed'); process.exit(failed.length ? 1 : 0);
})();

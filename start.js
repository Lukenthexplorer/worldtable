// Runs the whole site on this computer: npm start
// Options: --port 8787, --data FOLDER (where the world is saved), --empty (no example world), --once (don't watch for changes)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), {spawn, execFileSync} = require('child_process'), WS = require('ws');
const arg = (n, or) => { const i = process.argv.indexOf('--' + n); return i < 0 ? or : process.argv[i + 1]; }, has = n => process.argv.includes('--' + n);
const PORT = +arg('port', 8787), DATA = path.resolve(arg('data', path.join(__dirname, '.local'))), cloud = path.join(__dirname, 'cloud');
// The master's key on your own computer. It opens nothing on the real site.
const MASTER = 'masterlinkmasterlinkmasterlink00', wrangler = path.join(path.dirname(require.resolve('wrangler/package.json')), 'bin/wrangler.js');
const env = {...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true'}, sent = new Set(), fresh = !fs.existsSync(DATA);

// builds cloud/public and saves the files that changed where the local server reads them
function build() {
  execFileSync(process.execPath, [path.join(cloud, 'build.js')], {stdio: ['ignore', 'ignore', 'inherit']});
  const {files} = JSON.parse(fs.readFileSync(path.join(cloud, 'src/files.json'))), todo = Object.entries(files).filter(([, [h]]) => !sent.has(h)); if (!todo.length) return 0;
  fs.mkdirSync(DATA, {recursive: true}); const list = path.join(DATA, 'upload.json');
  fs.writeFileSync(list, JSON.stringify(todo.map(([f, [h]]) => ({key: h, value: fs.readFileSync(path.join(cloud, 'public', f)).toString('base64'), base64: true}))));
  try { execFileSync(process.execPath, [wrangler, 'kv', 'bulk', 'put', list, '--binding', 'FILES', '--local', '--persist-to', DATA], {cwd: cloud, env, stdio: ['ignore', 'ignore', 'inherit']}); } finally { fs.rmSync(list, {force: true}); }
  for (const [, [h]] of todo) sent.add(h); return todo.length;
}
// puts example/mundo.json (the example world in Portuguese; the tests keep using world.json) into a new, empty world
function example() {
  return new Promise((ok, no) => {
    const world = JSON.parse(fs.readFileSync(path.join(__dirname, 'example/mundo.json'))), keys = Object.keys(world), w = new WS(`ws://localhost:${PORT}/api/live`, {headers: {cookie: 'seat=' + MASTER}}); let i = -1;
    const next = () => { if (++i == keys.length) { w.close(); return ok(); } w.send(JSON.stringify({op: 'set', k: keys[i], d: world[keys[i]], n: i + 1})); };
    w.on('error', no); w.on('message', b => { const m = JSON.parse(b); if (m.t == 'hello') next(); else if (m.n == i + 1) m.t == 'ok' ? next() : no(Error(keys[i] + ': ' + m.code)); });
  });
}
// a new world on this computer starts with the master's login: lukenthemaster / admin123 (only here, never on the real site)
async function login(user = 'lukenthemaster', password = 'admin123') {
  const key = crypto.pbkdf2Sync(password.normalize('NFC'), 'rpg-world/' + user, 600000, 32, 'sha256').toString('hex');
  const r = await fetch(`http://localhost:${PORT}/api/password`, {method: 'POST', headers: {'content-type': 'application/json', cookie: 'seat=' + MASTER}, body: JSON.stringify({user, key})});
  if (!r.ok) throw Error('master login: ' + r.status);
}
(async () => {
  console.log('Building the site...'); build();
  const server = spawn(process.execPath, [wrangler, 'dev', '--local', '--port', PORT, '--inspector-port', PORT + 1000, '--persist-to', DATA, '--var', 'MASTER_HASH:' + crypto.createHash('sha256').update(MASTER).digest('hex'), '--log-level', 'warn'], {cwd: cloud, env, stdio: ['ignore', 'inherit', 'inherit']});
  const stop = () => { server.kill(); process.exit(); }; process.on('SIGINT', stop); process.on('SIGTERM', stop); server.on('exit', c => process.exit(c ?? 0));
  for (let n = 0; ; n++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { if (n > 120) { console.error('The server did not start.'); stop(); } await new Promise(r => setTimeout(r, 500)); } }
  if (fresh && !has('empty')) await example();
  if (fresh) await login();
  console.log(`\nReady. Open http://localhost:${PORT}/ and sign in as the master: lukenthemaster / admin123\n(or use the master link: http://localhost:${PORT}/#join=${MASTER})\n`);
  if (has('once')) return;
  console.log('Save a file, then reload the page to see the change. Ctrl+C stops it.');
  let t; const later = () => { clearTimeout(t); t = setTimeout(() => { try { const n = build(); if (n) console.log(new Date().toLocaleTimeString(), n == 1 ? '1 file updated' : n + ' files updated'); } catch (e) { console.error('Not updated:', e.message); } }, 300); };
  for (const d of ['site', 'cloud/sign-in', 'cloud/cloud.js', 'cloud/build.js']) fs.watch(path.join(__dirname, d), {recursive: true}, later);
})().catch(e => { console.error(e); process.exit(1); });

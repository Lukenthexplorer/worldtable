// Puts the current code online: npm run publish-site. Needs CLOUDFLARE_API_TOKEN from the account that owns the site. The saved world is not touched.
const path = require('path'), fs = require('fs'), {execFileSync} = require('child_process');
process.env.CLOUDFLARE_API_TOKEN ||= 'placeholder'; // some machines add the real token on the way out
const run = (f, ...a) => execFileSync(process.execPath, [f, ...a], {cwd: __dirname, stdio: 'inherit', env: {...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1', WRANGLER_SEND_METRICS: 'false'}});
(async () => {
  let A = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!A) { const r = JSON.parse(execFileSync(process.execPath, ['-e', 'fetch("https://api.cloudflare.com/client/v4/accounts",{headers:{authorization:"Bearer "+process.env.CLOUDFLARE_API_TOKEN}}).then(r=>r.text()).then(t=>process.stdout.write(t))'], {env: {...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1'}})); if (!r.result?.length) throw Error('Cloudflare refused the token'); A = process.env.CLOUDFLARE_ACCOUNT_ID = r.result[0].id; }
  const space = fs.readFileSync(path.join(__dirname, 'wrangler.toml'), 'utf8').match(/binding = "FILES"\s+id = "(\w+)"/)[1];
  run('build.js'); run('upload.js', 'live', A, space); run(path.join(path.dirname(require.resolve('wrangler/package.json')), 'bin/wrangler.js'), 'deploy');
})().catch(e => { console.error(e.message); process.exit(1); });

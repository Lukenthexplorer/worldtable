// Saves the site's files where the Worker reads them, only the ones Cloudflare doesn't have yet. Used by publish.js: node upload.js live ACCOUNT NAMESPACE
const fs = require('fs'), path = require('path'), {files} = require('./src/files.json'), [, , mode, a, b] = process.argv, read = f => fs.readFileSync(path.join(__dirname, 'public', f));
const base = `https://api.cloudflare.com/client/v4/accounts/${a}/storage/kv/namespaces/${b}`, headers = {authorization: 'Bearer ' + (process.env.CLOUDFLARE_API_TOKEN || 'placeholder')};
(async () => {
  const l = await (await fetch(base + '/keys?limit=1000', {headers})).json(); if (!l.success) throw Error(JSON.stringify(l.errors)); const have = new Set(l.result.map(k => k.name)); let n = 0;
  for (const [f, [h]] of Object.entries(files)) { if (have.has(h)) continue; const r = await fetch(`${base}/values/${h}`, {method: 'PUT', headers, body: read(f)}); if (!r.ok) throw Error(f + ' ' + r.status + ' ' + (await r.text()).slice(0, 300)); have.add(h); n++; }
  console.log(n + ' files uploaded');
})().catch(e => { console.error(e); process.exit(1); });

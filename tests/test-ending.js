// A session with a master and two players, then the page after it. usage: node -r ./test-setup.js test-ending.js PORT, from cloud/, on an empty local copy
const {chromium} = require('playwright'), a = require('assert'), fs = require('fs'), B = 'http://localhost:' + process.argv[2] + '/', seed = JSON.parse(fs.readFileSync(__dirname + '/../example/world.json')), data = {};
for (const k in seed) { const [c, i] = k.split('/'); (data[c] ||= []).push({...seed[k], id: i}); } const file = '/tmp/ending-world.json'; fs.writeFileSync(file, JSON.stringify({app: 'rpg', v: 1, data}));
(async () => {
  const br = await chromium.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox']}), errs = [], mk = async (n, w, h) => { const p = await (await br.newContext({viewport: {width: w, height: h}})).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(n + ': ' + e.message)); return p; };
  const g = await mk('master', 1300, 800), p = await mk('ana', 1200, 760), q = await mk('bo', 390, 800), W = ms => g.waitForTimeout(ms), page = p => p.textContent('#page'), roll = (p, l, e) => p.evaluate(async ([l, e]) => { const r = await roll(l, e); return r?.total; }, [l, e]);
  await g.goto(B + '#join=masterlinkmasterlinkmasterlink00'); await W(1200); await g.setInputFiles('#restore', file); await g.waitForFunction(() => document.querySelector('#status').textContent == 'Saved' && Store.all('tokens').length > 70, null, {timeout: 20000});
  const link = (n, c) => g.evaluate(async ([n, c]) => S.db.link(await S.db.person({name: n, group: 'exhelland', chars: [c]})), [n, c]); await p.goto(B + '#join=' + await link('Ana', 'exspy')); await q.goto(B + '#join=' + await link('Bo', 'exguard')); await W(1200);
  await roll(p, 'Before the session', '1d20 + 90'); await W(400);
  const start = async () => { await g.evaluate(() => { A.playStart('exhelland'); if (!playing()) A.playGo(); }); await W(2500); }, end = async t => { await g.evaluate(() => A.playEnd()); if (t) await g.fill('#pe-end', t); await g.click('#pend .main'); await W(1500); };
  await start(); const hit = await roll(p, 'Dagger damage', '2d4 + 3'); await roll(q, 'Stealth check', '1d20 + 5'); await W(600); await end('The door closed <b>behind</b> them.');
  for (const x of [p, q]) { a.equal(await x.evaluate(() => location.hash), '#play'); const t = await page(x); a.match(t, /End of session 4/); a.ok(t.includes('The door closed <b>behind</b> them.'), t); a.ok(t.includes(`Biggest hit: ${hit} with Dagger`), t); a.ok(!t.includes('Before the session')); a.ok(await x.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  await W(1500); await p.screenshot({path: '/tmp/ending-computer.png'}); await q.screenshot({path: '/tmp/ending-phone.png'});
  a.ok(!/End of session/.test(await g.evaluate(() => { location.hash = 'play'; return playView() + ''; })), 'the master still gets the start page');
  await p.goto('about:blank'); await p.goto(B + '#play'); await W(1500); await p.evaluate(() => { location.hash = 'play'; }); await W(400); a.match(await page(p), /End of session 4/, 'still there after a reload');
  await start(); await end(''); a.match(await page(p), /End of session 5/); a.match(await page(p), /closes the book/); a.ok(!/Biggest hit/.test(await page(p)), 'the last evening’s rolls are not repeated');
  a.deepEqual(errs, []); console.log('ending ok'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });

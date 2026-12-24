// Copies the app into public/ and adds the parts only the hosted version needs.
const fs = require('fs'), path = require('path'), src = path.join(__dirname, '../site'), out = path.join(__dirname, 'public');
// sign-in/ holds the screens before the world opens
fs.rmSync(out, {recursive: true, force: true}); fs.cpSync(src, out, {recursive: true}); fs.copyFileSync(path.join(__dirname, 'cloud.js'), path.join(out, 'cloud.js')); fs.cpSync(path.join(__dirname, 'sign-in'), path.join(out, 'sign-in'), {recursive: true});
let h = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
h = h.replace(/<meta name="claude:search"[^>]*>\n/, '<meta name="robots" content="noindex">\n<link rel="icon" href="data:,">\n').replace(/<title>[^<]*<\/title>/, '<title>Our world</title>').replace('<claude-header class="top">', '<header class="top">').replace('</claude-header>', '</header>').replace('<script src="store.js"></script>', '<script src="store.js"></script><script src="sign-in/sign-in.js"></script><script src="cloud.js"></script>').replace('</head>', '<link rel="stylesheet" href="sign-in/sign-in.css"></head>');
h = h.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '<link rel="stylesheet" href="fonts/fonts.css">');
const face = (n, w, f) => `@font-face{font-family:"${n}";font-weight:${w};font-display:swap;src:url(${f}) format("woff2")}\n`; fs.cpSync(path.join(__dirname, 'fonts'), path.join(out, 'fonts'), {recursive: true});
fs.writeFileSync(path.join(out, 'fonts/fonts.css'), face('Atkinson Hyperlegible', 400, 'atkinson-hyperlegible-latin-400-normal.woff2') + face('Atkinson Hyperlegible', 700, 'atkinson-hyperlegible-latin-700-normal.woff2') + face('Pixelify Sans', 500, 'pixelify-sans-latin-500-normal.woff2') + face('Pixelify Sans', 600, 'pixelify-sans-latin-600-normal.woff2'));
if (/https?:\/\//.test(h)) throw Error('index.html loads something from another site');
if (!h.includes('cloud.js') || h.includes('claude')) throw Error('index.html changed, check the replacements'); fs.writeFileSync(path.join(out, 'index.html'), h);
const headers = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000'
};
const TYPES = {html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', wasm: 'application/wasm', bin: 'application/octet-stream', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8'};
const files = {}; for (const f of fs.readdirSync(out, {recursive: true}).sort()) { const q = path.join(out, f); if (!fs.statSync(q).isFile()) continue; files[f] = [require('crypto').createHash('sha256').update(fs.readFileSync(q)).digest('hex').slice(0, 32), TYPES[path.extname(f).slice(1)] || 'application/octet-stream']; }
fs.writeFileSync(path.join(__dirname, 'src/files.json'), JSON.stringify({headers, files}));
const m = JSON.parse(fs.readFileSync(path.join(src, 'sprites/manifest.json'))); fs.writeFileSync(path.join(__dirname, 'src/blocks.json'), JSON.stringify(Object.fromEntries(m.filter(x => x.b).map(x => [x.id, x.t || [1, 1]]))));
console.log('built');

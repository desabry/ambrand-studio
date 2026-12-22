// Runs after `next build`: writes out/sw.js, which keeps a full copy of the dashboard on the device
// so it opens without a connection. The version follows the files, so each upload replaces the copy.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const out = path.join(root, 'out');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

// The PDF fonts, the logo and the server settings travel with the system, so it needs nothing from the public site.
for (const f of ['fonts', 'images/brand/mark-512.png', 'images/brand/favicon-64.png', 'images/brand/cases/ambrand-horizontal-light.svg', 'images/brand/cases/ambrand-horizontal-red.svg'])
  fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true, filter: (s) => fs.statSync(s).isDirectory() || !/\.(txt|md|zip)$/i.test(s) });
fs.copyFileSync(path.join(__dirname, 'system.htaccess'), path.join(out, '.htaccess'));

const files = walk(out).filter((f) => !/(^|\/)(sw\.js|404\.html|\.htaccess)$|\/404\/|_not-found/.test(f) && !(f.endsWith('.txt') && !f.endsWith('google-sheet-script.txt')));
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
const url = (f) => base + '/' + path.relative(out, f).split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1');
const list = files.map(url).sort();
const hash = crypto.createHash('sha256');
for (const f of files.sort()) hash.update(f.slice(out.length)).update(fs.readFileSync(f));
const sw = fs.readFileSync(path.join(__dirname, 'sw.template.js'), 'utf8')
  .replaceAll('__BASE__', base).replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('"__FILES__"', () => JSON.stringify(list));
fs.writeFileSync(path.join(out, 'sw.js'), sw);
console.log(`sw.js: ${list.length} files kept for offline use`);

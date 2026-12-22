// Runs after `next build`: writes out/sw.js, which keeps a full copy of the dashboard on the device
// so it opens without a connection. The version follows the files, so each upload replaces the copy.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const out = path.join(root, 'out');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

const files = walk(out).filter((f) => !/(^|\/)(sw\.js|404\.html)$|\/404\/|_not-found/.test(f) && !(f.endsWith('.txt') && !f.endsWith('google-sheet-script.txt')));
const url = (f) => '/admin/' + path.relative(out, f).split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1');
// Used by the dashboard but served from the public site: PDF fonts and the logo.
const shared = [...walk(path.join(root, 'fonts')).filter((f) => /\.(ttf|otf)$/.test(f)), ...['images/brand/mark-512.png', 'images/brand/cases/ambrand-horizontal-light.svg', 'images/brand/favicon-64.png'].map((f) => path.join(root, f))];

const list = [...files.map(url), ...shared.map((f) => '/' + path.relative(root, f).split(path.sep).join('/'))].sort();
const hash = crypto.createHash('sha256');
for (const f of [...files, ...shared].sort()) hash.update(f.slice(root.length)).update(fs.readFileSync(f));
const sw = fs.readFileSync(path.join(__dirname, 'sw.template.js'), 'utf8')
  .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('"__FILES__"', () => JSON.stringify(list));
fs.writeFileSync(path.join(out, 'sw.js'), sw);
console.log(`sw.js: ${list.length} files kept for offline use`);

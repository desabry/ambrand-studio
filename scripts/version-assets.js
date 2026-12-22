/**
 * Adds ?v=<content hash> to the local CSS and JS links in the public HTML pages,
 * so browsers fetch a file again as soon as it changes.
 * Run before building the upload zip: node scripts/version-assets.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
for (const page of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) {
    const file = path.join(root, page);
    const html = fs.readFileSync(file, 'utf8');
    const out = html.replace(/((?:src|href)=")(\/?(?:css|js)\/[^"?]+\.(?:css|js))(?:\?v=[^"]*)?"/g, (all, attr, url) => {
        const asset = path.join(root, url);
        if (!fs.existsSync(asset)) { console.warn(page + ': missing ' + url); return all; }
        const hash = crypto.createHash('sha256').update(fs.readFileSync(asset)).digest('hex').slice(0, 8);
        return attr + url + '?v=' + hash + '"';
    });
    if (out !== html) { fs.writeFileSync(file, out); console.log('updated ' + page); }
}

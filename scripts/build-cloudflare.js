/**
 * Builds dist/ for Cloudflare: the public HTML site at / and the admin dashboard
 * (static Next.js export) at /admin. Run by `wrangler deploy` (see wrangler.jsonc).
 * Only the files listed here are published, never the whole repository.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const PUBLIC_DIRS = ['css', 'js', 'images', 'fonts'];

// Wrangler loads .env, which sets NODE_ENV=development; Next.js refuses to build with it.
execSync('npm run admin:build', {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
});

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);

const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
for (const file of [...pages, 'favicon.ico']) {
    fs.copyFileSync(path.join(root, file), path.join(dist, file));
}
for (const dir of PUBLIC_DIRS) {
    fs.cpSync(path.join(root, dir), path.join(dist, dir), { recursive: true });
}
fs.cpSync(path.join(root, 'out'), path.join(dist, 'admin'), { recursive: true });

// Same security headers as .htaccess, which Cloudflare does not read.
fs.writeFileSync(path.join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
`);

console.log('Cloudflare files ready in dist/');

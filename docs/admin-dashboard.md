# Admin dashboard

The dashboard is the Next.js app in `app/`, exported as static files and served at
`/admin` on the same host as the public site.

- Build: `npm install && npm run admin:build` → static files in `out/`.
- Deploy: upload the contents of `out/` to `htdocs/admin/` on InfinityFree.
- Cloudflare: `npx wrangler deploy` builds the public site and the dashboard into `dist/`
  (`scripts/build-cloudflare.js`) and publishes it as static files (`wrangler.jsonc`).
- Data and security live in Supabase (`supabase/migrations/`). Every table has Row
  Level Security; the browser only holds the publishable key.
- Sign-in: Supabase email + password. New sign-ups are closed in Supabase Auth;
  the owner creates accounts and sets roles (owner, designer, finance, pending).
- Hidden entry from the public site: triple-click the footer wordmark or press
  Ctrl+Shift+A → `/admin/`.
- Visits: the public site calls `track_view()` on each page load (no cookies, a
  daily hashed visitor id, no IP stored).

Stages: 1 security ✓ · 2 shell + Overview ✓ · 3 Projects + Media · 4 Messages + Pages ·
5 Analytics + Settings · 6 testing and delivery.

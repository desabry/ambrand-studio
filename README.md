# Ambrand Studio

Website for Ambrand Studio, a branding and design studio. **Let's Make WOW.**

## What's in this repo

| Part | Files | Run with |
| --- | --- | --- |
| Public website (static HTML) | `index.html`, `works.html`, `work-details.html`, `about.html`, `community.html`, `logo-gallery.html`, `404.html` | `npm run server` → http://localhost:3000 |
| Studio dashboard (hidden) | `auth.html`, `dashboard.html`, `js/dashboard.js` | same server, `/auth` |
| Invoice module (Next.js) | `app/`, `components/invoices/`, `lib/` | `npm run dev` / `npm run build` |

## Public website

- **Design system:** everything lives in `css/site.css` (dark theme, brand red `#DA1F26`, Outfit + Inter, Tajawal for Arabic).
- **Behaviour:** `js/site.js` (header, mobile menu, animations, contact form, language switch).
- **English / Arabic:** every translatable element has a `data-i18n` key. The text for both languages is in `js/i18n.js`. The visitor's choice is remembered.
- **Portfolio:** built-in projects are in `js/projects.js`. If Supabase is reachable and the `projects` table has published projects, those are shown instead. Project pages use `work-details.html?id=<project id>`.
- **Contact form:** saves to the Supabase `messages` table (shown in the dashboard). If Supabase is unavailable it falls back to `POST /api/contact` on the Express server.
- **Hidden dashboard entry:** triple-click the footer logo, or press `Ctrl+Shift+A`.

## Animations (GSAP)

GSAP is installed (`npm install gsap`, v3.15). The static pages can load it from the Express server:

```html
<script src="/vendor/gsap/gsap.min.js"></script>
<script src="/vendor/gsap/ScrollTrigger.min.js"></script>
```

If the site is hosted without the Express server, use the pinned CDN instead:
`https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js`.

## Server (`server.js`)

Contact form messages are saved to `data/leads.jsonl` (git-ignored) and also go to the dashboard inbox (Supabase `messages`). To get them by email, copy `.env.example` to `.env` and fill in the SMTP settings and `LEADS_TO`.

Serves only `css/`, `js/`, `images/` and the public pages. `/services`, `/contact` and `/clients` redirect to the matching section of the home page. Unknown URLs get the 404 page.

## Invoice module (Next.js)

Needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`. Uses Tailwind CSS v4 (theme colours in `app/globals.css`).

# Legacy invoice module

The first Next.js invoice pages, moved here (not deleted) when `app/` became the
admin dashboard. They target tables (`invoice_items`, `clients.company_name`) that
the live Supabase project does not have, and their `[id]` routes can't be exported
as static files. Rebuild invoices as a dashboard module when needed.

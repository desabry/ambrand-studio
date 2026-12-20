-- Stage 12: company profile flipbook (pages are images made in the dashboard)
create table if not exists public.company_profile (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Company Profile' check (char_length(title) between 1 and 120),
  pdf_url text check (pdf_url is null or pdf_url ~ '^https://\S+$'),
  pages jsonb not null default '[]'::jsonb check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) <= 120),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.company_profile enable row level security;
create policy "Public reads published profile" on public.company_profile for select using (published);
create policy "Owner manages profile" on public.company_profile for all to authenticated using (public.is_owner()) with check (public.is_owner());
create or replace function public.touch_company_profile() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch_company_profile before update on public.company_profile for each row execute function public.touch_company_profile();
-- allow the profile PDF in the uploads bucket
update storage.buckets set allowed_mime_types = (select array(select distinct unnest(coalesce(allowed_mime_types, '{}') || array['application/pdf']))) where id = 'uploads';

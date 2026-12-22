-- Stage 3: richer project fields for the dashboard editor (additive only).
alter table public.projects
  add column if not exists title_ar     text,
  add column if not exists client_ar    text,
  add column if not exists services     text,
  add column if not exists services_ar  text,
  add column if not exists challenge    text,
  add column if not exists challenge_ar text,
  add column if not exists solution     text,
  add column if not exists solution_ar  text,
  add column if not exists year         text,
  add column if not exists gallery      jsonb not null default '[]'::jsonb,
  add column if not exists sort_order   integer not null default 0,
  add column if not exists featured     boolean not null default false,
  add column if not exists updated_at   timestamptz not null default now();

alter table public.projects alter column created_at set default now();
update public.projects set created_at = now() where created_at is null;

-- Basic validation in the database, not only in the browser.
alter table public.projects drop constraint if exists projects_title_len;
alter table public.projects add constraint projects_title_len check (char_length(btrim(title)) between 1 and 160);
alter table public.projects drop constraint if exists projects_year_fmt;
alter table public.projects add constraint projects_year_fmt check (year is null or year = '' or year ~ '^[0-9]{4}$');
alter table public.projects drop constraint if exists projects_gallery_array;
alter table public.projects add constraint projects_gallery_array check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 40);

create or replace function public.touch_projects_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

drop trigger if exists touch_projects_updated_at on public.projects;
create trigger touch_projects_updated_at before update on public.projects
  for each row execute function public.touch_projects_updated_at();

create index if not exists projects_public_order on public.projects (status, sort_order, created_at desc);

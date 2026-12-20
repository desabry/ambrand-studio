-- Stage 11: Logo gallery items (new logos + before/after redesigns)
create table if not exists public.logo_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('new','redesign')),
  title text not null check (char_length(title) between 1 and 120),
  title_ar text check (title_ar is null or char_length(title_ar) <= 120),
  category text check (category is null or char_length(category) <= 60),
  category_ar text check (category_ar is null or char_length(category_ar) <= 60),
  image_url text not null check (image_url ~ '^https://\S+$'),
  before_url text check (before_url is null or before_url ~ '^https://\S+$'),
  bg text check (bg is null or bg ~ '^#[0-9A-Fa-f]{6}$'),
  published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'redesign' or before_url is not null)
);
alter table public.logo_items enable row level security;
create policy "Public reads published logo items" on public.logo_items for select using (published);
create policy "Owner manages logo items" on public.logo_items for all to authenticated using (public.is_owner()) with check (public.is_owner());
create or replace function public.touch_logo_items() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch_logo_items before update on public.logo_items for each row execute function public.touch_logo_items();

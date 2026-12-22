-- Stage 10: service packages (pricing cards) for the public Packages page
create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  name_ar text check (name_ar is null or char_length(name_ar) <= 80),
  description text check (description is null or char_length(description) <= 300),
  description_ar text check (description_ar is null or char_length(description_ar) <= 300),
  price text check (price is null or char_length(price) <= 40),
  price_note text check (price_note is null or char_length(price_note) <= 40),
  price_note_ar text check (price_note_ar is null or char_length(price_note_ar) <= 40),
  features text check (features is null or char_length(features) <= 2000),
  features_ar text check (features_ar is null or char_length(features_ar) <= 2000),
  cta_label text check (cta_label is null or char_length(cta_label) <= 40),
  cta_label_ar text check (cta_label_ar is null or char_length(cta_label_ar) <= 40),
  cta_url text check (cta_url is null or cta_url ~ '^(https://|mailto:|tel:|index\.html#)\S+$'),
  highlight boolean not null default false,
  badge text check (badge is null or char_length(badge) <= 30),
  badge_ar text check (badge_ar is null or char_length(badge_ar) <= 30),
  published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.packages enable row level security;
create policy "Public reads published packages" on public.packages for select using (published);
create policy "Owner manages packages" on public.packages for all to authenticated using (public.is_owner()) with check (public.is_owner());
create or replace function public.touch_packages() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch_packages before update on public.packages for each row execute function public.touch_packages();

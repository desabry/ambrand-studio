-- Stage 8: team members for the public Our Team page
create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  name_ar text check (name_ar is null or char_length(name_ar) <= 120),
  role text check (role is null or char_length(role) <= 100),
  role_ar text check (role_ar is null or char_length(role_ar) <= 100),
  location text check (location is null or char_length(location) <= 60),
  location_ar text check (location_ar is null or char_length(location_ar) <= 60),
  bio text check (bio is null or char_length(bio) <= 400),
  bio_ar text check (bio_ar is null or char_length(bio_ar) <= 400),
  photo_url text check (photo_url is null or photo_url ~ '^https://\S+$'),
  accent text check (accent is null or accent ~ '^#[0-9A-Fa-f]{6}$'),
  published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.team_members enable row level security;
create policy "Public reads published team" on public.team_members for select using (published);
create policy "Owner manages team" on public.team_members for all to authenticated using (public.is_owner()) with check (public.is_owner());
create or replace function public.touch_team_members() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch_team_members before update on public.team_members for each row execute function public.touch_team_members();

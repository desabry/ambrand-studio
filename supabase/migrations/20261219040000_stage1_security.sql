-- Stage 1: security foundations for the Ambrand site and admin dashboard
-- Applied to project ytmdxuxzxjcfenrzkxut on 2026-12-19.

-- 1. Helper functions: fixed search_path, schema-qualified names --------------
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner') $$;

create or replace function public.is_finance()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'finance') $$;

create or replace function public.get_user_role()
returns text language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.update_updated_at_column()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

-- 2. Sign-up: profile row uses the real column, new users get no access ------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, role, email, full_name)
  values (
    new.id,
    'pending',
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3. Profiles: users can edit their name, never their role ------------------
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can view own profile" on public.profiles;

create policy "users can update own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role and not public.is_owner() then
    raise exception 'Only the owner can change roles';
  end if;
  if new.id is distinct from old.id or new.email is distinct from old.email then
    if not public.is_owner() then raise exception 'Not allowed'; end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.protect_profile_role() from public, anon, authenticated;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles
  for each row execute function public.protect_profile_role();

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('owner', 'finance', 'designer', 'pending'));

-- 4. Projects: lowercase status so the public 'published' policy matches;
--    keeps the old workflow values (idea, in progress, completed, archived) -
create or replace function public.normalize_project_status()
returns trigger language plpgsql set search_path = ''
as $$ begin new.status = lower(coalesce(new.status, 'draft')); return new; end; $$;
drop trigger if exists normalize_project_status on public.projects;
create trigger normalize_project_status before insert or update on public.projects
  for each row execute function public.normalize_project_status();
alter table public.projects drop constraint if exists projects_status_check;
update public.projects set status = lower(status) where status <> lower(status);
alter table public.projects add constraint projects_status_check check (status in ('idea', 'draft', 'in progress', 'completed', 'published', 'archived'));

-- 5. Messages: contact form inbox -------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 40),
  subject text check (subject is null or char_length(subject) <= 200),
  message text not null check (char_length(message) between 1 and 5000),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table public.messages enable row level security;
create index if not exists messages_created_at_idx on public.messages (created_at desc);

drop policy if exists "anyone can send a message" on public.messages;
create policy "anyone can send a message" on public.messages
  for insert to anon, authenticated
  with check (status = 'new' and read_at is null);
drop policy if exists "owner manages messages" on public.messages;
create policy "owner manages messages" on public.messages
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- 6. Tables that had RLS but no policies: owner only for now ----------------
drop policy if exists "owner has full access to clients" on public.clients;
create policy "owner has full access to clients" on public.clients
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner has full access to logos" on public.logos;
create policy "owner has full access to logos" on public.logos
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner has full access to testimonials" on public.testimonials;
create policy "owner has full access to testimonials" on public.testimonials
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- 7. Storage: uploads only by owner/designer, size and type limits ----------
update storage.buckets
   set file_size_limit = 52428800,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm']
 where id = 'uploads';

drop policy if exists "Authenticated users can upload files" on storage.objects;
drop policy if exists "Authenticated users can view own files" on storage.objects;
drop policy if exists "staff can list uploads" on storage.objects;
drop policy if exists "staff can upload" on storage.objects;
drop policy if exists "staff can update uploads" on storage.objects;
drop policy if exists "staff can delete own uploads" on storage.objects;
create policy "staff can list uploads" on storage.objects
  for select to authenticated
  using (bucket_id = 'uploads' and public.get_user_role() in ('owner', 'designer'));
create policy "staff can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'uploads' and public.get_user_role() in ('owner', 'designer'));
create policy "staff can update uploads" on storage.objects
  for update to authenticated
  using (bucket_id = 'uploads' and (public.is_owner() or owner_id = auth.uid()::text))
  with check (bucket_id = 'uploads' and public.get_user_role() in ('owner', 'designer'));
create policy "staff can delete own uploads" on storage.objects
  for delete to authenticated
  using (bucket_id = 'uploads' and (public.is_owner() or owner_id = auth.uid()::text));

-- Note: is_owner(), is_finance() and get_user_role() stay executable by anon and
-- authenticated on purpose. RLS policies call them as the requesting role, and they
-- only report on the caller's own profile, so exposing them leaks nothing.
-- Verified after applying (in a rolled-back transaction): new sign-ups get role
-- 'pending'; a user cannot promote themselves; visitors can send a message but
-- cannot read messages or change projects; the owner reads messages and sets roles.

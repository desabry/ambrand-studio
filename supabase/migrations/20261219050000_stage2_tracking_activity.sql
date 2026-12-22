-- Stage 2: first-party visit tracking and an activity log for the dashboard Overview.

-- 1. Page views: written only through track_view(), read only by the owner -----
create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  path text not null check (char_length(path) between 1 and 300),
  project_id text check (project_id is null or char_length(project_id) <= 100),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 200),
  visitor text not null,           -- daily hash of IP + user agent; no IP is stored
  lang text check (lang is null or lang in ('en', 'ar')),
  created_at timestamptz not null default now()
);
create index if not exists page_views_created_at_idx on public.page_views (created_at desc);
create index if not exists page_views_project_idx on public.page_views (project_id) where project_id is not null;
alter table public.page_views enable row level security;
drop policy if exists "owner reads page views" on public.page_views;
create policy "owner reads page views" on public.page_views
  for select to authenticated using (public.is_owner());

create extension if not exists pgcrypto with schema extensions;

create or replace function public.track_view(p_path text, p_project text default null, p_referrer text default null, p_lang text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  hdrs json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := split_part(coalesce(hdrs->>'x-forwarded-for', hdrs->>'x-real-ip', ''), ',', 1);
  ua text := coalesce(hdrs->>'user-agent', '');
  v text;
  ref text;
begin
  if p_path is null or char_length(p_path) = 0 or char_length(p_path) > 300 then return; end if;
  if ua ~* '(bot|crawl|spider|slurp|headless|lighthouse|preview)' then return; end if;
  v := encode(extensions.digest(ip || '|' || ua || '|' || current_date::text, 'sha256'), 'hex');
  -- one count per visitor, page and project per 30 minutes
  if exists (select 1 from public.page_views
             where visitor = v and path = p_path and coalesce(project_id, '') = coalesce(p_project, '')
               and created_at > now() - interval '30 minutes') then
    return;
  end if;
  ref := nullif(lower(substring(coalesce(p_referrer, '') from '^https?://([^/:?#]+)')), '');
  insert into public.page_views (path, project_id, referrer_host, visitor, lang)
  values (left(p_path, 300), left(p_project, 100), left(ref, 200), v,
          case when p_lang in ('en', 'ar') then p_lang end);
end;
$$;
revoke execute on function public.track_view(text, text, text, text) from public;
grant execute on function public.track_view(text, text, text, text) to anon, authenticated;

-- 2. Activity log: written by triggers, read by the owner ----------------------
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id text,
  label text,
  created_at timestamptz not null default now()
);
create index if not exists activity_log_created_at_idx on public.activity_log (created_at desc);
alter table public.activity_log enable row level security;
drop policy if exists "owner reads activity" on public.activity_log;
create policy "owner reads activity" on public.activity_log
  for select to authenticated using (public.is_owner());

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  rec record;
  act text := lower(tg_op);
  lbl text;
begin
  if tg_op = 'DELETE' then rec := old; else rec := new; end if;
  if tg_table_name = 'projects' then
    lbl := rec.title;
    if tg_op = 'UPDATE' and new.status is distinct from old.status then
      act := case when new.status = 'published' then 'published'
                  when old.status = 'published' then 'unpublished'
                  else 'status' end;
    end if;
  elsif tg_table_name = 'messages' then
    lbl := rec.name || coalesce(' · ' || nullif(rec.subject, ''), '');
    if tg_op = 'INSERT' then act := 'received'; end if;
    if tg_op = 'UPDATE' then
      if new.status is not distinct from old.status then return null; end if;
      act := new.status;
    end if;
  elsif tg_table_name = 'profiles' then
    if tg_op <> 'UPDATE' or new.role is not distinct from old.role then return null; end if;
    lbl := coalesce(rec.full_name, rec.email) || ' → ' || new.role;
    act := 'role';
  end if;
  insert into public.activity_log (actor, action, entity, entity_id, label)
  values (auth.uid(), act, tg_table_name, rec.id::text, left(lbl, 200));
  return null;
end;
$$;
revoke execute on function public.log_activity() from public, anon, authenticated;

drop trigger if exists log_projects on public.projects;
create trigger log_projects after insert or update or delete on public.projects
  for each row execute function public.log_activity();
drop trigger if exists log_messages on public.messages;
create trigger log_messages after insert or update or delete on public.messages
  for each row execute function public.log_activity();
drop trigger if exists log_profiles on public.profiles;
create trigger log_profiles after update on public.profiles
  for each row execute function public.log_activity();

-- 3. Overview numbers in one call (owner only) -------------------------------
create or replace function public.dashboard_overview(p_days int default 30)
returns json language plpgsql stable security definer set search_path = ''
as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 7), 365);
  result json;
begin
  if not public.is_owner() then raise exception 'Not allowed'; end if;
  select json_build_object(
    'days', d,
    'views', (select count(*) from public.page_views where created_at >= current_date - (d - 1)),
    'visitors', (select count(distinct visitor) from public.page_views where created_at >= current_date - (d - 1)),
    'views_prev', (select count(*) from public.page_views where created_at >= current_date - (2 * d - 1) and created_at < current_date - (d - 1)),
    'projects_total', (select count(*) from public.projects),
    'projects_published', (select count(*) from public.projects where status = 'published'),
    'messages_new', (select count(*) from public.messages where status = 'new'),
    'messages_total', (select count(*) from public.messages),
    'daily', (select coalesce(json_agg(json_build_object('day', g.day::date, 'views', coalesce(v.views, 0), 'visitors', coalesce(v.visitors, 0)) order by g.day), '[]'::json)
              from generate_series(current_date - (d - 1), current_date, interval '1 day') as g(day)
              left join (select created_at::date as day, count(*) as views, count(distinct visitor) as visitors
                         from public.page_views where created_at >= current_date - (d - 1) group by 1) v on v.day = g.day::date),
    'top_pages', (select coalesce(json_agg(t), '[]'::json) from (
                    select path, count(*) as views from public.page_views
                    where created_at >= current_date - (d - 1) group by path order by views desc limit 6) t)
  ) into result;
  return result;
end;
$$;
revoke execute on function public.dashboard_overview(int) from public, anon;
grant execute on function public.dashboard_overview(int) to authenticated;

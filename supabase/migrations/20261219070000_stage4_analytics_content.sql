-- Stage 4/5: analytics report RPC (owner only) and editable site texts.

create or replace function public.analytics_report(p_days integer default 30)
returns json language plpgsql stable security definer set search_path = '' as $$
declare
  d int := least(greatest(coalesce(p_days, 30), 7), 365);
  since date := current_date - (d - 1);
  result json;
begin
  if not public.is_owner() then raise exception 'Not allowed'; end if;
  select json_build_object(
    'days', d,
    'views', (select count(*) from public.page_views where created_at >= since),
    'visitors', (select count(distinct visitor) from public.page_views where created_at >= since),
    'views_prev', (select count(*) from public.page_views where created_at >= since - d and created_at < since),
    'visitors_prev', (select count(distinct visitor) from public.page_views where created_at >= since - d and created_at < since),
    'inquiries', (select count(*) from public.messages where created_at >= since),
    'daily', (select coalesce(json_agg(json_build_object('day', g.day::date, 'views', coalesce(v.views, 0), 'visitors', coalesce(v.visitors, 0)) order by g.day), '[]'::json)
              from generate_series(since, current_date, interval '1 day') as g(day)
              left join (select created_at::date as day, count(*) as views, count(distinct visitor) as visitors
                         from public.page_views where created_at >= since group by 1) v on v.day = g.day::date),
    'pages', (select coalesce(json_agg(t), '[]'::json) from (
                select path, count(*) as views, count(distinct visitor) as visitors from public.page_views
                where created_at >= since group by path order by views desc limit 10) t),
    'referrers', (select coalesce(json_agg(t), '[]'::json) from (
                select coalesce(nullif(referrer_host, ''), 'Direct') as source, count(*) as views from public.page_views
                where created_at >= since group by 1 order by views desc limit 8) t),
    'langs', (select coalesce(json_agg(t), '[]'::json) from (
                select coalesce(nullif(lang, ''), 'unknown') as lang, count(*) as views from public.page_views
                where created_at >= since group by 1 order by views desc limit 4) t),
    'projects', (select coalesce(json_agg(t), '[]'::json) from (
                select coalesce(p.title, v.project_id) as title, count(*) as views
                from public.page_views v left join public.projects p on p.id::text = v.project_id
                where v.created_at >= since and v.project_id is not null group by 1 order by views desc limit 8) t)
  ) into result;
  return result;
end;
$$;
revoke all on function public.analytics_report(integer) from public, anon;
grant execute on function public.analytics_report(integer) to authenticated;

-- Editable site texts. Visitors can read; only the owner can write.
create table if not exists public.site_content (
  key        text primary key check (char_length(key) between 1 and 80),
  en         text check (en is null or char_length(en) <= 4000),
  ar         text check (ar is null or char_length(ar) <= 4000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.site_content enable row level security;
drop policy if exists "anyone reads site content" on public.site_content;
create policy "anyone reads site content" on public.site_content for select to anon, authenticated using (true);
drop policy if exists "owner writes site content" on public.site_content;
create policy "owner writes site content" on public.site_content for all to authenticated using (public.is_owner()) with check (public.is_owner());

create or replace function public.touch_site_content()
returns trigger language plpgsql security definer set search_path = '' as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end; $$;
drop trigger if exists touch_site_content on public.site_content;
create trigger touch_site_content before insert or update on public.site_content
  for each row execute function public.touch_site_content();

-- Stage 20: work in progress for clients (the board). Separate from public.projects, which is the website portfolio.
-- Private data: only the owner and finance roles can read it.

create table if not exists public.client_projects (
  id uuid primary key default gen_random_uuid(),
  number text not null default '',              -- filled by the trigger below, then fixed
  title text not null check (char_length(btrim(title)) between 1 and 160),
  client_id uuid references public.clients (id) on delete set null,
  stage text not null default 'waiting' check (stage in ('waiting', 'in_progress', 'review', 'client', 'completed', 'delivered')),
  progress smallint not null default 0 check (progress between 0 and 100),
  due_date date,
  team uuid[] not null default '{}' check (cardinality(team) <= 30),   -- public.team_members ids; removed people are ignored
  files_url text check (files_url ~ '^https://' and char_length(files_url) <= 500),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists client_projects_number_idx on public.client_projects (number);
create index if not exists client_projects_client_idx on public.client_projects (client_id) where client_id is not null;

alter table public.client_projects enable row level security;
create policy "owner and finance manage client projects" on public.client_projects
  for all to authenticated
  using ((select public.is_owner()) or (select public.is_finance()))
  with check ((select public.is_owner()) or (select public.is_finance()));
revoke all on public.client_projects from anon;
grant select, insert, update, delete on public.client_projects to authenticated;

-- Numbers: PRJ-2026-0001, from the same counters as quotations and invoices.
create or replace function public.client_projects_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  y int := extract(year from now() at time zone 'Africa/Cairo')::int;
  n int;
begin
  if tg_op = 'INSERT' then
    insert into public.document_counters as c (kind, year, last) values ('project', y, 1)
    on conflict (kind, year) do update set last = c.last + 1
    returning last into n;
    new.number := 'PRJ-' || y || '-' || lpad(n::text, greatest(4, char_length(n::text)), '0');
  else
    new.number := old.number;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.client_projects_before_write() from public, anon, authenticated;
drop trigger if exists client_projects_before_write on public.client_projects;
create trigger client_projects_before_write before insert or update on public.client_projects
  for each row execute function public.client_projects_before_write();

-- Stage 23: leads, expenses and profit, tasks and revision rounds, a log of what was sent, contracts,
-- and work access for designers without any money or private notes.

-- 1. Leads: people who asked and haven't bought yet ---------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 160),
  contact text check (char_length(contact) <= 120),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 160),
  source text not null default 'other' check (source in ('website', 'whatsapp', 'instagram', 'facebook', 'behance', 'referral', 'other')),
  need text check (char_length(need) <= 4000),
  value numeric(14, 2) not null default 0 check (value >= 0),   -- what the work may be worth; 0: not known
  currency text not null default 'EGP' check (char_length(currency) between 2 and 8),
  stage text not null default 'new' check (stage in ('new', 'contacted', 'quoted', 'won', 'lost')),
  follow_on date,
  lost_reason text check (char_length(lost_reason) <= 300),
  notes text check (char_length(notes) <= 4000),
  client_id uuid references public.clients (id) on delete set null,
  message_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists leads_message_idx on public.leads (message_id) where message_id is not null; -- one lead per site message
create index if not exists leads_client_idx on public.leads (client_id) where client_id is not null;

-- 2. Projects: the quotation behind them, tasks and revision rounds -----------
alter table public.client_projects add column if not exists quotation_id uuid references public.documents (id) on delete set null;
alter table public.client_projects add column if not exists revisions_included smallint not null default 2 check (revisions_included between 0 and 50);
create index if not exists client_projects_quotation_idx on public.client_projects (quotation_id) where quotation_id is not null;

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.client_projects (id) on delete cascade,
  kind text not null default 'task' check (kind in ('task', 'revision')),
  title text not null check (char_length(btrim(title)) between 1 and 1000),
  member_id uuid,                                  -- a public.team_members id; a removed person is ignored
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_tasks_project_idx on public.project_tasks (project_id);

-- 3. Expenses -----------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'EGP' check (char_length(currency) between 2 and 8),
  spent_on date not null default (now() at time zone 'Africa/Cairo')::date,
  category text not null default 'other' check (category in ('freelancer', 'salary', 'printing', 'software', 'ads', 'transport', 'rent', 'tax', 'other')),
  method text check (method in ('cash', 'bank', 'instapay', 'wallet', 'cheque', 'other')),
  project_id uuid references public.client_projects (id) on delete set null,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists expenses_project_idx on public.expenses (project_id) where project_id is not null;
create index if not exists expenses_date_idx on public.expenses (spent_on);

-- 4. What was sent to the client and when -------------------------------------
create table if not exists public.document_messages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  kind text not null check (kind in ('sent', 'reminder')),
  channel text not null check (channel in ('whatsapp', 'email', 'share')),
  created_at timestamptz not null default now()
);
create index if not exists document_messages_document_idx on public.document_messages (document_id);

-- 5. Contracts with clients and with the people who work for the studio ----------
-- Each stands on its own: it may start from a quotation, but keeps its own copy of the details.
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  number text not null default '',
  template text not null check (template in ('service', 'retainer', 'client_nda', 'handover', 'employment', 'freelance', 'training', 'staff_nda')),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  status text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'ended')),
  party_name text not null check (char_length(btrim(party_name)) between 1 and 160),
  contract_date date not null default (now() at time zone 'Africa/Cairo')::date,
  start_date date,
  end_date date,
  amount numeric(14, 2) not null default 0 check (amount >= 0),
  currency text not null default 'EGP' check (char_length(currency) between 2 and 8),
  client_id uuid references public.clients (id) on delete set null,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create unique index if not exists contracts_number_idx on public.contracts (number);
create index if not exists contracts_client_idx on public.contracts (client_id) where client_id is not null;
-- The studio's own wording, by template and language. Nothing here: the wording that comes with the dashboard.
alter table public.document_settings add column if not exists contract_texts jsonb not null default '{}'::jsonb check (jsonb_typeof(contract_texts) = 'object' and pg_column_size(contract_texts) < 400000);

-- Numbers: CT-2026-0001, from the same counters as quotations and invoices.
create or replace function public.contracts_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  y int := extract(year from now() at time zone 'Africa/Cairo')::int;
  n int;
begin
  if tg_op = 'INSERT' and coalesce(current_setting('ambrand.restore', true), '') = '1' and new.number <> '' then return new; end if; -- a restored copy keeps its number
  if tg_op = 'INSERT' then
    insert into public.document_counters as c (kind, year, last) values ('contract', y, 1)
    on conflict (kind, year) do update set last = c.last + 1
    returning last into n;
    new.number := 'CT-' || y || '-' || lpad(n::text, greatest(4, char_length(n::text)), '0');
  else
    new.number := old.number;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.contracts_before_write() from public, anon, authenticated;
create trigger contracts_before_write before insert or update on public.contracts for each row execute function public.contracts_before_write();

do $$
declare t text;
begin
  foreach t in array array['leads', 'project_tasks', 'expenses', 'document_messages', 'contracts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "owner and finance manage %1$s" on public.%1$I for all to authenticated
      using ((select public.is_owner()) or (select public.is_finance())) with check ((select public.is_owner()) or (select public.is_finance()))', t);
  end loop;
end;
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;
create or replace function public.project_tasks_before_write()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then new.updated_at := now(); new.project_id := old.project_id; end if;
  new.done_at := case when new.done then coalesce(new.done_at, now()) end;
  return new;
end;
$$;
revoke execute on function public.touch_updated_at(), public.project_tasks_before_write() from public, anon, authenticated;
create trigger touch_updated_at before update on public.leads for each row execute function public.touch_updated_at();
create trigger touch_updated_at before update on public.expenses for each row execute function public.touch_updated_at();
create trigger project_tasks_before_write before insert or update on public.project_tasks for each row execute function public.project_tasks_before_write();

-- 6. Designers ------------------------------------------------------------------
-- An account is tied to a person on the Team page by the owner. A designer then sees the projects that person is on:
-- title, stage, date, files and tasks. Never amounts, private notes, contact details or other projects.
create table if not exists public.member_accounts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  member_id uuid not null references public.team_members (id) on delete cascade
);
alter table public.member_accounts enable row level security;
revoke all on public.member_accounts from anon, authenticated;
grant select, insert, update, delete on public.member_accounts to authenticated;
create policy "owner manages member accounts" on public.member_accounts
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

create or replace function public.my_work_member()
returns uuid language sql stable security definer set search_path = ''
as $$ select a.member_id from public.member_accounts a join public.profiles p on p.id = a.profile_id where a.profile_id = auth.uid() and p.role = 'designer' $$;

create or replace function public.designer_work()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('linked', public.my_work_member() is not null, 'projects', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.number, 'title', p.title, 'client', c.name, 'stage', p.stage, 'progress', p.progress, 'due_date', p.due_date,
      'files_url', p.files_url, 'revisions_included', p.revisions_included, 'tasks', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'title', t.title, 'due_date', t.due_date, 'done', t.done, 'mine', t.member_id is not distinct from public.my_work_member()) order by t.created_at, t.id)
        from public.project_tasks t where t.project_id = p.id), '[]'::jsonb)) order by p.due_date nulls last, p.number)
    from public.client_projects p left join public.clients c on c.id = p.client_id
    where public.my_work_member() = any (p.team)), '[]'::jsonb))
$$;

create or replace function public.designer_task_done(p_id uuid, p_done boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.project_tasks t set done = p_done, done_at = null
  where t.id = p_id and exists (select 1 from public.client_projects p where p.id = t.project_id and public.my_work_member() = any (p.team));
  if not found then raise insufficient_privilege; end if;
end;
$$;

-- Designers move work up to "in review". Sending it to the client and closing it stay with the owner.
create or replace function public.designer_set_project(p_id uuid, p_stage text, p_progress int)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_stage is null or p_stage not in ('waiting', 'in_progress', 'review') or p_progress is null or p_progress not between 0 and 100 then raise exception 'invalid'; end if;
  update public.client_projects set stage = p_stage, progress = p_progress
  where id = p_id and stage in ('waiting', 'in_progress', 'review') and public.my_work_member() = any (team);
  if not found then raise insufficient_privilege; end if;
end;
$$;

-- 7. The sync and the Google Sheet know the new records ---------------------------
alter table public.sync_conflicts drop constraint if exists sync_conflicts_entity_check;
alter table public.sync_conflicts add constraint sync_conflicts_entity_check check (entity in ('clients', 'client_projects', 'documents', 'leads', 'expenses', 'project_tasks', 'contracts'));

create or replace function public.sync_label(p_entity text, r jsonb)
returns text language sql immutable set search_path = ''
as $$ select coalesce(case when p_entity in ('documents', 'contracts') then r ->> 'number' when p_entity in ('clients', 'leads') then r ->> 'name' else r ->> 'title' end, '') $$;

create or replace function public.sync_log_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  src text := coalesce(nullif(current_setting('ambrand.source', true), ''), 'dashboard');
  o jsonb; n jsonb; f text;
begin
  if tg_op = 'DELETE' then
    o := to_jsonb(old);
    insert into public.sync_log (source, entity, row_id, label, field) values (src, tg_table_name, old.id, public.sync_label(tg_table_name, o), 'deleted');
    delete from public.sync_conflicts where entity = tg_table_name and row_id = old.id;
    return null;
  end if;
  n := public.sync_view(tg_table_name, to_jsonb(new));
  if tg_op = 'INSERT' then
    insert into public.sync_log (source, entity, row_id, label, field) values (src, tg_table_name, new.id, public.sync_label(tg_table_name, n), 'added');
    return null;
  end if;
  o := public.sync_view(tg_table_name, to_jsonb(old));
  for f in select k from jsonb_object_keys(n) k
    where (k <> 'data' or tg_table_name = 'contracts') and k not in ('updated_at', 'done_at', 'client_id', 'lang', 'issue_date', 'client_name', 'currency', 'total', 'quotation_id') and n -> k is distinct from o -> k
  loop
    insert into public.sync_log (source, entity, row_id, label, field, value)
    values (src, tg_table_name, new.id, public.sync_label(tg_table_name, n), f, case when f = 'content' then n -> 'total' when f <> 'data' then n -> f end);
  end loop;
  return null;
end;
$$;

create or replace function public.sync_set(p_entity text, p_id uuid, p_field text, p_value jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  d public.documents;
  n int;
begin
  if p_entity = 'documents' then
    select * into d from public.documents where id = p_id;
    if p_field = 'content' then
      update public.documents set lang = p_value ->> 'lang', issue_date = (p_value ->> 'issue_date')::date, client_name = p_value ->> 'client_name',
        currency = p_value ->> 'currency', total = (p_value ->> 'total')::numeric,
        data = (p_value -> 'data') || jsonb_build_object('paid', coalesce(d.data -> 'paid', '""'::jsonb)) where id = p_id;
    elsif p_field = 'paid' then
      if d.kind <> 'invoice' then raise exception 'invalid'; end if;
      if (p_value #>> '{}')::numeric > d.total then raise exception 'paid_over'; end if;
      if d.status = 'paid' and (p_value #>> '{}')::numeric < d.total then raise exception 'paid_partial'; end if;
      update public.documents set paid = (p_value #>> '{}')::numeric, data = data || jsonb_build_object('paid', p_value #>> '{}') where id = p_id;
    elsif p_field = 'status' and p_value #>> '{}' = 'paid' then
      update public.documents set status = 'paid', paid = total, data = data || jsonb_build_object('paid', trim_scale(total)::text) where id = p_id;
    elsif p_field = 'status' then
      update public.documents set status = p_value #>> '{}' where id = p_id;
    elsif p_field = 'until_date' then
      update public.documents set until_date = (p_value #>> '{}')::date where id = p_id;
    else raise exception 'invalid';
    end if;
  elsif p_entity = 'client_projects' and p_field = 'client' then
    update public.client_projects set client_id = public.sync_client_id(p_value #>> '{}') where id = p_id;
  elsif (p_entity = 'clients' and p_field in ('name', 'contact', 'phone', 'phone2', 'email', 'address', 'activity', 'notes', 'tax_number'))
     or (p_entity = 'client_projects' and p_field in ('title', 'client_id', 'stage', 'progress', 'due_date', 'team', 'files_url', 'notes', 'quotation_id', 'revisions_included'))
     or (p_entity = 'leads' and p_field in ('name', 'contact', 'phone', 'email', 'source', 'need', 'value', 'currency', 'stage', 'follow_on', 'lost_reason', 'notes', 'client_id'))
     or (p_entity = 'expenses' and p_field in ('title', 'amount', 'currency', 'spent_on', 'category', 'method', 'project_id', 'note'))
     or (p_entity = 'contracts' and p_field in ('template', 'lang', 'status', 'party_name', 'contract_date', 'start_date', 'end_date', 'amount', 'currency', 'client_id', 'data'))
     or (p_entity = 'project_tasks' and p_field in ('kind', 'title', 'member_id', 'due_date', 'done')) then
    execute format('update public.%1$I set %2$I = (jsonb_populate_record(null::public.%1$I, jsonb_build_object(%2$L, $1))).%2$I where id = $2', p_entity, p_field)
      using p_value, p_id;
  else raise exception 'invalid';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'forbidden'; end if;
end;
$$;

create or replace function public.sync_field(p_source text, p_entity text, p_id uuid, p_field text, p_base jsonb, p_value jsonb, p_at timestamptz)
returns text language plpgsql security invoker set search_path = ''
as $$
declare
  r jsonb; cur jsonb; l record;
  val jsonb := coalesce(p_value, 'null'::jsonb);
begin
  if p_entity = 'clients' then select to_jsonb(x) into r from public.clients x where id = p_id for update;
  elsif p_entity = 'client_projects' then select to_jsonb(x) into r from public.client_projects x where id = p_id for update;
  elsif p_entity = 'documents' then select to_jsonb(x) into r from public.documents x where id = p_id for update;
  elsif p_entity in ('leads', 'expenses', 'project_tasks', 'contracts') then execute format('select to_jsonb(x) from public.%I x where id = $1 for update', p_entity) into r using p_id;
  else raise exception 'invalid';
  end if;
  if r is null then raise exception 'gone'; end if;
  r := public.sync_view(p_entity, r);
  cur := coalesce(r -> p_field, 'null'::jsonb);
  if cur = val then return 'ok'; end if;
  if cur <> coalesce(p_base, 'null'::jsonb) then
    select g.source, g.at into l from public.sync_log g where g.entity = p_entity and g.row_id = p_id and g.field in (p_field, 'added') order by g.id desc limit 1;
    insert into public.sync_conflicts as c (entity, row_id, label, field, current_value, current_source, current_at, other_value, other_source, other_at)
    values (p_entity, p_id, public.sync_label(p_entity, r), p_field, cur, coalesce(l.source, 'dashboard'), l.at, val, p_source, p_at)
    on conflict (entity, row_id, field, other_source) do update set current_value = excluded.current_value, current_source = excluded.current_source,
      current_at = excluded.current_at, other_value = excluded.other_value, other_at = excluded.other_at, created_at = now();
    return 'conflict';
  end if;
  perform public.sync_set(p_entity, p_id, p_field, val);
  return 'ok';
end;
$$;

create or replace function public.sync_insert(p_entity text, p_row jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  c public.clients; w public.client_projects; d public.documents; p public.document_payments; cols text;
begin
  if p_entity = 'clients' then
    c := jsonb_populate_record(null::public.clients, p_row);
    insert into public.clients (id, name, contact, phone, phone2, email, address, activity, notes, tax_number)
    values (c.id, btrim(c.name), c.contact, c.phone, c.phone2, c.email, c.address, c.activity, c.notes, c.tax_number) on conflict (id) do nothing;
  elsif p_entity = 'client_projects' then
    w := jsonb_populate_record(null::public.client_projects, p_row);
    if exists (select 1 from public.client_projects where id = w.id) then return; end if;
    insert into public.client_projects (id, title, client_id, stage, progress, due_date, team, files_url, notes, quotation_id, revisions_included)
    values (w.id, w.title, case when p_row ? 'client' then public.sync_client_id(p_row ->> 'client') else w.client_id end,
            coalesce(w.stage, 'waiting'), coalesce(w.progress, 0), w.due_date, coalesce(w.team, '{}'), w.files_url, w.notes,
            (select q.id from public.documents q where q.id = w.quotation_id), coalesce(w.revisions_included, 2));
  elsif p_entity = 'documents' then
    d := jsonb_populate_record(null::public.documents, p_row);
    if exists (select 1 from public.documents where id = d.id) then return; end if; -- sent twice: don't use up a number
    insert into public.documents (id, kind, lang, status, issue_date, until_date, client_name, currency, total, paid, data, quotation_id, client_id)
    values (d.id, d.kind, d.lang, d.status, d.issue_date, d.until_date, d.client_name, d.currency, d.total, coalesce(d.paid, 0), d.data,
            (select q.id from public.documents q where q.id = d.quotation_id),
            (select k.id from public.clients k where k.id = d.client_id)); -- none: linked by name
  elsif p_entity = 'document_payments' then
    p := jsonb_populate_record(null::public.document_payments, p_row);
    if exists (select 1 from public.document_payments where id = p.id) then return; end if;
    if not exists (select 1 from public.documents where id = p.document_id) then raise exception 'gone'; end if;
    insert into public.document_payments (id, document_id, amount, paid_on, method, note)
    values (p.id, p.document_id, p.amount, p.paid_on, p.method, p.note);
  elsif p_entity in ('leads', 'expenses', 'project_tasks', 'document_messages', 'contracts') then
    if p_entity = 'contracts' and exists (select 1 from public.contracts where id = (p_row ->> 'id')::uuid) then return; end if; -- sent twice: don't use up a number
    if p_entity in ('project_tasks', 'document_messages') and not exists (select 1 from public.client_projects where id = (p_row ->> 'project_id')::uuid
        union all select 1 from public.documents where id = (p_row ->> 'document_id')::uuid) then raise exception 'gone'; end if;
    select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(jsonb_strip_nulls(p_row)) k
    where k in ('id', 'name', 'contact', 'phone', 'email', 'source', 'need', 'value', 'currency', 'stage', 'follow_on', 'lost_reason', 'notes', 'client_id', 'message_id',
                'title', 'amount', 'spent_on', 'category', 'method', 'project_id', 'note', 'kind', 'member_id', 'due_date', 'done', 'document_id', 'channel',
                'template', 'lang', 'status', 'party_name', 'contract_date', 'start_date', 'end_date', 'data')
      and exists (select 1 from pg_catalog.pg_attribute a where a.attrelid = format('public.%I', p_entity)::regclass and a.attname::text = k and not a.attisdropped);
    execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict (id) do nothing', p_entity, cols) using p_row;
  else raise exception 'invalid';
  end if;
end;
$$;

create or replace function public.sync_apply(p_source text, p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  c jsonb; res jsonb := '[]'::jsonb; st text; code text; found uuid;
begin
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 2000 then raise exception 'invalid'; end if;
  perform set_config('ambrand.source', p_source, true);
  for c in select value from jsonb_array_elements(p_changes) loop
    st := 'ok'; code := null; found := null;
    begin
      if c ->> 'op' = 'insert' then
        perform public.sync_insert(c ->> 'entity', (c -> 'row') || jsonb_build_object('id', c ->> 'id'));
      elsif c ->> 'op' = 'update' then
        st := public.sync_field(p_source, c ->> 'entity', (c ->> 'id')::uuid, c ->> 'field', c -> 'base', c -> 'value', coalesce((c ->> 'at')::timestamptz, now()));
      elsif c ->> 'op' = 'delete' and p_source = 'device' then
        if c ->> 'entity' = 'clients' then delete from public.clients where id = (c ->> 'id')::uuid;
        elsif c ->> 'entity' = 'client_projects' then delete from public.client_projects where id = (c ->> 'id')::uuid;
        elsif c ->> 'entity' = 'documents' then delete from public.documents where id = (c ->> 'id')::uuid;
        elsif c ->> 'entity' in ('leads', 'expenses', 'project_tasks', 'contracts') then execute format('delete from public.%I where id = $1', c ->> 'entity') using (c ->> 'id')::uuid;
        elsif c ->> 'entity' = 'document_payments' then delete from public.document_payments where id = (c ->> 'id')::uuid;
        else raise exception 'invalid';
        end if;
      else raise exception 'invalid';
      end if;
    exception
      when unique_violation then
        st := 'error'; code := 'duplicate';
        if c ->> 'entity' = 'clients' then
          select id into found from public.clients where lower(btrim(name)) = lower(btrim(coalesce(c #>> '{row,name}', c ->> 'value')));
        end if;
      when insufficient_privilege then st := 'error'; code := 'forbidden';
      when raise_exception then st := 'error'; code := case when sqlerrm in ('gone', 'paid_over', 'paid_partial', 'forbidden') then sqlerrm else 'invalid' end;
      when data_exception or integrity_constraint_violation then st := 'error'; code := 'invalid';
    end;
    res := res || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('n', c -> 'n', 'status', st, 'code', code, 'existing', found)));
  end loop;
  perform set_config('ambrand.source', '', true);
  return res;
end;
$$;

create or replace function public.sheet_sync(p_token text, p_changes jsonb, p_sheet_url text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare c jsonb; res jsonb;
begin
  update public.sheet_link set last_sync_at = now(), sheet_url = case when p_sheet_url ~ '^https://docs\.google\.com/' then left(p_sheet_url, 400) else sheet_url end
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  for c in select value from jsonb_array_elements(p_changes) loop
    if c ->> 'entity' not in ('clients', 'client_projects', 'documents', 'leads', 'expenses') or c ->> 'op' not in ('insert', 'update')
       or (c ->> 'entity' = 'documents' and (c ->> 'op' <> 'update' or c ->> 'field' not in ('status', 'until_date', 'paid'))) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  end loop;
  res := public.sync_apply('sheet', p_changes);
  delete from public.sync_log where at < now() - interval '180 days';
  return jsonb_build_object('results', res,
    'leads', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'contact', contact, 'phone', phone, 'email', email, 'source', source, 'need', need, 'value', value,
                 'stage', stage, 'follow_on', follow_on, 'notes', notes) order by created_at, id) from public.leads), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'spent_on', e.spent_on, 'title', e.title, 'amount', e.amount, 'currency', e.currency, 'category', e.category,
                 'method', e.method, 'project', p.number, 'note', e.note) order by e.created_at, e.id)
                 from public.expenses e left join public.client_projects p on p.id = e.project_id), '[]'::jsonb),
    'clients', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'contact', contact, 'phone', phone, 'phone2', phone2, 'email', email,
                 'address', address, 'activity', activity, 'tax_number', tax_number, 'notes', notes) order by created_at, id) from public.clients), '[]'::jsonb),
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'number', number, 'client', client_name, 'issue_date', issue_date, 'total', total,
                 'currency', currency, 'status', status, 'paid', paid, 'until_date', until_date) order by created_at, id) from public.documents), '[]'::jsonb),
    'document_payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.number, 'paid_on', p.paid_on, 'invoice', d.number, 'client', d.client_name,
                 'amount', p.amount, 'currency', d.currency, 'method', p.method, 'note', p.note) order by p.created_at, p.id)
                 from public.document_payments p join public.documents d on d.id = p.document_id), '[]'::jsonb),
    'client_projects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.number, 'title', p.title, 'client', c.name, 'stage', p.stage, 'progress', p.progress,
                 'due_date', p.due_date, 'files_url', p.files_url, 'notes', p.notes) order by p.created_at, p.id)
                 from public.client_projects p left join public.clients c on c.id = p.client_id), '[]'::jsonb));
end;
$$;

create trigger sync_log_change after insert or update or delete on public.leads for each row execute function public.sync_log_change();
create trigger sync_log_change after insert or update or delete on public.contracts for each row execute function public.sync_log_change();
create trigger sync_log_change after insert or update or delete on public.expenses for each row execute function public.sync_log_change();
create trigger sync_log_change after insert or update or delete on public.project_tasks for each row execute function public.sync_log_change();

-- What needs attention today, for the morning email.
create or replace function public.sheet_digest(p_token text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare d date := (now() at time zone 'Africa/Cairo')::date;
begin
  if not public.sheet_key_ok(p_token) then raise exception 'bad key' using errcode = '28000'; end if;
  return jsonb_build_object(
    'late_invoices', coalesce((select jsonb_agg(jsonb_build_object('number', number, 'client', client_name, 'left', total - paid, 'currency', currency, 'days', d - until_date) order by until_date)
      from public.documents where kind = 'invoice' and status = 'sent' and until_date < d), '[]'::jsonb),
    'quotes_ending', coalesce((select jsonb_agg(jsonb_build_object('number', number, 'client', client_name, 'until', until_date) order by until_date)
      from public.documents where kind = 'quotation' and status = 'sent' and until_date between d and d + 3), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'phone', phone, 'follow_on', follow_on) order by follow_on)
      from public.leads where stage in ('new', 'contacted', 'quoted') and follow_on <= d), '[]'::jsonb),
    'projects', coalesce((select jsonb_agg(jsonb_build_object('number', number, 'title', title, 'due', due_date) order by due_date)
      from public.client_projects where stage not in ('completed', 'delivered') and due_date <= d + 2), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('title', left(t.title, 160), 'project', p.title, 'due', t.due_date) order by t.due_date)
      from public.project_tasks t join public.client_projects p on p.id = t.project_id where not t.done and t.due_date <= d and p.stage not in ('completed', 'delivered')), '[]'::jsonb));
end;
$$;

-- 8. Backup and restore include them ------------------------------------------------
create or replace function public.backup_data()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare t text; r jsonb; res jsonb := jsonb_build_object('exported_at', now());
begin
  foreach t in array array['clients', 'documents', 'document_payments', 'client_projects', 'project_tasks', 'expenses', 'leads', 'contracts', 'document_messages', 'member_accounts', 'document_settings', 'projects', 'packages', 'team_members', 'testimonials', 'faqs',
    'logo_items', 'logos', 'company_profile', 'site_content', 'messages', 'articles', 'invoices', 'profiles'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    res := res || jsonb_build_object(t, r);
  end loop;
  return res;
end;
$$;

create or replace function public.restore_backup(p_table text, p_rows jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb; cols text; added int := 0; failed int := 0; n int;
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  if p_table = 'finish' then
    insert into public.document_payments (document_id, amount, paid_on)
    select d.id, d.paid, d.issue_date from public.documents d
    where d.kind = 'invoice' and d.paid > 0 and not exists (select 1 from public.document_payments p where p.document_id = d.id);
    insert into public.document_counters as c (kind, year, last)
    select x.kind, (regexp_match(x.number, '^[A-Z]+-(\d{4})-\d+$'))[1]::int as y, max((regexp_match(x.number, '^[A-Z]+-\d{4}-(\d{1,9})$'))[1]::int)
    from (select kind, number from public.documents union all select 'project', number from public.client_projects union all select 'receipt', number from public.document_payments union all select 'contract', number from public.contracts) x
    where x.number ~ '^[A-Z]+-\d{4}-\d{1,9}$' group by 1, 2
    on conflict (kind, year) do update set last = greatest(c.last, excluded.last);
    return jsonb_build_object('added', 0, 'failed', 0);
  end if;
  if p_table = 'document_settings' then -- one row that always exists: fill in what is empty
    r := p_rows -> 0;
    update public.document_settings set account_name = coalesce(account_name, r ->> 'account_name'), bank = coalesce(bank, r ->> 'bank'),
      account_number = coalesce(account_number, r ->> 'account_number'), instapay = coalesce(instapay, r ->> 'instapay'), tax_number = coalesce(tax_number, r ->> 'tax_number'),
      contract_texts = coalesce(nullif(r -> 'contract_texts', 'null'::jsonb), '{}'::jsonb) || contract_texts where id;
    return jsonb_build_object('added', 0, 'failed', 0);
  end if;
  if p_table not in ('clients', 'documents', 'document_payments', 'client_projects', 'project_tasks', 'expenses', 'leads', 'contracts', 'document_messages', 'projects', 'packages', 'team_members', 'testimonials', 'faqs',
    'logo_items', 'logos', 'company_profile', 'site_content', 'messages', 'articles', 'invoices') or jsonb_typeof(p_rows) <> 'array' then raise exception 'invalid'; end if;
  perform set_config('ambrand.restore', '1', true);
  for r in select value from jsonb_array_elements(p_rows) loop
    if p_table = 'messages' then r := r || jsonb_build_object('notified_at', coalesce(nullif(r -> 'notified_at', 'null'::jsonb), to_jsonb(now()))); end if; -- no emails about old messages
    if p_table = 'projects' and not exists (select 1 from public.profiles where id::text = r ->> 'created_by') then r := r - 'created_by'; end if;
    select string_agg(format('%I', a.attname), ', ') into cols from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', p_table)::regclass and a.attnum > 0 and not a.attisdropped and r ? a.attname::text;
    begin
      execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict do nothing', p_table, cols) using r;
      get diagnostics n = row_count;
      added := added + n;
    exception when others then failed := failed + 1;
    end;
  end loop;
  perform set_config('ambrand.restore', '', true);
  return jsonb_build_object('added', added, 'failed', failed);
end;
$$;

revoke execute on function public.my_work_member(), public.designer_work(), public.designer_task_done(uuid, boolean), public.designer_set_project(uuid, text, int), public.sheet_digest(text) from public, anon, authenticated;
grant execute on function public.designer_work(), public.designer_task_done(uuid, boolean), public.designer_set_project(uuid, text, int) to authenticated;
grant execute on function public.sheet_digest(text) to anon, authenticated;

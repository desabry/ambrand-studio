-- Stage 21: changes that arrive late (a device that was offline, or the linked Google Sheet).
-- Every late change says what the value was when it was made. If the value has changed since, nothing is
-- overwritten: both values are kept in sync_conflicts until a person picks one.

create table if not exists public.sync_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source text not null check (source in ('dashboard', 'device', 'sheet')),
  entity text not null,
  row_id uuid not null,
  label text not null default '',
  field text not null,                       -- a field name, or 'added' / 'deleted'
  value jsonb
);
create index if not exists sync_log_row_idx on public.sync_log (entity, row_id, field, id desc);
create index if not exists sync_log_at_idx on public.sync_log (at);

create table if not exists public.sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  entity text not null check (entity in ('clients', 'client_projects', 'documents')),
  row_id uuid not null,
  label text not null default '',
  field text not null,
  current_value jsonb, current_source text not null default 'dashboard', current_at timestamptz,
  other_value jsonb, other_source text not null, other_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists sync_conflicts_open_idx on public.sync_conflicts (entity, row_id, field, other_source);

-- The Google Sheet link. Only a hash of the key is stored.
create table if not exists public.sheet_link (
  id boolean primary key default true check (id),
  token_hash text not null,
  sheet_url text check (sheet_url ~ '^https://docs\.google\.com/' and char_length(sheet_url) <= 400),
  created_at timestamptz not null default now(),
  last_sync_at timestamptz
);

alter table public.sync_log enable row level security;
alter table public.sync_conflicts enable row level security;
alter table public.sheet_link enable row level security;
revoke all on public.sync_log, public.sync_conflicts, public.sheet_link from anon, authenticated;
grant select on public.sync_log to authenticated;
grant select, insert, update, delete on public.sync_conflicts to authenticated;
grant select (id, sheet_url, created_at, last_sync_at) on public.sheet_link to authenticated;
create policy "owner and finance read sync log" on public.sync_log
  for select to authenticated using ((select public.is_owner()) or (select public.is_finance()));
create policy "owner and finance manage sync conflicts" on public.sync_conflicts
  for all to authenticated
  using ((select public.is_owner()) or (select public.is_finance()))
  with check ((select public.is_owner()) or (select public.is_finance()));
create policy "owner and finance read sheet link" on public.sheet_link
  for select to authenticated using ((select public.is_owner()) or (select public.is_finance()));

-- What a record looks like to the sync. For documents, 'content' is everything written in the editor except the
-- amount received, which lives in its own field; for projects, 'client' is the client's name.
create or replace function public.sync_view(p_entity text, r jsonb)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select case p_entity
    when 'documents' then r || jsonb_build_object('content', jsonb_build_object(
      'lang', r -> 'lang', 'issue_date', r -> 'issue_date', 'client_name', r -> 'client_name', 'currency', r -> 'currency',
      'total', r -> 'total', 'data', (r -> 'data') - 'paid'))
    when 'client_projects' then r || jsonb_build_object('client', (select c.name from public.clients c where c.id = (r ->> 'client_id')::uuid))
    else r end
$$;

create or replace function public.sync_label(p_entity text, r jsonb)
returns text language sql immutable set search_path = ''
as $$ select coalesce(case p_entity when 'documents' then r ->> 'number' when 'client_projects' then r ->> 'title' else r ->> 'name' end, '') $$;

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
    where k not in ('updated_at', 'data', 'client_id', 'lang', 'issue_date', 'client_name', 'currency', 'total', 'quotation_id') and n -> k is distinct from o -> k
  loop
    insert into public.sync_log (source, entity, row_id, label, field, value)
    values (src, tg_table_name, new.id, public.sync_label(tg_table_name, n), f, case when f = 'content' then n -> 'total' else n -> f end);
  end loop;
  return null;
end;
$$;
revoke execute on function public.sync_log_change() from public, anon, authenticated;
create trigger sync_log_change after insert or update or delete on public.clients for each row execute function public.sync_log_change();
create trigger sync_log_change after insert or update or delete on public.client_projects for each row execute function public.sync_log_change();
create trigger sync_log_change after insert or update or delete on public.documents for each row execute function public.sync_log_change();

-- The client with this name, added when it is new. Empty name: no client.
create or replace function public.sync_client_id(p_name text)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare v uuid;
begin
  if coalesce(btrim(p_name), '') = '' then return null; end if;
  insert into public.clients (name) values (btrim(p_name)) on conflict (lower(btrim(name))) do nothing;
  select id into v from public.clients where lower(btrim(name)) = lower(btrim(p_name));
  return v;
end;
$$;

-- Writes one field. Raises a short code the screens translate.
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
  elsif (p_entity = 'clients' and p_field in ('name', 'contact', 'phone', 'phone2', 'email', 'address', 'activity', 'notes'))
     or (p_entity = 'client_projects' and p_field in ('title', 'client_id', 'stage', 'progress', 'due_date', 'team', 'files_url', 'notes')) then
    execute format('update public.%1$I set %2$I = (jsonb_populate_record(null::public.%1$I, jsonb_build_object(%2$L, $1))).%2$I where id = $2', p_entity, p_field)
      using p_value, p_id;
  else raise exception 'invalid';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'forbidden'; end if;
end;
$$;

-- One late change to one field: 'ok' (written, or already that value) or 'conflict'.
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
  c public.clients; w public.client_projects; d public.documents;
begin
  if p_entity = 'clients' then
    c := jsonb_populate_record(null::public.clients, p_row);
    insert into public.clients (id, name, contact, phone, phone2, email, address, activity, notes)
    values (c.id, btrim(c.name), c.contact, c.phone, c.phone2, c.email, c.address, c.activity, c.notes) on conflict (id) do nothing;
  elsif p_entity = 'client_projects' then
    w := jsonb_populate_record(null::public.client_projects, p_row);
    if exists (select 1 from public.client_projects where id = w.id) then return; end if;
    insert into public.client_projects (id, title, client_id, stage, progress, due_date, team, files_url, notes)
    values (w.id, w.title, case when p_row ? 'client' then public.sync_client_id(p_row ->> 'client') else w.client_id end,
            coalesce(w.stage, 'waiting'), coalesce(w.progress, 0), w.due_date, coalesce(w.team, '{}'), w.files_url, w.notes);
  elsif p_entity = 'documents' then
    d := jsonb_populate_record(null::public.documents, p_row);
    if exists (select 1 from public.documents where id = d.id) then return; end if; -- sent twice: don't use up a number
    insert into public.documents (id, kind, lang, status, issue_date, until_date, client_name, currency, total, paid, data, quotation_id, client_id)
    values (d.id, d.kind, d.lang, d.status, d.issue_date, d.until_date, d.client_name, d.currency, d.total, coalesce(d.paid, 0), d.data,
            (select q.id from public.documents q where q.id = d.quotation_id),
            (select k.id from public.clients k where k.id = d.client_id)); -- none: linked by name
  else raise exception 'invalid';
  end if;
end;
$$;

-- Applies a list of changes, each on its own, so one bad value doesn't hold back the rest.
-- [{n, op: insert|update|delete, entity, id, row | field, base, value, at}] -> [{n, status: ok|conflict|error, code, existing}]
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

-- For a device that comes back online. Runs with the signed-in person's own access.
create or replace function public.device_sync(p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
begin
  if not (public.is_owner() or public.is_finance()) then raise insufficient_privilege; end if;
  return public.sync_apply('device', p_changes);
end;
$$;

create or replace function public.resolve_conflict(p_id uuid, p_use_other boolean)
returns void language plpgsql security invoker set search_path = ''
as $$
declare c public.sync_conflicts;
begin
  select * into c from public.sync_conflicts where id = p_id;
  if not found then return; end if;
  if p_use_other then perform public.sync_set(c.entity, c.row_id, c.field, c.other_value); end if;
  delete from public.sync_conflicts where id = p_id;
end;
$$;

-- Makes a new key for the Sheet's script and returns it once. An older key stops working.
create or replace function public.create_sheet_link()
returns text language plpgsql security definer set search_path = ''
as $$
declare k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  insert into public.sheet_link (id, token_hash) values (true, encode(sha256(convert_to(k, 'UTF8')), 'hex'))
  on conflict (id) do update set token_hash = excluded.token_hash, sheet_url = null, created_at = now(), last_sync_at = null;
  return k;
end;
$$;
create or replace function public.remove_sheet_link()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  delete from public.sheet_link where id;
end;
$$;

-- Called by the script inside the Google Sheet, with the key. It can only do what the Sheet offers:
-- add and edit clients and client projects, and set a document's status, date and amount received.
create or replace function public.sheet_sync(p_token text, p_changes jsonb, p_sheet_url text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare c jsonb; res jsonb;
begin
  update public.sheet_link set last_sync_at = now(), sheet_url = case when p_sheet_url ~ '^https://docs\.google\.com/' then left(p_sheet_url, 400) else sheet_url end
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if not found then raise exception 'bad key' using errcode = '28000'; end if;
  for c in select value from jsonb_array_elements(p_changes) loop
    if c ->> 'entity' = 'documents' and (c ->> 'op' <> 'update' or c ->> 'field' not in ('status', 'until_date', 'paid')) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  end loop;
  res := public.sync_apply('sheet', p_changes);
  delete from public.sync_log where at < now() - interval '180 days';
  return jsonb_build_object('results', res,
    'clients', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'contact', contact, 'phone', phone, 'phone2', phone2, 'email', email,
                 'address', address, 'activity', activity, 'notes', notes) order by created_at, id) from public.clients), '[]'::jsonb),
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'number', number, 'client', client_name, 'issue_date', issue_date, 'total', total,
                 'currency', currency, 'status', status, 'paid', paid, 'until_date', until_date) order by created_at, id) from public.documents), '[]'::jsonb),
    'client_projects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.number, 'title', p.title, 'client', c.name, 'stage', p.stage, 'progress', p.progress,
                 'due_date', p.due_date, 'files_url', p.files_url, 'notes', p.notes) order by p.created_at, p.id)
                 from public.client_projects p left join public.clients c on c.id = p.client_id), '[]'::jsonb));
end;
$$;

revoke execute on function public.sync_view(text, jsonb), public.sync_label(text, jsonb), public.sync_client_id(text), public.sync_set(text, uuid, text, jsonb),
  public.sync_field(text, text, uuid, text, jsonb, jsonb, timestamptz), public.sync_insert(text, jsonb), public.sync_apply(text, jsonb),
  public.device_sync(jsonb), public.resolve_conflict(uuid, boolean), public.create_sheet_link(), public.remove_sheet_link(), public.sheet_sync(text, jsonb, text) from public, anon;
grant execute on function public.sync_view(text, jsonb), public.sync_label(text, jsonb), public.sync_client_id(text), public.sync_set(text, uuid, text, jsonb),
  public.sync_field(text, text, uuid, text, jsonb, jsonb, timestamptz), public.sync_insert(text, jsonb), public.sync_apply(text, jsonb),
  public.device_sync(jsonb), public.resolve_conflict(uuid, boolean), public.create_sheet_link(), public.remove_sheet_link() to authenticated;
grant execute on function public.sheet_sync(text, jsonb, text) to anon, authenticated;

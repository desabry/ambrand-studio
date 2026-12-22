-- Stage 22: payments log with receipts, tax numbers, backup and restore, and emails about new site messages.

-- 1. Tax numbers -------------------------------------------------------------
alter table public.clients add column if not exists tax_number text check (char_length(tax_number) <= 40);
alter table public.document_settings add column if not exists tax_number text check (char_length(tax_number) <= 40);

create or replace function public.documents_link_client()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  c jsonb := case when jsonb_typeof(new.data -> 'client') = 'object' then new.data -> 'client' else '{}'::jsonb end;
begin
  if tg_op = 'INSERT' and (new.client_id is not null or coalesce(current_setting('ambrand.restore', true), '') = '1') then return new; end if;
  if tg_op = 'UPDATE' and new.client_name is not distinct from old.client_name then return new; end if;
  insert into public.clients (name, contact, phone, email, address, tax_number)
  values (btrim(new.client_name), nullif(left(btrim(c ->> 'contact'), 120), ''), nullif(left(btrim(c ->> 'phone'), 40), ''),
          nullif(left(btrim(c ->> 'email'), 160), ''), nullif(left(btrim(c ->> 'address'), 200), ''),
          nullif(left(btrim(c ->> 'taxNumber'), 40), ''))
  on conflict (lower(btrim(name))) do nothing;
  select id into new.client_id from public.clients where lower(btrim(name)) = lower(btrim(new.client_name));
  return new;
end;
$$;

-- 2. Payments ----------------------------------------------------------------
-- documents.paid is always the sum of these rows. Rows are added or deleted, never edited.
create table if not exists public.document_payments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  number text not null default '',              -- REC-2026-0001, filled by the trigger below
  amount numeric(14, 2) not null check (amount <> 0), -- below zero only for a correction made by lowering the amount received
  paid_on date not null default (now() at time zone 'Africa/Cairo')::date,
  method text check (method in ('cash', 'bank', 'instapay', 'wallet', 'cheque', 'other')),
  note text check (char_length(note) <= 300),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists document_payments_number_idx on public.document_payments (number);
create index if not exists document_payments_document_idx on public.document_payments (document_id);

alter table public.document_payments enable row level security;
create policy "owner and finance manage payments" on public.document_payments
  for all to authenticated
  using ((select public.is_owner()) or (select public.is_finance()))
  with check ((select public.is_owner()) or (select public.is_finance()));
revoke all on public.document_payments from anon, authenticated;
grant select, insert, delete on public.document_payments to authenticated;

create or replace function public.documents_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  y int;
  n int;
begin
  -- The text inside data follows the amount, so the two can never disagree.
  if new.kind = 'invoice' then new.data := new.data || jsonb_build_object('paid', case when new.paid = 0 then '' else trim_scale(new.paid)::text end); end if;
  if tg_op = 'INSERT' and coalesce(current_setting('ambrand.restore', true), '') = '1' and new.number <> '' then return new; end if; -- a restored copy keeps its number
  if tg_op = 'INSERT' then
    y := extract(year from new.issue_date)::int;
    insert into public.document_counters as c (kind, year, last) values (new.kind, y, 1)
    on conflict (kind, year) do update set last = c.last + 1
    returning last into n;
    new.number := case new.kind when 'invoice' then 'INV-' else 'QT-' end || y || '-' || lpad(n::text, greatest(4, char_length(n::text)), '0');
  else
    new.number := old.number;
    new.kind := old.kind;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.client_projects_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  y int := extract(year from now() at time zone 'Africa/Cairo')::int;
  n int;
begin
  if tg_op = 'INSERT' and coalesce(current_setting('ambrand.restore', true), '') = '1' and new.number <> '' then return new; end if; -- a restored copy keeps its number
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

create or replace function public.document_payments_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  d public.documents;
  y int := extract(year from new.paid_on)::int;
  n int;
begin
  if coalesce(current_setting('ambrand.restore', true), '') = '1' and new.number <> '' then return new; end if; -- a restored copy keeps its number
  select * into d from public.documents where id = new.document_id for update; -- two payments at once wait for each other
  if d.kind is distinct from 'invoice' or (d.status = 'cancelled' and new.amount > 0) then raise exception 'invalid'; end if;
  if new.amount > 0 and (select coalesce(sum(amount), 0) from public.document_payments where document_id = d.id) + new.amount > d.total then raise exception 'paid_over'; end if;
  insert into public.document_counters as c (kind, year, last) values ('receipt', y, 1)
  on conflict (kind, year) do update set last = c.last + 1
  returning last into n;
  new.number := 'REC-' || y || '-' || lpad(n::text, greatest(4, char_length(n::text)), '0');
  return new;
end;
$$;
create trigger document_payments_before_insert before insert on public.document_payments
  for each row execute function public.document_payments_before_insert();

-- The invoice follows its payments: paid in full becomes Paid, and a draft that received money was clearly sent.
create or replace function public.document_payments_total()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  doc uuid := case tg_op when 'DELETE' then old.document_id else new.document_id end;
  s numeric;
begin
  select coalesce(sum(amount), 0) into s from public.document_payments where document_id = doc;
  update public.documents set paid = s, status = case
      when s >= total and total > 0 and status in ('draft', 'sent') then 'paid'
      when s < total and status = 'paid' then 'sent'
      when s > 0 and status = 'draft' then 'sent'
      else status end
  where id = doc and (paid <> s or (s >= total and total > 0 and status in ('draft', 'sent')) or (s < total and status = 'paid'));
  return null;
end;
$$;
create trigger document_payments_total after insert or delete on public.document_payments
  for each row execute function public.document_payments_total();

-- An amount received that was written on the invoice itself (status set to Paid, the Google Sheet, an older device)
-- becomes a payment for the difference, dated today.
create or replace function public.documents_payment_gap()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare gap numeric;
begin
  if new.kind <> 'invoice' or coalesce(current_setting('ambrand.restore', true), '') = '1' then return null; end if;
  gap := new.paid - (select coalesce(sum(amount), 0) from public.document_payments where document_id = new.id);
  if gap <> 0 then insert into public.document_payments (document_id, amount) values (new.id, gap); end if;
  return null;
end;
$$;
create trigger documents_payment_gap after insert or update of paid on public.documents
  for each row execute function public.documents_payment_gap();
revoke execute on function public.document_payments_before_insert(), public.document_payments_total(), public.documents_payment_gap() from public, anon, authenticated;

-- Amounts received before this stage.
insert into public.document_payments (document_id, amount, paid_on)
select id, paid, issue_date from public.documents where kind = 'invoice' and paid > 0 order by created_at;

-- 3. The sync knows payments and tax numbers ---------------------------------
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
     or (p_entity = 'client_projects' and p_field in ('title', 'client_id', 'stage', 'progress', 'due_date', 'team', 'files_url', 'notes')) then
    execute format('update public.%1$I set %2$I = (jsonb_populate_record(null::public.%1$I, jsonb_build_object(%2$L, $1))).%2$I where id = $2', p_entity, p_field)
      using p_value, p_id;
  else raise exception 'invalid';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'forbidden'; end if;
end;
$$;

create or replace function public.sync_insert(p_entity text, p_row jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  c public.clients; w public.client_projects; d public.documents; p public.document_payments;
begin
  if p_entity = 'clients' then
    c := jsonb_populate_record(null::public.clients, p_row);
    insert into public.clients (id, name, contact, phone, phone2, email, address, activity, notes, tax_number)
    values (c.id, btrim(c.name), c.contact, c.phone, c.phone2, c.email, c.address, c.activity, c.notes, c.tax_number) on conflict (id) do nothing;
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
  elsif p_entity = 'document_payments' then
    p := jsonb_populate_record(null::public.document_payments, p_row);
    if exists (select 1 from public.document_payments where id = p.id) then return; end if;
    if not exists (select 1 from public.documents where id = p.document_id) then raise exception 'gone'; end if;
    insert into public.document_payments (id, document_id, amount, paid_on, method, note)
    values (p.id, p.document_id, p.amount, p.paid_on, p.method, p.note);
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
    if c ->> 'entity' not in ('clients', 'client_projects', 'documents') or c ->> 'op' not in ('insert', 'update')
       or (c ->> 'entity' = 'documents' and (c ->> 'op' <> 'update' or c ->> 'field' not in ('status', 'until_date', 'paid'))) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  end loop;
  res := public.sync_apply('sheet', p_changes);
  delete from public.sync_log where at < now() - interval '180 days';
  return jsonb_build_object('results', res,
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

-- 4. Backup and restore --------------------------------------------------------
alter table public.sheet_link add column if not exists last_backup_at timestamptz;
grant select (last_backup_at) on public.sheet_link to authenticated;

-- Everything the business would miss, as one JSON object. Internal: the two functions below decide who may call it.
create or replace function public.backup_data()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare t text; r jsonb; res jsonb := jsonb_build_object('exported_at', now());
begin
  foreach t in array array['clients', 'documents', 'document_payments', 'client_projects', 'document_settings', 'projects', 'packages', 'team_members', 'testimonials', 'faqs',
    'logo_items', 'logos', 'company_profile', 'site_content', 'messages', 'articles', 'invoices', 'profiles'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into r;
    res := res || jsonb_build_object(t, r);
  end loop;
  return res;
end;
$$;

create or replace function public.export_backup()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise insufficient_privilege; end if;
  return public.backup_data();
end;
$$;

-- Adds the records of one table that are missing here. What is already here is never changed.
-- Accounts and roles are left out on purpose: a file must not be able to give access.
-- 'finish' runs last: number counters move past the restored numbers.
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
    from (select kind, number from public.documents union all select 'project', number from public.client_projects union all select 'receipt', number from public.document_payments) x
    where x.number ~ '^[A-Z]+-\d{4}-\d{1,9}$' group by 1, 2
    on conflict (kind, year) do update set last = greatest(c.last, excluded.last);
    return jsonb_build_object('added', 0, 'failed', 0);
  end if;
  if p_table = 'document_settings' then -- one row that always exists: fill in what is empty
    r := p_rows -> 0;
    update public.document_settings set account_name = coalesce(account_name, r ->> 'account_name'), bank = coalesce(bank, r ->> 'bank'),
      account_number = coalesce(account_number, r ->> 'account_number'), instapay = coalesce(instapay, r ->> 'instapay'), tax_number = coalesce(tax_number, r ->> 'tax_number') where id;
    return jsonb_build_object('added', 0, 'failed', 0);
  end if;
  if p_table not in ('clients', 'documents', 'document_payments', 'client_projects', 'projects', 'packages', 'team_members', 'testimonials', 'faqs',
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

-- 5. What the script in the Google Sheet does besides the sync -------------------
alter table public.messages add column if not exists notified_at timestamptz; -- when the email about it went out
create index if not exists messages_waiting_idx on public.messages (created_at) where notified_at is null;
drop policy if exists "anyone can send a message" on public.messages;
create policy "anyone can send a message" on public.messages
  for insert to anon, authenticated
  with check (status = 'new' and read_at is null and notified_at is null);

create or replace function public.sheet_key_ok(p_token text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.sheet_link where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')) $$;

-- New site messages nobody has opened or been emailed about. p_done: the ones just emailed.
create or replace function public.sheet_messages(p_token text, p_done uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.sheet_key_ok(p_token) then raise exception 'bad key' using errcode = '28000'; end if;
  update public.messages set notified_at = now() where id = any (p_done) and notified_at is null;
  return coalesce((select jsonb_agg(to_jsonb(m)) from (select id, name, email, phone, subject, message, created_at from public.messages
    where notified_at is null and status = 'new' order by created_at limit 50) m), '[]'::jsonb);
end;
$$;

-- The weekly copy. The script calls again with p_saved once the file is in Google Drive.
create or replace function public.sheet_backup(p_token text, p_saved boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.sheet_key_ok(p_token) then raise exception 'bad key' using errcode = '28000'; end if;
  if p_saved then update public.sheet_link set last_backup_at = now() where id; return '{}'::jsonb; end if;
  return public.backup_data();
end;
$$;

revoke execute on function public.backup_data(), public.export_backup(), public.restore_backup(text, jsonb), public.sheet_key_ok(text),
  public.sheet_messages(text, uuid[]), public.sheet_backup(text, boolean) from public, anon, authenticated;
grant execute on function public.export_backup(), public.restore_backup(text, jsonb) to authenticated;
grant execute on function public.sheet_messages(text, uuid[]), public.sheet_backup(text, boolean) to anon, authenticated;

-- Stage 19: clients, linked to quotations and invoices, and the sales figures on the Overview.
-- public.clients already existed (empty, never used by the site). It is extended, not replaced.

alter table public.clients rename column "Phone" to phone;
alter table public.clients
  add column if not exists contact text,
  add column if not exists phone2 text,
  add column if not exists address text,
  add column if not exists activity text,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now(),
  add constraint clients_lengths_check check (
    char_length(btrim(name)) between 1 and 160 and char_length(contact) <= 120 and char_length(phone) <= 40 and char_length(phone2) <= 40
    and char_length(email) <= 160 and char_length(address) <= 200 and char_length(activity) <= 200 and char_length(notes) <= 2000);
create unique index if not exists clients_name_idx on public.clients (lower(btrim(name)));
drop trigger if exists clients_updated_at on public.clients;
create trigger clients_updated_at before update on public.clients
  for each row execute function public.update_updated_at_column();

drop policy if exists "owner has full access to clients" on public.clients;
create policy "owner and finance read clients" on public.clients
  for select to authenticated using ((select public.is_owner()) or (select public.is_finance()));
create policy "owner and finance add clients" on public.clients
  for insert to authenticated with check ((select public.is_owner()) or (select public.is_finance()));
create policy "owner and finance edit clients" on public.clients
  for update to authenticated
  using ((select public.is_owner()) or (select public.is_finance()))
  with check ((select public.is_owner()) or (select public.is_finance()));
create policy "owner deletes clients" on public.clients
  for delete to authenticated using ((select public.is_owner()));

alter table public.documents
  add column if not exists client_id uuid references public.clients (id) on delete set null,
  add column if not exists paid numeric(14, 2) not null default 0 check (paid >= 0);
create index if not exists documents_client_idx on public.documents (client_id) where client_id is not null;

-- A document finds its client by name, and adds the client when the name is new.
-- Runs on insert and when the name changes, so deleting a client never brings it back.
create or replace function public.documents_link_client()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  c jsonb := case when jsonb_typeof(new.data -> 'client') = 'object' then new.data -> 'client' else '{}'::jsonb end;
begin
  if tg_op = 'INSERT' and new.client_id is not null then return new; end if;
  if tg_op = 'UPDATE' and new.client_name is not distinct from old.client_name then return new; end if;
  insert into public.clients (name, contact, phone, email, address)
  values (btrim(new.client_name), nullif(left(btrim(c ->> 'contact'), 120), ''), nullif(left(btrim(c ->> 'phone'), 40), ''),
          nullif(left(btrim(c ->> 'email'), 160), ''), nullif(left(btrim(c ->> 'address'), 200), ''))
  on conflict (lower(btrim(name))) do nothing;
  select id into new.client_id from public.clients where lower(btrim(name)) = lower(btrim(new.client_name));
  return new;
end;
$$;
revoke execute on function public.documents_link_client() from public, anon, authenticated;
drop trigger if exists documents_link_client on public.documents;
create trigger documents_link_client before insert or update of client_name on public.documents
  for each row execute function public.documents_link_client();

-- Documents saved before this stage: add their clients and the amount received.
insert into public.clients (name, contact, phone, email, address)
select distinct on (lower(btrim(client_name))) btrim(client_name), nullif(left(data #>> '{client,contact}', 120), ''), nullif(left(data #>> '{client,phone}', 40), ''),
       nullif(left(data #>> '{client,email}', 160), ''), nullif(left(data #>> '{client,address}', 200), '')
from public.documents where btrim(client_name) <> '' order by lower(btrim(client_name)), created_at desc
on conflict (lower(btrim(name))) do nothing;
update public.documents d set client_id = c.id from public.clients c where d.client_id is null and lower(btrim(c.name)) = lower(btrim(d.client_name));
update public.documents d set paid = case when d.status = 'paid' then d.total else least(d.total, v.n::numeric) end
from (select id, translate(data ->> 'paid', '٠١٢٣٤٥٦٧٨٩٫٬, ', '0123456789.') as n from public.documents) v
where v.id = d.id and d.kind = 'invoice' and (d.status = 'paid' or v.n ~ '^\d{1,12}(\.\d+)?$');

-- Totals per client and currency. Drafts and cancelled invoices are not sales.
-- security_invoker: the caller's own row access applies.
create or replace view public.client_totals with (security_invoker = true) as
select client_id, currency,
       coalesce(sum(total) filter (where kind = 'invoice' and status in ('sent', 'paid')), 0) as sales,
       coalesce(sum(paid) filter (where kind = 'invoice' and status in ('sent', 'paid')), 0) as collected,
       count(*) filter (where kind = 'invoice' and status in ('sent', 'paid')) as invoices,
       count(*) filter (where kind = 'quotation') as quotations
from public.documents where client_id is not null group by client_id, currency;
revoke all on public.client_totals from anon;
grant select on public.client_totals to authenticated;

-- Everything the sales block on the Overview shows, in one call.
create or replace function public.finance_overview(p_today date default current_date)
returns json language sql stable security invoker set search_path = ''
as $$
  with inv as (
    select id, number, client_name, currency, status, issue_date, until_date, total, paid, created_at
    from public.documents where kind = 'invoice' and status in ('sent', 'paid')
  ), months as (
    select g::date as m from generate_series(date_trunc('month', p_today) - interval '5 months', date_trunc('month', p_today), interval '1 month') g
  ), cur as (
    select currency, count(*) as n from inv group by currency
  )
  select json_build_object(
    'year', extract(year from p_today)::int,
    'currencies', coalesce((select json_agg(json_build_object(
      'currency', c.currency,
      'sales', (select coalesce(sum(total), 0) from inv i where i.currency = c.currency and date_part('year', i.issue_date) = date_part('year', p_today)),
      'collected', (select coalesce(sum(paid), 0) from inv i where i.currency = c.currency and date_part('year', i.issue_date) = date_part('year', p_today)),
      'due', (select coalesce(sum(total - paid), 0) from inv i where i.currency = c.currency and i.status = 'sent'),
      'due_count', (select count(*) from inv i where i.currency = c.currency and i.status = 'sent'),
      'late', (select coalesce(sum(total - paid), 0) from inv i where i.currency = c.currency and i.status = 'sent' and i.until_date < p_today),
      'late_count', (select count(*) from inv i where i.currency = c.currency and i.status = 'sent' and i.until_date < p_today),
      'months', (select json_agg(json_build_object('month', months.m,
                   'sales', (select coalesce(sum(total), 0) from inv i where i.currency = c.currency and date_trunc('month', i.issue_date) = months.m),
                   'collected', (select coalesce(sum(paid), 0) from inv i where i.currency = c.currency and date_trunc('month', i.issue_date) = months.m)) order by months.m) from months)
    ) order by c.n desc, c.currency) from cur c), '[]'::json),
    'late', coalesce((select json_agg(x) from (
      select id, number, client_name, currency, total - paid as due, p_today - until_date as days
      from inv where status = 'sent' and until_date < p_today order by until_date limit 5) x), '[]'::json),
    'quotes_waiting', (select count(*) from public.documents where kind = 'quotation' and status = 'sent' and until_date >= p_today)
  );
$$;
revoke execute on function public.finance_overview(date) from public, anon;
grant execute on function public.finance_overview(date) to authenticated;

-- Stage 18: quotations and invoices.
-- Private data: only the owner and finance roles can read it. The public site never does.

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quotation', 'invoice')),
  number text not null default '',              -- filled by the trigger below, then fixed
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'paid', 'cancelled')),
  issue_date date not null default current_date,
  until_date date not null,
  client_name text not null check (char_length(client_name) between 1 and 160),
  currency text not null default 'EGP' check (currency ~ '^[A-Z]{3}$'),
  total numeric(14, 2) not null default 0 check (total >= 0),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 200000),
  quotation_id uuid references public.documents (id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_dates_check check (until_date >= issue_date),
  constraint documents_status_kind_check check (
    status in ('draft', 'sent')
    or (kind = 'quotation' and status in ('accepted', 'rejected'))
    or (kind = 'invoice' and status in ('paid', 'cancelled'))
  )
);
create unique index if not exists documents_number_idx on public.documents (number);
create index if not exists documents_kind_created_idx on public.documents (kind, created_at desc);
create index if not exists documents_quotation_idx on public.documents (quotation_id) where quotation_id is not null;

alter table public.documents enable row level security;
create policy "owner and finance manage documents" on public.documents
  for all to authenticated
  using ((select public.is_owner()) or (select public.is_finance()))
  with check ((select public.is_owner()) or (select public.is_finance()));

-- Numbers: QT-2026-0001 and INV-2026-0001, counted per kind and year.
-- A separate counter means a deleted document's number is never handed out again.
create table if not exists public.document_counters (
  kind text not null,
  year int not null,
  last int not null,
  primary key (kind, year)
);
alter table public.document_counters enable row level security; -- no policies: only the trigger touches it

create or replace function public.documents_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  y int;
  n int;
begin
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
revoke execute on function public.documents_before_write() from public, anon, authenticated;
drop trigger if exists documents_before_write on public.documents;
create trigger documents_before_write before insert or update on public.documents
  for each row execute function public.documents_before_write();

-- One row of settings: payment details for invoices and the default VAT.
-- Kept out of site_content, which anyone can read.
create table if not exists public.document_settings (
  id boolean primary key default true check (id),
  account_name text check (char_length(account_name) <= 160),
  bank text check (char_length(bank) <= 160),
  account_number text check (char_length(account_number) <= 60),
  instapay text check (char_length(instapay) <= 80),
  tax_rate numeric(5, 2) not null default 14 check (tax_rate between 0 and 100),
  updated_at timestamptz not null default now()
);
insert into public.document_settings (id) values (true) on conflict (id) do nothing;
alter table public.document_settings enable row level security;
create policy "owner and finance read document settings" on public.document_settings
  for select to authenticated using ((select public.is_owner()) or (select public.is_finance()));
create policy "owner updates document settings" on public.document_settings
  for update to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

-- Private bucket for the official letterhead PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stationery', 'stationery', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;
create policy "owner and finance read stationery" on storage.objects
  for select to authenticated
  using (bucket_id = 'stationery' and ((select public.is_owner()) or (select public.is_finance())));
create policy "owner adds stationery" on storage.objects
  for insert to authenticated with check (bucket_id = 'stationery' and (select public.is_owner()));
create policy "owner replaces stationery" on storage.objects
  for update to authenticated
  using (bucket_id = 'stationery' and (select public.is_owner()))
  with check (bucket_id = 'stationery' and (select public.is_owner()));

-- Client reviews (dashboard-managed) and validated social links.
alter table public.testimonials
  add column if not exists role           text,
  add column if not exists role_ar        text,
  add column if not exists company_ar     text,
  add column if not exists review_ar      text,
  add column if not exists client_name_ar text,
  add column if not exists photo_url      text,
  add column if not exists published      boolean not null default false,
  add column if not exists sort_order     integer not null default 0,
  add column if not exists created_at     timestamptz not null default now(),
  add column if not exists updated_at     timestamptz not null default now();

alter table public.testimonials drop constraint if exists testimonials_len;
alter table public.testimonials add constraint testimonials_len check (
  char_length(btrim(client_name)) between 1 and 120
  and (review is null or char_length(review) <= 1200)
  and (review_ar is null or char_length(review_ar) <= 1200));
alter table public.testimonials drop constraint if exists testimonials_photo_fmt;
alter table public.testimonials add constraint testimonials_photo_fmt check (
  photo_url is null or (photo_url ~ '^https://[^ ]+$' and char_length(photo_url) <= 600));

drop policy if exists "public reads published testimonials" on public.testimonials;
create policy "public reads published testimonials" on public.testimonials
  for select to anon, authenticated using (published);

create or replace function public.touch_testimonials()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
drop trigger if exists touch_testimonials on public.testimonials;
create trigger touch_testimonials before update on public.testimonials
  for each row execute function public.touch_testimonials();

-- Social links live in site_content as link.<network>; they must be https URLs.
alter table public.site_content drop constraint if exists site_content_link_https;
alter table public.site_content add constraint site_content_link_https check (
  key not like 'link.%' or en is null or (en ~ '^https://[^ ]+$' and char_length(en) <= 300));

-- Stage 7: editable FAQ + contact details
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) <= 300),
  question_ar text check (question_ar is null or char_length(question_ar) <= 300),
  answer text not null check (char_length(answer) <= 3000),
  answer_ar text check (answer_ar is null or char_length(answer_ar) <= 3000),
  published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.faqs enable row level security;
create policy "Public reads published faqs" on public.faqs for select using (published);
create policy "Owner manages faqs" on public.faqs for all to authenticated using (public.is_owner()) with check (public.is_owner());

create or replace function public.touch_faqs() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch_faqs before update on public.faqs for each row execute function public.touch_faqs();

alter table public.site_content add constraint site_content_contact_fmt check (
  key not like 'contact.%' or en is null or (
    char_length(en) <= 120 and en !~ '[<>"]' and (
      (key = 'contact.email' and en ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') or
      (key in ('contact.phone1','contact.phone2') and en ~ '^\+?[0-9 ()-]{6,24}$')
    )
  )
);

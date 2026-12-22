-- Stage 9: Behance-style project pages built from ordered content blocks
alter table public.projects add column if not exists blocks jsonb;
alter table public.projects add column if not exists page_bg text;
alter table public.projects add constraint projects_blocks_array check (blocks is null or (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 80));
alter table public.projects add constraint projects_page_bg_fmt check (page_bg is null or page_bg ~ '^#[0-9A-Fa-f]{6}$');

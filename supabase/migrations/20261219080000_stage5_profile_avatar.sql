-- Profile picture: public https URL of a file in the uploads bucket (avatars/ folder).
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles drop constraint if exists profiles_avatar_url_fmt;
alter table public.profiles add constraint profiles_avatar_url_fmt
  check (avatar_url is null or (avatar_url ~ '^https://[^ ]+$' and char_length(avatar_url) <= 600));

-- The heading over a profile's bio ("About me" when null). One short line; written only by the Edge Function.
alter table public.profiles
  add column bio_title text check (bio_title is null or char_length(bio_title) <= 28);

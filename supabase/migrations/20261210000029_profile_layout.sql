-- Profile showcases, Steam-style: the public page is a list of showcases the owner adds, removes and orders.
-- ["bio","badges","favorites",...] in page order; null = the default layout. Written only by the Edge Function
-- (validated there), so no new column grants.
alter table public.profiles
  add column layout jsonb check (layout is null or (jsonb_typeof(layout) = 'array' and jsonb_array_length(layout) <= 12));

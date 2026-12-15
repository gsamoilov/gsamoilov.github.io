-- Custom bio emojis: [{ n: "name", d: "data:image/webp;base64,..." }], 64x64 images cropped in the browser.
-- Written only by the Edge Function, which checks names, count, size and image format.
alter table public.profiles
  add column emojis jsonb check (emojis is null or (jsonb_typeof(emojis) = 'array' and jsonb_array_length(emojis) <= 10));

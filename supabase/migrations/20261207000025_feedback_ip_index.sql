-- The feedback flood guard also counts recent messages per IP address (so a new account or private window
-- doesn't reset it); index that lookup.
create index if not exists feedback_ip on public.feedback (ip, created_at desc);

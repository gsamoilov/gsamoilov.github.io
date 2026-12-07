-- Keep the sender's IP address on feedback (shown to the owner only, in the staff panel).
alter table public.feedback add column if not exists ip text not null default '' check (char_length(ip) <= 64);

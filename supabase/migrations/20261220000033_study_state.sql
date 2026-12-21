-- /study: each signed-in student's saved tools (bibliography, flashcards, planner, settings) as one JSON document.
-- Strictly per-user: RLS lets a user read and write only their own row.
create table public.study_state (
  user_id    uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  data       jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 2000000),
  updated_at timestamptz not null default now()
);
alter table public.study_state enable row level security;

create policy "study_state: read own"   on public.study_state for select to authenticated using (user_id = (select auth.uid()));
create policy "study_state: add own"    on public.study_state for insert to authenticated with check (user_id = (select auth.uid()));
create policy "study_state: edit own"   on public.study_state for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "study_state: delete own" on public.study_state for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.study_state from anon;
grant select, insert, update, delete on table public.study_state to authenticated;
grant select, insert, update, delete on table public.study_state to service_role;

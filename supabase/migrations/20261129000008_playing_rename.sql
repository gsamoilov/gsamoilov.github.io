-- Let the site repair a Playing entry's display name / cover (e.g. one saved before the name had loaded).
create policy "playing: rename own" on public.playing for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (game_name, cover_url) on table public.playing to authenticated;

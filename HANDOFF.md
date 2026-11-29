# samoilov.org — handoff notes

Read this first if you're picking up the project in a new chat. It holds what the code alone can't tell you:
the owner's preferences, decisions and their reasons, setup, and the current to-do list. Keep it up to date.

## What it is
A gaming companion. Open samoilov.org next to your PC/console and land on your current game: independent wiki,
missed achievements/trophies, private notes, patch notes. Plus discovery (search any game, Trending/Popular from
Steam, "I'm feeling lucky" D20), game landing pages, a profile with stats card, friends, price watch.
Name stays **samoilov** (owner's surname; domain is samoilov.org).

## Owner preferences (important)
- Owner is new to web dev: explain setup steps they must do themselves as **numbered instructions**.
- **Pushing to `main` is allowed** (owner said so explicitly). Develop on the session branch, then
  `git push origin HEAD:main` (fast-forward). If a permission check blocks it, ask the owner to say "push it".
- Functionality first, polish later — but visual quality matters ("good enough to show off").
- No reviews/ratings/game logging (that's a friend's site, clogsz.com). Reviews *shown from Steam* are fine.
- Mobile-first; used on a phone next to the PC.
- Look: dark, theme-able; default theme **Crimson = maroon** (not orange-red).
- Fonts: **Chakra Petch** for titles/headings, **Space Grotesk** for body/small text,
  **Unbounded** for big short numbers (player count, %, scores).
- Centrepiece: a 3D **save point crystal** (three.js) on the home page; each theme gives it a different look.
  A **D20** ("I'm feeling lucky") picks a game from Steam Trending; it snaps to the face pointing at you.
- No React: the site uses Preact; three.js works directly (decided, don't switch).
- Owner wants fun, interactive theme backgrounds (not just "particles run away from the cursor"), click effects.

## Stack
- Frontend: Vite + Preact + TypeScript, GitHub Pages (custom domain via `public/CNAME`), deployed by
  `.github/workflows/deploy.yml` on push to `main` (also runs Vitest + Deno tests).
- Backend: Supabase (Postgres + RLS on every table, Edge Functions in Deno). Migrations + functions deploy via
  `.github/workflows/supabase.yml` (CLI pinned 3.4.0; `db push --remote --yes`, `functions deploy --use-api`).
- Daily job: `.github/workflows/refresh-playtime.yml` calls `refresh-playtime` (snapshots recently-played hours;
  fails/emails when the PSN token is broken or has < 7 days left).

## Secrets (names only, never values)
- GitHub variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_PROJECT_REF`.
- GitHub secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `CRON_SECRET`.
- Supabase Edge Function secrets: `STEAM_API_KEY`, `CRON_SECRET`, `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`,
  `PSN_NPSSO` (token of a dedicated PlayStation account; renew ~every 2 months), `OPENXBL_API_KEY`.

## Key decisions and why
- Steam login = OpenID 2.0 verified in `steam-auth`; Supabase session minted via generateLink + verifyOtp.
  New-style Supabase keys are preferred over legacy (legacy may be disabled). Tables need explicit GRANTs
  (new projects grant nothing by default → 42501 errors otherwise).
- Steam Family Library: borrowed games aren't in GetOwnedGames. Hours only via "recently played" (2-week window);
  we save them in `known_playtime` so they persist. Achievements for family games work via the normal API.
  "Family game" label requires evidence (recent play or unlocked achievements).
- PlayStation: unofficial psn-api with ONE site token (owner's spare account); users link their PSN name and prove
  ownership with a code in "About me". Hours for PS4/PS5 only. Users need privacy "Anyone" for trophies/games.
- Xbox: OpenXBL personal key (free tier 150 req/h; budgeted at 140/h, cached 2 h). Link by gamertag + code in bio.
  No hours from this API. Owner couldn't test Xbox linking (his account had no bio field) — unresolved.
- Search: IGDB (all platforms) + "name contains" query, re-ranked by popularity, typo correction from a weekly
  vocabulary, DLC/bundles/mods hidden (they show on the game's landing page instead).
- Prices: CheapShark (free, USD only). SteamDB has no API (and asks not to be scraped) — rejected.
- Wikis: Indie Wiki Buddy list (MIT) → independent wiki; Fandom only as a link with a warning.
- Each game has two pages: landing `/game/<appid>` (`/g/<igdbId>` for non-Steam) and companion `.../play`.

## Done (high level)
Phases 1–6: site, Steam login, companion page, Playing/Now playing, profile (stats card, friends, price watch),
search/trending/popular, PSN/Xbox linking, landing pages, themes, save point, D20, favicon.

## Open to-dos (as of the themes/companion overhaul)
- Remind owner about **SteamGridDB** (logos for non-Steam games; free API key, ~2 min setup) — done in chat, awaiting answer.
- Xbox linking: owner's Xbox account had no bio field → consider Location field or unverified linking.
- Bug list reported to owner (see chat); fix the ones they pick:
  pages crash on malformed API data (profile stats, friends), free games show "No price info", data never
  refreshes within a session (memo cache), lightbox doesn't lock page scroll, background click effects also fire on
  buttons/links, notes are shared across platforms (by design?).

## Themes (current)
Crimson (default, maroon), Abyss, Void, Frost (winter forest), Autumn, Synthwave, Cyberpunk, Terminal.
Each: CSS tokens in `src/styles/themes.css`, save-point look + D20 + backdrop in `src/lib/theme.ts`,
animated background in `src/backdrops/<kind>.ts` (loaded on demand by `src/lib/backdrop.ts`).

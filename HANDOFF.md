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
  `PSN_NPSSO` (token of a dedicated PlayStation account; renew ~every 2 months), `OPENXBL_API_KEY`,
  `STEAMGRIDDB_API_KEY` (logos for non-Steam games / Steam fallback).

## Key decisions and why
- Steam login = OpenID 2.0 verified in `steam-auth`; Supabase session minted via generateLink + verifyOtp.
  New-style Supabase keys are preferred over legacy (legacy may be disabled). Tables need explicit GRANTs
  (new projects grant nothing by default → 42501 errors otherwise).
- Steam Family Library: borrowed games aren't in GetOwnedGames. Hours only via "recently played" (2-week window);
  we save them in `known_playtime` so they persist. Achievements for family games work via the normal API.
  "Family game" label requires evidence (recent play or unlocked achievements).
- PlayStation: unofficial psn-api with ONE site token (owner's spare account); users link their PSN name and prove
  ownership with a code in "About me". Hours for PS4/PS5 only. Users need privacy "Anyone" for trophies/games.
- Xbox: OpenXBL personal key (free tier 150 req/h; budgeted at 140/h, cached 2 h). Linked by gamertag alone, marked
  **unverified** (owner's account had no bio field, so the code proof was dropped). Several users may claim the same
  gamertag, so a fake claim never blocks the real owner; it only shows what Xbox makes public. No hours from this API.
- Search: IGDB (all platforms) + "name contains" query, re-ranked by popularity, typo correction from a weekly
  vocabulary, DLC/bundles/mods hidden (they show on the game's landing page instead).
- Prices: CheapShark (free, USD only). SteamDB has no API (and asks not to be scraped) — rejected. Other currencies:
  converted with daily ECB rates (frankfurter.dev, `rates` action) and shown with "≈"; the choice is saved in
  `profiles.currency`. Free games say "Free to play".
- Public profiles: `/u/<steamid>`, on by default (`profiles.public_page`), shown in the owner's chosen
  `profiles.page_theme` (visitors' own theme comes back when they leave). Found by Steam name in search
  (`people` in the search response). "Friends on samoilov" links there.
- Logos: Steam's library logo, else SteamGridDB; transparent margins trimmed in the browser (`src/lib/trimImage.ts`).
- Theme switching keeps one WebGL renderer per 3D object (`stage.rebuild`), and backgrounds are preloaded, so
  switching doesn't lag. Cyberpunk cube glitches when spun faster than `GLITCH_SPIN` (src/three/saveCrystal.ts).
- Wikis: Indie Wiki Buddy list (MIT) → independent wiki; Fandom only as a link with a warning.
- Each game has two pages: landing `/game/<appid>` (`/g/<igdbId>` for non-Steam) and companion `.../play`.

## Done (high level)
Phases 1–6: site, Steam login, companion page, Playing/Now playing, profile (stats card, friends, price watch),
search/trending/popular, PSN/Xbox linking, landing pages, themes, save point, D20, favicon.
Polish round (Nov 29): theme icons in the menu, notes strip + friends pill on the companion, eased slider snapping,
home hero reveal, background tweaks per theme, logo trimming + SteamGridDB, public profiles, people search,
currency picker, unverified Xbox linking.

## Open to-dos (NEXT SESSION: do these, then push to main)
Owner's "small bug fixes" list (Nov 29), not started yet except where noted:
1. Cyberpunk favicon → **option C** from `previews/cyberpunk-favicon.html` (yellow hex cube, thin cyan outline,
   white 20% top face, right face black 22%, cyan diamond core, cyan glow; NO inner Y lines — owner: "no outlines
   inside like others"). Replace `cubeSvg` in `src/lib/crystalIcon.ts`.
2. Cyberpunk save gem glitch: threshold too low (raise `GLITCH_SPIN` in src/three/saveCrystal.ts, e.g. 7 → ~12)
   and tone the effect down (fewer/shorter tears, weaker CSS clip/drop-shadow in pages.css `.is-glitching`).
3. "Playing" page too short: make it fill at least the screen height.
4. All text boxes (cards, panels, pills/buttons on backgrounds) get a slight backdrop blur for readability.
5. Home: "Trending & more" hint (`.hero-more`) still overlaps the search bar — move it / give the hero room.
6. Landing page: replace the eyebrow above the logo (developer — release — genres) with the **platforms**, each
   with a small logo (Windows, Apple/macOS, Linux, PlayStation, Xbox, Switch/others). Keep genres where they are.
7. Autumn too barren: add a squirrel on the ground that now and then digs a hole and hops out. Calm, not busy.
8. Companion: "Where I left off" strip must go BELOW the platform selector (Companion.tsx).
9. Cyberpunk billboards: some text overflows the ads — clip to the ad rect / shrink text to fit (cyberpunk.ts drawAd).
10. New **Anime** theme ("Sakura Dusk") — backdrop already written in `src/backdrops/anime.ts`, preview in
    `previews/anime-theme.html` (rebuild with the scratch script approach: strip TS types + inline). Owner feedback:
    - cloud bottoms are cut off (the flat-base clip rect in drawCloud is too high / too hard; lower it or soften)
    - populate it more: e.g. cars passing on a road (headlights), maybe more life. Keep it calm.
    Then wire it in: BackdropKind 'anime' + LOADERS in backdrop.ts, theme entry in theme.ts (crystal: hex,
    body 0xe8669a, edge 0xffe0ee, core '#fff4c2', light 0xff8fb7; die body 0x2a1f4a edge 0xff8fb7 num '#ffe0ee';
    colors ['#ffa6c9','#ffe3ee','#fff4c2']), tokens in themes.css (bg #0e0a1f, acc gradient #ff8fb7→#ffb3cf→#b69cff),
    add 'anime' to the profiles.page_theme check (new migration).
11. Footer (ads/credits area) a bit taller so its text sits centred.
12. Public profile "Playing lately": also include PlayStation and Xbox games played in the past 2 weeks
    (use lastPlayed from psnLibrary/xboxLibrary for that user's linked accounts in people.ts; show platform badge).
13. New **Manga** theme: greyscale / warm paper (grey-beige-off-white), line-art look, comic print shading with
    halftone dots (screentone circles). Backdrop idea: ink line-art scenery, speed lines / screentone panels,
    ink-splash click effect; keep it calm. Show the owner a preview HTML first (like previews/anime-theme.html).
    Remember: add to BackdropKind, LOADERS, theme.ts, themes.css, and the profiles.page_theme check migration.
14. Public profile editing → one **"Edit profile"** button (opens an editor; the current PageSettings card on /profile
    moves into it). Never allow custom photos or usernames: avatar + name stay Steam's (Steam moderates them).
15. Profile content options (in the editor):
    - **Favorite games** (pick a few; shown on the public page).
    - Switch "Rarest achievements" ↔ **showcase achievements**, and pick which achievements to show off.
16. **Custom profile link** (samoilov.org/u/<handle> instead of the SteamID), with moderation: unique
    (case-insensitive), 3–20 chars, letters/digits/_/-, reserved words (admin, samoilov, profile, settings, api,
    u, game, g, search, trending, popular, playing, about, auth…), profanity/slur blocklist, rate-limit changes,
    old SteamID URL keeps working. Enforce in the DB (unique index on lower(handle) + check constraint) and in an
    Edge Function, not only in the browser.
17. **Bio** in the editor, with images. Each image has a checkbox "foldable": when on, it shows collapsed behind a
    "> Show ____" toggle whose label the user types (e.g. "Show Face", "Show Avatar").
    NOTE for planning: image uploads bring the same moderation problem as custom photos. Discuss with the owner:
    size/type limits, Supabase Storage with RLS, a report button, maybe only folded-by-default images, or
    links-only. Bio text also needs length limits + basic filtering.
18. **Profile badges** / site achievements (was on hold, now on the list): e.g. glitch out the Cyberpunk save
    point, get eaten by the anglerfish; shown on the public page.
19. **Phones**: tone the theme backgrounds down; turn off cursor-only effects (mouse-follow, hover, click
    effects) for touch input (`pointerType !== 'mouse'`, or `(hover: none)`); fewer particles.
20. **Footer** doesn't fully show on mobile (hidden behind the bottom tab bar → add bottom padding / safe area).
21. **Mobile pull/overscroll chaos**: when you pull the page up, elements "scatter" every frame. Likely cause: the
    address bar showing/hiding fires `resize`, and the backdrop's resize() re-randomises the whole scene (trees,
    buildings, palms…) and the home hero pin re-measures. Fix ideas: ignore height-only resizes on touch devices
    (only rebuild when width changes), use `100lvh`/fixed canvas height, avoid re-randomising on resize
    (seeded layout), `overscroll-behavior-y: none` on body.
Answered: a game's About text = Steam store description (developer-written) or IGDB summary; not AI.
Also still open: data never refreshes within a session (memo cache in steamClient).

## Local dev notes
- Deno isn't preinstalled in fresh cloud sessions: `curl -fsSL https://deno.land/install.sh | sh -s -- -y`, then
  `~/.deno/bin/deno test --allow-env --allow-read --config tests/deno/deno.json tests/deno/`.
- To see backend-dependent pages locally, run Vite with fake `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` and
  intercept `**/functions/v1/steam` in Playwright with canned JSON.

## Themes (current)
Crimson (default, maroon), Abyss, Void, Frost (winter forest), Autumn, Synthwave, Cyberpunk, Terminal.
Each: CSS tokens in `src/styles/themes.css`, save-point look + D20 + backdrop in `src/lib/theme.ts`,
animated background in `src/backdrops/<kind>.ts` (loaded on demand by `src/lib/backdrop.ts`).

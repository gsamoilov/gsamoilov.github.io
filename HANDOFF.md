# samoilov.org — handoff notes

Read this first if you're picking up the project in a new chat. It holds what the code alone can't tell you:
the owner's preferences, decisions and their reasons, setup, and the current to-do list. Keep it up to date.

## What it is
A gaming companion. Open samoilov.org next to your PC/console and land on your current game: independent wiki,
missed achievements/trophies, private notes, patch notes. Plus discovery (search any game, Trending/Popular from
Steam, "I'm feeling lucky" D20), game landing pages, a profile with stats card, friends, price watch.
Name stays **samoilov** (owner's surname; domain is samoilov.org).

## Owner preferences (important)
- **Updates while working:** send short progress updates in the middle of work (keep them short). When done, put the
  final summary after a clear visual divider (e.g. a `---` rule and a heading) so it stands apart from the updates.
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
  converted with daily rates (open.er-api.com, 160+ currencies incl. AED/RUB, credit on About; frankfurter.dev as backup; `rates` action) and shown with "≈"; the choice is saved in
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

## Open to-dos
- Owner to test the Nov 30 round (list below) on the live site and phone.
- Bio images: owner chose "no images for now" (text-only bio). Revisit only with moderation (size limits, report
  button, folded by default).

## Done Nov 30
Cyberpunk favicon option C; calmer/later glitch (GLITCH_SPIN 13); platform logos above game logos
(src/lib/platforms.ts + PlatformBadges; IGDB consoles merged into Steam games); frosted text boxes; full-height
Playing page; footer clears the phone tab bar; notes strip below platform picker; billboard text clipped/fitted;
Autumn squirrel (digs, dives, pops out); Anime "Sakura Dusk" theme (clouds, houses, road + cars, lamp, train);
Manga theme (light: paper, screentone, line-art skyline, speed lines, focus-line clicks with katakana SFX);
phones: no cursor/tap effects, dimmer backdrop, no re-randomising when the address bar moves, hero pin measured
on width change only; profile editor (one "Edit profile" button: public toggle, custom link with moderation,
page theme, bio, favorite games, rarest vs picked showcase achievements); public pages by /u/<handle> or SteamID,
with console games from the last 2 weeks; site badges (glitched, snack, nat20, theme-hopper client-earned;
save-made, all-platforms worked out on the server) with unlock toasts.
Moderation lives in supabase/functions/steam/profileEdit.ts (reserved names, strong/mild word lists with
leetspeak undo, 7-day link cooldown, bio cleaning). New profile columns are written only by the Edge Function.

## Done Nov 30 (round 2)
Save-point picker renders on <body> (portal) with a light blur; platforms under the title; hero fades out before the
Trending row reaches the search bar; sliders glide to the NEAREST item (480–950 ms, ease-in-out); Manga: 3 speed
lines, no moon, varied clouds (heaps/streaks/puffs, some toned), cel-shaded outlined shards; Synthwave shadow palm
grove on dunes left of the city; Autumn parallax leaf floor (3 layers) + mushrooms/stones; Cyberpunk glitch at
20 rad/s; `?debug` panel (live spin meter, badge triggers, "Actually award badges" checkbox; `?debug=off`).
More badges: linked, note-taker, deal-hunter, quester, curator, personalized (server), perfectionist, veteran
(from Steam stats), wiki-reader, explorer, night-owl (browser). Profile shelves (`game_shelf` table, `shelf`
action): Games played (auto from Steam/PSN/Xbox + added − hidden, with platform filter) and Wishlist (want to play;
was called Quest Log, list id 'quest' in the DB). Home has a "Coming soon" row (`upcoming` action, IGDB hypes,
next 6 months). Hero copy mentions PlayStation & Xbox. Landing: About+genres in a frosted box, fact cards frosted.
Idea list for the home "What you get on every game" section was given to the owner in chat (not built).

## Roles & moderation
`profiles.role` (user/mod/owner, server-written only) and `profiles.mod_hidden`. The owner is the account with
SteamID 76561199467818742 (samoilov.org/u/yum), set in migration 20261130000012. Mods/owner get a moderation panel
on public pages (reset link, edit/clear bio, clear favorites/showcase/wishlist, remove fun badges, hide/unhide page);
the owner can make/remove mods. Rules: mods act on regular users only; owner on everyone but themselves; checked
in supabase/functions/steam/mod.ts and logged in `mod_log`. Owner/Moderator show as gold badges.

## /go link hub
samoilov.org/go: the owner's socials page (not linked anywhere, noindex, no site chrome). One row in `link_hub`
(public read). Owner-only editor on the page (title, description, picture: Steam avatar / a link's profile
picture / none, theme, accent colour, button style, animated background, up to 40 links with icon: site icon /
profile picture / none). `hub-save` validates links (https only) and copies each icon into the public `hub` storage
bucket: site icons via Google's favicon service, profile pictures via unavatar.io (Instagram, TikTok, X, YouTube
@handles, Twitch, GitHub, Reddit, Bluesky, SoundCloud, Telegram…; unavatar has a small daily anonymous quota, so
a failed fetch falls back to the site icon and "Refresh icon" retries on the next save).

## Midnight theme + themed home-screen icons
`lofi` ("Midnight") is a /go-only theme (`hubOnly: true`: not in the theme menu, profile themes or theme-hopper):
teal + gold, lo-fi room at night (rain on the window, city outside, lamp, plant, mug, headphones), visualiser
bars that react to mouse speed/position and pulse on click (src/backdrops/lofi.ts). The hub uses it (migration 14).
Home-screen icons follow the theme at the moment you add the site: applyTheme points apple-touch-icon at
/images/touch/<theme>-180.png and the manifest at /manifests/<theme>.webmanifest (192/512/maskable per theme).
Regenerate them after changing a theme's crystal colours (render each theme's crystalSvg on its swatch[0]).

## Dec 4 round
Phone tab bar: icons only (Home · Playing raised in the middle · your Steam avatar). Theme menu is a full-width
panel on phones. Playing page overflow fixed (flex children need min-width: 0). Home hero: feature chips instead of
the paragraph; D20 after Popular. Owner/mod shown as a crown/shield next to the name (hover label); achievements
in a foldable box. Underground theme (pixel ruins, 3D save star: CrystalShape 'star'). /go Midnight redrawn in a
three-quarter view (cat on the sill: tap to wake; lamp on; physics yarn ball + music notes you can fling; touch
works there: effects can set `touch: true`), accent colour recolours the scene, picture picker + uploads
(`hub-upload`, content-checked, own bucket only), custom link icons, full-screen editor on phones.
Mobile audit script idea: load each route at iPhone size with fake session + canned data and list elements whose
right edge passes 390px (see the session notes; needs Vite with fake VITE_SUPABASE_* env).

## Dec 5 round
Phone design pass (centred profile headers, 2-col button grid, 3-across covers, stacked forms, compact currency).
`.badge` class clash fixed (achievement badges are `.ach-badge`; `.badge` belongs to Poster). Underground text
boxes wrap lines (never squeeze with maxWidth). /go theme is now **Catnap** (catnap.ts; lo-fi removed): three cats
(sleeper on the cat tree, sitter whose eyes follow you and swats toys, walker), yarn + toy mouse with real gravity,
paw prints; dragging captures touch (effect.capturing → touchmove preventDefault) and the page has no text selection.
New themes (inspired-by, all original art): Ragnarök (norse.ts: serpent coils, runestones, frost axe throw),
Hollow (hollow.ts: rainy spire city, lanterns, glowing bugs, a bench, soul wisps), Neon Coast (coast.ts: sunset
beach, skyline, palms, car, speedboat, five wanted stars on click).

## Dec 5 round 2
Theme list now: Crimson, Alien Sea, Void, Autumn, Cyberpunk, Anime, Manga, Underground, Ragnarök, Hollow,
Neon Coast, Terminal (+ Catnap for /go only). Retired: Abyss → Alien Sea (subsea.ts), Frost → Ragnarök (now a dark
Norse forest with draugr peeking from trees; 3D axe save point, CrystalShape 'axe'), Synthwave → Neon Coast. Old ids
map to the new ones (RENAMED in theme.ts, the pre-paint script in index.html, and migration 18 for DB rows).
Theme picker is a tile grid that stays open while you try themes. Safari gradient-text repaint is forced on theme
change (applyTheme). Snack badge now comes from the Alien Sea leviathan. Neon Coast: six stars.

## Dec 5 round 3: one save point per theme
Every theme's save point is a different shape (CrystalShape in theme.ts; 3D in src/three/saveCrystal.ts, 2D icon
paths in src/lib/crystalIcon.ts): crimson octa, aliensea cluster, void geode, autumn leaf, cyberpunk cube, anime
sakura, manga diamond (sketch look), underground star, ragnarok omega, hollow emblem, neoncoast ring (spins like a
loading spinner), lightbulb bulb, realm pillar, terminal dodeca. The 'axe' shape is gone.
Ragnarök is a snowy frost forest again (norse.ts) with draugr, runestones and the axe throw. Dec 7: draugr are slow
(lean out over ~3 s, linger 3.5–6 s, freeze 0.6 s when the cursor comes near, then shuffle back) so an axe throw can hit.
Alien Sea (subsea.ts) is now bright shallows: sand, brain/table/tube coral, glowing fans, gently swaying seagrass
(no cursor physics), schools of yellow big-eyed fish; no leviathan. Snack badge: put the cursor in the big round
fish's mouth while it gulps.
New theme Lightbulb (phosphor.ts): a blue night world, a distant tower, glowing phosphor plants and specks; save
point is a lightbulb. Migration 19 allows it as a page theme; hub.ts THEMES lists it.
Per-theme touch icons regenerated for all 14 themes (public/images/touch, public/manifests).

## Dec 5 round 4
- Display names changed (ids unchanged): hollow → Undercity, neoncoast → Afterglow, lightbulb → Phosphor.
- Undercity save point: a simplified glowing bug emblem ('emblem'; outline data EMBLEM in crystalIcon.ts is
  shared by the 3D and 2D versions). Replaces the swirl/bench.
- Phosphor: pixel-art blue wasteland (drawn at 1/4 resolution, scaled up with hard pixels), tall rim-lit tower
  between the headline and the save point; round tilted bulb with a purple base (vertex colours) and a
  torus-knot filament as its core.
- /go: the cat room (catnap.ts) is gone. New hub-only theme Sunlit Realm (id 'realm', realm.ts): golden-hour
  meadows, snowy mountains, floating islands, broken pillars and rubble, grass that parts round the cursor,
  golden motes, birds. Save point 'pillar'. Migration 20 moves link_hub from catnap → realm; RENAMED maps
  catnap/lofi → realm.

## Dec 5 round 5: phone layouts
- src/styles/mobile.css (loaded last) rebuilds phone screens: centred home hero with full-width buttons, compact
  "what you get" rows; trending/popular/search as list rows; full-width platform switch in the companion.
- Playing on phones: a swipeable cover carousel (CoverCarousel in NowPlaying.tsx, scroll-snap; the centred
  cover is the selected game, dots underneath). Desktop keeps the tabs.
- Notes floating button hides while the in-page "Where I left off" strip is on screen (IntersectionObserver).
- /go birds now burst out from behind a random pillar (front or mid layer), one by one at random angles.
- Phosphor tower: a plain column with a dithered gradient that runs off the top of the screen.

## Dec 5 round 6
- Phosphor redone after a reference shot: near-black violet sky, a big purple cratered hill, the tower as a pale
  lavender beam of light (thin at the top, wide and bright at its foot, little spires round it). Theme tokens
  moved to violet.
- Playing: pencil button opens an edit sheet (↑/↓ reorder, ✕ remove, add via search). Order is saved in
  playing.position (migration 21; nulls = new games, shown first). "Stop playing" button removed. The /playing
  page now only auto-redirects when it opens with exactly one game.
- Carousel: covers scale/fade with the scroll position every frame (no late highlight).
- Performance: home hero fade uses CSS scroll-driven animation where supported, else writes transform/opacity
  directly (no --p custom property restyling the subtree); hero chips drop backdrop blur once scrolled.
  Backdrop canvas on phones: shadowBlur disabled, drawing paused while the page scrolls. Embers and /go motes
  use a cached glow sprite (kit.ts drawGlow). Save point WebGL: pixel ratio ≤1.5 on phones, stops rendering
  once the pinned hero has faded out. Measured (4× CPU throttle, phone emulation): p95 frame 50ms → 17ms.

## Dec 5 round 7
- Afterglow (neoncoast) save point is now 'wanted': a gem-cut five-point star (flat facets, built from raw
  triangles in saveCrystal.ts; faceted 2D icon in crystalIcon.ts). The 'ring' shape is unused.
- Phone top bar: the brand shrinks/ellipsizes so search, theme and account always fit; '.org' hides under
  380px, the wordmark under 330px; side padding respects notches.

## Dec 5 round 8: motion
- src/styles/motion.css (loaded last, all inside prefers-reduced-motion: no-preference) + SmoothNav.tsx.
- Page changes use View Transitions: SmoothNav catches internal link clicks (document bubble phase, after
  element onClick handlers, before preact-iso's window listener) and popstate (capture), and calls route()
  inside document.startViewTransition. Top bar/tab bar have their own view-transition-name so they stay still;
  main fades/blurs out and rises in. Without VT support, main's children still rise in on mount.
- Scroll-in reveal: sections, cards, list rows, stats use animation-timeline: view() (no JS).
- Sheets slide up, popovers pop in, tappables scale on press, posters settle as they load.
- Rule: entrance animations use fill-mode backwards (never both/forwards) on containers, so no transform is
  left behind to break position: fixed children (sheets, notes button).

## Dec 7 round: data refreshes within a session
- Request cache is src/lib/memo.ts (createMemo: per-entry expiry; failures dropped so the next call retries).
  steamClient.ts picks an expiry per kind: LIVE 2 min (your stats/achievements, recent games, friends,
  console libraries), DAILY 15 min (news, prices, charts, upcoming, profile stats), STATIC 6 h (game facts,
  landing pages, IGDB, logos, search).
- useAsync re-runs when you come back to the tab after ≥ 2 min away (STALE_AFTER_MS). That refresh is quiet:
  the old data stays on screen until the new data arrives, and stays if the refresh fails. Unexpired cache
  entries come straight back, so only live data actually refetches.

## Feedback + staff panel (Dec 7)
- "💬 Send feedback" in the footer (every page) and on /profile opens a sheet (Bug / Idea / Other, message, optional
  reply contact when signed out). It sends the page path and a short browser + screen size, and the server keeps the
  sender's IP (feedback.ip, migration 23; the form says so). The owner sees it in an "i" popup on each message
  (mods never get it). Limit: 15 messages per 30 minutes (FEEDBACK_LIMIT / FEEDBACK_WINDOW_MIN), counted per account
  AND per IP (migration 25 indexes feedback.ip), so a new account / private window doesn't reset it. Bot checks: a
  hidden "website" honeypot field (filled → answer ok, save nothing), the form must have been open ≥ 2.5 s (client
  sends `elapsed`; missing → "refresh the page"), and the same message twice from one sender is kept once. A real
  captcha (Cloudflare Turnstile) was offered but not added: it needs the owner's site key + secret.
  Stored in `feedback` (server-only table).
- samoilov.org/staff (noindex, not in the nav; "🛡 Staff panel" button on /profile for staff). Staff = role mod or
  owner. The owner is always SteamID 76561199467818742 (/u/yum): OWNER_STEAMID in mod.ts, re-asserted in migration 22.
  Tabs: Overview (users, new this week, active today/week, public pages, consoles linked, feedback, hidden pages;
  sign-ups per day for 30 days; most-played across everyone's Playing; site announcement; system health: which
  integrations are configured, PSN token days left, cache size), Users (search/sort/filter, hide/unhide, make/remove
  moderator, link to their page for the full mod tools), Feedback (New/Seen/Done, staff notes, owner deletes),
  Staff (team list; owner adds moderators by search), Log (mod_log, with names).
  Actions (Seen/Done/New, notes, delete, hide/unhide, roles, announcement) update the screen at once and save in
  the background, no reload/spinner (useLiveAsync in useAsync.ts: keeps old data while refetching, plus `patch`);
  if a save fails the real data is fetched back.
- Owner-only: roles, announcements, deleting feedback. Server code: supabase/functions/steam/staff.ts.
- Activity: profiles.last_seen_at, written by the `seen` action when a signed-in user opens the site (≤ every 10 min).
- Site announcement: `site_settings` (one row, public read); banner at the top of every page (Announcement.tsx);
  closing it hides that message until a new one is posted.

## /legacy (secret page, Dec 7)
samoilov.org/legacy: the old site ("Greg's Playground", Nov 17–26), recovered from git history (last commit before
Phase 1: f9a0fb4, still on branch claude/dreamy-mayer-9erhqw). Plain static files in public/legacy/, outside the
Preact app; not linked from the main site, noindex on every page. Paths were rewritten from /images, /pages to
/legacy/...; unused old backgrounds were left out. Experiments: bouncing logo, cursor lab, themes (konami → neon on
the home page), VS arena, lava lamp, zen sand, ball pit, bad design, Word Chase, Gradient Labs socials.
New Arcade section (public/legacy/pages/arcade/, shared arcade.css/arcade.js, best scores in localStorage
'legacy-arcade:*'): Stack, Ember storm (dodge; touch moves relative to your finger), Quickdraw (5-round reaction
duel), Yam memory (8 pairs, the frutigeryam picture is one card), Chess (lichess TV + daily puzzle iframes, plus
"Play on chess.com / lichess" buttons in a new tab: chess.com doesn't allow its board to be framed by other sites).

## Local dev notes
- Deno isn't preinstalled in fresh cloud sessions: `curl -fsSL https://deno.land/install.sh | sh -s -- -y`, then
  `~/.deno/bin/deno test --allow-env --allow-read --config tests/deno/deno.json tests/deno/`.
- To see backend-dependent pages locally, run Vite with fake `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` and
  intercept `**/functions/v1/steam` in Playwright with canned JSON.

## Themes (current)
Crimson (default), Alien Sea, Void, Western, Cyberpunk, Anime, Manga, Underground, Ragnarök, Undercity (id hollow),
Afterglow (id neoncoast), Phosphor (id lightbulb), Summit, Terminal (secret) (+ Sunlit Realm, id realm, for /go only).
Each: CSS tokens in `src/styles/themes.css`, save-point look + D20 + backdrop in `src/lib/theme.ts`,
animated background in `src/backdrops/<kind>.ts` (loaded on demand by `src/lib/backdrop.ts`).

## Dec 7 round 2: Western, Summit, secret Terminal, theme menu
- Western replaced Autumn (RENAMED autumn → western in theme.ts + index.html; migration 24 moves saved profiles and
  /go pages). Orange sundown, golden wheat that parts around the cursor, mesas, windmill, hawk, tumbleweed, bottles on
  a fence. Click = gunshot (shake, flash; shatters a bottle / bursts the tumbleweed / dust / bullet hole). Revolver
  cylinder HUD bottom-right: 6 shots, then a 1.6 s reload; clicks while empty go "*click*". Save point: sheriff star.
  Badge "sharpshooter": 6 bottles with one cylinder.
- Summit (Celeste-inspired, original art), redone Dec 7 round 3: pixel art drawn at low resolution (P = 3–6 screen
  px per art px) and scaled up with smoothing off. Indigo→pink banded sky (dithered seams; pinks kept low so the
  headline sits on violet), streak clouds, far ranges, the peak (snow cap over brick ruins, red flag) at 58% across
  on wide screens, a cove with a campfire on its face, two dusky cloud strips drifting at the foot. Shadow cursor
  and dash afterimages are pixel sprites. Strawberries go on ledges or fly (wings) only where `covered()` says the
  page isn't on top (it checks .crystal, hero children, top/tab bar rects; re-placed 1.5 s after resize).
- Terminal is secret (`secret: true`): hidden from the theme menu and profile theme list until the Konami code
  (↑↑↓↓←→←→BA; phones: swipe those directions then tap twice; src/lib/konami.ts). Unlock is kept in localStorage
  'samoilov:unlocked-themes' AND as the account badge "konami" (useBadgeSync re-unlocks on other devices). Anyone
  already using Terminal counts as unlocked. Secret themes don't count toward theme-hopper.
- Theme menu (ThemeSwitcher.tsx): a centered full-screen overlay (portal). Resting the mouse on a tile for 280 ms
  previews it (peekTheme in theme.ts: swaps data-theme only and hides the animated backdrop via html.theme-peek, so
  just the colours change); a long press previews on touch. Click picks; the menu stays open; Esc/backdrop closes.

## Dec 7 round 3: polish
- Lesson: an element with a view-transition-name, will-change: opacity, an opacity animation, filter, mask…
  is a "backdrop root": frosted (backdrop-filter) children inside it only blur what's inside it, not the animated
  background. That silently killed every blur on the site. Now: view-transition-names are only set while a
  transition runs (html.vt, SmoothNav.tsx), and the home hero's scroll fade/will-change only attach once
  scrolled (.is-scrolled, when the chips drop their blur anyway). Don't put those properties on page wrappers.
- Page transitions no longer play twice: the CSS rise-in on `main > *` is off after the first View Transition
  (html.navigated); a route() change made in code (no transition) removes the class so that page still rises.
- Secret badges (glitched, snack, night-owl, konami, sharpshooter, golden-berry): names/descriptions live only in
  supabase/functions/steam/secretBadges.ts. The browser gets them for earned ones: award-badge returns `secret`,
  `my-secret-badges`, and public-profile's `secretBadges`. Cached per device in 'samoilov:secret-badges'.
  Signed out you get "Secret badge found! Sign in to keep it". Your own public page's "see all N badges" shows the
  whole collection: locked ones greyed, locked secret ones a blurred blank with no text in the DOM.
  (The repo itself is public on GitHub, so the source file can still be read there.)
- Theme menu: tiles laid out in balanced rows that always fill the width (rectLayout in ThemeSwitcher.tsx, CSS
  grid with a common-multiple column count). Preview shows a still frame of the theme's background
  (showStillBackdrop in backdrop.ts, cached per theme + screen size); moving between tiles switches at once.
- Terminal: smaller monospace hero headline and chips. Phone profile headers: avatar beside the name, small
  wrapping buttons (about half the height).

## Dec 7 round 4
- No browser confirm()/alert() anywhere: use askConfirm()/showAlert() from components/Dialog.tsx (DialogHost in
  main.tsx). The browser's can be switched off for good ("don't show again"), after which confirm() is always false.
- Removing a row in the staff panel (feedback leaving the filter or deleted, users leaving a filter, team members)
  slides it out and collapses its space first (lib/animateOut.ts, Web Animations).
- Blur audit (headless Chrome, blur on vs. off screenshot diff for every backdrop-filter element): scroll-in
  animations on containers (.profile-section, .shelf, home sections, tab panels) now only move (flow-move), no
  opacity, and use fill backwards: a fading parent is a backdrop root. Frost is stronger (16px; 10px on touch).
  /about (.prose) sits in a frosted box.
- Summit: flag phase accumulates (no more jumps when the wind changes); gusts ease in/out (two-stage smoothing).
  The shadow twin is now a visitor: appears 6–12 s in, stays 8–14 s, then returns every 30–70 s; dusky purple with
  magenta hair trailing and orange eyes.
- Profile header: 68px avatar; with 3+ buttons they get their own row under the name (:has), else on the right.

## Dec 7 round 5
- Frost toned down: 7px (saturate 1.1) on desktop, 5px on touch (4px for /about boxes). Still verified present.
- Summit twin colours are saturated now: #ff3db4 outline/hair (hair shades down to #a00c72), #5b1fa8 body,
  #ff6a00 eyes.
- Feedback senders get a nickname ("excited leopard"): senderAlias(sender_hash) in steam/staff.ts, 48 adjectives
  × 48 animals picked from the hash. Same account (or same IP when signed out) → same name. Shown to all staff
  (it's a hash, not the IP); for signed-out senders it replaces "Anonymous". Older rows with no hash get one
  made the same way as sendFeedback does.

## Dec 7 round 6
- Same speed on every screen: lib/backdrop.ts steps every background in fixed 1/60 s steps (most effects move
  "per frame"). 120/144/240 Hz screens skip frames in between (and paint at 60 fps); 30 Hz screens (iPhone Low
  Power Mode) take two steps per frame and only paint the last (catch-up steps draw through a Proxy whose paint
  calls are no-ops). mouse.vx/vy is measured per step. The 3D save point/D20 flick spin + damping are scaled by
  dt too (three/stage.ts). Test: scratchpad hz.cjs fakes rAF at 30/60/144/240 and reads window.__backdrop
  (dev builds only); every theme ran at 100% ± 0.2% of real time.
- Badges on profiles: a real tooltip (hover, keyboard focus or tap) with what the badge is and how to get it;
  kept inside the window. Staff (mods + owner) can click a secret badge they haven't found to peek: new action
  staff-secret-badges (staff only; the answer stays on the page, never cached on the device).
- Your profile header: on desktop, Edit profile + View public page on the right with a quiet row of account
  links underneath (Steam profile, Staff panel, Feedback, Sign out); phones get the two buttons side by side and
  the links in a row. PlayStation/Xbox link cards: input and button line up, cards start at the top.
- Summit: smaller shadow twin (7×10 cells, same pixel size), slower strawberry bob and wing flaps, less snow,
  fewer gust streaks and campfire sparks.
- Western gunshot: tracer from the six-shooter, starburst flash, faint scene light-up, recoil jolt (not a random
  rattle), gun kick, rising smoke, scorched bullet holes with ricochet sparks, dirt clods in the field.
- Home headline: a faint halo in the page colour behind "Your save point for every game." for readability.
- New theme Overworld (backdrops/sandbox.ts): pixel sandbox world at dusk (moon, hills with parallax, block ground
  that darkens with depth, trees, torches). Click blocks to dig (2–4 hits), drops fly to the cursor; holes grow
  back after 50 s. Click sky: a falling star. A slime hops by now and then (click: pop). Fireflies shy away from
  the cursor; grass bends. Save point: emerald hex. Migration 26 allows it as a page theme; hub.ts too.

## Dec 7 round 7 (back in the original chat)
- Badges: useBadgeSync re-uploads any browser-earned badge (CLIENT_SIDE list in badges.ts, same as CLIENT_BADGES
  on the server) that the account doesn't have, and copies account badges into this device's list. Theme hopper
  maps renamed theme ids (RENAMED) in the tried list. Badge tooltips: hover or keyboard focus only (:focus-visible),
  so they no longer stick after a click.
- Page transitions: no element has a view-transition-name any more; only the root is captured. The old page's
  picture fades over the live new page (which rises in with transform only), so frosted panels keep their blur
  during transitions. SmoothNav no longer toggles html.vt / html.navigated.
- Home headline glow: filter: drop-shadow (hugs the letters) instead of a radial box behind the h1.
- Announcement: outer .wrap + inner .announce, so it lines up with the page (it used to be wider than the content).
- Steam art: newer games only have covers at hashed paths. New action `art { appid }` (steam/art.ts, store's
  IStoreBrowseService/GetItems, cached 7 days) returns cover/hero/header/capsule. Poster falls back to it on error;
  SteamImg (Poster.tsx) does the same for heroes (Game, Landing) and capsules (NowPlaying, search).
- kit.ts pageCovers(x, y, w, h): "is the page drawn over this point" (was Summit's covered()); Western uses it to
  move the bottle fence into the open 1.5 s after resize.
- Western: tumbleweeds are ~200 forked twigs in a ball (makeTwigs), shaded by depth, squash on landing, ground
  shadow, dust; shot = splinters. Mesas: talus slopes, cap rock, strata, sunward rim light, haze; a hoodoo; wagon
  ruts; a little steam train crosses the horizon every 25–50 s. Bottles 1.25× bigger.
- Summit: faceted mountain (main ridge, lit right faces, side spurs, snow in the gullies), pines, a big dithered
  low sun behind the far ranges; strawberries stay off the flag and the campfire.
- Overworld (sandbox.ts): now side-on 2D-sandbox style. P = 2 (3 on > 2200 px) so tiles are ~16 px; rolling
  terrain, rounded tile corners, grass on step sides, winding caves, tall trees (bark, roots, branch tufts, lobed
  crown), leafy parallax forests, puffy cloud sprites, bigger moon. Slime is 16×12, see-through, drops a Gel item.
  Pickups read "Dirt Block (2)", "Stone Block", "Copper Ore", "Gold Ore", "Amethyst", "Gel", "Fallen Star".
- Alien Sea: drawFish() reef fish (tapered body, forked wagging tail, fins, shading, eye glint), bigger schools;
  the big fish has fins, spots, gills, lips (mouth position unchanged for the Snack badge).
- 3D save points: stage.ts gives every scene a RoomEnvironment reflection (PMREM, intensity 0.45). Heart is a cut
  gem (girdle outline + three ridge points per side). Ω has one wide flat bevel (gem cut) and no floating core.

## Dec 7 round 8
- Crossplay badge removed (badges.ts + profileEdit.ts). Hero eyebrow ("For PC, PlayStation & Xbox") is a lit pill.
- Summit: storms (random 3.2 s gust: clouds race, flag whips, wind streaks), strawberries hide behind the mountain
  (drawn before the separate `mountain` canvas) or between the cloud layers, golden berry glow via drawGlow. Heart
  is translucent (0.8) with its core showing; its faces wind outwards (it looked hollow before).
- Alien Sea: fish sprites pre-rendered (FISH_FRAMES), fan sprites with the glow baked in, maxDpr 1.25; schools
  with alignment, flee sideways, kept off the sand (sandY()) and the surface; a dim leviathan silhouette every
  1.5–2.5 min. Effect.maxDpr caps the backdrop canvas resolution (summit/sandbox/phosphor 1).
- Western: Dead Eye. Hits fill a 12-segment meter round the cylinder; when full, a click starts 4.5 s of
  quarter-speed sepia; clicks mark targets (red X), then it fires them all in a volley.
- Gems: star and sakura are gem-cut (gemFromOutline: girdle + facets to a point on both faces), Hollow emblem has
  thick rounded bevels. Ragnarök Ω is closed (ring and bar one shape), red, with dark runes on both faces (vertex
  colours); its icon matches. Overworld is a pylon: zigzag-waisted crystal (trial "gem B") over a stationary
  stone stand with claws, vines, a glowing ring and rising motes (pylonBase(), added to the scene, not root;
  camera z 8.6; no orbiting shards). Touch icons regenerated for overworld, ragnarok, summit.
- D20: glassy clearcoat shell over a glowing core, glowing numbers (gilded 20 with a crown, red 1), sparks while it
  tumbles, gold burst + swell on a natural 20, shudder on a natural 1.
- Overworld scrolls: the world is DEPTH_SCREENS (2.4) screens deeper; camY follows scrollY (scaled 0.5–1.6× so the
  page bottom is the world bottom). Caverns (value noise), a mid tunnel, richer ore deeper, cave torches, chests
  (click: Gold Coins, close after 45 s), underworld of ash/hellstone over lava (items burn). The ground canvas
  repaints only dirty rows. Effect.scrolls keeps it drawing while a phone scrolls; Backdrop.tsx keeps sandbox at
  ≥ 0.6 opacity when scrolled (others fade to 0.3).
- /go: no announcements (Announcement checks the path) and no toasts (body.hub-mode .toasts hidden).

## Dec 8 round 9
- Save point CTA ("Tap to continue …") is plain haloed text with a bobbing ▲ in the accent; the aura pulses
  harder when there's a saved game. Default theme only: a "Check out other themes!" bubble next to the switcher
  (ThemeSwitcher, `.theme-nudge`).
- Summit: berries are 5×7 sprites; a berry sits on the ruin ledge above the campfire. `pageCovers()` (kit.ts) now
  measures the hero's real text lines (Range.getClientRects) and only a circle round the 3D gem, so the home page
  no longer pushes every berry into the clouds; at most one berry ever hides in the clouds.
- Western Dead Eye: marks near the tumbleweed lock on and follow it. The meter also fills by itself in 15 s; Dead
  Eye starts with E on keyboards (tap the scene on touch screens). Effects can take keys: `Effect.key(key)`,
  fed by a keydown listener in lib/backdrop.ts that ignores typing in inputs and modifier combos.
- Home: eye button (GuiToggle in Home.tsx, portalled to body) hides everything but the backdrop so you can
  admire/play with the scene; Esc or the button brings the page back. Desktop: fixed bottom-left. Phones: top-left
  under the nav, scrolls away with the hero.
- New theme Frostfell (Skyrim-inspired, original jade #5ee0b4 + bone #e3d3ad on pine-black #0c1213;
  backdrops/tundra.ts): two faceted snowy ranges with mist at their feet, a pine ridge and a watchtower with a lit
  window, two moons, an aurora (computed at ¼ res into ImageData every other frame, top 56% only, folds + rays,
  bends away from the cursor), snowfall, and a dragon crossing every 40–80 s. Click to shout: rings roll out,
  snow blows away, the aurora flares; three quick clicks build FUS… RO… DAH! (shake, knocks the dragon off
  course). maxDpr 1. Save point is a runed standing stone with a jade gem through it (`shape: 'stone'`, camera z
  7.8); icon + touch icons/manifest generated. Migration 27 adds 'frostfell' to the page_theme check; hub.ts too.

## Dec 9 round 10
- Summit: the ledge berry sits at the left end of the ruin ledge. Clicks in the save point's empty corners (outside
  the gem circle, radius 0.36 × box) reach the backdrop (lib/backdrop.ts). Dash: snaps to 8 directions from the
  cursor's last movement (up if still), 40 art px long, 0.06 s freeze-frame, pixel ring burst, collects berries
  along its path. Three green dash crystals float near the mountain: dash through one and it shatters, regrows in 2.5 s.
- Western: Dead Eye banner at the top centre ("PRESS [E] DEAD EYE", or "TAP ·" on touch; marks count while on).
  Shot bottles respawn by dropping from the sky onto their post with a bounce and a puff of dust.
- Frostfell: layers painted M=36 px wider and slide with the mouse (sky 0.3, mid+near 0.9). Village of snowy
  houses with lit windows and chimney smoke in a dip of the near ridge (0.6–0.8 w), farm lights on the mid range
  below the snow. Cursor swirls the snow in an eddy and lights up the aurora above it.
- Neon Coast palms: fronds are arching midribs with leaflets hanging off both sides; trunk rings, coconuts.
- Overworld: hill parallax up to 54 art px (layers 120 px wider), plus a little vertical; eases faster.
- Terminal save point is drawn in ASCII: stage.ts `ascii` option (createStage opts / rebuild opts, from
  CrystalLook.ascii) renders the scene to a render target, then a full-screen shader turns each 7×12 css-px cell
  into a character from " .,:;-=+*cox%#&@" by brightness (glyph atlas from a 2D canvas), in the rim colour,
  with a faint per-cell flicker. GPU only, no readback; dragging/spinning unchanged. Terminal's gem is now solid.
- Summit: the dash and the dash crystals are gone (user asked). A click pops a small pink pixel ring plus sparkles
  and collects a berry under it.
- Frostfell: shouts no longer force the aurora to redraw every frame, and the shout words use a jade stroke
  instead of shadowBlur. Worst frame during FUS RO DAH went from ~83 ms to ~37 ms in headless (same as idle).
- Sunlit Realm is a secret theme now (was hubOnly). Unlocked by opening /go while signed in (LinkHub calls
  unlockRealm() from lib/realmUnlock.ts); signed-out visitors get nothing. /go hides toasts, so the "Secret theme
  unlocked" toast is queued in localStorage (samoilov:realm-toast) and shown when you leave /go (LinkHub unmount)
  or on the next load of the main site (main.tsx). Migration 28 allows 'realm' as a profile page theme.
- Realm floating islands are painted once per size (paintIsle): strata, cracks, lit edge, roots and vines, grass
  tufts, a tree, bushes, flowers, a fluted broken column with ivy and a fallen drum. Animated per frame: the
  waterfall (gradient ribbon, running streaks, mist puffs) and three small rocks bobbing underneath.
- Cyberpunk: a big pale moon (painted once: haze, seas, craters, cyan/magenta rim light) behind the towers, a nod
  to Edgerunners. First rocket 12–25 s after load, then every 45–90 s: lifts off from behind the skyline, speeds
  up on a curve towards the moon (~14 s), flame + glow, contrail puffs that widen, drift and fade over 14 s.

## Dec 10 round 12
- Firefox pixel clouds: summit and overworld built their clouds with arc() + getImageData thresholding. Firefox's
  canvas anti-fingerprinting can scramble getImageData, which gave the "glitched blobs". kit.ts `pixelDisc()` draws
  a hard-edged pixel circle from fillRect rows, so no readback is needed. Looks the same in Chromium; no Firefox
  in the test container, so it's unverified there.
- Overworld trees: click the bottom of a trunk 5 times (wood chips each hit) and the tree topples away from the
  side you hit. It's rendered to a sprite and rotated with gravity, lies for a moment, then breaks into leaves,
  dust, 3–5 Wood and (70%) an Acorn. A stump marks the spot and the tree grows back after 40–70 s.
- Overworld secret: type "astrum" (keyboard) and an astral meteor crashes down: a crater lined with Astral Ore,
  a screen shake, and the Astral Infection spreads out from it. Everything in reach gets a violet 'color'-blend
  tint, with violet grass caps, twinkling cyan/orange specks and rising motes drawn over the tint. Type it again
  to cleanse it (it shrinks back; the crater's ore stays). A nod to Calamity's Astral biome; original art.
- Home hero: the four feature chips are now a plain dot-separated line of text (icon + label, soft text shadow,
  no pill/border). On phones it's a 2×2 grid without the dots.
- Wiki articles (pages.css "wiki articles" block, wiki.ts, Wiki.tsx):
  - portable infoboxes are a card (title bar, section headers, label/value grid, horizontal groups). They float
    right at 290 px whenever the article is ≥620 px wide (a container query on .wiki-article, not the viewport),
    and are full width otherwise. Infobox image tabs (Journal/Idle…) work: Wiki.tsx toggles `.current`.
  - headings are BFCs, so their rule stops at the infobox; paragraphs inside .mw-parser-output get spacing.
  - figures are centred unless the wiki floats them left/right; galleries are a grid of tiles; game quotes are
    centred italics; message cards/hatnotes are callouts; the top variant navbar is a row of pills.
  - tables no longer break words letter by letter (".rich" has overflow-wrap:anywhere; tables reset it) and
    narrow tables are centred. Main-page grids are stacked; banners centred.
  - embedded videos (they need the wiki's script plus a consent click) become a "Watch the video on YouTube" link;
    `.visually-hidden` bits (e.g. the main page's DLC countdown) are removed.
  - desktop: the achievements column is sticky beside the wiki, so a long article doesn't leave an empty gap.
- Cyberpunk rocket: flies a 26 s quadratic curve from the rooftops that ends at the moon (no more overshooting),
  shrinks from half size to a speck and fades out over the last 18%. Smaller, dimmer glow and flame, a thin faint
  contrail. First launch 20–40 s after load, then every 70–140 s.

## Dec 10 round 13
- Astral sky seam (sandbox.ts): the violet sky sheen ended in a hard stop at 0.6× the land height, which split the
  sky in two. It's now one soft 'lighter' gradient over the full height (0 → .16 at 45% → 0).
- Astral pylon: while the astral infection is on, sandbox.ts fires `samoilov:astral` (detail true/false; false on
  cleanse and on world rebuild). SaveCrystal.tsx listens and swaps the pylon to `ASTRAL_PYLON` (theme.ts,
  `astral: true`): a violet crystal with an orange core and cyan edges. `pylonBase` in saveCrystal.ts then builds a
  violet metal base with glowing orange/cyan seams, orange vein "vines", cyan crystal buds instead of leaves, and
  cyan motes. A module flag means a remount keeps the astral look.
- Theme toys only on the home page: `Frame.home` (kit.ts) is true only at "/". lib/backdrop.ts sends no clicks
  or keys to the scene elsewhere. Western's Dead Eye (revolver + meter) and Summit's strawberries and golden
  berry are drawn only on home. The other ambient effects run everywhere as before.
- Celeste click (summit.ts `dashBits`): a dash burst. A pixel-diamond flash and a pale-blue shockwave ring,
  26 shards that streak out fast, then drag, float up and shift pink → violet → blue (the hair colours), plus
  a few twinkling white stars.
- Home "What you get on every game" cards: hover/focus shows a small static window preview above the card
  (`FeaturePeek` in Home.tsx, an SVG with lines only, no text): wiki page, achievement list with the missed ones
  highlighted, notes with a blinking caret, and patch-note cards. Opaque background in the theme's --bg2.
- Small grey text is more readable: `.muted.small`, `.small .muted`, `.hit-meta` and `.cg-meta` mix --muted 62%
  toward --ink, and `.hit-meta` is .78rem (.74 on phones). This covers the "N games · N hours" lines.
- Profile showcases (Steam-style):
  - migration 29 adds `profiles.layout` jsonb (an array of up to 12 showcase ids; null = default order).
  - the steam function's saveProfile accepts `layout`, cleaned by `cleanLayout` (known ids only, each once, in
    order; 400 if it isn't an array). public-profile returns it.
  - src/lib/profileLayout.ts holds the showcase catalogue (bio, badges, favorites, recent, played, wishlist,
    stats, achievements, top), `DEFAULT_LAYOUT` (everything but "top", which is the old order), `readLayout`
    and `moveShowcase`.
  - PublicProfile.tsx renders `layout.map(Showcase)`. If Steam game details are private, the "details are
    private" note appears once, in place of the first stats-type showcase.
  - The editor (ProfileEditor.tsx) has tabs:
    - General: public switch, link, About me.
    - Theme: a grid of crystal tiles. A pick saves straight away.
    - Showcases: the list in page order with ↑ ↓ ✕, and an inline Edit for About me, Favorites and the
      achievement showcase, then "Add a showcase" chips for the unused ones.
- Games played no longer looks cut off: the collapsed shelf shows whole rows (`useColumns` reads the grid's
  column count with a ResizeObserver): 2 rows minus one, plus a "+N more games" tile that expands it. The shelf
  response is cached per page, so "Games played" and "Wishlist" as separate showcases share one request.
- /profile (private) dropped "Most played"; the stats card shows the numbers and rarest achievements. Most
  played is still available as a showcase on the public page.

## Dec 10 round 14
- Overworld (sandbox.ts) depth fits the page. The world is still randomly generated (new seeds each load), but
  `cell(r, c)` no longer depends on how deep the world is above the underworld: the stone caverns use a fixed
  depth scale, and the long tunnel sits at baseRow + 25. So `setDepth()` can cut or extend just the depths
  (everything from ~12 rows above the underworld down is regrown; the painted rows above are copied over, and
  cave torches/chests are re-placed below the cut). `fitDeep()` = the page's scroll height in art px, clamped
  between "caves + underworld" and 2.4 screens. It's re-checked every 30 frames and applied once two checks
  agree, so the view sinks one to one with the scroll and the bottom of the page is the underworld.
- Hide-GUI scroll: lib/backdrop.ts puts `body.scene-scrolls` on while the theme's effect has `scrolls`.
  `body.gui-off` only locks scrolling without it, so in Overworld you can scroll down with the page hidden.
- Astral recolour (closer to the Astral Infection and its gold-plated boss: slate, mauve-grey, orange, cyan, not
  deep violet):
  - the tint is #7d7396 at .8 ('color' blend), with a soft mauve sky haze; grass caps are pale grey with cyan
    tips; astral ore is slate.
  - infected trees get twinkling cyan crystal leaves and orange glints; dark monoliths with glowing orange cracks
    rise round the crater once the edge passes them (`astral.spires`).
  - while it's on, `html.astral` gives the Overworld theme orange→cyan accents (themes.css); lib/backdrop.ts
    toggles the class from `samoilov:astral`.
  - ASTRAL_PYLON is a steel-lavender crystal with an orange core and cyan edges. `astralBase()` in saveCrystal.ts
    replaces the old seams: a dark six-sided slab with zigzag orange cracks on each face, broken rock round it,
    cyan crystal clusters breaking out, and pale gnarled branch arms with crystal buds and ember knots.
- Game info page (Landing.tsx):
  - screenshot viewer: the image and its arrows sit in `.lb-frame`, so the arrows are on the picture's edges.
    They're bold SVG chevrons on a dark blurred disc that turn accent-coloured on hover. There's a counter pill
    and a close button.
  - `themeForGame(name)` (theme.ts, tests/gameTheme.test.ts) gives a game's info page the theme that nods to it,
    via previewTheme, reset on leaving. The companion page is not themed. Matches:
    - Cyberpunk 2077 → cyberpunk; God of War* → ragnarok; Hollow Knight* → hollow; Celeste → summit;
    - Terraria → overworld; Skyrim → frostfell; Red Dead Redemption* → western;
    - Undertale/Deltarune → underground; Subnautica* → aliensea; GTA → neoncoast; OneShot → lightbulb.
- Ragnarök draugr redrawn (norse.ts `drawDraugr`):
  - hunched cloaked body, ragged fur mantle, a notched sword over the shoulder, a clawed arm reaching out;
  - a domed helm with rivets and a nose guard, tapering ridged horns, a gaunt face with a hanging jaw and teeth;
  - a swaying beard, frosty breath puffs, and eyes that flare when startled;
  - a cold rim light along the outer edges. It leans out further now (46 instead of 34), so the face shows.
- Home "What you get" previews are a mini companion page (header, "where I left off" bar, wiki panel, missed
  achievements, patch notes). The feature's own part is lit with an accent outline and the rest is dimmed.

## Dec 11 round 15: save point filters
- three/stage.ts: the old ASCII pass is now a general filter pass (`fxPass`). The scene renders into a render
  target, then one full-screen shader redraws it in a style. Each style is a GLSL body in `FX` that sets `col`
  (display colour) and `a` (coverage). The shared helpers are `tap()` (sample the scene),
  `un()` (unpremultiply), `luma()`, `hash()`, `pr` (pixel ratio, so sizes are in CSS px) and `disp()`.
  `disp()` applies three's tone mapping and sRGB output, which three skips when it draws into a render target.
- `CrystalLook.ascii` became `CrystalLook.fx` (type `Fx`). Per theme:
  - terminal ascii; summit / overworld (and the astral pylon) / phosphor pixel (4 px blocks, 5-level palette,
    gentle dither, dark outline); underground bits (1-bit, yellow where colourful);
  - neoncoast vhs; cyberpunk glitch (slight RGB split, torn-row bursts); western sepia (grain, vignette,
    scratches); manga halftone (on top of the sketch look); anime cel (3 bands + plum ink outline);
  - hollow ink (pale boiling outline); aliensea water (ripple + caustics); crimson haze (heat shimmer + glow).
- Ragnarök, Void, Frostfell and the realm hub have no filter. Each filter adds one full-screen pass per frame on
  the crystal's canvas only. It's not measured on phones yet.

## Dec 11 round 16: filter fixes, pixel icons, Astral Infection theme
- Filters (three/stage.ts):
  - crimson has no filter again (it's the main theme; the `haze` shader is still defined but unused);
  - pixel: no dither (that was the checkerboard), 4 px blocks, flat 6-level colour, dark outline;
  - bits: solid fills (no dots), black outline; sepia: warmer, brighter, lighter vignette;
  - cel: only the plum outline (the colour bands looked bad on the low-poly sakura);
  - ink: the emblem and its shards are blurred into one merged white silhouette with a pale outline.
- Pixel-art icons (crystalIcon.ts):
  - `PIXEL_ROWS` and `PIXEL_PAL` are hand-drawn 16×16 sprites: summit heart, underground star, overworld pylon
    (astral palette too) and phosphor bulb. `crystalSvg` returns them for those shapes (top bar, theme menu,
    profile editor).
  - CSS `svg.pix` shows them at whole multiples only (32px, or 48px in the big theme tiles), so every pixel is
    the same size.
  - Every favicon is pixel art. Themes without a sprite get their vector gem cut down to 16×16 at runtime
    (`pixelate`: a cell is filled when over half covered, with an outline). PNG favicons are drawn at 4× with
    smoothing off.
- Astral Infection secret theme (`id: 'astral'`, `variantOf: 'overworld'`):
  - It unlocks the first time the infection spreads (a listener in theme.ts, with a toast).
  - `menuThemes()` skips variants. Clicking the Overworld tile, once a variant is unlocked, opens a small
    dropdown (Overworld / Astral Infection) that sits outside the scrolling menu.
  - The sandbox starts fully infected when its colours end in `'astral'`. Typing the code doesn't cleanse it.
  - It uses the overworld's touch icon and manifest. It's not offered in the profile editor or on the /go hub
    (the server lists and DB constraint don't know it).
- Hint: every ~45 s (first after 8 s), on the home page only and while not infected, faint 3×-scaled pixel
  letters A S T R U M drift across the Overworld sky. Each is tilted differently, at a different height, behind
  a little pixel keyboard.
- Phones: typing "astrum" into any search box on the home page triggers it (lib/backdrop.ts `onInput`), then
  clears the box.

## Dec 11 round 17: feedback on round 16
- The pixel-art icons and favicons are reverted: crystalIcon.ts is back to the round-15 vector icons and the
  `svg.pix` CSS is gone. Astral Infection uses the vector pylon.
- Phosphor (OneShot) has no save point filter now.
- Overworld and the astral pylon use the new `fine` filter: the pixel filter at 2 px blocks, which is the
  backdrop's own art pixel size, so it's barely pixelated. Summit keeps 4 px `pixel`.
- Undercity `ink`: still one merged silhouette (blurred coverage, cut off). Inside it keeps the emblem's own
  colour and alpha (see-through, like round 15), the gaps are filled at up to 0.6 alpha, and the pale boiling
  outline stays.
- Underground text box (ruins.ts): a hanging indent like the game's boxes. The `*` sits in the margin, and
  wrapped lines line up with the first line's text.
- Restored the `[data-theme='underground']` colour block in themes.css. Commit e859940 (Catnap) deleted it by
  accident, so Underground had been showing Crimson's red UI.
- Undercity `ink` again: the inside is now one flat see-through fill (alpha 0.5, rising to 0.72 near the rim,
  pale blue-white), so the emblem's inner parts no longer show through. Outline unchanged.

## Dec 11 round 18: pixel sizes, Undercity detail
- `artPixel(kind, w, h)` (backdrops/kit.ts) is the single source of each pixel-art background's art-pixel size
  in CSS px. Summit is 3–6 depending on the viewport, Phosphor 3/4, Overworld 2 (3 on screens over 2200px),
  Underground 3. Those backdrops now call it.
- The `pixel` and `bits` filters use that size (uniform `blk`) for the current `data-theme`'s backdrop. They
  also snap to the background's grid (uniform `org` = the viewport corner in canvas px, from the canvas rect
  each frame), so the save point's pixels line up with the scene's. The `fine` filter is gone. Phosphor has
  `pixel` again.
- Undercity `ink`: a light, mostly solid fill (alpha 0.88), shaded from the emblem's own brightness, with navy
  ink lines where the shading changes (stripes, wing edges). Still one merged silhouette with the pale boiling
  outline.

## Dec 11 round 19
- Filter pass bug: the fx shader writes premultiplied colour, but the material blended it as straight alpha, so
  every partly transparent pixel got its alpha applied twice (darker and thinner than written). Fixed with
  `premultipliedAlpha: true` on the fx material. Every filter's translucent parts now look as their shader says.
- Undercity `ink`: interior alpha 0.62 (rim 0.9), pale blue-white shaded by the emblem's brightness. The detail
  lines now compare samples at the same jittered point; before, they compared against unjittered neighbours, so
  faint lines covered the whole body and greyed it.
- Alien Sea cluster: the five crystals spread wider, and the geometry is centred (`g.center()`) and scaled 1.2×.
- Phosphor's save point uses half the scene's pixel size (2×2 per scene pixel, still on its grid). At full size
  the smooth bulb read as chunkier than the scene.
- Overworld scrolling: `DEPTH_SCREENS` was 2.4, so on taller pages the scene ran at half the page's speed
  (ratio clamped at 0.5). The world is now fitted to the page (up to 12 screens, refitted when the height drifts
  by more than one block), and the view also moves by fractions of an art pixel (`camFrac`, one spare row in
  `lo`), so the scene moves exactly with the page instead of in 2px steps.
- Profile:
  - `.profile-page` is up to 1600px wide (`--maxw`), so the poster grids fill more columns on big screens.
  - The staff crown is redrawn (outlined, a base band, jewels). Its tooltip rule used `var(--font-body, inherit)`,
    which doesn't exist, so the whole `font` was void and the tip took the h1 size. It's `var(--font)` now.
  - Editor Theme tab: a header card in the chosen theme's colours (icon, name, blurb), then labelled tiles
    (`.pt-*`) like the main theme menu, with a check badge on the picked one. Pale themes get dark text.

## Round 20
- Home "what you get" previews: patch notes now span the bottom (like the real page); the notes preview shows the
  floating notes card you type in (bottom right) as well as the strip.
- Game page: wiki + achievements sit in their own `.c-top` box, so the sticky achievements panel stops at the end of
  the wiki instead of sliding over the patch notes (Fandom-wiki games made the wiki long enough to show it).
- Profile: `.section-title .small` drops the shared `.small` margin-top, so "Games played (86)" sits on one line.
- OneShot bulb: pixels back to the background's art pixel size; the `pixel` filter now keeps see-through glass
  (alpha < .72 → .7, ≥ .72 solid), bulb glass opacity .65, filament drawn on top (depthTest off). Screw base reshaped
  into 3 stepped crests and coloured per face (non-indexed lathe): light crests, dark grooves.
- Trials (not in the repo): square image corners comparison.
- Dead code spotted, not removed: old `.game-grid` / `.panel` layout CSS (pages.css ~98–120), unused classes
  (theme-item/now/swatch/text, igdb-grid/side, chip-plat, friends-here, hero-credit, home-top, lede, page-settings).

## Round 21: cleanup + consistency
- Phones: slimmer bars (`--nav-h` 52, `--tab-h` 54 under 860px), smaller raised Playing button and icons.
- Corners: every hard-coded px radius now uses the theme tokens (`--rad`, `--rad-sm`, new `--rad-xs` =
  `--rad-sm` × .6, `--pill`), so square-cornered themes stay square everywhere. Link-hub button shapes (user choice)
  and tiny bars are left as they were.
- Headings: `.section-title` (profile sections) now matches the home/browse section headings (head font, same
  size, accent icon). Panel labels inside cards stay small uppercase.
- Top bar is 1600px wide on profile pages (`.topnav.wide`), matching `.profile-page`.
- "Check out other themes!" bubble: home page only (`ThemeSwitcher nudge`), and hidden while an announcement shows.
- Announcement publishes `--announce-bottom`; the phone eye button (`.gui-toggle`) sits under it instead of on it.
- Deleted: old `.game-grid`/`.panel` layout CSS, ~15 unused classes, `Swayer`, `SCENERY_ALPHA`, `IconBolt`,
  `RED`/`DEEP`, `PlatformAdapter`. `crystalIcon` and `steamClient` are imported normally (the dynamic imports did
  nothing: both were already in the main bundle).

## Round 22
- Removed every native hover tooltip (`title=` on elements: save point hint, Steam button, stats, pills, editor
  buttons…). Where a title was a button's only name it became `aria-label` (link-hub ↑ ↓ ✕, staff chart bars).
  Kept: iframe `title` (accessibility), component `title` props, and the designed pop-ups (ⓘ stat tips, badge tips,
  staff crown).

## Round 23
- Profile: one "Games" section (Shelf.tsx). "By platform" splits it into Steam / PlayStation / Xbox / Added by hand,
  each with its count and total hours; on your own page the PlayStation and Xbox groups hold the link / unlink
  (`ConsoleAccount` in Consoles.tsx; the old "PlayStation & Xbox" section and `LinkedAccounts` are gone).
  `GameGrid` keeps the two-rows-then-"+N more" collapse per grid.
- Game tiles (profile + public "Playing lately"): the platform is a mark on the cover's corner (`PlatMark`), playtime
  is big and bold under the title (`PlayTime`); no more "PC · " text.
- D20 is reversed: a 20 is the biggest climber, a 1 the 20th.
- Speed: the 3D save point was the main cost (hiding it took Overworld from 37 to 60 fps in a software-GL browser).
  Now: no MSAA when a style filter is on (the filter redraws everything), the pixel/bits/ink filters read a half-size
  copy of the scene, and while it only idles (no touch for 1.5 s, no flick) it draws every other frame.

## Round 24
- Overworld (sandbox.ts, not the astral-forever theme): a small wandering eye flies over now and then (only while the
  view is up top). 3 clicks and it flees; 7 before it gets away and it stops, spins, and grows a mouth mid-spin
  (`eyeSprite(m)` morphs iris → toothy maw, 6 pre-built frames). Phase 2 hovers (eyeing the cursor) and dashes about
  the sky; 10 more hits and it bursts, drops coins and shows a toast.
- Afterglow (coast.ts): click the car → six flashing stars over it, it speeds up, three police cruisers chase it.
  Click the boat → stars, two police boats and a helicopter that hangs over it with a searchlight. Car/boat drawing
  pulled into `drawCar` / `drawBoat` (police variants) plus `drawHeli`, `drawWanted`.
  Note: the boat often sits behind the home hero, where clicks go to the page, not the backdrop.

## Round 25
- Frostfell save point: matte rock (`stoneMaterial`, no glossy clear-coat), chipped outline, two snow drifts, runes
  painted teal and glowing (vertex colours with g > r feed the emissive in `onBeforeCompile`). New fx `frost` in
  stage.ts: cold grade, teal glow bleeding round the gem/runes (8 taps), snow on upward edges, rare ice glints.
- Theme menu 15 → 10 tiles via `variantOf` (dropdown on the tile): Crimson▸Void, Western▸Afterglow, Anime▸Manga,
  Undercity▸Underground, Ragnarök▸Frostfell, Cyberpunk▸Terminal (secret), Overworld▸Astral (secret).
  `variantsOf` now lists non-secret variants always; the profile page-theme list uses `pickableThemes()`
  (variants included); LinkHub hides only secret variants. The tile shows the picked variant's name.
- Wandering eye ~40% slower (flight, flee, dashes, knockback); longer hovers in phase 2.
- Afterglow: wanted stars are the click's six stars at half size, popping in one by one. Perf: palms are pre-drawn
  per palm and swayed by rotation (was ~2,100 curves/frame), sun + glow baked into the sky.
- Profiles: `Capsule` (Poster.tsx) wide cards (Steam header art; cover over its own blur for console/manual
  games) in `.capsule-grid` (--n columns = clamp(count, 3, 5); 2 on phones) for Favorites, Playing lately and
  the Wishlist. Playing lately mixes Steam + console sorted by last played: the function now adds `lastPlayed` to
  Steam recents (GetOwnedGames with appids_filter, cached 10 min; '' for Family Library games, sorted last).
  Poster captions on profile pages are brighter with a dark halo; playtime hours get an accent glow.
- Trials (scratchpad, not committed): font-trial.html (body font swapped live on a snapshot of the site),
  less-smooth-trial.html (Smooth / Crisp / Square / Corners only / Motion only).

## Round 26
- Theme menu: variant grouping removed. Astral Infection is its own secret theme; unlocked secrets (Sunlit Realm, Astral Infection, Terminal) sit under a "✦ Secret themes" heading below the regular grid (`ThemeSwitcher.tsx`, `menuThemes()`).
- Frostfell runes: two-ring glow (2px + 4.5px), no glow over lit pixels — crisp runes with a soft halo (`stage.ts` frost FX).
- GTA boat: redrawn speedboat at 1.5× (raised bow, cabin + windshield, outboard, stripe, spray); police boats navy with a light bar.
- Gaming stats (was Steam stats): `_shared/gamingStats.ts` `combineStats` merges Steam/PSN/Xbox — hours summed, games and achievements counted once per normalized name at the best platform. Server returns `combined` on `profile` and public profiles; `SplitValue` (`PlatSplit.tsx`) shows the per-platform split in an ⓘ tip. Steam achievements beyond the sampled top 30 aren't counted (pre-existing limit). Cache key now `profilestats2:`.
- Favorites show combined playtime + best-platform achievements (`favoriteStats` in people.ts, Steam appid or name match).
- Wishlist shows the current Steam price (with discount) or the best tracked deal (CheapShark via `getPrices`).
- Cover-only capsules (console games) fill the empty side with the SteamGridDB logo, or the name, plus a device · last-played line.
- tsconfig: `noEmit` + `allowImportingTsExtensions` so the client can import shared Deno modules.

## Round 27
- Theme menu: a "Vault" button in the menu header swaps the grid for your unlocked secret themes (no scrolling). Unlock toasts point there.
- Save point idles at half frame rate after 10 s untouched (was 1.5 s).
- Gaming stats card (own profile): numbers stacked on the left, rarest achievements on the right; every number has an icon (clock / pie / trophy / star); share and refresh are icon buttons; the fine print moved into an ⓘ popup. Split popup inside the big numbers fixed (it inherited the big-number font). Loading text, showcase name, public private-note and the share card now say "gaming stats"; the share card uses the combined numbers.
- Wishlist: live release countdown on the picture's corner (`Countdown.tsx`). Server adds `releaseAt` to wishlist items (Steam store date via shared `appDetails`, IGDB first_release_date; only dates that name a day — `_shared/dates.ts`, tested).
- Home: signed in → "Welcome back, name" and up to 3 wishlist countdowns under the search; the Browse games button is gone. Hero feature line: brighter text, icons in lit accent tiles, no dots.
- Console games (PlayStation/Xbox, by name only) link to `/search?q=…&open`, which jumps straight to the game when the name matches exactly — same page favourites open.
- Profile badges: flat pills with the emoji, 8 shown, then a "+N" pill (no "…show all" link). Games grid: the "Show all" button is gone (the +N tile does it); "Show fewer" when open.
- Body font: Outfit (was Space Grotesk), incl. the share card and d20 faces.
- Crisp style (`styles/crisp.css`, loaded last): 2–4px corners everywhere, no frosted glass, near-solid surfaces, no lift-on-hover (accent outline instead), no offset shadows. Animations kept.
- Small grey text: notes now use ink-soft with a shadow; footer trimmed to brand + About + feedback (disclaimer is on About).
- Terraria: "Suspicious Looking Eye".

## Round 28
- Popups: any section holding an open `.has-tip`/badge tip is lifted (z-index 30, overflow visible); a global `fitTip` (main.tsx) keeps `.has-tip > .tip` 8px inside the viewport via `--dx`.
- Manga: theme tiles get a solid swatch base (no white glow through paper).
- Profile: console "recent" meta is now dark chips (device, clock + time ago). Badges use SVG line icons (`BadgeIcon.tsx`), bio 70% / badges 30% (`.bio-row`) when adjacent. Header actions are stacked icon buttons (Steam, pencil); PSN/Xbox shown as platform icon + handle, unverified = amber warning with a tip. Section titles: ink colour + lit accent icon tile. Bio margin 0.
- Emoji buttons/marks replaced with Icons.tsx SVGs (staff, feedback, profile links, footer, D20, announcement, notes, wiki, reviews); `font-variant-emoji: text` globally.
- crisp.css: boxes .66 opacity with blur(14px); menus/tips .95.
- Draugr movement eased with a sine in/out.
- Home: plain "Welcome back, name" (no pill/dot).
- Theme picker never scrolls: flex column, rows shrink (`.theme-grid-wrap`).
- Popular/Trending: no grey text (`.page-lead`, ink captions/meta). Popular shows players now (server: `chart:current` cached 15 min, `currentPlayers()` in logic.ts, falls back to weekly peak); Trending shows `#last → #now`.
- New /settings page (footer + profile links): currency, pin notes, wide wiki, show announcement again. Debug stays URL-only.
- Frostfell: bigger gem (ring of cuts dropped); favicon redrawn to match (snow, glowing runes, big gem); touch icons regenerated.

## Round 29
- Frostfell 3D stone: the ring of cuts is back (12 cuts, sized for the bigger gem, octahedron 0.36); runes moved down. Favicon unchanged from round 28.
- Manga click: focus lines close in (ease-out), a white ink-edged impact star pops (back-out), the SFX bounces in with a shake and a hard ink shadow, ink flecks fly out, fade over the last 30%.
- Share stats: the share button opens `ShareStats.tsx` (preview + options: which numbers, hours by platform, list = Most played (with Steam header art) / Rarest / None). Options saved in localStorage `samoilov:share-card`. The card is drawn in the current site theme's colours (`--bg-rgb`, `--acc-solid`, `--ink`).
- Xbox mark (PlatformIcon) is now the sphere with a curved X, drawn with a mask (id from useId).
- Profile bio box: heading (customizable, `profiles.bio_title`, ≤28 chars, migration 30, `bio_title` in save-profile, `bioTitle` in the public profile) + site badges as one line of icons on the right (10 desktop / 7 phone, then +N), bio text under. 'badges' in the layout is now only the on/off switch (trophy button on the bio row in Edit profile → Showcases); it's not a separate showcase anymore.
- Home: welcome name in the theme gradient (softer); "Trending and more" readable (ink, not a grey uppercase label).
- Games pop on hover (lift + scale + accent edge + soft shadow), overriding crisp's no-lift.
- Top bar: firmer once scrolled (`html.scrolled`, set in main.tsx) plus a fixed `.nav-fade` strip under it with a masked 5px blur.

## Round 30
- Share card height follows what's picked (1080 wide, min 640 tall): content drawn on a tall sheet, then the card is cut to fit. The list always gets up to 3 rows.
- Profile: About me and Site achievements are separate boxes again, side by side in `.bio-row` (bio fluid, badges 260–400px; stacked under 760px), headings level. Badges are a grid of accent icon tiles (12 shown, +N / − toggles all). Still one showcase: the trophy toggle on About me in the editor.
- Xbox logo: the real vector from Simple Icons v10.4.0 (CC0; newer Simple Icons releases dropped Microsoft logos).
- Welcome name: white with a soft accent glow (no gradient).
- "Trending & more" back to the original grey label.
- Sliders (`directionalSnap.ts`): no more stop-then-snap. Touch: on release we stop the browser's momentum and coast from the same speed (ease-out cubic) to the edge nearest where it would have stopped (`coast()`, tested). Sideways wheel/trackpad: the row chases (float position, 0.13/frame) an item edge that never sits behind the direction of travel; a small push moves one item. Other scrolls (keyboard) still settle with the sine glide.

## Round 31
- Sliders, wheel/trackpad: while fingers move the row follows the raw scroll 1:1 (float chase 0.4/frame, no snapping mid-drag). Once deltas shrink 3 in a row (momentum) it aims at the edge ahead of where the fling would end and eases there (0.11/frame); 120 ms idle without momentum settles on the nearest edge. Mouse-wheel notches step one item. Touch `coast()` unchanged.
- Cyberpunk save point badge ("glitched") is much harder: spin must stay above `BADGE_SPIN` (30) for `BADGE_HOLD` (3 s) in a row; letting up drains 3× faster. The glitch tears harder as you get close.
- Astrum on Overworld now unlocks Astral Infection in the Vault and switches to it after the infection plays (~3 s, toast). Typing astrum on Astral sends `samoilov:cleanse` and switches back to Overworld.
- Custom bio emojis: up to 10 per profile (`profiles.emojis` jsonb, migration 31). Editor: "+" opens `EmojiCropper` (user pans/zooms a square, name `:name:`), saved as a 64px WebP/PNG data URL (≤12 KB, checked server-side incl. magic bytes in `cleanEmojis`). `:name:` in the bio renders the image inline (`withEmojis`). Mods: "Clear emojis".
- Bio filler: quick facts row pinned to the bottom of About me (lately played, most played, total time, perfect games).
- Share card: Numbers adds Games owned / Rarest achievement / Avg per game; Lists are multi-pick (Most played + Rarest); Colours (Site or any unlocked theme); Style: Rounded/Square/Pill × Glass/Solid/Outline.
- Home: "All in the companion!" block with the features highlighted + Try it out → `/start` (Start.tsx: pick the game you're playing). Opens the companion with `?tour`: `CompanionTour.tsx` spotlights wiki, missed achievements, notes, patch notes, platform tabs (one by one, ⏩ skips, arrows/Enter/Esc), then "Good gaming." and the darkness opens up as a circle into the companion. Sets `samoilov:toured`.
- Not done: Nintendo account linking (no public API; only the unofficial NSO app flow, against ToS). Floating save-point pieces per theme: trial only, waiting on picks.

## Round 32
- Companion tour: the spotlight is a box in page coordinates (scrolls with the page, follows size changes via ResizeObserver; no per-frame chasing) and lights whole elements. The card sits under/over it, or docks to the bottom of the screen when the element is taller than the viewport. Nothing is centred with transforms any more (crisp's `.card:hover { transform: none !important }` made the centred card jump back and forth). Finale: a fixed "iris" opens from the centre. Copy rewritten; the wiki step says why we skip Fandom. /start quick picks use `Poster` so every game has art.
- Save point floaters (`src/three/floaters.ts`, picked per theme via `crystal.shards`): bubbles (mixed sizes), asteroids, brass cartridges, sakura petals (4 shapes), inked stars, sparkles, real snowflakes (dendrite arms), glow bugs (body + wings + soft halo), money bags, glowing pixels, leaves, feathers, word-wall runestones (stone chips, runes drawn as strokes — no font needed), 0/1 sprites. Crimson and Cyberpunk keep their shards; pylon themes have none.
- D20: a counted flick adds a tumble round a random, wandering axis, so rolls aren't straight lines.
- Your profile: one "Your public profile" button (pencil; the editor is on that page) and square symbol buttons with tooltips (Steam, Staff, Feedback, Settings, Sign out). Perfect games' popup lists the Steam games you've 100%'d (server already sent `games` with earned/total). Bio quick facts removed.
- Top bar + phone tab bar z-index 35 (a section raised to 30 for its open popup used to paint over the bar).
- Achievements showcase: hand-picked on the left, rarest on the right (just rarest when nothing's picked).
- Emojis: the cropper's closing colon follows the name. Site symbols (`SYMBOLS` in BadgeIcon: every badge icon + trophy, flame, heart, controller, skull, sword) work as `:name:` in bios; your own emoji wins on a name clash. Editor: "Site symbols" picker.
- Share popup: chips/segments are real pills (999px, scoped: crisp sets `--pill` to 3px), colours are a two-row block with Site down the left, the options column can't overflow, `navigator.share` sends only the file (no "My gaming stats" text). `.btn-primary` has a transparent 1px border so it lines up with ghost buttons.
- Sliders (wheel/trackpad): fingers move the row 1:1; the coast is detected from deltas that never grow and drop at least twice (trackpads repeat whole numbers), then handed to one ease-out cubic starting at the same speed onto the edge nearest where the coast would end. A new swipe during the coast takes over. Notch = deltaMode≠0 or a first integer delta ≥100.
- Companion platform tabs show the Steam / PlayStation / Xbox symbols (names in tooltip + aria-label).
- Home: the features in a column, a big glowing } (a horizontal one on phones), then "All in the companion!" + Try it out.

## Round 33
- Companion tour: auto-plays on the first visit and again after a week away (`samoilov:companion-seen`); "Replay the tutorial" button at the bottom of the companion (`replayTour()`). The highlight re-measures on scroll so sticky targets (`.c-ach`) stay lit. Ending is a plain shade with an `@property --iris` mask reveal (no blur/letter-spacing animation).
- Companion platform tabs always have a subtitle (Steam / PlayStation / Xbox when nothing else to say).
- Home: "All in the companion!" sits under the feature cards with a horizontal brace SVG, centred.
- Save point: no half-frame idle skip. Ragnarök floaters are ice shards (`iceshard`), money bag `$` bigger and green-outlined, Celeste floaters are a pixel crescent feather (`voxels()`).
- d20: counted flicks get a minimum roll speed and slower damping (longer roll) and land on a uniformly random face. Icon redrawn as a real d20.
- Undertale lines: shuffle bag in localStorage `samoilov:ruins-lines`, no repeats until all are used. Overworld/Astral parallax reduced.
- Carousels: prev/next arrow buttons for mice (`(hover: hover) and (pointer: fine)` only).
- Tooltips shrink to their text (`width: max-content`, max 270px). `fitTip` measures only when the pointer enters the trigger.
- Public profile: Site achievements fill whole rows (ResizeObserver: columns from width, rows from the bio's natural height when side by side, else 2), last cell "+N". The pencil opens ProfileEditor in place (reloads the page data after save).
- Perfect games: `GamingStats.perfectNames` (all platforms, deduped) feeds the ⓘ list; falls back to Steam `games`.
- Save profile: one auth check, one profile read (steamid + handle + stored showcase), only new showcase picks hit Steam, in parallel. Editor closes as soon as the save lands; profile reload in the background.
- Trials sent (not committed): drag effects (Ragnarök / Afterglow / Overworld), optimization suggestions page.

## Round 34
- Steam grey stand-ins: plain `library_600x900.jpg` answers 200 with a grey 300×450 placeholder for newer games (Battlefield 6). Poster treats naturalWidth 300 as a miss and loads the hashed cover via `art`; it remembers the appid (`hashed` set in Poster.tsx) so SteamImg header/capsule switch too.
- Ragnarök axe: lands blade-first on the click (spin solved backwards from the landing angle, edge offset), ghost trail, cracks grow out with branches, frost ring + rime, chips burst away from the throw.
- d20: lands on the face it comes to rest on (no late jump to a random face); fairness from the random wandering tumble + randomized lift. HANDOFF_SPEED 0.04.
- Summit strawberries: 9×11 sprite (leaf crown, stem, shine, shade, seeds), fuller wings.
- Optimizations: `cached()` has a per-instance memory layer (≤60 s, 300 keys; `forget()` beside deletes) and writes the cache in the background (`EdgeRuntime.waitUntil`). Popular-games index (`search-index`, ~2000 IGDB games, rebuilt weekly by cache expiry; refuses to cache a short list) → `quickMatch` in the browser for instant suggestions; debounce 150 ms. Popup lift is a `.tip-up` class set in main.tsx instead of the `:has(:hover)` rule. Pages are lazy chunks (preact-iso `lazy`, reload once if a chunk is gone after a deploy; all pages warmed in the background 2.5 s after load). Main JS 165 → 136 kB gz.
- Skipped on purpose: blur removal, pausing the backdrop while scrolling, smaller covers (IGDB t_cover_big is 264 px wide, below what retina needs at 150 px CSS), content-visibility.
- Trial sent (not committed): mouse-move effects (Ragnarök / Afterglow / Overworld+Astral).

## Round 35
- Ragnarök: rime glitter on cursor movement (`glints` in norse.ts: sparse twinkling 4-point ice glints, capped at 40).
- Afterglow: lens flare (`drawFlare` in coast.ts): anamorphic streak + core on the sun, hex ghosts / rings / dots along sun → cursor, eased position and strength (stronger near the sun), additive blend.
- Overworld: brushing a crown fast (>5 px/frame) shakes the tree: it's lifted out of the ground canvas (`shaking` map, skipped in the ground draw) and drawn row by row with a sway growing to the top, 0.9 s, 2.5 s cooldown. 18% acorn (existing item -4), 12% squirrel that drops and hops off to the nearer edge. `treeSprite()` shared with felling.
- Game page header on portrait screens: the banner shows at 180% width from the top with its own fade, instead of cover-cropping a thin zoomed slice (Silksong/GTA 6 looked like their covers).
- Summit shadow twin: a smooth copy of the system arrow (macOS shape on Mac via navigator.platform, Windows elsewhere) at real cursor size, violet with a magenta rim and orange eyes; hair is a tapered stroke ribbon.
- Logos: Steam answers a missing `logo.png` with a flat grey opaque 640×360 box. `trimmedLogo` returns `false` for it (`isStandIn`), and GameTitle moves on to SteamGridDB (Battlefield 6).
- Known: Poster's 300-px-wide check also catches real 300×450 Steam covers (theHunter); harmless, one extra `art` lookup.

## Round 36

- Start page "already playing" picks: a `auto-fill, minmax(200px,1fr)` grid of equal tiles (2×2 on desktop, stacked on phones); long names clamp to two lines.
- Theme nudge bubble fades out after 15 s (`nudge-out`, also under reduced motion).
- Shelf "+N more" tile: solid card background + border instead of transparent.
- `.switch` is always a pill (999px, beats crisp's `--pill: 3px`), with a faint O (off, right side) / I (on, left side). Staff debug "award badges" checkbox now uses the same switch.
- Icons: Favorite games → new `IconHeart`; Wishlist → `IconStar`; every "Gaming stats" heading → `IconPie` (was trophy/clock mixed). Trophy now means achievements only.
- Audit norms (section titles = icon + label; one icon per meaning; toggle-on tint .14; empty "all done" text "100%. Nothing missed.") — deviations fixed: wishlist/stats icons, Consoles "Nothing missed" wording, `.chip-tog.on` tint .16→.14.
- Known, not fixed: `Browse.tsx` is lazy in main.tsx but statically imported by Home.tsx, so it never splits (build warning).

## Round 37

- Gradient fills (`background: var(--acc)`) now use `border-box`: with a 1px border the gradient used to tile into the border, leaving a light streak on the left/right edges of primary buttons and switches. `.grad` text is left as is.
- Shelves: editable whenever `userId` is passed, and your own public page passes it, so "Games" and "Wishlist" can be edited there too. Save errors now show under the Games section; before, they were only shown when nothing had loaded, so a failed save looked like nothing happened. Each write clears `shelfCache`, so /profile and /u/ don't show stale lists. The root cause of the "log a game I've played" failure is not confirmed: the client sends a correct insert in a mocked test, and the live DB has no hand-added played rows.
- "+N more" tile: `var(--card-hi)` over `var(--pop-bg)` (solid) instead of translucent `--card`.
- Icons: News, Heart, Chat, Megaphone and Flame are wrapped in a `<g translate>` so the drawn shape is centred (measured with getBBox; Star's sparkle is off-centre on purpose). `.ic` gets `vertical-align: -.2em` so icons inside text don't sit on the baseline. `.announce-ic` uses `display: grid`.
- HTTP status: the build copies index.html to dist/<path>.html for each fixed route, so /trending, /about etc. now answer 200. Dynamic routes (/game/:id, /u/:x, /g/:id) still answer 404 from the 404.html fallback; fixing those needs a host with rewrites (Cloudflare Pages / Netlify).

## Round 38

- Image mix-ups when a list shifts (add MW4 → every tile after it showed the next game's picture): `Poster` and `SteamImg` keep the art they found (hashed cover, fallbacks) as state, and unkeyed lists reuse instances. Both are now thin wrappers that render the real component with `key` = appid|src / appid|kind, so every list is fixed at once.
- Games played: hand-added games without hours go at the end (`mergeShelf`), and a game that's both in a library and added by hand keeps the library entry (with hours). Deno test updated.
- Fandom embedding: not done. Fandom answers with `X-Frame-Options: SAMEORIGIN` (seen on its Cloudflare bot check) and challenges server requests, so neither an iframe nor fetching its pages from the edge function is reliable.

## Round 39

- Hades wiki in the built-in reader (trial for Fandom). An iframe won't work: Fandom sends `X-Frame-Options: SAMEORIGIN` and article pages sit behind a Cloudflare check. Its `api.php` answers, though. New `_shared/extraWikis.ts` has hand-added wikis (`EXTRA_WIKIS`, `EXTRA_WIKI_HOSTS`): the client puts them ahead of the generated list (Wiki.tsx `loadWikis`), and `wiki()` in logic.ts allows their hosts. One entry, hades.fandom.com, keys Hades / Hades II.
- Wiki images get `referrerpolicy="no-referrer"`: Fandom's image CDN (static.wikia.nocookie.net) answers 404 when the referrer is another site.
- CSS: Fandom `.custom-tabs` get gaps; the `.wds-tabber` tab strip and its non-current panels are hidden, because they need Fandom's JS.
- Tour text: Fandom is now "linked, or shown here without the ads when we can".
- To add another Fandom wiki: append it to EXTRA_WIKIS (mainpage from `api.php?action=query&meta=siteinfo`).

## Round 40

- Every game without an independent wiki now looks for its Fandom wiki and shows it in the built-in reader. New `steam/fandom.ts`: `fandomWiki(db, name)` searches `services.fandom.com/unified-search/community-search`, `pickFandom` picks a result (English games-hub wiki with at least 1000 page views, whose name or subdomain contains the game's first word or its 3-letter initials; the most viewed wins), then siteinfo gives the main page. Cached 30 days per name (`fandom:<name>`). New action `fandom`; tests in tests/deno/fandom.test.ts.
- The `wiki()` allow-list now accepts any `*.fandom.com` host (exact host regex, https, `/api.php`). `_shared/extraWikis.ts` (the Round 39 Hades entry) is deleted, since Hades is now found by search.
- Client: `useWikiMatch` calls `getFandomWiki` when `matchWiki` says fandom; `exact: false` shows the "Closest match" note (e.g. Silksong → Hollow Knight Wiki). With no Fandom hit, the old FandomWarning still shows.
- Fix: Fandom video thumbnails have class `lightbox`, which hit the site's full-screen `.lightbox` overlay (the black block on Cyberpunk). `cleanArticleHtml` now drops that class.

## Round 41

- The wiki box now uses each wiki's own look. `wikiStyles(wiki)` in src/lib/wiki.ts reads MediaWiki:Common.css + MediaWiki:Fandomdesktop.css through the API (Fandom blocks load.php), plus one level of `@import ...articles=` pages. It parses them with a constructable CSSStyleSheet, and `scopeSelector` moves every selector under `.wk-site`:
  - page/body classes (`body`, `.skin-*`, `.page-Main_Page`, `.ns-0`, dark-theme classes) become `.wk-site`, keeping only `--vars`;
  - wrappers (`#mw-content-text`, `.page-content`…) are stripped as ancestors only;
  - light-theme rules are dropped;
  - fixed/sticky positions are removed, and relative url()s are made absolute.
- It's served as a blob: `<link rel=stylesheet referrerpolicy=no-referrer>`, because CSS background images from Fandom's CDN 404 with our referrer, and an inline `<style>` can't change that.
- `.wk-site` maps Fandom's `--theme-*` colour variables to the site theme, and has `contain: paint; isolation: isolate`, so wiki CSS can't escape the box.
- Inline styles in articles are now kept (minus fixed/sticky positions and z-index). The old "text-align only" rule and `.wk-center-block` adding are gone; the CSS rule is left harmless.
- Skipped: sheets over 600 kB (none seen; Terraria is ~400 kB). Tests: scopeSelector + inline style cases in tests/html.test.ts.

## Round 42

- Wiki look for every wiki, not just Fandom. `wikiStyles` also reads Vector.css / Vector-2022.css / Citizen.css, plus every *default* gadget's CSS from `MediaWiki:Gadgets-definition` (not `rights=` ones). That's where e.g. hollowknight.wiki keeps its theme, grid and main-page layout. At most 50 extra pages; sheets over 900 kB are skipped.
- Layout follows the box width: `serialize` + `boxQuery` turn width-only `@media` rules into `@container wk ...` (`.wk-site { container: wk / inline-size }`), unwrap `screen`/`all`, drop print, and keep other features as @media. So the wiki lays out as it would on a screen as wide as the box, and reflows with "Wide wiki".
- Colours: `.wk-site` has rgb-triplet fallbacks (`--theme-accent` etc., the hollowknight.wiki style). `.wiki-content.wk-site` (higher specificity) forces page backgrounds and body text to the site theme, so wiki themes can't repaint the page; their boxes keep their own colours.
- Fandom label: wikis with id `fandom:` show a red "⚠ Fandom" pill (`.pill-bad`) with a tooltip on the risks and why independent wikis come first. Independent wikis are always matched first; Fandom is only the fallback.
- Custom collapsibles (`mw-customtoggle-X` / `#mw-customcollapsible-X`, e.g. the Hades patch notes' [Show]/[Hide]) now work: CSS hides the collapsed ones, and Wiki.tsx toggles them on click.
- Tests: boxQuery cases in tests/html.test.ts.

## Round 43

- `.wiki-bar` is `position: relative; z-index: 3`, so badge tooltips open over the wiki search box instead of under it.
- Every wiki gets a badge with a tooltip: Official (green; IWB marks 135 of 723 wikis official), Independent (blue `.pill-indie`, a fixed colour because the accent is red on some themes), or ⚠ Fandom (red).

## Round 44

- d20: the number is picked only at (near) zero velocity. A counted roll still slows down normally, but below `HANDOFF_SPEED` it no longer pre-picks a face and slerps onto it. Instead, each frame it's pulled toward whichever face is nearest *now* (`TIP_PULL` 0.07 per 1/60 s, like gravity) while slowing faster (`TIP_DAMPING` 0.95). The face is read and reported only when the speed is below `REST_SPEED` (0.003) and it lies within 0.03 rad of flat. Gentle turns (not counted) still ease onto the nearest face as before. The 3 rolls tested landed in 2.5–3.8 s, and the reported number matched the front face each time.

## Round 45

- d20, take two: nothing is "picked" any more. Below `HANDOFF_SPEED` a counted roll:
  - loses speed to constant friction (`FRICTION` 0.0006 per 1/60 s), so it really stops instead of an exponential creep;
  - is rocked by gravity: a damped spring toward whichever face is nearest *at that instant* (`SPRING` 0.01 × angle off-flat, fading in as it slows; `ROCK_DAMP` 0.9, about one small overshoot). The spring is integrated as a world-space angular velocity, `rock`.
  - The number is read only when speed + rocking < `STILL` (0.0015 rad per 1/60 s, ~0.3–1% of the roll's speed) and it lies within `FLAT` (0.01 rad) of the face. Then the last sub-degree is closed.
- Measured on 3 button rolls: the tip zone takes ~1.8 s, the whole roll 2.9–3.4 s, and it's read at speed ≈0.001 with 0.01 rad off. `rock` is reset on grab and on `roll()`.

## Round 46 — d20 looks
- `src/three/d20.ts`: rounded (chamfered) icosahedron via `chamferedIco` with clearcoat physical material; outline drawn on the bevel ridges.
- Result highlight (winner label brighter + 1.28×, others dimmed, fades over ~1.6 s), contact shadow (canvas ellipse, tightens as spin drops), clack (squash + additive ring on landing and each rock through flat, scaled by rock speed), motion trail (3 additive ghost outlines from a 10-frame quaternion ring buffer, only when spin > 3), glint point light.
- All extra meshes live in `s.scene`, so stage `rebuild` cleans them up.

## Round 47 — d20 trims, Astral Infection polish
- d20: rounded edges and clack removed (flat icosahedron again). Result highlight stays on until the next roll/grab. New `StageHooks.canGrab`; d20 refuses grabs while `rolling`/`settling`.
- Astral theme (`forever` in `sandbox.ts`): own sky via `paintAstralSky` (violet gradient, value-noise nebula with cyan wisps and dust lanes, coloured stars, cracked astral moon, small cyan world) plus `drawSkyNow` (coloured twinkles, shooting stars). The world is drawn on a cleared canvas, tinted, masked (`destination-in` with a pre-tint copy) and the sky goes behind (`destination-over`), so the tint no longer greys the sky. No clouds on that theme.
- `[data-theme='astral']` now has its own violet bg/ink/muted/pop-bg (it was using the overworld's teal-navy and greenish greys); hero gradient gets a violet middle (was a muddy beige); metaColor `#141224`.
- Astral pylon crystal deeper violet; base rocks violet-tinted instead of neutral grey.

## Round 48 — Astral: tree glints, click burst, sky-worm boss
- Tree glints: `drawTree` records each tree's leaf pixels (`Tree.leaves`, offsets from the trunk foot); the astral overlay only puts glints on those and applies the same row sway as `shaking`, so they stay on the crown and shake with it. Felled trees lose them.
- On the Astral theme (`forever`) the sandbox now defers some drawing past the tint via `paintLate` (falling-star trails, stars, coins, worm loot) and draws its own things in `astralFrame` (after the sky compositing): click `burst` (pixel ring + shards orange→cyan + sparks, Celeste-dash-like), `gbits`, and the worm.
- The Astral Devourer (original art, inspired by a mod's flying worm boss; `makeWormArt`): spawns every 18–35 s (then 60–180 s) while the view is up in the sky; segments follow at `WORM_GAP * ws` (ws = 2 when lw ≥ 300). Phase 1 drifts across waypoints and leaves; 5 hits wake it (toast, quake), phase 2 hunts the cursor with a capped turn rate (swooping loops), 18 hits kill it (bursts tail→head), loses interest after 30 s unhit. Loot: Star Soot (kind -5), Celestial Shard (-6, four colours), coins. Dev hook `window.__worm` (summon/get).
- Touch screens: background clicks don't reach the scene (as before), so the fight is mouse-only.

## Round 49
- Astral theme: sky clicks no longer drop a Fallen Star; the click burst skips clicks on solid blocks (mining keeps just its chips).

## Round 50 — secret-theme badges
- New secret badges `astral` (Infected, ☄) and `realm` (Sunlit, ☀), ids = theme ids; line icons in `BadgeIcon.tsx`; names/how in `supabase/functions/steam/secretBadges.ts`; added to CLIENT_SIDE / CLIENT_BADGES / ModPanel REMOVABLE.
- Signed-in only (`THEME_BADGES` in `badges.ts`): `earnBadge` ignores them while signed out (no toast, nothing stored); on sign-in `useBadgeSync` awards them for any of those themes already unlocked on the device. Triggers: the astral meteor landing in the Overworld (`theme.ts`), `unlockRealm()` on /go. `syncUnlockFromBadges` unlocks the themes on other devices from the badges.

## Round 51 — first-visit feedback
- Currency: first visit with no saved choice lazy-loads `src/lib/currencyGuess.ts` (6.5 kB chunk; generated from IANA zone.tab + tzdata links and CLDR territory currencies) and picks by time-zone city, else the locale's region; stored so it runs once. Account currency still wins. `CurrencyPicker` is now a popover with a search box (code or name; Enter picks the first; focuses only with a fine pointer).
- Signed out: `SignInPreview` (in `SteamButton.tsx`) shows a blurred, inert made-up example with an "Example" tag and the sign-in button over it: missed achievements (companion) and profile stats.
- Hero: note under the Steam button that PlayStation/Xbox link after; tagline "No ads, no tracking. Made by a gamer, for gamers. About".
- Tour cards cut to one short sentence each. Nav links have hover hints; home Trending/Popular rows have a subtitle saying how they differ; the Playing page explains what it is before asking to sign in.
- Credits: the line about who wrote the code is gone.

## Round 52: selling it to signed-out visitors, trust, friend feedback

- Playing works signed out: `src/lib/playing.ts` keeps a local list (`samoilov:playing-local`) and merges it into the account on sign-in. Every Playing button, the Playing page, NowPlaying and the save point crystal work without a session.
- Hero (signed out): "no account needed" note, plus a lock line under the Steam button (Steam's own sign-in, public profile only, delete anytime) linking to `/privacy#steam`. "No ads, no tracking" sits under the wishlist countdown. While the hero search is on screen, the top bar's search and sign-in are hidden (`body.hero-search-on`).
- New `/privacy` page (footer link, prerendered). Settings → Delete account: `delete-account` action in `profileEdit.ts` (owner refused; clears known_playtime + steam_cache rows for the steamid, then `auth.admin.deleteUser`; user tables cascade).
- Software, mods and tools (Store API type 2/6/13, `nonGames` in `profile.ts`) are left out of profile stats (`profilestats3:`) and the most-played chart (`chart:mostplayed2`). The profile stats card shows the last cached copy instantly (`samoilov:stats:<id>`).
- Small fixes: "Unverified" console pill has a tooltip; friends grammar for one private profile; crystal hint explains the save point; the themes bubble stops once the picker has been opened (`samoilov:themes-seen`); tab title matches the hero; ▲ badges have a title tooltip; coming-soon dates show the year when it isn't this year; "All-time low" pill on game prices; tour drops "Step N of 3" and the end card points at the save point.
- Not done: 404 status / link previews (hosting, declined), similar-games quality, Terminal header / 1024 px / reduced-motion / keyboard crystal checks.

## Round 53: self-logged games ("I have played this")

- Migration `20261217000032_self_logged.sql`: `game_shelf` gets `minutes`, `ach_got`/`ach_total` (fraction) or `ach_pct`, `device`, `beaten` (played list only), plus an update policy/grant so the browser can upsert its own rows.
- `src/components/LogGame.tsx`: `LogGameSheet` (hours, achievements as % or x/y, played on, beaten, "show in my favorite games" which saves favorites via `save-profile`), `SelfMark` (⚠ with a popup: typed in by hand, unverified), `SelfLine` (card line).
- Opened from: Games played "+ Add a game I've played" (picking a game now opens the sheet), "Add/Edit my stats" under hand-added cards, and `PlayedButton` on game pages (`Landing.tsx`): "I have played this" when the game isn't on your Games played, "Edit my stats" when it's hand-added, nothing when a linked library already counts it (matched by platform+id or name).
- Stats: `combineStats(by, minutesBy, self)` adds self-logged hours, played games, completion and perfect games (never achievement counts; a game already in a linked library ignores the typed-in copy). When they change a number it returns `verified` (the linked-only numbers); `StatNumbers` shows "⚠ N verified" with a popup under total playtime, avg completion and perfect games only when affected. Own (`profile` action) and public profiles both pass `selfLogged()` rows. Favourites with no library data show the typed-in hours/progress with the ⚠ mark.
- Not done: the share card uses the combined numbers (includes self-logged); the "veteran"/"perfectionist" badges still come from Steam alone.

## Round 54: feedback batch

- Hero: the safety note is now a round lock button next to "Sign in through Steam" (dashed ring, popup with the text and "How it works"; opens leftwards on phones). Top bar search and sign-in are back on the home page.
- Software: charts and the played shelf keep software/mods/tools, marked `software` (cache keys `chart:mostplayed3`, `played2:`); the site hides them unless "Include software" is on (`src/lib/software.tsx`, one switch, localStorage). `chartWithout` recounts ranks and last-week ranks among games (no #4 → #6 gap); Trending keeps only games that still climbed. Profile stats still leave software out.
- Wishlist art: `shelf` marks Steam wishlist games whose art is only at the hashed path (`hashedArt`, from `steamArt`); the client calls `markHashed` so the header goes straight there (Battlefield 6's plain header is a grey stand-in of the same size).
- Self-logged cards: hours as usual + one small ⚠ (`SelfMark`) whose popup lists progress/beaten/device and has the Edit button.
- `FloatTip`: site-style popup drawn on <body>, for badges inside clipped posters (chart ▲/# badges, coming-soon countdowns, wishlist `Countdown`).
- Hero chips link to their "What you get" card (`#f-wiki`…) and open its preview.
- Tour end: "Good gaming." fills the screen; "Tap to continue" fades in after 2 s; the tap (or Enter/Space/Esc) opens the page.
- Privacy: TL;DR card at the top. Page icons: About (heart), Privacy (shield), Settings (gear), Feedback (chat), also in the footer.
- Tutorial: /start → game page `?tour=play` (Coach highlights Mark as Playing, then "Show me") → `/?tour=crystal` (Coach on the save point; sets `samoilov:tour-next`) → the companion opened from the crystal plays its tour ("Tutorial · 4 of 4"). `Coach` in `companion/Coach.tsx`.
- Companion signed out: "hours played" and "% complete" with ⓘ popups saying to sign in.
- Coming soon: platform marks along the cover's bottom (`Poster` `foot`), date only in the countdown popup.
- Currency picker popup is drawn on <body> (page coordinates), so later sections can't cover it.
- Visitors: top bar has "Profile" with a guest picture (`GuestAvatar`; phones use the tab bar). /profile → "Explore the example" shows `SampleProfile`: real showcases with made-up data, inert, with a sticky sign-in bar.

## Round 55: fewer function calls, stats popups

- `callSteam` batches: actions asked for within 12 ms go as one `batch` call (up to 25); the server runs each through the same router (`handle`) in parallel and answers `[{ status, body }]` in order; each promise still resolves/rejects on its own. A lone action is sent as itself. Test: `tests/callSteam.test.ts`.
- `userIdFor` / `steamidFor` are memoised per Request (one auth check and one profile read per batch).
- Hashed Steam art: `arts { appids }` (art.ts `steamArts`: one cache read, one GetItems per 50 misses, same `art:` cache rows); `getSteamArt` queues for 40 ms and asks together. Measured before: /popular 97 calls, / 22 calls (almost all `art`).
- Stats: the "N verified" line is gone; when self-logged stats change a number, its ⓘ turns amber and the popup ends with "Includes stats typed in by hand. Verified: N" (`SplitValue` `warn`). Platform names in split popups are icons (Steam / PlayStation / Xbox marks, names for screen readers).
- Charts carry each game's hashed `cover` (`chart:mostplayed4`, from `steamArts`); posters use it directly. `getLanding` / `getGame` also ask for price and art at once so they join the same batch (art queue 8 ms, under callSteam's 12 ms).
- Trade-off: a batch answers when its slowest action is done (a first-time profile stats build can hold the shelf back for a few seconds).

## Round 56

- Debug panel: "View as a visitor (you stay signed in)". `debugGuest()` in `src/lib/debug.ts` makes `useAuth` return a signed-out state; the real session is untouched.
- Hero chips (wiki, achievements…) are plain buttons that scroll to and focus the matching feature card, not links.
- FloatTip fades in with opacity only (`tip-fade`); the old `fadein` translateY overrode translateX(-50%) and made it slide in from the side.
- Coach highlight follows size changes: ResizeObserver on body + target, plus a 300 ms poll (button text "Mark as playing" → "Playing", logo load).
- Tour end screen keeps the long "Leave this open and play…" text.
- Prices: games CheapShark lacks (Battlefield 6) fall back to Steam appdetails USD price (`steamPrice`, `priceFromOverview` in `profile.ts`, cached 1h).

## Round 57

- Home: wishlist countdown is two games (one under 560px), as wide as the search bar. New `PriceAlerts` (Price.tsx) under it: watched games at or within 5% of their all-time low.
- Hero chips only scroll to their card (no focus); feature cards preview on hover only (no tap-to-pin).
- Popups: `SplitValue` shows platform rows only when 2+ platforms (so the games list divider only appears then); the ⚠ line has no divider; the ⓘ is never amber.
- Price watch: "Near lowest ever" pill only when not already at the low (no duplicate with "All-time low").
- Profile: software toggle sits right; divider between the pencil and "Your public profile".
- Cache on device (`lastSeen` in lib/memo.ts, localStorage `samoilov:last:*`, cleared on sign-out): own shelf, friends on samoilov (in-game status stripped, it's live). Fresh data replaces it only if different (`ifChanged`). Home wishlist countdown reads the cached shelf too.
- Bio formatting (lib/bioFormat.tsx, tests/bioFormat.test.tsx): **b** *i* __u__ ~~s~~ ~sub~ ^sup^ ||spoiler||, rendered as elements (no HTML). Toolbar in the editor.
- Tutorial: crystal picker lights up the game you just marked (`/?tour=crystal&game=steam:ID`). End screen says "Go play." on one line. Wiki step has an underlined "Independent wikis first…" with a why-tip.
- Font trial file sent to the user (scratchpad, not committed). No font change yet.
- `GuestAvatar` is per theme: a bust in theme colours with the theme's favicon gem as the head.
- Themes: 5 minutes after the first nudge, still on Crimson → a question bubble ("Alright, I'll check it out…" / "I like this one", remembered in `samoilov:themes-answered`). Debug panel: "Ask about themes again".
- Feedback: the "also sends…" line is an ⓘ tip next to the title.
- Search: spinner while results load, else an "Enter ↵" key (also a submit button) — home search and wiki search (`SearchEnd`).
- Astral monoliths: placed spaced out on flat ground away from trees, stand on the lowest ground under them, obelisk shape with shading, rubble foot, cyan tip.
- Signed-out /profile: the made-up private profile (`PrivateSample`: PS/Xbox/Steam games, wishlist, stats, friends, price watch with real prices) blurred behind a card with a big "Explore an example profile". Explore → 14-step Coach tour: private profile → public page (other theme) → the editor (`ProfileEditor demo`, nothing saved). Coach: Back/Next/Skip, docks to the screen bottom when the lit part is too tall.

## Round 58

- Theme menu: while a theme is previewed and the pointer rests (0.9 s), the menu and its blur fade out (`.theme-overlay.is-ghost`); moving brings it back. The home save point takes the previewed gem (`PEEK_EVENT` from `peekTheme`).
- Signed-out /profile card: centred with margins, not translateX (crisp.css strips transforms on hovered cards, which made it jump).
- GuestAvatar: no glow circles, no torso gem.
- Games shelf: sorted by playtime by default; sort button (`IconSort`) toggles Most played / A–Z.
- Coach takes `onSkip` and shows the same ⏩ (`SkipButton`) as the companion tour.
- Aliensea favicon: `clusterSvg`, five pointed hexagonal crystals fanning from one base, like the 3D model.
- Profile tour: the last private step and a new last public step have no Next; you press "Your public profile" / "Edit" yourself. Done, skip or closing the editor ends on a black end screen ("Now make it yours.", Steam sign-in, privacy link), tap opens back onto the example.
- Home chart rows have no software toggle (the global setting still applies).
- Companion end: "Enjoy the game." Wiki why-tip spans the card (never off-screen), dotted underline.
- Font trial screenshots of the home page (Chakra Petch / Exo 2 / Sora headings) sent; no font change yet.

## Round 59

- Fix: tour popups (profile Coach and companion) had vanished: Round 58's `.tour-card:not(.pinned) { position: relative }` beat `.coach-card`'s absolute. The why-tip now anchors to `.tour-body:has(.tour-why)` instead.
- The save point's gem swaps only once the theme menu has faded (ThemeSwitcher dispatches `PEEK_EVENT` on ghost, not on every hover; SaveCrystal skips repeats) — sliding across tiles no longer rebuilds the 3D model.
- GuestAvatar: one smooth radial gradient of the theme's light behind the head.
- Fonts: staying on Chakra Petch.

## Round 60

- GuestAvatar drawn like the favicons: shoulders with a lit left half, shaded right half and an edge outline. `avatarHeadSvg` (crystalIcon.ts): the tall gems (stone, pylon, pillar: Frostfell, Overworld, Astral, Sunlit Realm) get a round-cut faceted gem head in their colours instead.
- Symbols instead of text: tours (`TourNav` in Coach.tsx) put ← → (✓ on the last step) beside ⏩ in the card's corner, no button row; Coach takes `nav`. Example bar: ✕ instead of Close, and on phones the sentence moves into the Example pill's popup (one row). Self-logged popup: pencil instead of "Edit". Games grid: when opened, the last tile folds it back (no "Show fewer" row).

## Round 61

- Search loading everywhere: `GamePicker` (start page, profile add-game, favourites, achievements, Now Playing) and both Staff searches wrap the input in `.search-field` with the `.search-busy` spinner; GamePicker says "No games match" when empty.
- Companion wiki why-tip is a `FloatTip` (portal); FloatTip opens upward when there's under ~170px below the anchor.
- Gaming-stats warning popup: warning icon inline with the text; "Verified: N" on its own line.
- Achievement showcase "Showcase"/"Rarest" headings: larger, ink colour, accent bar and underline.
- Playing lately: capsule columns = number of games (2–5), so two games fill the row.
- Example profile: public view uses the Anime theme (Aliensea if you're already on Anime). Edit part of the tour now opens the Theme tab and the Showcases tab with a step each (17 steps).

## Round 62

- Frostfell shout: words are pre-drawn sprites (stroked text at a new size every frame was the cost), the shake moves by whole pixels, and the aurora is only redrawn on painted steps (`Frame.paint`, false on catch-up steps).
- Header at laptop widths (980–1199px): the account name hides (avatar only) and the search box becomes the icon below 1100px; nothing past the screen at 860–1200. `#app { overflow-x: clip }` so a hidden popup near the edge can't make any page scroll sideways; wiki content scrolls inside its panel.
- Popular shows "peak this week", the number it's ranked by.
- Search hits (dropdown + results page): year then one icon per platform family, PC first (`PlatIcons` moved to PlatformBadges). Server index rows keep every platform (`igdb:index2`).
- Settings: the site-message row only appears when you've hidden one; Show again brings it back live.
- Top-bar links: named by their word; the description is a delayed `.has-tip` tooltip (`aria-describedby`), no native title.
- Companion: `SessionTimer` (per tab, sessionStorage) starts by itself, pause/play icons. Notes: Checklist button turns lines into `[ ]` items (ticked in a list under the box, progress bar); Log session appends "date · played h:mm". `lib/checklist.ts` + test.
- Missed achievements: sort button, Closest first (most common) / Rarest first; unknown % last.
- Playing lately: console games no longer show the device chip next to the platform mark.
- Session timer: ↺ reset button (`IconRefresh`) shows while paused and above 0:00; resets to 0:00, paused.

## Round 63

- 404s on GitHub Pages: `scripts/prerender.mjs` (runs after `vite build`, needs the VITE_SUPABASE_* vars; skips quietly without them or if the backend fails) writes `dist/game/<appid>.html` and `dist/game/<appid>/play.html` for the search index + charts (~1,170 games, ~14 MB), each with its own title, description and og:image (Steam header). index.html has site-wide og/twitter tags. Other games and /u/ pages still answer 404 (real fix = a host with rewrites; Cloudflare was declined).
- Fonts self-hosted: `public/fonts/*.woff2` (latin + latin-ext) + `src/styles/fonts.css`; no Google Fonts request. Privacy/About list IGDB, Metacritic (via Steam), SteamGridDB, GitHub Pages and the fonts.
- Wiki search: `cleanSnippet` (lib/wiki.ts) strips wikitext and drops `#REDIRECT` hits; test in tests/wikiSnippet.test.ts.
- Popular no longer fetches live player counts for all 100 games (that made a visitor wait every 15 min); `getCharts` shows last visit's copy (`lastSeen`) at once.
- No more preloading every theme's backdrop; page preloading skipped on data saver / 2g / 3g.
- Signed-out achievements preview uses the game's real achievements: new server action `achievements-preview` (four non-hidden ones spread from most to least common + total). Deno test.
- Settings → Accessibility (`lib/a11y.ts`): Reduce motion (also used everywhere prefers-reduced-motion was), Larger text, More contrast, Underline links; classes on <html> set before paint in index.html. Settings is a top-bar link ≥1240px (≥1500 with larger text), else in the footer.
- Companion: "/" focuses the wiki search (`useSlashToSearch` in Wiki.tsx), "/" key hint in the box on keyboard devices, placeholder "Search the X Wiki"; tour mentions it and has a Session timer step; notes step mentions checklists.
- Theme nudge only from the second visit (`samoilov:visits`, per tab session) or once something is in Playing.

## Round 64

- Top bar: symbols only (the site's own icons), each a `.has-tip.nav-tip` with the word (and hint) in the tooltip; links are named by their word (`aria-label`). Profile left the bar (the avatar chip is the way there; guest chip shows just the avatar). Settings is in the bar on every desktop width; the footer link is phones only.
- 18 new secret badges, one per theme scene (names/how only in supabase/functions/steam/secretBadges.ts; ids in SECRET_BADGE_IDS, CLIENT_SIDE and CLIENT_BADGES spread the secret list). Triggers: western over-overkill (6 Dead Eye marks locked on one tumbleweed), tundra unrelenting-force (DAH! hits the dragon), space close-encounter (click UFO), cyberpunk liftoff (click rocket), anime wish (click shooting star), manga scatter (all crows flying), ruins determined (bag of lines emptied), norse draugr-slayer (3 kills, `badgeCount` across visits), hollow rested (click bench), coast most-wanted (car + boat chased at once), phosphor moth (cursor in beam 6 s), realm birdwatcher (100 birds, `badgeCount`), summit shadow-boxing (click shadow twin), sandbox eye-beaten / devourer (bosses beaten), embers firestorm (vortex held 10 s), subsea salvager (scan wreck 5×), code root (type "sudo"). `badgeCount` (kit.ts) tallies in localStorage `samoilov:tally:<id>`.

## Round 65

- Top bar: clicking a symbol hides its tooltip until the pointer leaves (`.tip-off`, Chrome.tsx), and a focused-but-not-hovered link no longer keeps it open.
- Secret badges get hints. Names + hints are public in `SECRET_HINTS` (lib/badges.ts, which also defines `SECRET_BADGE_IDS`); how you earn one stays server-only (secretBadges.ts). `public-profile` now sends a secret badge's `how` only to viewers who have it too (owner, staff, or `badgesFor(viewer)`). BadgeBox: a secret badge you can't read is blurred; hover/focus unblurs it and the tip shows name + hint. Earned: tip shows how, with the hint as small grey subtext (`.badge-hint`). Signed-out "found" toast now names the badge. tests/secretHints.test.ts keeps client hints, server list and icons in step.
- nat20 moved to secret. firestorm is now ten Crimson fireworks within five seconds (the vortex hold was undiscoverable). ModPanel can remove any secret badge.
- Drawn SVG icons for every badge (BadgeIcon `D`, now exported).
- Scenes: UFO always the first Void visitor at 10 s; Cyberpunk rocket first at 10 s, bigger, from the rooftops on the right (was hidden behind towers); Anime big shooting star with a long trail at 10 s then every 25–55 s (streak hitbox), brighter/more stars, train cars tilt to the track and hills are sampled every 6 px (cars no longer float); Overworld eye comes 2 s after the first "astrum" hint drifts off, keeps clear of the save point, and boss defeats show `bossTitle()` (kit.ts: big pixel text over the page, 3 s) instead of a toast; Terminal "sudo" (typed, or in the home search box) surges the rain and types a little root session under the top bar; Alien Sea leviathan is one path (no dark overlaps) with fluke, crest, fins and glowing spots, fewer spaced corals, pebbles/shells/starfish/ripples on bare sand, a real wreck sprite placed where `pageCovers` says it's visible, and clicking it lays a green graph-paper grid over it that fades; Undercity bench redrawn as wrought iron (arched back of scrolled hearts, curled arms, curved legs, orb posts); Frostfell village is a mead hall, longhouses and huts behind a palisade with a torch-lit gate; Ragnarök draugr starts fully behind the trunk (no pop-in) and crumbles to ash from the helm down, eyes lingering; Manga rebuilt: no page border (it clashed with the bars), utility poles with wires strung pole to pole, crows that perch, scatter and glide back to land (they were never created before), one joined-up skyline, a toned far city, lattice tower and sun, fewer clouds, and a gust of tapered wind strokes that swings the wires and races the petals.

## Round 66

- Cyberpunk rocket: 11 s flight that accelerates, climbs and pitches over to the moon (gravity turn, launched from the far right); exhaust puffs are blown out behind it with their own velocity, drag and wind (no longer glued to it).
- Crimson hold: a heat glow and three spinning flame arcs build at the cursor while held, sparks fling off, and letting go sends out a blast ring.
- Overworld eye: the first hit makes it aggro (phase 1.5: hovers and dashes at the cursor); `EYE_HITS` (8) more transforms it, 8 again beats it. The old flee is gone. Devourer awakening is now a `bossTitle` too (no toasts for bosses; the infection spread/cleansed toasts stay).
- `bossTitle` uses `PIXEL_FONT` (kit.ts): a 5×7, one-pixel-stroke A–Z + ! font with a 1 px drop shadow, scaled with hard edges.
- Alien Sea: the wreck is a crashed starship (two-part sleek hull broken amidships with bared girders, tall fin, engine pods, orange livery stripe, lit ports); scan grid is built at device-pixel scale (`scanGrid`, drawn with an identity transform) so lines are all exactly 1 px, and fades in ~0.75 s; glowing fans keep off the wreck. Leviathan is drawn solid on its own canvas and laid down at 26 % in one go (no holes/dark overlaps), glow spots on top. Big fish: bob, scales, rim light, finned rays, thick lips, cursor-following eye, bubbles as it shuts its mouth. DEV hook `window.__sea.fish() / .giant()`.
- Undercity bench: woven diagonal lattice back (strips alternate over/under at each crossing) inside the arched frame.
- Frostfell: a small Solitude-style citadel on a rock arch atop a far peak (`paintFortress`), only placed where the nearer range doesn't hide it.

## Round 67
- **Blank backgrounds after a deploy:** a tab left open across a deploy asked for the old scene chunk (gone from Pages), the
  import failed silently and the canvas stayed empty until a refresh. `src/lib/stale.ts` `reloadOnce` (shared with the lazy
  pages in main.tsx) now reloads once when a scene file fails to load. No polling, nothing rebuilt. Fresh-load soak of
  Cyberpunk/Overworld showed no scene errors.
- **Crimson:** the hold is now a 5 s charge of glowing motes in three orbits round the cursor, a swelling core and, at full
  charge, a turning crown of dots; release flings them out with a dotted ring. Releasing a full charge sets off 12
  fireworks over the sky and gives **firestorm** (server `how`: "Charge up the embers in Crimson all the way, then let go").
  The 10-clicks rule is gone.
- **Boss titles** (`kit.bossTitle(lines, [top, bottom])`): just under the top nav, k ≤ 4, a stepped per-pixel-row gradient.
  Overworld `WORLD_TITLE` gold→red, Astral `ASTRAL_TITLE` cyan→violet. New "THE SUSPICIOUS LOOKING EYE HAS AWOKEN!" on the
  first hit.
- **Eye** redrawn 1.5× (44×27 sprite, `EYE_*` consts, hit radius 15 art px): pixel-shaded ball, veins, thicker tendril roots;
  phase 2's mouth is a wedge cut *into* the ball with zigzag teeth inside it (nothing sticks out).
- **Alien sea:** scanner pulses were clip + ~40 stroked lines each per frame (the lag); now one arc fill with a cached 14 px
  stripe pattern. Big fish: sees only a 30° cone ahead (≤420 px); in sight it lunges (speed, mouth open, steers to the
  cursor) and its pupil tracks; otherwise it looks ahead. Dorsal/lower fins now rooted inside the body.
- **Hollow:** street foreground painted once with the city: kerb, flagstones, puddles, a broken iron railing (parts round
  the bench), snapped pillars, rubble, grass. Bench drawn at 0.8 alpha with a softer glow.
- **Debug panel** redesigned (sections, chips). Scenes expose `Effect.dev` actions (eye, devourer, slime, boss title, big
  fish, leviathan, rocket, visitor, shooting star, trains, boats, crows, gust, draugr, dragon, flock, tumbleweed), read
  via `backdrop.sceneDev()` + `DEV_EVENT`. The DEV-only `window.__sea` / `__worm` hooks are gone. Staff page has a
  "Debug mode" button (mods and owner); also Reset tour / Close debug chips.
- **Eye maw, take 2:** the wedge read as a hollow with specks. Phase 2 now opens the ball's front into a maw: a fleshy lip,
  a dark-red gullet, and interlocking rows of 4-px fangs (`TOOTH` profile) on the upper and lower jaw. The iris is gone by
  m = 0.35.
- **Firestorm icon** redrawn as a straight-rayed firework burst: the old four curved arms read as a swastika. Avoid
  rotationally-symmetric bent-arm shapes in icons.

## Round 68
**The remaster:** every theme's scenery repainted (the owner gave free rein on visuals). Clicks, secrets, badges and dev
actions are unchanged. Rule used throughout: paint still scenery once into a `Layer`, draw only what moves per frame.
- **`kit.ts` painting helpers:** `layer`/`put` (cached picture at device sharpness; `put`'s `from` skips empty top rows),
  `haze`/`drawHaze` (small stretched, scrolling noise for smoke, fog and cloud; fades at top and bottom, or its edge shows as
  a hard line), `cumulus`, `mountain`, `spruce`.
- **Repainted:** Crimson (fire glow, drifting smoke), Void (nebula, ringed planet), Terminal (glyph sprites with depth),
  Cyberpunk (three tower depths, wet street), Anime (cumulus, flooded paddies, blossom tree), Realm (mountains, meadow,
  soft rays), Ragnarök (spruces, bark, snowdrifts), Undercity (gothic towers, fog, wet shine), Underground (hall of arches),
  Frostfell (continuous aurora, snowfield, near pines), Western (whole wheat field, shadows, cliff detail), Afterglow
  (skyline with reflection, swell, finer palms), Alien Sea (far reefs, light net, soft rays, shoal).
- **Touched up:** Summit, Overworld, Astral, Phosphor, Manga.
- **Astral's load freeze:** nebula noise took a sine per lookup; now a precomputed 256×256 lattice, and only computed where
  the nebula is. Build about 494 → 155 ms (headless CPU).
- Hero small print has a halo in the page colour (`pages.css`), it was lost on the brighter scenes.
- Per-frame cost on the headless *CPU* renderer rose for some (Realm ~9 ms, Cyberpunk ~7, Crimson/Ragnarök ~5): large image
  draws. Not measured on a real GPU or phone. If one lags, drop its haze passes first.

## Round 69: every click, hold, event and creature redrawn, and a lag pass

- **kit.ts**: `drawStreak` (a glowing tail ending at a point) and `drawRing` (soft shockwave; past r≈70 it hands over to
  stroked outlines, because a stretched sprite blended the whole screen). `put` snaps wide layers to whole device pixels
  (a plain copy instead of a resample: this alone was most of Cyberpunk's cost).
- **The three asks**: Western bottles have no browns (green, blue, red, aqua, violet, dark outline, label);
  Underground is a brick wall again, no tunnel; Terminal's click popup is one strip that always contains its block cursor.
- **Clicks / holds**: Crimson fire burst + charge corona, Void nova, Alien Sea sonar with fish glints, Cyberpunk
  hex lock + circuit traces, Undercity souls gather then nova, Ragnarok ice crystals, Neon Coast stars land with flashes,
  Realm sun flash + leaves, Frostfell shout with driven snow, Lightbulb thread of light + echoes, Overworld falling
  stars (tail, landing ring, beam), Anime blossoms, Manga crows caw in print and drop feathers. Summit was left as is.
- **Things that move**, painted once and drawn small: Western train and hawk, Anime train/cars/houses, leviathan, big fish,
  UFO and ships, flying cars, Coast car/police car/boats, axe, dragon (breathes fire when a shout hits it), eye dash trails.
- No per-frame `shadowBlur` in Norse or Undercity any more.
- **Lag** (headless, no GPU, 1440×900, avg ms a frame, before → after): Crimson 21 → 10, Cyberpunk 31 → 18, Realm 21 → 16;
  the rest are within a few ms of before. Rapid clicking is heaviest on Frostfell, Realm (~23) and Alien Sea (~20).
  Not measured on a real GPU or phone.

## Round 70: leviathan, draugr, bottles, Undercity click, lens flare

- **Leviathan** (`subsea.ts`): only a vast blurred shadow now, over twice the screen's length, a minute to pass, and the
  water dims under it. No eye, lights, jaw or plates: the owner wants it unidentifiable. Don't add detail back.
- **Draugr death** (`norse.ts`, `freeze`/`drawDeath`): the axe's frost spreads over him, he cracks from inside, shatters
  when the axe pulls free, and the fire from his eyes winds upwards. Pieces are cut from a picture of him as he stood.
- **Western bottles**: no outlines; dark backlit antique glass, three shapes, faded labels.
- **Undercity click**: back to the original (`hollow.ts` as of 61b1a11). It mirrors an in-game effect: leave it alone.
- **Neon Coast lens flare**: starburst, iris-shaped ghosts with colour fringing, dust on the glass, an anamorphic streak and
  a rainbow arc. Costs ~10 ms headless (no GPU) while the cursor is on screen.
- Open: the owner asked which game could replace Void (suggested: Outer Wilds). Nothing changed there yet.

## Round 71: lost machines in Void, a calmer flare

- **Void** (`space.ts`, `STRAYS`): four original little machines tumble by now and then: Pip (radio, 40%), Brisk (lantern, 25%),
  Mumble (sleeping buoy, 18%), Tally (tape deck, 10%). Each rolls separately every 60 to 110 s (first roll at 20 to 40 s).
  They watch the cursor; a click near one startles it and knocks it away. Debug panel: Void, Strays. Void itself is staying.
- **Neon Coast flare**: only the ghosts that follow the cursor. No starburst, streak, dust or rainbow on the sun: the owner
  found those overwhelming. The ghosts fade out as the cursor reaches the sun.

## Round 72: the Void strays are round and white

- Same four, redrawn: white porcelain balls with a dark face panel and coloured eyes. Keep them original: two or three eyes,
  never a single big lens, no handles or panel seams (the owner asked for distinct from Valve's characters).

## Round 73: the Void strays are the owner's pictures

- `public/images/strays.webp`: four 208 px squares, cut out of a picture the owner supplied, tinted violet and shaded. It
  replaces the drawn strays (rounds 71 and 72). Loaded only when one first turns up. Glow, drift, odds and click are code.
- The eyes are part of the picture, so they don't follow the cursor. Credited on the About page.

## Round 74: strays turn up sooner

- One is certain within the first few seconds (which one goes by the odds), the others may follow within ten; then a roll every
  20 to 35 s. Rule of thumb from the owner: people don't stay on the home page long, so scene events must start early.

## Round 75: the strays can be grabbed, bump, and get towed

- `space.ts`, `moveStrays`: pick one up and throw it (mouse or finger; a plain click nudges it), they knock into each other,
  and the UFO's beam tows one it passes over for up to 7 s. Same physics for all four: no character acting.
- Void now has `touch: true` only so fingers can grab strays. Taps elsewhere still do nothing on phones.

## Round 76: /wishlist

- `public/wishlist.html`: a hidden page (linked nowhere, noindex) that is only bicycle emojis, light or dark with the device.
  Standalone on purpose: no app, no theme. GitHub Pages serves it at `/wishlist`; the dev server only at `/wishlist.html`.

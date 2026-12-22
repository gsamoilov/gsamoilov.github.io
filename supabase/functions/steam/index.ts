/**
 * POST /functions/v1/steam   body: { action, ...args }
 *
 * Public actions (no sign-in needed):
 *   game   { appid }            store details + live player count
 *   news   { appid }            latest announcements / patch notes
 *   achievements-preview { appid }  four real achievements + total, for the signed-out preview
 *   search { term }             game search across all platforms (IGDB; Steam store search if IGDB isn't set up),
 *                               plus `people`: samoilov users with public pages whose Steam name matches
 *   public-profile { steamid | id }  someone's public page by SteamID or custom link, if they made it public
 * Signed-in profile editing:
 *   handle-check { handle }      is this custom link name allowed and free?
 *   save-profile { handle?, bio?, bio_title?, emojis?, favorites?, showcase_mode?, showcase?, layout? }   validated + moderated here
 *   award-badge { badge }        fun site badges (glitched, snack, nat20, theme-hopper)
 *   my-badges {}                 my badges
 *   my-secret-badges {}          names/descriptions of the secret badges I've earned
 * Moderators (profiles.role mod/owner; checked here, logged to mod_log):
 *   mod-edit { id, op, bio?, badges? }   reset-handle, set-bio, clear-favorites, clear-showcase, clear-wishlist,
 *                                        remove-badges, hide, unhide
 *   mod-role { id, role }        owner only: make someone a mod or a regular user
 * Feedback + staff panel (samoilov.org/staff; staff = mods + owner, see staff.ts):
 *   feedback { kind, message, page?, contact?, device? }   anyone; 5 per hour per account / address
 *   seen {}                      signed in: remember when you last opened the site (activity stats)
 *   staff-overview {}            counts, signups per day, most-played, staff list, announcement
 *   staff-health {}              which integrations are configured, PSN token days left
 *   staff-users { q?, sort?, filter?, page? }   everyone registered
 *   staff-feedback { status? }   the feedback inbox
 *   staff-feedback-set { id, status?, note?, delete? }   (delete: owner only)
 *   staff-log {}                 recent moderation actions
 *   staff-secret-badges {}       what every secret badge is (staff can peek at ones they haven't found)
 *   announce { text, level, link }   owner only: banner at the top of every page
 *   hub-save { title, description, theme, accent, buttonStyle, effects, links[], avatarFrom }
 *                                owner only: the samoilov.org/go link hub (icons copied into the `hub` bucket)
 *   hub-upload { dataUrl }       owner only: upload your own picture/icon (png/jpg/webp/gif ≤ 1 MB, content checked)
 *   shelf  { id? }               Games played (auto + added − hidden) and Wishlist, mine or a public page's
 *   igdb   { id }               one game's details from IGDB
 *   landing { appid | igdbId }   game landing page: description, reviews, scores, media, DLC, similar
 *   upcoming {}                 most anticipated games of the next 6 months (IGDB), soonest first
 *   charts { kind }             Steam most played: kind 'popular' (by rank) or 'trending' (climbers + new)
 *   art    { appid }            Steam cover/hero/header at Steam's hashed paths (when the plain URL 404s)
 *   arts   { appids }           the same for many games at once (one call per page of posters)
 *   logo   { appid | name }      transparent game logo from SteamGridDB (null if none)
 *   wiki   { api, params }      MediaWiki proxy, only for wikis on the Indie Wiki Buddy list (used when a wiki blocks direct browser requests)
 * Signed-in actions (Authorization: Bearer <user session>):
 *   me     { appid }            my playtime + achievements (with global rarity)
 *   recent {}                   my recently played games (last 2 weeks)
 *   profile { refresh? }        my overall stats (playtime, completion, rarest achievements)
 *   site-friends {}             Steam friends who also signed in to samoilov
 *   friends { appid? }          friends in a game right now (optionally only this game)
 *   link-start { platform, handle }   PSN: get a code to put in About me. Xbox: links right away (unverified)
 *   link-verify { platform }          PSN: check the code and link the account
 *   console-library { platform }      PSN/Xbox: games with hours (PSN) and trophy/achievement progress
 *   console-achievements { platform, ref, service? }  trophies/achievements for one title
 * Public:
 *   prices { appids[] }         current deals via CheapShark (USD)
 *   rates  {}                   USD exchange rates (ECB via frankfurter.dev) for showing prices in your currency
 *
 * Every Steam response is cached in public.steam_cache. The Steam Web API key never leaves this function.
 */
import { fandomWiki } from './fandom.ts';
import { adminClient } from '../_shared/clients.ts';
import { steamArt, steamArts } from './art.ts';
import { corsHeaders, json } from '../_shared/http.ts';
import { achievementsPreview, appidOf, game, HttpError, me, news, recent, steamidFor, userIdFor, wiki } from './logic.ts';
import { psnLibrary, psnLinkStart, psnLinkVerify, psnTrophies } from './psn.ts';
import { xboxAchievements, xboxLibrary, xboxLinkStart } from './xbox.ts';
import { combinedStats, friendsNow, friendsOnSite, prices, profileStats, slimStats } from './profile.ts';
import type { ConsoleLibrary } from './psn.ts';
import { igdbGame, popular, searchGames, searchIndex, trending, upcoming } from './catalog.ts';
import { igdbLanding, steamLanding } from './landing.ts';
import { logo } from './logos.ts';
import { publicProfile, resolvePublic, searchPeople } from './people.ts';
import { selfLogged, shelf } from './shelf.ts';
import { modEdit, roleOf, setRole } from './mod.ts';
import { markSeen, sendFeedback, setAnnouncement, staffFeedback, staffFeedbackSet, staffHealth, staffLog, staffOverview, staffSecretBadges, staffUsers } from './staff.ts';
import { saveHub, uploadHubImage } from './hub.ts';
import { rates } from './rates.ts';
import { calendarFeed, citeMeta, citeText } from './cite.ts';
import { awardBadge, badgesFor, deleteAccount, handleCheck, mySecretBadges, saveProfile } from './profileEdit.ts';

// ---------- router ----------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method not allowed' }, 405);
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(req, { error: 'bad request' }, 400);
  }

  const db = adminClient();
  // several actions in one call (the site sends what a page asks for at the same moment together): each runs as if
  // sent alone, and the answers come back in order as { status, body }
  if (body?.action === 'batch') {
    const calls = Array.isArray(body.calls) ? body.calls.slice(0, MAX_BATCH) : [];
    const out = await Promise.all(calls.map(async (c: any) => {
      if (!c || typeof c !== 'object' || c.action === 'batch') return { status: 400, body: { error: 'bad call' } };
      const r = await handle(req, db, c);
      return { status: r.status, body: await r.json().catch(() => null) };
    }));
    return json(req, out);
  }
  return handle(req, db, body);
});

const MAX_BATCH = 25;

async function handle(req: Request, db: ReturnType<typeof adminClient>, body: any): Promise<Response> {
  try {
    switch (body?.action) {
      case 'game':
        return json(req, await game(db, appidOf(body.appid)));
      case 'achievements-preview':
        return json(req, await achievementsPreview(db, appidOf(body.appid)));
      case 'news':
        return json(req, await news(db, appidOf(body.appid)));
      case 'search-index':
        return json(req, await searchIndex(db));
      case 'search': {
        const term = String(body.term ?? '');
        const [games, people] = await Promise.all([searchGames(db, term), searchPeople(db, term).catch(() => [])]);
        return json(req, { ...games, people });
      }
      case 'rates':
        return json(req, await rates(db));
      case 'public-profile': {
        // signed-in moderators may also see hidden pages
        const viewer = await userIdFor(db, req).catch(() => null);
        return json(req, await publicProfile(db, String(body.steamid ?? body.id ?? ''), await roleOf(db, viewer), viewer));
      }
      case 'mod-edit':
        return json(req, await modEdit(db, await userIdFor(db, req), String(body.id ?? ''), String(body.op ?? ''), body));
      case 'hub-upload':
        return json(req, await uploadHubImage(db, await userIdFor(db, req), body));
      case 'hub-save':
        return json(req, await saveHub(db, await userIdFor(db, req), body));
      case 'feedback':
        return json(req, await sendFeedback(db, req, await userIdFor(db, req).catch(() => null), body));
      case 'seen':
        return json(req, await markSeen(db, await userIdFor(db, req)));
      case 'staff-overview':
        return json(req, await staffOverview(db, await userIdFor(db, req)));
      case 'staff-health':
        return json(req, await staffHealth(db, await userIdFor(db, req)));
      case 'staff-users':
        return json(req, await staffUsers(db, await userIdFor(db, req), body));
      case 'staff-feedback':
        return json(req, await staffFeedback(db, await userIdFor(db, req), body));
      case 'staff-feedback-set':
        return json(req, await staffFeedbackSet(db, await userIdFor(db, req), body));
      case 'staff-secret-badges':
        return json(req, await staffSecretBadges(db, await userIdFor(db, req)));
      case 'staff-log':
        return json(req, await staffLog(db, await userIdFor(db, req)));
      case 'announce':
        return json(req, await setAnnouncement(db, await userIdFor(db, req), body));
      case 'mod-role':
        return json(req, await setRole(db, await userIdFor(db, req), String(body.id ?? ''), String(body.role ?? '')));
      case 'shelf': {
        // someone's public page (by SteamID / custom link), or your own
        if (body.id) {
          const who = await resolvePublic(db, String(body.id));
          return json(req, await shelf(db, who.id, who.steamid));
        }
        return json(req, await shelf(db, await userIdFor(db, req), await steamidFor(db, req)));
      }
      case 'handle-check':
        return json(req, await handleCheck(db, await userIdFor(db, req), String(body.handle ?? '')));
      case 'save-profile': {
        return json(req, await saveProfile(db, await userIdFor(db, req), body));
      }
      case 'delete-account':
        return json(req, await deleteAccount(db, await userIdFor(db, req, true)));
      case 'award-badge':
        return json(req, await awardBadge(db, await userIdFor(db, req), String(body.badge ?? '')));
      case 'my-badges':
        return json(req, await badgesFor(db, await userIdFor(db, req)));
      case 'my-secret-badges':
        return json(req, await mySecretBadges(db, await userIdFor(db, req)));
      case 'igdb': {
        const id = Number(body.id);
        if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'bad id');
        return json(req, await igdbGame(db, id));
      }
      case 'landing': {
        if (body.appid) return json(req, await steamLanding(db, appidOf(body.appid)));
        const id = Number(body.igdbId);
        if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'bad id');
        return json(req, await igdbLanding(db, id));
      }
      case 'upcoming':
        return json(req, await upcoming(db));
      case 'charts':
        return json(req, body.kind === 'trending' ? await trending(db) : await popular(db));
      case 'art':
        return json(req, await steamArt(db, appidOf(body.appid)));
      case 'arts': // a page's worth of posters in one call
        return json(req, await steamArts(db, (Array.isArray(body.appids) ? body.appids : []).map(Number)));
      case 'logo':
        return json(req, await logo(db, body.appid ? { appid: appidOf(body.appid) } : { name: String(body.name ?? '') }));
      case 'cite-meta': // /study: a link's author, title and date for a citation
        return json(req, await citeMeta(String(body.url ?? '').slice(0, 2000)));
      case 'calendar': // /study: a calendar feed for the timetable
        return json(req, await calendarFeed(String(body.url ?? '').slice(0, 2000)));
      case 'cite-text': // /study: a page's text for the plagiarism check
        return json(req, await citeText(String(body.url ?? '').slice(0, 2000)));
      case 'fandom':
        return json(req, await fandomWiki(db, String(body.name ?? '')));
      case 'wiki':
        return json(req, await wiki(db, String(body.api ?? ''), body.params));
      case 'me': {
        const appid = appidOf(body.appid);
        const steamid = await steamidFor(db, req);
        return json(req, await me(db, steamid, appid));
      }
      case 'prices': {
        const ids = (Array.isArray(body.appids) ? body.appids : []).map(appidOf);
        return json(req, await prices(db, ids));
      }
      case 'profile': {
        // Steam stats, plus everything merged with linked PlayStation / Xbox libraries
        const [steamid, uid] = await Promise.all([steamidFor(db, req), userIdFor(db, req)]);
        const unlinked = { state: 'unlinked' } as ConsoleLibrary;
        const [s, psn, xbox, self] = await Promise.all([
          profileStats(db, steamid, body.refresh === true),
          psnLibrary(db, uid).catch(() => unlinked),
          xboxLibrary(db, uid).catch(() => unlinked),
          selfLogged(db, uid).catch(() => []),
        ]);
        return json(req, { ...slimStats(s), combined: combinedStats(s, psn, xbox, self) });
      }
      case 'site-friends':
        return json(req, await friendsOnSite(db, await steamidFor(db, req)));
      case 'friends':
        return json(req, await friendsNow(db, await steamidFor(db, req), body.appid ? appidOf(body.appid) : undefined));
      case 'link-start': {
        const uid = await userIdFor(db, req);
        const handle = String(body.handle ?? '');
        if (body.platform === 'psn') return json(req, await psnLinkStart(db, uid, handle));
        if (body.platform === 'xbox') return json(req, await xboxLinkStart(db, uid, handle));
        throw new HttpError(400, 'bad platform');
      }
      case 'link-verify': {
        const uid = await userIdFor(db, req);
        if (body.platform === 'psn') return json(req, await psnLinkVerify(db, uid));
        throw new HttpError(400, 'bad platform');
      }
      case 'console-library': {
        const uid = await userIdFor(db, req);
        if (body.platform === 'psn') return json(req, await psnLibrary(db, uid));
        if (body.platform === 'xbox') return json(req, await xboxLibrary(db, uid));
        throw new HttpError(400, 'bad platform');
      }
      case 'console-achievements': {
        const uid = await userIdFor(db, req);
        const ref = String(body.ref ?? '');
        if (body.platform === 'psn') return json(req, await psnTrophies(db, uid, ref, String(body.service ?? '')));
        if (body.platform === 'xbox') return json(req, await xboxAchievements(db, uid, ref));
        throw new HttpError(400, 'bad platform');
      }
      case 'recent':
        return json(req, await recent(db, await steamidFor(db, req)));
      default:
        return json(req, { error: 'unknown action' }, 400);
    }
  } catch (e) {
    if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
    console.error(body?.action, e);
    return json(req, { error: 'Steam is not responding right now. Try again in a minute.' }, 502);
  }
}

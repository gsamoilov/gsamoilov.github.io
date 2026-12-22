import { useTitle } from '../lib/useAsync';
import { IconHeart, IconPlay, IconShield } from '../components/Icons';
import { useAuth } from '../lib/auth';
import { companionHref, usePlaying } from '../lib/playing';
import { JumpBackIn, NowPlaying } from '../components/NowPlaying';
import { useEffect, useRef } from 'preact/hooks';
import { useLocation } from 'preact-iso';

export function Playing() {
  useTitle('Playing');
  const { ready, session } = useAuth();
  const playing = usePlaying();
  const { route } = useLocation();
  // exactly one Playing game when the page opens: go straight to it (not later, e.g. after removing games in the editor)
  const first = useRef<boolean | null>(null);
  if (first.current === null && playing.status === 'ok') first.current = playing.games.length === 1;
  const only = first.current && playing.games.length === 1 ? playing.games[0] : null;

  useEffect(() => {
    if (only) route(companionHref(only.platform, only.game_id), true);
  }, [only?.game_id]);

  if (!ready || (session && playing.status !== 'ok' && playing.status !== 'error') || only) {
    return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  }
  if (playing.games.length >= 1) {
    return (
      <div class="wrap playing-page">
        <NowPlaying />
        <JumpBackIn />
      </div>
    );
  }
  return (
    <div class="wrap playing-page">
      <div class="empty-page">
        <span class="empty-ic"><IconPlay /></span>
        <h1>The games you're playing</h1>
        <p class="muted">
          Mark a game as Playing and it lives here and at the top of your home page, one tap from its companion: wiki,
          missing achievements, your notes and patch notes.{' '}
          {session ? 'Tap “Playing” on a game below, or on any game page.' : 'No account needed: open any game and tap “Mark as Playing”. Sign in later and the list comes with you.'}
        </p>
        <a class="btn btn-ghost" href="/#popular">Browse games</a>
      </div>
      <JumpBackIn />
    </div>
  );
}

export function About() {
  useTitle('About');
  return (
    <div class="wrap prose">
      <p class="eyebrow page-ic-line"><IconHeart class="ic" /> About</p>
      <h1>samoilov.org</h1>
      <p>
        A gaming companion: open it on your phone while you play and you get the wiki, your missed achievements, your notes and
        patch notes for the game you're in. No ads.
      </p>
      <h2>Credits</h2>
      <ul>
        <li>Game data and artwork come from Steam. This site isn't affiliated with or endorsed by Valve. “Steam” is a trademark of Valve Corporation. The cores that drift through the Void theme are Valve's characters, from Portal 2.</li>
        <li>
          Games on every platform, release dates, covers and critic scores come from{' '}
          <a href="https://www.igdb.com" target="_blank" rel="noopener">IGDB</a> (by Twitch). Metacritic scores come from Steam's store data;
          game logos from <a href="https://www.steamgriddb.com" target="_blank" rel="noopener">SteamGridDB</a>.
        </li>
        <li>
          Which wiki belongs to which game comes from{' '}
          <a href="https://github.com/KevinPayravi/indie-wiki-buddy" target="_blank" rel="noopener">Indie Wiki Buddy</a> by Kevin Payravi
          (MIT License), the community list of independent wikis. Thank you!
        </li>
        <li>
          Prices come from <a href="https://www.cheapshark.com" target="_blank" rel="noopener">CheapShark</a> (in US dollars).
          Other currencies are converted with <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>.
          Deal links go through CheapShark.
        </li>
        <li>Wiki articles belong to their wikis and editors. Each article shows its source and license (usually CC BY-SA) underneath.</li>
      </ul>
    </div>
  );
}

export function Privacy() {
  useTitle('Privacy');
  return (
    <div class="wrap prose">
      <p class="eyebrow page-ic-line"><IconShield class="ic" /> Privacy</p>
      <h1>What we keep, and what we don't</h1>
      <div class="card tldr">
        <b>TL;DR</b>
        <ul>
          <li>No ads, no trackers, nothing sold.</li>
          <li>You sign in on Steam's site: we never see your password, only your public Steam profile.</li>
          <li>Notes, your Playing list and settings stay in your browser until you sign in.</li>
          <li>Delete everything anytime in <a href="/settings">Settings</a>.</li>
        </ul>
      </div>
      <p>
        <b>No ads, no tracking, no data selling.</b> There are no analytics or ad scripts on this site. Anything you
        don't need an account for (notes, your Playing list, theme, settings) stays in your own browser.
      </p>

      <h2 id="steam">How signing in with Steam works</h2>
      <ol>
        <li>“Sign in through Steam” sends you to <b>steamcommunity.com</b>, Steam's own sign-in page. You type your password there, never here.</li>
        <li>Steam sends you back with one thing: your <b>SteamID</b>, a public number that identifies your Steam profile, signed by Steam so it can't be faked. We never see your password or email.</li>
        <li>With that SteamID we read what your Steam profile already shows publicly: name, picture, games and playtime, achievements, wishlist and friends list. If your game details are private on Steam, we can't see them either.</li>
      </ol>

      <h2>What we keep when you're signed in</h2>
      <ul>
        <li>Your profile: SteamID, Steam name and picture, and anything you add (custom link, bio, favorite games, shelves, and stats you log by hand for games we can't see).</li>
        <li>Your notes, Playing list, price watch, site badges, currency and linked PlayStation / Xbox names.</li>
        <li>Short-lived copies of public Steam data, so pages load fast. They expire on their own.</li>
        <li>A daily note of your recent playtime per game, so hours from shared Family Library games aren't lost after Steam's 2-week window.</li>
      </ul>

      <h2>What we don't</h2>
      <ul>
        <li>Your password, email, payment details or location. Your currency is guessed inside your browser from its time zone; nothing is sent.</li>
        <li>No tracking cookies, no fingerprinting, nothing shared with advertisers.</li>
      </ul>

      <h2>How long, and deleting it</h2>
      <p>
        We keep your data until you delete it. <a href="/settings">Settings → Delete my account and data</a> removes all of
        the above for good. Feedback you sent stays, with no name on it. Your Steam account isn't affected.
      </p>

      <h2>Who else is involved</h2>
      <ul>
        <li>Steam (sign-in and game data), and PlayStation / Xbox if you link them.</li>
        <li>GitHub Pages serves the site itself, and Supabase hosts our database and server code. Like any web host, they see your IP address when your browser asks them for something.</li>
        <li>Game info and critic scores come from IGDB (Twitch), logos from SteamGridDB, prices from CheapShark and exchange rates from Exchange Rate API. Our server asks them; none of your data is sent.</li>
        <li>Wiki articles and game pictures load straight from the wikis', Steam's, IGDB's and SteamGridDB's servers, which see your browser's request like any website would.</li>
        <li>Fonts are hosted on this site: no request to Google Fonts or any other font service.</li>
      </ul>
      <p>Questions? Use “Send feedback” at the bottom of any page.</p>
    </div>
  );
}

import { useLocation } from 'preact-iso';
import { useTitle } from '../lib/useAsync';
import { GamePicker } from '../components/ProfileEditor';
import { companionHref, usePlaying } from '../lib/playing';
import { useAuth } from '../lib/auth';

/**
 * /start, step 1 of the companion intro: pick the game you're playing, like a game's "new session" screen. Step 2
 * (the tour) and step 3 run on that game's companion page (CompanionTour, opened with ?tour).
 */
export function Start() {
  useTitle('Start a session');
  const { route } = useLocation();
  const { session } = useAuth();
  const playing = usePlaying();
  const go = (href: string) => route(`${href}?tour`);
  const quick = session && playing.status === 'ok' ? playing.games.slice(0, 4) : [];
  return (
    <div class="wrap start-page">
      <div class="start-card card">
        <p class="start-step">Step 1 of 3</p>
        <h1 class="start-title">What are you playing right now?</h1>
        <p class="start-lead">Pick the game, and we'll set up its companion: everything for it on one screen.</p>
        <GamePicker label="Search any game…" onPick={(h) => go(h.appid ? `/game/${h.appid}/play` : `/g/${h.igdbId}/play`)} />
        {quick.length > 0 && (
          <div class="start-quick">
            <span class="set-help">Or one you're already playing:</span>
            <div class="start-quick-row">
              {quick.map((g) => (
                <button class="start-pick" onClick={() => go(companionHref(g.platform, g.game_id))}>
                  {g.cover_url ? <img src={g.cover_url} alt="" width={36} height={48} loading="lazy" /> : null}
                  <span>{g.game_name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

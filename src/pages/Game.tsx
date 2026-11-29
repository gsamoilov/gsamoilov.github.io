import { useEffect, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { findFeatured } from '../data/featured';
import { steamArt } from '../platform/steam';
import { getGame, getMyStats, getNews } from '../platform/steamClient';
import { useAuth } from '../lib/auth';
import { setPlaying, usePlaying } from '../lib/playing';
import { formatPlaytime, useAsync } from '../lib/useAsync';
import { Poster } from '../components/Poster';
import { IconPlay, IconUsers } from '../components/Icons';
import { Wiki, useWikiMatch } from '../components/game/Wiki';
import { Achievements, Diagnostics } from '../components/game/Achievements';
import { News } from '../components/game/News';
import { FriendsHere } from '../components/Friends';
import { NotFound } from './NotFound';
import { CompanionLayout, ConsolePanel, ConsoleStats, useConsoleGame, type CompanionPlatform } from '../components/companion/Companion';
import { GameTitle } from '../components/GameTitle';

export function PlayingToggle({ appid, name, userId }: { appid: number; name: string; userId: string | null }) {
  const playing = usePlaying();
  const [busy, setBusy] = useState(false);
  if (!userId) {
    return (
      <button class="btn btn-ghost btn-sm" aria-disabled="true" title="Sign in to mark games as Playing">
        <IconPlay class="ic" /> Mark as Playing
      </button>
    );
  }
  const on = playing.isPlaying(appid);
  const ready = playing.status === 'ok';
  return (
    <button
      class="btn btn-ghost btn-sm"
      aria-pressed={on}
      disabled={!ready || busy || !name}
      onClick={async () => {
        setBusy(true);
        await setPlaying(userId, appid, name, !on);
        setBusy(false);
      }}
    >
      <IconPlay class="ic" /> {on ? 'Playing' : 'Mark as Playing'}
    </button>
  );
}

/** /game/:appid/play — the companion page: wiki, missed achievements (PC / PlayStation / Xbox), notes, patch notes. */
export function Game() {
  const { params } = useRoute();
  const appid = Number(params.appid);
  const valid = Number.isInteger(appid) && appid > 0;
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  const [heroFailed, setHeroFailed] = useState(false);
  const [platform, setPlatform] = useState<CompanionPlatform>('pc');
  useEffect(() => {
    setHeroFailed(false);
    setPlatform('pc');
  }, [appid]);

  const game = useAsync(valid ? () => getGame(appid) : null, [appid]);
  const news = useAsync(valid ? () => getNews(appid) : null, [appid]);
  const me = useAsync(valid && userId ? () => getMyStats(appid, userId) : null, [appid, userId]);

  const known = findFeatured(appid);
  const name = game.status === 'ok' ? game.data.name : known?.name ?? null;
  const match = useWikiMatch(name, appid);
  const psn = useConsoleGame('psn', userId, name);
  const xbox = useConsoleGame('xbox', userId, name);

  useEffect(() => {
    document.title = name ? `${name} · companion · samoilov.org` : 'samoilov.org';
  }, [name]);

  if (!valid) return <NotFound />;
  if (game.status === 'error' && /not a steam game/i.test(game.error)) return <NotFound />;

  const art = steamArt(appid);
  const stats = me.status === 'ok' ? me.data : null;
  const pct = stats && stats.achievementsTotal ? Math.round((stats.achievementsEarned / stats.achievementsTotal) * 100) : null;
  const dash = <span class="muted">—</span>;
  const playtimeLabel = !userId
    ? 'sign in'
    : !stats || stats.owned || !stats.profileVisible
      ? 'your playtime'
      : stats.familyOrBorrowed
        ? 'family game'
        : 'not in library';
  const seenOn = stats?.playtimeSeenAt
    ? new Date(stats.playtimeSeenAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
    : '';
  const playtimeTip: string | null = !stats
    ? null
    : !stats.profileVisible
      ? "Your Steam game details are private, so Steam doesn't share your playtime. You can change this in Steam's privacy settings."
      : stats.familyOrBorrowed && stats.playtimeSource === 'remembered'
        ? `This game is from your Family Library. Steam stopped sharing its playtime, so this is the last number we saw (${seenOn}).`
        : stats.familyOrBorrowed && stats.playtimeSource === 'recent'
          ? "This game is from your Family Library. Steam only shows family playtime for 2 weeks after you last play, so we save it to keep it here after that."
          : stats.familyOrBorrowed
            ? "This game is from your Family Library. Steam only shares playtime for family games for 2 weeks after you last play them, and we haven't caught it in that window yet. Play it again and we'll keep track of your hours from then on."
            : !stats.owned
              ? "This game isn't in your Steam library."
              : null;

  const pcStats = (
    <div class="stat-row">
      {playtimeTip ? (
        <div class="stat has-tip">
          <button type="button" class="tip-trigger" aria-describedby="playtime-tip">
            <b>{stats?.playtimeKnown ? formatPlaytime(stats.playtimeMinutes) : dash}</b>
            <span>{playtimeLabel} <i class="tip-i" aria-hidden="true">i</i></span>
          </button>
          <div role="tooltip" id="playtime-tip" class="tip">{playtimeTip}</div>
        </div>
      ) : (
        <div class="stat" title="Your total playtime">
          <b>{stats?.playtimeKnown ? formatPlaytime(stats.playtimeMinutes) : dash}</b>
          <span>{playtimeLabel}</span>
        </div>
      )}
      <div class="stat" title={stats ? `${stats.achievementsEarned} of ${stats.achievementsTotal} achievements` : ''}>
        <b>{pct !== null ? `${pct}%` : dash}</b>
        <span>{stats ? `${stats.achievementsEarned}/${stats.achievementsTotal} achievements` : 'complete'}</span>
      </div>
    </div>
  );

  const consoleWhy = (c: ReturnType<typeof useConsoleGame>) => (!userId ? 'sign in' : !c.linked ? 'not linked' : c.loading ? '…' : !c.game ? 'not played' : undefined);

  return (
    <CompanionLayout
      cover={<Poster key={appid} appid={appid} name={name ?? ''} tint={known?.tint} caption={false} eager />}
      title={<GameTitle appid={appid} name={name ?? ''} />}
      platformsText="PC (Steam)"
      platform={platform}
      setPlatform={setPlatform}
      available={{
        pc: { ok: true },
        psn: { ok: !!psn.game, why: consoleWhy(psn) },
        xbox: { ok: !!xbox.game, why: consoleWhy(xbox) },
      }}
      stats={platform === 'pc' ? pcStats : <ConsoleStats c={platform === 'psn' ? psn : xbox} platform={platform} />}
      actions={
        <>
          <PlayingToggle appid={appid} name={name ?? ''} userId={userId} />
          <a class="btn btn-ghost btn-sm" href={`/game/${appid}`}>Game info</a>
        </>
      }
      heroArt={
        !heroFailed ? (
          <img src={art.hero} alt="" class="loaded" onError={() => setHeroFailed(true)} />
        ) : (
          game.status === 'ok' && game.data.background && <img src={game.data.background} alt="" class="loaded" />
        )
      }
      achievements={
        platform === 'pc' ? (
          <>
            <Achievements signedIn={!!userId} me={me} />
            <Diagnostics me={me} />
            {userId && (
              <div class="friends-here">
                <h3 class="sub-head"><IconUsers class="ic" /> Friends playing this now</h3>
                <FriendsHere appid={appid} userId={userId} />
              </div>
            )}
          </>
        ) : (
          <ConsolePanel c={platform === 'psn' ? psn : xbox} platform={platform} />
        )
      }
      wiki={name ? <Wiki gameName={name} match={match} /> : game.status === 'error' ? <p class="panel-empty muted">{game.error}</p> : <div class="pending"><div class="skel" style={{ height: '44px' }} /></div>}
      news={<News news={news} />}
      notes={{ gameId: appid, platform: 'steam', userId }}
    />
  );
}

import { useMemo, useState } from 'preact/hooks';
import { useAsync, type Async } from '../../lib/useAsync';
import { getAchievementsPreview } from '../../platform/steamClient';
import type { MyAchievement, MyGameStats } from '../../platform/steamClient';
import { SignInPreview } from '../SteamButton';
import { IconEye } from '../Icons';
import { IconSort, IconTrophy } from '../Icons';

function Row({ a }: { a: MyAchievement }) {
  const [revealed, setRevealed] = useState(false);
  const pct = a.globalPercent;
  const rarity = pct === undefined ? null : pct < 5 ? 'rare' : pct < 20 ? 'uncommon' : 'common';
  const hiddenView = a.hidden && !revealed;
  return (
    <li class={`ach ${hiddenView ? 'is-hidden' : ''}`}>
      {a.icon ? (
        <img class="ach-icon" src={a.icon} alt="" loading="lazy" width={44} height={44} onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
      ) : (
        <span class="ach-icon" />
      )}
      <div class="ach-body">
        {hiddenView ? (
          <button class="ach-reveal" onClick={() => setRevealed(true)} aria-label="Hidden achievement, spoiler. Tap to reveal.">
            <span class="ach-name">Hidden achievement</span>
            <span class="ach-desc"><IconEye class="ic" /> Spoiler. Tap to reveal</span>
          </button>
        ) : (
          <>
            <span class="ach-name">{a.name}</span>
            <span class="ach-desc">{a.description || (a.hidden ? 'Steam keeps the description of this one secret.' : '')}</span>
          </>
        )}
      </div>
      {pct !== undefined && <span class={`ach-pct ${rarity}`}>{pct < 1 ? pct.toFixed(1) : Math.round(pct)}%</span>}
    </li>
  );
}

/** Add ?debug to the game page URL to see what Steam answered (no secrets in here). */
export function Diagnostics({ me }: { me: Async<MyGameStats> }) {
  if (!new URLSearchParams(location.search).has('debug') || me.status !== 'ok') return null;
  const { achievements: _a, ...rest } = me.data;
  return <pre class="diag">{JSON.stringify(rest, null, 2)}</pre>;
}

/** The order of what's left: most players have it (likely the nearest for you too), or rarest in the world first. */
function SortButton({ rare, set }: { rare: boolean; set: (r: boolean) => void }) {
  return (
    <button type="button" class="btn btn-ghost btn-sm games-sort ach-sort" onClick={() => set(!rare)} aria-label={`Sorted ${rare ? 'rarest' : 'most common'} first. Change sorting`}>
      <IconSort class="ic" /> {rare ? 'Rarest first' : 'Closest first'}
    </button>
  );
}

/** Signed out: this game's real achievements (four, most to least common), so the preview is true at a glance. */
function Preview({ appid }: { appid: number }) {
  const prev = useAsync(() => getAchievementsPreview(appid), [appid]);
  const p = prev.status === 'ok' && prev.data.sample.length ? prev.data : null;
  return (
    <SignInPreview small label="This game" text="Sign in to see which achievements you're still missing.">
      {prev.status === 'loading' || prev.status === 'idle' ? (
        <div class="pending">{[0, 1, 2, 3].map(() => <div class="skel" style={{ height: '48px' }} />)}</div>
      ) : p ? (
        <>
          <p class="panel-note">{p.total} achievements · a few of them, most common first</p>
          <ul class="ach-list">{p.sample.map((a) => <Row key={a.id} a={a} />)}</ul>
        </>
      ) : null}
    </SignInPreview>
  );
}

export function Achievements({ signedIn, me, appid }: { signedIn: boolean; me: Async<MyGameStats>; appid: number }) {
  const [rare, setRare] = useState(false);
  const missed = useMemo(() => {
    if (me.status !== 'ok') return [];
    // no known percentage: last either way
    const key = (a: MyAchievement) => a.globalPercent === undefined ? Infinity : rare ? a.globalPercent : -a.globalPercent;
    return me.data.achievements.filter((a) => !a.achieved).sort((x, y) => key(x) - key(y));
  }, [me, rare]);

  if (!signedIn) {
    return <Preview appid={appid} />;
  }
  if (me.status === 'loading' || me.status === 'idle') {
    return <div class="pending">{[0, 1, 2, 3, 4].map(() => <div class="skel" style={{ height: '48px' }} />)}</div>;
  }
  if (me.status === 'error') return <p class="panel-empty muted">{me.error}</p>;

  const d = me.data;
  if (d.achievementsState === 'private') {
    return (
      <div class="panel-empty">
        <p>Steam won't share your achievements because your <b>Game details</b> are private.</p>
        <a class="btn btn-ghost btn-sm" href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noopener">Open Steam privacy settings</a>
        <p class="muted small">Set “Game details” to Public, then reload this page in a few minutes.</p>
      </div>
    );
  }
  if (d.achievementsState === 'unavailable') {
    return (
      <div class="panel-empty">
        <p>Steam won't share your achievements for this game right now.</p>
        <p class="muted small">Your profile is public, so this is on Steam's side. Try again later.</p>
      </div>
    );
  }
  if (d.profileVisible && !d.owned && !d.familyOrBorrowed && d.achievementsEarned === 0 && d.achievementsTotal > 0) {
    return (
      <p class="panel-empty muted">
        This game isn't in your library and Steam shows no achievements or recent play from you. It has {d.achievementsTotal} achievements to go for.
      </p>
    );
  }
  if (d.achievementsState === 'nostats' || d.achievementsTotal === 0) return <p class="panel-empty muted">This game has no Steam achievements.</p>;
  if (missed.length === 0) return <p class="panel-empty"><IconTrophy class="ic" /> 100%. You've got every achievement.</p>;

  return (
    <>
      <div class="ach-head">
        <p class="panel-note">{missed.length} of {d.achievementsTotal} left</p>
        {missed.length > 1 && <SortButton rare={rare} set={setRare} />}
      </div>
      <ul class="ach-list">
        {missed.map((a) => (
          <Row key={a.id} a={a} />
        ))}
      </ul>
    </>
  );
}

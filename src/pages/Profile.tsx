import { useEffect, useState } from 'preact/hooks';
import { SteamButton } from '../components/SteamButton';
import { PrivateSample, SampleProfile } from './SampleProfile';
import { IconClock, IconPencil, IconPie, IconRefresh, IconShare, IconStar, IconSteam, IconTag, IconTrophy, IconUsers } from '../components/Icons';
import { FriendsPlaying, SiteFriends } from '../components/Friends';
import { PriceWatch } from '../components/Price';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { signOut, useAuth } from '../lib/auth';
import { ProfileEditor } from '../components/ProfileEditor';
import { Shelves } from '../components/Shelf';
import { useAsync, useTitle, formatPlaytime, timeAgo } from '../lib/useAsync';
import { getProfileStats, type GamingStats, type ProfileStats } from '../platform/steamClient';
import { SplitValue } from '../components/PlatSplit';
import { ShareStats } from '../components/ShareStats';
import { openFeedback } from '../components/Feedback';
import { IconShield, IconChat, IconGear, IconLogout, IconArrow, GuestAvatar } from '../components/Icons';

type OkStats = Extract<ProfileStats, { state: 'ok' }>;

type ShowcaseAch = { appid: number; game: string; name: string; icon: string; percent: number | null };

// made up, for the signed-out preview
export const EXAMPLE_STATS: GamingStats = {
  minutes: 74_880, minutesBy: { steam: 61_200, psn: 9_480, xbox: 4_200 }, games: 142, gamesBy: { steam: 118, psn: 16, xbox: 8 },
  achievements: 1_312, achievementsBy: { steam: 1_040, psn: 198, xbox: 74 }, perfect: 9, perfectBy: { steam: 7, psn: 2, xbox: 0 }, avgCompletion: 37,
};

const ONCE = 'A game played on more than one platform counts once, at its best.';

/** For the ⓘ popup of a big number that self-logged games changed: the verified number (nothing when unaffected). */
const unverified = (v: number | null | undefined, now: number | null, fmt: (n: number | null) => string) =>
  v === undefined || v === now ? undefined : <>Includes stats typed in by hand.<span class="sw-ver">Verified: <b>{fmt(v)}</b></span></>;
const pctText = (n: number | null) => (n === null ? '—' : `${Math.round(n)}%`);
/** Gaming stats showcase: the four big numbers, Steam + PlayStation + Xbox together (ⓘ: the split by platform). */
export function StatNumbers({ s, c }: { s: OkStats | null; c?: GamingStats }) {
  // an older server sends Steam only
  const g = c ?? (s ? { minutes: s.totalMinutes, minutesBy: { steam: s.totalMinutes, psn: 0, xbox: 0 }, avgCompletion: s.avgCompletion, achievements: s.achievementsEarned, achievementsBy: { steam: s.achievementsEarned, psn: 0, xbox: 0 }, perfect: s.perfectGames, perfectBy: { steam: s.perfectGames, psn: 0, xbox: 0 } } : null);
  if (!g) return null;
  return (
    <div class="stats-grid">
      <div class="big-stat"><SplitValue by={g.minutesBy} fmt={formatPlaytime} warn={unverified(c?.verified?.minutes, g.minutes, (n) => formatPlaytime(n ?? 0))}><b class="grad">{formatPlaytime(g.minutes)}</b></SplitValue><span><IconClock class="ic" /> total playtime</span></div>
      <div class="big-stat"><SplitValue by={{}} warn={unverified(c?.verified?.avgCompletion, g.avgCompletion, pctText)}><b>{pctText(g.avgCompletion)}</b></SplitValue><span><IconPie class="ic" /> avg completion</span></div>
      <div class="big-stat"><SplitValue by={g.achievementsBy} note={ONCE}><b>{g.achievements.toLocaleString()}</b></SplitValue><span><IconTrophy class="ic" /> achievements</span></div>
      <div class="big-stat"><SplitValue by={g.perfectBy} note={ONCE} more={c?.perfectNames ?? s?.games?.filter((x) => x.total > 0 && x.earned === x.total).map((x) => x.name)} warn={unverified(c?.verified?.perfect, g.perfect, (n) => String(n ?? 0))}><b>{g.perfect}</b></SplitValue><span><IconStar class="ic" /> perfect games</span></div>
    </div>
  );
}

/** Achievement showcase: the ones picked by hand, or else the rarest ones earned. */
export function AchievementList({ s, picked }: { s: OkStats; picked?: ShowcaseAch[] }) {
  const list: ShowcaseAch[] = picked?.length ? picked : s.rarest;
  if (!list.length) return null;
  return (
    <ul class="rare-list">
      {list.map((r) => (
        <li>
          {r.icon ? <img src={r.icon} alt="" width={40} height={40} loading="lazy" /> : <span class="ach-icon" />}
          <span class="rare-text">
            <span class="rare-name">{r.name}</span>
            <a class="rare-game" href={`/game/${r.appid}`}>{r.game}</a>
          </span>
          {r.percent !== null && <span class="ach-pct rare">{r.percent < 1 ? r.percent.toFixed(1) : Math.round(r.percent)}%</span>}
        </li>
      ))}
    </ul>
  );
}

/** Most played showcase. */
export function TopGames({ s }: { s: OkStats }) {
  if (!s.topGames.length) return null;
  return (
    <ol class="top-games">
      {s.topGames.map((g) => (
        <li><a href={`/game/${g.appid}`}>{g.name}</a><span class="muted">{formatPlaytime(g.minutes)}</span></li>
      ))}
    </ol>
  );
}

function StatsCard({ userId, name, avatar }: { userId: string; name: string; avatar: string }) {
  const [refreshTick, setRefreshTick] = useState(0);
  const stats = useAsync<ProfileStats & { combined?: GamingStats }>(() => getProfileStats(userId, refreshTick > 0), [userId, refreshTick]);
  const [sharing, setSharing] = useState(false);
  // the last stats this device saw show straight away; fresh ones replace them when they arrive (first load is slow)
  const memo = `samoilov:stats:${userId}`;
  const [last] = useState<(ProfileStats & { combined?: GamingStats }) | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(memo) ?? 'null');
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (stats.status === 'ok') try { localStorage.setItem(memo, JSON.stringify(stats.data)); } catch { /* full */ }
  }, [stats]);

  if ((stats.status === 'loading' || stats.status === 'idle') && !last) {
    return (
      <div class="stats-card card">
        <p class="muted small">Crunching your gaming stats… (the first time takes a few seconds)</p>
        <div class="stats-grid">{[0, 1, 2, 3].map(() => <div class="skel" style={{ height: '84px' }} />)}</div>
      </div>
    );
  }
  if (stats.status === 'error' && !last) return <div class="stats-card card"><p class="muted">{stats.error}</p></div>;
  const s = stats.status === 'ok' ? stats.data : last!;
  if (s.state === 'private' && !s.combined?.games) {
    return (
      <div class="stats-card card">
        <p>Steam won't share your games because your <b>Game details</b> are private.</p>
        <a class="btn btn-ghost btn-sm" href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noopener">Open Steam privacy settings</a>
      </div>
    );
  }


  return (
    <div class="stats-card card">
      <div class="stats-split">
        <StatNumbers s={s.state === 'ok' ? s : null} c={s.combined} />
        <div class="stats-side">
          {s.state === 'private' && <p class="note-pop">Steam keeps your games private (<a href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noopener">Game details</a>), so these are PlayStation and Xbox only.</p>}
          {s.state === 'ok' && s.rarest.length > 0 && (
            <>
              <h3 class="sub-head">Rarest achievements</h3>
              <AchievementList s={s} />
            </>
          )}
          <div class="profile-actions">
            {s.state === 'ok' && <button class="btn btn-primary btn-icon" onClick={() => setSharing(true)} aria-label="Share stats card" title="Share stats card"><IconShare class="ic" /></button>}
            {sharing && s.state === 'ok' && <ShareStats s={s} name={name} avatar={avatar} combined={s.combined} onClose={() => setSharing(false)} />}
            <button class="btn btn-ghost btn-icon" onClick={() => setRefreshTick((n) => n + 1)} aria-label="Refresh" title="Refresh"><IconRefresh class="ic" /></button>
            {s.state === 'ok' && <span class="has-tip info-tip">
              <button type="button" class="btn btn-ghost btn-icon" aria-label="About these numbers"><i class="tip-i" aria-hidden="true">i</i></button>
              <span role="tooltip" class="tip">
                {s.gamesPlayed} of {s.gamesOwned} owned Steam games played. Completion and rarity use your {s.sampledGames} most-played games with
                achievements. Updated {timeAgo(new Date(s.generatedAt).getTime() / 1000)}. Family Library games aren't included.
              </span>
            </span>}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Profile() {
  const { ready, session, profile } = useAuth();
  useTitle('Profile');
  // /profile?edit opens the editor straight away (from your public page)
  const [editing, setEditing] = useState(() => typeof location !== 'undefined' && new URLSearchParams(location.search).has('edit'));
  const [explore, setExplore] = useState(false);
  if (!ready) return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  if (!session) {
    if (explore) return <SampleProfile onBack={() => setExplore(false)} />;
    // the example profile, blurred, behind the pitch: the whole page you'd get, not just numbers
    return (
      <div class="signin-hero">
        <div class="wrap profile-page signin-bg" aria-hidden="true" inert><PrivateSample /></div>
        <div class="signin-card card">
          <GuestAvatar class="signin-avatar" size={72} />
          <h1>Your profile</h1>
          <p>Every game from Steam, PlayStation and Xbox on one shelf, with your playtime, completion and achievements. Plus your wishlist, friends online and price alerts.</p>
          <button type="button" class="btn btn-primary signin-explore" onClick={() => (setExplore(true), scrollTo({ top: 0 }))}>Explore an example profile <IconArrow class="ic" /></button>
          <span class="signin-or">or</span>
          <SteamButton />
        </div>
      </div>
    );
  }
  const userId = session.user.id;
  const name = profile?.persona_name || 'Steam user';
  return (
    <div class="wrap profile-page">
      <div class="profile-card card">
        {profile?.avatar_url ? <img class="avatar avatar-lg" src={profile.avatar_url} alt="" width={96} height={96} /> : <span class="avatar avatar-lg" />}
        <div class="profile-id">
          <p class="eyebrow">Signed in through Steam</p>
          <h1>{name}</h1>
          <div class="stat-row-inline">
            <span class="pill">SteamID {profile?.steamid ?? '…'}</span>
            {profile && (
              <span class={`pill ${profile.public_profile ? 'pill-good' : 'pill-warn'}`}>
                {profile.public_profile ? 'Public profile' : 'Private profile'}
              </span>
            )}
          </div>
        </div>
        <div class="me-actions">
          {/* one button: your page, where the pencil opens the editor too */}
          {profile && (
            <a class="btn btn-primary btn-sm me-page" href={`/u/${profile.handle || profile.steamid}`}>
              <IconPencil class="ic" /><span class="me-sep" aria-hidden="true" />{profile.public_page === false ? 'Your page (private)' : 'Your public profile'}
            </a>
          )}
          <nav class="me-links" aria-label="Account">
            {profile?.profile_url && <a class="me-link has-tip" href={profile.profile_url} target="_blank" rel="noopener" aria-label="Steam profile"><IconSteam class="ic" /><span class="tip" role="tooltip">Steam profile</span></a>}
            {(profile?.role === 'mod' || profile?.role === 'owner') && <a class="me-link has-tip" href="/staff" aria-label="Staff panel"><IconShield class="ic" /><span class="tip" role="tooltip">Staff panel</span></a>}
            <button class="me-link has-tip" onClick={() => openFeedback()} aria-label="Feedback"><IconChat class="ic" /><span class="tip" role="tooltip">Feedback</span></button>
            <a class="me-link has-tip" href="/settings" aria-label="Settings"><IconGear class="ic" /><span class="tip" role="tooltip">Settings</span></a>
            <button class="me-link me-signout has-tip" onClick={() => signOut()} aria-label="Sign out"><IconLogout class="ic" /><span class="tip" role="tooltip">Sign out</span></button>
          </nav>
        </div>
      </div>

      {editing && profile && <ProfileEditor me={profile} userId={userId} onClose={() => setEditing(false)} />}

      <Shelves userId={userId} />

      <section class="profile-section">
        <h2 class="section-title"><IconPie class="ic" /> Gaming stats</h2>
        <StatsCard userId={userId} name={name} avatar={profile?.avatar_url ?? ''} />
      </section>

      <section class="profile-section">
        <h2 class="section-title"><IconUsers class="ic" /> Friends on samoilov</h2>
        <div class="card pad"><SiteFriends userId={userId} /></div>
      </section>

      <section class="profile-section">
        <h2 class="section-title"><IconUsers class="ic" /> Friends playing now</h2>
        <div class="card pad"><FriendsPlaying userId={userId} /></div>
      </section>

      <section class="profile-section">
        <h2 class="section-title"><IconTag class="ic" /> Price watch</h2>
        <div class="card pad">
          <PriceWatch userId={userId} />
          <p class="muted small price-note">
            Deals from <a href="https://www.cheapshark.com" target="_blank" rel="noopener">CheapShark</a> (in US dollars, checked hourly); other currencies are converted with daily rates from <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Exchange Rate API</a>. Show prices in <CurrencyPicker />
          </p>
        </div>
      </section>
    </div>
  );
}

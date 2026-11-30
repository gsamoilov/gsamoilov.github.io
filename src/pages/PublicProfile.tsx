import { useEffect, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { IconTrophy, IconUser, IconPlay } from '../components/Icons';
import { Poster } from '../components/Poster';
import { StatsBody } from './Profile';
import { useAuth } from '../lib/auth';
import { previewTheme } from '../lib/theme';
import { formatPlaytime, useAsync, useTitle } from '../lib/useAsync';
import { getPublicProfile } from '../platform/steamClient';
import { badgeInfo } from '../lib/badges';
import { Shelves } from '../components/Shelf';
import { ModPanel } from '../components/ModPanel';

/** samoilov.org/u/<steamid>: someone's public page, shown in the theme they picked. */
export function PublicProfilePage() {
  const { params } = useRoute();
  const steamid = params.steamid ?? ''; // a SteamID or a custom link name
  const { profile: me } = useAuth();
  const [tick, setTick] = useState(0); // reload after a moderation action
  const r = useAsync(() => getPublicProfile(steamid), [steamid, tick]);
  const p = r.status === 'ok' ? r.data : null;
  useTitle(p ? `${p.name}` : 'Profile');

  // show their theme while you're here; yours comes back when you leave
  useEffect(() => {
    if (p?.theme) previewTheme(p.theme);
  }, [p?.theme]);
  useEffect(() => () => previewTheme(null), []);
  // visiting by SteamID when they have a custom link: show the nicer address
  useEffect(() => {
    if (p?.handle && steamid !== p.handle) history.replaceState(null, '', `/u/${p.handle}`);
  }, [p?.handle]);

  if (r.status === 'loading' || r.status === 'idle') {
    return (
      <div class="wrap profile-page">
        <div class="profile-card card"><span class="avatar avatar-lg skel" /><div class="skel" style={{ height: '48px', width: '40%' }} /></div>
      </div>
    );
  }
  if (r.status === 'error' || !p) {
    return (
      <div class="wrap empty-page">
        <span class="empty-ic"><IconUser /></span>
        <h1>Profile not found</h1>
        <p class="muted">{r.status === 'error' ? r.error : ''} Either this person hasn't signed in to samoilov, or they keep their page private.</p>
      </div>
    );
  }
  const mine = me?.steamid === p.steamid;
  const playedLately = p.recent.length + p.consoleRecent.length > 0;
  return (
    <div class="wrap profile-page public-page">
      <div class="profile-card card">
        {p.avatar ? <img class="avatar avatar-lg" src={p.avatar} alt="" width={96} height={96} /> : <span class="avatar avatar-lg" />}
        <div class="profile-id">
          <p class="eyebrow">samoilov.org/u/{p.handle || p.steamid}</p>
          <h1>{p.name}</h1>
          <div class="stat-row-inline">
            {p.consoles.map((c) => (
              <span class={`pill ${c.verified ? '' : 'pill-warn'}`} title={c.verified ? undefined : 'Linked by gamertag, without proof'}>
                {c.platform === 'psn' ? 'PlayStation' : 'Xbox'}: {c.handle}{c.verified ? '' : ' (unverified)'}
              </span>
            ))}
          </div>
        </div>
        <div class="profile-actions">
          {p.profileUrl && <a class="btn btn-ghost btn-sm" href={p.profileUrl} target="_blank" rel="noopener">Steam profile</a>}
          {mine && <a class="btn btn-primary btn-sm" href="/profile?edit">Edit profile</a>}
        </div>
      </div>

      {(me?.role === 'mod' || me?.role === 'owner') && !mine && <ModPanel p={p} myRole={me.role} onChanged={() => setTick((n) => n + 1)} />}

      {p.bio && <div class="card pad bio">{p.bio}</div>}

      {p.badges.length > 0 && (
        <ul class="badge-row" aria-label="Badges">
          {p.badges.map((id) => {
            const b = badgeInfo(id);
            return b ? <li class={`badge ${id === 'owner' || id === 'mod' ? 'badge-staff' : ''}`} title={b.how}><span class="badge-ic" aria-hidden="true">{b.icon}</span>{b.name}</li> : null;
          })}
        </ul>
      )}

      {p.favorites.length > 0 && (
        <section class="profile-section">
          <h2 class="section-title"><IconTrophy class="ic" /> Favorite games</h2>
          <div class="poster-grid recent-grid">
            {p.favorites.map((f) => (
              <div class="hit-card">
                <Poster appid={f.platform === 'steam' ? Number(f.id) : 0} src={f.platform === 'steam' ? undefined : f.cover} name={f.name} href={f.platform === 'steam' ? `/game/${f.id}` : `/g/${f.id}`} />
              </div>
            ))}
          </div>
        </section>
      )}

      {playedLately && (
        <section class="profile-section">
          <h2 class="section-title"><IconPlay class="ic" /> Playing lately</h2>
          <div class="poster-grid recent-grid">
            {p.recent.map((g) => (
              <div class="hit-card">
                <Poster appid={g.appid} name={g.name} href={`/game/${g.appid}`} />
                <span class="hit-meta">PC · {formatPlaytime(g.minutes2Weeks)} in the last 2 weeks</span>
              </div>
            ))}
            {p.consoleRecent.map((g) => (
              <div class="hit-card">
                <Poster appid={0} src={g.image} name={g.name} href={`/search?q=${encodeURIComponent(g.name)}`} />
                <span class="hit-meta">{g.device}{g.minutes ? ` · ${formatPlaytime(g.minutes)} total` : ''}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Shelves publicId={p.handle || p.steamid} />

      <section class="profile-section">
        <h2 class="section-title"><IconTrophy class="ic" /> Steam stats</h2>
        {p.stats?.state === 'ok' ? (
          <div class="stats-card card"><StatsBody s={p.stats} showcase={p.showcaseMode === 'showcase' && p.showcase.length ? p.showcase : undefined} /></div>
        ) : (
          <div class="card pad"><p class="muted">{p.name}'s Steam game details are private, so there are no stats to show.</p></div>
        )}
      </section>
    </div>
  );
}

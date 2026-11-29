import { useEffect } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { IconTrophy, IconUser, IconPlay } from '../components/Icons';
import { Poster } from '../components/Poster';
import { StatsBody } from './Profile';
import { useAuth } from '../lib/auth';
import { previewTheme } from '../lib/theme';
import { formatPlaytime, useAsync, useTitle } from '../lib/useAsync';
import { getPublicProfile } from '../platform/steamClient';

/** samoilov.org/u/<steamid>: someone's public page, shown in the theme they picked. */
export function PublicProfilePage() {
  const { params } = useRoute();
  const steamid = params.steamid ?? '';
  const { profile: me } = useAuth();
  const r = useAsync(() => getPublicProfile(steamid), [steamid]);
  const p = r.status === 'ok' ? r.data : null;
  useTitle(p ? `${p.name}` : 'Profile');

  // show their theme while you're here; yours comes back when you leave
  useEffect(() => {
    if (p?.theme) previewTheme(p.theme);
  }, [p?.theme]);
  useEffect(() => () => previewTheme(null), []);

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
  const mine = me?.steamid === steamid;
  return (
    <div class="wrap profile-page public-page">
      <div class="profile-card card">
        {p.avatar ? <img class="avatar avatar-lg" src={p.avatar} alt="" width={96} height={96} /> : <span class="avatar avatar-lg" />}
        <div class="profile-id">
          <p class="eyebrow">On samoilov.org</p>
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
          {mine && <a class="btn btn-primary btn-sm" href="/profile#page-settings">Edit your page</a>}
        </div>
      </div>

      {p.recent.length > 0 && (
        <section class="profile-section">
          <h2 class="section-title"><IconPlay class="ic" /> Playing lately</h2>
          <div class="poster-grid recent-grid">
            {p.recent.map((g) => (
              <div class="hit-card">
                <Poster appid={g.appid} name={g.name} href={`/game/${g.appid}`} />
                <span class="hit-meta">{formatPlaytime(g.minutes2Weeks)} in the last 2 weeks</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section class="profile-section">
        <h2 class="section-title"><IconTrophy class="ic" /> Steam stats</h2>
        {p.stats?.state === 'ok' ? (
          <div class="stats-card card"><StatsBody s={p.stats} /></div>
        ) : (
          <div class="card pad"><p class="muted">{p.name}'s Steam game details are private, so there are no stats to show.</p></div>
        )}
      </section>
    </div>
  );
}

import { formatBio } from '../lib/bioFormat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { IconClock, IconTrophy, IconHeart, IconPie, IconUser, IconPlay, IconWarn, IconSteam, IconPencil } from '../components/Icons';
import { SelfMark } from '../components/LogGame';
import { PlatformIcon } from '../components/PlatformBadges';
import { Capsule } from '../components/Poster';
import { AchievementList, StatNumbers, TopGames } from './Profile';
import { readLayout, type ShowcaseId } from '../lib/profileLayout';
import { useAuth } from '../lib/auth';
import { ProfileEditor } from '../components/ProfileEditor';
import { previewTheme } from '../lib/theme';
import { useAsync, useTitle } from '../lib/useAsync';
import { callSteam, getPublicProfile, nameHref, type FavStats, type PublicProfile } from '../platform/steamClient';
import { SplitValue } from '../components/PlatSplit';
import { formatPlaytime, timeAgo } from '../lib/useAsync';
import { badgeInfo, BADGES, SECRET_BADGE_IDS, SECRET_HINTS, isSecretBadge, type BadgeInfo } from '../lib/badges';
import { Shelves, PlatMark, PlayTime } from '../components/Shelf';
import { ModPanel } from '../components/ModPanel';
import { BadgeIcon, SYMBOLS, SymbolSvg } from '../components/BadgeIcon';

/** Crown (owner) or shield (moderator) next to someone's name, with a label on hover/focus. */
function StaffMark({ role }: { role: 'owner' | 'mod' }) {
  const label = role === 'owner' ? 'Owner' : 'Moderator';
  return (
    <span class={`staff-mark ${role}`} tabIndex={0} aria-label={label} data-tip={label}>
      {role === 'owner' ? (
        // a drawn crown: gold outline with a soft fill, a band across the base, three jewels on the points
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.2 17.2 3 8.4l5.1 4.1L12 5.6l3.9 6.9 5.1-4.1-1.2 8.8z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M4.6 19.6h14.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          <circle cx="12" cy="4.4" r="1.5" fill="currentColor" /><circle cx="2.9" cy="7.6" r="1.25" fill="currentColor" /><circle cx="21.1" cy="7.6" r="1.25" fill="currentColor" />
          <circle cx="12" cy="13.6" r="1.3" fill="currentColor" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5l8-3z" fill="currentColor" /><path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="var(--bg)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      )}
    </span>
  );
}

type Locked = { id: string; secret: true } | (BadgeInfo & { secret?: false });

/** Keeps a badge's tooltip inside the window (it's centred over the badge, which can sit at either edge). */
function fitTip(e: Event) {
  const tip = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.badge-tip');
  if (!tip) return;
  tip.style.setProperty('--dx', '0px');
  const r = tip.getBoundingClientRect(), pad = 8;
  const dx = Math.max(pad - r.left, 0) + Math.min(innerWidth - pad - r.right, 0);
  tip.style.setProperty('--dx', `${Math.round(dx)}px`);
}

/** One badge chip, with what it is and how to get it on hover, keyboard focus or tap. */
function Badge({ id = '', icon, name, tip, locked, secret, onClick }: { id?: string; icon: string; name?: string; tip: preact.ComponentChildren; locked?: boolean; secret?: boolean; onClick?: () => void }) {
  return (
    <li
      class={`ach-badge${locked ? ' ach-locked' : ''}${secret ? ' ach-secret' : ''}${onClick ? ' ach-peekable' : ''}`}
      tabIndex={0}
      onPointerEnter={fitTip}
      onFocus={fitTip}
      onClick={onClick}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onClick()) : undefined}
      role={onClick ? 'button' : undefined}
    >
      <span class="badge-ic" aria-hidden="true"><BadgeIcon id={id} fallback={icon} /></span>
      {name ? <span class="badge-name">{name}</span> : <span class="ach-blur" aria-hidden="true" />}
      <span class="badge-tip" role="tooltip">{tip}</span>
    </li>
  );
}

/**
 * Earned badges in a small box: the first few, then "Show all". On your own page, "Show all" is the whole
 * collection: badges you haven't got yet are greyed out, and secret ones are a blurred "?" with no text at all
 * (their names aren't in the site's code either; the server only sends them once earned). Staff can click a
 * secret one to peek at it: that asks the server, and the answer is only kept on this page.
 */
function BadgeBox({ ids, secrets, mine, staff }: { ids: string[]; secrets: BadgeInfo[]; mine: boolean; staff: boolean }) {
  const [open, setOpen] = useState(false);
  const [peeked, setPeeked] = useState<Record<string, BadgeInfo> | null>(null);
  const [peekErr, setPeekErr] = useState('');
  const info = (id: string) => secrets.find((s) => s.id === id) ?? badgeInfo(id);
  const list = ids.map((id) => info(id) ?? (isSecretBadge(id) ? { id, name: SECRET_HINTS[id].name, how: '', icon: '?' } : undefined)).filter((b): b is BadgeInfo => !!b);
  /** A secret badge shown blurred: hovering it clears the blur and gives its name and hint (staff can click for the rest). */
  const hinted = (id: string, notYet: boolean) => {
    const p = peeked?.[id], s = SECRET_HINTS[id];
    return (
      <Badge
        locked={notYet}
        secret={!p}
        id={id}
        icon="?"
        name={s.name}
        onClick={staff && !p ? peek : undefined}
        tip={<><b>{s.name} {p && <span class="badge-tip-tag">staff peek</span>}</b>{p ? p.how : <span class="muted">{notYet ? 'Secret. Not found yet.' : 'Secret. Find it yourself to see how.'}{staff && ' Click to peek.'}</span>}<small class="badge-hint">{s.hint}</small></>}
      />
    );
  };
  const locked: Locked[] = mine
    ? [
        ...BADGES.filter((b) => b.id !== 'owner' && b.id !== 'mod' && !ids.includes(b.id)),
        ...SECRET_BADGE_IDS.filter((id) => !ids.includes(id)).map((id) => ({ id, secret: true as const })),
      ]
    : [];
  const box = useRef<HTMLElement>(null);
  const [cells, setCells] = useState(16);
  useLayoutEffect(() => {
    const sec = box.current, ul = sec?.querySelector('ul');
    if (!sec || !ul) return;
    const bio = sec.parentElement?.querySelector<HTMLElement>('.bio-box');
    const TILE = 38, GAP = 8;
    const fit = () => {
      const cols = Math.max(1, Math.floor((ul.clientWidth + GAP) / (TILE + GAP)));
      let rows = 2;
      const s = sec.getBoundingClientRect();
      const b = bio?.getBoundingClientRect();
      if (bio && b && Math.abs(b.top - s.top) < 2) {
        // side by side: as many rows as fit in the bio's own height (its text, not the stretched box)
        const last = bio.lastElementChild!.getBoundingClientRect();
        const natural = last.bottom - b.top + parseFloat(getComputedStyle(bio).paddingBottom);
        const avail = natural - (ul.getBoundingClientRect().top - s.top) - parseFloat(getComputedStyle(sec).paddingBottom);
        rows = Math.max(1, Math.floor((avail + GAP) / (TILE + GAP)));
      }
      setCells(cols * rows);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(sec);
    if (bio) ro.observe(bio);
    return () => ro.disconnect();
  }, []);
  if (!list.length && !locked.length) return null;
  const peek = async () => {
    if (peeked) return;
    try {
      const all = await callSteam<BadgeInfo[]>('staff-secret-badges');
      setPeeked(Object.fromEntries(all.map((b) => [b.id, b])));
    } catch (e) {
      setPeekErr(e instanceof Error ? e.message : 'Couldn’t load them.');
    }
  };
  const total = list.length + locked.length;
  const all = mine ? total : list.length;
  // closed, the tiles fill whole rows (a rectangle, the last cell "+N"); the row count follows the bio beside it
  const room = all > cells ? cells - 1 : cells;
  const shown = open ? list : list.slice(0, room);
  const more = all > shown.length;
  return (
    <section class="card pad badge-box" ref={box}>
      <h2 class="bio-title">Site achievements <span class="badge-count">{mine ? `${list.length}/${total}` : list.length}</span></h2>
      <ul class="badge-row">
        {shown.map((b) => {
          const hint = SECRET_HINTS[b.id]?.hint;
          // a secret badge the viewer hasn't earned: blurred, name and hint only (how stays a secret)
          if (hint && !b.how) return hinted(b.id, false);
          return <Badge id={b.id} icon={b.icon} name={b.name} tip={<><b>{b.name}</b>{b.how}{hint && <small class="badge-hint">{hint}</small>}</>} />;
        })}
        {open && locked.map((b) => (b.secret ? hinted(b.id, true) : <Badge locked id={b.id} icon={b.icon} name={b.name} tip={<><b>{b.name}</b><span><span class="muted">Not yet:</span> {b.how}</span></>} />))}
        {(more || open) && (
          <li><button class="ach-more" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Show fewer' : `Show all ${all}`}>
            {open ? '−' : `+${all - shown.length}`}
          </button></li>
        )}
      </ul>
      {peekErr && <p class="muted small">{peekErr}</p>}
    </section>
  );
}

/** A favourite's numbers: playtime on every platform together, and achievements (each counted once, at the best
 *  platform); ⓘ splits them by platform. */
function FavLine({ s, mine }: { s: FavStats; mine?: boolean }) {
  if (s.self) {
    const prog = s.self.got !== null && s.self.total ? `${s.self.got}/${s.self.total}` : s.self.pct !== null ? `${Math.round(s.self.pct)}%` : null;
    return (
      <span class="fav-line">
        {!!s.self.minutes && <span class="play-time"><IconClock class="ic" /><b>{formatPlaytime(s.self.minutes)}</b></span>}
        {prog && <span class="fav-ach"><IconTrophy class="ic" /><b>{prog}</b></span>}
        <SelfMark mine={mine} />
      </span>
    );
  }
  const mins = Object.values(s.minutes).reduce((a, b) => a + (b ?? 0), 0);
  const ach = Object.values(s.ach);
  const best = ach.reduce<{ earned: number; total: number } | null>((b, a) => (!a ? b : !b || a.earned / a.total > b.earned / b.total ? a : b), null);
  if (!mins && !best) return null;
  return (
    <span class="fav-line">
      {mins > 0 && <SplitValue by={s.minutes} fmt={formatPlaytime} class="play-time"><IconClock class="ic" /><b>{formatPlaytime(mins)}</b></SplitValue>}
      {best && (
        <SplitValue by={Object.fromEntries(Object.entries(s.ach).map(([k, a]) => [k, a && `${a.earned}/${a.total}`]))} note={ach.length > 1 ? 'Counted once, on the platform where you have the most.' : undefined} class="fav-ach">
          <IconTrophy class="ic" /><b>{best.earned}</b><small>/{best.total}</small>
        </SplitValue>
      )}
    </span>
  );
}

/** The bio with its owner's custom emojis: ":name:" becomes the little picture (unknown names stay as text). */
export function withEmojis(text: string, emojis: { n: string; d: string }[]) {
  const by = new Map(emojis.map((e) => [e.n, e.d]));
  return text.split(/(:[a-z0-9_]{2,20}:)/g).map((part) => {
    if (!/^:[a-z0-9_]+:$/.test(part)) return part;
    const n = part.slice(1, -1);
    const src = by.get(n); // their own emoji wins over a site symbol with the same name
    if (src) return <img class="bio-emoji" src={src} alt={part} title={part} width={22} height={22} />;
    const d = SYMBOLS[n];
    return d ? <span class="bio-emoji bio-symbol" title={part} role="img" aria-label={n}><SymbolSvg d={d} /></span> : part;
  });
}

/** One showcase on a public page (the owner picks which, and their order: Edit profile → Showcases). */
export function Showcase({ id, p, mine, staff, privateNote, withBadges }: { id: ShowcaseId; p: PublicProfile; mine: boolean; staff: boolean; privateNote: boolean; withBadges: boolean }) {
  const { session } = useAuth();
  const stats = p.stats?.state === 'ok' ? p.stats : null;
  const statsSection = (title: preact.ComponentChildren, body: preact.ComponentChildren) => {
    if (!stats) {
      // said once, in place of the first stats-type showcase
      if (!privateNote) return null;
      return (
        <section class="profile-section">
          <h2 class="section-title"><IconPie class="ic" /> Gaming stats</h2>
          <div class="card pad"><p class="muted">{p.name}'s Steam game details are private, so there are no stats to show.</p></div>
        </section>
      );
    }
    return (
      <section class="profile-section">
        <h2 class="section-title">{title}</h2>
        <div class="stats-card card">{body}</div>
      </section>
    );
  };
  switch (id) {
    case 'bio': {
      // the bio and (if the owner shows them) the site badges: two boxes side by side, headings level
      const ids = p.badges.filter((b) => b !== 'owner' && b !== 'mod');
      const badges = withBadges && (mine || ids.length > 0);
      if (!p.bio && !badges) return null;
      return (
        <div class="bio-row">
          {p.bio && (
            <section class="card pad bio-box">
              <h2 class="bio-title">{p.bioTitle || 'About me'}</h2>
              <p class="bio-text">{formatBio(p.bio, (t) => withEmojis(t, p.emojis ?? []))}</p>
            </section>
          )}
          {badges && <BadgeBox ids={ids} secrets={p.secretBadges ?? []} mine={mine} staff={staff} />}
        </div>
      );
    }
    case 'badges':
      return null; // shown inside the bio box
    case 'favorites':
      return p.favorites.length > 0 ? (
        <section class="profile-section">
          <h2 class="section-title"><IconHeart class="ic" /> Favorite games</h2>
          <div class="capsule-grid" style={{ '--n': Math.min(Math.max(p.favorites.length, 3), 5) }}>
            {p.favorites.map((f) => (
              <Capsule appid={f.platform === 'steam' ? Number(f.id) : 0} src={f.platform === 'steam' ? undefined : f.cover} name={f.name} href={f.platform === 'steam' ? `/game/${f.id}` : `/g/${f.id}`}>
                {f.stats && <FavLine s={f.stats} mine={mine} />}
              </Capsule>
            ))}
          </div>
        </section>
      ) : null;
    case 'recent': {
      // Steam and console games together, the most recently played first
      const list = [
        ...p.recent.map((g) => ({ at: g.lastPlayed ?? '', el: (
          <Capsule appid={g.appid} name={g.name} href={`/game/${g.appid}`} badge={<PlatMark platform="steam" />}>
            <PlayTime minutes={g.minutes2Weeks} note="2 wks" />
          </Capsule>
        ) })),
        ...p.consoleRecent.map((g) => ({ at: g.lastPlayed, el: (
          <Capsule appid={0} src={g.image} name={g.name} href={nameHref(g.name)} badge={<PlatMark platform={g.platform} />} corner={g.lastPlayed && <span class="cap-chips"><span class="cap-chip" aria-label="Last played"><IconClock class="ic" />{timeAgo(new Date(g.lastPlayed).getTime() / 1000)}</span></span>}>
            <PlayTime minutes={g.minutes} note="total" />
          </Capsule>
        ) })),
      ].sort((a, b) => b.at.localeCompare(a.at));
      return list.length > 0 ? (
        <section class="profile-section">
          <h2 class="section-title"><IconPlay class="ic" /> Playing lately</h2>
          {/* fewer than a full row: they stretch to fill it (a lone game still only half, or it gets huge) */}
          <div class="capsule-grid" style={{ '--n': Math.min(Math.max(list.length, 2), 5) }}>{list.map((x) => x.el)}</div>
        </section>
      ) : null;
    }
    case 'played':
      return <Shelves publicId={p.handle || p.steamid} userId={mine ? session?.user.id : undefined} part="played" />;
    case 'wishlist':
      return <Shelves publicId={p.handle || p.steamid} userId={mine ? session?.user.id : undefined} part="quest" />;
    case 'stats':
      // with Steam private, still show what PlayStation / Xbox add up to
      if (!stats && p.combined?.games)
        return (
          <section class="profile-section">
            <h2 class="section-title"><IconPie class="ic" /> Gaming stats</h2>
            <div class="stats-card card"><StatNumbers s={null} c={p.combined} /></div>
          </section>
        );
      return statsSection(<><IconPie class="ic" /> Gaming stats</>, stats && <StatNumbers s={stats} c={p.combined} />);
    case 'achievements': {
      const picked = p.showcaseMode === 'showcase' && p.showcase.length ? p.showcase : undefined;
      if (stats && !picked && !stats.rarest.length) return null;
      // picked by hand on the left, the rarest ones earned on the right (just the rarest when nothing's picked)
      return statsSection(<><IconTrophy class="ic" /> {picked ? 'Achievements' : 'Rarest achievements'}</>, stats && (picked ? (
        <div class="ach-split">
          <div><h3 class="sub-head">Showcase</h3><AchievementList s={stats} picked={picked} /></div>
          {stats.rarest.length > 0 && <div><h3 class="sub-head">Rarest</h3><AchievementList s={stats} /></div>}
        </div>
      ) : <AchievementList s={stats} />));
    }
    case 'top':
      if (stats && !stats.topGames.length) return null;
      return statsSection(<><IconClock class="ic" /> Most played</>, stats && <TopGames s={stats} />);
  }
}

/** samoilov.org/u/<steamid>: someone's public page, shown in the theme they picked. */
export function PublicProfilePage() {
  const { params } = useRoute();
  const steamid = params.steamid ?? ''; // a SteamID or a custom link name
  const { profile: me, session } = useAuth();
  const [tick, setTick] = useState(0); // reload after a moderation action or your own edit
  const [editing, setEditing] = useState(false);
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
  const layout = readLayout(p.layout);
  // with private Steam details, the stats showcases collapse into one note where the first of them was
  const firstStats = p.stats?.state === 'ok' ? null : layout.find((id) => id === 'stats' || id === 'achievements' || id === 'top');
  return (
    <div class="wrap profile-page public-page">
      <div class="profile-card card">
        {p.avatar ? <img class="avatar avatar-lg" src={p.avatar} alt="" width={96} height={96} /> : <span class="avatar avatar-lg" />}
        <div class="profile-id">
          <p class="eyebrow">samoilov.org/u/{p.handle || p.steamid}</p>
          <h1 class="pp-name">
            {p.name}
            {(p.role === 'owner' || p.role === 'mod') && <StaffMark role={p.role} />}
          </h1>
          {p.consoles.length > 0 && <div class="pp-consoles">
            {p.consoles.map((c) => (
              <span class="pp-con" title={c.platform === 'psn' ? 'PlayStation' : 'Xbox'}>
                <PlatformIcon family={c.platform === 'psn' ? 'playstation' : 'xbox'} />
                {c.handle}
                {!c.verified && (
                  <span class="has-tip pp-unverified">
                    <button type="button" aria-label="Unverified"><IconWarn class="ic" /></button>
                    <span role="tooltip" class="tip">Unverified: {p.name} typed this gamertag in, but it wasn't confirmed with a code, so it might not be theirs.</span>
                  </span>
                )}
              </span>
            ))}
          </div>}
        </div>
        <div class="pp-actions">
          {p.profileUrl && <a class="btn btn-ghost btn-icon" href={p.profileUrl} target="_blank" rel="noopener" aria-label="Steam profile" title="Steam profile"><IconSteam /></a>}
          {mine && <button class="btn btn-primary btn-icon" onClick={() => setEditing(true)} aria-label="Edit profile" title="Edit profile"><IconPencil class="ic" /></button>}
        </div>
      </div>
      {editing && mine && me && session && <ProfileEditor me={me} userId={session.user.id} onClose={() => setEditing(false)} onSaved={() => setTick((n) => n + 1)} />}

      {(me?.role === 'mod' || me?.role === 'owner') && !mine && <ModPanel p={p} myRole={me.role} onChanged={() => setTick((n) => n + 1)} />}

      {layout.map((id) => {
        return <Showcase id={id} p={p} mine={!!mine} staff={me?.role === 'mod' || me?.role === 'owner'} privateNote={id === firstStats} withBadges={layout.includes('badges')} />;
      })}
    </div>
  );
}

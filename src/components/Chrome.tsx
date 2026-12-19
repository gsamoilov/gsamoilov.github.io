import { useLocation } from 'preact-iso';
import { IconFlame, IconHome, IconPlay, IconTrend, IconUser } from './Icons';
import { SteamButton } from './SteamButton';
import { useAuth } from '../lib/auth';
import { ThemeSwitcher } from './ThemeSwitcher';
import { useTheme } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';
import { GameSearch } from './GameSearch';
import { IconSearch } from './Icons';
import { useState } from 'preact/hooks';
import { openFeedback } from './Feedback';
import { GuestAvatar, IconChat, IconGear, IconHeart, IconShield } from './Icons';

const NAV = [
  { href: '/', label: 'Home', Icon: IconHome, match: (p: string) => p === '/' },
  { href: '/trending', label: 'Trending', hint: 'Climbing Steam’s charts this week', Icon: IconTrend, match: (p: string) => p === '/trending' },
  { href: '/popular', label: 'Popular', hint: 'Most played on Steam this week', Icon: IconFlame, match: (p: string) => p === '/popular' },
  { href: '/playing', label: 'Playing', hint: 'Games you’re playing, one tap from their companion', Icon: IconPlay, match: (p: string) => p.endsWith('/play') || p === '/playing' },
  { href: '/profile', label: 'Profile', Icon: IconUser, match: (p: string) => p.startsWith('/profile') },
  { href: '/settings', label: 'Settings', Icon: IconGear, match: (p: string) => p === '/settings' },
];

export function TopNav() {
  const { path } = useLocation();
  const theme = useTheme();
  return (
    <>
    <header class={`topnav ${path.startsWith('/profile') || path.startsWith('/u/') ? 'wide' : ''}`}>
      <div class="wrap">
        <a class="brand" href="/">
          <span class="brand-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(theme) }} />
          <span>samoilov<small>.org</small></span>
        </a>
        <nav class="links" aria-label="Main">
          {/* symbols only, each named for screen readers by its word; the tooltip shows the word (and what it is).
              Profile is the avatar at the end of the bar, so it isn't here twice */}
          {NAV.filter((n) => n.href !== '/profile').map((n) => (
            // a click hides the name until the pointer leaves (it would hang over the page you just opened)
            <span class="has-tip nav-tip" onClick={(e) => (e.currentTarget as HTMLElement).classList.add('tip-off')} onMouseLeave={(e) => (e.currentTarget as HTMLElement).classList.remove('tip-off')}>
              <a href={n.href} aria-label={n.label} aria-describedby={'hint' in n ? `nav-tip-${n.label}` : undefined} aria-current={n.match(path) ? 'page' : undefined}>
                <n.Icon class="nav-ic" />
              </a>
              <span class="tip" role="tooltip">
                <b aria-hidden="true">{n.label}</b>
                {'hint' in n && <span class="nav-hint" id={`nav-tip-${n.label}`}>{n.hint}</span>}
              </span>
            </span>
          ))}
        </nav>
        <div class="spacer" />
        <NavSearch />
        <ThemeSwitcher nudge={path === '/'} />
        <AccountChip />
      </div>
    </header>
    <div class="nav-fade" aria-hidden="true" />
    </>
  );
}

/** Search in the top bar: a box on desktop, an icon that opens a full-width search on phones. */
function NavSearch() {
  const [open, setOpen] = useState(false);
  const { path } = useLocation();
  if (path.startsWith('/search')) return null;
  return (
    <div class={`nav-search ${open ? 'open' : ''}`}>
      <button class="nav-search-btn" aria-label="Search games" aria-expanded={open} onClick={() => setOpen(!open)}>
        <IconSearch />
      </button>
      <div class="nav-search-box">
        <GameSearch id="nav-q" compact autoFocus={open} onPick={() => setOpen(false)} />
      </div>
    </div>
  );
}

function AccountChip() {
  const { ready, session, profile } = useAuth();
  if (!ready) return <span class="avatar skel" aria-hidden="true" />;
  // visitors get both: sign in, and a look at what a profile is (an example one)
  if (!session)
    return (
      <>
        <SteamButton small />
        <a class="account account-guest" href="/profile" aria-label="Profile (example)">
          <GuestAvatar />
          <span class="account-name">Profile</span>
        </a>
      </>
    );
  const name = profile?.persona_name || 'Profile';
  return (
    <a class="account" href="/profile" aria-label={`${name}: your profile`}>
      {profile?.avatar_url ? <img class="avatar" src={profile.avatar_url} alt="" width={32} height={32} /> : <span class="avatar" />}
      <span class="account-name">{name}</span>
    </a>
  );
}

/** Phone tab bar: icons only. Home, Playing in the middle (raised), and your Steam picture for Profile. */
export function TabBar() {
  const { path } = useLocation();
  const { session, profile } = useAuth();
  const [home, , , playing, me] = NAV;
  return (
    <nav class="tabbar" aria-label="Main">
      <a href={home.href} aria-label="Home" aria-current={home.match(path) ? 'page' : undefined}><IconHome /></a>
      <a class="tab-main" href={playing.href} aria-label="Playing" aria-current={playing.match(path) ? 'page' : undefined}><span><IconPlay /></span></a>
      <a href={me.href} aria-label={session ? 'Your profile' : 'Profile (example)'} aria-current={me.match(path) ? 'page' : undefined}>
        {session && profile?.avatar_url ? <img class="tab-avatar" src={profile.avatar_url} alt="" width={30} height={30} /> : session ? <IconUser /> : <GuestAvatar class="tab-avatar" size={30} />}
      </a>
    </nav>
  );
}

export function Footer() {
  return (
    <footer class="footer">
      <div class="wrap">
        <b class="footer-brand">samoilov.org</b>
        {/* the not-affiliated-with-Valve note and credits live on the About page */}
        <span class="footer-links">
          <a href="/about"><IconHeart class="ic" /> About &amp; credits</a>
          <a href="/privacy"><IconShield class="ic" /> Privacy</a>
          <a href="/settings" class="footer-settings"><IconGear class="ic" /> Settings</a>
          <button class="footer-feedback" onClick={() => openFeedback()}><IconChat class="ic" /> Send feedback</button>
        </span>
      </div>
    </footer>
  );
}

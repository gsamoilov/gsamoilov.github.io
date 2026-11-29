import { useLocation } from 'preact-iso';
import { IconFlame, IconHome, IconPlay, IconTrend, IconUser } from './Icons';
import { SteamButton } from './SteamButton';
import { useAuth } from '../lib/auth';
import { ThemeSwitcher } from './ThemeSwitcher';

const NAV = [
  { href: '/', label: 'Home', Icon: IconHome, match: (p: string) => p === '/' },
  { href: '/trending', label: 'Trending', Icon: IconTrend, match: (p: string) => p === '/trending' },
  { href: '/popular', label: 'Popular', Icon: IconFlame, match: (p: string) => p === '/popular' },
  { href: '/playing', label: 'Playing', Icon: IconPlay, match: (p: string) => p.endsWith('/play') || p === '/playing' },
  { href: '/profile', label: 'Profile', Icon: IconUser, match: (p: string) => p.startsWith('/profile') },
];

export function TopNav() {
  const { path } = useLocation();
  return (
    <header class="topnav">
      <div class="wrap">
        <a class="brand" href="/">
          <svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
            <path d="M32 3 L49 32 L32 61 L15 32 Z" fill="var(--acc-2)" />
            <path d="M32 3 L49 32 L32 32 Z" fill="#fff" fill-opacity=".2" />
            <path d="M15 32 L32 61 L32 32 Z" fill="#000" fill-opacity=".25" />
            <path d="M32 21 L37 32 L32 43 L27 32 Z" fill="var(--ink)" />
          </svg>
          <span>samoilov<small>.org</small></span>
        </a>
        <nav class="links" aria-label="Main">
          {NAV.map((n) => (
            <a href={n.href} aria-current={n.match(path) ? 'page' : undefined}>{n.label}</a>
          ))}
        </nav>
        <div class="spacer" />
        <ThemeSwitcher />
        <AccountChip />
      </div>
    </header>
  );
}

function AccountChip() {
  const { ready, session, profile } = useAuth();
  if (!ready) return <span class="avatar skel" aria-hidden="true" />;
  if (!session) return <SteamButton small />;
  const name = profile?.persona_name || 'Profile';
  return (
    <a class="account" href="/profile" aria-label={`${name}: your profile`}>
      {profile?.avatar_url ? <img class="avatar" src={profile.avatar_url} alt="" width={32} height={32} /> : <span class="avatar" />}
      <span class="account-name">{name}</span>
    </a>
  );
}

export function TabBar() {
  const { path } = useLocation();
  return (
    <nav class="tabbar" aria-label="Main">
      {NAV.map(({ href, label, Icon, match }) => (
        <a href={href} aria-current={match(path) ? 'page' : undefined}>
          <Icon />
          {label}
        </a>
      ))}
    </nav>
  );
}

export function Footer() {
  return (
    <footer class="footer">
      <div class="wrap">
        <span>samoilov.org · no ads, no clutter</span>
        <span>
          <a href="/about">About &amp; credits</a> · Not affiliated with Valve. Game data and art © their owners.
        </span>
      </div>
    </footer>
  );
}

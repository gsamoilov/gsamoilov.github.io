import { render } from 'preact';
import { LocationProvider, Router, Route, lazy } from 'preact-iso';
import './styles/fonts.css';
import './styles/themes.css';
import './styles/base.css';
import './styles/pages.css';
import './styles/mobile.css';
import './styles/motion.css';
import './styles/crisp.css';
import { TopNav, TabBar, Footer } from './components/Chrome';
import { Backdrop } from './components/Backdrop';
import { applyTheme, getTheme } from './lib/theme';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
// after a deploy, an open tab's old page files are gone: load the new site once instead of breaking
const page = <T,>(load: () => Promise<T>) =>
  lazy(() =>
    load().catch((e) => {
      if (sessionStorage.getItem('samoilov:reloaded')) throw e;
      sessionStorage.setItem('samoilov:reloaded', '1');
      location.reload();
      return new Promise<T>(() => {});
    }),
  );
addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('samoilov:reloaded'), 10_000));
// every other page is its own file, fetched when it's first opened (and in the background once the first page is idle)
const Game = page(() => import('./pages/Game').then((m) => m.Game));
const Playing = page(() => import('./pages/Simple').then((m) => m.Playing));
const About = page(() => import('./pages/Simple').then((m) => m.About));
const Privacy = page(() => import('./pages/Simple').then((m) => m.Privacy));
const Settings = page(() => import('./pages/Settings').then((m) => m.Settings));
const Start = page(() => import('./pages/Start').then((m) => m.Start));
const Profile = page(() => import('./pages/Profile').then((m) => m.Profile));
const ChartPage = page(() => import('./pages/Browse').then((m) => m.ChartPage));
const IgdbCompanionPage = page(() => import('./pages/Browse').then((m) => m.IgdbCompanionPage));
const SearchPage = page(() => import('./pages/Browse').then((m) => m.SearchPage));
const IgdbLandingPage = page(() => import('./pages/Landing').then((m) => m.IgdbLandingPage));
const SteamLandingPage = page(() => import('./pages/Landing').then((m) => m.SteamLandingPage));
const AuthSteam = page(() => import('./pages/AuthSteam').then((m) => m.AuthSteam));
const PublicProfilePage = page(() => import('./pages/PublicProfile').then((m) => m.PublicProfilePage));
const LinkHubPage = page(() => import('./pages/LinkHub').then((m) => m.LinkHubPage));
const StaffPage = page(() => import('./pages/Staff').then((m) => m.StaffPage));
// the page files, warmed up in the background (a failure here is ignored; opening the page tries again)
const PAGE_FILES = [() => import('./pages/Game'), () => import('./pages/Simple'), () => import('./pages/Settings'), () => import('./pages/Start'), () => import('./pages/Profile'), () => import('./pages/Browse'), () => import('./pages/Landing'), () => import('./pages/PublicProfile'), () => import('./pages/LinkHub')];
import { FeedbackHost } from './components/Feedback';
import { DialogHost } from './components/Dialog';
import { Announcement } from './components/Announcement';
import { Toasts } from './components/Toasts';
import { SmoothNav } from './components/SmoothNav';
import { earnBadge, useBadgeSync } from './lib/badges';
import { listenForKonami } from './lib/konami';
import { flushRealmToast } from './lib/realmUnlock';

import { debugAwards, initDebug, isDebug } from './lib/debug';
import { DebugPanel } from './components/DebugPanel';

initDebug();
// every info popup stays on screen: nudge it sideways (--dx) when it would run off an edge
const fitTip = (e: Event) => {
  const host = (e.target as Element | null)?.closest?.('.has-tip');
  // only when the pointer first comes onto the trigger: measuring forces a layout, and pointerover fires on every child
  if (!host || ((e as PointerEvent).relatedTarget as Node | null) && host.contains((e as PointerEvent).relatedTarget as Node)) return;
  const tip = host.querySelector<HTMLElement>(':scope > .tip');
  if (!tip) return;
  tip.style.setProperty('--dx', '0px');
  const r = tip.getBoundingClientRect(), pad = 8;
  tip.style.setProperty('--dx', `${Math.round(Math.max(pad - r.left, 0) + Math.min(innerWidth - pad - r.right, 0))}px`);
};
document.addEventListener('pointerover', fitTip);
document.addEventListener('focusin', fitTip);
// an open popup's surroundings come to the front (.tip-up): done here, not with a CSS :has(:hover) rule, which made
// the browser re-check big parts of the page on every hover change
const LIFT = '.profile-section, .section, .card, .big-stat, .stats-split, .stats-side, .bio-row, .badge-box, .capsule, .shelf-card, .stat, .profile-actions, .pp-consoles, .profile-card, .game-hero, .home-rest > *, main > *';
let lifted: Element[] = [];
let liftHost: Element | null | undefined;
const lift = (e: Event) => {
  const host = (e.target as Element | null)?.closest?.('.has-tip, .ach-badge');
  if (host === liftHost) return;
  liftHost = host;
  const next: Element[] = [];
  for (let el = host?.parentElement; el; el = el.parentElement) if (el.matches(LIFT)) next.push(el);
  for (const el of lifted) if (!next.includes(el)) el.classList.remove('tip-up');
  for (const el of next) el.classList.add('tip-up');
  lifted = next;
};
document.addEventListener('pointerover', lift);
document.addEventListener('focusin', lift);
// the top bar firms up (and blurs a strip under it) once the page is scrolled
const onScroll = () => document.documentElement.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();
listenForKonami();
flushRealmToast(1500);
// effects and the 3D pieces announce badge-worthy moments; earnBadge ignores repeats.
// In ?debug mode every trigger is shown (once per 2 s per badge), and only awarded if the box is ticked.
const lastTrigger = new Map<string, number>();
addEventListener('samoilov:badge', (e) => {
  const id = String((e as CustomEvent).detail);
  if (!isDebug()) return earnBadge(id);
  const now = Date.now();
  if (now - (lastTrigger.get(id) ?? 0) < 2000) return;
  lastTrigger.set(id, now);
  const awarded = debugAwards();
  dispatchEvent(new CustomEvent('samoilov:badge-debug', { detail: { id, awarded } }));
  if (awarded) earnBadge(id);
  else dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: `Debug: badge trigger “${id}”`, body: 'Not awarded (tick “Actually award badges” to keep it).', icon: '⚙' } }));
});

function App() {
  useBadgeSync();
  return (
    <LocationProvider>
      <SmoothNav />
      <Backdrop />
      <Toasts />
      {isDebug() && <DebugPanel />}
      <TopNav />
      <main>
        <Announcement />
        <Router onRouteChange={() => window.scrollTo(0, 0)}>
          {/* shortcut: fixed paths here are also copied to dist/<path>.html in package.json "build" so they answer 200, not 404; add new ones there. /game/:id for the ~1,200 games in scripts/prerender.mjs get files too; other games, /u/:x etc. still answer 404 until the site moves to a host with rewrites */}
          <Route path="/" component={Home} />
          <Route path="/game/:appid" component={SteamLandingPage} />
          <Route path="/game/:appid/play" component={Game} />
          <Route path="/g/:id" component={IgdbLandingPage} />
          <Route path="/g/:id/play" component={IgdbCompanionPage} />
          <Route path="/search" component={SearchPage} />
          <Route path="/trending" component={() => <ChartPage kind="trending" />} />
          <Route path="/popular" component={() => <ChartPage kind="popular" />} />
          <Route path="/playing" component={Playing} />
          <Route path="/profile" component={Profile} />
          <Route path="/u/:steamid" component={PublicProfilePage} />
          <Route path="/go" component={LinkHubPage} />
          <Route path="/about" component={About} />
          <Route path="/privacy" component={Privacy} />
          <Route path="/settings" component={Settings} />
          <Route path="/start" component={Start} />
          <Route path="/staff" component={StaffPage} />
          <Route path="/auth/steam" component={AuthSteam} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <Footer />
      <FeedbackHost />
      <DialogHost />
      <TabBar />
    </LocationProvider>
  );
}

// favicon + theme colour for the saved theme (the theme itself was applied in index.html before paint)
applyTheme(getTheme());
render(<App />, document.getElementById('app')!);
// fetch the other pages quietly once this one has settled, so moving around never waits on a download
const preload = () => PAGE_FILES.forEach((f) => f().catch(() => {}));
// not on data saver or a slow connection: there each page downloads when it's opened
const conn = (navigator as any).connection;
if (!conn?.saveData && !/2g|3g/.test(conn?.effectiveType ?? '')) setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(preload, { timeout: 4000 }) : preload()), 2500);

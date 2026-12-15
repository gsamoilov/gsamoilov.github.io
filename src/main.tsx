import { render } from 'preact';
import { LocationProvider, Router, Route } from 'preact-iso';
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
import { Game } from './pages/Game';
import { Playing, About } from './pages/Simple';
import { Settings } from './pages/Settings';
import { Start } from './pages/Start';
import { Profile } from './pages/Profile';
import { ChartPage, IgdbCompanionPage, SearchPage } from './pages/Browse';
import { IgdbLandingPage, SteamLandingPage } from './pages/Landing';
import { NotFound } from './pages/NotFound';
import { AuthSteam } from './pages/AuthSteam';
import { PublicProfilePage } from './pages/PublicProfile';
import { LinkHubPage } from './pages/LinkHub';
import { StaffPage } from './pages/Staff';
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

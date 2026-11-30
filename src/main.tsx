import { render } from 'preact';
import { LocationProvider, Router, Route } from 'preact-iso';
import './styles/themes.css';
import './styles/base.css';
import './styles/pages.css';
import { TopNav, TabBar, Footer } from './components/Chrome';
import { Backdrop } from './components/Backdrop';
import { applyTheme, getTheme } from './lib/theme';
import { Home } from './pages/Home';
import { Game } from './pages/Game';
import { Playing, About } from './pages/Simple';
import { Profile } from './pages/Profile';
import { ChartPage, IgdbCompanionPage, SearchPage } from './pages/Browse';
import { IgdbLandingPage, SteamLandingPage } from './pages/Landing';
import { NotFound } from './pages/NotFound';
import { AuthSteam } from './pages/AuthSteam';
import { PublicProfilePage } from './pages/PublicProfile';
import { Toasts } from './components/Toasts';
import { earnBadge, useBadgeSync } from './lib/badges';

// effects and the 3D pieces announce badge-worthy moments; earnBadge ignores repeats
addEventListener('samoilov:badge', (e) => earnBadge(String((e as CustomEvent).detail)));

function App() {
  useBadgeSync();
  return (
    <LocationProvider>
      <Backdrop />
      <Toasts />
      <TopNav />
      <main>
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
          <Route path="/about" component={About} />
          <Route path="/auth/steam" component={AuthSteam} />
          <Route default component={NotFound} />
        </Router>
      </main>
      <Footer />
      <TabBar />
    </LocationProvider>
  );
}

// favicon + theme colour for the saved theme (the theme itself was applied in index.html before paint)
applyTheme(getTheme());
render(<App />, document.getElementById('app')!);

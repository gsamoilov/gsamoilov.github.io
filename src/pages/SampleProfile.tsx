import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Showcase } from './PublicProfile';
import { AchievementList, EXAMPLE_STATS, StatNumbers } from './Profile';
import { SteamButton } from '../components/SteamButton';
import { GuestAvatar, IconLock, IconPencil, IconPie, IconTag, IconUsers } from '../components/Icons';
import { Shelves, seedShelf } from '../components/Shelf';
import { FriendsPlaying, SiteFriends } from '../components/Friends';
import { PriceWatch } from '../components/Price';
import { ProfileEditor } from '../components/ProfileEditor';
import { Coach, TourNav } from '../components/companion/Coach';
import { getTheme, previewTheme } from '../lib/theme';
import type { Profile as Me } from '../lib/auth';
import type { PublicProfile, ShelfGame } from '../platform/steamClient';

const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
const fav = (id: number, name: string, hours: number, earned: number, total: number) =>
  ({ platform: 'steam' as const, id: String(id), name, cover: '', stats: { minutes: { steam: hours * 60 }, ach: { steam: { earned, total } } } });
/** a made-up friend's avatar: their initial on a colour */
const face = (letter: string, bg: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${bg}"/><text x="16" y="21.5" font-family="sans-serif" font-size="15" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text></svg>`)}`;
// console games use the art their PC releases have on Steam's servers
const cover = (appid: number) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/library_600x900.jpg`;
const game = (platform: ShelfGame['platform'], id: number, name: string, hours: number): ShelfGame =>
  ({ platform, id: String(id), name, cover: platform === 'steam' ? '' : cover(id), minutes: hours * 60, source: 'auto' });

const SAMPLE_ID = 'sample';
seedShelf(SAMPLE_ID, {
  hiddenCount: 0,
  played: [
    game('steam', 1245620, 'ELDEN RING', 212), game('psn', 2215430, 'Ghost of Tsushima', 88), game('steam', 1086940, "Baldur's Gate 3", 140),
    game('xbox', 1551360, 'Forza Horizon 5', 64), game('steam', 367520, 'Hollow Knight', 96), game('psn', 1593500, 'God of War', 41),
    game('steam', 1145360, 'Hades', 73), game('xbox', 976730, 'Halo: The Master Chief Collection', 52), game('steam', 2379780, 'Balatro', 58),
    game('psn', 1817070, "Marvel's Spider-Man", 33), game('steam', 504230, 'Celeste', 41), game('steam', 413150, 'Stardew Valley', 120),
  ],
  quest: [
    { platform: 'steam', id: '1030300', name: 'Hollow Knight: Silksong', cover: '', minutes: null, source: 'manual' },
    { platform: 'steam', id: '1091500', name: 'Cyberpunk 2077', cover: '', minutes: null, source: 'manual' },
    { platform: 'steam', id: '2868840', name: 'Slay the Spire 2', cover: '', minutes: null, source: 'manual' },
  ],
});
const FRIENDS = [
  { steamid: '1', name: 'Mira', avatar: face('M', '#7b45e6'), profileUrl: '', publicPage: true, inGame: { appid: 2379780, game: 'Balatro' } },
  { steamid: '2', name: 'jonas_k', avatar: face('J', '#2b8fd4'), profileUrl: '', publicPage: true, inGame: null },
  { steamid: '3', name: 'Ponchito', avatar: face('P', '#d9445f'), profileUrl: '', publicPage: true, inGame: null },
];
const PLAYING = { state: 'ok' as const, total: 41, privateCount: 3, online: 7, inGame: [
  { steamid: '1', name: 'Mira', avatar: face('M', '#7b45e6'), profileUrl: '', appid: 2379780, game: 'Balatro' },
  { steamid: '4', name: 'Dex', avatar: face('D', '#3aa35c'), profileUrl: '', appid: 1086940, game: "Baldur's Gate 3" },
] };
const WATCH = [{ appid: 1030300, name: 'Hollow Knight: Silksong' }, { appid: 1091500, name: 'Cyberpunk 2077' }, { appid: 1245620, name: 'ELDEN RING' }];
const RAREST = [
  { appid: 1245620, game: 'ELDEN RING', name: 'Elden Lord', icon: '', percent: 4.1 },
  { appid: 367520, game: 'Hollow Knight', name: 'Speedrun 2', icon: '', percent: 1.2 },
  { appid: 504230, game: 'Celeste', name: 'Farewell', icon: '', percent: 3.4 },
];

/** A made-up player for the public page, drawn with the real showcases (real game art, invented numbers). Built on first use:
 *  Profile and this file import each other, so EXAMPLE_STATS isn't there yet while this module loads. */
const sample = (): PublicProfile => ({
  steamid: '0', name: 'You, soon', avatar: '', handle: 'your-name', role: 'user', hidden: false, modHidden: false,
  bio: 'Soulslike fan, **platformer completionist**, and lately *far too much* Balatro. This is your space: a bio, your favorites, your stats.',
  bioTitle: null, emojis: [],
  favorites: [fav(367520, 'Hollow Knight', 96, 54, 63), fav(504230, 'Celeste', 41, 32, 32), fav(1145360, 'Hades', 73, 41, 49)],
  combined: EXAMPLE_STATS,
  showcaseMode: 'rarest', showcase: [],
  layout: ['bio', 'badges', 'favorites', 'recent', 'stats', 'top'],
  badges: ['save-made', 'curator', 'note-taker', 'perfectionist', 'theme-hopper'],
  secretBadges: [],
  consoleRecent: [],
  theme: '',
  profileUrl: '',
  stats: {
    state: 'ok', generatedAt: ago(0), totalMinutes: EXAMPLE_STATS.minutesBy.steam, gamesOwned: 164, gamesPlayed: 118, sampledGames: 30,
    avgCompletion: 37, achievementsEarned: 1040, perfectGames: 7, rarest: [],
    topGames: [
      { appid: 1245620, name: 'ELDEN RING', minutes: 212 * 60 },
      { appid: 1086940, name: "Baldur's Gate 3", minutes: 140 * 60 },
      { appid: 413150, name: 'Stardew Valley', minutes: 120 * 60 },
      { appid: 367520, name: 'Hollow Knight', minutes: 96 * 60 },
      { appid: 1145360, name: 'Hades', minutes: 73 * 60 },
    ],
  } as PublicProfile['stats'],
  recent: [
    { appid: 2379780, name: 'Balatro', minutes2Weeks: 11 * 60, lastPlayed: ago(0.2) },
    { appid: 1245620, name: 'ELDEN RING', minutes2Weeks: 6 * 60, lastPlayed: ago(2) },
    { appid: 1145350, name: 'Hades II', minutes2Weeks: 3 * 60, lastPlayed: ago(5) },
  ],
  consoles: [{ platform: 'psn', handle: 'your-psn', verified: true }, { platform: 'xbox', handle: 'your-gamertag', verified: true }],
});
const sampleMe = (p: PublicProfile): Me => ({
  id: '0', steamid: '76561190000000000', persona_name: 'You', avatar_url: '', profile_url: '', public_profile: true, public_page: true,
  handle: p.handle, bio: p.bio, bio_title: null, emojis: [], favorite_games: p.favorites.map(({ platform, id, name, cover }) => ({ platform, id, name, cover })) as Me['favorite_games'],
  showcase_mode: 'rarest', showcase: [], layout: p.layout,
});

/** Your own /profile, made up: what signing in gets you (games from every platform, wishlist, stats, friends, prices). */
export function PrivateSample({ onPublic }: { onPublic?: () => void }) {
  return (
    <>
      <div class="profile-card card sp-me">
        <GuestAvatar class="avatar avatar-lg" size={96} />
        <div class="profile-id">
          <p class="eyebrow">Signed in through Steam</p>
          <h1>You</h1>
          <div class="stat-row-inline"><span class="pill pill-good">Public profile</span></div>
        </div>
        <div class="me-actions">
          <button type="button" class="btn btn-primary btn-sm me-page sp-public" onClick={onPublic}><IconPencil class="ic" /><span class="me-sep" aria-hidden="true" />Your public profile</button>
        </div>
      </div>
      <div class="sp-games"><Shelves publicId={SAMPLE_ID} part="played" /></div>
      <div class="sp-wish"><Shelves publicId={SAMPLE_ID} part="quest" /></div>
      <section class="profile-section sp-stats">
        <h2 class="section-title"><IconPie class="ic" /> Gaming stats</h2>
        <div class="stats-card card">
          <div class="stats-split">
            <StatNumbers s={null} c={EXAMPLE_STATS} />
            <div class="stats-side">
              <h3 class="sub-head">Rarest achievements</h3>
              <AchievementList s={{ rarest: [] } as never} picked={RAREST} />
            </div>
          </div>
        </div>
      </section>
      <section class="profile-section sp-friends">
        <h2 class="section-title"><IconUsers class="ic" /> Friends on samoilov</h2>
        <div class="card pad"><SiteFriends userId={SAMPLE_ID} sample={{ state: 'ok', friends: FRIENDS }} /></div>
      </section>
      <section class="profile-section sp-playing">
        <h2 class="section-title"><IconUsers class="ic" /> Friends playing now</h2>
        <div class="card pad"><FriendsPlaying userId={SAMPLE_ID} sample={PLAYING} /></div>
      </section>
      <section class="profile-section sp-price">
        <h2 class="section-title"><IconTag class="ic" /> Price watch</h2>
        <div class="card pad"><PriceWatch userId={SAMPLE_ID} sample={WATCH} /></div>
      </section>
    </>
  );
}

type Stage = 'private' | 'public' | 'edit';
/** tap: no Next button, you press the lit button yourself */
interface Step { sel: string; title: string; body: preact.ComponentChildren; tap?: boolean; /** the editor tab to open first (0 general, 1 theme, 2 showcases) */ tab?: number }
const STEPS: Record<Stage, Step[]> = {
  private: [
    { sel: '.sp-me', title: 'Your profile', body: <>Only you see this page. Here's what's on it.<p class="coach-note">A few stops, about a minute. Skip whenever you like.</p></> },
    { sel: '.sp-games', title: 'Every game, one shelf', body: 'Steam, PlayStation and Xbox together. Played on Switch? Add it by hand.' },
    { sel: '.sp-wish', title: 'Wishlist', body: 'Countdowns to release day, and today’s best price.' },
    { sel: '.sp-stats', title: 'Gaming stats', body: 'All platforms added up. Tap ⓘ for the split.' },
    { sel: '.sp-friends', title: 'Friends', body: 'Which Steam friends are here, and who’s playing what right now.' },
    { sel: '.sp-price', title: 'Price watch', body: 'Watch a game and the home page tells you when it hits its lowest.' },
    { sel: '.sp-public', title: 'Your public page', body: 'What everyone else sees. Tap it to see an example.', tap: true },
  ],
  public: [
    { sel: '.sample-public .profile-card', title: 'Your public page', body: 'Your link, your theme. This one picked a different theme from yours.' },
    { sel: '.sample-public .bio-box', title: 'Bio and badges', body: 'Bold, italics, spoilers, custom emojis, plus the badges you earn here.' },
    { sel: '.sample-public .capsule-grid', title: 'Favorites', body: 'Up to three games, with your hours and achievements.' },
    { sel: '.sample-public .stats-grid', title: 'Stats', body: 'The same numbers, for everyone to see. Or hide them.' },
    { sel: '.sample-edit', title: 'Make it yours', body: 'Tap Edit to see how you set it up.', tap: true },
  ],
  edit: [
    { sel: '.editor .ed-tabs', title: 'Edit profile', body: 'Everything about your page, in three tabs.' },
    { sel: '.editor .handle-input', title: 'Your link', body: 'samoilov.org/u/anything-you-like.' },
    { sel: '.editor .bio-tools', title: 'Bio', body: 'Select words, tap a button to format them.', tab: 0 },
    { sel: '.editor .ed-pane', title: 'Your page’s theme', body: 'Every theme on the site. Visitors see your page in it, whatever theme they use.', tab: 1 },
    { sel: '.editor .sc-list', title: 'Showcases', body: 'The blocks on your page: favorites, stats, achievements, wishlist. Reorder, remove, add more.', tab: 2 },
  ],
};

/** /profile for visitors, after "Explore the example": your profile, a public page, then the editor, with a short tour. */
export function SampleProfile({ onBack }: { onBack: () => void }) {
  const [stage, setStage] = useState<Stage>('private');
  const [i, setI] = useState(0);
  const [touring, setTouring] = useState(true);
  // the end: black screen, sign-in, then the dark opens back onto the example (as the companion tour ends)
  const [end, setEnd] = useState<null | 'end' | 'reveal'>(null);
  const finish = () => { setTouring(false); setStage('public'); setEnd('end'); };
  const reveal = () => end === 'end' && (setEnd('reveal'), setTimeout(() => setEnd(null), 1300));
  const p = sample();
  // the public example wears another theme than yours, to show that each page can
  useEffect(() => {
    if (stage === 'private') return;
    previewTheme(getTheme().id === 'anime' ? 'aliensea' : 'anime');
    return () => previewTheme(null);
  }, [stage === 'private']);
  const go = (s: Stage) => { setStage(s); setI(0); scrollTo({ top: 0 }); };
  const steps = STEPS[stage];
  const step = steps[Math.min(i, steps.length - 1)];
  // editor steps open their tab, as if you'd tapped it
  useEffect(() => {
    if (stage !== 'edit' || step.tab === undefined) return;
    const t = setTimeout(() => document.querySelectorAll<HTMLButtonElement>('.editor .ed-tabs button')[step.tab!]?.click(), 50);
    return () => clearTimeout(t);
  }, [stage, i]);
  const order: Stage[] = ['private', 'public', 'edit'];
  const n = order.slice(0, order.indexOf(stage)).reduce((a, s) => a + STEPS[s].length, 0) + i + 1;
  const total = order.reduce((a, s) => a + STEPS[s].length, 0);
  const next = () => {
    if (i < steps.length - 1) return setI(i + 1);
    finish();
  };
  const back = () => (i > 0 ? setI(i - 1) : stage !== 'private' && (setStage(order[order.indexOf(stage) - 1]), setI(STEPS[order[order.indexOf(stage) - 1]].length - 1)));

  return (
    <div class={`wrap profile-page sample-profile ${stage === 'private' ? '' : 'public-page sample-public'}`}>
      <div class="sample-bar card">
        {/* phones: the sentence hides in the pill's popup, so the bar stays one row */}
        <span class="pill has-tip sb-pill" tabIndex={0}>Example<span class="tip" role="tooltip">{stage === 'private' ? 'Your profile, made up. Sign in and it fills with your own games.' : 'A public page, made up. Yours gets its own link and theme.'}</span></span>
        <p class="sb-text">{stage === 'private' ? 'Your profile, made up. Sign in and it fills with your own games.' : 'A public page, made up. Yours gets its own link and theme.'}</p>
        <span class="sp-acts">
          <SteamButton small />
          {stage !== 'private' && <button type="button" class="btn btn-ghost btn-sm" onClick={() => go('private')}>Your profile</button>}
          {stage === 'private' && <button type="button" class="btn btn-ghost btn-sm" onClick={() => go('public')}>Public page</button>}
          {!touring && <button type="button" class="btn btn-ghost btn-sm" onClick={() => (setTouring(true), go('private'))}>Tour</button>}
          <button type="button" class="btn btn-ghost btn-sm btn-icon" onClick={onBack} aria-label="Close the example" title="Close">✕</button>
        </span>
      </div>
      {stage === 'private' ? <PrivateSample onPublic={() => go('public')} /> : (
        <>
          <div class="profile-card card">
            <GuestAvatar class="avatar avatar-lg" size={96} />
            <div class="profile-id">
              <p class="eyebrow">samoilov.org/u/{p.handle}</p>
              <h1 class="pp-name">{p.name}</h1>
            </div>
            <div class="me-actions"><button type="button" class="btn btn-ghost btn-sm sample-edit" onClick={() => go('edit')}><IconPencil class="ic" /> Edit</button></div>
          </div>
          {/* inert: it's a picture of a profile; links in it would lead to made-up things */}
          <div inert>
            {p.layout!.map((id) => <Showcase id={id as never} p={p} mine={false} staff={false} privateNote={false} withBadges />)}
          </div>
        </>
      )}
      {stage === 'edit' && <ProfileEditor demo me={sampleMe(p)} userId={SAMPLE_ID} onClose={() => (touring ? finish() : setStage('public'))} />}
      {touring && (
        <Coach key={`${stage}${i}`} sel={step.sel} step={`Profile tour · ${n}/${total}`} title={step.title} over={stage === 'edit'}
          nav={<TourNav onBack={n > 1 ? back : undefined} onNext={step.tap ? undefined : next} last={n === total} onSkip={finish} />}>
          <div>{step.body}</div>
        </Coach>
      )}
      {end && createPortal(
        <div class={`tour tour-${end}`} role="dialog" aria-modal="true" aria-label="Tour done" onClick={reveal}>
          <div class="tour-shade" />
          <div class="tour-end profile-end">
            <p class="tour-end-title">Now make it yours.</p>
            <p class="tour-end-sub">Sign in and all of this fills with your own games, from every platform.</p>
            <span class="profile-end-cta" onClick={(e) => e.stopPropagation()}>
              <SteamButton />
              <span class="profile-end-safe"><IconLock class="ic" /> Unsure? <a href="/privacy#steam">Read how sign-in works</a>. We never see your password.</span>
            </span>
            <p class="tour-end-tap">Tap to keep looking around</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

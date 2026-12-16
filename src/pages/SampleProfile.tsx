import { Showcase } from './PublicProfile';
import { EXAMPLE_STATS } from './Profile';
import { SteamButton } from '../components/SteamButton';
import { GuestAvatar } from '../components/Icons';
import type { PublicProfile } from '../platform/steamClient';

const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
const fav = (id: number, name: string, hours: number, earned: number, total: number) =>
  ({ platform: 'steam' as const, id: String(id), name, cover: '', stats: { minutes: { steam: hours * 60 }, ach: { steam: { earned, total } } } });

/** A made-up player, drawn with the real profile showcases (real game art, invented numbers). Built on first use:
 *  Profile and this file import each other, so EXAMPLE_STATS isn't there yet while this module loads. */
const sample = (): PublicProfile => ({
  steamid: '0', name: 'You, soon', avatar: '', handle: 'your-name', role: 'user', hidden: false, modHidden: false,
  bio: 'Soulslike fan, platformer completionist, and lately far too much Balatro. This is your space: a bio, your favorites, your stats.',
  bioTitle: null, emojis: [],
  favorites: [fav(367520, 'Hollow Knight', 96, 54, 63), fav(504230, 'Celeste', 41, 32, 32), fav(1145360, 'Hades', 73, 41, 49)],
  combined: EXAMPLE_STATS,
  showcaseMode: 'rarest', showcase: [],
  layout: ['bio', 'badges', 'favorites', 'recent', 'stats', 'top'],
  badges: ['save-made', 'curator', 'note-taker', 'perfectionist', 'nat20'],
  secretBadges: [],
  consoleRecent: [],
  theme: '',
  profileUrl: '',
  stats: {
    state: 'ok', generatedAt: ago(0), totalMinutes: EXAMPLE_STATS.minutesBy.steam, gamesOwned: 164, gamesPlayed: 118, sampledGames: 30,
    avgCompletion: 37, achievementsEarned: 1040, perfectGames: 7, rarest: [],
    topGames: [
      { appid: 1245620, name: 'ELDEN RING', minutes: 212 * 60 },
      { appid: 367520, name: 'Hollow Knight', minutes: 96 * 60 },
      { appid: 1145360, name: 'Hades', minutes: 73 * 60 },
      { appid: 2379780, name: 'Balatro', minutes: 58 * 60 },
      { appid: 504230, name: 'Celeste', minutes: 41 * 60 },
    ],
  } as PublicProfile['stats'],
  recent: [
    { appid: 2379780, name: 'Balatro', minutes2Weeks: 11 * 60, lastPlayed: ago(0.2) },
    { appid: 1245620, name: 'ELDEN RING', minutes2Weeks: 6 * 60, lastPlayed: ago(2) },
    { appid: 1145350, name: 'Hades II', minutes2Weeks: 3 * 60, lastPlayed: ago(5) },
  ],
  consoles: [{ platform: 'psn', handle: 'your-psn', verified: true }],
});

/** /profile for visitors, after "Explore the example": a whole profile, unblurred, with a sign-in bar on top. */
export function SampleProfile({ onBack }: { onBack: () => void }) {
  const p = sample();
  return (
    <div class="wrap profile-page public-page sample-profile">
      <div class="sample-bar card">
        <span class="pill">Example</span>
        <p>A made-up profile, to show what yours looks like. Sign in and it fills with your own games.</p>
        <span class="sp-acts">
          <SteamButton small />
          <button type="button" class="btn btn-ghost btn-sm" onClick={onBack}>Back</button>
        </span>
      </div>
      <div class="profile-card card">
        <GuestAvatar class="avatar avatar-lg" size={96} />
        <div class="profile-id">
          <p class="eyebrow">samoilov.org/u/{p.handle}</p>
          <h1 class="pp-name">{p.name}</h1>
        </div>
      </div>
      {/* inert: it's a picture of a profile; links and buttons in it would lead to made-up things */}
      <div inert>
        {p.layout!.map((id) => <Showcase id={id as never} p={p} mine={false} staff={false} privateNote={false} withBadges />)}
      </div>
    </div>
  );
}

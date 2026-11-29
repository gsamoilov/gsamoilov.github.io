import { useTitle } from '../lib/useAsync';
import { SteamButton } from '../components/SteamButton';
import { GameSearch } from '../components/GameSearch';
import { JumpBackIn } from '../components/NowPlaying';
import { ChartRow } from './Browse';
import { SaveCrystal } from '../components/SaveCrystal';
import { LuckyD20 } from '../components/LuckyD20';
import { IconArrow, IconBook, IconNote, IconTrophy, IconNews } from '../components/Icons';

const FEATURES = [
  { Icon: IconBook, title: 'The real wiki', body: 'The independent wiki for your game, shown in a clean panel here. No Fandom ads, no autoplay videos.' },
  { Icon: IconTrophy, title: 'Missed achievements', body: 'Only the ones you still need. Hidden achievements stay blurred until you tap them.' },
  { Icon: IconNote, title: 'Where I left off', body: 'Private notes for each game that save as you type, so you know what you were doing next time.' },
  { Icon: IconNews, title: 'Patch notes', body: 'The latest updates for your game, without a trip to the store page.' },
];

export function Home() {
  useTitle('');

  return (
    <>
      <section class="hero">
        <div class="hero-glow" aria-hidden="true" />
        <div class="wrap hero-inner">
          <SaveCrystal />
          <p class="eyebrow">A companion for the game you're playing</p>
          <h1>
            Your save point
            <br />
            <span class="grad">for every game.</span>
          </h1>
          <p class="lede">
            Open samoilov.org next to your PC and go straight to your game: its wiki, the achievements you've missed, your
            notes and the latest patch notes. No ads.
          </p>
          <div class="hero-cta">
            <SteamButton />
            <a class="btn btn-ghost" href="#popular">
              Browse games <IconArrow class="ic" />
            </a>
          </div>
          <GameSearch />
        </div>
      </section>

      <div class="wrap">

        <div class="home-jump"><JumpBackIn limit={4} /></div>
        <div id="popular">
          <ChartRow kind="trending" />
          <LuckyD20 />
          <ChartRow kind="popular" />
        </div>

        <section class="section">
          <div class="section-head">
            <h2>What you get on every game</h2>
          </div>
          <div class="features">
            {FEATURES.map(({ Icon, title, body }) => (
              <div class="feature card">
                <span class="feature-ic"><Icon /></span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </section>

      </div>
    </>
  );
}

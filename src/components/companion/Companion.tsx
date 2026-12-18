import { SessionTimer } from './SessionTimer';
import { CompanionTour, replayTour } from './CompanionTour';
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { formatPlaytime, useAsync } from '../../lib/useAsync';
import {
  findConsoleGame,
  getConsoleLibrary,
  PLATFORM_LABEL,
  useLinked,
  type ConsoleGame,
  type ConsoleLibrary,
  type ConsolePlatform,
} from '../../platform/consoles';
import { MissedList, PRIVACY_HELP } from '../Consoles';
import { IconBook, IconNews, IconTrophy, IconSteam } from '../Icons';
import { PlatformIcon } from '../PlatformBadges';
import { NotesDock, NotesStrip } from './NotesDock';

export type CompanionPlatform = 'pc' | ConsolePlatform;
const LABEL: Record<CompanionPlatform, string> = { pc: 'PC · Steam', psn: 'PlayStation', xbox: 'Xbox' };
/** under each symbol: why you can't pick it, or else whose it is (so every tab has a line) */
const SHORT: Record<CompanionPlatform, string> = { pc: 'Steam', psn: 'PlayStation', xbox: 'Xbox' };
const WIDE_KEY = 'samoilov:wiki-wide';

export interface ConsoleState {
  linked: boolean;
  lib: ConsoleLibrary | null;
  game: ConsoleGame | null;
  loading: boolean;
}

/** PlayStation / Xbox: is it linked, and has this game been played there? */
export function useConsoleGame(platform: ConsolePlatform, userId: string | null, gameName: string | null): ConsoleState {
  const linked = useLinked();
  const isLinked = !!linked.get(platform);
  const lib = useAsync(userId && isLinked ? () => getConsoleLibrary(platform, userId) : null, [platform, userId, isLinked]);
  return {
    linked: isLinked,
    lib: lib.status === 'ok' ? lib.data : null,
    game: lib.status === 'ok' && gameName ? findConsoleGame(lib.data, gameName) : null,
    loading: linked.status !== 'ok' || lib.status === 'loading',
  };
}

/** Header stats for a console view. */
export function ConsoleStats({ c, platform }: { c: ConsoleState; platform: ConsolePlatform }) {
  const g = c.game;
  const word = platform === 'psn' ? 'trophies' : 'achievements';
  return (
    <div class="stat-row">
      <div class="stat">
        <b>{g?.minutes !== null && g?.minutes !== undefined ? formatPlaytime(g.minutes) : '—'}</b>
        <span>{platform === 'xbox' ? 'hours not shared' : 'your playtime'}</span>
      </div>
      <div class="stat">
        <b>{g?.trophies && g.trophies.total ? `${g.trophies.progress}%` : '—'}</b>
        <span>{g?.trophies ? `${g.trophies.earned}/${g.trophies.total} ${word}` : word}</span>
      </div>
    </div>
  );
}

/** Missed trophies/achievements panel body for a console view. */
export function ConsolePanel({ c, platform }: { c: ConsoleState; platform: ConsolePlatform }) {
  if (!c.linked) {
    return (
      <div class="panel-empty">
        <p>Link your {PLATFORM_LABEL[platform]} account to see your progress here.</p>
        <a class="btn btn-ghost btn-sm" href="/profile">Link on your profile</a>
      </div>
    );
  }
  if (c.loading) return <div class="pending"><div class="skel" style={{ height: '48px' }} /></div>;
  if (c.lib?.state === 'private') return <p class="panel-empty muted small">Can't see your games yet. {PRIVACY_HELP[platform]}</p>;
  if (!c.game) return <p class="panel-empty muted">No {PLATFORM_LABEL[platform]} record of this game on your account.</p>;
  if (!c.game.trophyRef || !c.game.trophies?.total) return <p class="panel-empty muted">This game has no {platform === 'psn' ? 'trophies' : 'achievements'}.</p>;
  if (c.game.trophies.earned >= c.game.trophies.total) return <p class="panel-empty"><IconTrophy class="ic" /> 100%. Nothing missed.</p>;
  return <MissedList platform={platform} g={c.game} />;
}

type Tab = 'wiki' | 'achievements' | 'news';

export function CompanionLayout(props: {
  cover: ComponentChildren;
  title: ComponentChildren;
  platformsText: string;
  platform: CompanionPlatform;
  setPlatform: (p: CompanionPlatform) => void;
  available: Record<CompanionPlatform, { ok: boolean; why?: string }>;
  stats: ComponentChildren;
  actions: ComponentChildren;
  heroArt?: ComponentChildren;
  achievements: ComponentChildren;
  wiki: ComponentChildren;
  news?: ComponentChildren;
  notes: { gameId: number | string; platform: 'steam' | 'igdb'; userId: string | null };
}) {
  const [tab, setTab] = useState<Tab>('wiki');
  useEffect(() => {
    const hr = new Date().getHours();
    if (hr < 4) dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'night-owl' }));
  }, []);
  const [wide, setWide] = useState(() => localStorage.getItem(WIDE_KEY) === '1');
  useEffect(() => localStorage.setItem(WIDE_KEY, wide ? '1' : '0'), [wide]);
  const show = (t: Tab) => (tab === t ? 'is-active' : '');
  const word = props.platform === 'psn' ? 'trophies' : 'achievements';
  const tabs: [Tab, string, typeof IconBook][] = [
    ['wiki', 'Wiki', IconBook],
    ['achievements', 'Missed', IconTrophy],
    ...(props.news ? [['news', 'Patches', IconNews] as [Tab, string, typeof IconBook]] : []),
  ];

  return (
    <div class="companion">
      <section class="game-hero">
        <div class="game-hero-art" aria-hidden="true">{props.heroArt}</div>
        <div class="wrap game-head">
          <div class="game-cover">{props.cover}</div>
          <div class="game-meta">
            <p class="companion-line">
              <span class="companion-badge">◆ Companion</span>
              <SessionTimer game={props.notes.gameId} />
              {props.platformsText && <span class="muted">{props.platformsText}</span>}
            </p>
            {props.title}
            {props.stats}
            <div class="game-actions">{props.actions}</div>
          </div>
        </div>
      </section>

      <div class="wrap">
        <div class="platform-picker" role="tablist" aria-label="Platform">
          {(['pc', 'psn', 'xbox'] as CompanionPlatform[]).map((p) => {
            const a = props.available[p];
            return (
              <button role="tab" aria-selected={props.platform === p} disabled={!a.ok} onClick={() => props.setPlatform(p)} aria-label={LABEL[p]} title={LABEL[p]}>
                <span class="pp-sym">{p === 'pc' ? <IconSteam class="plat-ic" /> : <PlatformIcon family={p === 'psn' ? 'playstation' : 'xbox'} />}</span>
                <small>{a.why ?? SHORT[p]}</small>
              </button>
            );
          })}
        </div>
        <NotesStrip {...props.notes} />
      </div>

      <div class="game-tabs" role="tablist" aria-label="Game sections">
        {tabs.map(([id, label, Icon]) => (
          <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            <Icon class="ic" />
            {label}
          </button>
        ))}
      </div>

      <div class={`wrap companion-grid ${wide ? 'wide' : ''}`}>
        {/* wiki + achievements in their own box, so the sticky achievements stop at the wiki's end, above the patch notes */}
        <div class="c-top">
        <section class={`c-panel c-wiki ${show('wiki')}`} aria-label="Wiki">
          <div class="panel-head">
            <IconBook class="ic" />
            <h2>Wiki</h2>
            <button class="wide-btn" onClick={() => setWide(!wide)} aria-pressed={wide}>
              {wide ? '⇤ Side by side' : '⇔ Wide wiki'}
            </button>
          </div>
          {props.wiki}
        </section>

        <section class={`c-panel c-ach ${show('achievements')}`} aria-label={`Missed ${word}`}>
          <div class="panel-head"><IconTrophy class="ic" /><h2>Missed {word}</h2></div>
          <div class="c-ach-scroll">{props.achievements}</div>
        </section>
        </div>

        {props.news && (
          <section class={`c-panel c-news ${show('news')}`} aria-label="Patch notes">
            <div class="panel-head"><IconNews class="ic" /><h2>Latest patch notes</h2></div>
            {props.news}
          </section>
        )}
      </div>

      <NotesDock {...props.notes} />
      <div class="wrap c-foot"><button class="btn btn-ghost btn-sm" onClick={replayTour}>Replay the tutorial</button></div>
      <CompanionTour />
    </div>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import { formatPlaytime, useAsync } from '../lib/useAsync';
import {
  findConsoleGame,
  getConsoleAchievements,
  getConsoleLibrary,
  linkStart,
  linkVerify,
  PLATFORM_LABEL,
  reloadLinked,
  unlink,
  useLinked,
  type ConsoleAchievement,
  type ConsoleGame,
  type ConsolePlatform,
} from '../platform/consoles';
import { IconEye } from './Icons';
import { IconTrophy } from './Icons';

const HOW_TO_EDIT: Record<ConsolePlatform, string> = {
  psn: 'PlayStation app → your profile → Edit profile → About me (or on the console: Profile → Edit profile).',
  xbox: 'Xbox app or console → your profile → Customize / Edit profile → Bio.',
};
export const PRIVACY_HELP: Record<ConsolePlatform, string> = {
  psn: 'On PlayStation: Settings → Privacy → Gaming | Media → set Trophies and Games to “Anyone”.',
  xbox: 'At account.xbox.com/settings → Privacy: set “Others can see your game and app history” and achievements to “Everyone”.',
};

function LinkFlow({ platform, userId }: { platform: ConsolePlatform; userId: string }) {
  const [handle, setHandle] = useState('');
  const [step, setStep] = useState<{ code: string; handle: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const label = PLATFORM_LABEL[platform];

  const start = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await linkStart(platform, handle);
      if (r.linked) await reloadLinked(userId); // Xbox: linked straight away
      else if (r.code) setStep({ code: r.code, handle: r.handle });
    } catch (x) {
      setErr((x as Error).message);
    }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true);
    setErr(null);
    try {
      await linkVerify(platform);
      await reloadLinked(userId);
    } catch (x) {
      setErr((x as Error).message);
    }
    setBusy(false);
  };

  if (!step) {
    return (
      <form class="link-form" onSubmit={start}>
        <label class="sr-only" for={`h-${platform}`}>{platform === 'psn' ? 'PSN Online ID' : 'Gamertag'}</label>
        <input id={`h-${platform}`} class="text-input" placeholder={platform === 'psn' ? 'Your PSN Online ID' : 'Your Xbox gamertag'} value={handle} onInput={(e) => setHandle((e.target as HTMLInputElement).value)} autocomplete="off" />
        <button class="btn btn-ghost btn-sm" disabled={busy || handle.trim().length < 1}>{busy ? 'Looking…' : `Link ${label}`}</button>
        {platform === 'xbox' && <p class="muted small">No code needed: we link the gamertag you type. It shows as “unverified”, since anyone could type any gamertag; it only shows what Xbox already makes public.</p>}
        {err && <p class="form-err">{err}</p>}
      </form>
    );
  }
  return (
    <div class="link-steps">
      <p>
        To prove <b>{step.handle}</b> is yours, add this code anywhere in your {platform === 'psn' ? 'About me' : 'bio'}:
      </p>
      <p class="link-code" aria-label="Your code">{step.code}</p>
      <p class="muted small">{HOW_TO_EDIT[platform]} Save it, wait a few seconds, then tap Check. You can remove it afterwards.</p>
      <div class="profile-actions">
        <button class="btn btn-primary btn-sm" onClick={verify} disabled={busy}>{busy ? 'Checking…' : 'Check'}</button>
        <button class="btn btn-ghost btn-sm" onClick={() => setStep(null)}>Start over</button>
      </div>
      {err && <p class="form-err">{err}</p>}
    </div>
  );
}

function LibrarySummary({ platform, userId }: { platform: ConsolePlatform; userId: string }) {
  const lib = useAsync(() => getConsoleLibrary(platform, userId), [platform, userId]);
  if (lib.status === 'loading' || lib.status === 'idle') return <div class="skel" style={{ height: '40px' }} />;
  if (lib.status === 'error') return <p class="muted small">{lib.error}</p>;
  const l = lib.data;
  if (l.state === 'private') return <p class="muted small">Can’t see your games yet. {PRIVACY_HELP[platform]}</p>;
  if (l.state !== 'ok') return null;
  const recent = l.games.slice(0, 6);
  return (
    <div class="console-lib">
      <p class="muted small">
        {l.games.length} games
        {platform === 'psn' && l.totalMinutes > 0 && <> · {formatPlaytime(l.totalMinutes)} on PS4/PS5</>}
        {platform === 'xbox' && <> · Xbox doesn’t share hours, only achievements</>}
      </p>
      <ul class="console-games">
        {recent.map((g) => (
          <li>
            {g.image ? <img src={g.image} alt="" loading="lazy" width={40} height={40} /> : <span class="ach-icon" />}
            <span class="cg-name">{g.name}</span>
            <span class="cg-meta">
              {g.minutes !== null && <>{formatPlaytime(g.minutes)}</>}
              {g.trophies && g.trophies.total > 0 && <> · {g.trophies.progress}%</>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Profile → Games → By platform: the PlayStation / Xbox account line. Not linked: the link form. Linked: the
 * handle and Unlink (plus the library summary when no games came through, which explains privacy settings).
 * `onChange` runs after a link or unlink, so the games list can refresh.
 */
export function ConsoleAccount({ platform, userId, hasGames, onChange }: { platform: ConsolePlatform; userId: string; hasGames: boolean; onChange: () => void }) {
  const linked = useLinked();
  const acc = linked.status === 'ok' ? linked.get(platform) : null;
  const was = useRef<boolean | null>(null);
  useEffect(() => {
    if (linked.status !== 'ok') return;
    if (was.current !== null && was.current !== !!acc) onChange();
    was.current = !!acc;
  }, [linked.status, !!acc]);
  if (linked.status !== 'ok') return <div class="skel" style={{ height: '40px' }} />;
  if (!acc) return <LinkFlow platform={platform} userId={userId} />;
  return (
    <div class="console-account">
      <div class="linked-head">
        <span class="pill pill-good">{acc.handle}</span>
        {acc.verified === false && (
          <span class="has-tip" tabIndex={0}>
            <span class="pill pill-warn">unverified</span>
            <span role="tooltip" class="tip">Xbox gamertags link without a code, so we can’t confirm this one is yours. It only shows what Xbox already makes public. Visitors see a warning mark next to it.</span>
          </span>
        )}
        <button class="btn btn-ghost btn-sm" onClick={() => unlink(userId, platform)}>Unlink</button>
      </div>
      {!hasGames && <LibrarySummary platform={platform} userId={userId} />}
    </div>
  );
}

function TrophyRow({ a }: { a: ConsoleAchievement }) {
  const [revealed, setRevealed] = useState(false);
  const hiddenView = a.hidden && !revealed;
  return (
    <li class={`ach ${hiddenView ? 'is-hidden' : ''}`}>
      {a.icon ? <img class="ach-icon" src={a.icon} alt="" loading="lazy" width={44} height={44} /> : <span class="ach-icon" />}
      <div class="ach-body">
        {hiddenView ? (
          <button class="ach-reveal" onClick={() => setRevealed(true)} aria-label="Hidden trophy, spoiler. Tap to reveal.">
            <span class="ach-name">Hidden {a.kind ? a.kind : 'achievement'}</span>
            <span class="ach-desc"><IconEye class="ic" /> Spoiler. Tap to reveal</span>
          </button>
        ) : (
          <>
            <span class="ach-name">{a.name}{a.kind && <span class={`trophy-kind ${a.kind}`}> {a.kind}</span>}</span>
            <span class="ach-desc">{a.description}</span>
          </>
        )}
      </div>
      {a.globalPercent !== undefined && <span class={`ach-pct ${a.globalPercent < 5 ? 'rare' : a.globalPercent < 20 ? 'uncommon' : ''}`}>{a.globalPercent < 1 ? a.globalPercent.toFixed(1) : Math.round(a.globalPercent)}%</span>}
    </li>
  );
}

export function MissedList({ platform, g }: { platform: ConsolePlatform; g: ConsoleGame }) {
  const list = useAsync(() => getConsoleAchievements(platform, g.trophyRef!), [platform, g.trophyRef?.id]);
  if (list.status === 'loading' || list.status === 'idle') return <div class="skel" style={{ height: '44px' }} />;
  if (list.status === 'error') return <p class="muted small">{list.error}</p>;
  const missed = list.data.filter((a) => !a.achieved).sort((x, y) => (y.globalPercent ?? -1) - (x.globalPercent ?? -1));
  if (!missed.length) return <p class="muted small"><IconTrophy class="ic" /> 100%. Nothing missed.</p>;
  return <ul class="ach-list">{missed.map((a) => <TrophyRow key={a.id} a={a} />)}</ul>;
}

function PlatformProgress({ platform, userId, gameName }: { platform: ConsolePlatform; userId: string; gameName: string }) {
  const lib = useAsync(() => getConsoleLibrary(platform, userId), [platform, userId]);
  const [open, setOpen] = useState(false);
  if (lib.status !== 'ok') return null;
  const g = findConsoleGame(lib.data, gameName);
  if (!g) return null;
  const word = platform === 'psn' ? 'trophies' : 'achievements';
  return (
    <div class="console-progress">
      <p class="cp-line">
        <b>{PLATFORM_LABEL[platform]}</b> <span class="muted">({g.platform})</span>
        {g.minutes !== null && <> · {formatPlaytime(g.minutes)}</>}
        {g.trophies && g.trophies.total > 0 && <> · {g.trophies.earned}/{g.trophies.total} {word} ({g.trophies.progress}%)</>}
      </p>
      {g.trophyRef && g.trophies && g.trophies.earned < g.trophies.total && (
        open ? <MissedList platform={platform} g={g} /> : <button class="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Show missed {word}</button>
      )}
    </div>
  );
}

/** Game pages: your PlayStation / Xbox progress for this game, if you've linked and played it. */
export function ConsoleProgress({ userId, gameName }: { userId: string; gameName: string }) {
  const linked = useLinked();
  if (linked.status !== 'ok' || !linked.accounts.length || !gameName) return null;
  return (
    <div class="console-progress-wrap">
      {linked.accounts.map((a) => <PlatformProgress key={a.platform} platform={a.platform} userId={userId} gameName={gameName} />)}
    </div>
  );
}

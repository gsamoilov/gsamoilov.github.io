import { useEffect, useRef, useState } from 'preact/hooks';
import { useAsync, type Async } from '../lib/useAsync';
import { lastSeen } from '../lib/memo';
import { getFriendsNow, getSiteFriends, type FriendInGame, type FriendsNow } from '../platform/steamClient';

export type SiteFriendsData = Awaited<ReturnType<typeof getSiteFriends>>;

function Row({ f, showGame }: { f: FriendInGame; showGame: boolean }) {
  return (
    <li class="friend">
      <a href={f.profileUrl} target="_blank" rel="noopener">
        <img src={f.avatar} alt="" width={32} height={32} loading="lazy" />
        <span class="friend-name">{f.name}</span>
      </a>
      {showGame && (
        <a class="friend-game" href={`/game/${f.appid}`}>
          {f.game || `App ${f.appid}`}
        </a>
      )}
    </li>
  );
}

function Body({ r, showGame, emptyText }: { r: Async<FriendsNow>; showGame: boolean; emptyText: string }) {
  if (r.status === 'loading' || r.status === 'idle') {
    return (
      <div class="pending">
        <div class="skel" style={{ height: '32px' }} />
      </div>
    );
  }
  if (r.status === 'error') return <p class="muted small">{r.error}</p>;
  const d = r.data;
  if (!d || (d.state !== 'private' && !Array.isArray((d as any).inGame))) return <p class="muted small">Friends aren't available right now.</p>;
  if (d.state === 'private') {
    return (
      <p class="muted small">
        Your Steam friends list is private, so we can't see who's online. Set <b>Friends List</b> to Public in{' '}
        <a href="https://steamcommunity.com/my/edit/settings" target="_blank" rel="noopener">
          Steam privacy settings
        </a>
        .
      </p>
    );
  }
  return (
    <>
      {d.inGame.length ? (
        <ul class="friend-list">
          {d.inGame.map((f) => (
            <Row f={f} showGame={showGame} />
          ))}
        </ul>
      ) : (
        <p class="muted small">{emptyText}</p>
      )}
      {d.privateCount > 0 && (
        <p class="muted small">
          {d.privateCount} of your {d.total} friends {d.privateCount === 1 ? 'has a private profile' : 'have private profiles'}, so Steam doesn't show what they're playing.
        </p>
      )}
    </>
  );
}

/** Game page: friends in this game right now. */
export function FriendsHere({ appid, userId }: { appid: number; userId: string }) {
  const r = useAsync(() => getFriendsNow(userId, appid), [appid, userId]);
  return <Body r={r} showGame={false} emptyText="None of your friends are playing this right now." />;
}

/**
 * Companion header: "2 friends playing" with their avatars; tap for the list.
 * Shows nothing until it knows at least one friend is in this game.
 */
export function FriendsPill({ appid, userId }: { appid: number; userId: string }) {
  const r = useAsync(() => getFriendsNow(userId, appid), [appid, userId]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  if (r.status !== 'ok' || !r.data || r.data.state === 'private' || !Array.isArray(r.data.inGame) || !r.data.inGame.length) return null;
  const list = r.data.inGame;
  return (
    <div class="friends-pill-wrap" ref={box}>
      <button class="btn btn-ghost btn-sm friends-pill" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="friends-faces" aria-hidden="true">
          {list.slice(0, 3).map((f) => <img src={f.avatar} alt="" width={22} height={22} />)}
        </span>
        {list.length} friend{list.length === 1 ? '' : 's'} playing
      </button>
      {open && (
        <div class="friends-pop" role="dialog" aria-label="Friends playing this now">
          <ul class="friend-list">{list.map((f) => <Row f={f} showGame={false} />)}</ul>
        </div>
      )}
    </div>
  );
}

/** Profile: every friend who's in a game right now. */
export function FriendsPlaying({ userId, sample }: { userId: string; /** the example profile's made-up friends */ sample?: FriendsNow }) {
  const live = useAsync(sample ? null : () => getFriendsNow(userId), [userId]);
  const r: Async<FriendsNow> = sample ? { status: 'ok', data: sample } : live;
  return <Body r={r} showGame emptyText="None of your friends are in a game right now." />;
}

/** Profile: your Steam friends who also use samoilov. */
export function SiteFriends({ userId, sample }: { userId: string; sample?: SiteFriendsData }) {
  const fresh = useAsync(sample ? null : () => getSiteFriends(userId), [userId]);
  // last visit's list at once; who's in a game is live, so that part only shows once the fresh list lands
  const key = `sitefriends:${userId}`;
  const [last] = useState(() => lastSeen.get<SiteFriendsData>(key));
  useEffect(() => {
    if (fresh.status === 'ok') lastSeen.set(key, fresh.data.state === 'ok' ? { ...fresh.data, friends: fresh.data.friends.map((f) => ({ ...f, inGame: null })) } : fresh.data);
  }, [fresh]);
  const r: Async<SiteFriendsData> = sample ? { status: 'ok', data: sample } : fresh.status === 'ok' || !last ? fresh : { status: 'ok', data: last };
  if (r.status === 'loading' || r.status === 'idle') return <div class="pending"><div class="skel" style={{ height: '32px' }} /></div>;
  if (r.status === 'error') return <p class="muted small">{r.error}</p>;
  if (r.data.state === 'private') return <p class="muted small">Your Steam friends list is private, so we can't see which friends are here.</p>;
  if (!r.data.friends.length) {
    return <p class="muted small">None of your Steam friends have signed in to samoilov yet. Send them the link!</p>;
  }
  return (
    <ul class="friend-list">
      {r.data.friends.map((f) => (
        <li class="friend">
          {f.publicPage !== false ? (
            <a href={`/u/${f.steamid}`}>
              <img src={f.avatar} alt="" width={32} height={32} loading="lazy" />
              <span class="friend-name">{f.name}</span>
            </a>
          ) : (
            <a href={f.profileUrl} target="_blank" rel="noopener">
              <img src={f.avatar} alt="" width={32} height={32} loading="lazy" />
              <span class="friend-name">{f.name}</span>
            </a>
          )}
          {f.inGame ? (
            <a class="friend-game" href={`/game/${f.inGame.appid}`}>▶ {f.inGame.game || `App ${f.inGame.appid}`}</a>
          ) : (
            <span class="muted small">not in a game</span>
          )}
        </li>
      ))}
    </ul>
  );
}

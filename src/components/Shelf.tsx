import { useEffect, useRef, useState } from 'preact/hooks';
import { useAuth } from '../lib/auth';
import { ifChanged, lastSeen } from '../lib/memo';
import { supabase } from '../lib/supabase';
import { getPrices, getShelf, nameHref, type PriceInfo, type SearchHit, type Shelf as ShelfData, type ShelfGame } from '../platform/steamClient';
import { formatPlaytime, useAsync } from '../lib/useAsync';
import { useMoney } from '../lib/currency';
import { Countdown } from './Countdown';
import { Capsule, markHashed, Poster } from './Poster';
import { SoftwareToggle, useShowSoftware } from '../lib/software';
import { GamePicker } from './ProfileEditor';
import { IconClock, IconPlay, IconSort, IconStar, IconSteam } from './Icons';
import { PlatformIcon } from './PlatformBadges';
import { ConsoleAccount } from './Consoles';
import { LogGameSheet, SelfMark, type LogTarget } from './LogGame';

const href = (g: ShelfGame) => (g.platform === 'steam' ? `/game/${g.id}` : g.platform === 'igdb' ? `/g/${g.id}` : nameHref(g.name));
type Plat = ShelfGame['platform'];
const PLAT_NAME: Record<Plat, string> = { steam: 'Steam', igdb: 'Added by hand', psn: 'PlayStation', xbox: 'Xbox' };

/** The platform as a small mark on the cover's corner (instead of a "PC ·" / "PlayStation ·" label). */
export function PlatMark({ platform }: { platform: Plat }) {
  if (platform === 'igdb') return null;
  return (
    <span class="plat-mark" role="img" aria-label={PLAT_NAME[platform]}>
      {platform === 'steam' ? <IconSteam /> : <PlatformIcon family={platform === 'psn' ? 'playstation' : 'xbox'} />}
    </span>
  );
}

/** Playtime, big and bold under the title; `note` is a small suffix ("last 2 weeks"). */
export function PlayTime({ minutes, note }: { minutes: number | null | undefined; note?: string }) {
  if (!minutes) return null;
  return <span class="play-time"><IconClock class="ic" /><b>{formatPlaytime(minutes)}</b>{note && <small>{note}</small>}</span>;
}

function Card({ g, onRemove, removeLabel, onEdit, mine }: { g: ShelfGame; onRemove?: () => void; removeLabel?: string; onEdit?: () => void; mine?: boolean }) {
  return (
    <div class="hit-card shelf-card">
      <Poster appid={g.platform === 'steam' ? Number(g.id) : 0} src={g.platform === 'steam' ? undefined : g.cover} name={g.name} href={href(g)} badge={<PlatMark platform={g.platform} />} />
      {g.self ? (
        <span class="self-row">
          {g.self.minutes ? <PlayTime minutes={g.self.minutes} /> : <span class="hit-meta">Added by hand</span>}
          <SelfMark s={g.self} mine={mine} onEdit={onEdit} />
        </span>
      ) : g.minutes ? <PlayTime minutes={g.minutes} /> : g.platform === 'igdb' && <span class="hit-meta">Added by hand</span>}
      {onRemove && <button class="shelf-x" aria-label={`${removeLabel} ${g.name}`} onClick={onRemove}>✕</button>}
    </div>
  );
}

/** A wishlisted game's price now: Steam's (with its discount), else the best deal tracked elsewhere. */
function WishPrice({ p }: { p?: PriceInfo }) {
  const money = useMoney();
  if (p?.steam) return <span class="wish-price">{p.steam.savings > 0 && <span class="price-cut">-{Math.round(p.steam.savings)}%</span>}<b>{money(p.steam.price)}</b></span>;
  if (p?.best) return <span class="wish-price"><b>{money(p.best.price)}</b><small>{p.best.store}</small></span>;
  return null;
}

/** The signed-out example profile: its shelf, without asking the server */
export const seedShelf = (id: string, data: ShelfData) => void shelfCache.set(id, Promise.resolve(data));

// one request per page even when "Games played" and "Wishlist" are separate showcases
const shelfCache = new Map<string, Promise<ShelfData>>();
export const fetchShelf = (publicId: string | undefined, fresh = false) => {
  const key = publicId ?? '';
  if (fresh || !shelfCache.has(key)) {
    const p = getShelf(publicId);
    p.catch(() => shelfCache.delete(key));
    shelfCache.set(key, p);
  }
  return shelfCache.get(key)!;
};

/** How many columns a grid has right now (follows resizes), so a short list can end on a whole row. */
function useColumns(ref: { current: HTMLElement | null }) {
  const [cols, setCols] = useState(6);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setCols(Math.max(1, getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  });
  return cols;
}

/** A poster grid that shows two whole rows, the last tile being "+N more", until you open it. */
function GameGrid({ games, card }: { games: ShelfGame[]; card: (g: ShelfGame) => preact.JSX.Element }) {
  const [all, setAll] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const cols = useColumns(grid);
  // collapsed: two whole rows (a half-filled row looked like the list was cut off)
  const fits = cols * 2;
  const collapsed = !all && games.length > fits;
  const shown = collapsed ? games.slice(0, fits - 1) : games;
  return (
    <>
      <div class="poster-grid recent-grid" ref={grid}>
        {shown.map(card)}
        {collapsed && (
          <button class="shelf-more" onClick={() => setAll(true)}>
            <b>+{games.length - shown.length}</b>
            <span>more games</span>
          </button>
        )}
        {/* opened: the last tile folds it back up (no extra row for a "Show fewer" button) */}
        {all && games.length > fits && (
          <button class="shelf-more" onClick={() => setAll(false)} aria-label="Show fewer games">
            <svg class="shelf-fold" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span>fewer</span>
          </button>
        )}
      </div>

    </>
  );
}

/**
 * Profile shelves: "Games" (automatic from Steam/PlayStation/Xbox, all together or by platform, plus games you add, minus ones you
 * hide) and the "Wishlist" (games you want to play). Editable on your own profile; read-only on public pages.
 */
export function Shelves({ userId, publicId, part }: { userId?: string; publicId?: string; part?: 'played' | 'quest' }) {
  // your own shelves, on /profile or on your public page
  const editable = !!userId;
  // shortcut: only your own shelf is kept on the device (other people's could fill localStorage); cache theirs if visits get slow
  const keep = userId ? `shelf:${userId}` : null;
  const [data, setData] = useState<ShelfData | null>(() => (keep ? lastSeen.get(keep) : null));
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState<'played' | 'quest' | null>(null);
  const [split, setSplit] = useState(false);
  const [sort, setSort] = useState<'time' | 'az'>('time');
  const [showSw] = useShowSoftware();
  const [logging, setLogging] = useState<{ game: LogTarget; initial?: ShelfGame['self'] } | null>(null);
  // wishlist prices (Steam games; CheapShark, cached a day)
  const wishIds = (data?.quest ?? []).filter((g) => g.platform === 'steam').map((g) => Number(g.id));
  const prices = useAsync(wishIds.length ? () => getPrices(wishIds) : null, [wishIds.join(',')]);
  const priceOf = new Map((prices.status === 'ok' ? prices.data : []).map((p) => [p.appid, p]));
  const load = (fresh = false) => fetchShelf(publicId, fresh).then((d) => {
    if (keep) lastSeen.set(keep, d);
    setData(ifChanged(d));
  }, (e: Error) => setErr(e.message));
  useEffect(() => void load(), [publicId, userId]);

  const write = async (fn: () => PromiseLike<{ error: unknown }>) => {
    if (!supabase) return;
    const { error } = await fn();
    setErr(error ? 'Couldn’t save that. Try again.' : null);
    shelfCache.clear(); // your /profile and /u/ pages share these rows
    await load(true);
  };
  const add = (list: 'played' | 'quest', h: SearchHit) =>
    write(() => supabase!.from('game_shelf').insert({
      user_id: userId, list, platform: h.appid ? 'steam' : 'igdb', game_id: String(h.appid ?? h.igdbId), name: h.name.slice(0, 200),
      cover: h.appid ? '' : h.cover,
    }));
  const remove = (list: 'played' | 'quest', g: ShelfGame) =>
    g.source === 'auto'
      // automatic games can't be deleted from your library, so we remember to hide them
      ? write(() => supabase!.from('game_shelf').insert({ user_id: userId, list: 'hidden', platform: g.platform, game_id: g.id, name: g.name.slice(0, 200) }))
      : write(() => supabase!.from('game_shelf').delete().eq('list', list).eq('platform', g.platform).eq('game_id', g.id));
  const unhideAll = () => write(() => supabase!.from('game_shelf').delete().eq('list', 'hidden'));

  if (err && !data) return <p class="muted small">{err}</p>;
  if (!data) return <div class="poster-grid recent-grid">{[0, 1, 2, 3, 4].map(() => <div class="poster skel" />)}</div>;
  // software (Wallpaper Engine, Soundpad) only when asked for
  const swCount = data.played.filter((g) => g.software).length;
  const mins = (g: ShelfGame) => g.self?.minutes ?? g.minutes ?? 0;
  const played = (showSw ? data.played : data.played.filter((g) => !g.software))
    .slice().sort(sort === 'az' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => mins(b) - mins(a));
  for (const g of data.quest) if (g.hashedArt) markHashed(Number(g.id));
  const card = (g: ShelfGame) => (
    <Card
      g={g} mine={editable}
      onRemove={editable ? () => remove('played', g) : undefined} removeLabel={g.source === 'auto' ? 'Hide' : 'Remove'}
      onEdit={editable && g.source === 'manual' && (g.platform === 'steam' || g.platform === 'igdb') ? () => setLogging({ game: { platform: g.platform as 'steam' | 'igdb', id: g.id, name: g.name, cover: g.cover }, initial: g.self }) : undefined}
    />
  );
  const groups = ([['steam', 'Steam'], ['psn', 'PlayStation'], ['xbox', 'Xbox'], ['igdb', 'Added by hand']] as const)
    .map(([k, name]) => ({ k, name, games: played.filter((g) => g.platform === k) }))
    // your own page lists PlayStation and Xbox even when empty, so you can link them there
    .filter((x) => x.games.length > 0 || (editable && (x.k === 'psn' || x.k === 'xbox')));
  return (
    <>
      {part !== 'quest' && <section class="profile-section">
        <div class="games-head">
          <h2 class="section-title"><IconPlay class="ic" /> Games <span class="muted small">({played.length})</span></h2>
          <SoftwareToggle count={swCount} />
          <button type="button" class="btn btn-ghost btn-sm games-sort" onClick={() => setSort(sort === 'time' ? 'az' : 'time')} aria-label={`Sorted by ${sort === 'time' ? 'playtime' : 'name'}. Change sorting`}>
            <IconSort class="ic" /> {sort === 'time' ? 'Most played' : 'A–Z'}
          </button>
          {groups.length > 1 && (
            <button class="btn btn-ghost btn-sm games-split" aria-expanded={split} onClick={() => setSplit(!split)}>
              {split ? 'All together' : <>By platform <span class="games-split-ics" aria-hidden="true"><IconSteam /><PlatformIcon family="playstation" /><PlatformIcon family="xbox" /></span></>}
            </button>
          )}
        </div>
        {!split ? (
          played.length ? <GameGrid games={played} card={card} /> : <p class="muted small">{editable ? 'Nothing yet. Games you play on Steam (and linked PlayStation/Xbox) show up here, or add some below.' : 'No games to show.'}</p>
        ) : (
          groups.map((x) => (
            <div class="plat-group">
              <h3 class="plat-head">
                {x.k !== 'igdb' && <PlatMark platform={x.k} />}
                {x.name}
                <span class="muted small">
                  {x.games.length} {x.games.length === 1 ? 'game' : 'games'}
                  {(() => { const m = x.games.reduce((t, g) => t + (g.minutes ?? 0), 0); return m ? ` · ${formatPlaytime(m)}` : ''; })()}
                </span>
              </h3>
              {editable && (x.k === 'psn' || x.k === 'xbox') && <ConsoleAccount platform={x.k} userId={userId!} hasGames={x.games.length > 0} onChange={() => load(true)} />}
              {x.games.length > 0 && <GameGrid games={x.games} card={card} />}
            </div>
          ))
        )}
        {(editable) && (
          <div class="profile-actions">
            <button class="btn btn-ghost btn-sm" onClick={() => setAdding(adding === 'played' ? null : 'played')}>+ Add a game I've played</button>
            {data.hiddenCount > 0 && <button class="btn btn-ghost btn-sm" onClick={unhideAll}>Show {data.hiddenCount} hidden</button>}
          </div>
        )}
        {err && <p class="muted small">{err}</p>}
        {adding === 'played' && <GamePicker label="Search for a game you've played…" onPick={(h) => {
          setAdding(null);
          setLogging({ game: { platform: h.appid ? 'steam' : 'igdb', id: String(h.appid ?? h.igdbId), name: h.name, cover: h.appid ? '' : h.cover } });
        }} />}
        {logging && <LogGameSheet game={logging.game} initial={logging.initial} onClose={() => setLogging(null)} onSaved={() => { shelfCache.clear(); void load(true); }} />}
      </section>}

      {part !== 'played' && <section class="profile-section">
        <h2 class="section-title"><IconStar class="ic" /> Wishlist</h2>
        {data.quest.length ? (
          // wide cards that fill the row, like the favourites
          <div class="capsule-grid" style={{ '--n': Math.min(Math.max(data.quest.length, 3), 5) }}>
            {data.quest.map((g) => (
              <div class="shelf-card">
                <Capsule appid={g.platform === 'steam' ? Number(g.id) : 0} src={g.platform === 'steam' ? undefined : g.cover} name={g.name} href={href(g)} badge={<PlatMark platform={g.platform} />} corner={g.releaseAt ? <Countdown at={g.releaseAt} /> : undefined}>
                  <WishPrice p={priceOf.get(Number(g.id))} />
                </Capsule>
                {editable && <button class="shelf-x" aria-label={`Remove ${g.name}`} onClick={() => remove('quest', g)}>✕</button>}
              </div>
            ))}
          </div>
        ) : (
          <p class="muted small">{editable ? 'Your wishlist is empty. Add the games you want to play next.' : 'Nothing on the wishlist yet.'}</p>
        )}
        {editable && <GamePicker label="Add a game to your wishlist…" onPick={(h) => add('quest', h)} />}
        {err && <p class="form-err">{err}</p>}
      </section>}
    </>
  );
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Game page: "I have played this" when the game isn't on your Games played (no Steam/PlayStation/Xbox hours for it:
 * Nintendo, or played somewhere we can't see), "Edit my stats" once you've logged it. Nothing for games your
 * linked libraries already count.
 */
export function PlayedButton({ game }: { game: LogTarget }) {
  const { session } = useAuth();
  const [data, setData] = useState<ShelfData | null>(null);
  const [open, setOpen] = useState(false);
  const uid = session?.user.id;
  useEffect(() => void (uid && fetchShelf(undefined).then(setData, () => {})), [uid]);
  if (!uid || !data) return null;
  const n = plain(game.name);
  const have = data.played.find((g) => (g.platform === game.platform && g.id === game.id) || (n && plain(g.name) === n));
  if (have?.source === 'auto') return null;
  return (
    <>
      <button class="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>{have ? 'Edit my stats' : 'I have played this'}</button>
      {open && <LogGameSheet game={game} initial={have?.self} onClose={() => setOpen(false)} onSaved={() => { shelfCache.clear(); void fetchShelf(undefined).then(setData, () => {}); }} />}
    </>
  );
}

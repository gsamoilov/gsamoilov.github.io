import { useEffect, useRef, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase';
import { formatPlaytime } from '../lib/useAsync';
import { getShelf, type SearchHit, type Shelf as ShelfData, type ShelfGame } from '../platform/steamClient';
import { Poster } from './Poster';
import { GamePicker } from './ProfileEditor';
import { IconPlay, IconTrophy } from './Icons';

const href = (g: ShelfGame) => (g.platform === 'steam' ? `/game/${g.id}` : g.platform === 'igdb' ? `/g/${g.id}` : `/search?q=${encodeURIComponent(g.name)}`);
const PLATFORM_NAME = { steam: 'PC', igdb: '', psn: 'PlayStation', xbox: 'Xbox' } as const;

function Card({ g, onRemove, removeLabel }: { g: ShelfGame; onRemove?: () => void; removeLabel?: string }) {
  return (
    <div class="hit-card shelf-card">
      <Poster appid={g.platform === 'steam' ? Number(g.id) : 0} src={g.platform === 'steam' ? undefined : g.cover} name={g.name} href={href(g)} />
      <span class="hit-meta">{[PLATFORM_NAME[g.platform], g.minutes ? formatPlaytime(g.minutes) : ''].filter(Boolean).join(' · ') || 'Added by hand'}</span>
      {onRemove && <button class="shelf-x" aria-label={`${removeLabel} ${g.name}`} title={removeLabel} onClick={onRemove}>✕</button>}
    </div>
  );
}

// one request per page even when "Games played" and "Wishlist" are separate showcases
const shelfCache = new Map<string, Promise<ShelfData>>();
const fetchShelf = (publicId: string | undefined, fresh = false) => {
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

/**
 * Profile shelves: "Games played" (automatic from Steam/PlayStation/Xbox, plus games you add, minus ones you
 * hide) and the "Wishlist" (games you want to play). Editable on your own profile; read-only on public pages.
 */
export function Shelves({ userId, publicId, part }: { userId?: string; publicId?: string; part?: 'played' | 'quest' }) {
  const editable = !!userId && !publicId;
  const [data, setData] = useState<ShelfData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState<'played' | 'quest' | null>(null);
  const [plat, setPlat] = useState<'all' | 'pc' | 'psn' | 'xbox'>('all');
  const load = (fresh = false) => fetchShelf(publicId, fresh).then(setData, (e: Error) => setErr(e.message));
  useEffect(() => void load(), [publicId, userId]);
  const grid = useRef<HTMLDivElement>(null);
  const cols = useColumns(grid);

  const write = async (fn: () => PromiseLike<{ error: unknown }>) => {
    if (!supabase) return;
    const { error } = await fn();
    if (error) setErr('Couldn’t save that. Try again.');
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
  const inPlat = (g: ShelfGame) => plat === 'all' || (plat === 'pc' ? g.platform === 'steam' || g.platform === 'igdb' : g.platform === plat);
  const filtered = data.played.filter(inPlat);
  // collapsed: two whole rows, the last tile being "+N more" (a half-filled row looked like the list was cut off)
  const fits = cols * 2;
  const collapsed = !all && filtered.length > fits;
  const played = collapsed ? filtered.slice(0, fits - 1) : filtered;
  const counts = { all: data.played.length, pc: data.played.filter((g) => g.platform === 'steam' || g.platform === 'igdb').length, psn: data.played.filter((g) => g.platform === 'psn').length, xbox: data.played.filter((g) => g.platform === 'xbox').length };
  return (
    <>
      {part !== 'quest' && <section class="profile-section">
        <h2 class="section-title"><IconPlay class="ic" /> Games played <span class="muted small">({data.played.length})</span></h2>
        {(counts.psn > 0 || counts.xbox > 0) && (
          <div class="seg shelf-filter" role="radiogroup" aria-label="Platform">
            {(['all', 'pc', 'psn', 'xbox'] as const).filter((k) => counts[k] > 0).map((k) => (
              <button role="radio" aria-checked={plat === k} onClick={() => setPlat(k)}>{{ all: 'All', pc: 'PC', psn: 'PlayStation', xbox: 'Xbox' }[k]} {counts[k]}</button>
            ))}
          </div>
        )}
        {filtered.length ? (
          <div class="poster-grid recent-grid" ref={grid}>
            {played.map((g) => <Card g={g} onRemove={editable ? () => remove('played', g) : undefined} removeLabel={g.source === 'auto' ? 'Hide' : 'Remove'} />)}
            {collapsed && (
              <button class="shelf-more" onClick={() => setAll(true)}>
                <b>+{filtered.length - played.length}</b>
                <span>more games</span>
              </button>
            )}
          </div>
        ) : (
          <p class="muted small">{editable ? 'Nothing yet. Games you play on Steam (and linked PlayStation/Xbox) show up here, or add some below.' : 'No games to show.'}</p>
        )}
        <div class="profile-actions">
          {filtered.length > fits && <button class="btn btn-ghost btn-sm" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${filtered.length}`}</button>}
          {editable && <button class="btn btn-ghost btn-sm" onClick={() => setAdding(adding === 'played' ? null : 'played')}>+ Add a game I've played</button>}
          {editable && data.hiddenCount > 0 && <button class="btn btn-ghost btn-sm" onClick={unhideAll}>Show {data.hiddenCount} hidden</button>}
        </div>
        {adding === 'played' && <GamePicker label="Search for a game you've played…" onPick={(h) => add('played', h)} />}
      </section>}

      {part !== 'played' && <section class="profile-section">
        <h2 class="section-title"><IconTrophy class="ic" /> Wishlist</h2>
        <p class="muted small shelf-sub">Games {editable ? 'you want' : 'they want'} to play</p>
        {data.quest.length ? (
          <div class="poster-grid recent-grid">
            {data.quest.map((g) => <Card g={g} onRemove={editable ? () => remove('quest', g) : undefined} removeLabel="Remove" />)}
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

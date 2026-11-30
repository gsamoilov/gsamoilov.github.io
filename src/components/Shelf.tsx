import { useEffect, useState } from 'preact/hooks';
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

/**
 * Profile shelves: "Games played" (automatic from Steam/PlayStation/Xbox, plus games you add, minus ones you
 * hide) and the "Quest Log" (games you want to play). Editable on your own profile; read-only on public pages.
 */
export function Shelves({ userId, publicId }: { userId?: string; publicId?: string }) {
  const editable = !!userId && !publicId;
  const [data, setData] = useState<ShelfData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState<'played' | 'quest' | null>(null);
  const load = () => getShelf(publicId).then(setData, (e: Error) => setErr(e.message));
  useEffect(() => void load(), [publicId, userId]);

  const write = async (fn: () => PromiseLike<{ error: unknown }>) => {
    if (!supabase) return;
    const { error } = await fn();
    if (error) setErr('Couldn’t save that. Try again.');
    await load();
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
  const played = all ? data.played : data.played.slice(0, 12);
  return (
    <>
      <section class="profile-section">
        <h2 class="section-title"><IconPlay class="ic" /> Games played <span class="muted small">({data.played.length})</span></h2>
        {data.played.length ? (
          <div class="poster-grid recent-grid">
            {played.map((g) => <Card g={g} onRemove={editable ? () => remove('played', g) : undefined} removeLabel={g.source === 'auto' ? 'Hide' : 'Remove'} />)}
          </div>
        ) : (
          <p class="muted small">{editable ? 'Nothing yet. Games you play on Steam (and linked PlayStation/Xbox) show up here, or add some below.' : 'No games to show.'}</p>
        )}
        <div class="profile-actions">
          {data.played.length > 12 && <button class="btn btn-ghost btn-sm" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${data.played.length}`}</button>}
          {editable && <button class="btn btn-ghost btn-sm" onClick={() => setAdding(adding === 'played' ? null : 'played')}>+ Add a game I've played</button>}
          {editable && data.hiddenCount > 0 && <button class="btn btn-ghost btn-sm" onClick={unhideAll}>Show {data.hiddenCount} hidden</button>}
        </div>
        {adding === 'played' && <GamePicker label="Search for a game you've played…" onPick={(h) => add('played', h)} />}
      </section>

      <section class="profile-section">
        <h2 class="section-title"><IconTrophy class="ic" /> Quest Log <span class="muted small">games {editable ? 'you want' : 'they want'} to play</span></h2>
        {data.quest.length ? (
          <div class="poster-grid recent-grid">
            {data.quest.map((g) => <Card g={g} onRemove={editable ? () => remove('quest', g) : undefined} removeLabel="Remove" />)}
          </div>
        ) : (
          <p class="muted small">{editable ? 'Your Quest Log is empty. Add the games you want to play next.' : 'Nothing in the Quest Log yet.'}</p>
        )}
        {editable && <GamePicker label="Add a game to your Quest Log…" onPick={(h) => add('quest', h)} />}
        {err && <p class="form-err">{err}</p>}
      </section>
    </>
  );
}

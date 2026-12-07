import { useEffect, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { hitHref, searchGames, type Person, type SearchHit } from '../platform/steamClient';
import { authEnabled } from '../config';
import { IconSearch } from './Icons';

import { SteamImg } from './Poster';

export function HitThumb({ h }: { h: SearchHit }) {
  if (!h.cover && h.appid) return <SteamImg key={h.appid} appid={h.appid} kind="capsule" class="thumb-capsule" alt="" loading="lazy" fallback={<span class="thumb-cover thumb-empty" />} />;
  const src = h.cover;
  return src ? <img class={h.cover ? 'thumb-cover' : 'thumb-capsule'} src={src} alt="" loading="lazy" /> : <span class="thumb-cover thumb-empty" />;
}

export function HitMeta({ h }: { h: SearchHit }) {
  const bits = [h.year, h.platforms.slice(0, 4).join(' · ')].filter(Boolean);
  return bits.length ? <span class="hit-meta">{bits.join(' — ')}</span> : null;
}

/** Search box: live suggestions from every platform; Enter opens the full results page. */
export function GameSearch({ initial = '', id = 'game-q', compact = false, autoFocus = false, onPick }: { initial?: string; id?: string; compact?: boolean; autoFocus?: boolean; onPick?: () => void }) {
  const [q, setQ] = useState(initial);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [corrected, setCorrected] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const { route } = useLocation();

  useEffect(() => {
    const t = q.trim();
    setErr(null);
    if (t.length < 2) {
      setPeople([]);
      return setHits(null);
    }
    let live = true;
    const timer = setTimeout(() => {
      searchGames(t).then(
        (r) => {
          if (!live) return;
          setHits(r.results);
          setPeople(r.people ?? []);
          setCorrected(r.correctedTo ?? null);
        },
        (e: Error) => live && setErr(e.message),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);

  if (!authEnabled()) return null;
  return (
    <div class={`game-search ${compact ? 'compact' : ''}`} onFocusIn={() => setOpen(true)} onFocusOut={(e) => !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node) && setOpen(false)}>
      <form
        class={`search ${compact ? 'search-sm' : 'search-lg'}`}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const t = q.trim();
          if (t.length >= 2) {
            route(`/search?q=${encodeURIComponent(t)}`);
            onPick?.();
          }
        }}
      >
        <IconSearch class="ic" />
        <label class="sr-only" for={id}>Find a game</label>
        <input id={id} autoFocus={autoFocus} type="search" enterkeyhint="search" autocomplete="off" placeholder="Find any game…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </form>
      {open && (hits || err) && (
        <ul class="search-hits" aria-live="polite">
          {err && <li class="muted">{err}</li>}
          {corrected && hits && hits.length > 0 && <li class="muted did-you-mean">Showing results for <b>{corrected}</b></li>}
          {hits?.length === 0 && <li class="muted">No games match “{q.trim()}”.</li>}
          {people.length > 0 && <li class="hits-label">People on samoilov</li>}
          {people.slice(0, 3).map((p) => (
            <li>
              <a href={`/u/${p.steamid}`} onClick={() => onPick?.()}>
                <span class="hit-avatar">{p.avatar && <img src={p.avatar} alt="" width={40} height={40} loading="lazy" />}</span>
                <span class="hit-text"><span>{p.name}</span><span class="hit-meta">Profile</span></span>
              </a>
            </li>
          ))}
          {people.length > 0 && hits && hits.length > 0 && <li class="hits-label">Games</li>}
          {hits?.slice(0, 8).map((h) => (
            <li>
              <a href={hitHref(h)} onClick={() => onPick?.()}>
                <HitThumb h={h} />
                <span class="hit-text">
                  <span>{h.name}</span>
                  <HitMeta h={h} />
                </span>
              </a>
            </li>
          ))}
          {hits && hits.length > 0 && (
            <li>
              <a class="hit-all" href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={() => onPick?.()}>See all results for “{q.trim()}” →</a>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

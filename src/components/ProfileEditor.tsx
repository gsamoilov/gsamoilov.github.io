import { useEffect, useRef, useState } from 'preact/hooks';
import { reloadProfile, updateMySettings, type Profile } from '../lib/auth';
import { THEMES } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';
import { checkHandle, getMyStats, saveProfile, searchGames, type FavoriteGame, type MyAchievement, type SearchHit } from '../platform/steamClient';

/** Search box + results with an action button; used for favorites and for picking a game's achievements. */
export function GamePicker({ steamOnly, label, onPick }: { steamOnly?: boolean; label: string; onPick: (h: SearchHit) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return setHits([]);
    let live = true;
    const timer = setTimeout(() => searchGames(t).then((r) => live && setHits(r.results.filter((h) => !steamOnly || h.appid).slice(0, 5)), () => {}), 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);
  return (
    <div class="ed-picker">
      <input class="text-input" type="search" placeholder={label} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      {hits.length > 0 && (
        <ul class="ed-hits">
          {hits.map((h) => (
            <li>
              <button type="button" onClick={() => (onPick(h), setQ(''))}>
                {h.cover ? <img src={h.cover} alt="" width={30} height={40} loading="lazy" /> : <span class="ed-cover" />}
                <span>{h.name}{h.year ? <span class="muted small"> · {h.year}</span> : null}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const coverOf = (f: FavoriteGame) => f.cover || (f.platform === 'steam' ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${f.id}/library_600x900.jpg` : '');

/** Edit profile: everything on your public page except your name and avatar (those always come from Steam). */
export function ProfileEditor({ me, userId, onClose }: { me: Profile; userId: string; onClose: () => void }) {
  const [handle, setHandle] = useState(me.handle ?? '');
  const [handleState, setHandleState] = useState<{ ok: boolean; reason?: string } | null>(null);
  const [bio, setBio] = useState(me.bio ?? '');
  const [favs, setFavs] = useState<FavoriteGame[]>(me.favorite_games ?? []);
  const [mode, setMode] = useState<'rarest' | 'showcase'>(me.showcase_mode ?? 'rarest');
  const [picks, setPicks] = useState<{ appid: number; apiname: string; name: string; icon: string; game: string }[]>(
    (me.showcase ?? []).map((s) => ({ appid: s.appid, apiname: s.apiname, name: s.name, icon: s.icon, game: s.game })),
  );
  const [achGame, setAchGame] = useState<{ appid: number; name: string } | null>(null);
  const [achList, setAchList] = useState<MyAchievement[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, []);

  // live check of the custom link (debounced)
  useEffect(() => {
    const h = handle.trim().toLowerCase();
    if (!h || h === (me.handle ?? '')) return setHandleState(null);
    let live = true;
    const t = setTimeout(() => checkHandle(h).then((r) => live && setHandleState(r), (e: Error) => live && setHandleState({ ok: false, reason: e.message })), 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [handle]);

  useEffect(() => {
    if (!achGame) return setAchList(null);
    let live = true;
    setAchList(null);
    getMyStats(achGame.appid, userId).then((s) => live && setAchList(s.achievements.filter((a) => a.achieved)), () => live && setAchList([]));
    return () => void (live = false);
  }, [achGame?.appid]);

  const togglePick = (a: MyAchievement) => {
    if (!achGame) return;
    const has = picks.some((p) => p.appid === achGame.appid && p.apiname === a.id);
    if (has) setPicks(picks.filter((p) => !(p.appid === achGame.appid && p.apiname === a.id)));
    else if (picks.length < 6) setPicks([...picks, { appid: achGame.appid, apiname: a.id, name: a.name, icon: a.icon, game: achGame.name }]);
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const h = handle.trim().toLowerCase();
      await saveProfile({
        ...(h !== (me.handle ?? '') ? { handle: h || null } : {}),
        bio,
        favorites: favs,
        showcase_mode: mode,
        showcase: picks.map((p) => ({ appid: p.appid, apiname: p.apiname })),
      });
      await reloadProfile();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  const isPublic = me.public_page !== false;
  const theme = me.page_theme ?? 'crimson';
  return (
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker editor" role="dialog" aria-modal="true" aria-labelledby="ed-title" ref={box}>
        <div class="picker-head">
          <h2 id="ed-title">Edit profile</h2>
          <button class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <p class="muted small">Your name and picture come from Steam and can only be changed there.</p>

        <section class="ed-sec">
          <label class="switch-row">
            <input type="checkbox" checked={isPublic} onChange={(e) => updateMySettings({ public_page: (e.target as HTMLInputElement).checked })} />
            <span class="switch" aria-hidden="true" />
            <span><b>Public page</b><span class="muted small"> Anyone can see your page and find you by Steam name in search.</span></span>
          </label>
        </section>

        <section class="ed-sec">
          <h3 class="sub-head">Your link</h3>
          <div class="handle-input">
            <span class="muted">samoilov.org/u/</span>
            <input class="text-input" value={handle} maxLength={20} placeholder={me.steamid} autocomplete="off" spellcheck={false}
              onInput={(e) => setHandle((e.target as HTMLInputElement).value.replace(/\s/g, ''))} aria-describedby="handle-help" />
          </div>
          <p id="handle-help" class={`small ${handleState ? (handleState.ok ? 'ok-text' : 'form-err') : 'muted'}`}>
            {handleState ? (handleState.ok ? 'Available ✓' : handleState.reason) : '3–20 letters, numbers, - or _. Your SteamID link keeps working. You can change it once a week.'}
          </p>
        </section>

        <section class="ed-sec">
          <h3 class="sub-head">Page theme</h3>
          <div class="theme-chooser" role="radiogroup" aria-label="Theme for your public page">
            {THEMES.filter((t) => !t.hubOnly).map((t) => (
              <button role="radio" aria-checked={t.id === theme} class="theme-chip" onClick={() => updateMySettings({ page_theme: t.id })} title={t.blurb}>
                <span class="theme-chip-ic" style={{ background: t.swatch[0] }} dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />
                {t.name}
              </button>
            ))}
          </div>
        </section>

        <section class="ed-sec">
          <h3 class="sub-head">Bio</h3>
          <textarea class="notes bio-input" maxLength={600} value={bio} placeholder="A few words about you and what you play." onInput={(e) => setBio((e.target as HTMLTextAreaElement).value)} />
          <p class="muted small">{bio.length}/600</p>
        </section>

        <section class="ed-sec">
          <h3 class="sub-head">Favorite games ({favs.length}/6)</h3>
          {favs.length > 0 && (
            <ul class="ed-favs">
              {favs.map((f) => (
                <li>
                  {coverOf(f) ? <img src={coverOf(f)} alt="" width={45} height={60} loading="lazy" /> : <span class="ed-cover" />}
                  <span>{f.name}</span>
                  <button class="picker-x" aria-label={`Remove ${f.name}`} onClick={() => setFavs(favs.filter((x) => x !== f))}>✕</button>
                </li>
              ))}
            </ul>
          )}
          {favs.length < 6 && (
            <GamePicker label="Add a favorite game…" onPick={(h) => {
              const f: FavoriteGame = h.appid ? { platform: 'steam', id: String(h.appid), name: h.name, cover: '' } : { platform: 'igdb', id: String(h.igdbId), name: h.name, cover: h.cover };
              if (!favs.some((x) => x.platform === f.platform && x.id === f.id)) setFavs([...favs, f]);
            }} />
          )}
        </section>

        <section class="ed-sec">
          <h3 class="sub-head">Achievements on your page</h3>
          <div class="seg" role="radiogroup">
            <button role="radio" aria-checked={mode === 'rarest'} onClick={() => setMode('rarest')}>Rarest (automatic)</button>
            <button role="radio" aria-checked={mode === 'showcase'} onClick={() => setMode('showcase')}>Pick my own</button>
          </div>
          {mode === 'showcase' && (
            <>
              {picks.length > 0 && (
                <ul class="ed-achs">
                  {picks.map((p) => (
                    <li>
                      {p.icon ? <img src={p.icon} alt="" width={32} height={32} /> : <span class="ach-icon" />}
                      <span><b>{p.name}</b><span class="muted small"> {p.game}</span></span>
                      <button class="picker-x" aria-label={`Remove ${p.name}`} onClick={() => setPicks(picks.filter((x) => x !== p))}>✕</button>
                    </li>
                  ))}
                </ul>
              )}
              <p class="muted small">{picks.length}/6 picked. Choose a Steam game, then tap achievements you've earned.</p>
              <GamePicker steamOnly label={achGame ? `Game: ${achGame.name} (search another)` : 'Choose a Steam game…'} onPick={(h) => setAchGame({ appid: h.appid!, name: h.name })} />
              {achGame && (
                achList === null ? <div class="skel" style={{ height: '44px' }} />
                : achList.length === 0 ? <p class="muted small">No earned achievements found for {achGame.name}.</p>
                : (
                  <div class="ed-ach-grid">
                    {achList.map((a) => {
                      const on = picks.some((p) => p.appid === achGame.appid && p.apiname === a.id);
                      return (
                        <button class={`ed-ach ${on ? 'on' : ''}`} aria-pressed={on} title={`${a.name}${a.description ? `: ${a.description}` : ''}`} onClick={() => togglePick(a)} disabled={!on && picks.length >= 6}>
                          {a.icon ? <img src={a.icon} alt="" width={40} height={40} loading="lazy" /> : <span class="ach-icon" />}
                          <span>{a.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </>
          )}
        </section>

        {err && <p class="form-err">{err}</p>}
        <div class="profile-actions ed-actions">
          <button class="btn btn-primary" onClick={save} disabled={busy || (handleState !== null && !handleState.ok)}>{busy ? 'Saving…' : 'Save'}</button>
          <button class="btn btn-ghost" onClick={onClose}>Cancel</button>
          <a class="btn btn-ghost" href={`/u/${me.handle || me.steamid}`}>View page</a>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import { reloadProfile, updateMySettings, type Profile } from '../lib/auth';
import { menuThemes } from '../lib/theme';
import { moveShowcase, readLayout, SHOWCASES, showcaseInfo, type ShowcaseId } from '../lib/profileLayout';
import { crystalSvg } from '../lib/crystalIcon';
import { checkHandle, getMyStats, saveProfile, searchGames, type FavoriteGame, type MyAchievement, type SearchHit } from '../platform/steamClient';
import { IconTrophy } from './Icons';
import { SYMBOLS, SymbolSvg } from './BadgeIcon';
import { EmojiCropper } from './EmojiCropper';
import { MARKS, wrapSelection } from '../lib/bioFormat';

/** Search box + results with an action button; used for favorites and for picking a game's achievements. */
export function GamePicker({ steamOnly, label, onPick }: { steamOnly?: boolean; label: string; onPick: (h: SearchHit) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  // 'busy' while a search is out, 'none' when it found nothing: the box always says what it's doing
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle');
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return (setHits([]), setState('idle'));
    let live = true;
    setState('busy');
    const timer = setTimeout(() => searchGames(t).then((r) => {
      if (!live) return;
      const list = r.results.filter((h) => !steamOnly || h.appid).slice(0, 5);
      setHits(list);
      setState(list.length ? 'idle' : 'none');
    }, () => live && setState('none')), 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);
  return (
    <div class="ed-picker">
      <span class="search-field">
        <input class="text-input" type="search" placeholder={label} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        {state === 'busy' && <span class="search-busy" role="status" aria-label="Searching" />}
      </span>
      {state === 'none' && <p class="muted small ed-none">No games match “{q.trim()}”.</p>}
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

type Tab = 'general' | 'theme' | 'showcases';

/**
 * Edit profile, laid out like Steam's: General (public switch, link, bio), Theme, and Showcases, where you
 * add, remove and order what's on your page and set each one up in place (favorite games, achievements).
 * Your name and avatar always come from Steam.
 */
export function ProfileEditor({ me, userId, onClose, onSaved, demo }: { me: Profile; userId: string; onClose: () => void; /** after the save and the profile reload */ onSaved?: () => void; /** the signed-out tour: try everything, nothing is saved */ demo?: boolean }) {
  const setSetting = demo ? () => {} : updateMySettings;
  const [tab, setTab] = useState<Tab>('general');
  const [handle, setHandle] = useState(me.handle ?? '');
  const [handleState, setHandleState] = useState<{ ok: boolean; reason?: string } | null>(null);
  const [bio, setBio] = useState(me.bio ?? '');
  const [favs, setFavs] = useState<FavoriteGame[]>(me.favorite_games ?? []);
  const [mode, setMode] = useState<'rarest' | 'showcase'>(me.showcase_mode ?? 'rarest');
  const [picks, setPicks] = useState<{ appid: number; apiname: string; name: string; icon: string; game: string }[]>(
    (me.showcase ?? []).map((s) => ({ appid: s.appid, apiname: s.apiname, name: s.name, icon: s.icon, game: s.game })),
  );
  // site badges live inside the bio box now: 'badges' in the layout is just its on/off switch, kept at the end
  const [layout, setLayoutRaw] = useState<ShowcaseId[]>(() => { const l = readLayout(me.layout); return l.includes('badges') ? [...l.filter((x) => x !== 'badges'), 'badges'] : l; });
  const badgesOn = layout.includes('badges');
  const shown = layout.filter((x) => x !== 'badges');
  const setLayout = (v: ShowcaseId[]) => setLayoutRaw(badgesOn && v.includes('bio') ? [...v, 'badges'] : v);
  const [bioTitle, setBioTitle] = useState(me.bio_title ?? '');
  const [emojis, setEmojis] = useState<{ n: string; d: string }[]>(me.emojis ?? []);
  const [cropping, setCropping] = useState(false);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  /** put :name: where the cursor is in the bio */
  const insertEmoji = (n: string) => {
    const ta = bioRef.current, tag = `:${n}:`;
    const at = ta ? ta.selectionStart : bio.length;
    const next = (bio.slice(0, at) + tag + bio.slice(ta ? ta.selectionEnd : at)).slice(0, 600);
    setBio(next);
    requestAnimationFrame(() => { ta?.focus(); ta?.setSelectionRange(at + tag.length, at + tag.length); });
  };
  /** a formatting button: wrap the selected words in its marker */
  const format = (open: string) => {
    const ta = bioRef.current;
    const r = wrapSelection(bio, ta?.selectionStart ?? bio.length, ta?.selectionEnd ?? bio.length, open, 600);
    if (!r) return;
    setBio(r.value);
    requestAnimationFrame(() => { ta?.focus(); ta?.setSelectionRange(r.start, r.end); });
  };
  const [open, setOpen] = useState<ShowcaseId | null>(null);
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
    if (demo || !h || h === (me.handle ?? '')) return setHandleState(null);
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
        bio_title: bioTitle.trim() || null,
        emojis,
        favorites: favs,
        showcase_mode: mode,
        showcase: picks.map((p) => ({ appid: p.appid, apiname: p.apiname })),
        layout,
      });
      // close as soon as it's saved; the fresh profile arrives in the background
      void reloadProfile().then(onSaved);
      onClose();
      return;
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  const isPublic = me.public_page !== false;
  const themes = menuThemes();
  const themeId = me.page_theme ?? 'crimson';
  const current = themes.find((t) => t.id === themeId) ?? themes[0];
  // a pale theme (Manga) needs dark text on its own colours
  const lightBg = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150; };
  const unused = SHOWCASES.filter((s) => s.id !== 'badges' && !layout.includes(s.id));

  /** What you set up inside a showcase (Steam: you edit a showcase where it sits). */
  const settings = (id: ShowcaseId) => {
    if (id === 'bio') {
      return (
        <>
          <input class="text-input bio-title-input" maxLength={28} value={bioTitle} placeholder="About me" aria-label="Heading over your bio" onInput={(e) => setBioTitle((e.target as HTMLInputElement).value)} />
          <div class="bio-tools" role="toolbar" aria-label="Format the selected text">
            {MARKS.map((m) => (
              <button type="button" class={`bio-tool bt-${m.tag}`} aria-label={m.label} title={`${m.label}: ${m.open}text${m.open}`} onClick={() => format(m.open)}>
                {m.tag === 'b' ? 'B' : m.tag === 'i' ? 'I' : m.tag === 'u' ? 'U' : m.tag === 's' ? 'S' : m.tag === 'sub' ? <>x<sub>2</sub></> : m.tag === 'sup' ? <>x<sup>2</sup></> : '▒'}
              </button>
            ))}
          </div>
          <textarea ref={bioRef} class="notes bio-input" maxLength={600} value={bio} placeholder="A few words about you and what you play." onInput={(e) => setBio((e.target as HTMLTextAreaElement).value)} />
          <p class="muted small">Heading {bioTitle.length}/28 · bio {bio.length}/600</p>
          <div class="ed-emojis">
            <span class="ed-emojis-label">Your emojis <span class="muted small">{emojis.length}/10 · tap one to put it in your bio</span></span>
            <ul class="ed-emoji-list">
              {emojis.map((e) => (
                <li>
                  <button class="ed-emoji" title={`:${e.n}:`} aria-label={`Insert :${e.n}:`} onClick={() => insertEmoji(e.n)}><img src={e.d} alt="" width={28} height={28} /></button>
                  <button class="ed-emoji-x" aria-label={`Delete :${e.n}:`} onClick={() => setEmojis(emojis.filter((x) => x !== e))}>✕</button>
                </li>
              ))}
              {emojis.length < 10 && <li><button class="ed-emoji ed-emoji-add" aria-label="Add an emoji" onClick={() => setCropping(true)}>+</button></li>}
            </ul>
            <details class="ed-symbols">
              <summary>Site symbols <span class="muted small">badge icons and more, usable like emojis</span></summary>
              <ul class="ed-emoji-list">
                {Object.entries(SYMBOLS).map(([n, d]) => (
                  <li><button class="ed-emoji ed-symbol" title={`:${n}:`} aria-label={`Insert :${n}:`} onClick={() => insertEmoji(n)}><SymbolSvg d={d} /></button></li>
                ))}
              </ul>
            </details>
          </div>
          {cropping && <EmojiCropper taken={emojis.map((e) => e.n)} onClose={() => setCropping(false)} onDone={(e) => { setEmojis([...emojis, e]); setCropping(false); insertEmoji(e.n); }} />}
        </>
      );
    }
    if (id === 'favorites') {
      return (
        <>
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
          {favs.length < 6 ? (
            <GamePicker label={`Add a favorite game… (${favs.length}/6)`} onPick={(h) => {
              const f: FavoriteGame = h.appid ? { platform: 'steam', id: String(h.appid), name: h.name, cover: '' } : { platform: 'igdb', id: String(h.igdbId), name: h.name, cover: h.cover };
              if (!favs.some((x) => x.platform === f.platform && x.id === f.id)) setFavs([...favs, f]);
            }} />
          ) : <p class="muted small">6 of 6. Remove one to add another.</p>}
        </>
      );
    }
    if (id === 'achievements') {
      return (
        <>
          <div class="seg" role="radiogroup" aria-label="Which achievements">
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
                        <button class={`ed-ach ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => togglePick(a)} disabled={!on && picks.length >= 6}>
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
        </>
      );
    }
    return null;
  };
  const configurable = (id: ShowcaseId) => id === 'bio' || id === 'favorites' || id === 'achievements';

  return (
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker editor" role="dialog" aria-modal="true" aria-labelledby="ed-title" ref={box}>
        <div class="picker-head">
          <h2 id="ed-title">Edit profile</h2>
          <button class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div class="ed-tabs" role="tablist">
          {([['general', 'General'], ['theme', 'Theme'], ['showcases', 'Showcases']] as const).map(([k, label]) => (
            <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>

        {tab === 'general' && (
          <div class="ed-pane" role="tabpanel">
            <label class="switch-row">
              <input type="checkbox" checked={isPublic} onChange={(e) => setSetting({ public_page: (e.target as HTMLInputElement).checked })} />
              <span class="switch" aria-hidden="true" />
              <span><b>Public page</b><span class="muted small"> Anyone can see it and find you by Steam name.</span></span>
            </label>
            <div class="ed-field">
              <h3 class="sub-head">Your link</h3>
              <div class="handle-input">
                <span class="muted">samoilov.org/u/</span>
                <input class="text-input" value={handle} maxLength={20} placeholder={me.steamid} autocomplete="off" spellcheck={false}
                  onInput={(e) => setHandle((e.target as HTMLInputElement).value.replace(/\s/g, ''))} aria-describedby="handle-help" />
              </div>
              <p id="handle-help" class={`small ${handleState ? (handleState.ok ? 'ok-text' : 'form-err') : 'muted'}`}>
                {handleState ? (handleState.ok ? 'Available ✓' : handleState.reason) : '3–20 letters, numbers, - or _. Changeable once a week.'}
              </p>
            </div>
            <div class="ed-field">
              <h3 class="sub-head">About me</h3>
              {settings('bio')}
            </div>
            <p class="muted small">Your name and picture come from Steam and can only be changed there.</p>
          </div>
        )}

        {tab === 'theme' && (
          <div class="ed-pane" role="tabpanel">
            {/* what visitors see: the chosen theme in its own colours, then every theme to pick from */}
            <div class="pt-now" style={{ background: `radial-gradient(120% 140% at 0% 0%, ${current.swatch[1]}55, ${current.swatch[0]} 70%)`, color: lightBg(current.swatch[0]) ? '#1d1a16' : '#fff' }}>
              <span class="pt-now-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(current, { glow: true }) }} />
              <span class="pt-now-txt">
                <span class="pt-now-label">Your page's theme</span>
                <b>{current.name}</b>
                <span class="pt-now-blurb">{current.blurb}</span>
              </span>
            </div>
            <div class="pt-grid" role="radiogroup" aria-label="Theme for your public page">
              {themes.map((t) => (
                <button role="radio" aria-checked={t.id === themeId} class="pt-tile" onClick={() => setSetting({ page_theme: t.id })}
                  style={{ background: `radial-gradient(circle at 50% 30%, ${t.swatch[1]}40, ${t.swatch[0]} 72%), ${t.swatch[0]}` }}>
                  <span class="pt-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />
                  <span class="pt-name">{t.name}</span>
                </button>
              ))}
            </div>
            <p class="muted small">Visitors see your page in this theme. It changes as soon as you pick one; your own site theme stays as it is.</p>
          </div>
        )}

        {tab === 'showcases' && (
          <div class="ed-pane" role="tabpanel">
            <p class="muted small">What's on your page, top to bottom. Move them, remove them, or add more below.</p>
            <ol class="sc-list">
              {shown.map((id, i) => {
                const info = showcaseInfo(id);
                return (
                  <li class={`sc-item ${open === id ? 'is-open' : ''}`}>
                    <div class="sc-row">
                      <span class="sc-ic" aria-hidden="true">{info.icon}</span>
                      <span class="sc-text"><b>{info.name}</b><span>{info.about}</span></span>
                      {id === 'bio' && (
                        <button class={`sc-btn sc-badges ${badgesOn ? 'on' : ''}`} aria-pressed={badgesOn} title={badgesOn ? 'Site achievements shown next to your bio' : 'Show your site achievements next to your bio'}
                          aria-label="Show site achievements in your bio" onClick={() => setLayoutRaw(badgesOn ? shown : [...shown, 'badges'])}>
                          <IconTrophy class="ic" />
                        </button>
                      )}
                      {configurable(id) && (
                        <button class="sc-btn sc-edit" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>{open === id ? 'Done' : 'Edit'}</button>
                      )}
                      <button class="sc-btn" aria-label={`Move ${info.name} up`} disabled={i === 0} onClick={() => setLayout(moveShowcase(shown, i, -1))}>↑</button>
                      <button class="sc-btn" aria-label={`Move ${info.name} down`} disabled={i === shown.length - 1} onClick={() => setLayout(moveShowcase(shown, i, 1))}>↓</button>
                      <button class="sc-btn sc-remove" aria-label={`Remove ${info.name}`} onClick={() => setLayout(shown.filter((x) => x !== id))}>✕</button>
                    </div>
                    {open === id && <div class="sc-settings">{settings(id)}</div>}
                  </li>
                );
              })}
              {!shown.length && <li class="muted small">Your page is empty. Add a showcase below.</li>}
            </ol>
            {unused.length > 0 && (
              <>
                <h3 class="sub-head">Add a showcase</h3>
                <div class="sc-add">
                  {unused.map((s) => (
                    <button onClick={() => setLayout([...shown, s.id])}>
                      <span aria-hidden="true">{s.icon}</span> {s.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {err && <p class="form-err">{err}</p>}
        <div class="profile-actions ed-actions">
          {demo ? <button class="btn btn-primary" onClick={onClose}>Done (nothing is saved)</button> : <button class="btn btn-primary" onClick={save} disabled={busy || (handleState !== null && !handleState.ok)}>{busy ? 'Saving…' : 'Save'}</button>}
          <button class="btn btn-ghost" onClick={onClose}>Cancel</button>
          <a class="btn btn-ghost" href={`/u/${me.handle || me.steamid}`}>View page</a>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { previewTheme, THEMES } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';
import { callSteam } from '../platform/steamClient';

type IconMode = 'site' | 'avatar' | 'none';
interface HubLink { id: string; label: string; url: string; icon: IconMode; iconUrl: string; refreshIcon?: boolean }
interface Hub { title: string; description: string; avatar: string; theme: string; accent: string; button_style: 'pill' | 'rounded' | 'square' | 'outline'; effects: boolean; links: HubLink[] }

/** Links to samoilov.org itself always show our own save-gem icon (no stale copies from favicon services). */
const ownIcon = (l: HubLink) => {
  try {
    return l.icon === 'site' && /(^|\.)samoilov\.org$/.test(new URL(l.url).hostname) ? '/images/apple-touch-icon.png' : l.iconUrl;
  } catch {
    return l.iconUrl;
  }
};
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ');
const newId = () => Math.random().toString(36).slice(2, 10);

/** The hub itself: picture, title, description and a stack of link buttons. */
function HubView({ hub }: { hub: Hub }) {
  const style = hub.accent
    ? { '--acc-solid': hub.accent, '--acc': `linear-gradient(100deg, ${hub.accent}, ${hub.accent})`, '--acc-rgb': hexRgb(hub.accent), '--accink': '#fff' } as Record<string, string>
    : undefined;
  return (
    <div class={`hub hub-${hub.button_style}`} style={style}>
      {hub.avatar ? <img class="hub-avatar" src={hub.avatar} alt="" width={96} height={96} /> : null}
      {hub.title && <h1 class="hub-title">{hub.title}</h1>}
      {hub.description && <p class="hub-desc">{hub.description}</p>}
      <ul class="hub-links">
        {hub.links.map((l) => (
          <li>
            <a class="hub-link" href={l.url} target="_blank" rel="noopener me">
              {l.icon !== 'none' && (ownIcon(l) ? <img class={`hub-ic ${l.icon === 'avatar' ? 'round' : ''}`} src={ownIcon(l)} alt="" width={28} height={28} /> : <span class="hub-ic" />)}
              <span class="hub-label">{l.label}</span>
            </a>
          </li>
        ))}
      </ul>
      <a class="hub-foot" href="/">samoilov.org</a>
    </div>
  );
}

/** Owner-only editor (the server checks again). Changes preview live; Save stores them. */
export function HubEditor({ hub, onChange, onSaved, onClose }: { hub: Hub; onChange: (h: Hub) => void; onSaved: () => void; onClose: () => void }) {
  const [avatarFrom, setAvatarFrom] = useState<string>('keep');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const set = (patch: Partial<Hub>) => onChange({ ...hub, ...patch });
  const setLink = (i: number, patch: Partial<HubLink>) => set({ links: hub.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const move = (i: number, d: number) => {
    const links = [...hub.links];
    const [x] = links.splice(i, 1);
    links.splice(Math.max(0, Math.min(links.length, i + d)), 0, x);
    set({ links });
  };
  const save = async () => {
    setBusy(true);
    setProblems([]);
    try {
      const r = await callSteam<{ saved: boolean; problems: string[] }>('hub-save', {
        title: hub.title, description: hub.description, theme: hub.theme, accent: hub.accent, buttonStyle: hub.button_style, effects: hub.effects, links: hub.links, avatarFrom,
      });
      setProblems(r.problems ?? []);
      setAvatarFrom('keep');
      onSaved();
    } catch (e) {
      setProblems([(e as Error).message]);
    }
    setBusy(false);
  };

  return (
    <aside class="hub-editor" aria-label="Edit link page">
      <div class="picker-head">
        <h2>Edit /go</h2>
        <button class="picker-x" aria-label="Close editor" onClick={onClose}>✕</button>
      </div>
      <label class="ed-field">Title<input class="text-input" maxLength={60} value={hub.title} onInput={(e) => set({ title: (e.target as HTMLInputElement).value })} /></label>
      <label class="ed-field">Description<textarea class="notes" maxLength={300} value={hub.description} onInput={(e) => set({ description: (e.target as HTMLTextAreaElement).value })} /></label>
      <label class="ed-field">Picture
        <select class="text-input" value={avatarFrom} onChange={(e) => setAvatarFrom((e.target as HTMLSelectElement).value)}>
          <option value="keep">Keep the current one</option>
          <option value="steam">My Steam avatar</option>
          {hub.links.filter((l) => l.icon === 'avatar').map((l) => <option value={`link:${l.id}`}>Profile picture from {l.label || l.url}</option>)}
          <option value="none">No picture</option>
        </select>
      </label>

      <p class="sub-head">Theme</p>
      <div class="theme-chooser">
        {[...THEMES].sort((a, b) => Number(!!b.hubOnly) - Number(!!a.hubOnly)).map((t) => (
          <button class="theme-chip" aria-pressed={t.id === hub.theme} onClick={() => set({ theme: t.id })}>
            <span class="theme-chip-ic" style={{ background: t.swatch[0] }} dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />{t.name}
          </button>
        ))}
      </div>
      <div class="ed-row">
        <label class="ed-field">Accent colour
          <span class="ed-inline">
            <input type="color" value={hub.accent || '#d9445f'} onInput={(e) => set({ accent: (e.target as HTMLInputElement).value })} />
            {hub.accent && <button class="btn btn-ghost btn-sm" onClick={() => set({ accent: '' })}>Use theme colour</button>}
          </span>
        </label>
        <label class="switch-row">
          <input type="checkbox" checked={hub.effects} onChange={(e) => set({ effects: (e.target as HTMLInputElement).checked })} />
          <span class="switch" aria-hidden="true" /><span>Animated background</span>
        </label>
      </div>
      <p class="sub-head">Buttons</p>
      <div class="seg">
        {(['pill', 'rounded', 'square', 'outline'] as const).map((b) => (
          <button role="radio" aria-checked={hub.button_style === b} onClick={() => set({ button_style: b })}>{b[0].toUpperCase() + b.slice(1)}</button>
        ))}
      </div>

      <p class="sub-head">Links ({hub.links.length}/40)</p>
      <ol class="hub-ed-links">
        {hub.links.map((l, i) => (
          <li>
            <div class="ed-inline">
              <input class="text-input" placeholder="Name (e.g. Instagram)" maxLength={60} value={l.label} onInput={(e) => setLink(i, { label: (e.target as HTMLInputElement).value })} />
              <button class="picker-x" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button class="picker-x" title="Move down" disabled={i === hub.links.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button class="picker-x" title="Remove" onClick={() => set({ links: hub.links.filter((_, j) => j !== i) })}>✕</button>
            </div>
            <input class="text-input" placeholder="https://instagram.com/you" value={l.url} onInput={(e) => setLink(i, { url: (e.target as HTMLInputElement).value })} />
            <div class="ed-inline">
              <div class="seg">
                {([['site', 'Site icon'], ['avatar', 'Profile picture'], ['none', 'No icon']] as [IconMode, string][]).map(([m, t]) => (
                  <button role="radio" aria-checked={l.icon === m} onClick={() => setLink(i, { icon: m })}>{t}</button>
                ))}
              </div>
              {l.icon !== 'none' && l.iconUrl && <button class="btn btn-ghost btn-sm" onClick={() => setLink(i, { refreshIcon: true })}>{l.refreshIcon ? 'Will refresh on save' : 'Refresh icon'}</button>}
            </div>
          </li>
        ))}
      </ol>
      {hub.links.length < 40 && <button class="btn btn-ghost btn-sm" onClick={() => set({ links: [...hub.links, { id: newId(), label: '', url: '', icon: 'site', iconUrl: '' }] })}>+ Add link</button>}

      {problems.length > 0 && <ul class="hub-problems">{problems.map((p) => <li class="small">{p}</li>)}</ul>}
      <div class="profile-actions ed-actions">
        <button class="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving… (fetching icons)' : 'Save'}</button>
        <button class="btn btn-ghost" onClick={onClose}>Close</button>
      </div>
      <p class="muted small">Icons and profile pictures are copied to samoilov.org when you save, so visitors never load them from other sites.</p>
    </aside>
  );
}

/** samoilov.org/go: the owner's link hub. Not linked from anywhere; hidden from search engines. */
export function LinkHubPage() {
  const { profile } = useAuth();
  const [hub, setHub] = useState<Hub | null>(null);
  const [draft, setDraft] = useState<Hub | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const isOwner = profile?.role === 'owner';

  const load = async (keepEditing = false) => {
    if (!supabase) return setErr('Not available right now.');
    const { data, error } = await supabase.from('link_hub').select('*').eq('id', 1).maybeSingle();
    if (error || !data) return setErr('Not available right now.');
    setHub(data as Hub);
    // after saving, keep editing the saved version (with its new icons)
    setDraft(keepEditing ? structuredClone(data as Hub) : null);
  };
  useEffect(() => void load(), []);

  const shown = draft ?? hub;
  // page chrome off, no indexing, the hub's own theme; everything restored on the way out
  useEffect(() => {
    document.body.classList.add('hub-mode');
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.body.classList.remove('hub-mode', 'hub-no-fx');
      meta.remove();
      previewTheme(null);
    };
  }, []);
  useEffect(() => {
    if (!shown) return;
    previewTheme(shown.theme);
    document.body.classList.toggle('hub-no-fx', !shown.effects);
    document.title = shown.title || 'samoilov';
  }, [shown?.theme, shown?.effects, shown?.title]);

  if (err) return <div class="hub"><p class="muted">{err}</p></div>;
  if (!shown) return <div class="hub"><div class="spinner" aria-hidden="true" /></div>;
  return (
    <>
      <HubView hub={shown} />
      {isOwner && !editing && <button class="btn btn-primary hub-edit-btn" onClick={() => (setDraft(structuredClone(hub!)), setEditing(true))}>Edit page</button>}
      {isOwner && editing && draft && createPortal(
        <HubEditor hub={draft} onChange={setDraft} onSaved={() => load(true)} onClose={() => (setEditing(false), setDraft(null))} />,
        document.body,
      )}
    </>
  );
}

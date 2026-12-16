import { useState } from 'preact/hooks';
import { modEdit, modRole, type PublicProfile } from '../platform/steamClient';
import { badgeInfo } from '../lib/badges';
import { askConfirm } from './Dialog';

const RANK = { user: 0, mod: 1, owner: 2 } as const;
const REMOVABLE = ['glitched', 'snack', 'nat20', 'theme-hopper', 'wiki-reader', 'explorer', 'night-owl', 'konami', 'sharpshooter', 'golden-berry', 'astral', 'realm'];

/**
 * Moderation tools on a public page, for mods and the owner (the server checks again and logs every action).
 * Mods can act on regular users; the owner on everyone except themselves, and can make or remove mods.
 */
export function ModPanel({ p, myRole, onChanged }: { p: PublicProfile; myRole: 'mod' | 'owner'; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [bio, setBio] = useState(p.bio);
  const [editingBio, setEditingBio] = useState(false);
  const id = p.handle || p.steamid;
  if (RANK[myRole] <= RANK[p.role]) return null;

  const run = async (label: string, f: () => Promise<unknown>, confirmText?: string) => {
    if (confirmText && !(await askConfirm(confirmText))) return;
    setBusy(true);
    setMsg(null);
    try {
      await f();
      setMsg(`${label}: done.`);
      onChanged();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  const removable = p.badges.filter((b) => REMOVABLE.includes(b));

  return (
    <section class="card pad mod-panel" aria-label="Moderation">
      <h2 class="sub-head">⚑ Moderation <span class="muted small">· {p.name}{p.hidden ? ' · not visible to the public' : ''}{p.modHidden ? ' (hidden by a moderator)' : ''}</span></h2>
      <div class="profile-actions">
        {p.handle && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Link reset', () => modEdit(id, 'reset-handle'), `Remove the custom link “${p.handle}”? Their SteamID link keeps working.`)}>Reset link</button>}
        <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEditingBio(!editingBio)}>Edit bio</button>
        {p.bio && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Bio cleared', () => modEdit(id, 'set-bio', { bio: '' }), 'Clear their bio?')}>Clear bio</button>}
        {p.favorites.length > 0 && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Favorites cleared', () => modEdit(id, 'clear-favorites'), 'Clear their favorite games?')}>Clear favorites</button>}
        {(p.emojis?.length ?? 0) > 0 && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Emojis cleared', () => modEdit(id, 'clear-emojis'), 'Remove all their custom emojis?')}>Clear emojis</button>}
        {p.showcase.length > 0 && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Showcase cleared', () => modEdit(id, 'clear-showcase'), 'Clear their showcased achievements?')}>Clear showcase</button>}
        <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Lists cleared', () => modEdit(id, 'clear-wishlist'), 'Clear their wishlist and hand-added games?')}>Clear wishlist &amp; added games</button>
        {removable.length > 0 && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Badges removed', () => modEdit(id, 'remove-badges', { badges: removable }), `Remove ${removable.map((b) => badgeInfo(b)?.name ?? b).join(', ')}?`)}>Remove fun badges</button>}
        {p.modHidden
          ? <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Page visible again', () => modEdit(id, 'unhide'))}>Unhide page</button>
          : <button class="btn btn-ghost btn-sm mod-danger" disabled={busy} onClick={() => run('Page hidden', () => modEdit(id, 'hide'), 'Hide this page from everyone (and from search)? They can’t turn it back on themselves.')}>Hide page</button>}
        {myRole === 'owner' && (p.role === 'mod'
          ? <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('No longer a mod', () => modRole(id, 'user'), `Remove ${p.name} as moderator?`)}>Remove moderator</button>
          : <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('Now a moderator', () => modRole(id, 'mod'), `Make ${p.name} a moderator? They'll be able to edit other users' pages.`)}>Make moderator</button>)}
      </div>
      {editingBio && (
        <div class="mod-bio">
          <textarea class="notes bio-input" maxLength={600} value={bio} onInput={(e) => setBio((e.target as HTMLTextAreaElement).value)} />
          <button class="btn btn-primary btn-sm" disabled={busy} onClick={() => run('Bio saved', () => modEdit(id, 'set-bio', { bio }))}>Save bio</button>
        </div>
      )}
      {msg && <p class="small muted">{msg}</p>}
      <p class="muted small">Every action is logged.</p>
    </section>
  );
}

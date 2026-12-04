/**
 * samoilov.org/go link hub: saving (owner only). Links are checked, and each link's icon (the site's favicon or the
 * account's profile picture) is fetched once here and stored in our own `hub` bucket, so visitors never load
 * third-party images and we don't hit rate limits.
 */
import type { adminClient } from '../_shared/clients.ts';
import { HttpError } from './logic.ts';
import { roleOf } from './mod.ts';

type Db = ReturnType<typeof adminClient>;
export type IconMode = 'site' | 'avatar' | 'none';
export interface HubLink { id: string; label: string; url: string; icon: IconMode; iconUrl: string }

const THEMES = new Set(['crimson', 'abyss', 'void', 'frost', 'autumn', 'synthwave', 'cyberpunk', 'anime', 'manga', 'terminal', 'lofi', 'underground']);

/** https URL, no credentials, no localhost/IPs; returns the normalised URL or null. Exported for tests. */
export function safeUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(String(raw).trim().replace(/^(?!https?:\/\/)/i, 'https://'));
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || h === 'localhost' || /^[\d.]+$/.test(h) || h.includes(':')) return null;
  u.protocol = 'https:';
  const s = u.toString();
  return s.length <= 500 ? s : null;
}

/** Which unavatar.io provider + username a profile URL points at (for "use the account's picture"). Exported for tests. */
export function avatarSource(url: string): { provider: string; user: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|mobile)\./, '').toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);
  const first = (parts[0] ?? '').replace(/^@/, '');
  const ok = (provider: string, user: string) => (/^[A-Za-z0-9._-]{1,64}$/.test(user) ? { provider, user } : null);
  switch (host) {
    case 'instagram.com': return ok('instagram', first);
    case 'tiktok.com': return ok('tiktok', first);
    case 'x.com': case 'twitter.com': return ok('x', first);
    case 'youtube.com': return parts[0]?.startsWith('@') ? ok('youtube', first) : null;
    case 'github.com': return ok('github', first);
    case 'gitlab.com': return ok('gitlab', first);
    case 'twitch.tv': return ok('twitch', first);
    case 'reddit.com': return parts[0] === 'user' || parts[0] === 'u' ? ok('reddit', parts[1] ?? '') : null;
    case 'soundcloud.com': return ok('soundcloud', first);
    case 't.me': case 'telegram.me': return ok('telegram', first);
    case 'bsky.app': return parts[0] === 'profile' ? ok('bluesky', parts[1] ?? '') : null;
    case 'deviantart.com': return ok('deviantart', first);
    case 'dribbble.com': return ok('dribbble', first);
    default: return null;
  }
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico' };

/** Download an image (≤1 MB, raster only) and keep a copy in the hub bucket; returns its public URL. */
async function storeImage(db: Db, src: string, name: string): Promise<string> {
  const r = await fetch(src, { redirect: 'follow', headers: { 'User-Agent': 'samoilov.org link hub' } });
  const type = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (!r.ok || !EXT[type]) throw new Error(`image ${r.status} ${type}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length > 1048576 || bytes.length < 50) throw new Error('image size');
  const path = `${name}.${EXT[type]}`;
  const { error } = await db.storage.from('hub').upload(path, bytes, { contentType: type, upsert: true });
  if (error) throw new Error(error.message);
  // cache-busting query so a changed picture shows right away
  return `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/hub/${path}?v=${Date.now()}`;
}

/**
 * The icon a page declares for itself (apple-touch-icon first, then the biggest PNG/ICO icon), from its HTML.
 * Exported for tests.
 */
export function declaredIcon(html: string, pageUrl: string): string | null {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1] ?? '';
  const cands = links
    .map((tag) => ({ rel: attr(tag, 'rel').toLowerCase(), href: attr(tag, 'href'), type: attr(tag, 'type').toLowerCase(), size: parseInt(attr(tag, 'sizes')) || 0 }))
    .filter((c) => c.href && /(^|\s)(apple-touch-icon|icon)(\s|$)/.test(c.rel) && !c.type.includes('svg') && !/\.svg(\?|$)/i.test(c.href) && !c.href.startsWith('data:'));
  cands.sort((a, b) => Number(b.rel.includes('apple-touch-icon')) - Number(a.rel.includes('apple-touch-icon')) || b.size - a.size);
  if (!cands.length) return null;
  try {
    const u = new URL(cands[0].href, pageUrl);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The site's own icon if its page declares one (fresh, usually bigger); Google's favicon service otherwise. */
async function siteIconSrc(url: string): Promise<string> {
  const google = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(url).hostname)}&sz=128`;
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (samoilov.org link hub)', Accept: 'text/html' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('html')) return google;
    const html = (await r.text()).slice(0, 300_000);
    return declaredIcon(html, r.url || url) ?? google;
  } catch {
    return google;
  }
}

const iconSrc = (l: { url: string; icon: IconMode }) => {
  if (l.icon === 'site') return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(l.url).hostname)}&sz=128`;
  if (l.icon === 'avatar') {
    const a = avatarSource(l.url);
    return a ? `https://unavatar.io/${a.provider}/${encodeURIComponent(a.user)}?fallback=false` : null;
  }
  return null;
};

export async function saveHub(db: Db, userId: string, body: any) {
  if ((await roleOf(db, userId)) !== 'owner') throw new HttpError(403, 'Only the owner can edit this page.');
  const { data: cur } = await db.from('link_hub').select('links, avatar').eq('id', 1).maybeSingle();
  const old = new Map(((cur?.links ?? []) as HubLink[]).map((l) => [l.id, l]));

  const rawLinks = Array.isArray(body?.links) ? body.links.slice(0, 40) : [];
  const links: HubLink[] = [];
  const problems: string[] = [];
  for (const [i, l] of rawLinks.entries()) {
    const url = safeUrl(l?.url ?? '');
    const label = String(l?.label ?? '').trim().slice(0, 60);
    if (!url) {
      problems.push(`Link ${i + 1}: that address doesn't look right.`);
      continue;
    }
    const icon: IconMode = l?.icon === 'avatar' || l?.icon === 'none' ? l.icon : 'site';
    const id = /^[a-z0-9]{4,16}$/.test(String(l?.id ?? '')) ? String(l.id) : Math.random().toString(36).slice(2, 10);
    const prev = old.get(id);
    let iconUrl = prev && prev.url === url && prev.icon === icon && !l?.refreshIcon ? prev.iconUrl : '';
    if (!iconUrl && icon !== 'none') {
      const src = icon === 'site' ? await siteIconSrc(url) : iconSrc({ url, icon });
      if (!src) problems.push(`${label || url}: profile pictures work for Instagram, TikTok, X, YouTube (@handle), Twitch, GitHub, Reddit, Bluesky, SoundCloud and Telegram links. Using the site icon instead.`);
      try {
        iconUrl = await storeImage(db, src ?? (await siteIconSrc(url)), `${id}-${icon}`).catch(async (e) => {
          // the declared icon failed (too big, wrong type…): Google's favicon is the last resort
          if (icon !== 'site') throw e;
          return storeImage(db, iconSrc({ url, icon: 'site' })!, `${id}-site`);
        });
      } catch {
        if (icon === 'avatar') {
          problems.push(`${label || url}: couldn't get the profile picture right now (the picture service may be busy). Showing the site icon; try “refresh icon” later.`);
          iconUrl = await storeImage(db, await siteIconSrc(url), `${id}-site`).catch(() => '');
        }
      }
    }
    links.push({ id, label: label || new URL(url).hostname.replace(/^www\./, ''), url, icon, iconUrl });
  }

  // page picture: your Steam avatar, or the picture of one of the links
  let avatar = String(cur?.avatar ?? '');
  if (body?.avatarFrom === 'steam') {
    const { data: p } = await db.from('profiles').select('avatar_url').eq('id', userId).maybeSingle();
    avatar = String(p?.avatar_url ?? '');
  } else if (typeof body?.avatarFrom === 'string' && body.avatarFrom.startsWith('link:')) {
    avatar = links.find((l) => l.id === body.avatarFrom.slice(5))?.iconUrl ?? avatar;
  } else if (body?.avatarFrom === 'none') {
    avatar = '';
  }

  const accent = /^#[0-9a-f]{6}$/i.test(String(body?.accent ?? '')) ? String(body.accent).toLowerCase() : '';
  const patch = {
    title: String(body?.title ?? '').trim().slice(0, 60),
    description: String(body?.description ?? '').trim().slice(0, 300),
    theme: THEMES.has(body?.theme) ? body.theme : 'crimson',
    accent,
    button_style: ['pill', 'rounded', 'square', 'outline'].includes(body?.buttonStyle) ? body.buttonStyle : 'pill',
    effects: body?.effects !== false,
    links,
    avatar,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db.from('link_hub').update(patch).eq('id', 1);
  if (error) throw new HttpError(500, 'Couldn’t save the page.');
  return { saved: true, problems };
}

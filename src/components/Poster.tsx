import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { steamArt } from '../platform/steam';
import { getLogo, getSteamArt } from '../platform/steamClient';
import { useAsync } from '../lib/useAsync';

interface Props {
  appid: number;
  name: string;
  tint?: [string, string];
  href?: string;
  caption?: boolean;
  badge?: ComponentChildren;
  /** along the cover's bottom edge (platform marks) */
  foot?: ComponentChildren;
  eager?: boolean;
  /** explicit cover image (non-Steam games); default is the Steam cover for `appid` */
  src?: string;
}

/** games whose plain Steam art turned out to be a grey stand-in: their other pictures go straight to the hashed paths */
const hashed = new Set<number>();
/** The server knows this game's plain art is a stand-in (wishlist): go straight to the hashed paths. */
export const markHashed = (appid: number) => void hashed.add(appid);

/** 2:3 cover art with a designed fallback tile (Steam has no portrait art for some games). */
// keyed by game: the pictures a tile found (hashed art, fallbacks) are state, and must not stay with the tile when a list shifts
export const Poster = (p: Props) => <PosterArt key={`${p.appid}|${p.src}`} {...p} />;
function PosterArt({ appid, name, tint = ['#1a1f2e', '#0a0c12'], href, caption = true, badge, foot, eager, src }: Props) {
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>(src === '' ? 'failed' : 'loading');
  // newer Steam games only have their cover at a hashed path: ask the server for it once the plain one fails
  const [alt, setAlt] = useState<string | null>(null);
  const failed = () => {
    if (src !== undefined || alt || !(appid > 0)) return setState('failed');
    getSteamArt(appid).then((a) => (a?.cover ? setAlt(a.cover) : setState('failed')), () => setState('failed'));
  };
  const inner = (
    <>
      <div class="poster" style={{ background: `linear-gradient(160deg, ${tint[0]}, ${tint[1]})` }}>
        {badge && <div class="badge">{badge}</div>}
        {foot && <div class="poster-foot">{foot}</div>}
        {state !== 'ok' && <div class="fallback" aria-hidden="true">{name}</div>}
        {state !== 'failed' && (
          <img
            src={alt ?? src ?? steamArt(appid).cover}
            alt={`${name} cover art`}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            width={600}
            height={900}
            class={state === 'ok' ? 'loaded' : ''}
            // Steam answers a missing plain cover with a grey 300×450 stand-in (not a 404); the real one is 600×900
            onLoad={(e) => (!alt && src === undefined && (e.currentTarget as HTMLImageElement).naturalWidth === 300 ? (hashed.add(appid), failed()) : setState('ok'))}
            onError={failed}
          />
        )}
      </div>
      {caption && <div class="poster-caption">{name}</div>}
    </>
  );
  return href ? <a href={href} aria-label={name}>{inner}</a> : <div>{inner}</div>;
}

/**
 * A Steam picture (hero banner or small capsule) that tries Steam's hashed path when the plain URL 404s,
 * then shows `fallback` (or nothing) if neither exists.
 */
type SteamImgProps = { appid: number; kind: 'hero' | 'capsule' | 'header'; fallback?: ComponentChildren } & Record<string, unknown>;
export const SteamImg = (p: SteamImgProps) => <SteamImgArt key={`${p.appid}|${p.kind}`} {...p} />;
function SteamImgArt({ appid, kind, fallback = null, ...img }: SteamImgProps) {
  const plain = kind === 'capsule' ? `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/capsule_184x69.jpg` : steamArt(appid)[kind];
  const [url, setUrl] = useState<string | null>(hashed.has(appid) ? null : plain);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (hashed.has(appid)) getSteamArt(appid).then((a) => (setTried(true), setUrl(a?.[kind] ?? null)), () => setUrl(null));
  }, [appid]);
  if (!url) return <>{fallback}</>;
  const onError = () => {
    if (tried) return setUrl(null);
    setTried(true);
    getSteamArt(appid).then((a) => setUrl(a?.[kind] ?? null), () => setUrl(null));
  };
  // the cover may have found out (after this loaded) that the plain pictures are grey stand-ins
  return <img {...img} src={url} onError={onError} onLoad={() => hashed.has(appid) && !tried && onError()} />;
}

/** The empty side of a cover-only card: the game's logo (SteamGridDB, by name), or its name, and a line of `meta`. */
function CapLogo({ name, meta }: { name: string; meta?: string }) {
  const logo = useAsync(() => getLogo({ name }).catch(() => null), [name]);
  const url = logo.status === 'ok' ? logo.data : null;
  return (
    <span class="cap-side">
      {url ? <img class="cap-logo" src={url} alt="" loading="lazy" decoding="async" /> : logo.status !== 'loading' && <b class="cap-side-name">{name}</b>}
      {meta && <small>{meta}</small>}
    </span>
  );
}

/**
 * A wide game card for showcases that fill their row (favourites, playing lately): Steam's landscape header art,
 * or for a cover-only game (consoles, added by hand) the cover over a blurred copy of itself. Title and whatever
 * is passed (playtime) underneath.
 */
export function Capsule({ appid, src, name, href, badge, corner, meta, children }: { appid: number; src?: string; name: string; href: string; badge?: ComponentChildren; corner?: ComponentChildren; meta?: string; children?: ComponentChildren }) {
  const fb = <span class="cap-fallback">{name}</span>;
  return (
    <div class="capsule">
      <a class="cap-art" href={href} aria-label={name}>
        {src === undefined && appid > 0 ? (
          <SteamImg appid={appid} kind="header" alt="" loading="lazy" decoding="async" fallback={fb} />
        ) : src ? (
          <>
            <img class="cap-blur" src={src} alt="" loading="lazy" decoding="async" />
            <img class="cap-cover" src={src} alt="" loading="lazy" decoding="async" />
            <CapLogo name={name} meta={meta} />
          </>
        ) : fb}
        {badge && <div class="badge">{badge}</div>}
        {corner && <div class="cap-corner">{corner}</div>}
      </a>
      <div class="cap-info">
        <a class="cap-title" href={href}>{name}</a>
        {children}
      </div>
    </div>
  );
}

import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { steamArt } from '../platform/steam';
import { getSteamArt } from '../platform/steamClient';

interface Props {
  appid: number;
  name: string;
  tint?: [string, string];
  href?: string;
  caption?: boolean;
  badge?: ComponentChildren;
  eager?: boolean;
  /** explicit cover image (non-Steam games); default is the Steam cover for `appid` */
  src?: string;
}

/** 2:3 cover art with a designed fallback tile (Steam has no portrait art for some games). */
export function Poster({ appid, name, tint = ['#1a1f2e', '#0a0c12'], href, caption = true, badge, eager, src }: Props) {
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
            onLoad={() => setState('ok')}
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
export function SteamImg({ appid, kind, fallback = null, ...img }: { appid: number; kind: 'hero' | 'capsule'; fallback?: ComponentChildren } & Record<string, unknown>) {
  const plain = kind === 'hero' ? steamArt(appid).hero : `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/capsule_184x69.jpg`;
  const [url, setUrl] = useState<string | null>(plain);
  const [tried, setTried] = useState(false);
  if (!url) return <>{fallback}</>;
  const onError = () => {
    if (tried) return setUrl(null);
    setTried(true);
    getSteamArt(appid).then((a) => setUrl(a?.[kind] ?? null), () => setUrl(null));
  };
  return <img {...img} src={url} onError={onError} />;
}

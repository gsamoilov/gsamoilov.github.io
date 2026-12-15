import { useEffect, useState } from 'preact/hooks';
import { trimmedLogo } from '../lib/trimImage';
import { getLogo } from '../platform/steamClient';

const steamLogoUrls = (appid: number) => [
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/logo.png`,
  `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/logo.png`,
];

/** Tries an image URL: resolves the URL if it loads, null if not. */
const loads = (url: string) =>
  new Promise<string | null>((res) => {
    const i = new Image();
    i.onload = () => res(url);
    i.onerror = () => res(null);
    i.src = url;
  });

/**
 * The game's own logo in place of the title, trimmed to its visible part so every logo sits the same size.
 * Steam's library logo first, then SteamGridDB (also for non-Steam games, by name), then plain text.
 */
export function GameTitle({ appid, name }: { appid: number | null; name: string }) {
  const [src, setSrc] = useState<string | null | undefined>(undefined); // undefined = still looking
  useEffect(() => {
    if (!name) return;
    let live = true;
    setSrc(undefined);
    (async () => {
      // Steam's logo first; a grey stand-in box (newer games) counts as none, then SteamGridDB
      for (const u of appid ? steamLogoUrls(appid) : []) {
        if (!(await loads(u))) continue;
        const trimmed = await trimmedLogo(u);
        if (trimmed === false) break;
        return live && setSrc(trimmed ?? u);
      }
      const found = await getLogo(appid ? { appid } : { name }).catch(() => null);
      if (!found) return live && setSrc(null);
      const trimmed = await trimmedLogo(found);
      if (live) setSrc(trimmed || found);
    })();
    return () => void (live = false);
  }, [appid, name]);

  if (!name) return <h1><span class="skel" style={{ display: 'inline-block', width: '8ch', height: '1em' }} /></h1>;
  if (src === null) return <h1>{name}</h1>;
  if (src === undefined) return <h1 class="game-logo is-loading" aria-label={name}><span class="skel game-logo-skel" /></h1>;
  return (
    <h1 class="game-logo">
      <img src={src} alt={name} />
    </h1>
  );
}

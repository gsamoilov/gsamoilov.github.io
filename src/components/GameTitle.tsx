import { useEffect, useState } from 'preact/hooks';

const logoUrls = (appid: number) => [
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/logo.png`,
  `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/logo.png`,
];

/** The game's own logo (Steam's transparent library logo) in place of the title; falls back to text. */
export function GameTitle({ appid, name }: { appid: number | null; name: string }) {
  const urls = appid ? logoUrls(appid) : [];
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [appid]);
  if (!name) return <h1><span class="skel" style={{ display: 'inline-block', width: '8ch', height: '1em' }} /></h1>;
  if (i >= urls.length) return <h1>{name}</h1>;
  return (
    <h1 class="game-logo">
      <img src={urls[i]} alt={name} onError={() => setI(i + 1)} />
    </h1>
  );
}

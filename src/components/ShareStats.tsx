import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { CARD_TILES, DEFAULT_CARD, drawStatsCard, shareOrDownload, type CardOptions, type CardTile } from '../lib/shareCard';
import type { GamingStats, ProfileStats } from '../platform/steamClient';
import { IconShare } from './Icons';

type OkStats = Extract<ProfileStats, { state: 'ok' }>;
const KEY = 'samoilov:share-card';

function load(): CardOptions {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (o && Array.isArray(o.tiles) && ['top', 'rarest', 'none'].includes(o.list)) return { tiles: o.tiles, list: o.list, platforms: !!o.platforms };
  } catch { /* bad JSON: defaults */ }
  return DEFAULT_CARD;
}

/** Share stats: pick what's on the card, see it, then share (phones) or download it. */
export function ShareStats({ s, name, avatar, combined, onClose }: { s: OkStats; name: string; avatar: string; combined?: GamingStats; onClose: () => void }) {
  const [o, setO] = useState<CardOptions>(load);
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(o));
    let live = true, url = '';
    drawStatsCard(s, name, avatar, combined, o)
      .then((blob) => { if (live) setImg({ blob, url: (url = URL.createObjectURL(blob)) }); })
      .catch(() => live && setState('error'));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [o]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const tile = (id: CardTile) => setO({ ...o, tiles: o.tiles.includes(id) ? o.tiles.filter((t) => t !== id) : [...o.tiles, id] });
  const share = async () => {
    if (!img) return;
    setState('busy');
    try { await shareOrDownload(img.blob); onClose(); } catch { setState('error'); }
  };

  return createPortal(
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker share-card-ed" role="dialog" aria-modal="true" aria-labelledby="sc-title">
        <div class="picker-head">
          <h2 id="sc-title">Share your stats</h2>
          <button class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div class="sc-body">
          <div class="sc-preview">{img ? <img src={img.url} alt="Your stats card" width={1080} height={1350} /> : <div class="skel" />}</div>
          <div class="sc-opts">
            <h3 class="sub-head">Numbers</h3>
            <div class="sc-chips">
              {CARD_TILES.map((t) => <button class={`chip-tog ${o.tiles.includes(t.id) ? 'on' : ''}`} aria-pressed={o.tiles.includes(t.id)} onClick={() => tile(t.id)}>{t.label}</button>)}
            </div>
            <label class="switch-row">
              <input type="checkbox" checked={o.platforms} onChange={(e) => setO({ ...o, platforms: (e.target as HTMLInputElement).checked })} />
              <span class="switch" aria-hidden="true" />
              <span><b>Hours by platform</b></span>
            </label>
            <h3 class="sub-head">List</h3>
            <div class="seg" role="radiogroup" aria-label="List on the card">
              {([['top', 'Most played'], ['rarest', 'Rarest'], ['none', 'None']] as const).map(([id, l]) => (
                <button role="radio" aria-checked={o.list === id} onClick={() => setO({ ...o, list: id })}>{l}</button>
              ))}
            </div>
            <p class="set-help">The card uses your current site theme's colours.</p>
            {state === 'error' && <p class="form-err">Couldn't create the image.</p>}
            <button class="btn btn-primary" onClick={share} disabled={!img || state === 'busy'}><IconShare class="ic" /> {state === 'busy' ? 'Sharing…' : 'Share or save'}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

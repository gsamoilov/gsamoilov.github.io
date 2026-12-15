import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { CARD_LISTS, CARD_TILES, DEFAULT_CARD, drawStatsCard, shareOrDownload, type CardOptions } from '../lib/shareCard';
import { useMenuThemes } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';
import type { GamingStats, ProfileStats } from '../platform/steamClient';
import { IconShare } from './Icons';

type OkStats = Extract<ProfileStats, { state: 'ok' }>;
const KEY = 'samoilov:share-card';

function load(): CardOptions {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    // anything saved by an older version just fills in from the defaults
    if (o && typeof o === 'object') return { ...DEFAULT_CARD, ...o, lists: Array.isArray(o.lists) ? o.lists : DEFAULT_CARD.lists };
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

  const themes = useMenuThemes();
  const toggle = <K extends 'tiles' | 'lists'>(k: K, id: CardOptions[K][number]) =>
    setO({ ...o, [k]: (o[k] as string[]).includes(id) ? (o[k] as string[]).filter((t) => t !== id) : [...o[k], id] });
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
          <div class="sc-preview">{img ? <img src={img.url} alt="Your stats card" /> : <div class="skel" />}</div>
          <div class="sc-opts">
            <h3 class="sub-head">Numbers</h3>
            <div class="sc-chips">
              {CARD_TILES.map((t) => <button class={`chip-tog ${o.tiles.includes(t.id) ? 'on' : ''}`} aria-pressed={o.tiles.includes(t.id)} onClick={() => toggle('tiles', t.id)}>{t.label}</button>)}
            </div>
            <label class="switch-row">
              <input type="checkbox" checked={o.platforms} onChange={(e) => setO({ ...o, platforms: (e.target as HTMLInputElement).checked })} />
              <span class="switch" aria-hidden="true" />
              <span><b>Hours by platform</b></span>
            </label>
            <h3 class="sub-head">Lists</h3>
            <div class="sc-chips">
              {CARD_LISTS.map((l) => <button class={`chip-tog ${o.lists.includes(l.id) ? 'on' : ''}`} aria-pressed={o.lists.includes(l.id)} onClick={() => toggle('lists', l.id)}>{l.label}</button>)}
            </div>
            <h3 class="sub-head">Colours</h3>
            <div class="sc-themes" role="radiogroup" aria-label="Card colours" style={{ gridTemplateColumns: `repeat(${1 + Math.ceil(themes.length / 2)}, minmax(0, 1fr))` }}>
              <button role="radio" aria-checked={!o.theme} class="sc-theme sc-theme-site" onClick={() => setO({ ...o, theme: '' })}>Site</button>
              {themes.map((t) => (
                <button role="radio" aria-checked={o.theme === t.id} class="sc-theme" title={t.name} aria-label={t.name} onClick={() => setO({ ...o, theme: t.id })}
                  style={{ background: `radial-gradient(circle at 50% 30%, ${t.swatch[1]}55, ${t.swatch[0]} 72%), ${t.swatch[0]}` }}>
                  <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />
                </button>
              ))}
            </div>
            <h3 class="sub-head">Style</h3>
            <div class="seg" role="radiogroup" aria-label="Corners">
              {([['rounded', 'Rounded'], ['square', 'Square'], ['pill', 'Pill']] as const).map(([id, l]) => (
                <button role="radio" aria-checked={o.shape === id} onClick={() => setO({ ...o, shape: id })}>{l}</button>
              ))}
            </div>
            <div class="seg" role="radiogroup" aria-label="Fill">
              {([['glass', 'Glass'], ['solid', 'Solid'], ['outline', 'Outline']] as const).map(([id, l]) => (
                <button role="radio" aria-checked={o.fill === id} onClick={() => setO({ ...o, fill: id })}>{l}</button>
              ))}
            </div>
            {state === 'error' && <p class="form-err">Couldn't create the image.</p>}
            <button class="btn btn-primary" onClick={share} disabled={!img || state === 'busy'}><IconShare class="ic" /> {state === 'busy' ? 'Sharing…' : 'Share or save'}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

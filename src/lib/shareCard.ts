/** Draws the profile stats card as a PNG, 1080 wide and as tall as what's on it (good for phone sharing). */
import type { GamingStats, ProfileStats } from '../platform/steamClient';

type OkStats = Extract<ProfileStats, { state: 'ok' }>;
const W = 1080;
const FONT = '"Outfit", system-ui, sans-serif';
const HEAD = '"Chakra Petch", "Outfit", sans-serif';
const NUM = '"Unbounded", "Outfit", sans-serif';

const hours = (min: number) => Math.round(min / 60).toLocaleString('en-US');

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous'; // without CORS the canvas couldn't be exported, so we skip the image
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
    setTimeout(() => resolve(null), 4000);
  });
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export type CardTile = 'playtime' | 'games' | 'achievements' | 'perfect' | 'completion' | 'owned' | 'rarest' | 'perGame';
export type CardList = 'top' | 'rarest';
export interface CardOptions {
  tiles: CardTile[];
  /** lists under the numbers, any of them */
  lists: CardList[];
  /** hours on Steam / PlayStation / Xbox, under the numbers */
  platforms: boolean;
  /** whose colours: a theme id, or '' for the site theme you're on */
  theme: string;
  shape: 'rounded' | 'square' | 'pill';
  fill: 'glass' | 'solid' | 'outline';
}
export const CARD_TILES: { id: CardTile; label: string }[] = [
  { id: 'playtime', label: 'Hours played' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'perfect', label: 'Perfect games' },
  { id: 'games', label: 'Games played' },
  { id: 'completion', label: 'Avg completion' },
  { id: 'rarest', label: 'Rarest unlock' },
  { id: 'perGame', label: 'Hours per game' },
  { id: 'owned', label: 'Games owned' },
];
export const CARD_LISTS: { id: CardList; label: string }[] = [
  { id: 'top', label: 'Most played' },
  { id: 'rarest', label: 'Rarest achievements' },
];
export const DEFAULT_CARD: CardOptions = { tiles: ['playtime', 'achievements', 'perfect', 'games'], lists: ['top'], platforms: true, theme: '', shape: 'rounded', fill: 'glass' };

/** A theme's colours (the one you're on when id is ''), read from the stylesheet so the card matches the site. */
function themeColours(id: string) {
  const probe = document.createElement('div');
  if (id) probe.dataset.theme = id;
  probe.style.display = 'none';
  (id ? document.body : document.documentElement).appendChild(probe);
  const cs = getComputedStyle(id ? probe : document.documentElement);
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d;
  const out = { bg: `rgb(${v('--bg-rgb', '12,6,7')})`, bgRgb: v('--bg-rgb', '12,6,7'), acc: v('--acc-solid', '#e2323f'), accRgb: v('--acc-rgb', '226,50,63'), ink: v('--ink', '#f6eaeb'), soft: v('--ink-soft', '#c9b3b6') };
  probe.remove();
  return out;
}

export async function drawStatsCard(stats: OkStats, name: string, avatarUrl: string, combined?: GamingStats, opts: CardOptions = DEFAULT_CARD): Promise<Blob> {
  await Promise.all([
    ...['400', '600', '700'].map((w) => document.fonts?.load(`${w} 40px "Outfit"`).catch(() => null)),
    document.fonts?.load('700 40px "Chakra Petch"').catch(() => null),
    document.fonts?.load('600 40px "Unbounded"').catch(() => null),
  ]);
  const c = themeColours(opts.theme);
  // the content is drawn first on a tall see-through sheet; the card is then cut to fit what was picked
  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = 2000;
  const ctx = sheet.getContext('2d')!;
  const rad = (h: number, r: number) => (opts.shape === 'square' ? 4 : opts.shape === 'pill' ? h / 2 : r);
  /** a tile or row; hero = the first number, which gets the strongest look */
  const panel = (x: number, y: number, w: number, h: number, r = 24, a = 0.06, hero = false) => {
    roundRect(ctx, x, y, w, h, rad(h, r));
    if (opts.fill === 'outline') {
      ctx.strokeStyle = hero ? c.acc : `rgba(${c.accRgb},0.55)`;
      ctx.lineWidth = 3;
      ctx.stroke();
      return;
    }
    ctx.fillStyle = opts.fill === 'solid' ? (hero ? c.acc : `rgba(${c.accRgb},0.2)`) : `rgba(255,255,255,${a})`;
    ctx.fill();
    if (opts.fill === 'glass') {
      ctx.strokeStyle = `rgba(${c.accRgb},0.28)`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };

  // header: avatar + name
  const avatar = await loadImage(avatarUrl);
  const ax = 80, ay = 84, as = 128;
  ctx.save();
  roundRect(ctx, ax, ay, as, as, rad(as, 20));
  ctx.clip();
  if (avatar) ctx.drawImage(avatar, ax, ay, as, as);
  else {
    ctx.fillStyle = c.acc;
    ctx.fillRect(ax, ay, as, as);
    ctx.fillStyle = c.bg;
    ctx.font = `700 60px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((name[0] ?? '?').toUpperCase(), ax + as / 2, ay + as / 2 + 4);
  }
  ctx.restore();
  ctx.strokeStyle = c.acc;
  ctx.lineWidth = 4;
  roundRect(ctx, ax, ay, as, as, rad(as, 20));
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.acc;
  ctx.font = `600 30px ${FONT}`;
  ctx.fillText('My gaming stats', ax + as + 36, ay + 46);
  ctx.fillStyle = c.ink;
  ctx.font = `700 64px ${HEAD}`;
  ctx.fillText(fit(ctx, name, W - (ax + as + 36) - 80), ax + as + 36, ay + 114);

  // the numbers you picked, two to a row (an odd last one runs full width)
  const cs = combined;
  const avg = cs?.avgCompletion ?? stats.avgCompletion;
  const rarest = stats.rarest.reduce<(typeof stats.rarest)[number] | null>((m, r) => (!m || r.percent < m.percent ? r : m), null);
  const val: Record<CardTile, string> = {
    playtime: `${hours(cs?.minutes ?? stats.totalMinutes)}h`,
    games: String(cs?.games ?? stats.gamesPlayed),
    achievements: (cs?.achievements ?? stats.achievementsEarned).toLocaleString('en-US'),
    perfect: String(cs?.perfect ?? stats.perfectGames),
    completion: avg !== null ? `${Math.round(avg)}%` : '—',
    owned: String(stats.gamesOwned),
    rarest: rarest ? `${rarest.percent < 1 ? rarest.percent.toFixed(1) : Math.round(rarest.percent)}%` : '—',
    perGame: `${Math.round((cs?.minutes ?? stats.totalMinutes) / 60 / Math.max(1, cs?.games ?? stats.gamesPlayed))}h`,
  };
  const lab: Record<CardTile, string> = { playtime: 'hours played', games: 'games played', achievements: 'achievements', perfect: 'perfect games', completion: 'avg completion', owned: 'games owned', rarest: rarest ? `rarest: ${rarest.name}` : 'rarest unlock', perGame: 'hours per game' };
  const tiles = CARD_TILES.map((t) => t.id).filter((id) => opts.tiles.includes(id));
  let y = 272;
  const tw = (W - 160 - 24) / 2, th = 164;
  tiles.forEach((id, i) => {
    const full = i === tiles.length - 1 && tiles.length % 2 === 1;
    const x = 80 + (i % 2) * (tw + 24), ty = y + Math.floor(i / 2) * (th + 24);
    const solidHero = i === 0 && opts.fill === 'solid';
    const pad = opts.shape === 'pill' ? 56 : 32;
    panel(x, ty, full ? W - 160 : tw, th, 24, i === 0 ? 0.09 : 0.055, i === 0);
    ctx.fillStyle = solidHero ? c.bg : i === 0 ? c.acc : c.ink;
    ctx.font = `600 66px ${NUM}`;
    ctx.fillText(val[id], x + pad, ty + 94);
    ctx.fillStyle = solidHero ? `rgba(${c.bgRgb},0.75)` : c.soft;
    ctx.font = `500 30px ${FONT}`;
    ctx.fillText(fit(ctx, lab[id], (full ? W - 160 : tw) - pad * 2), x + pad, ty + 138);
  });
  y += Math.ceil(tiles.length / 2) * (th + 24);

  // hours by platform, when more than one has any
  const by = cs?.minutesBy;
  const plats = by ? ([['Steam', by.steam], ['PlayStation', by.psn], ['Xbox', by.xbox]] as const).filter(([, m]) => m > 0) : [];
  if (opts.platforms && plats.length > 1) {
    ctx.font = `600 30px ${FONT}`;
    let x = 80;
    for (const [n, m] of plats) {
      const t = `${n} ${hours(m)}h`;
      const w = ctx.measureText(t).width + 40;
      roundRect(ctx, x, y, w, 54, rad(54, 27));
      ctx.fillStyle = `rgba(${c.accRgb},0.14)`;
      ctx.fill();
      ctx.fillStyle = c.ink;
      ctx.fillText(t, x + 20, y + 37);
      x += w + 14;
    }
    y += 54 + 34;
  } else if (tiles.length) y += 10;

  // the lists: most played (with each game's art) and/or rarest achievements, three rows each
  const rows = 3;
  for (const list of CARD_LISTS.map((l) => l.id).filter((id) => opts.lists.includes(id))) {
    ctx.fillStyle = c.acc;
    ctx.font = `700 32px ${HEAD}`;
    ctx.fillText(list === 'top' ? 'Most played' : 'Rarest achievements', 80, y + 30);
    y += 54;
    if (list === 'top') {
      const top = stats.topGames.slice(0, rows);
      const arts = await Promise.all(top.map((g) => loadImage(`https://cdn.akamai.steamstatic.com/steam/apps/${g.appid}/header.jpg`)));
      top.forEach((g, i) => {
        panel(80, y, W - 160, 116, 20, 0.045);
        const art = arts[i];
        if (art) {
          ctx.save();
          roundRect(ctx, 92, y + 12, 197, 92, opts.shape === 'square' ? 3 : opts.shape === 'pill' ? 46 : 12);
          ctx.clip();
          ctx.drawImage(art, 92, y + 12, 197, 92);
          ctx.restore();
        }
        const tx = art ? 316 : 112;
        ctx.fillStyle = c.acc;
        ctx.font = `600 40px ${NUM}`;
        ctx.textAlign = 'right';
        const h = `${hours(g.minutes)}h`;
        ctx.fillText(h, W - 112, y + 74);
        const hw = ctx.measureText(h).width;
        ctx.textAlign = 'left';
        ctx.fillStyle = c.ink;
        ctx.font = `600 36px ${FONT}`;
        ctx.fillText(fit(ctx, g.name, W - 112 - hw - 30 - tx), tx, y + 70);
        y += 132;
      });
    } else {
      const rare = stats.rarest.slice(0, rows);
      if (!rare.length) {
        ctx.fillStyle = c.soft;
        ctx.font = `500 30px ${FONT}`;
        ctx.fillText('None yet. Go get some!', 80, y + 40);
      }
      for (const r of rare) {
        panel(80, y, W - 160, 116, 20, 0.045);
        ctx.fillStyle = c.acc;
        ctx.font = `700 40px ${FONT}`;
        const pct = r.percent < 1 ? `${r.percent.toFixed(1)}%` : `${Math.round(r.percent)}%`;
        ctx.textAlign = 'right';
        ctx.fillText(pct, W - 112, y + 72);
        const pctW = ctx.measureText(pct).width;
        ctx.textAlign = 'left';
        ctx.fillStyle = c.ink;
        ctx.font = `600 34px ${FONT}`;
        ctx.fillText(fit(ctx, r.name, W - 160 - 64 - pctW - 40), 112, y + 52);
        ctx.fillStyle = c.soft;
        ctx.font = `500 26px ${FONT}`;
        ctx.fillText(fit(ctx, r.game, W - 160 - 64 - pctW - 40), 112, y + 90);
        y += 132;
      }
      if (!rare.length) y += 70;
    }
    y += 14;
  }

  // the card: as tall as its content (at least a square-ish 1080×640), the theme's base with two accent glows
  const H = Math.max(640, Math.round(y + 24 + 150));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const out = canvas.getContext('2d')!;
  out.fillStyle = c.bg;
  out.fillRect(0, 0, W, H);
  for (const [x, gy, r, a] of [[W * 0.9, 0, W, 0.34], [0, H * 0.8, W * 0.8, 0.16]] as const) {
    const g = out.createRadialGradient(x, gy, 0, x, gy, r);
    g.addColorStop(0, `rgba(${c.accRgb},${a})`);
    g.addColorStop(1, `rgba(${c.accRgb},0)`);
    out.fillStyle = g;
    out.fillRect(0, 0, W, H);
  }
  out.drawImage(sheet, 0, 0);

  // footer: the site, in the accent
  out.fillStyle = `rgba(${c.accRgb},0.35)`;
  out.fillRect(80, H - 118, W - 160, 2);
  out.fillStyle = c.acc;
  out.font = `700 40px ${HEAD}`;
  out.fillText('samoilov.org', 80, H - 60);
  out.fillStyle = c.soft;
  out.font = `500 26px ${FONT}`;
  out.textAlign = 'right';
  out.fillText('Steam · PlayStation · Xbox', W - 80, H - 62);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image'))), 'image/png'));
}

/** Phone: native share sheet with the image. Elsewhere: download it. */
export async function shareOrDownload(blob: Blob, filename = 'samoilov-gaming-stats.png'): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] }); // no title: some apps post it as a message next to the picture
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

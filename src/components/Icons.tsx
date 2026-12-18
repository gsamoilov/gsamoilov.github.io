import { useTheme } from '../lib/theme';
import { avatarHeadSvg } from '../lib/crystalIcon';
type P = { class?: string };
// some icons sit in a <g translate> so their drawn shape is centred in the 24×24 box
const base = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', viewBox: '0 0 24 24', 'aria-hidden': 'true' } as const;

export const IconHome = (p: P) => (<svg {...base} {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>);
export const IconPlay = (p: P) => (<svg {...base} {...p}><rect x="2" y="6" width="20" height="12" rx="4" /><path d="M7 10v4M5 12h4" /><circle cx="15.5" cy="11" r=".6" fill="currentColor" /><circle cx="17.5" cy="13" r=".6" fill="currentColor" /></svg>);
export const IconPause = (p: P) => (<svg {...base} {...p}><path d="M9 5v14M15 5v14" stroke-width="3" /></svg>);
export const IconResume = (p: P) => (<svg {...base} {...p}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></svg>);
export const IconUser = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>);
export const IconSearch = (p: P) => (<svg {...base} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>);
export const IconBook = (p: P) => (<svg {...base} {...p}><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 19.5V4.5" /></svg>);
export const IconNote = (p: P) => (<svg {...base} {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></svg>);
export const IconTrophy = (p: P) => (<svg {...base} {...p}><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" /></svg>);
export const IconNews = (p: P) => (<svg {...base} {...p}><g transform="translate(0 -1)"><path d="M4 5h13v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z" /><path d="M17 9h3v10a2 2 0 0 1-2 2M8 9h5M8 13h5M8 17h3" /></g></svg>);
export const IconClock = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>);
export const IconChecklist = (p: P) => (<svg {...base} {...p}><rect x="3" y="4" width="6" height="6" rx="1.5" /><path d="m4.5 7 1.2 1.2L8 5.8M13 7h8M3 14h6v6H3zM13 17h8" /></svg>);
export const IconUsers = (p: P) => (<svg {...base} {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 15c1.6.7 2.6 2.4 3 5" /></svg>);
export const IconPencil = (p: P) => (<svg {...base} {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>);
export const IconSort = (p: P) => (<svg {...base} {...p}><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M14 6h7M14 12h5M14 18h3" /></svg>);
export const IconArrow = (p: P) => (<svg {...base} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
export const IconEye = (p: P) => (<svg {...base} {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>);
export const IconEyeOff = (p: P) => (<svg {...base} {...p}><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" /></svg>);
export const IconStar = (p: P) => (<svg {...base} {...p}><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" /><path d="M20 2v3M18.5 3.5h3" /></svg>);
export const IconHeart = (p: P) => (<svg {...base} {...p}><g transform="translate(0 -1)"><path d="M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.6-8 10.6z" /></g></svg>);
export const IconPie = (p: P) => (<svg {...base} {...p}><path d="M21 12a9 9 0 1 1-9-9" /><path d="M12 3a9 9 0 0 1 9 9h-9z" /></svg>);
export const IconShare = (p: P) => (<svg {...base} {...p}><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></svg>);
export const IconRefresh = (p: P) => (<svg {...base} {...p}><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" /><path d="M4 3v5h5M4 13a8 8 0 0 0 14.3 4.9L20 16" /><path d="M20 21v-5h-5" /></svg>);
export const IconChat = (p: P) => (<svg {...base} {...p}><g transform="translate(-.5 -1.2)"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" /></g></svg>);
export const IconShield = (p: P) => (<svg {...base} {...p}><path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z" /><path d="m9 12 2 2 4-4" /></svg>);
export const IconDice = (p: P) => (<svg {...base} {...p}><path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9zM12 8.8l4.6 7.4H7.4zM12 2.5v6.3M3.5 7.5 12 8.8l8.5-1.3M3.5 7.5l3.9 8.7M3.5 16.5h3.9M12 21.5l-4.6-5.3M20.5 7.5l-3.9 8.7M20.5 16.5h-3.9M12 21.5l4.6-5.3" /></svg>); // a d20 face-on: centre triangle, each corner tied to three outer points
export const IconBug = (p: P) => (<svg {...base} {...p}><rect x="7" y="8" width="10" height="12" rx="5" /><path d="M12 8v12M9 5l1.5 3M15 5l-1.5 3M3 13h4M17 13h4M4 8l3 2M20 8l-3 2M4 19l3-2M20 19l-3-2" /></svg>);
export const IconBulb = (p: P) => (<svg {...base} {...p}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg>);
export const IconMegaphone = (p: P) => (<svg {...base} {...p}><g transform="translate(1 0)"><path d="M3 10v4h4l7 5V5L7 10zM17.5 8.5a5 5 0 0 1 0 7" /></g></svg>);
export const IconWarn = (p: P) => (<svg {...base} {...p}><path d="M12 3.5 22 20H2z" /><path d="M12 10v4.5M12 17.5h.01" /></svg>);
export const IconPin = (p: P) => (<svg {...base} {...p}><path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8" /></svg>);
export const IconThumb = (p: P) => (<svg {...base} {...p}><path d="M7 11v9H4v-9zM7 11l4-8c1.5 0 2.5 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" /></svg>);
export const IconLock = (p: P) => (<svg {...base} {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>);
export const IconCrown = (p: P) => (<svg {...base} {...p}><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" /></svg>);
export const IconGear = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>);
export const IconLogout = (p: P) => (<svg {...base} {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></svg>);
export const IconTag = (p: P) => (<svg {...base} {...p}><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="8" cy="8" r="1.5" /></svg>);

/** Simplified Steam glyph for the "Sign in through Steam" button. */
export const IconSteam = (p: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...p}>
    <path d="M12 2a10 10 0 0 0-9.96 9.2l5.36 2.22a2.83 2.83 0 0 1 1.6-.5l2.4-3.47v-.05a3.79 3.79 0 1 1 3.79 3.79h-.09l-3.42 2.44a2.84 2.84 0 0 1-5.62.58L2.3 14.67A10 10 0 1 0 12 2Zm-3.72 15.17-1.23-.51a2.13 2.13 0 1 0 1.16-2.93l1.27.53a1.57 1.57 0 0 1-1.2 2.91Zm9.4-7.72a2.53 2.53 0 1 0-2.53 2.53 2.53 2.53 0 0 0 2.53-2.53Zm-4.42 0a1.9 1.9 0 1 1 1.9 1.9 1.9 1.9 0 0 1-1.9-1.9Z" />
  </svg>
);
export const IconTrend = (p: P) => (<svg {...base} {...p}><path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" /></svg>);
export const IconFlame = (p: P) => (<svg {...base} {...p}><g transform="translate(0 -1.5)"><path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z" /></g></svg>);

/** The stand-in profile picture for visitors (no Steam picture yet): a player silhouette in the theme's colours,
 *  with a little save-point gem on the chest. */
/** The signed-out "you": a bust in the theme's colours whose head is the theme's save point (as in the favicon). */
export function GuestAvatar({ class: cls = 'avatar', size = 32 }: { class?: string; size?: number }) {
  const t = useTheme();
  const c = t.crystal;
  const col = (n: number) => '#' + n.toString(16).padStart(6, '0');
  // the favicon's gem, as a nested svg in the head's place
  const head = avatarHeadSvg(t).replace('<svg ', '<svg x="8" y="1.5" width="24" height="24" ');
  return (
    <svg class={`${cls} guest-avatar`} viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <defs>
        {/* one soft light behind the head, fading smoothly into the background */}
        <radialGradient id={`ga-${t.id}`} cx="20" cy="14" r="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color={col(c.light)} stop-opacity=".55" />
          <stop offset=".45" stop-color={col(c.light)} stop-opacity=".18" />
          <stop offset="1" stop-color={col(c.light)} stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="40" height="40" fill={t.swatch[0]} />
      <rect width="40" height="40" fill={`url(#ga-${t.id})`} />
      {/* the shoulders, drawn like the favicon gems: lit left half, shaded right half, an outline */}
      <path d="M5 40c1.6-8.6 7.4-12.6 15-12.6S33.4 31.4 35 40z" fill={col(c.body)} />
      <path d="M5 40c1.6-8.6 7.4-12.6 15-12.6V40z" fill="#fff" fill-opacity=".2" />
      <path d="M20 27.4c7.6 0 13.4 4 15 12.6H20z" fill="#000" fill-opacity=".16" />
      <path d="M5.4 40c1.6-8.6 7.4-12.6 14.6-12.6S33 31.4 34.6 40" fill="none" stroke={col(c.edge)} stroke-width=".9" stroke-linejoin="round" />
      <g dangerouslySetInnerHTML={{ __html: head }} />
    </svg>
  );
}

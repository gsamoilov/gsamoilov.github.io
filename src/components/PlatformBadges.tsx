import { groupPlatforms, type Family } from '../lib/platforms';

/** Small single-colour platform marks (simplified, drawn to sit next to text at 14–16px). */
export function PlatformIcon({ family }: { family: Family }) {
  const common = { viewBox: '0 0 24 24', width: 15, height: 15, 'aria-hidden': true as const, class: 'plat-ic' };
  switch (family) {
    case 'windows':
      return <svg {...common}><path fill="currentColor" d="M3 5.6l7.2-1v7H3zM11.2 4.4L21 3v8.6h-9.8zM3 12.6h7.2v7L3 18.6zM11.2 12.6H21V21l-9.8-1.4z" /></svg>;
    case 'mac':
    case 'ios':
      return <svg {...common}><path fill="currentColor" d="M16.4 12.7c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.5-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8 2.1-1.2 2.9-2.4c.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-4zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z" /></svg>;
    case 'linux':
      return <svg {...common}><path fill="currentColor" fill-rule="evenodd" d="M12 2C9 2 7.6 4.4 7.6 7.4c0 1.5-.8 2.8-1.8 4.2-1.3 1.8-2.3 3.8-1.8 5.8.3 1.2 1.5 1.5 2.5 2.5S8 22 12 22s4.5-1 5.5-2 2.2-1.3 2.5-2.5c.5-2-.5-4-1.8-5.8-1-1.4-1.8-2.7-1.8-4.2C16.4 4.4 15 2 12 2zm0 8.4c-2 0-3.4 2.4-3.4 5.3S10 20 12 20s3.4-1.4 3.4-4.3-1.4-5.3-3.4-5.3zM10.4 6.3a.9.9 0 100 1.8.9.9 0 000-1.8zm3.2 0a.9.9 0 100 1.8.9.9 0 000-1.8z" /></svg>;
    case 'playstation':
      return <svg {...common}><path fill="currentColor" d="M9 3.2v16.3l3.6 1.2V7c0-.7.3-1.1.8-1 .6.2.8.8.8 1.4v5.5c2.3 1.1 4 0 4-2.8 0-2.9-1-4.2-4-5.2C12.7 4.4 10.6 3.6 9 3.2zM13.5 16.5l5.8-2c.7-.2.8-.6.2-.8-.5-.2-1.4-.1-2.1.1l-3.9 1.4v-2.2l.2-.1s1.1-.4 2.7-.6c1.6-.2 3.5 0 5 .6 1.7.5 1.9 1.4 1.4 2-.4.6-1.5 1-1.5 1l-7.8 2.8zM2.9 16.4C1.2 15.9.9 14.9 1.7 14.3c.7-.5 2-.9 2-.9l5-1.8v2.1L5.1 15c-.6.2-.7.6-.2.8.5.2 1.4.1 2.1-.1l1.7-.6v1.9l-.4.1c-1.8.3-3.7.2-5.4-.7z" /></svg>;
    case 'xbox':
      // the Xbox logo, from Simple Icons v10.4.0 (CC0)
      return <svg {...common}><path fill="currentColor" d="M4.102 21.033C6.211 22.881 8.977 24 12 24c3.026 0 5.789-1.119 7.902-2.967 1.877-1.912-4.316-8.709-7.902-11.417-3.582 2.708-9.779 9.505-7.898 11.417zm11.16-14.406c2.5 2.961 7.484 10.313 6.076 12.912C23.002 17.48 24 14.861 24 12.004c0-3.34-1.365-6.362-3.57-8.536 0 0-.027-.022-.082-.042-.063-.022-.152-.045-.281-.045-.592 0-1.985.434-4.805 3.246zM3.654 3.426c-.057.02-.082.041-.086.042C1.365 5.642 0 8.664 0 12.004c0 2.854.998 5.473 2.661 7.533-1.401-2.605 3.579-9.951 6.08-12.91-2.82-2.813-4.216-3.245-4.806-3.245-.131 0-.223.021-.281.046v-.002zM12 3.551S9.055 1.828 6.755 1.746c-.903-.033-1.454.295-1.521.339C7.379.646 9.659 0 11.984 0H12c2.334 0 4.605.646 6.766 2.085-.068-.046-.615-.372-1.52-.339C14.946 1.828 12 3.545 12 3.545v.006z" /></svg>;
    case 'switch':
      return <svg {...common}><path fill="none" stroke="currentColor" stroke-width="1.8" d="M10.5 3.5H8A4.5 4.5 0 003.5 8v8A4.5 4.5 0 008 20.5h2.5zM13.5 3.5H16A4.5 4.5 0 0120.5 8v8a4.5 4.5 0 01-4.5 4.5h-2.5z" /><circle cx="7.6" cy="8.2" r="1.5" fill="currentColor" /><circle cx="16.4" cy="14.2" r="1.5" fill="currentColor" /></svg>;
    case 'android':
      return <svg {...common}><path fill="currentColor" d="M5 16.5a7 7 0 0114 0zM7.2 9.3L5.6 6.6M16.8 9.3l1.6-2.7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /><circle cx="9.3" cy="13.3" r="1" fill="var(--bg)" /><circle cx="14.7" cy="13.3" r="1" fill="var(--bg)" /></svg>;
    default:
      return <svg {...common}><rect x="2.5" y="7" width="19" height="10" rx="5" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M7 10.5v3M5.5 12h3" stroke="currentColor" stroke-width="1.6" /><circle cx="16" cy="11" r="1" fill="currentColor" /><circle cx="18" cy="13" r="1" fill="currentColor" /></svg>;
  }
}

/** "⊞ PC  Mac  🐧 Linux  PS5 · PS4  Xbox Series X|S · One" — one logo per platform family. */
export function PlatformBadges({ platforms }: { platforms: string[] }) {
  const groups = groupPlatforms(platforms);
  if (!groups.length) return null;
  return (
    <p class="plat-row" aria-label={`Platforms: ${groups.map((g) => g.label).join(', ')}`}>
      {groups.map((g) => (
        <span class="plat">
          <PlatformIcon family={g.family} />
          {g.label}
        </span>
      ))}
    </p>
  );
}

/** A cover's bottom edge: one small mark per platform family (PC, PlayStation, Xbox, Switch…), names in the label. */
export function PlatIcons({ platforms, class: cls = '' }: { platforms: string[]; class?: string }) {
  const groups = groupPlatforms(platforms);
  if (!groups.length) return null;
  return (
    <span class={`poster-plats ${cls}`} role="img" aria-label={`On ${groups.map((g) => g.label).join(', ')}`}>
      {groups.map((g) => (g.family === 'other' ? null : <PlatformIcon family={g.family} />))}
    </span>
  );
}


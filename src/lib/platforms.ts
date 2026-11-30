/** Groups platform names from Steam/IGDB ("PC", "PS5", "XONE", "Series X|S"…) into families with one logo each. */

export type Family = 'windows' | 'mac' | 'linux' | 'playstation' | 'xbox' | 'switch' | 'ios' | 'android' | 'other';
export interface PlatformGroup { family: Family; label: string; items: string[] }

const ORDER: Family[] = ['windows', 'mac', 'linux', 'playstation', 'xbox', 'switch', 'ios', 'android', 'other'];
const FAMILY_LABEL: Record<Family, string> = {
  windows: 'PC', mac: 'Mac', linux: 'Linux', playstation: 'PlayStation', xbox: 'Xbox', switch: 'Switch', ios: 'iOS', android: 'Android', other: '',
};

/** Which family a platform name belongs to, plus a friendly short name. Exported for tests. */
export function classify(raw: string): { family: Family; name: string } {
  const p = raw.trim();
  const l = p.toLowerCase();
  if (l === 'pc' || l.includes('windows') || l === 'win' || l === 'dos') return { family: 'windows', name: 'PC' };
  if (l === 'mac' || l.includes('macos') || l.includes('mac os')) return { family: 'mac', name: 'Mac' };
  if (l.includes('linux') || l === 'steamos') return { family: 'linux', name: 'Linux' };
  if (/^ps(\d|p|v|x|vr)?/.test(l) || l.includes('playstation')) {
    const n = p.match(/\d/)?.[0];
    return { family: 'playstation', name: l.startsWith('psv') ? 'PS Vita' : l.startsWith('psp') ? 'PSP' : n ? `PS${n}` : 'PS1' };
  }
  if (l.includes('series') || l === 'xsx' || l === 'xbsx') return { family: 'xbox', name: 'Series X|S' };
  if (l === 'xone' || l.includes('xbox one')) return { family: 'xbox', name: 'One' };
  if (l === 'x360' || l.includes('360')) return { family: 'xbox', name: '360' };
  if (l === 'xbox' || l.startsWith('xbox')) return { family: 'xbox', name: 'Xbox' };
  if (l.includes('switch') || l === 'nsw') return { family: 'switch', name: l.includes('2') ? 'Switch 2' : 'Switch' };
  if (l === 'ios' || l.includes('iphone') || l.includes('ipad')) return { family: 'ios', name: 'iOS' };
  if (l.includes('android')) return { family: 'android', name: 'Android' };
  return { family: 'other', name: p };
}

/** One entry per family, newest generations first within a family ("PS5 · PS4"). */
export function groupPlatforms(list: string[]): PlatformGroup[] {
  const by = new Map<Family, string[]>();
  for (const raw of list) {
    if (!raw) continue;
    const { family, name } = classify(raw);
    const items = by.get(family) ?? [];
    if (!items.includes(name)) items.push(name);
    by.set(family, items);
  }
  return ORDER.filter((f) => by.has(f)).flatMap((f): PlatformGroup[] => {
    const items = by.get(f)!;
    if (f === 'other') return items.map((n) => ({ family: f, label: n, items: [n] }));
    items.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    // "PC" alone reads better than "PC: PC"
    const label = items.length === 1 && (items[0] === FAMILY_LABEL[f] || f === 'windows' || f === 'mac' || f === 'linux') ? FAMILY_LABEL[f]
      : f === 'xbox' ? `Xbox ${items.filter((i) => i !== 'Xbox').join(' · ') || ''}`.trim()
      : items.join(' · ');
    return [{ family: f, label, items }];
  });
}

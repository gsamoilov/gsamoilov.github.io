/**
 * Secret badges: the browser only knows their ids. What they're called and how you get them lives here and is
 * sent only for badges someone has actually earned (on their page, or when they earn one), so an unearned
 * secret badge can't be read from the site's code or HTML.
 */
export interface SecretBadge { id: string; name: string; how: string; icon: string }

const SECRET: Record<string, Omit<SecretBadge, 'id'>> = {
  glitched: { name: 'Glitched', how: 'Kept the Cyberpunk save point spinning flat out until it broke', icon: '⌁' },
  snack: { name: 'Snack', how: 'Got gulped by the big fish in the Alien Sea', icon: '🐟' },
  'night-owl': { name: 'Night owl', how: 'Used the companion between midnight and 4 am', icon: '☾' },
  konami: { name: 'Cheat code', how: 'Entered the Konami code and found the Terminal theme', icon: '↑' },
  sharpshooter: { name: 'Sharpshooter', how: 'Hit six bottles with one cylinder in the Western', icon: '⌖' },
  'golden-berry': { name: 'Golden', how: 'Found every strawberry on the Summit, then the golden one', icon: '🍓' },
  astral: { name: 'Infected', how: 'Typed “astrum” in the Overworld and called down the Astral Infection', icon: '☄' },
  realm: { name: 'Sunlit', how: 'Found the Sunlit Realm by visiting samoilov.org/go', icon: '☀' },
};

export const SECRET_IDS = Object.keys(SECRET);

/** Details for the secret badges among `ids` (the rest are ignored). */
export const secretInfo = (ids: string[]): SecretBadge[] => ids.filter((id) => id in SECRET).map((id) => ({ id, ...SECRET[id] }));

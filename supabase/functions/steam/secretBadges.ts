/**
 * Secret badges: the browser knows their names and a hint (src/lib/badges.ts SECRET_HINTS). How you get one
 * lives here and is only sent to someone who has earned it (their own badges, or on another person's page
 * only the ones the viewer has too), so it can't be read from the site's code or HTML.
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
  nat20: { name: 'Natural 20', how: 'Rolled a 20 on the D20', icon: '⬢' },
  // one per theme, found in its background scene on the home page
  'over-overkill': { name: 'Over-overkill', how: 'Put all six Dead Eye marks on one tumbleweed in the Western', icon: '✕' },
  'unrelenting-force': { name: 'Unrelenting force', how: 'Hit the dragon with a full three-word shout in Frostfell', icon: '≋' },
  'close-encounter': { name: 'Close encounter', how: 'Tagged the UFO drifting through the Void', icon: '⊚' },
  'liftoff': { name: 'Liftoff', how: 'Caught the Cyberpunk rocket on its way to the moon', icon: '⇡' },
  'wish': { name: 'Make a wish', how: 'Caught a shooting star in the Anime sky', icon: '✧' },
  'scatter': { name: 'Scatter', how: 'Sent every crow off the wires at once in Manga', icon: 'ʌ' },
  'determined': { name: 'Determined', how: 'Read every line the Underground ruins have to say', icon: '♥' },
  'draugr-slayer': { name: 'Draugr slayer', how: 'Turned three draugr to ash with the frost axe in Ragnarök', icon: '⚔' },
  'rested': { name: 'Rested', how: 'Sat down on the bench in the Undercity', icon: '⌂' },
  'most-wanted': { name: 'Most wanted', how: 'Had the police after the car and the boat at once in Afterglow', icon: '★' },
  'moth': { name: 'Like a moth', how: 'Held your cursor in Phosphor’s beam of light for six seconds', icon: '✺' },
  'birdwatcher': { name: 'Birdwatcher', how: 'Sent a hundred birds into the sky in the Sunlit Realm', icon: '⋀' },
  'shadow-boxing': { name: 'Shadow boxing', how: 'Caught your shadow twin on the Summit', icon: '◑' },
  'eye-beaten': { name: 'Not so suspicious', how: 'Beat the suspicious looking eye in the Overworld', icon: '◉' },
  'devourer': { name: 'Devoured', how: 'Beat the Astral Devourer in the Astral Infection', icon: '✦' },
  'firestorm': { name: 'Firestorm', how: 'Charge up the embers in Crimson all the way, then let go', icon: '♨' },
  'salvager': { name: 'Salvager', how: 'Scanned the wreck in the Alien Sea five times', icon: '⚓' },
  'root': { name: 'Root access', how: 'Typed “sudo” on the Terminal theme', icon: '#' },
};

export const SECRET_IDS = Object.keys(SECRET);

/** Details for the secret badges among `ids` (the rest are ignored). */
export const secretInfo = (ids: string[]): SecretBadge[] => ids.filter((id) => id in SECRET).map((id) => ({ id, ...SECRET[id] }));

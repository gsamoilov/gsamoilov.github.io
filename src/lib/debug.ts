/**
 * Debug mode for testing badges: open samoilov.org/?debug (stays on for this tab; ?debug=off turns it off).
 * Shows a panel with the save point's live spin speed and every badge trigger, and lets you choose whether
 * triggers actually award the badge.
 */
const ON = 'samoilov:debug';
const AWARD = 'samoilov:debug-award';

export function initDebug() {
  const q = new URLSearchParams(location.search).get('debug');
  if (q === 'off' || q === '0') sessionStorage.removeItem(ON);
  else if (q !== null) sessionStorage.setItem(ON, '1');
}
export const isDebug = () => typeof sessionStorage !== 'undefined' && sessionStorage.getItem(ON) === '1';
export const debugAwards = () => localStorage.getItem(AWARD) === '1';
export const setDebugAwards = (on: boolean) => localStorage.setItem(AWARD, on ? '1' : '0');

/** Live numbers the 3D save point publishes while debugging. */
export const debugState = { spin: 0, glitchAt: 20, canGlitch: false };

/** A Steam store release date ("Nov 19, 2026") as a time, when it names a real day; null for "Q3 2026", "Coming soon", a bare year. */
export function releaseTime(date: string): number | null {
  if (!/\b\d{1,2}\b/.test(date.replace(/\b\d{4}\b/, '')) || !/[A-Za-z]{3}/.test(date)) return null;
  const t = Date.parse(date);
  return Number.isFinite(t) ? t : null;
}

/** "in 3 days", "tomorrow", "in 5 weeks". Exported for tests. */
export function untilText(at: number, now = Date.now()): string {
  const days = Math.ceil((at - now) / 86400e3);
  if (days <= 0) return 'out now';
  if (days === 1) return 'tomorrow';
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}


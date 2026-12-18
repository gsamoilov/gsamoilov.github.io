/** Checklists inside plain-text notes: a line starting "[ ] " is open, "[x] " is done. */
const MARK = /^(\s*)\[( |x|X)\] ?/;

export interface CheckItem { line: number; done: boolean; text: string }

export const checkItems = (text: string): CheckItem[] =>
  text.split('\n').flatMap((l, line) => {
    const m = l.match(MARK);
    return m ? [{ line, done: m[2] !== ' ', text: l.slice(m[0].length) }] : [];
  });

/** Ticks or unticks the item on that line. */
export const toggleItem = (text: string, line: number) =>
  text.split('\n').map((l, i) => (i === line ? l.replace(MARK, (_, sp, c) => `${sp}[${c === ' ' ? 'x' : ' '}] `) : l)).join('\n');

/** Turns the lines from..to (character offsets) into checklist items, or back into plain lines if they all are. */
export function toggleLines(text: string, from: number, to: number): string {
  const lines = text.split('\n');
  let pos = 0;
  const hit: number[] = [];
  lines.forEach((l, i) => {
    const end = pos + l.length;
    if (end >= from && pos <= to) hit.push(i);
    pos = end + 1;
  });
  const all = hit.every((i) => MARK.test(lines[i]));
  for (const i of hit) lines[i] = all ? lines[i].replace(MARK, '$1') : `[ ] ${lines[i]}`;
  return lines.join('\n');
}

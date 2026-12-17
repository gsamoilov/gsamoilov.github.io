import type { ComponentChildren } from 'preact';

/**
 * Bio formatting, chat-style: **bold**, *italic*, __underline__, ~~strike~~, ~sub~, ^sup^ and ||spoiler||.
 * Built into elements (never HTML), so a bio can't inject markup. `leaf` renders plain text runs (emojis).
 */
export const MARKS = [
  { open: '**', tag: 'b', label: 'Bold' },
  { open: '__', tag: 'u', label: 'Underline' },
  { open: '~~', tag: 's', label: 'Strikethrough' },
  { open: '||', tag: 'spoiler', label: 'Spoiler' },
  { open: '*', tag: 'i', label: 'Italic' },
  { open: '~', tag: 'sub', label: 'Subscript' },
  { open: '^', tag: 'sup', label: 'Superscript' },
] as const;

export function formatBio(text: string, leaf: (s: string) => ComponentChildren = (s) => s): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let plain = '';
  let i = 0;
  while (i < text.length) {
    // the longest marker that opens here and closes later on (with something in between)
    const m = MARKS.find((k) => text.startsWith(k.open, i) && text.indexOf(k.open, i + k.open.length + 1) > 0);
    if (m) {
      const end = text.indexOf(m.open, i + m.open.length + 1);
      if (plain) out.push(leaf(plain)), (plain = '');
      const inner = formatBio(text.slice(i + m.open.length, end), leaf);
      out.push(m.tag === 'spoiler' ? <span class="bio-spoiler" tabIndex={0}>{inner}</span> : h(m.tag, inner));
      i = end + m.open.length;
    } else plain += text[i++];
  }
  if (plain) out.push(leaf(plain));
  return out;
}

const h = (tag: 'b' | 'i' | 'u' | 's' | 'sub' | 'sup', c: ComponentChildren[]) => {
  const T = tag;
  return <T>{c}</T>;
};

/** Wrap the textarea's selection in a marker (or insert an empty pair at the cursor); returns the new text and caret. */
export function wrapSelection(value: string, start: number, end: number, open: string, max: number) {
  const next = value.slice(0, start) + open + value.slice(start, end) + open + value.slice(end);
  return next.length > max ? null : { value: next, start: start + open.length, end: end + open.length };
}

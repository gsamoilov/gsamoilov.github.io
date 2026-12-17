import { describe, expect, it } from 'vitest';
import { render } from 'preact-render-to-string';
import { formatBio, wrapSelection } from '../src/lib/bioFormat';

const html = (s: string) => render(<p>{formatBio(s)}</p>);

describe('formatBio', () => {
  it('formats the markers, nested too', () => {
    expect(html('**bold** and *it* __u__ ~~s~~ H~2~O x^2^')).toBe('<p><b>bold</b> and <i>it</i> <u>u</u> <s>s</s> H<sub>2</sub>O x<sup>2</sup></p>');
    expect(html('**bold __both__**')).toBe('<p><b>bold <u>both</u></b></p>');
  });
  it('leaves unclosed markers and HTML as text', () => {
    expect(html('5 * 3 and <b>no</b>')).toBe('<p>5 * 3 and &lt;b>no&lt;/b></p>');
    expect(html('**')).toBe('<p>**</p>');
  });
  it('wraps a selection, within the limit', () => {
    expect(wrapSelection('hi there', 3, 8, '**', 600)).toEqual({ value: 'hi **there**', start: 5, end: 10 });
    expect(wrapSelection('abc', 0, 3, '**', 5)).toBeNull();
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cleanSnippet } from '../src/lib/wiki';

describe('wiki search snippets', () => {
  it('drops redirects', () => {
    expect(cleanSnippet('#REDIRECT [[Troupe Master <span class="searchmatch">Grimm</span>]]')).toBeNull();
  });
  it('keeps the words and the highlights, not the wiki code', () => {
    expect(cleanSnippet(`{{Infobox|name=x}} '''<span class="searchmatch">Grimm</span>''' leads the [[Grimm Troupe|troupe]] {{!}}}}`)).toBe('<span class="searchmatch">Grimm</span> leads the troupe');
    expect(cleanSnippet('[[File:Grimm.png|thumb]] Found in [[Dirtmouth]].&lt;ref&gt;x&lt;/ref&gt;')).toBe('Found in Dirtmouth.');
  });
});

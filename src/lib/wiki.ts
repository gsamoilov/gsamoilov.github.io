/**
 * MediaWiki client for independent wikis. Fetches straight from the wiki's API (CORS via origin=*),
 * falling back to our caching proxy when a wiki blocks browser requests. All HTML is sanitized
 * and rewritten before it is shown in our own panel.
 */
import DOMPurify from 'dompurify';
import type { WikiEntry } from './wikiMatch';
import { callSteam } from '../platform/steamClient';

export interface WikiArticle {
  title: string;
  html: string;
  url: string;
}
export interface WikiSearchHit {
  title: string;
  snippet: string;
}
export interface WikiLicense {
  text: string;
  url: string;
}

const proxyHosts = new Set<string>(JSON.parse(sessionStorage.getItem('wiki-proxy-hosts') ?? '[]'));
const rememberProxy = (host: string) => {
  proxyHosts.add(host);
  sessionStorage.setItem('wiki-proxy-hosts', JSON.stringify([...proxyHosts]));
};

async function apiGet(wiki: WikiEntry, params: Record<string, string>): Promise<any> {
  const p = { ...params, format: 'json', formatversion: '2' };
  if (!proxyHosts.has(wiki.host)) {
    try {
      const u = new URL(wiki.api);
      for (const [k, v] of Object.entries({ ...p, origin: '*' })) u.searchParams.set(k, v);
      const res = await fetch(u, { headers: { 'Api-User-Agent': 'samoilov.org gaming companion' } });
      if (res.ok) return await res.json();
      if (res.status !== 403 && res.status !== 429) throw new Error(`wiki ${res.status}`);
    } catch (e) {
      // TypeError = network/CORS block: fall through to the proxy
      if (!(e instanceof TypeError) && !(e instanceof SyntaxError)) throw e;
    }
    rememberProxy(wiki.host);
  }
  return callSteam('wiki', { api: wiki.api, params: p });
}

export const articleUrl = (wiki: WikiEntry, title: string) => wiki.article + encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':');

export async function fetchArticle(wiki: WikiEntry, title: string): Promise<WikiArticle> {
  const r = await apiGet(wiki, {
    action: 'parse',
    page: title,
    prop: 'text|displaytitle',
    redirects: '1',
    disableeditsection: '1',
    disablelimitreport: '1',
    disabletoc: '1',
  });
  if (r?.error) throw new Error(r.error.code === 'missingtitle' ? 'That page does not exist on this wiki.' : r.error.info ?? 'Wiki error');
  const t: string = r.parse.title;
  return { title: t, html: cleanArticleHtml(r.parse.text, wiki), url: articleUrl(wiki, t) };
}

/** Search snippets are raw wikitext ({{templates}}, [[links]], '''bold''') with the matches in spans: keep only the
 *  readable words and the match highlights. Null for a redirect page (it only points at another article). Exported for tests. */
export function cleanSnippet(raw: string): string | null {
  let t = raw.replace(/<span class="searchmatch">/g, '\u0001').replace(/<\/span>/g, '\u0002').replace(/<[^>]*>/g, '');
  if (/^\s*#\s*redirect/i.test(t.replace(/[\u0001\u0002]/g, ''))) return null;
  t = t.replace(/&lt;ref[^&]*?&gt;[\s\S]*?&lt;\/ref&gt;/gi, ' ').replace(/&lt;[\s\S]*?&gt;/g, ' '); // footnotes, then <br>, <gallery>… written in the wikitext
  for (let i = 0; i < 5 && /\{\{[^{}]*\}\}/.test(t); i++) t = t.replace(/\{\{[^{}]*\}\}/g, ' '); // templates, innermost first
  t = t
    .replace(/\[\[(?:file|image|category|datei|media):[^\]]*\]\]/gi, ' ')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1') // [[target|text]] -> text
    .replace(/\{\{[^}]*$/, ' ').replace(/^[^{}]*?[=|][^{}]*?\}\}/, ' ') // a template cut off by the snippet's edges (its params)
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, '$1')
    .replace(/\[\[|\]\]|\{\||\|\}|\|-|'{2,}|={2,}|__[A-Z]+__|[{}]/g, ' ')
    .replace(/(^|\n)\s*[*#:;!|]+/g, ' ') // list bullets, table cells
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(/\u0001/g, '<span class="searchmatch">').replace(/\u0002/g, '</span>');
  return DOMPurify.sanitize(t, { ALLOWED_TAGS: ['span'], ALLOWED_ATTR: ['class'] });
}

export async function searchWiki(wiki: WikiEntry, q: string): Promise<WikiSearchHit[]> {
  const r = await apiGet(wiki, { action: 'query', list: 'search', srsearch: q, srlimit: '12', srprop: 'snippet' });
  return ((r?.query?.search ?? []) as any[]).flatMap((h) => {
    const snippet = cleanSnippet(String(h.snippet ?? ''));
    return snippet === null ? [] : [{ title: String(h.title), snippet }];
  });
}

const licenseCache = new Map<string, Promise<WikiLicense | null>>();
export function wikiLicense(wiki: WikiEntry): Promise<WikiLicense | null> {
  let p = licenseCache.get(wiki.id);
  if (!p) {
    p = apiGet(wiki, { action: 'query', meta: 'siteinfo', siprop: 'rightsinfo' })
      .then((r) => (r?.query?.rightsinfo?.text ? { text: r.query.rightsinfo.text, url: r.query.rightsinfo.url ?? '' } : null))
      .catch(() => null);
    licenseCache.set(wiki.id, p);
  }
  return p;
}

// ---------- HTML cleanup ----------

const REMOVE = [
  '.mw-editsection', '.navbox', '.navbox-wrapper', '.noprint', '.metadata', '.mw-empty-elt', '.toc', '#toc',
  '.reference', '.mw-references-wrap', '.printfooter', '.catlinks', '.ambox', '.mbox', '.navigation-not-searchable',
  // hidden on the wiki itself (countdowns, screen-reader-only bits, cookie notices)
  '.visually-hidden', '.sr-only', '.embedvideo-privacyNotice', '.references-small:empty',
  'script', 'style', 'link', 'meta', 'iframe', 'form', 'input', 'button', 'audio', 'video', 'object', 'embed',
].join(',');

/** Turns a wiki href into a page title if it points at an article on the same wiki, else null. */
export function internalTitle(href: string, wiki: WikiEntry): string | null {
  let u: URL;
  try {
    u = new URL(href, wiki.base + '/');
  } catch {
    return null;
  }
  const wikiUrl = new URL(wiki.article);
  if (u.host !== wikiUrl.host) return null;
  let title: string | null = null;
  if (u.pathname.startsWith(wikiUrl.pathname) && u.pathname.length > wikiUrl.pathname.length && !u.search) {
    title = decodeURIComponent(u.pathname.slice(wikiUrl.pathname.length));
  } else if (u.pathname.endsWith('/index.php') && u.searchParams.get('title') && !u.searchParams.get('action')) {
    title = u.searchParams.get('title');
  }
  if (!title) return null;
  title = title.replace(/_/g, ' ');
  // non-article namespaces open on the wiki itself
  if (/^(File|Image|Category|Special|Template|User|Talk|Help|MediaWiki|Module)( talk)?:/i.test(title)) return null;
  return title;
}

const absolutize = (src: string, wiki: WikiEntry) => {
  if (src.startsWith('//')) return 'https:' + src;
  try {
    return new URL(src, wiki.base + '/').href;
  } catch {
    return '';
  }
};

export function cleanArticleHtml(html: string, wiki: WikiEntry): string {
  const clean = DOMPurify.sanitize(html, {
    FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input', 'button', 'svg', 'math'],
    FORBID_ATTR: ['onerror', 'onclick'],
    ADD_TAGS: ['center'],
    RETURN_DOM_FRAGMENT: true,
  }) as DocumentFragment;

  // keep the wiki's inline styles (its look), but nothing may pin itself over the page
  clean.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
    if (/fixed|sticky/.test(el.style.position)) el.style.removeProperty('position');
    el.style.removeProperty('z-index');
  });
  // wiki class names that clash with the site's own (".lightbox" is the site's full-screen picture viewer)
  clean.querySelectorAll('.lightbox').forEach((el) => el.classList.remove('lightbox'));

  clean.querySelectorAll(REMOVE).forEach((el) => el.remove());

  // embedded videos need the wiki's own script (and a consent click): show a plain link to the video instead
  clean.querySelectorAll('.embedvideo, [data-mw-iframeconfig]').forEach((el) => {
    let src = '';
    try {
      src = JSON.parse(el.getAttribute('data-mw-iframeconfig') || '{}').src || '';
    } catch {
      /* no config: just drop it */
    }
    const yt = src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/);
    const href = yt ? `https://www.youtube.com/watch?v=${yt[1]}` : /^https:\/\//.test(src) ? src : '';
    if (!href) return el.remove();
    const a = document.createElement('a');
    a.className = 'wk-video';
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = yt ? 'Watch the video on YouTube' : 'Watch the video';
    el.replaceWith(a);
  });

  clean.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href')!;
    if (href.startsWith('#')) return;
    const t = internalTitle(href, wiki);
    if (t) {
      a.setAttribute('data-wiki-title', t);
      a.setAttribute('href', articleUrl(wiki, t));
    } else {
      a.setAttribute('href', absolutize(href, wiki));
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }
  });

  clean.querySelectorAll('img').forEach((img) => {
    const lazy = img.getAttribute('data-src');
    const src = lazy || img.getAttribute('src') || '';
    img.setAttribute('src', absolutize(src, wiki));
    const srcset = img.getAttribute('data-srcset') || img.getAttribute('srcset');
    if (srcset) {
      img.setAttribute(
        'srcset',
        srcset
          .split(',')
          .map((part) => {
            const [u, d] = part.trim().split(/\s+/);
            return [absolutize(u, wiki), d].filter(Boolean).join(' ');
          })
          .join(', '),
      );
    }
    img.setAttribute('loading', 'lazy');
    img.setAttribute('referrerpolicy', 'no-referrer'); // Fandom's image CDN answers 404 to other sites' referrers
    img.setAttribute('decoding', 'async');
    img.removeAttribute('data-src');
    img.removeAttribute('data-srcset');
  });

  // wide tables scroll sideways instead of breaking the phone layout
  clean.querySelectorAll('table').forEach((t) => {
    if (t.parentElement?.classList.contains('table-scroll')) return;
    const wrap = document.createElement('div');
    wrap.className = 'table-scroll';
    t.replaceWith(wrap);
    wrap.appendChild(t);
  });

  const div = document.createElement('div');
  div.appendChild(clean);
  return div.innerHTML;
}

// ---------- the wiki's own look ----------

// the <html>/<body> of the wiki's page (body classes are like .page-Main_Page, .ns-0): the article box stands in for it
const PAGE = /^(?:html|body|:root|\.(?:mediawiki|skin-[\w-]+|theme-fandomdesktop-dark|view-dark|skin-theme-clientpref-night|rootpage-[A-Z][\w-]*|page-[A-Z][\w-]*|ns-\d+|ltr|rtl|client-js))(?=[\s.#:>[]|$)/;
// boxes around the article: fine as ancestors ("#content .foo"), never as the target
const WRAP = /^(?:\.(?:mw-body|mw-body-content|page-content|page__main|resizable-container|main-container)|#(?:content|mw-content-text|bodyContent|mw-content))(?=[\s.#:>[]|$)/;
// rules only for the wiki's light theme (the site is always dark)
const LIGHT = /\.(?:theme-fandomdesktop-light|view-light|skin-theme-clientpref-day)\b/;

/**
 * One selector of the wiki's CSS, moved inside the article box (`.wk-site`), or null to drop it. A rule on the page
 * itself becomes plain `.wk-site` (scopeRules keeps only its variables). Exported for tests.
 */
export function scopeSelector(sel: string): string | null {
  const parts: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) (parts.push(sel.slice(start, i)), (start = i + 1));
  }
  parts.push(sel.slice(start));
  const out = new Set<string>();
  for (const raw of parts) {
    let s = raw.trim();
    if (!s || LIGHT.test(s)) continue;
    // strip the page and its wrappers at the front: "body.skin-x .page-content .foo" -> ".foo"
    let onlyPage = true;
    for (let m = s.match(PAGE) ?? s.match(WRAP); m; m = s.match(PAGE) ?? s.match(WRAP)) {
      if (!PAGE.test(s)) onlyPage = false;
      s = s.slice(m[0].length).replace(/^\s*>?\s*/, '');
    }
    if (s) out.add(`.wk-site ${s}`);
    else if (onlyPage) out.add('.wk-site');
  }
  return out.size ? [...out].join(', ') : null;
}

/** Rewrites a parsed sheet in place: scoped selectors, no pinning to the screen, urls made absolute. */
function scopeRules(list: CSSRuleList, base: string) {
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i];
    if (r instanceof CSSStyleRule) {
      const s = scopeSelector(r.selectorText);
      if (!s) {
        (r.parentRule as CSSGroupingRule | null ?? r.parentStyleSheet!).deleteRule(i);
        continue;
      }
      r.selectorText = s;
      // a rule on the wiki's page itself: only its variables (colours etc.), not its backgrounds or layout
      if (s === '.wk-site') for (let j = r.style.length - 1; j >= 0; j--) if (!r.style[j].startsWith('--')) r.style.removeProperty(r.style[j]);
      if (/fixed|sticky/.test(r.style.position)) r.style.removeProperty('position');
      for (const prop of ['background', 'background-image', 'list-style-image', 'content', 'mask-image']) {
        const v = r.style.getPropertyValue(prop);
        if (v.includes('url(')) r.style.setProperty(prop, v.replace(/url\(\s*(['"]?)(?!https?:|data:)([^'")]+)\1\s*\)/g, (_, _q, u) => `url("${new URL(u, base).href}")`), r.style.getPropertyPriority(prop));
      }
    } else if (r instanceof CSSMediaRule || r instanceof CSSSupportsRule) scopeRules(r.cssRules, base);
    else if (!(r instanceof CSSFontFaceRule || r instanceof CSSKeyframesRule)) (r.parentRule as CSSGroupingRule | null ?? r.parentStyleSheet!).deleteRule(i);
  }
}

/**
 * A media query as the article box sees it: screen widths become the box's width (`@container wk`), so the wiki lays
 * out as it would on a screen as wide as the box. 'drop' for print-only, '' for "always". Exported for tests.
 */
export function boxQuery(media: string): string | null | 'drop' {
  const qs = media.split(',').map((q) => q.trim().toLowerCase()).filter(Boolean);
  if (!qs.length) return '';
  const out: string[] = [];
  for (const q of qs) {
    if (/^(not\s+)?(only\s+)?print\b/.test(q) || /^not\s/.test(q)) continue;
    const rest = q.replace(/^(only\s+)?(screen|all)\s*(and\s*)?/, '').trim();
    if (!rest) return ''; // plain "screen": always on
    if (!/^\((min|max)-width:[^)]*\)(\s+and\s+\((min|max)-width:[^)]*\))*$/.test(rest)) return null; // other features: keep as a media query
    out.push(rest);
  }
  return out.length ? out.map((q) => (out.length > 1 ? `(${q})` : q)).join(' or ') : 'drop';
}

function serialize(list: CSSRuleList): string {
  let out = '';
  for (const r of list) {
    if (r instanceof CSSMediaRule) {
      const q = boxQuery(r.media.mediaText);
      if (q === 'drop') continue;
      const inner = serialize(r.cssRules);
      out += q === null ? `@media ${r.media.mediaText} {${inner}}\n` : q ? `@container wk ${q} {${inner}}\n` : inner;
    } else if (r instanceof CSSSupportsRule) out += `@supports ${r.conditionText} {${serialize(r.cssRules)}}\n`;
    else out += r.cssText + '\n';
  }
  return out;
}

const styleCache = new Map<string, Promise<string>>();
/**
 * A blob: URL of the wiki's own stylesheet (MediaWiki:Common.css, Fandom's Fandomdesktop.css and the pages they @import), read
 * through the API (Fandom blocks load.php) and scoped to the article box. '' when there's none.
 */
export function wikiStyles(wiki: WikiEntry): Promise<string> {
  let p = styleCache.get(wiki.id);
  if (!p) {
    p = (async () => {
      const read = async (titles: string[]) => {
        const d = await apiGet(wiki, { action: 'query', prop: 'revisions', titles: titles.join('|'), rvprop: 'content', rvslots: 'main' });
        return new Map<string, string>(((d?.query?.pages ?? []) as any[]).map((pg) => [pg.title, pg?.revisions?.[0]?.slots?.main?.content ?? '']));
      };
      // the site-wide sheet, the skins wikis use, and the gadget list (missing pages just come back empty)
      const first = await read(['MediaWiki:Common.css', 'MediaWiki:Fandomdesktop.css', 'MediaWiki:Vector.css', 'MediaWiki:Vector-2022.css', 'MediaWiki:Citizen.css', 'MediaWiki:Gadgets-definition']);
      const defs = first.get('MediaWiki:Gadgets-definition') ?? '';
      first.delete('MediaWiki:Gadgets-definition');
      let css = [...first.values()].join('\n');
      // gadgets everyone gets ("[ ... default ... ]", not editor-only): many wikis keep their theme and layouts there
      const gadgets = defs.split('\n').filter((l) => /^\*\s*[^[|]+\[[^\]]*\bdefault\b[^\]]*\]/.test(l) && !/\brights\s*=/.test(l))
        .flatMap((l) => l.split('|').slice(1).map((f) => f.trim()).filter((f) => /^[^\s|]+\.css$/.test(f)).map((f) => `MediaWiki:Gadget-${f}`));
      // one level of "@import url(/load.php?mode=articles&articles=A.css|B.css)"
      const imports = [...css.matchAll(/@import\s+url\(\s*["']?[^"')]*[?&]articles=([^&"')]+)/g)].flatMap((m) => decodeURIComponent(m[1]).split('|')).filter((t) => /^MediaWiki:[^|]+\.css$/.test(t));
      const more = [...new Set([...gadgets, ...imports])].slice(0, 50); // the API's limit per request
      if (more.length) css += '\n' + [...(await read(more)).values()].join('\n');
      if (css.length > 900_000) return ''; // shortcut: very large sheets are skipped, not trimmed; revisit if a big wiki looks bare
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css.replace(/@import[^;]*;/g, ''));
      scopeRules(sheet.cssRules, wiki.base + '/');
      const out = serialize(sheet.cssRules);
      return out && URL.createObjectURL(new Blob([out], { type: 'text/css' }));
    })().catch(() => '');
    styleCache.set(wiki.id, p);
  }
  return p;
}

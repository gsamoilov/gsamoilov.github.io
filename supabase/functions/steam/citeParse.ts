// Reading a page's citation details out of its HTML. No Deno APIs, so the site's tests can run it too.
export type CiteMeta = { type: 'website' | 'video' | 'article'; authors: string; title: string; container: string; publisher: string; year: string; doi: string; volume: string; issue: string; pages: string };

const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();

/** Every <meta> on the page as name/property → values (in page order). */
function metaTags(html: string) {
  const out = new Map<string, string[]>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attr = (a: string) => tag.match(new RegExp(`\\b${a}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))?.slice(2).find((x) => x !== undefined);
    const key = (attr('name') ?? attr('property') ?? attr('itemprop'))?.toLowerCase();
    const val = attr('content');
    if (key && val) out.set(key, [...(out.get(key) ?? []), decode(val)]);
  }
  return out;
}

/** Schema.org data (JSON-LD) on the page, flattened to a list of objects. */
function jsonLd(html: string): Record<string, any>[] {
  const out: Record<string, any>[] = [];
  const walk = (x: any) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      out.push(x);
      if (x['@graph']) walk(x['@graph']);
    }
  };
  for (const [, body] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(body));
    } catch { /* a broken block on someone's page: skip it */ }
  }
  return out;
}

const isoDate = (s?: string) => (s?.match(/^\d{4}(-\d{2}-\d{2})?/) ?? [''])[0];
// an organisation goes in quotes, so the citation keeps its name whole instead of splitting it into first and last names
const names = (a: any): string[] => (Array.isArray(a) ? a.flatMap(names) : typeof a === 'string' ? [a] : !a?.name ? [] : /Organization/.test(String(a['@type'])) ? [`"${a.name}"`] : [String(a.name)]);
// "By Jane Smith" and site names posing as authors are common in meta tags
const cleanAuthor = (s: string) => s.replace(/^by\s+/i, '').trim();

export function parseMeta(html: string, url: string): CiteMeta {
  const m = metaTags(html);
  const one = (...keys: string[]) => keys.map((k) => m.get(k)?.[0]).find(Boolean) ?? '';
  const ld = jsonLd(html);
  const main = ld.find((x) => /Article|Posting|VideoObject|WebPage|Report|Book|Blog/i.test(String(x['@type']))) ?? {};
  const host = new URL(url).hostname.replace(/^www\./, '');

  const scholarly = m.get('citation_author') ?? m.get('dc.creator');
  const authors = (scholarly ?? (names(main.author).length ? names(main.author) : [one('author', 'article:author', 'parsely-author', 'sailthru.author')])).map(cleanAuthor).filter((a) => a && !/^https?:/.test(a));
  let site = one('og:site_name', 'application-name') || (typeof main.publisher === 'object' ? main.publisher?.name ?? '' : '') || host;
  let title = one('citation_title', 'dc.title', 'og:title', 'twitter:title') || String(main.headline ?? main.name ?? '') || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '');
  // "Title | Site" / "Title - Site": drop the site part, when it's the site's name or in its web address
  const tail = title.match(/\s+[|\-–—·]\s+([^|\-–—·]{2,40})$/);
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (tail && (squash(tail[1]) === squash(site) || host.replace(/\./g, '').includes(squash(tail[1])))) {
    title = title.slice(0, tail.index);
    if (!one('og:site_name')) site = tail[1].trim();
  }
  // a block or captcha page has the address itself as its title
  if (/^https?:\/\//i.test(title)) title = '';
  const video = /video/i.test(one('og:type')) || /VideoObject/.test(String(main['@type']));
  const journal = one('citation_journal_title');

  return {
    type: journal ? 'article' : video ? 'video' : 'website',
    authors: [...new Set(authors)].join('\n'),
    title,
    container: journal || site,
    publisher: one('citation_publisher', 'dc.publisher'),
    year: isoDate(one('citation_publication_date', 'citation_date', 'article:published_time', 'datepublished', 'uploaddate', 'dc.date', 'date') || main.datePublished || main.uploadDate),
    doi: one('citation_doi').replace(/^doi:/i, ''),
    volume: one('citation_volume'),
    issue: one('citation_issue'),
    pages: [one('citation_firstpage'), one('citation_lastpage')].filter(Boolean).join('–'),
  };
}

/** The readable text of a page, for the plagiarism check: no scripts, menus, headers or footers. */
export function pageText(html: string) {
  const body = html
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|br|tr|blockquote|section|article)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decode(body).replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

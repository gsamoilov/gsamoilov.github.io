// /study citations: read a web page's (or video's) author, title, site and date for the citation form.
// The browser can't read other sites itself (they don't allow it), so the page is fetched here.
import { HttpError } from './logic.ts';
import { parseMeta, type CiteMeta } from './citeParse.ts';

// Only public web addresses: never this server's own network.
function checkUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(400, 'That link doesn’t look right.');
  }
  const h = u.hostname;
  if (!/^https?:$/.test(u.protocol) || u.port && !['80', '443'].includes(u.port) || !h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /(^|\.)(localhost|local|internal|supabase\.co|supabase\.in)$/i.test(h)) {
    throw new HttpError(400, 'That link can’t be read.');
  }
  return u;
}

const UA = 'Mozilla/5.0 (compatible; samoilov-study-citations/1.0)';

export async function citeMeta(raw: string): Promise<CiteMeta> {
  const u = checkUrl(raw);
  const ytLike = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/i.test(u.hostname);
  const [page, oembed] = await Promise.all([
    fetch(u, { headers: { 'user-agent': UA, accept: 'text/html', 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(8000) })
      .then(async (r) => {
        if (!r.ok || !/html/i.test(r.headers.get('content-type') ?? '')) return '';
        checkUrl(r.url); // a redirect must not lead somewhere private either
        // the <head> is all we need: stop reading after 1 MB
        const reader = r.body!.getReader();
        let html = '';
        const dec = new TextDecoder();
        while (html.length < 1_000_000) {
          const { done, value } = await reader.read();
          if (done) break;
          html += dec.decode(value, { stream: true });
        }
        reader.cancel().catch(() => {});
        return html;
      })
      .catch(() => ''),
    // video sites answer this reliably even when the page itself is a cookie wall
    ytLike
      ? fetch(`https://${/vimeo/.test(u.hostname) ? 'vimeo.com/api/oembed.json' : 'www.youtube.com/oembed'}?format=json&url=${encodeURIComponent(u.href)}`, { signal: AbortSignal.timeout(6000) })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : null,
  ]);
  if (!page && !oembed) throw new HttpError(404, 'Couldn’t read that page. Fill in the details yourself.');
  const meta = parseMeta(page, u.href);
  if (oembed) {
    meta.type = 'video';
    meta.title = oembed.title || meta.title;
    meta.authors = oembed.author_name || meta.authors;
    meta.container = oembed.provider_name || meta.container;
  }
  return meta;
}

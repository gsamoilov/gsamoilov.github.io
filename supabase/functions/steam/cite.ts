// /study citations: read a web page's (or video's) author, title, site and date for the citation form.
// The browser can't read other sites itself (they don't allow it), so the page is fetched here.
import { HttpError } from './logic.ts';
import { pageText, parseMeta, type CiteMeta } from './citeParse.ts';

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

/** A page's HTML, at most `max` characters; '' when it isn't an HTML page. */
async function readHtml(u: URL, max: number) {
  const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'text/html', 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
  if (!r.ok || !/html/i.test(r.headers.get('content-type') ?? '')) return '';
  checkUrl(r.url); // a redirect must not lead somewhere private either
  const reader = r.body!.getReader();
  let html = '';
  const dec = new TextDecoder();
  while (html.length < max) {
    const { done, value } = await reader.read();
    if (done) break;
    html += dec.decode(value, { stream: true });
  }
  reader.cancel().catch(() => {});
  return html;
}

/** /study plagiarism check: the title and readable text of a web page. */
export async function citeText(raw: string) {
  const u = checkUrl(raw);
  const html = await readHtml(u, 3_000_000).catch(() => '');
  const text = pageText(html).slice(0, 300_000);
  if (text.split(/\s+/).length < 30) throw new HttpError(404, 'Couldn’t read the text of that page. Paste it as a passage instead.');
  return { title: parseMeta(html, u.href).title, text };
}

/** /study timetable: an iCalendar feed (e.g. Google Calendar's secret iCal address), as text. */
export async function calendarFeed(raw: string) {
  const u = checkUrl(raw.trim().replace(/^webcal:\/\//i, 'https://'));
  const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'text/calendar' }, redirect: 'follow', signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!r?.ok) throw new HttpError(404, 'Couldn’t load that calendar. Check the address is the secret iCal one.');
  checkUrl(r.url);
  const text = (await r.text()).slice(0, 5_000_000);
  if (!text.includes('BEGIN:VCALENDAR')) throw new HttpError(400, 'That address isn’t a calendar feed.');
  return { ics: text };
}

export async function citeMeta(raw: string): Promise<CiteMeta> {
  const u = checkUrl(raw);
  const ytLike = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/i.test(u.hostname);
  const [page, oembed] = await Promise.all([
    readHtml(u, 1_000_000).catch(() => ''),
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

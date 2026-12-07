import { useEffect, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { supabase } from '../lib/supabase';

interface Ann { announcement: string; announcement_level: 'info' | 'warn'; announcement_link: string; updated_at: string }
const KEY = 'samoilov:announcement-closed';

/**
 * Site-wide banner the owner sets in the staff panel. Closing it hides that message until a new one is posted.
 * Not on /go: the link page is its own little site and never shows samoilov.org's messages.
 */
export function Announcement() {
  const [a, setA] = useState<Ann | null>(null);
  const [closed, setClosed] = useState(() => localStorage.getItem(KEY));
  useEffect(() => {
    if (!supabase) return;
    const load = () =>
      supabase!.from('site_settings').select('announcement, announcement_level, announcement_link, updated_at').eq('id', 1).maybeSingle()
        .then(({ data }) => setA((data as Ann) ?? null), () => {});
    load();
    addEventListener('samoilov:announcement', load); // the staff panel posts a new one
    return () => removeEventListener('samoilov:announcement', load);
  }, []);
  const { path } = useLocation();
  if (path === '/go' || path.startsWith('/go/')) return null;
  if (!a?.announcement || closed === a.updated_at) return null;
  const link = a.announcement_link;
  return (
    // the outer .wrap lines it up with the page; padding on the same element would widen it past the content
    <div class="wrap">
      <div class={`announce ${a.announcement_level === 'warn' ? 'announce-warn' : ''}`} role="status">
        <span class="announce-ic" aria-hidden="true">{a.announcement_level === 'warn' ? '⚠' : '📣'}</span>
        <p>
          {a.announcement}
          {link && <> <a href={link} {...(link.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {})}>More</a></>}
        </p>
        <button
          class="announce-x"
          aria-label="Hide this message"
          onClick={() => {
            localStorage.setItem(KEY, a.updated_at);
            setClosed(a.updated_at);
          }}
        >✕</button>
      </div>
    </div>
  );
}

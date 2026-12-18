import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { supabase } from '../lib/supabase';
import { IconWarn, IconMegaphone } from './Icons';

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
      (setClosed(localStorage.getItem(KEY)), supabase!).from('site_settings').select('announcement, announcement_level, announcement_link, updated_at').eq('id', 1).maybeSingle()
        .then(({ data }) => setA((data as Ann) ?? null), () => {});
    load();
    addEventListener('samoilov:announcement', load); // the staff panel posts a new one
    return () => removeEventListener('samoilov:announcement', load);
  }, []);
  const { path } = useLocation();
  const shown = !!a?.announcement && closed !== a.updated_at && path !== '/go' && !path.startsWith('/go/');
  // where the banner ends on the page (--announce-bottom), so things placed under the top bar can sit below it
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current, root = document.documentElement.style;
    if (!shown || !el) return;
    const ro = new ResizeObserver(() => root.setProperty('--announce-bottom', `${el.getBoundingClientRect().bottom + scrollY}px`));
    ro.observe(el);
    return () => (ro.disconnect(), root.removeProperty('--announce-bottom'));
  }, [shown]);
  if (!shown) return null;
  const link = a!.announcement_link;
  return (
    // the outer .wrap lines it up with the page; padding on the same element would widen it past the content
    <div class="wrap" ref={box}>
      <div class={`announce ${a.announcement_level === 'warn' ? 'announce-warn' : ''}`} role="status">
        <span class="announce-ic" aria-hidden="true">{a.announcement_level === 'warn' ? <IconWarn class="ic" /> : <IconMegaphone class="ic" />}</span>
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

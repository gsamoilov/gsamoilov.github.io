import { useEffect, useRef, useState } from 'preact/hooks';
import { loadNote, noteKey, Notes, useNoteText } from '../game/Notes';
import { IconNote } from '../Icons';
import { IconPin } from '../Icons';

const PIN_KEY = 'samoilov:notes-pinned';
const OPEN_EVENT = 'samoilov:open-notes';

/** Under the game header: your note's first lines, so you see where you left off without opening anything. */
export function NotesStrip({ gameId, platform, userId }: { gameId: number | string; platform: 'steam' | 'igdb'; userId: string | null }) {
  const text = useNoteText(noteKey(platform, gameId, userId), () => loadNote(platform, gameId, userId));
  const preview = (text ?? '').trim().replace(/^\[ \] /gm, '☐ ').replace(/^\[x\] /gim, '☑ ').split('\n').filter(Boolean).slice(0, 2).join(' · ');
  return (
    <button class={`notes-strip ${preview ? 'has-note' : ''}`} onClick={() => dispatchEvent(new Event(OPEN_EVENT))}>
      <span class="notes-strip-ic"><IconNote /></span>
      <span class="notes-strip-body">
        <b>Where I left off</b>
        <span class={preview ? '' : 'muted'}>{text === null ? 'Loading…' : preview || 'Tap to jot down your next quest, where you stashed stuff, what to try next…'}</span>
      </span>
      <span class="notes-strip-go">{preview ? 'Edit' : 'Add'}</span>
    </button>
  );
}

/**
 * "Where I left off" as a floating button. Opens a small notes card; pinned, it stays open while you click
 * around the page (and stays pinned next time); unpinned, it closes when you click elsewhere.
 */
export function NotesDock({ gameId, platform, userId }: { gameId: number | string; platform: 'steam' | 'igdb'; userId: string | null }) {
  const [pinned, setPinned] = useState(() => localStorage.getItem(PIN_KEY) === '1');
  const [open, setOpen] = useState(pinned);
  const box = useRef<HTMLDivElement>(null);
  // while the in-page "Where I left off" strip is on screen, the floating button would just sit on top of it
  const [stripShown, setStripShown] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setStripShown(e.isIntersecting), { rootMargin: '0px 0px -80px 0px' });
    let tries = 0, timer = 0;
    const find = () => {
      const strip = document.querySelector('.notes-strip');
      if (strip) io.observe(strip);
      else if (tries++ < 20) timer = window.setTimeout(find, 300); // the strip renders after the game loads
    };
    find();
    return () => (clearTimeout(timer), io.disconnect());
  }, []);

  useEffect(() => {
    const show = () => {
      setOpen(true);
      requestAnimationFrame(() => box.current?.querySelector('textarea')?.focus());
    };
    addEventListener(OPEN_EVENT, show);
    return () => removeEventListener(OPEN_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open || pinned) return;
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open, pinned]);

  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    localStorage.setItem(PIN_KEY, next ? '1' : '0');
    if (next) setOpen(true);
  };

  return (
    <div class={`notes-dock ${open ? 'open' : ''} ${pinned ? 'pinned' : ''} ${stripShown && !open ? 'strip-shown' : ''}`} ref={box}>
      {open && (
        <div class="notes-card" role="dialog" aria-label="Where I left off">
          <div class="notes-card-head">
            <b><IconNote class="ic" /> Where I left off</b>
            <button class={`pin-btn ${pinned ? 'on' : ''}`} onClick={togglePin} aria-pressed={pinned}>
              <IconPin class="ic" /> {pinned ? 'Pinned' : 'Pin'}
            </button>
            <button class="picker-x" aria-label="Close notes" onClick={() => setOpen(false)}>✕</button>
          </div>
          <Notes appid={gameId} platform={platform} userId={userId} />
        </div>
      )}
      <button class="notes-fab" aria-expanded={open} aria-label={open ? 'Hide notes' : 'Open your notes for this game'} onClick={() => setOpen(!open)}>
        <IconNote />
        <span>Notes</span>
      </button>
    </div>
  );
}

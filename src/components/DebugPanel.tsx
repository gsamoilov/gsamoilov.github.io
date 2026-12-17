import { THEME_ASK } from './ThemeSwitcher';
import { useEffect, useState } from 'preact/hooks';
import { debugAwards, debugGuest, debugState, setDebugAwards, setDebugGuest } from '../lib/debug';
import { badgeInfo } from '../lib/badges';

/** The ?debug panel: save point spin speed vs the glitch threshold, badge triggers, award on/off. */
export function DebugPanel() {
  const [award, setAward] = useState(debugAwards());
  const [spin, setSpin] = useState(0);
  const [peak, setPeak] = useState(0);
  const [log, setLog] = useState<{ id: string; at: string; awarded: boolean }[]>([]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setSpin(debugState.spin);
      setPeak((p) => Math.max(p * 0.995, debugState.spin));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { id: string; awarded: boolean };
      setLog((l) => [{ id: d.id, at: new Date().toLocaleTimeString(), awarded: d.awarded }, ...l].slice(0, 6));
    };
    addEventListener('samoilov:badge-debug', on);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('samoilov:badge-debug', on);
    };
  }, []);

  const at = debugState.glitchAt || 20;
  return (
    <aside class={`debug-panel ${open ? '' : 'closed'}`} aria-label="Debug">
      <button class="debug-head" onClick={() => setOpen(!open)}>debug {open ? '▾' : '▸'}</button>
      {open && (
        <>
          <p class="small">Save point spin: <b>{spin.toFixed(1)}</b> / {at} rad/s · peak {peak.toFixed(1)}</p>
          {!debugState.canGlitch && <p class="small" style={{ color: '#fc6' }}>The glitch only happens on the Cyberpunk theme.</p>}
          <div class="debug-bar"><span style={{ width: `${Math.min(100, (spin / at) * 100)}%` }} class={spin >= at ? 'hot' : ''} /></div>
          <label class="small switch-row">
            <input type="checkbox" checked={award} onChange={(e) => { const v = (e.target as HTMLInputElement).checked; setAward(v); setDebugAwards(v); }} />
            <span class="switch" aria-hidden="true" /><span>Actually award badges</span>
          </label>
          <label class="small switch-row">
            <input type="checkbox" checked={debugGuest()} onChange={(e) => { setDebugGuest((e.target as HTMLInputElement).checked); location.reload(); }} />
            <span class="switch" aria-hidden="true" /><span>View as a visitor (you stay signed in)</span>
          </label>
          <button class="btn btn-ghost btn-sm" onClick={() => { localStorage.removeItem('samoilov:badges'); setLog([]); }}>Forget badges on this device</button>
          <button class="btn btn-ghost btn-sm" onClick={() => dispatchEvent(new Event(THEME_ASK))}>Ask about themes again</button>
          <ul class="debug-log">
            {log.length === 0 && <li class="muted small">No badge triggers yet.</li>}
            {log.map((l) => <li class="small">{l.at} · {badgeInfo(l.id)?.name ?? l.id} · {l.awarded ? 'awarded' : 'not awarded'}</li>)}
          </ul>
          <p class="muted small">Turn off with ?debug=off</p>
        </>
      )}
    </aside>
  );
}

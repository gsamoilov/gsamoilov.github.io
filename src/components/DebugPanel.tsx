import { THEME_ASK } from './ThemeSwitcher';
import { useEffect, useState } from 'preact/hooks';
import { debugAwards, debugGuest, debugState, setDebugAwards, setDebugGuest } from '../lib/debug';
import { DEV_EVENT, sceneDev } from '../lib/backdrop';
import { badgeInfo } from '../lib/badges';

/**
 * The debug panel (samoilov.org/?debug, or the button on the Staff page): the current scene's rare events on
 * demand, the save point's spin vs the glitch threshold, badge triggers, award on/off, visitor view.
 */
export function DebugPanel() {
  const [award, setAward] = useState(debugAwards());
  const [spin, setSpin] = useState(0);
  const [peak, setPeak] = useState(0);
  const [log, setLog] = useState<{ id: string; at: string; awarded: boolean }[]>([]);
  const [open, setOpen] = useState(true);
  const [dev, setDev] = useState(sceneDev());

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setSpin(debugState.spin);
      setPeak((p) => Math.max(p * 0.995, debugState.spin));
      raf = requestAnimationFrame(tick);
    };
    if (open) raf = requestAnimationFrame(tick);
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { id: string; awarded: boolean };
      setLog((l) => [{ id: d.id, at: new Date().toLocaleTimeString(), awarded: d.awarded }, ...l].slice(0, 6));
    };
    const onDev = () => setDev(sceneDev());
    addEventListener('samoilov:badge-debug', on);
    addEventListener(DEV_EVENT, onDev);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('samoilov:badge-debug', on);
      removeEventListener(DEV_EVENT, onDev);
    };
  }, [open]);

  const at = debugState.glitchAt || 20;
  const actions = Object.entries(dev);
  return (
    <aside class={`debug-panel ${open ? '' : 'closed'}`} aria-label="Debug">
      <button class="debug-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="debug-dot" aria-hidden="true" />Debug<span class="debug-chev" aria-hidden="true">{open ? '–' : '+'}</span>
      </button>
      {open && (
        <div class="debug-body">
          <section>
            <h4>Scene</h4>
            {actions.length ? (
              <div class="debug-chips">
                {actions.map(([name, run]) => <button class="debug-chip" onClick={run}>{name}</button>)}
              </div>
            ) : <p class="debug-note">Nothing to summon in this theme.</p>}
            <p class="debug-note">Most events need the home page, scrolled to the top.</p>
          </section>
          <section>
            <h4>Save point spin</h4>
            <div class="debug-bar"><span style={{ width: `${Math.min(100, (spin / at) * 100)}%` }} class={spin >= at ? 'hot' : ''} /></div>
            <p class="debug-note">{spin.toFixed(1)} / {at} rad/s · peak {peak.toFixed(1)}{!debugState.canGlitch && ' · glitch is Cyberpunk only'}</p>
          </section>
          <section>
            <h4>Badges</h4>
            <label class="switch-row">
              <input type="checkbox" checked={award} onChange={(e) => { const v = (e.target as HTMLInputElement).checked; setAward(v); setDebugAwards(v); }} />
              <span class="switch" aria-hidden="true" /><span>Actually award them</span>
            </label>
            <ul class="debug-log">
              {log.length === 0 && <li class="debug-note">No triggers yet.</li>}
              {log.map((l) => <li><span>{badgeInfo(l.id)?.name ?? l.id}</span><span class={l.awarded ? 'ok' : ''}>{l.awarded ? 'awarded' : 'dry run'} · {l.at}</span></li>)}
            </ul>
            <div class="debug-chips">
              <button class="debug-chip" onClick={() => { localStorage.removeItem('samoilov:badges'); setLog([]); }}>Forget local badges</button>
            </div>
          </section>
          <section>
            <h4>View</h4>
            <label class="switch-row">
              <input type="checkbox" checked={debugGuest()} onChange={(e) => { setDebugGuest((e.target as HTMLInputElement).checked); location.reload(); }} />
              <span class="switch" aria-hidden="true" /><span>As a visitor (you stay signed in)</span>
            </label>
            <div class="debug-chips">
              <button class="debug-chip" onClick={() => dispatchEvent(new Event(THEME_ASK))}>Theme prompt</button>
              <button class="debug-chip" onClick={() => { localStorage.removeItem('samoilov:companion-seen'); location.assign('/'); }}>Reset tour</button>
              <button class="debug-chip" onClick={() => location.assign(location.pathname + '?debug=off')}>Close debug</button>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
}

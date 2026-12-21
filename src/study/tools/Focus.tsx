import { useEffect, useRef, useState } from 'preact/hooks';
import { useSaved } from '../store';
import { SubjectSelect, useSubjectName } from '../subjects';
import { Field, Icon, IconBtn, Tabs, toast } from '../ui';

const SOUNDS = [['off', 'Off'], ['rain', 'Rain'], ['waves', 'Waves'], ['brown', 'Brown noise'], ['pink', 'Pink noise'], ['white', 'White noise']] as const;
type Sound = (typeof SOUNDS)[number][0];

// ---------- sounds: made from noise in the browser, so there's nothing to download ----------
let ctx: AudioContext | null = null;
let playing: { stop: () => void; gain: GainNode } | null = null;
function noise(kind: 'white' | 'pink' | 'brown', seconds = 6) {
  const c = ctx!;
  const buf = c.createBuffer(2, c.sampleRate * seconds, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.25;
      else if (kind === 'brown') d[i] = last = (last + 0.02 * w) / 1.02, d[i] *= 3;
      else {
        // Paul Kellet's pink noise filter
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    }
    // fade the loop's ends together so it doesn't click when it repeats
    const fade = Math.floor(c.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i] * t + d[d.length - fade + i] * (1 - t);
    }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}
function play(sound: Sound, volume: number) {
  playing?.stop();
  playing = null;
  if (sound === 'off') return;
  ctx ??= new AudioContext();
  const c = ctx;
  const gain = c.createGain();
  gain.gain.value = volume;
  gain.connect(c.destination);
  const src = noise(sound === 'rain' ? 'pink' : sound === 'waves' ? 'brown' : sound);
  let out: AudioNode = src;
  const stops: AudioScheduledSourceNode[] = [src];
  if (sound === 'rain') {
    const hp = new BiquadFilterNode(c, { type: 'highpass', frequency: 450 });
    const lp = new BiquadFilterNode(c, { type: 'lowpass', frequency: 7000 });
    out.connect(hp), hp.connect(lp), (out = lp);
  }
  if (sound === 'waves') {
    // the swell: a slow wobble in volume
    const swell = c.createGain();
    swell.gain.value = 0.6;
    const lfo = new OscillatorNode(c, { frequency: 0.09 });
    const depth = new GainNode(c, { gain: 0.45 });
    lfo.connect(depth), depth.connect(swell.gain), lfo.start(), stops.push(lfo);
    out.connect(swell), (out = swell);
  }
  out.connect(gain);
  src.start();
  playing = { gain, stop: () => (stops.forEach((s) => s.stop()), gain.disconnect()) };
}
function chime() {
  ctx ??= new AudioContext();
  const c = ctx, t = c.currentTime;
  [660, 880].forEach((f, i) => {
    const o = new OscillatorNode(c, { frequency: f, type: 'sine' });
    const g = new GainNode(c, { gain: 0 });
    g.gain.linearRampToValueAtTime(0.18, t + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 1.2);
    o.connect(g).connect(c.destination);
    o.start(t + i * 0.18);
    o.stop(t + i * 0.18 + 1.3);
  });
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// stays mounted while other tools are open, so the timer keeps running
export function Focus({ visible = true }: { visible?: boolean }) {
  const [len, setLen] = useSaved('focus-len', { work: 25, rest: 5 });
  const [done, setDone] = useSaved('focus-done', 0);
  const [log, setLog] = useSaved<FocusLog[]>('focus-log', []);
  const [subject, setSubject] = useSaved('focus-subject', '');
  const subjectRef = useRef(subject);
  subjectRef.current = subject;
  const [sound, setSound] = useSaved<Sound>('sound', 'off');
  const [volume, setVolume] = useSaved('volume', 0.5);
  const [mode, setMode] = useState<'work' | 'rest'>('work');
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(len.work * 60);
  const [audioOn, setAudioOn] = useState(!!playing);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (endAt === null) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s > 0) return;
      const next = modeRef.current === 'work' ? 'rest' : 'work';
      if (modeRef.current === 'work') {
        setDone((n) => n + 1);
        setLog((l) => [...l, { date: dayKey(new Date()), min: len.work, subject: subjectRef.current }].slice(-2000));
      }
      chime();
      toast(next === 'rest' ? 'Time for a break' : 'Back to work');
      setMode(next);
      setLeft(len[next] * 60);
      setEndAt(null);
    }, 250);
    return () => clearInterval(t);
  }, [endAt]);
  useEffect(() => {
    if (endAt) document.title = `${clock(left)} · ${mode === 'work' ? 'Focus' : 'Break'}`;
    else if (visible) document.title = 'Focus · /study.';
  }, [left, endAt, visible]);
  useEffect(() => void (playing && (playing.gain.gain.value = volume)), [volume]);

  const reset = (m = mode) => (setEndAt(null), setMode(m), setLeft(len[m] * 60));
  const pickSound = (s: Sound) => {
    setSound(s);
    play(s, volume);
    setAudioOn(s !== 'off');
  };

  return (
    <>
      <div class="head">
        <h1>Focus</h1>
        <p>Work in focused blocks with short breaks, with background sound if it helps.</p>
      </div>
      <div class="cols">
        <div class="stack" style="justify-items:center">
          <Tabs label="Phase" value={mode} onChange={(m) => reset(m)} options={[['work', 'Focus'], ['rest', 'Break']]} />
          <p class="timer" role="timer" aria-live="off">{clock(left)}</p>
          <div class="row">
            <button class="btn primary" style="min-width:110px" onClick={() => setEndAt(endAt ? null : Date.now() + left * 1000)}><Icon name={endAt ? 'pause' : 'play'} size={15} /> {endAt ? 'Pause' : 'Start'}</button>
            <IconBtn icon="reset" label="Reset timer" onClick={() => reset()} />
          </div>
          <div style="width:min(100%,260px)"><SubjectSelect value={subject} onChange={setSubject} /></div>
          <p class="muted small">{done} focus block{done === 1 ? '' : 's'} done{done > 0 && <> · <button class="link" onClick={() => setDone(0)}>reset count</button></>}</p>
        </div>
        <div class="stack">
          <div class="fields">
            {(['work', 'rest'] as const).map((k) => (
              <Field label={`${k === 'work' ? 'Focus' : 'Break'} length (minutes)`}>
                <input type="number" min="1" max="180" value={len[k]} onChange={(e) => {
                  const v = Math.min(180, Math.max(1, Math.round(+e.currentTarget.value) || 1));
                  setLen({ ...len, [k]: v });
                  if (k === mode && !endAt) setLeft(v * 60);
                }} />
              </Field>
            ))}
          </div>
          <h2 style="margin-top:8px">Background sound</h2>
          <div class="sound-grid" role="radiogroup" aria-label="Background sound">
            {SOUNDS.map(([id, label]) => (
              <button role="radio" aria-checked={(audioOn ? sound : 'off') === id} class={(audioOn ? sound : 'off') === id ? 'on' : ''} onClick={() => pickSound(id)}>{label}</button>
            ))}
          </div>
          <Field label="Volume"><input type="range" min="0" max="1" step="0.01" value={volume} onInput={(e) => setVolume(+e.currentTarget.value)} /></Field>
          <p class="muted small">The sound keeps playing while you use the other tools.</p>
        </div>
      </div>
      <FocusStats log={log} />
    </>
  );
}

type FocusLog = { date: string; min: number; subject: string };
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hm = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

/** Totals per day for the last `n` days (oldest first), and the run of days in a row with any focus, ending today or yesterday. */
export function focusSummary(log: FocusLog[], now = new Date(), n = 7) {
  const per = new Map<string, number>();
  for (const e of log) per.set(e.date, (per.get(e.date) ?? 0) + e.min);
  const day = (back: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  const days = Array.from({ length: n }, (_, i) => { const d = day(n - 1 - i); return { date: d, min: per.get(dayKey(d)) ?? 0 }; });
  let streak = 0;
  for (let b = per.has(dayKey(day(0))) ? 0 : 1; per.has(dayKey(day(b))); b++) streak++;
  return { days, streak, total: log.reduce((t, e) => t + e.min, 0) };
}

function FocusStats({ log }: { log: FocusLog[] }) {
  const name = useSubjectName();
  const { days, streak, total } = focusSummary(log);
  const week = days.reduce((t, d) => t + d.min, 0);
  const max = Math.max(...days.map((d) => d.min), 1);
  const weekStart = dayKey(days[0].date);
  const bySubject = [...log.filter((e) => e.date >= weekStart).reduce((m, e) => m.set(e.subject, (m.get(e.subject) ?? 0) + e.min), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return (
    <section>
      <h2 style="margin-bottom:12px">Your focus</h2>
      {log.length === 0 ? <p class="empty">Finish a focus block and your time shows up here.</p> : (
        <div class="cols">
          <div class="stack">
            <div class="stats two">
              <div class="stat"><b>{hm(days[6].min)}</b><span>today</span></div>
              <div class="stat"><b>{hm(week)}</b><span>last 7 days</span></div>
              <div class="stat"><b>{streak}</b><span>day{streak === 1 ? '' : 's'} in a row</span></div>
              <div class="stat"><b>{hm(total)}</b><span>all time</span></div>
            </div>
          </div>
          <div class="stack">
            <div class="bars" role="img" aria-label={`Minutes of focus per day: ${days.map((d) => `${d.date.toLocaleDateString(undefined, { weekday: 'long' })} ${d.min}`).join(', ')}`}>
              {days.map((d, i) => (
                <div class="bar" title={`${d.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}: ${hm(d.min)}`}>
                  <span class="bar-v num">{d.min || ''}</span>
                  <i style={{ height: `calc(${d.min / max} * (100% - 16px))` }} />
                  <span class={`bar-d${i === 6 ? ' today' : ''}`}>{d.date.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                </div>
              ))}
            </div>
            {bySubject.length > 0 && (
              <ul class="list">
                {bySubject.map(([id, m]) => <li><span class="grow">{name(id) || 'No subject'}</span><span class="num small">{hm(m)}</span></li>)}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

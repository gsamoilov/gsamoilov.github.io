import { describe, fitLine, fmt } from '../math';
import { useSaved } from '../store';
import { Field } from '../ui';

const read = (s: string) => {
  const parts = s.split(/[\s,;]+/).filter(Boolean);
  const nums = parts.map((x) => Number(x.replace(/[−–]/g, '-')));
  return { nums: nums.filter((n) => Number.isFinite(n)), bad: parts.filter((_, i) => !Number.isFinite(nums[i])) };
};
const show = (n: number) => (Number.isFinite(n) ? fmt(+n.toPrecision(6)) : '–');

/** Paste a list of numbers for its averages and spread; add a second list for the line of best fit. */
export function Stats() {
  const [data, setData] = useSaved('stats', { x: '', y: '' });
  const x = read(data.x), y = read(data.y);
  const s = describe(x.nums), line = y.nums.length ? fitLine(x.nums, y.nums) : null;
  const bad = [...x.bad, ...y.bad];
  const tiles: [string, string][] = !s ? [] : [
    [String(s.n), 'numbers'], [show(s.mean), 'mean'], [show(s.median), 'median'], [s.mode.length && s.mode.length <= 3 ? s.mode.map(show).join(', ') : '–', 'mode'],
    [show(s.sd), 'standard deviation (sample)'], [show(s.sdp), 'standard deviation (population)'], [show(s.q3 - s.q1), 'interquartile range'], [show(s.sum), 'sum'],
    [show(s.min), 'lowest'], [show(s.q1), 'lower quartile'], [show(s.q3), 'upper quartile'], [show(s.max), 'highest'],
  ];
  return (
    <div class="stack" style="gap:20px">
      <div class="cols">
        <Field label="Numbers, separated by spaces, commas or lines"><textarea class="mono" rows={4} value={data.x} placeholder="4, 8, 15, 16, 23, 42" onInput={(e) => setData({ ...data, x: e.currentTarget.value })} /></Field>
        <Field label="Second list, for a line of best fit (optional)"><textarea class="mono" rows={4} value={data.y} placeholder="one y for every x, in the same order" onInput={(e) => setData({ ...data, y: e.currentTarget.value })} /></Field>
      </div>
      {bad.length > 0 && <p class="small bad">Not {bad.length === 1 ? 'a number' : 'numbers'}, so left out: {bad.slice(0, 5).join(', ')}</p>}
      {!s ? <p class="empty">Averages, spread and quartiles show up here.</p> : <div class="stats even">{tiles.map(([v, l]) => <div class="stat"><b>{v}</b><span>{l}</span></div>)}</div>}
      {y.nums.length > 0 && (!line ? <p class="small bad">{x.nums.length !== y.nums.length ? `The lists need the same length: ${x.nums.length} and ${y.nums.length} now.` : 'A line needs at least two different x values.'}</p> : (
        <div class="stats two">
          <div class="stat"><b>y = {show(line.m)}x {line.b < 0 ? '−' : '+'} {show(Math.abs(line.b))}</b><span>line of best fit</span></div>
          <div class="stat"><b>{show(line.r)}</b><span>correlation, r{Number.isFinite(line.r) && ` · r² = ${show(line.r ** 2)}`}</span></div>
        </div>
      ))}
    </div>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import { isDebug } from '../lib/debug';
import { animateOut } from '../lib/animateOut';
import { useAuth } from '../lib/auth';
import { useAsync, useLiveAsync, timeAgo, useTitle } from '../lib/useAsync';
import { SteamButton } from '../components/SteamButton';
import {
  announce, modEdit, modRole, staffFeedback, staffFeedbackSet, staffHealth, staffLog, staffOverview, staffUsers,
  type FeedbackItem, type Role, type StaffOverview, type StaffPerson, type StaffUser,
} from '../platform/steamClient';
import { askConfirm, showAlert } from '../components/Dialog';
import { IconBug, IconBulb, IconChat, IconCrown, IconShield, IconLock, IconMegaphone, IconWarn } from '../components/Icons';

type Tab = 'overview' | 'users' | 'feedback' | 'staff' | 'log';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'staff', label: 'Staff' },
  { id: 'log', label: 'Log' },
];
const RANK: Record<Role, number> = { user: 0, mod: 1, owner: 2 };
const ago = (iso: string | null) => (iso ? timeAgo(Date.parse(iso) / 1000) : 'never');
const pageOf = (p: { handle: string | null; steamid: string }) => `/u/${p.handle || p.steamid}`;
const ROLE_MARK: Record<Role, preact.ComponentChildren> = { owner: <><IconCrown class="ic" /> Owner</>, mod: <><IconShield class="ic" /> Mod</>, user: '' };

/** samoilov.org/staff: control panel for the owner and moderators. The server checks every request again. */
export function StaffPage() {
  const { ready, session, profile } = useAuth();
  useTitle('Staff');
  const [tab, setTabState] = useState<Tab>(() => {
    const t = new URLSearchParams(location.search).get('tab') as Tab;
    return TABS.some((x) => x.id === t) ? t : 'overview';
  });
  const setTab = (t: Tab) => {
    setTabState(t);
    history.replaceState(history.state, '', t === 'overview' ? '/staff' : `/staff?tab=${t}`);
  };
  const [tick, setTick] = useState(0);
  const reload = () => setTick((n) => n + 1);
  const isStaff = profile?.role === 'mod' || profile?.role === 'owner';
  // changes made here show at once; the overview then refreshes quietly in the background
  const [ov, patchOv] = useLiveAsync(isStaff ? () => staffOverview() : null, [isStaff, tick]);
  const patchStaff = (p: StaffPerson, role: 'mod' | 'user') =>
    patchOv((d) => ({ ...d, staff: role === 'user' ? d.staff.filter((x) => x.steamid !== p.steamid) : [...d.staff.filter((x) => x.steamid !== p.steamid), { ...p, role }] }));
  const newDelta = (n: number) => patchOv((d) => ({ ...d, counts: { ...d.counts, feedbackNew: Math.max(0, d.counts.feedbackNew + n) } }));

  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);

  if (!ready) return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  if (!session) {
    return (
      <div class="wrap empty-page">
        <span class="empty-ic"><IconShield /></span>
        <h1>Staff</h1>
        <p class="muted">Sign in to continue.</p>
        <SteamButton />
      </div>
    );
  }
  if (!profile) return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  if (!isStaff) {
    return (
      <div class="wrap empty-page">
        <span class="empty-ic"><IconLock /></span>
        <h1>Staff only</h1>
        <p class="muted">This page is for samoilov.org moderators.</p>
        <a class="btn btn-ghost" href="/">Back home</a>
      </div>
    );
  }
  const myRole = profile.role as 'mod' | 'owner';
  const data = ov.status === 'ok' ? ov.data : null;

  return (
    <div class="wrap staff-page">
      <div class="staff-head">
        <div>
          <p class="eyebrow">Control panel</p>
          <h1 class="page-title">Staff</h1>
        </div>
        <div class="staff-head-r">
          {/* debug mode: summon scene events, test badges, view as a visitor */}
          <a class="btn btn-ghost btn-sm" href={isDebug() ? '/?debug=off' : '/?debug'}>{isDebug() ? 'Debug off' : 'Debug mode'}</a>
          <span class="pill">{ROLE_MARK[myRole]} · {profile.persona_name}</span>
        </div>
      </div>
      <div class="seg staff-tabs" role="tablist">
        {TABS.map((t) => (
          <button role="tab" aria-selected={tab === t.id} aria-checked={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'feedback' && data && data.counts.feedbackNew > 0 && <span class="staff-count">{data.counts.feedbackNew}</span>}
          </button>
        ))}
      </div>
      {ov.status === 'error' && <p class="form-err">{ov.error}</p>}
      {tab === 'overview' && (data ? <Overview d={data} myRole={myRole} onChanged={reload} goTab={setTab} /> : ov.status === 'loading' && <Loading />)}
      {tab === 'users' && <Users myRole={myRole} onChanged={reload} />}
      {tab === 'feedback' && <Feedback myRole={myRole} onNewDelta={newDelta} />}
      {tab === 'staff' && (data ? <Staff d={data} myRole={myRole} onChanged={reload} patchStaff={patchStaff} /> : <Loading />)}
      {tab === 'log' && <Log />}
    </div>
  );
}

const Loading = () => <div class="staff-loading"><div class="spinner" aria-hidden="true" /></div>;

/** "excited leopard" → "Excited leopard" */
const nick = (a: string) => a.charAt(0).toUpperCase() + a.slice(1);

function Who({ p, sub, alias }: { p: StaffPerson | null; sub?: string; alias?: string }) {
  if (!p) return (
    <span class="staff-who muted">
      {alias ? <span class="staff-alias">{nick(alias)}</span> : 'Anonymous'}{sub ? ` · ${sub}` : ''}
    </span>
  );
  return (
    <a class="staff-who" href={pageOf(p)}>
      {p.avatar ? <img class="avatar" src={p.avatar} alt="" width={28} height={28} loading="lazy" /> : <span class="avatar" />}
      <span class="staff-who-name">{p.name}</span>
      {p.role !== 'user' && <span class="staff-role">{ROLE_MARK[p.role]}</span>}
      {sub && <span class="muted"> · {sub}</span>}
      {alias && <span class="staff-alias muted">{nick(alias)}</span>}
    </a>
  );
}

// ---------- overview ----------

function Overview({ d, myRole, onChanged, goTab }: { d: StaffOverview; myRole: 'mod' | 'owner'; onChanged: () => void; goTab: (t: Tab) => void }) {
  const c = d.counts;
  const max = Math.max(1, ...d.signups.map((s) => s.n));
  const month = d.signups.reduce((a, s) => a + s.n, 0);
  const tiles: [string | number, string, Tab?][] = [
    [c.total, 'Users', 'users'],
    [`+${c.new7}`, 'New this week', 'users'],
    [c.active1, 'Active today'],
    [c.active7, 'Active this week'],
    [c.publicPages, 'Public pages'],
    [c.psn + c.xbox, `Consoles linked (${c.psn} PS · ${c.xbox} Xbox)`],
    [c.feedbackNew, `New feedback (${c.feedbackAll} total)`, 'feedback'],
    [c.hidden, 'Pages hidden by mods', 'users'],
  ];
  return (
    <div class="staff-grid">
      <div class="stats-grid staff-tiles">
        {tiles.map(([n, label, to]) =>
          to ? (
            <button class="big-stat staff-tile" onClick={() => goTab(to)}><b>{n}</b><span>{label}</span></button>
          ) : (
            <div class="big-stat"><b>{n}</b><span>{label}</span></div>
          )
        )}
      </div>

      <section class="card pad">
        <h2 class="sub-head">Sign-ups · last 30 days <span class="staff-dim">· {month} total</span></h2>
        <div class="staff-bars" role="img" aria-label={`${month} sign-ups in the last 30 days`}>
          {d.signups.map((s) => (
            <span class="staff-bar" aria-label={`${s.day}: ${s.n}`} role="img" style={{ height: `${Math.max(3, (s.n / max) * 100)}%`, opacity: s.n ? 1 : 0.25 }} />
          ))}
        </div>
        <div class="staff-bars-axis muted"><span>{d.signups[0]?.day.slice(5)}</span><span>today</span></div>
      </section>

      <section class="card pad">
        <h2 class="sub-head">Most played on samoilov</h2>
        {d.topPlaying.length ? (
          <ol class="staff-top">
            {d.topPlaying.map((g) => (
              <li>
                <a href={g.platform === 'steam' ? `/game/${g.id}` : g.platform === 'igdb' ? `/g/${g.id}` : '#'}>{g.name}</a>
                <span class="muted">{g.players} {g.players === 1 ? 'player' : 'players'}</span>
              </li>
            ))}
          </ol>
        ) : <p class="muted small">Nobody has marked a game as Playing yet.</p>}
      </section>

      <AnnouncementEditor d={d} myRole={myRole} onChanged={onChanged} />
      <Health />
    </div>
  );
}

function AnnouncementEditor({ d, myRole, onChanged }: { d: StaffOverview; myRole: 'mod' | 'owner'; onChanged: () => void }) {
  const a = d.announcement;
  const [text, setText] = useState(a.announcement);
  const [level, setLevel] = useState<'info' | 'warn'>(a.announcement_level);
  const [link, setLink] = useState(a.announcement_link);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (t: string) => {
    setBusy(true);
    setMsg('');
    try {
      await announce({ text: t, level, link: t ? link : '' });
      if (!t) setText('');
      setMsg(t ? 'Posted. Everyone sees it at the top of the site.' : 'Removed.');
      dispatchEvent(new Event('samoilov:announcement'));
      onChanged();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <section class="card pad staff-announce">
      <h2 class="sub-head">Site announcement</h2>
      {myRole !== 'owner' ? (
        <p class="small">{a.announcement || <span class="muted">None right now.</span>} <span class="muted">(only the owner posts these)</span></p>
      ) : (
        <>
          <p class="muted small">A one-line banner at the top of every page, e.g. new features or downtime. Visitors can close it.</p>
          <textarea class="notes" maxLength={280} placeholder="Nothing posted" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
          <div class="staff-row">
            <div class="seg" role="radiogroup" aria-label="Style">
              <button role="radio" aria-checked={level === 'info'} onClick={() => setLevel('info')}><IconMegaphone class="ic" /> Info</button>
              <button role="radio" aria-checked={level === 'warn'} onClick={() => setLevel('warn')}><IconWarn class="ic" /> Warning</button>
            </div>
            <input class="text-input" maxLength={300} placeholder="Optional link (/about or https://…)" value={link} onInput={(e) => setLink((e.target as HTMLInputElement).value)} />
          </div>
          <div class="staff-row">
            <button class="btn btn-primary btn-sm" disabled={busy || !text.trim()} onClick={() => save(text.trim())}>Post</button>
            {a.announcement && <button class="btn btn-ghost btn-sm" disabled={busy} onClick={() => save('')}>Remove</button>}
            {a.updated_at && a.announcement && <span class="muted small">posted {ago(a.updated_at)}</span>}
          </div>
          {msg && <p class="small">{msg}</p>}
        </>
      )}
    </section>
  );
}

function Health() {
  const h = useAsync(() => staffHealth(), []);
  return (
    <section class="card pad">
      <h2 class="sub-head">System</h2>
      {h.status === 'loading' && <Loading />}
      {h.status === 'error' && <p class="form-err">{h.error}</p>}
      {h.status === 'ok' && (
        <ul class="staff-health">
          {h.data.integrations.map((i) => (
            <li><span class={i.ok ? 'ok-text' : 'staff-bad'}>{i.ok ? '●' : '○'}</span> {i.name} <span class="muted">{i.ok ? 'set up' : 'not configured'}</span></li>
          ))}
          {h.data.psnDaysLeft !== null && (
            <li>
              <span class={h.data.psnDaysLeft > 14 ? 'ok-text' : 'staff-bad'}>●</span> PlayStation token{' '}
              <span class={h.data.psnDaysLeft > 14 ? 'muted' : 'staff-bad'}>{h.data.psnDaysLeft} days left{h.data.psnDaysLeft <= 14 ? ' — renew PSN_NPSSO soon' : ''}</span>
            </li>
          )}
          {h.data.cacheRows !== null && <li><span class="muted">●</span> {h.data.cacheRows.toLocaleString()} cached API responses</li>}
        </ul>
      )}
    </section>
  );
}

// ---------- users ----------

function Users({ myRole, onChanged }: { myRole: 'mod' | 'owner'; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'new' | 'active' | 'name'>('new');
  const [filter, setFilter] = useState<'all' | 'staff' | 'hidden'>('all');
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => (setQuery(q), setPage(0)), 300);
    return () => clearTimeout(t);
  }, [q]);
  const [r, patch] = useLiveAsync(() => staffUsers({ q: query, sort, filter, page }), [query, sort, filter, page, tick]);
  /** Shows a change on the row at once (or drops the row if it no longer fits the filter), then saves it. */
  const change = async (u: StaffUser, edit: Partial<StaffUser>, save: () => Promise<unknown>, el?: Element | null) => {
    const next = { ...u, ...edit };
    const gone = (filter === 'hidden' && !next.modHidden) || (filter === 'staff' && next.role === 'user');
    if (gone) await animateOut(el);
    patch((d) => ({ ...d, total: d.total - (gone ? 1 : 0), users: gone ? d.users.filter((x) => x.steamid !== u.steamid) : d.users.map((x) => (x.steamid === u.steamid ? next : x)) }));
    try {
      await save();
      if (edit.role) onChanged();
    } catch (e) {
      setTick((n) => n + 1); // put the real state back
      throw e;
    }
  };
  return (
    <section class={`staff-users${r.status === 'ok' && r.refreshing ? ' staff-refreshing' : ''}`}>
      <div class="staff-row staff-filters">
        <span class="search-field">
          <input class="text-input" type="search" placeholder="Search name, custom link or SteamID" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
          {(q !== query || (r.status === 'ok' && r.refreshing) || r.status === 'loading') && <span class="search-busy" role="status" aria-label="Searching" />}
        </span>
        <div class="seg" role="radiogroup" aria-label="Sort">
          {([['new', 'Newest'], ['active', 'Active'], ['name', 'A–Z']] as const).map(([k, l]) => (
            <button role="radio" aria-checked={sort === k} onClick={() => (setSort(k), setPage(0))}>{l}</button>
          ))}
        </div>
        <div class="seg" role="radiogroup" aria-label="Show">
          {([['all', 'All'], ['staff', 'Staff'], ['hidden', 'Hidden']] as const).map(([k, l]) => (
            <button role="radio" aria-checked={filter === k} onClick={() => (setFilter(k), setPage(0))}>{l}</button>
          ))}
        </div>
      </div>
      {r.status === 'loading' && <Loading />}
      {r.status === 'error' && <p class="form-err">{r.error}</p>}
      {r.status === 'ok' && (
        <>
          <p class="muted small">{r.data.total.toLocaleString()} {r.data.total === 1 ? 'user' : 'users'}{query ? ` matching “${query}”` : ''}</p>
          <ul class="staff-list">
            {r.data.users.map((u) => <UserRow key={u.steamid} u={u} myRole={myRole} change={change} />)}
            {!r.data.users.length && <li class="muted">Nobody here.</li>}
          </ul>
          {r.data.total > r.data.pageSize && (
            <div class="staff-row staff-pager">
              <button class="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>← Newer</button>
              <span class="muted small">page {page + 1} of {Math.ceil(r.data.total / r.data.pageSize)}</span>
              <button class="btn btn-ghost btn-sm" disabled={(page + 1) * r.data.pageSize >= r.data.total} onClick={() => setPage(page + 1)}>Older →</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

type Change = (u: StaffUser, edit: Partial<StaffUser>, save: () => Promise<unknown>, el?: Element | null) => Promise<void>;

function UserRow({ u, myRole, change }: { u: StaffUser; myRole: 'mod' | 'owner'; change: Change }) {
  const [err, setErr] = useState('');
  const row = useRef<HTMLLIElement>(null);
  const canMod = RANK[myRole] > RANK[u.role];
  const id = u.handle || u.steamid;
  const run = async (edit: Partial<StaffUser>, f: () => Promise<unknown>, confirmText: string) => {
    if (!(await askConfirm(confirmText))) return;
    setErr('');
    change(u, edit, f, row.current).catch((e) => setErr((e as Error).message));
  };
  return (
    <li ref={row} class="staff-user card">
      <a class="staff-user-main" href={pageOf(u)}>
        {u.avatar ? <img class="avatar" src={u.avatar} alt="" width={40} height={40} loading="lazy" /> : <span class="avatar" />}
        <span class="staff-user-id">
          <b>{u.name}{u.role !== 'user' && <span class="staff-role"> {ROLE_MARK[u.role]}</span>}</b>
          <span class="muted small">{u.handle ? `/u/${u.handle} · ` : ''}{u.steamid}</span>
        </span>
      </a>
      <div class="stat-row-inline staff-user-pills">
        <span class="pill">joined {ago(u.joined)}</span>
        <span class="pill">seen {ago(u.lastSeen)}</span>
        {u.playing > 0 && <span class="pill">{u.playing} playing</span>}
        {u.consoles.map((c) => <span class="pill">{c.platform === 'psn' ? 'PS' : 'Xbox'} {c.handle}</span>)}
        {!u.steamPublic && <span class="pill pill-warn">Steam private</span>}
        {!u.publicPage && <span class="pill">page off</span>}
        {u.modHidden && <span class="pill pill-warn">hidden by mods</span>}
      </div>
      {canMod && (
        <div class="staff-user-actions">
          {u.modHidden
            ? <button class="btn btn-ghost btn-sm" onClick={() => run({ modHidden: false }, () => modEdit(id, 'unhide'), `Make ${u.name}'s page visible again?`)}>Unhide</button>
            : <button class="btn btn-ghost btn-sm mod-danger" onClick={() => run({ modHidden: true }, () => modEdit(id, 'hide'), `Hide ${u.name}'s page from everyone?`)}>Hide page</button>}
          {myRole === 'owner' && (u.role === 'mod'
            ? <button class="btn btn-ghost btn-sm" onClick={() => run({ role: 'user' }, () => modRole(id, 'user'), `Remove ${u.name} from staff?`)}>Remove from staff</button>
            : <button class="btn btn-ghost btn-sm" onClick={() => run({ role: 'mod' }, () => modRole(id, 'mod'), `Make ${u.name} a moderator? They get this panel and can moderate users' pages.`)}>Make moderator</button>)}
          <a class="btn btn-ghost btn-sm" href={pageOf(u)}>More tools…</a>
        </div>
      )}
      {err && <p class="form-err">{err}</p>}
    </li>
  );
}

// ---------- feedback ----------

const KIND_MARK = { bug: <><IconBug class="ic" /> Bug</>, idea: <><IconBulb class="ic" /> Idea</>, other: <><IconChat class="ic" /> Other</> };

type FeedbackPatch = Parameters<typeof staffFeedbackSet>[1];

function Feedback({ myRole, onNewDelta }: { myRole: 'mod' | 'owner'; onNewDelta: (n: number) => void }) {
  const [status, setStatus] = useState<'new' | 'seen' | 'done' | 'all'>('new');
  const [tick, setTick] = useState(0);
  const [r, patch] = useLiveAsync(() => staffFeedback(status === 'all' ? undefined : status), [status, tick]);
  /** Updates the list right away (no reload), then saves; if saving fails, the real list comes back. */
  const apply = async (f: FeedbackItem, p: FeedbackPatch, el?: Element | null) => {
    const after = p.delete ? null : (p.status ?? f.status);
    const gone = p.delete || (status !== 'all' && after !== status);
    if (gone) await animateOut(el); // slide out, then leave the list
    patch((list) => (gone ? list.filter((x) => x.id !== f.id) : list.map((x) => (x.id === f.id ? { ...x, status: after ?? x.status, note: p.note ?? x.note } : x))));
    const delta = (after === 'new' ? 1 : 0) - (f.status === 'new' ? 1 : 0);
    if (delta) onNewDelta(delta);
    try {
      await staffFeedbackSet(f.id, p);
    } catch (e) {
      void showAlert((e as Error).message);
      if (delta) onNewDelta(-delta);
      setTick((n) => n + 1);
    }
  };
  return (
    <section class={r.status === 'ok' && r.refreshing ? 'staff-refreshing' : ''}>
      <div class="seg" role="radiogroup" aria-label="Show">
        {([['new', 'New'], ['seen', 'Seen'], ['done', 'Done'], ['all', 'All']] as const).map(([k, l]) => (
          <button role="radio" aria-checked={status === k} onClick={() => setStatus(k)}>{l}</button>
        ))}
      </div>
      {r.status === 'loading' && <Loading />}
      {r.status === 'error' && <p class="form-err">{r.error}</p>}
      {r.status === 'ok' && (
        <ul class="staff-list">
          {r.data.map((f) => <FeedbackCard key={f.id} f={f} myRole={myRole} apply={apply} />)}
          {!r.data.length && <li class="muted staff-empty">{status === 'new' ? 'Inbox zero.' : 'Nothing here.'}</li>}
        </ul>
      )}
    </section>
  );
}

function FeedbackCard({ f, myRole, apply }: { f: FeedbackItem; myRole: 'mod' | 'owner'; apply: (f: FeedbackItem, p: FeedbackPatch, el?: Element | null) => Promise<void> }) {
  const [note, setNote] = useState(f.note);
  const card = useRef<HTMLLIElement>(null);
  const set = (p: FeedbackPatch) => apply(f, p, card.current);
  return (
    <li ref={card} class={`card staff-fb staff-fb-${f.status}`}>
      <div class="staff-fb-head">
        <span class="pill">{KIND_MARK[f.kind]}</span>
        <Who p={f.from} sub={!f.from && f.contact ? f.contact : undefined} alias={f.alias} />
        <span class="muted small staff-fb-when">{ago(f.at)}</span>
        {f.ip !== undefined && <SenderInfo f={f} />}
      </div>
      <p class="staff-fb-msg">{f.message}</p>
      <p class="muted small staff-fb-meta">
        {f.page && <>on <a href={f.page}>{f.page}</a></>}
        {f.device && <> · {f.device}</>}
        {f.from && f.contact && <> · reply: {f.contact}</>}
      </p>
      <div class="staff-row">
        <div class="seg" role="radiogroup" aria-label="Status">
          {(['new', 'seen', 'done'] as const).map((s) => (
            <button role="radio" aria-checked={f.status === s} onClick={() => f.status !== s && set({ status: s })}>{{ new: 'New', seen: 'Seen', done: 'Done' }[s]}</button>
          ))}
        </div>
        <input
          class="text-input"
          maxLength={1000}
          placeholder="Staff note (only staff see this)"
          value={note}
          onInput={(e) => setNote((e.target as HTMLInputElement).value)}
          onBlur={() => note !== f.note && set({ note })}
        />
        {myRole === 'owner' && <button class="btn btn-ghost btn-sm mod-danger" onClick={async () => (await askConfirm('Delete this feedback for good?', { ok: 'Delete', danger: true })) && set({ delete: true })}>Delete</button>}
      </div>
    </li>
  );
}

/** Owner only: a little popup with where a message came from. */
function SenderInfo({ f }: { f: FeedbackItem }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !(e.target as Element).closest?.('.staff-info') && setOpen(false);
    addEventListener('pointerdown', close);
    return () => removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <span class="staff-info">
      <button class="staff-info-btn" aria-label="Sender info" aria-expanded={open} onClick={() => setOpen(!open)}>i</button>
      {open && (
        <span class="staff-info-pop" role="dialog" aria-label="Sender info">
          <b>IP address</b>
          {f.ip ? (
            <span class="staff-info-ip">
              <code>{f.ip}</code>
              <button
                class="btn btn-ghost btn-sm"
                onClick={() => navigator.clipboard?.writeText(f.ip!).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1200)))}
              >{copied ? 'Copied' : 'Copy'}</button>
            </span>
          ) : <span class="muted">not recorded (sent before IPs were kept)</span>}
          <span class="muted">sent {new Date(f.at).toLocaleString()}</span>
          {f.device && <span class="muted">{f.device}</span>}
        </span>
      )}
    </span>
  );
}

// ---------- staff ----------

function Staff({ d, myRole, onChanged, patchStaff }: { d: StaffOverview; myRole: 'mod' | 'owner'; onChanged: () => void; patchStaff: (p: StaffPerson, role: 'mod' | 'user') => void }) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const [hits] = useLiveAsync(myRole === 'owner' && query.length >= 2 ? () => staffUsers({ q: query }) : null, [query]);
  const change = async (p: StaffPerson, role: 'mod' | 'user', el?: Element | null) => {
    const ok = await askConfirm(role === 'mod' ? `Give ${p.name} access to this panel as a moderator?` : `Remove ${p.name} from staff?`, { ok: role === 'mod' ? 'Make moderator' : 'Remove', danger: role !== 'mod' });
    if (!ok) return;
    setMsg(role === 'mod' ? `${p.name} is now a moderator.` : `${p.name} is no longer staff.`);
    setQ('');
    if (role === 'user') await animateOut(el);
    patchStaff(p, role);
    try {
      await modRole(p.handle || p.steamid, role);
    } catch (e) {
      setMsg((e as Error).message);
    }
    onChanged(); // quietly checks the real list
  };
  return (
    <div class="staff-grid">
      <section class="card pad">
        <h2 class="sub-head">Team</h2>
        <ul class="staff-team">
          {d.staff.map((p) => (
            <li>
              <Who p={p} sub={`seen ${ago(p.lastSeen)}`} />
              {myRole === 'owner' && p.role === 'mod' && <button class="btn btn-ghost btn-sm" onClick={(e) => change(p, 'user', (e.currentTarget as HTMLElement).closest('li'))}>Remove</button>}
            </li>
          ))}
        </ul>
        <p class="muted small">Moderators can use this panel, read feedback, and hide or tidy up regular users' pages. Only the owner adds or removes staff, posts announcements and deletes feedback. Everything is logged.</p>
      </section>
      {myRole === 'owner' && (
        <section class="card pad">
          <h2 class="sub-head">Add a moderator</h2>
          <span class="search-field">
            <input class="text-input staff-add" type="search" placeholder="Their Steam name, custom link or SteamID" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
            {(q.trim() !== query || hits.status === 'loading' || (hits.status === 'ok' && hits.refreshing)) && q.trim().length >= 2 && <span class="search-busy" role="status" aria-label="Searching" />}
          </span>
          {hits.status === 'loading' && <Loading />}
          {hits.status === 'ok' && (
            <ul class="staff-team">
              {hits.data.users.slice(0, 8).map((u) => (
                <li>
                  <Who p={u} />
                  {u.role === 'user' ? <button class="btn btn-primary btn-sm" onClick={() => change(u, 'mod')}>Make moderator</button> : <span class="muted small">already staff</span>}
                </li>
              ))}
              {!hits.data.users.length && <li class="muted small">No one by that name has signed in yet. They need to sign in to samoilov.org once.</li>}
            </ul>
          )}
          {msg && <p class="small">{msg}</p>}
        </section>
      )}
    </div>
  );
}

// ---------- log ----------

const ACTION_TEXT: Record<string, string> = {
  'reset-handle': 'reset the custom link of',
  'set-bio': 'edited the bio of',
  'clear-favorites': 'cleared the favorites of',
  'clear-showcase': 'cleared the showcase of',
  'clear-wishlist': 'cleared the lists of',
  'remove-badges': 'removed badges from',
  hide: 'hid the page of',
  unhide: 'unhid the page of',
  'set-role': 'changed the role of',
  announcement: 'updated the site announcement',
  'feedback-delete': 'deleted a feedback message',
};

function Log() {
  const r = useAsync(() => staffLog(), []);
  if (r.status === 'loading') return <Loading />;
  if (r.status === 'error') return <p class="form-err">{r.error}</p>;
  if (r.status !== 'ok') return null;
  return (
    <ul class="staff-list staff-log">
      {r.data.map((l) => (
        <li class="card">
          <Who p={l.actor} />
          <span>{ACTION_TEXT[l.action] ?? l.action}</span>
          {l.target && <Who p={l.target} />}
          {l.action === 'set-role' && <span class="pill">→ {String(l.detail.role)}</span>}
          {l.action === 'announcement' && <span class="muted small">“{String(l.detail.text || '(removed)')}”</span>}
          <span class="muted small staff-fb-when">{ago(l.at)}</span>
        </li>
      ))}
      {!r.data.length && <li class="muted staff-empty">No moderation yet.</li>}
    </ul>
  );
}

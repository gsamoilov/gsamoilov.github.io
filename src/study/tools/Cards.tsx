import { useEffect, useMemo, useState } from 'preact/hooks';
import { answerMatches, daysUntil, dueCards, isoDay, nextGap, parseCards, relearn, type Review } from '../../lib/study';
import { uid, useSaved } from '../store';
import { ManageSubjects, SubjectFilter, SubjectSelect, useSubjectName } from '../subjects';
import { Field, Icon, IconBtn, relDays, Tabs } from '../ui';

export type Deck = { id: string; name: string; subject: string; cards: string };
type Card = { front: string; back: string };
/** When each card is due again: deck → the card's front → its next review. */
export const useReviews = () => useSaved<Record<string, Record<string, Review>>>('reviews', {});
type View = { mode: 'list' } | { mode: 'edit' | 'study' | 'quiz' | 'learn'; id: string };
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

export function Cards() {
  const [decks, setDecks] = useSaved<Deck[]>('decks', []);
  const [view, setView] = useState<View>({ mode: 'list' });
  const [, setReviews] = useReviews();
  // a new deck is only a draft, saved once there's something in it
  const [draft, setDraft] = useState<Deck | null>(null);
  const deck = view.mode !== 'list' ? decks.find((d) => d.id === view.id) ?? (draft?.id === view.id ? draft : undefined) : undefined;
  const blank = (d: Deck) => !d.cards.trim() && (!d.name.trim() || d.name === 'New deck');
  const back = () => setView({ mode: 'list' });
  if (!deck || view.mode === 'list') return <DeckList decks={decks} open={(mode, id) => setView({ mode, id })} add={() => {
    const d = { id: uid(), name: 'New deck', subject: '', cards: '' };
    setDraft(d);
    setView({ mode: 'edit', id: d.id });
  }} />;
  if (view.mode === 'edit') return <Editor deck={deck} back={back} save={(d) => {
    const rest = decks.filter((x) => x.id !== d.id);
    setDraft(d);
    if (!blank(d)) setDecks(rest.length < decks.length ? decks.map((x) => (x.id === d.id ? d : x)) : [...decks, d]);
    else if (rest.length < decks.length) setDecks(rest); // emptied again
  }} remove={() => (setDecks(decks.filter((x) => x.id !== deck.id)), setReviews(({ [deck.id]: _, ...rest }) => rest), back())} />;
  const cards = parseCards(deck.cards);
  if (view.mode === 'learn') return <Learn deck={deck} cards={cards} back={back} />;
  return view.mode === 'study' ? <Study deck={deck} cards={cards} back={back} /> : <Quiz deck={deck} cards={cards} back={back} />;
}

function DeckList({ decks, open, add }: { decks: Deck[]; open: (m: 'edit' | 'study' | 'quiz' | 'learn', id: string) => void; add: () => void }) {
  const [filter, setFilter] = useState('');
  const name = useSubjectName();
  const [reviews] = useReviews();
  const shown = decks.filter((d) => !filter || d.subject === filter);
  // grouped by subject, decks without one last
  const groups = [...new Set(shown.map((d) => d.subject))].sort((a, b) => (!a ? 1 : !b ? -1 : name(a).localeCompare(name(b))));
  return (
    <>
      <div class="head">
        <div class="spread"><h1>Flashcards</h1><button class="btn primary" onClick={add}><Icon name="plus" size={15} /> New deck</button></div>
        <p>Make decks and group them by subject. <b>Learn</b> repeats each card until you rate it 5, then brings it back days or weeks later, just before you'd forget it; <b>Browse</b> flips through; <b>Quiz</b> tests you.</p>
      </div>
      <SubjectFilter value={filter} onChange={setFilter} used={decks.map((d) => d.subject)} />
      {decks.length === 0 && <p class="empty">No decks yet. Make one to start.</p>}
      {groups.map((g) => (
        <section style="margin-top:22px">
          <h3 class="muted small" style="margin-bottom:6px">{name(g) || 'No subject'}</h3>
          <ul class="list">
            {shown.filter((d) => d.subject === g).map((d) => {
              const cards = parseCards(d.cards), n = cards.length;
              const { due, next } = dueCards(cards, reviews[d.id]);
              return (
                <li class="deck-row">
                  <span class="grow">{d.name}<small>{n} card{n === 1 ? '' : 's'}{due.length > 0 ? <> · <b class="acc">{due.length} due today</b></> : next && ` · next review ${relDays(daysUntil(next))}`}</small></span>
                  <button class="btn sm primary" disabled={!n} onClick={() => open('learn', d.id)}><Icon name="play" size={15} /> Learn</button>
                  <button class="btn sm" disabled={!n} onClick={() => open('study', d.id)}><Icon name="cards" size={15} /> Browse</button>
                  <button class="btn sm" disabled={!n} onClick={() => open('quiz', d.id)}><Icon name="ok" size={15} /> Quiz</button>
                  <IconBtn icon="pencil" label={`Edit ${d.name}`} onClick={() => open('edit', d.id)} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div class="gap-top"><ManageSubjects /></div>
    </>
  );
}

function Editor({ deck, back, save, remove }: { deck: Deck; back: () => void; save: (d: Deck) => void; remove: () => void }) {
  const n = parseCards(deck.cards).length;
  const lines = deck.cards.split('\n').filter((l) => l.trim()).length;
  return (
    <>
      <div class="head">
        <div class="spread"><h1>Edit deck</h1><IconBtn icon="ok" label="Done" primary onClick={back} /></div>
      </div>
      <div class="stack" style="max-width:760px">
        <div class="fields">
          <Field label="Name"><input value={deck.name} onInput={(e) => save({ ...deck, name: e.currentTarget.value })} /></Field>
          <Field label="Subject"><SubjectSelect value={deck.subject} onChange={(subject) => save({ ...deck, subject })} /></Field>
        </div>
        <Field label="Cards, one per line: term - definition (a tab, “ = ” or “: ” work too)">
          <textarea class="essay" value={deck.cards} onInput={(e) => save({ ...deck, cards: e.currentTarget.value })} placeholder={'mitosis - cell division into two identical cells\nphotosynthesis - turning light into chemical energy'} />
        </Field>
        <div class="spread">
          <span class={`small ${lines > n ? 'bad' : 'muted'}`}>{n} card{n === 1 ? '' : 's'}{lines > n ? ` · ${lines - n === 1 ? "1 line without a “ - ” isn't a card" : `${lines - n} lines without a “ - ” aren't cards`}` : ''}</span>
          <button class="btn sm" onClick={() => confirm(`Delete “${deck.name}”?`) && remove()}><Icon name="trash" size={15} /> Delete deck</button>
        </div>
      </div>
    </>
  );
}

function Study({ deck, cards, back }: { deck: Deck; cards: Card[]; back: () => void }) {
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reverse, setReverse] = useSaved('cards-reverse', false);
  const card = cards[order[at]];
  const go = (d: number) => (setAt((at + d + order.length) % order.length), setFlipped(false));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, button')) return;
      if (e.code === 'Space') e.preventDefault(), setFlipped((f) => !f);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const [front, backSide] = reverse ? [card.back, card.front] : [card.front, card.back];
  return (
    <>
      <div class="head">
        <div class="spread"><h1>{deck.name}</h1><button class="btn" onClick={back}><Icon name="back" size={15} /> Decks</button></div>
        <p>Tap the card or press <kbd>Space</kbd> to flip. <kbd>←</kbd> <kbd>→</kbd> to move.</p>
      </div>
      <div class="stack" style="max-width:640px;margin:0 auto">
        <div class="progress"><i style={{ width: `${((at + 1) / order.length) * 100}%` }} /></div>
        <button class="flash" onClick={() => setFlipped(!flipped)} aria-live="polite">
          <span class={`face${flipped ? ' back' : ''}`} key={`${at}-${flipped}`}>
            <span class="muted">{flipped ? (reverse ? 'Term' : 'Definition') : reverse ? 'Definition' : 'Term'}</span>
            <span>{flipped ? backSide : front}</span>
          </span>
        </button>
        <div class="spread">
          <span class="muted small num">{at + 1} / {order.length}</span>
          <div class="row">
            <IconBtn icon="back" label="Previous card" onClick={() => go(-1)} />
            <IconBtn icon="next" label="Next card" primary onClick={() => go(1)} />
          </div>
        </div>
        <div class="row">
          <IconBtn icon="shuffle" label="Shuffle" onClick={() => (setOrder(shuffle(order)), setAt(0), setFlipped(false))} />
          <label class="row small muted"><input type="checkbox" checked={reverse} onChange={(e) => (setReverse(e.currentTarget.checked), setFlipped(false))} /> Show definitions first</label>
        </div>
      </div>
    </>
  );
}

// each card is asked until answered right; a miss puts it back a few cards later
function Quiz({ deck, cards, back }: { deck: Deck; cards: Card[]; back: () => void }) {
  const [kind, setKind] = useSaved<'type' | 'choice'>('quiz-kind', cards.length >= 4 ? 'choice' : 'type');
  const [queue, setQueue] = useState(() => shuffle(cards.map((_, i) => i)));
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [answer, setAnswer] = useState('');
  const [verdict, setVerdict] = useState<null | { right: boolean; picked?: string }>(null);
  const i = queue[0];
  const card = cards[i];
  const choices = useMemo(() => (card ? shuffle([card.back, ...shuffle([...new Set(cards.map((c) => c.back).filter((b) => b !== card.back))]).slice(0, 3)]) : []), [i, queue.length]);
  const restart = () => (setQueue(shuffle(cards.map((_, k) => k))), setMissed(new Set()), setVerdict(null), setAnswer(''));

  const check = (given: string) => {
    const right = kind === 'choice' ? given === card.back : answerMatches(given, card.back);
    setVerdict({ right, picked: given });
    if (!right) setMissed(new Set(missed).add(i));
  };
  const next = () => {
    const rest = queue.slice(1);
    if (verdict && !verdict.right) rest.splice(Math.min(3, rest.length), 0, i);
    setQueue(rest);
    setVerdict(null);
    setAnswer('');
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => verdict && e.key === 'Enter' && (e.preventDefault(), next());
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (!card) {
    const score = cards.length - missed.size;
    return (
      <>
        <div class="head"><div class="spread"><h1>{deck.name}</h1><button class="btn" onClick={back}><Icon name="back" size={15} /> Decks</button></div></div>
        <div class="stack" style="max-width:640px;margin:0 auto;text-align:center;justify-items:center">
          <p class="big">{score} / {cards.length}</p>
          <p class="muted">right the first time</p>
          {missed.size > 0 && (
            <ul class="list" style="width:100%;text-align:left;margin-top:12px">
              {[...missed].map((k) => <li><span class="grow">{cards[k].front}<small>{cards[k].back}</small></span></li>)}
            </ul>
          )}
          <button class="btn primary" onClick={restart}><Icon name="reset" size={15} /> Quiz again</button>
        </div>
      </>
    );
  }
  const done = cards.length - new Set(queue).size;
  return (
    <>
      <div class="head">
        <div class="spread"><h1>{deck.name}</h1><button class="btn" onClick={back}><Icon name="back" size={15} /> Decks</button></div>
      </div>
      <div class="stack" style="max-width:640px;margin:0 auto">
        <div class="spread">
          <Tabs label="Quiz type" value={kind} onChange={(k) => (setKind(k), setVerdict(null))} options={[['choice', 'Multiple choice'], ['type', 'Type the answer']]} />
          <span class="muted small num">{done} / {cards.length} learned</span>
        </div>
        <div class="progress"><i style={{ width: `${(done / cards.length) * 100}%` }} /></div>
        <div class="flash" style="min-height:160px"><span class="muted">What is…</span><span>{card.front}</span></div>
        {kind === 'choice' ? (
          <div class="choices">
            {choices.map((c) => (
              <button class={`choice${verdict && c === card.back ? ' right' : verdict?.picked === c ? ' wrong' : ''}`} disabled={!!verdict} onClick={() => check(c)}>{c}</button>
            ))}
          </div>
        ) : (
          <form class="row nowrap" onSubmit={(e) => (e.preventDefault(), verdict ? next() : answer.trim() && check(answer))}>
            <input value={answer} disabled={!!verdict} onInput={(e) => setAnswer(e.currentTarget.value)} placeholder="Your answer" aria-label="Your answer" autoFocus />
            {!verdict && <button class="btn primary">Check</button>}
          </form>
        )}
        {verdict && (
          <div class="panel spread">
            <span>{verdict.right ? <b class="good">Right!</b> : <><b class="bad">Not quite.</b> <span class="muted">Answer:</span> {card.back}</>}</span>
            <div class="row">
              {!verdict.right && kind === 'type' && <button class="btn sm" onClick={() => (setVerdict({ right: true }), setMissed((m) => (m.delete(i), new Set(m))))}>I was right</button>}
              <button class="btn primary sm" onClick={next}>Next <kbd>Enter</kbd></button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

const SURE = ['', 'No idea', 'Barely', 'Unsure', 'Mostly', 'Know it'];
/** Full-screen learning: rate each card 1–5; lower ratings come back sooner, and the session ends when every card is a 5.
 *  A session takes the cards due today and the new ones, or the whole deck when there's nothing due. */
function Learn({ deck, cards, back }: { deck: Deck; cards: Card[]; back: () => void }) {
  const [reviews, setReviews] = useReviews();
  const [pick, setPick] = useState(() => {
    const { due, fresh } = dueCards(cards, reviews[deck.id]);
    return due.length + fresh.length ? [...due, ...fresh] : cards.map((_, i) => i);
  });
  const [queue, setQueue] = useState(() => shuffle(pick));
  const [conf, setConf] = useState<number[]>(() => cards.map(() => 0));
  const [shown, setShown] = useState(false);
  const [reverse] = useSaved('cards-reverse', false);
  const [started] = useState(Date.now);
  const [seen, setSeen] = useState(0);
  const i = queue[0];
  const rate = (c: number) => {
    if (!shown || i === undefined) return;
    // the first answer of a session says how well it stuck. Going over a card early only counts if you'd forgotten it
    const last = reviews[deck.id]?.[cards[i].front];
    if (!conf[i] && (!last || last.due <= isoDay() || c <= 2)) {
      const gap = nextGap(last?.gap ?? 0, c);
      setReviews((r) => ({ ...r, [deck.id]: { ...r[deck.id], [cards[i].front]: { gap, due: isoDay(gap) } } }));
    }
    setConf(conf.map((x, k) => (k === i ? c : x)));
    setQueue(relearn(queue, c));
    setSeen(seen + 1);
    setShown(false);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back();
      else if (e.code === 'Space') e.preventDefault(), setShown(true);
      else if (/^[1-5]$/.test(e.key)) rate(+e.key);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const mastered = pick.filter((k) => conf[k] === 5).length;
  const { next } = dueCards(cards, reviews[deck.id]);
  const card = cards[i];
  const [front, answer] = card ? (reverse ? [card.back, card.front] : [card.front, card.back]) : ['', ''];
  return (
    <div class="focus-mode learn" role="dialog" aria-modal="true" aria-label={`Learning ${deck.name}`}>
      <div class="spread">
        <span class="muted small">{deck.name}</span>
        <button class="btn sm" onClick={back} aria-label="Close"><Icon name="close" /> <kbd>Esc</kbd></button>
      </div>
      {card ? (
        <div class="stack learn-body">
          <button class="flash" onClick={() => setShown(true)} aria-live="polite">
            <span class="face" key={`${seen}-${shown}`}>
              <span class="muted">{reverse ? 'Definition' : 'Term'}</span>
              <span>{front}</span>
              {shown && <span class="answer">{answer}</span>}
            </span>
          </button>
          {shown ? (
            <div class="sure" role="group" aria-label="How sure were you?">
              {[1, 2, 3, 4, 5].map((c) => <button class={`sure-${c}`} onClick={() => rate(c)}><b>{c}</b><span>{SURE[c]}</span></button>)}
            </div>
          ) : (
            <p class="muted small" style="text-align:center">Think of the answer, then tap the card or press <kbd>Space</kbd>. Rate yourself with <kbd>1</kbd>–<kbd>5</kbd>.</p>
          )}
        </div>
      ) : (
        <div class="stack learn-body" style="text-align:center;justify-items:center">
          <p class="big">{pick.length === 1 ? 'Got it' : `All ${pick.length} at 5`}</p>
          <p class="muted">{seen} answers in {Math.max(1, Math.round((Date.now() - started) / 60000))} min{next && ` · next review ${relDays(daysUntil(next))}`}</p>
          <div class="row">
            <button class="btn" onClick={() => (setPick(cards.map((_, k) => k)), setQueue(shuffle(cards.map((_, k) => k))), setConf(cards.map(() => 0)), setSeen(0))}><Icon name="reset" size={15} /> Whole deck again</button>
            <button class="btn primary" onClick={back}><Icon name="ok" size={15} /> Done</button>
          </div>
        </div>
      )}
      <div class="stack tight">
        <div class="meter" aria-hidden="true">{pick.map((k) => <i class={`sure-${conf[k]}`} />)}</div>
        <span class="muted small num" style="text-align:center">{mastered} / {pick.length} at 5</span>
      </div>
    </div>
  );
}

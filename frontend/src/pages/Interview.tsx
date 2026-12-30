import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, m } from 'framer-motion'
import { api } from '../api'
import { useAuth, useContent } from '../context'
import type { Card, CardStats } from '../types'
import { QA } from '../components/QA'
import { Ring } from '../components/Ring'
import { Skeleton } from '../components/Skeleton'
import { CountUp, DUR, PRESENCE, Pill, T, fade, fadeUp, list, slide } from '../motion'

type Tab = 'review' | 'speed' | 'browse'
interface DeckCard { id: number; q: string; a: string; meta: string; box?: number }

/** One-card-at-a-time deck: read, answer aloud, reveal, self-grade. */
function Deck({ cards, onGrade, finishLabel }: { cards: DeckCard[]; onGrade?: (c: DeckCard, ok: boolean) => void; finishLabel: string }) {
  const [i, setI] = useState(0)
  const [show, setShow] = useState(false)
  const [score, setScore] = useState({ ok: 0, miss: 0 })
  const [missed, setMissed] = useState<DeckCard[]>([])
  const [lastGrade, setLastGrade] = useState<'ok' | 'miss' | null>(null)
  // While two cards cross, the deck clips vertically: the old card (taller when its answer was open) must not spill over
  // the buttons below it. The clip comes off when the old card has gone, and after a short while in any case.
  const [crossing, setCrossing] = useState(false)
  const gradedAt = useRef(-1)          // the index last graded: a second click on a card that is leaving is ignored
  const deck = useRef<HTMLDivElement>(null)

  useEffect(() => { setI(0); setShow(false); setScore({ ok: 0, miss: 0 }); setMissed([]); setLastGrade(null); setCrossing(true); gradedAt.current = -1 }, [cards])
  useEffect(() => {
    if (!crossing) return
    const t = setTimeout(() => setCrossing(false), (DUR.fast + DUR.instant) * 1000)
    return () => clearTimeout(t)
  }, [crossing])
  // After a grade the old card leaves with the button that had focus. Put focus on the new card's first control.
  useEffect(() => {
    if (i === 0) return
    const now = document.activeElement
    if (now && now !== document.body && !deck.current?.contains(now)) return
    // both cards are in the page while they cross, so pick the new one by its index
    deck.current?.querySelector<HTMLElement>(`[data-card="${i}"] button, .scorecard`)?.focus({ preventScroll: true })
  }, [i])
  // "Show answer" disappears when pressed: keyboard focus moves on to the first grading button instead of being lost.
  useEffect(() => {
    if (!show) return
    const now = document.activeElement
    if (now && now !== document.body && !deck.current?.contains(now)) return
    deck.current?.querySelector<HTMLElement>(`[data-card="${i}"] .row button`)?.focus({ preventScroll: true })
  }, [show, i])

  if (cards.length === 0) return <m.p className="card" variants={fadeUp} initial="hidden" animate="show">🎉 Nothing due right now. Come back later or try the speed round.</m.p>
  const finished = i >= cards.length
  const c = cards[Math.min(i, cards.length - 1)]
  const grade = (ok: boolean) => {
    if (gradedAt.current === i) return
    gradedAt.current = i
    onGrade?.(c, ok)
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), miss: s.miss + (ok ? 0 : 1) }))
    if (!ok) setMissed((m) => [...m, c])
    setLastGrade(ok ? 'ok' : 'miss')
    setCrossing(true); setShow(false); setI(i + 1)
  }
  return (
    <div className={`deck ${crossing ? 'crossing' : ''}`} ref={deck}>
      <div className="deck-progress progress" role="progressbar" aria-label="Cards done" aria-valuemin={0} aria-valuemax={cards.length} aria-valuenow={Math.min(i, cards.length)}>
        <m.i initial={false} animate={{ x: `${(Math.min(i, cards.length) / cards.length - 1) * 100}%` }} transition={T.move} />
      </div>
      {/* the old card slides away while the new one slides in: neither waits for the other */}
      <AnimatePresence mode="popLayout" initial={false} custom={1} onExitComplete={() => setCrossing(false)}>
        {finished
          ? <Scorecard key="done" label={finishLabel} ok={score.ok} total={cards.length} missed={missed} />
          : (
            <m.div key={`${c.id}-${i}`} data-card={i} className={`card flash ${lastGrade && i > 0 ? `after-${lastGrade}` : ''}`} custom={1} variants={slide} {...PRESENCE}>
              <div className="muted small">{i + 1} / {cards.length} · {c.meta}{c.box !== undefined && c.box > 0 ? ` · box ${c.box}` : ''}</div>
              <h3>{c.q}</h3>
              {!show
                ? <button className="btn primary" onClick={() => setShow(true)}>Show answer</button>
                : (
                  <m.div variants={list} initial="hidden" animate="show">
                    <m.p className="answer" variants={fadeUp} custom={0}>{c.a}</m.p>
                    <m.div className="row" variants={fadeUp} custom={1}>
                      <button className="btn ghost" onClick={() => grade(false)}>✗ Missed it</button>
                      <button className="btn primary" onClick={() => grade(true)}>✓ Got it</button>
                    </m.div>
                  </m.div>
                )}
            </m.div>
          )}
      </AnimatePresence>
    </div>
  )
}

/** The end of a round: the ring fills to the share answered right, the score counts up, and the misses arrive in order. */
function Scorecard({ label, ok, total, missed }: { label: string; ok: number; total: number; missed: DeckCard[] }) {
  return (
    <m.div className="card center scorecard" tabIndex={-1} custom={1} variants={slide} {...PRESENCE}>
      <h3>{label}</h3>
      <Ring pct={Math.round((100 * ok) / total)} size={96} label={`${ok} of ${total} correct`} />
      <p className="lead" aria-hidden="true"><CountUp value={ok} /> / {total} correct</p>
      <p className="sr-only">{ok} / {total} correct</p>
      {missed.length > 0 && (
        <>
          <h4>Revisit these</h4>
          <m.ul className="missed" variants={list} initial="hidden" animate="show">
            {missed.map((x, n) => <m.li key={x.id} variants={fadeUp} custom={n + 2}>{x.q}</m.li>)}
          </m.ul>
        </>
      )}
    </m.div>
  )
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] }
  return a
}

const TOPICS = ['all', 'concept', 'python', 'dsa', 'system-design', 'networking', 'os', 'web', 'devops', 'behavioral', 'sql', 'django', 'ops']

export default function InterviewPage() {
  const { content } = useContent()
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>(user ? 'review' : 'speed')
  const [topic, setTopic] = useState('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [round, setRound] = useState(0)
  const [due, setDue] = useState<{ cards: Card[]; stats: CardStats } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  const all = useMemo(() => {
    if (!content) return []
    const conceptQs = content.concepts.flatMap((c) => c.interview.map((q) => ({ ...q, meta: c.title })))
    return [...conceptQs, ...content.general_questions.map((q) => ({ ...q, meta: q.topic }))]
  }, [content])

  useEffect(() => {
    // Signed out: forget the last account's cards so the next person to sign in never sees them.
    if (!user) { setDue(null); return }
    if (tab !== 'review') return
    let live = true   // ignore an answer that arrives after the learner changed tab, signed out or asked for another batch
    setErr(null)
    api.cards(15).then((r) => { if (live) setDue(r) }).catch((e) => { if (live) setErr(e.message) })
    return () => { live = false }
  }, [tab, user, round])

  const speed = useMemo(() => shuffle(all).slice(0, 10).map((q) => ({ id: q.id, q: q.q, a: q.a, meta: q.meta })), [all, round])
  const browse = all.filter((q) => (topic === 'all' || q.topic === topic) && (!query || (q.q + q.a).toLowerCase().includes(query.toLowerCase())))
  const deck = useMemo<DeckCard[]>(() => (due?.cards ?? []).map((c) => ({ id: c.id, q: c.q, a: c.a, meta: c.concept ?? c.topic, box: c.box })), [due])

  if (!content) return null
  const tabs: [Tab, string][] = [['review', 'Spaced review'], ['speed', 'Speed round'], ['browse', 'Browse all']]
  return (
    <>
      <h1>Interview drill</h1>
      <p className="lead">{all.length} questions. Answer out loud before revealing — recognising an answer is not the same as producing it.</p>
      <LayoutGroup id="drill-tabs">
        <div className="seg" role="tablist">
          {tabs.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {tab === id && <Pill id="seg-pill" className="seg-pill" />}{label}
            </button>
          ))}
        </div>
      </LayoutGroup>

      <m.div key={tab} variants={fade} initial="hidden" animate="show">
      {tab === 'review' && (
        !user
          ? <div className="card"><p><Link to="/login">Sign in</Link> to use spaced review: cards you miss come back tomorrow; cards you know return in 3, 7, then 21 days (Leitner boxes).</p></div>
          : err ? <p className="note bad">{err}</p>
          : !due ? <Skeleton kind="card" label="Loading your cards…" />
          : (
            <>
              <div className="stats">
                <span className="chip">new <b><CountUp value={due.stats.new} /></b></span><span className="chip">due <b><CountUp value={due.stats.due} /></b></span>
                <span className="chip">mastered <b><CountUp value={due.stats.mastered} /></b></span><span className="chip">total <b><CountUp value={due.stats.total} /></b></span>
              </div>
              {/* a failed save is shown above the cards instead of replacing them, so the learner does not lose the session */}
              <AnimatePresence>{saveErr && <m.p key="save" className="note bad" role="alert" variants={fadeUp} {...PRESENCE}>{saveErr}</m.p>}</AnimatePresence>
              <Deck cards={deck} finishLabel="Session complete" onGrade={(c, ok) => { setSaveErr(null); api.review(c.id, ok).catch(() => setSaveErr('Could not save that review. Check your connection; the card will come back later.')) }} />
              <button className="ghost" onClick={() => setRound((r) => r + 1)}>Load next batch</button>
            </>
          )
      )}

      {tab === 'speed' && (
        <>
          <Deck cards={speed} finishLabel="Speed round done" />
          <button className="ghost" onClick={() => setRound((r) => r + 1)}>New random round</button>
        </>
      )}

      {tab === 'browse' && (
        <>
          <div className="row">
            <input className="search" placeholder="Search questions…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search questions" />
            {TOPICS.map((t) => <button key={t} className={`chipbtn ${topic === t ? 'on' : ''}`} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
          </div>
          {browse.map((q) => <QA key={q.id} q={q.q} a={q.a} open={open === q.id} onToggle={() => setOpen(open === q.id ? null : q.id)} />)}
          {browse.length === 0 && <m.p className="muted" variants={fade} initial="hidden" animate="show">No matches.</m.p>}
        </>
      )}
      </m.div>
    </>
  )
}

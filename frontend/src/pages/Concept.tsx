import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { LayoutGroup, m } from 'framer-motion'
import { api } from '../api'
import { useContent, useProgress } from '../context'
import type { Concept, ProblemRow } from '../types'
import { Skeleton } from '../components/Skeleton'
import { prefetch } from '../lib/idle'
import { DUR, EASE, Pill, SPRING, T, fadeUp, slide, useDirection, useReducedMotion } from '../motion'

// A lesson opens on its story, which needs none of these. They load once the page is idle (or on demand, if a learner
// jumps straight to a later step), which keeps a lesson opened from a link light.
const loadViz = () => import('../viz')
const loadInline = () => import('../viz/inline')
const loadCode = () => import('../components/CodeBlock')
const loadQA = () => import('../components/QA')
const loadCite = () => import('../components/Cite')
const Visualizer = lazy(() => loadViz().then((x) => ({ default: x.Visualizer })))
const InlineViz = lazy(() => loadInline().then((x) => ({ default: ({ id }: { id: string }) => (x.isInlineId(id) ? <x.InlineViz id={id} /> : null) })))
const CodeBlock = lazy(() => loadCode().then((x) => ({ default: x.CodeBlock })))
const QA = lazy(() => loadQA().then((x) => ({ default: x.QA })))
const Cite = lazy(() => loadCite().then((x) => ({ default: x.Cite })))
const prefetchSteps = prefetch(loadViz, loadInline, loadCode, loadQA, loadCite)
const codeFallback = <Skeleton kind="card" label="Loading the code…" />

/** Problems from the problem bank that belong to this lesson (data structures and algorithms lessons). */
function RelatedProblems({ slug }: { slug: string }) {
  const [rows, setRows] = useState<ProblemRow[]>([])
  useEffect(() => { let live = true; api.problems().then((r) => { if (live) setRows(r.filter((x) => x.concept === slug)) }).catch(() => {}); return () => { live = false } }, [slug])
  if (!rows.length) return null
  return (
    <m.div className="card" variants={fadeUp} initial="hidden" animate="show">
      <b>Practice in the problem bank</b>
      <ul className="problem-list">
        {rows.map((r) => <li key={r.slug}><Link to={`/problems/${r.slug}`}>{r.title}</Link><span className={`diff ${r.difficulty}`}>{r.difficulty}</span></li>)}
      </ul>
      <p className="muted small">Write Python in the page and run it against tests, with nothing to install.</p>
    </m.div>
  )
}

/** Lesson text is a list of strings. "## x" = subheading, "> x" = worked example, lines starting "- " = bullets. */
function Prose({ block }: { block: string }) {
  if (block.startsWith('@viz:')) {
    return <Suspense fallback={<Skeleton kind="card" label="Loading visual…" />}><InlineViz id={block.slice(5).trim()} /></Suspense>
  }
  if (block.startsWith('## ')) return <h3 className="lesson-h">{block.slice(3)}</h3>
  if (block.startsWith('> ')) {
    return <div className="example"><span className="example-tag">Example</span>{block.slice(2).split('\n').map((l, i) => <p key={i}>{l}</p>)}</div>
  }
  const lines = block.split('\n')
  if (lines.every((l) => l.startsWith('- '))) return <ul className="lesson-list">{lines.map((l) => <li key={l}>{l.slice(2)}</li>)}</ul>
  return <p>{block}</p>
}

type StepId = 'picture' | 'watch' | 'read' | 'code' | 'practice' | 'check' | 'finish'

// A lesson is a short course: one thing on each screen, in the order a beginner needs it.
function lessonSteps(c: Concept, isDb: boolean): { id: StepId; label: string }[] {
  const hasDjango = Boolean(c.django?.code)
  return [
    ...(c.everyday?.story ? [{ id: 'picture' as const, label: 'Picture it' }] : []),
    ...(c.viz ? [{ id: 'watch' as const, label: 'Watch it' }] : []),
    { id: 'read', label: 'Read' },
    ...(c.sql.length || hasDjango ? [{ id: 'code' as const, label: isDb ? 'SQL' : 'Code' }] : []),
    { id: 'practice', label: 'Practice' },
    { id: 'check', label: 'Check yourself' },
    { id: 'finish', label: 'Finish' },
  ]
}

/** A small burst around the completion button: eight dots fly out and fade. Transform and opacity only, about half a second. */
function Burst() {
  const dots = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)
  return (
    <span className="burst" aria-hidden="true">
      {dots.map((a, k) => (
        <m.i key={k} className={`burst-dot b${k % 3}`}
          initial={{ x: 0, y: 0, scale: 0.6, opacity: 1 }}
          animate={{ x: Math.cos(a) * 34, y: Math.sin(a) * 22, scale: 1, opacity: 0 }}
          transition={{ duration: DUR.slow, ease: EASE.out }} />
      ))}
    </span>
  )
}

export default function ConceptPage() {
  const { slug } = useParams()
  const { content } = useContent()
  const { isDone, toggle } = useProgress()
  const [params, setParams] = useSearchParams()
  const [sqlTab, setSqlTab] = useState(0)
  const [celebrate, setCelebrate] = useState(0)
  const reduced = useReducedMotion()
  const wanted = params.get('s')

  const i = content ? content.concepts.findIndex((x) => x.slug === slug) : -1
  const c = content && i >= 0 ? content.concepts[i] : undefined
  const level = c && content ? content.levels.find((l) => l.level === c.level) : undefined
  const isDb = level?.track === 'database'
  const steps = c ? lessonSteps(c, isDb) : []
  const found = steps.findIndex((s) => s.id === wanted)
  const cur = found < 0 ? 0 : found
  const dir = useDirection(cur)                       // the next step slides in from the side the learner is heading to
  useEffect(prefetchSteps, [])

  // Arriving at a lesson is the page's own entrance; only moving between steps of the same lesson animates the step.
  const seen = useRef<{ slug?: string; wanted: string | null } | null>(null)
  const isArrival = seen.current?.slug !== slug
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = seen.current
    seen.current = { slug, wanted }
    if (before && before.slug === slug && before.wanted === wanted) return   // the same step again (StrictMode runs effects twice)
    // Scroll to the top whenever the learner moves to another step or another lesson.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (!before || before.slug !== slug) return                               // a new lesson: the page itself just arrived
    // A new step of the same lesson: keyboard and screen-reader focus go to its heading, not back to the top of the page.
    const h = view.current?.querySelector<HTMLElement>('h2, h3')
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) }
  }, [wanted, slug])

  if (!content) return null
  if (!c) return <p>Concept not found. <Link to="/">Back home</Link></p>
  const prev = content.concepts[i - 1], next = content.concepts[i + 1]
  const key = `concept:${c.slug}`
  const done = isDone(key)
  const sql = c.sql[Math.min(sqlTab, c.sql.length - 1)]
  const track = content.tracks.find((t) => t.slug === level?.track)
  const hasDjango = Boolean(c.django?.code)
  const step = steps[cur]
  const last = steps.length - 1
  const go = (n: number) => setParams({ s: steps[Math.max(0, Math.min(last, n))].id })
  const complete = () => { if (!done) setCelebrate((n) => n + 1); toggle(key) }

  return (
    <article className="concept study">
      <p className="crumbs"><Link to="/">Learn</Link> / {track?.title} / {level?.title}</p>
      <h1><span className="num">{c.n}</span> {c.title}</h1>
      <p className="lead">{c.tagline}</p>

      <nav className="lesson-steps" aria-label="Lesson steps">
        <p className="lesson-count">Step {cur + 1} of {steps.length}</p>
        {/* the line fills towards the current step, its ring pops in (CSS: no layout reads while a diagram mounts),
            and each finished step's number turns into a tick */}
        <ol>
            {steps.map((s, n) => (
              <li key={s.id} className={n < cur ? 'past' : n === cur ? 'cur' : ''}>
                <button onClick={() => go(n)} aria-current={n === cur ? 'step' : undefined}>
                  <span className="dotn">
                    {n === cur && <span className="step-ring" aria-hidden="true" />}
                    {n < cur
                      ? <m.span className="step-tick" initial={isArrival ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING.snappy}>✓</m.span>
                      : n + 1}
                  </span>
                  <span className="lname">{s.label}</span>
                </button>
              </li>
            ))}
        </ol>
      </nav>

      {/* Enter only: the old step leaves at once and the new one is usable while it settles, so nothing waits on an animation. */}
      <m.div key={`${c.slug}:${step.id}`} ref={view} className="step-view" custom={dir} variants={slide} initial={isArrival ? false : 'hidden'} animate="show">
      {step.id === 'picture' && c.everyday && (
        <section id="picture" className="lesson-body" aria-label="In everyday life">
          <h2>Picture it first</h2>
          <p className="plain">{c.everyday.plain}</p>
          <p>{c.everyday.story}</p>
          {c.everyday.maps.length > 0 && (
            <div className="everyday">
              <h3>What each part of the story means</h3>
              <table>
                <thead><tr><th>In the story</th><th>In this lesson</th></tr></thead>
                <tbody>{c.everyday.maps.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {c.everyday.words && c.everyday.words.length > 0 && (
            <div className="everyday">
              <h3>Words you will meet</h3>
              <dl className="words">
                {c.everyday.words.map(([term, meaning]) => <div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>)}
              </dl>
            </div>
          )}
          <p className="muted small">A comparison to help you picture it. Real systems are more detailed, and the next steps give the exact version.</p>
        </section>
      )}

      {step.id === 'watch' && c.viz && (
        <div id="play" className="lesson-wide">
          {/* every step has a heading: screen readers can find it, and focus lands on it when the step opens */}
          <h2 className="sr-only">Watch it</h2>
          <p className="muted">Use the Next button on the animation to go one small step at a time. Each step tells you what just changed.</p>
          <Suspense fallback={<Skeleton kind="panel" label="Loading animation…" />}>
            <Visualizer id={c.viz} scenes={c.scenes} />
            {c.lab && (
              <details className="lab">
                <summary>Try it yourself: the interactive lab</summary>
                <Visualizer id={c.lab} />
              </details>
            )}
          </Suspense>
        </div>
      )}

      {step.id === 'read' && (
        <section id="read" className="lesson-body">
          <h2>Understand it</h2>
          {c.explain.map((p, idx) => <Prose key={idx} block={p} />)}
          <div className="callout"><h4>Remember this</h4><ul>{c.key_points.map((k) => <li key={k}>{k}</li>)}</ul></div>
        </section>
      )}

      {step.id === 'code' && (
        <div className="lesson-body">
          {c.sql.length > 0 && (
            <section id="sql">
              <h2>{isDb ? 'In SQL' : 'Try it in code'}</h2>
              {c.sql.length > 1 && (
                <LayoutGroup id={`sql-tabs-${c.slug}`}>
                  <div className="seg">{c.sql.map((s, idx) => (
                    <button key={s.title} className={idx === sqlTab ? 'on' : ''} onClick={() => setSqlTab(idx)}>
                      {idx === sqlTab && <Pill id="seg-pill" className="seg-pill" />}{s.title}
                    </button>
                  ))}</div>
                </LayoutGroup>
              )}
              <m.div key={sqlTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={T.enter}>
                <Suspense fallback={codeFallback}><CodeBlock code={sql.code} lang={(sql.lang ?? 'sql') as 'sql' | 'py' | 'sh' | 'js'} title={sql.title} /></Suspense>
              </m.div>
            </section>
          )}
          {hasDjango && (
            <section id="django">
              <h2>In Django <span className="tag">your day job</span></h2>
              <Suspense fallback={codeFallback}><CodeBlock code={c.django.code} lang="py" title={c.django.title} /></Suspense>
              {c.django.note && <p className="callout">{c.django.note}</p>}
            </section>
          )}
        </div>
      )}

      {step.id === 'practice' && (
        <section id="practice" className="lesson-body">
          <h2>Practice</h2>
          <p className="exercise">{c.exercise}</p>
          <RelatedProblems slug={c.slug} />
          <h3>Common mistakes</h3>
          <ul className="pitfalls">{c.pitfalls.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      )}

      {step.id === 'check' && (
        <section id="interview" className="lesson-body">
          <h2>Check yourself: interview questions</h2>
          <p className="muted">Say your answer out loud first, then open it. Aim for 30 to 60 seconds with an example.</p>
          <Suspense fallback={<Skeleton kind="card" label="Loading the questions…" />}>
            {c.interview.map((x) => <QA key={x.id} q={x.q} a={x.a} />)}
          </Suspense>
        </section>
      )}

      {step.id === 'finish' && (
        <div className="lesson-body">
          <section id="refer">
            <h2>Read &amp; refer</h2>
            <p className="muted small">Official sources{c.priority === 1 ? ' · interview-critical topic' : ''}.</p>
            <ul className="refs">
              {c.references.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer noopener">{r.title}</a> <span className="muted small">· {r.kind}</span></li>)}
            </ul>
          </section>
          <section id="why">
            <h2>Why this priority?</h2>
            <p>{c.basis} <Suspense fallback={null}><Cite keys={c.sources} /></Suspense></p>
            <p className="muted small">{content.notes['basis-note']}</p>
          </section>
          <div className="complete">
            <span className="complete-wrap">
              <button className={`btn ${done ? 'ghost' : 'primary'}`} onClick={complete}>
                {done ? '✓ Completed — undo' : 'Mark concept complete'}
              </button>
              {celebrate > 0 && done && !reduced && <Burst key={celebrate} />}
            </span>
            <div className="pager">
              {prev ? <Link to={`/concept/${prev.slug}`}>← {prev.title}</Link> : <span />}
              {next ? <Link to={`/concept/${next.slug}`}>{next.title} →</Link> : <Link to="/interview">Drill interviews →</Link>}
            </div>
          </div>
        </div>
      )}
      </m.div>

      <div className="lesson-nav" role="navigation" aria-label="Move through the lesson">
        <button className="btn ghost" onClick={() => go(cur - 1)} disabled={cur === 0}>← Back</button>
        <span className="lesson-nav-mid">{step.label}</span>
        {cur < last
          ? <button className="btn primary" onClick={() => go(cur + 1)}>Continue: {steps[cur + 1].label} <span className="nudge" aria-hidden="true">→</span></button>
          : next ? <Link className="btn primary" to={`/concept/${next.slug}`}>Next lesson <span className="nudge" aria-hidden="true">→</span></Link> : <Link className="btn primary" to="/interview">Drill interviews <span className="nudge" aria-hidden="true">→</span></Link>}
      </div>
    </article>
  )
}

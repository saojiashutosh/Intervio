import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { m } from 'framer-motion'
import { useContent, useProgress, useAuth } from '../context'
import { Ring } from '../components/Ring'
import { fadeUp, list, rise, word } from '../motion'

const MLink = m.create(Link)
const HEADLINE = 'Learn how it really works — then explain it under pressure.'
// Reveal on scroll needs IntersectionObserver. Without it (an old webview, a prerenderer) the cards simply animate in at once.
const reveal = typeof IntersectionObserver === 'undefined'
  ? { animate: 'show' }
  : { whileInView: 'show', viewport: { once: true, amount: 0.05 } }

/** The headline rises in word by word, each word out of its own mask. Screen readers get the sentence once, as plain text. */
function Headline({ text }: { text: string }) {
  const words = text.split(' ')
  return (
    <h1>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <Fragment key={i}>
            <span className="hw"><m.span variants={word} custom={0.05 + i * 0.03}>{w}</m.span></span>{i < words.length - 1 ? ' ' : ''}
          </Fragment>
        ))}
      </span>
    </h1>
  )
}

export default function Home() {
  const { content } = useContent()
  const { isDone } = useProgress()
  const { user } = useAuth()
  if (!content) return null

  const concepts = content.concepts
  const doneCount = concepts.filter((c) => isDone(`concept:${c.slug}`)).length
  const pct = Math.round((doneCount / concepts.length) * 100)
  const next = concepts.find((c) => !isDone(`concept:${c.slug}`))
  // the lead and buttons follow the last word of the headline closely, so the call to action is readable within half a second
  const after = 0.05 + HEADLINE.split(' ').length * 0.03

  return (
    <>
      <m.section className="hero" initial="hidden" animate="show">
        <div>
          <m.p className="eyebrow" variants={rise} custom={0}>Engineering interview prep · {content.tracks.length} tracks</m.p>
          <Headline text={HEADLINE} />
          <m.p className="lead" variants={rise} custom={after - 0.15}>
            Everything you need for your technical interview, in one place: {concepts.length} lessons across {content.tracks.map((t) => t.title).join(' · ')}, plus the domains and topics interviewers ask about.
            Animations let you <em>break</em> things on purpose, and database lessons include the Django ORM angle.
          </m.p>
          <m.div className="row" variants={rise} custom={after - 0.08}>
            {next
              ? <Link className="btn primary" to={`/concept/${next.slug}`}>{doneCount ? 'Continue' : 'Start'}: {next.title}</Link>
              : <Link className="btn primary" to="/interview">Everything done — drill interviews</Link>}
            <Link className="btn ghost" to="/domains">Browse domains and topics</Link>
          </m.div>
          {!user && <m.p className="muted small" variants={rise} custom={after}>Progress is saved in this browser. <Link to="/login">Sign in</Link> to sync it and unlock spaced-repetition flashcards.</m.p>}
        </div>
        <m.div className="hero-ring" variants={rise} custom={0.1}><Ring pct={pct} size={120} /><span className="muted small">{doneCount}/{concepts.length} concepts</span></m.div>
      </m.section>

      <m.nav className="trackbar" aria-label="Tracks" initial="hidden" animate="show" variants={rise} custom={after + 0.05}>
        {content.tracks.map((t) => {
          const inTrack = concepts.filter((c) => content.levels.find((l) => l.level === c.level)?.track === t.slug)
          const d = inTrack.filter((c) => isDone(`concept:${c.slug}`)).length
          return <a key={t.slug} href={`#track-${t.slug}`}>{t.title} <span className="muted small">{d}/{inTrack.length}</span></a>
        })}
      </m.nav>

      {content.tracks.map((t) => (
        <div key={t.slug} id={`track-${t.slug}`} className="track">
          <h2 className="track-title">{t.title}</h2>
          <p className="muted">{t.blurb}</p>
          {content.levels.filter((lv) => lv.track === t.slug).map((lv) => {
        const lessons = concepts.filter((c) => c.level === lv.level)
        return (
          <section key={lv.level} className="level">
            <header>
              <h2><span className="lvl">Level {lv.level}</span> {lv.title}</h2>
              <p className="muted">{lv.blurb}</p>
            </header>
            {/* the cards arrive the first time their level scrolls into view; past the stagger cap they arrive together */}
            <m.div className="concept-grid" variants={list} initial="hidden" {...reveal}>
              {lessons.map((c, i) => (
                <MLink key={c.slug} to={`/concept/${c.slug}`} variants={fadeUp} custom={i} className={`card concept-card ${isDone(`concept:${c.slug}`) ? 'done' : ''}`}>
                  <span className="num">{c.n}</span>
                  <h3>{c.title}</h3>
                  <p>{c.tagline}</p>
                  <span className="meta">{c.viz && <span className="tag">▶ animation</span>}{isDone(`concept:${c.slug}`) && <span className="tick">✓</span>}</span>
                </MLink>
              ))}
            </m.div>
            <Link to="/projects" className="project-strip">🛠 Project: <b>{lv.project}</b> →</Link>
          </section>
        )
      })}
        </div>
      ))}
    </>
  )
}

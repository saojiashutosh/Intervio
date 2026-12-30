import { lazy, memo, Suspense, useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { m } from 'framer-motion'
import { Providers, useContent, useProgress } from './context'
import { SearchPalette, Sidebar, TopBar } from './components/Chrome'
import Home from './pages/Home'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Skeleton } from './components/Skeleton'
import { Collapse, MotionProvider, T } from './motion'
import { prefetch } from './lib/idle'

// Home is the landing page and ships with the first load. Every other page is its own chunk: it is fetched when the
// browser is idle after the first paint (see prefetchPages), so moving to it later is still instant.
const pages = {
  concept: () => import('./pages/Concept'),
  domains: () => import('./pages/Domains'),
  sources: () => import('./pages/Sources'),
  practice: () => import('./pages/Practice'),
  problems: () => import('./pages/Problems'),
  projects: () => import('./pages/Projects'),
  interview: () => import('./pages/Interview'),
  login: () => import('./pages/Login'),
}
const ConceptPage = lazy(pages.concept)
const DomainsPage = lazy(pages.domains)
const SourcesPage = lazy(pages.sources)
const PracticePage = lazy(pages.practice)
const ProblemsPage = lazy(() => pages.problems().then((m) => ({ default: m.ProblemsPage })))
const ProblemPage = lazy(() => pages.problems().then((m) => ({ default: m.ProblemPage })))
const ProjectsPage = lazy(pages.projects)
const InterviewPage = lazy(pages.interview)
const LoginPage = lazy(pages.login)

const prefetchPages = prefetch(...Object.values(pages))

function ScrollTop() {
  const { pathname } = useLocation()
  // Instant: the page has already changed, so a smooth scroll would only glide over the new content. (html is smooth for anchors.)
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }, [pathname])
  return null
}

// Memoised: opening the menu or the search changes the shell's state, and must not re-render the page under it
// (Home has 220 animated cards). Pages still update when the route or the data they read change.
const Pages = memo(function Pages() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/concept/:slug" element={<ConceptPage />} />
      <Route path="/domains" element={<DomainsPage />} />
      <Route path="/sources" element={<SourcesPage />} />
      <Route path="/practice" element={<PracticePage />} />
      <Route path="/problems" element={<ProblemsPage />} />
      <Route path="/problems/:slug" element={<ProblemPage />} />
      <Route path="/projects" element={<ProjectsPage />} />
      <Route path="/interview" element={<InterviewPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={<p>Page not found. <Link to="/">Back home</Link></p>} />
    </Routes>
  )
})

function Shell() {
  const { content, error } = useContent()
  const { notice, dismissNotice } = useProgress()
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState(false)
  const { pathname } = useLocation()
  const needsContent = !/^\/(login|problems)(\/|$)/.test(pathname)   // these pages render without the course content
  useEffect(() => { setMenu(false) }, [pathname])
  useEffect(prefetchPages, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const openMenu = useCallback(() => setMenu(true), [])
  const closeMenu = useCallback(() => setMenu(false), [])
  const openSearch = useCallback(() => setSearch(true), [])
  const closeSearch = useCallback(() => setSearch(false), [])
  return (
    <>
      <TopBar onMenu={openMenu} onSearch={openSearch} menuOpen={menu} />
      <SearchPalette open={search} onClose={closeSearch} />
      <div className="layout">
        <Sidebar open={menu} onClose={closeMenu} />
      {/* keyed by page, so an error on one page does not stay on screen after the learner opens another */}
      <main className="container"><ErrorBoundary key={pathname}>
        <Collapse open={!!notice}>
          <div className="card" role="alert" style={{ display: 'flex', gap: '.8rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>{notice}</span>
            <button className="btn ghost" onClick={dismissNotice}>Dismiss</button>
          </div>
        </Collapse>
        {error && (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
            <div style={{ fontSize: '3rem' }} aria-hidden="true">🙏</div>
            <h3>Sorry, the service is down right now</h3>
            <p className="muted">We’re working on it and will be back soon. Please try again in a few minutes.</p>
            <button className="btn" onClick={() => window.location.reload()}>Try again</button>
          </div>
        )}
        {!content && !error && needsContent && <Skeleton kind="page" />}
        {/* each page fades in as it arrives; there is no exit animation, so the next page never waits for the last one */}
        <m.div key={pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={T.enter}>
        <Suspense fallback={content || !needsContent ? <Skeleton kind="page" /> : null}>
          <Pages />
        </Suspense>
        </m.div>
      </ErrorBoundary></main>
      </div>
      <footer className="foot muted small">Intervio · learn it, break it, explain it. · <Link to="/sources">Sources &amp; trust levels</Link></footer>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Providers><MotionProvider><ScrollTop /><Shell /></MotionProvider></Providers>
    </BrowserRouter>
  )
}

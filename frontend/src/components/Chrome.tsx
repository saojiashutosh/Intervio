import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, m } from 'framer-motion'
import { useAuth, useContent, useProgress } from '../context'
import { UiIcon as IconInline } from '../viz/stage/icons-ui'
import { FONTS, PALETTES, useLook, useTheme } from '../theme'
import { Collapse, CountUp, PRESENCE, Pill, T, fade, pop } from '../motion'

const TABS = [
  { to: '/', label: 'Learn', icon: 'book', end: true },
  { to: '/domains', label: 'Domains', icon: 'grid' },
  { to: '/problems', label: 'Problems', icon: 'repeat' },
  { to: '/practice', label: 'SQL', icon: 'terminal' },
  { to: '/projects', label: 'Projects', icon: 'briefcase' },
  { to: '/interview', label: 'Interview', icon: 'chat' },
]

/** An isometric cube in the chosen colours: the same shape the lesson diagrams are built from. */
function LogoMark() {
  return (
    <svg viewBox="0 0 34 34" aria-hidden="true" focusable="false">
      <g strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        <polygon points="5,10 17,17 17,31 5,24" style={{ fill: 'var(--accent)', stroke: 'var(--accent)' }} />
        <polygon points="29,10 17,17 17,31 29,24" style={{ fill: 'var(--accent2)', stroke: 'var(--accent2)' }} />
        <polygon points="17,3 29,10 17,17 5,10" style={{ fill: 'color-mix(in srgb, var(--accent) 38%, #fff)', stroke: 'color-mix(in srgb, var(--accent) 38%, #fff)' }} />
      </g>
    </svg>
  )
}

/** Lessons grouped by track, in the order the content lists them. */
function useCourse() {
  const { content } = useContent()
  return useMemo(() => {
    if (!content) return []
    return content.tracks.map((t) => ({
      track: t,
      lessons: content.concepts.filter((c) => content.levels.find((l) => l.level === c.level)?.track === t.slug),
    })).filter((g) => g.lessons.length)
  }, [content])
}

function useMedia(query: string) {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  const [match, setMatch] = useState(get)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    on(); mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

const TABBABLE = 'a[href]:not([tabindex="-1"]), button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
/** While `active`, Tab and Shift+Tab cycle inside `box` instead of leaving it (for modal panels). */
export function useFocusTrap(box: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const el = box.current
      if (e.key !== 'Tab' || !el) return
      const items = [...el.querySelectorAll<HTMLElement>(TABBABLE)].filter((x) => !x.closest('[inert]'))
      if (!items.length) { e.preventDefault(); return }
      const first = items[0], last = items[items.length - 1], now = document.activeElement
      if (!el.contains(now)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && now === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [box, active])
}

/** Colour and font: the learner chooses what feels good to study with. The choice is remembered in this browser. */
function AppearanceMenu() {
  const { look, update } = useLook()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div className="look" ref={box}>
      <button ref={btn} className="iconbtn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Appearance: colour and font" title="Colour and font">
        <IconInline name="palette" size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <m.div className="look-pop" role="dialog" aria-label="Colour and font" variants={pop} {...PRESENCE}>
            <p className="look-h">Colour</p>
            <div className="look-colours">
              {PALETTES.map((p) => (
                <button key={p.id} className={look.palette === p.id ? 'on' : ''} aria-pressed={look.palette === p.id} onClick={() => update({ palette: p.id })}>
                  <span className="look-dot" style={{ background: p.swatch }} /><span><b>{p.label}</b><small>{p.note}</small></span>
                </button>
              ))}
            </div>
            <p className="look-h">Font</p>
            <div className="look-fonts">
              {FONTS.map((f) => (
                <button key={f.id} className={look.font === f.id ? 'on' : ''} aria-pressed={look.font === f.id} onClick={() => update({ font: f.id })} style={{ fontFamily: f.family }}>
                  <span className="look-aa">Aa</span><span><b>{f.label}</b><small>{f.note}</small></span>
                </button>
              ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function TopBar({ onMenu, onSearch, menuOpen = false }: { onMenu: () => void; onSearch: () => void; menuOpen?: boolean }) {
  const { user, signOut } = useAuth()
  const { theme, toggle } = useTheme()
  return (
    <header className="topbar">
      <button className="iconbtn menu-btn" onClick={onMenu} aria-label="Open the course menu" aria-expanded={menuOpen} aria-controls="course-menu"><IconInline name="menu" size={20} /></button>
      <Link to="/" className="logo" aria-label="Intervio home"><span className="logo-mark"><LogoMark /></span><span className="logo-text">Intervio</span></Link>
      {/* one pill slides to the active tab, so the eye follows the move from page to page */}
      <LayoutGroup id="tabs">
        <nav className="tabs" aria-label="Main">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className="tab">
              {({ isActive }) => (
                <>
                  {isActive && <Pill id="tab-pill" className="tab-pill" />}
                  <IconInline name={t.icon} size={16} /><span>{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </LayoutGroup>
      <button className="search" onClick={onSearch} aria-label="Search the course">
        <IconInline name="search" size={16} /><span className="search-text">Search lessons &amp; concepts…</span><kbd>Ctrl K</kbd>
      </button>
      <AppearanceMenu />
      <button className="iconbtn theme-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title="Theme">
        <IconInline name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
      </button>
      <div className="who">
        {user ? <><span className="muted small who-name">{user}</span><button className="pillbtn" onClick={signOut}>Sign out</button></> : <Link className="pillbtn" to="/login">Sign in</Link>}
      </div>
    </header>
  )
}

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const course = useCourse()
  const { isDone } = useProgress()
  const { pathname } = useLocation()
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const total = course.reduce((n, g) => n + g.lessons.length, 0)
  const done = course.reduce((n, g) => n + g.lessons.filter((c) => isDone(`concept:${c.slug}`)).length, 0)
  const current = pathname.startsWith('/concept/') ? pathname.slice('/concept/'.length) : ''

  // Below 1000px the sidebar is a drawer: a modal panel while open, and out of the tab order while closed.
  const drawer = useMedia('(max-width: 1000px)')
  const modal = drawer && open
  const box = useRef<HTMLElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useFocusTrap(box, modal)
  useEffect(() => {
    if (!modal) return
    const opener = document.activeElement as HTMLElement | null
    closeBtn.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    // the page behind stays put while the drawer is open (the scrollbar's width is kept, so nothing shifts sideways)
    const html = document.documentElement
    const gap = window.innerWidth - html.clientWidth
    const before = { overflow: html.style.overflow, paddingRight: html.style.paddingRight }
    html.style.overflow = 'hidden'
    if (gap > 0) html.style.paddingRight = `${gap}px`
    return () => {
      document.removeEventListener('keydown', onKey)
      html.style.overflow = before.overflow; html.style.paddingRight = before.paddingRight
      const now = document.activeElement
      if (!now || now === document.body || box.current?.contains(now)) opener?.focus({ preventScroll: true })
    }
  }, [modal])

  return (
    <>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside id="course-menu" ref={box} className={`sidebar ${open ? 'open' : ''}`} aria-label="Course" inert={drawer && !open} role={modal ? 'dialog' : undefined} aria-modal={modal || undefined}>
        <button ref={closeBtn} className="iconbtn drawer-close" onClick={onClose} aria-label="Close the course menu"><IconInline name="x" size={18} /></button>
        <nav className="drawer-nav" aria-label="Pages">
          {TABS.map((t) => <NavLink key={t.to} to={t.to} end={t.end} onClick={onClose}><IconInline name={t.icon} size={16} />{t.label}</NavLink>)}
        </nav>
        <p className="side-h"><IconInline name="folder" size={16} /> Course <span>{total} lessons</span></p>
        <ul className="tree">
          {course.map(({ track, lessons }) => {
            const d = lessons.filter((c) => isDone(`concept:${c.slug}`)).length
            const hasCurrent = lessons.some((c) => c.slug === current)
            const isOpen = closed[track.slug] === undefined ? hasCurrent : !closed[track.slug]
            return (
              <li key={track.slug} className={`tr tr-${track.slug}`}>
                <button className="tr-head" aria-expanded={isOpen} aria-controls={`track-list-${track.slug}`} onClick={() => setClosed((c) => ({ ...c, [track.slug]: isOpen }))}>
                  <span className={`chev ${isOpen ? 'open' : ''}`}><IconInline name="chevron" size={14} /></span>
                  <span className="tr-icon"><IconInline name="folder" size={16} /></span>
                  <span className="tr-title">{track.title}</span>
                  <span className="tr-count">{d}/{lessons.length}</span>
                </button>
                <Collapse open={isOpen} id={`track-list-${track.slug}`}>
                  <ul className="lessons">
                    {lessons.map((c) => (
                      <li key={c.slug}>
                        <NavLink to={`/concept/${c.slug}`} onClick={onClose} className={({ isActive }) => `lesson ${isActive ? 'active' : ''} ${isDone(`concept:${c.slug}`) ? 'done' : ''}`}>
                          <span className="lesson-dot" aria-hidden>{isDone(`concept:${c.slug}`) ? '✓' : ''}</span>{c.title}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </Collapse>
              </li>
            )
          })}
        </ul>
        <div className="side-progress">
          {/* the count is its own small component, so each frame of the count re-renders one number, not the whole tree */}
          <span className="side-progress-h">Progress <b><CountUp value={done} /> / {total}</b></span>
          {/* the fill slides along (transform only) when a lesson is completed */}
          <div className="progress" role="progressbar" aria-label="Lessons completed" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <m.i initial={{ x: '-100%' }} animate={{ x: `${(total ? done / total - 1 : -1) * 100}%` }} transition={T.move} />
          </div>
        </div>
      </aside>
    </>
  )
}

/** Ctrl+K search. Focus goes to the input on open and back to whatever opened it on close. */
export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const course = useCourse()
  // the search index is built once per course, here, not each time the dialog opens
  const items = useMemo<SearchItem[]>(() => {
    const pages = TABS.map((t) => ({ key: t.to, title: t.label, sub: 'Page', to: t.to, hay: t.label.toLowerCase() }))
    const lessons = course.flatMap((g) => g.lessons.map((c) => ({
      key: c.slug, title: c.title, sub: g.track.title, to: `/concept/${c.slug}`,
      hay: [c.title, c.tagline, g.track.title, ...c.key_points].join(' ').toLowerCase(),
    })))
    return [...lessons, ...pages]
  }, [course])
  const opener = useRef<HTMLElement | null>(null)
  // A layout effect: it runs before the dialog's own effect moves focus into the search box, so it records the real opener.
  useLayoutEffect(() => {
    if (open) { opener.current = document.activeElement as HTMLElement | null; return }
    const back = opener.current
    opener.current = null
    if (back && back !== document.body && document.contains(back)) back.focus({ preventScroll: true })
  }, [open])
  return <AnimatePresence>{open && <PaletteDialog key="palette" items={items} onClose={onClose} />}</AnimatePresence>
}

interface SearchItem { key: string; title: string; sub: string; to: string; hay: string }

function PaletteDialog({ items, onClose }: { items: SearchItem[]; onClose: () => void }) {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()
  useFocusTrap(box, true)

  const results = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return items.slice(0, 8)
    return items.filter((i) => words.every((w) => i.hay.includes(w))).slice(0, 12)
  }, [q, items])

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => { setSel(0) }, [q])
  // keep the highlighted result in view when the arrow keys move past the edge of the list
  useEffect(() => { listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' }) }, [sel])

  const go = (to: string) => { onClose(); nav(to) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
    else if (e.key === 'Enter' && results[sel]) go(results[sel].to)
  }
  const optionId = (i: number) => `${listId}-opt-${i}`
  return (
    <m.div className="palette-wrap" onClick={onClose} variants={fade} {...PRESENCE}>
      <m.div ref={box} className="palette" role="dialog" aria-modal="true" aria-label="Search the course" onClick={(e) => e.stopPropagation()} onKeyDown={onKey} variants={pop}>
        <div className="palette-input"><IconInline name="search" size={18} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lessons & concepts…" aria-label="Search"
            role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={listId} aria-activedescendant={results[sel] ? optionId(sel) : undefined} />
          <kbd>Esc</kbd>
        </div>
        {/* the highlight jumps with the keys (a short colour fade in CSS): a list driven by arrow keys must never lag behind them */}
        <ul className="palette-list" role="listbox" id={listId} ref={listRef} aria-label="Results">
          {results.map((r, i) => (
            <li key={r.key} id={optionId(i)} role="option" aria-selected={i === sel}>
              <button tabIndex={-1} className={i === sel ? 'on' : ''} onClick={() => go(r.to)}
                onMouseMove={(e) => { if (i !== sel && (e.movementX || e.movementY)) setSel(i) }}>
                <span className="r-title">{r.title}</span><span className="r-sub">{r.sub}</span>
              </button>
            </li>
          ))}
          {!results.length && <m.li className="palette-empty" variants={fade} initial="hidden" animate="show">Nothing matches &ldquo;{q}&rdquo;.</m.li>}
        </ul>
      </m.div>
    </m.div>
  )
}

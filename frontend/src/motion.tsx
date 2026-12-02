/* Intervio's motion system: the only durations, easings, springs and shared animations the app uses.
   styles.css mirrors the durations and easings as --dur-* and --ease-* for CSS transitions.

   Rules every animation follows:
   - It has a job: guide attention, show a change of state, give feedback, or keep continuity between two screens.
   - It never blocks input: content is clickable while it animates, and anything leaving stops taking clicks at once.
   - It can be interrupted: a new target starts from wherever the old animation is, never from the beginning.
   - Transform and opacity only, except Collapse (height), which is what a disclosure is for.
   - With reduced motion, movement goes and short fades stay (MotionConfig "user"), unless the learner chose "play animations anyway". */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LazyMotion, MotionConfig, MotionGlobalConfig, cubicBezier, m, type Transition, type Variants } from 'framer-motion'
import { useMotion } from './theme'

/* ---------- tokens ---------- */
export const DUR = { instant: 0.15, fast: 0.25, base: 0.4, slow: 0.6 } as const
export const EASE = {
  out: [0.22, 1, 0.36, 1],    // entrances: a quick start and a soft landing
  in: [0.4, 0, 1, 1],         // exits: get out of the way
  inOut: [0.65, 0, 0.35, 1],  // moving between two resting places
} as const
export const SPRING = {
  snappy: { type: 'spring', bounce: 0.15, visualDuration: DUR.fast },  // indicators that follow a selection
  gentle: { type: 'spring', bounce: 0.06, visualDuration: DUR.base },  // panels and drawers
} as const satisfies Record<string, Transition>
export const T = {
  enter: { duration: DUR.fast, ease: EASE.out },
  exit: { duration: DUR.instant, ease: EASE.in },
  move: { duration: DUR.base, ease: EASE.inOut },
  slow: { duration: DUR.slow, ease: EASE.out },
} as const satisfies Record<string, Transition>
export const STAGGER = { item: 0.04, line: 0.06, cap: 8 } as const
/** Delay for the i-th item of a list. Items past the cap arrive with the last staggered one, so a long list never trickles in. */
export const staggerDelay = (i: number, step: number = STAGGER.item) => Math.min(Math.max(i, 0), STAGGER.cap) * step

/* ---------- shared variants: use with {...PRESENCE} or initial="hidden" animate="show" ---------- */
export const PRESENCE = { initial: 'hidden', animate: 'show', exit: 'exit' } as const

/** Fade and rise in (custom = index in a list); fade out quickly. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: (i: number = 0) => ({ opacity: 1, y: 0, transition: { ...T.enter, delay: staggerDelay(i) } }),
  exit: { opacity: 0, pointerEvents: 'none', transition: T.exit },
}
export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: T.enter },
  exit: { opacity: 0, pointerEvents: 'none', transition: T.exit },
}
/** Popovers and dialogs grow out of the control that opened them (set transform-origin in CSS). */
export const pop: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: -6 },
  show: { opacity: 1, scale: 1, y: 0, transition: T.enter },
  exit: { opacity: 0, scale: 0.98, pointerEvents: 'none', transition: T.exit },
}
/** Content that replaces other content in place (lesson steps, flashcards). custom = direction of travel: 1 forward, -1 back. */
export const slide: Variants = {
  hidden: (dir: number = 1) => ({ opacity: 0, x: 14 * dir }),
  show: { opacity: 1, x: 0, transition: T.enter },
  exit: (dir: number = 1) => ({ opacity: 0, x: -10 * dir, pointerEvents: 'none', transition: T.exit }),
}
/** Parent of a list whose items use fadeUp: items stagger when the parent appears. */
export const list: Variants = { hidden: {}, show: {} }
/** The landing hero: a longer, softer entrance. custom = delay in seconds. */
export const rise: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: (delay: number = 0) => ({ opacity: 1, y: 0, transition: { ...T.slow, delay } }),
}
/** One word of a masked headline: it slides up out of its own clipped box. custom = delay in seconds. */
export const word: Variants = {
  hidden: { opacity: 0, y: '105%' },
  show: (delay: number = 0) => ({ opacity: 1, y: '0%', transition: { ...T.slow, delay } }),
}

/* ---------- provider ---------- */
// The animation engine loads after first paint, in its own chunk, so the first page costs only the small `m` runtime.
const loadFeatures = () => import('./motion-features').then((r) => r.default)

export function MotionProvider({ children }: { children: ReactNode }) {
  const { forced } = useMotion()
  return (
    <LazyMotion features={loadFeatures}>
      <MotionConfig reducedMotion={forced ? 'never' : 'user'} transition={T.enter}>{children}</MotionConfig>
    </LazyMotion>
  )
}

/** True when animations should not move things: the system asks for it and the learner has not overridden it. */
export function useReducedMotion() { return useMotion().reduced }

/* ---------- building blocks ---------- */

/** The highlight behind the selected item of a group (tabs, segmented controls, search results, the lesson stepper).
 *  It slides from the old selection to the new one. Wrap each group in <LayoutGroup id> so two groups never share one. */
export function Pill({ id, className }: { id: string; className: string }) {
  return <m.span layoutId={id} className={className} transition={SPRING.snappy} aria-hidden="true" />
}

/** A tick that draws itself: success that the eye catches without a banner. Appears complete when motion is reduced. */
export function DrawnCheck({ size = 18 }: { size?: number }) {
  const reduced = useReducedMotion()
  return (
    <svg className="drawn-check" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <m.path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
        initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { ...T.enter, delay: 0.08 }} />
    </svg>
  )
}

/** A number that counts to its value (see useCountUp). */
export function CountUp({ value }: { value: number }) { return <>{useCountUp(value)}</> }

/** One short sideways shake: "not that one". Movement only, so it is dropped when motion is reduced. */
export const shake = { x: [0, -6, 6, -4, 3, 0], transition: { duration: DUR.base, ease: EASE.inOut } }

/** Height-animated expand and collapse for disclosures. Re-clicking mid-animation reverses from where it is. Instant with reduced motion.
 *  Content that is open on first render appears without animating, unless `appear` (for a Collapse mounted at the moment it opens). */
export function Collapse({ open, children, id, className, appear = false }: { open: boolean; children: ReactNode; id?: string; className?: string; appear?: boolean }) {
  const reduced = useReducedMotion()
  const now = { duration: 0 }
  return (
    <AnimatePresence initial={appear}>
      {open && (
        <m.div
          key="collapse" id={id} className={className}
          initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
          animate={{ height: 'auto', opacity: 1, transition: reduced ? now : { height: T.enter, opacity: { ...T.enter, delay: 0.04 } }, transitionEnd: { overflow: 'visible' } }}
          exit={{ height: 0, opacity: 0, overflow: 'hidden', pointerEvents: 'none', transition: reduced ? now : { height: { duration: DUR.instant, ease: EASE.inOut }, opacity: T.exit } }}
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  )
}

const easeOut = cubicBezier(...EASE.out)

/** A number that counts to `value` from what it shows now (from `from` on first mount). Jumps straight there with reduced motion. */
export function useCountUp(value: number, { from = 0, duration = DUR.slow }: { from?: number; duration?: number } = {}) {
  const reduced = useReducedMotion()
  const still = reduced || MotionGlobalConfig.skipAnimations === true
  const [shown, setShown] = useState(still ? value : from)
  const at = useRef(still ? value : from)
  useEffect(() => {
    if (still) { at.current = value; setShown(value); return }
    const start = at.current, t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / (duration * 1000))
      at.current = start + (value - start) * easeOut(p)
      setShown(Math.round(at.current))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)   // a new value or an unmount stops this count; the next one starts from `at`
  }, [value, duration, still])
  return still ? value : shown               // when nothing animates, the number is right in the same render, never a frame late
}

/** The direction of the last change of a number: 1 up, -1 down (0 before it first changes). It holds between changes,
 *  so an exit animation that is still running keeps the direction it started with. Idempotent, so safe in StrictMode. */
export function useDirection(value: number) {
  const last = useRef({ value, dir: 0 })
  if (last.current.value !== value) last.current = { value, dir: value > last.current.value ? 1 : -1 }
  return last.current.dir
}

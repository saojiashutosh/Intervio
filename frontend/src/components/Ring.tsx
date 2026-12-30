import { m } from 'framer-motion'
import { T, useCountUp, useReducedMotion } from '../motion'

/** A progress ring. It fills from where it was (empty on first show) and the number counts along with it.
 *  The label always states the real value, so a screen reader never hears the count in progress. */
export function Ring({ pct, size = 84, label }: { pct: number; size?: number; label?: string }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r
  const reduced = useReducedMotion()
  const shown = useCountUp(pct)
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ?? `${pct}% complete`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="7" />
      <m.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        initial={reduced ? false : { strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct / 100) }}
        transition={reduced ? { duration: 0 } : T.slow} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fill="var(--text)" fontWeight="700" fontSize={size / 4} aria-hidden="true">{shown}%</text>
    </svg>
  )
}

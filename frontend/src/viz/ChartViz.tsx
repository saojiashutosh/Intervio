import { useMemo, type CSSProperties } from 'react'
import type { ChartAxis, ChartPanel, ChartShow, ChartSeries, StageScene } from '../types'
import { useNarrow } from './stage/draw'
import type { ArchProps } from './ArchViz'

/**
 * Charts: a number against another number, drawn flat on the same canvas the architecture diagrams use. A scene lists its panels (each with
 * axes and named series of points); every step says, per panel, which series are on show (all of them, or the first n points of one), and
 * the marks on top: a dot at a point, a line between two points, a shaded band. Marks keep their id from step to step, so a dot slides to
 * its new place instead of jumping. Two panels sit side by side on a wide screen and one above the other on a phone.
 * A hidden list repeats the same data in words for screen readers.
 */
const PW = 400            // width of one panel
const PH = 292            // height of one panel
const GAP = 26
const TOP = 58            // room above the panels for the step's tag and title
const ML = 56, MR = 16, MT = 40, MB = 46

type Pt = [number, number]

/** What a panel shows on step `i`: the latest instruction for it, so a step that says nothing about a panel leaves it as it was. */
export function panelAt(scene: StageScene, id: string, i: number): ChartShow {
  let out: ChartShow = {}
  for (let k = 0; k <= i && k < scene.steps.length; k++) { const c = scene.steps[k].chart?.[id]; if (c) out = c }
  return out
}

/** Round, easy-to-read tick values from min to max. */
export function niceTicks(min: number, max: number, want = 5): number[] {
  const span = max - min
  if (!(span > 0)) return [min]
  const raw = span / want, mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const out: number[] = []
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-9; v += step) out.push(Number((Math.round(v / step * 1e6) / 1e6 * step).toPrecision(12)) + 0)   // toPrecision drops float noise (0.6000000000000001); + 0 turns -0 into 0
  return out
}

/** A tick or mark value in as few characters as read well: 1e6 for millions, 10,000 for thousands, 0.001 for small decimals. */
const fmt = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1e6) return v.toExponential(0).replace('e+', 'e')
  if (Number.isInteger(v)) return a >= 1000 ? v.toLocaleString('en-US') : String(v)
  return a > 0 && a < 0.1 ? String(Number(v.toPrecision(2))) : String(Math.round(v * 100) / 100)
}

interface Frame { l: number; r: number; t: number; b: number }
function scaler(a: ChartAxis, from: number, to: number) {
  if (a.log) {
    const lo = Math.log10(a.min), hi = Math.log10(a.max)
    return (v: number) => from + ((Math.log10(Math.max(v, a.min)) - lo) / (hi - lo)) * (to - from)
  }
  return (v: number) => from + ((v - a.min) / (a.max - a.min)) * (to - from)
}

function lineD(pts: Pt[], sx: (v: number) => number, sy: (v: number) => number) {
  return pts.length ? 'M' + pts.map(([x, y]) => `${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`).join(' L') : ''
}

function Panel({ panel, show, fr, uid, replay }: { panel: ChartPanel; show: ChartShow; fr: Frame; uid: string; replay: number }) {
  const xa = show.x ?? panel.x, ya = show.y ?? panel.y
  const title = show.title ?? panel.title
  const sx = scaler(xa, fr.l, fr.r), sy = scaler(ya, fr.b, fr.t)
  const xt = xa.ticks ?? niceTicks(xa.min, xa.max), yt = ya.ticks ?? niceTicks(ya.min, ya.max)
  const on = (show.show ?? []).map((s) => (typeof s === 'string' ? { id: s, upto: Infinity } : s))
  const series = on.flatMap((o) => { const s = panel.series.find((x) => x.id === o.id); return s ? [{ s, pts: s.pts.slice(0, o.upto) as Pt[] }] : [] })
  const marks = show.marks ?? []
  const clip = `${uid}-clip-${panel.id}`
  return (
    <g className="chart-panel">
      <text className="chart-title" x={ML - 14} y={22}>{title}</text>
      <defs><clipPath id={clip}><rect x={fr.l} y={fr.t} width={fr.r - fr.l} height={fr.b - fr.t} /></clipPath></defs>
      <g className="chart-grid" aria-hidden>
        {yt.map((v) => <line key={`y${v}`} x1={fr.l} x2={fr.r} y1={sy(v)} y2={sy(v)} />)}
        {xt.map((v) => <line key={`x${v}`} className="v" x1={sx(v)} x2={sx(v)} y1={fr.t} y2={fr.b} />)}
      </g>
      <g className="chart-axes" aria-hidden>
        <path d={`M${fr.l} ${fr.t} V${fr.b} H${fr.r}`} />
        {yt.map((v) => <text key={`yt${v}`} className="chart-tick" x={fr.l - 8} y={sy(v) + 4} textAnchor="end">{fmt(v)}</text>)}
        {xt.map((v) => <text key={`xt${v}`} className="chart-tick" x={sx(v)} y={fr.b + 17} textAnchor="middle">{fmt(v)}</text>)}
        <text className="chart-axis-label" x={(fr.l + fr.r) / 2} y={fr.b + 37} textAnchor="middle">{xa.label}</text>
        <text className="chart-axis-label" transform={`translate(${fr.l - 42} ${(fr.t + fr.b) / 2}) rotate(-90)`} textAnchor="middle">{ya.label}</text>
      </g>
      <g clipPath={`url(#${clip})`}>
        {marks.filter((m) => m.kind === 'band').map((m) => {
          const x0 = sx(Math.min(m.at[0], m.to![0])), x1 = sx(Math.max(m.at[0], m.to![0])), y0 = sy(Math.max(m.at[1], m.to![1])), y1 = sy(Math.min(m.at[1], m.to![1]))
          return <rect key={m.id} className={`chart-band tone-${m.tone ?? 'green'}`} x={x0} y={y0} width={x1 - x0} height={y1 - y0} style={{ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }} />
        })}
        {series.map(({ s, pts }) => (
          s.kind === 'dots'
            ? <g key={`${s.id}-${replay}`} className={`chart-dots tone-${s.tone ?? 'blue'}`}>{pts.map(([x, y], k) => <circle key={k} cx={sx(x)} cy={sy(y)} r={4.6} />)}</g>
            : <path key={`${s.id}-${replay}`} className={`chart-series tone-${s.tone ?? 'blue'} ${s.dash ? 'dash' : ''}`} d={lineD(pts, sx, sy)} pathLength={s.dash ? undefined : 1} />
        ))}
        {marks.filter((m) => m.kind === 'line').map((m) => {
          const d = lineD([m.at, m.to!], sx, sy)
          return <path key={m.id} className={`chart-mark-line tone-${m.tone ?? 'orange'} ${m.dash ? 'dash' : ''}`} d={d} style={{ d: `path("${d}")` } as CSSProperties} />
        })}
      </g>
      {/* labels sit outside the clip so they are never cut off */}
      {series.filter(({ s, pts }) => s.label && pts.length && pts.length === s.pts.length).map(({ s, pts }) => {
        const [x, y] = pts[pts.length - 1], px = sx(x), py = sy(y), flip = px > fr.r - 90
        // a dot that already sits at the end of the line carries its own label
        if (marks.some((m) => m.kind === 'dot' && Math.hypot(sx(m.at[0]) - px, sy(m.at[1]) - py) < 18)) return null
        return <text key={`l-${s.id}`} className={`chart-label tone-${s.tone ?? 'blue'}`} x={px + (flip ? -8 : 8)} y={py - 9} textAnchor={flip ? 'end' : 'start'}>{s.label}</text>
      })}
      {marks.filter((m) => m.kind === 'band' && m.label).map((m) => <text key={`bl-${m.id}`} className={`chart-label tone-${m.tone ?? 'green'}`} x={sx(Math.min(m.at[0], m.to![0])) + 8} y={fr.t + 15}>{m.label}</text>)}
      {marks.filter((m) => m.kind === 'line' && m.label).map((m) => {
        const px = sx(m.to![0]), py = sy(m.to![1]), flip = px > fr.r - 110, top = py < fr.t + 16
        return <text key={`ll-${m.id}`} className={`chart-label tone-${m.tone ?? 'orange'}`} x={px + (flip ? -6 : 8)} y={top ? py + 15 : py - 7} textAnchor={flip ? 'end' : 'start'}>{m.label}</text>
      })}
      {marks.filter((m) => m.kind === 'dot').map((m) => {
        const px = sx(m.at[0]), py = sy(m.at[1]), flip = px > fr.r - 100, low = py < fr.t + 26
        return (
          <g key={m.id} className={`chart-dot tone-${m.tone ?? 'orange'}`} style={{ transform: `translate(${px}px, ${py}px)` }}>
            <circle r={7} />
            {m.label && <text x={flip ? -11 : 11} y={low ? 18 : -9} textAnchor={flip ? 'end' : 'start'}>{m.label}</text>}
          </g>
        )
      })}
      {!series.length && !marks.length && show.note && <text className="chart-empty" x={(fr.l + fr.r) / 2} y={(fr.t + fr.b) / 2} textAnchor="middle">{show.note}</text>}
    </g>
  )
}

/** The same chart in words: the axes, each series (first and last point) and each mark, for a screen reader. */
function words(panel: ChartPanel, show: ChartShow): string {
  const xa = show.x ?? panel.x, ya = show.y ?? panel.y
  const on = (show.show ?? []).map((s) => (typeof s === 'string' ? { id: s, upto: Infinity } : s))
  const parts = [`${show.title ?? panel.title}: ${ya.label} against ${xa.label}.`]
  for (const o of on) {
    const s: ChartSeries | undefined = panel.series.find((x) => x.id === o.id)
    const pts = s?.pts.slice(0, o.upto) ?? []
    if (!s || !pts.length) continue
    const a = pts[0], z = pts[pts.length - 1]
    parts.push(`${s.label ?? s.id}: ${pts.length} points, from ${fmt(a[0])}, ${fmt(a[1])} to ${fmt(z[0])}, ${fmt(z[1])}.`)
  }
  for (const m of show.marks ?? []) parts.push(`${m.kind} ${m.label ?? m.id} at ${fmt(m.at[0])}, ${fmt(m.at[1])}${m.to ? ` to ${fmt(m.to[0])}, ${fmt(m.to[1])}` : ''}.`)
  if (show.note && !on.length) parts.push(show.note)
  return parts.join(' ')
}

export function ChartCanvas({ scene, step, i, svgRef, replay }: ArchProps) {
  const narrow = useNarrow()
  const panels = scene.chart?.panels ?? []
  const shows = useMemo(() => panels.map((p) => panelAt(scene, p.id, i)), [scene, panels, i])
  const W = narrow ? PW : panels.length * PW + (panels.length - 1) * GAP
  const H = TOP + (narrow ? panels.length * PH + (panels.length - 1) * GAP : PH)
  const uid = `chart${scene.id}`
  const fr: Frame = { l: ML, r: PW - MR, t: MT, b: PH - MB }
  return (
    <>
      <svg ref={svgRef} className={`arch-svg chart-svg${narrow ? ' stack' : ''}`} viewBox={`${-12} ${-12} ${W + 24} ${H + 24}`} style={{ aspectRatio: `${W + 24} / ${H + 24}` }} role="img"
        aria-label={`${scene.title}, step ${i + 1} of ${scene.steps.length}: ${step.title}`}>
        {panels.map((p, k) => (
          <g key={p.id} className="chart-card" data-panel={p.id} transform={`translate(${narrow ? 0 : k * (PW + GAP)} ${TOP + (narrow ? k * (PH + GAP) : 0)})`}>
            <rect className="chart-card-bg" x={0} y={0} width={PW} height={PH} rx={14} />
            <Panel panel={p} show={shows[k]} fr={fr} uid={uid} replay={replay} />
          </g>
        ))}
      </svg>
      <ul className="sr-only" aria-label="What the charts show at this step">
        {panels.map((p, k) => <li key={p.id}>{words(p, shows[k])}</li>)}
      </ul>
    </>
  )
}

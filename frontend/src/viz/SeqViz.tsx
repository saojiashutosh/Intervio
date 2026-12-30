import { useMemo } from 'react'
import type { StageLink, StageNode } from '../types'
import { Packet } from './stage/parts'
import { visibleAt } from './stage/geometry'
import { ArrowDefs, Card, STRIP, useNarrow, type Box } from './stage/draw'
import type { ArchProps } from './ArchViz'

/**
 * Sequence diagrams: who talks to whom, in what order. The participants are the scene's nodes (left to right by x), drawn as the same cards
 * the architecture diagram uses, each with a dashed lifeline below it. The messages are the scene's links, top to bottom in the order given.
 * A message shows only on its own step (or from that step on, when `scene.seq.keep` is set), so a step is one short exchange; a dashed message
 * is a reply. A solid message opens an activation bar on its receiver and a reply closes the sender's bar. Packets, notes and status
 * come from the same step data as every other view, so the player drives it unchanged.
 */
const SPEED = 170
const WIDE_COL = 212
const CROWD_COL = 176
const ROW = 34       // vertical room for one message
const LINE = 13      // one more line of label

interface Msg { link: StageLink; k: number; y: number; lines: string[]; fresh: boolean; slot: number; ax: number; bx: number }
interface Bar { id: string; y1: number; y2: number }

/** Words wrapped to at most `chars` characters a line. */
function wrap(text: string, chars: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const w of text.split(' ')) {
    if (cur && (cur + ' ' + w).length > chars) { out.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w
  }
  if (cur) out.push(cur)
  return out
}

export function SeqCanvas({ scene, step, i, patch, svgRef, replay, still, rate }: ArchProps) {
  const narrow = useNarrow()
  const keep = !!scene.seq?.keep
  const people = useMemo(() => scene.nodes.filter((n) => n.kind !== 'zone').sort((a, b) => a.x - b.x), [scene])
  const peopleAt = (k: number, p = patch) => people.filter((n) => visibleAt(n, k === i ? p[n.id] : undefined, k))
  const maxN = useMemo(() => Math.max(1, ...scene.steps.map((_, k) => peopleAt(k).length)), [scene, people]) // eslint-disable-line react-hooks/exhaustive-deps
  // six or more participants get narrower columns, so the whole picture is not scaled down to tiny text
  const colW = narrow ? Math.max(76, Math.min(118, Math.floor(344 / maxN))) : maxN >= 6 ? CROWD_COL : WIDE_COL
  const cardW = narrow ? colW - 10 : colW - 34
  const notes = useMemo(() => new Set(scene.steps.flatMap((s) => Object.entries(s.set ?? {}).filter(([, p]) => p.pill?.text).map(([id]) => id))), [scene])
  // the narrow cards keep their note below them as plain wrapped text, so they reserve room for the longest one
  const noteLines = useMemo(() => {
    if (!narrow) return 0
    const chars = Math.max(8, Math.floor((colW - 4) / 5.6))
    let m = 0
    for (const s of scene.steps) for (const p of Object.values(s.set ?? {})) if (p.pill?.text) m = Math.max(m, wrap(p.pill.text, chars).length)
    return m
  }, [narrow, scene, colW])
  const cardH = narrow ? 56 : 56 + (notes.size ? STRIP : 0)
  const headH = cardH + (narrow ? noteLines * 12 + (noteLines ? 6 : 0) : 0)
  const y0 = headH + 34

  /** Where everything is on step `k`: the columns, and each message's row. */
  const layout = (k: number, p = patch) => {
    const vis = peopleAt(k, p)
    const xs = new Map<string, number>()
    vis.forEach((n, c) => xs.set(n.id, (c + 0.5) * colW - (vis.length * colW) / 2))
    const msgs: Msg[] = []
    let y = y0
    const chars = (span: number) => Math.max(9, Math.floor((span - 10) / 6.1))
    scene.links.forEach((l, idx) => {
      const from = l.from ?? 0, until = l.until ?? (keep ? Infinity : from)
      if (k < from || k > until || !xs.has(l.a) || !xs.has(l.b)) return
      const ax = xs.get(l.a)!, bx = xs.get(l.b)!
      const self = l.a === l.b
      // a message to oneself loops out to the right, or to the left when the participant is in the right half, so its label stays inside the picture
      const lines = l.label ? wrap(l.label, self ? chars(narrow ? colW + 8 : colW - 34) : chars(Math.max(colW, Math.abs(bx - ax)))) : []
      const rowH = self ? Math.max(ROW + 14, Math.ceil(lines.length * LINE / 2) + 38) : ROW + Math.max(0, lines.length - 1) * LINE
      y += rowH
      msgs.push({ link: l, k: idx, y: y - 8, lines, fresh: keep ? from === k : true, slot: msgs.length, ax, bx })
    })
    return { xs, msgs, vis, end: y }
  }
  const frame = useMemo(() => {
    let bottom = y0 + ROW
    for (let k = 0; k < scene.steps.length; k++) bottom = Math.max(bottom, layout(k, {}).end)
    const w = maxN * colW + 44
    // extra room at the top: the step's tag and title sit over the picture's top-left corner
    return { x: -w / 2, y: -76, w, h: bottom + 40 + 54 }
  }, [scene, narrow, colW, y0]) // eslint-disable-line react-hooks/exhaustive-deps
  const L = layout(i)
  const lifeEnd = frame.y + frame.h - 14

  // activation bars: a solid message wakes its receiver, a reply lets the sender rest
  const bars: Bar[] = []
  const open = new Map<string, number>()
  for (const m of L.msgs) {
    const l = m.link, self = l.a === l.b, reply = l.dash || l.kind === 'response'
    if (self) { bars.push({ id: l.a, y1: m.y - 8, y2: m.y + 14 }); continue }
    if (reply && l.act !== true) { const s = open.get(l.a); if (s !== undefined) { bars.push({ id: l.a, y1: s, y2: m.y }); open.delete(l.a) } }
    if (!reply && l.act !== false && !open.has(l.b)) open.set(l.b, m.y - 6)
  }
  const lastY = L.msgs.length ? L.msgs[L.msgs.length - 1].y : y0
  for (const [id, s] of open) bars.push({ id, y1: s, y2: lastY + 12 })

  const byId = new Map<string, StageNode>(people.map((n) => [n.id, n]))
  const uid = `seq${scene.id}`
  const noteChars = Math.max(8, Math.floor((colW - 4) / 5.6))
  const flowsOn = L.msgs.filter((m) => m.fresh && m.link.a !== m.link.b)

  return (
    <svg ref={svgRef} className={`arch-svg seq-svg${narrow ? ' stack' : ''}`} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`} style={{ aspectRatio: `${frame.w} / ${frame.h}` }} role="img"
      aria-label={`${scene.title}, step ${i + 1} of ${scene.steps.length}: ${step.title}`}>
      <ArrowDefs id={`${uid}-ah`} />

      {/* time runs down the page */}
      {!narrow && (
        <g className="seq-time" aria-hidden>
          <path d={`M${frame.x + 14} ${y0 - 8} L${frame.x + 14} ${lifeEnd - 6}`} markerEnd={`url(#${uid}-ah)`} />
          <text transform={`translate(${frame.x + 28} ${(y0 + lifeEnd) / 2}) rotate(90)`} textAnchor="middle">time</text>
        </g>
      )}

      {/* lifelines */}
      <g className="seq-lives">
        {people.map((n) => {
          const x = L.xs.get(n.id)
          const on = x !== undefined && visibleAt(n, patch[n.id], i)
          const x0 = x ?? 0
          const down = patch[n.id]?.status === 'down'
          return (
            <g key={n.id} className={`seq-life ${on ? '' : 'gone'} ${down ? 'down' : ''}`} style={{ transform: `translate(${x0}px, 0px)` }}>
              <path d={`M0 ${cardH} L0 ${down ? lastY + 16 : lifeEnd}`} />
              {down && <path className="arch-x" d={`M-7 ${lastY + 16} l14 14 m0 -14 l-14 14`} />}
            </g>
          )
        })}
      </g>

      {/* activation bars */}
      <g className="seq-bars">
        {bars.map((b, k) => {
          const n = byId.get(b.id)!, x = L.xs.get(b.id) ?? 0
          return <rect key={`${b.id}-${k}-${i}`} className={`seq-bar tone-${patch[b.id]?.tone ?? n.tone ?? 'blue'}`} x={x - 5} y={b.y1} width={10} height={Math.max(14, b.y2 - b.y1)} rx={3} />
        })}
      </g>

      {/* messages */}
      <g className="seq-msgs" key={`m-${i}-${replay}`}>
        {L.msgs.map((m) => {
          const l = m.link, self = l.a === l.b
          const kind = l.kind ?? (l.dash ? 'response' : l.kind)
          const dir = Math.sign(m.bx - m.ax) || 1
          const sa = m.ax + (self ? 5 : dir * 5), sb = m.bx - (self ? 0 : dir * 5)
          const left = self && m.ax > 0
          const d = self ? (left ? `M${m.ax - 5} ${m.y} h-30 v16 h27` : `M${m.ax + 5} ${m.y} h30 v16 h-27`) : `M${sa} ${m.y} L${sb} ${m.y}`
          const mx = (sa + sb) / 2
          return (
            <g key={m.k} className={`seq-msg ${l.dash ? 'dash' : ''} ${kind ? `pk-${kind}` : ''} ${m.fresh ? 'fresh' : ''}`} style={{ ['--d' as string]: `${m.slot * 0.16 / rate}s` }}>
              <path d={d} markerEnd={`url(#${uid}-ah)`} />
              {m.lines.map((t, q) => (
                self
                  ? <text key={q} x={left ? m.ax - 42 : m.ax + 42} y={m.y + 4 + q * LINE - (m.lines.length - 1) * LINE / 2 + 8} textAnchor={left ? 'end' : 'start'}>{t}</text>
                  : <text key={q} x={mx} y={m.y - 6 - (m.lines.length - 1 - q) * LINE} textAnchor="middle">{t}</text>
              ))}
            </g>
          )
        })}
      </g>

      {/* participants */}
      {people.map((n) => {
        const p = patch[n.id]
        const x = L.xs.get(n.id) ?? 0
        const box: Box = { id: n.id, cx: x, cy: cardH / 2, w: cardW, h: cardH, zone: false }
        const label = p?.label ?? n.label ?? n.id
        const lines = narrow && p?.pill ? wrap(p.pill.text, noteChars) : []
        return (
          <g key={n.id}>
            <Card id={n.id} box={box} label={label} icon={n.icon ?? 'box'} tone={p?.tone ?? n.tone ?? 'blue'} status={p?.status ?? 'ok'} pill={p?.pill} hasNote={notes.has(n.id)}
              busy={L.msgs.some((m) => m.link.a === n.id || m.link.b === n.id)} gone={!visibleAt(n, p, i)} compact={narrow} />
            {narrow && lines.length > 0 && (
              <g className={`arch-card tone-${p?.pill?.tone ?? 'grey'} seq-note ${visibleAt(n, p, i) ? '' : 'gone'}`} style={{ transform: `translate(${x}px, ${cardH + 12}px)` }}>
                {lines.map((t, q) => <text key={q} x={0} y={q * 12} textAnchor="middle">{t}</text>)}
              </g>
            )}
          </g>
        )
      })}

      <g className="packets" key={`${i}-${replay}-${rate}`}>
        {flowsOn.map((m, q) => {
          const dir = Math.sign(m.bx - m.ax) || 1
          const pts = [{ x: m.ax + dir * 5, y: m.y }, { x: m.bx - dir * 5, y: m.y }]
          const move = Math.max(0.7, Math.abs(m.bx - m.ax) / SPEED) / rate
          return <Packet key={m.k} pts={pts} kind={m.link.kind ?? (m.link.dash ? 'response' : 'request')} begin={(m.slot * 0.7 + q * 0.05) / rate} move={move} gap={Math.max(0.6 / rate, (L.msgs.length * 0.7 + 0.9) / rate - move)} still={still} />
        })}
      </g>
    </svg>
  )
}
